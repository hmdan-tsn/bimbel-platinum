/**
 * =========================================================================
 * BIMBEL PLATINUM — JADWAL KBM, ABSENSI & JURNAL, REKAP (V3.1)
 * =========================================================================
 */

/**
 * =========================================================================
 * 1. STATE DRAFT JADWAL (INSTAN TANPA DELAY SERVER)
 * =========================================================================
 */
function getDraftJadwalCount() {
  const d = STATE.draftJadwal;
  if (!d) return 0;
  return d.createdIds.length + d.updatedIds.length + d.deletedIds.length;
}

function ensureJadwalDraftSnapshot() {
  if (!STATE.draftJadwal.snapshot) {
    STATE.draftJadwal.snapshot = JSON.parse(JSON.stringify(STATE.data?.Jadwal_Sesi || []));
  }
}

function resetJadwalDraftState() {
  STATE.draftJadwal = {
    snapshot: null,
    createdIds: [],
    updatedIds: [],
    deletedIds: []
  };
  updateDraftBadgeUI();
}

function updateDraftBadgeUI() {
  const count = getDraftJadwalCount();
  const btn = document.querySelector('[data-nav-tab="jadwal"]');
  if (!btn) return;
  let badge = btn.querySelector('[data-draft-badge]');
  if (count > 0) {
    if (!badge) {
      badge = document.createElement('span');
      badge.setAttribute('data-draft-badge', '');
      badge.className = 'px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-amber-950';
      btn.appendChild(badge);
    }
    badge.textContent = String(count);
  } else if (badge) {
    badge.remove();
  }
}

function stageDraftCreateSesi(row) {
  ensureJadwalDraftSnapshot();
  const draftId = `DRAFT-${generateId('SES')}`;
  const item = { ...row, ID_Sesi: draftId };
  if (!Array.isArray(STATE.data.Jadwal_Sesi)) STATE.data.Jadwal_Sesi = [];
  STATE.data.Jadwal_Sesi.push(item);
  STATE.draftJadwal.createdIds.push(draftId);
  updateDraftBadgeUI();
  return item;
}

function stageDraftUpdateSesi(idSesi, patch) {
  ensureJadwalDraftSnapshot();
  const list = STATE.data.Jadwal_Sesi || [];
  const idx = list.findIndex(s => s.ID_Sesi === idSesi);
  if (idx < 0) return null;
  list[idx] = { ...list[idx], ...patch, ID_Sesi: idSesi };
  if (!STATE.draftJadwal.createdIds.includes(idSesi) && !STATE.draftJadwal.updatedIds.includes(idSesi)) {
    STATE.draftJadwal.updatedIds.push(idSesi);
  }
  updateDraftBadgeUI();
  return list[idx];
}

function stageDraftDeleteSesi(idSesi) {
  ensureJadwalDraftSnapshot();
  STATE.data.Jadwal_Sesi = (STATE.data.Jadwal_Sesi || []).filter(s => s.ID_Sesi !== idSesi);
  if (STATE.draftJadwal.createdIds.includes(idSesi)) {
    STATE.draftJadwal.createdIds = STATE.draftJadwal.createdIds.filter(x => x !== idSesi);
  } else {
    STATE.draftJadwal.updatedIds = STATE.draftJadwal.updatedIds.filter(x => x !== idSesi);
    if (!STATE.draftJadwal.deletedIds.includes(idSesi)) {
      STATE.draftJadwal.deletedIds.push(idSesi);
    }
  }
  if (getDraftJadwalCount() === 0) STATE.draftJadwal.snapshot = null;
  updateDraftBadgeUI();
}

async function saveAllDraftJadwal() {
  const d = STATE.draftJadwal;
  if (getDraftJadwalCount() === 0) return;

  const list = STATE.data.Jadwal_Sesi || [];
  const creates = d.createdIds.map(id => list.find(s => s.ID_Sesi === id)).filter(Boolean);
  const updates = d.updatedIds.map(id => list.find(s => s.ID_Sesi === id)).filter(Boolean);
  const deletes = [...d.deletedIds];

  try {
    const res = await apiPost(
      'saveJadwalChanges',
      { creates, updates, deletes },
      { loadingText: `Menyimpan ${creates.length + updates.length + deletes.length} perubahan jadwal...` }
    );
    if (res && Array.isArray(res.jadwalAll)) {
      STATE.data.Jadwal_Sesi = res.jadwalAll;
    }
    resetJadwalDraftState();
    saveDataCache();
    renderCurrentTab();
    showToast('Seluruh perubahan jadwal berhasil disimpan!');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function discardDraftJadwal() {
  if (!STATE.draftJadwal.snapshot) return;
  openConfirmModal(
    'Batalkan Perubahan Draft?',
    `Semua ${getDraftJadwalCount()} perubahan jadwal yang belum disimpan akan dikembalikan seperti semula.`,
    () => {
      STATE.data.Jadwal_Sesi = JSON.parse(JSON.stringify(STATE.draftJadwal.snapshot));
      resetJadwalDraftState();
      renderCurrentTab();
      showToast('Draft jadwal dibatalkan.', 'info');
    },
    'Ya, Batalkan Draft'
  );
}

/**
 * =========================================================================
 * 2. FILTER & PENGELOMPOKAN JADWAL PER PROGRAM + URUTAN KELAS NATURAL
 * =========================================================================
 */
function getFilteredWeekSessions() {
  const weeks = getAvailableWeeks();
  let curW = weeks.find(w => w.key === STATE.filters.weekKey);
  if (!curW) {
    curW = getCurrentWeekObj();
    STATE.filters.weekKey = curW.key;
  }

  const visibleDays = new Set(getVisibleHariList());
  const all = STATE.data?.Jadwal_Sesi || [];
  const weekSessions = all.filter(s => {
    if (!s.Tanggal || s.Tanggal < curW.startDate || s.Tanggal > curW.endDate) return false;
    const h = s.Hari || getHariName(s.Tanggal);
    return visibleDays.has(h);
  });

  // Daftar kelas untuk dropdown filter kelas
  const classSet = new Set();
  weekSessions.forEach(s => {
    if (STATE.filters.kategori && normKey(s.Kategori) !== normKey(STATE.filters.kategori)) return;
    if (s.Kelas_Kelompok) classSet.add(String(s.Kelas_Kelompok).trim());
  });
  // Jika masih kosong di minggu ini, tampilkan kelompok aktif agar tetap bisa dipilih
  if (classSet.size === 0) {
    getKelompokList().forEach(k => {
      if (k.Status === 'Nonaktif') return;
      if (STATE.filters.kategori && normKey(k.Program) !== normKey(STATE.filters.kategori)) return;
      if (k.Nama_Kelompok) classSet.add(String(k.Nama_Kelompok).trim());
    });
  }
  const classOptions = Array.from(classSet).sort(compareKelasNatural);

  // Reset filter kelas jika tidak ada lagi di program yang dipilih
  if (STATE.filters.kelas && !classOptions.some(c => normKey(c) === normKey(STATE.filters.kelas))) {
    STATE.filters.kelas = '';
  }

  const filtered = weekSessions.filter(s => {
    if (STATE.filters.kategori && normKey(s.Kategori) !== normKey(STATE.filters.kategori)) return false;
    if (STATE.filters.kelas && normKey(s.Kelas_Kelompok) !== normKey(STATE.filters.kelas)) return false;
    if (STATE.filters.pengajar && s.ID_Pengajar !== STATE.filters.pengajar) return false;
    return true;
  });

  return { weeks, curW, weekSessions, filtered, classOptions };
}

function getOrderedProgramGroups(sessions) {
  const prgConfigs = getProgramConfigList();
  const orderMap = new Map();
  prgConfigs.forEach((p, idx) => orderMap.set(normKey(p.name), { idx, cfg: p }));

  const groupsMap = new Map();
  sessions.forEach(s => {
    const rawCat = String(s.Kategori || '').trim() || 'Lainnya';
    const k = normKey(rawCat);
    if (!groupsMap.has(k)) {
      const meta = orderMap.get(k);
      groupsMap.set(k, {
        key: k,
        name: meta ? meta.cfg.name : rawCat,
        color: meta ? meta.cfg.color : '#475569',
        order: meta ? meta.idx : 999,
        sessions: []
      });
    }
    groupsMap.get(k).sessions.push(s);
  });

  return Array.from(groupsMap.values()).sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.name.localeCompare(b.name, 'id');
  });
}

/**
 * =========================================================================
 * 3. RENDER HALAMAN JADWAL KBM (ADMIN & PENGAJAR)
 * =========================================================================
 */
function renderJadwalHTML() {
  const isAdmin = STATE.user?.Role === 'Admin';
  const { weeks, curW, weekSessions, filtered, classOptions } = getFilteredWeekSessions();
  const pgjList = (STATE.data?.Pengajar || []).slice().sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));
  const programNames = Array.from(new Set([
    ...getProgramNames(),
    ...(STATE.data?.Jadwal_Sesi || []).map(s => s.Kategori).filter(Boolean)
  ]));

  const draftCount = getDraftJadwalCount();
  const showSun = isSundayVisible();
  const timeFmt = getTimeFormat();
  const readOnly = !isAdmin;

  // Hitung bentrok minggu ini
  let conflictCount = 0;
  if (isAdmin) {
    weekSessions.forEach(s => {
      const v = evaluateSessionValidation(s, weekSessions);
      if (v.level === 'red') conflictCount++;
    });
  }

  const pubUrl = new URL(window.location.href);
  pubUrl.searchParams.set('mode', 'public');

  const draftBar = isAdmin && draftCount > 0 ? `
    <div class="bg-amber-50 border-2 border-amber-300 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
      <div class="flex items-center gap-2.5 text-amber-950">
        <span class="w-8 h-8 rounded-xl bg-amber-400 text-amber-950 font-extrabold text-xs flex items-center justify-center shrink-0">${draftCount}</span>
        <div>
          <p class="text-xs sm:text-sm font-extrabold">Ada ${draftCount} perubahan jadwal (Draft) belum disimpan ke database</p>
          <p class="text-[11px] text-amber-800">Anda bisa terus menambah/mengedit sesi lain lalu simpan sekaligus dalam 1 klik.</p>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <button onclick="discardDraftJadwal()" class="px-3.5 py-2 rounded-xl border border-amber-400 bg-white text-amber-900 text-xs font-bold hover:bg-amber-100">Batalkan</button>
        <button onclick="saveAllDraftJadwal()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xs flex items-center gap-1.5">
          <i data-lucide="save" class="w-3.5 h-3.5"></i> Simpan Semua (${draftCount})
        </button>
      </div>
    </div>
  ` : '';

  return `
    ${draftBar}

    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex flex-wrap items-center gap-2">
          <button onclick="shiftScheduleWeek(-1)" title="Minggu Sebelumnya" class="p-2 rounded-xl border border-slate-300 hover:bg-slate-50">
            <i data-lucide="chevron-left" class="w-4 h-4"></i>
          </button>
          <select onchange="STATE.filters.weekKey=this.value; renderCurrentTab()"
            class="px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-extrabold text-slate-800 ring-brand">
            ${weeks.map(w => `<option value="${w.key}" ${w.key === curW.key ? 'selected' : ''}>${esc(w.label)}</option>`).join('')}
          </select>
          <button onclick="shiftScheduleWeek(1)" title="Minggu Berikutnya" class="p-2 rounded-xl border border-slate-300 hover:bg-slate-50">
            <i data-lucide="chevron-right" class="w-4 h-4"></i>
          </button>
          <button onclick="STATE.filters.weekKey=getCurrentWeekObj().key; renderCurrentTab()"
            class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700">Minggu Ini</button>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          ${isAdmin ? `
            <button onclick="openSesiModal()" class="px-3.5 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i> Tambah Sesi
            </button>
            <button onclick="copyWeekFromPrevious()" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5">
              <i data-lucide="copy" class="w-3.5 h-3.5"></i> Salin Minggu Lalu
            </button>
          ` : ''}
          <button onclick="exportSchedulePNG()" class="px-3 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold">PNG</button>
          <button onclick="exportSchedulePDF()" class="px-3 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold">PDF</button>
          <button onclick="copyScheduleWA()" class="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">WA</button>
          <button onclick="copyText('${esc(pubUrl.toString())}', 'Link Jadwal Publik disalin!')" title="Salin Link Jadwal Publik"
            class="px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold flex items-center gap-1">
            <i data-lucide="share-2" class="w-3.5 h-3.5"></i> Link Publik
          </button>
        </div>
      </div>

      <!-- Baris Filter (Program, Kelas, Pengajar + Opsi Tampilan) -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-slate-100">
        <select onchange="STATE.filters.kategori=this.value; STATE.filters.kelas=''; renderCurrentTab()"
          class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Program</option>
          ${programNames.map(k => `<option value="${esc(k)}" ${STATE.filters.kategori === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}
        </select>

        <select onchange="STATE.filters.kelas=this.value; renderCurrentTab()"
          class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Kelas / Kelompok (${classOptions.length})</option>
          ${classOptions.map(c => `<option value="${esc(c)}" ${STATE.filters.kelas === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
        </select>

        <select onchange="STATE.filters.pengajar=this.value; renderCurrentTab()"
          class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Pengajar</option>
          ${pgjList.map(p => `<option value="${esc(p.ID_Pengajar)}" ${STATE.filters.pengajar === p.ID_Pengajar ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
        </select>

        <div class="flex items-center justify-between sm:justify-end gap-1.5">
          ${isAdmin ? `
            <button onclick="toggleSundayVisibility()" title="Tampilkan atau sembunyikan kolom Hari Minggu"
              class="px-2.5 py-2 rounded-xl border text-[11px] font-bold transition ${showSun ? 'bg-brand-soft border-brand text-brand' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}">
              Minggu: ${showSun ? 'Tampil' : 'Sembunyi'}
            </button>
            <button onclick="toggleTimeFormatQuick()" title="Ganti format jam 24 Jam atau AM/PM"
              class="px-2.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-[11px] font-bold text-slate-700">
              Jam: ${timeFmt === '12h' ? 'AM/PM' : '24 Jam'}
            </button>
          ` : `
            <span class="text-[11px] font-semibold text-slate-500">Total: <b>${filtered.length}</b> sesi</span>
          `}
        </div>
      </div>

      ${conflictCount > 0 ? `
        <div class="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
          <i data-lucide="alert-triangle" class="w-4 h-4 shrink-0"></i>
          <span>Terdeteksi ${conflictCount} sesi mengalami bentrok jadwal (ditandai titik merah). Klik kartu untuk memperbaiki.</span>
        </div>
      ` : ''}
    </div>

    <!-- Tampilan Mobile -->
    <div class="md:hidden">
      ${buildMobileScheduleCardsHTML(curW, filtered, { readOnly })}
    </div>

    <!-- Tampilan Desktop: Dipisah Per Program & Urut Kelas Natural -->
    <div class="hidden md:block space-y-4">
      ${buildScheduleTablesByProgramHTML(curW, filtered, { readOnly, forExport: false })}
    </div>

    <!-- Legenda Warna Pengajar -->
    ${renderTeacherLegendHTML(filtered)}
  `;
}

function shiftScheduleWeek(delta) {
  const cur = parseYMD(STATE.filters.weekKey || getCurrentWeekObj().key);
  const nextW = buildWeekObj(addDays(cur, delta * 7));
  STATE.filters.weekKey = nextW.key;
  renderCurrentTab();
}

async function toggleSundayVisibility() {
  const nextVal = isSundayVisible() ? 'false' : 'true';
  STATE.data.Setting.Show_Sunday = nextVal;
  saveDataCache();
  renderCurrentTab();
  try {
    await apiPost('saveSettings', { settings: { Show_Sunday: nextVal } }, { silent: true });
    showToast(nextVal === 'true' ? 'Hari Minggu ditampilkan.' : 'Hari Minggu disembunyikan.');
  } catch (err) {
    showToast('Gagal menyimpan pengaturan Minggu: ' + err.message, 'error');
  }
}

async function toggleTimeFormatQuick() {
  const nextVal = getTimeFormat() === '12h' ? '24h' : '12h';
  STATE.data.Setting.Time_Format = nextVal;
  saveDataCache();
  renderCurrentTab();
  try {
    await apiPost('saveSettings', { settings: { Time_Format: nextVal } }, { silent: true });
    showToast(nextVal === '12h' ? 'Format jam: AM/PM.' : 'Format jam: 24 Jam.');
  } catch (err) {
    showToast('Gagal menyimpan format jam: ' + err.message, 'error');
  }
}

function renderTeacherLegendHTML(sessions) {
  const usedIds = new Set((sessions || []).map(s => s.ID_Pengajar).filter(Boolean));
  const list = (STATE.data?.Pengajar || []).filter(p => usedIds.size === 0 ? p.Status !== 'Nonaktif' : usedIds.has(p.ID_Pengajar));
  if (list.length === 0) return '';
  return `
    <div class="bg-white rounded-2xl border border-slate-200 px-4 py-3 shadow-xs">
      <p class="text-[11px] font-extrabold text-slate-500 uppercase tracking-wide mb-2">Keterangan Warna Pengajar</p>
      <div class="flex flex-wrap gap-2">
        ${list.map(p => {
          const hex = normalizeHex(p.Warna_Hex || '#cbd5e1');
          return `
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-black/10"
              style="background:${esc(hex)}; color:${getContrastColor(hex)};">
              ${esc(p.Nama)}
            </span>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

/**
 * =========================================================================
 * 4. TABEL JADWAL DIPISAH PER PROGRAM & URUT KELAS NATURAL (1, 2A, 2B, 3, 4A)
 * =========================================================================
 */
function buildScheduleTablesByProgramHTML(curW, sessions, { readOnly = false, forExport = false } = {}) {
  const visibleDays = getVisibleHariList();
  const groups = getOrderedProgramGroups(sessions);
  const allWeek = (STATE.data?.Jadwal_Sesi || []).filter(s => s.Tanggal >= curW.startDate && s.Tanggal <= curW.endDate);

  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[p.ID_Pengajar] = p; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[r.ID_Ruangan] = r; });

  if (groups.length === 0) {
    return `
      <div class="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2 shadow-xs">
        <p class="text-sm font-extrabold text-slate-700">Belum ada jadwal pada minggu & filter ini</p>
        <p class="text-xs text-slate-400">${readOnly ? 'Coba pilih minggu lain atau kosongkan filter kelas.' : 'Klik tombol "+ Tambah Sesi" atau "Salin Minggu Lalu" untuk mulai mengisi.'}</p>
      </div>
    `;
  }

  return groups.map(grp => {
    const classNames = Array.from(new Set(grp.sessions.map(s => String(s.Kelas_Kelompok || '-').trim())))
      .sort(compareKelasNatural);

    const encProg = encodeURIComponent(grp.name === 'Lainnya' ? '' : grp.name);

    return `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden ${forExport ? 'mb-5' : ''}">
        <!-- Header Program -->
        <div class="px-4 py-2.5 flex items-center justify-between gap-2 border-b border-slate-200"
          style="background:${esc(grp.color)}14; border-left: 5px solid ${esc(grp.color)};">
          <div class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${esc(grp.color)}"></span>
            <h3 class="text-xs sm:text-sm font-extrabold text-slate-900 uppercase tracking-wide">${esc(grp.name)}</h3>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-slate-600 border border-slate-200">${classNames.length} kelas • ${grp.sessions.length} sesi</span>
          </div>
          ${!readOnly && !forExport ? `
            <button onclick="openSesiModalEncoded('', '', '', '${encProg}')"
              class="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-[11px] font-bold text-slate-700">+ Sesi ${esc(grp.name)}</button>
          ` : ''}
        </div>

        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-xs">
            <thead>
              <tr class="bg-slate-900 text-white">
                <th class="py-2.5 px-3 text-left font-extrabold w-32 sm:w-36 border-r border-slate-700">Kelas / Kelompok</th>
                ${visibleDays.map(h => `
                  <th class="py-2 px-2 text-center font-extrabold border-r border-slate-700 last:border-r-0 min-w-[138px]">
                    <div>${esc(h)}</div>
                    <div class="text-[10px] font-medium text-slate-300">${esc(formatShortDate(curW.datesByHari[h]))}</div>
                  </th>
                `).join('')}
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              ${classNames.map((cls, rIdx) => {
                const encCls = encodeURIComponent(cls);
                return `
                  <tr class="${rIdx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'}">
                    <td class="p-2.5 align-top font-extrabold text-slate-900 border-r border-slate-200 bg-slate-50/80">
                      <div class="text-xs sm:text-[13px] leading-snug">${esc(cls)}</div>
                    </td>
                    ${visibleDays.map(h => {
                      const tgl = curW.datesByHari[h];
                      const cellSessions = grp.sessions
                        .filter(s => String(s.Kelas_Kelompok || '-').trim() === cls && (s.Hari || getHariName(s.Tanggal)) === h)
                        .sort((a, b) => (a.Jam_Mulai || '').localeCompare(b.Jam_Mulai || ''));

                      return `
                        <td class="p-1.5 align-top border-r border-slate-200 last:border-r-0">
                          <div class="space-y-1.5">
                            ${cellSessions.map(s => renderScheduleCardHTML(s, pgjMap, rngMap, allWeek, { readOnly, forExport })).join('')}
                            ${!readOnly && !forExport ? `
                              <button type="button" onclick="openSesiModalEncoded('${h}', '${tgl}', '${encCls}', '${encProg}')"
                                class="empty-slot-btn w-full py-1 rounded-lg border border-dashed border-slate-200 text-[10px] font-bold text-slate-400 transition">
                                +
                              </button>
                            ` : (cellSessions.length === 0 ? `<div class="text-center text-slate-300 text-[11px] py-2">—</div>` : '')}
                          </div>
                        </td>
                      `;
                    }).join('')}
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }).join('');
}

function renderScheduleCardHTML(s, pgjMap, rngMap, allWeek, { readOnly = false, forExport = false } = {}) {
  const pgj = pgjMap[s.ID_Pengajar];
  const rng = rngMap[s.ID_Ruangan];
  const isLibur = s.Status_Sesi === 'Kosong / Libur';
  const isDone = s.Status_Sesi === 'Selesai';
  const isDraft = String(s.ID_Sesi || '').startsWith('DRAFT-');

  const bgHex = isLibur ? '#f1f5f9' : normalizeHex(pgj?.Warna_Hex || '#e2e8f0');
  const fgHex = isLibur ? '#64748b' : getContrastColor(bgHex);
  const val = (!readOnly && !forExport) ? evaluateSessionValidation(s, allWeek) : { level: 'green', errors: [], warnings: [] };

  const clickAttr = forExport
    ? ''
    : (readOnly
        ? (STATE.user ? `onclick="openAbsensiModal('${esc(s.ID_Sesi)}')"` : '')
        : `onclick="openSesiModal('${esc(s.ID_Sesi)}')"`);

  const titleHint = val.errors.length ? val.errors.join(' | ') : (val.warnings.length ? val.warnings.join(' | ') : '');

  return `
    <div ${clickAttr} title="${esc(titleHint)}"
      class="schedule-cell rounded-xl p-2 border border-black/10 ${forExport ? '' : 'cursor-pointer'} ${isLibur ? 'opacity-70 line-through' : ''}"
      style="background:${esc(bgHex)}; color:${esc(fgHex)};">
      <div class="flex items-center justify-between gap-1 text-[10px] font-bold opacity-90">
        <span>${esc(formatTimeRange(s.Jam_Mulai, s.Jam_Selesai))}</span>
        <span class="flex items-center gap-1">
          ${val.level === 'red' ? `<span class="w-2 h-2 rounded-full bg-rose-600 ring-2 ring-white inline-block"></span>` : ''}
          ${val.level === 'yellow' ? `<span class="w-2 h-2 rounded-full bg-amber-400 ring-2 ring-white inline-block"></span>` : ''}
          ${isDone && !forExport ? `<span class="px-1 rounded bg-black/20 text-[9px]">✓</span>` : ''}
          ${isDraft && !forExport ? `<span class="px-1 rounded bg-amber-300 text-amber-950 text-[9px]">Draft</span>` : ''}
        </span>
      </div>
      <div class="text-[11px] sm:text-xs font-extrabold leading-tight mt-0.5">${esc(s.Mapel || '-')}</div>
      <div class="text-[10px] font-semibold opacity-90 mt-0.5 truncate">
        ${pgj ? esc(pgj.Nama) : 'Tanpa Pengajar'}${rng ? ` • ${esc(rng.Nama_Ruang)}` : ''}
      </div>
    </div>
  `;
}

function buildMobileScheduleCardsHTML(curW, sessions, { readOnly = false } = {}) {
  const visibleDays = getVisibleHariList();
  if (!visibleDays.includes(STATE.filters.mobileScheduleDay)) {
    STATE.filters.mobileScheduleDay = visibleDays[0];
  }
  const activeDay = STATE.filters.mobileScheduleDay;
  const activeDate = curW.datesByHari[activeDay];
  const daySessions = sessions
    .filter(s => (s.Hari || getHariName(s.Tanggal)) === activeDay)
    .sort((a, b) => (a.Jam_Mulai || '').localeCompare(b.Jam_Mulai || '') || compareKelasNatural(a.Kelas_Kelompok, b.Kelas_Kelompok));

  const groups = getOrderedProgramGroups(daySessions);
  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[p.ID_Pengajar] = p; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[r.ID_Ruangan] = r; });

  const rerenderFn = STATE.isPublicMode ? 'renderPublicSchedulePage()' : 'renderCurrentTab()';

  return `
    <div class="space-y-3">
      <div class="flex gap-1.5 overflow-x-auto pb-1">
        ${visibleDays.map(h => {
          const cnt = sessions.filter(s => (s.Hari || getHariName(s.Tanggal)) === h).length;
          const active = h === activeDay;
          return `
            <button onclick="STATE.filters.mobileScheduleDay='${h}'; ${rerenderFn}"
              class="px-3 py-2 rounded-xl text-xs font-bold shrink-0 border transition ${active ? 'bg-brand text-white border-brand shadow-xs' : 'bg-white text-slate-600 border-slate-200'}">
              <div>${esc(HARI_SHORT[h])}</div>
              <div class="text-[10px] ${active ? 'opacity-85' : 'text-slate-400'}">${cnt} sesi</div>
            </button>
          `;
        }).join('')}
      </div>

      <div class="flex items-center justify-between px-1">
        <p class="text-xs font-extrabold text-slate-800">${esc(activeDay)}, ${esc(formatFullDate(activeDate))}</p>
        ${!readOnly ? `<button onclick="openSesiModalEncoded('${activeDay}', '${activeDate}', '', '')" class="text-xs font-bold text-brand">+ Tambah</button>` : ''}
      </div>

      ${groups.length === 0 ? `
        <div class="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-400">
          Tidak ada sesi pada hari ${esc(activeDay)}.
        </div>
      ` : groups.map(grp => `
        <div class="space-y-2">
          <div class="flex items-center gap-2 px-1">
            <span class="w-2.5 h-2.5 rounded-full" style="background:${esc(grp.color)}"></span>
            <h4 class="text-xs font-extrabold text-slate-700 uppercase">${esc(grp.name)}</h4>
          </div>
          ${grp.sessions.map(s => {
            const pgj = pgjMap[s.ID_Pengajar];
            const rng = rngMap[s.ID_Ruangan];
            const hex = normalizeHex(pgj?.Warna_Hex || '#cbd5e1');
            const clickAttr = readOnly
              ? (STATE.user ? `onclick="openAbsensiModal('${esc(s.ID_Sesi)}')"` : '')
              : `onclick="openSesiModal('${esc(s.ID_Sesi)}')"`;
            return `
              <div ${clickAttr} class="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs flex items-center gap-3 cursor-pointer">
                <div class="w-2 self-stretch rounded-full shrink-0" style="background:${esc(hex)}"></div>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-extrabold text-brand">${esc(formatTimeRange(s.Jam_Mulai, s.Jam_Selesai))}</span>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">${esc(s.Kelas_Kelompok)}</span>
                  </div>
                  <p class="text-sm font-extrabold text-slate-900 mt-0.5">${esc(s.Mapel)}</p>
                  <p class="text-[11px] text-slate-500 mt-0.5">${pgj ? esc(pgj.Nama) : 'Tanpa Pengajar'}${rng ? ` • ${esc(rng.Nama_Ruang)}` : ''}</p>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `).join('')}
    </div>
  `;
}

/**
 * =========================================================================
 * 5. MODAL TAMBAH / EDIT SESI (DEFAULT KOSONG + AUTO +90 MENIT)
 * =========================================================================
 */
function openSesiModalEncoded(hari, tanggal, encKelas, encKat) {
  openSesiModal('', {
    hari: hari || '',
    tanggal: tanggal || '',
    kelas: encKelas ? decodeURIComponent(encKelas) : '',
    kategori: encKat ? decodeURIComponent(encKat) : ''
  });
}

function openSesiModal(idSesi = '', preset = {}) {
  if (STATE.user?.Role !== 'Admin') return;
  const { curW } = getFilteredWeekSessions();
  const s = idSesi ? (STATE.data?.Jadwal_Sesi || []).find(x => x.ID_Sesi === idSesi) : null;

  const visibleDays = getVisibleHariList();
  const defaultHari = s?.Hari || preset.hari || visibleDays[0];
  const defaultTgl = s?.Tanggal || preset.tanggal || curW.datesByHari[defaultHari] || curW.startDate;
  const defaultMulai = s?.Jam_Mulai || '15:00';
  const defaultSelesai = s?.Jam_Selesai || addMinutesToTime(defaultMulai, 90);

  // PENTING: Default Program & Pengajar dikosongkan bila membuat sesi baru (kecuali dari preset)
  const initProgram = s ? (s.Kategori || '') : (preset.kategori || '');
  const initPengajar = s ? (s.ID_Pengajar || '') : '';
  const initKelas = s ? (s.Kelas_Kelompok || '') : (preset.kelas || '');
  const initKlpId = s ? (s.ID_Kelompok || '') : (getKelompokByName(initKelas)?.ID_Kelompok || '');

  const klpList = getKelompokList()
    .filter(k => k.Status !== 'Nonaktif' || k.ID_Kelompok === initKlpId)
    .sort((a, b) => compareKelasNatural(a.Nama_Kelompok, b.Nama_Kelompok));
  const pgjList = (STATE.data?.Pengajar || [])
    .filter(p => p.Status !== 'Nonaktif' || p.ID_Pengajar === initPengajar)
    .sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));
  const rngList = (STATE.data?.Ruangan || []).filter(r => r.Status !== 'Nonaktif' || r.ID_Ruangan === s?.ID_Ruangan);
  const programNames = getProgramNames();

  const initKlpObj = initKlpId ? getKelompokById(initKlpId) : null;
  const initMapelHints = initKlpObj ? getKelompokMapelList(initKlpObj) : [];

  openModal(`
    <div class="p-5 sm:p-6 overflow-y-auto space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-lg font-extrabold text-slate-900">${s ? 'Edit Sesi Jadwal' : 'Tambah Sesi Jadwal'}</h3>
          <p class="text-[11px] text-slate-500">Disimpan ke Draft secara instan — klik "Simpan Semua" di halaman jadwal jika sudah selesai.</p>
        </div>
        <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>

      <form id="form-sesi" class="space-y-3 text-sm">
        <input type="hidden" name="ID_Sesi" value="${esc(s?.ID_Sesi || '')}" />

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Kelompok Belajar (Opsional)</label>
            <select id="sesi-klp-select" name="ID_Kelompok" onchange="onSesiKelompokChange(this.value)"
              class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              <option value="">— Pilih Kelompok / Ketik Manual —</option>
              ${klpList.map(k => `<option value="${esc(k.ID_Kelompok)}" ${k.ID_Kelompok === initKlpId ? 'selected' : ''}>${esc(k.Nama_Kelompok)}${k.Program ? ` (${esc(k.Program)})` : ''}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Kelas / Kelompok *</label>
            <input id="sesi-kelas-inp" name="Kelas_Kelompok" required value="${esc(initKelas)}" placeholder="Misal: 4A, 7B, 11 IPA"
              class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Program *</label>
            <select id="sesi-program-sel" name="Kategori" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              <option value="">-- Pilih Program --</option>
              ${programNames.map(p => `<option value="${esc(p)}" ${normKey(initProgram) === normKey(p) ? 'selected' : ''}>${esc(p)}</option>`).join('')}
              ${initProgram && !programNames.some(p => normKey(p) === normKey(initProgram)) ? `<option value="${esc(initProgram)}" selected>${esc(initProgram)}</option>` : ''}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Mata Pelajaran *</label>
            <input id="sesi-mapel-inp" name="Mapel" required list="sesi-mapel-list" value="${esc(s?.Mapel || '')}" placeholder="Matematika, Fisika, B. Inggris..."
              class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
            <datalist id="sesi-mapel-list">
              ${initMapelHints.map(m => `<option value="${esc(m)}"></option>`).join('')}
            </datalist>
            <div id="sesi-mapel-chips" class="flex flex-wrap gap-1 mt-1.5">
              ${initMapelHints.map(m => `<button type="button" onclick="document.getElementById('sesi-mapel-inp').value=this.dataset.m" data-m="${esc(m)}" class="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-brand-soft hover:text-brand text-[10px] font-bold text-slate-600">${esc(m)}</button>`).join('')}
            </div>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Hari *</label>
            <select id="sesi-hari-sel" name="Hari" onchange="onSesiHariChange(this.value, '${curW.key}')"
              class="w-full px-2.5 py-2 rounded-xl border border-slate-300 ring-brand">
              ${HARI_LIST.map(h => `<option value="${h}" ${h === defaultHari ? 'selected' : ''}>${h}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Tanggal *</label>
            <input id="sesi-tgl-inp" type="date" name="Tanggal" required value="${esc(defaultTgl)}"
              onchange="const el=document.getElementById('sesi-hari-sel'); if(el && this.value) el.value=getHariName(this.value);"
              class="w-full px-2.5 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Jam Mulai *</label>
            <input id="sesi-jam-mulai" type="time" name="Jam_Mulai" required value="${esc(defaultMulai)}"
              onchange="const endEl=document.getElementById('sesi-jam-selesai'); if(endEl && this.value) endEl.value=addMinutesToTime(this.value, 90);"
              class="w-full px-2.5 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Jam Selesai * <span class="text-[10px] text-slate-400">(+90m)</span></label>
            <input id="sesi-jam-selesai" type="time" name="Jam_Selesai" required value="${esc(defaultSelesai)}"
              class="w-full px-2.5 py-2 rounded-xl border border-slate-300 ring-brand" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Pengajar *</label>
            <select id="sesi-pengajar-sel" name="ID_Pengajar" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              <option value="">-- Pilih Pengajar --</option>
              ${pgjList.map(p => `<option value="${esc(p.ID_Pengajar)}" ${p.ID_Pengajar === initPengajar ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Ruangan</label>
            <select id="sesi-ruang-sel" name="ID_Ruangan" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              <option value="">— Tanpa Ruangan —</option>
              ${rngList.map(r => `<option value="${esc(r.ID_Ruangan)}" ${r.ID_Ruangan === s?.ID_Ruangan ? 'selected' : ''}>${esc(r.Nama_Ruang)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Status Sesi</label>
            <select name="Status_Sesi" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand">
              ${['Terjadwal', 'Selesai', 'Kosong / Libur'].map(st => `<option value="${st}" ${(s?.Status_Sesi || 'Terjadwal') === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Catatan Internal (Opsional)</label>
          <input name="Catatan" value="${esc(s?.Catatan || '')}" placeholder="Catatan tambahan sesi..."
            class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <div class="flex gap-2">
            ${s ? `
              <button type="button" onclick="deleteSesiDraft('${esc(s.ID_Sesi)}')" class="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold">Hapus</button>
              <button type="button" onclick="closeModal(); openAbsensiModal('${esc(s.ID_Sesi)}');" class="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold">Absensi</button>
            ` : ''}
          </div>
          <div class="flex gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-extrabold">Terapkan ke Draft</button>
          </div>
        </div>
      </form>
    </div>
  `, 'max-w-2xl');

  document.getElementById('form-sesi').onsubmit = (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    if (timeToMin(fd.Jam_Selesai) <= timeToMin(fd.Jam_Mulai)) {
      return showToast('Jam Selesai harus lebih besar dari Jam Mulai.', 'warning');
    }
    const rowData = {
      ID_Sesi: fd.ID_Sesi || '',
      Minggu_Ke: buildWeekObj(parseYMD(fd.Tanggal)).key,
      Tanggal: fd.Tanggal,
      Hari: fd.Hari || getHariName(fd.Tanggal),
      Jam_Mulai: fd.Jam_Mulai,
      Jam_Selesai: fd.Jam_Selesai,
      Kategori: fd.Kategori,
      ID_Kelompok: fd.ID_Kelompok || '',
      Kelas_Kelompok: fd.Kelas_Kelompok.trim(),
      Mapel: fd.Mapel.trim(),
      ID_Pengajar: fd.ID_Pengajar,
      ID_Ruangan: fd.ID_Ruangan || '',
      Status_Sesi: fd.Status_Sesi || 'Terjadwal',
      Catatan: fd.Catatan || ''
    };

    if (rowData.ID_Sesi) {
      stageDraftUpdateSesi(rowData.ID_Sesi, rowData);
    } else {
      stageDraftCreateSesi(rowData);
    }
    closeModal();
    renderCurrentTab();
    showToast('Sesi diterapkan ke Draft. Klik "Simpan Semua" jika sudah selesai.', 'info');
  };
}

function onSesiHariChange(hari, weekKey) {
  const w = buildWeekObj(parseYMD(weekKey));
  const tglEl = document.getElementById('sesi-tgl-inp');
  if (tglEl && w.datesByHari[hari]) tglEl.value = w.datesByHari[hari];
}

function onSesiKelompokChange(idKelompok) {
  const klp = getKelompokById(idKelompok);
  if (!klp) return;
  const clsEl = document.getElementById('sesi-kelas-inp');
  const prgEl = document.getElementById('sesi-program-sel');
  const pgjEl = document.getElementById('sesi-pengajar-sel');
  const rngEl = document.getElementById('sesi-ruang-sel');
  const listEl = document.getElementById('sesi-mapel-list');
  const chipsEl = document.getElementById('sesi-mapel-chips');

  if (clsEl) clsEl.value = klp.Nama_Kelompok || '';
  if (prgEl && klp.Program) prgEl.value = klp.Program;
  if (pgjEl && klp.Default_Pengajar) pgjEl.value = klp.Default_Pengajar;
  if (rngEl && klp.Default_Ruangan) rngEl.value = klp.Default_Ruangan;

  const mapels = getKelompokMapelList(klp);
  if (listEl) listEl.innerHTML = mapels.map(m => `<option value="${esc(m)}"></option>`).join('');
  if (chipsEl) {
    chipsEl.innerHTML = mapels.map(m =>
      `<button type="button" onclick="document.getElementById('sesi-mapel-inp').value=this.dataset.m" data-m="${esc(m)}" class="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-brand-soft hover:text-brand text-[10px] font-bold text-slate-600">${esc(m)}</button>`
    ).join('');
  }
}

function deleteSesiDraft(idSesi) {
  openConfirmModal('Hapus Sesi dari Jadwal?', 'Sesi akan ditandai untuk dihapus di Draft.', () => {
    stageDraftDeleteSesi(idSesi);
    closeModal();
    renderCurrentTab();
    showToast('Sesi dihapus dari Draft.', 'info');
  }, 'Hapus');
}

function copyWeekFromPrevious() {
  const { curW } = getFilteredWeekSessions();
  const prevW = buildWeekObj(addDays(parseYMD(curW.key), -7));
  const prevSessions = (STATE.data?.Jadwal_Sesi || []).filter(s => s.Tanggal >= prevW.startDate && s.Tanggal <= prevW.endDate);
  if (prevSessions.length === 0) {
    return showToast(`Tidak ada jadwal pada minggu lalu (${prevW.label}).`, 'warning');
  }

  openConfirmModal(
    'Salin Jadwal dari Minggu Lalu?',
    `Sebanyak ${prevSessions.length} sesi dari ${prevW.label} akan disalin ke ${curW.label} sebagai Draft (status di-reset ke Terjadwal).`,
    () => {
      prevSessions.forEach(s => {
        const hari = s.Hari || getHariName(s.Tanggal);
        stageDraftCreateSesi({
          Minggu_Ke: curW.key,
          Tanggal: curW.datesByHari[hari] || curW.startDate,
          Hari: hari,
          Jam_Mulai: s.Jam_Mulai,
          Jam_Selesai: s.Jam_Selesai,
          Kategori: s.Kategori,
          ID_Kelompok: s.ID_Kelompok,
          Kelas_Kelompok: s.Kelas_Kelompok,
          Mapel: s.Mapel,
          ID_Pengajar: s.ID_Pengajar,
          ID_Ruangan: s.ID_Ruangan,
          Status_Sesi: 'Terjadwal',
          Catatan: s.Catatan || ''
        });
      });
      renderCurrentTab();
      showToast(`${prevSessions.length} sesi disalin ke Draft. Klik "Simpan Semua" untuk menyimpan.`);
    },
    'Ya, Salin ke Draft'
  );
}

/**
 * =========================================================================
 * 6. EXPORT JADWAL (PNG, PDF, WA — LOGO PASTI TAMPIL VIA DATA URL)
 * =========================================================================
 */
function buildScheduleExportDocumentHTML(curW, filtered) {
  const st = STATE.data?.Setting || {};
  const logoSrc = getLogoSrc();
  const subFilters = [
    STATE.filters.kategori ? `Program: ${STATE.filters.kategori}` : '',
    STATE.filters.kelas ? `Kelas: ${STATE.filters.kelas}` : '',
    STATE.filters.pengajar ? `Pengajar: ${(STATE.data?.Pengajar || []).find(p => p.ID_Pengajar === STATE.filters.pengajar)?.Nama || ''}` : ''
  ].filter(Boolean).join(' • ');

  return `
    <div style="font-family:'Plus Jakarta Sans',Arial,sans-serif; color:#0f172a;">
      <div style="display:flex; align-items:center; justify-content:space-between; border-bottom:3px solid #0f172a; padding-bottom:14px; margin-bottom:18px;">
        <div style="display:flex; align-items:center; gap:14px;">
          ${logoSrc ? `<img src="${esc(logoSrc)}" style="width:62px; height:62px; object-fit:contain; border-radius:12px; border:1px solid #e2e8f0; background:#fff; padding:4px;" />` : ''}
          <div>
            <div style="font-size:22px; font-weight:800; line-height:1.15;">${esc(st.Nama_Bimbel || 'BIMBEL PLATINUM')}</div>
            <div style="font-size:13px; font-weight:700; color:#475569; margin-top:3px;">
              JADWAL KBM MINGGUAN ${st.Tahun_Ajaran ? `• TA ${esc(st.Tahun_Ajaran)}` : ''}
            </div>
            ${subFilters ? `<div style="font-size:11px; font-weight:700; color:#1d4ed8; margin-top:2px;">${esc(subFilters)}</div>` : ''}
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase;">Periode Minggu</div>
          <div style="font-size:15px; font-weight:800; color:#0f172a; margin-top:2px;">${esc(curW.label)}</div>
          <div style="font-size:11px; color:#64748b; margin-top:2px;">Format Jam: ${getTimeFormat() === '12h' ? 'AM/PM' : '24 Jam'}</div>
        </div>
      </div>

      ${buildScheduleTablesByProgramHTML(curW, filtered, { readOnly: true, forExport: true })}
      ${renderTeacherLegendHTML(filtered)}
    </div>
  `;
}

async function exportSchedulePNG() {
  const { curW, filtered } = getFilteredWeekSessions();
  if (filtered.length === 0) return showToast('Tidak ada jadwal untuk diekspor.', 'warning');
  try {
    showLoading(true, 'Menyiapkan gambar jadwal (PNG)...');
    await ensureLogoDataUrlReady();
    const html = buildScheduleExportDocumentHTML(curW, filtered);
    const canvas = await renderOffscreenToCanvas(html, isSundayVisible() ? 1360 : 1220);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `Jadwal_${curW.key}${STATE.filters.kelas ? '_' + STATE.filters.kelas.replace(/\s+/g, '') : ''}.png`;
    a.click();
    showToast('Gambar jadwal PNG berhasil diunduh!');
  } catch (err) {
    showToast('Gagal export PNG: ' + err.message, 'error');
  } finally {
    showLoading(false);
  }
}

async function exportSchedulePDF() {
  const { curW, filtered } = getFilteredWeekSessions();
  if (filtered.length === 0) return showToast('Tidak ada jadwal untuk diekspor.', 'warning');
  try {
    showLoading(true, 'Menyiapkan file PDF jadwal...');
    await ensureLogoDataUrlReady();
    const html = buildScheduleExportDocumentHTML(curW, filtered);
    const canvas = await renderOffscreenToCanvas(html, isSundayVisible() ? 1360 : 1220);
    exportCanvasToPDF(canvas, `Jadwal_${curW.key}.pdf`, { orientation: 'landscape' });
    showToast('PDF jadwal berhasil diunduh!');
  } catch (err) {
    showToast('Gagal export PDF: ' + err.message, 'error');
  } finally {
    showLoading(false);
  }
}

function copyScheduleWA() {
  const { curW, filtered } = getFilteredWeekSessions();
  if (filtered.length === 0) return showToast('Tidak ada jadwal untuk disalin.', 'warning');
  const st = STATE.data?.Setting || {};
  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[p.ID_Pengajar] = p.Nama; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[r.ID_Ruangan] = r.Nama_Ruang; });

  const lines = [
    `*JADWAL KBM — ${st.Nama_Bimbel || 'BIMBEL PLATINUM'}*`,
    `Periode: ${curW.label}`,
    STATE.filters.kelas ? `Kelas: ${STATE.filters.kelas}` : '',
    ''
  ].filter((x, i) => i === 3 || x);

  const groups = getOrderedProgramGroups(filtered);
  const visibleDays = getVisibleHariList();

  groups.forEach(grp => {
    lines.push(`*=== ${grp.name.toUpperCase()} ===*`);
    visibleDays.forEach(h => {
      const ds = grp.sessions
        .filter(s => (s.Hari || getHariName(s.Tanggal)) === h)
        .sort((a, b) => compareKelasNatural(a.Kelas_Kelompok, b.Kelas_Kelompok) || (a.Jam_Mulai || '').localeCompare(b.Jam_Mulai || ''));
      if (ds.length === 0) return;
      lines.push(`*${h}, ${formatShortDate(curW.datesByHari[h])}*`);
      ds.forEach(s => {
        const pgj = pgjMap[s.ID_Pengajar] || '-';
        const rng = rngMap[s.ID_Ruangan] ? ` (${rngMap[s.ID_Ruangan]})` : '';
        lines.push(`• ${s.Kelas_Kelompok} | ${formatTimeRange(s.Jam_Mulai, s.Jam_Selesai)} | ${s.Mapel} — ${pgj}${rng}`);
      });
    });
    lines.push('');
  });

  copyText(lines.join('\n').trim(), 'Teks jadwal WA berhasil disalin!');
}

/**
 * =========================================================================
 * 7. ABSENSI & JURNAL (OTOMATIS FILTER SISWA BERDASARKAN MAPEL SESI)
 * =========================================================================
 */
function renderAbsensiHTML() {
  const isAdmin = STATE.user?.Role === 'Admin';
  const weeks = getAvailableWeeks();
  let curW = weeks.find(w => w.key === STATE.filters.absenWeekKey);
  if (!curW) {
    curW = getCurrentWeekObj();
    STATE.filters.absenWeekKey = curW.key;
  }

  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[p.ID_Pengajar] = p; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[r.ID_Ruangan] = r; });

  const absBySesi = {};
  (STATE.data?.Absensi || []).forEach(a => {
    if (!absBySesi[a.ID_Sesi]) absBySesi[a.ID_Sesi] = [];
    absBySesi[a.ID_Sesi].push(a);
  });

  let sessions = (STATE.data?.Jadwal_Sesi || []).filter(s =>
    s.Tanggal >= curW.startDate &&
    s.Tanggal <= curW.endDate &&
    s.Status_Sesi !== 'Kosong / Libur'
  );
  if (!isAdmin) sessions = sessions.filter(s => s.ID_Pengajar === STATE.user.ID_Pengajar);
  if (STATE.filters.absenStatus === 'belum') sessions = sessions.filter(s => s.Status_Sesi !== 'Selesai');
  if (STATE.filters.absenStatus === 'selesai') sessions = sessions.filter(s => s.Status_Sesi === 'Selesai');

  sessions.sort((a, b) => (a.Tanggal + a.Jam_Mulai).localeCompare(b.Tanggal + b.Jam_Mulai));

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
      <div class="flex flex-wrap items-center gap-2">
        <select onchange="STATE.filters.absenWeekKey=this.value; renderCurrentTab()"
          class="px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-bold ring-brand">
          ${weeks.map(w => `<option value="${w.key}" ${w.key === curW.key ? 'selected' : ''}>${esc(w.label)}</option>`).join('')}
        </select>
        <select onchange="STATE.filters.absenStatus=this.value; renderCurrentTab()"
          class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Status</option>
          <option value="belum" ${STATE.filters.absenStatus === 'belum' ? 'selected' : ''}>Belum Diabsen</option>
          <option value="selesai" ${STATE.filters.absenStatus === 'selesai' ? 'selected' : ''}>Sudah Diabsen</option>
        </select>
      </div>
      <p class="text-xs font-semibold text-slate-500">Menampilkan <b>${sessions.length}</b> sesi KBM</p>
    </div>

    ${sessions.length === 0 ? `
      <div class="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
        Tidak ada sesi ditemukan pada minggu & filter ini.
      </div>
    ` : `
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        ${sessions.map(s => {
          const pgj = pgjMap[s.ID_Pengajar];
          const rng = rngMap[s.ID_Ruangan];
          const isDone = s.Status_Sesi === 'Selesai';
          const sAbs = absBySesi[s.ID_Sesi] || [];
          const hadirCnt = sAbs.filter(a => a.Status_Absen === 'Hadir').length;
          const eligibleCnt = getMembersOfKelompok(s).length;
          const jurnal = sAbs.find(a => a.Jurnal_Materi)?.Jurnal_Materi || '';

          return `
            <div class="bg-white rounded-2xl border ${isDone ? 'border-emerald-200' : 'border-slate-200'} p-4 shadow-xs flex flex-col justify-between gap-3">
              <div class="space-y-1.5">
                <div class="flex items-start justify-between gap-2">
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">${esc(s.Kategori || 'Umum')}</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${isDone ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}">
                    ${isDone ? `✓ Hadir ${hadirCnt}/${sAbs.length}` : `Belum (${eligibleCnt} siswa)`}
                  </span>
                </div>
                <h4 class="text-sm font-extrabold text-slate-900">${esc(s.Kelas_Kelompok)} • ${esc(s.Mapel)}</h4>
                <p class="text-xs text-slate-500">${esc(s.Hari || getHariName(s.Tanggal))}, ${esc(formatShortDate(s.Tanggal))} • ${esc(formatTimeRange(s.Jam_Mulai, s.Jam_Selesai))}</p>
                <p class="text-xs text-slate-600 font-semibold">${pgj ? esc(pgj.Nama) : '-'}${rng ? ` • ${esc(rng.Nama_Ruang)}` : ''}</p>
                ${jurnal ? `<p class="text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-100 line-clamp-2"><b>Materi:</b> ${esc(jurnal)}</p>` : ''}
              </div>
              <button onclick="openAbsensiModal('${esc(s.ID_Sesi)}')"
                class="w-full py-2 rounded-xl text-xs font-extrabold transition ${isDone ? 'bg-slate-100 hover:bg-slate-200 text-slate-800' : 'bg-brand hover-brand text-white'}">
                ${isDone ? 'Lihat / Ubah Absensi' : 'Isi Absensi & Jurnal'}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;
}

function openAbsensiModal(idSesi) {
  const sesi = (STATE.data?.Jadwal_Sesi || []).find(s => s.ID_Sesi === idSesi);
  if (!sesi) return showToast('Sesi tidak ditemukan.', 'error');
  if (String(idSesi).startsWith('DRAFT-')) {
    return showToast('Simpan jadwal Draft terlebih dahulu sebelum mengisi absensi.', 'warning');
  }

  const klp = resolveKelompok(sesi);
  const existingAbs = (STATE.data?.Absensi || []).filter(a => a.ID_Sesi === idSesi);
  const existingMap = new Map(existingAbs.map(a => [a.ID_Murid, a]));
  const muridMap = {};
  (STATE.data?.Murid || []).forEach(m => { muridMap[m.ID_Murid] = m; });

  // Anggota yang mengambil mapel sesi ini
  const eligible = getMembersOfKelompok(sesi);
  const allGroupMembers = klp ? getMembersOfKelompok(klp, '') : eligible;
  const excludedByMapel = allGroupMembers.filter(m => !eligible.some(e => e.ID_Murid === m.ID_Murid));

  const rows = [];
  const seen = new Set();

  // 1. Anggota tetap sesuai mapel
  eligible.forEach(m => {
    seen.add(m.ID_Murid);
    const ex = existingMap.get(m.ID_Murid);
    rows.push({
      ID_Murid: m.ID_Murid,
      Nama: m.Nama,
      Status_Absen: ex ? ex.Status_Absen : 'Hadir',
      Tipe_Peserta: ex ? (ex.Tipe_Peserta || 'Tetap') : 'Tetap'
    });
  });

  // 2. Siswa tambahan / tamu / pengecualian yang sudah terabsen sebelumnya
  existingAbs.forEach(a => {
    if (seen.has(a.ID_Murid)) return;
    seen.add(a.ID_Murid);
    const m = muridMap[a.ID_Murid];
    rows.push({
      ID_Murid: a.ID_Murid,
      Nama: m ? m.Nama : a.ID_Murid,
      Status_Absen: a.Status_Absen || 'Hadir',
      Tipe_Peserta: a.Tipe_Peserta || 'Tamu / Pengganti'
    });
  });

  const jurnalInit = existingAbs.find(a => a.Jurnal_Materi)?.Jurnal_Materi || '';

  window.__absModal = {
    idSesi,
    sesi,
    klp,
    jurnal: jurnalInit,
    excludedByMapel,
    rows
  };

  openModal(buildAbsensiModalInnerHTML(), 'max-w-2xl');
}

function buildAbsensiModalInnerHTML() {
  const st = window.__absModal;
  if (!st) return '';
  const { sesi, klp, rows, excludedByMapel } = st;
  const includedIds = new Set(rows.map(r => r.ID_Murid));

  const otherStudents = (STATE.data?.Murid || [])
    .filter(m => m.Status !== 'Nonaktif' && !includedIds.has(m.ID_Murid))
    .sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));

  return `
    <div class="p-5 sm:p-6 overflow-y-auto space-y-4">
      <div class="flex items-start justify-between gap-2">
        <div>
          <h3 class="text-lg font-extrabold text-slate-900">Absensi & Jurnal Materi</h3>
          <p class="text-xs font-semibold text-slate-500">
            ${esc(sesi.Kelas_Kelompok)} • <b>${esc(sesi.Mapel)}</b> • ${esc(sesi.Hari || getHariName(sesi.Tanggal))}, ${esc(formatFullDate(sesi.Tanggal))} (${esc(formatTimeRange(sesi.Jam_Mulai, sesi.Jam_Selesai))})
          </p>
        </div>
        <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>

      ${excludedByMapel.length > 0 ? `
        <div class="px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-semibold">
          ℹ️ ${excludedByMapel.length} anggota kelompok (${excludedByMapel.map(m => esc(m.Nama)).join(', ')}) otomatis disembunyikan karena tidak mengambil mapel <b>${esc(sesi.Mapel)}</b>. Anda tetap bisa menambahkan mereka lewat pilihan "Tambah Siswa Lain" di bawah jika ikut sesi ini.
        </div>
      ` : ''}

      <div class="flex items-center justify-between gap-2">
        <p class="text-xs font-extrabold text-slate-700">Daftar Peserta (${rows.length} siswa)</p>
        <button type="button" onclick="markAllAbsensiHadir()" class="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
          ✓ Hadir Semua
        </button>
      </div>

      <div class="space-y-2 max-h-64 overflow-y-auto pr-1">
        ${rows.length === 0 ? `
          <p class="text-xs text-slate-400 text-center py-6 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            Belum ada siswa terdaftar di kelompok/mapel ini. Tambahkan siswa di bawah.
          </p>
        ` : rows.map((r, idx) => `
          <div class="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="text-xs sm:text-sm font-extrabold text-slate-900 truncate">${esc(r.Nama)}</p>
              ${r.Tipe_Peserta !== 'Tetap' ? `<span class="text-[10px] font-bold text-amber-700">${esc(r.Tipe_Peserta)}</span>` : ''}
            </div>
            <div class="flex flex-wrap items-center gap-1">
              ${ABSEN_OPTIONS.map(opt => {
                const active = r.Status_Absen === opt;
                const cls = active
                  ? (opt === 'Hadir' ? 'bg-emerald-600 text-white' : (opt === 'Alpa' ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'))
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100';
                return `<button type="button" onclick="setAbsenRowStatus(${idx}, '${opt}')" class="px-2 py-1 rounded-lg text-[10px] font-bold transition ${cls}">${opt === 'Izin (Pengganti)' ? 'Izin+Ganti' : opt}</button>`;
              }).join('')}
              ${r.Tipe_Peserta !== 'Tetap' ? `<button type="button" onclick="removeAbsenRow(${idx})" title="Hapus dari daftar" class="p-1 text-rose-500 hover:text-rose-700"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>` : ''}
            </div>
          </div>
        `).join('')}
      </div>

      <!-- Tambah Siswa Lain / Trial Cepat -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
        <div class="flex gap-1.5">
          <select id="abs-add-student-sel" class="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs ring-brand">
            <option value="">+ Tambah Siswa Lain / Pengganti...</option>
            ${otherStudents.map(m => `<option value="${esc(m.ID_Murid)}">${esc(m.Nama)}${m.Kelas_Kelompok ? ` (${esc(m.Kelas_Kelompok)})` : ''}</option>`).join('')}
          </select>
          <button type="button" onclick="addExistingStudentToAbsensi()" class="px-3 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-bold shrink-0">Tambah</button>
        </div>
        <div class="flex gap-1.5">
          <input id="abs-quick-murid-inp" placeholder="+ Murid baru (Trial cepat)..." class="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs ring-brand" />
          <button type="button" onclick="quickAddMuridFromAbsensi()" class="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold shrink-0">Daftar</button>
        </div>
      </div>

      <div>
        <label class="block text-xs font-bold text-slate-600 mb-1">Jurnal Materi / Catatan Mengajar</label>
        <textarea id="abs-jurnal-inp" rows="2" oninput="if(window.__absModal) window.__absModal.jurnal=this.value"
          placeholder="Tuliskan materi yang dibahas hari ini..."
          class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm ring-brand">${esc(st.jurnal)}</textarea>
      </div>

      <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
        <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
        <button type="button" onclick="submitAbsensiModal()" class="px-5 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-extrabold">Simpan Absensi</button>
      </div>
    </div>
  `;
}

function setAbsenRowStatus(idx, status) {
  if (!window.__absModal || !window.__absModal.rows[idx]) return;
  window.__absModal.rows[idx].Status_Absen = status;
  updateModalContent(buildAbsensiModalInnerHTML());
}

function markAllAbsensiHadir() {
  if (!window.__absModal) return;
  window.__absModal.rows.forEach(r => { r.Status_Absen = 'Hadir'; });
  updateModalContent(buildAbsensiModalInnerHTML());
}

function removeAbsenRow(idx) {
  if (!window.__absModal) return;
  window.__absModal.rows.splice(idx, 1);
  updateModalContent(buildAbsensiModalInnerHTML());
}

function addExistingStudentToAbsensi() {
  const sel = document.getElementById('abs-add-student-sel');
  if (!sel || !sel.value || !window.__absModal) return;
  const m = (STATE.data?.Murid || []).find(x => x.ID_Murid === sel.value);
  if (!m) return;
  window.__absModal.rows.push({
    ID_Murid: m.ID_Murid,
    Nama: m.Nama,
    Status_Absen: 'Hadir',
    Tipe_Peserta: 'Tamu / Pengganti'
  });
  updateModalContent(buildAbsensiModalInnerHTML());
}

async function quickAddMuridFromAbsensi() {
  const inp = document.getElementById('abs-quick-murid-inp');
  const nama = String(inp?.value || '').trim();
  if (!nama || !window.__absModal) return showToast('Ketik nama murid baru terlebih dahulu.', 'warning');
  const { sesi, klp } = window.__absModal;

  try {
    const res = await apiPost('quickAddMurid', {
      Nama: nama,
      Kelas_Kelompok: sesi.Kelas_Kelompok || '',
      Program: sesi.Kategori || '',
      ID_Kelompok: klp?.ID_Kelompok || ''
    }, { loadingText: 'Mendaftarkan murid baru...' });

    if (res && res.murid) {
      patchLocalTableRow('Murid', 'ID_Murid', res.murid);
      if (res.kelompok) patchLocalTableRow('Kelompok', 'ID_Kelompok', res.kelompok);
      window.__absModal.rows.push({
        ID_Murid: res.murid.ID_Murid,
        Nama: res.murid.Nama,
        Status_Absen: 'Hadir',
        Tipe_Peserta: 'Trial / Baru'
      });
      updateModalContent(buildAbsensiModalInnerHTML());
      showToast(`${res.murid.Nama} berhasil ditambahkan!`);
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function submitAbsensiModal() {
  const st = window.__absModal;
  if (!st) return;
  try {
    const res = await apiPost('saveAbsensiBatch', {
      idSesi: st.idSesi,
      tanggal: st.sesi.Tanggal,
      jurnal: st.jurnal || '',
      actor: STATE.user?.Nama_Tampil || '',
      items: st.rows.map(r => ({
        ID_Murid: r.ID_Murid,
        Status_Absen: r.Status_Absen,
        Tipe_Peserta: r.Tipe_Peserta
      }))
    }, { loadingText: 'Menyimpan absensi...' });

    // Update memori langsung -> modal tutup instan tanpa reload penuh!
    STATE.data.Absensi = (STATE.data.Absensi || []).filter(a => a.ID_Sesi !== st.idSesi);
    if (res && Array.isArray(res.savedAbsensi)) {
      STATE.data.Absensi.push(...res.savedAbsensi);
    }
    const jIdx = (STATE.data.Jadwal_Sesi || []).findIndex(s => s.ID_Sesi === st.idSesi);
    if (jIdx >= 0) STATE.data.Jadwal_Sesi[jIdx].Status_Sesi = 'Selesai';
    saveDataCache();

    window.__absModal = null;
    closeModal();
    renderCurrentTab();
    showToast('Absensi & jurnal berhasil disimpan!');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/**
 * =========================================================================
 * 8. MENU REKAP (KEHADIRAN, PROGRAM & MAPEL, JURNAL, SESI PENGAJAR)
 * =========================================================================
 */
function getRekapDateBounds() {
  const range = STATE.filters.rekapRange || 'minggu_ini';
  const today = new Date();
  if (range === 'minggu_ini') {
    const w = getCurrentWeekObj();
    return { start: w.startDate, end: w.endDate, label: `Minggu Ini (${w.label})` };
  }
  if (range === 'bulan_ini') {
    const ym = toYMD(today).slice(0, 7);
    return { start: `${ym}-01`, end: `${ym}-31`, label: `Bulan ${formatBulanNama(ym)}` };
  }
  return { start: '0000-01-01', end: '9999-12-31', label: 'Semua Waktu' };
}

function renderRekapHTML() {
  const tab = STATE.filters.rekapTab || 'kehadiran';
  const tabs = [
    { id: 'kehadiran', label: 'Kehadiran Siswa' },
    { id: 'program', label: 'Program, Kelompok & Mapel' },
    { id: 'jurnal', label: 'Jurnal Materi' },
    { id: 'sesi', label: 'Sesi Pengajar' }
  ];

  let body = '';
  if (tab === 'kehadiran') body = renderRekapKehadiranHTML();
  else if (tab === 'program') body = renderRekapProgramMapelHTML();
  else if (tab === 'jurnal') body = renderRekapJurnalHTML();
  else body = renderRekapSesiPengajarHTML();

  return `
    <div class="flex flex-wrap gap-1.5 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs">
      ${tabs.map(t => `
        <button onclick="STATE.filters.rekapTab='${t.id}'; renderCurrentTab()"
          class="px-3.5 py-2 rounded-xl text-xs font-bold transition ${tab === t.id ? 'bg-brand text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'}">
          ${esc(t.label)}
        </button>
      `).join('')}
    </div>
    ${body}
  `;
}

function renderRekapKehadiranHTML() {
  const bounds = getRekapDateBounds();
  const q = normKey(STATE.filters.rekapSearch);
  const absList = (STATE.data?.Absensi || []).filter(a => a.Tanggal >= bounds.start && a.Tanggal <= bounds.end);

  const summaryMap = new Map();
  (STATE.data?.Murid || []).forEach(m => {
    summaryMap.set(m.ID_Murid, { murid: m, Hadir: 0, Izin: 0, Ganti: 0, Alpa: 0, total: 0 });
  });

  absList.forEach(a => {
    if (!summaryMap.has(a.ID_Murid)) {
      summaryMap.set(a.ID_Murid, { murid: { ID_Murid: a.ID_Murid, Nama: a.ID_Murid, Kelas_Kelompok: '-', Program: '-' }, Hadir: 0, Izin: 0, Ganti: 0, Alpa: 0, total: 0 });
    }
    const row = summaryMap.get(a.ID_Murid);
    if (a.Status_Absen === 'Hadir') row.Hadir++;
    else if (a.Status_Absen === 'Izin') row.Izin++;
    else if (a.Status_Absen === 'Izin (Pengganti)') row.Ganti++;
    else if (a.Status_Absen === 'Alpa') row.Alpa++;
    row.total++;
  });

  const rows = Array.from(summaryMap.values())
    .filter(r => r.total > 0)
    .filter(r => !q || normKey(r.murid.Nama).includes(q) || normKey(r.murid.Kelas_Kelompok).includes(q))
    .sort((a, b) => compareKelasNatural(a.murid.Kelas_Kelompok, b.murid.Kelas_Kelompok) || String(a.murid.Nama).localeCompare(String(b.murid.Nama)));

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
      <div class="flex flex-wrap gap-2 flex-1">
        <select onchange="STATE.filters.rekapRange=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold ring-brand">
          <option value="minggu_ini" ${STATE.filters.rekapRange === 'minggu_ini' ? 'selected' : ''}>Minggu Ini</option>
          <option value="bulan_ini" ${STATE.filters.rekapRange === 'bulan_ini' ? 'selected' : ''}>Bulan Ini</option>
          <option value="semua" ${STATE.filters.rekapRange === 'semua' ? 'selected' : ''}>Semua Waktu</option>
        </select>
        <input id="rekap-kehadiran-search" type="search" value="${esc(STATE.filters.rekapSearch)}" placeholder="Cari nama murid / kelas..."
          oninput="STATE.filters.rekapSearch=this.value; renderCurrentTab()"
          class="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand" />
      </div>
      <button onclick="exportRekapKehadiranCSV()" class="px-3.5 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold">Export CSV</button>
    </div>

    <div class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
      <table class="w-full text-xs">
        <thead class="bg-slate-900 text-white">
          <tr>
            <th class="p-3 text-left">Nama Murid</th>
            <th class="p-3 text-left">Kelas / Program</th>
            <th class="p-3 text-center">Hadir</th>
            <th class="p-3 text-center">Izin</th>
            <th class="p-3 text-center">Izin+Ganti</th>
            <th class="p-3 text-center">Alpa</th>
            <th class="p-3 text-center">Total</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          ${rows.length === 0 ? `<tr><td colspan="7" class="p-8 text-center text-slate-400">Belum ada data absensi pada ${esc(bounds.label)}.</td></tr>` : rows.map(r => `
            <tr class="hover:bg-slate-50">
              <td class="p-3 font-bold text-slate-900">${esc(r.murid.Nama)}</td>
              <td class="p-3 text-slate-600">${esc(r.murid.Kelas_Kelompok || '-')} ${r.murid.Program ? `• ${esc(r.murid.Program)}` : ''}</td>
              <td class="p-3 text-center font-extrabold text-emerald-700">${r.Hadir}</td>
              <td class="p-3 text-center font-bold text-amber-700">${r.Izin}</td>
              <td class="p-3 text-center font-bold text-blue-700">${r.Ganti}</td>
              <td class="p-3 text-center font-bold text-rose-600">${r.Alpa}</td>
              <td class="p-3 text-center font-extrabold text-slate-900">${r.total}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function exportRekapKehadiranCSV() {
  const bounds = getRekapDateBounds();
  const absList = (STATE.data?.Absensi || []).filter(a => a.Tanggal >= bounds.start && a.Tanggal <= bounds.end);
  const muridMap = {};
  (STATE.data?.Murid || []).forEach(m => { muridMap[m.ID_Murid] = m; });
  const map = new Map();
  absList.forEach(a => {
    if (!map.has(a.ID_Murid)) map.set(a.ID_Murid, { m: muridMap[a.ID_Murid] || { Nama: a.ID_Murid }, Hadir: 0, Izin: 0, Ganti: 0, Alpa: 0 });
    const o = map.get(a.ID_Murid);
    if (a.Status_Absen === 'Hadir') o.Hadir++;
    else if (a.Status_Absen === 'Izin') o.Izin++;
    else if (a.Status_Absen === 'Izin (Pengganti)') o.Ganti++;
    else if (a.Status_Absen === 'Alpa') o.Alpa++;
  });
  const rows = Array.from(map.values()).map(o => [
    o.m.Nama, o.m.Kelas_Kelompok || '-', o.m.Program || '-', o.Hadir, o.Izin, o.Ganti, o.Alpa, o.Hadir + o.Izin + o.Ganti + o.Alpa
  ]);
  exportCSV(`Rekap_Kehadiran_${STATE.filters.rekapRange}.csv`, ['Nama Murid', 'Kelas', 'Program', 'Hadir', 'Izin', 'Izin (Pengganti)', 'Alpa', 'Total'], rows);
}

/**
 * =========================================================================
 * 9. REKAP PROGRAM -> KELOMPOK BELAJAR -> SISWA -> MAPEL YANG DIAMBIL
 * =========================================================================
 */
function buildRekapProgramData() {
  const prgFilter = STATE.filters.rekapProgram || '';
  const q = normKey(STATE.filters.rekapSearch);
  const prgConfigs = getProgramConfigList();
  const orderMap = new Map();
  prgConfigs.forEach((p, idx) => orderMap.set(normKey(p.name), { idx, cfg: p }));

  const muridMap = {};
  (STATE.data?.Murid || []).forEach(m => { muridMap[m.ID_Murid] = m; });

  const groupedByProg = new Map();
  const assignedStudentIds = new Set();

  getKelompokList()
    .filter(k => k.Status !== 'Nonaktif')
    .forEach(k => {
      const progName = String(k.Program || '').trim() || 'Belum Ada Program';
      if (prgFilter && normKey(progName) !== normKey(prgFilter)) return;

      const mapelsKlp = getKelompokMapelList(k);
      const members = parseIdList(k.Anggota_IDs)
        .map(id => muridMap[id])
        .filter(m => m && m.Status !== 'Nonaktif')
        .sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)))
        .map(m => {
          assignedStudentIds.add(m.ID_Murid);
          const customMapels = getMuridMapelInKelompok(k, m.ID_Murid);
          const isCustom = Array.isArray(customMapels) && customMapels.length > 0;
          const displayMapels = isCustom ? customMapels : mapelsKlp;
          return {
            murid: m,
            isCustom,
            mapels: displayMapels,
            labelText: isCustom
              ? customMapels.join(', ')
              : (mapelsKlp.length ? `Semua Mapel (${mapelsKlp.join(', ')})` : 'Semua Mapel')
          };
        });

      const filteredMembers = q
        ? members.filter(item =>
            normKey(item.murid.Nama).includes(q) ||
            normKey(k.Nama_Kelompok).includes(q) ||
            normKey(progName).includes(q) ||
            normKey(item.labelText).includes(q)
          )
        : members;

      if (q && filteredMembers.length === 0 && !normKey(k.Nama_Kelompok).includes(q)) return;

      const pk = normKey(progName);
      if (!groupedByProg.has(pk)) {
        const meta = orderMap.get(pk);
        groupedByProg.set(pk, {
          name: meta ? meta.cfg.name : progName,
          color: meta ? meta.cfg.color : '#475569',
          order: meta ? meta.idx : 999,
          kelompoks: []
        });
      }
      groupedByProg.get(pk).kelompoks.push({
        kelompok: k,
        mapelsKlp,
        members: filteredMembers
      });
    });

  const programs = Array.from(groupedByProg.values()).sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.name.localeCompare(b.name, 'id');
  });

  programs.forEach(p => {
    p.kelompoks.sort((a, b) => compareKelasNatural(a.kelompok.Nama_Kelompok, b.kelompok.Nama_Kelompok));
  });

  // Murid aktif yang belum masuk kelompok manapun
  const unassigned = (STATE.data?.Murid || [])
    .filter(m => m.Status === 'Aktif' && !assignedStudentIds.has(m.ID_Murid))
    .filter(m => !prgFilter || normKey(m.Program) === normKey(prgFilter))
    .filter(m => !q || normKey(m.Nama).includes(q) || normKey(m.Program).includes(q))
    .sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));

  return { programs, unassigned };
}

function buildRekapProgramContentHTML({ forExport = false } = {}) {
  const { programs, unassigned } = buildRekapProgramData();

  if (programs.length === 0 && unassigned.length === 0) {
    return `<div class="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-400">Tidak ada data program/kelompok sesuai filter.</div>`;
  }

  return `
    <div class="space-y-4">
      ${programs.map(p => {
        const totalSiswaProg = p.kelompoks.reduce((s, g) => s + g.members.length, 0);
        return `
          <div class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div class="px-4 py-3 flex items-center justify-between gap-2 border-b border-slate-200"
              style="background:${esc(p.color)}14; border-left:5px solid ${esc(p.color)};">
              <div class="flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full" style="background:${esc(p.color)}"></span>
                <h4 class="text-sm font-extrabold text-slate-900 uppercase">${esc(p.name)}</h4>
              </div>
              <span class="text-xs font-bold text-slate-600">${p.kelompoks.length} kelompok • ${totalSiswaProg} siswa</span>
            </div>

            <div class="p-3 sm:p-4 space-y-3">
              ${p.kelompoks.map(g => `
                <div class="rounded-xl border border-slate-200 overflow-hidden">
                  <div class="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span class="text-xs sm:text-sm font-extrabold text-slate-900">${esc(g.kelompok.Nama_Kelompok)}</span>
                      <span class="ml-2 text-[11px] font-semibold text-slate-500">(${g.members.length} siswa)</span>
                    </div>
                    <div class="flex flex-wrap items-center gap-1">
                      <span class="text-[10px] font-bold text-slate-400">Mapel Kelompok:</span>
                      ${g.mapelsKlp.length ? g.mapelsKlp.map(m => `<span class="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-slate-700">${esc(m)}</span>`).join('') : `<span class="text-[10px] text-slate-400 italic">Belum diatur</span>`}
                    </div>
                  </div>
                  ${g.members.length === 0 ? `<p class="p-3 text-xs text-slate-400 italic">Belum ada anggota aktif.</p>` : `
                    <table class="w-full text-xs">
                      <thead class="bg-white border-b border-slate-100 text-slate-500">
                        <tr>
                          <th class="py-2 px-3 text-center w-10">No</th>
                          <th class="py-2 px-3 text-left">Nama Siswa</th>
                          <th class="py-2 px-3 text-left">Jenjang / Skema</th>
                          <th class="py-2 px-3 text-left">Mapel yang Diambil</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-slate-100">
                        ${g.members.map((item, idx) => `
                          <tr>
                            <td class="py-2 px-3 text-center text-slate-400 font-semibold">${idx + 1}</td>
                            <td class="py-2 px-3 font-bold text-slate-900">${esc(item.murid.Nama)}</td>
                            <td class="py-2 px-3 text-slate-600">${esc(item.murid.Jenjang || '-')} • ${esc(item.murid.Skema_Biaya || 'Per Pertemuan')}</td>
                            <td class="py-2 px-3">
                              ${item.isCustom ? `
                                <div class="flex flex-wrap gap-1 items-center">
                                  <span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold">Khusus</span>
                                  ${item.mapels.map(mp => `<span class="px-2 py-0.5 rounded-full bg-brand-soft text-brand text-[10px] font-bold">${esc(mp)}</span>`).join('')}
                                </div>
                              ` : `
                                <span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                                  Semua Mapel${item.mapels.length ? ` (${esc(item.mapels.join(', '))})` : ''}
                                </span>
                              `}
                            </td>
                          </tr>
                        `).join('')}
                      </tbody>
                    </table>
                  `}
                </div>
              `).join('')}
            </div>
          </div>
        `;
      }).join('')}

      ${unassigned.length > 0 && !forExport ? `
        <div class="bg-amber-50/70 rounded-2xl border border-amber-200 p-4 space-y-2">
          <h4 class="text-xs font-extrabold text-amber-900">Siswa Aktif Belum Masuk Kelompok (${unassigned.length})</h4>
          <div class="flex flex-wrap gap-1.5">
            ${unassigned.map(m => `<span class="px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-xs font-semibold text-slate-700">${esc(m.Nama)}${m.Program ? ` (${esc(m.Program)})` : ''}</span>`).join('')}
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

function renderRekapProgramMapelHTML() {
  const { programs } = buildRekapProgramData();
  const programNames = Array.from(new Set([
    ...getProgramNames(),
    ...getKelompokList().map(k => k.Program).filter(Boolean)
  ]));

  const totalKlp = programs.reduce((s, p) => s + p.kelompoks.length, 0);
  const totalAnggota = programs.reduce((s, p) => s + p.kelompoks.reduce((s2, g) => s2 + g.members.length, 0), 0);
  const totalKhusus = programs.reduce((s, p) => s + p.kelompoks.reduce((s2, g) => s2 + g.members.filter(m => m.isCustom).length, 0), 0);

  return `
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div class="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
        <p class="text-[11px] font-semibold text-slate-500">Program Aktif</p>
        <p class="text-xl font-extrabold text-slate-900 mt-0.5">${programs.length}</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
        <p class="text-[11px] font-semibold text-slate-500">Kelompok Belajar</p>
        <p class="text-xl font-extrabold text-brand mt-0.5">${totalKlp}</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
        <p class="text-[11px] font-semibold text-slate-500">Total Keanggotaan</p>
        <p class="text-xl font-extrabold text-emerald-700 mt-0.5">${totalAnggota}</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
        <p class="text-[11px] font-semibold text-slate-500">Siswa Mapel Khusus</p>
        <p class="text-xl font-extrabold text-amber-700 mt-0.5">${totalKhusus}</p>
      </div>
    </div>

    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
      <div class="flex flex-wrap gap-2 flex-1">
        <select onchange="STATE.filters.rekapProgram=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Program</option>
          ${programNames.map(p => `<option value="${esc(p)}" ${STATE.filters.rekapProgram === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
        </select>
        <input id="rekap-program-search" type="search" value="${esc(STATE.filters.rekapSearch)}" placeholder="Cari siswa, kelompok, atau mapel..."
          oninput="STATE.filters.rekapSearch=this.value; renderCurrentTab()"
          class="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand" />
      </div>
      <div class="flex gap-1.5">
        <button onclick="exportRekapProgramCSV()" class="px-3 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold">CSV</button>
        <button onclick="exportRekapProgramImage('png')" class="px-3 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold">PNG</button>
        <button onclick="exportRekapProgramImage('pdf')" class="px-3 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold">PDF</button>
      </div>
    </div>

    ${buildRekapProgramContentHTML({ forExport: false })}
  `;
}

function exportRekapProgramCSV() {
  const { programs } = buildRekapProgramData();
  const rows = [];
  programs.forEach(p => {
    p.kelompoks.forEach(g => {
      g.members.forEach(item => {
        rows.push([
          p.name,
          g.kelompok.Nama_Kelompok,
          item.murid.Nama,
          item.murid.Jenjang || '-',
          item.isCustom ? 'Mapel Khusus' : 'Semua Mapel',
          item.mapels.length ? item.mapels.join(', ') : 'Semua Mapel'
        ]);
      });
    });
  });
  exportCSV('Rekap_Program_Kelompok_Mapel.csv', ['Program', 'Kelompok Belajar', 'Nama Siswa', 'Jenjang', 'Tipe Mapel', 'Mapel Diambil'], rows);
}

async function exportRekapProgramImage(mode = 'png') {
  try {
    showLoading(true, `Menyiapkan ${mode.toUpperCase()} Rekap Program...`);
    await ensureLogoDataUrlReady();
    const st = STATE.data?.Setting || {};
    const logoSrc = getLogoSrc();
    const html = `
      <div style="font-family:'Plus Jakarta Sans',Arial,sans-serif; color:#0f172a;">
        <div style="display:flex; align-items:center; justify-content:space-between; border-bottom:3px solid #0f172a; padding-bottom:12px; margin-bottom:16px;">
          <div style="display:flex; align-items:center; gap:12px;">
            ${logoSrc ? `<img src="${esc(logoSrc)}" style="width:54px; height:54px; object-fit:contain; border-radius:10px; border:1px solid #e2e8f0; background:#fff; padding:4px;" />` : ''}
            <div>
              <div style="font-size:20px; font-weight:800;">${esc(st.Nama_Bimbel || 'BIMBEL PLATINUM')}</div>
              <div style="font-size:12px; font-weight:700; color:#475569;">REKAP PROGRAM, KELOMPOK BELAJAR & MAPEL SISWA ${st.Tahun_Ajaran ? `• TA ${esc(st.Tahun_Ajaran)}` : ''}</div>
            </div>
          </div>
          <div style="font-size:11px; font-weight:700; color:#64748b;">Dicetak: ${esc(formatFullDate(toYMD(new Date())))}</div>
        </div>
        ${buildRekapProgramContentHTML({ forExport: true })}
      </div>
    `;
    const canvas = await renderOffscreenToCanvas(html, 1080);
    if (mode === 'pdf') {
      exportCanvasToPDF(canvas, 'Rekap_Program_Mapel.pdf', { orientation: 'portrait' });
    } else {
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = 'Rekap_Program_Mapel.png';
      a.click();
    }
    showToast(`Rekap Program (${mode.toUpperCase()}) berhasil diunduh!`);
  } catch (err) {
    showToast('Gagal export: ' + err.message, 'error');
  } finally {
    showLoading(false);
  }
}

function renderRekapJurnalHTML() {
  const bounds = getRekapDateBounds();
  const q = normKey(STATE.filters.rekapSearch);
  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[p.ID_Pengajar] = p.Nama; });

  const absBySesi = {};
  (STATE.data?.Absensi || []).forEach(a => {
    if (!absBySesi[a.ID_Sesi]) absBySesi[a.ID_Sesi] = [];
    absBySesi[a.ID_Sesi].push(a);
  });

  const rows = (STATE.data?.Jadwal_Sesi || [])
    .filter(s => s.Status_Sesi === 'Selesai' && s.Tanggal >= bounds.start && s.Tanggal <= bounds.end)
    .filter(s => !STATE.filters.rekapPengajar || s.ID_Pengajar === STATE.filters.rekapPengajar)
    .map(s => {
      const sAbs = absBySesi[s.ID_Sesi] || [];
      const jurnal = sAbs.find(a => a.Jurnal_Materi)?.Jurnal_Materi || '-';
      const hadir = sAbs.filter(a => a.Status_Absen === 'Hadir').length;
      return { sesi: s, pengajar: pgjMap[s.ID_Pengajar] || '-', jurnal, hadir, total: sAbs.length };
    })
    .filter(r => !q || normKey(r.sesi.Kelas_Kelompok).includes(q) || normKey(r.sesi.Mapel).includes(q) || normKey(r.jurnal).includes(q))
    .sort((a, b) => (b.sesi.Tanggal + b.sesi.Jam_Mulai).localeCompare(a.sesi.Tanggal + a.sesi.Jam_Mulai));

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap gap-2 flex-1">
        <select onchange="STATE.filters.rekapRange=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold ring-brand">
          <option value="minggu_ini" ${STATE.filters.rekapRange === 'minggu_ini' ? 'selected' : ''}>Minggu Ini</option>
          <option value="bulan_ini" ${STATE.filters.rekapRange === 'bulan_ini' ? 'selected' : ''}>Bulan Ini</option>
          <option value="semua" ${STATE.filters.rekapRange === 'semua' ? 'selected' : ''}>Semua Waktu</option>
        </select>
        <select onchange="STATE.filters.rekapPengajar=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
          <option value="">Semua Pengajar</option>
          ${(STATE.data?.Pengajar || []).map(p => `<option value="${esc(p.ID_Pengajar)}" ${STATE.filters.rekapPengajar === p.ID_Pengajar ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
        </select>
        <input id="rekap-jurnal-search" type="search" value="${esc(STATE.filters.rekapSearch)}" placeholder="Cari kelas, mapel, atau materi..."
          oninput="STATE.filters.rekapSearch=this.value; renderCurrentTab()"
          class="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-300 text-xs ring-brand" />
      </div>
    </div>

    <div class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
      <table class="w-full text-xs">
        <thead class="bg-slate-900 text-white">
          <tr>
            <th class="p-3 text-left">Tanggal & Jam</th>
            <th class="p-3 text-left">Kelas & Mapel</th>
            <th class="p-3 text-left">Pengajar</th>
            <th class="p-3 text-center">Hadir</th>
            <th class="p-3 text-left">Jurnal Materi</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          ${rows.length === 0 ? `<tr><td colspan="5" class="p-8 text-center text-slate-400">Belum ada jurnal materi pada rentang ini.</td></tr>` : rows.map(r => `
            <tr class="hover:bg-slate-50">
              <td class="p-3 whitespace-nowrap font-semibold text-slate-700">${esc(formatShortDate(r.sesi.Tanggal))}<div class="text-[10px] text-slate-400">${esc(formatTimeRange(r.sesi.Jam_Mulai, r.sesi.Jam_Selesai))}</div></td>
              <td class="p-3"><div class="font-bold text-slate-900">${esc(r.sesi.Kelas_Kelompok)}</div><div class="text-[11px] text-slate-500">${esc(r.sesi.Mapel)}</div></td>
              <td class="p-3 font-semibold text-slate-700">${esc(r.pengajar)}</td>
              <td class="p-3 text-center font-extrabold text-emerald-700">${r.hadir}/${r.total}</td>
              <td class="p-3 text-slate-700">${esc(r.jurnal)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderRekapSesiPengajarHTML() {
  const bounds = getRekapDateBounds();
  const sessions = (STATE.data?.Jadwal_Sesi || []).filter(s => s.Tanggal >= bounds.start && s.Tanggal <= bounds.end && s.Status_Sesi !== 'Kosong / Libur');
  const rows = (STATE.data?.Pengajar || []).map(p => {
    const mine = sessions.filter(s => s.ID_Pengajar === p.ID_Pengajar);
    const selesai = mine.filter(s => s.Status_Sesi === 'Selesai').length;
    return { pengajar: p, total: mine.length, selesai, belum: mine.length - selesai };
  }).sort((a, b) => b.selesai - a.selesai || String(a.pengajar.Nama).localeCompare(String(b.pengajar.Nama)));

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between gap-2">
      <select onchange="STATE.filters.rekapRange=this.value; renderCurrentTab()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold ring-brand">
        <option value="minggu_ini" ${STATE.filters.rekapRange === 'minggu_ini' ? 'selected' : ''}>Minggu Ini</option>
        <option value="bulan_ini" ${STATE.filters.rekapRange === 'bulan_ini' ? 'selected' : ''}>Bulan Ini</option>
        <option value="semua" ${STATE.filters.rekapRange === 'semua' ? 'selected' : ''}>Semua Waktu</option>
      </select>
      <span class="text-xs font-semibold text-slate-500">${esc(bounds.label)}</span>
    </div>

    <div class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
      <table class="w-full text-xs">
        <thead class="bg-slate-900 text-white">
          <tr>
            <th class="p-3 text-left">Pengajar</th>
            <th class="p-3 text-center">Total Terjadwal</th>
            <th class="p-3 text-center">Sudah Diabsen (Selesai)</th>
            <th class="p-3 text-center">Belum Diabsen</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          ${rows.map(r => `
            <tr class="hover:bg-slate-50">
              <td class="p-3 font-bold text-slate-900 flex items-center gap-2">
                <span class="w-3 h-3 rounded-full shrink-0" style="background:${esc(r.pengajar.Warna_Hex || '#cbd5e1')}"></span>
                ${esc(r.pengajar.Nama)}
              </td>
              <td class="p-3 text-center font-bold">${r.total}</td>
              <td class="p-3 text-center font-extrabold text-emerald-700">${r.selesai}</td>
              <td class="p-3 text-center font-bold ${r.belum > 0 ? 'text-amber-600' : 'text-slate-400'}">${r.belum}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}
