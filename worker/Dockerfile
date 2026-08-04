# =============================================================================
# WORKER DOCKERFILE
#
# IMPORTANT: The build context for this Dockerfile is the REPOSITORY ROOT,
# not the worker/ directory. This is because the worker imports code from
# pipeline/src/ at runtime via sys.path manipulation:
#
#   REPO_ROOT = /app
#   sys.path includes:
#     /app/worker/app      ← worker modules (worker_config, database, models…)
#     /app/pipeline/src    ← pipeline modules (config, ocr, extractor…)
#
# In docker-compose, set:
#   build:
#     context: .                    ← repo root
#     dockerfile: worker/Dockerfile ← this file
# =============================================================================


# =============================================================================
# STAGE 1 — builder
# Purpose: install ALL Python packages (worker + pipeline) in a fat image.
# System build tools (gcc, libpq-dev, libglib2.0-dev) are only needed here.
# =============================================================================
FROM python:3.11-slim AS builder

WORKDIR /build

# Build-time system libraries:
#   build-essential  → gcc + make (to compile psycopg, numpy, OpenCV C extensions)
#   libpq-dev        → PostgreSQL C headers (required by psycopg binary at compile time)
#   libglib2.0-dev   → GLib headers (required by OpenCV at compile time)
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       build-essential \
       libpq-dev \
       libglib2.0-dev \
    && rm -rf /var/lib/apt/lists/*

# ── Install pipeline dependencies ──────────────────────────────────────────
# pipeline/requirements.txt contains: pdf2image, Pillow, ollama, pytesseract,
# PyMuPDF, numpy, opencv-python-headless, pandas, openpyxl, requests, python-dotenv
COPY pipeline/requirements.txt /tmp/pipeline-requirements.txt
RUN pip install --upgrade pip \
    && pip install --no-cache-dir --prefix=/install -r /tmp/pipeline-requirements.txt

# ── Install worker-specific dependencies ───────────────────────────────────
# worker/requirements.txt contains: redis, sqlalchemy, psycopg, pydantic-settings,
# python-dotenv, pydantic — plus a "-r ../pipeline/requirements.txt" line that
# references the pipeline requirements using a relative path.
#
# That relative path does NOT work inside Docker, so we filter it out with grep
# and install the pipeline deps separately (already done above).
COPY worker/requirements.txt /tmp/worker-requirements.txt
RUN grep -v "^-r " /tmp/worker-requirements.txt \
    | pip install --no-cache-dir --prefix=/install -r /dev/stdin

# ── Install watchdog for auto-restart in development ───────────────────────
# watchdog provides the `watchmedo` CLI tool which restarts the worker process
# automatically when any .py file changes (used as the dev CMD in docker-compose).
RUN pip install --no-cache-dir --prefix=/install "watchdog>=4.0,<5.0"


# =============================================================================
# STAGE 2 — runtime
# Purpose: lean image with only what is needed to RUN the worker.
# No gcc, no build tools — only runtime system libraries.
# =============================================================================
FROM python:3.11-slim AS runtime

# PYTHONUNBUFFERED=1  → logs appear immediately in `docker logs` (no buffering).
# PYTHONDONTWRITEBYTECODE=1 → no .pyc files clutter the container filesystem.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# /app is the repository root inside the container.
# The directory layout mirrors the host:
#   /app/worker/   → worker source code
#   /app/pipeline/ → pipeline source code
WORKDIR /app

# Runtime system libraries:
#   libpq5           → PostgreSQL client library (psycopg runtime dependency)
#   libglib2.0-0     → GLib shared library (OpenCV runtime dependency)
#   libgl1           → OpenGL library (OpenCV runtime dependency)
#   tesseract-ocr    → OCR engine used by pytesseract
#   tesseract-ocr-fra → French language data pack for Tesseract
#   tesseract-ocr-ara → Arabic language data pack for Tesseract
#   poppler-utils    → provides pdftoppm, used by pdf2image to convert PDFs to images
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       libpq5 \
       libglib2.0-0 \
       libgl1 \
       tesseract-ocr \
       tesseract-ocr-fra \
       tesseract-ocr-ara \
       poppler-utils \
    && rm -rf /var/lib/apt/lists/*

# Non-root user for security.
RUN groupadd --system app \
    && useradd --system --gid app --no-create-home app

# Copy all compiled Python packages from the builder stage.
# This includes worker deps + pipeline deps + watchdog.
COPY --from=builder /install /usr/local

# Copy worker source code into /app/worker/
# worker/app/worker.py computes paths like this:
#   CURRENT_DIR = /app/worker/app       (location of worker.py)
#   REPO_ROOT   = /app                  (parent.parent of worker.py)
COPY worker/ /app/worker/

# Copy pipeline source code into /app/pipeline/
# pipeline/src/config.py computes:
#   BASE_DIR = /app/pipeline            (parent of config.py's parent)
#   DATA_DIR = /app/pipeline/data
# It also loads /app/pipeline/.env for OCR settings (OLLAMA_HOST, etc.)
COPY pipeline/ /app/pipeline/

# Create all directories the pipeline writes to at runtime.
# These are created here so the non-root user has write access.
# In production, some of these could be mounted as volumes instead.
RUN mkdir -p \
       /app/incoming \
       /app/pipeline/data/pdfs \
       /app/pipeline/data/images \
       /app/pipeline/data/texts \
       /app/pipeline/data/json \
       /app/pipeline/data/outputs \
       /app/pipeline/prompts \
    && chown -R app:app /app

USER app

# Run worker.py directly (not as a module) so that __file__ resolves correctly.
# worker.py uses __file__ to compute REPO_ROOT and sys.path:
#   CURRENT_DIR = Path(__file__).resolve().parent  → /app/worker/app
#   REPO_ROOT   = CURRENT_DIR.parent.parent        → /app
#   sys.path includes /app/worker/app + /app/pipeline/src
CMD ["python", "worker/app/worker.py"]
