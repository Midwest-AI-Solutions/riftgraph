"""Multi-hop Playstyle & Draft Ontology queries for Scouting, Fearless Draft, and Self-Scouting."""

from __future__ import annotations

import json
from collections import Counter, defaultdict
from typing import Any

from backend.ontology.store import OntologyStore
from backend.ontology.taxonomy import ARCHETYPE_LABELS, ROLES, get_champion_profile


def list_teams(store: OntologyStore, search: str | None = None, region: str | None = None) -> list[dict[str, Any]]:
    with store.connection() as conn:
        rows = conn.execute(
            """
            SELECT
                t.team_id, t.name, t.other_names, t.series_count, t.events, t.last_seen,
                COUNT(DISTINCT g.game_id) AS games_played,
                SUM(CASE WHEN g.winner_team_id = t.team_id THEN 1 ELSE 0 END) AS wins,
                (SELECT COUNT(*) FROM ontology_edges e WHERE e.src_node_id = 'team:' || t.team_id) AS trait_count,
                (SELECT COUNT(*) FROM evidence_clips c
                 JOIN ontology_edges e ON e.edge_id = c.edge_id
                 WHERE e.src_node_id = 'team:' || t.team_id OR e.src_node_id IN (
                     SELECT dst_node_id FROM ontology_edges WHERE src_node_id = 'team:' || t.team_id AND relation_type = 'ROSTER_MEMBER'
                 )) AS vod_evidence_count
            FROM teams t
            LEFT JOIN games g ON (g.blue_team_id = t.team_id OR g.red_team_id = t.team_id) AND g.session_valid = 1
            GROUP BY t.team_id
            HAVING games_played > 0
            ORDER BY
                CASE WHEN t.team_id = '47351' THEN 0 ELSE 1 END,
                vod_evidence_count DESC,
                games_played DESC
            """
        ).fetchall()

    results: list[dict[str, Any]] = []
    for r in rows:
        events_str = r["events"] or ""
        inferred_region = "OTHER"
        for reg in ("LCS", "LTA", "LEC", "LCK"):
            if reg in events_str:
                inferred_region = reg
                break
        if region and region.upper() != "ALL" and inferred_region != region.upper():
            continue
        if search and search.lower() not in (r["name"] + " " + (r["other_names"] or "")).lower():
            continue
        gp = r["games_played"] or 0
        wins = r["wins"] or 0
        results.append(
            {
                "team_id": r["team_id"],
                "name": r["name"],
                "region": inferred_region,
                "series_count": r["series_count"],
                "games_played": gp,
                "wins": wins,
                "win_rate": round(wins / gp, 3) if gp else 0.0,
                "trait_count": r["trait_count"] or 0,
                "vod_evidence_count": r["vod_evidence_count"] or 0,
                "last_seen": r["last_seen"],
            }
        )
    return results


def get_team_scouting_dossier(
    store: OntologyStore,
    team_id: str,
    *,
    patch: str | None = None,
    side: str | None = None,
) -> dict[str, Any]:
    """Comprehensive opponent scouting dossier combining GRID telemetry + VLM ontology traits."""
    with store.connection() as conn:
        team = conn.execute("SELECT * FROM teams WHERE team_id = ?", (team_id,)).fetchone()
        if not team:
            raise KeyError(f"Team {team_id} not found")

        # Filter games
        game_sql = """
            SELECT g.*, s.event, s.stage
            FROM games g
            JOIN series s ON s.series_id = g.series_id
            WHERE g.session_valid = 1 AND (g.blue_team_id = ? OR g.red_team_id = ?)
        """
        params: list[Any] = [team_id, team_id]
        if patch and patch != "ALL":
            game_sql += " AND g.patch = ?"
            params.append(patch)
        if side and side.lower() in ("blue", "red"):
            if side.lower() == "blue":
                game_sql += " AND g.blue_team_id = ?"
            else:
                game_sql += " AND g.red_team_id = ?"
            params.append(team_id)
        game_sql += " ORDER BY g.started_at DESC"
        games = conn.execute(game_sql, params).fetchall()
        game_ids = [g["game_id"] for g in games]

        available_patches = [
            r[0]
            for r in conn.execute(
                """
                SELECT DISTINCT patch FROM games
                WHERE session_valid = 1 AND (blue_team_id = ? OR red_team_id = ?) AND patch != ''
                ORDER BY patch DESC
                """,
                (team_id, team_id),
            ).fetchall()
        ]

        # Record splits: Overall, Blue, Red, Game 1-2, Fearless Game 3-5
        total_g = len(games)
        wins = sum(1 for g in games if g["winner_team_id"] == team_id)
        blue_g = [g for g in games if g["blue_team_id"] == team_id]
        red_g = [g for g in games if g["red_team_id"] == team_id]
        early_g = [g for g in games if g["game_number"] <= 2]
        late_g = [g for g in games if g["game_number"] >= 3]

        def _split_stat(subset: list[Any]) -> dict[str, Any]:
            n = len(subset)
            w = sum(1 for g in subset if g["winner_team_id"] == team_id)
            return {"games": n, "wins": w, "win_rate": round(w / n, 3) if n else 0.0}

        # Macro aggregates
        macro_summary: dict[str, Any] = {
            "games_analyzed": 0,
            "first_blood_rate": 0.0,
            "first_grubs_rate": 0.0,
            "first_drake_rate": 0.0,
            "first_tower_rate": 0.0,
            "avg_kills": 0.0,
            "avg_deaths": 0.0,
            "avg_early_kills_14": 0.0,
            "avg_duration_min": 0.0,
            "jg_quadrant_bias": {"top": 0.33, "mid": 0.34, "bot": 0.33, "samples": 0},
        }
        if game_ids:
            ph = ",".join("?" for _ in game_ids)
            mrows = conn.execute(
                f"SELECT * FROM macro_metrics WHERE team_id = ? AND game_id IN ({ph})",
                [team_id, *game_ids],
            ).fetchall()
            if mrows:
                nm = len(mrows)
                top_vals = [m["jg_early_top_pct"] for m in mrows if m["jg_early_top_pct"] is not None]
                mid_vals = [m["jg_early_mid_pct"] for m in mrows if m["jg_early_mid_pct"] is not None]
                bot_vals = [m["jg_early_bot_pct"] for m in mrows if m["jg_early_bot_pct"] is not None]
                durs = [m["duration_s"] for m in mrows if m["duration_s"] and 600 <= m["duration_s"] <= 4800]
                macro_summary = {
                    "games_analyzed": nm,
                    "first_blood_rate": round(sum(m["first_blood"] for m in mrows) / nm, 3),
                    "first_grubs_rate": round(sum(m["first_grubs"] for m in mrows) / nm, 3),
                    "first_drake_rate": round(sum(m["first_drake"] for m in mrows) / nm, 3),
                    "first_tower_rate": round(sum(m["first_tower"] for m in mrows) / nm, 3),
                    "avg_kills": round(sum(m["kills"] for m in mrows) / nm, 1),
                    "avg_deaths": round(sum(m["deaths"] for m in mrows) / nm, 1),
                    "avg_early_kills_14": round(sum(m["early_kills_14"] for m in mrows) / nm, 2),
                    "avg_duration_min": round((sum(durs) / len(durs)) / 60.0, 1) if durs else 0.0,
                    "jg_quadrant_bias": {
                        "top": round(sum(top_vals) / len(top_vals), 3) if top_vals else 0.33,
                        "mid": round(sum(mid_vals) / len(mid_vals), 3) if mid_vals else 0.34,
                        "bot": round(sum(bot_vals) / len(bot_vals), 3) if bot_vals else 0.33,
                        "samples": len(top_vals),
                    },
                }

        # Draft tendencies: top picks, top bans by team, top bans against team, B1 priority, Fearless Game 3+ shifts
        top_picks: list[dict[str, Any]] = []
        top_bans_by: list[dict[str, Any]] = []
        top_bans_against: list[dict[str, Any]] = []
        b1_priority: list[dict[str, Any]] = []
        fearless_shifts: list[dict[str, Any]] = []
        roster_pools: list[dict[str, Any]] = []

        if game_ids:
            ph = ",".join("?" for _ in game_ids)
            r_rows = conn.execute(
                f"SELECT * FROM rosters WHERE team_id = ? AND game_id IN ({ph})",
                [team_id, *game_ids],
            ).fetchall()

            pick_counts: Counter[str] = Counter()
            pick_wins: Counter[str] = Counter()
            g12_picks: Counter[str] = Counter()
            g35_picks: Counter[str] = Counter()
            player_champs: dict[tuple[str, str, str], dict[str, list[int]]] = defaultdict(
                lambda: defaultdict(lambda: [0, 0, 0])  # [games, wins, g3+_games]
            )
            player_games_ct: Counter[tuple[str, str, str]] = Counter()

            for r in r_rows:
                ch = r["character_name"]
                pick_counts[ch] += 1
                pick_wins[ch] += r["won"]
                if r["game_number"] <= 2:
                    g12_picks[ch] += 1
                else:
                    g35_picks[ch] += 1
                pkey = (r["player_id"], r["player_name"], r["inferred_role"])
                player_games_ct[pkey] += 1
                stat = player_champs[pkey][ch]
                stat[0] += 1
                stat[1] += r["won"]
                if r["game_number"] >= 3:
                    stat[2] += 1

            for ch, cnt in pick_counts.most_common(12):
                prof = get_champion_profile(ch)
                top_picks.append(
                    {
                        "champion": ch,
                        "games": cnt,
                        "wins": pick_wins[ch],
                        "win_rate": round(pick_wins[ch] / cnt, 3),
                        "pick_rate": round(cnt / max(1, total_g), 3),
                        "roles": list(prof.roles),
                        "archetypes": list(prof.archetypes),
                    }
                )

            # Fearless shifts (champions heavily picked in Game 3-5)
            n_g35 = max(1, len(late_g))
            for ch, cnt35 in g35_picks.most_common(8):
                cnt12 = g12_picks[ch]
                fearless_shifts.append(
                    {
                        "champion": ch,
                        "game_1_2_picks": cnt12,
                        "game_3_5_picks": cnt35,
                        "game_3_5_rate": round(cnt35 / n_g35, 3),
                        "win_rate": round(pick_wins[ch] / max(1, pick_counts[ch]), 3),
                    }
                )

            # Draft actions: bans by & against, B1 picks
            d_rows = conn.execute(
                f"SELECT * FROM draft_actions WHERE game_id IN ({ph})",
                game_ids,
            ).fetchall()
            bans_by_ct: Counter[str] = Counter()
            bans_against_ct: Counter[str] = Counter()
            b1_ct: Counter[str] = Counter()
            b1_total = 0
            for d in d_rows:
                if d["action_type"] == "ban":
                    if d["team_id"] == team_id:
                        bans_by_ct[d["character_name"]] += 1
                    else:
                        bans_against_ct[d["character_name"]] += 1
                elif d["action_type"] == "pick" and d["team_id"] == team_id and d["slot_code"] == "B1":
                    b1_ct[d["character_name"]] += 1
                    b1_total += 1

            top_bans_by = [
                {"champion": ch, "count": cnt, "rate": round(cnt / max(1, total_g), 3)}
                for ch, cnt in bans_by_ct.most_common(10)
            ]
            top_bans_against = [
                {"champion": ch, "count": cnt, "rate": round(cnt / max(1, total_g), 3)}
                for ch, cnt in bans_against_ct.most_common(10)
            ]
            b1_priority = [
                {"champion": ch, "count": cnt, "rate": round(cnt / max(1, b1_total), 3)}
                for ch, cnt in b1_ct.most_common(6)
            ]

            # Active roster (top player per role by recent games)
            by_role: dict[str, list[tuple[int, tuple[str, str, str]]]] = defaultdict(list)
            for pkey, gct in player_games_ct.items():
                by_role[pkey[2]].append((gct, pkey))
            for role in ROLES:
                cands = sorted(by_role.get(role, []), key=lambda x: x[0], reverse=True)
                if not cands:
                    continue
                gct, pkey = cands[0]
                pid, pname, _ = pkey
                champs_sorted = sorted(
                    player_champs[pkey].items(),
                    key=lambda kv: (kv[1][0], kv[1][1]),
                    reverse=True,
                )
                roster_pools.append(
                    {
                        "player_id": pid,
                        "player_name": pname,
                        "role": role,
                        "games_played": gct,
                        "unique_champions": len(champs_sorted),
                        "top_champions": [
                            {
                                "champion": ch,
                                "games": st[0],
                                "wins": st[1],
                                "win_rate": round(st[1] / st[0], 3),
                                "fearless_late_games": st[2],
                                "archetypes": list(get_champion_profile(ch).archetypes),
                            }
                            for ch, st in champs_sorted[:8]
                        ],
                    }
                )

        # Ontology traits + clickable VOD evidence clips for team and its roster
        team_node_id = f"team:{team_id}"
        roster_node_ids = [f"player:{p['player_id']}" for p in roster_pools]
        scope_nodes = [team_node_id, *roster_node_ids]
        ph_n = ",".join("?" for _ in scope_nodes)
        edge_rows = conn.execute(
            f"""
            SELECT e.*, sn.label AS src_label, sn.node_type AS src_type,
                   dn.label AS dst_label, dn.node_type AS dst_type, dn.canonical_key AS dst_key
            FROM ontology_edges e
            JOIN ontology_nodes sn ON sn.node_id = e.src_node_id
            JOIN ontology_nodes dn ON dn.node_id = e.dst_node_id
            WHERE e.src_node_id IN ({ph_n})
              AND e.relation_type IN ('HAS_TRAIT', 'EXCELS_IN_ARCHETYPE', 'VULNERABLE_TO')
            ORDER BY
                CASE e.source_kind WHEN 'HYBRID' THEN 0 WHEN 'VLM' THEN 1 ELSE 2 END,
                CASE e.relation_type WHEN 'HAS_TRAIT' THEN 0 WHEN 'VULNERABLE_TO' THEN 1 ELSE 2 END,
                e.confidence DESC,
                e.weight DESC
            """,
            scope_nodes,
        ).fetchall()

        edge_ids = [e["edge_id"] for e in edge_rows]
        clips_by_edge: dict[str, list[dict[str, Any]]] = defaultdict(list)
        if edge_ids:
            ph_e = ",".join("?" for _ in edge_ids)
            clip_rows = conn.execute(
                f"SELECT * FROM evidence_clips WHERE edge_id IN ({ph_e}) ORDER BY confidence DESC",
                edge_ids,
            ).fetchall()
            for c in clip_rows:
                clips_by_edge[c["edge_id"]].append(
                    {
                        "evidence_id": c["evidence_id"],
                        "series_id": c["series_id"],
                        "game_id": c["game_id"],
                        "game_number": c["game_number"],
                        "vod_url": c["vod_url"],
                        "timestamp_s": c["timestamp_s"],
                        "game_clock": c["game_clock"],
                        "observation": c["observation"],
                        "source_type": c["source_type"],
                        "confidence": c["confidence"],
                    }
                )

        ontology_traits = [
            {
                "edge_id": e["edge_id"],
                "subject": e["src_label"],
                "subject_type": e["src_type"],
                "relation": e["relation_type"],
                "trait_key": e["dst_key"],
                "trait_label": e["dst_label"],
                "category": e["category"],
                "polarity": e["polarity"],
                "weight": e["weight"],
                "sample_count": e["sample_count"],
                "total_analyzed": e["total_analyzed"],
                "confidence": e["confidence"],
                "summary": e["summary"],
                "counterplay_hint": e["counterplay_hint"],
                "source_kind": e["source_kind"],
                "evidence_clips": clips_by_edge.get(e["edge_id"], []),
            }
            for e in edge_rows
        ]

        counter_rows = conn.execute(
            "SELECT * FROM counter_strategies WHERE target_team_id = ? ORDER BY priority_score DESC",
            (team_id,),
        ).fetchall()
        counter_strategies = [
            {
                "strategy_id": c["strategy_id"],
                "title": c["title"],
                "trigger_condition": c["trigger_condition"],
                "action_text": c["action_text"],
                "expected_impact": c["expected_impact"],
                "priority_score": c["priority_score"],
                "evidence_edge_ids": json.loads(c["evidence_edge_ids_json"] or "[]"),
            }
            for c in counter_rows
        ]

        # Recent games with VOD link + detected high-leverage moments
        recent_games = []
        for g in games[:12]:
            vod = conn.execute(
                "SELECT youtube_url, vod_game_zero_offset_s FROM vod_links WHERE series_id = ? AND game_number = ?",
                (g["series_id"], g["game_number"]),
            ).fetchone()
            moments = conn.execute(
                "SELECT moment_id, moment_type, game_clock_start_s, game_clock_end_s, context_summary FROM candidate_moments WHERE game_id = ? ORDER BY game_clock_start_s",
                (g["game_id"],),
            ).fetchall()
            opp_name = g["red_team_name"] if g["blue_team_id"] == team_id else g["blue_team_name"]
            team_side = "blue" if g["blue_team_id"] == team_id else "red"
            recent_games.append(
                {
                    "series_id": g["series_id"],
                    "game_id": g["game_id"],
                    "game_number": g["game_number"],
                    "event": g["event"],
                    "patch": g["patch"],
                    "started_at": g["started_at"],
                    "opponent": opp_name,
                    "side": team_side,
                    "won": g["winner_team_id"] == team_id,
                    "duration_s": g["duration_s"],
                    "youtube_url": vod["youtube_url"] if vod else None,
                    "vod_offset_s": vod["vod_game_zero_offset_s"] if vod else 0,
                    "moments": [dict(m) for m in moments],
                }
            )

    return {
        "team": {
            "team_id": team["team_id"],
            "name": team["name"],
            "events": team["events"],
            "available_patches": available_patches,
        },
        "record": {
            "overall": {"games": total_g, "wins": wins, "win_rate": round(wins / total_g, 3) if total_g else 0.0},
            "blue": _split_stat(blue_g),
            "red": _split_stat(red_g),
            "games_1_2": _split_stat(early_g),
            "fearless_games_3_5": _split_stat(late_g),
        },
        "macro": macro_summary,
        "draft": {
            "top_picks": top_picks,
            "top_bans_by": top_bans_by,
            "top_bans_against": top_bans_against,
            "b1_priority": b1_priority,
            "fearless_shifts": fearless_shifts,
        },
        "roster_pools": roster_pools,
        "ontology_traits": ontology_traits,
        "counter_strategies": counter_strategies,
        "recent_games": recent_games,
    }


def get_team_ontology_graph(
    store: OntologyStore,
    team_id: str,
    *,
    category: str | None = None,
    polarity: str | None = None,
    min_confidence: float = 0.0,
) -> dict[str, Any]:
    """Return ReactFlow-ready typed ontology graph (nodes, edges, evidence clips) for a team."""
    team_node_id = f"team:{team_id}"
    with store.connection() as conn:
        team_node = conn.execute("SELECT * FROM ontology_nodes WHERE node_id = ?", (team_node_id,)).fetchone()
        if not team_node:
            raise KeyError(f"Ontology node for team {team_id} not found")

        # 1-hop roster members (top 5 active players)
        roster_edges = conn.execute(
            """
            SELECT * FROM ontology_edges
            WHERE src_node_id = ? AND relation_type = 'ROSTER_MEMBER'
            ORDER BY sample_count DESC LIMIT 7
            """,
            (team_node_id,),
        ).fetchall()
        player_node_ids = [e["dst_node_id"] for e in roster_edges]

        # Team + Player traits, archetypes, and top comfort champions (2-hop)
        scope = [team_node_id, *player_node_ids]
        ph = ",".join("?" for _ in scope)
        raw_edges = conn.execute(
            f"""
            SELECT * FROM ontology_edges
            WHERE src_node_id IN ({ph})
              AND confidence >= ?
            ORDER BY
                CASE source_kind WHEN 'HYBRID' THEN 0 WHEN 'VLM' THEN 1 ELSE 2 END,
                weight DESC,
                sample_count DESC
            """,
            [*scope, min_confidence],
        ).fetchall()

        kept_edges = list(roster_edges)
        champ_per_player: Counter[str] = Counter()
        for e in raw_edges:
            if e["relation_type"] == "ROSTER_MEMBER":
                continue
            if category and category != "ALL" and e["category"] != category:
                continue
            if polarity and polarity != "ALL" and e["polarity"] != polarity:
                continue
            if e["relation_type"] == "PLAYS_CHAMPION":
                if champ_per_player[e["src_node_id"]] >= 3:
                    continue
                champ_per_player[e["src_node_id"]] += 1
            kept_edges.append(e)

        node_ids = {team_node_id}
        for e in kept_edges:
            node_ids.add(e["src_node_id"])
            node_ids.add(e["dst_node_id"])

        ph_n = ",".join("?" for _ in node_ids)
        nodes = conn.execute(f"SELECT * FROM ontology_nodes WHERE node_id IN ({ph_n})", list(node_ids)).fetchall()

        edge_ids = [e["edge_id"] for e in kept_edges]
        clips_by_edge: dict[str, list[dict[str, Any]]] = defaultdict(list)
        if edge_ids:
            ph_e = ",".join("?" for _ in edge_ids)
            for c in conn.execute(f"SELECT * FROM evidence_clips WHERE edge_id IN ({ph_e})", edge_ids).fetchall():
                clips_by_edge[c["edge_id"]].append(dict(c))

    return {
        "team_id": team_id,
        "nodes": [
            {
                "id": n["node_id"],
                "type": n["node_type"],
                "canonical_key": n["canonical_key"],
                "label": n["label"],
                "metadata": json.loads(n["metadata_json"] or "{}"),
            }
            for n in nodes
        ],
        "edges": [
            {
                "id": e["edge_id"],
                "source": e["src_node_id"],
                "target": e["dst_node_id"],
                "relation": e["relation_type"],
                "category": e["category"],
                "polarity": e["polarity"],
                "weight": e["weight"],
                "sample_count": e["sample_count"],
                "total_analyzed": e["total_analyzed"],
                "confidence": e["confidence"],
                "summary": e["summary"],
                "counterplay_hint": e["counterplay_hint"],
                "source_kind": e["source_kind"],
                "evidence_clips": clips_by_edge.get(e["edge_id"], []),
            }
            for e in kept_edges
        ],
    }


def detect_fearless_archetype_collapse(
    store: OntologyStore,
    team_id: str,
    locked_champions: set[str],
    banned_or_picked: set[str],
) -> list[dict[str, Any]]:
    """Multi-hop ontology query detecting role & archetype pool squeezes under Fearless lockouts."""
    unavailable = {c.lower() for c in (locked_champions | banned_or_picked)}
    dossier = get_team_scouting_dossier(store, team_id)
    alerts: list[dict[str, Any]] = []

    for player in dossier["roster_pools"]:
        comfort_pool = [c for c in player["top_champions"] if c["games"] >= 2]
        if not comfort_pool:
            continue
        remaining = [c for c in comfort_pool if c["champion"].lower() not in unavailable]
        removed = [c for c in comfort_pool if c["champion"].lower() in unavailable]

        # Role-level pool collapse
        if len(removed) >= 1 and len(remaining) <= 2:
            severity = "CRITICAL" if len(remaining) <= 1 else "HIGH"
            next_pinch = remaining[0]["champion"] if remaining else None
            alerts.append(
                {
                    "severity": severity,
                    "role": player["role"],
                    "player_name": player["player_name"],
                    "archetype": None,
                    "removed_champions": [c["champion"] for c in removed],
                    "remaining_comfort": [c["champion"] for c in remaining],
                    "recommended_ban": next_pinch,
                    "headline": (
                        f"{player['player_name']} ({player['role']}) squeezed to {len(remaining)} proven comfort pick(s)"
                    ),
                    "detail": (
                        f"Unavailable: {', '.join(c['champion'] for c in removed)}. "
                        + (
                            f"Banning {next_pinch} forces them onto untested/sub-2-game picks."
                            if next_pinch
                            else "All proven comfort picks are gone!"
                        )
                    ),
                }
            )

        # Archetype-level pinch per role (e.g., Jungler losing all low_econ_engage champs)
        arch_groups: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for c in comfort_pool:
            for arch in c["archetypes"]:
                arch_groups[arch].append(c)
        for arch, champs in arch_groups.items():
            if len(champs) < 2:
                continue
            rem_a = [c for c in champs if c["champion"].lower() not in unavailable]
            gone_a = [c for c in champs if c["champion"].lower() in unavailable]
            if len(gone_a) >= 1 and len(rem_a) == 1:
                last_ch = rem_a[0]
                alerts.append(
                    {
                        "severity": "MEDIUM",
                        "role": player["role"],
                        "player_name": player["player_name"],
                        "archetype": ARCHETYPE_LABELS.get(arch, arch),
                        "removed_champions": [c["champion"] for c in gone_a],
                        "remaining_comfort": [last_ch["champion"]],
                        "recommended_ban": last_ch["champion"],
                        "headline": (
                            f"{player['player_name']} has only 1 {ARCHETYPE_LABELS.get(arch, arch)} pick left ({last_ch['champion']})"
                        ),
                        "detail": (
                            f"{', '.join(c['champion'] for c in gone_a)} locked/banned. "
                            f"Banning {last_ch['champion']} ({last_ch['games']}g, {int(last_ch['win_rate'] * 100)}% WR) "
                            f"collapses their {ARCHETYPE_LABELS.get(arch, arch)} option."
                        ),
                    }
                )

    sev_rank = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2}
    alerts.sort(key=lambda a: (sev_rank.get(a["severity"], 3), len(a["remaining_comfort"])))
    return alerts[:8]


def get_self_scouting_leaks(store: OntologyStore, team_id: str = "47351") -> dict[str, Any]:
    """Audit Cloud9 Kia (or selected team) for predictable draft/macro leaks opponents can exploit."""
    dossier = get_team_scouting_dossier(store, team_id)
    leaks: list[dict[str, Any]] = []

    # 1. Weaknesses & predictable non-strength tendencies from ontology
    for tr in dossier["ontology_traits"]:
        if tr["polarity"] == "WEAKNESS" or (tr["polarity"] == "TENDENCY" and tr["relation"] == "HAS_TRAIT" and tr["weight"] >= 0.45):
            leaks.append(
                {
                    "leak_type": "ONTOLOGY_TRAIT",
                    "severity": "HIGH" if tr["polarity"] == "WEAKNESS" else "MEDIUM",
                    "title": f"{tr['subject']}: {tr['trait_label']}",
                    "evidence": f"{tr['summary']} ({tr['sample_count']}/{tr['total_analyzed']} games, {tr['source_kind']})",
                    "remediation": tr["counterplay_hint"] or "Vary draft/macro script across Games 1-3.",
                    "evidence_clips": tr["evidence_clips"],
                }
            )

    # 2. Narrowest Fearless champion pool on roster
    for p in sorted(dossier["roster_pools"], key=lambda x: x["unique_champions"])[:2]:
        leaks.append(
            {
                "leak_type": "FEARLESS_POOL_DEPTH",
                "severity": "MEDIUM",
                "title": f"Fearless Pinch Risk — {p['player_name']} ({p['role']})",
                "evidence": (
                    f"{p['unique_champions']} unique champions across {p['games_played']} games; "
                    f"top 2 picks: {', '.join(c['champion'] for c in p['top_champions'][:2])}."
                ),
                "remediation": f"Expand {p['role']} Game 3-5 scrim reps across a secondary draft archetype.",
                "evidence_clips": [],
            }
        )

    # 3. Side win-rate skew
    b_wr = dossier["record"]["blue"]["win_rate"]
    r_wr = dossier["record"]["red"]["win_rate"]
    if abs(b_wr - r_wr) >= 0.12 and dossier["record"]["red"]["games"] >= 5:
        weaker_side = "Red" if r_wr < b_wr else "Blue"
        leaks.append(
            {
                "leak_type": "SIDE_SKEW",
                "severity": "HIGH",
                "title": f"{weaker_side}-Side Win-Rate Drop ({int(min(b_wr, r_wr) * 100)}% vs {int(max(b_wr, r_wr) * 100)}%)",
                "evidence": (
                    f"Blue: {dossier['record']['blue']['wins']}/{dossier['record']['blue']['games']} ({int(b_wr * 100)}%) | "
                    f"Red: {dossier['record']['red']['wins']}/{dossier['record']['red']['games']} ({int(r_wr * 100)}%)."
                ),
                "remediation": f"Review {weaker_side}-side Phase-1 ban priority and R5/B1 draft scripts.",
                "evidence_clips": [],
            }
        )

    return {
        "team": dossier["team"],
        "record": dossier["record"],
        "leaks": leaks,
    }
