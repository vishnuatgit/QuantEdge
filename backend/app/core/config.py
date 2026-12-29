"""QuantEdge backend configuration — environment-driven, zero hardcoded credentials."""

from decimal import Decimal
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "QuantEdge API"
    app_version: str = "0.2.0-functional-prototype"
    app_env: str = "development"
    app_timezone: str = "Asia/Kolkata"
    default_currency: str = "INR"

    # Initial ₹10,00,000 simulated paper trading account
    initial_paper_capital_inr: Decimal = Decimal("1000000.00")

    # Database: PostgreSQL/TimescaleDB in Docker/prod; local SQLite fallback for dev/tests
    database_url: str = "sqlite:///./quantedge.db"
    redis_url: str = "redis://localhost:6379/0"

    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Free, self-hosted authentication & session security (stdlib scrypt + HS256 JWT)
    jwt_secret_key: str = "quantedge-dev-secret-change-in-production-min-32-chars"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7
    # Set ALLOW_DEMO_HEADER_AUTH=false in production to strictly require Bearer JWT
    allow_demo_header_auth: bool = True
    auth_rate_limit_per_minute: int = 25
    # Set COOKIE_SECURE=true behind HTTPS in production
    cookie_secure: bool = False

    # Authorized market data credentials (must be supplied via environment)
    truedata_api_key: str = ""
    truedata_username: str = ""
    truedata_password: str = ""
    nse_authorized_api_key: str = ""
    bse_authorized_api_key: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
