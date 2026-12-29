# QuantEdge

**Think Quantitatively. Trade Systematically.**

QuantEdge is an India-first (NSE & BSE) multi-persona algorithmic trading research, event-driven backtesting, and simulated **₹10,00,000 INR** paper-trading platform (`Asia/Kolkata`).

> **Release (`v2.1.0`):** Full 15-system quantitative trading platform — real-time WebSocket streaming (`/api/v1/ws`), RFC 6238 TOTP 2FA with single-use recovery codes, `TWAP`/`VWAP`/`ICEBERG` execution algorithm simulator, Purged Expanding-Window ML Walk-Forward Lab, Quant Intelligence (`/intelligence`: Market Regime, Strategy Health, NIFTY 50 Screener & Data-Grounded Q&A), Options Terminal (`/options`: NSE spot, ATM straddle expected move, Black-Scholes Greeks/IV solver & payoff lab), Portfolio Allocation Optimizer (`/portfolio`), official **29 Dec 2026 NSE NIFTY 50 Market Watch, Pre-Open, and 52W/Movers CSV** snapshots, automated daily Bhavcopy ingestion CLI, Render Blueprint (`render.yaml`), and defense-in-depth security (`33/33` Next.js routes, `29/29` Playwright E2E checks).

> **Paper Trading Only:** QuantEdge never places real-money orders or connects to live brokerage execution endpoints. Licensed live exchange feeds (`nse_official`, `bse_official`, `truedata`) require authorized subscriptions configured via `.env` and never silently fall back to simulated prices.

---

## Platform Capabilities

- **Authentication, RBAC & Security:** Python stdlib `hashlib.scrypt` password hashing, RFC 7519 HS256 JWT access tokens, `HttpOnly` rotating SHA-256 refresh sessions, RFC 6238 TOTP 2FA + single-use recovery codes, password change & active session revocation (`/settings`), SHA-256 hash-chained tamper-evident audit trail, sliding-window `429` rate limiting, OWASP headers, CSRF `Origin`/`Referer` policy, and server-side RBAC with multi-workspace isolation.
- **Database & Migrations:** 22 SQLAlchemy ORM models with Alembic migrations (`0001_initial_schema`, `0002_timescaledb_hypertable`, `0003_user_mfa` with automatic SQLite / PostgreSQL fallback) and `/api/v1/health` readiness reporting.
- **Indian Market Data & Snapshots:** Official NSE/BSE public EOD Bhavcopy CSV importer (`nse_udiff`, `bse_udiff`, `nse_legacy`, `bse_legacy` with strict NSE/BSE identity separation) plus automated CLI (`scripts/ingest_eod_bhavcopy.py`), official `29 Dec 2026` **NSE NIFTY 50 Market Watch + Pre-Open Order Book + 52W High/Low + Top Movers** snapshots (`nse_market_watch` adapter, live on `/command-center`, `/markets#nse-pulse`, and `/data-sources#nse-pulse-upload`), split/bonus corporate-action adjuster, `Asia/Kolkata` NSE/BSE holiday calendar (2025–2027) & `09:15–15:30 IST` session gate, and pre-loaded split-adjusted NIFTY 50 daily history (`19,770` bars).
- **Quantitative Engine, Intelligence & Options:** 30 operational algorithms, 14 runnable strategies, event-driven next-bar-open backtester (IS/OOS, walk-forward, Monte Carlo), 2-leg pairs backtester, Purged Expanding-Window ML Walk-Forward Lab (`/research`), Quant Intelligence (`/intelligence`: Market Regime Detector, Strategy Health Monitor, NIFTY 50 Screener & Data-Grounded Q&A), Options Terminal (`/options`: real NSE spot, ATM straddle expected move, Black-Scholes Greeks/IV solver & 6-strategy Payoff Lab), Portfolio Allocation Optimizer (`/portfolio`), and hardened Python strategy sandbox.
- **Paper Trading, Real-Time Streaming & Execution Algos:** ₹10,00,000 simulated account, `MARKET`/`LIMIT`/`STOP`/`STOP_LIMIT` orders, `TWAP`/`VWAP`/`ICEBERG` execution algorithm simulator, live WebSocket event stream (`/api/v1/ws`), pre-trade risk guardrails, emergency `Cancel All Open` & Kill Switch, immutable Indian statutory-cost ledger with downloadable CSV statements, and an autonomous background paper worker with optional Redis distributed locking.
- **Multi-Persona Terminal & Observability:** 33 Next.js App Router pages, 3 Experience Modes (Beginner / Intermediate / Advanced), interactive Candlestick + Volume + SMA 20/EMA 50 chart (`/markets`), Trade Return Distribution & Per-Trade Net P&L charts (`/backtesting`), zoomable Equity Curve (`₹`/`%` + Active Alpha), context-aware `/guide`, structured JSON access logs, `X-Request-Id` / `X-Response-Time-Ms` headers, Prometheus `/metrics`, Prometheus + Grafana monitoring overlay (`docker-compose.monitoring.yml`), GitHub Actions CI, multi-stage non-root Dockerfiles with `HEALTHCHECK` probes, and Render Blueprint (`render.yaml`).

---

## Repository Structure

```text
QuantEdge/
├── .github/workflows/ci.yml      # GitHub Actions CI (backend, frontend, E2E, Docker)
├── frontend/                     # Next.js 16 + TypeScript + Tailwind v4 + shadcn/ui + Recharts + TanStack Table
│   ├── e2e/smoke.spec.ts         # Playwright E2E + accessibility smoke tests
│   └── src/                      # 33 routes, financial charts, multi-persona UX & API client
├── backend/                      # Python 3.11 + FastAPI + SQLAlchemy + Alembic + NumPy + Pandas + SciPy
│   ├── alembic/                  # 0001_initial_schema, 0002_timescaledb_hypertable, 0003_user_mfa
│   ├── app/                      # accounting, api, backtesting, core, execution, iam, indicators, intelligence, market_data, options, risk, strategies
│   └── tests/                    # 68-test Pytest suite
├── infrastructure/               # Non-root Dockerfiles & Prometheus/Grafana provisioning
├── scripts/                      # generate_prod_env.py, ingest_eod_bhavcopy.py, ingest_kaggle_nifty50.py
├── docker-compose.yml            # Local stack (TimescaleDB + Redis + Backend + Frontend)
├── docker-compose.monitoring.yml # Prometheus + Grafana overlay (9090 / 3001)
├── docker-compose.prod.yml       # Production overlay (+ dedicated quantedge-worker)
├── render.yaml                   # Render.com full-stack Blueprint
└── .env.example                  # Environment template (never commit .env or .env.production)
```

---

## Quick Start

### 1. Backend (FastAPI + Autonomous Paper Worker)
```bash
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1   # Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
- Swagger UI: `http://localhost:8000/docs`
- Health / Readiness: `http://localhost:8000/api/v1/health`
- WebSocket Stream: `ws://localhost:8000/api/v1/ws`
- Prometheus Metrics: `http://localhost:8000/metrics`
- Tests: `pytest -v`

### 2. Frontend (Next.js)
```bash
cd frontend
pnpm install
pnpm dev
```
- App: `http://localhost:3000` (Sign in at `/login` with `vishnu@quantedge.demo` / `QuantEdge@2026`, or create an isolated ₹10L workspace.)

### 3. Docker Compose & Monitoring
```bash
python scripts/generate_prod_env.py --origin https://app.yourdomain.com
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.production up -d --build
# Optional Prometheus (9090) + Grafana (3001) dashboards:
docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up -d
```
