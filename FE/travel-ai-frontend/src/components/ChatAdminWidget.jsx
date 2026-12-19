import React, { useState, useEffect, useRef, useCallback } from 'react';
import { API_BASE_URL } from '../services/api';

const formatTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
};

export default function ChatAdminWidget({ token, onOpenLogin, raised = false, raisedMobile = false }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [unread, setUnread] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef(null);

  const headers = useCallback(
    () => ({
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  const loadMessages = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/admin-chat`, { headers: headers() });
      if (!res.ok) return;

      const data = await res.json();
      setMessages(data.data || []);
      setUnread(0);
    } catch (err) {
      console.error('Gagal memuat chat:', err);
    }
  }, [headers]);

  const loadUnread = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/admin-chat/unread`, { headers: headers() });
      if (!res.ok) return;

      const data = await res.json();
      setUnread(data.count || 0);
    } catch (err) {
      console.error('Gagal memuat jumlah pesan baru:', err);
    }
  }, [headers]);

  // Reset saat logout
  useEffect(() => {
    if (!token) {
      setMessages([]);
      setUnread(0);
      setOpen(false);
    }
  }, [token]);

  // Popup terbuka: muat pesan tiap 5 detik. Tertutup: cek pesan baru tiap 20 detik.
  useEffect(() => {
    if (!token) return undefined;

    const run = open ? loadMessages : loadUnread;
    run();

    const timer = setInterval(run, open ? 5000 : 20000);
    return () => clearInterval(timer);
  }, [token, open, loadMessages, loadUnread]);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || sending) return;

    setSending(true);
    setError('');

    try {
      const res = await fetch(`${API_BASE_URL}/admin-chat`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ message: text }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.message || 'Pesan gagal dikirim.');
      }

      setMessages((prev) => [...prev, data.data]);
      setInput('');
    } catch (err) {
      setError(err.message || 'Pesan gagal dikirim.');
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <>
      {open && (
        <div
          className={`fixed right-4 sm:right-6 z-40 flex h-[min(28rem,calc(100dvh-8rem))] w-[22rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl shadow-black/40 ${
            raisedMobile ? 'bottom-40' : 'bottom-24'
          } ${
            raised ? 'lg:bottom-40' : 'lg:bottom-24'
          }`}
        >
          <header className="flex items-center justify-between bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-3">
            <div>
              <p className="text-sm font-bold text-white">Chat Admin</p>
              <p className="text-[11px] text-indigo-100">Kirim pesan ke admin Travel AI</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup chat"
              className="text-lg text-white/80 transition hover:text-white"
            >
              ✕
            </button>
          </header>

          {!token ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="text-sm text-slate-300">
                Silakan login untuk mengirim pesan ke admin.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenLogin?.();
                }}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
              >
                Masuk / Daftar
              </button>
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {messages.length === 0 && (
                  <p className="pt-8 text-center text-xs text-slate-500">
                    Belum ada pesan. Tulis pertanyaanmu di bawah.
                  </p>
                )}

                {messages.map((m) => {
                  const mine = m.sender === 'user';

                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${
                          mine
                            ? 'rounded-br-md bg-indigo-600 text-white'
                            : 'rounded-bl-md border border-slate-700 bg-slate-800 text-slate-200'
                        }`}
                      >
                        {!mine && (
                          <p className="mb-0.5 text-[10px] font-semibold text-indigo-300">Admin</p>
                        )}
                        <p className="whitespace-pre-wrap break-words">{m.message}</p>
                        <p className="mt-1 text-right text-[10px] opacity-60">
                          {formatTime(m.created_at)}
                        </p>
                      </div>
                    </div>
                  );
                })}

                <div ref={endRef} />
              </div>

              {error && (
                <p className="border-t border-slate-800 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
                  {error}
                </p>
              )}

              <div className="flex items-end gap-2 border-t border-slate-800 p-3">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  rows={1}
                  maxLength={2000}
                  placeholder="Tulis pesan..."
                  className="max-h-24 min-h-10 flex-1 resize-none rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSend}
                  disabled={!input.trim() || sending}
                  className="h-10 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {sending ? '...' : 'Kirim'}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Tombol email melayang */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Chat dengan admin"
        className={`fixed right-4 sm:right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-950/50 transition hover:scale-105 ${
          raisedMobile ? 'bottom-24' : 'bottom-4 sm:bottom-6'
        } ${
          raised ? 'lg:bottom-24' : 'lg:bottom-6'
        }`}
      >
        <svg
          className="h-6 w-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
          />
        </svg>

        {!open && unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
    </>
  );
}