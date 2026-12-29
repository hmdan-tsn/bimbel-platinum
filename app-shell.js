/**
 * =========================================================================
 * BIMBEL PLATINUM — SHELL UI, MODAL CEPAT, LOGIN, DASHBOARD & PUBLIK (V3.1)
 * =========================================================================
 */

/**
 * =========================================================================
 * 1. LOADING, TOAST & MODAL TANPA KEDIP
 * =========================================================================
 */
function showLoading(show, text = 'Memuat data...') {
  const el = document.getElementById('loading-overlay');
  const tx = document.getElementById('loading-text');
  if (!el) return;
  if (tx) tx.textContent = text;
  el.classList.toggle('hidden', !show);
}

function showToast(msg, type = 'success') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const styles = {
    success: 'bg-emerald-600 text-white',
    error: 'bg-rose-600 text-white',
    warning: 'bg-amber-500 text-amber-950',
    info: 'bg-slate-900 text-white'
  };
  const item = document.createElement('div');
  item.className = `pointer-events-auto px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-bold transition-all duration-200 ${styles[type] || styles.info}`;
  item.textContent = msg;
  root.appendChild(item);
  setTimeout(() => {
    item.style.opacity = '0';
    item.style.transform = 'translateY(6px)';
    setTimeout(() => item.remove(), 220);
  }, 3000);
}

function openModal(html, maxWidthClass = 'max-w-xl') {
  const root = document.getElementById('modal-root');
  const box = document.getElementById('modal-box');
  if (!root || !box) return;
  box.className = `bg-white rounded-2xl shadow-2xl border border-slate-200 w-full ${maxWidthClass} max-h-[92vh] flex flex-col overflow-hidden animate-modal-in`;
  box.innerHTML = html;
  root.classList.remove('hidden');
  refreshIcons(box);
}

function updateModalContent(html) {
  const box = document.getElementById('modal-box');
  if (!box) return;
  box.innerHTML = html;
  refreshIcons(box);
}

function closeModal() {
  const root = document.getElementById('modal-root');
  const box = document.getElementById('modal-box');
  if (root) root.classList.add('hidden');
  if (box) box.innerHTML = '';
}

function openConfirmModal(title, message, onConfirm, confirmLabel = 'Ya, Lanjutkan') {
  window.__confirmCb = onConfirm;
  openModal(`
    <div class="p-6 space-y-4">
      <h3 class="text-lg font-extrabold text-slate-900">${esc(title)}</h3>
      <p class="text-sm text-slate-600 leading-relaxed">${esc(message)}</p>
      <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
        <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Batal</button>
        <button type="button" id="btn-confirm-exec" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">${esc(confirmLabel)}</button>
      </div>
    </div>
  `, 'max-w-md');

  const btn = document.getElementById('btn-confirm-exec');
  if (btn) {
    btn.onclick = async () => {
      const cb = window.__confirmCb;
      window.__confirmCb = null;
      closeModal();
      if (typeof cb === 'function') await cb();
    };
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const root = document.getElementById('modal-root');
    if (root && !root.classList.contains('hidden')) closeModal();
  }
});

/**
 * =========================================================================
 * 2. NAVIGASI, SHELL APLIKASI & LOGIN
 * =========================================================================
 */
function getNavItems() {
  const isAdmin = STATE.user?.Role === 'Admin';
  const base = [
    { id: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard' },
    { id: 'jadwal', label: 'Jadwal KBM', icon: 'calendar-days' },
    { id: 'absensi', label: 'Absensi & Jurnal', icon: 'clipboard-check' },
    { id: 'rekap', label: 'Rekap', icon: 'bar-chart-3' }
  ];
  if (isAdmin) {
    base.push(
      { id: 'tagihan', label: 'Tagihan & Nota', icon: 'receipt' },
      { id: 'fee', label: 'Fee Pengajar', icon: 'wallet' },
      { id: 'murid', label: 'Data Murid', icon: 'users' },
      { id: 'kelompok', label: 'Kelompok Belajar', icon: 'layers' },
      { id: 'master', label: 'Master Data', icon: 'database' },
      { id: 'pengaturan', label: 'Pengaturan', icon: 'settings' }
    );
  } else {
    base.push({ id: 'fee', label: 'Fee Saya', icon: 'wallet' });
  }
  return base;
}

function renderLoginPage() {
  const app = document.getElementById('app');
  const nama = STATE.data?.Setting?.Nama_Bimbel || 'BIMBEL PLATINUM';
  const pubUrl = new URL(window.location.href);
  pubUrl.searchParams.set('mode', 'public');

  app.innerHTML = `
    <div class="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-slate-100 via-white to-blue-50">
      <div class="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-200 p-6 sm:p-8 space-y-6">
        <div class="flex flex-col items-center text-center gap-3">
          ${renderLogoHTML('w-16 h-16', 'rounded-2xl')}
          <div>
            <h1 class="text-xl font-extrabold text-slate-900">${esc(nama)}</h1>
            <p class="text-xs text-slate-500 font-medium mt-0.5">Masuk untuk mengelola jadwal, absensi & administrasi</p>
          </div>
        </div>

        <form id="form-login" class="space-y-4 text-sm">
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1">Username</label>
            <input name="username" required autocomplete="username" placeholder="Masukkan username..."
              class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1">Password</label>
            <input type="password" name="password" required autocomplete="current-password" placeholder="••••••"
              class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 ring-brand" />
          </div>
          <button type="submit" class="w-full py-3 rounded-xl bg-brand hover-brand text-white font-extrabold text-sm shadow-sm transition">
            Masuk
          </button>
        </form>

        <div class="pt-4 border-t border-slate-100 text-center">
          <a href="${esc(pubUrl.toString())}" class="inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:underline">
            <i data-lucide="calendar" class="w-3.5 h-3.5"></i> Lihat Jadwal Publik (Tanpa Login)
          </a>
        </div>
      </div>
    </div>
  `;
  refreshIcons(app);

  document.getElementById('form-login').onsubmit = handleLoginSubmit;
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const fd = Object.fromEntries(new FormData(e.target).entries());
  try {
    const user = await apiPost('login', fd, { loadingText: 'Memverifikasi akun...' });
    STATE.user = user;
    localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));

    const cached = loadDataCache(user.Role);
    if (cached) {
      STATE.data = cached;
      applyTheme(STATE.data?.Setting?.Theme_Color);
      applyFavicon();
      renderAppShell();
      refreshData({ silent: true }).then(() => renderAppShell()).catch(() => {});
    } else {
      await refreshData({ silent: false });
      renderAppShell();
    }
    showToast(`Selamat datang, ${user.Nama_Tampil}!`);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function handleLogout() {
  const draftCount = typeof getDraftJadwalCount === 'function' ? getDraftJadwalCount() : 0;
  const msg = draftCount > 0
    ? `Anda memiliki ${draftCount} perubahan jadwal draft yang belum disimpan. Yakin ingin keluar?`
    : 'Keluar dari sesi akun saat ini?';
  openConfirmModal('Keluar Aplikasi?', msg, () => {
    localStorage.removeItem(STORAGE_KEY_USER);
    STATE.user = null;
    if (typeof resetJadwalDraftState === 'function') resetJadwalDraftState();
    renderLoginPage();
  }, 'Ya, Keluar');
}

function renderAppShell() {
  if (!STATE.user) return renderLoginPage();
  const app = document.getElementById('app');
  const navItems = getNavItems();
  if (!navItems.some(n => n.id === STATE.currentTab)) STATE.currentTab = 'dashboard';

  const nama = STATE.data?.Setting?.Nama_Bimbel || 'BIMBEL PLATINUM';
  const ta = STATE.data?.Setting?.Tahun_Ajaran || '';
  const draftCount = typeof getDraftJadwalCount === 'function' ? getDraftJadwalCount() : 0;

  app.innerHTML = `
    <div class="min-h-screen flex flex-col lg:flex-row">
      <!-- Sidebar Desktop -->
      <aside class="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-20">
        <div class="h-16 px-4 flex items-center gap-3 border-b border-slate-100">
          ${renderLogoHTML('w-10 h-10', 'rounded-xl')}
          <div class="min-w-0">
            <h1 class="text-sm font-extrabold text-slate-900 truncate leading-tight">${esc(nama)}</h1>
            ${ta ? `<p class="text-[11px] font-semibold text-slate-400 truncate">${esc(ta)}</p>` : ''}
          </div>
        </div>

        <nav class="flex-1 overflow-y-auto p-3 space-y-1">
          ${navItems.map(n => {
            const active = STATE.currentTab === n.id;
            return `
              <button data-nav-tab="${n.id}" onclick="switchTab('${n.id}')"
                class="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold transition ${active ? 'bg-brand text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'}">
                <span class="flex items-center gap-2.5 min-w-0">
                  <i data-lucide="${n.icon}" class="w-4 h-4 shrink-0"></i>
                  <span class="truncate">${esc(n.label)}</span>
                </span>
                ${n.id === 'jadwal' && draftCount > 0 ? `<span data-draft-badge class="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-amber-950">${draftCount}</span>` : ''}
              </button>
            `;
          }).join('')}
        </nav>

        <div class="p-3 border-t border-slate-100">
          <div onclick="openProfileModal()" class="flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-50 cursor-pointer">
            ${renderAvatarHTML(STATE.user, 'w-9 h-9', 'text-xs')}
            <div class="min-w-0 flex-1">
              <p class="text-xs font-extrabold text-slate-900 truncate">${esc(STATE.user.Nama_Tampil)}</p>
              <p class="text-[10px] font-semibold text-slate-500">${esc(STATE.user.Role)}</p>
            </div>
            <i data-lucide="chevron-right" class="w-4 h-4 text-slate-400"></i>
          </div>
        </div>
      </aside>

      <!-- Main Area -->
      <div class="flex-1 lg:pl-64 flex flex-col min-w-0">
        <!-- Topbar -->
        <header class="sticky top-0 z-20 h-14 sm:h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <button onclick="openMobileDrawer()" class="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50">
              <i data-lucide="menu" class="w-4 h-4"></i>
            </button>
            <div class="lg:hidden">${renderLogoHTML('w-8 h-8', 'rounded-lg')}</div>
            <div class="min-w-0">
              <h2 id="page-title" class="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                ${esc(navItems.find(n => n.id === STATE.currentTab)?.label || 'Dashboard')}
              </h2>
            </div>
          </div>

          <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button onclick="handleManualRefresh()" title="Sinkronkan Data Terbaru"
              class="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>
              <span class="hidden sm:inline">Sinkron</span>
            </button>
            <button onclick="openProfileModal()" class="lg:hidden p-1 rounded-full">
              ${renderAvatarHTML(STATE.user, 'w-8 h-8', 'text-[11px]')}
            </button>
            <button onclick="handleLogout()" title="Keluar"
              class="p-2 rounded-xl border border-slate-200 hover:bg-rose-50 hover:text-rose-600 text-slate-600">
              <i data-lucide="log-out" class="w-4 h-4"></i>
            </button>
          </div>
        </header>

        <!-- Page Content -->
        <main id="main-content" class="flex-1 p-3 sm:p-5 lg:p-6 max-w-[1440px] w-full mx-auto space-y-4"></main>
      </div>
    </div>

    <!-- Drawer Mobile -->
    <div id="mobile-drawer" class="hidden fixed inset-0 z-40 lg:hidden">
      <div onclick="closeMobileDrawer()" class="absolute inset-0 bg-slate-900/50"></div>
      <div class="relative w-72 max-w-[82vw] h-full bg-white shadow-2xl flex flex-col">
        <div class="h-16 px-4 flex items-center justify-between border-b border-slate-100">
          <div class="flex items-center gap-2.5 min-w-0">
            ${renderLogoHTML('w-9 h-9', 'rounded-xl')}
            <span class="text-sm font-extrabold text-slate-900 truncate">${esc(nama)}</span>
          </div>
          <button onclick="closeMobileDrawer()" class="p-1.5 text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <nav class="flex-1 overflow-y-auto p-3 space-y-1">
          ${navItems.map(n => {
            const active = STATE.currentTab === n.id;
            return `
              <button onclick="switchTab('${n.id}'); closeMobileDrawer();"
                class="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold ${active ? 'bg-brand text-white' : 'text-slate-600 hover:bg-slate-100'}">
                <span class="flex items-center gap-2.5">
                  <i data-lucide="${n.icon}" class="w-4 h-4"></i>
                  <span>${esc(n.label)}</span>
                </span>
                ${n.id === 'jadwal' && draftCount > 0 ? `<span class="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-amber-950">${draftCount}</span>` : ''}
              </button>
            `;
          }).join('')}
        </nav>
      </div>
    </div>
  `;

  refreshIcons(app);
  renderCurrentTab();
}

function openMobileDrawer() {
  const el = document.getElementById('mobile-drawer');
  if (el) el.classList.remove('hidden');
}

function closeMobileDrawer() {
  const el = document.getElementById('mobile-drawer');
  if (el) el.classList.add('hidden');
}

function switchTab(tabId) {
  STATE.currentTab = tabId;
  // Update gaya tombol navigasi tanpa merender ulang seluruh shell
  const navItems = getNavItems();
  const titleEl = document.getElementById('page-title');
  if (titleEl) titleEl.textContent = navItems.find(n => n.id === tabId)?.label || 'Dashboard';

  document.querySelectorAll('[data-nav-tab]').forEach(btn => {
    const active = btn.dataset.navTab === tabId;
    btn.className = `w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold transition ${active ? 'bg-brand text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'}`;
  });
  renderCurrentTab();
}

function renderCurrentTab() {
  const main = document.getElementById('main-content');
  if (!main) return;

  // Pertahankan fokus & posisi kursor bila sedang mengetik di kotak pencarian
  const activeEl = document.activeElement;
  const activeId = activeEl && activeEl.id && main.contains(activeEl) ? activeEl.id : '';
  const selStart = activeId && typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null;
  const selEnd = activeId && typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null;

  let html = '';
  switch (STATE.currentTab) {
    case 'dashboard': html = renderDashboardHTML(); break;
    case 'jadwal': html = renderJadwalHTML(); break;
    case 'absensi': html = renderAbsensiHTML(); break;
    case 'rekap': html = renderRekapHTML(); break;
    case 'tagihan': html = renderTagihanHTML(); break;
    case 'fee': html = renderFeeHTML(); break;
    case 'murid': html = renderMuridHTML(); break;
    case 'kelompok': html = renderKelompokHTML(); break;
    case 'master': html = renderMasterHTML(); break;
    case 'pengaturan': html = renderPengaturanHTML(); break;
    default: html = renderDashboardHTML();
  }

  main.innerHTML = html;
  refreshIcons(main);

  if (activeId) {
    const restored = document.getElementById(activeId);
    if (restored) {
      restored.focus();
      if (selStart !== null && restored.setSelectionRange) {
        try { restored.setSelectionRange(selStart, selEnd); } catch (e) {}
      }
    }
  }
}

async function handleManualRefresh() {
  try {
    await refreshData({ silent: false, fresh: true });
    renderAppShell();
    showToast('Data terbaru berhasil disinkronkan!');
  } catch (err) {
    showToast('Gagal sinkron: ' + err.message, 'error');
  }
}

/**
 * =========================================================================
 * 3. DASHBOARD
 * =========================================================================
 */
function renderDashboardHTML() {
  const cfg = getDashboardConfig();
  const isAdmin = STATE.user?.Role === 'Admin';
  const todayYmd = toYMD(new Date());
  const curW = getCurrentWeekObj();
  const curYm = todayYmd.slice(0, 7);
  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[p.ID_Pengajar] = p; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[r.ID_Ruangan] = r; });

  const allSessions = STATE.data?.Jadwal_Sesi || [];
  const mySessions = isAdmin ? allSessions : allSessions.filter(s => s.ID_Pengajar === STATE.user.ID_Pengajar);
  const todaySessions = mySessions
    .filter(s => s.Tanggal === todayYmd && s.Status_Sesi !== 'Kosong / Libur')
    .sort((a, b) => (a.Jam_Mulai || '').localeCompare(b.Jam_Mulai || ''));

  const weekPending = mySessions
    .filter(s => s.Tanggal >= curW.startDate && s.Tanggal <= curW.endDate && s.Status_Sesi !== 'Selesai' && s.Status_Sesi !== 'Kosong / Libur')
    .sort((a, b) => (a.Tanggal + a.Jam_Mulai).localeCompare(b.Tanggal + b.Jam_Mulai));

  const aktifMurid = (STATE.data?.Murid || []).filter(m => m.Status === 'Aktif').length;
  const aktifKelompok = getKelompokList().filter(k => k.Status !== 'Nonaktif').length;

  let statsCards = '';
  if (isAdmin) {
    const bills = calculateStudentBills(curYm);
    const totalMasuk = bills.reduce((s, b) => s + b.dibayar, 0);
    const totalSisa = bills.reduce((s, b) => s + b.sisa, 0);
    statsCards = `
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Sesi Hari Ini</p>
        <p class="text-2xl font-extrabold text-slate-900 mt-1">${todaySessions.length}</p>
        <p class="text-[11px] text-slate-500">${esc(getHariName(new Date()))}, ${esc(formatShortDate(todayYmd))}</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Murid & Kelompok Aktif</p>
        <p class="text-2xl font-extrabold text-brand mt-1">${aktifMurid}</p>
        <p class="text-[11px] text-slate-500">${aktifKelompok} kelompok belajar</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Pembayaran Masuk</p>
        <p class="text-xl font-extrabold text-emerald-700 mt-1 truncate">${formatRp(totalMasuk)}</p>
        <p class="text-[11px] text-slate-500">${esc(formatBulanNama(curYm))}</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Sisa Piutang</p>
        <p class="text-xl font-extrabold text-amber-700 mt-1 truncate">${formatRp(totalSisa)}</p>
        <p class="text-[11px] text-slate-500">${weekPending.length} sesi belum diabsen</p>
      </div>
    `;
  } else {
    const myFee = getTeacherFeeData(curYm, STATE.user.ID_Pengajar)[0];
    statsCards = `
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Jadwal Saya Hari Ini</p>
        <p class="text-2xl font-extrabold text-slate-900 mt-1">${todaySessions.length}</p>
        <p class="text-[11px] text-slate-500">${esc(getHariName(new Date()))}, ${esc(formatShortDate(todayYmd))}</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Belum Diabsen Minggu Ini</p>
        <p class="text-2xl font-extrabold text-amber-600 mt-1">${weekPending.length}</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Pertemuan Bulan Ini</p>
        <p class="text-2xl font-extrabold text-brand mt-1">${myFee ? myFee.totalPertemuan : 0}</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <p class="text-xs font-semibold text-slate-500">Estimasi Fee Bulan Ini</p>
        <p class="text-xl font-extrabold text-emerald-700 mt-1 truncate">${formatRp(myFee ? myFee.totalFee : 0)}</p>
      </div>
    `;
  }

  const bannerCls = cfg.bannerStyle === 'minimal'
    ? 'bg-white border border-slate-200 text-slate-900'
    : (cfg.bannerStyle === 'solid'
        ? 'bg-brand text-white'
        : 'bg-gradient-to-r from-[var(--brand)] to-slate-900 text-white');

  const bannerHtml = cfg.showBanner ? `
    <div class="${bannerCls} rounded-2xl p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
      <div class="space-y-1">
        <h3 class="text-lg sm:text-xl font-extrabold leading-tight">${esc(cfg.bannerTitle)}</h3>
        <p class="text-xs sm:text-sm ${cfg.bannerStyle === 'minimal' ? 'text-slate-500' : 'opacity-85'}">${esc(cfg.bannerSubtitle)}</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button onclick="switchTab('jadwal')" class="px-4 py-2 rounded-xl text-xs font-bold ${cfg.bannerStyle === 'minimal' ? 'bg-brand text-white' : 'bg-white text-slate-900'}">Buka Jadwal</button>
        <button onclick="switchTab('absensi')" class="px-4 py-2 rounded-xl text-xs font-bold ${cfg.bannerStyle === 'minimal' ? 'bg-slate-100 text-slate-800' : 'bg-white/15 text-white border border-white/25'}">Isi Absensi</button>
      </div>
    </div>
  ` : '';

  const padCls = cfg.density === 'compact' ? 'p-3' : 'p-4';
  const widgetBlocks = {
    stats: `<div class="grid grid-cols-2 lg:grid-cols-4 gap-3">${statsCards}</div>`,
    today: `
      <div class="bg-white rounded-2xl border border-slate-200 ${padCls} shadow-xs space-y-3">
        <div class="flex items-center justify-between">
          <h4 class="text-sm font-extrabold text-slate-900">Jadwal Hari Ini (${todaySessions.length})</h4>
          <button onclick="switchTab('jadwal')" class="text-xs font-bold text-brand hover:underline">Lihat Semua</button>
        </div>
        ${todaySessions.length === 0 ? `<p class="text-xs text-slate-400 py-4 text-center">Tidak ada sesi terjadwal hari ini.</p>` : `
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            ${todaySessions.map(s => {
              const pgj = pgjMap[s.ID_Pengajar];
              const rng = rngMap[s.ID_Ruangan];
              const isDone = s.Status_Sesi === 'Selesai';
              return `
                <div class="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2.5">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div class="w-1.5 h-10 rounded-full shrink-0" style="background:${esc(pgj?.Warna_Hex || '#cbd5e1')}"></div>
                    <div class="min-w-0">
                      <p class="text-xs sm:text-sm font-extrabold text-slate-900 truncate">${esc(s.Kelas_Kelompok)} • ${esc(s.Mapel)}</p>
                      <p class="text-[11px] text-slate-500 truncate">${esc(formatTimeRange(s.Jam_Mulai, s.Jam_Selesai))}${pgj ? ` • ${esc(pgj.Nama)}` : ''}${rng ? ` • ${esc(rng.Nama_Ruang)}` : ''}</p>
                    </div>
                  </div>
                  <button onclick="openAbsensiModal('${esc(s.ID_Sesi)}')" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 ${isDone ? 'bg-emerald-50 text-emerald-700' : 'bg-brand text-white'}">
                    ${isDone ? '✓ Selesai' : 'Absen'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `,
    pending: `
      <div class="bg-white rounded-2xl border border-slate-200 ${padCls} shadow-xs space-y-3">
        <div class="flex items-center justify-between">
          <h4 class="text-sm font-extrabold text-slate-900">Sesi Minggu Ini Belum Diabsen (${weekPending.length})</h4>
          <button onclick="switchTab('absensi')" class="text-xs font-bold text-brand hover:underline">Buka Absensi</button>
        </div>
        ${weekPending.length === 0 ? `<p class="text-xs text-emerald-700 font-semibold py-3 text-center">✓ Semua sesi minggu ini sudah diabsen.</p>` : `
          <div class="space-y-2">
            ${weekPending.slice(0, 6).map(s => `
              <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <div class="min-w-0">
                  <p class="font-bold text-slate-900 truncate">${esc(s.Kelas_Kelompok)} • ${esc(s.Mapel)}</p>
                  <p class="text-[11px] text-slate-500">${esc(s.Hari)}, ${esc(formatShortDate(s.Tanggal))} • ${esc(formatTimeRange(s.Jam_Mulai, s.Jam_Selesai))}</p>
                </div>
                <button onclick="openAbsensiModal('${esc(s.ID_Sesi)}')" class="px-3 py-1.5 rounded-lg bg-brand text-white text-[11px] font-bold shrink-0">Isi Absen</button>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `,
    quick: `
      <div class="bg-white rounded-2xl border border-slate-200 ${padCls} shadow-xs space-y-3">
        <h4 class="text-sm font-extrabold text-slate-900">Akses Cepat</h4>
        <div class="flex flex-wrap gap-2">
          ${isAdmin ? `
            <button onclick="switchTab('jadwal'); openSesiModal();" class="px-3.5 py-2 rounded-xl bg-brand text-white text-xs font-bold">+ Sesi Jadwal</button>
            <button onclick="openMuridModal()" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">+ Murid Baru</button>
            <button onclick="openKelompokModal()" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">+ Kelompok</button>
            <button onclick="switchTab('tagihan')" class="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">Tagihan & Nota</button>
          ` : `
            <button onclick="switchTab('jadwal')" class="px-3.5 py-2 rounded-xl bg-brand text-white text-xs font-bold">Jadwal Minggu Ini</button>
            <button onclick="switchTab('fee')" class="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">Lihat Fee Saya</button>
          `}
        </div>
      </div>
    `
  };

  const renderedWidgets = (cfg.widgets || [])
    .filter(w => w.enabled && widgetBlocks[w.id])
    .map(w => widgetBlocks[w.id])
    .join('');

  return `${bannerHtml}${renderedWidgets}`;
}

/**
 * =========================================================================
 * 4. PROFIL PENGGUNA & UPLOAD FOTO PROFIL
 * =========================================================================
 */
function openProfileModal() {
  const u = STATE.user;
  if (!u) return;
  openModal(`
    <div class="p-6 space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-extrabold text-slate-900">Profil Saya</h3>
        <button onclick="closeModal()" class="text-slate-400"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <div class="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
        ${renderAvatarHTML(u, 'w-16 h-16', 'text-lg')}
        <div class="space-y-1.5 min-w-0">
          <p class="text-sm font-extrabold text-slate-900 truncate">${esc(u.Nama_Tampil)}</p>
          <p class="text-xs text-slate-500">@${esc(u.Username)} • ${esc(u.Role)}</p>
          <div class="flex flex-wrap gap-2">
            <label class="px-3 py-1 rounded-lg bg-brand text-white text-xs font-bold cursor-pointer">
              <input type="file" accept="image/*" class="hidden" onchange="handleAvatarUpload(this.files[0], '${esc(u.ID_User)}', 'profile')" />
              Ganti Foto
            </label>
            ${(u.Foto_DataURL || u.Foto_URL || u.Foto_File_ID) ? `<button type="button" onclick="handleAvatarDelete('${esc(u.ID_User)}', 'profile')" class="px-3 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold">Hapus</button>` : ''}
          </div>
        </div>
      </div>
      <div class="flex justify-end gap-2 pt-2 border-t border-slate-100">
        <button onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Tutup</button>
        <button onclick="closeModal(); handleLogout();" class="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold">Keluar</button>
      </div>
    </div>
  `, 'max-w-md');
}

async function handleAvatarUpload(file, userId, source = 'profile') {
  if (!file) return;
  try {
    showLoading(true, 'Memperkecil & mengunggah foto...');
    const comp = await compressImageFile(file, { maxSize: 280, quality: 0.82, keepPng: false, maxBase64Chars: 36000 });
    const targetUser = (STATE.data?.Users || []).find(u => u.ID_User === userId) || STATE.user;
    const res = await apiPost('uploadAsset', {
      type: 'user',
      targetId: userId,
      base64Data: comp.base64Data,
      mimeType: comp.mimeType,
      fileName: comp.fileName,
      oldFileId: targetUser?.Foto_File_ID || '',
      actor: STATE.user.Nama_Tampil
    }, { silent: true });

    const patch = { Foto_File_ID: res.fileId, Foto_URL: res.url, Foto_DataURL: res.dataUrl };
    if (STATE.user && STATE.user.ID_User === userId) {
      STATE.user = { ...STATE.user, ...patch };
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(STATE.user));
    }
    if (Array.isArray(STATE.data?.Users)) {
      const idx = STATE.data.Users.findIndex(u => u.ID_User === userId);
      if (idx >= 0) STATE.data.Users[idx] = { ...STATE.data.Users[idx], ...patch };
      saveDataCache();
    }
    renderAppShell();
    if (source === 'profile') openProfileModal();
    else if (typeof openUserModal === 'function') openUserModal(userId);
    showToast(`Foto diunggah (${comp.sizeKB} KB)!`);
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    showLoading(false);
  }
}

async function handleAvatarDelete(userId, source = 'profile') {
  try {
    const targetUser = (STATE.data?.Users || []).find(u => u.ID_User === userId) || STATE.user;
    await apiPost('deleteAsset', {
      type: 'user',
      targetId: userId,
      fileId: targetUser?.Foto_File_ID || '',
      actor: STATE.user.Nama_Tampil
    }, { loadingText: 'Menghapus foto...' });

    const patch = { Foto_File_ID: '', Foto_URL: '', Foto_DataURL: '' };
    if (STATE.user && STATE.user.ID_User === userId) {
      STATE.user = { ...STATE.user, ...patch };
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(STATE.user));
    }
    if (Array.isArray(STATE.data?.Users)) {
      const idx = STATE.data.Users.findIndex(u => u.ID_User === userId);
      if (idx >= 0) STATE.data.Users[idx] = { ...STATE.data.Users[idx], ...patch };
      saveDataCache();
    }
    renderAppShell();
    if (source === 'profile') openProfileModal();
    else if (typeof openUserModal === 'function') openUserModal(userId);
    showToast('Foto profil dihapus.');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/**
 * =========================================================================
 * 5. HALAMAN JADWAL PUBLIK (READ-ONLY + FILTER KELAS)
 * =========================================================================
 */
function renderPublicSchedulePage() {
  const app = document.getElementById('app');
  const nama = STATE.data?.Setting?.Nama_Bimbel || 'BIMBEL PLATINUM';
  const ta = STATE.data?.Setting?.Tahun_Ajaran || '';
  const { weeks, curW, filtered, classOptions } = getFilteredWeekSessions();
  const pgjList = STATE.data?.Pengajar || [];
  const programNames = Array.from(new Set([
    ...getProgramNames(),
    ...(STATE.data?.Jadwal_Sesi || []).map(s => s.Kategori).filter(Boolean)
  ]));

  const loginUrl = new URL(window.location.href);
  loginUrl.searchParams.delete('mode');

  app.innerHTML = `
    <div class="min-h-screen bg-slate-50 flex flex-col">
      <header class="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 sticky top-0 z-20">
        <div class="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            ${renderLogoHTML('w-10 h-10', 'rounded-xl')}
            <div class="min-w-0">
              <h1 class="text-sm sm:text-base font-extrabold text-slate-900 truncate">${esc(nama)}</h1>
              <p class="text-[11px] font-semibold text-slate-500 truncate">Jadwal KBM Publik ${ta ? `• ${esc(ta)}` : ''}</p>
            </div>
          </div>
          <a href="${esc(loginUrl.toString())}" class="px-3.5 py-2 rounded-xl bg-brand text-white text-xs font-bold shrink-0">
            Login Admin/Pengajar
          </a>
        </div>
      </header>

      <main class="max-w-7xl w-full mx-auto p-3 sm:p-5 space-y-4">
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <select onchange="STATE.filters.weekKey=this.value; renderPublicSchedulePage()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold ring-brand">
              ${weeks.map(w => `<option value="${w.key}" ${w.key === curW.key ? 'selected' : ''}>${esc(w.label)}</option>`).join('')}
            </select>
            <select onchange="STATE.filters.kategori=this.value; renderPublicSchedulePage()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
              <option value="">Semua Program</option>
              ${programNames.map(k => `<option value="${esc(k)}" ${STATE.filters.kategori === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}
            </select>
            <select onchange="STATE.filters.kelas=this.value; renderPublicSchedulePage()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
              <option value="">Semua Kelas / Kelompok</option>
              ${classOptions.map(c => `<option value="${esc(c)}" ${STATE.filters.kelas === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
            </select>
            <select onchange="STATE.filters.pengajar=this.value; renderPublicSchedulePage()" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold ring-brand">
              <option value="">Semua Pengajar</option>
              ${pgjList.map(p => `<option value="${esc(p.ID_Pengajar)}" ${STATE.filters.pengajar === p.ID_Pengajar ? 'selected' : ''}>${esc(p.Nama)}</option>`).join('')}
            </select>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <p class="text-[11px] font-semibold text-slate-500">Pilih <b>Kelas / Kelompok</b> di atas agar jadwal kelas Anda langsung tersaring.</p>
            <div class="flex gap-1.5">
              <button onclick="exportSchedulePNG()" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">PNG</button>
              <button onclick="exportSchedulePDF()" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">PDF</button>
              <button onclick="copyScheduleWA()" class="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">Salin WA</button>
            </div>
          </div>
        </div>

        <div class="md:hidden">
          ${buildMobileScheduleCardsHTML(curW, filtered, { readOnly: true })}
        </div>
        <div class="hidden md:block space-y-4">
          ${buildScheduleTablesByProgramHTML(curW, filtered, { readOnly: true, forExport: false })}
        </div>
      </main>
    </div>
  `;
  refreshIcons(app);
}

/**
 * =========================================================================
 * 6. BOOTSTRAP APLIKASI
 * =========================================================================
 */
async function bootstrapApp() {
  const today = new Date();
  STATE.filters.weekKey = getCurrentWeekObj().key;
  STATE.filters.absenWeekKey = getCurrentWeekObj().key;
  STATE.filters.bulan = toYMD(today).slice(0, 7);
  STATE.filters.mobileScheduleDay = getHariName(today);

  const params = new URLSearchParams(window.location.search);
  STATE.isPublicMode = params.get('mode') === 'public';

  if (STATE.isPublicMode) {
    try {
      const pub = await apiPost('getPublicData', {}, { loadingText: 'Memuat jadwal publik...' });
      STATE.data = pub;
      applyTheme(pub?.Setting?.Theme_Color);
      applyFavicon();
      renderPublicSchedulePage();
    } catch (err) {
      document.getElementById('app').innerHTML = `
        <div class="min-h-screen flex items-center justify-center p-6 text-center">
          <div class="max-w-md bg-white p-6 rounded-2xl border border-rose-200 space-y-2">
            <p class="font-extrabold text-rose-600">Gagal memuat jadwal publik</p>
            <p class="text-xs text-slate-600">${esc(err.message)}</p>
          </div>
        </div>`;
    }
    return;
  }

  // Cek sesi login tersimpan
  try {
    const savedUser = localStorage.getItem(STORAGE_KEY_USER);
    if (savedUser) STATE.user = JSON.parse(savedUser);
  } catch (e) {
    STATE.user = null;
  }

  if (!STATE.user) {
    // Ambil identitas & logo publik secara ringan untuk halaman login + favicon
    apiPost('getPublicData', {}, { silent: true })
      .then(pub => {
        if (!STATE.user && pub) {
          STATE.data = pub;
          applyTheme(pub?.Setting?.Theme_Color);
          applyFavicon();
          renderLoginPage();
        }
      })
      .catch(() => {});
    renderLoginPage();
    return;
  }

  // Muat cache instan lalu sinkronkan di latar belakang (zero-delay startup)
  const cached = loadDataCache(STATE.user.Role);
  if (cached) {
    STATE.data = cached;
    applyTheme(STATE.data?.Setting?.Theme_Color);
    applyFavicon();
    renderAppShell();
    refreshData({ silent: true }).then(() => {
      // Hindari menimpa jika modal sedang terbuka atau draft sedang diedit
      const modalOpen = !document.getElementById('modal-root')?.classList.contains('hidden');
      const hasDraft = typeof getDraftJadwalCount === 'function' && getDraftJadwalCount() > 0;
      if (!modalOpen && !hasDraft) renderAppShell();
    }).catch(() => {});
  } else {
    try {
      await refreshData({ silent: false });
      renderAppShell();
    } catch (err) {
      showToast('Gagal memuat data awal: ' + err.message, 'error');
      renderAppShell();
    }
  }
}

document.addEventListener('DOMContentLoaded', bootstrapApp);
