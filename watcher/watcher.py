from __future__ import annotations

import logging
import queue
import threading
import time
from pathlib import Path
from typing import Callable

from sqlalchemy.orm import Session, sessionmaker
from watchdog.events import FileSystemEvent, FileSystemEventHandler
from watchdog.observers.polling import PollingObserver

from .config import Settings
from .database import insert_document_record, mark_document_deleted, normalize_absolute_path
from .errors import FileNotReadyError
from .redis_queue import RedisQueueProducer


class PDFEventHandler(FileSystemEventHandler):
    def __init__(self, watch_folder: Path, enqueue_create: Callable[[Path], None], enqueue_delete: Callable[[Path], None]) -> None:
        self._watch_folder = watch_folder.resolve()
        self._enqueue_create = enqueue_create
        self._enqueue_delete = enqueue_delete

    def on_created(self, event: FileSystemEvent) -> None:
        self._handle_create_event(event)

    def on_moved(self, event: FileSystemEvent) -> None:
        self._handle_move_event(event)

    def on_deleted(self, event: FileSystemEvent) -> None:
        self._handle_delete_event(event)

    def _handle_create_event(self, event: FileSystemEvent) -> None:
        if event.is_directory:
            return

        event_path = getattr(event, "src_path", None)
        if not event_path:
            return

        path = Path(event_path)
        if not self._is_inside_watch_folder(path) or path.suffix.lower() != ".pdf":
            return

        self._enqueue_create(path)

    def _handle_move_event(self, event: FileSystemEvent) -> None:
        if event.is_directory:
            return

        src_path = getattr(event, "src_path", None)
        dest_path = getattr(event, "dest_path", None)

        if src_path:
            source = Path(src_path)
            if self._is_inside_watch_folder(source) and source.suffix.lower() == ".pdf":
                self._enqueue_delete(source)

        if dest_path:
            destination = Path(dest_path)
            if self._is_inside_watch_folder(destination) and destination.suffix.lower() == ".pdf":
                self._enqueue_create(destination)

    def _handle_delete_event(self, event: FileSystemEvent) -> None:
        if event.is_directory:
            return

        event_path = getattr(event, "src_path", None)
        if not event_path:
            return

        path = Path(event_path)
        if not self._is_inside_watch_folder(path) or path.suffix.lower() != ".pdf":
            return

        self._enqueue_delete(path)

    def _is_inside_watch_folder(self, path: Path) -> bool:
        try:
            resolved_path = path.resolve()
        except OSError:
            return False

        return resolved_path == self._watch_folder or self._watch_folder in resolved_path.parents


class WatcherService:
    def __init__(
        self,
        settings: Settings,
        session_factory: sessionmaker[Session],
        queue_producer: RedisQueueProducer,
    ) -> None:
        self._settings = settings
        self._session_factory = session_factory
        self._queue_producer = queue_producer
        self._logger = logging.getLogger(self.__class__.__name__)
        self._observer = PollingObserver()
        self._queue: queue.Queue[Path] = queue.Queue()
        self._stop_event = threading.Event()
        self._worker_thread = threading.Thread(target=self._worker_loop, name="watcher-worker", daemon=True)
        self._pending_lock = threading.Lock()
        self._pending_paths: set[str] = set()

    def start(self) -> None:
        self._settings.watch_folder.mkdir(parents=True, exist_ok=True)
        self._observer.schedule(
            PDFEventHandler(self._settings.watch_folder, self.enqueue_path, self.enqueue_delete_path),
            str(self._settings.watch_folder),
            recursive=False,
        )
        self._observer.start()
        self._worker_thread.start()
        self._logger.info("Watching folder %s", self._settings.watch_folder)

        # Initial scan of existing PDF files in watch_folder
        self._scan_existing_files()

    def _scan_existing_files(self) -> None:
        try:
            for pdf_file in self._settings.watch_folder.glob("*.pdf"):
                if pdf_file.is_file():
                    self._logger.info("Startup scan found PDF file: %s", pdf_file)
                    self.enqueue_path(pdf_file)
        except Exception:
            self._logger.exception("Error during initial directory scan")

    def stop(self) -> None:
        self._stop_event.set()
        self._observer.stop()
        self._observer.join(timeout=10)
        self._worker_thread.join(timeout=10)

    def run_forever(self) -> None:
        try:
            while not self._stop_event.is_set():
                time.sleep(0.5)
        except KeyboardInterrupt:
            self._logger.info("Shutdown requested")
        finally:
            self.stop()

    def enqueue_path(self, path: Path) -> None:
        normalized_path = normalize_absolute_path(path)
        with self._pending_lock:
            if normalized_path in self._pending_paths:
                return
            self._pending_paths.add(normalized_path)

        self._logger.info("Detected PDF file %s", normalized_path)
        self._queue.put(path)

    def enqueue_delete_path(self, path: Path) -> None:
        normalized_path = normalize_absolute_path(path)
        with self._pending_lock:
            if normalized_path in self._pending_paths:
                return
            self._pending_paths.add(normalized_path)

        self._logger.info("Detected deleted PDF file %s", normalized_path)
        self._queue.put(path)

    def _worker_loop(self) -> None:
        while not self._stop_event.is_set():
            try:
                path = self._queue.get(timeout=0.5)
            except queue.Empty:
                continue

            try:
                self._process_file(path)
            except Exception:
                self._logger.exception("Failed to process %s", path)
            finally:
                normalized_path = normalize_absolute_path(path)
                with self._pending_lock:
                    self._pending_paths.discard(normalized_path)
                self._queue.task_done()

    def _process_file(self, path: Path) -> None:
        normalized_path = normalize_absolute_path(path)

        if not path.exists():
            with self._session_factory() as session:
                document, updated = mark_document_deleted(session, normalized_path)

            if document is None:
                self._logger.info("Deleted PDF ignored because no record exists path=%s", normalized_path)
            elif updated:
                self._logger.info("Marked document id=%s inactive path=%s", document.id, document.filepath)
            else:
                self._logger.info("Deleted PDF already inactive path=%s", document.filepath)
            return

        self._wait_until_ready(path)

        with self._session_factory() as session:
            document, changed = insert_document_record(
                session=session,
                filename=path.name,
                absolute_path=normalized_path,
            )

        if changed:
            self._logger.info("Inserted or reactivated document id=%s path=%s", document.id, document.filepath)
            self._queue_producer.enqueue_document(document.id)
            self._logger.info("Queued document id=%s for processing", document.id)
        else:
            self._logger.info("Duplicate document ignored path=%s", document.filepath)

    def _wait_until_ready(self, path: Path) -> None:
        started_at = time.monotonic()
        previous_signature: tuple[int, int] | None = None
        stable_reads = 0

        while True:
            if not path.exists() or not path.is_file():
                raise FileNotReadyError(f"File does not exist or is not a regular file: {path}")

            current_stat = path.stat()
            current_signature = (current_stat.st_size, current_stat.st_mtime_ns)

            if current_stat.st_size > 0 and current_signature == previous_signature:
                stable_reads += 1
                if stable_reads >= self._settings.file_stability_required_reads:
                    return
            else:
                previous_signature = current_signature
                stable_reads = 1

            if time.monotonic() - started_at > self._settings.file_stability_timeout_seconds:
                raise FileNotReadyError(f"Timed out waiting for stable file copy: {path}")

            time.sleep(self._settings.polling_interval_seconds)
