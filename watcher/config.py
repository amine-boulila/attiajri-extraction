from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


def _resolve_path(raw_value: str | None, default: Path) -> Path:
    path = Path(raw_value).expanduser() if raw_value else default
    if not path.is_absolute():
        path = BASE_DIR / path
    return path.resolve()


def _env_float(name: str, default: float) -> float:
    raw_value = os.getenv(name)
    if raw_value is None:
        return default
    try:
        return float(raw_value)
    except ValueError:
        return default


def _env_int(name: str, default: int) -> int:
    raw_value = os.getenv(name)
    if raw_value is None:
        return default
    try:
        return int(raw_value)
    except ValueError:
        return default


def _build_database_url() -> str:
    database_url = os.getenv("DATABASE_URL")
    if database_url:
        return database_url

    user = os.getenv("POSTGRES_USER", os.getenv("PGUSER", "postgres"))
    password = os.getenv("POSTGRES_PASSWORD", os.getenv("PGPASSWORD", ""))
    host = os.getenv("POSTGRES_HOST", os.getenv("PGHOST", "127.0.0.1"))
    port = os.getenv("POSTGRES_PORT", os.getenv("PGPORT", "5432"))
    database = os.getenv("POSTGRES_DB", os.getenv("PGDATABASE", "postgres"))

    auth = f"{user}:{password}" if password else user
    return f"postgresql+psycopg://{auth}@{host}:{port}/{database}"


@dataclass(frozen=True, slots=True)
class Settings:
    watch_folder: Path
    database_url: str
    redis_host: str
    redis_port: int
    redis_queue_name: str
    polling_interval_seconds: float
    file_stability_timeout_seconds: float
    file_stability_required_reads: int
    log_level: str


def load_settings() -> Settings:
    watch_folder = _resolve_path(os.getenv("WATCH_FOLDER"), BASE_DIR / "incoming")
    database_url = _build_database_url()

    return Settings(
        watch_folder=watch_folder,
        database_url=database_url,
        redis_host=os.getenv("REDIS_HOST", "localhost"),
        redis_port=_env_int("REDIS_PORT", 6379),
        redis_queue_name=os.getenv("REDIS_QUEUE_NAME", "document_processing"),
        polling_interval_seconds=_env_float("POLLING_INTERVAL_SECONDS", 1.0),
        file_stability_timeout_seconds=_env_float("FILE_STABILITY_TIMEOUT_SECONDS", 300.0),
        file_stability_required_reads=_env_int("FILE_STABILITY_REQUIRED_READS", 2),
        log_level=os.getenv("LOG_LEVEL", "INFO").strip().upper(),
    )
