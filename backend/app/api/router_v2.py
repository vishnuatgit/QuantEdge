"""QuantEdge 2.0 API Router — IAM/RBAC, Workspaces, Audit Logs, Algorithm Catalogue, Marketplace & Developer Platform."""

from decimal import Decimal
import uuid
from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.accounting.ledger import (
    compute_account_snapshot,
    get_or_create_default_account,
    get_workspace_account,
)
from app.core.database import get_db
from app.core.demo_seeder import seed_full_demo_suite
from app.core.ws_hub import realtime_hub
from app.execution.paper_engine import place_paper_order
from app.iam.rbac import (
    ALL_PERMISSIONS,
    AuthContext,
    assert_permission,
    record_audit_log,
    require_permission,
    resolve_auth_context,
    resolve_request_auth,
)
from app.indicators.catalogue import ALGORITHM_CATALOGUE
from app.indicators.technical import pairs_zscore_spread
from app.backtesting.engine import BacktestParameters, bars_to_dataframe, run_backtest, run_pairs_backtest
from app.market_data.registry import fetch_historical_bars, get_provider
from app.models.entities import (
    AuditLogModel,
    BacktestRunModel,
    LedgerEntryModel,
    NotificationModel,
    PaperExecutionModel,
    PaperOrderModel,
    PaperPositionModel,
    ResearchNoteModel,
    RoleModel,
    StrategyModel,
    StrategyVersionModel,
    UserModel,
    WatchlistModel,
    WorkspaceMembershipModel,
    WorkspaceModel,
    WorkspaceSettingsModel,
)
from app.options.engine import (
    analyze_options_strategy,
    black_scholes_greeks,
    generate_analytical_option_chain,
    implied_volatility_bs,
)
from app.strategies.catalogue import (
    PARAMETER_SCHEMAS,
    STRATEGY_MARKETPLACE,
    validate_python_strategy_code,
    validate_strategy_parameters,
)
from app.strategies.python_sandbox import (
    execute_python_strategy_sandboxed,
    get_sandbox_capabilities,
)
import pandas as pd

router_v2 = APIRouter(prefix="/api/v1")


class WorkspaceCreateRequest(BaseModel):
    name: str = Field(..., min_length=3, max_length=120)
    kind: str = Field(default="Team")
    description: str = Field(default="")


class InviteMemberRequest(BaseModel):
    email: str
    display_name: str = Field(default="Invited Member")
    role_id: str = Field(default="analyst")
    persona: str = Field(default="Quantitative Analyst")


class SuspendUserRequest(BaseModel):
    suspended: bool


class ParamValidateRequest(BaseModel):
    strategy_key: str
    parameters: dict


class PythonValidateRequest(BaseModel):
    source_code: str = Field(..., min_length=10)


class StrategyVersionRequest(BaseModel):
    commit_message: str = Field(default="Update strategy parameters")
    parameters: dict = Field(default_factory=dict)
    entry_rules: list = Field(default_factory=list)
    exit_rules: list = Field(default_factory=list)
    python_code: str | None = None


# ---------------------- IAM, RBAC, Multi-Workspace & Audit ----------------------


@router_v2.get("/iam/me")
def get_iam_me(
    authorization: str | None = Header(default=None, alias="Authorization"),
    x_api_key: str | None = Header(default=None, alias="X-API-Key"),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    x_workspace_id: str | None = Header(default=None, alias="X-Workspace-Id"),
    db: Session = Depends(get_db),
):
    ctx, auth_mode = resolve_request_auth(
        db,
        authorization=authorization,
        x_api_key=x_api_key,
        x_user_id=x_user_id,
        x_workspace_id=x_workspace_id,
    )
    return {
        "auth_mode": auth_mode,
        "user": {
            "id": ctx.user.id,
            "email": ctx.user.email,
            "display_name": ctx.user.display_name,
            "persona": ctx.user.persona,
            "default_mode": ctx.user.default_mode,
            "is_super_admin": ctx.user.is_super_admin,
            "is_suspended": ctx.user.is_suspended,
        },
        "workspace_id": ctx.workspace_id,
        "role_id": ctx.role_id,
        "permissions": sorted(ctx.permissions),
    }


@router_v2.get("/iam/users")
def list_iam_users(
    _ctx: AuthContext = Depends(require_permission("user:manage")),
    db: Session = Depends(get_db),
):
    users = list(db.scalars(select(UserModel).order_by(UserModel.created_at.asc())))
    memberships = list(db.scalars(select(WorkspaceMembershipModel)))
    by_user: dict[str, list[dict]] = {}
    for m in memberships:
        by_user.setdefault(m.user_id, []).append(
            {"workspace_id": m.workspace_id, "role_id": m.role_id, "status": m.status}
        )
    return {
        "users": [
            {
                "id": u.id,
                "email": u.email,
                "display_name": u.display_name,
                "persona": u.persona,
                "default_mode": u.default_mode,
                "is_super_admin": u.is_super_admin,
                "is_suspended": u.is_suspended,
                "memberships": by_user.get(u.id, []),
            }
            for u in users
        ]
    }


@router_v2.get("/iam/roles")
def list_iam_roles(
    _ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    roles = list(db.scalars(select(RoleModel)))
    return {
        "all_permissions": ALL_PERMISSIONS,
        "roles": [
            {
                "id": r.id,
                "name": r.name,
                "description": r.description,
                "is_system": r.is_system,
                "permissions": r.permissions,
            }
            for r in roles
        ],
    }


@router_v2.get("/iam/workspaces")
def list_iam_workspaces(
    _ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    workspaces = list(db.scalars(select(WorkspaceModel)))
    out = []
    for w in workspaces:
        count = db.scalar(
            select(func.count(WorkspaceMembershipModel.id)).where(
                WorkspaceMembershipModel.workspace_id == w.id
            )
        )
        out.append(
            {
                "id": w.id,
                "name": w.name,
                "kind": w.kind,
                "description": w.description,
                "default_account_id": w.default_account_id,
                "member_count": int(count or 0),
            }
        )
    return {"workspaces": out}


@router_v2.post("/iam/workspaces")
def create_workspace(
    payload: WorkspaceCreateRequest,
    ctx: AuthContext = Depends(require_permission("workspace:manage")),
    db: Session = Depends(get_db),
):
    ws_id = f"ws-{uuid.uuid4().hex[:8]}"
    acct_id = f"QE-PAPER-{uuid.uuid4().hex[:6].upper()}"
    get_or_create_default_account(db, account_id=acct_id)

    ws = WorkspaceModel(
        id=ws_id,
        name=payload.name,
        kind=payload.kind,
        description=payload.description,
        default_account_id=acct_id,
    )
    db.add(ws)
    db.flush()
    db.add(
        WorkspaceMembershipModel(
            workspace_id=ws_id,
            user_id=ctx.user.id,
            role_id="workspace_owner",
            status="active",
        )
    )
    record_audit_log(
        db,
        workspace_id=ws_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="workspace:create",
        resource_type="workspace",
        resource_id=ws_id,
        details={"name": payload.name, "kind": payload.kind, "account_id": acct_id},
    )
    db.commit()
    return {
        "id": ws.id,
        "name": ws.name,
        "kind": ws.kind,
        "default_account_id": ws.default_account_id,
    }


@router_v2.post("/iam/workspaces/{workspace_id}/invite")
def invite_workspace_member(
    workspace_id: str,
    payload: InviteMemberRequest,
    ctx: AuthContext = Depends(require_permission("user:manage")),
    db: Session = Depends(get_db),
):
    if db.get(WorkspaceModel, workspace_id) is None:
        raise HTTPException(status_code=404, detail=f"Workspace '{workspace_id}' not found.")
    if not ctx.user.is_super_admin:
        target_ctx = resolve_auth_context(
            db, x_user_id=ctx.user.id, x_workspace_id=workspace_id
        )
        assert_permission(db, target_ctx, "user:manage")
    if payload.role_id == "super_admin" and not ctx.user.is_super_admin:
        raise HTTPException(
            status_code=403,
            detail="Only Platform Super Admin can assign the super_admin role.",
        )
    if db.get(RoleModel, payload.role_id) is None:
        raise HTTPException(status_code=400, detail=f"Unknown role '{payload.role_id}'.")

    user = db.scalar(select(UserModel).where(UserModel.email == payload.email))
    if user is None:
        user = UserModel(
            id=f"usr-{uuid.uuid4().hex[:8]}",
            email=payload.email,
            display_name=payload.display_name,
            persona=payload.persona,
            default_mode="visual",
        )
        db.add(user)
        db.flush()

    membership = db.scalar(
        select(WorkspaceMembershipModel).where(
            WorkspaceMembershipModel.workspace_id == workspace_id,
            WorkspaceMembershipModel.user_id == user.id,
        )
    )
    if membership is None:
        membership = WorkspaceMembershipModel(
            workspace_id=workspace_id, user_id=user.id, role_id=payload.role_id, status="active"
        )
        db.add(membership)
    else:
        membership.role_id = payload.role_id
        membership.status = "active"

    record_audit_log(
        db,
        workspace_id=workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="member:assign_role",
        resource_type="user",
        resource_id=user.id,
        details={"email": user.email, "role_id": payload.role_id},
    )
    db.commit()
    return {"workspace_id": workspace_id, "user_id": user.id, "email": user.email, "role_id": payload.role_id}


@router_v2.patch("/iam/users/{user_id}/suspend")
def toggle_user_suspension(
    user_id: str,
    payload: SuspendUserRequest,
    ctx: AuthContext = Depends(require_permission("user:manage")),
    db: Session = Depends(get_db),
):
    if not ctx.user.is_super_admin:
        raise HTTPException(
            status_code=403,
            detail="Only Platform Super Admin can suspend or unsuspend users globally.",
        )
    user = db.get(UserModel, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found.")
    if user.is_super_admin and payload.suspended:
        raise HTTPException(status_code=400, detail="Cannot suspend Platform Super Admin.")
    user.is_suspended = payload.suspended
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="user:suspend" if payload.suspended else "user:unsuspend",
        resource_type="user",
        resource_id=user.id,
        details={"suspended": payload.suspended},
    )
    db.commit()
    return {"user_id": user.id, "is_suspended": user.is_suspended}


@router_v2.get("/iam/audit-logs")
def get_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    ctx: AuthContext = Depends(require_permission("audit:read")),
    db: Session = Depends(get_db),
):
    stmt = select(AuditLogModel)
    if not ctx.user.is_super_admin:
        stmt = stmt.where(AuditLogModel.workspace_id == ctx.workspace_id)
    rows = list(db.scalars(stmt.order_by(AuditLogModel.id.desc()).limit(limit)))
    return {
        "requested_by": ctx.user.id,
        "logs": [
            {
                "id": r.id,
                "workspace_id": r.workspace_id,
                "actor_user_id": r.actor_user_id,
                "actor_role": r.actor_role,
                "action": r.action,
                "resource_type": r.resource_type,
                "resource_id": r.resource_id,
                "outcome": r.outcome,
                "details": r.details,
                "timestamp": r.timestamp.isoformat(),
            }
            for r in rows
        ],
    }


# ---------------------- Algorithm Catalogue, Parameter Engine & Marketplace ----------------------


@router_v2.get("/algorithms/catalogue")
def get_algorithm_catalogue(category: str | None = None, status: str | None = None):
    items = ALGORITHM_CATALOGUE
    if category:
        items = [i for i in items if i["category"].lower() == category.lower()]
    if status:
        items = [i for i in items if i["status"].upper() == status.upper()]
    return {"count": len(items), "algorithms": items}


@router_v2.get("/strategies/parameter-schemas")
def get_parameter_schemas():
    return {"schemas": PARAMETER_SCHEMAS}


@router_v2.post("/strategies/validate-parameters")
def validate_params_endpoint(payload: ParamValidateRequest):
    errors = validate_strategy_parameters(payload.strategy_key, payload.parameters)
    return {"valid": len(errors) == 0, "errors": errors}


@router_v2.get("/marketplace/templates")
def list_marketplace_templates(category: str | None = None, status: str | None = None):
    items = STRATEGY_MARKETPLACE
    if category:
        items = [i for i in items if i["category"].lower() == category.lower()]
    if status:
        items = [i for i in items if i["status"].upper() == status.upper()]
    return {"count": len(items), "templates": items}


@router_v2.post("/marketplace/clone/{template_id}")
def clone_marketplace_template(
    template_id: str,
    ctx: AuthContext = Depends(require_permission("strategy:create")),
    db: Session = Depends(get_db),
):
    tpl = next((t for t in STRATEGY_MARKETPLACE if t["id"] == template_id), None)
    if tpl is None:
        raise HTTPException(status_code=404, detail=f"Template '{template_id}' not found.")
    if tpl["status"] != "OPERATIONAL":
        raise HTTPException(
            status_code=400,
            detail=f"Template '{tpl['name']}' is marked PLANNED and cannot be executed yet.",
        )

    schema = PARAMETER_SCHEMAS.get(tpl["strategy_key"], [])
    defaults = {f["id"]: f["default"] for f in schema if f["id"] not in {"stop_loss_pct", "take_profit_pct"}}
    stg = StrategyModel(
        id=f"stg-{uuid.uuid4().hex[:8]}",
        workspace_id=ctx.workspace_id,
        name=f"{tpl['name']} (Cloned)",
        strategy_key=tpl["strategy_key"],
        category=tpl["category"],
        description=tpl["description"],
        exchange="NSE",
        universe=["NSE:RELIANCE", "NSE:HDFCBANK", "NSE:INFY"],
        timeframe="1d",
        parameters=defaults,
        stop_loss_pct=Decimal("0.0300"),
        take_profit_pct=Decimal("0.0900"),
        lifecycle_status="draft",
    )
    db.add(stg)
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="strategy:clone_template",
        resource_type="strategy",
        resource_id=stg.id,
        details={"template_id": template_id, "name": stg.name},
    )
    db.commit()
    return {"id": stg.id, "name": stg.name, "strategy_key": stg.strategy_key, "lifecycle_status": stg.lifecycle_status}


# ---------------------- Developer Platform & Statistical Research ----------------------


@router_v2.post("/developer/validate-python")
def validate_python_code(
    payload: PythonValidateRequest,
    ctx: AuthContext = Depends(require_permission("python:execute")),
    db: Session = Depends(get_db),
):
    result = validate_python_strategy_code(payload.source_code)
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="developer:validate_python",
        resource_type="python_code",
        outcome="ALLOWED" if result["valid"] else "DENIED",
        details={"errors_count": len(result["errors"])},
    )
    db.commit()
    return result


@router_v2.post("/strategies/{strategy_id}/versions")
def create_strategy_version(
    strategy_id: str,
    payload: StrategyVersionRequest,
    ctx: AuthContext = Depends(require_permission("strategy:edit")),
    db: Session = Depends(get_db),
):
    stg = db.get(StrategyModel, strategy_id)
    if stg is None:
        raise HTTPException(status_code=404, detail="Strategy not found.")
    latest = db.scalar(
        select(func.max(StrategyVersionModel.version_number)).where(
            StrategyVersionModel.strategy_id == strategy_id
        )
    )
    next_ver = int(latest or 0) + 1
    ver = StrategyVersionModel(
        id=f"ver-{uuid.uuid4().hex[:8]}",
        strategy_id=strategy_id,
        version_number=next_ver,
        commit_message=payload.commit_message,
        author_user_id=ctx.user.id,
        parameters=payload.parameters or stg.parameters,
        entry_rules=payload.entry_rules or stg.entry_rules,
        exit_rules=payload.exit_rules or stg.exit_rules,
        python_code=payload.python_code or stg.python_code,
    )
    db.add(ver)
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="strategy:save_version",
        resource_type="strategy",
        resource_id=strategy_id,
        details={"version": next_ver, "message": payload.commit_message},
    )
    db.commit()
    return {"id": ver.id, "strategy_id": strategy_id, "version_number": next_ver, "commit_message": ver.commit_message}


@router_v2.get("/strategies/{strategy_id}/versions")
def list_strategy_versions(
    strategy_id: str,
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
    db: Session = Depends(get_db),
):
    rows = list(
        db.scalars(
            select(StrategyVersionModel)
            .where(StrategyVersionModel.strategy_id == strategy_id)
            .order_by(StrategyVersionModel.version_number.desc())
        )
    )
    return {
        "versions": [
            {
                "id": v.id,
                "version_number": v.version_number,
                "commit_message": v.commit_message,
                "author_user_id": v.author_user_id,
                "parameters": v.parameters,
                "created_at": v.created_at.isoformat(),
            }
            for v in rows
        ]
    }


@router_v2.get("/research/pairs-analysis")
def pairs_statistical_analysis(
    symbol_a: str = Query(default="NSE:HDFCBANK"),
    symbol_b: str = Query(default="NSE:ICICIBANK"),
    provider_id: str = Query(default="quantedge_sample"),
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
    db: Session = Depends(get_db),
):
    bars_a = fetch_historical_bars(db, provider_id, symbol_a, "1d")
    bars_b = fetch_historical_bars(db, provider_id, symbol_b, "1d")
    sa = pd.Series([float(b.close) for b in bars_a[-180:]])
    sb = pd.Series([float(b.close) for b in bars_b[-180:]])
    stats = pairs_zscore_spread(sa, sb)
    return {
        "symbol_a": symbol_a,
        "symbol_b": symbol_b,
        "provider_id": provider_id,
        "data_source_type": bars_a[0].data_source_type.value if bars_a else "SIMULATED",
        **stats,
    }


# ---------------------- Demo Account Reset & Deterministic Scenario Seeder ----------------------


@router_v2.post("/paper/reset")
def reset_paper_account(
    ctx: AuthContext = Depends(require_permission("account:admin")),
    db: Session = Depends(get_db),
):
    """Reset the workspace's simulated paper account back to ₹10,00,000.00 with a clean reconciled ledger."""
    account = get_workspace_account(db, ctx.workspace_id)
    for model in (PaperExecutionModel, PaperOrderModel, PaperPositionModel, LedgerEntryModel):
        rows = list(db.scalars(select(model).where(model.account_id == account.id)))
        for r in rows:
            db.delete(r)
    db.flush()

    initial = Decimal("1000000.00")
    account.initial_capital = initial
    account.available_cash = initial
    account.reserved_capital = Decimal("0.00")
    account.realized_pnl = Decimal("0.00")
    account.total_trading_costs = Decimal("0.00")
    account.peak_equity = initial
    account.kill_switch_active = False

    db.add(
        LedgerEntryModel(
            account_id=account.id,
            entry_type="INITIAL_DEPOSIT",
            reference_id=account.id,
            cash_delta=initial,
            realized_pnl_delta=Decimal("0.00"),
            cost_delta=Decimal("0.00"),
            cash_balance_after=initial,
            note="Demo account reset to ₹10,00,000.00 simulated capital",
        )
    )
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="paper_account:reset",
        resource_type="paper_account",
        resource_id=account.id,
        details={"reset_capital_inr": 1_000_000.0},
    )
    db.commit()
    db.refresh(account)
    return compute_account_snapshot(db, account)


@router_v2.post("/paper/seed-demo")
def seed_demo_paper_scenario(
    ctx: AuthContext = Depends(require_permission("paper:order")),
    db: Session = Depends(get_db),
):
    """Populate a deterministic 3-trade NSE cash-equity demonstration scenario on the workspace's ₹10L account."""
    account = get_workspace_account(db, ctx.workspace_id)
    if account.kill_switch_active:
        raise HTTPException(
            status_code=400,
            detail="Emergency Kill Switch is active. Release it before seeding demo trades.",
        )

    base_keys = [
        f"demo-seed-{account.id}-rel-buy",
        f"demo-seed-{account.id}-hdfc-buy",
        f"demo-seed-{account.id}-rel-sell",
    ]
    existing = list(
        db.scalars(
            select(PaperOrderModel).where(PaperOrderModel.idempotency_key.in_(base_keys))
        )
    )
    if len(existing) == 3 and all(o.status == "FILLED" for o in existing):
        return {
            "seeded_orders": [o.id for o in existing],
            "already_seeded": True,
            "account": compute_account_snapshot(db, account),
        }

    prefix = (
        f"demo-seed-{account.id}-{uuid.uuid4().hex[:8]}"
        if existing
        else f"demo-seed-{account.id}"
    )

    rel_buy = place_paper_order(
        db, "NSE:RELIANCE", "BUY", "MARKET", 40, strategy_id="stg-macd-momentum",
        idempotency_key=f"{prefix}-rel-buy", provider_id="nse_market_watch",
        account_id=account.id,
    )
    if rel_buy.status == "REJECTED":
        raise HTTPException(
            status_code=400,
            detail=rel_buy.rejection_reason
            or "Unable to seed demo trades (risk/cash limit). Reset the ₹10L account first.",
        )

    hdfc_buy = place_paper_order(
        db, "NSE:HDFCBANK", "BUY", "MARKET", 60, strategy_id="stg-rsi-mean-reversion",
        idempotency_key=f"{prefix}-hdfc-buy", provider_id="nse_market_watch",
        account_id=account.id,
    )
    rel_sell = place_paper_order(
        db, "NSE:RELIANCE", "SELL", "MARKET", 15, strategy_id="stg-macd-momentum",
        idempotency_key=f"{prefix}-rel-sell", provider_id="nse_market_watch",
        account_id=account.id,
    )
    orders = [rel_buy, hdfc_buy, rel_sell]

    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="paper_account:seed_demo",
        resource_type="paper_account",
        resource_id=account.id,
        details={"orders_seeded": len(orders)},
    )
    db.commit()
    return {
        "seeded_orders": [o.id for o in orders],
        "already_seeded": False,
        "account": compute_account_snapshot(db, account),
    }


@router_v2.post("/workspace/seed-demo-suite")
def seed_workspace_demo_suite_endpoint(
    ctx: AuthContext = Depends(require_permission("paper:order")),
    db: Session = Depends(get_db),
):
    """Idempotently populate paper trades, journal reviews, persisted backtests, watchlists & notes."""
    summary = seed_full_demo_suite(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        force_trades=False,
    )
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="workspace:seed_demo_suite",
        resource_type="workspace",
        resource_id=ctx.workspace_id,
        details={
            "paper_orders_seeded": summary["paper_orders_seeded"],
            "journal_entries_seeded": summary["journal_entries_seeded"],
            "backtests_seeded": summary["backtests_seeded"],
        },
    )
    db.commit()
    realtime_hub.publish_sync(
        ctx.workspace_id,
        "portfolio.updated",
        {
            "total_equity": summary["account"]["total_equity"],
            "positions": len(summary["account"].get("positions", [])),
        },
    )
    return summary


# ---------------------- Options Analytics, Sandbox Execution & Pairs Backtest ----------------------


class OptionsGreeksRequest(BaseModel):
    spot: float = Field(..., gt=0)
    strike: float = Field(..., gt=0)
    expiry_days: int = Field(default=14, ge=1, le=365)
    rate: float = Field(default=0.065, ge=0.0, le=0.25)
    volatility: float = Field(default=0.16, gt=0.005, le=3.0)
    option_type: str = Field(default="CE")
    market_price: float | None = Field(default=None, gt=0)


class OptionsAnalyzeRequest(BaseModel):
    strategy_key: str = Field(default="iron_condor")
    spot: float = Field(default=24500.0, gt=0)
    expiry_days: int = Field(default=14, ge=1, le=365)
    iv: float = Field(default=0.16, gt=0.01, le=2.0)
    rate: float = Field(default=0.065, ge=0.0, le=0.25)
    lot_size: int = Field(default=75, ge=1, le=5000)


class PythonBacktestRequest(BaseModel):
    source_code: str = Field(..., min_length=20)
    instrument_id: str = Field(default="NSE:RELIANCE")
    provider_id: str = Field(default="quantedge_sample")
    timeframe: str = Field(default="1d")
    start_date: str | None = "2024-06-01"
    end_date: str | None = "2026-12-28"
    initial_capital: float = Field(default=1_000_000.0, ge=10_000.0)
    parameters: dict = Field(default_factory=dict)


class PairsBacktestRequest(BaseModel):
    symbol_a: str = Field(default="NSE:HDFCBANK")
    symbol_b: str = Field(default="NSE:ICICIBANK")
    provider_id: str = Field(default="quantedge_sample")
    initial_capital: float = Field(default=1_000_000.0, ge=50_000.0)
    entry_z: float = Field(default=1.8, ge=0.5, le=4.0)
    exit_z: float = Field(default=0.2, ge=0.0, le=1.5)
    lookback: int = Field(default=30, ge=10, le=120)


@router_v2.post("/options/greeks")
def compute_option_greeks(
    payload: OptionsGreeksRequest,
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
):
    t = max(1, payload.expiry_days) / 365.0
    try:
        res = black_scholes_greeks(
            spot=payload.spot,
            strike=payload.strike,
            time_to_expiry_years=t,
            rate=payload.rate,
            volatility=payload.volatility,
            option_type=payload.option_type,
        )
        if payload.market_price is not None:
            res["implied_volatility"] = implied_volatility_bs(
                market_price=payload.market_price,
                spot=payload.spot,
                strike=payload.strike,
                time_to_expiry_years=t,
                rate=payload.rate,
                option_type=payload.option_type,
            )
        return res
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router_v2.get("/options/chain")
def get_option_chain(
    symbol: str = Query(default="NSE:NIFTY50"),
    spot: float | None = Query(default=None, gt=0),
    expiry_days: int = Query(default=14, ge=1, le=180),
    base_iv: float = Query(default=0.16, gt=0.02, le=1.5),
    lot_size: int = Query(default=75, ge=1, le=5000),
    _ctx: AuthContext = Depends(require_permission("market_data:read")),
):
    use_spot = spot
    if use_spot is None:
        try:
            q_nse = get_provider("nse_market_watch").get_quotes([symbol])
            use_spot = float(q_nse[0].last_price) if q_nse else None
        except Exception:
            use_spot = None
    if use_spot is None:
        try:
            q = get_provider("quantedge_sample").get_quotes([symbol])
            use_spot = float(q[0].last_price) if q else 24500.0
        except Exception:
            use_spot = 24500.0
    return generate_analytical_option_chain(
        symbol=symbol,
        spot=use_spot,
        expiry_days=expiry_days,
        base_iv=base_iv,
        lot_size=lot_size,
    )


@router_v2.post("/options/analyze")
def analyze_options_endpoint(
    payload: OptionsAnalyzeRequest,
    _ctx: AuthContext = Depends(require_permission("backtest:run")),
):
    try:
        return analyze_options_strategy(
            strategy_key=payload.strategy_key,
            spot=payload.spot,
            expiry_days=payload.expiry_days,
            iv=payload.iv,
            rate=payload.rate,
            lot_size=payload.lot_size,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router_v2.get("/developer/sandbox-status")
def developer_sandbox_status(
    _ctx: AuthContext = Depends(require_permission("dashboard:read")),
):
    return get_sandbox_capabilities()


@router_v2.post("/developer/run-python-backtest")
def run_python_sandbox_backtest(
    payload: PythonBacktestRequest,
    ctx: AuthContext = Depends(require_permission("python:execute")),
    db: Session = Depends(get_db),
):
    bars = fetch_historical_bars(
        db,
        provider_id=payload.provider_id,
        instrument_id=payload.instrument_id,
        timeframe=payload.timeframe,
        start_date=payload.start_date,
        end_date=payload.end_date,
    )
    df = bars_to_dataframe(bars)
    try:
        sandbox = execute_python_strategy_sandboxed(
            source_code=payload.source_code,
            df=df,
            params=payload.parameters,
        )
    except ValueError as exc:
        record_audit_log(
            db,
            workspace_id=ctx.workspace_id,
            actor_user_id=ctx.user.id,
            actor_role=ctx.role_id,
            action="developer:run_python_backtest",
            resource_type="python_sandbox",
            outcome="DENIED",
            details={"error": str(exc)[:200]},
        )
        db.commit()
        raise HTTPException(status_code=400, detail=str(exc))

    bench = None
    try:
        bench = fetch_historical_bars(
            db, "quantedge_sample", "NSE:NIFTY50", payload.timeframe, payload.start_date, payload.end_date
        )
    except Exception:
        bench = None

    exchange = payload.instrument_id.split(":")[0] if ":" in payload.instrument_id else "NSE"
    cfg = BacktestParameters(
        strategy_key="python_custom",
        params=payload.parameters,
        initial_capital=payload.initial_capital,
        exchange=exchange,
        include_validation=False,
    )
    sig_series = pd.Series(sandbox["signals"], index=df.index, dtype=int)
    result = run_backtest(bars, cfg, benchmark_bars=bench, precomputed_signals=sig_series)

    run_id = f"PYB-{uuid.uuid4().hex[:8].upper()}"
    db.add(
        BacktestRunModel(
            id=run_id,
            workspace_id=ctx.workspace_id,
            strategy_id="python-sandbox",
            strategy_name="Python SDK Sandbox Strategy",
            instrument_id=payload.instrument_id,
            symbol=bars[0].symbol if bars else payload.instrument_id,
            timeframe=payload.timeframe,
            data_provider=payload.provider_id,
            data_source_type=bars[0].data_source_type.value if bars else "SIMULATED",
            start_date=bars[0].timestamp.date().isoformat() if bars else "",
            end_date=bars[-1].timestamp.date().isoformat() if bars else "",
            initial_capital=Decimal(str(payload.initial_capital)),
            config={"instrument_id": payload.instrument_id, "provider_id": payload.provider_id, "parameters": payload.parameters},
            metrics=result["metrics"],
            validation={},
            warnings=result["warnings"],
            trades_count=result["metrics"].get("total_trades", 0),
        )
    )
    record_audit_log(
        db,
        workspace_id=ctx.workspace_id,
        actor_user_id=ctx.user.id,
        actor_role=ctx.role_id,
        action="developer:run_python_backtest",
        resource_type="backtest_run",
        resource_id=run_id,
        details={"runtime_ms": sandbox["runtime_ms"], "buy_signals": sandbox["buy_signals"], "sell_signals": sandbox["sell_signals"]},
    )
    db.commit()
    return {
        "run_id": run_id,
        "runtime_ms": sandbox["runtime_ms"],
        "isolation": sandbox["isolation"],
        "signal_summary": {"buy": sandbox["buy_signals"], "sell": sandbox["sell_signals"]},
        "logs": sandbox["logs"],
        "data_source_type": bars[0].data_source_type.value if bars else "SIMULATED",
        **result,
    }


@router_v2.post("/research/pairs-backtest")
def execute_pairs_backtest(
    payload: PairsBacktestRequest,
    _ctx: AuthContext = Depends(require_permission("backtest:run")),
    db: Session = Depends(get_db),
):
    bars_a = fetch_historical_bars(db, payload.provider_id, payload.symbol_a, "1d")
    bars_b = fetch_historical_bars(db, payload.provider_id, payload.symbol_b, "1d")
    try:
        res = run_pairs_backtest(
            bars_a=bars_a,
            bars_b=bars_b,
            initial_capital=payload.initial_capital,
            entry_z=payload.entry_z,
            exit_z=payload.exit_z,
            lookback=payload.lookback,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {
        "symbol_a": payload.symbol_a,
        "symbol_b": payload.symbol_b,
        "provider_id": payload.provider_id,
        "data_source_type": bars_a[0].data_source_type.value if bars_a else "SIMULATED",
        **res,
    }


# ---------------------- Workspace-Persisted Watchlists, Notes, Notifications & Settings ----------------------


class WatchlistCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    description: str = Field(default="")
    symbols: list[str] = Field(default_factory=list)


class WatchlistSymbolRequest(BaseModel):
    symbol: str = Field(..., min_length=2, max_length=48)


class ResearchNoteCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=160)
    summary: str = Field(default="")
    tags: list[str] = Field(default_factory=list)
    findings: list[str] = Field(default_factory=list)
    status: str = Field(default="in-progress")
    cells: int = Field(default=8, ge=1, le=200)


class NotificationPatchRequest(BaseModel):
    read: bool = True


class SettingsPatchRequest(BaseModel):
    preferences: dict | None = None
    integrations: dict | None = None


@router_v2.get("/watchlists")
def list_watchlists(
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    rows = list(
        db.scalars(
            select(WatchlistModel)
            .where(WatchlistModel.workspace_id == ctx.workspace_id)
            .order_by(WatchlistModel.created_at.asc())
        )
    )
    return {
        "watchlists": [
            {"id": w.id, "name": w.name, "description": w.description, "symbols": w.symbols}
            for w in rows
        ]
    }


@router_v2.post("/watchlists")
def create_watchlist(
    payload: WatchlistCreateRequest,
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    wl = WatchlistModel(
        id=f"wl-{uuid.uuid4().hex[:8]}",
        workspace_id=ctx.workspace_id,
        name=payload.name.strip(),
        description=payload.description.strip(),
        symbols=payload.symbols,
    )
    db.add(wl)
    db.commit()
    db.refresh(wl)
    return {"id": wl.id, "name": wl.name, "description": wl.description, "symbols": wl.symbols}


@router_v2.delete("/watchlists/{wl_id}")
def delete_watchlist(
    wl_id: str,
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    wl = db.get(WatchlistModel, wl_id)
    if wl is None or wl.workspace_id != ctx.workspace_id:
        raise HTTPException(status_code=404, detail="Watchlist not found.")
    db.delete(wl)
    db.commit()
    return {"id": wl_id, "deleted": True}


@router_v2.post("/watchlists/{wl_id}/symbols")
def add_watchlist_symbol(
    wl_id: str,
    payload: WatchlistSymbolRequest,
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    wl = db.get(WatchlistModel, wl_id)
    if wl is None or wl.workspace_id != ctx.workspace_id:
        raise HTTPException(status_code=404, detail="Watchlist not found.")
    syms = list(wl.symbols or [])
    sym = payload.symbol.strip()
    if sym not in syms:
        syms.append(sym)
        wl.symbols = syms
        db.commit()
        db.refresh(wl)
    return {"id": wl.id, "symbols": wl.symbols}


@router_v2.delete("/watchlists/{wl_id}/symbols/{symbol}")
def remove_watchlist_symbol(
    wl_id: str,
    symbol: str,
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    wl = db.get(WatchlistModel, wl_id)
    if wl is None or wl.workspace_id != ctx.workspace_id:
        raise HTTPException(status_code=404, detail="Watchlist not found.")
    wl.symbols = [s for s in (wl.symbols or []) if s != symbol]
    db.commit()
    db.refresh(wl)
    return {"id": wl.id, "symbols": wl.symbols}


@router_v2.get("/research/notes")
def list_research_notes(
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    rows = list(
        db.scalars(
            select(ResearchNoteModel)
            .where(ResearchNoteModel.workspace_id == ctx.workspace_id)
            .order_by(ResearchNoteModel.updated_at.desc())
        )
    )
    return {
        "notes": [
            {
                "id": n.id,
                "title": n.title,
                "summary": n.summary,
                "author": n.author,
                "status": n.status,
                "tags": n.tags,
                "findings": n.findings,
                "cells": n.cells,
                "updated_at": n.updated_at.isoformat() if n.updated_at else "",
            }
            for n in rows
        ]
    }


@router_v2.post("/research/notes")
def create_research_note(
    payload: ResearchNoteCreateRequest,
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    if not any(p in ctx.permissions for p in ("experiment:manage", "strategy:edit", "paper:order")):
        raise HTTPException(status_code=403, detail="Permission denied: cannot create research notes.")
    note = ResearchNoteModel(
        id=f"nb-{uuid.uuid4().hex[:8]}",
        workspace_id=ctx.workspace_id,
        title=payload.title.strip(),
        summary=payload.summary.strip(),
        author=ctx.user.display_name,
        status=payload.status,
        tags=payload.tags,
        findings=payload.findings or ["Initial hypothesis recorded."],
        cells=payload.cells,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return {
        "id": note.id,
        "title": note.title,
        "summary": note.summary,
        "author": note.author,
        "status": note.status,
        "tags": note.tags,
        "findings": note.findings,
        "cells": note.cells,
        "updated_at": note.updated_at.isoformat() if note.updated_at else "",
    }


@router_v2.delete("/research/notes/{note_id}")
def delete_research_note(
    note_id: str,
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    if not any(p in ctx.permissions for p in ("experiment:manage", "strategy:edit", "paper:order")):
        raise HTTPException(status_code=403, detail="Permission denied: cannot delete research notes.")
    note = db.get(ResearchNoteModel, note_id)
    if note is None or note.workspace_id != ctx.workspace_id:
        raise HTTPException(status_code=404, detail="Research note not found.")
    db.delete(note)
    db.commit()
    return {"id": note_id, "deleted": True}


@router_v2.get("/notifications")
def list_notifications(
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    rows = list(
        db.scalars(
            select(NotificationModel)
            .where(NotificationModel.workspace_id == ctx.workspace_id)
            .order_by(NotificationModel.created_at.desc())
            .limit(100)
        )
    )
    return {
        "notifications": [
            {
                "id": n.id,
                "category": n.category,
                "severity": n.severity,
                "title": n.title,
                "message": n.message,
                "href": n.href,
                "read": n.read,
                "timestamp": n.created_at.isoformat() if n.created_at else "",
            }
            for n in rows
        ],
        "unread_count": sum(1 for n in rows if not n.read),
    }


@router_v2.patch("/notifications/{notif_id}")
def patch_notification(
    notif_id: str,
    payload: NotificationPatchRequest,
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    n = db.get(NotificationModel, notif_id)
    if n is None or n.workspace_id != ctx.workspace_id:
        raise HTTPException(status_code=404, detail="Notification not found.")
    n.read = payload.read
    db.commit()
    return {"id": n.id, "read": n.read}


@router_v2.post("/notifications/mark-all-read")
def mark_all_notifications_read(
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    rows = list(
        db.scalars(
            select(NotificationModel).where(
                NotificationModel.workspace_id == ctx.workspace_id,
                NotificationModel.read.is_(False),
            )
        )
    )
    for n in rows:
        n.read = True
    db.commit()
    return {"marked_read": len(rows)}


@router_v2.delete("/notifications/{notif_id}")
def delete_notification(
    notif_id: str,
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    n = db.get(NotificationModel, notif_id)
    if n is None or n.workspace_id != ctx.workspace_id:
        raise HTTPException(status_code=404, detail="Notification not found.")
    db.delete(n)
    db.commit()
    return {"id": notif_id, "deleted": True}


@router_v2.get("/settings")
def get_workspace_settings(
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    row = db.get(WorkspaceSettingsModel, ctx.workspace_id)
    if row is None:
        return {"workspace_id": ctx.workspace_id, "preferences": {}, "integrations": {}}
    prefs = dict(row.preferences or {})
    if "baseCurrency" in prefs:
        prefs["baseCurrency"] = "INR"
    return {
        "workspace_id": row.workspace_id,
        "preferences": prefs,
        "integrations": row.integrations or {},
    }


@router_v2.patch("/settings")
def patch_workspace_settings(
    payload: SettingsPatchRequest,
    ctx: AuthContext = Depends(require_permission("dashboard:read")),
    db: Session = Depends(get_db),
):
    incoming_prefs = None
    if payload.preferences is not None:
        incoming_prefs = dict(payload.preferences)
        if "baseCurrency" in incoming_prefs:
            incoming_prefs["baseCurrency"] = "INR"

    row = db.get(WorkspaceSettingsModel, ctx.workspace_id)
    if row is None:
        row = WorkspaceSettingsModel(
            workspace_id=ctx.workspace_id,
            preferences=incoming_prefs or {},
            integrations=payload.integrations or {},
        )
        db.add(row)
    else:
        if incoming_prefs is not None:
            merged_p = dict(row.preferences or {})
            merged_p.update(incoming_prefs)
            if "baseCurrency" in merged_p:
                merged_p["baseCurrency"] = "INR"
            row.preferences = merged_p
        if payload.integrations is not None:
            merged_i = dict(row.integrations or {})
            merged_i.update(payload.integrations)
            row.integrations = merged_i
    db.commit()
    db.refresh(row)
    prefs = dict(row.preferences or {})
    if "baseCurrency" in prefs:
        prefs["baseCurrency"] = "INR"
    return {
        "workspace_id": row.workspace_id,
        "preferences": prefs,
        "integrations": row.integrations or {},
    }
