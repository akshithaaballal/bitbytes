# BitBytes Production Runbook

This runbook documents operational procedures for diagnosing, recovering, and maintaining the BitBytes automated daily publishing pipeline and Cosmitude Bridge integration.

---

## 1. Daily Workflow Architecture

The publishing pipeline is driven by GitHub Actions:
- **Scheduled Research & Publishing Workflow (`.github/workflows/daily_btech_post.yml`)**:
  - Checks for new lessons at `03:00 UTC` and `15:00 UTC` (~8:30 AM & 8:30 PM IST); skips publishing if no fresh lesson passes grounding review.
  - Gathers live candidate stories across 3 tiers (Firecrawl/HN, RSS feeds, arXiv).
  - Grounds candidate lessons through LLM curation (Gemini / OpenAI fallback).
  - Enforces the strict grounding gate (quote verification, `ast.parse` syntax checks, token Jaccard title dedup, relevance >= 0.70).
  - Publishes to Telegram channel (`@csbites`), commits the markdown note to `automation/archive/`, regenerates `frontend/public/feed.json` and `frontend/public/rss.xml`, updates `status.json`, and transmits structured telemetry to the Cosmitude Bridge.
- **Heartbeat Monitor (`.github/workflows/heartbeat.yml`)**:
  - Scheduled daily at `04:00 UTC`.
  - Asserts that the latest **fresh** publication in `automation/history.json` (excluding skipped runs and backup fallbacks) is less than 36 hours old.
  - Automatically files an issue labeled `bug`, `automated-alert` (without opening duplicate alerts) if fresh publishing stalls.

---

## 2. Diagnosing Workflow Failures

### Scenario A: Job Exits with Code 1 at Step 5 ("Run Test Suite")
1. **Admin Schema Check**: The Cosmitude Bot test suite requires `agent/BitBytesData_BitBytesData_Admin.txt` or its bundled fallback `agent/BitBytesData_Admin_fallback.json`. If missing, verify `agent/BitBytesData_Admin_fallback.json` exists in git.
2. **Environment Secrets**: Verify `COSMITUDE_USERNAME`, `COSMITUDE_PASSWORD`, `COSMITUDE_SERVER_ID`, and `COSMITUDE_FORUM_ID` secrets are set in repository settings.
3. **Local Reproduction**:
   ```bash
   $env:COSMITUDE_USERNAME='d'; $env:COSMITUDE_PASSWORD='d'; $env:COSMITUDE_SERVER_ID='d'; $env:COSMITUDE_FORUM_ID='d'; python -m pytest automation/tests -q
   ```

### Scenario B: AI Grounding Rejections
If the workflow logs show all candidate leads were rejected:
- **Quote Verification**: The LLM hallucinated quotes or exceeded the 25-word verbatim ceiling.
- **Syntax Check**: The generated Python snippet failed `ast.parse`.
- **Relevance Score**: The returned relevance score was below `0.70`.
- **Skip Behavior (No Automatic Evergreen Fallback)**: In radar mode (`USE_AI_RADAR=true`), the pipeline does **not** fall back to `automation/content_bank/` when live discovery or curation fails. Instead, it skips publication, records the skip reason in `automation/history.json` and `automation/status.json`, and increments `consecutive_non_fresh_runs` so the next scheduled run retries cleanly. Use `--evergreen` or `--post day_XX` only for manual recovery or testing.

### Scenario C: `No LLM API key configured` (`api_failure`)
1. **Symptoms**: Every T2/T3 attempt in `automation/history.json` fails with `api_failure: No LLM API key configured (GEMINI_API_KEY/OPENAI_API_KEY)`, and `automation/status.json` reports `outcome: "skipped"`.
2. **Root Cause**: Neither `GEMINI_API_KEY` nor `OPENAI_API_KEY` is populated in the runtime environment (for example, an empty or missing GitHub Actions repository secret).
3. **Resolution**: Add a valid `GEMINI_API_KEY` (or `OPENAI_API_KEY`) under GitHub **Settings → Secrets and variables → Actions** for CI, or in `automation/.env` for local runs, then re-run the workflow via **Actions → Run workflow**.

### Scenario D: Heartbeat Alert (Stall > 36h)
1. Navigate to repository **Actions** tab.
2. Check the most recent `daily_btech_post.yml` run log for git push rebase collisions or API rate limit responses.
3. Trigger a manual dispatch:
   - Go to Actions -> BitBytes Automated Research & Publishing Check -> **Run workflow**.

---

## 3. Cosmitude Bridge Telemetry Inspection

The bridge reporter (`automation/publishers/bridge_reporter.py`) records 4 lifecycle flows:
1. `DataProcessing`: Lead harvesting statistics and tier distribution.
2. `ProcessingStages`: Scraping engine, LLM model used, and grounding validation results.
3. `CompletionTracking`: Telegram message link, Git commit SHA, and archive file path.
4. `FailureManagement`: Skipped reason, fallback reason, or exception traceback.

All telemetry messages respect the 30-second execution budget and handle transient connection failures gracefully.

---

## 4. Manual Operations Checklist

- **Trigger dry-run**:
  ```bash
  python automation/main.py --dry-run
  ```
- **Trigger single evergreen post**:
  ```bash
  python automation/main.py --evergreen --post day_01
  ```
- **Force feed and RSS regeneration**:
  ```bash
  python -c "from feed_generator import generate_feed_json; generate_feed_json()"
  ```
