"""Strict Pydantic schemas for Gemini VLM video segment extraction and synthesis."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

TraitCategory = Literal[
    "LANING_WAVE_MGMT",
    "JUNGLE_PATHING_TEMPO",
    "OBJECTIVE_SETUP_POSTURE",
    "TEAMFIGHT_POSITIONING",
    "VISION_FOG_DISCIPLINE",
    "CHAMPION_COMFORT_EXECUTION",
    "DRAFT_WINCON_EXECUTION",
]


class ObservedTrait(BaseModel):
    subject_type: Literal["PLAYER", "TEAM"] = Field(
        description="Whether the observed behavior applies to an individual PLAYER or the TEAM."
    )
    subject_name: str = Field(description="Exact pro player nickname or team name from match context.")
    champion: str | None = Field(default=None, description="Champion being played if subject_type is PLAYER.")
    category: TraitCategory
    trait_key: str = Field(description="Canonical snake_case trait key from the provided LoL taxonomy.")
    polarity: Literal["STRENGTH", "WEAKNESS", "TENDENCY"]
    severity_score: float = Field(ge=0.0, le=1.0, description="Impact magnitude 0.0-1.0.")
    observation: str = Field(description="Concise 1-2 sentence tactical breakdown grounded in what is visible.")
    exact_timestamp_s: int = Field(
        ge=0, description="Exact video second (within the clip's offset window) where behavior occurs."
    )
    game_clock: str = Field(default="", description="Visible in-game HUD clock (MM:SS) if readable.")
    counterplay_hint: str = Field(description="Specific draft or macro counter-strategy a coach can use.")


class ClipAnalysisResult(BaseModel):
    moment_type: str = Field(description="Type of high-leverage window analyzed.")
    game_clock_verified: str | None = Field(default=None, description="In-game HUD clock observed in clip.")
    macro_summary: str = Field(description="2-sentence coach summary of what happened in this window.")
    traits: list[ObservedTrait] = Field(default_factory=list, max_length=6)


class ClockAnchorResult(BaseModel):
    hud_clock_mmss: str | None = Field(
        default=None, description="In-game LoL HUD clock (MM:SS) read from the broadcast scoreboard."
    )
    vod_second_sampled: int = Field(ge=0, description="Video timestamp in seconds where the HUD clock was read.")
    confidence: float = Field(ge=0.0, le=1.0)


class SynthesizedCounterStrategy(BaseModel):
    title: str
    trigger_condition: str
    action_text: str
    expected_impact: str
    priority_score: float = Field(ge=0.0, le=1.0)
    cited_edge_ids: list[str] = Field(min_length=1)


class CounterStrategyBatch(BaseModel):
    strategies: list[SynthesizedCounterStrategy] = Field(default_factory=list, max_length=5)
