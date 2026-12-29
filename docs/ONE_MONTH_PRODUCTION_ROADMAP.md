# QuantEdge — 1-Month Production Implementation Roadmap

Now that the **complete end-to-end demo model** is operational (all 25 UI pages, 30/30 algorithms, 14/14 strategies, subprocess Python sandbox, workspace-isolated ₹10L paper accounts, split-adjusted Kaggle NSE data), this 4-week roadmap transitions QuantEdge from a local full-stack demo into a hardened cloud deployment.

---

## Week 1 — Real Auth, Security Hardening & PostgreSQL/TimescaleDB Migration
- Replace demo header-based `X-User-Id` switcher with **JWT / OAuth2 + Argon2 password hashing + HTTP-only refresh cookies**.
- Enforce CSRF protection, rate limiting, and secret rotation via environment vault.
- Bring up `docker-compose.yml` with **PostgreSQL + TimescaleDB** (hypertable on `historical_candles`), run Alembic migrations (replacing SQLite auto-ALTER), and verify multi-tenant row isolation under concurrent writes.
- Replace analytical/default seeds with clean tenant onboarding wizards.

## Week 2 — Licensed Real-Time Indian Market Data & Corporate Actions Pipeline
- Procure authorized commercial feed credentials (e.g., **TrueData**, **NSE authorized vendor**, or **BSE market data**).
- Implement WebSocket ingestion worker normalizing live ticks into `1m`/`5m`/`15m`/`1h`/`1d` OHLCV bars with stale-feed alerts, exchange holiday calendars (`Asia/Kolkata`), and circuit-band metadata.
- Automate corporate action adjustment (splits, bonuses, dividends) from exchange feeds so historical indicators stay continuously accurate.
- Connect licensed live F&O option chain + real-time OI/IV feed (replacing `ANALYTICAL_BLACK_SCHOLES` illustrative OI with live market quotes).

## Week 3 — Continuous Execution Workers, Containerized Python Sandbox & Brokerage Sandbox
- Deploy **Redis + Celery / Arq background workers** to continuously mark positions to market, match open `LIMIT`/`STOP`/`STOP_LIMIT` orders on live ticks, and run deployed strategy evaluation schedules.
- Move user-submitted Python strategy execution from local subprocess (`-I`) to **ephemeral containerized workers** (Docker / gVisor / Firecracker with strict CPU, memory, PID, filesystem, and egress-network isolation).
- Build read-only portfolio import / official broker sandbox adapters (explicitly keeping live-money order placement behind regulatory/SEBI algo-approval gates).

## Week 4 — Automated QA, Observability, Performance & Launch Readiness
- Add **Playwright E2E tests** covering Journeys A–F plus Vitest component tests in GitHub Actions CI.
- Add structured JSON logging, Prometheus/Grafana latency & error dashboards, Sentry error tracking, and automated daily DB backups + ledger reconciliation alerts.
- Conduct security review (OWASP API Top 10, tenant-isolation pen-testing, RBAC matrix audit) and complete compliance/disclaimer review before beta user onboarding.
