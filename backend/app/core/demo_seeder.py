"""Idempotent Full-Workspace Demo Suite Seeder (INR, NSE).

Populates realistic Indian-market data across every QuantEdge screen on clean
deployments or when a user clicks 'Load Full Demo Suite':
  - 5 paper orders creating 4 diversified NSE blue-chip holdings + realized P&L
  - 4 Trading Journal review entries with setups, ratings & lessons
  - 3 persisted Backtest Experiments (computed live with full Indian statutory costs)
  - 2 Watchlists, 3 Research Notes & 3 Notifications (if workspace lacks them)
"""

from __future__ import annotations

from decimal import Decimal
import logging
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.accounting.ledger import compute_account_snapshot, get_workspace_account
from app.backtesting.engine import BacktestParameters, run_backtest
from app.execution.paper_engine import place_paper_order
from app.market_data.registry import fetch_historical_bars
from app.models.entities import (
    BacktestRunModel,
    JournalEntryModel,
    NotificationModel,
    PaperOrderModel,
    PaperPositionModel,
    ResearchNoteModel,
    WatchlistModel,
)

logger = logging.getLogger(__name__)


def _place_demo_order(
    db: Session,
    account_id: str,
    symbol: str,
    side: str,
    qty: int,
    strategy_id: str,
    idempotency_key: str,
) -> PaperOrderModel | None:
    try:
        order = place_paper_order(
            db,
            symbol,
            side,
            "MARKET",
            qty,
            strategy_id=strategy_id,
            idempotency_key=idempotency_key,
            provider_id="nse_market_watch",
            account_id=account_id,
        )
        if order.status != "REJECTED":
            return order
    except Exception:
        logger.debug("Falling back to quantedge_sample for demo order %s %s", side, symbol)
    try:
        order = place_paper_order(
            db,
            symbol,
            side,
            "MARKET",
            qty,
            strategy_id=strategy_id,
            idempotency_key=f"{idempotency_key}-fb",
            provider_id="quantedge_sample",
            account_id=account_id,
        )
        return order if order.status != "REJECTED" else None
    except Exception:
        return None


def seed_full_demo_suite(
    db: Session,
    workspace_id: str,
    actor_user_id: str = "usr-admin",
    actor_role: str = "workspace_owner",
    force_trades: bool = False,
) -> dict:
    """Idempotently seed paper trades, journal reviews, backtest experiments & workspace starter data."""
    account = get_workspace_account(db, workspace_id)
    orders_seeded = 0
    journal_seeded = 0
    backtests_seeded = 0

    # 1. Paper Portfolio — seed 4 diversified NSE leaders + 1 partial profit-take if empty
    open_positions_count = int(
        db.scalar(
            select(func.count(PaperPositionModel.id)).where(
                PaperPositionModel.account_id == account.id,
                PaperPositionModel.quantity > 0,
            )
        )
        or 0
    )
    if (open_positions_count == 0 or force_trades) and not account.kill_switch_active:
        tag = f"suite-{account.id}-{uuid.uuid4().hex[:6]}" if force_trades else f"suite-{account.id}"
        specs = [
            ("NSE:RELIANCE", "BUY", 35, "stg-macd-momentum", f"{tag}-rel-buy"),
            ("NSE:HDFCBANK", "BUY", 55, "stg-rsi-mean-reversion", f"{tag}-hdfc-buy"),
            ("NSE:ICICIBANK", "BUY", 40, "stg-ema-crossover", f"{tag}-icici-buy"),
            ("NSE:INFY", "BUY", 25, "stg-donchian-breakout", f"{tag}-infy-buy"),
            ("NSE:RELIANCE", "SELL", 10, "stg-macd-momentum", f"{tag}-rel-sell"),
        ]
        for sym, side, qty, stg_id, idem in specs:
            existing_idem = db.scalar(
                select(PaperOrderModel.id).where(PaperOrderModel.idempotency_key == idem)
            )
            if existing_idem is not None:
                continue
            res = _place_demo_order(db, account.id, sym, side, qty, stg_id, idem)
            if res is not None:
                orders_seeded += 1

    # 2. Trading Journal — 4 realistic NSE trade reviews
    existing_journal_count = int(
        db.scalar(
            select(func.count(JournalEntryModel.id)).where(
                JournalEntryModel.workspace_id == workspace_id
            )
        )
        or 0
    )
    if existing_journal_count < 3:
        journal_templates = [
            {
                "suffix": "rel-macd",
                "title": "RELIANCE Momentum Breakout Trim",
                "symbol": "NSE:RELIANCE",
                "strategy_id": "stg-macd-momentum",
                "side": "BUY",
                "entry_date": "2026-12-18",
                "exit_date": "2026-12-26",
                "entry_price": Decimal("1208.5000"),
                "exit_price": Decimal("1221.0000"),
                "quantity": 10,
                "outcome": "win",
                "pnl": Decimal("125.00"),
                "tags": ["momentum", "breakout", "nse", "trimmed"],
                "notes": "MACD histogram crossed above signal with volume 1.3x 20-day average; trimmed 10 shares to lock partial profit.",
                "lessons": "Scaling out 25-30% into strength keeps core trend exposure intact without emotional stops.",
                "rating": 5,
            },
            {
                "suffix": "hdfc-rsi",
                "title": "HDFCBANK Mean-Reversion Accumulation",
                "symbol": "NSE:HDFCBANK",
                "strategy_id": "stg-rsi-mean-reversion",
                "side": "BUY",
                "entry_date": "2026-12-22",
                "exit_date": None,
                "entry_price": Decimal("850.7500"),
                "exit_price": None,
                "quantity": 55,
                "outcome": "open",
                "pnl": None,
                "tags": ["mean-reversion", "banking", "rsi14"],
                "notes": "RSI(14) recovered from 31 near prior support band. Keeping position size capped under 8% of ₹10L equity.",
                "lessons": "Avoid averaging down below hard stop-loss; rely on closing confirmation above RSI 35.",
                "rating": 4,
            },
            {
                "suffix": "icici-ema",
                "title": "ICICIBANK EMA 12/26 Trend Entry",
                "symbol": "NSE:ICICIBANK",
                "strategy_id": "stg-ema-crossover",
                "side": "BUY",
                "entry_date": "2026-12-24",
                "exit_date": None,
                "entry_price": Decimal("1295.2000"),
                "exit_price": None,
                "quantity": 40,
                "outcome": "open",
                "pnl": None,
                "tags": ["trend", "ema-crossover", "banking"],
                "notes": "Clean golden crossover on daily bars aligned with firm NIFTY Bank breadth. Trailing stop placed at 2× ATR.",
                "lessons": "Pair banking exposure monitoring with portfolio stress test before adding SBIN or KOTAKBANK.",
                "rating": 4,
            },
            {
                "suffix": "infy-donchian",
                "title": "INFY Donchian 20-Day Channel Probe",
                "symbol": "NSE:INFY",
                "strategy_id": "stg-donchian-breakout",
                "side": "BUY",
                "entry_date": "2026-12-27",
                "exit_date": None,
                "entry_price": Decimal("1890.0000"),
                "exit_price": None,
                "quantity": 25,
                "outcome": "open",
                "pnl": None,
                "tags": ["donchian", "it-sector", "diversification"],
                "notes": "Added IT large-cap exposure to offset private banking beta and stabilize overall portfolio correlation.",
                "lessons": "Sector diversification reduced simulated -8% banking shock impact noticeably.",
                "rating": 5,
            },
        ]
        for tpl in journal_templates:
            entry_id = f"jrn-{workspace_id}-{tpl['suffix']}"
            if db.get(JournalEntryModel, entry_id) is None:
                db.add(
                    JournalEntryModel(
                        id=entry_id,
                        workspace_id=workspace_id,
                        **{k: v for k, v in tpl.items() if k != "suffix"},
                    )
                )
                journal_seeded += 1

    # 3. Persisted Backtest Experiments — 3 real computed runs
    existing_bt_count = int(
        db.scalar(
            select(func.count(BacktestRunModel.id)).where(
                BacktestRunModel.workspace_id == workspace_id
            )
        )
        or 0
    )
    if existing_bt_count < 3:
        bt_specs = [
            ("ema", "stg-ema-crossover", "ema_crossover", "EMA Crossover (12/26)", "NSE:RELIANCE"),
            ("rsi", "stg-rsi-mean-reversion", "rsi_mean_reversion", "RSI Mean Reversion (14)", "NSE:HDFCBANK"),
            ("macd", "stg-macd-momentum", "macd_momentum", "MACD Momentum (12/26/9)", "NSE:INFY"),
        ]
        for suffix, stg_id, stg_key, stg_name, iid in bt_specs:
            run_id = f"BTR-SEED-{workspace_id[:12].upper()}-{suffix.upper()}"
            if db.get(BacktestRunModel, run_id) is not None:
                continue
            try:
                bars = fetch_historical_bars(
                    db,
                    provider_id="quantedge_sample",
                    instrument_id=iid,
                    timeframe="1d",
                    start_date="2024-06-01",
                    end_date="2026-12-28",
                )
                cfg = BacktestParameters(
                    strategy_key=stg_key,
                    params={},
                    initial_capital=1_000_000.0,
                    slippage_bps=5.0,
                    exchange="NSE",
                    include_validation=True,
                )
                result = run_backtest(bars, cfg)
                db.add(
                    BacktestRunModel(
                        id=run_id,
                        workspace_id=workspace_id,
                        strategy_id=stg_id,
                        strategy_name=stg_name,
                        instrument_id=iid,
                        symbol=bars[0].symbol if bars else iid,
                        timeframe="1d",
                        data_provider="quantedge_sample",
                        data_source_type=bars[0].data_source_type.value if bars else "SIMULATED",
                        start_date=bars[0].timestamp.date().isoformat() if bars else "2024-06-01",
                        end_date=bars[-1].timestamp.date().isoformat() if bars else "2026-12-28",
                        initial_capital=Decimal("1000000.00"),
                        config={
                            "strategy_id": stg_id,
                            "strategy_key": stg_key,
                            "instrument_id": iid,
                            "provider_id": "quantedge_sample",
                        },
                        metrics=result["metrics"],
                        validation=result["validation"],
                        warnings=result["warnings"],
                        trades_count=result["metrics"].get("total_trades", 0),
                    )
                )
                backtests_seeded += 1
            except Exception:
                logger.debug("Skipped seeded backtest %s on %s", stg_key, iid)

    # 4. Ensure Watchlists, Research Notes & Notifications exist for this workspace
    if db.scalar(select(WatchlistModel.id).where(WatchlistModel.workspace_id == workspace_id)) is None:
        db.add_all(
            [
                WatchlistModel(
                    id=f"wl-{workspace_id}-nifty",
                    workspace_id=workspace_id,
                    name="NIFTY Core Focus",
                    description="Liquid NSE large-caps for systematic backtesting & paper execution",
                    symbols=["NSE:RELIANCE", "NSE:HDFCBANK", "NSE:ICICIBANK", "NSE:INFY", "NSE:TCS"],
                ),
                WatchlistModel(
                    id=f"wl-{workspace_id}-bse",
                    workspace_id=workspace_id,
                    name="Momentum & Indices",
                    description="High-beta leaders & Indian benchmark indices",
                    symbols=["NSE:BHARTIARTL", "NSE:LT", "NSE:BAJFINANCE", "NSE:NIFTY50", "BSE:SENSEX"],
                ),
            ]
        )

    if db.scalar(select(ResearchNoteModel.id).where(ResearchNoteModel.workspace_id == workspace_id)) is None:
        db.add_all(
            [
                ResearchNoteModel(
                    id=f"nb-{workspace_id}-pairs",
                    workspace_id=workspace_id,
                    title="HDFCBANK vs ICICIBANK Cointegration Study",
                    summary="Two-step Engle-Granger stationarity check and rolling OLS hedge ratio across NSE banking leaders.",
                    author="Ananya Rao",
                    status="published",
                    tags=["pairs", "cointegration", "banking"],
                    findings=[
                        "Split-adjusted 2016–2021 NSE prices eliminated artificial corporate-action breaks.",
                        "Use 2-leg market-neutral backtester with entry |Z| >= 1.8 and exit |Z| <= 0.2.",
                    ],
                    cells=14,
                ),
                ResearchNoteModel(
                    id=f"nb-{workspace_id}-wf",
                    workspace_id=workspace_id,
                    title="MACD Walk-Forward Robustness (IS → OOS)",
                    summary="Evaluates 70/30 chronological parameter stability across RELIANCE, INFY & BHARTIARTL.",
                    author="Vishnu J.",
                    status="review",
                    tags=["momentum", "walk-forward", "nse"],
                    findings=[
                        "Anti-overfitting Robustness Score penalizes IS-to-OOS Sharpe decay and < 10 trade counts.",
                        "Next-bar-open fills + Indian statutory charges materially affect high-turnover parameters.",
                    ],
                    cells=11,
                ),
            ]
        )

    if db.scalar(select(NotificationModel.id).where(NotificationModel.workspace_id == workspace_id)) is None:
        db.add_all(
            [
                NotificationModel(
                    id=f"ntf-{workspace_id}-welcome",
                    workspace_id=workspace_id,
                    category="system",
                    severity="info",
                    title="QuantEdge Full Demo Suite Ready",
                    message="NSE paper holdings, journal reviews, backtest experiments, and real-time ticker tape are initialized.",
                    href="/portfolio",
                    read=False,
                ),
                NotificationModel(
                    id=f"ntf-{workspace_id}-stress",
                    workspace_id=workspace_id,
                    category="risk",
                    severity="warning",
                    title="Run Portfolio Stress Test Before Adding Exposure",
                    message="Simulate -10% Black Swan and sector shocks on /portfolio to check drawdown guardrails.",
                    href="/portfolio",
                    read=False,
                ),
                NotificationModel(
                    id=f"ntf-{workspace_id}-compare",
                    workspace_id=workspace_id,
                    category="strategy",
                    severity="info",
                    title="Try Strategy Comparison Arena",
                    message="Compare 5 strategies side-by-side on authentic NSE 2016–2021 daily candles in Backtesting Studio.",
                    href="/backtesting",
                    read=False,
                ),
            ]
        )

    db.flush()
    return {
        "workspace_id": workspace_id,
        "paper_orders_seeded": orders_seeded,
        "journal_entries_seeded": journal_seeded,
        "backtests_seeded": backtests_seeded,
        "account": compute_account_snapshot(db, account),
    }
