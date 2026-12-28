"""Provider-independent MarketDataProvider interface and strict data provenance types."""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime, timezone
from decimal import Decimal
from enum import Enum


class DataSourceType(str, Enum):
    LIVE = "LIVE"
    DELAYED = "DELAYED"
    HISTORICAL = "HISTORICAL"
    END_OF_DAY = "END_OF_DAY"
    IMPORTED = "IMPORTED"
    SIMULATED = "SIMULATED"


class DataQualityStatus(str, Enum):
    VERIFIED = "VERIFIED"
    SAMPLE_DATASET = "SAMPLE_DATASET"
    STALE = "STALE"
    UNAVAILABLE = "UNAVAILABLE"


class DataUnavailableError(RuntimeError):
    """Raised when a requested provider cannot supply data (never silently falls back)."""

    def __init__(self, provider: str, reason: str, docs_url: str | None = None):
        self.provider = provider
        self.reason = reason
        self.docs_url = docs_url
        super().__init__(f"[{provider}] {reason}")


@dataclass(frozen=True)
class InstrumentSpec:
    id: str  # Exchange-qualified ID, e.g. NSE:RELIANCE or BSE:500325
    exchange: str
    symbol: str
    exchange_token: str
    name: str
    instrument_type: str = "EQUITY"
    sector: str = "Broad Market"
    currency: str = "INR"
    isin: str | None = None
    lot_size: int = 1
    tick_size: Decimal = Decimal("0.05")
    underlying: str | None = None
    expiry: str | None = None
    strike: Decimal | None = None
    option_type: str | None = None


@dataclass(frozen=True)
class OHLCVBar:
    exchange: str
    instrument_id: str
    symbol: str
    timestamp: datetime
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    volume: int
    data_provider: str
    data_frequency: str
    data_source_type: DataSourceType
    delay_seconds: int = 0
    retrieved_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    quality_status: DataQualityStatus = DataQualityStatus.VERIFIED

    def to_dict(self) -> dict:
        return {
            "exchange": self.exchange,
            "instrument_id": self.instrument_id,
            "symbol": self.symbol,
            "timestamp": self.timestamp.isoformat(),
            "open": float(self.open),
            "high": float(self.high),
            "low": float(self.low),
            "close": float(self.close),
            "volume": self.volume,
            "data_provider": self.data_provider,
            "data_frequency": self.data_frequency,
            "data_source_type": self.data_source_type.value,
            "delay_seconds": self.delay_seconds,
            "retrieved_at": self.retrieved_at.isoformat(),
            "quality_status": self.quality_status.value,
        }


@dataclass(frozen=True)
class QuoteSnapshot:
    exchange: str
    instrument_id: str
    symbol: str
    last_price: Decimal
    prev_close: Decimal
    change: Decimal
    change_pct: float
    open: Decimal
    high: Decimal
    low: Decimal
    volume: int
    timestamp: datetime
    data_provider: str
    data_source_type: DataSourceType
    delay_seconds: int
    retrieved_at: datetime
    quality_status: DataQualityStatus

    def to_dict(self) -> dict:
        return {
            "exchange": self.exchange,
            "instrument_id": self.instrument_id,
            "symbol": self.symbol,
            "last_price": float(self.last_price),
            "prev_close": float(self.prev_close),
            "change": float(self.change),
            "change_pct": self.change_pct,
            "open": float(self.open),
            "high": float(self.high),
            "low": float(self.low),
            "volume": self.volume,
            "timestamp": self.timestamp.isoformat(),
            "data_provider": self.data_provider,
            "data_source_type": self.data_source_type.value,
            "delay_seconds": self.delay_seconds,
            "retrieved_at": self.retrieved_at.isoformat(),
            "quality_status": self.quality_status.value,
        }


@dataclass(frozen=True)
class ProviderMetadata:
    id: str
    name: str
    configured: bool
    requires_subscription: bool
    supported_exchanges: list[str]
    supported_frequencies: list[str]
    source_type: DataSourceType
    docs_url: str
    status_message: str


class MarketDataProvider(ABC):
    """Common provider-independent contract for Indian market data adapters."""

    @property
    @abstractmethod
    def metadata(self) -> ProviderMetadata: ...

    @abstractmethod
    def get_instruments(self, exchange: str | None = None) -> list[InstrumentSpec]: ...

    @abstractmethod
    def get_quotes(self, instrument_ids: list[str]) -> list[QuoteSnapshot]: ...

    @abstractmethod
    def get_historical_ohlcv(
        self,
        instrument_id: str,
        timeframe: str = "1d",
        start_date: str | None = None,
        end_date: str | None = None,
    ) -> list[OHLCVBar]: ...

    @abstractmethod
    def get_intraday_data(
        self,
        instrument_id: str,
        timeframe: str = "5m",
    ) -> list[OHLCVBar]: ...

    @abstractmethod
    def get_indices(self) -> list[QuoteSnapshot]: ...

    @abstractmethod
    def get_market_status(self) -> dict: ...

    @abstractmethod
    def get_corporate_actions(self, instrument_id: str) -> list[dict]: ...
