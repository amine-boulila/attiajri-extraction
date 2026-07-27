from __future__ import annotations

from typing import Literal

from sqlalchemy.exc import SQLAlchemyError

from app.core.enums import DocumentStatus
from app.core.exceptions import DocumentDatabaseError, DocumentNotFoundError, DocumentValidationError
from app.repositories.document_repository import DocumentRepository
from app.schemas.document import DocumentRead, DocumentStatisticsResponse, DocumentUpdate


class DocumentService:
    def __init__(self, repository: DocumentRepository) -> None:
        self.repository = repository

    def list_documents(
        self,
        *,
        status: DocumentStatus | None,
        filename: str | None,
        is_active: bool | None,
        sort_by: Literal["uploaded_at", "processed_at", "created_at"],
        sort_order: Literal["asc", "desc"],
        page: int,
        page_size: int,
    ) -> tuple[list[DocumentRead], int]:
        offset = (page - 1) * page_size
        try:
            documents, total = self.repository.list_documents(
                status=status,
                filename=filename,
                is_active=is_active,
                sort_by=sort_by,
                sort_order=sort_order,
                offset=offset,
                limit=page_size,
            )
        except (KeyError, SQLAlchemyError) as error:
            raise DocumentDatabaseError("Failed to list documents.") from error

        return [DocumentRead.model_validate(document) for document in documents], total

    def get_document(self, document_id: int) -> DocumentRead:
        document = self.repository.get_by_id(document_id)
        if document is None:
            raise DocumentNotFoundError(f"Document {document_id} not found.")
        return DocumentRead.model_validate(document)

    def update_document(self, document_id: int, update: DocumentUpdate) -> DocumentRead:
        if not update.model_fields_set:
            raise DocumentValidationError("At least one field must be provided for update.")

        values: dict[str, object] = {}
        if "status" in update.model_fields_set:
            if update.status is None:
                raise DocumentValidationError("status must be one of: pending, processing, done, failed.")
            values["status"] = update.status.value
        if "error_message" in update.model_fields_set:
            values["error_message"] = update.error_message
        if "raw_result" in update.model_fields_set:
            values["raw_result"] = update.raw_result
        if "processed_at" in update.model_fields_set:
            values["processed_at"] = update.processed_at
        if "is_active" in update.model_fields_set:
            if update.is_active is None:
                raise DocumentValidationError("is_active must be a boolean value.")
            values["is_active"] = update.is_active

        try:
            document = self.repository.update_by_id(document_id, values)
        except SQLAlchemyError as error:
            raise DocumentDatabaseError("Failed to update document.") from error

        if document is None:
            raise DocumentNotFoundError(f"Document {document_id} not found.")

        return DocumentRead.model_validate(document)

    def delete_document(self, document_id: int) -> None:
        try:
            document = self.repository.soft_delete_by_id(document_id)
        except SQLAlchemyError as error:
            raise DocumentDatabaseError("Failed to delete document.") from error

        if document is None:
            raise DocumentNotFoundError(f"Document {document_id} not found.")

    def get_statistics(self) -> DocumentStatisticsResponse:
        try:
            statistics = self.repository.get_statistics()
        except SQLAlchemyError as error:
            raise DocumentDatabaseError("Failed to fetch statistics.") from error

        return DocumentStatisticsResponse.model_validate(statistics)
