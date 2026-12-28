# QuantEdge 2.0 — User Personas & Seeded Demo Accounts

| Persona | Seeded User ID | Default Experience Mode | Workspace Role (`ws-personal`) | Primary Journeys |
| --- | --- | --- | --- | --- |
| Portfolio Manager / Admin | `usr-admin` | `hybrid` | `super_admin` / `workspace_owner` | Multi-workspace admin, RBAC, audit logs, risk limits, kill switch |
| Beginner / Retail Trader | `usr-beginner` | `visual` | `trader_operator` | Clone marketplace template, visual rule builder, guided backtest |
| Advanced Trader | `usr-trader` | `hybrid` | `trader_operator` (`analyst` in `ws-research`) | Walk-forward parameter optimization, multi-asset portfolio simulation |
| Developer / Algo Engineer | `usr-developer` | `developer` | `developer` (`workspace_admin` in `ws-developer`) | Python SDK editor, AST validator, strategy versioning, API Explorer |
| Quantitative Researcher | `usr-quant` | `developer` | `quant_researcher` (`workspace_admin` in `ws-research`) | CSV import, pairs OLS/Z-score research, experiment tracking |
| Read-only Stakeholder | `usr-viewer` | `visual` | `viewer` | View dashboards & portfolio summaries; blocked server-side from trading/admin |
