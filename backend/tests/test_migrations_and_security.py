"""Migrations & Security Verification Suite: Alembic migrations, TimescaleDB hypertable DDL, CSRF Origin policy,
production safety startup guard, /health readiness metadata, and prod env generator."""

import importlib.util
from pathlib import Path
import sqlite3
import subprocess
import sys

from alembic import command
from alembic.config import Config
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.accounting.ledger import get_or_create_default_account
from app.core.config import Settings
from app.core.database import Base, get_db
from app.core.security import reset_rate_limiter
from app.iam.rbac import seed_iam
from app.main import create_app
from app.market_data.registry import seed_instruments
from app.models import entities  # noqa: F401
from app.strategies.engine import seed_default_strategies

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_DIR.parent
MIGRATION_0002_PATH = BACKEND_DIR / "alembic" / "versions" / "0002_timescaledb_hypertable.py"
GENERATE_ENV_SCRIPT = REPO_ROOT / "scripts" / "generate_prod_env.py"


def _make_alembic_cfg(db_url: str) -> Config:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    cfg.attributes["database_url"] = db_url
    return cfg


def test_alembic_upgrade_downgrade_and_seed_lifecycle(tmp_path: Path):
    db_file = tmp_path / "mig_test.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    cfg = _make_alembic_cfg(db_url)
    expected_tables = set(Base.metadata.tables.keys())
    assert len(expected_tables) == 23

    # Upgrade from empty DB -> head
    command.upgrade(cfg, "head")
    with sqlite3.connect(db_file) as conn:
        tables = {
            row[0]
            for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
            ).fetchall()
        }
        assert expected_tables.issubset(tables)
        rev = conn.execute("SELECT version_num FROM alembic_version").fetchone()
        assert rev is not None and rev[0] == "0005_widen_totp_secret"

    # Downgrade back to base -> all ORM tables removed
    command.downgrade(cfg, "base")
    with sqlite3.connect(db_file) as conn:
        remaining = {
            row[0]
            for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
            ).fetchall()
        }
        assert expected_tables.isdisjoint(remaining)

    # Upgrade again and verify all application seeders succeed cleanly
    command.upgrade(cfg, "head")
    eng = create_engine(db_url, connect_args={"check_same_thread": False}, future=True)
    LocalSession = sessionmaker(bind=eng, autoflush=False, autocommit=False)
    try:
        with LocalSession() as db:
            seed_instruments(db)
            get_or_create_default_account(db)
            seed_default_strategies(db)
            seed_iam(db)
    finally:
        eng.dispose()


def test_timescaledb_hypertable_postgresql_ddl_path():
    spec = importlib.util.spec_from_file_location("mig_0002", MIGRATION_0002_PATH)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    apply_fn = mod.apply_timescaledb_hypertable

    class _FakeDialect:
        def __init__(self, name: str):
            self.name = name

    class _FakeResult:
        def __init__(self, row):
            self._row = row

        def first(self):
            return self._row

    class _FakeConn:
        def __init__(self, dialect_name: str, responses: list):
            self.dialect = _FakeDialect(dialect_name)
            self._responses = list(responses)
            self.executed: list[str] = []

        def execute(self, stmt):
            sql = str(stmt)
            self.executed.append(sql)
            if self._responses:
                return _FakeResult(self._responses.pop(0))
            return _FakeResult(None)

    # SQLite path: no-op
    sqlite_conn = _FakeConn("sqlite", [])
    assert apply_fn(sqlite_conn) is False
    assert sqlite_conn.executed == []

    # Plain PostgreSQL without timescaledb extension: graceful no-op
    plain_pg = _FakeConn("postgresql", [None])
    assert apply_fn(plain_pg) is False
    assert len(plain_pg.executed) == 1

    # TimescaleDB-enabled PostgreSQL: drops PK, adds composite PK, creates hypertable
    ts_pg = _FakeConn(
        "postgresql",
        [
            (1,),                            # pg_available_extensions has timescaledb
            None,                            # CREATE EXTENSION
            None,                            # not yet a hypertable
            ("historical_candles_pkey",),    # existing PK constraint name
        ],
    )
    assert apply_fn(ts_pg) is True
    joined = "\n".join(ts_pg.executed)
    assert "CREATE EXTENSION IF NOT EXISTS timescaledb" in joined
    assert 'DROP CONSTRAINT "historical_candles_pkey"' in joined
    assert "ADD CONSTRAINT historical_candles_pkey PRIMARY KEY (id, timestamp)" in joined
    assert "create_hypertable('historical_candles', 'timestamp'" in joined


@pytest.fixture()
def migrations_client():
    reset_rate_limiter()
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    with TestingSession() as db:
        seed_instruments(db)
        get_or_create_default_account(db)
        seed_default_strategies(db)
        seed_iam(db)

    app = create_app()

    def _override():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override
    with TestClient(app) as client:
        yield client
    reset_rate_limiter()


def test_csrf_origin_policy_and_health_readiness(migrations_client: TestClient):
    # Cross-origin state-changing POST is blocked with 403
    blocked = migrations_client.post(
        "/api/v1/auth/login",
        headers={"Origin": "https://evil.example.com"},
        json={"email": "vishnu@quantedge.demo", "password": "wrong"},
    )
    assert blocked.status_code == 403
    assert "CSRF" in blocked.json()["detail"]

    # Trusted Origin is allowed through CSRF check (401 for bad creds, never 403)
    trusted = migrations_client.post(
        "/api/v1/auth/login",
        headers={"Origin": "http://localhost:3000"},
        json={"email": "vishnu@quantedge.demo", "password": "wrong"},
    )
    assert trusted.status_code == 401

    # Matching same-host Origin (unified single-origin proxy) is allowed through CSRF check
    same_host = migrations_client.post(
        "/api/v1/auth/login",
        headers={"Host": "quantedge.onrender.com", "Origin": "https://quantedge.onrender.com"},
        json={"email": "vishnu@quantedge.demo", "password": "wrong"},
    )
    assert same_host.status_code == 401

    # Cookie auth endpoint blocks untrusted Referer when Origin is absent
    bad_ref = migrations_client.post(
        "/api/v1/auth/refresh",
        headers={"Referer": "https://evil.example.com/attack"},
    )
    assert bad_ref.status_code == 403

    # Safe GET /health is allowed from any origin and reports readiness metadata
    health = migrations_client.get(
        "/api/v1/health",
        headers={"Origin": "https://evil.example.com"},
    )
    assert health.status_code == 200
    body = health.json()
    assert body["status"] == "ok"
    assert body["db_dialect"] == "sqlite"
    assert "schema_revision" in body
    assert "app_env" in body


def test_production_safety_validation_guard():
    # Default dev settings pass in development
    dev_cfg = Settings(app_env="development")
    assert dev_cfg.validate_production_safety() == []

    # Production with dev defaults flags all 3 unsafe settings
    unsafe_prod = Settings(
        app_env="production",
        allow_demo_header_auth=True,
        cookie_secure=False,
    )
    errors = unsafe_prod.validate_production_safety()
    assert len(errors) == 3
    assert any("JWT_SECRET_KEY" in e for e in errors)
    assert any("ALLOW_DEMO_HEADER_AUTH" in e for e in errors)
    assert any("COOKIE_SECURE" in e for e in errors)

    # Hardened production settings pass cleanly
    safe_prod = Settings(
        app_env="production",
        jwt_secret_key="a" * 48,
        allow_demo_header_auth=False,
        cookie_secure=True,
    )
    assert safe_prod.validate_production_safety() == []


def test_generate_prod_env_script_stdout():
    proc = subprocess.run(
        [
            sys.executable,
            str(GENERATE_ENV_SCRIPT),
            "--stdout",
            "--origin",
            "https://app.quantedge.in",
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, proc.stderr
    out = proc.stdout
    assert "APP_ENV=production" in out
    assert "ALLOW_DEMO_HEADER_AUTH=false" in out
    assert "COOKIE_SECURE=true" in out
    assert "CSRF_PROTECT_ORIGINS=true" in out
    assert "CORS_ORIGINS=https://app.quantedge.in" in out

    secret_line = next(line for line in out.splitlines() if line.startswith("JWT_SECRET_KEY="))
    secret_val = secret_line.split("=", 1)[1]
    assert len(secret_val) >= 48
    assert "change-in-production" not in secret_val
