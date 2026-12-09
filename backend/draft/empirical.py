"""Empirical lane-counter and 2v2 duo-synergy matrices computed directly from GRID rosters."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from typing import Any

from backend.ontology.store import OntologyStore


@dataclass
class EmpiricalTables:
    # (role, champ_a, champ_b) -> {"games": int, "wins": int, "win_rate": float, "delta": float}
    lane_matchups: dict[tuple[str, str, str], dict[str, Any]]
    # (champ_lo, champ_hi) -> {"games": int, "wins": int, "win_rate": float, "lift": float}
    duo_synergies: dict[tuple[str, str], dict[str, Any]]
    # champ -> {"games": int, "wins": int, "win_rate": float}
    champ_base: dict[str, dict[str, Any]]


def _smoothed(wins: int, games: int, prior: float = 0.5, weight: float = 5.0) -> float:
    return (wins + prior * weight) / (games + weight)


def compute_empirical_tables(store: OntologyStore, min_games: int = 3) -> EmpiricalTables:
    """Compute empirical lane counter deltas and 2v2 duo synergy lifts across all valid GRID games."""
    with store.connection() as conn:
        rows = conn.execute(
            """
            SELECT game_id, team_id, character_name, inferred_role, won
            FROM rosters
            """
        ).fetchall()

    by_game: dict[str, list[Any]] = defaultdict(list)
    champ_counts: dict[str, list[int]] = defaultdict(lambda: [0, 0])  # [games, wins]
    for r in rows:
        by_game[r["game_id"]].append(r)
        st = champ_counts[r["character_name"]]
        st[0] += 1
        st[1] += int(r["won"])

    champ_base: dict[str, dict[str, Any]] = {}
    for ch, (g, w) in champ_counts.items():
        champ_base[ch] = {
            "games": g,
            "wins": w,
            "win_rate": round(w / g, 3) if g else 0.5,
            "smoothed_wr": _smoothed(w, g, 0.5, 6.0),
        }

    # Accumulate same-role opposing matchups & same-team 2v2 duos
    matchup_raw: dict[tuple[str, str, str], list[int]] = defaultdict(lambda: [0, 0])
    duo_raw: dict[tuple[str, str], list[int]] = defaultdict(lambda: [0, 0])

    # High-signal pro duo role pairs (Mid+JG, Bot+Sup, Top+JG, Mid+Sup)
    key_role_pairs = {
        frozenset(("JUNGLE", "MID")),
        frozenset(("BOT", "SUPPORT")),
        frozenset(("TOP", "JUNGLE")),
        frozenset(("MID", "SUPPORT")),
    }

    for g_rows in by_game.values():
        by_team: dict[str, list[Any]] = defaultdict(list)
        for r in g_rows:
            by_team[r["team_id"]].append(r)

        teams_list = list(by_team.values())
        if len(teams_list) == 2:
            t1_by_role = {r["inferred_role"]: r for r in teams_list[0]}
            t2_by_role = {r["inferred_role"]: r for r in teams_list[1]}
            for role in ("TOP", "JUNGLE", "MID", "BOT", "SUPPORT"):
                r1 = t1_by_role.get(role)
                r2 = t2_by_role.get(role)
                if not r1 or not r2:
                    continue
                c1, c2 = r1["character_name"], r2["character_name"]
                if c1 == c2:
                    continue
                m12 = matchup_raw[(role, c1, c2)]
                m12[0] += 1
                m12[1] += int(r1["won"])
                m21 = matchup_raw[(role, c2, c1)]
                m21[0] += 1
                m21[1] += int(r2["won"])

        for t_rows in teams_list:
            for i in range(len(t_rows)):
                for j in range(i + 1, len(t_rows)):
                    r_a, r_b = t_rows[i], t_rows[j]
                    if frozenset((r_a["inferred_role"], r_b["inferred_role"])) not in key_role_pairs:
                        continue
                    c_lo, c_hi = sorted((r_a["character_name"], r_b["character_name"]))
                    if c_lo == c_hi:
                        continue
                    d = duo_raw[(c_lo, c_hi)]
                    d[0] += 1
                    d[1] += int(r_a["won"])

    lane_matchups: dict[tuple[str, str, str], dict[str, Any]] = {}
    for (role, ca, cb), (g, w) in matchup_raw.items():
        if g < min_games:
            continue
        sm = _smoothed(w, g, 0.5, 5.0)
        lane_matchups[(role, ca, cb)] = {
            "role": role,
            "champion": ca,
            "opponent": cb,
            "games": g,
            "wins": w,
            "win_rate": round(w / g, 3),
            "delta": round(sm - 0.5, 3),
        }

    duo_synergies: dict[tuple[str, str], dict[str, Any]] = {}
    for (c_lo, c_hi), (g, w) in duo_raw.items():
        if g < min_games:
            continue
        base_a = champ_base.get(c_lo, {}).get("smoothed_wr", 0.5)
        base_b = champ_base.get(c_hi, {}).get("smoothed_wr", 0.5)
        expected = (base_a + base_b) / 2.0
        sm = _smoothed(w, g, expected, 5.0)
        duo_synergies[(c_lo, c_hi)] = {
            "champions": [c_lo, c_hi],
            "games": g,
            "wins": w,
            "win_rate": round(w / g, 3),
            "lift": round(sm - expected, 3),
        }

    return EmpiricalTables(
        lane_matchups=lane_matchups,
        duo_synergies=duo_synergies,
        champ_base=champ_base,
    )


def evaluate_board_matchups_and_synergies(
    tables: EmpiricalTables,
    blue_picks: list[str],
    red_picks: list[str],
) -> dict[str, Any]:
    """Compute empirical lane-counter score and duo-synergy score for the current draft board."""
    from backend.ontology.taxonomy import get_champion_profile

    # Assign provisional roles to drafted picks
    def _role_map(picks: list[str]) -> dict[str, str]:
        assigned: dict[str, str] = {}
        used: set[str] = set()
        for ch in sorted(picks, key=lambda c: len(get_champion_profile(c).roles)):
            for r in get_champion_profile(ch).roles:
                if r not in used:
                    assigned[r] = ch
                    used.add(r)
                    break
        return assigned

    b_roles = _role_map(blue_picks)
    r_roles = _role_map(red_picks)

    lane_counters: list[dict[str, Any]] = []
    lane_logit = 0.0
    for role in ("TOP", "JUNGLE", "MID", "BOT", "SUPPORT"):
        bc = b_roles.get(role)
        rc = r_roles.get(role)
        if not bc or not rc:
            continue
        m = tables.lane_matchups.get((role, bc, rc))
        if m:
            lane_logit += m["delta"] * 1.15
            lane_counters.append(
                {
                    "role": role,
                    "blue_champion": bc,
                    "red_champion": rc,
                    "blue_wins": m["wins"],
                    "games": m["games"],
                    "blue_win_rate": m["win_rate"],
                    "delta_pct": round(m["delta"] * 100, 1),
                }
            )

    def _team_synergies(picks: list[str], side: str) -> tuple[float, list[dict[str, Any]]]:
        total = 0.0
        found: list[dict[str, Any]] = []
        for i in range(len(picks)):
            for j in range(i + 1, len(picks)):
                pair = tuple(sorted((picks[i], picks[j])))
                syn = tables.duo_synergies.get(pair)  # type: ignore[arg-type]
                if syn:
                    total += syn["lift"] * 0.9
                    found.append(
                        {
                            "side": side,
                            "champions": syn["champions"],
                            "wins": syn["wins"],
                            "games": syn["games"],
                            "win_rate": syn["win_rate"],
                            "lift_pct": round(syn["lift"] * 100, 1),
                        }
                    )
        found.sort(key=lambda x: abs(x["lift_pct"]), reverse=True)
        return total, found

    b_syn_score, b_syns = _team_synergies(blue_picks, "blue")
    r_syn_score, r_syns = _team_synergies(red_picks, "red")

    return {
        "lane_logit": round(max(-0.45, min(0.45, lane_logit)), 3),
        "synergy_logit": round(max(-0.35, min(0.35, b_syn_score - r_syn_score)), 3),
        "lane_counters": lane_counters,
        "duo_synergies": (b_syns + r_syns)[:6],
    }
