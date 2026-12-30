"""Comprehensive Unit Tests — Causal Indicators, Indian Cost Model, Black-Scholes & Auth Primitives."""

from decimal import Decimal
import math
import numpy as np
import pandas as pd
import pytest
from fastapi import HTTPException

from app.accounting.costs import calculate_equity_costs
from app.iam.auth import (
    create_access_token,
    decode_access_token,
    reset_token_blocklist,
    revoke_access_token,
    revoke_user_access_tokens,
    validate_password_strength,
)
from app.indicators.technical import atr, bollinger_bands, donchian_channels, ema, macd, rsi, sma
from app.options.engine import black_scholes_greeks, implied_volatility_bs


def _sample_ohlcv(n: int = 80) -> tuple[pd.Series, pd.Series, pd.Series]:
    rng = np.random.default_rng(42)
    rets = rng.normal(0.001, 0.015, size=n)
    close = pd.Series(1000.0 * np.cumprod(1.0 + rets))
    high = close * 1.012
    low = close * 0.988
    return high, low, close


def test_indicators_are_strictly_causal_zero_lookahead():
    high, low, close = _sample_ohlcv(80)
    high_mod, low_mod, close_mod = high.copy(), low.copy(), close.copy()
    # Mutate final 10 bars aggressively; bars [0:70] MUST stay bit-for-bit identical
    close_mod.iloc[70:] = close_mod.iloc[70:] * 2.5
    high_mod.iloc[70:] = high_mod.iloc[70:] * 2.5
    low_mod.iloc[70:] = low_mod.iloc[70:] * 0.5

    for fn_res_a, fn_res_b in [
        (sma(close, 20), sma(close_mod, 20)),
        (ema(close, 12), ema(close_mod, 12)),
        (rsi(close, 14), rsi(close_mod, 14)),
        (bollinger_bands(close, 20)[1], bollinger_bands(close_mod, 20)[1]),
        (macd(close)[0], macd(close_mod)[0]),
        (donchian_channels(high, low, 20)[0], donchian_channels(high_mod, low_mod, 20)[0]),
        (atr(high, low, close, 14), atr(high_mod, low_mod, close_mod, 14)),
    ]:
        pd.testing.assert_series_equal(fn_res_a.iloc[:70], fn_res_b.iloc[:70])


def test_indicator_value_bounds_and_validation():
    _, _, close = _sample_ohlcv(60)
    r = rsi(close, 14).dropna()
    assert (r >= 0.0).all() and (r <= 100.0).all()

    mid, upper, lower = bollinger_bands(close, 20, 2.0)
    valid = mid.dropna().index
    assert (upper.loc[valid] >= mid.loc[valid]).all()
    assert (mid.loc[valid] >= lower.loc[valid]).all()

    with pytest.raises(ValueError):
        sma(close, 0)
    with pytest.raises(ValueError):
        ema(close, 0)
    with pytest.raises(ValueError):
        rsi(close, 1)
    with pytest.raises(ValueError):
        macd(close, fast=26, slow=12)


def test_indian_statutory_cost_schedule_math():
    # Large ₹1,00,000 delivery BUY on NSE -> brokerage capped at ₹20
    nse_buy = calculate_equity_costs(Decimal("100000"), side="BUY", exchange="NSE", intraday=False)
    assert nse_buy.brokerage == Decimal("20.00")
    assert nse_buy.stt == Decimal("100.00")  # 0.1%
    assert nse_buy.stamp_duty == Decimal("15.00")  # 0.015% buy-only
    assert nse_buy.sebi_fee == Decimal("0.10")
    assert nse_buy.total == nse_buy.brokerage + nse_buy.stt + nse_buy.exchange_txn + nse_buy.sebi_fee + nse_buy.gst + nse_buy.stamp_duty

    # Delivery SELL has NO stamp duty
    nse_sell = calculate_equity_costs(Decimal("100000"), side="SELL", exchange="NSE", intraday=False)
    assert nse_sell.stamp_duty == Decimal("0.00")

    # BSE exchange txn charge > NSE
    bse_buy = calculate_equity_costs(Decimal("100000"), side="BUY", exchange="BSE", intraday=False)
    assert bse_buy.exchange_txn > nse_buy.exchange_txn

    # Intraday BUY has 0 STT; intraday SELL has 0.025% STT
    intra_buy = calculate_equity_costs(Decimal("100000"), side="BUY", exchange="NSE", intraday=True)
    intra_sell = calculate_equity_costs(Decimal("100000"), side="SELL", exchange="NSE", intraday=True)
    assert intra_buy.stt == Decimal("0.00")
    assert intra_sell.stt == Decimal("25.00")

    # Small ₹10,000 order -> brokerage 0.03% = ₹3.00 (uncapped)
    small = calculate_equity_costs(Decimal("10000"), side="BUY", exchange="NSE", intraday=False)
    assert small.brokerage == Decimal("3.00")


def test_black_scholes_put_call_parity_and_iv_inversion():
    spot, strike, t, r, vol = 24500.0, 24000.0, 30.0 / 365.0, 0.065, 0.18
    ce = black_scholes_greeks(spot, strike, t, r, vol, "CE")
    pe = black_scholes_greeks(spot, strike, t, r, vol, "PE")

    lhs = ce["price"] - pe["price"]
    rhs = spot - strike * math.exp(-r * t)
    assert abs(lhs - rhs) < 1e-2

    recovered_iv = implied_volatility_bs(ce["price"], spot, strike, t, r, "CE")
    assert abs(recovered_iv - vol) < 1e-3

    with pytest.raises(ValueError):
        black_scholes_greeks(spot, strike, t, r, vol, "XX")


def test_password_strength_policy_and_jwt_jti_blocklist():
    reset_token_blocklist()
    for weak in ["short", "password", "12345678", "qwerty123", "alllowercase", "onlylowercaseletters"]:
        with pytest.raises(ValueError):
            validate_password_strength(weak)

    for strong in ["QuantEdge@2026", "MyPass#1", "correct-horse-99"]:
        validate_password_strength(strong)

    t1 = create_access_token("usr-test", "t@quantedge.test", "ws-1")
    t2 = create_access_token("usr-test", "t@quantedge.test", "ws-1")
    c1 = decode_access_token(t1)
    c2 = decode_access_token(t2)
    assert c1["iss"] == "quantedge"
    assert c1["aud"] == "quantedge-api"
    assert c1["jti"] != c2["jti"]

    revoke_access_token(c1["jti"], c1["exp"])
    with pytest.raises(HTTPException) as exc:
        decode_access_token(t1)
    assert exc.value.status_code == 401
    # t2 still valid until user-wide revocation
    assert decode_access_token(t2)["sub"] == "usr-test"

    revoke_user_access_tokens("usr-test")
    with pytest.raises(HTTPException) as exc2:
        decode_access_token(t2)
    assert exc2.value.status_code == 401

    # Freshly minted token AFTER revocation remains valid (no 1s iat collision)
    t3 = create_access_token("usr-test", "t@quantedge.test", "ws-1")
    assert decode_access_token(t3)["sub"] == "usr-test"
    reset_token_blocklist()


def test_render_postgres_url_normalization_and_origin_regex():
    from app.core.config import Settings
    from app.core.database import normalize_database_url

    assert normalize_database_url("postgres://u:p@h:5432/db") == "postgresql+psycopg://u:p@h:5432/db"
    assert normalize_database_url("postgresql://u:p@h:5432/db") == "postgresql+psycopg://u:p@h:5432/db"
    assert normalize_database_url("postgresql+psycopg://u:p@h:5432/db") == "postgresql+psycopg://u:p@h:5432/db"
    assert normalize_database_url("sqlite:///./quantedge.db") == "sqlite:///./quantedge.db"

    cfg = Settings(
        cors_origins="https://quantedge-frontend.onrender.com,https://quantedge.vercel.app",
        cors_origin_regex=r"^https://quantedge(-[a-z0-9-]+)?\.onrender\.com$",
    )
    assert cfg.is_allowed_origin("https://quantedge-frontend.onrender.com") is True
    assert cfg.is_allowed_origin("https://quantedge-frontend-abc1.onrender.com") is True
    assert cfg.is_allowed_origin("https://quantedge.vercel.app") is True
    assert cfg.is_allowed_origin("https://evil.example.com") is False


def test_monte_carlo_bootstrap_produces_spread():
    from app.backtesting.engine import _monte_carlo_trades

    trades = [
        {"net_pnl": 12000.0},
        {"net_pnl": -5000.0},
        {"net_pnl": 8500.0},
        {"net_pnl": -4000.0},
        {"net_pnl": 15000.0},
        {"net_pnl": -6500.0},
        {"net_pnl": 9000.0},
        {"net_pnl": -3000.0},
    ]
    mc = _monte_carlo_trades(trades, 1_000_000.0, simulations=300)
    assert mc["simulations"] == 300
    assert mc["p5_final_equity"] < mc["p50_final_equity"] < mc["p95_final_equity"]
    assert mc["p95_max_drawdown"] <= 0.0


def test_seed_bundled_kaggle_candles_is_idempotent(tmp_path):
    from sqlalchemy import create_engine, func, select
    from sqlalchemy.orm import Session
    from app.core.database import Base
    from app.market_data.csv_adapter import seed_bundled_kaggle_candles
    from app.market_data.registry import seed_instruments
    from app.models.entities import HistoricalCandleModel

    engine = create_engine(f"sqlite:///{tmp_path / 'kaggle_seed_test.db'}")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        seed_instruments(db)
        inserted_first = seed_bundled_kaggle_candles(db)
        assert inserted_first > 15000
        count_first = db.scalar(select(func.count(HistoricalCandleModel.id)))
        assert count_first == inserted_first

        inserted_second = seed_bundled_kaggle_candles(db)
        assert inserted_second == 0
        assert db.scalar(select(func.count(HistoricalCandleModel.id))) == count_first
