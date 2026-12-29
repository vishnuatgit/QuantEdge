"""
Clearly-labelled Sample Historical Dataset Adapter (NSE & BSE).

Used strictly for local development, deterministic testing and offline workflow
validation when licensed exchange API credentials are not configured.
Every bar and quote is explicitly tagged with:
  data_source_type = SIMULATED
  quality_status   = SAMPLE_DATASET
Never presented as live exchange data.
"""

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
import hashlib
import math
import random

from app.market_data.base import (
    DataQualityStatus,
    DataSourceType,
    DataUnavailableError,
    InstrumentSpec,
    MarketDataProvider,
    OHLCVBar,
    ProviderMetadata,
    QuoteSnapshot,
)
from app.market_data.licensed_adapters import indian_equity_session_status

# 15 core NSE equities + 5 BSE equities (distinct scrip codes!) + 6 Indian indices + derivative metadata stubs
INDIAN_INSTRUMENT_CATALOG: list[InstrumentSpec] = [
    # NSE Equities (15 required)
    InstrumentSpec("NSE:RELIANCE", "NSE", "RELIANCE", "RELIANCE", "Reliance Industries Ltd", "EQUITY", "Energy", "INR", "INE002A01018"),
    InstrumentSpec("NSE:HDFCBANK", "NSE", "HDFCBANK", "HDFCBANK", "HDFC Bank Ltd", "EQUITY", "Financials", "INR", "INE040A01034"),
    InstrumentSpec("NSE:ICICIBANK", "NSE", "ICICIBANK", "ICICIBANK", "ICICI Bank Ltd", "EQUITY", "Financials", "INR", "INE090A01021"),
    InstrumentSpec("NSE:INFY", "NSE", "INFY", "INFY", "Infosys Ltd", "EQUITY", "Information Technology", "INR", "INE009A01021"),
    InstrumentSpec("NSE:TCS", "NSE", "TCS", "TCS", "Tata Consultancy Services Ltd", "EQUITY", "Information Technology", "INR", "INE467B01029"),
    InstrumentSpec("NSE:SBIN", "NSE", "SBIN", "SBIN", "State Bank of India", "EQUITY", "Financials", "INR", "INE062A01020"),
    InstrumentSpec("NSE:ITC", "NSE", "ITC", "ITC", "ITC Ltd", "EQUITY", "Consumer Staples", "INR", "INE154A01025"),
    InstrumentSpec("NSE:LT", "NSE", "LT", "LT", "Larsen & Toubro Ltd", "EQUITY", "Industrials", "INR", "INE018A01030"),
    InstrumentSpec("NSE:AXISBANK", "NSE", "AXISBANK", "AXISBANK", "Axis Bank Ltd", "EQUITY", "Financials", "INR", "INE238A01034"),
    InstrumentSpec("NSE:BHARTIARTL", "NSE", "BHARTIARTL", "BHARTIARTL", "Bharti Airtel Ltd", "EQUITY", "Communication Services", "INR", "INE397D01024"),
    InstrumentSpec("NSE:TATAMOTORS", "NSE", "TATAMOTORS", "TATAMOTORS", "Tata Motors Ltd", "EQUITY", "Automobiles", "INR", "INE155A01022"),
    InstrumentSpec("NSE:MARUTI", "NSE", "MARUTI", "MARUTI", "Maruti Suzuki India Ltd", "EQUITY", "Automobiles", "INR", "INE585B01010"),
    InstrumentSpec("NSE:SUNPHARMA", "NSE", "SUNPHARMA", "SUNPHARMA", "Sun Pharmaceutical Industries Ltd", "EQUITY", "Healthcare", "INR", "INE044A01036"),
    InstrumentSpec("NSE:WIPRO", "NSE", "WIPRO", "WIPRO", "Wipro Ltd", "EQUITY", "Information Technology", "INR", "INE075A01022"),
    InstrumentSpec("NSE:BAJFINANCE", "NSE", "BAJFINANCE", "BAJFINANCE", "Bajaj Finance Ltd", "EQUITY", "Financials", "INR", "INE296A01024"),

    # BSE Equities (exchange-specific BSE scrip codes — never conflated with NSE tokens)
    InstrumentSpec("BSE:500325", "BSE", "RELIANCE", "500325", "Reliance Industries Ltd (BSE)", "EQUITY", "Energy", "INR", "INE002A01018"),
    InstrumentSpec("BSE:500180", "BSE", "HDFCBANK", "500180", "HDFC Bank Ltd (BSE)", "EQUITY", "Financials", "INR", "INE040A01034"),
    InstrumentSpec("BSE:532174", "BSE", "ICICIBANK", "532174", "ICICI Bank Ltd (BSE)", "EQUITY", "Financials", "INR", "INE090A01021"),
    InstrumentSpec("BSE:500209", "BSE", "INFY", "500209", "Infosys Ltd (BSE)", "EQUITY", "Information Technology", "INR", "INE009A01021"),
    InstrumentSpec("BSE:532540", "BSE", "TCS", "532540", "Tata Consultancy Services Ltd (BSE)", "EQUITY", "Information Technology", "INR", "INE467B01029"),

    # Indian Indices (6 required)
    InstrumentSpec("NSE:NIFTY50", "NSE", "NIFTY 50", "NIFTY50", "NIFTY 50 Index", "INDEX", "Benchmark", "INR"),
    InstrumentSpec("NSE:NIFTYBANK", "NSE", "NIFTY BANK", "NIFTYBANK", "NIFTY Bank Index", "INDEX", "Benchmark", "INR"),
    InstrumentSpec("NSE:NIFTYIT", "NSE", "NIFTY IT", "NIFTYIT", "NIFTY IT Index", "INDEX", "Benchmark", "INR"),
    InstrumentSpec("NSE:NIFTYNEXT50", "NSE", "NIFTY NEXT 50", "NIFTYNEXT50", "NIFTY Next 50 Index", "INDEX", "Benchmark", "INR"),
    InstrumentSpec("BSE:SENSEX", "BSE", "SENSEX", "SENSEX", "BSE SENSEX Index", "INDEX", "Benchmark", "INR"),
    InstrumentSpec("BSE:BANKEX", "BSE", "BANKEX", "BANKEX", "BSE BANKEX Index", "INDEX", "Benchmark", "INR"),

    # Derivative Contract Specifications (metadata model ready; cash equity is initial execution priority)
    InstrumentSpec("NSE:NIFTY27JANFUT", "NSE", "NIFTY JAN FUT", "NIFTY27JANFUT", "NIFTY 50 Index Future", "INDEX_FUTURE", "Derivatives", "INR", lot_size=75, underlying="NIFTY 50", expiry="2027-01-28"),
    InstrumentSpec("NSE:NIFTY27JAN24500CE", "NSE", "NIFTY 24500 CE", "NIFTY27JAN24500CE", "NIFTY 50 Call Option", "INDEX_OPTION", "Derivatives", "INR", lot_size=75, underlying="NIFTY 50", expiry="2027-01-28", strike=Decimal("24500"), option_type="CE"),
]

_BASE_PRICES: dict[str, tuple[float, float, float]] = {
    # instrument_id: (base_start_price, annual_drift, daily_vol)
    "NSE:RELIANCE": (2580.0, 0.14, 0.013),
    "NSE:HDFCBANK": (1520.0, 0.12, 0.011),
    "NSE:ICICIBANK": (1060.0, 0.21, 0.012),
    "NSE:INFY": (1540.0, 0.16, 0.014),
    "NSE:TCS": (3820.0, 0.09, 0.011),
    "NSE:SBIN": (740.0, 0.15, 0.016),
    "NSE:ITC": (435.0, 0.11, 0.010),
    "NSE:LT": (3320.0, 0.17, 0.014),
    "NSE:AXISBANK": (1095.0, 0.13, 0.014),
    "NSE:BHARTIARTL": (1260.0, 0.26, 0.013),
    "NSE:TATAMOTORS": (890.0, 0.08, 0.020),
    "NSE:MARUTI": (11450.0, 0.12, 0.012),
    "NSE:SUNPHARMA": (1580.0, 0.20, 0.013),
    "NSE:WIPRO": (268.0, 0.11, 0.015),
    "NSE:BAJFINANCE": (6950.0, 0.14, 0.017),
    "BSE:500325": (2580.5, 0.14, 0.013),
    "BSE:500180": (1520.2, 0.12, 0.011),
    "BSE:532174": (1060.3, 0.21, 0.012),
    "BSE:500209": (1540.1, 0.16, 0.014),
    "BSE:532540": (3820.4, 0.09, 0.011),
    "NSE:NIFTY50": (22100.0, 0.13, 0.0085),
    "NSE:NIFTYBANK": (47200.0, 0.15, 0.0105),
    "NSE:NIFTYIT": (36800.0, 0.14, 0.012),
    "NSE:NIFTYNEXT50": (62500.0, 0.18, 0.0125),
    "BSE:SENSEX": (72800.0, 0.13, 0.0085),
    "BSE:BANKEX": (53400.0, 0.15, 0.0105),
    "NSE:NIFTY27JANFUT": (22180.0, 0.13, 0.009),
    "NSE:NIFTY27JAN24500CE": (285.0, 0.05, 0.045),
}

_INST_BY_ID = {inst.id: inst for inst in INDIAN_INSTRUMENT_CATALOG}


def _seed_int(key: str) -> int:
    return int(hashlib.sha256(key.encode("utf-8")).hexdigest()[:8], 16)


def _business_days(start: date, end: date) -> list[date]:
    out: list[date] = []
    cur = start
    while cur <= end:
        if cur.weekday() < 5:
            out.append(cur)
        cur += timedelta(days=1)
    return out


class SampleHistoricalAdapter(MarketDataProvider):
    """
    Deterministic sample historical NSE/BSE dataset for development & testing.
    Explicitly marked SIMULATED / SAMPLE_DATASET on every record.
    """

    SAMPLE_START = date(2024, 1, 1)
    SAMPLE_END = date(2026, 12, 28)

    def __init__(self) -> None:
        self._daily_cache: dict[str, list[OHLCVBar]] = {}

    @property
    def metadata(self) -> ProviderMetadata:
        return ProviderMetadata(
            id="quantedge_sample",
            name="QuantEdge Sample Historical Dataset (NSE/BSE)",
            configured=True,
            requires_subscription=False,
            supported_exchanges=["NSE", "BSE"],
            supported_frequencies=["1d", "1h", "15m", "5m"],
            source_type=DataSourceType.SIMULATED,
            docs_url="https://github.com/vishnuatgit/QuantEdge/blob/feat/functional-algotrading-prototype/docs/architecture/MARKET_DATA_ARCHITECTURE.md",
            status_message="Active sample dataset for local dev/testing (clearly labelled SIMULATED)",
        )

    def get_instruments(self, exchange: str | None = None) -> list[InstrumentSpec]:
        if exchange:
            ex = exchange.upper()
            return [i for i in INDIAN_INSTRUMENT_CATALOG if i.exchange == ex]
        return list(INDIAN_INSTRUMENT_CATALOG)

    def _build_daily(self, instrument_id: str) -> list[OHLCVBar]:
        if instrument_id in self._daily_cache:
            return self._daily_cache[instrument_id]
        spec = _INST_BY_ID.get(instrument_id)
        if spec is None:
            raise DataUnavailableError("quantedge_sample", f"Unknown instrument: {instrument_id}")

        base_price, drift, vol = _BASE_PRICES.get(instrument_id, (1000.0, 0.10, 0.014))
        rng = random.Random(_seed_int(f"qe-sample-daily-{instrument_id}"))
        days = _business_days(self.SAMPLE_START, self.SAMPLE_END)
        price = base_price
        bars: list[OHLCVBar] = []
        now_utc = datetime.now(timezone.utc)

        for idx, d in enumerate(days):
            # Mild cyclical regime so technical strategies produce realistic entries & exits
            cycle = 0.0007 * math.sin(idx / 24.0)
            ret = (drift / 252.0) + cycle + rng.gauss(0.0, vol)
            open_p = max(1.0, price * (1.0 + rng.gauss(0.0, vol * 0.25)))
            close_p = max(1.0, price * math.exp(ret))
            spread = abs(rng.gauss(0.0, vol * 0.65))
            high_p = max(open_p, close_p) * (1.0 + spread)
            low_p = max(0.5, min(open_p, close_p) * (1.0 - spread))
            vol_base = 0 if spec.instrument_type == "INDEX" else int(850_000 * (0.6 + rng.random() * 1.4))

            ts = datetime(d.year, d.month, d.day, 10, 0, 0, tzinfo=timezone.utc)  # 15:30 IST close
            bars.append(
                OHLCVBar(
                    exchange=spec.exchange,
                    instrument_id=spec.id,
                    symbol=spec.symbol,
                    timestamp=ts,
                    open=Decimal(f"{open_p:.2f}"),
                    high=Decimal(f"{high_p:.2f}"),
                    low=Decimal(f"{low_p:.2f}"),
                    close=Decimal(f"{close_p:.2f}"),
                    volume=vol_base,
                    data_provider="quantedge_sample",
                    data_frequency="1d",
                    data_source_type=DataSourceType.SIMULATED,
                    delay_seconds=0,
                    retrieved_at=now_utc,
                    quality_status=DataQualityStatus.SAMPLE_DATASET,
                )
            )
            price = close_p

        self._daily_cache[instrument_id] = bars
        return bars

    def get_historical_ohlcv(
        self,
        instrument_id: str,
        timeframe: str = "1d",
        start_date: str | None = None,
        end_date: str | None = None,
    ) -> list[OHLCVBar]:
        tf = timeframe.lower()
        if tf not in self.metadata.supported_frequencies:
            raise DataUnavailableError(
                "quantedge_sample",
                f"Frequency '{timeframe}' not supported. Available: {self.metadata.supported_frequencies}",
            )
        if tf != "1d":
            return self.get_intraday_data(
                instrument_id,
                timeframe=tf,
                start_date=start_date,
                end_date=end_date,
            )

        bars = self._build_daily(instrument_id)
        if start_date:
            bars = [b for b in bars if b.timestamp.date().isoformat() >= start_date]
        if end_date:
            bars = [b for b in bars if b.timestamp.date().isoformat() <= end_date]
        return bars

    def get_intraday_data(
        self,
        instrument_id: str,
        timeframe: str = "5m",
        start_date: str | None = None,
        end_date: str | None = None,
    ) -> list[OHLCVBar]:
        tf = timeframe.lower()
        step_map = {"5m": 5, "15m": 15, "1h": 60}
        days_map = {"5m": 5, "15m": 20, "1h": 30}
        if tf not in step_map:
            raise DataUnavailableError("quantedge_sample", f"Intraday timeframe '{timeframe}' not supported.")
        daily = self._build_daily(instrument_id)
        filtered = daily
        if start_date:
            filtered = [b for b in filtered if b.timestamp.date().isoformat() >= start_date]
        if end_date:
            filtered = [b for b in filtered if b.timestamp.date().isoformat() <= end_date]
        if len(filtered) < 5:
            filtered = daily

        days_count = days_map[tf]
        selected_days = filtered[-days_count:]
        step = step_map[tf]
        total_mins = 375  # 09:15 to 15:30 IST
        count = total_mins // step
        now_utc = datetime.now(timezone.utc)
        bars: list[OHLCVBar] = []

        for day_bar in selected_days:
            day_iso = day_bar.timestamp.date().isoformat()
            rng = random.Random(_seed_int(f"qe-intraday-{instrument_id}-{tf}-{day_iso}"))
            start_utc = datetime(
                day_bar.timestamp.year,
                day_bar.timestamp.month,
                day_bar.timestamp.day,
                3,
                45,
                tzinfo=timezone.utc,
            )
            p = float(day_bar.open)
            target = float(day_bar.close)
            day_low = float(day_bar.low)
            day_high = float(day_bar.high)
            for i in range(count):
                remaining = max(1, count - i)
                drift = (target - p) * (1.0 / remaining if i < count - 1 else 1.0)
                noise = 0.0 if i == count - 1 else rng.gauss(0.0, max(0.01, (day_high - day_low) * 0.14))
                close_p = target if i == count - 1 else max(day_low, min(day_high, p + drift + noise))
                wick = max(0.02, (day_high - day_low) * 0.05)
                high_p = min(day_high, max(p, close_p) + abs(rng.gauss(0.0, wick)))
                low_p = max(day_low, min(p, close_p) - abs(rng.gauss(0.0, wick)))
                bars.append(
                    OHLCVBar(
                        exchange=day_bar.exchange,
                        instrument_id=day_bar.instrument_id,
                        symbol=day_bar.symbol,
                        timestamp=start_utc + timedelta(minutes=i * step),
                        open=Decimal(f"{p:.2f}"),
                        high=Decimal(f"{max(high_p, p, close_p):.2f}"),
                        low=Decimal(f"{min(low_p, p, close_p):.2f}"),
                        close=Decimal(f"{close_p:.2f}"),
                        volume=max(0, day_bar.volume // count),
                        data_provider="quantedge_sample",
                        data_frequency=tf,
                        data_source_type=DataSourceType.SIMULATED,
                        delay_seconds=0,
                        retrieved_at=now_utc,
                        quality_status=DataQualityStatus.SAMPLE_DATASET,
                    )
                )
                p = close_p
        return bars

    def get_quotes(self, instrument_ids: list[str]) -> list[QuoteSnapshot]:
        out: list[QuoteSnapshot] = []
        now_utc = datetime.now(timezone.utc)
        for iid in instrument_ids:
            bars = self._build_daily(iid)
            last = bars[-1]
            prev = bars[-2] if len(bars) >= 2 else last
            change = last.close - prev.close
            change_pct = float(change / prev.close) if prev.close > 0 else 0.0
            out.append(
                QuoteSnapshot(
                    exchange=last.exchange,
                    instrument_id=last.instrument_id,
                    symbol=last.symbol,
                    last_price=last.close,
                    prev_close=prev.close,
                    change=change,
                    change_pct=change_pct,
                    open=last.open,
                    high=last.high,
                    low=last.low,
                    volume=last.volume,
                    timestamp=last.timestamp,
                    data_provider="quantedge_sample",
                    data_source_type=DataSourceType.SIMULATED,
                    delay_seconds=0,
                    retrieved_at=now_utc,
                    quality_status=DataQualityStatus.SAMPLE_DATASET,
                )
            )
        return out

    def get_indices(self) -> list[QuoteSnapshot]:
        index_ids = [i.id for i in INDIAN_INSTRUMENT_CATALOG if i.instrument_type == "INDEX"]
        return self.get_quotes(index_ids)

    def get_market_status(self) -> dict:
        return {
            **indian_equity_session_status(),
            "provider": "quantedge_sample",
            "data_source_type": DataSourceType.SIMULATED.value,
        }

    def get_corporate_actions(self, instrument_id: str) -> list[dict]:
        spec = _INST_BY_ID.get(instrument_id)
        if spec is None or spec.instrument_type != "EQUITY":
            return []
        return [
            {
                "instrument_id": instrument_id,
                "action_type": "DIVIDEND",
                "ex_date": "2026-08-14",
                "details": "Sample dividend event (illustrative corporate action record)",
                "data_source_type": DataSourceType.SIMULATED.value,
            }
        ]
