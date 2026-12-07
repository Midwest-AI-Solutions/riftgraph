# RiftGraph

**LoL Video-to-Ontology Macro Scouting & Fearless Draft Platform**  
*Built for Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 — Category 2 (League of Legends)*

## Overview

RiftGraph eliminates pro League of Legends pre-match spreadsheet chaos by fusing two complementary signals into a single typed **Playstyle & Draft Ontology**:

1. **Official GRID Telemetry (745 Pro LoL Series / 1,741 Games):** Streams compressed `.jsonl.zst` event feeds from 2025–2026 LCS, LTA, LEC, and LCK (including 53 `Cloud9 Kia` series) to compute Fearless Draft histories, Blue/Red side habits, early jungle quadrant pathing, Void Grubs/Dragon/Baron setups, and automatically detects **high-leverage match windows**.
2. **Targeted Gemini VLM Video-to-Ontology Pipeline:** Passes public LoL Esports YouTube VOD URLs with GRID-synced `start_offset`/`end_offset` windows (`1.5 fps`, strict Pydantic structured outputs) to Gemini to capture qualitative playstyle habits telemetry misses—with **every trait linked to clickable YouTube timestamp evidence and sample counts**.
3. **Interactive Bo5 Fearless Draft Room & Scouting Workspace:** Real-time pick/ban simulator with cumulative Game 1–5 lockouts, **Pool-Squeeze / Archetype Collapse alerts**, interpretable live win-rate waterfall, opponent auto-drafter, Cloud9 self-scouting, and a live VOD-to-Ontology Studio.

## License & Data Setup (Important)

Per the official GRID starter data license, **raw and derived GRID data files are never committed to this repository**. Clone the official data repository as a sibling directory:

```bash
cd ..
git clone --filter=blob:none --sparse https://github.com/cloud9esports/stl-hackathon-2026-grid-starter.git
cd stl-hackathon-2026-grid-starter
git sparse-checkout set lol meta
```

## Quick Start

```bash
# 1. Backend environment (Python 3.12+ / 3.14+ recommended)
cp .env.example .env
uv sync --extra dev

# 2. Ingest GRID LoL corpus & compile ontology (reads STL_DATA_DIR)
uv run python -m backend.ingest.cli --rebuild

# 3. Start FastAPI backend
uv run uvicorn backend.api.main:app --reload --port 8000

# 4. Start Next.js Coach UI
cd frontend && pnpm install && pnpm dev
```

## License Safety Check

Before every commit or push:

```bash
./scripts/check_license_clean.sh
```

## JetBrains Tooling

Pre-configured `.idea/runConfigurations/` are included for **PyCharm**, **WebStorm**, and **JetBrains Air / Junie**. See `WORKFLOW_STORY.md` and `METHODOLOGY.md` for full architecture and AI-powered workflow details.
