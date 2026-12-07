"""CLI for running batch Gemini VLM VOD-to-Ontology analysis from config/vod_manifest.json."""

from __future__ import annotations

import argparse
import asyncio
import json

from backend.config import get_settings
from backend.ontology.store import OntologyStore
from backend.vlm.clip_analyzer import ClipTask, GeminiClipAnalyzer, build_grid_context_for_game
from backend.vlm.ontology_compiler import ingest_clip_analysis_into_ontology
from backend.vlm.vod_sync import load_vod_manifest


async def run_manifest_vlm_batch(max_clips: int = 40, bypass_cache: bool = False) -> dict[str, int]:
    settings = get_settings()
    api_key = settings.effective_gemini_api_key
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not set. Set a paid-tier key in .env to run Gemini VLM clip analysis.")

    store = OntologyStore(settings.resolve_db_path())
    loaded = load_vod_manifest(settings.resolve_vod_manifest_path(), store)
    print(f"Loaded {loaded} VOD links from manifest.")

    tasks: list[ClipTask] = []
    with store.connection() as conn:
        vod_rows = conn.execute("SELECT * FROM vod_links").fetchall()
        for v in vod_rows:
            if not v["game_id"]:
                continue
            moments = conn.execute(
                "SELECT * FROM candidate_moments WHERE game_id = ? ORDER BY game_clock_start_s LIMIT 5",
                (v["game_id"],),
            ).fetchall()
            offset = int(v["vod_game_zero_offset_s"] or 0)
            for m in moments:
                ctx = build_grid_context_for_game(conn, v["game_id"], m["context_summary"])
                tasks.append(
                    ClipTask(
                        series_id=v["series_id"],
                        game_id=v["game_id"],
                        game_number=int(v["game_number"]),
                        moment_type=m["moment_type"],
                        youtube_url=v["youtube_url"],
                        vod_start_s=offset + int(m["game_clock_start_s"]),
                        vod_end_s=offset + int(m["game_clock_end_s"]),
                        grid_context=ctx,
                    )
                )

    tasks = tasks[:max_clips]
    print(f"Running Gemini ({settings.gemini_clip_model}) over {len(tasks)} targeted clips...")
    analyzer = GeminiClipAnalyzer(
        api_key=api_key,
        model=settings.gemini_clip_model,
        cache_dir=settings.resolve_vlm_cache_dir(),
    )
    results = await analyzer.analyze_batch(tasks, bypass_cache=bypass_cache)

    ok_count = 0
    err_count = 0
    total_edges = 0
    total_clips = 0
    for task, res in results:
        if isinstance(res, Exception):
            err_count += 1
            print(f"  [WARN] Failed {task.series_id} G{task.game_number} {task.moment_type}: {res}")
            continue
        ok_count += 1
        merged = ingest_clip_analysis_into_ontology(
            store,
            res,
            series_id=task.series_id,
            game_id=task.game_id,
            game_number=task.game_number,
            youtube_url=task.youtube_url,
        )
        total_edges += merged["edges_updated"]
        total_clips += merged["evidence_clips_added"]

    return {
        "clips_succeeded": ok_count,
        "clips_failed": err_count,
        "edges_updated": total_edges,
        "evidence_clips_added": total_clips,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Run targeted Gemini VLM VOD-to-Ontology extraction.")
    parser.add_argument("--max-clips", type=int, default=40)
    parser.add_argument("--bypass-cache", action="store_true")
    args = parser.parse_args()
    summary = asyncio.run(run_manifest_vlm_batch(max_clips=args.max_clips, bypass_cache=args.bypass_cache))
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
