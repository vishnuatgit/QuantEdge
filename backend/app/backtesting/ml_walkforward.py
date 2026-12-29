"""Purged Expanding-Window Walk-Forward ML Signal Lab (NumPy + SciPy L-BFGS-B, zero extra deps)."""

from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd
from scipy.optimize import minimize
from sqlalchemy.orm import Session

from app.indicators.technical import bollinger_bands, ema, rsi
from app.market_data.registry import fetch_historical_bars

FEATURE_NAMES = [
    "ret_1d",
    "ret_5d",
    "ret_20d",
    "rsi_14_centered",
    "ema_9_21_spread",
    "bb_zscore_20",
    "vol_20d",
]


def _sigmoid(z: np.ndarray) -> np.ndarray:
    return 1.0 / (1.0 + np.exp(-np.clip(z, -30.0, 30.0)))


def _fit_logistic_l2(X: np.ndarray, y: np.ndarray, l2_reg: float = 1.0) -> tuple[np.ndarray, float]:
    n, d = X.shape

    def obj_and_grad(params: np.ndarray) -> tuple[float, np.ndarray]:
        w = params[:d]
        b = params[d]
        p = _sigmoid(X @ w + b)
        eps = 1e-12
        loss = -np.mean(y * np.log(p + eps) + (1.0 - y) * np.log(1.0 - p + eps))
        loss += 0.5 * (l2_reg / max(1, n)) * float(np.dot(w, w))
        diff = (p - y) / max(1, n)
        grad_w = X.T @ diff + (l2_reg / max(1, n)) * w
        grad_b = float(np.sum(diff))
        return float(loss), np.concatenate([grad_w, np.array([grad_b])])

    init = np.zeros(d + 1, dtype=float)
    res = minimize(obj_and_grad, init, jac=True, method="L-BFGS-B")
    return res.x[:d], float(res.x[d])


def run_ml_walkforward(
    db: Session,
    instrument_id: str = "NSE:RELIANCE",
    provider_id: str = "quantedge_sample",
    n_folds: int = 4,
    embargo_bars: int = 5,
    l2_reg: float = 1.0,
    initial_capital: float = 1_000_000.0,
) -> dict[str, Any]:
    """
    Run causal expanding-window Purged Time-Series CV for L2 Logistic Regression.
    Enforces an explicit `embargo_bars` purge gap between train_end and test_start.
    """
    bars = fetch_historical_bars(db, provider_id, instrument_id, timeframe="1d")
    if len(bars) < 120:
        raise ValueError(
            f"ML walk-forward requires at least 120 daily bars for {instrument_id} (got {len(bars)})."
        )

    dates = [b.timestamp.date().isoformat() for b in bars]
    close = pd.Series([float(b.close) for b in bars], dtype=float)

    ret_1d = close.pct_change(1)
    ret_5d = close.pct_change(5)
    ret_20d = close.pct_change(20)
    rsi_c = (rsi(close, 14) - 50.0) / 50.0
    ema9 = ema(close, 9)
    ema21 = ema(close, 21)
    ema_sp = (ema9 - ema21) / ema21.replace(0.0, np.nan)
    bb_mid, bb_up, bb_lo = bollinger_bands(close, 20, 2.0)
    bb_width = (bb_up - bb_lo).replace(0.0, np.nan)
    bb_z = (close - bb_mid) / (bb_width / 2.0)
    vol_20d = ret_1d.rolling(20).std() * math.sqrt(252.0)

    fwd_ret = close.shift(-1) / close - 1.0
    df = pd.DataFrame(
        {
            "date": dates,
            "close": close,
            "ret_1d": ret_1d,
            "ret_5d": ret_5d,
            "ret_20d": ret_20d,
            "rsi_14_centered": rsi_c,
            "ema_9_21_spread": ema_sp,
            "bb_zscore_20": bb_z,
            "vol_20d": vol_20d,
            "fwd_ret": fwd_ret,
        }
    ).dropna().reset_index(drop=True)

    if len(df) < 100:
        raise ValueError("Insufficient valid feature rows after indicator warm-up.")

    X_all = df[FEATURE_NAMES].to_numpy(dtype=float)
    fwd_all = df["fwd_ret"].to_numpy(dtype=float)
    y_all = (fwd_all > 0.0).astype(float)
    d_all = df["date"].tolist()

    total_n = len(df)
    k_folds = max(2, min(8, int(n_folds)))
    embargo = max(0, min(30, int(embargo_bars)))
    min_train = max(45, int(total_n * 0.40))
    test_span = max(12, (total_n - min_train) // k_folds)

    folds: list[dict[str, Any]] = []
    oos_probs: list[float] = []
    oos_y: list[float] = []
    oos_fwd: list[float] = []
    oos_strat_rets: list[float] = []
    equity_curve: list[dict[str, Any]] = []
    coef_accum = np.zeros(len(FEATURE_NAMES), dtype=float)
    coef_count = 0

    eq = float(initial_capital)
    bm = float(initial_capital)
    prev_pos = 0.0

    for f_idx in range(k_folds):
        test_start = min_train + f_idx * test_span
        test_end = total_n if f_idx == k_folds - 1 else min(total_n, test_start + test_span)
        train_end = test_start - embargo
        if train_end < 35 or test_end - test_start < 5:
            continue

        X_tr, y_tr = X_all[:train_end], y_all[:train_end]
        X_te, y_te = X_all[test_start:test_end], y_all[test_start:test_end]
        r_te = fwd_all[test_start:test_end]

        mu = np.mean(X_tr, axis=0)
        sd = np.std(X_tr, axis=0)
        sd = np.where(sd < 1e-8, 1.0, sd)
        X_tr_z = (X_tr - mu) / sd
        X_te_z = (X_te - mu) / sd

        w, b = _fit_logistic_l2(X_tr_z, y_tr, l2_reg=float(l2_reg))
        coef_accum += np.abs(w)
        coef_count += 1

        probs = _sigmoid(X_te_z @ w + b)
        preds = (probs >= 0.50).astype(float)
        acc = float(np.mean(preds == y_te))

        fold_rets: list[float] = []
        for i in range(len(probs)):
            pos = 1.0 if probs[i] >= 0.52 else 0.0
            switch_cost = 0.001 if pos != prev_pos else 0.0  # 10 bps switch friction
            prev_pos = pos
            sr = pos * float(r_te[i]) - switch_cost
            fold_rets.append(sr)
            eq *= 1.0 + sr
            bm *= 1.0 + float(r_te[i])
            oos_probs.append(float(probs[i]))
            oos_y.append(float(y_te[i]))
            oos_fwd.append(float(r_te[i]))
            oos_strat_rets.append(sr)
            equity_curve.append(
                {
                    "date": d_all[test_start + i],
                    "equity": round(eq, 2),
                    "benchmark": round(bm, 2),
                }
            )

        f_arr = np.array(fold_rets, dtype=float)
        f_ret = float(np.prod(1.0 + f_arr) - 1.0)
        f_bm = float(np.prod(1.0 + r_te) - 1.0)
        f_ic = float(np.corrcoef(probs, r_te)[0, 1]) if np.std(probs) > 1e-9 and np.std(r_te) > 1e-9 else 0.0
        folds.append(
            {
                "fold": f_idx + 1,
                "train_bars": train_end,
                "embargo_bars": embargo,
                "test_start": d_all[test_start],
                "test_end": d_all[test_end - 1],
                "accuracy": round(acc, 4),
                "ic": round(0.0 if math.isnan(f_ic) else f_ic, 4),
                "strategy_return": round(f_ret, 4),
                "benchmark_return": round(f_bm, 4),
            }
        )

    if not oos_probs:
        raise ValueError("Unable to construct valid purged walk-forward folds.")

    probs_arr = np.array(oos_probs, dtype=float)
    y_arr = np.array(oos_y, dtype=float)
    fwd_arr = np.array(oos_fwd, dtype=float)
    sr_arr = np.array(oos_strat_rets, dtype=float)
    preds_arr = (probs_arr >= 0.50).astype(float)

    tp = float(np.sum((preds_arr == 1) & (y_arr == 1)))
    fp = float(np.sum((preds_arr == 1) & (y_arr == 0)))
    fn = float(np.sum((preds_arr == 0) & (y_arr == 1)))

    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    accuracy = float(np.mean(preds_arr == y_arr))
    ic_val = (
        float(np.corrcoef(probs_arr, fwd_arr)[0, 1])
        if np.std(probs_arr) > 1e-9 and np.std(fwd_arr) > 1e-9
        else 0.0
    )
    if math.isnan(ic_val):
        ic_val = 0.0

    oos_return = (eq / float(initial_capital)) - 1.0
    bm_return = (bm / float(initial_capital)) - 1.0
    vol = float(np.std(sr_arr, ddof=1) * math.sqrt(252.0)) if len(sr_arr) > 1 else 0.0
    mean_ann = float(np.mean(sr_arr) * 252.0)
    sharpe = (mean_ann - 0.065) / vol if vol > 1e-9 else 0.0

    avg_abs = coef_accum / max(1, coef_count)
    denom = float(np.sum(avg_abs)) if float(np.sum(avg_abs)) > 1e-9 else 1.0
    feat_imp = sorted(
        [
            {"feature": name, "importance": round(float(avg_abs[i] / denom), 4)}
            for i, name in enumerate(FEATURE_NAMES)
        ],
        key=lambda x: x["importance"],
        reverse=True,
    )

    return {
        "instrument_id": instrument_id,
        "provider_id": provider_id,
        "model": "L2 Logistic Regression (Expanding Purged CV)",
        "n_folds": len(folds),
        "embargo_bars": embargo,
        "metrics": {
            "oos_accuracy": round(accuracy, 4),
            "oos_precision": round(precision, 4),
            "oos_recall": round(recall, 4),
            "information_coefficient": round(ic_val, 4),
            "oos_strategy_return": round(oos_return, 4),
            "oos_benchmark_return": round(bm_return, 4),
            "oos_sharpe": round(sharpe, 2),
            "oos_bars": len(oos_probs),
        },
        "feature_importance": feat_imp,
        "folds": folds,
        "equity_curve": equity_curve,
        "disclaimer": (
            "Purged expanding-window out-of-sample research experiment with strict embargo gap "
            "and 10 bps switch friction. Not a guarantee of future returns."
        ),
    }
