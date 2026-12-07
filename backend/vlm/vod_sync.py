"""YouTube VOD URL normalization, manifest management, and HUD clock calibration."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

from google import genai
from google.genai import types

from backend.ontology.store import OntologyStore
from backend.vlm.schemas import ClockAnchorResult

_YT_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")


def extract_youtube_id(url: str) -> str | None:
    """Extract 11-char YouTube video ID from standard watch, share, live, or embed URLs."""
    url = url.strip()
    if _YT_ID_RE.match(url):
        return url
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    if host in ("youtu.be", "www.youtu.be"):
        vid = parsed.path.lstrip("/").split("/")[0]
        return vid if _YT_ID_RE.match(vid) else None
    if "youtube.com" in host:
        qs = parse_qs(parsed.query)
        if "v" in qs and _YT_ID_RE.match(qs["v"][0]):
            return qs["v"][0]
        parts = [p for p in parsed.path.split("/") if p]
        if len(parts) >= 2 and parts[0] in ("embed", "live", "shorts") and _YT_ID_RE.match(parts[1]):
            return parts[1]
    return None


def canonical_youtube_url(url: str) -> str:
    vid = extract_youtube_id(url)
    return f"https://www.youtube.com/watch?v={vid}" if vid else url.strip()


def youtube_timestamp_url(url: str, timestamp_s: int) -> str:
    vid = extract_youtube_id(url)
    ts = max(0, int(timestamp_s))
    if vid:
        return f"https://www.youtube.com/watch?v={vid}&t={ts}s"
    return url


def parse_mmss_to_seconds(mmss: str | None) -> int | None:
    if not mmss:
        return None
    m = re.search(r"(\d{1,2}):(\d{2})", mmss.strip())
    if not m:
        return None
    return int(m.group(1)) * 60 + int(m.group(2))


def load_vod_manifest(manifest_path: Path, store: OntologyStore) -> int:
    """Seed vod_links table from config/vod_manifest.json if present."""
    if not manifest_path.exists():
        return 0
    entries: list[dict[str, Any]] = json.loads(manifest_path.read_text(encoding="utf-8"))
    count = 0
    with store.connection() as conn:
        for item in entries:
            sid = str(item["series_id"])
            gnum = int(item.get("game_number", 1))
            yt = canonical_youtube_url(item["youtube_url"])
            offset = int(item.get("vod_game_zero_offset_s", 0))
            game_row = conn.execute(
                "SELECT game_id FROM games WHERE series_id = ? AND game_number = ? AND session_valid = 1 LIMIT 1",
                (sid, gnum),
            ).fetchone()
            gid = game_row["game_id"] if game_row else item.get("game_id")
            conn.execute(
                """
                INSERT INTO vod_links (series_id, game_id, game_number, youtube_url, vod_game_zero_offset_s, calibrated_by, notes)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(series_id, game_number) DO UPDATE SET
                    game_id = excluded.game_id,
                    youtube_url = excluded.youtube_url,
                    vod_game_zero_offset_s = excluded.vod_game_zero_offset_s,
                    calibrated_by = excluded.calibrated_by,
                    notes = excluded.notes
                """,
                (sid, gid, gnum, yt, offset, item.get("calibrated_by", "manifest"), item.get("notes", "")),
            )
            count += 1
    return count


def calibrate_vod_offset(
    youtube_url: str,
    api_key: str,
    *,
    model: str = "gemini-2.5-flash",
    probe_start_s: int = 360,
    probe_end_s: int = 420,
) -> int | None:
    """1-shot Gemini call to read the broadcast HUD game clock and compute VOD offset for 00:00."""
    client = genai.Client(api_key=api_key)
    canon = canonical_youtube_url(youtube_url)
    video_part = types.Part(
        file_data=types.FileData(file_uri=canon, mime_type="video/mp4"),
        video_metadata=types.VideoMetadata(
            start_offset=f"{probe_start_s}s",
            end_offset=f"{probe_end_s}s",
            fps=0.5,
        ),
    )
    prompt = (
        f"This is a pro League of Legends broadcast segment from video second {probe_start_s} to {probe_end_s}. "
        "Read the top-center broadcast scoreboard in-game clock (MM:SS) at one clear moment in gameplay, "
        "and report the exact video second where you read it. If this segment is still in draft/champ select, return null."
    )
    resp = client.models.generate_content(
        model=model,
        contents=[video_part, prompt],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=ClockAnchorResult,
            temperature=0.0,
        ),
    )
    parsed: ClockAnchorResult | None = resp.parsed
    if not parsed or not parsed.hud_clock_mmss:
        return None
    game_s = parse_mmss_to_seconds(parsed.hud_clock_mmss)
    if game_s is None:
        return None
    return max(0, parsed.vod_second_sampled - game_s)
