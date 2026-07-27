from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.core.enums import DocumentStatus


class DocumentBase(BaseModel):
    filename: str
    filepath: str
    status: DocumentStatus
    error_message: str | None = None
    raw_result: dict[str, Any] | None = None
    is_active: bool
    uploaded_at: datetime
    processed_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class DocumentRead(DocumentBase):
    model_config = ConfigDict(from_attributes=True)
    id: int


class DocumentUpdate(BaseModel):
    status: DocumentStatus | None = None
    error_message: str | None = None
    raw_result: dict[str, Any] | None = None
    processed_at: datetime | None = None
    is_active: bool | None = None


class DocumentListResponse(BaseModel):
    items: list[DocumentRead]
    total: int = Field(ge=0)
    page: int = Field(ge=1)
    page_size: int = Field(ge=1)


class DocumentStatisticsResponse(BaseModel):
    total_documents: int = Field(ge=0)
    pending: int = Field(ge=0)
    processing: int = Field(ge=0)
    done: int = Field(ge=0)
    failed: int = Field(ge=0)
    active_documents: int = Field(ge=0)
    inactive_documents: int = Field(ge=0)


class HealthResponse(BaseModel):
    status: str = "ok"
