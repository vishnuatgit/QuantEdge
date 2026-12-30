"""
Authentic Quantitative Research & Walk-Forward Parameter Optimizer.

Principles (Anti-Overfitting & Institutional Discipline):
  1. Walk-Forward IS -> OOS Selection: Parameters are scored on Out-of-Sample (OOS)
     risk-adjusted performance and IS->OOS consistency — NEVER by naive in-sample
     curve-fitting.
  2. Robustness Score: Penalizes large IS-to-OOS Sharpe degradation and low trade counts.
  3. Multi-Strategy Ensemble: Combines uncorrelated sleeves (e.g. Momentum + Mean Reversion)
     on ₹10,00,000 capital with strict Indian statutory cost accounting and zero look-ahead.
"""

from dataclasses import dataclass
import math
import numpy as np

from app.backtesting.engine import (
    BacktestParameters,
    RISK_FREE_RATE_INDIA,
    _monthly_returns,
    _run_core_simulation,
    bars_to_dataframe,
    run_portfolio_backtest,
)
from app.market_data.base import OHLCVBar


CURATED_PARAM_GRIDS: dict[str, list[dict]] = {
    "ema_crossover": [
        {"fast_period": 8, "slow_period": 21},
        {"fast_period": 10, "slow_period": 30},
        {"fast_period": 12, "slow_period": 26},
        {"fast_period": 20, "slow_period": 50},
    ],
    "rsi_mean_reversion": [
        {"rsi_period": 14, "oversold": 25, "overbought": 65},
        {"rsi_period": 14, "oversold": 30, "overbought": 65},
        {"rsi_period": 14, "oversold": 35, "overbought": 70},
        {"rsi_period": 10, "oversold": 28, "overbought": 68},
    ],
    "bollinger_reversal": [
        {"period": 20, "num_std": 1.8},
        {"period": 20, "num_std": 2.0},
        {"period": 20, "num_std": 2.2},
        {"period": 15, "num_std": 2.0},
    ],
    "macd_momentum": [
        {"fast_period": 8, "slow_period": 21, "signal_period": 7},
        {"fast_period": 12, "slow_period": 26, "signal_period": 9},
        {"fast_period": 10, "slow_period": 24, "signal_period": 8},
        {"fast_period": 15, "slow_period": 30, "signal_period": 9},
    ],
    "donchian_breakout": [
        {"lookback_period": 15, "exit_period": 8},
        {"lookback_period": 20, "exit_period": 10},
        {"lookback_period": 30, "exit_period": 15},
        {"lookback_period": 40, "exit_period": 20},
    ],
    "supertrend_trend": [
        {"atr_period": 7, "multiplier": 2.5, "adx_threshold": 15},
        {"atr_period": 10, "multiplier": 3.0, "adx_threshold": 18},
        {"atr_period": 14, "multiplier": 3.0, "adx_threshold": 20},
        {"atr_period": 10, "multiplier": 2.0, "adx_threshold": 15},
    ],
    "sma_crossover": [
        {"fast_period": 10, "slow_period": 30},
        {"fast_period": 15, "slow_period": 45},
        {"fast_period": 20, "slow_period": 50},
        {"fast_period": 25, "slow_period": 60},
    ],
    "roc_momentum": [
        {"roc_period": 10, "roc_threshold": 2.5, "trend_period": 20},
        {"roc_period": 12, "roc_threshold": 3.0, "trend_period": 30},
        {"roc_period": 15, "roc_threshold": 4.0, "trend_period": 30},
        {"roc_period": 20, "roc_threshold": 5.0, "trend_period": 40},
    ],
    "vwap_reversion": [
        {"z_window": 15, "entry_z": 1.2},
        {"z_window": 20, "entry_z": 1.5},
        {"z_window": 25, "entry_z": 1.8},
        {"z_window": 30, "entry_z": 1.5},
    ],
    "opening_range_breakout": [
        {"lookback_period": 8, "exit_period": 4, "volume_mult": 1.0},
        {"lookback_period": 10, "exit_period": 5, "volume_mult": 1.1},
        {"lookback_period": 14, "exit_period": 7, "volume_mult": 1.2},
        {"lookback_period": 20, "exit_period": 10, "volume_mult": 1.0},
    ],
    "pairs_trading": [
        {"lookback_period": 20, "entry_z": 1.4},
        {"lookback_period": 25, "entry_z": 1.6},
        {"lookback_period": 30, "entry_z": 1.8},
        {"lookback_period": 35, "entry_z": 2.0},
    ],
}


def optimize_strategy_walk_forward(
    bars: list[OHLCVBar],
    strategy_key: str,
    initial_capital: float = 1_000_000.0,
    is_fraction: float = 0.70,
    exchange: str = "NSE",
) -> dict:
    """
    Evaluate a curated parameter grid using strict chronological IS (70%) / OOS (30%) split.
    Ranks parameter sets by an anti-overfitting Robustness Score combining OOS Sharpe,
    OOS Return, and a penalty for IS->OOS Sharpe collapse.
    """
    if strategy_key not in CURATED_PARAM_GRIDS:
        raise ValueError(f"No curated parameter grid for strategy_key='{strategy_key}'.")

    df = bars_to_dataframe(bars)
    if len(df) < 100:
        raise ValueError("Need at least 100 historical bars for walk-forward optimization.")

    split = int(len(df) * is_fraction)
    is_df = df.iloc[:split].reset_index(drop=True)
    oos_df = df.iloc[split:].reset_index(drop=True)
    if len(is_df) < 35 or len(oos_df) < 35:
        raise ValueError(
            f"Need at least 35 bars in both in-sample ({len(is_df)}) and out-of-sample ({len(oos_df)}) windows "
            "for walk-forward optimization."
        )

    candidates: list[dict] = []
    for params in CURATED_PARAM_GRIDS[strategy_key]:
        cfg = BacktestParameters(
            strategy_key=strategy_key,
            params=params,
            initial_capital=initial_capital,
            exchange=exchange,
            include_validation=False,
        )
        _, _, is_m = _run_core_simulation(is_df, cfg)
        _, _, oos_m = _run_core_simulation(oos_df, cfg)

        is_sharpe = float(is_m.get("sharpe_ratio", 0.0))
        oos_sharpe = float(oos_m.get("sharpe_ratio", 0.0))
        oos_ret = float(oos_m.get("total_return", 0.0))
        oos_dd = abs(float(oos_m.get("max_drawdown", 0.0)))
        oos_trades = int(oos_m.get("total_trades", 0))

        # Penalize IS->OOS degradation and tiny sample sizes
        decay_penalty = max(0.0, is_sharpe - oos_sharpe) * 0.35
        sample_penalty = 0.5 if oos_trades < 3 else 0.0
        robustness_score = round(oos_sharpe + (oos_ret * 2.0) - (oos_dd * 1.5) - decay_penalty - sample_penalty, 4)

        overfit_flag = (is_sharpe > 0.75 and oos_sharpe < 0.0) or oos_trades < 2
        candidates.append(
            {
                "parameters": params,
                "robustness_score": robustness_score,
                "overfitting_risk": "HIGH" if overfit_flag else "LOW_TO_MODERATE",
                "in_sample": {
                    "total_return": is_m.get("total_return", 0.0),
                    "sharpe_ratio": is_sharpe,
                    "max_drawdown": is_m.get("max_drawdown", 0.0),
                    "trades": is_m.get("total_trades", 0),
                },
                "out_of_sample": {
                    "total_return": oos_ret,
                    "sharpe_ratio": oos_sharpe,
                    "max_drawdown": oos_m.get("max_drawdown", 0.0),
                    "trades": oos_trades,
                },
            }
        )

    candidates.sort(key=lambda c: c["robustness_score"], reverse=True)
    return {
        "strategy_key": strategy_key,
        "methodology": "Chronological 70% In-Sample / 30% Out-of-Sample walk-forward screening ranked by anti-overfitting Robustness Score.",
        "is_window": f"{is_df.iloc[0]['date']} -> {is_df.iloc[-1]['date']}",
        "oos_window": f"{oos_df.iloc[0]['date']} -> {oos_df.iloc[-1]['date']}",
        "recommended_parameters": candidates[0]["parameters"],
        "candidates": candidates,
        "disclaimer": "Out-of-sample parameter selection reduces—but does not eliminate—overfitting risk. Never a guarantee of future profits.",
    }


def run_multi_strategy_ensemble(
    bars_by_instrument: dict[str, list[OHLCVBar]],
    initial_capital: float = 1_000_000.0,
    benchmark_bars: list[OHLCVBar] | None = None,
) -> dict:
    """
    Combine 3 uncorrelated systematic sleeves on ₹10,00,000 capital:
      - 50% MACD Momentum (directional swing capture)
      - 30% Bollinger Band Reversal (mean-reversion dip capture)
      - 20% RSI Mean Reversion (deep oversold bounce sleeve)
    Each sleeve runs chronologically with next-bar-open fills, Indian statutory costs,
    and strict exposure caps; equity curves are combined date-by-date.
    """
    sleeves_spec = [
        ("MACD Momentum (12/26/9)", "macd_momentum", {"fast_period": 12, "slow_period": 26, "signal_period": 9}, 0.50),
        ("Bollinger Reversal (20, 2σ)", "bollinger_reversal", {"period": 20, "num_std": 2.0}, 0.30),
        ("RSI Mean Reversion (14)", "rsi_mean_reversion", {"rsi_period": 14, "oversold": 30, "overbought": 65}, 0.20),
    ]

    sleeve_results = []
    combined_by_date: dict[str, float] = {}
    bench_by_date: dict[str, float] = {}
    total_trades = 0

    for label, skey, params, weight in sleeves_spec:
        sleeve_cap = initial_capital * weight
        res = run_portfolio_backtest(
            bars_by_instrument=bars_by_instrument,
            strategy_key=skey,
            params=params,
            initial_capital=sleeve_cap,
            max_open_positions=4,
            max_exposure_pct=0.75,
            stop_loss_pct=0.035,
            take_profit_pct=0.10,
            benchmark_bars=benchmark_bars,
        )
        m = res["metrics"]
        total_trades += int(m.get("total_trades", 0))
        sleeve_results.append(
            {
                "name": label,
                "strategy_key": skey,
                "weight_pct": weight,
                "allocated_capital_inr": round(sleeve_cap, 2),
                "ending_equity_inr": m["final_equity"],
                "net_pnl_inr": round(m["final_equity"] - sleeve_cap, 2),
                "total_return": m["total_return"],
                "sharpe_ratio": m["sharpe_ratio"],
                "max_drawdown": m["max_drawdown"],
                "trades": m["total_trades"],
            }
        )
        for pt in res["equity_curve"]:
            d = pt["date"]
            combined_by_date[d] = combined_by_date.get(d, 0.0) + pt["equity"]
            if d not in bench_by_date:
                bench_by_date[d] = pt["benchmark"] / weight

    dates = sorted(combined_by_date.keys())
    eq_arr = np.array([combined_by_date[d] for d in dates], dtype=float)
    peaks = np.maximum.accumulate(eq_arr)
    dd_arr = (eq_arr / np.where(peaks == 0, 1.0, peaks)) - 1.0

    rets = np.diff(eq_arr) / np.where(eq_arr[:-1] == 0, 1.0, eq_arr[:-1]) if len(eq_arr) > 1 else np.array([0.0])
    vol = float(np.std(rets, ddof=1) * math.sqrt(252.0)) if len(rets) > 1 else 0.0
    mean_ann = float(np.mean(rets) * 252.0) if len(rets) > 0 else 0.0
    sharpe = (mean_ann - RISK_FREE_RATE_INDIA) / vol if vol > 1e-9 else 0.0
    final_eq = float(eq_arr[-1])
    total_ret = (final_eq / initial_capital) - 1.0
    max_dd = float(np.min(dd_arr))
    years = max(len(eq_arr) / 252.0, 1.0 / 252.0)
    cagr = (final_eq / initial_capital) ** (1.0 / years) - 1.0

    equity_curve = [
        {
            "date": d,
            "equity": round(float(eq_arr[i]), 2),
            "benchmark": round(float(bench_by_date.get(d, initial_capital)), 2),
            "drawdown": round(float(dd_arr[i]), 6),
        }
        for i, d in enumerate(dates)
    ]

    return {
        "methodology": "Multi-Strategy Risk-Diversified Ensemble (50% Momentum + 30% Bollinger Reversal + 20% RSI Mean Reversion) on ₹10,00,000 INR.",
        "disclaimer": "Simulated multi-strategy performance is a statistical estimate; past or sample performance never guarantees future returns.",
        "metrics": {
            "initial_capital": round(initial_capital, 2),
            "final_equity": round(final_eq, 2),
            "net_pnl_inr": round(final_eq - initial_capital, 2),
            "total_return": round(total_ret, 6),
            "cagr": round(cagr, 6),
            "sharpe_ratio": round(sharpe, 4),
            "max_drawdown": round(max_dd, 6),
            "annualized_volatility": round(vol, 6),
            "total_trades": total_trades,
        },
        "sleeves": sleeve_results,
        "equity_curve": equity_curve,
        "monthly_returns": _monthly_returns(equity_curve),
    }
