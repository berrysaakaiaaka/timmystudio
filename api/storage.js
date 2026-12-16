'use strict';
/**
 * api/storage.js — satu-satunya jalur tulis/hapus/daftar bucket `wedding-media` (Fase 2b).
 * Browser TIDAK lagi memakai anon key untuk mengubah Storage; semua lewat sini dengan sesi server.
 *
 * POST { action: 'sign-upload', path, contentType, size, upsert }  -> { token, path }
 *        URL unggah bertanda tangan untuk SATU path (path dipaksa sesuai peran; ekstensi/MIME/ukuran dibatasi).
 * POST { action: 'verify', path }                                  -> { ok:true } | 422 (file dihapus bila isinya tidak sesuai)
 *        Memeriksa magic bytes + ukuran nyata + isi SVG. Klien (config.js) memanggilnya otomatis setelah unggah.
 * POST { action: 'remove', paths: [...] }                          -> { removed }
 * POST { action: 'list', prefix, limit, offset }                   -> { data }
 *
 * Aturan path:  user  -> users/{id-sesi}/...   |   admin -> templates/..., admin/..., users/...
 */
const S = require('./_lib/security');

const BUCKET = 'wedding-media';
const SEG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;
const MB = 1024 * 1024;

// ekstensi -> { mime yang diizinkan, ukuran maksimum }
const TYPES = {
  jpg:  { mime: ['image/jpeg'], max: 10 * MB },
  jpeg: { mime: ['image/jpeg'], max: 10 * MB },
  png:  { mime: ['image/png'], max: 10 * MB },
  webp: { mime: ['image/webp'], max: 10 * MB },
  gif:  { mime: ['image/gif'], max: 10 * MB },
  svg:  { mime: ['image/svg+xml'], max: 512 * 1024 },
  mp3:  { mime: ['audio/mpeg', 'audio/mp3'], max: 20 * MB },
  m4a:  { mime: ['audio/mp4', 'audio/x-m4a', 'audio/aac'], max: 20 * MB },
  ogg:  { mime: ['audio/ogg'], max: 20 * MB },
  wav:  { mime: ['audio/wav', 'audio/x-wav'], max: 20 * MB },
  mp4:  { mime: ['video/mp4'], max: 50 * MB },
  webm: { mime: ['video/webm'], max: 50 * MB }
};

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };

/** Normalisasi + otorisasi path. Mengembalikan { path, segs, ext }. */
function authPath(me, raw, { needExt = true } = {}) {
  if (typeof raw !== 'string' || raw.length > 400) fail(400, 'Path tidak valid.');
  const segs = raw.split('/');
  if (segs.length < 2 || segs.length > 6 || !segs.every((s) => SEG.test(s) && !s.includes('..'))) fail(400, 'Path tidak valid.');
  const top = segs[0];
  if (me.role === 'admin') {
    if (!['templates', 'admin', 'users'].includes(top)) fail(403, 'Path tidak diizinkan.');
  } else if (!(top === 'users' && segs.length >= 3 && segs[1] === String(me.id))) {
    fail(403, 'Path tidak diizinkan.');
  }
  const m = /\.([A-Za-z0-9]{2,5})$/.exec(segs[segs.length - 1]);
  const ext = m ? m[1].toLowerCase() : '';
  if (needExt && !TYPES[ext]) fail(415, 'Jenis file tidak diizinkan.');
  return { path: segs.join('/'), segs, ext };
}

const enc = (p) => p.split('/').map(encodeURIComponent).join('/');
function conf() {
  const url = S.env('SUPABASE_URL').replace(/\/+$/, ''), key = S.env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('SUPABASE belum dikonfigurasi.');
  return { base: `${url}/storage/v1`, h: { apikey: key, Authorization: `Bearer ${key}` } };
}
async function st(method, path, body, extra = {}) {
  const { base, h } = conf();
  const r = await fetch(`${base}/${path}`, {
    method, headers: { ...h, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...extra },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000)
  });
  return r;
}

/* ---------- verifikasi isi ---------- */
const eq = (b, off, str) => b.length >= off + str.length && b.toString('latin1', off, off + str.length) === str;
function magicOk(ext, b) {
  switch (ext) {
    case 'jpg': case 'jpeg': return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case 'png': return b.length > 8 && b[0] === 0x89 && eq(b, 1, 'PNG\r\n') && b[6] === 0x1a && b[7] === 0x0a;
    case 'webp': return eq(b, 0, 'RIFF') && eq(b, 8, 'WEBP');
    case 'gif': return eq(b, 0, 'GIF87a') || eq(b, 0, 'GIF89a');
    case 'mp3': return eq(b, 0, 'ID3') || (b.length > 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
    case 'm4a': case 'mp4': return eq(b, 4, 'ftyp');
    case 'ogg': return eq(b, 0, 'OggS');
    case 'wav': return eq(b, 0, 'RIFF') && eq(b, 8, 'WAVE');
    case 'webm': return b.length > 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
    case 'svg': return svgOk(b.toString('utf8'));
    default: return false;
  }
}
/** SVG hanya boleh gambar statis: tanpa skrip, handler on*, elemen embed, entity, atau rujukan eksternal. */
function svgOk(t) {
  if (!/<svg[\s>]/i.test(t)) return false;
  if (/<\s*(script|foreignObject|iframe|embed|object|audio|video|animate|set)\b/i.test(t)) return false;
  if (/\son[a-z]+\s*=/i.test(t) || /javascript\s*:/i.test(t) || /<!ENTITY/i.test(t)) return false;
  const refs = t.match(/(?:xlink:)?href\s*=\s*["']([^"']*)["']/gi) || [];
  if (refs.some((x) => { const v = x.replace(/^[^=]+=\s*["']/, '').replace(/["']$/, '').trim(); return v && !v.startsWith('#') && !/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(v); })) return false;
  if (/url\(\s*["']?\s*(?!#)(?!data:image)/i.test(t)) return false;
  return true;
}

async function signUpload(me, b) {
  const { path, ext } = authPath(me, b.path);
  const T = TYPES[ext];
  const size = Number(b.size);
  if (!Number.isFinite(size) || size <= 0 || size > T.max) fail(413, `Ukuran file melebihi batas (${Math.round(T.max / MB * 10) / 10} MB untuk .${ext}).`);
  const ct = String(b.contentType || '').toLowerCase().split(';')[0].trim();
  if (!T.mime.includes(ct)) fail(415, 'Tipe konten tidak sesuai dengan ekstensi file.');
  if (await S.rateLimitP(`up:${me.id}`, 120, 60 * 60e3)) fail(429, 'Terlalu banyak unggahan. Coba lagi nanti.');
  const r = await st('POST', `object/upload/sign/${BUCKET}/${enc(path)}`, {}, { 'x-upsert': b.upsert === false ? 'false' : 'true' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.url) { console.error('storage sign gagal, status', r.status); fail(502, 'Gagal menyiapkan unggahan.'); }
  const token = new URL(j.url, 'https://x.invalid').searchParams.get('token');
  if (!token) fail(502, 'Gagal menyiapkan unggahan.');
  return { token, path };
}

async function verify(me, b) {
  const { path, ext } = authPath(me, b.path);
  const T = TYPES[ext];
  const range = ext === 'svg' ? T.max : 8191;
  const r = await st('GET', `object/${BUCKET}/${enc(path)}`, undefined, { Range: `bytes=0-${range}` });
  if (r.status === 404 || r.status === 400) fail(404, 'File tidak ditemukan.');
  if (!r.ok) { console.error('storage verify baca gagal, status', r.status); fail(502, 'Verifikasi gagal.'); }
  const cr = r.headers.get('content-range');
  const total = cr && cr.includes('/') ? parseInt(cr.split('/')[1], 10) : Number(r.headers.get('content-length'));
  if (!cr && Number.isFinite(total) && total > range + 1) { try { await r.body.cancel(); } catch (e) { /* abaikan */ } }
  const buf = Buffer.from(await r.arrayBuffer()).subarray(0, range + 1);
  const bad = !(Number.isFinite(total) && total > 0 && total <= T.max) || !magicOk(ext, buf);
  if (bad) {
    await st('DELETE', `object/${BUCKET}`, { prefixes: [path] }).catch(() => null);
    console.log(JSON.stringify({ evt: 'storage_rejected', user: me.id, path, ext, size: total, at: new Date().toISOString() }));
    fail(422, 'Isi file tidak sesuai jenis/ukuran yang diizinkan. File dihapus.');
  }
  return { ok: true };
}

async function remove(me, b) {
  if (!Array.isArray(b.paths) || !b.paths.length || b.paths.length > 100) fail(400, 'Daftar path tidak valid.');
  const paths = [...new Set(b.paths.map((p) => authPath(me, p, { needExt: false }).path))];
  if (await S.rateLimitP(`rm:${me.id}`, 300, 60 * 60e3)) fail(429, 'Terlalu banyak permintaan hapus.');
  const r = await st('DELETE', `object/${BUCKET}`, { prefixes: paths });
  if (!r.ok) { console.error('storage remove gagal, status', r.status); fail(502, 'Gagal menghapus file.'); }
  if (me.role === 'admin') console.log(JSON.stringify({ evt: 'storage_remove', admin: me.id, count: paths.length, at: new Date().toISOString() }));
  return { removed: paths.length };
}

async function list(me, b) {
  const prefix = String(b.prefix == null ? '' : b.prefix).replace(/^\/+|\/+$/g, '');
  if (prefix) { const segs = prefix.split('/'); if (!segs.every((s) => SEG.test(s)) || segs.length > 6) fail(400, 'Prefix tidak valid.'); }
  if (me.role !== 'admin') {
    if (!(prefix === `users/${me.id}` || prefix.startsWith(`users/${me.id}/`))) fail(403, 'Akses ditolak.');
  }
  const limit = Math.min(Math.max(parseInt(b.limit, 10) || 100, 1), 1000), offset = Math.max(parseInt(b.offset, 10) || 0, 0);
  const sort = b.sortBy && /^(name|created_at|updated_at)$/.test(String(b.sortBy.column)) ? { column: b.sortBy.column, order: b.sortBy.order === 'desc' ? 'desc' : 'asc' } : { column: 'name', order: 'asc' };
  const r = await st('POST', `object/list/${BUCKET}`, { prefix, limit, offset, sortBy: sort });
  const j = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(j)) fail(502, 'Gagal memuat daftar file.');
  return { data: j };
}

async function handler(req, res) {
  try {
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return S.send(res, 405, { error: 'Method not allowed' }); }
    if (!S.sameOrigin(req)) return S.send(res, 403, { error: 'Permintaan ditolak.' });
    const me = await S.getSessionUser(req);
    if (!me) return S.send(res, 401, { error: 'Sesi berakhir. Silakan login ulang.' });
    const b = await S.readJson(req, 20000);
    if (!b || typeof b !== 'object') return S.send(res, 400, { error: 'Permintaan tidak valid.' });
    let out;
    switch (b.action) {
      case 'sign-upload': out = await signUpload(me, b); break;
      case 'verify': out = await verify(me, b); break;
      case 'remove': out = await remove(me, b); break;
      case 'list': out = await list(me, b); break;
      default: return S.send(res, 400, { error: 'Aksi tidak dikenal.' });
    }
    return S.send(res, 200, out);
  } catch (e) {
    if (e instanceof HttpError) return S.send(res, e.status, { error: e.message });
    console.error('storage error:', e && e.message);
    return S.send(res, 500, { error: 'Terjadi kesalahan server.' });
  }
}
module.exports = handler;
module.exports.__test = { authPath, magicOk, svgOk, TYPES };
