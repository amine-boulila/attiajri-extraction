from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path
import unittest
from unittest.mock import AsyncMock, patch

# Ensure document_service directory is in sys.path for direct command line test runs
DOCUMENT_SERVICE_DIR = Path(__file__).resolve().parents[1]
if str(DOCUMENT_SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(DOCUMENT_SERVICE_DIR))

from app.websocket.manager import ConnectionManager
from app.websocket.postgres_listener import PostgresDocumentEventListener


class TestWebSocket(unittest.TestCase):
    def test_connection_manager_lifecycle(self) -> None:
        async def _test() -> None:
            manager = ConnectionManager()
            self.assertEqual(await manager.active_connection_count(), 0)

            mock_ws = AsyncMock()
            await manager.connect(mock_ws)
            self.assertEqual(await manager.active_connection_count(), 1)
            mock_ws.accept.assert_called_once()

            message = {"event": "document_updated", "document": {"id": 1, "status": "processing"}}
            await manager.broadcast(message)
            mock_ws.send_json.assert_called_once_with(message)

            await manager.disconnect(mock_ws)
            self.assertEqual(await manager.active_connection_count(), 0)

        asyncio.run(_test())

    def test_listener_delete_notification(self) -> None:
        async def _test() -> None:
            manager = ConnectionManager()
            manager.broadcast = AsyncMock()

            listener = PostgresDocumentEventListener(database_url="postgresql://user:pass@localhost:5432/db")

            payload = json.dumps({"operation": "DELETE", "table": "documents", "id": 42})
            await listener._handle_notification_payload(payload, manager)

            manager.broadcast.assert_called_once_with({
                "event": "document_deleted",
                "id": 42,
            })

        asyncio.run(_test())

    def test_listener_update_notification(self) -> None:
        async def _test() -> None:
            manager = ConnectionManager()
            manager.broadcast = AsyncMock()

            listener = PostgresDocumentEventListener(database_url="postgresql://user:pass@localhost:5432/db")

            mock_doc = {
                "id": 15,
                "filename": "sample.pdf",
                "filepath": "/path/sample.pdf",
                "status": "done",
                "error_message": None,
                "raw_result": {"text": "extracted"},
                "is_active": True,
                "uploaded_at": "2026-07-27T10:00:00Z",
                "processed_at": "2026-07-27T10:01:00Z",
                "created_at": "2026-07-27T10:00:00Z",
                "updated_at": "2026-07-27T10:01:00Z",
            }

            payload = json.dumps({"operation": "UPDATE", "table": "documents", "id": 15})

            with patch("app.websocket.postgres_listener._fetch_document_dict_by_id", return_value=mock_doc):
                await listener._handle_notification_payload(payload, manager)

            manager.broadcast.assert_called_once_with({
                "event": "document_updated",
                "document": mock_doc,
            })

        asyncio.run(_test())

    def test_listener_insert_notification(self) -> None:
        async def _test() -> None:
            manager = ConnectionManager()
            manager.broadcast = AsyncMock()

            listener = PostgresDocumentEventListener(database_url="postgresql://user:pass@localhost:5432/db")

            mock_doc = {
                "id": 20,
                "filename": "new.pdf",
                "filepath": "/path/new.pdf",
                "status": "pending",
                "error_message": None,
                "raw_result": None,
                "is_active": True,
                "uploaded_at": "2026-07-27T11:00:00Z",
                "processed_at": None,
                "created_at": "2026-07-27T11:00:00Z",
                "updated_at": "2026-07-27T11:00:00Z",
            }

            payload = json.dumps({"operation": "INSERT", "table": "documents", "id": 20})

            with patch("app.websocket.postgres_listener._fetch_document_dict_by_id", return_value=mock_doc):
                await listener._handle_notification_payload(payload, manager)

            manager.broadcast.assert_called_once_with({
                "event": "document_created",
                "document": mock_doc,
            })

        asyncio.run(_test())


if __name__ == "__main__":
    unittest.main()
