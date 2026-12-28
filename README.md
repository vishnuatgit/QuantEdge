# QuantEdge

**Think Quantitatively. Trade Systematically.**

QuantEdge is an India-first (NSE & BSE) quantitative trading research, event-driven backtesting, and simulated **₹10,00,000 INR** paper-trading platform (`Asia/Kolkata`).

> **Paper Trading Only:** QuantEdge never places real-money orders or connects to live brokerage execution endpoints. Licensed exchange feeds (`nse_official`, `bse_official`, `truedata`) require authorized subscriptions configured via `.env` and never silently fall back to simulated prices.

---

## Monorepo Structure

```text
QuantEdge/
├── frontend/                  # Next.js 16 + TypeScript + Tailwind v4 + shadcn/ui + Recharts + TanStack Table
│   └── src/
│       ├── app/(dashboard)/   # 19 interactive modules (Command Center -> Developer API)
│       ├── components/        # Persistent shell, financial charts, sortable tables, UI primitives
│       └── lib/api-client.ts  # Typed REST client for FastAPI backend
├── backend/                   # Python 3.11 + FastAPI + SQLAlchemy + NumPy + Pandas + SciPy
│   ├── app/
│   │   ├── accounting/        # Indian equity statutory cost calculator + transactional ledger
│   │   ├── api/               # /api/v1/* REST endpoints + OpenAPI/Swagger
│   │   ├── backtesting/       # Event-driven next-bar-open simulator + IS/OOS + walk-forward + Monte Carlo
│   │   ├── core/              # Env-based config + SQLAlchemy DB (PostgreSQL/TimescaleDB or local SQLite)
│   │   ├── execution/         # Simulated paper trading engine (MARKET/LIMIT/STOP, idempotency, kill switch)
│   │   ├── indicators/        # Causal SMA, EMA, RSI, Bollinger Bands, MACD, Donchian, ATR
│   │   ├── market_data/       # MarketDataProvider ABC + NSE/BSE/TrueData/CSV/Sample adapters
│   │   ├── models/            # 10 relational ORM models with strict Decimal precision
│   │   ├── risk/              # Pre-trade risk limits + portfolio VaR, CVaR & correlation matrix
│   │   └── strategies/        # 5 working strategies + visual rule engine + lifecycle state machine
│   └── tests/                 # End-to-end Pytest integration & accounting suite
├── docs/                      # 13 synchronized engineering specs (BRD, PRD, SRS, HLD, LLD, etc.)
├── infrastructure/docker/     # Backend & Frontend Dockerfiles
├── docker-compose.yml         # TimescaleDB + Redis + FastAPI + Next.js stack
└── .env.example               # Environment variable template (never commit .env)
```

---

## Quick Start (Local Development)

### 1. Start the Python Backend (FastAPI)
```bash
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1   # Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
- OpenAPI Swagger Docs: `http://localhost:8000/docs`
- Run test suite: `pytest -v`

### 2. Start the Frontend (Next.js)
```bash
cd frontend
pnpm install
pnpm dev
```
- Open `http://localhost:3000` (redirects to `/command-center`).

### 3. Docker Compose (PostgreSQL/TimescaleDB + Redis + Full Stack)
```bash
docker compose up --build
```

---

## Documentation Suite (`docs/`)

- Requirements: [BRD.md](docs/requirements/BRD.md), [PRD.md](docs/requirements/PRD.md), [SRS.md](docs/requirements/SRS.md)
- Architecture: [HLD.md](docs/architecture/HLD.md), [LLD.md](docs/architecture/LLD.md), [DATABASE_SCHEMA.md](docs/architecture/DATABASE_SCHEMA.md), [MARKET_DATA_ARCHITECTURE.md](docs/architecture/MARKET_DATA_ARCHITECTURE.md), [PAPER_TRADING_ENGINE.md](docs/architecture/PAPER_TRADING_ENGINE.md), [RISK_MANAGEMENT.md](docs/architecture/RISK_MANAGEMENT.md)
- Research & API: [BACKTESTING_ENGINE.md](docs/research/BACKTESTING_ENGINE.md), [API_SPECIFICATION.md](docs/api/API_SPECIFICATION.md)
- QA & Ops: [TEST_PLAN.md](docs/TEST_PLAN.md), [DEPLOYMENT.md](docs/DEPLOYMENT.md)
