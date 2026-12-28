# QuantEdge — Market Data Architecture

## 1. Compliance Principles
- **Zero Scraping:** QuantEdge never scrapes `nseindia.com` or `bseindia.com` undocumented endpoints.
- **No Silent Fallback:** When a licensed provider (`nse_official`, `bse_official`, `truedata`) lacks credentials in `.env`, the API returns HTTP `503 DATA_UNAVAILABLE` with official licensing documentation links rather than silently substituting simulated data.
- **Strict Exchange Isolation:** NSE symbols (`NSE:RELIANCE`) and BSE scrip codes (`BSE:500325`) are distinct instrument IDs and are never conflated.

## 2. `MarketDataProvider` Interface (`backend/app/market_data/base.py`)
All adapters implement:
`get_instruments`, `get_quotes`, `get_historical_ohlcv`, `get_intraday_data`, `get_indices`, `get_market_status`, `get_corporate_actions`.

## 3. Registered Adapters
| Provider ID | Source Type | Credentials Required | Notes |
| --- | --- | --- | --- |
| `nse_official` | `END_OF_DAY` / `HISTORICAL` | `NSE_AUTHORIZED_API_KEY` | Official NSE Data & Analytics licensing required |
| `bse_official` | `DELAYED` / `END_OF_DAY` | `BSE_AUTHORIZED_API_KEY` | Official BSE Market Data licensing required |
| `truedata` | `LIVE` / `DELAYED` | `TRUEDATA_API_KEY` | Commercial TrueData subscription required |
| `csv_imported` | `IMPORTED` | None | Validated OHLCV CSV ingestion into `historical_candles` |
| `quantedge_sample` | `SIMULATED` | None | Clearly labelled `SAMPLE_DATASET` for local dev & pytest |

## 4. Provenance Fields
Every OHLCV bar preserves: `exchange`, `instrument_id`, `symbol`, `timestamp`, `open`, `high`, `low`, `close`, `volume`, `data_provider`, `data_frequency`, `data_source_type`, `delay_seconds`, `retrieved_at`, and `quality_status`.
