"""FastAPI contract tests for RiftGraph endpoints."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from backend.api import main as api_main
from backend.tests.test_fearless_ontology import _seed_synthetic_store


def test_api_endpoints_end_to_end(tmp_path: Path, monkeypatch):
    store = _seed_synthetic_store(tmp_path)
    monkeypatch.setattr(api_main, "_store", lambda: store)

    client = TestClient(api_main.app)

    h = client.get("/api/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"

    teams = client.get("/api/teams").json()["teams"]
    assert len(teams) == 2

    dossier = client.get("/api/teams/99001/dossier")
    assert dossier.status_code == 200
    assert dossier.json()["team"]["name"] == "Team Liquid"

    graph = client.get("/api/ontology/graph/99001")
    assert graph.status_code == 200
    assert len(graph.json()["nodes"]) > 0

    ev = client.post(
        "/api/draft/evaluate",
        json={
            "blue_team_id": "47351",
            "red_team_id": "99001",
            "game_number": 2,
            "fearless_mode": "hard",
            "prior_games": [{"game_number": 1, "blue_picks": ["Vi"], "red_picks": ["Sejuani"]}],
            "blue_bans": [],
            "red_bans": [],
            "blue_picks": [],
            "red_picks": [],
        },
    )
    assert ev.status_code == 200
    assert ev.json()["valid"] is True

    # Invalid YouTube URL rejected cleanly
    bad_vod = client.post(
        "/api/vod/analyze",
        json={"youtube_url": "https://example.com/not-youtube", "vod_start_s": 10, "vod_end_s": 50},
    )
    assert bad_vod.status_code == 400
