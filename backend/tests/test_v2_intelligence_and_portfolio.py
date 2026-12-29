"""Tests for QuantEdge v2.0.0 Intelligence, Options Straddle, Portfolio Optimizer, Cancel-All & Compliance APIs."""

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
def v2_client():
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


def _register_and_headers(client: TestClient, email: str) -> dict[str, str]:
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "display_name": "Quant V2 Tester",
            "email": email,
            "password": "QuantV2Password#2026",
            "default_mode": "developer",
        },
    )
    assert reg.status_code == 200, reg.text
    return {
        "Authorization": f"Bearer {reg.json()['access_token']}",
        "X-Workspace-Id": reg.json()["workspace_id"],
    }


def test_market_regime_and_strategy_health(v2_client: TestClient):
    hdr = _register_and_headers(v2_client, "regime@qe.test")

    reg = v2_client.get("/api/v1/intelligence/market-regime", headers=hdr)
    assert reg.status_code == 200, reg.text
    body = reg.json()
    assert body["regime"] in {
        "RISK_OFF_DRAWDOWN",
        "HIGH_VOL_TREND",
        "LOW_VOL_TREND",
        "MEAN_REVERTING_RANGE",
    }
    assert 0.0 < body["confidence"] <= 1.0
    assert len(body["recommended_families"]) >= 1

    health = v2_client.get("/api/v1/intelligence/strategy-health", headers=hdr)
    assert health.status_code == 200, health.text
    hb = health.json()
    assert hb["summary"]["total"] >= 5
    assert len(hb["strategies"]) == hb["summary"]["total"]


def test_quant_screener_and_grounded_qa(v2_client: TestClient):
    hdr = _register_and_headers(v2_client, "screener@qe.test")

    sc = v2_client.get("/api/v1/intelligence/screener?preset=all", headers=hdr)
    assert sc.status_code == 200, sc.text
    sb = sc.json()
    assert sb["total_universe"] == 50
    assert sb["data_classification"] == "CSV_IMPORTED"
    assert sb["counts"]["high_turnover"] > 0

    unusual = v2_client.get("/api/v1/intelligence/screener?preset=unusual_activity", headers=hdr)
    assert unusual.status_code == 200
    assert unusual.json()["matched_count"] == unusual.json()["counts"]["unusual_activity"]

    for q, expected_intent in [
        ("Why did NIFTY 50 move today?", "market_move"),
        ("Which stocks have unusual pre-open gap?", "unusual_activity"),
        ("Show 52-week highs and lows", "extremes_52w"),
        ("What is the market regime?", "regime"),
        ("Which strategies are degraded?", "strategy_health"),
        ("How is my portfolio risk and VaR?", "portfolio_risk"),
    ]:
        ans = v2_client.post("/api/v1/intelligence/ask", headers=hdr, json={"question": q})
        assert ans.status_code == 200, ans.text
        assert ans.json()["intent"] == expected_intent
        assert len(ans.json()["citations"]) >= 1
        assert len(ans.json()["highlights"]) >= 1


def test_portfolio_optimizer_methods_and_validation(v2_client: TestClient):
    hdr = _register_and_headers(v2_client, "opt@qe.test")

    for method in ("equal_weight", "risk_parity", "min_variance", "max_sharpe"):
        res = v2_client.post(
            "/api/v1/portfolio/optimize",
            headers=hdr,
            json={
                "method": method,
                "capital_inr": 1_000_000.0,
                "max_weight": 0.25,
                "target_volatility": 0.14,
            },
        )
        assert res.status_code == 200, f"{method}: {res.text}"
        body = res.json()
        total_wt = sum(a["weight_pct"] for a in body["allocations"])
        assert abs(total_wt - 100.0) < 0.2
        assert all(a["weight_pct"] <= 25.01 for a in body["allocations"])
        assert body["invested_capital_inr"] + body["cash_reserve_inr"] == pytest.approx(1_000_000.0, abs=1.0)
        assert body["diversification_ratio"] >= 0.99

    bad = v2_client.post("/api/v1/portfolio/optimize", headers=hdr, json={"method": "unknown_algo"})
    assert bad.status_code == 400


def test_options_chain_nse_spot_and_expected_move(v2_client: TestClient):
    hdr = _register_and_headers(v2_client, "opts@qe.test")

    res = v2_client.get("/api/v1/options/chain?symbol=NSE:NIFTY50&expiry_days=14", headers=hdr)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["spot"] == 25274.85
    assert body["atm_straddle_price"] > 0
    assert body["expected_move_pts"] > 0
    assert body["expected_move_pct"] > 0
    assert body["data_source_type"] == "ANALYTICAL_BLACK_SCHOLES"


def test_cancel_all_open_orders_and_compliance_readiness(v2_client: TestClient):
    hdr = _register_and_headers(v2_client, "cancelall@qe.test")

    # Fetch reference price for INFY & RELIANCE
    p_infy = v2_client.post(
        "/api/v1/paper/orders/preview",
        headers=hdr,
        json={"instrument_id": "NSE:INFY", "side": "BUY", "order_type": "MARKET", "quantity": 1},
    ).json()["reference_price"]
    p_rel = v2_client.post(
        "/api/v1/paper/orders/preview",
        headers=hdr,
        json={"instrument_id": "NSE:RELIANCE", "side": "BUY", "order_type": "MARKET", "quantity": 1},
    ).json()["reference_price"]

    o1 = v2_client.post(
        "/api/v1/paper/orders",
        headers=hdr,
        json={"instrument_id": "NSE:INFY", "side": "BUY", "order_type": "LIMIT", "quantity": 2, "limit_price": round(p_infy * 0.94, 2)},
    )
    o2 = v2_client.post(
        "/api/v1/paper/orders",
        headers=hdr,
        json={"instrument_id": "NSE:RELIANCE", "side": "BUY", "order_type": "LIMIT", "quantity": 2, "limit_price": round(p_rel * 0.94, 2)},
    )
    assert o1.json()["status"] == "OPEN" and o2.json()["status"] == "OPEN"

    ca = v2_client.post("/api/v1/paper/orders/cancel-all", headers=hdr)
    assert ca.status_code == 200, ca.text
    assert ca.json()["cancelled_count"] == 2

    # Second call is idempotent
    ca2 = v2_client.post("/api/v1/paper/orders/cancel-all", headers=hdr)
    assert ca2.status_code == 200 and ca2.json()["cancelled_count"] == 0

    comp = v2_client.get("/api/v1/compliance/readiness", headers=hdr)
    assert comp.status_code == 200, comp.text
    cb = comp.json()
    assert cb["active_systems_count"] == 15
    assert cb["audit_chain_intact"] is True
    assert cb["app_version"] == "2.1.0"
