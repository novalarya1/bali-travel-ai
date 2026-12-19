
import React, { useEffect, useState } from 'react';

export default function UserProfile({
  user,
  onBack,
  onLogout,
  onSave,
}) {
  const [form, setForm] = useState({
    name: user?.name ?? '',
    email: user?.email ?? '',
    phone: user?.phone ?? '',
    location: user?.location ?? '',
  });

  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    setForm({
      name: user?.name ?? '',
      email: user?.email ?? '',
      phone: user?.phone ?? '',
      location: user?.location ?? '',
    });
  }, [user]);

  const initials =
    form.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0])
      .join('')
      .toUpperCase() || 'U';

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage('');

    if (!form.name.trim()) {
      setMessage('Nama tidak boleh kosong.');
      return;
    }

    try {
      setIsSaving(true);

      if (onSave) {
        await onSave({
          ...form,
          name: form.name.trim(),
        });
      }

      setIsEditing(false);
      setMessage(
        onSave
          ? 'Profil berhasil diperbarui.'
          : 'Perubahan hanya tersimpan di tampilan ini. Hubungkan onSave untuk menyimpannya ke akun.'
      );
    } catch (error) {
      setMessage(
        error?.message || 'Gagal memperbarui profil.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const inputClass =
    'mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-cyan-400';

  return (
    <div className="h-full overflow-y-auto bg-slate-950 p-5 text-white sm:p-8">
      <div className="mx-auto max-w-4xl">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm text-cyan-400">
              ACCOUNT SETTINGS
            </p>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
              Profil Saya
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              Kelola informasi akun Travel AI kamu.
            </p>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm transition hover:bg-slate-800"
          >
            ← Dashboard
          </button>
        </div>

        {/* Profile Card */}
        <section className="mb-6 rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border border-cyan-400/30 bg-cyan-400/10 text-2xl font-bold text-cyan-300">
              {initials}
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="break-words text-xl font-semibold">
                {form.name || 'Pengguna Travel AI'}
              </h2>
              <p className="mt-1 break-all text-sm text-slate-400">
                {form.email || 'Email belum tersedia'}
              </p>
              <span className="mt-3 inline-flex rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-300">
                Akun terdaftar
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setMessage('');
                setIsEditing((previous) => !previous);
              }}
              className="rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300"
            >
              {isEditing ? 'Batal' : 'Edit Profil'}
            </button>
          </div>
        </section>

        {/* Form */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <div className="mb-6">
            <h2 className="text-lg font-semibold">
              Informasi Pribadi
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Informasi dasar akun kamu.
            </p>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-name"
                  className="text-sm text-slate-300"
                >
                  Nama Lengkap
                </label>
                <input
                  id="profile-name"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  disabled={!isEditing || isSaving}
                  placeholder="Masukkan nama lengkap"
                  className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-70`}
                />
              </div>

              <div>
                <label
                  htmlFor="profile-email"
                  className="text-sm text-slate-300"
                >
                  Email
                </label>
                <input
                  id="profile-email"
                  name="email"
                  type="email"
                  value={form.email}
                  disabled
                  className={`${inputClass} cursor-not-allowed opacity-70`}
                />
                <p className="mt-2 text-xs text-slate-500">
                  Email tidak bisa diubah dari halaman ini.
                </p>
              </div>

              <div>
                <label
                  htmlFor="profile-phone"
                  className="text-sm text-slate-300"
                >
                  Nomor Telepon
                </label>
                <input
                  id="profile-phone"
                  name="phone"
                  type="tel"
                  value={form.phone}
                  onChange={handleChange}
                  disabled={!isEditing || isSaving}
                  placeholder="Masukkan nomor telepon"
                  className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-70`}
                />
              </div>

              <div>
                <label
                  htmlFor="profile-location"
                  className="text-sm text-slate-300"
                >
                  Kota / Domisili
                </label>
                <input
                  id="profile-location"
                  name="location"
                  value={form.location}
                  onChange={handleChange}
                  disabled={!isEditing || isSaving}
                  placeholder="Masukkan domisili"
                  className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-70`}
                />
              </div>
            </div>

            {message && (
              <div
                role="status"
                className="mt-5 rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-slate-300"
              >
                {message}
              </div>
            )}

            {isEditing && (
              <div className="mt-6 flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setForm({
                      name: user?.name ?? '',
                      email: user?.email ?? '',
                      phone: user?.phone ?? '',
                      location: user?.location ?? '',
                    });
                    setIsEditing(false);
                    setMessage('');
                  }}
                  disabled={isSaving}
                  className="rounded-xl border border-slate-700 px-5 py-3 text-sm hover:bg-slate-800 disabled:opacity-50"
                >
                  Batal
                </button>

                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-xl bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
                >
                  {isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            )}
          </form>
        </section>

        {/* Account Actions */}
        <section className="mt-6 rounded-2xl border border-red-500/20 bg-slate-900 p-6">
          <h2 className="font-semibold">Pengaturan Akun</h2>
          <p className="mt-2 text-sm text-slate-400">
            Keluar dari akun Travel AI pada perangkat ini.
          </p>

          <button
            type="button"
            onClick={onLogout}
            className="mt-4 rounded-xl border border-red-400/30 px-4 py-2.5 text-sm text-red-300 transition hover:bg-red-400/10"
          >
            Keluar dari Akun
          </button>
        </section>
      </div>
    </div>
  );
}
