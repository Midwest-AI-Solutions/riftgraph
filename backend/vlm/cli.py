"""CLI for batch VLM (Anthropic Claude Vision or Gemini) VOD-to-Ontology extraction & clock calibration."""

from __future__ import annotations

import argparse
import asyncio
import json

from backend.config import get_settings
from backend.ontology.store import OntologyStore
from backend.vlm.anthropic_analyzer import AnthropicClipAnalyzer, calibrate_vod_offset_anthropic
from backend.vlm.clip_analyzer import ClipTask, GeminiClipAnalyzer, build_grid_context_for_game
from backend.vlm.ontology_compiler import ingest_clip_analysis_into_ontology
from backend.vlm.vod_sync import calibrate_vod_offset, load_vod_manifest


def calibrate_manifest_clocks() -> int:
    """Auto-calibrate exact 00:00 game offsets for every entry in config/vod_manifest.json."""
    settings = get_settings()
    provider = settings.active_vlm_provider
    if not provider:
        raise RuntimeError("No VLM API key configured (set ANTHROPIC_API_KEY or GEMINI_API_KEY in .env).")

    mpath = settings.resolve_vod_manifest_path()
    entries = json.loads(mpath.read_text(encoding="utf-8"))
    calibrated = 0
    for item in entries:
        if item.get("calibrated_by") == "vlm_hud_clock":
            print(f"  [SKIP] {item['series_id']} G{item['game_number']} already calibrated ({item['vod_game_zero_offset_s']}s)", flush=True)
            continue
        url = item["youtube_url"]
        print(f"  [CALIBRATE] {item['series_id']} G{item['game_number']} ({url})...", flush=True)
        if provider == "anthropic":
            offset = calibrate_vod_offset_anthropic(url, settings.effective_anthropic_api_key or "")
        else:
            offset = calibrate_vod_offset(url, settings.effective_gemini_api_key or "", model=settings.gemini_clip_model)
        if offset is not None:
            item["vod_game_zero_offset_s"] = offset
            item["calibrated_by"] = "vlm_hud_clock"
            calibrated += 1
            print(f"    -> exact 00:00 offset = {offset}s", flush=True)
        else:
            print("    -> could not read HUD clock; keeping estimate", flush=True)

    mpath.write_text(json.dumps(entries, indent=2) + "\n", encoding="utf-8")
    return calibrated


async def run_manifest_vlm_batch(
    max_clips: int = 24,
    clips_per_game: int = 3,
    bypass_cache: bool = False,
    calibrate: bool = False,
) -> dict[str, int]:
    settings = get_settings()
    provider = settings.active_vlm_provider
    if not provider:
        raise RuntimeError("No VLM API key configured (set ANTHROPIC_API_KEY or GEMINI_API_KEY in .env).")

    if calibrate:
        cal = calibrate_manifest_clocks()
        print(f"Calibrated {cal} VOD HUD clock offset(s).", flush=True)

    store = OntologyStore(settings.resolve_db_path())
    loaded = load_vod_manifest(settings.resolve_vod_manifest_path(), store)
    print(f"Loaded {loaded} VOD links from manifest (provider={provider}, model={settings.active_vlm_model}).", flush=True)

    # Prioritize highest-value coaching windows per game
    priority_order = [
        "first_grubs_setup",
        "first_drake_setup",
        "decisive_teamfight",
        "baron_setup",
        "first_blood_tempo",
        "level_1_setup",
    ]

    tasks: list[ClipTask] = []
    with store.connection() as conn:
        vod_rows = conn.execute("SELECT * FROM vod_links ORDER BY series_id DESC, game_number ASC").fetchall()
        for v in vod_rows:
            if not v["game_id"]:
                continue
            moments = conn.execute(
                "SELECT * FROM candidate_moments WHERE game_id = ?",
                (v["game_id"],),
            ).fetchall()
            moments_sorted = sorted(
                moments,
                key=lambda m: priority_order.index(m["moment_type"]) if m["moment_type"] in priority_order else 99,
            )[:clips_per_game]
            offset = int(v["vod_game_zero_offset_s"] or 0)
            for m in moments_sorted:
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
    print(f"Running {provider} ({settings.active_vlm_model}) over {len(tasks)} targeted clips...", flush=True)

    if provider == "anthropic":
        analyzer = AnthropicClipAnalyzer(
            api_key=settings.effective_anthropic_api_key or "",
            model=settings.anthropic_clip_model,
            cache_dir=settings.resolve_vlm_cache_dir(),
            max_concurrency=4,
            num_frames=6,
        )
    else:
        analyzer = GeminiClipAnalyzer(
            api_key=settings.effective_gemini_api_key or "",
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
            print(f"  [WARN] Failed {task.series_id} G{task.game_number} {task.moment_type}: {res}", flush=True)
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
        print(
            f"  [OK] {task.series_id} G{task.game_number} {task.moment_type}: "
            f"+{len(res.traits)} traits ({merged['evidence_clips_added']} clips)",
            flush=True,
        )

    return {
        "provider": provider,  # type: ignore[dict-item]
        "clips_succeeded": ok_count,
        "clips_failed": err_count,
        "edges_updated": total_edges,
        "evidence_clips_added": total_clips,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Run targeted VLM VOD-to-Ontology extraction.")
    parser.add_argument("--max-clips", type=int, default=21)
    parser.add_argument("--clips-per-game", type=int, default=3)
    parser.add_argument("--calibrate", action="store_true", help="Auto-calibrate broadcast HUD 00:00 offsets first.")
    parser.add_argument("--bypass-cache", action="store_true")
    args = parser.parse_args()
    summary = asyncio.run(
        run_manifest_vlm_batch(
            max_clips=args.max_clips,
            clips_per_game=args.clips_per_game,
            bypass_cache=args.bypass_cache,
            calibrate=args.calibrate,
        )
    )
    print(json.dumps(summary, indent=2), flush=True)


if __name__ == "__main__":
    main()
