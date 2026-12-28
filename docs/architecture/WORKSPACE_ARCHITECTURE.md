# QuantEdge 2.0 — Strategy Engine, Algorithm Catalogue, Parameter Schema & Workspace Architecture

## 1. Strategy Engine & Lifecycle (`backend/app/strategies/engine.py`)
- Operational strategies: `ema_crossover`, `rsi_mean_reversion`, `bollinger_reversal`, `macd_momentum`, `donchian_breakout`, and `visual_custom`.
- Strict lifecycle state machine: `draft → validated → backtested → approved → paper_trading → paused → archived`.
- Immutable strategy versioning (`strategy_versions` table).
- Python strategies validated statically via AST (`validate_python_strategy_code`) blocking `os`, `sys`, `subprocess`, `socket`, `open`, `eval`, `exec`, and `__import__`.

## 2. Algorithm Catalogue (`backend/app/indicators/catalogue.py`)
- **25 Operational causal indicators & statistical methods:** SMA, EMA, WMA, HMA, VWMA, Supertrend, ADX, RSI, MACD, ROC, Stochastic, CCI, Williams %R, Bollinger Bands, Z-Score, VWAP Deviation, ATR, Historical Volatility, BB Width, Donchian Channel, OBV, VWAP, MFI, Linear Regression Slope, Correlation/Covariance, Pairs OLS Hedge Ratio & Z-Score.
- **Explicitly Planned (Not Executable):** Ichimoku Cloud, Engle-Granger ADF Cointegration, Black-Scholes Greeks, Option Chain PCR, and all Options Strategies (Iron Condor, Covered Call, Bull Call Spread).

## 3. Universal Parameter Schema (`backend/app/strategies/catalogue.py`)
Every operational strategy declares typed parameter metadata (`id`, `display_name`, `description`, `data_type`, `default`, `min`, `max`, `step`, `optimizable`, `warmup_bars`) validated server-side via `POST /api/v1/strategies/validate-parameters`.

## 4. Multi-Workspace Architecture (`backend/app/iam/rbac.py`)
Supports `Personal`, `Research`, `Developer`, and `Team` workspaces. Creating a workspace automatically provisions an isolated ₹10,00,000 simulated paper trading account and logs the event to `audit_logs`.
