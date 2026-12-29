# QuantEdge — Complete Live Demo Guide

All **25 dashboard pages**, **30/30 algorithms**, **14/14 marketplace strategies**, **isolated Python sandbox execution**, **2-leg pairs backtesting**, **analytical Black-Scholes options payoff modeling**, and **₹10,00,000 workspace-isolated paper trading** are live and connected to FastAPI.

## 1. Quick Startup

```powershell
# Terminal 1 — FastAPI Backend (http://localhost:8000)
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000

# Terminal 2 — Next.js Frontend (http://localhost:3000)
cd frontend
pnpm dev
```

Open **`http://localhost:3000`** (redirects to `/command-center`) and **`http://localhost:8000/docs`** (OpenAPI Swagger).

## 2. Six End-to-End Demo Journeys

- **Journey A — Beginner Trader:** Switch to **Beginner (`Visual`)** mode on `/command-center` → browse `/algorithms` (**30/30 Operational**) and `/marketplace` (**14/14 Operational**) → click **Clone to Library** or **Payoff & Greeks** (on Iron Condor / Covered Call / Bull Call Spread) → build rules in `/strategy-lab` (saves to FastAPI) → run `/backtesting` with **Use Real NSE Data (2016–2021)** or `15m`/`1h` intraday bars.
- **Journey B — Advanced Trader:** Switch to **Intermediate (`Hybrid`)** → open `/optimizer` → run **Walk-Forward 70/30 Optimizer** across any of the 11 equity/statistical strategies on Sample or Split-Adjusted Kaggle NSE data → inspect IS/OOS Robustness Score & Overfit Risk.
- **Journey C — Developer / Algo Engineer:** Open `/python-workspace` → edit Python SDK strategy (`pandas`, `numpy`, `math`) → click **Validate AST** (blocks `os`, `sys`, `eval`, etc.) → click **Run Sandboxed Backtest** (isolated subprocess, real metrics + equity curve + stdout logs) → **Save Version** and view saved version history.
- **Journey D — Quant Researcher:** Open `/research` → select any NSE pair (e.g. `NSE:HDFCBANK` / `NSE:ICICIBANK`) → click **Test & Backtest Pair** (computes OLS hedge ratio, Engle-Granger ADF t-stat, half-life, and full 2-leg market-neutral backtest equity curve) → save findings as workspace-persisted Research Notes.
- **Journey E — Paper Trading Operator:** Open `/execution` → inspect **₹10,00,000** account → click **Seed Demo Trades** or submit MARKET/LIMIT orders → click **Match Open Orders** to revalue & match pending orders → verify `/portfolio`, `/positions`, `/orders`, `/risk`, `/performance`, and `/notifications` all reflect the exact same live workspace ledger → test **Kill Switch** & confirmed **Reset ₹10L**.
- **Journey F — Workspace Admin:** Open `/admin/roles` → create a new workspace (auto-provisions its own isolated ₹10L paper account & watchlists) → invite members → switch persona to `Read-only Viewer` and confirm server-side `HTTP 403` enforcement + audit logs (`ALLOWED` / `DENIED`).
