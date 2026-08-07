import React from "react";
import { Dossier, BackendStatistics } from "../types";

interface DashboardViewProps {
  dossiers: Dossier[];
  statistics?: BackendStatistics | null;
  isConnected?: boolean;
  isLoading?: boolean;
  onSelectDossier: (dossier: Dossier) => void;
  onOpenReleaseNotes: () => void;
  onViewAllDocuments: () => void;
  onNavigateToUpload?: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  dossiers,
  statistics,
  isConnected,
  isLoading = false,
  onSelectDossier,
  onOpenReleaseNotes,
  onViewAllDocuments,
  onNavigateToUpload,
}) => {
  const recentDossiers = dossiers.slice(0, 5);

  const totalCount = statistics ? statistics.total_documents : dossiers.length;
  const doneCount = statistics
    ? statistics.done
    : dossiers.filter((d) => d.status === "VALIDATED").length;
  const pendingCount = statistics
    ? statistics.pending
    : dossiers.filter((d) => d.status === "PENDING REVIEW").length;
  const processingCount = statistics
    ? statistics.processing
    : dossiers.filter((d) => d.status === "OCR IN PROGRESS").length;
  const failedCount = statistics
    ? statistics.failed
    : dossiers.filter((d) => d.status === "CRITICAL ERROR").length;
  const activeCount = statistics ? statistics.active_documents : totalCount;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-2xl font-bold text-[#1a1c1d]">
              Intelligence Overview
            </h2>
            {isConnected ? (
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                Live WebSocket Active
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-ping" />
                Connexion Backend...
              </span>
            )}
          </div>
          <p className="text-sm text-[#524534]">
            Supervision du traitement et de l'extraction documentaire en temps réel.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="px-4 py-2 border border-[#d7c3ae] bg-white rounded-xl text-xs font-semibold text-[#1a1c1d] flex items-center gap-2 shadow-2xs">
            <span className="material-symbols-outlined text-[18px] text-[#835500]">
              calendar_today
            </span>
            <span>Vue Temps Réel</span>
          </div>
        </div>
      </div>

      {/* Metric Bento Grid (4 Columns for complete Statistics API view) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: Total Documents */}
        <div className="bento-card p-5 rounded-2xl flex items-start justify-between shadow-2xs">
          <div>
            <p className="text-xs font-semibold text-[#524534] uppercase tracking-wider mb-1">
              Total Documents
            </p>
            <h3 className="font-display text-3xl font-black text-[#1a1c1d]">
              {totalCount.toLocaleString()}
            </h3>
            <div className="mt-3 flex items-center gap-1 text-[#835500] text-[11px] font-bold">
              <span className="material-symbols-outlined text-sm">description</span>
              <span>{activeCount} actifs en base DB</span>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#f5a623]/15 text-[#835500]">
            <span className="material-symbols-outlined text-[26px]">folder_managed</span>
          </div>
        </div>

        {/* Card 2: Done (Succès) */}
        <div className="bento-card p-5 rounded-2xl flex items-start justify-between shadow-2xs">
          <div>
            <p className="text-xs font-semibold text-[#524534] uppercase tracking-wider mb-1">
              Extraits (Done)
            </p>
            <h3 className="font-display text-3xl font-black text-emerald-700">
              {doneCount.toLocaleString()}
            </h3>
            <div className="mt-3 flex items-center gap-1 text-emerald-600 text-[11px] font-bold">
              <span className="material-symbols-outlined text-sm">check_circle</span>
              <span>
                {totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 100}% de complétion
              </span>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-emerald-500/15 text-emerald-700">
            <span className="material-symbols-outlined text-[26px]">task_alt</span>
          </div>
        </div>

        {/* Card 3: Pending & Processing */}
        <div className="bento-card p-5 rounded-2xl flex items-start justify-between shadow-2xs">
          <div>
            <p className="text-xs font-semibold text-[#524534] uppercase tracking-wider mb-1">
              En Attente / Traitement
            </p>
            <h3 className="font-display text-3xl font-black text-[#835500]">
              {pendingCount + processingCount}
            </h3>
            <div className="mt-3 flex items-center gap-2 text-[#524534] text-[11px] font-bold">
              <span className="bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                Pending: {pendingCount}
              </span>
              <span className="bg-sky-100 text-sky-800 px-1.5 py-0.5 rounded">
                Processing: {processingCount}
              </span>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#f5a623]/15 text-[#835500]">
            <span className="material-symbols-outlined text-[26px]">pending_actions</span>
          </div>
        </div>

        {/* Card 4: Failed (Échecs) */}
        <div className="bento-card p-5 rounded-2xl flex items-start justify-between shadow-2xs">
          <div>
            <p className="text-xs font-semibold text-[#524534] uppercase tracking-wider mb-1">
              Erreurs (Failed)
            </p>
            <h3 className="font-display text-3xl font-black text-[#b32a19]">
              {failedCount}
            </h3>
            <div className="mt-3 flex items-center gap-1 text-[#b32a19] text-[11px] font-bold">
              <span className="material-symbols-outlined text-sm">warning</span>
              <span>{failedCount === 0 ? "Aucune erreur signalée" : "Nécessite attention"}</span>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#fc5e47]/15 text-[#b32a19]">
            <span className="material-symbols-outlined text-[26px]">error</span>
          </div>
        </div>
      </div>

      {/* Main Bento Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Activity Table (2 Columns) */}
        <div className="lg:col-span-2 bento-card rounded-2xl overflow-hidden flex flex-col shadow-2xs">
          <div className="p-5 border-b border-[#d7c3ae]/50 flex justify-between items-center bg-white">
            <div>
              <h4 className="font-display text-lg font-bold text-[#1a1c1d]">
                Activité Récente
              </h4>
              <p className="text-xs text-[#524534]">
                Mise à jour automatique en temps réel
              </p>
            </div>
            <button
              onClick={onViewAllDocuments}
              className="text-[#835500] hover:text-[#633f00] font-bold text-xs hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Tout afficher</span>
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </button>
          </div>

          {isLoading ? (
            <div className="flex flex-col items-center justify-center p-12 text-center space-y-3">
              <div className="relative w-12 h-12 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-4 border-[#f5a623]/20 border-t-[#835500] animate-spin" />
                <span className="material-symbols-outlined text-[#835500] text-[20px]">sync</span>
              </div>
              <p className="text-xs font-bold text-[#1a1c1d]">Chargement des documents depuis PostgreSQL...</p>
            </div>
          ) : recentDossiers.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-[#f5a623]/10 text-[#835500] flex items-center justify-center">
                <span className="material-symbols-outlined text-[24px]">folder_open</span>
              </div>
              <div>
                <p className="text-xs font-bold text-[#1a1c1d]">Aucun document en base de données</p>
                <p className="text-[11px] text-[#524534] mt-0.5">
                  Déposez un dossier de prêt immobilier dans l'onglet Upload.
                </p>
              </div>
              {onNavigateToUpload && (
                <button
                  onClick={onNavigateToUpload}
                  className="px-4 py-2 bg-[#1a1c1d] text-white rounded-xl text-xs font-bold hover:bg-[#835500] transition-colors cursor-pointer shadow-2xs inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">upload_file</span>
                  <span>Déposer un Dossier</span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#f3f3f4]">
                  <tr>
                    <th className="px-5 py-3 text-[11px] font-bold text-[#524534] uppercase tracking-wider">
                      ID DB
                    </th>
                    <th className="px-5 py-3 text-[11px] font-bold text-[#524534] uppercase tracking-wider">
                      Nom du Document (Filename)
                    </th>
                    <th className="px-5 py-3 text-[11px] font-bold text-[#524534] uppercase tracking-wider">
                      Statut
                    </th>
                    <th className="px-5 py-3 text-[11px] font-bold text-[#524534] uppercase tracking-wider">
                      Date
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e2e3]">
                  {recentDossiers.map((dossier) => (
                    <tr
                      key={dossier.id}
                      onClick={() => onSelectDossier(dossier)}
                      className="hover:bg-[#f3f3f4] transition-colors cursor-pointer group"
                    >
                      <td className="px-5 py-4 text-xs font-bold text-[#835500] group-hover:underline">
                        #{dossier.backendId || dossier.id.replace("#DOC-", "")}
                      </td>
                      <td className="px-5 py-4 text-xs font-semibold text-[#1a1c1d] group-hover:text-[#835500]">
                        <div className="flex items-center gap-2">
                          <span className="material-symbols-outlined text-[16px] text-[#835500]">description</span>
                          <span>{dossier.filename || dossier.borrowerName}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        {dossier.status === "VALIDATED" && (
                          <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase tracking-wider">
                            DONE
                          </span>
                        )}
                        {dossier.status === "PENDING REVIEW" && (
                          <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wider">
                            PENDING
                          </span>
                        )}
                        {dossier.status === "EXTRACTED" && (
                          <span className="px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold uppercase tracking-wider">
                            EXTRAIT
                          </span>
                        )}
                        {dossier.status === "OCR IN PROGRESS" && (
                          <span className="px-2.5 py-1 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold uppercase tracking-wider animate-pulse">
                            PROCESSING...
                          </span>
                        )}
                        {dossier.status === "CRITICAL ERROR" && (
                          <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold uppercase tracking-wider">
                            FAILED
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-xs text-[#524534]">
                        {dossier.dateProcessed}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Processing Pipeline Overview (1 Column) */}
        <div className="bento-card rounded-2xl p-6 flex flex-col shadow-2xs">
          <div className="mb-6">
            <h4 className="font-display text-lg font-bold text-[#1a1c1d]">
              Statistiques Pipeline DB
            </h4>
            <p className="text-xs text-[#524534] mt-0.5">
              Vue d'ensemble du traitement documentaire
            </p>
          </div>

          <div className="flex-1 flex flex-col justify-between space-y-5">
            <div className="bg-[#f3f3f4] p-3.5 rounded-xl border border-[#d7c3ae]/60 space-y-2">
              <div className="flex justify-between text-xs font-bold text-[#1a1c1d]">
                <span>Total Documents:</span>
                <span className="text-[#835500] font-mono">{totalCount}</span>
              </div>
              <div className="flex justify-between text-xs font-semibold text-[#524534]">
                <span>Done (Succès):</span>
                <span className="text-emerald-700 font-mono">{doneCount}</span>
              </div>
              <div className="flex justify-between text-xs font-semibold text-[#524534]">
                <span>Pending (En attente):</span>
                <span className="text-amber-700 font-mono">{pendingCount}</span>
              </div>
              <div className="flex justify-between text-xs font-semibold text-[#524534]">
                <span>Processing (En cours):</span>
                <span className="text-sky-700 font-mono">{processingCount}</span>
              </div>
              <div className="flex justify-between text-xs font-semibold text-[#524534]">
                <span>Failed (Erreurs):</span>
                <span className="text-rose-700 font-mono">{failedCount}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-[#d7c3ae]/50 grid grid-cols-2 gap-3 text-center">
              <div className="bg-emerald-50 p-2.5 rounded-xl border border-emerald-200">
                <p className="text-[10px] font-bold text-emerald-800 uppercase">Actifs (DB)</p>
                <p className="font-display text-lg font-black text-emerald-900">{activeCount}</p>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <p className="text-[10px] font-bold text-slate-600 uppercase">Inactifs</p>
                <p className="font-display text-lg font-black text-slate-800">
                  {statistics ? statistics.inactive_documents : 0}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
