"""Streaming Zstandard GRID LoL event feed parser with multi-session and rollback handling."""

from __future__ import annotations

import json
import sys
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

if sys.version_info >= (3, 14):
    from compression import zstd as _zstd_mod

    def open_zst_text(path: Path):
        return _zstd_mod.open(path, "rt", encoding="utf-8")
else:
    import zstandard as _zstandard

    def open_zst_text(path: Path):
        return _zstandard.open(path, "rt", encoding="utf-8")


# Standard LoL Pro Draft Turn Slot Codes (20 actions: 6 bans, 6 picks, 4 bans, 4 picks)
PRO_DRAFT_SLOTS: list[tuple[str, str, str]] = [
    ("blue", "ban", "BB1"),
    ("red", "ban", "RB1"),
    ("blue", "ban", "BB2"),
    ("red", "ban", "RB2"),
    ("blue", "ban", "BB3"),
    ("red", "ban", "RB3"),
    ("blue", "pick", "B1"),
    ("red", "pick", "R1"),
    ("red", "pick", "R2"),
    ("blue", "pick", "B2"),
    ("blue", "pick", "B3"),
    ("red", "pick", "R3"),
    ("red", "ban", "RB4"),
    ("blue", "ban", "BB4"),
    ("red", "ban", "RB5"),
    ("blue", "ban", "BB5"),
    ("red", "pick", "R4"),
    ("blue", "pick", "B4"),
    ("blue", "pick", "B5"),
    ("red", "pick", "R5"),
]


@dataclass
class DraftActionRecord:
    series_id: str
    game_id: str
    game_number: int
    seq_idx: int
    team_id: str
    side: str
    action_type: str  # "ban" | "pick"
    character_name: str
    slot_code: str


@dataclass
class TeamMacroRecord:
    series_id: str
    game_id: str
    game_number: int
    team_id: str
    side: str
    won: int = 0
    kills: int = 0
    deaths: int = 0
    towers_destroyed: int = 0
    first_tower: int = 0
    dragons: int = 0
    first_drake: int = 0
    void_grubs: int = 0
    first_grubs: int = 0
    rift_heralds: int = 0
    barons: int = 0
    first_blood: int = 0
    first_blood_time_s: int | None = None
    jg_early_top_samples: int = 0
    jg_early_mid_samples: int = 0
    jg_early_bot_samples: int = 0
    early_kills_14: int = 0
    early_deaths_14: int = 0
    duration_s: int = 0

    @property
    def jg_early_top_pct(self) -> float | None:
        tot = self.jg_early_top_samples + self.jg_early_mid_samples + self.jg_early_bot_samples
        return round(self.jg_early_top_samples / tot, 3) if tot > 0 else None

    @property
    def jg_early_mid_pct(self) -> float | None:
        tot = self.jg_early_top_samples + self.jg_early_mid_samples + self.jg_early_bot_samples
        return round(self.jg_early_mid_samples / tot, 3) if tot > 0 else None

    @property
    def jg_early_bot_pct(self) -> float | None:
        tot = self.jg_early_top_samples + self.jg_early_mid_samples + self.jg_early_bot_samples
        return round(self.jg_early_bot_samples / tot, 3) if tot > 0 else None


@dataclass
class HighlightEvent:
    game_id: str
    game_number: int
    event_type: str
    game_clock_s: int
    actor_name: str
    target_name: str
    team_id: str


@dataclass
class ParsedGameTelemetry:
    series_id: str
    game_id: str
    game_number: int
    duration_s: int
    draft_actions: list[DraftActionRecord] = field(default_factory=list)
    macro_by_team: dict[str, TeamMacroRecord] = field(default_factory=dict)
    highlights: list[HighlightEvent] = field(default_factory=list)


def _parse_iso(ts: str | None) -> float | None:
    if not ts:
        return None
    try:
        return datetime.fromisoformat(ts).timestamp()
    except ValueError:
        return None


def _extract_clock_seconds(game_state: dict[str, Any] | None) -> int | None:
    if not game_state:
        return None
    clock = game_state.get("clock")
    if isinstance(clock, dict):
        cur = clock.get("currentSeconds")
        if cur is not None:
            try:
                return int(cur)
            except (TypeError, ValueError):
                return None
    return None


def _classify_sr_quadrant(x: float, y: float, max_x: float = 15000.0, max_y: float = 15000.0) -> str:
    """Classify Summoner's Rift (x, y) into top / mid / bot territory."""
    nx = x / max(max_x, 1.0)
    ny = y / max(max_y, 1.0)
    # In SR coordinates, (0,0) is blue fountain (bottom-left), (15000,15000) is red fountain (top-right).
    # Top-left region has high (ny - nx), bottom-right has high (nx - ny), diagonal is mid.
    diag_delta = ny - nx
    if diag_delta > 0.16:
        return "top"
    if diag_delta < -0.16:
        return "bot"
    return "mid"


def stream_jsonl_zst(path: Path) -> Iterator[dict[str, Any]]:
    with open_zst_text(path) as f:
        for line in f:
            line = line.strip()
            if line:
                yield json.loads(line)


def parse_series_feed(
    feed_path: Path,
    series_id: str,
    valid_game_ids: set[str],
    game_number_by_id: dict[str, int],
    jungler_player_ids_by_game: dict[str, set[str]],
    game_winner_by_id: dict[str, str],
    game_sides_by_id: dict[str, dict[str, str]],  # game_id -> {team_id: side}
) -> list[ParsedGameTelemetry]:
    """Stream one GRID LoL series feed and return per-game draft, macro, and highlight events."""
    if not feed_path.exists():
        return []

    # Track per-game working buffers; rolled-back games or invalid sessions are discarded.
    games_buf: dict[str, ParsedGameTelemetry] = {}
    rolled_back_games: set[str] = set()
    game_start_wall: dict[str, float] = {}
    current_game_id: str | None = None
    player_to_team: dict[str, dict[str, str]] = {}  # game_id -> {player_id: team_id}
    map_max_bounds: dict[str, tuple[float, float]] = {}

    # Per-game first-objective flags
    first_blood_done: set[str] = set()
    first_drake_done: set[str] = set()
    first_grubs_done: set[str] = set()
    first_tower_done: set[str] = set()

    def _ensure_game(gid: str) -> ParsedGameTelemetry | None:
        if gid in rolled_back_games or gid not in valid_game_ids:
            return None
        if gid not in games_buf:
            gnum = game_number_by_id.get(gid, 1)
            pg = ParsedGameTelemetry(series_id=series_id, game_id=gid, game_number=gnum, duration_s=0)
            sides = game_sides_by_id.get(gid, {})
            winner = game_winner_by_id.get(gid, "")
            for tid, side in sides.items():
                pg.macro_by_team[tid] = TeamMacroRecord(
                    series_id=series_id,
                    game_id=gid,
                    game_number=gnum,
                    team_id=tid,
                    side=side,
                    won=1 if tid == winner else 0,
                )
            games_buf[gid] = pg
            player_to_team[gid] = {}
        return games_buf[gid]

    def _assign_slot_code(action_type: str, side: str, seq_idx: int) -> str:
        if 0 <= seq_idx < len(PRO_DRAFT_SLOTS):
            exp_side, exp_type, code = PRO_DRAFT_SLOTS[seq_idx]
            if exp_side == side and exp_type == action_type:
                return code
        prefix = ("BB" if side == "blue" else "RB") if action_type == "ban" else ("B" if side == "blue" else "R")
        return f"{prefix}{seq_idx + 1}"

    def _extract_draft_from_state(gid: str, game_obj: dict[str, Any]) -> None:
        pg = _ensure_game(gid)
        if not pg:
            return
        actions = game_obj.get("draftActions") or []
        if not actions:
            return
        # Always keep the fullest draftActions list seen for this game
        if len(actions) <= len(pg.draft_actions):
            return
        sides = game_sides_by_id.get(gid, {})
        parsed: list[DraftActionRecord] = []
        for idx, act in enumerate(actions):
            drafter = act.get("drafter") or {}
            tid = str(drafter.get("id") or "")
            raw_type = (act.get("type") or "").lower()
            act_type = "ban" if "ban" in raw_type else "pick"
            draftable = act.get("draftable") or {}
            champ_name = str(draftable.get("name") or "").strip()
            if not champ_name or not tid:
                continue
            side = sides.get(tid, "blue" if idx % 2 == 0 else "red")
            parsed.append(
                DraftActionRecord(
                    series_id=series_id,
                    game_id=gid,
                    game_number=pg.game_number,
                    seq_idx=idx,
                    team_id=tid,
                    side=side,
                    action_type=act_type,
                    character_name=champ_name,
                    slot_code=_assign_slot_code(act_type, side, idx),
                )
            )
        if parsed:
            pg.draft_actions = parsed

    for envelope in stream_jsonl_zst(feed_path):
        env_ts = _parse_iso(envelope.get("occurredAt"))
        events = envelope.get("events") or []

        for ev in events:
            ev_type: str = ev.get("type") or ""

            # Handle feed session restarts (e.g., LoL 2885343)
            if ev_type == "grid-started-feed":
                current_game_id = None
                continue

            if ev_type == "series-!started-game":
                t_id = str((ev.get("target") or {}).get("id") or "")
                if t_id:
                    rolled_back_games.add(t_id)
                    games_buf.pop(t_id, None)
                continue

            sstate = ev.get("seriesState") or {}
            games_in_state = sstate.get("games") or []

            # Inspect games in seriesState (full or partial) to track active game, bounds, draftActions, players
            active_clock_s: int | None = None
            for g_obj in games_in_state:
                gid = str(g_obj.get("id") or "")
                if not gid or gid not in valid_game_ids:
                    continue
                current_game_id = gid
                pg = _ensure_game(gid)
                if not pg:
                    continue

                if g_obj.get("draftActions"):
                    _extract_draft_from_state(gid, g_obj)

                # Bounds for normalized SR quadrant mapping
                gmap = g_obj.get("map") or {}
                bounds = gmap.get("bounds") or {}
                bmax = bounds.get("max") or {}
                if bmax.get("x") and bmax.get("y"):
                    map_max_bounds[gid] = (float(bmax["x"]), float(bmax["y"]))

                clk = _extract_clock_seconds(g_obj)
                if clk is not None and 0 <= clk <= 5400:
                    active_clock_s = clk
                    pg.duration_s = max(pg.duration_s, clk)
                    if gid not in game_start_wall and env_ts is not None:
                        game_start_wall[gid] = env_ts - clk

                # Map player_id -> team_id & sample early jungler coordinates (< 14:00)
                jg_set = jungler_player_ids_by_game.get(gid, set())
                for t_obj in g_obj.get("teams") or []:
                    tid = str(t_obj.get("id") or "")
                    if not tid:
                        continue
                    for p_obj in t_obj.get("players") or []:
                        pid = str(p_obj.get("id") or "")
                        if pid:
                            player_to_team[gid][pid] = tid
                        if pid in jg_set and clk is not None and 90 <= clk <= 840:
                            pos = p_obj.get("position")
                            if isinstance(pos, dict) and pos.get("x") is not None and pos.get("y") is not None:
                                max_x, max_y = map_max_bounds.get(gid, (15000.0, 15000.0))
                                quad = _classify_sr_quadrant(float(pos["x"]), float(pos["y"]), max_x, max_y)
                                tm = pg.macro_by_team.get(tid)
                                if tm:
                                    if quad == "top":
                                        tm.jg_early_top_samples += 1
                                    elif quad == "bot":
                                        tm.jg_early_bot_samples += 1
                                    else:
                                        tm.jg_early_mid_samples += 1

            # Also check game start event
            if ev_type == "series-started-game":
                t_id = str((ev.get("target") or {}).get("id") or "")
                if t_id in valid_game_ids:
                    current_game_id = t_id
                    _ensure_game(t_id)
                    if env_ts is not None and t_id not in game_start_wall:
                        game_start_wall[t_id] = env_ts
                continue

            gid = current_game_id
            if not gid or gid not in valid_game_ids:
                continue
            pg = _ensure_game(gid)
            if not pg:
                continue

            # Determine game clock (prefer GRID game.clock; bound wall delta to <= 90m)
            clock_s = active_clock_s
            if clock_s is None and env_ts is not None and gid in game_start_wall:
                delta = int(env_ts - game_start_wall[gid])
                if 0 <= delta <= 5400:
                    clock_s = delta
            if clock_s is None:
                clock_s = pg.duration_s
            elif 0 <= clock_s <= 5400:
                pg.duration_s = max(pg.duration_s, clock_s)

            actor = ev.get("actor") or {}
            target = ev.get("target") or {}
            actor_id = str(actor.get("id") or "")
            actor_state = actor.get("state") or {}
            target_state = target.get("state") or {}
            actor_name = str(actor_state.get("name") or "")
            target_name = str(target_state.get("name") or "")

            # Fallback draft capture from individual events if draftActions wasn't populated
            if ev_type in ("team-banned-character", "team-picked-character"):
                # Only append if not already captured from draftActions
                act_type = "ban" if "banned" in ev_type else "pick"
                champ = target_name or str(target.get("id") or "")
                tid = actor_id
                if tid and champ:
                    existing_pairs = {(d.team_id, d.action_type, d.character_name) for d in pg.draft_actions}
                    if (tid, act_type, champ) not in existing_pairs:
                        seq_idx = len(pg.draft_actions)
                        side = game_sides_by_id.get(gid, {}).get(tid, "blue")
                        pg.draft_actions.append(
                            DraftActionRecord(
                                series_id=series_id,
                                game_id=gid,
                                game_number=pg.game_number,
                                seq_idx=seq_idx,
                                team_id=tid,
                                side=side,
                                action_type=act_type,
                                character_name=champ,
                                slot_code=_assign_slot_code(act_type, side, seq_idx),
                            )
                        )
                continue

            # Resolve actor's team_id for player events
            actor_tid = player_to_team.get(gid, {}).get(actor_id)
            if not actor_tid and actor.get("type") == "team":
                actor_tid = actor_id
            if not actor_tid:
                actor_tid = str(actor_state.get("teamId") or "")

            tm = pg.macro_by_team.get(actor_tid) if actor_tid else None

            # Also sample jungler position from actor.state if present on any event
            if (
                tm
                and actor_id in jungler_player_ids_by_game.get(gid, set())
                and 90 <= clock_s <= 840
            ):
                pos = actor_state.get("position")
                if isinstance(pos, dict) and pos.get("x") is not None and pos.get("y") is not None:
                    max_x, max_y = map_max_bounds.get(gid, (15000.0, 15000.0))
                    quad = _classify_sr_quadrant(float(pos["x"]), float(pos["y"]), max_x, max_y)
                    if quad == "top":
                        tm.jg_early_top_samples += 1
                    elif quad == "bot":
                        tm.jg_early_bot_samples += 1
                    else:
                        tm.jg_early_mid_samples += 1

            # Combat & objective telemetry
            if ev_type == "player-killed-player":
                target_id = str(target.get("id") or "")
                target_tid = player_to_team.get(gid, {}).get(target_id)
                if tm:
                    tm.kills += 1
                    if clock_s <= 840:
                        tm.early_kills_14 += 1
                    if gid not in first_blood_done:
                        first_blood_done.add(gid)
                        tm.first_blood = 1
                        tm.first_blood_time_s = clock_s
                if target_tid and target_tid in pg.macro_by_team:
                    pg.macro_by_team[target_tid].deaths += 1
                    if clock_s <= 840:
                        pg.macro_by_team[target_tid].early_deaths_14 += 1
                pg.highlights.append(
                    HighlightEvent(
                        game_id=gid,
                        game_number=pg.game_number,
                        event_type="kill",
                        game_clock_s=clock_s,
                        actor_name=actor_name,
                        target_name=target_name,
                        team_id=actor_tid or "",
                    )
                )

            elif ev_type == "player-multikilled-player":
                pg.highlights.append(
                    HighlightEvent(
                        game_id=gid,
                        game_number=pg.game_number,
                        event_type="multikill",
                        game_clock_s=clock_s,
                        actor_name=actor_name,
                        target_name=target_name,
                        team_id=actor_tid or "",
                    )
                )

            elif ev_type.startswith(("player-completed-slay", "team-completed-slay")):
                low = ev_type.lower()
                if "voidgrub" in low or "grub" in low:
                    if tm:
                        tm.void_grubs += 1
                        if gid not in first_grubs_done:
                            first_grubs_done.add(gid)
                            tm.first_grubs = 1
                    pg.highlights.append(
                        HighlightEvent(gid, pg.game_number, "void_grub", clock_s, actor_name, ev_type, actor_tid or "")
                    )
                elif ev_type in ("player-completed-slayDragon", "team-completed-slayDragon"):
                    if tm:
                        tm.dragons += 1
                        if gid not in first_drake_done:
                            first_drake_done.add(gid)
                            tm.first_drake = 1
                    pg.highlights.append(
                        HighlightEvent(gid, pg.game_number, "dragon", clock_s, actor_name, ev_type, actor_tid or "")
                    )
                elif "herald" in low:
                    if tm:
                        tm.rift_heralds += 1
                    pg.highlights.append(
                        HighlightEvent(gid, pg.game_number, "herald", clock_s, actor_name, ev_type, actor_tid or "")
                    )
                elif "baron" in low:
                    if tm:
                        tm.barons += 1
                    pg.highlights.append(
                        HighlightEvent(gid, pg.game_number, "baron", clock_s, actor_name, ev_type, actor_tid or "")
                    )
                elif "atakhan" in low:
                    pg.highlights.append(
                        HighlightEvent(gid, pg.game_number, "atakhan", clock_s, actor_name, ev_type, actor_tid or "")
                    )

            elif ev_type == "player-destroyed-tower" or ev_type == "team-destroyed-tower":
                if tm:
                    tm.towers_destroyed += 1
                    if gid not in first_tower_done:
                        first_tower_done.add(gid)
                        tm.first_tower = 1
                pg.highlights.append(
                    HighlightEvent(gid, pg.game_number, "tower", clock_s, actor_name, target_name, actor_tid or "")
                )

    for pg in games_buf.values():
        for tm in pg.macro_by_team.values():
            tm.duration_s = pg.duration_s

    return list(games_buf.values())
