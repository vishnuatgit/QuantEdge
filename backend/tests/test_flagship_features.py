"""Tests for QuantEdge Flagship Upgrade: Demo Suite Seeder, Strategy Compare, Stress Test, Scoped API Keys & Live WS Ticker."""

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
def flagship_client():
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


def test_full_demo_suite_seeder_and_idempotency(flagship_client: TestClient):
    res1 = flagship_client.post("/api/v1/workspace/seed-demo-suite")
    assert res1.status_code == 200, res1.text
    d1 = res1.json()
    assert d1["paper_orders_seeded"] == 5
    assert d1["journal_entries_seeded"] == 4
    assert d1["backtests_seeded"] == 3
    assert d1["account"]["reconciliation"]["reconciled"] is True
    assert d1["account"]["open_positions_count"] == 4

    # Second call must be strictly idempotent
    res2 = flagship_client.post("/api/v1/workspace/seed-demo-suite")
    assert res2.status_code == 200
    d2 = res2.json()
    assert d2["paper_orders_seeded"] == 0
    assert d2["journal_entries_seeded"] == 0
    assert d2["backtests_seeded"] == 0

    jrn = flagship_client.get("/api/v1/journal")
    assert jrn.status_code == 200
    assert len(jrn.json()["entries"]) >= 4


def test_multi_strategy_compare_ranks_all_five(flagship_client: TestClient):
    res = flagship_client.post(
        "/api/v1/backtests/compare",
        json={
            "instrument_id": "NSE:RELIANCE",
            "provider_id": "quantedge_sample",
            "start_date": "2024-06-01",
            "end_date": "2026-12-28",
            "initial_capital": 1_000_000,
        },
    )
    assert res.status_code == 200, res.text
    data = res.json()
    board = data["leaderboard"]
    assert len(board) == 5
    assert [row["rank"] for row in board] == [1, 2, 3, 4, 5]
    # Verify Sharpe ordering (non-increasing)
    for i in range(len(board) - 1):
        assert board[i]["sharpe_ratio"] >= board[i + 1]["sharpe_ratio"]
    assert len(data["equity_series"]) >= 20
    assert data["winner"]["strategy_key"] == board[0]["strategy_key"]


def test_portfolio_stress_test_math_and_matrix(flagship_client: TestClient):
    # Seed 4 holdings first
    flagship_client.post("/api/v1/workspace/seed-demo-suite")

    res = flagship_client.post(
        "/api/v1/portfolio/stress-test",
        json={"scenario": "black_swan_10"},
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert len(data["holdings"]) == 4
    assert data["total_pnl_impact"] < 0
    assert data["projected_equity"] < data["current_equity"]
    assert len(data["preset_matrix"]) == 5

    # Per-holding sum matches total_pnl_impact
    sum_impacts = round(sum(h["pnl_impact"] for h in data["holdings"]), 2)
    assert abs(sum_impacts - data["total_pnl_impact"]) <= 0.05

    # Rally preset should produce positive P&L
    rally = flagship_client.post(
        "/api/v1/portfolio/stress-test",
        json={"scenario": "rally_6"},
    )
    assert rally.status_code == 200
    assert rally.json()["total_pnl_impact"] > 0

    # Custom shock override
    custom = flagship_client.post(
        "/api/v1/portfolio/stress-test",
        json={"scenario": "custom", "market_shock_pct": -15.0},
    )
    assert custom.status_code == 200
    assert custom.json()["market_shock_pct"] == -15.0


def test_scoped_api_key_lifecycle_least_privilege_and_posture(flagship_client: TestClient):
    create_res = flagship_client.post(
        "/api/v1/auth/api-keys",
        json={
            "name": "ReadOnly Notebook Key",
            "scopes": ["portfolio:read", "dashboard:read"],
            "expires_in_days": 30,
        },
    )
    assert create_res.status_code == 200, create_res.text
    created = create_res.json()
    raw_secret = created["secret"]
    key_id = created["api_key"]["id"]
    assert raw_secret.startswith("qe_live_")
    assert "key_hash" not in created["api_key"]

    # Read endpoint succeeds with scoped key
    ok_res = flagship_client.get(
        "/api/v1/paper/account",
        headers={"X-API-Key": raw_secret},
    )
    assert ok_res.status_code == 200

    # Write endpoint MUST be denied (least-privilege scope intersection)
    denied_res = flagship_client.post(
        "/api/v1/paper/orders",
        headers={"X-API-Key": raw_secret},
        json={
            "instrument_id": "NSE:RELIANCE",
            "side": "BUY",
            "order_type": "MARKET",
            "quantity": 1,
        },
    )
    assert denied_res.status_code == 403

    # Security posture reflects 16 layers & active_api_keys >= 1
    posture = flagship_client.get("/api/v1/security/posture")
    assert posture.status_code == 200
    p_data = posture.json()
    assert len(p_data["layers"]) == 16
    assert p_data["active_api_keys"] >= 1
    assert p_data["audit_chain"]["intact"] is True
    assert "telemetry" in p_data

    # Revoke key -> immediate 401
    rev = flagship_client.delete(f"/api/v1/auth/api-keys/{key_id}")
    assert rev.status_code == 200
    assert rev.json()["revoked"] is True

    after_rev = flagship_client.get(
        "/api/v1/paper/account",
        headers={"X-API-Key": raw_secret},
    )
    assert after_rev.status_code == 401


def test_websocket_streams_initial_market_ticker(flagship_client: TestClient):
    with flagship_client.websocket_connect("/api/v1/ws?workspace_id=ws-personal&subscribe_ticker=1") as ws:
        msg1 = ws.receive_json()
        assert msg1["type"] == "ws.connected"
        msg2 = ws.receive_json()
        assert msg2["type"] == "market.ticker"
        quotes = msg2["data"]["quotes"]
        assert len(quotes) >= 5
        symbols = {q["instrument_id"] for q in quotes}
        assert "NSE:NIFTY50" in symbols
        assert "NSE:RELIANCE" in symbols
        ws.send_text("ping")
        pong = ws.receive_json()
        assert pong["type"] == "pong"


def test_strategy_recommendations_explainability(flagship_client: TestClient):
    res = flagship_client.get(
        "/api/v1/intelligence/recommend-strategies?instrument_id=NSE:RELIANCE&provider_id=quantedge_sample"
    )
    assert res.status_code == 200, res.text
    data = res.json()
    recs = data["recommendations"]
    assert len(recs) == 5
    for i in range(len(recs) - 1):
        assert recs[i]["fit_score"] >= recs[i + 1]["fit_score"]
    top = data["top_pick"]
    assert len(top["why_this_strategy"]) > 20
    assert len(top["when_it_works"]) > 10
    assert len(top["when_it_fails"]) > 10
    assert top["suggested_risk_controls"]["stop_loss_pct"] >= 1.5
    assert "vol_20d_pct" in data["diagnostics"]

    qa = flagship_client.post(
        "/api/v1/intelligence/ask",
        json={"question": "Which strategy should I use right now and why?"},
    )
    assert qa.status_code == 200
    assert qa.json()["intent"] == "strategy_recommendation"
    assert "Why:" in qa.json()["answer"]


def test_trade_signals_buy_hold_sell(flagship_client: TestClient):
    flagship_client.post("/api/v1/workspace/seed-demo-suite")
    res = flagship_client.get("/api/v1/intelligence/trade-signals")
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["summary"]["total"] >= 10
    assert data["summary"]["held"] == 4
    for sig in data["signals"]:
        assert sig["action"] in {"BUY", "HOLD", "SELL"}
        assert 55 <= sig["confidence"] <= 94
        assert len(sig["reasons"]) >= 1
        if sig["action"] == "SELL":
            assert sig["stop_loss_price"] > sig["last_price"]
            assert sig["target_price"] < sig["last_price"]
        else:
            assert sig["stop_loss_price"] < sig["last_price"]
            assert sig["target_price"] > sig["last_price"]


def test_advanced_security_waf_crypto_and_ip_allowlist(flagship_client: TestClient, monkeypatch):
    from app.core.config import get_settings
    from app.core.crypto import decrypt_secret, encrypt_secret

    # 1. Authenticated at-rest encryption round-trip & tamper detection
    sample = "JBSWY3DPEHPK3PXP"
    enc = encrypt_secret(sample)
    assert enc.startswith("enc:v1:")
    assert sample not in enc
    assert decrypt_secret(enc) == sample
    assert decrypt_secret(sample) == sample  # legacy plaintext passthrough
    tampered = enc[:-2] + ("AA" if not enc.endswith("AA") else "BB")
    with pytest.raises(ValueError):
        decrypt_secret(tampered)

    # 2. Edge WAF blocks path traversal & XSS query probes cleanly
    waf_trav = flagship_client.get("/api/v1/market-data/instruments?q=../../etc/passwd")
    assert waf_trav.status_code == 400
    waf_xss = flagship_client.get("/api/v1/market-data/instruments?q=<script>alert(1)</script>")
    assert waf_xss.status_code == 400
    posture = flagship_client.get("/api/v1/security/posture").json()
    assert posture["telemetry"]["blocked_waf_probes"] >= 2

    # 3. Static IP / CIDR allowlist blocks disallowed IP and permits matching CIDR
    settings = get_settings()
    monkeypatch.setattr(settings, "allowed_api_ips", "10.10.0.0/16")
    blocked = flagship_client.get(
        "/api/v1/market-data/instruments",
        headers={"X-Forwarded-For": "203.0.113.50"},
    )
    assert blocked.status_code == 403
    allowed = flagship_client.get(
        "/api/v1/market-data/instruments",
        headers={"X-Forwarded-For": "10.10.5.9"},
    )
    assert allowed.status_code == 200
    # /health stays exempt for container health checks
    assert flagship_client.get(
        "/api/v1/health",
        headers={"X-Forwarded-For": "203.0.113.50"},
    ).status_code == 200
