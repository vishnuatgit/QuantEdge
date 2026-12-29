# QuantEdge — Interaction & Error Prevention Guidelines

## Required Component States
Every interactive element accounts for: **Default**, **Hover**, **Focus (`:focus-visible`)**, **Active**, **Loading (`disabled` + spinner/label)**, **Success (toast/inline badge)**, **Warning (`role="alert"`)**, **Error (actionable message + recovery)**, **Disabled**, and **Empty (`EmptyState`)**.

## High-Impact Confirmation Policy (Nielsen Heuristic #5)
| Action | Safeguard |
| --- | --- |
| **Paper Order Submission** (`/execution`) | **Preview Simulated Paper Order** modal showing instrument, side, type, qty, limit price, account ID & risk limits before routing. |
| **Emergency Kill Switch** (`/execution`) | Confirmation dialog explaining that all new paper orders & strategy cycles halt immediately; emits Audit Log + Notification. |
| **Reset ₹10L Paper Account** (`/execution`) | Confirmation dialog warning that positions, orders, executions & ledger reset to `₹10,00,000.00`. |
| **Order Cancellation** (`/orders`) | RBAC-guarded (`paper:order`), instant blotter update + toast confirmation. |
| **Strategy Approval / Deployment** (`/strategies`) | Enforces strict lifecycle state machine (`draft → validated → backtested → approved → paper_trading → paused`) + server-side RBAC. |
| **Strategy Creation** (`/strategy-lab`) | Live R:R validation banner (`TP ≤ SL` warning) + Zod schema validation preserving form input on error. |

## Duplicate-Submission Prevention
- Async action buttons disable while `busy === true`.
- Paper orders support idempotency keys (`idempotency_key`) server-side inside `paper_engine.py`.

## Feedback & Peak-End Rule
- All mutating operations return concise `sonner` toasts confirming exact result (e.g., `Backtest BTR-... completed (18 trades)`, `Paper order ORD-... · FILLED`, `Saved Strategy Version v2`).
- Longer computations display explicit active labels (`Computing...`, `Running Sandbox...`, `Optimizing...`, `Routing...`).

## Motion Discipline
- Keep transitions subtle (`150ms` hover/color transitions, zero decorative bouncing/glows).
- Recharts disables entrance animations (`isAnimationActive={false}`) so financial charts render immediately (**Doherty Threshold < 400ms** perceived response).
- Respects `prefers-reduced-motion: reduce` globally.
