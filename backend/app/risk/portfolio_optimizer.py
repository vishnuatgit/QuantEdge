"""
Institutional Portfolio Allocation Optimizer (INR).

Supports:
  - equal_weight
  - risk_parity (inverse-volatility weighting)
  - min_variance (ridge-regularized GMV long-only approximation)
  - max_sharpe (ridge-regularized tangency long-only approximation)

Includes per-asset max-weight capping and conservative volatility targeting
(never applies leverage above 100% — excess stays in cash reserve INR).
"""

from __future__ import annotations

import math
from typing import Any

import numpy as np
from sqlalchemy.orm import Session

from app.market_data.registry import fetch_historical_bars, get_provider

RISK_FREE_RATE_INDIA = 0.065
DEFAULT_UNIVERSE = [
    "NSE:RELIANCE",
    "NSE:HDFCBANK",
    "NSE:ICICIBANK",
    "NSE:INFY",
    "NSE:TCS",
    "NSE:SUNPHARMA",
    "NSE:BHARTIARTL",
    "NSE:ITC",
]


def _cap_and_renormalize(weights: np.ndarray, max_weight: float) -> np.ndarray:
    n = len(weights)
    w = np.clip(weights.astype(float), 0.0, None)
    if np.sum(w) <= 0:
        w = np.ones(n, dtype=float) / n
    else:
        w = w / np.sum(w)

    eff_cap = max(float(max_weight), 1.0 / n)
    for _ in range(25):
        over = w > eff_cap + 1e-12
        if not np.any(over):
            break
        excess = float(np.sum(w[over] - eff_cap))
        w[over] = eff_cap
        under = ~over
        under_sum = float(np.sum(w[under]))
        if under_sum <= 1e-12:
            break
        w[under] += excess * (w[under] / under_sum)
    total = float(np.sum(w))
    return w / total if total > 0 else np.ones(n, dtype=float) / n


def optimize_portfolio_allocation(
    db: Session,
    symbols: list[str] | None = None,
    method: str = "risk_parity",
    capital_inr: float = 1_000_000.0,
    max_weight: float = 0.25,
    target_volatility: float = 0.14,
    provider_id: str = "quantedge_sample",
) -> dict[str, Any]:
    """Compute institutional long-only portfolio allocation weights & INR share targets."""
    method_key = method.lower()
    if method_key not in {"equal_weight", "risk_parity", "min_variance", "max_sharpe"}:
        raise ValueError(
            f"Unsupported allocation method '{method}'. "
            "Supported: equal_weight, risk_parity, min_variance, max_sharpe."
        )

    universe = list(dict.fromkeys(symbols or DEFAULT_UNIVERSE))
    series_map: dict[str, np.ndarray] = {}
    fallback_prices: dict[str, float] = {}

    for iid in universe:
        try:
            bars = fetch_historical_bars(db, provider_id, iid, timeframe="1d")
            closes = np.array([float(b.close) for b in bars[-180:]], dtype=float)
            if len(closes) >= 30:
                series_map[iid] = np.diff(closes) / closes[:-1]
                fallback_prices[iid] = float(closes[-1])
        except Exception:
            continue

    valid_ids = list(series_map.keys())
    if len(valid_ids) < 2:
        raise ValueError("Portfolio optimization requires at least 2 valid instruments with >=30 historical bars.")

    min_len = min(len(series_map[iid]) for iid in valid_ids)
    ret_mat = np.vstack([series_map[iid][-min_len:] for iid in valid_ids])  # (n, T)
    n = len(valid_ids)

    mu = np.mean(ret_mat, axis=1) * 252.0
    cov = np.cov(ret_mat) * 252.0
    if cov.ndim == 0:
        cov = np.array([[float(cov)]])
    vols = np.sqrt(np.maximum(np.diag(cov), 1e-10))
    cov_reg = cov + np.eye(n) * 1e-4

    if method_key == "equal_weight":
        raw_w = np.ones(n, dtype=float) / n
    elif method_key == "risk_parity":
        inv_vol = 1.0 / np.maximum(vols, 1e-6)
        raw_w = inv_vol / np.sum(inv_vol)
    elif method_key == "min_variance":
        ones = np.ones(n, dtype=float)
        inv_cov_ones = np.linalg.solve(cov_reg, ones)
        raw_w = np.clip(inv_cov_ones, 0.0, None)
    else:  # max_sharpe
        excess_mu = np.maximum(mu - RISK_FREE_RATE_INDIA, 0.005)
        raw_tang = np.linalg.solve(cov_reg, excess_mu)
        raw_w = np.clip(raw_tang, 0.0, None)

    w = _cap_and_renormalize(raw_w, max_weight=max_weight)
    raw_port_ret = float(w @ mu)
    raw_port_vol = float(math.sqrt(max(0.0, float(w @ cov @ w))))
    weighted_avg_vol = float(w @ vols)
    div_ratio = round(weighted_avg_vol / raw_port_vol, 3) if raw_port_vol > 1e-9 else 1.0

    # Conservative volatility targeting (never lever > 100%)
    invest_scale = 1.0
    if target_volatility > 0 and raw_port_vol > 1e-6:
        invest_scale = min(1.0, float(target_volatility) / raw_port_vol)

    invested_cap = round(float(capital_inr) * invest_scale, 2)
    cash_reserve = round(max(0.0, float(capital_inr) - invested_cap), 2)
    eff_ret = raw_port_ret * invest_scale + RISK_FREE_RATE_INDIA * (1.0 - invest_scale)
    eff_vol = raw_port_vol * invest_scale
    eff_sharpe = (eff_ret - RISK_FREE_RATE_INDIA) / eff_vol if eff_vol > 1e-9 else 0.0

    # Overlay real NSE CSV LTPs where available
    nse_prices: dict[str, float] = {}
    try:
        nse_quotes = get_provider("nse_market_watch").get_quotes(valid_ids)
        for q in nse_quotes:
            nse_prices[q.instrument_id] = float(q.last_price)
    except Exception:
        pass

    allocations: list[dict[str, Any]] = []
    for i, iid in enumerate(valid_ids):
        target_inr = round(invested_cap * float(w[i]), 2)
        if iid in nse_prices and nse_prices[iid] > 0:
            ref_price = nse_prices[iid]
            p_src = "CSV_IMPORTED"
        else:
            ref_price = fallback_prices[iid]
            p_src = "SIMULATED"
        est_shares = int(target_inr // ref_price) if ref_price > 0 else 0
        allocations.append(
            {
                "instrument_id": iid,
                "symbol": iid.split(":")[-1],
                "weight_pct": round(float(w[i]) * 100.0, 2),
                "target_inr": target_inr,
                "reference_price": round(ref_price, 2),
                "price_source": p_src,
                "estimated_shares": est_shares,
                "annualized_vol": round(float(vols[i]) * 100.0, 2),
            }
        )
    allocations.sort(key=lambda r: r["weight_pct"], reverse=True)

    return {
        "method": method_key,
        "capital_inr": round(float(capital_inr), 2),
        "invested_capital_inr": invested_cap,
        "cash_reserve_inr": cash_reserve,
        "cash_reserve_pct": round((cash_reserve / max(float(capital_inr), 1.0)) * 100.0, 2),
        "expected_annual_return": round(eff_ret, 4),
        "expected_annual_volatility": round(eff_vol, 4),
        "expected_sharpe": round(eff_sharpe, 2),
        "diversification_ratio": div_ratio,
        "target_volatility": round(float(target_volatility), 4),
        "max_weight": round(float(max_weight), 4),
        "allocations": allocations,
        "disclaimer": (
            "Quantitative covariance optimization using trailing 180 daily bars (Rf = 6.5% India T-bill proxy). "
            "No leverage applied; share counts priced from NSE CSV snapshot where available."
        ),
    }
