"""
Defense-in-Depth Security Middleware:
  1. Edge WAF Probe Guard (HTTP 400): blocks null-bytes, path traversal, oversized URLs,
     and XSS/SQLi probes in request URL path/query (never touches POST JSON strategy code).
  2. Static IP / CIDR Allowlist (HTTP 403): enforced on `/api/v1/*` when `ALLOWED_API_IPS` is set.
  3. Payload size cap (HTTP 413): 10 MB for CSV/Bhavcopy uploads, 1 MB for JSON API calls.
  4. CSRF Origin/Referer protection on state-changing requests (HTTP 403).
  5. Tiered sliding-window rate limiting (auth / compute+orders / general API) with
     `X-RateLimit-Limit` and `X-RateLimit-Remaining` headers (HTTP 429 + `Retry-After`).
  6. Full OWASP defensive HTTP response headers (CSP, COOP, CORP, HSTS in prod, no-store on
     auth/paper responses, nosniff, X-Frame-Options: DENY, Referrer-Policy, Permissions-Policy).
"""

from collections import defaultdict, deque
import re
import threading
import time
from urllib.parse import unquote, urlsplit
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.core.config import get_settings
from app.iam.auth import reset_lockout_tracker, reset_token_blocklist

_AUTH_RATE_PATHS = {
    "/api/v1/auth/login",
    "/api/v1/auth/register",
    "/api/v1/auth/change-password",
}
_COMPUTE_RATE_PATHS = {
    "/api/v1/backtests/run",
    "/api/v1/backtests/portfolio",
    "/api/v1/optimizer/run",
    "/api/v1/developer/python-backtest",
    "/api/v1/paper/orders",
}
_UPLOAD_PATHS = {
    "/api/v1/market-data/import-csv",
    "/api/v1/market-data/import-bhavcopy",
    "/api/v1/market-data/nse-pulse/upload",
}
_RATE_EXEMPT_PATHS = {"/api/v1/health", "/metrics", "/api/v1/metrics"}
_SWAGGER_PATHS = {"/docs", "/redoc", "/openapi.json", "/docs/oauth2-redirect"}
_COOKIE_CSRF_PATHS = {"/api/v1/auth/refresh", "/api/v1/auth/logout"}
_STATE_CHANGING_METHODS = {"POST", "PUT", "PATCH", "DELETE"}

_MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
_MAX_API_BYTES = 1 * 1024 * 1024      # 1 MB
_MAX_URL_LENGTH = 4096

_WAF_PROBE_RE = re.compile(
    r"(\.\./|\.\.\\|<script|javascript:|union\s+select|drop\s+table|\x00)",
    re.IGNORECASE,
)

_WINDOW_SEC = 60.0
_hits: dict[str, deque[float]] = defaultdict(deque)

_TELEMETRY_LOCK = threading.Lock()
_security_telemetry: dict[str, int] = {
    "blocked_waf_probes": 0,
    "blocked_ip_allowlist": 0,
    "blocked_csrf": 0,
    "blocked_rate_limit": 0,
    "blocked_payload_too_large": 0,
}


def _bump_telemetry(key: str) -> None:
    with _TELEMETRY_LOCK:
        _security_telemetry[key] = _security_telemetry.get(key, 0) + 1


def get_security_telemetry() -> dict[str, int]:
    """Return a thread-safe snapshot of blocked security events since process start."""
    with _TELEMETRY_LOCK:
        return dict(_security_telemetry)


def _extract_origin(value: str) -> str:
    parsed = urlsplit(value.strip())
    if not parsed.scheme or not parsed.netloc:
        return ""
    return f"{parsed.scheme}://{parsed.netloc}".lower()


def _resolve_client_ip(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for", "").strip()
    if xff:
        return xff.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def reset_rate_limiter() -> None:
    """Clear rate limiter buckets (used in isolated test runs)."""
    _hits.clear()


def reset_all_security_state() -> None:
    """Reset rate limiter, security telemetry, brute-force lockout tracker, and JWT revocation blocklist."""
    _hits.clear()
    with _TELEMETRY_LOCK:
        for k in list(_security_telemetry.keys()):
            _security_telemetry[k] = 0
    reset_lockout_tracker()
    reset_token_blocklist()


def _decode_url_target(raw_target: str, passes: int = 2) -> str:
    decoded = raw_target
    for _ in range(passes):
        nxt = unquote(decoded)
        if nxt == decoded:
            break
        decoded = nxt
    return decoded


def _attach_baseline_headers(response, path: str) -> None:
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    if path.startswith("/api/v1/auth/") or path.startswith("/api/v1/paper/"):
        response.headers.setdefault("Cache-Control", "no-store, max-age=0")
        response.headers.setdefault("Pragma", "no-cache")


def _prune_rate_buckets(now: float) -> None:
    if len(_hits) <= 5000:
        return
    empty_keys = []
    for k, q in _hits.items():
        while q and (now - q[0]) > _WINDOW_SEC:
            q.popleft()
        if not q:
            empty_keys.append(k)
    for k in empty_keys:
        del _hits[k]


class SecurityHeadersAndRateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        settings = get_settings()
        path = request.url.path

        # 1. Edge WAF Probe Guard (URL path & query only — never touches POST JSON bodies)
        raw_target = f"{request.url.path}?{request.url.query}" if request.url.query else request.url.path
        decoded_target = _decode_url_target(raw_target, passes=2)
        if (
            len(raw_target) > _MAX_URL_LENGTH
            or "%00" in raw_target.lower()
            or _WAF_PROBE_RE.search(decoded_target)
        ):
            _bump_telemetry("blocked_waf_probes")
            resp = JSONResponse(
                status_code=400,
                content={"detail": "Request blocked by Edge WAF security filter."},
            )
            _attach_baseline_headers(resp, path)
            return resp

        # 2. Static IP / CIDR Allowlist (optional SEBI static IP enforcement)
        client_ip = _resolve_client_ip(request)
        if (
            settings.allowed_api_ips.strip()
            and path.startswith("/api/v1/")
            and path not in _RATE_EXEMPT_PATHS
            and not settings.is_ip_allowed(client_ip)
        ):
            _bump_telemetry("blocked_ip_allowlist")
            resp = JSONResponse(
                status_code=403,
                content={"detail": "Client IP is not permitted by API static IP allowlist policy."},
            )
            _attach_baseline_headers(resp, path)
            return resp

        # 3. Payload size guard (DoS protection)
        if request.method in _STATE_CHANGING_METHODS:
            raw_len = request.headers.get("content-length", "").strip()
            if raw_len.isdigit():
                max_bytes = _MAX_UPLOAD_BYTES if path in _UPLOAD_PATHS else _MAX_API_BYTES
                if int(raw_len) > max_bytes:
                    _bump_telemetry("blocked_payload_too_large")
                    resp = JSONResponse(
                        status_code=413,
                        content={"detail": f"Request payload too large (limit {max_bytes // (1024 * 1024)} MB)."},
                    )
                    _attach_baseline_headers(resp, path)
                    return resp

        # 4. CSRF Origin/Referer protection (allows matching same-host proxy requests)
        if settings.csrf_protect_origins and request.method in _STATE_CHANGING_METHODS:
            raw_host = request.headers.get("x-forwarded-host") or request.headers.get("host") or ""
            host_header = raw_host.split(",")[0].strip().lower()

            def _is_same_host(url_val: str) -> bool:
                return bool(host_header) and urlsplit(url_val).netloc.lower() == host_header

            origin_header = request.headers.get("origin", "").strip()
            if origin_header:
                if not (_is_same_host(origin_header) or settings.is_allowed_origin(origin_header)):
                    _bump_telemetry("blocked_csrf")
                    resp = JSONResponse(
                        status_code=403,
                        content={"detail": "Cross-origin state-changing request blocked by CSRF Origin policy."},
                    )
                    _attach_baseline_headers(resp, path)
                    return resp
            elif path in _COOKIE_CSRF_PATHS:
                referer_header = request.headers.get("referer", "").strip()
                if referer_header and not (_is_same_host(referer_header) or settings.is_allowed_origin(referer_header)):
                    _bump_telemetry("blocked_csrf")
                    resp = JSONResponse(
                        status_code=403,
                        content={"detail": "Cross-origin cookie auth request blocked by CSRF Origin policy."},
                    )
                    _attach_baseline_headers(resp, path)
                    return resp

        # 5. Tiered sliding-window rate limiting
        rate_limit_max: int | None = None
        rate_limit_remaining: int | None = None
        if path.startswith("/api/v1/") and path not in _RATE_EXEMPT_PATHS:
            if request.method == "POST" and path in _AUTH_RATE_PATHS:
                rate_limit_max = max(1, settings.auth_rate_limit_per_minute)
                bucket_key = f"auth:{client_ip}:{path}"
            elif request.method == "POST" and path in _COMPUTE_RATE_PATHS:
                rate_limit_max = 120
                bucket_key = f"compute:{client_ip}"
            else:
                rate_limit_max = 600
                bucket_key = f"api:{client_ip}"

            now = time.monotonic()
            _prune_rate_buckets(now)
            bucket = _hits[bucket_key]
            while bucket and (now - bucket[0]) > _WINDOW_SEC:
                bucket.popleft()
            if len(bucket) >= rate_limit_max:
                _bump_telemetry("blocked_rate_limit")
                resp = JSONResponse(
                    status_code=429,
                    content={"detail": "Rate limit exceeded. Please retry in 60 seconds."},
                    headers={
                        "Retry-After": "60",
                        "X-RateLimit-Limit": str(rate_limit_max),
                        "X-RateLimit-Remaining": "0",
                    },
                )
                _attach_baseline_headers(resp, path)
                return resp
            bucket.append(now)
            rate_limit_remaining = max(0, rate_limit_max - len(bucket))

        response = await call_next(request)

        # 6. OWASP Defensive Headers
        _attach_baseline_headers(response, path)
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        response.headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        response.headers.setdefault("Cross-Origin-Resource-Policy", "same-site")
        response.headers.setdefault("X-Permitted-Cross-Domain-Policies", "none")
        if path not in _SWAGGER_PATHS:
            response.headers.setdefault(
                "Content-Security-Policy",
                "default-src 'self'; frame-ancestors 'none'; base-uri 'self'",
            )
        if settings.cookie_secure:
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )
        if rate_limit_max is not None and rate_limit_remaining is not None:
            response.headers.setdefault("X-RateLimit-Limit", str(rate_limit_max))
            response.headers.setdefault("X-RateLimit-Remaining", str(rate_limit_remaining))
        return response
