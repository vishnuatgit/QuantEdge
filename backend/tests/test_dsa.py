"""Tests for QuantEdge quantitative DSA primitives, O(n) indicators, and DSA-backed endpoints."""

import time

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.accounting.ledger import get_or_create_default_account
from app.core.database import Base, get_db
from app.core.dsa import (
    PriceTimeOrderBook,
    RangeExtremaSegmentTree,
    SymbolTrie,
    TTLLRUCache,
    build_simulated_nse_book,
    prefix_linear_regression_slope,
    prefix_weighted_moving_average,
    slice_bars_by_date_bisect,
    sliding_window_max,
    sliding_window_min,
)
from app.core.security import reset_all_security_state
from app.iam.rbac import seed_iam
from app.indicators.technical import donchian_channels, linear_regression_slope, wma
from app.main import create_app
from app.market_data.registry import seed_instruments
from app.strategies.engine import seed_default_strategies


# ---------------------------------------------------------------------------
# 1. Monotonic Deque (sliding window extrema) vs pandas reference
# ---------------------------------------------------------------------------


def test_monotonic_deque_matches_pandas_with_nans_and_large_prices():
    rng = np.random.default_rng(7)
    arr = 100_000.0 + rng.normal(0.0, 500.0, size=250)
    arr[[0, 17, 50, 51, 120, 249]] = np.nan
    s = pd.Series(arr)

    for w in (1, 5, 14, 20):
        expected_max = s.rolling(w, min_periods=w).max().to_numpy()
        expected_min = s.rolling(w, min_periods=w).min().to_numpy()
        np.testing.assert_allclose(sliding_window_max(arr, w), expected_max, rtol=0, atol=1e-9, equal_nan=True)
        np.testing.assert_allclose(sliding_window_min(arr, w), expected_min, rtol=0, atol=1e-9, equal_nan=True)

    with pytest.raises(ValueError):
        sliding_window_max(arr, 0)
    with pytest.raises(ValueError):
        sliding_window_min(arr, 0)


def test_donchian_channels_shifted_causal():
    rng = np.random.default_rng(11)
    high = pd.Series(1000.0 + np.cumsum(rng.normal(0, 5, 120)) + 10.0)
    low = high - 20.0
    upper, mid, lower = donchian_channels(high, low, period=20)
    ref_upper = high.shift(1).rolling(20, min_periods=20).max()
    ref_lower = low.shift(1).rolling(20, min_periods=20).min()
    ref_mid = (ref_upper + ref_lower) / 2.0
    np.testing.assert_allclose(upper.to_numpy(), ref_upper.to_numpy(), rtol=0, atol=1e-9, equal_nan=True)
    np.testing.assert_allclose(lower.to_numpy(), ref_lower.to_numpy(), rtol=0, atol=1e-9, equal_nan=True)
    np.testing.assert_allclose(mid.to_numpy(), ref_mid.to_numpy(), rtol=0, atol=1e-9, equal_nan=True)


# ---------------------------------------------------------------------------
# 2. Dual Prefix Sums (WMA & Linear Regression Slope) vs naive reference
# ---------------------------------------------------------------------------


def test_prefix_wma_and_slope_match_naive_with_nans():
    rng = np.random.default_rng(21)
    arr = 125_000.0 + np.cumsum(rng.normal(0.0, 250.0, size=300))
    arr[[5, 6, 80, 199]] = np.nan
    s = pd.Series(arr)

    for p in (1, 5, 14, 21):
        weights = np.arange(1, p + 1, dtype=float)
        ref_wma = s.rolling(p, min_periods=p).apply(lambda x: float(np.dot(x, weights) / weights.sum()), raw=True)
        np.testing.assert_allclose(
            prefix_weighted_moving_average(arr, p), ref_wma.to_numpy(), rtol=1e-9, atol=1e-9, equal_nan=True
        )
        np.testing.assert_allclose(wma(s, p).to_numpy(), ref_wma.to_numpy(), rtol=1e-9, atol=1e-9, equal_nan=True)

    for p in (2, 5, 14, 20):
        x = np.arange(p, dtype=float)
        xm = x.mean()
        denom = float(np.sum((x - xm) ** 2))
        ref_slope = s.rolling(p, min_periods=p).apply(
            lambda y: float(np.sum((x - xm) * (y - y.mean())) / denom), raw=True
        )
        np.testing.assert_allclose(
            prefix_linear_regression_slope(arr, p), ref_slope.to_numpy(), rtol=1e-7, atol=1e-6, equal_nan=True
        )
        np.testing.assert_allclose(
            linear_regression_slope(s, p).to_numpy(), ref_slope.to_numpy(), rtol=1e-7, atol=1e-6, equal_nan=True
        )

    with pytest.raises(ValueError):
        prefix_weighted_moving_average(arr, 0)
    with pytest.raises(ValueError):
        prefix_linear_regression_slope(arr, 1)


# ---------------------------------------------------------------------------
# 3. Prefix Trie autocomplete
# ---------------------------------------------------------------------------


def test_symbol_trie_prefix_and_token_lookup():
    trie = SymbolTrie()
    trie.insert("NSE:RELIANCE", "RELIANCE", exchange_token="2885", name="Reliance Industries Limited")
    trie.insert("NSE:RELINFRA", "RELINFRA", exchange_token="553", name="Reliance Infrastructure")
    trie.insert("NSE:HDFCBANK", "HDFCBANK", exchange_token="1333", name="HDFC Bank Limited")

    assert trie.search_prefix("rel") == ["NSE:RELIANCE", "NSE:RELINFRA"]
    assert trie.search_prefix("ind") == ["NSE:RELIANCE"]
    assert trie.search_prefix("288") == ["NSE:RELIANCE"]
    assert trie.search_prefix("BANK") == ["NSE:HDFCBANK"]
    assert trie.search_prefix("nonexistent") == []
    assert trie.search_prefix("   ") == []


# ---------------------------------------------------------------------------
# 4. Dual-Heap Price-Time Priority Limit Order Book
# ---------------------------------------------------------------------------


def test_order_book_fifo_priority_lazy_cancel_and_impact():
    book = PriceTimeOrderBook(symbol="NSE:RELIANCE")
    b1 = book.add_limit_order("BUY", 2500.00, 50, order_id="B1")
    book.add_limit_order("BUY", 2499.50, 100, order_id="B2")
    book.add_limit_order("SELL", 2501.00, 40, order_id="A1")
    book.add_limit_order("SELL", 2501.00, 60, order_id="A2")
    book.add_limit_order("SELL", 2502.00, 100, order_id="A3")

    assert book.best_bid() == 2500.00
    assert book.best_ask() == 2501.00
    assert book.spread_bps() == pytest.approx(((1.0 / 2500.5) * 10_000.0), abs=0.01)

    # Lazy cancel best bid
    assert book.cancel_order(b1) is True
    assert book.cancel_order(b1) is False
    assert book.best_bid() == 2499.50

    # Market BUY 120 must consume A1 (40) -> A2 (60) FIFO at 2501.00, then A3 (20) at 2502.00
    fill = book.match_market_order("BUY", 120)
    assert fill["filled_qty"] == 120
    assert fill["unfilled_qty"] == 0
    assert [f["resting_order_id"] for f in fill["fills"]] == ["A1", "A2", "A3"]
    expected_vwap = (100 * 2501.00 + 20 * 2502.00) / 120.0
    assert fill["vwap"] == pytest.approx(expected_vwap, abs=0.01)
    assert fill["slippage_bps"] > 0.0

    # Partial fill when exhausting resting liquidity
    tail = book.match_market_order("BUY", 200)
    assert tail["filled_qty"] == 80
    assert tail["unfilled_qty"] == 120

    # Deterministic simulated book helper
    sim = build_simulated_nse_book(ltp=2500.0, tick_size=0.05, lot_size=1, levels=5, seed=99, symbol="NSE:RELIANCE")
    d = sim.depth(levels=5)
    assert len(d["bids"]) == 5 and len(d["asks"]) == 5
    assert d["best_bid"] < d["best_ask"]


# ---------------------------------------------------------------------------
# 5. Iterative Segment Tree + Binary Search Date Slicing
# ---------------------------------------------------------------------------


def _brute_range_stats(highs, lows, closes, left, right):
    max_high = float(np.max(highs[left : right + 1]))
    min_low = float(np.min(lows[left : right + 1]))
    peak = closes[left]
    max_dd = 0.0
    for i in range(left, right + 1):
        if closes[i] > peak:
            peak = closes[i]
        dd = (closes[i] - peak) / peak if peak > 0 else 0.0
        if dd < max_dd:
            max_dd = dd
    return max_high, min_low, max_dd


def test_segment_tree_matches_brute_force_across_random_ranges():
    rng = np.random.default_rng(42)
    closes = 1000.0 + np.cumsum(rng.normal(0.5, 18.0, size=180))
    closes = np.maximum(closes, 100.0)
    highs = closes + rng.uniform(1.0, 20.0, size=180)
    lows = np.maximum(1.0, closes - rng.uniform(1.0, 20.0, size=180))

    tree = RangeExtremaSegmentTree(highs, lows, closes)
    assert len(tree) == 180

    for _ in range(100):
        a = int(rng.integers(0, 180))
        b = int(rng.integers(a, 180))
        got = tree.query_range(a, b)
        exp_h, exp_l, exp_dd = _brute_range_stats(highs, lows, closes, a, b)
        assert got["range_high"] == pytest.approx(exp_h, abs=0.01)
        assert got["range_low"] == pytest.approx(exp_l, abs=0.01)
        assert got["max_drawdown"] == pytest.approx(exp_dd, abs=1e-5)

    # Bisect slicing
    dates = [f"2026-01-{d:02d}" for d in range(1, 31)]
    assert slice_bars_by_date_bisect(dates, "2026-01-10", "2026-01-15") == (9, 15)
    assert slice_bars_by_date_bisect(dates, None, "2026-01-03") == (0, 3)
    assert slice_bars_by_date_bisect(dates, "2026-02-01", None) == (30, 30)


# ---------------------------------------------------------------------------
# 6. TTL LRU Cache
# ---------------------------------------------------------------------------


def test_ttl_lru_cache_eviction_and_expiry():
    cache = TTLLRUCache(max_size=2, ttl_seconds=0.15)
    cache.set("a", 1)
    cache.set("b", 2)
    assert cache.get("a") == 1  # "a" becomes MRU, "b" is LRU
    cache.set("c", 3)  # evicts "b"
    assert cache.get("b") is None
    assert cache.get("a") == 1
    assert cache.get("c") == 3
    time.sleep(0.18)
    assert cache.get("a") is None
    stats = cache.stats()
    assert stats["evictions"] >= 2
    assert stats["hits"] == 3
    assert stats["misses"] == 2


# ---------------------------------------------------------------------------
# 7. FastAPI DSA Endpoints
# ---------------------------------------------------------------------------


@pytest.fixture()
def dsa_client():
    reset_all_security_state()
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    with TestingSession() as db:
        seed_instruments(db)
        get_or_create_default_account(db)
        seed_default_strategies(db)
        seed_iam(db)

    app = create_app()

    def _override():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override
    with TestClient(app) as client:
        yield client


def test_dsa_api_endpoints(dsa_client: TestClient):
    headers = {"X-User-Id": "usr-admin", "X-Workspace-Id": "ws-personal"}

    # 1. Trie-backed instrument autocomplete
    r1 = dsa_client.get("/api/v1/market-data/instruments?q=REL", headers=headers)
    assert r1.status_code == 200
    symbols = [row["symbol"] for row in r1.json()["instruments"]]
    assert "RELIANCE" in symbols

    # 2. Dual-heap simulated Level-2 order book + impact preview
    r2 = dsa_client.get(
        "/api/v1/market-data/orderbook/NSE:RELIANCE?order_qty=50&side=BUY",
        headers=headers,
    )
    assert r2.status_code == 200
    payload2 = r2.json()
    assert payload2["depth_source_type"] == "SIMULATED"
    assert len(payload2["orderbook"]["bids"]) == 5
    assert len(payload2["orderbook"]["asks"]) == 5
    assert payload2["impact_preview"]["filled_qty"] > 0
    assert payload2["orderbook"]["best_bid"] < payload2["orderbook"]["best_ask"]

    bad_side = dsa_client.get("/api/v1/market-data/orderbook/NSE:RELIANCE?side=HOLD", headers=headers)
    assert bad_side.status_code == 400

    # 3. Segment tree + bisect range analytics
    r3 = dsa_client.get(
        "/api/v1/market-data/range-analytics/NSE:RELIANCE?start_date=2025-01-01&end_date=2025-12-31",
        headers=headers,
    )
    assert r3.status_code == 200
    payload3 = r3.json()
    assert payload3["bars"] > 0
    assert payload3["range_high"] >= payload3["range_low"]
    assert payload3["max_drawdown"] <= 0.0
