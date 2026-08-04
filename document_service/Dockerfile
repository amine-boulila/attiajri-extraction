# =============================================================================
# STAGE 1 — builder
# Purpose: compile C extensions and install Python packages.
# We use a fat image here (with gcc, libpq-dev) that we will NOT ship.
# Only the compiled .so files and pure Python packages are copied to stage 2.
# =============================================================================
FROM python:3.11-slim AS builder

WORKDIR /build

# Install build-time system libraries:
#   build-essential  → gcc, make (needed to compile psycopg binary extension)
#   libpq-dev        → PostgreSQL C header files (required by psycopg at compile time)
# --no-install-recommends keeps the layer small by skipping optional packages.
# rm -rf /var/lib/apt/lists/* removes the apt cache — it is not needed after install.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       build-essential \
       libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements before source code for Docker layer caching.
# pip install only re-runs when requirements.txt changes.
COPY requirements.txt .

# --prefix=/install puts all packages under /install instead of the system Python.
# This makes it trivial to copy just the packages to the runtime stage with
# COPY --from=builder /install /usr/local
RUN pip install --upgrade pip \
    && pip install --no-cache-dir --prefix=/install -r requirements.txt


# =============================================================================
# STAGE 2 — runtime
# Purpose: the lean production-ready image.
# It contains only what is needed to RUN the application, not to build it.
# No gcc, no build-essential, no apt caches — significantly smaller image.
# =============================================================================
FROM python:3.11-slim AS runtime

# PYTHONDONTWRITEBYTECODE=1 → prevents Python from writing .pyc files to disk.
#   Keeps the container filesystem clean.
# PYTHONUNBUFFERED=1 → forces Python stdout/stderr to be unbuffered.
#   Critical for Docker: ensures logs appear in real time (not held in a buffer).
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Install only the runtime PostgreSQL shared library.
# libpq5 is the PostgreSQL client library needed by psycopg at runtime.
# We do NOT need the -dev headers or gcc here.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libpq5 \
    && rm -rf /var/lib/apt/lists/*

# Create a non-root system user for security.
# Running as root inside a container is a security risk:
# if the process is compromised, the attacker has root on the host too.
# --system       → no login shell, no home directory
# --gid app      → assign to the app group
# --no-create-home → no /home/app created
RUN groupadd --system app \
    && useradd --system --gid app --no-create-home app

# Copy the compiled Python packages from the builder stage.
# /install was the --prefix in pip install, which mirrors /usr/local structure.
# Copying it to /usr/local makes all packages importable by Python.
COPY --from=builder /install /usr/local

# Copy the application source code.
# In development, docker-compose bind-mounts the source over this,
# so local changes are reflected immediately without rebuilding the image.
COPY . .

# Ensure the non-root user owns all application files.
# Must be done before USER app, because chown requires root privileges.
RUN chown -R app:app /app

# Switch to the non-root user for all subsequent instructions and at runtime.
USER app

# Document the port this service listens on (informational only).
EXPOSE 8001

# --reload tells uvicorn to watch for Python file changes and restart.
# This works because docker-compose bind-mounts the source code,
# so edits on your host trigger an automatic reload inside the container.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8001", "--reload"]
