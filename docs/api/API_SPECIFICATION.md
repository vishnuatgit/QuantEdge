# QuantEdge — API Specification (`/api/v1`)

Interactive OpenAPI/Swagger documentation is served live at `http://localhost:8000/docs` when the FastAPI backend is running.

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/v1/health` | Service status, INR currency, `Asia/Kolkata` timezone, `SIMULATED_PAPER_ONLY`. |
| `GET` | `/api/v1/market-data/providers` | List all registered adapters (`nse_official`, `bse_official`, `truedata`, `csv_imported`, `quantedge_sample`) and subscription state. |
| `GET` | `/api/v1/market-data/status` | IST NSE/BSE equity market session schedule status. |
| `GET` | `/api/v1/market-data/instruments` | Filterable NSE/BSE instrument master (`exchange`, `instrument_type`, `q`). |
| `GET` | `/api/v1/market-data/quotes` | Snapshot quotes with full provenance; returns `503 DATA_UNAVAILABLE` if licensed provider unconfigured. |
| `GET` | `/api/v1/market-data/indices` | Indian index quotes (`NIFTY 50`, `NIFTY BANK`, `NIFTY IT`, `NIFTY NEXT 50`, `SENSEX`, `BANKEX`). |
| `GET` | `/api/v1/market-data/historical` | OHLCV bars (`1d`, `1h`, `15m`, `5m`, etc.) with `data_source_type` and `quality_status`. |
| `POST` | `/api/v1/market-data/import-csv` | Multipart CSV upload validated for OHLC integrity and stored as `IMPORTED`. |
| `GET / POST` | `/api/v1/strategies` | List or create strategies. |
| `PATCH` | `/api/v1/strategies/{id}/lifecycle` | Transition strategy through strict lifecycle state machine. |
| `POST` | `/api/v1/backtests/run` | Execute event-driven Python backtest + IS/OOS + walk-forward + Monte Carlo; persists experiment. |
| `GET` | `/api/v1/backtests` | List persisted backtest experiments. |
| `GET` | `/api/v1/paper/account` | ₹10,00,000 paper account valuation + ledger reconciliation report. |
| `GET` | `/api/v1/paper/ledger` | Immutable accounting ledger entries with itemized Indian cost breakdowns. |
| `GET` | `/api/v1/paper/positions` | Open simulated paper positions. |
| `GET / POST` | `/api/v1/paper/orders` | List or place simulated `MARKET`, `LIMIT`, `STOP`, `STOP_LIMIT` orders. |
| `PATCH / DELETE` | `/api/v1/paper/orders/{id}` | Modify or cancel open simulated orders. |
| `GET` | `/api/v1/paper/executions` | Simulated fill audit log. |
| `POST` | `/api/v1/paper/evaluate-strategies` | Run one evaluation cycle for strategies in `paper_trading` status. |
| `GET` | `/api/v1/risk/analytics` | Portfolio VaR (95%), CVaR (95%), volatility, drawdown, HHI, and correlation matrix. |
| `PATCH` | `/api/v1/risk/config` | Update risk limits or toggle emergency kill switch. |
| `GET / POST` | `/api/v1/journal` | List or create persisted trading journal entries. |
