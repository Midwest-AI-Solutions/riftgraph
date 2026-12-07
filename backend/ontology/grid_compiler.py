"""Compiles deterministic GRID telemetry & Fearless patterns into the Playstyle & Draft Ontology."""

from __future__ import annotations

import json
import sqlite3
from collections import Counter, defaultdict

from backend.ontology.store import OntologyStore
from backend.ontology.taxonomy import ARCHETYPE_LABELS, TRAIT_TAXONOMY, get_champion_profile


def _confidence_from_n(sample: int, total: int) -> float:
    if total <= 0:
        return 0.35
    # Saturates smoothly toward 0.95 as sample grows
    size_factor = min(1.0, total / 18.0)
    rate_factor = min(1.0, max(0.25, sample / total))
    return round(min(0.95, 0.35 + 0.40 * size_factor + 0.20 * rate_factor), 3)


def compile_grid_ontology(store: OntologyStore) -> dict[str, int]:
    """Populate base ontology nodes, GRID-derived trait edges, and counter-strategies."""
    with store.connection() as conn:
        # Preserve existing VLM-only edges/evidence while refreshing GRID-derived edges
        conn.execute("DELETE FROM evidence_clips WHERE source_type = 'GRID_STAT'")
        conn.execute("DELETE FROM ontology_edges WHERE source_kind = 'GRID'")
        conn.execute("DELETE FROM counter_strategies WHERE strategy_id LIKE 'grid:%'")

        # 1. Seed canonical Trait & Archetype nodes
        for key, defn in TRAIT_TAXONOMY.items():
            store.upsert_node(
                conn,
                f"trait:{key}",
                "TRAIT",
                key,
                defn.label,
                {
                    "category": defn.category,
                    "description": defn.description,
                    "default_counterplay": defn.default_counterplay,
                    "exploited_by": list(defn.exploited_by_archetypes),
                },
            )

        for arch_key, arch_label in ARCHETYPE_LABELS.items():
            store.upsert_node(
                conn,
                f"archetype:{arch_key}",
                "ARCHETYPE",
                arch_key,
                arch_label,
                {"archetype_key": arch_key},
            )

        # 2. Seed Team, Player, Champion nodes
        teams = conn.execute("SELECT * FROM teams").fetchall()
        for t in teams:
            store.upsert_node(
                conn,
                f"team:{t['team_id']}",
                "TEAM",
                t["team_id"],
                t["name"],
                {"series_count": t["series_count"], "events": t["events"]},
            )

        players = conn.execute("SELECT * FROM players").fetchall()
        for p in players:
            store.upsert_node(
                conn,
                f"player:{p['player_id']}",
                "PLAYER",
                p["player_id"],
                p["name"],
                {
                    "primary_role": p["primary_role"],
                    "latest_team_id": p["latest_team_id"],
                    "latest_team_name": p["latest_team_name"],
                },
            )

        champs = conn.execute("SELECT * FROM champions").fetchall()
        for c in champs:
            store.upsert_node(
                conn,
                f"champion:{c['name']}",
                "CHAMPION",
                c["name"],
                c["name"],
                {
                    "games_played": c["games_played"],
                    "roles": json.loads(c["roles_json"] or "[]"),
                    "archetypes": json.loads(c["archetypes_json"] or "[]"),
                },
            )

        # 3. Compile Player -> Champion comfort edges & Team -> Player roster edges
        roster_stats = conn.execute(
            """
            SELECT
                team_id, player_id, player_name, character_name, inferred_role,
                COUNT(*) AS games,
                SUM(won) AS wins,
                SUM(CASE WHEN game_number >= 3 THEN 1 ELSE 0 END) AS fearless_late_games
            FROM rosters
            GROUP BY team_id, player_id, character_name
            """
        ).fetchall()

        team_player_games: dict[tuple[str, str], int] = Counter()
        player_total_games: dict[str, int] = Counter()
        for r in roster_stats:
            team_player_games[(r["team_id"], r["player_id"])] += r["games"]
            player_total_games[r["player_id"]] += r["games"]

        for (tid, pid), gcount in team_player_games.items():
            if gcount < 2:
                continue
            store.upsert_edge(
                conn,
                f"roster:{tid}:{pid}",
                f"team:{tid}",
                "ROSTER_MEMBER",
                f"player:{pid}",
                category="ROSTER",
                polarity="TENDENCY",
                weight=min(1.0, gcount / 25.0),
                sample_count=gcount,
                total_analyzed=gcount,
                confidence=0.95,
                summary=f"Played {gcount} pro games for team.",
                source_kind="GRID",
            )

        for r in roster_stats:
            g = r["games"]
            if g < 2:
                continue
            wins = r["wins"]
            wr = wins / g
            total_p = max(player_total_games[r["player_id"]], g)
            polarity = "STRENGTH" if (g >= 3 and wr >= 0.60) else ("WEAKNESS" if (g >= 3 and wr <= 0.35) else "TENDENCY")
            store.upsert_edge(
                conn,
                f"pool:{r['player_id']}:{r['character_name']}",
                f"player:{r['player_id']}",
                "PLAYS_CHAMPION",
                f"champion:{r['character_name']}",
                category="CHAMPION_COMFORT_EXECUTION",
                polarity=polarity,
                weight=round(min(1.0, (g / 10.0) * (0.6 + 0.4 * wr)), 3),
                sample_count=g,
                total_analyzed=total_p,
                confidence=_confidence_from_n(g, max(g, 8)),
                summary=f"{r['player_name']} on {r['character_name']}: {wins}W-{g - wins}L ({wr * 100:.0f}% WR, {r['fearless_late_games']} Game 3+ picks).",
                counterplay_hint=(
                    f"High-comfort pick ({g}g, {wr * 100:.0f}% WR) — target ban or prepare counter."
                    if polarity == "STRENGTH"
                    else ""
                ),
                source_kind="GRID",
            )

        # 4. Compile Team Macro, Archetype, and Fearless Trait Edges
        macro_rows = conn.execute("SELECT * FROM macro_metrics").fetchall()
        macro_by_team: dict[str, list[sqlite3.Row]] = defaultdict(list)
        for m in macro_rows:
            macro_by_team[m["team_id"]].append(m)

        draft_rows = conn.execute("SELECT * FROM draft_actions").fetchall()
        draft_by_team: dict[str, list[sqlite3.Row]] = defaultdict(list)
        for d in draft_rows:
            draft_by_team[d["team_id"]].append(d)

        rosters_by_team_game: dict[tuple[str, str], list[sqlite3.Row]] = defaultdict(list)
        all_rosters = conn.execute("SELECT team_id, game_id, game_number, character_name, won FROM rosters").fetchall()
        for rr in all_rosters:
            rosters_by_team_game[(rr["team_id"], rr["game_id"])].append(rr)

        games_by_team: dict[str, list[tuple[str, int, int]]] = defaultdict(list)  # team_id -> [(game_id, game_num, won)]
        for (tid, gid), rows in rosters_by_team_game.items():
            games_by_team[tid].append((gid, rows[0]["game_number"], rows[0]["won"]))

        for tid, t_games in games_by_team.items():
            n_games = len(t_games)
            if n_games < 4:
                continue

            # 4a. Archetype Affinity & Win-Rate Edges
            arch_games: Counter[str] = Counter()
            arch_wins: Counter[str] = Counter()
            for gid, _gnum, won in t_games:
                champs_in_game = [r["character_name"] for r in rosters_by_team_game[(tid, gid)]]
                present_archs: set[str] = set()
                for cname in champs_in_game:
                    for arch in get_champion_profile(cname).archetypes:
                        present_archs.add(arch)
                for arch in present_archs:
                    arch_games[arch] += 1
                    arch_wins[arch] += won

            for arch, ag in arch_games.items():
                if ag < 3:
                    continue
                awr = arch_wins[arch] / ag
                share = ag / n_games
                if share >= 0.45 or awr >= 0.62 or awr <= 0.38:
                    pol = "STRENGTH" if awr >= 0.58 else ("WEAKNESS" if awr <= 0.40 else "TENDENCY")
                    rel = "EXCELS_IN_ARCHETYPE" if pol == "STRENGTH" else ("VULNERABLE_TO" if pol == "WEAKNESS" else "HAS_TRAIT")
                    store.upsert_edge(
                        conn,
                        f"arch:{tid}:{arch}",
                        f"team:{tid}",
                        rel,
                        f"archetype:{arch}",
                        category="DRAFT_WINCON_EXECUTION",
                        polarity=pol,
                        weight=round(min(1.0, share), 3),
                        sample_count=ag,
                        total_analyzed=n_games,
                        confidence=_confidence_from_n(ag, n_games),
                        summary=f"Drafts {ARCHETYPE_LABELS[arch]} in {ag}/{n_games} games ({share * 100:.0f}%) with {awr * 100:.0f}% WR.",
                        counterplay_hint=(
                            f"Pinch {ARCHETYPE_LABELS[arch]} pool in Fearless bans to force lower-WR comps."
                            if pol == "STRENGTH"
                            else f"Force opponent onto {ARCHETYPE_LABELS[arch]} setups where they hold a {awr * 100:.0f}% WR."
                        ),
                        source_kind="GRID",
                    )

            # 4b. Fearless Draft Game 1-2 vs Game 3-5 Performance Shift
            early_g = [won for _gid, gnum, won in t_games if gnum <= 2]
            late_g = [won for _gid, gnum, won in t_games if gnum >= 3]
            if len(early_g) >= 4 and len(late_g) >= 3:
                early_wr = sum(early_g) / len(early_g)
                late_wr = sum(late_g) / len(late_g)
                if early_wr - late_wr >= 0.12:
                    trait_key = "off_comfort_fearless_drop"
                    edge_id = f"grid_trait:{tid}:{trait_key}"
                    defn = TRAIT_TAXONOMY[trait_key]
                    store.upsert_edge(
                        conn,
                        edge_id,
                        f"team:{tid}",
                        "HAS_TRAIT",
                        f"trait:{trait_key}",
                        category=defn.category,
                        polarity="WEAKNESS",
                        weight=round(min(1.0, (early_wr - late_wr) * 2.5), 3),
                        sample_count=len(late_g),
                        total_analyzed=n_games,
                        confidence=_confidence_from_n(len(late_g), 12),
                        summary=(
                            f"Win rate drops from {early_wr * 100:.0f}% in Games 1-2 (n={len(early_g)}) "
                            f"to {late_wr * 100:.0f}% in Fearless Games 3-5 (n={len(late_g)})."
                        ),
                        counterplay_hint=defn.default_counterplay,
                        source_kind="GRID",
                    )
                    _add_counter_strategy(
                        conn,
                        f"grid:{tid}:fearless_pinch",
                        tid,
                        "Exploit Fearless Game 3+ Pool Drop-Off",
                        f"Games 3-5 win rate falls {(early_wr - late_wr) * 100:.0f}pp (n={len(late_g)}).",
                        "Trade high-priority comfort picks in Games 1-2 and target-ban their remaining role anchors in Game 3.",
                        f"+{int((early_wr - late_wr) * 60)}% draft edge in deep Bo5 games",
                        0.88,
                        [edge_id],
                    )

            # 4c. Blue-Side B1 Concentration Trait
            b1_picks = [
                d["character_name"]
                for d in draft_by_team.get(tid, [])
                if d["action_type"] == "pick" and d["side"] == "blue" and d["slot_code"] == "B1"
            ]
            if len(b1_picks) >= 5:
                top3 = Counter(b1_picks).most_common(3)
                top3_share = sum(c for _, c in top3) / len(b1_picks)
                if top3_share >= 0.45:
                    top_str = ", ".join(f"{ch} ({cnt})" for ch, cnt in top3)
                    trait_key = "blue_side_first_pick_lock"
                    edge_id = f"grid_trait:{tid}:{trait_key}"
                    defn = TRAIT_TAXONOMY[trait_key]
                    store.upsert_edge(
                        conn,
                        edge_id,
                        f"team:{tid}",
                        "HAS_TRAIT",
                        f"trait:{trait_key}",
                        category=defn.category,
                        polarity="TENDENCY",
                        weight=round(top3_share, 3),
                        sample_count=sum(c for _, c in top3),
                        total_analyzed=len(b1_picks),
                        confidence=_confidence_from_n(len(b1_picks), 15),
                        summary=f"Concentrates {top3_share * 100:.0f}% of Blue B1 picks on 3 champions: {top_str} (n={len(b1_picks)} Blue games).",
                        counterplay_hint=defn.default_counterplay,
                        source_kind="GRID",
                    )
                    _add_counter_strategy(
                        conn,
                        f"grid:{tid}:b1_prep",
                        tid,
                        f"Punish Predictable Blue B1 ({top3[0][0]})",
                        f"Top 3 B1 picks account for {top3_share * 100:.0f}% of Blue openers ({top_str}).",
                        f"On Red side, either ban {top3[0][0]} in RB1-RB3 or pre-script an R1/R2 counter-pair against it.",
                        "Seizes Phase-1 draft tempo on Red side",
                        0.82,
                        [edge_id],
                    )

            # 4d. Macro Metrics Traits (Jungle Pathing, Grubs vs Drake Priority, Early Tempo)
            m_list = macro_by_team.get(tid, [])
            if len(m_list) >= 4:
                n_m = len(m_list)
                grubs_first = sum(m["first_grubs"] for m in m_list)
                drake_first = sum(m["first_drake"] for m in m_list)
                grubs_rate = grubs_first / n_m
                drake_rate = drake_first / n_m

                top_samples = [m["jg_early_top_pct"] for m in m_list if m["jg_early_top_pct"] is not None]
                bot_samples = [m["jg_early_bot_pct"] for m in m_list if m["jg_early_bot_pct"] is not None]

                if len(top_samples) >= 4:
                    avg_top = sum(top_samples) / len(top_samples)
                    avg_bot = sum(bot_samples) / len(bot_samples)
                    if avg_top - avg_bot >= 0.08:
                        tk = "bot_to_top_clear_bias"
                        defn = TRAIT_TAXONOMY[tk]
                        eid = f"grid_trait:{tid}:{tk}"
                        store.upsert_edge(
                            conn,
                            eid,
                            f"team:{tid}",
                            "HAS_TRAIT",
                            f"trait:{tk}",
                            category=defn.category,
                            polarity="TENDENCY",
                            weight=round(min(1.0, avg_top + 0.25), 3),
                            sample_count=len(top_samples),
                            total_analyzed=n_m,
                            confidence=_confidence_from_n(len(top_samples), 15),
                            summary=f"Jungler spends {avg_top * 100:.0f}% of early 1:30-14:00 frames top-side vs {avg_bot * 100:.0f}% bot-side (n={len(top_samples)}).",
                            counterplay_hint=defn.default_counterplay,
                            source_kind="GRID",
                        )
                    elif avg_bot - avg_top >= 0.08:
                        tk = "top_to_bot_clear_bias"
                        defn = TRAIT_TAXONOMY[tk]
                        eid = f"grid_trait:{tid}:{tk}"
                        store.upsert_edge(
                            conn,
                            eid,
                            f"team:{tid}",
                            "HAS_TRAIT",
                            f"trait:{tk}",
                            category=defn.category,
                            polarity="TENDENCY",
                            weight=round(min(1.0, avg_bot + 0.25), 3),
                            sample_count=len(bot_samples),
                            total_analyzed=n_m,
                            confidence=_confidence_from_n(len(bot_samples), 15),
                            summary=f"Jungler spends {avg_bot * 100:.0f}% of early 1:30-14:00 frames bot-side vs {avg_top * 100:.0f}% top-side (n={len(bot_samples)}).",
                            counterplay_hint=defn.default_counterplay,
                            source_kind="GRID",
                        )

                if drake_rate >= 0.56:
                    tk = "early_drake_stack_priority"
                    defn = TRAIT_TAXONOMY[tk]
                    eid = f"grid_trait:{tid}:{tk}"
                    store.upsert_edge(
                        conn,
                        eid,
                        f"team:{tid}",
                        "HAS_TRAIT",
                        f"trait:{tk}",
                        category=defn.category,
                        polarity="STRENGTH",
                        weight=round(drake_rate, 3),
                        sample_count=drake_first,
                        total_analyzed=n_m,
                        confidence=_confidence_from_n(drake_first, n_m),
                        summary=f"Secures First Dragon in {drake_first}/{n_m} games ({drake_rate * 100:.0f}%).",
                        counterplay_hint=defn.default_counterplay,
                        source_kind="GRID",
                    )

                if grubs_rate >= 0.56:
                    grub_wins = sum(m["won"] for m in m_list if m["first_grubs"])
                    grub_wr = grub_wins / max(1, grubs_first)
                    tk = "early_grubs_overcommit" if grub_wr < 0.48 else "wave_prio_roam_first"
                    defn = TRAIT_TAXONOMY[tk]
                    eid = f"grid_trait:{tid}:{tk}"
                    store.upsert_edge(
                        conn,
                        eid,
                        f"team:{tid}",
                        "HAS_TRAIT",
                        f"trait:{tk}",
                        category=defn.category,
                        polarity="WEAKNESS" if grub_wr < 0.48 else "STRENGTH",
                        weight=round(grubs_rate, 3),
                        sample_count=grubs_first,
                        total_analyzed=n_m,
                        confidence=_confidence_from_n(grubs_first, n_m),
                        summary=f"Contests First Void Grubs in {grubs_first}/{n_m} games ({grubs_rate * 100:.0f}%, {grub_wr * 100:.0f}% WR when taking first grubs).",
                        counterplay_hint=defn.default_counterplay,
                        source_kind="GRID",
                    )

                avg_early_kills = sum(m["early_kills_14"] for m in m_list) / n_m
                avg_dur = sum(m["duration_s"] for m in m_list if m["duration_s"] > 0) / max(
                    1, sum(1 for m in m_list if m["duration_s"] > 0)
                )
                if avg_early_kills <= 2.3 and avg_dur >= 1950:
                    tk = "scaling_comp_early_passivity"
                    defn = TRAIT_TAXONOMY[tk]
                    eid = f"grid_trait:{tid}:{tk}"
                    store.upsert_edge(
                        conn,
                        eid,
                        f"team:{tid}",
                        "HAS_TRAIT",
                        f"trait:{tk}",
                        category=defn.category,
                        polarity="TENDENCY",
                        weight=0.72,
                        sample_count=n_m,
                        total_analyzed=n_m,
                        confidence=_confidence_from_n(n_m, 15),
                        summary=f"Low early tempo ({avg_early_kills:.1f} kills @14m, avg game {avg_dur / 60:.1f}m across n={n_m} games).",
                        counterplay_hint=defn.default_counterplay,
                        source_kind="GRID",
                    )

    return store.stats_summary()


def _add_counter_strategy(
    conn: sqlite3.Connection,
    strategy_id: str,
    target_team_id: str,
    title: str,
    trigger_condition: str,
    action_text: str,
    expected_impact: str,
    priority_score: float,
    evidence_edge_ids: list[str],
) -> None:
    conn.execute(
        """
        INSERT OR REPLACE INTO counter_strategies (
            strategy_id, target_team_id, title, trigger_condition,
            action_text, expected_impact, priority_score, evidence_edge_ids_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            strategy_id,
            target_team_id,
            title,
            trigger_condition,
            action_text,
            expected_impact,
            priority_score,
            json.dumps(evidence_edge_ids),
        ),
    )
