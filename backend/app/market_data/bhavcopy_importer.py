"""Official NSE & BSE public EOD Bhavcopy CSV importer (zero scraping, zero paid feeds).

Supports all 3 standard public exchange archive formats:
  1. `nse_udiff` / `bse_udiff` — modern SEBI UDiFF CM Bhavcopy CSV
     (TckrSymb, OpnPric, HghPric, LwPric, ClsPric, TtlTradgVol, TradDt, optional SctySrs/Src/FinInstrmId)
  2. `nse_legacy` — classic NSE CM Bhavcopy (`cmDDMMMYYYYbhav.csv`)
     (SYMBOL, SERIES, OPEN, HIGH, LOW, CLOSE, TOTTRDQTY, TIMESTAMP)
  3. `bse_legacy` — classic BSE Equity Bhavcopy (`EQDDMMYY.CSV`)
     (SC_CODE, OPEN, HIGH, LOW, CLOSE, NO_OF_SHRS, optional TRADING_DATE/DATE)

Strict exchange separation:
  - NSE rows match InstrumentModel(exchange="NSE", symbol=<ticker>)
  - BSE rows match InstrumentModel(exchange="BSE", exchange_token=<scrip_code>)
"""

import csv
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
import io
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.market_data.base import (
    DataQualityStatus,
    DataSourceType,
    DataUnavailableError,
    OHLCVBar,
    ProviderMetadata,
)
from app.market_data.corporate_actions import adjust_ohlcv_bar
from app.models.entities import HistoricalCandleModel, InstrumentModel

_NSE_EQUITY_SERIES = {"EQ", "BE"}

EOD_BHAVCOPY_PROVIDER_METADATA = ProviderMetadata(
    id="eod_bhavcopy",
    name="Official NSE/BSE EOD Bhavcopy Archive",
    configured=True,
    requires_subscription=False,
    supported_exchanges=["NSE", "BSE"],
    supported_frequencies=["1d"],
    source_type=DataSourceType.END_OF_DAY,
    docs_url="https://www.nseindia.com/all-reports",
    status_message=(
        "Ready — upload official NSE (UDiFF / Legacy) or BSE EOD Bhavcopy CSVs "
        "(official public archives)"
    ),
)


def _parse_trade_date(raw: str) -> date:
    s = raw.strip()
    if not s:
        raise ValueError("Empty trade date")
    # Handle ISO datetime/date strings like 2026-12-28 or 2026-12-28T00:00:00Z
    if len(s) >= 10 and s[4] == "-" and s[7] == "-":
        return date.fromisoformat(s[:10])
    for fmt in ("%d-%b-%Y", "%d-%B-%Y", "%d/%m/%Y", "%d-%m-%Y", "%Y%m%d"):
        try:
            return datetime.strptime(s.title() if "%b" in fmt or "%B" in fmt else s, fmt).date()
        except ValueError:
            continue
    raise ValueError(f"Unrecognized trade date format: '{raw}'")


def _detect_format(headers: set[str], exchange_hint: str | None = None) -> str:
    udiff_req = {"TCKRSYMB", "OPNPRIC", "HGHPRIC", "LWPRIC", "CLSPRIC", "TTLTRADGVOL", "TRADDT"}
    nse_legacy_req = {"SYMBOL", "SERIES", "OPEN", "HIGH", "LOW", "CLOSE", "TOTTRDQTY", "TIMESTAMP"}
    bse_legacy_req = {"SC_CODE", "OPEN", "HIGH", "LOW", "CLOSE", "NO_OF_SHRS"}

    if udiff_req.issubset(headers):
        if exchange_hint and exchange_hint.strip().upper() == "BSE":
            return "bse_udiff"
        return "nse_udiff"
    if nse_legacy_req.issubset(headers):
        return "nse_legacy"
    if bse_legacy_req.issubset(headers):
        return "bse_legacy"
    raise ValueError(
        "Unrecognized Bhavcopy CSV schema. Expected NSE UDiFF (TckrSymb, OpnPric, HghPric, "
        "LwPric, ClsPric, TtlTradgVol, TradDt), NSE Legacy (SYMBOL, SERIES, OPEN, HIGH, LOW, "
        "CLOSE, TOTTRDQTY, TIMESTAMP), or BSE Legacy (SC_CODE, OPEN, HIGH, LOW, CLOSE, NO_OF_SHRS)."
    )


def import_bhavcopy_csv(
    db: Session,
    csv_text: str,
    exchange_hint: str | None = None,
    trade_date: str | None = None,
    apply_corporate_actions: bool = True,
) -> dict:
    """Validate and import an official NSE/BSE EOD Bhavcopy CSV into `historical_candles`."""
    cleaned = csv_text.lstrip("\ufeff").strip()
    if not cleaned:
        raise ValueError("Bhavcopy CSV file is empty.")

    reader = csv.DictReader(io.StringIO(cleaned))
    if not reader.fieldnames:
        raise ValueError("Bhavcopy CSV is missing a header row.")

    normalized_headers = {h.strip().upper() for h in reader.fieldnames if h}
    detected_format = _detect_format(normalized_headers, exchange_hint=exchange_hint)

    fallback_date: date | None = _parse_trade_date(trade_date) if trade_date else None

    # Pre-load active instruments keyed strictly by exchange identity
    nse_by_symbol: dict[str, InstrumentModel] = {}
    bse_by_token: dict[str, InstrumentModel] = {}
    for inst in db.scalars(select(InstrumentModel).where(InstrumentModel.is_active.is_(True))):
        if inst.exchange == "NSE":
            nse_by_symbol[inst.symbol.upper()] = inst
        elif inst.exchange == "BSE":
            bse_by_token[inst.exchange_token.upper()] = inst

    inserted_rows: list[HistoricalCandleModel] = []
    skipped_duplicates = 0
    unmatched_tokens: list[str] = []
    unmatched_seen: set[str] = set()
    warnings: list[str] = []
    seen_keys: set[tuple[str, datetime, str]] = set()
    resolved_exchange = "BSE" if detected_format.startswith("bse") else "NSE"

    for row_num, raw_row in enumerate(reader, start=2):
        row = {
            k.strip().upper(): (v.strip() if v is not None else "")
            for k, v in raw_row.items()
            if k
        }

        row_exchange = resolved_exchange
        token_key = ""
        row_date: date | None = None

        try:
            if detected_format in {"nse_udiff", "bse_udiff"}:
                src_val = row.get("SRC", "").upper()
                if src_val == "BSE" or detected_format == "bse_udiff":
                    row_exchange = "BSE"
                    resolved_exchange = "BSE"
                else:
                    row_exchange = "NSE"

                series = row.get("SCTYSRS", "").upper()
                if series and row_exchange == "NSE" and series not in _NSE_EQUITY_SERIES:
                    continue

                row_date = _parse_trade_date(row["TRADDT"])
                if row_exchange == "BSE":
                    token_key = (row.get("FININSTRMID") or row.get("TCKRSYMB") or "").upper()
                    inst = bse_by_token.get(token_key)
                else:
                    token_key = row["TCKRSYMB"].upper()
                    inst = nse_by_symbol.get(token_key)

                o = Decimal(row["OPNPRIC"])
                h = Decimal(row["HGHPRIC"])
                l = Decimal(row["LWPRIC"])
                c = Decimal(row["CLSPRIC"])
                v = int(float(row["TTLTRADGVOL"]))

            elif detected_format == "nse_legacy":
                series = row.get("SERIES", "").upper()
                if series not in _NSE_EQUITY_SERIES:
                    continue
                row_exchange = "NSE"
                token_key = row["SYMBOL"].upper()
                inst = nse_by_symbol.get(token_key)
                row_date = _parse_trade_date(row["TIMESTAMP"])
                o = Decimal(row["OPEN"])
                h = Decimal(row["HIGH"])
                l = Decimal(row["LOW"])
                c = Decimal(row["CLOSE"])
                v = int(float(row["TOTTRDQTY"]))

            else:  # bse_legacy
                row_exchange = "BSE"
                token_key = row["SC_CODE"].upper()
                inst = bse_by_token.get(token_key)
                raw_dt = row.get("TRADING_DATE") or row.get("DATE") or ""
                if raw_dt:
                    row_date = _parse_trade_date(raw_dt)
                elif fallback_date is not None:
                    row_date = fallback_date
                else:
                    raise ValueError(
                        "BSE legacy Bhavcopy CSV has no date column; please provide trade_date (YYYY-MM-DD)."
                    )
                o = Decimal(row["OPEN"])
                h = Decimal(row["HIGH"])
                l = Decimal(row["LOW"])
                c = Decimal(row["CLOSE"])
                v = int(float(row["NO_OF_SHRS"]))

        except (ValueError, InvalidOperation, KeyError) as exc:
            if "no date column" in str(exc):
                raise
            warnings.append(f"Row {row_num}: parse error ({exc})")
            continue

        if inst is None:
            if token_key and token_key not in unmatched_seen:
                unmatched_seen.add(token_key)
                unmatched_tokens.append(token_key)
            continue

        if o <= 0 or h <= 0 or l <= 0 or c <= 0:
            warnings.append(f"Row {row_num} ({token_key}): non-positive OHLC price skipped")
            continue
        if h < max(o, c) or l > min(o, c) or h < l:
            warnings.append(f"Row {row_num} ({token_key}): OHLC integrity violation skipped")
            continue
        if v < 0:
            warnings.append(f"Row {row_num} ({token_key}): negative volume skipped")
            continue

        if apply_corporate_actions and row_exchange == "NSE":
            o, h, l, c, v, _factor = adjust_ohlcv_bar(
                symbol=inst.symbol,
                bar_date=row_date.isoformat(),
                open_=o,
                high=h,
                low=l,
                close=c,
                volume=v,
            )

        ts = datetime.fromisoformat(f"{row_date.isoformat()}T10:00:00+00:00")
        provider_slug = "bse_eod_bhavcopy" if row_exchange == "BSE" else "nse_eod_bhavcopy"

        mem_key = (inst.id, ts, provider_slug)
        if mem_key in seen_keys:
            skipped_duplicates += 1
            continue
        seen_keys.add(mem_key)

        existing = db.scalar(
            select(HistoricalCandleModel.id).where(
                HistoricalCandleModel.instrument_id == inst.id,
                HistoricalCandleModel.timeframe == "1d",
                HistoricalCandleModel.timestamp == ts,
                HistoricalCandleModel.data_provider == provider_slug,
            )
        )
        if existing is not None:
            skipped_duplicates += 1
            continue

        inserted_rows.append(
            HistoricalCandleModel(
                instrument_id=inst.id,
                exchange=inst.exchange,
                symbol=inst.symbol,
                timeframe="1d",
                timestamp=ts,
                open=o,
                high=h,
                low=l,
                close=c,
                volume=v,
                data_provider=provider_slug,
                data_source_type=DataSourceType.END_OF_DAY.value,
                delay_seconds=0,
                quality_status=DataQualityStatus.VERIFIED.value,
            )
        )

    if inserted_rows:
        db.add_all(inserted_rows)
        db.commit()

    provider_out = "bse_eod_bhavcopy" if resolved_exchange == "BSE" else "nse_eod_bhavcopy"
    return {
        "exchange": resolved_exchange,
        "detected_format": detected_format,
        "data_provider": provider_out,
        "data_source_type": DataSourceType.END_OF_DAY.value,
        "corporate_actions_applied": bool(apply_corporate_actions),
        "inserted_rows": len(inserted_rows),
        "skipped_duplicates": skipped_duplicates,
        "unmatched_count": len(unmatched_tokens),
        "unmatched_instruments": unmatched_tokens[:20],
        "validation_warnings": warnings[:10],
    }


def read_eod_bhavcopy_candles(
    db: Session,
    instrument_id: str,
    timeframe: str = "1d",
    start_date: str | None = None,
    end_date: str | None = None,
) -> list[OHLCVBar]:
    """Read persisted official NSE/BSE EOD Bhavcopy bars for an instrument."""
    stmt = (
        select(HistoricalCandleModel)
        .where(
            HistoricalCandleModel.instrument_id == instrument_id,
            HistoricalCandleModel.timeframe == timeframe,
            HistoricalCandleModel.data_source_type == DataSourceType.END_OF_DAY.value,
        )
        .order_by(HistoricalCandleModel.timestamp.asc())
    )
    rows = list(db.scalars(stmt))
    if start_date:
        rows = [r for r in rows if r.timestamp.date().isoformat() >= start_date]
    if end_date:
        rows = [r for r in rows if r.timestamp.date().isoformat() <= end_date]
    if not rows:
        raise DataUnavailableError(
            "eod_bhavcopy",
            f"No EOD Bhavcopy candles found for {instrument_id} ({timeframe}). Upload an official NSE/BSE Bhavcopy CSV first.",
        )
    return [
        OHLCVBar(
            exchange=r.exchange,
            instrument_id=r.instrument_id,
            symbol=r.symbol,
            timestamp=r.timestamp if r.timestamp.tzinfo else r.timestamp.replace(tzinfo=timezone.utc),
            open=r.open,
            high=r.high,
            low=r.low,
            close=r.close,
            volume=r.volume,
            data_provider=r.data_provider,
            data_frequency=r.timeframe,
            data_source_type=DataSourceType.END_OF_DAY,
            delay_seconds=0,
            retrieved_at=r.retrieved_at,
            quality_status=DataQualityStatus.VERIFIED,
        )
        for r in rows
    ]
