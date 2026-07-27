from __future__ import annotations

from typing import Any, Literal

from sqlalchemy import Select, asc, desc, func, select
from sqlalchemy.orm import Session

from app.core.enums import DocumentStatus
from app.models.document import Document


class DocumentRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def list_documents(
        self,
        *,
        status: DocumentStatus | None,
        filename: str | None,
        is_active: bool | None,
        sort_by: Literal["uploaded_at", "processed_at", "created_at"],
        sort_order: Literal["asc", "desc"],
        offset: int,
        limit: int,
    ) -> tuple[list[Document], int]:
        filters = []
        if status is not None:
            filters.append(Document.status == status.value)
        if filename:
            filters.append(Document.filename.ilike(f"%{filename}%"))
        if is_active is not None:
            filters.append(Document.is_active.is_(is_active))

        sort_column = self._get_sort_column(sort_by)
        order_expression = asc(sort_column) if sort_order == "asc" else desc(sort_column)

        items_statement = (
            select(Document)
            .where(*filters)
            .order_by(order_expression, desc(Document.id))
            .offset(offset)
            .limit(limit)
        )
        count_statement = select(func.count(Document.id)).where(*filters)

        items = list(self.session.scalars(items_statement).all())
        total = int(self.session.scalar(count_statement) or 0)
        return items, total

    def get_by_id(self, document_id: int) -> Document | None:
        return self.session.get(Document, document_id)

    def update_by_id(self, document_id: int, values: dict[str, Any]) -> Document | None:
        document = self.get_by_id(document_id)
        if document is None:
            return None

        for field_name, field_value in values.items():
            setattr(document, field_name, field_value)

        self.session.commit()
        self.session.refresh(document)
        return document

    def soft_delete_by_id(self, document_id: int) -> Document | None:
        document = self.get_by_id(document_id)
        if document is None:
            return None

        document.is_active = False
        self.session.commit()
        self.session.refresh(document)
        return document

    def get_statistics(self) -> dict[str, int]:
        statement = select(
            func.count(Document.id),
            func.count().filter(Document.status == DocumentStatus.pending.value),
            func.count().filter(Document.status == DocumentStatus.processing.value),
            func.count().filter(Document.status == DocumentStatus.done.value),
            func.count().filter(Document.status == DocumentStatus.failed.value),
            func.count().filter(Document.is_active.is_(True)),
            func.count().filter(Document.is_active.is_(False)),
        )
        row = self.session.execute(statement).one()
        return {
            "total_documents": int(row[0] or 0),
            "pending": int(row[1] or 0),
            "processing": int(row[2] or 0),
            "done": int(row[3] or 0),
            "failed": int(row[4] or 0),
            "active_documents": int(row[5] or 0),
            "inactive_documents": int(row[6] or 0),
        }

    @staticmethod
    def _get_sort_column(sort_by: str):
        mapping = {
            "uploaded_at": Document.uploaded_at,
            "processed_at": Document.processed_at,
            "created_at": Document.created_at,
        }
        return mapping[sort_by]
