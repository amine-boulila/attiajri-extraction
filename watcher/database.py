from __future__ import annotations

import os
from pathlib import Path
from datetime import datetime, timezone
from typing import Literal

from sqlalchemy import create_engine, select
from sqlalchemy.engine import Engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from .models import Base, DocumentRecord, DocumentStatus


def create_database_engine(database_url: str) -> Engine:
    return create_engine(database_url, pool_pre_ping=True)


def create_session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def initialize_database(engine: Engine) -> None:
    Base.metadata.create_all(bind=engine)


def normalize_absolute_path(path: Path) -> str:
    return os.path.normcase(str(path.resolve()))


def get_document_by_path(session: Session, absolute_path: str) -> DocumentRecord | None:
    statement = select(DocumentRecord).where(DocumentRecord.filepath == absolute_path)
    return session.scalar(statement)


def insert_document_record(session: Session, filename: str, absolute_path: str) -> tuple[DocumentRecord, bool]:
    action: Literal["inserted", "duplicate", "reactivated"]
    existing = get_document_by_path(session, absolute_path)
    if existing is not None:
        if existing.is_active:
            return existing, False

        existing.filename = filename
        existing.is_active = True
        existing.status = DocumentStatus.pending.value
        existing.error_message = None
        existing.raw_result = None
        existing.processed_at = None
        session.commit()
        session.refresh(existing)
        return existing, True

    document = DocumentRecord(
        filename=filename,
        filepath=absolute_path,
        is_active=True,
        status=DocumentStatus.pending.value,
    )
    session.add(document)

    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        existing = get_document_by_path(session, absolute_path)
        if existing is not None:
            if existing.is_active:
                return existing, False

            existing.filename = filename
            existing.is_active = True
            existing.status = DocumentStatus.pending.value
            existing.error_message = None
            existing.raw_result = None
            existing.processed_at = None
            session.commit()
            session.refresh(existing)
            return existing, True

        raise

    session.refresh(document)
    return document, True


def mark_document_deleted(session: Session, absolute_path: str) -> tuple[DocumentRecord | None, bool]:
    document = get_document_by_path(session, absolute_path)
    if document is None:
        return None, False

    if not document.is_active:
        return document, False

    document.is_active = False
    document.error_message = None
    document.processed_at = None
    session.commit()
    session.refresh(document)
    return document, True
