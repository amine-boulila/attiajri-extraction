from __future__ import annotations


class WatcherError(Exception):
    """Base class for watcher failures."""


class FileNotReadyError(WatcherError):
    """Raised when a PDF never becomes stable enough to process."""


class DuplicateDocumentError(WatcherError):
    """Raised when a document is already stored in the database."""
