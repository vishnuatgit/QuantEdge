# Multi-stage single-origin QuantEdge container (Nginx + Next.js + FastAPI + Alembic)
FROM node:22-bookworm-slim AS fe-builder

WORKDIR /fe
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@12.31.0 --activate

COPY frontend/package.json frontend/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY frontend/ ./
ENV NEXT_PUBLIC_API_BASE_URL=/api/v1
ENV NEXT_PUBLIC_WS_SAME_ORIGIN=true
RUN pnpm build

FROM python:3.11-slim-bookworm AS be-builder

WORKDIR /build
COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

FROM python:3.11-slim-bookworm AS runner

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PORT=8080

RUN apt-get update \
    && apt-get install -y --no-install-recommends nginx gettext-base libstdc++6 libatomic1 \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system quantedge \
    && useradd --system --gid quantedge --create-home --home-dir /app quantedge

COPY --from=fe-builder /usr/local/bin/node /usr/local/bin/node
COPY --from=be-builder /install /usr/local

WORKDIR /app
COPY --chown=quantedge:quantedge backend/ /app/backend/
COPY --chown=quantedge:quantedge --from=fe-builder /fe/.next /app/frontend/.next
COPY --chown=quantedge:quantedge --from=fe-builder /fe/public /app/frontend/public
COPY --chown=quantedge:quantedge --from=fe-builder /fe/node_modules /app/frontend/node_modules
COPY --chown=quantedge:quantedge --from=fe-builder /fe/package.json /app/frontend/package.json
COPY --chown=quantedge:quantedge --from=fe-builder /fe/next.config.ts /app/frontend/next.config.ts
COPY infrastructure/docker/nginx.conf.template /etc/quantedge/nginx.conf.template
COPY infrastructure/docker/start-unified.sh /app/start-unified.sh

RUN sed -i 's/\r$//' /app/start-unified.sh /etc/quantedge/nginx.conf.template \
    && chmod +x /app/start-unified.sh \
    && chown quantedge:quantedge /app/start-unified.sh

USER quantedge

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD python -c "import os, urllib.request; port = os.environ.get('PORT', '8080'); urllib.request.urlopen(f'http://127.0.0.1:{port}/api/v1/health')"

CMD ["/app/start-unified.sh"]
