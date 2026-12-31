# Stichfieber: one container for API, WebSocket and the built frontend (E-48).
# Built by Cloud Build (infra/cloudbuild.yaml); locally: docker build -t stichfieber .

# --- Stage 1: frontend -------------------------------------------------------
FROM node:24-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
# E-75: release tag for the pages, after npm ci so that its layer stays cached.
ARG RELEASE=lokal
RUN VITE_RELEASE="$RELEASE" npm run build

# --- Stage 2: server ---------------------------------------------------------
FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.14 /uv /usr/local/bin/uv
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev
COPY engine/ engine/
COPY server/ server/
COPY --from=web /web/dist web/dist

RUN useradd --system --uid 10001 stichfieber
USER stichfieber
ARG RELEASE=lokal
ENV PATH="/app/.venv/bin:$PATH" \
    STICHFIEBER_RELEASE="$RELEASE"

# Cloud Run sets PORT (8080). Proxy headers so that redirects keep https.
CMD exec uvicorn server.app:create_app --factory \
    --host 0.0.0.0 --port "${PORT:-8080}" \
    --proxy-headers --forwarded-allow-ips '*' --no-access-log
