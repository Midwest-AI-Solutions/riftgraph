"""CLI entrypoint to ingest GRID LoL metadata + parallel streaming feeds and compile base ontology."""

from __future__ import annotations

import argparse
import json
import os
import time
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from typing import Any

from backend.config import get_settings
from backend.ingest.grid_meta import ingest_grid_metadata
from backend.ingest.grid_stream import ParsedGameTelemetry, parse_series_feed
from backend.ingest.moment_detector import CandidateMoment, detect_high_leverage_moments
from backend.ontology.grid_compiler import compile_grid_ontology
from backend.ontology.store import OntologyStore
from backend.vlm.vod_sync import load_vod_manifest


def _parse_series_worker(
    args: tuple[
        str,
        str,
        set[str],
        dict[str, int],
        dict[str, set[str]],
        dict[str, str],
        dict[str, dict[str, str]],
    ],
) -> tuple[str, list[ParsedGameTelemetry], list[CandidateMoment]]:
    feed_path_str, sid, vgames, gnums, jgs, winners, sides = args
    parsed = parse_series_feed(
        feed_path=Path(feed_path_str),
        series_id=sid,
        valid_game_ids=vgames,
        game_number_by_id=gnums,
        jungler_player_ids_by_game=jgs,
        game_winner_by_id=winners,
        game_sides_by_id=sides,
    )
    moments: list[CandidateMoment] = []
    for pg in parsed:
        moments.extend(detect_high_leverage_moments(pg))
    return (sid, parsed, moments)


def run_full_ingestion(
    data_dir: Path,
    store: OntologyStore,
    *,
    rebuild: bool = False,
    max_series: int | None = None,
    team_filter: str | None = None,
    workers: int | None = None,
) -> dict[str, int]:
    """Run metadata ingest, parallel streaming event ingest, moment detection, and base GRID ontology compile."""
    t0 = time.perf_counter()
    if rebuild:
        store.reset()

    meta_counts = ingest_grid_metadata(data_dir, store)
    print(f"[1/3] Loaded GRID metadata in {time.perf_counter() - t0:.1f}s: {meta_counts}", flush=True)

    with store.connection() as conn:
        series_rows = conn.execute(
            "SELECT series_id, file_relpath, teams_label FROM series ORDER BY scheduled_start DESC"
        ).fetchall()
        games_rows = conn.execute(
            """
            SELECT series_id, game_id, game_number, winner_team_id, blue_team_id, red_team_id
            FROM games WHERE session_valid = 1
            """
        ).fetchall()
        jg_rows = conn.execute(
            "SELECT game_id, player_id FROM rosters WHERE inferred_role = 'JUNGLE'"
        ).fetchall()

    valid_games_by_series: dict[str, set[str]] = defaultdict(set)
    game_num_by_id: dict[str, int] = {}
    game_winner_by_id: dict[str, str] = {}
    game_sides_by_id: dict[str, dict[str, str]] = {}
    for g in games_rows:
        valid_games_by_series[g["series_id"]].add(g["game_id"])
        game_num_by_id[g["game_id"]] = g["game_number"]
        game_winner_by_id[g["game_id"]] = g["winner_team_id"] or ""
        game_sides_by_id[g["game_id"]] = {
            g["blue_team_id"]: "blue",
            g["red_team_id"]: "red",
        }

    junglers_by_game: dict[str, set[str]] = defaultdict(set)
    for r in jg_rows:
        junglers_by_game[r["game_id"]].add(r["player_id"])

    if team_filter:
        series_rows = [s for s in series_rows if team_filter.lower() in (s["teams_label"] or "").lower()]
    if max_series is not None:
        series_rows = series_rows[:max_series]

    job_args: list[tuple[Any, ...]] = []
    for s in series_rows:
        sid = s["series_id"]
        vgames = valid_games_by_series.get(sid)
        if not vgames:
            continue
        feed_path = data_dir / s["file_relpath"]
        if not feed_path.exists():
            continue
        job_args.append(
            (
                str(feed_path),
                sid,
                vgames,
                {gid: game_num_by_id[gid] for gid in vgames},
                {gid: junglers_by_game.get(gid, set()) for gid in vgames},
                {gid: game_winner_by_id.get(gid, "") for gid in vgames},
                {gid: game_sides_by_id.get(gid, {}) for gid in vgames},
            )
        )

    t1 = time.perf_counter()
    num_workers = workers or max(1, min(8, (os.cpu_count() or 4)))
    draft_count = 0
    macro_count = 0
    moment_count = 0
    completed = 0

    with store.connection() as conn, ProcessPoolExecutor(max_workers=num_workers) as pool:
        futures = [pool.submit(_parse_series_worker, ja) for ja in job_args]
        for fut in as_completed(futures):
            _sid, parsed_games, moments = fut.result()
            completed += 1

            for pg in parsed_games:
                conn.execute(
                    "UPDATE games SET duration_s = ? WHERE game_id = ?",
                    (pg.duration_s, pg.game_id),
                )
                if pg.draft_actions:
                    conn.executemany(
                        """
                        INSERT OR REPLACE INTO draft_actions (
                            series_id, game_id, game_number, seq_idx, team_id, side,
                            action_type, character_name, slot_code
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        [
                            (
                                d.series_id,
                                d.game_id,
                                d.game_number,
                                d.seq_idx,
                                d.team_id,
                                d.side,
                                d.action_type,
                                d.character_name,
                                d.slot_code,
                            )
                            for d in pg.draft_actions
                        ],
                    )
                    draft_count += len(pg.draft_actions)

                if pg.macro_by_team:
                    conn.executemany(
                        """
                        INSERT OR REPLACE INTO macro_metrics (
                            series_id, game_id, game_number, team_id, side, won,
                            kills, deaths, towers_destroyed, first_tower,
                            dragons, first_drake, void_grubs, first_grubs,
                            rift_heralds, barons, first_blood, first_blood_time_s,
                            jg_early_top_pct, jg_early_mid_pct, jg_early_bot_pct,
                            early_kills_14, early_deaths_14, duration_s
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        [
                            (
                                m.series_id,
                                m.game_id,
                                m.game_number,
                                m.team_id,
                                m.side,
                                m.won,
                                m.kills,
                                m.deaths,
                                m.towers_destroyed,
                                m.first_tower,
                                m.dragons,
                                m.first_drake,
                                m.void_grubs,
                                m.first_grubs,
                                m.rift_heralds,
                                m.barons,
                                m.first_blood,
                                m.first_blood_time_s,
                                m.jg_early_top_pct,
                                m.jg_early_mid_pct,
                                m.jg_early_bot_pct,
                                m.early_kills_14,
                                m.early_deaths_14,
                                m.duration_s,
                            )
                            for m in pg.macro_by_team.values()
                        ],
                    )
                    macro_count += len(pg.macro_by_team)

            if moments:
                conn.executemany(
                    """
                    INSERT OR REPLACE INTO candidate_moments (
                        moment_id, series_id, game_id, game_number, moment_type,
                        game_clock_start_s, game_clock_end_s, involved_players_json, context_summary
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    [
                        (
                            m.moment_id,
                            m.series_id,
                            m.game_id,
                            m.game_number,
                            m.moment_type,
                            m.game_clock_start_s,
                            m.game_clock_end_s,
                            json.dumps(m.involved_players),
                            m.context_summary,
                        )
                        for m in moments
                    ],
                )
                moment_count += len(moments)

            if completed % 100 == 0 or completed == len(job_args):
                print(
                    f"[2/3] Streamed {completed}/{len(job_args)} series ({num_workers} workers) "
                    f"({draft_count} draft actions, {macro_count} macro rows, {moment_count} moments) "
                    f"in {time.perf_counter() - t1:.1f}s",
                    flush=True,
                )

    t2 = time.perf_counter()
    ont_counts = compile_grid_ontology(store)
    vod_count = load_vod_manifest(get_settings().resolve_vod_manifest_path(), store)
    print(f"[3/3] Compiled GRID base ontology in {time.perf_counter() - t2:.1f}s (loaded {vod_count} VOD links): {ont_counts}", flush=True)

    return store.stats_summary()


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest official GRID LoL starter corpus into RiftGraph.")
    parser.add_argument("--rebuild", action="store_true", help="Drop and rebuild SQLite database from scratch.")
    parser.add_argument("--max-series", type=int, default=None, help="Limit number of series feeds streamed.")
    parser.add_argument("--team", type=str, default=None, help="Only stream feeds matching team substring.")
    parser.add_argument("--workers", type=int, default=None, help="Parallel parser worker count.")
    args = parser.parse_args()

    settings = get_settings()
    data_dir = settings.resolve_data_dir()
    store = OntologyStore(settings.resolve_db_path())
    summary = run_full_ingestion(
        data_dir,
        store,
        rebuild=args.rebuild,
        max_series=args.max_series,
        team_filter=args.team,
        workers=args.workers,
    )
    print("Final DB Summary:", json.dumps(summary, indent=2), flush=True)


if __name__ == "__main__":
    main()
