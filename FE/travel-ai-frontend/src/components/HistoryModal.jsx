
import React, { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '../services/api';

export default function HistoryModal({
  isOpen,
  onClose,
  onSelectHistory,
}) {
  const [historyList, setHistoryList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [deletingId, setDeletingId] = useState(null);

  const fetchHistory = useCallback(async (signal) => {
    setLoading(true);
    setError('');

    try {
      // Sesuaikan dengan nama key yang digunakan saat login.
      const token =
        localStorage.getItem('token') ||
        localStorage.getItem('access_token');

      const response = await fetch(
        `${API_BASE_URL}/itinerary-history`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            ...(token
              ? { Authorization: `Bearer ${token}` }
              : {}),
          },
          signal,
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error(
            'Sesi login tidak valid atau token tidak ditemukan. Silakan login kembali.'
          );
        }

        throw new Error(
          result.message ||
            `Gagal mengambil riwayat (${response.status}).`
        );
      }

      const items = Array.isArray(result)
        ? result
        : Array.isArray(result.data)
          ? result.data
          : Array.isArray(result.history)
            ? result.history
            : [];

      setHistoryList(items);
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.error('Gagal mengambil riwayat itinerary:', err);
        setError(
          err.message || 'Terjadi kesalahan saat mengambil riwayat.'
        );
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const controller = new AbortController();

    fetchHistory(controller.signal);

    return () => controller.abort();
  }, [isOpen, reloadKey, fetchHistory]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const formatDate = (value) => {
    if (!value) return 'Tanggal tidak tersedia';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return String(value);

    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(date);
  };

  const formatCost = (value) => {
    if (value === null || value === undefined || value === '') {
      return 'Belum tersedia';
    }

    if (typeof value === 'string' && /[^\d.,\s]/.test(value)) {
      return value;
    }

    const normalized = String(value).replace(/[^\d,-]/g, '');
    const amount = Number(normalized.replace(',', '.'));

    if (!Number.isFinite(amount)) return String(value);

    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const getTitle = (item) =>
    item.title ??
    item.name ??
    item.itinerary_name ??
    item.destination ??
    item.itinerary?.title ??
    'Perjalanan tanpa judul';

  const getDate = (item) =>
    item.created_at ??
    item.updated_at ??
    item.date ??
    item.createdAt ??
    null;

  const getCost = (item) =>
    item.total_cost ??
    item.totalCost ??
    item.estimated_cost ??
    item.cost ??
    item.budget ??
    null;

  const getDuration = (item) => {
    const value =
      item.duration_days ??
      item.duration ??
      item.total_days ??
      item.itinerary?.duration;

    if (value === null || value === undefined || value === '') {
      return null;
    }

    return typeof value === 'number' || /^\d+$/.test(String(value))
      ? `${value} Hari`
      : String(value);
  };

  const getSubtitle = (item) =>
    item.subtitle ??
    item.description ??
    item.summary ??
    item.itinerary?.destination ??
    item.budget_category ??
    item.budgetCategory ??
    'Itinerary perjalanan';

  const handleSelect = (item) => {
    // Backend menyimpan detail itinerary di properti "itinerary".
    // Kirim objek itinerary yang sesungguhnya ke ItineraryCard.
    onSelectHistory?.(item);
    onClose?.();
  };

    const handleDelete = async (item) => {
    if (!window.confirm(`Hapus itinerary "${getTitle(item)}"?`)) return;

    setDeletingId(item.id);

    try {
      const token =
        localStorage.getItem('token') ||
        localStorage.getItem('access_token');

      const response = await fetch(
        `${API_BASE_URL}/itinerary-history/${item.id}`,
        {
          method: 'DELETE',
          headers: {
            Accept: 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message || `Gagal menghapus (${response.status}).`
        );
      }

      setHistoryList((list) => list.filter((h) => h.id !== item.id));
    } catch (err) {
      console.error('Gagal menghapus itinerary:', err);
      alert(err.message || 'Gagal menghapus itinerary.');
    } finally {
      setDeletingId(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md" />

      <div className="relative flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-white/[0.09] bg-slate-900 shadow-2xl shadow-black/50">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-indigo-500/[0.12] to-transparent" />

        {/* Header */}
        <header className="relative flex items-center justify-between border-b border-white/[0.07] px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-indigo-500/20 to-violet-500/20 text-xl">
              🧭
            </div>

            <div>
              <h2
                id="history-modal-title"
                className="text-lg font-bold text-white"
              >
                Riwayat Itinerary
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Semua perjalanan yang tersimpan
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
          >
            ✕
          </button>
        </header>

        {/* Summary */}
        <div className="relative px-6 pt-5">
          <div className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3">
            <div>
              <p className="text-xs text-slate-400">
                Itinerary tersimpan
              </p>
              <p className="mt-1 text-xl font-bold text-white">
                {loading ? '...' : historyList.length}
                <span className="ml-2 text-sm font-medium text-slate-400">
                  perjalanan
                </span>
              </p>
            </div>

            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-300">
              ✨
            </span>
          </div>
        </div>

        {/* History list */}
        <div className="relative min-h-0 flex-1 space-y-3 overflow-y-auto px-6 py-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Daftar perjalanan
            </p>

            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              disabled={loading}
              className="text-xs font-medium text-indigo-300 transition hover:text-indigo-200 disabled:opacity-50"
            >
              {loading ? 'Memuat...' : '↻ Segarkan'}
            </button>
          </div>

          {loading && (
            <div className="space-y-3">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4"
                >
                  <div className="flex gap-4">
                    <div className="h-14 w-14 rounded-2xl bg-slate-700/60" />
                    <div className="flex-1 space-y-3 py-1">
                      <div className="h-3 w-3/4 rounded bg-slate-700/60" />
                      <div className="h-3 w-1/2 rounded bg-slate-700/40" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loading && error && (
            <div className="rounded-2xl border border-rose-400/20 bg-rose-400/[0.05] p-4">
              <p className="font-semibold text-rose-300">
                Riwayat gagal dimuat
              </p>

              <p className="mt-2 break-words text-sm leading-6 text-slate-400">
                {error}
              </p>

              <button
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
                className="mt-3 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/5"
              >
                Coba Lagi
              </button>
            </div>
          )}

          {!loading && !error && historyList.length === 0 && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 px-5 py-10 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-500/10 text-3xl">
                🗺️
              </div>

              <h3 className="font-semibold text-white">
                Belum ada riwayat perjalanan
              </h3>

              <p className="mt-2 max-w-xs text-sm leading-6 text-slate-400">
                Itinerary yang sudah disimpan akan muncul di sini.
              </p>
            </div>
          )}

            {!loading &&
            !error &&
            historyList.map((item, index) => (
              <div
                key={item.id ?? item.uuid ?? index}
                className="relative"
              >
                <button
                  type="button"
                  onClick={() => handleSelect(item)}
                  className="group w-full rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 text-left transition duration-200 hover:-translate-y-0.5 hover:border-indigo-400/30 hover:bg-white/[0.045] focus:outline-none focus:ring-2 focus:ring-indigo-500/60"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-indigo-400/10 bg-gradient-to-br from-indigo-500/20 to-violet-500/10 text-2xl">
                      🧭
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-semibold text-slate-100 group-hover:text-indigo-200">
                        {getTitle(item)}
                      </h3>

                      <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                        {getSubtitle(item)}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span className="text-xs text-slate-500">
                          📅 {formatDate(getDate(item))}
                        </span>

                        {getDuration(item) && (
                          <span className="rounded-md border border-white/[0.07] bg-white/[0.035] px-2 py-1 text-[10px] text-slate-400">
                            {getDuration(item)}
                          </span>
                        )}
                      </div>

                      <p className="mt-2 text-xs font-semibold text-emerald-300">
                        {formatCost(getCost(item))}
                      </p>
                    </div>

                    <span className="shrink-0 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-indigo-300">
                      →
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleDelete(item)}
                  disabled={deletingId === item.id}
                  aria-label="Hapus itinerary"
                  className="absolute bottom-3 right-3 rounded-lg border border-rose-400/20 bg-rose-400/[0.06] px-2.5 py-1.5 text-[11px] font-medium text-rose-300 transition hover:bg-rose-400/15 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {deletingId === item.id ? 'Menghapus...' : '🗑 Hapus'}
                </button>
              </div>
            ))}
        </div>

        {/* Footer */}
        <footer className="relative border-t border-white/[0.07] bg-slate-950/40 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl border border-white/[0.09] bg-white/[0.025] px-4 py-3 text-sm font-semibold text-slate-300 transition hover:bg-white/[0.06] hover:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/60"
          >
            Tutup
          </button>

          <p className="mt-3 text-center text-[10px] text-slate-600">
            Travel AI · Perjalananmu, tersimpan rapi
          </p>
        </footer>
      </div>
    </div>
  );
}