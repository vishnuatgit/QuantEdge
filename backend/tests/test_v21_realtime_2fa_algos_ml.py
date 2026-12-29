"""Tests for QuantEdge v2.1.0 — RFC 6238 TOTP 2FA, WebSocket stream, Execution Algos & Purged ML Walk-Forward."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.accounting.ledger import get_or_create_default_account
from app.core.database import Base, get_db
from app.core.security import reset_all_security_state
from app.iam.rbac import seed_iam
from app.iam.totp import compute_totp
from app.main import create_app
from app.market_data.registry import seed_instruments
from app.strategies.engine import seed_default_strategies


@pytest.fixture()
def v21_client():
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


def _register(client: TestClient, email: str, password: str = "QuantV21Pass#2026"):
    reg = client.post(
        "/api/v1/auth/register",
        json={"display_name": "Quant V21", "email": email, "password": password, "default_mode": "developer"},
    )
    assert reg.status_code == 200, reg.text
    hdr = {
        "Authorization": f"Bearer {reg.json()['access_token']}",
        "X-Workspace-Id": reg.json()["workspace_id"],
    }
    return reg.json(), hdr


def test_totp_2fa_full_lifecycle_and_recovery_codes(v21_client: TestClient):
    _reg, hdr = _register(v21_client, "mfa@qe.test")

    assert v21_client.get("/api/v1/auth/2fa/status", headers=hdr).json()["enabled"] is False

    setup = v21_client.post("/api/v1/auth/2fa/setup", headers=hdr)
    assert setup.status_code == 200, setup.text
    secret = setup.json()["secret"]
    assert setup.json()["otpauth_uri"].startswith("otpauth://totp/")

    # Invalid code rejected
    bad_en = v21_client.post("/api/v1/auth/2fa/enable", headers=hdr, json={"code": "000000"})
    assert bad_en.status_code == 400

    # Valid code enables 2FA & issues 8 recovery codes
    en = v21_client.post("/api/v1/auth/2fa/enable", headers=hdr, json={"code": compute_totp(secret)})
    assert en.status_code == 200, en.text
    codes = en.json()["recovery_codes"]
    assert len(codes) == 8

    # Login without code -> 403 MFA_REQUIRED
    login_no_mfa = v21_client.post("/api/v1/auth/login", json={"email": "mfa@qe.test", "password": "QuantV21Pass#2026"})
    assert login_no_mfa.status_code == 403
    assert login_no_mfa.json()["detail"]["code"] == "MFA_REQUIRED"

    # Login with valid TOTP -> 200
    login_totp = v21_client.post(
        "/api/v1/auth/login",
        json={"email": "mfa@qe.test", "password": "QuantV21Pass#2026", "totp_code": compute_totp(secret)},
    )
    assert login_totp.status_code == 200, login_totp.text

    # Login with single-use recovery code -> 200, reuse -> 401
    login_rec = v21_client.post(
        "/api/v1/auth/login",
        json={"email": "mfa@qe.test", "password": "QuantV21Pass#2026", "totp_code": codes[0]},
    )
    assert login_rec.status_code == 200, login_rec.text

    login_rec_reuse = v21_client.post(
        "/api/v1/auth/login",
        json={"email": "mfa@qe.test", "password": "QuantV21Pass#2026", "totp_code": codes[0]},
    )
    assert login_rec_reuse.status_code == 401

    # Posture reflects ACTIVE 2FA
    posture = v21_client.get("/api/v1/security/posture", headers=hdr).json()
    mfa_layer = next(l for l in posture["layers"] if l["id"] == "totp_2fa")
    assert mfa_layer["status"] == "ACTIVE"

    # Disable 2FA
    dis = v21_client.post(
        "/api/v1/auth/2fa/disable",
        headers=hdr,
        json={"password": "QuantV21Pass#2026", "code": compute_totp(secret)},
    )
    assert dis.status_code == 200 and dis.json()["enabled"] is False


def test_websocket_connect_and_ping_pong(v21_client: TestClient):
    with v21_client.websocket_connect("/api/v1/ws?workspace_id=ws-personal") as ws:
        hello = ws.receive_json()
        assert hello["type"] == "ws.connected"
        assert hello["workspace_id"] == "ws-personal"
        ws.send_text("ping")
        pong = ws.receive_json()
        assert pong["type"] == "pong"


def test_execution_algos_twap_vwap_iceberg(v21_client: TestClient):
    _reg, hdr = _register(v21_client, "algos@qe.test")

    for algo in ("TWAP", "VWAP", "ICEBERG"):
        plan_res = v21_client.post(
            "/api/v1/paper/orders/algo-plan",
            headers=hdr,
            json={
                "instrument_id": "NSE:RELIANCE",
                "side": "BUY",
                "algo_type": algo,
                "total_quantity": 25,
                "slices": 5,
                "duration_minutes": 30,
                "provider_id": "nse_market_watch",
            },
        )
        assert plan_res.status_code == 200, f"{algo}: {plan_res.text}"
        plan = plan_res.json()
        assert sum(s["quantity"] for s in plan["schedule"]) == 25
        assert plan["estimated_savings_bps"] >= 0
        assert plan["data_source_type"] == "IMPORTED"

    exec_res = v21_client.post(
        "/api/v1/paper/orders/algo-execute",
        headers=hdr,
        json={
            "instrument_id": "NSE:RELIANCE",
            "side": "BUY",
            "algo_type": "VWAP",
            "total_quantity": 10,
            "slices": 4,
            "duration_minutes": 20,
            "provider_id": "nse_market_watch",
        },
    )
    assert exec_res.status_code == 200, exec_res.text
    body = exec_res.json()
    assert body["executed_slices"] == 4
    assert body["total_filled_quantity"] == 10
    assert body["avg_execution_price"] > 0

    acct = v21_client.get("/api/v1/paper/account", headers=hdr).json()
    assert acct["reconciliation"]["reconciled"] is True


def test_purged_ml_walkforward_signal_lab(v21_client: TestClient):
    _reg, hdr = _register(v21_client, "mllab@qe.test")
    res = v21_client.post(
        "/api/v1/research/ml-walkforward",
        headers=hdr,
        json={
            "instrument_id": "NSE:RELIANCE",
            "provider_id": "quantedge_sample",
            "n_folds": 4,
            "embargo_bars": 5,
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["n_folds"] == 4
    assert body["embargo_bars"] == 5
    assert 0.0 <= body["metrics"]["oos_accuracy"] <= 1.0
    assert len(body["feature_importance"]) == 7
    assert sum(f["importance"] for f in body["feature_importance"]) == pytest.approx(1.0, abs=0.01)
    assert len(body["equity_curve"]) == body["metrics"]["oos_bars"]
