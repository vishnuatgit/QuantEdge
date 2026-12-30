"""Offline-mocked tests for YahooFinanceAdapter (NSE/BSE ~15m DELAYED)."""

from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.market_data.base import DataSourceType, DataUnavailableError
from app.market_data.yahoo_adapter import (
    YahooFinanceAdapter,
    clear_yahoo_cache,
    map_to_yahoo_ticker,
)


def _mock_chart_response(status_code: int = 200, payload: dict | None = None):
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = payload or {}
    return resp


SAMPLE_YAHOO_PAYLOAD = {
    "chart": {
        "result": [
            {
                "meta": {
                    "symbol": "RELIANCE.NS",
                    "currency": "INR",
                    "regularMarketPrice": 1245.5,
                    "previousClose": 1230.0,
                    "regularMarketOpen": 1232.0,
                    "regularMarketDayHigh": 1250.0,
                    "regularMarketDayLow": 1228.5,
                    "regularMarketVolume": 12345678,
                    "regularMarketTime": 1735552800,
                },
                "timestamp": [1735207200, 1735293600, 1735380000, 1735466400],
                "indicators": {
                    "quote": [
                        {
                            "open": [1210.0, 1220.0, None, 1232.0],
                            "high": [1225.0, 1235.0, None, 1250.0],
                            "low": [1205.0, 1218.0, None, 1228.5],
                            "close": [1222.0, 1230.0, None, 1245.5],
                            "volume": [1000000, 1200000, None, 12345678],
                        }
                    ]
                },
            }
        ],
        "error": None,
    }
}


def test_yahoo_ticker_mapping():
    assert map_to_yahoo_ticker("NSE:RELIANCE") == "RELIANCE.NS"
    assert map_to_yahoo_ticker("NSE:NIFTY50") == "^NSEI"
    assert map_to_yahoo_ticker("NSE:NIFTYBANK") == "^NSEBANK"
    assert map_to_yahoo_ticker("NSE:NIFTYIT") == "^CNXIT"
    assert map_to_yahoo_ticker("BSE:SENSEX") == "^BSESN"
    assert map_to_yahoo_ticker("BSE:500325") == "RELIANCE.BO"
    assert map_to_yahoo_ticker("TCS") == "TCS.NS"


def test_yahoo_quote_and_ttl_cache():
    clear_yahoo_cache()
    adapter = YahooFinanceAdapter()

    with patch("app.market_data.yahoo_adapter.httpx.Client") as mock_client_cls:
        client_inst = mock_client_cls.return_value.__enter__.return_value
        client_inst.get.return_value = _mock_chart_response(200, SAMPLE_YAHOO_PAYLOAD)

        quotes_1 = adapter.get_quotes(["NSE:RELIANCE"])
        assert len(quotes_1) == 1
        q = quotes_1[0]
        assert q.instrument_id == "NSE:RELIANCE"
        assert float(q.last_price) == 1245.5
        assert q.data_provider == "yahoo_finance"
        assert q.data_source_type == DataSourceType.DELAYED
        assert q.delay_seconds == 900
        assert client_inst.get.call_count == 1

        # Second call within TTL must hit cache (no extra HTTP call)
        quotes_2 = adapter.get_quotes(["NSE:RELIANCE"])
        assert float(quotes_2[0].last_price) == 1245.5
        assert client_inst.get.call_count == 1


def test_yahoo_historical_filters_null_bars():
    clear_yahoo_cache()
    adapter = YahooFinanceAdapter()

    with patch("app.market_data.yahoo_adapter.httpx.Client") as mock_client_cls:
        client_inst = mock_client_cls.return_value.__enter__.return_value
        client_inst.get.return_value = _mock_chart_response(200, SAMPLE_YAHOO_PAYLOAD)

        bars = adapter.get_historical_ohlcv(
            "NSE:RELIANCE", timeframe="1d", start_date="2024-12-01", end_date="2024-12-30"
        )
        # 4th timestamp had None OHLCV -> filtered out cleanly -> 3 bars
        assert len(bars) == 3
        assert all(b.data_source_type == DataSourceType.DELAYED for b in bars)
        assert all(b.delay_seconds == 900 for b in bars)
        assert float(bars[-1].close) == 1245.5


def test_yahoo_rate_limit_raises_unavailable_no_fake_fallback():
    clear_yahoo_cache()
    adapter = YahooFinanceAdapter()

    with patch("app.market_data.yahoo_adapter.httpx.Client") as mock_client_cls:
        client_inst = mock_client_cls.return_value.__enter__.return_value
        client_inst.get.return_value = _mock_chart_response(429, {})

        with pytest.raises(DataUnavailableError) as exc_info:
            adapter.get_quotes(["NSE:RELIANCE"])
        assert "429" in exc_info.value.reason


def test_providers_endpoint_lists_yahoo_finance():
    with TestClient(create_app()) as client:
        res = client.get("/api/v1/market-data/providers")
        assert res.status_code == 200
        providers = res.json()["providers"]
        yf = next((p for p in providers if p["id"] == "yahoo_finance"), None)
        assert yf is not None
        assert yf["configured"] is True
        assert yf["source_type"] == "DELAYED"
