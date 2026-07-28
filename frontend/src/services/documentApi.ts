import {
  BackendDocument,
  BackendDocumentListResponse,
  BackendStatistics,
  BackendDocumentStatus,
} from "../types";

const API_BASE_URL = "/api";

export async function fetchBackendDocuments(params?: {
  status?: BackendDocumentStatus;
  filename?: string;
  isActive?: boolean;
  sortBy?: "uploaded_at" | "processed_at" | "created_at";
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}): Promise<BackendDocumentListResponse> {
  const query = new URLSearchParams();
  if (params?.status) query.set("status", params.status);
  if (params?.filename) query.set("filename", params.filename);
  if (params?.isActive !== undefined) query.set("is_active", params.isActive.toString());
  if (params?.sortBy) query.set("sort_by", params.sortBy);
  if (params?.sortOrder) query.set("sort_order", params.sortOrder);
  query.set("page", (params?.page || 1).toString());
  query.set("page_size", (params?.pageSize || 10).toString());

  const response = await fetch(`${API_BASE_URL}/documents?${query.toString()}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch documents: ${response.statusText}`);
  }
  return response.json();
}

export async function fetchBackendDocumentById(id: number): Promise<BackendDocument> {
  const response = await fetch(`${API_BASE_URL}/documents/${id}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch document #${id}: ${response.statusText}`);
  }
  return response.json();
}

export async function fetchBackendStatistics(): Promise<BackendStatistics> {
  const response = await fetch(`${API_BASE_URL}/statistics`);
  if (!response.ok) {
    throw new Error(`Failed to fetch statistics: ${response.statusText}`);
  }
  return response.json();
}

export async function updateBackendDocument(
  id: number,
  payload: {
    status?: BackendDocumentStatus;
    raw_result?: Record<string, any>;
    error_message?: string;
    is_active?: boolean;
  }
): Promise<BackendDocument> {
  const response = await fetch(`${API_BASE_URL}/documents/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(`Failed to update document #${id}: ${response.statusText}`);
  }
  return response.json();
}

export async function deleteBackendDocument(id: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/documents/${id}`, {
    method: "DELETE",
  });
  if (!response.ok) {
    throw new Error(`Failed to delete document #${id}: ${response.statusText}`);
  }
}
