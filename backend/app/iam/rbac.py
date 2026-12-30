"""
QuantEdge 2.0 Server-Side IAM, Multi-Workspace RBAC & Audit Logging.

Security principles:
  - Experience Mode (visual / hybrid / developer) is strictly independent of RBAC role.
  - Authorization is enforced server-side on protected endpoints via `require_permission(...)`.
  - A user may hold different roles across different workspaces.
  - Suspended users are blocked immediately at the authorization layer.
  - All governance and sensitive trading actions are written to `audit_logs`.
"""

from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
import hashlib
import json
from fastapi import Depends, Header, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.accounting.ledger import DEFAULT_ACCOUNT_ID, get_or_create_default_account
from app.core.config import get_settings
from app.core.database import get_db
from app.iam.auth import decode_access_token, hash_password
from app.models.entities import (
    ApiKeyModel,
    AuditLogModel,
    NotificationModel,
    ResearchNoteModel,
    RoleModel,
    UserModel,
    WatchlistModel,
    WorkspaceMembershipModel,
    WorkspaceModel,
)

ALL_PERMISSIONS: list[str] = [
    "dashboard:read",
    "market_data:read",
    "strategy:create",
    "strategy:edit",
    "strategy:approve",
    "python:execute",
    "backtest:run",
    "experiment:manage",
    "paper:deploy",
    "paper:order",
    "portfolio:read",
    "risk:config",
    "account:admin",
    "user:manage",
    "workspace:manage",
    "api:access",
    "audit:read",
]

SYSTEM_ROLES: list[dict] = [
    {
        "id": "super_admin",
        "name": "Platform Super Admin",
        "description": "Full platform governance across all workspaces, users, risk and audit logs.",
        "permissions": ALL_PERMISSIONS,
    },
    {
        "id": "workspace_owner",
        "name": "Workspace Owner",
        "description": "Full control over workspace settings, members, strategies, risk and paper accounts.",
        "permissions": ALL_PERMISSIONS,
    },
    {
        "id": "workspace_admin",
        "name": "Workspace Admin",
        "description": "Manages users, roles, audit logs, strategy approvals and risk guardrails.",
        "permissions": [
            "dashboard:read", "market_data:read", "strategy:create", "strategy:edit",
            "strategy:approve", "python:execute", "backtest:run", "experiment:manage", "paper:deploy",
            "paper:order", "portfolio:read", "risk:config", "account:admin",
            "user:manage", "workspace:manage", "api:access", "audit:read",
        ],
    },
    {
        "id": "quant_researcher",
        "name": "Quant Researcher",
        "description": "Builds and optimizes strategies, runs backtests, manages experiments and Python research.",
        "permissions": [
            "dashboard:read", "market_data:read", "strategy:create", "strategy:edit",
            "python:execute", "backtest:run", "experiment:manage", "portfolio:read", "api:access",
        ],
    },
    {
        "id": "developer",
        "name": "Developer / Algo Engineer",
        "description": "Develops Python SDK strategies, runs unit tests, backtests and accesses Developer APIs.",
        "permissions": [
            "dashboard:read", "market_data:read", "strategy:create", "strategy:edit",
            "python:execute", "backtest:run", "experiment:manage", "portfolio:read", "api:access",
        ],
    },
    {
        "id": "trader_operator",
        "name": "Trader / Operator",
        "description": "Deploys approved strategies, places simulated paper orders and monitors risk.",
        "permissions": [
            "dashboard:read", "market_data:read", "strategy:create", "strategy:edit",
            "backtest:run", "paper:deploy", "paper:order", "portfolio:read", "risk:config",
        ],
    },
    {
        "id": "analyst",
        "name": "Quantitative Analyst",
        "description": "Runs historical backtests, analyzes portfolio/risk attribution and reviews experiments.",
        "permissions": [
            "dashboard:read", "market_data:read", "backtest:run", "experiment:manage", "portfolio:read",
        ],
    },
    {
        "id": "viewer",
        "name": "Read-only Viewer",
        "description": "View-only access to dashboards, markets and portfolio summaries. Cannot trade or edit.",
        "permissions": ["dashboard:read", "market_data:read", "portfolio:read"],
    },
]

SEED_WORKSPACES: list[dict] = [
    {
        "id": "ws-personal",
        "name": "Personal Quant Workspace",
        "kind": "Personal",
        "description": "Default ₹10,00,000 personal simulated paper trading workspace.",
        "default_account_id": DEFAULT_ACCOUNT_ID,
    },
    {
        "id": "ws-research",
        "name": "India Alpha Research Lab",
        "kind": "Research",
        "description": "Multi-factor NSE/BSE research and walk-forward experiment workspace.",
        "default_account_id": "QE-PAPER-RES-002",
    },
    {
        "id": "ws-developer",
        "name": "Algo Engineering Sandbox",
        "kind": "Developer",
        "description": "Python SDK strategy development, AST validation and API integration workspace.",
        "default_account_id": "QE-PAPER-DEV-003",
    },
    {
        "id": "ws-team",
        "name": "Institutional Desk Team",
        "kind": "Team",
        "description": "Multi-role desk with RBAC approvals, risk governance and audit logging.",
        "default_account_id": "QE-PAPER-TEAM-004",
    },
]

SEED_USERS: list[dict] = [
    {
        "id": "usr-admin",
        "email": "vishnu@quantedge.demo",
        "display_name": "Vishnu J.",
        "persona": "Portfolio Manager / Workspace Admin",
        "default_mode": "hybrid",
        "is_super_admin": True,
    },
    {
        "id": "usr-beginner",
        "email": "aarav@quantedge.demo",
        "display_name": "Aarav Mehta",
        "persona": "Beginner / Retail Trader",
        "default_mode": "visual",
        "is_super_admin": False,
    },
    {
        "id": "usr-trader",
        "email": "priya@quantedge.demo",
        "display_name": "Priya Nair",
        "persona": "Advanced Trader",
        "default_mode": "hybrid",
        "is_super_admin": False,
    },
    {
        "id": "usr-developer",
        "email": "rohan@quantedge.demo",
        "display_name": "Rohan Kulkarni",
        "persona": "Developer / Algo Engineer",
        "default_mode": "developer",
        "is_super_admin": False,
    },
    {
        "id": "usr-quant",
        "email": "ananya@quantedge.demo",
        "display_name": "Ananya Rao",
        "persona": "Quantitative Researcher",
        "default_mode": "developer",
        "is_super_admin": False,
    },
    {
        "id": "usr-viewer",
        "email": "kiran@quantedge.demo",
        "display_name": "Kiran Sharma",
        "persona": "Read-only Stakeholder",
        "default_mode": "visual",
        "is_super_admin": False,
    },
]

# Demonstrates users holding different roles in different workspaces
SEED_MEMBERSHIPS: list[tuple[str, str, str]] = [
    ("ws-personal", "usr-admin", "workspace_owner"),
    ("ws-personal", "usr-beginner", "trader_operator"),
    ("ws-personal", "usr-trader", "trader_operator"),
    ("ws-personal", "usr-developer", "developer"),
    ("ws-personal", "usr-quant", "quant_researcher"),
    ("ws-personal", "usr-viewer", "viewer"),
    ("ws-research", "usr-admin", "workspace_owner"),
    ("ws-research", "usr-quant", "workspace_admin"),
    ("ws-research", "usr-developer", "developer"),
    ("ws-research", "usr-trader", "analyst"),
    ("ws-developer", "usr-admin", "workspace_owner"),
    ("ws-developer", "usr-developer", "workspace_admin"),
    ("ws-developer", "usr-quant", "quant_researcher"),
    ("ws-team", "usr-admin", "workspace_owner"),
    ("ws-team", "usr-trader", "trader_operator"),
    ("ws-team", "usr-quant", "quant_researcher"),
    ("ws-team", "usr-viewer", "viewer"),
]


@dataclass
class AuthContext:
    user: UserModel
    workspace_id: str
    role_id: str
    permissions: set[str]


def seed_iam(db: Session) -> None:
    """Idempotently seed system roles, workspaces, demo users and memberships."""
    for r in SYSTEM_ROLES:
        if db.get(RoleModel, r["id"]) is None:
            db.add(RoleModel(id=r["id"], name=r["name"], description=r["description"], is_system=True, permissions=r["permissions"]))

    for ws in SEED_WORKSPACES:
        if db.get(WorkspaceModel, ws["id"]) is None:
            db.add(WorkspaceModel(**ws))
            if ws["default_account_id"]:
                get_or_create_default_account(db, account_id=ws["default_account_id"])

    default_pw_hash = hash_password("QuantEdge@2026")
    for u in SEED_USERS:
        existing_u = db.get(UserModel, u["id"])
        if existing_u is None:
            db.add(UserModel(**u, password_hash=default_pw_hash))
        elif not existing_u.password_hash:
            existing_u.password_hash = default_pw_hash

    db.flush()
    for ws_id, usr_id, role_id in SEED_MEMBERSHIPS:
        exists = db.scalar(
            select(WorkspaceMembershipModel).where(
                WorkspaceMembershipModel.workspace_id == ws_id,
                WorkspaceMembershipModel.user_id == usr_id,
            )
        )
        if exists is None:
            db.add(WorkspaceMembershipModel(workspace_id=ws_id, user_id=usr_id, role_id=role_id, status="active"))

    # Seed default watchlists, research notes & notifications idempotently
    for ws in SEED_WORKSPACES:
        ws_id = ws["id"]
        if db.scalar(select(WatchlistModel.id).where(WatchlistModel.workspace_id == ws_id)) is None:
            db.add(
                WatchlistModel(
                    id=f"wl-{ws_id}-nifty",
                    workspace_id=ws_id,
                    name="NIFTY Core Focus",
                    description="Liquid NSE large-caps for systematic backtesting & paper execution",
                    symbols=["NSE:RELIANCE", "NSE:HDFCBANK", "NSE:ICICIBANK", "NSE:INFY", "NSE:TCS"],
                )
            )
            db.add(
                WatchlistModel(
                    id=f"wl-{ws_id}-bse",
                    workspace_id=ws_id,
                    name="Momentum & Indices",
                    description="High-beta leaders & Indian benchmark indices",
                    symbols=["NSE:BHARTIARTL", "NSE:LT", "NSE:BAJFINANCE", "NSE:NIFTY50", "BSE:SENSEX"],
                )
            )

    if db.scalar(select(ResearchNoteModel.id).where(ResearchNoteModel.workspace_id == "ws-personal")) is None:
        db.add_all(
            [
                ResearchNoteModel(
                    id="nb-india-pairs",
                    workspace_id="ws-personal",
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
                    id="nb-macd-walkforward",
                    workspace_id="ws-personal",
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
                ResearchNoteModel(
                    id="nb-options-vol",
                    workspace_id="ws-personal",
                    title="NIFTY Analytical Volatility Smile & Iron Condor Payoff",
                    summary="Black-Scholes Greeks sensitivity across 7D–30D expiries with illustrative OI distribution.",
                    author="Rohan Kulkarni",
                    status="in-progress",
                    tags=["options", "greeks", "black-scholes"],
                    findings=[
                        "Short-gamma Iron Condor benefits from positive daily Theta when spot stays within short wings.",
                        "Connect a licensed NSE F&O chain feed in backend/.env for live exchange option-chain quotes.",
                    ],
                    cells=9,
                ),
            ]
        )

    if db.scalar(select(NotificationModel.id).where(NotificationModel.workspace_id == "ws-personal")) is None:
        db.add_all(
            [
                NotificationModel(
                    id="ntf-data-kaggle",
                    workspace_id="ws-personal",
                    category="market",
                    severity="success",
                    title="Split-Adjusted NSE Dataset Ready",
                    message="19,770 verified daily bars (2016–2021) loaded from kaggle:rohanrao/nifty50-stock-market-data.",
                    href="/data-sources",
                    read=False,
                ),
                NotificationModel(
                    id="ntf-rbac-active",
                    workspace_id="ws-personal",
                    category="system",
                    severity="info",
                    title="Server-Side RBAC & Tenant Isolation Active",
                    message="All v1 and v2 API endpoints validate role permissions and isolate ₹10L workspace accounts.",
                    href="/admin/roles",
                    read=False,
                ),
                NotificationModel(
                    id="ntf-options-live",
                    workspace_id="ws-personal",
                    category="strategy",
                    severity="info",
                    title="All 14 Marketplace Strategies Operational",
                    message="Equity/statistical strategies run event-driven backtests; Options templates run analytical Black-Scholes payoffs.",
                    href="/marketplace",
                    read=False,
                ),
                NotificationModel(
                    id="ntf-risk-guardrail",
                    workspace_id="ws-personal",
                    category="risk",
                    severity="warning",
                    title="Pre-Trade Risk Defaults Armed",
                    message="₹10,000 daily loss limit, 70% max exposure, and 10 max open positions enforced on paper orders.",
                    href="/risk",
                    read=True,
                ),
            ]
        )

    db.commit()


def _compute_audit_hash(
    prev_hash: str,
    workspace_id: str,
    actor_user_id: str,
    action: str,
    resource_type: str,
    resource_id: str | None,
    outcome: str,
    payload: dict,
) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
    material = f"{prev_hash}|{workspace_id}|{actor_user_id}|{action}|{resource_type}|{resource_id or ''}|{outcome}|{canonical}"
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


def record_audit_log(
    db: Session,
    workspace_id: str,
    actor_user_id: str,
    actor_role: str,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    outcome: str = "ALLOWED",
    details: dict | None = None,
) -> None:
    payload = {k: v for k, v in (details or {}).items() if k not in {"_chain_prev", "_chain_hash"}}
    prev_row = db.scalar(
        select(AuditLogModel)
        .where(AuditLogModel.workspace_id == workspace_id)
        .order_by(AuditLogModel.id.desc())
        .limit(1)
    )
    prev_hash = (
        str((prev_row.details or {}).get("_chain_hash") or ("0" * 64))
        if prev_row is not None
        else "0" * 64
    )
    chain_hash = _compute_audit_hash(
        prev_hash, workspace_id, actor_user_id, action, resource_type, resource_id, outcome, payload
    )
    stored_details = {**payload, "_chain_prev": prev_hash, "_chain_hash": chain_hash}
    db.add(
        AuditLogModel(
            workspace_id=workspace_id,
            actor_user_id=actor_user_id,
            actor_role=actor_role,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            outcome=outcome,
            details=stored_details,
        )
    )
    db.flush()


def verify_audit_log_chain(db: Session, workspace_id: str) -> dict:
    """Verify SHA-256 tamper-evident hash chain across audit log rows for a workspace."""
    rows = list(
        db.scalars(
            select(AuditLogModel)
            .where(AuditLogModel.workspace_id == workspace_id)
            .order_by(AuditLogModel.id.asc())
        )
    )
    chained_count = 0
    prev_expected = "0" * 64
    first_broken_id: int | None = None
    latest_hash = "0" * 64

    for row in rows:
        det = row.details or {}
        stored_hash = det.get("_chain_hash")
        stored_prev = det.get("_chain_prev")
        if not stored_hash or not stored_prev:
            # Legacy pre-chain row; skip without breaking newer chain segments
            continue
        chained_count += 1
        payload = {k: v for k, v in det.items() if k not in {"_chain_prev", "_chain_hash"}}
        recomputed = _compute_audit_hash(
            stored_prev,
            row.workspace_id,
            row.actor_user_id,
            row.action,
            row.resource_type,
            row.resource_id,
            row.outcome,
            payload,
        )
        if chained_count > 1 and stored_prev != prev_expected:
            first_broken_id = row.id
            break
        if stored_hash != recomputed:
            first_broken_id = row.id
            break
        prev_expected = stored_hash
        latest_hash = stored_hash

    return {
        "workspace_id": workspace_id,
        "total_entries": len(rows),
        "chained_entries": chained_count,
        "intact": first_broken_id is None,
        "first_broken_id": first_broken_id,
        "latest_hash": latest_hash,
    }


def resolve_auth_context(
    db: Session,
    x_user_id: str = "usr-admin",
    x_workspace_id: str = "ws-personal",
) -> AuthContext:
    user = db.get(UserModel, x_user_id)
    if user is None:
        raise HTTPException(status_code=401, detail=f"Unknown user '{x_user_id}'.")
    if user.is_suspended:
        raise HTTPException(status_code=403, detail=f"User '{user.display_name}' is suspended.")

    if user.is_super_admin:
        return AuthContext(
            user=user,
            workspace_id=x_workspace_id,
            role_id="super_admin",
            permissions=set(ALL_PERMISSIONS),
        )

    membership = db.scalar(
        select(WorkspaceMembershipModel).where(
            WorkspaceMembershipModel.workspace_id == x_workspace_id,
            WorkspaceMembershipModel.user_id == user.id,
        )
    )
    if membership is None or membership.status != "active":
        raise HTTPException(
            status_code=403,
            detail=f"User '{user.display_name}' is not an active member of workspace '{x_workspace_id}'.",
        )

    role = db.get(RoleModel, membership.role_id)
    perms = set(role.permissions) if role else set()
    return AuthContext(user=user, workspace_id=x_workspace_id, role_id=membership.role_id, permissions=perms)


def assert_permission(db: Session, ctx: AuthContext, permission: str) -> None:
    """Check a permission dynamically inside an endpoint handler; audit-logs and raises 403 if missing."""
    if permission not in ctx.permissions:
        record_audit_log(
            db,
            workspace_id=ctx.workspace_id,
            actor_user_id=ctx.user.id,
            actor_role=ctx.role_id,
            action=f"denied:{permission}",
            resource_type="rbac",
            outcome="DENIED",
            details={"required_permission": permission},
        )
        db.commit()
        raise HTTPException(
            status_code=403,
            detail=f"Permission denied: role '{ctx.role_id}' lacks '{permission}' in workspace '{ctx.workspace_id}'.",
        )


def _hash_api_key(raw_key: str) -> str:
    return hashlib.sha256(raw_key.strip().encode("utf-8")).hexdigest()


def _resolve_api_key_auth(db: Session, raw_key: str) -> AuthContext:
    digest = _hash_api_key(raw_key)
    key_row = db.scalar(select(ApiKeyModel).where(ApiKeyModel.key_hash == digest))
    if key_row is None or key_row.revoked:
        raise HTTPException(status_code=401, detail="Invalid or revoked API key.")
    now_utc = datetime.now(timezone.utc)
    if key_row.expires_at is not None:
        exp = key_row.expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp <= now_utc:
            raise HTTPException(status_code=401, detail="API key has expired.")

    owner_ctx = resolve_auth_context(
        db,
        x_user_id=key_row.user_id,
        x_workspace_id=key_row.workspace_id,
    )
    requested_scopes = {str(s) for s in (key_row.scopes or [])}
    effective_perms = owner_ctx.permissions & requested_scopes
    key_row.last_used_at = now_utc
    db.flush()
    return AuthContext(
        user=owner_ctx.user,
        workspace_id=owner_ctx.workspace_id,
        role_id=owner_ctx.role_id,
        permissions=effective_perms,
    )


def resolve_request_auth(
    db: Session,
    authorization: str | None = None,
    x_api_key: str | None = None,
    x_user_id: str | None = None,
    x_workspace_id: str | None = None,
) -> tuple[AuthContext, str]:
    """
    Resolve caller identity from:
      1. `Authorization: Bearer <jwt>` (always preferred & verified strictly), OR
      2. `X-API-Key: qe_live_...` (SHA-256 hashed, least-privilege scoped key), OR
      3. `X-User-Id` header ONLY when `ALLOW_DEMO_HEADER_AUTH=true`.
    Returns `(AuthContext, auth_mode)` where `auth_mode` is `"jwt"`, `"api_key"`, or `"demo_header"`.
    """
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
        payload = decode_access_token(token)
        uid = str(payload["sub"])
        wid = x_workspace_id or str(payload.get("wid") or "ws-personal")
        return resolve_auth_context(db, x_user_id=uid, x_workspace_id=wid), "jwt"

    if x_api_key and x_api_key.strip():
        return _resolve_api_key_auth(db, x_api_key), "api_key"

    settings = get_settings()
    if not settings.allow_demo_header_auth:
        raise HTTPException(
            status_code=401,
            detail="Authentication required: provide a valid Authorization Bearer JWT or X-API-Key.",
        )
    return (
        resolve_auth_context(
            db,
            x_user_id=x_user_id or "usr-admin",
            x_workspace_id=x_workspace_id or "ws-personal",
        ),
        "demo_header",
    )


def require_permission(permission: str):
    """FastAPI dependency enforcing server-side RBAC for a specific permission."""

    def _checker(
        authorization: str | None = Header(default=None, alias="Authorization"),
        x_api_key: str | None = Header(default=None, alias="X-API-Key"),
        x_user_id: str | None = Header(default=None, alias="X-User-Id"),
        x_workspace_id: str | None = Header(default=None, alias="X-Workspace-Id"),
        db: Session = Depends(get_db),
    ) -> AuthContext:
        ctx, _mode = resolve_request_auth(
            db,
            authorization=authorization,
            x_api_key=x_api_key,
            x_user_id=x_user_id,
            x_workspace_id=x_workspace_id,
        )
        assert_permission(db, ctx, permission)
        return ctx

    return _checker


def require_any_permission(*permissions: str):
    """FastAPI dependency enforcing that caller holds at least one of the listed permissions."""

    def _checker(
        authorization: str | None = Header(default=None, alias="Authorization"),
        x_api_key: str | None = Header(default=None, alias="X-API-Key"),
        x_user_id: str | None = Header(default=None, alias="X-User-Id"),
        x_workspace_id: str | None = Header(default=None, alias="X-Workspace-Id"),
        db: Session = Depends(get_db),
    ) -> AuthContext:
        ctx, _mode = resolve_request_auth(
            db,
            authorization=authorization,
            x_api_key=x_api_key,
            x_user_id=x_user_id,
            x_workspace_id=x_workspace_id,
        )
        if not any(p in ctx.permissions for p in permissions):
            record_audit_log(
                db,
                workspace_id=ctx.workspace_id,
                actor_user_id=ctx.user.id,
                actor_role=ctx.role_id,
                action=f"denied:any({','.join(permissions)})",
                resource_type="rbac",
                outcome="DENIED",
                details={"required_any_of": list(permissions)},
            )
            db.commit()
            raise HTTPException(
                status_code=403,
                detail=f"Permission denied: role '{ctx.role_id}' lacks any of {list(permissions)} in workspace '{ctx.workspace_id}'.",
            )
        return ctx

    return _checker
