"""Free, zero-dependency structured JSON logging, request tracing & Prometheus /metrics."""

from collections import defaultdict
from datetime import datetime, timezone
import json
import logging
import re
import threading
import time
import uuid

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

_SAFE_REQ_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")
_UUID_RE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
_PREFIXED_ID_RE = re.compile(r"^(ORD|EXE|CYC|PYB|BKT|stg|ws|usr|ses|wl|rn|ntf|jrn)-[A-Za-z0-9_-]+$")
_INT_RE = re.compile(r"^\d+$")


def normalize_metric_path(path: str) -> str:
    """Collapse dynamic ID segments into `{id}` to bound Prometheus label cardinality."""
    if not path or path == "/":
        return "/"
    parts: list[str] = []
    for seg in path.split("/"):
        if not seg:
            continue
        if _INT_RE.match(seg) or _UUID_RE.match(seg) or _PREFIXED_ID_RE.match(seg):
            parts.append("{id}")
        else:
            parts.append(seg)
    return "/" + "/".join(parts)


class JsonLogFormatter(logging.Formatter):
    """Single-line structured JSON log formatter (stdlib only)."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, object] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        for field in ("request_id", "method", "path", "status_code", "duration_ms"):
            val = getattr(record, field, None)
            if val is not None:
                payload[field] = val
        return json.dumps(payload, separators=(",", ":"))


def configure_json_logging(level: int = logging.INFO) -> logging.Logger:
    """Configure dedicated JSON access logger idempotently (no duplicate handlers)."""
    access_logger = logging.getLogger("quantedge.access")
    access_logger.setLevel(level)
    if not any(getattr(h, "_qe_json", False) for h in access_logger.handlers):
        handler = logging.StreamHandler()
        handler.setFormatter(JsonLogFormatter())
        handler._qe_json = True  # type: ignore[attr-defined]
        access_logger.addHandler(handler)
        access_logger.propagate = False
    return access_logger


class MetricsRegistry:
    """Thread-safe in-process Prometheus 0.0.4 text exposition registry."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._started_at = time.monotonic()
        self._requests: dict[tuple[str, str, str], int] = defaultdict(int)
        self._errors_total = 0
        self._duration_ms_sum = 0.0
        self._duration_ms_count = 0

    def record(self, method: str, path: str, status_code: int, duration_ms: float) -> None:
        norm_path = normalize_metric_path(path)
        status_class = f"{int(status_code) // 100}xx"
        with self._lock:
            self._requests[(method.upper(), norm_path, status_class)] += 1
            if status_code >= 500:
                self._errors_total += 1
            self._duration_ms_sum += max(0.0, float(duration_ms))
            self._duration_ms_count += 1

    def render_prometheus(self, worker_status: dict | None = None) -> str:
        uptime = max(0.0, time.monotonic() - self._started_at)
        with self._lock:
            reqs = sorted(self._requests.items())
            errors_total = self._errors_total
            dur_sum = self._duration_ms_sum
            dur_count = self._duration_ms_count

        lines = [
            "# HELP quantedge_uptime_seconds Process uptime in seconds.",
            "# TYPE quantedge_uptime_seconds gauge",
            f"quantedge_uptime_seconds {uptime:.2f}",
            "# HELP quantedge_http_requests_total Total HTTP requests handled.",
            "# TYPE quantedge_http_requests_total counter",
        ]
        for (method, path, status_cls), count in reqs:
            safe_path = path.replace('"', "")
            lines.append(
                f'quantedge_http_requests_total{{method="{method}",path="{safe_path}",status="{status_cls}"}} {count}'
            )

        lines.extend(
            [
                "# HELP quantedge_http_errors_total Total HTTP 5xx responses.",
                "# TYPE quantedge_http_errors_total counter",
                f"quantedge_http_errors_total {errors_total}",
                "# HELP quantedge_http_request_duration_ms_sum Cumulative HTTP request duration in milliseconds.",
                "# TYPE quantedge_http_request_duration_ms_sum counter",
                f"quantedge_http_request_duration_ms_sum {dur_sum:.2f}",
                "# HELP quantedge_http_request_duration_ms_count Total timed HTTP requests.",
                "# TYPE quantedge_http_request_duration_ms_count counter",
                f"quantedge_http_request_duration_ms_count {dur_count}",
            ]
        )

        if worker_status is not None:
            running_val = 1 if worker_status.get("running") else 0
            paused_val = 1 if worker_status.get("paused") else 0
            cycles = int(worker_status.get("cycles_completed", 0))
            lines.extend(
                [
                    "# HELP quantedge_paper_worker_running Whether the paper trading worker loop is active.",
                    "# TYPE quantedge_paper_worker_running gauge",
                    f"quantedge_paper_worker_running {running_val}",
                    "# HELP quantedge_paper_worker_paused Whether the paper trading worker loop is paused.",
                    "# TYPE quantedge_paper_worker_paused gauge",
                    f"quantedge_paper_worker_paused {paused_val}",
                    "# HELP quantedge_paper_worker_cycles_total Total paper trading worker cycles completed.",
                    "# TYPE quantedge_paper_worker_cycles_total counter",
                    f"quantedge_paper_worker_cycles_total {cycles}",
                ]
            )

        return "\n".join(lines) + "\n"


metrics_registry = MetricsRegistry()
_access_logger = configure_json_logging()


class ObservabilityMiddleware(BaseHTTPMiddleware):
    """Attach X-Request-Id / X-Response-Time-Ms headers, record metrics, and emit JSON access logs."""

    async def dispatch(self, request: Request, call_next):
        incoming_id = request.headers.get("x-request-id", "").strip()
        req_id = incoming_id if _SAFE_REQ_ID_RE.match(incoming_id) else uuid.uuid4().hex[:16]
        t0 = time.perf_counter()
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        path = request.url.path
        if path not in {"/metrics", "/api/v1/metrics"}:
            metrics_registry.record(request.method, path, response.status_code, duration_ms)
            _access_logger.info(
                "%s %s -> %s",
                request.method,
                path,
                response.status_code,
                extra={
                    "request_id": req_id,
                    "method": request.method,
                    "path": path,
                    "status_code": response.status_code,
                    "duration_ms": duration_ms,
                },
            )

        response.headers.setdefault("X-Request-Id", req_id)
        response.headers.setdefault("X-Response-Time-Ms", f"{duration_ms:.2f}")
        return response
