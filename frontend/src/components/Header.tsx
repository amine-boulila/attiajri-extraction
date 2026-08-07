import React, { useState, useRef, useEffect } from "react";
import { AppNotification, UserProfile } from "../types";

interface HeaderProps {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  notifications: AppNotification[];
  userProfile: UserProfile;
  onMarkAllRead: () => void;
  onClearNotifications: () => void;
  onSelectNotificationDoc?: (docId: number) => void;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  searchQuery,
  setSearchQuery,
  notifications,
  userProfile,
  onMarkAllRead,
  onClearNotifications,
  onSelectNotificationDoc,
  isSidebarOpen = true,
  onToggleSidebar,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleToggle = () => {
    setIsOpen((prev) => !prev);
    if (!isOpen && unreadCount > 0) {
      onMarkAllRead();
    }
  };

  return (
    <header
      className={`fixed top-0 right-0 h-16 bg-[#f9f9fa]/80 backdrop-blur-md border-b border-[#d7c3ae]/60 z-40 px-6 flex items-center justify-between shadow-2xs transition-all duration-300 ease-in-out ${
        isSidebarOpen ? "w-[calc(100%-260px)]" : "w-full"
      }`}
    >
      {/* Sidebar Toggle + Global Search Bar */}
      <div className="flex items-center gap-3 flex-1 max-w-lg">
        {onToggleSidebar && (
          <button
            onClick={onToggleSidebar}
            className="p-2 text-[#524534] hover:text-[#1a1c1d] hover:bg-[#e2e2e3]/60 rounded-xl transition-colors cursor-pointer shrink-0"
            title={isSidebarOpen ? "Masquer le menu latéral" : "Afficher le menu latéral"}
          >
            <span className="material-symbols-outlined text-[22px]">
              {isSidebarOpen ? "menu_open" : "menu"}
            </span>
          </button>
        )}

        <div className="relative group flex-1">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#857462] group-focus-within:text-[#835500] transition-colors text-[20px]">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher nom de document (Live search API)..."
            className="w-full pl-10 pr-4 py-2 bg-[#f3f3f4] border border-[#d7c3ae]/80 rounded-full text-xs text-[#1a1c1d] placeholder-[#857462] focus:outline-none focus:ring-2 focus:ring-[#835500]/20 focus:border-[#835500] transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#857462] hover:text-[#1a1c1d]"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          )}
        </div>
      </div>

      {/* Right Utility Navigation */}
      <div className="flex items-center gap-4 relative" ref={dropdownRef}>
        {/* Notification Bell Button */}
        <button
          onClick={handleToggle}
          className="p-2 text-[#524534] hover:text-[#835500] hover:bg-[#e2e2e3]/50 rounded-full transition-colors relative cursor-pointer"
          title="Notifications Événements WebSocket"
        >
          <span className="material-symbols-outlined text-[22px]">notifications</span>
          {unreadCount > 0 ? (
            <span className="absolute top-0.5 right-0.5 min-w-5 h-5 px-1 bg-[#b32a19] text-white text-[10px] font-black rounded-full border-2 border-[#f9f9fa] flex items-center justify-center animate-pulse">
              {unreadCount}
            </span>
          ) : notifications.length > 0 ? (
            <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-[#835500] rounded-full border-2 border-[#f9f9fa]"></span>
          ) : null}
        </button>

        {/* Notifications Dropdown Panel */}
        {isOpen && (
          <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white border border-[#d7c3ae]/80 rounded-2xl shadow-xl z-50 overflow-hidden animate-slideDown">
            <div className="p-4 border-b border-[#d7c3ae]/60 bg-[#f3f3f4] flex justify-between items-center">
              <div>
                <h4 className="font-display text-xs font-bold text-[#1a1c1d] uppercase tracking-wider">
                  Événements WebSocket ({notifications.length})
                </h4>
                <p className="text-[10px] text-[#524534]">
                  Notifications stockées en temps réel
                </p>
              </div>
              {notifications.length > 0 && (
                <button
                  onClick={onClearNotifications}
                  className="text-[11px] text-[#857462] hover:text-[#b32a19] font-bold hover:underline"
                >
                  Vider
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-[#e2e2e3]">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#524534]">
                  <span className="material-symbols-outlined text-[32px] text-[#d7c3ae] mb-2">
                    notifications_off
                  </span>
                  <p className="font-semibold">Aucune notification enregistrée</p>
                  <p className="text-[11px] text-[#857462] mt-1">
                    Les événements WebSocket PostgreSQL (création, modification, suppression) s'afficheront ici.
                  </p>
                </div>
              ) : (
                notifications.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => {
                      if (item.documentId && onSelectNotificationDoc) {
                        onSelectNotificationDoc(item.documentId);
                        setIsOpen(false);
                      }
                    }}
                    className={`p-3.5 hover:bg-[#f3f3f4] transition-colors cursor-pointer flex gap-3 items-start ${
                      !item.read ? "bg-[#f5a623]/5" : ""
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {item.type === "created" && (
                        <span className="material-symbols-outlined text-emerald-600 text-[20px]">
                          add_circle
                        </span>
                      )}
                      {item.type === "updated" && (
                        <span className="material-symbols-outlined text-sky-600 text-[20px]">
                          published_with_changes
                        </span>
                      )}
                      {item.type === "deleted" && (
                        <span className="material-symbols-outlined text-rose-600 text-[20px]">
                          delete
                        </span>
                      )}
                      {item.type === "info" && (
                        <span className="material-symbols-outlined text-[#835500] text-[20px]">
                          info
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-center mb-0.5">
                        <p className="text-xs font-bold text-[#1a1c1d] truncate">
                          {item.title}
                        </p>
                        <span className="text-[10px] text-[#857462] font-semibold shrink-0 ml-2">
                          {item.timestamp}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#524534] leading-relaxed">
                        {item.message}
                      </p>
                      {item.status && (
                        <span className={`inline-block mt-1 px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                          item.status === "done" ? "bg-emerald-100 text-emerald-800" :
                          item.status === "processing" ? "bg-sky-100 text-sky-800" :
                          item.status === "failed" ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"
                        }`}>
                          {item.status}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <button
          className="p-2 text-[#524534] hover:text-[#835500] hover:bg-[#e2e2e3]/50 rounded-full transition-colors cursor-pointer"
          title="Aide & Documentation"
        >
          <span className="material-symbols-outlined text-[22px]">help_outline</span>
        </button>

        <div className="h-6 w-[1px] bg-[#d7c3ae]/60 mx-1"></div>

        {/* Dynamic User Profile Badge */}
        <div className="flex items-center gap-3 pl-1">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-bold text-[#1a1c1d]">
              {userProfile.firstName} {userProfile.lastName}
            </p>
            <p className="text-[10px] font-semibold text-[#524534] uppercase tracking-wider">
              {userProfile.job}
            </p>
          </div>
          <div className="w-9 h-9 rounded-full border-2 border-[#ffddb4] overflow-hidden bg-amber-100 shrink-0">
            <img
              src={userProfile.avatarUrl}
              alt={`${userProfile.firstName} ${userProfile.lastName}`}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>
    </header>
  );
};
