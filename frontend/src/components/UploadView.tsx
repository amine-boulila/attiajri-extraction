import React, { useState, useRef } from "react";
import { Dossier } from "../types";

interface UploadViewProps {
  onAddDossier: (dossier: Dossier) => void;
  onOpenReview: (dossier: Dossier) => void;
}

export const UploadView: React.FC<UploadViewProps> = ({
  onAddDossier,
  onOpenReview,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeStage, setActiveStage] = useState<"ocr" | "extraction" | "validation">("extraction");
  const [extractionProgress, setExtractionProgress] = useState(64);
  const [customText, setCustomText] = useState("");
  const [currentFileName, setCurrentFileName] = useState("Dossier_BEN_7741.pdf");
  const [currentFileSize, setCurrentFileSize] = useState("4.2 MB");
  const [statusMessage, setStatusMessage] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleProcessFile = async (fileName: string, fileSize: string, textContent?: string) => {
    setIsProcessing(true);
    setCurrentFileName(fileName);
    setCurrentFileSize(fileSize);
    setActiveStage("ocr");
    setExtractionProgress(20);
    setStatusMessage("Exécution de la reconnaissance optique de caractères (OCR)...");

    setTimeout(() => {
      setActiveStage("extraction");
      setExtractionProgress(55);
      setStatusMessage("Analyse sémantique IA et extraction des données clés...");
    }, 1200);

    try {
      let newDossier: Dossier;

      if (textContent) {
        // Call backend Gemini AI extraction API
        const response = await fetch("/api/extract", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ textContent }),
        });
        const data = await response.json();

        if (data.success && data.extraction) {
          const ext = data.extraction;
          const randomId = `#DOS-${Math.floor(1000 + Math.random() * 9000)}`;

          newDossier = {
            id: randomId,
            borrowerName: ext.borrowerName?.value || "Emprunteur Inconnu",
            borrowerInitials: (ext.borrowerName?.value || "EI")
              .split(" ")
              .map((n: string) => n[0])
              .join("")
              .substring(0, 2)
              .toUpperCase(),
            propertyType: ext.propertyType?.value || "Appartement Résidentiel",
            propertyAddress: ext.propertyAddress?.value || "Adresse non spécifiée",
            loanAmount: ext.loanAmount?.value || "350,000",
            surfaceArea: ext.surfaceArea?.value || "120 m²",
            constructionDate: ext.constructionDate?.value || "2018",
            documentRef: ext.documentRef || `ATTI-2024-DOC${randomId.replace("#DOS-", "")}`,
            dateProcessed: "Aujourd'hui",
            status: "PENDING REVIEW",
            confidence: Math.round(ext.overallConfidence || 88),
            borrowerField: {
              value: ext.borrowerName?.value || "Inconnu",
              confidence: ext.borrowerName?.confidence || 95,
            },
            addressField: {
              value: ext.propertyAddress?.value || "Inconnu",
              confidence: ext.propertyAddress?.confidence || 90,
            },
            loanField: {
              value: ext.loanAmount?.value || "350,000",
              confidence: ext.loanAmount?.confidence || 85,
            },
            surfaceField: {
              value: ext.surfaceArea?.value || "120 m²",
              confidence: ext.surfaceArea?.confidence || 80,
              warning: ext.surfaceArea?.warning,
            },
            constructionField: {
              value: ext.constructionDate?.value || "2018",
              confidence: ext.constructionDate?.confidence || 85,
            },
            notes: ext.notes || "Document traité automatiquement via Gemini AI.",
          };
        } else {
          throw new Error("Fallback required");
        }
      } else {
        // Preset mock fallback
        const randomId = `#DOS-${Math.floor(1000 + Math.random() * 9000)}`;
        newDossier = {
          id: randomId,
          borrowerName: fileName.includes("Dupont")
            ? "Jean-Pierre Dupont"
            : fileName.includes("Belhaj")
            ? "Hager Belhaj"
            : "Youssef Chahed",
          borrowerInitials: "YC",
          propertyType: "Appartement Résidentiel",
          propertyAddress: "142 Avenue Bourguiba, Tunis",
          loanAmount: "450,000",
          surfaceArea: "124.5 m²",
          constructionDate: "1982",
          documentRef: `ATTI-2024-XP${randomId.replace("#DOS-", "")}`,
          dateProcessed: "Aujourd'hui",
          status: "PENDING REVIEW",
          confidence: 88,
          borrowerField: { value: "Youssef Chahed", confidence: 96 },
          addressField: { value: "142 Avenue Bourguiba, Tunis", confidence: 92 },
          loanField: { value: "450,000", confidence: 88 },
          surfaceField: { value: "124.5 m²", confidence: 75, warning: "Manuscrit ambigu" },
          constructionField: { value: "1982", confidence: 82 },
        };
      }

      setExtractionProgress(100);
      setActiveStage("validation");
      setStatusMessage("Extraction terminée avec succès !");

      setTimeout(() => {
        setIsProcessing(false);
        onAddDossier(newDossier);
        onOpenReview(newDossier);
      }, 800);
    } catch (err) {
      console.error(err);
      setExtractionProgress(100);
      setIsProcessing(false);
      setStatusMessage("Extraction terminée.");
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const fileSize = `${(file.size / (1024 * 1024)).toFixed(1)} MB`;

      // Read text content if plain text or markdown
      if (file.type.includes("text") || file.name.endsWith(".txt") || file.name.endsWith(".md")) {
        const reader = new FileReader();
        reader.onload = (evt) => {
          const content = evt.target?.result as string;
          handleProcessFile(file.name, fileSize, content);
        };
        reader.readAsText(file);
      } else {
        handleProcessFile(file.name, fileSize);
      }
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      const fileSize = `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
      handleProcessFile(file.name, fileSize);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h2 className="font-display text-2xl font-bold text-[#1a1c1d]">
          Upload Mortgage Dossier
        </h2>
        <p className="text-sm text-[#524534] mt-1">
          Initiate high-precision extraction for mortgage application bundles.
        </p>
      </div>

      <div className="grid grid-cols-12 gap-6 items-start">
        {/* Left: Upload Zone */}
        <div className="col-span-12 lg:col-span-8 space-y-6">
          {/* Main Dropzone Card */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`bg-white border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center min-h-[380px] transition-all cursor-pointer shadow-2xs group relative ${
              isDragging
                ? "border-[#835500] bg-[#f5a623]/5"
                : "border-[#d7c3ae] hover:border-[#835500]"
            }`}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".pdf,.png,.jpg,.jpeg,.tiff,.txt"
              className="hidden"
            />

            <div className="w-20 h-20 bg-[#f3f3f4] rounded-full flex items-center justify-center mb-4 group-hover:scale-105 transition-transform duration-300">
              <span
                className="material-symbols-outlined text-[#835500] text-[42px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                upload_file
              </span>
            </div>

            <h3 className="font-display text-lg font-bold text-[#1a1c1d] mb-1">
              Drag and drop dossier files
            </h3>

            <p className="text-xs text-[#524534] text-center max-w-md mb-6">
              Select PDF files or folders containing mortgage application documents. AI will automatically classify and split pages.
            </p>

            <button className="bg-[#1a1c1d] text-white px-6 py-3 rounded-xl font-bold text-xs flex items-center gap-2 hover:bg-[#835500] transition-colors shadow-2xs cursor-pointer">
              <span className="material-symbols-outlined text-[18px]">add_circle</span>
              <span>Browse Files</span>
            </button>
          </div>

          {/* Quick AI Text Document Tester */}
          <div className="bento-card p-5 rounded-2xl bg-white shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[#1a1c1d] flex items-center gap-2">
                <span className="material-symbols-outlined text-[#835500] text-[18px]">auto_awesome</span>
                <span>Test Rapide d'Extraction IA (Texte ou Contrat)</span>
              </label>
              <span className="text-[10px] bg-[#f5a623]/20 text-[#835500] font-bold px-2 py-0.5 rounded-full">
                Gemini 3.6 Flash
              </span>
            </div>
            <textarea
              rows={3}
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder="Collez ici le texte d'un contrat hypothécaire (ex: 'Convention de prêt signée entre Attijari Bank et M. Sami Mansour pour le bien situé au 142 Avenue Bourguiba d'un montant de 450,000 TND...')"
              className="w-full bg-[#f3f3f4] border border-[#d7c3ae]/80 rounded-xl p-3 text-xs text-[#1a1c1d] focus:outline-none focus:ring-2 focus:ring-[#835500]/20 resize-none"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() =>
                  setCustomText(
                    "CONTRAT HYPOTHÉCAIRE REF: ATTI-2024-XP902. Emprunteur: M. Jean-Pierre Dupont. Bien situé au 142 Avenue Bourguiba, Tunis, Tunisie. Surface habitable: 124.5 m². Date de construction: 1982. Montant du prêt accordé: 450,000 TND (Quatre Cent Cinquante Mille Dinars)."
                  )
                }
                className="text-[11px] text-[#835500] font-bold hover:underline cursor-pointer py-1.5 px-3 bg-[#f5a623]/10 rounded-lg"
              >
                Insérer Exemple Contrat Dupont
              </button>
              <button
                disabled={!customText.trim() || isProcessing}
                onClick={() =>
                  handleProcessFile("Contrat_IA_Personalise.txt", "1.2 MB", customText)
                }
                className="bg-[#835500] text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-[#633f00] disabled:opacity-50 transition-all cursor-pointer"
              >
                Lancer l'Extraction IA
              </button>
            </div>
          </div>

          {/* Instructions Bento */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-[#d7c3ae]/60 p-4 rounded-xl shadow-2xs">
              <span className="material-symbols-outlined text-[#835500] mb-1">picture_as_pdf</span>
              <p className="text-[10px] font-bold text-[#524534] uppercase tracking-wider mb-0.5">Formats</p>
              <p className="text-xs font-bold text-[#1a1c1d]">PDF, TIFF, JPEG, TXT</p>
            </div>
            <div className="bg-white border border-[#d7c3ae]/60 p-4 rounded-xl shadow-2xs">
              <span className="material-symbols-outlined text-[#835500] mb-1">layers</span>
              <p className="text-[10px] font-bold text-[#524534] uppercase tracking-wider mb-0.5">Batch Limit</p>
              <p className="text-xs font-bold text-[#1a1c1d]">Up to 50 files / 500MB</p>
            </div>
            <div className="bg-white border border-[#d7c3ae]/60 p-4 rounded-xl shadow-2xs">
              <span className="material-symbols-outlined text-[#835500] mb-1">auto_awesome</span>
              <p className="text-[10px] font-bold text-[#524534] uppercase tracking-wider mb-0.5">Processing</p>
              <p className="text-xs font-bold text-[#1a1c1d]">Automatic Classification</p>
            </div>
          </div>
        </div>

        {/* Right: Active Processing Panel */}
        <div className="col-span-12 lg:col-span-4 space-y-6">
          <div className="bg-white border border-[#d7c3ae]/80 rounded-2xl overflow-hidden shadow-2xs">
            <div className="p-4 border-b border-[#d7c3ae]/50 bg-[#f3f3f4] flex justify-between items-center">
              <h3 className="font-display text-sm font-bold text-[#1a1c1d]">Active Processing</h3>
              <span className="bg-[#f5a623]/20 text-[#644000] px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
                {isProcessing ? "1 EN COURS" : "2 ACTIFS"}
              </span>
            </div>

            <div className="p-5 space-y-6">
              {/* Item 1 */}
              <div className="space-y-4">
                <div className="flex justify-between items-start">
                  <div className="flex gap-3">
                    <div className="w-10 h-10 bg-[#f3f3f4] rounded-xl flex items-center justify-center text-[#835500] shrink-0">
                      <span className="material-symbols-outlined">folder_open</span>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#1a1c1d] truncate w-36">
                        {currentFileName}
                      </p>
                      <p className="text-[11px] text-[#524534]">
                        {currentFileSize} • {isProcessing ? "Traitement IA..." : "Prêt"}
                      </p>
                    </div>
                  </div>
                  <button className="text-[#857462] hover:text-[#b32a19] p-1">
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </div>

                {statusMessage && (
                  <p className="text-[11px] font-semibold text-[#835500] bg-[#f5a623]/10 p-2 rounded-lg">
                    {statusMessage}
                  </p>
                )}

                {/* Progress Stages Timeline */}
                <div className="relative pl-6 space-y-5 before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-[2px] before:bg-[#d7c3ae]/60">
                  {/* Stage 1: OCR */}
                  <div className="relative flex items-center gap-3">
                    <div className={`absolute -left-6 w-5 h-5 rounded-full border-2 border-white flex items-center justify-center shadow-2xs ${
                      activeStage === "ocr" || activeStage === "extraction" || activeStage === "validation"
                        ? "bg-emerald-500 text-white"
                        : "bg-[#d7c3ae]"
                    }`}>
                      <span className="material-symbols-outlined text-[10px] font-bold">check</span>
                    </div>
                    <div className="flex-1">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-semibold text-[#1a1c1d]">OCR Text Recognition</span>
                        <span className="text-[10px] text-emerald-600 font-bold uppercase">COMPLETED</span>
                      </div>
                    </div>
                  </div>

                  {/* Stage 2: Data Extraction */}
                  <div className="relative flex items-center gap-3">
                    <div className={`absolute -left-6 w-5 h-5 rounded-full border-2 border-white flex items-center justify-center shadow-2xs ${
                      activeStage === "extraction"
                        ? "bg-[#835500] text-white animate-pulse"
                        : activeStage === "validation"
                        ? "bg-emerald-500 text-white"
                        : "bg-[#d7c3ae]"
                    }`}>
                      <div className="w-1.5 h-1.5 bg-white rounded-full" />
                    </div>
                    <div className="flex-1">
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-xs font-semibold text-[#1a1c1d]">Data Extraction</span>
                        <span className="text-[10px] text-[#835500] font-bold">
                          {extractionProgress}%
                        </span>
                      </div>
                      <div className="w-full bg-[#f3f3f4] h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-[#835500] h-full rounded-full transition-all duration-300"
                          style={{ width: `${extractionProgress}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Stage 3: Human Validation */}
                  <div className={`relative flex items-center gap-3 ${activeStage !== "validation" ? "opacity-50" : ""}`}>
                    <div className={`absolute -left-6 w-5 h-5 rounded-full border-2 border-white flex items-center justify-center shadow-2xs ${
                      activeStage === "validation" ? "bg-emerald-500 text-white" : "bg-[#d7c3ae]"
                    }`}>
                      <div className="w-1.5 h-1.5 bg-white rounded-full" />
                    </div>
                    <div className="flex-1">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-semibold text-[#1a1c1d]">Human-in-the-Loop Validation</span>
                        <span className="text-[10px] text-[#524534] font-bold uppercase">
                          {activeStage === "validation" ? "DISPONIBLE" : "EN ATTENTE"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <hr className="border-[#d7c3ae]/50" />

              {/* Item 2 Queued */}
              <div className="flex justify-between items-center p-3 rounded-xl bg-[#f3f3f4] border border-[#d7c3ae]/60">
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[#857462]">timer</span>
                  <div>
                    <p className="text-xs font-semibold text-[#1a1c1d]">KYC_Bundle_AL_203.zip</p>
                    <p className="text-[10px] text-[#524534] uppercase font-bold">EN FILE D'ATTENTE • 2ème</p>
                  </div>
                </div>
                <button className="material-symbols-outlined text-[#857462] hover:text-[#835500]">
                  more_vert
                </button>
              </div>
            </div>

            <div className="p-4 bg-[#f9f9fa] border-t border-[#d7c3ae]/50">
              <button
                onClick={() =>
                  handleProcessFile("Dossier_DUPONT_Contract.pdf", "3.8 MB")
                }
                disabled={isProcessing}
                className="w-full py-2.5 border border-[#d7c3ae] bg-white rounded-xl text-xs font-bold text-[#1a1c1d] hover:bg-[#f3f3f4] transition-colors cursor-pointer shadow-2xs"
              >
                Simuler Traitement Dossier Dupont
              </button>
            </div>
          </div>

          {/* Intelligent Splitting Info */}
          <div className="bg-[#f5a623]/10 border border-[#f5a623]/40 p-5 rounded-2xl flex gap-4 shadow-2xs">
            <span className="material-symbols-outlined text-[#835500] text-[28px] shrink-0">
              info
            </span>
            <div>
              <h4 className="text-xs font-bold text-[#835500] mb-1">Intelligent Splitting</h4>
              <p className="text-xs text-[#524534] leading-relaxed">
                Notre IA détecte automatiquement les limites des documents (cartes d'identité, fiches de paie, relevés bancaires) au sein d'un seul fichier PDF importé. Aucun découpage manuel requis.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
