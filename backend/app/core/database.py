"""SQLAlchemy database engine, session factory and declarative Base."""

from collections.abc import Generator
from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


def normalize_database_url(database_url: str) -> str:
    """Normalize Render/Heroku postgres:// and bare postgresql:// URLs to psycopg v3."""
    if database_url.startswith("postgres://"):
        return "postgresql+psycopg://" + database_url[len("postgres://"):]
    if database_url.startswith("postgresql://"):
        return "postgresql+psycopg://" + database_url[len("postgresql://"):]
    return database_url


def _build_engine(database_url: str):
    database_url = normalize_database_url(database_url)
    is_sqlite = database_url.startswith("sqlite")
    connect_args = {"check_same_thread": False} if is_sqlite else {}
    engine = create_engine(
        database_url,
        connect_args=connect_args,
        pool_pre_ping=True,
        future=True,
    )
    if is_sqlite:
        @event.listens_for(engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()
    return engine


settings = get_settings()
engine = _build_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def _migrate_sqlite_columns(eng) -> None:
    """Idempotently add newly introduced columns to existing SQLite tables."""
    if eng.dialect.name != "sqlite":
        return
    default_strategy_ids = (
        "'stg-ema-crossover',"
        "'stg-rsi-mean-reversion',"
        "'stg-bollinger-reversal',"
        "'stg-macd-momentum',"
        "'stg-donchian-breakout'"
    )
    with eng.begin() as conn:
        for table in ("strategies", "backtest_runs", "journal_entries"):
            cols = {row[1] for row in conn.exec_driver_sql(f"PRAGMA table_info({table})").fetchall()}
            if cols and "workspace_id" not in cols:
                conn.exec_driver_sql(
                    f"ALTER TABLE {table} ADD COLUMN workspace_id VARCHAR(64) NOT NULL DEFAULT 'ws-personal'"
                )
        # Ensure the 5 built-in strategies are readable/backtestable across all workspaces
        cols = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(strategies)").fetchall()}
        if cols and "workspace_id" in cols:
            conn.exec_driver_sql(
                f"UPDATE strategies SET workspace_id = 'global' WHERE id IN ({default_strategy_ids})"
            )
        # Day 1 Auth: idempotently add password_hash to existing users table
        user_cols = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(users)").fetchall()}
        if user_cols and "password_hash" not in user_cols:
            conn.exec_driver_sql("ALTER TABLE users ADD COLUMN password_hash VARCHAR(255)")


def init_db(target_engine=None) -> None:
    """Create all tables if they do not exist and run safe SQLite column migrations."""
    from app.models import entities  # noqa: F401

    eng = target_engine or engine
    Base.metadata.create_all(bind=eng)
    _migrate_sqlite_columns(eng)


def get_schema_revision(db_or_engine) -> str | None:
    """Return the active Alembic schema revision, or None if alembic_version is absent."""
    try:
        if isinstance(db_or_engine, Session):
            conn = db_or_engine.connection()
            if not inspect(conn).has_table("alembic_version"):
                return None
            row = conn.execute(text("SELECT version_num FROM alembic_version LIMIT 1")).first()
            return str(row[0]) if row and row[0] else None
        target = db_or_engine
        if not inspect(target).has_table("alembic_version"):
            return None
        with target.connect() as conn:
            row = conn.execute(text("SELECT version_num FROM alembic_version LIMIT 1")).first()
            return str(row[0]) if row and row[0] else None
    except SQLAlchemyError:
        return None


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
