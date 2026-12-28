"""QuantEdge 2.0 End-to-End Pytest Suite — Journeys A through F + Server-Side RBAC Security."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.accounting.ledger import get_or_create_default_account
from app.core.database import Base, get_db
from app.iam.rbac import seed_iam
from app.main import create_app
from app.market_data.registry import seed_instruments
from app.strategies.engine import seed_default_strategies


@pytest.fixture()
def v2_client():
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


def test_journey_a_beginner_nocode_and_marketplace(v2_client: TestClient):
    # Beginner clones an operational EMA Crossover template, validates parameters, backtests it
    headers = {"X-User-Id": "usr-beginner", "X-Workspace-Id": "ws-personal"}
    tpls = v2_client.get("/api/v1/marketplace/templates").json()["templates"]
    assert any(t["id"] == "tpl-ema-crossover" and t["status"] == "OPERATIONAL" for t in tpls)
    assert any(t["id"] == "tpl-iron-condor" and t["status"] == "PLANNED" for t in tpls)

    # Attempting to clone an unimplemented Options template must be rejected
    blocked = v2_client.post("/api/v1/marketplace/clone/tpl-iron-condor", headers=headers)
    assert blocked.status_code == 400

    cloned = v2_client.post("/api/v1/marketplace/clone/tpl-ema-crossover", headers=headers)
    assert cloned.status_code == 200
    stg_id = cloned.json()["id"]

    # Validate bad vs good parameters
    bad = v2_client.post(
        "/api/v1/strategies/validate-parameters",
        json={"strategy_key": "ema_crossover", "parameters": {"fast_period": 30, "slow_period": 10}},
    )
    assert bad.json()["valid"] is False

    bt = v2_client.post(
        "/api/v1/backtests/run",
        json={"strategy_id": stg_id, "instrument_id": "NSE:RELIANCE", "initial_capital": 1_000_000},
    )
    assert bt.status_code == 200
    assert "total_return" in bt.json()["metrics"]


def test_journey_c_developer_python_ast_sandbox_and_versioning(v2_client: TestClient):
    dev_headers = {"X-User-Id": "usr-developer", "X-Workspace-Id": "ws-developer"}
    viewer_headers = {"X-User-Id": "usr-viewer", "X-Workspace-Id": "ws-personal"}

    # Read-only viewer cannot execute/validate Python strategies (server-side RBAC!)
    denied = v2_client.post(
        "/api/v1/developer/validate-python",
        headers=viewer_headers,
        json={"source_code": "def generate_signals(df, params):\n    return df['close'] * 0\n"},
    )
    assert denied.status_code == 403

    # Dangerous import blocked by AST security validator
    unsafe = v2_client.post(
        "/api/v1/developer/validate-python",
        headers=dev_headers,
        json={"source_code": "import os\ndef generate_signals(df, params):\n    os.system('ls')\n"},
    )
    assert unsafe.status_code == 200
    assert unsafe.json()["valid"] is False

    # Clean SDK strategy passes AST validation & saves version
    safe = v2_client.post(
        "/api/v1/developer/validate-python",
        headers=dev_headers,
        json={"source_code": "import pandas as pd\ndef generate_signals(df, params):\n    return pd.Series(0, index=df.index)\n"},
    )
    assert safe.json()["valid"] is True

    ver = v2_client.post(
        "/api/v1/strategies/stg-ema-crossover/versions",
        headers=dev_headers,
        json={"commit_message": "v1 initial tested EMA", "parameters": {"fast_period": 9, "slow_period": 21}},
    )
    assert ver.status_code == 200
    assert ver.json()["version_number"] == 1


def test_journey_d_quant_researcher_statistical_pairs_and_algorithms(v2_client: TestClient):
    algos = v2_client.get("/api/v1/algorithms/catalogue").json()["algorithms"]
    assert len(algos) >= 25
    assert any(a["id"] == "supertrend" and a["status"] == "OPERATIONAL" for a in algos)
    assert any(a["id"] == "bs_greeks" and a["status"] == "PLANNED" for a in algos)

    pairs = v2_client.get("/api/v1/research/pairs-analysis?symbol_a=NSE:HDFCBANK&symbol_b=NSE:ICICIBANK")
    assert pairs.status_code == 200
    assert "hedge_ratio" in pairs.json()
    assert "latest_zscore" in pairs.json()


def test_journey_f_workspace_admin_rbac_isolation_and_audit_logs(v2_client: TestClient):
    admin_headers = {"X-User-Id": "usr-admin", "X-Workspace-Id": "ws-team"}
    viewer_headers = {"X-User-Id": "usr-viewer", "X-Workspace-Id": "ws-team"}

    # Viewer cannot create workspace or read audit logs
    assert v2_client.post("/api/v1/iam/workspaces", headers=viewer_headers, json={"name": "Rogue"}).status_code == 403
    assert v2_client.get("/api/v1/iam/audit-logs", headers=viewer_headers).status_code == 403

    # Admin creates a new workspace with its own ₹10L paper account
    ws = v2_client.post(
        "/api/v1/iam/workspaces",
        headers=admin_headers,
        json={"name": "Prop Desk Alpha", "kind": "Team", "description": "Multi-manager desk"},
    )
    assert ws.status_code == 200
    ws_id = ws.json()["id"]

    # Admin invites a new user with analyst role
    inv = v2_client.post(
        f"/api/v1/iam/workspaces/{ws_id}/invite",
        headers=admin_headers,
        json={"email": "meera@quantedge.demo", "display_name": "Meera Iyer", "role_id": "analyst"},
    )
    assert inv.status_code == 200
    new_user_id = inv.json()["user_id"]

    # Admin suspends the user -> suspended user is blocked server-side
    susp = v2_client.patch(
        f"/api/v1/iam/users/{new_user_id}/suspend",
        headers=admin_headers,
        json={"suspended": True},
    )
    assert susp.status_code == 200
    assert v2_client.get("/api/v1/iam/me", headers={"X-User-Id": new_user_id, "X-Workspace-Id": ws_id}).status_code == 403

    # Audit logs recorded both DENIED and ALLOWED governance actions
    logs = v2_client.get("/api/v1/iam/audit-logs", headers=admin_headers).json()["logs"]
    actions = {l["action"] for l in logs}
    assert "workspace:create" in actions
    assert "member:assign_role" in actions
    assert "user:suspend" in actions
    assert any(l["outcome"] == "DENIED" for l in logs)

    # Seed deterministic demo scenario + reset back to ₹10,00,000.00 (admin allowed, viewer denied)
    assert v2_client.post("/api/v1/paper/reset", headers=viewer_headers).status_code == 403
    seeded = v2_client.post("/api/v1/paper/seed-demo", headers=admin_headers)
    assert seeded.status_code == 200
    assert seeded.json()["account"]["open_positions_count"] == 2
    assert seeded.json()["account"]["reconciliation"]["reconciled"] is True

    reset_res = v2_client.post("/api/v1/paper/reset", headers=admin_headers)
    assert reset_res.status_code == 200
    assert reset_res.json()["available_cash"] == 1_000_000.0
    assert reset_res.json()["open_positions_count"] == 0
    assert reset_res.json()["reconciliation"]["reconciled"] is True
