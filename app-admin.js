/**
 * =========================================================================
 * BIMBEL PLATINUM — ADMIN (TAGIHAN, FEE, MURID, KELOMPOK, MASTER, SETTING)
 * Versi Revisi Final Selaras Code.gs V2.2 & app-core.js (Hardened)
 * =========================================================================
 */

let __movingDashboardWidget = false;

/**
 * =========================================================================
 * 1. HELPER UMUM MASTER CRUD, FORM LOCK & UTILITAS AMAN
 * =========================================================================
 */
function adminIdKey(v) {
  if (typeof idKey === 'function') return idKey(v);
  return String(v ?? '').trim();
}

function adminSameId(a, b) {
  if (typeof sameId === 'function') return sameId(a, b);
  const ka = adminIdKey(a);
  return ka !== '' && ka === adminIdKey(b);
}

function sanitizeFilename(name, fallback = 'File') {
  const cleaned = String(name || '')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return cleaned || fallback;
}

function downloadAdminDataUrl(dataUrl, filename) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try { a.remove(); } catch (_) {}
  }, 150);
}

function openExternalBlank(url) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

function safeAdminStorageSet(key, value) {
  if (typeof safeStorageSet === 'function') {
    safeStorageSet(key, value);
    return;
  }
  try {
    localStorage.setItem(key, value);
  } catch (_) {}
}

function safeAdminStorageRemove(key) {
  if (typeof safeStorageRemove === 'function') {
    safeStorageRemove(key);
    return;
  }
  try {
    localStorage.removeItem(key);
  } catch (_) {}
}

function resetBrowserCacheAndRefresh() {
  if (typeof STORAGE_KEY_CACHE !== 'undefined') {
    safeAdminStorageRemove(STORAGE_KEY_CACHE);
  }
  if (typeof handleManualRefresh === 'function') {
    handleManualRefresh();
  } else if (typeof refreshData === 'function') {
    refreshData();
  }
}

function parseMapelAnggota(raw) {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return { ...raw };
  try {
    const parsed = JSON.parse(String(raw));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (_) {
    return {};
  }
}

function formatMapelAnggotaValue(val) {
  if (Array.isArray(val)) {
    return val.map(x => String(x || '').trim()).filter(Boolean).join(', ');
  }
  return String(val || '')
    .split(/[,;]+/)
    .map(x => x.trim())
    .filter(Boolean)
    .join(', ');
}

function parseMapelInputToList(raw) {
  const parts = String(raw || '')
    .split(/[,;]+/)
    .map(x => x.trim())
    .filter(Boolean);
  const seen = new Set();
  const uniq = [];
  parts.forEach(item => {
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      uniq.push(item);
    }
  });
  return uniq;
}

function getAdminStudentMapelInKelompok(klp, idMurid) {
  const key = adminIdKey(idMurid);
  if (!klp || !key) return '';
  const mapObj = parseMapelAnggota(klp.Mapel_Anggota);
  if (mapObj[key] !== undefined) return formatMapelAnggotaValue(mapObj[key]);
  const matchedKey = Object.keys(mapObj).find(k => adminSameId(k, key));
  return matchedKey ? formatMapelAnggotaValue(mapObj[matchedKey]) : '';
}

function formatAdminTime(timeStr) {
  const raw = String(timeStr || '').trim();
  if (!raw) return '';
  if (typeof formatTimeDisplay === 'function') return formatTimeDisplay(raw);
  const fmt = String(STATE.filters?.timeFormat || STATE.data?.Setting?.Time_Format || '24h').toLowerCase();
  if (fmt !== '12h') return raw;
  const m = raw.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return raw;
  let hh = parseInt(m[1], 10);
  const mm = m[2];
  const suffix = hh >= 12 ? 'PM' : 'AM';
  hh = hh % 12 || 12;
  return `${String(hh).padStart(2, '0')}:${mm} ${suffix}`;
}

function isDateOlderThanDays(ymd, days = 95) {
  const s = String(ymd || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return false;
  const dt = new Date(s.slice(0, 10) + 'T00:00:00');
  if (isNaN(dt.getTime())) return false;
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - Number(days || 95));
  return dt < cutoff;
}

function isMuridIncomplete(m) {
  if (!m) return false;
  return String(m.Preferensi_Waktu || '').toUpperCase().includes('PERLU DILENGKAPI')
    || (m.Skema_Biaya === 'Per Pertemuan' && Number(m.Tarif_Default || 0) === 0);
}

function syncSelfSessionAfterRefresh() {
  if (typeof syncSessionFromData === 'function') {
    syncSessionFromData();
    return;
  }
  if (!STATE.user?.ID_User) return;
  const latest = (STATE.data?.Users || []).find(u => adminSameId(u.ID_User, STATE.user.ID_User));
  if (!latest) return;

  const safeFields = {
    ID_User: latest.ID_User,
    Username: latest.Username,
    Role: latest.Role,
    ID_Pengajar: latest.ID_Pengajar ?? '',
    Nama_Tampil: latest.Nama_Tampil,
    Foto_URL: latest.Foto_URL ?? '',
    Foto_File_ID: latest.Foto_File_ID ?? '',
    Foto_Data: latest.Foto_Data ?? ''
  };
  STATE.user = { ...STATE.user, ...safeFields };
  delete STATE.user.Password;
  delete STATE.user.password;

  if (typeof STORAGE_KEY_SESSION !== 'undefined') {
    try {
      const raw = typeof safeStorageGet === 'function'
        ? safeStorageGet(STORAGE_KEY_SESSION)
        : localStorage.getItem(STORAGE_KEY_SESSION);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.user) {
          safeAdminStorageSet(STORAGE_KEY_SESSION, JSON.stringify({ ...parsed, user: STATE.user }));
        } else {
          safeAdminStorageSet(STORAGE_KEY_SESSION, JSON.stringify(STATE.user));
        }
      }
    } catch (_) {}
  }
}

async function withFormLock(form, task) {
  if (!form || form.dataset.submitting === '1') return;
  form.dataset.submitting = '1';
  const submitBtns = Array.from(form.querySelectorAll('button[type="submit"]'));
  submitBtns.forEach(btn => {
    btn.disabled = true;
    btn.classList.add('opacity-60', 'cursor-not-allowed');
  });
  try {
    return await task();
  } finally {
    delete form.dataset.submitting;
    submitBtns.forEach(btn => {
      btn.disabled = false;
      btn.classList.remove('opacity-60', 'cursor-not-allowed');
    });
  }
}

function pruneSessionFeeOverridesMap(mapObj, { allowEmptyPrune = false } = {}) {
  const validSesiIds = new Set((STATE.data?.Jadwal_Sesi || []).map(s => adminIdKey(s.ID_Sesi)).filter(Boolean));
  const cleaned = {};
  Object.entries(mapObj || {}).forEach(([idSesi, val]) => {
    const key = adminIdKey(idSesi);
    if (!key) return;
    if ((!allowEmptyPrune && validSesiIds.size === 0) || validSesiIds.has(key)) {
      cleaned[key] = val;
    }
  });
  return cleaned;
}

function pruneManualFeeRowsList(rows) {
  const validPgjIds = new Set((STATE.data?.Pengajar || []).map(p => adminIdKey(p.ID_Pengajar)).filter(Boolean));
  if (validPgjIds.size === 0) return rows || [];
  return (rows || []).filter(r => !adminIdKey(r.idPengajar) || validPgjIds.has(adminIdKey(r.idPengajar)));
}

function deleteMasterRow(sheet, id, label = 'Data') {
  openConfirmModal(
    `Hapus ${label}?`,
    `Data ${label.toLowerCase()} ini akan dihapus permanen dari Spreadsheet.`,
    async () => {
      try {
        await apiPost('deleteRow', { sheet, id, actor: STATE.user.Nama_Tampil });
        await refreshData({ silent: true });
        renderAppShell();
        showToast(`${label} berhasil dihapus.`);
      } catch (err) {
        showToast(err.message, 'error');
      }
    },
    'Ya, Hapus'
  );
}

function deleteMasterRowFromEl(el) {
  if (!el) return;
  deleteMasterRow(el.dataset.sheet, el.dataset.id, el.dataset.label || 'Data');
}

async function saveSettingKeys(settingsObj, successMsg = 'Pengaturan berhasil disimpan!', { skipRender = false } = {}) {
  try {
    const updated = await apiPost('saveSettings', { settings: settingsObj, actor: STATE.user.Nama_Tampil });
    if (!STATE.data) STATE.data = {};
    STATE.data.Setting = updated || { ...(STATE.data.Setting || {}), ...settingsObj };
    if (settingsObj.Theme_Color) applyTheme(settingsObj.Theme_Color);
    if (typeof saveDataToCache === 'function') saveDataToCache();
    await refreshData({ silent: true });
    if (!skipRender) renderAppShell();
    if (successMsg) showToast(successMsg);
    return true;
  } catch (err) {
    showToast(err.message, 'error');
    return false;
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

function renderTagihanListHTML(filtered) {
  if (filtered.length === 0) {
    return `
      <div class="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-400">
        Tidak ada tagihan murid pada filter ini.
      </div>
    `;
  }

  return `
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

        const lebihBayar = b.dibayar > b.total ? b.dibayar - b.total : 0;

        return `
          <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5">
                  <h4 class="text-sm font-extrabold text-slate-900 truncate">${esc(m.Nama)}</h4>
                  <span class="px-2 py-0.5 rounded-lg border text-[10px] font-bold ${badgeCls}">${esc(b.status)}</span>
                  ${lebihBayar > 0 ? `<span class="px-1.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">Lebih ${formatRp(lebihBayar)}</span>` : ''}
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
              <button type="button" data-id="${esc(m.ID_Murid)}" onclick="openPaymentModal(this.dataset.id)" class="flex-1 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">
                Bayar / Edit
              </button>
              <button type="button" data-id="${esc(m.ID_Murid)}" onclick="openNotaModal(this.dataset.id)" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1">
                <i data-lucide="file-text" class="w-3.5 h-3.5"></i> Nota
              </button>
              <button type="button" data-id="${esc(m.ID_Murid)}" onclick="sendTagihanWA(this.dataset.id)" class="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center gap-1">
                <i data-lucide="message-circle" class="w-3.5 h-3.5"></i> WA
              </button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function updateTagihanListUI() {
  const wrap = document.getElementById('tagihan-list-wrap');
  if (!wrap) return renderCurrentTab();
  const { filtered } = getFilteredBills();
  wrap.innerHTML = renderTagihanListHTML(filtered);
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function renderTagihanHTML() {
  const { ym, all, filtered } = getFilteredBills();
  const totalTagihan = all.reduce((s, b) => s + b.total, 0);
  const totalMasuk = all.reduce((s, b) => s + b.dibayar, 0);
  const totalTerbayarEfektif = all.reduce((s, b) => s + Math.min(b.total, b.dibayar), 0);
  const totalSisa = all.reduce((s, b) => s + b.sisa, 0);
  const cntLunas = all.filter(b => b.status === 'Lunas').length;
  const cntDP = all.filter(b => b.status === 'DP').length;
  const cntBelum = all.filter(b => b.status === 'Belum').length;
  const rasio = totalTagihan ? Math.min(100, Math.round((totalTerbayarEfektif / totalTagihan) * 100)) : 0;

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-sm">
      <input type="month" value="${esc(ym)}" onchange="STATE.filters.bulan=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold ring-brand" />
      <select onchange="STATE.filters.tagihanStatus=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
        <option value="">Semua Status (${all.length})</option>
        <option value="Belum" ${STATE.filters.tagihanStatus === 'Belum' ? 'selected' : ''}>Belum Bayar (${cntBelum})</option>
        <option value="DP" ${STATE.filters.tagihanStatus === 'DP' ? 'selected' : ''}>DP / Sebagian (${cntDP})</option>
        <option value="Lunas" ${STATE.filters.tagihanStatus === 'Lunas' ? 'selected' : ''}>Lunas (${cntLunas})</option>
      </select>
      <input value="${esc(STATE.filters.tagihanSearch || '')}" oninput="STATE.filters.tagihanSearch=this.value; updateTagihanListUI()" placeholder="Cari murid / kelompok / ortu..." class="px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand" />
      <button type="button" onclick="exportTagihanCSV()" class="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5">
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
        <p class="text-lg sm:text-xl font-extrabold text-brand mt-1">${rasio}%</p>
        <p class="text-[11px] text-slate-500">${all.length} murid ditagih</p>
      </div>
    </div>

    <div id="tagihan-list-wrap">${renderTagihanListHTML(filtered)}</div>
  `;
}

function updatePaymentOverpayWarning() {
  const f = document.getElementById('form-payment');
  const warn = document.getElementById('pay-overpay-warn');
  if (!f || !warn) return;
  const tot = Number(f.elements.Total_Tagihan.value || 0);
  const byr = Number(f.elements.Sudah_Dibayar.value || 0);
  if (byr > tot && tot >= 0) {
    warn.textContent = `Perhatian: nominal dibayar melebihi total tagihan sebesar ${formatRp(byr - tot)}.`;
    warn.classList.remove('hidden');
  } else {
    warn.classList.add('hidden');
  }
}

function openPaymentModal(idMurid) {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const b = calculateStudentBills(ym).find(x => adminSameId(x.murid.ID_Murid, idMurid));
  if (!b) return;
  const canonicalMuridId = b.murid.ID_Murid;
  const p = b.payRecord || {
    ID_Bayar: '',
    Bulan: ym,
    ID_Murid: canonicalMuridId,
    Total_Tagihan: b.total,
    Sudah_Dibayar: b.dibayar,
    Tanggal_Bayar: b.dibayar > 0 ? toYMD(new Date()) : '',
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
        <button type="button" onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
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
              <button type="button" onclick="const f=document.getElementById('form-payment'); f.elements.Total_Tagihan.value=${Number(b.autoTotal)}; updatePaymentOverpayWarning();" class="text-[11px] font-bold text-brand hover:underline">Reset Otomatis</button>
            </div>
            <input type="number" name="Total_Tagihan" min="0" value="${Number(b.total)}" oninput="updatePaymentOverpayWarning()" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        ` : `<input type="hidden" name="Total_Tagihan" value="${Number(b.total)}" />`}

        <div>
          <div class="flex items-center justify-between mb-1">
            <label class="text-xs font-semibold text-slate-600">Nominal Sudah Dibayar (Rp)</label>
            <div class="flex gap-2">
              <button type="button" onclick="const f=document.getElementById('form-payment'); f.elements.Sudah_Dibayar.value=f.elements.Total_Tagihan.value; if(!f.elements.Tanggal_Bayar.value && Number(f.elements.Sudah_Dibayar.value)>0) f.elements.Tanggal_Bayar.value=toYMD(new Date()); updatePaymentOverpayWarning();" class="text-[11px] font-bold text-emerald-700 hover:underline">Lunas Penuh</button>
              <button type="button" onclick="const f=document.getElementById('form-payment'); f.elements.Sudah_Dibayar.value=0; f.elements.Tanggal_Bayar.value=''; updatePaymentOverpayWarning();" class="text-[11px] font-bold text-slate-500 hover:underline">Rp0</button>
            </div>
          </div>
          <input type="number" name="Sudah_Dibayar" min="0" value="${Number(p.Sudah_Dibayar || 0)}" oninput="const f=this.form; if(Number(this.value)>0 && !f.elements.Tanggal_Bayar.value) f.elements.Tanggal_Bayar.value=toYMD(new Date()); updatePaymentOverpayWarning();" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          <p id="pay-overpay-warn" class="hidden text-[11px] font-semibold text-amber-700 mt-1"></p>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Tanggal Bayar</label>
            <input type="date" name="Tanggal_Bayar" value="${esc(p.Tanggal_Bayar || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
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

  updatePaymentOverpayWarning();

  document.getElementById('form-payment').onsubmit = async (e) => {
    e.preventDefault();
    await withFormLock(e.target, async () => {
      const fd = Object.fromEntries(new FormData(e.target).entries());
      const tot = Math.max(0, Number(fd.Total_Tagihan || 0));
      const byr = Math.max(0, Number(fd.Sudah_Dibayar || 0));
      const st = tot === 0 || byr >= tot ? 'Lunas' : (byr > 0 ? 'DP' : 'Belum');
      const tglBayar = byr > 0 ? (fd.Tanggal_Bayar || toYMD(new Date())) : '';

      try {
        await apiPost('upsertRow', {
          sheet: 'Pembayaran',
          data: {
            ID_Bayar: p.ID_Bayar || '',
            Bulan: ym,
            ID_Murid: canonicalMuridId,
            Total_Tagihan: tot,
            Sudah_Dibayar: byr,
            Status_Bayar: st,
            Tanggal_Bayar: tglBayar,
            Metode: fd.Metode || 'Transfer',
            Catatan: String(fd.Catatan || '').trim()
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
    });
  };
}

function buildNotaHTML(b, ym) {
  const st = STATE.data?.Setting || {};
  const namaBimbel = st.Nama_Bimbel || 'BIMBEL PLATINUM';
  const brand = st.Theme_Color || '#1d4ed8';
  const sesiMap = {};
  (STATE.data?.Jadwal_Sesi || []).forEach(s => { sesiMap[adminIdKey(s.ID_Sesi)] = s; });

  const itemRows = [];
  if (b.basePaket > 0) {
    itemRows.push({ label: `Paket Bulanan — ${b.murid.Program || 'Bimbel'}`, qty: '1 bln', nominal: b.basePaket });
  }
  b.paketGroups.forEach(g => {
    itemRows.push({ label: `Paket Kelompok — ${g.Nama_Kelompok}`, qty: '1 bln', nominal: Number(g.Tarif_Kelompok || 0) });
  });
  b.mAbs
    .filter(a => BILLABLE_STATUSES.includes(a.Status_Absen) && (Number(a.Nominal_Tagihan || 0) > 0 || !b.hasPaket))
    .sort((x, y) => String(x.Tanggal || '').localeCompare(String(y.Tanggal || '')))
    .forEach(a => {
      const s = sesiMap[adminIdKey(a.ID_Sesi)];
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
        <div style="min-width:220px; font-size:12px; display:flex; flex-direction:column; gap:4px;">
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
  const b = calculateStudentBills(ym).find(x => adminSameId(x.murid.ID_Murid, idMurid));
  if (!b) return;
  window.__activeNota = { b, ym };

  openModal(`
    <div class="p-5 overflow-y-auto space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">Preview Nota Tagihan</h3>
        <button type="button" onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <div class="overflow-x-auto">${buildNotaHTML(b, ym)}</div>
      <div class="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">
        <button type="button" onclick="exportActiveNotaPNG()" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold flex items-center gap-1.5"><i data-lucide="image" class="w-3.5 h-3.5"></i> PNG</button>
        <button type="button" onclick="exportActiveNotaPDF()" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold flex items-center gap-1.5"><i data-lucide="file-text" class="w-3.5 h-3.5"></i> PDF</button>
        <button type="button" onclick="copyText(buildTagihanWAText(window.__activeNota.b, window.__activeNota.ym), 'Pesan WA tagihan disalin!')" class="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">Salin WA</button>
        <button type="button" data-id="${esc(b.murid.ID_Murid)}" onclick="sendTagihanWA(this.dataset.id)" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"><i data-lucide="message-circle" class="w-3.5 h-3.5"></i> Kirim WA</button>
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
    downloadAdminDataUrl(
      canvas.toDataURL('image/png'),
      `Nota_${sanitizeFilename(act.b.murid.Nama, 'Murid')}_${act.ym}.png`
    );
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
    exportCanvasToPDF(canvas, `Nota_${sanitizeFilename(act.b.murid.Nama, 'Murid')}_${act.ym}.pdf`, { orientation: 'portrait', margin: 10 });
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
  const b = calculateStudentBills(ym).find(x => adminSameId(x.murid.ID_Murid, idMurid));
  if (!b) return;
  const msg = buildTagihanWAText(b, ym);
  const waNum = formatWaNumber(b.murid.No_WA);
  if (!waNum) {
    copyText(msg, 'No. WA belum diisi — teks tagihan sudah disalin.');
    return;
  }
  openExternalBlank(`https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`);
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
            ${(STATE.data?.Pengajar || []).map(p => `<option value="${esc(p.ID_Pengajar)}" ${adminSameId(STATE.filters.feePengajar, p.ID_Pengajar) ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
          </select>
        ` : ''}
        <div class="flex rounded-xl border border-slate-300 overflow-hidden text-xs font-bold">
          <button type="button" onclick="STATE.filters.feeMode='platinum'; renderCurrentTab()" class="px-3 py-2 ${mode === 'platinum' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}">Tabel Platinum</button>
          <button type="button" onclick="STATE.filters.feeMode='detail'; renderCurrentTab()" class="px-3 py-2 ${mode === 'detail' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}">Rincian Sesi</button>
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
                    <button type="button" data-id="${esc(p.ID_Pengajar)}" onclick="openManualFeeModal(this.dataset.id)" class="px-3 py-1.5 rounded-xl bg-brand-soft text-brand text-[11px] font-bold">+ Baris Manual</button>
                  ` : ''}
                  <button type="button" data-id="${esc(p.ID_Pengajar)}" onclick="exportTeacherFeePNG(this.dataset.id)" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold">PNG</button>
                  <button type="button" data-id="${esc(p.ID_Pengajar)}" onclick="exportTeacherFeePDF(this.dataset.id)" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold">PDF</button>
                  <button type="button" data-id="${esc(p.ID_Pengajar)}" onclick="copyTeacherFeeWA(this.dataset.id)" class="px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">WA</button>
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
                          <button type="button" data-pgj="${esc(p.ID_Pengajar)}" data-row="${esc(mr.id)}" onclick="openManualFeeModal(this.dataset.pgj, this.dataset.row)" class="text-brand font-bold hover:underline">Edit</button>
                          <button type="button" data-row="${esc(mr.id)}" onclick="deleteManualFeeRow(this.dataset.row)" class="text-rose-600 font-bold hover:underline">Hapus</button>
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
                            <td class="py-2 pr-2 whitespace-nowrap font-semibold">${esc(formatShortDate(d.sesi.Tanggal))}<div class="text-[10px] text-slate-400">${esc(formatAdminTime(d.sesi.Jam_Mulai))}–${esc(formatAdminTime(d.sesi.Jam_Selesai))}</div></td>
                            <td class="py-2 px-2">
                              <div class="font-bold text-slate-900">${esc(d.sesi.Kelas_Kelompok)} • ${esc(d.calc.mapelLabel)}</div>
                              <div class="text-[10px] text-slate-500">${esc(d.sesi.Kategori)}${d.calc.isOverride ? ' • <span class="text-amber-700 font-bold">Override</span>' : ''}</div>
                            </td>
                            <td class="py-2 px-2 text-center" title="${esc((d.calc.siswaNames || []).join(', '))}">${d.calc.displaySiswa === '' ? '-' : esc(d.calc.displaySiswa)}</td>
                            <td class="py-2 px-2 text-right font-extrabold text-emerald-700">${formatRp(d.calc.fee)}</td>
                            ${isAdmin ? `<td class="py-2 pl-2 text-right"><button type="button" data-id="${esc(d.sesi.ID_Sesi)}" onclick="openSessionFeeOverrideModal(this.dataset.id)" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-[11px]">Edit</button></td>` : ''}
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
  const sesi = (STATE.data?.Jadwal_Sesi || []).find(s => adminSameId(s.ID_Sesi, idSesi));
  if (!sesi) return;
  const sesiKey = adminIdKey(sesi.ID_Sesi);
  const overrides = getSessionFeeOverridesMap();
  const matchedOvKey = Object.keys(overrides).find(k => adminSameId(k, sesiKey));
  const ov = matchedOvKey ? overrides[matchedOvKey] : {};
  const calc = calculateSessionFee(sesi);

  openModal(`
    <div class="p-6 space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-lg font-bold text-slate-900">Override Fee Sesi</h3>
          <p class="text-xs text-slate-500">${esc(sesi.Kelas_Kelompok)} • ${esc(formatShortDate(sesi.Tanggal))}</p>
        </div>
        <button type="button" onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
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
          ${matchedOvKey ? `<button type="button" data-id="${esc(sesiKey)}" onclick="clearSessionFeeOverride(this.dataset.id)" class="text-xs font-bold text-rose-600">Reset Otomatis</button>` : '<span></span>'}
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
    await withFormLock(e.target, async () => {
      const fd = Object.fromEntries(new FormData(e.target).entries());
      const map = pruneSessionFeeOverridesMap(getSessionFeeOverridesMap());
      map[sesiKey] = {
        fee: Math.max(0, Number(fd.fee || 0)),
        mapel: String(fd.mapel || '').trim(),
        siswa: String(fd.siswa || '').trim()
      };
      const ok = await saveSettingKeys({ Session_Fee_Overrides: JSON.stringify(map) }, 'Override fee sesi disimpan!');
      if (ok) closeModal();
    });
  };
}

async function clearSessionFeeOverride(idSesi) {
  const map = pruneSessionFeeOverridesMap(getSessionFeeOverridesMap());
  Object.keys(map).forEach(k => {
    if (adminSameId(k, idSesi)) delete map[k];
  });
  const ok = await saveSettingKeys({ Session_Fee_Overrides: JSON.stringify(map) }, 'Fee sesi dikembalikan ke perhitungan otomatis.');
  if (ok) closeModal();
}

function openManualFeeModal(idPengajar, rowId = '') {
  const ym = STATE.filters.bulan || toYMD(new Date()).slice(0, 7);
  const pgj = (STATE.data?.Pengajar || []).find(p => adminSameId(p.ID_Pengajar, idPengajar));
  const canonicalPgjId = pgj ? pgj.ID_Pengajar : idPengajar;
  const list = getManualFeeRows();
  const ex = rowId ? list.find(r => adminSameId(r.id, rowId)) : null;
  const r = ex || { id: '', bulan: ym, idPengajar: canonicalPgjId, kelas: '', mapel: '', jmlSiswa: '', jmlPertemuan: 1, fee: 50000 };

  openModal(`
    <div class="p-6 space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">${ex ? 'Edit Baris Fee Manual' : 'Tambah Baris Fee Manual'}</h3>
        <button type="button" onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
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
    await withFormLock(e.target, async () => {
      const fd = Object.fromEntries(new FormData(e.target).entries());
      const next = pruneManualFeeRowsList([...getManualFeeRows()]);
      const obj = {
        id: ex ? ex.id : generateId('MF'),
        bulan: ex ? ex.bulan : ym,
        idPengajar: canonicalPgjId,
        kelas: String(fd.kelas || '').trim(),
        mapel: String(fd.mapel || '').trim(),
        jmlSiswa: String(fd.jmlSiswa || '').trim(),
        jmlPertemuan: Math.max(1, Number(fd.jmlPertemuan || 1)),
        fee: Math.max(0, Number(fd.fee || 0))
      };
      if (!obj.kelas) return showToast('Kelas / keterangan wajib diisi.', 'warning');
      const idx = next.findIndex(x => adminSameId(x.id, obj.id));
      if (idx >= 0) next[idx] = obj;
      else next.push(obj);
      const ok = await saveSettingKeys({ Manual_Fee_Rows: JSON.stringify(next) }, 'Baris fee manual disimpan!');
      if (ok) closeModal();
    });
  };
}

function deleteManualFeeRow(rowId) {
  openConfirmModal('Hapus Baris Manual?', 'Baris fee manual ini akan dihapus dari rekap bulan ini.', async () => {
    const next = pruneManualFeeRowsList(getManualFeeRows().filter(x => !adminSameId(x.id, rowId)));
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
    downloadAdminDataUrl(
      canvas.toDataURL('image/png'),
      `Fee_${sanitizeFilename(item.pengajar.Nama, 'Pengajar')}_${ym}.png`
    );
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
    exportCanvasToPDF(canvas, `Fee_${sanitizeFilename(item.pengajar.Nama, 'Pengajar')}_${ym}.pdf`, { orientation: 'portrait', margin: 10 });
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
 * 4. DATA MURID (AUTO TARIF PROGRAM + CHECKLIST MULTI-KELOMPOK & MAPEL)
 * =========================================================================
 */
function getFilteredMuridList() {
  const q = normKey(STATE.filters.muridSearch || '');
  return (STATE.data?.Murid || []).filter(m => {
    if (STATE.filters.muridStatus && m.Status !== STATE.filters.muridStatus) return false;
    if (STATE.filters.muridProgram && normKey(m.Program) !== normKey(STATE.filters.muridProgram)) return false;
    if (STATE.filters.muridIncomplete && !isMuridIncomplete(m)) return false;
    if (!q) return true;
    const grps = getKelompokOfMurid(m.ID_Murid).map(g => g.Nama_Kelompok).join(' ');
    return normKey(`${m.Nama} ${m.Jenjang} ${m.Kelas_Kelompok} ${grps} ${m.Nama_Ortu} ${m.No_WA}`).includes(q);
  }).sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));
}

function renderMuridListHTML(list) {
  if (list.length === 0) {
    return `<div class="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-400">Belum ada data murid sesuai filter.</div>`;
  }

  return `
    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
      ${list.map(m => {
        const grps = getKelompokOfMurid(m.ID_Murid);
        const prg = getProgramByName(m.Program);
        const waNum = formatWaNumber(m.No_WA);
        const needComplete = isMuridIncomplete(m);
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
                  ? grps.map(g => {
                      const mp = getAdminStudentMapelInKelompok(g, m.ID_Murid);
                      return `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold ${g.Status === 'Nonaktif' ? 'bg-slate-100 text-slate-500 border border-slate-200' : 'bg-indigo-50 text-indigo-700 border border-indigo-100'}">${esc(g.Nama_Kelompok)}${mp ? ` (${esc(mp)})` : ''}${g.Status === 'Nonaktif' ? ' [Nonaktif]' : ''}</span>`;
                    }).join('')
                  : `<span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800">Belum masuk kelompok</span>`}
              </div>

              <p class="text-xs font-bold text-slate-800">
                ${esc(m.Skema_Biaya || 'Per Pertemuan')} • <span class="text-emerald-700">${formatRp(m.Tarif_Default)}</span>
              </p>
              ${m.Nama_Ortu || m.No_WA ? `<p class="text-[11px] text-slate-500 truncate">Ortu: ${esc(m.Nama_Ortu || '-')} ${m.No_WA ? `• ${esc(m.No_WA)}` : ''}</p>` : ''}
              ${needComplete ? `<p class="text-[11px] font-bold text-amber-700">⚠ Perlu dilengkapi tarif / kontak</p>` : ''}
            </div>

            <div class="flex gap-2">
              <button type="button" data-id="${esc(m.ID_Murid)}" onclick="openMuridModal(this.dataset.id)" class="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800">Edit & Kelompok</button>
              ${waNum ? `<a href="https://wa.me/${esc(waNum)}" target="_blank" rel="noopener noreferrer" class="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">WA</a>` : ''}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function updateMuridListUI() {
  const wrap = document.getElementById('murid-list-wrap');
  const cnt = document.getElementById('murid-count-label');
  if (!wrap) return renderCurrentTab();
  const list = getFilteredMuridList();
  if (cnt) cnt.textContent = `Menampilkan ${list.length} murid`;
  wrap.innerHTML = renderMuridListHTML(list);
}

function renderMuridHTML() {
  const programs = getProgramNames();
  const list = getFilteredMuridList();

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 min-w-[220px]">
        <input value="${esc(STATE.filters.muridSearch || '')}" oninput="STATE.filters.muridSearch=this.value; updateMuridListUI()" placeholder="Cari nama / kelompok / ortu..." class="px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand" />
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
        <button type="button" onclick="exportMuridCSV()" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">CSV</button>
        <button type="button" onclick="openMuridModal()" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold flex items-center gap-1.5">
          <i data-lucide="user-plus" class="w-3.5 h-3.5"></i> Tambah Murid
        </button>
      </div>
    </div>

    ${STATE.filters.muridIncomplete ? `
      <div class="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
        <span class="font-bold">Filter aktif: Hanya murid yang perlu dilengkapi data tarif / kontak</span>
        <button type="button" onclick="STATE.filters.muridIncomplete=false; renderCurrentTab()" class="font-extrabold text-amber-800 hover:underline">Tampilkan Semua</button>
      </div>
    ` : ''}

    <p id="murid-count-label" class="text-xs text-slate-500 px-1 font-semibold">Menampilkan ${list.length} murid</p>

    <div id="murid-list-wrap">${renderMuridListHTML(list)}</div>
  `;
}

function syncMuridProgramDefaults(progName) {
  const f = document.getElementById('form-murid');
  if (!f || f.elements.ID_Murid.value) return;
  const p = getProgramByName(progName);
  if (p) {
    if (p.defaultTipe) f.elements.Tipe_Kelas.value = p.defaultTipe;
    if (p.defaultSkema) f.elements.Skema_Biaya.value = p.defaultSkema;
    if (p.defaultTarifMurid !== undefined && p.defaultTarifMurid !== '') {
      f.elements.Tarif_Default.value = Number(p.defaultTarifMurid);
    }
  }
}

function toggleMuridKelompokMapel(cb) {
  const row = cb.closest('[data-murid-klp-row]');
  const inp = row ? row.querySelector('input[data-murid-mapel-klp]') : null;
  if (inp) {
    inp.disabled = !cb.checked;
    inp.classList.toggle('hidden', !cb.checked);
  }
}

function openMuridModal(id = '') {
  const programs = getProgramConfigList();
  const defPrg = programs[0] || { name: 'Reguler SD', defaultTipe: 'Offline', defaultSkema: 'Per Pertemuan', defaultTarifMurid: 35000 };
  const ex = id ? (STATE.data?.Murid || []).find(m => adminSameId(m.ID_Murid, id)) : null;
  const m = ex || {
    ID_Murid: '', Nama: '', Jenjang: '', Kelas_Kelompok: '', Program: defPrg.name,
    Tipe_Kelas: defPrg.defaultTipe || 'Offline', Skema_Biaya: defPrg.defaultSkema || 'Per Pertemuan',
    Tarif_Default: (defPrg.defaultTarifMurid !== undefined && defPrg.defaultTarifMurid !== '') ? Number(defPrg.defaultTarifMurid) : 35000,
    Nama_Ortu: '', No_WA: '', Preferensi_Waktu: '', Status: 'Aktif', Catatan: ''
  };

  const initialMemberGroups = ex ? getKelompokOfMurid(ex.ID_Murid) : [];
  const memberSet = new Set(initialMemberGroups.map(k => adminIdKey(k.ID_Kelompok)));
  const initialGroupNamesNorm = new Set(initialMemberGroups.map(k => normKey(k.Nama_Kelompok)));
  const allKelompok = getKelompokList()
    .filter(k => k.Status !== 'Nonaktif' || memberSet.has(adminIdKey(k.ID_Kelompok)))
    .sort((a, b) => typeof compareClassName === 'function'
      ? compareClassName(a.Nama_Kelompok, b.Nama_Kelompok)
      : String(a.Nama_Kelompok).localeCompare(String(b.Nama_Kelompok), 'id', { numeric: true }));
  const statusOptions = Array.from(new Set(['Aktif', 'Nonaktif', m.Status].filter(Boolean)));

  openModal(`
    <div class="p-6 overflow-y-auto space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">${ex ? 'Edit Murid' : 'Tambah Murid Baru'}</h3>
        <button type="button" onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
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
            ${statusOptions.map(s => `<option value="${esc(s)}" ${m.Status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
          </select>
        </div>

        <div class="sm:col-span-2 p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2">
          <div>
            <p class="text-xs font-extrabold text-indigo-900">Kelompok Belajar (Bisa Centang Lebih dari 1)</p>
            <p class="text-[11px] text-indigo-700">Centang kelompok lalu opsional isi mapel khusus jika siswa tidak mengikuti semua mapel di kelompok tersebut (pisahkan dengan koma).</p>
          </div>
          ${allKelompok.length === 0 ? `<p class="text-xs text-slate-500">Belum ada kelompok belajar. Buat dulu di menu Kelompok Belajar.</p>` : `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
              ${allKelompok.map(k => {
                const kId = adminIdKey(k.ID_Kelompok);
                const isChecked = memberSet.has(kId);
                const curMapel = ex ? getAdminStudentMapelInKelompok(k, ex.ID_Murid) : '';
                return `
                  <div data-murid-klp-row class="p-2 rounded-lg bg-white border border-indigo-100 hover:border-indigo-300 text-xs">
                    <label class="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" name="kelompok_cb" value="${esc(kId)}" ${isChecked ? 'checked' : ''}
                        onchange="toggleMuridKelompokMapel(this)"
                        class="w-4 h-4 rounded accent-[var(--brand)] shrink-0" />
                      <span class="min-w-0">
                        <span class="font-bold text-slate-900 block truncate">${esc(k.Nama_Kelompok)}${k.Status === 'Nonaktif' ? ' <span class="text-slate-400 font-normal">(Nonaktif)</span>' : ''}</span>
                        <span class="text-[10px] text-slate-500">${esc(k.Program)}${k.Skema_Biaya_Kelompok && k.Skema_Biaya_Kelompok !== 'Ikut Murid' ? ` • ${esc(k.Skema_Biaya_Kelompok)}` : ''}</span>
                      </span>
                    </label>
                    <input type="text" data-murid-mapel-klp="${esc(kId)}" value="${esc(curMapel)}" placeholder="Mapel khusus (opsional, cth: MTK, IPA)" ${isChecked ? '' : 'disabled'}
                      class="mt-1.5 w-full px-2 py-1 rounded-md border border-indigo-100 text-[11px] bg-slate-50 focus:bg-white ring-brand ${isChecked ? '' : 'hidden'}" />
                  </div>
                `;
              }).join('')}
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
          ${ex ? `<button type="button" data-sheet="Murid" data-id="${esc(m.ID_Murid)}" data-label="Murid" onclick="deleteMasterRowFromEl(this)" class="text-xs font-bold text-rose-600">Hapus</button>` : '<span></span>'}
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
    await withFormLock(e.target, async () => {
      const checkedIds = Array.from(e.target.querySelectorAll('input[name="kelompok_cb"]:checked')).map(el => adminIdKey(el.value));
      const mapelByKelompok = {};
      checkedIds.forEach(cid => {
        const inp = Array.from(e.target.querySelectorAll('input[data-murid-mapel-klp]'))
          .find(el => adminSameId(el.dataset.muridMapelKlp, cid));
        mapelByKelompok[cid] = parseMapelInputToList(inp?.value || '');
      });

      const fd = Object.fromEntries(new FormData(e.target).entries());
      delete fd.kelompok_cb;

      ['Nama', 'Jenjang', 'Kelas_Kelompok', 'Nama_Ortu', 'No_WA', 'Preferensi_Waktu', 'Catatan'].forEach(k => {
        if (fd[k] !== undefined) fd[k] = String(fd[k]).trim();
      });
      if (!fd.Nama) return showToast('Nama lengkap murid wajib diisi.', 'warning');
      fd.Tarif_Default = Math.max(0, Number(fd.Tarif_Default || 0));

      const checkedNamesNorm = new Set(checkedIds.map(cid => normKey(getKelompokById(cid)?.Nama_Kelompok)));
      const firstChecked = checkedIds.length ? getKelompokById(checkedIds[0]) : null;
      const kelasNorm = normKey(fd.Kelas_Kelompok);

      if (firstChecked && (!kelasNorm || (initialGroupNamesNorm.has(kelasNorm) && !checkedNamesNorm.has(kelasNorm)))) {
        fd.Kelas_Kelompok = firstChecked.Nama_Kelompok;
      } else if (!firstChecked && kelasNorm && initialGroupNamesNorm.has(kelasNorm)) {
        fd.Kelas_Kelompok = '';
      }

      const wasPersisted = Boolean(ex || fd.ID_Murid);
      let muridSavedOk = false;
      try {
        showLoading(true, 'Menyimpan data murid & kelompok...');
        const saved = await apiPost('upsertRow', { sheet: 'Murid', data: fd, actor: STATE.user.Nama_Tampil }, { silent: true });
        const savedId = saved?.ID_Murid || fd.ID_Murid;
        muridSavedOk = Boolean(savedId);
        if (savedId) e.target.elements.ID_Murid.value = savedId;

        if (savedId && (wasPersisted || checkedIds.length > 0)) {
          const matchPrimary = checkedIds.find(cid => normKey(getKelompokById(cid)?.Nama_Kelompok) === normKey(fd.Kelas_Kelompok));
          await apiPost('setMuridKelompok', {
            idMurid: savedId,
            kelompokIds: checkedIds,
            primaryKelompokId: matchPrimary || checkedIds[0] || '',
            mapelByKelompok,
            actor: STATE.user.Nama_Tampil
          }, { silent: true });
        }
        await refreshData({ silent: true });
        closeModal();
        renderAppShell();
        showToast('Data murid & keanggotaan kelompok tersimpan!');
      } catch (err) {
        if (muridSavedOk) {
          try {
            await refreshData({ silent: true });
            renderAppShell();
          } catch (_) {}
          showToast(`Data murid sudah tersimpan, tetapi gagal memperbarui kelompok: ${err.message}`, 'error');
        } else {
          showToast(err.message, 'error');
        }
      } finally {
        showLoading(false);
      }
    });
  };
}

function exportMuridCSV() {
  const list = getFilteredMuridList();
  if (!list.length) return showToast('Tidak ada data murid pada filter ini.', 'warning');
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
 * 5. KELOMPOK BELAJAR (MULTI-KEANGGOTAAN, MAPEL ANGGOTA & TARIF KELOMPOK)
 * =========================================================================
 */
function getFilteredKelompokList() {
  const q = normKey(STATE.filters.kelompokSearch || '');
  return getKelompokList().filter(k => {
    if (STATE.filters.kelompokStatus && k.Status !== STATE.filters.kelompokStatus) return false;
    if (STATE.filters.kelompokProgram && normKey(k.Program) !== normKey(STATE.filters.kelompokProgram)) return false;
    if (!q) return true;
    return normKey(`${k.Nama_Kelompok} ${k.Program} ${k.Catatan || ''}`).includes(q);
  }).sort((a, b) => typeof compareClassName === 'function'
    ? compareClassName(a.Nama_Kelompok, b.Nama_Kelompok)
    : String(a.Nama_Kelompok).localeCompare(String(b.Nama_Kelompok), 'id', { numeric: true }));
}

function openSesiFromKelompokEl(el) {
  if (!el) return;
  const k = getKelompokById(el.dataset.id);
  if (!k) return;
  openSesiModal('', {
    ID_Kelompok: k.ID_Kelompok,
    Kelas_Kelompok: k.Nama_Kelompok,
    Kategori: k.Program,
    ID_Pengajar: k.Default_Pengajar || '',
    ID_Ruangan: k.Default_Ruangan || ''
  });
}

function renderKelompokListHTML(list) {
  if (list.length === 0) {
    return `
      <div class="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-400">
        Belum ada kelompok belajar. Klik <b>Buat Kelompok</b> untuk mulai mengelompokkan murid (contoh: 6 SD A, TKA SD, UTBK).
      </div>
    `;
  }

  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[adminIdKey(p.ID_Pengajar)] = p; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[adminIdKey(r.ID_Ruangan)] = r; });
  const muridMap = {};
  (STATE.data?.Murid || []).forEach(m => { muridMap[adminIdKey(m.ID_Murid)] = m; });

  return `
    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
      ${list.map(k => {
        const prg = getProgramByName(k.Program);
        const pgj = pgjMap[adminIdKey(k.Default_Pengajar)];
        const rng = rngMap[adminIdKey(k.Default_Ruangan)];
        const memberIds = parseIdList(k.Anggota_IDs).map(adminIdKey).filter(id => muridMap[id]);
        const previewNames = memberIds.slice(0, 4).map(id => {
          const mp = getAdminStudentMapelInKelompok(k, id);
          return mp ? `${muridMap[id].Nama} (${mp})` : muridMap[id].Nama;
        });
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
              <button type="button" data-id="${esc(k.ID_Kelompok)}" onclick="openKelompokModal(this.dataset.id)" class="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800">Edit & Anggota</button>
              <button type="button" data-id="${esc(k.ID_Kelompok)}" onclick="openSesiFromKelompokEl(this)" class="px-3 py-2 rounded-xl bg-brand-soft text-brand text-xs font-bold">+ Sesi</button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function updateKelompokListUI() {
  const wrap = document.getElementById('kelompok-list-wrap');
  if (!wrap) return renderCurrentTab();
  wrap.innerHTML = renderKelompokListHTML(getFilteredKelompokList());
}

function renderKelompokHTML() {
  const programs = getProgramNames();
  const list = getFilteredKelompokList();

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 min-w-[220px]">
        <input value="${esc(STATE.filters.kelompokSearch || '')}" oninput="STATE.filters.kelompokSearch=this.value; updateKelompokListUI()" placeholder="Cari nama kelompok..." class="px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand" />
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
      <button type="button" onclick="openKelompokModal()" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold flex items-center gap-1.5 shrink-0">
        <i data-lucide="plus" class="w-3.5 h-3.5"></i> Buat Kelompok
      </button>
    </div>

    <div id="kelompok-list-wrap">${renderKelompokListHTML(list)}</div>
  `;
}

function toggleKelompokTarifInput() {
  const f = document.getElementById('form-kelompok');
  const wrap = document.getElementById('klp-tarif-wrap');
  if (!f || !wrap) return;
  const val = f.elements.Skema_Biaya_Kelompok.value;
  wrap.classList.toggle('hidden', !val || val === 'Ikut Murid');
}

function toggleKelompokMemberMapel(cb) {
  const countEl = document.getElementById('klp-selected-count');
  if (countEl) {
    countEl.textContent = document.querySelectorAll('#form-kelompok input[name="anggota_cb"]:checked').length;
  }
  const row = cb.closest('[data-klp-member-row]');
  const inp = row ? row.querySelector('input[data-mapel-for]') : null;
  if (inp) {
    inp.disabled = !cb.checked;
    inp.classList.toggle('hidden', !cb.checked);
  }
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
  const ex = id ? getKelompokById(id) : null;
  const k = ex || {
    ID_Kelompok: '', Nama_Kelompok: '', Program: programs[0] || 'Reguler SD', Tipe_Kelas: 'Offline',
    Default_Pengajar: '', Default_Ruangan: '', Skema_Biaya_Kelompok: 'Ikut Murid', Tarif_Kelompok: 0,
    Anggota_IDs: '', Mapel_Anggota: '', Status: 'Aktif', Catatan: ''
  };
  const skemaKlp = k.Skema_Biaya_Kelompok || 'Ikut Murid';
  const validMuridSet = new Set((STATE.data?.Murid || []).map(m => adminIdKey(m.ID_Murid)).filter(Boolean));
  const selectedIds = new Set(parseIdList(k.Anggota_IDs).map(adminIdKey).filter(mid => validMuridSet.has(mid)));
  const activeMurids = (STATE.data?.Murid || [])
    .filter(m => m.Status === 'Aktif' || selectedIds.has(adminIdKey(m.ID_Murid)))
    .sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));

  openModal(`
    <div class="p-6 overflow-y-auto space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-lg font-bold text-slate-900">${ex ? 'Edit Kelompok Belajar' : 'Buat Kelompok Belajar Baru'}</h3>
          ${ex ? `<p class="text-[11px] text-slate-500">Mengubah nama kelompok otomatis memperbarui Jadwal & kelas utama Murid.</p>` : ''}
        </div>
        <button type="button" onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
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
            ${['Aktif', 'Nonaktif'].map(s => `<option value="${s}" ${(k.Status || 'Aktif') === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Default Pengajar (untuk jadwal)</label>
          <select name="Default_Pengajar" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            <option value="">-- Tidak Ada --</option>
            ${(STATE.data?.Pengajar || []).map(p => `<option value="${esc(p.ID_Pengajar)}" ${adminSameId(k.Default_Pengajar, p.ID_Pengajar) ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Default Ruangan (untuk jadwal)</label>
          <select name="Default_Ruangan" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            <option value="">-- Tidak Ada --</option>
            ${(STATE.data?.Ruangan || []).map(r => `<option value="${esc(r.ID_Ruangan)}" ${adminSameId(k.Default_Ruangan, r.ID_Ruangan) ? 'selected' : ''}>${esc(r.Nama_Ruang)}</option>`).join('')}
          </select>
        </div>

        <div class="sm:col-span-2 p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-emerald-900 mb-1">Skema Biaya Kelompok</label>
            <select name="Skema_Biaya_Kelompok" onchange="toggleKelompokTarifInput()" class="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white ring-brand">
              <option value="Ikut Murid" ${skemaKlp === 'Ikut Murid' ? 'selected' : ''}>Ikut Tarif Default Murid</option>
              <option value="Per Pertemuan" ${skemaKlp === 'Per Pertemuan' ? 'selected' : ''}>Per Pertemuan (Khusus Kelompok)</option>
              <option value="Paket Bulanan" ${skemaKlp === 'Paket Bulanan' ? 'selected' : ''}>Paket Bulanan (Khusus Kelompok)</option>
            </select>
          </div>
          <div id="klp-tarif-wrap" class="${skemaKlp === 'Ikut Murid' ? 'hidden' : ''}">
            <label class="block text-xs font-bold text-emerald-900 mb-1">Nominal Tarif Kelompok (Rp)</label>
            <input type="number" name="Tarif_Kelompok" min="0" value="${Number(k.Tarif_Kelompok || 0)}" class="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white ring-brand" />
          </div>
        </div>

        <div class="sm:col-span-2 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <label class="text-xs font-extrabold text-slate-800 block">Pilih Anggota Murid (<span id="klp-selected-count">${selectedIds.size}</span> dipilih)</label>
              <p class="text-[10px] text-slate-500">Opsional: isi mapel khusus per murid jika anggota kelompok mengambil mapel berbeda (pisahkan koma).</p>
            </div>
            <input type="text" placeholder="Cari murid..." oninput="filterKelompokMemberList(this.value)" class="px-2.5 py-1 rounded-lg border border-slate-300 text-xs bg-white" />
          </div>
          ${activeMurids.length === 0 ? `<p class="text-xs text-slate-400">Belum ada murid aktif.</p>` : `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
              ${activeMurids.map(m => {
                const mKey = adminIdKey(m.ID_Murid);
                const isChecked = selectedIds.has(mKey);
                const curMapel = getAdminStudentMapelInKelompok(k, mKey);
                return `
                  <div data-klp-member-row data-search="${esc(normKey(`${m.Nama} ${m.Jenjang} ${m.Kelas_Kelompok} ${curMapel}`))}" class="p-2 rounded-lg bg-white border border-slate-200 hover:border-slate-300 text-xs">
                    <label class="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" name="anggota_cb" value="${esc(mKey)}" ${isChecked ? 'checked' : ''}
                        onchange="toggleKelompokMemberMapel(this)"
                        class="w-4 h-4 rounded accent-[var(--brand)] shrink-0" />
                      <span class="min-w-0">
                        <span class="font-bold text-slate-900 block truncate">${esc(m.Nama)}${m.Status !== 'Aktif' ? ' <span class="text-slate-400 font-normal">(Nonaktif)</span>' : ''}</span>
                        <span class="text-[10px] text-slate-500">${esc(m.Jenjang || '-')} • ${esc(m.Kelas_Kelompok || '-')}</span>
                      </span>
                    </label>
                    <input type="text" data-mapel-for="${esc(mKey)}" value="${esc(curMapel)}" placeholder="Mapel khusus murid (opsional)" ${isChecked ? '' : 'disabled'}
                      class="mt-1.5 w-full px-2 py-1 rounded-md border border-slate-200 text-[11px] bg-slate-50 focus:bg-white ring-brand ${isChecked ? '' : 'hidden'}" />
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <div class="sm:col-span-2">
          <label class="block text-xs font-semibold text-slate-600 mb-1">Catatan (opsional)</label>
          <input name="Catatan" value="${esc(k.Catatan || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>

        <div class="sm:col-span-2 flex items-center justify-between pt-3 border-t border-slate-100">
          ${ex ? `<button type="button" data-sheet="Kelompok" data-id="${esc(k.ID_Kelompok)}" data-label="Kelompok" onclick="deleteMasterRowFromEl(this)" class="text-xs font-bold text-rose-600">Hapus</button>` : '<span></span>'}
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
    await withFormLock(e.target, async () => {
      const checked = Array.from(e.target.querySelectorAll('input[name="anggota_cb"]:checked')).map(el => adminIdKey(el.value));
      const mapelInputs = Array.from(e.target.querySelectorAll('input[data-mapel-for]'));
      const mapelObj = {};
      checked.forEach(mid => {
        const inp = mapelInputs.find(el => adminSameId(el.dataset.mapelFor, mid));
        const list = parseMapelInputToList(inp?.value || '');
        if (list.length > 0) mapelObj[mid] = list;
      });

      const fd = Object.fromEntries(new FormData(e.target).entries());
      delete fd.anggota_cb;
      fd.Nama_Kelompok = String(fd.Nama_Kelompok || '').trim();
      fd.Catatan = String(fd.Catatan || '').trim();
      if (!fd.Nama_Kelompok) return showToast('Nama kelompok wajib diisi.', 'warning');

      const dupKlp = getKelompokList().find(x =>
        normKey(x.Nama_Kelompok) === normKey(fd.Nama_Kelompok) && !adminSameId(x.ID_Kelompok, fd.ID_Kelompok)
      );
      if (dupKlp) {
        return showToast(`Nama kelompok "${fd.Nama_Kelompok}" sudah digunakan kelompok lain.`, 'warning');
      }

      fd.Anggota_IDs = serializeIdList(checked);
      fd.Mapel_Anggota = Object.keys(mapelObj).length ? JSON.stringify(mapelObj) : '';
      fd.Tarif_Kelompok = (!fd.Skema_Biaya_Kelompok || fd.Skema_Biaya_Kelompok === 'Ikut Murid') ? 0 : Math.max(0, Number(fd.Tarif_Kelompok || 0));

      try {
        await apiPost('upsertRow', { sheet: 'Kelompok', data: fd, actor: STATE.user.Nama_Tampil });
        await refreshData({ silent: true });
        closeModal();
        renderAppShell();
        showToast('Kelompok belajar berhasil disimpan!');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  };
}

/**
 * =========================================================================
 * 6. MASTER DATA (PENGAJAR WARNA KONTRAS, RUANGAN, AKUN LOGIN)
 * =========================================================================
 */
function openUserFromPengajarEl(el) {
  if (!el) return;
  const p = (STATE.data?.Pengajar || []).find(x => adminSameId(x.ID_Pengajar, el.dataset.id));
  if (!p) return;
  openUserModal('', { ID_Pengajar: p.ID_Pengajar, Nama_Tampil: p.Nama, Role: 'Pengajar' });
}

function renderMasterHTML() {
  const tab = STATE.filters.masterTab || 'pengajar';
  let bodyHtml = '';

  if (tab === 'pengajar') {
    bodyHtml = `
      <div class="flex justify-end">
        <button type="button" onclick="openPengajarModal()" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">+ Tambah Pengajar</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        ${(STATE.data?.Pengajar || []).map(p => {
          const linkedUser = adminIdKey(p.ID_Pengajar)
            ? (STATE.data?.Users || []).find(u => adminSameId(u.ID_Pengajar, p.ID_Pengajar))
            : null;
          const isNonaktif = p.Status === 'Nonaktif';
          return `
            <div class="bg-white rounded-2xl p-4 border ${isNonaktif ? 'border-slate-200 opacity-75' : 'border-slate-200'} flex items-center justify-between gap-3 shadow-xs">
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-11 h-11 rounded-xl border border-black/10 shrink-0 flex items-center justify-center text-xs font-extrabold" style="background:${esc(p.Warna_Hex || '#cbd5e1')}; color:${getContrastColor(p.Warna_Hex || '#cbd5e1')};">
                  ${esc((p.Nama || 'P').slice(0, 2).toUpperCase())}
                </div>
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <h4 class="font-bold text-sm text-slate-900 truncate">${esc(p.Nama)}</h4>
                    ${isNonaktif ? `<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold">Nonaktif</span>` : ''}
                  </div>
                  <p class="text-xs text-slate-500 truncate">${esc(p.Mapel_Utama || '-')}${p.No_WA ? ` • ${esc(p.No_WA)}` : ''}</p>
                  <p class="text-[11px] mt-0.5 font-semibold ${linkedUser ? 'text-emerald-700' : 'text-amber-700'}">
                    ${linkedUser ? `Akun: @${esc(linkedUser.Username)}` : 'Belum ditautkan ke akun login'}
                  </p>
                </div>
              </div>
              <div class="flex flex-col gap-1 shrink-0">
                <button type="button" data-id="${esc(p.ID_Pengajar)}" onclick="openPengajarModal(this.dataset.id)" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">Edit</button>
                ${!linkedUser ? `<button type="button" data-id="${esc(p.ID_Pengajar)}" onclick="openUserFromPengajarEl(this)" class="px-3 py-1 rounded-xl bg-brand-soft text-brand text-[11px] font-bold">+ Akun</button>` : ''}
              </div>
            </div>
          `;
        }).join('') || `<div class="col-span-full bg-white rounded-2xl p-10 text-center text-sm text-slate-400 border border-slate-200">Belum ada pengajar.</div>`}
      </div>
    `;
  } else if (tab === 'ruangan') {
    bodyHtml = `
      <div class="flex justify-end">
        <button type="button" onclick="openRuanganModal()" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">+ Tambah Ruangan</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        ${(STATE.data?.Ruangan || []).map(r => {
          const isNonaktif = r.Status === 'Nonaktif';
          return `
            <div class="bg-white rounded-2xl p-4 border border-slate-200 ${isNonaktif ? 'opacity-75' : ''} flex items-center justify-between gap-3 shadow-xs">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <h4 class="font-bold text-sm text-slate-900 truncate">${esc(r.Nama_Ruang)}</h4>
                  ${isNonaktif ? `<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold">Nonaktif</span>` : ''}
                </div>
                <p class="text-xs text-slate-500">${esc(r.Tipe || 'Offline')} • Kapasitas ${esc(r.Kapasitas || '-')} siswa</p>
              </div>
              <button type="button" data-id="${esc(r.ID_Ruangan)}" onclick="openRuanganModal(this.dataset.id)" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold shrink-0">Edit</button>
            </div>
          `;
        }).join('') || `<div class="col-span-full bg-white rounded-2xl p-10 text-center text-sm text-slate-400 border border-slate-200">Belum ada ruangan.</div>`}
      </div>
    `;
  } else {
    bodyHtml = `
      <div class="flex justify-end">
        <button type="button" onclick="openUserModal()" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">+ Tambah Akun Login</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        ${(STATE.data?.Users || []).map(u => {
          const linked = adminIdKey(u.ID_Pengajar) ? (STATE.data?.Pengajar || []).find(p => adminSameId(p.ID_Pengajar, u.ID_Pengajar)) : null;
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
              <button type="button" data-id="${esc(u.ID_User)}" onclick="openUserModal(this.dataset.id)" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold shrink-0">Edit</button>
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
        <button type="button" data-tab="${t.id}" onclick="STATE.filters.masterTab=this.dataset.tab; renderCurrentTab()" class="px-4 py-2 rounded-xl text-xs font-bold border transition ${tab === t.id ? 'bg-brand text-white border-brand shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">
          ${t.label}
        </button>
      `).join('')}
    </div>
    ${bodyHtml}
  `;
}

function openPengajarModal(id = '') {
  const ex = id ? (STATE.data?.Pengajar || []).find(p => adminSameId(p.ID_Pengajar, id)) : null;
  const autoHex = getRecommendedTeacherColors('', 1)[0]?.hex || '#2563eb';
  const p = ex || { ID_Pengajar: '', Nama: '', Mapel_Utama: '', No_WA: '', Warna_Hex: autoHex, Status: 'Aktif' };

  openModal(`
    <div class="p-6 space-y-4 overflow-y-auto">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">${ex ? 'Edit Pengajar' : 'Tambah Pengajar'}</h3>
        <button type="button" onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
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
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Status</label>
          <select name="Status" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            ${['Aktif', 'Nonaktif'].map(s => `<option value="${s}" ${(p.Status || 'Aktif') === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        ${renderColorPickerBlock('pgj', p.Warna_Hex, p.ID_Pengajar, 'Warna di Jadwal')}
        <div class="flex items-center justify-between pt-3 border-t border-slate-100">
          ${ex ? `<button type="button" data-sheet="Pengajar" data-id="${esc(p.ID_Pengajar)}" data-label="Pengajar" onclick="deleteMasterRowFromEl(this)" class="text-xs font-bold text-rose-600">Hapus</button>` : '<span></span>'}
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
    await withFormLock(e.target, async () => {
      const fd = Object.fromEntries(new FormData(e.target).entries());
      fd.Nama = String(fd.Nama || '').trim();
      fd.Mapel_Utama = String(fd.Mapel_Utama || '').trim();
      fd.No_WA = String(fd.No_WA || '').trim();
      if (!fd.Nama) return showToast('Nama pengajar wajib diisi.', 'warning');

      try {
        await apiPost('upsertRow', { sheet: 'Pengajar', data: fd, actor: STATE.user.Nama_Tampil });
        await refreshData({ silent: true });
        closeModal();
        renderAppShell();
        showToast('Data pengajar disimpan!');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  };
}

function openRuanganModal(id = '') {
  const ex = id ? (STATE.data?.Ruangan || []).find(r => adminSameId(r.ID_Ruangan, id)) : null;
  const r = ex || { ID_Ruangan: '', Nama_Ruang: '', Kapasitas: 10, Tipe: 'Offline', Status: 'Aktif' };

  openModal(`
    <div class="p-6 space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">${ex ? 'Edit Ruangan' : 'Tambah Ruangan'}</h3>
        <button type="button" onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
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
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Status</label>
          <select name="Status" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            ${['Aktif', 'Nonaktif'].map(s => `<option value="${s}" ${(r.Status || 'Aktif') === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div class="flex items-center justify-between pt-3 border-t border-slate-100">
          ${ex ? `<button type="button" data-sheet="Ruangan" data-id="${esc(r.ID_Ruangan)}" data-label="Ruangan" onclick="deleteMasterRowFromEl(this)" class="text-xs font-bold text-rose-600">Hapus</button>` : '<span></span>'}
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
    await withFormLock(e.target, async () => {
      const fd = Object.fromEntries(new FormData(e.target).entries());
      fd.Nama_Ruang = String(fd.Nama_Ruang || '').trim();
      fd.Kapasitas = Math.max(1, Number(fd.Kapasitas || 10));
      if (!fd.Nama_Ruang) return showToast('Nama ruang wajib diisi.', 'warning');

      try {
        await apiPost('upsertRow', { sheet: 'Ruangan', data: fd, actor: STATE.user.Nama_Tampil });
        await refreshData({ silent: true });
        closeModal();
        renderAppShell();
        showToast('Data ruangan disimpan!');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  };
}

function handleUserRoleChange(role) {
  const f = document.getElementById('form-user');
  if (!f) return;
  if (role === 'Admin') {
    f.elements.ID_Pengajar.value = '';
  } else if (role === 'Pengajar' && !f.elements.ID_User.value && !f.elements.ID_Pengajar.value) {
    f.elements.ID_Pengajar.value = '__NEW__';
  }
  syncUserColorSection();
}

function syncUserColorSection() {
  const f = document.getElementById('form-user');
  const box = document.getElementById('user-color-section');
  if (!f || !box) return;
  const role = f.elements.Role.value;
  const pgjId = f.elements.ID_Pengajar.value;

  if (pgjId === '__NEW__') {
    const autoHex = getRecommendedTeacherColors('', 1)[0]?.hex || '#2563eb';
    box.classList.remove('hidden');
    box.innerHTML = renderColorPickerBlock('usr', autoHex, '', 'Warna Jadwal (untuk Pengajar Baru)');
    updateColorPickerUI('usr', autoHex, '');
    return;
  }

  const linked = pgjId ? (STATE.data?.Pengajar || []).find(x => adminSameId(x.ID_Pengajar, pgjId)) : null;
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
  if (!f || !idPengajar || idPengajar === '__NEW__' || f.elements.Nama_Tampil.value.trim()) return;
  const p = (STATE.data?.Pengajar || []).find(x => adminSameId(x.ID_Pengajar, idPengajar));
  if (p) f.elements.Nama_Tampil.value = p.Nama;
}

function openUserModal(id = '', prefill = null) {
  const ex = id ? (STATE.data?.Users || []).find(u => adminSameId(u.ID_User, id)) : null;
  const u = ex || {
    ID_User: '',
    Username: '',
    Password: '',
    Role: prefill?.Role || 'Pengajar',
    ID_Pengajar: prefill?.ID_Pengajar || '',
    Nama_Tampil: prefill?.Nama_Tampil || ''
  };
  const usersList = STATE.data?.Users || [];

  openModal(`
    <div class="p-6 space-y-4 overflow-y-auto">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">${ex ? 'Edit Akun Login' : 'Tambah Akun Login'}</h3>
        <button type="button" onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      ${ex ? `
        <div class="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
          ${renderAvatarHTML(ex, 'w-12 h-12', 'text-sm')}
          <div class="flex flex-wrap gap-2">
            <label class="px-3 py-1.5 rounded-lg bg-brand text-white text-xs font-semibold cursor-pointer">
              <input type="file" accept="image/*" class="hidden" data-id="${esc(ex.ID_User)}" onchange="handleAvatarUpload(this.files[0], this.dataset.id, 'user'); this.value='';" />
              Ganti Foto
            </label>
            ${(ex.Foto_URL || ex.Foto_File_ID) ? `<button type="button" data-id="${esc(ex.ID_User)}" onclick="handleAvatarDelete(this.dataset.id, 'user')" class="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold">Hapus Foto</button>` : ''}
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
            <input name="Username" value="${esc(u.Username)}" required autocomplete="off" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Password ${ex ? '(opsional)' : '(min. 4)'}</label>
            <input type="password" name="Password" ${ex ? '' : 'required'} minlength="4" placeholder="••••••" autocomplete="new-password" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Role</label>
            <select name="Role" onchange="handleUserRoleChange(this.value)" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Admin', 'Pengajar'].map(r => `<option value="${r}" ${u.Role === r ? 'selected' : ''}>${r}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Tautkan Pengajar</label>
            <select name="ID_Pengajar" onchange="autoFillUserNameFromPengajar(this.value); syncUserColorSection()" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              <option value="">-- Tidak Ada --</option>
              <option value="__NEW__" ${!ex && !u.ID_Pengajar && u.Role === 'Pengajar' ? 'selected' : ''}>+ Buat Pengajar Baru Otomatis</option>
              ${(STATE.data?.Pengajar || []).map(p => {
                const owner = usersList.find(x => adminSameId(x.ID_Pengajar, p.ID_Pengajar) && !adminSameId(x.ID_User, u.ID_User));
                return `<option value="${esc(p.ID_Pengajar)}" ${adminSameId(u.ID_Pengajar, p.ID_Pengajar) ? 'selected' : ''}>${esc(p.Nama)}${owner ? ` (tertaut @${esc(owner.Username)})` : ''}</option>`;
              }).join('')}
            </select>
          </div>
        </div>
        <div id="user-color-section" class="hidden p-3 rounded-xl bg-slate-50 border border-slate-200"></div>
        <div class="flex items-center justify-between pt-3 border-t border-slate-100">
          ${ex && !adminSameId(ex.ID_User, STATE.user?.ID_User) ? `<button type="button" data-sheet="Users" data-id="${esc(u.ID_User)}" data-label="Akun" onclick="deleteMasterRowFromEl(this)" class="text-xs font-bold text-rose-600">Hapus Akun</button>` : '<span></span>'}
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
    await withFormLock(e.target, async () => {
      let createdPgjIdNow = '';
      try {
        const form = e.target;
        const fd = Object.fromEntries(new FormData(form).entries());
        const chosenColor = fd.Warna_Hex ? normalizeHex(fd.Warna_Hex) : '';
        delete fd.Warna_Hex;

        fd.Nama_Tampil = String(fd.Nama_Tampil || '').trim();
        fd.Username = String(fd.Username || '').trim();
        const rawPassword = String(fd.Password || '');
        const trimmedPassword = rawPassword.trim();

        if (!fd.Nama_Tampil || !fd.Username) {
          return showToast('Nama tampil dan username wajib diisi.', 'warning');
        }
        if (/\s/.test(fd.Username)) {
          return showToast('Username tidak boleh mengandung spasi.', 'warning');
        }
        if (!ex) {
          if (trimmedPassword.length < 4) {
            return showToast('Password minimal 4 karakter dan tidak boleh hanya spasi.', 'warning');
          }
          fd.Password = trimmedPassword;
        } else if (rawPassword.length > 0) {
          if (trimmedPassword.length < 4) {
            return showToast('Password baru minimal 4 karakter (atau kosongkan jika tidak ingin mengubah).', 'warning');
          }
          fd.Password = trimmedPassword;
        } else {
          delete fd.Password;
        }

        const dupUname = (STATE.data?.Users || []).find(x =>
          String(x.Username || '').trim().toLowerCase() === fd.Username.toLowerCase() && !adminSameId(x.ID_User, fd.ID_User)
        );
        if (dupUname) {
          return showToast(`Username @${fd.Username} sudah digunakan akun lain.`, 'warning');
        }

        if (fd.Role === 'Pengajar' && !fd.ID_Pengajar) {
          return showToast('Pilih pengajar atau pilih "+ Buat Pengajar Baru Otomatis".', 'warning');
        }
        const dupPgj = (STATE.data?.Users || []).find(x =>
          fd.ID_Pengajar && fd.ID_Pengajar !== '__NEW__' && adminSameId(x.ID_Pengajar, fd.ID_Pengajar) && !adminSameId(x.ID_User, fd.ID_User)
        );
        if (dupPgj) {
          return showToast(`Pengajar tersebut sudah ditautkan ke akun @${dupPgj.Username}.`, 'warning');
        }

        if (fd.ID_Pengajar === '__NEW__') {
          if (form.dataset.createdPengajarId) {
            fd.ID_Pengajar = form.dataset.createdPengajarId;
          } else {
            const pgjName = fd.Nama_Tampil;
            const pgjColor = chosenColor || getRecommendedTeacherColors('', 1)[0]?.hex || '#2563eb';
            const pgjRes = await apiPost('upsertRow', {
              sheet: 'Pengajar',
              data: { ID_Pengajar: '', Nama: pgjName, Mapel_Utama: '', No_WA: '', Warna_Hex: pgjColor, Status: 'Aktif' },
              actor: STATE.user.Nama_Tampil
            });
            let linkedId = pgjRes?.ID_Pengajar || '';
            if (!linkedId) {
              const fresh = await apiPost('getAllData', { role: STATE.user.Role, idPengajar: STATE.user.ID_Pengajar }, { silent: true });
              const match = [...(fresh.Pengajar || [])].reverse().find(x => x.Nama === pgjName && normalizeHex(x.Warna_Hex) === pgjColor);
              linkedId = match ? match.ID_Pengajar : '';
            }
            if (!linkedId) throw new Error('Data pengajar baru gagal terbaca.');
            fd.ID_Pengajar = linkedId;
            createdPgjIdNow = linkedId;
            form.dataset.createdPengajarId = linkedId;
          }
        } else if (fd.ID_Pengajar && fd.Role === 'Pengajar' && chosenColor) {
          const linked = (STATE.data?.Pengajar || []).find(x => adminSameId(x.ID_Pengajar, fd.ID_Pengajar));
          if (linked && normalizeHex(linked.Warna_Hex) !== chosenColor) {
            await apiPost('upsertRow', {
              sheet: 'Pengajar',
              data: { ...linked, Warna_Hex: chosenColor },
              actor: STATE.user.Nama_Tampil
            });
          }
        }

        await apiPost('upsertRow', { sheet: 'Users', data: fd, actor: STATE.user.Nama_Tampil });
        delete form.dataset.createdPengajarId;
        await refreshData({ silent: true });
        if (adminSameId(fd.ID_User, STATE.user?.ID_User)) {
          syncSelfSessionAfterRefresh();
        }
        closeModal();
        renderAppShell();
        showToast('Akun login disimpan!');
      } catch (err) {
        if (createdPgjIdNow) {
          try {
            await apiPost('deleteRow', { sheet: 'Pengajar', id: createdPgjIdNow, actor: STATE.user.Nama_Tampil }, { silent: true });
            delete e.target.dataset.createdPengajarId;
          } catch (_) {}
        }
        showToast(err.message, 'error');
      }
    });
  };
}

/**
 * =========================================================================
 * 7. PENGATURAN (PROGRAM & FEE, IDENTITAS & LOGO, DASHBOARD, SISTEM)
 * =========================================================================
 */
function switchSettingTab(nextTab) {
  const savedTheme = STATE.data?.Setting?.Theme_Color;
  if (savedTheme) applyTheme(savedTheme);
  STATE.filters.settingTab = nextTab;
  renderCurrentTab();
}

async function handleIdentitasSubmit(e) {
  e.preventDefault();
  await withFormLock(e.target, async () => {
    const fd = Object.fromEntries(new FormData(e.target).entries());
    Object.keys(fd).forEach(k => {
      if (k !== 'Template_WA_Tagihan') fd[k] = String(fd[k] || '').trim();
    });
    await saveSettingKeys(fd, 'Identitas & tema disimpan!');
  });
}

async function handleSchedulePrefSubmit(e) {
  e.preventDefault();
  await withFormLock(e.target, async () => {
    const fd = new FormData(e.target);
    const timeFormat = String(fd.get('Time_Format') || '24h') === '12h' ? '12h' : '24h';
    const showSundayBool = Boolean(fd.get('Show_Sunday'));
    const showSundayStr = showSundayBool ? 'true' : 'false';

    if (STATE.filters) {
      STATE.filters.timeFormat = timeFormat;
      STATE.filters.showSunday = showSundayBool;
      if (!showSundayBool && STATE.filters.mobileScheduleDay === 'Minggu') {
        STATE.filters.mobileScheduleDay = 'Senin';
      }
    }
    safeAdminStorageSet('bp_time_format', timeFormat);
    safeAdminStorageSet('bp_show_sunday', showSundayStr);

    await saveSettingKeys(
      { Time_Format: timeFormat, Show_Sunday: showSundayStr },
      'Preferensi tampilan jadwal disimpan!'
    );
  });
}

function readDashboardFormToConfig(form) {
  const cur = getDashboardConfig();
  if (!form) return cur;
  const fd = new FormData(form);
  cur.showBanner = Boolean(fd.get('showBanner'));
  cur.bannerTitle = String(fd.get('bannerTitle') || '').trim();
  cur.bannerSubtitle = String(fd.get('bannerSubtitle') || '').trim();
  cur.bannerStyle = String(fd.get('bannerStyle') || 'gradient');
  cur.density = String(fd.get('density') || 'comfortable');
  cur.widgets = (cur.widgets || []).map((w, i) => ({
    ...w,
    enabled: Boolean(form.querySelector(`[data-widget-cb="${i}"]`)?.checked)
  }));
  return cur;
}

async function handleDashboardConfigSubmit(e) {
  e.preventDefault();
  await withFormLock(e.target, async () => {
    const cfg = readDashboardFormToConfig(e.target);
    await saveSettingKeys({ Dashboard_Config: JSON.stringify(cfg) }, 'Tampilan Dashboard disimpan!');
  });
}

function renderPengaturanHTML() {
  const tab = STATE.filters.settingTab || 'program';
  const st = STATE.data?.Setting || {};
  let bodyHtml = '';

  if (tab === 'program') {
    const programs = getProgramConfigList();
    bodyHtml = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-xs text-slate-500 font-semibold">Atur harga default murid dan skema fee pengajar per program secara terpisah.</p>
        <button type="button" onclick="openProgramModal()" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">+ Tambah Program</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        ${programs.map(p => `
          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-2">
            <div class="flex items-start justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <span class="w-3.5 h-3.5 rounded-full shrink-0" style="background:${esc(p.color || '#2563eb')}"></span>
                <h4 class="font-extrabold text-sm text-slate-900 truncate">${esc(p.name)}</h4>
              </div>
              <button type="button" data-id="${esc(p.id)}" onclick="openProgramModal(this.dataset.id)" class="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold shrink-0">Edit</button>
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
    const savedTheme = st.Theme_Color || '#1d4ed8';
    bodyHtml = `
      <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-5">
        <div class="flex flex-wrap items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
          ${renderLogoHTML('w-16 h-16', 'rounded-2xl')}
          <div class="space-y-1.5">
            <p class="text-sm font-extrabold text-slate-900">Logo Bimbel (Google Drive)</p>
            <p class="text-xs text-slate-500">Tampil di header aplikasi, halaman login, nota, jadwal export & fee PDF.</p>
            <div class="flex flex-wrap gap-2">
              <label class="px-3.5 py-1.5 rounded-xl bg-brand text-white text-xs font-bold cursor-pointer">
                <input type="file" accept="image/*" class="hidden" onchange="handleLogoUpload(this.files[0]); this.value='';" />
                Upload Logo
              </label>
              ${(st.Logo_URL || st.Logo_File_ID || st.Logo_Data) ? `<button type="button" onclick="handleLogoDelete()" class="px-3.5 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold">Hapus Logo</button>` : ''}
            </div>
          </div>
        </div>

        <form id="form-identitas" onsubmit="handleIdentitasSubmit(event)" class="space-y-4 text-sm">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label class="block text-xs font-semibold text-slate-600 mb-1">Nama Bimbel</label><input name="Nama_Bimbel" value="${esc(st.Nama_Bimbel || 'BIMBEL PLATINUM')}" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" /></div>
            <div><label class="block text-xs font-semibold text-slate-600 mb-1">Tahun Ajaran</label><input name="Tahun_Ajaran" value="${esc(st.Tahun_Ajaran || '')}" placeholder="Tahun Ajaran 2026/2027" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" /></div>
            <div class="sm:col-span-2"><label class="block text-xs font-semibold text-slate-600 mb-1">Alamat (tampil di Nota)</label><input name="Alamat" value="${esc(st.Alamat || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" /></div>
            <div><label class="block text-xs font-semibold text-slate-600 mb-1">Nama Bank</label><input name="Nama_Bank" value="${esc(st.Nama_Bank || '')}" placeholder="BRI / BCA / Mandiri" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" /></div>
            <div><label class="block text-xs font-semibold text-slate-600 mb-1">No. Rekening</label><input name="No_Rekening" value="${esc(st.No_Rekening || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" /></div>
            <div class="sm:col-span-2"><label class="block text-xs font-semibold text-slate-600 mb-1">Atas Nama Rekening</label><input name="Atas_Nama" value="${esc(st.Atas_Nama || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" /></div>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <label class="block text-xs font-semibold text-slate-600">Warna Tema Aplikasi</label>
              <button type="button" data-hex="${esc(savedTheme)}" onclick="document.getElementById('theme-color-inp').value=this.dataset.hex; applyTheme(this.dataset.hex);" class="text-[11px] font-bold text-slate-500 hover:underline">Batal Preview</button>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <input type="color" id="theme-color-inp" name="Theme_Color" value="${esc(savedTheme)}" oninput="applyTheme(this.value)" class="w-11 h-9 p-0.5 rounded-lg border border-slate-300 cursor-pointer" />
              ${THEME_PRESETS.map(tp => `<button type="button" data-hex="${esc(tp.hex)}" onclick="document.getElementById('theme-color-inp').value=this.dataset.hex; applyTheme(this.dataset.hex);" title="${esc(tp.name)}" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white shadow-xs" style="background:${esc(tp.hex)}">${esc(tp.name.split(' ')[0])}</button>`).join('')}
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
  } else if (tab === 'dashboard') {
    const cfg = getDashboardConfig();
    bodyHtml = `
      <form id="form-dash-cfg" onsubmit="handleDashboardConfigSubmit(event)" class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 text-sm">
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
                <button type="button" data-dash-move-btn onclick="moveDashboardWidget(${idx}, -1)" ${idx === 0 ? 'disabled class="px-2 py-1 rounded bg-slate-100 text-slate-300"' : 'class="px-2 py-1 rounded bg-white border border-slate-300 font-bold"'}>↑</button>
                <button type="button" data-dash-move-btn onclick="moveDashboardWidget(${idx}, 1)" ${idx === cfg.widgets.length - 1 ? 'disabled class="px-2 py-1 rounded bg-slate-100 text-slate-300"' : 'class="px-2 py-1 rounded bg-white border border-slate-300 font-bold"'}>↓</button>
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
  } else {
    const pubUrl = new URL(window.location.href);
    pubUrl.searchParams.set('mode', 'public');
    const pubUrlStr = pubUrl.toString();
    const oldCount = (STATE.data?.Jadwal_Sesi || []).filter(s => isDateOlderThanDays(s.Tanggal, 95)).length;
    const curTimeFmt = String(STATE.filters?.timeFormat || st.Time_Format || '24h').toLowerCase() === '12h' ? '12h' : '24h';
    const showSunday = typeof isSundayVisible === 'function'
      ? isSundayVisible()
      : String(st.Show_Sunday ?? 'false').toLowerCase() === 'true';

    bodyHtml = `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <form id="form-schedule-pref" onsubmit="handleSchedulePrefSubmit(event)" class="md:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 text-sm">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 class="text-sm font-extrabold text-slate-900">Preferensi Tampilan Jadwal</h4>
              <p class="text-xs text-slate-500">Berlaku pada jadwal internal, halaman jadwal publik, dan rincian jam sesi.</p>
            </div>
            <button type="submit" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">Simpan Tampilan</button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label class="block text-xs font-semibold text-slate-600 mb-1">Format Jam</label>
              <select name="Time_Format" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
                <option value="24h" ${curTimeFmt === '24h' ? 'selected' : ''}>24 Jam (contoh: 14:30 – 16:00)</option>
                <option value="12h" ${curTimeFmt === '12h' ? 'selected' : ''}>12 Jam (contoh: 02:30 PM – 04:00 PM)</option>
              </select>
            </div>
            <div class="flex items-end">
              <label class="flex items-center gap-2.5 w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 cursor-pointer">
                <input type="checkbox" name="Show_Sunday" value="true" ${showSunday ? 'checked' : ''} class="w-4 h-4 rounded accent-[var(--brand)] shrink-0" />
                Tampilkan Kolom Hari Minggu di Jadwal
              </label>
            </div>
          </div>
        </form>

        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h4 class="text-sm font-extrabold text-slate-900">Link Jadwal Publik (Tanpa Login)</h4>
          <p class="text-xs text-slate-500">Bagikan tautan ini ke orang tua atau murid untuk melihat jadwal secara read-only (tanpa data keuangan/kontak privat).</p>
          <input readonly value="${esc(pubUrlStr)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono" />
          <div class="flex gap-2">
            <button type="button" data-url="${esc(pubUrlStr)}" onclick="copyText(this.dataset.url, 'Link jadwal publik disalin!')" class="px-4 py-2 rounded-xl bg-brand text-white text-xs font-bold">Salin Link</button>
            <a href="${esc(pubUrlStr)}" target="_blank" rel="noopener noreferrer" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold">Buka</a>
          </div>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h4 class="text-sm font-extrabold text-slate-900">Perawatan Data Jadwal</h4>
          <p class="text-xs text-slate-500">Terdeteksi <strong>${oldCount}</strong> sesi jadwal berusia lebih dari 95 hari (~3 bulan). Menghapus jadwal lama membuat sinkronisasi tetap cepat.</p>
          <div class="flex flex-wrap gap-2">
            <button type="button" onclick="handleCleanOldSchedules()" class="px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">Bersihkan Jadwal &gt; 95 Hari</button>
            <button type="button" onclick="resetBrowserCacheAndRefresh()" class="px-4 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold">Reset Cache Browser</button>
          </div>
        </div>

        <div class="md:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <h4 class="text-sm font-extrabold text-slate-900 mb-3">Ringkasan Baris Database</h4>
          <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-center">
            ${[
              ['Pengajar', (STATE.data?.Pengajar || []).length],
              ['Ruangan', (STATE.data?.Ruangan || []).length],
              ['Akun', (STATE.data?.Users || []).length],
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
        <button type="button" data-tab="${t.id}" onclick="switchSettingTab(this.dataset.tab)" class="px-4 py-2 rounded-xl text-xs font-bold border transition ${tab === t.id ? 'bg-brand text-white border-brand shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">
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
  const isFlat = f.elements.feeMode.value === 'flat';
  tiered.classList.toggle('hidden', isFlat);
  flat.classList.toggle('hidden', !isFlat);
}

function openProgramModal(id = '') {
  const list = getProgramConfigList();
  const ex = id ? list.find(x => adminSameId(x.id, id)) : null;
  const defTiers = { '1': 20000, '2': 25000, '3': 30000, '4': 35000, '5': 40000, '6': 45000, '7': 50000, '8': 50000, '9+': 50000 };
  const p = ex || {
    id: '', name: '', color: '#2563eb', defaultTipe: 'Offline', defaultSkema: 'Per Pertemuan',
    defaultTarifMurid: 35000, feeMode: 'tiered', flatFee: 50000, hideSiswaIfFlat: false, tiers: { ...defTiers }
  };

  const tierKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9+'];
  const usedCount = ex
    ? (STATE.data?.Murid || []).filter(m => normKey(m.Program) === normKey(ex.name)).length
      + getKelompokList().filter(k => normKey(k.Program) === normKey(ex.name)).length
    : 0;

  openModal(`
    <div class="p-6 overflow-y-auto space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">${ex ? 'Edit Program & Fee' : 'Tambah Program Baru'}</h3>
        <button type="button" onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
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
        ${usedCount > 0 ? `<p class="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">Program ini sedang dipakai pada <b>${usedCount}</b> data Murid/Kelompok. Hindari mengubah ejaan nama agar perhitungan fee & warna tetap cocok.</p>` : ''}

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
          ${ex && list.length > 1 ? `<button type="button" data-id="${esc(p.id)}" onclick="deleteProgramConfig(this.dataset.id)" class="text-xs font-bold text-rose-600">Hapus</button>` : '<span></span>'}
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
    await withFormLock(e.target, async () => {
      const els = e.target.elements;
      const prgName = String(els.name.value || '').trim();
      if (!prgName) return showToast('Nama program wajib diisi.', 'warning');

      const curList = getProgramConfigList();
      const dup = curList.find(x => normKey(x.name) === normKey(prgName) && (!ex || !adminSameId(x.id, ex.id)));
      if (dup) return showToast(`Program "${prgName}" sudah ada.`, 'warning');

      const tiers = {};
      tierKeys.forEach(tk => { tiers[tk] = Math.max(0, Number(els[`tier_${tk}`]?.value || 0)); });
      const item = {
        id: ex ? ex.id : generateId('prg'),
        name: prgName,
        color: els.color.value || '#2563eb',
        defaultTipe: els.defaultTipe.value,
        defaultSkema: els.defaultSkema.value,
        defaultTarifMurid: Math.max(0, Number(els.defaultTarifMurid.value || 0)),
        feeMode: els.feeMode.value,
        flatFee: Math.max(0, Number(els.flatFee.value || tiers['1'] || 0)),
        hideSiswaIfFlat: Boolean(els.hideSiswaIfFlat.checked),
        tiers
      };

      const next = [...curList];
      const idx = next.findIndex(x => adminSameId(x.id, item.id));
      if (idx >= 0) next[idx] = item;
      else next.push(item);

      const ok = await saveSettingKeys({ Program_Config: JSON.stringify(next) }, 'Program & aturan fee disimpan!');
      if (ok) closeModal();
    });
  };
}

function deleteProgramConfig(id) {
  const cur = getProgramConfigList().find(x => adminSameId(x.id, id));
  const usedCount = cur
    ? (STATE.data?.Murid || []).filter(m => normKey(m.Program) === normKey(cur.name)).length
      + getKelompokList().filter(k => normKey(k.Program) === normKey(cur.name)).length
    : 0;
  const msg = usedCount > 0
    ? `Program "${cur.name}" masih digunakan oleh ${usedCount} data Murid/Kelompok. Yakin tetap menghapus dari pengaturan?`
    : 'Program ini akan dihapus dari daftar pengaturan.';

  openConfirmModal('Hapus Program?', msg, async () => {
    const next = getProgramConfigList().filter(x => !adminSameId(x.id, id));
    await saveSettingKeys({ Program_Config: JSON.stringify(next) }, 'Program dihapus.');
  }, 'Ya, Hapus');
}

async function moveDashboardWidget(idx, delta) {
  if (__movingDashboardWidget) return;
  const form = document.getElementById('form-dash-cfg');
  const cfg = readDashboardFormToConfig(form);
  const target = idx + delta;
  if (target < 0 || target >= cfg.widgets.length) return;

  __movingDashboardWidget = true;
  const btns = form ? Array.from(form.querySelectorAll('[data-dash-move-btn]')) : [];
  btns.forEach(btn => {
    btn.disabled = true;
    btn.classList.add('opacity-50', 'cursor-not-allowed');
  });

  try {
    const tmp = cfg.widgets[idx];
    cfg.widgets[idx] = cfg.widgets[target];
    cfg.widgets[target] = tmp;
    await saveSettingKeys({ Dashboard_Config: JSON.stringify(cfg) }, 'Urutan widget Dashboard diperbarui.');
  } finally {
    __movingDashboardWidget = false;
  }
}

async function handleLogoUpload(file) {
  if (!file) return;
  if (!String(file.type || '').startsWith('image/')) {
    return showToast('File logo harus berupa gambar (PNG/JPG/WEBP).', 'warning');
  }
  try {
    showLoading(true, 'Mengunggah logo ke Google Drive...');
    let comp = await compressImageFile(file, { maxSize: 220, quality: 0.82, keepPng: true });
    const estLen = String(comp?.base64Data || '').length + String(comp?.mimeType || '').length + 16;
    if (estLen > 46000) {
      comp = await compressImageFile(file, { maxSize: 180, quality: 0.72, keepPng: false });
    }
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

function handleLogoDelete() {
  openConfirmModal(
    'Hapus Logo Bimbel?',
    'Logo akan dihapus dari Google Drive dan tampilan aplikasi akan kembali ke ikon bawaan.',
    async () => {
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
    },
    'Ya, Hapus'
  );
}

function handleCleanOldSchedules() {
  openConfirmModal(
    'Bersihkan Jadwal > 95 Hari?',
    'Semua sesi jadwal yang lebih lama dari 95 hari akan dihapus permanen dari Spreadsheet.',
    async () => {
      try {
        const res = await apiPost('cleanOldSchedules', { actor: STATE.user.Nama_Tampil });
        await refreshData({ silent: true });

        if (Number(res.removed || 0) > 0) {
          const rawOv = getSessionFeeOverridesMap();
          const prunedOv = pruneSessionFeeOverridesMap(rawOv, { allowEmptyPrune: true });
          if (Object.keys(prunedOv).length !== Object.keys(rawOv).length) {
            await saveSettingKeys({ Session_Fee_Overrides: JSON.stringify(prunedOv) }, '', { skipRender: true });
          }
        }

        renderAppShell();
        showToast(`${res.removed || 0} jadwal lama berhasil dibersihkan.`);
      } catch (err) {
        showToast(err.message, 'error');
      }
    },
    'Ya, Bersihkan'
  );
}
