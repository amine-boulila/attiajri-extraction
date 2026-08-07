import React, { useState, useEffect } from "react";
import { Dossier, backendDocumentToDossier, BackendDocument } from "../types";
import { fetchBackendDocumentById, updateBackendDocument } from "../services/documentApi";

interface ReviewViewProps {
  dossier: Dossier | null;
  onUpdateDossier: (updated: Dossier) => void;
  onBackToDocuments: () => void;
}

export const ReviewView: React.FC<ReviewViewProps> = ({
  dossier: initialDossier,
  onUpdateDossier,
  onBackToDocuments,
}) => {
  if (!initialDossier) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[420px] bg-white border border-[#d7c3ae]/80 rounded-3xl p-12 shadow-sm text-center">
        <div className="w-12 h-12 rounded-full bg-[#f5a623]/10 text-[#835500] flex items-center justify-center mb-4">
          <span className="material-symbols-outlined text-[26px]">description</span>
        </div>
        <h3 className="font-display text-lg font-bold text-[#1a1c1d]">Aucun document sélectionné</h3>
        <p className="text-xs text-[#524534] mt-1 mb-6 max-w-sm">
          Veuillez sélectionner un document dans la liste pour consulter les données d'extraction OCR.
        </p>
        <button
          onClick={onBackToDocuments}
          className="brand-gradient text-white font-bold py-2.5 px-5 rounded-xl text-xs flex items-center gap-2 shadow-sm hover:brightness-95 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          <span>Retour à l'Historique</span>
        </button>
      </div>
    );
  }

  const [dossier, setDossier] = useState<Dossier>(initialDossier);
  const [rawDoc, setRawDoc] = useState<BackendDocument | null>(null);

  // Form Fields State derived from rawResult or initialDossier
  const [refIdc, setRefIdc] = useState(dossier.borrowerName);
  const [adresse, setAdresse] = useState(dossier.propertyAddress);
  const [montantPret, setMontantPret] = useState(dossier.loanAmount);
  const [superficie, setSuperficie] = useState(dossier.surfaceArea);
  const [natureBien, setNatureBien] = useState(dossier.propertyType);
  const [dateConstruction, setDateConstruction] = useState(dossier.constructionDate);

  const [usage, setUsage] = useState<string>("");
  const [etage, setEtage] = useState<string>("");
  const [numCompte, setNumCompte] = useState<string>("");
  const [composition, setComposition] = useState<string>("");
  const [parking, setParking] = useState<string>("");
  const [equipements, setEquipements] = useState<string>("");

  const [isSaving, setIsSaving] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"pdf" | "extracted">("pdf");

  // Fetch real document by ID on mount if backendId is available
  useEffect(() => {
    let isMounted = true;
    if (initialDossier.backendId) {
      fetchBackendDocumentById(initialDossier.backendId)
        .then((backendDoc) => {
          if (!isMounted) return;
          setRawDoc(backendDoc);
          const mapped = backendDocumentToDossier(backendDoc);
          setDossier(mapped);

          const raw = backendDoc.raw_result || {};
          setRefIdc(raw["Ref IDC"] || raw["Réf. IDC / Client"] || mapped.borrowerName);
          setAdresse(raw["Adresse Complète"] || raw["Adresse du Bien"] || mapped.propertyAddress);
          setMontantPret(raw["Montant Prêt"] || mapped.loanAmount);
          setSuperficie(raw["Superficie"] || raw["Superficie Habitable (m²)"] || mapped.surfaceArea);
          setNatureBien(raw["Nature du Bien"] || mapped.propertyType);
          setDateConstruction(raw["Date Construction"] || mapped.constructionDate);

          setUsage(raw["Usage"] || "");
          setEtage(raw["Étage"] || "");
          setNumCompte(raw["N° Compte"] || "");
          setComposition(raw["Composition"] || "");
          setParking(raw["Parking/Cellier"] || "");
          setEquipements(raw["Équipements Spéciaux"] || "");
        })
        .catch((err) => {
          console.warn("[ReviewView] Could not fetch GET /documents/" + initialDossier.backendId, err);
        });
    } else {
      const raw = initialDossier.rawResult || {};
      setRefIdc(raw["Ref IDC"] || initialDossier.borrowerName);
      setAdresse(raw["Adresse Complète"] || initialDossier.propertyAddress);
      setMontantPret(raw["Montant Prêt"] || initialDossier.loanAmount);
      setSuperficie(raw["Superficie"] || initialDossier.surfaceArea);
      setNatureBien(raw["Nature du Bien"] || initialDossier.propertyType);
      setDateConstruction(raw["Date Construction"] || initialDossier.constructionDate);
      setUsage(raw["Usage"] || "");
      setEtage(raw["Étage"] || "");
      setNumCompte(raw["N° Compte"] || "");
      setComposition(raw["Composition"] || "");
      setParking(raw["Parking/Cellier"] || "");
      setEquipements(raw["Équipements Spéciaux"] || "");
    }

    return () => {
      isMounted = false;
    };
  }, [initialDossier]);

  const handleApprove = async () => {
    setIsSaving(true);
    const updatedRawResult = {
      ...(dossier.rawResult || {}),
      "Ref IDC": refIdc,
      "Adresse Complète": adresse,
      "Montant Prêt": montantPret,
      "Superficie": superficie,
      "Nature du Bien": natureBien,
      "Date Construction": dateConstruction || null,
      "Usage": usage || null,
      "Étage": etage || null,
      "N° Compte": numCompte || null,
      "Composition": composition || null,
      "Parking/Cellier": parking || null,
      "Équipements Spéciaux": equipements || null,
    };

    const updatedDossier: Dossier = {
      ...dossier,
      borrowerName: refIdc,
      propertyAddress: adresse,
      loanAmount: montantPret,
      surfaceArea: superficie,
      propertyType: natureBien,
      constructionDate: dateConstruction || "N/A",
      status: "VALIDATED",
      confidence: 98,
      rawResult: updatedRawResult,
    };

    try {
      if (dossier.backendId) {
        await updateBackendDocument(dossier.backendId, {
          status: "done",
          raw_result: updatedRawResult,
        });
      }
      onUpdateDossier(updatedDossier);
      setNotification("Modification et validation enregistrées dans PostgreSQL !");
    } catch (err) {
      onUpdateDossier(updatedDossier);
      setNotification("Validation enregistrée en local.");
    } finally {
      setIsSaving(false);
      setTimeout(() => setNotification(null), 3500);
    }
  };

  const handleFlagForManual = async () => {
    setIsSaving(true);
    const updatedDossier: Dossier = {
      ...dossier,
      status: "PENDING REVIEW",
      confidence: 60,
    };

    try {
      if (dossier.backendId) {
        await updateBackendDocument(dossier.backendId, {
          status: "pending",
        });
      }
      onUpdateDossier(updatedDossier);
      setNotification("Dossier passé en révision manuelle.");
    } catch (err) {
      onUpdateDossier(updatedDossier);
      setNotification("Marqué pour révision.");
    } finally {
      setIsSaving(false);
      setTimeout(() => setNotification(null), 3500);
    }
  };

  const filenameDisplay = rawDoc?.filename || dossier.documentRef.replace(/^ATTI-\d+-/, "");
  const pdfServeUrl = `/pdf-serve/${encodeURIComponent(filenameDisplay)}`;

  return (
    <div className="space-y-4">
      {/* Top Action Breadcrumb Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-white p-4 rounded-2xl border border-[#d7c3ae]/70 shadow-2xs gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToDocuments}
            className="p-2 rounded-xl bg-[#f3f3f4] hover:bg-[#e2e2e3] text-[#524534] transition-colors cursor-pointer flex items-center gap-1 text-xs font-bold"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            <span>Retour aux Documents</span>
          </button>
          <div className="h-5 w-[1px] bg-[#d7c3ae]/60" />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display text-sm font-bold text-[#1a1c1d]">
                Examen Document #{dossier.backendId || dossier.id}
              </h3>
            </div>
            <p className="text-[11px] text-[#524534] font-semibold">{filenameDisplay}</p>
          </div>
        </div>

        {notification && (
          <div className="bg-emerald-100 text-emerald-800 px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 animate-bounce">
            <span className="material-symbols-outlined text-[16px]">check_circle</span>
            <span>{notification}</span>
          </div>
        )}
      </div>

      {/* Split Screen Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[720px]">
        {/* Left Side: Real PDF Document Viewer */}
        <section className="lg:col-span-6 bg-[#f3f3f4] p-4 rounded-2xl border border-[#d7c3ae]/70 flex flex-col shadow-2xs">
          <div className="mb-3 flex justify-between items-center px-1">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[#835500]">picture_as_pdf</span>
              <h2 className="font-display text-sm font-bold text-[#1a1c1d]">
                Document PDF Reel ({filenameDisplay})
              </h2>
            </div>

            <div className="flex items-center gap-1 bg-white border border-[#d7c3ae]/80 rounded-xl p-1 shadow-2xs">
              <button
                onClick={() => setViewMode("pdf")}
                className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                  viewMode === "pdf"
                    ? "bg-[#835500] text-white shadow-2xs"
                    : "text-[#524534] hover:bg-[#f3f3f4]"
                }`}
              >
                Aperçu PDF
              </button>
              <button
                onClick={() => setViewMode("extracted")}
                className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                  viewMode === "extracted"
                    ? "bg-[#835500] text-white shadow-2xs"
                    : "text-[#524534] hover:bg-[#f3f3f4]"
                }`}
              >
                Vue Synthetique
              </button>
              <a
                href={pdfServeUrl}
                target="_blank"
                rel="noreferrer"
                className="p-1 hover:bg-[#f3f3f4] rounded text-[#835500]"
                title="Ouvrir dans un nouvel onglet"
              >
                <span className="material-symbols-outlined text-[18px]">open_in_new</span>
              </a>
            </div>
          </div>

          {/* Real PDF Frame Viewer */}
          <div className="flex-1 bg-white rounded-xl border border-[#d7c3ae]/80 overflow-hidden shadow-md relative min-h-[580px] flex flex-col">
            {viewMode === "pdf" ? (
              <iframe
                src={`${pdfServeUrl}#toolbar=1&navpanes=0`}
                className="w-full h-full min-h-[580px] border-0"
                title={filenameDisplay}
              />
            ) : (
              <div className="p-6 space-y-6 text-xs leading-relaxed text-[#1a1c1d] overflow-y-auto">
                <div className="flex justify-between items-start border-b pb-4 mb-4 border-[#1a1c1d]">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 brand-gradient rounded-xl flex items-center justify-center text-white font-black text-sm">
                      AT
                    </div>
                    <div>
                      <p className="font-bold text-xs text-[#1a1c1d] uppercase tracking-wider">
                        Attijari Bank - Document Traité
                      </p>
                      <p className="text-[11px] font-semibold text-[#835500]">
                        {filenameDisplay}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="p-3 bg-[#f5a623]/10 border-l-4 border-[#835500] rounded-r-lg space-y-1">
                    <p className="text-[10px] font-bold text-[#835500] uppercase tracking-wider">
                      Identifiant Delta / Ref IDC
                    </p>
                    <p className="font-bold text-sm text-[#1a1c1d]">{refIdc}</p>
                    {numCompte && <p className="text-xs text-[#524534]">N° Compte: {numCompte}</p>}
                  </div>

                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <p className="text-[10px] font-bold text-[#524534] uppercase tracking-wider">
                      Détails Extraits par le Worker
                    </p>
                    <p>Adresse: <span className="font-bold">{adresse}</span></p>
                    <p>Montant: <span className="font-bold text-[#835500]">{montantPret} TND</span></p>
                    <p>Superficie: <span className="font-bold">{superficie}</span></p>
                    <p>Nature du Bien: <span className="font-bold">{natureBien}</span></p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right Side: Real Extraction Form */}
        <section className="lg:col-span-6 bg-white p-6 rounded-2xl border border-[#d7c3ae]/70 flex flex-col justify-between shadow-2xs">
          <div>
            <div className="flex justify-between items-start mb-6">
              <div>
                <h2 className="font-display text-lg font-bold text-[#1a1c1d]">
                  Données Extraites (JSON raw_result)
                </h2>
                <p className="text-xs text-[#524534]">
                  Modifiez et validez les champs extraits de <code className="text-[11px] bg-[#f3f3f4] px-1 py-0.5 rounded text-[#835500]">raw_result</code>.
                </p>
              </div>

              <span
                className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 ${
                  dossier.status === "VALIDATED"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-[#f5a623]/20 text-[#644000]"
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-[#835500] animate-pulse" />
                <span>{dossier.status}</span>
              </span>
            </div>

            {/* Form Fields List matching real raw_result keys */}
            <div className="space-y-3.5 max-h-[520px] overflow-y-auto pr-1">
              {/* Field 1: Ref IDC */}
              <div className="p-3.5 border border-[#d7c3ae]/80 rounded-xl hover:border-[#835500] transition-colors bg-[#f9f9fa]">
                <label className="text-[11px] font-bold text-[#524534] uppercase tracking-wider block mb-1">
                  Ref IDC / Source (Client)
                </label>
                <input
                  type="text"
                  value={refIdc}
                  onChange={(e) => setRefIdc(e.target.value)}
                  className="w-full bg-white border border-[#d7c3ae] rounded-lg px-3 py-1.5 text-xs font-bold text-[#1a1c1d] focus:ring-2 focus:ring-[#835500]/20 focus:border-[#835500] outline-none"
                />
              </div>

              {/* Field 2: Adresse Complète */}
              <div className="p-3.5 border border-[#d7c3ae]/80 rounded-xl hover:border-[#835500] transition-colors bg-[#f9f9fa]">
                <label className="text-[11px] font-bold text-[#524534] uppercase tracking-wider block mb-1">
                  Adresse Complète
                </label>
                <input
                  type="text"
                  value={adresse}
                  onChange={(e) => setAdresse(e.target.value)}
                  className="w-full bg-white border border-[#d7c3ae] rounded-lg px-3 py-1.5 text-xs font-semibold text-[#1a1c1d] focus:ring-2 focus:ring-[#835500]/20 focus:border-[#835500] outline-none"
                />
              </div>

              {/* Field 3 & 4 Grid: Montant Prêt & Superficie */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 border border-[#d7c3ae]/80 rounded-xl hover:border-[#835500] transition-colors bg-[#f9f9fa]">
                  <label className="text-[11px] font-bold text-[#524534] uppercase tracking-wider block mb-1">
                    Montant Prêt (TND)
                  </label>
                  <input
                    type="text"
                    value={montantPret}
                    onChange={(e) => setMontantPret(e.target.value)}
                    className="w-full bg-white border border-[#d7c3ae] rounded-lg px-3 py-1.5 text-xs font-bold text-[#835500] outline-none"
                  />
                </div>

                <div className="p-3.5 border border-[#d7c3ae]/80 rounded-xl hover:border-[#835500] transition-colors bg-[#f9f9fa]">
                  <label className="text-[11px] font-bold text-[#524534] uppercase tracking-wider block mb-1">
                    Superficie (m²)
                  </label>
                  <input
                    type="text"
                    value={superficie}
                    onChange={(e) => setSuperficie(e.target.value)}
                    className="w-full bg-white border border-[#d7c3ae] rounded-lg px-3 py-1.5 text-xs font-bold text-[#1a1c1d] outline-none"
                  />
                </div>
              </div>

              {/* Field 5 & 6 Grid: Nature du Bien & N° Compte */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 border border-[#d7c3ae]/80 rounded-xl hover:border-[#835500] transition-colors bg-[#f9f9fa]">
                  <label className="text-[11px] font-bold text-[#524534] uppercase tracking-wider block mb-1">
                    Nature du Bien
                  </label>
                  <input
                    type="text"
                    value={natureBien}
                    onChange={(e) => setNatureBien(e.target.value)}
                    className="w-full bg-white border border-[#d7c3ae] rounded-lg px-3 py-1.5 text-xs font-semibold text-[#1a1c1d] outline-none"
                  />
                </div>

                <div className="p-3.5 border border-[#d7c3ae]/80 rounded-xl hover:border-[#835500] transition-colors bg-[#f9f9fa]">
                  <label className="text-[11px] font-bold text-[#524534] uppercase tracking-wider block mb-1">
                    N° Compte
                  </label>
                  <input
                    type="text"
                    value={numCompte}
                    onChange={(e) => setNumCompte(e.target.value)}
                    placeholder="ex: 123456789"
                    className="w-full bg-white border border-[#d7c3ae] rounded-lg px-3 py-1.5 text-xs font-mono text-[#1a1c1d] outline-none"
                  />
                </div>
              </div>

              {/* Field 7, 8, 9 Grid: Étage, Usage, Composition */}
              <div className="grid grid-cols-3 gap-2">
                <div className="p-3 border border-[#d7c3ae]/80 rounded-xl bg-[#f9f9fa]">
                  <label className="text-[10px] font-bold text-[#524534] uppercase block mb-1">
                    Étage
                  </label>
                  <input
                    type="text"
                    value={etage}
                    onChange={(e) => setEtage(e.target.value)}
                    placeholder="RDC, 1er..."
                    className="w-full bg-white border border-[#d7c3ae] rounded px-2 py-1 text-xs font-semibold"
                  />
                </div>

                <div className="p-3 border border-[#d7c3ae]/80 rounded-xl bg-[#f9f9fa]">
                  <label className="text-[10px] font-bold text-[#524534] uppercase block mb-1">
                    Usage
                  </label>
                  <input
                    type="text"
                    value={usage}
                    onChange={(e) => setUsage(e.target.value)}
                    placeholder="Habitation..."
                    className="w-full bg-white border border-[#d7c3ae] rounded px-2 py-1 text-xs font-semibold"
                  />
                </div>

                <div className="p-3 border border-[#d7c3ae]/80 rounded-xl bg-[#f9f9fa]">
                  <label className="text-[10px] font-bold text-[#524534] uppercase block mb-1">
                    Composition
                  </label>
                  <input
                    type="text"
                    value={composition}
                    onChange={(e) => setComposition(e.target.value)}
                    placeholder="S+1, S+2..."
                    className="w-full bg-white border border-[#d7c3ae] rounded px-2 py-1 text-xs font-semibold"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div className="mt-6 pt-4 border-t border-[#d7c3ae]/60 flex flex-col sm:flex-row gap-3">
            <button
              onClick={handleFlagForManual}
              disabled={isSaving}
              className="flex-1 py-3 border border-[#d7c3ae] bg-white text-[#1a1c1d] font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 hover:bg-[#f3f3f4] transition-all cursor-pointer shadow-2xs"
            >
              <span className="material-symbols-outlined text-[18px] text-[#b32a19]">flag</span>
              <span>Marquer En Attente</span>
            </button>

            <button
              onClick={handleApprove}
              disabled={isSaving}
              className="flex-[1.4] py-3 brand-gradient text-white font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md hover:brightness-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                check_circle
              </span>
              <span>{isSaving ? "Enregistrement..." : "Enregistrer & Valider (PATCH)"}</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
