> **Archived Reference:** All core production milestones were compressed and **completed on 2026-12-29** (project started 2026-12-28). See [ONE_WEEK_PRODUCTION_ROADMAP.md](./ONE_WEEK_PRODUCTION_ROADMAP.md) for the exact commit-linked completion log — zero pending items remain in the active sprint.

# QuantEdge — 100% Free & Open-Source 1-Month Production Roadmap ($0 Stack)

Every tool, library, database, monitoring component, and data source in this 30-day plan is **100% free and open-source ($0/month software cost)**.

---

## Week 1 — Free Self-Hosted Auth, Security Hardening & PostgreSQL/TimescaleDB

- **Day 1 — Real Auth, Sessions, OWASP Middleware & `/login` UI ✅ DONE**
  - Python stdlib **`hashlib.scrypt`** per-user salted password hashing (zero paid Auth0/Clerk/Supabase bills, zero native C build deps).
  - **RFC 7519 HS256 JWT** access tokens + **`HttpOnly` rotating SHA-256 hashed refresh cookies** (`refresh_tokens` table) + `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/sessions`, `/auth/sessions/revoke-all`.
  - **`ALLOW_DEMO_HEADER_AUTH=false`** flag to enforce strict Bearer JWT authentication in production (blocking spoofed `X-User-Id` headers with `HTTP 401`).
  - Free sliding-window **rate limiter** (`HTTP 429` + `Retry-After`) + **OWASP defensive headers** (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`).
  - Standalone **`/login`** Sign In / Create Account page (auto-provisions isolated ₹10L workspace on register) + live auth badge & Sign Out in `UserMenu`.
- **Day 2–3 — Alembic Migrations & Free PostgreSQL / TimescaleDB OSS**
  - Add Alembic migrations (MIT) replacing SQLite auto-`ALTER`.
  - Test `docker-compose.yml` with **PostgreSQL 16 + TimescaleDB (Apache-2.0)** and **Redis OSS (BSD)** via Docker Desktop or Podman (both free for personal/OSS use).
  - Convert `historical_candles` to a TimescaleDB hypertable for fast multi-year OHLCV queries.
- **Day 4–5 — Security & Tenant Hardening**
  - Enforce `ALLOW_DEMO_HEADER_AUTH=false` + `COOKIE_SECURE=true` in production Docker config.
  - Add automated secret generation helper & CSRF Origin verification middleware.
  - Add session management UI tab inside `/settings` wired to `/auth/sessions` and `/auth/sessions/revoke-all`.

## Week 2 — Free, Legal Indian Market Data Pipelines (Zero Scraping, Zero Paid Vendors)
- **Public EOD Archives & Free Datasets:**
  - Automate validated ingestion of official **NSE/BSE publicly downloadable EOD Bhavcopy CSVs**, **Kaggle historical datasets** (`kaggle:rohanrao/nifty50-stock-market-data`), and user-uploaded CSVs.
  - Respect exchange terms strictly — never scrape undocumented live endpoints.
- **Automated Corporate Action Adjuster:**
  - Extend `scripts/ingest_kaggle_nifty50.py` into a reusable split/bonus adjustment pipeline with unit tests.
- **Exchange Calendar (`Asia/Kolkata`):**
  - Bundle static NSE/BSE trading holiday list & 09:15–15:30 IST session gate (zero paid API).

## Week 3 — Free Background Workers & Stronger Free Sandbox Isolation
- **Redis OSS + ARQ / Celery (Free/OSS):**
  - Move open `LIMIT`/`STOP`/`STOP_LIMIT` order matching, mark-to-market revaluation, and deployed strategy evaluation onto a scheduled free background worker.
- **Containerized Python Sandbox (Free Docker/Podman):**
  - Upgrade local subprocess (`python -I`) strategy execution to ephemeral unprivileged Docker/Podman containers (`--network=none --memory=256m --cpus=0.5 --read-only`).
- **Paper Trading Read-Only Statement Export:**
  - Add downloadable PDF/CSV account ledger statements using free Python libraries.

## Week 4 — Free Automated QA, Observability, CI/CD & Zero-Cost Hosting
- **GitHub Actions CI (Free tier for public repos):**
  - Run `pytest`, `tsc --noEmit`, `eslint`, `next build`, and **Playwright + `@axe-core/playwright`** (Apache-2.0) E2E & WCAG 2.2 AA scans on every PR.
- **Free Self-Hosted Observability:**
  - Structured JSON logs (`structlog` / stdlib `logging`), **Prometheus + Grafana OSS** metrics dashboard, and optional free self-hosted **GlitchTip** (Sentry-compatible OSS).
- **Zero-Cost Deployment Options:**
  - Frontend: **Vercel Hobby (free)** or **Cloudflare Pages (free)** / self-hosted Docker.
  - Backend + DB: **Oracle Cloud Always Free ARM VM**, **Render/Railway free/hobby**, or local Docker Compose behind **Cloudflare Tunnel (free)**.
