"""
Production-Grade Quantitative Data Structures & Algorithms (DSA) for QuantEdge.

Pure Python stdlib + NumPy primitives with documented time/space complexity:
  1. Monotonic Deque (sliding_window_max / sliding_window_min) — O(n) time, O(k) space
  2. Dual Prefix Sums (prefix_weighted_moving_average / prefix_linear_regression_slope) — O(n) time
  3. Prefix Trie (SymbolTrie) — O(L + m) instrument autocomplete
  4. Dual-Heap Price-Time Priority Limit Order Book (PriceTimeOrderBook) — O(log M) insert/match, O(1) lazy cancel
  5. Iterative Segment Tree (RangeExtremaSegmentTree) + Binary Search Date Slicing — O(log n) range queries
  6. Bounded O(1) TTL LRU Cache (TTLLRUCache) — OrderedDict eviction with expiry
"""

from __future__ import annotations

from bisect import bisect_left, bisect_right
from collections import OrderedDict, deque
import heapq
import random
import time
from typing import Any

import numpy as np


# ---------------------------------------------------------------------------
# 1. Monotonic Deque — O(n) sliding window extrema (strictly causal)
# ---------------------------------------------------------------------------


def _sliding_window_extrema(values: np.ndarray, window: int, *, find_max: bool) -> np.ndarray:
    """
    Strictly causal sliding-window maximum or minimum via a monotonic deque.

    Time complexity:  O(n) amortized (each index pushed and popped at most once).
    Space complexity: O(window).
    NaN semantics match ``pandas.Series.rolling(window, min_periods=window)``:
    if any element in the active window is NaN, the output at that index is NaN.
    """
    if window < 1:
        raise ValueError("Window size must be >= 1")
    arr = np.asarray(values, dtype=float)
    n = len(arr)
    out = np.full(n, np.nan, dtype=float)
    if n == 0 or window > n:
        return out

    dq: deque[int] = deque()
    last_nan = -1

    for i in range(n):
        val = arr[i]
        if np.isnan(val):
            last_nan = i
            dq.clear()
            continue

        # Evict indices that fell out of the [i - window + 1, i] window
        left_bound = i - window + 1
        while dq and dq[0] < left_bound:
            dq.popleft()

        if find_max:
            while dq and arr[dq[-1]] <= val:
                dq.pop()
        else:
            while dq and arr[dq[-1]] >= val:
                dq.pop()

        dq.append(i)

        if i >= window - 1 and last_nan < left_bound:
            out[i] = arr[dq[0]]

    return out


def sliding_window_max(values: np.ndarray, window: int) -> np.ndarray:
    """Causal rolling maximum over ``window`` bars in O(n) time, O(k) space."""
    return _sliding_window_extrema(values, window, find_max=True)


def sliding_window_min(values: np.ndarray, window: int) -> np.ndarray:
    """Causal rolling minimum over ``window`` bars in O(n) time, O(k) space."""
    return _sliding_window_extrema(values, window, find_max=False)


# ---------------------------------------------------------------------------
# 2. Dual Prefix Sums — O(n) WMA and Linear Regression Slope
# ---------------------------------------------------------------------------


def _build_dual_prefix(arr: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray, float]:
    """
    Build shifted cumulative sums for exact O(n) windowed weighted calculations.

    Subtracting the first finite observation preserves full float64 precision
    even for high-priced Indian equities (e.g., ₹1,00,000+ tickers) over long histories.
    """
    n = len(arr)
    nan_mask = np.isnan(arr)
    nan_count = np.empty(n + 1, dtype=np.int64)
    nan_count[0] = 0
    np.cumsum(nan_mask, out=nan_count[1:])

    finite = arr[~nan_mask]
    base = float(finite[0]) if finite.size > 0 else 0.0

    clean = np.where(nan_mask, 0.0, arr - base)
    weights = np.arange(1, n + 1, dtype=float)

    p = np.empty(n + 1, dtype=float)
    p[0] = 0.0
    np.cumsum(clean, out=p[1:])

    q = np.empty(n + 1, dtype=float)
    q[0] = 0.0
    np.cumsum(weights * clean, out=q[1:])
    return p, q, nan_count, base


def prefix_weighted_moving_average(values: np.ndarray, period: int) -> np.ndarray:
    """
    Linearly Weighted Moving Average (WMA) via dual prefix sums.

    Time complexity:  O(n) (vs O(n * period) rolling callback).
    Space complexity: O(n).
    """
    if period < 1:
        raise ValueError("WMA period must be >= 1")
    arr = np.asarray(values, dtype=float)
    n = len(arr)
    out = np.full(n, np.nan, dtype=float)
    if n == 0 or period > n:
        return out

    p, q, nan_count, base = _build_dual_prefix(arr)
    denom = period * (period + 1) / 2.0

    r_idx = np.arange(period, n + 1)
    l_idx = r_idx - period
    valid = (nan_count[r_idx] - nan_count[l_idx]) == 0

    win_sum = p[r_idx] - p[l_idx]
    win_weighted = (q[r_idx] - q[l_idx]) - l_idx * win_sum
    result = win_weighted / denom + base

    out_slice = out[period - 1 :]
    out_slice[valid] = result[valid]
    return out


def prefix_linear_regression_slope(values: np.ndarray, period: int) -> np.ndarray:
    """
    Rolling Ordinary Least Squares (OLS) slope via dual prefix sums.

    Time complexity:  O(n) (vs O(n * period) rolling callback).
    Space complexity: O(n).
    """
    if period < 2:
        raise ValueError("Linear regression slope period must be >= 2")
    arr = np.asarray(values, dtype=float)
    n = len(arr)
    out = np.full(n, np.nan, dtype=float)
    if n == 0 or period > n:
        return out

    p, q, nan_count, _base = _build_dual_prefix(arr)
    denom = period * (period * period - 1.0) / 12.0
    half_p1 = (period + 1.0) / 2.0

    r_idx = np.arange(period, n + 1)
    l_idx = r_idx - period
    valid = (nan_count[r_idx] - nan_count[l_idx]) == 0

    win_sum = p[r_idx] - p[l_idx]
    win_weighted = (q[r_idx] - q[l_idx]) - l_idx * win_sum
    # Note: slope is strictly translation-invariant so `_base` cancels identically.
    result = (win_weighted - half_p1 * win_sum) / denom

    out_slice = out[period - 1 :]
    out_slice[valid] = result[valid]
    return out


# ---------------------------------------------------------------------------
# 3. Prefix Trie — O(L + m) instrument autocomplete
# ---------------------------------------------------------------------------


class _TrieNode:
    __slots__ = ("children", "ids", "seen")

    def __init__(self) -> None:
        self.children: dict[str, _TrieNode] = {}
        self.ids: list[str] = []
        self.seen: set[str] = set()


class SymbolTrie:
    """
    Prefix Trie for fast NSE/BSE symbol, token, and company-name autocomplete.

    Insert complexity: O(total chars indexed).
    Query complexity:  O(L + m) where L is query length and m is match count.
    """

    def __init__(self) -> None:
        self._root = _TrieNode()

    def _index_token(self, token: str, instrument_id: str) -> None:
        clean = token.strip().lower()
        if not clean:
            return
        node = self._root
        for ch in clean:
            nxt = node.children.get(ch)
            if nxt is None:
                nxt = _TrieNode()
                node.children[ch] = nxt
            node = nxt
            if instrument_id not in node.seen:
                node.seen.add(instrument_id)
                node.ids.append(instrument_id)

    def insert(
        self,
        instrument_id: str,
        symbol: str,
        exchange_token: str = "",
        name: str = "",
    ) -> None:
        self._index_token(symbol, instrument_id)
        if exchange_token:
            self._index_token(exchange_token, instrument_id)
        if name:
            for part in name.split():
                self._index_token(part, instrument_id)

    def search_prefix(self, query: str) -> list[str]:
        clean = query.strip().lower()
        if not clean:
            return []
        node = self._root
        for ch in clean:
            nxt = node.children.get(ch)
            if nxt is None:
                return []
            node = nxt
        return list(node.ids)


# ---------------------------------------------------------------------------
# 4. Dual-Heap Price-Time Priority Limit Order Book
# ---------------------------------------------------------------------------


class PriceTimeOrderBook:
    """
    Simulated exchange-style limit order book using dual binary heaps:
      - Bids: max-heap via (-price, seq, order_id)
      - Asks: min-heap via (+price, seq, order_id)
      - Order registry dict for O(1) lazy cancellation.

    Time complexity:
      - add_limit_order:    O(log M)
      - cancel_order:       O(1) lazy mark
      - best_bid/best_ask:  O(1) amortized
      - match_market_order: O(K log M) for K consumed orders
    """

    def __init__(self, symbol: str = "SIMULATED") -> None:
        self.symbol = symbol
        self._bids: list[tuple[float, int, str]] = []
        self._asks: list[tuple[float, int, str]] = []
        self._orders: dict[str, dict[str, Any]] = {}
        self._seq = 0

    def add_limit_order(
        self,
        side: str,
        price: float,
        quantity: int,
        order_id: str | None = None,
    ) -> str:
        side_u = side.upper()
        if side_u not in ("BUY", "SELL"):
            raise ValueError(f"Invalid order side '{side}'. Must be BUY or SELL.")
        if price <= 0 or quantity <= 0:
            raise ValueError("Limit order price and quantity must be positive.")

        self._seq += 1
        oid = order_id or f"ORD-{self._seq}"
        if oid in self._orders and self._orders[oid]["active"]:
            raise ValueError(f"Duplicate active order_id '{oid}'.")

        price_f = round(float(price), 4)
        self._orders[oid] = {
            "side": side_u,
            "price": price_f,
            "qty": int(quantity),
            "seq": self._seq,
            "active": True,
        }
        if side_u == "BUY":
            heapq.heappush(self._bids, (-price_f, self._seq, oid))
        else:
            heapq.heappush(self._asks, (price_f, self._seq, oid))
        return oid

    def cancel_order(self, order_id: str) -> bool:
        order = self._orders.get(order_id)
        if not order or not order["active"]:
            return False
        order["active"] = False
        order["qty"] = 0
        return True

    def _prune_top(self, side: str) -> None:
        heap = self._bids if side == "BUY" else self._asks
        while heap:
            _, _, oid = heap[0]
            order = self._orders.get(oid)
            if order is None or not order["active"] or order["qty"] <= 0:
                heapq.heappop(heap)
            else:
                break

    def best_bid(self) -> float | None:
        self._prune_top("BUY")
        if not self._bids:
            return None
        return -self._bids[0][0]

    def best_ask(self) -> float | None:
        self._prune_top("SELL")
        if not self._asks:
            return None
        return self._asks[0][0]

    def spread_bps(self) -> float | None:
        bid = self.best_bid()
        ask = self.best_ask()
        if bid is None or ask is None:
            return None
        mid = (bid + ask) / 2.0
        if mid <= 0:
            return None
        return round(((ask - bid) / mid) * 10_000.0, 2)

    def depth(self, levels: int = 5) -> dict[str, Any]:
        """Return aggregated price-level depth without mutating book state."""
        bid_agg: dict[float, list[int]] = {}
        ask_agg: dict[float, list[int]] = {}
        for order in self._orders.values():
            if not order["active"] or order["qty"] <= 0:
                continue
            target = bid_agg if order["side"] == "BUY" else ask_agg
            price = order["price"]
            bucket = target.get(price)
            if bucket is None:
                target[price] = [order["qty"], 1]
            else:
                bucket[0] += order["qty"]
                bucket[1] += 1

        bids = [
            {"price": round(p, 2), "quantity": q, "orders": cnt}
            for p, (q, cnt) in sorted(bid_agg.items(), key=lambda kv: -kv[0])[:levels]
        ]
        asks = [
            {"price": round(p, 2), "quantity": q, "orders": cnt}
            for p, (q, cnt) in sorted(ask_agg.items(), key=lambda kv: kv[0])[:levels]
        ]
        return {
            "symbol": self.symbol,
            "best_bid": round(bids[0]["price"], 2) if bids else None,
            "best_ask": round(asks[0]["price"], 2) if asks else None,
            "spread_bps": self.spread_bps(),
            "bids": bids,
            "asks": asks,
        }

    def match_market_order(self, side: str, quantity: int) -> dict[str, Any]:
        """
        Execute a market order against resting liquidity using strict price-time priority.
        BUY consumes asks (lowest price, earliest seq); SELL consumes bids (highest price, earliest seq).
        """
        side_u = side.upper()
        if side_u not in ("BUY", "SELL"):
            raise ValueError(f"Invalid order side '{side}'. Must be BUY or SELL.")
        if quantity <= 0:
            raise ValueError("Market order quantity must be positive.")

        book_side = "SELL" if side_u == "BUY" else "BUY"
        heap = self._asks if side_u == "BUY" else self._bids
        self._prune_top(book_side)
        reference_price = self.best_ask() if side_u == "BUY" else self.best_bid()

        remaining = int(quantity)
        filled_qty = 0
        notional = 0.0
        fills: list[dict[str, Any]] = []

        while remaining > 0 and heap:
            self._prune_top(book_side)
            if not heap:
                break
            _, _, oid = heap[0]
            resting = self._orders[oid]
            take = min(remaining, resting["qty"])
            price = resting["price"]

            resting["qty"] -= take
            remaining -= take
            filled_qty += take
            notional += take * price

            fills.append(
                {
                    "resting_order_id": oid,
                    "price": round(price, 2),
                    "quantity": take,
                }
            )
            if resting["qty"] <= 0:
                resting["active"] = False
                heapq.heappop(heap)

        vwap = (notional / filled_qty) if filled_qty > 0 else None
        slippage_bps = None
        if vwap is not None and reference_price is not None and reference_price > 0:
            raw = (
                (vwap - reference_price) / reference_price
                if side_u == "BUY"
                else (reference_price - vwap) / reference_price
            )
            slippage_bps = round(max(0.0, raw * 10_000.0), 2)

        return {
            "side": side_u,
            "requested_qty": int(quantity),
            "filled_qty": filled_qty,
            "unfilled_qty": remaining,
            "reference_price": round(reference_price, 2) if reference_price is not None else None,
            "vwap": round(vwap, 2) if vwap is not None else None,
            "slippage_bps": slippage_bps,
            "fills": fills,
        }


def build_simulated_nse_book(
    ltp: float,
    tick_size: float = 0.05,
    lot_size: int = 1,
    levels: int = 5,
    seed: int = 42,
    symbol: str = "SIMULATED",
) -> PriceTimeOrderBook:
    """Deterministically build a simulated Level-2 NSE order book centered around ``ltp``."""
    book = PriceTimeOrderBook(symbol=symbol)
    if ltp <= 0:
        return book

    tick = tick_size if tick_size > 0 else 0.05
    lot = max(1, int(lot_size))
    rng = random.Random(seed)

    def _round_tick(price: float) -> float:
        return round(round(price / tick) * tick, 2)

    half_spread = max(tick, _round_tick(ltp * 0.0002))
    for lvl in range(levels):
        offset = half_spread + lvl * max(tick, _round_tick(ltp * 0.0003))
        bid_p = max(tick, _round_tick(ltp - offset))
        ask_p = max(bid_p + tick, _round_tick(ltp + offset))

        # Two resting FIFO orders per price level to model realistic queue depth
        for q_idx in range(2):
            bid_qty = rng.randint(2, 18) * lot * (lvl + 1)
            ask_qty = rng.randint(2, 18) * lot * (lvl + 1)
            book.add_limit_order("BUY", bid_p, bid_qty, order_id=f"SIM-B{lvl + 1}-{q_idx + 1}")
            book.add_limit_order("SELL", ask_p, ask_qty, order_id=f"SIM-A{lvl + 1}-{q_idx + 1}")

    return book


# ---------------------------------------------------------------------------
# 5. Iterative Segment Tree + Binary Search Date Slicing — O(log n) queries
# ---------------------------------------------------------------------------

# Node tuple: (max_high, min_low, max_close, min_close, max_drawdown)
_SegNode = tuple[float, float, float, float, float]


def _merge_nodes(left: _SegNode, right: _SegNode) -> _SegNode:
    l_high, l_low, l_cmax, l_cmin, l_dd = left
    r_high, r_low, r_cmax, r_cmin, r_dd = right
    cross_dd = ((r_cmin - l_cmax) / l_cmax) if l_cmax > 0 else 0.0
    return (
        l_high if l_high >= r_high else r_high,
        l_low if l_low <= r_low else r_low,
        l_cmax if l_cmax >= r_cmax else r_cmax,
        l_cmin if l_cmin <= r_cmin else r_cmin,
        min(l_dd, r_dd, cross_dd),
    )


class RangeExtremaSegmentTree:
    """
    Iterative segment tree for O(log n) range high, range low, and exact max drawdown queries.

    Build complexity: O(n).
    Query complexity: O(log n).
    Space complexity: O(n).
    """

    def __init__(self, highs: np.ndarray, lows: np.ndarray, closes: np.ndarray) -> None:
        h = np.asarray(highs, dtype=float)
        lo = np.asarray(lows, dtype=float)
        c = np.asarray(closes, dtype=float)
        if not (len(h) == len(lo) == len(c)):
            raise ValueError("highs, lows, and closes arrays must have equal length.")
        self._n = len(c)
        self._identity: _SegNode = (-np.inf, np.inf, -np.inf, np.inf, 0.0)
        self._tree: list[_SegNode] = [self._identity] * (2 * max(1, self._n))

        for i in range(self._n):
            ci = float(c[i])
            self._tree[self._n + i] = (float(h[i]), float(lo[i]), ci, ci, 0.0)
        for i in range(self._n - 1, 0, -1):
            self._tree[i] = _merge_nodes(self._tree[2 * i], self._tree[2 * i + 1])

    def __len__(self) -> int:
        return self._n

    def query_range(self, left: int, right: int) -> dict[str, Any]:
        """Query inclusive index range [left, right] in O(log n) time."""
        if self._n == 0:
            raise ValueError("Cannot query an empty segment tree.")
        l_idx = max(0, int(left))
        r_idx = min(self._n - 1, int(right))
        if l_idx > r_idx:
            raise ValueError(f"Invalid range [{left}, {right}] for tree of size {self._n}.")

        # Separate left/right accumulators preserve chronological order for max_drawdown
        res_left: _SegNode | None = None
        res_right: _SegNode | None = None

        l_pos = l_idx + self._n
        r_pos = r_idx + self._n + 1
        while l_pos < r_pos:
            if l_pos & 1:
                node = self._tree[l_pos]
                res_left = node if res_left is None else _merge_nodes(res_left, node)
                l_pos += 1
            if r_pos & 1:
                r_pos -= 1
                node = self._tree[r_pos]
                res_right = node if res_right is None else _merge_nodes(node, res_right)
            l_pos >>= 1
            r_pos >>= 1

        if res_left is None:
            merged = res_right if res_right is not None else self._identity
        elif res_right is None:
            merged = res_left
        else:
            merged = _merge_nodes(res_left, res_right)

        max_high, min_low, _, _, max_dd = merged
        return {
            "left": l_idx,
            "right": r_idx,
            "bars": r_idx - l_idx + 1,
            "range_high": round(float(max_high), 2),
            "range_low": round(float(min_low), 2),
            "max_drawdown": round(float(max_dd), 6),
            "max_drawdown_pct": round(float(max_dd) * 100.0, 2),
        }


def slice_bars_by_date_bisect(
    dates: list[str],
    start_date: str | None = None,
    end_date: str | None = None,
) -> tuple[int, int]:
    """
    Binary-search a sorted list of ISO date strings for half-open slice ``(lo, hi)``.

    Time complexity: O(log n).
    """
    lo = bisect_left(dates, start_date) if start_date else 0
    hi = bisect_right(dates, end_date) if end_date else len(dates)
    return lo, max(lo, hi)


# ---------------------------------------------------------------------------
# 6. Bounded O(1) TTL LRU Cache (OrderedDict)
# ---------------------------------------------------------------------------


class TTLLRUCache:
    """
    O(1) bounded LRU cache with per-entry TTL expiration using ``OrderedDict``.
    """

    def __init__(self, max_size: int = 512, ttl_seconds: float = 60.0) -> None:
        if max_size < 1:
            raise ValueError("max_size must be >= 1")
        if ttl_seconds <= 0:
            raise ValueError("ttl_seconds must be > 0")
        self._max_size = int(max_size)
        self._ttl_seconds = float(ttl_seconds)
        self._store: OrderedDict[Any, tuple[float, Any]] = OrderedDict()
        self._hits = 0
        self._misses = 0
        self._evictions = 0

    def get(self, key: Any) -> Any | None:
        entry = self._store.get(key)
        if entry is None:
            self._misses += 1
            return None
        stored_at, value = entry
        if (time.monotonic() - stored_at) > self._ttl_seconds:
            del self._store[key]
            self._evictions += 1
            self._misses += 1
            return None
        self._store.move_to_end(key)
        self._hits += 1
        return value

    def set(self, key: Any, value: Any) -> None:
        now = time.monotonic()
        if key in self._store:
            self._store.move_to_end(key)
        self._store[key] = (now, value)
        while len(self._store) > self._max_size:
            self._store.popitem(last=False)
            self._evictions += 1

    def invalidate(self, key: Any) -> bool:
        if key in self._store:
            del self._store[key]
            return True
        return False

    def stats(self) -> dict[str, Any]:
        return {
            "hits": self._hits,
            "misses": self._misses,
            "evictions": self._evictions,
            "size": len(self._store),
            "max_size": self._max_size,
            "ttl_seconds": self._ttl_seconds,
        }
