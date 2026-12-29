"""Adversarial Defense-in-Depth Security Test Suite."""

import base64
import json
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.accounting.ledger import get_or_create_default_account
from app.core.config import get_settings
from app.core.database import Base, get_db
from app.core.security import reset_all_security_state
from app.iam.rbac import seed_iam
from app.main import create_app
from app.market_data.registry import seed_instruments
from app.models.entities import AuditLogModel
from app.strategies.engine import seed_default_strategies


@pytest.fixture()
def sec_env():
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
        yield TestingSession, client
    reset_all_security_state()


def test_weak_password_rejected_on_register_and_change(sec_env):
    _, client = sec_env
    weak = client.post(
        "/api/v1/auth/register",
        json={"display_name": "Weak User", "email": "weak@qe.test", "password": "password"},
    )
    assert weak.status_code == 400

    ok = client.post(
        "/api/v1/auth/register",
        json={"display_name": "Strong User", "email": "strong@qe.test", "password": "StrongPass#2026"},
    )
    assert ok.status_code == 200
    hdr = {"Authorization": f"Bearer {ok.json()['access_token']}", "X-Workspace-Id": ok.json()["workspace_id"]}
    bad_chg = client.post(
        "/api/v1/auth/change-password",
        headers=hdr,
        json={"current_password": "StrongPass#2026", "new_password": "12345678"},
    )
    assert bad_chg.status_code == 400


def test_bruteforce_login_lockout_returns_423(sec_env):
    _, client = sec_env
    for _ in range(5):
        r = client.post(
            "/api/v1/auth/login",
            json={"email": "vishnu@quantedge.demo", "password": "WrongPassword!9"},
        )
        assert r.status_code == 401

    locked = client.post(
        "/api/v1/auth/login",
        json={"email": "vishnu@quantedge.demo", "password": "QuantEdge@2026"},
    )
    assert locked.status_code == 423
    assert int(locked.headers.get("retry-after", "0")) > 0


def test_refresh_token_replay_theft_triggers_global_revocation(sec_env):
    _, client = sec_env
    reg = client.post(
        "/api/v1/auth/register",
        json={"display_name": "Alice", "email": "alice.sec@qe.test", "password": "AliceStrong#2026"},
    )
    assert reg.status_code == 200
    access_jwt = reg.json()["access_token"]
    ws_id = reg.json()["workspace_id"]
    cookie_1 = reg.cookies.get("qe_refresh_token")

    # Legitimate rotation issues cookie_2 and marks cookie_1 revoked
    rot = client.post("/api/v1/auth/refresh", json={"refresh_token": cookie_1})
    assert rot.status_code == 200
    cookie_2 = rot.cookies.get("qe_refresh_token")
    assert cookie_2 and cookie_2 != cookie_1

    # Attacker replays stolen cookie_1 -> triggers global revocation!
    replay = client.post("/api/v1/auth/refresh", json={"refresh_token": cookie_1})
    assert replay.status_code == 401
    assert "reuse detected" in replay.json()["detail"].lower()

    # Even cookie_2 AND previously issued access_jwt MUST now be revoked
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": cookie_2}).status_code == 401
    assert (
        client.get(
            "/api/v1/iam/me",
            headers={"Authorization": f"Bearer {access_jwt}", "X-Workspace-Id": ws_id},
        ).status_code
        == 401
    )


def test_instant_jwt_revocation_on_logout_and_tampered_tokens(sec_env):
    _, client = sec_env
    reg = client.post(
        "/api/v1/auth/register",
        json={"display_name": "Bob", "email": "bob.sec@qe.test", "password": "BobStrong#2026"},
    )
    token = reg.json()["access_token"]
    ws_id = reg.json()["workspace_id"]
    hdr = {"Authorization": f"Bearer {token}", "X-Workspace-Id": ws_id}

    assert client.get("/api/v1/paper/account", headers=hdr).status_code == 200

    # Tampered signature rejected
    parts = token.split(".")
    bad_sig = f"{parts[0]}.{parts[1]}.AAAA"
    assert client.get("/api/v1/paper/account", headers={"Authorization": f"Bearer {bad_sig}"}).status_code == 401

    # alg=none forgery rejected
    none_hdr = base64.urlsafe_b64encode(json.dumps({"alg": "none", "typ": "JWT"}).encode()).rstrip(b"=").decode()
    none_tok = f"{none_hdr}.{parts[1]}."
    assert client.get("/api/v1/paper/account", headers={"Authorization": f"Bearer {none_tok}"}).status_code == 401

    # Logout immediately revokes unexpired Bearer JWT
    out = client.post("/api/v1/auth/logout", headers=hdr)
    assert out.status_code == 200
    assert out.json()["access_token_revoked"] is True
    assert client.get("/api/v1/paper/account", headers=hdr).status_code == 401


def test_owasp_headers_hsts_and_payload_dos_guard(sec_env, monkeypatch):
    _, client = sec_env
    settings = get_settings()
    monkeypatch.setattr(settings, "cookie_secure", True)

    res = client.get("/api/v1/paper/account")
    assert res.status_code == 200
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"
    assert res.headers.get("cross-origin-opener-policy") == "same-origin"
    assert res.headers.get("cross-origin-resource-policy") == "same-site"
    assert res.headers.get("x-permitted-cross-domain-policies") == "none"
    assert "frame-ancestors 'none'" in res.headers.get("content-security-policy", "")
    assert "max-age=31536000" in res.headers.get("strict-transport-security", "")
    assert "no-store" in res.headers.get("cache-control", "")
    assert res.headers.get("x-ratelimit-limit") is not None

    # Oversized JSON payload > 1 MB rejected with HTTP 413
    huge = client.post(
        "/api/v1/auth/login",
        content=b"x" * (1_050_000),
        headers={"Content-Type": "application/json"},
    )
    assert huge.status_code == 413


def test_audit_log_hash_chain_tamper_detection_and_posture(sec_env):
    TestingSession, client = sec_env
    reg = client.post(
        "/api/v1/auth/register",
        json={"display_name": "Auditor", "email": "auditor@qe.test", "password": "AuditorPass#2026"},
    )
    token = reg.json()["access_token"]
    ws_id = reg.json()["workspace_id"]
    hdr = {"Authorization": f"Bearer {token}", "X-Workspace-Id": ws_id}

    # Generate additional chained audit entries
    client.post(
        "/api/v1/paper/orders",
        headers=hdr,
        json={"instrument_id": "NSE:RELIANCE", "side": "BUY", "order_type": "MARKET", "quantity": 5},
    )
    posture = client.get("/api/v1/security/posture", headers=hdr)
    assert posture.status_code == 200
    assert posture.json()["audit_chain"]["intact"] is True
    assert posture.json()["audit_chain"]["chained_entries"] >= 2

    ver_ok = client.get("/api/v1/admin/audit-logs/verify", headers=hdr)
    assert ver_ok.status_code == 200
    assert ver_ok.json()["intact"] is True

    # Simulate database insider tampering on an audit row
    with TestingSession() as db:
        row = db.scalar(
            select(AuditLogModel)
            .where(AuditLogModel.workspace_id == ws_id)
            .order_by(AuditLogModel.id.desc())
        )
        assert row is not None
        tampered_id = row.id
        row.action = "tampered:action"
        db.commit()

    ver_bad = client.get("/api/v1/admin/audit-logs/verify", headers=hdr)
    assert ver_bad.status_code == 200
    assert ver_bad.json()["intact"] is False
    assert ver_bad.json()["first_broken_id"] == tampered_id
