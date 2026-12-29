# QuantEdge — Known Limitations & Implementation Matrix

## Fully Implemented & Verified
- Event-driven chronological Python backtester (`next-bar-open` fills, Indian statutory costs, IS/OOS 70/30, 3-fold walk-forward, parameter sensitivity, 300-run Monte Carlo, overfitting warnings)
- Multi-asset portfolio backtester & 3-strategy ensemble on ₹10,00,000 capital
- ₹10,00,000 simulated paper trading account with immutable accounting ledger, reconciliation check, kill switch, idempotency protection, deterministic demo seeder, and confirmed reset
- 25 operational causal technical indicators & statistical methods
- 5 operational quantitative strategies + visual rule engine + strict lifecycle state machine
- Server-side multi-workspace RBAC enforced across **all v1 and v2 API endpoints** (8 roles, 17 permissions, user suspension, workspace-scoped audit logs)
- Multi-workspace tenant isolation for simulated ₹10,00,000 paper accounts, positions, orders, ledger, strategies, backtest runs, and journal entries
- Mark-to-market position revaluation & on-demand `LIMIT`/`STOP`/`STOP_LIMIT` open order matcher (`POST /api/v1/paper/match-orders`)
- Multi-day intraday sample bar generation (`5m`, `15m`, `1h`) supporting intraday backtesting
- Split/bonus-adjusted authentic Kaggle NSE NIFTY 50 ingestion (`kaggle:rohanrao/nifty50-stock-market-data`, 19,770 bars, `2016-01-01` → `2021-04-30`)
- Validated CSV historical dataset importer
- Python AST static security validator & strategy version control

## Simulated / Demonstration Scope
- Paper trading fills use reference prices + configurable slippage (no live brokerage execution).
- Order matching is triggered on-demand via `Match Open Orders` / `POST /api/v1/paper/match-orders` rather than a continuous background tick-streaming worker.
- Demo persona switching uses `X-User-Id` / `X-Workspace-Id` headers (production JWT/OAuth password auth is planned for Phase 3).
- Default market quotes use `quantedge_sample` (`SIMULATED / SAMPLE_DATASET`) until licensed NSE/BSE/TrueData keys are added or CSVs are imported.
- Secondary Phase-1 demo pages (`/markets`, `/watchlists`, `/performance`, `/research`, `/integrations`, `/notifications`, `/settings`) still use local mock/UI state; core trading/research pages (`/command-center`, `/portfolio`, `/positions`, `/orders`, `/risk`, `/execution`, `/strategies`, `/strategy-lab`, `/backtesting`, `/experiments`, `/journal`, `/data-sources`, `/algorithms`, `/marketplace`, `/optimizer`, `/python-workspace`, `/developer-api`, `/admin/roles`) are wired directly to FastAPI.

## Explicitly Planned (Not Marked Operational)
- Live licensed NSE / BSE / TrueData streaming WebSockets
- Options Greeks, F&O margin/expiry settlement, and Options strategy execution (Iron Condor, Covered Call, Bull Call Spread)
- Isolated container worker execution for arbitrary user-submitted Python code
- Production PostgreSQL/TimescaleDB + Redis deployment (Docker Compose configs included and ready)
