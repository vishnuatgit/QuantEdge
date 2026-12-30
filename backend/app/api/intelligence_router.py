"""QuantEdge v2.0.0 Intelligence, Portfolio Optimizer & Compliance Readiness API."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.accounting.ledger import compute_account_snapshot, get_workspace_account
from app.backtesting.ml_walkforward import run_ml_walkforward
from app.core.config import get_settings
from app.core.database import get_db
from app.iam.rbac import AuthContext, require_permission, verify_audit_log_chain
from app.intelligence.engine import (
    answer_quant_question,
    compute_market_regime,
    compute_quant_screener,
    compute_strategy_health,
    compute_trade_signals,
    recommend_strategies_for_instrument,
)
from app.models.entities import PaperPositionModel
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


@intelligence_router.get("/intelligence/recommend-strategies")
def get_strategy_recommendations(
    instrument_id: str = Query(default="NSE:RELIANCE"),
    provider_id: str = Query(default="quantedge_sample"),
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
    db: Session = Depends(get_db),
):
    """Rank & explain why each core strategy fits this instrument and current market regime."""
    return recommend_strategies_for_instrument(
        db=db, instrument_id=instrument_id, provider_id=provider_id
    )


@intelligence_router.get("/intelligence/trade-signals")
def get_trade_signals(
    provider_id: str = Query(default="quantedge_sample"),
    ctx: AuthContext = Depends(require_permission("market_data:read")),
    db: Session = Depends(get_db),
):
    """Return portfolio-aware BUY / HOLD / SELL quantitative signals with INR stop/target & reasons."""
    return compute_trade_signals(db=db, workspace_id=ctx.workspace_id, provider_id=provider_id)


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


# ---------------------- Portfolio What-If Stress Test Simulator ----------------------


_NSE_BETA_SECTOR: dict[str, tuple[str, float]] = {
    "RELIANCE": ("Energy", 1.05),
    "HDFCBANK": ("Banking", 1.12),
    "ICICIBANK": ("Banking", 1.18),
    "SBIN": ("Banking", 1.30),
    "KOTAKBANK": ("Banking", 1.08),
    "AXISBANK": ("Banking", 1.24),
    "BAJFINANCE": ("NBFC", 1.35),
    "INFY": ("IT", 0.92),
    "TCS": ("IT", 0.85),
    "WIPRO": ("IT", 0.95),
    "HCLTECH": ("IT", 0.90),
    "BHARTIARTL": ("Telecom", 0.88),
    "LT": ("Infrastructure", 1.15),
    "TATAMOTORS": ("Auto", 1.40),
    "MARUTI": ("Auto", 1.12),
    "SUNPHARMA": ("Pharma", 0.72),
    "ITC": ("FMCG", 0.68),
    "HINDUNILVR": ("FMCG", 0.62),
}

_STRESS_PRESETS: dict[str, dict] = {
    "nifty_crash_5": {
        "label": "NIFTY -5% Correction",
        "market_shock_pct": -5.0,
        "sector_shocks": {},
        "description": "Routine 5% pullback across NIFTY 50 scaled by holding beta.",
    },
    "black_swan_10": {
        "label": "Black Swan -10%",
        "market_shock_pct": -10.0,
        "sector_shocks": {"Banking": -2.5, "NBFC": -3.0},
        "description": "Sharp macro selloff with amplified financial-sector drawdown.",
    },
    "tail_crash_20": {
        "label": "Tail Crash -20%",
        "market_shock_pct": -20.0,
        "sector_shocks": {"Banking": -4.0, "Auto": -4.0, "NBFC": -5.0},
        "description": "Severe liquidity crisis stress event testing portfolio survival.",
    },
    "banking_shock_8": {
        "label": "Banking Shock -8%",
        "market_shock_pct": -1.5,
        "sector_shocks": {"Banking": -8.0, "NBFC": -7.0},
        "description": "Rate/credit shock concentrated in Indian banks & NBFCs.",
    },
    "it_shock_7": {
        "label": "IT Selloff -7%",
        "market_shock_pct": -1.0,
        "sector_shocks": {"IT": -7.0},
        "description": "Global tech slowdown impacting NSE IT services exporters.",
    },
    "rally_6": {
        "label": "Bull Breakout +6%",
        "market_shock_pct": 6.0,
        "sector_shocks": {"Banking": 1.5, "IT": 1.0},
        "description": "Strong institutional inflow breakout across benchmark leaders.",
    },
    "vol_spike": {
        "label": "2× Volatility Spike",
        "market_shock_pct": -7.5,
        "sector_shocks": {"Auto": -3.0, "NBFC": -3.5, "Infrastructure": -2.0},
        "description": "India VIX doubling scenario with high-beta dispersion.",
    },
}


class PortfolioStressRequest(BaseModel):
    scenario: str = Field(default="black_swan_10")
    market_shock_pct: float | None = Field(default=None, ge=-40.0, le=30.0)
    sector_shocks: dict[str, float] = Field(default_factory=dict)


def _eval_stress_scenario(
    positions: list[PaperPositionModel],
    current_equity: float,
    cash: float,
    max_dd_limit_pct: float,
    max_daily_limit_pct: float,
    scenario_key: str,
    label: str,
    market_shock_pct: float,
    sector_shocks: dict[str, float],
) -> dict:
    impacts: list[dict] = []
    total_pnl_impact = 0.0
    total_shocked_mv = 0.0

    for pos in positions:
        sym = pos.symbol.upper().strip()
        sector, beta = _NSE_BETA_SECTOR.get(sym, ("Other", 1.0))
        extra_sector = float(sector_shocks.get(sector, 0.0))
        eff_shock_pct = max(-60.0, min(50.0, (market_shock_pct * beta) + extra_sector))
        last_price = float(pos.last_price)
        mv = round(last_price * pos.quantity, 2)
        shocked_price = round(last_price * (1.0 + eff_shock_pct / 100.0), 2)
        shocked_mv = round(shocked_price * pos.quantity, 2)
        pnl_impact = round(shocked_mv - mv, 2)
        total_pnl_impact += pnl_impact
        total_shocked_mv += shocked_mv
        impacts.append(
            {
                "symbol": sym,
                "instrument_id": pos.instrument_id,
                "sector": sector,
                "beta": beta,
                "quantity": pos.quantity,
                "current_price": round(last_price, 2),
                "shocked_price": shocked_price,
                "effective_shock_pct": round(eff_shock_pct, 2),
                "current_value": round(mv, 2),
                "shocked_value": shocked_mv,
                "pnl_impact": pnl_impact,
            }
        )

    projected_equity = round(cash + total_shocked_mv, 2)
    portfolio_impact_pct = round(
        (total_pnl_impact / current_equity) * 100.0 if current_equity > 0 else 0.0, 2
    )
    implied_drawdown_pct = round(max(0.0, -portfolio_impact_pct), 2)
    breaches: list[str] = []
    if implied_drawdown_pct > max_daily_limit_pct:
        breaches.append(
            f"Daily loss limit breached ({implied_drawdown_pct:.2f}% > {max_daily_limit_pct:.2f}% max)."
        )
    if implied_drawdown_pct > max_dd_limit_pct:
        breaches.append(
            f"Max drawdown limit breached ({implied_drawdown_pct:.2f}% > {max_dd_limit_pct:.2f}% max)."
        )
    return {
        "scenario": scenario_key,
        "label": label,
        "market_shock_pct": round(market_shock_pct, 2),
        "current_equity": round(current_equity, 2),
        "projected_equity": projected_equity,
        "total_pnl_impact": round(total_pnl_impact, 2),
        "portfolio_impact_pct": portfolio_impact_pct,
        "implied_drawdown_pct": implied_drawdown_pct,
        "status": "BREACH" if breaches else "PASS",
        "risk_breaches": breaches,
        "holdings": sorted(impacts, key=lambda r: r["pnl_impact"]),
    }


@intelligence_router.post("/portfolio/stress-test")
def run_portfolio_stress_test(
    payload: PortfolioStressRequest,
    ctx: AuthContext = Depends(require_permission("portfolio:read")),
    db: Session = Depends(get_db),
):
    """Simulate beta-adjusted & sector-specific market shocks against actual paper holdings."""
    account = get_workspace_account(db, ctx.workspace_id)
    snap = compute_account_snapshot(db, account)
    positions = list(
        db.scalars(
            select(PaperPositionModel).where(
                PaperPositionModel.account_id == account.id,
                PaperPositionModel.quantity > 0,
            )
        )
    )
    current_equity = float(snap["total_equity"])
    cash = float(snap["available_cash"]) + float(snap["reserved_capital"])
    daily_limit_inr = float(account.daily_loss_limit_inr)
    max_daily_pct = round((daily_limit_inr / current_equity) * 100.0, 2) if current_equity > 0 else 1.0
    max_dd_pct = round(max(10.0, max_daily_pct * 5.0), 2)

    if payload.scenario in _STRESS_PRESETS and payload.market_shock_pct is None:
        preset = _STRESS_PRESETS[payload.scenario]
        label = preset["label"]
        mkt_shock = float(preset["market_shock_pct"])
        sec_shocks = {**preset["sector_shocks"], **payload.sector_shocks}
    else:
        mkt_shock = float(payload.market_shock_pct if payload.market_shock_pct is not None else -5.0)
        label = f"Custom Shock ({mkt_shock:+.1f}%)"
        sec_shocks = dict(payload.sector_shocks)

    active = _eval_stress_scenario(
        positions,
        current_equity,
        cash,
        max_dd_pct,
        max_daily_pct,
        payload.scenario,
        label,
        mkt_shock,
        sec_shocks,
    )

    matrix_keys = ["nifty_crash_5", "black_swan_10", "tail_crash_20", "banking_shock_8", "rally_6"]
    preset_matrix = []
    for k in matrix_keys:
        pr = _STRESS_PRESETS[k]
        ev = _eval_stress_scenario(
            positions,
            current_equity,
            cash,
            max_dd_pct,
            max_daily_pct,
            k,
            pr["label"],
            float(pr["market_shock_pct"]),
            dict(pr["sector_shocks"]),
        )
        preset_matrix.append(
            {
                "scenario": ev["scenario"],
                "label": ev["label"],
                "market_shock_pct": ev["market_shock_pct"],
                "projected_equity": ev["projected_equity"],
                "total_pnl_impact": ev["total_pnl_impact"],
                "portfolio_impact_pct": ev["portfolio_impact_pct"],
                "status": ev["status"],
            }
        )

    return {
        **active,
        "risk_limits": {
            "max_daily_loss_pct": max_daily_pct,
            "max_drawdown_pct": max_dd_pct,
        },
        "cash_buffer": round(cash, 2),
        "cash_buffer_pct": round((cash / current_equity) * 100.0 if current_equity > 0 else 100.0, 1),
        "preset_matrix": preset_matrix,
        "note": (
            "Analytical beta-adjusted stress estimate (₹ INR). "
            "Seed or open paper positions to inspect holding-level shock sensitivity."
        ),
    }
