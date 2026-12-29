"""
Centralized QuantEdge 2.0 Algorithm & Indicator Catalogue.

Explicitly distinguishes:
  - kind: INDICATOR | STATISTICAL_METHOD | SIGNAL_GENERATOR | PORTFOLIO_ALLOCATOR | OPTIONS_ANALYTICS
  - status: OPERATIONAL | PLANNED (unimplemented algorithms are never marked operational)
"""

ALGORITHM_CATALOGUE: list[dict] = [
    # Trend Indicators
    {"id": "sma", "name": "Simple Moving Average (SMA)", "category": "Trend", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 20, "description": "Arithmetic mean of closing prices over N bars."},
    {"id": "ema", "name": "Exponential Moving Average (EMA)", "category": "Trend", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 20, "description": "Exponentially weighted trend filter emphasizing recent prices."},
    {"id": "wma", "name": "Weighted Moving Average (WMA)", "category": "Trend", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 20, "description": "Linearly weighted moving average reducing lag."},
    {"id": "hma", "name": "Hull Moving Average (HMA)", "category": "Trend", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 25, "description": "Fast, smooth trend average combining nested WMAs."},
    {"id": "vwma", "name": "Volume-Weighted MA (VWMA)", "category": "Trend", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 20, "description": "Moving average weighted by bar trading volume."},
    {"id": "supertrend", "name": "Supertrend", "category": "Trend", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 14, "description": "ATR-based dynamic trend-following trailing band."},
    {"id": "adx", "name": "Average Directional Index (ADX)", "category": "Trend", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 28, "description": "Measures trend strength (0–100) independent of direction."},
    {"id": "ichimoku", "name": "Ichimoku Cloud", "category": "Trend", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 52, "description": "Causal multi-horizon Japanese equilibrium cloud (Tenkan/Kijun/Senkou A&B)."},

    # Momentum Indicators
    {"id": "rsi", "name": "Relative Strength Index (RSI)", "category": "Momentum", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 14, "description": "Wilder-smoothed momentum oscillator (0–100)."},
    {"id": "macd", "name": "MACD (12/26/9)", "category": "Momentum", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 35, "description": "Trend-momentum convergence/divergence oscillator and signal line."},
    {"id": "roc", "name": "Rate of Change (ROC)", "category": "Momentum", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 12, "description": "Percentage price velocity over N periods."},
    {"id": "stochastic", "name": "Stochastic Oscillator (%K / %D)", "category": "Momentum", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 17, "description": "Close position relative to N-bar high-low range."},
    {"id": "cci", "name": "Commodity Channel Index (CCI)", "category": "Momentum", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 20, "description": "Typical price deviation normalized by mean absolute deviation."},
    {"id": "williams_r", "name": "Williams %R", "category": "Momentum", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 14, "description": "Bounded momentum oscillator (-100 to 0) identifying extremes."},

    # Mean Reversion Indicators
    {"id": "bollinger_bands", "name": "Bollinger Bands", "category": "Mean Reversion", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 20, "description": "Volatility envelope around a moving average (±kσ)."},
    {"id": "zscore", "name": "Rolling Z-Score", "category": "Mean Reversion", "kind": "STATISTICAL_METHOD", "status": "OPERATIONAL", "warmup_bars": 20, "description": "Standardized deviation from rolling mean."},
    {"id": "vwap_deviation", "name": "VWAP Deviation", "category": "Mean Reversion", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 10, "description": "Percentage distance from cumulative session VWAP."},

    # Volatility Indicators
    {"id": "atr", "name": "Average True Range (ATR)", "category": "Volatility", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 14, "description": "Wilder's range-based volatility estimator for stop sizing."},
    {"id": "hist_vol", "name": "Historical Volatility (Ann.)", "category": "Volatility", "kind": "STATISTICAL_METHOD", "status": "OPERATIONAL", "warmup_bars": 20, "description": "Annualized rolling standard deviation of log returns."},
    {"id": "bb_width", "name": "Bollinger Band Width", "category": "Volatility", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 20, "description": "Normalized band width detecting volatility squeezes."},
    {"id": "donchian", "name": "Donchian Channel (Causal)", "category": "Volatility", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 21, "description": "1-bar shifted N-period high/low breakout channel."},

    # Volume Indicators
    {"id": "obv", "name": "On-Balance Volume (OBV)", "category": "Volume", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 2, "description": "Cumulative signed volume flow confirming trend conviction."},
    {"id": "vwap", "name": "VWAP", "category": "Volume", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 1, "description": "Volume-weighted average execution benchmark."},
    {"id": "mfi", "name": "Money Flow Index (MFI)", "category": "Volume", "kind": "INDICATOR", "status": "OPERATIONAL", "warmup_bars": 14, "description": "Volume-weighted RSI measuring buying/selling pressure."},

    # Statistical Methods
    {"id": "linear_regression", "name": "Rolling Linear Regression Slope", "category": "Statistical", "kind": "STATISTICAL_METHOD", "status": "OPERATIONAL", "warmup_bars": 20, "description": "OLS slope estimating local linear trend velocity."},
    {"id": "correlation_matrix", "name": "Cross-Asset Correlation & Covariance", "category": "Statistical", "kind": "STATISTICAL_METHOD", "status": "OPERATIONAL", "warmup_bars": 30, "description": "Pairwise return correlation for portfolio diversification."},
    {"id": "pairs_spread", "name": "Pairs OLS Hedge Ratio & Z-Score", "category": "Statistical", "kind": "STATISTICAL_METHOD", "status": "OPERATIONAL", "warmup_bars": 30, "description": "Statistical spread normalization for pairs research."},
    {"id": "cointegration_eg", "name": "Engle-Granger Cointegration Test", "category": "Statistical", "kind": "STATISTICAL_METHOD", "status": "OPERATIONAL", "warmup_bars": 60, "description": "Two-step OLS + ADF residual stationarity test with MacKinnon critical values & OU half-life."},

    # Options Analytics (analytical Black-Scholes engine — clearly labelled)
    {"id": "bs_greeks", "name": "Black-Scholes Greeks (Delta/Gamma/Theta/Vega/Rho)", "category": "Options Analytics", "kind": "OPTIONS_ANALYTICS", "status": "OPERATIONAL", "warmup_bars": 1, "description": "Exact European Black-Scholes pricing, Greeks & bisection IV solver (ANALYTICAL_BLACK_SCHOLES)."},
    {"id": "pcr_chain", "name": "Put-Call Ratio & Option Chain OI", "category": "Options Analytics", "kind": "OPTIONS_ANALYTICS", "status": "OPERATIONAL", "warmup_bars": 1, "description": "Analytical option chain with volatility smile, Greeks, PCR & Max Pain (illustrative OI until live F&O feed)."},
]
