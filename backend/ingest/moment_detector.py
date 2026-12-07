"""Deterministic High-Leverage Moment Detector for targeted Gemini VLM VOD clipping."""

from __future__ import annotations

from dataclasses import dataclass

from backend.ingest.grid_stream import HighlightEvent, ParsedGameTelemetry


@dataclass
class CandidateMoment:
    moment_id: str
    series_id: str
    game_id: str
    game_number: int
    moment_type: str
    game_clock_start_s: int
    game_clock_end_s: int
    involved_players: list[str]
    context_summary: str


def _fmt_clock(sec: int) -> str:
    m, s = divmod(max(0, sec), 60)
    return f"{m:02d}:{s:02d}"


def detect_high_leverage_moments(pg: ParsedGameTelemetry) -> list[CandidateMoment]:
    """Select 5-6 compact 45-60s windows per game where VLM vision adds high coaching value."""
    moments: list[CandidateMoment] = []
    highlights = sorted(pg.highlights, key=lambda h: h.game_clock_s)
    max_dur = max(pg.duration_s, 1200)

    def _add(mtype: str, center_s: int, pre_s: int, post_s: int, players: list[str], summary: str) -> None:
        start_s = max(0, center_s - pre_s)
        end_s = min(max_dur, center_s + post_s)
        if end_s - start_s < 20:
            end_s = start_s + 45
        mid = f"{pg.game_id}:{mtype}"
        moments.append(
            CandidateMoment(
                moment_id=mid,
                series_id=pg.series_id,
                game_id=pg.game_id,
                game_number=pg.game_number,
                moment_type=mtype,
                game_clock_start_s=start_s,
                game_clock_end_s=end_s,
                involved_players=sorted({p for p in players if p}),
                context_summary=summary,
            )
        )

    # 1. Level-1 Setup / Invade / Lane-Swap Intent (00:45 - 01:45)
    _add(
        "level_1_setup",
        center_s=75,
        pre_s=30,
        post_s=30,
        players=[],
        summary="Level-1 vision line, invade posture, and early lane-swap detection (00:45-01:45).",
    )

    # 2. First Blood / Early Gank Tempo
    kills = [h for h in highlights if h.event_type == "kill"]
    if kills:
        fb = kills[0]
        _add(
            "first_blood_tempo",
            center_s=fb.game_clock_s,
            pre_s=35,
            post_s=15,
            players=[fb.actor_name, fb.target_name],
            summary=f"First blood at {_fmt_clock(fb.game_clock_s)}: {fb.actor_name} eliminated {fb.target_name}. Inspect wave state & jungle setup.",
        )

    # 3. First Void Grubs Setup
    grubs = [h for h in highlights if h.event_type == "void_grub"]
    if grubs:
        g0 = grubs[0]
        _add(
            "first_grubs_setup",
            center_s=g0.game_clock_s,
            pre_s=35,
            post_s=15,
            players=[g0.actor_name],
            summary=f"First Void Grub taken at {_fmt_clock(g0.game_clock_s)} by {g0.actor_name}. Evaluate lane prio & river contest.",
        )

    # 4. First Dragon Setup
    drakes = [h for h in highlights if h.event_type == "dragon"]
    if drakes:
        d0 = drakes[0]
        _add(
            "first_drake_setup",
            center_s=d0.game_clock_s,
            pre_s=35,
            post_s=15,
            players=[d0.actor_name],
            summary=f"First Dragon secured at {_fmt_clock(d0.game_clock_s)} by {d0.actor_name}. Inspect bot recall timing & river vision.",
        )

    # 5. Baron or Atakhan Setup (first major late objective)
    late_obj = [h for h in highlights if h.event_type in ("baron", "atakhan")]
    if late_obj:
        lo = late_obj[0]
        _add(
            f"{lo.event_type}_setup",
            center_s=lo.game_clock_s,
            pre_s=40,
            post_s=20,
            players=[lo.actor_name],
            summary=f"Major objective ({lo.event_type}) at {_fmt_clock(lo.game_clock_s)} by {lo.actor_name}. Inspect pit vision, turn discipline, and flank angles.",
        )

    # 6. Decisive Teamfight (densest 20-second kill cluster after 14:00)
    mid_late_kills = [h for h in kills if h.game_clock_s >= 840]
    if mid_late_kills:
        best_cluster: list[HighlightEvent] = []
        for i, anchor in enumerate(mid_late_kills):
            window = [k for k in mid_late_kills[i:] if k.game_clock_s - anchor.game_clock_s <= 20]
            if len(window) > len(best_cluster):
                best_cluster = window
        if len(best_cluster) >= 2:
            mid_s = best_cluster[0].game_clock_s + 10
            involved = [k.actor_name for k in best_cluster] + [k.target_name for k in best_cluster]
            _add(
                "decisive_teamfight",
                center_s=mid_s,
                pre_s=25,
                post_s=25,
                players=involved,
                summary=f"Decisive {len(best_cluster)}-kill teamfight around {_fmt_clock(mid_s)}. Evaluate front-to-back spacing, carry tether, and engage sync.",
            )

    return moments
