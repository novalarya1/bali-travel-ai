import React, { useState, useEffect, useRef } from 'react';
import Dashboard from './components/Dashboard';
import AdminDashboard from './components/AdminDashboard';
import AuthModal from './components/AuthModal';

// Batas sesi login: 3 jam
const SESSION_MS = 3 * 60 * 60 * 1000;
const EXPIRED_MESSAGE = 'Sesi login berakhir. Silakan login kembali.';

const accountKey = (u) => String(u?.id ?? u?.email ?? '');

const isAdminUser = (u) =>
  Boolean(u) && (u.role === 'admin' || u.email === 'admin@travel.ai');

const isExpired = (loginAt) => !loginAt || Date.now() - Number(loginAt) >= SESSION_MS;

const loadAccounts = () => {
  try {
    const raw = JSON.parse(localStorage.getItem('saved_accounts') || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
};

// Baca sesi tersimpan dan buang yang sudah lewat 3 jam
const readSession = () => {
  let user = null;

  try {
    const raw = localStorage.getItem('user');
    if (raw && raw !== 'undefined') user = JSON.parse(raw);
  } catch (error) {
    console.error('Failed to parse user from localStorage:', error);
    localStorage.removeItem('user');
  }

  let token = localStorage.getItem('token') || null;
  let loginAt = Number(localStorage.getItem('login_at')) || 0;

  // Sesi lama tanpa waktu login: hitungan 3 jam dimulai dari sekarang
  if (token && user && !loginAt) loginAt = Date.now();

  const accounts = loadAccounts()
    .map((a) => ({ ...a, loginAt: a.loginAt || Date.now() }))
    .filter((a) => !isExpired(a.loginAt));

  let expired = false;

  if (token && isExpired(loginAt)) {
    expired = true;
    token = null;
    user = null;
    loginAt = 0;
  }

  if (token && user) {
    if (!accounts.some((a) => accountKey(a.user) === accountKey(user))) {
      accounts.push({ user, token, loginAt });
    }
    localStorage.setItem('login_at', String(loginAt));
  } else {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('login_at');
  }

  return { user, token, loginAt, accounts, expired };
};

function App() {
  const [initial] = useState(readSession);

  const [token, setToken] = useState(initial.token);
  const [user, setUser] = useState(initial.user);
  const [loginAt, setLoginAt] = useState(initial.loginAt);
  const [savedAccounts, setSavedAccounts] = useState(initial.accounts);
  const [notice, setNotice] = useState(initial.expired ? EXPIRED_MESSAGE : '');

  const [showAuthModal, setShowAuthModal] = useState(false);

  // true jika modal login dibuka dari panel admin (hanya menerima akun admin)
  const [authFromAdmin, setAuthFromAdmin] = useState(false);

  useEffect(() => {
    localStorage.setItem('saved_accounts', JSON.stringify(savedAccounts));
  }, [savedAccounts]);

  // Cek apakah akun yang terautentikasi adalah Admin
  const isAdmin = isAdminUser(user);

  // Akun yang boleh dialihkan dari panel admin: hanya yang ber-role admin
  const adminAccounts = savedAccounts.filter((a) => isAdminUser(a.user));

  const closeAuthModal = () => {
    setShowAuthModal(false);
    setAuthFromAdmin(false);
  };

  // Jadikan akun ini sebagai akun aktif
  const activate = (account) => {
    setToken(account.token);
    setUser(account.user);
    setLoginAt(account.loginAt);

    localStorage.setItem('token', account.token);
    localStorage.setItem('user', JSON.stringify(account.user));
    localStorage.setItem('login_at', String(account.loginAt));
  };

  const clearActive = () => {
    setToken(null);
    setUser(null);
    setLoginAt(0);

    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('login_at');
  };

  // Login / tambah akun berhasil: akun baru langsung menjadi akun aktif
  const handleLoginSuccess = (data) => {
    const extractedToken = data?.token || data?.access_token || data?.data?.token;
    const extractedUser = data?.user || data?.data?.user;

    if (extractedToken && extractedUser) {
      // Dari panel admin, akun non-admin ditolak dan akun aktif tidak berubah
      if (authFromAdmin && !isAdminUser(extractedUser)) {
        alert('Hanya akun admin yang dapat ditambahkan dari panel admin.');
        closeAuthModal();
        return;
      }

      const account = { user: extractedUser, token: extractedToken, loginAt: Date.now() };

      activate(account);
      setNotice('');

      setSavedAccounts((prev) => [
        ...prev.filter((a) => accountKey(a.user) !== accountKey(extractedUser)),
        account,
      ]);
    }

    closeAuthModal();
  };

  // Alih ke akun yang sudah tersimpan
  const handleSwitchAccount = (account) => {
    if (!account?.token || !account?.user) return;

    // Admin tidak boleh beralih ke akun user biasa
    if (isAdmin && !isAdminUser(account.user)) return;

    if (isExpired(account.loginAt)) {
      setSavedAccounts((prev) =>
        prev.filter((a) => accountKey(a.user) !== accountKey(account.user))
      );
      setNotice(EXPIRED_MESSAGE);
      return;
    }

    activate(account);
  };

  // Keluar dari akun aktif saja. expired === true berarti logout otomatis.
  // (Parameter dicek dengan === true karena tombol Keluar bisa mengirim event klik.)
  const handleLogout = (expired = false) => {
    const remaining = savedAccounts.filter(
      (a) => accountKey(a.user) !== accountKey(user) && !isExpired(a.loginAt)
    );

    setSavedAccounts(remaining);

    const candidates = isAdmin
      ? remaining.filter((a) => isAdminUser(a.user))
      : remaining;

    const next = candidates[candidates.length - 1];

    if (next) {
      activate(next);
    } else {
      clearActive();
    }

    if (expired === true) setNotice(EXPIRED_MESSAGE);
  };

  // Selalu pakai versi terbaru handleLogout di timer
  const logoutRef = useRef(handleLogout);
  logoutRef.current = handleLogout;

  // Cek kedaluwarsa tiap 15 detik dan saat tab kembali aktif
  useEffect(() => {
    const check = () => {
      setSavedAccounts((prev) => {
        const next = prev.filter((a) => !isExpired(a.loginAt));
        return next.length === prev.length ? prev : next;
      });

      if (token && isExpired(loginAt)) {
        logoutRef.current(true);
      }
    };

    check();

    const timer = setInterval(check, 15000);
    window.addEventListener('focus', check);

    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', check);
    };
  }, [token, loginAt]);

  // Logout juga saat server menjawab 401 (token kedaluwarsa)
  useEffect(() => {
    const onExpired = () => {
      if (token) logoutRef.current(true);
    };

    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, [token]);

  return (
    <div>
      {/* 1. Jika terautentikasi dan bertindak sebagai Admin */}
      {token && isAdmin ? (
        <AdminDashboard
          token={token}
          user={user}
          accounts={adminAccounts}
          onSwitchAccount={handleSwitchAccount}
          onOpenLogin={() => {
            setAuthFromAdmin(true);
            setShowAuthModal(true);
          }}
          onLogout={handleLogout}
        />
      ) : (
        /* 2. Tampilan Pengguna Utama (User/Guest) */
        <Dashboard
          user={user}
          token={token}
          accounts={savedAccounts}
          onSwitchAccount={handleSwitchAccount}
          onLogout={handleLogout}
          onOpenLogin={() => {
            setAuthFromAdmin(false);
            setShowAuthModal(true);
          }}
        />
      )}

      {/* Pemberitahuan sesi berakhir */}
      {notice && (
        <div className="fixed left-1/2 top-4 z-[60] flex w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 items-start gap-3 rounded-xl border border-amber-500/30 bg-slate-900 px-4 py-3 shadow-2xl shadow-black/40">
          <span className="text-lg">⏰</span>
          <p className="flex-1 text-xs leading-relaxed text-amber-100">{notice}</p>
          <button
            type="button"
            onClick={() => setNotice('')}
            aria-label="Tutup"
            className="text-slate-400 transition hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      {/* Modal Login & Register */}
      {showAuthModal && (
        <AuthModal
          isOpen={showAuthModal}
          onClose={closeAuthModal}
          onSuccess={handleLoginSuccess}
          onAuthSuccess={handleLoginSuccess}
        />
      )}
    </div>
  );
}

export default App;