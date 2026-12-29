"""Real-time WebSocket stream endpoint (`/api/v1/ws`)."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from app.core.config import get_settings
from app.core.ws_hub import realtime_hub
from app.iam.auth import decode_access_token

ws_router = APIRouter(prefix="/api/v1", tags=["Realtime"])


@ws_router.websocket("/ws")
async def websocket_stream(
    websocket: WebSocket,
    workspace_id: str = Query(default="ws-personal"),
    token: str | None = Query(default=None),
):
    settings = get_settings()
    if token:
        try:
            claims = decode_access_token(token)
            workspace_id = claims.get("ws") or workspace_id
        except ValueError:
            await websocket.close(code=4401)
            return
    elif not settings.allow_demo_header_auth:
        await websocket.close(code=4401)
        return

    await realtime_hub.connect(websocket, workspace_id)
    try:
        await websocket.send_json(
            {
                "type": "ws.connected",
                "workspace_id": workspace_id,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
        )
        while True:
            msg = await websocket.receive_text()
            if msg.strip().lower() == "ping":
                await websocket.send_json(
                    {
                        "type": "pong",
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    }
                )
    except WebSocketDisconnect:
        pass
    finally:
        realtime_hub.disconnect(websocket, workspace_id)
