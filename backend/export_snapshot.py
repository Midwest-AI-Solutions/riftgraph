"""Export a license-safe, aggregate-only JSON snapshot for static/hosted judge demos (e.g. Vercel).

Strictly contains ONLY aggregate team/champion/matchup summaries, compiled ontology nodes/edges,
and public YouTube VOD proof links. Never includes raw GRID event feeds, raw game logs, or meta/ CSV copies.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

from backend.config import PROJECT_ROOT, get_settings
from backend.draft.empirical import compute_empirical_tables
from backend.ontology.queries import (
    get_self_scouting_leaks,
    get_team_ontology_graph,
    get_team_scouting_dossier,
    list_teams,
)
from backend.ontology.store import OntologyStore


def build_aggregate_snapshot(
    store: OntologyStore,
    *,
    max_teams: int = 24,
    min_empirical_games: int = 4,
) -> dict[str, Any]:
    """Compile an aggregate-only JSON snapshot safe for public hosted hackathon demos."""
    settings = get_settings()
    all_teams = list_teams(store)

    # Always include Cloud9 Kia + top LCS/LTA/LEC/LCK teams by VOD coverage & games played
    selected_teams = all_teams[:max_teams]
    selected_ids = {t["team_id"] for t in selected_teams}
    if settings.cloud9_team_id not in selected_ids:
        c9 = next((t for t in all_teams if t["team_id"] == settings.cloud9_team_id), None)
        if c9:
            selected_teams.insert(0, c9)

    with store.connection() as conn:
        champ_rows = conn.execute(
            "SELECT character_id, name, games_played, roles_json, archetypes_json FROM champions ORDER BY games_played DESC, name ASC"
        ).fetchall()

    champions = [
        {
            "character_id": f"agg_{idx}",
            "name": r["name"],
            "games_played": r["games_played"],
            "roles": json.loads(r["roles_json"] or "[]"),
            "archetypes": json.loads(r["archetypes_json"] or "[]"),
        }
        for idx, r in enumerate(champ_rows)
    ]

    dossiers: dict[str, Any] = {}
    graphs: dict[str, Any] = {}
    for t in selected_teams:
        tid = t["team_id"]
        d = get_team_scouting_dossier(store, tid)
        # Keep only aggregate scouting fields + VOD-linked moment summaries (no raw series event feeds)
        d["recent_games"] = [
            {
                "series_id": g["series_id"],
                "game_id": g["game_id"],
                "game_number": g["game_number"],
                "event": g["event"],
                "patch": g["patch"],
                "started_at": g["started_at"],
                "opponent": g["opponent"],
                "side": g["side"],
                "won": g["won"],
                "duration_s": g["duration_s"],
                "youtube_url": g["youtube_url"],
                "vod_offset_s": g["vod_offset_s"],
                "moments": g["moments"][:4],
            }
            for g in d["recent_games"][:6]
        ]
        dossiers[tid] = d
        graphs[tid] = get_team_ontology_graph(store, tid)

    self_scout = get_self_scouting_leaks(store, settings.cloud9_team_id)

    # Aggregate empirical tables (only pairs with >= min_empirical_games)
    emp = compute_empirical_tables(store, min_games=min_empirical_games)
    lane_matchups = [
        {
            "role": m["role"],
            "champion": m["champion"],
            "opponent": m["opponent"],
            "games": m["games"],
            "wins": m["wins"],
            "win_rate": m["win_rate"],
            "delta": m["delta"],
        }
        for m in emp.lane_matchups.values()
    ]
    duo_synergies = [
        {
            "champions": s["champions"],
            "games": s["games"],
            "wins": s["wins"],
            "win_rate": s["win_rate"],
            "lift": s["lift"],
        }
        for s in emp.duo_synergies.values()
    ]

    stats = store.stats_summary()
    return {
        "snapshot_version": "1.0-aggregate-only",
        "license_notice": (
            "Aggregate statistics, compiled playstyle ontology, and public YouTube VOD clip references only. "
            "Contains zero raw GRID event feeds."
        ),
        "health": {
            "status": "ok",
            "cloud9_team_id": settings.cloud9_team_id,
            "gemini_configured": False,
            "vlm_provider": "static_demo",
            "gemini_clip_model": "claude-sonnet-5-5 (pre-compiled)",
            "db_stats": stats,
        },
        "teams": selected_teams,
        "champions": champions,
        "dossiers": dossiers,
        "graphs": graphs,
        "self_scout": {settings.cloud9_team_id: self_scout},
        "empirical": {
            "champ_base": emp.champ_base,
            "lane_matchups": lane_matchups,
            "duo_synergies": duo_synergies,
        },
    }


def export_snapshot_to_file(output_path: Path, max_teams: int = 24) -> dict[str, Any]:
    settings = get_settings()
    store = OntologyStore(settings.resolve_db_path())
    payload = build_aggregate_snapshot(store, max_teams=max_teams)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
    size_kb = round(output_path.stat().st_size / 1024.0, 1)
    return {
        "output_path": str(output_path),
        "size_kb": size_kb,
        "teams": len(payload["teams"]),
        "champions": len(payload["champions"]),
        "lane_matchups": len(payload["empirical"]["lane_matchups"]),
        "duo_synergies": len(payload["empirical"]["duo_synergies"]),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Export aggregate-only demo snapshot for hosted judge deployment.")
    parser.add_argument(
        "--out",
        type=str,
        default=str(PROJECT_ROOT / "frontend" / "public" / "demo-snapshot.json"),
    )
    parser.add_argument("--max-teams", type=int, default=24)
    args = parser.parse_args()
    summary = export_snapshot_to_file(Path(args.out), max_teams=args.max_teams)
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
