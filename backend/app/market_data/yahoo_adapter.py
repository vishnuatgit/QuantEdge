"""Yahoo Finance India (NSE / BSE) lightweight v8 chart adapter (~15m DELAYED).

Uses already-installed `httpx` directly against Yahoo's public chart endpoint
so the Docker image stays lightweight on constrained hosts. All quotes and bars
carry honest `DataSourceType.DELAYED` provenance (delay_seconds=900) and are
cached with bounded TTL dicts to avoid 429 rate-limit throttling.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal
import math
import threading
import time
from typing import Any
from urllib.parse import quote as url_quote

import httpx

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
from app.market_data.sample_adapter import INDIAN_INSTRUMENT_CATALOG

_YAHOO_HOSTS = (
    "https://query1.finance.yahoo.com",
    "https://query2.finance.yahoo.com",
)
_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)

_INDEX_OVERRIDES: dict[str, str] = {
    "NSE:NIFTY50": "^NSEI",
    "NSE:NIFTY 50": "^NSEI",
    "NSE:NIFTYBANK": "^NSEBANK",
    "NSE:BANKNIFTY": "^NSEBANK",
    "NSE:NIFTYIT": "^CNXIT",
    "NSE:INDIAVIX": "^INDIAVIX",
    "BSE:SENSEX": "^BSESN",
}

_BSE_CODE_OVERRIDES: dict[str, str] = {
    "BSE:500325": "RELIANCE.BO",
    "BSE:500180": "HDFCBANK.BO",
    "BSE:532174": "ICICIBANK.BO",
    "BSE:500209": "INFY.BO",
    "BSE:532540": "TCS.BO",
    "BSE:500112": "SBIN.BO",
}

_TIMEFRAME_MAP: dict[str, str] = {
    "1d": "1d",
    "1w": "1wk",
    "1h": "60m",
    "60m": "60m",
    "15m": "15m",
    "5m": "5m",
}

_QUOTE_TTL_SEC = 60.0
_BARS_TTL_SEC = 900.0
_MAX_CACHE_ENTRIES = 256

_CACHE_LOCK = threading.Lock()
_QUOTE_CACHE: dict[str, tuple[float, QuoteSnapshot]] = {}
_BARS_CACHE: dict[str, tuple[float, list[OHLCVBar]]] = {}


def clear_yahoo_cache() -> None:
    """Clear in-memory Yahoo Finance quote & historical bar caches (used in tests)."""
    with _CACHE_LOCK:
        _QUOTE_CACHE.clear()
        _BARS_CACHE.clear()


def _cache_put(store: dict[str, tuple[float, Any]], key: str, value: Any) -> None:
    if len(store) >= _MAX_CACHE_ENTRIES:
        oldest_key = min(store, key=lambda k: store[k][0])
        store.pop(oldest_key, None)
    store[key] = (time.monotonic(), value)


def map_to_yahoo_ticker(instrument_id: str) -> str:
    """Map an exchange-qualified QuantEdge ID (NSE:RELIANCE, BSE:500325) to Yahoo ticker."""
    raw = instrument_id.strip().upper()
    if raw in _INDEX_OVERRIDES:
        return _INDEX_OVERRIDES[raw]
    if raw in _BSE_CODE_OVERRIDES:
        return _BSE_CODE_OVERRIDES[raw]
    if raw.startswith("NSE:"):
        sym = raw[4:].strip().replace(" ", "")
        return f"{sym}.NS"
    if raw.startswith("BSE:"):
        sym = raw[4:].strip().replace(" ", "")
        return f"{sym}.BO"
    return f"{raw.replace(' ', '')}.NS"


def _parse_iso_ts(date_str: str, end_of_day: bool = False) -> int:
    clean = date_str.strip()[:10]
    dt = datetime.strptime(clean, "%Y-%m-%d").replace(tzinfo=timezone.utc)
    if end_of_day:
        dt = dt + timedelta(days=1)
    return int(dt.timestamp())


def _is_valid_pos_num(value: Any) -> bool:
    if value is None:
        return False
    try:
        num = float(value)
    except (TypeError, ValueError):
        return False
    return math.isfinite(num) and num > 0.0


class YahooFinanceAdapter(MarketDataProvider):
    """Lightweight free delayed (~15m) NSE/BSE provider backed by Yahoo Finance v8 chart API."""

    metadata = ProviderMetadata(
        id="yahoo_finance",
        name="Yahoo Finance India (NSE / BSE · ~15m Delayed)",
        configured=True,
        requires_subscription=False,
        supported_exchanges=["NSE", "BSE"],
        supported_frequencies=["1d", "1w", "1h", "15m", "5m"],
        source_type=DataSourceType.DELAYED,
        docs_url="https://finance.yahoo.com",
        status_message=(
            "Active — Free ~15m delayed NSE/BSE quotes & historical OHLCV via Yahoo Finance v8 API (cached)."
        ),
    )

    def _fetch_chart(self, ticker: str, params: dict[str, Any]) -> dict[str, Any]:
        encoded = url_quote(ticker, safe="")
        last_error = "No response from Yahoo Finance."
        headers = {"User-Agent": _USER_AGENT, "Accept": "application/json"}
        try:
            with httpx.Client(timeout=6.0, follow_redirects=True, headers=headers) as client:
                for host in _YAHOO_HOSTS:
                    url = f"{host}/v8/finance/chart/{encoded}"
                    try:
                        resp = client.get(url, params=params)
                    except httpx.HTTPError as exc:
                        last_error = f"Network error reaching {host}: {exc}"
                        continue
                    if resp.status_code == 429:
                        last_error = "Yahoo Finance rate-limited this IP (HTTP 429). Retry shortly or switch to CSV/NSE Snapshot."
                        break
                    if resp.status_code >= 400:
                        last_error = f"Yahoo Finance returned HTTP {resp.status_code} for {ticker}."
                        continue
                    try:
                        payload = resp.json()
                    except ValueError:
                        last_error = f"Invalid JSON returned by Yahoo Finance for {ticker}."
                        continue
                    chart = payload.get("chart") or {}
                    err = chart.get("error")
                    if err:
                        desc = err.get("description") if isinstance(err, dict) else str(err)
                        last_error = f"Yahoo Finance chart error for {ticker}: {desc}"
                        continue
                    results = chart.get("result") or []
                    if not results:
                        last_error = f"No Yahoo Finance data found for ticker '{ticker}'."
                        continue
                    return results[0]
        except Exception as exc:
            last_error = f"Yahoo Finance request failed: {exc}"
        raise DataUnavailableError(self.metadata.id, last_error, docs_url=self.metadata.docs_url)

    def get_instruments(self) -> list[InstrumentSpec]:
        return list(INDIAN_INSTRUMENT_CATALOG)

    def _fetch_single_quote(self, instrument_id: str) -> QuoteSnapshot:
        iid = instrument_id.strip().upper()
        now_mono = time.monotonic()
        with _CACHE_LOCK:
            cached = _QUOTE_CACHE.get(iid)
            if cached is not None and (now_mono - cached[0]) < _QUOTE_TTL_SEC:
                return cached[1]

        ticker = map_to_yahoo_ticker(iid)
        res = self._fetch_chart(ticker, {"interval": "1d", "range": "5d"})
        meta = res.get("meta") or {}

        ltp_raw = meta.get("regularMarketPrice")
        if not _is_valid_pos_num(ltp_raw):
            # Fallback to last valid close from series
            closes = (((res.get("indicators") or {}).get("quote") or [{}])[0]).get("close") or []
            valid_closes = [c for c in closes if _is_valid_pos_num(c)]
            if not valid_closes:
                raise DataUnavailableError(
                    self.metadata.id,
                    f"Missing regularMarketPrice for '{ticker}'.",
                    docs_url=self.metadata.docs_url,
                )
            ltp_raw = valid_closes[-1]

        ltp_f = float(ltp_raw)
        prev_raw = meta.get("previousClose") or meta.get("chartPreviousClose")
        prev_f = float(prev_raw) if _is_valid_pos_num(prev_raw) else ltp_f
        chg_f = ltp_f - prev_f
        chg_pct = (chg_f / prev_f) if prev_f > 0 else 0.0

        open_raw = meta.get("regularMarketOpen")
        high_raw = meta.get("regularMarketDayHigh")
        low_raw = meta.get("regularMarketDayLow")
        open_f = float(open_raw) if _is_valid_pos_num(open_raw) else prev_f
        high_f = float(high_raw) if _is_valid_pos_num(high_raw) else max(ltp_f, open_f)
        low_f = float(low_raw) if _is_valid_pos_num(low_raw) else min(ltp_f, open_f)
        vol = int(meta.get("regularMarketVolume") or 0)

        mkt_ts_raw = meta.get("regularMarketTime")
        ts = (
            datetime.fromtimestamp(int(mkt_ts_raw), tz=timezone.utc)
            if isinstance(mkt_ts_raw, (int, float))
            else datetime.now(timezone.utc)
        )
        exchange = iid.split(":")[0] if ":" in iid else "NSE"
        symbol = iid.split(":", 1)[1] if ":" in iid else iid

        snap = QuoteSnapshot(
            exchange=exchange,
            instrument_id=iid,
            symbol=symbol,
            last_price=Decimal(f"{ltp_f:.2f}"),
            prev_close=Decimal(f"{prev_f:.2f}"),
            change=Decimal(f"{chg_f:.2f}"),
            change_pct=round(chg_pct, 6),
            open=Decimal(f"{open_f:.2f}"),
            high=Decimal(f"{high_f:.2f}"),
            low=Decimal(f"{low_f:.2f}"),
            volume=max(0, vol),
            timestamp=ts,
            data_provider=self.metadata.id,
            data_source_type=DataSourceType.DELAYED,
            delay_seconds=900,
            retrieved_at=datetime.now(timezone.utc),
            quality_status=DataQualityStatus.VERIFIED,
        )
        with _CACHE_LOCK:
            _cache_put(_QUOTE_CACHE, iid, snap)
        return snap

    def get_quotes(self, instrument_ids: list[str]) -> list[QuoteSnapshot]:
        out: list[QuoteSnapshot] = []
        errors: list[str] = []
        for iid in instrument_ids:
            try:
                out.append(self._fetch_single_quote(iid))
            except DataUnavailableError as exc:
                errors.append(exc.reason)
                if "429" in exc.reason:
                    break
        if not out:
            reason = errors[0] if errors else f"No quotes available for {instrument_ids}."
            raise DataUnavailableError(self.metadata.id, reason, docs_url=self.metadata.docs_url)
        return out

    def get_indices(self) -> list[QuoteSnapshot]:
        return self.get_quotes(["NSE:NIFTY50", "NSE:NIFTYBANK", "BSE:SENSEX"])

    def get_historical_ohlcv(
        self,
        instrument_id: str,
        timeframe: str = "1d",
        start_date: str | None = None,
        end_date: str | None = None,
    ) -> list[OHLCVBar]:
        iid = instrument_id.strip().upper()
        tf = timeframe.strip().lower()
        interval = _TIMEFRAME_MAP.get(tf)
        if interval is None:
            raise DataUnavailableError(
                self.metadata.id,
                f"Unsupported timeframe '{timeframe}'. Supported: {sorted(_TIMEFRAME_MAP.keys())}",
                docs_url=self.metadata.docs_url,
            )

        now_utc = datetime.now(timezone.utc)
        now_ts = int(now_utc.timestamp())
        p2 = _parse_iso_ts(end_date, end_of_day=True) if end_date else now_ts
        p2 = min(p2, now_ts)

        is_intraday = interval in {"5m", "15m", "60m"}
        if start_date:
            p1 = _parse_iso_ts(start_date, end_of_day=False)
        else:
            default_days = 30 if is_intraday else 730
            p1 = p2 - default_days * 86400

        if is_intraday:
            min_p1 = now_ts - 58 * 86400
            if p1 < min_p1:
                p1 = min_p1

        if p1 >= p2:
            p1 = p2 - (30 if is_intraday else 365) * 86400

        cache_key = f"{iid}|{interval}|{p1 // 3600}|{p2 // 3600}"
        now_mono = time.monotonic()
        with _CACHE_LOCK:
            cached = _BARS_CACHE.get(cache_key)
            if cached is not None and (now_mono - cached[0]) < _BARS_TTL_SEC:
                return list(cached[1])

        ticker = map_to_yahoo_ticker(iid)
        res = self._fetch_chart(
            ticker,
            {
                "interval": interval,
                "period1": p1,
                "period2": p2,
                "includePrePost": "false",
                "events": "div,splits",
            },
        )
        timestamps = res.get("timestamp") or []
        quote_block = ((res.get("indicators") or {}).get("quote") or [{}])[0]
        opens = quote_block.get("open") or []
        highs = quote_block.get("high") or []
        lows = quote_block.get("low") or []
        closes = quote_block.get("close") or []
        volumes = quote_block.get("volume") or []

        exchange = iid.split(":")[0] if ":" in iid else "NSE"
        symbol = iid.split(":", 1)[1] if ":" in iid else iid
        retrieved_at = datetime.now(timezone.utc)

        bars: list[OHLCVBar] = []
        seen_ts: set[int] = set()
        for idx, ts_val in enumerate(timestamps):
            if ts_val is None or ts_val in seen_ts:
                continue
            o = opens[idx] if idx < len(opens) else None
            h = highs[idx] if idx < len(highs) else None
            l_val = lows[idx] if idx < len(lows) else None
            c = closes[idx] if idx < len(closes) else None
            if not (
                _is_valid_pos_num(o)
                and _is_valid_pos_num(h)
                and _is_valid_pos_num(l_val)
                and _is_valid_pos_num(c)
            ):
                continue
            o_f, h_f, l_f, c_f = float(o), float(h), float(l_val), float(c)
            h_f = max(h_f, o_f, c_f)
            l_f = min(l_f, o_f, c_f)
            v_raw = volumes[idx] if idx < len(volumes) else 0
            vol = int(v_raw) if v_raw is not None and math.isfinite(float(v_raw)) and float(v_raw) >= 0 else 0

            seen_ts.add(int(ts_val))
            bars.append(
                OHLCVBar(
                    exchange=exchange,
                    instrument_id=iid,
                    symbol=symbol,
                    timestamp=datetime.fromtimestamp(int(ts_val), tz=timezone.utc),
                    open=Decimal(f"{o_f:.2f}"),
                    high=Decimal(f"{h_f:.2f}"),
                    low=Decimal(f"{l_f:.2f}"),
                    close=Decimal(f"{c_f:.2f}"),
                    volume=vol,
                    data_provider=self.metadata.id,
                    data_frequency=tf,
                    data_source_type=DataSourceType.DELAYED,
                    delay_seconds=900,
                    retrieved_at=retrieved_at,
                    quality_status=DataQualityStatus.VERIFIED,
                )
            )

        if not bars:
            raise DataUnavailableError(
                self.metadata.id,
                f"No valid OHLCV bars returned by Yahoo Finance for '{ticker}' ({start_date}..{end_date}).",
                docs_url=self.metadata.docs_url,
            )

        bars.sort(key=lambda b: b.timestamp)
        with _CACHE_LOCK:
            _cache_put(_BARS_CACHE, cache_key, bars)
        return list(bars)

    def get_intraday_data(
        self,
        instrument_id: str,
        timeframe: str = "15m",
        start_date: str | None = None,
        end_date: str | None = None,
    ) -> list[OHLCVBar]:
        return self.get_historical_ohlcv(instrument_id, timeframe, start_date, end_date)

    def get_market_status(self) -> dict:
        return {
            **indian_equity_session_status(),
            "provider": self.metadata.id,
            "data_source_type": DataSourceType.DELAYED.value,
        }

    def get_corporate_actions(self, instrument_id: str) -> list[dict]:
        return []
