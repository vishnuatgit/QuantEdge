"""Standalone CLI entrypoint for QuantEdge's free background paper-trading worker.

Usage:
  python -m app.execution.worker_cli --once
  python -m app.execution.worker_cli --interval 30
"""

import argparse
import json
import time

from app.core.database import init_db
from app.execution.worker import paper_worker


def main() -> int:
    parser = argparse.ArgumentParser(description="Run QuantEdge paper-trading background worker.")
    parser.add_argument("--once", action="store_true", help="Execute a single cycle and exit.")
    parser.add_argument("--interval", type=int, default=30, help="Seconds between cycles.")
    parser.add_argument("--provider", default="quantedge_sample", help="Market data provider ID.")
    args = parser.parse_args()

    init_db()
    if args.once:
        summary = paper_worker.run_now(provider_id=args.provider)
        print(json.dumps(summary, indent=2))
        return 0

    interval = max(5, args.interval)
    print(f"Starting QuantEdge standalone paper worker (interval={interval}s, provider={args.provider})")
    try:
        while True:
            summary = paper_worker.run_now(provider_id=args.provider)
            print(json.dumps(summary), flush=True)
            time.sleep(interval)
    except KeyboardInterrupt:
        print("\nStopped paper worker cleanly.")
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
