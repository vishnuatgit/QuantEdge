# QuantEdge — Known Limitations & Implementation Matrix

## Fully Implemented & Verified
- Event-driven chronological Python backtester (`next-bar-open` fills, Indian statutory costs, IS/OOS 70/30, 3-fold walk-forward, parameter sensitivity, 300-run Monte Carlo, overfitting warnings)
- Multi-asset portfolio backtester & 3-strategy ensemble on ₹10,00,000 capital
- ₹10,00,000 simulated paper trading account with immutable accounting ledger, reconciliation check, kill switch, idempotency protection, deterministic demo seeder, and confirmed reset
- 25 operational causal technical indicators & statistical methods
- 5 operational quantitative strategies + visual rule engine + strict lifecycle state machine
- Server-side multi-workspace RBAC (8 roles, 17 permissions, user suspension, audit logs)
- Validated CSV historical dataset importer
- Python AST static security validator & strategy version control

## Simulated / Demonstration Scope
- Paper trading fills use reference prices + configurable slippage (no live brokerage execution).
- Demo persona switching uses `X-User-Id` / `X-Workspace-Id` headers (production JWT/OAuth password auth is planned for Phase 3).
- Default market quotes use `quantedge_sample` (`SIMULATED / SAMPLE_DATASET`) until licensed NSE/BSE/TrueData keys are added or CSVs are imported.

## Explicitly Planned (Not Marked Operational)
- Live licensed NSE / BSE / TrueData streaming WebSockets
- Options Greeks, F&O margin/expiry settlement, and Options strategy execution (Iron Condor, Covered Call, Bull Call Spread)
- Isolated container worker execution for arbitrary user-submitted Python code
- Production PostgreSQL/TimescaleDB + Redis deployment (Docker Compose configs included and ready)
