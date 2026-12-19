import React, { useState } from 'react';
import AdminModal from './AdminModal';
import FormField from './FormField';
import { API_BASE_URL, getAuthHeaders } from './adminApi';

export default function UserFormModal({ token, user, onClose, onSaved }) {
  const isEditing = Boolean(user);

  const [form, setForm] = useState({
    name: user?.name ?? '',
    email: user?.email ?? '',
    role: user?.role || 'user',
    password: '',
  });
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    const url = isEditing
      ? `${API_BASE_URL}/admin/users/${user.id}`
      : `${API_BASE_URL}/admin/users`;

    try {
      const res = await fetch(url, {
        method: isEditing ? 'PUT' : 'POST',
        headers: getAuthHeaders(token),
        body: JSON.stringify(form),
      });

      if (res.ok) {
        onSaved();
      } else {
        const errData = await res.json().catch(() => ({}));
        setErrorMessage(errData.message || 'Gagal menyimpan data user.');
      }
    } catch {
      setErrorMessage('Terjadi kesalahan koneksi ke server.');
    }
  };

  return (
    <AdminModal
      title={isEditing ? 'Edit User Pengguna' : 'Tambah User Pengguna'}
      errorMessage={errorMessage}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <FormField
          label="Nama"
          type="text"
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />

        <FormField
          label="Email"
          type="email"
          required
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />

        <FormField
          label="Role"
          as="select"
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value })}
        >
          <option value="user">User</option>
          <option value="admin">Admin</option>
        </FormField>

        <FormField
          label={`Password${isEditing ? ' (Kosongkan jika tidak diubah)' : ''}`}
          type="password"
          required={!isEditing}
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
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