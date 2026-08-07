# 🏛️ Attijari AI Mortgage Document Processing System

An end-to-end, intelligent, microservice-based document extraction and workflow platform designed for processing scanned **Attijari Bank mortgage PDF documents**.

The system combines hybrid **OCR** (Tesseract + Poppler/PyMuPDF) with fine-tuned **Large Language Models** (Qwen via Ollama) to extract structured financial data from complex, multi-lingual (French & Arabic) mortgage contracts, application forms, tax notices, pay slips, and identity documents.

---

## 🌟 Key Features

* **🤖 Intelligent LLM Field Extraction**: Extracts key mortgage fields (borrower details, loan amounts, interest rates, property values, bank details) using fine-tuned Qwen models (`qwen3-attijari-v5` / Qwen 3).
* **📄 Multi-Lingual OCR**: Robust document rendering and OCR optimized for French (`fra`) and Arabic (`ara`) scanned bank documents.
* **⚡ Automated Ingestion Watcher**: Monitors input folders (`watcher/incoming`) for newly dropped PDF documents and automatically triggers processing queues.
* **🔄 Microservices Architecture**: Decoupled stack with PostgreSQL, Redis task queue, FastAPI backend, background workers, and automated directory watchers.
* **🌐 Real-Time Dashboard**: React + Vite frontend providing live WebSocket updates for document status (`pending` ➔ `processing` ➔ `done` / `error`) and interactive field validation.
* **📊 Dual Pipeline Flexibility**: Run as a full containerized microservice stack, a standalone REST API, or a lightweight batch CLI pipeline exporting directly to Excel (`.xlsx`).

---

## 🏗️ System Architecture

```text
                                  [ HOST SYSTEM ]
                                         │
            ┌────────────────────────────┼────────────────────────────┐
            │                            │                            │
 PDF Files copied into           Browser connects to            Ollama Server
watcher/incoming/*.pdf           http://localhost:3000          http://localhost:11434
            │                            │                            │
────────────┼────────────────────────────┼────────────────────────────┼───────────────
            │                            │                            │
            │  [ DOCKER CONTAINER NETWORK & SHARED VOLUMES ]          │
            ▼                            ▼                            │
  ┌──────────────────┐         ┌──────────────────┐                   │
  │ ./watcher/incoming│        │  frontend (3000) │                   │
  └─────────┬────────┘         └─────────┬────────┘                   │
            │                            │ /api & /ws proxy           │
            │ Shared Volume              ▼                            │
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

For an in-depth breakdown of the wiring, event propagation, and network setup, see [SYSTEM_ARCHITECTURE.md](file:///d:/studies/attijari/attijari-extraction/SYSTEM_ARCHITECTURE.md).

---

## 🧩 Project Modules

The repository is organized into distinct, modular services:

| Component | Path | Description |
| :--- | :--- | :--- |
| **Frontend** | [`frontend/`](file:///d:/studies/attijari/attijari-extraction/frontend) | React + Vite UI dashboard with real-time WebSockets & Express dev server proxy. |
| **Document Service / Backend** | [`document_service/`](file:///d:/studies/attijari/attijari-extraction/document_service) & [`backend/`](file:///d:/studies/attijari/attijari-extraction/backend) | FastAPI REST API, document management, and Postgres `LISTEN/NOTIFY` event broadcaster. |
| **Watcher Service** | [`watcher/`](file:///d:/studies/attijari/attijari-extraction/watcher) | Directory observer scanning `watcher/incoming/`, registering documents in DB, and pushing queue items to Redis. |
| **Worker Service** | [`worker/`](file:///d:/studies/attijari/attijari-extraction/worker) | Queue consumer executing Poppler PDF conversion, Tesseract OCR, and Ollama LLM requests. |
| **Extraction Pipeline** | [`pipeline/`](file:///d:/studies/attijari/attijari-extraction/pipeline) | Core extraction logic, OCR wrappers, prompt definitions, fine-tuning scripts, and batch processing CLI. |

For detailed directory layouts, consult [FOLDER_STRUCTURE.md](file:///d:/studies/attijari/attijari-extraction/FOLDER_STRUCTURE.md).

---

## 🛠️ Prerequisites

Before running the application, ensure the following are installed:

1. **Docker & Docker Compose** (for running the containerized microservices).
2. **Ollama** installed on your host machine with GPU acceleration:
   ```bash
   ollama pull qwen3:4b
   # Or load your custom fine-tuned model: qwen3-attijari-v5
   ```
3. **Local Development Dependencies** (if running outside Docker):
   * **Python 3.10+**
   * **Tesseract OCR** with French (`fra`) and Arabic (`ara`) language data packs.
   * **Poppler** (for PDF rendering via `pdf2image`).

---

## 🚀 Quick Start Guide

### Option 1: Docker Compose Stack (Recommended)

1. **Start Host Ollama Server**:
   Ensure Ollama is running on your host machine at `http://localhost:11434`.

2. **Launch Microservices with Docker Compose**:
   ```bash
   docker compose up --build
   ```

3. **Access Services**:
   * **Web Dashboard**: `http://localhost:3000`
   * **FastAPI API & OpenAPI Docs**: `http://localhost:8001/docs`
   * **PostgreSQL Database**: `localhost:5432` (`attijari_docs`)
   * **Redis Queue**: `localhost:6379`

4. **Process Documents**:
   Simply drop any PDF file into `./watcher/incoming/`. The watcher will detect it, store a pending record in Postgres, queue it in Redis, and the worker will process it automatically!

5. **Push Images to Docker Hub**:
   Set `DOCKER_HUB_USER=your_username` in `.env`, build, and push:
   ```bash
   docker login
   docker compose build
   docker compose push
   ```

For full Docker details and maintenance commands, check [DOCKER_GUIDE.md](file:///d:/studies/attijari/attijari-extraction/DOCKER_GUIDE.md).


---

### Option 2: Standalone CLI Batch Pipeline

If you want to process a batch of PDFs directly to an Excel output without running Docker or backend services:

1. Activate your virtual environment and install pipeline requirements:
   ```bash
   cd pipeline
   pip install -r requirements.txt
   ```

2. Place scanned PDFs into `pipeline/data/pdfs/`.

3. Run the batch extraction CLI:
   ```bash
   python src/main.py
   ```

4. View generated outputs:
   * Extracted Text: `pipeline/data/texts/`
   * Debug JSON: `pipeline/data/json/`
   * Final Excel File: `pipeline/data/outputs/extraction_results.xlsx`

---

### Option 3: Standalone FastAPI Backend

To run the REST backend locally:

```bash
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload --port 8000
```

Upload a PDF file via curl or API client:
```bash
curl -X POST http://127.0.0.1:8000/extract -F "file=@pipeline/data/pdfs/sample.pdf"
```

---

## ⚙️ Configuration & Environment Variables

Key configuration options can be adjusted in `.env` files in root or service subdirectories:

| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `OLLAMA_HOST` | `http://127.0.0.1:11434` / `http://host.docker.internal:11434` | URL of the Ollama server |
| `OLLAMA_MODEL` | `qwen3-attijari-v5` / `qwen3:4b` | LLM model name used for structured extraction |
| `OCR_LANGUAGES` | `fra+ara` | Tesseract language codes |
| `POSTGRES_DB` | `attijari_docs` | PostgreSQL database name |
| `DATABASE_URL` | `postgresql+psycopg://postgres:password@postgres:5432/attijari_docs` | SQLAlchemy database connection string |
| `TESSERACT_CMD` | `C:\Program Files\Tesseract-OCR\tesseract.exe` | Absolute path to Tesseract executable (if not in system PATH) |

---

## 📊 End-to-End Execution Flow

1. **Ingestion**: PDF dropped into `./watcher/incoming/`.
2. **Detection**: `watcher` detects the file with `watchdog` PollingObserver.
3. **Database Register**: `watcher` creates a document record in PostgreSQL (`status='pending'`).
4. **Queue Push**: `watcher` issues an `RPUSH` with `{"document_id": ID}` to Redis queue `document_processing`.
5. **Worker Pickup**: `worker` retrieves job via blocking `BLPOP` on Redis queue.
6. **OCR Processing**: `worker` renders PDF pages via Poppler, runs Tesseract OCR (`fra+ara`), and extracts text.
7. **LLM Extraction**: `worker` sends OCR text to Ollama Qwen model with prompt template `pipeline/prompts/extraction_prompt.txt`.
8. **DB Update & Event Notify**: `worker` updates Postgres record with structured JSON (`status='done'`), triggering a PostgreSQL `NOTIFY document_events`.
9. **WebSocket Broadcast**: `backend` catches NOTIFY signal and pushes WebSocket update to `frontend`.
10. **UI Render**: Dashboard updates in real time displaying parsed mortgage fields and validation scores.

---

## 📜 License & Project Info

Developed for processing Attijari Bank mortgage document workflows. Internal software platform.
