"""Ingest official GRID starter CSV lookup tables (meta/*.csv and lol/series.csv)."""

from __future__ import annotations

import csv
import json
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

from backend.ontology.store import OntologyStore
from backend.ontology.taxonomy import get_champion_profile


def _read_csv(path: Path) -> list[dict[str, str]]:
    with path.open("r", encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def _bool(val: str | None) -> bool:
    return (val or "").strip().lower() in ("true", "1", "yes")


def _int(val: str | None, default: int = 0) -> int:
    try:
        return int(val or default)
    except (TypeError, ValueError):
        return default


def infer_roster_roles(team_rosters: list[dict[str, Any]]) -> dict[str, str]:
    """Assign TOP/JUNGLE/MID/BOT/SUPPORT to 5 players in a game based on champion role priors."""
    roles_order = ["TOP", "JUNGLE", "MID", "BOT", "SUPPORT"]
    assigned: dict[str, str] = {}
    used_roles: set[str] = set()

    # First pass: single-role champions get locked first
    scored = []
    for row in team_rosters:
        prof = get_champion_profile(row["character_name"])
        scored.append((len(prof.roles), prof.roles, row["player_id"]))
    scored.sort(key=lambda x: x[0])

    for _, cand_roles, pid in scored:
        picked = None
        for r in cand_roles:
            if r not in used_roles:
                picked = r
                break
        if picked:
            assigned[pid] = picked
            used_roles.add(picked)

    # Second pass: assign remaining players to remaining slots
    remaining_roles = [r for r in roles_order if r not in used_roles]
    for row in team_rosters:
        pid = row["player_id"]
        if pid not in assigned:
            assigned[pid] = remaining_roles.pop(0) if remaining_roles else "UNKNOWN"
    return assigned


def ingest_grid_metadata(data_dir: Path, store: OntologyStore) -> dict[str, int]:
    """Load lol/series.csv and meta/*.csv (filtered to title='lol' and valid sessions)."""
    meta_dir = data_dir / "meta"
    lol_series_csv = data_dir / "lol" / "series.csv"

    if not meta_dir.exists() or not lol_series_csv.exists():
        raise FileNotFoundError(
            f"Expected GRID starter layout at {data_dir} with meta/ and lol/series.csv"
        )

    teams_rows = [r for r in _read_csv(meta_dir / "teams.csv") if r.get("title") == "lol"]
    players_rows = [r for r in _read_csv(meta_dir / "players.csv") if r.get("title") == "lol"]
    chars_rows = [r for r in _read_csv(meta_dir / "characters.csv") if r.get("title") == "lol"]
    series_rows = _read_csv(lol_series_csv)
    games_rows = [r for r in _read_csv(meta_dir / "games.csv") if r.get("title") == "lol"]
    rosters_rows = [r for r in _read_csv(meta_dir / "rosters.csv") if r.get("title") == "lol"]

    # Keep only valid sessions (excludes the 18 invalid LoL series & invalid session 2 of 2885343)
    valid_games: list[dict[str, str]] = []
    valid_game_keys: set[tuple[str, str, int]] = set()  # (series_id, game_id, session)
    series_game_counts: Counter[str] = Counter()
    game_winner_map: dict[str, str] = {}

    for g in games_rows:
        if not _bool(g.get("session_valid")):
            continue
        if not _bool(g.get("finished")):
            continue
        gid = g["game_id"]
        sid = g["series_id"]
        sess = _int(g.get("session"), 1)
        valid_games.append(g)
        valid_game_keys.add((sid, gid, sess))
        series_game_counts[sid] += 1
        game_winner_map[gid] = g.get("winner_team_id", "")

    # Group valid active rosters by (game_id, team_id) to infer lane roles
    rosters_by_game_team: dict[tuple[str, str], list[dict[str, str]]] = defaultdict(list)
    for r in rosters_rows:
        if r.get("participation_status", "active") != "active":
            continue
        key = (r["series_id"], r["game_id"], _int(r.get("session"), 1))
        if key not in valid_game_keys:
            continue
        rosters_by_game_team[(r["game_id"], r["team_id"])].append(r)

    player_role_votes: dict[str, Counter[str]] = defaultdict(Counter)
    roster_inserts: list[tuple[Any, ...]] = []
    for (gid, tid), rows in rosters_by_game_team.items():
        role_map = infer_roster_roles(rows)
        winner_tid = game_winner_map.get(gid, "")
        for r in rows:
            role = role_map.get(r["player_id"], "UNKNOWN")
            player_role_votes[r["player_id"]][role] += 1
            roster_inserts.append(
                (
                    r["series_id"],
                    gid,
                    _int(r.get("game_number"), 1),
                    tid,
                    r["team_name"],
                    r.get("side", ""),
                    r["player_id"],
                    r["player_name"],
                    r.get("character_id", ""),
                    r["character_name"],
                    role,
                    1 if tid == winner_tid else 0,
                )
            )

    with store.connection() as conn:
        conn.executemany(
            """
            INSERT OR REPLACE INTO teams (team_id, name, other_names, series_count, events, first_seen, last_seen)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    r["team_id"],
                    r["name"],
                    r.get("other_names", ""),
                    _int(r.get("series_count")),
                    r.get("events", ""),
                    r.get("first_seen", ""),
                    r.get("last_seen", ""),
                )
                for r in teams_rows
            ],
        )

        conn.executemany(
            """
            INSERT OR REPLACE INTO players (
                player_id, name, other_names, latest_team_id, latest_team_name,
                team_ids, primary_role, series_count, first_seen, last_seen
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    r["player_id"],
                    r["name"],
                    r.get("other_names", ""),
                    r.get("latest_team_id", ""),
                    r.get("latest_team_name", ""),
                    r.get("team_ids", ""),
                    (
                        player_role_votes[r["player_id"]].most_common(1)[0][0]
                        if player_role_votes.get(r["player_id"])
                        else "UNKNOWN"
                    ),
                    _int(r.get("series_count")),
                    r.get("first_seen", ""),
                    r.get("last_seen", ""),
                )
                for r in players_rows
            ],
        )

        conn.executemany(
            """
            INSERT OR REPLACE INTO champions (character_id, name, games_played, roles_json, archetypes_json)
            VALUES (?, ?, ?, ?, ?)
            """,
            [
                (
                    r["character_id"],
                    r["name"],
                    _int(r.get("games_played")),
                    json.dumps(list(get_champion_profile(r["name"]).roles)),
                    json.dumps(list(get_champion_profile(r["name"]).archetypes)),
                )
                for r in chars_rows
            ],
        )

        conn.executemany(
            """
            INSERT OR REPLACE INTO series (
                series_id, event, stage, scheduled_start, teams_label, file_relpath, game_count, is_fearless
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    r["series_id"],
                    r.get("event", ""),
                    r.get("stage", ""),
                    r.get("scheduled_start", ""),
                    r.get("teams", ""),
                    r.get("file", ""),
                    series_game_counts.get(r["series_id"], 0),
                    1 if series_game_counts.get(r["series_id"], 0) >= 2 else 0,
                )
                for r in series_rows
            ],
        )

        game_inserts = []
        for g in valid_games:
            t1_side = (g.get("team1_side") or "").lower()
            if t1_side == "blue":
                b_id, b_name, b_score = g["team1_id"], g["team1_name"], _int(g.get("team1_score"))
                r_id, r_name, r_score = g["team2_id"], g["team2_name"], _int(g.get("team2_score"))
            else:
                b_id, b_name, b_score = g["team2_id"], g["team2_name"], _int(g.get("team2_score"))
                r_id, r_name, r_score = g["team1_id"], g["team1_name"], _int(g.get("team1_score"))

            game_inserts.append(
                (
                    g["game_id"],
                    g["series_id"],
                    _int(g.get("game_number"), 1),
                    g.get("patch", ""),
                    g.get("started_at", ""),
                    1,
                    g.get("winner_team_id", ""),
                    b_id,
                    b_name,
                    b_score,
                    r_id,
                    r_name,
                    r_score,
                    _int(g.get("session"), 1),
                    1,
                )
            )

        conn.executemany(
            """
            INSERT OR REPLACE INTO games (
                game_id, series_id, game_number, patch, started_at, finished,
                winner_team_id, blue_team_id, blue_team_name, blue_score,
                red_team_id, red_team_name, red_score, session, session_valid
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            game_inserts,
        )

        conn.executemany(
            """
            INSERT OR REPLACE INTO rosters (
                series_id, game_id, game_number, team_id, team_name, side,
                player_id, player_name, character_id, character_name, inferred_role, won
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            roster_inserts,
        )

    return {
        "teams": len(teams_rows),
        "players": len(players_rows),
        "champions": len(chars_rows),
        "series": len(series_rows),
        "valid_games": len(valid_games),
        "rosters": len(roster_inserts),
    }
