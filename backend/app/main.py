"""QuantEdge FastAPI Application Entrypoint."""

from contextlib import asynccontextmanager
import asyncio
import logging
import os
import threading
from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware

from app.accounting.ledger import get_or_create_default_account
from app.api.auth_router import auth_router
from app.api.intelligence_router import intelligence_router
from app.api.router import router as api_v1_router
from app.api.router_v2 import router_v2
from app.api.ws_router import ws_router
from app.core.config import get_settings
from app.core.database import SessionLocal, init_db
from app.core.demo_seeder import seed_full_demo_suite
from app.core.observability import ObservabilityMiddleware, metrics_registry
from app.core.security import SecurityHeadersAndRateLimitMiddleware
from app.core.ws_hub import realtime_hub
from app.execution.worker import paper_worker
from app.iam.rbac import seed_iam
from app.market_data.csv_adapter import seed_bundled_kaggle_candles
from app.market_data.registry import seed_instruments
from app.strategies.engine import seed_default_strategies


def _seed_kaggle_candles_bg() -> None:
    try:
        with SessionLocal() as bg_db:
            count = seed_bundled_kaggle_candles(bg_db)
            if count:
                logging.getLogger(__name__).info("Seeded %d bundled Kaggle NSE candles", count)
            suite = seed_full_demo_suite(bg_db, workspace_id="ws-personal")
            bg_db.commit()
            logging.getLogger(__name__).info(
                "Ensured ws-personal demo suite (orders=%d, journal=%d, backtests=%d)",
                suite["paper_orders_seeded"],
                suite["journal_entries_seeded"],
                suite["backtests_seeded"],
            )
    except Exception:
        logging.getLogger(__name__).exception("Background Kaggle NSE candle / demo suite seeding failed")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    safety_errors = get_settings().validate_production_safety()
    if safety_errors:
        raise RuntimeError("Unsafe production configuration: " + "; ".join(safety_errors))
    init_db()
    with SessionLocal() as db:
        seed_instruments(db)
        get_or_create_default_account(db)
        seed_default_strategies(db)
        seed_iam(db)
    if not os.getenv("PYTEST_CURRENT_TEST"):
        threading.Thread(target=_seed_kaggle_candles_bg, name="seed-kaggle-nse", daemon=True).start()
    realtime_hub.set_loop(asyncio.get_running_loop())
    paper_worker.start()
    try:
        yield
    finally:
        await paper_worker.stop()
        realtime_hub.set_loop(None)


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "QuantEdge — India-first algorithmic trading research, event-driven backtesting, "
            "and ₹10,00,000 simulated paper trading API (NSE/BSE). "
            "No live brokerage order execution."
        ),
        lifespan=lifespan,
    )
    app.add_middleware(ObservabilityMiddleware)
    app.add_middleware(SecurityHeadersAndRateLimitMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_origin_regex=settings.cors_origin_regex or None,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-API-Key", "X-User-Id", "X-Workspace-Id", "X-Request-Id"],
        expose_headers=[
            "X-Request-Id",
            "X-Response-Time-Ms",
            "X-RateLimit-Limit",
            "X-RateLimit-Remaining",
            "Content-Disposition",
        ],
    )

    @app.get("/metrics", include_in_schema=False)
    @app.get("/api/v1/metrics", include_in_schema=False)
    def prometheus_metrics():
        return Response(
            content=metrics_registry.render_prometheus(paper_worker.status()),
            media_type="text/plain; version=0.0.4; charset=utf-8",
        )

    app.include_router(auth_router)
    app.include_router(api_v1_router)
    app.include_router(router_v2)
    app.include_router(intelligence_router)
    app.include_router(ws_router)
    return app


app = create_app()
