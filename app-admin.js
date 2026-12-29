/**
 * =========================================================================
 * BIMBEL PLATINUM — ADMIN (TAGIHAN, FEE, MURID, KELOMPOK, MASTER, SETTING)
 * =========================================================================
 */

/**
 * =========================================================================
 * 1. HELPER UMUM MASTER CRUD
 * =========================================================================
 */
function deleteMasterRow(sheet, id, label = 'Data') {
  openConfirmModal(
    `Hapus ${label}?`,
    `Data ${label.toLowerCase()} ini akan dihapus permanen dari Spreadsheet.`,
    async () => {
      try {
        await apiPost('deleteRow', { sheet, id, actor: STATE.user.Nama_Tampil });
        await refreshData({ silent: true });
        closeModal();
        renderAppShell();
        showToast(`${label} berhasil dihapus.`);
      } catch (err) {
        showToast(err.message, 'error');
      }
    },
    'Ya, Hapus'
  );
}

async function saveSettingKeys(settingsObj, successMsg = 'Pengaturan berhasil disimpan!') {
  try {
    const updated = await apiPost('saveSettings', { settings: settingsObj, actor: STATE.user.Nama_Tampil });
    if (!STATE.data) STATE.data = {};
    STATE.data.Setting = updated || { ...(STATE.data.Setting || {}), ...settingsObj };
    if (settingsObj.Theme_Color) applyTheme(settingsObj.Theme_Color);
    await refreshData({ silent: true });
    renderAppShell();
    showToast(successMsg);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/**
 * =========================================================================
 * 2. TAGIHAN & NOTA PEMBAYARAN (MULTI-KELOMPOK)
 * =========================================================================
 */
function getFilteredBills() {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const all = calculateStudentBills(ym);
  const q = normKey(STATE.filters.tagihanSearch || '');
  const st = STATE.filters.tagihanStatus || '';

  const filtered = all.filter(b => {
    if (st && b.status !== st) return false;
    if (!q) return true;
    const groupNames = b.groups.map(g => g.Nama_Kelompok).join(' ');
    return normKey(`${b.murid.Nama} ${b.murid.Kelas_Kelompok} ${groupNames} ${b.murid.Nama_Ortu || ''}`).includes(q);
  }).sort((a, b) => {
    const order = { Belum: 0, DP: 1, Lunas: 2 };
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
    return String(a.murid.Nama).localeCompare(String(b.murid.Nama));
  });

  return { ym, all, filtered };
}

function renderTagihanHTML() {
  const { ym, all, filtered } = getFilteredBills();
  const totalTagihan = all.reduce((s, b) => s + b.total, 0);
  const totalMasuk = all.reduce((s, b) => s + b.dibayar, 0);
  const totalSisa = all.reduce((s, b) => s + b.sisa, 0);
  const cntLunas = all.filter(b => b.status === 'Lunas').length;
  const cntDP = all.filter(b => b.status === 'DP').length;
  const cntBelum = all.filter(b => b.status === 'Belum').length;

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-sm">
      <input type="month" value="${esc(ym)}" onchange="STATE.filters.bulan=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold ring-brand" />
      <select onchange="STATE.filters.tagihanStatus=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
        <option value="">Semua Status (${all.length})</option>
        <option value="Belum" ${STATE.filters.tagihanStatus === 'Belum' ? 'selected' : ''}>Belum Bayar (${cntBelum})</option>
        <option value="DP" ${STATE.filters.tagihanStatus === 'DP' ? 'selected' : ''}>DP / Sebagian (${cntDP})</option>
        <option value="Lunas" ${STATE.filters.tagihanStatus === 'Lunas' ? 'selected' : ''}>Lunas (${cntLunas})</option>
      </select>
      <input value="${esc(STATE.filters.tagihanSearch)}" oninput="STATE.filters.tagihanSearch=this.value; renderCurrentTab()" placeholder="Cari murid / kelompok / ortu..." class="px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand" />
      <button onclick="exportTagihanCSV()" class="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5">
        <i data-lucide="download" class="w-3.5 h-3.5"></i> Export CSV
      </button>
    </div>

    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Total Tagihan</p>
        <p class="text-lg sm:text-xl font-extrabold text-slate-900 mt-1 truncate">${formatRp(totalTagihan)}</p>
        <p class="text-[11px] text-slate-500">${esc(formatBulanNama(ym))}</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Sudah Masuk</p>
        <p class="text-lg sm:text-xl font-extrabold text-emerald-700 mt-1 truncate">${formatRp(totalMasuk)}</p>
        <p class="text-[11px] text-slate-500">${cntLunas} murid lunas</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Sisa Piutang</p>
        <p class="text-lg sm:text-xl font-extrabold text-amber-700 mt-1 truncate">${formatRp(totalSisa)}</p>
        <p class="text-[11px] text-slate-500">${cntBelum} belum • ${cntDP} DP</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Rasio Terbayar</p>
        <p class="text-lg sm:text-xl font-extrabold text-brand mt-1">${totalTagihan ? Math.round((totalMasuk / totalTagihan) * 100) : 0}%</p>
        <p class="text-[11px] text-slate-500">${all.length} murid ditagih</p>
      </div>
    </div>

    ${filtered.length === 0 ? `
      <div class="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-400">
        Tidak ada tagihan murid pada filter ini.
      </div>
    ` : `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
        ${filtered.map(b => {
          const m = b.murid;
          const badgeCls = b.status === 'Lunas'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : (b.status === 'DP' ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-amber-50 text-amber-800 border-amber-200');
          const breakdown = [];
          if (b.basePaket > 0) breakdown.push(`Paket Murid ${formatRp(b.basePaket)}`);
          if (b.totalPaketKelompok > 0) breakdown.push(`Paket Klp ${formatRp(b.totalPaketKelompok)}`);
          if (b.totalPerPertemuan > 0) breakdown.push(`${b.jmlTertagih} sesi ${formatRp(b.totalPerPertemuan)}`);
          else if (b.jmlTertagih > 0 && !b.hasPaket) breakdown.push(`${b.jmlTertagih} sesi (Rp0)`);

          return `
            <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <h4 class="text-sm font-extrabold text-slate-900 truncate">${esc(m.Nama)}</h4>
                    <span class="px-2 py-0.5 rounded-lg border text-[10px] font-bold ${badgeCls}">${esc(b.status)}</span>
                  </div>
                  <div class="flex flex-wrap gap-1 mt-1">
                    ${b.groups.length
                      ? b.groups.map(g => `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold ${g.Skema_Biaya_Kelompok === 'Paket Bulanan' ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-600'}">${esc(g.Nama_Kelompok)}${g.Skema_Biaya_Kelompok === 'Paket Bulanan' ? ' (Paket)' : ''}</span>`).join('')
                      : `<span class="text-[11px] text-slate-400">${esc(m.Kelas_Kelompok || 'Belum ada kelompok')}</span>`}
                  </div>
                </div>
                <div class="text-right shrink-0">
                  <p class="text-[10px] font-semibold text-slate-400">Total Tagihan</p>
                  <p class="text-base font-extrabold text-slate-900">${formatRp(b.total)}</p>
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                <span class="text-slate-600 font-medium">${breakdown.length ? esc(breakdown.join(' + ')) : (b.jmlTertagih ? `${b.jmlTertagih} pertemuan` : 'Belum ada sesi tertagih')}</span>
                <span class="font-bold ${b.sisa > 0 ? 'text-amber-700' : 'text-emerald-700'}">
                  Dibayar: ${formatRp(b.dibayar)} • Sisa: ${formatRp(b.sisa)}
                </span>
              </div>

              <div class="flex flex-wrap gap-2">
                <button onclick="openPaymentModal('${esc(m.ID_Murid)}')" class="flex-1 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">
                  Bayar / Edit
                </button>
                <button onclick="openNotaModal('${esc(m.ID_Murid)}')" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1">
                  <i data-lucide="file-text" class="w-3.5 h-3.5"></i> Nota
                </button>
                <button onclick="sendTagihanWA('${esc(m.ID_Murid)}')" class="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center gap-1">
                  <i data-lucide="message-circle" class="w-3.5 h-3.5"></i> WA
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;
}

function openPaymentModal(idMurid) {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const b = calculateStudentBills(ym).find(x => x.murid.ID_Murid === idMurid);
  if (!b) return;
  const p = b.payRecord || {
    ID_Bayar: '',
    Bulan: ym,
    ID_Murid: idMurid,
    Total_Tagihan: b.total,
    Sudah_Dibayar: b.dibayar,
    Tanggal_Bayar: toYMD(new Date()),
    Metode: 'Transfer',
    Catatan: ''
  };

  openModal(`
    <div class="p-6 space-y-4 overflow-y-auto">
      <div class="flex items-start justify-between gap-2">
        <div>
          <h3 class="text-lg font-bold text-slate-900">Pembayaran — ${esc(b.murid.Nama)}</h3>
          <p class="text-xs text-slate-500">Periode ${esc(formatBulanNama(ym))}</p>
        </div>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>

      <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
        <div class="flex justify-between"><span>Total Otomatis Sistem:</span><strong>${formatRp(b.autoTotal)}</strong></div>
        ${b.basePaket > 0 ? `<div class="flex justify-between text-slate-500"><span>• Paket Bulanan Murid</span><span>${formatRp(b.basePaket)}</span></div>` : ''}
        ${b.paketGroups.map(g => `<div class="flex justify-between text-slate-500"><span>• Paket Kelompok ${esc(g.Nama_Kelompok)}</span><span>${formatRp(g.Tarif_Kelompok)}</span></div>`).join('')}
        ${b.totalPerPertemuan > 0 ? `<div class="flex justify-between text-slate-500"><span>• Pertemuan Tertagih (${b.jmlTertagih}x)</span><span>${formatRp(b.totalPerPertemuan)}</span></div>` : ''}
      </div>

      <form id="form-payment" class="space-y-3 text-sm">
        ${b.hasPaket ? `
          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="text-xs font-semibold text-slate-600">Total Tagihan (Override Paket)</label>
              <button type="button" onclick="document.getElementById('form-payment').Total_Tagihan.value=${b.autoTotal}" class="text-[11px] font-bold text-brand hover:underline">Reset Otomatis</button>
            </div>
            <input type="number" name="Total_Tagihan" min="0" value="${Number(b.total)}" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        ` : `<input type="hidden" name="Total_Tagihan" value="${Number(b.total)}" />`}

        <div>
          <div class="flex items-center justify-between mb-1">
            <label class="text-xs font-semibold text-slate-600">Nominal Sudah Dibayar (Rp)</label>
            <div class="flex gap-2">
              <button type="button" onclick="const f=document.getElementById('form-payment'); f.Sudah_Dibayar.value=f.Total_Tagihan.value;" class="text-[11px] font-bold text-emerald-700 hover:underline">Lunas Penuh</button>
              <button type="button" onclick="document.getElementById('form-payment').Sudah_Dibayar.value=0;" class="text-[11px] font-bold text-slate-500 hover:underline">Rp0</button>
            </div>
          </div>
          <input type="number" name="Sudah_Dibayar" min="0" value="${Number(p.Sudah_Dibayar || 0)}" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Tanggal Bayar</label>
            <input type="date" name="Tanggal_Bayar" value="${esc(p.Tanggal_Bayar || toYMD(new Date()))}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Metode</label>
            <select name="Metode" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Transfer', 'Tunai', 'QRIS', 'Lainnya'].map(m => `<option value="${m}" ${p.Metode === m ? 'selected' : ''}>${m}</option>`).join('')}
            </select>
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Catatan</label>
          <input name="Catatan" value="${esc(p.Catatan || '')}" placeholder="Misal: DP tahap 1, diskon saudara..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>

        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">Simpan Pembayaran</button>
        </div>
      </form>
    </div>
  `, 'max-w-md');

  document.getElementById('form-payment').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const tot = Number(fd.Total_Tagihan || 0);
    const byr = Number(fd.Sudah_Dibayar || 0);
    const st = tot === 0 || byr >= tot ? 'Lunas' : (byr > 0 ? 'DP' : 'Belum');

    try {
      await apiPost('upsertRow', {
        sheet: 'Pembayaran',
        data: {
          ID_Bayar: p.ID_Bayar || '',
          Bulan: ym,
          ID_Murid: idMurid,
          Total_Tagihan: tot,
          Sudah_Dibayar: byr,
          Status_Bayar: st,
          Tanggal_Bayar: fd.Tanggal_Bayar || toYMD(new Date()),
          Metode: fd.Metode || 'Transfer',
          Catatan: fd.Catatan || ''
        },
        actor: STATE.user.Nama_Tampil
      });
      await refreshData({ silent: true });
      closeModal();
      renderCurrentTab();
      showToast('Data pembayaran disimpan!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

function buildNotaHTML(b, ym) {
  const st = STATE.data?.Setting || {};
  const namaBimbel = st.Nama_Bimbel || 'BIMBEL PLATINUM';
  const brand = st.Theme_Color || '#1d4ed8';
  const sesiMap = {};
  (STATE.data?.Jadwal_Sesi || []).forEach(s => { sesiMap[s.ID_Sesi] = s; });

  const itemRows = [];
  if (b.basePaket > 0) {
    itemRows.push({ label: `Paket Bulanan — ${b.murid.Program || 'Bimbel'}`, qty: '1 bln', nominal: b.basePaket });
  }
  b.paketGroups.forEach(g => {
    itemRows.push({ label: `Paket Kelompok — ${g.Nama_Kelompok}`, qty: '1 bln', nominal: Number(g.Tarif_Kelompok || 0) });
  });
  b.mAbs
    .filter(a => BILLABLE_STATUSES.includes(a.Status_Absen) && Number(a.Nominal_Tagihan || 0) > 0)
    .sort((x, y) => (x.Tanggal || '').localeCompare(y.Tanggal || ''))
    .forEach(a => {
      const s = sesiMap[a.ID_Sesi];
      itemRows.push({
        label: `${formatShortDate(a.Tanggal)} • ${s ? `${s.Kelas_Kelompok} (${s.Mapel})` : 'Sesi Belajar'} [${a.Status_Absen}]`,
        qty: '1x',
        nominal: Number(a.Nominal_Tagihan || 0)
      });
    });

  if (b.hasPaket && b.total !== b.autoTotal) {
    const diff = b.total - b.autoTotal;
    itemRows.push({ label: 'Penyesuaian / Diskon Admin', qty: '-', nominal: diff });
  }

  const groupLabels = b.groups.map(g => g.Nama_Kelompok).join(', ') || b.murid.Kelas_Kelompok || '-';
  const stColor = b.status === 'Lunas' ? '#047857' : (b.status === 'DP' ? '#0369a1' : '#b45309');

  return `
    <div style="font-family:'Plus Jakarta Sans','Inter',sans-serif; color:#0f172a; background:#ffffff; border:1px solid #e2e8f0; border-radius:16px; padding:24px;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom:3px solid ${esc(brand)}; padding-bottom:14px; margin-bottom:16px; gap:12px;">
        <div style="display:flex; align-items:center; gap:12px;">
          ${renderLogoHTML('w-12 h-12', 'rounded-xl')}
          <div>
            <div style="font-size:19px; font-weight:800; line-height:1.15;">${esc(namaBimbel)}</div>
            ${st.Alamat ? `<div style="font-size:11px; color:#64748b; margin-top:2px;">${esc(st.Alamat)}</div>` : ''}
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:13px; font-weight:800; color:${esc(brand)}; letter-spacing:0.05em;">NOTA TAGIHAN</div>
          <div style="font-size:12px; font-weight:600; color:#475569;">${esc(formatBulanNama(ym))}</div>
          <div style="display:inline-block; margin-top:4px; padding:2px 10px; border-radius:999px; font-size:11px; font-weight:800; border:1.5px solid ${stColor}; color:${stColor};">${esc(b.status.toUpperCase())}</div>
        </div>
      </div>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; font-size:12px; background:#f8fafc; padding:12px 14px; border-radius:10px; margin-bottom:16px; border:1px solid #e2e8f0;">
        <div><span style="color:#64748b;">Nama Murid:</span> <strong>${esc(b.murid.Nama)}</strong></div>
        <div><span style="color:#64748b;">Wali / Ortu:</span> <strong>${esc(b.murid.Nama_Ortu || '-')}</strong></div>
        <div><span style="color:#64748b;">Kelompok:</span> <strong>${esc(groupLabels)}</strong></div>
        <div><span style="color:#64748b;">Tanggal Cetak:</span> <strong>${esc(formatFullDate(toYMD(new Date())))}</strong></div>
      </div>

      <table style="width:100%; border-collapse:collapse; font-size:12px; margin-bottom:16px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="text-align:left; padding:8px 10px; border:1px solid #cbd5e1;">Rincian Layanan</th>
            <th style="text-align:center; padding:8px 10px; border:1px solid #cbd5e1; width:64px;">Qty</th>
            <th style="text-align:right; padding:8px 10px; border:1px solid #cbd5e1; width:120px;">Nominal</th>
          </tr>
        </thead>
        <tbody>
          ${itemRows.length ? itemRows.map(it => `
            <tr>
              <td style="padding:7px 10px; border:1px solid #e2e8f0;">${esc(it.label)}</td>
              <td style="padding:7px 10px; border:1px solid #e2e8f0; text-align:center;">${esc(it.qty)}</td>
              <td style="padding:7px 10px; border:1px solid #e2e8f0; text-align:right; font-weight:600;">${it.nominal < 0 ? '-' + formatRp(Math.abs(it.nominal)) : formatRp(it.nominal)}</td>
            </tr>
          `).join('') : `<tr><td colspan="3" style="padding:14px; text-align:center; color:#94a3b8; border:1px solid #e2e8f0;">Belum ada rincian sesi tertagih bulan ini.</td></tr>`}
        </tbody>
      </table>

      <div style="display:flex; justify-content:space-between; align-items:flex-end; gap:16px; flex-wrap:wrap;">
        <div style="font-size:11px; color:#475569; line-height:1.5;">
          ${(st.Nama_Bank || st.No_Rekening) ? `
            <div style="font-weight:800; color:#0f172a; margin-bottom:2px;">Informasi Pembayaran:</div>
            <div>${esc(st.Nama_Bank || '')} ${st.No_Rekening ? `<strong>${esc(st.No_Rekening)}</strong>` : ''}</div>
            ${st.Atas_Nama ? `<div>a.n. ${esc(st.Atas_Nama)}</div>` : ''}
          ` : `<div>Terima kasih atas kepercayaan Anda.</div>`}
        </div>
        <div style="min-width:220px; font-size:12px; space-y:4px;">
          <div style="display:flex; justify-content:space-between; padding:3px 0;"><span>Total Tagihan</span><strong>${formatRp(b.total)}</strong></div>
          <div style="display:flex; justify-content:space-between; padding:3px 0; color:#047857;"><span>Sudah Dibayar</span><strong>${formatRp(b.dibayar)}</strong></div>
          <div style="display:flex; justify-content:space-between; padding:6px 0 0; margin-top:4px; border-top:2px solid #0f172a; font-size:14px;"><span>Sisa Tagihan</span><strong style="color:${b.sisa > 0 ? '#b45309' : '#047857'};">${formatRp(b.sisa)}</strong></div>
        </div>
      </div>
    </div>
  `;
}

function openNotaModal(idMurid) {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const b = calculateStudentBills(ym).find(x => x.murid.ID_Murid === idMurid);
  if (!b) return;
  window.__activeNota = { b, ym };

  openModal(`
    <div class="p-5 overflow-y-auto space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">Preview Nota Tagihan</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <div class="overflow-x-auto">${buildNotaHTML(b, ym)}</div>
      <div class="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">
        <button onclick="exportActiveNotaPNG()" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold flex items-center gap-1.5"><i data-lucide="image" class="w-3.5 h-3.5"></i> PNG</button>
        <button onclick="exportActiveNotaPDF()" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold flex items-center gap-1.5"><i data-lucide="file-text" class="w-3.5 h-3.5"></i> PDF</button>
        <button onclick="copyText(buildTagihanWAText(window.__activeNota.b, window.__activeNota.ym), 'Pesan WA tagihan disalin!')" class="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">Salin WA</button>
        <button onclick="sendTagihanWA('${esc(idMurid)}')" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"><i data-lucide="message-circle" class="w-3.5 h-3.5"></i> Kirim WA</button>
      </div>
    </div>
  `, 'max-w-3xl');
}

async function exportActiveNotaPNG() {
  const act = window.__activeNota;
  if (!act) return;
  try {
    showLoading(true, 'Menyiapkan gambar nota...');
    const canvas = await renderOffscreenToCanvas(buildNotaHTML(act.b, act.ym), 780);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `Nota_${act.b.murid.Nama.replace(/\s+/g, '_')}_${act.ym}.png`;
    a.click();
    showToast('Gambar nota PNG diunduh!');
  } catch (e) {
    showToast(e.message, 'error');
  } finally {
    showLoading(false);
  }
}

async function exportActiveNotaPDF() {
  const act = window.__activeNota;
  if (!act) return;
  try {
    showLoading(true, 'Menyiapkan PDF nota...');
    const canvas = await renderOffscreenToCanvas(buildNotaHTML(act.b, act.ym), 780);
    exportCanvasToPDF(canvas, `Nota_${act.b.murid.Nama.replace(/\s+/g, '_')}_${act.ym}.pdf`, { orientation: 'portrait', margin: 10 });
    showToast('PDF nota diunduh!');
  } catch (e) {
    showToast(e.message, 'error');
  } finally {
    showLoading(false);
  }
}

function buildTagihanWAText(b, ym) {
  const st = STATE.data?.Setting || {};
  const kelompokStr = b.groups.map(g => g.Nama_Kelompok).join(', ') || b.murid.Kelas_Kelompok || '-';
  const tpl = String(st.Template_WA_Tagihan || '').trim();
  const vars = {
    nama: b.murid.Nama || '',
    ortu: b.murid.Nama_Ortu || 'Bapak/Ibu',
    kelompok: kelompokStr,
    bulan: formatBulanNama(ym),
    total: formatRp(b.total),
    dibayar: formatRp(b.dibayar),
    sisa: formatRp(b.sisa),
    status: b.status,
    bimbel: st.Nama_Bimbel || 'Bimbel Platinum',
    bank: st.Nama_Bank || '-',
    rekening: st.No_Rekening || '-',
    atas_nama: st.Atas_Nama || '-'
  };

  if (tpl) {
    return tpl.replace(/\{([a-z_]+)\}/gi, (m, k) => vars[k.toLowerCase()] !== undefined ? vars[k.toLowerCase()] : m);
  }

  const bankLine = (st.Nama_Bank || st.No_Rekening)
    ? `\nPembayaran dapat ditransfer ke:\n${st.Nama_Bank || ''} *${st.No_Rekening || ''}*\na.n. ${st.Atas_Nama || '-'}\n`
    : '\n';

  return `Assalamu'alaikum / Halo *${vars.ortu}*,\n\nBerikut rincian tagihan belajar *${vars.nama}* (${vars.kelompok}) di *${vars.bimbel}* periode *${vars.bulan}*:\n• Total Tagihan: *${vars.total}*\n• Sudah Dibayar: ${vars.dibayar}\n• Sisa Tagihan: *${vars.sisa}*\n• Status: *${vars.status}*\n${bankLine}\nTerima kasih 🙏`;
}

function sendTagihanWA(idMurid) {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const b = calculateStudentBills(ym).find(x => x.murid.ID_Murid === idMurid);
  if (!b) return;
  const msg = buildTagihanWAText(b, ym);
  const waNum = formatWaNumber(b.murid.No_WA);
  if (!waNum) {
    copyText(msg, 'No. WA belum diisi — teks tagihan sudah disalin.');
    return;
  }
  window.open(`https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`, '_blank');
}

function exportTagihanCSV() {
  const { ym, filtered } = getFilteredBills();
  if (!filtered.length) return showToast('Tidak ada data tagihan.', 'warning');
  const headers = ['Nama Murid', 'Kelompok', 'Skema Murid', 'Jml Sesi', 'Total Tagihan', 'Sudah Dibayar', 'Sisa', 'Status'];
  const rows = filtered.map(b => [
    b.murid.Nama,
    b.groups.map(g => g.Nama_Kelompok).join('; ') || b.murid.Kelas_Kelompok,
    b.murid.Skema_Biaya,
    b.jmlTertagih,
    b.total,
    b.dibayar,
    b.sisa,
    b.status
  ]);
  exportCSV(`Tagihan_${ym}.csv`, headers, rows);
}

/**
 * =========================================================================
 * 3. FEE PENGAJAR (TABEL PLATINUM + OVERRIDE SESI + BARIS MANUAL)
 * =========================================================================
 */
function buildPlatinumFeeCardHTML(item, ym, { forExport = false } = {}) {
  const namaBimbel = STATE.data?.Setting?.Nama_Bimbel || 'BIMBEL PLATINUM';
  const rows = item.platinumRows || [];

  const bodyRows = rows.length
    ? rows.map((r, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${esc(r.kelas)}</td>
        <td>${esc(r.mapel || '-')}</td>
        <td style="text-align:center;">${r.jmlSiswa === '' || r.jmlSiswa === undefined ? '-' : esc(r.jmlSiswa)}</td>
        <td style="text-align:center;">${esc(r.jmlPertemuan)}</td>
        <td style="text-align:right;">${formatRp(r.fee)}</td>
        <td style="text-align:right; font-weight:700;">${formatRp(r.total)}</td>
      </tr>
    `).join('')
    : `<tr><td colspan="7" style="text-align:center; color:#64748b; padding:16px;">Belum ada sesi selesai maupun baris manual bulan ini.</td></tr>`;

  return `
    <div style="font-family:'Inter','Plus Jakarta Sans',sans-serif; color:#0f172a; background:#ffffff;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:10px;">
        <div style="display:flex; align-items:center; gap:10px;">
          ${forExport ? renderLogoHTML('w-10 h-10', 'rounded-lg') : ''}
          <div>
            <div style="font-size:${forExport ? '16px' : '14px'}; font-weight:800;">REKAP FEE PENGAJAR — ${esc(namaBimbel.toUpperCase())}</div>
            <div style="font-size:12px; font-weight:600; color:#475569;">Nama Tentor: <strong style="color:#0f172a;">${esc(item.pengajar.Nama)}</strong> • Bulan: <strong style="color:#0f172a;">${esc(formatBulanNama(ym))}</strong></div>
          </div>
        </div>
        ${forExport ? `<div style="font-size:11px; color:#64748b;">Dicetak: ${esc(formatFullDate(toYMD(new Date())))}</div>` : ''}
      </div>

      <table class="platinum-fee-table">
        <thead>
          <tr>
            <th style="width:38px;">No</th>
            <th>Kelas / Kelompok</th>
            <th>Mapel</th>
            <th style="width:82px;">Jml Siswa</th>
            <th style="width:94px;">Jml Pert.</th>
            <th style="width:110px;">Fee / Pert.</th>
            <th style="width:120px;">Total</th>
          </tr>
        </thead>
        <tbody>${bodyRows}</tbody>
        <tfoot>
          <tr>
            <td colspan="4" style="text-align:right;">TOTAL</td>
            <td style="text-align:center;">${item.totalPertemuan}</td>
            <td></td>
            <td style="text-align:right;">${formatRp(item.totalFee)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  `;
}

function renderFeeHTML() {
  const isAdmin = STATE.user?.Role === 'Admin';
  if (!isAdmin && !STATE.user.ID_Pengajar) {
    return `<div class="bg-amber-50 border border-amber-300 rounded-2xl p-6 text-sm text-amber-900 font-semibold">
      Akun Anda belum ditautkan ke data Pengajar. Hubungi Admin untuk menautkan akun ini.
    </div>`;
  }

  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const pgjFilter = isAdmin ? (STATE.filters.feePengajar || '') : STATE.user.ID_Pengajar;
  const mode = STATE.filters.feeMode || 'platinum';
  const feeList = getTeacherFeeData(ym, pgjFilter);
  const grandPert = feeList.reduce((s, x) => s + x.totalPertemuan, 0);
  const grandFee = feeList.reduce((s, x) => s + x.totalFee, 0);

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2.5">
        <input type="month" value="${esc(ym)}" onchange="STATE.filters.bulan=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold ring-brand" />
        ${isAdmin ? `
          <select onchange="STATE.filters.feePengajar=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
            <option value="">Semua Pengajar</option>
            ${(STATE.data?.Pengajar || []).map(p => `<option value="${esc(p.ID_Pengajar)}" ${STATE.filters.feePengajar === p.ID_Pengajar ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
          </select>
        ` : ''}
        <div class="flex rounded-xl border border-slate-300 overflow-hidden text-xs font-bold">
          <button onclick="STATE.filters.feeMode='platinum'; renderCurrentTab()" class="px-3 py-2 ${mode === 'platinum' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}">Tabel Platinum</button>
          <button onclick="STATE.filters.feeMode='detail'; renderCurrentTab()" class="px-3 py-2 ${mode === 'detail' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}">Rincian Sesi</button>
        </div>
      </div>

      <div class="flex items-center gap-3 text-xs font-bold">
        <span class="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">${grandPert} Pertemuan</span>
        <span class="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700">Total: ${formatRp(grandFee)}</span>
      </div>
    </div>

    ${feeList.length === 0 ? `<div class="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-400">Belum ada data pengajar.</div>` : `
      <div class="space-y-4">
        ${feeList.map(item => {
          const p = item.pengajar;
          const bg = p.Warna_Hex || '#cbd5e1';
          return `
            <div class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2.5 pb-2 border-b border-slate-100">
                <div class="flex items-center gap-2.5">
                  <div class="w-4 h-8 rounded-md border border-black/10" style="background:${esc(bg)}"></div>
                  <div>
                    <h4 class="text-sm font-extrabold text-slate-900">${esc(p.Nama)}</h4>
                    <p class="text-[11px] text-slate-500">${item.totalPertemuan} pertemuan • <strong class="text-emerald-700">${formatRp(item.totalFee)}</strong></p>
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  ${isAdmin ? `
                    <button onclick="openManualFeeModal('${esc(p.ID_Pengajar)}')" class="px-3 py-1.5 rounded-xl bg-brand-soft text-brand text-[11px] font-bold">+ Baris Manual</button>
                  ` : ''}
                  <button onclick="exportTeacherFeePNG('${esc(p.ID_Pengajar)}')" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold">PNG</button>
                  <button onclick="exportTeacherFeePDF('${esc(p.ID_Pengajar)}')" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold">PDF</button>
                  <button onclick="copyTeacherFeeWA('${esc(p.ID_Pengajar)}')" class="px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">WA</button>
                </div>
              </div>

              ${mode === 'platinum' ? `
                <div class="overflow-x-auto">${buildPlatinumFeeCardHTML(item, ym, { forExport: false })}</div>
                ${isAdmin && item.manualRows.length > 0 ? `
                  <div class="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5">
                    <p class="text-[11px] font-bold text-slate-600">Daftar Baris Manual / Bonus Bulan Ini:</p>
                    ${item.manualRows.map(mr => `
                      <div class="flex flex-wrap items-center justify-between gap-2 text-xs bg-white px-3 py-1.5 rounded-lg border border-slate-200">
                        <span><strong>${esc(mr.kelas)}</strong> ${mr.mapel ? `• ${esc(mr.mapel)}` : ''} (${mr.jmlPertemuan}x @ ${formatRp(mr.fee)})</span>
                        <div class="flex items-center gap-2">
                          <span class="font-bold text-emerald-700">${formatRp(Number(mr.jmlPertemuan || 1) * Number(mr.fee || 0))}</span>
                          <button onclick="openManualFeeModal('${esc(p.ID_Pengajar)}', '${esc(mr.id)}')" class="text-brand font-bold hover:underline">Edit</button>
                          <button onclick="deleteManualFeeRow('${esc(mr.id)}')" class="text-rose-600 font-bold hover:underline">Hapus</button>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              ` : `
                <div class="overflow-x-auto">
                  <table class="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr class="border-b border-slate-200 text-slate-500">
                        <th class="py-2 pr-2 font-bold">Tanggal</th>
                        <th class="py-2 px-2 font-bold">Kelas / Mapel</th>
                        <th class="py-2 px-2 font-bold text-center">Siswa</th>
                        <th class="py-2 px-2 font-bold text-right">Fee</th>
                        ${isAdmin ? `<th class="py-2 pl-2 font-bold text-right">Aksi</th>` : ''}
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                      ${item.details.length === 0 ? `<tr><td colspan="${isAdmin ? 5 : 4}" class="py-4 text-center text-slate-400">Belum ada sesi selesai.</td></tr>`
                        : item.details.map(d => `
                          <tr class="hover:bg-slate-50">
                            <td class="py-2 pr-2 whitespace-nowrap font-semibold">${esc(formatShortDate(d.sesi.Tanggal))}<div class="text-[10px] text-slate-400">${esc(d.sesi.Jam_Mulai)}–${esc(d.sesi.Jam_Selesai)}</div></td>
                            <td class="py-2 px-2">
                              <div class="font-bold text-slate-900">${esc(d.sesi.Kelas_Kelompok)} • ${esc(d.calc.mapelLabel)}</div>
                              <div class="text-[10px] text-slate-500">${esc(d.sesi.Kategori)}${d.calc.isOverride ? ' • <span class="text-amber-700 font-bold">Override</span>' : ''}</div>
                            </td>
                            <td class="py-2 px-2 text-center" title="${esc((d.calc.siswaNames || []).join(', '))}">${d.calc.displaySiswa === '' ? '-' : esc(d.calc.displaySiswa)}</td>
                            <td class="py-2 px-2 text-right font-extrabold text-emerald-700">${formatRp(d.calc.fee)}</td>
                            ${isAdmin ? `<td class="py-2 pl-2 text-right"><button onclick="openSessionFeeOverrideModal('${esc(d.sesi.ID_Sesi)}')" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-[11px]">Edit</button></td>` : ''}
                          </tr>
                        `).join('')}
                    </tbody>
                  </table>
                </div>
              `}
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;
}

function openSessionFeeOverrideModal(idSesi) {
  const sesi = (STATE.data?.Jadwal_Sesi || []).find(s => s.ID_Sesi === idSesi);
  if (!sesi) return;
  const overrides = getSessionFeeOverridesMap();
  const ov = overrides[idSesi] || {};
  const calc = calculateSessionFee(sesi);

  openModal(`
    <div class="p-6 space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-lg font-bold text-slate-900">Override Fee Sesi</h3>
          <p class="text-xs text-slate-500">${esc(sesi.Kelas_Kelompok)} • ${esc(formatShortDate(sesi.Tanggal))}</p>
        </div>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-fee-ov" class="space-y-3 text-sm">
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Fee Pengajar (Rp)</label>
          <input type="number" name="fee" min="0" value="${Number(ov.fee !== undefined ? ov.fee : calc.fee)}" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Label Mapel (opsional)</label>
          <input name="mapel" value="${esc(ov.mapel !== undefined ? ov.mapel : sesi.Mapel)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Tampilan Jml Siswa (kosongkan = strip)</label>
          <input name="siswa" value="${esc(ov.siswa !== undefined ? ov.siswa : calc.displaySiswa)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div class="flex items-center justify-between pt-3 border-t border-slate-100">
          ${overrides[idSesi] ? `<button type="button" onclick="clearSessionFeeOverride('${esc(idSesi)}')" class="text-xs font-bold text-rose-600">Reset Otomatis</button>` : '<span></span>'}
          <div class="flex gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-brand text-white text-xs font-bold">Simpan</button>
          </div>
        </div>
      </form>
    </div>
  `, 'max-w-md');

  document.getElementById('form-fee-ov').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const map = getSessionFeeOverridesMap();
    map[idSesi] = { fee: Number(fd.fee || 0), mapel: fd.mapel.trim(), siswa: fd.siswa.trim() };
    closeModal();
    await saveSettingKeys({ Session_Fee_Overrides: JSON.stringify(map) }, 'Override fee sesi disimpan!');
  };
}

async function clearSessionFeeOverride(idSesi) {
  const map = getSessionFeeOverridesMap();
  delete map[idSesi];
  closeModal();
  await saveSettingKeys({ Session_Fee_Overrides: JSON.stringify(map) }, 'Fee sesi dikembalikan ke perhitungan otomatis.');
}

function openManualFeeModal(idPengajar, rowId = '') {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const list = getManualFeeRows();
  const ex = rowId ? list.find(r => r.id === rowId) : null;
  const r = ex || { id: '', bulan: ym, idPengajar, kelas: '', mapel: '', jmlSiswa: '', jmlPertemuan: 1, fee: 50000 };

  openModal(`
    <div class="p-6 space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">${ex ? 'Edit Baris Fee Manual' : 'Tambah Baris Fee Manual'}</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-manual-fee" class="space-y-3 text-sm">
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Kelas / Keterangan</label>
          <input name="kelas" value="${esc(r.kelas)}" required placeholder="Misal: Kelas Tambahan / Bonus Ujian" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Mapel (opsional)</label>
            <input name="mapel" value="${esc(r.mapel || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Jml Siswa (opsional)</label>
            <input name="jmlSiswa" value="${esc(r.jmlSiswa ?? '')}" placeholder="-" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Jml Pertemuan</label>
            <input type="number" name="jmlPertemuan" min="1" value="${Number(r.jmlPertemuan || 1)}" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Fee / Pertemuan (Rp)</label>
            <input type="number" name="fee" min="0" value="${Number(r.fee || 0)}" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
          <button type="submit" class="px-4 py-2 rounded-xl bg-brand text-white text-xs font-bold">Simpan</button>
        </div>
      </form>
    </div>
  `, 'max-w-md');

  document.getElementById('form-manual-fee').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const next = [...getManualFeeRows()];
    const obj = {
      id: ex ? ex.id : generateId('MF'),
      bulan: ym,
      idPengajar,
      kelas: fd.kelas.trim(),
      mapel: fd.mapel.trim(),
      jmlSiswa: fd.jmlSiswa.trim(),
      jmlPertemuan: Number(fd.jmlPertemuan || 1),
      fee: Number(fd.fee || 0)
    };
    const idx = next.findIndex(x => x.id === obj.id);
    if (idx >= 0) next[idx] = obj;
    else next.push(obj);
    closeModal();
    await saveSettingKeys({ Manual_Fee_Rows: JSON.stringify(next) }, 'Baris fee manual disimpan!');
  };
}

function deleteManualFeeRow(rowId) {
  openConfirmModal('Hapus Baris Manual?', 'Baris fee manual ini akan dihapus dari rekap bulan ini.', async () => {
    const next = getManualFeeRows().filter(x => x.id !== rowId);
    await saveSettingKeys({ Manual_Fee_Rows: JSON.stringify(next) }, 'Baris fee manual dihapus.');
  });
}

async function exportTeacherFeePNG(idPengajar) {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const item = getTeacherFeeData(ym, idPengajar)[0];
  if (!item) return;
  try {
    showLoading(true, 'Menyiapkan gambar fee...');
    const canvas = await renderOffscreenToCanvas(buildPlatinumFeeCardHTML(item, ym, { forExport: true }), 820);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `Fee_${item.pengajar.Nama.replace(/\s+/g, '_')}_${ym}.png`;
    a.click();
    showToast('Gambar rekap fee diunduh!');
  } catch (e) { showToast(e.message, 'error'); }
  finally { showLoading(false); }
}

async function exportTeacherFeePDF(idPengajar) {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const item = getTeacherFeeData(ym, idPengajar)[0];
  if (!item) return;
  try {
    showLoading(true, 'Menyiapkan PDF fee...');
    const canvas = await renderOffscreenToCanvas(buildPlatinumFeeCardHTML(item, ym, { forExport: true }), 820);
    exportCanvasToPDF(canvas, `Fee_${item.pengajar.Nama.replace(/\s+/g, '_')}_${ym}.pdf`, { orientation: 'portrait', margin: 10 });
    showToast('PDF rekap fee diunduh!');
  } catch (e) { showToast(e.message, 'error'); }
  finally { showLoading(false); }
}

function copyTeacherFeeWA(idPengajar) {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const item = getTeacherFeeData(ym, idPengajar)[0];
  if (!item) return;
  const namaBimbel = STATE.data?.Setting?.Nama_Bimbel || 'Bimbel Platinum';
  const lines = [`*REKAP FEE — ${namaBimbel.toUpperCase()}*`, `Pengajar: *${item.pengajar.Nama}*`, `Bulan: ${formatBulanNama(ym)}`, ''];
  item.platinumRows.forEach((r, i) => {
    lines.push(`${i + 1}. ${r.kelas} (${r.mapel || '-'}) — ${r.jmlPertemuan}x @ ${formatRp(r.fee)} = *${formatRp(r.total)}*`);
  });
  lines.push('', `Total Pertemuan: *${item.totalPertemuan}*`, `Total Fee: *${formatRp(item.totalFee)}*`);
  copyText(lines.join('\n'), 'Rekap fee WhatsApp disalin!');
}

/**
 * =========================================================================
 * 4. DATA MURID (AUTO TARIF PROGRAM + CHECKLIST MULTI-KELOMPOK)
 * =========================================================================
 */
function renderMuridHTML() {
  const programs = getProgramNames();
  const q = normKey(STATE.filters.muridSearch || '');
  const list = (STATE.data?.Murid || []).filter(m => {
    if (STATE.filters.muridStatus && m.Status !== STATE.filters.muridStatus) return false;
    if (STATE.filters.muridProgram && normKey(m.Program) !== normKey(STATE.filters.muridProgram)) return false;
    if (!q) return true;
    const grps = getKelompokOfMurid(m.ID_Murid).map(g => g.Nama_Kelompok).join(' ');
    return normKey(`${m.Nama} ${m.Jenjang} ${m.Kelas_Kelompok} ${grps} ${m.Nama_Ortu} ${m.No_WA}`).includes(q);
  }).sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 min-w-[220px]">
        <input value="${esc(STATE.filters.muridSearch)}" oninput="STATE.filters.muridSearch=this.value; renderCurrentTab()" placeholder="Cari nama / kelompok / ortu..." class="px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand" />
        <select onchange="STATE.filters.muridProgram=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Program</option>
          ${programs.map(p => `<option value="${esc(p)}" ${STATE.filters.muridProgram === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
        </select>
        <select onchange="STATE.filters.muridStatus=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Status</option>
          <option value="Aktif" ${STATE.filters.muridStatus === 'Aktif' ? 'selected' : ''}>Aktif</option>
          <option value="Nonaktif" ${STATE.filters.muridStatus === 'Nonaktif' ? 'selected' : ''}>Nonaktif</option>
        </select>
      </div>
      <div class="flex gap-2 shrink-0">
        <button onclick="exportMuridCSV()" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">CSV</button>
        <button onclick="openMuridModal()" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold flex items-center gap-1.5">
          <i data-lucide="user-plus" class="w-3.5 h-3.5"></i> Tambah Murid
        </button>
      </div>
    </div>

    <p class="text-xs text-slate-500 px-1 font-semibold">Menampilkan ${list.length} murid</p>

    ${list.length === 0 ? `<div class="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-400">Belum ada data murid sesuai filter.</div>` : `
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        ${list.map(m => {
          const grps = getKelompokOfMurid(m.ID_Murid);
          const prg = getProgramByName(m.Program);
          const needComplete = String(m.Preferensi_Waktu || '').toUpperCase().includes('PERLU DILENGKAPI') || (m.Skema_Biaya === 'Per Pertemuan' && Number(m.Tarif_Default || 0) === 0);
          return `
            <div class="bg-white rounded-2xl border ${needComplete ? 'border-amber-300' : 'border-slate-200'} p-4 shadow-xs flex flex-col justify-between gap-3">
              <div class="space-y-1.5">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <h4 class="text-sm font-extrabold text-slate-900 truncate">${esc(m.Nama)}</h4>
                    <p class="text-[11px] text-slate-500 font-semibold">${esc(m.Jenjang || '-')} • ${esc(m.Tipe_Kelas || 'Offline')}</p>
                  </div>
                  <span class="px-2 py-0.5 rounded-lg text-[10px] font-bold shrink-0 ${m.Status === 'Aktif' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${esc(m.Status || 'Aktif')}</span>
                </div>

                <div class="flex flex-wrap gap-1 pt-0.5">
                  <span class="px-1.5 py-0.5 rounded text-[10px] font-bold text-white" style="background:${esc(prg?.color || '#475569')}">${esc(m.Program || '-')}</span>
                  ${grps.length
                    ? grps.map(g => `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">${esc(g.Nama_Kelompok)}</span>`).join('')
                    : `<span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800">Belum masuk kelompok</span>`}
                </div>

                <p class="text-xs font-bold text-slate-800">
                  ${esc(m.Skema_Biaya || 'Per Pertemuan')} • <span class="text-emerald-700">${formatRp(m.Tarif_Default)}</span>
                </p>
                ${m.Nama_Ortu || m.No_WA ? `<p class="text-[11px] text-slate-500 truncate">Ortu: ${esc(m.Nama_Ortu || '-')} ${m.No_WA ? `• ${esc(m.No_WA)}` : ''}</p>` : ''}
                ${needComplete ? `<p class="text-[11px] font-bold text-amber-700">⚠ Perlu dilengkapi tarif / kontak</p>` : ''}
              </div>

              <div class="flex gap-2">
                <button onclick="openMuridModal('${esc(m.ID_Murid)}')" class="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800">Edit & Kelompok</button>
                ${m.No_WA ? `<a href="https://wa.me/${formatWaNumber(m.No_WA)}" target="_blank" class="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">WA</a>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;
}

function syncMuridProgramDefaults(progName) {
  const f = document.getElementById('form-murid');
  if (!f || f.ID_Murid.value) return;
  const p = getProgramByName(progName);
  if (p) {
    if (p.defaultTipe) f.Tipe_Kelas.value = p.defaultTipe;
    if (p.defaultSkema) f.Skema_Biaya.value = p.defaultSkema;
    if (p.defaultTarifMurid !== undefined && p.defaultTarifMurid !== '') {
      f.Tarif_Default.value = Number(p.defaultTarifMurid);
    }
  }
}

function openMuridModal(id = '') {
  const programs = getProgramConfigList();
  const defPrg = programs[0] || { name: 'Reguler SD', defaultTipe: 'Offline', defaultSkema: 'Per Pertemuan', defaultTarifMurid: 35000 };
  const ex = (STATE.data?.Murid || []).find(m => m.ID_Murid === id);
  const m = ex || {
    ID_Murid: '', Nama: '', Jenjang: '', Kelas_Kelompok: '', Program: defPrg.name,
    Tipe_Kelas: defPrg.defaultTipe || 'Offline', Skema_Biaya: defPrg.defaultSkema || 'Per Pertemuan',
    Tarif_Default: (defPrg.defaultTarifMurid !== undefined && defPrg.defaultTarifMurid !== '') ? Number(defPrg.defaultTarifMurid) : 35000,
    Nama_Ortu: '', No_WA: '', Preferensi_Waktu: '', Status: 'Aktif', Catatan: ''
  };

  const allKelompok = getKelompokList().filter(k => k.Status !== 'Nonaktif');
  const memberSet = new Set(ex ? getKelompokOfMurid(ex.ID_Murid).map(k => k.ID_Kelompok) : []);

  openModal(`
    <div class="p-6 overflow-y-auto space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">${ex ? 'Edit Murid' : 'Tambah Murid Baru'}</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-murid" class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
        <input type="hidden" name="ID_Murid" value="${esc(m.ID_Murid)}" />
        <div class="sm:col-span-2">
          <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Lengkap Murid</label>
          <input name="Nama" value="${esc(m.Nama)}" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Jenjang / Kelas Sekolah</label>
          <input name="Jenjang" value="${esc(m.Jenjang)}" placeholder="6 SD, 9 SMP, 12 SMA..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Program Utama</label>
          <select name="Program" onchange="syncMuridProgramDefaults(this.value)" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            ${Array.from(new Set([...programs.map(p => p.name), m.Program].filter(Boolean))).map(nm => `<option value="${esc(nm)}" ${m.Program === nm ? 'selected' : ''}>${esc(nm)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Tipe Kelas</label>
          <select name="Tipe_Kelas" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            ${['Offline', 'Online', 'Hybrid'].map(t => `<option value="${t}" ${m.Tipe_Kelas === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Skema Biaya Murid</label>
          <select name="Skema_Biaya" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            ${['Per Pertemuan', 'Paket Bulanan'].map(s => `<option value="${s}" ${m.Skema_Biaya === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-emerald-700 mb-1">Tarif Default Murid (Rp)</label>
          <input type="number" name="Tarif_Default" min="0" value="${Number(m.Tarif_Default || 0)}" required class="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50/40 ring-brand" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Status</label>
          <select name="Status" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            ${['Aktif', 'Nonaktif'].map(s => `<option value="${s}" ${m.Status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>

        <div class="sm:col-span-2 p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2">
          <div>
            <p class="text-xs font-extrabold text-indigo-900">Kelompok Belajar (Bisa Centang Lebih dari 1)</p>
            <p class="text-[11px] text-indigo-700">Contoh: centang <b>6 SD A</b> sekaligus <b>TKA SD</b> agar murid otomatis muncul di absensi kedua kelas.</p>
          </div>
          ${allKelompok.length === 0 ? `<p class="text-xs text-slate-500">Belum ada kelompok belajar. Buat dulu di menu Kelompok Belajar.</p>` : `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
              ${allKelompok.map(k => `
                <label class="flex items-center gap-2 p-2 rounded-lg bg-white border border-indigo-100 hover:border-indigo-300 cursor-pointer text-xs">
                  <input type="checkbox" name="kelompok_cb" value="${esc(k.ID_Kelompok)}" ${memberSet.has(k.ID_Kelompok) ? 'checked' : ''} class="w-4 h-4 rounded accent-[var(--brand)] shrink-0" />
                  <span class="min-w-0">
                    <span class="font-bold text-slate-900 block truncate">${esc(k.Nama_Kelompok)}</span>
                    <span class="text-[10px] text-slate-500">${esc(k.Program)}${k.Skema_Biaya_Kelompok !== 'Ikut Murid' ? ` • ${esc(k.Skema_Biaya_Kelompok)}` : ''}</span>
                  </span>
                </label>
              `).join('')}
            </div>
          `}
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Kelas Utama (Teks)</label>
          <input name="Kelas_Kelompok" value="${esc(m.Kelas_Kelompok)}" placeholder="Otomatis dari kelompok yg dicentang" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Ortu / Wali</label>
          <input name="Nama_Ortu" value="${esc(m.Nama_Ortu)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">No. WA Ortu</label>
          <input name="No_WA" value="${esc(m.No_WA)}" placeholder="08..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Preferensi Waktu</label>
          <input name="Preferensi_Waktu" value="${esc(m.Preferensi_Waktu)}" placeholder="Sore / Malam" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div class="sm:col-span-2">
          <label class="block text-xs font-semibold text-slate-600 mb-1">Catatan</label>
          <input name="Catatan" value="${esc(m.Catatan)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>

        <div class="sm:col-span-2 flex items-center justify-between pt-3 border-t border-slate-100">
          ${ex ? `<button type="button" onclick="deleteMasterRow('Murid', '${esc(m.ID_Murid)}', 'Murid')" class="text-xs font-bold text-rose-600">Hapus</button>` : '<span></span>'}
          <div class="flex gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">Simpan Murid</button>
          </div>
        </div>
      </form>
    </div>
  `, 'max-w-2xl');

  document.getElementById('form-murid').onsubmit = async (e) => {
    e.preventDefault();
    const checkedIds = Array.from(e.target.querySelectorAll('input[name="kelompok_cb"]:checked')).map(el => el.value);
    const fd = Object.fromEntries(new FormData(e.target).entries());
    delete fd.kelompok_cb;

    const firstChecked = checkedIds.length ? getKelompokById(checkedIds[0]) : null;
    if (!fd.Kelas_Kelompok.trim() && firstChecked) fd.Kelas_Kelompok = firstChecked.Nama_Kelompok;

    try {
      showLoading(true, 'Menyimpan data murid & kelompok...');
      const saved = await apiPost('upsertRow', { sheet: 'Murid', data: fd, actor: STATE.user.Nama_Tampil }, { silent: true });
      const savedId = saved?.ID_Murid || fd.ID_Murid;
      if (savedId && (ex || checkedIds.length > 0)) {
        const matchPrimary = checkedIds.find(cid => normKey(getKelompokById(cid)?.Nama_Kelompok) === normKey(fd.Kelas_Kelompok));
        await apiPost('setMuridKelompok', {
          idMurid: savedId,
          kelompokIds: checkedIds,
          primaryKelompokId: matchPrimary || checkedIds[0] || '',
          actor: STATE.user.Nama_Tampil
        }, { silent: true });
      }
      await refreshData({ silent: true });
      closeModal();
      renderAppShell();
      showToast('Data murid & keanggotaan kelompok tersimpan!');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      showLoading(false);
    }
  };
}

function exportMuridCSV() {
  const list = STATE.data?.Murid || [];
  if (!list.length) return showToast('Belum ada data murid.', 'warning');
  const headers = ['Nama', 'Jenjang', 'Program', 'Kelompok', 'Skema Biaya', 'Tarif Default', 'Nama Ortu', 'No WA', 'Status'];
  const rows = list.map(m => [
    m.Nama, m.Jenjang, m.Program,
    getKelompokOfMurid(m.ID_Murid).map(g => g.Nama_Kelompok).join('; ') || m.Kelas_Kelompok,
    m.Skema_Biaya, m.Tarif_Default, m.Nama_Ortu, m.No_WA, m.Status
  ]);
  exportCSV('Data_Murid_Bimbel.csv', headers, rows);
}

/**
 * =========================================================================
 * 5. KELOMPOK BELAJAR (MULTI-KEANGGOTAAN & TARIF KELOMPOK)
 * =========================================================================
 */
function renderKelompokHTML() {
  const programs = getProgramNames();
  const q = normKey(STATE.filters.kelompokSearch || '');
  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[p.ID_Pengajar] = p; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[r.ID_Ruangan] = r; });
  const muridMap = {};
  (STATE.data?.Murid || []).forEach(m => { muridMap[m.ID_Murid] = m; });

  const list = getKelompokList().filter(k => {
    if (STATE.filters.kelompokStatus && k.Status !== STATE.filters.kelompokStatus) return false;
    if (STATE.filters.kelompokProgram && normKey(k.Program) !== normKey(STATE.filters.kelompokProgram)) return false;
    if (!q) return true;
    return normKey(`${k.Nama_Kelompok} ${k.Program} ${k.Catatan || ''}`).includes(q);
  }).sort((a, b) => String(a.Nama_Kelompok).localeCompare(String(b.Nama_Kelompok), 'id', { numeric: true }));

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 min-w-[220px]">
        <input value="${esc(STATE.filters.kelompokSearch)}" oninput="STATE.filters.kelompokSearch=this.value; renderCurrentTab()" placeholder="Cari nama kelompok..." class="px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand" />
        <select onchange="STATE.filters.kelompokProgram=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Program</option>
          ${programs.map(p => `<option value="${esc(p)}" ${STATE.filters.kelompokProgram === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
        </select>
        <select onchange="STATE.filters.kelompokStatus=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Status</option>
          <option value="Aktif" ${STATE.filters.kelompokStatus === 'Aktif' ? 'selected' : ''}>Aktif</option>
          <option value="Nonaktif" ${STATE.filters.kelompokStatus === 'Nonaktif' ? 'selected' : ''}>Nonaktif</option>
        </select>
      </div>
      <button onclick="openKelompokModal()" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold flex items-center gap-1.5 shrink-0">
        <i data-lucide="plus" class="w-3.5 h-3.5"></i> Buat Kelompok
      </button>
    </div>

    ${list.length === 0 ? `
      <div class="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-400">
        Belum ada kelompok belajar. Klik <b>Buat Kelompok</b> untuk mulai mengelompokkan murid (contoh: 6 SD A, TKA SD, UTBK).
      </div>
    ` : `
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        ${list.map(k => {
          const prg = getProgramByName(k.Program);
          const pgj = pgjMap[k.Default_Pengajar];
          const rng = rngMap[k.Default_Ruangan];
          const memberIds = parseIdList(k.Anggota_IDs).filter(id => muridMap[id]);
          const previewNames = memberIds.slice(0, 4).map(id => muridMap[id].Nama);
          const feeText = k.Skema_Biaya_Kelompok === 'Paket Bulanan'
            ? `Paket Bulanan: ${formatRp(k.Tarif_Kelompok)}`
            : (k.Skema_Biaya_Kelompok === 'Per Pertemuan' && Number(k.Tarif_Kelompok) > 0
                ? `Per Pertemuan: ${formatRp(k.Tarif_Kelompok)}`
                : 'Biaya: Ikut Tarif Murid');

          return `
            <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3">
              <div class="space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <h4 class="text-sm font-extrabold text-slate-900 truncate">${esc(k.Nama_Kelompok)}</h4>
                    <div class="flex flex-wrap items-center gap-1 mt-1">
                      <span class="px-1.5 py-0.5 rounded text-[10px] font-bold text-white" style="background:${esc(prg?.color || '#475569')}">${esc(k.Program || '-')}</span>
                      <span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">${esc(k.Tipe_Kelas || 'Offline')}</span>
                    </div>
                  </div>
                  <span class="px-2 py-0.5 rounded-lg text-[10px] font-bold shrink-0 ${k.Status !== 'Nonaktif' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${esc(k.Status || 'Aktif')}</span>
                </div>

                <p class="text-[11px] font-bold text-emerald-700">${esc(feeText)}</p>
                <div class="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  ${pgj ? `<span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full border border-black/10" style="background:${esc(pgj.Warna_Hex || '#cbd5e1')}"></span>${esc(pgj.Nama)}</span>` : '<span>Tanpa default pengajar</span>'}
                  ${rng ? `<span>• ${esc(rng.Nama_Ruang)}</span>` : ''}
                </div>

                <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <p class="text-[11px] font-bold text-slate-700 mb-1">${memberIds.length} Anggota Terdaftar</p>
                  <p class="text-[11px] text-slate-500 leading-snug">
                    ${previewNames.length ? esc(previewNames.join(', ')) + (memberIds.length > 4 ? ` +${memberIds.length - 4} lainnya` : '') : 'Belum ada anggota dipilih.'}
                  </p>
                </div>
              </div>

              <div class="flex gap-2">
                <button onclick="openKelompokModal('${esc(k.ID_Kelompok)}')" class="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800">Edit & Anggota</button>
                <button onclick="openSesiModal('', { ID_Kelompok: '${esc(k.ID_Kelompok)}', Kelas_Kelompok: '${esc(k.Nama_Kelompok)}', Kategori: '${esc(k.Program)}', ID_Pengajar: '${esc(k.Default_Pengajar || '')}', ID_Ruangan: '${esc(k.Default_Ruangan || '')}' })" class="px-3 py-2 rounded-xl bg-brand-soft text-brand text-xs font-bold">+ Sesi</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;
}

function toggleKelompokTarifInput() {
  const f = document.getElementById('form-kelompok');
  const wrap = document.getElementById('klp-tarif-wrap');
  if (!f || !wrap) return;
  wrap.classList.toggle('hidden', f.Skema_Biaya_Kelompok.value === 'Ikut Murid');
}

function filterKelompokMemberList(q) {
  const norm = normKey(q || '');
  document.querySelectorAll('[data-klp-member-row]').forEach(el => {
    const match = !norm || el.dataset.search.includes(norm);
    el.classList.toggle('hidden', !match);
  });
}

function openKelompokModal(id = '') {
  const programs = getProgramNames();
  const ex = getKelompokById(id);
  const k = ex || {
    ID_Kelompok: '', Nama_Kelompok: '', Program: programs[0] || 'Reguler SD', Tipe_Kelas: 'Offline',
    Default_Pengajar: '', Default_Ruangan: '', Skema_Biaya_Kelompok: 'Ikut Murid', Tarif_Kelompok: 0,
    Anggota_IDs: '', Status: 'Aktif', Catatan: ''
  };
  const selectedIds = new Set(parseIdList(k.Anggota_IDs));
  const activeMurids = (STATE.data?.Murid || [])
    .filter(m => m.Status === 'Aktif' || selectedIds.has(m.ID_Murid))
    .sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));

  openModal(`
    <div class="p-6 overflow-y-auto space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-lg font-bold text-slate-900">${ex ? 'Edit Kelompok Belajar' : 'Buat Kelompok Belajar Baru'}</h3>
          ${ex ? `<p class="text-[11px] text-slate-500">Mengubah nama kelompok otomatis memperbarui Jadwal & kelas utama Murid.</p>` : ''}
        </div>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>

      <form id="form-kelompok" class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
        <input type="hidden" name="ID_Kelompok" value="${esc(k.ID_Kelompok)}" />
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Kelompok</label>
          <input name="Nama_Kelompok" value="${esc(k.Nama_Kelompok)}" required placeholder="6 SD A, TKA SD, UTBK..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Program</label>
          <select name="Program" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            ${Array.from(new Set([...programs, k.Program].filter(Boolean))).map(p => `<option value="${esc(p)}" ${k.Program === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Tipe Kelas</label>
          <select name="Tipe_Kelas" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            ${['Offline', 'Online', 'Hybrid'].map(t => `<option value="${t}" ${k.Tipe_Kelas === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Status</label>
          <select name="Status" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            ${['Aktif', 'Nonaktif'].map(s => `<option value="${s}" ${k.Status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Default Pengajar (untuk jadwal)</label>
          <select name="Default_Pengajar" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            <option value="">-- Tidak Ada --</option>
            ${(STATE.data?.Pengajar || []).map(p => `<option value="${esc(p.ID_Pengajar)}" ${k.Default_Pengajar === p.ID_Pengajar ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Default Ruangan (untuk jadwal)</label>
          <select name="Default_Ruangan" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            <option value="">-- Tidak Ada --</option>
            ${(STATE.data?.Ruangan || []).map(r => `<option value="${esc(r.ID_Ruangan)}" ${k.Default_Ruangan === r.ID_Ruangan ? 'selected' : ''}>${esc(r.Nama_Ruang)}</option>`).join('')}
          </select>
        </div>

        <div class="sm:col-span-2 p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-emerald-900 mb-1">Skema Biaya Kelompok</label>
            <select name="Skema_Biaya_Kelompok" onchange="toggleKelompokTarifInput()" class="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white ring-brand">
              <option value="Ikut Murid" ${k.Skema_Biaya_Kelompok === 'Ikut Murid' ? 'selected' : ''}>Ikut Tarif Default Murid</option>
              <option value="Per Pertemuan" ${k.Skema_Biaya_Kelompok === 'Per Pertemuan' ? 'selected' : ''}>Per Pertemuan (Khusus Kelompok)</option>
              <option value="Paket Bulanan" ${k.Skema_Biaya_Kelompok === 'Paket Bulanan' ? 'selected' : ''}>Paket Bulanan (Khusus Kelompok)</option>
            </select>
          </div>
          <div id="klp-tarif-wrap" class="${k.Skema_Biaya_Kelompok === 'Ikut Murid' ? 'hidden' : ''}">
            <label class="block text-xs font-bold text-emerald-900 mb-1">Nominal Tarif Kelompok (Rp)</label>
            <input type="number" name="Tarif_Kelompok" min="0" value="${Number(k.Tarif_Kelompok || 0)}" class="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white ring-brand" />
          </div>
        </div>

        <div class="sm:col-span-2 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label class="text-xs font-extrabold text-slate-800">Pilih Anggota Murid (<span id="klp-selected-count">${selectedIds.size}</span> dipilih)</label>
            <input type="text" placeholder="Cari murid..." oninput="filterKelompokMemberList(this.value)" class="px-2.5 py-1 rounded-lg border border-slate-300 text-xs bg-white" />
          </div>
          ${activeMurids.length === 0 ? `<p class="text-xs text-slate-400">Belum ada murid aktif.</p>` : `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
              ${activeMurids.map(m => `
                <label data-klp-member-row data-search="${esc(normKey(`${m.Nama} ${m.Jenjang} ${m.Kelas_Kelompok}`))}" class="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-200 hover:border-slate-300 cursor-pointer text-xs">
                  <input type="checkbox" name="anggota_cb" value="${esc(m.ID_Murid)}" ${selectedIds.has(m.ID_Murid) ? 'checked' : ''}
                    onchange="document.getElementById('klp-selected-count').textContent=document.querySelectorAll('#form-kelompok input[name=anggota_cb]:checked').length"
                    class="w-4 h-4 rounded accent-[var(--brand)] shrink-0" />
                  <span class="min-w-0">
                    <span class="font-bold text-slate-900 block truncate">${esc(m.Nama)}</span>
                    <span class="text-[10px] text-slate-500">${esc(m.Jenjang || '-')} • ${esc(m.Kelas_Kelompok || '-')}</span>
                  </span>
                </label>
              `).join('')}
            </div>
          `}
        </div>

        <div class="sm:col-span-2">
          <label class="block text-xs font-semibold text-slate-600 mb-1">Catatan (opsional)</label>
          <input name="Catatan" value="${esc(k.Catatan || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>

        <div class="sm:col-span-2 flex items-center justify-between pt-3 border-t border-slate-100">
          ${ex ? `<button type="button" onclick="deleteMasterRow('Kelompok', '${esc(k.ID_Kelompok)}', 'Kelompok')" class="text-xs font-bold text-rose-600">Hapus</button>` : '<span></span>'}
          <div class="flex gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">Simpan Kelompok</button>
          </div>
        </div>
      </form>
    </div>
  `, 'max-w-2xl');

  document.getElementById('form-kelompok').onsubmit = async (e) => {
    e.preventDefault();
    const checked = Array.from(e.target.querySelectorAll('input[name="anggota_cb"]:checked')).map(el => el.value);
    const fd = Object.fromEntries(new FormData(e.target).entries());
    delete fd.anggota_cb;
    fd.Anggota_IDs = serializeIdList(checked);
    fd.Tarif_Kelompok = fd.Skema_Biaya_Kelompok === 'Ikut Murid' ? 0 : Number(fd.Tarif_Kelompok || 0);

    try {
      await apiPost('upsertRow', { sheet: 'Kelompok', data: fd, actor: STATE.user.Nama_Tampil });
      await refreshData({ silent: true });
      closeModal();
      renderAppShell();
      showToast('Kelompok belajar berhasil disimpan!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

/**
 * =========================================================================
 * 6. MASTER DATA (PENGAJAR WARNA KONTRAS, RUANGAN, AKUN LOGIN)
 * =========================================================================
 */
function renderMasterHTML() {
  const tab = STATE.filters.masterTab || 'pengajar';
  let bodyHtml = '';

  if (tab === 'pengajar') {
    bodyHtml = `
      <div class="flex justify-end">
        <button onclick="openPengajarModal()" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">+ Tambah Pengajar</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        ${(STATE.data?.Pengajar || []).map(p => {
          const linkedUser = p.ID_Pengajar
            ? (STATE.data?.Users || []).find(u => u.ID_Pengajar === p.ID_Pengajar)
            : null;
          return `
            <div class="bg-white rounded-2xl p-4 border border-slate-200 flex items-center justify-between gap-3 shadow-xs">
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-11 h-11 rounded-xl border border-black/10 shrink-0 flex items-center justify-center text-xs font-extrabold" style="background:${esc(p.Warna_Hex || '#cbd5e1')}; color:${getContrastColor(p.Warna_Hex || '#cbd5e1')};">
                  ${esc((p.Nama || 'P').slice(0, 2).toUpperCase())}
                </div>
                <div class="min-w-0">
                  <h4 class="font-bold text-sm text-slate-900 truncate">${esc(p.Nama)}</h4>
                  <p class="text-xs text-slate-500 truncate">${esc(p.Mapel_Utama || '-')}${p.No_WA ? ` • ${esc(p.No_WA)}` : ''}</p>
                  <p class="text-[11px] mt-0.5 font-semibold ${linkedUser ? 'text-emerald-700' : 'text-amber-700'}">
                    ${linkedUser ? `Akun: @${esc(linkedUser.Username)}` : 'Belum ditautkan ke akun login'}
                  </p>
                </div>
              </div>
              <div class="flex flex-col gap-1 shrink-0">
                <button onclick="openPengajarModal('${esc(p.ID_Pengajar)}')" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">Edit</button>
                ${!linkedUser ? `<button onclick="openUserModal('', { ID_Pengajar: '${esc(p.ID_Pengajar)}', Nama_Tampil: '${esc(p.Nama)}', Role: 'Pengajar' })" class="px-3 py-1 rounded-xl bg-brand-soft text-brand text-[11px] font-bold">+ Akun</button>` : ''}
              </div>
            </div>
          `;
        }).join('') || `<div class="col-span-full bg-white rounded-2xl p-10 text-center text-sm text-slate-400 border border-slate-200">Belum ada pengajar.</div>`}
      </div>
    `;
  } else if (tab === 'ruangan') {
    bodyHtml = `
      <div class="flex justify-end">
        <button onclick="openRuanganModal()" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">+ Tambah Ruangan</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        ${(STATE.data?.Ruangan || []).map(r => `
          <div class="bg-white rounded-2xl p-4 border border-slate-200 flex items-center justify-between gap-3 shadow-xs">
            <div class="min-w-0">
              <h4 class="font-bold text-sm text-slate-900 truncate">${esc(r.Nama_Ruang)}</h4>
              <p class="text-xs text-slate-500">${esc(r.Tipe || 'Offline')} • Kapasitas ${esc(r.Kapasitas || '-')} siswa</p>
            </div>
            <button onclick="openRuanganModal('${esc(r.ID_Ruangan)}')" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold shrink-0">Edit</button>
          </div>
        `).join('') || `<div class="col-span-full bg-white rounded-2xl p-10 text-center text-sm text-slate-400 border border-slate-200">Belum ada ruangan.</div>`}
      </div>
    `;
  } else {
    bodyHtml = `
      <div class="flex justify-end">
        <button onclick="openUserModal()" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">+ Tambah Akun Login</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        ${(STATE.data?.Users || []).map(u => {
          const linked = u.ID_Pengajar ? (STATE.data?.Pengajar || []).find(p => p.ID_Pengajar === u.ID_Pengajar) : null;
          return `
            <div class="bg-white rounded-2xl p-4 border border-slate-200 flex items-center justify-between gap-3 shadow-xs">
              <div class="flex items-center gap-3 min-w-0">
                ${renderAvatarHTML(u, 'w-11 h-11', 'text-xs')}
                <div class="min-w-0">
                  <h4 class="font-bold text-sm text-slate-900 truncate">${esc(u.Nama_Tampil)}</h4>
                  <p class="text-xs text-slate-500 truncate">@${esc(u.Username)} • <span class="font-bold ${u.Role === 'Admin' ? 'text-brand' : 'text-emerald-700'}">${esc(u.Role)}</span></p>
                  ${linked ? `<p class="text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1 mt-0.5"><span class="w-2.5 h-2.5 rounded-full border border-black/10" style="background:${esc(linked.Warna_Hex || '#cbd5e1')}"></span>${esc(linked.Nama)}</p>` : (u.Role === 'Pengajar' ? `<p class="text-[11px] font-bold text-amber-700">⚠ Belum tertaut pengajar</p>` : '')}
                </div>
              </div>
              <button onclick="openUserModal('${esc(u.ID_User)}')" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold shrink-0">Edit</button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  return `
    <div class="flex flex-wrap gap-2">
      ${[
        { id: 'pengajar', label: 'Pengajar' },
        { id: 'ruangan', label: 'Ruangan' },
        { id: 'users', label: 'Akun Login' }
      ].map(t => `
        <button onclick="STATE.filters.masterTab='${t.id}'; renderCurrentTab()" class="px-4 py-2 rounded-xl text-xs font-bold border transition ${tab === t.id ? 'bg-brand text-white border-brand shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">
          ${t.label}
        </button>
      `).join('')}
    </div>
    ${bodyHtml}
  `;
}

function openPengajarModal(id = '') {
  const ex = (STATE.data?.Pengajar || []).find(p => p.ID_Pengajar === id);
  const autoHex = getRecommendedTeacherColors('', 1)[0]?.hex || '#2563eb';
  const p = ex || { ID_Pengajar: '', Nama: '', Mapel_Utama: '', No_WA: '', Warna_Hex: autoHex, Status: 'Aktif' };

  openModal(`
    <div class="p-6 space-y-4 overflow-y-auto">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">${ex ? 'Edit Pengajar' : 'Tambah Pengajar'}</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-pgj" class="space-y-3 text-sm">
        <input type="hidden" name="ID_Pengajar" value="${esc(p.ID_Pengajar)}" />
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Pengajar</label>
          <input name="Nama" value="${esc(p.Nama)}" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Mapel Utama</label>
            <input name="Mapel_Utama" value="${esc(p.Mapel_Utama)}" placeholder="Matematika, Fisika..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">No. WA</label>
            <input name="No_WA" value="${esc(p.No_WA)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>
        ${renderColorPickerBlock('pgj', p.Warna_Hex, p.ID_Pengajar, 'Warna di Jadwal')}
        <div class="flex items-center justify-between pt-3 border-t border-slate-100">
          ${ex ? `<button type="button" onclick="deleteMasterRow('Pengajar', '${esc(p.ID_Pengajar)}', 'Pengajar')" class="text-xs font-bold text-rose-600">Hapus</button>` : '<span></span>'}
          <div class="flex gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">Simpan</button>
          </div>
        </div>
      </form>
    </div>
  `, 'max-w-md');

  updateColorPickerUI('pgj', p.Warna_Hex, p.ID_Pengajar);

  document.getElementById('form-pgj').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await apiPost('upsertRow', { sheet: 'Pengajar', data: Object.fromEntries(new FormData(e.target).entries()), actor: STATE.user.Nama_Tampil });
      await refreshData({ silent: true });
      closeModal();
      renderAppShell();
      showToast('Data pengajar disimpan!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

function openRuanganModal(id = '') {
  const ex = (STATE.data?.Ruangan || []).find(r => r.ID_Ruangan === id);
  const r = ex || { ID_Ruangan: '', Nama_Ruang: '', Kapasitas: 10, Tipe: 'Offline', Status: 'Aktif' };

  openModal(`
    <div class="p-6 space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">${ex ? 'Edit Ruangan' : 'Tambah Ruangan'}</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-rng" class="space-y-3 text-sm">
        <input type="hidden" name="ID_Ruangan" value="${esc(r.ID_Ruangan)}" />
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Ruang</label>
          <input name="Nama_Ruang" value="${esc(r.Nama_Ruang)}" required placeholder="Ruang A, Lab, Zoom 1..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Kapasitas Siswa</label>
            <input type="number" name="Kapasitas" min="1" value="${Number(r.Kapasitas || 10)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Tipe</label>
            <select name="Tipe" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Offline', 'Online'].map(t => `<option value="${t}" ${r.Tipe === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="flex items-center justify-between pt-3 border-t border-slate-100">
          ${ex ? `<button type="button" onclick="deleteMasterRow('Ruangan', '${esc(r.ID_Ruangan)}', 'Ruangan')" class="text-xs font-bold text-rose-600">Hapus</button>` : '<span></span>'}
          <div class="flex gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">Simpan</button>
          </div>
        </div>
      </form>
    </div>
  `, 'max-w-md');

  document.getElementById('form-rng').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await apiPost('upsertRow', { sheet: 'Ruangan', data: Object.fromEntries(new FormData(e.target).entries()), actor: STATE.user.Nama_Tampil });
      await refreshData({ silent: true });
      closeModal();
      renderAppShell();
      showToast('Data ruangan disimpan!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

function syncUserColorSection() {
  const f = document.getElementById('form-user');
  const box = document.getElementById('user-color-section');
  if (!f || !box) return;
  const role = f.Role.value;
  const pgjId = f.ID_Pengajar.value;

  if (pgjId === '__NEW__') {
    const autoHex = getRecommendedTeacherColors('', 1)[0]?.hex || '#2563eb';
    box.classList.remove('hidden');
    box.innerHTML = renderColorPickerBlock('usr', autoHex, '', 'Warna Jadwal (untuk Pengajar Baru)');
    updateColorPickerUI('usr', autoHex, '');
    return;
  }

  const linked = pgjId ? (STATE.data?.Pengajar || []).find(x => x.ID_Pengajar === pgjId) : null;
  if (linked && role === 'Pengajar') {
    const curHex = linked.Warna_Hex || getRecommendedTeacherColors(linked.ID_Pengajar, 1)[0]?.hex || '#2563eb';
    box.classList.remove('hidden');
    box.innerHTML = renderColorPickerBlock('usr', curHex, linked.ID_Pengajar, `Warna Jadwal (${linked.Nama})`);
    updateColorPickerUI('usr', curHex, linked.ID_Pengajar);
    return;
  }

  box.classList.add('hidden');
  box.innerHTML = '';
}

function autoFillUserNameFromPengajar(idPengajar) {
  const f = document.getElementById('form-user');
  if (!f || !idPengajar || idPengajar === '__NEW__' || f.Nama_Tampil.value.trim()) return;
  const p = (STATE.data?.Pengajar || []).find(x => x.ID_Pengajar === idPengajar);
  if (p) f.Nama_Tampil.value = p.Nama;
}

function openUserModal(id = '', prefill = null) {
  const ex = (STATE.data?.Users || []).find(u => u.ID_User === id);
  const u = ex || {
    ID_User: '',
    Username: '',
    Password: '',
    Role: prefill?.Role || 'Pengajar',
    ID_Pengajar: prefill?.ID_Pengajar || '',
    Nama_Tampil: prefill?.Nama_Tampil || ''
  };

  openModal(`
    <div class="p-6 space-y-4 overflow-y-auto">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">${ex ? 'Edit Akun Login' : 'Tambah Akun Login'}</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      ${ex ? `
        <div class="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
          ${renderAvatarHTML(ex, 'w-12 h-12', 'text-sm')}
          <div class="flex flex-wrap gap-2">
            <label class="px-3 py-1.5 rounded-lg bg-brand text-white text-xs font-semibold cursor-pointer">
              <input type="file" accept="image/*" class="hidden" onchange="handleAvatarUpload(this.files[0], '${esc(ex.ID_User)}', 'user')" />
              Ganti Foto
            </label>
            ${(ex.Foto_URL || ex.Foto_File_ID) ? `<button type="button" onclick="handleAvatarDelete('${esc(ex.ID_User)}', 'user')" class="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold">Hapus Foto</button>` : ''}
          </div>
        </div>
      ` : ''}
      <form id="form-user" class="space-y-3 text-sm">
        <input type="hidden" name="ID_User" value="${esc(u.ID_User)}" />
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Tampil</label>
          <input name="Nama_Tampil" value="${esc(u.Nama_Tampil)}" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Username</label>
            <input name="Username" value="${esc(u.Username)}" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Password ${ex ? '(opsional)' : ''}</label>
            <input type="password" name="Password" ${ex ? '' : 'required'} placeholder="••••••" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Role</label>
            <select name="Role" onchange="syncUserColorSection()" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Admin', 'Pengajar'].map(r => `<option value="${r}" ${u.Role === r ? 'selected' : ''}>${r}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Tautkan Pengajar</label>
            <select name="ID_Pengajar" onchange="autoFillUserNameFromPengajar(this.value); syncUserColorSection()" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              <option value="">-- Tidak Ada --</option>
              <option value="__NEW__" ${!ex && !u.ID_Pengajar && u.Role === 'Pengajar' ? 'selected' : ''}>+ Buat Pengajar Baru Otomatis</option>
              ${(STATE.data?.Pengajar || []).map(p => `<option value="${esc(p.ID_Pengajar)}" ${u.ID_Pengajar === p.ID_Pengajar ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div id="user-color-section" class="hidden p-3 rounded-xl bg-slate-50 border border-slate-200"></div>
        <div class="flex items-center justify-between pt-3 border-t border-slate-100">
          ${ex && ex.ID_User !== STATE.user.ID_User ? `<button type="button" onclick="deleteMasterRow('Users', '${esc(u.ID_User)}', 'Akun')" class="text-xs font-bold text-rose-600">Hapus Akun</button>` : '<span></span>'}
          <div class="flex gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">Simpan</button>
          </div>
        </div>
      </form>
    </div>
  `, 'max-w-md');

  syncUserColorSection();

  document.getElementById('form-user').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const fd = Object.fromEntries(new FormData(e.target).entries());
      const chosenColor = fd.Warna_Hex ? normalizeHex(fd.Warna_Hex) : '';
      delete fd.Warna_Hex;

      if (fd.Role === 'Pengajar' && !fd.ID_Pengajar) {
        return showToast('Pilih pengajar atau pilih "+ Buat Pengajar Baru Otomatis".', 'warning');
      }
      const dup = (STATE.data?.Users || []).find(x =>
        fd.ID_Pengajar && fd.ID_Pengajar !== '__NEW__' && x.ID_Pengajar === fd.ID_Pengajar && x.ID_User !== fd.ID_User
      );
      if (dup) {
        return showToast(`Pengajar tersebut sudah ditautkan ke akun @${dup.Username}.`, 'warning');
      }

      if (fd.ID_Pengajar === '__NEW__') {
        const pgjName = fd.Nama_Tampil.trim();
        const pgjColor = chosenColor || getRecommendedTeacherColors('', 1)[0]?.hex || '#2563eb';
        const pgjRes = await apiPost('upsertRow', {
          sheet: 'Pengajar',
          data: { ID_Pengajar: '', Nama: pgjName, Mapel_Utama: '', No_WA: '', Warna_Hex: pgjColor, Status: 'Aktif' },
          actor: STATE.user.Nama_Tampil
        });
        let linkedId = pgjRes?.ID_Pengajar || '';
        if (!linkedId) {
          const fresh = await apiPost('getAllData', { role: STATE.user.Role, idPengajar: STATE.user.ID_Pengajar }, { silent: true });
          const match = (fresh.Pengajar || []).reverse().find(x => x.Nama === pgjName && normalizeHex(x.Warna_Hex) === pgjColor);
          linkedId = match ? match.ID_Pengajar : '';
        }
        if (!linkedId) throw new Error('Data pengajar baru gagal terbaca.');
        fd.ID_Pengajar = linkedId;
      } else if (fd.ID_Pengajar && fd.Role === 'Pengajar' && chosenColor) {
        const linked = (STATE.data?.Pengajar || []).find(x => x.ID_Pengajar === fd.ID_Pengajar);
        if (linked && normalizeHex(linked.Warna_Hex) !== chosenColor) {
          await apiPost('upsertRow', {
            sheet: 'Pengajar',
            data: { ...linked, Warna_Hex: chosenColor },
            actor: STATE.user.Nama_Tampil
          });
        }
      }

      if (ex && !fd.Password) delete fd.Password;
      await apiPost('upsertRow', { sheet: 'Users', data: fd, actor: STATE.user.Nama_Tampil });
      await refreshData({ silent: true });
      closeModal();
      renderAppShell();
      showToast('Akun login disimpan!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

/**
 * =========================================================================
 * 7. PENGATURAN (PROGRAM & FEE, IDENTITAS & LOGO, DASHBOARD, SISTEM)
 * =========================================================================
 */
function renderPengaturanHTML() {
  const tab = STATE.filters.settingTab || 'program';
  const st = STATE.data?.Setting || {};
  let bodyHtml = '';

  if (tab === 'program') {
    const programs = getProgramConfigList();
    bodyHtml = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-xs text-slate-500 font-semibold">Atur harga default murid dan skema fee pengajar per program secara terpisah.</p>
        <button onclick="openProgramModal()" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">+ Tambah Program</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        ${programs.map(p => `
          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-2">
            <div class="flex items-start justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <span class="w-3.5 h-3.5 rounded-full shrink-0" style="background:${esc(p.color || '#2563eb')}"></span>
                <h4 class="font-extrabold text-sm text-slate-900 truncate">${esc(p.name)}</h4>
              </div>
              <button onclick="openProgramModal('${esc(p.id)}')" class="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold shrink-0">Edit</button>
            </div>
            <p class="text-xs text-slate-500">Default: ${esc(p.defaultTipe || 'Offline')} • ${esc(p.defaultSkema || 'Per Pertemuan')}</p>
            <p class="text-xs font-bold text-emerald-700">
              Biaya Murid: ${p.defaultTarifMurid !== undefined && p.defaultTarifMurid !== '' ? formatRp(p.defaultTarifMurid) : 'Belum diatur'}
            </p>
            <p class="text-xs font-bold text-brand">
              ${p.feeMode === 'flat' ? `Fee Tentor Flat: ${formatRp(p.flatFee)} / sesi` : `Fee Tentor Berjenjang: 1 siswa ${formatRp(p.tiers?.['1'])} s/d 9+ siswa ${formatRp(p.tiers?.['9+'])}`}
            </p>
          </div>
        `).join('')}
      </div>
    `;
  } else if (tab === 'identitas') {
    bodyHtml = `
      <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-5">
        <div class="flex flex-wrap items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
          ${renderLogoHTML('w-16 h-16', 'rounded-2xl')}
          <div class="space-y-1.5">
            <p class="text-sm font-extrabold text-slate-900">Logo Bimbel (Google Drive)</p>
            <p class="text-xs text-slate-500">Tampil di header aplikasi, halaman login, nota, jadwal export & fee PDF.</p>
            <div class="flex flex-wrap gap-2">
              <label class="px-3.5 py-1.5 rounded-xl bg-brand text-white text-xs font-bold cursor-pointer">
                <input type="file" accept="image/*" class="hidden" onchange="handleLogoUpload(this.files[0])" />
                Upload Logo
              </label>
              ${(st.Logo_URL || st.Logo_File_ID) ? `<button type="button" onclick="handleLogoDelete()" class="px-3.5 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold">Hapus Logo</button>` : ''}
            </div>
          </div>
        </div>

        <form id="form-identitas" class="space-y-4 text-sm">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label class="block text-xs font-semibold text-slate-600 mb-1">Nama Bimbel</label><input name="Nama_Bimbel" value="${esc(st.Nama_Bimbel || 'BIMBEL PLATINUM')}" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" /></div>
            <div><label class="block text-xs font-semibold text-slate-600 mb-1">Tahun Ajaran</label><input name="Tahun_Ajaran" value="${esc(st.Tahun_Ajaran || '')}" placeholder="Tahun Ajaran 2026/2027" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" /></div>
            <div class="sm:col-span-2"><label class="block text-xs font-semibold text-slate-600 mb-1">Alamat (tampil di Nota)</label><input name="Alamat" value="${esc(st.Alamat || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" /></div>
            <div><label class="block text-xs font-semibold text-slate-600 mb-1">Nama Bank</label><input name="Nama_Bank" value="${esc(st.Nama_Bank || '')}" placeholder="BRI / BCA / Mandiri" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" /></div>
            <div><label class="block text-xs font-semibold text-slate-600 mb-1">No. Rekening</label><input name="No_Rekening" value="${esc(st.No_Rekening || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" /></div>
            <div class="sm:col-span-2"><label class="block text-xs font-semibold text-slate-600 mb-1">Atas Nama Rekening</label><input name="Atas_Nama" value="${esc(st.Atas_Nama || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" /></div>
          </div>

          <div class="space-y-2">
            <label class="block text-xs font-semibold text-slate-600">Warna Tema Aplikasi</label>
            <div class="flex flex-wrap items-center gap-2">
              <input type="color" id="theme-color-inp" name="Theme_Color" value="${esc(st.Theme_Color || '#1d4ed8')}" oninput="applyTheme(this.value)" class="w-11 h-9 p-0.5 rounded-lg border border-slate-300 cursor-pointer" />
              ${THEME_PRESETS.map(tp => `<button type="button" onclick="document.getElementById('theme-color-inp').value='${tp.hex}'; applyTheme('${tp.hex}')" title="${esc(tp.name)}" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white shadow-xs" style="background:${tp.hex}">${esc(tp.name.split(' ')[0])}</button>`).join('')}
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Template WA Tagihan <span class="font-normal text-slate-400">(opsional — placeholder: {ortu}, {nama}, {kelompok}, {bulan}, {total}, {dibayar}, {sisa}, {status}, {bank}, {rekening}, {atas_nama}, {bimbel})</span></label>
            <textarea name="Template_WA_Tagihan" rows="4" placeholder="Kosongkan untuk memakai template bawaan." class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand">${esc(st.Template_WA_Tagihan || '')}</textarea>
          </div>

          <div class="flex justify-end pt-2 border-t border-slate-100">
            <button type="submit" class="px-5 py-2.5 rounded-xl bg-brand hover-brand text-white text-xs font-bold">Simpan Identitas & Tema</button>
          </div>
        </form>
      </div>
    `;
    setTimeout(() => {
      const f = document.getElementById('form-identitas');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        await saveSettingKeys(Object.fromEntries(new FormData(e.target).entries()), 'Identitas & tema disimpan!');
      };
    }, 0);
  } else if (tab === 'dashboard') {
    const cfg = getDashboardConfig();
    bodyHtml = `
      <form id="form-dash-cfg" class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 text-sm">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label class="sm:col-span-2 flex items-center gap-2 text-xs font-bold text-slate-800">
            <input type="checkbox" name="showBanner" ${cfg.showBanner ? 'checked' : ''} class="w-4 h-4 rounded accent-[var(--brand)]" />
            Tampilkan Banner Sambutan di Dashboard
          </label>
          <div class="sm:col-span-2"><label class="block text-xs font-semibold text-slate-600 mb-1">Judul Banner</label><input name="bannerTitle" value="${esc(cfg.bannerTitle)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" /></div>
          <div class="sm:col-span-2"><label class="block text-xs font-semibold text-slate-600 mb-1">Subjudul Banner</label><input name="bannerSubtitle" value="${esc(cfg.bannerSubtitle)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" /></div>
          <div><label class="block text-xs font-semibold text-slate-600 mb-1">Gaya Banner</label><select name="bannerStyle" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">${['gradient', 'solid', 'minimal'].map(s => `<option value="${s}" ${cfg.bannerStyle === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
          <div><label class="block text-xs font-semibold text-slate-600 mb-1">Kepadatan Kartu</label><select name="density" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">${['comfortable', 'compact'].map(s => `<option value="${s}" ${cfg.density === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        </div>

        <div class="space-y-2 pt-2 border-t border-slate-100">
          <p class="text-xs font-extrabold text-slate-800">Widget Dashboard (Aktifkan / Urutkan)</p>
          ${(cfg.widgets || []).map((w, idx) => `
            <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <label class="flex items-center gap-2 font-semibold text-slate-800">
                <input type="checkbox" data-widget-cb="${idx}" ${w.enabled ? 'checked' : ''} class="w-4 h-4 rounded accent-[var(--brand)]" />
                ${esc(w.label)}
              </label>
              <div class="flex gap-1">
                <button type="button" onclick="moveDashboardWidget(${idx}, -1)" ${idx === 0 ? 'disabled class="px-2 py-1 rounded bg-slate-100 text-slate-300"' : 'class="px-2 py-1 rounded bg-white border border-slate-300 font-bold"'}>↑</button>
                <button type="button" onclick="moveDashboardWidget(${idx}, 1)" ${idx === cfg.widgets.length - 1 ? 'disabled class="px-2 py-1 rounded bg-slate-100 text-slate-300"' : 'class="px-2 py-1 rounded bg-white border border-slate-300 font-bold"'}>↓</button>
              </div>
            </div>
          `).join('')}
        </div>

        <div class="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button type="button" onclick="saveSettingKeys({ Dashboard_Config: JSON.stringify(getDefaultDashboardConfig()) }, 'Dashboard direset ke bawaan.')" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Reset Default</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">Simpan Dashboard</button>
        </div>
      </form>
    `;
    setTimeout(() => {
      const f = document.getElementById('form-dash-cfg');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const cur = getDashboardConfig();
        const fd = new FormData(e.target);
        cur.showBanner = Boolean(fd.get('showBanner'));
        cur.bannerTitle = String(fd.get('bannerTitle') || '').trim();
        cur.bannerSubtitle = String(fd.get('bannerSubtitle') || '').trim();
        cur.bannerStyle = String(fd.get('bannerStyle') || 'gradient');
        cur.density = String(fd.get('density') || 'comfortable');
        cur.widgets = cur.widgets.map((w, i) => ({
          ...w,
          enabled: Boolean(e.target.querySelector(`[data-widget-cb="${i}"]`)?.checked)
        }));
        await saveSettingKeys({ Dashboard_Config: JSON.stringify(cur) }, 'Tampilan Dashboard disimpan!');
      };
    }, 0);
  } else {
    const pubUrl = new URL(window.location.href);
    pubUrl.searchParams.set('mode', 'public');
    const oldCount = (STATE.data?.Jadwal_Sesi || []).filter(s => isOlderThan90Days(s.Tanggal)).length;

    bodyHtml = `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h4 class="text-sm font-extrabold text-slate-900">Link Jadwal Publik (Tanpa Login)</h4>
          <p class="text-xs text-slate-500">Bagikan tautan ini ke orang tua atau murid untuk melihat jadwal secara read-only (tanpa data keuangan/kontak privat).</p>
          <input readonly value="${esc(pubUrl.toString())}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono" />
          <div class="flex gap-2">
            <button onclick="copyText('${esc(pubUrl.toString())}', 'Link jadwal publik disalin!')" class="px-4 py-2 rounded-xl bg-brand text-white text-xs font-bold">Salin Link</button>
            <a href="${esc(pubUrl.toString())}" target="_blank" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold">Buka</a>
          </div>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h4 class="text-sm font-extrabold text-slate-900">Perawatan Data Jadwal</h4>
          <p class="text-xs text-slate-500">Terdeteksi <strong>${oldCount}</strong> sesi jadwal berusia lebih dari 3 bulan (&gt;95 hari). Menghapus jadwal lama membuat sinkronisasi tetap cepat.</p>
          <div class="flex flex-wrap gap-2">
            <button onclick="handleCleanOldSchedules()" class="px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">Bersihkan Jadwal &gt; 3 Bulan</button>
            <button onclick="localStorage.removeItem(STORAGE_KEY_CACHE); handleManualRefresh();" class="px-4 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold">Reset Cache Browser</button>
          </div>
        </div>

        <div class="md:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <h4 class="text-sm font-extrabold text-slate-900 mb-3">Ringkasan Baris Database</h4>
          <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-center">
            ${[
              ['Pengajar', (STATE.data?.Pengajar || []).length],
              ['Ruangan', (STATE.data?.Ruangan || []).length],
              ['Kelompok', getKelompokList().length],
              ['Murid', (STATE.data?.Murid || []).length],
              ['Jadwal', (STATE.data?.Jadwal_Sesi || []).length],
              ['Absensi', (STATE.data?.Absensi || []).length],
              ['Bayar', (STATE.data?.Pembayaran || []).length]
            ].map(([lbl, cnt]) => `<div class="p-3 rounded-xl bg-slate-50 border border-slate-200"><p class="text-lg font-extrabold text-slate-900">${cnt}</p><p class="text-[11px] font-semibold text-slate-500">${lbl}</p></div>`).join('')}
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div class="flex flex-wrap gap-2">
      ${[
        { id: 'program', label: 'Program & Fee' },
        { id: 'identitas', label: 'Identitas & Logo' },
        { id: 'dashboard', label: 'Dashboard' },
        { id: 'sistem', label: 'Sistem & Data' }
      ].map(t => `
        <button onclick="STATE.filters.settingTab='${t.id}'; renderCurrentTab()" class="px-4 py-2 rounded-xl text-xs font-bold border transition ${tab === t.id ? 'bg-brand text-white border-brand shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">
          ${t.label}
        </button>
      `).join('')}
    </div>
    ${bodyHtml}
  `;
}

function toggleProgramFeeFields() {
  const f = document.getElementById('form-program');
  const tiered = document.getElementById('prg-tiers-wrap');
  const flat = document.getElementById('prg-flat-wrap');
  if (!f || !tiered || !flat) return;
  const isFlat = f.feeMode.value === 'flat';
  tiered.classList.toggle('hidden', isFlat);
  flat.classList.toggle('hidden', !isFlat);
}

function openProgramModal(id = '') {
  const list = getProgramConfigList();
  const ex = id ? list.find(x => x.id === id) : null;
  const defTiers = { '1': 20000, '2': 25000, '3': 30000, '4': 35000, '5': 40000, '6': 45000, '7': 50000, '8': 50000, '9+': 50000 };
  const p = ex || {
    id: '', name: '', color: '#2563eb', defaultTipe: 'Offline', defaultSkema: 'Per Pertemuan',
    defaultTarifMurid: 35000, feeMode: 'tiered', flatFee: 50000, hideSiswaIfFlat: false, tiers: { ...defTiers }
  };

  const tierKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9+'];

  openModal(`
    <div class="p-6 overflow-y-auto space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">${ex ? 'Edit Program & Fee' : 'Tambah Program Baru'}</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-program" class="space-y-3 text-sm">
        <div class="grid grid-cols-[1fr_auto] gap-2.5 items-end">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Program</label>
            <input name="name" value="${esc(p.name)}" required placeholder="Reguler SD, TKA, UTBK..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Warna</label>
            <input type="color" name="color" value="${esc(p.color || '#2563eb')}" class="w-12 h-10 p-0.5 rounded-xl border border-slate-300 cursor-pointer" />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Default Tipe</label>
            <select name="defaultTipe" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Offline', 'Online', 'Hybrid'].map(t => `<option value="${t}" ${p.defaultTipe === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Default Skema Murid</label>
            <select name="defaultSkema" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Per Pertemuan', 'Paket Bulanan'].map(s => `<option value="${s}" ${p.defaultSkema === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-emerald-700 mb-1">Biaya Murid Default (Rp)</label>
          <input type="number" name="defaultTarifMurid" min="0" value="${Number(p.defaultTarifMurid ?? 35000)}" required class="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50/40 ring-brand" />
          <p class="text-[11px] text-slate-500 mt-1">Otomatis mengisi Tarif Default saat menambah murid baru (tetap bisa diubah per murid jika ada diskon).</p>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Mode Fee Tentor</label>
          <select name="feeMode" onchange="toggleProgramFeeFields()" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            <option value="tiered" ${p.feeMode !== 'flat' ? 'selected' : ''}>Berjenjang (berdasarkan jumlah siswa)</option>
            <option value="flat" ${p.feeMode === 'flat' ? 'selected' : ''}>Flat (nominal tetap per pertemuan)</option>
          </select>
        </div>

        <div id="prg-flat-wrap" class="${p.feeMode === 'flat' ? '' : 'hidden'} p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Fee Tentor Flat / Sesi (Rp)</label>
            <input type="number" name="flatFee" min="0" value="${Number(p.flatFee || 0)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white ring-brand" />
          </div>
          <label class="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input type="checkbox" name="hideSiswaIfFlat" ${p.hideSiswaIfFlat ? 'checked' : ''} class="w-4 h-4 rounded accent-[var(--brand)]" />
            Sembunyikan kolom Jml Siswa pada tabel fee Platinum
          </label>
        </div>

        <div id="prg-tiers-wrap" class="${p.feeMode === 'flat' ? 'hidden' : ''} p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <p class="text-xs font-bold text-slate-700">Fee Tentor Berjenjang (Rp / sesi)</p>
          <div class="grid grid-cols-3 gap-2">
            ${tierKeys.map(tk => `
              <div>
                <label class="block text-[10px] font-bold text-slate-500 mb-0.5">${tk} siswa</label>
                <input type="number" name="tier_${tk}" min="0" value="${Number(p.tiers?.[tk] ?? p.flatFee ?? 30000)}" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs" />
              </div>
            `).join('')}
          </div>
        </div>

        <div class="flex items-center justify-between pt-3 border-t border-slate-100">
          ${ex && list.length > 1 ? `<button type="button" onclick="deleteProgramConfig('${esc(p.id)}')" class="text-xs font-bold text-rose-600">Hapus</button>` : '<span></span>'}
          <div class="flex gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">Simpan Program</button>
          </div>
        </div>
      </form>
    </div>
  `, 'max-w-lg');

  document.getElementById('form-program').onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const tiers = {};
    tierKeys.forEach(tk => { tiers[tk] = Number(form[`tier_${tk}`]?.value || 0); });
    const item = {
      id: ex ? ex.id : generateId('prg'),
      name: form.name.trim(),
      color: form.color.value || '#2563eb',
      defaultTipe: form.defaultTipe.value,
      defaultSkema: form.defaultSkema.value,
      defaultTarifMurid: Number(form.defaultTarifMurid.value || 0),
      feeMode: form.feeMode.value,
      flatFee: Number(form.flatFee.value || tiers['1'] || 0),
      hideSiswaIfFlat: Boolean(form.hideSiswaIfFlat.checked),
      tiers
    };

    const next = [...getProgramConfigList()];
    const idx = next.findIndex(x => x.id === item.id);
    if (idx >= 0) next[idx] = item;
    else next.push(item);
    closeModal();
    await saveSettingKeys({ Program_Config: JSON.stringify(next) }, 'Program & aturan fee disimpan!');
  };
}

function deleteProgramConfig(id) {
  openConfirmModal('Hapus Program?', 'Program ini akan dihapus dari daftar pengaturan.', async () => {
    const next = getProgramConfigList().filter(x => x.id !== id);
    closeModal();
    await saveSettingKeys({ Program_Config: JSON.stringify(next) }, 'Program dihapus.');
  });
}

async function moveDashboardWidget(idx, delta) {
  const cfg = getDashboardConfig();
  const target = idx + delta;
  if (target < 0 || target >= cfg.widgets.length) return;
  const tmp = cfg.widgets[idx];
  cfg.widgets[idx] = cfg.widgets[target];
  cfg.widgets[target] = tmp;
  await saveSettingKeys({ Dashboard_Config: JSON.stringify(cfg) }, 'Urutan widget Dashboard diperbarui.');
}

async function handleLogoUpload(file) {
  if (!file) return;
  try {
    showLoading(true, 'Mengunggah logo ke Google Drive...');
    const comp = await compressImageFile(file, { maxSize: 480, quality: 0.9, keepPng: true });
    await apiPost('uploadAsset', {
      type: 'logo',
      targetId: 'bimbel',
      base64Data: comp.base64Data,
      mimeType: comp.mimeType,
      fileName: comp.fileName,
      oldFileId: STATE.data?.Setting?.Logo_File_ID || '',
      actor: STATE.user.Nama_Tampil
    }, { silent: true });
    await refreshData({ silent: true });
    renderAppShell();
    showToast('Logo bimbel berhasil diunggah!');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    showLoading(false);
  }
}

async function handleLogoDelete() {
  try {
    await apiPost('deleteAsset', {
      type: 'logo',
      targetId: 'bimbel',
      fileId: STATE.data?.Setting?.Logo_File_ID || '',
      actor: STATE.user.Nama_Tampil
    });
    await refreshData({ silent: true });
    renderAppShell();
    showToast('Logo dihapus.');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function handleCleanOldSchedules() {
  openConfirmModal(
    'Bersihkan Jadwal > 3 Bulan?',
    'Semua sesi jadwal yang lebih lama dari 95 hari akan dihapus permanen dari Spreadsheet.',
    async () => {
      try {
        const res = await apiPost('cleanOldSchedules', { actor: STATE.user.Nama_Tampil });
        await refreshData({ silent: true });
        renderAppShell();
        showToast(`${res.removed || 0} jadwal lama berhasil dibersihkan.`);
      } catch (err) {
        showToast(err.message, 'error');
      }
    },
    'Ya, Bersihkan'
  );
}
