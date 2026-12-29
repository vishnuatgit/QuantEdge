# QuantEdge — 100% Free & Open-Source Production Roadmap ($0 Stack)

> **Actual Build Timeline (`v1.0.1`):** Project started **2026-12-28** (core architecture, multi-persona QuantEdge 2.0, demo readiness & Laws of UX). All **7 production hardening milestones (M1–M7)** originally budgeted across a 7-day / 1-month schedule were **compressed, completed, verified (`42/42` Pytest, `31/31` Next.js routes, full 27-route Playwright + WCAG 2.2 AA CI sweep, Prometheus/Grafana OSS overlay, real `29 Dec 2026` NSE Market Pulse integration), and released on 2026-12-29** at **$0/month software cost**.

Every tool, library, database, CI runner, monitoring component, and data source in this stack is **100% free and open-source**.

---

## Completed Production Hardening Milestones (All Done on 2026-12-29)

- **Milestone 1 (Day 1 Scope) ✅ DONE — 2026-12-29 · Real Auth, Sessions, OWASP Middleware & `/login` UI (`c0a020d`)**
  - Python stdlib `hashlib.scrypt` salted password hashing, RFC 7519 HS256 JWT access tokens, `HttpOnly` rotating SHA-256 hashed refresh cookies (`refresh_tokens`), `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/sessions`, `/auth/sessions/revoke-all`.
  - `ALLOW_DEMO_HEADER_AUTH=false` strict production switch, sliding-window rate limiter (`HTTP 429` + `Retry-After`), OWASP response headers, standalone `/login` UI, and `UserMenu` auth badge.

- **Milestone 2 (Day 2 Scope) ✅ DONE — 2026-12-29 · Alembic Migrations, PostgreSQL/TimescaleDB & Prod Security (`951878c`)**
  - Added `alembic` (MIT) and `psycopg[binary]` (LGPL) with `0001_initial_schema` (all 21 ORM tables) and `0002_timescaledb_hypertable` (TimescaleDB hypertable with composite PK `(id, timestamp)` and clean SQLite / plain-PostgreSQL fallback).
  - Upgraded `GET /api/v1/health` with `schema_revision`, `db_dialect`, and `app_env`.
  - Added CSRF `Origin`/`Referer` verification (`403`), fail-fast `validate_production_safety()` startup guard, `scripts/generate_prod_env.py`, and `docker-compose.prod.yml`.

- **Milestone 3 (Day 3 Scope) ✅ DONE — 2026-12-29 · Active Session Management UI & Ledger Statement Export (`63be429`)**
  - Added `POST /api/v1/auth/change-password` and user-isolated `POST /api/v1/auth/sessions/{id}/revoke`.
  - Built the **Security & Sessions** tab in `/settings` with password change, active session list, per-session revoke, and inline revoke-all confirmation.
  - Added stdlib CSV statement renderers (`statements.py` with formula-injection protection), `GET /api/v1/paper/ledger/export`, `GET /api/v1/paper/executions/export`, and download buttons on `/portfolio` and `/orders`.

- **Milestone 4 (Day 4 Scope) ✅ DONE — 2026-12-29 · Legal Free Indian EOD Data Pipeline & NSE/BSE Exchange Calendar (`5b6f25f`)**
  - Built official NSE/BSE publicly downloadable EOD Bhavcopy CSV importer (`bhavcopy_importer.py`, auto-detects `nse_udiff`, `bse_udiff`, `nse_legacy`, and `bse_legacy` with strict exchange separation) + reusable split/bonus adjuster (`corporate_actions.py`).
  - Added static `Asia/Kolkata` NSE/BSE holiday calendar (2025–2027) & `09:15–15:30 IST` session gate (`exchange_calendar.py`), optional `enforce_market_hours`, `/market-data/calendar`, `/corporate-actions`, `/import-bhavcopy`, and `/data-sources` UI.

- **Milestone 5 (Day 5 Scope) ✅ DONE — 2026-12-29 · Background Paper-Trading Worker & Hardened Python Sandbox (`2e33692`)**
  - Added free asyncio + optional Redis OSS distributed-lock background worker (`worker.py`, `worker_cli.py`), `/paper/worker/*` APIs, and live worker card on `/execution`.
  - Hardened Python strategy sandbox (`catalogue.py`, `python_sandbox.py`) with strict allowlist (`pandas`, `numpy`, `math`), dunder/frame escape blocking, 32 KB / 1,500 AST node caps, POSIX `resource` limits, optional unprivileged Docker/Podman container runner, and `GET /api/v1/developer/sandbox-status`.

- **Milestone 6 (Day 6 Scope) ✅ DONE — 2026-12-29 · Free CI/CD, E2E/WCAG Suite & Lightweight Observability (`15770d0` + `v1.0.0`)**
  - Added stdlib structured JSON access logging, `X-Request-Id` / `X-Response-Time-Ms` tracing headers, cardinality-bounded Prometheus `GET /metrics` & `GET /api/v1/metrics` (`observability.py`).
  - Added pre-provisioned free **Prometheus OSS + Grafana OSS** observability overlay (`docker-compose.monitoring.yml` + `infrastructure/monitoring/`).
  - Added free GitHub Actions CI (`.github/workflows/ci.yml`: `backend-ci`, `frontend-ci`, `e2e-accessibility`, `docker-compose-validate`) and full **27-route** Playwright + `@axe-core/playwright` WCAG 2.2 AA E2E suite (`frontend/e2e/smoke.spec.ts`).

- **Milestone 7 (Day 7 Scope) ✅ DONE — 2026-12-29 · Non-Root Production Packaging & Zero-Cost Deployment Guide (`15770d0`)**
  - Upgraded `backend.Dockerfile` and `frontend.Dockerfile` to multi-stage **non-root** builds with container `HEALTHCHECK` probes.
  - Added dedicated `quantedge-worker` service in `docker-compose.prod.yml` (`PAPER_WORKER_ENABLED=false` on API replicas).
  - Documented zero-cost hosting playbooks & launch checklist in [DEPLOYMENT_FREE.md](./DEPLOYMENT_FREE.md).

---

## Companion UX & Visualization Releases (2026-12-29)

- **UX & Smooth Scrolling (`75edaef`):** Smooth scroll progress bar, Back-to-Top pill, smart auto-fill order ticket (`/execution`), 1-click Backtesting presets (`/backtesting`), and free legal real-data guide + sample NSE UDiFF CSV download (`/data-sources`).
- **Financial Data Visualizations (`05aea19`):** Interactive Candlestick + Volume + SMA 20/EMA 50 chart (`/markets`), Trade Return Distribution & Per-Trade Net P&L charts (`/backtesting`), zoomable Equity Curve (`₹`/`%` toggle + Active Alpha tooltip), and Drawdown trough markers.
- **Real NSE Market Pulse Integration (`b278c33` + `v1.0.1`):** Integrated official `29 Dec 2026` NSE India CSV snapshots (`54` 52W highs, `263` 52W lows, `20` top gainers, `20` top losers) with `CSV_IMPORTED` provenance, breadth ratio analytics (`0.205×`), 1-click watchlist add & refresh on `/markets#nse-pulse`, compact breadth card on `/command-center`, and self-service CSV uploader at `/data-sources#nse-pulse-upload`.

---

## Deferred Post-Launch (Optional Future Upgrades)

- **Live Public Cloud Hosting:** Deploy to Vercel Hobby + Oracle Cloud Always Free ARM VM or Cloudflare Tunnel when a domain/host is chosen (see [DEPLOYMENT_FREE.md](./DEPLOYMENT_FREE.md)).
- **Distributed Multi-Node Celery Cluster:** Dedicated `quantedge-worker` with Redis OSS lock covers single/small multi-replica deployments cleanly.
- **Licensed Real-Time Market Data Vendors:** Optional paid NSE/BSE/TrueData/broker live feeds remain decoupled behind `MarketDataProvider`.
