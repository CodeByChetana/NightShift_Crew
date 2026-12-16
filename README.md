# Tech Debt & Docs Drift Night Shift System

A robust Node.js multi-agent automation system built using the `@future-agi/omega` framework (`@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory`) to autonomously manage tech debt, SonarQube issues, code smells, and documentation drift during off-hours.

---

## Architecture & Cooperating Agents

1. **Agent 1 (Scanner & Checkpointer)**:
   - Scans the target local repository for SonarQube issues, code smells (e.g., `console.log` in production, TODOs, secret suspects), and documentation drift.
   - Saves crash-safe step checkpoints to disk (`runs/checkpoints/agent1_latest_scan.json`) following **Omega Cookbook Recipe 39**.
   - Persists scan memories via `@future-agi/omega-memory`.

2. **Agent 2 (Fixer & Runner)**:
   - Scheduled via **Omega Cookbook Recipe 41** with a **2-minute cycle pause** between runs to ensure rate-limit safety for Gemini free-tier / API limits over 6+ hours.
   - Calls `tirion --prompt` headlessly (**Omega Cookbook Recipe 52**) to analyze and implement fixes for each discovered tech debt or drift item.
   - Verifies all linter and test checks pass before committing.
   - Writes timestamped execution logs to `runs/night-shift.log`.
   - Generates a clear morning summary report at `runs/morning-summary.md`.

---

## Prerequisites & Installation

- Node.js 18+
- Never install `@omega` packages; always use `@future-agi/omega-core`, `@future-agi/omega-sdk`, and `@future-agi/omega-memory`.

```bash
npm install
```

---

## Configuration

Copy `.env.example` to `.env` and configure your target repository and API keys:

```bash
cp .env.example .env
```

---

## Running the Agents

- **Run a single night shift cycle**:
  ```bash
  npm start -- --once
  ```
- **Run continuously with scheduling**:
  ```bash
  npm start
  ```
- **Run Agent 1 scanner standalone**:
  ```bash
  npm run agent1
  ```
- **Run Agent 2 fixer standalone**:
  ```bash
  npm run agent2
  ```

---

## Logs & Reports

- **Night Shift Log**: `runs/night-shift.log`
- **Morning Summary Report**: `runs/morning-summary.md`
- **Crash-Safe Checkpoints**: `runs/checkpoints/`
