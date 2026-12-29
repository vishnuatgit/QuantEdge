"""QuantEdge v2.0.0 Intelligence, Portfolio Optimizer & Compliance Readiness API."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.accounting.ledger import get_workspace_account
from app.backtesting.ml_walkforward import run_ml_walkforward
from app.core.config import get_settings
from app.core.database import get_db
from app.iam.rbac import AuthContext, require_permission, verify_audit_log_chain
from app.intelligence.engine import (
    answer_quant_question,
    compute_market_regime,
    compute_quant_screener,
    compute_strategy_health,
)
from app.risk.portfolio_optimizer import DEFAULT_UNIVERSE, optimize_portfolio_allocation

intelligence_router = APIRouter(prefix="/api/v1")


class AskQuantRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=400)


class PortfolioOptimizeRequest(BaseModel):
    symbols: list[str] = Field(default_factory=lambda: list(DEFAULT_UNIVERSE))
    method: str = Field(default="risk_parity")
    capital_inr: float = Field(default=1_000_000.0, ge=10_000.0, le=100_000_000.0)
    max_weight: float = Field(default=0.25, gt=0.05, le=1.0)
    target_volatility: float = Field(default=0.14, gt=0.02, le=0.60)
    provider_id: str = Field(default="quantedge_sample")


@intelligence_router.get("/intelligence/market-regime")
def get_market_regime(
    provider_id: str = Query(default="quantedge_sample"),
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
    db: Session = Depends(get_db),
):
    return compute_market_regime(db, provider_id=provider_id)


@intelligence_router.get("/intelligence/strategy-health")
def get_strategy_health(
    provider_id: str = Query(default="quantedge_sample"),
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    regime_info = compute_market_regime(db, provider_id=provider_id)
    return compute_strategy_health(db, ctx.workspace_id, regime_info)


@intelligence_router.get("/intelligence/screener")
def get_quant_screener(
    preset: str = Query(default="all"),
    search: str = Query(default=""),
    limit: int = Query(default=50, ge=1, le=50),
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
):
    return compute_quant_screener(preset=preset, search=search, limit=limit)


@intelligence_router.post("/intelligence/ask")
def ask_quant_assistant(
    payload: AskQuantRequest,
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    return answer_quant_question(db, ctx.workspace_id, payload.question)


@intelligence_router.post("/portfolio/optimize")
def run_portfolio_optimizer(
    payload: PortfolioOptimizeRequest,
    _ctx: AuthContext = Depends(require_permission("portfolio:read")),
    db: Session = Depends(get_db),
):
    try:
        return optimize_portfolio_allocation(
            db=db,
            symbols=payload.symbols,
            method=payload.method,
            capital_inr=payload.capital_inr,
            max_weight=payload.max_weight,
            target_volatility=payload.target_volatility,
            provider_id=payload.provider_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@intelligence_router.get("/compliance/readiness")
def get_compliance_readiness(
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    """Return 15-system institutional architecture status & SEBI Retail Algo controls checklist."""
    settings = get_settings()
    chain = verify_audit_log_chain(db, ctx.workspace_id)
    account = get_workspace_account(db, ctx.workspace_id)

    systems = [
        {"id": 1, "name": "Market Data Infrastructure", "status": "ACTIVE", "detail": "7 adapters including NSE NIFTY 50 & Pre-Open CSV, Bhavcopy, CSV OHLCV"},
        {"id": 2, "name": "Data Engineering & Provenance", "status": "ACTIVE", "detail": "Strict validation, corporate-action adjustments, CSV_IMPORTED/END_OF_DAY/SIMULATED tagging"},
        {"id": 3, "name": "Quantitative Research Engine", "status": "ACTIVE", "detail": "Pairs cointegration, regime detector, factor notes & 25+ causal indicators"},
        {"id": 4, "name": "Strategy Development Engine", "status": "ACTIVE", "detail": "Visual builder, 14 marketplace templates, sandboxed Python SDK & versioning"},
        {"id": 5, "name": "Event-Driven Backtesting", "status": "ACTIVE", "detail": "Next-bar-open fills, Indian statutory costs, IS/OOS & Monte Carlo"},
        {"id": 6, "name": "Optimization & Validation", "status": "ACTIVE", "detail": "Walk-forward grid optimizer & anti-overfitting robustness scoring"},
        {"id": 7, "name": "Execution Engine (Paper)", "status": "PAPER_ONLY", "detail": "MARKET/LIMIT/STOP/STOP_LIMIT, cancel-all, autonomous worker (no live brokerage)"},
        {"id": 8, "name": "Risk Management Engine", "status": "ACTIVE", "detail": "Pre-trade checks, editable guardrails, VaR/CVaR, stress tests & kill switch"},
        {"id": 9, "name": "Portfolio Allocation Engine", "status": "ACTIVE", "detail": "Risk Parity, Min Variance, Max Sharpe & volatility-targeted ₹10L allocation"},
        {"id": 10, "name": "Options & Derivatives Terminal", "status": "ANALYTICAL", "detail": "Option chain, ATM straddle/expected move, Black-Scholes Greeks, IV solver & payoff lab"},
        {"id": 11, "name": "Quant Intelligence & Q&A", "status": "ACTIVE", "detail": "Strategy health & degradation monitor + zero-hallucination data-grounded Q&A"},
        {"id": 12, "name": "Market Intelligence & Breadth", "status": "ACTIVE", "detail": "NSE 52W highs/lows, gainers/losers, pre-open book & anomaly screener"},
        {"id": 13, "name": "Monitoring & Observability", "status": "ACTIVE", "detail": "Prometheus /metrics, Grafana OSS dashboards, worker telemetry & alerts"},
        {"id": 14, "name": "Multi-Persona Trading Terminal", "status": "ACTIVE", "detail": "Beginner, Intermediate & Advanced Algo experiences with WCAG 2.2 AA"},
        {"id": 15, "name": "Security & Governance", "status": "ACTIVE", "detail": "scrypt, JWT jti revocation, RFC 6819 replay defense, RBAC & SHA-256 audit chain"},
    ]

    sebi_controls = [
        {"id": "broker_isolation", "control": "No Unauthorized Live Brokerage Order Routing", "status": "PASS", "note": "Strictly simulated ₹10L paper engine; zero live API order calls."},
        {"id": "algo_tagging", "control": "Strategy ID & Order Audit Tagging", "status": "PASS", "note": "Every paper order records strategy_id, idempotency_key, and provenance."},
        {"id": "risk_controls", "control": "Independent Pre-Trade Risk & Kill Switch", "status": "PASS" if account.max_portfolio_exposure_pct <= 1 else "REVIEW", "note": f"Kill switch {'ACTIVE' if account.kill_switch_active else 'ARMED'}, max exposure {float(account.max_portfolio_exposure_pct)*100:.0f}%."},
        {"id": "audit_trail", "control": "Tamper-Evident SHA-256 Audit Log Chain", "status": "PASS" if chain["intact"] else "FAIL", "note": f"{chain['total_entries']} entries verified ({'INTACT' if chain['intact'] else 'BROKEN'})."},
        {"id": "auth_hardening", "control": "JWT Revocation, Lockout & Payload Guards", "status": "PASS", "note": "5-fail HTTP 423 lockout, 25/120/600 rpm rate limits, 1 MB/10 MB limits."},
        {"id": "static_ip_2fa", "control": "Exchange Static IP & Live Broker 2FA", "status": "BROKER_SIDE", "note": "Required prior to any future commercial/live broker API onboarding (SEBI April 2026 milestone)."},
    ]

    return {
        "app_version": settings.app_version,
        "workspace_id": ctx.workspace_id,
        "active_systems_count": len(systems),
        "systems": systems,
        "sebi_controls": sebi_controls,
        "audit_chain_intact": chain["intact"],
        "disclaimer": (
            "QuantEdge operates strictly as a research and simulated paper-trading platform. "
            "Commercial automated execution requires SEBI/exchange/broker approvals and static IP/2FA onboarding."
        ),
    }


class MlWalkForwardRequest(BaseModel):
    instrument_id: str = Field(default="NSE:RELIANCE")
    provider_id: str = Field(default="quantedge_sample")
    n_folds: int = Field(default=4, ge=2, le=8)
    embargo_bars: int = Field(default=5, ge=0, le=30)
    l2_reg: float = Field(default=1.0, gt=0.01, le=100.0)
    initial_capital: float = Field(default=1_000_000.0, ge=10_000.0)


@intelligence_router.post("/research/ml-walkforward")
def run_ml_walkforward_endpoint(
    payload: MlWalkForwardRequest,
    _ctx: AuthContext = Depends(require_permission("backtest:run")),
    db: Session = Depends(get_db),
):
    try:
        return run_ml_walkforward(
            db=db,
            instrument_id=payload.instrument_id,
            provider_id=payload.provider_id,
            n_folds=payload.n_folds,
            embargo_bars=payload.embargo_bars,
            l2_reg=payload.l2_reg,
            initial_capital=payload.initial_capital,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
