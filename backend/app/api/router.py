"""QuantEdge REST API v1 — Market Data, Strategies, Backtesting, Paper Trading, Risk & Journal."""

from decimal import Decimal
import uuid
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.accounting.costs import calculate_equity_costs
from app.accounting.ledger import compute_account_snapshot, get_workspace_account
from app.accounting.statements import (
    render_executions_statement_csv,
    render_ledger_statement_csv,
)
from app.backtesting.engine import BacktestParameters, run_backtest, run_portfolio_backtest
from app.backtesting.optimizer import optimize_strategy_walk_forward, run_multi_strategy_ensemble
from app.core.config import get_settings
from app.core.database import get_db, get_schema_revision
from app.core.dsa import (
    RangeExtremaSegmentTree,
    SymbolTrie,
    build_simulated_nse_book,
    slice_bars_by_date_bisect,
)
from app.core.security import get_security_telemetry
from app.core.ws_hub import realtime_hub
from app.execution.algos import execute_algo_slices, plan_execution_algo
from app.execution.paper_engine import (
    _get_reference_price,
    cancel_all_open_orders,
    cancel_paper_order,
    evaluate_deployed_strategies,
    match_open_orders_and_revalue,
    modify_paper_order,
    place_paper_order,
)
from app.execution.worker import paper_worker
from app.iam.rbac import (
    AuthContext,
    assert_permission,
    record_audit_log,
    require_any_permission,
    require_permission,
    verify_audit_log_chain,
)
from app.market_data.base import DataUnavailableError
from app.market_data.bhavcopy_importer import import_bhavcopy_csv
from app.market_data.corporate_actions import list_all_corporate_actions
from app.market_data.csv_adapter import validate_and_import_csv
from app.market_data.exchange_calendar import get_indian_market_session, list_holidays
from app.market_data.nse_pulse import PulseFeedType, load_nse_market_pulse, update_nse_pulse_feed
from app.market_data.registry import fetch_historical_bars, get_provider, list_provider_metadata
from app.models.entities import (
    ApiKeyModel,
    BacktestRunModel,
    InstrumentModel,
    JournalEntryModel,
    LedgerEntryModel,
    NotificationModel,
    PaperExecutionModel,
    PaperOrderModel,
    PaperPositionModel,
    StrategyModel,
    UserMfaModel,
)
from app.risk.manager import (
    RiskCheckFailedError,
    compute_portfolio_risk_analytics,
    validate_pre_trade_risk,
)
from app.strategies.engine import validate_lifecycle_transition

router = APIRouter(prefix="/api/v1")


# ----------------------------- Pydantic Schemas ----------------------------


class StrategyCreateRequest(BaseModel):
    name: str = Field(..., min_length=3, max_length=120)
    strategy_key: str = Field(default="ema_crossover")
    category: str = Field(default="Trend Following")
    description: str = Field(default="")
    exchange: str = Field(default="NSE")
    universe: list[str] = Field(default_factory=lambda: ["NSE:RELIANCE"])
    timeframe: str = Field(default="1d")
    parameters: dict = Field(default_factory=dict)
    entry_rules: list = Field(default_factory=list)
    exit_rules: list = Field(default_factory=list)
    python_code: str | None = None
    stop_loss_pct: float = Field(default=0.03, gt=0.001, lt=0.5)
    take_profit_pct: float = Field(default=0.09, gt=0.002, lt=2.0)
    risk_per_trade_pct: float = Field(default=0.005, gt=0.0005, lt=0.2)
    max_positions: int = Field(default=5, ge=1, le=20)


class LifecycleUpdateRequest(BaseModel):
    target_status: str


class BacktestRequest(BaseModel):
    strategy_id: str | None = None
    strategy_key: str = Field(default="ema_crossover")
    instrument_id: str = Field(default="NSE:RELIANCE")
    provider_id: str = Field(default="quantedge_sample")
    timeframe: str = Field(default="1d")
    start_date: str | None = "2024-06-01"
    end_date: str | None = "2026-12-28"
    initial_capital: float = Field(default=1_000_000.0, ge=10_000.0)
    position_size_pct: float = Field(default=0.25, gt=0.01, le=1.0)
    risk_per_trade_pct: float = Field(default=0.005, gt=0.0005, le=0.2)
    stop_loss_pct: float = Field(default=0.03, gt=0.002, le=0.5)
    take_profit_pct: float = Field(default=0.09, gt=0.005, le=2.0)
    slippage_bps: float = Field(default=5.0, ge=0.0, le=200.0)
    parameters: dict = Field(default_factory=dict)
    benchmark_instrument_id: str | None = "NSE:NIFTY50"
    include_validation: bool = True


class PortfolioBacktestRequest(BaseModel):
    strategy_key: str = Field(default="donchian_breakout")
    instrument_ids: list[str] = Field(
        default_factory=lambda: [
            "NSE:RELIANCE",
            "NSE:HDFCBANK",
            "NSE:ICICIBANK",
            "NSE:INFY",
            "NSE:BHARTIARTL",
            "NSE:LT",
            "NSE:AXISBANK",
            "NSE:BAJFINANCE",
        ]
    )
    provider_id: str = Field(default="quantedge_sample")
    timeframe: str = Field(default="1d")
    start_date: str = Field(default="2026-06-28")
    end_date: str = Field(default="2026-12-28")
    initial_capital: float = Field(default=1_000_000.0, ge=10_000.0)
    max_open_positions: int = Field(default=5, ge=1, le=10)
    max_exposure_pct: float = Field(default=0.70, gt=0.1, le=1.0)
    stop_loss_pct: float = Field(default=0.035, gt=0.005, le=0.5)
    take_profit_pct: float = Field(default=0.10, gt=0.01, le=2.0)
    parameters: dict = Field(default_factory=dict)


class OptimizeRequest(BaseModel):
    strategy_key: str = Field(default="macd_momentum")
    instrument_id: str = Field(default="NSE:RELIANCE")
    provider_id: str = Field(default="quantedge_sample")
    timeframe: str = Field(default="1d")
    start_date: str = Field(default="2024-06-01")
    end_date: str = Field(default="2026-12-28")
    initial_capital: float = Field(default=1_000_000.0, ge=10_000.0)


class EnsembleRequest(BaseModel):
    instrument_ids: list[str] = Field(
        default_factory=lambda: [
            "NSE:RELIANCE",
            "NSE:HDFCBANK",
            "NSE:ICICIBANK",
            "NSE:INFY",
            "NSE:TCS",
            "NSE:SBIN",
            "NSE:ITC",
            "NSE:LT",
            "NSE:AXISBANK",
            "NSE:BHARTIARTL",
            "NSE:TATAMOTORS",
            "NSE:MARUTI",
            "NSE:SUNPHARMA",
            "NSE:WIPRO",
            "NSE:BAJFINANCE",
        ]
    )
    provider_id: str = Field(default="quantedge_sample")
    timeframe: str = Field(default="1d")
    start_date: str = Field(default="2026-06-28")
    end_date: str = Field(default="2026-12-28")
    initial_capital: float = Field(default=1_000_000.0, ge=10_000.0)


class OrderCreateRequest(BaseModel):
    instrument_id: str
    side: str
    order_type: str = "MARKET"
    quantity: int = Field(..., gt=0)
    limit_price: float | None = None
    stop_price: float | None = None
    strategy_id: str | None = None
    idempotency_key: str | None = None
    slippage_bps: float = Field(default=4.0, ge=0.0, le=100.0)
    partial_fill_ratio: float = Field(default=1.0, gt=0.0, le=1.0)
    provider_id: str = "quantedge_sample"
    enforce_market_hours: bool = False


class OrderModifyRequest(BaseModel):
    quantity: int | None = Field(default=None, gt=0)
    limit_price: float | None = Field(default=None, gt=0)
    stop_price: float | None = Field(default=None, gt=0)


class MatchOrdersRequest(BaseModel):
    provider_id: str = Field(default="quantedge_sample")
    shock_bps: float = Field(default=0.0, ge=-1500.0, le=1500.0)
    price_overrides: dict[str, float] | None = None


class RiskConfigRequest(BaseModel):
    risk_per_trade_pct: float | None = Field(default=None, gt=0.0005, le=0.1)
    daily_loss_limit_inr: float | None = Field(default=None, gt=0)
    max_open_positions: int | None = Field(default=None, ge=1, le=50)
    max_portfolio_exposure_pct: float | None = Field(default=None, gt=0.05, le=1.0)
    kill_switch_active: bool | None = None


class JournalCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=160)
    symbol: str
    strategy_id: str
    side: str = "BUY"
    entry_date: str
    exit_date: str | None = None
    entry_price: float = Field(..., gt=0)
    exit_price: float | None = None
    quantity: int = Field(..., gt=0)
    outcome: str = "open"
    pnl: float | None = None
    tags: list[str] = Field(default_factory=list)
    notes: str = ""
    lessons: str = ""
    rating: int = Field(default=4, ge=1, le=5)


# ------------------------------ Health & Meta ------------------------------


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    bind = db.get_bind()
    settings = get_settings()
    return {
        "status": "ok",
        "service": "QuantEdge Backend API",
        "currency": "INR",
        "timezone": "Asia/Kolkata",
        "account_mode": "SIMULATED_PAPER_ONLY",
        "db_dialect": bind.dialect.name if bind is not None else "unknown",
        "schema_revision": get_schema_revision(db),
        "app_env": settings.app_env,
    }


# ------------------------------- Market Data -------------------------------


@router.get("/market-data/providers")
def get_providers(
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
):
    return {
        "providers": [
            {
                "id": m.id,
                "name": m.name,
                "configured": m.configured,
                "requires_subscription": m.requires_subscription,
                "supported_exchanges": m.supported_exchanges,
                "supported_frequencies": m.supported_frequencies,
                "source_type": m.source_type.value,
                "docs_url": m.docs_url,
                "status_message": m.status_message,
            }
            for m in list_provider_metadata()
        ]
    }


@router.get("/market-data/status")
def get_market_status(
    provider_id: str = Query(default="quantedge_sample"),
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
):
    try:
        return get_provider(provider_id).get_market_status()
    except DataUnavailableError as exc:
        raise HTTPException(status_code=503, detail={"error": "DATA_UNAVAILABLE", "provider": exc.provider, "reason": exc.reason, "docs_url": exc.docs_url})


@router.get("/market-data/instruments")
def list_instruments(
    exchange: str | None = None,
    instrument_type: str | None = None,
    q: str | None = None,
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
    db: Session = Depends(get_db),
):
    stmt = select(InstrumentModel).where(InstrumentModel.is_active.is_(True))
    if exchange:
        stmt = stmt.where(InstrumentModel.exchange == exchange.upper())
    if instrument_type:
        stmt = stmt.where(InstrumentModel.instrument_type == instrument_type.upper())
    rows = list(db.scalars(stmt.order_by(InstrumentModel.exchange, InstrumentModel.symbol)))
    if q:
        ql = q.strip().lower()
        trie = SymbolTrie()
        by_id: dict[str, InstrumentModel] = {}
        for r in rows:
            by_id[r.id] = r
            trie.insert(r.id, r.symbol, exchange_token=r.exchange_token, name=r.name)
        prefix_ids = trie.search_prefix(ql)
        matched_set = set(prefix_ids)
        rows = [by_id[iid] for iid in prefix_ids]
        # Substring fallback for infix matches (e.g. exchange prefix or partial token)
        for r in by_id.values():
            if r.id in matched_set:
                continue
            if (
                ql in r.symbol.lower()
                or ql in r.name.lower()
                or ql in r.exchange_token.lower()
                or ql in r.id.lower()
            ):
                rows.append(r)
    return {
        "count": len(rows),
        "instruments": [
            {
                "id": r.id,
                "exchange": r.exchange,
                "symbol": r.symbol,
                "exchange_token": r.exchange_token,
                "isin": r.isin,
                "name": r.name,
                "instrument_type": r.instrument_type,
                "sector": r.sector,
                "currency": r.currency,
                "lot_size": r.lot_size,
                "underlying": r.underlying,
                "expiry": r.expiry,
                "strike": float(r.strike) if r.strike is not None else None,
                "option_type": r.option_type,
            }
            for r in rows
        ],
    }


@router.get("/market-data/quotes")
def get_quotes(
    instrument_ids: str = Query(default="NSE:RELIANCE,NSE:HDFCBANK,NSE:ICICIBANK,NSE:INFY,NSE:TCS"),
    provider_id: str = Query(default="quantedge_sample"),
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
):
    ids = [i.strip() for i in instrument_ids.split(",") if i.strip()]
    try:
        quotes = get_provider(provider_id).get_quotes(ids)
        return {"provider": provider_id, "quotes": [q.to_dict() for q in quotes]}
    except DataUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail={"error": "DATA_UNAVAILABLE", "provider": exc.provider, "reason": exc.reason, "docs_url": exc.docs_url},
        )


@router.get("/market-data/orderbook/{instrument_id}")
def get_simulated_orderbook(
    instrument_id: str,
    order_qty: int = Query(default=100, ge=1, le=100_000),
    side: str = Query(default="BUY"),
    levels: int = Query(default=5, ge=1, le=10),
    provider_id: str = Query(default="quantedge_sample"),
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
    db: Session = Depends(get_db),
):
    side_u = side.strip().upper()
    if side_u not in ("BUY", "SELL"):
        raise HTTPException(status_code=400, detail="side must be BUY or SELL.")
    try:
        quotes = get_provider(provider_id).get_quotes([instrument_id])
    except DataUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail={"error": "DATA_UNAVAILABLE", "provider": exc.provider, "reason": exc.reason, "docs_url": exc.docs_url},
        )
    if not quotes:
        raise HTTPException(status_code=404, detail=f"No quote available for '{instrument_id}'.")

    quote = quotes[0]
    ltp = float(quote.last_price)
    inst = db.get(InstrumentModel, instrument_id)
    tick_size = float(inst.tick_size) if inst and inst.tick_size else 0.05
    lot_size = int(inst.lot_size) if inst and inst.lot_size else 1
    seed = sum(ord(ch) for ch in instrument_id) + int(round(ltp))

    book = build_simulated_nse_book(
        ltp=ltp,
        tick_size=tick_size,
        lot_size=lot_size,
        levels=levels,
        seed=seed,
        symbol=instrument_id,
    )
    depth = book.depth(levels=levels)
    impact = book.match_market_order(side=side_u, quantity=order_qty)
    return {
        "instrument_id": instrument_id,
        "provider": provider_id,
        "depth_source_type": "SIMULATED",
        "ltp": round(ltp, 2),
        "lot_size": lot_size,
        "tick_size": tick_size,
        "orderbook": depth,
        "impact_preview": impact,
        "note": "Level-2 book depth is deterministically simulated around LTP for slippage & market-impact education.",
    }


@router.get("/market-data/range-analytics/{instrument_id}")
def get_range_analytics(
    instrument_id: str,
    start_date: str | None = None,
    end_date: str | None = None,
    timeframe: str = Query(default="1d"),
    provider: str = Query(default="quantedge_sample"),
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
    db: Session = Depends(get_db),
):
    try:
        bars = fetch_historical_bars(db, provider, instrument_id, timeframe)
    except DataUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail={"error": "DATA_UNAVAILABLE", "provider": exc.provider, "reason": exc.reason, "docs_url": exc.docs_url},
        )
    if not bars:
        raise HTTPException(status_code=404, detail=f"No historical bars found for '{instrument_id}'.")

    bars_sorted = sorted(bars, key=lambda b: b.timestamp)
    dates = [b.timestamp.strftime("%Y-%m-%d") for b in bars_sorted]
    lo, hi = slice_bars_by_date_bisect(dates, start_date, end_date)
    if lo >= hi:
        raise HTTPException(
            status_code=404,
            detail=f"No bars for '{instrument_id}' in date window [{start_date}, {end_date}].",
        )

    highs = [float(b.high) for b in bars_sorted]
    lows = [float(b.low) for b in bars_sorted]
    closes = [float(b.close) for b in bars_sorted]
    tree = RangeExtremaSegmentTree(highs, lows, closes)
    stats = tree.query_range(lo, hi - 1)
    return {
        "instrument_id": instrument_id,
        "provider": provider,
        "timeframe": timeframe,
        "total_bars_indexed": len(bars_sorted),
        "start_date": dates[lo],
        "end_date": dates[hi - 1],
        "window_open_close": {
            "start_close": round(closes[lo], 2),
            "end_close": round(closes[hi - 1], 2),
            "return_pct": round(((closes[hi - 1] - closes[lo]) / closes[lo]) * 100.0, 2) if closes[lo] > 0 else 0.0,
        },
        **stats,
    }


@router.get("/market-data/indices")
def get_indices(
    provider_id: str = Query(default="quantedge_sample"),
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
):
    try:
        indices = get_provider(provider_id).get_indices()
        return {"provider": provider_id, "indices": [q.to_dict() for q in indices]}
    except DataUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail={"error": "DATA_UNAVAILABLE", "provider": exc.provider, "reason": exc.reason, "docs_url": exc.docs_url},
        )


@router.get("/market-data/historical")
def get_historical(
    instrument_id: str = Query(default="NSE:RELIANCE"),
    timeframe: str = Query(default="1d"),
    provider_id: str = Query(default="quantedge_sample"),
    start_date: str | None = None,
    end_date: str | None = None,
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
    db: Session = Depends(get_db),
):
    try:
        bars = fetch_historical_bars(db, provider_id, instrument_id, timeframe, start_date, end_date)
    except DataUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail={"error": "DATA_UNAVAILABLE", "provider": exc.provider, "reason": exc.reason, "docs_url": exc.docs_url},
        )
    return {
        "instrument_id": instrument_id,
        "provider": provider_id,
        "timeframe": timeframe,
        "data_source_type": bars[0].data_source_type.value if bars else "UNAVAILABLE",
        "count": len(bars),
        "bars": [b.to_dict() for b in bars],
    }


@router.post("/market-data/import-csv")
async def import_csv_dataset(
    instrument_id: str = Form(...),
    timeframe: str = Form(default="1d"),
    file: UploadFile = File(...),
    ctx: AuthContext = Depends(require_permission("experiment:manage")),
    db: Session = Depends(get_db),
):
    content = (await file.read()).decode("utf-8", errors="replace")
    try:
        summary = validate_and_import_csv(db, instrument_id=instrument_id, timeframe=timeframe, csv_text=content)
        record_audit_log(
            db,
            workspace_id=ctx.workspace_id,
            actor_user_id=ctx.user.id,
            actor_role=ctx.role_id,
            action="market_data:import_csv",
            resource_type="historical_dataset",
            resource_id=instrument_id,
            details={"timeframe": timeframe, "inserted_rows": summary.get("inserted_rows", 0)},
        )
        db.commit()
        return summary
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/market-data/calendar")
def get_market_calendar(
    year: int | None = Query(default=None, ge=2025, le=2027),
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
):
    session = get_indian_market_session()
    target_year = year or int(session["trading_date"][:4])
    return {
        "session": session,
        "year": target_year,
        "holidays": list_holidays(target_year),
    }


@router.get("/market-data/corporate-actions")
def get_corporate_actions(
    symbol: str | None = Query(default=None),
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
):
    items = list_all_corporate_actions(symbol=symbol)
    return {
        "count": len(items),
        "corporate_actions": items,
    }


@router.post("/market-data/import-bhavcopy")
async def import_bhavcopy_dataset(
    file: UploadFile = File(...),
    exchange_hint: str | None = Form(default=None),
    trade_date: str | None = Form(default=None),
    apply_corporate_actions: bool = Form(default=True),
    ctx: AuthContext = Depends(require_permission("experiment:manage")),
    db: Session = Depends(get_db),
):
    content = (await file.read()).decode("utf-8", errors="replace")
    try:
        summary = import_bhavcopy_csv(
            db,
            csv_text=content,
            exchange_hint=exchange_hint,
            trade_date=trade_date or None,
            apply_corporate_actions=apply_corporate_actions,
        )
        record_audit_log(
            db,
            workspace_id=ctx.workspace_id,
            actor_user_id=ctx.user.id,
            actor_role=ctx.role_id,
            action="market_data:import_bhavcopy",
            resource_type="eod_bhavcopy",
            resource_id=summary["data_provider"],
            details={
                "exchange": summary["exchange"],
                "detected_format": summary["detected_format"],
                "inserted_rows": summary["inserted_rows"],
                "skipped_duplicates": summary["skipped_duplicates"],
            },
        )
        db.commit()
        return summary
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


class NsePulseUploadRequest(BaseModel):
    feed_type: PulseFeedType
    csv_content: str = Field(..., min_length=10)


@router.get("/market-data/nse-pulse")
def get_nse_market_pulse(
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
):
    """Return latest CSV_IMPORTED NSE Market Pulse snapshot (52W High/Low, Gainers, Losers)."""
    return load_nse_market_pulse()


@router.post("/market-data/nse-pulse/upload")
def upload_nse_market_pulse(
    payload: NsePulseUploadRequest,
    ctx: AuthContext = Depends(require_permission("experiment:manage")),
    db: Session = Depends(get_db),
):
    """Validate and persist an updated NSE Market Pulse CSV snapshot."""
    try:
        updated = update_nse_pulse_feed(payload.feed_type, payload.csv_content)
        record_audit_log(
            db,
            workspace_id=ctx.workspace_id,
            actor_user_id=ctx.user.id,
            actor_role=ctx.role_id,
            action="market_data:upload_nse_pulse",
            resource_type="nse_pulse",
            resource_id=payload.feed_type,
            details={"uploaded_rows": updated.get("uploaded_rows", 0)},
        )
        db.commit()
        return updated
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# -------------------------------- Strategies -------------------------------


def _serialize_strategy(s: StrategyModel) -> dict:
    return {
        "id": s.id,
        "workspace_id": s.workspace_id,
        "name": s.name,
        "strategy_key": s.strategy_key,
        "category": s.category,
        "description": s.description,
        "exchange": s.exchange,
        "universe": s.universe,
        "timeframe": s.timeframe,
        "parameters": s.parameters,
        "entry_rules": s.entry_rules,
        "exit_rules": s.exit_rules,
        "python_code": s.python_code,
        "stop_loss_pct": float(s.stop_loss_pct),
        "take_profit_pct": float(s.take_profit_pct),
        "position_sizing": s.position_sizing,
        "risk_per_trade_pct": float(s.risk_per_trade_pct),
        "max_positions": s.max_positions,
        "session_start": s.session_start,
        "session_end": s.session_end,
        "lifecycle_status": s.lifecycle_status,
        "last_backtest_metrics": s.last_backtest_metrics,
        "updated_at": s.updated_at.isoformat() if s.updated_at else None,
    }


@router.get("/strategies")
def list_strategies(
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    rows = list(
        db.scalars(
            select(StrategyModel)
            .where(StrategyModel.workspace_id.in_([ctx.workspace_id, "global"]))
            .order_by(StrategyModel.created_at.desc())
        )
    )
    return {"strategies": [_serialize_strategy(s) for s in rows]}


@router.post("/strategies")
def create_strategy(
    payload: StrategyCreateRequest,
    ctx: AuthContext = Depends(require_permission("strategy:create")),
    db: Session = Depends(get_db),
):
    stg = StrategyModel(
        id=f"stg-{uuid.uuid4().hex[:8]}",
        workspace_id=ctx.workspace_id,
        name=payload.name,
        strategy_key=payload.strategy_key,
        category=payload.category,
        description=payload.description,
        exchange=payload.exchange.upper(),
        universe=payload.universe,
        timeframe=payload.timeframe,
        parameters=payload.parameters,
        entry_rules=payload.entry_rules,
        exit_rules=payload.exit_rules,
        python_code=payload.python_code,
        stop_loss_pct=Decimal(str(payload.stop_loss_pct)),
        take_profit_pct=Decimal(str(payload.take_profit_pct)),
        risk_per_trade_pct=Decimal(str(payload.risk_per_trade_pct)),
        max_positions=payload.max_positions,
        lifecycle_status="draft",
    )
    db.add(stg)
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="strategy:create",
        resource_type="strategy",
        resource_id=stg.id,
        details={"name": stg.name, "strategy_key": stg.strategy_key},
    )
    db.commit()
    db.refresh(stg)
    return _serialize_strategy(stg)


@router.patch("/strategies/{strategy_id}/lifecycle")
def update_strategy_lifecycle(
    strategy_id: str,
    payload: LifecycleUpdateRequest,
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    target = payload.target_status
    if target == "approved":
        assert_permission(db, ctx, "strategy:approve")
    elif target in {"paper_trading", "paused"}:
        assert_permission(db, ctx, "paper:deploy")
    else:
        assert_permission(db, ctx, "strategy:edit")

    stg = db.get(StrategyModel, strategy_id)
    if stg is None or stg.workspace_id not in {ctx.workspace_id, "global"}:
        raise HTTPException(status_code=404, detail=f"Strategy '{strategy_id}' not found.")
    try:
        validate_lifecycle_transition(stg.lifecycle_status, target)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    prev = stg.lifecycle_status
    stg.lifecycle_status = target
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="strategy:lifecycle_update",
        resource_type="strategy",
        resource_id=stg.id,
        details={"from": prev, "to": target},
    )
    db.commit()
    db.refresh(stg)
    return _serialize_strategy(stg)


@router.delete("/strategies/{strategy_id}")
def delete_strategy(
    strategy_id: str,
    ctx: AuthContext = Depends(require_permission("strategy:edit")),
    db: Session = Depends(get_db),
):
    stg = db.get(StrategyModel, strategy_id)
    if stg is None or stg.workspace_id != ctx.workspace_id:
        if stg is not None and stg.workspace_id == "global":
            raise HTTPException(status_code=403, detail="Built-in template strategies cannot be deleted.")
        raise HTTPException(status_code=404, detail=f"Strategy '{strategy_id}' not found.")
    deleted_name = stg.name
    db.delete(stg)
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="strategy:delete",
        resource_type="strategy",
        resource_id=strategy_id,
        details={"name": deleted_name},
    )
    db.commit()
    return {"deleted": True, "id": strategy_id, "name": deleted_name}


# ------------------------------- Backtesting -------------------------------


@router.post("/backtests/run")
def execute_backtest(
    payload: BacktestRequest,
    ctx: AuthContext = Depends(require_permission("backtest:run")),
    db: Session = Depends(get_db),
):
    strategy_name = payload.strategy_key
    strategy_key = payload.strategy_key
    params = dict(payload.parameters)
    stop_loss = payload.stop_loss_pct
    take_profit = payload.take_profit_pct

    stg = db.get(StrategyModel, payload.strategy_id) if payload.strategy_id else None
    if stg is not None:
        strategy_name = stg.name
        strategy_key = stg.strategy_key
        params = {**stg.parameters, **params}
        if stg.strategy_key == "visual_custom":
            params["entry_rules"] = stg.entry_rules
            params["exit_rules"] = stg.exit_rules
        stop_loss = float(stg.stop_loss_pct)
        take_profit = float(stg.take_profit_pct)

    try:
        bars = fetch_historical_bars(
            db,
            provider_id=payload.provider_id,
            instrument_id=payload.instrument_id,
            timeframe=payload.timeframe,
            start_date=payload.start_date,
            end_date=payload.end_date,
        )
    except DataUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail={"error": "DATA_UNAVAILABLE", "provider": exc.provider, "reason": exc.reason, "docs_url": exc.docs_url},
        )

    bench_bars = None
    if payload.benchmark_instrument_id:
        try:
            bench_bars = fetch_historical_bars(
                db,
                provider_id=payload.provider_id if payload.provider_id != "csv_imported" else "quantedge_sample",
                instrument_id=payload.benchmark_instrument_id,
                timeframe=payload.timeframe,
                start_date=payload.start_date,
                end_date=payload.end_date,
            )
        except Exception:
            bench_bars = None

    exchange = payload.instrument_id.split(":")[0] if ":" in payload.instrument_id else "NSE"
    cfg = BacktestParameters(
        strategy_key=strategy_key,
        params=params,
        initial_capital=payload.initial_capital,
        position_size_pct=payload.position_size_pct,
        risk_per_trade_pct=payload.risk_per_trade_pct,
        stop_loss_pct=stop_loss,
        take_profit_pct=take_profit,
        slippage_bps=payload.slippage_bps,
        exchange=exchange,
        include_validation=payload.include_validation,
    )

    try:
        result = run_backtest(bars, cfg, benchmark_bars=bench_bars)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    run_id = f"BTR-{uuid.uuid4().hex[:10].upper()}"
    run_row = BacktestRunModel(
        id=run_id,
        workspace_id=ctx.workspace_id,
        strategy_id=stg.id if stg else strategy_key,
        strategy_name=strategy_name,
        instrument_id=payload.instrument_id,
        symbol=bars[0].symbol if bars else payload.instrument_id,
        timeframe=payload.timeframe,
        data_provider=payload.provider_id,
        data_source_type=bars[0].data_source_type.value if bars else "SIMULATED",
        start_date=bars[0].timestamp.date().isoformat() if bars else (payload.start_date or ""),
        end_date=bars[-1].timestamp.date().isoformat() if bars else (payload.end_date or ""),
        initial_capital=Decimal(str(payload.initial_capital)),
        config=payload.model_dump(),
        metrics=result["metrics"],
        validation=result["validation"],
        warnings=result["warnings"],
        trades_count=result["metrics"].get("total_trades", 0),
    )
    db.add(run_row)
    if stg is not None:
        stg.last_backtest_metrics = result["metrics"]
        if stg.lifecycle_status in {"draft", "validated"}:
            stg.lifecycle_status = "backtested"
    db.commit()

    return {
        "run_id": run_id,
        "strategy_id": run_row.strategy_id,
        "strategy_name": strategy_name,
        "instrument_id": payload.instrument_id,
        "data_provider": payload.provider_id,
        "data_source_type": run_row.data_source_type,
        **result,
    }


class BacktestCompareRequest(BaseModel):
    instrument_id: str = Field(default="NSE:RELIANCE")
    provider_id: str = Field(default="quantedge_sample")
    timeframe: str = Field(default="1d")
    start_date: str | None = Field(default="2024-06-01")
    end_date: str | None = Field(default="2026-12-28")
    initial_capital: float = Field(default=1_000_000.0, ge=10_000.0, le=100_000_000.0)
    slippage_bps: float = Field(default=5.0, ge=0.0, le=100.0)
    strategy_keys: list[str] = Field(
        default_factory=lambda: [
            "ema_crossover",
            "rsi_mean_reversion",
            "macd_momentum",
            "donchian_breakout",
            "bollinger_reversal",
        ]
    )


_COMPARE_STRATEGY_LABELS = {
    "ema_crossover": "EMA Crossover (12/26)",
    "rsi_mean_reversion": "RSI Mean Reversion (14)",
    "macd_momentum": "MACD Momentum (12/26/9)",
    "donchian_breakout": "Donchian Breakout (20/10)",
    "bollinger_reversal": "Bollinger Reversal (20, 2σ)",
}


@router.post("/backtests/compare")
def compare_backtests(
    payload: BacktestCompareRequest,
    _ctx: AuthContext = Depends(require_permission("backtest:run")),
    db: Session = Depends(get_db),
):
    """Run 2–5 strategies side-by-side on the exact same OHLCV bars and return a ranked leaderboard."""
    keys = [k for k in dict.fromkeys(payload.strategy_keys) if k in _COMPARE_STRATEGY_LABELS]
    if len(keys) < 2:
        raise HTTPException(
            status_code=400,
            detail="Provide 2 to 5 supported strategies to compare.",
        )
    keys = keys[:5]

    try:
        bars = fetch_historical_bars(
            db,
            provider_id=payload.provider_id,
            instrument_id=payload.instrument_id,
            timeframe=payload.timeframe,
            start_date=payload.start_date,
            end_date=payload.end_date,
        )
    except DataUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail={"error": "DATA_UNAVAILABLE", "provider": exc.provider, "reason": exc.reason, "docs_url": exc.docs_url},
        )

    bench_bars = None
    try:
        bench_bars = fetch_historical_bars(
            db,
            provider_id=payload.provider_id if payload.provider_id != "csv_imported" else "quantedge_sample",
            instrument_id="NSE:NIFTY50",
            timeframe=payload.timeframe,
            start_date=payload.start_date,
            end_date=payload.end_date,
        )
    except Exception:
        bench_bars = None

    exchange = payload.instrument_id.split(":")[0] if ":" in payload.instrument_id else "NSE"
    leaderboard: list[dict] = []
    curves_by_key: dict[str, dict[str, float]] = {}
    benchmark_by_date: dict[str, float] = {}
    all_dates: list[str] = []

    for sk in keys:
        cfg = BacktestParameters(
            strategy_key=sk,
            params={},
            initial_capital=payload.initial_capital,
            slippage_bps=payload.slippage_bps,
            exchange=exchange,
            include_validation=False,
        )
        res = run_backtest(bars, cfg, benchmark_bars=bench_bars)
        m = res["metrics"]
        eq_curve = res.get("equity_curve", [])
        if not all_dates and eq_curve:
            all_dates = [str(pt["date"]) for pt in eq_curve]
        curves_by_key[sk] = {str(pt["date"]): float(pt["equity"]) for pt in eq_curve}
        if not benchmark_by_date:
            benchmark_by_date = {
                str(pt["date"]): float(pt.get("benchmark", payload.initial_capital))
                for pt in eq_curve
            }
        leaderboard.append(
            {
                "strategy_key": sk,
                "strategy_name": _COMPARE_STRATEGY_LABELS[sk],
                "total_return_pct": round(float(m.get("total_return", 0.0)) * 100.0, 2),
                "cagr_pct": round(float(m.get("cagr", 0.0)) * 100.0, 2),
                "sharpe_ratio": round(float(m.get("sharpe_ratio", 0.0)), 2),
                "sortino_ratio": round(float(m.get("sortino_ratio", 0.0)), 2),
                "max_drawdown_pct": round(float(m.get("max_drawdown", 0.0)) * 100.0, 2),
                "win_rate_pct": round(float(m.get("win_rate", 0.0)) * 100.0, 1),
                "profit_factor": round(float(m.get("profit_factor", 0.0)), 2),
                "total_trades": int(m.get("total_trades", 0)),
                "total_costs": round(float(m.get("total_costs", m.get("total_commission", 0.0))), 2),
                "final_equity": round(
                    float(eq_curve[-1]["equity"]) if eq_curve else payload.initial_capital, 2
                ),
            }
        )

    leaderboard.sort(key=lambda r: (r["sharpe_ratio"], r["total_return_pct"]), reverse=True)
    for idx, row in enumerate(leaderboard, start=1):
        row["rank"] = idx

    # Sample aligned equity series cleanly (<= 180 points)
    step = max(1, len(all_dates) // 160) if all_dates else 1
    sampled_dates = all_dates[::step]
    if all_dates and sampled_dates[-1] != all_dates[-1]:
        sampled_dates.append(all_dates[-1])

    equity_series: list[dict] = []
    for d in sampled_dates:
        point: dict = {"date": d}
        for sk in keys:
            val = curves_by_key[sk].get(d)
            if val is not None:
                point[sk] = round(val, 2)
        if d in benchmark_by_date:
            point["benchmark"] = round(benchmark_by_date[d], 2)
        equity_series.append(point)

    winner = leaderboard[0]
    runner_up = leaderboard[1]
    return {
        "instrument_id": payload.instrument_id,
        "provider_id": payload.provider_id,
        "data_source_type": bars[0].data_source_type.value if bars else "SIMULATED",
        "start_date": bars[0].timestamp.date().isoformat() if bars else (payload.start_date or ""),
        "end_date": bars[-1].timestamp.date().isoformat() if bars else (payload.end_date or ""),
        "bar_count": len(bars),
        "initial_capital": payload.initial_capital,
        "leaderboard": leaderboard,
        "equity_series": equity_series,
        "winner": {
            **winner,
            "summary": (
                f"{winner['strategy_name']} ranked #1 on {payload.instrument_id} with Sharpe "
                f"{winner['sharpe_ratio']:.2f} ({winner['total_return_pct']:+.2f}% return, "
                f"{winner['max_drawdown_pct']:.2f}% max drawdown), ahead of "
                f"{runner_up['strategy_name']} (Sharpe {runner_up['sharpe_ratio']:.2f})."
            ),
        },
    }


@router.post("/backtests/portfolio")
def execute_portfolio_backtest(
    payload: PortfolioBacktestRequest,
    _ctx: AuthContext = Depends(require_permission("backtest:run")),
    db: Session = Depends(get_db),
):
    bars_by_inst = {}
    for iid in payload.instrument_ids:
        try:
            bars_by_inst[iid] = fetch_historical_bars(
                db, payload.provider_id, iid, payload.timeframe, payload.start_date, payload.end_date
            )
        except DataUnavailableError as exc:
            raise HTTPException(
                status_code=503,
                detail={"error": "DATA_UNAVAILABLE", "provider": exc.provider, "reason": exc.reason, "docs_url": exc.docs_url},
            )
    bench_bars = None
    try:
        bench_bars = fetch_historical_bars(
            db, "quantedge_sample", "NSE:NIFTY50", payload.timeframe, payload.start_date, payload.end_date
        )
    except Exception:
        bench_bars = None

    try:
        result = run_portfolio_backtest(
            bars_by_instrument=bars_by_inst,
            strategy_key=payload.strategy_key,
            params=payload.parameters,
            initial_capital=payload.initial_capital,
            max_open_positions=payload.max_open_positions,
            max_exposure_pct=payload.max_exposure_pct,
            stop_loss_pct=payload.stop_loss_pct,
            take_profit_pct=payload.take_profit_pct,
            benchmark_bars=bench_bars,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return {
        "strategy_key": payload.strategy_key,
        "provider_id": payload.provider_id,
        "data_source_type": "IMPORTED" if payload.provider_id == "csv_imported" else "SIMULATED",
        "start_date": payload.start_date,
        "end_date": payload.end_date,
        "universe": payload.instrument_ids,
        **result,
    }


@router.post("/research/optimize")
def optimize_parameters(
    payload: OptimizeRequest,
    _ctx: AuthContext = Depends(require_permission("backtest:run")),
    db: Session = Depends(get_db),
):
    try:
        bars = fetch_historical_bars(
            db, payload.provider_id, payload.instrument_id, payload.timeframe, payload.start_date, payload.end_date
        )
    except DataUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail={"error": "DATA_UNAVAILABLE", "provider": exc.provider, "reason": exc.reason, "docs_url": exc.docs_url},
        )
    exchange = payload.instrument_id.split(":")[0] if ":" in payload.instrument_id else "NSE"
    try:
        return optimize_strategy_walk_forward(
            bars=bars,
            strategy_key=payload.strategy_key,
            initial_capital=payload.initial_capital,
            exchange=exchange,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/research/ensemble")
def run_ensemble(
    payload: EnsembleRequest,
    _ctx: AuthContext = Depends(require_permission("backtest:run")),
    db: Session = Depends(get_db),
):
    bars_map = {}
    for iid in payload.instrument_ids:
        try:
            bars_map[iid] = fetch_historical_bars(
                db, payload.provider_id, iid, payload.timeframe, payload.start_date, payload.end_date
            )
        except DataUnavailableError as exc:
            raise HTTPException(
                status_code=503,
                detail={"error": "DATA_UNAVAILABLE", "provider": exc.provider, "reason": exc.reason, "docs_url": exc.docs_url},
            )
    bench = None
    try:
        bench = fetch_historical_bars(
            db, "quantedge_sample", "NSE:NIFTY50", payload.timeframe, payload.start_date, payload.end_date
        )
    except Exception:
        bench = None

    return {
        "provider_id": payload.provider_id,
        "data_source_type": "IMPORTED" if payload.provider_id == "csv_imported" else "SIMULATED",
        "start_date": payload.start_date,
        "end_date": payload.end_date,
        **run_multi_strategy_ensemble(bars_map, initial_capital=payload.initial_capital, benchmark_bars=bench),
    }


@router.get("/backtests")
def list_backtest_experiments(
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    rows = list(
        db.scalars(
            select(BacktestRunModel)
            .where(BacktestRunModel.workspace_id == ctx.workspace_id)
            .order_by(BacktestRunModel.created_at.desc())
            .limit(50)
        )
    )
    return {
        "experiments": [
            {
                "run_id": r.id,
                "strategy_id": r.strategy_id,
                "strategy_name": r.strategy_name,
                "instrument_id": r.instrument_id,
                "symbol": r.symbol,
                "timeframe": r.timeframe,
                "data_provider": r.data_provider,
                "data_source_type": r.data_source_type,
                "start_date": r.start_date,
                "end_date": r.end_date,
                "initial_capital": float(r.initial_capital),
                "metrics": r.metrics,
                "warnings": r.warnings,
                "trades_count": r.trades_count,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


# ---------------------- Paper Trading & Accounting -------------------------


@router.get("/paper/account")
def get_paper_account(
    ctx: AuthContext = Depends(require_permission("portfolio:read")),
    db: Session = Depends(get_db),
):
    account = get_workspace_account(db, ctx.workspace_id)
    return compute_account_snapshot(db, account)


@router.get("/paper/ledger")
def get_paper_ledger(
    limit: int = Query(default=100, ge=1, le=500),
    ctx: AuthContext = Depends(require_permission("portfolio:read")),
    db: Session = Depends(get_db),
):
    account = get_workspace_account(db, ctx.workspace_id)
    rows = list(
        db.scalars(
            select(LedgerEntryModel)
            .where(LedgerEntryModel.account_id == account.id)
            .order_by(LedgerEntryModel.id.desc())
            .limit(limit)
        )
    )
    return {
        "account_id": account.id,
        "entries": [
            {
                "id": r.id,
                "entry_type": r.entry_type,
                "reference_id": r.reference_id,
                "symbol": r.symbol,
                "cash_delta": float(r.cash_delta),
                "realized_pnl_delta": float(r.realized_pnl_delta),
                "cost_delta": float(r.cost_delta),
                "cash_balance_after": float(r.cash_balance_after),
                "cost_breakdown": r.cost_breakdown,
                "note": r.note,
                "timestamp": r.timestamp.isoformat(),
            }
            for r in rows
        ],
    }


@router.get("/paper/ledger/export")
def export_paper_ledger_csv(
    ctx: AuthContext = Depends(require_permission("portfolio:read")),
    db: Session = Depends(get_db),
):
    account = get_workspace_account(db, ctx.workspace_id)
    rows = list(
        db.scalars(
            select(LedgerEntryModel)
            .where(LedgerEntryModel.account_id == account.id)
            .order_by(LedgerEntryModel.id.asc())
        )
    )
    csv_text = render_ledger_statement_csv(account, rows)
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="quantedge-ledger-{account.id}.csv"'
        },
    )


@router.get("/paper/positions")
def get_paper_positions(
    ctx: AuthContext = Depends(require_permission("portfolio:read")),
    db: Session = Depends(get_db),
):
    account = get_workspace_account(db, ctx.workspace_id)
    rows = list(
        db.scalars(
            select(PaperPositionModel).where(
                PaperPositionModel.account_id == account.id,
                PaperPositionModel.quantity > 0,
            )
        )
    )
    out = []
    for p in rows:
        mv = float(Decimal(p.quantity) * p.last_price)
        cost = float(Decimal(p.quantity) * p.avg_entry_price)
        upnl = mv - cost
        out.append(
            {
                "id": p.id,
                "instrument_id": p.instrument_id,
                "symbol": p.symbol,
                "exchange": p.exchange,
                "quantity": p.quantity,
                "avg_entry_price": float(p.avg_entry_price),
                "last_price": float(p.last_price),
                "market_value": round(mv, 2),
                "cost_basis": round(cost, 2),
                "unrealized_pnl": round(upnl, 2),
                "return_pct": round(upnl / cost, 6) if cost > 0 else 0.0,
                "realized_pnl": float(p.realized_pnl),
                "strategy_id": p.strategy_id,
            }
        )
    return {"positions": out}


@router.get("/paper/orders")
def list_paper_orders(
    ctx: AuthContext = Depends(require_permission("portfolio:read")),
    db: Session = Depends(get_db),
):
    account = get_workspace_account(db, ctx.workspace_id)
    rows = list(
        db.scalars(
            select(PaperOrderModel)
            .where(PaperOrderModel.account_id == account.id)
            .order_by(PaperOrderModel.created_at.desc())
            .limit(100)
        )
    )
    return {
        "orders": [
            {
                "id": o.id,
                "instrument_id": o.instrument_id,
                "symbol": o.symbol,
                "exchange": o.exchange,
                "side": o.side,
                "order_type": o.order_type,
                "quantity": o.quantity,
                "filled_quantity": o.filled_quantity,
                "limit_price": float(o.limit_price) if o.limit_price is not None else None,
                "stop_price": float(o.stop_price) if o.stop_price is not None else None,
                "avg_fill_price": float(o.avg_fill_price) if o.avg_fill_price is not None else None,
                "status": o.status,
                "rejection_reason": o.rejection_reason,
                "strategy_id": o.strategy_id,
                "data_source_type": o.data_source_type,
                "created_at": o.created_at.isoformat(),
            }
            for o in rows
        ]
    }


@router.post("/paper/orders")
def create_paper_order(
    payload: OrderCreateRequest,
    ctx: AuthContext = Depends(require_permission("paper:order")),
    db: Session = Depends(get_db),
):
    account = get_workspace_account(db, ctx.workspace_id)
    try:
        order = place_paper_order(
            db=db,
            instrument_id=payload.instrument_id,
            side=payload.side,
            order_type=payload.order_type,
            quantity=payload.quantity,
            limit_price=Decimal(str(payload.limit_price)) if payload.limit_price is not None else None,
            stop_price=Decimal(str(payload.stop_price)) if payload.stop_price is not None else None,
            strategy_id=payload.strategy_id,
            idempotency_key=payload.idempotency_key,
            slippage_bps=Decimal(str(payload.slippage_bps)),
            partial_fill_ratio=payload.partial_fill_ratio,
            provider_id=payload.provider_id,
            account_id=account.id,
            enforce_market_hours=payload.enforce_market_hours,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except DataUnavailableError as exc:
        raise HTTPException(status_code=503, detail={"error": "DATA_UNAVAILABLE", "provider": exc.provider, "reason": exc.reason})

    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="paper_order:create",
        resource_type="paper_order",
        resource_id=order.id,
        outcome="ALLOWED" if order.status != "REJECTED" else "DENIED",
        details={
            "account_id": account.id,
            "symbol": order.symbol,
            "side": order.side,
            "quantity": order.quantity,
            "status": order.status,
        },
    )
    db.add(
        NotificationModel(
            id=f"ntf-{uuid.uuid4().hex[:8]}",
            workspace_id=ctx.workspace_id,
            category="risk" if order.status == "REJECTED" else "strategy",
            severity="critical" if order.status == "REJECTED" else "success",
            title=f"Paper Order {order.status}: {order.side} {order.quantity} {order.symbol}",
            message=order.rejection_reason or f"Order {order.id} ({order.order_type}) recorded on {account.id}.",
            href="/orders",
            read=False,
        )
    )
    db.commit()
    realtime_hub.publish_sync(
        ctx.workspace_id,
        "order.created",
        {"id": order.id, "symbol": order.symbol, "side": order.side, "status": order.status},
    )

    return {
        "id": order.id,
        "account_id": order.account_id,
        "instrument_id": order.instrument_id,
        "symbol": order.symbol,
        "side": order.side,
        "order_type": order.order_type,
        "quantity": order.quantity,
        "filled_quantity": order.filled_quantity,
        "avg_fill_price": float(order.avg_fill_price) if order.avg_fill_price is not None else None,
        "status": order.status,
        "rejection_reason": order.rejection_reason,
        "data_source_type": order.data_source_type,
    }


@router.patch("/paper/orders/{order_id}")
def patch_paper_order(
    order_id: str,
    payload: OrderModifyRequest,
    ctx: AuthContext = Depends(require_permission("paper:order")),
    db: Session = Depends(get_db),
):
    account = get_workspace_account(db, ctx.workspace_id)
    try:
        order = modify_paper_order(
            db,
            order_id=order_id,
            quantity=payload.quantity,
            limit_price=Decimal(str(payload.limit_price)) if payload.limit_price is not None else None,
            stop_price=Decimal(str(payload.stop_price)) if payload.stop_price is not None else None,
            account_id=account.id,
        )
        return {"id": order.id, "status": order.status, "quantity": order.quantity, "limit_price": float(order.limit_price) if order.limit_price else None}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/paper/orders/cancel-all")
def cancel_all_paper_orders(
    ctx: AuthContext = Depends(require_permission("paper:order")),
    db: Session = Depends(get_db),
):
    account = get_workspace_account(db, ctx.workspace_id)
    ids = cancel_all_open_orders(db, account_id=account.id)
    if ids:
        record_audit_log(
            db,
            workspace_id=ctx.workspace_id,
            actor_user_id=ctx.user.id,
            actor_role=ctx.role_id,
            action="paper_order:cancel_all",
            resource_type="paper_account",
            resource_id=account.id,
            details={"cancelled_count": len(ids), "cancelled_order_ids": ids},
        )
        db.add(
            NotificationModel(
                id=f"ntf-{uuid.uuid4().hex[:8]}",
                workspace_id=ctx.workspace_id,
                category="risk",
                severity="warning",
                title=f"Emergency Cancel-All: {len(ids)} Order(s) Cancelled",
                message=f"Cancelled open paper order(s) on {account.id}: {', '.join(ids[:5])}.",
                href="/orders",
                read=False,
            )
        )
        db.commit()
        realtime_hub.publish_sync(
            ctx.workspace_id,
            "order.cancel_all",
            {"cancelled_count": len(ids)},
        )
    return {
        "account_id": account.id,
        "cancelled_count": len(ids),
        "cancelled_order_ids": ids,
    }


@router.delete("/paper/orders/{order_id}")
def delete_paper_order(
    order_id: str,
    ctx: AuthContext = Depends(require_permission("paper:order")),
    db: Session = Depends(get_db),
):
    account = get_workspace_account(db, ctx.workspace_id)
    try:
        order = cancel_paper_order(db, order_id, account_id=account.id)
        record_audit_log(
            db,
            workspace_id=ctx.workspace_id,
            actor_user_id=ctx.user.id,
            actor_role=ctx.role_id,
            action="paper_order:cancel",
            resource_type="paper_order",
            resource_id=order.id,
            details={"account_id": account.id},
        )
        db.commit()
        realtime_hub.publish_sync(
            ctx.workspace_id,
            "order.cancelled",
            {"id": order.id},
        )
        return {"id": order.id, "status": order.status}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/paper/match-orders")
def trigger_order_matching(
    payload: MatchOrdersRequest | None = None,
    ctx: AuthContext = Depends(require_permission("paper:order")),
    db: Session = Depends(get_db),
):
    req = payload or MatchOrdersRequest()
    account = get_workspace_account(db, ctx.workspace_id)
    try:
        result = match_open_orders_and_revalue(
            db,
            account_id=account.id,
            provider_id=req.provider_id,
            price_overrides=req.price_overrides,
            shock_bps=req.shock_bps,
        )
        record_audit_log(
            db,
            workspace_id=ctx.workspace_id,
            actor_user_id=ctx.user.id,
            actor_role=ctx.role_id,
            action="paper_order:match_and_revalue",
            resource_type="paper_account",
            resource_id=account.id,
            details={
                "positions_revalued": result["positions_revalued"],
                "matched_count": len(result["matched_orders"]),
                "shock_bps": req.shock_bps,
            },
        )
        db.commit()
        return result
    except DataUnavailableError as exc:
        raise HTTPException(status_code=503, detail={"error": "DATA_UNAVAILABLE", "provider": exc.provider, "reason": exc.reason})


@router.get("/paper/executions/export")
def export_paper_executions_csv(
    ctx: AuthContext = Depends(require_permission("portfolio:read")),
    db: Session = Depends(get_db),
):
    account = get_workspace_account(db, ctx.workspace_id)
    rows = list(
        db.scalars(
            select(PaperExecutionModel)
            .where(PaperExecutionModel.account_id == account.id)
            .order_by(PaperExecutionModel.executed_at.asc())
        )
    )
    csv_text = render_executions_statement_csv(account, rows)
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="quantedge-trades-{account.id}.csv"'
        },
    )


@router.get("/paper/executions")
def list_paper_executions(
    ctx: AuthContext = Depends(require_permission("portfolio:read")),
    db: Session = Depends(get_db),
):
    account = get_workspace_account(db, ctx.workspace_id)
    rows = list(
        db.scalars(
            select(PaperExecutionModel)
            .where(PaperExecutionModel.account_id == account.id)
            .order_by(PaperExecutionModel.executed_at.desc())
            .limit(100)
        )
    )
    return {
        "executions": [
            {
                "id": e.id,
                "order_id": e.order_id,
                "instrument_id": e.instrument_id,
                "symbol": e.symbol,
                "side": e.side,
                "quantity": e.quantity,
                "fill_price": float(e.fill_price),
                "reference_price": float(e.reference_price),
                "slippage_bps": float(e.slippage_bps),
                "total_cost": float(e.total_cost),
                "cost_breakdown": e.cost_breakdown,
                "realized_pnl": float(e.realized_pnl),
                "strategy_id": e.strategy_id,
                "executed_at": e.executed_at.isoformat(),
            }
            for e in rows
        ]
    }


class WorkerToggleRequest(BaseModel):
    paused: bool


@router.get("/paper/worker/status")
def get_paper_worker_status(
    _ctx: AuthContext = Depends(require_permission("portfolio:read")),
):
    return paper_worker.status()


@router.post("/paper/worker/run-now")
def trigger_paper_worker_now(
    provider_id: str = Query(default="nse_market_watch"),
    ctx: AuthContext = Depends(require_permission("paper:deploy")),
    db: Session = Depends(get_db),
):
    cycle = paper_worker.run_now(db=db, provider_id=provider_id)
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="paper:worker_cycle",
        resource_type="paper_worker",
        resource_id=cycle["cycle_id"],
        details={
            "provider_id": provider_id,
            "workspaces_processed": cycle["workspaces_processed"],
            "orders_matched": cycle["orders_matched"],
            "strategy_orders_routed": cycle["strategy_orders_routed"],
        },
    )
    db.commit()
    return {"cycle": cycle, "worker": paper_worker.status()}


@router.post("/paper/worker/toggle")
def toggle_paper_worker(
    payload: WorkerToggleRequest,
    ctx: AuthContext = Depends(require_permission("paper:deploy")),
    db: Session = Depends(get_db),
):
    status = paper_worker.set_paused(payload.paused)
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="paper:worker_toggle",
        resource_type="paper_worker",
        details={"paused": payload.paused},
    )
    db.commit()
    return status


@router.post("/paper/evaluate-strategies")
def run_paper_strategy_cycle(
    provider_id: str = Query(default="quantedge_sample"),
    ctx: AuthContext = Depends(require_permission("paper:deploy")),
    db: Session = Depends(get_db),
):
    account = get_workspace_account(db, ctx.workspace_id)
    return evaluate_deployed_strategies(
        db,
        provider_id=provider_id,
        account_id=account.id,
        workspace_id=ctx.workspace_id,
    )


# ---------------------------------- Risk -----------------------------------


@router.get("/risk/analytics")
def get_risk_analytics(
    provider_id: str = Query(default="quantedge_sample"),
    ctx: AuthContext = Depends(require_permission("portfolio:read")),
    db: Session = Depends(get_db),
):
    account = get_workspace_account(db, ctx.workspace_id)
    return compute_portfolio_risk_analytics(db, account, provider_id=provider_id)


@router.patch("/risk/config")
def update_risk_config(
    payload: RiskConfigRequest,
    ctx: AuthContext = Depends(require_permission("risk:config")),
    db: Session = Depends(get_db),
):
    account = get_workspace_account(db, ctx.workspace_id)
    if payload.risk_per_trade_pct is not None:
        account.risk_per_trade_pct = Decimal(str(payload.risk_per_trade_pct))
    if payload.daily_loss_limit_inr is not None:
        account.daily_loss_limit_inr = Decimal(str(payload.daily_loss_limit_inr))
    if payload.max_open_positions is not None:
        account.max_open_positions = payload.max_open_positions
    if payload.max_portfolio_exposure_pct is not None:
        account.max_portfolio_exposure_pct = Decimal(str(payload.max_portfolio_exposure_pct))
    if payload.kill_switch_active is not None:
        account.kill_switch_active = payload.kill_switch_active
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="risk:config_update",
        resource_type="paper_account",
        resource_id=account.id,
        details=payload.model_dump(exclude_none=True),
    )
    if payload.kill_switch_active is not None:
        db.add(
            NotificationModel(
                id=f"ntf-{uuid.uuid4().hex[:8]}",
                workspace_id=ctx.workspace_id,
                category="risk",
                severity="critical" if payload.kill_switch_active else "success",
                title="Emergency Kill Switch Activated" if payload.kill_switch_active else "Kill Switch Released",
                message=f"Simulated order routing {'halted' if payload.kill_switch_active else 'resumed'} for {account.id}.",
                href="/execution",
                read=False,
            )
        )
    db.commit()
    db.refresh(account)
    realtime_hub.publish_sync(
        ctx.workspace_id,
        "risk.updated",
        payload.model_dump(exclude_none=True),
    )
    return compute_account_snapshot(db, account)


# --------------------------------- Journal ---------------------------------


@router.get("/journal")
def list_journal(
    ctx: AuthContext = Depends(require_permission("portfolio:read")),
    db: Session = Depends(get_db),
):
    rows = list(
        db.scalars(
            select(JournalEntryModel)
            .where(JournalEntryModel.workspace_id == ctx.workspace_id)
            .order_by(JournalEntryModel.created_at.desc())
        )
    )
    return {
        "entries": [
            {
                "id": j.id,
                "workspace_id": j.workspace_id,
                "title": j.title,
                "symbol": j.symbol,
                "strategy_id": j.strategy_id,
                "side": j.side,
                "entry_date": j.entry_date,
                "exit_date": j.exit_date,
                "entry_price": float(j.entry_price),
                "exit_price": float(j.exit_price) if j.exit_price is not None else None,
                "quantity": j.quantity,
                "outcome": j.outcome,
                "pnl": float(j.pnl) if j.pnl is not None else None,
                "tags": j.tags,
                "notes": j.notes,
                "lessons": j.lessons,
                "rating": j.rating,
                "created_at": j.created_at.isoformat(),
            }
            for j in rows
        ]
    }


@router.post("/journal")
def create_journal_entry(
    payload: JournalCreateRequest,
    ctx: AuthContext = Depends(require_any_permission("paper:order", "experiment:manage", "strategy:edit")),
    db: Session = Depends(get_db),
):
    entry = JournalEntryModel(
        id=f"JRN-{uuid.uuid4().hex[:8].upper()}",
        workspace_id=ctx.workspace_id,
        title=payload.title,
        symbol=payload.symbol,
        strategy_id=payload.strategy_id,
        side=payload.side,
        entry_date=payload.entry_date,
        exit_date=payload.exit_date,
        entry_price=Decimal(str(payload.entry_price)),
        exit_price=Decimal(str(payload.exit_price)) if payload.exit_price is not None else None,
        quantity=payload.quantity,
        outcome=payload.outcome,
        pnl=Decimal(str(payload.pnl)) if payload.pnl is not None else None,
        tags=payload.tags,
        notes=payload.notes,
        lessons=payload.lessons,
        rating=payload.rating,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return {"id": entry.id, "workspace_id": entry.workspace_id, "title": entry.title, "created_at": entry.created_at.isoformat()}


@router.delete("/journal/{entry_id}")
def delete_journal_entry(
    entry_id: str,
    ctx: AuthContext = Depends(require_any_permission("paper:order", "experiment:manage", "strategy:edit")),
    db: Session = Depends(get_db),
):
    entry = db.get(JournalEntryModel, entry_id)
    if entry is None or entry.workspace_id != ctx.workspace_id:
        raise HTTPException(status_code=404, detail=f"Journal entry '{entry_id}' not found.")
    db.delete(entry)
    db.commit()
    return {"id": entry_id, "deleted": True}


# --------------------- Pre-Trade Preview & Security Layer ---------------------


class OrderPreviewRequest(BaseModel):
    instrument_id: str
    side: str = Field(..., pattern="^(BUY|SELL)$")
    order_type: str = Field(default="MARKET")
    quantity: int = Field(..., gt=0)
    limit_price: float | None = None
    stop_price: float | None = None
    provider_id: str = "quantedge_sample"


@router.post("/paper/orders/preview")
def preview_paper_order(
    payload: OrderPreviewRequest,
    ctx: AuthContext = Depends(require_permission("portfolio:read")),
    db: Session = Depends(get_db),
):
    """Estimate itemized Indian statutory costs & run pre-trade risk checks without placing an order."""
    account = get_workspace_account(db, ctx.workspace_id)
    exchange = payload.instrument_id.split(":")[0].upper() if ":" in payload.instrument_id else "NSE"
    otype = payload.order_type.upper()
    if otype not in {"MARKET", "LIMIT", "STOP", "STOP_LIMIT"}:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid order_type '{payload.order_type}'. Must be one of MARKET, LIMIT, STOP, STOP_LIMIT.",
        )

    market_ref_price: Decimal | None = None
    try:
        q_res = get_provider(payload.provider_id).get_quotes([payload.instrument_id])
        if q_res and q_res[0].last_price > 0:
            market_ref_price = Decimal(str(q_res[0].last_price))
    except Exception:
        market_ref_price = None

    if market_ref_price is None or market_ref_price <= 0:
        raise HTTPException(
            status_code=400,
            detail=f"Unable to determine a valid reference price for {payload.instrument_id}.",
        )

    limit_dec: Decimal | None = None
    stop_dec: Decimal | None = None
    if otype in {"LIMIT", "STOP_LIMIT"}:
        if payload.limit_price is None or payload.limit_price <= 0:
            raise HTTPException(status_code=400, detail=f"{otype} order requires a strictly positive limit_price.")
        limit_dec = Decimal(str(payload.limit_price))
        if limit_dec < market_ref_price * Decimal("0.80") or limit_dec > market_ref_price * Decimal("1.20"):
            raise HTTPException(
                status_code=400,
                detail=f"Limit price ₹{limit_dec} falls outside ±20% simulated price circuit band around ₹{market_ref_price}.",
            )
    if otype in {"STOP", "STOP_LIMIT"}:
        if payload.stop_price is None or payload.stop_price <= 0:
            raise HTTPException(status_code=400, detail=f"{otype} order requires a strictly positive stop_price.")
        stop_dec = Decimal(str(payload.stop_price))
        if stop_dec < market_ref_price * Decimal("0.80") or stop_dec > market_ref_price * Decimal("1.20"):
            raise HTTPException(
                status_code=400,
                detail=f"Stop price ₹{stop_dec} falls outside ±20% simulated price circuit band around ₹{market_ref_price}.",
            )

    if otype in {"LIMIT", "STOP_LIMIT"} and limit_dec is not None:
        ref_price = limit_dec
    elif otype == "STOP" and stop_dec is not None:
        ref_price = stop_dec
    else:
        ref_price = market_ref_price

    notional = ref_price * Decimal(payload.quantity)
    costs = calculate_equity_costs(notional=notional, side=payload.side, exchange=exchange)
    snapshot = compute_account_snapshot(db, account)
    total_equity = Decimal(str(snapshot["total_equity"]))

    approved = True
    rejection_reason: str | None = None
    try:
        validate_pre_trade_risk(
            db=db,
            account=account,
            instrument_id=payload.instrument_id,
            side=payload.side,
            quantity=payload.quantity,
            reference_price=ref_price,
            estimated_cost=costs.total,
        )
    except RiskCheckFailedError as exc:
        approved = False
        rejection_reason = str(exc)

    total_cash_required = notional + costs.total if payload.side.upper() == "BUY" else Decimal("0.00")
    if payload.side.upper() == "BUY":
        projected_mv = Decimal(str(snapshot["market_value"])) + notional
        remaining_cash = account.available_cash - total_cash_required
    else:
        projected_mv = max(Decimal("0.00"), Decimal(str(snapshot["market_value"])) - notional)
        remaining_cash = account.available_cash + notional - costs.total

    projected_exposure = float(projected_mv / total_equity) if total_equity > 0 else 0.0

    return {
        "instrument_id": payload.instrument_id,
        "exchange": exchange,
        "side": payload.side.upper(),
        "order_type": otype,
        "quantity": payload.quantity,
        "reference_price": float(ref_price),
        "limit_price": payload.limit_price,
        "stop_price": payload.stop_price,
        "order_notional_inr": float(notional),
        "cost_breakdown": costs.to_dict(),
        "total_cash_required_inr": float(total_cash_required),
        "remaining_cash_inr": float(remaining_cash),
        "projected_exposure_pct": round(projected_exposure, 4),
        "approved": approved,
        "rejection_reason": rejection_reason,
    }


@router.get("/admin/audit-logs/verify")
def verify_workspace_audit_chain(
    ctx: AuthContext = Depends(require_permission("audit:read")),
    db: Session = Depends(get_db),
):
    """Verify the SHA-256 tamper-evident hash chain across this workspace's audit logs."""
    return verify_audit_log_chain(db, ctx.workspace_id)


@router.get("/security/posture")
def get_security_posture(
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    """Return active defense-in-depth security layers & live workspace audit-chain integrity."""
    settings = get_settings()
    chain = verify_audit_log_chain(db, ctx.workspace_id)
    mfa = db.get(UserMfaModel, ctx.user.id)
    active_key_count = len(
        list(
            db.scalars(
                select(ApiKeyModel.id).where(
                    ApiKeyModel.workspace_id == ctx.workspace_id,
                    ApiKeyModel.revoked.is_(False),
                )
            )
        )
    )
    return {
        "app_version": settings.app_version,
        "app_env": settings.app_env,
        "workspace_id": ctx.workspace_id,
        "active_api_keys": active_key_count,
        "telemetry": get_security_telemetry(),
        "layers": [
            {"id": "password_hashing", "name": "scrypt Password Hashing + Complexity Policy", "status": "ACTIVE"},
            {"id": "totp_2fa", "name": "RFC 6238 TOTP Two-Factor Authentication", "status": "ACTIVE" if (mfa and mfa.enabled) else "AVAILABLE"},
            {"id": "secrets_encryption", "name": "Authenticated At-Rest Secret Encryption (HMAC-SHA256)", "status": "ACTIVE"},
            {"id": "jwt_jti", "name": "HS256 JWT (iss/aud/jti) + Instant Logout Revocation", "status": "ACTIVE"},
            {"id": "refresh_rotation", "name": "HttpOnly Rotating Refresh Cookies + Replay Theft Detection", "status": "ACTIVE"},
            {"id": "scoped_api_keys", "name": "SHA-256 Hashed Scoped API Keys (Least-Privilege RBAC)", "status": "ACTIVE"},
            {"id": "edge_waf_guard", "name": "Edge WAF Guard (Path Traversal, Null-Byte, XSS/SQLi Probes)", "status": "ACTIVE"},
            {"id": "static_ip_allowlist", "name": "Static IP / CIDR Allowlist (SEBI Retail Algo Control)", "status": "ACTIVE" if settings.allowed_api_ips.strip() else "CONFIGURABLE"},
            {"id": "brute_force_lockout", "name": "Failed-Login Lockout (5 fails / 15 min -> HTTP 423)", "status": "ACTIVE"},
            {"id": "rate_limiting", "name": "Tiered Sliding-Window Rate Limiter (25 / 120 / 600 rpm)", "status": "ACTIVE"},
            {"id": "payload_limit", "name": "Request Payload DoS Guard (1 MB API / 10 MB CSV -> HTTP 413)", "status": "ACTIVE"},
            {"id": "csrf_owasp", "name": "CSRF Origin Policy + OWASP Headers (CSP, COOP, CORP, nosniff)", "status": "ACTIVE" if settings.csrf_protect_origins else "RELAXED"},
            {"id": "strict_prod_auth", "name": "Demo Header Auth Disabled (Strict Bearer JWT)", "status": "ACTIVE" if not settings.allow_demo_header_auth else "DEV_COMPAT"},
            {"id": "hsts_secure_cookie", "name": "HSTS + Secure Refresh Cookies (HTTPS)", "status": "ACTIVE" if settings.cookie_secure else "LOCAL_HTTP"},
            {"id": "python_sandbox", "name": "Isolated Python Strategy Sandbox (AST + Subprocess Limits)", "status": "ACTIVE"},
            {"id": "audit_chain", "name": "SHA-256 Hash-Chained Tamper-Evident Audit Log", "status": "INTACT" if chain["intact"] else "TAMPERED"},
        ],
        "audit_chain": chain,
        "limits": {
            "auth_rate_limit_per_minute": settings.auth_rate_limit_per_minute,
            "compute_rate_limit_per_minute": 120,
            "general_api_rate_limit_per_minute": 600,
            "login_lockout_max_failures": 5,
            "login_lockout_window_minutes": 15,
            "max_api_payload_mb": 1,
            "max_upload_payload_mb": 10,
        },
    }


# --------------------- Execution Algos (TWAP / VWAP / ICEBERG) ---------------------


class AlgoOrderRequest(BaseModel):
    instrument_id: str = Field(..., min_length=3)
    side: str = Field(..., pattern="^(BUY|SELL)$")
    algo_type: str = Field(default="TWAP")
    total_quantity: int = Field(..., ge=2, le=100_000)
    slices: int = Field(default=5, ge=2, le=12)
    duration_minutes: int = Field(default=30, ge=1, le=375)
    display_qty: int | None = Field(default=None, ge=1)
    provider_id: str = Field(default="nse_market_watch")


@router.post("/paper/orders/algo-plan")
def preview_execution_algo(
    payload: AlgoOrderRequest,
    _ctx: AuthContext = Depends(require_permission("portfolio:read")),
    db: Session = Depends(get_db),
):
    try:
        ref_price, source_type = _get_reference_price(
            db, payload.instrument_id, provider_id=payload.provider_id
        )
        plan = plan_execution_algo(
            instrument_id=payload.instrument_id,
            side=payload.side,
            total_quantity=payload.total_quantity,
            reference_price=float(ref_price),
            algo_type=payload.algo_type,
            slices=payload.slices,
            duration_minutes=payload.duration_minutes,
            display_qty=payload.display_qty,
        )
        plan["data_source_type"] = source_type
        return plan
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except DataUnavailableError as exc:
        raise HTTPException(status_code=503, detail={"error": "DATA_UNAVAILABLE", "provider": exc.provider, "reason": exc.reason})


@router.post("/paper/orders/algo-execute")
def execute_execution_algo(
    payload: AlgoOrderRequest,
    ctx: AuthContext = Depends(require_permission("paper:order")),
    db: Session = Depends(get_db),
):
    account = get_workspace_account(db, ctx.workspace_id)
    try:
        res = execute_algo_slices(
            db=db,
            account_id=account.id,
            instrument_id=payload.instrument_id,
            side=payload.side,
            algo_type=payload.algo_type,
            total_quantity=payload.total_quantity,
            slices=payload.slices,
            duration_minutes=payload.duration_minutes,
            provider_id=payload.provider_id,
            display_qty=payload.display_qty,
        )
        record_audit_log(
            db,
            workspace_id=ctx.workspace_id,
            actor_user_id=ctx.user.id,
            actor_role=ctx.role_id,
            action="paper_order:algo_execute",
            resource_type="execution_algo",
            resource_id=res["plan"]["algo_id"],
            details={
                "algo_type": res["plan"]["algo_type"],
                "symbol": payload.instrument_id,
                "executed_slices": res["executed_slices"],
                "total_filled_quantity": res["total_filled_quantity"],
            },
        )
        db.commit()
        realtime_hub.publish_sync(
            ctx.workspace_id,
            "algo.executed",
            {
                "algo_id": res["plan"]["algo_id"],
                "algo_type": res["plan"]["algo_type"],
                "instrument_id": payload.instrument_id,
                "executed_slices": res["executed_slices"],
                "filled": res["total_filled_quantity"],
            },
        )
        return res
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except DataUnavailableError as exc:
        raise HTTPException(status_code=503, detail={"error": "DATA_UNAVAILABLE", "provider": exc.provider, "reason": exc.reason})
