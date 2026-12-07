# Best AI-Powered Workflow Story — Building RiftGraph with JetBrains

> *Draft template for the Cloud9 x JetBrains Hackathon \$1,000 Bonus Prize. Fill in screenshots / short-video timestamps from your PyCharm, WebStorm, and JetBrains Air / Junie sessions before final submission.*

## Challenge

Building a full-stack esports coaching platform across **745 compressed GRID JSONL.zst feeds**, a **targeted Gemini VLM video-to-ontology workflow**, and a **real-time Bo5 Fearless Draft simulator** in a tight hackathon sprint required rapid iteration across Python data engineering, TypeScript UI, and graph/ML verification—while strictly isolating licensed GRID data from git.

## JetBrains Tooling Stack

1. **PyCharm (Python Backend & Data Engineering):**
   - Pre-configured `.idea/runConfigurations/` (`FastAPI_Backend.xml`, `Ingest_GRID_Corpus.xml`, `Run_Pytest_Suite.xml`) enabled one-click debugging of the Zstandard streaming parser on tricky real-world feeds (such as multi-session series `2885343` and `!` rollback events).
   - Integrated `pytest` runner verified Fearless Game 1–5 lockouts, Pool-Squeeze graph queries, and Pydantic VLM schema validation after every refactor.

2. **WebStorm (Next.js Coach Dashboard & React Flow Ontology):**
   - Pre-configured `NextJS_Coach_UI.xml` accelerated TypeScript contract alignment between FastAPI JSON payloads (`frontend/src/lib/api.ts`) and all five tactical UI views (`ScoutingDossier`, `OntologyGraph`, `FearlessDraftRoom`, `VodStudio`, `SelfScoutingView`).

3. **JetBrains Air & AI Coding Agent Junie:**
   - Used JetBrains Air's multi-agent review workflow alongside IDE diffs to scaffold the 120+ champion archetype/flex matrix, iterate on Gemini's `VideoMetadata` clip-offset extraction prompts, and generate edge-case unit tests for multi-session GRID feeds.
   - Side-by-side diff review in the IDE ensured zero licensed GRID files ever touched git (`./scripts/check_license_clean.sh`).

## Key Outcomes

- Compressed weeks of manual GRID schema plumbing + UI scaffolding into a verifiable, test-backed end-to-end platform.
- Delivered a working hybrid **GRID + Gemini VLM Ontology** pipeline with full sample-size provenance and clickable YouTube proof clips.
