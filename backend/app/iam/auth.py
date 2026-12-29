"""
QuantEdge Day-1 Free, Zero-Dependency Authentication Engine.

Uses strictly Python standard-library cryptography (no paid services, no external C builds):
  - Password hashing: `hashlib.scrypt` (N=16384, r=8, p=1, dklen=32) with 16-byte random salt
    (falls back to OWASP PBKDF2-HMAC-SHA256 600,000 rounds if scrypt is unavailable).
  - Access tokens: RFC 7519 HS256 JWT verified with constant-time `hmac.compare_digest`.
  - Refresh tokens: Cryptographically random opaque tokens stored ONLY as SHA-256 hashes
    in `refresh_tokens`, rotated on every refresh and revocable individually or globally.
"""

import base64
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import secrets
import uuid
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.entities import RefreshTokenModel, UserModel

_SCRYPT_N = 16384
_SCRYPT_R = 8
_SCRYPT_P = 1
_DK_LEN = 32
_HAS_SCRYPT = hasattr(hashlib, "scrypt")


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(encoded: str) -> bytes:
    pad = "=" * ((4 - len(encoded) % 4) % 4)
    return base64.urlsafe_b64decode(encoded + pad)


def hash_password(password: str) -> str:
    """Hash a password with per-user random salt using scrypt (or PBKDF2 fallback)."""
    if not password or len(password) < 8:
        raise ValueError("Password must be at least 8 characters long.")
    salt = secrets.token_bytes(16)
    pw_bytes = password.encode("utf-8")
    if _HAS_SCRYPT:
        digest = hashlib.scrypt(pw_bytes, salt=salt, n=_SCRYPT_N, r=_SCRYPT_R, p=_SCRYPT_P, dklen=_DK_LEN)
        return f"scrypt${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${_b64url_encode(salt)}${_b64url_encode(digest)}"
    rounds = 600_000
    digest = hashlib.pbkdf2_hmac("sha256", pw_bytes, salt, rounds, dklen=_DK_LEN)
    return f"pbkdf2_sha256${rounds}${_b64url_encode(salt)}${_b64url_encode(digest)}"


def verify_password(password: str, stored_hash: str | None) -> bool:
    """Constant-time password verification supporting scrypt and pbkdf2_sha256."""
    if not password or not stored_hash:
        return False
    parts = stored_hash.split("$")
    pw_bytes = password.encode("utf-8")
    try:
        if parts[0] == "scrypt" and len(parts) == 6 and _HAS_SCRYPT:
            n, r, p = int(parts[1]), int(parts[2]), int(parts[3])
            salt = _b64url_decode(parts[4])
            expected = _b64url_decode(parts[5])
            actual = hashlib.scrypt(pw_bytes, salt=salt, n=n, r=r, p=p, dklen=len(expected))
            return hmac.compare_digest(actual, expected)
        if parts[0] == "pbkdf2_sha256" and len(parts) == 4:
            rounds = int(parts[1])
            salt = _b64url_decode(parts[2])
            expected = _b64url_decode(parts[3])
            actual = hashlib.pbkdf2_hmac("sha256", pw_bytes, salt, rounds, dklen=len(expected))
            return hmac.compare_digest(actual, expected)
    except Exception:
        return False
    return False


def create_access_token(user_id: str, email: str, workspace_id: str) -> str:
    """Create a signed RFC 7519 HS256 JWT access token."""
    settings = get_settings()
    now = int(datetime.now(timezone.utc).timestamp())
    exp = now + (settings.access_token_expire_minutes * 60)

    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": user_id,
        "email": email,
        "wid": workspace_id,
        "type": "access",
        "iat": now,
        "exp": exp,
    }
    h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    p_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{p_b64}".encode("ascii")
    sig = hmac.new(settings.jwt_secret_key.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{h_b64}.{p_b64}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> dict:
    """Verify HS256 signature and expiry of a JWT access token."""
    settings = get_settings()
    segments = token.split(".")
    if len(segments) != 3:
        raise HTTPException(status_code=401, detail="Malformed access token.")
    h_b64, p_b64, s_b64 = segments
    signing_input = f"{h_b64}.{p_b64}".encode("ascii")
    expected_sig = hmac.new(settings.jwt_secret_key.encode("utf-8"), signing_input, hashlib.sha256).digest()
    try:
        actual_sig = _b64url_decode(s_b64)
        header = json.loads(_b64url_decode(h_b64).decode("utf-8"))
        payload = json.loads(_b64url_decode(p_b64).decode("utf-8"))
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Invalid access token encoding.") from exc

    if header.get("alg") != "HS256" or not hmac.compare_digest(actual_sig, expected_sig):
        raise HTTPException(status_code=401, detail="Invalid access token signature.")
    if payload.get("type") != "access" or not payload.get("sub"):
        raise HTTPException(status_code=401, detail="Invalid access token claims.")

    now = int(datetime.now(timezone.utc).timestamp())
    if int(payload.get("exp", 0)) <= now:
        raise HTTPException(status_code=401, detail="Access token has expired.")
    return payload


def _hash_refresh_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_refresh_session(db: Session, user_id: str, user_agent: str = "") -> tuple[str, RefreshTokenModel]:
    """Create a persisted refresh session; returns (raw_cookie_token, db_row)."""
    settings = get_settings()
    raw = secrets.token_urlsafe(48)
    expires = datetime.now(timezone.utc) + timedelta(days=settings.refresh_token_expire_days)
    row = RefreshTokenModel(
        id=f"ses-{uuid.uuid4().hex[:12]}",
        user_id=user_id,
        token_hash=_hash_refresh_token(raw),
        user_agent=(user_agent or "")[:250],
        expires_at=expires,
        revoked=False,
    )
    db.add(row)
    db.flush()
    return raw, row


def rotate_refresh_session(
    db: Session, raw_token: str, user_agent: str = ""
) -> tuple[UserModel, str, RefreshTokenModel]:
    """Validate, revoke old refresh token (prevent replay), and issue a rotated session."""
    if not raw_token:
        raise HTTPException(status_code=401, detail="Missing refresh token.")
    th = _hash_refresh_token(raw_token)
    row = db.scalar(select(RefreshTokenModel).where(RefreshTokenModel.token_hash == th))
    if row is None or row.revoked:
        raise HTTPException(status_code=401, detail="Invalid or revoked refresh token.")

    exp = row.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp <= datetime.now(timezone.utc):
        row.revoked = True
        db.commit()
        raise HTTPException(status_code=401, detail="Refresh token has expired.")

    user = db.get(UserModel, row.user_id)
    if user is None or user.is_suspended:
        row.revoked = True
        db.commit()
        raise HTTPException(status_code=403, detail="User account unavailable or suspended.")

    # Rotate token
    row.revoked = True
    new_raw, new_row = create_refresh_session(db, user.id, user_agent=user_agent)
    db.commit()
    return user, new_raw, new_row


def revoke_refresh_session(db: Session, raw_token: str) -> bool:
    if not raw_token:
        return False
    th = _hash_refresh_token(raw_token)
    row = db.scalar(select(RefreshTokenModel).where(RefreshTokenModel.token_hash == th))
    if row is None:
        return False
    row.revoked = True
    db.commit()
    return True


def revoke_all_user_sessions(db: Session, user_id: str) -> int:
    rows = list(
        db.scalars(
            select(RefreshTokenModel).where(
                RefreshTokenModel.user_id == user_id,
                RefreshTokenModel.revoked.is_(False),
            )
        )
    )
    for r in rows:
        r.revoked = True
    db.commit()
    return len(rows)
