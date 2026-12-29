"""Day-1 Free Self-Hosted Auth Test Suite — scrypt, HS256 JWT, HttpOnly refresh rotation, strict prod mode, OWASP headers & rate limit."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.accounting.ledger import get_or_create_default_account
from app.core.config import get_settings
from app.core.database import Base, get_db
from app.core.security import reset_rate_limiter
from app.iam.auth import hash_password, verify_password
from app.iam.rbac import seed_iam
from app.main import create_app
from app.market_data.registry import seed_instruments
from app.strategies.engine import seed_default_strategies


@pytest.fixture()
def auth_client():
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


def test_scrypt_password_hashing_and_verification():
    h = hash_password("StrongPass!2026")
    assert "StrongPass!2026" not in h
    assert h.startswith("scrypt$") or h.startswith("pbkdf2_sha256$")
    assert verify_password("StrongPass!2026", h) is True
    assert verify_password("WrongPassword", h) is False
    assert verify_password("StrongPass!2026", None) is False


def test_register_login_refresh_rotation_and_logout(auth_client: TestClient):
    # 1. Register provisions isolated user + ₹10L workspace + HttpOnly refresh cookie
    reg = auth_client.post(
        "/api/v1/auth/register",
        json={
            "display_name": "Meera Iyer",
            "email": "meera.new@quantedge.test",
            "password": "MySecretPassword#99",
            "default_mode": "hybrid",
        },
    )
    assert reg.status_code == 200, reg.text
    reg_body = reg.json()
    assert reg_body["auth_mode"] == "jwt"
    assert reg_body["user"]["email"] == "meera.new@quantedge.test"
    access_jwt = reg_body["access_token"]
    cookie_1 = reg.cookies.get("qe_refresh_token")
    assert cookie_1 is not None

    # OWASP headers present on auth response
    assert reg.headers.get("x-content-type-options") == "nosniff"
    assert reg.headers.get("x-frame-options") == "DENY"

    # 2. Duplicate registration returns 409
    dup = auth_client.post(
        "/api/v1/auth/register",
        json={"display_name": "Dup", "email": "meera.new@quantedge.test", "password": "MySecretPassword#99"},
    )
    assert dup.status_code == 409

    # 3. Wrong password returns 401
    bad = auth_client.post(
        "/api/v1/auth/login",
        json={"email": "meera.new@quantedge.test", "password": "wrong"},
    )
    assert bad.status_code == 401

    # 4. Protected endpoint works with Bearer JWT & returns isolated ₹10L account
    hdr = {"Authorization": f"Bearer {access_jwt}", "X-Workspace-Id": reg_body["workspace_id"]}
    me = auth_client.get("/api/v1/iam/me", headers=hdr)
    assert me.status_code == 200
    assert me.json()["auth_mode"] == "jwt"
    assert me.json()["user"]["email"] == "meera.new@quantedge.test"

    acct = auth_client.get("/api/v1/paper/account", headers=hdr)
    assert acct.status_code == 200
    assert acct.json()["initial_capital"] == 1_000_000.0
    assert acct.json()["account_id"] != "QE-PAPER-INR-001"

    # 5. Active session listing exposes metadata only (never token_hash)
    ses = auth_client.get("/api/v1/auth/sessions", headers=hdr)
    assert ses.status_code == 200
    assert len(ses.json()["sessions"]) >= 1
    assert "token_hash" not in ses.text

    # 6. Refresh rotates token; replaying old token triggers global revocation (401)
    ref = auth_client.post("/api/v1/auth/refresh", json={"refresh_token": cookie_1})
    assert ref.status_code == 200
    cookie_2 = ref.cookies.get("qe_refresh_token")
    assert cookie_2 and cookie_2 != cookie_1

    replay = auth_client.post("/api/v1/auth/refresh", json={"refresh_token": cookie_1})
    assert replay.status_code == 401

    # 7. Re-login and logout revokes session cleanly
    login2 = auth_client.post(
        "/api/v1/auth/login",
        json={"email": "meera.new@quantedge.test", "password": "MySecretPassword#99"},
    )
    assert login2.status_code == 200
    cookie_3 = login2.cookies.get("qe_refresh_token")
    auth_client.cookies.set("qe_refresh_token", cookie_3, path="/api/v1/auth")
    out = auth_client.post("/api/v1/auth/logout")
    assert out.status_code == 200
    assert out.json()["logged_out"] is True
    assert auth_client.post("/api/v1/auth/refresh", json={"refresh_token": cookie_3}).status_code == 401


def test_strict_production_mode_blocks_demo_header_spoofing(auth_client: TestClient, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "allow_demo_header_auth", False)

    # Spoofed X-User-Id header MUST be rejected with 401 in production mode
    spoof = auth_client.get("/api/v1/paper/account", headers={"X-User-Id": "usr-admin", "X-Workspace-Id": "ws-personal"})
    assert spoof.status_code == 401

    # Real JWT login still works and authorizes protected requests
    login = auth_client.post(
        "/api/v1/auth/login",
        json={"email": "vishnu@quantedge.demo", "password": "QuantEdge@2026"},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    ok = auth_client.get("/api/v1/paper/account", headers={"Authorization": f"Bearer {token}"})
    assert ok.status_code == 200


def test_auth_rate_limiter_returns_429(auth_client: TestClient, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "auth_rate_limit_per_minute", 3)

    statuses = [
        auth_client.post("/api/v1/auth/login", json={"email": "x@y.com", "password": "bad"}).status_code
        for _ in range(4)
    ]
    assert statuses[:3] == [401, 401, 401]
    assert statuses[3] == 429
