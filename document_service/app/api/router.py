from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Query, Response, status

from app.api.deps import get_document_service
from app.core.enums import DocumentStatus
from app.schemas.document import (
    DocumentListResponse,
    DocumentRead,
    DocumentStatisticsResponse,
    DocumentUpdate,
    HealthResponse,
)
from app.services.document_service import DocumentService

router = APIRouter()


@router.get("/health", response_model=HealthResponse, tags=["health"])
def health() -> HealthResponse:
    return HealthResponse()


@router.get("/documents", response_model=DocumentListResponse, tags=["documents"])
def list_documents(
    status_filter: DocumentStatus | None = Query(default=None, alias="status"),
    filename: str | None = Query(default=None, min_length=1),
    is_active: bool | None = Query(default=None),
    sort_by: Literal["uploaded_at", "processed_at", "created_at"] = Query(default="uploaded_at"),
    sort_order: Literal["asc", "desc"] = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    service: DocumentService = Depends(get_document_service),
) -> DocumentListResponse:
    items, total = service.list_documents(
        status=status_filter,
        filename=filename,
        is_active=is_active,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )
    return DocumentListResponse(items=items, total=total, page=page, page_size=page_size)


@router.get("/documents/{id}", response_model=DocumentRead, tags=["documents"])
def get_document(id: int, service: DocumentService = Depends(get_document_service)) -> DocumentRead:
    return service.get_document(id)


@router.patch("/documents/{id}", response_model=DocumentRead, tags=["documents"])
def update_document(
    id: int,
    payload: DocumentUpdate,
    service: DocumentService = Depends(get_document_service),
) -> DocumentRead:
    return service.update_document(id, payload)


@router.delete("/documents/{id}", status_code=status.HTTP_204_NO_CONTENT, tags=["documents"])
def delete_document(id: int, service: DocumentService = Depends(get_document_service)) -> Response:
    service.delete_document(id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/statistics", response_model=DocumentStatisticsResponse, tags=["statistics"])
def statistics(service: DocumentService = Depends(get_document_service)) -> DocumentStatisticsResponse:
    return service.get_statistics()
