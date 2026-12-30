"""Real-time WebSocket stream endpoint (`/api/v1/ws`) with live NSE market ticker feed."""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.ws_hub import realtime_hub
from app.iam.auth import decode_access_token
from app.iam.rbac import _resolve_api_key_auth, resolve_auth_context
from app.market_data.registry import get_provider

ws_router = APIRouter(prefix="/api/v1", tags=["Realtime"])

TICKER_INSTRUMENTS = [
    "NSE:NIFTY50",
    "NSE:NIFTYBANK",
    "NSE:RELIANCE",
    "NSE:HDFCBANK",
    "NSE:ICICIBANK",
    "NSE:INFY",
    "NSE:TCS",
    "NSE:BHARTIARTL",
]


def _build_ticker_snapshot() -> list[dict]:
    items: list[dict] = []
    nse_map: dict[str, dict] = {}
    try:
        nse = get_provider("nse_market_watch")
        for q in nse.get_quotes(TICKER_INSTRUMENTS):
            nse_map[q.instrument_id] = {
                "instrument_id": q.instrument_id,
                "symbol": q.symbol,
                "last_price": round(float(q.last_price), 2),
                "change_pct": round(float(q.change_pct) * 100.0, 2),
                "source": "NSE CSV",
            }
    except Exception:
        pass

    missing = [iid for iid in TICKER_INSTRUMENTS if iid not in nse_map]
    sim_map: dict[str, dict] = {}
    if missing:
        try:
            sim = get_provider("quantedge_sample")
            for q in sim.get_quotes(missing):
                sim_map[q.instrument_id] = {
                    "instrument_id": q.instrument_id,
                    "symbol": q.symbol,
                    "last_price": round(float(q.last_price), 2),
                    "change_pct": round(float(q.change_pct) * 100.0, 2),
                    "source": "SIM",
                }
        except Exception:
            pass

    for iid in TICKER_INSTRUMENTS:
        entry = nse_map.get(iid) or sim_map.get(iid)
        if entry:
            items.append(entry)
    return items


async def _ticker_loop(websocket: WebSocket, workspace_id: str) -> None:
    while True:
        await asyncio.sleep(20)
        try:
            ticks = await asyncio.to_thread(_build_ticker_snapshot)
            await websocket.send_json(
                {
                    "type": "market.ticker",
                    "workspace_id": workspace_id,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "data": {"quotes": ticks},
                }
            )
        except Exception:
            return


@ws_router.websocket("/ws")
async def websocket_stream(
    websocket: WebSocket,
    workspace_id: str = Query(default="ws-personal"),
    token: str | None = Query(default=None),
    api_key: str | None = Query(default=None),
    subscribe_ticker: bool = Query(default=False),
):
    settings = get_settings()
    if token:
        try:
            claims = decode_access_token(token)
            workspace_id = claims.get("wid") or claims.get("ws") or workspace_id
        except (HTTPException, ValueError):
            await websocket.close(code=4401)
            return
        try:
            with SessionLocal() as db:
                ctx = resolve_auth_context(
                    db,
                    x_user_id=str(claims["sub"]),
                    x_workspace_id=workspace_id,
                )
                workspace_id = ctx.workspace_id
        except HTTPException as exc:
            await websocket.close(code=4403 if exc.status_code == 403 else 4401)
            return
        except Exception:
            await websocket.close(code=4401)
            return
    elif api_key:
        try:
            with SessionLocal() as db:
                ctx = _resolve_api_key_auth(db, api_key)
                workspace_id = ctx.workspace_id
                db.commit()
        except Exception:
            await websocket.close(code=4401)
            return
    elif not settings.allow_demo_header_auth:
        await websocket.close(code=4401)
        return

    await realtime_hub.connect(websocket, workspace_id)
    ticker_task: asyncio.Task | None = None
    try:
        await websocket.send_json(
            {
                "type": "ws.connected",
                "workspace_id": workspace_id,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
        )
        if subscribe_ticker:
            initial_ticks = await asyncio.to_thread(_build_ticker_snapshot)
            await websocket.send_json(
                {
                    "type": "market.ticker",
                    "workspace_id": workspace_id,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "data": {"quotes": initial_ticks},
                }
            )
            ticker_task = asyncio.create_task(_ticker_loop(websocket, workspace_id))
        while True:
            msg = await websocket.receive_text()
            cmd = msg.strip().lower()
            if cmd == "ping":
                await websocket.send_json(
                    {
                        "type": "pong",
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    }
                )
            elif cmd == "ticker":
                ticks = await asyncio.to_thread(_build_ticker_snapshot)
                await websocket.send_json(
                    {
                        "type": "market.ticker",
                        "workspace_id": workspace_id,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                        "data": {"quotes": ticks},
                    }
                )
    except WebSocketDisconnect:
        pass
    finally:
        if ticker_task is not None:
            ticker_task.cancel()
        realtime_hub.disconnect(websocket, workspace_id)
