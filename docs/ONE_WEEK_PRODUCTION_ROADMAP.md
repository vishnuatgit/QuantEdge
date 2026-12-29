# QuantEdge — 100% Free & Open-Source 1-Week Production Roadmap ($0 Stack)

Every tool, library, database, monitoring component, and data source in this compressed 7-day sprint is **100% free and open-source ($0/month software cost)**.

---

## 7-Day Production Sprint

- **Day 1 ✅ DONE — Real Auth, Sessions, OWASP Middleware & `/login` UI (`c0a020d`)**
  - Python stdlib `hashlib.scrypt` salted password hashing, RFC 7519 HS256 JWT access tokens, `HttpOnly` rotating SHA-256 hashed refresh cookies (`refresh_tokens`), `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/sessions`, `/auth/sessions/revoke-all`.
  - `ALLOW_DEMO_HEADER_AUTH=false` strict production switch, sliding-window rate limiter (`HTTP 429` + `Retry-After`), OWASP response headers, standalone `/login` UI, and `UserMenu` auth badge.

- **Day 2 ✅ DONE — Alembic Migrations, PostgreSQL/TimescaleDB & Prod Security Hardening**
  - Add `alembic` (MIT) and `psycopg[binary]` (LGPL) with baseline migration `0001_initial_schema` covering all 21 ORM tables plus `0002_timescaledb_hypertable` converting `historical_candles` to a TimescaleDB hypertable (with composite PK `(id, timestamp)` and clean SQLite / plain-PostgreSQL fallback).
  - Add `schema_revision`, `db_dialect`, and `app_env` readiness reporting to `GET /api/v1/health`.
  - Add CSRF `Origin` verification middleware (plus `Referer` check on cookie auth endpoints), fail-fast `validate_production_safety()` startup guard, and zero-dep `scripts/generate_prod_env.py` secret generator.
  - Harden `backend.Dockerfile` (auto-run `alembic upgrade head`), add backend healthcheck to `docker-compose.yml`, and add `docker-compose.prod.yml` enforcing strict production flags.

- **Day 3 ✅ DONE — Active Session Management UI & Ledger Statement Export**
  - Added `POST /api/v1/auth/change-password` (salted `scrypt` update + optional revoke-other-sessions + fresh `HttpOnly` cookie) and `POST /api/v1/auth/sessions/{id}/revoke` (user-isolated).
  - Built the **Security & Sessions** tab in `/settings` (`security-sessions-tab.tsx`) with password change form, active session list, per-session revoke, and two-step revoke-all confirmation.
  - Added stdlib CSV statement renderers (`statements.py` with formula-injection protection on free-text columns), `GET /api/v1/paper/ledger/export`, `GET /api/v1/paper/executions/export`, and live download buttons on `/portfolio` and `/orders`.

- **Day 4 ✅ DONE — Legal Free Indian EOD Data Pipeline & NSE/BSE Exchange Calendar**
  - Built official **NSE/BSE publicly downloadable EOD Bhavcopy CSV** importer (`bhavcopy_importer.py`, auto-detects `nse_udiff`, `bse_udiff`, `nse_legacy`, and `bse_legacy` schemas with strict NSE/BSE identity separation) + reusable backward split/bonus corporate-action adjuster (`corporate_actions.py`, reused by `ingest_kaggle_nifty50.py`).
  - Added static `Asia/Kolkata` NSE/BSE trading holiday calendar (2025–2027) & `09:15–15:30 IST` session gate (`exchange_calendar.py`), optional `enforce_market_hours` gate in paper trading, new API routes (`/market-data/calendar`, `/market-data/corporate-actions`, `/market-data/import-bhavcopy`), and live UI on `/data-sources`.

- **Day 5 ✅ DONE — Background Paper-Trading Worker & Hardened Python Sandbox**
  - Added free asyncio + optional Redis OSS distributed-lock background worker (`worker.py`, `worker_cli.py`) running automatic order matching, mark-to-market revaluation, and deployed strategy cycles across workspaces with kill-switch & market-hours guards, plus `/paper/worker/*` APIs and live worker card on `/execution`.
  - Hardened Python strategy sandbox (`catalogue.py`, `python_sandbox.py`) with strict import allowlist (`pandas`, `numpy`, `math`), dunder/frame attribute escape blocking, 32 KB / 1,500 AST node caps, POSIX `resource` limits, optional unprivileged Docker/Podman container runner (`--network=none --memory=256m --read-only --cap-drop=ALL --user 65534:65534`), and `GET /api/v1/developer/sandbox-status`.

- **Day 6 — Free CI/CD, E2E/A11y Tests & Lightweight Observability**
  - Add GitHub Actions CI (free for public repos): `pytest`, `tsc --noEmit`, `eslint`, `next build`, plus Playwright smoke & `@axe-core/playwright` WCAG 2.2 AA audit.
  - Add structured JSON logging and a Prometheus-compatible `/metrics` endpoint.

- **Day 7 — Zero-Cost Production Packaging & Launch Verification**
  - Finalize multi-stage non-root production Dockerfiles and verify full production boot.
  - Document exact **$0 deployment** options: **Vercel Hobby / Cloudflare Pages** (frontend) + **Oracle Always Free ARM VM / Render / self-hosted Docker Compose behind Cloudflare Tunnel** (backend + DB).

---

## Deferred Post-Week 1 (Optional Enhancements)

- **Grafana OSS + GlitchTip Dashboards:** Week 1 ships structured JSON logs and `/metrics`; add full visualization dashboards and error-tracking UI later as needed.
- **Distributed Multi-Node Celery Cluster:** A single Redis-coordinated background worker handles paper trading cleanly for Week 1; scale to distributed workers only when multi-tenant load requires it.
- **Licensed Real-Time Market Data Vendors:** Optional paid NSE/BSE/TrueData live feeds remain decoupled behind the existing `MarketDataProvider` interface.
