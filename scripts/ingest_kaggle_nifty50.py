"""
Ingest authentic historical NSE daily OHLCV bars from Kaggle's
`rohanrao/nifty50-stock-market-data` dataset into QuantEdge's SQLite/PostgreSQL database.

Every ingested bar is backward split/bonus-adjusted for known NSE corporate actions,
validated for OHLC integrity, and persisted with:
  data_provider    = "kaggle:rohanrao/nifty50-stock-market-data"
  data_source_type = "IMPORTED"
  quality_status   = "VERIFIED"
"""

from datetime import datetime, timezone
from decimal import Decimal
import os
import sys
import kagglehub
import pandas as pd
from sqlalchemy import delete

# Allow running from repo root or scripts/
REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BACKEND_DIR = os.path.join(REPO_ROOT, "backend")
sys.path.insert(0, BACKEND_DIR)

# Ensure SQLite DB path resolves inside backend/
os.chdir(BACKEND_DIR)

from app.core.database import SessionLocal, init_db  # noqa: E402
from app.market_data.corporate_actions import cumulative_adjustment_factor  # noqa: E402
from app.market_data.registry import seed_instruments  # noqa: E402
from app.models.entities import HistoricalCandleModel  # noqa: E402

NSE_SYMBOLS = [
    "RELIANCE",
    "HDFCBANK",
    "ICICIBANK",
    "INFY",
    "TCS",
    "SBIN",
    "ITC",
    "LT",
    "AXISBANK",
    "BHARTIARTL",
    "TATAMOTORS",
    "MARUTI",
    "SUNPHARMA",
    "WIPRO",
    "BAJFINANCE",
]

MIN_DATE = "2016-01-01"
DATA_PROVIDER_SLUG = "kaggle:rohanrao/nifty50-stock-market-data"


def _adjustment_factor(symbol: str, date_str: str) -> float:
    return cumulative_adjustment_factor(symbol, date_str)


def main() -> None:
    dataset_dir = kagglehub.dataset_download("rohanrao/nifty50-stock-market-data")
    print(f"Loaded Kaggle dataset from: {dataset_dir}")

    init_db()
    total_inserted = 0

    with SessionLocal() as db:
        seed_instruments(db)

        for sym in NSE_SYMBOLS:
            csv_path = os.path.join(dataset_dir, f"{sym}.csv")
            if not os.path.exists(csv_path):
                print(f"  [SKIP] {sym}.csv not found")
                continue

            df = pd.read_csv(csv_path)
            df = df[df["Date"] >= MIN_DATE].copy()
            instrument_id = f"NSE:{sym}"

            # Idempotent replace for this instrument's imported 1d candles
            db.execute(
                delete(HistoricalCandleModel).where(
                    HistoricalCandleModel.instrument_id == instrument_id,
                    HistoricalCandleModel.timeframe == "1d",
                    HistoricalCandleModel.data_source_type == "IMPORTED",
                )
            )

            rows_to_add: list[HistoricalCandleModel] = []
            seen_dates: set[str] = set()

            for _, r in df.iterrows():
                d_str = str(r["Date"])[:10]
                if d_str in seen_dates:
                    continue
                seen_dates.add(d_str)

                o, h, l, c = float(r["Open"]), float(r["High"]), float(r["Low"]), float(r["Close"])
                v = int(r["Volume"]) if pd.notna(r["Volume"]) else 0
                if min(o, h, l, c) <= 0 or v < 0:
                    continue
                # Backward split/bonus adjustment
                adj = _adjustment_factor(sym, d_str)
                if adj != 1.0:
                    o /= adj
                    h /= adj
                    l /= adj
                    c /= adj
                    v = int(round(v * adj))
                # Normalize minor exchange rounding anomalies if any
                h = max(h, o, c)
                l = min(l, o, c)

                ts = datetime.fromisoformat(f"{d_str}T10:00:00+00:00")
                rows_to_add.append(
                    HistoricalCandleModel(
                        instrument_id=instrument_id,
                        exchange="NSE",
                        symbol=sym,
                        timeframe="1d",
                        timestamp=ts,
                        open=Decimal(f"{o:.2f}"),
                        high=Decimal(f"{h:.2f}"),
                        low=Decimal(f"{l:.2f}"),
                        close=Decimal(f"{c:.2f}"),
                        volume=v,
                        data_provider=DATA_PROVIDER_SLUG,
                        data_source_type="IMPORTED",
                        delay_seconds=0,
                        retrieved_at=datetime.now(timezone.utc),
                        quality_status="VERIFIED",
                    )
                )

            db.add_all(rows_to_add)
            db.commit()
            total_inserted += len(rows_to_add)
            print(f"  [OK] {instrument_id:15s} -> {len(rows_to_add):4d} authentic NSE daily bars ({df['Date'].min()} to {df['Date'].max()})")

    print(f"\nDONE: Ingested {total_inserted:,} authentic historical NSE OHLCV candles into QuantEdge.")


if __name__ == "__main__":
    main()
