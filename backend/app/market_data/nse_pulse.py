"""Official NSE India Market Pulse CSV snapshot parser & breadth analytics (CSV_IMPORTED)."""

from __future__ import annotations

import csv
from datetime import datetime, timezone
from decimal import Decimal
import io
from pathlib import Path
import threading
import time
from typing import Any, Literal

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

PulseFeedType = Literal["gainers", "losers", "52w_high", "52w_low", "nifty50", "preopen"]

PULSE_DATA_DIR = Path(__file__).resolve().parents[2] / "data" / "nse_pulse"
PULSE_AS_OF = "2026-12-29"

FEED_FILES: dict[PulseFeedType, str] = {
    "52w_high": "nse_52w_high_2026-12-29.csv",
    "52w_low": "nse_52w_low_2026-12-29.csv",
    "gainers": "nse_top_gainers_2026-12-29.csv",
    "losers": "nse_top_losers_2026-12-29.csv",
    "nifty50": "nse_nifty50_market_watch_2026-12-29.csv",
    "preopen": "nse_nifty50_preopen_2026-12-29.csv",
}


def _clean_float(raw: str | None) -> float:
    if raw is None:
        return 0.0
    val = raw.strip().replace(",", "").replace('"', "")
    if val in ("", "-", "NA", "N/A"):
        return 0.0
    return float(val)


def _clean_int(raw: str | None) -> int:
    return int(round(_clean_float(raw)))


def _normalized_reader(csv_text: str) -> csv.DictReader:
    cleaned = csv_text.lstrip("\ufeff").strip()
    reader = csv.DictReader(io.StringIO(cleaned))
    if not reader.fieldnames:
        raise ValueError("CSV file is missing a header row.")
    reader.fieldnames = [h.strip().strip('"').upper() for h in reader.fieldnames]
    return reader


def parse_52w_csv(csv_text: str, kind: Literal["high", "low"]) -> list[dict[str, Any]]:
    """Parse NSE 52-week high or low CSV export into normalized records."""
    reader = _normalized_reader(csv_text)
    price_col = "NEW 52W/H PRICE" if kind == "high" else "NEW 52W/L PRICE"
    prev_col = "PREV. HIGH" if kind == "high" else "PREV. LOW"
    date_col = "PREV. HIGH DATE" if kind == "high" else "PREV. LOW DATE"

    required = {"SYMBOL", "SERIES", "LTP", "%CHANGE"}
    headers = set(reader.fieldnames or [])
    if not required.issubset(headers):
        missing = sorted(required - headers)
        raise ValueError(f"Missing required 52W {kind} CSV columns: {', '.join(missing)}")

    rows: list[dict[str, Any]] = []
    for raw in reader:
        symbol = (raw.get("SYMBOL") or "").strip().strip('"')
        if not symbol:
            continue
        prev_date = (raw.get(date_col) or "").strip().strip('"')
        rows.append(
            {
                "symbol": symbol,
                "series": (raw.get("SERIES") or "EQ").strip().strip('"'),
                "ltp": _clean_float(raw.get("LTP")),
                "change_pct": _clean_float(raw.get("%CHANGE")),
                "new_52w_price": _clean_float(raw.get(price_col)),
                "prev_extreme_price": _clean_float(raw.get(prev_col)),
                "prev_extreme_date": "" if prev_date == "-" else prev_date,
                "exchange": "NSE",
                "data_classification": "CSV_IMPORTED",
            }
        )
    if not rows:
        raise ValueError(f"No valid rows found in NSE 52W {kind} CSV.")
    return rows


def parse_movers_csv(csv_text: str) -> list[dict[str, Any]]:
    """Parse NSE Top Gainers / Top Losers CSV export into normalized records."""
    reader = _normalized_reader(csv_text)
    required = {"SYMBOL", "OPEN", "HIGH", "LOW", "PREV. CLOSE", "LTP", "%CHANGE", "VOLUME", "VALUE"}
    headers = set(reader.fieldnames or [])
    if not required.issubset(headers):
        missing = sorted(required - headers)
        raise ValueError(f"Missing required movers CSV columns: {', '.join(missing)}")

    rows: list[dict[str, Any]] = []
    for raw in reader:
        symbol = (raw.get("SYMBOL") or "").strip().strip('"')
        if not symbol:
            continue
        value_inr = _clean_float(raw.get("VALUE"))
        ca = (raw.get("CA") or "").strip().strip('"')
        rows.append(
            {
                "symbol": symbol,
                "open": _clean_float(raw.get("OPEN")),
                "high": _clean_float(raw.get("HIGH")),
                "low": _clean_float(raw.get("LOW")),
                "prev_close": _clean_float(raw.get("PREV. CLOSE")),
                "ltp": _clean_float(raw.get("LTP")),
                "change_pct": _clean_float(raw.get("%CHANGE")),
                "volume": _clean_int(raw.get("VOLUME")),
                "value_inr": round(value_inr, 2),
                "value_cr": round(value_inr / 1e7, 2),
                "corporate_action_date": "" if ca == "-" else ca,
                "exchange": "NSE",
                "data_classification": "CSV_IMPORTED",
            }
        )
    if not rows:
        raise ValueError("No valid rows found in NSE movers CSV.")
    return rows


def parse_nifty50_csv(csv_text: str) -> list[dict[str, Any]]:
    """Parse NSE Equity Market Watch (NIFTY 50) CSV export into normalized records."""
    reader = _normalized_reader(csv_text)
    headers = set(reader.fieldnames or [])
    required = {"SYMBOL", "OPEN", "HIGH", "LOW", "PREV. CLOSE", "LTP", "VOLUME", "VALUE"}
    if not required.issubset(headers):
        missing = sorted(required - headers)
        raise ValueError(f"Missing required NIFTY 50 Market Watch CSV columns: {', '.join(missing)}")
    if "% CHANGE" not in headers and "%CHANGE" not in headers:
        raise ValueError("Missing required NIFTY 50 Market Watch CSV column: % CHANGE")

    rows: list[dict[str, Any]] = []
    for raw in reader:
        symbol = (raw.get("SYMBOL") or "").strip().strip('"')
        if not symbol:
            continue
        vwap_raw = (raw.get("INDICATIVE CTS VWAP") or "").strip().strip('"')
        vwap_val = None if vwap_raw in ("", "-", "NA", "N/A") else _clean_float(vwap_raw)
        pct_raw = raw.get("% CHANGE") if "% CHANGE" in headers else raw.get("%CHANGE")
        value_inr = _clean_float(raw.get("VALUE"))
        rows.append(
            {
                "symbol": symbol,
                "is_index": symbol.upper() == "NIFTY 50",
                "open": _clean_float(raw.get("OPEN")),
                "high": _clean_float(raw.get("HIGH")),
                "low": _clean_float(raw.get("LOW")),
                "prev_close": _clean_float(raw.get("PREV. CLOSE")),
                "ltp": _clean_float(raw.get("LTP")),
                "indicative_vwap": vwap_val,
                "change": _clean_float(raw.get("CHANGE")),
                "change_pct": _clean_float(pct_raw),
                "volume": _clean_int(raw.get("VOLUME")),
                "value_inr": round(value_inr, 2),
                "value_cr": round(value_inr / 1e7, 2),
                "week52_high": _clean_float(raw.get("52 WEEK HIGH")),
                "week52_low": _clean_float(raw.get("52 WEEK LOW")),
                "chng_30d_pct": _clean_float(raw.get("30 D %CHNG")),
                "chng_365d_pct": _clean_float(raw.get("365 D %CHNG")),
                "exchange": "NSE",
                "data_classification": "CSV_IMPORTED",
            }
        )
    if not rows:
        raise ValueError("No valid rows found in NSE NIFTY 50 Market Watch CSV.")
    return rows


def parse_preopen_csv(csv_text: str) -> list[dict[str, Any]]:
    """Parse NSE Pre-Open Market (NIFTY 50) CSV export into normalized records."""
    reader = _normalized_reader(csv_text)
    headers = set(reader.fieldnames or [])
    required = {
        "SYMBOL",
        "PREV. CLOSE",
        "BEST BID PRICE",
        "BEST ASK PRICE",
        "FINAL PRICE",
        "FINAL VOLUME",
    }
    if not required.issubset(headers):
        missing = sorted(required - headers)
        raise ValueError(f"Missing required NSE Pre-Open CSV columns: {', '.join(missing)}")

    rows: list[dict[str, Any]] = []
    for raw in reader:
        symbol = (raw.get("SYMBOL") or "").strip().strip('"')
        if not symbol:
            continue
        best_bid_price = _clean_float(raw.get("BEST BID PRICE"))
        best_ask_price = _clean_float(raw.get("BEST ASK PRICE"))
        value_inr = _clean_float(raw.get("VALUE"))
        ffm_cap_inr = _clean_float(raw.get("FFM CAP"))
        rows.append(
            {
                "symbol": symbol,
                "prev_close": _clean_float(raw.get("PREV. CLOSE")),
                "best_bid_qty": _clean_int(raw.get("BEST BID QTY")),
                "best_bid_price": best_bid_price,
                "best_ask_price": best_ask_price,
                "best_ask_qty": _clean_int(raw.get("BEST ASK QTY")),
                "bid_ask_spread": round(best_ask_price - best_bid_price, 2),
                "change": _clean_float(raw.get("CHANGE")),
                "change_pct": _clean_float(raw.get("%CHANGE")),
                "final_price": _clean_float(raw.get("FINAL PRICE")),
                "final_volume": _clean_int(raw.get("FINAL VOLUME")),
                "value_inr": round(value_inr, 2),
                "value_cr": round(value_inr / 1e7, 2),
                "ffm_cap_inr": round(ffm_cap_inr, 2),
                "ffm_cap_cr": round(ffm_cap_inr / 1e7, 2),
                "imbalance_qty": _clean_int(
                    raw.get("INDICATIVE IMBALANCE QUANTITY AT EQUILIBRIUM PRICE")
                ),
                "week52_high": _clean_float(raw.get("52 WEEK HIGH")),
                "week52_low": _clean_float(raw.get("52 WEEK LOW")),
                "exchange": "NSE",
                "data_classification": "CSV_IMPORTED",
            }
        )
    if not rows:
        raise ValueError("No valid rows found in NSE Pre-Open CSV.")
    return rows


def _read_feed(feed_type: PulseFeedType) -> list[dict[str, Any]]:
    path = PULSE_DATA_DIR / FEED_FILES[feed_type]
    if not path.exists():
        return []
    text = path.read_text(encoding="utf-8-sig")
    if feed_type == "52w_high":
        return parse_52w_csv(text, "high")
    if feed_type == "52w_low":
        return parse_52w_csv(text, "low")
    if feed_type == "nifty50":
        return parse_nifty50_csv(text)
    if feed_type == "preopen":
        return parse_preopen_csv(text)
    return parse_movers_csv(text)


_PULSE_CACHE_LOCK = threading.Lock()
_PULSE_CACHE_TTL_SEC = 15.0
_PULSE_CACHE_DATA: dict[str, Any] | None = None
_PULSE_CACHE_TS: float = 0.0


def invalidate_nse_pulse_cache() -> None:
    """Clear the cached NSE Market Pulse snapshot immediately (called on CSV upload)."""
    global _PULSE_CACHE_DATA, _PULSE_CACHE_TS
    with _PULSE_CACHE_LOCK:
        _PULSE_CACHE_DATA = None
        _PULSE_CACHE_TS = 0.0


def load_nse_market_pulse(use_cache: bool = True) -> dict[str, Any]:
    """Load all 6 NSE Market Pulse CSV snapshots and compute market breadth metrics (15s TTL cache)."""
    global _PULSE_CACHE_DATA, _PULSE_CACHE_TS
    now = time.monotonic()
    if use_cache:
        with _PULSE_CACHE_LOCK:
            if _PULSE_CACHE_DATA is not None and (now - _PULSE_CACHE_TS) < _PULSE_CACHE_TTL_SEC:
                return _PULSE_CACHE_DATA

    highs = _read_feed("52w_high")
    lows = _read_feed("52w_low")
    gainers = _read_feed("gainers")
    losers = _read_feed("losers")
    nifty50_all = _read_feed("nifty50")
    preopen = _read_feed("preopen")

    nifty50_index = next((r for r in nifty50_all if r.get("is_index")), None)
    nifty50_constituents = [r for r in nifty50_all if not r.get("is_index")]
    n_adv = sum(1 for r in nifty50_constituents if r["change"] > 0)
    n_dec = sum(1 for r in nifty50_constituents if r["change"] < 0)
    n_unch = sum(1 for r in nifty50_constituents if r["change"] == 0)
    n_turnover_cr = round(sum(r["value_cr"] for r in nifty50_constituents), 2)

    preopen_total_value_cr = round(sum(r["value_cr"] for r in preopen), 2)
    preopen_top_gap_up = max(preopen, key=lambda r: r["change_pct"]) if preopen else None
    preopen_top_gap_down = min(preopen, key=lambda r: r["change_pct"]) if preopen else None

    high_count = len(highs)
    low_count = len(lows)
    total_extremes = high_count + low_count
    hl_ratio = round(high_count / low_count, 3) if low_count > 0 else float(high_count)
    high_share = round((high_count / total_extremes) * 100.0, 1) if total_extremes > 0 else 0.0

    top_gainer = max(gainers, key=lambda r: r["change_pct"]) if gainers else None
    top_loser = min(losers, key=lambda r: r["change_pct"]) if losers else None
    gainers_turnover_cr = round(sum(r["value_cr"] for r in gainers), 2)
    losers_turnover_cr = round(sum(r["value_cr"] for r in losers), 2)

    result_payload = {
        "as_of": PULSE_AS_OF,
        "exchange": "NSE",
        "data_classification": "CSV_IMPORTED",
        "source": "NSE India Market Pulse CSV Export",
        "summary": {
            "high_52w_count": high_count,
            "low_52w_count": low_count,
            "high_low_ratio": hl_ratio,
            "high_share_pct": high_share,
            "top_gainer": top_gainer,
            "top_loser": top_loser,
            "gainers_turnover_cr": gainers_turnover_cr,
            "losers_turnover_cr": losers_turnover_cr,
            "nifty50_index": nifty50_index,
            "nifty50_count": len(nifty50_constituents),
            "nifty50_advances": n_adv,
            "nifty50_declines": n_dec,
            "nifty50_unchanged": n_unch,
            "nifty50_total_turnover_cr": n_turnover_cr,
            "preopen_count": len(preopen),
            "preopen_total_value_cr": preopen_total_value_cr,
            "preopen_top_gap_up": preopen_top_gap_up,
            "preopen_top_gap_down": preopen_top_gap_down,
        },
        "top_gainers": gainers,
        "top_losers": losers,
        "week52_highs": highs,
        "week52_lows": lows,
        "nifty50_index": nifty50_index,
        "nifty50_constituents": nifty50_constituents,
        "preopen_market": preopen,
    }
    with _PULSE_CACHE_LOCK:
        _PULSE_CACHE_DATA = result_payload
        _PULSE_CACHE_TS = time.monotonic()
    return result_payload


def update_nse_pulse_feed(feed_type: PulseFeedType, csv_text: str) -> dict[str, Any]:
    """Validate and persist a fresh NSE Market Pulse CSV upload, then return updated pulse."""
    if feed_type == "52w_high":
        parsed = parse_52w_csv(csv_text, "high")
    elif feed_type == "52w_low":
        parsed = parse_52w_csv(csv_text, "low")
    elif feed_type in ("gainers", "losers"):
        parsed = parse_movers_csv(csv_text)
    elif feed_type == "nifty50":
        parsed = parse_nifty50_csv(csv_text)
    elif feed_type == "preopen":
        parsed = parse_preopen_csv(csv_text)
    else:
        raise ValueError(f"Unsupported feed_type: {feed_type}")

    PULSE_DATA_DIR.mkdir(parents=True, exist_ok=True)
    target = PULSE_DATA_DIR / FEED_FILES[feed_type]
    target.write_text(csv_text.lstrip("\ufeff").strip() + "\n", encoding="utf-8")

    invalidate_nse_pulse_cache()
    result = dict(load_nse_market_pulse(use_cache=False))
    result["uploaded_feed"] = feed_type
    result["uploaded_rows"] = len(parsed)
    return result


class NseMarketWatchSnapshotAdapter(MarketDataProvider):
    """
    Read-only snapshot provider backed by official user-supplied NSE India CSV exports:
    NIFTY 50 Equity Market Watch, Pre-Open Book, Top Gainers/Losers, and 52W High/Low.
    All quotes carry honest CSV_IMPORTED / IMPORTED provenance.
    """

    metadata = ProviderMetadata(
        id="nse_market_watch",
        name="NSE India Market Watch & Pre-Open CSV Snapshot",
        configured=True,
        requires_subscription=False,
        supported_exchanges=["NSE"],
        supported_frequencies=["snapshot"],
        source_type=DataSourceType.IMPORTED,
        docs_url="https://www.nseindia.com/market-data/live-equity-market",
        status_message=(
            "Active — Official NSE India NIFTY 50 Equity Market Watch & Pre-Open CSV snapshot "
            f"(CSV_IMPORTED, {PULSE_AS_OF})."
        ),
    )

    def _snapshot_ts(self) -> datetime:
        y, m, d = (int(p) for p in PULSE_AS_OF.split("-"))
        return datetime(y, m, d, 10, 0, 0, tzinfo=timezone.utc)

    def _build_quote_map(self) -> dict[str, QuoteSnapshot]:
        pulse = load_nse_market_pulse()
        ts = self._snapshot_ts()
        now_utc = datetime.now(timezone.utc)
        qmap: dict[str, QuoteSnapshot] = {}

        def _add_full(iid: str, symbol: str, row: dict[str, Any]) -> None:
            ltp = Decimal(f"{float(row['ltp']):.2f}")
            prev_c = Decimal(f"{float(row.get('prev_close') or row['ltp']):.2f}")
            chg = (
                Decimal(f"{float(row['change']):.2f}")
                if row.get("change") is not None
                else (ltp - prev_c)
            )
            qmap[iid] = QuoteSnapshot(
                exchange="NSE",
                instrument_id=iid,
                symbol=symbol,
                last_price=ltp,
                prev_close=prev_c,
                change=chg,
                change_pct=round(float(row["change_pct"]) / 100.0, 6),
                open=Decimal(f"{float(row.get('open') or row['ltp']):.2f}"),
                high=Decimal(f"{float(row.get('high') or row['ltp']):.2f}"),
                low=Decimal(f"{float(row.get('low') or row['ltp']):.2f}"),
                volume=int(row.get("volume") or 0),
                timestamp=ts,
                data_provider=self.metadata.id,
                data_source_type=DataSourceType.IMPORTED,
                delay_seconds=0,
                retrieved_at=now_utc,
                quality_status=DataQualityStatus.VERIFIED,
            )

        # Lower-priority fallback feeds first (only populate if missing from NIFTY 50)
        for row in pulse.get("week52_highs", []) + pulse.get("week52_lows", []):
            iid = f"NSE:{row['symbol']}"
            if iid not in qmap:
                ltp_f = float(row["ltp"])
                chg_pct_frac = float(row["change_pct"]) / 100.0
                prev_f = ltp_f / (1.0 + chg_pct_frac) if (1.0 + chg_pct_frac) > 0 else ltp_f
                qmap[iid] = QuoteSnapshot(
                    exchange="NSE",
                    instrument_id=iid,
                    symbol=row["symbol"],
                    last_price=Decimal(f"{ltp_f:.2f}"),
                    prev_close=Decimal(f"{prev_f:.2f}"),
                    change=Decimal(f"{(ltp_f - prev_f):.2f}"),
                    change_pct=round(chg_pct_frac, 6),
                    open=Decimal(f"{ltp_f:.2f}"),
                    high=Decimal(f"{float(row.get('new_52w_price') or ltp_f):.2f}"),
                    low=Decimal(f"{ltp_f:.2f}"),
                    volume=0,
                    timestamp=ts,
                    data_provider=self.metadata.id,
                    data_source_type=DataSourceType.IMPORTED,
                    delay_seconds=0,
                    retrieved_at=now_utc,
                    quality_status=DataQualityStatus.VERIFIED,
                )

        for row in pulse.get("top_gainers", []) + pulse.get("top_losers", []):
            _add_full(f"NSE:{row['symbol']}", row["symbol"], row)

        # Highest-priority: official NIFTY 50 Market Watch (index + 50 constituents)
        idx_row = pulse.get("nifty50_index")
        if idx_row is not None:
            _add_full("NSE:NIFTY50", "NIFTY 50", idx_row)

        for row in pulse.get("nifty50_constituents", []):
            _add_full(f"NSE:{row['symbol']}", row["symbol"], row)

        return qmap

    def get_instruments(self) -> list[InstrumentSpec]:
        pulse = load_nse_market_pulse()
        specs: list[InstrumentSpec] = []
        if pulse.get("nifty50_index") is not None:
            specs.append(
                InstrumentSpec(
                    id="NSE:NIFTY50",
                    exchange="NSE",
                    symbol="NIFTY 50",
                    exchange_token="NIFTY50",
                    name="NIFTY 50 Index",
                    instrument_type="INDEX",
                    sector="Benchmark",
                    currency="INR",
                )
            )
        for row in pulse.get("nifty50_constituents", []):
            sym = row["symbol"]
            specs.append(
                InstrumentSpec(
                    id=f"NSE:{sym}",
                    exchange="NSE",
                    symbol=sym,
                    exchange_token=sym,
                    name=sym,
                    instrument_type="EQUITY",
                    sector="NIFTY 50",
                    currency="INR",
                )
            )
        return specs

    def get_quotes(self, instrument_ids: list[str]) -> list[QuoteSnapshot]:
        qmap = self._build_quote_map()
        out: list[QuoteSnapshot] = []
        for iid in instrument_ids:
            q = qmap.get(iid)
            if q is not None:
                out.append(q)
        if not out:
            raise DataUnavailableError(
                self.metadata.id,
                f"Requested symbol(s) {instrument_ids} not found in the uploaded NSE Market Watch CSV snapshot.",
                docs_url=self.metadata.docs_url,
            )
        return out

    def get_indices(self) -> list[QuoteSnapshot]:
        qmap = self._build_quote_map()
        idx = qmap.get("NSE:NIFTY50")
        return [idx] if idx is not None else []

    def get_historical_ohlcv(
        self,
        instrument_id: str,
        timeframe: str = "1d",
        start_date: str | None = None,
        end_date: str | None = None,
    ) -> list[OHLCVBar]:
        raise DataUnavailableError(
            self.metadata.id,
            "NSE Market Watch CSV is a single-session snapshot. Use 'eod_bhavcopy' or 'csv_imported' for multi-day historical OHLCV bars.",
            docs_url=self.metadata.docs_url,
        )

    def get_intraday_data(
        self,
        instrument_id: str,
        timeframe: str = "15m",
        start_date: str | None = None,
        end_date: str | None = None,
    ) -> list[OHLCVBar]:
        raise DataUnavailableError(
            self.metadata.id,
            "NSE Market Watch CSV is a single-session snapshot. Use 'eod_bhavcopy' or 'csv_imported' for multi-day historical OHLCV bars.",
            docs_url=self.metadata.docs_url,
        )

    def get_market_status(self) -> dict:
        return {
            **indian_equity_session_status(),
            "provider": self.metadata.id,
            "data_source_type": DataSourceType.IMPORTED.value,
        }

    def get_corporate_actions(self, instrument_id: str) -> list[dict]:
        return []
