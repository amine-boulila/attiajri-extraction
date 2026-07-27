from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[2]
WORKER_DIR = ROOT_DIR / "worker"

load_dotenv(ROOT_DIR / ".env")
load_dotenv(WORKER_DIR / ".env")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(extra="ignore", case_sensitive=False)

    app_name: str = Field(default="Worker")
    log_level: str = Field(default="INFO")
    database_url: str = Field(default="postgresql+psycopg://postgres:postgres@localhost:5432/document_service")
    redis_host: str = Field(default="localhost")
    redis_port: int = Field(default=6379)
    redis_queue_name: str = Field(default="document_processing")


@lru_cache
def get_settings() -> Settings:
    return Settings()
