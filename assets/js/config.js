/**
 * config.js - Supabase Client, Session Management & Utility Helpers
 * Platform Nikah - All-in-One Wedding Planner & Digital Invitation
 */

// 1. Kredensial Supabase & Domain Resmi
const SUPABASE_URL = 'https://kxaxnanyemagypsusfed.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_4rXsBUg1deg85aeEDP18YA_E0g9n9C5';
const PRIMARY_DOMAIN = 'https://timmystudio.web.id';

// Nomor WhatsApp admin: sumber utama adalah tabel site_settings.admin_wa
// (diubah dari Admin > Pengaturan Harga). Isi konstanta ini hanya bila ingin
// fallback statis saat database tidak terjangkau. Format: 628xxxxxxxxxx. Kosongkan jika tidak perlu.
const ADMIN_WA_FALLBACK = '';

function getAppOrigin() {
  if (typeof window !== 'undefined' && window.location) {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return window.location.origin;
    }
  }
  return PRIMARY_DOMAIN;
}

// Inisialisasi client Supabase v2
/**
 * Akses tabel TIDAK lagi langsung ke Supabase. `supabaseClient.from(...)` kini mengirim query ke
 * /api/data, yang memeriksa sesi, peran, dan kepemilikan data di server. API-nya tetap kompatibel
 * (select/insert/update/delete/upsert, eq/neq/in/is/not/ilike/gte/lte, order, limit, single, maybeSingle).
 * Storage masih memakai klien Supabase asli (diamankan terpisah).
 */
function createDataClient(rawClient) {
  class QB {
    constructor(table) { this.q = { table, op: 'select', columns: '*', filters: [], order: [], returning: null }; this._mode = null; }
    select(cols, opts) {
      const c = (cols == null || cols === '') ? '*' : String(cols);
      if (this.q.op === 'select') this.q.columns = c; else this.q.returning = c;
      if (opts && opts.count) this.q.count = 'exact';
      if (opts && opts.head) this.q.head = true;
      return this;
    }
    insert(rows) { this.q.op = 'insert'; this.q.payload = rows; return this; }
    update(obj) { this.q.op = 'update'; this.q.payload = obj; return this; }
    upsert(rows, opts) { this.q.op = 'upsert'; this.q.payload = rows; if (opts && opts.onConflict) this.q.onConflict = opts.onConflict; return this; }
    delete() { this.q.op = 'delete'; return this; }
    _f(c, o, v) { this.q.filters.push({ c, o, v }); return this; }
    eq(c, v) { return this._f(c, 'eq', v); }
    neq(c, v) { return this._f(c, 'neq', v); }
    in(c, v) { return this._f(c, 'in', v); }
    is(c, v) { return this._f(c, 'is', v); }
    not(c, op, v) { if (op !== 'is') throw new Error('Operator not.' + op + ' tidak didukung'); return this._f(c, 'not_is', v); }
    ilike(c, v) { return this._f(c, 'ilike', v); }
    gt(c, v) { return this._f(c, 'gt', v); }
    gte(c, v) { return this._f(c, 'gte', v); }
    lt(c, v) { return this._f(c, 'lt', v); }
    lte(c, v) { return this._f(c, 'lte', v); }
    match(obj) { Object.keys(obj || {}).forEach(k => this.eq(k, obj[k])); return this; }
    order(c, o) { this.q.order.push({ c, asc: !(o && o.ascending === false) }); return this; }
    limit(n) { this.q.limit = n; return this; }
    single() { this._mode = 'single'; return this; }
    maybeSingle() { this._mode = 'maybe'; return this; }
    async _run() {
      let resp, out;
      try {
        resp = await fetch('/api/data', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.q)
        });
        out = await resp.json().catch(() => ({}));
      } catch (e) {
        return { data: null, error: { message: 'Koneksi ke server gagal', code: 'NETWORK' }, count: null };
      }
      if (!resp.ok) {
        const err = out && out.error ? out.error : { message: 'Permintaan ditolak' };
        if (typeof err === 'string') return { data: null, error: { message: err }, count: null };
        if (resp.status === 401 && typeof clearCurrentUser === 'function' && getCurrentUser()) {
          clearCurrentUser();
          window.location.href = '/login.html?redirect=' + encodeURIComponent(window.location.pathname);
        }
        return { data: null, error: { message: err.message || 'Permintaan ditolak', code: err.code || String(resp.status) }, count: null };
      }
      let data = out.data || [];
      const wantsRows = this.q.op === 'select' || this.q.returning;
      if (this._mode) {
        if (data.length > 1) return { data: null, error: { message: 'Lebih dari satu baris ditemukan', code: 'PGRST116' }, count: null };
        if (data.length === 0) return this._mode === 'single'
          ? { data: null, error: { message: 'Data tidak ditemukan', code: 'PGRST116' }, count: null }
          : { data: null, error: null, count: out.count };
        data = data[0];
      } else if (!wantsRows) {
        data = null;
      }
      return { data, error: null, count: out.count == null ? null : out.count };
    }
    then(res, rej) { return this._run().then(res, rej); }
  }
  return {
    from: (table) => new QB(table),
    storage: createStorageShim(rawClient),
    auth: rawClient ? rawClient.auth : undefined
  };
}

/**
 * Storage lewat server (Fase 2b): unggah memakai URL bertanda tangan dari /api/storage, lalu isi file
 * diverifikasi server (magic bytes/ukuran/SVG). Hapus & daftar juga lewat server. Anon key tidak lagi
 * dipakai untuk mengubah Storage. Antarmuka sama dengan supabase-js sehingga pemanggil tidak berubah.
 */
function createStorageShim(raw) {
  if (!raw || !raw.storage) return undefined;
  const BUCKET = 'wedding-media';
  const call = async (body) => {
    let resp, out;
    try {
      resp = await fetch('/api/storage', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
      });
      out = await resp.json().catch(() => ({}));
    } catch (e) {
      return { ok: false, error: { message: 'Koneksi ke server gagal', statusCode: 'NETWORK' } };
    }
    if (!resp.ok) return { ok: false, error: { message: (out && out.error) || 'Permintaan ditolak', statusCode: String(resp.status) } };
    return { ok: true, out };
  };
  const wrongBucket = { data: null, error: { message: 'Bucket tidak diizinkan', statusCode: '403' } };
  return {
    from(bucket) {
      const orig = raw.storage.from(bucket);
      return {
        async upload(path, file, opts = {}) {
          if (bucket !== BUCKET) return wrongBucket;
          const contentType = String(opts.contentType || (file && file.type) || '');
          const upsert = opts.upsert !== false;
          const s = await call({ action: 'sign-upload', path, contentType, size: file && file.size, upsert });
          if (!s.ok) return { data: null, error: s.error };
          const up = await orig.uploadToSignedUrl(s.out.path, s.out.token, file, { contentType, upsert, cacheControl: opts.cacheControl });
          if (up && up.error) return { data: null, error: up.error };
          const v = await call({ action: 'verify', path });
          if (!v.ok) return { data: null, error: v.error };
          return { data: { path, fullPath: `${bucket}/${path}` }, error: null };
        },
        async remove(paths) {
          if (bucket !== BUCKET) return wrongBucket;
          const r = await call({ action: 'remove', paths });
          return r.ok ? { data: (paths || []).map((name) => ({ name })), error: null } : { data: null, error: r.error };
        },
        async list(prefix = '', opts = {}) {
          if (bucket !== BUCKET) return wrongBucket;
          const r = await call({ action: 'list', prefix, limit: opts.limit, offset: opts.offset, sortBy: opts.sortBy });
          return r.ok ? { data: r.out.data, error: null } : { data: null, error: r.error };
        },
        getPublicUrl: (p) => orig.getPublicUrl(p)
      };
    }
  };
}

let supabaseRawClient = null;
let supabaseClient = null;
if (window.supabase && typeof window.supabase.createClient === 'function') {
  supabaseRawClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}
supabaseClient = createDataClient(supabaseRawClient);
if (!supabaseRawClient) {
  console.warn('Supabase JS SDK v2 belum dimuat; fitur Storage tidak tersedia.');
}

// Escape HTML global (halaman yang mendefinisikan escapeHtml sendiri tetap memakai versinya).
if (typeof window.escapeHtml !== 'function') {
  window.escapeHtml = function (str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  };
}

// 2. Kunci LocalStorage
const STORAGE_KEYS = {
  USER: 'platform_nikah_user',
  TOKEN: 'platform_nikah_token',
  WEDDING: 'platform_nikah_wedding'
};

// 3. Helper Manajemen Session
// Sesi login disimpan di perangkat dan berlaku 30 hari sejak login terakhir.
// Kata sandi TIDAK pernah disimpan; hanya data profil dan email terakhir untuk mengisi otomatis form login.
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const LAST_EMAIL_KEY = 'platform_nikah_last_email';

function getCurrentUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USER);
    if (!raw) return null;
    const user = JSON.parse(raw);
    if (!user || typeof user !== 'object') return null;
    if (user._savedAt) {
      if (Date.now() - user._savedAt > SESSION_MAX_AGE_MS) {
        clearCurrentUser();
        return null;
      }
    } else {
      // Sesi lama (sebelum ada masa berlaku): beri cap waktu agar tidak langsung keluar
      user._savedAt = Date.now();
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
    }
    return user;
  } catch (e) {
    console.error('Gagal membaca data user dari localStorage:', e);
    return null;
  }
}

function setCurrentUser(userData) {
  try {
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify({ ...userData, _savedAt: Date.now() }));
  } catch (e) {
    console.error('Gagal menyimpan data user ke localStorage:', e);
  }
}

function getRememberedEmail() {
  try { return localStorage.getItem(LAST_EMAIL_KEY) || ''; } catch (e) { return ''; }
}

function setRememberedEmail(email) {
  try { localStorage.setItem(LAST_EMAIL_KEY, email); } catch (e) {}
}

/**
 * Tujuan setelah login / saat sudah login. Parameter ?redirect hanya dipakai jika
 * berupa path internal dan sesuai peran (admin hanya boleh ke /admin/).
 */
function getPostLoginUrl(user) {
  const home = user && user.role === 'admin' ? '/admin/tokens.html' : '/dashboard/index.html';
  try {
    const target = new URLSearchParams(window.location.search).get('redirect');
    if (!target || target[0] !== '/' || target[1] === '/' || target[1] === '\\') return home;
    if (target.startsWith('/login.html') || target.startsWith('/register.html')) return home;
    const isAdminPath = target.startsWith('/admin');
    if (isAdminPath !== (user && user.role === 'admin')) return home;
    return target;
  } catch (e) {
    return home;
  }
}

function clearCurrentUser() {
  localStorage.removeItem(STORAGE_KEYS.USER);
  localStorage.removeItem(STORAGE_KEYS.TOKEN);
  localStorage.removeItem(STORAGE_KEYS.WEDDING);
}

function logout() {
  try { fetch('/api/auth', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }), keepalive: true }); } catch (e) {}
  clearCurrentUser();
  showToast('Berhasil keluar dari akun', 'info');
  setTimeout(() => {
    window.location.href = '/login.html';
  }, 600);
}

/**
 * Route Guard untuk proteksi halaman
 * @param {string|null} requiredRole - 'admin' | 'user' | null (asal login)
 */
function requireAuth(requiredRole = null) {
  const user = getCurrentUser();
  if (!user) {
    window.location.href = `/login.html?redirect=${encodeURIComponent(window.location.pathname)}`;
    return null;
  }

  if (requiredRole && user.role !== requiredRole) {
    if (user.role === 'admin') {
      window.location.href = '/admin/tokens.html';
    } else {
      window.location.href = '/dashboard/index.html';
    }
    return null;
  }

  verifyServerSession(requiredRole);
  return user;
}

/**
 * Verifikasi sesi ke server (cookie HttpOnly). Peran di localStorage hanya untuk tampilan;
 * bila server menolak (401/403), sesi lokal dihapus. Respons non-401 (mis. 404 saat dev statis) diabaikan.
 */
function verifyServerSession(requiredRole) {
  if (window.__sessionChecked) return;
  window.__sessionChecked = true;
  fetch('/api/auth', { credentials: 'same-origin', cache: 'no-store' }).then(async (r) => {
    if (r.status === 401) {
      clearCurrentUser();
      window.location.href = `/login.html?redirect=${encodeURIComponent(window.location.pathname)}`;
      return;
    }
    if (!r.ok) return;
    const out = await r.json().catch(() => null);
    if (!out || !out.user) return;
    if (requiredRole && out.user.role !== requiredRole) {
      const local = getCurrentUser();
      if (local) { local.role = out.user.role; setCurrentUser(local); }
      window.location.href = out.user.role === 'admin' ? '/admin/tokens.html' : '/dashboard/index.html';
    }
  }).catch(() => {});
}

// 4. Sistem Notifikasi Toast Modern
function ensureToastContainer() {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  return container;
}

/**
 * Tampilkan notifikasi toast
 * @param {string} message - Pesan notifikasi
 * @param {'success'|'error'|'warning'|'info'} type - Tipe toast
 * @param {number} duration - Durasi muncul dalam ms
 */
function showToast(message, type = 'info', duration = 3500) {
  const container = ensureToastContainer();
  const toast = document.createElement('div');

  const icons = {
    success: `<svg class="w-5 h-5 text-emerald-500 mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>`,
    error: `<svg class="w-5 h-5 text-rose-500 mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>`,
    warning: `<svg class="w-5 h-5 text-amber-500 mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>`,
    info: `<svg class="w-5 h-5 text-sky-500 mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>`
  };

  const borderColors = {
    success: 'border-emerald-200 bg-white/95 text-slate-800',
    error: 'border-rose-200 bg-white/95 text-slate-800',
    warning: 'border-amber-200 bg-white/95 text-slate-800',
    info: 'border-sky-200 bg-white/95 text-slate-800'
  };

  toast.className = `toast border ${borderColors[type] || borderColors.info}`;
  toast.innerHTML = `
    ${icons[type] || icons.info}
    <div class="flex-1 text-sm font-medium leading-relaxed">${String(message == null ? '' : message).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</div>
    <button class="ml-2 text-slate-400 hover:text-slate-600 focus:outline-none" onclick="this.parentElement.remove()">
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
    </button>
  `;

  container.appendChild(toast);

  // Trigger animation
  requestAnimationFrame(() => {
    toast.classList.add('show');
  });

  setTimeout(() => {
    toast.classList.remove('show');
    toast.classList.add('hide');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// 5. Utility Formatting
function formatRupiah(number) {
  if (number === null || number === undefined || isNaN(number)) return 'Rp 0';
  return 'Rp ' + Number(number).toLocaleString('id-ID');
}

function formatDateIndo(dateStr) {
  if (!dateStr) return '-';
  try {
    const date = new Date(dateStr);
    return date.toLocaleDateString('id-ID', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  } catch (e) {
    return dateStr;
  }
}

function getDaysUntil(targetDateStr) {
  if (!targetDateStr) return { days: 0, isPast: false, text: '-' };
  const target = new Date(targetDateStr);
  const now = new Date();
  
  // Normalisasi ke jam 00:00:00
  target.setHours(0, 0, 0, 0);
  now.setHours(0, 0, 0, 0);
  
  const diffTime = target.getTime() - now.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays > 0) {
    return { days: diffDays, isPast: false, text: `${diffDays} Hari Lagi` };
  } else if (diffDays === 0) {
    return { days: 0, isPast: false, text: 'Hari Ini (D-Day)!' };
  } else {
    return { days: Math.abs(diffDays), isPast: true, text: `${Math.abs(diffDays)} Hari Lalu` };
  }
}

/**
 * Hitung Mundur Real-Time Detik demi Detik (Target Pukul 08:00:00 waktu setempat)
 */
function parseTargetDateTime(targetDateStr, timeStr = '08:00:00') {
  if (!targetDateStr) return null;
  let datePart = targetDateStr;
  if (targetDateStr.includes('T')) {
    datePart = targetDateStr.split('T')[0];
  }
  const cleanTime = (timeStr || '08:00:00').length === 5 ? `${timeStr}:00` : (timeStr || '08:00:00');
  const [hours, minutes, seconds] = cleanTime.split(':').map(Number);
  const [year, month, day] = datePart.split('-').map(Number);
  return new Date(year, month - 1, day, hours || 8, minutes || 0, seconds || 0);
}

function getCountdownDetailed(targetDateStr, timeStr = '08:00:00') {
  const target = parseTargetDateTime(targetDateStr, timeStr);
  if (!target || isNaN(target.getTime())) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: false, text: '-', fullText: '-' };
  }
  const now = new Date();
  const diff = target.getTime() - now.getTime();

  if (diff <= 0) {
    const absDiff = Math.abs(diff);
    const days = Math.floor(absDiff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((absDiff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((absDiff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((absDiff % (1000 * 60)) / 1000);
    return {
      days,
      hours,
      minutes,
      seconds,
      isPast: true,
      text: `${days} Hari Lalu`,
      fullText: `${days} Hari ${hours} Jam ${minutes} Menit ${seconds} Detik Lalu`
    };
  }

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);

  const res = {
    days,
    hours,
    minutes,
    seconds,
    isPast: false,
    text: `${days} Hari Lagi`,
    fullText: `${days} Hari ${hours} Jam ${minutes} Menit ${seconds} Detik`
  };
  // Custom toString to prevent [object Object] if directly coerced or rendered as text
  res.toString = function() {
    return this.isPast ? 'Acara Selesai' : `${this.days}h ${this.hours}j ${this.minutes}m ${this.seconds}d`;
  };
  return res;
}

function startLiveCountdown(targetDateStr, callback, timeStr = '08:00:00') {
  const tick = () => {
    const data = getCountdownDetailed(targetDateStr, timeStr);
    if (typeof callback === 'function') callback(data);
  };
  tick();
  return setInterval(tick, 1000);
}

// 6. Helper Storage Cleanup & Storage Usage Calculation
function extractStoragePathFromUrl(fileUrl, bucket = 'wedding-media') {
  if (!fileUrl || typeof fileUrl !== 'string') return null;
  const trimmed = fileUrl.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.startsWith('/')) {
    return null;
  }
  const markers = [
    `/storage/v1/object/public/${bucket}/`,
    `/storage/v1/object/sign/${bucket}/`,
    `/storage/v1/object/authenticated/${bucket}/`
  ];
  for (const marker of markers) {
    const idx = trimmed.indexOf(marker);
    if (idx !== -1) {
      let rel = trimmed.slice(idx + marker.length);
      const qIdx = rel.indexOf('?');
      if (qIdx !== -1) rel = rel.slice(0, qIdx);
      const hIdx = rel.indexOf('#');
      if (hIdx !== -1) rel = rel.slice(0, hIdx);
      try {
        rel = decodeURIComponent(rel);
      } catch (e) {}
      return rel.replace(/^\/+/, '') || null;
    }
  }
  return null;
}

/**
 * Hapus file lama di Supabase Storage dengan perlindungan ketat:
 * - scope 'user' : HANYA boleh menghapus file milik user di folder `users/{userId}/...`
 *                  TIDAK PERNAH menghapus file master template (`templates/...`, `admin/...`, `/assets/...`).
 * - scope 'admin': Boleh menghapus file di `templates/...` atau `admin/...` (serta `users/...` jika `allowUserFolder: true`).
 */
async function deleteStorageFileSafe(fileUrl, options = {}) {
  const bucket = options.bucket || 'wedding-media';
  const scope = options.scope === 'admin' ? 'admin' : 'user';
  const path = extractStoragePathFromUrl(fileUrl, bucket);
  if (!path) return { skipped: true, reason: 'not-storage-url' };

  if (scope === 'user') {
    if (!path.startsWith('users/')) {
      return { skipped: true, reason: 'protected-master-or-default' };
    }
    if (options.userId && !path.startsWith(`users/${options.userId}/`)) {
      return { skipped: true, reason: 'foreign-user-file' };
    }
  } else {
    const isAdminOwned = path.startsWith('templates/') || path.startsWith('admin/');
    const isAllowedUser = Boolean(options.allowUserFolder) && path.startsWith('users/');
    if (!isAdminOwned && !isAllowedUser) {
      return { skipped: true, reason: 'protected-path' };
    }
  }

  try {
    const client = window.supabaseClient;
    if (!client || !client.storage) return { skipped: true, reason: 'no-client' };
    const { error } = await client.storage.from(bucket).remove([path]);
    if (error) {
      console.warn('Storage delete notice:', path, error.message);
      return { deleted: false, path, error };
    }
    return { deleted: true, path };
  } catch (err) {
    console.warn('Storage delete exception:', path, err);
    return { deleted: false, path, error: err };
  }
}

async function listStorageFolderRecursive(prefix, bucket = 'wedding-media') {
  const client = window.supabaseClient;
  if (!client || !client.storage) return { files: [], totalBytes: 0 };

  const files = [];
  let totalBytes = 0;

  async function walk(currentPrefix) {
    let offset = 0;
    const limit = 1000;
    while (true) {
      const { data, error } = await client.storage.from(bucket).list(currentPrefix, {
        limit,
        offset,
        sortBy: { column: 'name', order: 'asc' }
      });
      if (error || !Array.isArray(data) || data.length === 0) break;

      for (const item of data) {
        if (!item || !item.name || item.name === '.emptyFolderPlaceholder') continue;
        const fullPath = currentPrefix ? `${currentPrefix}/${item.name}` : item.name;
        if (item.id === null) {
          await walk(fullPath);
        } else {
          const size = Number(item.metadata?.size || item.size || 0);
          totalBytes += Number.isFinite(size) ? size : 0;
          files.push({
            path: fullPath,
            name: item.name,
            size,
            mimetype: item.metadata?.mimetype || '',
            created_at: item.created_at || null,
            updated_at: item.updated_at || null
          });
        }
      }

      if (data.length < limit) break;
      offset += limit;
    }
  }

  await walk(String(prefix || '').replace(/^\/+|\/+$/g, ''));
  return { files, totalBytes };
}

async function deleteStorageFolderRecursive(prefix, bucket = 'wedding-media') {
  const client = window.supabaseClient;
  if (!client || !client.storage) return { deletedCount: 0 };
  const { files } = await listStorageFolderRecursive(prefix, bucket);
  if (!files.length) return { deletedCount: 0 };

  let deletedCount = 0;
  const paths = files.map(f => f.path);
  for (let i = 0; i < paths.length; i += 100) {
    const chunk = paths.slice(i, i + 100);
    const { error } = await client.storage.from(bucket).remove(chunk);
    if (!error) deletedCount += chunk.length;
  }
  return { deletedCount };
}

// 7. Helper Handle RLS Error
function checkRlsError(error) {
  if (error && (error.code === '42501' || (error.message && error.message.includes('row-level security')))) {
    showToast(
      'Akses ditolak oleh aturan keamanan. Muat ulang halaman atau login ulang. Jika berlanjut, hubungi admin (jangan menonaktifkan RLS).',
      'error',
      6000
    );
    return true;
  }
  return false;
}

// 8. Helper WhatsApp Admin (konfigurasi terpusat di site_settings.admin_wa)
function normalizeWaNumber(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = '62' + digits.slice(1);
  else if (digits.startsWith('8')) digits = '62' + digits;
  return digits;
}

function buildWaUrl(number, text) {
  const n = normalizeWaNumber(number);
  if (!n) return '';
  return 'https://wa.me/' + n + (text ? '?text=' + encodeURIComponent(text) : '');
}

let _siteSettingsPromise = null;
/** Ambil site_settings (id = 1) sekali per halaman. Mengembalikan objek atau null. */
function getSiteSettings() {
  if (!_siteSettingsPromise) {
    _siteSettingsPromise = (async () => {
      try {
        const client = window.supabaseClient;
        if (!client) return null;
        const { data, error } = await client
          .from('site_settings')
          .select('normal_price, discount_price, admin_wa')
          .eq('id', 1)
          .maybeSingle();
        if (error) { console.warn('Gagal memuat site_settings:', error.message); return null; }
        return data || null;
      } catch (e) {
        console.warn('Gagal memuat site_settings:', e);
        return null;
      }
    })();
  }
  return _siteSettingsPromise;
}

/** Nomor WhatsApp admin (sudah dinormalisasi) atau string kosong bila belum dikonfigurasi. */
async function getAdminWa() {
  const settings = await getSiteSettings();
  return normalizeWaNumber((settings && settings.admin_wa) || ADMIN_WA_FALLBACK);
}

// Ekspor ke window global
window.SUPABASE_URL = SUPABASE_URL;
window.SUPABASE_ANON_KEY = SUPABASE_ANON_KEY;
window.supabaseClient = supabaseClient;
window.getCurrentUser = getCurrentUser;
window.setCurrentUser = setCurrentUser;
window.clearCurrentUser = clearCurrentUser;
window.requireAuth = requireAuth;
window.logout = logout;
window.showToast = showToast;
window.formatRupiah = formatRupiah;
window.formatDateIndo = formatDateIndo;
window.getDaysUntil = getDaysUntil;
window.getCountdownDetailed = getCountdownDetailed;
window.startLiveCountdown = startLiveCountdown;
window.extractStoragePathFromUrl = extractStoragePathFromUrl;
window.deleteStorageFileSafe = deleteStorageFileSafe;
window.listStorageFolderRecursive = listStorageFolderRecursive;
window.deleteStorageFolderRecursive = deleteStorageFolderRecursive;
window.checkRlsError = checkRlsError;
window.PRIMARY_DOMAIN = PRIMARY_DOMAIN;
window.getAppOrigin = getAppOrigin;
window.ADMIN_WA_FALLBACK = ADMIN_WA_FALLBACK;
window.normalizeWaNumber = normalizeWaNumber;
window.buildWaUrl = buildWaUrl;
window.getSiteSettings = getSiteSettings;
window.getAdminWa = getAdminWa;

// 9. Salin ke clipboard dengan cadangan (WebView WhatsApp/Instagram, HTTP, perangkat lama)
function copyToClipboard(text) {
  text = String(text == null ? '' : text);
  function legacy() {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px';
      document.body.appendChild(ta);
      var ok = false;
      try { ta.focus(); ta.select(); ta.setSelectionRange(0, text.length); ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      if (ok) resolve(); else reject(new Error('copy-gagal'));
    });
  }
  if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
    return navigator.clipboard.writeText(text).catch(legacy);
  }
  return legacy();
}
window.copyToClipboard = copyToClipboard;
