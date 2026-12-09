# RiftGraph — Methodology & Architecture

## Problem Statement

Pro League of Legends coaching staffs face two tightly coupled bottlenecks before every Best-of-5 Fearless series:

1. **Spreadsheet Chaos in Bo5 Fearless Draft:** Tracking opponent champion pools, Blue/Red B1 openers, flex picks, lane head-to-head matchups, 2v2 synergies, and cumulative Hard Fearless lockouts across Games 1–5 requires juggling fragmented spreadsheets and static prep docs.
2. **The Telemetry-to-VOD Gap:** Official GRID telemetry excels at exact pick/ban order, objective timings, and early jungle coordinates, but coaches still spend hours scrubbing VODs to verify *qualitative playstyle habits*—wave-crash timing before roams, early Void Grubs overcommits, carry tethering greed, or off-comfort hesitation in Game 4 of a Bo5.

## Hybrid Two-Signal Architecture

RiftGraph solves both bottlenecks without wasting VLM tokens on facts GRID already computes deterministically:

1. **Parallel Streaming GRID Telemetry Layer (`backend/ingest/`):**
   - Streams all **745 official LoL `.jsonl.zst` series** (**728 valid series, 1,697 valid games, 16,973 player-game rows, 34,088 draft actions**) across 2025–2026 LCS, LTA, LEC, and LCK using `ProcessPoolExecutor` Zstandard streaming with zero full-file disk decompression.
   - Handles every GRID feed caveat: filters `session_valid == True`, separates multi-session feeds (e.g., LoL `2885343`), reverses `!` rollback events (`series-!started-game`), resolves teams by stable `team_id` (`Cloud9 Kia = 47351`, `FlyQuest = 340`, `Team Liquid Alienware = 47363`), deduplicates elemental vs. generic dragon events, and clamps pause-inflated durations (`<= 5400s`).
   - Deterministically flags **9,898 high-leverage match windows** (`level_1_setup`, `first_blood_tempo`, `first_grubs_setup`, `first_drake_setup`, `baron_setup`, `decisive_teamfight`).

2. **Multi-Provider VLM Film-to-Ontology Pipeline (`backend/vlm/`):**
   - Supports both **Anthropic Claude Vision** (`claude-sonnet-5-5` via H.264 `yt-dlp` + per-timestamp `ffmpeg` keyframe extraction) and **Google Gemini** (`gemini-2.5-flash` native YouTube URL `VideoMetadata` clipping).
   - Auto-calibrates exact HUD `00:00` clock offsets on public 2026 LCS Playoff YouTube VODs (`config/vod_manifest.json`) so GRID game-clock timestamps align cleanly with YouTube playback seconds.
   - Grounds the VLM with compact match roster/champion context and enforces strict Pydantic structured outputs (`ClipAnalysisResult`), anchoring **50 real timestamped YouTube proof clips** directly to team and player ontology edges.

3. **Typed Playstyle & Draft Ontology (`backend/ontology/`):**
   - Unifies quantitative GRID edges and qualitative VLM observations in a local SQLite knowledge graph (**518 nodes, 3,621 edges, 24 counter-strategies**): `Team → Player → Champion / PlaystyleTrait / DraftArchetype → CounterStrategy ← EvidenceClips`.
   - Matching GRID and VLM signals upgrade automatically to `HYBRID` edges with boosted confidence and sample-size transparency (`n=X/Y games`).
   - Powers multi-hop **Fearless Archetype Collapse** alerts and **Cloud9 Kia Self-Scouting Leak Audits** (filtering strictly to `WEAKNESS` and behavioral `TENDENCY` edges so strengths are never misflagged).

4. **Empirical Bo5 Fearless Draft Engine (`backend/draft/`):**
   - Enforces full 20-turn pro pick/ban order and Hard/Soft Fearless cumulative lockouts across Games 1–5.
   - Computes **empirical pro lane-counter tables** (`(role, champion, opponent)` Bayesian-smoothed deltas across 1,697 games, 1,016 matchups with `n >= 4`) and **empirical 2v2 duo-synergy lift tables** (Mid+JG, Bot+Sup, Top+JG, Mid+Sup, 797 pairs with `n >= 4`).
   - Outputs an interpretable, additive log-odds **Live Win-Rate Waterfall** (`Blue-Side Pro Prior`, `Team Form (Game #)`, `Roster Champion Comfort`, `Empirical Lane Counters`, `Empirical 2v2 Synergies`, `Comp Archetype Coherence`, `Ontology Playstyle Exploit`) so coaches always see *why* every pick or ban moves the win probability.
   - Mirrors the exact empirical model in TypeScript (`frontend/src/lib/clientDraftEngine.ts`) for instant static hosted judge demos via `frontend/public/demo-snapshot.json`.

## IP, License & Privacy Compliance

- **Zero Riot IP:** Frontend contains zero Riot Data Dragon URLs, champion portraits, splash art, or Riot trademarks—every champion, role, and quadrant visual is an original geometric SVG component (`TacticalPrimitives.tsx`).
- **Strict GRID Data Isolation:** Raw `.zst` feeds and derived `.sqlite` databases live strictly outside git (`STL_DATA_DIR`, enforced by `.gitignore` and `./scripts/check_license_clean.sh`). The hosted `demo-snapshot.json` contains **aggregate statistical outputs, ontology graphs, and public YouTube proof links only**.
- **Privacy:** Raw GRID event feeds are never uploaded to external LLM APIs; VLMs receive only public YouTube VOD frames/URLs and compact roster context.
