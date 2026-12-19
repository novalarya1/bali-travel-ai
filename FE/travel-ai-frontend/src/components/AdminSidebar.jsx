import React, { useState, useEffect, useRef } from 'react';

export default function AdminSidebar({
  activeTab,
  setActiveTab,
  user,
  accounts = [],
  onSwitchAccount,
  onOpenAuth,
  onLogout,
  isMobileOpen = false,
  onCloseMobile,
}) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef(null);

  // Tutup menu saat klik di luar area
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Tutup drawer mobile saat tekan Escape
  useEffect(() => {
    if (!isMobileOpen) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onCloseMobile?.();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  // Ambil nama tampilan admin
  const displayName = user?.username || user?.name || user?.email?.split('@')[0] || 'Admin';

  const keyOf = (u) => String(u?.id ?? u?.email ?? '');
  const otherAccounts = accounts.filter((a) => keyOf(a.user) !== keyOf(user));

  const handleSelectTab = (tab) => {
    setActiveTab(tab);
    onCloseMobile?.();
  };

  return (
    <>
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs md:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-[100dvh] w-64 flex-col justify-between border-r border-slate-800 bg-slate-900 p-6 transition-transform duration-200 ease-out md:static md:h-screen md:translate-x-0 shrink-0 ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          {/* Header Logo */}
          <div className="mb-8 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-500 rounded-xl flex items-center justify-center font-bold text-xl text-slate-950 shadow-lg shadow-amber-500/20">
                AT
              </div>
              <div>
                <h1 className="font-bold text-lg leading-none text-white">Bali Travel AI</h1>
                <span className="text-xs font-semibold text-amber-400">Admin Panel</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Tutup menu admin"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white md:hidden"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Navigation Menu */}
          <nav className="space-y-2">
            <button
              onClick={() => handleSelectTab('users')}
              className={`w-full text-left px-4 py-3 rounded-xl font-medium transition text-xs flex items-center gap-3 ${
                activeTab === 'users'
                  ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
              User Pengguna
            </button>

            <button
              onClick={() => handleSelectTab('data-management')}
              className={`w-full text-left px-4 py-3 rounded-xl font-medium transition text-xs flex items-center gap-3 ${
                activeTab === 'data-management'
                  ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4" />
              </svg>
              Manajemen Data
            </button>

            <button
              onClick={() => handleSelectTab('messages')}
              className={`w-full text-left px-4 py-3 rounded-xl font-medium transition text-xs flex items-center gap-3 ${
                activeTab === 'messages'
                  ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              Pesan Pengguna
            </button>
          </nav>
        </div>

        {/* Profile & Auth Section */}
        <div ref={menuRef} className="relative pt-4 border-t border-slate-800">
          {/* Popup menu */}
          {isMenuOpen && (
            <div className="absolute bottom-full left-0 right-0 mb-2 overflow-hidden rounded-xl border border-slate-700 bg-slate-800 shadow-xl shadow-black/30">
              <div className="border-b border-slate-700 px-3 py-2.5">
                <span className="block text-[10px] uppercase tracking-wider text-slate-500">
                  Akun aktif
                </span>
                <span className="block truncate text-xs font-semibold text-white">
                  {displayName}
                </span>
                <span className="block truncate text-[10px] text-slate-400">
                  {user?.email}
                </span>
              </div>

              {otherAccounts.length > 0 && (
                <div>
                  <span className="block px-3 pt-2.5 pb-1 text-[10px] uppercase tracking-wider text-slate-500">
                    Alihkan ke akun
                  </span>

                  {otherAccounts.map((account) => (
                    <button
                      key={keyOf(account.user)}
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onCloseMobile?.();
                        onSwitchAccount?.(account);
                      }}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition hover:bg-slate-700/60"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-amber-500/40 bg-amber-500/20 text-[10px] font-bold uppercase text-amber-300">
                        {(account.user.username || account.user.name || 'U').charAt(0)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-medium text-slate-100">
                          {account.user.username || account.user.name}
                        </span>
                        <span className="block truncate text-[10px] text-slate-400">
                          {account.user.email}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setIsMenuOpen(false);
                  onCloseMobile?.();
                  onOpenAuth?.();
                }}
                className={`flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-slate-200 transition hover:bg-slate-700/60 ${
                  otherAccounts.length > 0 ? 'border-t border-slate-700' : ''
                }`}
              >
                ➕ Tambah Akun Lain
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsMenuOpen(false);
                  onCloseMobile?.();
                  onLogout?.();
                }}
                className="flex w-full items-center gap-2 border-t border-slate-700 px-3 py-2.5 text-left text-xs font-semibold text-rose-400 transition hover:bg-rose-500/10"
              >
                🚪 Keluar
              </button>
            </div>
          )}

          {/* Kartu admin (tombol pembuka menu) */}
          <button
            type="button"
            onClick={() => setIsMenuOpen((open) => !open)}
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            className="flex w-full items-center justify-between rounded-xl border border-slate-700/50 bg-slate-800/60 p-3 text-left transition hover:bg-slate-800"
          >
            <div className="flex items-center gap-2.5 truncate pr-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/20 text-xs font-bold uppercase text-amber-400">
                {displayName.charAt(0)}
              </div>
              <div className="truncate">
                <span className="block truncate text-xs font-semibold text-white">
                  {displayName}
                </span>
                <span className="block truncate text-[10px] font-medium text-amber-400">
                  Administrator
                </span>
              </div>
            </div>

            <span
              className={`shrink-0 text-slate-400 transition ${
                isMenuOpen ? 'rotate-180' : ''
              }`}
            >
              ▲
            </span>
          </button>
        </div>
      </aside>
    </>
  );
}