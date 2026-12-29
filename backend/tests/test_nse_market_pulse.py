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
