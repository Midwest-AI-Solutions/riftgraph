"""Targeted Gemini VLM video clip analyzer with YouTube offset slicing, caching, and Pydantic outputs."""

from __future__ import annotations

import asyncio
import hashlib
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from google import genai
from google.genai import types

from backend.ontology.taxonomy import TRAIT_TAXONOMY
from backend.vlm.schemas import ClipAnalysisResult
from backend.vlm.vod_sync import canonical_youtube_url

PROMPT_VERSION = "v1.0"


@dataclass
class ClipTask:
    series_id: str
    game_id: str | None
    game_number: int
    moment_type: str
    youtube_url: str
    vod_start_s: int
    vod_end_s: int
    grid_context: str
    fps: float = 1.5


def _build_taxonomy_prompt_block() -> str:
    lines = []
    for key, defn in TRAIT_TAXONOMY.items():
        lines.append(f"- `{key}` ({defn.category}): {defn.description}")
    return "\n".join(lines)


def _build_clip_prompt(task: ClipTask) -> str:
    return (
        "You are a professional League of Legends head analyst working for Cloud9 Kia.\n"
        f"You are reviewing a targeted {task.vod_end_s - task.vod_start_s}-second broadcast clip "
        f"(video seconds {task.vod_start_s}s to {task.vod_end_s}s) flagged as `{task.moment_type}`.\n\n"
        "MATCH CONTEXT (from official GRID telemetry — trust these exact names/champions):\n"
        f"{task.grid_context}\n\n"
        "YOUR JOB:\n"
        "Extract ONLY qualitative coaching observations visible in the video that raw box-score stats miss:\n"
        "- Wave state & lane priority before roams/dives\n"
        "- Jungle pathing tempo, invade posture, or objective setup timing\n"
        "- Teamfight positioning, engage sync, flank angles, carry tether/spacing mistakes\n"
        "- Vision/warding discipline or visible off-comfort champion execution\n\n"
        "RULES:\n"
        "1. Prefer canonical `trait_key` values from this controlled LoL ontology taxonomy:\n"
        f"{_build_taxonomy_prompt_block()}\n"
        "2. Ground every trait in a specific visible action and set `exact_timestamp_s` strictly between "
        f"{task.vod_start_s} and {task.vod_end_s}.\n"
        "3. Do NOT fabricate gold counts, CS numbers, or off-screen events.\n"
        "4. Return 2 to 5 high-signal traits with actionable `counterplay_hint` for Cloud9's draft or early-game plan."
    )


class GeminiClipAnalyzer:
    """Async batch clip analyzer powered by google-genai with deterministic disk caching."""

    def __init__(
        self,
        api_key: str,
        *,
        model: str = "gemini-2.5-flash",
        cache_dir: Path | None = None,
        max_concurrency: int = 4,
    ):
        self.api_key = api_key
        self.model = model
        self.cache_dir = cache_dir
        self.max_concurrency = max_concurrency
        if self.cache_dir:
            self.cache_dir.mkdir(parents=True, exist_ok=True)
        self._client = genai.Client(api_key=api_key)

    def _cache_path(self, task: ClipTask) -> Path | None:
        if not self.cache_dir:
            return None
        key_raw = json.dumps(
            {
                "v": PROMPT_VERSION,
                "model": self.model,
                "url": canonical_youtube_url(task.youtube_url),
                "start": task.vod_start_s,
                "end": task.vod_end_s,
                "fps": task.fps,
                "moment": task.moment_type,
            },
            sort_keys=True,
        )
        digest = hashlib.sha256(key_raw.encode("utf-8")).hexdigest()[:24]
        return self.cache_dir / f"clip_{digest}.json"

    def analyze_clip_sync(self, task: ClipTask, *, bypass_cache: bool = False) -> ClipAnalysisResult:
        cpath = self._cache_path(task)
        if not bypass_cache and cpath and cpath.exists():
            return ClipAnalysisResult.model_validate_json(cpath.read_text(encoding="utf-8"))

        canon_url = canonical_youtube_url(task.youtube_url)
        video_part = types.Part(
            file_data=types.FileData(file_uri=canon_url, mime_type="video/mp4"),
            video_metadata=types.VideoMetadata(
                start_offset=f"{task.vod_start_s}s",
                end_offset=f"{task.vod_end_s}s",
                fps=task.fps,
            ),
        )
        prompt = _build_clip_prompt(task)
        response = self._client.models.generate_content(
            model=self.model,
            contents=[video_part, prompt],
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=ClipAnalysisResult,
                temperature=0.2,
            ),
        )
        parsed: ClipAnalysisResult | None = response.parsed
        if parsed is None:
            parsed = ClipAnalysisResult.model_validate_json(response.text or "{}")

        # Clamp timestamps defensively inside requested window
        for tr in parsed.traits:
            if tr.exact_timestamp_s < task.vod_start_s or tr.exact_timestamp_s > task.vod_end_s:
                tr.exact_timestamp_s = (task.vod_start_s + task.vod_end_s) // 2

        if cpath:
            cpath.write_text(parsed.model_dump_json(indent=2), encoding="utf-8")
        return parsed

    def analyze_local_video_sync(
        self,
        video_path: Path,
        moment_type: str,
        grid_context: str,
        *,
        fps: float = 1.5,
    ) -> ClipAnalysisResult:
        """Analyze a private local scrim .mp4 clip via Gemini Files API."""
        uploaded = self._client.files.upload(file=str(video_path))
        try:
            task = ClipTask(
                series_id="scrim",
                game_id=None,
                game_number=1,
                moment_type=moment_type,
                youtube_url=video_path.name,
                vod_start_s=0,
                vod_end_s=60,
                grid_context=grid_context,
                fps=fps,
            )
            response = self._client.models.generate_content(
                model=self.model,
                contents=[uploaded, _build_clip_prompt(task)],
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=ClipAnalysisResult,
                    temperature=0.2,
                ),
            )
            return response.parsed or ClipAnalysisResult.model_validate_json(response.text or "{}")
        finally:
            try:
                self._client.files.delete(name=uploaded.name)
            except Exception:
                pass

    async def analyze_batch(
        self,
        tasks: list[ClipTask],
        *,
        bypass_cache: bool = False,
    ) -> list[tuple[ClipTask, ClipAnalysisResult | Exception]]:
        sem = asyncio.Semaphore(self.max_concurrency)

        async def _run_one(t: ClipTask) -> tuple[ClipTask, ClipAnalysisResult | Exception]:
            async with sem:
                try:
                    res = await asyncio.to_thread(self.analyze_clip_sync, t, bypass_cache=bypass_cache)
                    return (t, res)
                except Exception as exc:
                    return (t, exc)

        return await asyncio.gather(*[_run_one(t) for t in tasks])


def build_grid_context_for_game(store_conn: Any, game_id: str, moment_summary: str = "") -> str:
    """Build compact, license-safe match context string (rosters + side + event) for VLM grounding."""
    game = store_conn.execute(
        """
        SELECT g.*, s.event FROM games g JOIN series s ON s.series_id = g.series_id
        WHERE g.game_id = ?
        """,
        (game_id,),
    ).fetchone()
    if not game:
        return moment_summary or "Pro League of Legends match clip."

    rosters = store_conn.execute(
        """
        SELECT side, team_name, player_name, character_name, inferred_role
        FROM rosters WHERE game_id = ?
        ORDER BY side, inferred_role
        """,
        (game_id,),
    ).fetchall()
    blue_lines = [
        f"  - {r['inferred_role']}: {r['player_name']} ({r['character_name']})"
        for r in rosters
        if r["side"] == "blue"
    ]
    red_lines = [
        f"  - {r['inferred_role']}: {r['player_name']} ({r['character_name']})"
        for r in rosters
        if r["side"] == "red"
    ]
    return (
        f"Event: {game['event']} | Patch {game['patch']} | Game {game['game_number']}\n"
        f"Blue Side ({game['blue_team_name']}):\n" + "\n".join(blue_lines) + "\n"
        f"Red Side ({game['red_team_name']}):\n" + "\n".join(red_lines) + "\n"
        f"Flagged Moment Context: {moment_summary}"
    )
