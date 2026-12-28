# QuantEdge — Market Data Source Status

| Provider ID | Classification | Status | Notes |
| --- | --- | --- | --- |
| `nse_official` | `END_OF_DAY` / `HISTORICAL` | **UNSUBSCRIBED (503)** | Requires licensed `NSE_AUTHORIZED_API_KEY` in `.env`. Never scrapes `nseindia.com`. |
| `bse_official` | `DELAYED` / `END_OF_DAY` | **UNSUBSCRIBED (503)** | Requires licensed `BSE_AUTHORIZED_API_KEY` in `.env`. Uses distinct BSE scrip codes (`BSE:500325`). |
| `truedata` | `LIVE` / `DELAYED` | **UNSUBSCRIBED (503)** | Requires commercial `TRUEDATA_API_KEY` in `.env`. |
| `csv_imported` | `IMPORTED` | **OPERATIONAL** | Upload validated OHLCV CSVs (`timestamp,open,high,low,close,volume`) via `/data-sources`. |
| `quantedge_sample` | `SIMULATED` | **OPERATIONAL (DEMO)** | Deterministic sample NSE/BSE dataset (`2024-01-01` to `2026-12-28`, 15 NSE equities, 5 BSE equities, 6 Indian indices) explicitly tagged `SAMPLE_DATASET`. |

**Strict Safety Rule:** Licensed providers never silently fall back to `quantedge_sample`.
