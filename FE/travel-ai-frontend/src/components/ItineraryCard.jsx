import React, { useState } from 'react';

const DEFAULT_LABELS = {
  duration: 'Durasi',
  total_cost: 'Total Biaya',
  budget: 'Anggaran',
  day_unit: 'Hari',
  day: 'Hari',
  expenses: 'Perkiraan Total Pengeluaran',
  tickets: 'Tiket masuk (tarif utama dari data destinasi)',
  transport: 'Transportasi (estimasi)',
  meals: 'Makan & minum (estimasi)',
  total_per_person: 'Total per orang',
  expense_note: 'Belum termasuk penginapan. Harga transport dan makan adalah perkiraan.',
  not_available: 'Belum tersedia',
  free: 'Gratis',
  per_person: 'orang',
  per_day: 'hari',
  hour: 'jam',
  no_activities: 'Belum ada aktivitas untuk hari ini.',
  no_schedule: 'Jadwal perjalanan belum tersedia.',
  rules: 'Peraturan & Etika Berkunjung',
  tips: 'Tips Perjalanan',
  history: 'Sejarah Tempat',
  tickets_short: 'Tiket',
  transport_short: 'Transport',
  meals_short: 'Makan',
};

const toNumber = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const rupiah = (value) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(toNumber(value));

const sumBy = (list, fn) => list.reduce((sum, x) => sum + toNumber(fn(x)), 0);

const activitiesOf = (day) => day.activities ?? day.items ?? [];
const dayTicket = (day) => toNumber(day.ticket_cost ?? sumBy(activitiesOf(day), (a) => a.cost));
const dayTransport = (day) =>
  toNumber(day.transport_cost ?? sumBy(activitiesOf(day), (a) => a.transport_cost));
const dayMeal = (day) => toNumber(day.meal_cost);
const dayTotal = (day) =>
  day.cost != null ? toNumber(day.cost) : dayTicket(day) + dayTransport(day) + dayMeal(day);

const categoryStyle = (key = '') => {
  const k = String(key).toLowerCase();

  if (k === 'beach' || k.startsWith('pantai')) return 'bg-cyan-500/15 text-cyan-300';
  if (k === 'nature' || k.startsWith('alam')) return 'bg-emerald-500/15 text-emerald-300';
  if (k === 'culture' || k.startsWith('budaya')) return 'bg-purple-500/15 text-purple-300';
  if (k === 'culinary' || k.startsWith('kuliner')) return 'bg-amber-500/15 text-amber-300';
  if (k === 'shopping') return 'bg-pink-500/15 text-pink-300';
  if (k === 'wellness') return 'bg-rose-500/15 text-rose-300';
  return 'bg-slate-500/20 text-slate-300';
};

const textList = (value) =>
  Array.isArray(value) ? value.filter((t) => typeof t === 'string' && t.trim()) : [];

export default function ItineraryCard({ itinerary }) {
  // Hari pertama terbuka secara default
  const [openDays, setOpenDays] = useState(() => new Set([0]));

  const toggleDay = (index) =>
    setOpenDays((previous) => {
      const next = new Set(previous);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  if (!itinerary) {
    return (
      <div className="flex h-full min-h-[400px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-800 p-8 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-900 text-3xl">
          🗺️
        </div>

        <h3 className="text-lg font-semibold text-slate-300">Belum Ada Itinerary</h3>

        <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500">
          Kirim pesan atau gunakan filter di sebelah kiri untuk menghasilkan
          rencana perjalanan.
        </p>
      </div>
    );
  }

  // Label mengikuti bahasa pesan pengguna
  const L = { ...DEFAULT_LABELS, ...(itinerary.labels || {}) };

  const title = itinerary.title ?? 'Rencana Perjalanan';
  const budget =
    itinerary.budget_label ?? itinerary.budgetCategory ?? itinerary.budget_category ?? '-';
  const days = itinerary.days ?? itinerary.itinerary ?? [];
  const localTips = Array.isArray(itinerary.localTips) ? itinerary.localTips : [];

  const rules = textList(itinerary.rules);
  const tips = textList(itinerary.tips);
  const history = Array.isArray(itinerary.history) ? itinerary.history : [];

  const ticketTotal = sumBy(days, dayTicket);
  const transportTotal = sumBy(days, dayTransport);
  const mealTotal = sumBy(days, dayMeal);
  const totalCost =
    sumBy(days, dayTotal) || toNumber(itinerary.totalCost ?? itinerary.total_cost);

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 p-5 shadow-xl">
        <h2 className="mb-4 break-words text-xl font-bold text-white">{title}</h2>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
          <div className="rounded-xl bg-white/15 p-3">
            <p className="text-[11px] text-blue-100">🗓️ {L.duration}</p>
            <p className="mt-1 text-sm sm:text-base font-bold text-white">
              {days.length} {L.day_unit}
            </p>
          </div>

          <div className="order-3 col-span-2 rounded-xl bg-white/15 p-3 sm:order-none sm:col-span-1">
            <p className="text-[11px] text-blue-100">👛 {L.total_cost}</p>
            <p className="mt-1 text-sm sm:text-base font-bold text-white">
              {totalCost > 0 ? rupiah(totalCost) : L.not_available}
            </p>
          </div>

          <div className="rounded-xl bg-white/15 p-3">
            <p className="text-[11px] text-blue-100">✨ {L.budget}</p>
            <p className="mt-1 text-sm sm:text-base font-bold text-white">{budget}</p>
          </div>
        </div>
      </section>

      {/* Perkiraan total pengeluaran */}
      {totalCost > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <h3 className="mb-3 text-sm font-semibold text-white">{L.expenses}</h3>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between gap-3 text-slate-300">
              <span>🎟️ {L.tickets}</span>
              <span className="shrink-0 font-semibold">{rupiah(ticketTotal)}</span>
            </div>
            <div className="flex justify-between gap-3 text-slate-300">
              <span>🧭 {L.transport}</span>
              <span className="shrink-0 font-semibold">{rupiah(transportTotal)}</span>
            </div>
            <div className="flex justify-between gap-3 text-slate-300">
              <span>🍽️ {L.meals}</span>
              <span className="shrink-0 font-semibold">{rupiah(mealTotal)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-800 pt-2 text-sm font-bold text-emerald-400">
              <span>{L.total_per_person}</span>
              <span>{rupiah(totalCost)}</span>
            </div>
          </div>

          <p className="mt-3 text-[11px] text-slate-500">{L.expense_note}</p>
        </section>
      )}

      {/* Saran & aturan lokal (format lama) */}
      {localTips.length > 0 && (
        <section className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-5">
          <h3 className="mb-3 font-semibold text-amber-400">💡 {L.tips}</h3>
          <ul className="space-y-2">
            {localTips.map((tip, index) => (
              <li key={index} className="flex gap-2 text-sm text-amber-100/80">
                <span className="text-amber-400">•</span>
                <span>{typeof tip === 'string' ? tip : JSON.stringify(tip)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Jadwal per hari */}
      {days.length > 0 ? (
        <div className="space-y-3">
          {days.map((day, dayIndex) => {
            const isOpen = openDays.has(dayIndex);
            const activities = activitiesOf(day);
            const cost = dayTotal(day);
            const dayNumber = day.day ?? day.dayNumber ?? dayIndex + 1;

            return (
              <section
                key={day.day ?? day.dayNumber ?? dayIndex}
                className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() => toggleDay(dayIndex)}
                  className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-slate-800/40"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-sm font-bold text-white">
                    {dayNumber}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-slate-100">
                      {L.day} {dayNumber}
                      {day.title ? ` — ${day.title}` : ''}
                    </span>
                    {day.date && (
                      <span className="block text-xs text-slate-500">{day.date}</span>
                    )}
                  </span>

                  {cost > 0 && (
                    <span className="shrink-0 text-sm font-bold text-blue-400">
                      {rupiah(cost)}
                    </span>
                  )}

                  <span
                    className={`shrink-0 text-slate-500 transition ${isOpen ? 'rotate-180' : ''}`}
                  >
                    ▾
                  </span>
                </button>

                {isOpen && (
                  <div className="space-y-4 border-t border-slate-800 p-4">
                    {activities.length === 0 && (
                      <p className="py-2 text-center text-sm text-slate-500">
                        {L.no_activities}
                      </p>
                    )}

                    {activities.map((item, itemIndex) => {
                      const transportCost = toNumber(item.transport_cost);
                      const isRental = String(item.transport_mode || '')
                        .toLowerCase()
                        .includes('sewa');
                      const itemTags = Array.isArray(item.tags) ? item.tags : [];

                      return (
                        <div key={item.id ?? itemIndex} className="flex gap-3">
                          <div className="flex w-14 shrink-0 flex-col items-center">
                            <span className="rounded-xl bg-blue-500/10 px-2 py-2 text-xs font-bold text-blue-300">
                              {item.time || '--:--'}
                            </span>
                            {itemIndex < activities.length - 1 && (
                              <span className="mt-1 w-px flex-1 bg-blue-500/20" />
                            )}
                          </div>

                          <article className="min-w-0 flex-1 rounded-xl border border-slate-800 bg-slate-800/30 p-3.5">
                            <div className="flex items-start justify-between gap-2">
                              <h4 className="break-words text-sm font-semibold text-slate-100">
                                {item.name || item.place || '-'}
                              </h4>

                              {item.category && (
                                <span
                                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${categoryStyle(item.category_key ?? item.category)}`}
                                >
                                  {item.category}
                                </span>
                              )}
                            </div>

                            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                              {item.regency && <span>📍 {item.regency}</span>}
                              {item.duration_hours != null && (
                                <span>
                                  🕒 {item.duration_hours} {L.hour}
                                </span>
                              )}
                            </div>

                            {/* Harga tiket (teks dari database) */}
                            {item.ticket_label ? (
                              <p className="mt-2 whitespace-pre-line text-xs font-semibold leading-relaxed text-emerald-400">
                                {item.ticket_label}
                              </p>
                            ) : (
                              item.ticket_known && (
                                <p className="mt-2 text-xs font-semibold text-emerald-400">
                                  {toNumber(item.cost) > 0
                                    ? `${rupiah(item.cost)}/${L.per_person}`
                                    : L.free}
                                </p>
                              )
                            )}

                            {(item.tagline || item.description) && (
                              <p className="mt-2 text-xs italic leading-relaxed text-slate-400">
                                {item.tagline ? `"${item.tagline}"` : item.description}
                              </p>
                            )}

                            {item.transport_mode && (
                              <p className="mt-2 text-xs text-blue-400">
                                🧭 {item.transport_label ?? item.transport_mode}
                                {transportCost > 0 &&
                                  ` (±${rupiah(transportCost)}${isRental ? `/${L.per_day}` : ''})`}
                              </p>
                            )}

                            {itemTags.length > 0 && (
                              <div className="mt-2.5 flex flex-wrap gap-1.5">
                                {itemTags.map((tag, tagIndex) => (
                                  <span
                                    key={tagIndex}
                                    className="rounded-full border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300"
                                  >
                                    ✨ {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </article>
                        </div>
                      );
                    })}

                    {cost > 0 && (
                      <div className="flex flex-wrap justify-end gap-x-4 gap-y-1 border-t border-slate-800 pt-3 text-[11px] text-slate-500">
                        <span>
                          {L.tickets_short} {rupiah(dayTicket(day))}
                        </span>
                        <span>
                          {L.transport_short} {rupiah(dayTransport(day))}
                        </span>
                        <span>
                          {L.meals_short} {rupiah(dayMeal(day))}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center">
          <p className="text-sm text-slate-400">{L.no_schedule}</p>
        </div>
      )}

      {/* Peraturan tempat wisata */}
      {rules.length > 0 && (
        <section className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-5">
          <h3 className="mb-3 text-sm font-semibold text-rose-300">⚠️ {L.rules}</h3>

          <ul className="space-y-2">
            {rules.map((rule, index) => (
              <li
                key={index}
                className="flex gap-2 text-xs leading-relaxed text-rose-100/80"
              >
                <span className="text-rose-300">•</span>
                <span>{rule}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Tips perjalanan */}
      {tips.length > 0 && (
        <section className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-5">
          <h3 className="mb-3 text-sm font-semibold text-amber-400">💡 {L.tips}</h3>

          <ul className="space-y-2">
            {tips.map((tip, index) => (
              <li
                key={index}
                className="flex gap-2 text-xs leading-relaxed text-amber-100/80"
              >
                <span className="text-amber-400">•</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Sejarah tempat */}
      {history.length > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <h3 className="mb-4 text-sm font-semibold text-white">📜 {L.history}</h3>

          <div className="space-y-4">
            {history.map((h, index) => (
              <article
                key={index}
                className="rounded-xl border border-slate-800 bg-slate-800/30 p-3.5"
              >
                <h4 className="text-sm font-semibold text-indigo-300">{h.place}</h4>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{h.story}</p>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}