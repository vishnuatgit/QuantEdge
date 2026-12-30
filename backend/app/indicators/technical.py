"""
Tested numerical technical indicators (strictly causal — zero look-ahead bias).

Every indicator at index `t` depends ONLY on prices at indices `<= t`.
"""

import numpy as np
import pandas as pd

from app.core.dsa import (
    prefix_linear_regression_slope,
    prefix_weighted_moving_average,
    sliding_window_max,
    sliding_window_min,
)


def sma(series: pd.Series, period: int) -> pd.Series:
    if period < 1:
        raise ValueError("SMA period must be >= 1")
    return series.rolling(window=period, min_periods=period).mean()


def ema(series: pd.Series, period: int) -> pd.Series:
    if period < 1:
        raise ValueError("EMA period must be >= 1")
    return series.ewm(span=period, adjust=False, min_periods=period).mean()


def rsi(series: pd.Series, period: int = 14) -> pd.Series:
    """Wilder's smoothed RSI (0–100)."""
    if period < 2:
        raise ValueError("RSI period must be >= 2")
    delta = series.diff()
    gain = delta.clip(lower=0.0)
    loss = (-delta).clip(lower=0.0)
    avg_gain = gain.ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean()
    avg_loss = loss.ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean()
    rs = avg_gain / avg_loss.replace(0.0, np.nan)
    out = 100.0 - (100.0 / (1.0 + rs))
    # When avg_loss is 0 and avg_gain > 0, RSI = 100; when both 0, RSI = 50
    out = out.where(avg_loss != 0.0, np.where(avg_gain > 0.0, 100.0, 50.0))
    return out


def bollinger_bands(
    series: pd.Series, period: int = 20, num_std: float = 2.0
) -> tuple[pd.Series, pd.Series, pd.Series]:
    """Returns (middle_sma, upper_band, lower_band)."""
    mid = sma(series, period)
    std = series.rolling(window=period, min_periods=period).std(ddof=0)
    upper = mid + num_std * std
    lower = mid - num_std * std
    return mid, upper, lower


def macd(
    series: pd.Series, fast: int = 12, slow: int = 26, signal: int = 9
) -> tuple[pd.Series, pd.Series, pd.Series]:
    """Returns (macd_line, signal_line, histogram)."""
    if fast >= slow:
        raise ValueError("MACD fast period must be < slow period")
    fast_ema = ema(series, fast)
    slow_ema = ema(series, slow)
    macd_line = fast_ema - slow_ema
    signal_line = macd_line.ewm(span=signal, adjust=False, min_periods=signal).mean()
    hist = macd_line - signal_line
    return macd_line, signal_line, hist


def donchian_channels(
    high: pd.Series, low: pd.Series, period: int = 20
) -> tuple[pd.Series, pd.Series, pd.Series]:
    """
    Causal Donchian channels shifted by 1 bar so breakout comparisons at bar `t`
    compare against the prior `period` bars (strictly zero look-ahead).
    Uses O(n) monotonic-deque sliding extrema.
    Returns (upper, middle, lower).
    """
    upper_vals = sliding_window_max(high.shift(1).to_numpy(dtype=float), period)
    lower_vals = sliding_window_min(low.shift(1).to_numpy(dtype=float), period)
    upper = pd.Series(upper_vals, index=high.index, dtype=float)
    lower = pd.Series(lower_vals, index=low.index, dtype=float)
    middle = (upper + lower) / 2.0
    return upper, middle, lower


def atr(high: pd.Series, low: pd.Series, close: pd.Series, period: int = 14) -> pd.Series:
    """Wilder's Average True Range."""
    prev_close = close.shift(1)
    tr = pd.concat(
        [
            high - low,
            (high - prev_close).abs(),
            (low - prev_close).abs(),
        ],
        axis=1,
    ).max(axis=1)
    return tr.ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean()


# ---------------------- QuantEdge 2.0 Expanded Causal Indicators ----------------------


def wma(series: pd.Series, period: int) -> pd.Series:
    """Weighted Moving Average (linearly weighted) via O(n) dual prefix sums."""
    vals = prefix_weighted_moving_average(series.to_numpy(dtype=float), period)
    return pd.Series(vals, index=series.index, dtype=float)


def hma(series: pd.Series, period: int = 16) -> pd.Series:
    """Hull Moving Average: WMA(2*WMA(n/2) - WMA(n), sqrt(n))."""
    half = max(1, period // 2)
    sqrt_p = max(1, int(np.sqrt(period)))
    return wma(2.0 * wma(series, half) - wma(series, period), sqrt_p)


def vwma(close: pd.Series, volume: pd.Series, period: int = 20) -> pd.Series:
    """Volume-Weighted Moving Average."""
    pv = (close * volume).rolling(period, min_periods=period).sum()
    vol = volume.rolling(period, min_periods=period).sum().replace(0.0, np.nan)
    return pv / vol


def vwap(high: pd.Series, low: pd.Series, close: pd.Series, volume: pd.Series) -> pd.Series:
    """Cumulative typical-price VWAP."""
    typical = (high + low + close) / 3.0
    cum_pv = (typical * volume).cumsum()
    cum_vol = volume.cumsum().replace(0.0, np.nan)
    return cum_pv / cum_vol


def supertrend(
    high: pd.Series, low: pd.Series, close: pd.Series, period: int = 10, multiplier: float = 3.0
) -> tuple[pd.Series, pd.Series]:
    """Causal Supertrend indicator. Returns (supertrend_line, direction: +1 bull / -1 bear)."""
    hl2 = (high + low) / 2.0
    atr_val = atr(high, low, close, period).fillna(0.0)
    upper = (hl2 + multiplier * atr_val).to_numpy(dtype=float, copy=True)
    lower = (hl2 - multiplier * atr_val).to_numpy(dtype=float, copy=True)
    c = close.to_numpy(dtype=float)
    n = len(c)
    st = np.full(n, np.nan)
    direction = np.ones(n, dtype=int)
    for i in range(1, n):
        if c[i] > upper[i - 1]:
            direction[i] = 1
        elif c[i] < lower[i - 1]:
            direction[i] = -1
        else:
            direction[i] = direction[i - 1]
            if direction[i] == 1 and lower[i] < lower[i - 1]:
                lower[i] = lower[i - 1]
            if direction[i] == -1 and upper[i] > upper[i - 1]:
                upper[i] = upper[i - 1]
        st[i] = lower[i] if direction[i] == 1 else upper[i]
    return pd.Series(st, index=close.index), pd.Series(direction, index=close.index)


def adx(high: pd.Series, low: pd.Series, close: pd.Series, period: int = 14) -> pd.Series:
    """Average Directional Index (trend strength 0–100)."""
    up = high.diff()
    down = -low.diff()
    plus_dm = up.where((up > down) & (up > 0), 0.0)
    minus_dm = down.where((down > up) & (down > 0), 0.0)
    atr_s = atr(high, low, close, period).replace(0.0, np.nan)
    plus_di = 100.0 * plus_dm.ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean() / atr_s
    minus_di = 100.0 * minus_dm.ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean() / atr_s
    dx = 100.0 * (plus_di - minus_di).abs() / (plus_di + minus_di).replace(0.0, np.nan)
    return dx.ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean()


def roc(series: pd.Series, period: int = 12) -> pd.Series:
    """Rate of Change (%)."""
    return (series / series.shift(period) - 1.0) * 100.0


def stochastic_oscillator(
    high: pd.Series, low: pd.Series, close: pd.Series, k_period: int = 14, d_period: int = 3
) -> tuple[pd.Series, pd.Series]:
    low_min = low.rolling(k_period, min_periods=k_period).min()
    high_max = high.rolling(k_period, min_periods=k_period).max()
    k = 100.0 * (close - low_min) / (high_max - low_min).replace(0.0, np.nan)
    d = k.rolling(d_period, min_periods=d_period).mean()
    return k, d


def cci(high: pd.Series, low: pd.Series, close: pd.Series, period: int = 20) -> pd.Series:
    tp = (high + low + close) / 3.0
    ma = tp.rolling(period, min_periods=period).mean()
    md = tp.rolling(period, min_periods=period).apply(lambda x: float(np.mean(np.abs(x - np.mean(x)))), raw=True)
    return (tp - ma) / (0.015 * md.replace(0.0, np.nan))


def williams_r(high: pd.Series, low: pd.Series, close: pd.Series, period: int = 14) -> pd.Series:
    hh = high.rolling(period, min_periods=period).max()
    ll = low.rolling(period, min_periods=period).min()
    return -100.0 * (hh - close) / (hh - ll).replace(0.0, np.nan)


def zscore(series: pd.Series, period: int = 20) -> pd.Series:
    mu = series.rolling(period, min_periods=period).mean()
    sd = series.rolling(period, min_periods=period).std(ddof=0).replace(0.0, np.nan)
    return (series - mu) / sd


def historical_volatility(close: pd.Series, period: int = 20) -> pd.Series:
    log_ret = np.log(close / close.shift(1))
    return log_ret.rolling(period, min_periods=period).std(ddof=1) * np.sqrt(252.0)


def bollinger_band_width(close: pd.Series, period: int = 20, num_std: float = 2.0) -> pd.Series:
    mid, upper, lower = bollinger_bands(close, period, num_std)
    return (upper - lower) / mid.replace(0.0, np.nan)


def obv(close: pd.Series, volume: pd.Series) -> pd.Series:
    direction = np.sign(close.diff()).fillna(0.0)
    return (direction * volume).cumsum()


def mfi(high: pd.Series, low: pd.Series, close: pd.Series, volume: pd.Series, period: int = 14) -> pd.Series:
    tp = (high + low + close) / 3.0
    mf = tp * volume
    pos = mf.where(tp > tp.shift(1), 0.0).rolling(period, min_periods=period).sum()
    neg = mf.where(tp < tp.shift(1), 0.0).rolling(period, min_periods=period).sum().replace(0.0, np.nan)
    mr = pos / neg
    return 100.0 - (100.0 / (1.0 + mr))


def linear_regression_slope(series: pd.Series, period: int = 20) -> pd.Series:
    """Rolling OLS linear regression slope via O(n) dual prefix sums."""
    vals = prefix_linear_regression_slope(series.to_numpy(dtype=float), period)
    return pd.Series(vals, index=series.index, dtype=float)


def ichimoku(
    high: pd.Series,
    low: pd.Series,
    close: pd.Series,
    tenkan: int = 9,
    kijun: int = 26,
    senkou_b_period: int = 52,
) -> tuple[pd.Series, pd.Series, pd.Series, pd.Series]:
    """
    Causal Ichimoku Cloud components (zero look-ahead — spans are NOT forward-shifted
    for signal generation). Returns (tenkan_sen, kijun_sen, senkou_a, senkou_b).
    """
    tenkan_sen = (
        high.rolling(tenkan, min_periods=tenkan).max()
        + low.rolling(tenkan, min_periods=tenkan).min()
    ) / 2.0
    kijun_sen = (
        high.rolling(kijun, min_periods=kijun).max()
        + low.rolling(kijun, min_periods=kijun).min()
    ) / 2.0
    # Shift backwards by kijun so at bar `t` we evaluate the cloud formed `kijun` bars ago
    senkou_a = ((tenkan_sen + kijun_sen) / 2.0).shift(kijun)
    senkou_b = (
        (
            high.rolling(senkou_b_period, min_periods=senkou_b_period).max()
            + low.rolling(senkou_b_period, min_periods=senkou_b_period).min()
        )
        / 2.0
    ).shift(kijun)
    return tenkan_sen, kijun_sen, senkou_a, senkou_b


def engle_granger_cointegration(
    series_a: pd.Series, series_b: pd.Series, max_lags: int = 2
) -> dict:
    """
    Engle-Granger two-step cointegration test:
      1. OLS regression: a_t = alpha + beta * b_t + e_t
      2. Augmented Dickey-Fuller (ADF) regression on residual e_t:
         Δe_t = gamma * e_{t-1} + Σ delta_i * Δe_{t-i} + eps_t
    Returns ADF t-statistic, MacKinnon critical values, half-life & spread metrics.
    """
    a = series_a.astype(float).to_numpy()
    b = series_b.astype(float).to_numpy()
    n = min(len(a), len(b))
    a, b = a[-n:], b[-n:]

    if n < 20:
        return {
            "adf_t_stat": 0.0,
            "critical_1pct": -3.90,
            "critical_5pct": -3.34,
            "critical_10pct": -3.04,
            "is_cointegrated_5pct": False,
            "half_life_days": None,
            "hedge_ratio": 1.0,
            "intercept": 0.0,
            "correlation": 0.0,
            "latest_zscore": 0.0,
            "spread_mean": 0.0,
            "spread_std": 0.0,
            "spread_series": [],
        }

    design = np.column_stack([np.ones(n), b])
    coef, _, _, _ = np.linalg.lstsq(design, a, rcond=None)
    intercept, hedge_ratio = float(coef[0]), float(coef[1])
    resid = a - (intercept + hedge_ratio * b)

    # ADF regression on residual e_t
    de = np.diff(resid)
    lags = max(0, min(max_lags, (len(de) // 10)))
    rows = len(de) - lags
    y = de[lags:]
    cols = [resid[lags : len(resid) - 1]]
    for k in range(1, lags + 1):
        cols.append(de[lags - k : len(de) - k])
    X = np.column_stack(cols)

    beta_adf, _, _, _ = np.linalg.lstsq(X, y, rcond=None)
    err = y - X @ beta_adf
    dof = max(1, rows - X.shape[1])
    s2 = float(np.sum(err * err) / dof)
    try:
        xtx_inv = np.linalg.inv(X.T @ X)
        se_gamma = float(np.sqrt(max(1e-18, s2 * xtx_inv[0, 0])))
        t_stat = float(beta_adf[0] / se_gamma)
    except np.linalg.LinAlgError:
        t_stat = 0.0

    # Ornstein-Uhlenbeck half-life approximation from AR(1) slope gamma
    gamma = float(beta_adf[0])
    half_life = float(-np.log(2.0) / np.log(1.0 + gamma)) if (-0.99 < gamma < -1e-4) else None

    spread = pd.Series(resid)
    z = zscore(spread, min(30, max(5, n // 3)))
    latest_z = float(z.iloc[-1]) if not np.isnan(z.iloc[-1]) else 0.0
    corr = float(np.corrcoef(a, b)[0, 1]) if n > 2 else 0.0
    z_clean = z.fillna(0.0).to_numpy()
    tail = min(90, len(resid))
    spread_series = [
        {"idx": i, "spread": round(float(resid[-tail + i]), 3), "zscore": round(float(z_clean[-tail + i]), 3)}
        for i in range(tail)
    ]

    return {
        "adf_t_stat": round(t_stat, 4),
        "critical_1pct": -3.90,
        "critical_5pct": -3.34,
        "critical_10pct": -3.04,
        "is_cointegrated_5pct": bool(t_stat < -3.34),
        "half_life_days": round(half_life, 2) if half_life is not None else None,
        "hedge_ratio": round(hedge_ratio, 4),
        "intercept": round(intercept, 4),
        "correlation": round(corr, 4),
        "latest_zscore": round(latest_z, 4),
        "spread_mean": round(float(spread.mean()), 4),
        "spread_std": round(float(spread.std(ddof=1)), 4),
        "spread_series": spread_series,
    }


def pairs_zscore_spread(series_a: pd.Series, series_b: pd.Series, period: int = 30) -> dict:
    """Compute OLS hedge ratio, spread z-score, correlation and Engle-Granger cointegration stats."""
    return engle_granger_cointegration(series_a, series_b)
