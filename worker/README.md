# Worker

Long-running background worker that consumes document-processing jobs from Redis, runs the existing OCR + Qwen pipeline, and updates PostgreSQL.

## Responsibilities

- Block on a Redis queue using `BLPOP`
- Load documents from PostgreSQL by `document_id`
- Mark documents `pending -> processing -> done` or `failed`
- Store the extracted JSON result in `raw_result`
- Preserve the existing pipeline implementation

## Project Layout

```text
worker/
├── app/
│   ├── worker_config.py
│   ├── database.py
│   ├── queue.py
│   ├── worker.py
│   └── services/
│       └── processor.py
├── .env.example
├── README.md
└── requirements.txt
```

## Configuration

Copy `.env.example` to `.env` and set the values for your environment.

- `DATABASE_URL` defaults to the existing PostgreSQL database
- `REDIS_HOST` defaults to `localhost`
- `REDIS_PORT` defaults to `6379`
- `REDIS_QUEUE_NAME` defaults to `document_processing`

## Install

From the `worker` directory:

```bash
pip install -r requirements.txt
```

## Run

From the project root:

```bash
python worker.py
```

## Job Format

Push jobs to Redis as JSON objects:

```json
{"document_id": 123}
```

Example:

```bash
redis-cli RPUSH document_processing "{\"document_id\":123}"
```

PowerShell example:

```powershell
& .\.venv\Scripts\python.exe -c "import redis, json; r = redis.Redis(host='localhost', port=6379, decode_responses=True); r.rpush('document_processing', json.dumps({'document_id': 123}))"
```

Use `RPUSH` with `BLPOP` so jobs are processed in FIFO order.

## Logging

The worker logs when it starts, connects to Redis, receives a job, starts processing a document, completes it, or marks it as failed.
