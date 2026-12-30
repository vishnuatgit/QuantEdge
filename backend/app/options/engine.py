"""
Exact Black-Scholes-Merton European Options Engine for QuantEdge (NSE/BSE F&O Analytics).

Clearly tagged with data_source_type = "ANALYTICAL_BLACK_SCHOLES" so analytical
theoretical pricing & illustrative OI distributions are never conflated with
live licensed exchange F&O feeds.
"""

import math


def _norm_cdf(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def _norm_pdf(x: float) -> float:
    return math.exp(-0.5 * x * x) / math.sqrt(2.0 * math.pi)


def black_scholes_greeks(
    spot: float,
    strike: float,
    time_to_expiry_years: float,
    rate: float = 0.065,
    volatility: float = 0.16,
    option_type: str = "CE",
) -> dict:
    """Compute exact European Black-Scholes price and Greeks (CE = Call, PE = Put)."""
    otype = option_type.upper()
    if otype not in {"CE", "PE"}:
        raise ValueError("option_type must be 'CE' or 'PE'.")
    s = max(float(spot), 1e-4)
    k = max(float(strike), 1e-4)
    t = max(float(time_to_expiry_years), 1e-6)
    r = float(rate)
    sigma = max(float(volatility), 1e-4)

    sqrt_t = math.sqrt(t)
    d1 = (math.log(s / k) + (r + 0.5 * sigma * sigma) * t) / (sigma * sqrt_t)
    d2 = d1 - sigma * sqrt_t
    disc = math.exp(-r * t)
    pdf_d1 = _norm_pdf(d1)

    if otype == "CE":
        price = s * _norm_cdf(d1) - k * disc * _norm_cdf(d2)
        delta = _norm_cdf(d1)
        theta_annual = (
            -(s * pdf_d1 * sigma) / (2.0 * sqrt_t)
            - r * k * disc * _norm_cdf(d2)
        )
        rho = k * t * disc * _norm_cdf(d2) * 0.01
        intrinsic = max(0.0, s - k)
        moneyness = "ATM" if abs(s - k) / s < 0.01 else ("ITM" if s > k else "OTM")
    else:
        price = k * disc * _norm_cdf(-d2) - s * _norm_cdf(-d1)
        delta = _norm_cdf(d1) - 1.0
        theta_annual = (
            -(s * pdf_d1 * sigma) / (2.0 * sqrt_t)
            + r * k * disc * _norm_cdf(-d2)
        )
        rho = -k * t * disc * _norm_cdf(-d2) * 0.01
        intrinsic = max(0.0, k - s)
        moneyness = "ATM" if abs(s - k) / s < 0.01 else ("ITM" if k > s else "OTM")

    gamma = pdf_d1 / (s * sigma * sqrt_t)
    vega_1pct = s * pdf_d1 * sqrt_t * 0.01
    theta_daily = theta_annual / 365.0

    return {
        "option_type": otype,
        "spot": round(s, 2),
        "strike": round(k, 2),
        "time_to_expiry_years": round(t, 6),
        "rate": round(r, 4),
        "volatility": round(sigma, 4),
        "price": round(max(0.0, price), 2),
        "delta": round(delta, 4),
        "gamma": round(gamma, 6),
        "theta_daily": round(theta_daily, 4),
        "vega_1pct": round(vega_1pct, 4),
        "rho_1pct": round(rho, 4),
        "intrinsic_value": round(intrinsic, 2),
        "time_value": round(max(0.0, price - intrinsic), 2),
        "moneyness": moneyness,
        "data_source_type": "ANALYTICAL_BLACK_SCHOLES",
    }


def implied_volatility_bs(
    market_price: float,
    spot: float,
    strike: float,
    time_to_expiry_years: float,
    rate: float = 0.065,
    option_type: str = "CE",
) -> float:
    """Solve annualized implied volatility via bounded bisection."""
    lo, hi = 0.01, 3.0
    target = max(float(market_price), 0.01)
    for _ in range(60):
        mid = 0.5 * (lo + hi)
        est = black_scholes_greeks(spot, strike, time_to_expiry_years, rate, mid, option_type)["price"]
        if abs(est - target) < 1e-4:
            return round(mid, 4)
        if est < target:
            lo = mid
        else:
            hi = mid
    return round(0.5 * (lo + hi), 4)


def _strike_step(spot: float) -> float:
    if spot >= 20000:
        return 100.0
    if spot >= 5000:
        return 100.0
    if spot >= 1500:
        return 50.0
    if spot >= 500:
        return 20.0
    return 10.0


def generate_analytical_option_chain(
    symbol: str,
    spot: float,
    expiry_days: int = 14,
    rate: float = 0.065,
    base_iv: float = 0.16,
    lot_size: int = 75,
    num_strikes: int = 9,
) -> dict:
    """Generate an analytical option chain with volatility smile, Greeks, PCR and Max Pain."""
    step = _strike_step(spot)
    atm = round(spot / step) * step
    half = num_strikes // 2
    t = max(1, expiry_days) / 365.0

    rows: list[dict] = []
    total_ce_oi = 0
    total_pe_oi = 0

    for i in range(-half, half + 1):
        strike = atm + i * step
        moneyness_pct = (strike - spot) / spot
        # Mild equity index volatility smile/skew (puts slightly higher IV)
        smile_iv = max(0.08, min(0.80, base_iv - 0.35 * moneyness_pct + 1.8 * (moneyness_pct ** 2)))
        ce = black_scholes_greeks(spot, strike, t, rate, smile_iv, "CE")
        pe = black_scholes_greeks(spot, strike, t, rate, smile_iv, "PE")

        # Deterministic illustrative OI distribution peaking slightly OTM
        ce_oi = int(round(180000 * math.exp(-0.4 * ((i - 1.5) ** 2)) + 15000))
        pe_oi = int(round(205000 * math.exp(-0.4 * ((i + 1.5) ** 2)) + 18000))
        total_ce_oi += ce_oi
        total_pe_oi += pe_oi

        rows.append(
            {
                "strike": strike,
                "iv_pct": round(smile_iv * 100, 2),
                "ce": {
                    "price": ce["price"],
                    "delta": ce["delta"],
                    "gamma": ce["gamma"],
                    "theta_daily": ce["theta_daily"],
                    "vega_1pct": ce["vega_1pct"],
                    "oi": ce_oi,
                },
                "pe": {
                    "price": pe["price"],
                    "delta": pe["delta"],
                    "gamma": pe["gamma"],
                    "theta_daily": pe["theta_daily"],
                    "vega_1pct": pe["vega_1pct"],
                    "oi": pe_oi,
                },
            }
        )

    # Compute Max Pain strike (minimizes total option buyer intrinsic payout at expiry)
    best_strike = atm
    min_pain = float("inf")
    for s_row in rows:
        settle = s_row["strike"]
        pain = 0.0
        for r in rows:
            pain += max(0.0, settle - r["strike"]) * r["ce"]["oi"]
            pain += max(0.0, r["strike"] - settle) * r["pe"]["oi"]
        if pain < min_pain:
            min_pain = pain
            best_strike = settle

    pcr_oi = round(total_pe_oi / max(1, total_ce_oi), 3)
    atm_row = min(rows, key=lambda r: abs(r["strike"] - atm)) if rows else None
    atm_straddle = (
        round(float(atm_row["ce"]["price"]) + float(atm_row["pe"]["price"]), 2)
        if atm_row
        else 0.0
    )
    expected_move_pts = round(atm_straddle * 0.85, 2)
    expected_move_pct = round((expected_move_pts / max(float(spot), 1e-4)) * 100.0, 2)
    return {
        "symbol": symbol,
        "spot": round(spot, 2),
        "atm_strike": atm,
        "expiry_days": expiry_days,
        "lot_size": lot_size,
        "base_iv_pct": round(base_iv * 100, 2),
        "total_ce_oi": total_ce_oi,
        "total_pe_oi": total_pe_oi,
        "pcr_oi": pcr_oi,
        "max_pain_strike": best_strike,
        "atm_straddle_price": atm_straddle,
        "expected_move_pts": expected_move_pts,
        "expected_move_pct": expected_move_pct,
        "data_source_type": "ANALYTICAL_BLACK_SCHOLES",
        "disclaimer": "Theoretical Black-Scholes pricing with deterministic illustrative OI — not a live NSE/BSE F&O feed.",
        "chain": rows,
    }


def _leg_payoff_at_expiry(leg: dict, spot_t: float) -> float:
    direction = 1.0 if leg["action"] == "BUY" else -1.0
    qty = float(leg["lots"])
    if leg["instrument_type"] == "SPOT":
        return direction * (spot_t - leg["entry_price"]) * qty
    if leg["instrument_type"] == "CE":
        intrinsic = max(0.0, spot_t - leg["strike"])
    else:
        intrinsic = max(0.0, leg["strike"] - spot_t)
    return direction * (intrinsic - leg["entry_price"]) * qty


def analyze_options_strategy(
    strategy_key: str,
    spot: float,
    expiry_days: int = 14,
    iv: float = 0.16,
    rate: float = 0.065,
    lot_size: int = 75,
) -> dict:
    """Build multi-leg options payoff curve, breakevens, margin estimate and net Greeks."""
    step = _strike_step(spot)
    atm = round(spot / step) * step
    t = max(1, expiry_days) / 365.0
    key = strategy_key.lower()

    def _opt_leg(action: str, otype: str, strike: float, lots: int = 1) -> dict:
        g = black_scholes_greeks(spot, strike, t, rate, iv, otype)
        return {
            "action": action,
            "instrument_type": otype,
            "strike": strike,
            "lots": lots,
            "entry_price": g["price"],
            "delta": g["delta"],
            "gamma": g["gamma"],
            "theta_daily": g["theta_daily"],
            "vega_1pct": g["vega_1pct"],
        }

    if key == "iron_condor":
        name = "Iron Condor"
        legs = [
            _opt_leg("SELL", "PE", atm - step * 2),
            _opt_leg("BUY", "PE", atm - step * 4),
            _opt_leg("SELL", "CE", atm + step * 2),
            _opt_leg("BUY", "CE", atm + step * 4),
        ]
        est_margin = step * 2 * lot_size
    elif key == "covered_call":
        name = "Covered Call"
        legs = [
            {
                "action": "BUY",
                "instrument_type": "SPOT",
                "strike": atm,
                "lots": 1,
                "entry_price": round(spot, 2),
                "delta": 1.0,
                "gamma": 0.0,
                "theta_daily": 0.0,
                "vega_1pct": 0.0,
            },
            _opt_leg("SELL", "CE", atm + step * 2),
        ]
        est_margin = spot * lot_size
    elif key == "bull_call_spread":
        name = "Bull Call Spread"
        legs = [
            _opt_leg("BUY", "CE", atm),
            _opt_leg("SELL", "CE", atm + step * 2),
        ]
        net_deb = max(0.0, legs[0]["entry_price"] - legs[1]["entry_price"])
        est_margin = net_deb * lot_size
    elif key == "bear_put_spread":
        name = "Bear Put Spread"
        legs = [
            _opt_leg("BUY", "PE", atm),
            _opt_leg("SELL", "PE", atm - step * 2),
        ]
        net_deb = max(0.0, legs[0]["entry_price"] - legs[1]["entry_price"])
        est_margin = net_deb * lot_size
    elif key == "straddle":
        name = "Long Straddle"
        legs = [_opt_leg("BUY", "CE", atm), _opt_leg("BUY", "PE", atm)]
        est_margin = (legs[0]["entry_price"] + legs[1]["entry_price"]) * lot_size
    elif key == "strangle":
        name = "Short Strangle"
        legs = [_opt_leg("SELL", "PE", atm - step * 2), _opt_leg("SELL", "CE", atm + step * 2)]
        est_margin = spot * lot_size * 0.18
    else:
        raise ValueError(
            f"Unsupported options strategy_key '{strategy_key}'. "
            "Supported: iron_condor, covered_call, bull_call_spread, bear_put_spread, straddle, strangle."
        )

    # Net premium (+ credit received, - debit paid) for option legs
    net_prem_unit = sum(
        (1.0 if lg["action"] == "SELL" else -1.0) * lg["entry_price"] * lg["lots"]
        for lg in legs
        if lg["instrument_type"] != "SPOT"
    )
    net_greeks = {
        "delta": round(sum((1.0 if lg["action"] == "BUY" else -1.0) * lg["delta"] * lg["lots"] for lg in legs), 4),
        "gamma": round(sum((1.0 if lg["action"] == "BUY" else -1.0) * lg["gamma"] * lg["lots"] for lg in legs), 6),
        "theta_daily": round(sum((1.0 if lg["action"] == "BUY" else -1.0) * lg["theta_daily"] * lg["lots"] for lg in legs), 4),
        "vega_1pct": round(sum((1.0 if lg["action"] == "BUY" else -1.0) * lg["vega_1pct"] * lg["lots"] for lg in legs), 4),
    }

    # 25-point payoff curve across ±12% spot range
    lo = spot * 0.88
    hi = spot * 1.12
    points = 25
    payoff_curve: list[dict] = []
    breakevens: list[float] = []
    prev_s = None
    prev_pnl = None
    for i in range(points):
        s_t = lo + (hi - lo) * (i / (points - 1))
        pnl_lot = sum(_leg_payoff_at_expiry(lg, s_t) for lg in legs) * lot_size
        payoff_curve.append({"spot": round(s_t, 2), "pnl_inr": round(pnl_lot, 2)})
        if prev_pnl is not None and prev_s is not None and ((prev_pnl < 0 <= pnl_lot) or (prev_pnl > 0 >= pnl_lot)):
            denom = pnl_lot - prev_pnl
            if abs(denom) > 1e-9:
                be = prev_s + (-prev_pnl / denom) * (s_t - prev_s)
                breakevens.append(round(be, 2))
        prev_s = s_t
        prev_pnl = pnl_lot

    pnls = [pt["pnl_inr"] for pt in payoff_curve]
    is_unbounded_risk = key in {"strangle"}
    is_unbounded_reward = key in {"straddle"}
    return {
        "strategy_key": key,
        "strategy_name": name,
        "spot": round(spot, 2),
        "atm_strike": atm,
        "expiry_days": expiry_days,
        "iv_pct": round(iv * 100, 2),
        "lot_size": lot_size,
        "legs": legs,
        "net_premium_per_unit": round(net_prem_unit, 2),
        "net_premium_per_lot_inr": round(net_prem_unit * lot_size, 2),
        "max_profit_inr": round(max(pnls), 2),
        "max_loss_inr": round(min(pnls), 2),
        "is_unbounded_risk": is_unbounded_risk,
        "is_unbounded_reward": is_unbounded_reward,
        "breakevens": breakevens,
        "estimated_margin_inr": round(est_margin, 2),
        "net_greeks": net_greeks,
        "payoff_curve": payoff_curve,
        "data_source_type": "ANALYTICAL_BLACK_SCHOLES",
        "disclaimer": "Analytical Black-Scholes expiry payoff & Greeks model for research/demo. Not a live exchange margin or execution quote.",
    }
