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
    assert len(tpls) == 14
    assert all(t["status"] == "OPERATIONAL" for t in tpls)
    assert any(t["id"] == "tpl-ema-crossover" and t["engine"] == "equity_backtest" for t in tpls)
    assert any(t["id"] == "tpl-iron-condor" and t["engine"] == "options_payoff" for t in tpls)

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
    assert len(algos) >= 28
    assert all(a["status"] == "OPERATIONAL" for a in algos)
    assert any(a["id"] == "supertrend" and a["status"] == "OPERATIONAL" for a in algos)
    assert any(a["id"] == "bs_greeks" and a["status"] == "OPERATIONAL" for a in algos)
    assert any(a["id"] == "cointegration_eg" and a["status"] == "OPERATIONAL" for a in algos)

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

    # Seed deterministic demo scenario + idempotent repeat + reset back to ₹10,00,000.00 (admin allowed, viewer denied)
    assert v2_client.post("/api/v1/paper/reset", headers=viewer_headers).status_code == 403
    seeded = v2_client.post("/api/v1/paper/seed-demo", headers=admin_headers)
    assert seeded.status_code == 200
    assert seeded.json()["account"]["open_positions_count"] == 2
    assert seeded.json()["account"]["reconciliation"]["reconciled"] is True

    seeded_again = v2_client.post("/api/v1/paper/seed-demo", headers=admin_headers)
    assert seeded_again.status_code == 200
    assert seeded_again.json()["already_seeded"] is True

    reset_res = v2_client.post("/api/v1/paper/reset", headers=admin_headers)
    assert reset_res.status_code == 200
    assert reset_res.json()["available_cash"] == 1_000_000.0
    assert reset_res.json()["open_positions_count"] == 0
    assert reset_res.json()["reconciliation"]["reconciled"] is True

    # Insufficient-position SELL must return clean REJECTED order (never HTTP 500)
    bad_sell = v2_client.post(
        "/api/v1/paper/orders",
        headers=admin_headers,
        json={
            "instrument_id": "NSE:RELIANCE",
            "side": "SELL",
            "order_type": "MARKET",
            "quantity": 15,
            "provider_id": "quantedge_sample",
        },
    )
    assert bad_sell.status_code == 200
    assert bad_sell.json()["status"] == "REJECTED"
    assert "Insufficient position" in (bad_sell.json().get("rejection_reason") or "")


def test_v1_rbac_enforcement_and_workspace_isolation(v2_client: TestClient):
    viewer = {"X-User-Id": "usr-viewer", "X-Workspace-Id": "ws-personal"}
    admin_res = {"X-User-Id": "usr-admin", "X-Workspace-Id": "ws-research"}
    admin_team = {"X-User-Id": "usr-admin", "X-Workspace-Id": "ws-team"}

    # Read-only viewer must be blocked from mutating/sensitive v1 endpoints
    assert v2_client.patch("/api/v1/risk/config", headers=viewer, json={"kill_switch_active": True}).status_code == 403
    assert v2_client.post(
        "/api/v1/paper/orders",
        headers=viewer,
        json={"instrument_id": "NSE:INFY", "side": "BUY", "order_type": "MARKET", "quantity": 1},
    ).status_code == 403
    assert v2_client.patch(
        "/api/v1/strategies/stg-ema-crossover/lifecycle",
        headers=viewer,
        json={"target_status": "paper_trading"},
    ).status_code == 403
    assert v2_client.post("/api/v1/strategies", headers=viewer, json={"name": "Viewer Hack"}).status_code == 403
    assert v2_client.post(
        "/api/v1/journal",
        headers=viewer,
        json={
            "title": "Blocked entry",
            "symbol": "RELIANCE",
            "strategy_id": "stg-ema-crossover",
            "entry_date": "2026-12-28",
            "entry_price": 2900.0,
            "quantity": 10,
        },
    ).status_code == 403
    assert v2_client.get("/api/v1/iam/users", headers=viewer).status_code == 403

    # Each workspace resolves its own isolated ₹10L simulated paper account
    res_acct = v2_client.get("/api/v1/paper/account", headers=admin_res).json()
    team_acct = v2_client.get("/api/v1/paper/account", headers=admin_team).json()
    assert res_acct["account_id"] == "QE-PAPER-RES-002"
    assert team_acct["account_id"] == "QE-PAPER-TEAM-004"
    assert res_acct["account_id"] != team_acct["account_id"]

    # Buying in ws-research does NOT leak into ws-team
    buy = v2_client.post(
        "/api/v1/paper/orders",
        headers=admin_res,
        json={"instrument_id": "NSE:TCS", "side": "BUY", "order_type": "MARKET", "quantity": 5},
    )
    assert buy.status_code == 200 and buy.json()["status"] == "FILLED"
    assert len(v2_client.get("/api/v1/paper/positions", headers=admin_res).json()["positions"]) == 1
    assert len(v2_client.get("/api/v1/paper/positions", headers=admin_team).json()["positions"]) == 0

    # Creating a strategy & journal entry in ws-research does NOT leak into ws-team
    stg = v2_client.post("/api/v1/strategies", headers=admin_res, json={"name": "Research Alpha v1"})
    assert stg.status_code == 200
    assert any(s["id"] == stg.json()["id"] for s in v2_client.get("/api/v1/strategies", headers=admin_res).json()["strategies"])
    assert not any(s["id"] == stg.json()["id"] for s in v2_client.get("/api/v1/strategies", headers=admin_team).json()["strategies"])

    jrn = v2_client.post(
        "/api/v1/journal",
        headers=admin_res,
        json={
            "title": "Research note",
            "symbol": "TCS",
            "strategy_id": stg.json()["id"],
            "entry_date": "2026-12-28",
            "entry_price": 3800.0,
            "quantity": 5,
        },
    )
    assert jrn.status_code == 200
    assert len(v2_client.get("/api/v1/journal", headers=admin_res).json()["entries"]) == 1
    assert len(v2_client.get("/api/v1/journal", headers=admin_team).json()["entries"]) == 0


def test_intraday_backtests_and_open_order_matcher(v2_client: TestClient):
    headers = {"X-User-Id": "usr-admin", "X-Workspace-Id": "ws-personal"}

    # Multi-day intraday timeframes (15m and 1h) must succeed cleanly
    for tf in ("15m", "1h"):
        r = v2_client.post(
            "/api/v1/backtests/run",
            headers=headers,
            json={
                "strategy_id": "stg-ema-crossover",
                "instrument_id": "NSE:RELIANCE",
                "timeframe": tf,
                "include_validation": False,
            },
        )
        assert r.status_code == 200, f"{tf} failed: {r.text}"
        assert len(r.json()["equity_curve"]) >= 100

    # Place a non-marketable LIMIT BUY order -> stays OPEN until matched
    q = v2_client.get("/api/v1/market-data/quotes?instrument_ids=NSE:ITC", headers=headers).json()["quotes"][0]
    ref_price = float(q["last_price"])
    limit_p = round(ref_price * 0.90, 2)
    ord_res = v2_client.post(
        "/api/v1/paper/orders",
        headers=headers,
        json={
            "instrument_id": "NSE:ITC",
            "side": "BUY",
            "order_type": "LIMIT",
            "quantity": 10,
            "limit_price": limit_p,
        },
    )
    assert ord_res.status_code == 200
    assert ord_res.json()["status"] == "OPEN"

    # Match open orders with triggering price override -> transitions to FILLED and reconciles
    match_res = v2_client.post(
        "/api/v1/paper/match-orders",
        headers=headers,
        json={"price_overrides": {"NSE:ITC": round(limit_p - 1.0, 2)}},
    )
    assert match_res.status_code == 200
    body = match_res.json()
    assert len(body["matched_orders"]) == 1
    assert body["matched_orders"][0]["status"] == "FILLED"
    assert body["account"]["reconciliation"]["reconciled"] is True
    assert body["account"]["open_positions_count"] == 1
