# QuantEdge

**Think Quantitatively. Trade Systematically.**

[![QuantEdge CI](https://github.com/vishnuatgit/QuantEdge/actions/workflows/ci.yml/badge.svg)](https://github.com/vishnuatgit/QuantEdge/actions/workflows/ci.yml)
![Release](https://img.shields.io/badge/release-v2.1.0-55D6C2?style=flat-square)
![Next.js](https://img.shields.io/badge/Next.js-16.5-0B1220?style=flat-square&logo=nextdotjs)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat-square&logo=fastapi&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11+-3776AB?style=flat-square&logo=python&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Market](https://img.shields.io/badge/Market-NSE%20%C2%B7%20BSE%20%C2%B7%20MCX%20%C2%B7%20INR%20(%E2%82%B9)-7194FF?style=flat-square)

QuantEdge is an **India-first algorithmic trading research, event-driven backtesting, options analytics, and simulated ₹10,00,000 INR paper-trading platform** (`Asia/Kolkata`). It unifies market intelligence, quantitative research, visual and Python strategy development, statistical validation, risk controls, and multi-workspace RBAC inside a single institutional trading terminal.

> [!IMPORTANT]
> **Paper Trading Only & Data Provenance:** QuantEdge never places real-money orders or connects to live brokerage execution endpoints. Every account balance, order, and execution operates strictly in simulated INR (`₹`). Licensed live exchange feeds (`nse_official`, `bse_official`, `truedata`) require authorized subscriptions configured via `.env` and never silently fall back to simulated prices.

---

## Table of Contents

- [Overview](#overview)
- [System Architecture](#system-architecture)
- [Experience Modes & Modules](#experience-modes--modules)
- [Core Capabilities](#core-capabilities)
- [Technology Stack](#technology-stack)
- [Repository Structure](#repository-structure)
- [Quick Start](#quick-start)
- [Deployment](#deployment)
- [API Reference](#api-reference)
- [Testing & Quality Verification](#testing--quality-verification)
- [Disclaimer](#disclaimer)

---

## Overview

QuantEdge serves beginners, systematic traders, software engineers, quantitative researchers, and portfolio managers on a single shared infrastructure:

- **Currency & Timezone:** Strictly denominated in **Indian Rupees (`INR` · `₹`)** with `en-IN` lakh/crore grouping and **`Asia/Kolkata` (IST)** exchange timestamps.
- **Default Simulated Capital:** **`₹10,00,000.00`** isolated paper-trading account per workspace with Indian statutory transaction costs (brokerage, STT, exchange charges, GST, stamp duty).
- **Scale:** `33` Next.js 16 App Router pages, `22` SQLAlchemy ORM models, `3` Alembic migrations, `30` operational algorithms, `14` runnable strategies, `68` Pytest tests, and `29` Playwright E2E checks.
- **Pre-Loaded Historical Data:** `19,770` split-adjusted NIFTY 50 daily OHLCV bars plus official `29 Dec 2026` NSE NIFTY 50 Market Watch (`51` rows), Pre-Open Order Book (`50` rows), 52-Week High/Low, and Top Gainers/Losers CSV snapshots.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["Next.js 16 Trading Terminal (33 Routes)"]
        M1["Visual / No-Code Mode"]
        M2["Hybrid / Systematic Mode"]
        M3["Developer / Quant Mode"]
    end

    subgraph API["FastAPI Backend & Security Layer"]
        GW["REST API (/api/v1/*) + Security Middleware"]
        WS["WebSocket Hub (/api/v1/ws)"]
        AUTH["scrypt + HS256 JWT + TOTP 2FA + RBAC"]
    end

    subgraph Engines["Quantitative & Execution Engines"]
        MD["Market Data Adapters (NSE/BSE CSV, Bhavcopy, Licensed)"]
        BT["Event-Driven Backtester + ML Walk-Forward Lab"]
        OPT["Options Engine (Black-Scholes Greeks & IV Solver)"]
        INT["Quant Intelligence (Regime, Health, Screener, Q&A)"]
        PE["Paper Trading + TWAP/VWAP/ICEBERG + Risk Guardrails"]
        SB["Hardened Python Strategy Sandbox"]
    end

    subgraph Infra["Persistence, Worker & Observability"]
        DB[("PostgreSQL / TimescaleDB / SQLite (22 Models)")]
        REDIS[("Redis Distributed Lock (Optional)")]
        WK["Autonomous Paper Worker"]
        OBS["Prometheus (/metrics) + Grafana"]
    end

    Client -->|"HTTPS + HttpOnly Cookie / Bearer JWT"| GW
    Client -->|"Live Events (order.*, algo.*, risk.*)"| WS
    GW --> AUTH
    GW --> MD
    GW --> BT
    GW --> OPT
    GW --> INT
    GW --> PE
    GW --> SB
    WK --> PE
    WK --> REDIS
    Engines --> DB
    API --> OBS
```

---

## Experience Modes & Modules

Users can switch between three independent experience modes at any time without losing strategy configurations or workspace state. Experience mode is decoupled from RBAC authorization.

| Mode | Audience | Experience Focus |
| :--- | :--- | :--- |
| **Visual / No-Code** | Beginners & Retail Traders | Guided 4-step checklist, prebuilt strategy templates, visual rule builder, plain-English explanations, simplified controls, and interactive `/guide`. |
| **Hybrid / Systematic** | Experienced & Active Traders | Multi-indicator rules, walk-forward optimizer, options terminal, portfolio risk guardrails, watchlists, journal, and strategy lifecycle management. |
| **Developer / Quant** | Engineers & Quant Researchers | Python workspace with AST-validated sandbox, purged ML walk-forward lab, pairs/cointegration research, experiment tracking, API explorer, and full audit logs. |

### Application Routes

| Group | Module | Route | Purpose |
| :--- | :--- | :--- | :--- |
| **Workspace** | Command Center | `/command-center` | Unified `₹10,00,000` paper account, equity curve, NSE Market Pulse, and workflow hub |
| **Workspace** | Markets | `/markets` | NSE, BSE & MCX monitor with Candlestick + Volume + SMA 20 / EMA 50 chart and Pre-Open Book |
| **Workspace** | Quant Intelligence | `/intelligence` | Market regime detector, strategy health monitor, NIFTY 50 screener, and data-grounded Q&A |
| **Workspace** | Watchlists | `/watchlists` | Custom multi-watchlist INR instrument tracker |
| **Strategies** | Marketplace | `/marketplace` | Curated strategy templates with 1-click workspace cloning |
| **Strategies** | Strategy Builder | `/strategy-lab` | Visual & hybrid condition builder with stop-loss, take-profit, and position sizing |
| **Strategies** | Backtesting Studio | `/backtesting` | Event-driven next-bar-open simulator with IS/OOS, walk-forward, and Monte Carlo |
| **Strategies** | Strategy Library | `/strategies` | Strategy registry and lifecycle transitions (`draft` to `paper_trading`) |
| **Strategies** | Parameter Optimizer | `/optimizer` | Walk-forward IS/OOS parameter sweep with overfitting warnings |
| **Strategies** | Algorithm Library | `/algorithms` | Searchable catalogue of `30` operational indicators, statistical models, and Greeks |
| **Strategies** | Options Terminal | `/options` | Strike-wise option chain, ATM straddle expected move, IV solver, and 6-strategy Payoff Lab |
| **Portfolio** | Execution Center | `/execution` | `₹10L` order ticket (`MARKET`/`LIMIT`/`STOP`/`STOP_LIMIT`), `TWAP`/`VWAP`/`ICEBERG`, auto-pilot, live WebSocket stream, and kill switch |
| **Portfolio** | Portfolio Overview | `/portfolio` | Capital allocation, holdings, and Portfolio Allocation Optimizer (Risk Parity, Min Variance, Max Sharpe, Equal Weight) |
| **Portfolio** | Positions & Orders | `/positions`, `/orders` | Open holdings attribution, order blotter, and CSV statement exports |
| **Portfolio** | Risk & Performance | `/risk`, `/performance` | VaR/CVaR, drawdown, correlation matrix, editable guardrails, and attribution charts |
| **Portfolio** | Trading Journal | `/journal` | Post-trade notes, outcomes, tags, and lessons learned |
| **Research** | Datasets & CSV Import | `/data-sources` | Provider status, NSE/BSE Bhavcopy uploader, and 6-feed NSE Market Pulse CSV importer |
| **Research** | Experiments | `/experiments` | Persisted backtest runs with reproducibility metadata |
| **Research** | Research Workspace | `/research` | Factor studies, pairs cointegration analysis, and Purged ML Walk-Forward Lab |
| **Research** | Python Workspace | `/python-workspace` | Custom Python strategy editor, AST validator, and sandbox execution |
| **Research** | API Explorer | `/developer-api` | Live REST endpoint reference, Swagger link, and health diagnostics |
| **System** | Users, Roles & Audit | `/admin/roles` | Multi-workspace RBAC, role permissions, invitations, and SHA-256 hash-chained audit logs |
| **System** | Integrations & Alerts | `/integrations`, `/notifications` | Integration directory and workspace-persisted alert inbox |
| **System** | Settings & Guide | `/settings`, `/guide` | Appearance, locked INR regional config, 2FA/sessions, SEBI readiness panel, and per-screen guide |

---

## Core Capabilities

### Quantitative Research, Backtesting & Machine Learning
- **30 Operational Algorithms & 14 Runnable Strategies** spanning Trend, Momentum, Mean Reversion, Volatility, Volume, Statistical Methods (Engle-Granger cointegration, Z-score pairs trading), and Options Analytics.
- **Event-Driven Chronological Backtester:** Strict next-bar-open fill convention to avoid look-ahead bias, Indian statutory cost modeling, IS/OOS splits, walk-forward validation, Monte Carlo trade-sequence resampling, Trade Return Distribution, and Per-Trade Net P&L charts.
- **Purged Expanding-Window ML Walk-Forward Lab (`/research`):** 7 causal features trained with L2 Logistic Regression (SciPy `L-BFGS-B`) and an embargo purge gap to prevent temporal leakage.
- **Hardened Python Strategy Sandbox:** Restricted `pandas`/`numpy`/`math` allowlist, AST validation against dunder/frame escapes, execution timeouts, memory caps, and optional ephemeral Docker/Podman isolation.

### Options & Portfolio Analytics
- **Analytical Options Terminal (`/options`):** Exact Black-Scholes-Merton pricing, Delta/Gamma/Theta/Vega/Rho, bisection IV solver (`ANALYTICAL_BLACK_SCHOLES`), ATM straddle implied expected move, PCR, Max Pain, and 6-strategy expiry Payoff Lab using the real NSE NIFTY 50 CSV spot (`25,274.85`).
- **Portfolio Allocation Optimizer (`/portfolio`):** Equal Weight, Risk Parity, Minimum Variance, and Maximum Sharpe optimization with configurable max-weight caps and volatility targeting.

### Paper Trading, Execution Algorithms & Risk Engine
- **Order Types & Algos:** `MARKET`, `LIMIT`, `STOP` (SL-M), and `STOP_LIMIT` (SL-L) orders with ±20% circuit-band checks and pre-trade cost/margin preview, plus **`TWAP`**, **`VWAP`**, and **`ICEBERG`** execution algorithm slicing.
- **Real-Time Event Stream (`/api/v1/ws`):** Thread-safe in-process WebSocket hub pushing `order.*`, `algo.executed`, `risk.updated`, and `worker.cycle` events directly to `/execution`.
- **Risk Guardrails & Kill Switch:** Editable persona presets (`Conservative Beginner`, `Balanced Systematic`, `Active Quant`), per-trade risk caps, daily loss thresholds, max open positions/exposure limits, emergency `Cancel All Open`, and global Kill Switch.
- **Immutable Accounting Ledger:** Reconcilable cash, reserved margin, realized/unrealized P&L, Indian statutory charges, and downloadable CSV ledger & trade statements with spreadsheet formula-injection sanitization.
- **Autonomous Background Worker:** Periodically evaluates deployed paper strategies across workspaces with optional Redis distributed locking (`worker.py` / `worker_cli.py`).

### Indian Market Data Infrastructure & Provenance
- **Strict Provenance Tagging:** Every record preserves exchange, symbol, provider, timestamp, and classification (`LIVE`, `DELAYED`, `HISTORICAL`, `END_OF_DAY`, `IMPORTED`, `ANALYTICAL_BLACK_SCHOLES`, `SIMULATED`) with strict NSE/BSE identifier separation.
- **Official Archive Importers:** Auto-detects `NSE UDiFF`, `NSE Legacy CM`, and `BSE Legacy Equity` Bhavcopy CSVs plus an automated ingestion CLI (`scripts/ingest_eod_bhavcopy.py`), reusable split/bonus corporate-action adjuster, and static `Asia/Kolkata` NSE/BSE holiday calendar (2025–2027) with `09:15–15:30 IST` session gate.
- **Official NSE Snapshots (`nse_market_watch`):** Pre-loaded `29 Dec 2026` NIFTY 50 Market Watch, Pre-Open Order Book, 52-Week High/Low, and Top Gainers/Losers CSV datasets with self-service upload on `/data-sources#nse-pulse-upload`.

### Security, Authentication & Multi-Workspace RBAC
- **Password & Token Security:** Python stdlib `hashlib.scrypt` hashing, RFC 7519 HS256 JWT access tokens with `jti` revocation blocklist, rotating `HttpOnly` SHA-256 refresh sessions with reuse detection, and brute-force lockout (`423 Locked`).
- **RFC 6238 TOTP 2FA:** Authenticator-app enrollment with QR provisioning URI and single-use hashed recovery codes (`/auth/2fa/*`).
- **Defense-in-Depth Middleware:** Payload size caps (`413`), CSRF `Origin`/`Referer` enforcement (`403`), tiered sliding-window rate limiting (`429`), OWASP headers (CSP with `ws:`/`wss:`, HSTS in production, COOP, CORP, `nosniff`, `X-Frame-Options: DENY`), and SHA-256 hash-chained tamper-evident audit logs.
- **Multi-Workspace Isolation:** Independent server-side RBAC roles, permissions, accounts, strategies, watchlists, experiments, settings, and audit trails per workspace.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js `16.5.3` (App Router, Turbopack), React `19.3`, TypeScript `5`, Tailwind CSS `4.3`, shadcn/ui, Radix UI, Lucide React, Recharts `3.11`, TanStack Table `8.21`, React Hook Form + Zod, Sonner |
| **Backend** | Python `3.11+`, FastAPI `0.115+`, Uvicorn, Pydantic `2.9+`, SQLAlchemy `2.0+`, Alembic `1.14+`, `psycopg[binary]` `3.2+` |
| **Quantitative Compute** | NumPy `1.26+`, Pandas `2.2+`, SciPy `1.14+` |
| **Database & Coordination** | SQLite (local dev), PostgreSQL `16` / TimescaleDB (`0002_timescaledb_hypertable` auto-fallback), Redis `7` (optional worker lock) |
| **Observability** | Structured JSON access logs (`X-Request-Id`, `X-Response-Time-Ms`), Prometheus `/metrics`, Grafana dashboard provisioning |
| **Quality & Deployment** | Pytest (`68` tests), ESLint `10`, Playwright E2E (`29` routes), GitHub Actions CI, non-root Dockerfiles, Docker Compose, Render Blueprint |

---

## Repository Structure

```text
QuantEdge/
├── .github/workflows/ci.yml        # GitHub Actions CI (Backend, Frontend, E2E, Compose)
├── backend/
│   ├── alembic/                    # Migrations: 0001_initial_schema, 0002_timescaledb_hypertable, 0003_user_mfa
│   ├── app/
│   │   ├── accounting/             # Statutory cost ledger & CSV statement exporters
│   │   ├── api/                    # REST routers (v1, v2, auth, intelligence, ws)
│   │   ├── backtesting/            # Event-driven backtester, pairs & purged ML walk-forward lab
│   │   ├── core/                   # Config, DB URL normalization, observability, security, WS hub
│   │   ├── execution/              # Paper engine, TWAP/VWAP/ICEBERG algos, worker & sandbox
│   │   ├── iam/                    # scrypt/JWT auth, TOTP 2FA, RBAC & hash-chained audit logs
│   │   ├── indicators/             # 30 operational algorithms & technical indicator engine
│   │   ├── intelligence/           # Regime detector, strategy health, screener & Q&A engine
│   │   ├── market_data/            # Provider adapters, Bhavcopy importer, NSE Pulse, calendar
│   │   ├── models/                 # 22 SQLAlchemy ORM entities
│   │   ├── options/                # Black-Scholes Greeks, IV solver, option chain & payoff lab
│   │   ├── risk/                   # Pre-trade guardrails, VaR/CVaR & portfolio optimizer
│   │   └── strategies/             # 14 runnable strategies & lifecycle state machine
│   ├── data/nse_pulse/             # Official 29 Dec 2026 NSE NIFTY 50 & Market Pulse CSV snapshots
│   ├── tests/                      # 68-test Pytest suite
│   ├── alembic.ini
│   └── requirements.txt
├── frontend/
│   ├── e2e/smoke.spec.ts           # Playwright E2E + accessibility checks (29 routes)
│   ├── src/
│   │   ├── app/                    # 33 App Router pages (dashboard routes + /login)
│   │   ├── components/             # Layout, charts, tables, settings, UI primitives
│   │   ├── constants/              # Navigation, app metadata, per-screen guides
│   │   ├── data/                   # INR-only Indian market & derived demo datasets
│   │   ├── hooks/                  # Real-time WebSocket hook (use-quantedge-ws.ts)
│   │   ├── lib/                    # API client (auto host normalization), INR formatters, analytics
│   │   └── types/                  # Strict TypeScript domain models (INR-only)
│   ├── next.config.ts              # Security headers, CSP (ws:/wss: safe) & same-origin /api/v1 rewrites
│   ├── package.json
│   └── vercel.json
├── infrastructure/
│   ├── docker/                     # Non-root backend, frontend & unified single-origin Dockerfiles
│   └── monitoring/                 # Prometheus scrape config & Grafana provisioning
├── scripts/
│   ├── generate_prod_env.py        # Hardened .env.production secret generator
│   ├── ingest_eod_bhavcopy.py      # Automated NSE/BSE EOD Bhavcopy ingestion CLI
│   └── ingest_kaggle_nifty50.py    # Split-adjusted NIFTY 50 historical bar loader
├── docker-compose.yml              # Local stack (TimescaleDB + Redis + Backend + Frontend)
├── docker-compose.prod.yml         # Production overlay (+ dedicated quantedge-worker)
├── docker-compose.monitoring.yml   # Prometheus (9090) + Grafana (3001) overlay
├── render.yaml                     # Full-stack Render.com Blueprint
└── .env.example                    # Environment configuration template
```

---

## Quick Start

### Prerequisites
- **Python** `3.11+`
- **Node.js** `22+` and **pnpm** `12+`
- **Docker** (optional, for PostgreSQL/TimescaleDB, Redis, and Prometheus/Grafana)

### 1. Backend (FastAPI)

```bash
cd backend
python -m venv .venv

# Windows PowerShell
.\.venv\Scripts\Activate.ps1
# Linux / macOS
# source .venv/bin/activate

pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

| Endpoint | URL |
| :--- | :--- |
| Swagger / OpenAPI Docs | `http://localhost:8000/docs` |
| Health & Readiness | `http://localhost:8000/api/v1/health` |
| WebSocket Stream | `ws://localhost:8000/api/v1/ws` |
| Prometheus Metrics | `http://localhost:8000/metrics` |

### 2. Frontend (Next.js)

```bash
cd frontend
pnpm install
pnpm dev
```

Open `http://localhost:3000` — **everything is served under this single link** via Next.js same-origin rewrites:

| Endpoint (Single Link) | URL |
| :--- | :--- |
| Trading Terminal | `http://localhost:3000/command-center` |
| API Health & Readiness | `http://localhost:3000/api/v1/health` |
| Swagger / OpenAPI Docs | `http://localhost:3000/docs` |
| Prometheus Metrics | `http://localhost:3000/metrics` |

Sign in at `/login` using the seeded workspace account (`vishnu@quantedge.demo` / `QuantEdge@2026`), or register a new account to receive an isolated `₹10,00,000` paper-trading workspace.

### 3. Automated EOD Bhavcopy Ingestion (Optional)

```bash
python scripts/ingest_eod_bhavcopy.py --help
```

---

## Deployment

### Docker Compose (Self-Hosted Stack + Monitoring)

```bash
# Generate hardened secrets & .env.production
python scripts/generate_prod_env.py --origin https://app.yourdomain.com

# Launch PostgreSQL/TimescaleDB + Redis + Backend + Worker + Frontend
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.production up -d --build

# Optional Prometheus (9090) + Grafana (3001) observability overlay
docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up -d
```

### Render.com Unified Single-Origin Blueprint

Deploy the entire QuantEdge platform (Next.js frontend, FastAPI `/api/v1/*`, WebSocket `/api/v1/ws`, Swagger `/docs`, and Prometheus `/metrics`) under **one single public URL** alongside PostgreSQL (`quantedge-db`) from [`render.yaml`](render.yaml) and [`infrastructure/docker/unified.Dockerfile`](infrastructure/docker/unified.Dockerfile):

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/vishnuatgit/QuantEdge)

The unified container automatically normalizes `postgres://` / `postgresql://` URLs to `postgresql+psycopg://` for psycopg v3, runs `alembic upgrade head` on startup, proxies frontend/API/WebSocket traffic through Nginx on `$PORT`, and enforces secure `SameSite=Lax` cookies with same-host CSRF validation.

---

## API Reference

All REST routes are mounted under `/api/v1` (except `/metrics`). Interactive OpenAPI documentation is available at `/docs`.

| Domain | Key Endpoints | Description |
| :--- | :--- | :--- |
| **System** | `GET /health`, `GET /metrics` | Readiness, DB revision, INR/IST metadata, Prometheus scrape target |
| **Auth & 2FA** | `POST /auth/{register,login,refresh,logout}`, `GET/POST /auth/sessions/*`, `/auth/2fa/{status,setup,enable,disable}` | `scrypt` + HS256 JWT auth, refresh rotation, session revocation, RFC 6238 TOTP 2FA |
| **Market Data** | `GET /market-data/{providers,instruments,quotes,historical}`, `POST /market-data/import-csv` | Multi-provider adapters, strict provenance, Bhavcopy & CSV ingestion |
| **Strategies & Backtests** | `GET/POST /strategies`, `PATCH /strategies/{id}/lifecycle`, `POST /backtests/run` | Strategy CRUD, lifecycle gate, event-driven backtester & persisted experiments |
| **Research & ML** | `GET /research/pairs-analysis`, `POST /research/{pairs-backtest,optimize,ensemble,ml-walkforward}` | Cointegration pairs, parameter sweeps, purged ML walk-forward lab |
| **Options** | `GET /options/chain`, `POST /options/{greeks,analyze}` | Analytical option chain, Greeks/IV solver, expected move & payoff simulation |
| **Quant Intelligence** | `GET /intelligence/{market-regime,strategy-health}`, `POST /intelligence/ask` | Regime detector, strategy degradation alerts, screener & data-grounded Q&A |
| **Paper Trading & Algos** | `GET /paper/{account,ledger}`, `POST /paper/orders`, `POST /paper/orders/{cancel-all,algo-plan,algo-execute}` | `₹10L` paper execution, `TWAP`/`VWAP`/`ICEBERG`, CSV statements, kill switch |
| **Risk & Portfolio** | `GET/PATCH /risk/{analytics,config}`, `POST /portfolio/optimize` | VaR/CVaR, guardrails, Risk Parity / Min Variance / Max Sharpe optimizer |
| **Real-Time** | `WS /ws` | Live event stream (`order.*`, `algo.executed`, `risk.updated`, `worker.cycle`) |
| **Governance** | `GET /iam/{me,audit-logs}`, `GET /admin/audit-logs/verify`, `GET /compliance/readiness` | Workspace RBAC, tamper-evident hash-chain check & SEBI readiness panel |

---

## Testing & Quality Verification

```bash
# Backend: Alembic migration check + full Pytest suite (68 tests)
cd backend
pytest -v

# Frontend: TypeScript + ESLint + production Next.js build (33 routes)
cd ../frontend
pnpm exec tsc --noEmit
pnpm lint
pnpm build
```

GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs four automated jobs on every push to `main` and pull request:
1. **Backend (Alembic + Pytest)** — clean schema upgrade check and all `68` tests.
2. **Frontend (Typecheck + Lint + Build)** — strict `tsc`, ESLint, and production build of all `33` routes.
3. **E2E Smoke + Accessibility** — Playwright + `@axe-core/playwright` sweep across `29` routes.
4. **Docker Compose Config Check** — validates dev, production, and monitoring Compose manifests.

---

## Disclaimer

QuantEdge is designed strictly for **quantitative research, education, and simulated INR paper trading**. It does not provide investment advice, does not execute real-money trades, and historical backtest or analytical model outputs do not guarantee future performance. Always comply with SEBI regulations and exchange data-licensing agreements when integrating licensed live market feeds or broker APIs.
