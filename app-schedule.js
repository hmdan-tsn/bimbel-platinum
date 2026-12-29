/**
 * =========================================================================
 * BIMBEL PLATINUM — JADWAL (DRAFT 1-REQUEST), EXPORT, ABSENSI & REKAP
 * =========================================================================
 */

let _isSavingJadwalDraft = false;
let _isSubmittingAbsensi = false;
let _isAddingTrial = false;

function escJsAttr(str) {
  return esc(String(str ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' '));
}

function getWeekAllSessions(curW) {
  if (!curW) return [];
  return (STATE.data?.Jadwal_Sesi || []).filter(s =>
    Boolean(s.Tanggal) && s.Tanggal >= curW.startDate && s.Tanggal <= curW.endDate
  );
}

/**
 * =========================================================================
 * 1. STATE & HELPER DRAFT JADWAL (SIMPAN SEKALIGUS VIA saveJadwalChanges)
 * =========================================================================
 */
function getDraftJadwalCount() {
  const d = STATE.draftJadwal;
  if (!d) return 0;
  return d.createdIds.length + d.updatedIds.length + d.deletedIds.length;
}

function isSesiDraft(idSesi) {
  const d = STATE.draftJadwal;
  if (!d) return false;
  return String(idSesi || '').startsWith('DRAFT-') || d.updatedIds.includes(idSesi);
}

function generateDraftSesiId() {
  return 'DRAFT-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
}

function ensureJadwalDraftSnapshot() {
  if (!STATE.draftJadwal) resetJadwalDraftState();
  if (!STATE.draftJadwal.snapshot) {
    STATE.draftJadwal.snapshot = JSON.parse(JSON.stringify(STATE.data?.Jadwal_Sesi || []));
  }
}

function resetJadwalDraftState() {
  STATE.draftJadwal = { snapshot: null, createdIds: [], updatedIds: [], deletedIds: [] };
}

function syncDraftIndicators() {
  if (typeof updateNavActiveAndDraftUI === 'function') {
    updateNavActiveAndDraftUI();
    if (typeof lucide !== 'undefined') lucide.createIcons();
    return;
  }
  const draftCount = getDraftJadwalCount();
  const jadwalNavBtn = document.querySelector('[data-nav-tab="jadwal"]');
  if (jadwalNavBtn) {
    const oldBadge = jadwalNavBtn.querySelector('[data-draft-badge]');
    if (draftCount > 0) {
      if (oldBadge) oldBadge.textContent = draftCount;
      else jadwalNavBtn.insertAdjacentHTML('beforeend', `<span data-draft-badge class="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-amber-950">${draftCount}</span>`);
    } else if (oldBadge) {
      oldBadge.remove();
    }
  }
}

function saveSesiToDraft(fd, existing) {
  ensureJadwalDraftSnapshot();
  const d = STATE.draftJadwal;
  if (!Array.isArray(STATE.data.Jadwal_Sesi)) STATE.data.Jadwal_Sesi = [];

  if (existing && existing.ID_Sesi) {
    const id = existing.ID_Sesi;
    const merged = { ...existing, ...fd, ID_Sesi: id };
    const idx = STATE.data.Jadwal_Sesi.findIndex(s => s.ID_Sesi === id);
    if (idx >= 0) STATE.data.Jadwal_Sesi[idx] = merged;
    if (!d.createdIds.includes(id) && !d.updatedIds.includes(id)) {
      d.updatedIds.push(id);
    }
    syncDraftIndicators();
    return merged;
  }

  const tempId = generateDraftSesiId();
  const newRow = { ...fd, ID_Sesi: tempId, Catatan: fd.Catatan || '' };
  STATE.data.Jadwal_Sesi.push(newRow);
  d.createdIds.push(tempId);
  syncDraftIndicators();
  return newRow;
}

function discardJadwalDraft() {
  openConfirmModal(
    'Batalkan Semua Draft?',
    'Semua penambahan, perubahan, dan penghapusan jadwal yang belum disimpan akan dikembalikan seperti semula.',
    () => {
      if (STATE.draftJadwal?.snapshot) {
        STATE.data.Jadwal_Sesi = JSON.parse(JSON.stringify(STATE.draftJadwal.snapshot));
      }
      resetJadwalDraftState();
      renderAppShell();
      showToast('Semua perubahan draft dibatalkan.', 'info');
    },
    'Ya, Batalkan'
  );
}

async function saveAllJadwalDraft() {
  if (_isSavingJadwalDraft) return;
  const d = STATE.draftJadwal;
  const total = getDraftJadwalCount();
  if (!d || total === 0) return;

  const deletes = Array.from(new Set(d.deletedIds));
  const updates = Array.from(new Set(d.updatedIds))
    .map(id => (STATE.data.Jadwal_Sesi || []).find(s => s.ID_Sesi === id))
    .filter(Boolean);
  const creates = Array.from(new Set(d.createdIds))
    .map(id => (STATE.data.Jadwal_Sesi || []).find(s => s.ID_Sesi === id))
    .filter(Boolean)
    .map(r => ({ ...r, ID_Sesi: '' }));

  _isSavingJadwalDraft = true;
  try {
    showLoading(true, `Menyimpan ${total} perubahan jadwal sekaligus...`);
    await apiPost('saveJadwalChanges', {
      creates,
      updates,
      deletes,
      actor: STATE.user.Nama_Tampil
    }, { silent: true });

    resetJadwalDraftState();
    try {
      showLoading(true, 'Menyinkronkan jadwal terbaru dari server...');
      await refreshData({ silent: true });
      showToast(`${total} perubahan jadwal berhasil disimpan!`);
    } catch (syncErr) {
      showToast('Jadwal sudah tersimpan di server. Klik Sinkron untuk memuat ulang.', 'warning');
    }
    renderAppShell();
  } catch (err) {
    showToast(`Gagal menyimpan draft jadwal: ${err.message}`, 'error');
  } finally {
    _isSavingJadwalDraft = false;
    showLoading(false);
  }
}

/**
 * =========================================================================
 * 2. HALAMAN JADWAL KBM 7 HARI (TABEL DESKTOP + KARTU MOBILE + EXPORT)
 * =========================================================================
 */
function getFilteredWeekSessions() {
  const weeks = getAvailableWeeks();
  if (!weeks.some(w => w.key === STATE.filters.weekKey)) {
    STATE.filters.weekKey = getCurrentWeekObj().key;
  }
  const curW = weeks.find(w => w.key === STATE.filters.weekKey) || getCurrentWeekObj();
  const weekAll = getWeekAllSessions(curW);
  const filtered = weekAll.filter(s => {
    const matchPgj = !STATE.filters.pengajar || s.ID_Pengajar === STATE.filters.pengajar;
    const matchKat = !STATE.filters.kategori || s.Kategori === STATE.filters.kategori;
    return matchPgj && matchKat;
  });
  return { weeks, curW, weekAll, filtered };
}

function stepScheduleWeek(delta) {
  const weeks = getAvailableWeeks();
  let idx = weeks.findIndex(w => w.key === STATE.filters.weekKey);
  if (idx < 0) idx = weeks.findIndex(w => w.key === getCurrentWeekObj().key);
  if (idx < 0) return;
  // getAvailableWeeks() diurutkan terbaru -> terlama, sehingga delta +1 mundur indeks
  const nextIdx = idx - delta;
  if (nextIdx >= 0 && nextIdx < weeks.length) {
    STATE.filters.weekKey = weeks[nextIdx].key;
    renderCurrentTab();
  }
}

function renderJadwalHTML() {
  const isAdmin = STATE.user?.Role === 'Admin';
  const { weeks, curW, weekAll, filtered } = getFilteredWeekSessions();
  const pgjList = STATE.data?.Pengajar || [];
  const programNames = Array.from(new Set([
    ...getProgramNames(),
    ...(STATE.data?.Jadwal_Sesi || []).map(s => s.Kategori).filter(Boolean)
  ]));

  const draftCount = getDraftJadwalCount();
  const d = STATE.draftJadwal;
  const viewMode = STATE.filters.scheduleViewMode || 'auto';

  // Audit selalu membandingkan seluruh sesi pada minggu aktif agar bentrok lintas filter tetap terdeteksi
  const conflictCount = isAdmin
    ? weekAll.filter(s => s.Status_Sesi !== 'Kosong / Libur' && evaluateSessionValidation(s, weekAll).level === 'red').length
    : 0;

  const mobileWrapCls = viewMode === 'cards' ? 'block' : (viewMode === 'table' ? 'hidden' : 'md:hidden');
  const tableWrapCls = viewMode === 'table' ? 'block' : (viewMode === 'cards' ? 'hidden' : 'hidden md:block');

  return `
    <!-- Panel Filter & Toolbar -->
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial">
          <button onclick="stepScheduleWeek(-1)" title="Minggu Sebelumnya" class="p-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-600 shrink-0">
            <i data-lucide="chevron-left" class="w-4 h-4"></i>
          </button>
          <select onchange="STATE.filters.weekKey=this.value; renderCurrentTab()" class="min-w-0 flex-1 sm:w-64 px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-bold ring-brand">
            ${weeks.map(w => `<option value="${esc(w.key)}" ${w.key === curW.key ? 'selected' : ''}>${esc(w.label)}</option>`).join('')}
          </select>
          <button onclick="stepScheduleWeek(1)" title="Minggu Berikutnya" class="p-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-600 shrink-0">
            <i data-lucide="chevron-right" class="w-4 h-4"></i>
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          ${isAdmin ? `
            <button onclick="openSesiModal()" class="px-3.5 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold flex items-center gap-1.5 shadow-xs">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i> Tambah Sesi
            </button>
            <button onclick="openDuplicateWeekModal()" class="px-3 py-2 rounded-xl bg-brand-soft border border-brand-soft text-brand text-xs font-bold flex items-center gap-1.5">
              <i data-lucide="copy" class="w-3.5 h-3.5"></i> Duplikat
            </button>
            <button onclick="openConflictAuditModal()" class="px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${conflictCount > 0 ? 'bg-rose-50 border-rose-300 text-rose-700' : 'bg-slate-50 border-slate-200 text-slate-700'}">
              <i data-lucide="${conflictCount > 0 ? 'alert-triangle' : 'shield-check'}" class="w-3.5 h-3.5"></i>
              Audit${conflictCount > 0 ? ` (${conflictCount})` : ''}
            </button>
          ` : ''}
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100">
        <select onchange="STATE.filters.kategori=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Program</option>
          ${programNames.map(k => `<option value="${esc(k)}" ${STATE.filters.kategori === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}
        </select>

        <select onchange="STATE.filters.pengajar=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Pengajar</option>
          ${pgjList.map(p => `<option value="${esc(p.ID_Pengajar)}" ${STATE.filters.pengajar === p.ID_Pengajar ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
        </select>

        <div class="flex rounded-xl border border-slate-300 overflow-hidden text-xs font-bold">
          ${[
            { id: 'auto', label: 'Auto' },
            { id: 'table', label: 'Tabel' },
            { id: 'cards', label: 'Kartu' }
          ].map(m => `
            <button onclick="STATE.filters.scheduleViewMode='${m.id}'; renderCurrentTab()" class="flex-1 py-2 transition ${viewMode === m.id ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}">
              ${m.label}
            </button>
          `).join('')}
        </div>

        <div class="flex items-center gap-1.5">
          <button onclick="exportSchedulePNG()" class="flex-1 py-2 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold flex items-center justify-center gap-1">
            <i data-lucide="image" class="w-3.5 h-3.5"></i> PNG
          </button>
          <button onclick="exportSchedulePDF()" class="flex-1 py-2 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold flex items-center justify-center gap-1">
            <i data-lucide="file-text" class="w-3.5 h-3.5"></i> PDF
          </button>
          <button onclick="copyScheduleWA()" class="flex-1 py-2 px-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-bold flex items-center justify-center gap-1">
            <i data-lucide="message-circle" class="w-3.5 h-3.5"></i> WA
          </button>
        </div>
      </div>

      ${pgjList.length > 0 ? `
        <div class="flex flex-wrap items-center gap-1.5 pt-1">
          <span class="text-[11px] font-bold text-slate-400 mr-1">Filter Cepat Warna:</span>
          <button onclick="STATE.filters.pengajar=''; renderCurrentTab()" class="px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${!STATE.filters.pengajar ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">
            Semua
          </button>
          ${pgjList.map(p => {
            const bg = p.Warna_Hex || '#cbd5e1';
            const active = STATE.filters.pengajar === p.ID_Pengajar;
            return `<button onclick="STATE.filters.pengajar='${active ? '' : escJsAttr(p.ID_Pengajar)}'; renderCurrentTab()"
              class="px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${active ? 'ring-2 ring-slate-900 ring-offset-1 scale-105' : 'border-black/10 opacity-90 hover:opacity-100'}"
              style="background:${esc(bg)}; color:${getContrastColor(bg)};">
              ${esc(p.Nama)}
            </button>`;
          }).join('')}
        </div>
      ` : ''}
    </div>

    <!-- Banner Sticky Simpan Semua Draft (Khusus Admin) -->
    ${isAdmin && draftCount > 0 ? `
      <div class="sticky top-[61px] sm:top-[65px] z-10 bg-amber-50 border-2 border-amber-400 rounded-2xl px-4 py-3 shadow-md flex flex-wrap items-center justify-between gap-2.5">
        <div class="text-xs sm:text-sm text-amber-950 font-semibold">
          <strong>${draftCount} perubahan jadwal belum disimpan</strong>
          <span class="block sm:inline sm:ml-2 text-[11px] sm:text-xs font-medium text-amber-800">
            (+${d.createdIds.length} baru • ${d.updatedIds.length} diedit • ${d.deletedIds.length} dihapus)
          </span>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button onclick="discardJadwalDraft()" class="px-3 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-100">
            Batal Semua
          </button>
          <button onclick="saveAllJadwalDraft()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm flex items-center gap-1.5">
            <i data-lucide="save" class="w-3.5 h-3.5"></i> Simpan Semua
          </button>
        </div>
      </div>
    ` : ''}

    <!-- Tampilan Mobile Day View -->
    <div class="${mobileWrapCls}">
      ${buildMobileScheduleCardsHTML(curW, filtered, { readOnly: !isAdmin, allWeekSessions: weekAll })}
    </div>

    <!-- Tampilan Desktop Matrix Table -->
    <div class="${tableWrapCls} bg-white rounded-2xl border border-slate-200 p-4 overflow-x-auto shadow-xs">
      ${buildScheduleTableHTML(curW, filtered, { readOnly: !isAdmin, forExport: false, allWeekSessions: weekAll })}
    </div>
  `;
}

function getScheduleGroupRows(sessions, readOnly) {
  const rowMap = new Map();

  // Daftarkan kelompok yang punya sesi minggu ini
  sessions.forEach(s => {
    const klp = resolveKelompok(s);
    const label = klp ? klp.Nama_Kelompok : (s.Kelas_Kelompok || 'Tanpa Kelompok');
    const key = klp ? `ID:${klp.ID_Kelompok}` : `NM:${normKey(label)}`;
    if (!rowMap.has(key)) {
      rowMap.set(key, {
        key,
        idKelompok: klp?.ID_Kelompok || '',
        kelas: label,
        kategori: klp?.Program || s.Kategori || '',
        tipe: klp?.Tipe_Kelas || '',
        defaultPengajar: klp?.Default_Pengajar || '',
        defaultRuangan: klp?.Default_Ruangan || '',
        memberCount: klp ? parseIdList(klp.Anggota_IDs).length : getMembersOfKelompok(s).length,
        sessions: []
      });
    }
    rowMap.get(key).sessions.push(s);
  });

  // Saat mode Admin edit tanpa filter ketat, tampilkan juga Kelompok aktif agar mudah klik sel kosong
  if (!readOnly && !STATE.filters.pengajar) {
    getKelompokList()
      .filter(k => k.Status !== 'Nonaktif')
      .filter(k => !STATE.filters.kategori || normKey(k.Program) === normKey(STATE.filters.kategori))
      .forEach(k => {
        const key = `ID:${k.ID_Kelompok}`;
        if (!rowMap.has(key)) {
          rowMap.set(key, {
            key,
            idKelompok: k.ID_Kelompok,
            kelas: k.Nama_Kelompok,
            kategori: k.Program || '',
            tipe: k.Tipe_Kelas || '',
            defaultPengajar: k.Default_Pengajar || '',
            defaultRuangan: k.Default_Ruangan || '',
            memberCount: parseIdList(k.Anggota_IDs).length,
            sessions: []
          });
        }
      });
  }

  return Array.from(rowMap.values()).sort((a, b) => {
    const catCmp = String(a.kategori || '').localeCompare(String(b.kategori || ''));
    if (catCmp !== 0) return catCmp;
    return String(a.kelas || '').localeCompare(String(b.kelas || ''), 'id', { numeric: true });
  });
}

function openEmptySlotFromBtn(btn) {
  openSesiModal('', {
    Tanggal: btn.dataset.tgl,
    Hari: btn.dataset.hari,
    ID_Kelompok: btn.dataset.klpId || '',
    Kelas_Kelompok: btn.dataset.kelas || '',
    Kategori: btn.dataset.kat || '',
    ID_Pengajar: btn.dataset.pgj || '',
    ID_Ruangan: btn.dataset.rng || ''
  });
}

function buildScheduleTableHTML(curW, sessions, { readOnly = false, forExport = false, allWeekSessions = null } = {}) {
  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[p.ID_Pengajar] = p; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[r.ID_Ruangan] = r; });

  const validationPool = Array.isArray(allWeekSessions) ? allWeekSessions : sessions;
  const rows = getScheduleGroupRows(sessions, readOnly || forExport);
  if (rows.length === 0) {
    return `<div class="py-12 text-center text-sm text-slate-400">Belum ada jadwal pada minggu ini.${!readOnly && !forExport ? ' Klik <b>Tambah Sesi</b> atau buat <b>Kelompok Belajar</b> terlebih dahulu.' : ''}</div>`;
  }

  const headerRows = HARI_LIST.map(h => {
    const ymd = curW.datesByHari[h];
    const isToday = !forExport && ymd === toYMD(new Date());
    return `<th class="border border-slate-300 px-2 py-2.5 text-center min-w-[125px] ${isToday ? 'bg-brand text-white' : 'bg-slate-100 text-slate-800'}">
      <div class="text-xs font-extrabold">${h}</div>
      <div class="text-[10px] font-semibold ${isToday ? 'opacity-90' : 'text-slate-500'}">${esc(formatShortDate(ymd))}</div>
    </th>`;
  }).join('');

  const bodyRows = rows.map(row => {
    const prg = getProgramByName(row.kategori);
    const prgColor = prg?.color || '#475569';
    const cells = HARI_LIST.map(h => {
      const ymd = curW.datesByHari[h];
      const list = row.sessions
        .filter(s => s.Tanggal === ymd || (!s.Tanggal && s.Hari === h))
        .sort((a, b) => (a.Jam_Mulai || '').localeCompare(b.Jam_Mulai || ''));

      const cardsHtml = list.map(s => {
        const pgj = pgjMap[s.ID_Pengajar];
        const rng = rngMap[s.ID_Ruangan];
        const isLibur = s.Status_Sesi === 'Kosong / Libur';
        const isDone = s.Status_Sesi === 'Selesai';
        const bg = isLibur ? '#e2e8f0' : (pgj?.Warna_Hex || '#cbd5e1');
        const fg = isLibur ? '#475569' : getContrastColor(bg);
        const isDraft = !forExport && isSesiDraft(s.ID_Sesi);
        const val = (!forExport && !readOnly && !isLibur) ? evaluateSessionValidation(s, validationPool) : { level: 'green', errors: [] };

        return `<div ${readOnly || forExport ? '' : `onclick="openSesiModal('${escJsAttr(s.ID_Sesi)}')"`}
          title="${esc(s.Mapel)} (${esc(s.Jam_Mulai)}–${esc(s.Jam_Selesai)})${pgj ? ` • ${esc(pgj.Nama)}` : ''}${val.errors?.length ? ` | BENTROK: ${esc(val.errors.join('; '))}` : ''}"
          class="schedule-cell relative rounded-lg p-1.5 text-center ${readOnly || forExport ? '' : 'cursor-pointer'}"
          style="background:${esc(bg)}; color:${fg}; ${isDraft ? 'outline:2px dashed #0f172a; outline-offset:-2px;' : ''}">
          ${val.level === 'red' ? `<span class="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-extrabold flex items-center justify-center shadow-xs">!</span>` : ''}
          <div class="text-[11px] font-extrabold leading-tight ${isLibur ? 'line-through' : ''}">${esc(s.Mapel)}</div>
          <div class="text-[10px] opacity-90 font-medium">${esc(s.Jam_Mulai)}–${esc(s.Jam_Selesai)}</div>
          ${pgj ? `<div class="text-[9px] font-bold opacity-90 truncate">${esc(pgj.Nama)}</div>` : ''}
          <div class="flex flex-wrap items-center justify-center gap-0.5 mt-0.5">
            ${rng ? `<span class="text-[9px] font-bold px-1.5 rounded bg-black/15">${esc(rng.Nama_Ruang)}</span>` : ''}
            ${isDone && !forExport ? `<span class="text-[9px] font-bold px-1 rounded bg-white/30">✓</span>` : ''}
            ${isDraft ? `<span class="text-[9px] font-extrabold px-1 rounded bg-white/40">• Draft</span>` : ''}
          </div>
        </div>`;
      }).join('');

      const addBtn = (!readOnly && !forExport) ? `
        <button type="button" onclick="openEmptySlotFromBtn(this)"
          data-tgl="${esc(ymd)}" data-hari="${esc(h)}"
          data-klp-id="${esc(row.idKelompok)}" data-kelas="${esc(row.kelas)}"
          data-kat="${esc(row.kategori)}" data-pgj="${esc(row.defaultPengajar)}"
          data-rng="${esc(row.defaultRuangan)}"
          class="empty-slot-btn w-full rounded-lg border border-dashed border-transparent hover:border-slate-300 text-slate-300 text-[11px] font-bold transition ${list.length ? 'py-0.5 mt-1' : 'py-4'}">
          +
        </button>` : '';

      return `<td class="border border-slate-200 p-1.5 align-top bg-white">
        <div class="space-y-1">${cardsHtml}${addBtn}</div>
      </td>`;
    }).join('');

    return `
      <tr>
        <td class="border border-slate-300 px-3 py-2 bg-slate-50/80 align-top sticky left-0 z-[1] min-w-[155px]" style="${forExport ? 'position:static;' : ''}">
          <div class="text-xs font-extrabold text-slate-900 leading-tight">${esc(row.kelas)}</div>
          <div class="flex flex-wrap items-center gap-1 mt-1">
            ${row.kategori ? `<span class="inline-block px-1.5 py-0.5 rounded text-[9px] font-bold text-white" style="background:${esc(prgColor)}">${esc(row.kategori)}</span>` : ''}
            ${!forExport && !readOnly && row.memberCount > 0 ? `<span class="text-[10px] text-slate-500 font-semibold">${row.memberCount} siswa</span>` : ''}
          </div>
        </td>
        ${cells}
      </tr>
    `;
  }).join('');

  return `
    <table class="w-full border-collapse text-left">
      <thead>
        <tr>
          <th class="border border-slate-300 px-3 py-2.5 bg-slate-100 text-slate-800 text-xs font-extrabold sticky left-0 z-[2] min-w-[155px]" style="${forExport ? 'position:static;' : ''}">
            Kelompok / Kelas
          </th>
          ${headerRows}
        </tr>
      </thead>
      <tbody>${bodyRows}</tbody>
    </table>
  `;
}

function buildMobileScheduleCardsHTML(curW, sessions, { readOnly = false, allWeekSessions = null } = {}) {
  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[p.ID_Pengajar] = p; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[r.ID_Ruangan] = r; });

  const validationPool = Array.isArray(allWeekSessions) ? allWeekSessions : sessions;

  if (!HARI_LIST.includes(STATE.filters.mobileScheduleDay)) {
    STATE.filters.mobileScheduleDay = getHariName(new Date());
  }
  const activeDay = STATE.filters.mobileScheduleDay;
  const activeYmd = curW.datesByHari[activeDay] || curW.startDate;

  const dayTabs = HARI_LIST.map(h => {
    const ymd = curW.datesByHari[h];
    const count = sessions.filter(s => s.Tanggal === ymd || (!s.Tanggal && s.Hari === h)).length;
    const isActive = h === activeDay;
    return `
      <button onclick="STATE.filters.mobileScheduleDay='${h}'; ${STATE.isPublicMode ? 'renderPublicSchedulePage()' : 'renderCurrentTab()'}"
        class="shrink-0 min-w-[54px] px-2.5 py-2 rounded-xl border text-center transition ${isActive ? 'bg-brand text-white border-brand shadow-xs' : 'bg-white text-slate-700 border-slate-200'}">
        <div class="text-[11px] font-extrabold">${HARI_SHORT[h]}</div>
        <div class="text-[10px] ${isActive ? 'opacity-90' : 'text-slate-400'}">${parseYMD(ymd).getDate()}</div>
        ${count > 0 ? `<div class="mt-0.5 text-[9px] font-bold px-1 rounded-full ${isActive ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'}">${count}</div>` : `<div class="mt-0.5 h-3.5"></div>`}
      </button>
    `;
  }).join('');

  const daySessions = sessions
    .filter(s => s.Tanggal === activeYmd || (!s.Tanggal && s.Hari === activeDay))
    .sort((a, b) => (a.Jam_Mulai || '').localeCompare(b.Jam_Mulai || ''));

  const cards = daySessions.length === 0
    ? `<div class="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-400">Tidak ada jadwal pada hari ${esc(activeDay)}, ${esc(formatShortDate(activeYmd))}.</div>`
    : daySessions.map(s => {
        const pgj = pgjMap[s.ID_Pengajar];
        const rng = rngMap[s.ID_Ruangan];
        const isLibur = s.Status_Sesi === 'Kosong / Libur';
        const isDone = s.Status_Sesi === 'Selesai';
        const bg = isLibur ? '#e2e8f0' : (pgj?.Warna_Hex || '#cbd5e1');
        const isDraft = isSesiDraft(s.ID_Sesi);
        const val = (!readOnly && !isLibur) ? evaluateSessionValidation(s, validationPool) : { level: 'green', errors: [] };

        return `
          <div ${readOnly ? '' : `onclick="openSesiModal('${escJsAttr(s.ID_Sesi)}')"`}
            class="bg-white rounded-2xl border ${val.level === 'red' ? 'border-rose-400' : (isDraft ? 'border-dashed border-slate-800' : 'border-slate-200')} p-3.5 shadow-xs flex items-start gap-3 ${readOnly ? '' : 'cursor-pointer active:scale-[0.99] transition'}">
            <div class="w-1.5 self-stretch rounded-full shrink-0" style="background:${esc(bg)}"></div>
            <div class="flex-1 min-w-0 space-y-1">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-sm font-extrabold text-slate-900 truncate ${isLibur ? 'line-through opacity-60' : ''}">${esc(s.Kelas_Kelompok)} • ${esc(s.Mapel)}</p>
                  <p class="text-xs font-semibold text-slate-500">${esc(s.Jam_Mulai)}–${esc(s.Jam_Selesai)} • ${esc(s.Kategori)}</p>
                </div>
                <span class="px-2 py-0.5 rounded-lg text-[10px] font-bold shrink-0 ${isLibur ? 'bg-slate-200 text-slate-700' : (isDone ? 'bg-emerald-50 text-emerald-700' : 'bg-brand-soft text-brand')}">
                  ${isDraft ? '• Draft' : esc(s.Status_Sesi || 'Terjadwal')}
                </span>
              </div>
              <div class="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-600">
                ${pgj ? `<span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full border border-black/10" style="background:${esc(bg)}"></span>${esc(pgj.Nama)}</span>` : '<span class="text-slate-400">Tanpa pengajar</span>'}
                ${rng ? `<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">${esc(rng.Nama_Ruang)}</span>` : ''}
                ${val.level === 'red' ? `<span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">Bentrok!</span>` : ''}
              </div>
            </div>
          </div>
        `;
      }).join('');

  return `
    <div class="space-y-3">
      <div class="flex gap-1.5 overflow-x-auto pb-1">${dayTabs}</div>
      <div class="flex items-center justify-between px-1">
        <p class="text-xs font-extrabold text-slate-700">${esc(activeDay)}, ${esc(formatFullDate(activeYmd))}</p>
        ${!readOnly ? `
          <button onclick="openSesiModal('', { Tanggal: '${escJsAttr(activeYmd)}', Hari: '${escJsAttr(activeDay)}' })" class="px-3 py-1.5 rounded-xl bg-brand text-white text-[11px] font-bold">
            + Sesi
          </button>
        ` : ''}
      </div>
      <div class="space-y-2.5">${cards}</div>
    </div>
  `;
}

/**
 * =========================================================================
 * 3. MODAL TAMBAH/EDIT SESI, DUPLIKAT MINGGU & AUDIT BENTROK
 * =========================================================================
 */
function syncHariMingguFromDate(ymd) {
  const f = document.getElementById('form-sesi');
  if (!f || !ymd) return;
  const d = parseYMD(ymd);
  f.Hari.value = getHariName(d);
  f.Minggu_Ke.value = buildWeekObj(getMondayOf(d)).label;
}

function syncSesiPengajarChips(idPengajar) {
  document.querySelectorAll('[data-pgj-chip]').forEach(btn => {
    const active = btn.dataset.pgjChip === idPengajar;
    btn.style.boxShadow = active ? '0 0 0 2px #ffffff, 0 0 0 4px #0f172a' : 'none';
    btn.style.transform = active ? 'scale(1.04)' : 'scale(1)';
    btn.style.opacity = (!idPengajar || active) ? '1' : '0.68';
  });
}

function pickSesiPengajar(idPengajar) {
  const f = document.getElementById('form-sesi');
  if (!f) return;
  f.ID_Pengajar.value = f.ID_Pengajar.value === idPengajar ? '' : idPengajar;
  syncSesiPengajarChips(f.ID_Pengajar.value);
  updateSesiValidationUI();
}

function handleSesiKelompokChange(idKelompok) {
  const f = document.getElementById('form-sesi');
  const customWrap = document.getElementById('sesi-custom-kelas-wrap');
  if (!f) return;

  if (idKelompok === '__CUSTOM__') {
    if (customWrap) customWrap.classList.remove('hidden');
    f.Kelas_Kelompok.value = f.Kelas_Kelompok_Custom.value.trim();
    updateSesiValidationUI();
    return;
  }

  if (customWrap) customWrap.classList.add('hidden');
  const klp = getKelompokById(idKelompok);
  if (klp) {
    f.Kelas_Kelompok.value = klp.Nama_Kelompok;
    if (klp.Program) {
      if (!Array.from(f.Kategori.options).some(o => o.value === klp.Program)) {
        const opt = document.createElement('option');
        opt.value = klp.Program;
        opt.textContent = klp.Program;
        f.Kategori.appendChild(opt);
      }
      f.Kategori.value = klp.Program;
    }
    if (klp.Default_Pengajar) {
      f.ID_Pengajar.value = klp.Default_Pengajar;
      syncSesiPengajarChips(klp.Default_Pengajar);
    }
    if (klp.Default_Ruangan) {
      f.ID_Ruangan.value = klp.Default_Ruangan;
    }
  } else {
    f.Kelas_Kelompok.value = '';
  }
  updateSesiValidationUI();
}

function updateSesiValidationUI() {
  const f = document.getElementById('form-sesi');
  const box = document.getElementById('sesi-validation-box');
  if (!f || !box) return;

  if (f.Status_Sesi?.value === 'Kosong / Libur') {
    box.innerHTML = `<div class="p-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-semibold">ℹ Sesi berstatus Kosong / Libur — tidak diperhitungkan dalam bentrok jadwal.</div>`;
    return;
  }

  const isCustom = f.ID_Kelompok.value === '__CUSTOM__';
  const draft = {
    ID_Sesi: f.ID_Sesi.value || '',
    Tanggal: f.Tanggal.value,
    Jam_Mulai: f.Jam_Mulai.value,
    Jam_Selesai: f.Jam_Selesai.value,
    ID_Kelompok: isCustom ? '' : f.ID_Kelompok.value,
    Kelas_Kelompok: isCustom ? (f.Kelas_Kelompok_Custom?.value || '').trim() : f.Kelas_Kelompok.value,
    ID_Pengajar: f.ID_Pengajar.value,
    ID_Ruangan: f.ID_Ruangan.value
  };

  if (timeToMin(draft.Jam_Mulai) >= 0 && timeToMin(draft.Jam_Selesai) >= 0 && timeToMin(draft.Jam_Selesai) <= timeToMin(draft.Jam_Mulai)) {
    box.innerHTML = `<div class="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">⚠ Jam selesai harus lebih besar dari jam mulai.</div>`;
    return;
  }

  const res = evaluateSessionValidation(draft, STATE.data?.Jadwal_Sesi || []);
  if (res.level === 'red') {
    box.innerHTML = `<div class="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold space-y-0.5">${res.errors.map(e => `<div>⚠ ${esc(e)}</div>`).join('')}</div>`;
  } else if (res.level === 'yellow') {
    box.innerHTML = `<div class="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold space-y-0.5">${res.warnings.map(w => `<div>⚠ ${esc(w)}</div>`).join('')}</div>`;
  } else if (draft.Tanggal && draft.Jam_Mulai && draft.Jam_Selesai && (draft.Kelas_Kelompok || draft.ID_Pengajar)) {
    box.innerHTML = `<div class="p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">✓ Slot aman — tidak ada bentrok pengajar, ruangan, maupun kelompok.</div>`;
  } else {
    box.innerHTML = '';
  }
}

function openSesiModal(idSesi = '', prefill = null) {
  const existing = (STATE.data?.Jadwal_Sesi || []).find(s => s.ID_Sesi === idSesi);
  const curW = getAvailableWeeks().find(w => w.key === STATE.filters.weekKey) || getCurrentWeekObj();
  const programs = getProgramNames();
  const activeKelompoks = getKelompokList().filter(k => k.Status !== 'Nonaktif');

  const initDate = existing?.Tanggal || prefill?.Tanggal || toYMD(new Date());
  const matchedKlp = existing
    ? resolveKelompok(existing)
    : (prefill?.ID_Kelompok ? getKelompokById(prefill.ID_Kelompok) : getKelompokByName(prefill?.Kelas_Kelompok));

  // Pertahankan kelompok Nonaktif di dropdown jika masih tertaut ke sesi lama
  const kelompokOptions = [...activeKelompoks];
  if (matchedKlp && !kelompokOptions.some(k => k.ID_Kelompok === matchedKlp.ID_Kelompok)) {
    kelompokOptions.push(matchedKlp);
  }

  const useCustom = Boolean((existing?.Kelas_Kelompok || prefill?.Kelas_Kelompok) && !matchedKlp);
  const s = existing || {
    ID_Sesi: '',
    Minggu_Ke: prefill?.Minggu_Ke || buildWeekObj(getMondayOf(parseYMD(initDate))).label || curW.label,
    Tanggal: initDate,
    Hari: prefill?.Hari || getHariName(parseYMD(initDate)),
    Jam_Mulai: prefill?.Jam_Mulai || '14:30',
    Jam_Selesai: prefill?.Jam_Selesai || '16:00',
    Kategori: matchedKlp?.Program || prefill?.Kategori || programs[0] || 'Reguler SD',
    ID_Kelompok: matchedKlp?.ID_Kelompok || '',
    Kelas_Kelompok: matchedKlp?.Nama_Kelompok || prefill?.Kelas_Kelompok || '',
    Mapel: '',
    ID_Pengajar: prefill?.ID_Pengajar || matchedKlp?.Default_Pengajar || '',
    ID_Ruangan: prefill?.ID_Ruangan || matchedKlp?.Default_Ruangan || '',
    Status_Sesi: 'Terjadwal',
    Catatan: ''
  };

  window.__sesiKeepOpen = false;
  const selectVal = useCustom ? '__CUSTOM__' : (s.ID_Kelompok || '');

  openModal(`
    <div class="p-5 overflow-y-auto space-y-3">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h3 class="text-lg font-bold text-slate-900">${existing ? 'Edit Sesi (Draft)' : 'Tambah Sesi (Draft)'}</h3>
          <p class="text-[11px] text-slate-500">Perubahan langsung tampil — kirim sekaligus lewat tombol Simpan Semua.</p>
        </div>
        <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>

      <div id="sesi-validation-box"></div>

      <form id="form-sesi" class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
        <input type="hidden" name="ID_Sesi" value="${esc(s.ID_Sesi)}" />
        <input type="hidden" name="Minggu_Ke" value="${esc(s.Minggu_Ke)}" />
        <input type="hidden" name="Kelas_Kelompok" value="${esc(s.Kelas_Kelompok)}" />

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Tanggal</label>
          <input type="date" name="Tanggal" value="${esc(s.Tanggal)}" onchange="syncHariMingguFromDate(this.value); updateSesiValidationUI()" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Hari</label>
          <input name="Hari" value="${esc(s.Hari)}" readonly class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-600" />
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Jam Mulai</label>
          <input type="time" name="Jam_Mulai" value="${esc(s.Jam_Mulai)}" onchange="updateSesiValidationUI()" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Jam Selesai</label>
          <input type="time" name="Jam_Selesai" value="${esc(s.Jam_Selesai)}" onchange="updateSesiValidationUI()" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>

        <div class="sm:col-span-2">
          <label class="block text-xs font-semibold text-slate-600 mb-1">Kelompok Belajar</label>
          <select name="ID_Kelompok" onchange="handleSesiKelompokChange(this.value)" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            <option value="">-- Pilih Kelompok Belajar --</option>
            ${kelompokOptions.map(k => `<option value="${esc(k.ID_Kelompok)}" ${selectVal === k.ID_Kelompok ? 'selected' : ''}>${esc(k.Nama_Kelompok)} • ${esc(k.Program)} (${parseIdList(k.Anggota_IDs).length} siswa)${k.Status === 'Nonaktif' ? ' [Nonaktif]' : ''}</option>`).join('')}
            <option value="__CUSTOM__" ${selectVal === '__CUSTOM__' ? 'selected' : ''}>+ Nama Kelas Manual / Lainnya</option>
          </select>
        </div>

        <div id="sesi-custom-kelas-wrap" class="sm:col-span-2 ${useCustom ? '' : 'hidden'}">
          <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Kelas Manual</label>
          <input name="Kelas_Kelompok_Custom" value="${esc(useCustom ? s.Kelas_Kelompok : '')}" oninput="document.getElementById('form-sesi').Kelas_Kelompok.value=this.value.trim(); updateSesiValidationUI()" placeholder="Misal: Kelas Trial SD" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Program</label>
          <select name="Kategori" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            ${Array.from(new Set([...programs, s.Kategori].filter(Boolean))).map(k => `<option value="${esc(k)}" ${s.Kategori === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Mapel</label>
          <input name="Mapel" value="${esc(s.Mapel)}" required placeholder="Matematika, IPA, TKA..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>

        <div class="sm:col-span-2">
          <label class="block text-xs font-semibold text-slate-600 mb-1.5">Pilih Cepat Warna Pengajar</label>
          <div class="flex flex-wrap gap-1.5 mb-2">
            ${(STATE.data?.Pengajar || []).map(p => {
              const bg = p.Warna_Hex || '#cbd5e1';
              return `<button type="button" data-pgj-chip="${esc(p.ID_Pengajar)}" onclick="pickSesiPengajar('${escJsAttr(p.ID_Pengajar)}')"
                class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition"
                style="background:${esc(bg)}; color:${getContrastColor(bg)};">${esc(p.Nama)}</button>`;
            }).join('')}
          </div>
          <select name="ID_Pengajar" onchange="syncSesiPengajarChips(this.value); updateSesiValidationUI()" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand">
            <option value="">-- Tanpa Pengajar --</option>
            ${(STATE.data?.Pengajar || []).map(p => `<option value="${esc(p.ID_Pengajar)}" ${s.ID_Pengajar === p.ID_Pengajar ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
          </select>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Ruangan</label>
          <select name="ID_Ruangan" onchange="updateSesiValidationUI()" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            <option value="">-- Pilih Ruangan --</option>
            ${(STATE.data?.Ruangan || []).map(r => `<option value="${esc(r.ID_Ruangan)}" ${s.ID_Ruangan === r.ID_Ruangan ? 'selected' : ''}>${esc(r.Nama_Ruang)}${r.Kapasitas ? ` (${r.Kapasitas})` : ''}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Status Sesi</label>
          <select name="Status_Sesi" onchange="updateSesiValidationUI()" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            ${['Terjadwal', 'Selesai', 'Kosong / Libur'].map(st => `<option value="${st}" ${s.Status_Sesi === st ? 'selected' : ''}>${st}</option>`).join('')}
          </select>
        </div>

        <div class="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
          ${existing ? `<button type="button" onclick="deleteSesi('${escJsAttr(s.ID_Sesi)}')" class="px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold">Hapus</button>` : '<span></span>'}
          <div class="flex flex-wrap gap-2">
            <button type="button" onclick="closeModal()" class="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
            ${!existing ? `<button type="submit" onclick="window.__sesiKeepOpen=true" class="px-3.5 py-2 rounded-xl bg-brand-soft text-brand text-xs font-bold">+ Simpan & Lagi</button>` : ''}
            <button type="submit" onclick="window.__sesiKeepOpen=false" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">Terapkan</button>
          </div>
        </div>
      </form>
    </div>
  `);

  syncSesiPengajarChips(s.ID_Pengajar);
  updateSesiValidationUI();

  document.getElementById('form-sesi').onsubmit = (e) => {
    e.preventDefault();
    const keepOpen = window.__sesiKeepOpen;
    window.__sesiKeepOpen = false;

    const fd = Object.fromEntries(new FormData(e.target).entries());
    if (!fd.Tanggal) {
      return showToast('Pilih tanggal sesi terlebih dahulu.', 'warning');
    }

    // Pastikan Hari & Minggu_Ke selalu konsisten dengan Tanggal terbaru
    const parsedDate = parseYMD(fd.Tanggal);
    fd.Hari = getHariName(parsedDate);
    const targetWeek = buildWeekObj(getMondayOf(parsedDate));
    fd.Minggu_Ke = targetWeek.label;

    if (fd.ID_Kelompok === '__CUSTOM__') {
      fd.ID_Kelompok = '';
      fd.Kelas_Kelompok = String(fd.Kelas_Kelompok_Custom || '').trim();
    } else {
      const klp = getKelompokById(fd.ID_Kelompok);
      if (klp) fd.Kelas_Kelompok = klp.Nama_Kelompok;
    }
    delete fd.Kelas_Kelompok_Custom;

    if (!fd.Kelas_Kelompok) {
      return showToast('Pilih kelompok belajar atau isi nama kelas manual.', 'warning');
    }
    if (timeToMin(fd.Jam_Selesai) <= timeToMin(fd.Jam_Mulai)) {
      return showToast('Jam selesai harus lebih besar dari jam mulai.', 'warning');
    }

    saveSesiToDraft(fd, existing);
    renderCurrentTab();

    if (keepOpen) {
      const rawNextEnd = addMinutesToTime(fd.Jam_Selesai, 90);
      const nextEnd = timeToMin(rawNextEnd) > timeToMin(fd.Jam_Selesai) ? rawNextEnd : '23:59';
      showToast('Masuk draft! Lanjut isi sesi berikutnya.', 'info');
      openSesiModal('', {
        Hari: fd.Hari,
        Tanggal: fd.Tanggal,
        Minggu_Ke: fd.Minggu_Ke,
        ID_Kelompok: fd.ID_Kelompok,
        Kelas_Kelompok: fd.Kelas_Kelompok,
        Kategori: fd.Kategori,
        Jam_Mulai: fd.Jam_Selesai,
        Jam_Selesai: nextEnd,
        ID_Ruangan: fd.ID_Ruangan
      });
    } else {
      closeModal();
      const movedWeek = STATE.currentTab === 'jadwal' && targetWeek.key !== STATE.filters.weekKey;
      showToast(
        movedWeek
          ? `Masuk draft di minggu ${targetWeek.label}! Klik Simpan Semua jika selesai.`
          : (STATE.currentTab === 'jadwal'
              ? 'Masuk draft jadwal! Klik Simpan Semua jika sudah selesai.'
              : 'Masuk draft! Buka menu Jadwal & klik Simpan Semua.'),
        'info'
      );
    }
  };
}

function deleteSesi(id) {
  const absCount = (STATE.data?.Absensi || []).filter(a => a.ID_Sesi === id).length;
  const warnExtra = absCount > 0
    ? ` Perhatian: sesi ini sudah memiliki ${absCount} data absensi tersimpan!`
    : '';

  openConfirmModal(
    'Hapus Sesi?',
    `Sesi akan dihapus dari draft (baru benar-benar terhapus di server saat klik Simpan Semua).${warnExtra}`,
    () => {
      ensureJadwalDraftSnapshot();
      const d = STATE.draftJadwal;
      STATE.data.Jadwal_Sesi = (STATE.data.Jadwal_Sesi || []).filter(s => s.ID_Sesi !== id);
      if (d.createdIds.includes(id)) {
        d.createdIds = d.createdIds.filter(x => x !== id);
      } else {
        d.updatedIds = d.updatedIds.filter(x => x !== id);
        if (!d.deletedIds.includes(id)) d.deletedIds.push(id);
      }
      if (getDraftJadwalCount() === 0) resetJadwalDraftState();
      closeModal();
      syncDraftIndicators();
      renderCurrentTab();
      showToast('Sesi dihapus dari draft.', 'info');
    }
  );
}

function openDuplicateWeekModal() {
  const weeks = getAvailableWeeks();
  const srcIdx = weeks.findIndex(w => w.key === STATE.filters.weekKey);
  // getAvailableWeeks() urut terbaru -> terlama, sehingga minggu berikutnya berada di srcIdx - 1
  const defaultDstKey = srcIdx > 0
    ? weeks[srcIdx - 1].key
    : (weeks.find(w => w.key !== STATE.filters.weekKey)?.key || '');

  openModal(`
    <div class="p-6 space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">Duplikat Jadwal Antar Minggu</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-dup" class="space-y-3 text-sm">
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Dari Minggu</label>
          <select name="srcKey" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            ${weeks.map(w => `<option value="${esc(w.key)}" ${w.key === STATE.filters.weekKey ? 'selected' : ''}>${esc(w.label)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Ke Minggu</label>
          <select name="dstKey" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            ${weeks.map(w => `<option value="${esc(w.key)}" ${w.key === defaultDstKey ? 'selected' : ''}>${esc(w.label)}</option>`).join('')}
          </select>
        </div>
        <label class="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-1">
          <input type="checkbox" name="skipLibur" checked class="w-4 h-4 rounded accent-[var(--brand)]" />
          Lewati sesi berstatus Kosong / Libur
        </label>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
          <button type="submit" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold">Duplikat ke Draft</button>
        </div>
      </form>
    </div>
  `, 'max-w-md');

  document.getElementById('form-dup').onsubmit = (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    if (fd.srcKey === fd.dstKey) {
      return showToast('Pilih minggu tujuan yang berbeda.', 'warning');
    }
    const srcW = weeks.find(w => w.key === fd.srcKey);
    const dstW = weeks.find(w => w.key === fd.dstKey);
    if (!srcW || !dstW) return showToast('Rentang minggu tidak valid.', 'error');

    const srcRows = (STATE.data?.Jadwal_Sesi || []).filter(s =>
      Boolean(s.Tanggal) && s.Tanggal >= srcW.startDate && s.Tanggal <= srcW.endDate &&
      (!fd.skipLibur || s.Status_Sesi !== 'Kosong / Libur')
    );
    if (!srcRows.length) return showToast('Tidak ada sesi di minggu sumber.', 'warning');

    ensureJadwalDraftSnapshot();
    srcRows.forEach(s => {
      const tempId = generateDraftSesiId();
      const hari = HARI_LIST.includes(s.Hari) ? s.Hari : getHariName(parseYMD(s.Tanggal));
      STATE.data.Jadwal_Sesi.push({
        ...s,
        ID_Sesi: tempId,
        Minggu_Ke: dstW.label,
        Hari: hari,
        Tanggal: dstW.datesByHari[hari] || dstW.startDate,
        Status_Sesi: 'Terjadwal'
      });
      STATE.draftJadwal.createdIds.push(tempId);
    });

    STATE.filters.weekKey = dstW.key;
    closeModal();
    syncDraftIndicators();
    renderCurrentTab();
    showToast(`${srcRows.length} sesi diduplikat ke draft! Atur warna/jam lalu klik Simpan Semua.`, 'info');
  };
}

function openConflictAuditModal() {
  const { curW, weekAll } = getFilteredWeekSessions();
  const issues = [];
  weekAll.forEach(s => {
    if (s.Status_Sesi === 'Kosong / Libur') return;
    const val = evaluateSessionValidation(s, weekAll);
    if (val.level !== 'green') issues.push({ sesi: s, val });
  });

  openModal(`
    <div class="p-6 space-y-4 overflow-y-auto">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-lg font-bold text-slate-900">Audit Bentrok & Kapasitas</h3>
          <p class="text-xs text-slate-500">${esc(curW.label)}</p>
        </div>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      ${issues.length === 0 ? `
        <div class="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-center text-sm font-semibold">
          ✓ Tidak ditemukan bentrok pengajar, ruangan, kelompok, maupun kelebihan kapasitas pada minggu ini.
        </div>
      ` : `
        <div class="space-y-2.5">
          ${issues.map(({ sesi, val }) => `
            <div class="p-3.5 rounded-xl border ${val.level === 'red' ? 'bg-rose-50 border-rose-200' : 'bg-amber-50 border-amber-200'} flex items-start justify-between gap-3">
              <div class="text-xs space-y-1">
                <p class="font-extrabold text-slate-900">${esc(sesi.Hari)}, ${esc(formatShortDate(sesi.Tanggal))} (${esc(sesi.Jam_Mulai)}–${esc(sesi.Jam_Selesai)}) — ${esc(sesi.Kelas_Kelompok)} • ${esc(sesi.Mapel)}</p>
                ${val.errors.map(e => `<p class="text-rose-700 font-semibold">• ${esc(e)}</p>`).join('')}
                ${val.warnings.map(w => `<p class="text-amber-800 font-semibold">• ${esc(w)}</p>`).join('')}
              </div>
              <button onclick="openSesiModal('${escJsAttr(sesi.ID_Sesi)}')" class="px-2.5 py-1.5 rounded-lg bg-white border border-black/10 text-[11px] font-bold shrink-0">Perbaiki</button>
            </div>
          `).join('')}
        </div>
      `}
      <div class="flex justify-end pt-2 border-t border-slate-100">
        <button onclick="closeModal()" class="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">Tutup</button>
      </div>
    </div>
  `, 'max-w-xl');
}

/**
 * =========================================================================
 * 4. EXPORT JADWAL (PNG, PDF & SALIN WA)
 * =========================================================================
 */
function buildExportScheduleHTML(curW, sessions) {
  const nama = STATE.data?.Setting?.Nama_Bimbel || 'BIMBEL PLATINUM';
  const ta = STATE.data?.Setting?.Tahun_Ajaran || '';
  const themeColor = STATE.data?.Setting?.Theme_Color || '#1d4ed8';
  const pgjList = STATE.data?.Pengajar || [];
  const activePgjFilter = STATE.filters.pengajar ? pgjList.find(p => p.ID_Pengajar === STATE.filters.pengajar)?.Nama : '';
  const filterInfo = [
    STATE.filters.kategori ? `Program: ${STATE.filters.kategori}` : '',
    activePgjFilter ? `Pengajar: ${activePgjFilter}` : ''
  ].filter(Boolean).join(' • ');

  const legend = pgjList.map(p => {
    const bg = p.Warna_Hex || '#cbd5e1';
    return `<span style="display:inline-block; padding:3px 10px; border-radius:999px; font-size:11px; font-weight:700; margin:2px 4px 2px 0; border:1px solid rgba(0,0,0,0.12); background:${esc(bg)}; color:${getContrastColor(bg)};">${esc(p.Nama)}</span>`;
  }).join('');

  return `
    <div style="font-family:'Plus Jakarta Sans','Inter',sans-serif; color:#0f172a;">
      <div style="display:flex; align-items:center; justify-content:space-between; border-bottom:3px solid ${esc(themeColor)}; padding-bottom:12px; margin-bottom:14px;">
        <div style="display:flex; align-items:center; gap:12px;">
          ${renderLogoHTML('w-12 h-12', 'rounded-xl')}
          <div>
            <div style="font-size:20px; font-weight:800; line-height:1.15;">${esc(nama)}</div>
            <div style="font-size:12px; color:#475569; font-weight:600;">Jadwal KBM — ${esc(curW.label)} ${ta ? `• ${esc(ta)}` : ''}</div>
            ${filterInfo ? `<div style="font-size:11px; color:${esc(themeColor)}; font-weight:700; margin-top:2px;">${esc(filterInfo)}</div>` : ''}
          </div>
        </div>
        <div style="text-align:right; font-size:11px; color:#64748b;">Dicetak: ${esc(formatFullDate(toYMD(new Date())))}</div>
      </div>

      ${buildScheduleTableHTML(curW, sessions, { readOnly: true, forExport: true })}

      ${legend ? `<div style="margin-top:12px; padding-top:10px; border-top:1px solid #e2e8f0;"><span style="font-size:11px; font-weight:700; color:#475569; margin-right:6px;">Warna Pengajar:</span>${legend}</div>` : ''}
    </div>
  `;
}

async function exportSchedulePNG() {
  const { curW, filtered } = getFilteredWeekSessions();
  if (!filtered.length) return showToast('Tidak ada jadwal pada filter minggu ini untuk diexport.', 'warning');
  try {
    showLoading(true, 'Menyiapkan gambar jadwal...');
    const canvas = await renderOffscreenToCanvas(buildExportScheduleHTML(curW, filtered), 1320);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `Jadwal_${curW.key}.png`;
    a.click();
    showToast('Gambar PNG jadwal berhasil diunduh!');
  } catch (e) {
    showToast('Gagal export PNG: ' + e.message, 'error');
  } finally {
    showLoading(false);
  }
}

async function exportSchedulePDF() {
  const { curW, filtered } = getFilteredWeekSessions();
  if (!filtered.length) return showToast('Tidak ada jadwal pada filter minggu ini untuk diexport.', 'warning');
  try {
    showLoading(true, 'Menyiapkan PDF jadwal...');
    const canvas = await renderOffscreenToCanvas(buildExportScheduleHTML(curW, filtered), 1320);
    exportCanvasToPDF(canvas, `Jadwal_${curW.key}.pdf`, { orientation: 'landscape', margin: 8 });
    showToast('PDF jadwal berhasil diunduh!');
  } catch (e) {
    showToast('Gagal export PDF: ' + e.message, 'error');
  } finally {
    showLoading(false);
  }
}

function copyScheduleWA() {
  const { curW, filtered } = getFilteredWeekSessions();
  if (!filtered.length) return showToast('Tidak ada jadwal pada filter minggu ini untuk disalin.', 'warning');
  const nama = STATE.data?.Setting?.Nama_Bimbel || 'BIMBEL PLATINUM';
  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[p.ID_Pengajar] = p.Nama; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[r.ID_Ruangan] = r.Nama_Ruang; });

  const lines = [`*JADWAL ${nama.toUpperCase()}*`, `${curW.label}`, ''];
  HARI_LIST.forEach(h => {
    const ymd = curW.datesByHari[h];
    const list = filtered
      .filter(s => s.Tanggal === ymd || (!s.Tanggal && s.Hari === h))
      .sort((a, b) => (a.Jam_Mulai || '').localeCompare(b.Jam_Mulai || ''));
    if (!list.length) return;
    lines.push(`*${h}, ${formatShortDate(ymd)}*`);
    list.forEach(s => {
      const pgj = pgjMap[s.ID_Pengajar] ? ` — ${pgjMap[s.ID_Pengajar]}` : '';
      const rng = rngMap[s.ID_Ruangan] ? ` (${rngMap[s.ID_Ruangan]})` : '';
      const lib = s.Status_Sesi === 'Kosong / Libur' ? ' [LIBUR]' : '';
      lines.push(`• ${s.Jam_Mulai}–${s.Jam_Selesai} | *${s.Kelas_Kelompok}* (${s.Mapel})${pgj}${rng}${lib}`);
    });
    lines.push('');
  });

  copyText(lines.join('\n').trim(), 'Teks jadwal WhatsApp berhasil disalin!');
}

/**
 * =========================================================================
 * 5. ABSENSI & JURNAL (MULTI-KELOMPOK + GABUNG/TITIP + TRIAL)
 * =========================================================================
 */
function renderAbsensiHTML() {
  const weeks = getAvailableWeeks();
  if (!weeks.some(w => w.key === STATE.filters.absenWeekKey)) {
    STATE.filters.absenWeekKey = getCurrentWeekObj().key;
  }
  const curW = weeks.find(w => w.key === STATE.filters.absenWeekKey) || getCurrentWeekObj();
  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[p.ID_Pengajar] = p; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[r.ID_Ruangan] = r; });

  const absBySesi = {};
  (STATE.data?.Absensi || []).forEach(a => {
    if (!absBySesi[a.ID_Sesi]) absBySesi[a.ID_Sesi] = [];
    absBySesi[a.ID_Sesi].push(a);
  });

  const weekAll = getWeekAllSessions(curW)
    .sort((a, b) => ((a.Tanggal || '') + ' ' + (a.Jam_Mulai || '')).localeCompare((b.Tanggal || '') + ' ' + (b.Jam_Mulai || '')));

  const aktifList = weekAll.filter(s => s.Status_Sesi !== 'Kosong / Libur');
  const selesaiCount = aktifList.filter(s => s.Status_Sesi === 'Selesai').length;
  const pendingCount = aktifList.length - selesaiCount;

  const list = weekAll.filter(s => {
    if (STATE.filters.absenStatus === 'Pending') return s.Status_Sesi !== 'Selesai' && s.Status_Sesi !== 'Kosong / Libur';
    if (STATE.filters.absenStatus === 'Selesai') return s.Status_Sesi === 'Selesai';
    return true;
  });

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2.5 flex-1">
        <select onchange="STATE.filters.absenWeekKey=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-bold ring-brand">
          ${weeks.map(w => `<option value="${esc(w.key)}" ${w.key === curW.key ? 'selected' : ''}>${esc(w.label)}</option>`).join('')}
        </select>
        <select onchange="STATE.filters.absenStatus=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Status (${weekAll.length})</option>
          <option value="Pending" ${STATE.filters.absenStatus === 'Pending' ? 'selected' : ''}>Belum Diabsen (${pendingCount})</option>
          <option value="Selesai" ${STATE.filters.absenStatus === 'Selesai' ? 'selected' : ''}>Selesai (${selesaiCount})</option>
        </select>
      </div>
      <div class="flex items-center gap-2 text-xs font-bold">
        <span class="px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700">✓ ${selesaiCount} Selesai</span>
        <span class="px-2.5 py-1.5 rounded-xl bg-amber-50 text-amber-800">${pendingCount} Menunggu</span>
      </div>
    </div>

    ${list.length === 0 ? `
      <div class="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-400">
        Tidak ada sesi pada filter minggu/status ini.
      </div>
    ` : `
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        ${list.map(s => {
          const pgj = pgjMap[s.ID_Pengajar];
          const rng = rngMap[s.ID_Ruangan];
          const isLibur = s.Status_Sesi === 'Kosong / Libur';
          const isDone = s.Status_Sesi === 'Selesai';
          const isDraft = String(s.ID_Sesi || '').startsWith('DRAFT-');
          const bg = isLibur ? '#cbd5e1' : (pgj?.Warna_Hex || '#94a3b8');

          const savedAbs = absBySesi[s.ID_Sesi] || [];
          const hadirCount = savedAbs.filter(a => a.Status_Absen === 'Hadir').length;
          const memberCount = getMembersOfKelompok(s).length;
          const jurnal = savedAbs.find(a => a.Jurnal_Materi)?.Jurnal_Materi || '';

          return `
            <div class="bg-white rounded-2xl border ${isDraft ? 'border-dashed border-amber-400' : 'border-slate-200'} p-4 shadow-xs flex flex-col justify-between gap-3">
              <div class="flex items-start gap-3">
                <div class="w-1.5 h-12 rounded-full shrink-0" style="background:${esc(bg)}"></div>
                <div class="min-w-0 flex-1 space-y-1">
                  <div class="flex items-start justify-between gap-2">
                    <p class="text-sm font-extrabold text-slate-900 truncate ${isLibur ? 'line-through opacity-60' : ''}">${esc(s.Kelas_Kelompok)} • ${esc(s.Mapel)}</p>
                    <span class="px-2 py-0.5 rounded-lg text-[10px] font-bold shrink-0 ${isLibur ? 'bg-slate-200 text-slate-600' : (isDone ? 'bg-emerald-50 text-emerald-700' : (isDraft ? 'bg-amber-100 text-amber-800' : 'bg-brand-soft text-brand'))}">
                      ${isDraft ? 'Draft' : esc(s.Status_Sesi || 'Terjadwal')}
                    </span>
                  </div>
                  <p class="text-xs text-slate-500 font-semibold">${esc(s.Hari)}, ${esc(formatShortDate(s.Tanggal))} • ${esc(s.Jam_Mulai)}–${esc(s.Jam_Selesai)}</p>
                  <p class="text-[11px] text-slate-500 truncate">${pgj ? esc(pgj.Nama) : 'Tanpa pengajar'}${rng ? ` • ${esc(rng.Nama_Ruang)}` : ''} • ${isDone ? `${hadirCount}/${savedAbs.length} hadir` : (savedAbs.length > 0 ? `${hadirCount}/${savedAbs.length} hadir (tersimpan)` : `${memberCount} anggota`)}</p>
                  ${jurnal ? `<p class="text-[11px] text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-100 line-clamp-2">“${esc(jurnal)}”</p>` : ''}
                </div>
              </div>
              <div class="flex justify-end">
                ${isLibur ? `<span class="text-xs text-slate-400 font-semibold">Sesi Libur</span>`
                  : (isDraft ? `<button onclick="switchTab('jadwal')" class="px-3 py-1.5 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold">Simpan Draft Dulu</button>`
                  : `<button onclick="openAbsensiModal('${escJsAttr(s.ID_Sesi)}')" class="w-full py-2 rounded-xl text-xs font-bold ${isDone ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-brand hover-brand text-white'}">
                      ${isDone ? 'Edit Absensi & Jurnal' : 'Isi Absensi & Jurnal'}
                    </button>`)}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;
}

function estimateMuridBillingLabel(murid, klp) {
  if (STATE.user?.Role !== 'Admin') return '';
  if (klp && klp.Skema_Biaya_Kelompok === 'Paket Bulanan') return 'Paket Kelompok';
  if (klp && klp.Skema_Biaya_Kelompok === 'Per Pertemuan' && Number(klp.Tarif_Kelompok) > 0) {
    return `${formatRp(klp.Tarif_Kelompok)}/sesi (Klp)`;
  }
  if (murid?.Skema_Biaya === 'Paket Bulanan') return 'Paket Bulanan';
  return `${formatRp(murid?.Tarif_Default || 0)}/sesi`;
}

function openAbsensiModal(idSesi) {
  if (String(idSesi || '').startsWith('DRAFT-')) {
    return showToast('Simpan Semua draft jadwal terlebih dahulu sebelum mengisi absensi sesi baru ini.', 'warning');
  }
  const sesi = (STATE.data?.Jadwal_Sesi || []).find(s => s.ID_Sesi === idSesi);
  if (!sesi) return;

  const klp = resolveKelompok(sesi);
  const existingAbs = (STATE.data?.Absensi || []).filter(a => a.ID_Sesi === idSesi);
  const absByMurid = {};
  existingAbs.forEach(a => { absByMurid[a.ID_Murid] = a; });

  const permanentMembers = getMembersOfKelompok(sesi);
  const permIds = new Set(permanentMembers.map(m => m.ID_Murid));
  const muridMap = {};
  (STATE.data?.Murid || []).forEach(m => { muridMap[m.ID_Murid] = m; });

  const items = permanentMembers.map(m => ({
    ID_Murid: m.ID_Murid,
    Status_Absen: absByMurid[m.ID_Murid]?.Status_Absen || 'Hadir',
    Tipe_Peserta: absByMurid[m.ID_Murid]?.Tipe_Peserta || 'Tetap',
    isPermanent: true
  }));

  // Sertakan murid tambahan (Gabung/Titip atau Trial) yg pernah disimpan di sesi ini
  existingAbs.forEach(a => {
    if (!permIds.has(a.ID_Murid) && muridMap[a.ID_Murid]) {
      items.push({
        ID_Murid: a.ID_Murid,
        Status_Absen: a.Status_Absen || 'Hadir',
        Tipe_Peserta: a.Tipe_Peserta || 'Gabung/Titip',
        isPermanent: false
      });
    }
  });

  window.__absenModalState = {
    sesi,
    klp,
    items,
    jurnal: existingAbs.find(a => a.Jurnal_Materi)?.Jurnal_Materi || ''
  };

  renderAbsensiModalBody();
}

function renderAbsensiModalBody({ clearTrialDraft = false } = {}) {
  const st = window.__absenModalState;
  if (!st) return;

  // Pertahankan posisi scroll daftar peserta, scroll modal & draft input murid trial
  const prevListScroll = document.getElementById('absen-items-scroll')?.scrollTop || 0;
  const prevOuterScroll = document.querySelector('#modal-root .overflow-y-auto')?.scrollTop || 0;
  const prevTrialText = clearTrialDraft ? '' : (document.getElementById('absen-trial-name')?.value || '');
  const prevGuestVal = document.getElementById('absen-guest-select')?.value || '';

  const { sesi, klp, items, jurnal } = st;
  const isAdmin = STATE.user?.Role === 'Admin';
  const muridMap = {};
  (STATE.data?.Murid || []).forEach(m => { muridMap[m.ID_Murid] = m; });
  const includedIds = new Set(items.map(it => it.ID_Murid));
  const otherMurids = (STATE.data?.Murid || [])
    .filter(m => m.Status === 'Aktif' && !includedIds.has(m.ID_Murid))
    .sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));

  const klpFeeInfo = (isAdmin && klp)
    ? (klp.Skema_Biaya_Kelompok === 'Paket Bulanan'
        ? `Biaya Kelompok: Paket Bulanan (${formatRp(klp.Tarif_Kelompok)}) — absensi dihitung Rp0`
        : (klp.Skema_Biaya_Kelompok === 'Per Pertemuan' && Number(klp.Tarif_Kelompok) > 0
            ? `Biaya Kelompok: ${formatRp(klp.Tarif_Kelompok)} / pertemuan`
            : 'Biaya: Mengikuti Tarif Default masing-masing murid'))
    : '';

  openModal(`
    <div id="absen-modal-outer" class="p-5 overflow-y-auto space-y-4">
      <div class="flex items-start justify-between gap-2">
        <div>
          <h3 class="text-lg font-extrabold text-slate-900">Absensi — ${esc(sesi.Kelas_Kelompok)}</h3>
          <p class="text-xs text-slate-500 font-semibold">${esc(sesi.Mapel)} • ${esc(sesi.Hari)}, ${esc(formatFullDate(sesi.Tanggal))} (${esc(sesi.Jam_Mulai)}–${esc(sesi.Jam_Selesai)})</p>
          ${klpFeeInfo ? `<p class="text-[11px] text-emerald-700 font-bold mt-1">${esc(klpFeeInfo)}</p>` : ''}
        </div>
        <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs font-bold text-slate-600">Daftar Peserta (${items.length} siswa)</span>
        <button type="button" onclick="setAllAbsenHadir()" class="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
          Tandai Semua Hadir
        </button>
      </div>

      <div id="absen-items-scroll" class="space-y-2 max-h-[42vh] overflow-y-auto pr-1">
        ${items.length === 0 ? `
          <div class="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-400">
            Belum ada anggota tetap di kelompok ini. Tambahkan murid Gabung/Titip atau Trial di bawah.
          </div>
        ` : items.map((it, idx) => {
          const m = muridMap[it.ID_Murid];
          const nm = m ? m.Nama : it.ID_Murid;
          const billingLbl = m ? estimateMuridBillingLabel(m, klp) : '';
          return `
            <div class="p-3 rounded-xl border border-slate-200 bg-white space-y-2">
              <div class="flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-xs sm:text-sm font-bold text-slate-900 truncate">
                    ${esc(nm)}
                    ${it.Tipe_Peserta !== 'Tetap' ? `<span class="ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700">${esc(it.Tipe_Peserta)}</span>` : ''}
                  </p>
                  ${billingLbl ? `<p class="text-[10px] text-slate-500 font-semibold">${esc(billingLbl)}</p>` : ''}
                </div>
                ${!it.isPermanent ? `<button type="button" onclick="removeAbsenItem(${idx})" class="text-[11px] font-bold text-rose-600 hover:underline shrink-0">Hapus</button>` : ''}
              </div>
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                ${ABSEN_OPTIONS.map(opt => {
                  const active = it.Status_Absen === opt;
                  const cls = active
                    ? (opt === 'Hadir' ? 'bg-emerald-600 text-white border-emerald-600'
                      : (opt === 'Alpa' ? 'bg-rose-600 text-white border-rose-600'
                      : (opt === 'Izin' ? 'bg-amber-500 text-white border-amber-500'
                      : 'bg-sky-600 text-white border-sky-600')))
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100';
                  return `<button type="button" onclick="setAbsenStatus(${idx}, '${escJsAttr(opt)}')" class="px-2 py-1.5 rounded-lg border text-[11px] font-bold transition ${cls}">${esc(opt)}</button>`;
                }).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <!-- Tambah Peserta Gabung/Titip atau Murid Baru/Trial -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
          <p class="text-[11px] font-bold text-slate-700">+ Murid Gabung / Titip (dari Data Murid)</p>
          <div class="flex gap-1.5">
            <select id="absen-guest-select" class="min-w-0 flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white">
              <option value="">-- Pilih Murid --</option>
              ${otherMurids.map(m => `<option value="${esc(m.ID_Murid)}" ${m.ID_Murid === prevGuestVal ? 'selected' : ''}>${esc(m.Nama)} (${esc(m.Kelas_Kelompok || '-')})</option>`).join('')}
            </select>
            <button type="button" onclick="addGuestToAbsen()" class="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold shrink-0">Tambah</button>
          </div>
        </div>

        <div class="p-3 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-1.5">
          <p class="text-[11px] font-bold text-indigo-800">+ Murid Baru / Trial (otomatis masuk Data Murid)</p>
          <div class="flex gap-1.5">
            <input id="absen-trial-name" value="${esc(prevTrialText)}" onkeydown="if(event.key==='Enter'){event.preventDefault();quickAddTrialToAbsen();}" placeholder="Nama lengkap murid..." class="min-w-0 flex-1 px-2.5 py-1.5 rounded-lg border border-indigo-300 text-xs bg-white" />
            <button type="button" onclick="quickAddTrialToAbsen()" class="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold shrink-0">+ Baru</button>
          </div>
        </div>
      </div>

      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Jurnal Materi / Catatan Mengajar</label>
        <textarea id="absen-jurnal-input" rows="2" oninput="if(window.__absenModalState) window.__absenModalState.jurnal=this.value"
          placeholder="Materi yang dibahas, PR, atau catatan perkembangan siswa..."
          class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm ring-brand">${esc(jurnal)}</textarea>
      </div>

      <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
        <button type="button" onclick="closeModal()" class="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
        <button type="button" id="btn-submit-absensi" onclick="submitAbsensiBatch()" class="px-5 py-2.5 rounded-xl bg-brand hover-brand text-white text-xs font-bold shadow-xs disabled:opacity-60">Simpan Absensi</button>
      </div>
    </div>
  `, 'max-w-2xl');

  const listEl = document.getElementById('absen-items-scroll');
  if (listEl && prevListScroll > 0) listEl.scrollTop = prevListScroll;
  const outerEl = document.getElementById('absen-modal-outer');
  if (outerEl && prevOuterScroll > 0) outerEl.scrollTop = prevOuterScroll;
}

function setAbsenStatus(idx, status) {
  if (!window.__absenModalState?.items[idx]) return;
  window.__absenModalState.items[idx].Status_Absen = status;
  renderAbsensiModalBody();
}

function setAllAbsenHadir() {
  if (!window.__absenModalState) return;
  window.__absenModalState.items.forEach(it => { it.Status_Absen = 'Hadir'; });
  renderAbsensiModalBody();
}

function removeAbsenItem(idx) {
  if (!window.__absenModalState) return;
  window.__absenModalState.items.splice(idx, 1);
  renderAbsensiModalBody();
}

function addGuestToAbsen() {
  const sel = document.getElementById('absen-guest-select');
  const id = sel?.value;
  if (!id || !window.__absenModalState) return;
  if (window.__absenModalState.items.some(it => it.ID_Murid === id)) return;
  window.__absenModalState.items.push({
    ID_Murid: id,
    Status_Absen: 'Hadir',
    Tipe_Peserta: 'Gabung/Titip',
    isPermanent: false
  });
  sel.value = '';
  renderAbsensiModalBody();
  const listEl = document.getElementById('absen-items-scroll');
  if (listEl) listEl.scrollTop = listEl.scrollHeight;
}

async function quickAddTrialToAbsen() {
  if (_isAddingTrial) return;
  const inp = document.getElementById('absen-trial-name');
  const nama = (inp?.value || '').trim();
  if (!nama) return showToast('Ketik nama murid baru/trial terlebih dahulu.', 'warning');
  const st = window.__absenModalState;
  if (!st) return;

  _isAddingTrial = true;
  try {
    const newM = await apiPost('quickAddMurid', {
      Nama: nama,
      Kelas_Kelompok: st.sesi.Kelas_Kelompok,
      Program: st.sesi.Kategori,
      ID_Kelompok: st.klp?.ID_Kelompok || '',
      actor: STATE.user.Nama_Tampil
    });

    if (!Array.isArray(STATE.data.Murid)) STATE.data.Murid = [];
    STATE.data.Murid.push(newM);
    if (st.klp) {
      const members = parseIdList(st.klp.Anggota_IDs);
      if (!members.includes(newM.ID_Murid)) {
        members.push(newM.ID_Murid);
        st.klp.Anggota_IDs = serializeIdList(members);
      }
    }

    st.items.push({
      ID_Murid: newM.ID_Murid,
      Status_Absen: 'Hadir',
      Tipe_Peserta: 'Trial',
      isPermanent: false
    });
    renderAbsensiModalBody({ clearTrialDraft: true });
    const listEl = document.getElementById('absen-items-scroll');
    if (listEl) listEl.scrollTop = listEl.scrollHeight;
    showToast(`${nama} ditambahkan! Admin dapat melengkapi tarif & kontaknya di Data Murid.`);
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    _isAddingTrial = false;
  }
}

async function submitAbsensiBatch() {
  if (_isSubmittingAbsensi) return;
  const st = window.__absenModalState;
  if (!st) return;

  const jurnalClean = String(st.jurnal || '').trim();
  if (st.items.length === 0 && !jurnalClean) {
    return showToast('Tambahkan minimal 1 peserta atau isi jurnal materi terlebih dahulu.', 'warning');
  }

  _isSubmittingAbsensi = true;
  const btn = document.getElementById('btn-submit-absensi');
  if (btn) btn.disabled = true;

  try {
    await apiPost('saveAbsensiBatch', {
      idSesi: st.sesi.ID_Sesi,
      tanggal: st.sesi.Tanggal,
      items: st.items.map(it => ({
        ID_Murid: it.ID_Murid,
        Status_Absen: it.Status_Absen,
        Tipe_Peserta: it.Tipe_Peserta
      })),
      jurnal: jurnalClean,
      actor: STATE.user.Nama_Tampil
    });

    let synced = true;
    try {
      await refreshData({ silent: true });
    } catch (syncErr) {
      synced = false;
    }

    closeModal();
    renderCurrentTab();
    showToast(
      synced
        ? 'Absensi & jurnal berhasil disimpan!'
        : 'Absensi tersimpan di server. Klik Sinkron untuk memuat data terbaru.',
      synced ? 'success' : 'warning'
    );
  } catch (err) {
    showToast(err.message, 'error');
    if (btn) btn.disabled = false;
  } finally {
    _isSubmittingAbsensi = false;
  }
}

/**
 * =========================================================================
 * 6. REKAP KEHADIRAN & JURNAL MENGAJAR (+ EXPORT CSV)
 * =========================================================================
 */
function getRekapDateRange(rangeKey) {
  const today = new Date();
  const curMon = getMondayOf(today);
  if (rangeKey === 'minggu_ini') return { start: toYMD(curMon), end: toYMD(addDays(curMon, 6)), label: 'Minggu Ini' };
  if (rangeKey === 'minggu_lalu') {
    const prevMon = addDays(curMon, -7);
    return { start: toYMD(prevMon), end: toYMD(addDays(prevMon, 6)), label: 'Minggu Lalu' };
  }
  if (rangeKey === 'bulan_ini') {
    const ym = toYMD(today).slice(0, 7);
    return { start: `${ym}-01`, end: `${ym}-31`, label: formatBulanNama(ym) };
  }
  if (rangeKey === 'bulan_lalu') {
    const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const ym = toYMD(prev).slice(0, 7);
    return { start: `${ym}-01`, end: `${ym}-31`, label: formatBulanNama(ym) };
  }
  return { start: '0000-01-01', end: '9999-12-31', label: 'Semua Riwayat' };
}

function getFilteredRekapData() {
  const isAdmin = STATE.user?.Role === 'Admin';
  const range = getRekapDateRange(STATE.filters.rekapRange || 'minggu_ini');
  const q = normKey(STATE.filters.rekapSearch || '');
  const pgjFilter = isAdmin ? (STATE.filters.rekapPengajar || '') : '';

  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[p.ID_Pengajar] = p.Nama; });
  const muridMap = {};
  (STATE.data?.Murid || []).forEach(m => { muridMap[m.ID_Murid] = m; });

  const sesiList = (STATE.data?.Jadwal_Sesi || []).filter(s => {
    const inRange = Boolean(s.Tanggal) && s.Tanggal >= range.start && s.Tanggal <= range.end;
    const matchPgj = !pgjFilter || s.ID_Pengajar === pgjFilter;
    const matchDone = s.Status_Sesi === 'Selesai';
    return inRange && matchPgj && matchDone;
  }).sort((a, b) => ((b.Tanggal || '') + ' ' + (b.Jam_Mulai || '')).localeCompare((a.Tanggal || '') + ' ' + (a.Jam_Mulai || '')));

  const sesiMap = {};
  sesiList.forEach(s => { sesiMap[s.ID_Sesi] = s; });

  const absBySesi = {};
  (STATE.data?.Absensi || []).forEach(a => {
    if (!absBySesi[a.ID_Sesi]) absBySesi[a.ID_Sesi] = [];
    absBySesi[a.ID_Sesi].push(a);
  });

  const absRows = (STATE.data?.Absensi || []).filter(a => {
    const sesi = sesiMap[a.ID_Sesi];
    if (!sesi) return false;
    if (!q) return true;
    const m = muridMap[a.ID_Murid];
    const pgjName = pgjMap[sesi.ID_Pengajar] || '';
    return normKey(`${m?.Nama || ''} ${sesi.Kelas_Kelompok} ${sesi.Mapel} ${pgjName} ${a.Jurnal_Materi || ''}`).includes(q);
  });

  // Ringkasan per murid
  const studentMap = new Map();
  absRows.forEach(a => {
    if (!studentMap.has(a.ID_Murid)) {
      const m = muridMap[a.ID_Murid];
      const klps = getKelompokOfMurid(a.ID_Murid).map(k => k.Nama_Kelompok);
      studentMap.set(a.ID_Murid, {
        idMurid: a.ID_Murid,
        nama: m?.Nama || a.ID_Murid,
        kelompok: klps.length ? klps.join(', ') : (m?.Kelas_Kelompok || '-'),
        hadir: 0, izin: 0, pengganti: 0, alpa: 0, total: 0, tagihan: 0
      });
    }
    const row = studentMap.get(a.ID_Murid);
    row.total++;
    if (a.Status_Absen === 'Hadir') row.hadir++;
    else if (a.Status_Absen === 'Izin') row.izin++;
    else if (a.Status_Absen === 'Izin (Pengganti)') row.pengganti++;
    else if (a.Status_Absen === 'Alpa') row.alpa++;
    row.tagihan += Number(a.Nominal_Tagihan || 0);
  });

  const perMurid = Array.from(studentMap.values()).sort((a, b) => a.nama.localeCompare(b.nama));
  const logSesi = sesiList.filter(s => {
    if (!q) return true;
    const sAbs = absBySesi[s.ID_Sesi] || [];
    const hasMatch = sAbs.some(a => normKey(`${muridMap[a.ID_Murid]?.Nama || ''} ${a.Jurnal_Materi || ''}`).includes(q));
    return normKey(`${s.Kelas_Kelompok} ${s.Mapel} ${pgjMap[s.ID_Pengajar] || ''}`).includes(q) || hasMatch;
  });

  return { range, pgjMap, absBySesi, absRows, perMurid, logSesi };
}

function renderRekapBodyHTML() {
  const isAdmin = STATE.user?.Role === 'Admin';
  const { range, pgjMap, absBySesi, absRows, perMurid, logSesi } = getFilteredRekapData();

  const totalHadir = absRows.filter(a => a.Status_Absen === 'Hadir').length;
  const totalIzin = absRows.filter(a => a.Status_Absen === 'Izin' || a.Status_Absen === 'Izin (Pengganti)').length;
  const totalAlpa = absRows.filter(a => a.Status_Absen === 'Alpa').length;
  const pctHadir = absRows.length ? Math.round((totalHadir / absRows.length) * 100) : 0;

  return `
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Sesi Selesai (${esc(range.label)})</p>
        <p class="text-2xl font-extrabold text-slate-900 mt-1">${logSesi.length}</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Tingkat Kehadiran</p>
        <p class="text-2xl font-extrabold text-emerald-700 mt-1">${pctHadir}%</p>
        <p class="text-[11px] text-slate-500">${totalHadir} dari ${absRows.length} absensi</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Izin / Pengganti</p>
        <p class="text-2xl font-extrabold text-amber-600 mt-1">${totalIzin}</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Alpa</p>
        <p class="text-2xl font-extrabold text-rose-600 mt-1">${totalAlpa}</p>
      </div>
    </div>

    <!-- Rekap Per Murid -->
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
      <h4 class="text-sm font-extrabold text-slate-900">Ringkasan Kehadiran per Murid (${perMurid.length})</h4>
      ${perMurid.length === 0 ? `<p class="text-xs text-slate-400 py-4 text-center">Belum ada data absensi pada rentang waktu ini.</p>` : `
        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left border-collapse">
            <thead>
              <tr class="border-b border-slate-200 text-slate-500">
                <th class="py-2 pr-3 font-bold">Nama Murid</th>
                <th class="py-2 px-2 font-bold">Kelompok</th>
                <th class="py-2 px-2 font-bold text-center text-emerald-700">H</th>
                <th class="py-2 px-2 font-bold text-center text-amber-700">I</th>
                <th class="py-2 px-2 font-bold text-center text-sky-700">I(P)</th>
                <th class="py-2 px-2 font-bold text-center text-rose-700">A</th>
                <th class="py-2 px-2 font-bold text-center">% Hadir</th>
                ${isAdmin ? `<th class="py-2 pl-2 font-bold text-right">Tagihan Sesi</th>` : ''}
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${perMurid.map(r => `
                <tr class="hover:bg-slate-50">
                  <td class="py-2.5 pr-3 font-bold text-slate-900">${esc(r.nama)}</td>
                  <td class="py-2.5 px-2 text-slate-500">${esc(r.kelompok)}</td>
                  <td class="py-2.5 px-2 text-center font-bold text-emerald-700">${r.hadir}</td>
                  <td class="py-2.5 px-2 text-center font-semibold text-amber-700">${r.izin}</td>
                  <td class="py-2.5 px-2 text-center font-semibold text-sky-700">${r.pengganti}</td>
                  <td class="py-2.5 px-2 text-center font-semibold text-rose-700">${r.alpa}</td>
                  <td class="py-2.5 px-2 text-center font-extrabold">${r.total ? Math.round((r.hadir / r.total) * 100) : 0}%</td>
                  ${isAdmin ? `<td class="py-2.5 pl-2 text-right font-bold text-slate-800">${formatRp(r.tagihan)}</td>` : ''}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}
    </div>

    <!-- Riwayat Sesi & Jurnal -->
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
      <h4 class="text-sm font-extrabold text-slate-900">Riwayat Sesi & Jurnal Mengajar (${logSesi.length})</h4>
      ${logSesi.length === 0 ? `<p class="text-xs text-slate-400 py-4 text-center">Belum ada sesi selesai pada rentang ini.</p>` : `
        <div class="space-y-2.5">
          ${logSesi.map(s => {
            const sAbs = absBySesi[s.ID_Sesi] || [];
            const h = sAbs.filter(a => a.Status_Absen === 'Hadir').length;
            const jurnal = sAbs.find(a => a.Jurnal_Materi)?.Jurnal_Materi || '';
            return `
              <div class="p-3 rounded-xl border border-slate-200 flex flex-wrap items-start justify-between gap-2.5">
                <div class="min-w-0 flex-1 space-y-1">
                  <p class="text-xs sm:text-sm font-extrabold text-slate-900">${esc(s.Kelas_Kelompok)} • ${esc(s.Mapel)}</p>
                  <p class="text-[11px] text-slate-500 font-semibold">${esc(s.Hari)}, ${esc(formatFullDate(s.Tanggal))} (${esc(s.Jam_Mulai)}–${esc(s.Jam_Selesai)}) • ${esc(pgjMap[s.ID_Pengajar] || '-')} • ${h}/${sAbs.length} hadir</p>
                  ${jurnal ? `<p class="text-xs text-slate-700 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100">${esc(jurnal)}</p>` : `<p class="text-[11px] italic text-slate-400">Tidak ada catatan jurnal.</p>`}
                </div>
                <button onclick="openAbsensiModal('${escJsAttr(s.ID_Sesi)}')" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold shrink-0">Detail</button>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}

function handleRekapSearchInput(val) {
  STATE.filters.rekapSearch = val;
  const wrap = document.getElementById('rekap-results-wrap');
  if (wrap) {
    wrap.innerHTML = renderRekapBodyHTML();
    if (typeof lucide !== 'undefined') lucide.createIcons();
  } else {
    renderCurrentTab();
  }
}

function renderRekapHTML() {
  const isAdmin = STATE.user?.Role === 'Admin';
  const activeRange = STATE.filters.rekapRange || 'minggu_ini';

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-sm">
      <select onchange="STATE.filters.rekapRange=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold ring-brand">
        ${[
          { id: 'minggu_ini', label: 'Minggu Ini' },
          { id: 'minggu_lalu', label: 'Minggu Lalu' },
          { id: 'bulan_ini', label: 'Bulan Ini' },
          { id: 'bulan_lalu', label: 'Bulan Lalu' },
          { id: 'semua', label: 'Semua Riwayat' }
        ].map(o => `<option value="${o.id}" ${activeRange === o.id ? 'selected' : ''}>${o.label}</option>`).join('')}
      </select>

      ${isAdmin ? `
        <select onchange="STATE.filters.rekapPengajar=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Pengajar</option>
          ${(STATE.data?.Pengajar || []).map(p => `<option value="${esc(p.ID_Pengajar)}" ${STATE.filters.rekapPengajar === p.ID_Pengajar ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
        </select>
      ` : ''}

      <input id="rekap-search-input" value="${esc(STATE.filters.rekapSearch || '')}" oninput="handleRekapSearchInput(this.value)"
        placeholder="Cari murid / kelas / pengajar / materi..." class="px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand ${isAdmin ? '' : 'lg:col-span-2'}" />

      <button onclick="exportRekapCSV()" class="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5">
        <i data-lucide="download" class="w-3.5 h-3.5"></i> Export CSV
      </button>
    </div>

    <div id="rekap-results-wrap" class="space-y-5">
      ${renderRekapBodyHTML()}
    </div>
  `;
}

function exportRekapCSV() {
  const isAdmin = STATE.user?.Role === 'Admin';
  const { range, perMurid } = getFilteredRekapData();
  if (!perMurid.length) return showToast('Tidak ada data untuk diexport.', 'warning');

  const headers = ['Nama Murid', 'Kelompok', 'Hadir', 'Izin', 'Izin (Pengganti)', 'Alpa', '% Hadir'];
  if (isAdmin) headers.push('Tagihan Sesi (Rp)');

  const rows = perMurid.map(r => {
    const base = [r.nama, r.kelompok, r.hadir, r.izin, r.pengganti, r.alpa, r.total ? `${Math.round((r.hadir / r.total) * 100)}%` : '0%'];
    if (isAdmin) base.push(r.tagihan);
    return base;
  });

  exportCSV(`Rekap_Kehadiran_${range.label.replace(/\s+/g, '_')}.csv`, headers, rows);
}
