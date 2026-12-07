"""Tests for GRID streaming parser caveats (multi-session, rollbacks, partial states, moment detection)."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from backend.ingest.grid_stream import parse_series_feed
from backend.ingest.moment_detector import detect_high_leverage_moments

if sys.version_info >= (3, 14):
    from compression import zstd as _zstd_mod

    def write_zst_lines(path: Path, objs: list[dict]) -> None:
        with _zstd_mod.open(path, "wt", encoding="utf-8") as f:
            for o in objs:
                f.write(json.dumps(o) + "\n")
else:
    import zstandard as _zstd

    def write_zst_lines(path: Path, objs: list[dict]) -> None:
        with _zstd.open(path, "wt", encoding="utf-8") as f:
            for o in objs:
                f.write(json.dumps(o) + "\n")


def test_grid_stream_handles_rollbacks_multisession_and_moments(tmp_path: Path):
    feed = tmp_path / "events_999999_grid.jsonl.zst"
    envelopes = [
        # Session 1 start
        {
            "occurredAt": "2026-04-04T20:00:00Z",
            "seriesId": "999999",
            "sequenceNumber": 1,
            "events": [{"id": "e0", "type": "grid-started-feed"}],
        },
        # Abandoned game g_bad -> rolled back by series-!started-game
        {
            "occurredAt": "2026-04-04T20:01:00Z",
            "seriesId": "999999",
            "sequenceNumber": 2,
            "events": [
                {"id": "e1", "type": "series-started-game", "target": {"id": "g_bad"}},
                {"id": "e2", "type": "series-!started-game", "target": {"id": "g_bad"}},
            ],
        },
        # Valid game g1 full state with draftActions and jungler position
        {
            "occurredAt": "2026-04-04T20:05:00Z",
            "seriesId": "999999",
            "sequenceNumber": 3,
            "events": [
                {
                    "id": "e3",
                    "type": "series-started-game",
                    "target": {"id": "g1"},
                    "includesFullState": True,
                    "seriesState": {
                        "games": [
                            {
                                "id": "g1",
                                "clock": {"currentSeconds": 180},
                                "map": {"bounds": {"max": {"x": 15000, "y": 15000}}},
                                "draftActions": [
                                    {"type": "ban", "drafter": {"id": "47351"}, "draftable": {"name": "Skarner"}},
                                    {"type": "ban", "drafter": {"id": "99001"}, "draftable": {"name": "Azir"}},
                                    {"type": "ban", "drafter": {"id": "47351"}, "draftable": {"name": "Maokai"}},
                                    {"type": "ban", "drafter": {"id": "99001"}, "draftable": {"name": "Rumble"}},
                                    {"type": "ban", "drafter": {"id": "47351"}, "draftable": {"name": "Sejuani"}},
                                    {"type": "ban", "drafter": {"id": "99001"}, "draftable": {"name": "Orianna"}},
                                    {"type": "pick", "drafter": {"id": "47351"}, "draftable": {"name": "Vi"}},
                                ],
                                "teams": [
                                    {"id": "47351", "players": [{"id": "p2", "name": "Blaber", "position": {"x": 3000, "y": 11000}}]},
                                    {"id": "99001", "players": [{"id": "q2", "name": "UmTi", "position": {"x": 12000, "y": 3500}}]},
                                ],
                            }
                        ]
                    },
                }
            ],
        },
        # First blood + Void Grubs + Dragon + Baron + Late teamfight cluster
        {
            "occurredAt": "2026-04-04T20:09:00Z",
            "seriesId": "999999",
            "sequenceNumber": 4,
            "events": [
                {
                    "id": "e4",
                    "type": "player-killed-player",
                    "actor": {"type": "player", "id": "p2", "state": {"name": "Blaber"}},
                    "target": {"type": "player", "id": "q2", "state": {"name": "UmTi"}},
                    "seriesState": {"games": [{"id": "g1", "clock": {"currentSeconds": 240}}]},
                },
                {
                    "id": "e5",
                    "type": "player-completed-slayVoidGrub",
                    "actor": {"type": "player", "id": "p2", "state": {"name": "Blaber"}},
                    "seriesState": {"games": [{"id": "g1", "clock": {"currentSeconds": 380}}]},
                },
                {
                    "id": "e6",
                    "type": "player-completed-slayDragon",
                    "actor": {"type": "player", "id": "q2", "state": {"name": "UmTi"}},
                    "seriesState": {"games": [{"id": "g1", "clock": {"currentSeconds": 420}}]},
                },
                {
                    "id": "e7",
                    "type": "player-completed-slayBaron",
                    "actor": {"type": "player", "id": "p2", "state": {"name": "Blaber"}},
                    "seriesState": {"games": [{"id": "g1", "clock": {"currentSeconds": 1440}}]},
                },
            ],
        },
    ]
    write_zst_lines(feed, envelopes)

    parsed = parse_series_feed(
        feed_path=feed,
        series_id="999999",
        valid_game_ids={"g1"},
        game_number_by_id={"g1": 1},
        jungler_player_ids_by_game={"g1": {"p2", "q2"}},
        game_winner_by_id={"g1": "47351"},
        game_sides_by_id={"g1": {"47351": "blue", "99001": "red"}},
    )
    assert len(parsed) == 1
    g1 = parsed[0]
    assert g1.game_id == "g1"
    assert len(g1.draft_actions) == 7
    assert g1.draft_actions[6].slot_code == "B1"
    assert g1.draft_actions[6].character_name == "Vi"

    c9_macro = g1.macro_by_team["47351"]
    assert c9_macro.first_blood == 1
    assert c9_macro.first_grubs == 1
    assert c9_macro.barons == 1
    assert c9_macro.jg_early_top_pct == 1.0  # (3000, 11000) is top quadrant

    tl_macro = g1.macro_by_team["99001"]
    assert tl_macro.first_drake == 1
    assert tl_macro.jg_early_bot_pct == 1.0  # (12000, 3500) is bot quadrant

    moments = detect_high_leverage_moments(g1)
    mtypes = {m.moment_type for m in moments}
    assert {"level_1_setup", "first_blood_tempo", "first_grubs_setup", "first_drake_setup", "baron_setup"} <= mtypes
