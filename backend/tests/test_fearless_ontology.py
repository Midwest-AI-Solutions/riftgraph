"""Tests for Fearless Draft lockouts, Pool-Squeeze ontology queries, and Gemini VLM schema validation."""

from __future__ import annotations

from pathlib import Path

import pytest
from pydantic import ValidationError

from backend.draft.empirical import compute_empirical_tables, evaluate_board_matchups_and_synergies
from backend.draft.fearless_engine import (
    FearlessDraftState,
    PriorGameDraft,
    compute_fearless_lockouts,
    next_draft_turn,
    validate_draft_state,
)
from backend.draft.predictor import evaluate_fearless_draft, simulate_opponent_action
from backend.export_snapshot import build_aggregate_snapshot
from backend.ontology.grid_compiler import compile_grid_ontology
from backend.ontology.queries import (
    detect_fearless_archetype_collapse,
    get_self_scouting_leaks,
    get_team_ontology_graph,
    get_team_scouting_dossier,
)
from backend.ontology.store import OntologyStore
from backend.vlm.ontology_compiler import ingest_clip_analysis_into_ontology
from backend.vlm.schemas import ClipAnalysisResult, ObservedTrait
from backend.vlm.vod_sync import canonical_youtube_url, extract_youtube_id, parse_mmss_to_seconds


def _seed_synthetic_store(tmp_path: Path) -> OntologyStore:
    store = OntologyStore(tmp_path / "test.sqlite")
    with store.connection() as conn:
        conn.executemany(
            "INSERT INTO teams (team_id, name, series_count, events) VALUES (?, ?, ?, ?)",
            [
                ("47351", "Cloud9 Kia", 10, "LCS - Split 1 2026; LCS - Split 2 2026"),
                ("99001", "Team Liquid", 10, "LCS - Split 1 2026; LCS - Split 2 2026"),
            ],
        )
        conn.executemany(
            "INSERT INTO players (player_id, name, latest_team_id, latest_team_name, primary_role, series_count) VALUES (?, ?, ?, ?, ?, ?)",
            [
                ("p1", "Thanatos", "47351", "Cloud9 Kia", "TOP", 10),
                ("p2", "Blaber", "47351", "Cloud9 Kia", "JUNGLE", 10),
                ("p3", "Loki", "47351", "Cloud9 Kia", "MID", 10),
                ("p4", "Zven", "47351", "Cloud9 Kia", "BOT", 10),
                ("p5", "Vulcan", "47351", "Cloud9 Kia", "SUPPORT", 10),
                ("q1", "Impact", "99001", "Team Liquid", "TOP", 10),
                ("q2", "UmTi", "99001", "Team Liquid", "JUNGLE", 10),
                ("q3", "APA", "99001", "Team Liquid", "MID", 10),
                ("q4", "Yeon", "99001", "Team Liquid", "BOT", 10),
                ("q5", "CoreJJ", "99001", "Team Liquid", "SUPPORT", 10),
            ],
        )
        for ch in [
            "K'Sante", "Rumble", "Sejuani", "Maokai", "Vi", "Azir", "Orianna",
            "Corki", "Varus", "Kai'Sa", "Rell", "Nautilus", "Skarner", "Ahri",
        ]:
            conn.execute(
                "INSERT INTO champions (character_id, name, games_played, roles_json, archetypes_json) VALUES (?, ?, 20, '[]', '[]')",
                (f"c_{ch}", ch),
            )
        conn.execute(
            "INSERT INTO series (series_id, event, stage, teams_label, game_count, is_fearless) VALUES ('s1', 'LCS - Split 2 2026', 'Playoffs', 'Cloud9 Kia vs Team Liquid', 6, 1)"
        )

        # Create 6 valid games where UmTi heavily relies on Sejuani (3g) and Maokai (3g)
        for gnum in range(1, 7):
            gid = f"g{gnum}"
            tl_won = 1 if gnum <= 2 else 0  # TL strong in G1-2, drops in Fearless G3-6
            winner = "99001" if tl_won else "47351"
            conn.execute(
                """
                INSERT INTO games (game_id, series_id, game_number, patch, winner_team_id,
                    blue_team_id, blue_team_name, red_team_id, red_team_name, session, session_valid, duration_s)
                VALUES (?, 's1', ?, '16.4', ?, '47351', 'Cloud9 Kia', '99001', 'Team Liquid', 1, 1, 2000)
                """,
                (gid, gnum, winner),
            )
            tl_jg_champ = "Sejuani" if gnum % 2 == 1 else "Maokai"
            c9_roster = [
                ("p1", "Thanatos", "Rumble", "TOP"),
                ("p2", "Blaber", "Vi", "JUNGLE"),
                ("p3", "Loki", "Azir", "MID"),
                ("p4", "Zven", "Varus", "BOT"),
                ("p5", "Vulcan", "Rell", "SUPPORT"),
            ]
            tl_roster = [
                ("q1", "Impact", "K'Sante", "TOP"),
                ("q2", "UmTi", tl_jg_champ, "JUNGLE"),
                ("q3", "APA", "Orianna", "MID"),
                ("q4", "Yeon", "Kai'Sa", "BOT"),
                ("q5", "CoreJJ", "Nautilus", "SUPPORT"),
            ]
            for pid, pname, ch, role in c9_roster:
                conn.execute(
                    """
                    INSERT INTO rosters (series_id, game_id, game_number, team_id, team_name, side,
                        player_id, player_name, character_id, character_name, inferred_role, won)
                    VALUES ('s1', ?, ?, '47351', 'Cloud9 Kia', 'blue', ?, ?, ?, ?, ?, ?)
                    """,
                    (gid, gnum, pid, pname, f"c_{ch}", ch, role, 1 - tl_won),
                )
            for pid, pname, ch, role in tl_roster:
                conn.execute(
                    """
                    INSERT INTO rosters (series_id, game_id, game_number, team_id, team_name, side,
                        player_id, player_name, character_id, character_name, inferred_role, won)
                    VALUES ('s1', ?, ?, '99001', 'Team Liquid', 'red', ?, ?, ?, ?, ?, ?)
                    """,
                    (gid, gnum, pid, pname, f"c_{ch}", ch, role, tl_won),
                )
            conn.execute(
                """
                INSERT INTO macro_metrics (series_id, game_id, game_number, team_id, side, won,
                    first_grubs, first_drake, jg_early_top_pct, jg_early_mid_pct, jg_early_bot_pct,
                    early_kills_14, duration_s)
                VALUES ('s1', ?, ?, '99001', 'red', ?, 1, 0, 0.56, 0.22, 0.22, 2, 2000)
                """,
                (gid, gnum, tl_won),
            )
            conn.execute(
                """
                INSERT INTO macro_metrics (series_id, game_id, game_number, team_id, side, won,
                    first_grubs, first_drake, jg_early_top_pct, jg_early_mid_pct, jg_early_bot_pct,
                    early_kills_14, duration_s)
                VALUES ('s1', ?, ?, '47351', 'blue', ?, 0, 1, 0.25, 0.25, 0.50, 4, 2000)
                """,
                (gid, gnum, 1 - tl_won),
            )

    compile_grid_ontology(store)
    return store


def test_fearless_lockouts_and_validation():
    state = FearlessDraftState(
        blue_team_id="47351",
        red_team_id="99001",
        game_number=3,
        fearless_mode="hard",
        prior_games=[
            PriorGameDraft(game_number=1, blue_picks=["Vi", "Azir"], red_picks=["Sejuani", "Orianna"]),
            PriorGameDraft(game_number=2, blue_picks=["Rumble"], red_picks=["Maokai"]),
        ],
        blue_picks=["Sejuani"],  # Illegal under Hard Fearless!
    )
    lockouts = compute_fearless_lockouts(state)
    assert "Sejuani" in lockouts["all"]
    assert "Maokai" in lockouts["all"]
    errors = validate_draft_state(state)
    assert any("Fearless lockout violation" in e for e in errors)


def test_draft_turn_progression():
    st = FearlessDraftState(
        blue_team_id="47351",
        red_team_id="99001",
        blue_bans=["Sejuani", "Maokai", "K'Sante"],
        red_bans=["Rumble", "Vi", "Azir"],
    )
    turn = next_draft_turn(st)
    assert turn["side"] == "blue"
    assert turn["action_type"] == "pick"
    assert turn["slot_code"] == "B1"


def test_pool_squeeze_and_draft_evaluation(tmp_path: Path):
    store = _seed_synthetic_store(tmp_path)
    # Lock Sejuani from Game 1 -> UmTi only has Maokai left in low-econ engage comfort pool!
    alerts = detect_fearless_archetype_collapse(
        store, "99001", locked_champions={"Sejuani"}, banned_or_picked=set()
    )
    assert len(alerts) > 0
    assert any(a["player_name"] == "UmTi" and a["recommended_ban"] == "Maokai" for a in alerts)

    state = FearlessDraftState(
        blue_team_id="47351",
        red_team_id="99001",
        game_number=2,
        prior_games=[PriorGameDraft(game_number=1, blue_picks=["Vi"], red_picks=["Sejuani"])],
    )
    ev = evaluate_fearless_draft(store, state)
    assert ev["valid"] is True
    assert 0.05 <= ev["win_probability"]["blue"] <= 0.95
    assert len(ev["recommendations"]["recommended_bans"]) > 0
    # Maokai should be promoted as a pool-squeeze ban!
    assert any(b["champion"] == "Maokai" and b["is_pool_squeeze"] for b in ev["recommendations"]["recommended_bans"])

    bot_step = simulate_opponent_action(store, state)
    assert bot_step["complete"] is False
    assert bot_step["action"]["champion"] is not None


def test_vlm_clip_ingestion_merges_into_hybrid_ontology(tmp_path: Path):
    store = _seed_synthetic_store(tmp_path)
    clip_res = ClipAnalysisResult(
        moment_type="first_grubs_setup",
        game_clock_verified="06:04",
        macro_summary="Team Liquid forced 6:00 Grubs without mid priority and got collapsed on.",
        traits=[
            ObservedTrait(
                subject_type="TEAM",
                subject_name="Team Liquid",
                category="OBJECTIVE_SETUP_POSTURE",
                trait_key="early_grubs_overcommit",
                polarity="WEAKNESS",
                severity_score=0.85,
                observation="Started Void Grubs while mid wave was pushed under turret, losing 2-for-0.",
                exact_timestamp_s=742,
                game_clock="06:04",
                counterplay_hint="Draft level-6 mid prio and trap top river brush at 5:45.",
            )
        ],
    )
    merged = ingest_clip_analysis_into_ontology(
        store,
        clip_res,
        series_id="s1",
        game_id="g1",
        game_number=1,
        youtube_url="https://youtu.be/dQw4w9WgXcQ?t=10",
    )
    assert merged["edges_updated"] == 1
    assert merged["evidence_clips_added"] == 1

    dossier = get_team_scouting_dossier(store, "99001")
    hybrid_traits = [t for t in dossier["ontology_traits"] if t["trait_key"] == "early_grubs_overcommit"]
    assert len(hybrid_traits) == 1
    assert hybrid_traits[0]["source_kind"] == "HYBRID"
    assert len(hybrid_traits[0]["evidence_clips"]) == 1
    assert hybrid_traits[0]["evidence_clips"][0]["timestamp_s"] == 742

    graph = get_team_ontology_graph(store, "99001")
    assert len(graph["nodes"]) >= 5
    assert len(graph["edges"]) >= 5

    self_scout = get_self_scouting_leaks(store, "47351")
    assert self_scout["team"]["team_id"] == "47351"


def test_pydantic_rejects_bad_vlm_payload_and_vod_helpers():
    with pytest.raises(ValidationError):
        ObservedTrait(
            subject_type="TEAM",
            subject_name="Cloud9 Kia",
            category="INVALID_CAT",  # type: ignore[arg-type]
            trait_key="foo",
            polarity="WEAKNESS",
            severity_score=1.5,  # > 1.0
            observation="bad",
            exact_timestamp_s=-5,
            counterplay_hint="none",
        )
    assert extract_youtube_id("https://youtu.be/abcDEF12345?t=99") == "abcDEF12345"
    assert canonical_youtube_url("https://youtu.be/abcDEF12345") == "https://www.youtube.com/watch?v=abcDEF12345"
    assert parse_mmss_to_seconds("14:05") == 845


def test_empirical_lane_counters_and_duo_synergies(tmp_path: Path):
    store = _seed_synthetic_store(tmp_path)
    tables = compute_empirical_tables(store, min_games=3)
    # In synthetic store, Azir beats Orianna 4-2 across 6 games, and Vi+Azir wins 4-2
    assert ("MID", "Azir", "Orianna") in tables.lane_matchups
    m = tables.lane_matchups[("MID", "Azir", "Orianna")]
    assert m["games"] == 6
    assert m["wins"] == 4
    assert m["delta"] > 0

    pair = tuple(sorted(("Vi", "Azir")))
    assert pair in tables.duo_synergies
    assert tables.duo_synergies[pair]["games"] == 6

    board = evaluate_board_matchups_and_synergies(
        tables, blue_picks=["Vi", "Azir"], red_picks=["Sejuani", "Orianna"]
    )
    assert len(board["lane_counters"]) == 2
    assert len(board["duo_synergies"]) >= 1

    ev = evaluate_fearless_draft(
        store,
        FearlessDraftState(
            blue_team_id="47351",
            red_team_id="99001",
            blue_picks=["Vi", "Azir"],
            red_picks=["Sejuani", "Orianna"],
        ),
    )
    assert len(ev["empirical_insights"]["lane_counters"]) >= 1
    assert any(w["factor"] == "Empirical Lane Counters" for w in ev["win_probability"]["waterfall"])


def test_aggregate_snapshot_export_is_license_safe(tmp_path: Path):
    import json

    store = _seed_synthetic_store(tmp_path)
    snap = build_aggregate_snapshot(store, max_teams=10, min_empirical_games=3)
    assert snap["snapshot_version"] == "1.0-aggregate-only"
    assert len(snap["teams"]) == 2
    assert "47351" in snap["dossiers"]
    assert len(snap["empirical"]["lane_matchups"]) > 0
    raw_text = json.dumps(snap)
    for forbidden in ("seriesState", "sequenceNumber", ".zst", "player-completed-", "team-completed-"):
        assert forbidden not in raw_text
