/**
 * =========================================================================
 * BIMBEL PLATINUM — TAGIHAN, FEE, MURID, KELOMPOK, MASTER & PENGATURAN (V3.1)
 * =========================================================================
 */

const PENDING_TEMP_IDS = new Set();

function isPendingTempId(id) {
  return PENDING_TEMP_IDS.has(String(id || ''));
}

function getMonthOptionsList(currentYm) {
  const set = new Set();
  const today = new Date();
  for (let i = -6; i <= 2; i++) {
    const d = new Date(today.getFullYear(), today.getMonth() + i, 1);
    set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  if (currentYm) set.add(currentYm);
  (STATE.data?.Jadwal_Sesi || []).forEach(s => {
    if (s.Tanggal && s.Tanggal.length >= 7) set.add(s.Tanggal.slice(0, 7));
  });
  (STATE.data?.Pembayaran || []).forEach(p => {
    if (p.Bulan) set.add(String(p.Bulan).slice(0, 7));
  });
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

function renderProgramBadgeHTML(programName) {
  if (!programName) return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">Tanpa Program</span>`;
  const prg = getProgramByName(programName);
  const hex = normalizeHex(prg?.color || '#475569');
  return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold border border-black/10" style="background:${esc(hex)}18; color:${esc(hex)};">${esc(programName)}</span>`;
}

function buildDefaultWaBillTemplate() {
  return [
    'Halo Ayah/Bunda *{nama}*,',
    'Berikut rincian tagihan bimbingan belajar bulan *{bulan}* di *{bimbel}*:',
    '',
    '• Total Tagihan: *{total}*',
    '• Sudah Dibayar: *{dibayar}*',
    '• Sisa Pembayaran: *{sisa}*',
    '',
    'Pembayaran dapat ditransfer ke:',
    '{bank} — *{rekening}* a.n. {atas_nama}',
    '',
    'Terima kasih atas kepercayaan Ayah/Bunda.'
  ].join('\n');
}

function getSafeAdminOnlyGuard() {
  if (STATE.user?.Role !== 'Admin') {
    return `<div class="bg-white rounded-2xl border border-rose-200 p-8 text-center text-sm font-bold text-rose-600">Halaman ini khusus Administrator.</div>`;
  }
  return '';
}

function rerenderIfTab(tabName) {
  if (STATE.currentTab === tabName) renderCurrentTab();
}

/**
 * =========================================================================
 * 1. TAGIHAN & NOTA PEMBAYARAN
 * =========================================================================
 */
function renderTagihanHTML() {
  const denied = getSafeAdminOnlyGuard();
  if (denied) return denied;

  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const months = getMonthOptionsList(ym);
  const q = normKey(STATE.filters.tagihanSearch);
  const stFilter = STATE.filters.tagihanStatus || '';

  const allBills = calculateStudentBills(ym);
  const totalTagihanAll = allBills.reduce((s, b) => s + b.total, 0);
  const totalMasukAll = allBills.reduce((s, b) => s + b.dibayar, 0);
  const totalSisaAll = allBills.reduce((s, b) => s + b.sisa, 0);
  const countLunas = allBills.filter(b => b.status === 'Lunas').length;

  const bills = allBills
    .filter(b => !stFilter || b.status === stFilter)
    .filter(b => {
      if (!q) return true;
      const gNames = b.groups.map(g => g.Nama_Kelompok).join(' ');
      return normKey(b.murid.Nama).includes(q) ||
        normKey(b.murid.Kelas_Kelompok).includes(q) ||
        normKey(b.murid.Program).includes(q) ||
        normKey(gNames).includes(q);
    })
    .sort((a, b) => b.sisa - a.sisa || String(a.murid.Nama).localeCompare(String(b.murid.Nama)));

  return `
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Total Tagihan (${esc(formatBulanNama(ym))})</p>
        <p class="text-lg sm:text-xl font-extrabold text-slate-900 mt-1 truncate">${formatRp(totalTagihanAll)}</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Sudah Masuk</p>
        <p class="text-lg sm:text-xl font-extrabold text-emerald-700 mt-1 truncate">${formatRp(totalMasukAll)}</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Sisa Piutang</p>
        <p class="text-lg sm:text-xl font-extrabold text-amber-700 mt-1 truncate">${formatRp(totalSisaAll)}</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Status Lunas</p>
        <p class="text-lg sm:text-xl font-extrabold text-brand mt-1">${countLunas} / ${allBills.length}</p>
      </div>
    </div>

    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
      <div class="flex flex-wrap gap-2 flex-1">
        <select onchange="STATE.filters.bulan=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-bold ring-brand">
          ${months.map(m => `<option value="${m}" ${m === ym ? 'selected' : ''}>${esc(formatBulanNama(m))}</option>`).join('')}
        </select>
        <select onchange="STATE.filters.tagihanStatus=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Status</option>
          <option value="Belum" ${stFilter === 'Belum' ? 'selected' : ''}>Belum Bayar</option>
          <option value="DP" ${stFilter === 'DP' ? 'selected' : ''}>DP / Sebagian</option>
          <option value="Lunas" ${stFilter === 'Lunas' ? 'selected' : ''}>Lunas</option>
        </select>
        <input id="tagihan-search-inp" type="search" value="${esc(STATE.filters.tagihanSearch)}"
          oninput="STATE.filters.tagihanSearch=this.value; renderCurrentTab()"
          placeholder="Cari nama murid, kelas, atau kelompok..."
          class="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand" />
      </div>
      <button onclick="exportTagihanCSV()" class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold shrink-0">Export CSV</button>
    </div>

    <div class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
      <table class="w-full text-xs">
        <thead class="bg-slate-900 text-white">
          <tr>
            <th class="p-3 text-left">Murid & Kelompok</th>
            <th class="p-3 text-left">Rincian Tagihan</th>
            <th class="p-3 text-right">Total</th>
            <th class="p-3 text-right">Dibayar</th>
            <th class="p-3 text-right">Sisa</th>
            <th class="p-3 text-center">Status</th>
            <th class="p-3 text-center">Aksi</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          ${bills.length === 0 ? `<tr><td colspan="7" class="p-8 text-center text-slate-400">Tidak ada data tagihan sesuai filter.</td></tr>` : bills.map(b => {
            const m = b.murid;
            const stCls = b.status === 'Lunas'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : (b.status === 'DP' ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-amber-50 text-amber-700 border-amber-200');
            const isOverridden = b.hasPaket && b.payRecord && b.payRecord.Total_Tagihan !== '' && Number(b.payRecord.Total_Tagihan) !== b.autoTotal;

            return `
              <tr class="hover:bg-slate-50/80">
                <td class="p-3 align-top">
                  <div class="font-extrabold text-slate-900">${esc(m.Nama)}</div>
                  <div class="flex flex-wrap gap-1 mt-1">
                    ${b.groups.map(g => `
                      <span class="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700">
                        ${esc(g.Nama_Kelompok)}${g.Skema_Biaya_Kelompok === 'Paket Bulanan' ? ' <span class="text-purple-700">(Paket)</span>' : ''}
                      </span>
                    `).join('')}
                    ${b.groups.length === 0 && m.Kelas_Kelompok ? `<span class="text-[10px] text-slate-500">${esc(m.Kelas_Kelompok)}</span>` : ''}
                  </div>
                </td>
                <td class="p-3 align-top text-[11px] text-slate-600 space-y-0.5">
                  ${b.basePaket > 0 ? `<div>Paket Murid: <b>${formatRp(b.basePaket)}</b></div>` : ''}
                  ${b.totalPaketKelompok > 0 ? `<div>Paket Klp: <b>${formatRp(b.totalPaketKelompok)}</b></div>` : ''}
                  ${b.jmlTertagih > 0 ? `<div>${b.jmlTertagih}x Hadir/Alpa: <b>${formatRp(b.totalPerPertemuan)}</b></div>` : ''}
                  ${b.autoTotal === 0 && b.total === 0 ? `<div class="text-slate-400">Belum ada sesi tertagih</div>` : ''}
                  ${isOverridden ? `<div class="text-[10px] text-purple-700 font-bold">Total disesuaikan manual</div>` : ''}
                </td>
                <td class="p-3 align-top text-right font-extrabold text-slate-900 whitespace-nowrap">${formatRp(b.total)}</td>
                <td class="p-3 align-top text-right font-bold text-emerald-700 whitespace-nowrap">${formatRp(b.dibayar)}</td>
                <td class="p-3 align-top text-right font-extrabold ${b.sisa > 0 ? 'text-rose-600' : 'text-slate-400'} whitespace-nowrap">${formatRp(b.sisa)}</td>
                <td class="p-3 align-top text-center">
                  <span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${stCls}">${esc(b.status)}</span>
                </td>
                <td class="p-3 align-top text-center whitespace-nowrap">
                  <div class="inline-flex items-center gap-1">
                    <button onclick="openPembayaranModal('${esc(m.ID_Murid)}')" class="px-2.5 py-1 rounded-lg bg-brand text-white text-[11px] font-bold">Bayar</button>
                    <button onclick="openNotaModal('${esc(m.ID_Murid)}')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold">Nota</button>
                    <button onclick="sendTagihanWA('${esc(m.ID_Murid)}')" title="Kirim WA" class="px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">WA</button>
                  </div>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function openPembayaranModal(idMurid) {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const bill = calculateStudentBills(ym).find(b => b.murid.ID_Murid === idMurid);
  if (!bill) return showToast('Data tagihan murid tidak ditemukan.', 'error');
  const p = bill.payRecord;

  openModal(`
    <div class="p-5 sm:p-6 overflow-y-auto space-y-4">
      <div class="flex items-start justify-between gap-2">
        <div>
          <h3 class="text-lg font-extrabold text-slate-900">Input Pembayaran</h3>
          <p class="text-xs font-semibold text-slate-500">${esc(bill.murid.Nama)} • ${esc(formatBulanNama(ym))}</p>
        </div>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>

      <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
        ${bill.basePaket > 0 ? `<div class="flex justify-between"><span>Paket Bulanan Murid</span><b>${formatRp(bill.basePaket)}</b></div>` : ''}
        ${bill.totalPaketKelompok > 0 ? `<div class="flex justify-between"><span>Paket Kelompok (${bill.paketGroups.map(g => esc(g.Nama_Kelompok)).join(', ')})</span><b>${formatRp(bill.totalPaketKelompok)}</b></div>` : ''}
        <div class="flex justify-between"><span>Pertemuan (${bill.jmlTertagih}x Hadir/Alpa)</span><b>${formatRp(bill.totalPerPertemuan)}</b></div>
        <div class="flex justify-between pt-1 border-t border-slate-200 font-extrabold text-slate-900">
          <span>Total Hitung Otomatis</span><span>${formatRp(bill.autoTotal)}</span>
        </div>
      </div>

      <form id="form-bayar" class="space-y-3 text-sm">
        ${bill.hasPaket ? `
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Override Total Tagihan (Khusus Paket — Rp)</label>
            <input id="bayar-total-inp" type="number" min="0" name="Total_Tagihan" value="${esc(bill.total)}"
              class="w-full px-3 py-2 rounded-xl border border-purple-300 bg-purple-50/40 ring-brand font-bold" />
            <p class="text-[10px] text-slate-500 mt-0.5">Kosongkan atau biarkan sama jika tidak ada diskon/penyesuaian paket.</p>
          </div>
        ` : `<input id="bayar-total-inp" type="hidden" name="Total_Tagihan" value="${esc(bill.autoTotal)}" />`}

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Sudah Dibayar (Rp) *</label>
            <div class="flex gap-1.5">
              <input id="bayar-nominal-inp" type="number" min="0" required name="Sudah_Dibayar" value="${esc(bill.dibayar)}"
                class="flex-1 px-3 py-2 rounded-xl border border-slate-300 ring-brand font-bold" />
              <button type="button" onclick="const t=document.getElementById('bayar-total-inp').value; document.getElementById('bayar-nominal-inp').value=t;"
                class="px-2.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-extrabold shrink-0">Lunas</button>
            </div>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Tanggal Bayar</label>
            <input type="date" name="Tanggal_Bayar" value="${esc(p?.Tanggal_Bayar || toYMD(new Date()))}"
              class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Metode</label>
            <select name="Metode" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Transfer', 'Tunai', 'QRIS', 'Lainnya'].map(mt => `<option value="${mt}" ${(p?.Metode || 'Transfer') === mt ? 'selected' : ''}>${mt}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Catatan</label>
            <input name="Catatan" value="${esc(p?.Catatan || '')}" placeholder="Opsional..."
              class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <div>
            ${p ? `<button type="button" onclick="deletePembayaran('${esc(p.ID_Bayar)}')" class="px-3 py-2 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold">Reset Record</button>` : ''}
          </div>
          <div class="flex gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-extrabold">Simpan Pembayaran</button>
          </div>
        </div>
      </form>
    </div>
  `, 'max-w-lg');

  document.getElementById('form-bayar').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const totalNum = Math.max(0, Number(fd.Total_Tagihan === '' ? bill.autoTotal : fd.Total_Tagihan) || 0);
    const paidNum = Math.max(0, Number(fd.Sudah_Dibayar || 0) || 0);
    const status = (paidNum >= totalNum && totalNum > 0) ? 'Lunas' : (paidNum > 0 ? 'DP' : 'Belum');

    const rowData = {
      ID_Bayar: p?.ID_Bayar || '',
      Bulan: ym,
      ID_Murid: idMurid,
      Total_Tagihan: totalNum,
      Sudah_Dibayar: paidNum,
      Status_Bayar: status,
      Tanggal_Bayar: fd.Tanggal_Bayar || toYMD(new Date()),
      Metode: fd.Metode || 'Transfer',
      Catatan: fd.Catatan || ''
    };

    const prevList = JSON.parse(JSON.stringify(STATE.data.Pembayaran || []));
    const tempId = rowData.ID_Bayar || `TMP-${generateId('BYR')}`;
    if (!Array.isArray(STATE.data.Pembayaran)) STATE.data.Pembayaran = [];
    const idx = STATE.data.Pembayaran.findIndex(x => x.ID_Bayar === tempId);
    if (idx >= 0) STATE.data.Pembayaran[idx] = { ...rowData, ID_Bayar: tempId };
    else STATE.data.Pembayaran.push({ ...rowData, ID_Bayar: tempId });

    // Modal tutup instan!
    closeModal();
    renderCurrentTab();

    try {
      const saved = await apiPost('upsertRow', { sheet: 'Pembayaran', data: rowData }, { silent: true });
      removeLocalTableRow('Pembayaran', 'ID_Bayar', tempId);
      patchLocalTableRow('Pembayaran', 'ID_Bayar', saved);
      rerenderIfTab('tagihan');
      showToast('Pembayaran tersimpan!');
    } catch (err) {
      STATE.data.Pembayaran = prevList;
      rerenderIfTab('tagihan');
      showToast('Gagal menyimpan pembayaran: ' + err.message, 'error');
    }
  };
}

function deletePembayaran(idBayar) {
  openConfirmModal('Reset Pembayaran?', 'Record pembayaran bulan ini untuk murid tersebut akan dihapus.', async () => {
    const prev = JSON.parse(JSON.stringify(STATE.data.Pembayaran || []));
    removeLocalTableRow('Pembayaran', 'ID_Bayar', idBayar);
    rerenderIfTab('tagihan');
    try {
      await apiPost('deleteRow', { sheet: 'Pembayaran', id: idBayar }, { silent: true });
      showToast('Record pembayaran dihapus.');
    } catch (err) {
      STATE.data.Pembayaran = prev;
      saveDataCache();
      rerenderIfTab('tagihan');
      showToast('Gagal menghapus: ' + err.message, 'error');
    }
  }, 'Hapus');
}

function buildNotaHTML(bill, ym, forExport = false) {
  const st = STATE.data?.Setting || {};
  const logoSrc = getLogoSrc();
  const sesiMap = {};
  (STATE.data?.Jadwal_Sesi || []).forEach(s => { sesiMap[s.ID_Sesi] = s; });

  const billableDetails = bill.mAbs
    .filter(a => BILLABLE_STATUSES.includes(a.Status_Absen))
    .sort((a, b) => (a.Tanggal || '').localeCompare(b.Tanggal || ''));

  return `
    <div style="font-family:'Plus Jakarta Sans',Arial,sans-serif; color:#0f172a; ${forExport ? 'padding:10px;' : ''}">
      <div style="display:flex; align-items:center; justify-content:space-between; border-bottom:3px solid #0f172a; padding-bottom:12px; margin-bottom:14px;">
        <div style="display:flex; align-items:center; gap:12px;">
          ${logoSrc ? `<img src="${esc(logoSrc)}" style="width:54px; height:54px; object-fit:contain; border-radius:10px; border:1px solid #e2e8f0; background:#fff; padding:3px;" />` : ''}
          <div>
            <div style="font-size:18px; font-weight:800;">${esc(st.Nama_Bimbel || 'BIMBEL PLATINUM')}</div>
            ${st.Alamat ? `<div style="font-size:11px; color:#475569;">${esc(st.Alamat)}</div>` : ''}
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:14px; font-weight:800; color:#1d4ed8;">NOTA TAGIHAN</div>
          <div style="font-size:11px; font-weight:700; color:#475569;">${esc(formatBulanNama(ym))}</div>
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; margin-bottom:14px; font-size:12px; gap:12px;">
        <div>
          <div style="color:#64748b; font-size:10px; font-weight:700;">DITAGIHKAN KEPADA:</div>
          <div style="font-weight:800; font-size:14px;">${esc(bill.murid.Nama)}</div>
          <div style="color:#475569;">${esc(bill.groups.map(g => g.Nama_Kelompok).join(', ') || bill.murid.Kelas_Kelompok || '-')}</div>
        </div>
        <div style="text-align:right;">
          <div style="color:#64748b; font-size:10px; font-weight:700;">STATUS:</div>
          <div style="font-weight:800; font-size:14px; color:${bill.status === 'Lunas' ? '#047857' : '#b45309'};">${esc(bill.status.toUpperCase())}</div>
          <div style="color:#64748b; font-size:10px;">Dicetak: ${esc(formatFullDate(toYMD(new Date())))}</div>
        </div>
      </div>

      <table style="width:100%; border-collapse:collapse; font-size:11px; margin-bottom:14px;">
        <thead>
          <tr style="background:#0f172a; color:#fff;">
            <th style="border:1px solid #cbd5e1; padding:6px 8px; text-align:left;">Uraian / Tanggal</th>
            <th style="border:1px solid #cbd5e1; padding:6px 8px; text-align:center;">Ket</th>
            <th style="border:1px solid #cbd5e1; padding:6px 8px; text-align:right;">Nominal</th>
          </tr>
        </thead>
        <tbody>
          ${bill.basePaket > 0 ? `
            <tr>
              <td style="border:1px solid #cbd5e1; padding:6px 8px; font-weight:700;">Paket Bulanan — ${esc(bill.murid.Program || 'Umum')}</td>
              <td style="border:1px solid #cbd5e1; padding:6px 8px; text-align:center;">1 bln</td>
              <td style="border:1px solid #cbd5e1; padding:6px 8px; text-align:right; font-weight:700;">${formatRp(bill.basePaket)}</td>
            </tr>
          ` : ''}
          ${bill.paketGroups.map(g => `
            <tr>
              <td style="border:1px solid #cbd5e1; padding:6px 8px; font-weight:700;">Paket Kelompok — ${esc(g.Nama_Kelompok)}</td>
              <td style="border:1px solid #cbd5e1; padding:6px 8px; text-align:center;">1 bln</td>
              <td style="border:1px solid #cbd5e1; padding:6px 8px; text-align:right; font-weight:700;">${formatRp(g.Tarif_Kelompok)}</td>
            </tr>
          `).join('')}
          ${billableDetails.map(a => {
            const s = sesiMap[a.ID_Sesi];
            const desc = `${formatShortDate(a.Tanggal)}${s ? ` — ${s.Mapel} (${s.Kelas_Kelompok})` : ''}`;
            return `
              <tr>
                <td style="border:1px solid #cbd5e1; padding:5px 8px;">${esc(desc)}</td>
                <td style="border:1px solid #cbd5e1; padding:5px 8px; text-align:center;">${esc(a.Status_Absen)}</td>
                <td style="border:1px solid #cbd5e1; padding:5px 8px; text-align:right;">${Number(a.Nominal_Tagihan) > 0 ? formatRp(a.Nominal_Tagihan) : 'Paket'}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
        <tfoot>
          <tr style="background:#f8fafc; font-weight:800;">
            <td colspan="2" style="border:1px solid #cbd5e1; padding:6px 8px; text-align:right;">Total Tagihan</td>
            <td style="border:1px solid #cbd5e1; padding:6px 8px; text-align:right;">${formatRp(bill.total)}</td>
          </tr>
          <tr style="background:#ecfdf5; font-weight:700; color:#065f46;">
            <td colspan="2" style="border:1px solid #cbd5e1; padding:6px 8px; text-align:right;">Sudah Dibayar</td>
            <td style="border:1px solid #cbd5e1; padding:6px 8px; text-align:right;">${formatRp(bill.dibayar)}</td>
          </tr>
          <tr style="background:#fffbeb; font-weight:800; color:#92400e;">
            <td colspan="2" style="border:1px solid #cbd5e1; padding:7px 8px; text-align:right;">Sisa Pembayaran</td>
            <td style="border:1px solid #cbd5e1; padding:7px 8px; text-align:right;">${formatRp(bill.sisa)}</td>
          </tr>
        </tfoot>
      </table>

      ${(st.Nama_Bank || st.No_Rekening) ? `
        <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:10px; padding:10px 12px; font-size:11px;">
          <div style="font-weight:800; margin-bottom:2px;">Informasi Pembayaran:</div>
          <div>${esc(st.Nama_Bank || '-')} — <b>${esc(st.No_Rekening || '-')}</b> a.n. ${esc(st.Atas_Nama || '-')}</div>
        </div>
      ` : ''}
    </div>
  `;
}

function openNotaModal(idMurid) {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const bill = calculateStudentBills(ym).find(b => b.murid.ID_Murid === idMurid);
  if (!bill) return;

  ensureLogoDataUrlReady().catch(() => {});
  openModal(`
    <div class="p-5 sm:p-6 overflow-y-auto space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-base font-extrabold text-slate-900">Pratinjau Nota</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <div class="border border-slate-200 rounded-2xl p-4 bg-white">
        ${buildNotaHTML(bill, ym, false)}
      </div>
      <div class="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
        <button onclick="exportNotaImage('${esc(idMurid)}', 'png')" class="px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold">Unduh PNG</button>
        <button onclick="exportNotaImage('${esc(idMurid)}', 'pdf')" class="px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold">Unduh PDF</button>
        <button onclick="sendTagihanWA('${esc(idMurid)}')" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Kirim WA</button>
      </div>
    </div>
  `, 'max-w-xl');
}

async function exportNotaImage(idMurid, mode = 'png') {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const bill = calculateStudentBills(ym).find(b => b.murid.ID_Murid === idMurid);
  if (!bill) return;
  try {
    showLoading(true, `Menyiapkan nota (${mode.toUpperCase()})...`);
    await ensureLogoDataUrlReady();
    const canvas = await renderOffscreenToCanvas(buildNotaHTML(bill, ym, true), 680);
    const fname = `Nota_${bill.murid.Nama.replace(/\s+/g, '_')}_${ym}`;
    if (mode === 'pdf') {
      exportCanvasToPDF(canvas, `${fname}.pdf`, { orientation: 'portrait' });
    } else {
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `${fname}.png`;
      a.click();
    }
    showToast(`Nota ${mode.toUpperCase()} berhasil diunduh!`);
  } catch (err) {
    showToast('Gagal export nota: ' + err.message, 'error');
  } finally {
    showLoading(false);
  }
}

function sendTagihanWA(idMurid) {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const bill = calculateStudentBills(ym).find(b => b.murid.ID_Murid === idMurid);
  if (!bill) return;
  const st = STATE.data?.Setting || {};
  const tpl = st.Template_WA_Tagihan || buildDefaultWaBillTemplate();
  const msg = tpl
    .replace(/\{nama\}/g, bill.murid.Nama)
    .replace(/\{bulan\}/g, formatBulanNama(ym))
    .replace(/\{total\}/g, formatRp(bill.total))
    .replace(/\{dibayar\}/g, formatRp(bill.dibayar))
    .replace(/\{sisa\}/g, formatRp(bill.sisa))
    .replace(/\{bank\}/g, st.Nama_Bank || '-')
    .replace(/\{rekening\}/g, st.No_Rekening || '-')
    .replace(/\{atas_nama\}/g, st.Atas_Nama || '-')
    .replace(/\{bimbel\}/g, st.Nama_Bimbel || 'BIMBEL PLATINUM');

  const phone = formatWaNumber(bill.murid.No_WA);
  if (!phone) {
    copyText(msg, 'Nomor WA murid kosong — pesan tagihan disalin!');
    return;
  }
  window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
}

function exportTagihanCSV() {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const bills = calculateStudentBills(ym);
  const rows = bills.map(b => [
    b.murid.Nama,
    b.groups.map(g => g.Nama_Kelompok).join('; ') || b.murid.Kelas_Kelompok || '-',
    b.murid.Program || '-',
    b.jmlTertagih,
    b.basePaket + b.totalPaketKelompok,
    b.totalPerPertemuan,
    b.total,
    b.dibayar,
    b.sisa,
    b.status
  ]);
  exportCSV(`Tagihan_${ym}.csv`, ['Nama Murid', 'Kelompok', 'Program', 'Pertemuan', 'Paket', 'Per Pertemuan', 'Total', 'Dibayar', 'Sisa', 'Status'], rows);
}

/**
 * =========================================================================
 * 2. FEE PENGAJAR (TABEL PLATINUM, RINCIAN, MANUAL & OVERRIDE)
 * =========================================================================
 */
function renderFeeHTML() {
  const isAdmin = STATE.user?.Role === 'Admin';
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const months = getMonthOptionsList(ym);
  const feeMode = STATE.filters.feeMode || 'platinum';
  const targetPgj = isAdmin ? (STATE.filters.feePengajar || '') : STATE.user.ID_Pengajar;

  const pgjList = (STATE.data?.Pengajar || []).slice().sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));
  const feeReports = getTeacherFeeData(ym, targetPgj);
  const grandTotalFee = feeReports.reduce((s, r) => s + r.totalFee, 0);
  const grandTotalPertemuan = feeReports.reduce((s, r) => s + r.totalPertemuan, 0);

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
      <div class="flex flex-wrap items-center gap-2">
        <select onchange="STATE.filters.bulan=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-bold ring-brand">
          ${months.map(m => `<option value="${m}" ${m === ym ? 'selected' : ''}>${esc(formatBulanNama(m))}</option>`).join('')}
        </select>
        ${isAdmin ? `
          <select onchange="STATE.filters.feePengajar=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
            <option value="">Semua Pengajar</option>
            ${pgjList.map(p => `<option value="${esc(p.ID_Pengajar)}" ${targetPgj === p.ID_Pengajar ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
          </select>
        ` : ''}
        <div class="inline-flex rounded-xl border border-slate-200 p-0.5 bg-slate-50">
          <button onclick="STATE.filters.feeMode='platinum'; renderCurrentTab()" class="px-3 py-1.5 rounded-lg text-xs font-bold ${feeMode === 'platinum' ? 'bg-brand text-white' : 'text-slate-600'}">Tabel Platinum</button>
          <button onclick="STATE.filters.feeMode='detail'; renderCurrentTab()" class="px-3 py-1.5 rounded-lg text-xs font-bold ${feeMode === 'detail' ? 'bg-brand text-white' : 'text-slate-600'}">Rincian Sesi</button>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        ${isAdmin ? `
          <button onclick="openManualFeeModal()" class="px-3 py-2 rounded-xl bg-brand text-white text-xs font-bold">+ Baris Manual</button>
        ` : ''}
        <button onclick="exportFeeCSV()" class="px-3 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold">CSV</button>
        <button onclick="exportFeeDocument('png')" class="px-3 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold">PNG</button>
        <button onclick="exportFeeDocument('pdf')" class="px-3 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold">PDF</button>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-3">
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Total Pertemuan (${esc(formatBulanNama(ym))})</p>
        <p class="text-2xl font-extrabold text-slate-900 mt-0.5">${grandTotalPertemuan}</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Total Fee Pengajar</p>
        <p class="text-2xl font-extrabold text-emerald-700 mt-0.5 truncate">${formatRp(grandTotalFee)}</p>
      </div>
    </div>

    <div class="space-y-4">
      ${feeReports.filter(r => targetPgj || r.platinumRows.length > 0).length === 0 ? `
        <div class="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
          Belum ada sesi selesai / fee tercatat pada bulan ${esc(formatBulanNama(ym))}.
        </div>
      ` : feeReports.filter(r => targetPgj || r.platinumRows.length > 0).map(r => buildTeacherFeeCardHTML(r, ym, feeMode, isAdmin)).join('')}
    </div>
  `;
}

function buildTeacherFeeCardHTML(report, ym, feeMode, isAdmin, forExport = false) {
  const p = report.pengajar;
  return `
    <div class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden ${forExport ? 'mb-5' : ''}">
      <div class="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2.5">
          <span class="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0" style="background:${esc(p.Warna_Hex || '#cbd5e1')}"></span>
          <div>
            <h4 class="text-sm font-extrabold text-slate-900">${esc(p.Nama)}</h4>
            <p class="text-[11px] font-semibold text-slate-500">${esc(formatBulanNama(ym))} • ${report.totalPertemuan} pertemuan</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-sm sm:text-base font-extrabold text-emerald-700">${formatRp(report.totalFee)}</span>
          ${!forExport ? `
            <button onclick="copyFeeWA('${esc(p.ID_Pengajar)}')" class="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">Salin WA</button>
          ` : ''}
        </div>
      </div>

      <div class="p-4 overflow-x-auto space-y-3">
        ${feeMode === 'platinum' || forExport ? `
          <table class="platinum-fee-table">
            <thead>
              <tr>
                <th style="width:36px;">No</th>
                <th style="text-align:left;">Kelas / Kelompok</th>
                <th style="text-align:left;">Mapel</th>
                <th>Jml Siswa</th>
                <th>Pertemuan</th>
                <th style="text-align:right;">Fee / Sesi</th>
                <th style="text-align:right;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${report.platinumRows.length === 0 ? `<tr><td colspan="7" style="text-align:center; color:#94a3b8; padding:18px;">Belum ada data fee.</td></tr>` : report.platinumRows.map((row, idx) => `
                <tr>
                  <td style="text-align:center;">${idx + 1}</td>
                  <td style="font-weight:700;">${esc(row.kelas)}${row.isManual ? ' <span style="font-size:10px; color:#7c3aed;">(Manual)</span>' : ''}</td>
                  <td>${esc(row.mapel)}</td>
                  <td style="text-align:center;">${row.jmlSiswa === '' ? '—' : esc(row.jmlSiswa)}</td>
                  <td style="text-align:center; font-weight:700;">${row.jmlPertemuan}</td>
                  <td style="text-align:right;">${formatRp(row.fee)}</td>
                  <td style="text-align:right; font-weight:700;">${formatRp(row.total)}</td>
                </tr>
              `).join('')}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="4" style="text-align:right;">TOTAL</td>
                <td style="text-align:center;">${report.totalPertemuan}</td>
                <td></td>
                <td style="text-align:right;">${formatRp(report.totalFee)}</td>
              </tr>
            </tfoot>
          </table>

          ${isAdmin && !forExport && report.manualRows.length > 0 ? `
            <div class="pt-2 space-y-1.5">
              <p class="text-[11px] font-bold text-slate-500">Baris Manual / Bonus:</p>
              <div class="flex flex-wrap gap-1.5">
                ${report.manualRows.map(mr => `
                  <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-50 border border-purple-200 text-purple-800 text-[11px] font-bold">
                    ${esc(mr.kelas)} (${mr.jmlPertemuan}×${formatRp(mr.fee)})
                    <button type="button" onclick="deleteManualFeeRow('${esc(mr.id)}')" class="text-rose-600 hover:text-rose-800">×</button>
                  </span>
                `).join('')}
              </div>
            </div>
          ` : ''}
        ` : `
          <table class="w-full text-xs border-collapse">
            <thead class="bg-slate-900 text-white">
              <tr>
                <th class="p-2.5 text-left">Tanggal</th>
                <th class="p-2.5 text-left">Kelas & Mapel</th>
                <th class="p-2.5 text-center">Siswa</th>
                <th class="p-2.5 text-right">Fee</th>
                ${isAdmin ? `<th class="p-2.5 text-center">Aksi</th>` : ''}
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${report.details.length === 0 ? `<tr><td colspan="${isAdmin ? 5 : 4}" class="p-6 text-center text-slate-400">Tidak ada sesi selesai.</td></tr>` : report.details.map(d => `
                <tr>
                  <td class="p-2.5 whitespace-nowrap">${esc(formatShortDate(d.sesi.Tanggal))}<div class="text-[10px] text-slate-400">${esc(formatTimeRange(d.sesi.Jam_Mulai, d.sesi.Jam_Selesai))}</div></td>
                  <td class="p-2.5">
                    <div class="font-bold text-slate-900">${esc(d.sesi.Kelas_Kelompok)} • ${esc(d.calc.mapelLabel)}</div>
                    ${d.calc.isOverride ? `<span class="text-[10px] font-bold text-purple-700">Override manual</span>` : ''}
                  </td>
                  <td class="p-2.5 text-center font-bold">${d.calc.displaySiswa === '' ? '—' : esc(d.calc.displaySiswa)}</td>
                  <td class="p-2.5 text-right font-extrabold text-emerald-700">${formatRp(d.calc.fee)}</td>
                  ${isAdmin ? `<td class="p-2.5 text-center"><button onclick="openSessionFeeOverrideModal('${esc(d.sesi.ID_Sesi)}')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold">Edit</button></td>` : ''}
                </tr>
              `).join('')}
            </tbody>
          </table>
        `}
      </div>
    </div>
  `;
}

function openManualFeeModal() {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const pgjList = (STATE.data?.Pengajar || []).slice().sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));
  const initPgj = STATE.filters.feePengajar || '';

  openModal(`
    <div class="p-5 sm:p-6 space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-extrabold text-slate-900">Tambah Baris Fee Manual / Bonus</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-manual-fee" class="space-y-3 text-sm">
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Pengajar *</label>
          <select name="idPengajar" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            <option value="">-- Pilih Pengajar --</option>
            ${pgjList.map(p => `<option value="${esc(p.ID_Pengajar)}" ${p.ID_Pengajar === initPgj ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
          </select>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Keterangan / Kelas *</label>
            <input name="kelas" required placeholder="Misal: Bonus Tryout / Kelas Pengganti" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Mapel (Opsional)</label>
            <input name="mapel" placeholder="-" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>
        <div class="grid grid-cols-3 gap-2.5">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Jml Siswa</label>
            <input name="jmlSiswa" placeholder="Opsional" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Pertemuan *</label>
            <input type="number" min="1" name="jmlPertemuan" required value="1" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Fee / Sesi (Rp) *</label>
            <input type="number" min="0" name="fee" required value="0" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-brand text-white text-xs font-extrabold">Simpan</button>
        </div>
      </form>
    </div>
  `, 'max-w-lg');

  document.getElementById('form-manual-fee').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const prevRaw = STATE.data.Setting.Manual_Fee_Rows || '';
    const rows = getManualFeeRows();
    rows.push({
      id: generateId('MF'),
      bulan: ym,
      idPengajar: fd.idPengajar,
      kelas: fd.kelas.trim(),
      mapel: fd.mapel.trim() || '-',
      jmlSiswa: fd.jmlSiswa.trim(),
      jmlPertemuan: Number(fd.jmlPertemuan || 1),
      fee: Number(fd.fee || 0)
    });
    const jsonStr = JSON.stringify(rows);
    STATE.data.Setting.Manual_Fee_Rows = jsonStr;
    saveDataCache();
    closeModal();
    renderCurrentTab();

    try {
      await apiPost('saveSettings', { settings: { Manual_Fee_Rows: jsonStr } }, { silent: true });
      showToast('Baris fee manual ditambahkan!');
    } catch (err) {
      STATE.data.Setting.Manual_Fee_Rows = prevRaw;
      saveDataCache();
      rerenderIfTab('fee');
      showToast('Gagal menyimpan: ' + err.message, 'error');
    }
  };
}

function deleteManualFeeRow(id) {
  openConfirmModal('Hapus Baris Manual?', 'Baris tambahan ini akan dihapus dari rekap fee.', async () => {
    const prevRaw = STATE.data.Setting.Manual_Fee_Rows || '';
    const rows = getManualFeeRows().filter(r => r.id !== id);
    const jsonStr = JSON.stringify(rows);
    STATE.data.Setting.Manual_Fee_Rows = jsonStr;
    saveDataCache();
    rerenderIfTab('fee');
    try {
      await apiPost('saveSettings', { settings: { Manual_Fee_Rows: jsonStr } }, { silent: true });
      showToast('Baris manual dihapus.');
    } catch (err) {
      STATE.data.Setting.Manual_Fee_Rows = prevRaw;
      saveDataCache();
      rerenderIfTab('fee');
      showToast('Gagal menghapus: ' + err.message, 'error');
    }
  }, 'Hapus');
}

function openSessionFeeOverrideModal(idSesi) {
  const sesi = (STATE.data?.Jadwal_Sesi || []).find(s => s.ID_Sesi === idSesi);
  if (!sesi) return;
  const calc = calculateSessionFee(sesi);

  openModal(`
    <div class="p-5 sm:p-6 space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-lg font-extrabold text-slate-900">Override Fee Sesi</h3>
          <p class="text-xs text-slate-500">${esc(sesi.Kelas_Kelompok)} • ${esc(formatShortDate(sesi.Tanggal))}</p>
        </div>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-ov-fee" class="space-y-3 text-sm">
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Label Mapel</label>
          <input name="mapel" value="${esc(calc.mapelLabel)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Tampilan Jml Siswa</label>
            <input name="siswa" value="${esc(calc.displaySiswa)}" placeholder="Kosong = sembunyi" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Fee Sesi (Rp) *</label>
            <input type="number" min="0" name="fee" required value="${esc(calc.fee)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand font-bold" />
          </div>
        </div>
        <div class="flex flex-wrap justify-between gap-2 pt-3 border-t border-slate-100">
          <div>
            ${calc.isOverride ? `<button type="button" onclick="resetSessionFeeOverride('${esc(idSesi)}')" class="px-3 py-2 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold">Kembalikan Otomatis</button>` : ''}
          </div>
          <div class="flex gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-brand text-white text-xs font-extrabold">Simpan</button>
          </div>
        </div>
      </form>
    </div>
  `, 'max-w-md');

  document.getElementById('form-ov-fee').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const prevRaw = STATE.data.Setting.Session_Fee_Overrides || '';
    const map = getSessionFeeOverridesMap();
    map[idSesi] = { mapel: fd.mapel.trim(), siswa: fd.siswa.trim(), fee: Number(fd.fee || 0) };
    const jsonStr = JSON.stringify(map);
    STATE.data.Setting.Session_Fee_Overrides = jsonStr;
    saveDataCache();
    closeModal();
    renderCurrentTab();
    try {
      await apiPost('saveSettings', { settings: { Session_Fee_Overrides: jsonStr } }, { silent: true });
      showToast('Fee sesi berhasil disesuaikan!');
    } catch (err) {
      STATE.data.Setting.Session_Fee_Overrides = prevRaw;
      saveDataCache();
      rerenderIfTab('fee');
      showToast('Gagal menyimpan: ' + err.message, 'error');
    }
  };
}

async function resetSessionFeeOverride(idSesi) {
  const prevRaw = STATE.data.Setting.Session_Fee_Overrides || '';
  const map = getSessionFeeOverridesMap();
  delete map[idSesi];
  const jsonStr = JSON.stringify(map);
  STATE.data.Setting.Session_Fee_Overrides = jsonStr;
  saveDataCache();
  closeModal();
  renderCurrentTab();
  try {
    await apiPost('saveSettings', { settings: { Session_Fee_Overrides: jsonStr } }, { silent: true });
    showToast('Fee dikembalikan ke hitung otomatis.');
  } catch (err) {
    STATE.data.Setting.Session_Fee_Overrides = prevRaw;
    saveDataCache();
    rerenderIfTab('fee');
    showToast(err.message, 'error');
  }
}

function copyFeeWA(idPengajar) {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const report = getTeacherFeeData(ym, idPengajar)[0];
  if (!report) return;
  const st = STATE.data?.Setting || {};
  const lines = [
    `*REKAP FEE PENGAJAR — ${st.Nama_Bimbel || 'BIMBEL PLATINUM'}*`,
    `Nama: *${report.pengajar.Nama}*`,
    `Periode: ${formatBulanNama(ym)}`,
    ''
  ];
  report.platinumRows.forEach((r, i) => {
    lines.push(`${i + 1}. ${r.kelas} (${r.mapel}) — ${r.jmlPertemuan}×${formatRp(r.fee)} = *${formatRp(r.total)}*`);
  });
  lines.push('', `*TOTAL: ${report.totalPertemuan} pertemuan | ${formatRp(report.totalFee)}*`);
  copyText(lines.join('\n'), 'Rekap fee WA disalin!');
}

function exportFeeCSV() {
  const isAdmin = STATE.user?.Role === 'Admin';
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const targetPgj = isAdmin ? (STATE.filters.feePengajar || '') : STATE.user.ID_Pengajar;
  const reports = getTeacherFeeData(ym, targetPgj);
  const rows = [];
  reports.forEach(rep => {
    rep.platinumRows.forEach(r => {
      rows.push([rep.pengajar.Nama, r.kelas, r.mapel, r.jmlSiswa, r.jmlPertemuan, r.fee, r.total]);
    });
  });
  exportCSV(`Fee_Pengajar_${ym}.csv`, ['Pengajar', 'Kelas', 'Mapel', 'Jml Siswa', 'Pertemuan', 'Fee/Sesi', 'Total'], rows);
}

async function exportFeeDocument(mode = 'png') {
  const isAdmin = STATE.user?.Role === 'Admin';
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const targetPgj = isAdmin ? (STATE.filters.feePengajar || '') : STATE.user.ID_Pengajar;
  const reports = getTeacherFeeData(ym, targetPgj).filter(r => targetPgj || r.platinumRows.length > 0);
  if (reports.length === 0) return showToast('Tidak ada data fee untuk diekspor.', 'warning');

  try {
    showLoading(true, `Menyiapkan ${mode.toUpperCase()} Fee Pengajar...`);
    await ensureLogoDataUrlReady();
    const st = STATE.data?.Setting || {};
    const logoSrc = getLogoSrc();
    const html = `
      <div style="font-family:'Plus Jakarta Sans',Arial,sans-serif; color:#0f172a;">
        <div style="display:flex; align-items:center; justify-content:space-between; border-bottom:3px solid #0f172a; padding-bottom:12px; margin-bottom:18px;">
          <div style="display:flex; align-items:center; gap:12px;">
            ${logoSrc ? `<img src="${esc(logoSrc)}" style="width:56px; height:56px; object-fit:contain; border-radius:10px; border:1px solid #e2e8f0; background:#fff; padding:3px;" />` : ''}
            <div>
              <div style="font-size:20px; font-weight:800;">${esc(st.Nama_Bimbel || 'BIMBEL PLATINUM')}</div>
              <div style="font-size:12px; font-weight:700; color:#475569;">REKAP FEE PENGAJAR • ${esc(formatBulanNama(ym).toUpperCase())}</div>
            </div>
          </div>
          <div style="font-size:11px; color:#64748b; font-weight:700;">Dicetak: ${esc(formatFullDate(toYMD(new Date())))}</div>
        </div>
        ${reports.map(r => buildTeacherFeeCardHTML(r, ym, 'platinum', false, true)).join('')}
      </div>
    `;
    const canvas = await renderOffscreenToCanvas(html, 980);
    if (mode === 'pdf') exportCanvasToPDF(canvas, `Fee_Pengajar_${ym}.pdf`, { orientation: 'portrait' });
    else {
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `Fee_Pengajar_${ym}.png`;
      a.click();
    }
    showToast(`Rekap Fee (${mode.toUpperCase()}) berhasil diunduh!`);
  } catch (err) {
    showToast('Gagal export fee: ' + err.message, 'error');
  } finally {
    showLoading(false);
  }
}

/**
 * =========================================================================
 * 3. DATA MURID (MULTI-KELOMPOK + PILIH MAPEL PER KELOMPOK)
 * =========================================================================
 */
function renderMuridHTML() {
  const denied = getSafeAdminOnlyGuard();
  if (denied) return denied;

  const q = normKey(STATE.filters.muridSearch);
  const prgFilter = STATE.filters.muridProgram || '';
  const stFilter = STATE.filters.muridStatus ?? 'Aktif';
  const programNames = Array.from(new Set([
    ...getProgramNames(),
    ...(STATE.data?.Murid || []).map(m => m.Program).filter(Boolean)
  ]));

  const list = (STATE.data?.Murid || [])
    .filter(m => !stFilter || m.Status === stFilter)
    .filter(m => !prgFilter || normKey(m.Program) === normKey(prgFilter))
    .filter(m => {
      if (!q) return true;
      const gNames = getKelompokOfMurid(m.ID_Murid).map(g => g.Nama_Kelompok).join(' ');
      return normKey(m.Nama).includes(q) || normKey(m.Kelas_Kelompok).includes(q) || normKey(m.No_WA).includes(q) || normKey(gNames).includes(q);
    })
    .sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
      <div class="flex flex-wrap gap-2 flex-1">
        <input id="murid-search-inp" type="search" value="${esc(STATE.filters.muridSearch)}"
          oninput="STATE.filters.muridSearch=this.value; renderCurrentTab()"
          placeholder="Cari nama murid, kelompok, atau WA..."
          class="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand" />
        <select onchange="STATE.filters.muridProgram=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Program</option>
          ${programNames.map(p => `<option value="${esc(p)}" ${prgFilter === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
        </select>
        <select onchange="STATE.filters.muridStatus=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="Aktif" ${stFilter === 'Aktif' ? 'selected' : ''}>Aktif</option>
          <option value="Nonaktif" ${stFilter === 'Nonaktif' ? 'selected' : ''}>Nonaktif</option>
          <option value="" ${stFilter === '' ? 'selected' : ''}>Semua Status</option>
        </select>
      </div>
      <button onclick="openMuridModal()" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-extrabold shrink-0">+ Tambah Murid</button>
    </div>

    ${list.length === 0 ? `
      <div class="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">Belum ada data murid sesuai filter.</div>
    ` : `
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        ${list.map(m => {
          const groups = getKelompokOfMurid(m.ID_Murid);
          const pending = isPendingTempId(m.ID_Murid);
          const hasPaketG = groups.some(g => g.Skema_Biaya_Kelompok === 'Paket Bulanan');
          const needsComplete = (Number(m.Tarif_Default || 0) === 0 && !hasPaketG) || !String(m.No_WA || '').trim() || String(m.Preferensi_Waktu || '').includes('PERLU DILENGKAPI');

          return `
            <div class="bg-white rounded-2xl border ${needsComplete ? 'border-amber-300' : 'border-slate-200'} p-4 shadow-xs flex flex-col justify-between gap-3 ${pending ? 'opacity-75' : ''}">
              <div class="space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <h4 class="text-sm font-extrabold text-slate-900 truncate">${esc(m.Nama)}</h4>
                    <p class="text-[11px] text-slate-500">${esc(m.Jenjang || 'Jenjang -')} • ${esc(m.Tipe_Kelas || 'Offline')}</p>
                  </div>
                  ${pending ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 shrink-0">Menyimpan...</span>` : renderProgramBadgeHTML(m.Program)}
                </div>

                ${groups.length > 0 ? `
                  <div class="flex flex-wrap gap-1">
                    ${groups.map(g => {
                      const customMapel = getMuridMapelInKelompok(g, m.ID_Murid);
                      const mapelLabel = customMapel && customMapel.length ? ` (${customMapel.join(', ')})` : '';
                      return `<span class="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700">${esc(g.Nama_Kelompok)}${esc(mapelLabel)}</span>`;
                    }).join('')}
                  </div>
                ` : (m.Kelas_Kelompok ? `<p class="text-[11px] text-slate-500">Kelas: <b>${esc(m.Kelas_Kelompok)}</b></p>` : '')}

                <div class="text-xs text-slate-600 flex items-center justify-between pt-1 border-t border-slate-100">
                  <span>${esc(m.Skema_Biaya || 'Per Pertemuan')}</span>
                  <b class="text-slate-900">${formatRp(m.Tarif_Default || 0)}</b>
                </div>

                ${needsComplete ? `<p class="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-1 rounded-lg">⚠ Perlu dilengkapi tarif / kontak</p>` : ''}
              </div>

              <div class="flex items-center justify-between gap-2 pt-1">
                <span class="text-[11px] font-semibold text-slate-500 truncate">${esc(m.No_WA || 'Tanpa WA')}</span>
                <div class="flex gap-1.5 shrink-0">
                  <button ${pending ? 'disabled' : ''} onclick="openMuridModal('${esc(m.ID_Murid)}')" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-xs font-bold">Edit</button>
                  <button ${pending ? 'disabled' : ''} onclick="deleteMurid('${esc(m.ID_Murid)}')" class="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-rose-700 text-xs font-bold">Hapus</button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;
}

function buildMuridKelompokChecklistHTML() {
  const st = window.__muridFormState;
  if (!st) return '';
  const klpList = getKelompokList()
    .filter(k => k.Status !== 'Nonaktif' || st.kelompokIds.has(k.ID_Kelompok))
    .sort((a, b) => compareKelasNatural(a.Nama_Kelompok, b.Nama_Kelompok));

  if (klpList.length === 0) {
    return `<p class="text-xs text-slate-400 italic">Belum ada kelompok belajar aktif. Buat dulu di menu Kelompok Belajar.</p>`;
  }

  return klpList.map(k => {
    const checked = st.kelompokIds.has(k.ID_Kelompok);
    const mapels = getKelompokMapelList(k);
    const selectedMapels = st.mapelByKelompok[k.ID_Kelompok] || [];
    const isAllMode = selectedMapels.length === 0;

    return `
      <div class="rounded-xl border ${checked ? 'border-brand bg-brand-soft/40' : 'border-slate-200 bg-slate-50/50'} p-2.5 space-y-2">
        <label class="flex items-center justify-between gap-2 cursor-pointer">
          <span class="flex items-center gap-2 min-w-0">
            <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleMuridFormKelompok('${esc(k.ID_Kelompok)}', this.checked)"
              class="w-4 h-4 rounded accent-[var(--brand)] shrink-0" />
            <span class="text-xs font-extrabold text-slate-900 truncate">${esc(k.Nama_Kelompok)}</span>
          </span>
          <span class="text-[10px] font-bold text-slate-500 shrink-0">${esc(k.Program || '-')}</span>
        </label>

        ${checked && mapels.length > 0 ? `
          <div class="pl-6 space-y-1">
            <p class="text-[10px] font-bold text-slate-500">Mapel yang diambil di kelompok ini:</p>
            <div class="flex flex-wrap gap-1">
              <button type="button" onclick="setMuridFormMapelAll('${esc(k.ID_Kelompok)}')"
                class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${isAllMode ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-300'}">
                Semua Mapel
              </button>
              ${mapels.map(mp => {
                const active = selectedMapels.some(x => normKey(x) === normKey(mp));
                return `
                  <button type="button" data-klp="${esc(k.ID_Kelompok)}" data-mp="${esc(mp)}"
                    onclick="toggleMuridFormMapel(this.dataset.klp, this.dataset.mp)"
                    class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${active ? 'bg-brand text-white border-brand' : 'bg-white text-slate-600 border-slate-300'}">
                    ${esc(mp)}
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

function toggleMuridFormKelompok(idKlp, checked) {
  const st = window.__muridFormState;
  if (!st) return;
  if (checked) st.kelompokIds.add(idKlp);
  else st.kelompokIds.delete(idKlp);
  const el = document.getElementById('murid-klp-checklist');
  if (el) el.innerHTML = buildMuridKelompokChecklistHTML();
}

function setMuridFormMapelAll(idKlp) {
  const st = window.__muridFormState;
  if (!st) return;
  st.mapelByKelompok[idKlp] = [];
  const el = document.getElementById('murid-klp-checklist');
  if (el) el.innerHTML = buildMuridKelompokChecklistHTML();
}

function toggleMuridFormMapel(idKlp, mapelName) {
  const st = window.__muridFormState;
  if (!st) return;
  const cur = Array.isArray(st.mapelByKelompok[idKlp]) ? [...st.mapelByKelompok[idKlp]] : [];
  const idx = cur.findIndex(x => normKey(x) === normKey(mapelName));
  if (idx >= 0) cur.splice(idx, 1);
  else cur.push(mapelName);
  st.mapelByKelompok[idKlp] = cur;
  const el = document.getElementById('murid-klp-checklist');
  if (el) el.innerHTML = buildMuridKelompokChecklistHTML();
}

function openMuridModal(idMurid = '') {
  const m = idMurid ? (STATE.data?.Murid || []).find(x => x.ID_Murid === idMurid) : null;
  const programNames = getProgramNames();
  const initGroups = m ? getKelompokOfMurid(m.ID_Murid) : [];

  const mapelByKelompok = {};
  initGroups.forEach(g => {
    const custom = getMuridMapelInKelompok(g, m.ID_Murid);
    mapelByKelompok[g.ID_Kelompok] = Array.isArray(custom) ? [...custom] : [];
  });

  window.__muridFormState = {
    kelompokIds: new Set(initGroups.map(g => g.ID_Kelompok)),
    mapelByKelompok
  };

  // PENTING: Default Program DIKOSONGKAN saat menambah murid baru!
  const initProgram = m ? (m.Program || '') : '';

  openModal(`
    <div class="p-5 sm:p-6 overflow-y-auto space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-extrabold text-slate-900">${m ? 'Edit Data Murid' : 'Tambah Murid Baru'}</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>

      <form id="form-murid" class="space-y-3 text-sm">
        <input type="hidden" name="ID_Murid" value="${esc(m?.ID_Murid || '')}" />

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Murid *</label>
            <input name="Nama" required value="${esc(m?.Nama || '')}" placeholder="Nama lengkap..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Jenjang / Kelas Sekolah</label>
            <input name="Jenjang" value="${esc(m?.Jenjang || '')}" placeholder="Misal: SD 4, SMP 8, SMA 11" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Program *</label>
            <select id="mrd-program-sel" name="Program" required onchange="onMuridProgramChange(this.value)" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              <option value="">-- Pilih Program --</option>
              ${programNames.map(p => `<option value="${esc(p)}" ${normKey(initProgram) === normKey(p) ? 'selected' : ''}>${esc(p)}</option>`).join('')}
              ${initProgram && !programNames.some(p => normKey(p) === normKey(initProgram)) ? `<option value="${esc(initProgram)}" selected>${esc(initProgram)}</option>` : ''}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Tipe Kelas</label>
            <select id="mrd-tipe-sel" name="Tipe_Kelas" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Offline', 'Online', 'Hybrid'].map(t => `<option value="${t}" ${(m?.Tipe_Kelas || 'Offline') === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Status</label>
            <select name="Status" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Aktif', 'Nonaktif'].map(st => `<option value="${st}" ${(m?.Status || 'Aktif') === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Skema Biaya Murid</label>
            <select id="mrd-skema-sel" name="Skema_Biaya" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Per Pertemuan', 'Paket Bulanan'].map(sk => `<option value="${sk}" ${(m?.Skema_Biaya || 'Per Pertemuan') === sk ? 'selected' : ''}>${sk}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Tarif Default (Rp)</label>
            <input id="mrd-tarif-inp" type="number" min="0" name="Tarif_Default" value="${esc(m ? (m.Tarif_Default ?? 0) : 0)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand font-bold" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Orang Tua</label>
            <input name="Nama_Ortu" value="${esc(m?.Nama_Ortu || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">No. WA (Ortu / Siswa)</label>
            <input name="No_WA" value="${esc(m?.No_WA || '')}" placeholder="08..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>

        <div class="space-y-2 pt-2 border-t border-slate-100">
          <div class="flex items-center justify-between">
            <label class="text-xs font-extrabold text-slate-800">Kelompok Belajar & Pilihan Mapel</label>
            <span class="text-[10px] text-slate-400">Kosongkan mapel = ikut Semua Mapel</span>
          </div>
          <div id="murid-klp-checklist" class="space-y-1.5 max-h-52 overflow-y-auto pr-1">
            ${buildMuridKelompokChecklistHTML()}
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Catatan</label>
          <input name="Catatan" value="${esc(m?.Catatan || '')}" placeholder="Catatan tambahan..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>

        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-extrabold">Simpan Murid</button>
        </div>
      </form>
    </div>
  `, 'max-w-2xl');

  document.getElementById('form-murid').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const selState = window.__muridFormState || { kelompokIds: new Set(), mapelByKelompok: {} };
    const kelompokIds = Array.from(selState.kelompokIds);
    const mapelByKelompok = {};
    kelompokIds.forEach(kid => {
      mapelByKelompok[kid] = selState.mapelByKelompok[kid] || [];
    });

    const firstKlpName = kelompokIds.length ? (getKelompokById(kelompokIds[0])?.Nama_Kelompok || '') : '';
    const muridData = {
      ID_Murid: fd.ID_Murid || '',
      Nama: fd.Nama.trim(),
      Jenjang: fd.Jenjang.trim(),
      Kelas_Kelompok: firstKlpName || (m?.Kelas_Kelompok || ''),
      Program: fd.Program,
      Tipe_Kelas: fd.Tipe_Kelas || 'Offline',
      Skema_Biaya: fd.Skema_Biaya || 'Per Pertemuan',
      Tarif_Default: Number(fd.Tarif_Default || 0),
      Nama_Ortu: fd.Nama_Ortu.trim(),
      No_WA: fd.No_WA.trim(),
      Preferensi_Waktu: m?.Preferensi_Waktu && !m.Preferensi_Waktu.includes('PERLU DILENGKAPI') ? m.Preferensi_Waktu : '',
      Status: fd.Status || 'Aktif',
      Catatan: fd.Catatan.trim()
    };

    const prevMurid = JSON.parse(JSON.stringify(STATE.data.Murid || []));
    const prevKelompok = JSON.parse(JSON.stringify(STATE.data.Kelompok || []));
    const isNew = !muridData.ID_Murid;
    const tempId = isNew ? `TMP-${generateId('MRD')}` : muridData.ID_Murid;

    // Optimistic update + tutup modal INSTAN!
    const optRow = { ...muridData, ID_Murid: tempId };
    if (isNew) {
      PENDING_TEMP_IDS.add(tempId);
      STATE.data.Murid.push(optRow);
    } else {
      patchLocalTableRow('Murid', 'ID_Murid', optRow);
    }

    // Update keanggotaan & mapel lokal agar langsung terlihat
    (STATE.data.Kelompok || []).forEach(k => {
      const members = parseIdList(k.Anggota_IDs);
      const shouldHave = kelompokIds.includes(k.ID_Kelompok);
      const mapObj = parseMapelAnggotaMap(k);
      if (shouldHave && !members.includes(tempId)) members.push(tempId);
      else if (!shouldHave && members.includes(tempId)) {
        const filtered = members.filter(x => x !== tempId);
        k.Anggota_IDs = serializeIdList(filtered);
        delete mapObj[tempId];
        k.Mapel_Anggota_JSON = Object.keys(mapObj).length ? JSON.stringify(mapObj) : '';
        return;
      }
      k.Anggota_IDs = serializeIdList(members);
      if (shouldHave) {
        const selM = mapelByKelompok[k.ID_Kelompok] || [];
        if (selM.length > 0) mapObj[tempId] = selM;
        else delete mapObj[tempId];
        k.Mapel_Anggota_JSON = Object.keys(mapObj).length ? JSON.stringify(mapObj) : '';
      }
    });

    closeModal();
    window.__muridFormState = null;
    renderCurrentTab();

    try {
      const res = await apiPost('saveMuridWithKelompok', {
        data: muridData,
        kelompokIds,
        mapelByKelompok
      }, { silent: true });

      PENDING_TEMP_IDS.delete(tempId);
      if (isNew) removeLocalTableRow('Murid', 'ID_Murid', tempId);
      if (res?.murid) patchLocalTableRow('Murid', 'ID_Murid', res.murid);
      if (Array.isArray(res?.kelompok)) STATE.data.Kelompok = res.kelompok;
      saveDataCache();
      renderCurrentTab();
      showToast('Data murid tersimpan!');
    } catch (err) {
      PENDING_TEMP_IDS.delete(tempId);
      STATE.data.Murid = prevMurid;
      STATE.data.Kelompok = prevKelompok;
      saveDataCache();
      renderCurrentTab();
      showToast('Gagal menyimpan murid: ' + err.message, 'error');
    }
  };
}

function onMuridProgramChange(programName) {
  const prg = getProgramByName(programName);
  if (!prg) return;
  const tipeEl = document.getElementById('mrd-tipe-sel');
  const skemaEl = document.getElementById('mrd-skema-sel');
  const tarifEl = document.getElementById('mrd-tarif-inp');
  if (tipeEl && prg.defaultTipe) tipeEl.value = prg.defaultTipe;
  if (skemaEl && prg.defaultSkema) skemaEl.value = prg.defaultSkema;
  if (tarifEl && Number(tarifEl.value || 0) === 0 && Number(prg.defaultTarifMurid || 0) > 0) {
    tarifEl.value = prg.defaultTarifMurid;
  }
}

function deleteMurid(idMurid) {
  const m = (STATE.data?.Murid || []).find(x => x.ID_Murid === idMurid);
  openConfirmModal('Hapus Data Murid?', `Murid "${m?.Nama || ''}" akan dihapus dari database dan dikeluarkan dari semua kelompok.`, async () => {
    const prevMurid = JSON.parse(JSON.stringify(STATE.data.Murid || []));
    const prevKlp = JSON.parse(JSON.stringify(STATE.data.Kelompok || []));
    removeLocalTableRow('Murid', 'ID_Murid', idMurid);
    (STATE.data.Kelompok || []).forEach(k => {
      const ids = parseIdList(k.Anggota_IDs).filter(x => x !== idMurid);
      k.Anggota_IDs = serializeIdList(ids);
      const mapObj = parseMapelAnggotaMap(k);
      if (mapObj[idMurid]) {
        delete mapObj[idMurid];
        k.Mapel_Anggota_JSON = Object.keys(mapObj).length ? JSON.stringify(mapObj) : '';
      }
    });
    rerenderIfTab('murid');

    try {
      const res = await apiPost('deleteRow', { sheet: 'Murid', id: idMurid }, { silent: true });
      if (Array.isArray(res?.kelompok)) STATE.data.Kelompok = res.kelompok;
      saveDataCache();
      showToast('Murid berhasil dihapus.');
    } catch (err) {
      STATE.data.Murid = prevMurid;
      STATE.data.Kelompok = prevKlp;
      saveDataCache();
      rerenderIfTab('murid');
      showToast('Gagal menghapus: ' + err.message, 'error');
    }
  }, 'Hapus');
}

/**
 * =========================================================================
 * 4. KELOMPOK BELAJAR (MAPEL KELOMPOK & MAPEL KHUSUS PER ANGGOTA)
 * =========================================================================
 */
function renderKelompokHTML() {
  const denied = getSafeAdminOnlyGuard();
  if (denied) return denied;

  const q = normKey(STATE.filters.kelompokSearch);
  const prgFilter = STATE.filters.kelompokProgram || '';
  const stFilter = STATE.filters.kelompokStatus ?? 'Aktif';
  const programNames = Array.from(new Set([
    ...getProgramNames(),
    ...getKelompokList().map(k => k.Program).filter(Boolean)
  ]));

  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[p.ID_Pengajar] = p.Nama; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[r.ID_Ruangan] = r.Nama_Ruang; });

  const list = getKelompokList()
    .filter(k => !stFilter || (k.Status || 'Aktif') === stFilter)
    .filter(k => !prgFilter || normKey(k.Program) === normKey(prgFilter))
    .filter(k => !q || normKey(k.Nama_Kelompok).includes(q) || normKey(k.Program).includes(q) || normKey(k.Daftar_Mapel).includes(q))
    .sort((a, b) => compareKelasNatural(a.Nama_Kelompok, b.Nama_Kelompok));

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
      <div class="flex flex-wrap gap-2 flex-1">
        <input id="kelompok-search-inp" type="search" value="${esc(STATE.filters.kelompokSearch)}"
          oninput="STATE.filters.kelompokSearch=this.value; renderCurrentTab()"
          placeholder="Cari nama kelompok atau mapel..."
          class="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand" />
        <select onchange="STATE.filters.kelompokProgram=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Program</option>
          ${programNames.map(p => `<option value="${esc(p)}" ${prgFilter === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
        </select>
        <select onchange="STATE.filters.kelompokStatus=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="Aktif" ${stFilter === 'Aktif' ? 'selected' : ''}>Aktif</option>
          <option value="Nonaktif" ${stFilter === 'Nonaktif' ? 'selected' : ''}>Nonaktif</option>
          <option value="" ${stFilter === '' ? 'selected' : ''}>Semua Status</option>
        </select>
      </div>
      <button onclick="openKelompokModal()" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-extrabold shrink-0">+ Tambah Kelompok</button>
    </div>

    ${list.length === 0 ? `
      <div class="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">Belum ada kelompok belajar sesuai filter.</div>
    ` : `
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        ${list.map(k => {
          const members = parseIdList(k.Anggota_IDs);
          const mapels = getKelompokMapelList(k);
          const customCount = Object.keys(parseMapelAnggotaMap(k)).filter(id => members.includes(id)).length;
          const pending = isPendingTempId(k.ID_Kelompok);

          return `
            <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3 ${pending ? 'opacity-75' : ''}">
              <div class="space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <h4 class="text-base font-extrabold text-slate-900 truncate">${esc(k.Nama_Kelompok)}</h4>
                    <p class="text-[11px] text-slate-500">${esc(k.Tipe_Kelas || 'Offline')} • ${members.length} siswa${customCount > 0 ? ` <span class="text-amber-700 font-bold">(${customCount} mapel khusus)</span>` : ''}</p>
                  </div>
                  ${pending ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">Menyimpan...</span>` : renderProgramBadgeHTML(k.Program)}
                </div>

                ${mapels.length > 0 ? `
                  <div class="flex flex-wrap gap-1">
                    ${mapels.map(mp => `<span class="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700">${esc(mp)}</span>`).join('')}
                  </div>
                ` : `<p class="text-[11px] text-slate-400 italic">Daftar mapel belum diatur</p>`}

                <div class="text-[11px] text-slate-600 space-y-0.5 pt-1 border-t border-slate-100">
                  <div>Pengajar Default: <b>${esc(pgjMap[k.Default_Pengajar] || '—')}</b>${k.Default_Ruangan ? ` • ${esc(rngMap[k.Default_Ruangan] || '')}` : ''}</div>
                  <div>Skema: <b>${esc(k.Skema_Biaya_Kelompok || 'Ikut Murid')}</b>${Number(k.Tarif_Kelompok) > 0 ? ` • ${formatRp(k.Tarif_Kelompok)}` : ''}</div>
                </div>
              </div>

              <div class="flex items-center justify-between gap-1.5 pt-1">
                <button ${pending ? 'disabled' : ''} onclick="openKelompokMembersModal('${esc(k.ID_Kelompok)}')"
                  class="flex-1 py-1.5 px-2.5 rounded-lg bg-brand-soft hover:bg-blue-100 disabled:opacity-40 text-brand text-xs font-extrabold">
                  Anggota & Mapel (${members.length})
                </button>
                <button ${pending ? 'disabled' : ''} onclick="openKelompokModal('${esc(k.ID_Kelompok)}')" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-xs font-bold">Edit</button>
                <button ${pending ? 'disabled' : ''} onclick="deleteKelompok('${esc(k.ID_Kelompok)}')" class="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-rose-700 text-xs font-bold">Hapus</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;
}

function openKelompokModal(idKelompok = '') {
  const k = idKelompok ? getKelompokById(idKelompok) : null;
  const programNames = getProgramNames();
  const pgjList = (STATE.data?.Pengajar || []).filter(p => p.Status !== 'Nonaktif' || p.ID_Pengajar === k?.Default_Pengajar)
    .sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));
  const rngList = (STATE.data?.Ruangan || []).filter(r => r.Status !== 'Nonaktif' || r.ID_Ruangan === k?.Default_Ruangan);

  // PENTING: Default Program & Default Pengajar DIKOSONGKAN saat menambah kelompok baru!
  const initProgram = k ? (k.Program || '') : '';
  const initPengajar = k ? (k.Default_Pengajar || '') : '';

  openModal(`
    <div class="p-5 sm:p-6 overflow-y-auto space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-extrabold text-slate-900">${k ? 'Edit Kelompok Belajar' : 'Tambah Kelompok Belajar'}</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>

      <form id="form-kelompok" class="space-y-3 text-sm">
        <input type="hidden" name="ID_Kelompok" value="${esc(k?.ID_Kelompok || '')}" />

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Kelompok / Kelas *</label>
            <input name="Nama_Kelompok" required value="${esc(k?.Nama_Kelompok || '')}" placeholder="Misal: 4A, 9B, 11 IPA" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Program *</label>
            <select name="Program" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              <option value="">-- Pilih Program --</option>
              ${programNames.map(p => `<option value="${esc(p)}" ${normKey(initProgram) === normKey(p) ? 'selected' : ''}>${esc(p)}</option>`).join('')}
              ${initProgram && !programNames.some(p => normKey(p) === normKey(initProgram)) ? `<option value="${esc(initProgram)}" selected>${esc(initProgram)}</option>` : ''}
            </select>
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Daftar Mata Pelajaran Kelompok (pisahkan koma)</label>
          <input name="Daftar_Mapel" value="${esc(k?.Daftar_Mapel || '')}" placeholder="Misal: Matematika, Fisika, Kimia, B. Inggris"
            class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          <p class="text-[10px] text-slate-500 mt-0.5">Dipakai untuk pilihan mapel per siswa (jika tiap anggota mengambil mapel berbeda) dan Rekap Program.</p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Tipe Kelas</label>
            <select name="Tipe_Kelas" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Offline', 'Online', 'Hybrid'].map(t => `<option value="${t}" ${(k?.Tipe_Kelas || 'Offline') === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Pengajar Default</label>
            <select name="Default_Pengajar" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              <option value="">— Kosongkan —</option>
              ${pgjList.map(p => `<option value="${esc(p.ID_Pengajar)}" ${p.ID_Pengajar === initPengajar ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Ruangan Default</label>
            <select name="Default_Ruangan" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              <option value="">— Kosongkan —</option>
              ${rngList.map(r => `<option value="${esc(r.ID_Ruangan)}" ${r.ID_Ruangan === k?.Default_Ruangan ? 'selected' : ''}>${esc(r.Nama_Ruang)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Skema Biaya Kelompok</label>
            <select name="Skema_Biaya_Kelompok" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Ikut Murid', 'Per Pertemuan', 'Paket Bulanan'].map(sk => `<option value="${sk}" ${(k?.Skema_Biaya_Kelompok || 'Ikut Murid') === sk ? 'selected' : ''}>${sk}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Tarif Kelompok (Rp)</label>
            <input type="number" min="0" name="Tarif_Kelompok" value="${esc(k?.Tarif_Kelompok ?? 0)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand font-bold" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Status</label>
            <select name="Status" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Aktif', 'Nonaktif'].map(st => `<option value="${st}" ${(k?.Status || 'Aktif') === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Catatan</label>
          <input name="Catatan" value="${esc(k?.Catatan || '')}" placeholder="Opsional..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>

        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-extrabold">Simpan Kelompok</button>
        </div>
      </form>
    </div>
  `, 'max-w-xl');

  document.getElementById('form-kelompok').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const data = {
      ID_Kelompok: fd.ID_Kelompok || '',
      Nama_Kelompok: fd.Nama_Kelompok.trim(),
      Program: fd.Program,
      Tipe_Kelas: fd.Tipe_Kelas || 'Offline',
      Default_Pengajar: fd.Default_Pengajar || '',
      Default_Ruangan: fd.Default_Ruangan || '',
      Skema_Biaya_Kelompok: fd.Skema_Biaya_Kelompok || 'Ikut Murid',
      Tarif_Kelompok: Number(fd.Tarif_Kelompok || 0),
      Anggota_IDs: k?.Anggota_IDs || '',
      Daftar_Mapel: serializeMapelList(fd.Daftar_Mapel),
      Mapel_Anggota_JSON: k?.Mapel_Anggota_JSON || '',
      Status: fd.Status || 'Aktif',
      Catatan: fd.Catatan.trim()
    };

    const prevKlp = JSON.parse(JSON.stringify(STATE.data.Kelompok || []));
    const prevJadwal = JSON.parse(JSON.stringify(STATE.data.Jadwal_Sesi || []));
    const prevMurid = JSON.parse(JSON.stringify(STATE.data.Murid || []));
    const isNew = !data.ID_Kelompok;
    const tempId = isNew ? `TMP-${generateId('KLP')}` : data.ID_Kelompok;

    if (isNew) {
      PENDING_TEMP_IDS.add(tempId);
      STATE.data.Kelompok.push({ ...data, ID_Kelompok: tempId });
    } else {
      patchLocalTableRow('Kelompok', 'ID_Kelompok', data);
    }

    closeModal();
    renderCurrentTab();

    try {
      const res = await apiPost('saveKelompok', { data }, { silent: true });
      PENDING_TEMP_IDS.delete(tempId);
      if (isNew) removeLocalTableRow('Kelompok', 'ID_Kelompok', tempId);
      if (res?.kelompok) patchLocalTableRow('Kelompok', 'ID_Kelompok', res.kelompok);
      if (Array.isArray(res?.jadwalAll)) STATE.data.Jadwal_Sesi = res.jadwalAll;
      if (Array.isArray(res?.muridAll)) STATE.data.Murid = res.muridAll;
      saveDataCache();
      renderCurrentTab();
      showToast(res?.cascadeRenamed ? 'Kelompok disimpan & nama kelas di jadwal ikut diperbarui!' : 'Kelompok tersimpan!');
    } catch (err) {
      PENDING_TEMP_IDS.delete(tempId);
      STATE.data.Kelompok = prevKlp;
      STATE.data.Jadwal_Sesi = prevJadwal;
      STATE.data.Murid = prevMurid;
      saveDataCache();
      renderCurrentTab();
      showToast('Gagal menyimpan kelompok: ' + err.message, 'error');
    }
  };
}

function openKelompokMembersModal(idKelompok) {
  const k = getKelompokById(idKelompok);
  if (!k) return;
  const mapels = getKelompokMapelList(k);
  window.__klpMemberState = {
    idKelompok,
    klp: k,
    mapels,
    search: '',
    memberIds: new Set(parseIdList(k.Anggota_IDs)),
    mapelMap: parseMapelAnggotaMap(k)
  };

  openModal(`
    <div class="p-5 sm:p-6 overflow-y-auto space-y-4">
      <div class="flex items-start justify-between gap-2">
        <div>
          <h3 class="text-lg font-extrabold text-slate-900">Anggota & Mapel — ${esc(k.Nama_Kelompok)}</h3>
          <p class="text-[11px] text-slate-500">Centang siswa untuk bergabung. Jika tiap siswa berbeda mapel, pilih chip mapel di bawah namanya.</p>
        </div>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>

      ${mapels.length === 0 ? `
        <div class="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
          ℹ️ Kelompok ini belum memiliki <b>Daftar Mapel</b>. Isi di tombol <b>Edit</b> agar Anda dapat membedakan mapel tiap siswa.
        </div>
      ` : `
        <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span class="font-bold text-slate-500">Mapel Kelompok:</span>
          ${mapels.map(m => `<span class="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-bold text-slate-700">${esc(m)}</span>`).join('')}
        </div>
      `}

      <input id="member-picker-search" type="search" placeholder="Cari nama murid..."
        oninput="window.__klpMemberState.search=this.value; renderMemberPickerListOnly();"
        class="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm ring-brand" />

      <div id="member-picker-list" class="space-y-2 max-h-80 overflow-y-auto pr-1"></div>

      <div class="flex items-center justify-between pt-3 border-t border-slate-100">
        <span id="member-picker-count" class="text-xs font-bold text-slate-600"></span>
        <div class="flex gap-2">
          <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
          <button type="button" onclick="saveKelompokMembers()" class="px-5 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-extrabold">Simpan Anggota</button>
        </div>
      </div>
    </div>
  `, 'max-w-2xl');

  renderMemberPickerListOnly();
}

function renderMemberPickerListOnly() {
  const st = window.__klpMemberState;
  const listEl = document.getElementById('member-picker-list');
  const cntEl = document.getElementById('member-picker-count');
  if (!st || !listEl) return;

  const q = normKey(st.search);
  const allMurid = (STATE.data?.Murid || [])
    .filter(m => m.Status !== 'Nonaktif' || st.memberIds.has(m.ID_Murid))
    .filter(m => !q || normKey(m.Nama).includes(q) || normKey(m.Program).includes(q))
    .sort((a, b) => {
      const aIn = st.memberIds.has(a.ID_Murid) ? 0 : 1;
      const bIn = st.memberIds.has(b.ID_Murid) ? 0 : 1;
      return aIn - bIn || String(a.Nama).localeCompare(String(b.Nama));
    });

  if (cntEl) cntEl.textContent = `${st.memberIds.size} siswa dipilih`;

  if (allMurid.length === 0) {
    listEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-6">Murid tidak ditemukan.</p>`;
    return;
  }

  listEl.innerHTML = allMurid.map(m => {
    const checked = st.memberIds.has(m.ID_Murid);
    const chosen = Array.isArray(st.mapelMap[m.ID_Murid]) ? st.mapelMap[m.ID_Murid] : [];
    const isAllMode = chosen.length === 0;

    return `
      <div class="rounded-xl border ${checked ? 'border-brand bg-brand-soft/40' : 'border-slate-200 bg-white'} p-2.5 space-y-2">
        <label class="flex items-center justify-between gap-2 cursor-pointer">
          <span class="flex items-center gap-2.5 min-w-0">
            <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleKlpMember('${esc(m.ID_Murid)}', this.checked)"
              class="w-4 h-4 rounded accent-[var(--brand)] shrink-0" />
            <span class="min-w-0">
              <span class="block text-xs sm:text-sm font-extrabold text-slate-900 truncate">${esc(m.Nama)}</span>
              <span class="block text-[10px] text-slate-500">${esc(m.Jenjang || '-')} • ${esc(m.Program || 'Tanpa Program')}</span>
            </span>
          </span>
          ${checked && !isAllMode ? `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">${chosen.length} mapel</span>` : ''}
        </label>

        ${checked && st.mapels.length > 0 ? `
          <div class="pl-6 flex flex-wrap items-center gap-1">
            <button type="button" onclick="setKlpMemberMapelAll('${esc(m.ID_Murid)}')"
              class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${isAllMode ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-300'}">
              Semua Mapel
            </button>
            ${st.mapels.map(mp => {
              const active = chosen.some(x => normKey(x) === normKey(mp));
              return `
                <button type="button" data-mid="${esc(m.ID_Murid)}" data-mp="${esc(mp)}"
                  onclick="toggleKlpMemberMapel(this.dataset.mid, this.dataset.mp)"
                  class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${active ? 'bg-brand text-white border-brand' : 'bg-white text-slate-600 border-slate-300'}">
                  ${esc(mp)}
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

function toggleKlpMember(idMurid, checked) {
  const st = window.__klpMemberState;
  if (!st) return;
  if (checked) st.memberIds.add(idMurid);
  else {
    st.memberIds.delete(idMurid);
    delete st.mapelMap[idMurid];
  }
  renderMemberPickerListOnly();
}

function setKlpMemberMapelAll(idMurid) {
  const st = window.__klpMemberState;
  if (!st) return;
  delete st.mapelMap[idMurid];
  renderMemberPickerListOnly();
}

function toggleKlpMemberMapel(idMurid, mapelName) {
  const st = window.__klpMemberState;
  if (!st) return;
  const cur = Array.isArray(st.mapelMap[idMurid]) ? [...st.mapelMap[idMurid]] : [];
  const idx = cur.findIndex(x => normKey(x) === normKey(mapelName));
  if (idx >= 0) cur.splice(idx, 1);
  else cur.push(mapelName);
  if (cur.length === 0) delete st.mapelMap[idMurid];
  else st.mapelMap[idMurid] = cur;
  renderMemberPickerListOnly();
}

async function saveKelompokMembers() {
  const st = window.__klpMemberState;
  if (!st) return;
  const k = getKelompokById(st.idKelompok);
  if (!k) return;

  const cleanMap = {};
  st.memberIds.forEach(mid => {
    if (Array.isArray(st.mapelMap[mid]) && st.mapelMap[mid].length > 0) {
      cleanMap[mid] = st.mapelMap[mid];
    }
  });

  const updated = {
    ...k,
    Anggota_IDs: serializeIdList(Array.from(st.memberIds)),
    Mapel_Anggota_JSON: Object.keys(cleanMap).length ? JSON.stringify(cleanMap) : ''
  };

  const prev = JSON.parse(JSON.stringify(k));
  patchLocalTableRow('Kelompok', 'ID_Kelompok', updated);
  window.__klpMemberState = null;
  closeModal();
  renderCurrentTab();

  try {
    const res = await apiPost('saveKelompok', { data: updated }, { silent: true });
    if (res?.kelompok) patchLocalTableRow('Kelompok', 'ID_Kelompok', res.kelompok);
    saveDataCache();
    rerenderIfTab('kelompok');
    showToast('Anggota & mapel kelompok tersimpan!');
  } catch (err) {
    patchLocalTableRow('Kelompok', 'ID_Kelompok', prev);
    rerenderIfTab('kelompok');
    showToast('Gagal menyimpan anggota: ' + err.message, 'error');
  }
}

function deleteKelompok(idKelompok) {
  const k = getKelompokById(idKelompok);
  openConfirmModal('Hapus Kelompok?', `Kelompok "${k?.Nama_Kelompok || ''}" akan dihapus. Riwayat jadwal lama tetap aman.`, async () => {
    const prevKlp = JSON.parse(JSON.stringify(STATE.data.Kelompok || []));
    const prevJadwal = JSON.parse(JSON.stringify(STATE.data.Jadwal_Sesi || []));
    removeLocalTableRow('Kelompok', 'ID_Kelompok', idKelompok);
    rerenderIfTab('kelompok');
    try {
      const res = await apiPost('deleteRow', { sheet: 'Kelompok', id: idKelompok }, { silent: true });
      if (Array.isArray(res?.jadwalAll)) STATE.data.Jadwal_Sesi = res.jadwalAll;
      saveDataCache();
      showToast('Kelompok berhasil dihapus.');
    } catch (err) {
      STATE.data.Kelompok = prevKlp;
      STATE.data.Jadwal_Sesi = prevJadwal;
      saveDataCache();
      rerenderIfTab('kelompok');
      showToast('Gagal menghapus: ' + err.message, 'error');
    }
  }, 'Hapus');
}

/**
 * =========================================================================
 * 5. MASTER DATA (PENGAJAR, RUANGAN, AKUN LOGIN)
 * =========================================================================
 */
function renderMasterHTML() {
  const denied = getSafeAdminOnlyGuard();
  if (denied) return denied;

  const tab = STATE.filters.masterTab || 'pengajar';
  const tabs = [
    { id: 'pengajar', label: `Pengajar (${(STATE.data?.Pengajar || []).length})` },
    { id: 'ruangan', label: `Ruangan (${(STATE.data?.Ruangan || []).length})` },
    { id: 'users', label: `Akun Login (${(STATE.data?.Users || []).length})` }
  ];

  let body = '';
  if (tab === 'pengajar') body = renderMasterPengajarHTML();
  else if (tab === 'ruangan') body = renderMasterRuanganHTML();
  else body = renderMasterUsersHTML();

  return `
    <div class="flex flex-wrap items-center justify-between gap-2 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs">
      <div class="flex flex-wrap gap-1.5">
        ${tabs.map(t => `
          <button onclick="STATE.filters.masterTab='${t.id}'; renderCurrentTab()"
            class="px-3.5 py-2 rounded-xl text-xs font-bold ${tab === t.id ? 'bg-brand text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'}">
            ${esc(t.label)}
          </button>
        `).join('')}
      </div>
      <div class="pr-1">
        ${tab === 'pengajar' ? `<button onclick="openPengajarModal()" class="px-3.5 py-2 rounded-xl bg-brand text-white text-xs font-extrabold">+ Pengajar</button>` : ''}
        ${tab === 'ruangan' ? `<button onclick="openRuanganModal()" class="px-3.5 py-2 rounded-xl bg-brand text-white text-xs font-extrabold">+ Ruangan</button>` : ''}
        ${tab === 'users' ? `<button onclick="openUserModal()" class="px-3.5 py-2 rounded-xl bg-brand text-white text-xs font-extrabold">+ Akun Login</button>` : ''}
      </div>
    </div>
    ${body}
  `;
}

function renderMasterPengajarHTML() {
  const list = (STATE.data?.Pengajar || []).slice().sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));
  const userByPgj = {};
  (STATE.data?.Users || []).forEach(u => {
    if (u.ID_Pengajar) userByPgj[u.ID_Pengajar] = u;
  });

  if (list.length === 0) return `<div class="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">Belum ada data pengajar.</div>`;

  return `
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
      ${list.map(p => {
        const hex = normalizeHex(p.Warna_Hex || '#38bdf8');
        const init = String(p.Nama || 'P').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
        const linkedUser = userByPgj[p.ID_Pengajar];
        const pending = isPendingTempId(p.ID_Pengajar);

        return `
          <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3 ${pending ? 'opacity-75' : ''}">
            <div class="flex items-start gap-3">
              <div class="w-11 h-11 rounded-xl font-extrabold text-sm flex items-center justify-center shrink-0 border border-black/10"
                style="background:${esc(hex)}; color:${getContrastColor(hex)};">${esc(init)}</div>
              <div class="min-w-0 flex-1">
                <h4 class="text-sm font-extrabold text-slate-900 truncate">${esc(p.Nama)}</h4>
                <p class="text-[11px] text-slate-500 truncate">${esc(p.Mapel_Utama || 'Semua Mapel')} • ${esc(p.Status || 'Aktif')}</p>
                <div class="mt-1">
                  ${linkedUser
                    ? `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">Akun: @${esc(linkedUser.Username)}</span>`
                    : `<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold">Belum ditautkan</span>`
                  }
                </div>
              </div>
            </div>

            <div class="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-100">
              <span class="text-[11px] text-slate-500 truncate">${esc(p.No_WA || 'Tanpa WA')}</span>
              <div class="flex gap-1.5 shrink-0">
                ${!linkedUser && !pending ? `<button onclick="openUserModal('', '${esc(p.ID_Pengajar)}')" class="px-2.5 py-1 rounded-lg bg-brand-soft text-brand text-[11px] font-bold">+ Akun</button>` : ''}
                <button ${pending ? 'disabled' : ''} onclick="openPengajarModal('${esc(p.ID_Pengajar)}')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold">Edit</button>
                <button ${pending ? 'disabled' : ''} onclick="deleteMasterRow('Pengajar', 'ID_Pengajar', '${esc(p.ID_Pengajar)}', '${esc(p.Nama)}')" class="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold">Hapus</button>
              </div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function openPengajarModal(idPengajar = '') {
  const p = idPengajar ? (STATE.data?.Pengajar || []).find(x => x.ID_Pengajar === idPengajar) : null;
  const defHex = p?.Warna_Hex || getRecommendedTeacherColors('', 1)[0]?.hex || '#38bdf8';

  openModal(`
    <div class="p-5 sm:p-6 overflow-y-auto space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-extrabold text-slate-900">${p ? 'Edit Pengajar' : 'Tambah Pengajar'}</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-pengajar" class="space-y-3 text-sm">
        <input type="hidden" name="ID_Pengajar" value="${esc(p?.ID_Pengajar || '')}" />
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Pengajar *</label>
            <input name="Nama" required value="${esc(p?.Nama || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Mapel Utama</label>
            <input name="Mapel_Utama" value="${esc(p?.Mapel_Utama || '')}" placeholder="Matematika, IPA..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">No. WA</label>
            <input name="No_WA" value="${esc(p?.No_WA || '')}" placeholder="08..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Status</label>
            <select name="Status" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Aktif', 'Nonaktif'].map(st => `<option value="${st}" ${(p?.Status || 'Aktif') === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>
        </div>
        ${renderColorPickerBlock('pgj', defHex, p?.ID_Pengajar || '', 'Warna Pengajar di Jadwal')}
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-brand text-white text-xs font-extrabold">Simpan</button>
        </div>
      </form>
    </div>
  `, 'max-w-lg');

  updateColorPickerUI('pgj', defHex, p?.ID_Pengajar || '');

  document.getElementById('form-pengajar').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const data = {
      ID_Pengajar: fd.ID_Pengajar || '',
      Nama: fd.Nama.trim(),
      Mapel_Utama: fd.Mapel_Utama.trim(),
      No_WA: fd.No_WA.trim(),
      Warna_Hex: normalizeHex(fd.Warna_Hex || defHex),
      Status: fd.Status || 'Aktif'
    };

    const prev = JSON.parse(JSON.stringify(STATE.data.Pengajar || []));
    const isNew = !data.ID_Pengajar;
    const tempId = isNew ? `TMP-${generateId('PGJ')}` : data.ID_Pengajar;
    if (isNew) {
      PENDING_TEMP_IDS.add(tempId);
      STATE.data.Pengajar.push({ ...data, ID_Pengajar: tempId });
    } else {
      patchLocalTableRow('Pengajar', 'ID_Pengajar', data);
    }
    closeModal();
    renderCurrentTab();

    try {
      const saved = await apiPost('upsertRow', { sheet: 'Pengajar', data }, { silent: true });
      PENDING_TEMP_IDS.delete(tempId);
      if (isNew) removeLocalTableRow('Pengajar', 'ID_Pengajar', tempId);
      patchLocalTableRow('Pengajar', 'ID_Pengajar', saved);
      rerenderIfTab('master');
      showToast('Data pengajar tersimpan!');
    } catch (err) {
      PENDING_TEMP_IDS.delete(tempId);
      STATE.data.Pengajar = prev;
      saveDataCache();
      rerenderIfTab('master');
      showToast('Gagal menyimpan: ' + err.message, 'error');
    }
  };
}

function renderMasterRuanganHTML() {
  const list = (STATE.data?.Ruangan || []).slice().sort((a, b) => String(a.Nama_Ruang).localeCompare(String(b.Nama_Ruang)));
  if (list.length === 0) return `<div class="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">Belum ada data ruangan.</div>`;

  return `
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
      ${list.map(r => {
        const pending = isPendingTempId(r.ID_Ruangan);
        return `
          <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between gap-3 ${pending ? 'opacity-75' : ''}">
            <div class="min-w-0">
              <h4 class="text-sm font-extrabold text-slate-900 truncate">${esc(r.Nama_Ruang)}</h4>
              <p class="text-[11px] text-slate-500">Kapasitas: <b>${esc(r.Kapasitas || '-')}</b> • ${esc(r.Tipe || 'Offline')} • ${esc(r.Status || 'Aktif')}</p>
            </div>
            <div class="flex gap-1.5 shrink-0">
              <button ${pending ? 'disabled' : ''} onclick="openRuanganModal('${esc(r.ID_Ruangan)}')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold">Edit</button>
              <button ${pending ? 'disabled' : ''} onclick="deleteMasterRow('Ruangan', 'ID_Ruangan', '${esc(r.ID_Ruangan)}', '${esc(r.Nama_Ruang)}')" class="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold">Hapus</button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function openRuanganModal(idRuangan = '') {
  const r = idRuangan ? (STATE.data?.Ruangan || []).find(x => x.ID_Ruangan === idRuangan) : null;
  openModal(`
    <div class="p-5 sm:p-6 space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-extrabold text-slate-900">${r ? 'Edit Ruangan' : 'Tambah Ruangan'}</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-ruangan" class="space-y-3 text-sm">
        <input type="hidden" name="ID_Ruangan" value="${esc(r?.ID_Ruangan || '')}" />
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Ruangan *</label>
          <input name="Nama_Ruang" required value="${esc(r?.Nama_Ruang || '')}" placeholder="Ruang 1, Zoom A..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div class="grid grid-cols-3 gap-2.5">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Kapasitas</label>
            <input type="number" min="0" name="Kapasitas" value="${esc(r?.Kapasitas ?? 8)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Tipe</label>
            <select name="Tipe" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Offline', 'Online'].map(t => `<option value="${t}" ${(r?.Tipe || 'Offline') === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Status</label>
            <select name="Status" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Aktif', 'Nonaktif'].map(st => `<option value="${st}" ${(r?.Status || 'Aktif') === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-brand text-white text-xs font-extrabold">Simpan</button>
        </div>
      </form>
    </div>
  `, 'max-w-md');

  document.getElementById('form-ruangan').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const data = {
      ID_Ruangan: fd.ID_Ruangan || '',
      Nama_Ruang: fd.Nama_Ruang.trim(),
      Kapasitas: Number(fd.Kapasitas || 0),
      Tipe: fd.Tipe || 'Offline',
      Status: fd.Status || 'Aktif'
    };

    const prev = JSON.parse(JSON.stringify(STATE.data.Ruangan || []));
    const isNew = !data.ID_Ruangan;
    const tempId = isNew ? `TMP-${generateId('RNG')}` : data.ID_Ruangan;
    if (isNew) {
      PENDING_TEMP_IDS.add(tempId);
      STATE.data.Ruangan.push({ ...data, ID_Ruangan: tempId });
    } else {
      patchLocalTableRow('Ruangan', 'ID_Ruangan', data);
    }
    closeModal();
    renderCurrentTab();

    try {
      const saved = await apiPost('upsertRow', { sheet: 'Ruangan', data }, { silent: true });
      PENDING_TEMP_IDS.delete(tempId);
      if (isNew) removeLocalTableRow('Ruangan', 'ID_Ruangan', tempId);
      patchLocalTableRow('Ruangan', 'ID_Ruangan', saved);
      rerenderIfTab('master');
      showToast('Data ruangan tersimpan!');
    } catch (err) {
      PENDING_TEMP_IDS.delete(tempId);
      STATE.data.Ruangan = prev;
      saveDataCache();
      rerenderIfTab('master');
      showToast('Gagal menyimpan: ' + err.message, 'error');
    }
  };
}

function renderMasterUsersHTML() {
  const list = (STATE.data?.Users || []).slice().sort((a, b) => String(a.Nama_Tampil).localeCompare(String(b.Nama_Tampil)));
  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[p.ID_Pengajar] = p; });

  return `
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
      ${list.map(u => {
        const pgj = u.ID_Pengajar ? pgjMap[u.ID_Pengajar] : null;
        const pending = isPendingTempId(u.ID_User);
        return `
          <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between gap-3 ${pending ? 'opacity-75' : ''}">
            <div class="flex items-center gap-3 min-w-0">
              ${renderAvatarHTML(u, 'w-11 h-11', 'text-sm')}
              <div class="min-w-0">
                <h4 class="text-sm font-extrabold text-slate-900 truncate">${esc(u.Nama_Tampil)}</h4>
                <p class="text-[11px] text-slate-500 truncate">@${esc(u.Username)} • <b>${esc(u.Role)}</b></p>
                ${pgj ? `<p class="text-[10px] font-bold text-brand truncate">Tertaut: ${esc(pgj.Nama)}</p>` : ''}
              </div>
            </div>
            <div class="flex gap-1.5 shrink-0">
              <button ${pending ? 'disabled' : ''} onclick="openUserModal('${esc(u.ID_User)}')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold">Edit</button>
              <button ${pending ? 'disabled' : ''} onclick="deleteMasterRow('Users', 'ID_User', '${esc(u.ID_User)}', '@${esc(u.Username)}')" class="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold">Hapus</button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function openUserModal(idUser = '', preselectPengajarId = '') {
  const u = idUser ? (STATE.data?.Users || []).find(x => x.ID_User === idUser) : null;
  const initRole = u ? u.Role : (preselectPengajarId ? 'Pengajar' : 'Pengajar');
  const initPgjId = u ? (u.ID_Pengajar || '') : (preselectPengajarId || '');
  const prePgj = initPgjId ? (STATE.data?.Pengajar || []).find(p => p.ID_Pengajar === initPgjId) : null;
  const defColor = prePgj?.Warna_Hex || getRecommendedTeacherColors(initPgjId, 1)[0]?.hex || '#2563eb';

  const usedPgjIds = new Set((STATE.data?.Users || [])
    .filter(x => x.ID_User !== idUser && x.ID_Pengajar)
    .map(x => x.ID_Pengajar));
  const pgjOptions = (STATE.data?.Pengajar || []).filter(p => !usedPgjIds.has(p.ID_Pengajar));

  openModal(`
    <div class="p-5 sm:p-6 overflow-y-auto space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-extrabold text-slate-900">${u ? 'Edit Akun Login' : 'Tambah Akun Login'}</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>

      ${u ? `
        <div class="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
          ${renderAvatarHTML(u, 'w-12 h-12', 'text-sm')}
          <div class="flex flex-wrap gap-2">
            <label class="px-3 py-1 rounded-lg bg-brand text-white text-xs font-bold cursor-pointer">
              <input type="file" accept="image/*" class="hidden" onchange="handleAvatarUpload(this.files[0], '${esc(u.ID_User)}', 'user')" />
              Ganti Foto
            </label>
            ${(u.Foto_DataURL || u.Foto_URL || u.Foto_File_ID) ? `<button type="button" onclick="handleAvatarDelete('${esc(u.ID_User)}', 'user')" class="px-3 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold">Hapus Foto</button>` : ''}
          </div>
        </div>
      ` : ''}

      <form id="form-user" class="space-y-3 text-sm">
        <input type="hidden" name="ID_User" value="${esc(u?.ID_User || '')}" />

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Tampil *</label>
            <input name="Nama_Tampil" required value="${esc(u?.Nama_Tampil || prePgj?.Nama || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Username *</label>
            <input name="Username" required value="${esc(u?.Username || '')}" placeholder="tanpa spasi..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Password ${u ? '(Kosongkan jika tetap)' : '*'}</label>
            <input type="password" name="Password" ${u ? '' : 'required'} placeholder="Minimal 4 karakter..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Peran / Role</label>
            <select id="usr-role-sel" name="Role" onchange="onUserLinkFieldsChange()" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              <option value="Pengajar" ${initRole === 'Pengajar' ? 'selected' : ''}>Pengajar</option>
              <option value="Admin" ${initRole === 'Admin' ? 'selected' : ''}>Admin</option>
            </select>
          </div>
        </div>

        <div id="usr-pgj-block" class="${initRole === 'Pengajar' ? '' : 'hidden'} space-y-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Tautkan ke Pengajar</label>
            <select id="usr-pgj-sel" name="ID_Pengajar" onchange="onUserLinkFieldsChange()" class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white ring-brand">
              <option value="">— Tidak Ditautkan —</option>
              <option value="__NEW__">+ Buat Pengajar Baru Otomatis</option>
              ${pgjOptions.map(p => `<option value="${esc(p.ID_Pengajar)}" ${p.ID_Pengajar === initPgjId ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
            </select>
          </div>
          <div id="usr-color-wrap">
            ${renderColorPickerBlock('usr', defColor, initPgjId, 'Warna Pengajar di Jadwal')}
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-brand text-white text-xs font-extrabold">Simpan Akun</button>
        </div>
      </form>
    </div>
  `, 'max-w-lg');

  updateColorPickerUI('usr', defColor, initPgjId);
  onUserLinkFieldsChange();

  document.getElementById('form-user').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const createPengajar = fd.Role === 'Pengajar' && fd.ID_Pengajar === '__NEW__';
    const linkedPgjId = (fd.Role === 'Pengajar' && fd.ID_Pengajar && fd.ID_Pengajar !== '__NEW__') ? fd.ID_Pengajar : '';
    const pickedColor = normalizeHex(fd.Warna_Hex || defColor);

    const userData = {
      ID_User: fd.ID_User || '',
      Username: fd.Username.trim(),
      Password: fd.Password || '',
      Role: fd.Role || 'Pengajar',
      ID_Pengajar: createPengajar ? '' : linkedPgjId,
      Nama_Tampil: fd.Nama_Tampil.trim()
    };

    const prevUsers = JSON.parse(JSON.stringify(STATE.data.Users || []));
    const prevPgj = JSON.parse(JSON.stringify(STATE.data.Pengajar || []));
    const isNew = !userData.ID_User;
    const tempId = isNew ? `TMP-${generateId('USR')}` : userData.ID_User;

    // JANGAN simpan password plaintext ke STATE lokal!
    const safeLocal = {
      ID_User: tempId,
      Username: userData.Username,
      Role: userData.Role,
      ID_Pengajar: userData.ID_Pengajar,
      Nama_Tampil: userData.Nama_Tampil,
      Foto_URL: u?.Foto_URL || '',
      Foto_File_ID: u?.Foto_File_ID || '',
      Foto_DataURL: u?.Foto_DataURL || ''
    };
    if (isNew) {
      PENDING_TEMP_IDS.add(tempId);
      STATE.data.Users.push(safeLocal);
    } else {
      patchLocalTableRow('Users', 'ID_User', safeLocal);
    }

    closeModal();
    renderCurrentTab();

    try {
      const res = await apiPost('saveUserWithPengajar', {
        userData,
        createPengajar,
        pengajarColor: createPengajar ? pickedColor : '',
        updatePengajarColor: (!createPengajar && linkedPgjId) ? pickedColor : ''
      }, { silent: true });

      PENDING_TEMP_IDS.delete(tempId);
      if (isNew) removeLocalTableRow('Users', 'ID_User', tempId);
      if (res?.user) patchLocalTableRow('Users', 'ID_User', res.user);
      if (res?.pengajar) patchLocalTableRow('Pengajar', 'ID_Pengajar', res.pengajar);
      saveDataCache();
      renderCurrentTab();
      showToast('Akun login tersimpan!');
    } catch (err) {
      PENDING_TEMP_IDS.delete(tempId);
      STATE.data.Users = prevUsers;
      STATE.data.Pengajar = prevPgj;
      saveDataCache();
      renderCurrentTab();
      showToast('Gagal menyimpan akun: ' + err.message, 'error');
    }
  };
}

function onUserLinkFieldsChange() {
  const role = document.getElementById('usr-role-sel')?.value || 'Pengajar';
  const pgjSel = document.getElementById('usr-pgj-sel')?.value || '';
  const blk = document.getElementById('usr-pgj-block');
  const cw = document.getElementById('usr-color-wrap');
  if (blk) blk.classList.toggle('hidden', role !== 'Pengajar');
  if (cw) cw.classList.toggle('hidden', !pgjSel);
}

function deleteMasterRow(sheet, idCol, id, label) {
  openConfirmModal(`Hapus ${sheet}?`, `Yakin ingin menghapus "${label}"?`, async () => {
    const prev = JSON.parse(JSON.stringify(STATE.data[sheet] || []));
    const prevUsers = JSON.parse(JSON.stringify(STATE.data.Users || []));
    removeLocalTableRow(sheet, idCol, id);
    rerenderIfTab('master');
    try {
      const res = await apiPost('deleteRow', { sheet, id }, { silent: true });
      if (Array.isArray(res?.users)) STATE.data.Users = res.users;
      saveDataCache();
      rerenderIfTab('master');
      showToast(`${label} dihapus.`);
    } catch (err) {
      STATE.data[sheet] = prev;
      STATE.data.Users = prevUsers;
      saveDataCache();
      rerenderIfTab('master');
      showToast('Gagal menghapus: ' + err.message, 'error');
    }
  }, 'Hapus');
}

/**
 * =========================================================================
 * 6. PENGATURAN (PROGRAM, IDENTITAS/LOGO/FAVICON/JADWAL, DASHBOARD, SISTEM)
 * =========================================================================
 */
function renderPengaturanHTML() {
  const denied = getSafeAdminOnlyGuard();
  if (denied) return denied;

  const tab = STATE.filters.settingTab || 'program';
  const tabs = [
    { id: 'program', label: 'Program & Fee' },
    { id: 'identitas', label: 'Identitas, Logo & Jadwal' },
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'sistem', label: 'Sistem & Data' }
  ];

  let body = '';
  if (tab === 'program') body = renderSettingProgramHTML();
  else if (tab === 'identitas') body = renderSettingIdentitasHTML();
  else if (tab === 'dashboard') body = renderSettingDashboardHTML();
  else body = renderSettingSistemHTML();

  return `
    <div class="flex flex-wrap gap-1.5 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs">
      ${tabs.map(t => `
        <button onclick="STATE.filters.settingTab='${t.id}'; renderCurrentTab()"
          class="px-3.5 py-2 rounded-xl text-xs font-bold ${tab === t.id ? 'bg-brand text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'}">
          ${esc(t.label)}
        </button>
      `).join('')}
    </div>
    ${body}
  `;
}

function renderSettingProgramHTML() {
  const list = getProgramConfigList();
  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-extrabold text-slate-900">Konfigurasi Program, Tarif Murid & Aturan Fee</h3>
        <p class="text-[11px] text-slate-500">Program diurutkan tampil di Jadwal & Rekap sesuai urutan daftar ini.</p>
      </div>
      <button onclick="openProgramModal()" class="px-4 py-2 rounded-xl bg-brand text-white text-xs font-extrabold shrink-0">+ Program</button>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      ${list.map(p => `
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3">
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="w-3.5 h-3.5 rounded-full shrink-0" style="background:${esc(p.color || '#2563eb')}"></span>
                <h4 class="text-sm font-extrabold text-slate-900">${esc(p.name)}</h4>
              </div>
              <span class="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold text-slate-700">${esc(p.feeMode === 'flat' ? 'Fee Flat' : 'Fee Tier')}</span>
            </div>
            <div class="text-xs text-slate-600 space-y-1 pt-1 border-t border-slate-100">
              <div class="flex justify-between"><span>Default Tipe / Skema</span><b>${esc(p.defaultTipe || 'Offline')} • ${esc(p.defaultSkema || 'Per Pertemuan')}</b></div>
              <div class="flex justify-between"><span>Biaya Murid:</span><b class="text-brand">${formatRp(p.defaultTarifMurid || 0)}</b></div>
              <div class="flex justify-between"><span>Fee Pengajar</span><b>${p.feeMode === 'flat' ? formatRp(p.flatFee || 0) : `${formatRp(p.tiers?.['1'] || 0)} – ${formatRp(p.tiers?.['9+'] || 0)}`}</b></div>
            </div>
          </div>
          <div class="flex justify-end gap-1.5 pt-1">
            <button onclick="openProgramModal('${esc(p.id)}')" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold">Edit</button>
            <button onclick="deleteProgramConfig('${esc(p.id)}')" class="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold">Hapus</button>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function openProgramModal(programId = '') {
  const list = getProgramConfigList();
  const p = programId ? list.find(x => x.id === programId) : null;
  const tiers = p?.tiers || { '1': 20000, '2': 25000, '3': 30000, '4': 35000, '5': 40000, '6': 45000, '7': 50000, '8': 50000, '9+': 50000 };
  const feeMode = p?.feeMode || 'tiered';

  openModal(`
    <div class="p-5 sm:p-6 overflow-y-auto space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-extrabold text-slate-900">${p ? 'Edit Program' : 'Tambah Program Baru'}</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-program" class="space-y-3 text-sm">
        <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div class="sm:col-span-3">
            <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Program *</label>
            <input name="name" required value="${esc(p?.name || '')}" placeholder="Misal: Reguler SD, UTBK, Privat..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Warna</label>
            <input type="color" name="color" value="${esc(normalizeHex(p?.color || '#2563eb'))}" class="w-full h-10 p-0.5 rounded-xl border border-slate-300 cursor-pointer" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Default Tipe</label>
            <select name="defaultTipe" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Offline', 'Online', 'Hybrid'].map(t => `<option value="${t}" ${(p?.defaultTipe || 'Offline') === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Default Skema</label>
            <select name="defaultSkema" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Per Pertemuan', 'Paket Bulanan'].map(sk => `<option value="${sk}" ${(p?.defaultSkema || 'Per Pertemuan') === sk ? 'selected' : ''}>${sk}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Biaya Murid Default (Rp)</label>
            <input type="number" min="0" name="defaultTarifMurid" value="${esc(p?.defaultTarifMurid ?? 35000)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand font-bold" />
          </div>
        </div>

        <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-600 mb-1">Mode Fee Pengajar</label>
              <select id="prg-fee-mode" name="feeMode" onchange="const flat=this.value==='flat'; document.getElementById('prg-flat-box').classList.toggle('hidden', !flat); document.getElementById('prg-tier-box').classList.toggle('hidden', flat);"
                class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white ring-brand">
                <option value="tiered" ${feeMode === 'tiered' ? 'selected' : ''}>Bertingkat (Sesuai Jumlah Siswa Hadir)</option>
                <option value="flat" ${feeMode === 'flat' ? 'selected' : ''}>Flat (Nominal Tetap per Sesi)</option>
              </select>
            </div>
            <div id="prg-flat-box" class="${feeMode === 'flat' ? '' : 'hidden'} space-y-2">
              <label class="block text-xs font-semibold text-slate-600 mb-1">Nominal Flat (Rp)</label>
              <input type="number" min="0" name="flatFee" value="${esc(p?.flatFee ?? 45000)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white ring-brand font-bold" />
              <label class="flex items-center gap-2 text-[11px] font-semibold text-slate-600">
                <input type="checkbox" name="hideSiswaIfFlat" ${p?.hideSiswaIfFlat ? 'checked' : ''} class="accent-[var(--brand)]" /> Sembunyikan kolom jumlah siswa di tabel fee
              </label>
            </div>
          </div>

          <div id="prg-tier-box" class="${feeMode === 'flat' ? 'hidden' : ''}">
            <p class="text-[11px] font-bold text-slate-600 mb-2">Tarif Fee Berdasarkan Jumlah Siswa Hadir (Rp):</p>
            <div class="grid grid-cols-3 sm:grid-cols-5 gap-2">
              ${['1', '2', '3', '4', '5', '6', '7', '8', '9+'].map(k => `
                <div>
                  <label class="block text-[10px] font-bold text-slate-500">${k} siswa</label>
                  <input type="number" min="0" name="tier_${k}" value="${esc(tiers[k] ?? 0)}" class="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold" />
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-brand text-white text-xs font-extrabold">Simpan Program</button>
        </div>
      </form>
    </div>
  `, 'max-w-2xl');

  document.getElementById('form-program').onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    // PERBAIKAN BUG: gunakan form.elements.name.value (bukan form.name.trim()!)
    const progName = String(form.elements.name.value || '').trim();
    if (!progName) return showToast('Nama program wajib diisi.', 'warning');

    const newTiers = {};
    ['1', '2', '3', '4', '5', '6', '7', '8', '9+'].forEach(k => {
      newTiers[k] = Number(form.elements[`tier_${k}`]?.value || 0);
    });

    const item = {
      id: p?.id || `prg_${Date.now().toString(36)}`,
      name: progName,
      color: normalizeHex(form.elements.color.value || '#2563eb'),
      defaultTipe: form.elements.defaultTipe.value || 'Offline',
      defaultSkema: form.elements.defaultSkema.value || 'Per Pertemuan',
      defaultTarifMurid: Number(form.elements.defaultTarifMurid.value || 0),
      feeMode: form.elements.feeMode.value || 'tiered',
      flatFee: Number(form.elements.flatFee.value || 0),
      hideSiswaIfFlat: Boolean(form.elements.hideSiswaIfFlat.checked),
      tiers: newTiers
    };

    const prevRaw = STATE.data.Setting.Program_Config || '';
    const nextList = p ? list.map(x => (x.id === p.id ? item : x)) : [...list, item];
    const jsonStr = JSON.stringify(nextList);
    STATE.data.Setting.Program_Config = jsonStr;
    saveDataCache();
    closeModal();
    renderCurrentTab();

    try {
      await apiPost('saveSettings', { settings: { Program_Config: jsonStr } }, { silent: true });
      showToast(`Program "${progName}" tersimpan!`);
    } catch (err) {
      STATE.data.Setting.Program_Config = prevRaw;
      saveDataCache();
      rerenderIfTab('pengaturan');
      showToast('Gagal menyimpan program: ' + err.message, 'error');
    }
  };
}

function deleteProgramConfig(programId) {
  const list = getProgramConfigList();
  if (list.length <= 1) return showToast('Minimal harus tersisa 1 program.', 'warning');
  const p = list.find(x => x.id === programId);
  openConfirmModal('Hapus Program?', `Program "${p?.name || ''}" akan dihapus dari konfigurasi.`, async () => {
    const prevRaw = STATE.data.Setting.Program_Config || '';
    const nextList = list.filter(x => x.id !== programId);
    const jsonStr = JSON.stringify(nextList);
    STATE.data.Setting.Program_Config = jsonStr;
    saveDataCache();
    rerenderIfTab('pengaturan');
    try {
      await apiPost('saveSettings', { settings: { Program_Config: jsonStr } }, { silent: true });
      showToast('Program dihapus.');
    } catch (err) {
      STATE.data.Setting.Program_Config = prevRaw;
      saveDataCache();
      rerenderIfTab('pengaturan');
      showToast('Gagal menghapus: ' + err.message, 'error');
    }
  }, 'Hapus');
}

function renderSettingIdentitasHTML() {
  const st = STATE.data?.Setting || {};
  const showSun = isSundayVisible();
  const timeFmt = getTimeFormat();

  return `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <h4 class="text-sm font-extrabold text-slate-900">Logo Bimbel & Favicon</h4>
        <div class="flex flex-col items-center gap-3 p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-300">
          ${renderLogoHTML('w-20 h-20', 'rounded-2xl')}
          <p class="text-[11px] text-slate-500 text-center">Otomatis dikecilkan agar cepat dimuat, dipakai sebagai <b>favicon web</b>, dan muncul di <b>semua export PNG/PDF</b>.</p>
          <div class="flex flex-wrap justify-center gap-2">
            <label class="px-3.5 py-1.5 rounded-xl bg-brand text-white text-xs font-bold cursor-pointer">
              <input type="file" accept="image/*" class="hidden" onchange="handleLogoUpload(this.files[0])" />
              Unggah Logo
            </label>
            ${(st.Logo_DataURL || st.Logo_URL || st.Logo_File_ID) ? `<button type="button" onclick="handleLogoDelete()" class="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold">Hapus</button>` : ''}
          </div>
        </div>

        <div class="space-y-2 pt-2 border-t border-slate-100">
          <p class="text-xs font-extrabold text-slate-800">Warna Tema Aplikasi</p>
          <div class="flex flex-wrap gap-2">
            ${THEME_PRESETS.map(tp => `
              <button type="button" title="${esc(tp.name)}" onclick="document.getElementById('set-theme-inp').value='${tp.hex}'; applyTheme('${tp.hex}');"
                class="w-7 h-7 rounded-lg border border-black/15 hover:scale-110 transition" style="background:${tp.hex}"></button>
            `).join('')}
          </div>
        </div>
      </div>

      <form id="form-identitas" onsubmit="saveIdentitasSettings(event)" class="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 text-sm">
        <h4 class="text-sm font-extrabold text-slate-900">Identitas, Rekening & Preferensi Jadwal</h4>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Bimbel</label>
            <input name="Nama_Bimbel" value="${esc(st.Nama_Bimbel || 'BIMBEL PLATINUM')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Tahun Ajaran</label>
            <input name="Tahun_Ajaran" value="${esc(st.Tahun_Ajaran || '')}" placeholder="2026/2027" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="sm:col-span-2">
            <label class="block text-xs font-semibold text-slate-600 mb-1">Alamat</label>
            <input name="Alamat" value="${esc(st.Alamat || '')}" placeholder="Alamat singkat untuk nota..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Hex Tema</label>
            <input id="set-theme-inp" type="color" name="Theme_Color" value="${esc(normalizeHex(st.Theme_Color || '#1d4ed8'))}" onchange="applyTheme(this.value)" class="w-full h-10 p-0.5 rounded-xl border border-slate-300 cursor-pointer" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Tampilkan Hari Minggu di Jadwal</label>
            <select name="Show_Sunday" class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white ring-brand">
              <option value="false" ${!showSun ? 'selected' : ''}>Sembunyikan (Senin – Sabtu)</option>
              <option value="true" ${showSun ? 'selected' : ''}>Tampilkan (Senin – Minggu)</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Format Tampilan Jam</label>
            <select name="Time_Format" class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white ring-brand">
              <option value="24h" ${timeFmt === '24h' ? 'selected' : ''}>24 Jam (15:00 – 16:30)</option>
              <option value="12h" ${timeFmt === '12h' ? 'selected' : ''}>12 Jam AM/PM (3:00 PM – 4:30 PM)</option>
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Bank</label>
            <input name="Nama_Bank" value="${esc(st.Nama_Bank || '')}" placeholder="BCA / BRI / Mandiri" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">No. Rekening</label>
            <input name="No_Rekening" value="${esc(st.No_Rekening || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Atas Nama</label>
            <input name="Atas_Nama" value="${esc(st.Atas_Nama || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Template WA Tagihan</label>
          <textarea name="Template_WA_Tagihan" rows="5" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono ring-brand">${esc(st.Template_WA_Tagihan || buildDefaultWaBillTemplate())}</textarea>
          <p class="text-[10px] text-slate-500 mt-0.5">Placeholder: {nama}, {bulan}, {total}, {dibayar}, {sisa}, {bank}, {rekening}, {atas_nama}, {bimbel}</p>
        </div>

        <div class="flex justify-end pt-2 border-t border-slate-100">
          <button type="submit" class="px-5 py-2.5 rounded-xl bg-brand hover-brand text-white text-xs font-extrabold">Simpan Pengaturan</button>
        </div>
      </form>
    </div>
  `;
}

async function saveIdentitasSettings(e) {
  e.preventDefault();
  const fd = Object.fromEntries(new FormData(e.target).entries());
  const prev = { ...STATE.data.Setting };
  Object.assign(STATE.data.Setting, fd);
  applyTheme(STATE.data.Setting.Theme_Color);
  applyFavicon();
  saveDataCache();
  renderAppShell();

  try {
    await apiPost('saveSettings', { settings: fd }, { silent: true });
    showToast('Pengaturan identitas & jadwal tersimpan!');
  } catch (err) {
    STATE.data.Setting = prev;
    applyTheme(prev.Theme_Color);
    applyFavicon();
    saveDataCache();
    renderAppShell();
    showToast('Gagal menyimpan: ' + err.message, 'error');
  }
}

async function handleLogoUpload(file) {
  if (!file) return;
  try {
    showLoading(true, 'Memperkecil & mengunggah logo...');
    const comp = await compressImageFile(file, {
      maxSize: 300,
      quality: 0.86,
      keepPng: true,
      maxBase64Chars: 38000
    });
    const res = await apiPost('uploadAsset', {
      type: 'logo',
      base64Data: comp.base64Data,
      mimeType: comp.mimeType,
      fileName: comp.fileName,
      oldFileId: STATE.data?.Setting?.Logo_File_ID || ''
    }, { silent: true });

    STATE.data.Setting.Logo_File_ID = res.fileId;
    STATE.data.Setting.Logo_URL = res.url;
    STATE.data.Setting.Logo_DataURL = res.dataUrl || comp.dataUrl;
    saveDataCache();
    applyFavicon();
    renderAppShell();
    showToast(`Logo diunggah (${comp.sizeKB} KB) & dijadikan favicon!`);
  } catch (err) {
    showToast('Gagal upload logo: ' + err.message, 'error');
  } finally {
    showLoading(false);
  }
}

async function handleLogoDelete() {
  openConfirmModal('Hapus Logo?', 'Logo saat ini akan dihapus dari Google Drive & aplikasi.', async () => {
    try {
      await apiPost('deleteAsset', {
        type: 'logo',
        fileId: STATE.data?.Setting?.Logo_File_ID || ''
      }, { loadingText: 'Menghapus logo...' });
      STATE.data.Setting.Logo_File_ID = '';
      STATE.data.Setting.Logo_URL = '';
      STATE.data.Setting.Logo_DataURL = '';
      saveDataCache();
      renderAppShell();
      showToast('Logo dihapus.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }, 'Hapus');
}

function renderSettingDashboardHTML() {
  const cfg = getDashboardConfig();
  return `
    <form onsubmit="saveDashboardConfigForm(event)" class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 text-sm max-w-2xl">
      <h4 class="text-sm font-extrabold text-slate-900">Tampilan Dashboard</h4>

      <label class="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
        <input type="checkbox" name="showBanner" ${cfg.showBanner ? 'checked' : ''} class="w-4 h-4 accent-[var(--brand)]" /> Tampilkan Banner Sambutan
      </label>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Judul Banner</label>
          <input name="bannerTitle" value="${esc(cfg.bannerTitle)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Gaya Banner</label>
          <select name="bannerStyle" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            <option value="gradient" ${cfg.bannerStyle === 'gradient' ? 'selected' : ''}>Gradasi Tema</option>
            <option value="solid" ${cfg.bannerStyle === 'solid' ? 'selected' : ''}>Warna Solid</option>
            <option value="minimal" ${cfg.bannerStyle === 'minimal' ? 'selected' : ''}>Minimal Putih</option>
          </select>
        </div>
      </div>

      <div>
        <label class="block text-xs font-semibold text-slate-600 mb-1">Subjudul Banner</label>
        <input name="bannerSubtitle" value="${esc(cfg.bannerSubtitle)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
      </div>

      <div class="space-y-2 pt-2 border-t border-slate-100">
        <p class="text-xs font-extrabold text-slate-800">Widget Aktif</p>
        ${cfg.widgets.map(w => `
          <label class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold cursor-pointer">
            <span>${esc(w.label)}</span>
            <input type="checkbox" name="widget_${esc(w.id)}" ${w.enabled ? 'checked' : ''} class="w-4 h-4 accent-[var(--brand)]" />
          </label>
        `).join('')}
      </div>

      <div class="flex justify-end pt-2 border-t border-slate-100">
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-brand text-white text-xs font-extrabold">Simpan Tampilan</button>
      </div>
    </form>
  `;
}

async function saveDashboardConfigForm(e) {
  e.preventDefault();
  const form = e.target;
  const cur = getDashboardConfig();
  const next = {
    ...cur,
    showBanner: Boolean(form.elements.showBanner.checked),
    bannerTitle: String(form.elements.bannerTitle.value || '').trim(),
    bannerSubtitle: String(form.elements.bannerSubtitle.value || '').trim(),
    bannerStyle: form.elements.bannerStyle.value || 'gradient',
    widgets: cur.widgets.map(w => ({
      ...w,
      enabled: Boolean(form.elements[`widget_${w.id}`]?.checked)
    }))
  };
  const jsonStr = JSON.stringify(next);
  const prevRaw = STATE.data.Setting.Dashboard_Config || '';
  STATE.data.Setting.Dashboard_Config = jsonStr;
  saveDataCache();

  try {
    await apiPost('saveSettings', { settings: { Dashboard_Config: jsonStr } }, { silent: true });
    showToast('Pengaturan dashboard tersimpan!');
  } catch (err) {
    STATE.data.Setting.Dashboard_Config = prevRaw;
    saveDataCache();
    showToast('Gagal menyimpan: ' + err.message, 'error');
  }
}

function renderSettingSistemHTML() {
  const counts = [
    { label: 'Pengajar', val: (STATE.data?.Pengajar || []).length },
    { label: 'Ruangan', val: (STATE.data?.Ruangan || []).length },
    { label: 'Kelompok', val: (STATE.data?.Kelompok || []).length },
    { label: 'Murid', val: (STATE.data?.Murid || []).length },
    { label: 'Jadwal', val: (STATE.data?.Jadwal_Sesi || []).length },
    { label: 'Absensi', val: (STATE.data?.Absensi || []).length },
    { label: 'Akun', val: (STATE.data?.Users || []).length }
  ];

  return `
    <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
      ${counts.map(c => `
        <div class="bg-white rounded-2xl border border-slate-200 p-3.5 text-center shadow-xs">
          <p class="text-[11px] font-semibold text-slate-500">${esc(c.label)}</p>
          <p class="text-xl font-extrabold text-slate-900 mt-0.5">${c.val}</p>
        </div>
      `).join('')}
    </div>

    <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
      <div>
        <h4 class="text-sm font-extrabold text-slate-900">Pemeliharaan Database & Cache</h4>
        <p class="text-xs text-slate-500 mt-0.5">Kelola struktur kolom Google Sheets, bersihkan jadwal lama, atau paksa sinkron ulang.</p>
      </div>

      <div class="flex flex-wrap gap-2.5">
        <button onclick="handleManualRefresh()" class="px-4 py-2 rounded-xl bg-brand text-white text-xs font-bold">
          Sinkron Paksa Server
        </button>
        <button onclick="runCleanDatabaseFromUI()" class="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold">
          Rapikan Header & Hapus Kolom Tak Terpakai
        </button>
        <button onclick="runCleanOldSchedulesFromUI()" class="px-4 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold">
          Hapus Jadwal Lama (&gt; 95 Hari)
        </button>
      </div>
    </div>
  `;
}

function runCleanDatabaseFromUI() {
  openConfirmModal(
    'Rapikan Kolom Database?',
    'Header seluruh sheet akan dibangun ulang sesuai skema terbaru, semua kolom tak terpakai dihapus, dan seluruh data resmi tetap aman dipertahankan.',
    async () => {
      try {
        const res = await apiPost('cleanDatabaseColumns', {}, { loadingText: 'Merapikan header & kolom database...' });
        await refreshData({ silent: true, fresh: true });
        renderCurrentTab();
        const detail = Array.isArray(res?.report) ? res.report.join('\n') : 'Database berhasil dirapikan.';
        openModal(`
          <div class="p-6 space-y-3">
            <h3 class="text-base font-extrabold text-emerald-700">✓ Database Berhasil Dirapikan</h3>
            <pre class="text-[11px] bg-slate-50 border border-slate-200 rounded-xl p-3 overflow-x-auto whitespace-pre-wrap">${esc(detail)}</pre>
            <div class="flex justify-end"><button onclick="closeModal()" class="px-4 py-2 rounded-xl bg-brand text-white text-xs font-bold">Tutup</button></div>
          </div>
        `, 'max-w-lg');
      } catch (err) {
        showToast('Gagal merapikan database: ' + err.message, 'error');
      }
    },
    'Ya, Rapikan Sekarang'
  );
}

function runCleanOldSchedulesFromUI() {
  openConfirmModal(
    'Hapus Jadwal Lama?',
    'Seluruh sesi jadwal yang berusia lebih dari 95 hari ke belakang akan dihapus permanen.',
    async () => {
      try {
        const res = await apiPost('cleanOldSchedules', {}, { loadingText: 'Membersihkan jadwal lama...' });
        await refreshData({ silent: true, fresh: true });
        renderCurrentTab();
        showToast(`Selesai! ${res?.removed || 0} jadwal lama dihapus.`);
      } catch (err) {
        showToast(err.message, 'error');
      }
    },
    'Hapus Jadwal Lama'
  );
}
