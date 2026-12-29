"""Thread-safe in-process WebSocket broadcast hub for live paper-trading updates ($0 deps)."""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
import threading
from typing import Any

from fastapi import WebSocket


class RealtimeHub:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._connections: dict[str, set[WebSocket]] = {}
        self._loop: asyncio.AbstractEventLoop | None = None

    def set_loop(self, loop: asyncio.AbstractEventLoop | None) -> None:
        self._loop = loop

    async def connect(self, ws: WebSocket, workspace_id: str) -> None:
        await ws.accept()
        with self._lock:
            self._connections.setdefault(workspace_id, set()).add(ws)

    def disconnect(self, ws: WebSocket, workspace_id: str) -> None:
        with self._lock:
            bucket = self._connections.get(workspace_id)
            if bucket is not None:
                bucket.discard(ws)
                if not bucket:
                    self._connections.pop(workspace_id, None)

    def active_count(self) -> int:
        with self._lock:
            return sum(len(v) for v in self._connections.values())

    async def broadcast(self, workspace_id: str, event_type: str, data: dict[str, Any]) -> None:
        payload = {
            "type": event_type,
            "workspace_id": workspace_id,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "data": data,
        }
        with self._lock:
            if workspace_id == "global":
                targets = [
                    (ws_id, ws)
                    for ws_id, bucket in self._connections.items()
                    for ws in list(bucket)
                ]
            else:
                targets = [
                    (workspace_id, ws)
                    for ws in list(self._connections.get(workspace_id, set()))
                ]
        dead: list[tuple[str, WebSocket]] = []
        for ws_id, ws in targets:
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append((ws_id, ws))
        for ws_id, ws in dead:
            self.disconnect(ws, ws_id)

    def publish_sync(self, workspace_id: str, event_type: str, data: dict[str, Any]) -> None:
        loop = self._loop
        if loop is None or not loop.is_running() or self.active_count() == 0:
            return
        try:
            asyncio.run_coroutine_threadsafe(
                self.broadcast(workspace_id, event_type, data),
                loop,
            )
        except RuntimeError:
            return


realtime_hub = RealtimeHub()
