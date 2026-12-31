/**
 * =========================================================================
 * BIMBEL PLATINUM — SHELL (INIT, LOGIN, PUBLIK, NAVIGASI, PROFIL & DASHBOARD)
 * Versi Revisi Final Selaras Code.gs V2.2, app-core.js & app-admin.js (Hardened)
 * =========================================================================
 */

const TAB_META = {
  dashboard:  { label: 'Dashboard',        short: 'Home',     icon: 'layout-dashboard', adminOnly: false },
  jadwal:     { label: 'Jadwal KBM',       short: 'Jadwal',   icon: 'calendar-days',    adminOnly: false },
  absensi:    { label: 'Absensi & Jurnal', short: 'Absensi',  icon: 'clipboard-check',  adminOnly: false },
  rekap:      { label: 'Rekap Kehadiran',  short: 'Rekap',    icon: 'bar-chart-3',      adminOnly: false },
  tagihan:    { label: 'Tagihan & Nota',   short: 'Tagihan',  icon: 'receipt',          adminOnly: true  },
  fee:        { label: 'Fee Pengajar',     short: 'Fee',      icon: 'wallet',           adminOnly: false },
  murid:      { label: 'Data Murid',       short: 'Murid',    icon: 'users',            adminOnly: true  },
  kelompok:   { label: 'Kelompok Belajar', short: 'Kelompok', icon: 'layers',           adminOnly: true  },
  master:     { label: 'Master Data',      short: 'Master',   icon: 'database',         adminOnly: true  },
  pengaturan: { label: 'Pengaturan',       short: 'Setting',  icon: 'settings',         adminOnly: true  }
};

const DRAWER_ADMIN_TABS = ['rekap', 'fee', 'murid', 'kelompok', 'master', 'pengaturan'];
let _isManualRefreshing = false;
let _isPublicReloading = false;

function safeCreateIcons() {
  if (window.lucide) window.lucide.createIcons();
}

function getAllowedTabsForUser() {
  const isAdmin = STATE.user?.Role === 'Admin';
  return Object.keys(TAB_META).filter(k => isAdmin || !TAB_META[k].adminOnly);
}

function safeDraftCount() {
  return typeof getDraftJadwalCount === 'function' ? getDraftJadwalCount() : 0;
}

function safeResetDraft() {
  if (typeof resetJadwalDraftState === 'function') resetJadwalDraftState();
}

function shellFormatTimeRange(start, end) {
  if (typeof formatTimeRange === 'function') return formatTimeRange(start, end);
  return `${start || ''}–${end || ''}`;
}

function isScheduleOlderForCleanup(ymd) {
  if (typeof isDateOlderThanDays === 'function') return isDateOlderThanDays(ymd, 95);
  if (typeof isOlderThan90Days === 'function') return isOlderThan90Days(ymd);
  return false;
}

function isStudentNeedCompleteForDashboard(m) {
  if (!m) return false;
  if (String(m.Preferensi_Waktu || '').toUpperCase().includes('PERLU DILENGKAPI')) return true;
  if (m.Skema_Biaya === 'Per Pertemuan' && Number(m.Tarif_Default || 0) === 0) {
    const hasGroupTarif = getKelompokOfMurid(m.ID_Murid).some(
      g => g.Status !== 'Nonaktif'
        && g.Skema_Biaya_Kelompok
        && g.Skema_Biaya_Kelompok !== 'Ikut Murid'
        && Number(g.Tarif_Kelompok || 0) > 0
    );
    return !hasGroupTarif;
  }
  return false;
}

function resetUserFilters() {
  const today = new Date();
  const todayDay = getHariName(today);
  const showSunday = typeof isSundayVisible === 'function' ? isSundayVisible() : false;
  STATE.filters.weekKey = getCurrentWeekObj().key;
  STATE.filters.mobileScheduleDay = (todayDay === 'Minggu' && !showSunday) ? 'Senin' : todayDay;
  STATE.filters.pengajar = '';
  STATE.filters.kategori = '';
  STATE.filters.kelas = '';
  STATE.filters.showSunday = null;
  STATE.filters.timeFormat = '';
  STATE.filters.absenWeekKey = getCurrentWeekObj().key;
  STATE.filters.absenStatus = '';
  STATE.filters.rekapRange = 'minggu_ini';
  STATE.filters.rekapPengajar = '';
  STATE.filters.rekapSearch = '';
  STATE.filters.bulan = toYMD(today).slice(0, 7);
  STATE.filters.tagihanStatus = '';
  STATE.filters.tagihanSearch = '';
  STATE.filters.feePengajar = '';
  STATE.filters.muridSearch = '';
  STATE.filters.muridStatus = '';
  STATE.filters.muridProgram = '';
  STATE.filters.muridIncomplete = false;
  STATE.filters.kelompokSearch = '';
  STATE.filters.kelompokProgram = '';
  STATE.filters.kelompokStatus = '';
}

// Lindungi draft jadwal agar tidak hilang bila tab tidak sengaja ditutup / di-reload
window.addEventListener('beforeunload', (e) => {
  if (safeDraftCount() > 0) {
    e.preventDefault();
    e.returnValue = '';
  }
});

/**
 * =========================================================================
 * INISIALISASI APLIKASI
 * =========================================================================
 */
async function initApp() {
  // Mode jadwal publik (read-only tanpa login)
  if (STATE.isPublicMode) {
    try {
      const pub = await apiGetPublic();
      STATE.data = pub;
      applyTheme(pub?.Setting?.Theme_Color || '#1d4ed8');
      updateDocumentTitle();
      renderPublicSchedulePage();
    } catch (err) {
      renderFatalState('Gagal Memuat Jadwal Publik', err.message, () => initApp(), true);
    }
    return;
  }

  // Cek sesi login tersimpan (kompatibel format wrapper maupun objek langsung)
  try {
    const rawSession = safeStorageGet(STORAGE_KEY_SESSION);
    if (rawSession) {
      const parsed = JSON.parse(rawSession);
      const u = (parsed && parsed.user) ? parsed.user : parsed;
      if (u && idKey(u.ID_User) && u.authToken) {
        STATE.user = u;
        saveSessionToStorage();
      } else {
        safeStorageRemove(STORAGE_KEY_SESSION);
      }
    }
  } catch (e) {
    safeStorageRemove(STORAGE_KEY_SESSION);
  }

  if (!STATE.user) {
    // Muat cache hanya untuk tema/logo halaman login jika ada
    try {
      const rawCache = safeStorageGet(STORAGE_KEY_CACHE);
      if (rawCache) {
        const c = JSON.parse(rawCache);
        if (c?.data?.Setting) {
          STATE.data = { Setting: c.data.Setting };
          applyTheme(c.data.Setting.Theme_Color || '#1d4ed8');
        }
      }
    } catch (e) {}
    renderLoginPage();
    return;
  }

  // Jika sudah login: render cepat dari cache jika tersedia, lalu sinkronkan background
  let hasCache = false;
  try {
    const rawCache = safeStorageGet(STORAGE_KEY_CACHE);
    if (rawCache) {
      const c = JSON.parse(rawCache);
      if (c && c.data && sameId(c.userId, STATE.user.ID_User)) {
        STATE.data = c.data;
        STATE.lastSyncTime = c.time || '';
        STATE.syncStatus = 'synced';
        applyTheme(STATE.data?.Setting?.Theme_Color || '#1d4ed8');
        hasCache = true;
      }
    }
  } catch (e) {}

  if (hasCache) {
    updateDocumentTitle();
    renderAppShell();
    try {
      await refreshData({ silent: true });
      if (STATE.user && safeDraftCount() === 0) renderAppShell();
    } catch (err) {
      if (err?.authExpired) return;
      STATE.syncStatus = 'offline';
      updateSyncStatusUI();
      showToast('Mode offline: menampilkan data cache terakhir.', 'warning');
    }
  } else {
    try {
      await refreshData({ silent: false });
      if (STATE.user) renderAppShell();
    } catch (err) {
      if (err?.authExpired) return;
      renderFatalState('Gagal Menyinkronkan Data', err.message, () => initApp(), false);
    }
  }
}

function updateDocumentTitle() {
  const nm = STATE.data?.Setting?.Nama_Bimbel || 'Bimbel Platinum';
  document.title = STATE.isPublicMode ? `Jadwal — ${nm}` : `${nm} — Sistem Manajemen Bimbel`;
}

function renderFatalState(title, message, onRetry, showLoginLink = false) {
  window.__fatalRetry = onRetry;
  document.getElementById('app').innerHTML = `
    <div class="min-h-screen flex items-center justify-center p-4 bg-slate-50">
      <div class="bg-white rounded-3xl border border-slate-200 shadow-lg p-7 max-w-md w-full text-center space-y-4">
        <div class="w-14 h-14 mx-auto rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
          <i data-lucide="wifi-off" class="w-7 h-7"></i>
        </div>
        <h2 class="text-lg font-extrabold text-slate-900">${esc(title)}</h2>
        <p class="text-sm text-slate-600">${esc(message)}</p>
        <div class="flex flex-wrap justify-center gap-2 pt-2">
          <button type="button" onclick="window.__fatalRetry()" class="px-5 py-2.5 rounded-xl bg-brand hover-brand text-white text-sm font-bold">Coba Lagi</button>
          ${showLoginLink
            ? `<button type="button" onclick="goToLoginFromPublic()" class="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold">Ke Login</button>`
            : `<button type="button" onclick="logout()" class="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold">Keluar</button>`}
        </div>
      </div>
    </div>
  `;
  safeCreateIcons();
}

/**
 * =========================================================================
 * SINKRONISASI DATA & SESI PENGGUNA
 * =========================================================================
 */
async function refreshData({ silent = false } = {}) {
  if (!STATE.user) return null;
  STATE.syncStatus = 'syncing';
  updateSyncStatusUI();

  try {
    const data = await apiPost('getAllData', {
      role: STATE.user.Role,
      idPengajar: STATE.user.ID_Pengajar || ''
    }, { silent });

    const hasDraft = safeDraftCount() > 0 && Array.isArray(STATE.data?.Jadwal_Sesi);
    const preservedJadwal = hasDraft ? STATE.data.Jadwal_Sesi : null;
    STATE.data = hasDraft ? { ...data, Jadwal_Sesi: preservedJadwal } : data;

    // Sinkronkan identitas user (Nama, Role, ID_Pengajar, Foto) dari data server terbaru
    syncSessionFromData();

    STATE.syncStatus = 'synced';
    if (!hasDraft) {
      saveDataToCache();
    }

    applyTheme(data?.Setting?.Theme_Color || '#1d4ed8');
    updateDocumentTitle();
    updateSyncStatusUI();
    return data;
  } catch (err) {
    STATE.syncStatus = 'offline';
    updateSyncStatusUI();
    throw err;
  }
}

function updateSyncStatusUI() {
  const dot = document.getElementById('sync-dot');
  const lbl = document.getElementById('sync-label');
  if (!dot || !lbl) return;
  if (STATE.syncStatus === 'syncing') {
    dot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-pulse';
    lbl.textContent = 'Menyinkronkan...';
  } else if (STATE.syncStatus === 'synced') {
    dot.className = 'w-2 h-2 rounded-full bg-emerald-500';
    lbl.textContent = STATE.lastSyncTime ? `Sinkron ${STATE.lastSyncTime}` : 'Tersinkron';
  } else if (STATE.syncStatus === 'offline') {
    dot.className = 'w-2 h-2 rounded-full bg-rose-500';
    lbl.textContent = 'Offline';
  } else {
    dot.className = 'w-2 h-2 rounded-full bg-slate-300';
    lbl.textContent = 'Siap';
  }
}

async function handleManualRefresh() {
  if (_isManualRefreshing) return;

  const doSync = async () => {
    _isManualRefreshing = true;
    try {
      await refreshData();
      if (STATE.user) {
        renderAppShell();
        showToast('Data berhasil diperbarui!');
      }
    } catch (e) {
      if (e?.authExpired) return;
      showToast(e.message, 'error');
    } finally {
      _isManualRefreshing = false;
    }
  };

  const count = safeDraftCount();
  if (count > 0) {
    openConfirmModal(
      'Ada Draft Jadwal Belum Disimpan',
      `Terdapat ${count} perubahan jadwal yang belum dikirim ke server. Jika disinkronkan sekarang, draft tersebut akan dibuang.`,
      async () => {
        safeResetDraft();
        await doSync();
      },
      'Buang Draft & Sinkron'
    );
    return;
  }
  await doSync();
}

function logout() {
  const doLogout = () => {
    safeResetDraft();
    safeStorageRemove(STORAGE_KEY_SESSION);
    safeStorageRemove(STORAGE_KEY_CACHE);
    const savedSetting = STATE.data?.Setting ? { ...STATE.data.Setting } : null;
    STATE.user = null;
    STATE.data = savedSetting ? { Setting: savedSetting } : null;
    STATE.currentTab = 'dashboard';
    resetUserFilters();
    closeMobileDrawer();
    applyTheme(savedSetting?.Theme_Color || '#1d4ed8');
    renderLoginPage();
  };

  const count = safeDraftCount();
  if (count > 0) {
    openConfirmModal(
      'Keluar Tanpa Menyimpan Draft?',
      `Ada ${count} perubahan jadwal di draft yang belum disimpan ke server. Jika keluar sekarang, perubahan tersebut akan hilang.`,
      doLogout,
      'Ya, Keluar'
    );
    return;
  }
  doLogout();
}

/**
 * =========================================================================
 * HALAMAN LOGIN & MODE PUBLIK (?mode=public)
 * =========================================================================
 */
function goToPublicMode() {
  const url = new URL(window.location.href);
  url.searchParams.set('mode', 'public');
  window.location.href = url.toString();
}

function goToLoginFromPublic() {
  const url = new URL(window.location.href);
  url.searchParams.delete('mode');
  window.location.href = url.toString();
}

function renderLoginPage() {
  const nama = STATE.data?.Setting?.Nama_Bimbel || 'BIMBEL PLATINUM';
  const ta = STATE.data?.Setting?.Tahun_Ajaran || 'Sistem Manajemen Bimbel';

  document.getElementById('app').innerHTML = `
    <div class="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-slate-100 via-white to-slate-100">
      <div class="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-200/80 overflow-hidden">
        <div class="p-7 pb-5 text-center bg-brand text-white relative">
          <div class="inline-flex p-1.5 rounded-2xl bg-white/95 shadow-md mb-3">
            ${renderLogoHTML('w-14 h-14', 'rounded-xl')}
          </div>
          <h1 class="text-xl font-extrabold tracking-tight">${esc(nama)}</h1>
          <p class="text-xs opacity-90 mt-0.5">${esc(ta)}</p>
        </div>

        <form id="form-login" class="p-7 space-y-4">
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1.5">Username</label>
            <div class="relative">
              <i data-lucide="user" class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"></i>
              <input name="username" required autocomplete="username" placeholder="Masukkan username"
                class="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm ring-brand" />
            </div>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1.5">Password</label>
            <div class="relative">
              <i data-lucide="lock" class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"></i>
              <input type="password" id="login-pwd" name="password" required autocomplete="current-password" placeholder="••••••••"
                class="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 text-sm ring-brand" />
              <button type="button" onclick="toggleLoginPassword()" class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                <i id="login-pwd-icon" data-lucide="eye" class="w-4 h-4"></i>
              </button>
            </div>
          </div>

          <button type="submit" class="w-full py-3 rounded-xl bg-brand hover-brand text-white text-sm font-bold shadow-md transition flex items-center justify-center gap-2 disabled:opacity-60">
            <i data-lucide="log-in" class="w-4 h-4"></i> Masuk ke Aplikasi
          </button>

          <div class="pt-3 border-t border-slate-100 text-center">
            <button type="button" onclick="goToPublicMode()" class="inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:underline">
              <i data-lucide="calendar-days" class="w-3.5 h-3.5"></i> Lihat Jadwal Publik (Tanpa Login)
            </button>
          </div>
        </form>
      </div>
    </div>
  `;
  safeCreateIcons();

  document.getElementById('form-login').onsubmit = async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    if (submitBtn?.disabled) return;
    if (submitBtn) submitBtn.disabled = true;

    const fd = Object.fromEntries(new FormData(e.target).entries());
    try {
      const user = await apiPost('login', { username: fd.username.trim(), password: fd.password });
      STATE.user = user;
      STATE.currentTab = 'dashboard';
      resetUserFilters();
      saveSessionToStorage();
      await refreshData();
      if (STATE.user) {
        renderAppShell();
        showToast(`Selamat datang, ${STATE.user.Nama_Tampil}!`);
      }
    } catch (err) {
      if (!err?.authExpired) showToast(err.message, 'error');
      if (submitBtn) submitBtn.disabled = false;
    }
  };
}

function toggleLoginPassword() {
  const inp = document.getElementById('login-pwd');
  const icon = document.getElementById('login-pwd-icon');
  if (!inp) return;
  const isPwd = inp.type === 'password';
  inp.type = isPwd ? 'text' : 'password';
  if (icon) {
    icon.setAttribute('data-lucide', isPwd ? 'eye-off' : 'eye');
    safeCreateIcons();
  }
}

function renderPublicSchedulePage() {
  const nama = STATE.data?.Setting?.Nama_Bimbel || 'BIMBEL PLATINUM';
  const ta = STATE.data?.Setting?.Tahun_Ajaran || '';
  const weeks = getAvailableWeeks();
  if (!weeks.some(w => w.key === STATE.filters.weekKey)) {
    STATE.filters.weekKey = getCurrentWeekObj().key;
  }
  const curW = weeks.find(w => w.key === STATE.filters.weekKey) || getCurrentWeekObj();
  const programs = Array.from(new Set((STATE.data?.Jadwal_Sesi || []).map(s => String(s.Kategori || '').trim()).filter(Boolean)))
    .sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));

  const filteredSessions = (STATE.data?.Jadwal_Sesi || []).filter(s => {
    const tgl = normYmdKey(s.Tanggal);
    const inWeek = Boolean(tgl) && tgl >= curW.startDate && tgl <= curW.endDate;
    const matchPgj = !STATE.filters.pengajar || sameId(s.ID_Pengajar, STATE.filters.pengajar);
    const matchKat = !STATE.filters.kategori || normKey(s.Kategori) === normKey(STATE.filters.kategori);
    return inWeek && matchPgj && matchKat;
  });

  const pgjList = (STATE.data?.Pengajar || []).filter(p => p.Status !== 'Nonaktif');
  const showSunday = typeof isSundayVisible === 'function' ? isSundayVisible() : true;
  const timeFmt = typeof getTimeFormat === 'function' ? getTimeFormat() : '24h';
  const sundayYmd = curW.datesByHari?.['Minggu'] || '';
  const hiddenSundayCount = !showSunday
    ? filteredSessions.filter(s => {
        const tgl = normYmdKey(s.Tanggal);
        return (sundayYmd && tgl === sundayYmd) || (!tgl && s.Hari === 'Minggu');
      }).length
    : 0;

  document.getElementById('app').innerHTML = `
    <div class="min-h-screen bg-slate-50 pb-10">
      <header class="bg-white border-b border-slate-200 sticky top-0 z-20 shadow-xs">
        <div class="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            ${renderLogoHTML('w-10 h-10', 'rounded-xl')}
            <div class="min-w-0">
              <h1 class="text-sm sm:text-base font-extrabold text-slate-900 truncate">${esc(nama)}</h1>
              <p class="text-[11px] text-slate-500 truncate">Jadwal Belajar Publik ${ta ? `• ${esc(ta)}` : ''}</p>
            </div>
          </div>
          <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button type="button" onclick="toggleTimeFormat()" title="Ubah Format Jam (24 Jam / AM-PM)" class="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-bold flex items-center gap-1">
              <i data-lucide="clock" class="w-3.5 h-3.5"></i> ${timeFmt === '12h' ? '12j' : '24j'}
            </button>
            <button type="button" onclick="toggleShowSunday()" title="Tampilkan atau sembunyikan hari Minggu" class="hidden sm:flex px-2.5 py-2 rounded-xl border text-[11px] font-bold items-center gap-1 ${showSunday ? 'bg-brand-soft border-brand-soft text-brand' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'}">
              <i data-lucide="calendar-days" class="w-3.5 h-3.5"></i> ${showSunday ? 'Min: Tampil' : 'Min: Libur'}
            </button>
            <button type="button" onclick="reloadPublicSchedule()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5">
              <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> <span class="hidden sm:inline">Muat Ulang</span>
            </button>
            <button type="button" onclick="goToLoginFromPublic()" class="px-3.5 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold flex items-center gap-1.5">
              <i data-lucide="log-in" class="w-3.5 h-3.5"></i> Login
            </button>
          </div>
        </div>
      </header>

      <main class="max-w-7xl mx-auto px-4 pt-5 space-y-4">
        <div class="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-sm shadow-xs">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-[11px] font-bold text-slate-500 mb-1">Minggu</label>
              <select onchange="STATE.filters.weekKey = this.value; renderPublicSchedulePage()" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
                ${weeks.map(w => `<option value="${esc(w.key)}" ${w.key === curW.key ? 'selected' : ''}>${esc(w.label)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-500 mb-1">Filter Program</label>
              <select onchange="STATE.filters.kategori = this.value; renderPublicSchedulePage()" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
                <option value="">Semua Program</option>
                ${programs.map(k => `<option value="${esc(k)}" ${normKey(STATE.filters.kategori) === normKey(k) ? 'selected' : ''}>${esc(k)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-500 mb-1">Filter Pengajar</label>
              <select onchange="STATE.filters.pengajar = this.value; renderPublicSchedulePage()" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
                <option value="">Semua Pengajar</option>
                ${pgjList.map(p => `<option value="${esc(p.ID_Pengajar)}" ${sameId(STATE.filters.pengajar, p.ID_Pengajar) ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="sm:hidden flex items-center justify-end pt-1">
            <button type="button" onclick="toggleShowSunday()" class="px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 ${showSunday ? 'bg-brand-soft border-brand-soft text-brand' : 'bg-slate-50 border-slate-200 text-slate-600'}">
              <i data-lucide="calendar-days" class="w-3.5 h-3.5"></i> ${showSunday ? 'Minggu: Tampil' : 'Minggu: Libur'}
            </button>
          </div>

          ${hiddenSundayCount > 0 ? `
            <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <span>Ada <b>${hiddenSundayCount} sesi</b> pada hari Minggu yang sedang disembunyikan.</span>
              <button type="button" onclick="toggleShowSunday()" class="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold">Tampilkan Minggu</button>
            </div>
          ` : ''}
        </div>

        ${pgjList.length > 0 ? `
          <div class="flex flex-wrap items-center gap-1.5 px-1">
            <span class="text-[11px] font-bold text-slate-500 mr-1">Warna Pengajar:</span>
            <button type="button" onclick="STATE.filters.pengajar=''; renderPublicSchedulePage()" class="px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${!STATE.filters.pengajar ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">
              Semua
            </button>
            ${pgjList.map(p => {
              const bg = p.Warna_Hex || '#cbd5e1';
              const active = sameId(STATE.filters.pengajar, p.ID_Pengajar);
              return `<button type="button" data-pgj="${esc(p.ID_Pengajar)}" onclick="STATE.filters.pengajar=(sameId(STATE.filters.pengajar, this.dataset.pgj)?'':this.dataset.pgj); renderPublicSchedulePage()"
                class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${active ? 'ring-2 ring-slate-900 ring-offset-1 scale-105' : 'border-black/10 opacity-90 hover:opacity-100'}"
                style="background:${esc(bg)}; color:${getContrastColor(bg)};">${esc(p.Nama)}</button>`;
            }).join('')}
          </div>
        ` : ''}

        <!-- Mobile Day View -->
        <div class="md:hidden">
          ${typeof buildMobileScheduleCardsHTML === 'function'
            ? buildMobileScheduleCardsHTML(curW, filteredSessions, { readOnly: true })
            : ''}
        </div>

        <!-- Desktop Table View -->
        <div class="hidden md:block bg-white rounded-2xl border border-slate-200 p-4 overflow-x-auto shadow-xs">
          ${typeof buildScheduleTableHTML === 'function'
            ? buildScheduleTableHTML(curW, filteredSessions, { readOnly: true, forExport: false })
            : ''}
        </div>
      </main>
    </div>
  `;
  safeCreateIcons();
}

async function reloadPublicSchedule() {
  if (_isPublicReloading) return;
  _isPublicReloading = true;
  try {
    STATE.data = await apiGetPublic();
    applyTheme(STATE.data?.Setting?.Theme_Color || '#1d4ed8');
    updateDocumentTitle();
    renderPublicSchedulePage();
    showToast('Jadwal publik diperbarui!');
  } catch (e) {
    showToast(e.message, 'error');
  } finally {
    _isPublicReloading = false;
  }
}

/**
 * =========================================================================
 * SHELL NAVIGASI (SIDEBAR DESKTOP + TOPBAR + BOTTOM NAV & DRAWER MOBILE)
 * =========================================================================
 */
function renderAppShell() {
  if (!STATE.user) {
    renderLoginPage();
    return;
  }
  const allowed = getAllowedTabsForUser();
  if (!allowed.includes(STATE.currentTab)) STATE.currentTab = 'dashboard';

  const namaBimbel = STATE.data?.Setting?.Nama_Bimbel || 'BIMBEL PLATINUM';
  const tahunAjaran = STATE.data?.Setting?.Tahun_Ajaran || '';
  const isAdmin = STATE.user.Role === 'Admin';
  const draftCount = safeDraftCount();

  const bottomTabs = isAdmin
    ? ['dashboard', 'jadwal', 'absensi', 'tagihan']
    : ['dashboard', 'jadwal', 'absensi', 'rekap', 'fee'];

  document.getElementById('app').innerHTML = `
    <div class="min-h-screen flex bg-slate-50">
      <!-- Sidebar Desktop -->
      <aside class="hidden md:flex md:flex-col md:w-64 md:fixed md:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div class="px-5 py-4 border-b border-slate-100 flex items-center gap-3">
          ${renderLogoHTML('w-10 h-10', 'rounded-xl')}
          <div class="min-w-0">
            <h1 class="text-sm font-extrabold text-slate-900 truncate">${esc(namaBimbel)}</h1>
            <p class="text-[11px] text-slate-500 truncate">${esc(tahunAjaran || STATE.user.Role)}</p>
          </div>
        </div>

        <nav id="desktop-nav" class="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          ${allowed.map(tab => {
            const meta = TAB_META[tab];
            const active = STATE.currentTab === tab;
            return `
              <button type="button" data-nav-tab="${tab}" onclick="switchTab('${tab}')"
                class="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${active ? 'bg-brand text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}">
                <span class="flex items-center gap-2.5 min-w-0">
                  <i data-lucide="${meta.icon}" class="w-4 h-4 shrink-0"></i>
                  <span class="truncate">${esc(meta.label)}</span>
                </span>
                ${tab === 'jadwal' && draftCount > 0 ? `<span data-draft-badge class="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-amber-950">${draftCount}</span>` : ''}
              </button>
            `;
          }).join('')}
        </nav>

        <div class="p-3 border-t border-slate-100 space-y-2">
          <button type="button" onclick="openMyProfileModal()" class="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-100 transition text-left">
            ${renderAvatarHTML(STATE.user, 'w-9 h-9', 'text-xs')}
            <div class="min-w-0 flex-1">
              <p class="text-xs font-bold text-slate-900 truncate">${esc(STATE.user.Nama_Tampil)}</p>
              <p class="text-[11px] text-slate-500 truncate">${esc(STATE.user.Role)} • Profil</p>
            </div>
            <i data-lucide="chevron-right" class="w-4 h-4 text-slate-400 shrink-0"></i>
          </button>
          <button type="button" onclick="logout()" class="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-200 text-rose-600 hover:bg-rose-50 text-xs font-bold transition">
            <i data-lucide="log-out" class="w-3.5 h-3.5"></i> Keluar
          </button>
        </div>
      </aside>

      <!-- Main Column -->
      <div class="flex-1 flex flex-col min-w-0 md:pl-64">
        <!-- Sticky Topbar -->
        <header class="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="md:hidden">${renderLogoHTML('w-8 h-8', 'rounded-lg')}</div>
            <div class="min-w-0">
              <h2 id="topbar-title" class="text-sm sm:text-base font-extrabold text-slate-900 truncate">${esc(TAB_META[STATE.currentTab]?.label || 'Dashboard')}</h2>
              <div class="flex items-center gap-1.5 text-[11px] text-slate-500">
                <span id="sync-dot" class="w-2 h-2 rounded-full bg-slate-300"></span>
                <span id="sync-label">Siap</span>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <div id="topbar-draft-wrap">
              ${draftCount > 0 ? `
                <button type="button" onclick="switchTab('jadwal')" class="px-2.5 py-1.5 rounded-xl bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold flex items-center gap-1">
                  <i data-lucide="save" class="w-3.5 h-3.5"></i> <span class="hidden sm:inline">Draft</span> (${draftCount})
                </button>
              ` : ''}
            </div>
            <button type="button" onclick="handleManualRefresh()" title="Sinkronkan Data"
              class="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5">
              <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>
              <span class="hidden sm:inline">Sinkron</span>
            </button>
            <button type="button" onclick="openMyProfileModal()" class="md:hidden shrink-0" title="Profil Saya">
              ${renderAvatarHTML(STATE.user, 'w-8 h-8', 'text-[11px]')}
            </button>
          </div>
        </header>

        <!-- Content Area -->
        <main id="tab-content" class="flex-1 p-4 sm:p-6 pb-24 md:pb-8 max-w-[1440px] w-full mx-auto space-y-5"></main>
      </div>

      <!-- Mobile Bottom Navigation -->
      <nav class="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-1 py-1.5 flex items-center justify-around shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
        ${bottomTabs.map(tab => {
          const meta = TAB_META[tab];
          const active = STATE.currentTab === tab;
          return `
            <button type="button" data-bottom-tab="${tab}" onclick="switchTab('${tab}')" class="relative flex flex-col items-center justify-center flex-1 py-1 rounded-xl text-[10px] font-bold transition ${active ? 'text-brand' : 'text-slate-500'}">
              <i data-lucide="${meta.icon}" class="w-5 h-5 mb-0.5"></i>
              <span class="truncate">${esc(meta.short)}</span>
              ${tab === 'jadwal' && draftCount > 0 ? `<span data-mobile-draft-dot class="absolute top-0.5 right-1/4 w-2 h-2 rounded-full bg-amber-500"></span>` : ''}
            </button>
          `;
        }).join('')}
        ${isAdmin ? `
          <button type="button" data-bottom-more onclick="openMobileDrawer()" class="flex flex-col items-center justify-center flex-1 py-1 rounded-xl text-[10px] font-bold ${DRAWER_ADMIN_TABS.includes(STATE.currentTab) ? 'text-brand' : 'text-slate-500'}">
            <i data-lucide="menu" class="w-5 h-5 mb-0.5"></i>
            <span>Lainnya</span>
          </button>
        ` : ''}
      </nav>
    </div>
  `;

  updateSyncStatusUI();
  renderCurrentTab();
}

function updateNavActiveAndDraftUI() {
  const curTab = STATE.currentTab;
  const draftCount = safeDraftCount();

  // 1. Sidebar Desktop: kelas aktif + badge draft
  document.querySelectorAll('#desktop-nav [data-nav-tab]').forEach(btn => {
    const tab = btn.getAttribute('data-nav-tab');
    const isActive = tab === curTab;
    btn.className = `w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
      isActive ? 'bg-brand text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

    if (tab === 'jadwal') {
      const oldBadge = btn.querySelector('[data-draft-badge]');
      if (draftCount > 0) {
        if (oldBadge) oldBadge.textContent = draftCount;
        else btn.insertAdjacentHTML('beforeend', `<span data-draft-badge class="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-amber-950">${draftCount}</span>`);
      } else if (oldBadge) {
        oldBadge.remove();
      }
    }
  });

  // 2. Topbar Draft Pill
  const topDraftWrap = document.getElementById('topbar-draft-wrap');
  if (topDraftWrap) {
    topDraftWrap.innerHTML = draftCount > 0 ? `
      <button type="button" onclick="switchTab('jadwal')" class="px-2.5 py-1.5 rounded-xl bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold flex items-center gap-1">
        <i data-lucide="save" class="w-3.5 h-3.5"></i> <span class="hidden sm:inline">Draft</span> (${draftCount})
      </button>
    ` : '';
    if (draftCount > 0) safeCreateIcons();
  }

  // 3. Mobile Bottom Nav: kelas aktif + titik draft + highlight "Lainnya"
  document.querySelectorAll('[data-bottom-tab]').forEach(btn => {
    const tab = btn.getAttribute('data-bottom-tab');
    const isActive = tab === curTab;
    btn.className = `relative flex flex-col items-center justify-center flex-1 py-1 rounded-xl text-[10px] font-bold transition ${
      isActive ? 'text-brand' : 'text-slate-500'
    }`;

    if (tab === 'jadwal') {
      const oldDot = btn.querySelector('[data-mobile-draft-dot]');
      if (draftCount > 0 && !oldDot) {
        btn.insertAdjacentHTML('beforeend', `<span data-mobile-draft-dot class="absolute top-0.5 right-1/4 w-2 h-2 rounded-full bg-amber-500"></span>`);
      } else if (draftCount === 0 && oldDot) {
        oldDot.remove();
      }
    }
  });

  const moreBtn = document.querySelector('[data-bottom-more]');
  if (moreBtn) {
    moreBtn.className = `flex flex-col items-center justify-center flex-1 py-1 rounded-xl text-[10px] font-bold ${
      DRAWER_ADMIN_TABS.includes(curTab) ? 'text-brand' : 'text-slate-500'
    }`;
  }
}

function switchTab(tab) {
  const allowed = getAllowedTabsForUser();
  if (!allowed.includes(tab)) {
    return showToast('Menu ini hanya dapat diakses oleh Admin.', 'warning');
  }
  // Reset preview warna tema jika keluar dari Pengaturan tanpa menyimpan
  if (STATE.currentTab === 'pengaturan' && tab !== 'pengaturan') {
    const savedTheme = STATE.data?.Setting?.Theme_Color;
    if (savedTheme) applyTheme(savedTheme);
  }
  STATE.currentTab = tab;
  closeMobileDrawer();

  // Jika shell sudah terpasang, cukup ganti isi tab & status aktif tanpa flicker
  if (document.getElementById('tab-content')) {
    renderCurrentTab();
  } else {
    renderAppShell();
  }
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function renderCurrentTab() {
  const container = document.getElementById('tab-content');
  if (!container) return;

  const titleEl = document.getElementById('topbar-title');
  if (titleEl) titleEl.textContent = TAB_META[STATE.currentTab]?.label || 'Dashboard';

  // Sinkronkan status aktif & jumlah badge draft di sidebar, topbar, dan bottom nav
  updateNavActiveAndDraftUI();

  const isAdmin = STATE.user?.Role === 'Admin';
  let html = '';

  switch (STATE.currentTab) {
    case 'dashboard':
      html = renderDashboardHTML();
      break;
    case 'jadwal':
      html = typeof renderJadwalHTML === 'function' ? renderJadwalHTML() : '';
      break;
    case 'absensi':
      html = typeof renderAbsensiHTML === 'function' ? renderAbsensiHTML() : '';
      break;
    case 'rekap':
      html = typeof renderRekapHTML === 'function' ? renderRekapHTML() : '';
      break;
    case 'tagihan':
      html = isAdmin && typeof renderTagihanHTML === 'function' ? renderTagihanHTML() : '';
      break;
    case 'fee':
      html = typeof renderFeeHTML === 'function' ? renderFeeHTML() : '';
      break;
    case 'murid':
      html = isAdmin && typeof renderMuridHTML === 'function' ? renderMuridHTML() : '';
      break;
    case 'kelompok':
      html = isAdmin && typeof renderKelompokHTML === 'function' ? renderKelompokHTML() : '';
      break;
    case 'master':
      html = isAdmin && typeof renderMasterHTML === 'function' ? renderMasterHTML() : '';
      break;
    case 'pengaturan':
      html = isAdmin && typeof renderPengaturanHTML === 'function' ? renderPengaturanHTML() : '';
      break;
    default:
      html = renderDashboardHTML();
  }

  container.innerHTML = html;
  safeCreateIcons();
}

function openMobileDrawer() {
  const root = document.getElementById('mobile-drawer-root');
  if (!root) return;
  root.innerHTML = `
    <div onclick="event.stopPropagation()" class="bg-white rounded-t-3xl w-full p-5 pb-7 shadow-2xl border-t border-slate-200 animate-[fadeIn_0.15s_ease] space-y-4">
      <div class="w-10 h-1 bg-slate-300 rounded-full mx-auto"></div>
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2.5 min-w-0">
          ${renderAvatarHTML(STATE.user, 'w-10 h-10', 'text-xs')}
          <div class="min-w-0">
            <p class="text-sm font-bold text-slate-900 truncate">${esc(STATE.user.Nama_Tampil)}</p>
            <p class="text-xs text-slate-500">${esc(STATE.user.Role)}</p>
          </div>
        </div>
        <button type="button" onclick="closeMobileDrawer()" class="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
          <i data-lucide="x" class="w-5 h-5"></i>
        </button>
      </div>

      <div class="grid grid-cols-3 gap-2.5">
        ${DRAWER_ADMIN_TABS.map(tab => {
          const meta = TAB_META[tab];
          const active = STATE.currentTab === tab;
          return `
            <button type="button" onclick="switchTab('${tab}')" class="p-3 rounded-2xl border flex flex-col items-center gap-1.5 text-center transition ${active ? 'bg-brand-soft border-brand text-brand' : 'bg-slate-50 border-slate-200 text-slate-700'}">
              <i data-lucide="${meta.icon}" class="w-5 h-5"></i>
              <span class="text-[11px] font-bold leading-tight">${esc(meta.short)}</span>
            </button>
          `;
        }).join('')}
      </div>

      <div class="flex gap-2 pt-2 border-t border-slate-100">
        <button type="button" onclick="closeMobileDrawer(); openMyProfileModal();" class="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5">
          <i data-lucide="user-cog" class="w-4 h-4"></i> Profil Saya
        </button>
        <button type="button" onclick="logout()" class="flex-1 py-2.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold flex items-center justify-center gap-1.5">
          <i data-lucide="log-out" class="w-4 h-4"></i> Keluar
        </button>
      </div>
    </div>
  `;
  root.classList.remove('hidden');
  root.classList.add('flex');
  root.onclick = closeMobileDrawer;
  safeCreateIcons();
}

function closeMobileDrawer() {
  const root = document.getElementById('mobile-drawer-root');
  if (!root) return;
  root.classList.add('hidden');
  root.classList.remove('flex');
  root.innerHTML = '';
}

/**
 * =========================================================================
 * PROFIL SAYA & UPLOAD/HAPUS AVATAR GOOGLE DRIVE
 * =========================================================================
 */
function openMyProfileModal() {
  const u = STATE.user;
  if (!u) return;
  const linkedPgj = idKey(u.ID_Pengajar)
    ? (STATE.data?.Pengajar || []).find(p => sameId(p.ID_Pengajar, u.ID_Pengajar))
    : null;
  const hasAvatar = Boolean(u.Foto_Data || u.Foto_URL || u.Foto_File_ID);

  openModal(`
    <div class="p-6 space-y-4 overflow-y-auto">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold text-slate-900">Profil Saya</h3>
        <button type="button" onclick="closeModal()" class="text-slate-400 hover:text-slate-600"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>

      <div class="flex items-center gap-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
        ${renderAvatarHTML(u, 'w-16 h-16', 'text-lg')}
        <div class="space-y-2">
          <div>
            <p class="text-sm font-bold text-slate-900">${esc(u.Nama_Tampil)}</p>
            <p class="text-xs text-slate-500">@${esc(u.Username)} • ${esc(u.Role)}${linkedPgj ? ` (${esc(linkedPgj.Nama)})` : ''}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <label class="px-3 py-1.5 rounded-lg bg-brand text-white text-xs font-bold cursor-pointer">
              <input type="file" accept="image/*" class="hidden" data-uid="${esc(u.ID_User)}" onchange="const f=this.files[0]; this.value=''; handleAvatarUpload(f, this.dataset.uid, 'profile')" />
              Ganti Foto
            </label>
            ${hasAvatar ? `<button type="button" data-uid="${esc(u.ID_User)}" onclick="handleAvatarDelete(this.dataset.uid, 'profile')" class="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold">Hapus Foto</button>` : ''}
          </div>
        </div>
      </div>

      <form id="form-my-profile" class="space-y-3 text-sm">
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Nama Tampil</label>
          <input name="Nama_Tampil" value="${esc(u.Nama_Tampil)}" required class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Password Baru <span class="font-normal text-slate-400">(kosongkan jika tidak diubah, min. 4 karakter)</span></label>
          <input type="password" name="Password" minlength="4" autocomplete="new-password" placeholder="••••••" class="w-full px-3 py-2 rounded-xl border border-slate-300 ring-brand" />
        </div>
        <div class="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <button type="button" onclick="closeModal(); logout();" class="px-3.5 py-2 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-bold flex items-center gap-1.5">
            <i data-lucide="log-out" class="w-3.5 h-3.5"></i> Keluar
          </button>
          <div class="flex gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Tutup</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-brand hover-brand text-white text-xs font-bold disabled:opacity-60">Simpan Profil</button>
          </div>
        </div>
      </form>
    </div>
  `, 'max-w-md');

  document.getElementById('form-my-profile').onsubmit = async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    if (submitBtn?.disabled) return;

    const fd = Object.fromEntries(new FormData(e.target).entries());
    const nextNama = String(fd.Nama_Tampil || '').trim();
    const rawPwd = String(fd.Password || '');
    const nextPwd = rawPwd.trim();

    if (!nextNama) return showToast('Nama tampil wajib diisi.', 'warning');
    if (rawPwd.length > 0 && nextPwd.length < 4) {
      return showToast('Password baru minimal 4 karakter (bukan spasi saja).', 'warning');
    }

    if (submitBtn) submitBtn.disabled = true;
    const payload = { ID_User: u.ID_User, Nama_Tampil: nextNama };
    if (nextPwd) payload.Password = nextPwd;

    try {
      await apiPost('upsertRow', { sheet: 'Users', data: payload, actor: STATE.user.Nama_Tampil });
      STATE.user = { ...STATE.user, Nama_Tampil: nextNama };
      saveSessionToStorage();
      if (typeof upsertLocalRow === 'function') {
        upsertLocalRow('Users', 'ID_User', { ID_User: u.ID_User, Nama_Tampil: nextNama });
      }
      closeModal();
      renderAppShell();
      showToast('Profil berhasil diperbarui!');
      refreshData({ silent: true }).catch(() => {});
    } catch (err) {
      if (err?.authExpired) return;
      showToast(err.message, 'error');
      if (submitBtn) submitBtn.disabled = false;
    }
  };
}

async function handleAvatarUpload(file, idUser, source = 'profile') {
  if (!file) return;
  if (!String(file.type || '').startsWith('image/')) {
    return showToast('File harus berupa gambar (JPG, PNG, atau WebP).', 'warning');
  }
  try {
    showLoading(true, 'Mengompres & mengunggah foto...');
    let comp = await compressImageFile(file, { maxSize: 320, quality: 0.8, keepPng: false });
    const estLen = String(comp?.base64Data || '').length + String(comp?.mimeType || '').length + 16;
    if (estLen > 46000) {
      comp = await compressImageFile(file, { maxSize: 220, quality: 0.72, keepPng: false });
    }
    const targetUser = (STATE.data?.Users || []).find(u => sameId(u.ID_User, idUser))
      || (sameId(STATE.user?.ID_User, idUser) ? STATE.user : null);

    await apiPost('uploadAsset', {
      type: 'avatar',
      targetId: idUser,
      base64Data: comp.base64Data,
      mimeType: comp.mimeType,
      fileName: comp.fileName,
      oldFileId: targetUser?.Foto_File_ID || '',
      actor: STATE.user.Nama_Tampil
    }, { silent: true });

    await refreshData({ silent: true });
    if (!STATE.user) return;
    renderAppShell();
    if (source === 'user' && typeof openUserModal === 'function') openUserModal(idUser);
    else openMyProfileModal();
    showToast('Foto profil berhasil diunggah!');
  } catch (err) {
    if (!err?.authExpired) showToast(err.message, 'error');
  } finally {
    showLoading(false);
  }
}

function handleAvatarDelete(idUser, source = 'profile') {
  openConfirmModal(
    'Hapus Foto Profil?',
    'Foto profil akan dihapus dari Google Drive dan kembali ke inisial nama.',
    async () => {
      const targetUser = (STATE.data?.Users || []).find(u => sameId(u.ID_User, idUser))
        || (sameId(STATE.user?.ID_User, idUser) ? STATE.user : null);
      try {
        await apiPost('deleteAsset', {
          type: 'avatar',
          targetId: idUser,
          fileId: targetUser?.Foto_File_ID || '',
          actor: STATE.user.Nama_Tampil
        });
        await refreshData({ silent: true });
        if (!STATE.user) return;
        renderAppShell();
        if (source === 'user' && typeof openUserModal === 'function') openUserModal(idUser);
        else openMyProfileModal();
        showToast('Foto profil dihapus.');
      } catch (err) {
        if (!err?.authExpired) showToast(err.message, 'error');
      }
    },
    'Ya, Hapus'
  );
}

/**
 * =========================================================================
 * DASHBOARD UTAMA (MENGIKUTI Dashboard_Config & MULTI-KELOMPOK)
 * =========================================================================
 */
function renderDashboardHTML() {
  const isAdmin = STATE.user.Role === 'Admin';
  const cfg = getDashboardConfig();
  const todayYmd = toYMD(new Date());
  const curMonth = todayYmd.slice(0, 7);
  const curW = getCurrentWeekObj();

  const rad = cfg.cardRadius === 'sharp' ? 'rounded-xl' : 'rounded-2xl';
  const pad = cfg.density === 'compact' ? 'p-3.5' : 'p-5';

  const sessions = STATE.data?.Jadwal_Sesi || [];
  const murids = STATE.data?.Murid || [];
  const activeMurids = murids.filter(m => m.Status === 'Aktif');
  const kelompoks = getKelompokList();
  const activeKelompoks = kelompoks.filter(k => k.Status !== 'Nonaktif');
  const pgjList = STATE.data?.Pengajar || [];
  const activePgjList = pgjList.filter(p => p.Status !== 'Nonaktif');

  const weekSessions = sessions.filter(s => {
    const tgl = normYmdKey(s.Tanggal);
    return Boolean(tgl) && tgl >= curW.startDate && tgl <= curW.endDate && s.Status_Sesi !== 'Kosong / Libur';
  });
  const weekDone = weekSessions.filter(s => s.Status_Sesi === 'Selesai').length;
  const weekPct = weekSessions.length > 0 ? Math.round((weekDone / weekSessions.length) * 100) : 0;

  const todaySessions = sessions
    .filter(s => normYmdKey(s.Tanggal) === todayYmd)
    .sort((a, b) => String(a.Jam_Mulai || '').localeCompare(String(b.Jam_Mulai || '')));
  const todayActiveCount = todaySessions.filter(s => s.Status_Sesi !== 'Kosong / Libur').length;

  const bills = isAdmin ? calculateStudentBills(curMonth) : [];
  const totalPiutang = bills.reduce((s, b) => s + b.sisa, 0);
  const totalMasuk = bills.reduce((s, b) => s + b.dibayar, 0);
  const belumLunasCount = bills.filter(b => b.sisa > 0).length;

  const feeData = getTeacherFeeData(curMonth, isAdmin ? '' : (idKey(STATE.user.ID_Pengajar) || '__NONE__'));
  const totalFeeBulan = feeData.reduce((s, f) => s + f.totalFee, 0);
  const totalSesiBulan = feeData.reduce((s, f) => s + f.totalPertemuan, 0);

  // Banner Header
  let bannerHtml = '';
  if (cfg.showBanner) {
    const styleCls = cfg.bannerStyle === 'solid'
      ? 'bg-brand text-white'
      : cfg.bannerStyle === 'minimal'
        ? 'bg-white border border-slate-200 text-slate-900'
        : 'bg-gradient-to-r from-[var(--brand)] to-[var(--brand-dark)] text-white';
    bannerHtml = `
      <div class="${rad} ${pad} ${styleCls} shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div class="space-y-1 min-w-0">
          <p class="text-[11px] font-bold uppercase tracking-wider ${cfg.bannerStyle === 'minimal' ? 'text-brand' : 'opacity-85'}">
            ${esc(getWibGreeting())}, ${esc(STATE.user.Nama_Tampil)} • ${esc(formatFullDate(todayYmd))}
          </p>
          <h3 class="text-lg sm:text-xl font-extrabold leading-tight">${esc(cfg.bannerTitle)}</h3>
          <p class="text-xs sm:text-sm ${cfg.bannerStyle === 'minimal' ? 'text-slate-500' : 'opacity-90'}">${esc(cfg.bannerSubtitle)}</p>
        </div>
        <button type="button" onclick="switchTab('jadwal')" class="px-4 py-2.5 rounded-xl text-xs font-bold shrink-0 ${cfg.bannerStyle === 'minimal' ? 'bg-brand text-white' : 'bg-white text-slate-900'} shadow-xs flex items-center gap-1.5">
          <i data-lucide="calendar-days" class="w-4 h-4"></i> Buka Jadwal
        </button>
      </div>
    `;
  }

  // Peringatan khusus Pengajar belum tertaut
  const unlinkWarn = (!isAdmin && !idKey(STATE.user.ID_Pengajar)) ? `
    <div class="${rad} p-4 bg-amber-50 border border-amber-300 text-amber-900 text-xs sm:text-sm flex items-start gap-2.5">
      <i data-lucide="alert-triangle" class="w-5 h-5 text-amber-600 shrink-0 mt-0.5"></i>
      <div>
        <strong>Akun Belum Ditautkan ke Data Pengajar.</strong>
        <p class="text-xs mt-0.5">Hubungi Admin agar akun <b>@${esc(STATE.user.Username)}</b> ditautkan ke nama pengajar Anda supaya jadwal dan fee muncul otomatis.</p>
      </div>
    </div>
  ` : '';

  const widgetRenderers = {
    kpi_cards: () => {
      if (isAdmin) {
        return `
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div class="bg-white border border-slate-200 ${rad} ${pad} shadow-xs">
              <div class="flex items-center justify-between text-slate-500 mb-2">
                <span class="text-xs font-semibold">Sesi Minggu Ini</span>
                <i data-lucide="calendar-days" class="w-4 h-4 text-brand"></i>
              </div>
              <p class="text-2xl font-extrabold text-slate-900">${weekDone}<span class="text-sm font-semibold text-slate-400">/${weekSessions.length}</span></p>
              <p class="text-[11px] text-slate-500 mt-1">${weekPct}% sudah diabsen</p>
            </div>
            <div class="bg-white border border-slate-200 ${rad} ${pad} shadow-xs">
              <div class="flex items-center justify-between text-slate-500 mb-2">
                <span class="text-xs font-semibold">Murid & Kelompok</span>
                <i data-lucide="users" class="w-4 h-4 text-emerald-600"></i>
              </div>
              <p class="text-2xl font-extrabold text-slate-900">${activeMurids.length}</p>
              <p class="text-[11px] text-slate-500 mt-1">${activeKelompoks.length} kelompok belajar aktif</p>
            </div>
            <div class="bg-white border border-slate-200 ${rad} ${pad} shadow-xs">
              <div class="flex items-center justify-between text-slate-500 mb-2">
                <span class="text-xs font-semibold">Sisa Tagihan ${esc(formatBulanSaja(curMonth))}</span>
                <i data-lucide="receipt" class="w-4 h-4 text-amber-600"></i>
              </div>
              <p class="text-xl sm:text-2xl font-extrabold text-amber-700 truncate">${formatRp(totalPiutang)}</p>
              <p class="text-[11px] text-slate-500 mt-1">Masuk: ${formatRp(totalMasuk)} (${belumLunasCount} belum lunas)</p>
            </div>
            <div class="bg-white border border-slate-200 ${rad} ${pad} shadow-xs">
              <div class="flex items-center justify-between text-slate-500 mb-2">
                <span class="text-xs font-semibold">Fee Tentor ${esc(formatBulanSaja(curMonth))}</span>
                <i data-lucide="wallet" class="w-4 h-4 text-indigo-600"></i>
              </div>
              <p class="text-xl sm:text-2xl font-extrabold text-slate-900 truncate">${formatRp(totalFeeBulan)}</p>
              <p class="text-[11px] text-slate-500 mt-1">${totalSesiBulan} pertemuan selesai</p>
            </div>
          </div>
        `;
      }
      return `
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div class="bg-white border border-slate-200 ${rad} ${pad} shadow-xs">
            <p class="text-xs font-semibold text-slate-500 mb-1">Sesi Minggu Ini</p>
            <p class="text-2xl font-extrabold text-slate-900">${weekDone}<span class="text-sm font-semibold text-slate-400">/${weekSessions.length}</span></p>
            <p class="text-[11px] text-slate-500 mt-1">${weekPct}% sudah diabsen</p>
          </div>
          <div class="bg-white border border-slate-200 ${rad} ${pad} shadow-xs">
            <p class="text-xs font-semibold text-slate-500 mb-1">Jadwal Hari Ini</p>
            <p class="text-2xl font-extrabold text-brand">${todayActiveCount}</p>
            <p class="text-[11px] text-slate-500 mt-1">sesi mengajar aktif</p>
          </div>
          <div class="bg-white border border-slate-200 ${rad} ${pad} shadow-xs">
            <p class="text-xs font-semibold text-slate-500 mb-1">Total Mengajar (${esc(formatBulanSaja(curMonth))})</p>
            <p class="text-2xl font-extrabold text-slate-900">${totalSesiBulan}</p>
            <p class="text-[11px] text-slate-500 mt-1">pertemuan selesai</p>
          </div>
          <div class="bg-white border border-slate-200 ${rad} ${pad} shadow-xs">
            <p class="text-xs font-semibold text-slate-500 mb-1">Estimasi Fee (${esc(formatBulanSaja(curMonth))})</p>
            <p class="text-xl sm:text-2xl font-extrabold text-emerald-700 truncate">${formatRp(totalFeeBulan)}</p>
            <p class="text-[11px] text-slate-500 mt-1">akumulasi bulan ini</p>
          </div>
        </div>
      `;
    },

    quick_actions: () => {
      if (isAdmin) {
        return `
          <div class="bg-white border border-slate-200 ${rad} ${pad} shadow-xs">
            <h4 class="text-sm font-extrabold text-slate-900 mb-3">Aksi Cepat</h4>
            <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <button type="button" onclick="openSesiModal()" class="p-3 rounded-xl bg-brand-soft border border-brand-soft text-brand text-xs font-bold flex flex-col items-center gap-1.5 hover:opacity-90">
                <i data-lucide="calendar-plus" class="w-4 h-4"></i> Tambah Sesi
              </button>
              <button type="button" onclick="switchTab('absensi')" class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex flex-col items-center gap-1.5 hover:opacity-90">
                <i data-lucide="clipboard-check" class="w-4 h-4"></i> Isi Absensi
              </button>
              <button type="button" onclick="openMuridModal()" class="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 text-xs font-bold flex flex-col items-center gap-1.5 hover:opacity-90">
                <i data-lucide="user-plus" class="w-4 h-4"></i> Tambah Murid
              </button>
              <button type="button" onclick="openKelompokModal()" class="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold flex flex-col items-center gap-1.5 hover:opacity-90">
                <i data-lucide="layers" class="w-4 h-4"></i> Buat Kelompok
              </button>
              <button type="button" onclick="switchTab('tagihan')" class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex flex-col items-center gap-1.5 hover:opacity-90">
                <i data-lucide="receipt" class="w-4 h-4"></i> Cek Tagihan
              </button>
              <button type="button" onclick="switchTab('fee')" class="p-3 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold flex flex-col items-center gap-1.5 hover:opacity-90">
                <i data-lucide="wallet" class="w-4 h-4"></i> Rekap Fee
              </button>
            </div>
          </div>
        `;
      }
      return `
        <div class="bg-white border border-slate-200 ${rad} ${pad} shadow-xs flex flex-wrap gap-2.5">
          <button type="button" onclick="switchTab('jadwal')" class="px-4 py-2.5 rounded-xl bg-brand text-white text-xs font-bold flex items-center gap-1.5"><i data-lucide="calendar-days" class="w-4 h-4"></i> Lihat Jadwal Saya</button>
          <button type="button" onclick="switchTab('absensi')" class="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5"><i data-lucide="clipboard-check" class="w-4 h-4"></i> Isi Absensi</button>
          <button type="button" onclick="switchTab('fee')" class="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold flex items-center gap-1.5"><i data-lucide="wallet" class="w-4 h-4"></i> Fee Bulan Ini</button>
        </div>
      `;
    },

    today_schedule: () => {
      const pgjMap = {};
      pgjList.forEach(p => { pgjMap[idKey(p.ID_Pengajar)] = p; });
      const rngMap = {};
      (STATE.data?.Ruangan || []).forEach(r => { rngMap[idKey(r.ID_Ruangan)] = r; });

      return `
        <div class="bg-white border border-slate-200 ${rad} ${pad} shadow-xs space-y-3">
          <div class="flex items-center justify-between">
            <h4 class="text-sm font-extrabold text-slate-900">Jadwal Hari Ini (${esc(getHariName(new Date()))}, ${esc(formatShortDate(todayYmd))})</h4>
            <button type="button" onclick="switchTab('jadwal')" class="text-xs font-bold text-brand hover:underline">Lihat Minggu Ini</button>
          </div>
          ${todaySessions.length === 0 ? `
            <p class="text-xs text-slate-400 py-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">Tidak ada jadwal kelas hari ini.</p>
          ` : `
            <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              ${todaySessions.map(s => {
                const pgj = pgjMap[idKey(s.ID_Pengajar)];
                const rng = rngMap[idKey(s.ID_Ruangan)];
                const isLibur = s.Status_Sesi === 'Kosong / Libur';
                const isDone = s.Status_Sesi === 'Selesai';
                const color = isLibur ? '#cbd5e1' : (pgj?.Warna_Hex || '#94a3b8');
                const canAbsen = !isLibur && !String(s.ID_Sesi || '').startsWith('DRAFT-');
                return `
                  <div class="border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2 hover:border-slate-300 transition">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <div class="w-1.5 h-10 rounded-full shrink-0" style="background:${esc(color)}"></div>
                      <div class="min-w-0">
                        <p class="text-xs font-extrabold text-slate-900 truncate ${isLibur ? 'line-through opacity-60' : ''}">${esc(s.Kelas_Kelompok)} • ${esc(s.Mapel)}</p>
                        <p class="text-[11px] text-slate-500 truncate">${esc(shellFormatTimeRange(s.Jam_Mulai, s.Jam_Selesai))} ${pgj ? `• ${esc(pgj.Nama)}` : ''} ${rng ? `• ${esc(rng.Nama_Ruang)}` : ''}</p>
                      </div>
                    </div>
                    ${canAbsen ? `
                      <button type="button" data-sesi-id="${esc(s.ID_Sesi)}" onclick="openAbsensiModal(this.dataset.sesiId)" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 ${isDone ? 'bg-emerald-50 text-emerald-700' : 'bg-brand-soft text-brand'}">
                        ${isDone ? '✓ Edit' : 'Absen'}
                      </button>
                    ` : `<span class="text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-100 text-slate-500">${esc(isLibur ? 'Libur' : 'Draft')}</span>`}
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      `;
    },

    attendance_progress: () => `
      <div class="bg-white border border-slate-200 ${rad} ${pad} shadow-xs space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h4 class="text-sm font-extrabold text-slate-900">Progress Absensi Minggu Ini</h4>
            <p class="text-xs text-slate-500">${esc(curW.label)}</p>
          </div>
          <span class="text-lg font-extrabold text-brand">${weekPct}%</span>
        </div>
        <div class="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
          <div class="h-full rounded-full bg-brand transition-all duration-300" style="width:${weekPct}%"></div>
        </div>
        <div class="flex items-center justify-between text-[11px] font-semibold text-slate-500">
          <span>${weekDone} sesi selesai diabsen</span>
          <span>${Math.max(0, weekSessions.length - weekDone)} sesi menunggu</span>
        </div>
      </div>
    `,

    alerts: () => {
      const items = [];
      if (isAdmin) {
        const draftCount = safeDraftCount();
        if (draftCount > 0) {
          items.push({ tone: 'amber', text: `Ada ${draftCount} perubahan draft jadwal belum disimpan ke server.`, action: `switchTab('jadwal')`, btn: 'Buka Jadwal' });
        }
        const needComplete = activeMurids.filter(isStudentNeedCompleteForDashboard);
        if (needComplete.length > 0) {
          items.push({
            tone: 'amber',
            text: `${needComplete.length} murid aktif perlu dilengkapi datanya / tarifnya masih Rp0.`,
            action: `STATE.filters.muridSearch=''; STATE.filters.muridStatus='Aktif'; STATE.filters.muridProgram=''; STATE.filters.muridIncomplete=true; switchTab('murid')`,
            btn: 'Cek Murid'
          });
        }
        const noGroup = activeMurids.filter(m => getKelompokOfMurid(m.ID_Murid).length === 0);
        if (noGroup.length > 0) {
          items.push({ tone: 'sky', text: `${noGroup.length} murid aktif belum terdaftar di kelompok belajar manapun.`, action: `switchTab('kelompok')`, btn: 'Atur Kelompok' });
        }
        const unlinkedPgj = activePgjList.filter(p => !(STATE.data?.Users || []).some(u => sameId(u.ID_Pengajar, p.ID_Pengajar)));
        if (unlinkedPgj.length > 0) {
          items.push({ tone: 'slate', text: `${unlinkedPgj.length} pengajar belum memiliki akun login tertaut.`, action: `STATE.filters.masterTab='pengajar'; switchTab('master')`, btn: 'Lihat' });
        }
        const conflictCount = weekSessions.filter(s => evaluateSessionValidation(s, weekSessions).level === 'red').length;
        if (conflictCount > 0) {
          items.push({ tone: 'rose', text: `Terdeteksi ${conflictCount} sesi berpotensi bentrok pada minggu ini!`, action: `switchTab('jadwal')`, btn: 'Audit' });
        }
        const oldCount = sessions.filter(s => isScheduleOlderForCleanup(s.Tanggal)).length;
        if (oldCount > 0) {
          items.push({ tone: 'slate', text: `Ada ${oldCount} jadwal berusia lebih dari 95 hari (~3 bulan) yang bisa dibersihkan.`, action: `STATE.filters.settingTab='sistem'; switchTab('pengaturan')`, btn: 'Bersihkan' });
        }
        if (belumLunasCount > 0) {
          const hasBelum = bills.some(b => b.status === 'Belum');
          const hasDP = bills.some(b => b.status === 'DP');
          const nextTagihanStatus = (hasBelum && hasDP) ? '' : (hasBelum ? 'Belum' : 'DP');
          items.push({
            tone: 'amber',
            text: `${belumLunasCount} tagihan murid bulan ${formatBulanSaja(curMonth)} belum lunas (${formatRp(totalPiutang)}).`,
            action: `STATE.filters.bulan='${curMonth}'; STATE.filters.tagihanStatus='${nextTagihanStatus}'; switchTab('tagihan')`,
            btn: 'Tagihan'
          });
        }
      } else {
        const pendingMine = weekSessions.filter(s => s.Status_Sesi !== 'Selesai' && normYmdKey(s.Tanggal) <= todayYmd);
        if (pendingMine.length > 0) {
          items.push({ tone: 'amber', text: `Ada ${pendingMine.length} sesi minggu ini yang belum selesai diabsen.`, action: `switchTab('absensi')`, btn: 'Isi Absen' });
        }
      }

      if (items.length === 0) {
        return `
          <div class="bg-white border border-slate-200 ${rad} ${pad} shadow-xs flex items-center gap-3 text-emerald-700">
            <i data-lucide="check-circle-2" class="w-5 h-5 shrink-0"></i>
            <p class="text-xs sm:text-sm font-semibold">Semua rapi! Tidak ada peringatan jadwal, kelompok, maupun tagihan saat ini.</p>
          </div>
        `;
      }

      const toneMap = {
        rose: 'bg-rose-50 border-rose-200 text-rose-800',
        amber: 'bg-amber-50 border-amber-200 text-amber-900',
        sky: 'bg-sky-50 border-sky-200 text-sky-900',
        slate: 'bg-slate-50 border-slate-200 text-slate-800'
      };

      return `
        <div class="bg-white border border-slate-200 ${rad} ${pad} shadow-xs space-y-2.5">
          <h4 class="text-sm font-extrabold text-slate-900">Pusat Perhatian</h4>
          <div class="space-y-2">
            ${items.map(it => `
              <div class="p-3 rounded-xl border ${toneMap[it.tone] || toneMap.slate} flex items-center justify-between gap-2 text-xs font-semibold">
                <span>${esc(it.text)}</span>
                <button type="button" onclick="${it.action}" class="px-2.5 py-1 rounded-lg bg-white border border-black/10 text-[11px] font-bold shrink-0 hover:bg-slate-50">${esc(it.btn)}</button>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    },

    teacher_overview: () => {
      if (!isAdmin) return '';
      return `
        <div class="bg-white border border-slate-200 ${rad} ${pad} shadow-xs space-y-3">
          <div class="flex items-center justify-between">
            <h4 class="text-sm font-extrabold text-slate-900">Ringkasan Pengajar Aktif</h4>
            <button type="button" onclick="STATE.filters.masterTab='pengajar'; switchTab('master')" class="text-xs font-bold text-brand hover:underline">Kelola</button>
          </div>
          ${activePgjList.length === 0 ? `<p class="text-xs text-slate-400">Belum ada pengajar.</p>` : `
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              ${activePgjList.map(p => {
                const f = feeData.find(x => sameId(x.pengajar.ID_Pengajar, p.ID_Pengajar));
                const wCount = weekSessions.filter(s => sameId(s.ID_Pengajar, p.ID_Pengajar)).length;
                const bg = p.Warna_Hex || '#cbd5e1';
                return `
                  <div class="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <div class="w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-extrabold shrink-0 border border-black/10" style="background:${esc(bg)}; color:${getContrastColor(bg)};">
                        ${esc((p.Nama || 'P').slice(0, 2).toUpperCase())}
                      </div>
                      <div class="min-w-0">
                        <p class="text-xs font-bold text-slate-900 truncate">${esc(p.Nama)}</p>
                        <p class="text-[11px] text-slate-500 truncate">${esc(p.Mapel_Utama || '-')} • ${wCount} sesi minggu ini</p>
                      </div>
                    </div>
                    <span class="text-xs font-extrabold text-emerald-700 shrink-0">${formatRp(f?.totalFee || 0)}</span>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      `;
    }
  };

  const widgetHtml = (cfg.widgets || [])
    .filter(w => w.enabled && typeof widgetRenderers[w.id] === 'function')
    .map(w => widgetRenderers[w.id]())
    .filter(Boolean)
    .join('');

  return `${bannerHtml}${unlinkWarn}${widgetHtml}`;
}
