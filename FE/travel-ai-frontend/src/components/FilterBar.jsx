import React, { useState, useEffect } from 'react';
import { API_BASE_URL } from '../services/api';

const selectClass =
  'w-full min-w-0 bg-slate-700 border border-slate-600 rounded-lg p-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500';

export default function FilterBar({ filters, setFilters }) {
  const [categories, setCategories] = useState([]);

  // Kategori diambil dari endpoint publik
  useEffect(() => {
    const controller = new AbortController();

    const loadCategories = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/destinations/categories`, {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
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
        if (err.name !== 'AbortError') {
          console.error('Error fetching categories:', err);
        }
      }
    };

    loadCategories();

    return () => controller.abort();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  };

  return (
    <div className="grid grid-cols-2 gap-2 border-b border-slate-800 bg-slate-800/50 p-3 sm:grid-cols-3 sm:gap-3 sm:p-4">
      <div>
        <label className="text-xs text-slate-400 block mb-1">Anggaran</label>
        <select
          name="budget"
          value={filters.budget}
          onChange={handleChange}
          style={{ colorScheme: 'dark' }}
          className={selectClass}
        >
          <option value="Hemat">Hemat</option>
          <option value="Menengah">Menengah</option>
          <option value="Mewah">Mewah</option>
        </select>
      </div>

      <div>
        <label className="text-xs text-slate-400 block mb-1">Durasi</label>
        <select
          name="duration"
          value={filters.duration}
          onChange={handleChange}
          style={{ colorScheme: 'dark' }}
          className={selectClass}
        >
          {Array.from({ length: 5 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={`${n} Hari`}>
              {n} Hari
            </option>
          ))}
        </select>
      </div>

      <div className="col-span-2 sm:col-span-1">
        <label className="text-xs text-slate-400 block mb-1">Kategori</label>
        <select
          name="category"
          value={filters.category}
          onChange={handleChange}
          style={{ colorScheme: 'dark' }}
          className={selectClass}
        >
          <option value="">Semua kategori</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}