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
    "supertrend_trend": [
        {"id": "atr_period", "display_name": "ATR Period", "description": "Wilder ATR lookback for Supertrend", "data_type": "integer", "default": 10, "min": 5, "max": 30, "step": 1, "optimizable": True, "warmup_bars": 14},
        {"id": "multiplier", "display_name": "Band Multiplier", "description": "ATR band width factor", "data_type": "decimal", "default": 3.0, "min": 1.5, "max": 5.0, "step": 0.5, "optimizable": True, "warmup_bars": 0},
        {"id": "adx_threshold", "display_name": "ADX Min Strength", "description": "Minimum ADX trend confirmation", "data_type": "decimal", "default": 18.0, "min": 10.0, "max": 35.0, "step": 1.0, "optimizable": True, "warmup_bars": 28},
    ],
    "sma_crossover": [
        {"id": "fast_period", "display_name": "Fast SMA", "description": "Short-term simple moving average", "data_type": "integer", "default": 20, "min": 5, "max": 60, "step": 1, "optimizable": True, "warmup_bars": 20},
        {"id": "slow_period", "display_name": "Slow SMA", "description": "Long-term simple moving average", "data_type": "integer", "default": 50, "min": 20, "max": 200, "step": 1, "optimizable": True, "warmup_bars": 50},
    ],
    "roc_momentum": [
        {"id": "roc_period", "display_name": "ROC Lookback", "description": "Price velocity window", "data_type": "integer", "default": 12, "min": 5, "max": 30, "step": 1, "optimizable": True, "warmup_bars": 12},
        {"id": "roc_threshold", "display_name": "Entry ROC (%)", "description": "Minimum velocity breakout %", "data_type": "decimal", "default": 3.0, "min": 0.5, "max": 10.0, "step": 0.5, "optimizable": True, "warmup_bars": 0},
        {"id": "trend_period", "display_name": "Trend EMA", "description": "Regime filter EMA period", "data_type": "integer", "default": 30, "min": 10, "max": 100, "step": 1, "optimizable": True, "warmup_bars": 30},
    ],
    "vwap_reversion": [
        {"id": "z_window", "display_name": "Z-Score Window", "description": "Rolling deviation window", "data_type": "integer", "default": 20, "min": 10, "max": 50, "step": 1, "optimizable": True, "warmup_bars": 20},
        {"id": "entry_z", "display_name": "Entry Z Threshold", "description": "Standard deviations below VWAP", "data_type": "decimal", "default": 1.5, "min": 0.8, "max": 3.0, "step": 0.1, "optimizable": True, "warmup_bars": 0},
    ],
    "opening_range_breakout": [
        {"id": "lookback_period", "display_name": "Range Lookback", "description": "Breakout high channel window", "data_type": "integer", "default": 10, "min": 5, "max": 30, "step": 1, "optimizable": True, "warmup_bars": 11},
        {"id": "exit_period", "display_name": "Exit Lookback", "description": "Trailing low exit window", "data_type": "integer", "default": 5, "min": 3, "max": 20, "step": 1, "optimizable": True, "warmup_bars": 6},
        {"id": "volume_mult", "display_name": "Volume Multiplier", "description": "Required volume ratio vs MA", "data_type": "decimal", "default": 1.1, "min": 0.8, "max": 2.5, "step": 0.1, "optimizable": True, "warmup_bars": 0},
    ],
    "pairs_trading": [
        {"id": "lookback_period", "display_name": "Spread Lookback", "description": "Rolling mean/std window", "data_type": "integer", "default": 25, "min": 15, "max": 60, "step": 1, "optimizable": True, "warmup_bars": 25},
        {"id": "entry_z", "display_name": "Entry |Z|", "description": "Spread divergence entry threshold", "data_type": "decimal", "default": 1.6, "min": 1.0, "max": 3.0, "step": 0.1, "optimizable": True, "warmup_bars": 0},
    ],
    "iron_condor": [
        {"id": "expiry_days", "display_name": "Days to Expiry", "description": "Analytical option contract tenor", "data_type": "integer", "default": 14, "min": 3, "max": 90, "step": 1, "optimizable": False, "warmup_bars": 0},
        {"id": "iv", "display_name": "Implied Volatility", "description": "Annualized Black-Scholes IV", "data_type": "decimal", "default": 0.16, "min": 0.08, "max": 0.60, "step": 0.01, "optimizable": False, "warmup_bars": 0},
    ],
    "covered_call": [
        {"id": "expiry_days", "display_name": "Days to Expiry", "description": "Analytical option contract tenor", "data_type": "integer", "default": 14, "min": 3, "max": 90, "step": 1, "optimizable": False, "warmup_bars": 0},
        {"id": "iv", "display_name": "Implied Volatility", "description": "Annualized Black-Scholes IV", "data_type": "decimal", "default": 0.16, "min": 0.08, "max": 0.60, "step": 0.01, "optimizable": False, "warmup_bars": 0},
    ],
    "bull_call_spread": [
        {"id": "expiry_days", "display_name": "Days to Expiry", "description": "Analytical option contract tenor", "data_type": "integer", "default": 14, "min": 3, "max": 90, "step": 1, "optimizable": False, "warmup_bars": 0},
        {"id": "iv", "display_name": "Implied Volatility", "description": "Annualized Black-Scholes IV", "data_type": "decimal", "default": 0.16, "min": 0.08, "max": 0.60, "step": 0.01, "optimizable": False, "warmup_bars": 0},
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
    {"id": "tpl-ema-crossover", "strategy_key": "ema_crossover", "name": "EMA Crossover", "category": "Trend Following", "status": "OPERATIONAL", "engine": "equity_backtest", "backtestable": True, "indicators": ["EMA"], "timeframes": ["15m", "1h", "1d"], "instruments": ["NSE Equities", "BSE Equities"], "risk_profile": "Moderate · Trend whipsaw risk in sideways markets", "entry_logic": "Fast EMA crosses above Slow EMA", "exit_logic": "Fast EMA crosses below Slow EMA or Stop/Target", "description": "Classic dual exponential moving average crossover with configurable risk controls."},
    {"id": "tpl-donchian-breakout", "strategy_key": "donchian_breakout", "name": "Donchian Breakout", "category": "Trend Following", "status": "OPERATIONAL", "engine": "equity_backtest", "backtestable": True, "indicators": ["Donchian Channel", "ATR"], "timeframes": ["1h", "1d"], "instruments": ["NSE Equities"], "risk_profile": "Moderate-High · Lower win rate, larger tail winners", "entry_logic": "Close breaks above prior 20-bar high (shifted 1 bar)", "exit_logic": "Close breaks below prior 10-bar low or Stop-Loss", "description": "Turtle-style causal channel breakout system for trending Indian large-caps."},
    {"id": "tpl-supertrend", "strategy_key": "supertrend_trend", "name": "Supertrend Follower", "category": "Trend Following", "status": "OPERATIONAL", "engine": "equity_backtest", "backtestable": True, "indicators": ["Supertrend", "ADX"], "timeframes": ["15m", "1h", "1d"], "instruments": ["NSE Equities"], "risk_profile": "Moderate · ATR volatility adaptive", "entry_logic": "Supertrend flips bullish with ADX >= 18", "exit_logic": "Supertrend flips bearish or Stop/Target", "description": "ATR-based Supertrend direction follower with ADX regime filter."},
    {"id": "tpl-sma-crossover", "strategy_key": "sma_crossover", "name": "SMA Golden/Death Cross", "category": "Trend Following", "status": "OPERATIONAL", "engine": "equity_backtest", "backtestable": True, "indicators": ["SMA"], "timeframes": ["1d"], "instruments": ["NSE Equities", "Indices"], "risk_profile": "Low-Moderate · Slow regime follower", "entry_logic": "Fast SMA crosses above Slow SMA", "exit_logic": "Fast SMA crosses below Slow SMA", "description": "Classic regime trend-following SMA crossover strategy."},

    # Momentum
    {"id": "tpl-macd-momentum", "strategy_key": "macd_momentum", "name": "MACD Momentum Crossover", "category": "Momentum", "status": "OPERATIONAL", "engine": "equity_backtest", "backtestable": True, "indicators": ["MACD"], "timeframes": ["1h", "1d"], "instruments": ["NSE Equities", "BSE Equities"], "risk_profile": "Moderate · Balanced swing capture", "entry_logic": "MACD line crosses above 9-period Signal line", "exit_logic": "MACD line crosses below Signal line or Stop/Target", "description": "Directional swing momentum system capturing multi-week moves in liquid NSE equities."},
    {"id": "tpl-roc-momentum", "strategy_key": "roc_momentum", "name": "ROC Velocity Momentum", "category": "Momentum", "status": "OPERATIONAL", "engine": "equity_backtest", "backtestable": True, "indicators": ["ROC", "EMA"], "timeframes": ["1d"], "instruments": ["NSE Equities"], "risk_profile": "High · Sensitive to momentum reversals", "entry_logic": "12-bar ROC > +3% above 30-EMA", "exit_logic": "ROC falls below 0%", "description": "Price velocity breakout template with EMA trend filter."},

    # Mean Reversion
    {"id": "tpl-rsi-reversal", "strategy_key": "rsi_mean_reversion", "name": "RSI Mean Reversion", "category": "Mean Reversion", "status": "OPERATIONAL", "engine": "equity_backtest", "backtestable": True, "indicators": ["RSI"], "timeframes": ["1h", "1d"], "instruments": ["NSE Equities"], "risk_profile": "Moderate · Drawdown risk during strong downtrends", "entry_logic": "Wilder RSI(14) crosses below 30", "exit_logic": "Wilder RSI(14) crosses above 65 or Stop-Loss", "description": "Oversold bounce strategy targeting short-term exhaustion in blue-chip equities."},
    {"id": "tpl-bollinger-reversal", "strategy_key": "bollinger_reversal", "name": "Bollinger Band Reversal", "category": "Mean Reversion", "status": "OPERATIONAL", "engine": "equity_backtest", "backtestable": True, "indicators": ["Bollinger Bands"], "timeframes": ["15m", "1h", "1d"], "instruments": ["NSE Equities"], "risk_profile": "Moderate · High win rate in range-bound regimes", "entry_logic": "Close dips below lower 20-bar 2σ Bollinger Band", "exit_logic": "Close reverts to 20-bar mean or upper band", "description": "Volatility-band mean reversion strategy with protective stop-loss."},
    {"id": "tpl-vwap-reversion", "strategy_key": "vwap_reversion", "name": "VWAP Deviation Reversion", "category": "Mean Reversion", "status": "OPERATIONAL", "engine": "equity_backtest", "backtestable": True, "indicators": ["VWAP", "Z-Score"], "timeframes": ["5m", "15m", "1d"], "instruments": ["NSE Equities"], "risk_profile": "Moderate · Mean-reversion risk in strong trends", "entry_logic": "VWAP deviation Z-score < -1.5", "exit_logic": "Z-score reverts >= 0 or Stop/Target", "description": "Institutional flow VWAP deviation mean-reversion model."},

    # Breakout & Statistical
    {"id": "tpl-orb", "strategy_key": "opening_range_breakout", "name": "Range Volume Breakout (ORB)", "category": "Breakout", "status": "OPERATIONAL", "engine": "equity_backtest", "backtestable": True, "indicators": ["Donchian Channel", "Volume MA"], "timeframes": ["5m", "15m", "1d"], "instruments": ["NSE Equities"], "risk_profile": "High · Sensitive to opening slippage", "entry_logic": "Break above prior 10-bar high on >= 1.1× volume", "exit_logic": "Trailing 5-bar low breakdown or Stop/Target", "description": "Volume-confirmed range breakout template."},
    {"id": "tpl-pairs-trading", "strategy_key": "pairs_trading", "name": "Statistical Pairs Trading", "category": "Statistical", "status": "OPERATIONAL", "engine": "equity_backtest", "backtestable": True, "indicators": ["Pairs Spread", "Z-Score", "Engle-Granger"], "timeframes": ["1h", "1d"], "instruments": ["NSE Bank Pairs"], "risk_profile": "Low-Moderate · Market-neutral spread divergence risk", "entry_logic": "Enter when spread |z-score| > 1.8 (OLS hedge ratio)", "exit_logic": "Exit when spread z-score reverts to 0", "description": "Full 2-leg market-neutral pairs backtester available in Research & single-leg proxy in Backtesting Studio."},

    # Options (Analytical Black-Scholes Greeks, Margin Estimate & Payoff Curve)
    {"id": "tpl-iron-condor", "strategy_key": "iron_condor", "name": "Iron Condor (Options)", "category": "Options", "status": "OPERATIONAL", "engine": "options_payoff", "backtestable": True, "indicators": ["Black-Scholes Greeks"], "timeframes": ["1d"], "instruments": ["NIFTY Options (Analytical)"], "risk_profile": "Defined-risk income · Analytical Black-Scholes model", "entry_logic": "Sell OTM strangle + buy further OTM protective wings", "exit_logic": "Target theta capture or expiry settlement", "description": "Interactive analytical payoff curve, breakevens, margin estimate & net Greeks (no live F&O execution)."},
    {"id": "tpl-covered-call", "strategy_key": "covered_call", "name": "Covered Call (Options)", "category": "Options", "status": "OPERATIONAL", "engine": "options_payoff", "backtestable": True, "indicators": ["Black-Scholes Greeks"], "timeframes": ["1d"], "instruments": ["NSE F&O Equities (Analytical)"], "risk_profile": "Moderate · Capped upside, buffered downside", "entry_logic": "Hold spot lot + sell OTM call", "exit_logic": "Roll or settle at expiry", "description": "Interactive analytical payoff curve, net premium & Greeks (no live F&O execution)."},
    {"id": "tpl-bull-call-spread", "strategy_key": "bull_call_spread", "name": "Bull Call Spread (Options)", "category": "Options", "status": "OPERATIONAL", "engine": "options_payoff", "backtestable": True, "indicators": ["Black-Scholes Greeks"], "timeframes": ["1d"], "instruments": ["NIFTY / BANKNIFTY Options (Analytical)"], "risk_profile": "Defined-risk directional · Capped loss & gain", "entry_logic": "Buy ATM call + sell OTM call", "exit_logic": "Target payoff or expiry settlement", "description": "Interactive analytical payoff curve, breakeven & net Greeks (no live F&O execution)."},
]


# ---------------------- Python Strategy AST Safety Validator ----------------------

MAX_STRATEGY_SOURCE_BYTES = 32_768
MAX_STRATEGY_AST_NODES = 1_500
ALLOWED_STRATEGY_IMPORTS = {"pandas", "numpy", "math"}
FORBIDDEN_IMPORTS = {
    "os", "sys", "subprocess", "socket", "shutil", "pathlib", "ctypes",
    "urllib", "requests", "httpx", "http", "importlib", "pickle", "marshal",
    "builtins", "io", "glob", "signal", "threading", "multiprocessing",
}
FORBIDDEN_CALLS = {
    "eval", "exec", "compile", "open", "input", "__import__", "getattr",
    "setattr", "delattr", "globals", "locals", "vars", "dir", "breakpoint",
    "memoryview", "type", "object",
}
FORBIDDEN_ATTRS = {
    "f_globals", "f_locals", "f_builtins", "gi_frame", "cr_frame", "tb_frame", "func_globals",
}
FORBIDDEN_ATTR_CALLS = {
    "read_csv", "read_pickle", "read_excel", "read_parquet", "read_json",
    "read_html", "read_sql", "to_csv", "to_pickle", "to_sql", "to_parquet",
    "to_json", "eval", "query", "load", "save", "loadtxt", "savetxt",
    "system", "popen",
}


def validate_python_strategy_code(source_code: str) -> dict:
    """
    Static AST security & contract validator for Developer Mode Python strategies.
    NEVER executes untrusted code inside the main FastAPI server process.
    """
    errors: list[str] = []
    warnings: list[str] = []
    has_generate_signals = False

    byte_size = len(source_code.encode("utf-8"))
    if byte_size > MAX_STRATEGY_SOURCE_BYTES:
        return {
            "valid": False,
            "sandbox_ready": False,
            "errors": [
                f"Strategy source exceeds max allowed size ({byte_size:,} > {MAX_STRATEGY_SOURCE_BYTES:,} bytes)."
            ],
            "warnings": [],
            "execution_policy": "Sandboxed worker architecture required; arbitrary code is never executed inside the API server.",
        }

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

    node_count = 0
    for node in ast.walk(tree):
        node_count += 1
        if node_count > MAX_STRATEGY_AST_NODES:
            errors.append(
                f"Strategy AST exceeds complexity limit ({MAX_STRATEGY_AST_NODES} nodes)."
            )
            break

        if isinstance(node, ast.Import):
            for alias in node.names:
                root = alias.name.split(".")[0]
                if root in FORBIDDEN_IMPORTS or root not in ALLOWED_STRATEGY_IMPORTS:
                    errors.append(
                        f"Forbidden or non-whitelisted import '{alias.name}' blocked by sandbox policy "
                        f"(allowed: {sorted(ALLOWED_STRATEGY_IMPORTS)})."
                    )
        elif isinstance(node, ast.ImportFrom):
            root = (node.module or "").split(".")[0]
            if node.level > 0 or root in FORBIDDEN_IMPORTS or root not in ALLOWED_STRATEGY_IMPORTS:
                errors.append(
                    f"Forbidden or non-whitelisted import from '{node.module}' blocked by sandbox policy "
                    f"(allowed: {sorted(ALLOWED_STRATEGY_IMPORTS)})."
                )
        elif isinstance(node, ast.Attribute):
            if (node.attr.startswith("__") and node.attr.endswith("__")) or node.attr in FORBIDDEN_ATTRS:
                errors.append(
                    f"Forbidden attribute escape '.{node.attr}' blocked by sandbox security policy."
                )
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id in FORBIDDEN_CALLS:
                errors.append(f"Forbidden builtin call '{node.func.id}()' blocked by sandbox security policy.")
            elif isinstance(node.func, ast.Attribute) and node.func.attr in FORBIDDEN_ATTR_CALLS:
                errors.append(
                    f"Forbidden attribute call '.{node.func.attr}()' blocked by sandbox security policy."
                )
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
        "ast_nodes": node_count,
        "allowed_imports": sorted(ALLOWED_STRATEGY_IMPORTS),
        "execution_policy": (
            "Validated via defense-in-depth AST allowlist & dunder guard. Runs inside isolated "
            "ephemeral container (when Docker/Podman is available) or restricted python -I subprocess."
        ),
    }
