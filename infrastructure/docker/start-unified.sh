#!/usr/bin/env sh
set -eu

PORT="${PORT:-8080}"
export PORT

cd /app/backend
alembic upgrade head

uvicorn app.main:app \
  --host 127.0.0.1 \
  --port 8000 \
  --workers 1 \
  --proxy-headers \
  --forwarded-allow-ips="*" &
BACKEND_PID=$!

cleanup() {
  kill "$BACKEND_PID" 2>/dev/null || true
  if [ -n "${FRONTEND_PID:-}" ]; then
    kill "$FRONTEND_PID" 2>/dev/null || true
  fi
}
trap cleanup INT TERM EXIT

python - <<'PY'
import sys, time, urllib.request
for _ in range(60):
    try:
        with urllib.request.urlopen("http://127.0.0.1:8000/api/v1/health", timeout=2) as resp:
            if resp.status == 200:
                sys.exit(0)
    except Exception:
        time.sleep(0.5)
sys.exit("Backend did not become healthy in time")
PY

cd /app/frontend
NODE_OPTIONS="--max-old-space-size=256" node ./node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3000 &
FRONTEND_PID=$!

python - <<'PY'
import sys, time, urllib.request
for _ in range(60):
    try:
        with urllib.request.urlopen("http://127.0.0.1:3000/login", timeout=2) as resp:
            if resp.status == 200:
                sys.exit(0)
    except Exception:
        time.sleep(0.5)
sys.exit("Frontend did not become healthy in time")
PY

envsubst '${PORT}' < /etc/quantedge/nginx.conf.template > /tmp/nginx.conf
exec nginx -c /tmp/nginx.conf -g "daemon off;"
