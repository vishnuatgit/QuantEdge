"""Configurable, date-aware Indian equity transaction cost calculator (INR)."""

from dataclasses import dataclass
from datetime import date
from decimal import Decimal, ROUND_HALF_UP

TWO_DP = Decimal("0.01")


def q2(value: Decimal) -> Decimal:
    return value.quantize(TWO_DP, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class IndianCostSchedule:
    """
    Configurable statutory & brokerage assumptions for NSE/BSE cash equities.
    Defaults reflect illustrative discount-brokerage delivery/intraday schedules;
    all rates are configurable and date-aware.
    """

    effective_from: date = date(2024, 10, 1)
    brokerage_pct: Decimal = Decimal("0.0003")  # 0.03% capped at ₹20 per order
    brokerage_cap_inr: Decimal = Decimal("20.00")
    stt_delivery_pct: Decimal = Decimal("0.0010")  # 0.1% on buy & sell for delivery
    stt_intraday_sell_pct: Decimal = Decimal("0.00025")  # 0.025% on sell side
    exchange_txn_nse_pct: Decimal = Decimal("0.0000297")  # NSE cash txn charge
    exchange_txn_bse_pct: Decimal = Decimal("0.0000375")  # BSE cash txn charge
    sebi_turnover_pct: Decimal = Decimal("0.000001")  # ₹10 per crore
    gst_pct: Decimal = Decimal("0.18")  # 18% on brokerage + exchange + SEBI
    stamp_duty_buy_pct: Decimal = Decimal("0.00015")  # 0.015% on buy side (delivery)
    stamp_duty_intraday_buy_pct: Decimal = Decimal("0.00003")  # 0.003% on buy side (intraday)


@dataclass(frozen=True)
class CostBreakdown:
    brokerage: Decimal
    stt: Decimal
    exchange_txn: Decimal
    sebi_fee: Decimal
    gst: Decimal
    stamp_duty: Decimal
    total: Decimal

    def to_dict(self) -> dict[str, float]:
        return {
            "brokerage": float(self.brokerage),
            "stt": float(self.stt),
            "exchange_txn": float(self.exchange_txn),
            "sebi_fee": float(self.sebi_fee),
            "gst": float(self.gst),
            "stamp_duty": float(self.stamp_duty),
            "total": float(self.total),
        }


DEFAULT_COST_SCHEDULE = IndianCostSchedule()


def calculate_equity_costs(
    notional: Decimal,
    side: str,
    exchange: str = "NSE",
    intraday: bool = False,
    schedule: IndianCostSchedule = DEFAULT_COST_SCHEDULE,
) -> CostBreakdown:
    """Compute itemized Indian equity transaction costs in INR with 2-dp rounding."""
    notional = abs(Decimal(notional))
    side_u = side.upper()
    ex_u = exchange.upper()

    raw_brokerage = notional * schedule.brokerage_pct
    brokerage = q2(min(raw_brokerage, schedule.brokerage_cap_inr))

    if intraday:
        stt = q2(notional * schedule.stt_intraday_sell_pct) if side_u == "SELL" else Decimal("0.00")
    else:
        stt = q2(notional * schedule.stt_delivery_pct)

    ex_rate = schedule.exchange_txn_bse_pct if ex_u == "BSE" else schedule.exchange_txn_nse_pct
    exchange_txn = q2(notional * ex_rate)
    sebi_fee = q2(notional * schedule.sebi_turnover_pct)
    gst = q2((brokerage + exchange_txn + sebi_fee) * schedule.gst_pct)
    stamp_rate = schedule.stamp_duty_intraday_buy_pct if intraday else schedule.stamp_duty_buy_pct
    stamp_duty = q2(notional * stamp_rate) if side_u == "BUY" else Decimal("0.00")

    total = q2(brokerage + stt + exchange_txn + sebi_fee + gst + stamp_duty)
    return CostBreakdown(
        brokerage=brokerage,
        stt=stt,
        exchange_txn=exchange_txn,
        sebi_fee=sebi_fee,
        gst=gst,
        stamp_duty=stamp_duty,
        total=total,
    )
