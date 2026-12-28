# QuantEdge — Software Requirements Specification (SRS)

## 1. Functional Requirements
- **FR-01 Market Data Abstraction:** Common `MarketDataProvider` interface implementing `get_instruments`, `get_quotes`, `get_historical_ohlcv`, `get_intraday_data`, `get_indices`, `get_market_status`, and `get_corporate_actions`.
- **FR-02 No Silent Fallback:** Unconfigured licensed providers (`nse_official`, `bse_official`, `truedata`) MUST return HTTP `503 DATA_UNAVAILABLE` rather than silently substituting simulated prices.
- **FR-03 Accounting Integrity:** Every paper trade MUST update cash, position weighted-average entry, gross realized P&L, and itemized Indian statutory costs atomically so `Total Equity == Initial Capital + Realized P&L + Unrealized P&L - Total Trading Costs` reconciles within ₹0.05.
- **FR-04 Zero Look-Ahead Backtesting:** Signals computed at bar `t` close MUST execute at bar `t+1` open + slippage.
- **FR-05 Pre-Trade Risk Enforcement:** Kill switch, daily loss limit, cash availability, max open positions, and max exposure MUST execute before any simulated fill.

## 2. Non-Functional Requirements
- **Precision:** Financial balances stored using `NUMERIC(18, 2)` / `NUMERIC(18, 4)` and Python `Decimal`.
- **Security:** Provider credentials loaded solely from environment variables (`.env`), never committed or exposed to frontend code.
- **Auditability:** Immutable `ledger_entries` and `paper_executions` tables; duplicate order protection via `idempotency_key`.
- **Timezone & Currency:** Default `Asia/Kolkata` and `INR`.
