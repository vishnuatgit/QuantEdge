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
from app.execution.paper_engine import place_paper_order
from app.iam.rbac import (
    ALL_PERMISSIONS,
    AuthContext,
    record_audit_log,
    require_permission,
    resolve_auth_context,
)
from app.indicators.catalogue import ALGORITHM_CATALOGUE
from app.indicators.technical import pairs_zscore_spread
from app.market_data.registry import fetch_historical_bars
from app.models.entities import (
    AuditLogModel,
    LedgerEntryModel,
    PaperExecutionModel,
    PaperOrderModel,
    PaperPositionModel,
    RoleModel,
    StrategyModel,
    StrategyVersionModel,
    UserModel,
    WorkspaceMembershipModel,
    WorkspaceModel,
)
from app.strategies.catalogue import (
    PARAMETER_SCHEMAS,
    STRATEGY_MARKETPLACE,
    validate_python_strategy_code,
    validate_strategy_parameters,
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
    x_user_id: str = Header(default="usr-admin", alias="X-User-Id"),
    x_workspace_id: str = Header(default="ws-personal", alias="X-Workspace-Id"),
    db: Session = Depends(get_db),
):
    ctx = resolve_auth_context(db, x_user_id=x_user_id, x_workspace_id=x_workspace_id)
    return {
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
def list_strategy_versions(strategy_id: str, db: Session = Depends(get_db)):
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
    orders = [
        place_paper_order(
            db, "NSE:RELIANCE", "BUY", "MARKET", 40, strategy_id="stg-macd-momentum",
            idempotency_key=f"demo-seed-{account.id}-rel-buy", provider_id="quantedge_sample",
            account_id=account.id,
        ),
        place_paper_order(
            db, "NSE:HDFCBANK", "BUY", "MARKET", 60, strategy_id="stg-rsi-mean-reversion",
            idempotency_key=f"demo-seed-{account.id}-hdfc-buy", provider_id="quantedge_sample",
            account_id=account.id,
        ),
        place_paper_order(
            db, "NSE:RELIANCE", "SELL", "MARKET", 15, strategy_id="stg-macd-momentum",
            idempotency_key=f"demo-seed-{account.id}-rel-sell", provider_id="quantedge_sample",
            account_id=account.id,
        ),
    ]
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
        "account": compute_account_snapshot(db, account),
    }
