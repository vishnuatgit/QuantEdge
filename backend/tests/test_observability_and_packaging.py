"""Observability & Packaging Verification Suite: Structured JSON logging, X-Request-Id tracing,
Prometheus /metrics exposition, non-root Dockerfiles, GitHub Actions CI & prod Compose."""

import json
import logging
from pathlib import Path
import yaml

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.accounting.ledger import get_or_create_default_account
from app.core.database import Base, get_db
from app.core.observability import JsonLogFormatter, normalize_metric_path
from app.core.security import reset_rate_limiter
from app.iam.rbac import seed_iam
from app.main import create_app
from app.market_data.registry import seed_instruments
from app.strategies.engine import seed_default_strategies

REPO_ROOT = Path(__file__).resolve().parents[2]


def test_observability_headers_and_prometheus_metrics():
    reset_rate_limiter()
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    with TestingSession() as db:
        seed_instruments(db)
        get_or_create_default_account(db)
        seed_default_strategies(db)
        seed_iam(db)

    app = create_app()

    def _override():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override
    with TestClient(app) as client:
        health = client.get("/api/v1/health")
        assert health.status_code == 200
        assert health.headers.get("x-request-id")
        assert float(health.headers.get("x-response-time-ms", "-1")) >= 0

        for path in ("/metrics", "/api/v1/metrics"):
            m = client.get(path)
            assert m.status_code == 200
            assert "text/plain" in m.headers.get("content-type", "")
            text = m.text
            assert "quantedge_uptime_seconds" in text
            assert "quantedge_http_requests_total" in text
            assert "quantedge_paper_worker_running" in text
            assert "quantedge_paper_worker_cycles_total" in text
    reset_rate_limiter()


def test_metric_path_normalization_and_json_log_formatter():
    assert normalize_metric_path("/api/v1/paper/orders/ORD-1A2B3C4D5E/cancel") == "/api/v1/paper/orders/{id}/cancel"
    assert normalize_metric_path("/api/v1/items/42/detail") == "/api/v1/items/{id}/detail"
    assert normalize_metric_path("/api/v1/health") == "/api/v1/health"

    record = logging.LogRecord(
        name="quantedge.access",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="GET /api/v1/health -> 200",
        args=(),
        exc_info=None,
    )
    record.request_id = "abc123"
    record.status_code = 200
    formatted = JsonLogFormatter().format(record)
    parsed = json.loads(formatted)
    assert parsed["level"] == "INFO"
    assert parsed["logger"] == "quantedge.access"
    assert parsed["request_id"] == "abc123"
    assert parsed["status_code"] == 200
    assert "timestamp" in parsed


def test_non_root_dockerfiles_ci_and_compose_yaml_validity():
    ci_path = REPO_ROOT / ".github" / "workflows" / "ci.yml"
    dev_compose_path = REPO_ROOT / "docker-compose.yml"
    prod_compose_path = REPO_ROOT / "docker-compose.prod.yml"
    be_df_path = REPO_ROOT / "infrastructure" / "docker" / "backend.Dockerfile"
    fe_df_path = REPO_ROOT / "infrastructure" / "docker" / "frontend.Dockerfile"

    ci_data = yaml.safe_load(ci_path.read_text(encoding="utf-8"))
    assert {"backend-ci", "frontend-ci", "e2e-accessibility", "docker-compose-validate"}.issubset(
        set(ci_data["jobs"].keys())
    )

    dev_data = yaml.safe_load(dev_compose_path.read_text(encoding="utf-8"))
    assert {"postgres", "redis", "backend", "frontend"}.issubset(set(dev_data["services"].keys()))

    prod_data = yaml.safe_load(prod_compose_path.read_text(encoding="utf-8"))
    assert {"postgres", "redis", "backend", "worker", "frontend"}.issubset(
        set(prod_data["services"].keys())
    )
    assert prod_data["services"]["backend"]["environment"]["PAPER_WORKER_ENABLED"] == "false"

    be_df = be_df_path.read_text(encoding="utf-8")
    fe_df = fe_df_path.read_text(encoding="utf-8")
    assert "USER quantedge" in be_df and "HEALTHCHECK" in be_df
    assert "USER node" in fe_df and "HEALTHCHECK" in fe_df
