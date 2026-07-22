from __future__ import annotations


class BackendExtractionError(Exception):
    """Base class for backend extraction failures."""


class OCRProcessingError(BackendExtractionError):
    """Raised when PDF rendering or OCR cannot produce text."""


class OllamaConnectionError(BackendExtractionError):
    """Raised when the local Ollama service cannot be reached or returns an API error."""


class InvalidModelOutputError(BackendExtractionError):
    """Raised when Qwen returns content that cannot be parsed as the expected JSON."""


class UnexpectedProcessingError(BackendExtractionError):
    """Raised for unexpected pipeline failures."""

