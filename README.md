# RiftGraph

**LoL Video-to-Ontology Macro Scouting & Bo5 Fearless Draft Platform**  
*Built for Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 — Category 2 (League of Legends)*

## Overview

RiftGraph replaces fragmented pro League of Legends pre-match spreadsheets with a **3-Stage Coach-First Broadcast Telemetry Platform** powered by a typed **Playstyle & Draft Ontology**:

1. **Official GRID Telemetry (745 Pro LoL Series / 1,697 Valid Games):** Streams compressed `.jsonl.zst` event feeds from 2025–2026 LCS, LTA, LEC, and LCK (45 teams, 282 players, 155 champions, 34,088 draft actions, 9,898 high-leverage windows) to compute Blue/Red splits, Fearless Game 1–2 vs. 3–5 win-rate drop-offs, early jungle quadrant pathing, Void Grubs/Dragon/Baron setups, **1,016 empirical lane head-to-head matchups**, and **797 empirical 2v2 duo synergies**.
2. **Multi-Provider VLM Film-to-Ontology Pipeline (Claude Vision & Gemini):** Automatically calibrates HUD clock `00:00` offsets on real 2026 LCS Playoff YouTube VODs, extracts high-leverage match windows (`first_grubs_setup`, `first_drake_setup`, `baron_setup`, `decisive_teamfight`), and compiles qualitative habits into structured ontology traits — with **50 real clickable YouTube timestamp proof clips** live across Cloud9 Kia, FlyQuest, and Team Liquid Alienware.
3. **Coach-First 3-Stage IP-Free UX:**
   - **01 Prep Brief:** 5-second executive telemetry strip, 5-role comfort depth table with slide-over player drawers, original geometric early-game quadrant map, clickable VLM proof clips, Cloud9 Self-Scout Leak Audit, and **1-click Match-Day Prep Sheet export** (Print/Save PDF + Copy Markdown).
   - **02 Fearless Draft:** Single-screen Bo5 Hard/Soft Fearless simulator with cumulative vault lockouts, **empirical lane-counter & 2v2 synergy scoring**, interpretable live win-rate waterfall, Pool-Squeeze alerts, and opponent auto-stepper.
   - **03 Film & Ontology:** Interactive React Flow knowledge graph + live YouTube VOD-to-Ontology extraction studio.
   - **100% Original Visual Assets:** Zero Riot Data Dragon images, splash art, or trademarks — built with original geometric Archetype Seals and Position Glyphs.

## License & Data Setup (Important)

Per the official GRID starter data license, **raw and derived GRID data files are never committed to this repository**.

- **Option A — Instant Live AWS Hosted Demo (No GRID download required):** Live at **[https://d30opcxgwhi3n1.cloudfront.net](https://d30opcxgwhi3n1.cloudfront.net)** (hosted on AWS S3 + CloudFront HTTPS via `scripts/deploy_aws.py`). Backed by `frontend/public/demo-snapshot.json` containing **strictly aggregate statistical summaries, compiled ontology graphs, empirical matchup tables, and public YouTube proof links** (zero raw GRID feeds) plus the full client-side TypeScript Bo5 Fearless Draft engine.
- **Option B — Full Local Pipeline (FastAPI + Live GRID Ingestion + Live VLM VOD Studio):** Clone the official GRID starter data repository as a sibling directory:

```bash
cd ..
git clone --filter=blob:none --sparse https://github.com/cloud9esports/stl-hackathon-2026-grid-starter.git
cd stl-hackathon-2026-grid-starter
git sparse-checkout set lol meta
```

## Quick Start (Full Local Stack)

```bash
# 1. Backend environment (Python 3.12+ / 3.14+)
cp .env.example .env
# Optional: set ANTHROPIC_API_KEY or GEMINI_API_KEY in .env for live VOD analysis
uv sync --extra dev

# 2. Ingest all 745 GRID LoL series & compile base ontology (reads STL_DATA_DIR)
uv run python -m backend.ingest.cli --rebuild

# 3. (Optional) Export fresh aggregate-only static demo snapshot
uv run python -m backend.export_snapshot

# 4. Start FastAPI backend
uv run uvicorn backend.api.main:app --reload --port 8000

# 5. Start Next.js Coach UI
cd frontend && pnpm install && pnpm dev

# 6. (Optional) Build static export & deploy to AWS S3 + CloudFront HTTPS
cd frontend && NEXT_PUBLIC_DEMO_MODE=static pnpm build
cd .. && uv run --with boto3 python scripts/deploy_aws.py
```

## Verification & License Safety Gate

Run before every commit or push:

```bash
./scripts/check_license_clean.sh
uv run pytest -v
cd frontend && pnpm tsc --noEmit && pnpm build
```

## JetBrains Tooling

Pre-configured `.idea/runConfigurations/` (`FastAPI_Backend.xml`, `Ingest_GRID_Corpus.xml`, `NextJS_Coach_UI.xml`, `Run_Pytest_Suite.xml`) are included for **WebStorm**, **PyCharm**, and **JetBrains Toolbox / Air / Junie**. See `METHODOLOGY.md`, `WORKFLOW_STORY.md`, and `SUBMISSION_CHECKLIST.md` for full technical documentation and submission steps.
