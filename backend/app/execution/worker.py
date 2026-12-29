"""Free, zero-dependency Redis-coordinated background paper-trading worker.

Coordinates across multiple replicas with a lightweight raw-RESP Redis OSS lock
(`SET key owner NX PX ttl`) and falls back gracefully to an in-process threading
lock when Redis is offline locally — requiring zero paid queue/broker services.
"""

import asyncio
from collections import deque
from datetime import datetime, timezone
import logging
import socket
import threading
import time
from urllib.parse import urlsplit
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.accounting.ledger import get_workspace_account
from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.ws_hub import realtime_hub
from app.execution.paper_engine import evaluate_deployed_strategies, match_open_orders_and_revalue
from app.market_data.exchange_calendar import get_indian_market_session
from app.models.entities import WorkspaceModel

logger = logging.getLogger(__name__)

_LOCAL_LOCK = threading.Lock()
_LOCK_KEY = "quantedge:paper_worker:lock"


def _resp_cmd(*parts: str) -> bytes:
    out = [f"*{len(parts)}\r\n".encode("utf-8")]
    for p in parts:
        raw = p.encode("utf-8")
        out.append(f"${len(raw)}\r\n".encode("utf-8") + raw + b"\r\n")
    return b"".join(out)


def _try_redis_lock(redis_url: str, key: str, owner: str, ttl_ms: int) -> tuple[bool, str]:
    """Attempt non-blocking Redis OSS lock using stdlib sockets; fall back cleanly if offline."""
    if not redis_url or not redis_url.startswith("redis://"):
        return True, "local"
    parsed = urlsplit(redis_url)
    host = parsed.hostname or "localhost"
    port = parsed.port or 6379
    password = parsed.password
    try:
        with socket.create_connection((host, port), timeout=0.5) as sock:
            sock.settimeout(0.5)
            if password:
                sock.sendall(_resp_cmd("AUTH", password))
                auth_reply = sock.recv(256)
                if not auth_reply.startswith(b"+OK"):
                    return True, "local"
            sock.sendall(_resp_cmd("SET", key, owner, "NX", "PX", str(ttl_ms)))
            reply = sock.recv(256)
            if reply.startswith(b"+OK"):
                return True, "redis"
            if reply.startswith(b"$-1"):
                return False, "redis"
            return True, "local"
    except OSError:
        return True, "local"


def _release_redis_lock(redis_url: str, key: str, owner: str) -> None:
    if not redis_url or not redis_url.startswith("redis://"):
        return
    parsed = urlsplit(redis_url)
    host = parsed.hostname or "localhost"
    port = parsed.port or 6379
    password = parsed.password
    lua = "if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('del',KEYS[1]) else return 0 end"
    try:
        with socket.create_connection((host, port), timeout=0.5) as sock:
            sock.settimeout(0.5)
            if password:
                sock.sendall(_resp_cmd("AUTH", password))
                sock.recv(256)
            sock.sendall(_resp_cmd("EVAL", lua, "1", key, owner))
            sock.recv(256)
    except OSError:
        return


def run_paper_worker_cycle(
    db: Session,
    provider_id: str = "quantedge_sample",
    enforce_market_hours: bool = False,
    lock_backend: str = "local",
) -> dict:
    """Execute one order-matching, mark-to-market, and deployed-strategy cycle across workspaces."""
    t0 = time.perf_counter()
    cycle_id = f"CYC-{uuid.uuid4().hex[:8].upper()}"
    ts_utc = datetime.now(timezone.utc).isoformat()

    if enforce_market_hours and not get_indian_market_session()["is_session_open"]:
        return {
            "cycle_id": cycle_id,
            "timestamp_utc": ts_utc,
            "lock_backend": lock_backend,
            "provider_id": provider_id,
            "workspaces_processed": 0,
            "skipped_kill_switch": 0,
            "positions_revalued": 0,
            "orders_matched": 0,
            "strategy_orders_routed": 0,
            "duration_ms": round((time.perf_counter() - t0) * 1000.0, 2),
            "skipped_reason": "MARKET_CLOSED",
        }

    workspaces = list(db.scalars(select(WorkspaceModel)))
    targets: list[str | None] = [ws.id for ws in workspaces] if workspaces else [None]

    workspaces_processed = 0
    skipped_kill_switch = 0
    positions_revalued = 0
    orders_matched = 0
    strategy_orders_routed = 0

    for ws_id in targets:
        account = get_workspace_account(db, ws_id)
        if account.kill_switch_active:
            skipped_kill_switch += 1
            continue

        match_res = match_open_orders_and_revalue(
            db,
            account_id=account.id,
            provider_id=provider_id,
        )
        positions_revalued += int(match_res.get("positions_revalued", 0))
        orders_matched += len(match_res.get("matched_orders", []))

        stg_res = evaluate_deployed_strategies(
            db,
            provider_id=provider_id,
            account_id=account.id,
            workspace_id=ws_id,
        )
        strategy_orders_routed += len(stg_res.get("executed_orders", []))
        workspaces_processed += 1

    return {
        "cycle_id": cycle_id,
        "timestamp_utc": ts_utc,
        "lock_backend": lock_backend,
        "provider_id": provider_id,
        "workspaces_processed": workspaces_processed,
        "skipped_kill_switch": skipped_kill_switch,
        "positions_revalued": positions_revalued,
        "orders_matched": orders_matched,
        "strategy_orders_routed": strategy_orders_routed,
        "duration_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        "skipped_reason": None,
    }


class PaperTradingBackgroundWorker:
    """In-process asyncio scheduler coordinating autonomous paper-trading cycles."""

    def __init__(self) -> None:
        self.running: bool = False
        self.paused: bool = False
        self.interval_seconds: int = 30
        self.provider_id: str = "quantedge_sample"
        self.cycles_completed: int = 0
        self.last_cycle_at: str | None = None
        self.last_cycle_duration_ms: float | None = None
        self.last_lock_backend: str = "local"
        self.last_error: str | None = None
        self.recent_cycles: deque[dict] = deque(maxlen=20)
        self._task: asyncio.Task | None = None
        self._stop_event: asyncio.Event | None = None

    def _record_cycle(self, summary: dict) -> None:
        self.cycles_completed += 1
        self.last_cycle_at = summary["timestamp_utc"]
        self.last_cycle_duration_ms = summary["duration_ms"]
        self.last_lock_backend = summary["lock_backend"]
        self.last_error = None
        self.recent_cycles.append(summary)
        realtime_hub.publish_sync("global", "worker.cycle", summary)

    def run_now(
        self,
        db: Session | None = None,
        provider_id: str | None = None,
        enforce_market_hours: bool | None = None,
    ) -> dict:
        settings = get_settings()
        eff_provider = provider_id or self.provider_id
        eff_market_hours = (
            settings.paper_worker_enforce_market_hours
            if enforce_market_hours is None
            else enforce_market_hours
        )
        owner = uuid.uuid4().hex
        ttl_ms = max(5_000, settings.paper_worker_interval_seconds * 1_000)

        acquired, backend = _try_redis_lock(settings.redis_url, _LOCK_KEY, owner, ttl_ms)
        if not acquired:
            return {
                "cycle_id": f"SKIP-{uuid.uuid4().hex[:6].upper()}",
                "timestamp_utc": datetime.now(timezone.utc).isoformat(),
                "lock_backend": backend,
                "provider_id": eff_provider,
                "workspaces_processed": 0,
                "skipped_kill_switch": 0,
                "positions_revalued": 0,
                "orders_matched": 0,
                "strategy_orders_routed": 0,
                "duration_ms": 0.0,
                "skipped_reason": "LOCK_HELD_BY_OTHER_WORKER",
            }

        try:
            with _LOCAL_LOCK:
                if db is not None:
                    summary = run_paper_worker_cycle(
                        db,
                        provider_id=eff_provider,
                        enforce_market_hours=eff_market_hours,
                        lock_backend=backend,
                    )
                else:
                    with SessionLocal() as owned_db:
                        summary = run_paper_worker_cycle(
                            owned_db,
                            provider_id=eff_provider,
                            enforce_market_hours=eff_market_hours,
                            lock_backend=backend,
                        )
            self._record_cycle(summary)
            return summary
        except Exception as exc:
            self.last_error = str(exc)
            logger.exception("Paper worker cycle failed: %s", exc)
            raise
        finally:
            if backend == "redis":
                _release_redis_lock(settings.redis_url, _LOCK_KEY, owner)

    async def _loop(self) -> None:
        assert self._stop_event is not None
        while not self._stop_event.is_set():
            try:
                await asyncio.wait_for(self._stop_event.wait(), timeout=float(self.interval_seconds))
                break
            except asyncio.TimeoutError:
                pass
            if self.paused or self._stop_event.is_set():
                continue
            try:
                await asyncio.to_thread(self.run_now)
            except Exception:
                # Error captured in self.last_error; keep worker resilient.
                pass

    def start(self) -> None:
        settings = get_settings()
        self.interval_seconds = max(5, settings.paper_worker_interval_seconds)
        if not settings.paper_worker_enabled or self.running:
            return
        self._stop_event = asyncio.Event()
        self.running = True
        self._task = asyncio.create_task(self._loop(), name="quantedge-paper-worker")

    async def stop(self) -> None:
        if self._stop_event is not None:
            self._stop_event.set()
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None
        self.running = False

    def set_paused(self, paused: bool) -> dict:
        self.paused = bool(paused)
        return self.status()

    def status(self) -> dict:
        return {
            "running": self.running,
            "paused": self.paused,
            "interval_seconds": self.interval_seconds,
            "provider_id": self.provider_id,
            "cycles_completed": self.cycles_completed,
            "last_cycle_at": self.last_cycle_at,
            "last_cycle_duration_ms": self.last_cycle_duration_ms,
            "last_lock_backend": self.last_lock_backend,
            "last_error": self.last_error,
            "recent_cycles": list(reversed(self.recent_cycles)),
        }


paper_worker = PaperTradingBackgroundWorker()
