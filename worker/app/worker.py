from __future__ import annotations

import json
import logging
import signal
import threading
import time
from datetime import datetime, timezone
import sys
from pathlib import Path
from typing import Any

CURRENT_DIR = Path(__file__).resolve().parent
REPO_ROOT = CURRENT_DIR.parent.parent

for path in (str(REPO_ROOT / "pipeline" / "src"), str(CURRENT_DIR)):
    if path in sys.path:
        sys.path.remove(path)
sys.path[:0] = [str(CURRENT_DIR), str(REPO_ROOT / "pipeline" / "src")]

from worker_config import Settings, get_settings
from database import create_session_factory, session_scope
from models import Document, DocumentStatus
from redis_queue import RedisError, RedisQueueConsumer
from services.processor import DocumentProcessor


logger = logging.getLogger(__name__)


class WorkerService:
    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()
        self.stop_event = threading.Event()
        self.session_factory = create_session_factory(self.settings.database_url)
        self.queue = RedisQueueConsumer(self.settings)
        self.processor = DocumentProcessor()

    def start(self) -> None:
        logger.info("worker started")
        self.queue.connect()
        logger.info("connected to Redis")

    def stop(self, *_: Any) -> None:
        logger.info("shutdown signal received")
        self.stop_event.set()

    def run_forever(self) -> int:
        self.start()

        while not self.stop_event.is_set():
            try:
                payload = self.queue.wait_for_job(self.stop_event)
            except RedisError:
                logger.exception("Redis error while waiting for jobs")
                time.sleep(1)
                continue

            if payload is None:
                continue

            logger.info("job received")
            self.handle_job(payload)

        return 0

    def handle_job(self, payload: str) -> None:
        payload = payload.strip()
        if not payload:
            logger.error("Received empty job payload from Redis")
            return

        try:
            job = json.loads(payload)
        except json.JSONDecodeError:
            logger.error("Received invalid JSON job payload: %r", payload)
            return

        document_id = job.get("document_id")
        try:
            document_id = int(document_id)
        except (TypeError, ValueError):
            logger.error("Job payload is missing a valid document_id")
            return

        document = self._mark_document_processing(document_id)
        if document is None:
            return

        logger.info("document processing started", extra={"document_id": document_id})

        try:
            result = self.processor.process_document(document)
        except Exception as error:
            self._mark_document_failed(document_id, error)
            logger.exception("document failed", extra={"document_id": document_id})
            return

        self._mark_document_done(document_id, result)
        logger.info("document completed", extra={"document_id": document_id})

    def _mark_document_processing(self, document_id: int) -> Any | None:
        try:
            with session_scope(self.session_factory) as session:
                document = session.get(Document, document_id)
                if document is None:
                    logger.error("Document not found", extra={"document_id": document_id})
                    return None

                if document.status != DocumentStatus.pending.value:
                    logger.info(
                        "Skipping document that is not pending",
                        extra={"document_id": document_id, "status": document.status},
                    )
                    return None

                document.status = DocumentStatus.processing.value
                document.error_message = None
                document.raw_result = None
                session.commit()
                session.refresh(document)
                return document
        except Exception:
            logger.exception("Failed to mark document as processing", extra={"document_id": document_id})
            return None

    def _mark_document_done(self, document_id: int, result: dict[str, Any]) -> None:
        try:
            with session_scope(self.session_factory) as session:
                document = session.get(Document, document_id)
                if document is None:
                    logger.error("Document not found while completing job", extra={"document_id": document_id})
                    return

                document.status = DocumentStatus.done.value
                document.raw_result = result
                document.error_message = None
                document.processed_at = datetime.now(timezone.utc)
                session.commit()
        except Exception:
            logger.exception("Failed to mark document as done", extra={"document_id": document_id})

    def _mark_document_failed(self, document_id: int, error: Exception) -> None:
        error_message = f"{error.__class__.__name__}: {error}" if str(error) else error.__class__.__name__

        try:
            with session_scope(self.session_factory) as session:
                document = session.get(Document, document_id)
                if document is None:
                    logger.error("Document not found while marking failure", extra={"document_id": document_id})
                    return

                document.status = DocumentStatus.failed.value
                document.error_message = error_message
                document.raw_result = None
                session.commit()
        except Exception:
            logger.exception("Failed to mark document as failed", extra={"document_id": document_id})


def configure_logging(level_name: str) -> None:
    logging.basicConfig(
        level=getattr(logging, level_name.upper(), logging.INFO),
        format="%(asctime)s %(levelname)s %(name)s - %(message)s",
    )


def main() -> int:
    settings = get_settings()
    configure_logging(settings.log_level)

    worker = WorkerService(settings=settings)

    signal_handlers: list[tuple[int, Any]] = [(signal.SIGINT, worker.stop)]
    if hasattr(signal, "SIGTERM"):
        signal_handlers.append((signal.SIGTERM, worker.stop))

    for signum, handler in signal_handlers:
        signal.signal(signum, handler)

    try:
        return worker.run_forever()
    finally:
        worker.stop_event.set()


if __name__ == "__main__":
    raise SystemExit(main())
