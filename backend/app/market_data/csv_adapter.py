"""Validated CSV historical dataset importer & provider (data_source_type=IMPORTED)."""

import csv
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
import gzip
import io
from pathlib import Path
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.market_data.base import (
    DataQualityStatus,
    DataSourceType,
    DataUnavailableError,
    OHLCVBar,
    ProviderMetadata,
)
from app.models.entities import HistoricalCandleModel, InstrumentModel

REQUIRED_COLUMNS = {"timestamp", "open", "high", "low", "close", "volume"}


def validate_and_import_csv(
    db: Session,
    instrument_id: str,
    timeframe: str,
    csv_text: str,
    provider_label: str = "csv_imported",
) -> dict:
    """
    Validate and ingest an OHLCV CSV file into `historical_candles`.
    Rejects malformed rows, negative prices, or violated OHLC bounds (high < max(O,C) or low > min(O,C)).
    """
    inst = db.get(InstrumentModel, instrument_id)
    if inst is None:
        raise ValueError(f"Unknown instrument '{instrument_id}'. Register or choose a valid NSE/BSE instrument.")

    reader = csv.DictReader(io.StringIO(csv_text.strip()))
    if not reader.fieldnames:
        raise ValueError("CSV file is empty or missing a header row.")

    normalized_headers = {h.strip().lower() for h in reader.fieldnames if h}
    missing = REQUIRED_COLUMNS - normalized_headers
    if missing:
        raise ValueError(f"CSV missing required columns: {sorted(missing)}")

    inserted = 0
    skipped = 0
    errors: list[str] = []
    parsed_rows: list[HistoricalCandleModel] = []

    for row_num, raw_row in enumerate(reader, start=2):
        row = {k.strip().lower(): (v.strip() if v is not None else "") for k, v in raw_row.items() if k}
        try:
            ts_str = row["timestamp"]
            ts = datetime.fromisoformat(ts_str.replace("Z", "+00:00"))
            if ts.tzinfo is None:
                ts = ts.replace(tzinfo=timezone.utc)

            o = Decimal(row["open"])
            h = Decimal(row["high"])
            l = Decimal(row["low"])
            c = Decimal(row["close"])
            v = int(float(row["volume"]))
        except (ValueError, InvalidOperation) as exc:
            errors.append(f"Row {row_num}: parse error ({exc})")
            continue

        if o <= 0 or h <= 0 or l <= 0 or c <= 0:
            errors.append(f"Row {row_num}: OHLC prices must be strictly positive")
            continue
        if h < max(o, c) or l > min(o, c) or h < l:
            errors.append(f"Row {row_num}: OHLC integrity violation (H={h}, L={l}, O={o}, C={c})")
            continue
        if v < 0:
            errors.append(f"Row {row_num}: volume cannot be negative")
            continue

        existing = db.scalar(
            select(HistoricalCandleModel.id).where(
                HistoricalCandleModel.instrument_id == instrument_id,
                HistoricalCandleModel.timeframe == timeframe,
                HistoricalCandleModel.timestamp == ts,
                HistoricalCandleModel.data_provider == provider_label,
            )
        )
        if existing is not None:
            skipped += 1
            continue

        parsed_rows.append(
            HistoricalCandleModel(
                instrument_id=inst.id,
                exchange=inst.exchange,
                symbol=inst.symbol,
                timeframe=timeframe,
                timestamp=ts,
                open=o,
                high=h,
                low=l,
                close=c,
                volume=v,
                data_provider=provider_label,
                data_source_type=DataSourceType.IMPORTED.value,
                delay_seconds=0,
                quality_status=DataQualityStatus.VERIFIED.value,
            )
        )

    if errors and not parsed_rows:
        raise ValueError("CSV validation failed: " + "; ".join(errors[:5]))

    db.add_all(parsed_rows)
    db.commit()
    inserted = len(parsed_rows)
    return {
        "instrument_id": instrument_id,
        "timeframe": timeframe,
        "data_provider": provider_label,
        "data_source_type": DataSourceType.IMPORTED.value,
        "inserted_rows": inserted,
        "skipped_duplicates": skipped,
        "validation_warnings": errors[:10],
    }


def seed_bundled_kaggle_candles(db: Session) -> int:
    """Idempotently load bundled 2016–2021 Kaggle NSE daily OHLCV bars when none exist."""
    existing = db.scalar(
        select(HistoricalCandleModel.id)
        .where(HistoricalCandleModel.data_source_type == DataSourceType.IMPORTED.value)
        .limit(1)
    )
    if existing is not None:
        return 0

    bundle_path = Path(__file__).resolve().parents[2] / "data" / "kaggle_nse_ohlcv_2016_2021.csv.gz"
    if not bundle_path.exists():
        return 0

    now = datetime.now(timezone.utc)
    batch: list[dict] = []
    inserted = 0
    with gzip.open(bundle_path, "rt", encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        for row in reader:
            ts = datetime.fromisoformat(row["timestamp"])
            if ts.tzinfo is None:
                ts = ts.replace(tzinfo=timezone.utc)
            batch.append(
                {
                    "instrument_id": row["instrument_id"],
                    "exchange": row["exchange"],
                    "symbol": row["symbol"],
                    "timeframe": row["timeframe"],
                    "timestamp": ts,
                    "open": Decimal(row["open"]),
                    "high": Decimal(row["high"]),
                    "low": Decimal(row["low"]),
                    "close": Decimal(row["close"]),
                    "volume": int(float(row["volume"])),
                    "data_provider": "kaggle:rohanrao/nifty50-stock-market-data",
                    "data_source_type": DataSourceType.IMPORTED.value,
                    "delay_seconds": 0,
                    "retrieved_at": now,
                    "quality_status": DataQualityStatus.VERIFIED.value,
                }
            )
            if len(batch) >= 2000:
                db.bulk_insert_mappings(HistoricalCandleModel, batch)
                inserted += len(batch)
                batch.clear()
        if batch:
            db.bulk_insert_mappings(HistoricalCandleModel, batch)
            inserted += len(batch)
    db.commit()
    return inserted


def read_imported_candles(
    db: Session,
    instrument_id: str,
    timeframe: str = "1d",
    start_date: str | None = None,
    end_date: str | None = None,
) -> list[OHLCVBar]:
    stmt = (
        select(HistoricalCandleModel)
        .where(
            HistoricalCandleModel.instrument_id == instrument_id,
            HistoricalCandleModel.timeframe == timeframe,
            HistoricalCandleModel.data_source_type == DataSourceType.IMPORTED.value,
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
            "csv_imported",
            f"No imported CSV candles found for {instrument_id} ({timeframe}). Upload a validated CSV first.",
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
            data_source_type=DataSourceType.IMPORTED,
            delay_seconds=0,
            retrieved_at=r.retrieved_at,
            quality_status=DataQualityStatus.VERIFIED,
        )
        for r in rows
    ]


CSV_PROVIDER_METADATA = ProviderMetadata(
    id="csv_imported",
    name="CSV Historical Dataset Importer",
    configured=True,
    requires_subscription=False,
    supported_exchanges=["NSE", "BSE"],
    supported_frequencies=["1m", "5m", "15m", "30m", "1h", "1d"],
    source_type=DataSourceType.IMPORTED,
    docs_url="https://github.com/vishnuatgit/QuantEdge",
    status_message="Ready — upload validated OHLCV CSV files for any NSE/BSE instrument",
)
