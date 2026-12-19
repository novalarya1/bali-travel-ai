import React, { useState, useEffect, useRef, useCallback } from 'react';
import { API_BASE_URL, getAuthHeaders } from './adminApi';

const formatTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function AdminChat({ token }) {
  const [conversations, setConversations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/chat-conversations`, {
        headers: getAuthHeaders(token),
      });
      if (!res.ok) return;

      const data = await res.json();
      setConversations(data.data || []);
    } catch (err) {
      console.error('Gagal memuat percakapan:', err);
    }
  }, [token]);

  const loadThread = useCallback(
    async (userId) => {
      try {
        const res = await fetch(`${API_BASE_URL}/admin/chat/${userId}`, {
          headers: getAuthHeaders(token),
        });
        if (!res.ok) return;

        const data = await res.json();
        setMessages(data.data || []);
      } catch (err) {
        console.error('Gagal memuat pesan:', err);
      }
    },
    [token]
  );

  useEffect(() => {
    loadConversations();
    const timer = setInterval(loadConversations, 8000);
    return () => clearInterval(timer);
  }, [loadConversations]);

  useEffect(() => {
    if (!selected) return undefined;

    loadThread(selected.user_id);
    const timer = setInterval(() => loadThread(selected.user_id), 5000);
    return () => clearInterval(timer);
  }, [selected, loadThread]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSelect = (conversation) => {
    setMessages([]);
    setSelected(conversation);
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || !selected || sending) return;

    setSending(true);

    try {
      const res = await fetch(`${API_BASE_URL}/admin/chat/${selected.user_id}`, {
        method: 'POST',
        headers: getAuthHeaders(token),
        body: JSON.stringify({ message: text }),
      });

      if (res.ok) {
        const data = await res.json();
        setMessages((prev) => [...prev, data.data]);
        setInput('');
        loadConversations();
      }
    } catch (err) {
      console.error('Gagal mengirim balasan:', err);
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
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Pesan Pengguna</h1>
        <p className="text-sm text-slate-400">Balas pesan yang dikirim pengguna ke admin.</p>
      </div>

      <div className="flex h-[calc(100vh-11rem)] overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-xl">
        {/* Daftar percakapan */}
        <aside className="w-72 shrink-0 overflow-y-auto border-r border-slate-800">
          {conversations.length === 0 ? (
            <p className="p-4 text-center text-xs text-slate-500">Belum ada pesan masuk.</p>
          ) : (
            conversations.map((c) => (
              <button
                key={c.user_id}
                type="button"
                onClick={() => handleSelect(c)}
                className={`block w-full border-b border-slate-800 p-4 text-left transition hover:bg-slate-800/60 ${
                  selected?.user_id === c.user_id ? 'bg-slate-800/80' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-white">{c.name}</span>
                  {c.unread > 0 && (
                    <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                      {c.unread}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-[10px] text-slate-500">{c.email}</p>
                <p className="mt-1 truncate text-xs text-slate-400">{c.last_message}</p>
              </button>
            ))
          )}
        </aside>

        {/* Percakapan */}
        <section className="flex min-w-0 flex-1 flex-col">
          {!selected ? (
            <div className="flex flex-1 items-center justify-center text-sm text-slate-500">
              Pilih percakapan di sebelah kiri.
            </div>
          ) : (
            <>
              <header className="border-b border-slate-800 px-5 py-3">
                <p className="text-sm font-semibold text-white">{selected.name}</p>
                <p className="text-[11px] text-slate-500">{selected.email}</p>
              </header>

              <div className="flex-1 space-y-3 overflow-y-auto p-5">
                {messages.map((m) => {
                  const mine = m.sender === 'admin';

                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[70%] rounded-2xl px-3.5 py-2 text-sm ${
                          mine
                            ? 'rounded-br-md bg-amber-500 text-slate-950'
                            : 'rounded-bl-md border border-slate-700 bg-slate-800 text-slate-200'
                        }`}
                      >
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

              <div className="flex items-end gap-2 border-t border-slate-800 p-3">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  rows={1}
                  maxLength={2000}
                  placeholder="Tulis balasan..."
                  className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSend}
                  disabled={!input.trim() || sending}
                  className="h-10 rounded-xl bg-amber-500 px-5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {sending ? '...' : 'Balas'}
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}