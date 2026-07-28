import React from "react";

interface ReleaseNotesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDeployModel: () => void;
}

export const ReleaseNotesModal: React.FC<ReleaseNotesModalProps> = ({
  isOpen,
  onClose,
  onDeployModel,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white border border-[#d7c3ae] rounded-2xl max-w-xl w-full p-6 shadow-xl space-y-5 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-[#857462] hover:text-[#1a1c1d] p-1 rounded-lg hover:bg-[#f3f3f4]"
        >
          <span className="material-symbols-outlined text-[20px]">close</span>
        </button>

        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl brand-gradient flex items-center justify-center text-white shadow-xs">
            <span className="material-symbols-outlined text-[28px]">rocket_launch</span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#835500] bg-[#f5a623]/20 px-2 py-0.5 rounded-full">
              Mise à jour V2.4 Phoenix
            </span>
            <h3 className="font-display text-lg font-bold text-[#1a1c1d] mt-1">
              Notes de Version : Modèle 'V2.4 Phoenix'
            </h3>
          </div>
        </div>

        <div className="space-y-3 text-xs text-[#524534] leading-relaxed border-y border-[#d7c3ae]/50 py-4 max-h-[350px] overflow-y-auto">
          <p className="font-semibold text-[#1a1c1d]">
            Ce nouveau modèle d'extraction documentaire IA apporte des améliorations majeures pour les dossiers de crédit immobilier Attijari Bank :
          </p>

          <ul className="space-y-2 list-disc pl-4 text-[#1a1c1d]">
            <li>
              <strong>Gain de Précision (+2.1%) :</strong> Réduction significative des faux positifs sur les chiffres manuscrits arabes et français (surfaces, montants en TND).
            </li>
            <li>
              <strong>Découpage Intelligent Avancé :</strong> Traitement des liasses de plus de 40 pages incluant CIN, fiches de paie, extraits cadastraux et contrats de prêt.
            </li>
            <li>
              <strong>Vitesse d'Inférence :</strong> Réduction du temps moyen de cycle de 2.4 min à 1.8 min par dossier.
            </li>
            <li>
              <strong>Rapprochement Taux & Durée :</strong> Vérification automatique de cohérence entre le montant du prêt et la capacité d'endettement.
            </li>
          </ul>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            onClick={onClose}
            className="px-4 py-2.5 border border-[#d7c3ae] text-[#1a1c1d] rounded-xl text-xs font-bold hover:bg-[#f3f3f4] transition-colors"
          >
            Fermer
          </button>
          <button
            onClick={() => {
              onDeployModel();
              onClose();
            }}
            className="px-5 py-2.5 brand-gradient text-white rounded-xl text-xs font-bold shadow-md hover:brightness-95 transition-all flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">publish</span>
            <span>Déployer la V2.4 Phoenix</span>
          </button>
        </div>
      </div>
    </div>
  );
};
