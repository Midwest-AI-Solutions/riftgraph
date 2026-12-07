"""SQLite storage layer for RiftGraph's Playstyle & Draft Ontology and GRID aggregates."""

from __future__ import annotations

import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any

SCHEMA_SQL = """
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS teams (
    team_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    other_names TEXT DEFAULT '',
    series_count INTEGER DEFAULT 0,
    events TEXT DEFAULT '',
    first_seen TEXT,
    last_seen TEXT
);

CREATE TABLE IF NOT EXISTS players (
    player_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    other_names TEXT DEFAULT '',
    latest_team_id TEXT,
    latest_team_name TEXT,
    team_ids TEXT DEFAULT '',
    primary_role TEXT DEFAULT 'UNKNOWN',
    series_count INTEGER DEFAULT 0,
    first_seen TEXT,
    last_seen TEXT
);

CREATE TABLE IF NOT EXISTS champions (
    character_id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    games_played INTEGER DEFAULT 0,
    roles_json TEXT DEFAULT '[]',
    archetypes_json TEXT DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS series (
    series_id TEXT PRIMARY KEY,
    event TEXT NOT NULL,
    stage TEXT DEFAULT '',
    scheduled_start TEXT,
    teams_label TEXT DEFAULT '',
    file_relpath TEXT DEFAULT '',
    game_count INTEGER DEFAULT 0,
    is_fearless INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS games (
    game_id TEXT PRIMARY KEY,
    series_id TEXT NOT NULL,
    game_number INTEGER NOT NULL,
    patch TEXT DEFAULT '',
    started_at TEXT,
    finished INTEGER DEFAULT 1,
    winner_team_id TEXT,
    blue_team_id TEXT,
    blue_team_name TEXT,
    blue_score INTEGER DEFAULT 0,
    red_team_id TEXT,
    red_team_name TEXT,
    red_score INTEGER DEFAULT 0,
    session INTEGER DEFAULT 1,
    session_valid INTEGER DEFAULT 1,
    duration_s INTEGER DEFAULT 0,
    FOREIGN KEY (series_id) REFERENCES series(series_id)
);

CREATE TABLE IF NOT EXISTS rosters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    series_id TEXT NOT NULL,
    game_id TEXT NOT NULL,
    game_number INTEGER NOT NULL,
    team_id TEXT NOT NULL,
    team_name TEXT NOT NULL,
    side TEXT NOT NULL,
    player_id TEXT NOT NULL,
    player_name TEXT NOT NULL,
    character_id TEXT,
    character_name TEXT NOT NULL,
    inferred_role TEXT DEFAULT 'UNKNOWN',
    won INTEGER DEFAULT 0,
    UNIQUE(game_id, player_id)
);

CREATE TABLE IF NOT EXISTS draft_actions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    series_id TEXT NOT NULL,
    game_id TEXT NOT NULL,
    game_number INTEGER NOT NULL,
    seq_idx INTEGER NOT NULL,
    team_id TEXT NOT NULL,
    side TEXT NOT NULL,
    action_type TEXT NOT NULL, -- 'ban' or 'pick'
    character_name TEXT NOT NULL,
    slot_code TEXT DEFAULT '',
    UNIQUE(game_id, seq_idx)
);

CREATE TABLE IF NOT EXISTS macro_metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    series_id TEXT NOT NULL,
    game_id TEXT NOT NULL,
    game_number INTEGER NOT NULL,
    team_id TEXT NOT NULL,
    side TEXT NOT NULL,
    won INTEGER DEFAULT 0,
    kills INTEGER DEFAULT 0,
    deaths INTEGER DEFAULT 0,
    towers_destroyed INTEGER DEFAULT 0,
    first_tower INTEGER DEFAULT 0,
    dragons INTEGER DEFAULT 0,
    first_drake INTEGER DEFAULT 0,
    void_grubs INTEGER DEFAULT 0,
    first_grubs INTEGER DEFAULT 0,
    rift_heralds INTEGER DEFAULT 0,
    barons INTEGER DEFAULT 0,
    first_blood INTEGER DEFAULT 0,
    first_blood_time_s INTEGER,
    jg_early_top_pct REAL,
    jg_early_mid_pct REAL,
    jg_early_bot_pct REAL,
    early_kills_14 INTEGER DEFAULT 0,
    early_deaths_14 INTEGER DEFAULT 0,
    duration_s INTEGER DEFAULT 0,
    UNIQUE(game_id, team_id)
);

CREATE TABLE IF NOT EXISTS candidate_moments (
    moment_id TEXT PRIMARY KEY,
    series_id TEXT NOT NULL,
    game_id TEXT NOT NULL,
    game_number INTEGER NOT NULL,
    moment_type TEXT NOT NULL,
    game_clock_start_s INTEGER NOT NULL,
    game_clock_end_s INTEGER NOT NULL,
    involved_players_json TEXT DEFAULT '[]',
    context_summary TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS vod_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    series_id TEXT NOT NULL,
    game_id TEXT,
    game_number INTEGER NOT NULL,
    youtube_url TEXT NOT NULL,
    vod_game_zero_offset_s INTEGER DEFAULT 0,
    calibrated_by TEXT DEFAULT 'manual',
    notes TEXT DEFAULT '',
    UNIQUE(series_id, game_number)
);

CREATE TABLE IF NOT EXISTS ontology_nodes (
    node_id TEXT PRIMARY KEY,
    node_type TEXT NOT NULL, -- TEAM, PLAYER, CHAMPION, TRAIT, ARCHETYPE, COUNTER_STRATEGY
    canonical_key TEXT NOT NULL,
    label TEXT NOT NULL,
    metadata_json TEXT DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS ontology_edges (
    edge_id TEXT PRIMARY KEY,
    src_node_id TEXT NOT NULL,
    relation_type TEXT NOT NULL, -- HAS_TRAIT, PLAYS_CHAMPION, VULNERABLE_TO, COUNTERED_BY, EXCELS_IN_ARCHETYPE, ROSTER_MEMBER
    dst_node_id TEXT NOT NULL,
    category TEXT DEFAULT '',
    polarity TEXT DEFAULT 'TENDENCY', -- STRENGTH, WEAKNESS, TENDENCY
    weight REAL DEFAULT 0.5,
    sample_count INTEGER DEFAULT 1,
    total_analyzed INTEGER DEFAULT 1,
    confidence REAL DEFAULT 0.5,
    summary TEXT DEFAULT '',
    counterplay_hint TEXT DEFAULT '',
    source_kind TEXT DEFAULT 'GRID', -- GRID, VLM, HYBRID
    FOREIGN KEY (src_node_id) REFERENCES ontology_nodes(node_id),
    FOREIGN KEY (dst_node_id) REFERENCES ontology_nodes(node_id)
);

CREATE TABLE IF NOT EXISTS evidence_clips (
    evidence_id TEXT PRIMARY KEY,
    edge_id TEXT NOT NULL,
    series_id TEXT NOT NULL,
    game_id TEXT,
    game_number INTEGER DEFAULT 1,
    vod_url TEXT DEFAULT '',
    timestamp_s INTEGER DEFAULT 0,
    game_clock TEXT DEFAULT '',
    observation TEXT NOT NULL,
    source_type TEXT DEFAULT 'VLM_CLIP', -- VLM_CLIP, GRID_STAT
    confidence REAL DEFAULT 0.75,
    FOREIGN KEY (edge_id) REFERENCES ontology_edges(edge_id)
);

CREATE TABLE IF NOT EXISTS counter_strategies (
    strategy_id TEXT PRIMARY KEY,
    target_team_id TEXT NOT NULL,
    title TEXT NOT NULL,
    trigger_condition TEXT DEFAULT '',
    action_text TEXT NOT NULL,
    expected_impact TEXT DEFAULT '',
    priority_score REAL DEFAULT 0.5,
    evidence_edge_ids_json TEXT DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS vod_analysis_jobs (
    job_id TEXT PRIMARY KEY,
    status TEXT NOT NULL, -- queued, running, completed, failed
    youtube_url TEXT NOT NULL,
    series_id TEXT,
    game_id TEXT,
    game_number INTEGER DEFAULT 1,
    progress_pct INTEGER DEFAULT 0,
    status_message TEXT DEFAULT '',
    result_json TEXT DEFAULT '{}',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_games_series ON games(series_id);
CREATE INDEX IF NOT EXISTS idx_games_teams ON games(blue_team_id, red_team_id);
CREATE INDEX IF NOT EXISTS idx_rosters_team ON rosters(team_id, character_name);
CREATE INDEX IF NOT EXISTS idx_rosters_player ON rosters(player_id, character_name);
CREATE INDEX IF NOT EXISTS idx_draft_team ON draft_actions(team_id, action_type, character_name);
CREATE INDEX IF NOT EXISTS idx_draft_game ON draft_actions(game_id, seq_idx);
CREATE INDEX IF NOT EXISTS idx_macro_team ON macro_metrics(team_id);
CREATE INDEX IF NOT EXISTS idx_moments_game ON candidate_moments(game_id);
CREATE INDEX IF NOT EXISTS idx_edges_src ON ontology_edges(src_node_id);
CREATE INDEX IF NOT EXISTS idx_edges_dst ON ontology_edges(dst_node_id);
CREATE INDEX IF NOT EXISTS idx_evidence_edge ON evidence_clips(edge_id);
CREATE INDEX IF NOT EXISTS idx_counter_team ON counter_strategies(target_team_id);
"""


class OntologyStore:
    """Lightweight SQLite-backed store for GRID aggregates, ontology graph, and VLM evidence."""

    def __init__(self, db_path: Path | str):
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=30.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    @contextmanager
    def connection(self) -> Iterator[sqlite3.Connection]:
        conn = self._connect()
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self.connection() as conn:
            conn.executescript(SCHEMA_SQL)

    def reset(self) -> None:
        """Drop and recreate all tables for a clean rebuild."""
        if self.db_path.exists():
            self.db_path.unlink()
        for suffix in ("-wal", "-shm"):
            p = Path(f"{self.db_path}{suffix}")
            if p.exists():
                p.unlink()
        self._init_schema()

    def upsert_node(
        self,
        conn: sqlite3.Connection,
        node_id: str,
        node_type: str,
        canonical_key: str,
        label: str,
        metadata: dict[str, Any] | None = None,
    ) -> None:
        conn.execute(
            """
            INSERT INTO ontology_nodes (node_id, node_type, canonical_key, label, metadata_json)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(node_id) DO UPDATE SET
                label = excluded.label,
                metadata_json = excluded.metadata_json
            """,
            (node_id, node_type, canonical_key, label, json.dumps(metadata or {})),
        )

    def upsert_edge(
        self,
        conn: sqlite3.Connection,
        edge_id: str,
        src_node_id: str,
        relation_type: str,
        dst_node_id: str,
        *,
        category: str = "",
        polarity: str = "TENDENCY",
        weight: float = 0.5,
        sample_count: int = 1,
        total_analyzed: int = 1,
        confidence: float = 0.5,
        summary: str = "",
        counterplay_hint: str = "",
        source_kind: str = "GRID",
    ) -> None:
        conn.execute(
            """
            INSERT INTO ontology_edges (
                edge_id, src_node_id, relation_type, dst_node_id,
                category, polarity, weight, sample_count, total_analyzed,
                confidence, summary, counterplay_hint, source_kind
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(edge_id) DO UPDATE SET
                polarity = excluded.polarity,
                weight = excluded.weight,
                sample_count = excluded.sample_count,
                total_analyzed = excluded.total_analyzed,
                confidence = excluded.confidence,
                summary = excluded.summary,
                counterplay_hint = excluded.counterplay_hint,
                source_kind = excluded.source_kind
            """,
            (
                edge_id,
                src_node_id,
                relation_type,
                dst_node_id,
                category,
                polarity,
                weight,
                sample_count,
                total_analyzed,
                confidence,
                summary,
                counterplay_hint,
                source_kind,
            ),
        )

    def upsert_evidence(
        self,
        conn: sqlite3.Connection,
        evidence_id: str,
        edge_id: str,
        series_id: str,
        game_id: str | None,
        game_number: int,
        vod_url: str,
        timestamp_s: int,
        game_clock: str,
        observation: str,
        source_type: str = "VLM_CLIP",
        confidence: float = 0.8,
    ) -> None:
        conn.execute(
            """
            INSERT INTO evidence_clips (
                evidence_id, edge_id, series_id, game_id, game_number,
                vod_url, timestamp_s, game_clock, observation, source_type, confidence
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(evidence_id) DO UPDATE SET
                vod_url = excluded.vod_url,
                timestamp_s = excluded.timestamp_s,
                game_clock = excluded.game_clock,
                observation = excluded.observation,
                confidence = excluded.confidence
            """,
            (
                evidence_id,
                edge_id,
                series_id,
                game_id,
                game_number,
                vod_url,
                timestamp_s,
                game_clock,
                observation,
                source_type,
                confidence,
            ),
        )

    def stats_summary(self) -> dict[str, int]:
        tables = [
            "teams",
            "players",
            "champions",
            "series",
            "games",
            "rosters",
            "draft_actions",
            "macro_metrics",
            "candidate_moments",
            "vod_links",
            "ontology_nodes",
            "ontology_edges",
            "evidence_clips",
            "counter_strategies",
        ]
        out: dict[str, int] = {}
        with self.connection() as conn:
            for t in tables:
                out[t] = conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
        return out
