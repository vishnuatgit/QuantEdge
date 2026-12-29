# QuantEdge — $0/Month Production Deployment Guide

Every component in this guide is **100% free and open-source** — zero paid SaaS auth, zero paid queue services, zero paid APM bills, and zero scraped exchange data.

> **New in `v2.1.0` — 1-Click Free Cloud HTTPS Blueprints (`render.yaml` + `frontend/vercel.json`)**
> 1. Deploy **Backend + PostgreSQL** via [Render.com](https://render.com) Blueprint (`render.yaml`) — auto-generates `JWT_SECRET_KEY`, runs `alembic upgrade head`, enables `APP_ENV=production`, `ALLOW_DEMO_HEADER_AUTH=false`, and `COOKIE_SECURE=true` (turns `LOCAL_HTTP` & `DEV_COMPAT` badges on `/settings` to **`ACTIVE`**).
> 2. Deploy **Frontend** on [Vercel](https://vercel.com) (`frontend/vercel.json`, Root Directory `frontend`) with `NEXT_PUBLIC_API_BASE_URL=https://<your-render-service>.onrender.com/api/v1` — WebSockets automatically upgrade to `wss://`.
> 3. Schedule daily EOD Bhavcopy ingestion (`18:30 IST`): `python scripts/ingest_eod_bhavcopy.py --dir /data/bhavcopies`.

---

## Pre-Flight: Generate Hardened Production Secrets

From the repository root:

```bash
python scripts/generate_prod_env.py --origin https://app.yourdomain.com
```

This creates `.env.production` (gitignored — never commit!) with:
- Cryptographically random `JWT_SECRET_KEY` (64 bytes URL-safe) and `POSTGRES_PASSWORD`.
- `APP_ENV=production`
- `ALLOW_DEMO_HEADER_AUTH=false` (blocks spoofed `X-User-Id` headers with HTTP `401`)
- `COOKIE_SECURE=true` (`HttpOnly`, `Secure`, `SameSite=Lax` refresh cookies)
- `CSRF_PROTECT_ORIGINS=true` (blocks cross-origin mutations with HTTP `403`)

FastAPI enforces these via `validate_production_safety()` at startup and refuses to boot if any production check fails.

---

## Option A — Self-Hosted Docker Compose + Free Cloudflare Tunnel ($0)

Ideal for running the full stack (PostgreSQL 16 + TimescaleDB OSS + Redis OSS + FastAPI + dedicated Paper Worker + Next.js) on your own machine or home server with automatic HTTPS and zero router port-forwarding:

```bash
python scripts/generate_prod_env.py --origin https://quantedge.yourdomain.com
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.production up -d --build
```

Then expose `http://localhost:3000` (and `/api/v1` proxy or API subdomain) over free HTTPS with `cloudflared`:

```bash
cloudflared tunnel --url http://localhost:3000
```

Both `backend.Dockerfile` and `frontend.Dockerfile` run as **non-root users** (`quantedge` UID `10001`, `node`) with built-in container `HEALTHCHECK` probes. In production Compose, `backend` sets `PAPER_WORKER_ENABLED=false` while the dedicated `quantedge-worker` service runs `python -m app.execution.worker_cli --interval 30`.

---

## Option B — Cloud Split ($0 Forever Tiers)

- **Frontend:** Deploy `frontend/` on **Vercel Hobby (free)** or **Cloudflare Pages (free)** with `NEXT_PUBLIC_API_BASE_URL=https://api.yourdomain.com/api/v1`.
- **Backend + DB + Redis + Worker:** Run `docker-compose.prod.yml` on an **Oracle Cloud Always Free ARM VM** (up to 4 OCPUs, 24 GB RAM) behind Caddy (free automatic Let's Encrypt TLS).

---

## Option C — Managed PaaS Free Tiers

- **Frontend:** Vercel Hobby (`frontend/`)
- **Database:** Neon or Supabase free PostgreSQL tier (`DATABASE_URL=postgresql+psycopg://...`)
  - Note: Migration `0002_timescaledb_hypertable` automatically falls back cleanly when TimescaleDB isn't enabled on plain PostgreSQL.
- **Backend:** Render or Koyeb free web service running:
  ```bash
  alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000
  ```

---

## Optional Free Monitoring Overlay (Prometheus OSS + Grafana OSS)

QuantEdge ships a zero-cost, pre-provisioned observability overlay scraping `/metrics`:

```bash
docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up -d
```

- **Prometheus UI:** `http://localhost:9090` (scrapes `backend:8000/metrics` every `15s`)
- **Grafana OSS UI:** `http://localhost:3001` (default `admin` / `quantedge-local`, override via `GRAFANA_ADMIN_PASSWORD`)
- Pre-provisioned dashboard: **QuantEdge API & Paper Worker Overview** (HTTP request rate by status class, 5xx errors, average latency, uptime, paper worker status & cycles).

---

## Production Launch Verification Checklist

- [ ] `GET /api/v1/health` returns `200`, `db_dialect: "postgresql"`, `schema_revision: "0002_timescaledb_hypertable"`, `app_env: "production"`.
- [ ] `GET /openapi.json` reports `info.version: "1.0.0"`.
- [ ] `GET /metrics` returns `200` (`text/plain; version=0.0.4`) with `quantedge_http_requests_total` and `quantedge_paper_worker_running`.
- [ ] Response headers include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `X-Request-Id`, and `X-Response-Time-Ms`.
- [ ] Unauthenticated request with spoofed `X-User-Id: usr-admin` returns **`HTTP 401`**.
- [ ] Cross-origin `POST /api/v1/auth/login` with untrusted `Origin` returns **`HTTP 403`**.
- [ ] `POST /api/v1/auth/login` with valid credentials sets `HttpOnly; Secure; SameSite=Lax` cookie.
- [ ] GitHub Actions CI (`.github/workflows/ci.yml`) is green (`backend-ci`, `frontend-ci`, 27-route `e2e-accessibility`, `docker-compose-validate`).
- [ ] All real exchange market data is imported legally via official NSE/BSE EOD Bhavcopy CSVs or authorized licensed vendor keys.
