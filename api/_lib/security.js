'use strict';
/**
 * Helper keamanan bersama untuk fungsi serverless Timmy Studio.
 * Tanpa dependensi selain bawaan Node (bcryptjs hanya dipakai di api/auth.js).
 */
const crypto = require('crypto');

const COOKIE_NAME = 'inv_sid';
const SESSION_TTL_S = 7 * 24 * 3600; // 7 hari (sebelumnya 30 hari di localStorage)

const env = (k) => String(process.env[k] || '').trim();

function secret() {
  const s = env('SESSION_SECRET');
  if (s.length < 32) throw new Error('SESSION_SECRET belum dikonfigurasi (min. 32 karakter).');
  return s;
}

/* ---------- Token sesi bertanda tangan HMAC ---------- */
function signSession(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySession(token) {
  if (typeof token !== 'string' || token.length > 2048) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!p || typeof p.uid !== 'string' || typeof p.exp !== 'number' || p.exp < Date.now() / 1000) return null;
    return p;
  } catch (e) { return null; }
}

/** Penanda versi kata sandi: sesi lama otomatis tak berlaku saat kata sandi diganti. */
const pwVersion = (hash) => crypto.createHash('sha256').update(String(hash || '')).digest('hex').slice(0, 16);

/* ---------- Cookie ---------- */
function parseCookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
/** Atribut Secure hanya bila koneksi memang HTTPS. Di http (localhost/IP LAN/vercel dev) peramban
 *  menolak cookie Secure, sehingga login "berhasil" lalu sesi langsung hilang (logout otomatis). */
function isHttps(req) {
  if (!req) return process.env.NODE_ENV !== 'development';
  const proto = String((req.headers && req.headers['x-forwarded-proto']) || '').split(',')[0].trim().toLowerCase();
  if (proto) return proto === 'https';
  if (req.socket && req.socket.encrypted) return true;
  const host = String((req.headers && req.headers.host) || '');
  return !/^(localhost|127\.0\.0\.1|\[::1\]|(10|192\.168)\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
}
function cookieAttrs(maxAge, req) {
  const secure = isHttps(req) ? '; Secure' : '';
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
function setSessionCookie(res, user) {
  const now = Math.floor(Date.now() / 1000);
  const token = signSession({ uid: String(user.id), pv: pwVersion(user.password_hash), iat: now, exp: now + SESSION_TTL_S });
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${token}; ${cookieAttrs(SESSION_TTL_S, res.req)}`);
}
function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; ${cookieAttrs(0, res.req)}`);
}

/* ---------- Supabase REST (server-side, service role) ---------- */
function sbConf() {
  const url = env('SUPABASE_URL').replace(/\/+$/, '');
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi.');
  return { url, key };
}
async function sb(method, path, body, prefer) {
  const { url, key } = sbConf();
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  if (prefer) headers.Prefer = prefer;
  const r = await fetch(`${url}/rest/v1/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) { /* abaikan */ }
  return { ok: r.ok, status: r.status, data, headers: r.headers };
}
const q = (v) => encodeURIComponent(String(v)); // untuk nilai filter PostgREST

/** Pengguna dari cookie sesi. Peran SELALU dibaca ulang dari database, bukan dari token. */
async function getSessionUser(req) {
  const raw = parseCookies(req)[COOKIE_NAME];
  const p = verifySession(raw);
  if (!p) { if (raw) console.error('session: token tidak valid (SESSION_SECRET berubah/rusak?)'); return null; }
  const r = await sb('GET', `users?id=eq.${q(p.uid)}&select=id,name,email,role,wedding_date,password_hash&limit=1`);
  const u = r.ok && Array.isArray(r.data) ? r.data[0] : null;
  if (!r.ok) console.error('session: gagal membaca users, status', r.status);
  if (!u || pwVersion(u.password_hash) !== p.pv) return null;
  return u;
}

/* ---------- Rate limit (best-effort, per instance serverless) ---------- */
const buckets = new Map();
function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const arr = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  const blocked = arr.length >= limit;
  if (!blocked) arr.push(now);
  buckets.set(key, arr);
  if (buckets.size > 10000) for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
  return blocked;
}
function rateLimitPeek(key, limit, windowMs) {
  const now = Date.now();
  return (buckets.get(key) || []).filter((t) => now - t < windowMs).length >= limit;
}
function rateLimitReset(key) { buckets.delete(key); }

/* ---------- Rate limit PERSISTEN (lintas instance, via Postgres: supabase/security-phase3.sql) ----------
 * Fungsi rl_hit / rl_peek / rl_reset dijalankan dengan service_role. Bila belum dipasang atau DB gagal,
 * otomatis jatuh ke pembatas memori di atas (best-effort) dan satu peringatan dicatat di log. */
let rlWarned = false;
const rlKey = (k) => crypto.createHash('sha256').update(String(k)).digest('hex').slice(0, 40); // tanpa email/IP mentah di DB
async function rlCall(fn, args) {
  try {
    const r = await module.exports.sb('POST', `rpc/${fn}`, args);
    if (r && r.ok && typeof r.data === 'boolean') return r.data;
    if (!rlWarned) { rlWarned = true; console.error(`rate-limit: RPC ${fn} belum tersedia (jalankan supabase/security-phase3.sql); memakai pembatas memori.`); }
  } catch (e) {
    if (!rlWarned) { rlWarned = true; console.error('rate-limit: DB tidak terjangkau; memakai pembatas memori.'); }
  }
  return null;
}
/** true = DIBLOKIR. Menghitung satu percobaan. */
async function rateLimitP(key, limit, windowMs) {
  const v = await rlCall('rl_hit', { p_key: rlKey(key), p_limit: limit, p_window_s: Math.ceil(windowMs / 1000) });
  return v === null ? rateLimit(key, limit, windowMs) : v;
}
/** true = sudah di batas (tanpa menambah hitungan). */
async function rateLimitPeekP(key, limit, windowMs) {
  const v = await rlCall('rl_peek', { p_key: rlKey(key), p_limit: limit, p_window_s: Math.ceil(windowMs / 1000) });
  return v === null ? rateLimitPeek(key, limit, windowMs) : v;
}
async function rateLimitResetP(key) {
  await rlCall('rl_reset', { p_key: rlKey(key) });
  rateLimitReset(key);
}

/** Netralkan tanda kurung sudut pada teks yang diisi pihak luar (nama tamu/pengguna, ucapan) sebagai
 *  lapis kedua di atas escaping di klien. "<3" menjadi "＜3" (tetap terbaca). */
const noTags = (v) => String(v == null ? '' : v).replace(/</g, '\uFF1C').replace(/>/g, '\uFF1E');

const clientIp = (req) => {
  const h = req.headers || {};
  const vf = h['x-vercel-forwarded-for']; // diisi Vercel; tidak bisa dipalsukan klien
  if (typeof vf === 'string' && vf.trim()) return vf.split(',')[0].trim();
  const xf = h['x-forwarded-for'];
  return (typeof xf === 'string' ? xf.split(',')[0].trim() : '') || (req.socket && req.socket.remoteAddress) || 'unknown';
};

/* ---------- CSRF / Origin ---------- */
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return req.headers['sec-fetch-site'] !== 'cross-site';
  try {
    const o = new URL(origin);
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    return o.host === host;
  } catch (e) { return false; }
}

function send(res, status, obj) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(status).json(obj);
}

async function readJson(req, max = 20000) {
  if (req.body && typeof req.body === 'object') {
    if (JSON.stringify(req.body).length > max) return null;
    return req.body;
  }
  return new Promise((resolve) => {
    let raw = '', over = false;
    req.on('data', (c) => { raw += c; if (raw.length > max) { over = true; req.destroy(); } });
    req.on('end', () => { if (over) return resolve(null); try { resolve(JSON.parse(raw || '{}')); } catch (e) { resolve(null); } });
    req.on('error', () => resolve(null));
  });
}

const safeEqual = (a, b) => {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
};

module.exports = {
  env, sb, q, getSessionUser, setSessionCookie, clearSessionCookie, rateLimit, rateLimitPeek, rateLimitReset,
  rateLimitP, rateLimitPeekP, rateLimitResetP, noTags,
  clientIp, sameOrigin, send, readJson, safeEqual, pwVersion
};
