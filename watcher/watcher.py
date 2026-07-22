from __future__ import annotations

import logging
import queue
import threading
import time
from pathlib import Path
from typing import Callable

from sqlalchemy.orm import Session, sessionmaker
from watchdog.events import FileSystemEvent, FileSystemEventHandler
from watchdog.observers import Observer

from .config import Settings
from .database import insert_document_record, normalize_absolute_path
from .errors import FileNotReadyError


class PDFEventHandler(FileSystemEventHandler):
    def __init__(self, enqueue_path: Callable[[Path], None]) -> None:
        self._enqueue_path = enqueue_path

    def on_created(self, event: FileSystemEvent) -> None:
        self._handle_event(event)

    def on_moved(self, event: FileSystemEvent) -> None:
        self._handle_event(event)

    def _handle_event(self, event: FileSystemEvent) -> None:
        if event.is_directory:
            return

        event_path = getattr(event, "dest_path", None) or getattr(event, "src_path", None)
        if not event_path:
            return

        path = Path(event_path)
        if path.suffix.lower() != ".pdf":
            return

        self._enqueue_path(path)


class WatcherService:
    def __init__(self, settings: Settings, session_factory: sessionmaker[Session]) -> None:
        self._settings = settings
        self._session_factory = session_factory
        self._logger = logging.getLogger(self.__class__.__name__)
        self._observer = Observer()
        self._queue: queue.Queue[Path] = queue.Queue()
        self._stop_event = threading.Event()
        self._worker_thread = threading.Thread(target=self._worker_loop, name="watcher-worker", daemon=True)
        self._pending_lock = threading.Lock()
        self._pending_paths: set[str] = set()

    def start(self) -> None:
        self._settings.watch_folder.mkdir(parents=True, exist_ok=True)
        self._observer.schedule(PDFEventHandler(self.enqueue_path), str(self._settings.watch_folder), recursive=False)
        self._observer.start()
        self._worker_thread.start()
        self._logger.info("Watching folder %s", self._settings.watch_folder)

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
        self._wait_until_ready(path)

        with self._session_factory() as session:
            document, created = insert_document_record(
                session=session,
                filename=path.name,
                absolute_path=normalized_path,
            )

        if created:
            self._logger.info("Inserted document id=%s path=%s", document.id, document.absolute_path)
        else:
            self._logger.info("Duplicate document ignored path=%s", document.absolute_path)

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
