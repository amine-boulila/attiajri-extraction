import React, { useState } from "react";
import { Dossier, BackendDocumentStatus } from "../types";

interface HistoryViewProps {
  dossiers: Dossier[];
  isLoading?: boolean;
  onSelectDossier: (dossier: Dossier) => void;
  onNewExtraction: () => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  onPageChange?: (page: number) => void;
  onStatusFilterChange?: (status?: BackendDocumentStatus) => void;
  totalServerItems?: number;
  serverPage?: number;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  dossiers,
  isLoading = false,
  onSelectDossier,
  onNewExtraction,
  searchQuery,
  setSearchQuery,
  onPageChange,
  onStatusFilterChange,
  totalServerItems,
  serverPage,
}) => {
  const [filterTab, setFilterTab] = useState<"all" | "pending" | "processing" | "done" | "failed">("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(serverPage || 1);

  const PAGE_SIZE = 10;

  const handleTabChange = (tab: "all" | "pending" | "processing" | "done" | "failed") => {
    setFilterTab(tab);
    setCurrentPage(1);
    if (onStatusFilterChange) {
      onStatusFilterChange(tab === "all" ? undefined : tab);
    }
  };

  const totalItems = totalServerItems !== undefined ? totalServerItems : dossiers.length;
  const totalPages = Math.ceil(totalItems / PAGE_SIZE) || 1;

  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const endIndex = Math.min(startIndex + PAGE_SIZE, dossiers.length);
  const displayDossiers = totalServerItems !== undefined ? dossiers : dossiers.slice(startIndex, endIndex);

  const handlePageClick = (page: number) => {
    if (page < 1 || page > totalPages) return;
    setCurrentPage(page);
    if (onPageChange) {
      onPageChange(page);
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === displayDossiers.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(displayDossiers.map((d) => d.id));
    }
  };

  const toggleSelectOne = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#1a1c1d]">
            Dossier History
          </h2>
          <p className="text-sm text-[#524534] mt-0.5">
            Historique et suivi des dossiers d'analyse documentaire.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status Tabs */}
          <div className="flex items-center bg-white border border-[#d7c3ae]/80 rounded-xl p-1 shadow-2xs">
            <button
              onClick={() => handleTabChange("all")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                filterTab === "all"
                  ? "bg-[#f5a623] text-[#644000]"
                  : "text-[#524534] hover:bg-[#f3f3f4]"
              }`}
            >
              Tous ({totalItems})
            </button>
            <button
              onClick={() => handleTabChange("pending")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                filterTab === "pending"
                  ? "bg-amber-500 text-white"
                  : "text-[#524534] hover:bg-[#f3f3f4]"
              }`}
            >
              Pending
            </button>
            <button
              onClick={() => handleTabChange("processing")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                filterTab === "processing"
                  ? "bg-sky-600 text-white"
                  : "text-[#524534] hover:bg-[#f3f3f4]"
              }`}
            >
              Processing
            </button>
            <button
              onClick={() => handleTabChange("done")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                filterTab === "done"
                  ? "bg-emerald-600 text-white"
                  : "text-[#524534] hover:bg-[#f3f3f4]"
              }`}
            >
              Done
            </button>
            <button
              onClick={() => handleTabChange("failed")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                filterTab === "failed"
                  ? "bg-rose-600 text-white"
                  : "text-[#524534] hover:bg-[#f3f3f4]"
              }`}
            >
              Failed
            </button>
          </div>

          <button
            onClick={onNewExtraction}
            className="brand-gradient text-white font-bold py-2 px-4 rounded-xl text-xs flex items-center gap-1.5 shadow-2xs hover:brightness-95 cursor-pointer ml-1"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Nouvelle Extraction</span>
          </button>
        </div>
      </div>

      {/* Main Data Table Card */}
      <div className="bg-white border border-[#d7c3ae]/80 rounded-2xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#f3f3f4] border-b border-[#d7c3ae]/60">
              <tr>
                <th className="py-3.5 px-4 w-12 text-center">
                  <input
                    type="checkbox"
                    checked={
                      selectedIds.length > 0 &&
                      selectedIds.length === displayDossiers.length
                    }
                    onChange={toggleSelectAll}
                    className="rounded border-[#d7c3ae] text-[#835500] focus:ring-[#835500]/20 cursor-pointer"
                  />
                </th>
                <th className="py-3.5 px-4 text-[11px] font-bold text-[#524534] uppercase tracking-wider">
                  ID DB
                </th>
                <th className="py-3.5 px-4 text-[11px] font-bold text-[#524534] uppercase tracking-wider">
                  Nom du Document (Filename)
                </th>
                <th className="py-3.5 px-4 text-[11px] font-bold text-[#524534] uppercase tracking-wider">
                  Type de Bien
                </th>
                <th className="py-3.5 px-4 text-[11px] font-bold text-[#524534] uppercase tracking-wider">
                  Date de Traitement
                </th>
                <th className="py-3.5 px-4 text-[11px] font-bold text-[#524534] uppercase tracking-wider">
                  Statut Backend
                </th>
                <th className="py-3.5 px-4 text-right text-[11px] font-bold text-[#524534] uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e2e3]">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <div className="flex flex-col items-center justify-center space-y-3">
                      <div className="relative w-10 h-10 flex items-center justify-center">
                        <div className="absolute inset-0 rounded-full border-4 border-[#f5a623]/20 border-t-[#835500] animate-spin" />
                        <span className="material-symbols-outlined text-[#835500] text-[18px]">sync</span>
                      </div>
                      <p className="text-xs font-bold text-[#1a1c1d]">Chargement des documents depuis PostgreSQL...</p>
                    </div>
                  </td>
                </tr>
              ) : displayDossiers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-xs text-[#524534]">
                    Aucun document correspondant trouvé ({searchQuery ? `recherche: "${searchQuery}"` : "aucun résultat"}).
                  </td>
                </tr>
              ) : (
                displayDossiers.map((dossier) => {
                  const isChecked = selectedIds.includes(dossier.id);
                  const statusKey = dossier.backendStatus || (
                    dossier.status === "VALIDATED" || dossier.status === "EXTRACTED" ? "done" :
                    dossier.status === "OCR IN PROGRESS" ? "processing" :
                    dossier.status === "CRITICAL ERROR" ? "failed" : "pending"
                  );

                  return (
                    <tr
                      key={dossier.id}
                      onClick={() => onSelectDossier(dossier)}
                      className={`hover:bg-[#f3f3f4] transition-colors cursor-pointer group ${
                        isChecked ? "bg-[#f5a623]/5" : ""
                      }`}
                    >
                      <td className="py-4 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onClick={(e) => toggleSelectOne(dossier.id, e)}
                          onChange={() => {}}
                          className="rounded border-[#d7c3ae] text-[#835500] focus:ring-[#835500]/20 cursor-pointer"
                        />
                      </td>

                      <td className="py-4 px-4">
                        <span className="text-xs font-bold text-[#835500] group-hover:underline">
                          #{dossier.backendId || dossier.id.replace("#DOC-", "")}
                        </span>
                      </td>

                      {/* Display Document Name prominently */}
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-[#835500]/10 flex items-center justify-center text-[#835500] font-bold text-xs shrink-0">
                            <span className="material-symbols-outlined text-[18px]">picture_as_pdf</span>
                          </div>
                          <div>
                            <p className="text-xs font-bold text-[#1a1c1d] group-hover:text-[#835500]">
                              {dossier.filename || dossier.borrowerName}
                            </p>
                            <p className="text-[10px] text-[#524534] truncate max-w-[240px]">
                              Client/IDC: {dossier.borrowerName} • {dossier.propertyAddress}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-4 text-xs text-[#524534]">
                        {dossier.propertyType}
                      </td>

                      <td className="py-4 px-4 text-xs text-[#524534]">
                        {dossier.dateProcessed}
                      </td>

                      <td className="py-4 px-4">
                        {statusKey === "done" && (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 uppercase tracking-wider">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 mr-1.5" />
                            DONE
                          </span>
                        )}
                        {statusKey === "processing" && (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black bg-sky-100 text-sky-800 uppercase tracking-wider animate-pulse">
                            <span className="w-1.5 h-1.5 rounded-full bg-sky-600 mr-1.5 animate-ping" />
                            PROCESSING
                          </span>
                        )}
                        {statusKey === "pending" && (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 uppercase tracking-wider">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-600 mr-1.5" />
                            PENDING
                          </span>
                        )}
                        {statusKey === "failed" && (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 uppercase tracking-wider">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-600 mr-1.5" />
                            FAILED
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-4 text-right">
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectDossier(dossier);
                            }}
                            className="p-1.5 rounded-lg hover:bg-[#e2e2e3] text-[#524534] transition-colors cursor-pointer flex items-center gap-1 text-xs font-semibold"
                            title="Ouvrir & Réviser"
                          >
                            <span className="material-symbols-outlined text-[18px]">
                              visibility
                            </span>
                            <span>Examiner</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-6 py-4 bg-[#f3f3f4] border-t border-[#d7c3ae]/60 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-[#524534]">
            Affichage <span className="font-bold text-[#1a1c1d]">{totalItems === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}</span> à{" "}
            <span className="font-bold text-[#1a1c1d]">
              {Math.min(currentPage * PAGE_SIZE, totalItems)}
            </span>{" "}
            sur <span className="font-bold text-[#1a1c1d]">{totalItems}</span> documents (10 / page)
          </p>

          <div className="flex items-center gap-1.5">
            <button
              disabled={currentPage === 1}
              onClick={() => handlePageClick(currentPage - 1)}
              className="p-2 rounded-lg border border-[#d7c3ae] bg-white hover:bg-[#e2e2e3] disabled:opacity-40 transition-colors cursor-pointer"
              title="Page précédente"
            >
              <span className="material-symbols-outlined text-[18px]">
                chevron_left
              </span>
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
              <button
                key={pageNum}
                onClick={() => handlePageClick(pageNum)}
                className={`w-9 h-9 rounded-lg font-bold text-xs shadow-2xs transition-all cursor-pointer ${
                  currentPage === pageNum
                    ? "brand-gradient text-white"
                    : "border border-[#d7c3ae] bg-white text-[#1a1c1d] hover:bg-[#e2e2e3]"
                }`}
              >
                {pageNum}
              </button>
            ))}

            <button
              disabled={currentPage === totalPages}
              onClick={() => handlePageClick(currentPage + 1)}
              className="p-2 rounded-lg border border-[#d7c3ae] bg-white hover:bg-[#e2e2e3] disabled:opacity-40 transition-colors cursor-pointer"
              title="Page suivante"
            >
              <span className="material-symbols-outlined text-[18px]">
                chevron_right
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
