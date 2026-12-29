"""Worker & Sandbox Verification Suite: Background paper-trading worker & hardened Python sandbox."""

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.accounting.ledger import get_or_create_default_account
from app.core.database import Base, get_db
from app.core.security import reset_rate_limiter
from app.execution.paper_engine import place_paper_order
from app.execution.worker import paper_worker, run_paper_worker_cycle
from app.iam.rbac import seed_iam
from app.main import create_app
from app.market_data.registry import seed_instruments
from app.strategies.catalogue import validate_python_strategy_code
from app.strategies.engine import seed_default_strategies
from app.strategies.python_sandbox import (
    build_container_sandbox_cmd,
    execute_python_strategy_sandboxed,
)


@pytest.fixture()
def worker_env():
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
        yield TestingSession, client
    paper_worker.set_paused(False)
    reset_rate_limiter()


def test_paper_worker_cycle_runs_across_workspaces_and_respects_kill_switch(worker_env, monkeypatch):
    TestingSession, _client = worker_env
    with TestingSession() as db:
        place_paper_order(
            db=db,
            instrument_id="NSE:RELIANCE",
            side="BUY",
            order_type="MARKET",
            quantity=5,
        )
        res = run_paper_worker_cycle(db, provider_id="quantedge_sample", enforce_market_hours=False)
        assert res["workspaces_processed"] >= 1
        assert res["positions_revalued"] >= 1
        assert res["duration_ms"] >= 0
        assert res["skipped_reason"] is None

        # Activate kill switch on default account -> cycle skips it cleanly
        acct = get_or_create_default_account(db)
        acct.kill_switch_active = True
        db.commit()
        res_ks = run_paper_worker_cycle(db, provider_id="quantedge_sample", enforce_market_hours=False)
        assert res_ks["skipped_kill_switch"] >= 1

        # Market-hours enforcement skips cleanly when closed
        monkeypatch.setattr(
            "app.execution.worker.get_indian_market_session",
            lambda: {"is_session_open": False},
        )
        res_closed = run_paper_worker_cycle(db, enforce_market_hours=True)
        assert res_closed["skipped_reason"] == "MARKET_CLOSED"
        assert res_closed["workspaces_processed"] == 0


def test_paper_worker_api_status_run_now_and_toggle(worker_env):
    _TestingSession, client = worker_env
    status_res = client.get("/api/v1/paper/worker/status")
    assert status_res.status_code == 200
    body = status_res.json()
    assert "interval_seconds" in body
    assert "cycles_completed" in body
    assert "last_lock_backend" in body
    before = body["cycles_completed"]

    run_res = client.post("/api/v1/paper/worker/run-now")
    assert run_res.status_code == 200, run_res.text
    assert run_res.json()["worker"]["cycles_completed"] == before + 1
    assert run_res.json()["cycle"]["cycle_id"].startswith("CYC-")

    pause_res = client.post("/api/v1/paper/worker/toggle", json={"paused": True})
    assert pause_res.status_code == 200
    assert pause_res.json()["paused"] is True

    resume_res = client.post("/api/v1/paper/worker/toggle", json={"paused": False})
    assert resume_res.status_code == 200
    assert resume_res.json()["paused"] is False


def test_hardened_sandbox_blocks_dunder_escapes_disallowed_imports_and_oversize():
    # Dunder escape
    dunder = validate_python_strategy_code(
        "def generate_signals(df, params):\n"
        "    x = ().__class__.__bases__[0].__subclasses__()\n"
        "    return [0] * len(df)\n"
    )
    assert dunder["valid"] is False
    assert any("__class__" in e or "__bases__" in e or "__subclasses__" in e for e in dunder["errors"])

    # Non-whitelisted imports (urllib, importlib, json) & dangerous calls
    for snippet in (
        "import urllib.request\ndef generate_signals(df, params): return [0]*len(df)",
        "import importlib\ndef generate_signals(df, params): return [0]*len(df)",
        "import pandas as pd\ndef generate_signals(df, params):\n    getattr(pd, 'read_csv')('x')\n    return [0]*len(df)",
        "def generate_signals(df, params):\n    eval('1+1')\n    return [0]*len(df)",
    ):
        chk = validate_python_strategy_code(snippet)
        assert chk["valid"] is False, f"Expected snippet to be blocked: {snippet}"

    # Oversize source guard (> 32 KB)
    big_code = "def generate_signals(df, params):\n    return [0] * len(df)\n" + ("# x\n" * 9000)
    big_chk = validate_python_strategy_code(big_code)
    assert big_chk["valid"] is False
    assert any("size" in e.lower() for e in big_chk["errors"])

    # Valid pandas/numpy strategy still executes cleanly in hardened sandbox
    df = pd.DataFrame(
        {
            "date": [f"2026-12-{i:02d}" for i in range(1, 11)],
            "open": [100 + i for i in range(10)],
            "high": [102 + i for i in range(10)],
            "low": [99 + i for i in range(10)],
            "close": [101 + i for i in range(10)],
            "volume": [10000] * 10,
        }
    )
    valid_code = (
        "import pandas as pd\n"
        "def generate_signals(df, params):\n"
        "    return (df['close'].diff() > 0).astype(int)\n"
    )
    out = execute_python_strategy_sandboxed(valid_code, df)
    assert out["runner_mode"] in {"subprocess", "docker", "podman"}
    assert "isolation" in out
    assert out["buy_signals"] == 9


def test_container_sandbox_command_builder_and_status_endpoint(worker_env):
    _TestingSession, client = worker_env
    cmd = build_container_sandbox_cmd("docker", "python:3.11-slim", memory_mb=256)
    for required_flag in (
        "--rm",
        "--network=none",
        "--memory=256m",
        "--cpus=0.5",
        "--pids-limit=64",
        "--read-only",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges",
        "65534:65534",
    ):
        assert required_flag in cmd, f"Missing container hardening flag: {required_flag}"

    st = client.get("/api/v1/developer/sandbox-status")
    assert st.status_code == 200
    body = st.json()
    assert body["active_backend"] in {"subprocess", "docker", "podman"}
    assert "pandas" in body["allowed_imports"]
    assert body["memory_limit_mb"] == 256
