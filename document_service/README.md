# Document Service

FastAPI service for managing records in the existing `documents` PostgreSQL table.

This service only exposes CRUD-style document management and statistics endpoints.
It does not run OCR, LLM processing, queues, or file watchers.

## Features

- FastAPI with automatic OpenAPI docs
- SQLAlchemy 2.0 ORM
- PostgreSQL
- Pydantic v2 schemas
- Repository and service layers
- Environment-driven configuration
- Alembic-ready structure
- Structured logging

## Project Layout

```text
document_service/
├── app/
│   ├── api/
│   ├── core/
│   ├── db/
│   ├── models/
│   ├── schemas/
│   ├── services/
│   ├── repositories/
│   └── main.py
├── alembic/
├── requirements.txt
├── .env.example
└── README.md
```

## Configuration

Copy `.env.example` to `.env` and set `DATABASE_URL` for your PostgreSQL instance.

## Run Locally

```bash
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8001
```

## API

- `GET /health`
- `GET /documents`
- `GET /documents/{id}`
- `PATCH /documents/{id}`
- `DELETE /documents/{id}`
- `GET /statistics`

## Docker

Build the image from the `document_service` directory and provide `DATABASE_URL` at runtime.
