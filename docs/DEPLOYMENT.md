# QuantEdge — Deployment & Local Startup Guide

## 1. Local Development (No Docker Required)

### Backend (FastAPI + Python 3.11)
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
API docs: `http://localhost:8000/docs`  
Health check: `http://localhost:8000/api/v1/health`

### Frontend (Next.js + pnpm)
```bash
cd frontend
pnpm install
pnpm dev
```
Web app: `http://localhost:3000` (redirects to `/command-center`)

## 2. Containerized Stack (PostgreSQL/TimescaleDB + Redis + Backend + Frontend)
Copy `.env.example` to `.env`, configure any licensed provider credentials (optional), and run:
```bash
docker compose up --build
```

## 3. Security Checklist
- Never commit `.env` or real API credentials.
- Never expose provider keys via `NEXT_PUBLIC_*` variables.
- Keep `account_type=SIMULATED_PAPER` enforced; never connect live brokerage order-routing credentials.
