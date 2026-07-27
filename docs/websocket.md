# Real-Time WebSocket Updates via PostgreSQL LISTEN/NOTIFY

This guide explains the real-time WebSocket architecture for the Attijari Extraction pipeline using PostgreSQL `LISTEN/NOTIFY`.

---

## Architectural Overview

The system processes incoming documents through an asynchronous pipeline. Real-time updates are pushed to connected frontend clients without coupling worker processes to the web presentation layer.

```mermaid
flowchart TD
    Watcher["PDF Watcher Service"]
    RedisQueue[("Redis Job Queue")]
    Worker["OCR & LLM Worker"]
    PostgreSQL[("PostgreSQL Database
    (Source of Truth)")]
    Trigger["PostgreSQL Trigger
    notify_document_change()"]
    Listener["FastAPI Listener
    (asyncpg dedicated connection)"]
    ConnManager["WebSocket ConnectionManager"]
    Frontend["Frontend Client (Browser)"]

    Watcher -->|1. Enqueue job| RedisQueue
    Watcher -->|Insert initial record| PostgreSQL
    RedisQueue -->|2. Dequeue job| Worker
    Worker -->|3. Update document state| PostgreSQL
    PostgreSQL -->|4. Fire trigger on INSERT/UPDATE/DELETE| Trigger
    Trigger -->|5. pg_notify('document_events', metadata)| Listener
    Listener -->|6. SELECT * FROM documents WHERE id = :id| PostgreSQL
    Listener -->|7. Forward full document event| ConnManager
    ConnManager -->|8. Broadcast JSON frame| Frontend
```

---

## Key Architectural Principles

### 1. PostgreSQL is the Single Source of Truth
- WebSocket messages are **notifications**, not authoritative storage.
- If a client disconnects or loses state, it can refetch the true state directly from PostgreSQL via the REST API.

### 2. Zero Worker-to-WebSocket Coupling
- The worker's single responsibility is processing documents and storing results in PostgreSQL.
- Workers do **not** know about WebSockets, Redis Pub/Sub, or active client connections.
- Document status updates are committed directly to PostgreSQL. PostgreSQL automatically notifies listener tasks via triggers.

### 3. PostgreSQL `LISTEN/NOTIFY` via `asyncpg`
- FastAPI manages a dedicated `asyncpg` connection that listens to the `document_events` channel using `conn.add_listener()`.
- The notification payload sent by PostgreSQL is kept minimal (metadata only):
  ```json
  {
      "operation": "UPDATE",
      "table": "documents",
      "id": 15
  }
  ```
- Upon receiving a notification, the listener queries the database for complete document data and broadcasts it to connected WebSocket clients.

---

## PostgreSQL Trigger Implementation

The PostgreSQL trigger function filters out no-op updates, extracts `OLD.id` for deletions, and emits JSON metadata over `document_events`.

### SQL Definition (`document_service/sql/001_create_document_events_trigger.sql`)

```sql
CREATE OR REPLACE FUNCTION notify_document_change()
RETURNS trigger AS $$
DECLARE
    payload json;
    doc_id bigint;
BEGIN
    -- Avoid notifying on UPDATE if no values actually changed
    IF (TG_OP = 'UPDATE' AND NEW IS NOT DISTINCT FROM OLD) THEN
        RETURN NULL;
    END IF;

    IF (TG_OP = 'DELETE') THEN
        doc_id := OLD.id;
    ELSE
        doc_id := NEW.id;
    END IF;

    payload := json_build_object(
        'operation', TG_OP,
        'table', TG_TABLE_NAME,
        'id', doc_id
    );

    PERFORM pg_notify('document_events', payload::text);
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_document_change ON documents;

CREATE TRIGGER trigger_document_change
AFTER INSERT OR UPDATE OR DELETE ON documents
FOR EACH ROW
EXECUTE FUNCTION notify_document_change();
```

---

## WebSocket Module Architecture (`document_service/app/websocket/`)

```
app/websocket/
├── manager.py           # ConnectionManager for active client tracking & broadcast
├── postgres_listener.py # Dedicated asyncpg connection listening to PostgreSQL channel
└── router.py            # FastAPI WebSocket endpoint (/ws/documents)
```

### ConnectionManager (`manager.py`)
- Tracks active `WebSocket` connections in memory.
- Safely registers connections on connect and removes disconnected clients on close or socket errors.
- Asynchronously broadcasts JSON payloads to all active clients.

### PostgresEventListener (`postgres_listener.py`)
- Opens a dedicated `asyncpg` connection on FastAPI application startup inside the lifespan context.
- Listens to channel `document_events`.
- For `DELETE` events, broadcasts:
  ```json
  {
      "event": "document_deleted",
      "id": 15
  }
  ```
- For `INSERT` / `UPDATE` events, queries PostgreSQL by `id`, serializes the record, and broadcasts:
  ```json
  {
      "event": "document_updated",
      "document": {
          "id": 15,
          "filename": "invoice_1024.pdf",
          "filepath": "/data/incoming/invoice_1024.pdf",
          "status": "done",
          "error_message": null,
          "raw_result": { "total_amount": 150.0 },
          "is_active": true,
          "uploaded_at": "2026-07-27T10:00:00Z",
          "processed_at": "2026-07-27T10:01:30Z",
          "created_at": "2026-07-27T10:00:00Z",
          "updated_at": "2026-07-27T10:01:30Z"
      }
  }
  ```

---

## Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    participant Client as Frontend Browser
    participant API as FastAPI REST / WebSocket
    participant Manager as ConnectionManager
    participant Listener as PostgresEventListener (asyncpg)
    participant DB as PostgreSQL
    participant Worker as Worker Process

    Client->>API: GET /api/v1/documents (Initial state load)
    API-->>Client: 200 OK [Document list]

    Client->>API: WebSocket handshake (/ws/documents)
    API->>Manager: connect(websocket)
    Manager-->>Client: Connection Accepted

    Worker->>DB: UPDATE documents SET status='done' WHERE id=15
    DB->>DB: Fire trigger_document_change
    DB-->>Listener: NOTIFY document_events {"operation":"UPDATE","id":15}
    Listener->>DB: SELECT * FROM documents WHERE id=15
    DB-->>Listener: Return document row
    Listener->>Manager: broadcast({"event":"document_updated", "document":{...}})
    Manager-->>Client: send_json({"event":"document_updated", "document":{...}})
```

---

## Frontend Integration Pattern: REST Fetch + WebSocket Updates

Frontend applications should follow the **Initial REST Fetch + WebSocket Updates** pattern:

1. **Initial REST Loading**:
   On page initialization, fetch the current document list via REST:
   `GET /api/v1/documents`

2. **WebSocket Handshake**:
   Open a WebSocket connection to `ws://<host>/ws/documents`.

3. **Event Subscription**:
   Listen for incoming JSON frames and update state reactively:

```javascript
const ws = new WebSocket("ws://localhost:8001/ws/documents");

ws.onmessage = (event) => {
    const data = JSON.parse(event.data);

    switch (data.event) {
        case "document_created":
        case "document_updated":
            updateDocumentInState(data.document);
            break;
        case "document_deleted":
            removeDocumentFromState(data.id);
            break;
    }
};

ws.onclose = () => {
    // Reconnect logic or fallback to periodic REST poll if connection drops
    setTimeout(reconnectWebSocket, 3000);
};
```

---

## Horizontal Scaling Considerations

1. **Multi-process FastAPI Deployments**:
   Each Uvicorn worker process maintains a dedicated `asyncpg` connection to PostgreSQL.
   When PostgreSQL emits a `NOTIFY` event, PostgreSQL delivers that notification to **all** active `LISTEN` connections.
   Every Uvicorn process receives the notification and broadcasts it to its own connected WebSocket clients.

2. **Connection Limits**:
   PostgreSQL handles `LISTEN` connections with negligible overhead because no disk I/O is involved. For large clusters with hundreds of web worker processes, an event bus (e.g. NATS or Redis Pub/Sub) can be placed between PostgreSQL and FastAPI if needed, keeping worker code unchanged.
