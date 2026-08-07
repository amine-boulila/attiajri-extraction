import React from "react";
import { ActiveTab, UserProfile } from "../types";

interface SidebarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onNewExtraction: () => void;
  userProfile?: UserProfile;
  isOpen?: boolean;
  onToggle?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  onNewExtraction,
  userProfile,
  isOpen = true,
  onToggle,
}) => {
  const fullName = userProfile
    ? `${userProfile.firstName} ${userProfile.lastName}`
    : "Amine Boulila";
  const jobTitle = userProfile?.job || "Ai Intern";
  const avatar =
    userProfile?.avatarUrl ||
    "https://media.licdn.com/dms/image/v2/D4E03AQF8BEpdUWjbSQ/profile-displayphoto-shrink_800_800/profile-displayphoto-shrink_800_800/0/1730918701211?e=1787788800&v=beta&t=kMu79VRNrqFP7JH-H8GUOnyVemNrzL_EHGWYJIjOA7c";

  return (
    <aside
      className={`w-[260px] h-screen fixed left-0 top-0 border-r border-[#d7c3ae]/60 bg-[#f9f9fa] flex flex-col py-4 z-50 shadow-xs transition-transform duration-300 ease-in-out ${
        isOpen ? "translate-x-0" : "-translate-x-full"
      }`}
    >
      {/* Brand Header & Hide Sidebar Toggle */}
      <div className="px-6 mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {/* Attijari Bank SVG Logo Icon */}
          <div className="w-10 h-10 rounded-lg brand-gradient flex items-center justify-center shadow-xs shrink-0 relative overflow-hidden">
            <svg
              viewBox="0 0 100 100"
              className="w-7 h-7 text-white fill-current drop-shadow-xs"
            >
              <path d="M 10,65 L 30,35 L 45,55 L 60,35 L 75,55 L 90,35 L 90,65 Z" fill="#1a1c1d" />
              <rect x="25" y="52" width="6" height="6" fill="#f5a623" />
            </svg>
          </div>
          <div className="overflow-hidden">
            <h1 className="font-display font-black text-[18px] leading-tight uppercase tracking-tight brand-text-gradient">
              Attijari Bank
            </h1>
            <p className="font-sans text-[10px] text-[#524534] font-semibold uppercase tracking-widest">
              Document Intelligence
            </p>
          </div>
        </div>

        {onToggle && (
          <button
            onClick={onToggle}
            className="p-1.5 rounded-lg text-[#524534] hover:text-[#1a1c1d] hover:bg-[#e2e2e3]/60 transition-colors cursor-pointer"
            title="Masquer le menu latéral"
          >
            <span className="material-symbols-outlined text-[20px]">menu_open</span>
          </button>
        )}
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 space-y-1.5 px-3">
        <button
          onClick={() => setActiveTab("dashboard")}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium text-sm transition-all duration-200 ${
            activeTab === "dashboard"
              ? "text-[#644000] bg-[#f5a623]/25 font-bold shadow-xs"
              : "text-[#524534] hover:bg-[#e2e2e3]/60 hover:text-[#1a1c1d]"
          }`}
        >
          <span className="material-symbols-outlined text-[22px]">dashboard</span>
          <span>Dashboard</span>
        </button>

        <button
          onClick={() => setActiveTab("documents")}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium text-sm transition-all duration-200 ${
            activeTab === "documents" || activeTab === "review"
              ? "text-[#644000] bg-[#f5a623]/25 font-bold shadow-xs"
              : "text-[#524534] hover:bg-[#e2e2e3]/60 hover:text-[#1a1c1d]"
          }`}
        >
          <span
            className="material-symbols-outlined text-[22px]"
            style={{
              fontVariationSettings: activeTab === "documents" || activeTab === "review" ? "'FILL' 1" : "'FILL' 0",
            }}
          >
            description
          </span>
          <span>Documents</span>
        </button>

        <button
          onClick={() => setActiveTab("upload")}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium text-sm transition-all duration-200 ${
            activeTab === "upload"
              ? "text-[#644000] bg-[#f5a623]/25 font-bold shadow-xs"
              : "text-[#524534] hover:bg-[#e2e2e3]/60 hover:text-[#1a1c1d]"
          }`}
        >
          <span
            className="material-symbols-outlined text-[22px]"
            style={{
              fontVariationSettings: activeTab === "upload" ? "'FILL' 1" : "'FILL' 0",
            }}
          >
            cloud_upload
          </span>
          <span>Upload</span>
        </button>

        <button
          onClick={() => setActiveTab("settings")}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium text-sm transition-all duration-200 ${
            activeTab === "settings"
              ? "text-[#644000] bg-[#f5a623]/25 font-bold shadow-xs"
              : "text-[#524534] hover:bg-[#e2e2e3]/60 hover:text-[#1a1c1d]"
          }`}
        >
          <span className="material-symbols-outlined text-[22px]">settings</span>
          <span>Settings</span>
        </button>
      </nav>

      {/* Action Button */}
      <div className="px-4 mt-auto mb-4">
        <button
          onClick={onNewExtraction}
          className="w-full brand-gradient text-white font-bold py-3 px-4 rounded-xl shadow-md flex items-center justify-center gap-2 hover:brightness-95 active:scale-[0.98] transition-all cursor-pointer"
        >
          <span
            className="material-symbols-outlined text-[20px]"
            style={{ fontVariationSettings: "'FILL' 1" }}
          >
            add_circle
          </span>
          <span className="text-sm">Nouvelle Extraction</span>
        </button>
      </div>

      {/* User Footer Profile */}
      <div className="px-4 pt-3 border-t border-[#d7c3ae]/40">
        <div
          onClick={() => setActiveTab("settings")}
          className="flex items-center gap-3 p-2 rounded-xl hover:bg-[#e8e8e9] transition-colors cursor-pointer"
          title="Modifier le profil dans Settings"
        >
          <div className="w-9 h-9 rounded-full border-2 border-[#f5a623] overflow-hidden bg-slate-200 shrink-0">
            <img
              src={avatar}
              alt={fullName}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 overflow-hidden">
            <p className="text-xs font-bold text-[#1a1c1d] truncate">{fullName}</p>
            <p className="text-[10px] text-[#524534] uppercase font-semibold tracking-wider truncate">
              {jobTitle}
            </p>
          </div>
          <span className="material-symbols-outlined text-[#857462] text-[18px]">
            settings
          </span>
        </div>
      </div>
    </aside>
  );
};
