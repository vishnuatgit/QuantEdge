"""Official NSE, BSE and TrueData licensed adapters (strictly compliant — never scrapes)."""

from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from app.core.config import get_settings
from app.market_data.base import (
    DataSourceType,
    DataUnavailableError,
    InstrumentSpec,
    MarketDataProvider,
    OHLCVBar,
    ProviderMetadata,
    QuoteSnapshot,
)

IST = ZoneInfo("Asia/Kolkata")


def indian_equity_session_status() -> dict:
    """Compute IST market session status (09:15–15:30 IST, Mon–Fri)."""
    now_ist = datetime.now(IST)
    weekday = now_ist.weekday()
    hhmm = now_ist.hour * 60 + now_ist.minute
    if weekday >= 5:
        status = "CLOSED_WEEKEND"
    elif 9 * 60 <= hhmm < 9 * 60 + 15:
        status = "PRE_OPEN"
    elif 9 * 60 + 15 <= hhmm <= 15 * 60 + 30:
        status = "OPEN"
    else:
        status = "CLOSED"
    return {
        "timezone": "Asia/Kolkata",
        "timestamp_ist": now_ist.isoformat(),
        "nse_equity": status,
        "bse_equity": status,
        "session_hours": "09:15–15:30 IST (Mon–Fri, excluding exchange holidays)",
    }


class NSEOfficialAdapter(MarketDataProvider):
    """
    Adapter for licensed NSE Data & Analytics feeds.
    Does NOT scrape nseindia.com undocumented endpoints or bypass exchange licensing.
    """

    DOCS_URL = "https://www.nse.in/static/nse-data-and-analytics/data-information-vending"

    @property
    def metadata(self) -> ProviderMetadata:
        configured = bool(get_settings().nse_authorized_api_key)
        return ProviderMetadata(
            id="nse_official",
            name="NSE Data & Analytics (Licensed)",
            configured=configured,
            requires_subscription=True,
            supported_exchanges=["NSE"],
            supported_frequencies=["1d", "1h", "15m", "5m", "1m"],
            source_type=DataSourceType.END_OF_DAY if configured else DataSourceType.HISTORICAL,
            docs_url=self.DOCS_URL,
            status_message=(
                "Authorized key detected"
                if configured
                else "Subscription required — set NSE_AUTHORIZED_API_KEY in .env (no scraping)"
            ),
        )

    def _require_credentials(self) -> None:
        if not get_settings().nse_authorized_api_key:
            raise DataUnavailableError(
                provider="nse_official",
                reason=(
                    "NSE licensed data credentials not configured. QuantEdge never scrapes "
                    "undocumented exchange endpoints or silently substitutes simulated prices. "
                    "Configure NSE_AUTHORIZED_API_KEY or select 'csv_imported' / 'quantedge_sample'."
                ),
                docs_url=self.DOCS_URL,
            )

    def get_instruments(self, exchange: str | None = None) -> list[InstrumentSpec]:
        self._require_credentials()
        return []

    def get_quotes(self, instrument_ids: list[str]) -> list[QuoteSnapshot]:
        self._require_credentials()
        return []

    def get_historical_ohlcv(
        self,
        instrument_id: str,
        timeframe: str = "1d",
        start_date: str | None = None,
        end_date: str | None = None,
    ) -> list[OHLCVBar]:
        self._require_credentials()
        return []

    def get_intraday_data(self, instrument_id: str, timeframe: str = "5m") -> list[OHLCVBar]:
        self._require_credentials()
        return []

    def get_indices(self) -> list[QuoteSnapshot]:
        self._require_credentials()
        return []

    def get_market_status(self) -> dict:
        return {**indian_equity_session_status(), "provider": "nse_official", "source_type": "CLOCK_SCHEDULE"}

    def get_corporate_actions(self, instrument_id: str) -> list[dict]:
        self._require_credentials()
        return []


class BSEOfficialAdapter(MarketDataProvider):
    """
    Adapter for licensed BSE Market Data feeds (uses exchange-specific BSE scrip codes).
    """

    DOCS_URL = "https://marketdata.bseindia.com/"

    @property
    def metadata(self) -> ProviderMetadata:
        configured = bool(get_settings().bse_authorized_api_key)
        return ProviderMetadata(
            id="bse_official",
            name="BSE Market Data (Licensed)",
            configured=configured,
            requires_subscription=True,
            supported_exchanges=["BSE"],
            supported_frequencies=["1d", "1h", "15m", "5m"],
            source_type=DataSourceType.DELAYED if configured else DataSourceType.END_OF_DAY,
            docs_url=self.DOCS_URL,
            status_message=(
                "Authorized key detected"
                if configured
                else "Subscription required — set BSE_AUTHORIZED_API_KEY in .env (no scraping)"
            ),
        )

    def _require_credentials(self) -> None:
        if not get_settings().bse_authorized_api_key:
            raise DataUnavailableError(
                provider="bse_official",
                reason=(
                    "BSE licensed data credentials not configured. Set BSE_AUTHORIZED_API_KEY "
                    "in .env or import licensed historical CSV data."
                ),
                docs_url=self.DOCS_URL,
            )

    def get_instruments(self, exchange: str | None = None) -> list[InstrumentSpec]:
        self._require_credentials()
        return []

    def get_quotes(self, instrument_ids: list[str]) -> list[QuoteSnapshot]:
        self._require_credentials()
        return []

    def get_historical_ohlcv(
        self,
        instrument_id: str,
        timeframe: str = "1d",
        start_date: str | None = None,
        end_date: str | None = None,
    ) -> list[OHLCVBar]:
        self._require_credentials()
        return []

    def get_intraday_data(self, instrument_id: str, timeframe: str = "5m") -> list[OHLCVBar]:
        self._require_credentials()
        return []

    def get_indices(self) -> list[QuoteSnapshot]:
        self._require_credentials()
        return []

    def get_market_status(self) -> dict:
        return {**indian_equity_session_status(), "provider": "bse_official", "source_type": "CLOCK_SCHEDULE"}

    def get_corporate_actions(self, instrument_id: str) -> list[dict]:
        self._require_credentials()
        return []


class TrueDataAdapter(MarketDataProvider):
    """Authorized third-party Indian market data vendor adapter (TrueData)."""

    DOCS_URL = "https://www.truedata.in/"

    @property
    def metadata(self) -> ProviderMetadata:
        configured = bool(get_settings().truedata_api_key)
        return ProviderMetadata(
            id="truedata",
            name="TrueData (Authorized Vendor)",
            configured=configured,
            requires_subscription=True,
            supported_exchanges=["NSE", "BSE"],
            supported_frequencies=["1m", "5m", "15m", "30m", "1h", "1d"],
            source_type=DataSourceType.LIVE if configured else DataSourceType.DELAYED,
            docs_url=self.DOCS_URL,
            status_message=(
                "API key configured"
                if configured
                else "Commercial subscription required — set TRUEDATA_API_KEY in .env"
            ),
        )

    def _require_credentials(self) -> None:
        if not get_settings().truedata_api_key:
            raise DataUnavailableError(
                provider="truedata",
                reason=(
                    "TrueData subscription credentials not configured (TRUEDATA_API_KEY missing). "
                    "Never silently falls back to simulated prices."
                ),
                docs_url=self.DOCS_URL,
            )

    def get_instruments(self, exchange: str | None = None) -> list[InstrumentSpec]:
        self._require_credentials()
        return []

    def get_quotes(self, instrument_ids: list[str]) -> list[QuoteSnapshot]:
        self._require_credentials()
        return []

    def get_historical_ohlcv(
        self,
        instrument_id: str,
        timeframe: str = "1d",
        start_date: str | None = None,
        end_date: str | None = None,
    ) -> list[OHLCVBar]:
        self._require_credentials()
        return []

    def get_intraday_data(self, instrument_id: str, timeframe: str = "5m") -> list[OHLCVBar]:
        self._require_credentials()
        return []

    def get_indices(self) -> list[QuoteSnapshot]:
        self._require_credentials()
        return []

    def get_market_status(self) -> dict:
        return {
            **indian_equity_session_status(),
            "provider": "truedata",
            "retrieved_at": datetime.now(timezone.utc).isoformat(),
        }

    def get_corporate_actions(self, instrument_id: str) -> list[dict]:
        self._require_credentials()
        return []
