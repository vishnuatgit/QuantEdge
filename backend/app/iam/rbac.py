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
from decimal import Decimal
from fastapi import Depends, Header, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.accounting.ledger import DEFAULT_ACCOUNT_ID, get_or_create_default_account
from app.core.database import get_db
from app.models.entities import (
    AuditLogModel,
    RoleModel,
    UserModel,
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

    for u in SEED_USERS:
        if db.get(UserModel, u["id"]) is None:
            db.add(UserModel(**u))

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

    db.commit()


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
    db.add(
        AuditLogModel(
            workspace_id=workspace_id,
            actor_user_id=actor_user_id,
            actor_role=actor_role,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            outcome=outcome,
            details=details or {},
        )
    )
    db.flush()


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


def require_permission(permission: str):
    """FastAPI dependency enforcing server-side RBAC for a specific permission."""

    def _checker(
        x_user_id: str = Header(default="usr-admin", alias="X-User-Id"),
        x_workspace_id: str = Header(default="ws-personal", alias="X-Workspace-Id"),
        db: Session = Depends(get_db),
    ) -> AuthContext:
        ctx = resolve_auth_context(db, x_user_id=x_user_id, x_workspace_id=x_workspace_id)
        assert_permission(db, ctx, permission)
        return ctx

    return _checker


def require_any_permission(*permissions: str):
    """FastAPI dependency enforcing that caller holds at least one of the listed permissions."""

    def _checker(
        x_user_id: str = Header(default="usr-admin", alias="X-User-Id"),
        x_workspace_id: str = Header(default="ws-personal", alias="X-Workspace-Id"),
        db: Session = Depends(get_db),
    ) -> AuthContext:
        ctx = resolve_auth_context(db, x_user_id=x_user_id, x_workspace_id=x_workspace_id)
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
