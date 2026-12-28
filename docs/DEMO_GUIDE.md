# QuantEdge — Live Demo Guide

## 1. Quick Startup (Fresh Clone)

```powershell
# Terminal 1 — FastAPI Backend (port 8000)
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Terminal 2 — Next.js Frontend (port 3000)
cd frontend
pnpm install
pnpm dev
```

Open **`http://localhost:3000`** (redirects to `/command-center`) and **`http://localhost:8000/docs`** (OpenAPI Swagger).

## 2. Seeded Demo Personas (Top-Right Role Switcher)

| Persona | User ID | Experience Mode | Role (`ws-personal`) |
| --- | --- | --- | --- |
| Portfolio Manager / Admin | `usr-admin` | `hybrid` | `super_admin` |
| Beginner Trader | `usr-beginner` | `visual` | `trader_operator` |
| Advanced Trader | `usr-trader` | `hybrid` | `trader_operator` |
| Developer / Algo Engineer | `usr-developer` | `developer` | `developer` |
| Quantitative Researcher | `usr-quant` | `developer` | `quant_researcher` |
| Read-only Viewer | `usr-viewer` | `visual` | `viewer` |

## 3. Six End-to-End Demo Journeys

- **Journey A (Beginner Trader):** Switch Experience Mode to `Visual` → open `/algorithms` or `/marketplace` → click **Clone to My Library** on *EMA Crossover* or *RSI Mean Reversion* → build/review rules in `/strategy-lab` → run backtest in `/backtesting`.
- **Journey B (Advanced Trader):** Switch Experience Mode to `Hybrid` → open `/optimizer` → run **Walk-Forward 70/30 Optimizer** on `MACD Momentum` → compare IS vs OOS Robustness Score and Overfitting Risk.
- **Journey C (Developer):** Switch Persona to `Rohan Kulkarni (Developer)` → open `/python-workspace` → test AST security validation (try `import os` to see it blocked, then validate clean SDK code) → click **Save Version**.
- **Journey D (Quant Researcher):** Open `/data-sources` to upload a validated OHLCV CSV → inspect `/experiments` to compare persisted runs → query `GET /api/v1/research/pairs-analysis` in `/developer-api`.
- **Journey E (Paper Trading Operator):** Open `/execution` → inspect the **₹10,00,000.00** paper account → click **Seed Demo Trades** or submit a simulated BUY/SELL order → verify `RECONCILED` ledger → toggle **Kill Switch** to watch new orders get rejected → click **Reset ₹10L** (with confirmation dialog) to restore ₹10,00,000.00 cleanly.
- **Journey F (Workspace Administrator):** Open `/admin/roles` → create a new isolated workspace (auto-provisions its own ₹10L paper account) → invite a member with a role → switch persona to `Kiran Sharma (Read-only Viewer)` and verify restricted routes disappear and backend returns `HTTP 403` → inspect `DENIED` and `ALLOWED` entries in **Audit Logs**.
