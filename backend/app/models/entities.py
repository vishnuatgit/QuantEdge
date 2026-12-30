"""SQLAlchemy ORM models for QuantEdge (India-first NSE/BSE + ₹10L Paper Account)."""

from datetime import datetime, timezone
from decimal import Decimal
from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class InstrumentModel(Base):
    """Exchange-specific instrument master. NSE and BSE identifiers are never conflated."""

    __tablename__ = "instruments"
    __table_args__ = (
        UniqueConstraint("exchange", "exchange_token", name="uq_exchange_token"),
        Index("ix_instruments_exchange_symbol", "exchange", "symbol"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # e.g. NSE:RELIANCE, BSE:500325
    exchange: Mapped[str] = mapped_column(String(16), nullable=False)  # NSE, BSE
    symbol: Mapped[str] = mapped_column(String(48), nullable=False)
    exchange_token: Mapped[str] = mapped_column(String(48), nullable=False)  # NSE symbol or BSE scrip code
    isin: Mapped[str | None] = mapped_column(String(24), nullable=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    instrument_type: Mapped[str] = mapped_column(String(24), nullable=False, default="EQUITY")
    # EQUITY, INDEX, STOCK_FUTURE, INDEX_FUTURE, STOCK_OPTION, INDEX_OPTION
    sector: Mapped[str] = mapped_column(String(64), nullable=False, default="Broad Market")
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="INR")
    lot_size: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    tick_size: Mapped[Decimal] = mapped_column(Numeric(12, 4), nullable=False, default=Decimal("0.05"))
    # Derivative contract metadata (nullable for cash equities/indices)
    underlying: Mapped[str | None] = mapped_column(String(48), nullable=True)
    expiry: Mapped[str | None] = mapped_column(String(16), nullable=True)
    strike: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
    option_type: Mapped[str | None] = mapped_column(String(4), nullable=True)  # CE / PE
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class HistoricalCandleModel(Base):
    """OHLCV historical bar with full data provenance."""

    __tablename__ = "historical_candles"
    __table_args__ = (
        UniqueConstraint(
            "instrument_id", "timeframe", "timestamp", "data_provider",
            name="uq_candle_instrument_tf_ts_provider",
        ),
        Index("ix_candles_lookup", "instrument_id", "timeframe", "timestamp"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    instrument_id: Mapped[str] = mapped_column(ForeignKey("instruments.id"), nullable=False)
    exchange: Mapped[str] = mapped_column(String(16), nullable=False)
    symbol: Mapped[str] = mapped_column(String(48), nullable=False)
    timeframe: Mapped[str] = mapped_column(String(8), nullable=False)  # 1m, 5m, 15m, 30m, 1h, 1d
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    open: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    high: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    low: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    close: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    volume: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    data_provider: Mapped[str] = mapped_column(String(48), nullable=False)
    data_source_type: Mapped[str] = mapped_column(String(24), nullable=False)
    # LIVE, DELAYED, HISTORICAL, END_OF_DAY, IMPORTED, SIMULATED
    delay_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    retrieved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    quality_status: Mapped[str] = mapped_column(String(24), nullable=False, default="VERIFIED")


class PaperAccountModel(Base):
    """Default ₹10,00,000 simulated paper trading account."""

    __tablename__ = "paper_accounts"

    id: Mapped[str] = mapped_column(String(48), primary_key=True, default="QE-PAPER-INR-001")
    name: Mapped[str] = mapped_column(String(120), nullable=False, default="QuantEdge India Paper Account")
    account_type: Mapped[str] = mapped_column(String(24), nullable=False, default="SIMULATED_PAPER")
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="INR")
    timezone: Mapped[str] = mapped_column(String(32), nullable=False, default="Asia/Kolkata")

    initial_capital: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("1000000.00"))
    available_cash: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("1000000.00"))
    reserved_capital: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    realized_pnl: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    total_trading_costs: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    peak_equity: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("1000000.00"))

    # Configurable risk controls (demonstration defaults)
    risk_per_trade_pct: Mapped[Decimal] = mapped_column(Numeric(8, 4), nullable=False, default=Decimal("0.0050"))
    daily_loss_limit_inr: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("10000.00"))
    max_open_positions: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    max_portfolio_exposure_pct: Mapped[Decimal] = mapped_column(Numeric(8, 4), nullable=False, default=Decimal("0.7000"))
    kill_switch_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class LedgerEntryModel(Base):
    """Immutable financial accounting ledger for every cash/cost/realized P&L event."""

    __tablename__ = "ledger_entries"
    __table_args__ = (Index("ix_ledger_account_ts", "account_id", "timestamp"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    account_id: Mapped[str] = mapped_column(ForeignKey("paper_accounts.id"), nullable=False)
    entry_type: Mapped[str] = mapped_column(String(32), nullable=False)
    # INITIAL_DEPOSIT, BUY_FILL, SELL_FILL, FEE_DEBIT, ORDER_RESERVE, ORDER_RELEASE, RESET
    reference_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    symbol: Mapped[str | None] = mapped_column(String(48), nullable=True)
    cash_delta: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    realized_pnl_delta: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    cost_delta: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    cash_balance_after: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    cost_breakdown: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    note: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class PaperPositionModel(Base):
    """Open cash-equity paper trading position."""

    __tablename__ = "paper_positions"
    __table_args__ = (
        UniqueConstraint("account_id", "instrument_id", name="uq_account_position_instrument"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    account_id: Mapped[str] = mapped_column(ForeignKey("paper_accounts.id"), nullable=False)
    instrument_id: Mapped[str] = mapped_column(ForeignKey("instruments.id"), nullable=False)
    symbol: Mapped[str] = mapped_column(String(48), nullable=False)
    exchange: Mapped[str] = mapped_column(String(16), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    avg_entry_price: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=Decimal("0.0000"))
    last_price: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=Decimal("0.0000"))
    realized_pnl: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    strategy_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    opened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class StrategyModel(Base):
    """Quantitative strategy definition and lifecycle state."""

    __tablename__ = "strategies"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    workspace_id: Mapped[str] = mapped_column(String(64), nullable=False, default="ws-personal", index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    strategy_key: Mapped[str] = mapped_column(String(48), nullable=False)
    # ema_crossover, rsi_mean_reversion, bollinger_reversal, macd_momentum, donchian_breakout, visual_custom
    category: Mapped[str] = mapped_column(String(48), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    exchange: Mapped[str] = mapped_column(String(16), nullable=False, default="NSE")
    universe: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    timeframe: Mapped[str] = mapped_column(String(8), nullable=False, default="1d")
    parameters: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    entry_rules: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    exit_rules: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    python_code: Mapped[str | None] = mapped_column(Text, nullable=True)
    stop_loss_pct: Mapped[Decimal] = mapped_column(Numeric(8, 4), nullable=False, default=Decimal("0.0300"))
    take_profit_pct: Mapped[Decimal] = mapped_column(Numeric(8, 4), nullable=False, default=Decimal("0.0800"))
    position_sizing: Mapped[str] = mapped_column(String(32), nullable=False, default="risk_per_trade")
    risk_per_trade_pct: Mapped[Decimal] = mapped_column(Numeric(8, 4), nullable=False, default=Decimal("0.0050"))
    max_positions: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    session_start: Mapped[str] = mapped_column(String(8), nullable=False, default="09:15")
    session_end: Mapped[str] = mapped_column(String(8), nullable=False, default="15:30")
    # Lifecycle: draft -> validated -> backtested -> approved -> paper_trading -> paused -> archived
    lifecycle_status: Mapped[str] = mapped_column(String(24), nullable=False, default="draft")
    last_backtest_metrics: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class PaperOrderModel(Base):
    """Simulated order with lifecycle state machine and idempotency key."""

    __tablename__ = "paper_orders"
    __table_args__ = (
        UniqueConstraint("idempotency_key", name="uq_paper_order_idempotency"),
        Index("ix_paper_orders_account_status", "account_id", "status"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    account_id: Mapped[str] = mapped_column(ForeignKey("paper_accounts.id"), nullable=False)
    instrument_id: Mapped[str] = mapped_column(ForeignKey("instruments.id"), nullable=False)
    symbol: Mapped[str] = mapped_column(String(48), nullable=False)
    exchange: Mapped[str] = mapped_column(String(16), nullable=False)
    side: Mapped[str] = mapped_column(String(8), nullable=False)  # BUY / SELL
    order_type: Mapped[str] = mapped_column(String(16), nullable=False)  # MARKET, LIMIT, STOP, STOP_LIMIT
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    filled_quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    limit_price: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
    stop_price: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
    avg_fill_price: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
    # Lifecycle: NEW -> OPEN -> PARTIALLY_FILLED -> FILLED | CANCELLED | REJECTED
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="NEW")
    rejection_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    strategy_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(128), nullable=True)
    data_source_type: Mapped[str] = mapped_column(String(24), nullable=False, default="SIMULATED")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    executions: Mapped[list["PaperExecutionModel"]] = relationship(
        back_populates="order", cascade="all, delete-orphan"
    )


class PaperExecutionModel(Base):
    """Simulated fill / execution record linked to an order."""

    __tablename__ = "paper_executions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    order_id: Mapped[str] = mapped_column(ForeignKey("paper_orders.id"), nullable=False)
    account_id: Mapped[str] = mapped_column(ForeignKey("paper_accounts.id"), nullable=False)
    instrument_id: Mapped[str] = mapped_column(ForeignKey("instruments.id"), nullable=False)
    symbol: Mapped[str] = mapped_column(String(48), nullable=False)
    side: Mapped[str] = mapped_column(String(8), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    fill_price: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    reference_price: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    slippage_bps: Mapped[Decimal] = mapped_column(Numeric(10, 4), nullable=False, default=Decimal("0"))
    total_cost: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    cost_breakdown: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    realized_pnl: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    strategy_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    executed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    order: Mapped[PaperOrderModel] = relationship(back_populates="executions")


class BacktestRunModel(Base):
    """Persisted backtest experiment for Experiment Tracking & reproducibility."""

    __tablename__ = "backtest_runs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    workspace_id: Mapped[str] = mapped_column(String(64), nullable=False, default="ws-personal", index=True)
    strategy_id: Mapped[str] = mapped_column(String(64), nullable=False)
    strategy_name: Mapped[str] = mapped_column(String(120), nullable=False)
    instrument_id: Mapped[str] = mapped_column(String(64), nullable=False)
    symbol: Mapped[str] = mapped_column(String(48), nullable=False)
    timeframe: Mapped[str] = mapped_column(String(8), nullable=False)
    data_provider: Mapped[str] = mapped_column(String(48), nullable=False)
    data_source_type: Mapped[str] = mapped_column(String(24), nullable=False)
    start_date: Mapped[str] = mapped_column(String(16), nullable=False)
    end_date: Mapped[str] = mapped_column(String(16), nullable=False)
    initial_capital: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    config: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    metrics: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    validation: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    warnings: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    trades_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class JournalEntryModel(Base):
    """Trading journal entry persisted in database."""

    __tablename__ = "journal_entries"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    workspace_id: Mapped[str] = mapped_column(String(64), nullable=False, default="ws-personal", index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    symbol: Mapped[str] = mapped_column(String(48), nullable=False)
    strategy_id: Mapped[str] = mapped_column(String(64), nullable=False)
    side: Mapped[str] = mapped_column(String(8), nullable=False, default="BUY")
    entry_date: Mapped[str] = mapped_column(String(16), nullable=False)
    exit_date: Mapped[str | None] = mapped_column(String(16), nullable=True)
    entry_price: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    exit_price: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    outcome: Mapped[str] = mapped_column(String(16), nullable=False, default="open")
    pnl: Mapped[Decimal | None] = mapped_column(Numeric(18, 2), nullable=True)
    tags: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    lessons: Mapped[str] = mapped_column(Text, nullable=False, default="")
    rating: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


# ---------------------- QuantEdge 2.0: IAM, Workspaces & Audit ----------------------


class WorkspaceModel(Base):
    """Multi-workspace tenant isolation model (Personal, Research, Developer, Team)."""

    __tablename__ = "workspaces"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    kind: Mapped[str] = mapped_column(String(24), nullable=False, default="Personal")
    # Personal, Research, Developer, Team
    description: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    default_account_id: Mapped[str | None] = mapped_column(String(48), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class UserModel(Base):
    """Platform user with independent experience mode and suspension state."""

    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    email: Mapped[str] = mapped_column(String(160), unique=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    persona: Mapped[str] = mapped_column(String(48), nullable=False, default="Beginner Trader")
    default_mode: Mapped[str] = mapped_column(String(24), nullable=False, default="visual")
    # visual, hybrid, developer (independent of RBAC authorization role)
    is_super_admin: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_suspended: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class RefreshTokenModel(Base):
    """Persisted SHA-256 hashed rotating refresh sessions for HttpOnly cookie auth."""

    __tablename__ = "refresh_tokens"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    user_agent: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class RoleModel(Base):
    """Built-in and custom workspace RBAC role definitions."""

    __tablename__ = "roles"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    is_system: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    workspace_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    permissions: Mapped[list] = mapped_column(JSON, nullable=False, default=list)


class WorkspaceMembershipModel(Base):
    """Assigns a user a specific role inside a specific workspace."""

    __tablename__ = "workspace_memberships"
    __table_args__ = (UniqueConstraint("workspace_id", "user_id", name="uq_ws_user"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id"), nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), nullable=False)
    role_id: Mapped[str] = mapped_column(ForeignKey("roles.id"), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="active")  # active, invited, suspended
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class AuditLogModel(Base):
    """Immutable security, governance and trading operations audit trail."""

    __tablename__ = "audit_logs"
    __table_args__ = (Index("ix_audit_ws_ts", "workspace_id", "timestamp"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    workspace_id: Mapped[str] = mapped_column(String(64), nullable=False)
    actor_user_id: Mapped[str] = mapped_column(String(64), nullable=False)
    actor_role: Mapped[str] = mapped_column(String(64), nullable=False)
    action: Mapped[str] = mapped_column(String(64), nullable=False)
    resource_type: Mapped[str] = mapped_column(String(48), nullable=False)
    resource_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    outcome: Mapped[str] = mapped_column(String(16), nullable=False, default="ALLOWED")  # ALLOWED / DENIED
    details: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class StrategyVersionModel(Base):
    """Immutable version snapshots for developer & quant strategy version control."""

    __tablename__ = "strategy_versions"
    __table_args__ = (UniqueConstraint("strategy_id", "version_number", name="uq_stg_version"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    strategy_id: Mapped[str] = mapped_column(ForeignKey("strategies.id"), nullable=False)
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    commit_message: Mapped[str] = mapped_column(String(255), nullable=False, default="Initial version")
    author_user_id: Mapped[str] = mapped_column(String(64), nullable=False)
    parameters: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    entry_rules: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    exit_rules: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    python_code: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


# ---------------------- Full-Demo Workspace Persistence Models ----------------------


class WatchlistModel(Base):
    """Workspace-scoped instrument watchlists."""

    __tablename__ = "watchlists"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    workspace_id: Mapped[str] = mapped_column(String(64), nullable=False, default="ws-personal", index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    symbols: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class ResearchNoteModel(Base):
    """Workspace-scoped quantitative research notes and hypotheses."""

    __tablename__ = "research_notes"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    workspace_id: Mapped[str] = mapped_column(String(64), nullable=False, default="ws-personal", index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    author: Mapped[str] = mapped_column(String(120), nullable=False, default="Quant Researcher")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="in-progress")
    tags: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    findings: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    cells: Mapped[int] = mapped_column(Integer, nullable=False, default=8)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class NotificationModel(Base):
    """Workspace-scoped strategy, market, risk and system notifications."""

    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    workspace_id: Mapped[str] = mapped_column(String(64), nullable=False, default="ws-personal", index=True)
    category: Mapped[str] = mapped_column(String(24), nullable=False, default="system")
    severity: Mapped[str] = mapped_column(String(24), nullable=False, default="info")
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False, default="")
    href: Mapped[str | None] = mapped_column(String(128), nullable=True)
    read: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class WorkspaceSettingsModel(Base):
    """Workspace-scoped preferences & integration toggle persistence."""

    __tablename__ = "workspace_settings"

    workspace_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    preferences: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    integrations: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class UserMfaModel(Base):
    """Per-user RFC 6238 TOTP two-factor authentication state."""

    __tablename__ = "user_mfa"

    user_id: Mapped[str] = mapped_column(String(64), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    totp_secret: Mapped[str] = mapped_column(String(255), nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    recovery_code_hashes: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    enabled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class ApiKeyModel(Base):
    """Workspace-scoped personal API keys stored strictly as SHA-256 hashes (least-privilege RBAC)."""

    __tablename__ = "api_keys"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    workspace_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    user_id: Mapped[str] = mapped_column(String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    key_prefix: Mapped[str] = mapped_column(String(24), nullable=False)
    key_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    scopes: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
