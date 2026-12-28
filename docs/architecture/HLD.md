# QuantEdge — High-Level Design (HLD)

## 1. System Architecture
QuantEdge is structured as a cleanly separated monorepo:
- **`frontend/` (Next.js 16 + TypeScript + Tailwind v4 + shadcn/ui + Recharts + TanStack Table):** Institutional dark UI communicating with the backend over REST JSON (`NEXT_PUBLIC_API_BASE_URL`).
- **`backend/` (Python 3.11 + FastAPI + Pydantic + SQLAlchemy + NumPy + Pandas + SciPy):** Modular domain services:
  - `market_data/` — Provider-independent adapters (NSE, BSE, TrueData, CSV Importer, Sample Dataset)
  - `indicators/` & `strategies/` — Causal numerical indicators, 5 built-in strategies, visual rule evaluator, lifecycle state machine
  - `backtesting/` — Event-driven chronological simulator + IS/OOS + walk-forward + Monte Carlo
  - `execution/` — Simulated paper trading engine with idempotency and fill rules
  - `accounting/` — Date-aware Indian equity cost calculator and transactional ledger
  - `risk/` — Pre-trade risk guardrails, kill switch, and portfolio VaR/CVaR/correlation analytics
- **`infrastructure/docker/` & `docker-compose.yml`:** PostgreSQL/TimescaleDB + Redis + Backend + Frontend containerized deployment (with automatic local SQLite fallback when `DATABASE_URL` is local).

## 2. Data Flow
1. Market data enters via `MarketDataProvider` adapters or validated CSV upload, carrying explicit provenance metadata.
2. Backtesting reads historical OHLCV bars, runs causal signal generation and chronological next-bar-open execution, and persists experiment summaries to `backtest_runs`.
3. Paper trading validates pre-trade risk, simulates fills, writes `paper_orders`, `paper_executions`, `paper_positions`, and immutable `ledger_entries` in a single DB transaction.
