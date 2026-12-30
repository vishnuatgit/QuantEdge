"""Pre-trade risk enforcement and portfolio-level risk analytics (INR)."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal
import math
import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.accounting.ledger import compute_account_snapshot
from app.market_data.registry import fetch_historical_bars
from app.models.entities import LedgerEntryModel, PaperAccountModel, PaperPositionModel

RISK_FREE_RATE_INDIA = 0.065
IST = timezone(timedelta(hours=5, minutes=30))


class RiskCheckFailedError(ValueError):
    """Raised when a simulated order violates pre-trade risk controls."""


def _to_ist_date_str(ts: datetime) -> str:
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=timezone.utc)
    return ts.astimezone(IST).date().isoformat()


def compute_today_realized_loss(db: Session, account_id: str) -> Decimal:
    today_str = datetime.now(IST).date().isoformat()
    entries = list(
        db.scalars(
            select(LedgerEntryModel).where(LedgerEntryModel.account_id == account_id)
        )
    )
    today_net = sum(
        (
            e.realized_pnl_delta - e.cost_delta
            for e in entries
            if _to_ist_date_str(e.timestamp) == today_str
        ),
        Decimal("0.00"),
    )
    return abs(today_net) if today_net < 0 else Decimal("0.00")


def validate_pre_trade_risk(
    db: Session,
    account: PaperAccountModel,
    instrument_id: str,
    side: str,
    quantity: int,
    reference_price: Decimal,
    estimated_cost: Decimal,
    stop_loss_pct: Decimal = Decimal("0.03"),
) -> dict:
    """
    Enforce operational and portfolio risk limits BEFORE simulated order execution.
    Returns trade-level risk metrics if approved; raises RiskCheckFailedError otherwise.
    """
    if account.kill_switch_active:
        raise RiskCheckFailedError(
            "Emergency Kill Switch is ACTIVE — all simulated order routing is halted."
        )

    if quantity <= 0:
        raise RiskCheckFailedError("Order quantity must be a positive integer.")

    if reference_price <= 0:
        raise RiskCheckFailedError("Reference price must be strictly positive.")

    snapshot = compute_account_snapshot(db, account)
    total_equity = Decimal(str(snapshot["total_equity"]))
    order_notional = Decimal(quantity) * reference_price
    side_u = side.upper()

    # Operational: Daily loss threshold check
    today_loss = compute_today_realized_loss(db, account.id)
    if side_u == "BUY" and today_loss >= account.daily_loss_limit_inr:
        raise RiskCheckFailedError(
            f"Daily loss limit breached (₹{today_loss:.2f} >= ₹{account.daily_loss_limit_inr:.2f})."
        )

    if side_u == "BUY":
        # Cash check
        required_cash = order_notional + estimated_cost
        if required_cash > account.available_cash:
            raise RiskCheckFailedError(
                f"Insufficient available cash: need ₹{required_cash:.2f}, have ₹{account.available_cash:.2f}."
            )

        # Max open positions check
        existing_pos = db.scalar(
            select(PaperPositionModel).where(
                PaperPositionModel.account_id == account.id,
                PaperPositionModel.instrument_id == instrument_id,
                PaperPositionModel.quantity > 0,
            )
        )
        if existing_pos is None and snapshot["open_positions_count"] >= account.max_open_positions:
            raise RiskCheckFailedError(
                f"Max open positions limit reached ({account.max_open_positions})."
            )

        # Max portfolio exposure check
        projected_mv = Decimal(str(snapshot["market_value"])) + order_notional
        projected_exposure = projected_mv / total_equity if total_equity > 0 else Decimal("1")
        if projected_exposure > account.max_portfolio_exposure_pct:
            raise RiskCheckFailedError(
                f"Portfolio exposure limit exceeded: projected {projected_exposure*100:.1f}% > "
                f"limit {account.max_portfolio_exposure_pct*100:.1f}%."
            )
    elif side_u == "SELL":
        existing_pos = db.scalar(
            select(PaperPositionModel).where(
                PaperPositionModel.account_id == account.id,
                PaperPositionModel.instrument_id == instrument_id,
            )
        )
        held = int(existing_pos.quantity) if existing_pos else 0
        if held < quantity:
            raise RiskCheckFailedError(
                f"Insufficient position in {instrument_id}: held {held}, sell requested {quantity}."
            )

    stop_distance = reference_price * stop_loss_pct
    trade_risk_inr = stop_distance * Decimal(quantity)
    risk_pct = float(trade_risk_inr / total_equity) if total_equity > 0 else 0.0

    return {
        "approved": True,
        "order_notional_inr": float(order_notional),
        "estimated_cost_inr": float(estimated_cost),
        "stop_distance_inr": float(stop_distance),
        "estimated_risk_inr": float(trade_risk_inr),
        "estimated_risk_pct": round(risk_pct, 6),
        "daily_loss_used_inr": float(today_loss),
    }


def compute_portfolio_risk_analytics(
    db: Session,
    account: PaperAccountModel,
    provider_id: str = "quantedge_sample",
) -> dict:
    """Compute real portfolio-level risk analytics from open positions & historical bars."""
    snapshot = compute_account_snapshot(db, account)
    positions = list(
        db.scalars(
            select(PaperPositionModel).where(
                PaperPositionModel.account_id == account.id,
                PaperPositionModel.quantity > 0,
            )
        )
    )
    total_equity = max(snapshot["total_equity"], 1.0)

    # Concentration
    weights = sorted(
        [(p.symbol, (float(p.quantity) * float(p.last_price)) / total_equity) for p in positions],
        key=lambda x: x[1],
        reverse=True,
    )
    hhi = sum(w * w for _, w in weights)
    top3 = sum(w for _, w in weights[:3])

    # Historical returns matrix across open positions (or top 5 NSE equities if flat)
    symbols_for_corr = [p.instrument_id for p in positions[:8]]
    if len(symbols_for_corr) < 2:
        symbols_for_corr = ["NSE:RELIANCE", "NSE:HDFCBANK", "NSE:ICICIBANK", "NSE:INFY", "NSE:TCS"]

    ret_series: dict[str, np.ndarray] = {}
    for iid in symbols_for_corr:
        try:
            bars = fetch_historical_bars(db, provider_id, iid, timeframe="1d")
            closes = np.array([float(b.close) for b in bars[-180:]], dtype=float)
            if len(closes) >= 20:
                ret_series[iid] = np.diff(closes) / closes[:-1]
        except Exception:
            continue

    # Portfolio weighted return stream (if open positions exist)
    ann_vol = 0.0
    sharpe = 0.0
    var_95 = 0.0
    cvar_95 = 0.0
    max_dd = snapshot["drawdown_pct"]

    if positions and ret_series:
        min_len = min(len(v) for v in ret_series.values())
        port_rets = np.zeros(min_len, dtype=float)
        for p in positions:
            arr = ret_series.get(p.instrument_id)
            if arr is not None:
                w = (float(p.quantity) * float(p.last_price)) / total_equity
                port_rets += w * arr[-min_len:]
        if np.any(port_rets != 0):
            ann_vol = float(np.std(port_rets, ddof=1) * math.sqrt(252.0))
            mean_ann = float(np.mean(port_rets) * 252.0)
            sharpe = (mean_ann - RISK_FREE_RATE_INDIA) / ann_vol if ann_vol > 1e-9 else 0.0
            sorted_r = np.sort(port_rets)
            idx95 = max(0, int(0.05 * len(sorted_r)))
            var_95 = float(-sorted_r[idx95])
            cvar_95 = float(-np.mean(sorted_r[: max(1, idx95 + 1)]))
            cum = np.cumprod(1.0 + port_rets)
            peaks = np.maximum.accumulate(cum)
            max_dd = min(max_dd, float(np.min((cum / peaks) - 1.0)))

    # Correlation matrix
    corr_ids = list(ret_series.keys())
    corr_labels = [iid.split(":")[-1] for iid in corr_ids]
    corr_matrix: list[list[float]] = []
    if len(corr_ids) >= 2:
        min_len = min(len(ret_series[iid]) for iid in corr_ids)
        mat = np.vstack([ret_series[iid][-min_len:] for iid in corr_ids])
        c = np.corrcoef(mat)
        corr_matrix = [[round(float(val), 3) for val in row] for row in c]

    # Portfolio stress-test shock scenarios across current open market value
    current_mv = float(snapshot["market_value"])
    peak_eq = max(float(account.peak_equity), total_equity, 1.0)
    stress_specs = [
        ("NIFTY -5% Flash Dip", -0.05),
        ("Broad Market -10% Shock", -0.10),
        ("Severe -15% Tail Drawdown", -0.15),
        ("Momentum +5% Upside", 0.05),
    ]
    stress_tests = []
    for label, shock in stress_specs:
        pnl_impact = round(current_mv * shock, 2)
        post_eq = round(total_equity + pnl_impact, 2)
        post_dd = round(min(0.0, (post_eq / peak_eq) - 1.0), 6)
        stress_tests.append(
            {
                "scenario": label,
                "shock_pct": shock,
                "pnl_impact_inr": pnl_impact,
                "post_shock_equity_inr": post_eq,
                "post_shock_drawdown_pct": post_dd,
            }
        )

    return {
        "account_id": account.id,
        "currency": account.currency,
        "exposure_pct": round(snapshot["exposure_pct"], 4),
        "concentration_hhi": round(hhi, 4),
        "top3_weight_pct": round(top3, 4),
        "annualized_volatility": round(ann_vol, 6),
        "max_drawdown": round(max_dd, 6),
        "sharpe_ratio": round(sharpe, 4),
        "daily_var_95_pct": round(var_95, 6),
        "daily_var_95_inr": round(var_95 * total_equity, 2),
        "daily_cvar_95_pct": round(cvar_95, 6),
        "daily_cvar_95_inr": round(cvar_95 * total_equity, 2),
        "positions_concentration": [
            {"symbol": sym, "weight_pct": round(w, 4)} for sym, w in weights
        ],
        "correlation": {
            "symbols": corr_labels,
            "matrix": corr_matrix,
        },
        "stress_tests": stress_tests,
        "risk_limits": snapshot["risk_limits"],
    }
