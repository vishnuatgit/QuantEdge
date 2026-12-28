# QuantEdge — Database Schema

Relational schema managed via SQLAlchemy (`backend/app/models/entities.py`), compatible with **PostgreSQL / TimescaleDB** (Docker/production) and **SQLite** (local development & pytest).

## Tables

1. **`instruments`** — Exchange-qualified primary key (`NSE:RELIANCE`, `BSE:500325`, `NSE:NIFTY50`), unique `(exchange, exchange_token)`, ISIN, instrument type (`EQUITY`, `INDEX`, `STOCK_FUTURE`, `INDEX_FUTURE`, `STOCK_OPTION`, `INDEX_OPTION`), lot size, tick size, and derivative contract metadata (`underlying`, `expiry`, `strike`, `option_type`).
2. **`historical_candles`** — OHLCV bars (`NUMERIC(18,4)`) with full provenance (`data_provider`, `data_source_type`, `delay_seconds`, `retrieved_at`, `quality_status`) and composite unique key `(instrument_id, timeframe, timestamp, data_provider)`. Hypertable-ready on `timestamp` for TimescaleDB.
3. **`paper_accounts`** — Default `QE-PAPER-INR-001` initialized at `₹10,00,000.00`, storing `available_cash`, `reserved_capital`, `realized_pnl`, `total_trading_costs`, `peak_equity`, configurable risk limits, and `kill_switch_active`.
4. **`ledger_entries`** — Append-only accounting ledger (`INITIAL_DEPOSIT`, `BUY_FILL`, `SELL_FILL`) recording `cash_delta`, `realized_pnl_delta`, `cost_delta`, `cash_balance_after`, and JSON `cost_breakdown`.
5. **`paper_positions`** — Open positions keyed uniquely on `(account_id, instrument_id)` with `quantity`, `avg_entry_price`, `last_price`, `realized_pnl`, and `strategy_id`.
6. **`paper_orders`** — Order lifecycle (`NEW`, `OPEN`, `PARTIALLY_FILLED`, `FILLED`, `CANCELLED`, `REJECTED`), `order_type`, `limit_price`, `stop_price`, `avg_fill_price`, `rejection_reason`, and unique `idempotency_key`.
7. **`paper_executions`** — Fill audit trail linked to `paper_orders` with `fill_price`, `reference_price`, `slippage_bps`, `total_cost`, `cost_breakdown`, and `realized_pnl`.
8. **`strategies`** — Strategy definitions, JSON parameters/entry/exit rules, Python code field, risk sizing parameters, session boundaries, and `lifecycle_status`.
9. **`backtest_runs`** — Persisted experiment tracking records storing config, metrics, validation summaries, warnings, and data provenance.
10. **`journal_entries`** — Trade journal post-mortems, tags, notes, lessons learned, and execution ratings.
