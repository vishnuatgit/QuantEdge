"""
QuantEdge Intelligence Engine (v2.0.0).

Deterministic, data-grounded quantitative intelligence layer:
  1. Market Regime Detector (realized volatility, EMA trend spread, NSE 52W & NIFTY breadth)
  2. Strategy Health & Degradation Monitor (regime fit, Sharpe, drawdown, overfitting flags)
  3. NIFTY 50 Quantitative Screener & Anomaly Scanner (official CSV_IMPORTED Market Watch + Pre-Open)
  4. Grounded Quantitative Research Q&A (zero hallucination, explicit provenance citations)
"""

from __future__ import annotations

import math
from typing import Any

import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.accounting.ledger import compute_account_snapshot, get_workspace_account
from app.market_data.nse_pulse import load_nse_market_pulse
from app.market_data.registry import fetch_historical_bars
from app.models.entities import BacktestRunModel, StrategyModel
from app.risk.manager import compute_portfolio_risk_analytics


def _ema_last(values: np.ndarray, span: int) -> float:
    if len(values) == 0:
        return 0.0
    alpha = 2.0 / (span + 1.0)
    ema_val = float(values[0])
    for v in values[1:]:
        ema_val = alpha * float(v) + (1.0 - alpha) * ema_val
    return ema_val


def compute_market_regime(
    db: Session,
    provider_id: str = "quantedge_sample",
) -> dict[str, Any]:
    """Classify the current Indian equity market regime using volatility, trend & NSE breadth."""
    data_sources: list[str] = []
    bars = []
    for candidate in ("NSE:NIFTY50", "NSE:RELIANCE"):
        try:
            bars = fetch_historical_bars(db, provider_id, candidate, timeframe="1d")
            if len(bars) >= 55:
                data_sources.append(f"{candidate} ({provider_id})")
                break
        except Exception:
            continue

    vol_20d = 0.14
    vol_60d = 0.14
    ema_spread = 0.0
    ret_20d = 0.0
    if len(bars) >= 55:
        closes = np.array([float(b.close) for b in bars[-120:]], dtype=float)
        rets = np.diff(closes) / closes[:-1]
        if len(rets) >= 20:
            vol_20d = float(np.std(rets[-20:], ddof=1) * math.sqrt(252.0))
            ret_20d = float((closes[-1] / closes[-21]) - 1.0)
        if len(rets) >= 60:
            vol_60d = float(np.std(rets[-60:], ddof=1) * math.sqrt(252.0))
        ema20 = _ema_last(closes, 20)
        ema50 = _ema_last(closes, 50)
        if ema50 > 0:
            ema_spread = float((ema20 - ema50) / ema50)

    pulse = load_nse_market_pulse()
    p_sum = pulse.get("summary", {})
    idx_row = pulse.get("nifty50_index")
    hl_ratio = float(p_sum.get("high_low_ratio", 1.0))
    n_adv = int(p_sum.get("nifty50_advances", 0))
    n_dec = int(p_sum.get("nifty50_declines", 0))
    n_ltp = float(idx_row["ltp"]) if idx_row else 0.0
    n_chg_pct = float(idx_row["change_pct"]) if idx_row else 0.0
    if idx_row:
        data_sources.append(f"NSE Market Pulse CSV ({pulse.get('as_of', '')})")

    if ret_20d < -0.03 or (vol_20d > 0.22 and ema_spread < 0):
        regime = "RISK_OFF_DRAWDOWN"
        label = "Risk-Off / Drawdown Regime"
        confidence = round(min(0.95, 0.65 + abs(ret_20d) * 2.5 + (0.08 if hl_ratio < 0.5 else 0.0)), 2)
        recommended = ["Mean Reversion", "Statistical", "Volatility", "Defensive"]
        summary = (
            "Elevated downside pressure or negative trend momentum detected. Favor mean-reversion, "
            "market-neutral pairs, tighter stops, and reduced portfolio exposure."
        )
    elif vol_20d >= 0.18 and abs(ema_spread) >= 0.008:
        regime = "HIGH_VOL_TREND"
        label = "High-Volatility Trending Regime"
        confidence = round(min(0.92, 0.60 + abs(ema_spread) * 6.0 + (vol_20d - 0.18)), 2)
        recommended = ["Breakout", "Volatility", "Trend Following"]
        summary = (
            "Strong directional spread accompanied by elevated realized volatility. Favor volatility-adjusted "
            "breakouts, Donchian/ATR-sized trend systems, and avoid tight unhedged mean-reversion shorts."
        )
    elif vol_20d < 0.18 and abs(ema_spread) >= 0.008:
        regime = "LOW_VOL_TREND"
        label = "Low-Volatility Trending Regime"
        confidence = round(min(0.92, 0.62 + abs(ema_spread) * 8.0), 2)
        recommended = ["Trend Following", "Momentum", "Breakout"]
        summary = (
            "Contained volatility with clear directional EMA alignment. Favor EMA/MACD trend-following "
            "and momentum continuation strategies with systematic trailing stops."
        )
    else:
        regime = "MEAN_REVERTING_RANGE"
        label = "Mean-Reverting / Range-Bound Regime"
        confidence = round(min(0.88, 0.58 + max(0.0, 0.015 - abs(ema_spread)) * 12.0), 2)
        recommended = ["Mean Reversion", "Statistical", "Options"]
        summary = (
            "Contained trend spread and moderate volatility suggest choppy range-bound action. Favor "
            "RSI/Bollinger mean reversion, cointegrated pairs, and defined-risk theta spreads."
        )

    return {
        "regime": regime,
        "label": label,
        "confidence": confidence,
        "summary": summary,
        "metrics": {
            "vol_20d_pct": round(vol_20d * 100.0, 2),
            "vol_60d_pct": round(vol_60d * 100.0, 2),
            "ema_spread_pct": round(ema_spread * 100.0, 2),
            "return_20d_pct": round(ret_20d * 100.0, 2),
            "breadth_hl_ratio": round(hl_ratio, 3),
            "nifty50_advances": n_adv,
            "nifty50_declines": n_dec,
            "nifty50_ltp": round(n_ltp, 2),
            "nifty50_change_pct": round(n_chg_pct, 2),
        },
        "recommended_families": recommended,
        "data_sources": data_sources,
    }


def _category_fits_regime(category: str, recommended: list[str]) -> str:
    cat_l = (category or "").lower()
    for rec in recommended:
        rec_l = rec.lower()
        if rec_l in cat_l or cat_l in rec_l:
            return "HIGH"
    if any(k in cat_l for k in ("momentum", "trend", "mean", "breakout", "stat")):
        return "MEDIUM"
    return "LOW"


def compute_strategy_health(
    db: Session,
    workspace_id: str,
    regime_info: dict[str, Any],
) -> dict[str, Any]:
    """Evaluate health, regime fit & degradation warnings across workspace strategies."""
    strategies = list(
        db.scalars(
            select(StrategyModel)
            .where(StrategyModel.workspace_id.in_([workspace_id, "global"]))
            .order_by(StrategyModel.created_at.desc())
        )
    )
    runs = list(
        db.scalars(
            select(BacktestRunModel)
            .where(BacktestRunModel.workspace_id == workspace_id)
            .order_by(BacktestRunModel.created_at.desc())
            .limit(100)
        )
    )
    latest_run_by_strategy: dict[str, BacktestRunModel] = {}
    for r in runs:
        if r.strategy_id not in latest_run_by_strategy:
            latest_run_by_strategy[r.strategy_id] = r

    recommended = regime_info.get("recommended_families", [])
    evaluated: list[dict[str, Any]] = []
    counts = {"total": len(strategies), "healthy": 0, "watch": 0, "degraded": 0, "untested": 0}

    for stg in strategies:
        latest_run = latest_run_by_strategy.get(stg.id)
        metrics = (latest_run.metrics if latest_run else None) or stg.last_backtest_metrics
        warnings = list(latest_run.warnings) if (latest_run and latest_run.warnings) else []
        regime_fit = _category_fits_regime(stg.category, recommended)
        alerts: list[str] = []

        if not metrics:
            counts["untested"] += 1
            evaluated.append(
                {
                    "id": stg.id,
                    "name": stg.name,
                    "category": stg.category,
                    "lifecycle_status": stg.lifecycle_status,
                    "health_score": None,
                    "health_status": "UNTESTED",
                    "regime_fit": regime_fit,
                    "sharpe_ratio": None,
                    "max_drawdown": None,
                    "total_return": None,
                    "alerts": ["No persisted backtest metrics yet — run Backtesting Studio."],
                    "recommendation": "Run a chronological backtest before paper deployment.",
                }
            )
            continue

        sharpe = float(metrics.get("sharpe_ratio", 0.0))
        max_dd = float(metrics.get("max_drawdown", 0.0))
        win_rate = float(metrics.get("win_rate", 0.0))
        profit_factor = float(metrics.get("profit_factor", 1.0))
        tot_ret = float(metrics.get("total_return", 0.0))

        score = 50.0
        # Sharpe contribution (-25 to +25)
        score += max(-25.0, min(25.0, sharpe * 14.0))
        # Drawdown penalty (0 to -25)
        dd_abs = abs(max_dd)
        if dd_abs > 0.25:
            score -= 22.0
            alerts.append(f"Deep max drawdown ({max_dd * 100:.1f}%).")
        elif dd_abs > 0.15:
            score -= 10.0
            alerts.append(f"Elevated drawdown ({max_dd * 100:.1f}%).")
        elif dd_abs <= 0.08:
            score += 8.0

        # Win rate / profit factor bonus
        if profit_factor >= 1.5:
            score += 10.0
        elif profit_factor < 1.0:
            score -= 12.0
            alerts.append(f"Profit factor below breakeven ({profit_factor:.2f}).")
        if win_rate >= 0.52:
            score += 5.0

        # Regime alignment
        if regime_fit == "HIGH":
            score += 10.0
        elif regime_fit == "LOW":
            score -= 8.0
            alerts.append(f"Low fit with current {regime_info['label']}.")

        # Overfitting warnings penalty
        if warnings:
            score -= min(18.0, len(warnings) * 6.0)
            alerts.append(f"{len(warnings)} backtest validation warning(s) flagged.")

        score = round(max(0.0, min(100.0, score)), 1)
        if score >= 70.0:
            h_status = "HEALTHY"
            counts["healthy"] += 1
            rec = "Suitable for paper allocation under current risk limits."
        elif score >= 45.0:
            h_status = "WATCH"
            counts["watch"] += 1
            rec = "Monitor live slippage & re-validate with Walk-Forward Optimizer."
        else:
            h_status = "DEGRADED"
            counts["degraded"] += 1
            rec = "Pause deployment and review parameters / regime fit."

        evaluated.append(
            {
                "id": stg.id,
                "name": stg.name,
                "category": stg.category,
                "lifecycle_status": stg.lifecycle_status,
                "health_score": score,
                "health_status": h_status,
                "regime_fit": regime_fit,
                "sharpe_ratio": round(sharpe, 2),
                "max_drawdown": round(max_dd, 4),
                "total_return": round(tot_ret, 4),
                "alerts": alerts,
                "recommendation": rec,
            }
        )

    evaluated.sort(
        key=lambda x: (
            {"DEGRADED": 0, "WATCH": 1, "HEALTHY": 2, "UNTESTED": 3}[x["health_status"]],
            -(x["health_score"] if x["health_score"] is not None else -1.0),
        )
    )
    return {
        "regime": regime_info["regime"],
        "regime_label": regime_info["label"],
        "summary": counts,
        "strategies": evaluated,
    }


def compute_quant_screener(
    preset: str = "all",
    search: str = "",
    limit: int = 50,
) -> dict[str, Any]:
    """Filter & rank NIFTY 50 constituents using official CSV Market Watch + Pre-Open snapshots."""
    pulse = load_nse_market_pulse()
    constituents = pulse.get("nifty50_constituents", [])
    preopen_by_sym = {r["symbol"]: r for r in pulse.get("preopen_market", [])}

    enriched: list[dict[str, Any]] = []
    for row in constituents:
        sym = row["symbol"]
        ltp = float(row["ltp"])
        w52h = float(row.get("week52_high") or 0.0)
        w52l = float(row.get("week52_low") or 0.0)
        high = float(row.get("high") or ltp)
        low = float(row.get("low") or ltp)
        prev_c = float(row.get("prev_close") or ltp)
        val_cr = float(row.get("value_cr") or 0.0)
        c30 = float(row.get("chng_30d_pct") or 0.0)
        c365 = float(row.get("chng_365d_pct") or 0.0)

        dist_h = round(((ltp - w52h) / w52h) * 100.0, 2) if w52h > 0 else 0.0
        dist_l = round(((ltp - w52l) / w52l) * 100.0, 2) if w52l > 0 else 0.0
        range_pct = round(((high - low) / prev_c) * 100.0, 2) if prev_c > 0 else 0.0

        po = preopen_by_sym.get(sym)
        po_gap = float(po.get("change_pct") or 0.0) if po else 0.0
        po_imb = int(po.get("imbalance_qty") or 0) if po else 0
        ffm_cap_cr = float(po.get("ffm_cap_cr") or 0.0) if po else 0.0

        tags: list[str] = []
        if dist_h >= -3.0:
            tags.append("NEAR_52W_HIGH")
        if dist_l <= 3.0:
            tags.append("NEAR_52W_LOW")
        if val_cr >= 600.0:
            tags.append("HIGH_TURNOVER")
        if range_pct >= 2.5:
            tags.append("WIDE_RANGE")
        if abs(po_gap) >= 0.7:
            tags.append("PREOPEN_GAP")
        if po_imb > 0:
            tags.append("PREOPEN_IMBALANCE")
        if c30 >= 5.0:
            tags.append("STRONG_30D")

        momentum_score = round(0.5 * c30 + 0.3 * (c365 / 4.0) + 0.2 * float(row["change_pct"]), 2)
        enriched.append(
            {
                "symbol": sym,
                "instrument_id": f"NSE:{sym}",
                "ltp": ltp,
                "change_pct": float(row["change_pct"]),
                "volume": int(row["volume"]),
                "value_cr": val_cr,
                "week52_high": w52h,
                "week52_low": w52l,
                "dist_from_52w_high_pct": dist_h,
                "dist_from_52w_low_pct": dist_l,
                "intraday_range_pct": range_pct,
                "chng_30d_pct": c30,
                "chng_365d_pct": c365,
                "preopen_gap_pct": round(po_gap, 2),
                "preopen_imbalance_qty": po_imb,
                "ffm_cap_cr": round(ffm_cap_cr, 2),
                "momentum_score": momentum_score,
                "anomaly_tags": tags,
                "data_classification": "CSV_IMPORTED",
            }
        )

    counts = {
        "all": len(enriched),
        "near_52w_high": sum(1 for r in enriched if "NEAR_52W_HIGH" in r["anomaly_tags"]),
        "near_52w_low": sum(1 for r in enriched if "NEAR_52W_LOW" in r["anomaly_tags"]),
        "momentum_leaders": sum(1 for r in enriched if r["momentum_score"] > 1.0),
        "high_turnover": sum(1 for r in enriched if "HIGH_TURNOVER" in r["anomaly_tags"]),
        "unusual_activity": sum(
            1
            for r in enriched
            if any(t in r["anomaly_tags"] for t in ("WIDE_RANGE", "PREOPEN_GAP", "PREOPEN_IMBALANCE"))
        ),
    }

    p_key = preset.lower()
    if p_key == "near_52w_high":
        filtered = [r for r in enriched if "NEAR_52W_HIGH" in r["anomaly_tags"]]
        filtered.sort(key=lambda r: r["dist_from_52w_high_pct"], reverse=True)
    elif p_key == "near_52w_low":
        filtered = [r for r in enriched if "NEAR_52W_LOW" in r["anomaly_tags"]]
        filtered.sort(key=lambda r: r["dist_from_52w_low_pct"])
    elif p_key == "momentum_leaders":
        filtered = [r for r in enriched if r["momentum_score"] > 1.0]
        filtered.sort(key=lambda r: r["momentum_score"], reverse=True)
    elif p_key == "high_turnover":
        filtered = [r for r in enriched if "HIGH_TURNOVER" in r["anomaly_tags"]]
        filtered.sort(key=lambda r: r["value_cr"], reverse=True)
    elif p_key == "unusual_activity":
        filtered = [
            r
            for r in enriched
            if any(t in r["anomaly_tags"] for t in ("WIDE_RANGE", "PREOPEN_GAP", "PREOPEN_IMBALANCE"))
        ]
        filtered.sort(key=lambda r: (r["intraday_range_pct"] + abs(r["preopen_gap_pct"])), reverse=True)
    else:
        p_key = "all"
        filtered = list(enriched)
        filtered.sort(key=lambda r: r["value_cr"], reverse=True)

    q = search.strip().lower()
    if q:
        filtered = [
            r
            for r in filtered
            if q in r["symbol"].lower() or any(q in t.lower() for t in r["anomaly_tags"])
        ]

    return {
        "as_of": pulse.get("as_of", ""),
        "data_classification": "CSV_IMPORTED",
        "preset": p_key,
        "total_universe": len(enriched),
        "matched_count": len(filtered),
        "counts": counts,
        "stocks": filtered[: max(1, min(limit, 50))],
    }


def answer_quant_question(
    db: Session,
    workspace_id: str,
    question: str,
) -> dict[str, Any]:
    """Answer quantitative research questions deterministically using cited platform data."""
    q_clean = question.strip()
    ql = q_clean.lower()

    pulse = load_nse_market_pulse()
    p_sum = pulse.get("summary", {})
    idx = pulse.get("nifty50_index") or {}
    regime = compute_market_regime(db)
    health = compute_strategy_health(db, workspace_id, regime)
    screener = compute_quant_screener(preset="unusual_activity", limit=5)
    account = get_workspace_account(db, workspace_id)
    acct_snap = compute_account_snapshot(db, account)
    risk = compute_portfolio_risk_analytics(db, account)

    disclaimer = (
        "Deterministic data-grounded synthesis computed from stored snapshots and workspace ledger. "
        "Zero external LLM calls, zero fabricated numbers, and not investment advice."
    )
    followups = [
        "Why did NIFTY 50 move today?",
        "Which stocks have unusual volume or pre-open activity?",
        "What is the current market regime?",
        "Which strategies are healthy or degraded?",
        "How is my ₹10L portfolio risk and drawdown?",
        "Show stocks near 52-week highs and lows.",
    ]

    if any(k in ql for k in ("nifty", "move", "market today", "index", "why did")):
        adv = p_sum.get("nifty50_advances", 0)
        dec = p_sum.get("nifty50_declines", 0)
        constituents = pulse.get("nifty50_constituents", [])
        top_up = sorted(constituents, key=lambda r: r["change_pct"], reverse=True)[:3]
        top_dn = sorted(constituents, key=lambda r: r["change_pct"])[:3]
        up_str = ", ".join(f"{r['symbol']} ({r['change_pct']:+.2f}%)" for r in top_up)
        dn_str = ", ".join(f"{r['symbol']} ({r['change_pct']:+.2f}%)" for r in top_dn)
        return {
            "question": q_clean,
            "intent": "market_move",
            "answer": (
                f"In the official NSE CSV snapshot ({pulse.get('as_of')}), NIFTY 50 settled at "
                f"{idx.get('ltp', 0):,.2f} ({idx.get('change', 0):+.2f} pts / {idx.get('change_pct', 0):+.2f}%) "
                f"with breadth tilted {adv} Advances vs {dec} Declines and index turnover of ₹{idx.get('value_cr', 0):,.2f} Cr. "
                f"Leaders: {up_str}. Draggers: {dn_str}."
            ),
            "highlights": [
                {"label": "NIFTY 50 LTP", "value": f"{idx.get('ltp', 0):,.2f}", "tone": "neutral"},
                {"label": "Day Change", "value": f"{idx.get('change_pct', 0):+.2f}%", "tone": "negative" if idx.get("change_pct", 0) < 0 else "positive"},
                {"label": "Breadth (A / D)", "value": f"{adv} / {dec}", "tone": "positive" if adv >= dec else "negative"},
                {"label": "Indicative VWAP", "value": f"{(idx.get('indicative_vwap') or 0):,.2f}", "tone": "neutral"},
            ],
            "citations": [
                {"source": f"NSE NIFTY 50 Market Watch CSV ({pulse.get('as_of')})", "classification": "CSV_IMPORTED"},
            ],
            "suggested_followups": followups,
            "disclaimer": disclaimer,
        }

    if any(k in ql for k in ("unusual", "anomaly", "volume", "pre-open", "preopen", "gap", "imbalance")):
        top_u = screener["stocks"][:4]
        names = ", ".join(
            f"{r['symbol']} (range {r['intraday_range_pct']:.2f}%, pre-open gap {r['preopen_gap_pct']:+.2f}%)"
            for r in top_u
        )
        return {
            "question": q_clean,
            "intent": "unusual_activity",
            "answer": (
                f"Detected {screener['counts']['unusual_activity']} NIFTY 50 stocks with wide intraday range (>=2.5%), "
                f"pre-open gap (>=0.7%), or equilibrium imbalance in the {pulse.get('as_of')} snapshot. "
                f"Top movers flagged: {names}."
            ),
            "highlights": [
                {"label": "Flagged Stocks", "value": str(screener["counts"]["unusual_activity"]), "tone": "warning"},
                {"label": "High Turnover (≥₹600Cr)", "value": str(screener["counts"]["high_turnover"]), "tone": "info"},
                {"label": "Top Flag", "value": top_u[0]["symbol"] if top_u else "—", "tone": "neutral"},
                {"label": "Pre-Open Value", "value": f"₹{p_sum.get('preopen_total_value_cr', 0):,.0f} Cr", "tone": "neutral"},
            ],
            "citations": [
                {"source": f"NSE Market Watch + Pre-Open CSV ({pulse.get('as_of')})", "classification": "CSV_IMPORTED"},
            ],
            "suggested_followups": followups,
            "disclaimer": disclaimer,
        }

    if any(k in ql for k in ("52w", "52-week", "high", "low", "breadth", "extreme")):
        return {
            "question": q_clean,
            "intent": "extremes_52w",
            "answer": (
                f"Official NSE 52-week snapshot ({pulse.get('as_of')}) records {p_sum.get('high_52w_count', 0)} "
                f"52-week highs vs {p_sum.get('low_52w_count', 0)} 52-week lows "
                f"(High/Low ratio {p_sum.get('high_low_ratio', 0):.2f}×, {p_sum.get('high_share_pct', 0):.1f}% highs). "
                f"Top gainer: {p_sum.get('top_gainer', {}).get('symbol', '—')} "
                f"({p_sum.get('top_gainer', {}).get('change_pct', 0):+.2f}%). "
                f"Top loser: {p_sum.get('top_loser', {}).get('symbol', '—')} "
                f"({p_sum.get('top_loser', {}).get('change_pct', 0):+.2f}%)."
            ),
            "highlights": [
                {"label": "52W Highs", "value": str(p_sum.get("high_52w_count", 0)), "tone": "positive"},
                {"label": "52W Lows", "value": str(p_sum.get("low_52w_count", 0)), "tone": "negative"},
                {"label": "H/L Ratio", "value": f"{p_sum.get('high_low_ratio', 0):.2f}×", "tone": "warning"},
                {"label": "High Share", "value": f"{p_sum.get('high_share_pct', 0):.1f}%", "tone": "neutral"},
            ],
            "citations": [
                {"source": f"NSE 52W High/Low & Movers CSV ({pulse.get('as_of')})", "classification": "CSV_IMPORTED"},
            ],
            "suggested_followups": followups,
            "disclaimer": disclaimer,
        }

    if any(k in ql for k in ("regime", "volatility", "vol", "trend", "choppy")):
        m = regime["metrics"]
        return {
            "question": q_clean,
            "intent": "regime",
            "answer": (
                f"Current classifier verdict: {regime['label']} (confidence {int(regime['confidence'] * 100)}%). "
                f"20d realized vol is {m['vol_20d_pct']:.1f}% (vs 60d {m['vol_60d_pct']:.1f}%), "
                f"EMA(20/50) spread is {m['ema_spread_pct']:+.2f}%, and 20d return is {m['return_20d_pct']:+.2f}%. "
                f"Recommended families: {', '.join(regime['recommended_families'])}."
            ),
            "highlights": [
                {"label": "Regime", "value": regime["regime"].replace("_", " "), "tone": "info"},
                {"label": "20d Vol (Ann.)", "value": f"{m['vol_20d_pct']:.1f}%", "tone": "warning" if m["vol_20d_pct"] > 18 else "neutral"},
                {"label": "EMA 20/50 Spread", "value": f"{m['ema_spread_pct']:+.2f}%", "tone": "positive" if m["ema_spread_pct"] >= 0 else "negative"},
                {"label": "20d Return", "value": f"{m['return_20d_pct']:+.2f}%", "tone": "positive" if m["return_20d_pct"] >= 0 else "negative"},
            ],
            "citations": [
                {"source": " | ".join(regime["data_sources"]), "classification": "SIMULATED+CSV_IMPORTED"},
            ],
            "suggested_followups": followups,
            "disclaimer": disclaimer,
        }

    if any(k in ql for k in ("strategy", "health", "degrad", "deteriorat", "best")):
        hs = health["summary"]
        flagged = [s for s in health["strategies"] if s["health_status"] in ("DEGRADED", "WATCH")]
        top_names = ", ".join(f"{s['name']} ({s['health_status']})" for s in flagged[:3]) or "None flagged"
        return {
            "question": q_clean,
            "intent": "strategy_health",
            "answer": (
                f"Across {hs['total']} workspace strategies: {hs['healthy']} Healthy, {hs['watch']} Watch, "
                f"{hs['degraded']} Degraded, and {hs['untested']} Untested under {regime['label']}. "
                f"Priority attention: {top_names}."
            ),
            "highlights": [
                {"label": "Healthy", "value": str(hs["healthy"]), "tone": "positive"},
                {"label": "Watch", "value": str(hs["watch"]), "tone": "warning"},
                {"label": "Degraded", "value": str(hs["degraded"]), "tone": "negative"},
                {"label": "Untested", "value": str(hs["untested"]), "tone": "neutral"},
            ],
            "citations": [
                {"source": "Workspace Strategy & Backtest Runs DB", "classification": "LIVE_LEDGER"},
                {"source": f"Market Regime ({regime['regime']})", "classification": "SIMULATED+CSV_IMPORTED"},
            ],
            "suggested_followups": followups,
            "disclaimer": disclaimer,
        }

    if any(k in ql for k in ("risk", "portfolio", "drawdown", "var", "cvar", "exposure", "cash", "equity", "pnl")):
        return {
            "question": q_clean,
            "intent": "portfolio_risk",
            "answer": (
                f"Paper account {acct_snap['account_id']} holds ₹{acct_snap['total_equity']:,.2f} equity "
                f"(₹{acct_snap['available_cash']:,.2f} cash, {acct_snap['exposure_pct']*100:.1f}% invested across "
                f"{acct_snap['open_positions_count']} position(s), Net P&L ₹{acct_snap['net_pnl']:+,.2f}). "
                f"Daily 95% VaR is ₹{risk['daily_var_95_inr']:,.0f} ({risk['daily_var_95_pct']*100:.2f}%), "
                f"CVaR is ₹{risk['daily_cvar_95_inr']:,.0f}, and max drawdown is {risk['max_drawdown']*100:.2f}%."
            ),
            "highlights": [
                {"label": "Paper Equity", "value": f"₹{acct_snap['total_equity']:,.0f}", "tone": "neutral"},
                {"label": "Exposure", "value": f"{acct_snap['exposure_pct']*100:.1f}%", "tone": "info"},
                {"label": "Daily VaR (95%)", "value": f"₹{risk['daily_var_95_inr']:,.0f}", "tone": "warning"},
                {"label": "Kill Switch", "value": "ACTIVE" if acct_snap["risk_limits"]["kill_switch_active"] else "ARMED", "tone": "negative" if acct_snap["risk_limits"]["kill_switch_active"] else "positive"},
            ],
            "citations": [
                {"source": f"Paper Account Ledger ({acct_snap['account_id']})", "classification": "LIVE_LEDGER"},
                {"source": "Portfolio Risk Engine (VaR/CVaR)", "classification": "SIMULATED"},
            ],
            "suggested_followups": followups,
            "disclaimer": disclaimer,
        }

    return {
        "question": q_clean,
        "intent": "overview",
        "answer": (
            f"QuantEdge snapshot ({pulse.get('as_of')}): NIFTY 50 at {idx.get('ltp', 0):,.2f} "
            f"({idx.get('change_pct', 0):+.2f}%), Market Regime is {regime['label']}, "
            f"Paper Equity is ₹{acct_snap['total_equity']:,.2f} ({acct_snap['open_positions_count']} open positions), "
            f"and {health['summary']['healthy']}/{health['summary']['total']} strategies are rated Healthy. "
            "Ask about NIFTY move, unusual volume, 52W extremes, market regime, strategy health, or portfolio risk."
        ),
        "highlights": [
            {"label": "NIFTY 50", "value": f"{idx.get('ltp', 0):,.2f}", "tone": "neutral"},
            {"label": "Regime", "value": regime["regime"].replace("_", " "), "tone": "info"},
            {"label": "Paper Equity", "value": f"₹{acct_snap['total_equity']:,.0f}", "tone": "neutral"},
            {"label": "Healthy Strats", "value": f"{health['summary']['healthy']}/{health['summary']['total']}", "tone": "positive"},
        ],
        "citations": [
            {"source": f"NSE Market Pulse CSV ({pulse.get('as_of')})", "classification": "CSV_IMPORTED"},
            {"source": f"Workspace Ledger ({acct_snap['account_id']})", "classification": "LIVE_LEDGER"},
        ],
        "suggested_followups": followups,
        "disclaimer": disclaimer,
    }
