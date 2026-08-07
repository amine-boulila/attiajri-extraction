from __future__ import annotations

import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.api.router import router
from app.core.config import get_settings
from app.core.exceptions import DocumentDatabaseError, DocumentNotFoundError, DocumentServiceError, DocumentValidationError
from app.core.logging import setup_logging
from app.websocket.manager import ConnectionManager
from app.websocket.postgres_listener import PostgresDocumentEventListener
from app.websocket.router import create_documents_websocket_router

settings = get_settings()
setup_logging(settings.log_level)
logger = logging.getLogger(__name__)


def create_app() -> FastAPI:
    connection_manager = ConnectionManager()
    event_listener = PostgresDocumentEventListener(
        database_url=settings.database_url,
        channel=settings.postgres_document_events_channel,
        reconnect_delay_seconds=settings.postgres_reconnect_delay_seconds,
    )

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        application.state.document_connection_manager = connection_manager

        # Ensure PostgreSQL LISTEN/NOTIFY trigger exists on documents table
        try:
            from sqlalchemy import text
            from app.db.session import get_session_factory
            sf = get_session_factory()
            with sf() as session:
                session.execute(text("""
                    CREATE OR REPLACE FUNCTION notify_document_change()
                    RETURNS trigger AS $$
                    DECLARE
                        payload json;
                        doc_id bigint;
                    BEGIN
                        IF (TG_OP = 'UPDATE' AND NEW IS NOT DISTINCT FROM OLD) THEN
                            RETURN NULL;
                        END IF;
                        IF (TG_OP = 'DELETE') THEN doc_id := OLD.id; ELSE doc_id := NEW.id; END IF;
                        payload := json_build_object('operation', TG_OP, 'table', TG_TABLE_NAME, 'id', doc_id);
                        PERFORM pg_notify('document_events', payload::text);
                        RETURN NULL;
                    END;
                    $$ LANGUAGE plpgsql;

                    DROP TRIGGER IF EXISTS trigger_document_change ON documents;

                    CREATE TRIGGER trigger_document_change
                    AFTER INSERT OR UPDATE OR DELETE ON documents
                    FOR EACH ROW
                    EXECUTE FUNCTION notify_document_change();
                """))
                session.commit()
                logger.info("PostgreSQL document_events trigger verified/created successfully.")
        except Exception as err:
            logger.warning("Could not auto-create document_events trigger: %s", err)

        listener_task = asyncio.create_task(
            event_listener.run(connection_manager),
            name="document-event-listener",
        )
        listener_task.add_done_callback(_log_listener_task_result)
        application.state.document_event_listener_task = listener_task
        try:
            yield
        finally:
            await event_listener.stop()
            listener_task.cancel()
            with suppress(asyncio.CancelledError):
                await listener_task

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="Document management API with real-time PostgreSQL LISTEN/NOTIFY WebSockets.",
        docs_url=settings.docs_url,
        redoc_url=settings.redoc_url,
        openapi_url=settings.openapi_url,
        lifespan=lifespan,
    )
    application.include_router(router)
    application.include_router(create_documents_websocket_router(connection_manager))
    return application


app = create_app()


def _log_listener_task_result(task: asyncio.Task[None]) -> None:
    if task.cancelled():
        return

    error = task.exception()
    if error is not None:
        logger.error(
            "Document event listener stopped unexpectedly",
            exc_info=(type(error), error, error.__traceback__),
        )


@app.exception_handler(DocumentNotFoundError)
def document_not_found_handler(_: Request, exc: DocumentNotFoundError) -> JSONResponse:
    return JSONResponse(status_code=status.HTTP_404_NOT_FOUND, content={"detail": str(exc)})


@app.exception_handler(DocumentValidationError)
def document_validation_handler(_: Request, exc: DocumentValidationError) -> JSONResponse:
    return JSONResponse(status_code=status.HTTP_400_BAD_REQUEST, content={"detail": str(exc)})


@app.exception_handler(DocumentDatabaseError)
def document_database_handler(_: Request, exc: DocumentDatabaseError) -> JSONResponse:
    logger.exception("database_error")
    return JSONResponse(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, content={"detail": str(exc)})


@app.exception_handler(DocumentServiceError)
def document_service_handler(_: Request, exc: DocumentServiceError) -> JSONResponse:
    return JSONResponse(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, content={"detail": str(exc)})


@app.exception_handler(SQLAlchemyError)
def sqlalchemy_handler(_: Request, exc: SQLAlchemyError) -> JSONResponse:
    logger.exception("sqlalchemy_error")
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"detail": "Database is temporarily unavailable."},
    )
