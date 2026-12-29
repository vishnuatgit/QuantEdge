"""Pure Python stdlib RFC 6238 TOTP Two-Factor Authentication & single-use recovery codes ($0 deps)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import struct
import time
from urllib.parse import quote


def generate_totp_secret(length_bytes: int = 20) -> str:
    """Generate a cryptographically random base32 secret without padding."""
    return base64.b32encode(secrets.token_bytes(length_bytes)).decode("ascii").rstrip("=")


def _normalize_secret(secret: str) -> bytes:
    cleaned = secret.strip().replace(" ", "").upper()
    pad = "=" * ((8 - len(cleaned) % 8) % 8)
    return base64.b32decode(cleaned + pad, casefold=True)


def compute_totp(
    secret: str,
    for_time: int | None = None,
    step: int = 30,
    digits: int = 6,
) -> str:
    """Compute an RFC 6238 HMAC-SHA1 TOTP code."""
    key = _normalize_secret(secret)
    ts = int(time.time() if for_time is None else for_time)
    counter = ts // step
    msg = struct.pack(">Q", counter)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code_int = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return str(code_int % (10 ** digits)).zfill(digits)


def verify_totp(
    secret: str,
    code: str,
    valid_window: int = 1,
    for_time: int | None = None,
    step: int = 30,
) -> bool:
    """Verify a TOTP code in constant time allowing ±valid_window time steps."""
    cleaned = (code or "").strip().replace(" ", "").replace("-", "")
    if len(cleaned) != 6 or not cleaned.isdigit():
        return False
    base_ts = int(time.time() if for_time is None else for_time)
    matched = False
    for delta in range(-valid_window, valid_window + 1):
        expected = compute_totp(secret, for_time=base_ts + delta * step, step=step)
        if hmac.compare_digest(expected, cleaned):
            matched = True
    return matched


def build_otpauth_uri(secret: str, email: str, issuer: str = "QuantEdge") -> str:
    label = quote(f"{issuer}:{email}", safe=":")
    return (
        f"otpauth://totp/{label}"
        f"?secret={quote(secret)}&issuer={quote(issuer)}&algorithm=SHA1&digits=6&period=30"
    )


def _hash_recovery_code(raw: str) -> str:
    norm = raw.strip().upper().replace("-", "").replace(" ", "")
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()


def generate_recovery_codes(count: int = 8) -> tuple[list[str], list[str]]:
    """Return (plaintext_codes, sha256_hashes) formatted as XXXX-XXXX."""
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    plain: list[str] = []
    hashes: list[str] = []
    for _ in range(count):
        token = "".join(secrets.choice(alphabet) for _ in range(8))
        formatted = f"{token[:4]}-{token[4:]}"
        plain.append(formatted)
        hashes.append(_hash_recovery_code(formatted))
    return plain, hashes


def consume_recovery_code(code: str, hashes: list[str]) -> tuple[bool, list[str]]:
    """Check if code matches any stored recovery hash; if so return (True, remaining_hashes)."""
    candidate = _hash_recovery_code(code)
    matched_idx = -1
    for i, h in enumerate(hashes):
        if hmac.compare_digest(h, candidate):
            matched_idx = i
    if matched_idx < 0:
        return False, list(hashes)
    return True, [h for i, h in enumerate(hashes) if i != matched_idx]
