NightShift Crew — Autonomous Tech Debt & Docs Drift Agent Team

An autonomous two-agent developer crew built with Future AGI Omega (@future-agi/omega-core, @future-agi/omega-sdk, @future-agi/omega-memory) and Sonar Tirion (tirion --prompt) that scans codebases overnight, fixes code smells and documentation drift on a dedicated nightshift-fixes branch, verifies builds/checks, and generates a morning summary report.

Why This Matters (Real-World Problem)

Engineering teams lose hours every week cleaning up accumulated code smells (console.log statements, unresolved TODOs, minor quality issues) and outdated documentation. NightShift Crew handles this repetitive maintenance safely while developers sleep—never touching main directly, checkpointing every step to disk for crash recovery, and verifying every fix before committing.

Architecture & How Omega + Tirion Work Together

1. Agent 1 — Scanner & Triage (src/agent1.js):
	• Scans the target repository (TARGET_REPO) for code smells, unresolved TODO items, and documentation drift while ignoring build artifacts (dist/, build/, node_modules/).
	• Persists scan state and per-item status (pending, in_progress, fixed, failed) via @future-agi/omega-memory and disk checkpoints (runs/checkpoints/).
2. Agent 2 — Fixer & Verifier (src/agent2.js + src/sdk-wrapper.js):
	• Checks out a dedicated nightshift-fixes branch in the target repository.
	• Invokes Sonar Tirion headlessly (tirion --prompt) to apply each fix cleanly.
	• Runs verification checks (npm run build / lint), commits each verified fix with a descriptive message, logs timestamped progress to runs/night-shift.log, and writes runs/morning-summary.md.
3. Crash Recovery ("Pull-the-Plug" Resilience):
	• On startup, if runs/checkpoints/agent1_latest_scan.json contains unfinished items, Agent 2 logs [RECOVERY] Resuming unfinished checkpoint from disk without repeating completed work and resumes from the exact unfinished item without repeating completed work.

Verified 6.5-Hour Unattended Run & Results

• Run Log: runs/night-shift.log (continuous unattended shift from 2026-12-19T18:41Z / 00:11 AM IST to 2026-12-20T01:17Z / 06:47 AM IST — 6 hours 36 minutes).
• Morning Digest: runs/morning-summary.md
• Code Quality: Passing SonarQube Cloud Quality Gate (A Security, A Reliability, A Maintainability, 0 issues).

Setup & Usage


Prerequisites

• Node.js v22.18+
• Sonar Tirion CLI installed and configured
• Google Gemini API key (or supported LLM provider)

Installation

bash
git clone https://github.com/CodeByChetana/NightShift_Crew.git
cd NightShift_Crew
npm install
cp .env.example .env
Use code with caution.

Configuration (.env)

env
TARGET_REPO=/path/to/your/local/target-repo
SONARQUBE_HOST_URL=https://sonarcloud.io
SONARQUBE_TOKEN=your_sonarqube_token
TIRION_PATH=/home/user/.tirion/bin/tirion
TIRION_BUILD_BASE_MODEL=gemini-3.5-flash-lite
GEMINI_API_KEY=your_gemini_api_key
CYCLE_INTERVAL_MS=600000
Use code with caution.

Run the Night Shift

bash
npm start
Use code with caution.
To test crash recovery, press Ctrl + C mid-cycle and run npm start again—the crew will automatically resume from its saved checkpoint.
