import React from 'react';

const DEFAULT_LABELS = {
  duration: 'Durasi',
  total_cost: 'Total Biaya',
  budget: 'Anggaran',
  day: 'Hari',
  not_available: 'Belum tersedia',
  no_activities: 'Belum ada aktivitas untuk hari ini.',
  rules: 'Peraturan & Etika Berkunjung',
  tips: 'Tips Perjalanan',
  history: 'Sejarah Tempat',
  pdf_footer: 'Harga dan jam operasional perlu diverifikasi sebelum perjalanan.',
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatCost = (value) => {
  if (value === null || value === undefined || value === '') {
    return '-';
  }

  const raw =
    typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim())
      ? Number(value)
      : value;

  if (typeof raw === 'number') {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(raw);
  }

  return String(raw);
};

const textList = (value) =>
  Array.isArray(value) ? value.filter((t) => typeof t === 'string' && t.trim()) : [];

const buildPrintHtml = (itinerary) => {
  const L = { ...DEFAULT_LABELS, ...(itinerary.labels || {}) };
  const lang = /^[a-z]{2}$/.test(itinerary.lang || '') ? itinerary.lang : 'id';

  const title = itinerary.title ?? 'Rencana Perjalanan';
  const budget =
    itinerary.budget_label ?? itinerary.budgetCategory ?? itinerary.budget_category ?? '-';
  const totalCost = itinerary.totalCost ?? itinerary.total_cost;
  const duration = itinerary.duration ?? '-';
  const days = itinerary.days ?? itinerary.itinerary ?? [];
  const history = Array.isArray(itinerary.history) ? itinerary.history : [];
  const rules = textList(itinerary.rules);
  const tips = textList(itinerary.tips);

  const printedAt = new Intl.DateTimeFormat(lang, {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const daysHtml = days
    .map((day, dayIndex) => {
      const dayNumber = day.dayNumber ?? day.day ?? dayIndex + 1;
      const activities = day.items ?? day.activities ?? [];

      const activitiesHtml = activities.length
        ? activities
            .map((item) => {
              const name = item.name ?? item.place ?? '-';
              const note = item.note ?? item.description ?? '';

              return `
                <div class="activity">
                  <div class="time">${escapeHtml(item.time || '--:--')}</div>
                  <div class="dot"></div>
                  <div class="card">
                    <div class="name">${escapeHtml(name)}</div>
                    ${note ? `<div class="note">${escapeHtml(note)}</div>` : ''}
                    ${
                      item.location || item.cost
                        ? `<div class="tags">
                            ${item.location ? `<span class="tag">📍 ${escapeHtml(item.location)}</span>` : ''}
                            ${item.cost ? `<span class="tag cost">${escapeHtml(formatCost(item.cost))}</span>` : ''}
                          </div>`
                        : ''
                    }
                    ${item.rule ? `<div class="rule">⚠️ ${escapeHtml(item.rule)}</div>` : ''}
                  </div>
                </div>`;
            })
            .join('')
        : `<p class="empty">${escapeHtml(L.no_activities)}</p>`;

      return `
        <section class="day">
          <div class="day-header">
            <span class="day-badge">${escapeHtml(L.day)} ${escapeHtml(dayNumber)}</span>
            ${day.title ? `<span class="day-title">${escapeHtml(day.title)}</span>` : ''}
          </div>
          <div class="timeline">${activitiesHtml}</div>
        </section>`;
    })
    .join('');

  const rulesHtml = rules.length
    ? `
        <section class="rules">
          <div class="day-header">
            <span class="day-badge rules-badge">${escapeHtml(L.rules)}</span>
          </div>
          <ul class="rules-list">
            ${rules.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
          </ul>
        </section>`
    : '';

  const tipsHtml = tips.length
    ? `
        <section class="tips">
          <div class="day-header">
            <span class="day-badge tips-badge">${escapeHtml(L.tips)}</span>
          </div>
          <ul class="tips-list">
            ${tips.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
          </ul>
        </section>`
    : '';

  const historyHtml = history.length
    ? `
        <section class="history">
          <div class="day-header">
            <span class="day-badge history-badge">${escapeHtml(L.history)}</span>
          </div>
          ${history
            .map(
              (h) => `
              <div class="history-item">
                <div class="history-place">${escapeHtml(h.place)}</div>
                <div class="history-story">${escapeHtml(h.story)}</div>
              </div>`
            )
            .join('')}
        </section>`
    : '';

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A5; margin: 0; }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    body {
      margin: 0;
      padding: 0 10mm;
      font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
      color: #0f172a;
      background: #ffffff;
    }

    table.page { width: 100%; border-collapse: collapse; }
    table.page td { padding: 0; }
    .spacer { height: 10mm; }

    /* Header */
    .hero {
      padding: 16px 18px;
      border-radius: 12px;
      color: #ffffff;
      background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
    }
    .hero .eyebrow {
      font-size: 8px;
      letter-spacing: 1.5px;
      text-transform: uppercase;
      opacity: 0.8;
    }
    .hero h1 {
      margin: 5px 0 0;
      font-size: 18px;
      line-height: 1.25;
    }

    /* Ringkasan */
    .stats {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 10px 0 16px;
    }
    .stat {
      flex: 1 1 28%;
      min-width: 0;
      padding: 8px 10px;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      background: #f8fafc;
    }
    .stat .label {
      font-size: 7.5px;
      letter-spacing: 0.8px;
      text-transform: uppercase;
      color: #64748b;
    }
    .stat .value {
      margin-top: 3px;
      font-size: 11px;
      font-weight: 700;
      color: #1e293b;
      word-break: break-word;
    }
    .stat .value.cost { color: #059669; }

    /* Hari */
    .day { margin-bottom: 16px; }
    .day-header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 9px;
      padding-bottom: 6px;
      border-bottom: 1.5px solid #e0e7ff;
      page-break-after: avoid;
    }
    .day-badge {
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
      color: #ffffff;
      background: #4f46e5;
    }
    .day-title { font-size: 11px; font-weight: 600; color: #334155; }

    /* Timeline */
    .timeline {
      position: relative;
      padding-left: 2px;
    }
    .timeline::before {
      content: '';
      position: absolute;
      left: 45px;
      top: 6px;
      bottom: 6px;
      width: 1.5px;
      background: #c7d2fe;
    }
    .activity {
      position: relative;
      display: flex;
      align-items: flex-start;
      gap: 7px;
      margin-bottom: 8px;
      page-break-inside: avoid;
    }
    .time {
      width: 34px;
      padding-top: 7px;
      text-align: right;
      font-size: 9px;
      font-weight: 700;
      color: #4f46e5;
    }
    .dot {
      position: relative;
      z-index: 1;
      flex-shrink: 0;
      width: 9px;
      height: 9px;
      margin-top: 8px;
      border: 2px solid #4f46e5;
      border-radius: 50%;
      background: #ffffff;
    }
    .card {
      flex: 1;
      min-width: 0;
      padding: 8px 10px;
      border: 1px solid #e2e8f0;
      border-radius: 9px;
      background: #ffffff;
    }
    .name { font-size: 10.5px; font-weight: 700; color: #0f172a; }
    .note { margin-top: 3px; font-size: 9px; line-height: 1.5; color: #475569; }
    .tags { margin-top: 5px; display: flex; flex-wrap: wrap; gap: 4px; }
    .tag {
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 8px;
      color: #475569;
      background: #f1f5f9;
    }
    .tag.cost { color: #047857; background: #d1fae5; font-weight: 600; }
    .rule {
      margin-top: 5px;
      padding: 5px 8px;
      border-radius: 6px;
      font-size: 8.5px;
      color: #92400e;
      background: #fef3c7;
    }
    .empty { font-size: 9px; color: #94a3b8; }

    /* Peraturan */
    .rules { margin-top: 18px; }
    .rules-badge { background: #e11d48; }
    .rules-list {
      margin: 0;
      padding: 8px 10px 8px 24px;
      border: 1px solid #fecdd3;
      border-radius: 9px;
      background: #fff1f2;
      page-break-inside: avoid;
    }
    .rules-list li {
      margin-bottom: 4px;
      font-size: 9px;
      line-height: 1.55;
      color: #881337;
    }
    .rules-list li:last-child { margin-bottom: 0; }

    /* Tips perjalanan */
    .tips { margin-top: 18px; }
    .tips-badge { background: #d97706; }
    .tips-list {
      margin: 0;
      padding: 8px 10px 8px 24px;
      border: 1px solid #fde68a;
      border-radius: 9px;
      background: #fffbeb;
      page-break-inside: avoid;
    }
    .tips-list li {
      margin-bottom: 4px;
      font-size: 9px;
      line-height: 1.55;
      color: #78350f;
    }
    .tips-list li:last-child { margin-bottom: 0; }

    /* Sejarah tempat */
    .history { margin-top: 18px; }
    .history-badge { background: #7c3aed; }
    .history-item {
      margin-bottom: 8px;
      padding: 8px 10px;
      border: 1px solid #e2e8f0;
      border-left: 3px solid #7c3aed;
      border-radius: 9px;
      background: #faf5ff;
      page-break-inside: avoid;
    }
    .history-place { font-size: 10.5px; font-weight: 700; color: #4c1d95; }
    .history-story { margin-top: 3px; font-size: 9px; line-height: 1.55; color: #475569; }

    /* Footer */
    .footer {
      margin-top: 14px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
      text-align: center;
      font-size: 7.5px;
      color: #94a3b8;
    }
  </style>
</head>
<body>
  <table class="page">
    <thead><tr><td><div class="spacer"></div></td></tr></thead>
    <tfoot><tr><td><div class="spacer"></div></td></tr></tfoot>
    <tbody>
      <tr>
        <td>
          <header class="hero">
            <div class="eyebrow">Travel AI</div>
            <h1>${escapeHtml(title)}</h1>
          </header>

          <section class="stats">
            <div class="stat">
              <div class="label">${escapeHtml(L.budget)}</div>
              <div class="value">${escapeHtml(budget)}</div>
            </div>
            <div class="stat">
              <div class="label">${escapeHtml(L.duration)}</div>
              <div class="value">${escapeHtml(duration)}</div>
            </div>
            <div class="stat">
              <div class="label">${escapeHtml(L.total_cost)}</div>
              <div class="value cost">${escapeHtml(formatCost(totalCost))}</div>
            </div>
          </section>

          ${daysHtml}

          ${rulesHtml}

          ${tipsHtml}

          ${historyHtml}

          <footer class="footer">
            Travel AI · ${escapeHtml(printedAt)} · ${escapeHtml(L.pdf_footer)}
          </footer>
        </td>
      </tr>
    </tbody>
  </table>
</body>
</html>`;
};

export default function ExportActions({
  itinerary,
  onSave,
  isSaving = false,
  isSaved = false,
}) {
  const handleExportPdf = () => {
    console.log('Export PDF dipanggil:', itinerary);

    if (!itinerary) {
      alert('Belum ada itinerary yang bisa diexport.');
      return;
    }

    const printWindow = window.open('', '_blank');

    if (!printWindow) {
      alert('Pop-up diblokir browser. Izinkan pop-up untuk situs ini, lalu coba lagi.');
      return;
    }

    try {
      printWindow.document.open();
      printWindow.document.write(buildPrintHtml(itinerary));
      printWindow.document.close();
      printWindow.focus();

      printWindow.onafterprint = () => printWindow.close();

      setTimeout(() => printWindow.print(), 500);
    } catch (error) {
      console.error('Gagal export PDF:', error);
      printWindow.close();
      alert(`Gagal membuat PDF: ${error.message}`);
    }
  };

  return (
    <div className="flex gap-2 justify-end mt-4 pt-4 border-t border-slate-800">
      <button
        type="button"
        onClick={handleExportPdf}
        className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded-lg border border-slate-700 transition"
      >
        📄 Export PDF
      </button>

      <button
        type="button"
        onClick={onSave}
        disabled={isSaving}
        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg transition disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSaving
          ? '⏳ Menyimpan...'
          : isSaved
            ? '✅ Tersimpan · Lihat Riwayat'
            : '💾 Simpan Itinerary'}
      </button>
    </div>
  );
}