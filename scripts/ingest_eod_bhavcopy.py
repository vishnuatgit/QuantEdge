#!/usr/bin/env python3
"""
Automated Daily NSE/BSE EOD Bhavcopy CSV Ingestion CLI (idempotent, cron-ready).

Usage:
  python scripts/ingest_eod_bhavcopy.py --file path/to/BhavCopy_NSE_CM.csv
  python scripts/ingest_eod_bhavcopy.py --dir path/to/bhavcopies/ --no-corporate-actions

Schedules cleanly via Linux cron or Windows Task Scheduler after market close (e.g. 18:30 IST).
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import SessionLocal, init_db  # noqa: E402
from app.market_data.bhavcopy_importer import import_bhavcopy_csv  # noqa: E402
from app.market_data.registry import seed_instruments  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Ingest official NSE/BSE EOD Bhavcopy CSVs into QuantEdge.")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--file", type=Path, help="Single Bhavcopy CSV file path.")
    group.add_argument("--dir", type=Path, help="Directory of *.csv Bhavcopy files to ingest.")
    parser.add_argument("--exchange-hint", choices=["NSE", "BSE"], default=None)
    parser.add_argument("--trade-date", default=None, help="Optional YYYY-MM-DD override for legacy BSE CSV.")
    parser.add_argument("--no-corporate-actions", action="store_true", help="Skip split/bonus adjustment.")
    args = parser.parse_args()

    files = [args.file] if args.file else sorted(args.dir.glob("*.csv"))
    if not files:
        print("No CSV files found to ingest.", file=sys.stderr)
        return 1

    init_db()
    summaries = []
    with SessionLocal() as db:
        seed_instruments(db)
        for path in files:
            if not path.exists():
                print(f"Skipping missing file: {path}", file=sys.stderr)
                continue
            csv_text = path.read_text(encoding="utf-8-sig", errors="replace")
            res = import_bhavcopy_csv(
                db,
                csv_text=csv_text,
                exchange_hint=args.exchange_hint,
                trade_date=args.trade_date,
                apply_corporate_actions=not args.no_corporate_actions,
            )
            res["file"] = str(path)
            summaries.append(res)

    print(json.dumps({"ingested_files": len(summaries), "results": summaries}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
