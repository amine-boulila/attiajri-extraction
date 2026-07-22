from __future__ import annotations

import os
from pathlib import Path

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
    statement = select(DocumentRecord).where(DocumentRecord.absolute_path == absolute_path)
    return session.scalar(statement)


def insert_document_record(session: Session, filename: str, absolute_path: str) -> tuple[DocumentRecord, bool]:
    existing = get_document_by_path(session, absolute_path)
    if existing is not None:
        return existing, False

    document = DocumentRecord(
        filename=filename,
        absolute_path=absolute_path,
        status=DocumentStatus.NEW,
    )
    session.add(document)

    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        existing = get_document_by_path(session, absolute_path)
        if existing is not None:
            return existing, False
        raise

    session.refresh(document)
    return document, True
