"""Compiles Gemini VLM ClipAnalysisResult objects into the SQLite Playstyle & Draft Ontology."""

from __future__ import annotations

import hashlib
import json
import sqlite3
from typing import Any

from backend.ontology.store import OntologyStore
from backend.ontology.taxonomy import TRAIT_TAXONOMY, canonicalize_trait_key
from backend.vlm.schemas import ClipAnalysisResult
from backend.vlm.vod_sync import canonical_youtube_url


def _resolve_subject_node(
    conn: sqlite3.Connection,
    subject_type: str,
    subject_name: str,
    fallback_team_id: str | None = None,
) -> tuple[str, str, str]:
    """Resolve an extracted player/team name to an existing ontology node_id (or create one)."""
    cleaned = subject_name.strip()
    if subject_type == "PLAYER":
        row = conn.execute(
            "SELECT player_id, name FROM players WHERE LOWER(name) = LOWER(?) LIMIT 1",
            (cleaned,),
        ).fetchone()
        if row:
            return (f"player:{row['player_id']}", "PLAYER", row["name"])
        # Partial match fallback
        row = conn.execute(
            "SELECT player_id, name FROM players WHERE LOWER(name) LIKE LOWER(?) LIMIT 1",
            (f"%{cleaned}%",),
        ).fetchone()
        if row:
            return (f"player:{row['player_id']}", "PLAYER", row["name"])
        slug = cleaned.lower().replace(" ", "_")
        return (f"player:ext_{slug}", "PLAYER", cleaned)

    row = conn.execute(
        "SELECT team_id, name FROM teams WHERE LOWER(name) = LOWER(?) OR LOWER(other_names) LIKE LOWER(?) LIMIT 1",
        (cleaned, f"%{cleaned}%"),
    ).fetchone()
    if row:
        return (f"team:{row['team_id']}", "TEAM", row["name"])
    if fallback_team_id:
        trow = conn.execute("SELECT team_id, name FROM teams WHERE team_id = ?", (fallback_team_id,)).fetchone()
        if trow:
            return (f"team:{trow['team_id']}", "TEAM", trow["name"])
    slug = cleaned.lower().replace(" ", "_")
    return (f"team:ext_{slug}", "TEAM", cleaned)


def ingest_clip_analysis_into_ontology(
    store: OntologyStore,
    result: ClipAnalysisResult,
    *,
    series_id: str,
    game_id: str | None,
    game_number: int,
    youtube_url: str,
    fallback_team_id: str | None = None,
) -> dict[str, Any]:
    """Merge structured VLM traits & timestamped VOD clips into ontology_nodes, ontology_edges, and evidence_clips."""
    canon_url = canonical_youtube_url(youtube_url)
    created_edges: list[str] = []
    created_clips: list[str] = []

    with store.connection() as conn:
        for trait in result.traits:
            src_node_id, src_type, src_label = _resolve_subject_node(
                conn, trait.subject_type, trait.subject_name, fallback_team_id=fallback_team_id
            )
            store.upsert_node(
                conn,
                src_node_id,
                src_type,
                src_node_id.split(":", 1)[1],
                src_label,
                {"source": "VLM_INGEST"},
            )

            canon_key = canonicalize_trait_key(trait.trait_key, trait.category)
            defn = TRAIT_TAXONOMY.get(canon_key)
            trait_label = defn.label if defn else canon_key.replace("_", " ").title()
            dst_node_id = f"trait:{canon_key}"
            store.upsert_node(
                conn,
                dst_node_id,
                "TRAIT",
                canon_key,
                trait_label,
                {
                    "category": trait.category,
                    "description": defn.description if defn else trait.observation,
                    "default_counterplay": defn.default_counterplay if defn else trait.counterplay_hint,
                },
            )

            # Check if a matching GRID edge already exists for this (src, trait) to upgrade to HYBRID
            existing = conn.execute(
                """
                SELECT edge_id, sample_count, total_analyzed, confidence, source_kind, weight
                FROM ontology_edges
                WHERE src_node_id = ? AND dst_node_id = ? AND relation_type = 'HAS_TRAIT'
                LIMIT 1
                """,
                (src_node_id, dst_node_id),
            ).fetchone()

            if existing:
                edge_id = existing["edge_id"]
                new_source = "HYBRID" if existing["source_kind"] in ("GRID", "HYBRID") else "VLM"
                new_sample = int(existing["sample_count"]) + 1
                new_total = max(int(existing["total_analyzed"]), new_sample)
                new_conf = round(min(0.97, max(float(existing["confidence"]), 0.72) + 0.05), 3)
                new_weight = round(min(1.0, (float(existing["weight"]) + trait.severity_score) / 2.0 + 0.05), 3)
            else:
                edge_id = f"vlm_trait:{src_node_id}:{canon_key}"
                new_source = "VLM"
                new_sample = 1
                new_total = 1
                new_conf = round(min(0.92, 0.65 + 0.25 * trait.severity_score), 3)
                new_weight = round(trait.severity_score, 3)

            store.upsert_edge(
                conn,
                edge_id,
                src_node_id,
                "HAS_TRAIT",
                dst_node_id,
                category=trait.category,
                polarity=trait.polarity,
                weight=new_weight,
                sample_count=new_sample,
                total_analyzed=new_total,
                confidence=new_conf,
                summary=trait.observation,
                counterplay_hint=trait.counterplay_hint or (defn.default_counterplay if defn else ""),
                source_kind=new_source,
            )
            created_edges.append(edge_id)

            ev_hash = hashlib.sha1(
                f"{edge_id}|{canon_url}|{trait.exact_timestamp_s}|{trait.observation[:40]}".encode()
            ).hexdigest()[:16]
            evidence_id = f"clip:{ev_hash}"
            store.upsert_evidence(
                conn,
                evidence_id=evidence_id,
                edge_id=edge_id,
                series_id=series_id,
                game_id=game_id,
                game_number=game_number,
                vod_url=canon_url,
                timestamp_s=trait.exact_timestamp_s,
                game_clock=trait.game_clock or (result.game_clock_verified or ""),
                observation=trait.observation,
                source_type="VLM_CLIP",
                confidence=round(min(0.95, 0.7 + 0.25 * trait.severity_score), 3),
            )
            created_clips.append(evidence_id)

            # Promote high-severity weaknesses into actionable team counter_strategies
            if trait.polarity == "WEAKNESS" and trait.severity_score >= 0.65 and trait.counterplay_hint:
                target_tid = None
                if src_type == "TEAM":
                    target_tid = src_node_id.split(":", 1)[1]
                else:
                    prow = conn.execute(
                        "SELECT latest_team_id FROM players WHERE player_id = ?",
                        (src_node_id.split(":", 1)[1],),
                    ).fetchone()
                    if prow:
                        target_tid = prow["latest_team_id"]
                if target_tid:
                    strat_id = f"vlm:{target_tid}:{canon_key}"
                    conn.execute(
                        """
                        INSERT INTO counter_strategies (
                            strategy_id, target_team_id, title, trigger_condition,
                            action_text, expected_impact, priority_score, evidence_edge_ids_json
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT(strategy_id) DO UPDATE SET
                            action_text = excluded.action_text,
                            priority_score = MAX(counter_strategies.priority_score, excluded.priority_score)
                        """,
                        (
                            strat_id,
                            target_tid,
                            f"Exploit {src_label}: {trait_label}",
                            f"Observed on VOD ({trait.game_clock or 'clip'}): {trait.observation}",
                            trait.counterplay_hint,
                            "VOD-verified tactical counterplay",
                            round(min(0.96, 0.72 + 0.2 * trait.severity_score), 3),
                            json.dumps([edge_id]),
                        ),
                    )

    return {
        "edges_updated": len(created_edges),
        "evidence_clips_added": len(created_clips),
        "edge_ids": created_edges,
        "evidence_ids": created_clips,
    }
