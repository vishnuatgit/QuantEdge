"""
Simulated Paper Trading Engine (INR, NSE/BSE Cash Equities).

Safety & Integrity Guarantees:
  - NEVER calls any live brokerage order-placement endpoint.
  - Enforces pre-trade risk checks (kill switch, daily loss limit, max positions,
    max exposure, available cash) before every fill.
  - Prevents duplicate execution via idempotency keys.
  - Rejects impossible fill prices (e.g., negative prices or fills outside valid bounds).
  - Records every fill atomically through the financial accounting ledger.
"""

from decimal import Decimal
import uuid
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.accounting.costs import calculate_equity_costs, q2
from app.accounting.ledger import (
    DEFAULT_ACCOUNT_ID,
    compute_account_snapshot,
    get_or_create_default_account,
    record_buy_fill,
    record_sell_fill,
)
from app.backtesting.engine import bars_to_dataframe
from app.market_data.exchange_calendar import assert_session_open
from app.market_data.registry import fetch_historical_bars, get_provider
from app.models.entities import (
    InstrumentModel,
    PaperExecutionModel,
    PaperOrderModel,
    PaperPositionModel,
    StrategyModel,
)
from app.risk.manager import validate_pre_trade_risk
from app.strategies.engine import generate_signals

VALID_ORDER_TYPES = {"MARKET", "LIMIT", "STOP", "STOP_LIMIT"}
VALID_SIDES = {"BUY", "SELL"}


def _get_reference_price(
    db: Session, instrument_id: str, provider_id: str = "quantedge_sample"
) -> tuple[Decimal, str]:
    """Fetch reference market price + its data_source_type from the selected provider."""
    if provider_id in {"csv_imported", "eod_bhavcopy"}:
        bars = fetch_historical_bars(db, provider_id, instrument_id, timeframe="1d")
        return bars[-1].close, bars[-1].data_source_type.value
    provider = get_provider(provider_id)
    quotes = provider.get_quotes([instrument_id])
    if not quotes:
        raise ValueError(f"No quote available for {instrument_id} from provider '{provider_id}'.")
    return quotes[0].last_price, quotes[0].data_source_type.value


def place_paper_order(
    db: Session,
    instrument_id: str,
    side: str,
    order_type: str,
    quantity: int,
    limit_price: Decimal | None = None,
    stop_price: Decimal | None = None,
    strategy_id: str | None = None,
    idempotency_key: str | None = None,
    slippage_bps: Decimal = Decimal("4.0"),
    partial_fill_ratio: float = 1.0,
    provider_id: str = "quantedge_sample",
    account_id: str | None = None,
    enforce_market_hours: bool = False,
) -> PaperOrderModel:
    """Place and (when immediately marketable) simulate-fill a paper order."""
    account = get_or_create_default_account(db, account_id=account_id or DEFAULT_ACCOUNT_ID)

    # Duplicate-order protection
    if idempotency_key:
        existing = db.scalar(
            select(PaperOrderModel).where(PaperOrderModel.idempotency_key == idempotency_key)
        )
        if existing is not None:
            return existing

    side_u = side.upper()
    otype_u = order_type.upper()
    if side_u not in VALID_SIDES:
        raise ValueError(f"Invalid side '{side}'. Must be BUY or SELL.")
    if otype_u not in VALID_ORDER_TYPES:
        raise ValueError(f"Invalid order_type '{order_type}'. Must be one of {sorted(VALID_ORDER_TYPES)}.")

    inst = db.get(InstrumentModel, instrument_id)
    if inst is None:
        raise ValueError(f"Unknown instrument '{instrument_id}'.")
    if inst.instrument_type != "EQUITY":
        raise ValueError(
            f"Paper execution currently supports cash EQUITY instruments only (got '{inst.instrument_type}')."
        )

    if otype_u in {"LIMIT", "STOP_LIMIT"} and (limit_price is None or limit_price <= 0):
        raise ValueError(f"{otype_u} order requires a strictly positive limit_price.")
    if otype_u in {"STOP", "STOP_LIMIT"} and (stop_price is None or stop_price <= 0):
        raise ValueError(f"{otype_u} order requires a strictly positive stop_price.")

    ref_price, source_type = _get_reference_price(db, instrument_id, provider_id=provider_id)

    # Guard against impossible prices (> 20% outside reference price circuit band)
    if limit_price is not None:
        if limit_price < ref_price * Decimal("0.80") or limit_price > ref_price * Decimal("1.20"):
            raise ValueError(
                f"Limit price ₹{limit_price} falls outside ±20% simulated price circuit band around ₹{ref_price}."
            )
    if stop_price is not None:
        if stop_price < ref_price * Decimal("0.80") or stop_price > ref_price * Decimal("1.20"):
            raise ValueError(
                f"Stop price ₹{stop_price} falls outside ±20% simulated price circuit band around ₹{ref_price}."
            )

    order_id = f"ORD-{uuid.uuid4().hex[:10].upper()}"
    if enforce_market_hours:
        try:
            assert_session_open()
        except ValueError as exc:
            rejected = PaperOrderModel(
                id=order_id,
                account_id=account.id,
                instrument_id=inst.id,
                symbol=inst.symbol,
                exchange=inst.exchange,
                side=side_u,
                order_type=otype_u,
                quantity=quantity,
                filled_quantity=0,
                limit_price=limit_price,
                stop_price=stop_price,
                status="REJECTED",
                rejection_reason=str(exc),
                strategy_id=strategy_id,
                idempotency_key=idempotency_key,
                data_source_type=source_type,
            )
            db.add(rejected)
            db.commit()
            db.refresh(rejected)
            return rejected

    if otype_u in {"LIMIT", "STOP_LIMIT"} and limit_price:
        est_price = limit_price
    elif otype_u == "STOP" and stop_price:
        est_price = stop_price
    else:
        est_price = ref_price
    est_costs = calculate_equity_costs(Decimal(quantity) * est_price, side=side_u, exchange=inst.exchange)

    # Pre-trade risk check
    try:
        validate_pre_trade_risk(
            db=db,
            account=account,
            instrument_id=inst.id,
            side=side_u,
            quantity=quantity,
            reference_price=est_price,
            estimated_cost=est_costs.total,
        )
    except Exception as exc:
        rejected = PaperOrderModel(
            id=order_id,
            account_id=account.id,
            instrument_id=inst.id,
            symbol=inst.symbol,
            exchange=inst.exchange,
            side=side_u,
            order_type=otype_u,
            quantity=quantity,
            filled_quantity=0,
            limit_price=limit_price,
            stop_price=stop_price,
            status="REJECTED",
            rejection_reason=str(exc),
            strategy_id=strategy_id,
            idempotency_key=idempotency_key,
            data_source_type=source_type,
        )
        db.add(rejected)
        db.commit()
        db.refresh(rejected)
        return rejected

    # Determine if immediately marketable under realistic fill rules
    slip = slippage_bps / Decimal("10000")
    marketable = False
    fill_price = ref_price

    if otype_u == "MARKET":
        marketable = True
        fill_price = (
            (ref_price * (Decimal("1") + slip)).quantize(Decimal("0.05"))
            if side_u == "BUY"
            else (ref_price * (Decimal("1") - slip)).quantize(Decimal("0.05"))
        )
    elif otype_u == "LIMIT" and limit_price is not None:
        if side_u == "BUY" and limit_price >= ref_price:
            marketable = True
            fill_price = min(limit_price, ref_price)
        elif side_u == "SELL" and limit_price <= ref_price:
            marketable = True
            fill_price = max(limit_price, ref_price)
    elif otype_u == "STOP" and stop_price is not None:
        if (side_u == "BUY" and ref_price >= stop_price) or (side_u == "SELL" and ref_price <= stop_price):
            marketable = True
            fill_price = ref_price
    elif otype_u == "STOP_LIMIT" and stop_price is not None and limit_price is not None:
        stop_hit = (side_u == "BUY" and ref_price >= stop_price) or (
            side_u == "SELL" and ref_price <= stop_price
        )
        limit_ok = (side_u == "BUY" and ref_price <= limit_price) or (
            side_u == "SELL" and ref_price >= limit_price
        )
        if stop_hit and limit_ok:
            marketable = True
            fill_price = min(limit_price, ref_price) if side_u == "BUY" else max(limit_price, ref_price)

    order = PaperOrderModel(
        id=order_id,
        account_id=account.id,
        instrument_id=inst.id,
        symbol=inst.symbol,
        exchange=inst.exchange,
        side=side_u,
        order_type=otype_u,
        quantity=quantity,
        filled_quantity=0,
        limit_price=limit_price,
        stop_price=stop_price,
        status="OPEN",
        strategy_id=strategy_id,
        idempotency_key=idempotency_key,
        data_source_type=source_type,
    )
    db.add(order)
    db.flush()

    if marketable:
        fill_qty = max(1, min(quantity, int(round(quantity * max(0.1, min(1.0, partial_fill_ratio))))))
        costs = calculate_equity_costs(Decimal(fill_qty) * fill_price, side=side_u, exchange=inst.exchange)
        exec_id = f"EXE-{uuid.uuid4().hex[:10].upper()}"

        if side_u == "BUY":
            pos, realized = record_buy_fill(
                db=db,
                account=account,
                instrument_id=inst.id,
                symbol=inst.symbol,
                exchange=inst.exchange,
                quantity=fill_qty,
                fill_price=fill_price,
                costs=costs,
                reference_id=exec_id,
                strategy_id=strategy_id,
            )
            # Mark-to-market at prevailing quote (before slippage) rather than frozen fill price
            pos.last_price = ref_price
        else:
            pos, realized = record_sell_fill(
                db=db,
                account=account,
                instrument_id=inst.id,
                symbol=inst.symbol,
                quantity=fill_qty,
                fill_price=fill_price,
                costs=costs,
                reference_id=exec_id,
            )
            if pos is not None:
                pos.last_price = ref_price

        order.filled_quantity = fill_qty
        order.avg_fill_price = fill_price
        order.status = "FILLED" if fill_qty == quantity else "PARTIALLY_FILLED"

        actual_slip_bps = (
            ((fill_price - ref_price) / ref_price) * Decimal("10000")
            if ref_price > 0
            else Decimal("0")
        )
        db.add(
            PaperExecutionModel(
                id=exec_id,
                order_id=order.id,
                account_id=account.id,
                instrument_id=inst.id,
                symbol=inst.symbol,
                side=side_u,
                quantity=fill_qty,
                fill_price=fill_price,
                reference_price=ref_price,
                slippage_bps=q2(actual_slip_bps),
                total_cost=costs.total,
                cost_breakdown=costs.to_dict(),
                realized_pnl=realized,
                strategy_id=strategy_id,
            )
        )

    db.commit()
    db.refresh(order)
    return order


def modify_paper_order(
    db: Session,
    order_id: str,
    quantity: int | None = None,
    limit_price: Decimal | None = None,
    stop_price: Decimal | None = None,
    account_id: str | None = None,
) -> PaperOrderModel:
    order = db.get(PaperOrderModel, order_id)
    if order is None:
        raise ValueError(f"Order '{order_id}' not found.")
    if account_id is not None and order.account_id != account_id:
        raise ValueError("Order does not belong to this workspace account.")
    if order.status not in {"OPEN", "PARTIALLY_FILLED"}:
        raise ValueError(f"Cannot modify order in terminal status '{order.status}'.")
    if quantity is not None:
        if quantity <= order.filled_quantity:
            raise ValueError("New quantity must be greater than already filled quantity.")
        order.quantity = quantity
    if limit_price is not None or stop_price is not None:
        if limit_price is not None and limit_price <= 0:
            raise ValueError("limit_price must be strictly positive.")
        if stop_price is not None and stop_price <= 0:
            raise ValueError("stop_price must be strictly positive.")
        ref_price, _ = _get_reference_price(db, order.instrument_id)
        if limit_price is not None:
            if limit_price < ref_price * Decimal("0.80") or limit_price > ref_price * Decimal("1.20"):
                raise ValueError(
                    f"Limit price ₹{limit_price} falls outside ±20% simulated price circuit band around ₹{ref_price}."
                )
        if stop_price is not None:
            if stop_price < ref_price * Decimal("0.80") or stop_price > ref_price * Decimal("1.20"):
                raise ValueError(
                    f"Stop price ₹{stop_price} falls outside ±20% simulated price circuit band around ₹{ref_price}."
                )
    if limit_price is not None:
        order.limit_price = limit_price
    if stop_price is not None:
        order.stop_price = stop_price
    db.commit()
    db.refresh(order)
    return order


def cancel_paper_order(
    db: Session,
    order_id: str,
    account_id: str | None = None,
) -> PaperOrderModel:
    order = db.get(PaperOrderModel, order_id)
    if order is None:
        raise ValueError(f"Order '{order_id}' not found.")
    if account_id is not None and order.account_id != account_id:
        raise ValueError("Order does not belong to this workspace account.")
    if order.status not in {"OPEN", "PARTIALLY_FILLED"}:
        raise ValueError(f"Cannot cancel order in status '{order.status}'.")
    order.status = "CANCELLED"
    db.commit()
    db.refresh(order)
    return order


def cancel_all_open_orders(
    db: Session,
    account_id: str,
) -> list[str]:
    """Cancel every OPEN or PARTIALLY_FILLED order for the given account."""
    rows = list(
        db.scalars(
            select(PaperOrderModel).where(
                PaperOrderModel.account_id == account_id,
                PaperOrderModel.status.in_(["OPEN", "PARTIALLY_FILLED"]),
            )
        )
    )
    cancelled_ids: list[str] = []
    for order in rows:
        order.status = "CANCELLED"
        cancelled_ids.append(order.id)
    if cancelled_ids:
        db.commit()
    return cancelled_ids


def match_open_orders_and_revalue(
    db: Session,
    account_id: str,
    provider_id: str = "quantedge_sample",
    price_overrides: dict[str, float] | None = None,
    shock_bps: float = 0.0,
) -> dict:
    """
    Mark open positions to current/override market prices and evaluate OPEN
    LIMIT / STOP / STOP_LIMIT orders against those prices on the workspace account.
    """
    account = get_or_create_default_account(db, account_id=account_id)
    overrides = price_overrides or {}
    shock_mult = Decimal("1") + (Decimal(str(shock_bps)) / Decimal("10000"))

    def _quote_for(instrument_id: str) -> tuple[Decimal, str]:
        if instrument_id in overrides:
            return Decimal(str(overrides[instrument_id])).quantize(Decimal("0.05")), "SIMULATED"
        try:
            base_price, src = _get_reference_price(db, instrument_id, provider_id=provider_id)
        except Exception:
            if provider_id == "nse_market_watch":
                base_price, src = _get_reference_price(db, instrument_id, provider_id="quantedge_sample")
            else:
                raise
        if shock_bps != 0.0:
            base_price = (base_price * shock_mult).quantize(Decimal("0.05"))
        return base_price, src

    # 1. Mark-to-market all open positions
    positions = list(
        db.scalars(
            select(PaperPositionModel).where(
                PaperPositionModel.account_id == account.id,
                PaperPositionModel.quantity > 0,
            )
        )
    )
    revalued_count = 0
    for pos in positions:
        try:
            ref_p, _ = _quote_for(pos.instrument_id)
            if ref_p > 0:
                pos.last_price = ref_p
                revalued_count += 1
        except Exception:
            continue
    db.flush()

    # 2. Match OPEN LIMIT / STOP / STOP_LIMIT orders
    open_orders = list(
        db.scalars(
            select(PaperOrderModel)
            .where(
                PaperOrderModel.account_id == account.id,
                PaperOrderModel.status.in_(["OPEN", "PARTIALLY_FILLED"]),
            )
            .order_by(PaperOrderModel.created_at.asc())
        )
    )
    matched: list[dict] = []
    remaining_open = 0

    for order in open_orders:
        rem_qty = order.quantity - order.filled_quantity
        if rem_qty <= 0:
            continue
        try:
            ref_price, _ = _quote_for(order.instrument_id)
        except Exception:
            remaining_open += 1
            continue

        triggered = False
        fill_price = ref_price
        otype = order.order_type.upper()
        side_u = order.side.upper()

        if otype == "LIMIT" and order.limit_price is not None:
            if side_u == "BUY" and ref_price <= order.limit_price:
                triggered = True
                fill_price = min(order.limit_price, ref_price)
            elif side_u == "SELL" and ref_price >= order.limit_price:
                triggered = True
                fill_price = max(order.limit_price, ref_price)
        elif otype == "STOP" and order.stop_price is not None:
            if (side_u == "BUY" and ref_price >= order.stop_price) or (
                side_u == "SELL" and ref_price <= order.stop_price
            ):
                triggered = True
                fill_price = ref_price
        elif otype == "STOP_LIMIT" and order.stop_price is not None and order.limit_price is not None:
            stop_hit = (side_u == "BUY" and ref_price >= order.stop_price) or (
                side_u == "SELL" and ref_price <= order.stop_price
            )
            limit_ok = (side_u == "BUY" and ref_price <= order.limit_price) or (
                side_u == "SELL" and ref_price >= order.limit_price
            )
            if stop_hit and limit_ok:
                triggered = True
                fill_price = min(order.limit_price, ref_price) if side_u == "BUY" else max(order.limit_price, ref_price)

        if not triggered:
            remaining_open += 1
            continue

        costs = calculate_equity_costs(Decimal(rem_qty) * fill_price, side=side_u, exchange=order.exchange)
        try:
            validate_pre_trade_risk(
                db=db,
                account=account,
                instrument_id=order.instrument_id,
                side=side_u,
                quantity=rem_qty,
                reference_price=fill_price,
                estimated_cost=costs.total,
            )
            exec_id = f"EXE-{uuid.uuid4().hex[:10].upper()}"
            if side_u == "BUY":
                pos, realized = record_buy_fill(
                    db=db,
                    account=account,
                    instrument_id=order.instrument_id,
                    symbol=order.symbol,
                    exchange=order.exchange,
                    quantity=rem_qty,
                    fill_price=fill_price,
                    costs=costs,
                    reference_id=exec_id,
                    strategy_id=order.strategy_id,
                )
                pos.last_price = ref_price
            else:
                pos, realized = record_sell_fill(
                    db=db,
                    account=account,
                    instrument_id=order.instrument_id,
                    symbol=order.symbol,
                    quantity=rem_qty,
                    fill_price=fill_price,
                    costs=costs,
                    reference_id=exec_id,
                )
                if pos is not None:
                    pos.last_price = ref_price

            prev_filled = order.filled_quantity
            total_filled = prev_filled + rem_qty
            if order.avg_fill_price is not None and prev_filled > 0:
                order.avg_fill_price = (
                    (order.avg_fill_price * Decimal(prev_filled) + fill_price * Decimal(rem_qty))
                    / Decimal(total_filled)
                ).quantize(Decimal("0.0001"))
            else:
                order.avg_fill_price = fill_price
            order.filled_quantity = total_filled
            order.status = "FILLED"

            actual_slip_bps = (
                ((fill_price - ref_price) / ref_price) * Decimal("10000")
                if ref_price > 0
                else Decimal("0")
            )
            db.add(
                PaperExecutionModel(
                    id=exec_id,
                    order_id=order.id,
                    account_id=account.id,
                    instrument_id=order.instrument_id,
                    symbol=order.symbol,
                    side=side_u,
                    quantity=rem_qty,
                    fill_price=fill_price,
                    reference_price=ref_price,
                    slippage_bps=q2(actual_slip_bps),
                    total_cost=costs.total,
                    cost_breakdown=costs.to_dict(),
                    realized_pnl=realized,
                    strategy_id=order.strategy_id,
                )
            )
            matched.append(
                {
                    "order_id": order.id,
                    "symbol": order.symbol,
                    "side": side_u,
                    "quantity": rem_qty,
                    "fill_price": float(fill_price),
                    "status": "FILLED",
                }
            )
        except Exception as exc:
            if order.status == "PARTIALLY_FILLED":
                order.rejection_reason = str(exc)
                status_out = "PARTIALLY_FILLED"
            else:
                order.status = "REJECTED"
                order.rejection_reason = str(exc)
                status_out = "REJECTED"
            matched.append(
                {
                    "order_id": order.id,
                    "symbol": order.symbol,
                    "side": side_u,
                    "quantity": rem_qty,
                    "status": status_out,
                    "rejection_reason": str(exc),
                }
            )

    db.commit()
    db.refresh(account)
    return {
        "account_id": account.id,
        "positions_revalued": revalued_count,
        "matched_orders": matched,
        "remaining_open_orders": remaining_open,
        "account": compute_account_snapshot(db, account),
    }


def evaluate_deployed_strategies(
    db: Session,
    provider_id: str = "quantedge_sample",
    account_id: str | None = None,
    workspace_id: str | None = None,
) -> dict:
    """
    Evaluate all strategies currently in `paper_trading` lifecycle status against
    the latest available bars and route valid BUY/SELL signals through the paper engine.
    """
    account = get_or_create_default_account(db, account_id=account_id or DEFAULT_ACCOUNT_ID)
    if account.kill_switch_active:
        return {"executed_orders": [], "message": "Kill switch active — strategy evaluation skipped."}

    stmt = select(StrategyModel).where(StrategyModel.lifecycle_status == "paper_trading")
    if workspace_id:
        stmt = stmt.where(StrategyModel.workspace_id.in_([workspace_id, "global"]))
    active_strategies = list(db.scalars(stmt))
    executed_orders: list[dict] = []

    for stg in active_strategies:
        for iid in stg.universe:
            try:
                bars = fetch_historical_bars(db, provider_id, iid, timeframe=stg.timeframe)
                if len(bars) < 35:
                    continue
                df = bars_to_dataframe(bars)
                signals = generate_signals(stg.strategy_key, df, stg.parameters)
                # Inspect the most recent non-zero signal in the last 3 bars
                recent_sig = int(signals.iloc[-1])
                if recent_sig == 0:
                    for back in (2, 3):
                        if len(signals) >= back and int(signals.iloc[-back]) != 0:
                            recent_sig = int(signals.iloc[-back])
                            break
                if recent_sig == 0:
                    continue

                pos = db.scalar(
                    select(PaperPositionModel).where(
                        PaperPositionModel.account_id == account.id,
                        PaperPositionModel.instrument_id == iid,
                        PaperPositionModel.quantity > 0,
                    )
                )
                last_price = bars[-1].close
                snap = compute_account_snapshot(db, account)

                if recent_sig == 1 and pos is None:
                    # Size position conservatively: 0.5% risk or max 10% of equity per trade
                    risk_budget = Decimal(str(snap["total_equity"])) * stg.risk_per_trade_pct
                    stop_dist = max(last_price * stg.stop_loss_pct, Decimal("1.0"))
                    qty = max(1, min(int(risk_budget // stop_dist), int((Decimal(str(snap["total_equity"])) * Decimal("0.10")) // last_price)))
                    idem = f"stg-cycle-{account.id}-{stg.id}-{iid}-{bars[-1].timestamp.date().isoformat()}-BUY"
                    order = place_paper_order(
                        db=db,
                        instrument_id=iid,
                        side="BUY",
                        order_type="MARKET",
                        quantity=qty,
                        strategy_id=stg.id,
                        idempotency_key=idem,
                        provider_id=provider_id,
                        account_id=account.id,
                    )
                    executed_orders.append({"order_id": order.id, "symbol": order.symbol, "side": "BUY", "status": order.status, "strategy_id": stg.id})
                elif recent_sig == -1 and pos is not None:
                    idem = f"stg-cycle-{account.id}-{stg.id}-{iid}-{bars[-1].timestamp.date().isoformat()}-SELL"
                    order = place_paper_order(
                        db=db,
                        instrument_id=iid,
                        side="SELL",
                        order_type="MARKET",
                        quantity=pos.quantity,
                        strategy_id=stg.id,
                        idempotency_key=idem,
                        provider_id=provider_id,
                        account_id=account.id,
                    )
                    executed_orders.append({"order_id": order.id, "symbol": order.symbol, "side": "SELL", "status": order.status, "strategy_id": stg.id})
            except Exception:
                continue

    return {
        "evaluated_strategies": len(active_strategies),
        "executed_orders": executed_orders,
    }
