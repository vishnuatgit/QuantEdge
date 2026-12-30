"""
QuantEdge Authentication & MFA API Router (`/api/v1/auth`).

Provides:
  - POST /api/v1/auth/register         — Creates user + isolated ₹10L workspace + issues JWT & HttpOnly cookie
  - POST /api/v1/auth/login            — Verifies scrypt password, issues JWT & HttpOnly refresh cookie
  - POST /api/v1/auth/refresh          — Rotates refresh token cookie & issues fresh access JWT
  - POST /api/v1/auth/logout           — Revokes refresh session & clears cookie
  - GET  /api/v1/auth/sessions         — Lists authenticated user's session history (no hashes exposed)
  - POST /api/v1/auth/sessions/revoke-all — Revokes all active refresh sessions for the user
"""

import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.accounting.ledger import get_or_create_default_account
from app.core.config import get_settings
from app.core.crypto import decrypt_secret, encrypt_secret
from app.core.database import get_db
from app.iam.auth import (
    RefreshTokenReuseError,
    check_login_lockout,
    clear_login_failures,
    create_access_token,
    create_refresh_session,
    decode_access_token,
    hash_password,
    record_login_failure,
    revoke_access_token,
    revoke_all_user_sessions,
    revoke_refresh_session,
    revoke_user_access_tokens,
    rotate_refresh_session,
    validate_password_strength,
    verify_password,
)
from app.iam.rbac import ALL_PERMISSIONS, record_audit_log, resolve_auth_context, resolve_request_auth
from app.iam.totp import (
    build_otpauth_uri,
    consume_recovery_code,
    generate_recovery_codes,
    generate_totp_secret,
    verify_totp,
)
from app.models.entities import (
    ApiKeyModel,
    RefreshTokenModel,
    UserMfaModel,
    UserModel,
    WatchlistModel,
    WorkspaceMembershipModel,
    WorkspaceModel,
)

auth_router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])

_REFRESH_COOKIE_NAME = "qe_refresh_token"


class RegisterRequest(BaseModel):
    display_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=160)
    password: str = Field(..., min_length=8, max_length=128)
    persona: str = Field(default="Retail / Algo Trader")
    default_mode: str = Field(default="visual")


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=160)
    password: str = Field(..., min_length=1, max_length=128)
    totp_code: str | None = Field(default=None, max_length=32)


class TwoFactorVerifyRequest(BaseModel):
    code: str = Field(..., min_length=6, max_length=16)


class TwoFactorDisableRequest(BaseModel):
    password: str = Field(..., min_length=1, max_length=128)
    code: str = Field(..., min_length=6, max_length=32)


class RefreshBodyRequest(BaseModel):
    refresh_token: str | None = None


def _set_refresh_cookie(response: Response, raw_token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key=_REFRESH_COOKIE_NAME,
        value=raw_token,
        httponly=True,
        samesite=settings.cookie_samesite,
        secure=settings.cookie_secure,
        path="/api/v1/auth",
        max_age=settings.refresh_token_expire_days * 86400,
    )


def _clear_refresh_cookie(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(
        key=_REFRESH_COOKIE_NAME,
        path="/api/v1/auth",
        samesite=settings.cookie_samesite,
        secure=settings.cookie_secure,
    )


def _default_workspace_for_user(db: Session, user: UserModel) -> str:
    memberships = list(
        db.scalars(
            select(WorkspaceMembershipModel)
            .where(
                WorkspaceMembershipModel.user_id == user.id,
                WorkspaceMembershipModel.status == "active",
            )
            .order_by(WorkspaceMembershipModel.workspace_id.asc())
        )
    )
    for m in memberships:
        if m.workspace_id == "ws-personal":
            return "ws-personal"
    return memberships[0].workspace_id if memberships else "ws-personal"


def _build_auth_response(db: Session, user: UserModel, workspace_id: str) -> dict:
    settings = get_settings()
    ctx = resolve_auth_context(db, x_user_id=user.id, x_workspace_id=workspace_id)
    access_token = create_access_token(user.id, user.email, workspace_id)

    memberships = list(
        db.scalars(
            select(WorkspaceMembershipModel).where(
                WorkspaceMembershipModel.user_id == user.id,
                WorkspaceMembershipModel.status == "active",
            )
        )
    )
    ws_ids = [m.workspace_id for m in memberships]
    ws_rows = (
        list(db.scalars(select(WorkspaceModel).where(WorkspaceModel.id.in_(ws_ids))))
        if ws_ids
        else []
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "expires_in": settings.access_token_expire_minutes * 60,
        "auth_mode": "jwt",
        "workspace_id": workspace_id,
        "role_id": ctx.role_id,
        "permissions": sorted(ctx.permissions),
        "user": {
            "id": user.id,
            "email": user.email,
            "display_name": user.display_name,
            "persona": user.persona,
            "default_mode": user.default_mode,
            "is_super_admin": user.is_super_admin,
            "is_suspended": user.is_suspended,
        },
        "workspaces": [
            {"id": w.id, "name": w.name, "kind": w.kind, "default_account_id": w.default_account_id}
            for w in ws_rows
        ],
    }


@auth_router.post("/register")
def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    email_norm = payload.email.strip().lower()
    if "@" not in email_norm:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    try:
        validate_password_strength(payload.password)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    existing = db.scalar(select(UserModel).where(UserModel.email == email_norm))
    if existing is not None:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    mode = payload.default_mode if payload.default_mode in {"visual", "hybrid", "developer"} else "visual"
    user_id = f"usr-{uuid.uuid4().hex[:10]}"
    ws_id = f"ws-{uuid.uuid4().hex[:8]}"
    acct_id = f"QE-PAPER-{uuid.uuid4().hex[:6].upper()}"

    user = UserModel(
        id=user_id,
        email=email_norm,
        display_name=payload.display_name.strip(),
        persona=payload.persona.strip(),
        default_mode=mode,
        is_super_admin=False,
        is_suspended=False,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.flush()

    get_or_create_default_account(db, account_id=acct_id, name=f"{user.display_name}'s Paper Account")
    db.add(
        WorkspaceModel(
            id=ws_id,
            name=f"{user.display_name.split()[0]}'s Workspace",
            kind="Personal",
            description="Auto-provisioned isolated ₹10,00,000 simulated paper workspace.",
            default_account_id=acct_id,
        )
    )
    db.flush()
    db.add(
        WorkspaceMembershipModel(
            workspace_id=ws_id,
            user_id=user.id,
            role_id="workspace_owner",
            status="active",
        )
    )
    db.add(
        WatchlistModel(
            id=f"wl-{ws_id}-core",
            workspace_id=ws_id,
            name="NIFTY Starter Watchlist",
            description="Default NSE watchlist for your new workspace",
            symbols=["NSE:RELIANCE", "NSE:HDFCBANK", "NSE:ICICIBANK", "NSE:INFY", "NSE:TCS"],
        )
    )

    raw_refresh, _ = create_refresh_session(
        db, user.id, user_agent=request.headers.get("user-agent", "")
    )
    record_audit_log(
        db,
        workspace_id=ws_id,
        actor_user_id=user.id,
        actor_role="workspace_owner",
        action="auth:register",
        resource_type="user",
        resource_id=user.id,
        details={"email": user.email, "account_id": acct_id},
    )
    db.commit()

    _set_refresh_cookie(response, raw_refresh)
    return _build_auth_response(db, user, ws_id)


@auth_router.post("/login")
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    email_norm = payload.email.strip().lower()
    client_ip = request.client.host if request.client else "unknown"
    locked_for = check_login_lockout(email_norm, client_ip)
    if locked_for is not None:
        record_audit_log(
            db,
            workspace_id="global",
            actor_user_id="anonymous",
            actor_role="unknown",
            action="auth:login_locked",
            resource_type="auth",
            outcome="DENIED",
            details={"email": email_norm, "retry_after_seconds": locked_for},
        )
        db.commit()
        raise HTTPException(
            status_code=423,
            detail=f"Account temporarily locked after repeated failed attempts. Retry in {locked_for}s.",
            headers={"Retry-After": str(locked_for)},
        )

    user = db.scalar(select(UserModel).where(UserModel.email == email_norm))
    if user is None or not verify_password(payload.password, user.password_hash):
        failures = record_login_failure(email_norm, client_ip)
        record_audit_log(
            db,
            workspace_id="global",
            actor_user_id=user.id if user else "anonymous",
            actor_role="unknown",
            action="auth:login_failed",
            resource_type="auth",
            outcome="DENIED",
            details={"email": email_norm, "failure_count": failures},
        )
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    if user.is_suspended:
        raise HTTPException(status_code=403, detail="This user account is suspended.")

    # Optional RFC 6238 TOTP 2FA verification (with single-use recovery codes)
    mfa = db.get(UserMfaModel, user.id)
    if mfa is not None and mfa.enabled:
        provided = (payload.totp_code or "").strip()
        if not provided:
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "MFA_REQUIRED",
                    "message": "Enter your 6-digit authenticator code or a recovery code.",
                },
            )
        totp_ok = verify_totp(decrypt_secret(mfa.totp_secret), provided)
        recovery_ok = False
        if not totp_ok:
            recovery_ok, remaining = consume_recovery_code(provided, list(mfa.recovery_code_hashes or []))
            if recovery_ok:
                mfa.recovery_code_hashes = remaining
        if not totp_ok and not recovery_ok:
            record_login_failure(email_norm, client_ip)
            record_audit_log(
                db,
                workspace_id="global",
                actor_user_id=user.id,
                actor_role="authenticated",
                action="auth:login_mfa_failed",
                resource_type="auth",
                outcome="DENIED",
                details={"email": email_norm},
            )
            db.commit()
            raise HTTPException(status_code=401, detail="Invalid 2FA authenticator or recovery code.")

    clear_login_failures(email_norm, client_ip)

    ws_id = _default_workspace_for_user(db, user)
    raw_refresh, _ = create_refresh_session(
        db, user.id, user_agent=request.headers.get("user-agent", "")
    )
    record_audit_log(
        db,
        workspace_id=ws_id,
        actor_user_id=user.id,
        actor_role="authenticated",
        action="auth:login",
        resource_type="auth",
        resource_id=user.id,
        details={"email": user.email},
    )
    db.commit()

    _set_refresh_cookie(response, raw_refresh)
    return _build_auth_response(db, user, ws_id)


@auth_router.post("/refresh")
def refresh(
    request: Request,
    response: Response,
    payload: RefreshBodyRequest | None = None,
    qe_refresh_token: str | None = Cookie(default=None),
    db: Session = Depends(get_db),
):
    token = (payload.refresh_token if payload and payload.refresh_token else None) or qe_refresh_token
    if not token:
        raise HTTPException(status_code=401, detail="No active refresh session cookie found.")
    try:
        user, new_raw, _ = rotate_refresh_session(
            db, token, user_agent=request.headers.get("user-agent", "")
        )
    except RefreshTokenReuseError as exc:
        record_audit_log(
            db,
            workspace_id="global",
            actor_user_id=exc.user_id,
            actor_role="compromised_session",
            action="security:refresh_token_reuse_detected",
            resource_type="refresh_token",
            resource_id=exc.user_id,
            outcome="DENIED",
            details={"mitigation": "revoked_all_sessions_and_access_tokens"},
        )
        db.commit()
        raise
    ws_id = _default_workspace_for_user(db, user)
    _set_refresh_cookie(response, new_raw)
    return _build_auth_response(db, user, ws_id)


@auth_router.post("/logout")
def logout(
    response: Response,
    authorization: str | None = Header(default=None, alias="Authorization"),
    qe_refresh_token: str | None = Cookie(default=None),
    db: Session = Depends(get_db),
):
    access_revoked = False
    if authorization and authorization.lower().startswith("bearer "):
        try:
            claims = decode_access_token(authorization[7:].strip())
            if claims.get("jti"):
                revoke_access_token(str(claims["jti"]), int(claims.get("exp", 0)))
                access_revoked = True
        except HTTPException:
            pass
    revoked = revoke_refresh_session(db, qe_refresh_token or "")
    _clear_refresh_cookie(response)
    return {"logged_out": True, "session_revoked": revoked, "access_token_revoked": access_revoked}


@auth_router.get("/sessions")
def list_sessions(
    authorization: str | None = Header(default=None, alias="Authorization"),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    x_workspace_id: str | None = Header(default=None, alias="X-Workspace-Id"),
    db: Session = Depends(get_db),
):
    ctx, auth_mode = resolve_request_auth(
        db, authorization=authorization, x_user_id=x_user_id, x_workspace_id=x_workspace_id
    )
    rows = list(
        db.scalars(
            select(RefreshTokenModel)
            .where(RefreshTokenModel.user_id == ctx.user.id)
            .order_by(RefreshTokenModel.created_at.desc())
            .limit(20)
        )
    )
    return {
        "auth_mode": auth_mode,
        "sessions": [
            {
                "id": r.id,
                "user_agent": r.user_agent,
                "revoked": r.revoked,
                "expires_at": r.expires_at.isoformat() if r.expires_at else "",
                "created_at": r.created_at.isoformat() if r.created_at else "",
            }
            for r in rows
        ],
    }


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)
    revoke_other_sessions: bool = True


@auth_router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    response: Response,
    authorization: str | None = Header(default=None, alias="Authorization"),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    x_workspace_id: str | None = Header(default=None, alias="X-Workspace-Id"),
    db: Session = Depends(get_db),
):
    ctx, _ = resolve_request_auth(
        db, authorization=authorization, x_user_id=x_user_id, x_workspace_id=x_workspace_id
    )
    if not verify_password(payload.current_password, ctx.user.password_hash):
        record_audit_log(
            db,
            workspace_id=ctx.workspace_id,
            actor_user_id=ctx.user.id,
            actor_role=ctx.role_id,
            action="auth:change_password",
            resource_type="user",
            resource_id=ctx.user.id,
            outcome="DENIED",
            details={"reason": "invalid_current_password"},
        )
        db.commit()
        raise HTTPException(status_code=401, detail="Current password is incorrect.")

    if payload.new_password == payload.current_password:
        raise HTTPException(
            status_code=400,
            detail="New password must differ from your current password.",
        )

    try:
        validate_password_strength(payload.new_password)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    ctx.user.password_hash = hash_password(payload.new_password)
    revoked_count = 0
    if payload.revoke_other_sessions:
        revoked_count = revoke_all_user_sessions(db, ctx.user.id)
        revoke_user_access_tokens(ctx.user.id)

    raw_refresh, _ = create_refresh_session(
        db, ctx.user.id, user_agent=request.headers.get("user-agent", "")
    )
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="auth:change_password",
        resource_type="user",
        resource_id=ctx.user.id,
        details={"revoked_other_sessions": revoked_count},
    )
    db.commit()

    _set_refresh_cookie(response, raw_refresh)
    return {
        **_build_auth_response(db, ctx.user, ctx.workspace_id),
        "password_changed": True,
        "revoked_other_sessions": revoked_count,
    }


@auth_router.post("/sessions/{session_id}/revoke")
def revoke_single_session(
    session_id: str,
    authorization: str | None = Header(default=None, alias="Authorization"),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    x_workspace_id: str | None = Header(default=None, alias="X-Workspace-Id"),
    db: Session = Depends(get_db),
):
    ctx, _ = resolve_request_auth(
        db, authorization=authorization, x_user_id=x_user_id, x_workspace_id=x_workspace_id
    )
    row = db.scalar(
        select(RefreshTokenModel).where(
            RefreshTokenModel.id == session_id,
            RefreshTokenModel.user_id == ctx.user.id,
        )
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Session not found.")
    row.revoked = True
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="auth:revoke_session",
        resource_type="refresh_token",
        resource_id=session_id,
    )
    db.commit()
    return {"revoked": True, "session_id": session_id}


@auth_router.post("/sessions/revoke-all")
def revoke_all(
    response: Response,
    authorization: str | None = Header(default=None, alias="Authorization"),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    x_workspace_id: str | None = Header(default=None, alias="X-Workspace-Id"),
    db: Session = Depends(get_db),
):
    ctx, _ = resolve_request_auth(
        db, authorization=authorization, x_user_id=x_user_id, x_workspace_id=x_workspace_id
    )
    count = revoke_all_user_sessions(db, ctx.user.id)
    revoke_user_access_tokens(ctx.user.id)
    _clear_refresh_cookie(response)
    return {"revoked_sessions": count}


# ---------------------- RFC 6238 TOTP Two-Factor Auth ----------------------


@auth_router.get("/2fa/status")
def get_2fa_status(
    authorization: str | None = Header(default=None, alias="Authorization"),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    x_workspace_id: str | None = Header(default=None, alias="X-Workspace-Id"),
    db: Session = Depends(get_db),
):
    ctx, _ = resolve_request_auth(
        db, authorization=authorization, x_user_id=x_user_id, x_workspace_id=x_workspace_id
    )
    mfa = db.get(UserMfaModel, ctx.user.id)
    return {
        "enabled": bool(mfa and mfa.enabled),
        "recovery_codes_remaining": len(mfa.recovery_code_hashes or []) if (mfa and mfa.enabled) else 0,
        "enabled_at": mfa.enabled_at.isoformat() if (mfa and mfa.enabled and mfa.enabled_at) else None,
    }


@auth_router.post("/2fa/setup")
def setup_2fa(
    authorization: str | None = Header(default=None, alias="Authorization"),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    x_workspace_id: str | None = Header(default=None, alias="X-Workspace-Id"),
    db: Session = Depends(get_db),
):
    ctx, _ = resolve_request_auth(
        db, authorization=authorization, x_user_id=x_user_id, x_workspace_id=x_workspace_id
    )
    mfa = db.get(UserMfaModel, ctx.user.id)
    if mfa is not None and mfa.enabled:
        secret = decrypt_secret(mfa.totp_secret)
    else:
        secret = generate_totp_secret()
        encrypted = encrypt_secret(secret)
        if mfa is None:
            mfa = UserMfaModel(
                user_id=ctx.user.id,
                totp_secret=encrypted,
                enabled=False,
                recovery_code_hashes=[],
            )
            db.add(mfa)
        else:
            mfa.totp_secret = encrypted
            mfa.enabled = False
            mfa.recovery_code_hashes = []
        db.commit()

    return {
        "secret": secret,
        "otpauth_uri": build_otpauth_uri(secret, ctx.user.email, issuer="QuantEdge"),
        "issuer": "QuantEdge",
        "account_name": ctx.user.email,
        "enabled": bool(mfa.enabled),
    }


@auth_router.post("/2fa/enable")
def enable_2fa(
    payload: TwoFactorVerifyRequest,
    authorization: str | None = Header(default=None, alias="Authorization"),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    x_workspace_id: str | None = Header(default=None, alias="X-Workspace-Id"),
    db: Session = Depends(get_db),
):
    from datetime import datetime, timezone

    ctx, _ = resolve_request_auth(
        db, authorization=authorization, x_user_id=x_user_id, x_workspace_id=x_workspace_id
    )
    mfa = db.get(UserMfaModel, ctx.user.id)
    if mfa is None:
        raise HTTPException(status_code=400, detail="Run 2FA setup first before enabling.")
    if not verify_totp(decrypt_secret(mfa.totp_secret), payload.code):
        raise HTTPException(status_code=400, detail="Invalid 6-digit authenticator code.")

    plain_codes, hashes = generate_recovery_codes(8)
    mfa.enabled = True
    mfa.recovery_code_hashes = hashes
    mfa.enabled_at = datetime.now(timezone.utc)
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="auth:2fa_enabled",
        resource_type="user_mfa",
        resource_id=ctx.user.id,
    )
    db.commit()
    return {
        "enabled": True,
        "recovery_codes": plain_codes,
    }


@auth_router.post("/2fa/disable")
def disable_2fa(
    payload: TwoFactorDisableRequest,
    authorization: str | None = Header(default=None, alias="Authorization"),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    x_workspace_id: str | None = Header(default=None, alias="X-Workspace-Id"),
    db: Session = Depends(get_db),
):
    ctx, _ = resolve_request_auth(
        db, authorization=authorization, x_user_id=x_user_id, x_workspace_id=x_workspace_id
    )
    if not verify_password(payload.password, ctx.user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid password.")
    mfa = db.get(UserMfaModel, ctx.user.id)
    if mfa is None or not mfa.enabled:
        return {"enabled": False}
    totp_ok = verify_totp(decrypt_secret(mfa.totp_secret), payload.code)
    rec_ok = False
    if not totp_ok:
        rec_ok, _ = consume_recovery_code(payload.code, list(mfa.recovery_code_hashes or []))
    if not totp_ok and not rec_ok:
        raise HTTPException(status_code=400, detail="Invalid authenticator or recovery code.")

    mfa.enabled = False
    mfa.recovery_code_hashes = []
    mfa.enabled_at = None
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="auth:2fa_disabled",
        resource_type="user_mfa",
        resource_id=ctx.user.id,
    )
    db.commit()
    return {"enabled": False}


# ------------------------ Scoped Personal API Keys (SHA-256) ------------------------


class CreateApiKeyRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    scopes: list[str] = Field(
        default_factory=lambda: ["dashboard:read", "market_data:read", "portfolio:read", "backtest:run"]
    )
    expires_in_days: int | None = Field(default=90, ge=1, le=365)


def _serialize_api_key(row: ApiKeyModel) -> dict:
    return {
        "id": row.id,
        "workspace_id": row.workspace_id,
        "user_id": row.user_id,
        "name": row.name,
        "key_prefix": row.key_prefix,
        "scopes": list(row.scopes or []),
        "last_used_at": row.last_used_at.isoformat() if row.last_used_at else None,
        "expires_at": row.expires_at.isoformat() if row.expires_at else None,
        "revoked": row.revoked,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


@auth_router.get("/api-keys")
def list_api_keys(
    authorization: str | None = Header(default=None, alias="Authorization"),
    x_api_key: str | None = Header(default=None, alias="X-API-Key"),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    x_workspace_id: str | None = Header(default=None, alias="X-Workspace-Id"),
    db: Session = Depends(get_db),
):
    ctx, _ = resolve_request_auth(
        db,
        authorization=authorization,
        x_api_key=x_api_key,
        x_user_id=x_user_id,
        x_workspace_id=x_workspace_id,
    )
    rows = list(
        db.scalars(
            select(ApiKeyModel)
            .where(ApiKeyModel.workspace_id == ctx.workspace_id)
            .order_by(ApiKeyModel.created_at.desc())
        )
    )
    if "workspace:manage" not in ctx.permissions:
        rows = [r for r in rows if r.user_id == ctx.user.id]
    return {"api_keys": [_serialize_api_key(r) for r in rows]}


@auth_router.post("/api-keys")
def create_api_key(
    payload: CreateApiKeyRequest,
    authorization: str | None = Header(default=None, alias="Authorization"),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    x_workspace_id: str | None = Header(default=None, alias="X-Workspace-Id"),
    db: Session = Depends(get_db),
):
    ctx, _ = resolve_request_auth(
        db, authorization=authorization, x_user_id=x_user_id, x_workspace_id=x_workspace_id
    )
    if not payload.scopes:
        raise HTTPException(status_code=400, detail="Select at least one permission scope for the API key.")
    unknown = [s for s in payload.scopes if s not in ALL_PERMISSIONS]
    if unknown:
        raise HTTPException(status_code=400, detail=f"Unknown permission scope(s): {', '.join(unknown)}")
    denied = [s for s in payload.scopes if s not in ctx.permissions]
    if denied:
        raise HTTPException(
            status_code=403,
            detail=f"Cannot mint API key with scope(s) beyond your workspace role: {', '.join(denied)}",
        )

    raw_key = f"qe_live_{secrets.token_urlsafe(24)}"
    key_hash = hashlib.sha256(raw_key.encode("utf-8")).hexdigest()
    key_prefix = raw_key[:16]
    expires_at = (
        datetime.now(timezone.utc) + timedelta(days=payload.expires_in_days)
        if payload.expires_in_days
        else None
    )
    row = ApiKeyModel(
        id=f"key-{uuid.uuid4().hex[:12]}",
        workspace_id=ctx.workspace_id,
        user_id=ctx.user.id,
        name=payload.name.strip(),
        key_prefix=key_prefix,
        key_hash=key_hash,
        scopes=sorted(set(payload.scopes)),
        expires_at=expires_at,
        revoked=False,
    )
    db.add(row)
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="api_key:create",
        resource_type="api_key",
        resource_id=row.id,
        details={"name": row.name, "key_prefix": row.key_prefix, "scopes": row.scopes},
    )
    db.commit()
    db.refresh(row)
    return {
        "api_key": _serialize_api_key(row),
        "secret": raw_key,
        "warning": "Save this key now — it will not be shown again.",
    }


@auth_router.delete("/api-keys/{key_id}")
def revoke_api_key(
    key_id: str,
    authorization: str | None = Header(default=None, alias="Authorization"),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    x_workspace_id: str | None = Header(default=None, alias="X-Workspace-Id"),
    db: Session = Depends(get_db),
):
    ctx, _ = resolve_request_auth(
        db, authorization=authorization, x_user_id=x_user_id, x_workspace_id=x_workspace_id
    )
    row = db.get(ApiKeyModel, key_id)
    if row is None or row.workspace_id != ctx.workspace_id:
        raise HTTPException(status_code=404, detail=f"API key '{key_id}' not found.")
    if row.user_id != ctx.user.id and "workspace:manage" not in ctx.permissions:
        raise HTTPException(status_code=403, detail="Only the key owner or a workspace admin can revoke this key.")
    row.revoked = True
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="api_key:revoke",
        resource_type="api_key",
        resource_id=row.id,
        details={"name": row.name, "key_prefix": row.key_prefix},
    )
    db.commit()
    return {"id": row.id, "revoked": True}
