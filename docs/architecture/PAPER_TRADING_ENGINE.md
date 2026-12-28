# QuantEdge — Paper Trading Engine (`backend/app/execution/paper_engine.py`)

## 1. Default Account
- Account ID: `QE-PAPER-INR-001`
- Initial Capital: **₹10,00,000.00 INR** (`SIMULATED_PAPER`, `Asia/Kolkata`)
- **Hard Safety Guarantee:** Zero live brokerage order-placement endpoints exist in the codebase.

## 2. Order Types & Lifecycle
- Supported types: `MARKET`, `LIMIT`, `STOP`, `STOP_LIMIT` (NSE/BSE cash equities).
- Lifecycle states: `NEW → OPEN → PARTIALLY_FILLED → FILLED | CANCELLED | REJECTED`.
- Supports order modification (`PATCH`), cancellation (`DELETE`), partial-fill ratio simulation, and duplicate-order protection via `idempotency_key`.
- Rejects impossible limit prices outside a ±20% circuit band around the reference price.

## 3. Accounting & Reconciliation (`backend/app/accounting/ledger.py`)
- Every BUY/SELL fill writes an immutable `ledger_entries` row with itemized Indian equity costs (brokerage capped at ₹20/order, STT, NSE/BSE transaction charge, SEBI turnover fee, 18% GST, stamp duty).
- Gross realized P&L and trading costs are tracked separately to prevent double-counting.
- Reconciliation invariant verified on every account snapshot:
  `Total Equity == Initial Capital + Gross Realized P&L + Unrealized P&L − Total Trading Costs`.
