"""RiftGraph FastAPI application: Scouting, Ontology Graph, Fearless Draft, and Live VOD Studio."""

from __future__ import annotations

import json
import uuid
from typing import Any

from fastapi import BackgroundTasks, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.config import get_settings
from backend.draft.fearless_engine import FearlessDraftState
from backend.draft.predictor import evaluate_fearless_draft, simulate_opponent_action
from backend.ontology.queries import (
    get_self_scouting_leaks,
    get_team_ontology_graph,
    get_team_scouting_dossier,
    list_teams,
)
from backend.ontology.store import OntologyStore
from backend.ontology.taxonomy import ARCHETYPE_LABELS, TRAIT_TAXONOMY
from backend.vlm.anthropic_analyzer import AnthropicClipAnalyzer, calibrate_vod_offset_anthropic
from backend.vlm.clip_analyzer import ClipTask, GeminiClipAnalyzer, build_grid_context_for_game
from backend.vlm.ontology_compiler import ingest_clip_analysis_into_ontology
from backend.vlm.schemas import ClipAnalysisResult
from backend.vlm.vod_sync import calibrate_vod_offset, canonical_youtube_url, extract_youtube_id

app = FastAPI(
    title="RiftGraph API",
    version="0.1.0",
    description="Cloud9 x JetBrains Hackathon 2026 — LoL Video-to-Ontology Scouting & Fearless Draft Engine",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _store() -> OntologyStore:
    settings = get_settings()
    return OntologyStore(settings.resolve_db_path())


class VodAnalyzeRequest(BaseModel):
    youtube_url: str
    series_id: str | None = None
    game_id: str | None = None
    game_number: int = 1
    team_id: str | None = None
    moment_type: str = "custom_window"
    vod_start_s: int = Field(default=600, ge=0)
    vod_end_s: int = Field(default=650, ge=10)
    auto_calibrate_clock: bool = False
    fps: float = Field(default=1.5, ge=0.5, le=4.0)
    commit_to_ontology: bool = True
    manual_context: str = ""


class CommitTraitsRequest(BaseModel):
    series_id: str = "live_vod"
    game_id: str | None = None
    game_number: int = 1
    youtube_url: str
    fallback_team_id: str | None = None
    analysis: ClipAnalysisResult


@app.get("/api/health")
def health() -> dict[str, Any]:
    settings = get_settings()
    store = _store()
    provider = settings.active_vlm_provider
    return {
        "status": "ok",
        "cloud9_team_id": settings.cloud9_team_id,
        "gemini_configured": bool(provider),
        "vlm_provider": provider or "none",
        "gemini_clip_model": settings.active_vlm_model,
        "db_stats": store.stats_summary(),
    }


@app.get("/api/taxonomy")
def get_taxonomy() -> dict[str, Any]:
    return {
        "archetypes": ARCHETYPE_LABELS,
        "traits": [
            {
                "key": t.key,
                "label": t.label,
                "category": t.category,
                "description": t.description,
                "default_counterplay": t.default_counterplay,
                "exploited_by": list(t.exploited_by_archetypes),
            }
            for t in TRAIT_TAXONOMY.values()
        ],
    }


@app.get("/api/teams")
def api_list_teams(
    search: str | None = Query(default=None),
    region: str | None = Query(default=None),
) -> dict[str, Any]:
    return {"teams": list_teams(_store(), search=search, region=region)}


@app.get("/api/champions")
def api_list_champions() -> dict[str, Any]:
    store = _store()
    with store.connection() as conn:
        rows = conn.execute(
            "SELECT character_id, name, games_played, roles_json, archetypes_json FROM champions ORDER BY games_played DESC, name ASC"
        ).fetchall()
    return {
        "champions": [
            {
                "character_id": r["character_id"],
                "name": r["name"],
                "games_played": r["games_played"],
                "roles": json.loads(r["roles_json"] or "[]"),
                "archetypes": json.loads(r["archetypes_json"] or "[]"),
            }
            for r in rows
        ]
    }


@app.get("/api/teams/{team_id}/dossier")
def api_team_dossier(
    team_id: str,
    patch: str | None = Query(default=None),
    side: str | None = Query(default=None),
) -> dict[str, Any]:
    try:
        return get_team_scouting_dossier(_store(), team_id, patch=patch, side=side)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/teams/{team_id}/self-scout")
def api_self_scout(team_id: str) -> dict[str, Any]:
    try:
        return get_self_scouting_leaks(_store(), team_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/ontology/graph/{team_id}")
def api_ontology_graph(
    team_id: str,
    category: str | None = Query(default=None),
    polarity: str | None = Query(default=None),
    min_confidence: float = Query(default=0.0, ge=0.0, le=1.0),
) -> dict[str, Any]:
    try:
        return get_team_ontology_graph(
            _store(),
            team_id,
            category=category,
            polarity=polarity,
            min_confidence=min_confidence,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/draft/evaluate")
def api_draft_evaluate(state: FearlessDraftState) -> dict[str, Any]:
    try:
        return evaluate_fearless_draft(_store(), state)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/draft/simulate-opponent")
def api_draft_simulate_opponent(state: FearlessDraftState) -> dict[str, Any]:
    try:
        return simulate_opponent_action(_store(), state)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


def _update_vod_job(
    store: OntologyStore,
    job_id: str,
    *,
    status: str,
    progress_pct: int,
    status_message: str,
    result: dict[str, Any] | None = None,
) -> None:
    with store.connection() as conn:
        conn.execute(
            """
            UPDATE vod_analysis_jobs
            SET status = ?, progress_pct = ?, status_message = ?, result_json = ?, updated_at = CURRENT_TIMESTAMP
            WHERE job_id = ?
            """,
            (status, progress_pct, status_message, json.dumps(result or {}), job_id),
        )


def _run_vod_job_sync(job_id: str, req: VodAnalyzeRequest) -> None:
    settings = get_settings()
    store = _store()
    provider = settings.active_vlm_provider
    if not provider:
        _update_vod_job(
            store,
            job_id,
            status="failed",
            progress_pct=100,
            status_message="No VLM API key configured in .env (set ANTHROPIC_API_KEY or GEMINI_API_KEY).",
        )
        return

    try:
        canon_url = canonical_youtube_url(req.youtube_url)
        start_s = req.vod_start_s
        end_s = req.vod_end_s

        if req.auto_calibrate_clock:
            _update_vod_job(
                store,
                job_id,
                status="running",
                progress_pct=20,
                status_message=f"Calibrating broadcast HUD clock with {provider}...",
            )
            if provider == "anthropic":
                offset = calibrate_vod_offset_anthropic(
                    canon_url, settings.effective_anthropic_api_key or ""
                )
            else:
                offset = calibrate_vod_offset(
                    canon_url, settings.effective_gemini_api_key or "", model=settings.gemini_clip_model
                )
            if offset is not None:
                start_s = offset + req.vod_start_s
                end_s = offset + req.vod_end_s

        _update_vod_job(
            store,
            job_id,
            status="running",
            progress_pct=45,
            status_message=f"Analyzing clip window {start_s}s–{end_s}s with {settings.active_vlm_model}...",
        )

        with store.connection() as conn:
            if req.game_id:
                ctx = build_grid_context_for_game(conn, req.game_id, req.manual_context)
            else:
                ctx = req.manual_context or "Pro League of Legends broadcast match clip."

        task = ClipTask(
            series_id=req.series_id or "live_vod",
            game_id=req.game_id,
            game_number=req.game_number,
            moment_type=req.moment_type,
            youtube_url=canon_url,
            vod_start_s=start_s,
            vod_end_s=end_s,
            grid_context=ctx,
            fps=req.fps,
        )

        if provider == "anthropic":
            analyzer = AnthropicClipAnalyzer(
                api_key=settings.effective_anthropic_api_key or "",
                model=settings.anthropic_clip_model,
                cache_dir=settings.resolve_vlm_cache_dir(),
            )
            analysis = analyzer.analyze_clip_sync(task)
        else:
            g_analyzer = GeminiClipAnalyzer(
                api_key=settings.effective_gemini_api_key or "",
                model=settings.gemini_clip_model,
                cache_dir=settings.resolve_vlm_cache_dir(),
            )
            analysis = g_analyzer.analyze_clip_sync(task)

        merged_info: dict[str, Any] = {"edges_updated": 0, "evidence_clips_added": 0}
        if req.commit_to_ontology:
            _update_vod_job(
                store,
                job_id,
                status="running",
                progress_pct=85,
                status_message="Compiling extracted traits into Playstyle & Draft Ontology...",
            )
            merged_info = ingest_clip_analysis_into_ontology(
                store,
                analysis,
                series_id=task.series_id,
                game_id=task.game_id,
                game_number=task.game_number,
                youtube_url=canon_url,
                fallback_team_id=req.team_id,
            )

        _update_vod_job(
            store,
            job_id,
            status="completed",
            progress_pct=100,
            status_message=f"Extracted {len(analysis.traits)} playstyle trait(s) and linked VOD evidence.",
            result={
                "youtube_url": canon_url,
                "vod_start_s": start_s,
                "vod_end_s": end_s,
                "analysis": analysis.model_dump(),
                "ontology_merge": merged_info,
            },
        )
    except Exception as exc:
        _update_vod_job(
            store,
            job_id,
            status="failed",
            progress_pct=100,
            status_message=f"VOD analysis error: {exc}",
        )


@app.post("/api/vod/analyze")
def api_vod_analyze(req: VodAnalyzeRequest, background_tasks: BackgroundTasks) -> dict[str, Any]:
    if not extract_youtube_id(req.youtube_url):
        raise HTTPException(status_code=400, detail="Please provide a valid public YouTube VOD URL.")
    if req.vod_end_s <= req.vod_start_s:
        raise HTTPException(status_code=400, detail="vod_end_s must be greater than vod_start_s.")
    if req.vod_end_s - req.vod_start_s > 180:
        raise HTTPException(
            status_code=400,
            detail="Clip window must be <= 180 seconds for targeted high-signal VLM analysis.",
        )

    store = _store()
    job_id = f"vod_{uuid.uuid4().hex[:12]}"
    canon = canonical_youtube_url(req.youtube_url)
    with store.connection() as conn:
        conn.execute(
            """
            INSERT INTO vod_analysis_jobs (job_id, status, youtube_url, series_id, game_id, game_number, progress_pct, status_message)
            VALUES (?, 'queued', ?, ?, ?, ?, 5, 'Queued for Gemini VLM clip analysis...')
            """,
            (job_id, canon, req.series_id, req.game_id, req.game_number),
        )
    background_tasks.add_task(_run_vod_job_sync, job_id, req)
    return {"job_id": job_id, "status": "queued", "youtube_url": canon}


@app.get("/api/vod/jobs/{job_id}")
def api_vod_job_status(job_id: str) -> dict[str, Any]:
    store = _store()
    with store.connection() as conn:
        row = conn.execute("SELECT * FROM vod_analysis_jobs WHERE job_id = ?", (job_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"Job {job_id} not found")
    return {
        "job_id": row["job_id"],
        "status": row["status"],
        "youtube_url": row["youtube_url"],
        "progress_pct": row["progress_pct"],
        "status_message": row["status_message"],
        "result": json.loads(row["result_json"] or "{}"),
        "updated_at": row["updated_at"],
    }


@app.post("/api/vod/commit")
def api_vod_commit(req: CommitTraitsRequest) -> dict[str, Any]:
    """Manually commit a reviewed ClipAnalysisResult into the Playstyle & Draft Ontology."""
    merged = ingest_clip_analysis_into_ontology(
        _store(),
        req.analysis,
        series_id=req.series_id,
        game_id=req.game_id,
        game_number=req.game_number,
        youtube_url=req.youtube_url,
        fallback_team_id=req.fallback_team_id,
    )
    return {"status": "committed", **merged}


@app.get("/api/vod/jobs")
def api_vod_recent_jobs() -> dict[str, Any]:
    store = _store()
    with store.connection() as conn:
        rows = conn.execute(
            "SELECT job_id, status, youtube_url, progress_pct, status_message, updated_at FROM vod_analysis_jobs ORDER BY created_at DESC LIMIT 15"
        ).fetchall()
    return {"jobs": [dict(r) for r in rows]}
