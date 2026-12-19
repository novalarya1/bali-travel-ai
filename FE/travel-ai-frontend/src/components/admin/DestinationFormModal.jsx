import React, { useState } from 'react';
import AdminModal from './AdminModal';
import FormField from './FormField';
import { API_BASE_URL, getAuthHeaders } from './adminApi';

export default function DestinationFormModal({
  token,
  destination,
  categories = [],
  onClose,
  onSaved,
}) {
  const isEditing = Boolean(destination);

  const [form, setForm] = useState({
    name: destination?.name ?? '',
    regency: destination?.regency ?? '',
    category_id: destination?.category_id ?? '',
    ticket_price: destination?.ticket_price ?? '',
  });
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    const url = isEditing
      ? `${API_BASE_URL}/admin/destinations/${destination.id}`
      : `${API_BASE_URL}/admin/destinations`;

    const payload = {
      name: form.name,
      regency: form.regency,
      category_id: form.category_id === '' ? null : Number(form.category_id),
      ticket_price: form.ticket_price === '' ? null : Number(form.ticket_price),
    };

    try {
      const res = await fetch(url, {
        method: isEditing ? 'PUT' : 'POST',
        headers: getAuthHeaders(token),
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        onSaved();
      } else {
        const errData = await res.json().catch(() => ({}));
        setErrorMessage(errData.message || 'Gagal menyimpan data destinasi.');
      }
    } catch {
      setErrorMessage('Terjadi kesalahan koneksi ke server.');
    }
  };

  return (
    <AdminModal
      title={isEditing ? 'Edit Destinasi' : 'Tambah Destinasi Baru'}
      errorMessage={errorMessage}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <FormField
          label="Nama Destinasi"
          type="text"
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />

        <FormField
          label="Kabupaten"
          type="text"
          placeholder="Gianyar / Badung / Tabanan"
          value={form.regency}
          onChange={(e) => setForm({ ...form, regency: e.target.value })}
        />

        {categories.length > 0 ? (
          <FormField
            label="Kategori"
            as="select"
            value={form.category_id}
            onChange={(e) => setForm({ ...form, category_id: e.target.value })}
          >
            <option value="">Pilih kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </FormField>
        ) : (
          <FormField
            label="ID Kategori"
            type="number"
            min="1"
            value={form.category_id}
            onChange={(e) => setForm({ ...form, category_id: e.target.value })}
          />
        )}

        <FormField
          label="Harga Tiket (Rp)"
          type="number"
          min="0"
          value={form.ticket_price}
          onChange={(e) => setForm({ ...form, ticket_price: e.target.value })}
        />

        <div className="flex justify-end gap-2 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:bg-slate-800"
          >
            Batal
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-xs bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold"
          >
            Simpan
          </button>
        </div>
      </form>
    </AdminModal>
  );
}