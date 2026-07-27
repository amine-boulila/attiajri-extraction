from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = Field(default="Document Service")
    app_version: str = Field(default="1.0.0")
    app_env: str = Field(default="development")
    log_level: str = Field(default="INFO")
    database_url: str = Field(default="postgresql+psycopg://postgres:postgres@localhost:5432/document_service")
    postgres_document_events_channel: str = Field(default="document_events")
    postgres_reconnect_delay_seconds: float = Field(default=5.0, ge=0.1)
    api_host: str = Field(default="0.0.0.0")
    api_port: int = Field(default=8001)
    docs_url: str = Field(default="/docs")
    openapi_url: str = Field(default="/openapi.json")
    redoc_url: str | None = Field(default="/redoc")


@lru_cache
def get_settings() -> Settings:
    return Settings()
