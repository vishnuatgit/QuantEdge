"""
Quantitative Strategy Engine:
- 5 working, tested algorithmic strategies (EMA Crossover, RSI Mean Reversion,
  Bollinger Band Reversal, MACD Momentum, Donchian Breakout).
- Visual condition evaluator.
- Strict lifecycle state machine:
  draft -> validated -> backtested -> approved -> paper_trading -> paused -> archived
"""

from decimal import Decimal
import pandas as pd
from sqlalchemy.orm import Session

from app.indicators.technical import (
    adx,
    atr,
    bollinger_bands,
    donchian_channels,
    ema,
    macd,
    roc,
    rsi,
    sma,
    supertrend,
    vwap,
    zscore,
)
from app.models.entities import StrategyModel

LIFECYCLE_TRANSITIONS: dict[str, set[str]] = {
    "draft": {"validated", "archived"},
    "validated": {"backtested", "draft", "archived"},
    "backtested": {"approved", "validated", "archived"},
    "approved": {"paper_trading", "backtested", "archived"},
    "paper_trading": {"paused", "approved"},
    "paused": {"paper_trading", "approved", "archived"},
    "archived": {"draft"},
}


def validate_lifecycle_transition(current: str, target: str) -> None:
    if current == target:
        return
    allowed = LIFECYCLE_TRANSITIONS.get(current, set())
    if target not in allowed:
        raise ValueError(
            f"Invalid strategy lifecycle transition: '{current}' -> '{target}'. "
            f"Allowed from '{current}': {sorted(allowed)}"
        )


def generate_signals(strategy_key: str, df: pd.DataFrame, params: dict | None = None) -> pd.Series:
    """
    Compute causal trading signals on an OHLCV DataFrame (columns: open, high, low, close, volume).
    Returns a Series aligned to `df.index` with values:
      +1 = BUY / Enter Long
      -1 = SELL / Exit Long
       0 = Hold / No signal
    Strictly causal: signal at bar `t` uses only data up to bar `t`.
    """
    p = params or {}
    close = df["close"].astype(float)
    high = df["high"].astype(float)
    low = df["low"].astype(float)
    sig = pd.Series(0, index=df.index, dtype=int)

    if strategy_key == "ema_crossover":
        fast_p = int(p.get("fast_period", 12))
        slow_p = int(p.get("slow_period", 26))
        if fast_p >= slow_p:
            raise ValueError("EMA Crossover requires fast_period < slow_period")
        fast_ema = ema(close, fast_p)
        slow_ema = ema(close, slow_p)
        prev_fast = fast_ema.shift(1)
        prev_slow = slow_ema.shift(1)
        buy = (fast_ema > slow_ema) & (prev_fast <= prev_slow)
        sell = (fast_ema < slow_ema) & (prev_fast >= prev_slow)
        sig = sig.mask(buy, 1).mask(sell, -1)
        return sig

    if strategy_key == "rsi_mean_reversion":
        period = int(p.get("rsi_period", 14))
        oversold = float(p.get("oversold", 30.0))
        overbought = float(p.get("overbought", 65.0))
        r = rsi(close, period)
        buy = (r < oversold) & (r.shift(1) >= oversold)
        sell = (r > overbought) & (r.shift(1) <= overbought)
        sig = sig.mask(buy, 1).mask(sell, -1)
        return sig

    if strategy_key == "bollinger_reversal":
        period = int(p.get("period", 20))
        num_std = float(p.get("num_std", 2.0))
        mid, upper, lower = bollinger_bands(close, period, num_std)
        buy = close < lower
        sell = (close > upper) | ((close >= mid) & (close.shift(1) < mid.shift(1)))
        sig = sig.mask(buy, 1).mask(sell, -1)
        return sig

    if strategy_key == "macd_momentum":
        fast_p = int(p.get("fast_period", 12))
        slow_p = int(p.get("slow_period", 26))
        sig_p = int(p.get("signal_period", 9))
        m_line, s_line, _ = macd(close, fast_p, slow_p, sig_p)
        buy = (m_line > s_line) & (m_line.shift(1) <= s_line.shift(1))
        sell = (m_line < s_line) & (m_line.shift(1) >= s_line.shift(1))
        sig = sig.mask(buy, 1).mask(sell, -1)
        return sig

    if strategy_key == "donchian_breakout":
        entry_p = int(p.get("lookback_period", 20))
        exit_p = int(p.get("exit_period", max(5, entry_p // 2)))
        upper, _, _ = donchian_channels(high, low, entry_p)
        _, _, exit_lower = donchian_channels(high, low, exit_p)
        buy = close > upper
        sell = close < exit_lower
        sig = sig.mask(buy, 1).mask(sell, -1)
        return sig

    if strategy_key == "supertrend_trend":
        st_period = int(p.get("atr_period", 10))
        mult = float(p.get("multiplier", 3.0))
        adx_thresh = float(p.get("adx_threshold", 18.0))
        _, direction = supertrend(high, low, close, st_period, mult)
        trend_strength = adx(high, low, close, max(7, st_period))
        buy = (direction == 1) & (direction.shift(1) == -1) & (trend_strength >= adx_thresh)
        sell = (direction == -1) & (direction.shift(1) == 1)
        sig = sig.mask(buy, 1).mask(sell, -1)
        return sig

    if strategy_key == "sma_crossover":
        fast_p = int(p.get("fast_period", 20))
        slow_p = int(p.get("slow_period", 50))
        if fast_p >= slow_p:
            raise ValueError("SMA Crossover requires fast_period < slow_period")
        fast_sma = sma(close, fast_p)
        slow_sma = sma(close, slow_p)
        buy = (fast_sma > slow_sma) & (fast_sma.shift(1) <= slow_sma.shift(1))
        sell = (fast_sma < slow_sma) & (fast_sma.shift(1) >= slow_sma.shift(1))
        sig = sig.mask(buy, 1).mask(sell, -1)
        return sig

    if strategy_key == "roc_momentum":
        period = int(p.get("roc_period", 12))
        thresh = float(p.get("roc_threshold", 3.0))
        trend_p = int(p.get("trend_period", 30))
        r_val = roc(close, period)
        trend_ema = ema(close, trend_p)
        buy = (r_val > thresh) & (r_val.shift(1) <= thresh) & (close > trend_ema)
        sell = (r_val < 0.0) & (r_val.shift(1) >= 0.0)
        sig = sig.mask(buy, 1).mask(sell, -1)
        return sig

    if strategy_key == "vwap_reversion":
        vol = df["volume"].astype(float) if "volume" in df.columns else pd.Series(1.0, index=df.index)
        z_window = int(p.get("z_window", 20))
        entry_z = float(p.get("entry_z", 1.5))
        vw = vwap(high, low, close, vol.replace(0.0, 1.0))
        dev = (close - vw) / vw.replace(0.0, float("nan"))
        z = zscore(dev.fillna(0.0), z_window)
        buy = (z < -entry_z) & (z.shift(1) >= -entry_z)
        sell = (z >= 0.0) & (z.shift(1) < 0.0)
        sig = sig.mask(buy, 1).mask(sell, -1)
        return sig

    if strategy_key == "opening_range_breakout":
        vol = df["volume"].astype(float) if "volume" in df.columns else pd.Series(1.0, index=df.index)
        lookback = int(p.get("lookback_period", 10))
        exit_lb = int(p.get("exit_period", max(3, lookback // 2)))
        vol_mult = float(p.get("volume_mult", 1.1))
        upper, _, _ = donchian_channels(high, low, lookback)
        _, _, lower = donchian_channels(high, low, exit_lb)
        vol_ma = sma(vol, max(5, lookback)).replace(0.0, float("nan"))
        buy = (close > upper) & (vol >= vol_mult * vol_ma.fillna(0.0))
        sell = close < lower
        sig = sig.mask(buy, 1).mask(sell, -1)
        return sig

    if strategy_key == "pairs_trading":
        # Single-instrument mean-reversion proxy (use /research/pairs-backtest for 2-leg market-neutral execution)
        lookback = int(p.get("lookback_period", 25))
        entry_z = float(p.get("entry_z", 1.6))
        ref = ema(close, lookback)
        spread = (close / ref.replace(0.0, float("nan"))) - 1.0
        z = zscore(spread.fillna(0.0), lookback)
        buy = (z < -entry_z) & (z.shift(1) >= -entry_z)
        sell = (z >= 0.0) & (z.shift(1) < 0.0)
        sig = sig.mask(buy, 1).mask(sell, -1)
        return sig

    if strategy_key == "visual_custom":
        return _evaluate_visual_rules(df, p)

    raise ValueError(f"Unsupported strategy_key: '{strategy_key}'")


def _resolve_operand(df: pd.DataFrame, spec: dict) -> pd.Series:
    kind = spec.get("kind", "indicator")
    if kind == "value":
        return pd.Series(float(spec.get("value", 0.0)), index=df.index)
    ind = str(spec.get("indicator", "PRICE")).upper()
    period = int(spec.get("period", 14))
    close = df["close"].astype(float)
    if ind == "PRICE":
        return close
    if ind == "SMA":
        return sma(close, period)
    if ind == "EMA":
        return ema(close, period)
    if ind == "RSI":
        return rsi(close, period)
    if ind == "ATR":
        return atr(df["high"].astype(float), df["low"].astype(float), close, period)
    if ind == "BB_UPPER":
        return bollinger_bands(close, period)[1]
    if ind == "BB_LOWER":
        return bollinger_bands(close, period)[2]
    if ind == "MACD":
        return macd(close)[0]
    if ind == "MACD_SIGNAL":
        return macd(close)[1]
    return close


def _eval_rule_list(df: pd.DataFrame, rules: list[dict]) -> pd.Series:
    if not rules:
        return pd.Series(False, index=df.index)
    combined: pd.Series | None = None
    for idx, r in enumerate(rules):
        left = _resolve_operand(df, {"kind": "indicator", **r.get("left", {"indicator": "PRICE"})})
        right = _resolve_operand(df, r.get("right", {"kind": "value", "value": 0}))
        op = r.get("operator", "gt")
        if op == "lt":
            cond = left < right
        elif op == "lte":
            cond = left <= right
        elif op == "gt":
            cond = left > right
        elif op == "gte":
            cond = left >= right
        elif op == "crosses_above":
            cond = (left > right) & (left.shift(1) <= right.shift(1))
        elif op == "crosses_below":
            cond = (left < right) & (left.shift(1) >= right.shift(1))
        else:
            cond = left == right
        cond = cond.fillna(False)
        if combined is None or idx == 0:
            combined = cond
        elif str(r.get("join", "AND")).upper() == "OR":
            combined = combined | cond
        else:
            combined = combined & cond
    return combined if combined is not None else pd.Series(False, index=df.index)


def _evaluate_visual_rules(df: pd.DataFrame, params: dict) -> pd.Series:
    entry_mask = _eval_rule_list(df, params.get("entry_rules", []))
    exit_mask = _eval_rule_list(df, params.get("exit_rules", []))
    sig = pd.Series(0, index=df.index, dtype=int)
    return sig.mask(entry_mask, 1).mask(exit_mask, -1)


DEFAULT_STRATEGIES: list[dict] = [
    {
        "id": "stg-ema-crossover",
        "name": "EMA Crossover (12/26)",
        "strategy_key": "ema_crossover",
        "category": "Trend Following",
        "description": "Enters long when 12-period EMA crosses above 26-period EMA; exits on bearish crossover or stop-loss.",
        "exchange": "NSE",
        "universe": ["NSE:RELIANCE", "NSE:INFY", "NSE:ICICIBANK"],
        "timeframe": "1d",
        "parameters": {"fast_period": 12, "slow_period": 26},
        "stop_loss_pct": Decimal("0.0300"),
        "take_profit_pct": Decimal("0.0900"),
        "lifecycle_status": "approved",
    },
    {
        "id": "stg-rsi-mean-reversion",
        "name": "RSI Mean Reversion (14)",
        "strategy_key": "rsi_mean_reversion",
        "category": "Mean Reversion",
        "description": "Buys oversold dips when Wilder RSI(14) crosses below 30 and exits when RSI recovers above 65.",
        "exchange": "NSE",
        "universe": ["NSE:HDFCBANK", "NSE:TCS", "NSE:ITC"],
        "timeframe": "1d",
        "parameters": {"rsi_period": 14, "oversold": 30, "overbought": 65},
        "stop_loss_pct": Decimal("0.0350"),
        "take_profit_pct": Decimal("0.0750"),
        "lifecycle_status": "approved",
    },
    {
        "id": "stg-bollinger-reversal",
        "name": "Bollinger Band Reversal (20, 2σ)",
        "strategy_key": "bollinger_reversal",
        "category": "Mean Reversion",
        "description": "Enters long on close below lower 20-day 2σ Bollinger Band; exits on reversion to the 20-day mean or upper band.",
        "exchange": "NSE",
        "universe": ["NSE:SBIN", "NSE:AXISBANK", "NSE:WIPRO"],
        "timeframe": "1d",
        "parameters": {"period": 20, "num_std": 2.0},
        "stop_loss_pct": Decimal("0.0300"),
        "take_profit_pct": Decimal("0.0700"),
        "lifecycle_status": "backtested",
    },
    {
        "id": "stg-macd-momentum",
        "name": "MACD Momentum (12/26/9)",
        "strategy_key": "macd_momentum",
        "category": "Momentum",
        "description": "Captures directional swings on MACD line crossing above the 9-period signal line; exits on bearish cross.",
        "exchange": "NSE",
        "universe": ["NSE:BHARTIARTL", "NSE:LT", "NSE:SUNPHARMA"],
        "timeframe": "1d",
        "parameters": {"fast_period": 12, "slow_period": 26, "signal_period": 9},
        "stop_loss_pct": Decimal("0.0350"),
        "take_profit_pct": Decimal("0.1000"),
        "lifecycle_status": "approved",
    },
    {
        "id": "stg-donchian-breakout",
        "name": "Donchian Breakout (20/10)",
        "strategy_key": "donchian_breakout",
        "category": "Breakout",
        "description": "Enters long on a breakout above the prior 20-bar high (causal shifted channel); exits on 10-bar low breakdown or stop-loss.",
        "exchange": "NSE",
        "universe": ["NSE:RELIANCE", "NSE:BAJFINANCE", "NSE:TATAMOTORS"],
        "timeframe": "1d",
        "parameters": {"lookback_period": 20, "exit_period": 10},
        "stop_loss_pct": Decimal("0.0400"),
        "take_profit_pct": Decimal("0.1200"),
        "lifecycle_status": "approved",
    },
]


def seed_default_strategies(db: Session) -> int:
    added = 0
    for item in DEFAULT_STRATEGIES:
        existing = db.get(StrategyModel, item["id"])
        if existing is None:
            db.add(StrategyModel(**item, workspace_id="global"))
            added += 1
        elif existing.workspace_id != "global":
            existing.workspace_id = "global"
            added += 1
    if added:
        db.commit()
    return added
