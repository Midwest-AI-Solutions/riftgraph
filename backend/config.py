"""Application configuration and path resolution for RiftGraph."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(PROJECT_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    stl_data_dir: str = "../stl-hackathon-2026-grid-starter"
    riftgraph_db_path: str = "data/derived/riftgraph.sqlite"
    vod_manifest_path: str = "config/vod_manifest.json"
    vlm_cache_dir: str = "data/derived/vlm_cache"

    vlm_provider: str = "auto"  # auto | anthropic | gemini
    anthropic_api_key: str | None = None
    anthropic_clip_model: str = "claude-sonnet-5-5"

    gemini_api_key: str | None = None
    gemini_clip_model: str = "gemini-2.5-flash"
    gemini_synthesis_model: str = "gemini-2.5-pro"

    cloud9_team_id: str = "47351"

    def resolve_data_dir(self) -> Path:
        p = Path(self.stl_data_dir)
        return p if p.is_absolute() else (PROJECT_ROOT / p).resolve()

    def resolve_db_path(self) -> Path:
        p = Path(self.riftgraph_db_path)
        return p if p.is_absolute() else (PROJECT_ROOT / p).resolve()

    def resolve_vod_manifest_path(self) -> Path:
        p = Path(self.vod_manifest_path)
        return p if p.is_absolute() else (PROJECT_ROOT / p).resolve()

    def resolve_vlm_cache_dir(self) -> Path:
        p = Path(self.vlm_cache_dir)
        return p if p.is_absolute() else (PROJECT_ROOT / p).resolve()

    @property
    def effective_gemini_api_key(self) -> str | None:
        return self.gemini_api_key or os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")

    @property
    def effective_anthropic_api_key(self) -> str | None:
        return self.anthropic_api_key or os.environ.get("ANTHROPIC_API_KEY")

    @property
    def active_vlm_provider(self) -> str | None:
        pref = (self.vlm_provider or "auto").strip().lower()
        if pref == "anthropic" and self.effective_anthropic_api_key:
            return "anthropic"
        if pref == "gemini" and self.effective_gemini_api_key:
            return "gemini"
        if self.effective_anthropic_api_key:
            return "anthropic"
        if self.effective_gemini_api_key:
            return "gemini"
        return None

    @property
    def active_vlm_model(self) -> str:
        if self.active_vlm_provider == "anthropic":
            return self.anthropic_clip_model
        return self.gemini_clip_model


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
