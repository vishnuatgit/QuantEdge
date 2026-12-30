"""Authenticated At-Rest Secret Encryption (pure Python stdlib, HMAC-SHA256 + CTR keystream).

Uses domain-separated keys derived from `JWT_SECRET_KEY` (SHA-256) so zero extra
heavyweight C dependencies are required on constrained deployments:
  - Encrypt: random 16-byte nonce -> SHA-256 counter-mode XOR -> HMAC-SHA256(v1 || nonce || ct)
  - Format:  `enc:v1:<urlsafe_b64(nonce + mac + ciphertext)>`
  - Decrypt: verifies MAC with constant-time `hmac.compare_digest` before decrypting.
             Plaintext values without the `enc:v1:` prefix pass through transparently for
             zero-downtime backward compatibility with legacy rows.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets

from app.core.config import get_settings

_ENC_PREFIX = "enc:v1:"
_NONCE_LEN = 16
_MAC_LEN = 32


def _derive_keys() -> tuple[bytes, bytes]:
    master = get_settings().jwt_secret_key.encode("utf-8")
    enc_key = hashlib.sha256(b"quantedge:enc:v1:" + master).digest()
    mac_key = hashlib.sha256(b"quantedge:mac:v1:" + master).digest()
    return enc_key, mac_key


def _keystream(enc_key: bytes, nonce: bytes, length: int) -> bytes:
    out = bytearray()
    counter = 0
    while len(out) < length:
        block = hashlib.sha256(enc_key + nonce + counter.to_bytes(4, "big")).digest()
        out.extend(block)
        counter += 1
    return bytes(out[:length])


def encrypt_secret(plaintext: str) -> str:
    """Encrypt a sensitive string with authenticated encryption (enc:v1:...)."""
    if not plaintext:
        return ""
    if plaintext.startswith(_ENC_PREFIX):
        return plaintext
    enc_key, mac_key = _derive_keys()
    raw = plaintext.encode("utf-8")
    nonce = secrets.token_bytes(_NONCE_LEN)
    stream = _keystream(enc_key, nonce, len(raw))
    ct = bytes(a ^ b for a, b in zip(raw, stream))
    mac = hmac.new(mac_key, b"v1" + nonce + ct, hashlib.sha256).digest()
    blob = base64.urlsafe_b64encode(nonce + mac + ct).decode("ascii")
    return f"{_ENC_PREFIX}{blob}"


def decrypt_secret(stored: str) -> str:
    """Verify HMAC and decrypt an `enc:v1:` secret; pass legacy plaintext through unchanged."""
    if not stored or not stored.startswith(_ENC_PREFIX):
        return stored
    enc_key, mac_key = _derive_keys()
    try:
        blob = base64.urlsafe_b64decode(stored[len(_ENC_PREFIX) :].encode("ascii"))
    except Exception as exc:
        raise ValueError("Encrypted secret encoding is invalid.") from exc
    if len(blob) < _NONCE_LEN + _MAC_LEN:
        raise ValueError("Encrypted secret payload is truncated.")
    nonce = blob[:_NONCE_LEN]
    mac = blob[_NONCE_LEN : _NONCE_LEN + _MAC_LEN]
    ct = blob[_NONCE_LEN + _MAC_LEN :]
    expected_mac = hmac.new(mac_key, b"v1" + nonce + ct, hashlib.sha256).digest()
    if not hmac.compare_digest(mac, expected_mac):
        raise ValueError("Secret integrity check failed (HMAC mismatch).")
    stream = _keystream(enc_key, nonce, len(ct))
    raw = bytes(a ^ b for a, b in zip(ct, stream))
    return raw.decode("utf-8")
