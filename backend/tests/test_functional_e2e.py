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


def test_stop_and_stop_limit_preview_and_matching(e2e_client: TestClient):
    reg = e2e_client.post(
        "/api/v1/auth/register",
        json={
            "display_name": "Neha Stop Orders",
            "email": "neha.stop@qe.test",
            "password": "NehaQuant#2026",
            "default_mode": "hybrid",
        },
    )
    assert reg.status_code == 200, reg.text
    hdr = {
        "Authorization": f"Bearer {reg.json()['access_token']}",
        "X-Workspace-Id": reg.json()["workspace_id"],
    }

    # Fetch reference price for NSE:RELIANCE
    base_prev = e2e_client.post(
        "/api/v1/paper/orders/preview",
        headers=hdr,
        json={"instrument_id": "NSE:RELIANCE", "side": "BUY", "order_type": "MARKET", "quantity": 5},
    )
    assert base_prev.status_code == 200
    ref_price = base_prev.json()["reference_price"]

    # STOP order preview succeeds with in-band stop_price
    stop_ok = e2e_client.post(
        "/api/v1/paper/orders/preview",
        headers=hdr,
        json={
            "instrument_id": "NSE:RELIANCE",
            "side": "BUY",
            "order_type": "STOP",
            "quantity": 5,
            "stop_price": round(ref_price * 1.02, 2),
        },
    )
    assert stop_ok.status_code == 200, stop_ok.text
    assert stop_ok.json()["stop_price"] == round(ref_price * 1.02, 2)
    assert stop_ok.json()["approved"] is True

    # Out-of-band stop_price (> +20%) rejected with 400
    stop_bad = e2e_client.post(
        "/api/v1/paper/orders/preview",
        headers=hdr,
        json={
            "instrument_id": "NSE:RELIANCE",
            "side": "BUY",
            "order_type": "STOP",
            "quantity": 5,
            "stop_price": round(ref_price * 1.50, 2),
        },
    )
    assert stop_bad.status_code == 400

    # STOP_LIMIT order preview succeeds
    sl_stop = round(ref_price * 1.02, 2)
    sl_limit = round(ref_price * 1.03, 2)
    sl_prev = e2e_client.post(
        "/api/v1/paper/orders/preview",
        headers=hdr,
        json={
            "instrument_id": "NSE:RELIANCE",
            "side": "BUY",
            "order_type": "STOP_LIMIT",
            "quantity": 5,
            "stop_price": sl_stop,
            "limit_price": sl_limit,
        },
    )
    assert sl_prev.status_code == 200, sl_prev.text
    assert sl_prev.json()["approved"] is True

    # Place OPEN STOP_LIMIT order (below trigger right now)
    sl_ord = e2e_client.post(
        "/api/v1/paper/orders",
        headers=hdr,
        json={
            "instrument_id": "NSE:RELIANCE",
            "side": "BUY",
            "order_type": "STOP_LIMIT",
            "quantity": 5,
            "stop_price": sl_stop,
            "limit_price": sl_limit,
        },
    )
    assert sl_ord.status_code == 200, sl_ord.text
    assert sl_ord.json()["status"] == "OPEN"

    # Match order by moving price into [stop, limit] trigger zone
    trigger_price = round(ref_price * 1.025, 2)
    match = e2e_client.post(
        "/api/v1/paper/match-orders",
        headers=hdr,
        json={"price_overrides": {"NSE:RELIANCE": trigger_price}},
    )
    assert match.status_code == 200, match.text
    assert len(match.json()["matched_orders"]) == 1

    orders = e2e_client.get("/api/v1/paper/orders", headers=hdr).json()["orders"]
    matched_order = next(o for o in orders if o["id"] == sl_ord.json()["id"])
    assert matched_order["status"] == "FILLED"


def test_risk_config_update_and_audit_chain(e2e_client: TestClient):
    reg = e2e_client.post(
        "/api/v1/auth/register",
        json={
            "display_name": "Arjun Risk Config",
            "email": "arjun.risk@qe.test",
            "password": "ArjunQuant#2026",
            "default_mode": "visual",
        },
    )
    assert reg.status_code == 200, reg.text
    hdr = {
        "Authorization": f"Bearer {reg.json()['access_token']}",
        "X-Workspace-Id": reg.json()["workspace_id"],
    }

    patch = e2e_client.patch(
        "/api/v1/risk/config",
        headers=hdr,
        json={
            "risk_per_trade_pct": 0.0025,
            "daily_loss_limit_inr": 5000,
            "max_open_positions": 5,
            "max_portfolio_exposure_pct": 0.40,
        },
    )
    assert patch.status_code == 200, patch.text

    acct = e2e_client.get("/api/v1/paper/account", headers=hdr).json()
    assert acct["risk_limits"]["risk_per_trade_pct"] == 0.0025
    assert acct["risk_limits"]["daily_loss_limit_inr"] == 5000.0
    assert acct["risk_limits"]["max_open_positions"] == 5
    assert acct["risk_limits"]["max_portfolio_exposure_pct"] == 0.40

    risk = e2e_client.get("/api/v1/risk/analytics", headers=hdr).json()
    assert risk["risk_limits"]["max_portfolio_exposure_pct"] == 0.40

    audit = e2e_client.get("/api/v1/admin/audit-logs/verify", headers=hdr).json()
    assert audit["intact"] is True


def test_custom_strategy_delete_and_builtin_protection(e2e_client: TestClient):
    reg = e2e_client.post(
        "/api/v1/auth/register",
        json={
            "display_name": "Meera Strategy Cleanup",
            "email": "meera.del@qe.test",
            "password": "MeeraQuant#2026",
            "default_mode": "hybrid",
        },
    )
    assert reg.status_code == 200, reg.text
    hdr = {
        "Authorization": f"Bearer {reg.json()['access_token']}",
        "X-Workspace-Id": reg.json()["workspace_id"],
    }

    # Built-in global strategy cannot be deleted
    blocked = e2e_client.delete("/api/v1/strategies/stg-ema-crossover", headers=hdr)
    assert blocked.status_code == 403

    # Custom workspace strategy can be created, validated, deleted, and then 404s
    created = e2e_client.post(
        "/api/v1/strategies",
        headers=hdr,
        json={
            "name": "Temp Custom RSI Strategy",
            "strategy_key": "visual_custom",
            "category": "Mean Reversion",
            "description": "Temporary test strategy for delete flow verification.",
            "exchange": "NSE",
            "universe": ["NSE:RELIANCE"],
            "timeframe": "1d",
        },
    )
    assert created.status_code == 200, created.text
    stg_id = created.json()["id"]

    deleted = e2e_client.delete(f"/api/v1/strategies/{stg_id}", headers=hdr)
    assert deleted.status_code == 200 and deleted.json()["deleted"] is True

    again = e2e_client.delete(f"/api/v1/strategies/{stg_id}", headers=hdr)
    assert again.status_code == 404
