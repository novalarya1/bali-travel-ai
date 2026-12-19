import React, { useState } from 'react';
import AdminSidebar from './AdminSidebar';
import UserManagement from './admin/UserManagement';
import DestinationManagement from './admin/DestinationManagement';
import AdminChat from './admin/AdminChat';

export default function AdminDashboard({
  user,
  token,
  accounts = [],
  onSwitchAccount,
  onOpenLogin,
  onLogout,
}) {
  const [activeTab, setActiveTab] = useState('users');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-slate-950 font-sans text-slate-100 md:flex-row">
      {/* Header Mobile Admin dengan Tombol Burger */}
      <header className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900 px-3 py-2.5 md:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(true)}
            aria-label="Buka menu admin"
            aria-expanded={isMobileSidebarOpen}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-200 transition hover:bg-slate-700 hover:text-white active:scale-95"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500 text-xs font-bold text-slate-950">
              AT
            </div>
            <span className="text-sm font-bold text-white">Admin Panel</span>
          </div>
        </div>
      </header>

      <AdminSidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
        accounts={accounts}
        onSwitchAccount={onSwitchAccount}
        onOpenAuth={onOpenLogin}
        onLogout={onLogout}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      <main className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 md:p-8">
        {activeTab === 'users' && <UserManagement token={token} />}
        {activeTab === 'data-management' && <DestinationManagement token={token} />}
        {activeTab === 'messages' && <AdminChat token={token} />}
      </main>
    </div>
  );
}