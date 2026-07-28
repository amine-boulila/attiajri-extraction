import React, { useState } from "react";
import { UserProfile, saveUserProfileToStorage } from "../types";

interface SettingsViewProps {
  userProfile: UserProfile;
  onUpdateProfile: (updated: UserProfile) => void;
}

const PRESET_AVATARS = [
  "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&q=80&w=150",
  "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=150",
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=150",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=150",
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  userProfile,
  onUpdateProfile,
}) => {
  const [firstName, setFirstName] = useState(userProfile.firstName);
  const [lastName, setLastName] = useState(userProfile.lastName);
  const [job, setJob] = useState(userProfile.job);
  const [avatarUrl, setAvatarUrl] = useState(userProfile.avatarUrl);

  const [savedNotification, setSavedNotification] = useState(false);

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (evt) => {
        if (evt.target?.result) {
          setAvatarUrl(evt.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSave = () => {
    const updated: UserProfile = {
      firstName: firstName.trim() || "Utilisateur",
      lastName: lastName.trim() || "Attijari",
      job: job.trim() || "Analyste",
      avatarUrl: avatarUrl.trim(),
    };

    saveUserProfileToStorage(updated);
    onUpdateProfile(updated);

    setSavedNotification(true);
    setTimeout(() => setSavedNotification(false), 3500);
  };

  const profileJsonOutput = JSON.stringify(
    { firstName, lastName, job, avatarUrl },
    null,
    2
  );

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#1a1c1d]">
          Paramètres du Profil Utilisateur
        </h2>
        <p className="text-sm text-[#524534] mt-0.5">
          Modifiez vos informations personnelles, poste et photo de profil. Les données sont stockées au format JSON.
        </p>
      </div>

      {savedNotification && (
        <div className="bg-emerald-100 text-emerald-800 p-4 rounded-xl text-xs font-bold flex items-center gap-2 border border-emerald-300 animate-slideDown">
          <span className="material-symbols-outlined text-[20px]">check_circle</span>
          <span>Profil utilisateur mis à jour et enregistré au format JSON dans localStorage !</span>
        </div>
      )}

      {/* Main Profile Form Card */}
      <div className="bg-white border border-[#d7c3ae]/80 rounded-2xl p-6 shadow-2xs space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-[#d7c3ae]/50">
          <div className="w-10 h-10 bg-[#f5a623]/20 text-[#835500] rounded-xl flex items-center justify-center">
            <span className="material-symbols-outlined">account_circle</span>
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-[#1a1c1d]">
              Informations du Compte
            </h3>
            <p className="text-xs text-[#524534]">
              Ces informations apparaissent dans l'en-tête de l'application et sur vos validations.
            </p>
          </div>
        </div>

        {/* User Image Upload & Preview */}
        <div className="flex flex-col sm:flex-row items-center gap-6 p-4 bg-[#f9f9fa] rounded-2xl border border-[#d7c3ae]/60">
          <div className="relative group shrink-0">
            <div className="w-24 h-24 rounded-full border-4 border-white shadow-md overflow-hidden bg-amber-100">
              <img
                src={avatarUrl || PRESET_AVATARS[0]}
                alt="Aperçu Profil"
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = PRESET_AVATARS[0];
                }}
              />
            </div>
            <label className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-white">
              <span className="material-symbols-outlined text-[24px]">photo_camera</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageFileChange}
                className="hidden"
              />
            </label>
          </div>

          <div className="flex-1 space-y-3 text-center sm:text-left">
            <div>
              <h4 className="text-xs font-bold text-[#1a1c1d]">
                Photo de Profil (Image User)
              </h4>
              <p className="text-[11px] text-[#524534]">
                Importez une image depuis votre ordinateur ou collez une URL d'image direct.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <label className="px-3 py-1.5 bg-[#1a1c1d] text-white rounded-xl text-xs font-bold hover:bg-[#835500] transition-colors cursor-pointer shadow-2xs inline-flex items-center gap-1">
                <span className="material-symbols-outlined text-[16px]">upload</span>
                <span>Télécharger Image</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {/* Presets */}
            <div className="pt-2">
              <p className="text-[10px] font-bold text-[#524534] uppercase mb-1.5">
                Avatars Pré-définis
              </p>
              <div className="flex items-center justify-center sm:justify-start gap-2">
                {PRESET_AVATARS.map((url, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setAvatarUrl(url)}
                    className={`w-8 h-8 rounded-full overflow-hidden border-2 transition-all cursor-pointer ${
                      avatarUrl === url ? "border-[#835500] scale-110 shadow-sm" : "border-transparent opacity-70 hover:opacity-100"
                    }`}
                  >
                    <img src={url} alt={`Preset ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Input Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-[#1a1c1d] mb-1.5">
              Prénom (First Name)
            </label>
            <input
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="ex: Amine"
              className="w-full bg-[#f3f3f4] border border-[#d7c3ae] rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#1a1c1d] focus:outline-none focus:ring-2 focus:ring-[#835500]/20 focus:border-[#835500]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1a1c1d] mb-1.5">
              Nom (Last Name)
            </label>
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="ex: Mansouri"
              className="w-full bg-[#f3f3f4] border border-[#d7c3ae] rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#1a1c1d] focus:outline-none focus:ring-2 focus:ring-[#835500]/20 focus:border-[#835500]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#1a1c1d] mb-1.5">
            Poste / Intitulé du Job (Job Title)
          </label>
          <input
            type="text"
            value={job}
            onChange={(e) => setJob(e.target.value)}
            placeholder="ex: Senior Risk Analyst"
            className="w-full bg-[#f3f3f4] border border-[#d7c3ae] rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#1a1c1d] focus:outline-none focus:ring-2 focus:ring-[#835500]/20 focus:border-[#835500]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#1a1c1d] mb-1.5">
            URL Direct de la Photo (Optionnel)
          </label>
          <input
            type="text"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            placeholder="https://..."
            className="w-full bg-[#f3f3f4] border border-[#d7c3ae] rounded-xl px-3.5 py-2.5 text-xs font-mono text-[#1a1c1d] focus:outline-none focus:ring-2 focus:ring-[#835500]/20 focus:border-[#835500]"
          />
        </div>

        {/* JSON Preview Box */}
        <div className="pt-2">
          <div className="flex justify-between items-center mb-1.5">
            <label className="text-[11px] font-bold text-[#524534] uppercase tracking-wider flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#835500]">code</span>
              <span>Aperçu du Format JSON Stocké (localStorage)</span>
            </label>
            <span className="text-[10px] font-mono text-[#835500] font-bold bg-[#f5a623]/10 px-2 py-0.5 rounded">
              JSON Format
            </span>
          </div>
          <pre className="bg-[#1a1c1d] text-emerald-400 p-4 rounded-xl text-xs font-mono overflow-x-auto shadow-inner border border-[#d7c3ae]/30">
            {profileJsonOutput}
          </pre>
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button
          onClick={handleSave}
          className="brand-gradient text-white px-6 py-3 rounded-xl font-bold text-xs shadow-md hover:brightness-95 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-[18px]">save</span>
          <span>Enregistrer le Profil Utilisateur (JSON)</span>
        </button>
      </div>
    </div>
  );
};
