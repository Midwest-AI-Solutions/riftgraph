"""Pro LoL Bo3/Bo5 Fearless Draft state machine and lockout validator."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from backend.ingest.grid_stream import PRO_DRAFT_SLOTS
from backend.ontology.taxonomy import ROLES, get_champion_profile


class PriorGameDraft(BaseModel):
    game_number: int = Field(ge=1, le=5)
    blue_picks: list[str] = Field(default_factory=list)
    red_picks: list[str] = Field(default_factory=list)
    winner_side: Literal["blue", "red"] | None = None


class FearlessDraftState(BaseModel):
    blue_team_id: str
    red_team_id: str
    game_number: int = Field(default=1, ge=1, le=5)
    fearless_mode: Literal["hard", "soft"] = "hard"
    prior_games: list[PriorGameDraft] = Field(default_factory=list)
    blue_bans: list[str] = Field(default_factory=list, max_length=5)
    red_bans: list[str] = Field(default_factory=list, max_length=5)
    blue_picks: list[str] = Field(default_factory=list, max_length=5)
    red_picks: list[str] = Field(default_factory=list, max_length=5)


def compute_fearless_lockouts(state: FearlessDraftState) -> dict[str, set[str]]:
    """Return locked champions for blue, red, and combined union from prior games."""
    blue_locked: set[str] = set()
    red_locked: set[str] = set()
    for pg in state.prior_games:
        if pg.game_number >= state.game_number:
            continue
        if state.fearless_mode == "hard":
            for c in pg.blue_picks + pg.red_picks:
                blue_locked.add(c)
                red_locked.add(c)
        else:
            for c in pg.blue_picks:
                blue_locked.add(c)
            for c in pg.red_picks:
                red_locked.add(c)
    return {
        "blue": blue_locked,
        "red": red_locked,
        "all": blue_locked | red_locked,
    }


def validate_draft_state(state: FearlessDraftState) -> list[str]:
    """Validate Fearless lockouts and duplicate picks/bans."""
    errors: list[str] = []
    lockouts = compute_fearless_lockouts(state)

    seen: set[str] = set()
    for label, champs in [
        ("blue_bans", state.blue_bans),
        ("red_bans", state.red_bans),
        ("blue_picks", state.blue_picks),
        ("red_picks", state.red_picks),
    ]:
        for ch in champs:
            key = ch.lower()
            if key in seen:
                errors.append(f"Duplicate champion in current game ({label}): {ch}")
            seen.add(key)

    blue_locked_l = {c.lower() for c in lockouts["blue"]}
    red_locked_l = {c.lower() for c in lockouts["red"]}
    for ch in state.blue_picks:
        if ch.lower() in blue_locked_l:
            errors.append(f"Fearless lockout violation: {ch} was already played in a prior game (Blue pick).")
    for ch in state.red_picks:
        if ch.lower() in red_locked_l:
            errors.append(f"Fearless lockout violation: {ch} was already played in a prior game (Red pick).")
    return errors


def next_draft_turn(state: FearlessDraftState) -> dict[str, str | int | bool]:
    """Determine the next official pro draft slot based on current ban/pick counts."""
    b_ban, r_ban = len(state.blue_bans), len(state.red_bans)
    b_pick, r_pick = len(state.blue_picks), len(state.red_picks)
    total = b_ban + r_ban + b_pick + r_pick

    if total >= len(PRO_DRAFT_SLOTS):
        return {"complete": True, "turn_index": 20, "side": "done", "action_type": "done", "slot_code": "COMPLETE"}

    # Walk official slot order and return the first unfilled slot matching counts
    counts = {("blue", "ban"): 0, ("red", "ban"): 0, ("blue", "pick"): 0, ("red", "pick"): 0}
    target_counts = {
        ("blue", "ban"): b_ban,
        ("red", "ban"): r_ban,
        ("blue", "pick"): b_pick,
        ("red", "pick"): r_pick,
    }
    for idx, (side, action_type, slot_code) in enumerate(PRO_DRAFT_SLOTS):
        counts[(side, action_type)] += 1
        if counts[(side, action_type)] > target_counts[(side, action_type)]:
            return {
                "complete": False,
                "turn_index": idx,
                "side": side,
                "action_type": action_type,
                "slot_code": slot_code,
            }
    return {"complete": True, "turn_index": 20, "side": "done", "action_type": "done", "slot_code": "COMPLETE"}


def infer_open_roles(picks: list[str]) -> list[str]:
    """Infer which of TOP/JUNGLE/MID/BOT/SUPPORT remain open given current picks."""
    used: set[str] = set()
    # Lock unambiguous single-role champs first
    profiles = sorted((get_champion_profile(c) for c in picks), key=lambda p: len(p.roles))
    for prof in profiles:
        for role in prof.roles:
            if role not in used:
                used.add(role)
                break
    return [r for r in ROLES if r not in used]
