# BitBytes

> Bite-sized computer science and distributed systems notes for B.Tech CS & AI students.
> Checks for new engineering topics twice daily (03:00 & 15:00 UTC / 8:30 AM & 8:30 PM IST) and publishes when a grounded lesson passes review.

BitBytes reimagines technical learning for Gen Z students: bite-sized systems engineering notes formatted as a swipeable, social-style conceptual feed. Each note covers real production mechanisms—from kernel protection rings to linear attention in transformers—distilled into 3–5 bite-sized slides with code snippets, diagrams, and primary source provenance.

```
┌────────────────────────────────────────────────────────┐
│                   Reader Clients                       │
│    Mobile & Desktop Web (React / Vite Static App)      │
│  - Guest Reading by Default + Optional Sync Sign-In    │
│  - Cross-device Progress & Streak Sync                 │
│  - Calendar Activity View & Offline Event Queue        │
└───────────────┬────────────────────────┬───────────────┘
                │ Reads /feed.json       │ Auth & Progress
                ▼                        ▼
┌───────────────────────────────┐ ┌──────────────────────────────────────┐
│  Static Assets & Archive (GH) │ │         Express Middleware           │
│  frontend/public/feed.json    │ │  - Turso HTTP / SQLite ACID Store    │
│  automation/archive/*.md      │ │  - Scrypt Password Hashing           │
└───────────────▲───────────────┘ │  - Refresh Token Rotation & Families │
                │ Updates feed    │  - Rate Limiting & Lockout Guard     │
┌───────────────┴───────────────┐ └──────────┬─────────────────┬─────────┘
│  Twice-Daily Pipeline (GHA)   │            │ Auth & Progress │ Best-Effort
│  Search/RSS/arXiv -> Telegram │            ▼                 │ Mirror
│  Social Card Renderer         │ ┌──────────────────┐ ┌───────▼───────────┐
│  Cosmitude Bridge Telemetry   │ │  Turso (libSQL)  │ │ Python Agent      │
└───────────────────────────────┘ │  or Local SQLite │ │ Wrapper (/reader) │
                                  └──────────────────┘ │ (In-Memory Only)  │
                                                       └───────────────────┘

┌────────────────────────────────────────────────────────┐
│                   Operator Portal                      │
│     Protected Dashboard for Manual Dispatches & Sync   │
│     Separate HMAC Session & Dedicated Passcode Auth    │
└────────────────────────────────────────────────────────┘
```

---

## Reader Accounts & Progress Sync Architecture

BitBytes features a private, cross-device reading tracker for students. Readers can browse and read immediately as guests (with progress saved locally) or optionally sign in via a privacy-compliant account modal for cross-device activity synchronization.

```mermaid
sequenceDiagram
    autonumber
    actor Reader as Reader Client (Browser)
    participant MW as Express Middleware (Auth API)
    participant DB as Turso (libSQL HTTP) / Local SQLite DB
    participant Wrapper as Python Agent Wrapper
    participant Bridge as Cosmitude Bridge

    Note over Reader,MW: Authentication & Session Establishment
    Reader->>MW: POST /api/auth/signup or /login (username, password, rememberMe)
    MW->>DB: Query user & verify scrypt hash (constant-time)
    MW->>DB: Insert rotated refresh token hash & create session
    MW-->>Wrapper: Async mirror user registration (POST /reader/users)
    MW-->>Reader: HTTP 200 + Set-Cookie (bitbytes_access: 15m, bitbytes_refresh: 30d/session)

    Note over Reader,MW: Progress Tracking & Cross-Device Sync
    Reader->>MW: POST /api/progress/events (read / like / save events with idempotent IDs)
    MW->>DB: Upsert progress records & update activity timestamp
    MW-->>Wrapper: Async mirror progress batch (POST /reader/progress)
    MW-->>Reader: HTTP 200 { success: true }

    Note over Reader,MW: Profile & Activity Calendar
    Reader->>MW: GET /api/progress
    MW->>DB: Calculate read counts, likes, saves & streak stats (time-zone aware)
    MW-->>Reader: Return reading history, streaks & active dates
```

### Storage Decision: Persistent Turso (libSQL HTTP) / Local SQLite + In-Memory Wrapper Mirror
- **Analysis:** The Cosmitude Bridge operates via a ~10-second polling client loop (`syncUserData` / `clienntSync`) optimized for forum message flows rather than low-latency, transactional CRUD operations. Synchronous auth flows require sub-100ms response times, while ephemeral container disks (such as Render free tier) wipe local files on redeploy or sleep restarts.
- **Implementation:** BitBytes uses **Turso (`libSQL`)** over its `/v2/pipeline` HTTP API via Node's built-in `fetch` when `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are configured (persistent across restarts and redeploys with zero extra npm dependencies), and falls back cleanly to **Local SQLite** (`node:sqlite` in WAL mode, e.g. `DATABASE_PATH` or a mounted disk) for local development or single-host deployments. User creations, progress events, and deletions are asynchronously forwarded to the Python Agent Wrapper (`/reader/users`, `/reader/progress`), which holds only an in-memory dictionary cache (not persisted to disk and not replicated to Cosmitude Bridge).

### Session Management & "Remember Me"
- **Access Tokens:** Short-lived HMAC-SHA256 tokens (15-minute expiration) delivered in `httpOnly`, `Secure` (in production), `SameSite=Lax` cookies (`bitbytes_access`).
- **Refresh Tokens:** Cryptographically random 256-bit entropy tokens, stored strictly as SHA-256 hashes in the database.
  - **With "Remember me" checked:** Refresh cookie expires in **30 days**.
  - **Without "Remember me":** Refresh cookie is a temporary **browser session cookie**.
- **Rotation & Family Revocation:** Refresh tokens rotate on every single exchange (`POST /api/auth/refresh`). If an already-rotated token is reused (indicating token theft or replay), its entire token family is immediately revoked, forcing re-authentication.

### Static `feed.json` Gating Caveat
> [!NOTE]
> `feed.json` and note archives are distributed as static files for high performance and CDN caching. The optional reader sign-in modal enables cross-device personalization, streak tracking, and progress sync (guests can read all content without signing in). It does not provide cryptographic DRM or server-side paywalling of static educational content.

### DPDP Act Compliance & Data Sovereignty
- **Consent:** Explicit consent checkbox acknowledging privacy practices under India's Digital Personal Data Protection (DPDP) Act 2023.
- **Minimal Collection:** No personal identifiable information (PII) required—readers register with a handle and password only.
- **Export My Data:** Complete self-service JSON data export via `GET /api/auth/export-my-data`.
- **Right to Erasure:** Complete account and progress deletion via `DELETE /api/auth/delete-account`, with cascading removal from Turso/SQLite and deletion of the in-memory copy on the Python Agent Wrapper if configured.

---

## System Architecture

1. **Automation Pipeline (`automation/`)**:
   - **Cadence:** Scheduled checks twice daily (03:00 and 15:00 UTC) via GitHub Actions (`.github/workflows/daily_btech_post.yml`); publishes only when a fresh lesson passes grounding review.
   - **Discovery:** Firecrawl Search and Hacker News (Algolia single-request front page) in Tier 1, followed by trusted engineering RSS/Atom feeds in Tier 2, and arXiv in Tier 3.
   - **Source Filter:** Filters candidate stories using `is_verified_source()` against `automation/sources.json`: first rejects any title containing word-boundary `negative_keywords`, then requires either a whitelisted domain (`host == d or host.endswith("." + d)`) or an organization in `allowed_github_orgs`, plus at least 3 title words matching word-boundary `tech_keywords` (or already from a verified domain/GitHub org).
   - **Deduplication & Grounding Gate:** Suppresses near-duplicate topics via normalized title-token Jaccard similarity ($\ge 0.70$) against the last 30 published entries in `automation/history.json` (plus exact URL checks), then validates LLM output in `validate_grounding()` (rejection flag, `relevance.score >= 0.7`, 1–3 verbatim `source_claims` quotes $\le 25$ words present in the fetched article text, and Python `ast.parse` check on code snippets).
   - **Grounded LLM Curator:** Uses Gemini (`gemini-flash-lite-latest` with `gemini-3-flash-preview` fallback, or optional OpenAI/Groq if configured) to distill teachable systems engineering concepts strictly grounded in fetched articles ($800+$ clean characters, up to 12,000 characters analyzed).
   - **Multi-channel Publishing:** Broadcasts high-resolution 1080x1080 PNG social cards via `sendPhoto` and complete educational lessons via `sendMessage` to Telegram ([@csbites](https://t.me/csbites)), commits YAML front-matter Markdown to `automation/archive/`, and generates `frontend/public/feed.json` (merging any catch-up entries in `automation/backfill.json`).
   - **Skip Behavior & Manual Content Bank:** When live radar mode (`USE_AI_RADAR=true`) exhausts all discovery tiers without a grounded lesson, the pipeline skips publication rather than automatically repeating an older content-bank lesson. The rotational templates in `automation/content_bank/day_*.json` are used only when explicitly requested (`--evergreen` / `--post`) or when radar mode is disabled (`USE_AI_RADAR=false`).

2. **Cosmitude Bridge Telemetry & Research Reports (`automation/publishers/bridge_reporter.py`)**:
   - **Structured Reports:** Whenever the pipeline runs (whether published, skipped, or failed), a complete structured report is dispatched to Cosmitude Bridge (`BitBytesData_DataProcessing` flow).
   - **Telemetry Fields:** Each report includes the execution timestamp, topic title, curation engine, original source URL, cross-domain source count, publication statuses across Telegram and Git, skipped reason, and lesson summary.
   - **Durable Local Queue:** If Cosmitude Bridge is offline or credentials are missing, reports are persisted to `automation/bridge_queue.json` (gitignored) and automatically flushed when bridge connectivity is restored.

3. **Agent Wrapper (`agent/wrapper/agent_server.py`)**:
   - Hardened HTTP server exposing `/health`, `/requests`, and `/broadcast`. Runs on `AGENT_HOST` (`127.0.0.1`) and `AGENT_PORT` (`5001`).
   - Protects non-health routes with constant-time `hmac.compare_digest` checking against `X-Agent-Key`.
   - Rejects request payloads larger than 64 KB with HTTP 413.
   - Concurrency control: `POST /broadcast` acquires a `threading.Lock` and returns HTTP `202 Accepted` with a UUID `jobId`, or `409 Conflict` if a job is active. Thread creation errors safely release the lock.
   - Asynchronous job telemetry: Polled via `GET /broadcast/status/<jobId>` with UUID format validation.
   - Thread-safe storage: In-memory job and request stores guarded by `threading.Lock`.

4. **Middleware (`middleware/`)**:
   - Express API gateway with security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cache-Control: no-store` on `/api/*`).
   - Fail-fast validation: Server exits immediately (`process.exit(1)`) if `OPERATOR_PASSCODE` or `OPERATOR_TOKEN_SECRET` is missing.
   - Reverse proxy support: Configurable via `TRUST_PROXY` env var (default disabled).
   - Operator login (`POST /api/operator/login`): rate-limited to 5 attempts per minute per IP (with automatic periodic memory pruning), constant-time `crypto.timingSafeEqual` passcode verification, and signs 8-hour HMAC tokens.
   - Protected routes guarded by `requireOperator` middleware.

5. **Frontend (`frontend/`)**:
   - Built with React and Vite following strict Ponytail minimalism (flat surfaces, 1px hairline borders, single accent color, no gradients or glows, self-hosted IBM Plex Sans and JetBrains Mono Latin woff2 fonts, zero external font requests).
   - Asymmetric layout: Dominant latest dispatch card and compact archive rows.
   - Note detail view at `#p/<id>` with one-click code copy, source provenance chip, and breadcrumb navigation.
   - Single `<main>` on every page, full `:focus-visible` states, and `prefers-reduced-motion` compliance.

---

## Environment Variables

### 1. Automation Pipeline (`automation/.env`)
| Variable | Description | Default / Example |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | Bot token from @BotFather | Required for live broadcast |
| `TELEGRAM_CHANNEL_ID` | Telegram channel username or ID | `@csbites` |
| `GEMINI_API_KEY` | Google Gemini API key | Required for LLM curation |
| `GEMINI_MODEL` | Primary Gemini model identifier | `gemini-flash-lite-latest` |
| `GEMINI_MODEL_FALLBACK` | Fallback Gemini model identifier | `gemini-3-flash-preview` |
| `FIRECRAWL_API_KEY` | Firecrawl scraping API key | Optional (falls back to direct HTTP) |
| `USE_AI_RADAR` | Enable autonomous live web research | `true` |
| `GENERATE_IMAGE` | Render 1080x1080 PNG social card | `true` (production default) |
| `SIMULATE_MODE` | Dry-run mode for local testing | `false` |

### 2. Agent Wrapper (`agent/.env`)
| Variable | Description | Default / Example |
|---|---|---|
| `AGENT_HOST` | Host address to bind | `127.0.0.1` |
| `AGENT_PORT` | Port for agent server | `5001` |
| `AGENT_API_KEY` | Secret key required in `X-Agent-Key` header | Set strong random secret |
| `TELEGRAM_CHANNEL` | Public channel name for Cosmitude bridge log | `@csbites` |
| `COSMITUDE_API_BASE` | Cosmitude API Base URL | `https://ca.cosmitude.com` |
| `COSMITUDE_MAC_ADDRESS` | Bridge device identifier | `Bridge-Web` |
| `COSMITUDE_USERNAME` | Cosmitude Bot UUID | Required for Cosmitude Bridge |
| `COSMITUDE_PASSWORD` | Cosmitude Bot Password | Required for Cosmitude Bridge |
| `COSMITUDE_SERVER_ID` | Cosmitude LLServer ID | Required for Cosmitude Bridge |
| `COSMITUDE_FORUM_ID` | Cosmitude Forum ID | Required for Cosmitude Bridge |

### 3. Middleware (`middleware/.env`)
| Variable | Description | Default / Example |
|---|---|---|
| `PORT` | Middleware HTTP port | `4000` |
| `AGENT_URL` | Upstream Agent URL | `http://127.0.0.1:5001` |
| `AGENT_API_KEY` | Must match `AGENT_API_KEY` in `agent/.env` | Shared secret |
| `OPERATOR_PASSCODE` | Passcode for operator console login | Required (no fallback) |
| `OPERATOR_TOKEN_SECRET` | Secret key used to sign HMAC tokens (8h) | Required (no fallback) |
| `USER_TOKEN_SECRET` | Secret key used to sign reader session tokens | 32+ character random string |
| `COOKIE_DOMAIN` | Optional cookie domain for subdomains | Empty (host-only) |
| `DATABASE_PATH` | Path to local SQLite database file (or mounted disk path such as `/var/data/bitbytes.db`) | `data/bitbytes.db` |
| `TURSO_DATABASE_URL` | Persistent remote Turso/libSQL URL (`libsql://...` or `https://...`, required on ephemeral hosts like Render free tier) | Empty (local SQLite) |
| `TURSO_AUTH_TOKEN` | Auth token for `TURSO_DATABASE_URL` | Empty |
| `TRUST_PROXY` | Enable reverse proxy IP resolution | `false` |
| `FRONTEND_ORIGIN` | Allowed CORS origins (comma-separated) | `http://localhost:5180` |

### 4. Frontend (`frontend/.env`)
| Variable | Description | Default / Example |
|---|---|---|
| `VITE_API_BASE` | Base URL for middleware API requests | `""` (proxied by Vite) |

---

## Local Development Quickstart

### Prerequisites
- **Node.js:** `>= 18`
- **Python:** `3.11` (pinned via `.python-version` to match CI runner runtime)

### 1. Install Dependencies
```bash
# Frontend
cd frontend && npm install

# Middleware
cd ../middleware && npm install

# Automation (Python 3.11)
cd ../automation && pip install -r requirements.txt -r requirements-dev.txt

# Agent
cd ../agent && pip install -r requirements.txt
```

### 2. Run Test Suites
```bash
# Frontend component & build checks
cd frontend && npm run build

# Middleware operator & reader authentication tests
npm --prefix middleware test

# Automation pipeline tests (with dummy Cosmitude credentials)
$env:COSMITUDE_USERNAME='d'; $env:COSMITUDE_PASSWORD='d'; $env:COSMITUDE_SERVER_ID='d'; $env:COSMITUDE_FORUM_ID='d'; python -m pytest automation/tests -q
```

### 3. Dry-Run the Pipeline Locally
```bash
python automation/main.py --dry-run
```

### 4. Start Local Services
- **Terminal 1 (Agent Wrapper):**
  ```bash
  cd agent/wrapper && python agent_server.py
  ```
- **Terminal 2 (Middleware):**
  ```bash
  cd middleware && npm run dev
  ```
- **Terminal 3 (Frontend):**
  ```bash
  cd frontend && npm run dev
  ```

Open [http://localhost:5180](http://localhost:5180) in your browser.

---

## Troubleshooting Guide

| Issue | Symptoms | Root Cause | Resolution |
|---|---|---|---|
| **CI step 5 fails with exit code 1** | Pytest fails at `test_send_record_payload_keys` in ~16s | `BitBytesData_*.txt` is gitignored; absent on clean CI runner | Resolved via bundled `agent/BitBytesData_Admin_fallback.json` fallback schema. |
| **Node 20 deprecation warning** | Warning on `actions/checkout` or `actions/setup-python` | GitHub Actions runner deprecating Node 20 | Set `env: FORCE_JAVASCRIPT_ACTIONS_TO_NODE24: 'true'` at workflow level. |
| **Operator login returns 401** | `Invalid operator passcode` | `OPERATOR_PASSCODE` in `middleware/.env` does not match input | Verify and match passcode in `middleware/.env`. |
| **Middleware returns 503** | `Cosmitude Agent is unavailable` | Agent wrapper not running or wrong `AGENT_URL` | Start `python agent/wrapper/agent_server.py` and ensure `AGENT_URL=http://127.0.0.1:5001`. |
| **Telegram broadcast skipped** | Pipeline logs `Telegram skipped` | `TELEGRAM_BOT_TOKEN` or `TELEGRAM_CHANNEL_ID` empty | Configure repository secrets in GitHub Settings → Secrets and variables → Actions. |
| **Social card font failure** | Infographic image text rendering error | TTF fonts not found in system paths | The repository bundles `DejaVuSans.ttf` and `DejaVuSansMono.ttf` under `automation/assets/fonts/`. |

