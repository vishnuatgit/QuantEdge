# QuantEdge — Complete Demo Status & Scope Boundaries

## 100% Operational in the Live Demo Model
- **All 25 Application Pages Connected to FastAPI** — zero Phase-1 ₹1.41 Cr mock-data split-brain pages remain.
- **All 30/30 Algorithms Operational** — Trend (`SMA`, `EMA`, `WMA`, `HMA`, `VWMA`, `Supertrend`, `ADX`, causal `Ichimoku`), Momentum (`RSI`, `MACD`, `ROC`, `Stochastic`, `CCI`, `Williams %R`), Mean Reversion (`Bollinger Bands`, `Z-Score`, `VWAP Deviation`), Volatility (`ATR`, `Historical Volatility`, `BB Width`, causal `Donchian`), Volume (`OBV`, `VWAP`, `MFI`), Statistical (`Linear Regression`, `Correlation`, `Pairs OLS Spread`, **Engle-Granger Cointegration + ADF + Half-Life**), and Options Analytics (**exact Black-Scholes Greeks + bisection IV + analytical Option Chain/PCR/Max Pain**).
- **All 14/14 Marketplace Strategy Templates Operational** — 11 equity/statistical strategies run through the chronological next-bar-open backtester & walk-forward optimizer; 3 Options strategies (`Iron Condor`, `Covered Call`, `Bull Call Spread`) render interactive Black-Scholes payoff curves, breakevens, margin estimates, and net Greeks.
- **Isolated Subprocess Python Sandbox** (`POST /api/v1/developer/run-python-backtest`) — AST security check + isolated `-I` child Python process + restricted builtins + whitelisted imports (`pandas`, `numpy`, `math`) + 6s timeout + real backtest metrics, equity curve, logs & strategy versioning.
- **2-Leg Market-Neutral Pairs Backtester** (`POST /api/v1/research/pairs-backtest`) inside `/research` with Engle-Granger stationarity diagnostics.
- **Server-Side RBAC & Multi-Workspace Isolation** — enforced on **all v1 and v2 API endpoints**; isolated ₹10,00,000 paper accounts, positions, orders, ledger, strategies, backtests, watchlists, research notes, journal entries, notifications, settings, integrations, and audit logs per workspace.
- **Split/Bonus-Adjusted Historical NSE Dataset** — 19,770 daily bars (`2016-01-01` → `2021-04-30`) ingested from `kaggle:rohanrao/nifty50-stock-market-data`.
- **Mark-to-Market & On-Demand Order Matching** (`POST /api/v1/paper/match-orders`) for `LIMIT`/`STOP`/`STOP_LIMIT` paper orders.

## Honest Production Boundaries (See `docs/ONE_MONTH_PRODUCTION_ROADMAP.md`)
- Paper trading never places real-money brokerage orders.
- Market quotes default to `quantedge_sample` (`SIMULATED`) or split-adjusted Kaggle NSE (`IMPORTED`); live licensed NSE/BSE/TrueData feeds return `503 DATA_UNAVAILABLE` until subscribed API keys are configured.
- Options pricing, Greeks, and option-chain OI use an **analytical Black-Scholes model** (`ANALYTICAL_BLACK_SCHOLES`) — not a live exchange F&O feed or SPAN margin engine.
- Demo identity switching uses `X-User-Id` / `X-Workspace-Id` headers rather than production password/JWT/OAuth authentication.
- Arbitrary user Python runs in an isolated local subprocess (`-I` + restricted builtins); multi-tenant cloud production requires containerized workers (gVisor / Firecracker / Docker with cgroups).
