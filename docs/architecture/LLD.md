# QuantEdge — Low-Level Design (LLD)

## 1. Backend Module Map
| Module | Responsibility | Key Files |
| --- | --- | --- |
| Core | Env settings, SQLAlchemy engine & sessions | `backend/app/core/config.py`, `database.py` |
| Models | 10 relational ORM tables with constraints | `backend/app/models/entities.py` |
| Market Data | ABC interface, licensed stubs, CSV importer, sample dataset | `backend/app/market_data/*.py` |
| Accounting | Indian cost model (brokerage, STT, NSE/BSE txn, SEBI, GST, stamp) & ledger | `backend/app/accounting/costs.py`, `ledger.py` |
| Indicators | Causal `sma`, `ema`, `rsi`, `bollinger_bands`, `macd`, `donchian_channels`, `atr` | `backend/app/indicators/technical.py` |
| Strategies | 5 strategies, visual rule interpreter, lifecycle transition validator | `backend/app/strategies/engine.py` |
| Backtesting | Chronological simulator, metrics, IS/OOS, walk-forward, sensitivity, Monte Carlo | `backend/app/backtesting/engine.py` |
| Risk | Pre-trade checks, daily loss tracker, kill switch, VaR/CVaR/correlation | `backend/app/risk/manager.py` |
| Paper Execution | Order placement, modify/cancel, partial fills, strategy evaluation cycle | `backend/app/execution/paper_engine.py` |
| API | REST v1 endpoints & Pydantic validation schemas | `backend/app/api/router.py`, `main.py` |

## 2. Frontend Module Map
- `frontend/src/lib/api-client.ts` — Typed REST client with structured `ApiError` handling.
- `frontend/src/app/(dashboard)/*` — 19 route modules sharing the persistent `AppSidebar` + `AppHeader` shell.
- `frontend/src/components/charts/*` & `tables/*` — Reusable Recharts & TanStack Table v8 visualizers.
