import React, { useState, useEffect, useRef } from 'react';

export default function Sidebar({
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

  // Cek apakah user memiliki peran admin
  const isAdmin = user && (user.role === 'admin' || user.email === 'admin@travel.ai');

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
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col justify-between border-r border-slate-700 bg-slate-800 p-4 transition-transform duration-200 ease-out md:static md:w-56 md:translate-x-0 lg:w-64 lg:p-6 shrink-0 ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="mb-8 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center font-bold text-xl text-white">
                BA
              </div>
              <div>
                <h1 className="font-bold text-lg leading-none text-white"> Bali Travel AI</h1>
                <span className="text-xs text-slate-400">Smart Assistant</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Tutup menu"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-700 hover:text-white md:hidden"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <nav className="space-y-2">
            {/* Menu Planner */}
            <button
              onClick={() => handleSelectTab('planner')}
              className={`w-full text-left px-4 py-3 rounded-xl font-medium transition text-xs ${
                activeTab === 'planner'
                  ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/30'
                  : 'text-slate-400 hover:bg-slate-700/50'
              }`}
            >
              Planner Dashboard
            </button>

            {/* Menu Riwayat */}
            <button
              onClick={() => handleSelectTab('history')}
              className={`w-full text-left px-4 py-3 rounded-xl font-medium transition text-xs ${
                activeTab === 'history'
                  ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/30'
                  : 'text-slate-400 hover:bg-slate-700/50'
              }`}
            >
              Riwayat Itinerary
            </button>

            {/* Menu Profil Saya */}
            <button
              onClick={() => handleSelectTab('profile')}
              className={`w-full text-left px-4 py-3 rounded-xl font-medium transition text-xs ${
                activeTab === 'profile'
                  ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/30'
                  : 'text-slate-400 hover:bg-slate-700/50'
              }`}
            >
              Profil Saya
            </button>

            {/* Menu Manajemen Data (Hanya tampil jika user adalah Admin) */}
            {isAdmin && (
              <button
                onClick={() => handleSelectTab('admin')}
                className={`w-full text-left px-4 py-3 rounded-xl font-medium transition text-xs ${
                  activeTab === 'admin'
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    : 'text-amber-500/80 hover:bg-slate-700/50'
                }`}
              >
                Manajemen Data (Admin)
              </button>
            )}
          </nav>
        </div>

        {/* Profile & Auth Section */}
        <div ref={menuRef} className="relative pt-4 border-t border-slate-700/60">
          {user ? (
            <>
              {/* Popup menu */}
              {isMenuOpen && (
                <div className="absolute bottom-full left-0 right-0 mb-2 overflow-hidden rounded-xl border border-slate-700 bg-slate-800 shadow-xl shadow-black/30">
                  <div className="border-b border-slate-700 px-3 py-2.5">
                    <span className="block text-[10px] uppercase tracking-wider text-slate-500">
                      Akun aktif
                    </span>
                    <span className="block truncate text-xs font-semibold text-white">
                      {user.username || user.name}
                    </span>
                    <span className="block truncate text-[10px] text-slate-400">
                      {user.email}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      handleSelectTab('profile');
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-slate-200 transition hover:bg-slate-700/60"
                  >
                    👤 Profil Saya
                  </button>

                  {otherAccounts.length > 0 && (
                    <div className="border-t border-slate-700">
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
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-indigo-500/40 bg-indigo-500/20 text-[10px] font-bold uppercase text-indigo-300">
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
                    className="flex w-full items-center gap-2 border-t border-slate-700 px-3 py-2.5 text-left text-xs text-slate-200 transition hover:bg-slate-700/60"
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

              {/* Kartu user (tombol pembuka menu) */}
              <button
                type="button"
                onClick={() => setIsMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={isMenuOpen}
                className="flex w-full items-center justify-between rounded-xl border border-slate-700 bg-slate-700/40 p-3 text-left transition hover:bg-slate-700/60"
              >
                <div className="flex items-center gap-2.5 truncate pr-2">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-indigo-500/40 bg-indigo-500/20 text-xs font-bold uppercase text-indigo-300">
                    {(user.username || user.name || 'U').charAt(0)}
                  </div>
                  <div className="truncate">
                    <span className="block truncate text-xs font-semibold text-white">
                      {user.username || user.name}
                    </span>
                    <span className="block truncate text-[10px] text-slate-400">
                      {user.email}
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
            </>
          ) : (
            /* Tampilan ketika Belum Login */
            <button
              onClick={() => {
                onCloseMobile?.();
                onOpenAuth?.();
              }}
              className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-medium text-white transition hover:bg-indigo-500"
            >
              Masuk / Daftar
            </button>
          )}
        </div>
      </aside>
    </>
  );
}