# =============================================================================
# STAGE 1 — builder
# Purpose: install Python packages in a fat image with build tools.
# =============================================================================
FROM python:3.11-slim AS builder

WORKDIR /build

# build-essential → gcc and make, needed to compile the psycopg binary
# libpq-dev       → PostgreSQL C headers required by psycopg at compile time
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       build-essential \
       libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .

# Install all packages into /install (isolated prefix).
# Copying /install to /usr/local in the runtime stage makes them importable.
RUN pip install --upgrade pip \
    && pip install --no-cache-dir --prefix=/install -r requirements.txt


# =============================================================================
# STAGE 2 — runtime
# Purpose: lean image with only runtime dependencies.
# =============================================================================
FROM python:3.11-slim AS runtime

# PYTHONUNBUFFERED=1 → logs appear immediately in docker logs (no buffering).
# PYTHONDONTWRITEBYTECODE=1 → no .pyc clutter in the container filesystem.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# /app is the project root. The watcher package lives at /app/watcher/
# so Python can find it with: python -m watcher.main
WORKDIR /app

# Only the PostgreSQL runtime shared library is needed at runtime.
# libpq5 is required by psycopg to connect to PostgreSQL.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libpq5 \
    && rm -rf /var/lib/apt/lists/*

# Non-root user for security (same reasoning as the backend Dockerfile).
RUN groupadd --system app \
    && useradd --system --gid app --no-create-home app

# Copy compiled Python packages from the builder stage.
COPY --from=builder /install /usr/local

# Copy the watcher package source into /app/watcher/
# The watcher directory becomes a Python package at /app/watcher/
# with relative imports (from .config import ...) working correctly.
#
# NOTE: In development, docker-compose bind-mounts the host watcher/
# directory over /app/watcher/ so code changes are reflected live.
COPY . /app/watcher/

# Create the incoming folder that will be mounted as a shared volume.
# Both watcher and worker use this path:
#   watcher → detects new PDFs here, stores absolute path in DB
#   worker  → reads PDFs from the path stored in DB
# The WATCH_FOLDER env var (set in docker-compose) points here.
RUN mkdir -p /app/incoming \
    && chown -R app:app /app

USER app

# python -m watcher.main executes watcher/main.py as part of the watcher package.
# Using -m (module mode) instead of running the file directly ensures that
# Python sets __package__ = "watcher", making relative imports work correctly:
#   from .config import load_settings  ← works because __package__ is set
CMD ["python", "-m", "watcher.main"]
