"""Transactional financial accounting ledger for the ₹10,00,000 paper trading account."""

from decimal import Decimal
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.accounting.costs import CostBreakdown, q2
from app.core.config import get_settings
from app.models.entities import LedgerEntryModel, PaperAccountModel, PaperPositionModel, WorkspaceModel

DEFAULT_ACCOUNT_ID = "QE-PAPER-INR-001"


def get_or_create_default_account(
    db: Session,
    account_id: str = DEFAULT_ACCOUNT_ID,
    name: str | None = None,
) -> PaperAccountModel:
    account = db.get(PaperAccountModel, account_id)
    if account is not None:
        return account

    settings = get_settings()
    initial = q2(settings.initial_paper_capital_inr)
    account = PaperAccountModel(
        id=account_id,
        name=name or "QuantEdge India Paper Account",
        account_type="SIMULATED_PAPER",
        currency="INR",
        timezone="Asia/Kolkata",
        initial_capital=initial,
        available_cash=initial,
        reserved_capital=Decimal("0.00"),
        realized_pnl=Decimal("0.00"),
        total_trading_costs=Decimal("0.00"),
        peak_equity=initial,
        risk_per_trade_pct=Decimal("0.0050"),
        daily_loss_limit_inr=Decimal("10000.00"),
        max_open_positions=10,
        max_portfolio_exposure_pct=Decimal("0.7000"),
        kill_switch_active=False,
    )
    db.add(account)
    db.flush()

    db.add(
        LedgerEntryModel(
            account_id=account.id,
            entry_type="INITIAL_DEPOSIT",
            reference_id=account.id,
            cash_delta=initial,
            realized_pnl_delta=Decimal("0.00"),
            cost_delta=Decimal("0.00"),
            cash_balance_after=initial,
            note="Initial simulated paper trading capital (₹10,00,000)",
        )
    )
    db.commit()
    db.refresh(account)
    return account


def get_workspace_account(db: Session, workspace_id: str | None = None) -> PaperAccountModel:
    """Resolve the isolated simulated paper account belonging to a workspace."""
    if not workspace_id:
        return get_or_create_default_account(db, account_id=DEFAULT_ACCOUNT_ID)
    ws = db.get(WorkspaceModel, workspace_id)
    if ws is None:
        return get_or_create_default_account(db, account_id=DEFAULT_ACCOUNT_ID)
    acct_id = ws.default_account_id or DEFAULT_ACCOUNT_ID
    return get_or_create_default_account(
        db,
        account_id=acct_id,
        name=f"QuantEdge Paper Account ({ws.name})",
    )


def record_buy_fill(
    db: Session,
    account: PaperAccountModel,
    instrument_id: str,
    symbol: str,
    exchange: str,
    quantity: int,
    fill_price: Decimal,
    costs: CostBreakdown,
    reference_id: str,
    strategy_id: str | None = None,
) -> tuple[PaperPositionModel, Decimal]:
    """
    Record a BUY fill in the accounting ledger and update weighted-average entry price.
    Costs are deducted from cash and tracked in total_trading_costs (never double-counted).
    """
    notional = q2(Decimal(quantity) * fill_price)
    total_debit = q2(notional + costs.total)
    if account.available_cash < total_debit:
        raise ValueError(
            f"Insufficient available cash: required ₹{total_debit}, available ₹{account.available_cash}"
        )

    pos = db.scalar(
        select(PaperPositionModel).where(
            PaperPositionModel.account_id == account.id,
            PaperPositionModel.instrument_id == instrument_id,
        )
    )
    if pos is None:
        pos = PaperPositionModel(
            account_id=account.id,
            instrument_id=instrument_id,
            symbol=symbol,
            exchange=exchange,
            quantity=quantity,
            avg_entry_price=fill_price,
            last_price=fill_price,
            realized_pnl=Decimal("0.00"),
            strategy_id=strategy_id,
        )
        db.add(pos)
    else:
        total_qty = pos.quantity + quantity
        weighted_cost = (Decimal(pos.quantity) * pos.avg_entry_price) + (Decimal(quantity) * fill_price)
        pos.quantity = total_qty
        pos.avg_entry_price = (weighted_cost / Decimal(total_qty)).quantize(Decimal("0.0001"))
        pos.last_price = fill_price
        if strategy_id:
            pos.strategy_id = strategy_id

    account.available_cash = q2(account.available_cash - total_debit)
    account.total_trading_costs = q2(account.total_trading_costs + costs.total)

    db.add(
        LedgerEntryModel(
            account_id=account.id,
            entry_type="BUY_FILL",
            reference_id=reference_id,
            symbol=symbol,
            cash_delta=-total_debit,
            realized_pnl_delta=Decimal("0.00"),
            cost_delta=costs.total,
            cash_balance_after=account.available_cash,
            cost_breakdown=costs.to_dict(),
            note=f"Simulated BUY {quantity} {symbol} @ ₹{fill_price} (costs ₹{costs.total})",
        )
    )
    db.flush()
    return pos, Decimal("0.00")


def record_sell_fill(
    db: Session,
    account: PaperAccountModel,
    instrument_id: str,
    symbol: str,
    quantity: int,
    fill_price: Decimal,
    costs: CostBreakdown,
    reference_id: str,
) -> tuple[PaperPositionModel | None, Decimal]:
    """
    Record a SELL fill against an existing long position.
    Gross realized P&L = (fill_price - avg_entry_price) * quantity.
    Trading costs are recorded separately in total_trading_costs so that:
      Total Equity == Initial Capital + Realized P&L (gross) + Unrealized P&L - Total Trading Costs
    preventing any double counting of costs or P&L.
    """
    pos = db.scalar(
        select(PaperPositionModel).where(
            PaperPositionModel.account_id == account.id,
            PaperPositionModel.instrument_id == instrument_id,
        )
    )
    if pos is None or pos.quantity < quantity:
        held = pos.quantity if pos else 0
        raise ValueError(f"Insufficient position in {symbol}: held {held}, sell requested {quantity}")

    notional = q2(Decimal(quantity) * fill_price)
    net_credit = q2(notional - costs.total)
    gross_realized = q2((fill_price - pos.avg_entry_price) * Decimal(quantity))

    account.available_cash = q2(account.available_cash + net_credit)
    account.realized_pnl = q2(account.realized_pnl + gross_realized)
    account.total_trading_costs = q2(account.total_trading_costs + costs.total)

    pos.quantity -= quantity
    pos.last_price = fill_price
    pos.realized_pnl = q2(pos.realized_pnl + gross_realized)

    if pos.quantity == 0:
        db.delete(pos)
        pos_out = None
    else:
        pos_out = pos

    db.add(
        LedgerEntryModel(
            account_id=account.id,
            entry_type="SELL_FILL",
            reference_id=reference_id,
            symbol=symbol,
            cash_delta=net_credit,
            realized_pnl_delta=gross_realized,
            cost_delta=costs.total,
            cash_balance_after=account.available_cash,
            cost_breakdown=costs.to_dict(),
            note=f"Simulated SELL {quantity} {symbol} @ ₹{fill_price} (gross P&L ₹{gross_realized}, costs ₹{costs.total})",
        )
    )
    db.flush()
    return pos_out, gross_realized


def compute_account_snapshot(db: Session, account: PaperAccountModel) -> dict:
    """Compute exact portfolio valuation and reconcile against the accounting ledger."""
    positions = list(
        db.scalars(
            select(PaperPositionModel).where(
                PaperPositionModel.account_id == account.id,
                PaperPositionModel.quantity > 0,
            )
        )
    )

    invested_capital = q2(sum((Decimal(p.quantity) * p.avg_entry_price for p in positions), Decimal("0.00")))
    market_value = q2(sum((Decimal(p.quantity) * p.last_price for p in positions), Decimal("0.00")))
    unrealized_pnl = q2(market_value - invested_capital)
    total_equity = q2(account.available_cash + account.reserved_capital + market_value)

    if total_equity > account.peak_equity:
        account.peak_equity = total_equity
        db.flush()

    drawdown_pct = (
        float((total_equity - account.peak_equity) / account.peak_equity)
        if account.peak_equity > 0
        else 0.0
    )

    # Ledger reconciliation check
    ledger_rows = list(
        db.scalars(select(LedgerEntryModel).where(LedgerEntryModel.account_id == account.id))
    )
    ledger_cash = q2(sum((row.cash_delta for row in ledger_rows), Decimal("0.00")))
    ledger_realized = q2(sum((row.realized_pnl_delta for row in ledger_rows), Decimal("0.00")))
    ledger_costs = q2(sum((row.cost_delta for row in ledger_rows), Decimal("0.00")))

    expected_equity = q2(
        account.initial_capital + account.realized_pnl + unrealized_pnl - account.total_trading_costs
    )
    equity_discrepancy = q2(total_equity - expected_equity)
    cash_discrepancy = q2((account.available_cash + account.reserved_capital) - ledger_cash)
    reconciled = abs(equity_discrepancy) <= Decimal("0.05") and abs(cash_discrepancy) <= Decimal("0.05")

    return {
        "account_id": account.id,
        "name": account.name,
        "account_type": account.account_type,
        "currency": account.currency,
        "timezone": account.timezone,
        "initial_capital": float(account.initial_capital),
        "available_cash": float(account.available_cash),
        "reserved_capital": float(account.reserved_capital),
        "invested_capital": float(invested_capital),
        "market_value": float(market_value),
        "realized_pnl": float(account.realized_pnl),
        "unrealized_pnl": float(unrealized_pnl),
        "total_trading_costs": float(account.total_trading_costs),
        "net_pnl": float(q2(account.realized_pnl + unrealized_pnl - account.total_trading_costs)),
        "total_equity": float(total_equity),
        "total_return_pct": float((total_equity - account.initial_capital) / account.initial_capital),
        "drawdown_pct": drawdown_pct,
        "open_positions_count": len(positions),
        "exposure_pct": float(market_value / total_equity) if total_equity > 0 else 0.0,
        "risk_limits": {
            "risk_per_trade_pct": float(account.risk_per_trade_pct),
            "daily_loss_limit_inr": float(account.daily_loss_limit_inr),
            "max_open_positions": account.max_open_positions,
            "max_portfolio_exposure_pct": float(account.max_portfolio_exposure_pct),
            "kill_switch_active": account.kill_switch_active,
        },
        "reconciliation": {
            "reconciled": reconciled,
            "ledger_entries_count": len(ledger_rows),
            "ledger_cash_sum": float(ledger_cash),
            "ledger_realized_sum": float(ledger_realized),
            "ledger_costs_sum": float(ledger_costs),
            "expected_equity": float(expected_equity),
            "equity_discrepancy_inr": float(equity_discrepancy),
            "cash_discrepancy_inr": float(cash_discrepancy),
        },
    }
