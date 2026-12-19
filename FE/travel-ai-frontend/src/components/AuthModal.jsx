import React, { useState } from 'react';
import { API_BASE_URL } from '../services/api';

export default function AuthModal({ isOpen, onClose, onAuthSuccess }) {
  if (!isOpen) return null;

  const [isLoginMode, setIsLoginMode] = useState(true);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    // Bersihkan error spesifik field saat user mengetik
    if (fieldErrors[e.target.name]) {
      setFieldErrors({ ...fieldErrors, [e.target.name]: null });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    if (!formData.email || !formData.password) {
      setError('Email dan kata sandi wajib diisi!');
      return;
    }

    if (!isLoginMode) {
      if (!formData.name) {
        setError('Nama lengkap wajib diisi!');
        return;
      }
      if (formData.password !== formData.confirmPassword) {
        setError('Konfirmasi kata sandi tidak cocok!');
        return;
      }
    }

    setIsLoading(true);

    const endpoint = isLoginMode 
      ? `${API_BASE_URL}/login` 
      : `${API_BASE_URL}/register`;

    // Sesuaikan payload dengan field yang diharapkan Controller Laravel
    const payload = isLoginMode
      ? { 
          email: formData.email.trim(), 
          password: formData.password 
        }
      : { 
          name: formData.name, 
          email: formData.email.trim(), 
          password: formData.password,
          password_confirmation: formData.confirmPassword 
        };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json', // Wajib agar Laravel mengembalikan JSON saat 422
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (response.ok && (result.token || result.access_token || result.success)) {
        const userData = result.user || result.data?.user || {
          name: formData.name || formData.email.split('@')[0],
          email: formData.email
        };
        const tokenData = result.token || result.access_token || result.data?.token;

        onAuthSuccess({ user: userData, token: tokenData });
        onClose();
      } else if (response.status === 422) {
        // Tangkap detail error validasi dari Laravel
        if (result.errors) {
          setFieldErrors(result.errors);
          const firstKey = Object.keys(result.errors)[0];
          setError(result.errors[firstKey][0]); // Tampilkan pesan error pertama
        } else {
          setError(result.message || 'Data yang dimasukkan tidak valid.');
        }
      } else {
        setError(result.message || 'Gagal melakukan autentikasi.');
      }
    } catch (err) {
      console.error('Auth Error:', err);
      setError('Gagal terhubung ke server backend Laravel.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-2xl p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white text-sm font-semibold p-1"
        >
          ✕
        </button>

        <div className="text-center mb-6">
          <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center font-bold text-2xl text-white mx-auto mb-3 shadow-lg shadow-indigo-500/20">
            AI
          </div>
          <h2 className="text-xl font-bold text-white">
            {isLoginMode ? 'Masuk ke Travel AI' : 'Buat Akun Baru'}
          </h2>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLoginMode && (
            <div>
              <label className="text-xs text-slate-400 block mb-1">Nama Lengkap</label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Noval Arya"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
              />
              {fieldErrors.name && (
                <span className="text-[10px] text-rose-400 mt-1 block">{fieldErrors.name[0]}</span>
              )}
            </div>
          )}

          <div>
            <label className="text-xs text-slate-400 block mb-1">Alamat Email</label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="user@example.com"
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
            />
            {fieldErrors.email && (
              <span className="text-[10px] text-rose-400 mt-1 block">{fieldErrors.email[0]}</span>
            )}
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Kata Sandi</label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              placeholder="••••••••"
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
            />
            {fieldErrors.password && (
              <span className="text-[10px] text-rose-400 mt-1 block">{fieldErrors.password[0]}</span>
            )}
          </div>

          {!isLoginMode && (
            <div>
              <label className="text-xs text-slate-400 block mb-1">Konfirmasi Kata Sandi</label>
              <input
                type="password"
                name="confirmPassword"
                value={formData.confirmPassword}
                onChange={handleChange}
                placeholder="••••••••"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 text-white font-medium py-3 rounded-xl text-sm transition mt-2 flex justify-center items-center"
          >
            {isLoading ? 'Memproses...' : isLoginMode ? 'Masuk' : 'Daftar Sekarang'}
          </button>
        </form>

        <div className="mt-6 text-center pt-4 border-t border-slate-800">
          <p className="text-xs text-slate-400">
            {isLoginMode ? 'Belum punya akun?' : 'Sudah memiliki akun?'}{' '}
            <button
              type="button"
              onClick={() => {
                setIsLoginMode(!isLoginMode);
                setError('');
                setFieldErrors({});
              }}
              className="text-indigo-400 hover:text-indigo-300 font-semibold underline ml-1"
            >
              {isLoginMode ? 'Daftar' : 'Masuk'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}