from __future__ import annotations

from fastapi import APIRouter, WebSocket
from starlette.websockets import WebSocketDisconnect

from app.websocket.manager import ConnectionManager


def create_documents_websocket_router(manager: ConnectionManager) -> APIRouter:
    router = APIRouter(tags=["websocket"])

    @router.websocket("/ws/documents")
    async def document_updates(websocket: WebSocket) -> None:
        await manager.connect(websocket)
        try:
            while True:
                message = await websocket.receive()
                if message.get("type") == "websocket.disconnect":
                    break
        except WebSocketDisconnect:
            pass
        finally:
            await manager.disconnect(websocket)

    return router
