import React, { useState, useEffect, useRef } from 'react';

import Sidebar from './Sidebar';
import FilterBar from './FilterBar';
import ChatPanel from './ChatPanel';
import ItineraryCard from './ItineraryCard';
import HistoryModal from './HistoryModal';
import ExportActions from './ExportActions';
import AuthModal from './AuthModal';
import UserProfile from './UserProfile';
import ChatAdminWidget from './ChatAdminWidget';

import { fetchAPI } from '../services/api';

export default function Dashboard({
  user: propUser,
  token: propToken,
  accounts = [],
  onSwitchAccount,
  onLogout: propLogout,
  onOpenLogin,
}) {
  // ==========================================
  // INITIAL AUTH STATE
  // ==========================================

  const getInitialUser = () => {
    try {
      const savedUser = localStorage.getItem('user');

      if (!savedUser || savedUser === 'undefined') {
        return null;
      }

      return JSON.parse(savedUser);
    } catch {
      return null;
    }
  };

  const getInitialToken = () =>
    localStorage.getItem('token') ||
    localStorage.getItem('access_token') ||
    null;

  const [activeTab, setActiveTab] = useState('planner');
  const [mobilePanel, setMobilePanel] = useState('chat');
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const [user, setUser] = useState(
    propUser ?? getInitialUser()
  );

  const [token, setToken] = useState(
    propToken ?? getInitialToken()
  );

  const isLoggedIn = Boolean(user && token);

  // Tab yang ingin dibuka setelah login (Profil / Riwayat). Kedaluwarsa 5 menit.
  const pendingTab = useRef(null);

  // ==========================================
  // FILTERS
  // ==========================================

  const [filters, setFilters] = useState({
    budget: 'Menengah',
    duration: '3 Hari',
    category: '',
  });

  // ==========================================
  // CHAT AND ITINERARY STATE
  // ==========================================

  const [messages, setMessages] = useState([
    {
      sender: 'ai',
      text: 'Halo! Ada yang bisa dibantu untuk rencana liburanmu?',
    },
  ]);

  const [itinerary, setItinerary] = useState(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isItinerarySaved, setIsItinerarySaved] = useState(false);

  // Mencegah request penyimpanan yang sama berjalan bersamaan.
  const savingKeys = useRef(new Set());

  // Menyimpan key itinerary yang sudah berhasil disimpan.
  const savedItineraryKeys = useRef(new Set());

  // ==========================================
  // SYNC PROPS
  // ==========================================

  useEffect(() => {
    if (propUser !== undefined) {
      setUser(propUser);
    }

    if (propToken !== undefined) {
      setToken(propToken);
    }
  }, [propUser, propToken]);

  // ==========================================
  // RESET SAAT GANTI AKUN
  // ==========================================

  const previousUserKey = useRef(String(user?.id ?? user?.email ?? ''));

  useEffect(() => {
    const currentKey = String(user?.id ?? user?.email ?? '');

    if (previousUserKey.current && currentKey && previousUserKey.current !== currentKey) {
      setItinerary(null);
      setIsItinerarySaved(false);
      setIsHistoryOpen(false);
      setActiveTab('planner');
      setMobilePanel('chat');
      setMessages([
        {
          sender: 'ai',
          text: `Berpindah ke akun ${user?.username || user?.name || user?.email}. Ada yang bisa dibantu?`,
        },
      ]);

      savedItineraryKeys.current.clear();
      savingKeys.current.clear();
    }

    previousUserKey.current = currentKey;
  }, [user]);

    // Profil hanya untuk pengguna login: tutup jika logout atau sesi berakhir dari luar
  useEffect(() => {
    if (!isLoggedIn && activeTab === 'profile') {
      setActiveTab('planner');
    }
  }, [isLoggedIn, activeTab]);

  // Setelah login berhasil, lanjutkan ke tab yang tadi diminta
  useEffect(() => {
    if (!isLoggedIn || !pendingTab.current) return;

    const { tab, at } = pendingTab.current;
    pendingTab.current = null;

    if (Date.now() - at > 5 * 60 * 1000) return;

    if (tab === 'history') {
      setIsHistoryOpen(true);
    } else {
      setActiveTab(tab);
    }
  }, [isLoggedIn]);

  // ==========================================
  // AUTH MODAL
  // ==========================================

  const handleOpenAuthModal = () => {
    if (onOpenLogin) {
      onOpenLogin();
    } else {
      setIsAuthOpen(true);
    }
  };

  // ==========================================
  // NORMALIZE ITINERARY
  // ==========================================

  const normalizeItinerary = (data) => {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Data itinerary tidak valid.');
    }

    let days = null;

    if (Array.isArray(data.itinerary)) {
      days = data.itinerary;
    } else if (Array.isArray(data.days)) {
      days = data.days;
    }

    if (!days) {
      throw new Error(
        'Data AI tidak memiliki daftar hari itinerary yang valid.'
      );
    }

    return {
      ...data,
      title: data.title || 'Rencana Perjalanan',
      itinerary: days,
    };
  };

  // Ambil teks dari labels bahasa pengguna, dengan cadangan Indonesia.
  const say = (labels, key, fallback, vars = {}) => {
    let text = labels?.[key] || fallback;

    Object.entries(vars).forEach(([name, value]) => {
      text = text.split(`{${name}}`).join(String(value));
    });

    return text;
  };

  // ==========================================
  // SAVE ITINERARY TO LARAVEL
  // ==========================================

  const saveItineraryToDatabase = async (
    data,
    currentToken,
    options = {}
  ) => {
    if (!currentToken) {
      throw new Error(
        'Silakan login terlebih dahulu untuk menyimpan itinerary.'
      );
    }

    const normalized = normalizeItinerary(data);

    const payload = {
      title: normalized.title,

      budget_category:
        normalized.budget_category ??
        normalized.budgetCategory ??
        filters.budget,

      total_cost: String(
        normalized.total_cost ??
        normalized.totalCost ??
        ''
      ),

      duration: String(
        normalized.duration ??
        filters.duration
      ),

      itinerary: normalized,
    };

    const saveKey = JSON.stringify(payload);

    // Jika sudah tersimpan, jangan kirim request ulang.
    if (
      !options.force &&
      savedItineraryKeys.current.has(saveKey)
    ) {
      return {
        success: true,
        alreadySaved: true,
      };
    }

    // Hindari dua request penyimpanan identik bersamaan.
    if (savingKeys.current.has(saveKey)) {
      throw new Error(
        'Itinerary ini sedang dalam proses penyimpanan.'
      );
    }

    savingKeys.current.add(saveKey);

    try {
      console.log(
        'Mengirim itinerary ke Laravel:',
        payload
      );

      const result = await fetchAPI(
        '/itinerary-history',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        },
        currentToken
      );

      console.log(
        'Respons penyimpanan itinerary:',
        result
      );

      if (!result || result.success !== true) {
        throw new Error(
          result?.message ||
          result?.error ||
          'Server tidak mengonfirmasi penyimpanan itinerary.'
        );
      }

      savedItineraryKeys.current.add(saveKey);

      return {
        ...result,
        success: true,
      };
    } finally {
      savingKeys.current.delete(saveKey);
    }
  };

  // ==========================================
  // GENERATE ITINERARY
  // ==========================================

  const handleSendMessage = async (text) => {
    if (!text?.trim() || isGenerating || isSaving) {
      return;
    }

    const userMessage = text.trim();

    setMessages((previous) => [
      ...previous,
      {
        sender: 'user',
        text: userMessage,
      },
    ]);

    setIsGenerating(true);
    setIsItinerarySaved(false);

    const daysNumber =
      parseInt(filters.duration, 10) || 3;

    try {
      // 1. Request itinerary ke backend.
      const result = await fetchAPI(
        '/generate-itinerary',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            days: daysNumber,
            message: userMessage,
            prompt: userMessage,
            category_ids: filters.category ? [Number(filters.category)] : undefined,
            budget: filters.budget,
          }),
        },
        token
      );

      if (
        !result ||
        result.success === false ||
        result.error
      ) {
        throw new Error(
          result?.message ||
          result?.error ||
          'Gagal membuat itinerary.'
        );
      }

      // 2. Ambil data sesuai respons controller Laravel.
      let rawContent =
        result.data ??
        result.itinerary ??
        result.raw_recommendation ??
        result.reply ??
        result;

      // 3. Parse JSON jika backend mengirim string.
      if (typeof rawContent === 'string') {
        const cleanedText = rawContent
          .replace(
            /^```(?:json)?\s*/i,
            ''
          )
          .replace(
            /\s*```$/,
            ''
          )
          .trim();

        try {
          rawContent = JSON.parse(cleanedText);
        } catch {
          throw new Error(
            'Respons AI bukan JSON itinerary yang valid.'
          );
        }
      }

      // 4. Normalisasi hasil.
      const normalized = normalizeItinerary(rawContent);
      const labels = normalized.labels;

      setItinerary(normalized);
      setMobilePanel('itinerary');

      setMessages((previous) => [
        ...previous,
        {
          sender: 'ai',
          text: say(
            labels,
            'msg_created',
            `Itinerary "${normalized.title}" berhasil dibuat untuk ${normalized.itinerary.length} hari.`,
            { title: normalized.title, days: normalized.itinerary.length }
          ),
        },
      ]);

      if (!token || !user) {
        const loginMsg = say(
          labels,
          'msg_login',
          'Itinerary berhasil dibuat. Login terlebih dahulu untuk menyimpannya ke riwayat.'
        );
        const quotaNote =
          typeof result.guest?.remaining === 'number'
            ? ` (Limit tanpa login: ${result.guest.remaining}/${result.guest.limit})`
            : '';

        setMessages((previous) => [
          ...previous,
          {
            sender: 'ai',
            text: `${loginMsg}${quotaNote}`,
          },
        ]);

        return;
      }

      setIsSaving(true);

      try {
        const savedResult =
          await saveItineraryToDatabase(
            normalized,
            token
          );

        if (savedResult.success) {
          setIsItinerarySaved(true);

          setMessages((previous) => [
            ...previous,
            {
              sender: 'ai',
              text: savedResult.alreadySaved
                ? say(labels, 'msg_saved_already', 'Itinerary ini sudah tersimpan di riwayat.')
                : say(labels, 'msg_saved', 'Itinerary berhasil disimpan ke riwayat.'),
            },
          ]);
        }
      } catch (saveError) {
        console.error(
          'Gagal menyimpan itinerary:',
          saveError
        );

        setMessages((previous) => [
          ...previous,
          {
            sender: 'ai',
            text:
              'Itinerary berhasil dibuat, tetapi gagal disimpan: ' +
              saveError.message,
          },
        ]);
      } finally {
        setIsSaving(false);
      }
    } catch (error) {
      console.error(
        'Generate itinerary error:',
        error
      );

      setMessages((previous) => [
        ...previous,
        {
          sender: 'ai',
          text:
            error.message ||
            'Gagal terhubung ke server backend.',
        },
      ]);

      if (error?.data?.login_required) {
        handleOpenAuthModal();
      }
    } finally {
      setIsGenerating(false);
    }
  };

  // ==========================================
  // SELECT HISTORY
  // ==========================================

  const isDayObject = (d) =>
    d && typeof d === 'object' && ('activities' in d || 'day' in d);

  const findDays = (value, depth = 0) => {
    if (value == null || depth > 6) return null;

    if (typeof value === 'string') {
      try {
        return findDays(JSON.parse(value), depth + 1);
      } catch {
        return null;
      }
    }

    if (Array.isArray(value)) {
      return value.length > 0 && value.every(isDayObject) ? value : null;
    }

    if (typeof value === 'object') {
      for (const child of Object.values(value)) {
        const found = findDays(child, depth + 1);
        if (found) return found;
      }
    }

    return null;
  };

  const handleSelectHistory = (item) => {
    console.log('item dari history:', item);

    try {
      const rawDays = findDays(item);

      if (!rawDays) {
        throw new Error('Daftar hari itinerary tidak ditemukan di data riwayat.');
      }

      // Pastikan activities selalu berupa array.
      const days = rawDays.map((d) => {
        let activities = d.activities;

        if (typeof activities === 'string') {
          try {
            activities = JSON.parse(activities);
          } catch {
            activities = [];
          }
        }

        return { ...d, activities: Array.isArray(activities) ? activities : [] };
      });

      // Baca kembali data tersimpan (peraturan, tips, sejarah, dan bahasa).
      let stored = item?.itinerary;

      for (let i = 0; i < 3 && typeof stored === 'string'; i++) {
        try {
          stored = JSON.parse(stored);
        } catch {
          stored = null;
        }
      }

      const normalized = normalizeItinerary({
        title: item?.title ?? 'Rencana Perjalanan',
        budgetCategory: item?.budget_category ?? undefined,
        totalCost: item?.total_cost ?? undefined,
        duration: item?.duration ?? undefined,
        lang: stored?.lang ?? undefined,
        labels: stored?.labels ?? undefined,
        budget_label: stored?.budget_label ?? undefined,
        rules: Array.isArray(stored?.rules) ? stored.rules : undefined,
        tips: Array.isArray(stored?.tips) ? stored.tips : undefined,
        history: Array.isArray(stored?.history) ? stored.history : undefined,
        itinerary: days,
      });

      setItinerary(normalized);
      setIsItinerarySaved(true);
      setMobilePanel('itinerary');

      setMessages((previous) => [
        ...previous,
        {
          sender: 'ai',
          text: say(
            normalized.labels,
            'msg_loaded',
            `Memuat riwayat: "${normalized.title}"`,
            { title: normalized.title }
          ),
        },
      ]);

      setIsHistoryOpen(false);
      setActiveTab('planner');
    } catch (error) {
      console.error('Gagal membuka itinerary dari history:', error, item);

      setMessages((previous) => [
        ...previous,
        {
          sender: 'ai',
          text: `Data riwayat tidak dapat dibaca: ${error.message}`,
        },
      ]);
    }
  };

  // ==========================================
  // SIDEBAR NAVIGATION
  // ==========================================

    const handleTabChange = (tab) => {
    // Riwayat dan Profil hanya untuk pengguna yang sudah login
    if (tab === 'history' || tab === 'profile') {
      if (!isLoggedIn) {
        pendingTab.current = { tab, at: Date.now() };
        handleOpenAuthModal();
        return;
      }

      if (tab === 'history') {
        setIsHistoryOpen(true);
        return;
      }
    }

    setActiveTab(tab);
  };

  // ==========================================
  // LOGOUT
  // ==========================================

  const handleLogout = () => {
    setItinerary(null);
    setIsItinerarySaved(false);
    setIsHistoryOpen(false);
    setActiveTab('planner');
    setMobilePanel('chat');

    savedItineraryKeys.current.clear();
    savingKeys.current.clear();

    // App.jsx yang menentukan akun berikutnya (atau kondisi belum login).
    if (propLogout) {
      propLogout();
      return;
    }

    setUser(null);
    setToken(null);

    localStorage.removeItem('user');
    localStorage.removeItem('token');
    localStorage.removeItem('access_token');
  };

  // ==========================================
  // LOGIN SUCCESS
  // ==========================================

  const handleAuthSuccess = (authData) => {
    const userData =
      authData?.user ?? null;

    const tokenData =
      authData?.access_token ??
      authData?.token ??
      null;

    if (!userData || !tokenData) {
      console.error(
        'Data login tidak lengkap. Pastikan respons berisi user dan token.',
        authData
      );

      return;
    }

    setUser(userData);
    setToken(tokenData);

    localStorage.setItem(
      'user',
      JSON.stringify(userData)
    );

    localStorage.setItem(
      'token',
      tokenData
    );

    localStorage.removeItem('access_token');

    setIsAuthOpen(false);
  };

  // ==========================================
  // MANUAL SAVE
  // ==========================================

  const handleSaveCurrentItinerary = async () => {
    if (!user || !token) {
      handleOpenAuthModal();
      return;
    }

    if (!itinerary) {
      alert('Belum ada itinerary yang bisa disimpan.');
      return;
    }

    if (isSaving) {
      return;
    }

    if (isItinerarySaved) {
      setIsHistoryOpen(true);
      return;
    }

    try {
      setIsSaving(true);

      const result = await saveItineraryToDatabase(
        itinerary,
        token
      );

      if (result.success) {
        setIsItinerarySaved(true);

        alert(
          result.alreadySaved
            ? say(itinerary.labels, 'msg_saved_already', 'Itinerary ini sudah tersimpan.')
            : say(itinerary.labels, 'msg_saved', 'Itinerary berhasil disimpan ke riwayat.')
        );

        setIsHistoryOpen(true);
      }
    } catch (error) {
      console.error(
        'Gagal menyimpan itinerary:',
        error
      );

      alert(
        error.message ||
        'Gagal menyimpan itinerary ke database.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-slate-900 font-sans md:flex-row">
      {/* Header Mobile dengan Tombol Burger */}
      <header className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-800/95 px-3 py-2.5 md:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(true)}
            aria-label="Buka menu"
            aria-expanded={isMobileSidebarOpen}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-900/80 text-slate-200 transition hover:bg-slate-700 hover:text-white active:scale-95"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white">
              BA
            </div>
            <span className="text-sm font-bold text-white">Bali Travel AI</span>
          </div>
        </div>

        {user ? (
          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(true)}
            aria-label="Menu akun"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-500/40 bg-indigo-500/20 text-xs font-bold uppercase text-indigo-300"
          >
            {(user.username || user.name || 'U').charAt(0)}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleOpenAuthModal}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500"
          >
            Masuk
          </button>
        )}
      </header>

      <Sidebar
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        user={user}
        accounts={accounts}
        onSwitchAccount={onSwitchAccount}
        onOpenAuth={handleOpenAuthModal}
        onLogout={handleLogout}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      <main className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {activeTab === 'profile' && isLoggedIn ? (
          <div className="flex-1 overflow-y-auto">
            <UserProfile
              user={user}
              onBack={() => setActiveTab('planner')}
              onLogout={handleLogout}
              onSave={async (updatedProfile) => {
                const updatedUser = {
                  ...user,
                  ...updatedProfile,
                };

                setUser(updatedUser);
                localStorage.setItem(
                  'user',
                  JSON.stringify(updatedUser)
                );
              }}
            />
          </div>
        ) : (
          <>
            {/* Mobile/Tablet Panel Switcher (Chat <-> Itinerary) */}
            <div className="grid shrink-0 grid-cols-2 gap-2 border-b border-slate-800 bg-slate-900/95 px-3 py-2 lg:hidden">
              <button
                type="button"
                onClick={() => setMobilePanel('chat')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                  mobilePanel === 'chat'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>💬</span>
                <span>Chat AI</span>
              </button>

              <button
                type="button"
                onClick={() => setMobilePanel('itinerary')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                  mobilePanel === 'itinerary'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>🗺️</span>
                <span>Itinerary</span>
                {itinerary && (
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                )}
              </button>
            </div>

            {/* LEFT: CHAT AND FILTERS */}
            <div
              className={`${
                mobilePanel === 'chat' ? 'flex' : 'hidden'
              } min-h-0 flex-1 w-full flex-col border-slate-800 lg:flex lg:h-full lg:w-1/2 lg:flex-none lg:border-r`}
            >
              <FilterBar
                filters={filters}
                setFilters={setFilters}
              />

              <ChatPanel
                messages={messages}
                onSendMessage={handleSendMessage}
                isGenerating={isGenerating || isSaving}
              />
            </div>

            {/* RIGHT: ITINERARY (mobile tab + desktop split) */}
            <div
              className={`relative ${
                mobilePanel === 'itinerary' ? 'flex' : 'hidden'
              } min-h-0 flex-1 w-full flex-col bg-slate-950 lg:flex lg:h-full lg:w-1/2 lg:flex-none`}
            >
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                <ItineraryCard itinerary={itinerary} />
              </div>

              {itinerary && (
                <div className="sticky bottom-0 z-10 border-t border-slate-800 bg-slate-900/90 p-3 sm:p-4 backdrop-blur">
                  <ExportActions
                    itinerary={itinerary}
                    onSave={handleSaveCurrentItinerary}
                    isSaving={isSaving}
                    isSaved={isItinerarySaved}
                  />
                </div>
              )}
            </div>
          </>
        )}
      </main>

      {/* HISTORY MODAL */}
      <HistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        onSelectHistory={handleSelectHistory}
      />

      {/* AUTH MODAL */}
      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onAuthSuccess={handleAuthSuccess}
        onSuccess={handleAuthSuccess}
      />

      {/* CHAT ADMIN WIDGET */}
      <ChatAdminWidget
        token={token}
        onOpenLogin={handleOpenAuthModal}
        raised={Boolean(itinerary) && activeTab !== 'profile'}
        raisedMobile={Boolean(itinerary) && activeTab !== 'profile' && mobilePanel === 'itinerary'}
      />
    </div>
  );
}