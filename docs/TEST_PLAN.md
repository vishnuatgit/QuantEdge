# QuantEdge — Test Plan

## 1. Automated Backend Verification (`backend/tests/test_quantedge.py`)
Executed via `pytest -v` against an isolated in-memory SQLite database:
1. `test_default_10_lakh_account_and_reconciliation` — Verifies ₹10,00,000 INR initialization, default risk limits, and ledger reconciliation.
2. `test_licensed_providers_never_silently_fallback` — Verifies `nse_official`, `bse_official`, and `truedata` return HTTP `503 DATA_UNAVAILABLE` when unsubscribed.
3. `test_nse_bse_instrument_separation_and_provenance` — Verifies distinct NSE/BSE IDs (`NSE:RELIANCE` vs `BSE:500325`) and explicit `SIMULATED / SAMPLE_DATASET` provenance.
4. `test_csv_import_validation_and_ingestion` — Verifies malformed OHLC rows are rejected (`400`) and valid CSV rows ingest cleanly as `IMPORTED`.
5. `test_all_five_strategies_and_backtesting_engine` — Verifies all 5 technical strategies, chronological backtest execution, metrics, IS/OOS, walk-forward, Monte Carlo, and experiment persistence.
6. `test_paper_trading_full_lifecycle_accounting_and_kill_switch` — Verifies BUY/SELL fills, idempotency deduplication, weighted-average entry, statutory cost accounting, exact ledger reconciliation, kill switch rejection, strategy lifecycle transitions (`approved → paper_trading → paused`), risk analytics, and trading journal persistence.

## 2. Frontend Verification (`frontend/`)
- Strict TypeScript check: `pnpm exec tsc --noEmit`
- ESLint check: `pnpm lint`
- Production build & static route prerender verification: `pnpm build`
