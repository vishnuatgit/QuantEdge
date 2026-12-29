"""Reusable backward split & bonus corporate-action adjuster for Indian equities."""

from dataclasses import dataclass
from decimal import Decimal


@dataclass(frozen=True)
class CorporateAction:
    symbol: str
    ex_date: str  # YYYY-MM-DD
    ratio_divisor: float  # Prices strictly prior to ex_date are divided by this; volumes multiplied
    action_type: str  # SPLIT, BONUS, SPLIT_BONUS
    description: str

    def to_dict(self) -> dict:
        return {
            "symbol": self.symbol,
            "ex_date": self.ex_date,
            "ratio_divisor": self.ratio_divisor,
            "action_type": self.action_type,
            "description": self.description,
        }


VERIFIED_NSE_CORPORATE_ACTIONS: dict[str, list[CorporateAction]] = {
    "RELIANCE": [
        CorporateAction("RELIANCE", "2017-09-07", 2.0, "BONUS", "1:1 bonus issue"),
        CorporateAction("RELIANCE", "2024-10-28", 2.0, "BONUS", "1:1 bonus issue"),
    ],
    "HDFCBANK": [
        CorporateAction("HDFCBANK", "2019-09-19", 2.0, "SPLIT", "2:1 face value split (₹2 to ₹1)"),
    ],
    "INFY": [
        CorporateAction("INFY", "2018-09-04", 2.0, "BONUS", "1:1 bonus issue"),
    ],
    "TCS": [
        CorporateAction("TCS", "2018-05-31", 2.0, "BONUS", "1:1 bonus issue"),
    ],
    "ITC": [
        CorporateAction("ITC", "2016-07-01", 1.5, "BONUS", "1:2 bonus issue"),
    ],
    "LT": [
        CorporateAction("LT", "2017-07-13", 1.5, "BONUS", "1:2 bonus issue"),
    ],
    "WIPRO": [
        CorporateAction("WIPRO", "2017-06-13", 2.0, "BONUS", "1:1 bonus issue"),
        CorporateAction("WIPRO", "2019-03-06", 4.0 / 3.0, "BONUS", "1:3 bonus issue"),
    ],
    "BAJFINANCE": [
        CorporateAction("BAJFINANCE", "2016-09-08", 10.0, "SPLIT_BONUS", "5:1 split + 1:1 bonus"),
    ],
    "ICICIBANK": [
        CorporateAction("ICICIBANK", "2017-06-20", 1.1, "BONUS", "1:10 bonus issue"),
    ],
    "SBIN": [
        CorporateAction("SBIN", "2014-11-20", 10.0, "SPLIT", "10:1 face value split (₹10 to ₹1)"),
    ],
}


def get_corporate_actions_for_symbol(symbol: str) -> list[CorporateAction]:
    """Return verified split/bonus corporate actions for an NSE symbol (uppercase)."""
    return list(VERIFIED_NSE_CORPORATE_ACTIONS.get(symbol.strip().upper(), []))


def list_all_corporate_actions(symbol: str | None = None) -> list[dict]:
    """Return corporate action records as JSON-serializable dicts, optionally filtered by symbol."""
    if symbol:
        actions = get_corporate_actions_for_symbol(symbol)
        return [a.to_dict() for a in sorted(actions, key=lambda x: x.ex_date)]
    all_actions: list[CorporateAction] = []
    for sym_actions in VERIFIED_NSE_CORPORATE_ACTIONS.values():
        all_actions.extend(sym_actions)
    all_actions.sort(key=lambda x: (x.symbol, x.ex_date))
    return [a.to_dict() for a in all_actions]


def cumulative_adjustment_factor(
    symbol: str,
    bar_date: str,
    actions: list[CorporateAction] | None = None,
) -> float:
    """Compute cumulative backward adjustment factor for a bar strictly before ex-dates."""
    d_str = bar_date[:10]
    applicable = actions if actions is not None else get_corporate_actions_for_symbol(symbol)
    factor = 1.0
    for act in applicable:
        if d_str < act.ex_date:
            factor *= act.ratio_divisor
    return factor


def adjust_ohlcv_bar(
    symbol: str,
    bar_date: str,
    open_: Decimal,
    high: Decimal,
    low: Decimal,
    close: Decimal,
    volume: int,
    actions: list[CorporateAction] | None = None,
) -> tuple[Decimal, Decimal, Decimal, Decimal, int, float]:
    """Backward-adjust OHLC prices and volume for splits/bonuses while preserving OHLC integrity."""
    factor = cumulative_adjustment_factor(symbol, bar_date, actions=actions)
    if factor == 1.0:
        o_q = open_.quantize(Decimal("0.01"))
        c_q = close.quantize(Decimal("0.01"))
        h_q = max(high.quantize(Decimal("0.01")), o_q, c_q)
        l_q = min(low.quantize(Decimal("0.01")), o_q, c_q)
        return o_q, h_q, l_q, c_q, volume, 1.0

    f_dec = Decimal(str(factor))
    o_adj = (open_ / f_dec).quantize(Decimal("0.01"))
    c_adj = (close / f_dec).quantize(Decimal("0.01"))
    h_adj = max((high / f_dec).quantize(Decimal("0.01")), o_adj, c_adj)
    l_adj = min((low / f_dec).quantize(Decimal("0.01")), o_adj, c_adj)
    v_adj = int(round(volume * factor))
    return o_adj, h_adj, l_adj, c_adj, v_adj, factor


def adjust_bar_dicts(
    symbol: str,
    bars: list[dict],
    actions: list[CorporateAction] | None = None,
) -> list[dict]:
    """Return a new list of backward-adjusted bar dicts without mutating inputs."""
    out: list[dict] = []
    for bar in bars:
        bar_date = str(bar.get("date") or bar.get("timestamp") or "")
        o, h, l, c, v, factor = adjust_ohlcv_bar(
            symbol=symbol,
            bar_date=bar_date,
            open_=Decimal(str(bar["open"])),
            high=Decimal(str(bar["high"])),
            low=Decimal(str(bar["low"])),
            close=Decimal(str(bar["close"])),
            volume=int(bar.get("volume", 0)),
            actions=actions,
        )
        updated = dict(bar)
        updated["open"] = float(o)
        updated["high"] = float(h)
        updated["low"] = float(l)
        updated["close"] = float(c)
        updated["volume"] = v
        updated["adjustment_factor"] = round(factor, 6)
        out.append(updated)
    return out
