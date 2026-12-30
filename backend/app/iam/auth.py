"""
QuantEdge Defense-in-Depth Authentication & Session Security Engine.

Zero-dependency Python stdlib cryptography:
  - Password hashing: `hashlib.scrypt` (N=16384, r=8, p=1, dklen=32) with 16-byte random salt
    (falls back to OWASP PBKDF2-HMAC-SHA256 600,000 rounds if scrypt is unavailable).
  - Password policy: rejects weak / common passwords & requires length + character diversity.
  - Access tokens: RFC 7519 HS256 JWT with `jti`, `iss`, `aud` claims verified via constant-time
    `hmac.compare_digest` plus instant in-memory `jti` revocation blocklist.
  - Brute-force lockout: 5 failed logins per (email, ip) within 15 minutes -> HTTP 423 Locked.
  - Refresh tokens: opaque tokens stored ONLY as SHA-256 hashes, rotated on every refresh;
    replay/reuse of a revoked refresh token triggers global session + access-token revocation.
"""

import base64
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import secrets
import threading
import time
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

JWT_ISSUER = "quantedge"
JWT_AUDIENCE = "quantedge-api"

_COMMON_WEAK_PASSWORDS = {
    "password",
    "password1",
    "password123",
    "12345678",
    "123456789",
    "1234567890",
    "qwerty123",
    "admin123",
    "letmein123",
    "welcome123",
    "changeme",
    "quantedge",
}

LOCKOUT_MAX_FAILURES = 5
LOCKOUT_WINDOW_SEC = 900.0  # 15 minutes


class RefreshTokenReuseError(HTTPException):
    """Raised when a previously rotated/revoked refresh token is replayed (theft signal)."""

    def __init__(self, user_id: str) -> None:
        self.user_id = user_id
        super().__init__(
            status_code=401,
            detail="Refresh token reuse detected — all active sessions revoked for security.",
        )


# --------------------------- Instant JWT JTI Blocklist ---------------------------


class _TokenBlocklist:
    """Thread-safe auto-pruning JTI revocation & rotated-token replay store (zero-dependency)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._revoked_jtis: dict[str, int] = {}
        self._active_user_jtis: dict[str, set[tuple[str, int]]] = defaultdict(set)
        self._rotated_hashes: dict[str, int] = {}

    def _prune_rotated_locked(self, now: int) -> None:
        if len(self._rotated_hashes) <= 5000:
            return
        max_age_sec = 7 * 86400
        expired = [h for h, ts in self._rotated_hashes.items() if (now - ts) > max_age_sec]
        for h in expired:
            del self._rotated_hashes[h]
        if len(self._rotated_hashes) > 5000:
            oldest = sorted(self._rotated_hashes.items(), key=lambda kv: kv[1])
            for h, _ in oldest[: len(self._rotated_hashes) - 5000]:
                del self._rotated_hashes[h]

    def mark_rotated(self, token_hash: str) -> None:
        now = int(time.time())
        with self._lock:
            self._rotated_hashes[token_hash] = now
            self._prune_rotated_locked(now)

    def was_rotated(self, token_hash: str) -> bool:
        with self._lock:
            return token_hash in self._rotated_hashes

    def _prune_locked(self, now: int) -> None:
        expired = [jti for jti, exp in self._revoked_jtis.items() if exp <= now]
        for jti in expired:
            del self._revoked_jtis[jti]

    def register(self, user_id: str, jti: str, exp: int) -> None:
        now = int(time.time())
        with self._lock:
            self._prune_locked(now)
            bucket = self._active_user_jtis[user_id]
            stale = {pair for pair in bucket if pair[1] <= now}
            if stale:
                bucket.difference_update(stale)
            bucket.add((jti, exp))

    def revoke_jti(self, jti: str, exp: int) -> None:
        if not jti:
            return
        now = int(time.time())
        with self._lock:
            self._prune_locked(now)
            self._revoked_jtis[jti] = max(exp, now + 60)

    def revoke_all_for_user(self, user_id: str) -> int:
        now = int(time.time())
        with self._lock:
            self._prune_locked(now)
            bucket = self._active_user_jtis.pop(user_id, set())
            count = 0
            for jti, exp in bucket:
                if exp > now:
                    self._revoked_jtis[jti] = exp
                    count += 1
            return count

    def is_revoked(self, jti: str | None) -> bool:
        if not jti:
            return False
        now = int(time.time())
        with self._lock:
            self._prune_locked(now)
            exp = self._revoked_jtis.get(jti)
            return exp is not None and exp > now

    def reset(self) -> None:
        with self._lock:
            self._revoked_jtis.clear()
            self._active_user_jtis.clear()
            self._rotated_hashes.clear()


_token_blocklist = _TokenBlocklist()


def revoke_access_token(jti: str, exp: int) -> None:
    _token_blocklist.revoke_jti(jti, exp)


def revoke_user_access_tokens(user_id: str) -> int:
    return _token_blocklist.revoke_all_for_user(user_id)


def is_access_token_revoked(jti: str | None) -> bool:
    return _token_blocklist.is_revoked(jti)


def reset_token_blocklist() -> None:
    _token_blocklist.reset()


# ---------------------------- Brute-Force Lockout ----------------------------


class _LoginLockoutTracker:
    """Sliding-window failed-login lockout per (normalized email, client IP)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._failures: dict[str, deque[float]] = defaultdict(deque)

    def _key(self, email: str, client_ip: str) -> str:
        return f"{email.strip().lower()}|{client_ip.strip() or 'unknown'}"

    def _prune_locked(self, bucket: deque[float], now: float) -> None:
        while bucket and (now - bucket[0]) > LOCKOUT_WINDOW_SEC:
            bucket.popleft()

    def check_locked_seconds(self, email: str, client_ip: str) -> int | None:
        now = time.monotonic()
        with self._lock:
            bucket = self._failures.get(self._key(email, client_ip))
            if not bucket:
                return None
            self._prune_locked(bucket, now)
            if len(bucket) >= LOCKOUT_MAX_FAILURES:
                remaining = int(max(1.0, LOCKOUT_WINDOW_SEC - (now - bucket[0])))
                return remaining
            return None

    def record_failure(self, email: str, client_ip: str) -> int:
        now = time.monotonic()
        with self._lock:
            bucket = self._failures[self._key(email, client_ip)]
            self._prune_locked(bucket, now)
            bucket.append(now)
            return len(bucket)

    def clear(self, email: str, client_ip: str) -> None:
        with self._lock:
            self._failures.pop(self._key(email, client_ip), None)

    def reset(self) -> None:
        with self._lock:
            self._failures.clear()


_lockout_tracker = _LoginLockoutTracker()


def check_login_lockout(email: str, client_ip: str) -> int | None:
    return _lockout_tracker.check_locked_seconds(email, client_ip)


def record_login_failure(email: str, client_ip: str) -> int:
    return _lockout_tracker.record_failure(email, client_ip)


def clear_login_failures(email: str, client_ip: str) -> None:
    _lockout_tracker.clear(email, client_ip)


def reset_lockout_tracker() -> None:
    _lockout_tracker.reset()


# ---------------------------- Password Policy & Hashing ----------------------------


def validate_password_strength(password: str) -> None:
    """Enforce password complexity & reject common weak passwords."""
    if not password or len(password) < 8:
        raise ValueError("Password must be at least 8 characters long.")
    if password.strip().lower() in _COMMON_WEAK_PASSWORDS:
        raise ValueError("Password is too common. Please choose a stronger passphrase.")
    has_upper = any(c.isupper() for c in password)
    has_lower = any(c.islower() for c in password)
    has_digit = any(c.isdigit() for c in password)
    has_special = any(not c.isalnum() for c in password)
    classes = sum([has_upper, has_lower, has_digit, has_special])

    if len(password) >= 12 and classes >= 2:
        return
    if classes == 4:
        return
    raise ValueError(
        "Password must include uppercase, lowercase, digit, and special character "
        "(or be at least 12 characters with 2+ character types)."
    )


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


# ------------------------------- HS256 JWT Tokens -------------------------------


def create_access_token(user_id: str, email: str, workspace_id: str) -> str:
    """Create a signed RFC 7519 HS256 JWT access token with unique jti, iss & aud."""
    settings = get_settings()
    now = int(datetime.now(timezone.utc).timestamp())
    exp = now + (settings.access_token_expire_minutes * 60)
    jti = uuid.uuid4().hex

    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": user_id,
        "email": email,
        "wid": workspace_id,
        "type": "access",
        "jti": jti,
        "iss": JWT_ISSUER,
        "aud": JWT_AUDIENCE,
        "iat": now,
        "exp": exp,
    }
    _token_blocklist.register(user_id, jti, exp)
    h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    p_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{p_b64}".encode("ascii")
    sig = hmac.new(settings.jwt_secret_key.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{h_b64}.{p_b64}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> dict:
    """Verify HS256 signature, issuer, audience, expiry & JTI revocation status."""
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
    if payload.get("iss") != JWT_ISSUER:
        raise HTTPException(status_code=401, detail="Invalid access token issuer.")
    if payload.get("aud") != JWT_AUDIENCE:
        raise HTTPException(status_code=401, detail="Invalid access token audience.")

    now = int(datetime.now(timezone.utc).timestamp())
    if int(payload.get("exp", 0)) <= now:
        raise HTTPException(status_code=401, detail="Access token has expired.")
    if is_access_token_revoked(payload.get("jti")):
        raise HTTPException(status_code=401, detail="Access token has been revoked.")
    return payload


# ----------------------------- Refresh Sessions -----------------------------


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
    """Validate, rotate refresh token, and trigger global revocation on replay/reuse."""
    if not raw_token:
        raise HTTPException(status_code=401, detail="Missing refresh token.")
    th = _hash_refresh_token(raw_token)
    row = db.scalar(select(RefreshTokenModel).where(RefreshTokenModel.token_hash == th))
    if row is None:
        raise HTTPException(status_code=401, detail="Invalid or revoked refresh token.")
    if row.revoked:
        if _token_blocklist.was_rotated(th):
            # Theft/replay of an already-rotated token -> revoke ALL sessions & access tokens
            revoke_all_user_sessions(db, row.user_id)
            revoke_user_access_tokens(row.user_id)
            raise RefreshTokenReuseError(row.user_id)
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

    # Rotate token & record hash so replay of old token triggers theft revocation
    row.revoked = True
    _token_blocklist.mark_rotated(th)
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
