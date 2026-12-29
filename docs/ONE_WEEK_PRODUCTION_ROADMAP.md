# QuantEdge — 100% Free & Open-Source 1-Week Production Roadmap ($0 Stack)

> **Status: 7 / 7 Days COMPLETE** — All 7 production hardening milestones were delivered, tested, and pushed to `origin/main` in a single focused sprint at **$0/month software cost**.

Every tool, library, database, CI runner, monitoring component, and data source in this stack is **100% free and open-source**.

---

## Completed 7-Day Sprint Summary

- **Day 1 ✅ DONE — Real Auth, Sessions, OWASP Middleware & `/login` UI (`c0a020d`)**
  - Python stdlib `hashlib.scrypt` salted password hashing, RFC 7519 HS256 JWT access tokens, `HttpOnly` rotating SHA-256 hashed refresh cookies (`refresh_tokens`), `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/sessions`, `/auth/sessions/revoke-all`.
  - `ALLOW_DEMO_HEADER_AUTH=false` strict production switch, sliding-window rate limiter (`HTTP 429` + `Retry-After`), OWASP response headers, standalone `/login` UI, and `UserMenu` auth badge.

- **Day 2 ✅ DONE — Alembic Migrations, PostgreSQL/TimescaleDB & Prod Security Hardening (`951878c`)**
  - Added `alembic` (MIT) and `psycopg[binary]` (LGPL) with `0001_initial_schema` (all 21 ORM tables) and `0002_timescaledb_hypertable` (TimescaleDB hypertable with composite PK `(id, timestamp)` and clean SQLite / plain-PostgreSQL fallback).
  - Upgraded `GET /api/v1/health` with `schema_revision`, `db_dialect`, and `app_env`.
  - Added CSRF `Origin`/`Referer` verification (`403`), fail-fast `validate_production_safety()` startup guard, `scripts/generate_prod_env.py`, and `docker-compose.prod.yml`.

- **Day 3 ✅ DONE — Active Session Management UI & Ledger Statement Export (`63be429`)**
  - Added `POST /api/v1/auth/change-password` and user-isolated `POST /api/v1/auth/sessions/{id}/revoke`.
  - Built the **Security & Sessions** tab in `/settings` with password change, active session list, per-session revoke, and inline revoke-all confirmation.
  - Added stdlib CSV statement renderers (`statements.py` with formula-injection protection), `GET /api/v1/paper/ledger/export`, `GET /api/v1/paper/executions/export`, and download buttons on `/portfolio` and `/orders`.

- **Day 4 ✅ DONE — Legal Free Indian EOD Data Pipeline & NSE/BSE Exchange Calendar (`5b6f25f`)**
  - Built official NSE/BSE publicly downloadable EOD Bhavcopy CSV importer (`bhavcopy_importer.py`, auto-detects `nse_udiff`, `bse_udiff`, `nse_legacy`, and `bse_legacy` with strict exchange separation) + reusable split/bonus adjuster (`corporate_actions.py`).
  - Added static `Asia/Kolkata` NSE/BSE holiday calendar (2025–2027) & `09:15–15:30 IST` session gate (`exchange_calendar.py`), optional `enforce_market_hours`, `/market-data/calendar`, `/corporate-actions`, `/import-bhavcopy`, and `/data-sources` UI.

- **Day 5 ✅ DONE — Background Paper-Trading Worker & Hardened Python Sandbox (`2e33692`)**
  - Added free asyncio + optional Redis OSS distributed-lock background worker (`worker.py`, `worker_cli.py`), `/paper/worker/*` APIs, and live worker card on `/execution`.
  - Hardened Python strategy sandbox (`catalogue.py`, `python_sandbox.py`) with strict allowlist (`pandas`, `numpy`, `math`), dunder/frame escape blocking, 32 KB / 1,500 AST node caps, POSIX `resource` limits, optional unprivileged Docker/Podman container runner, and `GET /api/v1/developer/sandbox-status`.

- **Day 6 ✅ DONE — Free CI/CD, E2E/WCAG Suite & Lightweight Observability**
  - Added stdlib structured JSON access logging, `X-Request-Id` / `X-Response-Time-Ms` tracing headers, cardinality-bounded Prometheus `GET /metrics` & `GET /api/v1/metrics` (`observability.py`).
  - Added free GitHub Actions CI (`.github/workflows/ci.yml`: `backend-ci`, `frontend-ci`, `e2e-accessibility`, `docker-compose-validate`) and Playwright + `@axe-core/playwright` WCAG 2.2 AA smoke tests (`frontend/e2e/smoke.spec.ts`).

- **Day 7 ✅ DONE — Non-Root Production Packaging & Zero-Cost Deployment Guide**
  - Upgraded `backend.Dockerfile` and `frontend.Dockerfile` to multi-stage **non-root** builds with container `HEALTHCHECK` probes.
  - Added dedicated `quantedge-worker` service in `docker-compose.prod.yml` (`PAPER_WORKER_ENABLED=false` on API replicas).
  - Documented zero-cost hosting playbooks & launch checklist in [DEPLOYMENT_FREE.md](./DEPLOYMENT_FREE.md).

---

## Bonus UX & Visualization Upgrades Shipped Alongside the Sprint

- **UX & Smooth Scrolling (`75edaef`):** Smooth scroll progress bar, Back-to-Top pill, smart auto-fill order ticket (`/execution`), 1-click Backtesting presets (`/backtesting`), and free legal real-data guide + sample NSE UDiFF CSV download (`/data-sources`).
- **Financial Data Visualizations (`05aea19`):** Interactive Candlestick + Volume + SMA 20/EMA 50 chart (`/markets`), Trade Return Distribution & Per-Trade Net P&L charts (`/backtesting`), zoomable Equity Curve (`₹`/`%` toggle + Active Alpha tooltip), and Drawdown trough markers.

---

## Deferred Post-Launch (Optional Future Upgrades)

- **Grafana OSS + GlitchTip Dashboards:** `/metrics` and structured JSON logs are ready to scrape whenever you add dashboards.
- **Distributed Multi-Node Celery Cluster:** Dedicated `quantedge-worker` with Redis OSS lock covers single/small multi-replica deployments cleanly.
- **Licensed Real-Time Market Data Vendors:** Optional paid NSE/BSE/TrueData/broker live feeds remain decoupled behind `MarketDataProvider`.
