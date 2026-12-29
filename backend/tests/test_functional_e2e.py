"""Full Functional End-to-End Lifecycle Test (Auth -> Pulse -> Backtest -> Preview -> Paper Trade -> Risk -> Audit -> Logout)."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.accounting.ledger import get_or_create_default_account
from app.core.database import Base, get_db
from app.core.security import reset_all_security_state
from app.iam.rbac import seed_iam
from app.main import create_app
from app.market_data.registry import seed_instruments
from app.strategies.engine import seed_default_strategies


@pytest.fixture()
def e2e_client():
    reset_all_security_state()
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
    reset_all_security_state()


def test_complete_quantedge_user_lifecycle(e2e_client: TestClient):
    # 1. Register isolated ₹10L workspace
    reg = e2e_client.post(
        "/api/v1/auth/register",
        json={
            "display_name": "Karan Mehta",
            "email": "karan.e2e@qe.test",
            "password": "KaranQuant#2026",
            "default_mode": "hybrid",
        },
    )
    assert reg.status_code == 200, reg.text
    token = reg.json()["access_token"]
    ws_id = reg.json()["workspace_id"]
    hdr = {"Authorization": f"Bearer {token}", "X-Workspace-Id": ws_id}

    # 2. Check live IST calendar & real NSE Market Pulse snapshot
    assert e2e_client.get("/api/v1/market-data/calendar?year=2026", headers=hdr).status_code == 200
    pulse = e2e_client.get("/api/v1/market-data/nse-pulse", headers=hdr)
    assert pulse.status_code == 200
    assert pulse.json()["summary"]["high_52w_count"] == 54

    # 3. Run backtest
    bt = e2e_client.post(
        "/api/v1/backtests/run",
        headers=hdr,
        json={
            "strategy_id": "stg-ema-crossover",
            "instrument_id": "NSE:RELIANCE",
            "provider_id": "quantedge_sample",
            "start_date": "2025-01-01",
            "end_date": "2026-12-28",
            "initial_capital": 1_000_000,
        },
    )
    assert bt.status_code == 200, bt.text
    assert len(bt.json()["equity_curve"]) > 10

    # 4. Pre-trade preview (cost breakdown + risk check)
    prev_ok = e2e_client.post(
        "/api/v1/paper/orders/preview",
        headers=hdr,
        json={"instrument_id": "NSE:RELIANCE", "side": "BUY", "order_type": "MARKET", "quantity": 10},
    )
    assert prev_ok.status_code == 200, prev_ok.text
    assert prev_ok.json()["approved"] is True
    assert prev_ok.json()["cost_breakdown"]["total"] > 0

    # Excessive order fails exposure/cash risk check cleanly in preview
    prev_bad = e2e_client.post(
        "/api/v1/paper/orders/preview",
        headers=hdr,
        json={"instrument_id": "NSE:RELIANCE", "side": "BUY", "order_type": "MARKET", "quantity": 10000},
    )
    assert prev_bad.status_code == 200
    assert prev_bad.json()["approved"] is False
    assert prev_bad.json()["rejection_reason"]

    # 5. Execute BUY, open LIMIT & cancel LIMIT, then partial SELL
    buy = e2e_client.post(
        "/api/v1/paper/orders",
        headers=hdr,
        json={"instrument_id": "NSE:RELIANCE", "side": "BUY", "order_type": "MARKET", "quantity": 10},
    )
    assert buy.status_code == 200 and buy.json()["status"] == "FILLED"

    infy_prev = e2e_client.post(
        "/api/v1/paper/orders/preview",
        headers=hdr,
        json={"instrument_id": "NSE:INFY", "side": "BUY", "order_type": "MARKET", "quantity": 5},
    )
    infy_limit = round(infy_prev.json()["reference_price"] * 0.95, 2)
    lim = e2e_client.post(
        "/api/v1/paper/orders",
        headers=hdr,
        json={"instrument_id": "NSE:INFY", "side": "BUY", "order_type": "LIMIT", "quantity": 5, "limit_price": infy_limit},
    )
    assert lim.status_code == 200, lim.text
    assert lim.json()["status"] == "OPEN"
    assert e2e_client.delete(f"/api/v1/paper/orders/{lim.json()['id']}", headers=hdr).status_code == 200

    sell = e2e_client.post(
        "/api/v1/paper/orders",
        headers=hdr,
        json={"instrument_id": "NSE:RELIANCE", "side": "SELL", "order_type": "MARKET", "quantity": 4},
    )
    assert sell.status_code == 200 and sell.json()["status"] == "FILLED"

    # 6. Verify ledger reconciliation + stress tests + CSV export
    acct = e2e_client.get("/api/v1/paper/account", headers=hdr)
    assert acct.status_code == 200
    assert acct.json()["reconciliation"]["reconciled"] is True
    assert acct.json()["open_positions_count"] == 1

    risk = e2e_client.get("/api/v1/risk/analytics", headers=hdr)
    assert risk.status_code == 200
    assert len(risk.json()["stress_tests"]) == 4
    assert risk.json()["stress_tests"][1]["pnl_impact_inr"] < 0  # -10% shock hurts long position

    csv_res = e2e_client.get("/api/v1/paper/ledger/export", headers=hdr)
    assert csv_res.status_code == 200 and "BUY_FILL" in csv_res.text and "SELL_FILL" in csv_res.text

    # 7. Verify cryptographic audit chain intact
    audit = e2e_client.get("/api/v1/admin/audit-logs/verify", headers=hdr)
    assert audit.status_code == 200 and audit.json()["intact"] is True

    # 8. Logout invalidates Bearer JWT immediately
    out = e2e_client.post("/api/v1/auth/logout", headers=hdr)
    assert out.status_code == 200 and out.json()["access_token_revoked"] is True
    assert e2e_client.get("/api/v1/paper/account", headers=hdr).status_code == 401
