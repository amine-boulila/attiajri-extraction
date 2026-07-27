from __future__ import annotations

from fastapi import Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.repositories.document_repository import DocumentRepository
from app.services.document_service import DocumentService


def get_document_repository(session: Session = Depends(get_db)) -> DocumentRepository:
    return DocumentRepository(session)


def get_document_service(repository: DocumentRepository = Depends(get_document_repository)) -> DocumentService:
    return DocumentService(repository)
