/**
 * =========================================================================
 * BIMBEL PLATINUM — JADWAL (OPTIMISTIC SYNC), ROSTER, EXPORT, ABSENSI & REKAP
 * Versi Revisi Tahap 5 — Selaras Code.gs V2.3, app-core.js & app-shell.js
 * =========================================================================
 */

let _isSavingJadwalDraft = false;
let _isSubmittingAbsensi = false;
let _isAddingTrial = false;
let _schedSyncChain = Promise.resolve();
const _syncingSesiIds = new Set();
const _syncingAbsenIds = new Set();

/**
 * =========================================================================
 * 1. HELPER UMUM, ANTREAN SYNC & PEMISAHAN PESERTA PER MAPEL
 * =========================================================================
 */
function schedIdKey(v) {
  return typeof idKey === 'function' ? idKey(v) : String(v ?? '').trim();
}

function schedSameId(a, b) {
  if (typeof sameId === 'function') return sameId(a, b);
  const ka = schedIdKey(a);
  return ka !== '' && ka === schedIdKey(b);
}

function schedNormYmd(v) {
  if (typeof normYmdKey === 'function') return normYmdKey(v);
  return String(v ?? '').trim().slice(0, 10);
}

function schedIsTempId(id) {
  return schedIdKey(id).startsWith('TMP-');
}

function schedIsSesiDraftId(id) {
  return schedIdKey(id).startsWith('DRAFT-');
}

function schedIsSesiSyncing(id) {
  const key = schedIdKey(id);
  return Boolean(key && _syncingSesiIds.has(key));
}

function schedIsAbsenSyncing(id) {
  const key = schedIdKey(id);
  return Boolean(key && _syncingAbsenIds.has(key));
}

function schedIsMuridAktif(m) {
  if (typeof isMuridAktif === 'function') return isMuridAktif(m);
  return !m?.Status || String(m.Status).trim() === 'Aktif';
}

function schedRefreshIcons() {
  if (window.lucide) window.lucide.createIcons();
}

function schedSanitizeFilename(name, fallback = 'File') {
  if (typeof sanitizeFilename === 'function') return sanitizeFilename(name, fallback);
  const cleaned = String(name || '')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return cleaned || fallback;
}

function schedDownloadDataUrl(dataUrl, filename) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function schedEnqueueSync(taskFn) {
  if (typeof enqueueBgSync === 'function') {
    return enqueueBgSync(taskFn);
  }
  if (typeof enqueueAdminSync === 'function') {
    return enqueueAdminSync(taskFn);
  }
  const run = _schedSyncChain.then(() => taskFn());
  _schedSyncChain = run.catch(() => {});
  return run;
}

function schedCloneRows(sheetName) {
  const arr = STATE.data?.[sheetName];
  if (!Array.isArray(arr)) return [];
  return arr.map(r => (r && typeof r === 'object' ? { ...r } : r));
}

function schedGetVisibleDays() {
  return typeof getVisibleHariList === 'function' ? getVisibleHariList() : HARI_LIST;
}

function schedFormatTimeRange(start, end) {
  if (typeof formatTimeRange === 'function') return formatTimeRange(start, end);
  return `${start || ''}–${end || ''}`;
}

function schedNormalizeHHMM(val, fallback = '14:30') {
  if (typeof normalizeTimeHHMM === 'function') return normalizeTimeHHMM(val, fallback);
  const s = String(val || '').trim();
  const m = s.match(/^(\d{1,2})\s*[:.]\s*(\d{1,2})$/);
  if (!m) return fallback;
  const hh = String(Math.min(23, Math.max(0, parseInt(m[1], 10)))).padStart(2, '0');
  const mm = String(Math.min(59, Math.max(0, parseInt(m[2], 10)))).padStart(2, '0');
  return `${hh}:${mm}`;
}

function schedGetStudentMapelInfo(klp, muridOrId) {
  if (typeof getStudentEffectiveMapel === 'function') {
    return getStudentEffectiveMapel(klp, muridOrId);
  }
  const mid = (muridOrId && typeof muridOrId === 'object') ? muridOrId.ID_Murid : muridOrId;
  let str = '';
  if (typeof getStudentMapelInKelompok === 'function') str = getStudentMapelInKelompok(klp, mid);
  else if (typeof getStudentMapelInGroup === 'function') str = getStudentMapelInGroup(klp, mid);
  if (str) return { mapelStr: str, source: 'kelompok' };
  const defStr = (muridOrId && typeof muridOrId === 'object') ? String(muridOrId.Mapel_Diikuti || '').trim() : '';
  return { mapelStr: defStr, source: defStr ? 'murid' : 'all' };
}

function schedGetStudentMapel(klp, muridOrId) {
  return schedGetStudentMapelInfo(klp, muridOrId).mapelStr || '';
}

function schedStudentTakesMapel(klp, idMurid, sesiMapel) {
  if (typeof studentTakesMapel === 'function') return studentTakesMapel(klp, idMurid, sesiMapel);
  return true;
}

function schedNormalizeTipePeserta(rawTipe, isPermanent = true) {
  const t = String(rawTipe || '').trim();
  if (t === 'Sisipan' || t === 'Gabung/Titip') return 'Sisipan';
  if (t === 'Tetap') return 'Tetap';
  return isPermanent ? 'Tetap' : 'Sisipan';
}

function splitSessionMembersByMapel(sesi, klp = null) {
  const groupObj = klp || resolveKelompok(sesi);
  const allMembers = getMembersOfKelompok(sesi, { ignoreMapelFilter: true })
    .filter(m => schedIsMuridAktif(m) && !schedIsTempId(m.ID_Murid))
    .sort((a, b) => String(a.Nama || '').localeCompare(String(b.Nama || '')));

  const matched = [];
  const skipped = [];

  allMembers.forEach(m => {
    const info = schedGetStudentMapelInfo(groupObj, m);
    const takes = schedStudentTakesMapel(groupObj, m.ID_Murid, sesi?.Mapel || '');
    if (takes) {
      matched.push({ murid: m, mapelSpec: info.mapelStr, mapelSource: info.source });
    } else {
      skipped.push({ murid: m, mapelSpec: info.mapelStr, mapelSource: info.source });
    }
  });

  return { matched, skipped, all: allMembers };
}

function getWeekAllSessions(curW) {
  if (!curW) return [];
  return (STATE.data?.Jadwal_Sesi || []).filter(s => {
    const tgl = schedNormYmd(s.Tanggal);
    return Boolean(tgl) && tgl >= curW.startDate && tgl <= curW.endDate;
  });
}

function sessionMatchesDay(s, ymd, hari) {
  const tgl = schedNormYmd(s.Tanggal);
  return tgl ? tgl === ymd : s.Hari === hari;
}

/**
 * =========================================================================
 * 2. STATE & HELPER DRAFT JADWAL (OPTIMISTIC SAVE VIA saveJadwalChanges)
 * =========================================================================
 */
function getDraftJadwalCount() {
  const d = STATE.draftJadwal;
  if (!d) return 0;
  return d.createdIds.length + d.updatedIds.length + d.deletedIds.length;
}

function isSesiDraft(idSesi) {
  const d = STATE.draftJadwal;
  const key = schedIdKey(idSesi);
  if (!d || !key) return false;
  return schedIsSesiDraftId(key) || d.updatedIds.some(x => schedSameId(x, key));
}

function generateDraftSesiId() {
  return 'DRAFT-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
}

function ensureJadwalDraftSnapshot() {
  if (!STATE.draftJadwal) resetJadwalDraftState();
  if (!STATE.draftJadwal.snapshot) {
    STATE.draftJadwal.snapshot = schedCloneRows('Jadwal_Sesi');
  }
}

function resetJadwalDraftState() {
  STATE.draftJadwal = { snapshot: null, createdIds: [], updatedIds: [], deletedIds: [] };
}

function syncDraftIndicators() {
  if (typeof updateNavActiveAndDraftUI === 'function') {
    updateNavActiveAndDraftUI();
    schedRefreshIcons();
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

function buildDraftStickyBannerHTML() {
  const isAdmin = STATE.user?.Role === 'Admin';
  const draftCount = getDraftJadwalCount();
  if (!isAdmin || draftCount === 0) return '';
  const d = STATE.draftJadwal;
  return `
    <div class="sticky top-[61px] sm:top-[65px] z-10 bg-amber-50 border-2 border-amber-400 rounded-2xl px-4 py-3 shadow-md flex flex-wrap items-center justify-between gap-2.5">
      <div class="text-xs sm:text-sm text-amber-950 font-semibold">
        <strong>${draftCount} perubahan jadwal belum disimpan</strong>
        <span class="block sm:inline sm:ml-2 text-[11px] sm:text-xs font-medium text-amber-800">
          (+${d.createdIds.length} baru • ${d.updatedIds.length} diedit • ${d.deletedIds.length} dihapus)
        </span>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <button type="button" onclick="discardJadwalDraft()" class="px-3 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-100">
          Batal Semua
        </button>
        <button type="button" onclick="saveAllJadwalDraft()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm flex items-center gap-1.5">
          <i data-lucide="save" class="w-3.5 h-3.5"></i> Simpan Semua
        </button>
      </div>
    </div>
  `;
}

function saveSesiToDraft(fd, existing) {
  ensureJadwalDraftSnapshot();
  const d = STATE.draftJadwal;
  if (!Array.isArray(STATE.data.Jadwal_Sesi)) STATE.data.Jadwal_Sesi = [];

  if (existing && schedIdKey(existing.ID_Sesi)) {
    const id = schedIdKey(existing.ID_Sesi);
    const merged = { ...existing, ...fd, ID_Sesi: id };
    const idx = STATE.data.Jadwal_Sesi.findIndex(s => schedSameId(s.ID_Sesi, id));
    if (idx >= 0) STATE.data.Jadwal_Sesi[idx] = merged;
    if (!d.createdIds.some(x => schedSameId(x, id)) && !d.updatedIds.some(x => schedSameId(x, id))) {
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
        STATE.data.Jadwal_Sesi = STATE.draftJadwal.snapshot.map(r => ({ ...r }));
      }
      resetJadwalDraftState();
      if (typeof saveDataToCache === 'function') saveDataToCache();
      if (typeof renderAppShell === 'function') renderAppShell();
      else renderCurrentTab();
      showToast('Semua perubahan draft dibatalkan.', 'info');
    },
    'Ya, Batalkan'
  );
}

async function saveAllJadwalDraft() {
  if (_isSavingJadwalDraft) {
    return showToast('Perubahan sebelumnya masih disinkronkan (±1-2 detik)...', 'warning');
  }
  const d = STATE.draftJadwal;
  const total = getDraftJadwalCount();
  if (!d || total === 0) return;

  const deletes = Array.from(new Set(d.deletedIds.map(schedIdKey).filter(Boolean)));
  const updates = Array.from(new Set(d.updatedIds.map(schedIdKey).filter(Boolean)))
    .map(id => (STATE.data.Jadwal_Sesi || []).find(s => schedSameId(s.ID_Sesi, id)))
    .filter(Boolean)
    .map(r => ({ ...r }));
  const createdIdsCopy = Array.from(new Set(d.createdIds.map(schedIdKey).filter(Boolean)));
  const createdPairs = createdIdsCopy
    .map(tempId => {
      const row = (STATE.data.Jadwal_Sesi || []).find(s => schedSameId(s.ID_Sesi, tempId));
      return row ? { tempId, payload: { ...row, ID_Sesi: '' } } : null;
    })
    .filter(Boolean);
  const creates = createdPairs.map(p => p.payload);

  // Snapshot untuk rollback jika gagal di server
  const rollbackRows = d.snapshot ? d.snapshot.map(r => ({ ...r })) : schedCloneRows('Jadwal_Sesi');
  const rollbackAbsRows = deletes.length > 0 ? schedCloneRows('Absensi') : null;
  const rollbackDraft = {
    snapshot: rollbackRows.map(r => ({ ...r })),
    createdIds: [...d.createdIds],
    updatedIds: [...d.updatedIds],
    deletedIds: [...d.deletedIds]
  };

  createdPairs.forEach(p => _syncingSesiIds.add(p.tempId));
  updates.forEach(r => _syncingSesiIds.add(schedIdKey(r.ID_Sesi)));

  // Hapus absensi yatim secara lokal agar konsisten dengan backend
  if (deletes.length > 0 && Array.isArray(STATE.data?.Absensi)) {
    const delSet = new Set(deletes);
    STATE.data.Absensi = STATE.data.Absensi.filter(a => !delSet.has(schedIdKey(a.ID_Sesi)));
  }

  // Optimistic UI: langsung tampil 0 detik & perbarui cache lokal
  resetJadwalDraftState();
  _isSavingJadwalDraft = true;
  if (typeof saveDataToCache === 'function') saveDataToCache();
  syncDraftIndicators();
  renderCurrentTab();
  showToast(`${total} perubahan jadwal tersimpan!`);

  // Kirim 1 request batch di latar belakang
  schedEnqueueSync(async () => {
    try {
      const res = await apiPost('saveJadwalChanges', {
        creates,
        updates,
        deletes,
        actor: STATE.user?.Nama_Tampil || 'Admin'
      }, { silent: true });

      // Petakan ID sementara DRAFT-... -> ID_Sesi asli dari server secara langsung
      if (Array.isArray(res?.createdRows) && Array.isArray(STATE.data?.Jadwal_Sesi)) {
        createdPairs.forEach((pair, idx) => {
          const realRow = res.createdRows[idx];
          if (!realRow || !schedIdKey(realRow.ID_Sesi)) return;
          const pos = STATE.data.Jadwal_Sesi.findIndex(s => schedSameId(s.ID_Sesi, pair.tempId));
          if (pos >= 0) {
            STATE.data.Jadwal_Sesi[pos] = { ...STATE.data.Jadwal_Sesi[pos], ...realRow };
          }
        });
        if (getDraftJadwalCount() === 0 && typeof saveDataToCache === 'function') {
          saveDataToCache();
        }
      }

      createdPairs.forEach(p => _syncingSesiIds.delete(p.tempId));
      updates.forEach(r => _syncingSesiIds.delete(schedIdKey(r.ID_Sesi)));

      if (getDraftJadwalCount() === 0 && _syncingAbsenIds.size === 0) {
        try {
          await refreshData({ silent: true });
        } catch (_) {
          // ID sesi baru sudah terpetakan dari createdRows; tetap tampil lancar
        }
      }
      if (STATE.user && ['dashboard', 'jadwal', 'absensi', 'rekap'].includes(STATE.currentTab)) {
        renderCurrentTab();
      }
    } catch (err) {
      createdPairs.forEach(p => _syncingSesiIds.delete(p.tempId));
      updates.forEach(r => _syncingSesiIds.delete(schedIdKey(r.ID_Sesi)));

      if (err?.authExpired) return;
      if (getDraftJadwalCount() === 0) {
        STATE.data.Jadwal_Sesi = rollbackRows;
        if (rollbackAbsRows) STATE.data.Absensi = rollbackAbsRows;
        STATE.draftJadwal = rollbackDraft;
        if (typeof saveDataToCache === 'function') saveDataToCache();
        syncDraftIndicators();
        renderCurrentTab();
      }
      showToast(`Gagal menyimpan jadwal ke server: ${err.message}`, 'error');
    } finally {
      _isSavingJadwalDraft = false;
    }
  });
}

/**
 * =========================================================================
 * 3. HALAMAN JADWAL KBM + DAFTAR SISWA DI BAWAH JADWAL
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
    const matchPgj = !STATE.filters.pengajar || schedSameId(s.ID_Pengajar, STATE.filters.pengajar);
    const matchKat = !STATE.filters.kategori || normKey(s.Kategori) === normKey(STATE.filters.kategori);
    return matchPgj && matchKat;
  });
  return { weeks, curW, weekAll, filtered };
}

function stepScheduleWeek(delta) {
  const weeks = getAvailableWeeks();
  if (!weeks.length) return;
  const sorted = [...weeks].sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)));
  let idx = sorted.findIndex(w => w.key === STATE.filters.weekKey);
  if (idx < 0) idx = sorted.findIndex(w => w.key === getCurrentWeekObj().key);
  if (idx < 0) return;
  const nextIdx = idx + delta;
  if (nextIdx >= 0 && nextIdx < sorted.length) {
    STATE.filters.weekKey = sorted[nextIdx].key;
    renderCurrentTab();
  }
}

function toggleScheduleRosterCollapse() {
  STATE.filters.hideScheduleRoster = !STATE.filters.hideScheduleRoster;
  renderCurrentTab();
}

function toggleExportIncludeRoster(checked) {
  STATE.filters.exportIncludeRoster = Boolean(checked);
}

function getScheduleDisplayTeachers(sessionsPool = []) {
  const usedIds = new Set(sessionsPool.map(s => schedIdKey(s.ID_Pengajar)).filter(Boolean));
  const selectedPgj = schedIdKey(STATE.filters.pengajar);
  return (STATE.data?.Pengajar || []).filter(p =>
    p.Status !== 'Nonaktif' ||
    usedIds.has(schedIdKey(p.ID_Pengajar)) ||
    (selectedPgj && schedSameId(p.ID_Pengajar, selectedPgj))
  );
}

function renderJadwalHTML() {
  const isAdmin = STATE.user?.Role === 'Admin';
  const { weeks, curW, weekAll, filtered } = getFilteredWeekSessions();
  const pgjList = getScheduleDisplayTeachers(weekAll);
  const programNames = Array.from(new Set([
    ...getProgramNames().map(s => String(s || '').trim()),
    ...(STATE.data?.Jadwal_Sesi || []).map(s => String(s.Kategori || '').trim())
  ].filter(Boolean)));

  const viewMode = STATE.filters.scheduleViewMode || 'auto';
  const includeRosterInExport = STATE.filters.exportIncludeRoster !== false;
  const hideRoster = Boolean(STATE.filters.hideScheduleRoster);
  const showSunday = typeof isSundayVisible === 'function' ? isSundayVisible() : true;
  const timeFmt = typeof getTimeFormat === 'function' ? getTimeFormat() : '24h';

  const hiddenSundayCount = !showSunday
    ? filtered.filter(s => sessionMatchesDay(s, curW.datesByHari['Minggu'], 'Minggu')).length
    : 0;

  const conflictCount = isAdmin
    ? weekAll.filter(s => s.Status_Sesi !== 'Kosong / Libur' && evaluateSessionValidation(s, weekAll).level === 'red').length
    : 0;

  const mobileWrapCls = viewMode === 'cards' ? 'block' : (viewMode === 'table' ? 'hidden' : 'md:hidden');
  const tableWrapCls = viewMode === 'table' ? 'block' : (viewMode === 'cards' ? 'hidden' : 'hidden md:block');

  const rosterGroups = getScheduleRosterGroups(filtered);

  return `
    <!-- Panel Filter & Toolbar -->
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial">
          <button type="button" onclick="stepScheduleWeek(-1)" title="Minggu Sebelumnya" class="p-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-600 shrink-0">
            <i data-lucide="chevron-left" class="w-4 h-4"></i>
          </button>
          <select onchange="STATE.filters.weekKey=this.value; renderCurrentTab()" class="min-w-0 flex-1 sm:w-64 px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-bold ring-brand">
            ${weeks.map(w => `<option value="${esc(w.key)}" ${w.key === curW.key ? 'selected' : ''}>${esc(w.label)}</option>`).join('')}
          </select>
          <button type="button" onclick="stepScheduleWeek(1)" title="Minggu Berikutnya" class="p-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-600 shrink-0">
            <i data-lucide="chevron-right" class="w-4 h-4"></i>
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button type="button" onclick="toggleTimeFormat()" title="Ubah Format Jam (24 Jam / AM-PM)" class="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-bold flex items-center gap-1">
            <i data-lucide="clock" class="w-3.5 h-3.5"></i> ${timeFmt === '12h' ? '12j' : '24j'}
          </button>
          <button type="button" onclick="toggleShowSunday()" title="Tampilkan atau sembunyikan hari Minggu" class="px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center gap-1 ${showSunday ? 'bg-brand-soft border-brand-soft text-brand' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'}">
            <i data-lucide="calendar-days" class="w-3.5 h-3.5"></i> ${showSunday ? 'Min: Tampil' : 'Min: Libur'}
          </button>
          ${isAdmin ? `
            <button type="button" onclick="openSesiModal()" class="px-3.5 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold flex items-center gap-1.5 shadow-xs">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i> Tambah Sesi
            </button>
            <button type="button" onclick="openDuplicateWeekModal()" class="px-3 py-2 rounded-xl bg-brand-soft border border-brand-soft text-brand text-xs font-bold flex items-center gap-1.5">
              <i data-lucide="copy" class="w-3.5 h-3.5"></i> Duplikat
            </button>
            <button type="button" onclick="openConflictAuditModal()" class="px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${conflictCount > 0 ? 'bg-rose-50 border-rose-300 text-rose-700' : 'bg-slate-50 border-slate-200 text-slate-700'}">
              <i data-lucide="${conflictCount > 0 ? 'alert-triangle' : 'shield-check'}" class="w-3.5 h-3.5"></i>
              Audit${conflictCount > 0 ? ` (${conflictCount})` : ''}
            </button>
          ` : ''}
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100">
        <select onchange="STATE.filters.kategori=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Program</option>
          ${programNames.map(k => `<option value="${esc(k)}" ${normKey(STATE.filters.kategori) === normKey(k) ? 'selected' : ''}>${esc(k)}</option>`).join('')}
        </select>

        <select onchange="STATE.filters.pengajar=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Pengajar</option>
          ${pgjList.map(p => `<option value="${esc(p.ID_Pengajar)}" ${schedSameId(STATE.filters.pengajar, p.ID_Pengajar) ? 'selected' : ''}>${esc(p.Nama)}${p.Status === 'Nonaktif' ? ' [Nonaktif]' : ''}</option>`).join('')}
        </select>

        <div class="flex rounded-xl border border-slate-300 overflow-hidden text-xs font-bold">
          ${[
            { id: 'auto', label: 'Auto' },
            { id: 'table', label: 'Tabel' },
            { id: 'cards', label: 'Kartu' }
          ].map(m => `
            <button type="button" onclick="STATE.filters.scheduleViewMode='${m.id}'; renderCurrentTab()" class="flex-1 py-2 transition ${viewMode === m.id ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}">
              ${m.label}
            </button>
          `).join('')}
        </div>

        <div class="flex items-center gap-1.5">
          <button type="button" onclick="exportSchedulePNG()" class="flex-1 py-2 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold flex items-center justify-center gap-1">
            <i data-lucide="image" class="w-3.5 h-3.5"></i> PNG
          </button>
          <button type="button" onclick="exportSchedulePDF()" class="flex-1 py-2 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold flex items-center justify-center gap-1">
            <i data-lucide="file-text" class="w-3.5 h-3.5"></i> PDF
          </button>
          <button type="button" onclick="copyScheduleWA()" class="flex-1 py-2 px-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-bold flex items-center justify-center gap-1">
            <i data-lucide="message-circle" class="w-3.5 h-3.5"></i> WA
          </button>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        ${pgjList.length > 0 ? `
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[11px] font-bold text-slate-400 mr-0.5">Filter Warna:</span>
            <button type="button" onclick="STATE.filters.pengajar=''; renderCurrentTab()" class="px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${!STATE.filters.pengajar ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">
              Semua
            </button>
            ${pgjList.map(p => {
              const bg = p.Warna_Hex || '#cbd5e1';
              const active = schedSameId(STATE.filters.pengajar, p.ID_Pengajar);
              return `<button type="button" data-pgj="${esc(p.ID_Pengajar)}" onclick="STATE.filters.pengajar=(schedSameId(STATE.filters.pengajar, this.dataset.pgj)?'':this.dataset.pgj); renderCurrentTab()"
                class="px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${active ? 'ring-2 ring-slate-900 ring-offset-1 scale-105' : 'border-black/10 opacity-90 hover:opacity-100'}"
                style="background:${esc(bg)}; color:${getContrastColor(bg)};">
                ${esc(p.Nama)}
              </button>`;
            }).join('')}
          </div>
        ` : '<div></div>'}

        <label class="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 cursor-pointer shrink-0 select-none">
          <input type="checkbox" ${includeRosterInExport ? 'checked' : ''} onchange="toggleExportIncludeRoster(this.checked)" class="w-3.5 h-3.5 rounded accent-[var(--brand)]" />
          Sertakan Daftar Siswa di PNG/PDF
        </label>
      </div>

      ${hiddenSundayCount > 0 ? `
        <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          <span>Ada <b>${hiddenSundayCount} sesi</b> pada hari Minggu yang sedang disembunyikan.</span>
          <button type="button" onclick="toggleShowSunday()" class="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold">Tampilkan Minggu</button>
        </div>
      ` : ''}
    </div>

    <!-- Banner Sticky Simpan Semua Draft (Khusus Admin) -->
    ${buildDraftStickyBannerHTML()}

    <!-- Tampilan Mobile Day View -->
    <div class="${mobileWrapCls}">
      ${buildMobileScheduleCardsHTML(curW, filtered, { readOnly: !isAdmin, allWeekSessions: weekAll })}
    </div>

    <!-- Tampilan Desktop Matrix Table -->
    <div class="${tableWrapCls} bg-white rounded-2xl border border-slate-200 p-4 overflow-x-auto shadow-xs">
      ${buildScheduleTableHTML(curW, filtered, { readOnly: !isAdmin, forExport: false, allWeekSessions: weekAll })}
    </div>

    <!-- Daftar Siswa di Bawah Jadwal (Khusus Admin & Pengajar) -->
    <div class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
            <i data-lucide="users" class="w-4 h-4 text-brand"></i>
            Daftar Siswa per Kelompok (${rosterGroups.length} kelas)
          </h3>
          <p class="text-[11px] text-slate-500">Menampilkan seluruh anggota aktif pada kelompok di jadwal ini beserta penanda mapel yang diikuti.</p>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          ${rosterGroups.length > 0 ? `
            <button type="button" onclick="exportRosterPNG()" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold">PNG Siswa</button>
            <button type="button" onclick="exportRosterPDF()" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold">PDF Siswa</button>
          ` : ''}
          <button type="button" onclick="toggleScheduleRosterCollapse()" class="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] font-bold">
            ${hideRoster ? 'Tampilkan' : 'Sembunyikan'}
          </button>
        </div>
      </div>

      ${hideRoster ? '' : buildScheduleStudentRosterHTML(curW, filtered, { forExport: false, showEditBtn: isAdmin && typeof openKelompokModal === 'function' })}
    </div>
  `;
}

function getProgramSortIndex(programName) {
  const key = normKey(programName);
  if (!key) return 9999;

  const cfg = typeof getProgramConfigList === 'function'
    ? getProgramConfigList()
    : (typeof getProgramNames === 'function' ? getProgramNames().map(name => ({ name })) : []);

  const idx = cfg.findIndex(p => normKey(p?.name) === key);
  if (idx >= 0) return idx;

  const fallbackOrder = [
    'reguler sd', 'sd',
    'reguler smp', 'smp',
    'reguler sma', 'sma',
    'privat',
    'kelas online', 'online'
  ];
  const fbIdx = fallbackOrder.findIndex(k => key === k || key.includes(k));
  return fbIdx >= 0 ? 100 + fbIdx : 500;
}

function groupRowsByProgramSection(rows) {
  const sections = [];
  const map = new Map();
  rows.forEach(row => {
    const secName = String(row.kategori || '').trim() || 'Lainnya';
    const key = normKey(secName);
    if (!map.has(key)) {
      const prg = typeof getProgramByName === 'function' ? getProgramByName(secName) : null;
      const sec = {
        key,
        name: secName,
        color: prg?.color || '#334155',
        isPrivatLike: /privat|online/i.test(secName),
        rows: []
      };
      map.set(key, sec);
      sections.push(sec);
    }
    map.get(key).rows.push(row);
  });
  return sections;
}

function countActiveKelompokMembers(klpOrSesi) {
  return getMembersOfKelompok(klpOrSesi, { ignoreMapelFilter: true })
    .filter(m => schedIsMuridAktif(m) && !schedIsTempId(m.ID_Murid))
    .length;
}

function getScheduleGroupRows(sessions, readOnly) {
  const rowMap = new Map();

  sessions.forEach(s => {
    const klp = resolveKelompok(s);
    const label = klp ? klp.Nama_Kelompok : (s.Kelas_Kelompok || 'Tanpa Kelompok');
    const key = klp ? `ID:${schedIdKey(klp.ID_Kelompok)}` : `NM:${normKey(label)}`;
    if (!rowMap.has(key)) {
      rowMap.set(key, {
        key,
        idKelompok: klp?.ID_Kelompok || '',
        kelas: label,
        kategori: klp?.Program || s.Kategori || '',
        tipe: klp?.Tipe_Kelas || '',
        defaultPengajar: klp?.Default_Pengajar || '',
        defaultRuangan: klp?.Default_Ruangan || '',
        memberCount: countActiveKelompokMembers(klp || s),
        kelompokObj: klp || null,
        sessions: []
      });
    }
    rowMap.get(key).sessions.push(s);
  });

  if (!readOnly && !STATE.filters.pengajar) {
    getKelompokList()
      .filter(k => k.Status !== 'Nonaktif')
      .filter(k => !STATE.filters.kategori || normKey(k.Program) === normKey(STATE.filters.kategori))
      .forEach(k => {
        const key = `ID:${schedIdKey(k.ID_Kelompok)}`;
        if (!rowMap.has(key)) {
          rowMap.set(key, {
            key,
            idKelompok: k.ID_Kelompok,
            kelas: k.Nama_Kelompok,
            kategori: k.Program || '',
            tipe: k.Tipe_Kelas || '',
            defaultPengajar: k.Default_Pengajar || '',
            defaultRuangan: k.Default_Ruangan || '',
            memberCount: countActiveKelompokMembers(k),
            kelompokObj: k,
            sessions: []
          });
        }
      });
  }

  return Array.from(rowMap.values()).sort((a, b) => {
    const idxDiff = getProgramSortIndex(a.kategori) - getProgramSortIndex(b.kategori);
    if (idxDiff !== 0) return idxDiff;
    const catCmp = String(a.kategori || '').localeCompare(String(b.kategori || ''));
    if (catCmp !== 0) return catCmp;
    return compareClassName(a.kelas, b.kelas);
  });
}

function getScheduleRosterGroups(sessions) {
  const rows = getScheduleGroupRows(sessions, true);
  return rows.map(row => {
    const sampleRef = row.kelompokObj || {
      ID_Kelompok: row.idKelompok,
      Kelas_Kelompok: row.kelas,
      Kategori: row.kategori
    };
    const klp = row.kelompokObj || resolveKelompok(sampleRef);
    const members = getMembersOfKelompok(klp || sampleRef, { ignoreMapelFilter: true })
      .filter(m => schedIsMuridAktif(m) && !schedIsTempId(m.ID_Murid))
      .sort((a, b) => String(a.Nama || '').localeCompare(String(b.Nama || '')))
      .map(m => {
        const mpInfo = schedGetStudentMapelInfo(klp, m);
        return {
          idMurid: m.ID_Murid,
          nama: m.Nama,
          mapelSpec: mpInfo.mapelStr,
          mapelSource: mpInfo.source
        };
      });

    const weekMapels = Array.from(new Set(
      row.sessions
        .filter(s => s.Status_Sesi !== 'Kosong / Libur')
        .map(s => String(s.Mapel || '').trim())
        .filter(Boolean)
    ));

    return {
      ...row,
      members,
      weekMapels
    };
  });
}

function buildScheduleStudentRosterHTML(curW, sessions, { forExport = false, showEditBtn = false } = {}) {
  const groups = getScheduleRosterGroups(sessions);
  const canEditMurid = !forExport && STATE.user?.Role === 'Admin' && typeof openMuridModal === 'function';

  if (groups.length === 0) {
    return `<div style="padding:24px; text-align:center; color:#94a3b8; font-size:12px; border:1px dashed #cbd5e1; border-radius:12px;">Belum ada kelompok pada filter jadwal minggu ini.</div>`;
  }

  const sections = groupRowsByProgramSection(groups);

  const renderGroupBox = (g) => {
    const prg = getProgramByName(g.kategori);
    const prgColor = prg?.color || '#475569';
    const membersHtml = g.members.length === 0
      ? `<div style="font-size:11px; color:#94a3b8; font-style:italic; padding:4px 0;">Belum ada anggota aktif terdaftar.</div>`
      : g.members.map((m, i) => {
          const mapelBadge = m.mapelSpec
            ? ` <span style="display:inline-block; padding:1px 6px; border-radius:4px; background:#eef2ff; color:#4338ca; border:1px solid #c7d2fe; font-size:9.5px; font-weight:700; line-height:1.25; margin-left:3px; vertical-align:middle;">${esc(m.mapelSpec)}</span>`
            : '';
          const quickEditMurid = canEditMurid
            ? `<button type="button" data-id="${esc(m.idMurid)}" onclick="openMuridModal(this.dataset.id)" title="Koreksi data, status, atau mapel murid" class="ml-auto px-1.5 py-0.5 rounded text-[10px] font-bold text-slate-400 hover:text-brand hover:bg-slate-100 shrink-0">Edit</button>`
            : '';

          if (forExport) {
            return `
              <div style="font-size:11px; color:#1e293b; line-height:1.45; padding:3px 0; border-bottom:${i < g.members.length - 1 ? '1px solid #f1f5f9' : 'none'};">
                <span style="color:#64748b; font-weight:700; display:inline-block; width:18px;">${i + 1}.</span><span style="font-weight:700;">${esc(m.nama)}</span>${mapelBadge}
              </div>
            `;
          }

          return `
            <div class="flex items-center gap-1 py-1 text-[11px] text-slate-800 ${i < g.members.length - 1 ? 'border-b border-slate-100' : ''}">
              <span class="text-slate-400 font-bold w-5 shrink-0">${i + 1}.</span>
              <div class="min-w-0 flex-1 leading-snug">
                <span class="font-bold text-slate-900">${esc(m.nama)}</span>${mapelBadge}
              </div>
              ${quickEditMurid}
            </div>
          `;
        }).join('');

    const editBtnHtml = (!forExport && showEditBtn && g.idKelompok && !schedIsTempId(g.idKelompok))
      ? `<button type="button" data-id="${esc(g.idKelompok)}" onclick="openKelompokModal(this.dataset.id)" class="px-2 py-0.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-[10px] font-bold text-slate-700 shrink-0">Edit Klp</button>`
      : '';

    return `
      <div style="border:1px solid #cbd5e1; border-radius:10px; overflow:hidden; background:#ffffff; height:100%; box-sizing:border-box;">
        <div style="padding:7px 10px; background:${esc(prgColor)}14; border-bottom:2px solid ${esc(prgColor)}; display:flex; align-items:flex-start; justify-content:space-between; gap:6px;">
          <div style="min-width:0;">
            <div style="font-size:12px; font-weight:800; color:#0f172a; line-height:1.25; word-break:break-word;">${esc(g.kelas)}</div>
            <div style="margin-top:2px; line-height:1.3;">
              <span style="font-size:10px; font-weight:700; color:#475569;">${g.members.length} siswa aktif</span>
              ${g.weekMapels.length ? `<span style="font-size:9.5px; color:#64748b; font-weight:600;"> • ${esc(g.weekMapels.join(', '))}</span>` : ''}
            </div>
          </div>
          ${editBtnHtml}
        </div>
        <div style="padding:6px 10px;">
          ${membersHtml}
        </div>
      </div>
    `;
  };

  if (forExport) {
    const sectionsHtml = sections.map(sec => {
      const cols = sec.rows.length <= 2 ? sec.rows.length : (sec.rows.length === 3 ? 3 : 4);
      const colWidth = `${(100 / cols).toFixed(2)}%`;
      let trs = '';
      for (let i = 0; i < sec.rows.length; i += cols) {
        let tds = '';
        for (let c = 0; c < cols; c++) {
          const g = sec.rows[i + c];
          tds += `<td style="width:${colWidth}; vertical-align:top; padding:4px; box-sizing:border-box;">${g ? renderGroupBox(g) : ''}</td>`;
        }
        trs += `<tr>${tds}</tr>`;
      }
      return `
        <div style="margin-top:10px;">
          <div style="background:${esc(sec.color)}; color:#ffffff; padding:6px 10px; border-radius:6px; font-size:11px; font-weight:800; line-height:1.2; letter-spacing:0.06em; text-transform:uppercase; margin-bottom:6px;">
            ${esc(sec.name)} <span style="opacity:0.85; font-weight:600;">(${sec.rows.length} kelompok)</span>
          </div>
          <table style="width:100%; border-collapse:collapse; table-layout:fixed; margin:-4px;">
            <tbody>${trs}</tbody>
          </table>
        </div>
      `;
    }).join('');

    return `
      <div style="margin-top:14px; padding-top:12px; border-top:2px dashed #cbd5e1;">
        <div style="font-size:13px; font-weight:800; color:#0f172a; margin-bottom:4px; line-height:1.3;">
          Daftar Siswa per Kelompok (${groups.length} kelas)
          <span style="font-size:10px; font-weight:600; color:#64748b; margin-left:6px;">(Label biru = mapel khusus yang diikuti)</span>
        </div>
        ${sectionsHtml}
      </div>
    `;
  }

  return `
    <div class="space-y-4">
      ${sections.map(sec => `
        <div class="space-y-2.5">
          <div class="flex items-center justify-between px-3 py-1.5 rounded-xl text-white text-xs font-extrabold tracking-wider uppercase" style="background:${esc(sec.color)};">
            <span>${esc(sec.name)}</span>
            <span class="text-[11px] font-bold opacity-90">${sec.rows.length} kelompok</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            ${sec.rows.map(g => renderGroupBox(g)).join('')}
          </div>
        </div>
      `).join('')}
    </div>
  `;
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
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[schedIdKey(p.ID_Pengajar)] = p; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[schedIdKey(r.ID_Ruangan)] = r; });

  const visibleDays = schedGetVisibleDays();
  const totalCols = visibleDays.length + 1;
  const validationPool = Array.isArray(allWeekSessions) ? allWeekSessions : sessions;
  const rows = getScheduleGroupRows(sessions, readOnly || forExport);
  if (rows.length === 0) {
    return `<div class="py-12 text-center text-sm text-slate-400">Belum ada jadwal pada minggu ini.${!readOnly && !forExport ? ' Klik <b>Tambah Sesi</b> atau buat <b>Kelompok Belajar</b> terlebih dahulu.' : ''}</div>`;
  }

  const sections = groupRowsByProgramSection(rows);
  const thStickyCls = forExport ? '' : 'sticky left-0 z-[2]';
  const tdStickyCls = forExport ? '' : 'sticky left-0 z-[1]';
  const dayColWidth = `${(86 / visibleDays.length).toFixed(4)}%`;

  const buildDayHeaderCells = () => visibleDays.map(h => {
    const ymd = curW.datesByHari[h];
    const isToday = !forExport && ymd === toYMD(new Date());
    if (forExport) {
      return `<th style="border:1px solid #cbd5e1; padding:8px 5px; text-align:center; background:#f1f5f9; color:#0f172a; vertical-align:middle;">
        <div style="font-size:12px; font-weight:800; line-height:1.2;">${h.toUpperCase()}</div>
        <div style="font-size:10px; font-weight:600; color:#475569; margin-top:2px; line-height:1.2;">${esc(formatShortDate(ymd))}</div>
      </th>`;
    }
    return `<th class="border border-slate-300 px-2 py-2.5 text-center min-w-[125px] ${isToday ? 'bg-brand text-white' : 'bg-slate-100 text-slate-800'}">
      <div class="text-xs font-extrabold uppercase">${h}</div>
      <div class="text-[10px] font-semibold ${isToday ? 'opacity-90' : 'text-slate-500'}">${esc(formatShortDate(ymd))}</div>
    </th>`;
  }).join('');

  const buildSectionBodyHTML = (sec, secIdx) => {
    const prgColor = sec.color;
    const firstColLabel = sec.isPrivatLike ? 'NAMA' : 'KELAS';

    // Banner pembatas per program
    const dividerRow = forExport
      ? `<tr>
          <td colspan="${totalCols}" style="border:1px solid #cbd5e1; border-top:${secIdx > 0 ? '4px solid #ffffff' : '1px solid #cbd5e1'}; padding:7px 10px; background:${esc(prgColor)}; color:#ffffff; text-align:center; vertical-align:middle; font-size:12px; font-weight:800; line-height:1.25; letter-spacing:0.08em; text-transform:uppercase;">
            ${esc(sec.name)} <span style="font-size:10px; font-weight:600; opacity:0.9;">(${sec.rows.length} ${sec.isPrivatLike ? 'siswa/kelas' : 'kelas'})</span>
          </td>
        </tr>`
      : `<tr>
          <td colspan="${totalCols}" class="border border-slate-300 px-3 py-2 text-center text-xs font-extrabold tracking-widest uppercase text-white" style="background:${esc(prgColor)};">
            ${esc(sec.name)} <span class="ml-1.5 text-[10px] font-bold opacity-85">(${sec.rows.length} ${sec.isPrivatLike ? 'siswa/kelas' : 'kelas'})</span>
          </td>
        </tr>`;

    const repeatHeaderRow = secIdx > 0
      ? (forExport
          ? `<tr>
              <th style="border:1px solid #cbd5e1; padding:7px 8px; background:#f1f5f9; color:#0f172a; font-size:11px; font-weight:800; line-height:1.2; text-align:left; vertical-align:middle;">${firstColLabel}</th>
              ${buildDayHeaderCells()}
            </tr>`
          : `<tr>
              <th class="border border-slate-300 px-3 py-2 bg-slate-100 text-slate-800 text-xs font-extrabold ${thStickyCls} min-w-[155px]">${firstColLabel}</th>
              ${buildDayHeaderCells()}
            </tr>`)
      : '';

    const dataRows = sec.rows.map(row => {
      const cells = visibleDays.map(h => {
        const ymd = curW.datesByHari[h];
        const list = row.sessions
          .filter(s => sessionMatchesDay(s, ymd, h))
          .sort((a, b) => String(a.Jam_Mulai || '').localeCompare(String(b.Jam_Mulai || '')));

        const cardsHtml = list.map((s, cIdx) => {
          const pgj = pgjMap[schedIdKey(s.ID_Pengajar)];
          const rng = rngMap[schedIdKey(s.ID_Ruangan)];
          const isLibur = s.Status_Sesi === 'Kosong / Libur';
          const isDone = s.Status_Sesi === 'Selesai';
          const bg = isLibur ? '#e2e8f0' : (pgj?.Warna_Hex || '#cbd5e1');
          const fg = isLibur ? '#475569' : getContrastColor(bg);
          const isDraft = !forExport && isSesiDraft(s.ID_Sesi);
          const isSyncing = !forExport && schedIsSesiSyncing(s.ID_Sesi);
          const val = (!forExport && !readOnly && !isLibur) ? evaluateSessionValidation(s, validationPool) : { level: 'green', errors: [] };
          const jamStr = schedFormatTimeRange(s.Jam_Mulai, s.Jam_Selesai);

          if (forExport) {
            return `<div style="border-radius:7px; padding:6px 5px; margin-bottom:${cIdx < list.length - 1 ? '4px' : '0px'}; text-align:center; background:${esc(bg)}; color:${fg}; border:1px solid rgba(0,0,0,0.08); line-height:1.25; word-break:break-word; box-sizing:border-box;">
              <div style="font-size:11px; font-weight:800; line-height:1.25; ${isLibur ? 'text-decoration:line-through;' : ''}">${esc(s.Mapel)}</div>
              <div style="font-size:10px; font-weight:600; margin-top:2px; line-height:1.2;">${esc(jamStr)}</div>
              ${pgj ? `<div style="font-size:9.5px; font-weight:700; margin-top:2px; line-height:1.2;">${esc(pgj.Nama)}</div>` : ''}
              ${rng ? `<div style="margin-top:3px; line-height:1.2;"><span style="display:inline-block; font-size:9px; font-weight:700; padding:2px 6px; border-radius:4px; background:rgba(0,0,0,0.15); color:${fg}; line-height:1.1;">${esc(rng.Nama_Ruang)}</span></div>` : ''}
            </div>`;
          }

          return `<div ${readOnly ? '' : `data-sesi-id="${esc(s.ID_Sesi)}" onclick="openSesiModal(this.dataset.sesiId)"`}
            title="${esc(s.Mapel)} (${esc(jamStr)})${pgj ? ` • ${esc(pgj.Nama)}` : ''}${val.errors?.length ? ` | BENTROK: ${esc(val.errors.join('; '))}` : ''}"
            class="schedule-cell relative rounded-lg p-1.5 text-center ${readOnly ? '' : 'cursor-pointer'}"
            style="background:${esc(bg)}; color:${fg}; ${isDraft ? 'outline:2px dashed #0f172a; outline-offset:-2px;' : (isSyncing ? 'opacity:0.85;' : '')}">
            ${val.level === 'red' ? `<span class="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-extrabold flex items-center justify-center shadow-xs">!</span>` : ''}
            <div class="text-[11px] font-extrabold leading-tight ${isLibur ? 'line-through' : ''}">${esc(s.Mapel)}</div>
            <div class="text-[10px] opacity-90 font-medium">${esc(jamStr)}</div>
            ${pgj ? `<div class="text-[9px] font-bold opacity-90 truncate">${esc(pgj.Nama)}</div>` : ''}
            <div class="flex flex-wrap items-center justify-center gap-0.5 mt-0.5">
              ${rng ? `<span class="text-[9px] font-bold px-1.5 rounded bg-black/15">${esc(rng.Nama_Ruang)}</span>` : ''}
              ${isDone ? `<span class="text-[9px] font-bold px-1 rounded bg-white/30">✓</span>` : ''}
              ${isDraft ? `<span class="text-[9px] font-extrabold px-1 rounded bg-white/40">• Draft</span>` : ''}
              ${isSyncing ? `<span class="text-[9px] font-extrabold px-1 rounded bg-white/40">Sync...</span>` : ''}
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

        if (forExport) {
          return `<td style="border:1px solid #cbd5e1; padding:5px 4px; vertical-align:top; background:#ffffff;">${cardsHtml}</td>`;
        }
        return `<td class="border border-slate-200 p-1.5 align-top bg-white">
          <div class="space-y-1">${cardsHtml}${addBtn}</div>
        </td>`;
      }).join('');

      if (forExport) {
        return `
          <tr>
            <td style="border:1px solid #cbd5e1; border-left:4px solid ${esc(prgColor)}; padding:8px 8px; background:#f8fafc; vertical-align:middle; word-break:break-word;">
              <div style="font-size:12px; font-weight:800; color:#0f172a; line-height:1.25;">${esc(row.kelas)}</div>
            </td>
            ${cells}
          </tr>
        `;
      }

      return `
        <tr>
          <td class="border border-slate-300 px-3 py-2 bg-slate-50/90 align-top ${tdStickyCls} min-w-[155px]" style="border-left:4px solid ${esc(prgColor)};">
            <div class="text-xs font-extrabold text-slate-900 leading-tight">${esc(row.kelas)}</div>
            <div class="flex flex-wrap items-center gap-1 mt-1">
              ${!readOnly && row.memberCount > 0 ? `<span class="text-[10px] text-slate-500 font-semibold">${row.memberCount} siswa aktif</span>` : ''}
            </div>
          </td>
          ${cells}
        </tr>
      `;
    }).join('');

    return dividerRow + repeatHeaderRow + dataRows;
  };

  const firstHeaderTitle = sections[0]?.isPrivatLike ? 'NAMA' : 'KELAS';
  const bodyAllHTML = sections.map((sec, i) => buildSectionBodyHTML(sec, i)).join('');

  if (forExport) {
    return `
      <table style="width:100%; border-collapse:collapse; table-layout:fixed; text-align:left; background:#ffffff;">
        <colgroup>
          <col style="width:14%;" />
          ${visibleDays.map(() => `<col style="width:${dayColWidth};" />`).join('')}
        </colgroup>
        <thead>
          <tr>
            <th style="border:1px solid #cbd5e1; padding:8px 8px; background:#f1f5f9; color:#0f172a; font-size:12px; font-weight:800; line-height:1.2; text-align:left; vertical-align:middle;">
              ${firstHeaderTitle}
            </th>
            ${buildDayHeaderCells()}
          </tr>
        </thead>
        <tbody>${bodyAllHTML}</tbody>
      </table>
    `;
  }

  return `
    <table class="w-full border-collapse text-left">
      <thead>
        <tr>
          <th class="border border-slate-300 px-3 py-2.5 bg-slate-100 text-slate-800 text-xs font-extrabold ${thStickyCls} min-w-[155px]">
            ${firstHeaderTitle}
          </th>
          ${buildDayHeaderCells()}
        </tr>
      </thead>
      <tbody>${bodyAllHTML}</tbody>
    </table>
  `;
}

function buildMobileScheduleCardsHTML(curW, sessions, { readOnly = false, allWeekSessions = null } = {}) {
  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[schedIdKey(p.ID_Pengajar)] = p; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[schedIdKey(r.ID_Ruangan)] = r; });

  const visibleDays = schedGetVisibleDays();
  const validationPool = Array.isArray(allWeekSessions) ? allWeekSessions : sessions;

  if (!visibleDays.includes(STATE.filters.mobileScheduleDay)) {
    const todayHari = getHariName(new Date());
    STATE.filters.mobileScheduleDay = visibleDays.includes(todayHari) ? todayHari : visibleDays[0];
  }
  const activeDay = STATE.filters.mobileScheduleDay;
  const activeYmd = curW.datesByHari[activeDay] || curW.startDate;

  const dayTabs = visibleDays.map(h => {
    const ymd = curW.datesByHari[h];
    const count = sessions.filter(s => sessionMatchesDay(s, ymd, h)).length;
    const isActive = h === activeDay;
    return `
      <button type="button" data-hari="${esc(h)}" onclick="STATE.filters.mobileScheduleDay=this.dataset.hari; ${STATE.isPublicMode ? 'if(typeof renderPublicSchedulePage===\'function\') renderPublicSchedulePage()' : 'renderCurrentTab()'}"
        class="shrink-0 min-w-[54px] px-2.5 py-2 rounded-xl border text-center transition ${isActive ? 'bg-brand text-white border-brand shadow-xs' : 'bg-white text-slate-700 border-slate-200'}">
        <div class="text-[11px] font-extrabold">${HARI_SHORT[h]}</div>
        <div class="text-[10px] ${isActive ? 'opacity-90' : 'text-slate-400'}">${parseYMD(ymd).getDate()}</div>
        ${count > 0 ? `<div class="mt-0.5 text-[9px] font-bold px-1 rounded-full ${isActive ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'}">${count}</div>` : `<div class="mt-0.5 h-3.5"></div>`}
      </button>
    `;
  }).join('');

  const daySessions = sessions
    .filter(s => sessionMatchesDay(s, activeYmd, activeDay))
    .sort((a, b) => String(a.Jam_Mulai || '').localeCompare(String(b.Jam_Mulai || '')));

  const cards = daySessions.length === 0
    ? `<div class="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-400">Tidak ada jadwal pada hari ${esc(activeDay)}, ${esc(formatShortDate(activeYmd))}.</div>`
    : daySessions.map(s => {
        const pgj = pgjMap[schedIdKey(s.ID_Pengajar)];
        const rng = rngMap[schedIdKey(s.ID_Ruangan)];
        const isLibur = s.Status_Sesi === 'Kosong / Libur';
        const isDone = s.Status_Sesi === 'Selesai';
        const bg = isLibur ? '#e2e8f0' : (pgj?.Warna_Hex || '#cbd5e1');
        const isDraft = isSesiDraft(s.ID_Sesi);
        const isSyncing = schedIsSesiSyncing(s.ID_Sesi);
        const val = (!readOnly && !isLibur) ? evaluateSessionValidation(s, validationPool) : { level: 'green', errors: [] };

        return `
          <div ${readOnly ? '' : `data-sesi-id="${esc(s.ID_Sesi)}" onclick="openSesiModal(this.dataset.sesiId)"`}
            class="bg-white rounded-2xl border ${val.level === 'red' ? 'border-rose-400' : (isDraft ? 'border-dashed border-slate-800' : 'border-slate-200')} p-3.5 shadow-xs flex items-start gap-3 ${readOnly ? '' : 'cursor-pointer active:scale-[0.99] transition'}">
            <div class="w-1.5 self-stretch rounded-full shrink-0" style="background:${esc(bg)}"></div>
            <div class="flex-1 min-w-0 space-y-1">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-sm font-extrabold text-slate-900 truncate ${isLibur ? 'line-through opacity-60' : ''}">${esc(s.Kelas_Kelompok)} • ${esc(s.Mapel)}</p>
                  <p class="text-xs font-semibold text-slate-500">${esc(schedFormatTimeRange(s.Jam_Mulai, s.Jam_Selesai))} • ${esc(s.Kategori)}</p>
                </div>
                <span class="px-2 py-0.5 rounded-lg text-[10px] font-bold shrink-0 ${isLibur ? 'bg-slate-200 text-slate-700' : (isDone ? 'bg-emerald-50 text-emerald-700' : (isSyncing ? 'bg-sky-50 text-sky-700' : 'bg-brand-soft text-brand'))}">
                  ${isSyncing ? 'Menyinkronkan...' : (isDraft ? '• Draft' : esc(s.Status_Sesi || 'Terjadwal'))}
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
          <button type="button" data-tgl="${esc(activeYmd)}" data-hari="${esc(activeDay)}" onclick="openSesiModal('', { Tanggal: this.dataset.tgl, Hari: this.dataset.hari })" class="px-3 py-1.5 rounded-xl bg-brand text-white text-[11px] font-bold">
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
 * 4. MODAL TAMBAH/EDIT SESI (PEMILIH JAM 24 JAM + OTOMATIS +90 MENIT)
 * =========================================================================
 */
function build24hHourOptions(selectedHH) {
  const hours = [];
  for (let h = 5; h <= 23; h++) hours.push(String(h).padStart(2, '0'));
  if (selectedHH && !hours.includes(selectedHH)) {
    hours.push(selectedHH);
    hours.sort();
  }
  return hours.map(h => `<option value="${h}" ${h === selectedHH ? 'selected' : ''}>${h}</option>`).join('');
}

function build24hMinuteOptions(selectedMM) {
  const mins = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];
  if (selectedMM && !mins.includes(selectedMM)) {
    mins.push(selectedMM);
    mins.sort();
  }
  return mins.map(m => `<option value="${m}" ${m === selectedMM ? 'selected' : ''}>${m}</option>`).join('');
}

function set24hSelectValue(prefix, hhmm) {
  const norm = schedNormalizeHHMM(hhmm, '16:00');
  const [hh, mm] = norm.split(':');
  const hEl = document.getElementById(`${prefix}-h`);
  const mEl = document.getElementById(`${prefix}-m`);
  if (hEl) {
    if (!Array.from(hEl.options).some(o => o.value === hh)) {
      const opt = document.createElement('option');
      opt.value = hh;
      opt.textContent = hh;
      hEl.appendChild(opt);
    }
    hEl.value = hh;
  }
  if (mEl) {
    if (!Array.from(mEl.options).some(o => o.value === mm)) {
      const opt = document.createElement('option');
      opt.value = mm;
      opt.textContent = mm;
      mEl.appendChild(opt);
    }
    mEl.value = mm;
  }
  return norm;
}

function syncSesiDurationUI() {
  const f = document.getElementById('form-sesi');
  if (!f) return;
  const sMin = timeToMin(f.Jam_Mulai.value);
  const eMin = timeToMin(f.Jam_Selesai.value);
  const diff = (sMin >= 0 && eMin > sMin) ? (eMin - sMin) : 0;

  const badge = document.getElementById('sesi-duration-label');
  if (badge) {
    badge.textContent = diff > 0 ? `Durasi: ${diff} menit` : 'Jam selesai ≤ jam mulai';
    badge.className = diff > 0
      ? 'text-[11px] font-bold text-slate-500'
      : 'text-[11px] font-bold text-rose-600';
  }

  document.querySelectorAll('[data-dur-preset]').forEach(btn => {
    const val = Number(btn.dataset.durPreset);
    const active = diff === val;
    btn.className = active
      ? 'px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-brand text-white transition'
      : 'px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-600 transition';
  });
}

function onSesiStartTimeChange() {
  const f = document.getElementById('form-sesi');
  const hEl = document.getElementById('sesi-start-h');
  const mEl = document.getElementById('sesi-start-m');
  if (!f || !hEl || !mEl) return;

  const startVal = `${hEl.value}:${mEl.value}`;
  f.Jam_Mulai.value = startVal;

  const dur = Number(window.__sesiDurationMin) > 0 ? Number(window.__sesiDurationMin) : 90;
  const autoEnd = addMinutesToTime(startVal, dur);
  f.Jam_Selesai.value = set24hSelectValue('sesi-end', autoEnd);

  syncSesiDurationUI();
  updateSesiValidationUI();
}

function onSesiEndTimeChange() {
  const f = document.getElementById('form-sesi');
  const hEl = document.getElementById('sesi-end-h');
  const mEl = document.getElementById('sesi-end-m');
  if (!f || !hEl || !mEl) return;

  const endVal = `${hEl.value}:${mEl.value}`;
  f.Jam_Selesai.value = endVal;

  const sMin = timeToMin(f.Jam_Mulai.value);
  const eMin = timeToMin(endVal);
  if (sMin >= 0 && eMin > sMin) {
    window.__sesiDurationMin = eMin - sMin;
  }

  syncSesiDurationUI();
  updateSesiValidationUI();
}

function setSesiDurationPreset(mins) {
  const f = document.getElementById('form-sesi');
  if (!f) return;
  const dur = Math.max(15, Number(mins) || 90);
  window.__sesiDurationMin = dur;
  const autoEnd = addMinutesToTime(f.Jam_Mulai.value, dur);
  f.Jam_Selesai.value = set24hSelectValue('sesi-end', autoEnd);
  syncSesiDurationUI();
  updateSesiValidationUI();
}

function syncHariMingguFromDate(ymd) {
  const f = document.getElementById('form-sesi');
  if (!f || !ymd) return;
  const d = parseYMD(ymd);
  f.Hari.value = getHariName(d);
  f.Minggu_Ke.value = buildWeekObj(getMondayOf(d)).label;
}

function syncSesiPengajarChips(idPengajar) {
  const target = schedIdKey(idPengajar);
  document.querySelectorAll('[data-pgj-chip]').forEach(btn => {
    const active = schedSameId(btn.dataset.pgjChip, target);
    btn.style.boxShadow = active ? '0 0 0 2px #ffffff, 0 0 0 4px #0f172a' : 'none';
    btn.style.transform = active ? 'scale(1.04)' : 'scale(1)';
    btn.style.opacity = (!target || active) ? '1' : '0.68';
  });
}

function pickSesiPengajar(idPengajar) {
  const f = document.getElementById('form-sesi');
  if (!f) return;
  f.ID_Pengajar.value = schedSameId(f.ID_Pengajar.value, idPengajar) ? '' : schedIdKey(idPengajar);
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
      if (!Array.from(f.Kategori.options).some(o => normKey(o.value) === normKey(klp.Program))) {
        const opt = document.createElement('option');
        opt.value = klp.Program;
        opt.textContent = klp.Program;
        f.Kategori.appendChild(opt);
      }
      const matchedOpt = Array.from(f.Kategori.options).find(o => normKey(o.value) === normKey(klp.Program));
      f.Kategori.value = matchedOpt ? matchedOpt.value : klp.Program;
    }
    if (klp.Default_Pengajar && Array.from(f.ID_Pengajar.options).some(o => schedSameId(o.value, klp.Default_Pengajar))) {
      f.ID_Pengajar.value = klp.Default_Pengajar;
      syncSesiPengajarChips(klp.Default_Pengajar);
    }
    if (klp.Default_Ruangan && Array.from(f.ID_Ruangan.options).some(o => schedSameId(o.value, klp.Default_Ruangan))) {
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
    Mapel: (f.Mapel?.value || '').trim(),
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

function getMapelSuggestionList() {
  const fromCore = typeof getAllKnownMapelList === 'function' ? getAllKnownMapelList() : [];
  const defaults = [
    'Matematika', 'Matematika Wajib', 'Matematika Minat',
    'Fisika', 'Kimia', 'Biologi',
    'B. Inggris', 'B. Indonesia',
    'IPA', 'IPAS', 'IPS', 'Ekonomi', 'Geografi', 'Sosiologi', 'Sejarah',
    'TKA', 'UTBK', 'SNBT', 'Calistung'
  ];
  const existing = (STATE.data?.Jadwal_Sesi || []).map(s => String(s.Mapel || '').trim()).filter(Boolean);
  return Array.from(new Set([...fromCore, ...existing, ...defaults])).sort((a, b) => a.localeCompare(b));
}

function openSesiModal(idSesi = '', prefill = null) {
  if (schedIsSesiSyncing(idSesi)) {
    return showToast('Sesi ini sedang disinkronkan ke server (±1-2 detik), tunggu sebentar ya.', 'warning');
  }

  const existing = schedIdKey(idSesi)
    ? (STATE.data?.Jadwal_Sesi || []).find(s => schedSameId(s.ID_Sesi, idSesi))
    : null;
  const curW = getAvailableWeeks().find(w => w.key === STATE.filters.weekKey) || getCurrentWeekObj();
  const programs = getProgramNames().map(p => String(p || '').trim()).filter(Boolean);
  const activeKelompoks = getKelompokList()
    .filter(k => k.Status !== 'Nonaktif' && !schedIsTempId(k.ID_Kelompok))
    .sort((a, b) => compareClassName(a.Nama_Kelompok, b.Nama_Kelompok));

  const initDate = schedNormYmd(existing?.Tanggal || prefill?.Tanggal) || toYMD(new Date());
  const matchedKlp = existing
    ? resolveKelompok(existing)
    : (prefill?.ID_Kelompok ? getKelompokById(prefill.ID_Kelompok) : getKelompokByName(prefill?.Kelas_Kelompok));

  const kelompokOptions = [...activeKelompoks];
  if (matchedKlp && !kelompokOptions.some(k => schedSameId(k.ID_Kelompok, matchedKlp.ID_Kelompok))) {
    kelompokOptions.push(matchedKlp);
  }

  const useCustom = Boolean((existing?.Kelas_Kelompok || prefill?.Kelas_Kelompok) && !matchedKlp);
  const initStart = schedNormalizeHHMM(existing?.Jam_Mulai || prefill?.Jam_Mulai || '14:30', '14:30');
  const initEndRaw = existing?.Jam_Selesai || prefill?.Jam_Selesai || addMinutesToTime(initStart, 90);
  const initEnd = schedNormalizeHHMM(initEndRaw, addMinutesToTime(initStart, 90));

  const initDiff = timeToMin(initEnd) - timeToMin(initStart);
  window.__sesiDurationMin = initDiff > 0 ? initDiff : 90;

  const s = existing ? { ...existing, Tanggal: initDate, Jam_Mulai: initStart, Jam_Selesai: initEnd } : {
    ID_Sesi: '',
    Minggu_Ke: prefill?.Minggu_Ke || buildWeekObj(getMondayOf(parseYMD(initDate))).label || curW.label,
    Tanggal: initDate,
    Hari: prefill?.Hari || getHariName(parseYMD(initDate)),
    Jam_Mulai: initStart,
    Jam_Selesai: initEnd,
    Kategori: matchedKlp?.Program || prefill?.Kategori || '',
    ID_Kelompok: matchedKlp?.ID_Kelompok || '',
    Kelas_Kelompok: matchedKlp?.Nama_Kelompok || prefill?.Kelas_Kelompok || '',
    Mapel: '',
    ID_Pengajar: prefill?.ID_Pengajar || matchedKlp?.Default_Pengajar || '',
    ID_Ruangan: prefill?.ID_Ruangan || matchedKlp?.Default_Ruangan || '',
    Status_Sesi: 'Terjadwal',
    Catatan: ''
  };

  const [startH, startM] = s.Jam_Mulai.split(':');
  const [endH, endM] = s.Jam_Selesai.split(':');

  window.__sesiKeepOpen = false;
  const selectVal = useCustom ? '__CUSTOM__' : (s.ID_Kelompok || '');
  const mapelSuggestions = getMapelSuggestionList();
  const progOptions = Array.from(new Set([...programs, String(s.Kategori || '').trim()].filter(Boolean)));
  const pengajarOptions = (STATE.data?.Pengajar || []).filter(p =>
    !schedIsTempId(p.ID_Pengajar) && (p.Status !== 'Nonaktif' || schedSameId(p.ID_Pengajar, s.ID_Pengajar))
  );
  const ruanganOptions = (STATE.data?.Ruangan || []).filter(r =>
    !schedIsTempId(r.ID_Ruangan) && (r.Status !== 'Nonaktif' || schedSameId(r.ID_Ruangan, s.ID_Ruangan))
  );

  openModal(`
    <div class="p-5 overflow-y-auto space-y-3">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h3 class="text-lg font-bold text-slate-900">${existing ? 'Edit Sesi (Draft)' : 'Tambah Sesi (Draft)'}</h3>
          <p class="text-[11px] text-slate-500">Perubahan langsung tampil — kirim sekaligus lewat tombol Simpan Semua.</p>
        </div>
        <button type="button" onclick="closeModal()" class="text-slate-400 hover:text-slate-600"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>

      <div id="sesi-validation-box"></div>

      <form id="form-sesi" class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
        <input type="hidden" name="ID_Sesi" value="${esc(s.ID_Sesi)}" />
        <input type="hidden" name="Minggu_Ke" value="${esc(s.Minggu_Ke)}" />
        <input type="hidden" name="Kelas_Kelompok" value="${esc(s.Kelas_Kelompok)}" />
        <input type="hidden" name="Jam_Mulai" value="${esc(s.Jam_Mulai)}" />
        <input type="hidden" name="Jam_Selesai" value="${esc(s.Jam_Selesai)}" />

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Tanggal</label>
          <input type="date" name="Tanggal" value="${esc(s.Tanggal)}" onchange="syncHariMingguFromDate(this.value); updateSesiValidationUI()" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Hari</label>
          <input name="Hari" value="${esc(s.Hari)}" readonly class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-600" />
        </div>

        <!-- Pemilih Jam 24 Jam + Otomatis +90 Menit -->
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Jam Mulai (24 Jam)</label>
          <div class="flex items-center gap-1.5">
            <select id="sesi-start-h" onchange="onSesiStartTimeChange()" class="flex-1 px-2.5 py-2 rounded-xl border border-slate-300 font-bold text-center bg-white ring-brand">
              ${build24hHourOptions(startH)}
            </select>
            <span class="font-extrabold text-slate-400">:</span>
            <select id="sesi-start-m" onchange="onSesiStartTimeChange()" class="flex-1 px-2.5 py-2 rounded-xl border border-slate-300 font-bold text-center bg-white ring-brand">
              ${build24hMinuteOptions(startM)}
            </select>
          </div>
        </div>
        <div>
          <div class="flex items-center justify-between gap-1 mb-1">
            <label class="block text-xs font-semibold text-slate-600">Jam Selesai (24 Jam)</label>
            <div class="flex items-center gap-1">
              ${[60, 90, 120].map(m => `<button type="button" data-dur-preset="${m}" onclick="setSesiDurationPreset(${m})" class="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-600">+${m}m</button>`).join('')}
            </div>
          </div>
          <div class="flex items-center gap-1.5">
            <select id="sesi-end-h" onchange="onSesiEndTimeChange()" class="flex-1 px-2.5 py-2 rounded-xl border border-slate-300 font-bold text-center bg-white ring-brand">
              ${build24hHourOptions(endH)}
            </select>
            <span class="font-extrabold text-slate-400">:</span>
            <select id="sesi-end-m" onchange="onSesiEndTimeChange()" class="flex-1 px-2.5 py-2 rounded-xl border border-slate-300 font-bold text-center bg-white ring-brand">
              ${build24hMinuteOptions(endM)}
            </select>
          </div>
          <p id="sesi-duration-label" class="text-[11px] font-bold text-slate-500 mt-1"></p>
        </div>

        <div class="sm:col-span-2">
          <label class="block text-xs font-semibold text-slate-600 mb-1">Kelompok Belajar</label>
          <select name="ID_Kelompok" onchange="handleSesiKelompokChange(this.value)" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            <option value="">-- Pilih Kelompok Belajar --</option>
            ${kelompokOptions.map(k => `<option value="${esc(k.ID_Kelompok)}" ${schedSameId(selectVal, k.ID_Kelompok) ? 'selected' : ''}>${esc(k.Nama_Kelompok)} • ${esc(k.Program)} (${countActiveKelompokMembers(k)} siswa aktif)${k.Status === 'Nonaktif' ? ' [Nonaktif]' : ''}</option>`).join('')}
            <option value="__CUSTOM__" ${selectVal === '__CUSTOM__' ? 'selected' : ''}>+ Nama Kelas Manual / Lainnya</option>
          </select>
        </div>

        <div id="sesi-custom-kelas-wrap" class="sm:col-span-2 ${useCustom ? '' : 'hidden'}">
          <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Kelas Manual</label>
          <input name="Kelas_Kelompok_Custom" value="${esc(useCustom ? s.Kelas_Kelompok : '')}" oninput="document.getElementById('form-sesi').Kelas_Kelompok.value=this.value.trim(); updateSesiValidationUI()" placeholder="Misal: Kelas Trial SD" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Program</label>
          <select name="Kategori" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            <option value="" ${!s.Kategori ? 'selected' : ''}>-- Pilih Program --</option>
            ${progOptions.map(k => `<option value="${esc(k)}" ${normKey(s.Kategori) === normKey(k) ? 'selected' : ''}>${esc(k)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Mapel</label>
          <input name="Mapel" list="mapel-suggestions-list" value="${esc(s.Mapel)}" oninput="updateSesiValidationUI()" required placeholder="Matematika, Fisika, B. Inggris..." class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          <datalist id="mapel-suggestions-list">
            ${mapelSuggestions.map(mp => `<option value="${esc(mp)}"></option>`).join('')}
          </datalist>
        </div>

        <div class="sm:col-span-2">
          <label class="block text-xs font-semibold text-slate-600 mb-1.5">Pilih Cepat Warna Pengajar</label>
          <div class="flex flex-wrap gap-1.5 mb-2">
            ${pengajarOptions.map(p => {
              const bg = p.Warna_Hex || '#cbd5e1';
              return `<button type="button" data-pgj-chip="${esc(p.ID_Pengajar)}" onclick="pickSesiPengajar(this.dataset.pgjChip)"
                class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition"
                style="background:${esc(bg)}; color:${getContrastColor(bg)};">${esc(p.Nama)}</button>`;
            }).join('')}
          </div>
          <select name="ID_Pengajar" onchange="syncSesiPengajarChips(this.value); updateSesiValidationUI()" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand">
            <option value="">-- Tanpa Pengajar --</option>
            ${pengajarOptions.map(p => `<option value="${esc(p.ID_Pengajar)}" ${schedSameId(s.ID_Pengajar, p.ID_Pengajar) ? 'selected' : ''}>${esc(p.Nama)}${p.Status === 'Nonaktif' ? ' [Nonaktif]' : ''}</option>`).join('')}
          </select>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Ruangan</label>
          <select name="ID_Ruangan" onchange="updateSesiValidationUI()" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            <option value="">-- Pilih Ruangan --</option>
            ${ruanganOptions.map(r => `<option value="${esc(r.ID_Ruangan)}" ${schedSameId(s.ID_Ruangan, r.ID_Ruangan) ? 'selected' : ''}>${esc(r.Nama_Ruang)}${r.Kapasitas ? ` (${r.Kapasitas})` : ''}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Status Sesi</label>
          <select name="Status_Sesi" onchange="updateSesiValidationUI()" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            ${['Terjadwal', 'Selesai', 'Kosong / Libur'].map(st => `<option value="${st}" ${s.Status_Sesi === st ? 'selected' : ''}>${st}</option>`).join('')}
          </select>
        </div>

        <div class="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
          ${existing ? `<button type="button" data-sesi-id="${esc(s.ID_Sesi)}" onclick="deleteSesi(this.dataset.sesiId)" class="px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold">Hapus</button>` : '<span></span>'}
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
  syncSesiDurationUI();
  updateSesiValidationUI();

  document.getElementById('form-sesi').onsubmit = (e) => {
    e.preventDefault();
    const keepOpen = window.__sesiKeepOpen;
    window.__sesiKeepOpen = false;

    const fd = Object.fromEntries(new FormData(e.target).entries());
    fd.Tanggal = schedNormYmd(fd.Tanggal);
    if (!fd.Tanggal) {
      return showToast('Pilih tanggal sesi terlebih dahulu.', 'warning');
    }

    fd.Jam_Mulai = schedNormalizeHHMM(fd.Jam_Mulai, '14:30');
    fd.Jam_Selesai = schedNormalizeHHMM(fd.Jam_Selesai, addMinutesToTime(fd.Jam_Mulai, 90));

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
    fd.Mapel = String(fd.Mapel || '').trim();

    if (!fd.Kelas_Kelompok) {
      return showToast('Pilih kelompok belajar atau isi nama kelas manual.', 'warning');
    }
    if (!fd.Kategori) {
      return showToast('Pilih program terlebih dahulu.', 'warning');
    }
    if (!fd.Mapel) {
      return showToast('Isi nama mapel terlebih dahulu.', 'warning');
    }
    if (timeToMin(fd.Jam_Selesai) <= timeToMin(fd.Jam_Mulai)) {
      return showToast('Jam selesai harus lebih besar dari jam mulai.', 'warning');
    }

    const usedDur = Math.max(30, timeToMin(fd.Jam_Selesai) - timeToMin(fd.Jam_Mulai));
    saveSesiToDraft(fd, existing);
    renderCurrentTab();

    if (keepOpen) {
      const rawNextEnd = addMinutesToTime(fd.Jam_Selesai, usedDur || 90);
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
      const onJadwalOrAbsen = STATE.currentTab === 'jadwal' || STATE.currentTab === 'absensi';
      const movedWeek = STATE.currentTab === 'jadwal' && targetWeek.key !== STATE.filters.weekKey;
      showToast(
        movedWeek
          ? `Masuk draft di minggu ${targetWeek.label}! Klik Simpan Semua jika selesai.`
          : (onJadwalOrAbsen
              ? 'Masuk draft jadwal! Klik Simpan Semua di banner kuning.'
              : 'Masuk draft! Buka menu Jadwal & klik Simpan Semua.'),
        'info'
      );
    }
  };
}

function deleteSesi(id) {
  const key = schedIdKey(id);
  if (!key) return;
  if (schedIsSesiSyncing(key)) {
    return showToast('Sesi ini sedang disinkronkan (±1-2 detik), coba sebentar lagi.', 'warning');
  }
  const absCount = (STATE.data?.Absensi || []).filter(a => schedSameId(a.ID_Sesi, key)).length;
  const warnExtra = absCount > 0
    ? ` Perhatian: sesi ini sudah memiliki ${absCount} data absensi tersimpan!`
    : '';

  openConfirmModal(
    'Hapus Sesi?',
    `Sesi akan dihapus dari draft (baru benar-benar terhapus di server saat klik Simpan Semua).${warnExtra}`,
    () => {
      ensureJadwalDraftSnapshot();
      const d = STATE.draftJadwal;
      STATE.data.Jadwal_Sesi = (STATE.data.Jadwal_Sesi || []).filter(s => !schedSameId(s.ID_Sesi, key));
      if (d.createdIds.some(x => schedSameId(x, key))) {
        d.createdIds = d.createdIds.filter(x => !schedSameId(x, key));
      } else {
        d.updatedIds = d.updatedIds.filter(x => !schedSameId(x, key));
        if (!d.deletedIds.some(x => schedSameId(x, key))) d.deletedIds.push(key);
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
  const srcW = weeks.find(w => w.key === STATE.filters.weekKey) || getCurrentWeekObj();
  const futureWeeks = [...weeks]
    .filter(w => w.startDate > srcW.startDate)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const defaultDstKey = futureWeeks[0]?.key || weeks.find(w => w.key !== srcW.key)?.key || '';

  openModal(`
    <div class="p-6 space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">Duplikat Jadwal Antar Minggu</h3>
        <button type="button" onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-dup" class="space-y-3 text-sm">
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Dari Minggu</label>
          <select name="srcKey" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
            ${weeks.map(w => `<option value="${esc(w.key)}" ${w.key === srcW.key ? 'selected' : ''}>${esc(w.label)}</option>`).join('')}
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
    const sW = weeks.find(w => w.key === fd.srcKey);
    const dW = weeks.find(w => w.key === fd.dstKey);
    if (!sW || !dW) return showToast('Rentang minggu tidak valid.', 'error');

    const srcRows = (STATE.data?.Jadwal_Sesi || []).filter(s => {
      const tgl = schedNormYmd(s.Tanggal);
      return Boolean(tgl) && tgl >= sW.startDate && tgl <= sW.endDate &&
        (!fd.skipLibur || s.Status_Sesi !== 'Kosong / Libur');
    });
    if (!srcRows.length) return showToast('Tidak ada sesi di minggu sumber.', 'warning');

    ensureJadwalDraftSnapshot();
    if (!Array.isArray(STATE.data.Jadwal_Sesi)) STATE.data.Jadwal_Sesi = [];

    srcRows.forEach(s => {
      const tempId = generateDraftSesiId();
      const hari = HARI_LIST.includes(s.Hari) ? s.Hari : getHariName(parseYMD(s.Tanggal));
      const resolvedKlp = resolveKelompok(s);
      STATE.data.Jadwal_Sesi.push({
        ...s,
        ID_Sesi: tempId,
        ID_Kelompok: resolvedKlp ? resolvedKlp.ID_Kelompok : (s.ID_Kelompok || ''),
        Kelas_Kelompok: resolvedKlp ? resolvedKlp.Nama_Kelompok : s.Kelas_Kelompok,
        Minggu_Ke: dW.label,
        Hari: hari,
        Tanggal: dW.datesByHari[hari] || dW.startDate,
        Status_Sesi: 'Terjadwal'
      });
      STATE.draftJadwal.createdIds.push(tempId);
    });

    STATE.filters.weekKey = dW.key;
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
        <button type="button" onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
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
                <p class="font-extrabold text-slate-900">${esc(sesi.Hari)}, ${esc(formatShortDate(sesi.Tanggal))} (${esc(schedFormatTimeRange(sesi.Jam_Mulai, sesi.Jam_Selesai))}) — ${esc(sesi.Kelas_Kelompok)} • ${esc(sesi.Mapel)}</p>
                ${val.errors.map(e => `<p class="text-rose-700 font-semibold">• ${esc(e)}</p>`).join('')}
                ${val.warnings.map(w => `<p class="text-amber-800 font-semibold">• ${esc(w)}</p>`).join('')}
              </div>
              <button type="button" data-sesi-id="${esc(sesi.ID_Sesi)}" onclick="openSesiModal(this.dataset.sesiId)" class="px-2.5 py-1.5 rounded-lg bg-white border border-black/10 text-[11px] font-bold shrink-0">Perbaiki</button>
            </div>
          `).join('')}
        </div>
      `}
      <div class="flex justify-end pt-2 border-t border-slate-100">
        <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">Tutup</button>
      </div>
    </div>
  `, 'max-w-xl');
}

/**
 * =========================================================================
 * 5. EXPORT JADWAL & DAFTAR SISWA (PNG, PDF & SALIN WA)
 * =========================================================================
 */
function buildExportHeaderHTML(title, curW, filterInfo = '') {
  const nama = STATE.data?.Setting?.Nama_Bimbel || 'BIMBEL PLATINUM';
  const ta = STATE.data?.Setting?.Tahun_Ajaran || '';
  const themeColor = STATE.data?.Setting?.Theme_Color || '#1d4ed8';

  return `
    <div style="display:flex; align-items:center; justify-content:space-between; border-bottom:3px solid ${esc(themeColor)}; padding-bottom:12px; margin-bottom:14px; gap:12px;">
      <div style="display:flex; align-items:center; gap:12px;">
        ${renderLogoHTML('w-12 h-12', 'rounded-xl')}
        <div>
          <div style="font-size:20px; font-weight:800; line-height:1.2; color:#0f172a;">${esc(nama)}</div>
          <div style="font-size:12px; color:#475569; font-weight:600; line-height:1.3;">${esc(title)} — ${esc(curW.label)} ${ta ? `• ${esc(ta)}` : ''}</div>
          ${filterInfo ? `<div style="font-size:11px; color:${esc(themeColor)}; font-weight:700; margin-top:2px; line-height:1.25;">${esc(filterInfo)}</div>` : ''}
        </div>
      </div>
      <div style="text-align:right; font-size:11px; color:#64748b; white-space:nowrap;">Dicetak: ${esc(formatFullDate(toYMD(new Date())))}</div>
    </div>
  `;
}

function buildExportFilterInfo() {
  const pgjList = STATE.data?.Pengajar || [];
  const activePgjFilter = STATE.filters.pengajar ? pgjList.find(p => schedSameId(p.ID_Pengajar, STATE.filters.pengajar))?.Nama : '';
  return [
    STATE.filters.kategori ? `Program: ${STATE.filters.kategori}` : '',
    activePgjFilter ? `Pengajar: ${activePgjFilter}` : ''
  ].filter(Boolean).join(' • ');
}

function buildExportScheduleHTML(curW, sessions, { includeRoster = false } = {}) {
  const pgjList = getScheduleDisplayTeachers(sessions);
  const filterInfo = buildExportFilterInfo();

  const legend = pgjList.map(p => {
    const bg = p.Warna_Hex || '#cbd5e1';
    return `<span style="display:inline-block; padding:4px 10px; border-radius:999px; font-size:11px; font-weight:700; line-height:1.15; vertical-align:middle; margin:2px 4px 2px 0; border:1px solid rgba(0,0,0,0.12); background:${esc(bg)}; color:${getContrastColor(bg)};">${esc(p.Nama)}</span>`;
  }).join('');

  return `
    <div style="font-family:'Plus Jakarta Sans','Inter',sans-serif; color:#0f172a; background:#ffffff;">
      ${buildExportHeaderHTML('Jadwal KBM', curW, filterInfo)}
      ${buildScheduleTableHTML(curW, sessions, { readOnly: true, forExport: true })}
      ${legend ? `<div style="margin-top:12px; padding-top:10px; border-top:1px solid #e2e8f0; line-height:1.8;"><span style="font-size:11px; font-weight:700; color:#475569; margin-right:6px; vertical-align:middle;">Warna Pengajar:</span>${legend}</div>` : ''}
      ${includeRoster ? buildScheduleStudentRosterHTML(curW, sessions, { forExport: true, showEditBtn: false }) : ''}
    </div>
  `;
}

function buildExportRosterOnlyHTML(curW, sessions) {
  const filterInfo = buildExportFilterInfo();
  return `
    <div style="font-family:'Plus Jakarta Sans','Inter',sans-serif; color:#0f172a; background:#ffffff;">
      ${buildExportHeaderHTML('Daftar Siswa per Kelompok', curW, filterInfo)}
      ${buildScheduleStudentRosterHTML(curW, sessions, { forExport: true, showEditBtn: false })}
    </div>
  `;
}

async function exportSchedulePNG() {
  const { curW, filtered } = getFilteredWeekSessions();
  if (!filtered.length) return showToast('Tidak ada jadwal pada filter minggu ini untuk diexport.', 'warning');
  const includeRoster = STATE.filters.exportIncludeRoster !== false && !STATE.isPublicMode;
  try {
    showLoading(true, 'Menyiapkan gambar jadwal...');
    const canvas = await renderOffscreenToCanvas(buildExportScheduleHTML(curW, filtered, { includeRoster }), 1320);
    schedDownloadDataUrl(canvas.toDataURL('image/png'), `Jadwal_${schedSanitizeFilename(curW.key, 'Minggu')}.png`);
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
  const includeRoster = STATE.filters.exportIncludeRoster !== false && !STATE.isPublicMode;
  try {
    showLoading(true, 'Menyiapkan PDF jadwal...');
    const canvas = await renderOffscreenToCanvas(buildExportScheduleHTML(curW, filtered, { includeRoster }), 1320);
    exportCanvasToPDF(canvas, `Jadwal_${schedSanitizeFilename(curW.key, 'Minggu')}.pdf`, { orientation: 'landscape', margin: 8 });
    showToast('PDF jadwal berhasil diunduh!');
  } catch (e) {
    showToast('Gagal export PDF: ' + e.message, 'error');
  } finally {
    showLoading(false);
  }
}

async function exportRosterPNG() {
  const { curW, filtered } = getFilteredWeekSessions();
  if (!filtered.length) return showToast('Tidak ada kelompok pada filter minggu ini.', 'warning');
  try {
    showLoading(true, 'Menyiapkan gambar daftar siswa...');
    const canvas = await renderOffscreenToCanvas(buildExportRosterOnlyHTML(curW, filtered), 1240);
    schedDownloadDataUrl(canvas.toDataURL('image/png'), `Daftar_Siswa_${schedSanitizeFilename(curW.key, 'Minggu')}.png`);
    showToast('Gambar PNG daftar siswa berhasil diunduh!');
  } catch (e) {
    showToast('Gagal export PNG: ' + e.message, 'error');
  } finally {
    showLoading(false);
  }
}

async function exportRosterPDF() {
  const { curW, filtered } = getFilteredWeekSessions();
  if (!filtered.length) return showToast('Tidak ada kelompok pada filter minggu ini.', 'warning');
  try {
    showLoading(true, 'Menyiapkan PDF daftar siswa...');
    const canvas = await renderOffscreenToCanvas(buildExportRosterOnlyHTML(curW, filtered), 1240);
    exportCanvasToPDF(canvas, `Daftar_Siswa_${schedSanitizeFilename(curW.key, 'Minggu')}.pdf`, { orientation: 'landscape', margin: 8 });
    showToast('PDF daftar siswa berhasil diunduh!');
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
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[schedIdKey(p.ID_Pengajar)] = p.Nama; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[schedIdKey(r.ID_Ruangan)] = r.Nama_Ruang; });
  const filterInfo = buildExportFilterInfo();
  const visibleDays = schedGetVisibleDays();

  const lines = [`*JADWAL ${nama.toUpperCase()}*`, `${curW.label}${filterInfo ? ` (${filterInfo})` : ''}`, ''];
  let addedCount = 0;
  visibleDays.forEach(h => {
    const ymd = curW.datesByHari[h];
    const list = filtered
      .filter(s => sessionMatchesDay(s, ymd, h))
      .sort((a, b) => String(a.Jam_Mulai || '').localeCompare(String(b.Jam_Mulai || '')));
    if (!list.length) return;
    lines.push(`*${h}, ${formatShortDate(ymd)}*`);
    list.forEach(s => {
      addedCount++;
      const pgj = pgjMap[schedIdKey(s.ID_Pengajar)] ? ` — ${pgjMap[schedIdKey(s.ID_Pengajar)]}` : '';
      const rng = rngMap[schedIdKey(s.ID_Ruangan)] ? ` (${rngMap[schedIdKey(s.ID_Ruangan)]})` : '';
      const lib = s.Status_Sesi === 'Kosong / Libur' ? ' [LIBUR]' : '';
      lines.push(`• ${schedFormatTimeRange(s.Jam_Mulai, s.Jam_Selesai)} | *${s.Kelas_Kelompok}* (${s.Mapel})${pgj}${rng}${lib}`);
    });
    lines.push('');
  });

  if (addedCount === 0) {
    return showToast('Tidak ada sesi pada hari yang sedang ditampilkan.', 'warning');
  }
  copyText(lines.join('\n').trim(), 'Teks jadwal WhatsApp berhasil disalin!');
}

/**
 * =========================================================================
 * 6. ABSENSI & JURNAL (ABSENSI PINTAR PER MAPEL + KOREKSI CEPAT ADMIN)
 * =========================================================================
 */
function renderAbsensiHTML() {
  const isAdmin = STATE.user?.Role === 'Admin';
  const weeks = getAvailableWeeks();
  if (!weeks.some(w => w.key === STATE.filters.absenWeekKey)) {
    STATE.filters.absenWeekKey = getCurrentWeekObj().key;
  }
  const curW = weeks.find(w => w.key === STATE.filters.absenWeekKey) || getCurrentWeekObj();
  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[schedIdKey(p.ID_Pengajar)] = p; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[schedIdKey(r.ID_Ruangan)] = r; });

  const absBySesi = {};
  (STATE.data?.Absensi || []).forEach(a => {
    const k = schedIdKey(a.ID_Sesi);
    if (!absBySesi[k]) absBySesi[k] = [];
    absBySesi[k].push(a);
  });

  const weekAll = getWeekAllSessions(curW)
    .sort((a, b) => (schedNormYmd(a.Tanggal) + ' ' + String(a.Jam_Mulai || '')).localeCompare(schedNormYmd(b.Tanggal) + ' ' + String(b.Jam_Mulai || '')));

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

    ${buildDraftStickyBannerHTML()}

    ${list.length === 0 ? `
      <div class="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-400">
        Tidak ada sesi pada filter minggu/status ini.
      </div>
    ` : `
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        ${list.map(s => {
          const pgj = pgjMap[schedIdKey(s.ID_Pengajar)];
          const rng = rngMap[schedIdKey(s.ID_Ruangan)];
          const isLibur = s.Status_Sesi === 'Kosong / Libur';
          const isDone = s.Status_Sesi === 'Selesai';
          const isDraft = isSesiDraft(s.ID_Sesi);
          const isNewDraft = schedIsSesiDraftId(s.ID_Sesi);
          const isSyncing = schedIsSesiSyncing(s.ID_Sesi) || schedIsAbsenSyncing(s.ID_Sesi);
          const bg = isLibur ? '#cbd5e1' : (pgj?.Warna_Hex || '#94a3b8');

          const savedAbs = absBySesi[schedIdKey(s.ID_Sesi)] || [];
          const hadirCount = savedAbs.filter(a => a.Status_Absen === 'Hadir').length;
          const split = splitSessionMembersByMapel(s);
          const memberLabel = split.skipped.length > 0
            ? `${split.matched.length} siswa sesuai mapel (+${split.skipped.length} lain)`
            : `${split.matched.length} anggota aktif`;
          const jurnal = savedAbs.find(a => a.Jurnal_Materi)?.Jurnal_Materi || '';

          return `
            <div class="bg-white rounded-2xl border ${isDraft ? 'border-dashed border-amber-400' : 'border-slate-200'} p-4 shadow-xs flex flex-col justify-between gap-3">
              <div class="flex items-start gap-3">
                <div class="w-1.5 h-12 rounded-full shrink-0" style="background:${esc(bg)}"></div>
                <div class="min-w-0 flex-1 space-y-1">
                  <div class="flex items-start justify-between gap-2">
                    <p class="text-sm font-extrabold text-slate-900 truncate ${isLibur ? 'line-through opacity-60' : ''}">${esc(s.Kelas_Kelompok)} • ${esc(s.Mapel)}</p>
                    <span class="px-2 py-0.5 rounded-lg text-[10px] font-bold shrink-0 ${isSyncing ? 'bg-sky-50 text-sky-700 border border-sky-200' : (isLibur ? 'bg-slate-200 text-slate-600' : (isDone ? 'bg-emerald-50 text-emerald-700' : (isDraft ? 'bg-amber-100 text-amber-800' : 'bg-brand-soft text-brand')))}">
                      ${isSyncing ? 'Menyinkronkan...' : (isDraft ? '• Draft' : esc(s.Status_Sesi || 'Terjadwal'))}
                    </span>
                  </div>
                  <p class="text-xs text-slate-500 font-semibold">${esc(s.Hari)}, ${esc(formatShortDate(s.Tanggal))} • ${esc(schedFormatTimeRange(s.Jam_Mulai, s.Jam_Selesai))}</p>
                  <p class="text-[11px] text-slate-500 truncate">${pgj ? esc(pgj.Nama) : 'Tanpa pengajar'}${rng ? ` • ${esc(rng.Nama_Ruang)}` : ''} • ${isDone ? `${hadirCount}/${savedAbs.length} hadir` : (savedAbs.length > 0 ? `${hadirCount}/${savedAbs.length} hadir (tersimpan)` : memberLabel)}</p>
                  ${jurnal ? `<p class="text-[11px] text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-100 line-clamp-2">“${esc(jurnal)}”</p>` : ''}
                </div>
              </div>
              <div class="flex items-center gap-2">
                ${isAdmin && !isSyncing ? `
                  <button type="button" data-sesi-id="${esc(s.ID_Sesi)}" onclick="openSesiModal(this.dataset.sesiId)" title="Koreksi jam, pengajar, mapel, atau status sesi" class="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold shrink-0 flex items-center gap-1">
                    <i data-lucide="pencil" class="w-3.5 h-3.5"></i> Edit Sesi
                  </button>
                ` : ''}
                <div class="flex-1">
                  ${isLibur ? `<div class="w-full py-2 text-center text-xs text-slate-400 font-semibold bg-slate-50 rounded-xl">Sesi Libur</div>`
                    : (isNewDraft ? `<button type="button" onclick="saveAllJadwalDraft()" class="w-full py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold">Simpan Draft Dulu</button>`
                    : `<button type="button" data-sesi-id="${esc(s.ID_Sesi)}" onclick="openAbsensiModal(this.dataset.sesiId)" class="w-full py-2 rounded-xl text-xs font-bold ${isDone ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-brand hover-brand text-white'}">
                        ${isDone ? 'Edit Absensi & Jurnal' : 'Isi Absensi & Jurnal'}
                      </button>`)}
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;
}

function isKelompokPaketAktif(klp) {
  return Boolean(
    klp &&
    klp.Status !== 'Nonaktif' &&
    klp.Skema_Biaya_Kelompok === 'Paket Bulanan' &&
    Number(klp.Tarif_Kelompok || 0) > 0
  );
}

function estimateMuridBillingLabel(murid, klp, tipePeserta = 'Tetap') {
  if (STATE.user?.Role !== 'Admin') return '';
  const tipe = schedNormalizeTipePeserta(tipePeserta, true);
  if (isKelompokPaketAktif(klp) && tipe !== 'Sisipan') return 'Paket Kelompok';
  if (klp && klp.Skema_Biaya_Kelompok === 'Per Pertemuan' && Number(klp.Tarif_Kelompok || 0) > 0) {
    return `${formatRp(klp.Tarif_Kelompok)}/sesi (Klp)`;
  }
  if (murid?.Skema_Biaya === 'Paket Bulanan') return 'Paket Bulanan';
  return `${formatRp(murid?.Tarif_Default || 0)}/sesi`;
}

function estimateOptimisticNominalTagihan(murid, klp, statusAbsen, tipePeserta = 'Tetap') {
  if (STATE.user?.Role !== 'Admin') return 0;
  if (!BILLABLE_STATUSES.includes(statusAbsen)) return 0;
  const tipe = schedNormalizeTipePeserta(tipePeserta, true);
  if (isKelompokPaketAktif(klp) && tipe !== 'Sisipan') return 0;
  if (klp && klp.Skema_Biaya_Kelompok === 'Per Pertemuan' && Number(klp.Tarif_Kelompok || 0) > 0) {
    return Number(klp.Tarif_Kelompok);
  }
  if (murid?.Skema_Biaya === 'Paket Bulanan') return 0;
  return Number(murid?.Tarif_Default || 0);
}

function getAbsenButtonClass(opt, active) {
  if (!active) return 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100';
  if (opt === 'Hadir') return 'bg-emerald-600 text-white border-emerald-600';
  if (opt === 'Alpa') return 'bg-rose-600 text-white border-rose-600';
  if (opt === 'Izin') return 'bg-amber-500 text-white border-amber-500';
  return 'bg-sky-600 text-white border-sky-600';
}

function formatAbsenSummaryText(items) {
  const h = items.filter(it => it.Status_Absen === 'Hadir').length;
  const iz = items.filter(it => it.Status_Absen === 'Izin').length;
  const ip = items.filter(it => it.Status_Absen === 'Izin (Pengganti)').length;
  const al = items.filter(it => it.Status_Absen === 'Alpa').length;
  return `Hadir: ${h} • Izin: ${iz} • Pengganti: ${ip} • Alpa: ${al}`;
}

function openAbsensiModal(idSesi) {
  const sesiKey = schedIdKey(idSesi);
  if (!sesiKey) return;
  if (schedIsSesiSyncing(sesiKey) || schedIsAbsenSyncing(sesiKey)) {
    return showToast('Data sesi/absensi masih disinkronkan (±1-2 detik), coba sebentar lagi.', 'warning');
  }
  if (schedIsSesiDraftId(sesiKey)) {
    return showToast('Simpan Semua draft jadwal terlebih dahulu sebelum mengisi absensi sesi baru ini.', 'warning');
  }
  const sesi = (STATE.data?.Jadwal_Sesi || []).find(s => schedSameId(s.ID_Sesi, sesiKey));
  if (!sesi) return;

  const klp = resolveKelompok(sesi);
  const existingAbs = (STATE.data?.Absensi || []).filter(a => schedSameId(a.ID_Sesi, sesiKey));
  const absByMurid = {};
  existingAbs.forEach(a => { absByMurid[schedIdKey(a.ID_Murid)] = a; });

  const split = splitSessionMembersByMapel(sesi, klp);
  const permMatchedIds = new Set(split.matched.map(x => schedIdKey(x.murid.ID_Murid)));
  const permAllIds = new Set(split.all.map(m => schedIdKey(m.ID_Murid)));
  const muridMap = {};
  (STATE.data?.Murid || []).forEach(m => { muridMap[schedIdKey(m.ID_Murid)] = m; });

  // Peserta utama: anggota kelompok aktif yang sesuai mapel sesi ini
  const items = split.matched.map(({ murid, mapelSpec }) => {
    const mKey = schedIdKey(murid.ID_Murid);
    const savedTipe = absByMurid[mKey]?.Tipe_Peserta;
    return {
      ID_Murid: mKey,
      Status_Absen: absByMurid[mKey]?.Status_Absen || 'Hadir',
      Tipe_Peserta: schedNormalizeTipePeserta(savedTipe, true),
      badgeLabel: savedTipe === 'Sisipan' ? 'Sisipan' : '',
      isPermanent: true,
      mapelSpec
    };
  });

  // Sertakan siswa yang pernah tersimpan di sesi ini agar riwayat tidak pernah hilang
  existingAbs.forEach(a => {
    const mKey = schedIdKey(a.ID_Murid);
    if (mKey && !permMatchedIds.has(mKey) && muridMap[mKey]) {
      const isPerm = permAllIds.has(mKey);
      const normTipe = schedNormalizeTipePeserta(a.Tipe_Peserta, isPerm);
      const mpInfo = schedGetStudentMapelInfo(klp, muridMap[mKey]);
      items.push({
        ID_Murid: mKey,
        Status_Absen: a.Status_Absen || 'Hadir',
        Tipe_Peserta: normTipe,
        badgeLabel: normTipe === 'Sisipan' ? 'Sisipan / Gabung' : '',
        isPermanent: isPerm,
        mapelSpec: mpInfo.mapelStr
      });
    }
  });

  const includedSet = new Set(items.map(it => schedIdKey(it.ID_Murid)));
  const skippedByMapel = split.skipped
    .filter(x => !includedSet.has(schedIdKey(x.murid.ID_Murid)))
    .map(x => ({ ID_Murid: schedIdKey(x.murid.ID_Murid), nama: x.murid.Nama, mapelSpec: x.mapelSpec }));

  window.__absenModalState = {
    sesi,
    klp,
    items,
    skippedByMapel,
    jurnal: existingAbs.find(a => a.Jurnal_Materi)?.Jurnal_Materi || ''
  };

  renderAbsensiModalBody();
}

function renderAbsensiModalBody({ clearTrialDraft = false } = {}) {
  const st = window.__absenModalState;
  if (!st) return;

  const prevListScroll = document.getElementById('absen-items-scroll')?.scrollTop || 0;
  const prevOuterScroll = document.getElementById('absen-modal-outer')?.scrollTop || 0;
  const prevTrialText = clearTrialDraft ? '' : (document.getElementById('absen-trial-name')?.value || '');
  const prevGuestVal = document.getElementById('absen-guest-select')?.value || '';

  const { sesi, klp, items, skippedByMapel, jurnal } = st;
  const isAdmin = STATE.user?.Role === 'Admin';
  const canQuickAddTrial = isAdmin || Boolean(klp);
  const muridMap = {};
  (STATE.data?.Murid || []).forEach(m => { muridMap[schedIdKey(m.ID_Murid)] = m; });
  const includedIds = new Set(items.map(it => schedIdKey(it.ID_Murid)));
  const otherMurids = (STATE.data?.Murid || [])
    .filter(m => schedIsMuridAktif(m) && !schedIsTempId(m.ID_Murid) && !includedIds.has(schedIdKey(m.ID_Murid)))
    .sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));

  const klpFeeInfo = (isAdmin && klp)
    ? (isKelompokPaketAktif(klp)
        ? `Biaya Kelompok: Paket Bulanan (${formatRp(klp.Tarif_Kelompok)}) — anggota tetap Rp0/sesi`
        : (klp.Skema_Biaya_Kelompok === 'Per Pertemuan' && Number(klp.Tarif_Kelompok) > 0
            ? `Biaya Kelompok: ${formatRp(klp.Tarif_Kelompok)} / pertemuan`
            : 'Biaya: Mengikuti Tarif Default masing-masing murid'))
    : '';

  openModal(`
    <div id="absen-modal-outer" class="p-5 overflow-y-auto space-y-4">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <h3 class="text-lg font-extrabold text-slate-900">Absensi — ${esc(sesi.Kelas_Kelompok)}</h3>
          <p class="text-xs text-slate-500 font-semibold">${esc(sesi.Mapel)} • ${esc(sesi.Hari)}, ${esc(formatFullDate(sesi.Tanggal))} (${esc(schedFormatTimeRange(sesi.Jam_Mulai, sesi.Jam_Selesai))})</p>
          ${klpFeeInfo ? `<p class="text-[11px] text-emerald-700 font-bold mt-1">${esc(klpFeeInfo)}</p>` : ''}
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          ${isAdmin ? `
            <button type="button" data-sesi-id="${esc(sesi.ID_Sesi)}" onclick="window.__absenModalState=null; openSesiModal(this.dataset.sesiId)" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1">
              <i data-lucide="pencil" class="w-3 h-3"></i> Koreksi Sesi
            </button>
          ` : ''}
          <button type="button" onclick="window.__absenModalState=null; closeModal()" class="text-slate-400 hover:text-slate-600 p-1"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span class="text-xs font-bold text-slate-700">Daftar Peserta (${items.length} siswa)</span>
          <span id="absen-live-summary" class="block text-[11px] font-semibold text-slate-500">${esc(formatAbsenSummaryText(items))}</span>
        </div>
        <button type="button" onclick="setAllAbsenHadir()" class="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
          Tandai Semua Hadir
        </button>
      </div>

      <div id="absen-items-scroll" class="space-y-2 max-h-[42vh] overflow-y-auto pr-1">
        ${items.length === 0 ? `
          <div class="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-400">
            Belum ada peserta untuk mapel <b>${esc(sesi.Mapel)}</b> di sesi ini. Cek daftar siswa mapel lain di bawah atau tambahkan murid Gabung/Titip.
          </div>
        ` : items.map((it, idx) => {
          const m = muridMap[schedIdKey(it.ID_Murid)];
          const nm = m ? m.Nama : it.ID_Murid;
          const billingLbl = m ? estimateMuridBillingLabel(m, klp, it.Tipe_Peserta) : '';
          const badge = it.badgeLabel || (it.Tipe_Peserta === 'Sisipan' ? 'Sisipan / Gabung' : '');
          const nonAktifNote = m && !schedIsMuridAktif(m) ? normalizeMuridStatus(m.Status) : '';
          return `
            <div class="p-3 rounded-xl border border-slate-200 bg-white space-y-2">
              <div class="flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-xs sm:text-sm font-bold text-slate-900 truncate">
                    ${esc(nm)}
                    ${it.mapelSpec ? `<span class="ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">${esc(it.mapelSpec)}</span>` : ''}
                    ${badge ? `<span class="ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">${esc(badge)}</span>` : ''}
                    ${nonAktifNote ? `<span class="ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">${esc(nonAktifNote)}</span>` : ''}
                  </p>
                  ${billingLbl ? `<p class="text-[10px] text-slate-500 font-semibold">${esc(billingLbl)}</p>` : ''}
                </div>
                <button type="button" onclick="removeAbsenItem(${idx})" class="text-[11px] font-bold text-rose-600 hover:underline shrink-0" title="Keluarkan dari daftar absen sesi ini">
                  ${it.isPermanent ? 'Lewati' : 'Hapus'}
                </button>
              </div>
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                ${ABSEN_OPTIONS.map(opt => {
                  const active = it.Status_Absen === opt;
                  return `<button type="button" data-absen-btn-idx="${idx}" data-absen-opt="${esc(opt)}" onclick="setAbsenStatus(${idx}, this.dataset.absenOpt)" class="px-2 py-1.5 rounded-lg border text-[11px] font-bold transition ${getAbsenButtonClass(opt, active)}">${esc(opt)}</button>`;
                }).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>

      ${skippedByMapel && skippedByMapel.length > 0 ? `
        <div class="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
          <p class="text-[11px] font-bold text-amber-900">
            ${skippedByMapel.length} anggota kelompok tidak dijadwalkan untuk mapel <b>${esc(sesi.Mapel)}</b>:
          </p>
          <div class="flex flex-wrap gap-1.5">
            ${skippedByMapel.map((sk, sIdx) => `
              <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-[11px] text-slate-700 font-semibold">
                <span>${esc(sk.nama)} <span class="text-indigo-600">(${esc(sk.mapelSpec)})</span></span>
                <button type="button" onclick="includeSkippedMemberToAbsen(${sIdx})" class="px-1.5 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 text-[10px] font-extrabold">+ Masukkan</button>
              </span>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <!-- Tambah Peserta Gabung/Titip atau Murid Baru/Trial -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
          <p class="text-[11px] font-bold text-slate-700">+ Murid Sisipan / Gabung (dari Data Murid)</p>
          <div class="flex gap-1.5">
            <select id="absen-guest-select" class="min-w-0 flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white">
              <option value="">-- Pilih Murid --</option>
              ${otherMurids.map(m => `<option value="${esc(m.ID_Murid)}" ${schedSameId(m.ID_Murid, prevGuestVal) ? 'selected' : ''}>${esc(m.Nama)} (${esc(m.Kelas_Kelompok || '-')})</option>`).join('')}
            </select>
            <button type="button" onclick="addGuestToAbsen()" class="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold shrink-0">Tambah</button>
          </div>
        </div>

        <div class="p-3 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-1.5">
          <p class="text-[11px] font-bold text-indigo-800">+ Murid Baru / Trial (otomatis masuk Data Murid)</p>
          ${canQuickAddTrial ? `
            <div class="flex gap-1.5">
              <input id="absen-trial-name" value="${esc(prevTrialText)}" onkeydown="if(event.key==='Enter'){event.preventDefault();quickAddTrialToAbsen();}" placeholder="Nama lengkap murid..." class="min-w-0 flex-1 px-2.5 py-1.5 rounded-lg border border-indigo-300 text-xs bg-white" />
              <button type="button" id="btn-add-trial" onclick="quickAddTrialToAbsen()" class="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold shrink-0 disabled:opacity-60">+ Baru</button>
            </div>
          ` : `
            <p class="text-[11px] text-slate-500">Hubungi Admin untuk menambah murid baru pada kelas manual tanpa kelompok.</p>
          `}
        </div>
      </div>

      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Jurnal Materi / Catatan Mengajar</label>
        <textarea id="absen-jurnal-input" rows="2" oninput="if(window.__absenModalState) window.__absenModalState.jurnal=this.value"
          placeholder="Materi yang dibahas, PR, atau catatan perkembangan siswa..."
          class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm ring-brand">${esc(jurnal)}</textarea>
      </div>

      <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
        <button type="button" onclick="window.__absenModalState=null; closeModal()" class="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
        <button type="button" id="btn-submit-absensi" onclick="submitAbsensiBatch()" class="px-5 py-2.5 rounded-xl bg-brand hover-brand text-white text-xs font-bold shadow-xs disabled:opacity-60">Simpan Absensi</button>
      </div>
    </div>
  `, 'max-w-2xl');

  const listEl = document.getElementById('absen-items-scroll');
  if (listEl && prevListScroll > 0) listEl.scrollTop = prevListScroll;
  const outerEl = document.getElementById('absen-modal-outer');
  if (outerEl && prevOuterScroll > 0) outerEl.scrollTop = prevOuterScroll;
}

function updateAbsenRowUI(idx) {
  const st = window.__absenModalState;
  const item = st?.items[idx];
  if (!item) return;
  document.querySelectorAll(`[data-absen-btn-idx="${idx}"]`).forEach(btn => {
    const opt = btn.dataset.absenOpt;
    const active = item.Status_Absen === opt;
    btn.className = `px-2 py-1.5 rounded-lg border text-[11px] font-bold transition ${getAbsenButtonClass(opt, active)}`;
  });
  const sumEl = document.getElementById('absen-live-summary');
  if (sumEl) sumEl.textContent = formatAbsenSummaryText(st.items);
}

function setAbsenStatus(idx, status) {
  if (!window.__absenModalState?.items[idx]) return;
  window.__absenModalState.items[idx].Status_Absen = status;
  updateAbsenRowUI(idx);
}

function setAllAbsenHadir() {
  const st = window.__absenModalState;
  if (!st) return;
  st.items.forEach((it, idx) => {
    it.Status_Absen = 'Hadir';
    updateAbsenRowUI(idx);
  });
}

function removeAbsenItem(idx) {
  const st = window.__absenModalState;
  if (!st || !st.items[idx]) return;
  const [removed] = st.items.splice(idx, 1);
  if (removed.isPermanent) {
    const m = (STATE.data?.Murid || []).find(x => schedSameId(x.ID_Murid, removed.ID_Murid));
    if (!st.skippedByMapel) st.skippedByMapel = [];
    if (!st.skippedByMapel.some(x => schedSameId(x.ID_Murid, removed.ID_Murid))) {
      st.skippedByMapel.push({
        ID_Murid: schedIdKey(removed.ID_Murid),
        nama: m ? m.Nama : removed.ID_Murid,
        mapelSpec: removed.mapelSpec || 'Anggota'
      });
    }
  }
  renderAbsensiModalBody();
}

function includeSkippedMemberToAbsen(skippedIdx) {
  const st = window.__absenModalState;
  const sk = st?.skippedByMapel?.[skippedIdx];
  if (!sk) return;
  st.skippedByMapel.splice(skippedIdx, 1);
  if (!st.items.some(it => schedSameId(it.ID_Murid, sk.ID_Murid))) {
    st.items.push({
      ID_Murid: schedIdKey(sk.ID_Murid),
      Status_Absen: 'Hadir',
      Tipe_Peserta: 'Tetap',
      badgeLabel: '',
      isPermanent: true,
      mapelSpec: sk.mapelSpec === 'Anggota' ? '' : sk.mapelSpec
    });
  }
  renderAbsensiModalBody();
  const listEl = document.getElementById('absen-items-scroll');
  if (listEl) listEl.scrollTop = listEl.scrollHeight;
}

function addGuestToAbsen() {
  const sel = document.getElementById('absen-guest-select');
  const id = schedIdKey(sel?.value);
  if (!id || !window.__absenModalState) return;
  if (window.__absenModalState.items.some(it => schedSameId(it.ID_Murid, id))) return;
  window.__absenModalState.items.push({
    ID_Murid: id,
    Status_Absen: 'Hadir',
    Tipe_Peserta: 'Sisipan',
    badgeLabel: 'Sisipan / Gabung',
    isPermanent: false,
    mapelSpec: ''
  });
  sel.value = '';
  renderAbsensiModalBody();
  const listEl = document.getElementById('absen-items-scroll');
  if (listEl) listEl.scrollTop = listEl.scrollHeight;
}

async function quickAddTrialToAbsen() {
  if (_isAddingTrial) return;
  const inp = document.getElementById('absen-trial-name');
  const btn = document.getElementById('btn-add-trial');
  const nama = (inp?.value || '').trim();
  if (!nama) return showToast('Ketik nama murid baru/trial terlebih dahulu.', 'warning');
  const st = window.__absenModalState;
  if (!st) return;

  _isAddingTrial = true;
  if (btn) { btn.disabled = true; btn.textContent = '...'; }
  try {
    const newM = await apiPost('quickAddMurid', {
      Nama: nama,
      Kelas_Kelompok: st.sesi.Kelas_Kelompok,
      Program: st.sesi.Kategori,
      ID_Kelompok: st.klp?.ID_Kelompok || '',
      actor: STATE.user?.Nama_Tampil || 'User'
    }, { silent: true });

    if (!newM || !schedIdKey(newM.ID_Murid)) {
      throw new Error('Respons server untuk murid baru tidak lengkap.');
    }

    if (!Array.isArray(STATE.data.Murid)) STATE.data.Murid = [];
    if (!STATE.data.Murid.some(m => schedSameId(m.ID_Murid, newM.ID_Murid))) {
      STATE.data.Murid.push(newM);
    }
    if (st.klp) {
      const members = parseIdList(st.klp.Anggota_IDs);
      const newIdKey = schedIdKey(newM.ID_Murid);
      if (!members.includes(newIdKey)) {
        members.push(newIdKey);
        st.klp.Anggota_IDs = serializeIdList(members);
      }
    }
    if (typeof saveDataToCache === 'function') saveDataToCache();

    st.items.push({
      ID_Murid: schedIdKey(newM.ID_Murid),
      Status_Absen: 'Hadir',
      Tipe_Peserta: 'Sisipan',
      badgeLabel: 'Baru / Trial',
      isPermanent: false,
      mapelSpec: ''
    });
    renderAbsensiModalBody({ clearTrialDraft: true });
    const listEl = document.getElementById('absen-items-scroll');
    if (listEl) listEl.scrollTop = listEl.scrollHeight;
    showToast(`${nama} ditambahkan! Admin dapat melengkapi tarif & kontaknya di Data Murid.`);
  } catch (err) {
    if (!err?.authExpired) {
      showToast(err.message, 'error');
      if (btn) { btn.disabled = false; btn.textContent = '+ Baru'; }
    }
  } finally {
    _isAddingTrial = false;
  }
}

async function submitAbsensiBatch() {
  if (_isSubmittingAbsensi) return;
  const st = window.__absenModalState;
  if (!st) return;

  const jurnalEl = document.getElementById('absen-jurnal-input');
  const jurnalClean = String(jurnalEl ? jurnalEl.value : (st.jurnal || '')).trim();
  if (st.items.length === 0) {
    return showToast('Tambahkan minimal 1 peserta terlebih dahulu untuk menyimpan absensi & jurnal.', 'warning');
  }

  _isSubmittingAbsensi = true;
  const idSesi = schedIdKey(st.sesi.ID_Sesi);
  const tanggal = schedNormYmd(st.sesi.Tanggal);
  const klp = st.klp;
  const itemsPayload = st.items.map(it => ({
    ID_Murid: schedIdKey(it.ID_Murid),
    Status_Absen: it.Status_Absen,
    Tipe_Peserta: schedNormalizeTipePeserta(it.Tipe_Peserta, it.isPermanent)
  }));

  // Snapshot khusus sesi ini agar rollback presisi tanpa menimpa sesi paralel lain
  const prevSesiAbs = (STATE.data?.Absensi || []).filter(a => schedSameId(a.ID_Sesi, idSesi)).map(r => ({ ...r }));
  const targetSesiBefore = (STATE.data?.Jadwal_Sesi || []).find(s => schedSameId(s.ID_Sesi, idSesi));
  const prevSesiStatus = targetSesiBefore ? targetSesiBefore.Status_Sesi : 'Terjadwal';

  const muridMap = {};
  (STATE.data?.Murid || []).forEach(m => { muridMap[schedIdKey(m.ID_Murid)] = m; });

  // Optimistic update lokal (0 detik!) — identik dengan logika Code.gs V2.3
  if (!Array.isArray(STATE.data.Absensi)) STATE.data.Absensi = [];
  STATE.data.Absensi = STATE.data.Absensi.filter(a => !schedSameId(a.ID_Sesi, idSesi));
  itemsPayload.forEach((it, idx) => {
    const m = muridMap[it.ID_Murid];
    STATE.data.Absensi.push({
      ID_Absen: `TMP-ABS-${Date.now().toString(36)}-${idx}`,
      ID_Sesi: idSesi,
      Tanggal: tanggal,
      ID_Murid: it.ID_Murid,
      Status_Absen: it.Status_Absen,
      Tipe_Peserta: it.Tipe_Peserta,
      Nominal_Tagihan: estimateOptimisticNominalTagihan(m, klp, it.Status_Absen, it.Tipe_Peserta),
      Jurnal_Materi: jurnalClean
    });
  });

  if (targetSesiBefore) targetSesiBefore.Status_Sesi = 'Selesai';
  if (typeof saveDataToCache === 'function') saveDataToCache();

  _syncingAbsenIds.add(idSesi);
  window.__absenModalState = null;
  closeModal();
  renderCurrentTab();
  showToast('Absensi & jurnal berhasil disimpan!');
  _isSubmittingAbsensi = false;

  // Kirim ke server di latar belakang
  schedEnqueueSync(async () => {
    try {
      const res = await apiPost('saveAbsensiBatch', {
        idSesi,
        tanggal,
        items: itemsPayload,
        jurnal: jurnalClean,
        actor: STATE.user?.Nama_Tampil || 'User'
      }, { silent: true });

      // Terapkan baris & status resmi dari server agar ID_Absen dan Nominal_Tagihan selalu 100% akurat
      if (Array.isArray(res?.rows)) {
        STATE.data.Absensi = (STATE.data.Absensi || [])
          .filter(a => !schedSameId(a.ID_Sesi, idSesi))
          .concat(res.rows);
      }
      if (res?.statusSesi) {
        const sesiNow = (STATE.data?.Jadwal_Sesi || []).find(s => schedSameId(s.ID_Sesi, idSesi));
        if (sesiNow) sesiNow.Status_Sesi = res.statusSesi;
      }
      if (typeof saveDataToCache === 'function') saveDataToCache();

      _syncingAbsenIds.delete(idSesi);

      if (getDraftJadwalCount() === 0 && _syncingSesiIds.size === 0 && _syncingAbsenIds.size === 0) {
        try {
          await refreshData({ silent: true });
        } catch (_) {
          // Baris absensi resmi sudah terpasang dari respons saveAbsensiBatch
        }
      }
      if (STATE.user && ['dashboard', 'absensi', 'rekap', 'tagihan', 'fee'].includes(STATE.currentTab)) {
        renderCurrentTab();
      }
    } catch (err) {
      _syncingAbsenIds.delete(idSesi);
      if (err?.authExpired) return;
      STATE.data.Absensi = (STATE.data.Absensi || []).filter(a => !schedSameId(a.ID_Sesi, idSesi)).concat(prevSesiAbs);
      const sesiNow = (STATE.data?.Jadwal_Sesi || []).find(s => schedSameId(s.ID_Sesi, idSesi));
      if (sesiNow) sesiNow.Status_Sesi = prevSesiStatus;
      if (typeof saveDataToCache === 'function') saveDataToCache();
      renderCurrentTab();
      showToast(`Gagal menyimpan absensi ke server: ${err.message}`, 'error');
    }
  });
}

/**
 * =========================================================================
 * 7. REKAP KEHADIRAN & JURNAL MENGAJAR (+ EXPORT CSV)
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
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[schedIdKey(p.ID_Pengajar)] = p.Nama; });
  const muridMap = {};
  (STATE.data?.Murid || []).forEach(m => { muridMap[schedIdKey(m.ID_Murid)] = m; });

  const sesiList = (STATE.data?.Jadwal_Sesi || []).filter(s => {
    const tgl = schedNormYmd(s.Tanggal);
    const inRange = Boolean(tgl) && tgl >= range.start && tgl <= range.end;
    const matchPgj = !pgjFilter || schedSameId(s.ID_Pengajar, pgjFilter);
    const matchDone = s.Status_Sesi === 'Selesai';
    return inRange && matchPgj && matchDone;
  }).sort((a, b) => (schedNormYmd(b.Tanggal) + ' ' + String(b.Jam_Mulai || '')).localeCompare(schedNormYmd(a.Tanggal) + ' ' + String(a.Jam_Mulai || '')));

  const sesiMap = {};
  sesiList.forEach(s => { sesiMap[schedIdKey(s.ID_Sesi)] = s; });

  const absBySesi = {};
  (STATE.data?.Absensi || []).forEach(a => {
    const k = schedIdKey(a.ID_Sesi);
    if (!absBySesi[k]) absBySesi[k] = [];
    absBySesi[k].push(a);
  });

  const absRows = (STATE.data?.Absensi || []).filter(a => {
    const sesi = sesiMap[schedIdKey(a.ID_Sesi)];
    if (!sesi) return false;
    if (!q) return true;
    const m = muridMap[schedIdKey(a.ID_Murid)];
    const pgjName = pgjMap[schedIdKey(sesi.ID_Pengajar)] || '';
    return normKey(`${m?.Nama || ''} ${sesi.Kelas_Kelompok} ${sesi.Mapel} ${pgjName} ${a.Jurnal_Materi || ''}`).includes(q);
  });

  const studentMap = new Map();
  absRows.forEach(a => {
    const mKey = schedIdKey(a.ID_Murid);
    if (!mKey) return;
    if (!studentMap.has(mKey)) {
      const m = muridMap[mKey];
      const klps = getKelompokOfMurid(mKey).map(k => {
        const mp = schedGetStudentMapel(k, m || mKey);
        return mp ? `${k.Nama_Kelompok} (${mp})` : k.Nama_Kelompok;
      });
      studentMap.set(mKey, {
        idMurid: mKey,
        nama: m?.Nama || mKey,
        kelompok: klps.length ? klps.join(', ') : (m?.Kelas_Kelompok || '-'),
        hadir: 0, izin: 0, pengganti: 0, alpa: 0, total: 0, tagihan: 0
      });
    }
    const row = studentMap.get(mKey);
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
    const sAbs = absBySesi[schedIdKey(s.ID_Sesi)] || [];
    const hasMatch = sAbs.some(a => normKey(`${muridMap[schedIdKey(a.ID_Murid)]?.Nama || ''} ${a.Jurnal_Materi || ''}`).includes(q));
    return normKey(`${s.Kelas_Kelompok} ${s.Mapel} ${pgjMap[schedIdKey(s.ID_Pengajar)] || ''}`).includes(q) || hasMatch;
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
            const sAbs = absBySesi[schedIdKey(s.ID_Sesi)] || [];
            const h = sAbs.filter(a => a.Status_Absen === 'Hadir').length;
            const jurnal = sAbs.find(a => a.Jurnal_Materi)?.Jurnal_Materi || '';
            return `
              <div class="p-3 rounded-xl border border-slate-200 flex flex-wrap items-start justify-between gap-2.5">
                <div class="min-w-0 flex-1 space-y-1">
                  <p class="text-xs sm:text-sm font-extrabold text-slate-900">${esc(s.Kelas_Kelompok)} • ${esc(s.Mapel)}</p>
                  <p class="text-[11px] text-slate-500 font-semibold">${esc(s.Hari)}, ${esc(formatFullDate(s.Tanggal))} (${esc(schedFormatTimeRange(s.Jam_Mulai, s.Jam_Selesai))}) • ${esc(pgjMap[schedIdKey(s.ID_Pengajar)] || '-')} • ${h}/${sAbs.length} hadir</p>
                  ${jurnal ? `<p class="text-xs text-slate-700 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100">${esc(jurnal)}</p>` : `<p class="text-[11px] italic text-slate-400">Tidak ada catatan jurnal.</p>`}
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  ${isAdmin ? `<button type="button" data-sesi-id="${esc(s.ID_Sesi)}" onclick="openSesiModal(this.dataset.sesiId)" class="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700">Edit Sesi</button>` : ''}
                  <button type="button" data-sesi-id="${esc(s.ID_Sesi)}" onclick="openAbsensiModal(this.dataset.sesiId)" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold">Detail</button>
                </div>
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
    schedRefreshIcons();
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
          ${(STATE.data?.Pengajar || []).map(p => `<option value="${esc(p.ID_Pengajar)}" ${schedSameId(STATE.filters.rekapPengajar, p.ID_Pengajar) ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
        </select>
      ` : ''}

      <input id="rekap-search-input" value="${esc(STATE.filters.rekapSearch || '')}" oninput="handleRekapSearchInput(this.value)"
        placeholder="Cari murid / kelas / pengajar / materi..." class="px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand ${isAdmin ? '' : 'lg:col-span-2'}" />

      <button type="button" onclick="exportRekapCSV()" class="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5">
        <i data-lucide="download" class="w-3.5 h-3.5"></i> Export CSV
      </button>
    </div>

    ${buildDraftStickyBannerHTML()}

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

  exportCSV(`Rekap_Kehadiran_${schedSanitizeFilename(range.label, 'Rekap')}.csv`, headers, rows);
}
