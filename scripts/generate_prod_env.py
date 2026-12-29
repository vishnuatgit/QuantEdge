"""Generate a hardened, zero-cost production .env file using Python stdlib secrets."""

import argparse
from pathlib import Path
import secrets
import sys


def render_prod_env(origin: str) -> str:
    clean_origin = origin.strip().rstrip("/")
    jwt_secret = secrets.token_urlsafe(64)
    pg_password = secrets.token_urlsafe(24)
    lines = [
        "# =============================================================================",
        "# QuantEdge Production Environment (Generated — DO NOT COMMIT)",
        "# =============================================================================",
        "",
        "APP_ENV=production",
        "APP_TIMEZONE=Asia/Kolkata",
        "DEFAULT_CURRENCY=INR",
        "INITIAL_PAPER_CAPITAL_INR=1000000.00",
        "",
        "# PostgreSQL 16 + TimescaleDB OSS",
        f"POSTGRES_PASSWORD={pg_password}",
        f"DATABASE_URL=postgresql+psycopg://quantedge:{pg_password}@postgres:5432/quantedge",
        "REDIS_URL=redis://redis:6379/0",
        "",
        "# Strict Origin & Auth Policy",
        f"CORS_ORIGINS={clean_origin}",
        f"JWT_SECRET_KEY={jwt_secret}",
        "ACCESS_TOKEN_EXPIRE_MINUTES=30",
        "REFRESH_TOKEN_EXPIRE_DAYS=7",
        "ALLOW_DEMO_HEADER_AUTH=false",
        "AUTH_RATE_LIMIT_PER_MINUTE=15",
        "COOKIE_SECURE=true",
        "CSRF_PROTECT_ORIGINS=true",
        "",
        "# Optional authorized vendor API keys (leave blank if unused)",
        "TRUEDATA_API_KEY=",
        "TRUEDATA_USERNAME=",
        "TRUEDATA_PASSWORD=",
        "NSE_AUTHORIZED_API_KEY=",
        "BSE_AUTHORIZED_API_KEY=",
        "",
        f"NEXT_PUBLIC_API_BASE_URL={clean_origin}/api/v1",
        "",
    ]
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Generate a production QuantEdge env file with cryptographically random secrets."
    )
    parser.add_argument(
        "--origin",
        default="https://quantedge.local",
        help="Allowed HTTPS frontend origin (default: https://quantedge.local)",
    )
    parser.add_argument(
        "--output",
        default=".env.production",
        help="Destination env file path (default: .env.production)",
    )
    parser.add_argument(
        "--stdout",
        action="store_true",
        help="Print generated env content to stdout instead of writing a file.",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Overwrite the output file if it already exists.",
    )
    args = parser.parse_args()

    content = render_prod_env(args.origin)
    if args.stdout:
        sys.stdout.write(content)
        return 0

    output_path = Path(args.output)
    if output_path.exists() and not args.force:
        print(
            f"Refusing to overwrite existing file: {output_path}. Pass --force to replace it.",
            file=sys.stderr,
        )
        return 1

    output_path.write_text(content, encoding="utf-8")
    print(f"Wrote hardened production env file to {output_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
