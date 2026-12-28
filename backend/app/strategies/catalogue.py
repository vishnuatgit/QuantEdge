"""
QuantEdge 2.0 Universal Metadata-Driven Parameter Engine, Strategy Marketplace
Catalogue & Python Strategy AST Safety Validator.
"""

import ast

# ---------------------- Universal Parameter Schema Engine ----------------------

PARAMETER_SCHEMAS: dict[str, list[dict]] = {
    "ema_crossover": [
        {"id": "fast_period", "display_name": "Fast EMA", "description": "Short-term EMA period", "data_type": "integer", "default": 12, "min": 3, "max": 60, "step": 1, "optimizable": True, "warmup_bars": 12},
        {"id": "slow_period", "display_name": "Slow EMA", "description": "Long-term EMA period (must exceed Fast EMA)", "data_type": "integer", "default": 26, "min": 10, "max": 200, "step": 1, "optimizable": True, "warmup_bars": 26},
        {"id": "stop_loss_pct", "display_name": "Stop Loss (%)", "description": "Protective stop distance from entry", "data_type": "percentage", "default": 0.03, "min": 0.005, "max": 0.25, "step": 0.005, "optimizable": True, "warmup_bars": 0},
        {"id": "take_profit_pct", "display_name": "Take Profit (%)", "description": "Target profit exit distance", "data_type": "percentage", "default": 0.09, "min": 0.01, "max": 0.50, "step": 0.01, "optimizable": True, "warmup_bars": 0},
    ],
    "rsi_mean_reversion": [
        {"id": "rsi_period", "display_name": "RSI Period", "description": "Wilder smoothing lookback", "data_type": "integer", "default": 14, "min": 5, "max": 30, "step": 1, "optimizable": True, "warmup_bars": 14},
        {"id": "oversold", "display_name": "Oversold Entry", "description": "Buy when RSI crosses below this level", "data_type": "decimal", "default": 30.0, "min": 10.0, "max": 45.0, "step": 1.0, "optimizable": True, "warmup_bars": 0},
        {"id": "overbought", "display_name": "Overbought Exit", "description": "Exit when RSI crosses above this level", "data_type": "decimal", "default": 65.0, "min": 55.0, "max": 90.0, "step": 1.0, "optimizable": True, "warmup_bars": 0},
    ],
    "bollinger_reversal": [
        {"id": "period", "display_name": "Band Lookback", "description": "Moving average & std-dev window", "data_type": "integer", "default": 20, "min": 10, "max": 50, "step": 1, "optimizable": True, "warmup_bars": 20},
        {"id": "num_std", "display_name": "Std Dev Multiplier (σ)", "description": "Upper/lower envelope width", "data_type": "decimal", "default": 2.0, "min": 1.0, "max": 3.5, "step": 0.1, "optimizable": True, "warmup_bars": 0},
    ],
    "macd_momentum": [
        {"id": "fast_period", "display_name": "MACD Fast EMA", "description": "Fast exponential average", "data_type": "integer", "default": 12, "min": 5, "max": 25, "step": 1, "optimizable": True, "warmup_bars": 12},
        {"id": "slow_period", "display_name": "MACD Slow EMA", "description": "Slow exponential average", "data_type": "integer", "default": 26, "min": 15, "max": 60, "step": 1, "optimizable": True, "warmup_bars": 26},
        {"id": "signal_period", "display_name": "Signal EMA", "description": "Signal line smoothing period", "data_type": "integer", "default": 9, "min": 3, "max": 20, "step": 1, "optimizable": True, "warmup_bars": 9},
    ],
    "donchian_breakout": [
        {"id": "lookback_period", "display_name": "Entry Breakout Lookback", "description": "Prior N-bar high breakout window", "data_type": "integer", "default": 20, "min": 10, "max": 100, "step": 1, "optimizable": True, "warmup_bars": 21},
        {"id": "exit_period", "display_name": "Exit Breakdown Lookback", "description": "Prior N-bar low exit window", "data_type": "integer", "default": 10, "min": 5, "max": 50, "step": 1, "optimizable": True, "warmup_bars": 11},
    ],
}


def validate_strategy_parameters(strategy_key: str, params: dict) -> list[str]:
    """Validate parameter bounds and cross-field constraints; returns list of error messages."""
    schema = PARAMETER_SCHEMAS.get(strategy_key, [])
    errors: list[str] = []
    for field in schema:
        pid = field["id"]
        if pid not in params:
            continue
        val = params[pid]
        if isinstance(val, (int, float)):
            if "min" in field and val < field["min"]:
                errors.append(f"{field['display_name']} ({val}) is below minimum {field['min']}.")
            if "max" in field and val > field["max"]:
                errors.append(f"{field['display_name']} ({val}) exceeds maximum {field['max']}.")
    if "fast_period" in params and "slow_period" in params:
        if params["fast_period"] >= params["slow_period"]:
            errors.append("Fast period must be strictly less than Slow period.")
    if "oversold" in params and "overbought" in params:
        if params["oversold"] >= params["overbought"]:
            errors.append("Oversold threshold must be strictly less than Overbought threshold.")
    return errors


# ---------------------- Strategy Marketplace Catalogue ----------------------

STRATEGY_MARKETPLACE: list[dict] = [
    # Trend Following
    {"id": "tpl-ema-crossover", "strategy_key": "ema_crossover", "name": "EMA Crossover", "category": "Trend Following", "status": "OPERATIONAL", "backtestable": True, "indicators": ["EMA"], "timeframes": ["15m", "1h", "1d"], "instruments": ["NSE Equities", "BSE Equities"], "risk_profile": "Moderate · Trend whipsaw risk in sideways markets", "entry_logic": "Fast EMA crosses above Slow EMA", "exit_logic": "Fast EMA crosses below Slow EMA or Stop/Target", "description": "Classic dual exponential moving average crossover with configurable risk controls."},
    {"id": "tpl-donchian-breakout", "strategy_key": "donchian_breakout", "name": "Donchian Breakout", "category": "Trend Following", "status": "OPERATIONAL", "backtestable": True, "indicators": ["Donchian Channel", "ATR"], "timeframes": ["1h", "1d"], "instruments": ["NSE Equities"], "risk_profile": "Moderate-High · Lower win rate, larger tail winners", "entry_logic": "Close breaks above prior 20-bar high (shifted 1 bar)", "exit_logic": "Close breaks below prior 10-bar low or Stop-Loss", "description": "Turtle-style causal channel breakout system for trending Indian large-caps."},
    {"id": "tpl-supertrend", "strategy_key": "supertrend_trend", "name": "Supertrend Follower", "category": "Trend Following", "status": "PLANNED", "backtestable": False, "indicators": ["Supertrend", "ADX"], "timeframes": ["15m", "1h", "1d"], "instruments": ["NSE Equities"], "risk_profile": "Moderate · ATR volatility adaptive", "entry_logic": "Supertrend flips bullish with ADX > 20", "exit_logic": "Supertrend flips bearish", "description": "ATR-based Supertrend direction follower with ADX regime filter (indicator ready; template planned)."},
    {"id": "tpl-sma-crossover", "strategy_key": "sma_crossover", "name": "SMA Golden/Death Cross", "category": "Trend Following", "status": "PLANNED", "backtestable": False, "indicators": ["SMA"], "timeframes": ["1d"], "instruments": ["NSE Equities", "Indices"], "risk_profile": "Low-Moderate · Slow regime follower", "entry_logic": "50-DMA crosses above 200-DMA", "exit_logic": "50-DMA crosses below 200-DMA", "description": "Long-horizon regime trend template."},

    # Momentum
    {"id": "tpl-macd-momentum", "strategy_key": "macd_momentum", "name": "MACD Momentum Crossover", "category": "Momentum", "status": "OPERATIONAL", "backtestable": True, "indicators": ["MACD"], "timeframes": ["1h", "1d"], "instruments": ["NSE Equities", "BSE Equities"], "risk_profile": "Moderate · Balanced swing capture", "entry_logic": "MACD line crosses above 9-period Signal line", "exit_logic": "MACD line crosses below Signal line or Stop/Target", "description": "Directional swing momentum system capturing multi-week moves in liquid NSE equities."},
    {"id": "tpl-roc-momentum", "strategy_key": "roc_momentum", "name": "ROC Velocity Momentum", "category": "Momentum", "status": "PLANNED", "backtestable": False, "indicators": ["ROC", "EMA"], "timeframes": ["1d"], "instruments": ["NSE Equities"], "risk_profile": "High · Sensitive to momentum reversals", "entry_logic": "12-bar ROC > +5% above 50-EMA", "exit_logic": "ROC falls below 0%", "description": "Price velocity breakout template."},

    # Mean Reversion
    {"id": "tpl-rsi-reversal", "strategy_key": "rsi_mean_reversion", "name": "RSI Mean Reversion", "category": "Mean Reversion", "status": "OPERATIONAL", "backtestable": True, "indicators": ["RSI"], "timeframes": ["1h", "1d"], "instruments": ["NSE Equities"], "risk_profile": "Moderate · Drawdown risk during strong downtrends", "entry_logic": "Wilder RSI(14) crosses below 30", "exit_logic": "Wilder RSI(14) crosses above 65 or Stop-Loss", "description": "Oversold bounce strategy targeting short-term exhaustion in blue-chip equities."},
    {"id": "tpl-bollinger-reversal", "strategy_key": "bollinger_reversal", "name": "Bollinger Band Reversal", "category": "Mean Reversion", "status": "OPERATIONAL", "backtestable": True, "indicators": ["Bollinger Bands"], "timeframes": ["15m", "1h", "1d"], "instruments": ["NSE Equities"], "risk_profile": "Moderate · High win rate in range-bound regimes", "entry_logic": "Close dips below lower 20-bar 2σ Bollinger Band", "exit_logic": "Close reverts to 20-bar mean or upper band", "description": "Volatility-band mean reversion strategy with protective stop-loss."},
    {"id": "tpl-vwap-reversion", "strategy_key": "vwap_reversion", "name": "VWAP Intraday Reversion", "category": "Mean Reversion", "status": "PLANNED", "backtestable": False, "indicators": ["VWAP", "Z-Score"], "timeframes": ["5m", "15m"], "instruments": ["NSE Equities"], "risk_profile": "Moderate · Intraday session only", "entry_logic": "Price > 2σ below session VWAP", "exit_logic": "Revert to VWAP or 15:15 IST flat", "description": "Intraday institutional flow mean reversion template (requires licensed intraday feed)."},

    # Breakout & Statistical
    {"id": "tpl-orb", "strategy_key": "opening_range_breakout", "name": "Opening Range Breakout (ORB)", "category": "Breakout", "status": "PLANNED", "backtestable": False, "indicators": ["ATR", "Volume MA"], "timeframes": ["5m", "15m"], "instruments": ["NSE Equities"], "risk_profile": "High · Sensitive to opening slippage", "entry_logic": "Break above first 15m session high on 1.5× volume", "exit_logic": "Trailing ATR stop or EOD square-off", "description": "Intraday NSE opening range breakout template."},
    {"id": "tpl-pairs-trading", "strategy_key": "pairs_trading", "name": "Statistical Pairs Trading", "category": "Statistical", "status": "PLANNED", "backtestable": False, "indicators": ["Pairs Spread", "Z-Score"], "timeframes": ["1h", "1d"], "instruments": ["NSE Bank Pairs"], "risk_profile": "Low-Moderate · Market-neutral spread divergence risk", "entry_logic": "Long/Short cointegrated pair when |spread z| > 2.0", "exit_logic": "Exit when spread z reverts to 0", "description": "Market-neutral pairs model (OLS spread analytics operational; 2-leg execution planned)."},

    # Options (Explicitly PLANNED / NOT_EXECUTABLE per Section 7)
    {"id": "tpl-iron-condor", "strategy_key": "iron_condor", "name": "Iron Condor (Options)", "category": "Options", "status": "PLANNED", "backtestable": False, "indicators": ["Black-Scholes Greeks"], "timeframes": ["1d"], "instruments": ["NIFTY Options (Planned)"], "risk_profile": "Defined-risk income · Requires Greeks, margin & expiry engine", "entry_logic": "Sell OTM strangle + buy further OTM wings", "exit_logic": "50% max profit or expiry settlement", "description": "NOT EXECUTABLE until F&O contract specs, Greeks, margin and payoff engine are tested."},
    {"id": "tpl-covered-call", "strategy_key": "covered_call", "name": "Covered Call (Options)", "category": "Options", "status": "PLANNED", "backtestable": False, "indicators": ["Black-Scholes Greeks"], "timeframes": ["1d"], "instruments": ["NSE F&O Equities (Planned)"], "risk_profile": "Moderate · Capped upside", "entry_logic": "Hold spot lot + sell 30-delta OTM call", "exit_logic": "Roll or settle at monthly expiry", "description": "NOT EXECUTABLE until F&O margin & expiry engine are implemented."},
    {"id": "tpl-bull-call-spread", "strategy_key": "bull_call_spread", "name": "Bull Call Spread (Options)", "category": "Options", "status": "PLANNED", "backtestable": False, "indicators": ["Black-Scholes Greeks"], "timeframes": ["1d"], "instruments": ["NIFTY / BANKNIFTY Options (Planned)"], "risk_profile": "Defined-risk directional", "entry_logic": "Buy ATM call + sell OTM call", "exit_logic": "Target payoff or stop", "description": "NOT EXECUTABLE until F&O option chain & Greeks engine are implemented."},
]


# ---------------------- Python Strategy AST Safety Validator ----------------------

FORBIDDEN_IMPORTS = {"os", "sys", "subprocess", "socket", "shutil", "pathlib", "ctypes", "urllib", "requests", "httpx", "http"}
FORBIDDEN_CALLS = {"eval", "exec", "compile", "open", "__import__", "getattr", "setattr", "delattr", "globals", "locals"}


def validate_python_strategy_code(source_code: str) -> dict:
    """
    Static AST security & contract validator for Developer Mode Python strategies.
    NEVER executes untrusted code inside the main FastAPI server process.
    """
    errors: list[str] = []
    warnings: list[str] = []
    has_generate_signals = False

    try:
        tree = ast.parse(source_code)
    except SyntaxError as exc:
        return {
            "valid": False,
            "sandbox_ready": False,
            "errors": [f"Python syntax error at line {exc.lineno}: {exc.msg}"],
            "warnings": [],
            "execution_policy": "Sandboxed worker architecture required; arbitrary code is never executed inside the API server.",
        }

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root = alias.name.split(".")[0]
                if root in FORBIDDEN_IMPORTS:
                    errors.append(f"Forbidden import '{alias.name}' blocked by sandbox security policy.")
        elif isinstance(node, ast.ImportFrom):
            root = (node.module or "").split(".")[0]
            if root in FORBIDDEN_IMPORTS:
                errors.append(f"Forbidden import from '{node.module}' blocked by sandbox security policy.")
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id in FORBIDDEN_CALLS:
                errors.append(f"Forbidden builtin call '{node.func.id}()' blocked by sandbox security policy.")
        elif isinstance(node, ast.FunctionDef) and node.name == "generate_signals":
            has_generate_signals = True
            arg_names = [a.arg for a in node.args.args]
            if len(arg_names) < 2:
                warnings.append("generate_signals(df, params) should accept at least 2 arguments: (df, params).")

    if not has_generate_signals:
        errors.append("Missing required entry point: def generate_signals(df, params) -> pd.Series")

    return {
        "valid": len(errors) == 0,
        "sandbox_ready": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "execution_policy": "Validated via AST static analysis. Production user-code execution runs only in isolated worker containers (CPU/memory/network limits).",
    }
