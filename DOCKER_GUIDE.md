# 🐳 Docker Deployment & Operations Guide

This guide explains how to containerize, build, run, and manage the **Attijari AI Mortgage Document Processing Pipeline**.

---

## 🏗️ System Architecture

```text
                     Browser / Client
                            │
                      http://localhost:3000
                            │
                            ▼
               ┌─────────────────────────┐
               │        Frontend         │
               │     Vite + Express      │
               └────────────┬────────────┘
                            │ /api & /ws proxy
                            ▼
               ┌─────────────────────────┐
               │    Backend (API)        │
               │   document_service      │
               │    FastAPI (8001)       │
               └────────────┬────────────┘
                            │
       ┌────────────────────┼────────────────────┐
       │ LISTEN/NOTIFY      │ REST / SQL         │
       ▼                    ▼                    ▼
┌──────────────┐   ┌─────────────────┐  ┌─────────────────┐
│   PostgreSQL │   │  Watcher Service│  │  Worker Service │
│   (5432)     │◄──┤  (Watchdog)     │  │  (OCR + Ollama) │
└──────────────┘   └────────┬────────┘  └────────┬────────┘
                            │                    │
                            │ RPUSH              │ BLPOP
                            ▼                    │
                   ┌─────────────────┐           │
                   │   Redis Queue   │◄──────────┘
                   │     (6379)      │
                   └─────────────────┘
                                                 │
                                                 │ http://host.docker.internal:11434
                                                 ▼
                                        ┌─────────────────┐
                                        │  Local Ollama   │
                                        │ (Runs on Host)  │
                                        └─────────────────┘
```

---

## ⚡ Prerequisites

1. **Docker Desktop** (or Docker Engine + Docker Compose v2) installed and running.
2. **Local Ollama** installed on your host machine running your model (e.g. `qwen3-attijari-v5`).
   > ⚠️ **Important for Windows Users:** Make sure Ollama accepts connections from containers. Set the environment variable `OLLAMA_HOST=0.0.0.0` on your Windows system before launching Ollama if needed.

---

## 🚀 Step-by-Step Launch Instructions

### 1. Environment Configuration
Copy `.env` template or ensure `.env` exists in the repository root:

```powershell
# Default root configuration (.env)
POSTGRES_USER=postgres
POSTGRES_PASSWORD=password
POSTGRES_DB=attijari_docs
POSTGRES_PORT=5432
REDIS_PORT=6379
REDIS_QUEUE_NAME=document_processing
OLLAMA_MODEL=qwen3-attijari-v5
LOG_LEVEL=INFO
```

---

### 2. Build Docker Images
Build all 6 services (`postgres`, `redis`, `backend`, `watcher`, `worker`, `frontend`):

```bash
docker compose build
```

---

### 2b. Push Images to Docker Hub

To push your custom-built images (`backend`, `watcher`, `worker`, `frontend`) to Docker Hub:

1. **Set your Docker Hub username in `.env`**:
   ```env
   DOCKER_HUB_USER=your_dockerhub_username
   IMAGE_TAG=latest
   ```

2. **Authenticate with Docker Hub**:
   ```bash
   docker login
   ```

3. **Build & Tag Images**:
   ```bash
   docker compose build
   ```
   This generates the following images:
   * `your_dockerhub_username/attijari-backend:latest`
   * `your_dockerhub_username/attijari-watcher:latest`
   * `your_dockerhub_username/attijari-worker:latest`
   * `your_dockerhub_username/attijari-frontend:latest`

4. **Push Images to Docker Hub**:
   ```bash
   docker compose push
   ```
   Or push individual images:
   ```bash
   docker push your_dockerhub_username/attijari-backend:latest
   docker push your_dockerhub_username/attijari-watcher:latest
   docker push your_dockerhub_username/attijari-worker:latest
   docker push your_dockerhub_username/attijari-frontend:latest
   ```


---

### 3. Initialize Database Schema (First Run Only)
Start the PostgreSQL container and run the Alembic database migrations:

```bash
# Start PostgreSQL
docker compose up -d postgres

# Run Alembic migrations to create tables
docker compose run --rm backend alembic upgrade head
```

---

### 4. Start the Entire Application Stack
Start all services in detached mode:

```bash
docker compose up -d
```

Check the health status of all containers:
```bash
docker compose ps
```

---

## 📥 How to Process Documents

Simply drop your mortgage PDF files into the local directory on your machine:
📁 **`./watcher/incoming/`**

The `watcher` service uses a `PollingObserver` to instantly detect new files, register them in PostgreSQL (`status=pending`), and push a processing job to Redis. The `worker` container automatically consumes the job, performs Tesseract OCR, invokes your local Ollama model, and updates the database record to `status=done`.

---

## 📊 Useful Daily Management Commands

### Viewing Logs
```bash
# View and follow logs from all containers
docker compose logs -f

# Follow worker logs (OCR & Ollama processing)
docker compose logs -f worker

# Follow watcher logs (File creation detection)
docker compose logs -f watcher

# Follow backend logs (REST API & WebSockets)
docker compose logs -f backend
```

### Stopping the Stack
```bash
# Stop containers (preserves database & queue data)
docker compose down

# Stop containers and DELETE all persistent volumes (Fresh Reset)
docker compose down -v
```

---

## 🔍 Verification & Debugging Commands

### 1. Verify Worker Reachability to Host Ollama
```bash
docker compose exec worker python -c "import urllib.request; print(urllib.request.urlopen('http://host.docker.internal:11434/api/tags').read())"
```

### 2. Verify Database Connection
```bash
docker compose exec backend python -c "import psycopg; psycopg.connect('postgresql://postgres:password@postgres:5432/attijari_docs')"
```

### 3. Inspect Processed Documents in PostgreSQL
```bash
docker compose exec postgres psql -U postgres -d attijari_docs -c "SELECT id, filename, status, uploaded_at, processed_at FROM documents;"
```

### 4. Check Redis Queue Status
```bash
# Should be 0 when all jobs are completed
docker compose exec redis redis-cli LLEN document_processing
```

---

## 🌐 Exposed Endpoints

| Component | URL | Description |
|---|---|---|
| **Frontend Web App** | `http://localhost:3000` | React / Vite Dashboard |
| **Backend REST API** | `http://localhost:8001/documents` | Document management endpoints |
| **API Swagger Docs** | `http://localhost:8001/docs` | Interactive FastAPI documentation |
| **WebSocket Stream** | `ws://localhost:8001/ws/documents` | Real-time PostgreSQL LISTEN/NOTIFY updates |
| **Local Ollama (Host)** | `http://localhost:11434` | Host LLM Engine |
