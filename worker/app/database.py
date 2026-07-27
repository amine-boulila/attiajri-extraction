from __future__ import annotations

from contextlib import contextmanager
from functools import lru_cache
from typing import Any

try:
    from sqlalchemy import create_engine
    from sqlalchemy.engine import Engine
    from sqlalchemy.orm import Session, sessionmaker
except ImportError:  # pragma: no cover - surfaced when the worker starts without dependencies installed.
    create_engine = None
    Engine = Any
    Session = Any
    sessionmaker = None


@lru_cache
def create_engine_from_url(database_url: str) -> Engine:
    if create_engine is None:
        raise RuntimeError("sqlalchemy is not installed. Install worker requirements before starting the worker.")

    return create_engine(
        database_url,
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=10,
    )


def create_session_factory(database_url: str) -> sessionmaker[Session]:
    if sessionmaker is None:
        raise RuntimeError("sqlalchemy is not installed. Install worker requirements before starting the worker.")

    return sessionmaker(
        bind=create_engine_from_url(database_url),
        autoflush=False,
        expire_on_commit=False,
    )


@contextmanager
def session_scope(session_factory: sessionmaker[Session]):
    session = session_factory()
    try:
        yield session
    finally:
        session.close()