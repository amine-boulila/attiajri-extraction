from __future__ import annotations

import asyncio
import json
import logging
from contextlib import suppress
from typing import Any, Protocol

from sqlalchemy.engine import make_url

from app.db.session import get_session_factory
from app.repositories.document_repository import DocumentRepository
from app.schemas.document import DocumentRead

try:
    import asyncpg
except ImportError:  # pragma: no cover - surfaced at application startup if missing
    asyncpg = None  # type: ignore[assignment]

logger = logging.getLogger(__name__)


class BroadcastManager(Protocol):
    """Protocol for WebSocket connection manager broadcast interface."""

    async def broadcast(self, message: dict[str, Any]) -> None:
        ...


class PostgresDocumentEventListener:
    """Async listener using a dedicated asyncpg PostgreSQL connection for LISTEN/NOTIFY events."""

    def __init__(
        self,
        *,
        database_url: str,
        channel: str = "document_events",
        reconnect_delay_seconds: float = 5.0,
    ) -> None:
        self._database_url = database_url
        self._dsn = _to_asyncpg_dsn(database_url)
        self._channel = channel
        self._reconnect_delay_seconds = reconnect_delay_seconds
        self._stop_event = asyncio.Event()
        self._queue: asyncio.Queue[str] = asyncio.Queue()

    async def run(self, manager: BroadcastManager) -> None:
        if asyncpg is None:
            raise RuntimeError("asyncpg must be installed to start the PostgreSQL WebSocket listener.")

        while not self._stop_event.is_set():
            try:
                await self._listen_loop(manager)
            except asyncio.CancelledError:
                break
            except Exception:
                logger.exception("PostgreSQL LISTEN connection error; attempting reconnect")
                await self._wait_before_reconnect()

    async def stop(self) -> None:
        self._stop_event.set()

    async def _listen_loop(self, manager: BroadcastManager) -> None:
        loop = asyncio.get_running_loop()

        def _on_notification(_conn: Any, _pid: int, _channel: str, payload: str) -> None:
            loop.call_soon_threadsafe(self._queue.put_nowait, payload)

        conn = await asyncpg.connect(dsn=self._dsn)
        try:
            await conn.add_listener(self._channel, _on_notification)
            logger.info("Dedicated asyncpg listener connected to PostgreSQL channel '%s'", self._channel)

            while not self._stop_event.is_set():
                try:
                    payload_str = await asyncio.wait_for(self._queue.get(), timeout=1.0)
                except asyncio.TimeoutError:
                    continue

                await self._handle_notification_payload(payload_str, manager)
        finally:
            with suppress(Exception):
                await conn.remove_listener(self._channel, _on_notification)
            with suppress(Exception):
                await conn.close()

    async def _handle_notification_payload(self, payload_str: str, manager: BroadcastManager) -> None:
        try:
            payload = json.loads(payload_str)
        except json.JSONDecodeError:
            logger.warning("Ignoring invalid JSON payload from PostgreSQL LISTEN: %r", payload_str)
            return

        if not isinstance(payload, dict):
            logger.warning("Ignoring non-dictionary payload from PostgreSQL LISTEN: %r", payload)
            return

        operation = payload.get("operation")
        doc_id = payload.get("id")

        if not doc_id:
            logger.warning("Notification missing 'id': %r", payload)
            return

        if operation == "DELETE":
            message = {
                "event": "document_deleted",
                "id": int(doc_id),
            }
            await manager.broadcast(message)
            return

        if operation in ("INSERT", "UPDATE"):
            document_data = await asyncio.to_thread(_fetch_document_dict_by_id, int(doc_id))
            if document_data is None:
                logger.warning("Document id=%s not found in database for notification", doc_id)
                return

            event_name = "document_created" if operation == "INSERT" else "document_updated"
            message = {
                "event": event_name,
                "document": document_data,
            }
            await manager.broadcast(message)


    async def _wait_before_reconnect(self) -> None:
        try:
            await asyncio.wait_for(self._stop_event.wait(), timeout=self._reconnect_delay_seconds)
        except asyncio.TimeoutError:
            return


def _fetch_document_dict_by_id(document_id: int) -> dict[str, Any] | None:
    session_factory = get_session_factory()
    session = session_factory()
    try:
        repo = DocumentRepository(session)
        document = repo.get_by_id(document_id)
        if document is None:
            return None
        return DocumentRead.model_validate(document).model_dump(mode="json")
    finally:
        session.close()


def _to_asyncpg_dsn(database_url: str) -> str:
    url = make_url(database_url)
    driver = url.drivername
    if "+" in driver:
        driver = driver.split("+")[0]
    url = url.set(drivername=driver)
    return url.render_as_string(hide_password=False)
