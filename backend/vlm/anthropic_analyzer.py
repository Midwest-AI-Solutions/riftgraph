"""Anthropic Claude Vision multi-frame clip analyzer & HUD clock calibrator for YouTube VODs."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import json
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any

import anthropic

from backend.vlm.clip_analyzer import PROMPT_VERSION, ClipTask, _build_clip_prompt
from backend.vlm.schemas import ClipAnalysisResult
from backend.vlm.vod_sync import canonical_youtube_url, parse_mmss_to_seconds

# Cache resolved direct media stream URLs in-process during a batch run (avoid calling yt-dlp per clip)
_STREAM_URL_CACHE: dict[str, str] = {}


def _resolve_yt_dlp_bin() -> str:
    """Find yt-dlp inside the active virtualenv or PATH."""
    import sys

    venv_bin = Path(sys.executable).parent / "yt-dlp"
    if venv_bin.exists():
        return str(venv_bin)
    found = shutil.which("yt-dlp")
    if not found:
        raise RuntimeError("yt-dlp executable not found in virtualenv or PATH.")
    return found


def _resolve_ffmpeg_bin() -> str:
    found = shutil.which("ffmpeg")
    if not found:
        raise RuntimeError("ffmpeg executable not found in PATH.")
    return found


def resolve_youtube_stream_url(youtube_url: str) -> str:
    """Resolve a direct seekable MP4/WebM video stream URL via yt-dlp (cached per VOD)."""
    canon = canonical_youtube_url(youtube_url)
    if canon in _STREAM_URL_CACHE:
        return _STREAM_URL_CACHE[canon]

    yt_dlp = _resolve_yt_dlp_bin()
    cmd = [
        yt_dlp,
        "--no-playlist",
        "--no-warnings",
        "-g",
        "-f",
        "best[height<=720][vcodec^=avc1]/bestvideo[height<=720][vcodec^=avc1]/best[height<=480]/best[height<=720]/best",
        canon,
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=45, check=False)
    if proc.returncode != 0 or not proc.stdout.strip():
        raise RuntimeError(f"yt-dlp stream resolution failed for {canon}: {proc.stderr.strip()[:300]}")
    # First line is the video stream URL
    stream_url = proc.stdout.strip().splitlines()[0].strip()
    _STREAM_URL_CACHE[canon] = stream_url
    return stream_url


def extract_youtube_frames(
    youtube_url: str,
    start_s: int,
    end_s: int,
    *,
    num_frames: int = 6,
    width: int = 960,
) -> list[tuple[int, bytes]]:
    """Seek directly to N evenly-spaced timestamps via H.264 HTTP range requests (fast keyframe grab)."""
    stream_url = resolve_youtube_stream_url(youtube_url)
    ffmpeg = _resolve_ffmpeg_bin()
    duration = max(4, end_s - start_s)
    count = max(1, num_frames)

    timestamps = (
        [max(0, start_s)]
        if count == 1
        else [int(max(0, start_s) + i * (duration / (count - 1))) for i in range(count)]
    )

    result: list[tuple[int, bytes]] = []
    with tempfile.TemporaryDirectory(prefix="rg_frames_") as tmpdir:
        for idx, ts in enumerate(timestamps):
            out_file = Path(tmpdir) / f"frame_{idx:03d}.jpg"
            cmd = [
                ffmpeg,
                "-hide_banner",
                "-loglevel",
                "error",
                "-ss",
                str(ts),
                "-i",
                stream_url,
                "-frames:v",
                "1",
                "-vf",
                f"scale={width}:-2",
                "-q:v",
                "5",
                str(out_file),
            ]
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=25, check=False)
            if proc.returncode == 0 and out_file.exists():
                result.append((ts, out_file.read_bytes()))

    if not result:
        raise RuntimeError(f"ffmpeg frame extraction produced 0 frames for ({start_s}s-{end_s}s)")
    return result


def calibrate_vod_offset_anthropic(
    youtube_url: str,
    api_key: str,
    *,
    model: str = "claude-haiku-5-5",
    probe_seconds: tuple[int, ...] = (600, 900, 1200, 360),
) -> int | None:
    """Sample single broadcast frames until gameplay HUD clock is visible and compute 00:00 VOD offset."""
    client = anthropic.Anthropic(api_key=api_key)
    tool_schema: dict[str, Any] = {
        "name": "report_hud_clock",
        "description": "Report the exact in-game broadcast scoreboard clock (MM:SS) visible at the top-center of the League of Legends HUD.",
        "input_schema": {
            "type": "object",
            "properties": {
                "is_in_gameplay": {
                    "type": "boolean",
                    "description": "True if active Summoner's Rift gameplay with top scoreboard is visible (not champ select, replay, or analyst desk).",
                },
                "hud_clock_mmss": {
                    "type": ["string", "null"],
                    "description": "In-game clock formatted MM:SS (e.g. '04:12' or '12:05'), or null if not readable.",
                },
            },
            "required": ["is_in_gameplay", "hud_clock_mmss"],
        },
    }

    for probe_s in probe_seconds:
        try:
            frames = extract_youtube_frames(
                youtube_url, probe_s, probe_s + 4, num_frames=1, width=1024
            )
        except Exception:
            continue
        if not frames:
            continue
        ts_s, jpg_bytes = frames[0]
        b64 = base64.standard_b64encode(jpg_bytes).decode("ascii")
        resp = client.messages.create(
            model=model,
            max_tokens=1024,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "image",
                            "source": {"type": "base64", "media_type": "image/jpeg", "data": b64},
                        },
                        {
                            "type": "text",
                            "text": (
                                "Inspect the top-center scoreboard of this League of Legends broadcast frame. "
                                "If this is live gameplay (not champ select, pause, or replay), return ONLY raw JSON: "
                                "{\"is_in_gameplay\": true, \"hud_clock_mmss\": \"MM:SS\"} "
                                "otherwise {\"is_in_gameplay\": false, \"hud_clock_mmss\": null}."
                            ),
                        },
                    ],
                }
            ],
        )
        raw = "".join(b.text for b in resp.content if getattr(b, "type", None) == "text").strip()
        s_idx, e_idx = raw.find("{"), raw.rfind("}")
        if s_idx != -1 and e_idx != -1:
            try:
                inp = json.loads(raw[s_idx : e_idx + 1])
                if inp.get("is_in_gameplay") and inp.get("hud_clock_mmss"):
                    game_s = parse_mmss_to_seconds(str(inp["hud_clock_mmss"]))
                    if game_s is not None and game_s <= ts_s:
                        return max(0, ts_s - game_s)
            except json.JSONDecodeError:
                pass
    return None


class AnthropicClipAnalyzer:
    """Async multi-frame Claude Vision clip analyzer with forced Pydantic JSON tool-use and caching."""

    def __init__(
        self,
        api_key: str,
        *,
        model: str = "claude-sonnet-5-5",
        cache_dir: Path | None = None,
        max_concurrency: int = 4,
        num_frames: int = 6,
    ):
        self.api_key = api_key
        self.model = model
        self.cache_dir = cache_dir
        self.max_concurrency = max_concurrency
        self.num_frames = num_frames
        if self.cache_dir:
            self.cache_dir.mkdir(parents=True, exist_ok=True)
        self._client = anthropic.Anthropic(api_key=api_key)

    def _cache_path(self, task: ClipTask) -> Path | None:
        if not self.cache_dir:
            return None
        key_raw = json.dumps(
            {
                "v": PROMPT_VERSION,
                "provider": "anthropic",
                "model": self.model,
                "url": canonical_youtube_url(task.youtube_url),
                "start": task.vod_start_s,
                "end": task.vod_end_s,
                "frames": self.num_frames,
                "moment": task.moment_type,
            },
            sort_keys=True,
        )
        digest = hashlib.sha256(key_raw.encode()).hexdigest()[:24]
        return self.cache_dir / f"claude_clip_{digest}.json"

    def analyze_clip_sync(self, task: ClipTask, *, bypass_cache: bool = False) -> ClipAnalysisResult:
        cpath = self._cache_path(task)
        if not bypass_cache and cpath and cpath.exists():
            return ClipAnalysisResult.model_validate_json(cpath.read_text(encoding="utf-8"))

        frames = extract_youtube_frames(
            task.youtube_url,
            task.vod_start_s,
            task.vod_end_s,
            num_frames=self.num_frames,
            width=960,
        )

        content: list[dict[str, Any]] = []
        for idx, (ts_s, jpg_bytes) in enumerate(frames, start=1):
            content.append(
                {
                    "type": "text",
                    "text": f"Frame {idx}/{len(frames)} — VOD timestamp {ts_s}s:",
                }
            )
            content.append(
                {
                    "type": "image",
                    "source": {
                        "type": "base64",
                        "media_type": "image/jpeg",
                        "data": base64.standard_b64encode(jpg_bytes).decode("ascii"),
                    },
                }
            )
        schema = ClipAnalysisResult.model_json_schema()
        json_instruction = (
            "\n\nOUTPUT FORMAT (CRITICAL):\n"
            "Return ONLY a single raw JSON object (no markdown fences, no commentary) matching this exact JSON Schema:\n"
            f"{json.dumps(schema)}"
        )
        content.append({"type": "text", "text": _build_clip_prompt(task) + json_instruction})

        resp = self._client.messages.create(
            model=self.model,
            max_tokens=8192,
            messages=[{"role": "user", "content": content}],
        )

        raw_text = "".join(
            block.text for block in resp.content if getattr(block, "type", None) == "text"
        ).strip()
        if not raw_text:
            raise RuntimeError("Claude Vision returned empty text response.")
        # Strip optional markdown code fences if present
        if raw_text.startswith("```"):
            lines = raw_text.splitlines()
            if lines and lines[0].startswith("```"):
                lines = lines[1:]
            if lines and lines[-1].strip().startswith("```"):
                lines = lines[:-1]
            raw_text = "\n".join(lines).strip()
        start_brace = raw_text.find("{")
        end_brace = raw_text.rfind("}")
        if start_brace != -1 and end_brace != -1:
            raw_text = raw_text[start_brace : end_brace + 1]

        parsed = ClipAnalysisResult.model_validate_json(raw_text)

        for tr in parsed.traits:
            if tr.exact_timestamp_s < task.vod_start_s or tr.exact_timestamp_s > task.vod_end_s:
                tr.exact_timestamp_s = (task.vod_start_s + task.vod_end_s) // 2

        if cpath:
            cpath.write_text(parsed.model_dump_json(indent=2), encoding="utf-8")
        return parsed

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
                except Exception as exc:  # noqa: BLE001
                    return (t, exc)

        return await asyncio.gather(*[_run_one(t) for t in tasks])
