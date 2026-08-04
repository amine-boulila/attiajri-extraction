# 🧬 Attijari AI Mortgage Document Processing System — Wiring & Connection Architecture

This document provides a deep-dive technical breakdown of how all services, components, networks, volumes, and events are wired together in the containerized environment.

---

## 🗺️ High-Level Wiring Overview

```text
                                 [ HOST SYSTEM (WINDOWS) ]
                                            │
               ┌────────────────────────────┼────────────────────────────┐
               │                            │                            │
  PDF Files copied into            Browser connects to            Ollama Server
 watcher/incoming/*.pdf            http://localhost:3000          http://localhost:11434
               │                            │                            │
───────────────┼────────────────────────────┼────────────────────────────┼───────────────
               │                            │                            │
               │ [CONTAINER NETWORK BINDINGS & SHARED VOLUMES]           │
               ▼                            ▼                            │
     ┌──────────────────┐         ┌──────────────────┐                   │
     │ ./watcher/incoming│        │  frontend (3000) │                   │
     └─────────┬────────┘         └─────────┬────────┘                   │
               │                            │ /api & /ws proxy           │
               │ Volume Mount               ▼                            │
               ├──────────────────►┌──────────────────┐                  │
               │                   │  backend (8001)  │                  │
               │                   └────────┬─────────┘                  │
               │                            │                            │
               ▼                            │ PostgreSQL                 │
     ┌──────────────────┐                   │ LISTEN/NOTIFY              │
     │     watcher      │                   │                            │
     └────┬────────┬────┘                   │                            │
          │        │                        ▼                            │
    INSERT│        │ RPUSH        ┌──────────────────┐                   │
          ▼        └─────────────►│    redis (6379)  │                   │
   ┌──────────────┐               └─────────┬────────┘                   │
   │  postgres    │                         │                            │
   │   (5432)     │◄────────────────────────┤ BLPOP                      │
   └──────────────┘         UPDATE          │                            │
          ▲              Status & Results   ▼                            │
          │                       ┌──────────────────┐                   │
          └───────────────────────┤      worker      ├───────────────────┘
                                  └──────────────────┘  HTTP POST via
                                                        host.docker.internal:11434
```

---

## 🔌 Service-by-Service Connection Breakdown

### 1. Frontend (`frontend`)
* **Role:** User Interface (Vite + React + Express server).
* **Port Mapping:** Host `3000:3000`.
* **Internal Network:** `attijari_network`.
* **Wiring:**
  * Serves React SPA to browser via port `3000`.
  * **API Proxy (`vite.config.ts`):** Proxies any browser request starting with `/api` to `http://backend:8001` (stripping the `/api` prefix).
  * **WebSocket Proxy:** Proxies `/ws` to `ws://backend:8001`.
* **Volume Mounts:**
  * `./frontend:/app` (Bind mount for hot module reloading).
  * `/app/node_modules` (Anonymous volume to preserve Linux binary dependencies).

---

### 2. Backend API (`backend` / `document_service`)
* **Role:** REST API + Real-time WebSocket Event Dispatcher.
* **Port Mapping:** Host `8001:8001`.
* **Internal Network:** `attijari_network` (Reachable internally as `backend:8001`).
* **Wiring to Database:**
  * Connects to `postgres:5432` via SQLAlchemy & Psycopg.
  * **PostgreSQL LISTEN/NOTIFY Listener:** Spawns an async listener task at startup listening on channel `document_events`.
  * When PostgreSQL emits a NOTIFY signal (triggered when Worker updates document status), Backend instantly broadcasts the JSON payload via WebSockets to connected frontend clients.
* **Health Check:** HTTP GET probe on `http://localhost:8001/openapi.json`.

---

### 3. Watcher Service (`watcher`)
* **Role:** Automatic File System Monitor & Job Enqueuer.
* **Internal Network:** `attijari_network`.
* **Wiring:**
  * **`PollingObserver`:** Scans `/app/incoming` every `1.0s` for new `.pdf` files.
  * **Database Registration:** On file detection, connects to `postgres:5432` and executes an `INSERT INTO documents (filename, filepath, status='pending')`.
  * **Queue Producer:** Pushes `{"document_id": <id>}` payload to Redis queue `document_processing` on `redis:6379` via `RPUSH`.
* **Volume Mount:**
  * `./watcher/incoming:/app/incoming` (Shares host input folder with Worker).

---

### 4. Worker Service (`worker`)
* **Role:** Heavy OCR Pipeline & LLM Field Extraction.
* **Internal Network:** `attijari_network`.
* **Wiring:**
  * **Queue Consumer:** Issues a blocking `BLPOP` on `redis:6379` queue `document_processing` with a 1-second timeout loop.
  * **Database Query:** Upon receiving a `document_id`, queries `postgres:5432` to get document details and updates status to `processing`.
  * **Local File Read:** Opens `/app/incoming/<filename>` (shared with Watcher via volume mount).
  * **OCR Engine:** Runs `pdf2image` (Poppler) to render pages, followed by `pytesseract` (Tesseract OCR with French & Arabic traineddata).
  * **LLM Inference Connection:** Sends the extracted text over HTTP POST to `http://host.docker.internal:11434/api/chat` (Local host-bound Ollama instance running `qwen3-attijari-v5`).
  * **Database Completion:** Parses returned structured JSON and executes `UPDATE documents SET status='done', raw_result=<json>, processed_at=now()` on `postgres:5432`.
* **Special Network Feature:**
  * `extra_hosts: ["host.docker.internal:host-gateway"]` maps container requests targeting `host.docker.internal` to the host machine gateway IP.

---

### 5. PostgreSQL Database (`postgres`)
* **Image:** `postgres:16-alpine`.
* **Port Mapping:** Host `5432:5432`.
* **Internal Network:** `attijari_network` (Reachable internally as `postgres:5432`).
* **Wiring:**
  * Stores document state, file paths, raw extracted JSON, error messages, and timestamps.
  * Emits `NOTIFY document_events` payload whenever rows are updated.
* **Volume Mount:** `postgres_data:/var/lib/postgresql/data` (Persistent volume).

---

### 6. Redis Queue (`redis`)
* **Image:** `redis:7-alpine`.
* **Port Mapping:** Host `6379:6379`.
* **Internal Network:** `attijari_network` (Reachable internally as `redis:6379`).
* **Wiring:**
  * Decouples file monitoring from processing using FIFO queue `document_processing`.
  * Configured with AOF persistence (`--appendonly yes`) to prevent job loss across container restarts.
* **Volume Mount:** `redis_data:/data` (Persistent volume).

---

## 🔄 End-to-End Data Flow Timeline

```text
[0.0s] User copies "invoice.pdf" to host folder ./watcher/incoming/
  │
  ├──► [0.5s] Watcher (PollingObserver) detects new file in /app/incoming/invoice.pdf
  │
  ├──► [0.7s] Watcher inserts record into postgres:5432 -> returns document_id=42
  │
  ├──► [0.8s] Watcher executes RPUSH document_processing '{"document_id": 42}' on redis:6379
  │
  ├──► [0.9s] Worker receives payload from redis:6379 via BLPOP
  │
  ├──► [1.0s] Worker updates postgres:5432 -> status = 'processing'
  │
  ├──► [1.1s] Worker loads PDF, runs Poppler + Tesseract OCR
  │
  ├──► [3.5s] Worker POSTs text to http://host.docker.internal:11434/api/chat (Host Ollama)
  │
  ├──► [8.2s] Worker receives JSON from Qwen model
  │
  ├──► [8.3s] Worker updates postgres:5432 -> status = 'done', raw_result = {...}
  │
  ├──► [8.4s] PostgreSQL triggers NOTIFY document_events channel
  │
  ├──► [8.5s] Backend listener catches NOTIFY -> sends WebSocket message to Frontend
  │
  └──► [8.6s] React Dashboard re-renders with extracted fields!
```

---

## 🛡️ Network Security & Isolation Principles

1. **Host Isolation:** Only required ports (`3000`, `8001`, `5432`, `6379`) are exposed to your local host machine.
2. **Container-to-Container Security:** All internal service communication runs over the private `attijari_network` bridge. Services address each other using strict DNS names (`postgres`, `redis`, `backend`).
3. **No Ollama inside Docker:** Ollama runs on your host machine to leverage hardware acceleration (GPU / Metal / DirectML). The worker communicates outwards via `host.docker.internal`.
