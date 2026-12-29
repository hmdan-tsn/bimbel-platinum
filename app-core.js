/**
 * =========================================================================
 * BIMBEL PLATINUM — CORE, CONFIG, HELPER, CACHE & KALKULASI (V3.1)
 * =========================================================================
 */

// GANTI DENGAN URL WEB APP GOOGLE APPS SCRIPT ANDA
const GAS_URL = 'https://script.google.com/macros/s/AKfycbw_FemODyJ0Z0-dRcTJtJzXNbC5cpyu1v3fyHmyiU_Np0yRMxbSGWw3zEZ6E4pYgkOtaA/exec';

const STORAGE_KEY_USER = 'BP_USER_V3';
const STORAGE_KEY_CACHE = 'BP_CACHE_V3';

const HARI_LIST = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const HARI_SHORT = {
  Senin: 'Sen', Selasa: 'Sel', Rabu: 'Rab', Kamis: 'Kam',
  Jumat: 'Jum', Sabtu: 'Sab', Minggu: 'Min'
};
const BULAN_NAMA = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const ABSEN_OPTIONS = ['Hadir', 'Izin', 'Izin (Pengganti)', 'Alpa'];
const BILLABLE_STATUSES = ['Hadir', 'Alpa'];

const THEME_PRESETS = [
  { name: 'Biru Platinum', hex: '#1d4ed8' },
  { name: 'Indigo Modern', hex: '#4338ca' },
  { name: 'Emerald Segar', hex: '#047857' },
  { name: 'Teal Elegan', hex: '#0f766e' },
  { name: 'Slate Gelap', hex: '#1e293b' },
  { name: 'Rose Hangat', hex: '#be123c' },
  { name: 'Amber Klasik', hex: '#b45309' }
];

const TEACHER_COLOR_PALETTE = [
  { name: 'Biru Langit', hex: '#38bdf8' },
  { name: 'Kuning Cerah', hex: '#fde047' },
  { name: 'Hijau Mint', hex: '#4ade80' },
  { name: 'Merah Muda', hex: '#f472b6' },
  { name: 'Oranye Lembut', hex: '#fb923c' },
  { name: 'Ungu Lavender', hex: '#c084fc' },
  { name: 'Toska', hex: '#2dd4bf' },
  { name: 'Lime', hex: '#a3e635' },
  { name: 'Coral', hex: '#fb7185' },
  { name: 'Indigo Muda', hex: '#818cf8' },
  { name: 'Biru Tua', hex: '#2563eb' },
  { name: 'Emerald', hex: '#10b981' },
  { name: 'Amber', hex: '#f59e0b' },
  { name: 'Fuchsia', hex: '#e879f9' },
  { name: 'Cyan', hex: '#22d3ee' },
  { name: 'Rose', hex: '#f43f5e' }
];

const STATE = {
  user: null,
  data: null,
  isPublicMode: false,
  currentTab: 'dashboard',
  lastSyncAt: null,
  filters: {
    weekKey: '',
    pengajar: '',
    kategori: '',
    kelas: '',
    scheduleViewMode: 'auto',
    mobileScheduleDay: '',
    absenWeekKey: '',
    absenStatus: '',
    rekapTab: 'kehadiran',
    rekapRange: 'minggu_ini',
    rekapSearch: '',
    rekapPengajar: '',
    rekapProgram: '',
    bulan: '',
    tagihanSearch: '',
    tagihanStatus: '',
    feePengajar: '',
    feeMode: 'platinum',
    muridSearch: '',
    muridProgram: '',
    muridStatus: 'Aktif',
    kelompokSearch: '',
    kelompokProgram: '',
    kelompokStatus: 'Aktif',
    masterTab: 'pengajar',
    settingTab: 'program'
  },
  draftJadwal: {
    snapshot: null,
    createdIds: [],
    updatedIds: [],
    deletedIds: []
  }
};

/**
 * =========================================================================
 * 1. UTILITAS STRING, FORMAT, TANGGAL, JAM & SORTING NATURAL
 * =========================================================================
 */
function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normKey(s) {
  return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function generateId(prefix = 'ID') {
  return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-5)}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function parseIdList(val) {
  if (!val) return [];
  return Array.from(new Set(String(val).split(/[,;\n]+/).map(x => x.trim()).filter(Boolean)));
}

function serializeIdList(arr) {
  return Array.from(new Set((arr || []).map(x => String(x || '').trim()).filter(Boolean))).join(',');
}

function parseMapelList(val) {
  if (!val) return [];
  const seen = new Set();
  const out = [];
  String(val).split(/[,;\n]+/).forEach(item => {
    const clean = item.trim();
    const k = normKey(clean);
    if (clean && !seen.has(k)) {
      seen.add(k);
      out.push(clean);
    }
  });
  return out;
}

function serializeMapelList(arr) {
  return parseMapelList(Array.isArray(arr) ? arr.join(',') : arr).join(', ');
}

function formatRp(num) {
  const n = Number(num || 0);
  if (!isFinite(n)) return 'Rp0';
  const sign = n < 0 ? '-' : '';
  return `${sign}Rp${Math.round(Math.abs(n)).toLocaleString('id-ID')}`;
}

function formatWaNumber(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) digits = '62' + digits.slice(1);
  else if (digits.startsWith('8')) digits = '62' + digits;
  return digits;
}

function toYMD(date) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseYMD(str) {
  const m = String(str || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return new Date();
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function addDays(date, days) {
  const d = new Date(date.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

function getMondayOf(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0=Min, 1=Sen, ..., 6=Sab
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function getHariName(date) {
  const d = date instanceof Date ? date : parseYMD(date);
  const idx = d.getDay(); // 0=Minggu
  return idx === 0 ? 'Minggu' : HARI_LIST[idx - 1];
}

function formatShortDate(ymd) {
  if (!ymd) return '-';
  const d = parseYMD(ymd);
  return `${d.getDate()} ${BULAN_NAMA[d.getMonth()].slice(0, 3)}`;
}

function formatFullDate(ymd) {
  if (!ymd) return '-';
  const d = parseYMD(ymd);
  return `${d.getDate()} ${BULAN_NAMA[d.getMonth()]} ${d.getFullYear()}`;
}

function formatBulanNama(ym) {
  const m = String(ym || '').match(/^(\d{4})-(\d{1,2})/);
  if (!m) return ym || '-';
  const idx = Number(m[2]) - 1;
  return `${BULAN_NAMA[idx] || m[2]} ${m[1]}`;
}

function isOlderThan90Days(ymd) {
  if (!ymd) return false;
  const d = parseYMD(ymd);
  const limit = addDays(new Date(), -95);
  return d < limit;
}

function timeToMin(hhmm) {
  const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return -1;
  return Number(m[1]) * 60 + Number(m[2]);
}

function addMinutesToTime(hhmm, addMins = 90) {
  const cur = timeToMin(hhmm);
  if (cur < 0) return '';
  const total = Math.min(23 * 60 + 59, Math.max(0, cur + addMins));
  const h = String(Math.floor(total / 60)).padStart(2, '0');
  const m = String(total % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function isSundayVisible() {
  return String(STATE.data?.Setting?.Show_Sunday || 'false').toLowerCase() === 'true';
}

function getVisibleHariList() {
  return isSundayVisible() ? HARI_LIST : HARI_LIST.slice(0, 6);
}

function getTimeFormat() {
  return STATE.data?.Setting?.Time_Format === '12h' ? '12h' : '24h';
}

function formatTimeDisplay(hhmm) {
  const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return String(hhmm || '');
  const h = Number(m[1]);
  const mm = m[2];
  if (getTimeFormat() === '12h') {
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${mm} ${suffix}`;
  }
  return `${String(h).padStart(2, '0')}:${mm}`;
}

function formatTimeRange(start, end) {
  if (!start && !end) return '-';
  if (!end) return formatTimeDisplay(start);
  return `${formatTimeDisplay(start)}–${formatTimeDisplay(end)}`;
}

/**
 * Pengurutan natural kelas: angka terendah dulu, baru abjad.
 * Contoh: 1, 2A, 2B, 3, 4A, 10A, 11 IPA, TKA, UTBK
 */
function compareKelasNatural(a, b) {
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

function buildWeekObj(mondayDate) {
  const mon = getMondayOf(mondayDate);
  const sun = addDays(mon, 6);
  const sat = addDays(mon, 5);
  const datesByHari = {};
  HARI_LIST.forEach((h, i) => { datesByHari[h] = toYMD(addDays(mon, i)); });
  const endVis = isSundayVisible() ? sun : sat;
  return {
    key: toYMD(mon),
    startDate: toYMD(mon),
    endDate: toYMD(sun),
    datesByHari,
    label: `${formatShortDate(toYMD(mon))} – ${formatShortDate(toYMD(endVis))} ${endVis.getFullYear()}`
  };
}

function getCurrentWeekObj() {
  return buildWeekObj(new Date());
}

function getAvailableWeeks() {
  const map = new Map();
  const todayMon = getMondayOf(new Date());
  for (let offset = -3; offset <= 4; offset++) {
    const w = buildWeekObj(addDays(todayMon, offset * 7));
    map.set(w.key, w);
  }
  (STATE.data?.Jadwal_Sesi || []).forEach(s => {
    if (s.Tanggal) {
      const w = buildWeekObj(parseYMD(s.Tanggal));
      map.set(w.key, w);
    }
  });
  return Array.from(map.values()).sort((a, b) => b.key.localeCompare(a.key));
}

function refreshIcons(rootEl = null) {
  if (!window.lucide) return;
  try {
    if (rootEl) {
      window.lucide.createIcons({ root: rootEl });
    } else {
      window.lucide.createIcons();
    }
  } catch (e) {
    try { window.lucide.createIcons(); } catch (_) {}
  }
}

/**
 * =========================================================================
 * 2. WARNA, TEMA, LOGO & FAVICON
 * =========================================================================
 */
function normalizeHex(hex) {
  const clean = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return '#' + clean.split('').map(c => c + c).join('').toLowerCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return '#' + clean.toLowerCase();
  return '#1d4ed8';
}

function hexToRgb(hex) {
  const h = normalizeHex(hex).slice(1);
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16)
  };
}

function getContrastColor(hex) {
  const { r, g, b } = hexToRgb(hex);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 152 ? '#0f172a' : '#ffffff';
}

function colorDistance(hex1, hex2) {
  const c1 = hexToRgb(hex1);
  const c2 = hexToRgb(hex2);
  return Math.sqrt(
    Math.pow(c1.r - c2.r, 2) +
    Math.pow(c1.g - c2.g, 2) +
    Math.pow(c1.b - c2.b, 2)
  );
}

function getRecommendedTeacherColors(excludePengajarId = '', count = 8) {
  const used = (STATE.data?.Pengajar || [])
    .filter(p => p.ID_Pengajar !== excludePengajarId && p.Warna_Hex)
    .map(p => normalizeHex(p.Warna_Hex));

  return TEACHER_COLOR_PALETTE
    .map(item => {
      const hex = normalizeHex(item.hex);
      const minDist = used.length
        ? Math.min(...used.map(u => colorDistance(hex, u)))
        : 999;
      return { ...item, hex, minDist };
    })
    .sort((a, b) => b.minDist - a.minDist)
    .slice(0, count);
}

function renderColorPickerBlock(prefix, currentHex, excludeId = '', label = 'Warna di Jadwal') {
  const hex = normalizeHex(currentHex || '#38bdf8');
  const recs = getRecommendedTeacherColors(excludeId, 8);
  return `
    <div class="space-y-2">
      <label class="block text-xs font-semibold text-slate-600">${esc(label)}</label>
      <div class="flex items-center gap-2.5">
        <input type="color" id="${prefix}-color-inp" name="Warna_Hex" value="${esc(hex)}"
          oninput="updateColorPickerUI('${prefix}', this.value, '${esc(excludeId)}')"
          class="w-11 h-9 p-0.5 rounded-lg border border-slate-300 cursor-pointer shrink-0" />
        <div id="${prefix}-color-preview" class="flex-1 px-3 py-1.5 rounded-lg text-xs font-extrabold text-center border border-black/10"
          style="background:${esc(hex)}; color:${getContrastColor(hex)};">
          Contoh Tampilan Kartu Jadwal
        </div>
      </div>
      <div id="${prefix}-color-warn" class="text-[11px] font-semibold"></div>
      <div>
        <p class="text-[10px] font-bold text-slate-400 mb-1">Rekomendasi warna kontras (belum dipakai):</p>
        <div class="flex flex-wrap gap-1.5">
          ${recs.map(r => `
            <button type="button" title="${esc(r.name)}"
              onclick="const el=document.getElementById('${prefix}-color-inp'); if(el){el.value='${r.hex}'; updateColorPickerUI('${prefix}', '${r.hex}', '${esc(excludeId)}');}"
              class="w-7 h-7 rounded-lg border border-black/15 hover:scale-110 transition shadow-xs"
              style="background:${r.hex}"></button>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

function updateColorPickerUI(prefix, hexVal, excludeId = '') {
  const hex = normalizeHex(hexVal);
  const prev = document.getElementById(`${prefix}-color-preview`);
  const warn = document.getElementById(`${prefix}-color-warn`);
  if (prev) {
    prev.style.background = hex;
    prev.style.color = getContrastColor(hex);
  }
  if (warn) {
    const similar = (STATE.data?.Pengajar || []).find(p =>
      p.ID_Pengajar !== excludeId && p.Warna_Hex && colorDistance(hex, p.Warna_Hex) < 55
    );
    warn.innerHTML = similar
      ? `<span class="text-amber-700">⚠ Warna mirip dengan ${esc(similar.Nama)}.</span>`
      : `<span class="text-emerald-700">✓ Warna kontras & mudah dibedakan.</span>`;
  }
}

function applyTheme(hex) {
  const base = normalizeHex(hex || '#1d4ed8');
  const { r, g, b } = hexToRgb(base);
  const dark = `rgb(${Math.max(0, r - 24)}, ${Math.max(0, g - 24)}, ${Math.max(0, b - 24)})`;
  const soft = `rgba(${r}, ${g}, ${b}, 0.09)`;
  const border = `rgba(${r}, ${g}, ${b}, 0.25)`;
  const root = document.documentElement;
  root.style.setProperty('--brand', base);
  root.style.setProperty('--brand-dark', dark);
  root.style.setProperty('--brand-soft', soft);
  root.style.setProperty('--brand-border', border);
}

function getLogoSrc() {
  const st = STATE.data?.Setting || {};
  return st.Logo_DataURL || st.Logo_URL || '';
}

function getUserAvatarSrc(u) {
  if (!u) return '';
  return u.Foto_DataURL || u.Foto_URL || '';
}

function applyFavicon() {
  const src = getLogoSrc();
  const nama = STATE.data?.Setting?.Nama_Bimbel || 'Bimbel Platinum';
  document.title = `${nama} — Sistem Manajemen Bimbel`;
  let link = document.getElementById('app-favicon');
  if (!link) {
    link = document.createElement('link');
    link.id = 'app-favicon';
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  if (src) {
    link.type = src.startsWith('data:image/jpeg') ? 'image/jpeg' : (src.startsWith('data:image/webp') ? 'image/webp' : 'image/png');
    link.href = src;
  }
}

function renderLogoHTML(sizeCls = 'w-10 h-10', roundCls = 'rounded-xl') {
  const src = getLogoSrc();
  const nama = STATE.data?.Setting?.Nama_Bimbel || 'Bimbel Platinum';
  const initials = nama.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'BP';
  if (src) {
    return `<img src="${esc(src)}" alt="Logo ${esc(nama)}" class="${sizeCls} ${roundCls} object-contain bg-white border border-slate-200 p-0.5 shrink-0" />`;
  }
  return `<div class="${sizeCls} ${roundCls} bg-brand text-white font-extrabold flex items-center justify-center text-sm shrink-0 shadow-xs">${esc(initials)}</div>`;
}

function renderAvatarHTML(user, sizeCls = 'w-9 h-9', textCls = 'text-xs') {
  const src = getUserAvatarSrc(user);
  const nm = user?.Nama_Tampil || user?.Username || 'U';
  const init = nm.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  if (src) {
    return `<img src="${esc(src)}" alt="${esc(nm)}" class="${sizeCls} rounded-full object-cover border border-slate-200 shrink-0" />`;
  }
  return `<div class="${sizeCls} rounded-full bg-brand-soft text-brand font-extrabold flex items-center justify-center ${textCls} border border-brand-soft shrink-0">${esc(init)}</div>`;
}

/**
 * =========================================================================
 * 3. KONFIGURASI PROGRAM, DASHBOARD & KELOMPOK + MAPEL PER MURID
 * =========================================================================
 */
function getDefaultProgramConfig() {
  const tiers = { '1': 20000, '2': 25000, '3': 30000, '4': 35000, '5': 40000, '6': 45000, '7': 50000, '8': 50000, '9+': 50000 };
  return [
    { id: 'prg_sd', name: 'Reguler SD', color: '#2563eb', defaultTipe: 'Offline', defaultSkema: 'Per Pertemuan', defaultTarifMurid: 35000, feeMode: 'tiered', flatFee: 40000, hideSiswaIfFlat: false, tiers: { ...tiers } },
    { id: 'prg_smp', name: 'Reguler SMP', color: '#059669', defaultTipe: 'Offline', defaultSkema: 'Per Pertemuan', defaultTarifMurid: 40000, feeMode: 'tiered', flatFee: 45000, hideSiswaIfFlat: false, tiers: { ...tiers } },
    { id: 'prg_sma', name: 'Reguler SMA', color: '#7c3aed', defaultTipe: 'Offline', defaultSkema: 'Per Pertemuan', defaultTarifMurid: 50000, feeMode: 'tiered', flatFee: 50000, hideSiswaIfFlat: false, tiers: { ...tiers } },
    { id: 'prg_privat', name: 'Privat', color: '#d97706', defaultTipe: 'Offline', defaultSkema: 'Per Pertemuan', defaultTarifMurid: 75000, feeMode: 'flat', flatFee: 50000, hideSiswaIfFlat: true, tiers: { ...tiers } }
  ];
}

function getProgramConfigList() {
  const raw = STATE.data?.Setting?.Program_Config;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch (e) {}
  }
  return getDefaultProgramConfig();
}

function getProgramNames() {
  return getProgramConfigList().map(p => p.name).filter(Boolean);
}

function getProgramByName(name) {
  const k = normKey(name);
  if (!k) return null;
  return getProgramConfigList().find(p => normKey(p.name) === k) || null;
}

function getDefaultDashboardConfig() {
  return {
    showBanner: true,
    bannerTitle: 'Selamat Datang di Portal Bimbel',
    bannerSubtitle: 'Pantau jadwal KBM, absensi harian, dan administrasi secara cepat.',
    bannerStyle: 'gradient',
    density: 'comfortable',
    widgets: [
      { id: 'stats', label: 'Ringkasan Statistik Utama', enabled: true },
      { id: 'today', label: 'Jadwal Hari Ini', enabled: true },
      { id: 'pending', label: 'Sesi Menunggu Absensi', enabled: true },
      { id: 'quick', label: 'Akses Cepat', enabled: true }
    ]
  };
}

function getDashboardConfig() {
  const def = getDefaultDashboardConfig();
  const raw = STATE.data?.Setting?.Dashboard_Config;
  if (!raw) return def;
  try {
    const parsed = JSON.parse(raw);
    return {
      ...def,
      ...parsed,
      widgets: Array.isArray(parsed.widgets) && parsed.widgets.length ? parsed.widgets : def.widgets
    };
  } catch (e) {
    return def;
  }
}

function getKelompokList() {
  return Array.isArray(STATE.data?.Kelompok) ? STATE.data.Kelompok : [];
}

function getKelompokById(id) {
  if (!id) return null;
  return getKelompokList().find(k => k.ID_Kelompok === id) || null;
}

function getKelompokByName(name) {
  const k = normKey(name);
  if (!k) return null;
  return getKelompokList().find(x => normKey(x.Nama_Kelompok) === k) || null;
}

function resolveKelompok(sesi) {
  if (!sesi) return null;
  if (sesi.ID_Kelompok) {
    const byId = getKelompokById(sesi.ID_Kelompok);
    if (byId) return byId;
  }
  return getKelompokByName(sesi.Kelas_Kelompok);
}

function getKelompokOfMurid(idMurid) {
  if (!idMurid) return [];
  return getKelompokList().filter(k => parseIdList(k.Anggota_IDs).includes(idMurid));
}

function getKelompokMapelList(klp) {
  if (!klp) return [];
  const fromDef = parseMapelList(klp.Daftar_Mapel);
  const fromSched = (STATE.data?.Jadwal_Sesi || [])
    .filter(s => (klp.ID_Kelompok && s.ID_Kelompok === klp.ID_Kelompok) || normKey(s.Kelas_Kelompok) === normKey(klp.Nama_Kelompok))
    .map(s => s.Mapel)
    .filter(Boolean);
  return parseMapelList([...fromDef, ...fromSched].join(','));
}

function parseMapelAnggotaMap(klp) {
  if (!klp || !klp.Mapel_Anggota_JSON) return {};
  try {
    const obj = JSON.parse(klp.Mapel_Anggota_JSON);
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
  } catch (e) {
    return {};
  }
}

/**
 * Mengembalikan array mapel yang diambil murid di suatu kelompok,
 * atau null jika murid mengambil SEMUA mapel di kelompok tersebut.
 */
function getMuridMapelInKelompok(klp, idMurid) {
  const map = parseMapelAnggotaMap(klp);
  const arr = map[idMurid];
  if (!Array.isArray(arr) || arr.length === 0) return null;
  return arr;
}

/**
 * Mengecek apakah murid mengikuti mapel tertentu di suatu kelompok.
 * Jika murid belum dibatasi mapel (null / kosong), otomatis mengembalikan true.
 */
function doesMuridTakeMapel(klp, idMurid, sessionMapel) {
  const target = normKey(sessionMapel);
  if (!target || !klp) return true;
  const taken = getMuridMapelInKelompok(klp, idMurid);
  if (!taken || taken.length === 0) return true;
  return taken.some(m => {
    const mk = normKey(m);
    return mk === target || target.includes(mk) || mk.includes(target);
  });
}

function getMembersOfKelompok(sesiOrKlp, mapelFilter = '') {
  const muridMap = {};
  (STATE.data?.Murid || []).forEach(m => { muridMap[m.ID_Murid] = m; });
  const klp = sesiOrKlp?.Anggota_IDs !== undefined ? sesiOrKlp : resolveKelompok(sesiOrKlp);
  const targetMapel = mapelFilter || (sesiOrKlp && sesiOrKlp.Mapel ? sesiOrKlp.Mapel : '');

  if (klp) {
    const list = parseIdList(klp.Anggota_IDs)
      .map(id => muridMap[id])
      .filter(m => m && m.Status !== 'Nonaktif');
    const filtered = targetMapel
      ? list.filter(m => doesMuridTakeMapel(klp, m.ID_Murid, targetMapel))
      : list;
    return filtered.sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));
  }

  // Fallback untuk jadwal manual tanpa kelompok
  const clsNorm = normKey(sesiOrKlp?.Kelas_Kelompok);
  if (!clsNorm) return [];
  return (STATE.data?.Murid || [])
    .filter(m => m.Status !== 'Nonaktif' && normKey(m.Kelas_Kelompok) === clsNorm)
    .sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));
}

/**
 * =========================================================================
 * 4. VALIDASI BENTROK, FEE PENGAJAR & TAGIHAN MURID
 * =========================================================================
 */
function evaluateSessionValidation(sesi, allSessions) {
  const errors = [];
  const warnings = [];
  if (!sesi || sesi.Status_Sesi === 'Kosong / Libur') return { level: 'green', errors, warnings };

  const sStart = timeToMin(sesi.Jam_Mulai);
  const sEnd = timeToMin(sesi.Jam_Selesai);
  if (sStart < 0 || sEnd < 0 || !sesi.Tanggal) return { level: 'green', errors, warnings };

  const pgjMap = {};
  (STATE.data?.Pengajar || []).forEach(p => { pgjMap[p.ID_Pengajar] = p.Nama; });
  const rngMap = {};
  (STATE.data?.Ruangan || []).forEach(r => { rngMap[r.ID_Ruangan] = r; });

  const others = (allSessions || []).filter(o =>
    o.ID_Sesi !== sesi.ID_Sesi &&
    o.Tanggal === sesi.Tanggal &&
    o.Status_Sesi !== 'Kosong / Libur'
  );

  others.forEach(o => {
    const oStart = timeToMin(o.Jam_Mulai);
    const oEnd = timeToMin(o.Jam_Selesai);
    if (oStart < 0 || oEnd < 0) return;
    const overlap = sStart < oEnd && sEnd > oStart;
    if (!overlap) return;

    if (sesi.ID_Pengajar && o.ID_Pengajar && sesi.ID_Pengajar === o.ID_Pengajar) {
      errors.push(`Bentrok pengajar (${pgjMap[sesi.ID_Pengajar] || sesi.ID_Pengajar}) dengan ${o.Kelas_Kelompok} (${formatTimeRange(o.Jam_Mulai, o.Jam_Selesai)})`);
    }
    if (sesi.ID_Ruangan && o.ID_Ruangan && sesi.ID_Ruangan === o.ID_Ruangan) {
      errors.push(`Bentrok ruangan (${rngMap[sesi.ID_Ruangan]?.Nama_Ruang || sesi.ID_Ruangan}) dengan ${o.Kelas_Kelompok}`);
    }
    const sameKlp = (sesi.ID_Kelompok && o.ID_Kelompok && sesi.ID_Kelompok === o.ID_Kelompok) ||
      (sesi.Kelas_Kelompok && normKey(sesi.Kelas_Kelompok) === normKey(o.Kelas_Kelompok));
    if (sameKlp) {
      errors.push(`Kelompok ${sesi.Kelas_Kelompok} bentrok dengan mapel ${o.Mapel} (${formatTimeRange(o.Jam_Mulai, o.Jam_Selesai)})`);
    }
  });

  if (sesi.ID_Ruangan && rngMap[sesi.ID_Ruangan]) {
    const cap = Number(rngMap[sesi.ID_Ruangan].Kapasitas || 0);
    const memberCount = getMembersOfKelompok(sesi).length;
    if (cap > 0 && memberCount > cap) {
      warnings.push(`Anggota (${memberCount} siswa) melebihi kapasitas ${rngMap[sesi.ID_Ruangan].Nama_Ruang} (${cap})`);
    }
  }

  return {
    level: errors.length ? 'red' : (warnings.length ? 'yellow' : 'green'),
    errors,
    warnings
  };
}

function getSessionFeeOverridesMap() {
  const raw = STATE.data?.Setting?.Session_Fee_Overrides;
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw);
    return obj && typeof obj === 'object' ? obj : {};
  } catch (e) {
    return {};
  }
}

function getManualFeeRows() {
  const raw = STATE.data?.Setting?.Manual_Fee_Rows;
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function calculateSessionFee(sesi) {
  const overrides = getSessionFeeOverridesMap();
  const ov = overrides[sesi.ID_Sesi];
  const prg = getProgramByName(sesi.Kategori);

  const muridMap = {};
  (STATE.data?.Murid || []).forEach(m => { muridMap[m.ID_Murid] = m.Nama; });

  const sAbs = (STATE.data?.Absensi || []).filter(a => a.ID_Sesi === sesi.ID_Sesi);
  const hadirList = sAbs.filter(a => a.Status_Absen === 'Hadir');
  const count = hadirList.length > 0 ? hadirList.length : sAbs.length;
  const siswaNames = hadirList.map(a => muridMap[a.ID_Murid] || a.ID_Murid);

  let autoFee = 0;
  let displaySiswa = count;

  if (prg && prg.feeMode === 'flat') {
    autoFee = Number(prg.flatFee || 0);
    if (prg.hideSiswaIfFlat) displaySiswa = '';
  } else if (prg && prg.tiers) {
    const key = count >= 9 ? '9+' : String(Math.max(1, count));
    autoFee = Number(prg.tiers[key] ?? prg.flatFee ?? 0);
  } else {
    autoFee = 35000;
  }

  if (ov) {
    return {
      fee: Number(ov.fee ?? autoFee),
      mapelLabel: ov.mapel !== undefined && ov.mapel !== '' ? ov.mapel : (sesi.Mapel || '-'),
      displaySiswa: ov.siswa !== undefined ? ov.siswa : displaySiswa,
      siswaNames,
      isOverride: true
    };
  }

  return {
    fee: autoFee,
    mapelLabel: sesi.Mapel || '-',
    displaySiswa,
    siswaNames,
    isOverride: false
  };
}

function getTeacherFeeData(ym, idPengajarFilter = '') {
  const pgjList = (STATE.data?.Pengajar || [])
    .filter(p => !idPengajarFilter || p.ID_Pengajar === idPengajarFilter)
    .sort((a, b) => String(a.Nama).localeCompare(String(b.Nama)));

  const manualAll = getManualFeeRows();

  return pgjList.map(p => {
    const sessions = (STATE.data?.Jadwal_Sesi || [])
      .filter(s => s.ID_Pengajar === p.ID_Pengajar && s.Status_Sesi === 'Selesai' && String(s.Tanggal || '').startsWith(ym))
      .sort((a, b) => (a.Tanggal + a.Jam_Mulai).localeCompare(b.Tanggal + b.Jam_Mulai));

    const details = sessions.map(s => ({ sesi: s, calc: calculateSessionFee(s) }));
    const manualRows = manualAll.filter(r => r.bulan === ym && r.idPengajar === p.ID_Pengajar);

    // Grouping gaya Tabel Platinum (Kelas + Mapel + Jml Siswa + Fee sama digabung)
    const grouped = new Map();
    details.forEach(d => {
      const k = `${normKey(d.sesi.Kelas_Kelompok)}||${normKey(d.calc.mapelLabel)}||${d.calc.displaySiswa}||${d.calc.fee}`;
      if (!grouped.has(k)) {
        grouped.set(k, {
          kelas: d.sesi.Kelas_Kelompok,
          mapel: d.calc.mapelLabel,
          jmlSiswa: d.calc.displaySiswa,
          jmlPertemuan: 0,
          fee: d.calc.fee,
          total: 0
        });
      }
      const g = grouped.get(k);
      g.jmlPertemuan++;
      g.total += d.calc.fee;
    });

    const platinumRows = Array.from(grouped.values()).sort((a, b) => compareKelasNatural(a.kelas, b.kelas));
    manualRows.forEach(mr => {
      const jp = Number(mr.jmlPertemuan || 1);
      const fp = Number(mr.fee || 0);
      platinumRows.push({
        kelas: mr.kelas,
        mapel: mr.mapel || '-',
        jmlSiswa: mr.jmlSiswa ?? '',
        jmlPertemuan: jp,
        fee: fp,
        total: jp * fp,
        isManual: true
      });
    });

    const totalPertemuan = platinumRows.reduce((s, r) => s + Number(r.jmlPertemuan || 0), 0);
    const totalFee = platinumRows.reduce((s, r) => s + Number(r.total || 0), 0);

    return { pengajar: p, details, manualRows, platinumRows, totalPertemuan, totalFee };
  });
}

function calculateStudentBills(ym) {
  const absMonth = (STATE.data?.Absensi || []).filter(a => String(a.Tanggal || '').startsWith(ym));
  const payMonth = (STATE.data?.Pembayaran || []).filter(p => String(p.Bulan || '') === ym);
  const payByMurid = {};
  payMonth.forEach(p => { payByMurid[p.ID_Murid] = p; });

  const murids = STATE.data?.Murid || [];
  const results = [];

  murids.forEach(m => {
    const groups = getKelompokOfMurid(m.ID_Murid);
    const mAbs = absMonth.filter(a => a.ID_Murid === m.ID_Murid);
    const payRecord = payByMurid[m.ID_Murid] || null;

    const billableAbs = mAbs.filter(a => BILLABLE_STATUSES.includes(a.Status_Absen));
    const jmlTertagih = billableAbs.length;
    const totalPerPertemuan = billableAbs.reduce((s, a) => s + Number(a.Nominal_Tagihan || 0), 0);

    const basePaket = m.Status === 'Aktif' && m.Skema_Biaya === 'Paket Bulanan' ? Number(m.Tarif_Default || 0) : 0;
    const paketGroups = m.Status === 'Aktif'
      ? groups.filter(g => g.Status !== 'Nonaktif' && g.Skema_Biaya_Kelompok === 'Paket Bulanan')
      : [];
    const totalPaketKelompok = paketGroups.reduce((s, g) => s + Number(g.Tarif_Kelompok || 0), 0);

    const hasPaket = basePaket > 0 || totalPaketKelompok > 0;
    const autoTotal = basePaket + totalPaketKelompok + totalPerPertemuan;

    // Skip murid nonaktif yang tidak punya aktivitas & tidak punya record bayar bulan ini
    if (m.Status !== 'Aktif' && jmlTertagih === 0 && !payRecord) return;

    const total = (hasPaket && payRecord && payRecord.Total_Tagihan !== '' && payRecord.Total_Tagihan !== undefined)
      ? Number(payRecord.Total_Tagihan)
      : autoTotal;
    const dibayar = payRecord ? Number(payRecord.Sudah_Dibayar || 0) : 0;
    const sisa = Math.max(0, total - dibayar);
    const status = (total === 0 && !payRecord) ? 'Belum' : (dibayar >= total && total > 0 ? 'Lunas' : (dibayar > 0 ? 'DP' : 'Belum'));

    results.push({
      murid: m,
      groups,
      mAbs,
      jmlTertagih,
      basePaket,
      paketGroups,
      totalPaketKelompok,
      totalPerPertemuan,
      hasPaket,
      autoTotal,
      total,
      dibayar,
      sisa,
      status,
      payRecord
    });
  });

  return results;
}

/**
 * =========================================================================
 * 5. KOMUNIKASI API, CACHE & UPDATE MEMORI INSTAN
 * =========================================================================
 */
function saveDataCache() {
  if (!STATE.data || STATE.isPublicMode) return;
  try {
    localStorage.setItem(STORAGE_KEY_CACHE, JSON.stringify({
      ts: Date.now(),
      role: STATE.user?.Role || '',
      data: STATE.data
    }));
  } catch (e) {}
}

function loadDataCache(expectedRole) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CACHE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.data || parsed.role !== expectedRole) return null;
    return parsed.data;
  } catch (e) {
    return null;
  }
}

function patchLocalTableRow(sheet, idCol, row) {
  if (!STATE.data || !row) return;
  if (!Array.isArray(STATE.data[sheet])) STATE.data[sheet] = [];
  const idx = STATE.data[sheet].findIndex(r => String(r[idCol]) === String(row[idCol]));
  if (idx >= 0) STATE.data[sheet][idx] = row;
  else STATE.data[sheet].push(row);
  saveDataCache();
}

function removeLocalTableRow(sheet, idCol, id) {
  if (!STATE.data || !Array.isArray(STATE.data[sheet])) return;
  STATE.data[sheet] = STATE.data[sheet].filter(r => String(r[idCol]) !== String(id));
  saveDataCache();
}

async function apiPost(action, payload = {}, { silent = false, loadingText = 'Menyimpan...' } = {}) {
  if (!GAS_URL || GAS_URL.includes('PASTE_DEPLOYMENT_ID')) {
    throw new Error('GAS_URL di app-core.js belum diisi dengan URL Web App Apps Script Anda.');
  }
  if (!silent && typeof showLoading === 'function') showLoading(true, loadingText);
  try {
    const resp = await fetch(GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, payload })
    });
    const text = await resp.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch (e) {
      throw new Error('Respons server bukan JSON. Pastikan Web App Apps Script sudah di-deploy dengan akses Anyone.');
    }
    if (!json.ok) throw new Error(json.error || 'Terjadi kesalahan pada server.');
    return json.data;
  } finally {
    if (!silent && typeof showLoading === 'function') showLoading(false);
  }
}

async function refreshData({ silent = false, fresh = false } = {}) {
  if (!STATE.user) return null;
  const data = await apiPost(
    'getAllData',
    { role: STATE.user.Role, idPengajar: STATE.user.ID_Pengajar, fresh },
    { silent, loadingText: 'Menyinkronkan data...' }
  );
  STATE.data = data;
  STATE.lastSyncAt = new Date();
  saveDataCache();
  applyTheme(STATE.data?.Setting?.Theme_Color);
  applyFavicon();

  // Sinkronkan profil user aktif jika diupdate
  if (STATE.user.Role === 'Admin' && Array.isArray(STATE.data.Users)) {
    const freshU = STATE.data.Users.find(u => u.ID_User === STATE.user.ID_User);
    if (freshU) {
      STATE.user = { ...STATE.user, ...freshU };
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(STATE.user));
    }
  }
  return data;
}

/**
 * Memastikan logo tersedia sebagai Data URL inline sebelum export PNG/PDF
 * sehingga html2canvas 100% bebas blokir CORS Google Drive.
 */
async function ensureLogoDataUrlReady() {
  const st = STATE.data?.Setting;
  if (!st) return '';
  if (st.Logo_DataURL) return st.Logo_DataURL;
  if (!st.Logo_File_ID) return '';
  try {
    const res = await apiPost('getLogoDataUrl', {}, { silent: true });
    if (res && res.dataUrl) {
      st.Logo_DataURL = res.dataUrl;
      saveDataCache();
      applyFavicon();
      return res.dataUrl;
    }
  } catch (e) {}
  return '';
}

/**
 * =========================================================================
 * 6. KOMPRESI FOTO ADAPTIF & EXPORT (PNG, PDF, CSV, CLIPBOARD)
 * =========================================================================
 */
function compressImageFile(file, {
  maxSize = 320,
  quality = 0.84,
  keepPng = false,
  maxBase64Chars = 38000
} = {}) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      return reject(new Error('File yang dipilih harus berupa gambar.'));
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Gambar tidak valid atau rusak.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const origW = img.naturalWidth || img.width;
        const origH = img.naturalHeight || img.height;

        const renderAttempt = (limitDim, mime, q) => {
          const scale = Math.min(1, limitDim / Math.max(origW, origH));
          const w = Math.max(16, Math.round(origW * scale));
          const h = Math.max(16, Math.round(origH * scale));
          canvas.width = w;
          canvas.height = h;
          ctx.clearRect(0, 0, w, h);
          if (mime === 'image/jpeg') {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);
          return { dataUrl: canvas.toDataURL(mime, q), w, h, mime };
        };

        let dim = maxSize;
        let q = quality;
        let mime = keepPng ? 'image/png' : 'image/jpeg';
        let attempt = renderAttempt(dim, mime, q);

        // Turunkan resolusi/kualitas otomatis jika ukuran masih terlalu besar
        let guard = 0;
        while (attempt.dataUrl.length > maxBase64Chars && guard < 8) {
          guard++;
          if (mime === 'image/png') {
            dim = Math.max(96, Math.round(dim * 0.78));
            // Jika PNG masih sangat besar di percobaan ke-4, beralih ke WebP transparan
            if (guard === 4) mime = 'image/webp';
          } else {
            if (q > 0.48) q = Number((q - 0.12).toFixed(2));
            else dim = Math.max(96, Math.round(dim * 0.8));
          }
          attempt = renderAttempt(dim, mime, q);
        }

        const ext = attempt.mime === 'image/png' ? 'png' : (attempt.mime === 'image/webp' ? 'webp' : 'jpg');
        const baseName = String(file.name || 'image').replace(/\.[^.]+$/, '');
        resolve({
          dataUrl: attempt.dataUrl,
          base64Data: attempt.dataUrl.split(',')[1] || '',
          mimeType: attempt.mime,
          fileName: `${baseName}.${ext}`,
          width: attempt.w,
          height: attempt.h,
          sizeKB: Math.round((attempt.dataUrl.length * 0.75) / 1024)
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function copyText(text, successMsg = 'Berhasil disalin!') {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => showToast(successMsg))
      .catch(() => fallbackCopyText(text, successMsg));
  } else {
    fallbackCopyText(text, successMsg);
  }
}

function fallbackCopyText(text, successMsg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(successMsg);
  } catch (e) {
    showToast('Gagal menyalin teks.', 'error');
  } finally {
    ta.remove();
  }
}

function exportCSV(filename, headers, rows) {
  const escCell = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(escCell).join(',')];
  rows.forEach(r => lines.push(r.map(escCell).join(',')));
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  showToast(`File ${filename} berhasil diunduh!`);
}

async function renderOffscreenToCanvas(html, width = 1200) {
  if (typeof html2canvas !== 'function') {
    throw new Error('Library html2canvas belum termuat.');
  }
  await ensureLogoDataUrlReady();

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-99999px';
  host.style.top = '0';
  host.style.width = `${width}px`;
  host.style.background = '#ffffff';
  host.style.padding = '24px';
  host.style.zIndex = '-1';
  host.innerHTML = html;
  document.body.appendChild(host);

  try {
    // Tunggu seluruh gambar (termasuk logo Base64) selesai decode
    const imgs = Array.from(host.querySelectorAll('img'));
    await Promise.all(imgs.map(img => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      return new Promise(res => {
        img.onload = res;
        img.onerror = res;
        setTimeout(res, 2500);
      });
    }));

    return await html2canvas(host, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false
    });
  } finally {
    host.remove();
  }
}

function exportCanvasToPDF(canvas, filename, { orientation = 'landscape', margin = 10 } = {}) {
  const jspdfLib = window.jspdf;
  if (!jspdfLib || !jspdfLib.jsPDF) {
    throw new Error('Library jsPDF belum termuat.');
  }
  const pdf = new jspdfLib.jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const usableW = pageW - margin * 2;
  const usableH = pageH - margin * 2;

  const imgData = canvas.toDataURL('image/png');
  const ratio = canvas.height / canvas.width;
  let drawW = usableW;
  let drawH = drawW * ratio;

  if (drawH <= usableH) {
    pdf.addImage(imgData, 'PNG', margin, margin, drawW, drawH);
  } else {
    // Potong rapi ke multi-halaman jika jadwal sangat panjang
    let yOffset = 0;
    const pxPerMm = canvas.width / usableW;
    const slicePxH = Math.floor(usableH * pxPerMm);
    let page = 0;

    while (yOffset < canvas.height) {
      if (page > 0) pdf.addPage();
      const curH = Math.min(slicePxH, canvas.height - yOffset);
      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = curH;
      const sCtx = sliceCanvas.getContext('2d');
      sCtx.fillStyle = '#ffffff';
      sCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
      sCtx.drawImage(canvas, 0, yOffset, canvas.width, curH, 0, 0, canvas.width, curH);
      pdf.addImage(sliceCanvas.toDataURL('image/png'), 'PNG', margin, margin, usableW, curH / pxPerMm);
      yOffset += curH;
      page++;
    }
  }
  pdf.save(filename);
}
