"""Interpretable Fearless Draft evaluator: live win-rate waterfall, recommendations, and Pool-Squeeze alerts."""

from __future__ import annotations

import math
from collections import Counter
from typing import Any

from backend.draft.empirical import compute_empirical_tables, evaluate_board_matchups_and_synergies
from backend.draft.fearless_engine import (
    FearlessDraftState,
    compute_fearless_lockouts,
    infer_open_roles,
    next_draft_turn,
    validate_draft_state,
)
from backend.ontology.queries import detect_fearless_archetype_collapse, get_team_scouting_dossier
from backend.ontology.store import OntologyStore
from backend.ontology.taxonomy import ARCHETYPE_LABELS, TRAIT_TAXONOMY, get_champion_profile


def _sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-max(-10.0, min(10.0, x))))


def _smoothed_wr(wins: int, games: int, prior_wr: float = 0.50, prior_weight: float = 4.0) -> float:
    return (wins + prior_wr * prior_weight) / (games + prior_weight)


def _global_champion_stats(store: OntologyStore) -> dict[str, dict[str, Any]]:
    with store.connection() as conn:
        rows = conn.execute(
            """
            SELECT character_name, COUNT(*) AS games, SUM(won) AS wins,
                   SUM(CASE WHEN game_number >= 3 THEN 1 ELSE 0 END) AS late_games
            FROM rosters
            GROUP BY character_name
            """
        ).fetchall()
    out: dict[str, dict[str, Any]] = {}
    for r in rows:
        g = r["games"]
        w = r["wins"]
        out[r["character_name"]] = {
            "games": g,
            "wins": w,
            "win_rate": round(w / g, 3) if g else 0.5,
            "smoothed_wr": _smoothed_wr(w, g, 0.5, 6.0),
            "late_games": r["late_games"],
        }
    return out


def _team_champion_map(dossier: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """Map champion -> best player comfort record on this team's active roster."""
    cmap: dict[str, dict[str, Any]] = {}
    for p in dossier["roster_pools"]:
        for c in p["top_champions"]:
            ch = c["champion"]
            if ch not in cmap or c["games"] > cmap[ch]["games"]:
                cmap[ch] = {
                    "player_name": p["player_name"],
                    "role": p["role"],
                    "games": c["games"],
                    "wins": c["wins"],
                    "win_rate": c["win_rate"],
                    "smoothed_wr": _smoothed_wr(c["wins"], c["games"], 0.5, 3.0),
                }
    for tp in dossier["draft"]["top_picks"]:
        ch = tp["champion"]
        if ch not in cmap:
            cmap[ch] = {
                "player_name": dossier["team"]["name"],
                "role": tp["roles"][0] if tp["roles"] else "FLEX",
                "games": tp["games"],
                "wins": tp["wins"],
                "win_rate": tp["win_rate"],
                "smoothed_wr": _smoothed_wr(tp["wins"], tp["games"], 0.5, 3.0),
            }
    return cmap


def _comp_archetypes(picks: list[str]) -> Counter[str]:
    counts: Counter[str] = Counter()
    for ch in picks:
        for arch in get_champion_profile(ch).archetypes:
            counts[arch] += 1
    return counts


def _comp_coherence_score(picks: list[str]) -> tuple[float, list[str]]:
    """Return a bounded coherence bonus [-0.30, +0.35] and human-readable comp notes."""
    if not picks:
        return 0.0, []
    archs = _comp_archetypes(picks)
    score = 0.0
    notes: list[str] = []

    if archs["low_econ_engage"] >= 1:
        score += 0.12
        notes.append("Reliable engage")
    elif len(picks) >= 4:
        score -= 0.16
        notes.append("No primary engage")

    if archs["front_to_back"] >= 2 or archs["dive_pick"] >= 2 or archs["poke_siege"] >= 2:
        score += 0.12
        dominant = max(("front_to_back", "dive_pick", "poke_siege"), key=lambda a: archs[a])
        notes.append(f"Cohesive {ARCHETYPE_LABELS[dominant]} identity")

    if len(picks) >= 3 and (archs["hypercarry_adc"] + archs["control_scaling_mage"] + archs["carry_skirmisher"]) >= 2:
        score += 0.06
        notes.append("Balanced carry damage")

    return round(score, 3), notes


def _ontology_exploit_score(picks: list[str], opponent_dossier: dict[str, Any]) -> tuple[float, list[str]]:
    """Reward drafting archetypes that explicitly counter opponent's ontology WEAKNESS traits."""
    if not picks:
        return 0.0, []
    archs = set(_comp_archetypes(picks).keys())
    bonus = 0.0
    reasons: list[str] = []
    for tr in opponent_dossier["ontology_traits"]:
        if tr["polarity"] != "WEAKNESS":
            continue
        defn = TRAIT_TAXONOMY.get(tr["trait_key"])
        if not defn:
            continue
        matched = archs & set(defn.exploited_by_archetypes)
        if matched:
            inc = 0.08 * float(tr["confidence"])
            bonus += inc
            arch_names = ", ".join(ARCHETYPE_LABELS.get(a, a) for a in sorted(matched))
            reasons.append(f"Exploits '{tr['trait_label']}' via {arch_names}")
    return round(min(0.32, bonus), 3), reasons[:3]


def evaluate_fearless_draft(store: OntologyStore, state: FearlessDraftState) -> dict[str, Any]:
    """Evaluate current Bo5 Fearless Draft state with explainable win-rate, recs, and game plan."""
    validation_errors = validate_draft_state(state)
    lockouts = compute_fearless_lockouts(state)
    turn = next_draft_turn(state)

    blue_dossier = get_team_scouting_dossier(store, state.blue_team_id)
    red_dossier = get_team_scouting_dossier(store, state.red_team_id)
    global_champs = _global_champion_stats(store)
    empirical_tables = compute_empirical_tables(store)
    board_empirical = evaluate_board_matchups_and_synergies(
        empirical_tables, state.blue_picks, state.red_picks
    )
    blue_cmap = _team_champion_map(blue_dossier)
    red_cmap = _team_champion_map(red_dossier)

    # 1. Explainable Additive Log-Odds Win-Rate Waterfall (Blue perspective)
    waterfall: list[dict[str, Any]] = []
    logit = 0.0

    # 1a. Blue-side structural baseline (+1.8% pro LoL blue side edge)
    side_delta = 0.08
    logit += side_delta
    waterfall.append({"factor": "Blue-Side Pro Prior", "delta_pct": round(side_delta * 25.0, 1), "detail": "Historical Blue-side first-pick advantage"})

    # 1b. Team Historical Strength & Fearless Game # Shift
    b_rec = blue_dossier["record"]["fearless_games_3_5"] if state.game_number >= 3 and blue_dossier["record"]["fearless_games_3_5"]["games"] >= 3 else blue_dossier["record"]["overall"]
    r_rec = red_dossier["record"]["fearless_games_3_5"] if state.game_number >= 3 and red_dossier["record"]["fearless_games_3_5"]["games"] >= 3 else red_dossier["record"]["overall"]
    b_base_wr = _smoothed_wr(b_rec["wins"], b_rec["games"], 0.5, 6.0)
    r_base_wr = _smoothed_wr(r_rec["wins"], r_rec["games"], 0.5, 6.0)
    team_delta = (b_base_wr - r_base_wr) * 1.4
    logit += team_delta
    waterfall.append(
        {
            "factor": f"Team Form (Game {state.game_number})",
            "delta_pct": round(team_delta * 25.0, 1),
            "detail": f"{blue_dossier['team']['name']} {b_rec['wins']}W-{b_rec['games'] - b_rec['wins']}L vs {red_dossier['team']['name']} {r_rec['wins']}W-{r_rec['games'] - r_rec['wins']}L",
        }
    )

    # 1c. Drafted Champion Comfort & Meta Strength Delta
    def _picks_strength(picks: list[str], cmap: dict[str, dict[str, Any]]) -> tuple[float, list[str]]:
        total = 0.0
        notes: list[str] = []
        for ch in picks:
            t_info = cmap.get(ch)
            g_info = global_champs.get(ch)
            if t_info:
                edge = (t_info["smoothed_wr"] - 0.5) * 1.15 + min(0.06, t_info["games"] * 0.01)
                total += edge
                notes.append(f"{ch} ({t_info['wins']}W-{t_info['games'] - t_info['wins']}L)")
            elif g_info:
                # Off-comfort penalty in Fearless Games 3+
                off_pen = -0.05 if state.game_number >= 3 else -0.02
                edge = (g_info["smoothed_wr"] - 0.5) * 0.65 + off_pen
                total += edge
                notes.append(f"{ch} (untested on roster)")
        return total, notes

    b_pick_s, b_pick_notes = _picks_strength(state.blue_picks, blue_cmap)
    r_pick_s, r_pick_notes = _picks_strength(state.red_picks, red_cmap)
    comfort_delta = b_pick_s - r_pick_s
    if state.blue_picks or state.red_picks:
        logit += comfort_delta
        waterfall.append(
            {
                "factor": "Roster Champion Comfort",
                "delta_pct": round(comfort_delta * 25.0, 1),
                "detail": f"Blue: {', '.join(b_pick_notes) or '—'} | Red: {', '.join(r_pick_notes) or '—'}",
            }
        )

    # 1d. Comp Archetype Coherence
    b_coh, b_coh_notes = _comp_coherence_score(state.blue_picks)
    r_coh, r_coh_notes = _comp_coherence_score(state.red_picks)
    coh_delta = b_coh - r_coh
    if state.blue_picks or state.red_picks:
        logit += coh_delta
        waterfall.append(
            {
                "factor": "Comp Archetype Synergy",
                "delta_pct": round(coh_delta * 25.0, 1),
                "detail": f"Blue: {', '.join(b_coh_notes) or 'Building'} | Red: {', '.join(r_coh_notes) or 'Building'}",
            }
        )

    # 1e. Empirical Lane Matchup Counters & 2v2 Duo Synergies (from GRID corpus)
    if board_empirical["lane_counters"]:
        logit += board_empirical["lane_logit"]
        top_m = max(board_empirical["lane_counters"], key=lambda x: abs(x["delta_pct"]))
        waterfall.append(
            {
                "factor": "Empirical Lane Counters",
                "delta_pct": round(board_empirical["lane_logit"] * 25.0, 1),
                "detail": (
                    f"{top_m['role']}: {top_m['blue_champion']} vs {top_m['red_champion']} "
                    f"({top_m['blue_wins']}W-{top_m['games'] - top_m['blue_wins']}L, {int(top_m['blue_win_rate'] * 100)}% WR, n={top_m['games']})"
                ),
            }
        )

    if board_empirical["duo_synergies"]:
        logit += board_empirical["synergy_logit"]
        top_s = board_empirical["duo_synergies"][0]
        waterfall.append(
            {
                "factor": "Empirical 2v2 Synergies",
                "delta_pct": round(board_empirical["synergy_logit"] * 25.0, 1),
                "detail": (
                    f"{top_s['side'].upper()} {' + '.join(top_s['champions'])}: "
                    f"{int(top_s['win_rate'] * 100)}% WR ({top_s['lift_pct']:+.1f}% lift, n={top_s['games']})"
                ),
            }
        )

    # 1f. Ontology Playstyle Counterplay Delta
    b_exp, b_exp_reasons = _ontology_exploit_score(state.blue_picks, red_dossier)
    r_exp, r_exp_reasons = _ontology_exploit_score(state.red_picks, blue_dossier)
    ont_delta = b_exp - r_exp
    if b_exp_reasons or r_exp_reasons:
        logit += ont_delta
        waterfall.append(
            {
                "factor": "Ontology Playstyle Exploit",
                "delta_pct": round(ont_delta * 25.0, 1),
                "detail": "; ".join(b_exp_reasons or r_exp_reasons),
            }
        )

    blue_win_prob = round(_sigmoid(logit), 3)
    red_win_prob = round(1.0 - blue_win_prob, 3)

    # 2. Pool-Squeeze Alerts for both sides
    current_used = set(state.blue_bans + state.red_bans + state.blue_picks + state.red_picks)
    blue_squeezes = detect_fearless_archetype_collapse(store, state.blue_team_id, lockouts["blue"], current_used)
    red_squeezes = detect_fearless_archetype_collapse(store, state.red_team_id, lockouts["red"], current_used)

    # 3. Recommendations for the Active Turn (or Blue vs Red preview if complete)
    active_side = turn["side"] if not turn["complete"] else "blue"
    acting_dossier = blue_dossier if active_side == "blue" else red_dossier
    opp_dossier = red_dossier if active_side == "blue" else blue_dossier
    acting_picks = state.blue_picks if active_side == "blue" else state.red_picks
    opp_picks = state.red_picks if active_side == "blue" else state.blue_picks
    acting_locked = lockouts["blue"] if active_side == "blue" else lockouts["red"]
    opp_locked = lockouts["red"] if active_side == "blue" else lockouts["blue"]
    opp_squeezes = red_squeezes if active_side == "blue" else blue_squeezes

    unavailable_for_acting = {c.lower() for c in (current_used | acting_locked)}
    unavailable_for_opp = {c.lower() for c in (current_used | opp_locked)}
    acting_open_roles = set(infer_open_roles(acting_picks))
    opp_open_roles = set(infer_open_roles(opp_picks))

    # 3a. Recommended Bans (target opponent comfort + pool-squeeze finishers + B1 lock breakers)
    opp_cmap = _team_champion_map(opp_dossier)
    squeeze_ban_boost: dict[str, tuple[float, str]] = {}
    for sq in opp_squeezes:
        rb = sq.get("recommended_ban")
        if rb:
            squeeze_ban_boost[rb] = (0.35 if sq["severity"] == "CRITICAL" else 0.22, sq["headline"])

    ban_candidates: list[dict[str, Any]] = []
    for ch, info in opp_cmap.items():
        if ch.lower() in unavailable_for_opp:
            continue
        prof = get_champion_profile(ch)
        role_open = bool(set(prof.roles) & opp_open_roles)
        if not role_open and len(opp_open_roles) > 0:
            continue
        score = (info["games"] * 0.09) + (info["smoothed_wr"] - 0.45) * 0.8
        reasons = [f"{info['player_name']} comfort: {info['wins']}W-{info['games'] - info['wins']}L ({int(info['win_rate'] * 100)}% WR)"]
        if ch in squeeze_ban_boost:
            b_boost, sq_txt = squeeze_ban_boost[ch]
            score += b_boost
            reasons.append(f"POOL SQUEEZE: {sq_txt}")
        if state.game_number >= 3 and len(prof.roles) >= 2:
            score += 0.12
            reasons.append(f"Multi-role flex ({'/'.join(prof.roles)})")
        ban_candidates.append(
            {
                "champion": ch,
                "score": round(score, 3),
                "target_role": info["role"],
                "target_player": info["player_name"],
                "sample_games": info["games"],
                "win_rate": info["win_rate"],
                "is_pool_squeeze": ch in squeeze_ban_boost,
                "reason": " · ".join(reasons),
            }
        )
    ban_candidates.sort(key=lambda x: x["score"], reverse=True)

    # 3b. Recommended Picks (acting team comfort + open role + ontology weakness exploit + comp fit)
    acting_cmap = _team_champion_map(acting_dossier)
    weakness_exploit_archs: dict[str, str] = {}
    for tr in opp_dossier["ontology_traits"]:
        if tr["polarity"] == "WEAKNESS":
            defn = TRAIT_TAXONOMY.get(tr["trait_key"])
            if defn:
                for a in defn.exploited_by_archetypes:
                    weakness_exploit_archs[a] = tr["trait_label"]

    pick_candidates: list[dict[str, Any]] = []
    candidate_pool = set(acting_cmap.keys()) | set(list(global_champs.keys())[:40])
    for ch in candidate_pool:
        if ch.lower() in unavailable_for_acting:
            continue
        prof = get_champion_profile(ch)
        matching_roles = [r for r in prof.roles if r in acting_open_roles]
        if not matching_roles and acting_open_roles:
            continue

        t_info = acting_cmap.get(ch)
        g_info = global_champs.get(ch, {"games": 0, "win_rate": 0.5, "smoothed_wr": 0.5})
        score = 0.0
        reasons: list[str] = []
        if t_info:
            score += 0.35 + (t_info["smoothed_wr"] - 0.45) * 1.1 + min(0.25, t_info["games"] * 0.04)
            reasons.append(f"{t_info['player_name']} ({t_info['wins']}W-{t_info['games'] - t_info['wins']}L)")
        else:
            score += (g_info["smoothed_wr"] - 0.45) * 0.6 + min(0.12, g_info["games"] * 0.001)
            reasons.append(f"Meta pick ({int(g_info['win_rate'] * 100)}% pro WR, n={g_info['games']})")

        # Ontology counter bonus
        for arch in prof.archetypes:
            if arch in weakness_exploit_archs:
                score += 0.18
                reasons.append(f"Counters '{weakness_exploit_archs[arch]}'")
                break

        # Flex value early in draft
        if len(acting_picks) <= 2 and len(prof.roles) >= 2:
            score += 0.10
            reasons.append(f"Flex ({'/'.join(prof.roles)})")

        # Engage gap fill
        cur_archs = _comp_archetypes(acting_picks)
        if cur_archs["low_econ_engage"] == 0 and "low_econ_engage" in prof.archetypes and len(acting_picks) >= 2:
            score += 0.14
            reasons.append("Fills engage gap")

        # Empirical lane counter boost against already-picked opponent champions
        best_counter_note = None
        best_counter_delta = 0.0
        for opp_ch in opp_picks:
            for r in matching_roles or prof.roles:
                m = empirical_tables.lane_matchups.get((r, ch, opp_ch))
                if m and m["delta"] > best_counter_delta and m["delta"] >= 0.04:
                    best_counter_delta = m["delta"]
                    best_counter_note = f"Counters {opp_ch} ({int(m['win_rate'] * 100)}% WR, n={m['games']})"
        if best_counter_note:
            score += min(0.24, best_counter_delta * 1.4)
            reasons.append(best_counter_note)

        # Empirical 2v2 duo synergy boost with already-picked allied champions
        best_syn_note = None
        best_syn_lift = 0.0
        for ally_ch in acting_picks:
            pair = tuple(sorted((ch, ally_ch)))
            syn = empirical_tables.duo_synergies.get(pair)  # type: ignore[arg-type]
            if syn and syn["lift"] > best_syn_lift and syn["lift"] >= 0.04:
                best_syn_lift = syn["lift"]
                best_syn_note = f"Synergy w/ {ally_ch} ({int(syn['win_rate'] * 100)}% WR, n={syn['games']})"
        if best_syn_note:
            score += min(0.20, best_syn_lift * 1.3)
            reasons.append(best_syn_note)

        pick_candidates.append(
            {
                "champion": ch,
                "score": round(score, 3),
                "role": matching_roles[0] if matching_roles else prof.roles[0],
                "archetypes": [ARCHETYPE_LABELS.get(a, a) for a in prof.archetypes[:2]],
                "sample_games": t_info["games"] if t_info else g_info["games"],
                "win_rate": t_info["win_rate"] if t_info else g_info["win_rate"],
                "reason": " · ".join(reasons),
            }
        )
    pick_candidates.sort(key=lambda x: x["score"], reverse=True)

    # 3c. Predicted Opponent Next Picks (probability distribution over top 5)
    raw_opp_scores: list[tuple[str, float, str, int]] = []
    for ch, info in opp_cmap.items():
        if ch.lower() in unavailable_for_opp:
            continue
        prof = get_champion_profile(ch)
        if opp_open_roles and not (set(prof.roles) & opp_open_roles):
            continue
        w = info["games"] * (0.7 + info["win_rate"])
        raw_opp_scores.append((ch, w, info["role"], info["games"]))
    raw_opp_scores.sort(key=lambda x: x[1], reverse=True)
    top_opp = raw_opp_scores[:5]
    denom = sum(x[1] for x in top_opp) or 1.0
    predicted_opponent_picks = [
        {
            "champion": ch,
            "probability": round(w / denom, 3),
            "role": role,
            "sample_games": g,
        }
        for ch, w, role, g in top_opp
    ]

    # 4. Actionable "How to Win" Tactical Brief (combining macro + ontology + Fearless squeeze)
    opp_macro = opp_dossier["macro"]
    jg_bias = opp_macro["jg_quadrant_bias"]
    early_script: list[str] = []
    if jg_bias["top"] - jg_bias["bot"] >= 0.07:
        early_script.append(
            f"Opponent jungler skews Top-side ({int(jg_bias['top'] * 100)}% early frames, n={jg_bias['samples']}). "
            "Draft bot-prio or punish their top-side 3:15 clear with counter-gank / bot invade."
        )
    elif jg_bias["bot"] - jg_bias["top"] >= 0.07:
        early_script.append(
            f"Opponent jungler skews Bot-side ({int(jg_bias['bot'] * 100)}% early frames, n={jg_bias['samples']}). "
            "Protect bot wave 3-4 crash and claim uncontested 6:00 Void Grubs."
        )
    if opp_macro["first_drake_rate"] >= 0.55:
        early_script.append(
            f"High First Dragon rate ({int(opp_macro['first_drake_rate'] * 100)}%, n={opp_macro['games_analyzed']}). "
            "Sync bot/mid reset at 4:35 to contest river vision first."
        )
    if opp_macro["first_grubs_rate"] >= 0.55:
        early_script.append(
            f"High First Void Grubs contest rate ({int(opp_macro['first_grubs_rate'] * 100)}%). "
            "Establish top/mid wave priority by 5:30 or trade cross-map bot plates + Dragon."
        )
    for strat in opp_dossier["counter_strategies"][:3]:
        early_script.append(f"{strat['title']}: {strat['action_text']}")

    return {
        "valid": len(validation_errors) == 0,
        "validation_errors": validation_errors,
        "turn": turn,
        "game_number": state.game_number,
        "fearless_mode": state.fearless_mode,
        "locked_champions": {
            "blue": sorted(lockouts["blue"]),
            "red": sorted(lockouts["red"]),
            "all": sorted(lockouts["all"]),
        },
        "open_roles": {
            "blue": infer_open_roles(state.blue_picks),
            "red": infer_open_roles(state.red_picks),
        },
        "win_probability": {
            "blue": blue_win_prob,
            "red": red_win_prob,
            "waterfall": waterfall,
        },
        "recommendations": {
            "for_side": active_side,
            "for_team": acting_dossier["team"]["name"],
            "recommended_bans": ban_candidates[:6],
            "recommended_picks": pick_candidates[:6],
            "predicted_opponent_picks": predicted_opponent_picks,
        },
        "pool_squeeze_alerts": {
            "blue": blue_squeezes,
            "red": red_squeezes,
        },
        "empirical_insights": {
            "lane_counters": board_empirical["lane_counters"],
            "duo_synergies": board_empirical["duo_synergies"],
        },
        "how_to_win_brief": {
            "opponent_name": opp_dossier["team"]["name"],
            "tactical_bullets": early_script[:6],
            "top_ontology_traits": [
                {
                    "subject": t["subject"],
                    "trait_label": t["trait_label"],
                    "polarity": t["polarity"],
                    "source_kind": t["source_kind"],
                    "summary": t["summary"],
                    "evidence_clips": t["evidence_clips"][:2],
                }
                for t in opp_dossier["ontology_traits"][:4]
            ],
        },
    }


def simulate_opponent_action(store: OntologyStore, state: FearlessDraftState) -> dict[str, Any]:
    """Select the single most realistic ontology-grounded next ban or pick for the current turn."""
    ev = evaluate_fearless_draft(store, state)
    turn = ev["turn"]
    if turn["complete"]:
        return {"complete": True, "action": None, "evaluation": ev}

    if turn["action_type"] == "ban":
        recs = ev["recommendations"]["recommended_bans"]
        chosen = recs[0]["champion"] if recs else None
        reason = recs[0]["reason"] if recs else "Fallback meta ban"
    else:
        recs = ev["recommendations"]["recommended_picks"]
        chosen = recs[0]["champion"] if recs else None
        reason = recs[0]["reason"] if recs else "Fallback meta pick"

    return {
        "complete": False,
        "action": {
            "side": turn["side"],
            "action_type": turn["action_type"],
            "slot_code": turn["slot_code"],
            "champion": chosen,
            "reason": reason,
        },
    }
