"""Sessions & Statements Verification Suite: Password change, individual session revocation, user isolation,
and downloadable CSV paper-account ledger & execution statement exports."""

import csv
import io
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.accounting.ledger import get_or_create_default_account
from app.accounting.statements import _safe_csv_text
from app.core.database import Base, get_db
from app.core.security import reset_rate_limiter
from app.iam.rbac import seed_iam
from app.main import create_app
from app.market_data.registry import seed_instruments
from app.strategies.engine import seed_default_strategies


@pytest.fixture()
def sessions_client():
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


def test_change_password_and_session_revocation(sessions_client: TestClient):
    # Register user_a (session 1)
    reg_a = sessions_client.post(
        "/api/v1/auth/register",
        json={
            "display_name": "Ananya Rao",
            "email": "ananya@quantedge.test",
            "password": "OldPassword#2026",
            "default_mode": "visual",
        },
    )
    assert reg_a.status_code == 200, reg_a.text
    token_a1 = reg_a.cookies.get("qe_refresh_token")
    hdr_a = {
        "Authorization": f"Bearer {reg_a.json()['access_token']}",
        "X-Workspace-Id": reg_a.json()["workspace_id"],
    }

    # Login user_a again (session 2)
    log_a2 = sessions_client.post(
        "/api/v1/auth/login",
        json={"email": "ananya@quantedge.test", "password": "OldPassword#2026"},
    )
    assert log_a2.status_code == 200
    token_a2 = log_a2.cookies.get("qe_refresh_token")
    assert token_a1 and token_a2 and token_a1 != token_a2

    # List sessions -> 2 active sessions (newest first)
    ses = sessions_client.get("/api/v1/auth/sessions", headers=hdr_a)
    assert ses.status_code == 200
    sessions = ses.json()["sessions"]
    assert len(sessions) == 2
    # Revoke older session (session 1)
    older_id = sessions[-1]["id"]
    rev = sessions_client.post(f"/api/v1/auth/sessions/{older_id}/revoke", headers=hdr_a)
    assert rev.status_code == 200
    assert rev.json()["revoked"] is True

    # Revoked token_a1 fails refresh; token_a2 still refreshes cleanly
    r1 = sessions_client.post("/api/v1/auth/refresh", json={"refresh_token": token_a1})
    assert r1.status_code == 401
    r2 = sessions_client.post("/api/v1/auth/refresh", json={"refresh_token": token_a2})
    assert r2.status_code == 200
    token_a2_rotated = r2.cookies.get("qe_refresh_token")

    # Cross-user isolation: user_b cannot revoke user_a's session
    reg_b = sessions_client.post(
        "/api/v1/auth/register",
        json={
            "display_name": "Vikram Sen",
            "email": "vikram@quantedge.test",
            "password": "OtherPassword#2026",
        },
    )
    assert reg_b.status_code == 200
    hdr_b = {
        "Authorization": f"Bearer {reg_b.json()['access_token']}",
        "X-Workspace-Id": reg_b.json()["workspace_id"],
    }
    cross = sessions_client.post(f"/api/v1/auth/sessions/{sessions[0]['id']}/revoke", headers=hdr_b)
    assert cross.status_code == 404

    # Change password validation checks
    bad_cur = sessions_client.post(
        "/api/v1/auth/change-password",
        headers=hdr_a,
        json={"current_password": "WrongPassword", "new_password": "NewPassword#2027"},
    )
    assert bad_cur.status_code == 401

    same_pw = sessions_client.post(
        "/api/v1/auth/change-password",
        headers=hdr_a,
        json={"current_password": "OldPassword#2026", "new_password": "OldPassword#2026"},
    )
    assert same_pw.status_code == 400

    # Valid password change revokes prior sessions & updates credentials
    ok_pw = sessions_client.post(
        "/api/v1/auth/change-password",
        headers=hdr_a,
        json={
            "current_password": "OldPassword#2026",
            "new_password": "NewPassword#2027",
            "revoke_other_sessions": True,
        },
    )
    assert ok_pw.status_code == 200, ok_pw.text
    assert ok_pw.json()["password_changed"] is True
    assert ok_pw.json()["revoked_other_sessions"] >= 1

    # Old password fails; new password succeeds; rotated prior session is revoked
    old_login = sessions_client.post(
        "/api/v1/auth/login",
        json={"email": "ananya@quantedge.test", "password": "OldPassword#2026"},
    )
    assert old_login.status_code == 401

    new_login = sessions_client.post(
        "/api/v1/auth/login",
        json={"email": "ananya@quantedge.test", "password": "NewPassword#2027"},
    )
    assert new_login.status_code == 200

    revoked_prior = sessions_client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": token_a2_rotated},
    )
    assert revoked_prior.status_code == 401


def test_csv_ledger_and_executions_statement_export(sessions_client: TestClient):
    # Formula injection guard on free-text fields
    assert _safe_csv_text("=CMD|' /C calc'!A0") == "'=CMD|' /C calc'!A0"
    assert _safe_csv_text("+1+1") == "'+1+1"
    assert _safe_csv_text("Normal note") == "Normal note"

    # Execute a BUY and partial SELL on the default workspace account
    buy = sessions_client.post(
        "/api/v1/paper/orders",
        json={
            "instrument_id": "NSE:RELIANCE",
            "side": "BUY",
            "order_type": "MARKET",
            "quantity": 10,
        },
    )
    assert buy.status_code == 200, buy.text
    assert buy.json()["status"] == "FILLED"

    sell = sessions_client.post(
        "/api/v1/paper/orders",
        json={
            "instrument_id": "NSE:RELIANCE",
            "side": "SELL",
            "order_type": "MARKET",
            "quantity": 5,
        },
    )
    assert sell.status_code == 200, sell.text
    assert sell.json()["status"] == "FILLED"

    # Ledger CSV export
    led = sessions_client.get("/api/v1/paper/ledger/export")
    assert led.status_code == 200
    assert "text/csv" in led.headers.get("content-type", "")
    disp = led.headers.get("content-disposition", "")
    assert "quantedge-ledger-" in disp and ".csv" in disp

    led_rows = list(csv.DictReader(io.StringIO(led.text)))
    types = [r["entry_type"] for r in led_rows]
    assert "INITIAL_DEPOSIT" in types
    assert "BUY_FILL" in types
    assert "SELL_FILL" in types
    buy_row = next(r for r in led_rows if r["entry_type"] == "BUY_FILL")
    assert buy_row["symbol"] == "RELIANCE"
    assert float(buy_row["cash_delta_inr"]) < 0
    assert float(buy_row["brokerage_inr"]) > 0
    assert float(buy_row["cash_balance_after_inr"]) > 0

    # Executions / trades CSV export
    trd = sessions_client.get("/api/v1/paper/executions/export")
    assert trd.status_code == 200
    assert "text/csv" in trd.headers.get("content-type", "")
    assert "quantedge-trades-" in trd.headers.get("content-disposition", "")

    trd_rows = list(csv.DictReader(io.StringIO(trd.text)))
    assert len(trd_rows) == 2
    assert {r["side"] for r in trd_rows} == {"BUY", "SELL"}
    assert all(float(r["fill_price_inr"]) > 0 for r in trd_rows)
