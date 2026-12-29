"""EOD Bhavcopy & Calendar Verification Suite: Asia/Kolkata NSE/BSE exchange calendar & session gate,
reusable split/bonus corporate-action adjuster, official NSE/BSE EOD Bhavcopy CSV importer,
and new API endpoints."""

from datetime import date, datetime
from decimal import Decimal
import io
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.accounting.ledger import get_or_create_default_account
from app.core.database import Base, get_db
from app.core.security import reset_rate_limiter
from app.execution.paper_engine import place_paper_order
from app.iam.rbac import seed_iam
from app.main import create_app
from app.market_data.bhavcopy_importer import import_bhavcopy_csv
from app.market_data.corporate_actions import (
    CorporateAction,
    adjust_ohlcv_bar,
    cumulative_adjustment_factor,
)
from app.market_data.exchange_calendar import (
    IST,
    assert_session_open,
    get_indian_market_session,
    is_trading_day,
    list_holidays,
    next_trading_day,
)
from app.market_data.registry import fetch_historical_bars, seed_instruments
from app.strategies.engine import seed_default_strategies


@pytest.fixture()
def eod_db_and_client():
    reset_rate_limiter()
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
        yield TestingSession, client
    reset_rate_limiter()


def test_indian_exchange_calendar_holidays_weekends_and_session_gate():
    # Saturday
    sat = datetime(2026, 12, 26, 11, 0, tzinfo=IST)
    sat_s = get_indian_market_session(sat)
    assert sat_s["nse_equity"] == "CLOSED_WEEKEND"
    assert sat_s["is_trading_day"] is False
    assert sat_s["is_session_open"] is False

    # Republic Day 2026 (Monday holiday)
    rep_day = datetime(2026, 1, 26, 10, 30, tzinfo=IST)
    rep_s = get_indian_market_session(rep_day)
    assert rep_s["nse_equity"] == "CLOSED_HOLIDAY"
    assert rep_s["holiday_name"] == "Republic Day"
    assert rep_s["is_session_open"] is False
    assert rep_s["next_trading_day"] == "2026-01-27"

    # Christmas 2026 (Friday holiday) skips Sat/Sun to Monday 2026-12-28
    assert is_trading_day(date(2026, 12, 25)) is False
    assert next_trading_day(date(2026, 12, 25)) == date(2026, 12, 28)

    # Regular Tuesday windows
    pre = get_indian_market_session(datetime(2026, 12, 29, 9, 5, tzinfo=IST))
    open_ = get_indian_market_session(datetime(2026, 12, 29, 10, 30, tzinfo=IST))
    post = get_indian_market_session(datetime(2026, 12, 29, 15, 45, tzinfo=IST))
    closed = get_indian_market_session(datetime(2026, 12, 29, 17, 0, tzinfo=IST))

    assert pre["nse_equity"] == "PRE_OPEN"
    assert open_["nse_equity"] == "OPEN" and open_["is_session_open"] is True
    assert post["nse_equity"] == "POST_CLOSE"
    assert closed["nse_equity"] == "CLOSED"

    assert_session_open(datetime(2026, 12, 29, 10, 30, tzinfo=IST))
    with pytest.raises(ValueError, match="CLOSED"):
        assert_session_open(datetime(2026, 12, 29, 17, 0, tzinfo=IST))
    with pytest.raises(ValueError, match="Republic Day"):
        assert_session_open(rep_day)

    holidays_2026 = list_holidays(2026)
    assert any(h["date"] == "2026-01-26" and h["name"] == "Republic Day" for h in holidays_2026)


def test_corporate_action_backward_adjustment_math():
    # Use explicit action list to verify deterministic split/bonus math
    rel_actions = [CorporateAction("RELIANCE", "2017-09-07", 2.0, "BONUS", "1:1 bonus")]
    assert cumulative_adjustment_factor("RELIANCE", "2017-09-01", actions=rel_actions) == 2.0
    assert cumulative_adjustment_factor("RELIANCE", "2017-09-07", actions=rel_actions) == 1.0

    o, h, l, c, v, factor = adjust_ohlcv_bar(
        symbol="RELIANCE",
        bar_date="2017-09-01",
        open_=Decimal("1600.00"),
        high=Decimal("1620.00"),
        low=Decimal("1590.00"),
        close=Decimal("1610.00"),
        volume=1_000_000,
        actions=rel_actions,
    )
    assert factor == 2.0
    assert (o, h, l, c) == (
        Decimal("800.00"),
        Decimal("810.00"),
        Decimal("795.00"),
        Decimal("805.00"),
    )
    assert v == 2_000_000
    assert h >= max(o, c) and l <= min(o, c)

    # Multi-action cumulative factor on WIPRO: 2.0 * (4/3) = 2.6666...
    wipro_factor = cumulative_adjustment_factor("WIPRO", "2017-01-01")
    assert wipro_factor == pytest.approx(2.0 * (4.0 / 3.0), rel=1e-6)
    assert cumulative_adjustment_factor("WIPRO", "2018-01-01") == pytest.approx(4.0 / 3.0, rel=1e-6)
    assert cumulative_adjustment_factor("WIPRO", "2019-03-06") == 1.0


def test_bhavcopy_importer_nse_udiff_nse_legacy_bse_legacy_and_dedup(eod_db_and_client):
    TestingSession, _client = eod_db_and_client
    with TestingSession() as db:
        # 1. NSE UDiFF format (includes SM series to skip + unmatched ticker)
        udiff_csv = "\n".join(
            [
                "TradDt,Src,FinInstrmId,TckrSymb,SctySrs,OpnPric,HghPric,LwPric,ClsPric,TtlTradgVol",
                "2026-12-28,NSE,2885,RELIANCE,EQ,1290.00,1315.50,1285.00,1308.40,12500000",
                "2026-12-28,NSE,11536,TCS,EQ,4110.00,4150.00,4095.00,4142.25,2100000",
                "2026-12-28,NSE,99999,SMESTOCK,SM,100.00,105.00,98.00,102.00,50000",
                "2026-12-28,NSE,88888,UNKNOWNCO,EQ,500.00,510.00,495.00,505.00,10000",
            ]
        )
        res1 = import_bhavcopy_csv(db, udiff_csv)
        assert res1["detected_format"] == "nse_udiff"
        assert res1["exchange"] == "NSE"
        assert res1["data_provider"] == "nse_eod_bhavcopy"
        assert res1["data_source_type"] == "END_OF_DAY"
        assert res1["inserted_rows"] == 2
        assert res1["unmatched_instruments"] == ["UNKNOWNCO"]

        # Re-upload deduplicates cleanly
        res1_dup = import_bhavcopy_csv(db, udiff_csv)
        assert res1_dup["inserted_rows"] == 0
        assert res1_dup["skipped_duplicates"] == 2

        bars = fetch_historical_bars(db, "eod_bhavcopy", "NSE:RELIANCE", timeframe="1d")
        assert len(bars) == 1
        assert bars[0].close == Decimal("1308.40")
        assert bars[0].data_source_type.value == "END_OF_DAY"

        # 2. NSE Legacy CM Bhavcopy with DD-MMM-YYYY date (pre-2017 & pre-2024 bonuses => factor 4.0)
        legacy_nse_csv = "\n".join(
            [
                "SYMBOL,SERIES,OPEN,HIGH,LOW,CLOSE,TOTTRDQTY,TIMESTAMP",
                "RELIANCE,EQ,1600.00,1620.00,1590.00,1610.00,1000000,01-SEP-2017",
            ]
        )
        res2 = import_bhavcopy_csv(db, legacy_nse_csv, apply_corporate_actions=True)
        assert res2["detected_format"] == "nse_legacy"
        assert res2["inserted_rows"] == 1
        bars_rel = fetch_historical_bars(db, "eod_bhavcopy", "NSE:RELIANCE", timeframe="1d")
        old_bar = bars_rel[0]
        assert old_bar.timestamp.date().isoformat() == "2017-09-01"
        assert old_bar.close == Decimal("402.50")  # 1610 / (2.0 * 2.0)
        assert old_bar.volume == 4_000_000

        # 3. BSE Legacy Equity Bhavcopy (strictly maps SC_CODE=500325 -> BSE:500325)
        legacy_bse_csv = "\n".join(
            [
                "SC_CODE,SC_NAME,OPEN,HIGH,LOW,CLOSE,NO_OF_SHRS",
                "500325,RELIANCE,1291.00,1316.00,1286.00,1309.00,900000",
            ]
        )
        res3 = import_bhavcopy_csv(db, legacy_bse_csv, trade_date="2026-12-28")
        assert res3["detected_format"] == "bse_legacy"
        assert res3["exchange"] == "BSE"
        assert res3["data_provider"] == "bse_eod_bhavcopy"
        assert res3["inserted_rows"] == 1
        bse_bars = fetch_historical_bars(db, "eod_bhavcopy", "BSE:500325", timeframe="1d")
        assert len(bse_bars) == 1
        assert bse_bars[0].exchange == "BSE"
        assert bse_bars[0].close == Decimal("1309.00")


def test_api_endpoints_calendar_corporate_actions_and_bhavcopy_upload(eod_db_and_client, monkeypatch):
    TestingSession, client = eod_db_and_client

    # Calendar endpoint
    cal = client.get("/api/v1/market-data/calendar?year=2026")
    assert cal.status_code == 200
    cal_body = cal.json()
    assert cal_body["year"] == 2026
    assert cal_body["session"]["timezone"] == "Asia/Kolkata"
    assert any(h["date"] == "2026-01-26" for h in cal_body["holidays"])

    # Corporate actions endpoint
    ca = client.get("/api/v1/market-data/corporate-actions?symbol=RELIANCE")
    assert ca.status_code == 200
    ca_body = ca.json()
    assert ca_body["count"] >= 1
    assert any(a["ex_date"] == "2017-09-07" for a in ca_body["corporate_actions"])

    # Bhavcopy upload endpoint
    udiff_bytes = (
        "TradDt,Src,FinInstrmId,TckrSymb,SctySrs,OpnPric,HghPric,LwPric,ClsPric,TtlTradgVol\n"
        "2026-12-28,NSE,2885,RELIANCE,EQ,1290.00,1315.50,1285.00,1308.40,12500000\n"
    ).encode("utf-8")
    up = client.post(
        "/api/v1/market-data/import-bhavcopy",
        files={"file": ("BhavCopy_NSE_CM_20261228.csv", io.BytesIO(udiff_bytes), "text/csv")},
        data={"apply_corporate_actions": "true"},
    )
    assert up.status_code == 200, up.text
    assert up.json()["inserted_rows"] == 1
    assert up.json()["data_source_type"] == "END_OF_DAY"

    hist = client.get(
        "/api/v1/market-data/historical?provider_id=eod_bhavcopy&instrument_id=NSE:RELIANCE&timeframe=1d"
    )
    assert hist.status_code == 200
    assert hist.json()["count"] == 1

    # Market-hours session gate cleanly rejects paper orders when session is closed
    def _closed_gate(_at=None):
        raise ValueError("NSE/BSE cash-equity market session is CLOSED_HOLIDAY (Republic Day)")

    monkeypatch.setattr("app.execution.paper_engine.assert_session_open", _closed_gate)
    with TestingSession() as db:
        order = place_paper_order(
            db=db,
            instrument_id="NSE:RELIANCE",
            side="BUY",
            order_type="MARKET",
            quantity=1,
            enforce_market_hours=True,
        )
        assert order.status == "REJECTED"
        assert "CLOSED_HOLIDAY" in (order.rejection_reason or "")
