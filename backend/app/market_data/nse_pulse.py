"""Official NSE India Market Pulse CSV snapshot parser & breadth analytics (CSV_IMPORTED)."""

from __future__ import annotations

import csv
import io
from pathlib import Path
from typing import Any, Literal

PulseFeedType = Literal["gainers", "losers", "52w_high", "52w_low"]

PULSE_DATA_DIR = Path(__file__).resolve().parents[2] / "data" / "nse_pulse"
PULSE_AS_OF = "2026-12-29"

FEED_FILES: dict[PulseFeedType, str] = {
    "52w_high": "nse_52w_high_2026-12-29.csv",
    "52w_low": "nse_52w_low_2026-12-29.csv",
    "gainers": "nse_top_gainers_2026-12-29.csv",
    "losers": "nse_top_losers_2026-12-29.csv",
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


def _read_feed(feed_type: PulseFeedType) -> list[dict[str, Any]]:
    path = PULSE_DATA_DIR / FEED_FILES[feed_type]
    if not path.exists():
        return []
    text = path.read_text(encoding="utf-8-sig")
    if feed_type == "52w_high":
        return parse_52w_csv(text, "high")
    if feed_type == "52w_low":
        return parse_52w_csv(text, "low")
    return parse_movers_csv(text)


def load_nse_market_pulse() -> dict[str, Any]:
    """Load all 4 NSE Market Pulse CSV snapshots and compute market breadth metrics."""
    highs = _read_feed("52w_high")
    lows = _read_feed("52w_low")
    gainers = _read_feed("gainers")
    losers = _read_feed("losers")

    high_count = len(highs)
    low_count = len(lows)
    total_extremes = high_count + low_count
    hl_ratio = round(high_count / low_count, 3) if low_count > 0 else float(high_count)
    high_share = round((high_count / total_extremes) * 100.0, 1) if total_extremes > 0 else 0.0

    top_gainer = max(gainers, key=lambda r: r["change_pct"]) if gainers else None
    top_loser = min(losers, key=lambda r: r["change_pct"]) if losers else None
    gainers_turnover_cr = round(sum(r["value_cr"] for r in gainers), 2)
    losers_turnover_cr = round(sum(r["value_cr"] for r in losers), 2)

    return {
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
        },
        "top_gainers": gainers,
        "top_losers": losers,
        "week52_highs": highs,
        "week52_lows": lows,
    }


def update_nse_pulse_feed(feed_type: PulseFeedType, csv_text: str) -> dict[str, Any]:
    """Validate and persist a fresh NSE Market Pulse CSV upload, then return updated pulse."""
    if feed_type == "52w_high":
        parsed = parse_52w_csv(csv_text, "high")
    elif feed_type == "52w_low":
        parsed = parse_52w_csv(csv_text, "low")
    elif feed_type in ("gainers", "losers"):
        parsed = parse_movers_csv(csv_text)
    else:
        raise ValueError(f"Unsupported feed_type: {feed_type}")

    PULSE_DATA_DIR.mkdir(parents=True, exist_ok=True)
    target = PULSE_DATA_DIR / FEED_FILES[feed_type]
    target.write_text(csv_text.lstrip("\ufeff").strip() + "\n", encoding="utf-8")

    result = load_nse_market_pulse()
    result["uploaded_feed"] = feed_type
    result["uploaded_rows"] = len(parsed)
    return result
