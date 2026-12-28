# QuantEdge 2.0 — RBAC Permission Matrix

Enforced **server-side** via `require_permission(...)` (`backend/app/iam/rbac.py`) using `X-User-Id` and `X-Workspace-Id` headers. Frontend sidebar visibility mirrors permissions for UX, never as a security boundary.

| Role ID | Dashboard / Market | Strategy Create/Edit | Strategy Approve | Python Execute | Backtest & Optimize | Paper Deploy / Order | Risk Config | Users / Workspaces / Audit |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `super_admin` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `workspace_owner` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `workspace_admin` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `quant_researcher` | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `developer` | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `trader_operator` | ✅ | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ |
| `analyst` | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| `viewer` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

All `ALLOWED` and `DENIED` governance actions are logged to the immutable `audit_logs` table.
