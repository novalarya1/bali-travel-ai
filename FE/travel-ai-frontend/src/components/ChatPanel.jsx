import React, { useState, useEffect, useRef } from 'react';

export default function ChatPanel({
  messages = [],
  onSendMessage,
  isGenerating = false,
}) {
  const [input, setInput] = useState('');
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  // Auto-scroll saat pesan atau status loading berubah
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'end',
    });
  }, [messages, isGenerating]);

  // Menyesuaikan tinggi textarea
  useEffect(() => {
    const textarea = textareaRef.current;

    if (textarea) {
      textarea.style.height = 'auto';
      textarea.style.height = `${Math.min(textarea.scrollHeight, 140)}px`;
    }
  }, [input]);

  const handleSubmit = (e) => {
    e?.preventDefault();

    if (!input.trim() || isGenerating) return;

    onSendMessage?.(input.trim());
    setInput('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  // Mengambil konten pesan dari berbagai format respons API
  const getMessageContent = (msg) => {
    let content =
      typeof msg === 'string'
        ? msg
        : msg?.text ??
          msg?.content ??
          msg?.message ??
          msg?.reply ??
          '';

    if (typeof content !== 'string') {
      if (content == null) return '';
      content = JSON.stringify(content, null, 2);
    }

    return content
      .replace(/^```(?:json|javascript|js|php|jsx)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
  };

  // Rendering isi pesan agar lebih mudah dibaca
  const renderMessageContent = (msg) => {
    const content = getMessageContent(msg);

    if (!content) {
      return (
        <p className="text-sm italic text-slate-400">
          Tidak ada isi pesan.
        </p>
      );
    }

    let parsed = null;

    try {
      parsed = JSON.parse(content);
    } catch {
      // Bukan JSON, lanjutkan sebagai teks biasa.
    }

    // Jika JSON berisi jawaban teks, tampilkan jawaban tersebut
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const textReply =
        typeof parsed.reply === 'string'
          ? parsed.reply
          : typeof parsed.message === 'string'
            ? parsed.message
            : typeof parsed.text === 'string'
              ? parsed.text
              : null;

      if (textReply) {
        return renderFormattedText(textReply);
      }

      // JSON itinerary ditampilkan sebagai kartu
      const itinerary =
        parsed.itinerary ??
        parsed.days ??
        parsed.destinations ??
        parsed.data?.itinerary ??
        parsed.data?.days ??
        parsed.data?.destinations;

      if (itinerary) {
        return renderItinerary(itinerary, parsed);
      }

      // Hindari menampilkan JSON mentah sebagai percakapan
      return (
        <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4">
          <div className="mb-1 flex items-center gap-2 font-semibold text-amber-200">
            <span>⚠</span>
            Format respons belum dikenali
          </div>
          <p className="text-xs leading-5 text-slate-400">
            Respons AI diterima, tetapi formatnya belum sesuai dengan
            tampilan chat. Periksa struktur respons dari backend Laravel.
          </p>
        </div>
      );
    }

    // JSON array
    if (Array.isArray(parsed)) {
      return renderItinerary(parsed, {});
    }

    return renderFormattedText(content);
  };

  // Render teks, judul, bullet, nomor, dan bold sederhana
  const renderFormattedText = (content) => {
    const lines = content.split('\n');

    return (
      <div className="space-y-2 break-words text-sm leading-7">
        {lines.map((line, index) => {
          const trimmed = line.trim();

          if (!trimmed) {
            return <div key={index} className="h-1" />;
          }

          if (/^---+$/.test(trimmed)) {
            return (
              <hr
                key={index}
                className="my-3 border-white/10"
              />
            );
          }

          if (trimmed.startsWith('### ')) {
            return (
              <h4
                key={index}
                className="pt-2 font-semibold text-indigo-300"
              >
                {renderInlineFormatting(trimmed.slice(4), index)}
              </h4>
            );
          }

          if (trimmed.startsWith('## ')) {
            return (
              <h3
                key={index}
                className="pt-2 text-base font-bold text-white"
              >
                {renderInlineFormatting(trimmed.slice(3), index)}
              </h3>
            );
          }

          if (trimmed.startsWith('# ')) {
            return (
              <h3
                key={index}
                className="pt-2 text-lg font-bold text-white"
              >
                {renderInlineFormatting(trimmed.slice(2), index)}
              </h3>
            );
          }

          // Bullet list
          if (/^[-*•]\s+/.test(trimmed)) {
            return (
              <div key={index} className="flex items-start gap-2">
                <span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                <span>
                  {renderInlineFormatting(
                    trimmed.replace(/^[-*•]\s+/, ''),
                    index
                  )}
                </span>
              </div>
            );
          }

          // Ordered list
          const numberMatch = trimmed.match(/^(\d+)[.)]\s+(.*)$/);

          if (numberMatch) {
            return (
              <div key={index} className="flex items-start gap-3">
                <span className="mt-1 flex h-6 min-w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 px-1 text-xs font-bold text-indigo-300">
                  {numberMatch[1]}
                </span>
                <span>
                  {renderInlineFormatting(numberMatch[2], index)}
                </span>
              </div>
            );
          }

          return (
            <p key={index}>
              {renderInlineFormatting(trimmed, index)}
            </p>
          );
        })}
      </div>
    );
  };

  // Format **bold** dan `inline code`
  const renderInlineFormatting = (text, lineIndex) => {
    const parts = text.split(/(\*\*.*?\*\*|`[^`]+`)/g);

    return parts.map((part, index) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong
            key={`${lineIndex}-${index}`}
            className="font-semibold text-white"
          >
            {part.slice(2, -2)}
          </strong>
        );
      }

      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={`${lineIndex}-${index}`}
            className="rounded-md border border-white/10 bg-black/20 px-1.5 py-0.5 font-mono text-xs text-indigo-200"
          >
            {part.slice(1, -1)}
          </code>
        );
      }

      return (
        <React.Fragment key={`${lineIndex}-${index}`}>
          {part}
        </React.Fragment>
      );
    });
  };

  // Kartu itinerary untuk JSON dengan struktur yang umum
  const renderItinerary = (itinerary, root) => {
    let days = Array.isArray(itinerary)
      ? itinerary
      : Array.isArray(itinerary?.days)
        ? itinerary.days
        : Array.isArray(itinerary?.itinerary)
          ? itinerary.itinerary
          : null;

    if (!days) {
      days = [itinerary];
    }

    const title =
      root?.title ??
      root?.name ??
      'Rekomendasi Perjalanan';

    const summary =
      root?.summary ??
      root?.description ??
      '';

    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-indigo-400/20 bg-gradient-to-br from-indigo-500/15 via-violet-500/10 to-transparent p-4">
          <div className="mb-2 flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/20 text-lg">
              ✨
            </span>
            <div>
              <p className="font-semibold text-white">{title}</p>
              <p className="text-xs text-indigo-200/70">
                Travel AI · Rencana perjalanan
              </p>
            </div>
          </div>

          {summary && (
            <p className="text-sm leading-6 text-slate-300">
              {summary}
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300">
              📍 {days.length} {days.length === 1 ? 'rencana' : 'rencana'}
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {days.map((day, index) => {
            const item =
              typeof day === 'string'
                ? { description: day }
                : day ?? {};

            const dayTitle =
              item.title ??
              item.day_title ??
              item.theme ??
              item.name ??
              `Hari ${item.day ?? index + 1}`;

            const places =
              item.destinations ??
              item.activities ??
              item.places ??
              item.locations ??
              item.schedule ??
              item.items ??
              [];

            const description =
              item.description ??
              item.summary ??
              item.notes ??
              '';

            return (
              <div
                key={index}
                className="overflow-hidden rounded-xl border border-white/[0.08] bg-slate-900/60"
              >
                <div className="flex items-center gap-3 border-b border-white/[0.06] bg-white/[0.025] p-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-sm font-bold text-indigo-300">
                    {String(index + 1).padStart(2, '0')}
                  </div>

                  <div className="min-w-0">
                    <p className="font-semibold text-white">
                      {dayTitle}
                    </p>
                    {item.date && (
                      <p className="text-xs text-slate-400">
                        {item.date}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-3 p-3">
                  {description && (
                    <p className="text-sm leading-6 text-slate-300">
                      {description}
                    </p>
                  )}

                  {Array.isArray(places) && places.length > 0 && (
                    <div className="space-y-3">
                      {places.map((place, placeIndex) => {
                        const placeItem =
                          typeof place === 'string'
                            ? { name: place }
                            : place ?? {};

                        const placeName =
                          placeItem.name ??
                          placeItem.destination ??
                          placeItem.title ??
                          placeItem.location ??
                          `Destinasi ${placeIndex + 1}`;

                        return (
                          <div
                            key={placeIndex}
                            className="flex items-start gap-3"
                          >
                            <div className="flex w-12 shrink-0 flex-col items-center">
                              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-400/15 bg-indigo-500/10 text-sm">
                                📍
                              </span>
                              {placeIndex < places.length - 1 && (
                                <div className="mt-1 h-5 border-l border-dashed border-slate-600" />
                              )}
                            </div>

                            <div className="min-w-0 flex-1 rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="font-medium text-slate-100">
                                  {placeName}
                                </p>

                                {placeItem.time && (
                                  <span className="rounded-md bg-slate-700/60 px-2 py-1 text-xs text-indigo-200">
                                    {placeItem.time}
                                  </span>
                                )}
                              </div>

                              {(placeItem.description ||
                                placeItem.activity ||
                                placeItem.notes) && (
                                <p className="mt-1 text-xs leading-5 text-slate-400">
                                  {placeItem.description ??
                                    placeItem.activity ??
                                    placeItem.notes}
                                </p>
                              )}

                              {placeItem.ticket_price != null && (
                                <p className="mt-2 text-xs text-emerald-300">
                                  Tiket: {placeItem.ticket_price}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {!description &&
                    (!Array.isArray(places) || places.length === 0) && (
                      <p className="text-xs text-slate-400">
                        Detail rencana tersedia dalam data itinerary.
                      </p>
                    )}
                </div>
              </div>
            );
          })}
        </div>

        {root?.estimated_cost != null && (
          <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4">
            <p className="text-xs text-emerald-300">
              Estimasi biaya
            </p>
            <p className="mt-1 text-lg font-bold text-white">
              {root.estimated_cost}
            </p>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-slate-950 text-white">
      {/* Header */}
      <header className="relative flex items-center justify-between border-b border-white/[0.07] bg-slate-950/90 px-4 py-3 backdrop-blur-xl sm:px-5 sm:py-4">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-500/60 to-transparent" />

        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-xl shadow-lg shadow-indigo-950/40">
            ✦
          </div>

          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold tracking-wide text-white">
              Asisten Travel AI
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]" />
              Siap membantu perjalananmu
            </p>
          </div>
        </div>

        <div className="hidden rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-slate-400 sm:block">
          ✨ Smart Trip Planner
        </div>
      </header>

      {/* Area percakapan */}
      <main className="relative flex-1 overflow-y-auto scroll-smooth px-4 py-6 sm:px-6">
        <div className="pointer-events-none absolute left-1/2 top-0 h-64 w-64 -translate-x-1/2 rounded-full bg-indigo-600/[0.045] blur-3xl" />

        {messages.length === 0 ? (
          <div className="relative flex min-h-full flex-col items-center justify-center py-10 text-center">
            <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-3xl border border-indigo-400/20 bg-gradient-to-br from-indigo-500/15 to-violet-500/10 text-4xl shadow-2xl shadow-indigo-950/20">
              🧭
            </div>

            <h3 className="text-xl font-bold tracking-tight text-white">
              Mau jalan-jalan ke mana?
            </h3>

            <p className="mt-2 max-w-sm text-sm leading-6 text-slate-400">
              Rencanakan perjalanan, temukan destinasi menarik, dan susun
              itinerary sesuai gaya liburanmu.
            </p>

            <div className="mt-7 grid w-full max-w-md grid-cols-1 gap-2 sm:grid-cols-2">
              {[
                {
                  icon: '🏝️',
                  title: 'Wisata pantai',
                  text: 'Cari pantai terbaik di Bali',
                },
                {
                  icon: '🍜',
                  title: 'Wisata kuliner',
                  text: 'Temukan makanan lokal',
                },
                {
                  icon: '🗺️',
                  title: 'Itinerary 3 hari',
                  text: 'Susun rute liburan',
                },
                {
                  icon: '💰',
                  title: 'Liburan hemat',
                  text: 'Sesuaikan dengan budget',
                },
              ].map((suggestion) => (
                <button
                  key={suggestion.title}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => setInput(suggestion.text)}
                  className="group rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3 text-left transition hover:border-indigo-400/30 hover:bg-indigo-500/[0.07] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="text-lg">{suggestion.icon}</span>
                  <p className="mt-2 text-sm font-semibold text-slate-200 transition group-hover:text-white">
                    {suggestion.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {suggestion.text}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="relative mx-auto flex max-w-3xl flex-col gap-6">
            {messages.map((msg, idx) => {
              const isUser =
                msg?.sender === 'user' || msg?.role === 'user';

              return (
                <div
                  key={msg?.id ?? idx}
                  className={`flex items-end gap-3 ${
                    isUser ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {!isUser && (
                    <div className="mb-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/20 bg-gradient-to-br from-indigo-500/20 to-violet-500/20 text-lg shadow-lg shadow-indigo-950/20">
                      ✦
                    </div>
                  )}

                  <div
                    className={`max-w-[90%] overflow-hidden rounded-2xl px-4 py-3.5 shadow-lg sm:max-w-[85%] sm:px-5 ${
                      isUser
                        ? 'rounded-br-md bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-indigo-950/20'
                        : 'rounded-bl-md border border-white/[0.08] bg-slate-800/80 text-slate-200 shadow-black/10 backdrop-blur-sm'
                    }`}
                  >
                    {renderMessageContent(msg)}
                  </div>

                  {isUser && (
                    <div className="mb-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-slate-800 text-xs font-bold text-slate-300">
                      You
                    </div>
                  )}
                </div>
              );
            })}

            {/* Loading AI */}
            {isGenerating && (
              <div className="flex items-end gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/20 bg-indigo-500/10 text-lg">
                  ✦
                </div>

                <div className="rounded-2xl rounded-bl-md border border-white/[0.08] bg-slate-800/80 px-5 py-4">
                  <div className="flex items-center gap-3">
                    <div className="flex gap-1.5">
                      <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-400 [animation-delay:-0.3s]" />
                      <span className="h-2 w-2 animate-bounce rounded-full bg-violet-400 [animation-delay:-0.15s]" />
                      <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-300" />
                    </div>
                    <span className="text-xs text-slate-400">
                      Menyusun rekomendasi terbaik...
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}
      </main>

      {/* Input composer */}
      <footer className="border-t border-white/[0.07] bg-slate-950/95 p-4 backdrop-blur-xl sm:px-6">
        <form
          onSubmit={handleSubmit}
          className="mx-auto max-w-3xl"
        >
          <div className="rounded-2xl border border-white/[0.1] bg-slate-900 p-2 shadow-xl shadow-black/10 transition focus-within:border-indigo-400/40 focus-within:shadow-indigo-950/20">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isGenerating
                  ? 'AI sedang menyusun perjalanan...'
                  : 'Tanyakan destinasi atau ubah rute perjalanan...'
              }
              disabled={isGenerating}
              rows={1}
              className="block max-h-36 min-h-11 w-full resize-none bg-transparent px-3 py-3 text-sm leading-6 text-slate-100 outline-none placeholder:text-slate-500 disabled:cursor-not-allowed"
            />

            <div className="flex items-center justify-between gap-3 px-2 pb-1">
              <p className="hidden text-[11px] text-slate-500 sm:block">
                Enter untuk mengirim · Shift + Enter untuk baris baru
              </p>

              <button
                type="submit"
                disabled={!input.trim() || isGenerating}
                className="ml-auto flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-sm font-semibold text-white shadow-lg shadow-indigo-950/30 transition hover:from-indigo-500 hover:to-violet-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
              >
                {isGenerating ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    <span>Memproses</span>
                  </>
                ) : (
                  <>
                    <span>Kirim</span>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      className="h-4 w-4"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M5 12h14m-7-7 7 7-7 7"
                      />
                    </svg>
                  </>
                )}
              </button>
            </div>
          </div>

          <p className="mt-3 text-center text-[10px] text-slate-600">
            Travel AI dapat memberikan rekomendasi yang perlu diverifikasi
            sebelum perjalanan.
          </p>
        </form>
      </footer>
    </div>
  );
}