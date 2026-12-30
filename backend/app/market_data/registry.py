"""Central MarketDataProvider registry and instrument master seeder."""

from sqlalchemy.orm import Session

from app.market_data.base import DataUnavailableError, MarketDataProvider, OHLCVBar, ProviderMetadata
from app.market_data.bhavcopy_importer import (
    EOD_BHAVCOPY_PROVIDER_METADATA,
    read_eod_bhavcopy_candles,
)
from app.market_data.csv_adapter import CSV_PROVIDER_METADATA, read_imported_candles
from app.market_data.licensed_adapters import BSEOfficialAdapter, NSEOfficialAdapter, TrueDataAdapter
from app.market_data.nse_pulse import NseMarketWatchSnapshotAdapter
from app.market_data.sample_adapter import INDIAN_INSTRUMENT_CATALOG, SampleHistoricalAdapter
from app.market_data.yahoo_adapter import YahooFinanceAdapter
from app.models.entities import InstrumentModel

_sample_adapter = SampleHistoricalAdapter()
_nse_adapter = NSEOfficialAdapter()
_bse_adapter = BSEOfficialAdapter()
_truedata_adapter = TrueDataAdapter()
_nse_snapshot_adapter = NseMarketWatchSnapshotAdapter()
_yahoo_adapter = YahooFinanceAdapter()

PROVIDERS: dict[str, MarketDataProvider] = {
    "quantedge_sample": _sample_adapter,
    "nse_market_watch": _nse_snapshot_adapter,
    "yahoo_finance": _yahoo_adapter,
    "nse_official": _nse_adapter,
    "bse_official": _bse_adapter,
    "truedata": _truedata_adapter,
}


def list_provider_metadata() -> list[ProviderMetadata]:
    return [
        _nse_snapshot_adapter.metadata,
        _yahoo_adapter.metadata,
        _nse_adapter.metadata,
        _bse_adapter.metadata,
        _truedata_adapter.metadata,
        EOD_BHAVCOPY_PROVIDER_METADATA,
        CSV_PROVIDER_METADATA,
        _sample_adapter.metadata,
    ]


def get_provider(provider_id: str) -> MarketDataProvider:
    if provider_id not in PROVIDERS:
        raise DataUnavailableError(provider_id, f"Unknown market data provider '{provider_id}'.")
    return PROVIDERS[provider_id]


def fetch_historical_bars(
    db: Session,
    provider_id: str,
    instrument_id: str,
    timeframe: str = "1d",
    start_date: str | None = None,
    end_date: str | None = None,
) -> list[OHLCVBar]:
    """
    Fetch historical bars from the explicitly requested provider.
    NEVER silently falls back from a licensed provider to quantedge_sample.
    """
    if provider_id == "csv_imported":
        return read_imported_candles(db, instrument_id, timeframe, start_date, end_date)
    if provider_id == "eod_bhavcopy":
        return read_eod_bhavcopy_candles(db, instrument_id, timeframe, start_date, end_date)
    provider = get_provider(provider_id)
    return provider.get_historical_ohlcv(instrument_id, timeframe, start_date, end_date)


def seed_instruments(db: Session) -> int:
    """Ensure the NSE/BSE instrument master is seeded idempotently."""
    added = 0
    for spec in INDIAN_INSTRUMENT_CATALOG:
        if db.get(InstrumentModel, spec.id) is None:
            db.add(
                InstrumentModel(
                    id=spec.id,
                    exchange=spec.exchange,
                    symbol=spec.symbol,
                    exchange_token=spec.exchange_token,
                    isin=spec.isin,
                    name=spec.name,
                    instrument_type=spec.instrument_type,
                    sector=spec.sector,
                    currency=spec.currency,
                    lot_size=spec.lot_size,
                    tick_size=spec.tick_size,
                    underlying=spec.underlying,
                    expiry=spec.expiry,
                    strike=spec.strike,
                    option_type=spec.option_type,
                    is_active=True,
                )
            )
            added += 1
    if added:
        db.commit()
    return added
