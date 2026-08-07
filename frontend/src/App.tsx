import { useState, useEffect, useCallback } from "react";
import { Sidebar } from "./components/Sidebar";
import { Header } from "./components/Header";
import { DashboardView } from "./components/DashboardView";
import { UploadView } from "./components/UploadView";
import { HistoryView } from "./components/HistoryView";
import { ReviewView } from "./components/ReviewView";
import { SettingsView } from "./components/SettingsView";
import { ReleaseNotesModal } from "./components/ReleaseNotesModal";
import {
  Dossier,
  ActiveTab,
  BackendStatistics,
  backendDocumentToDossier,
  WebSocketEvent,
  BackendDocumentStatus,
  AppNotification,
  UserProfile,
  getUserProfileFromStorage,
} from "./types";
import {
  fetchBackendDocuments,
  fetchBackendStatistics,
  fetchBackendDocumentById,
} from "./services/documentApi";
import { useDocumentWebSocket } from "./hooks/useDocumentWebSocket";

export function App() {
  const [dossiers, setDossiers] = useState<Dossier[]>([]);
  const [statistics, setStatistics] = useState<BackendStatistics | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [activeTab, setActiveTabState] = useState<ActiveTab>("dashboard");
  const [selectedDossier, setSelectedDossier] = useState<Dossier | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isReleaseNotesOpen, setIsReleaseNotesOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  const toggleSidebar = useCallback(() => {
    setIsSidebarOpen((prev) => !prev);
  }, []);

  // User profile state initialized from localStorage JSON
  const [userProfile, setUserProfile] = useState<UserProfile>(getUserProfileFromStorage);

  // Pagination & Status Filter state
  const [currentPage, setCurrentPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<BackendDocumentStatus | undefined>(undefined);
  const [totalServerDocuments, setTotalServerDocuments] = useState<number | undefined>(undefined);

  // Router helper: push browser URL state
  const navigateTo = useCallback((tab: ActiveTab, docId?: number | string) => {
    setActiveTabState(tab);
    let targetPath = `/${tab}`;
    if (tab === "review" && docId) {
      targetPath = `/documents/${docId}`;
    } else if (tab === "dashboard") {
      targetPath = "/";
    }

    if (window.location.pathname !== targetPath) {
      window.history.pushState({ tab, docId }, "", targetPath);
    }
  }, []);

  const setActiveTab = (tab: ActiveTab) => {
    navigateTo(tab);
  };

  // Load backend data from Document Service REST API (GET /documents & GET /statistics)
  const loadBackendData = useCallback(async (
    page: number = 1,
    currentFilter?: BackendDocumentStatus,
    currentQuery?: string
  ) => {
    setIsLoading(true);
    try {
      const [docsResponse, statsResponse] = await Promise.all([
        fetchBackendDocuments({
          page,
          pageSize: 10,
          status: currentFilter,
          filename: currentQuery?.trim() || undefined,
          sortBy: "uploaded_at",
          sortOrder: "desc",
        }),
        fetchBackendStatistics(),
      ]);

      setStatistics(statsResponse);
      setTotalServerDocuments(docsResponse.total);
      setCurrentPage(docsResponse.page);

      if (docsResponse.items) {
        const fetchedDossiers = docsResponse.items.map(backendDocumentToDossier);
        setDossiers(fetchedDossiers);
        if (fetchedDossiers.length > 0 && !selectedDossier) {
          setSelectedDossier(fetchedDossiers[0]);
        }
      }
    } catch (err) {
      console.warn("[App] Could not fetch documents from backend REST API:", err);
    } finally {
      setIsLoading(false);
    }
  }, [selectedDossier]);

  // Debounced search & status filter live trigger (400ms after user stops typing)
  useEffect(() => {
    const timer = setTimeout(() => {
      loadBackendData(1, statusFilter, searchQuery);
    }, 400);

    return () => clearTimeout(timer);
  }, [searchQuery, statusFilter, loadBackendData]);

  // Handle URL navigation / reload / refresh (e.g. /documents/9 or /documents)
  useEffect(() => {
    const handleLocation = async () => {
      const path = window.location.pathname;
      const docMatch = path.match(/^\/documents\/(\d+)$/);

      if (docMatch) {
        const docId = parseInt(docMatch[1], 10);
        try {
          const doc = await fetchBackendDocumentById(docId);
          const mapped = backendDocumentToDossier(doc);
          setSelectedDossier(mapped);
          setActiveTabState("review");
        } catch {
          setActiveTabState("documents");
        }
      } else if (path.startsWith("/documents")) {
        setActiveTabState("documents");
      } else if (path.startsWith("/upload")) {
        setActiveTabState("upload");
      } else if (path.startsWith("/settings")) {
        setActiveTabState("settings");
      } else {
        setActiveTabState("dashboard");
      }
    };

    handleLocation();

    const onPopState = () => handleLocation();
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const handlePageChange = (newPage: number) => {
    setCurrentPage(newPage);
    loadBackendData(newPage, statusFilter, searchQuery);
  };

  const handleStatusFilterChange = (newStatus?: BackendDocumentStatus) => {
    setStatusFilter(newStatus);
    setCurrentPage(1);
    loadBackendData(1, newStatus, searchQuery);
  };

  // Handle incoming real-time PostgreSQL WebSocket events and store them in notifications list
  const handleWebSocketEvent = useCallback((eventData: WebSocketEvent) => {
    const timeString = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

    if (eventData.event === "document_created") {
      const newDossier = backendDocumentToDossier(eventData.document);
      setDossiers((prev) => {
        const exists = prev.some((d) => d.backendId === eventData.document.id);
        if (exists) {
          return prev.map((d) => (d.backendId === eventData.document.id ? newDossier : d));
        }
        return [newDossier, ...prev];
      });

      const newNotif: AppNotification = {
        id: `notif-${Date.now()}-${Math.random()}`,
        title: "Nouveau Document Détecté",
        message: `Fichier ${eventData.document.filename} (#${eventData.document.id}) ajouté en base.`,
        timestamp: timeString,
        type: "created",
        status: eventData.document.status,
        documentId: eventData.document.id,
        read: false,
      };
      setNotifications((prev) => [newNotif, ...prev]);
      fetchBackendStatistics().then(setStatistics).catch(() => {});
    } else if (eventData.event === "document_updated") {
      const updatedDossier = backendDocumentToDossier(eventData.document);
      setDossiers((prev) =>
        prev.map((d) => (d.backendId === eventData.document.id ? updatedDossier : d))
      );
      setSelectedDossier((prev) =>
        prev?.backendId === eventData.document.id ? updatedDossier : prev
      );

      const newNotif: AppNotification = {
        id: `notif-${Date.now()}-${Math.random()}`,
        title: `Mise à jour: ${eventData.document.status.toUpperCase()}`,
        message: `Traitement du fichier ${eventData.document.filename} passé au statut ${eventData.document.status}.`,
        timestamp: timeString,
        type: "updated",
        status: eventData.document.status,
        documentId: eventData.document.id,
        read: false,
      };
      setNotifications((prev) => [newNotif, ...prev]);
      fetchBackendStatistics().then(setStatistics).catch(() => {});
    } else if (eventData.event === "document_deleted") {
      setDossiers((prev) => prev.filter((d) => d.backendId !== eventData.id));

      const newNotif: AppNotification = {
        id: `notif-${Date.now()}-${Math.random()}`,
        title: "Document Supprimé",
        message: `Le document #${eventData.id} a été retiré de PostgreSQL.`,
        timestamp: timeString,
        type: "deleted",
        read: false,
      };
      setNotifications((prev) => [newNotif, ...prev]);
      fetchBackendStatistics().then(setStatistics).catch(() => {});
    }
  }, []);

  // Polling fallback every 4s whenever a document is pending/processing
  useEffect(() => {
    const hasActiveJob = dossiers.some(
      (d) => d.backendStatus === "pending" || d.backendStatus === "processing"
    );
    if (!hasActiveJob) return;

    const interval = setInterval(() => {
      loadBackendData(currentPage, statusFilter, searchQuery);
    }, 4000);

    return () => clearInterval(interval);
  }, [dossiers, currentPage, statusFilter, searchQuery, loadBackendData]);

  const { isConnected } = useDocumentWebSocket({
    onEvent: handleWebSocketEvent,
  });

  const handleSelectDossierById = useCallback(async (docId: number) => {
    try {
      const doc = await fetchBackendDocumentById(docId);
      const mapped = backendDocumentToDossier(doc);
      setSelectedDossier(mapped);
      navigateTo("review", docId);
    } catch {
      navigateTo("documents");
    }
  }, [navigateTo]);

  const handleSelectDossier = (dossier: Dossier) => {
    setSelectedDossier(dossier);
    const docId = dossier.backendId || dossier.id.replace("#DOC-", "");
    navigateTo("review", docId);
  };

  const handleUpdateDossier = (updated: Dossier) => {
    setDossiers((prev) =>
      prev.map((d) => (d.id === updated.id ? updated : d))
    );
    setSelectedDossier(updated);
  };

  const handleAddDossier = (newDossier: Dossier) => {
    setDossiers((prev) => [newDossier, ...prev]);
    setSelectedDossier(newDossier);
    const docId = newDossier.backendId || newDossier.id.replace("#DOC-", "");
    navigateTo("review", docId);
  };

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleClearNotifications = () => {
    setNotifications([]);
  };

  return (
    <div className="min-h-screen bg-[#f9f9fa] text-[#1a1c1d] flex">
      {/* Sidebar Navigation */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onNewExtraction={() => setActiveTab("upload")}
        userProfile={userProfile}
        isOpen={isSidebarOpen}
        onToggle={toggleSidebar}
      />

      {/* Main Content Area */}
      <div
        className={`flex-1 pt-20 px-8 pb-12 transition-all duration-300 ease-in-out ${
          isSidebarOpen ? "ml-[260px]" : "ml-0"
        }`}
      >
        {/* Top Floating Header */}
        <Header
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          notifications={notifications}
          userProfile={userProfile}
          onMarkAllRead={handleMarkAllRead}
          onClearNotifications={handleClearNotifications}
          onSelectNotificationDoc={handleSelectDossierById}
          isSidebarOpen={isSidebarOpen}
          onToggleSidebar={toggleSidebar}
        />

        {/* Dynamic View Routing */}
        <main className="max-w-7xl mx-auto">
          {activeTab === "dashboard" && (
            <DashboardView
              dossiers={dossiers}
              statistics={statistics}
              isConnected={isConnected}
              isLoading={isLoading}
              onSelectDossier={handleSelectDossier}
              onOpenReleaseNotes={() => setIsReleaseNotesOpen(true)}
              onViewAllDocuments={() => setActiveTab("documents")}
              onNavigateToUpload={() => setActiveTab("upload")}
            />
          )}

          {activeTab === "upload" && (
            <UploadView
              onAddDossier={handleAddDossier}
              onOpenReview={(dossier) => handleSelectDossier(dossier)}
            />
          )}

          {activeTab === "documents" && (
            <HistoryView
              dossiers={dossiers}
              isLoading={isLoading}
              onSelectDossier={handleSelectDossier}
              onNewExtraction={() => setActiveTab("upload")}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              onPageChange={handlePageChange}
              onStatusFilterChange={handleStatusFilterChange}
              totalServerItems={totalServerDocuments}
              serverPage={currentPage}
            />
          )}

          {activeTab === "review" && (
            <ReviewView
              dossier={selectedDossier}
              onUpdateDossier={handleUpdateDossier}
              onBackToDocuments={() => setActiveTab("documents")}
            />
          )}

          {activeTab === "settings" && (
            <SettingsView
              userProfile={userProfile}
              onUpdateProfile={setUserProfile}
            />
          )}
        </main>
      </div>

      {/* Release Notes Modal */}
      <ReleaseNotesModal
        isOpen={isReleaseNotesOpen}
        onClose={() => setIsReleaseNotesOpen(false)}
        onDeployModel={() => {}}
      />
    </div>
  );
}

export default App;
