/**
 * =========================================================================
 * BIMBEL PLATINUM — CORE (CONFIG, STATE, HELPERS, API & ENGINE HITUNGAN)
 * Versi Revisi Tahap 3 — Selaras Code.gs V2.3 & Optimistic UI
 * =========================================================================
 */

// Tempel URL Web App Google Apps Script Anda di dalam tanda kutip di bawah ini
const GAS_URL = "https://script.google.com/macros/s/AKfycbybrnE-LxxW1CWvNlR25n83mEz-BAL146VvfM01fwasGUAL3CQ72LxDRQVsCayij1-kbg/exec";

const BILLABLE_STATUSES = ['Hadir', 'Izin', 'Alpa'];
const ABSEN_OPTIONS = ['Hadir', 'Izin', 'Izin (Pengganti)', 'Alpa'];
const MURID_STATUS_OPTIONS = ['Aktif', 'Cuti', 'Off / Berhenti'];
const DEFAULT_MAPEL_CHIPS = [
  'Matematika', 'IPA', 'IPAS', 'B. Inggris', 'B. Indonesia',
  'Fisika', 'Kimia', 'Biologi', 'IPS', 'Ekonomi',
  'Geografi', 'Sejarah', 'PPKn', 'UTBK / TKA'
];
const HARI_LIST = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const HARI_SHORT = { Senin: 'Sen', Selasa: 'Sel', Rabu: 'Rab', Kamis: 'Kam', Jumat: 'Jum', Sabtu: 'Sab', Minggu: 'Min' };
const BULAN_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BULAN_FULL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const THEME_PRESETS = [
  { name: 'Royal Blue Platinum', hex: '#1d4ed8' },
  { name: 'Emerald', hex: '#059669' },
  { name: 'Indigo', hex: '#4f46e5' },
  { name: 'Rose', hex: '#e11d48' },
  { name: 'Amber', hex: '#d97706' },
  { name: 'Teal', hex: '#0d9488' },
  { name: 'Slate', hex: '#334155' }
];

const TEACHER_COLOR_PALETTE = [
  { hex: '#2563eb', name: 'Biru Royal' },
  { hex: '#059669', name: 'Hijau Emerald' },
  { hex: '#dc2626', name: 'Merah Crimson' },
  { hex: '#d97706', name: 'Oranye Amber' },
  { hex: '#7c3aed', name: 'Ungu Violet' },
  { hex: '#0891b2', name: 'Biru Cyan' },
  { hex: '#db2777', name: 'Pink Magenta' },
  { hex: '#65a30d', name: 'Hijau Lime' },
  { hex: '#ea580c', name: 'Oranye Terang' },
  { hex: '#4f46e5', name: 'Indigo' },
  { hex: '#0d9488', name: 'Teal' },
  { hex: '#eab308', name: 'Kuning Emas' },
  { hex: '#9333ea', name: 'Ungu Plum' },
  { hex: '#0284c7', name: 'Biru Langit' },
  { hex: '#be123c', name: 'Merah Rose' },
  { hex: '#16a34a', name: 'Hijau Daun' },
  { hex: '#f97316', name: 'Jingga' },
  { hex: '#06b6d4', name: 'Aqua' },
  { hex: '#ec4899', name: 'Pink Cerah' },
  { hex: '#92400e', name: 'Coklat Karamel' },
  { hex: '#38bdf8', name: 'Langit Muda' },
  { hex: '#84cc16', name: 'Lime Muda' },
  { hex: '#fbbf24', name: 'Kuning Cerah' },
  { hex: '#475569', name: 'Abu Slate' }
];

const STORAGE_KEY_SESSION = 'bp_user_session_v5';
const STORAGE_KEY_CACHE = 'bp_cache_v5';

/**
 * =========================================================================
 * HELPER ID & STORAGE AMAN
 * =========================================================================
 */
function idKey(v) {
  return String(v ?? '').trim();
}

function sameId(a, b) {
  const ka = idKey(a);
  return ka !== '' && ka === idKey(b);
}

function normYmdKey(v) {
  if (v instanceof Date && !isNaN(v.getTime())) return toYMD(v);
  return String(v ?? '').trim().slice(0, 10);
}

function safeStorageGet(key, fallback = '') {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch (e) {
    return fallback;
  }
}

function safeStorageSet(key, val) {
  try {
    localStorage.setItem(key, val);
    return true;
  } catch (e) {
    console.warn('Gagal menyimpan ke localStorage:', key, e);
    return false;
  }
}

function safeStorageRemove(key) {
  try {
    localStorage.removeItem(key);
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * =========================================================================
 * HELPER STATUS MURID (AKTIF / CUTI / OFF / BERHENTI)
 * =========================================================================
 */
function normalizeMuridStatus(raw) {
  const s = String(raw || '').trim();
  if (!s) return 'Aktif';
  const low = s.toLowerCase();
  if (low === 'aktif') return 'Aktif';
  if (low === 'cuti') return 'Cuti';
  if (low === 'off' || low === 'berhenti' || low === 'off / berhenti' || low === 'off/berhenti' || low === 'nonaktif' || low === 'non-aktif') {
    return 'Off / Berhenti';
  }
  return s;
}

function isMuridAktif(muridOrStatus) {
  const raw = (muridOrStatus && typeof muridOrStatus === 'object') ? muridOrStatus.Status : muridOrStatus;
  return normalizeMuridStatus(raw) === 'Aktif';
}

function getMuridStatusMeta(raw) {
  const st = normalizeMuridStatus(raw);
  if (st === 'Aktif') {
    return {
      value: 'Aktif',
      label: 'Aktif',
      badgeClass: 'bg-emerald-100 text-emerald-700 border border-emerald-200',
      dotClass: 'bg-emerald-500'
    };
  }
  if (st === 'Cuti') {
    return {
      value: 'Cuti',
      label: 'Cuti',
      badgeClass: 'bg-amber-100 text-amber-800 border border-amber-200',
      dotClass: 'bg-amber-500'
    };
  }
  return {
    value: 'Off / Berhenti',
    label: 'Off / Berhenti',
    badgeClass: 'bg-rose-100 text-rose-700 border border-rose-200',
    dotClass: 'bg-rose-500'
  };
}

/**
 * =========================================================================
 * DEFAULT KONFIGURASI PROGRAM & DASHBOARD
 * =========================================================================
 */
function getDefaultProgramConfig() {
  const regTiers = { '1': 20000, '2': 25000, '3': 30000, '4': 35000, '5': 40000, '6': 45000, '7': 50000, '8': 50000, '9+': 50000 };
  return [
    { id: 'prg-reg-sd', name: 'Reguler SD', color: '#2563eb', defaultTipe: 'Offline', defaultSkema: 'Per Pertemuan', defaultTarifMurid: 30000, feeMode: 'tiered', flatFee: 30000, hideSiswaIfFlat: false, tiers: { ...regTiers } },
    { id: 'prg-reg-smpsma', name: 'Reguler SMP/SMA', color: '#0ea5e9', defaultTipe: 'Offline', defaultSkema: 'Per Pertemuan', defaultTarifMurid: 35000, feeMode: 'tiered', flatFee: 35000, hideSiswaIfFlat: false, tiers: { ...regTiers } },
    { id: 'prg-tka', name: 'TKA', color: '#7c3aed', defaultTipe: 'Offline', defaultSkema: 'Paket Bulanan', defaultTarifMurid: 400000, feeMode: 'flat', flatFee: 50000, hideSiswaIfFlat: true, tiers: { '1': 50000, '2': 50000, '3': 50000, '4': 50000, '5': 50000, '6': 50000, '7': 50000, '8': 50000, '9+': 50000 } },
    { id: 'prg-utbk', name: 'UTBK', color: '#059669', defaultTipe: 'Offline', defaultSkema: 'Paket Bulanan', defaultTarifMurid: 500000, feeMode: 'flat', flatFee: 50000, hideSiswaIfFlat: true, tiers: { '1': 50000, '2': 50000, '3': 50000, '4': 50000, '5': 50000, '6': 50000, '7': 50000, '8': 50000, '9+': 50000 } },
    { id: 'prg-privat', name: 'Privat', color: '#d97706', defaultTipe: 'Offline', defaultSkema: 'Per Pertemuan', defaultTarifMurid: 60000, feeMode: 'tiered', flatFee: 25000, hideSiswaIfFlat: false, tiers: { '1': 25000, '2': 30000, '3': 35000, '4': 40000, '5': 45000, '6': 50000, '7': 50000, '8': 50000, '9+': 50000 } },
    { id: 'prg-online', name: 'Kelas Online', color: '#0d9488', defaultTipe: 'Online', defaultSkema: 'Per Pertemuan', defaultTarifMurid: 30000, feeMode: 'flat', flatFee: 30000, hideSiswaIfFlat: false, tiers: { '1': 30000, '2': 30000, '3': 30000, '4': 30000, '5': 30000, '6': 30000, '7': 30000, '8': 30000, '9+': 30000 } }
  ];
}

function getDefaultDashboardConfig() {
  return {
    showBanner: true,
    bannerTitle: 'Selamat Datang di Pusat Kontrol',
    bannerSubtitle: 'Pantau jadwal KBM, kelompok belajar, absensi, tagihan murid, dan fee tentor secara real-time.',
    bannerStyle: 'gradient',
    density: 'comfortable',
    cardRadius: 'rounded',
    widgets: [
      { id: 'kpi_cards', label: 'Ringkasan KPI (4 Kartu)', enabled: true },
      { id: 'quick_actions', label: 'Tombol Aksi Cepat', enabled: true },
      { id: 'today_schedule', label: 'Jadwal Hari Ini', enabled: true },
      { id: 'attendance_progress', label: 'Progress Absensi Minggu Ini', enabled: true },
      { id: 'alerts', label: 'Pusat Perhatian & Tagihan', enabled: true },
      { id: 'teacher_overview', label: 'Ringkasan Pengajar Aktif', enabled: true }
    ]
  };
}

function getDashboardConfig() {
  const raw = STATE.data?.Setting?.Dashboard_Config;
  const def = getDefaultDashboardConfig();
  if (!raw) return def;
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object') return def;
    const validWidgets = Array.isArray(parsed.widgets)
      ? parsed.widgets.filter(w => w && typeof w === 'object' && w.id)
      : [];
    const widgets = validWidgets.length > 0 ? validWidgets : def.widgets;
    return { ...def, ...parsed, widgets };
  } catch (e) {
    return def;
  }
}

/**
 * =========================================================================
 * HELPER TANGGAL, WAKTU, FORMAT JAM & PENGURUTAN KELAS
 * =========================================================================
 */
function toYMD(d) {
  const yr = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  return `${yr}-${mo}-${da}`;
}

function parseYMD(str) {
  if (!str) return new Date();
  if (str instanceof Date && !isNaN(str.getTime())) {
    return new Date(str.getFullYear(), str.getMonth(), str.getDate());
  }
  const clean = String(str).trim().slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  if (!y || isNaN(y)) return new Date();
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function getMondayOf(d) {
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(d, diff);
}

function getHariName(d) {
  const map = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  return map[d.getDay()];
}

function formatShortDate(ymd) {
  const d = parseYMD(ymd);
  return `${d.getDate()} ${BULAN_SHORT[d.getMonth()]}`;
}

function formatFullDate(ymd) {
  const d = parseYMD(ymd);
  return `${d.getDate()} ${BULAN_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

function formatBulanNama(ym) {
  if (!ym || !String(ym).includes('-')) return ym || '';
  const [y, m] = String(ym).trim().slice(0, 7).split('-').map(Number);
  return `${BULAN_FULL[(m || 1) - 1] || ''} ${y || ''}`.trim();
}

function formatBulanSaja(ym) {
  if (!ym || !String(ym).includes('-')) return ym || '';
  const [, m] = String(ym).trim().slice(0, 7).split('-').map(Number);
  return `${BULAN_FULL[(m || 1) - 1] || ''}`;
}

function buildWeekObj(mondayDate) {
  const sundayDate = addDays(mondayDate, 6);
  const weekOfMonth = Math.ceil(mondayDate.getDate() / 7);
  const sameYear = mondayDate.getFullYear() === sundayDate.getFullYear();
  const startStr = sameYear
    ? `${mondayDate.getDate()} ${BULAN_SHORT[mondayDate.getMonth()]}`
    : `${mondayDate.getDate()} ${BULAN_SHORT[mondayDate.getMonth()]} ${mondayDate.getFullYear()}`;
  const endStr = `${sundayDate.getDate()} ${BULAN_SHORT[sundayDate.getMonth()]} ${sundayDate.getFullYear()}`;
  const label = `Minggu ${weekOfMonth} (${startStr} – ${endStr})`;
  const datesByHari = {};
  HARI_LIST.forEach((h, idx) => { datesByHari[h] = toYMD(addDays(mondayDate, idx)); });
  return { key: toYMD(mondayDate), label, startDate: toYMD(mondayDate), endDate: toYMD(sundayDate), datesByHari };
}

function getAvailableWeeks() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const currentMon = getMondayOf(today);
  const cutoff = addDays(today, -95);
  const weeks = [];
  for (let w = -13; w <= 4; w++) {
    const mon = addDays(currentMon, w * 7);
    const sun = addDays(mon, 6);
    if (sun >= cutoff) weeks.push(buildWeekObj(mon));
  }
  return weeks.reverse();
}

function getCurrentWeekObj() {
  return buildWeekObj(getMondayOf(new Date()));
}

function isOlderThan90Days(ymd) {
  const clean = normYmdKey(ymd);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return parseYMD(clean) < addDays(today, -95);
}

function esc(str) {
  return String(str === undefined || str === null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normKey(str) {
  return String(str || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseIdList(raw) {
  const seen = {};
  const out = [];
  String(raw || '').split(',').forEach(s => {
    const id = s.trim();
    if (id && !seen[id]) { seen[id] = true; out.push(id); }
  });
  return out;
}

function serializeIdList(arr) {
  const seen = {};
  const out = [];
  (arr || []).forEach(s => {
    const id = String(s ?? '').trim();
    if (id && !seen[id]) { seen[id] = true; out.push(id); }
  });
  return out.join(', ');
}

function formatRp(num) {
  const n = Number(num || 0);
  return (n < 0 ? '-' : '') + 'Rp' + Math.abs(n).toLocaleString('id-ID');
}

function formatRpDec(num) {
  const n = Number(num || 0);
  return (n < 0 ? '-' : '') + 'Rp' + Math.abs(n).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function generateId(prefix) {
  return prefix + '-' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 90 + 10);
}

function timeToMin(t) {
  if (!t || !String(t).includes(':')) return -1;
  const [h, m] = String(t).trim().split(':').map(Number);
  if (isNaN(h)) return -1;
  return (h * 60) + (m || 0);
}

function normalizeTimeHHMM(val, fallback = '14:30') {
  const s = String(val || '').trim();
  const match = s.match(/^(\d{1,2})\s*[:.]\s*(\d{1,2})$/);
  if (!match) return fallback;
  const h = Math.min(23, Math.max(0, parseInt(match[1], 10)));
  const m = Math.min(59, Math.max(0, parseInt(match[2], 10)));
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function addMinutesToTime(hhmm, mins = 90) {
  const start = timeToMin(hhmm);
  if (start < 0) return hhmm || '16:00';
  const total = Math.min(23 * 60 + 59, Math.max(0, start + mins));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function isOverlap(s1, e1, s2, e2) {
  const a1 = timeToMin(s1), b1 = timeToMin(e1), a2 = timeToMin(s2), b2 = timeToMin(e2);
  if (a1 < 0 || b1 < 0 || a2 < 0 || b2 < 0) return false;
  return a1 < b2 && a2 < b1;
}

function formatWaNumber(no) {
  let n = String(no || '').replace(/[^0-9]/g, '');
  if (n.startsWith('0')) n = '62' + n.slice(1);
  else if (n.startsWith('8')) n = '62' + n;
  return n;
}

function getWibGreeting() {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat Pagi';
  if (h < 15) return 'Selamat Siang';
  if (h < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

// Urutkan nama kelas dari tingkat angka terendah baru abjad (1, 2A, 2B, 3, 4A, ..., 10, 11A, 12)
function compareClassName(a, b) {
  const sa = String(a || '').trim();
  const sb = String(b || '').trim();
  const na = sa.match(/\d+/);
  const nb = sb.match(/\d+/);
  if (na && nb) {
    const diff = parseInt(na[0], 10) - parseInt(nb[0], 10);
    if (diff !== 0) return diff;
  } else if (na && !nb) {
    return -1;
  } else if (!na && nb) {
    return 1;
  }
  return sa.localeCompare(sb, 'id', { numeric: true, sensitivity: 'base' });
}

// Format jam 24 Jam (default) atau 12 Jam (AM/PM)
function getTimeFormat() {
  const cur = String(STATE.filters.timeFormat || '').trim().toLowerCase();
  if (cur === '12h' || cur === '24h') return cur;
  const saved = String(STATE.data?.Setting?.Time_Format || safeStorageGet('bp_time_format', '24h')).trim().toLowerCase();
  return saved === '12h' ? '12h' : '24h';
}

function toggleTimeFormat() {
  const next = getTimeFormat() === '24h' ? '12h' : '24h';
  STATE.filters.timeFormat = next;
  safeStorageSet('bp_time_format', next);
  if (STATE.user?.Role === 'Admin' && STATE.data?.Setting) {
    STATE.data.Setting.Time_Format = next;
    saveDataToCache();
    apiPost('saveSettings', { settings: { Time_Format: next }, actor: STATE.user.Nama_Tampil }, { silent: true })
      .catch(err => {
        if (!err?.authExpired) showToast('Format jam tersimpan lokal, gagal sinkron ke server.', 'warning');
      });
  }
  if (STATE.isPublicMode && typeof renderPublicSchedulePage === 'function') renderPublicSchedulePage();
  else if (typeof renderCurrentTab === 'function') renderCurrentTab();
}

function formatTimeDisplay(hhmm) {
  const str = String(hhmm || '').trim();
  if (!str || !str.includes(':')) return str;
  const [hRaw, mRaw] = str.split(':');
  const h = parseInt(hRaw, 10);
  const m = String(parseInt(mRaw, 10) || 0).padStart(2, '0');
  if (isNaN(h)) return str;
  if (getTimeFormat() === '24h') {
    return `${String(h).padStart(2, '0')}:${m}`;
  }
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${m} ${suffix}`;
}

function formatTimeRange(start, end) {
  return `${formatTimeDisplay(start)}–${formatTimeDisplay(end)}`;
}

// Opsi tampilkan / sembunyikan hari Minggu (mengikuti Setting server, default lokal false bila belum diset)
function isSundayVisible() {
  if (STATE.filters.showSunday !== null && STATE.filters.showSunday !== undefined) {
    return Boolean(STATE.filters.showSunday);
  }
  const settingVal = STATE.data?.Setting?.Show_Sunday;
  if (settingVal === true || String(settingVal).trim().toLowerCase() === 'true') return true;
  if (settingVal === false || String(settingVal).trim().toLowerCase() === 'false') return false;
  return safeStorageGet('bp_show_sunday') === 'true';
}

function getVisibleHariList() {
  return isSundayVisible() ? HARI_LIST : HARI_LIST.filter(h => h !== 'Minggu');
}

function toggleShowSunday() {
  const next = !isSundayVisible();
  STATE.filters.showSunday = next;
  safeStorageSet('bp_show_sunday', String(next));
  if (!next && STATE.filters.mobileScheduleDay === 'Minggu') {
    STATE.filters.mobileScheduleDay = 'Senin';
  }
  if (STATE.user?.Role === 'Admin' && STATE.data?.Setting) {
    STATE.data.Setting.Show_Sunday = String(next);
    saveDataToCache();
    apiPost('saveSettings', { settings: { Show_Sunday: String(next) }, actor: STATE.user.Nama_Tampil }, { silent: true })
      .catch(err => {
        if (!err?.authExpired) showToast('Opsi hari Minggu tersimpan lokal, gagal sinkron ke server.', 'warning');
      });
  }
  if (STATE.isPublicMode && typeof renderPublicSchedulePage === 'function') renderPublicSchedulePage();
  else if (typeof renderCurrentTab === 'function') renderCurrentTab();
}

/**
 * =========================================================================
 * STATE APLIKASI GLOBAL
 * =========================================================================
 */
const STATE = {
  user: null,
  isPublicMode: new URLSearchParams(window.location.search).get('mode') === 'public',
  syncStatus: 'idle', // 'idle' | 'syncing' | 'synced' | 'offline'
  lastSyncTime: '',
  currentTab: 'dashboard',
  data: null,
  draftJadwal: {
    snapshot: null,
    createdIds: [],
    updatedIds: [],
    deletedIds: []
  },
  filters: {
    weekKey: getCurrentWeekObj().key,
    mobileScheduleDay: getHariName(new Date()) === 'Minggu' ? 'Senin' : getHariName(new Date()),
    scheduleViewMode: 'auto',
    pengajar: '',
    kategori: '',
    kelas: '',
    showSunday: null,
    timeFormat: '',
    absenWeekKey: getCurrentWeekObj().key,
    absenStatus: '',
    rekapRange: 'minggu_ini',
    rekapPengajar: '',
    rekapSearch: '',
    bulan: toYMD(new Date()).slice(0, 7),
    tagihanStatus: '',
    tagihanSearch: '',
    feeMode: 'platinum',
    feePengajar: '',
    muridSearch: '',
    muridStatus: '',
    muridProgram: '',
    muridIncomplete: false,
    kelompokSearch: '',
    kelompokProgram: '',
    kelompokStatus: '',
    masterTab: 'pengajar',
    settingTab: 'program'
  }
};

/**
 * =========================================================================
 * ANTREAN SINKRONISASI LATAR BELAKANG (OPTIMISTIC UI BERSAMA)
 * =========================================================================
 */
let __bgSyncChain = Promise.resolve();
let __bgSyncPending = 0;

function getBgSyncPendingCount() {
  return __bgSyncPending;
}

function setSyncStatusUI(status) {
  STATE.syncStatus = status;
  if (typeof updateSyncBadges === 'function') {
    try { updateSyncBadges(); } catch (e) {}
  }
}

function enqueueBgSync(taskFn) {
  __bgSyncPending++;
  setSyncStatusUI('syncing');

  const run = async () => {
    try {
      return await taskFn();
    } finally {
      __bgSyncPending = Math.max(0, __bgSyncPending - 1);
      if (__bgSyncPending === 0 && STATE.syncStatus === 'syncing') {
        setSyncStatusUI('synced');
      }
    }
  };

  const promise = __bgSyncChain.then(run, run);
  __bgSyncChain = promise.catch(() => {});
  return promise;
}

/**
 * =========================================================================
 * HELPER SESSION, CACHE & OPTIMISTIC UI (SIMPAN INSTAN TANPA TUNGGU MODAL)
 * =========================================================================
 */
function saveSessionToStorage() {
  if (!STATE.user) return;
  const safeUser = { ...STATE.user };
  delete safeUser.Password;
  delete safeUser.password;
  safeStorageSet(STORAGE_KEY_SESSION, JSON.stringify({ user: safeUser }));
}

function syncSessionFromData() {
  if (!STATE.user || !STATE.data) return false;
  let changed = false;
  const users = Array.isArray(STATE.data.Users) ? STATE.data.Users : [];
  const matchedUser = users.find(u => sameId(u.ID_User, STATE.user.ID_User));
  if (matchedUser) {
    ['Username', 'Nama_Tampil', 'Role', 'ID_Pengajar', 'Foto_URL', 'Foto_File_ID', 'Foto_Data', 'Status'].forEach(f => {
      if (matchedUser[f] !== undefined && matchedUser[f] !== STATE.user[f]) {
        STATE.user[f] = matchedUser[f];
        changed = true;
      }
    });
  }
  if (idKey(STATE.user.ID_Pengajar) && Array.isArray(STATE.data.Pengajar)) {
    const p = STATE.data.Pengajar.find(x => sameId(x.ID_Pengajar, STATE.user.ID_Pengajar));
    if (p) {
      if ((!matchedUser || matchedUser.Foto_URL === undefined) && p.Foto_URL !== undefined && p.Foto_URL !== STATE.user.Foto_URL) {
        STATE.user.Foto_URL = p.Foto_URL;
        changed = true;
      }
      if ((!matchedUser || matchedUser.Foto_File_ID === undefined) && p.Foto_File_ID !== undefined && p.Foto_File_ID !== STATE.user.Foto_File_ID) {
        STATE.user.Foto_File_ID = p.Foto_File_ID;
        changed = true;
      }
    }
  }
  delete STATE.user.Password;
  delete STATE.user.password;
  if (changed) saveSessionToStorage();
  return changed;
}

function saveDataToCache() {
  if (!STATE.user || !STATE.data) return;
  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  STATE.lastSyncTime = timeStr;
  safeStorageSet(STORAGE_KEY_CACHE, JSON.stringify({
    userId: STATE.user.ID_User,
    time: timeStr,
    data: STATE.data
  }));
}

function upsertLocalRow(sheetName, pkField, rowObj) {
  if (!STATE.data) return;
  if (!Array.isArray(STATE.data[sheetName])) STATE.data[sheetName] = [];
  const idx = STATE.data[sheetName].findIndex(r => sameId(r[pkField], rowObj[pkField]));
  if (idx >= 0) STATE.data[sheetName][idx] = { ...STATE.data[sheetName][idx], ...rowObj };
  else STATE.data[sheetName].push(rowObj);
  saveDataToCache();
}

function deleteLocalRow(sheetName, pkField, id) {
  if (!STATE.data || !Array.isArray(STATE.data[sheetName])) return;
  STATE.data[sheetName] = STATE.data[sheetName].filter(r => !sameId(r[pkField], id));
  saveDataToCache();
}

function parseMapelList(val) {
  let raw = [];
  if (Array.isArray(val)) {
    raw = val.map(x => String(x || '').trim()).filter(Boolean);
  } else if (typeof val === 'string') {
    raw = val.split(/[,;]+/).map(x => x.trim()).filter(Boolean);
  }
  const seen = new Set();
  const out = [];
  raw.forEach(item => {
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  });
  return out;
}

function formatMapelListStr(val) {
  return parseMapelList(val).join(', ');
}

function syncMuridKelompokLocal(idMurid, kelompokIds, primaryKelompokId = '', mapelByKelompok = null) {
  if (!STATE.data) return '';
  const selectedSet = new Set((kelompokIds || []).map(idKey).filter(Boolean));
  const idStr = idKey(idMurid);
  const primaryIdStr = idKey(primaryKelompokId);
  let primaryName = '';

  (STATE.data.Kelompok || []).forEach(k => {
    const members = parseIdList(k.Anggota_IDs);
    const kIdStr = idKey(k.ID_Kelompok);
    const want = selectedSet.has(kIdStr);
    const has = members.includes(idStr);

    if (want && !primaryName) primaryName = k.Nama_Kelompok;
    if (want && primaryIdStr && kIdStr === primaryIdStr) primaryName = k.Nama_Kelompok;

    if (want && !has) {
      members.push(idStr);
      k.Anggota_IDs = serializeIdList(members);
    } else if (!want && has) {
      k.Anggota_IDs = serializeIdList(members.filter(x => x !== idStr));
    }

    if (mapelByKelompok && typeof mapelByKelompok === 'object') {
      const mp = parseKelompokMapelMap(k);
      const existingKey = Object.keys(mp).find(mk => sameId(mk, idStr));
      if (existingKey && existingKey !== idStr) delete mp[existingKey];
      const rawVal = mapelByKelompok[kIdStr] ?? mapelByKelompok[k.ID_Kelompok];
      const list = parseMapelList(rawVal);
      if (want && list.length > 0) mp[idStr] = list;
      else delete mp[idStr];
      k.Mapel_Anggota = Object.keys(mp).length ? JSON.stringify(mp) : '';
    } else if (!want && k.Mapel_Anggota) {
      const mp = parseKelompokMapelMap(k);
      const existingKey = Object.keys(mp).find(mk => sameId(mk, idStr));
      if (existingKey !== undefined) {
        delete mp[existingKey];
        k.Mapel_Anggota = Object.keys(mp).length ? JSON.stringify(mp) : '';
      }
    }
  });

  const m = (STATE.data.Murid || []).find(x => sameId(x.ID_Murid, idStr));
  if (m) m.Kelas_Kelompok = primaryName;
  saveDataToCache();
  return primaryName;
}

/**
 * =========================================================================
 * HELPER PROGRAM DINAMIS, MULTI-KELOMPOK & MAPEL PER SISWA
 * =========================================================================
 */
function getProgramConfigList() {
  const raw = STATE.data?.Setting?.Program_Config;
  if (raw) {
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (Array.isArray(parsed) && parsed.length > 0) {
        const defaults = getDefaultProgramConfig();
        return parsed
          .filter(p => p && String(p.name || '').trim())
          .map((p, idx) => {
            const defMatch = defaults.find(d => normKey(d.name) === normKey(p.name));
            return {
              id: p.id || defMatch?.id || `prg-${idx + 1}`,
              name: String(p.name).trim(),
              color: p.color || defMatch?.color || '#1d4ed8',
              defaultTipe: p.defaultTipe || defMatch?.defaultTipe || 'Offline',
              defaultSkema: p.defaultSkema || defMatch?.defaultSkema || 'Per Pertemuan',
              defaultTarifMurid: p.defaultTarifMurid !== undefined ? Number(p.defaultTarifMurid || 0) : (defMatch?.defaultTarifMurid ?? 30000),
              feeMode: p.feeMode || defMatch?.feeMode || 'tiered',
              flatFee: p.flatFee !== undefined ? Number(p.flatFee || 0) : (defMatch?.flatFee ?? 30000),
              hideSiswaIfFlat: p.hideSiswaIfFlat !== undefined ? Boolean(p.hideSiswaIfFlat) : Boolean(defMatch?.hideSiswaIfFlat),
              tiers: (p.tiers && typeof p.tiers === 'object') ? p.tiers : (defMatch?.tiers || {})
            };
          });
      }
    } catch (e) {}
  }
  return getDefaultProgramConfig();
}

function getProgramNames() {
  return getProgramConfigList().map(p => p.name);
}

function getProgramByName(name) {
  return getProgramConfigList().find(p => normKey(p.name) === normKey(name)) || null;
}

function getSessionFeeOverridesMap() {
  const raw = STATE.data?.Setting?.Session_Fee_Overrides;
  if (raw) {
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch (e) {}
  }
  return {};
}

function getManualFeeRows() {
  const raw = STATE.data?.Setting?.Manual_Fee_Rows;
  if (raw) {
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (Array.isArray(parsed)) return parsed;
    } catch (e) {}
  }
  return [];
}

function getKelompokList() {
  return Array.isArray(STATE.data?.Kelompok) ? STATE.data.Kelompok : [];
}

function getKelompokById(id) {
  if (!idKey(id)) return null;
  return getKelompokList().find(k => sameId(k.ID_Kelompok, id)) || null;
}

function getKelompokByName(name) {
  const key = normKey(name);
  if (!key) return null;
  return getKelompokList().find(k => normKey(k.Nama_Kelompok) === key) || null;
}

function resolveKelompok(obj) {
  if (!obj) return null;
  if (idKey(obj.ID_Kelompok)) {
    const byId = getKelompokById(obj.ID_Kelompok);
    if (byId) return byId;
  }
  return getKelompokByName(obj.Kelas_Kelompok || obj.Nama_Kelompok);
}

function getKelompokOfMurid(idMurid) {
  const idStr = idKey(idMurid);
  if (!idStr) return [];
  return getKelompokList().filter(k => parseIdList(k.Anggota_IDs).includes(idStr));
}

// Pencocokan fleksibel singkatan mapel (Mat/MTK = Matematika, Big = B. Inggris, IPA = IPAS, dst)
const MAPEL_ALIAS_GROUPS = [
  ['mat', 'mtk', 'matematika', 'math', 'mat wajib', 'mat minat', 'matematika wajib', 'matematika minat'],
  ['fis', 'fisika', 'physics'],
  ['kim', 'kimia', 'chemistry'],
  ['bio', 'biologi', 'biology'],
  ['big', 'bing', 'b ing', 'b inggris', 'bahasa inggris', 'inggris', 'english'],
  ['bind', 'bindo', 'b indo', 'b indonesia', 'bahasa indonesia', 'indonesia'],
  ['eko', 'ekonomi'],
  ['geo', 'geografi'],
  ['sej', 'sejarah'],
  ['sos', 'sosiologi'],
  ['ipa', 'ipas', 'sains', 'ilmu pengetahuan alam'],
  ['ips', 'ilmu pengetahuan sosial'],
  ['ppkn', 'pkn'],
  ['pu', 'penalaran umum'],
  ['pk', 'pengetahuan kuantitatif'],
  ['pbm', 'pemahaman bacaan'],
  ['ppu', 'pengetahuan umum'],
  ['lbi', 'literasi bahasa indonesia'],
  ['lbe', 'literasi bahasa inggris'],
  ['pm', 'penalaran matematika'],
  ['utbk', 'tka', 'snbt', 'utbk tka']
];

function escapeRegExp(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasMapelPhrase(text, phrase) {
  if (!text || !phrase) return false;
  const rx = new RegExp(`(?:^|\\s)${escapeRegExp(phrase)}(?:$|\\s)`);
  return rx.test(text);
}

function parseKelompokMapelMap(klp) {
  if (!klp || !klp.Mapel_Anggota) return {};
  try {
    const obj = typeof klp.Mapel_Anggota === 'string' ? JSON.parse(klp.Mapel_Anggota) : klp.Mapel_Anggota;
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? { ...obj } : {};
  } catch (e) {
    return {};
  }
}

function getStudentMapelInKelompok(klp, idMurid) {
  const mp = parseKelompokMapelMap(klp);
  const key = idKey(idMurid);
  if (!key) return '';
  if (mp[key] !== undefined) return formatMapelListStr(mp[key]);
  const matchedKey = Object.keys(mp).find(k => sameId(k, key));
  return matchedKey ? formatMapelListStr(mp[matchedKey]) : '';
}

function getStudentDefaultMapel(muridOrId) {
  if (!muridOrId) return '';
  if (typeof muridOrId === 'object') {
    return formatMapelListStr(muridOrId.Mapel_Diikuti || '');
  }
  const key = idKey(muridOrId);
  if (!key) return '';
  const m = (STATE.data?.Murid || []).find(x => sameId(x.ID_Murid, key));
  return m ? formatMapelListStr(m.Mapel_Diikuti || '') : '';
}

function getStudentEffectiveMapel(klp, muridOrId) {
  const mid = (muridOrId && typeof muridOrId === 'object') ? muridOrId.ID_Murid : muridOrId;
  const fromKlp = klp ? getStudentMapelInKelompok(klp, mid) : '';
  if (fromKlp) return { mapelStr: fromKlp, source: 'kelompok' };
  const fromMurid = getStudentDefaultMapel(muridOrId);
  if (fromMurid) return { mapelStr: fromMurid, source: 'murid' };
  return { mapelStr: '', source: 'all' };
}

function getAllKnownMapelList() {
  const seen = new Set();
  const out = [];
  const add = (val) => {
    parseMapelList(val).forEach(m => {
      const k = m.toLowerCase();
      if (!seen.has(k)) { seen.add(k); out.push(m); }
    });
  };
  DEFAULT_MAPEL_CHIPS.forEach(add);
  (STATE.data?.Pengajar || []).forEach(p => add(p.Mapel_Utama));
  (STATE.data?.Jadwal_Sesi || []).forEach(s => {
    if (s.Mapel) add(s.Mapel);
  });
  (STATE.data?.Murid || []).forEach(m => add(m.Mapel_Diikuti));
  return out;
}

function normMapelToken(str) {
  return String(str || '').toLowerCase().replace(/[._\-/]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function matchSingleMapel(allowedToken, sesiMapelNorm) {
  const a = normMapelToken(allowedToken);
  if (!a || !sesiMapelNorm) return false;
  if (a === sesiMapelNorm) return true;
  if (a.length >= 3 && (hasMapelPhrase(sesiMapelNorm, a) || hasMapelPhrase(a, sesiMapelNorm))) return true;
  for (const grp of MAPEL_ALIAS_GROUPS) {
    const aIn = grp.some(g => a === g || (g.length >= 3 && hasMapelPhrase(a, g)));
    const sIn = grp.some(g => sesiMapelNorm === g || (g.length >= 3 && hasMapelPhrase(sesiMapelNorm, g)));
    if (aIn && sIn) return true;
  }
  return false;
}

function studentTakesMapel(klp, idMurid, sesiMapel) {
  if (!sesiMapel) return true;
  const eff = getStudentEffectiveMapel(klp, idMurid);
  const raw = eff.mapelStr;
  if (!raw) return true; // Kosong = murid mengikuti semua mapel
  const allowed = raw.split(/[,;+&]+/).map(s => s.trim()).filter(Boolean);
  if (allowed.length === 0) return true;
  const sesiNorm = normMapelToken(sesiMapel);
  return allowed.some(tok => matchSingleMapel(tok, sesiNorm));
}

function getMembersOfKelompok(kelompokOrSesi, { ignoreMapelFilter = false } = {}) {
  const murids = (STATE.data?.Murid || []).filter(m => isMuridAktif(m));
  const klp = (kelompokOrSesi && kelompokOrSesi.Anggota_IDs !== undefined)
    ? kelompokOrSesi
    : resolveKelompok(kelompokOrSesi);
  const sesiMapel = (!ignoreMapelFilter && kelompokOrSesi && kelompokOrSesi.Mapel) ? String(kelompokOrSesi.Mapel) : '';

  if (klp) {
    const idSet = new Set(parseIdList(klp.Anggota_IDs));
    return murids.filter(m => idSet.has(idKey(m.ID_Murid)) && (!sesiMapel || studentTakesMapel(klp, m.ID_Murid, sesiMapel)));
  }

  const key = normKey(kelompokOrSesi?.Kelas_Kelompok || kelompokOrSesi?.Nama_Kelompok || '');
  if (!key) return [];
  return murids.filter(m => normKey(m.Kelas_Kelompok) === key && (!sesiMapel || studentTakesMapel(null, m.ID_Murid, sesiMapel)));
}

/**
 * =========================================================================
 * HELPER WARNA TEMA, FAVICON & REKOMENDASI WARNA PENGAJAR
 * =========================================================================
 */
function normalizeHex(hex) {
  let c = String(hex || '').trim().toLowerCase().replace('#', '');
  if (c.length === 3) c = c.split('').map(ch => ch + ch).join('');
  return /^[0-9a-f]{6}$/.test(c) ? '#' + c : '#2563eb';
}

function hexToRgb(hex) {
  const c = normalizeHex(hex).replace('#', '');
  return {
    r: parseInt(c.substr(0, 2), 16),
    g: parseInt(c.substr(2, 2), 16),
    b: parseInt(c.substr(4, 2), 16)
  };
}

function shadeHex(hex, percent) {
  const { r, g, b } = hexToRgb(hex);
  const t = percent < 0 ? 0 : 255;
  const p = Math.abs(percent);
  const R = Math.round((t - r) * p) + r;
  const G = Math.round((t - g) * p) + g;
  const B = Math.round((t - b) * p) + b;
  return '#' + [R, G, B].map(x => x.toString(16).padStart(2, '0')).join('');
}

function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = n => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * c).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function colorDistance(hex1, hex2) {
  const a = hexToRgb(normalizeHex(hex1));
  const b = hexToRgb(normalizeHex(hex2));
  const rMean = (a.r + b.r) / 2;
  const dr = a.r - b.r, dg = a.g - b.g, db = a.b - b.b;
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr +
    4 * dg * dg +
    (2 + (255 - rMean) / 256) * db * db
  );
}

function updateAppFavicon() {
  let link = document.getElementById('app-favicon') || document.querySelector("link[rel~='icon']");
  if (!link) {
    link = document.createElement('link');
    link.id = 'app-favicon';
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  const s = STATE.data?.Setting || {};
  const src = s.Logo_Data || s.Logo_URL || (s.Logo_File_ID ? `https://drive.google.com/thumbnail?id=${encodeURIComponent(s.Logo_File_ID)}&sz=w128` : '');
  if (src) {
    if (src.startsWith('data:image/jpeg')) link.type = 'image/jpeg';
    else if (src.startsWith('data:image/webp')) link.type = 'image/webp';
    else if (src.startsWith('data:image/svg+xml')) link.type = 'image/svg+xml';
    else if (src.startsWith('data:image/png')) link.type = 'image/png';
    else link.removeAttribute('type');
    link.href = src;
    return;
  }
  const color = encodeURIComponent(s.Theme_Color || '#1d4ed8');
  const nama = String(s.Nama_Bimbel || 'Bimbel Platinum').trim();
  const initials = encodeURIComponent(nama.split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase() || 'BP');
  link.type = 'image/svg+xml';
  link.href = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='${color}'/%3E%3Ctext x='50%25' y='54%25' dominant-baseline='middle' text-anchor='middle' fill='white' font-family='sans-serif' font-weight='800' font-size='26'%3E${initials}%3C/text%3E%3C/svg%3E`;
}

function applyTheme(hex) {
  const brand = hex && String(hex).startsWith('#') ? normalizeHex(hex) : '#1d4ed8';
  const root = document.documentElement;
  root.style.setProperty('--brand', brand);
  root.style.setProperty('--brand-dark', shadeHex(brand, -0.18));
  root.style.setProperty('--brand-soft', shadeHex(brand, 0.9));
  root.style.setProperty('--brand-border', shadeHex(brand, 0.72));
  updateAppFavicon();
}

function getContrastColor(hex) {
  if (!hex || !String(hex).startsWith('#')) return '#0f172a';
  const { r, g, b } = hexToRgb(hex);
  return (((r * 299) + (g * 587) + (b * 114)) / 1000) >= 135 ? '#0f172a' : '#ffffff';
}

function getRecommendedTeacherColors(excludePengajarId = '', count = 8) {
  const others = (STATE.data?.Pengajar || []).filter(p => !sameId(p.ID_Pengajar, excludePengajarId) && p.Warna_Hex);
  const usedSet = new Set(others.map(p => normalizeHex(p.Warna_Hex)));

  let pool = TEACHER_COLOR_PALETTE.filter(c => !usedSet.has(normalizeHex(c.hex)));
  if (pool.length < count) {
    for (let i = 0; i < 36 && pool.length < count + 4; i++) {
      const hue = (i * 137.508) % 360;
      const hex = hslToHex(hue, 72, i % 2 === 0 ? 44 : 62);
      if (!usedSet.has(hex) && !pool.some(c => normalizeHex(c.hex) === hex)) {
        pool.push({ hex, name: `Warna #${i + 1}` });
      }
    }
  }

  const refColors = ['#e2e8f0', ...others.map(p => normalizeHex(p.Warna_Hex))];
  const picked = [];

  if (others.length === 0 && pool.length > 0) {
    const first = pool.shift();
    picked.push(first);
    refColors.push(normalizeHex(first.hex));
  }

  while (picked.length < count && pool.length > 0) {
    let bestIdx = 0;
    let bestScore = -1;
    pool.forEach((cand, idx) => {
      const minDist = Math.min(...refColors.map(r => colorDistance(cand.hex, r)));
      if (minDist > bestScore) { bestScore = minDist; bestIdx = idx; }
    });
    const chosen = pool.splice(bestIdx, 1)[0];
    picked.push(chosen);
    refColors.push(normalizeHex(chosen.hex));
  }
  return picked;
}

function findColorConflict(hex, excludePengajarId = '') {
  const norm = normalizeHex(hex);
  const others = (STATE.data?.Pengajar || []).filter(p => !sameId(p.ID_Pengajar, excludePengajarId) && p.Warna_Hex);

  const exact = others.find(p => normalizeHex(p.Warna_Hex) === norm);
  if (exact) return { level: 'error', msg: `Sudah dipakai oleh ${exact.Nama}.` };

  let closest = null, minDist = Infinity;
  others.forEach(p => {
    const d = colorDistance(norm, p.Warna_Hex);
    if (d < minDist) { minDist = d; closest = p; }
  });
  if (closest && minDist < 85) {
    return { level: 'warning', msg: `Mirip dengan warna ${closest.Nama}.` };
  }
  if (colorDistance(norm, '#e2e8f0') < 80) {
    return { level: 'warning', msg: 'Terlalu mirip dengan warna sesi Kosong/Libur.' };
  }
  return { level: 'ok', msg: 'Warna unik & kontras jelas dengan pengajar lain.' };
}

function renderColorPickerBlock(prefix, currentHex, excludePengajarId = '', label = 'Warna di Jadwal') {
  const cur = normalizeHex(currentHex);
  const recs = getRecommendedTeacherColors(excludePengajarId, 8);
  const fg = getContrastColor(cur);
  const safePrefix = esc(prefix);
  const safeExclude = esc(excludePengajarId);

  return `
    <div class="space-y-2">
      <label class="block text-xs font-semibold text-slate-600">${esc(label)}</label>
      <div class="flex items-center gap-2.5">
        <input type="color" id="${safePrefix}-color-input" name="Warna_Hex" value="${cur}"
          data-prefix="${safePrefix}" data-exclude="${safeExclude}"
          oninput="updateColorPickerUI(this.dataset.prefix, this.value, this.dataset.exclude)"
          class="w-12 h-10 p-1 rounded-xl border border-slate-300 cursor-pointer shrink-0" />
        <div id="${safePrefix}-color-preview" class="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-center text-xs font-bold leading-tight"
          style="background:${cur}; color:${fg};">
          Matematika • ${esc(formatTimeRange('14:30', '16:00'))} <span class="opacity-80 font-mono font-normal">(${cur})</span>
        </div>
      </div>
      <div id="${safePrefix}-color-status" class="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg"></div>
      <div>
        <p class="text-[11px] font-semibold text-slate-500 mb-1.5">Rekomendasi belum dipakai (urutan paling kontras):</p>
        <div class="flex flex-wrap gap-1.5">
          ${recs.map((c, idx) => `
            <button type="button" data-rec-swatch="${safePrefix}" data-hex="${esc(c.hex)}" data-exclude="${safeExclude}"
              onclick="pickRecommendedColor(this.dataset.recSwatch, this.dataset.hex, this.dataset.exclude)"
              title="${esc(c.name)} (${esc(c.hex)})${idx === 0 ? ' — Paling Kontras' : ''}"
              class="w-8 h-8 rounded-lg border-2 transition flex items-center justify-center text-[10px] font-extrabold ${normalizeHex(c.hex) === cur ? 'border-slate-900 scale-110 shadow-sm' : 'border-white shadow-xs'}"
              style="background:${esc(c.hex)}; color:${getContrastColor(c.hex)};">
              ${idx === 0 ? '★' : ''}
            </button>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

function pickRecommendedColor(prefix, hex, excludePengajarId = '') {
  const inp = document.getElementById(`${prefix}-color-input`);
  if (inp) inp.value = normalizeHex(hex);
  updateColorPickerUI(prefix, hex, excludePengajarId);
}

function updateColorPickerUI(prefix, hex, excludePengajarId = '') {
  const cur = normalizeHex(hex);
  const fg = getContrastColor(cur);

  const prev = document.getElementById(`${prefix}-color-preview`);
  if (prev) {
    prev.style.background = cur;
    prev.style.color = fg;
    prev.innerHTML = `Matematika • ${esc(formatTimeRange('14:30', '16:00'))} <span class="opacity-80 font-mono font-normal">(${cur})</span>`;
  }

  document.querySelectorAll('[data-rec-swatch]').forEach(btn => {
    if (btn.dataset.recSwatch !== prefix) return;
    const active = normalizeHex(btn.dataset.hex) === cur;
    btn.classList.toggle('border-slate-900', active);
    btn.classList.toggle('scale-110', active);
    btn.classList.toggle('border-white', !active);
  });

  const st = document.getElementById(`${prefix}-color-status`);
  if (st) {
    const cf = findColorConflict(cur, excludePengajarId);
    if (cf.level === 'error') {
      st.className = 'text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200';
      st.textContent = '⚠ ' + cf.msg;
    } else if (cf.level === 'warning') {
      st.className = 'text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200';
      st.textContent = '⚠ ' + cf.msg;
    } else {
      st.className = 'text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200';
      st.textContent = '✓ ' + cf.msg;
    }
  }
}

/**
 * =========================================================================
 * HELPER GAMBAR GOOGLE DRIVE (KOMPRESI, ANTI-CORS EXPORT, LOGO & AVATAR)
 * =========================================================================
 */
function compressImageFile(file, { maxSize = 320, quality = 0.82, keepPng = false, maxChars = undefined } = {}) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('File gambar tidak ditemukan.'));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
      img.onload = () => {
        const origW = img.naturalWidth || img.width;
        const origH = img.naturalHeight || img.height;
        if (!origW || !origH) return reject(new Error('Dimensi gambar tidak valid.'));

        let w = origW, h = origH;
        if (w > maxSize || h > maxSize) {
          if (w >= h) { h = Math.max(1, Math.round((h * maxSize) / w)); w = maxSize; }
          else { w = Math.max(1, Math.round((w * maxSize) / h)); h = maxSize; }
        }

        const renderToDataUrl = (tw, th, mime, q, fillWhite) => {
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, tw);
          canvas.height = Math.max(1, th);
          const ctx = canvas.getContext('2d');
          if (fillWhite) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL(mime, mime === 'image/png' ? undefined : q);
        };

        const limitChars = maxChars !== undefined ? Number(maxChars) : (keepPng ? 45000 : 0);
        const isPng = keepPng && (file.type === 'image/png' || /\.png$/i.test(file.name || ''));
        let mimeType = isPng ? 'image/png' : 'image/jpeg';
        let dataUrl = renderToDataUrl(w, h, mimeType, quality, !isPng);

        // Jika PNG melebihi batas sel Sheet, kecilkan dulu agar transparansi tetap terjaga
        if (isPng && limitChars > 0 && dataUrl.length > limitChars) {
          let tw = w, th = h;
          for (let i = 0; i < 2 && dataUrl.length > limitChars; i++) {
            const nextMax = Math.max(96, Math.round(Math.max(tw, th) * 0.72));
            if (tw >= th) { th = Math.max(1, Math.round((th * nextMax) / tw)); tw = nextMax; }
            else { tw = Math.max(1, Math.round((tw * nextMax) / th)); th = nextMax; }
            dataUrl = renderToDataUrl(tw, th, 'image/png', undefined, false);
          }
        }

        // Jika masih terlalu besar (atau upload logo non-PNG seperti WebP), kompres ke JPEG berlatar putih
        if (limitChars > 0 && dataUrl.length > limitChars) {
          mimeType = 'image/jpeg';
          let tw = w, th = h;
          const qualities = [0.85, 0.72, 0.6, 0.5];
          for (const q of qualities) {
            dataUrl = renderToDataUrl(tw, th, 'image/jpeg', q, true);
            if (dataUrl.length <= limitChars) break;
          }
          while (dataUrl.length > limitChars && Math.max(tw, th) > 96) {
            tw = Math.max(1, Math.round(tw * 0.8));
            th = Math.max(1, Math.round(th * 0.8));
            dataUrl = renderToDataUrl(tw, th, 'image/jpeg', 0.6, true);
          }
        }

        let fileName = file.name || (mimeType === 'image/png' ? 'logo.png' : 'photo.jpg');
        if (mimeType === 'image/jpeg' && /\.(png|webp|gif)$/i.test(fileName)) {
          fileName = fileName.replace(/\.(png|webp|gif)$/i, '.jpg');
        }
        const base64Data = dataUrl.split(',')[1] || '';
        resolve({ dataUrl, base64Data, mimeType, fileName });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function handleDriveImgError(imgEl, fileId) {
  const step = Number(imgEl.dataset.retry || 0);
  if (fileId && step === 0) {
    imgEl.dataset.retry = '1';
    imgEl.removeAttribute('crossorigin');
    imgEl.src = `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}`;
    return;
  }
  imgEl.style.display = 'none';
  const fb = imgEl.nextElementSibling;
  if (fb) fb.style.display = 'flex';
}

function renderLogoHTML(sizeClass = 'w-10 h-10', roundedClass = 'rounded-xl') {
  // Prioritaskan Logo_Data (Base64) agar instan & 100% muncul saat ekspor PNG/PDF tanpa blokir CORS
  const logoData = STATE.data?.Setting?.Logo_Data || '';
  const logoUrl = STATE.data?.Setting?.Logo_URL || '';
  const fileId = STATE.data?.Setting?.Logo_File_ID || '';
  const nama = String(STATE.data?.Setting?.Nama_Bimbel || 'BIMBEL PLATINUM').trim();
  const initials = nama.split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase() || 'BP';
  const src = logoData || logoUrl || (fileId ? `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w600` : '');
  if (src) {
    const isData = src.startsWith('data:');
    return `<div class="relative inline-flex ${sizeClass} shrink-0">
      <img src="${esc(src)}" ${isData ? '' : 'referrerpolicy="no-referrer"'} alt="Logo" data-retry="0" data-file-id="${esc(fileId)}" onerror="handleDriveImgError(this, this.dataset.fileId)" class="${sizeClass} ${roundedClass} object-contain bg-white p-0.5 border border-slate-200 shadow-xs shrink-0" />
      <div style="display:none" class="${sizeClass} ${roundedClass} bg-brand text-white items-center justify-center font-extrabold shadow-xs shrink-0">${esc(initials)}</div>
    </div>`;
  }
  return `<div class="${sizeClass} ${roundedClass} bg-brand text-white flex items-center justify-center font-extrabold shadow-xs shrink-0">${esc(initials)}</div>`;
}

function renderAvatarHTML(userObj, sizeClass = 'w-9 h-9', textClass = 'text-xs') {
  const u = userObj || STATE.user || {};
  const fotoData = u.Foto_Data || '';
  const fotoUrl = u.Foto_URL || '';
  const fileId = u.Foto_File_ID || '';
  const name = String(u.Nama_Tampil || u.Nama || u.Username || 'U').trim();
  const initials = name.split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase() || 'U';
  const src = fotoData || fotoUrl || (fileId ? `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w400` : '');
  if (src) {
    const isData = src.startsWith('data:');
    return `<div class="relative inline-flex ${sizeClass} shrink-0">
      <img src="${esc(src)}" ${isData ? '' : 'referrerpolicy="no-referrer"'} alt="${esc(name)}" data-retry="0" data-file-id="${esc(fileId)}" onerror="handleDriveImgError(this, this.dataset.fileId)" class="${sizeClass} rounded-full object-cover border border-white/40 shadow-xs shrink-0" />
      <div style="display:none" class="${sizeClass} rounded-full bg-brand text-white items-center justify-center font-bold ${textClass} shrink-0">${esc(initials)}</div>
    </div>`;
  }
  return `<div class="${sizeClass} rounded-full bg-brand/90 text-white flex items-center justify-center font-bold ${textClass} border border-white/20 shrink-0">${esc(initials)}</div>`;
}

/**
 * =========================================================================
 * UI HELPERS: LOADING, TOAST, MODAL INSTAN, CONFIRM, COPY, EXPORT CSV/PNG/PDF
 * =========================================================================
 */
function showLoading(show, text = 'Menyinkronkan data...') {
  const el = document.getElementById('loading-overlay');
  if (!el) return;
  const txtEl = document.getElementById('loading-text');
  if (txtEl) txtEl.textContent = text;
  el.classList.toggle('hidden', !show);
  el.classList.toggle('flex', show);
}

function showToast(msg, type = 'success') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const colors = {
    success: 'bg-emerald-600 text-white',
    error: 'bg-rose-600 text-white',
    warning: 'bg-amber-500 text-white',
    info: 'bg-slate-800 text-white'
  };
  const toast = document.createElement('div');
  toast.className = `pointer-events-auto rounded-xl shadow-lg px-4 py-3 text-sm font-medium flex items-center justify-between gap-3 ${colors[type] || colors.info}`;
  toast.innerHTML = `<span>${esc(msg)}</span><button type="button" onclick="this.parentElement.remove()" class="opacity-80 hover:opacity-100 font-bold text-lg leading-none">&times;</button>`;
  root.appendChild(toast);
  setTimeout(() => { if (toast.parentElement) toast.remove(); }, 3400);
}

function openModal(html, maxWidth = 'max-w-2xl') {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `<div class="bg-white rounded-t-3xl md:rounded-2xl shadow-2xl w-full ${maxWidth} max-h-[92vh] md:max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 animate-[fadeIn_0.1s_ease]">${html}</div>`;
  root.classList.remove('hidden');
  root.classList.add('flex');
  requestAnimationFrame(() => {
    if (window.lucide) lucide.createIcons();
  });
}

function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.classList.add('hidden');
  root.classList.remove('flex');
  root.innerHTML = '';
}

function openConfirmModal(title, message, onConfirm, confirmText = 'Ya, Lanjutkan', btnClass = 'bg-rose-600 hover:bg-rose-700') {
  window.__confirmAction = () => {
    const fn = onConfirm;
    window.__confirmAction = null;
    closeModal();
    if (typeof fn === 'function') fn();
  };
  openModal(`
    <div class="p-6">
      <h3 class="text-lg font-bold text-slate-900 mb-2">${esc(title)}</h3>
      <p class="text-sm text-slate-600 mb-6">${esc(message)}</p>
      <div class="flex justify-end gap-2">
        <button type="button" onclick="closeModal()" class="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50">Batal</button>
        <button type="button" onclick="if(window.__confirmAction) window.__confirmAction()" class="px-4 py-2.5 rounded-xl text-white text-sm font-semibold ${btnClass}">${esc(confirmText)}</button>
      </div>
    </div>
  `, 'max-w-md');
}

function copyText(text, successMsg = 'Berhasil disalin!') {
  const content = String(text === undefined || text === null ? '' : text);
  const fallbackCopy = () => {
    const ta = document.createElement('textarea');
    ta.value = content;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      const ok = document.execCommand('copy');
      showToast(ok ? successMsg : 'Gagal menyalin otomatis.', ok ? 'success' : 'warning');
    } catch (e) {
      showToast('Gagal menyalin otomatis.', 'warning');
    }
    document.body.removeChild(ta);
  };

  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(content)
      .then(() => showToast(successMsg, 'success'))
      .catch(() => fallbackCopy());
  } else {
    fallbackCopy();
  }
}

function exportCSV(filename, headers, rows) {
  const csvCell = v => `"${String(v === undefined || v === null ? '' : v).replace(/"/g, '""')}"`;
  const csvRows = [headers.map(csvCell).join(',')];
  rows.forEach(r => csvRows.push(r.map(csvCell).join(',')));
  const blob = new Blob(['\uFEFF' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('File CSV berhasil diunduh!', 'success');
}

async function renderOffscreenToCanvas(htmlContent, fixedWidthPx = 1280) {
  if (typeof html2canvas !== 'function') {
    throw new Error('Library html2canvas belum dimuat. Pastikan koneksi internet aktif lalu muat ulang halaman.');
  }
  const host = document.getElementById('export-offscreen-host');
  if (!host) {
    throw new Error('Elemen #export-offscreen-host tidak ditemukan di halaman.');
  }
  host.innerHTML = `<div style="width:${fixedWidthPx}px; background:#ffffff; padding:24px; box-sizing:border-box;">${htmlContent}</div>`;
  try {
    const target = host.firstElementChild;

    // Tunggu font web selesai dimuat agar metrik baseline teks akurat
    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready.catch(() => {}),
        new Promise(r => setTimeout(r, 1500))
      ]);
    }

    // Tunggu semua gambar (termasuk logo base64) selesai dimuat agar tidak pernah kosong saat ekspor
    const waitImages = list => Promise.all(list.map(img => {
      if (img.complete) return Promise.resolve();
      return new Promise(res => {
        const timer = setTimeout(res, 2500);
        const done = () => { clearTimeout(timer); res(); };
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
      });
    }));

    await waitImages(Array.from(target.querySelectorAll('img')));

    // Beri kesempatan jika ada gambar fallback (onerror -> retry lh3) yang masih loading
    const retryImgs = Array.from(target.querySelectorAll('img')).filter(img => img.style.display !== 'none' && !img.complete);
    if (retryImgs.length > 0) await waitImages(retryImgs);

    // Jika masih ada gambar yang gagal dimuat, alihkan ke fallback inisial agar tidak muncul ikon pecah
    Array.from(target.querySelectorAll('img')).forEach(img => {
      if (img.style.display !== 'none' && img.naturalWidth === 0) {
        img.style.display = 'none';
        const fb = img.nextElementSibling;
        if (fb) fb.style.display = 'flex';
      }
    });

    await new Promise(r => setTimeout(r, 80));
    return await html2canvas(target, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      allowTaint: false,
      logging: false,
      windowWidth: fixedWidthPx,
      onclone: (clonedDoc) => {
        // Perbaiki konflik Tailwind Preflight (img { display: block }) dengan pengukur baseline html2canvas
        const fixStyle = clonedDoc.createElement('style');
        fixStyle.textContent = 'img { display: inline-block !important; }';
        clonedDoc.head.appendChild(fixStyle);
      }
    });
  } finally {
    host.innerHTML = '';
  }
}

function exportCanvasToPDF(canvas, filename, { orientation = 'landscape', margin = 10 } = {}) {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    throw new Error('Library jsPDF belum dimuat. Pastikan koneksi internet aktif lalu muat ulang halaman.');
  }
  if (!canvas || !canvas.width || !canvas.height) {
    throw new Error('Gambar ekspor kosong atau tidak valid.');
  }
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const contentW = pageW - margin * 2;
  const contentH = pageH - margin * 2;

  const imgRatio = canvas.height / canvas.width;
  const proportionalH = contentW * imgRatio;

  if (proportionalH <= contentH * 1.12) {
    const scale = Math.min(contentW / canvas.width, contentH / canvas.height);
    const drawW = canvas.width * scale;
    const drawH = canvas.height * scale;
    const offsetX = margin + (contentW - drawW) / 2;
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', offsetX, margin, drawW, drawH);
  } else {
    const slicePxHeight = Math.max(1, Math.floor(canvas.width * (contentH / contentW)));
    let yOffset = 0;
    let pageIdx = 0;
    while (yOffset < canvas.height) {
      if (pageIdx > 0) pdf.addPage();
      const curSliceH = Math.min(slicePxHeight, canvas.height - yOffset);
      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = curSliceH;
      const ctx = sliceCanvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
      ctx.drawImage(canvas, 0, yOffset, canvas.width, curSliceH, 0, 0, canvas.width, curSliceH);
      const drawH = (curSliceH * contentW) / canvas.width;
      pdf.addImage(sliceCanvas.toDataURL('image/png'), 'PNG', margin, margin, contentW, drawH);
      yOffset += curSliceH;
      pageIdx++;
    }
  }
  pdf.save(filename);
}

/**
 * =========================================================================
 * LAYER API (TERHUBUNG KE GOOGLE APPS SCRIPT V2.3)
 * =========================================================================
 */
async function fetchWithTimeout(url, options = {}, timeoutMs = 60000) {
  if (typeof AbortController === 'undefined') {
    return fetch(url, options);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error('Koneksi ke server terlalu lama (timeout). Periksa internet lalu coba lagi.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function parseApiJsonResponse(res, fallbackMsg) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`${fallbackMsg} (Respons server bukan JSON valid, status ${res.status}).`);
  }
}

async function apiPost(action, payload = {}, { silent = false, timeoutMs = 60000 } = {}) {
  if (!GAS_URL) {
    throw new Error('URL Web App (GAS_URL) di app-core.js belum diisi.');
  }
  if (!silent) showLoading(true);
  try {
    const bodyObj = { ...payload, action };
    if (action !== 'login' && STATE.user?.authToken) {
      bodyObj.authToken = STATE.user.authToken;
    }
    const res = await fetchWithTimeout(GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(bodyObj)
    }, timeoutMs);
    const json = await parseApiJsonResponse(res, 'Gagal terhubung ke server Apps Script.');
    if (!json.ok) {
      const err = new Error(json.error || 'Terjadi kesalahan pada server.');
      if (json.code === 'AUTH_REQUIRED' && action !== 'login') {
        err.authExpired = true;
        const wasLoggedIn = Boolean(STATE.user);
        safeStorageRemove(STORAGE_KEY_SESSION);
        safeStorageRemove(STORAGE_KEY_CACHE);
        STATE.user = null;
        STATE.data = null;
        STATE.draftJadwal = { snapshot: null, createdIds: [], updatedIds: [], deletedIds: [] };
        if (wasLoggedIn) {
          if (typeof closeModal === 'function') closeModal();
          if (typeof renderLoginPage === 'function') renderLoginPage();
          showToast(err.message, 'warning');
        }
      }
      throw err;
    }
    return json.data;
  } finally {
    if (!silent) showLoading(false);
  }
}

async function apiGetPublic({ silent = false, timeoutMs = 60000 } = {}) {
  if (!GAS_URL) {
    throw new Error('URL Web App (GAS_URL) di app-core.js belum diisi.');
  }
  if (!silent) showLoading(true, 'Memuat jadwal publik...');
  try {
    const sep = GAS_URL.includes('?') ? '&' : '?';
    const res = await fetchWithTimeout(GAS_URL + sep + 'action=publicSchedule', {}, timeoutMs);
    const json = await parseApiJsonResponse(res, 'Gagal memuat jadwal publik.');
    if (!json.ok) throw new Error(json.error || 'Gagal memuat jadwal publik.');
    return json.data;
  } finally {
    if (!silent) showLoading(false);
  }
}

/**
 * =========================================================================
 * ENGINE FEE PENGAJAR, TAGIHAN MULTI-KELOMPOK & VALIDASI JADWAL
 * =========================================================================
 */
function calculateSessionFee(sesi) {
  if (sesi.Status_Sesi === 'Kosong / Libur') {
    return { fee: 0, siswaCount: 0, siswaNames: [], displaySiswa: '', mapelLabel: sesi.Mapel || '', isOverride: false, isFlat: false };
  }
  const overrides = getSessionFeeOverridesMap();
  const sesiKey = idKey(sesi.ID_Sesi);
  let ov = overrides[sesiKey];
  if (!ov && sesiKey) {
    const matchedOvKey = Object.keys(overrides).find(k => sameId(k, sesiKey));
    if (matchedOvKey) ov = overrides[matchedOvKey];
  }

  const absSesi = (STATE.data?.Absensi || []).filter(a => sameId(a.ID_Sesi, sesiKey) && BILLABLE_STATUSES.includes(a.Status_Absen));
  const muridMap = {};
  (STATE.data?.Murid || []).forEach(m => { muridMap[idKey(m.ID_Murid)] = m.Nama; });

  let siswaCount = absSesi.length;
  let siswaNames = absSesi.map(a => muridMap[idKey(a.ID_Murid)] || a.ID_Murid);
  if (siswaCount === 0) {
    const klsMurid = getMembersOfKelompok(sesi);
    siswaCount = Math.max(1, klsMurid.length);
    siswaNames = klsMurid.map(m => m.Nama);
  }

  const prg = getProgramByName(sesi.Kategori);
  const isFlat = prg ? prg.feeMode === 'flat' : false;
  const tierKey = siswaCount >= 9 ? '9+' : String(Math.max(1, siswaCount));
  let autoFee = 30000;
  if (prg) {
    if (isFlat) {
      autoFee = Number(prg.flatFee || 0);
    } else {
      const tierVal = prg.tiers ? prg.tiers[tierKey] : undefined;
      if (tierVal !== undefined && tierVal !== null && tierVal !== '' && !isNaN(Number(tierVal))) {
        autoFee = Number(tierVal);
      } else {
        autoFee = Number(prg.flatFee ?? 30000);
      }
    }
  }

  const hasFeeOverride = Boolean(ov && ov.fee !== undefined && ov.fee !== null && ov.fee !== '' && !isNaN(Number(ov.fee)));
  const fee = hasFeeOverride ? Math.max(0, Number(ov.fee)) : autoFee;
  const ovMapel = (ov && ov.mapel !== undefined && ov.mapel !== null) ? String(ov.mapel).trim() : '';
  const mapelLabel = ovMapel || (sesi.Mapel || '');
  const displaySiswa = (ov && ov.siswa !== undefined && ov.siswa !== null) ? ov.siswa : (isFlat && prg?.hideSiswaIfFlat ? '' : siswaCount);

  return { fee, siswaCount, siswaNames, displaySiswa, mapelLabel, isOverride: hasFeeOverride, isFlat };
}

function getTeacherFeeData(ym, idPengajar = '') {
  const ymKey = String(ym || '').trim().slice(0, 7);
  const pIdStr = idKey(idPengajar);
  const sesiDone = (STATE.data?.Jadwal_Sesi || []).filter(s =>
    s.Status_Sesi === 'Selesai' &&
    normYmdKey(s.Tanggal).startsWith(ymKey) &&
    (!pIdStr || sameId(s.ID_Pengajar, pIdStr))
  );
  const manualAll = getManualFeeRows().filter(r =>
    String(r.bulan || '').trim().slice(0, 7) === ymKey &&
    (!pIdStr || sameId(r.idPengajar, pIdStr))
  );
  const teachers = (STATE.data?.Pengajar || []).filter(p => !pIdStr || sameId(p.ID_Pengajar, pIdStr));

  return teachers.map(p => {
    const teacherId = idKey(p.ID_Pengajar);
    const pSesi = sesiDone
      .filter(s => sameId(s.ID_Pengajar, teacherId))
      .sort((a, b) => (normYmdKey(a.Tanggal) + ' ' + String(a.Jam_Mulai || '')).localeCompare(normYmdKey(b.Tanggal) + ' ' + String(b.Jam_Mulai || '')));
    const details = pSesi.map(s => ({ sesi: s, calc: calculateSessionFee(s) }));
    const pManual = manualAll.filter(r => sameId(r.idPengajar, teacherId));

    const groupMap = new Map();
    const addGroup = (kelas, mapel, jmlSiswa, jmlPertemuan, fee) => {
      const kLabel = String(kelas || '').trim();
      const mLabel = String(mapel || '').trim();
      const feeNum = Math.max(0, Number(fee || 0));
      const sKey = `${normKey(kLabel)}|${normKey(mLabel)}|${jmlSiswa}|${feeNum}`;
      if (!groupMap.has(sKey)) groupMap.set(sKey, { kelas: kLabel, mapel: mLabel, jmlSiswa, jmlPertemuan: 0, fee: feeNum, total: 0 });
      const g = groupMap.get(sKey);
      g.jmlPertemuan += Number(jmlPertemuan || 1);
      g.total = g.jmlPertemuan * g.fee;
    };

    details.forEach(d => addGroup(d.sesi.Kelas_Kelompok, d.calc.mapelLabel, d.calc.displaySiswa, 1, d.calc.fee));
    pManual.forEach(m => {
      const manualSiswa = (m.jmlSiswa === '' || m.jmlSiswa === undefined || m.jmlSiswa === null) ? '' : m.jmlSiswa;
      addGroup(m.kelas, m.mapel || '', manualSiswa, Number(m.jmlPertemuan || 1), Number(m.fee || 0));
    });

    const platinumRows = Array.from(groupMap.values()).sort((a, b) =>
      compareClassName(a.kelas, b.kelas) || a.mapel.localeCompare(b.mapel, 'id', { sensitivity: 'base' })
    );
    const totalPertemuan = platinumRows.reduce((s, r) => s + r.jmlPertemuan, 0);
    const totalFee = platinumRows.reduce((s, r) => s + r.total, 0);

    return { pengajar: p, details, manualRows: pManual, platinumRows, totalPertemuan, totalFee };
  });
}

function calculateStudentBills(ym) {
  const ymKey = String(ym || '').trim().slice(0, 7);
  const absList = (STATE.data?.Absensi || []).filter(a => normYmdKey(a.Tanggal).startsWith(ymKey));
  const bayarList = (STATE.data?.Pembayaran || []).filter(b => String(b.Bulan || '').trim().slice(0, 7) === ymKey);

  return (STATE.data?.Murid || []).map(m => {
    const mId = idKey(m.ID_Murid);
    const mAbs = absList.filter(a => sameId(a.ID_Murid, mId));
    const billable = mAbs.filter(a => BILLABLE_STATUSES.includes(a.Status_Absen));
    const pay = bayarList.find(b => sameId(b.ID_Murid, mId));
    const aktif = isMuridAktif(m);

    const groups = getKelompokOfMurid(m.ID_Murid);
    const paketGroups = aktif
      ? groups.filter(g => g.Status !== 'Nonaktif' && g.Skema_Biaya_Kelompok === 'Paket Bulanan' && Number(g.Tarif_Kelompok || 0) > 0)
      : [];

    const isPaket = m.Skema_Biaya === 'Paket Bulanan';
    const basePaket = (isPaket && aktif) ? Math.max(0, Number(m.Tarif_Default || 0)) : 0;
    const totalPaketKelompok = paketGroups.reduce((s, g) => s + Math.max(0, Number(g.Tarif_Kelompok || 0)), 0);
    const totalPerPertemuan = billable.reduce((s, a) => s + Math.max(0, Number(a.Nominal_Tagihan || 0)), 0);
    const hasPaket = isPaket || paketGroups.length > 0;
    const autoTotal = basePaket + totalPaketKelompok + totalPerPertemuan;

    const hasTotalOverride = Boolean(
      pay &&
      pay.Total_Tagihan !== undefined &&
      pay.Total_Tagihan !== null &&
      pay.Total_Tagihan !== '' &&
      !isNaN(Number(pay.Total_Tagihan))
    );
    const total = (hasPaket && hasTotalOverride) ? Math.max(0, Number(pay.Total_Tagihan)) : autoTotal;
    const dibayar = Math.max(0, Number(pay?.Sudah_Dibayar || 0));
    const sisa = Math.max(0, total - dibayar);
    const status = total === 0 ? 'Lunas' : (sisa === 0 ? 'Lunas' : (dibayar > 0 ? 'DP' : 'Belum'));

    return {
      murid: m,
      groups,
      paketGroups,
      isPaket,
      hasPaket,
      basePaket,
      totalPaketKelompok,
      totalPerPertemuan,
      autoTotal,
      mAbs,
      jmlTertagih: billable.length,
      total,
      dibayar,
      sisa,
      status,
      payRecord: pay
    };
  }).filter(b => isMuridAktif(b.murid) || b.jmlTertagih > 0 || b.dibayar > 0 || Number(b.payRecord?.Total_Tagihan || 0) > 0);
}

function evaluateSessionValidation(draft, allSessions) {
  const errors = [], warnings = [];
  if (!draft || draft.Status_Sesi === 'Kosong / Libur') return { level: 'green', errors, warnings };
  const draftDate = normYmdKey(draft.Tanggal);
  if (!draftDate || !draft.Jam_Mulai || !draft.Jam_Selesai) return { level: 'green', errors, warnings };

  const startMin = timeToMin(draft.Jam_Mulai);
  const endMin = timeToMin(draft.Jam_Selesai);
  if (startMin >= 0 && endMin >= 0 && endMin <= startMin) {
    errors.push('Jam selesai harus lebih besar dari jam mulai');
  }

  const draftKlp = resolveKelompok(draft);
  const draftId = idKey(draft.ID_Sesi);
  const draftPgjId = idKey(draft.ID_Pengajar);
  const draftRngId = idKey(draft.ID_Ruangan);

  const peers = (allSessions || []).filter(s =>
    !(draftId && sameId(s.ID_Sesi, draftId)) &&
    normYmdKey(s.Tanggal) === draftDate &&
    s.Status_Sesi !== 'Kosong / Libur' &&
    isOverlap(draft.Jam_Mulai, draft.Jam_Selesai, s.Jam_Mulai, s.Jam_Selesai)
  );

  peers.forEach(p => {
    if (draftPgjId && sameId(p.ID_Pengajar, draftPgjId)) {
      errors.push(`Pengajar bentrok dengan kelas ${p.Kelas_Kelompok} (${formatTimeRange(p.Jam_Mulai, p.Jam_Selesai)})`);
    }
    if (draftRngId && sameId(p.ID_Ruangan, draftRngId)) {
      errors.push(`Ruangan bentrok dengan kelas ${p.Kelas_Kelompok} (${formatTimeRange(p.Jam_Mulai, p.Jam_Selesai)})`);
    }
    const peerKlp = resolveKelompok(p);
    const sameGroup = (draftKlp && peerKlp)
      ? sameId(draftKlp.ID_Kelompok, peerKlp.ID_Kelompok)
      : (normKey(draft.Kelas_Kelompok) && normKey(draft.Kelas_Kelompok) === normKey(p.Kelas_Kelompok));
    if (sameGroup) {
      errors.push(`Kelompok ${p.Kelas_Kelompok} sudah ada jadwal ${p.Mapel} (${formatTimeRange(p.Jam_Mulai, p.Jam_Selesai)})`);
    }
  });

  const rng = draftRngId ? (STATE.data?.Ruangan || []).find(x => sameId(x.ID_Ruangan, draftRngId)) : null;
  const jmlMurid = getMembersOfKelompok(draft).length;
  if (rng && Number(rng.Kapasitas) > 0 && jmlMurid > Number(rng.Kapasitas)) {
    warnings.push(`Kapasitas ${rng.Nama_Ruang} (${rng.Kapasitas} anak) kurang untuk ${jmlMurid} murid aktif`);
  }

  return { level: errors.length > 0 ? 'red' : (warnings.length > 0 ? 'yellow' : 'green'), errors, warnings };
}
