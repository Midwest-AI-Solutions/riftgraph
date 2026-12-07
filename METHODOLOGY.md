# RiftGraph — Methodology & Architecture

## Problem Statement

Pro League of Legends coaching staffs face two tightly coupled bottlenecks before every series:

1. **Spreadsheet Chaos in Fearless Draft:** Tracking opponent champion pools, Blue/Red side B1 openers, flex picks, and cumulative Hard Fearless lockouts across Games 1–5 requires juggling fragmented spreadsheets and static draft docs.
2. **The Telemetry-to-VOD Gap:** Official GRID telemetry excels at exact pick/ban order, objective timings, and early jungle coordinates, but coaches still spend hours scrubbing VODs to observe *qualitative playstyle habits*—wave-crash timing before roams, early Void Grubs overcommits, carry tethering greed, or off-comfort hesitation in Game 4 of a Bo5.

## Hybrid Two-Signal Architecture

RiftGraph solves both bottlenecks without wasting VLM tokens on stats GRID already knows deterministically:

1. **Streaming GRID Telemetry Layer (`backend/ingest/`):**
   - Streams all 745 official LoL `.jsonl.zst` series (1,741 games across 2025–2026 LCS, LTA, LEC, and LCK) directly with zero full-file disk decompression.
   - Handles every GRID feed caveat: filters `session_valid == True`, separates multi-session feeds (e.g., LoL `2885343`), reverses `!` rollback events (`series-!started-game`), resolves teams by stable `team_id`, and merges partial states into `includesFullState` snapshots.
   - Deterministically flags **5–6 high-leverage 45-second match windows per game** (`level_1_setup`, `first_blood_tempo`, `first_grubs_setup`, `first_drake_setup`, `baron_setup`, `decisive_teamfight`).

2. **Targeted Gemini VLM Clip Extraction (`backend/vlm/`):**
   - Passes public LoL Esports YouTube VOD URLs + GRID-synced `start_offset`/`end_offset` windows (`1.5 fps`) to Gemini (`gemini-2.5-flash`) with strict Pydantic `response_schema` enforcement.
   - Grounds Gemini with compact match roster/champion context so player and champion identities are never hallucinated.
   - Anchors every extracted trait to an exact clickable YouTube second (`?start={exact_timestamp_s}`), game clock, and confidence score.

3. **Typed Playstyle & Draft Ontology (`backend/ontology/`):**
   - Unifies quantitative GRID edges and qualitative VLM observations in a local SQLite knowledge graph (`Team → Player → Champion / PlaystyleTrait / DraftArchetype → CounterStrategy ← EvidenceClips`).
   - Matching GRID and VLM signals upgrade automatically to `HYBRID` edges with boosted confidence and sample-size transparency (`n=X/Y games`).
   - Supports multi-hop graph queries including **Fearless Archetype Collapse** detection (flagging when a player's remaining proven comfort pool in a key archetype drops to `<= 1` champion).

4. **Interpretable Bo5 Fearless Draft Engine (`backend/draft/`):**
   - Enforces full 20-turn pro pick/ban order and Hard/Soft Fearless cumulative lockouts across Games 1–5.
   - Computes a transparent, additive log-odds **Live Win-Rate Waterfall** (Blue-side prior, Fearless Game # form, roster comfort mastery, comp archetype coherence, and Ontology playstyle exploit bonus)—so coaches always see *why* each pick or ban shifts the odds.

## License & Privacy Compliance

- Raw GRID feeds and derived SQLite caches live strictly outside git (`STL_DATA_DIR`, enforced by `.gitignore` and `./scripts/check_license_clean.sh`).
- Raw GRID event streams are never sent to external LLM APIs; Gemini only receives public YouTube VOD URLs and minimal roster context.
