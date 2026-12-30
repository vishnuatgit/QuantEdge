"""
Event-Driven Chronological Backtesting Engine (Python + NumPy + Pandas).

Execution Price Convention (strictly documented — zero look-ahead bias):
  1. Indicators and signals are evaluated strictly using OHLCV bars up to and
     including bar `t` close.
  2. A signal generated at bar `t` close is queued and executed at bar `t+1`
     OPEN price adjusted for adverse slippage (`slippage_bps`).
  3. Stop-loss / take-profit exits are checked chronologically on bar `t`
     high/low after entry, never retroactively.
  4. Indian statutory + brokerage transaction costs (`calculate_equity_costs`)
     are applied on every simulated BUY and SELL fill.

Disclaimer: Historical backtest metrics are statistical estimates and do NOT
guarantee future performance.
"""

from dataclasses import dataclass
from decimal import Decimal
import math
import random
import numpy as np
import pandas as pd

from app.accounting.costs import calculate_equity_costs
from app.market_data.base import OHLCVBar
from app.strategies.engine import generate_signals

RISK_FREE_RATE_INDIA = 0.065  # 6.5% 91-day T-bill proxy


@dataclass
class BacktestParameters:
    strategy_key: str
    params: dict
    initial_capital: float = 1_000_000.0
    position_size_pct: float = 0.25  # max % of equity allocated per position
    risk_per_trade_pct: float = 0.005  # 0.5% risk per trade
    stop_loss_pct: float = 0.03
    take_profit_pct: float = 0.09
    slippage_bps: float = 5.0
    exchange: str = "NSE"
    include_validation: bool = True


def bars_to_dataframe(bars: list[OHLCVBar]) -> pd.DataFrame:
    rows = [
        {
            "timestamp": b.timestamp,
            "date": b.timestamp.date().isoformat(),
            "open": float(b.open),
            "high": float(b.high),
            "low": float(b.low),
            "close": float(b.close),
            "volume": int(b.volume),
        }
        for b in bars
    ]
    df = pd.DataFrame(rows)
    df = df.sort_values("timestamp").reset_index(drop=True)
    return df


def _compute_metrics(
    equity_curve: list[dict],
    trades: list[dict],
    initial_capital: float,
    exposed_bars: int,
    total_bars: int,
) -> dict:
    if not equity_curve:
        return {}
    eq = np.array([pt["equity"] for pt in equity_curve], dtype=float)
    final_equity = float(eq[-1])
    total_return = (final_equity / initial_capital) - 1.0 if initial_capital > 0 else 0.0

    # Daily/bar returns
    rets = np.diff(eq) / np.where(eq[:-1] == 0, 1.0, eq[:-1]) if len(eq) > 1 else np.array([0.0])
    ann_factor = 252.0
    years = max(len(eq) / ann_factor, 1.0 / ann_factor)
    cagr = (final_equity / initial_capital) ** (1.0 / years) - 1.0 if final_equity > 0 else -1.0

    vol = float(np.std(rets, ddof=1) * math.sqrt(ann_factor)) if len(rets) > 1 else 0.0
    mean_ann = float(np.mean(rets) * ann_factor) if len(rets) > 0 else 0.0
    sharpe = (mean_ann - RISK_FREE_RATE_INDIA) / vol if vol > 1e-9 else 0.0

    downside = rets[rets < 0]
    down_dev = (
        float(math.sqrt(np.mean(downside**2)) * math.sqrt(ann_factor))
        if len(downside) > 0
        else 0.0
    )
    sortino = (mean_ann - RISK_FREE_RATE_INDIA) / down_dev if down_dev > 1e-9 else 0.0

    peaks = np.maximum.accumulate(eq)
    dd = (eq / np.where(peaks == 0, 1.0, peaks)) - 1.0
    max_drawdown = float(np.min(dd)) if len(dd) > 0 else 0.0

    n_trades = len(trades)
    wins = [t for t in trades if t["net_pnl"] > 0]
    losses = [t for t in trades if t["net_pnl"] <= 0]
    win_rate = len(wins) / n_trades if n_trades > 0 else 0.0
    gross_profit = sum(t["net_pnl"] for t in wins)
    gross_loss = abs(sum(t["net_pnl"] for t in losses))
    profit_factor = (gross_profit / gross_loss) if gross_loss > 0 else (3.0 if gross_profit > 0 else 0.0)
    avg_win = (gross_profit / len(wins)) if wins else 0.0
    avg_loss = (-gross_loss / len(losses)) if losses else 0.0
    expectancy = (win_rate * avg_win) + ((1.0 - win_rate) * avg_loss)
    avg_holding = (sum(t["holding_bars"] for t in trades) / n_trades) if n_trades > 0 else 0.0
    exposure = exposed_bars / max(total_bars, 1)

    return {
        "initial_capital": round(initial_capital, 2),
        "final_equity": round(final_equity, 2),
        "total_return": round(total_return, 6),
        "cagr": round(cagr, 6),
        "sharpe_ratio": round(sharpe, 4),
        "sortino_ratio": round(sortino, 4),
        "max_drawdown": round(max_drawdown, 6),
        "win_rate": round(win_rate, 4),
        "profit_factor": round(profit_factor, 4),
        "avg_winning_trade": round(avg_win, 2),
        "avg_losing_trade": round(avg_loss, 2),
        "expectancy": round(expectancy, 2),
        "total_trades": n_trades,
        "avg_holding_period": round(avg_holding, 2),
        "exposure": round(exposure, 4),
        "annualized_volatility": round(vol, 6),
    }


def _run_core_simulation(
    df: pd.DataFrame,
    cfg: BacktestParameters,
    precomputed_signals: pd.Series | None = None,
) -> tuple[list[dict], list[dict], dict]:
    """Chronological event loop with next-bar-open execution and full Indian transaction costs."""
    if len(df) < 35:
        raise ValueError(f"Insufficient historical bars ({len(df)}) — need at least 35 bars to backtest.")

    signals = (
        precomputed_signals.reset_index(drop=True)
        if precomputed_signals is not None
        else generate_signals(cfg.strategy_key, df, cfg.params)
    )

    cash = float(cfg.initial_capital)
    qty = 0
    entry_price = 0.0
    entry_cost = 0.0
    entry_bar_idx = 0
    entry_date = ""
    pending_signal = 0  # +1 buy next open, -1 sell next open
    exposed_bars = 0
    slip = cfg.slippage_bps / 10_000.0

    equity_curve: list[dict] = []
    trades: list[dict] = []
    peak_eq = cash

    for i in range(len(df)):
        row = df.iloc[i]
        o, h, l, c = float(row["open"]), float(row["high"]), float(row["low"]), float(row["close"])
        bar_date = str(row["date"])

        # 1. Execute any queued signal from bar t-1 at bar t OPEN (zero look-ahead)
        if pending_signal == 1 and qty == 0:
            fill_p = o * (1.0 + slip)
            # Position sizing: min(risk-based size, max position % of equity)
            equity_now = cash
            risk_budget = equity_now * cfg.risk_per_trade_pct
            stop_dist = max(fill_p * cfg.stop_loss_pct, fill_p * 0.005)
            qty_risk = int(risk_budget // stop_dist)
            qty_cap = int((equity_now * cfg.position_size_pct) // fill_p)
            target_qty = max(1, min(qty_risk if qty_risk > 0 else qty_cap, qty_cap))

            notional = Decimal(str(round(target_qty * fill_p, 2)))
            costs = calculate_equity_costs(notional, side="BUY", exchange=cfg.exchange)
            total_needed = float(notional) + float(costs.total)
            if total_needed <= cash and target_qty > 0:
                cash -= total_needed
                qty = target_qty
                entry_price = fill_p
                entry_cost = float(costs.total)
                entry_bar_idx = i
                entry_date = bar_date

        elif pending_signal == -1 and qty > 0:
            fill_p = o * (1.0 - slip)
            notional = Decimal(str(round(qty * fill_p, 2)))
            costs = calculate_equity_costs(notional, side="SELL", exchange=cfg.exchange)
            proceeds = float(notional) - float(costs.total)
            gross_pnl = (fill_p - entry_price) * qty
            net_pnl = gross_pnl - entry_cost - float(costs.total)
            cash += proceeds
            trades.append(
                {
                    "id": f"BT-{len(trades) + 1:03d}",
                    "side": "LONG",
                    "entry_date": entry_date,
                    "exit_date": bar_date,
                    "entry_price": round(entry_price, 2),
                    "exit_price": round(fill_p, 2),
                    "quantity": qty,
                    "gross_pnl": round(gross_pnl, 2),
                    "costs": round(entry_cost + float(costs.total), 2),
                    "net_pnl": round(net_pnl, 2),
                    "return_pct": round(net_pnl / max(entry_price * qty, 1.0), 6),
                    "holding_bars": max(1, i - entry_bar_idx),
                    "exit_reason": "SIGNAL",
                }
            )
            qty = 0
            entry_price = 0.0
            entry_cost = 0.0

        pending_signal = 0

        # 2. Intrabar stop-loss / take-profit check (conservative: stop checked before target)
        if qty > 0:
            exposed_bars += 1
            stop_level = entry_price * (1.0 - cfg.stop_loss_pct)
            tp_level = entry_price * (1.0 + cfg.take_profit_pct)
            exit_fill: float | None = None
            exit_reason = ""
            if l <= stop_level:
                exit_fill = min(o, stop_level) * (1.0 - slip)
                exit_reason = "STOP_LOSS"
            elif h >= tp_level:
                exit_fill = max(o, tp_level) * (1.0 - slip)
                exit_reason = "TAKE_PROFIT"

            if exit_fill is not None:
                notional = Decimal(str(round(qty * exit_fill, 2)))
                costs = calculate_equity_costs(notional, side="SELL", exchange=cfg.exchange)
                proceeds = float(notional) - float(costs.total)
                gross_pnl = (exit_fill - entry_price) * qty
                net_pnl = gross_pnl - entry_cost - float(costs.total)
                cash += proceeds
                trades.append(
                    {
                        "id": f"BT-{len(trades) + 1:03d}",
                        "side": "LONG",
                        "entry_date": entry_date,
                        "exit_date": bar_date,
                        "entry_price": round(entry_price, 2),
                        "exit_price": round(exit_fill, 2),
                        "quantity": qty,
                        "gross_pnl": round(gross_pnl, 2),
                        "costs": round(entry_cost + float(costs.total), 2),
                        "net_pnl": round(net_pnl, 2),
                        "return_pct": round(net_pnl / max(entry_price * qty, 1.0), 6),
                        "holding_bars": max(1, i - entry_bar_idx),
                        "exit_reason": exit_reason,
                    }
                )
                qty = 0
                entry_price = 0.0
                entry_cost = 0.0

        # 3. Mark-to-market equity at bar close
        eq_now = cash + (qty * c)
        peak_eq = max(peak_eq, eq_now)
        dd_now = (eq_now / peak_eq) - 1.0 if peak_eq > 0 else 0.0
        equity_curve.append(
            {
                "date": bar_date,
                "equity": round(eq_now, 2),
                "drawdown": round(dd_now, 6),
                "close": round(c, 2),
            }
        )

        # 4. Read signal generated at bar `i` close -> queue for bar `i+1` OPEN
        bar_sig = int(signals.iloc[i])
        if bar_sig != 0:
            pending_signal = bar_sig

    metrics = _compute_metrics(equity_curve, trades, cfg.initial_capital, exposed_bars, len(df))
    return equity_curve, trades, metrics


def _monthly_returns(equity_curve: list[dict]) -> list[dict]:
    if not equity_curve:
        return []
    out: list[dict] = []
    prev_close: float | None = None
    cur_ym = ""
    last_eq = equity_curve[0]["equity"]
    last_y = int(equity_curve[0]["date"][:4])
    last_m = int(equity_curve[0]["date"][5:7]) - 1

    for idx, pt in enumerate(equity_curve):
        ym = pt["date"][:7]
        if ym != cur_ym:
            if cur_ym and prev_close:
                out.append({"year": last_y, "month": last_m, "value": round(last_eq / prev_close - 1.0, 6)})
                prev_close = last_eq
            else:
                prev_close = pt["equity"]
            cur_ym = ym
        last_eq = pt["equity"]
        last_y = int(pt["date"][:4])
        last_m = int(pt["date"][5:7]) - 1
        if idx == len(equity_curve) - 1 and prev_close:
            out.append({"year": last_y, "month": last_m, "value": round(last_eq / prev_close - 1.0, 6)})
    return out


def _monte_carlo_trades(trades: list[dict], initial_capital: float, simulations: int = 300) -> dict:
    if len(trades) < 3:
        return {
            "simulations": 0,
            "p5_final_equity": initial_capital,
            "p50_final_equity": initial_capital,
            "p95_final_equity": initial_capital,
            "p95_max_drawdown": 0.0,
            "note": "Need at least 3 closed trades for Monte Carlo trade-sequence resampling.",
        }
    pnls = [t["net_pnl"] for t in trades]
    rng = random.Random(42)
    finals: list[float] = []
    drawdowns: list[float] = []
    for _ in range(simulations):
        sampled = rng.choices(pnls, k=len(pnls))
        eq = initial_capital
        peak = eq
        worst_dd = 0.0
        for p in sampled:
            eq += p
            peak = max(peak, eq)
            if peak > 0:
                worst_dd = min(worst_dd, (eq / peak) - 1.0)
        finals.append(eq)
        drawdowns.append(worst_dd)

    return {
        "simulations": simulations,
        "p5_final_equity": round(float(np.percentile(finals, 5)), 2),
        "p50_final_equity": round(float(np.percentile(finals, 50)), 2),
        "p95_final_equity": round(float(np.percentile(finals, 95)), 2),
        "p95_max_drawdown": round(float(np.percentile(drawdowns, 5)), 4),
        "note": "Statistical bootstrap estimate assuming trade independence; not a guarantee of future outcomes.",
    }


def _parameter_sensitivity(df: pd.DataFrame, cfg: BacktestParameters) -> list[dict]:
    """Vary the primary numerical parameter around its configured value."""
    variants: list[tuple[str, dict]] = []
    p = cfg.params
    if cfg.strategy_key == "ema_crossover":
        base_fast = int(p.get("fast_period", 12))
        base_slow = int(p.get("slow_period", 26))
        for delta in (-4, 0, 4):
            f = max(4, base_fast + delta)
            s = max(f + 6, base_slow + delta * 2)
            variants.append((f"EMA {f}/{s}", {**p, "fast_period": f, "slow_period": s}))
    elif cfg.strategy_key == "rsi_mean_reversion":
        base_os = float(p.get("oversold", 30))
        for os_val in (max(15, base_os - 5), base_os, min(45, base_os + 5)):
            variants.append((f"RSI OS={int(os_val)}", {**p, "oversold": os_val}))
    elif cfg.strategy_key == "donchian_breakout":
        base_lb = int(p.get("lookback_period", 20))
        for lb in (max(10, base_lb - 5), base_lb, base_lb + 10):
            variants.append((f"Lookback {lb}", {**p, "lookback_period": lb}))
    elif cfg.strategy_key == "bollinger_reversal":
        base_std = float(p.get("num_std", 2.0))
        for sd in (max(1.2, base_std - 0.4), base_std, base_std + 0.4):
            variants.append((f"BB {sd:.1f}σ", {**p, "num_std": round(sd, 2)}))
    else:
        variants.append(("Baseline", p))

    results: list[dict] = []
    for label, v_params in variants:
        v_cfg = BacktestParameters(**{**cfg.__dict__, "params": v_params, "include_validation": False})
        _, _, m = _run_core_simulation(df, v_cfg)
        results.append(
            {
                "label": label,
                "total_return": m.get("total_return", 0.0),
                "sharpe_ratio": m.get("sharpe_ratio", 0.0),
                "max_drawdown": m.get("max_drawdown", 0.0),
                "total_trades": m.get("total_trades", 0),
            }
        )
    return results


def run_backtest(
    bars: list[OHLCVBar],
    cfg: BacktestParameters,
    benchmark_bars: list[OHLCVBar] | None = None,
    precomputed_signals: pd.Series | None = None,
) -> dict:
    """Run full event-driven backtest + IS/OOS split + walk-forward + Monte Carlo + overfitting checks."""
    df = bars_to_dataframe(bars)
    equity_curve, trades, metrics = _run_core_simulation(df, cfg, precomputed_signals=precomputed_signals)

    # Align benchmark curve if supplied
    if benchmark_bars:
        bm_map = {b.timestamp.date().isoformat(): float(b.close) for b in benchmark_bars}
        first_bm = next((bm_map[pt["date"]] for pt in equity_curve if pt["date"] in bm_map), None)
        last_bm = first_bm or 1.0
        for pt in equity_curve:
            if pt["date"] in bm_map:
                last_bm = bm_map[pt["date"]]
            pt["benchmark"] = round(cfg.initial_capital * (last_bm / (first_bm or 1.0)), 2)
    else:
        for pt in equity_curve:
            pt["benchmark"] = cfg.initial_capital

    daily_returns = []
    for i in range(1, len(equity_curve)):
        prev_eq = equity_curve[i - 1]["equity"]
        ret = (equity_curve[i]["equity"] / prev_eq) - 1.0 if prev_eq > 0 else 0.0
        daily_returns.append({"date": equity_curve[i]["date"], "return": round(ret, 6)})

    validation: dict = {}
    warnings: list[str] = []

    split = int(len(df) * 0.70)
    if cfg.include_validation and len(df) >= 90 and split >= 35 and (len(df) - split) >= 35 and precomputed_signals is None:
        is_df = df.iloc[:split].reset_index(drop=True)
        oos_df = df.iloc[split:].reset_index(drop=True)
        _, _, is_metrics = _run_core_simulation(is_df, cfg)
        _, _, oos_metrics = _run_core_simulation(oos_df, cfg)

        # 3-fold walk-forward evaluation
        fold_size = len(df) // 3
        wf_folds = []
        for f_idx in range(3):
            start_i = f_idx * fold_size
            end_i = len(df) if f_idx == 2 else (f_idx + 1) * fold_size
            sub = df.iloc[start_i:end_i].reset_index(drop=True)
            if len(sub) >= 35:
                _, _, fm = _run_core_simulation(sub, cfg)
                wf_folds.append(
                    {
                        "fold": f_idx + 1,
                        "start_date": str(sub.iloc[0]["date"]),
                        "end_date": str(sub.iloc[-1]["date"]),
                        "total_return": fm.get("total_return", 0.0),
                        "sharpe_ratio": fm.get("sharpe_ratio", 0.0),
                        "trades": fm.get("total_trades", 0),
                    }
                )

        sensitivity = _parameter_sensitivity(df, cfg)
        mc = _monte_carlo_trades(trades, cfg.initial_capital)

        # Overfitting diagnostics
        if metrics.get("total_trades", 0) < 10:
            warnings.append(
                f"Low sample size ({metrics.get('total_trades', 0)} trades): metrics may not be statistically reliable."
            )
        if is_metrics.get("sharpe_ratio", 0) > 0.8 and oos_metrics.get("sharpe_ratio", 0) < 0:
            warnings.append(
                "Potential overfitting detected: positive in-sample Sharpe degraded to negative out-of-sample Sharpe."
            )
        if abs(metrics.get("max_drawdown", 0)) > 0.20:
            warnings.append(
                f"Elevated historical drawdown ({metrics['max_drawdown']*100:.1f}%): review stop-loss and position sizing."
            )

        validation = {
            "in_sample": {
                "start_date": str(is_df.iloc[0]["date"]),
                "end_date": str(is_df.iloc[-1]["date"]),
                "total_return": is_metrics.get("total_return", 0.0),
                "sharpe_ratio": is_metrics.get("sharpe_ratio", 0.0),
                "trades": is_metrics.get("total_trades", 0),
            },
            "out_of_sample": {
                "start_date": str(oos_df.iloc[0]["date"]),
                "end_date": str(oos_df.iloc[-1]["date"]),
                "total_return": oos_metrics.get("total_return", 0.0),
                "sharpe_ratio": oos_metrics.get("sharpe_ratio", 0.0),
                "trades": oos_metrics.get("total_trades", 0),
            },
            "walk_forward": wf_folds,
            "parameter_sensitivity": sensitivity,
            "monte_carlo": mc,
        }

    return {
        "execution_convention": "Signal evaluated at bar close -> filled at next bar open with slippage & Indian statutory costs (zero look-ahead).",
        "statistical_disclaimer": "Historical backtest metrics are statistical estimates and do not guarantee future performance.",
        "metrics": metrics,
        "equity_curve": equity_curve,
        "daily_returns": daily_returns[-60:],
        "monthly_returns": _monthly_returns(equity_curve),
        "trades": list(reversed(trades)),
        "validation": validation,
        "warnings": warnings,
    }


def run_portfolio_backtest(
    bars_by_instrument: dict[str, list[OHLCVBar]],
    strategy_key: str,
    params: dict | None = None,
    initial_capital: float = 1_000_000.0,
    max_open_positions: int = 5,
    max_exposure_pct: float = 0.70,
    stop_loss_pct: float = 0.035,
    take_profit_pct: float = 0.10,
    slippage_bps: float = 5.0,
    benchmark_bars: list[OHLCVBar] | None = None,
) -> dict:
    """
    Chronological multi-instrument portfolio backtest on ₹10,00,000 capital.
    Deploys capital across multiple NSE/BSE equities simultaneously while enforcing
    max_open_positions, max_exposure_pct (70%), next-bar-open fills, and Indian statutory costs.
    """
    dfs: dict[str, pd.DataFrame] = {}
    sigs: dict[str, dict[str, int]] = {}
    by_date: dict[str, dict[str, dict]] = {}

    for iid, bars in bars_by_instrument.items():
        if len(bars) < 35:
            continue
        df = bars_to_dataframe(bars)
        dfs[iid] = df
        s = generate_signals(strategy_key, df, params or {})
        sigs[iid] = {str(df.iloc[i]["date"]): int(s.iloc[i]) for i in range(len(df))}
        for i in range(len(df)):
            r = df.iloc[i]
            d = str(r["date"])
            by_date.setdefault(d, {})[iid] = {
                "open": float(r["open"]),
                "high": float(r["high"]),
                "low": float(r["low"]),
                "close": float(r["close"]),
            }

    all_dates = sorted(by_date.keys())
    if len(all_dates) < 35:
        raise ValueError("Insufficient overlapping historical dates for portfolio backtest.")

    cash = float(initial_capital)
    positions: dict[str, dict] = {}  # iid -> {qty, entry_price, entry_cost, entry_date, entry_idx}
    pending: dict[str, int] = {}
    trades: list[dict] = []
    equity_curve: list[dict] = []
    peak_eq = cash
    exposed_bars = 0
    slip = slippage_bps / 10_000.0
    slot_alloc = max_exposure_pct / max(max_open_positions, 1)

    bm_map = {b.timestamp.date().isoformat(): float(b.close) for b in (benchmark_bars or [])}
    first_bm = next((bm_map[d] for d in all_dates if d in bm_map), None)
    last_bm = first_bm or 1.0

    for idx, d in enumerate(all_dates):
        day_bars = by_date[d]

        # 1. Execute queued signals at bar OPEN
        for iid, sig_val in list(pending.items()):
            bar = day_bars.get(iid)
            if bar is None:
                continue
            exchange = iid.split(":")[0] if ":" in iid else "NSE"
            if sig_val == -1 and iid in positions:
                pos = positions.pop(iid)
                fill_p = bar["open"] * (1.0 - slip)
                notional = Decimal(str(round(pos["qty"] * fill_p, 2)))
                costs = calculate_equity_costs(notional, side="SELL", exchange=exchange)
                cash += float(notional) - float(costs.total)
                gross = (fill_p - pos["entry_price"]) * pos["qty"]
                net = gross - pos["entry_cost"] - float(costs.total)
                trades.append({
                    "id": f"PBT-{len(trades) + 1:03d}",
                    "instrument_id": iid,
                    "side": "LONG",
                    "entry_date": pos["entry_date"],
                    "exit_date": d,
                    "entry_price": round(pos["entry_price"], 2),
                    "exit_price": round(fill_p, 2),
                    "quantity": pos["qty"],
                    "gross_pnl": round(gross, 2),
                    "costs": round(pos["entry_cost"] + float(costs.total), 2),
                    "net_pnl": round(net, 2),
                    "return_pct": round(net / max(pos["entry_price"] * pos["qty"], 1.0), 6),
                    "holding_bars": max(1, idx - pos["entry_idx"]),
                    "exit_reason": "SIGNAL",
                })
            elif sig_val == 1 and iid not in positions and len(positions) < max_open_positions:
                fill_p = bar["open"] * (1.0 + slip)
                cur_mv = sum(p["qty"] * day_bars.get(k, {"open": p["entry_price"]})["open"] for k, p in positions.items())
                eq_est = cash + cur_mv
                max_new_notional = max(0.0, (eq_est * max_exposure_pct) - cur_mv)
                budget = min(eq_est * slot_alloc, max_new_notional, cash * 0.99)
                qty = int(budget // fill_p)
                if qty > 0:
                    notional = Decimal(str(round(qty * fill_p, 2)))
                    costs = calculate_equity_costs(notional, side="BUY", exchange=exchange)
                    total_debit = float(notional) + float(costs.total)
                    if total_debit <= cash:
                        cash -= total_debit
                        positions[iid] = {
                            "qty": qty,
                            "entry_price": fill_p,
                            "entry_cost": float(costs.total),
                            "entry_date": d,
                            "entry_idx": idx,
                        }
        pending.clear()

        # 2. Intrabar stop-loss / take-profit checks
        if positions:
            exposed_bars += 1
        for iid in list(positions.keys()):
            bar = day_bars.get(iid)
            if bar is None:
                continue
            pos = positions[iid]
            stop_lvl = pos["entry_price"] * (1.0 - stop_loss_pct)
            tp_lvl = pos["entry_price"] * (1.0 + take_profit_pct)
            exit_fill: float | None = None
            reason = ""
            if bar["low"] <= stop_lvl:
                exit_fill = min(bar["open"], stop_lvl) * (1.0 - slip)
                reason = "STOP_LOSS"
            elif bar["high"] >= tp_lvl:
                exit_fill = max(bar["open"], tp_lvl) * (1.0 + 0.0 - slip)
                reason = "TAKE_PROFIT"
            if exit_fill is not None:
                exchange = iid.split(":")[0] if ":" in iid else "NSE"
                notional = Decimal(str(round(pos["qty"] * exit_fill, 2)))
                costs = calculate_equity_costs(notional, side="SELL", exchange=exchange)
                cash += float(notional) - float(costs.total)
                gross = (exit_fill - pos["entry_price"]) * pos["qty"]
                net = gross - pos["entry_cost"] - float(costs.total)
                trades.append({
                    "id": f"PBT-{len(trades) + 1:03d}",
                    "instrument_id": iid,
                    "side": "LONG",
                    "entry_date": pos["entry_date"],
                    "exit_date": d,
                    "entry_price": round(pos["entry_price"], 2),
                    "exit_price": round(exit_fill, 2),
                    "quantity": pos["qty"],
                    "gross_pnl": round(gross, 2),
                    "costs": round(pos["entry_cost"] + float(costs.total), 2),
                    "net_pnl": round(net, 2),
                    "return_pct": round(net / max(pos["entry_price"] * pos["qty"], 1.0), 6),
                    "holding_bars": max(1, idx - pos["entry_idx"]),
                    "exit_reason": reason,
                })
                del positions[iid]

        # 3. Mark-to-market equity
        mv = sum(
            pos["qty"] * day_bars.get(iid, {"close": pos["entry_price"]})["close"]
            for iid, pos in positions.items()
        )
        eq_now = cash + mv
        peak_eq = max(peak_eq, eq_now)
        dd_now = (eq_now / peak_eq) - 1.0 if peak_eq > 0 else 0.0
        if d in bm_map:
            last_bm = bm_map[d]
        equity_curve.append({
            "date": d,
            "equity": round(eq_now, 2),
            "benchmark": round(initial_capital * (last_bm / (first_bm or 1.0)), 2),
            "drawdown": round(dd_now, 6),
            "open_positions": len(positions),
        })

        # 4. Collect bar-close signals for next bar open
        for iid in dfs:
            sv = sigs[iid].get(d, 0)
            if sv != 0:
                pending[iid] = sv

    metrics = _compute_metrics(equity_curve, trades, initial_capital, exposed_bars, len(all_dates))
    return {
        "execution_convention": "Multi-asset chronological simulation: bar-close signal -> next-bar-open fill with 70% max exposure cap and Indian statutory costs.",
        "statistical_disclaimer": "Simulated historical/sample portfolio performance is a statistical estimate and does NOT guarantee real-world profits.",
        "metrics": metrics,
        "equity_curve": equity_curve,
        "monthly_returns": _monthly_returns(equity_curve),
        "trades": list(reversed(trades)),
        "open_positions_at_end": len(positions),
    }


def run_pairs_backtest(
    bars_a: list[OHLCVBar],
    bars_b: list[OHLCVBar],
    initial_capital: float = 1_000_000.0,
    entry_z: float = 1.8,
    exit_z: float = 0.2,
    lookback: int = 30,
    slippage_bps: float = 5.0,
) -> dict:
    """
    Causal market-neutral 2-leg statistical pairs backtest.
    Computes rolling OLS hedge ratio & z-score on close prices (zero look-ahead),
    executes entries/exits at next-bar open with Indian transaction costs.
    """
    from app.indicators.technical import engle_granger_cointegration

    dfa = bars_to_dataframe(bars_a)[["date", "open", "close"]].rename(columns={"open": "open_a", "close": "close_a"})
    dfb = bars_to_dataframe(bars_b)[["date", "open", "close"]].rename(columns={"open": "open_b", "close": "close_b"})
    merged = dfa.merge(dfb, on="date", how="inner").sort_values("date").reset_index(drop=True)
    if len(merged) < max(60, lookback + 20):
        raise ValueError(f"Need at least {max(60, lookback + 20)} overlapping bars for 2-leg pairs backtest.")

    coint = engle_granger_cointegration(merged["close_a"], merged["close_b"])
    cash = float(initial_capital)
    pos_dir = 0  # +1 long spread (long A, short B), -1 short spread (short A, long B)
    qty_a = 0
    qty_b = 0
    entry_a = 0.0
    entry_b = 0.0
    entry_cost = 0.0
    entry_date = ""
    entry_idx = 0
    pending_dir = 0
    pending_hr = 1.0
    slip = slippage_bps / 10_000.0

    equity_curve: list[dict] = []
    trades: list[dict] = []
    peak_eq = cash
    exposed = 0

    for i in range(len(merged)):
        row = merged.iloc[i]
        d = str(row["date"])
        oa, ca = float(row["open_a"]), float(row["close_a"])
        ob, cb = float(row["open_b"]), float(row["close_b"])

        # Execute pending signal at bar open
        if pending_dir == 0 and pos_dir != 0:
            # Close spread
            fill_a = oa * (1.0 - slip if pos_dir == 1 else 1.0 + slip)
            fill_b = ob * (1.0 + slip if pos_dir == 1 else 1.0 - slip)
            pnl_a = pos_dir * (fill_a - entry_a) * qty_a
            pnl_b = -pos_dir * (fill_b - entry_b) * qty_b
            gross = pnl_a + pnl_b
            exit_side_a = "SELL" if pos_dir == 1 else "BUY"
            exit_side_b = "BUY" if pos_dir == 1 else "SELL"
            cost_exit = float(
                calculate_equity_costs(Decimal(str(round(qty_a * fill_a, 2))), side=exit_side_a, exchange="NSE").total
                + calculate_equity_costs(Decimal(str(round(qty_b * fill_b, 2))), side=exit_side_b, exchange="NSE").total
            )
            net = gross - entry_cost - cost_exit
            cash += gross - cost_exit
            trades.append({
                "id": f"PAIR-{len(trades) + 1:03d}",
                "side": "LONG_SPREAD" if pos_dir == 1 else "SHORT_SPREAD",
                "entry_date": entry_date,
                "exit_date": d,
                "qty_a": qty_a,
                "qty_b": qty_b,
                "gross_pnl": round(gross, 2),
                "costs": round(entry_cost + cost_exit, 2),
                "net_pnl": round(net, 2),
                "holding_bars": max(1, i - entry_idx),
                "return_pct": round(net / max(initial_capital * 0.5, 1.0), 6),
            })
            pos_dir = 0
            qty_a = qty_b = 0
            pending_dir = 999  # sentinel: no pending order

        elif pending_dir in {1, -1} and pos_dir == 0:
            hr = max(0.1, min(10.0, abs(pending_hr)))
            leg_budget = (
                min(max(cash * 0.30, 0.0), cash * 0.45)
                if cash < 112_000.0
                else max(cash * 0.30, 50_000.0)
            )
            qa = int(leg_budget // max(oa, 1.0))
            qb = int((leg_budget * min(hr, 1.5)) // max(ob, 1.0))
            if qa >= 1 and qb >= 1:
                fill_a = oa * (1.0 + slip if pending_dir == 1 else 1.0 - slip)
                fill_b = ob * (1.0 - slip if pending_dir == 1 else 1.0 + slip)
                entry_side_a = "BUY" if pending_dir == 1 else "SELL"
                entry_side_b = "SELL" if pending_dir == 1 else "BUY"
                entry_cost = float(
                    calculate_equity_costs(Decimal(str(round(qa * fill_a, 2))), side=entry_side_a, exchange="NSE").total
                    + calculate_equity_costs(Decimal(str(round(qb * fill_b, 2))), side=entry_side_b, exchange="NSE").total
                )
                cash -= entry_cost
                pos_dir = pending_dir
                qty_a, qty_b = qa, qb
                entry_a, entry_b = fill_a, fill_b
                entry_date = d
                entry_idx = i
            pending_dir = 999

        # Mark-to-market equity
        unreal = 0.0
        if pos_dir != 0:
            exposed += 1
            unreal = pos_dir * (ca - entry_a) * qty_a - pos_dir * (cb - entry_b) * qty_b
        eq_now = cash + unreal
        peak_eq = max(peak_eq, eq_now)
        dd_now = (eq_now / peak_eq) - 1.0 if peak_eq > 0 else 0.0
        equity_curve.append({
            "date": d,
            "equity": round(eq_now, 2),
            "benchmark": round(initial_capital, 2),
            "drawdown": round(dd_now, 6),
        })

        # Causal rolling OLS spread z-score for next bar open
        if i >= lookback:
            win_a = merged["close_a"].iloc[i - lookback : i + 1].to_numpy(dtype=float)
            win_b = merged["close_b"].iloc[i - lookback : i + 1].to_numpy(dtype=float)
            vb = float(np.var(win_b, ddof=1))
            hr_now = float(np.cov(win_a, win_b)[0, 1] / vb) if vb > 1e-12 else 1.0
            sp = win_a - hr_now * win_b
            sd = float(np.std(sp, ddof=1))
            z_now = float((sp[-1] - np.mean(sp)) / sd) if sd > 1e-9 else 0.0

            if pos_dir == 0:
                if z_now <= -entry_z:
                    pending_dir = 1
                    pending_hr = hr_now
                elif z_now >= entry_z:
                    pending_dir = -1
                    pending_hr = hr_now
            elif (pos_dir == 1 and z_now >= -exit_z) or (pos_dir == -1 and z_now <= exit_z):
                pending_dir = 0

    metrics = _compute_metrics(equity_curve, trades, initial_capital, exposed, len(merged))
    return {
        "cointegration": coint,
        "metrics": metrics,
        "equity_curve": equity_curve,
        "trades": list(reversed(trades)),
        "disclaimer": "Causal market-neutral 2-leg spread backtest (no short-borrow/margin interest assumed).",
    }
