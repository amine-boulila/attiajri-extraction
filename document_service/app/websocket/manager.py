from __future__ import annotations

import asyncio
import logging
from typing import Any

from fastapi import WebSocket
from starlette.websockets import WebSocketDisconnect

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Tracks active document WebSocket clients and broadcasts JSON events to them."""

    def __init__(self) -> None:
        self._active_connections: list[WebSocket] = []
        self._connections_lock = asyncio.Lock()
        self._broadcast_lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._connections_lock:
            self._active_connections.append(websocket)
        logger.info("WebSocket client connected. Active connections: %d", len(self._active_connections))

    async def disconnect(self, websocket: WebSocket) -> None:
        async with self._connections_lock:
            if websocket in self._active_connections:
                self._active_connections.remove(websocket)
        logger.info("WebSocket client disconnected. Active connections: %d", len(self._active_connections))

    async def active_connection_count(self) -> int:
        async with self._connections_lock:
            return len(self._active_connections)

    async def broadcast(self, message: dict[str, Any]) -> None:
        async with self._connections_lock:
            connections = list(self._active_connections)

        if not connections:
            return

        disconnected_clients: list[WebSocket] = []
        async with self._broadcast_lock:
            for websocket in connections:
                try:
                    await websocket.send_json(message)
                except (WebSocketDisconnect, RuntimeError):
                    disconnected_clients.append(websocket)
                except Exception:
                    logger.exception("Unexpected error while broadcasting WebSocket message")
                    disconnected_clients.append(websocket)

        for websocket in disconnected_clients:
            await self.disconnect(websocket)
