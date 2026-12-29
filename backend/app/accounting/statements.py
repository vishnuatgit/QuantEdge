"""Free, zero-dependency CSV statement renderers for paper-account ledger & executions."""

import csv
from decimal import Decimal
import io

from app.models.entities import LedgerEntryModel, PaperAccountModel, PaperExecutionModel

_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _safe_csv_text(value: str | None) -> str:
    """Neutralize spreadsheet formula injection on untrusted free-text columns only."""
    if value is None:
        return ""
    text = str(value)
    if text and text[0] in _FORMULA_PREFIXES:
        return "'" + text
    return text


def _fmt_dec(value: Decimal | float | int | None, places: int = 2) -> str:
    if value is None:
        return ""
    return f"{Decimal(str(value)):.{places}f}"


def _fmt_cost(breakdown: dict | None, key: str) -> str:
    if not breakdown or key not in breakdown or breakdown[key] is None:
        return "0.00"
    try:
        return f"{Decimal(str(breakdown[key])):.2f}"
    except Exception:
        return "0.00"


def render_ledger_statement_csv(
    account: PaperAccountModel,
    entries: list[LedgerEntryModel],
) -> str:
    """Render an immutable INR paper-account ledger statement as RFC 4180 CSV."""
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(
        [
            "entry_id",
            "timestamp_utc",
            "account_id",
            "entry_type",
            "reference_id",
            "symbol",
            "cash_delta_inr",
            "realized_pnl_delta_inr",
            "cost_delta_inr",
            "cash_balance_after_inr",
            "brokerage_inr",
            "stt_inr",
            "exchange_txn_inr",
            "sebi_inr",
            "gst_inr",
            "stamp_duty_inr",
            "note",
        ]
    )
    for e in entries:
        cb = e.cost_breakdown or {}
        writer.writerow(
            [
                e.id,
                e.timestamp.isoformat() if e.timestamp else "",
                _safe_csv_text(account.id),
                _safe_csv_text(e.entry_type),
                _safe_csv_text(e.reference_id),
                _safe_csv_text(e.symbol),
                _fmt_dec(e.cash_delta, 2),
                _fmt_dec(e.realized_pnl_delta, 2),
                _fmt_dec(e.cost_delta, 2),
                _fmt_dec(e.cash_balance_after, 2),
                _fmt_cost(cb, "brokerage"),
                _fmt_cost(cb, "stt"),
                _fmt_cost(cb, "exchange_txn"),
                _fmt_cost(cb, "sebi"),
                _fmt_cost(cb, "gst"),
                _fmt_cost(cb, "stamp_duty"),
                _safe_csv_text(e.note),
            ]
        )
    return buf.getvalue()


def render_executions_statement_csv(
    account: PaperAccountModel,
    executions: list[PaperExecutionModel],
) -> str:
    """Render simulated paper trade executions as RFC 4180 CSV."""
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(
        [
            "execution_id",
            "executed_at_utc",
            "account_id",
            "order_id",
            "instrument_id",
            "symbol",
            "side",
            "quantity",
            "fill_price_inr",
            "reference_price_inr",
            "slippage_bps",
            "total_cost_inr",
            "realized_pnl_inr",
            "strategy_id",
        ]
    )
    for ex in executions:
        writer.writerow(
            [
                _safe_csv_text(ex.id),
                ex.executed_at.isoformat() if ex.executed_at else "",
                _safe_csv_text(account.id),
                _safe_csv_text(ex.order_id),
                _safe_csv_text(ex.instrument_id),
                _safe_csv_text(ex.symbol),
                _safe_csv_text(ex.side),
                ex.quantity,
                _fmt_dec(ex.fill_price, 4),
                _fmt_dec(ex.reference_price, 4),
                _fmt_dec(ex.slippage_bps, 2),
                _fmt_dec(ex.total_cost, 2),
                _fmt_dec(ex.realized_pnl, 2),
                _safe_csv_text(ex.strategy_id),
            ]
        )
    return buf.getvalue()
