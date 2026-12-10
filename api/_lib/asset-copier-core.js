/**
 * api/_lib/asset-copier-core.js — inti server Asset Copier (tidak menjadi endpoint publik:
 * Vercel tidak membuat route untuk folder berawalan "_").
 *
 * Prinsip:
 *  - Supabase SUMBER dibungkus klien READ-ONLY: hanya GET, list, dan sign URL yang diizinkan.
 *    Upload / update / move / delete ke sumber ditolak di level kode sebelum request dikirim.
 *  - Semua kredensial dibaca dari environment variables server; tidak pernah dikirim ke browser.
 *  - Log & antrean disimpan di Supabase TUJUAN (atau ASSET_COPIER_LOG_*), tidak pernah di sumber.
 */
'use strict';

const crypto = require('crypto');

const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const STALE_CLAIM_MS = 3 * 60 * 1000;

/* ---------------------------------------------------------------- konfigurasi */

function cleanUrl(u) { return String(u || '').trim().replace(/\/+$/, ''); }
function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
function hostOf(u) { try { return new URL(u).host.toLowerCase(); } catch (e) { return ''; } }

/*
 * KREDENSIAL SEMENTARA (fallback bila environment variable Vercel kosong).
 * File ini hanya berjalan di server (serverless function), TIDAK dikirim ke browser.
 * PERINGATAN: nilai di sini ikut ter-commit ke GitHub. Pastikan repo PRIVATE,
 * lalu pindahkan ke Vercel Environment Variables dan kosongkan lagi blok ini secepatnya.
 */
const TEMP_CREDENTIALS = {
  ASSET_COPIER_SOURCE_URL: 'https://zjrqjneeyiymazyizlyw.supabase.co',          // https://<project-lama>.supabase.co
  ASSET_COPIER_SOURCE_SERVICE_KEY: 'sb_publishable_95FRogiLuqPP_K0kTuKtew_NBH8l6ZM',  // service role / secret key project lama
  ASSET_COPIER_TARGET_URL: 'https://kxaxnanyemagypsusfed.supabase.co',          // https://<project-baru>.supabase.co
  ASSET_COPIER_TARGET_SERVICE_KEY: 'sb_publishable_4rXsBUg1deg85aeEDP18YA_E0g9n9C5',  // service role / secret key project baru
  ASSET_COPIER_ADMIN_PASSWORD: 'admin@invitra.web.id',      // minimal 12 karakter
  ASSET_COPIER_SESSION_SECRET: 'KxRzNpQvTjWmYhFbLcDsAeUgIoBvXnPkQrZt'       // minimal 32 karakter acak
};

function getConfig() {
  const e = {};
  for (const k of Object.keys(TEMP_CREDENTIALS)) e[k] = process.env[k] || TEMP_CREDENTIALS[k];
  for (const k of ['ASSET_COPIER_LOG_URL', 'ASSET_COPIER_LOG_SERVICE_KEY', 'ASSET_COPIER_TIME_BUDGET_MS', 'ASSET_COPIER_CONCURRENCY', 'ASSET_COPIER_MAX_FILE_MB']) e[k] = process.env[k];
  const source = { name: 'sumber', url: cleanUrl(e.ASSET_COPIER_SOURCE_URL), key: String(e.ASSET_COPIER_SOURCE_SERVICE_KEY || '').trim(), readOnly: true };
  const target = { name: 'tujuan', url: cleanUrl(e.ASSET_COPIER_TARGET_URL), key: String(e.ASSET_COPIER_TARGET_SERVICE_KEY || '').trim(), readOnly: false };
  const log = {
    name: 'log',
    url: cleanUrl(e.ASSET_COPIER_LOG_URL) || target.url,
    key: String(e.ASSET_COPIER_LOG_SERVICE_KEY || '').trim() || target.key,
    readOnly: false
  };
  return {
    source, target, log,
    adminPassword: String(e.ASSET_COPIER_ADMIN_PASSWORD || ''),
    sessionSecret: String(e.ASSET_COPIER_SESSION_SECRET || ''),
    timeBudgetMs: clamp(Number(e.ASSET_COPIER_TIME_BUDGET_MS) || 20000, 4000, 50000),
    concurrency: clamp(Number(e.ASSET_COPIER_CONCURRENCY) || 3, 1, 8),
    maxFileBytes: clamp(Number(e.ASSET_COPIER_MAX_FILE_MB) || 100, 1, 500) * 1024 * 1024
  };
}

/** Daftar masalah konfigurasi. Kosong berarti siap dipakai. */
function configProblems(cfg) {
  const p = [];
  if (!cfg.source.url || !cfg.source.key) p.push('ASSET_COPIER_SOURCE_URL / ASSET_COPIER_SOURCE_SERVICE_KEY belum diisi.');
  if (!cfg.target.url || !cfg.target.key) p.push('ASSET_COPIER_TARGET_URL / ASSET_COPIER_TARGET_SERVICE_KEY belum diisi.');
  if (cfg.source.url && !hostOf(cfg.source.url)) p.push('ASSET_COPIER_SOURCE_URL bukan URL yang valid.');
  if (cfg.target.url && !hostOf(cfg.target.url)) p.push('ASSET_COPIER_TARGET_URL bukan URL yang valid.');
  for (const [label, conn] of [['SOURCE', cfg.source], ['TARGET', cfg.target]]) {
    if (/^sb_publishable_/.test(conn.key) || isAnonJwt(conn.key)) {
      p.push(`ASSET_COPIER_${label}_SERVICE_KEY berisi publishable/anon key. Gunakan Secret key (sb_secret_...) atau service_role dari Project Settings > API Keys.`);
    }
  }
  if (hostOf(cfg.source.url) && hostOf(cfg.source.url) === hostOf(cfg.target.url)) {
    p.push('Supabase sumber dan tujuan adalah project yang sama. Penyalinan diblokir agar file sumber tidak tertimpa.');
  }
  if (hostOf(cfg.log.url) && hostOf(cfg.log.url) === hostOf(cfg.source.url)) {
    p.push('Log Asset Copier tidak boleh disimpan di Supabase sumber. Kosongkan ASSET_COPIER_LOG_URL atau arahkan ke project lain.');
  }
  return p;
}

function isAnonJwt(key) {
  if (!/^eyJ/.test(key)) return false;
  try { return JSON.parse(Buffer.from(key.split('.')[1], 'base64').toString('utf8')).role === 'anon'; } catch (e) { return false; }
}

function authProblems(cfg) {
  const p = [];
  if (cfg.adminPassword.length < 12) p.push('ASSET_COPIER_ADMIN_PASSWORD minimal 12 karakter.');
  if (cfg.sessionSecret.length < 32) p.push('ASSET_COPIER_SESSION_SECRET minimal 32 karakter acak.');
  return p;
}

function keyHint(key) {
  if (!key) return '';
  const head = key.startsWith('sb_secret_') ? 'sb_secret_' : key.startsWith('eyJ') ? 'JWT ' : key.slice(0, 4);
  return `${head}…${key.slice(-4)}`;
}

/* ---------------------------------------------------------------- autentikasi */

function b64url(buf) { return Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); }
function fromB64url(s) { return Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64'); }
function hmac(secret, data) { return b64url(crypto.createHmac('sha256', secret).update(data).digest()); }
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function checkPassword(cfg, input) {
  return cfg.adminPassword.length >= 12 && safeEqual(input || '', cfg.adminPassword);
}

function signSession(cfg, sub) {
  const exp = Date.now() + SESSION_TTL_MS;
  const payload = b64url(JSON.stringify({ sub: String(sub || 'admin').slice(0, 120), exp, n: crypto.randomBytes(8).toString('hex') }));
  return { token: `${payload}.${hmac(cfg.sessionSecret, payload)}`, expiresAt: exp };
}

function verifySession(cfg, header) {
  const m = /^Bearer\s+([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(String(header || ''));
  if (!m || cfg.sessionSecret.length < 32) return null;
  if (!safeEqual(hmac(cfg.sessionSecret, m[1]), m[2])) return null;
  try {
    const data = JSON.parse(fromB64url(m[1]).toString('utf8'));
    if (!data || typeof data.exp !== 'number' || data.exp < Date.now()) return null;
    return data;
  } catch (e) { return null; }
}

/* ---------------------------------------------------------------- HTTP ke Supabase */

function encPath(p) { return String(p).split('/').map(encodeURIComponent).join('/'); }

function errMessage(data, status) {
  if (data && typeof data === 'object') return data.message || data.error_description || data.msg || data.error || `HTTP ${status}`;
  if (typeof data === 'string' && data.trim()) return data.trim().slice(0, 300);
  return `HTTP ${status}`;
}

// Satu-satunya pintu keluar request. Untuk koneksi read-only (sumber) hanya pola baca yang lolos.
const READ_ONLY_POST = /^\/storage\/v1\/object\/(list|sign)\//;
function assertAllowed(conn, method, path) {
  if (!conn.readOnly) return;
  const ok = method === 'GET' || method === 'HEAD' || (method === 'POST' && READ_ONLY_POST.test(path));
  if (!ok) throw new Error(`Diblokir: operasi ${method} ${path.split('?')[0]} ke Supabase sumber tidak diizinkan (mode read-only).`);
}

async function request(conn, path, opts = {}) {
  const method = opts.method || 'GET';
  assertAllowed(conn, method, path);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeout || 30000);
  try {
    const r = await fetch(conn.url + path, {
      method,
      headers: { apikey: conn.key, Authorization: `Bearer ${conn.key}`, ...(opts.headers || {}) },
      body: opts.body,
      signal: ctrl.signal
    });
    if (opts.binary) {
      const buf = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
      if (!r.ok) {
        const t = await r.text().catch(() => '');
        let d = t; try { d = JSON.parse(t); } catch (e) {}
        throw Object.assign(new Error(errMessage(d, r.status)), { status: r.status });
      }
      return { buf, headers: r.headers };
    }
    const text = await r.text();
    let data = null;
    if (text) { try { data = JSON.parse(text); } catch (e) { data = text; } }
    if (!r.ok) throw Object.assign(new Error(errMessage(data, r.status)), { status: r.status, data });
    return { data, headers: r.headers };
  } catch (e) {
    if (e.name === 'AbortError') throw new Error(`Waktu habis menghubungi Supabase ${conn.name}.`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

function isNotFound(err) {
  return err && (err.status === 404 || /not.?found/i.test(err.message || ''));
}

/* ---------------------------------------------------------------- Storage */

async function listBuckets(conn) {
  const { data } = await request(conn, '/storage/v1/bucket');
  return (Array.isArray(data) ? data : []).map(b => ({
    id: b.id, name: b.name, public: !!b.public,
    file_size_limit: b.file_size_limit ?? null,
    allowed_mime_types: b.allowed_mime_types ?? null,
    created_at: b.created_at || null
  }));
}

async function getBucket(conn, id) {
  try {
    const { data } = await request(conn, `/storage/v1/bucket/${encodeURIComponent(id)}`);
    return data || null;
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
}

async function createBucket(conn, id, opts = {}) {
  const body = { id, name: id, public: !!opts.public };
  if (opts.file_size_limit) body.file_size_limit = opts.file_size_limit;
  if (Array.isArray(opts.allowed_mime_types) && opts.allowed_mime_types.length) body.allowed_mime_types = opts.allowed_mime_types;
  try {
    await request(conn, '/storage/v1/bucket', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch (e) {
    if (e.status === 409 || /already exists|duplicate/i.test(e.message)) return;
    throw e;
  }
}

async function listFolder(conn, bucket, prefix, offset = 0, limit = 1000, search) {
  const body = { prefix: prefix || '', limit, offset, sortBy: { column: 'name', order: 'asc' } };
  if (search) body.search = search;
  const { data } = await request(conn, `/storage/v1/object/list/${encodeURIComponent(bucket)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  return Array.isArray(data) ? data : [];
}

/** Cari satu objek berdasarkan path persis. Mengembalikan baris list (berisi metadata) atau null. */
async function findObject(conn, bucket, path) {
  const idx = path.lastIndexOf('/');
  const parent = idx === -1 ? '' : path.slice(0, idx);
  const name = idx === -1 ? path : path.slice(idx + 1);
  let offset = 0;
  // search = pencocokan awalan nama; diulang bila ada lebih dari 100 nama berawalan sama
  for (let guard = 0; guard < 20; guard++) {
    const rows = await listFolder(conn, bucket, parent, offset, 100, name);
    const hit = rows.find(r => r && r.name === name && r.id !== null);
    if (hit) return hit;
    if (rows.length < 100) return null;
    offset += 100;
  }
  return null;
}

async function download(conn, bucket, path, timeout = 45000) {
  return request(conn, `/storage/v1/object/${encodeURIComponent(bucket)}/${encPath(path)}`, { binary: true, timeout });
}

async function signUrls(conn, bucket, paths, expiresIn = 600) {
  const { data } = await request(conn, `/storage/v1/object/sign/${encodeURIComponent(bucket)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn, paths })
  });
  const out = {};
  for (const row of Array.isArray(data) ? data : []) {
    if (row && row.path && row.signedURL && !row.error) out[row.path] = `${conn.url}/storage/v1${row.signedURL}`;
  }
  return out;
}

async function upload(conn, bucket, path, buf, opts = {}) {
  if (conn.readOnly) throw new Error('Diblokir: upload ke Supabase sumber tidak diizinkan.');
  const headers = {
    'Content-Type': opts.contentType || 'application/octet-stream',
    'cache-control': opts.cacheControl || 'max-age=3600',
    'x-upsert': opts.upsert ? 'true' : 'false'
  };
  if (opts.metadata && Object.keys(opts.metadata).length) {
    headers['x-metadata'] = Buffer.from(JSON.stringify(opts.metadata)).toString('base64');
  }
  return request(conn, `/storage/v1/object/${encodeURIComponent(bucket)}/${encPath(path)}`, {
    method: 'POST', headers, body: buf, timeout: 60000
  });
}

/* ---------------------------------------------------------------- PostgREST (log) */

async function rest(conn, path, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  const res = await request(conn, `/rest/v1/${path}`, { method: opts.method || 'GET', headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
  return res;
}

/* ---------------------------------------------------------------- validasi input */

const BUCKET_RE = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,99}$/;
function validBucket(b) { return typeof b === 'string' && BUCKET_RE.test(b); }
function validPath(p) {
  if (typeof p !== 'string' || !p || p.length > 1024) return false;
  if (p.startsWith('/') || /[\u0000-\u001f\u007f]/.test(p)) return false;
  return !p.split('/').some(seg => seg === '' || seg === '.' || seg === '..');
}
function validPrefix(p) { return p === '' || validPath(p); }

module.exports = {
  SESSION_TTL_MS, STALE_CLAIM_MS,
  getConfig, configProblems, authProblems, hostOf, keyHint,
  checkPassword, signSession, verifySession,
  request, isNotFound,
  listBuckets, getBucket, createBucket, listFolder, findObject, download, signUrls, upload,
  rest, validBucket, validPath, validPrefix
};
