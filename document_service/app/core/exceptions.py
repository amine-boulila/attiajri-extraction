from __future__ import annotations


class DocumentServiceError(Exception):
    """Base class for document service errors."""


class DocumentNotFoundError(DocumentServiceError):
    """Raised when a document does not exist."""


class DocumentValidationError(DocumentServiceError):
    """Raised when request data is invalid for the service layer."""


class DocumentDatabaseError(DocumentServiceError):
    """Raised when a database operation fails."""
