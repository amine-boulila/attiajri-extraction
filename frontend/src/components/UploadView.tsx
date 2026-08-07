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

  const handleProcessFile = async (file: File) => {
    const fileSizeStr = `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
    setIsProcessing(true);
    setCurrentFileName(file.name);
    setCurrentFileSize(fileSizeStr);
    setExtractionProgress(25);
    setStatusMessage(`Transfert de ${file.name} vers watcher/incoming/...`);

    try {
      const reader = new FileReader();
      reader.onload = async (evt) => {
        const base64 = evt.target?.result as string;
        setExtractionProgress(60);
        setStatusMessage(`Sauvegarde dans watcher/incoming/...`);

        try {
          const res = await fetch("/api/upload", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              filename: file.name,
              fileBase64: base64,
            }),
          });

          const data = await res.json();
          if (res.ok && data.success) {
            setExtractionProgress(100);
            setStatusMessage(`Succès ! Fichier "${file.name}" enregistré dans watcher/incoming/. Le Watcher & Worker ont pris en charge le document.`);

            setTimeout(() => {
              setIsProcessing(false);
            }, 2500);
          } else {
            throw new Error(data.error || "Erreur lors de la sauvegarde du fichier");
          }
        } catch (err: any) {
          console.error("[Upload error]", err);
          setStatusMessage(`Erreur: ${err.message || "Impossible de sauvegarder le fichier"}`);
          setTimeout(() => setIsProcessing(false), 3000);
        }
      };

      reader.readAsDataURL(file);
    } catch (err: any) {
      console.error("[FileReader error]", err);
      setIsProcessing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleProcessFile(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleProcessFile(e.dataTransfer.files[0]);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto py-4">
      {/* Page Header */}
      <div className="text-center md:text-left">
        <h2 className="font-display text-2xl font-bold text-[#1a1c1d]">
          Upload Mortgage Dossier
        </h2>
        <p className="text-sm text-[#524534] mt-1">
          Drag and drop dossier files to initiate AI extraction for mortgage applications.
        </p>
      </div>

      {/* Main Drag & Drop Zone Card */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`bg-white border-2 border-dashed rounded-3xl p-10 flex flex-col items-center justify-center min-h-[420px] transition-all cursor-pointer shadow-sm group relative ${
          isDragging
            ? "border-[#835500] bg-[#f5a623]/5 scale-[1.01]"
            : "border-[#d7c3ae] hover:border-[#835500] hover:bg-[#f9f9fa]"
        }`}
      >
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept=".pdf,.png,.jpg,.jpeg,.tiff,.txt"
          className="hidden"
        />

        <div className="w-24 h-24 bg-[#f5a623]/15 rounded-full flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300">
          <span
            className="material-symbols-outlined text-[#835500] text-[48px]"
            style={{ fontVariationSettings: "'FILL' 1" }}
          >
            cloud_upload
          </span>
        </div>

        <h3 className="font-display text-xl font-bold text-[#1a1c1d] mb-2 text-center">
          Drag and drop dossier files
        </h3>

        <p className="text-xs text-[#524534] text-center max-w-md mb-8 leading-relaxed">
          Glissez-déposez vos fichiers PDF ou documents de prêt immobilier ici.
          <br />
          Formats pris en charge : <span className="font-bold text-[#1a1c1d]">PDF, PNG, JPG, TIFF, TXT</span>
        </p>

        <button className="bg-[#1a1c1d] text-white px-8 py-3.5 rounded-2xl font-bold text-xs flex items-center gap-2 hover:bg-[#835500] transition-colors shadow-md cursor-pointer">
          <span className="material-symbols-outlined text-[20px]">add_circle</span>
          <span>Browse Files</span>
        </button>
      </div>

      {/* Active Processing Card (Appears during upload) */}
      {isProcessing && (
        <div className="bg-white border border-[#d7c3ae]/80 rounded-2xl p-6 shadow-md space-y-4 animate-fade-in">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-[#f5a623]/20 rounded-xl flex items-center justify-center text-[#835500]">
                <span className="material-symbols-outlined animate-spin text-[22px]">sync</span>
              </div>
              <div>
                <p className="text-xs font-bold text-[#1a1c1d]">{currentFileName}</p>
                <p className="text-[11px] text-[#524534]">{currentFileSize} • Traitement IA en cours...</p>
              </div>
            </div>
            <span className="text-xs font-bold text-[#835500] font-mono">{extractionProgress}%</span>
          </div>

          {statusMessage && (
            <p className="text-xs font-semibold text-[#835500] bg-[#f5a623]/10 p-3 rounded-xl border border-[#f5a623]/30">
              {statusMessage}
            </p>
          )}

          <div className="w-full bg-[#f3f3f4] h-2 rounded-full overflow-hidden">
            <div
              className="bg-[#835500] h-full rounded-full transition-all duration-300"
              style={{ width: `${extractionProgress}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
