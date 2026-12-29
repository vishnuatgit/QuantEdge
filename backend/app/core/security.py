"""
Free, Zero-Dependency Security Middleware:
  1. OWASP defensive HTTP response headers on every API response.
  2. Sliding-window in-memory rate limiting on auth endpoints (`/auth/login`, `/auth/register`)
     requiring no paid WAF or external Redis service in single-node deployments.
"""

from collections import defaultdict, deque
import time
from urllib.parse import urlsplit
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.core.config import get_settings

_RATE_LIMITED_PATHS = {"/api/v1/auth/login", "/api/v1/auth/register"}
_COOKIE_CSRF_PATHS = {"/api/v1/auth/refresh", "/api/v1/auth/logout"}
_STATE_CHANGING_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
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


class SecurityHeadersAndRateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        settings = get_settings()
        if settings.csrf_protect_origins and request.method in _STATE_CHANGING_METHODS:
            allowed_origins = {
                normalized
                for item in settings.cors_origin_list
                if (normalized := _extract_origin(item))
            }
            origin_header = request.headers.get("origin", "").strip()
            if origin_header:
                if _extract_origin(origin_header) not in allowed_origins:
                    return JSONResponse(
                        status_code=403,
                        content={"detail": "Cross-origin state-changing request blocked by CSRF Origin policy."},
                    )
            elif request.url.path in _COOKIE_CSRF_PATHS:
                referer_header = request.headers.get("referer", "").strip()
                if referer_header and _extract_origin(referer_header) not in allowed_origins:
                    return JSONResponse(
                        status_code=403,
                        content={"detail": "Cross-origin cookie auth request blocked by CSRF Origin policy."},
                    )

        if request.method == "POST" and request.url.path in _RATE_LIMITED_PATHS:
            limit = max(1, settings.auth_rate_limit_per_minute)
            client_ip = request.client.host if request.client else "unknown"
            key = f"{client_ip}:{request.url.path}"
            now = time.monotonic()
            bucket = _hits[key]
            while bucket and (now - bucket[0]) > _WINDOW_SEC:
                bucket.popleft()
            if len(bucket) >= limit:
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Too many authentication attempts. Please retry in 60 seconds."},
                    headers={"Retry-After": "60"},
                )
            bucket.append(now)

        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        return response
