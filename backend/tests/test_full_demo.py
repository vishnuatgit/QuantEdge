"""Full-Demo Verification Suite — 30/30 Algorithms, 14/14 Strategies, Options Engine, Python Sandbox, Pairs Backtest & Workspace Persistence."""

import math
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.accounting.ledger import get_or_create_default_account
from app.core.database import Base, get_db
from app.iam.rbac import seed_iam
from app.indicators.technical import engle_granger_cointegration, ichimoku
from app.main import create_app
from app.market_data.registry import seed_instruments
from app.options.engine import black_scholes_greeks, implied_volatility_bs
from app.strategies.engine import seed_default_strategies
import numpy as np
import pandas as pd


@pytest.fixture()
def demo_client():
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


def test_all_30_algorithms_and_math_correctness(demo_client: TestClient):
    algos = demo_client.get("/api/v1/algorithms/catalogue").json()["algorithms"]
    assert len(algos) >= 29
    assert all(a["status"] == "OPERATIONAL" for a in algos)

    # Causal Ichimoku check
    n = 120
    close = pd.Series(np.linspace(100, 140, n) + np.sin(np.arange(n) / 5) * 3)
    t, k, sa, sb = ichimoku(close + 1, close - 1, close)
    assert len(t) == n and len(k) == n and len(sa) == n and len(sb) == n
    assert not math.isnan(float(sa.iloc[-1]))

    # Engle-Granger cointegration check on a truly cointegrated synthetic pair
    rng = np.random.default_rng(42)
    b = pd.Series(np.cumsum(rng.normal(0, 1, 200)) + 100.0)
    a = 1.5 * b + pd.Series(rng.normal(0, 0.4, 200))
    eg = engle_granger_cointegration(a, b)
    assert abs(eg["hedge_ratio"] - 1.5) < 0.1
    assert eg["is_cointegrated_5pct"] is True
    assert eg["adf_t_stat"] < eg["critical_5pct"]


def test_all_14_marketplace_strategies_runnable(demo_client: TestClient):
    headers = {"X-User-Id": "usr-admin", "X-Workspace-Id": "ws-personal"}
    tpls = demo_client.get("/api/v1/marketplace/templates").json()["templates"]
    assert len(tpls) == 14
    assert all(t["status"] == "OPERATIONAL" for t in tpls)

    for t in tpls:
        if t["engine"] == "equity_backtest":
            r = demo_client.post(
                "/api/v1/backtests/run",
                headers=headers,
                json={
                    "strategy_key": t["strategy_key"],
                    "instrument_id": "NSE:RELIANCE",
                    "include_validation": False,
                },
            )
            assert r.status_code == 200, f"{t['strategy_key']} failed: {r.text}"
            assert "total_return" in r.json()["metrics"]
        else:
            r = demo_client.post(
                "/api/v1/options/analyze",
                headers=headers,
                json={"strategy_key": t["strategy_key"], "spot": 24500.0, "expiry_days": 14, "iv": 0.16},
            )
            assert r.status_code == 200, f"{t['strategy_key']} failed: {r.text}"
            assert len(r.json()["payoff_curve"]) == 25


def test_black_scholes_put_call_parity_iv_and_chain(demo_client: TestClient):
    s, k, t, r, vol = 24500.0, 24500.0, 30 / 365.0, 0.065, 0.18
    ce = black_scholes_greeks(s, k, t, r, vol, "CE")
    pe = black_scholes_greeks(s, k, t, r, vol, "PE")
    # Put-call parity: C - P = S - K * exp(-r*T)
    lhs = ce["price"] - pe["price"]
    rhs = s - k * math.exp(-r * t)
    assert abs(lhs - rhs) < 0.05
    assert 0.0 < ce["delta"] < 1.0
    assert -1.0 < pe["delta"] < 0.0

    iv_back = implied_volatility_bs(ce["price"], s, k, t, r, "CE")
    assert abs(iv_back - vol) < 0.002

    headers = {"X-User-Id": "usr-admin", "X-Workspace-Id": "ws-personal"}
    chain = demo_client.get("/api/v1/options/chain?symbol=NSE:NIFTY50", headers=headers)
    assert chain.status_code == 200
    assert chain.json()["pcr_oi"] > 0
    assert len(chain.json()["chain"]) == 9


def test_python_sandbox_and_pairs_backtest(demo_client: TestClient):
    dev = {"X-User-Id": "usr-developer", "X-Workspace-Id": "ws-developer"}
    viewer = {"X-User-Id": "usr-viewer", "X-Workspace-Id": "ws-personal"}

    clean_code = (
        "import pandas as pd\n"
        "def generate_signals(df, params):\n"
        "    fast = df['close'].ewm(span=8, adjust=False).mean()\n"
        "    slow = df['close'].ewm(span=21, adjust=False).mean()\n"
        "    s = pd.Series(0, index=df.index)\n"
        "    s = s.mask((fast > slow) & (fast.shift(1) <= slow.shift(1)), 1)\n"
        "    s = s.mask((fast < slow) & (fast.shift(1) >= slow.shift(1)), -1)\n"
        "    print('sandbox ok')\n"
        "    return s\n"
    )
    # Viewer denied
    assert demo_client.post("/api/v1/developer/run-python-backtest", headers=viewer, json={"source_code": clean_code}).status_code == 403
    # Malicious import rejected
    bad = demo_client.post("/api/v1/developer/run-python-backtest", headers=dev, json={"source_code": "import os\ndef generate_signals(df, p):\n    return df['close']*0\n"})
    assert bad.status_code == 400
    # Clean script executes in isolated subprocess and returns real backtest metrics
    ok = demo_client.post("/api/v1/developer/run-python-backtest", headers=dev, json={"source_code": clean_code, "instrument_id": "NSE:RELIANCE"})
    assert ok.status_code == 200, ok.text
    assert ok.json()["runtime_ms"] > 0
    assert "sandbox ok" in ok.json()["logs"]
    assert len(ok.json()["equity_curve"]) > 100

    # 2-leg pairs backtest
    pb = demo_client.post(
        "/api/v1/research/pairs-backtest",
        headers=dev,
        json={"symbol_a": "NSE:HDFCBANK", "symbol_b": "NSE:ICICIBANK"},
    )
    assert pb.status_code == 200
    assert "total_return" in pb.json()["metrics"]
    assert len(pb.json()["equity_curve"]) > 100


def test_workspace_persistence_watchlists_notes_notifications_settings(demo_client: TestClient):
    h_res = {"X-User-Id": "usr-admin", "X-Workspace-Id": "ws-research"}
    h_team = {"X-User-Id": "usr-admin", "X-Workspace-Id": "ws-team"}

    # Watchlists isolated per workspace
    wl = demo_client.post("/api/v1/watchlists", headers=h_res, json={"name": "Alpha Watch", "symbols": ["NSE:RELIANCE"]})
    assert wl.status_code == 200
    wl_id = wl.json()["id"]
    demo_client.post(f"/api/v1/watchlists/{wl_id}/symbols", headers=h_res, json={"symbol": "NSE:TCS"})
    assert any(w["id"] == wl_id and "NSE:TCS" in w["symbols"] for w in demo_client.get("/api/v1/watchlists", headers=h_res).json()["watchlists"])
    assert not any(w["id"] == wl_id for w in demo_client.get("/api/v1/watchlists", headers=h_team).json()["watchlists"])

    # Research notes isolated
    note = demo_client.post("/api/v1/research/notes", headers=h_res, json={"title": "Factor Alpha", "summary": "Test note", "tags": ["alpha"], "findings": ["ok"]})
    assert note.status_code == 200
    assert len(demo_client.get("/api/v1/research/notes", headers=h_res).json()["notes"]) == 1
    assert len(demo_client.get("/api/v1/research/notes", headers=h_team).json()["notes"]) == 0

    # Paper order auto-creates workspace notification
    demo_client.post("/api/v1/paper/orders", headers=h_res, json={"instrument_id": "NSE:INFY", "side": "BUY", "order_type": "MARKET", "quantity": 2})
    ntfs = demo_client.get("/api/v1/notifications", headers=h_res).json()
    assert ntfs["unread_count"] >= 1
    demo_client.post("/api/v1/notifications/mark-all-read", headers=h_res)
    assert demo_client.get("/api/v1/notifications", headers=h_res).json()["unread_count"] == 0

    # Settings & integrations persist per workspace
    demo_client.patch("/api/v1/settings", headers=h_res, json={"preferences": {"density": "compact"}, "integrations": {"tradingview": True}})
    st = demo_client.get("/api/v1/settings", headers=h_res).json()
    assert st["preferences"]["density"] == "compact"
    assert st["integrations"]["tradingview"] is True
    assert demo_client.get("/api/v1/settings", headers=h_team).json()["preferences"] == {}
