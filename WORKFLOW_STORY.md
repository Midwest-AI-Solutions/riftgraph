# Best AI-Powered Workflow Story — Building RiftGraph with JetBrains

> *Companion narrative for the Cloud9 x JetBrains Hackathon \$1,000 Best AI-Powered Workflow Story bonus prize.*

## Challenge

Shipping a full-stack esports coaching platform across **745 compressed GRID `.jsonl.zst` feeds**, a **multi-provider VLM video-to-ontology pipeline (Claude Vision + Gemini)**, an **empirical Bo5 Fearless Draft simulator**, and an **IP-free coach-first broadcast UI** required rapid cross-language iteration (Python 3.14 + TypeScript/Next.js 15) while maintaining strict compliance with both GRID's data license and Riot IP guidelines.

## JetBrains Tooling Workflow

1. **JetBrains WebStorm 2026.3 & Toolbox (TypeScript UX Refactor & Static Demo Engine):**
   - Installed via **JetBrains Toolbox** and configured with committed `.idea/runConfigurations/` (`NextJS_Coach_UI.xml`, `FastAPI_Backend.xml`, `Ingest_GRID_Corpus.xml`, `Run_Pytest_Suite.xml`).
   - Used WebStorm's TypeScript type-checking and refactoring inspections while redesigning the UI from scratch from a cluttered 5-tab layout into a **3-stage coach-first workflow** (`01 Prep Brief` → `02 Fearless Draft` → `03 Film & Ontology`), replacing all third-party images with original geometric SVG `ChampionSeal` and `PositionGlyph` primitives.
   - Kept the client-side TypeScript Fearless evaluator (`frontend/src/lib/clientDraftEngine.ts`) strictly type-aligned with the FastAPI empirical backend (`backend/draft/empirical.py` + `predictor.py`), enabling seamless live-API + static-demo fallback.

2. **Structured Multi-Stage Engineering & Verification Loop:**
   - **Data Ingestion Hardening:** Caught and fixed real-world GRID feed anomalies directly via `pytest` and run configurations — multi-session series `2885343`, `!` rollback events, duplicate elemental/generic dragon kills, and pause-inflated game durations (`515m` outliers clamped to realistic `37.1m` C9 / `36.3m` FLY averages).
   - **Live VLM Reliability Engineering:** Iterated on the H.264 `yt-dlp` + per-frame `ffmpeg` seek pipeline and schema-enforced `claude-sonnet-5-5` JSON extraction (`max_tokens=8192` to prevent adaptive-thinking truncation), achieving **14/14 live VOD clip runs (50 verified clickable proof clips)** across real 2026 LCS Playoff matches.
   - **Automated Compliance Gates:** Every refactor ran through `./scripts/check_license_clean.sh`, zero-Riot-IP grep checks, `uv run pytest`, `pnpm tsc --noEmit && pnpm build`, and live headless browser visual QA.

## Key Outcomes

- Compressed weeks of GRID schema engineering, empirical matchup modeling, VLM video calibration, and frontend design into a verified, test-backed coaching platform.
- Delivered both a full local FastAPI + VLM studio **and** a live license-safe AWS S3 + CloudFront HTTPS hosted demo ([https://d30opcxgwhi3n1.cloudfront.net](https://d30opcxgwhi3n1.cloudfront.net)) so judges can evaluate every scouting dossier, proof clip, and Bo5 Fearless simulation instantly.
