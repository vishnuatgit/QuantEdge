# Isolated non-root Python strategy sandbox image (contains only numpy & pandas)
# Build locally for container-isolated execution:
#   docker build -f infrastructure/docker/sandbox.Dockerfile -t quantedge-sandbox:latest .
FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    OPENBLAS_NUM_THREADS=1 \
    OMP_NUM_THREADS=1 \
    MKL_NUM_THREADS=1

RUN pip install --no-cache-dir "numpy>=1.26.4" "pandas>=2.2.3"

USER 65534:65534
