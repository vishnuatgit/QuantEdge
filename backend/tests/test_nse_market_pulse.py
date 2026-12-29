"""Tests for official NSE Market Pulse CSV parser, breadth summary, and API routes."""

from fastapi.testclient import TestClient

from app.main import app
from app.market_data.nse_pulse import load_nse_market_pulse, parse_52w_csv, parse_movers_csv


def test_nse_market_pulse_loads_all_four_csv_snapshots():
    pulse = load_nse_market_pulse()
    assert pulse["exchange"] == "NSE"
    assert pulse["data_classification"] == "CSV_IMPORTED"
    assert pulse["as_of"] == "2026-12-29"

    assert len(pulse["week52_highs"]) == 54
    assert len(pulse["week52_lows"]) >= 200
    assert len(pulse["top_gainers"]) == 20
    assert len(pulse["top_losers"]) == 20

    summary = pulse["summary"]
    assert summary["high_52w_count"] == 54
    assert summary["low_52w_count"] == len(pulse["week52_lows"])
    assert 0.0 < summary["high_share_pct"] < 100.0
    assert summary["top_gainer"]["symbol"] == "CAMLIN-RE1"
    assert summary["top_loser"]["symbol"] == "GCSL"
    assert summary["gainers_turnover_cr"] > 0
    assert summary["losers_turnover_cr"] > 0

    high_syms = {r["symbol"] for r in pulse["week52_highs"]}
    low_syms = {r["symbol"] for r in pulse["week52_lows"]}
    gainer_syms = {r["symbol"] for r in pulse["top_gainers"]}
    loser_syms = {r["symbol"] for r in pulse["top_losers"]}
    assert "DIVISLAB" in high_syms
    assert "COALINDIA" in low_syms
    assert "SYNCOMF" in gainer_syms
    assert "INOXWIND" in loser_syms


def test_nse_market_pulse_api_and_invalid_upload_validation():
    with TestClient(app) as client:
        res = client.get("/api/v1/market-data/nse-pulse")
        assert res.status_code == 200, res.text
        body = res.json()
        assert body["data_classification"] == "CSV_IMPORTED"
        assert body["summary"]["high_52w_count"] == 54
        assert len(body["top_gainers"]) == 20

        bad = client.post(
            "/api/v1/market-data/nse-pulse/upload",
            json={"feed_type": "gainers", "csv_content": "FOO,BAR\n1,2\n"},
        )
        assert bad.status_code == 400


def test_parsers_handle_bom_and_whitespace_headers():
    highs = parse_52w_csv(
        "\ufeffSYMBOL ,SERIES ,LTP ,%CHANGE ,NEW 52W/H PRICE ,PREV. HIGH ,PREV. HIGH DATE \n"
        "DIVISLAB,EQ,13253,2.31,13280,13040,23-Dec-2026\n",
        "high",
    )
    assert highs[0]["symbol"] == "DIVISLAB"
    assert highs[0]["new_52w_price"] == 13280.0

    movers = parse_movers_csv(
        '\ufeff"SYMBOL","OPEN","HIGH","LOW","PREV. CLOSE","LTP","%CHANGE","VOLUME","VALUE","CA "\n'
        '"SYNCOMF",28.62,32.6,28.59,28.62,32.21,12.54,216733670,6883461359.2,"23-Sep-2026"\n'
    )
    assert movers[0]["symbol"] == "SYNCOMF"
    assert movers[0]["value_cr"] == 688.35


def test_nifty50_market_watch_and_preopen_loaded_and_parsed():
    pulse = load_nse_market_pulse()
    idx = pulse["nifty50_index"]
    assert idx is not None
    assert idx["symbol"] == "NIFTY 50"
    assert idx["ltp"] == 25274.85
    assert idx["change_pct"] == -0.46
    assert idx["indicative_vwap"] == 25177.65

    constituents = pulse["nifty50_constituents"]
    assert len(constituents) == 50
    by_sym = {r["symbol"]: r for r in constituents}
    assert by_sym["RELIANCE"]["ltp"] == 1221.0
    assert by_sym["HDFCBANK"]["ltp"] == 850.75
    assert by_sym["TRENT"]["ltp"] == 3264.0

    summary = pulse["summary"]
    assert summary["nifty50_count"] == 50
    assert summary["nifty50_advances"] + summary["nifty50_declines"] + summary["nifty50_unchanged"] == 50
    assert summary["nifty50_advances"] > 0 and summary["nifty50_declines"] > 0

    preopen = pulse["preopen_market"]
    assert len(preopen) == 50
    po_sym = {r["symbol"]: r for r in preopen}
    assert po_sym["ICICIBANK"]["final_price"] == 1650.0
    assert po_sym["ICICIBANK"]["ffm_cap_cr"] > 1_000_000
    assert po_sym["HINDALCO"]["imbalance_qty"] == 787


def test_nse_market_watch_adapter_quotes_orders_and_validation():
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import StaticPool

    from app.accounting.ledger import get_or_create_default_account
    from app.core.database import Base, get_db
    from app.iam.rbac import seed_iam
    from app.main import create_app
    from app.market_data.registry import seed_instruments
    from app.strategies.engine import seed_default_strategies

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

    isolated_app = create_app()

    def _override():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    isolated_app.dependency_overrides[get_db] = _override
    with TestClient(isolated_app) as client:
        q_res = client.get(
            "/api/v1/market-data/quotes?provider_id=nse_market_watch"
            "&instrument_ids=NSE:NIFTY50,NSE:RELIANCE,NSE:HDFCBANK"
        )
        assert q_res.status_code == 200, q_res.text
        quotes = {q["instrument_id"]: q for q in q_res.json()["quotes"]}
        assert quotes["NSE:NIFTY50"]["last_price"] == 25274.85
        assert quotes["NSE:NIFTY50"]["change_pct"] == -0.0046
        assert quotes["NSE:NIFTY50"]["data_source_type"] == "IMPORTED"
        assert quotes["NSE:RELIANCE"]["last_price"] == 1221.0
        assert quotes["NSE:RELIANCE"]["change_pct"] == -0.0076
        assert quotes["NSE:HDFCBANK"]["last_price"] == 850.75
        assert quotes["NSE:HDFCBANK"]["change_pct"] == -0.0079

        prev = client.post(
            "/api/v1/paper/orders/preview",
            json={
                "instrument_id": "NSE:RELIANCE",
                "side": "BUY",
                "order_type": "MARKET",
                "quantity": 10,
                "provider_id": "nse_market_watch",
            },
        )
        assert prev.status_code == 200, prev.text
        assert prev.json()["reference_price"] == 1221.0

        ord_res = client.post(
            "/api/v1/paper/orders",
            json={
                "instrument_id": "NSE:RELIANCE",
                "side": "BUY",
                "order_type": "MARKET",
                "quantity": 2,
                "provider_id": "nse_market_watch",
            },
        )
        assert ord_res.status_code == 200, ord_res.text
        assert ord_res.json()["data_source_type"] == "IMPORTED"

        # Invalid CSV uploads for nifty50 and preopen return 400
        bad_n50 = client.post(
            "/api/v1/market-data/nse-pulse/upload",
            json={"feed_type": "nifty50", "csv_content": "FOO,BAR\n1,2\n"},
        )
        assert bad_n50.status_code == 400
        bad_po = client.post(
            "/api/v1/market-data/nse-pulse/upload",
            json={"feed_type": "preopen", "csv_content": "FOO,BAR\n1,2\n"},
        )
        assert bad_po.status_code == 400
