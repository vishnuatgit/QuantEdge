"""
Defense-in-Depth Security Middleware:
  1. Payload size cap (HTTP 413): 10 MB for CSV/Bhavcopy uploads, 1 MB for JSON API calls.
  2. CSRF Origin/Referer protection on state-changing requests (HTTP 403).
  3. Tiered sliding-window rate limiting (auth / compute+orders / general API) with
     `X-RateLimit-Limit` and `X-RateLimit-Remaining` headers (HTTP 429 + `Retry-After`).
  4. Full OWASP defensive HTTP response headers (CSP, COOP, CORP, HSTS in prod, no-store on
     auth/paper responses, nosniff, X-Frame-Options: DENY, Referrer-Policy, Permissions-Policy).
"""

from collections import defaultdict, deque
import time
from urllib.parse import urlsplit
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

_WINDOW_SEC = 60.0
_hits: dict[str, deque[float]] = defaultdict(deque)


def _extract_origin(value: str) -> str:
    parsed = urlsplit(value.strip())
    if not parsed.scheme or not parsed.netloc:
        return ""
    return f"{parsed.scheme}://{parsed.netloc}".lower()


def reset_rate_limiter() -> None:
    """Clear rate limiter buckets (used in isolated test runs)."""
    _hits.clear()


def reset_all_security_state() -> None:
    """Reset rate limiter, brute-force lockout tracker, and JWT revocation blocklist."""
    _hits.clear()
    reset_lockout_tracker()
    reset_token_blocklist()


class SecurityHeadersAndRateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        settings = get_settings()
        path = request.url.path

        # 1. Payload size guard (DoS protection)
        if request.method in _STATE_CHANGING_METHODS:
            raw_len = request.headers.get("content-length", "").strip()
            if raw_len.isdigit():
                max_bytes = _MAX_UPLOAD_BYTES if path in _UPLOAD_PATHS else _MAX_API_BYTES
                if int(raw_len) > max_bytes:
                    return JSONResponse(
                        status_code=413,
                        content={"detail": f"Request payload too large (limit {max_bytes // (1024 * 1024)} MB)."},
                    )

        # 2. CSRF Origin/Referer protection (allows matching same-host proxy requests)
        if settings.csrf_protect_origins and request.method in _STATE_CHANGING_METHODS:
            raw_host = request.headers.get("x-forwarded-host") or request.headers.get("host") or ""
            host_header = raw_host.split(",")[0].strip().lower()

            def _is_same_host(url_val: str) -> bool:
                return bool(host_header) and urlsplit(url_val).netloc.lower() == host_header

            origin_header = request.headers.get("origin", "").strip()
            if origin_header:
                if not (_is_same_host(origin_header) or settings.is_allowed_origin(origin_header)):
                    return JSONResponse(
                        status_code=403,
                        content={"detail": "Cross-origin state-changing request blocked by CSRF Origin policy."},
                    )
            elif path in _COOKIE_CSRF_PATHS:
                referer_header = request.headers.get("referer", "").strip()
                if referer_header and not (_is_same_host(referer_header) or settings.is_allowed_origin(referer_header)):
                    return JSONResponse(
                        status_code=403,
                        content={"detail": "Cross-origin cookie auth request blocked by CSRF Origin policy."},
                    )

        # 3. Tiered sliding-window rate limiting
        rate_limit_max: int | None = None
        rate_limit_remaining: int | None = None
        if path.startswith("/api/v1/") and path not in _RATE_EXEMPT_PATHS:
            client_ip = request.client.host if request.client else "unknown"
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
            bucket = _hits[bucket_key]
            while bucket and (now - bucket[0]) > _WINDOW_SEC:
                bucket.popleft()
            if len(bucket) >= rate_limit_max:
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Rate limit exceeded. Please retry in 60 seconds."},
                    headers={
                        "Retry-After": "60",
                        "X-RateLimit-Limit": str(rate_limit_max),
                        "X-RateLimit-Remaining": "0",
                    },
                )
            bucket.append(now)
            rate_limit_remaining = max(0, rate_limit_max - len(bucket))

        response = await call_next(request)

        # 4. OWASP Defensive Headers
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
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
        if path.startswith("/api/v1/auth/") or path.startswith("/api/v1/paper/"):
            response.headers.setdefault("Cache-Control", "no-store, max-age=0")
            response.headers.setdefault("Pragma", "no-cache")
        if rate_limit_max is not None and rate_limit_remaining is not None:
            response.headers.setdefault("X-RateLimit-Limit", str(rate_limit_max))
            response.headers.setdefault("X-RateLimit-Remaining", str(rate_limit_remaining))
        return response
