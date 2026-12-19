import React, { useState, useEffect } from 'react';
import DestinationFormModal from './DestinationFormModal';
import { API_BASE_URL, getAuthHeaders } from './adminApi';
import {
  getRegencyValue,
  getCategoryValue,
  getTicketPriceValue,
} from './destinationUtils';

const getPageNumbers = (current, last) => {
  const start = Math.max(1, Math.min(current - 2, last - 4));
  const end = Math.min(last, start + 4);

  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
};

const formatLongDate = (value) => {
  if (!value) return '-';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '-';

  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
};

export default function DestinationManagement({ token }) {
  const [destinations, setDestinations] = useState([]);
  const [categories, setCategories] = useState([]);
  const [meta, setMeta] = useState({
    current_page: 1,
    last_page: 1,
    total: 0,
    from: 0,
    to: 0,
  });
  const [stats, setStats] = useState({
    total: 0,
    budaya_alam: 0,
    last_updated: null,
  });

  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDestination, setEditingDestination] = useState(null);

  // Pencarian, filter, dan halaman
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const reload = () => setReloadKey((key) => key + 1);

  // Muat daftar kategori untuk filter dan form
  useEffect(() => {
    const loadCategories = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/admin/destination-categories`, {
          headers: getAuthHeaders(token),
        });

        if (!res.ok) {
          console.error('Gagal memuat kategori. Status:', res.status);
          return;
        }

        const data = await res.json();
        const list = Array.isArray(data) ? data : data.data ?? [];

        setCategories(
          list.map((c) => ({
            id: c.id,
            name: c.name ?? c.category_name ?? c.title ?? `Kategori #${c.id}`,
          }))
        );
      } catch (err) {
        console.error('Error fetching categories:', err);
      }
    };

    loadCategories();
  }, [token]);

  // Muat statistik data (dimuat ulang setelah tambah, edit, atau hapus)
  useEffect(() => {
    const loadStats = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/admin/destination-stats`, {
          headers: getAuthHeaders(token),
        });

        if (!res.ok) {
          console.error('Gagal memuat statistik. Status:', res.status);
          return;
        }

        const data = await res.json();
        setStats(data.data ?? data);
      } catch (err) {
        console.error('Error fetching stats:', err);
      }
    };

    loadStats();
  }, [token, reloadKey]);

  // Tunda pencarian 400ms setelah berhenti mengetik, lalu kembali ke halaman 1
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 400);

    return () => clearTimeout(timer);
  }, [searchInput]);

  // Muat data destinasi
  useEffect(() => {
    const controller = new AbortController();

    const fetchDestinations = async () => {
      setLoading(true);

      const params = new URLSearchParams({ page: String(page) });
      if (search) params.set('search', search);
      if (categoryId) params.set('category_id', categoryId);

      try {
        const res = await fetch(
          `${API_BASE_URL}/admin/destinations?${params.toString()}`,
          {
            headers: getAuthHeaders(token),
            signal: controller.signal,
          }
        );

        if (res.ok) {
          const data = await res.json();
          setDestinations(data.data || []);
          setMeta(
            data.meta || {
              current_page: 1,
              last_page: 1,
              total: (data.data || []).length,
              from: 1,
              to: (data.data || []).length,
            }
          );
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('Error fetching destinations:', err);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    fetchDestinations();

    return () => controller.abort();
  }, [token, page, search, categoryId, reloadKey]);

  const openModal = (item = null) => {
    setEditingDestination(item);
    setModalOpen(true);
  };

  const handleCategoryChange = (value) => {
    setCategoryId(value);
    setPage(1);
  };

  const handleResetFilter = () => {
    setSearchInput('');
    setSearch('');
    setCategoryId('');
    setPage(1);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Apakah Anda yakin ingin menghapus data ini?')) return;

    try {
      const res = await fetch(`${API_BASE_URL}/admin/destinations/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(token),
      });

      if (res.ok) {
        // Jika item terakhir di halaman ini dihapus, mundur satu halaman
        if (destinations.length === 1 && page > 1) {
          setPage((p) => p - 1);
        } else {
          reload();
        }
      }
    } catch (err) {
      console.error('Delete destination error:', err);
    }
  };

  const isFiltering = Boolean(search || categoryId);

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Manajemen Data Destinasi</h1>
          <p className="text-sm text-slate-400">
            Kelola master data destinasi dan kriteria Travel AI.
          </p>
        </div>
        <button
          onClick={() => openModal()}
          className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold px-4 py-2 rounded-xl text-xs transition"
        >
          + Tambah Destinasi
        </button>
      </div>

      {/* Kartu statistik */}
      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-xl">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4" />
            </svg>
            Total Data
          </div>
          <p className="mt-2 text-3xl font-bold text-white">{stats.total}</p>
          <p className="mt-1 text-xs text-slate-500">destinasi wisata</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-xl">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 17l6-6 4 4 8-8M14 7h7v7" />
            </svg>
            Budaya &amp; Alam
          </div>
          <p className="mt-2 text-3xl font-bold text-white">{stats.budaya_alam}</p>
          <p className="mt-1 text-xs text-slate-500">entri kategori alam/budaya</p>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 p-5 shadow-xl">
          <p className="text-xs text-blue-100">Terakhir Diperbarui</p>
          <p className="mt-2 text-xl font-bold text-white">
            {formatLongDate(stats.last_updated)}
          </p>
          <p className="mt-1 text-xs text-blue-100">Data corpus RAG</p>
        </div>
      </div>

      {/* Pencarian dan filter */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <input
          type="text"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Cari nama destinasi atau kabupaten..."
          className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
        />

        <select
          value={categoryId}
          onChange={(e) => handleCategoryChange(e.target.value)}
          style={{ colorScheme: 'dark' }}
          className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500 sm:w-56"
        >
          <option value="" className="bg-slate-900 text-slate-200">
            Semua kategori
          </option>
          {categories.map((c) => (
            <option key={c.id} value={c.id} className="bg-slate-900 text-slate-200">
              {c.name}
            </option>
          ))}
        </select>

        {isFiltering && (
          <button
            type="button"
            onClick={handleResetFilter}
            className="rounded-xl border border-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-800"
          >
            Reset
          </button>
        )}
      </div>

      {loading ? (
        <p className="text-slate-400 text-sm">Memuat data destinasi...</p>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-800/80 text-slate-400 uppercase font-semibold">
              <tr>
                <th className="p-4">No</th>
                <th className="p-4">Nama Destinasi</th>
                <th className="p-4">Kabupaten</th>
                <th className="p-4">Kategori</th>
                <th className="p-4">Harga Tiket</th>
                <th className="p-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {destinations.length === 0 ? (
                <tr>
                  <td colSpan="6" className="p-4 text-center text-slate-500">
                    {isFiltering
                      ? 'Tidak ada destinasi yang cocok dengan pencarian atau filter.'
                      : 'Belum ada data destinasi.'}
                  </td>
                </tr>
              ) : (
                destinations.map((d, index) => (
                  <tr key={d.id} className="hover:bg-slate-800/40">
                    <td className="p-4 font-mono text-slate-400">
                      {(meta.from ?? (meta.current_page - 1) * 25 + 1) + index}
                    </td>
                    <td className="p-4 font-medium text-white">{d.name || '-'}</td>
                    <td className="p-4 text-slate-400">{getRegencyValue(d)}</td>
                    <td className="p-4 text-slate-400">{getCategoryValue(d)}</td>
                    <td className="p-4 font-semibold text-emerald-400">
                      {getTicketPriceValue(d)}
                    </td>
                    <td className="p-4 text-center space-x-2">
                      <button
                        onClick={() => openModal(d)}
                        className="text-amber-400 hover:text-amber-300 font-semibold px-2 py-1 rounded bg-amber-400/10"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(d.id)}
                        className="text-rose-400 hover:text-rose-300 font-semibold px-2 py-1 rounded bg-rose-400/10"
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {/* Pagination */}
          {meta.total > 0 && (
            <div className="flex flex-col gap-3 border-t border-slate-800 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-400">
                Menampilkan {meta.from}–{meta.to} dari {meta.total} destinasi
              </p>

              {meta.last_page > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={meta.current_page <= 1}
                    className="rounded-lg px-3 py-1.5 text-xs text-slate-300 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    ← Sebelumnya
                  </button>

                  {getPageNumbers(meta.current_page, meta.last_page).map((n) => (
                    <button
                      key={n}
                      onClick={() => setPage(n)}
                      className={`h-8 min-w-8 rounded-lg px-2 text-xs font-semibold transition ${
                        n === meta.current_page
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {n}
                    </button>
                  ))}

                  <button
                    onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
                    disabled={meta.current_page >= meta.last_page}
                    className="rounded-lg px-3 py-1.5 text-xs text-slate-300 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Berikutnya →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {modalOpen && (
        <DestinationFormModal
          token={token}
          destination={editingDestination}
          categories={categories}
          onClose={() => setModalOpen(false)}
          onSaved={() => {
            setModalOpen(false);
            reload();
          }}
        />
      )}
    </div>
  );
}