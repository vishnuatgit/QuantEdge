# QuantEdge

**Think Quantitatively. Trade Systematically.**

QuantEdge is an India-first (NSE & BSE) multi-persona algorithmic trading research, event-driven backtesting, and simulated **₹10,00,000 INR** paper-trading platform (`Asia/Kolkata`) built on a **100% free & open-source ($0/month) stack**.

> **Release (`v2.1.0`):** Complete 15-system institutional quantitative trading platform on a **100% free & open-source (`$0/month`) stack** — real-time WebSocket streaming (`/api/v1/ws`), pure-stdlib RFC 6238 TOTP 2FA + single-use recovery codes, `TWAP`/`VWAP`/`ICEBERG` Execution Algos simulator, Purged Expanding-Window ML Walk-Forward Lab, Quant Intelligence (`/intelligence`: Market Regime, Strategy Health, NIFTY 50 Screener & Zero-Hallucination Q&A), Options Terminal (`/options`: real NSE spot, ATM straddle expected move, Black-Scholes Greeks/IV solver & payoff lab), Institutional Portfolio Allocation Optimizer (`/portfolio`), official **29 Dec 2026 NSE NIFTY 50 Market Watch + Pre-Open + 52W/Movers CSV** snapshots, automated daily Bhavcopy ingestion CLI, Render/Vercel free HTTPS blueprints, and defense-in-depth security (`33/33` Next.js routes, `29/29` Playwright + WCAG 2.2 AA CI sweep).

> **Paper Trading Only:** QuantEdge never places real-money orders or connects to live brokerage execution endpoints. Licensed live exchange feeds (`nse_official`, `bse_official`, `truedata`) require authorized subscriptions configured via `.env` and never silently fall back to simulated prices.

---

## Highlights (Full 7-Day Free Production Sprint Complete)

- **Self-Hosted Auth & RBAC ($0):** Python stdlib `hashlib.scrypt` password hashing, RFC 7519 HS256 JWT access tokens, `HttpOnly` rotating SHA-256 refresh sessions, password change & active session revocation UI (`/settings`), sliding-window `429` rate limiting, OWASP headers, CSRF `Origin`/`Referer` policy, and server-side RBAC + multi-workspace isolation.
- **Database & Migrations:** 21 SQLAlchemy ORM models with Alembic migrations (`0001_initial_schema`, `0002_timescaledb_hypertable` with automatic SQLite / plain-PostgreSQL fallback) and `/api/v1/health` readiness reporting.
- **Legal Free Indian Market Data:** Official NSE/BSE public EOD Bhavcopy CSV importer (`nse_udiff`, `bse_udiff`, `nse_legacy`, `bse_legacy` with strict NSE/BSE identity separation), real `29 Dec 2026` **NSE Market Pulse** snapshot (`54` 52W highs, `263` 52W lows, `20` top gainers, `20` top losers, breadth analytics & self-service CSV uploader at `/data-sources#nse-pulse-upload`, live on `/command-center` and `/markets#nse-pulse`), reusable split/bonus corporate-action adjuster, static `Asia/Kolkata` NSE/BSE holiday calendar (2025–2027) & `09:15–15:30 IST` session gate, plus pre-loaded split-adjusted Kaggle NIFTY 50 daily history (`19,770` bars).
- **Quant, Options & Backtesting Engine:** 30/30 operational algorithms (including Black-Scholes-Merton Greeks, IV solver, option chain/PCR/Max Pain, Engle-Granger cointegration), 14/14 runnable strategies, event-driven next-bar-open backtester (IS/OOS, walk-forward, Monte Carlo), 2-leg pairs backtester, and hardened Python strategy sandbox (`pandas`/`numpy`/`math` allowlist, dunder/frame escape guard, optional ephemeral Docker/Podman container isolation).
- **Autonomous Paper Trading & Accounting:** ₹10,00,000 simulated account, `MARKET`/`LIMIT`/`STOP`/`STOP_LIMIT` orders, pre-trade risk limits & Kill Switch, immutable Indian statutory-cost ledger, downloadable CSV ledger & trade statements, and an autonomous background paper worker with optional Redis OSS distributed locking (`worker.py` / `worker_cli.py`).
- **Modern UX & Financial Visualizations:** 31 Next.js App Router pages, 3 Experience Modes (Beginner / Intermediate / Advanced), WCAG 2.2 AA design system, interactive Candlestick + Volume + SMA 20/EMA 50 chart (`/markets`), Trade Return Distribution & Per-Trade Net P&L charts (`/backtesting`), zoomable Equity Curve (`₹`/`%` + Active Alpha), smooth scrolling + smart auto-fill presets, and context-aware `/guide`.
- **Observability, CI & Hardened Packaging:** Structured JSON access logs, `X-Request-Id` / `X-Response-Time-Ms` headers, Prometheus `GET /metrics`, pre-provisioned **Prometheus OSS + Grafana OSS** overlay (`docker-compose.monitoring.yml`), free GitHub Actions CI (Pytest, Alembic, Typecheck, ESLint, Next Build, **27-route** Playwright + axe-core WCAG 2.2 AA, Compose check), and multi-stage **non-root** Dockerfiles with `HEALTHCHECK` probes.

---

## Monorepo Structure

```text
QuantEdge/
├── .github/workflows/ci.yml   # Free GitHub Actions CI (backend, frontend, E2E/WCAG, Docker)
├── frontend/                  # Next.js 16 + TypeScript + Tailwind v4 + shadcn/ui + Recharts + TanStack Table
│   ├── e2e/smoke.spec.ts      # Playwright + @axe-core/playwright WCAG 2.2 AA smoke tests
│   └── src/                   # 31 routes, institutional charts, smart auto-fill UX & API client
├── backend/                   # Python 3.11 + FastAPI + SQLAlchemy + Alembic + NumPy + Pandas + SciPy
│   ├── alembic/               # 0001_initial_schema + 0002_timescaledb_hypertable migrations
│   ├── app/                   # accounting, api, backtesting, core, execution, iam, indicators, market_data, options, risk, strategies
│   └── tests/                 # 42-test Pytest suite (core, v2, full-demo, Days 1–7, NSE Pulse)
├── docs/                      # Architecture, design system, roadmap & $0 deployment docs
├── infrastructure/            # Non-root Dockerfiles & Prometheus/Grafana OSS provisioning
├── scripts/                   # generate_prod_env.py, ingest_kaggle_nifty50.py
├── docker-compose.yml         # Local dev stack (TimescaleDB + Redis + Backend + Frontend)
├── docker-compose.monitoring.yml # Free Prometheus OSS + Grafana OSS overlay (9090 / 3001)
├── docker-compose.prod.yml    # Hardened prod overlay (+ dedicated quantedge-worker)
└── .env.example               # Environment template (never commit .env or .env.production)
```

---

## Quick Start (Local Development)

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
- Prometheus Metrics: `http://localhost:8000/metrics`
- Tests: `pytest -v`

### 2. Frontend (Next.js)
```bash
cd frontend
pnpm install
pnpm dev
```
- App: `http://localhost:3000` (Sign in at `/login` with `vishnu@quantedge.demo` / `QuantEdge@2026`, or create an isolated ₹10L workspace).

### 3. Production Docker Compose & Free Monitoring ($0 Stack)
```bash
python scripts/generate_prod_env.py --origin https://app.yourdomain.com
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.production up -d --build
# Optional free Prometheus OSS (9090) + Grafana OSS (3001) dashboards:
docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up -d
```

---

## Key Documentation

- **$0 Production Deployment:** [docs/DEPLOYMENT_FREE.md](docs/DEPLOYMENT_FREE.md)
- **Completed 7-Day Roadmap:** [docs/ONE_WEEK_PRODUCTION_ROADMAP.md](docs/ONE_WEEK_PRODUCTION_ROADMAP.md)
- **Design System & WCAG 2.2 AA Audit:** `docs/design/`
- **Requirements & Architecture:** `docs/requirements/`, `docs/architecture/`, `docs/research/`, `docs/api/`
