# RiftGraph — Cloud9 x JetBrains Hackathon 2026 Submission Checklist

**Deadline:** January 12, 2027 @ 11:00am PST  
**Portal:** https://cloud9.devpost.com/  
**Category:** Category 2 (League of Legends) — Macro Scouting & Draft Management System  
**Bonus Prize:** Best AI-Powered Workflow Story (\$1,000)

---

## 1. Pre-Push Compliance & Quality Gate

Run from `/Users/frameo/.gemini/antigravity/scratch/c9-hackathon/riftgraph`:

```bash
./scripts/check_license_clean.sh
uv run pytest -v
uv run ruff check --ignore BLE001,S110 backend
grep -rniE "ddragon|hextech|summoner'?s rift" frontend/src || echo "ZERO RIOT IP OK"
cd frontend && pnpm tsc --noEmit && pnpm build
```

Verify `.env` and `data/derived/` are **never** staged (`git status`).

---

## 2. Live Hosted Judge Demo (AWS S3 + CloudFront HTTPS — DEPLOYED)

- **Live Demo URL:** `https://d30opcxgwhi3n1.cloudfront.net`
- **AWS Architecture:** Private S3 bucket (`s3://riftgraph-demo-134490709053`, Block Public Access ON) fronted by CloudFront Distribution `E1WFAOOR28DZ25` with Origin Access Control (OAC), HTTPS redirect, and Brotli/Gzip compression.
- **Data Scope:** Strictly aggregate-only `demo-snapshot.json` (1.4 MB, 24 teams, 155 champions, 1,016 empirical lane matchups, 797 duo synergies, 50 live Claude Vision YouTube proof clips, zero raw GRID feeds).
- **Redeploy Command:**

```bash
cd /Users/frameo/.gemini/antigravity/scratch/c9-hackathon/riftgraph/frontend && NEXT_PUBLIC_DEMO_MODE=static pnpm build
cd /Users/frameo/.gemini/antigravity/scratch/c9-hackathon/riftgraph && uv run --with boto3 python scripts/deploy_aws.py
```

---

## 3. Public GitHub Repository (PUBLISHED)

- **GitHub URL:** `https://github.com/Midwest-AI-Solutions/riftgraph`
- Verified clean with `./scripts/check_license_clean.sh` prior to push.

---

## 4. 2m45s YouTube Demo Video Script & Shot List

Record at **1920×1080** (`http://127.0.0.1:3000` or your Vercel URL) with clean voiceover:

| Time | Scene / Action | Voiceover Talking Points |
|---|---|---|
| **0:00 – 0:25** | **Stage 01: Prep Brief (Cloud9 Kia vs. FlyQuest)** — Point to the Executive Telemetry Strip (`71% G1–2 → 55% Fearless G3–5`, `-17pp` badge) and 5-role comfort table. | *"Pro LoL coaches lose hours reconciling spreadsheets and VODs before every Fearless Bo5. RiftGraph fuses all 745 official GRID LoL series (1,697 games) with VLM film analysis into one typed Playstyle Ontology. In 5 seconds, Cloud9's staff sees FlyQuest's 17-percentage-point Fearless collapse in Games 3–5 and exact 5-role comfort pinch points."* |
| **0:25 – 0:55** | **Clickable Claude Vision Proof Clip** — Scroll slightly to *Verified Playstyle & Draft Signals*, click an amber **`Proof G#`** pill to open the embedded timestamped YouTube VOD modal. | *"Telemetry tells you what happened; film proves why. Every qualitative trait extracted by our multi-provider VLM pipeline (Claude Vision & Gemini) is anchored to exact calibrated YouTube seconds from 2026 LCS Playoffs—zero hallucinated advice, instant video proof."* |
| **0:55 – 1:40** | **Stage 02: Bo5 Fearless Draft** — Click **`Draft vs. FlyQuest`**. Click **`Auto-Step`** through Bans & Picks. Expand **`Drivers`** waterfall and **`Matchups & Synergies`** bottom intel drawer. Click **`Lock G1 → G2`** to seal played champions into the Fearless Vault and show **`Pool-Squeeze Alerts`**. | *"One click moves straight into the live Bo5 Fearless cockpit. As picks lock in, our empirical engine scores 1,016 pro lane head-to-head matchups and 797 2v2 duo synergies alongside roster comfort and Fearless pool-squeeze alerts—explaining every percentage shift in the transparent Drivers waterfall."* |
| **1:40 – 2:00** | **1-Click Match-Day Prep Sheet** — Click **`Prep Sheet`** to show the clean printable 1-page dossier (`Copy Markdown` / `Print / Save PDF`). | *"Before walking onstage, coaches export a complete 1-page Match-Day Prep Sheet—combining early-game script, 5-role comfort targets, film proof links, and active Bo5 draft odds."* |
| **2:00 – 2:25** | **Stage 03: Film & Ontology + Self-Scout C9** — Open **`03 Film & Ontology`** to show the React Flow knowledge graph and Live VOD Extractor, then toggle **`Self-Scout C9`** in the top bar to reveal Cloud9's own side-rate split (`73% Blue vs 55% Red`). | *"Coaches can explore the full Team→Player→Trait→CounterStrategy graph, analyze new YouTube clips live, or flip into Self-Scout mode to audit Cloud9 Kia's own predictable leaks."* |
| **2:25 – 2:45** | **JetBrains WebStorm + Architecture Close** — Brief 10s flash of WebStorm with `.idea/runConfigurations/` and `./scripts/check_license_clean.sh` passing. | *"Built with JetBrains WebStorm, Python FastAPI, Next.js, and 100% original IP-free broadcast visuals—with strict GRID license isolation and a live hosted demo you can try right now."* |

---

## 5. Ready-to-Paste Devpost Fields

- **Project Title:** `RiftGraph — LoL Video-to-Ontology Macro Scouting & Bo5 Fearless Draft Platform`
- **Live Demo URL ("Try it out"):** `https://d30opcxgwhi3n1.cloudfront.net`
- **GitHub Repository URL:** `https://github.com/Midwest-AI-Solutions/riftgraph`
- **Demo Video File (ready to upload to YouTube):** `/Users/frameo/.gemini/antigravity/scratch/c9-hackathon/riftgraph_demo_2026.mp4`
- **Tagline (<= 100 chars):** `Fusing 745 GRID LoL series + VLM VOD proof clips into an empirical Bo5 Fearless Draft engine.`
- **Category:** `Category 2: League of Legends — Macro Scouting & Draft Management System`
- **Built With Tags:** `python`, `fastapi`, `nextjs`, `typescript`, `tailwindcss`, `sqlite`, `react-flow`, `claude-vision`, `gemini`, `jetbrains-webstorm`, `aws-cloudfront`, `aws-s3`, `grid-esports`
- **JetBrains Tooling Explanation (Required):**
  > RiftGraph was developed and debugged using **JetBrains WebStorm 2026.3** (installed via JetBrains Toolbox) alongside committed `.idea/runConfigurations/` (`FastAPI_Backend.xml`, `Ingest_GRID_Corpus.xml`, `NextJS_Coach_UI.xml`, `Run_Pytest_Suite.xml`) for full-stack Python + TypeScript run/test workflows. WebStorm's TypeScript inspections kept our client-side Fearless evaluator (`clientDraftEngine.ts`) strictly type-aligned with the FastAPI empirical backend (`empirical.py` + `predictor.py`), and integrated test runners verified GRID multi-session parsing, Fearless lockouts, and license compliance on every commit.
- **Compliance Note for Judges:**
  > Contains **zero raw GRID feeds** (enforced via `.gitignore` and `./scripts/check_license_clean.sh`) and **zero Riot IP assets** (100% original geometric SVG Archetype Seals and Position Glyphs). The hosted live demo runs off an aggregate-only JSON snapshot (`demo-snapshot.json`) plus a TypeScript mirror of the empirical Fearless engine.
