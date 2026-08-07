export type DossierStatus =
  | "VALIDATED"
  | "PENDING REVIEW"
  | "EXTRACTED"
  | "OCR IN PROGRESS"
  | "CRITICAL ERROR";

export interface ExtractedField {
  value: string;
  confidence?: number;
  warning?: string;
}

export interface Dossier {
  id: string;
  backendId?: number;
  filename?: string;
  borrowerName: string;
  borrowerInitials?: string;
  propertyType: string;
  propertyAddress: string;
  loanAmount: string;
  surfaceArea: string;
  constructionDate: string;
  documentRef: string;
  dateProcessed: string;
  status: DossierStatus;
  confidence?: number;
  borrowerField?: ExtractedField;
  addressField?: ExtractedField;
  loanField?: ExtractedField;
  surfaceField?: ExtractedField;
  constructionField?: ExtractedField;
  notes?: string;
  rawResult?: Record<string, any> | null;
  backendStatus?: BackendDocumentStatus;
  uploadedAt?: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  type: "created" | "updated" | "deleted" | "info";
  status?: BackendDocumentStatus;
  documentId?: number;
  read: boolean;
}

export interface UserProfile {
  firstName: string;
  lastName: string;
  job: string;
  avatarUrl: string;
}

export const DEFAULT_USER_PROFILE: UserProfile = {
  firstName: "Amine",
  lastName: "Boulila",
  job: "Ai Intern",
  avatarUrl:
    "https://media.licdn.com/dms/image/v2/D4E03AQF8BEpdUWjbSQ/profile-displayphoto-shrink_800_800/profile-displayphoto-shrink_800_800/0/1730918701211?e=1787788800&v=beta&t=kMu79VRNrqFP7JH-H8GUOnyVemNrzL_EHGWYJIjOA7c",
};

export function getUserProfileFromStorage(): UserProfile {
  try {
    const data = localStorage.getItem("attijari_user_profile");
    if (data) {
      const parsed = JSON.parse(data);
      if (parsed.lastName === "Mansouri") {
        return DEFAULT_USER_PROFILE;
      }
      return parsed;
    }
  } catch {
    // fallback
  }
  return DEFAULT_USER_PROFILE;
}

export function saveUserProfileToStorage(profile: UserProfile): void {
  try {
    localStorage.setItem("attijari_user_profile", JSON.stringify(profile));
  } catch (err) {
    console.warn("Failed to persist user profile JSON to localStorage", err);
  }
}

export interface ProcessingPipelineStage {
  name: string;
  status: "Live" | "Stable" | "Heavy Load";
  docsPerMin: number;
  percentage: number;
  color: string;
}

export type ActiveTab = "dashboard" | "documents" | "upload" | "review" | "settings";

// --- Document Service Backend Types ---
export type BackendDocumentStatus = "pending" | "processing" | "done" | "failed";

export interface BackendDocument {
  id: number;
  filename: string;
  filepath: string;
  status: BackendDocumentStatus;
  error_message?: string | null;
  raw_result?: Record<string, any> | null;
  is_active: boolean;
  uploaded_at: string;
  processed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface BackendDocumentListResponse {
  items: BackendDocument[];
  total: number;
  page: number;
  page_size: number;
}

export interface BackendStatistics {
  total_documents: number;
  pending: number;
  processing: number;
  done: number;
  failed: number;
  active_documents: number;
  inactive_documents: number;
}

export type WebSocketEvent =
  | { event: "document_created"; document: BackendDocument }
  | { event: "document_updated"; document: BackendDocument }
  | { event: "document_deleted"; id: number };

export function backendDocumentToDossier(doc: BackendDocument): Dossier {
  const raw = doc.raw_result || {};

  const borrowerName =
    raw["Ref IDC"] ||
    raw["Réf. IDC / Client"] ||
    raw["borrowerName"] ||
    raw["Source"] ||
    doc.filename.replace(/\.pdf$/i, "");

  const borrowerInitials =
    borrowerName
      .split(" ")
      .map((n: string) => n[0])
      .filter(Boolean)
      .join("")
      .substring(0, 2)
      .toUpperCase() || "AT";

  const propertyAddress =
    raw["Adresse Complète"] ||
    raw["Adresse du Bien"] ||
    raw["propertyAddress"] ||
    "Adresse non spécifiée";

  const loanAmount =
    raw["Montant Prêt"] ||
    raw["loanAmount"] ||
    "N/A";

  const surfaceArea =
    raw["Superficie"] ||
    raw["Superficie Habitable (m²)"] ||
    raw["surfaceArea"] ||
    "N/A";

  const constructionDate =
    raw["Date Construction"] ||
    raw["constructionDate"] ||
    "N/A";

  const propertyType =
    raw["Nature du Bien"] ||
    raw["propertyType"] ||
    "Immobilier Hypothécaire";

  let status: DossierStatus = "PENDING REVIEW";
  if (doc.status === "done") {
    status = "VALIDATED";
  } else if (doc.status === "processing") {
    status = "OCR IN PROGRESS";
  } else if (doc.status === "failed") {
    status = "CRITICAL ERROR";
  } else if (doc.status === "pending") {
    status = "PENDING REVIEW";
  }

  const notesParts: string[] = [];
  if (raw["Usage"]) notesParts.push(`Usage: ${raw["Usage"]}`);
  if (raw["Composition"]) notesParts.push(`Composition: ${raw["Composition"]}`);
  if (raw["Étage"]) notesParts.push(`Étage: ${raw["Étage"]}`);
  if (raw["N° Compte"]) notesParts.push(`N° Compte: ${raw["N° Compte"]}`);

  const notesText =
    doc.error_message ||
    (notesParts.length > 0 ? notesParts.join(" • ") : doc.status === "done" ? "Extrait avec succès via Worker IA" : `Statut pipeline: ${doc.status}`);

  return {
    id: `#DOC-${doc.id}`,
    backendId: doc.id,
    filename: doc.filename,
    borrowerName,
    borrowerInitials,
    propertyType,
    propertyAddress,
    loanAmount,
    surfaceArea,
    constructionDate,
    documentRef: `ATTI-${doc.id}-${doc.filename}`,
    dateProcessed: doc.processed_at
      ? new Date(doc.processed_at).toLocaleString("fr-FR")
      : new Date(doc.uploaded_at).toLocaleString("fr-FR"),
    status,
    borrowerField: { value: borrowerName },
    addressField: { value: propertyAddress },
    loanField: { value: loanAmount },
    surfaceField: { value: surfaceArea },
    constructionField: { value: constructionDate },
    notes: notesText,
    rawResult: doc.raw_result,
    backendStatus: doc.status,
    uploadedAt: doc.uploaded_at,
  };
}
