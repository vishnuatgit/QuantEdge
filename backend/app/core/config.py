"""QuantEdge backend configuration — environment-driven, zero hardcoded credentials."""

from decimal import Decimal
from functools import lru_cache
import re
from urllib.parse import urlsplit
from pydantic_settings import BaseSettings, SettingsConfigDict


DEV_JWT_SECRET_DEFAULT = "quantedge-dev-secret-change-in-production-min-32-chars"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "QuantEdge API"
    app_version: str = "2.1.0"
    app_env: str = "development"
    app_timezone: str = "Asia/Kolkata"
    default_currency: str = "INR"

    # Initial ₹10,00,000 simulated paper trading account
    initial_paper_capital_inr: Decimal = Decimal("1000000.00")

    # Database: PostgreSQL/TimescaleDB in Docker/prod; local SQLite fallback for dev/tests
    database_url: str = "sqlite:///./quantedge.db"
    redis_url: str = "redis://localhost:6379/0"

    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    cors_origin_regex: str = ""

    # Free, self-hosted authentication & session security (stdlib scrypt + HS256 JWT)
    jwt_secret_key: str = DEV_JWT_SECRET_DEFAULT
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7
    # Set ALLOW_DEMO_HEADER_AUTH=false in production to strictly require Bearer JWT
    allow_demo_header_auth: bool = True
    auth_rate_limit_per_minute: int = 25
    # Set COOKIE_SECURE=true behind HTTPS in production
    cookie_secure: bool = False
    cookie_samesite: str = "lax"
    # Block cross-origin state-changing requests via Origin/Referer policy
    csrf_protect_origins: bool = True

    # Autonomous background paper-trading worker (free stdlib asyncio + optional Redis OSS lock)
    paper_worker_enabled: bool = True
    paper_worker_interval_seconds: int = 30
    paper_worker_enforce_market_hours: bool = False

    # Hardened Python strategy sandbox (auto | subprocess | docker | podman)
    sandbox_runner_mode: str = "auto"
    sandbox_container_image: str = "quantedge-sandbox:latest"
    sandbox_memory_limit_mb: int = 256
    sandbox_timeout_seconds: float = 6.0

    # Authorized market data credentials (must be supplied via environment)
    truedata_api_key: str = ""
    truedata_username: str = ""
    truedata_password: str = ""
    nse_authorized_api_key: str = ""
    bse_authorized_api_key: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def is_allowed_origin(self, origin: str) -> bool:
        parsed = urlsplit((origin or "").strip())
        if not parsed.scheme or not parsed.netloc:
            return False
        normalized = f"{parsed.scheme}://{parsed.netloc}".lower()
        allowed = set()
        for item in self.cors_origin_list:
            ip = urlsplit(item.strip())
            if ip.scheme and ip.netloc:
                allowed.add(f"{ip.scheme}://{ip.netloc}".lower())
        if normalized in allowed:
            return True
        if self.cors_origin_regex:
            return bool(re.fullmatch(self.cors_origin_regex, normalized))
        return False

    def validate_production_safety(self) -> list[str]:
        """Return blocking configuration errors when APP_ENV=production."""
        if self.app_env.lower() != "production":
            return []
        errors: list[str] = []
        if self.jwt_secret_key == DEV_JWT_SECRET_DEFAULT or len(self.jwt_secret_key.strip()) < 32:
            errors.append(
                "JWT_SECRET_KEY must be replaced with a random secret of at least 32 characters"
            )
        if self.allow_demo_header_auth:
            errors.append("ALLOW_DEMO_HEADER_AUTH must be false in production")
        if not self.cookie_secure:
            errors.append("COOKIE_SECURE must be true in production")
        return errors


@lru_cache
def get_settings() -> Settings:
    return Settings()
