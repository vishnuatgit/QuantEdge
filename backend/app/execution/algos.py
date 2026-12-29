"""Execution Algos Simulator (TWAP / VWAP / ICEBERG) for simulated paper trading."""

from __future__ import annotations

from decimal import Decimal
import math
from typing import Any
import uuid

from sqlalchemy.orm import Session

from app.execution.paper_engine import _get_reference_price, place_paper_order

VALID_ALGOS = {"TWAP", "VWAP", "ICEBERG"}


def _distribute_int_by_weights(total: int, weights: list[float]) -> list[int]:
    w_sum = sum(weights)
    if w_sum <= 0:
        weights = [1.0] * len(weights)
        w_sum = float(len(weights))
    raw = [(total * w) / w_sum for w in weights]
    floors = [int(math.floor(x)) for x in raw]
    remainder = total - sum(floors)
    order = sorted(range(len(raw)), key=lambda i: raw[i] - floors[i], reverse=True)
    for idx in order[:remainder]:
        floors[idx] += 1
    return floors


def _vwap_u_curve_weights(slices: int) -> list[float]:
    if slices == 2:
        return [1.35, 1.30]
    weights: list[float] = []
    for i in range(slices):
        x = (i / (slices - 1)) * 2.0 - 1.0  # -1..+1
        # NSE U-shaped intraday liquidity curve (higher at open/close, lower midday)
        weights.append(0.85 + 0.50 * (x * x))
    return weights


def plan_execution_algo(
    instrument_id: str,
    side: str,
    total_quantity: int,
    reference_price: float,
    algo_type: str = "TWAP",
    slices: int = 5,
    duration_minutes: int = 30,
    display_qty: int | None = None,
) -> dict[str, Any]:
    """Compute child-order slicing schedule and estimated market-impact slippage savings."""
    algo = algo_type.upper()
    if algo not in VALID_ALGOS:
        raise ValueError(f"Unsupported algo_type '{algo_type}'. Must be TWAP, VWAP, or ICEBERG.")
    side_u = side.upper()
    if side_u not in {"BUY", "SELL"}:
        raise ValueError("side must be BUY or SELL.")
    if total_quantity < 2:
        raise ValueError("total_quantity must be at least 2 shares for algo slicing.")
    n_slices = max(2, min(12, int(slices)))
    dur = max(1, min(375, int(duration_minutes)))
    ref = max(0.05, float(reference_price))

    if algo == "TWAP":
        qtys = _distribute_int_by_weights(total_quantity, [1.0] * n_slices)
    elif algo == "VWAP":
        qtys = _distribute_int_by_weights(total_quantity, _vwap_u_curve_weights(n_slices))
    else:  # ICEBERG
        chunk = max(1, int(display_qty)) if display_qty else max(1, total_quantity // n_slices)
        qtys = []
        rem = total_quantity
        while rem > 0 and len(qtys) < 11:
            take = min(chunk, rem)
            qtys.append(take)
            rem -= take
        if rem > 0:
            qtys.append(rem)
        qtys = [q for q in qtys if q > 0]

    # Remove any 0-share slices if total_quantity < n_slices
    qtys = [q for q in qtys if q > 0]
    actual_slices = len(qtys)
    step_min = dur / max(1, actual_slices - 1) if actual_slices > 1 else 0.0

    schedule: list[dict[str, Any]] = []
    for idx, qty in enumerate(qtys):
        schedule.append(
            {
                "slice_no": idx + 1,
                "offset_minutes": round(idx * step_min, 1),
                "quantity": qty,
                "weight_pct": round((qty / total_quantity) * 100.0, 2),
                "notional_inr": round(qty * ref, 2),
            }
        )

    naive_bps = round(4.0 + 0.12 * math.sqrt(total_quantity), 2)
    max_slice = max(qtys) if qtys else total_quantity
    sliced_bps = round(4.0 + 0.12 * math.sqrt(max_slice), 2)
    savings_bps = round(max(0.0, naive_bps - sliced_bps), 2)
    total_notional = round(total_quantity * ref, 2)
    savings_inr = round(total_notional * (savings_bps / 10000.0), 2)

    return {
        "algo_id": f"ALG-{uuid.uuid4().hex[:8].upper()}",
        "instrument_id": instrument_id,
        "side": side_u,
        "algo_type": algo,
        "total_quantity": total_quantity,
        "slices_count": actual_slices,
        "duration_minutes": dur,
        "reference_price": round(ref, 2),
        "total_notional_inr": total_notional,
        "naive_slippage_bps": naive_bps,
        "sliced_slippage_bps": sliced_bps,
        "estimated_savings_bps": savings_bps,
        "estimated_savings_inr": savings_inr,
        "schedule": schedule,
    }


def execute_algo_slices(
    db: Session,
    account_id: str,
    instrument_id: str,
    side: str,
    algo_type: str,
    total_quantity: int,
    slices: int = 5,
    duration_minutes: int = 30,
    provider_id: str = "nse_market_watch",
    display_qty: int | None = None,
) -> dict[str, Any]:
    """Execute planned child orders sequentially through the simulated paper engine & risk checks."""
    ref_price, _src = _get_reference_price(db, instrument_id, provider_id=provider_id)
    plan = plan_execution_algo(
        instrument_id=instrument_id,
        side=side,
        total_quantity=total_quantity,
        reference_price=float(ref_price),
        algo_type=algo_type,
        slices=slices,
        duration_minutes=duration_minutes,
        display_qty=display_qty,
    )

    child_orders: list[dict[str, Any]] = []
    filled_qty = 0
    weighted_px = 0.0
    rejected = 0
    slip_dec = Decimal(str(plan["sliced_slippage_bps"]))

    for item in plan["schedule"]:
        order = place_paper_order(
            db=db,
            instrument_id=instrument_id,
            side=side,
            order_type="MARKET",
            quantity=item["quantity"],
            strategy_id=f"algo:{plan['algo_type'].lower()}",
            slippage_bps=slip_dec,
            provider_id=provider_id,
            account_id=account_id,
        )
        fill_px = float(order.avg_fill_price) if order.avg_fill_price is not None else None
        child_orders.append(
            {
                "slice_no": item["slice_no"],
                "order_id": order.id,
                "quantity": order.quantity,
                "filled_quantity": order.filled_quantity,
                "avg_fill_price": fill_px,
                "status": order.status,
                "rejection_reason": order.rejection_reason,
            }
        )
        if order.status == "REJECTED":
            rejected += 1
            break
        if order.filled_quantity > 0 and fill_px is not None:
            filled_qty += order.filled_quantity
            weighted_px += order.filled_quantity * fill_px

    avg_px = round(weighted_px / filled_qty, 2) if filled_qty > 0 else None
    return {
        "plan": plan,
        "executed_slices": len(child_orders) - rejected,
        "rejected_slices": rejected,
        "total_filled_quantity": filled_qty,
        "avg_execution_price": avg_px,
        "child_orders": child_orders,
    }
