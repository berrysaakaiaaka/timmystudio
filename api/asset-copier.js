'use strict';
// Menyalin aset publik Supabase lama -> Supabase baru. Sumber hanya DIBACA (GET publik).
const crypto = require('crypto');

// ===== ISI KONFIGURASI DI SINI (hanya di file ini, jangan di config.js) =====
const CONFIG = {
  DEST_SUPABASE_URL: 'https://kxaxnanyemagypsusfed.supabase.co',              // https://xxxx.supabase.co  (project BARU)
  DEST_SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_Wrn6Y5LaKZXmBIzQcyKX5w_exiCZ5eh', // sb_secret_... atau service_role project BARU
  COPIER_PASSCODE: ''                 // buat sendiri, minimal 8 karakter
};
// ===========================================================================
const cfg = k => (CONFIG[k] || process.env[k] || '').trim();
const SOURCE = 'https://zjrqjneeyiymazyizlyw.supabase.co'; // sama dengan assets/js/config.js
const BUCKET = 'wedding-media';
const enc = p => p.split('/').map(encodeURIComponent).join('/');
const safe = p => typeof p === 'string' && p && p.split('/').every(s => s && s !== '.' && s !== '..');
const hash = s => crypto.createHash('sha256').update(String(s)).digest();

function dest() {
  const url = cfg('DEST_SUPABASE_URL').replace(/\/+$/, '');
  const key = cfg('DEST_SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('DEST_SUPABASE_URL / DEST_SUPABASE_SERVICE_ROLE_KEY belum diisi di api/asset-copier.js.');
  if (new URL(url).host === new URL(SOURCE).host) throw new Error('Project tujuan sama dengan project lama.');
  return { url, headers: { apikey: key, Authorization: `Bearer ${key}` } };
}
async function api(d, path, body) {
  const r = await fetch(`${d.url}/storage/v1/${path}`, {
    method: 'POST', headers: { ...d.headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(`Tujuan: ${j.message || 'HTTP ' + r.status}`), { status: r.status, data: j });
  return j;
}
async function ensureBucket(d) {
  try { await api(d, 'bucket', { id: BUCKET, name: BUCKET, public: true }); }
  catch (e) { if (!/exist|duplicate/i.test(JSON.stringify(e.data))) throw e; }
}
async function listSizes(d, folder, search) {
  const out = {};
  for (let offset = 0; ; offset += 1000) {
    const rows = await api(d, `object/list/${BUCKET}`, { prefix: folder, limit: 1000, offset, ...(search && { search }) });
    for (const f of rows) if (f.id) out[folder ? `${folder}/${f.name}` : f.name] = Number(f.metadata?.size);
    if (rows.length < 1000) return out;
  }
}
async function sizeOf(d, path) {
  const i = path.lastIndexOf('/');
  return (await listSizes(d, path.slice(0, Math.max(i, 0)), path.slice(i + 1)))[path];
}
async function copy(d, path, overwrite) {
  const src = await fetch(`${SOURCE}/storage/v1/object/public/${BUCKET}/${enc(path)}`, { headers: { 'Accept-Encoding': 'identity' } });
  if (!src.ok) throw new Error(`Sumber tidak dapat diakses (HTTP ${src.status}).`);
  let size = Number(src.headers.get('content-length'));
  let body = src.body;
  if (!size || src.headers.get('content-encoding')) { body = Buffer.from(await src.arrayBuffer()); size = body.length; }
  const existing = await sizeOf(d, path);
  if (existing !== undefined && !overwrite) {
    await src.body?.cancel?.().catch(() => {});
    if (existing === size) return { status: 'skipped', size };
    throw new Error(`Sudah ada di tujuan dengan ukuran berbeda (${existing} vs ${size} byte). Centang "Timpa".`);
  }
  const up = await fetch(`${d.url}/storage/v1/object/${BUCKET}/${enc(path)}`, {
    method: 'POST', body, duplex: 'half',
    headers: {
      ...d.headers,
      'Content-Type': src.headers.get('content-type') || 'application/octet-stream',
      'Content-Length': String(size),
      'Cache-Control': src.headers.get('cache-control') || 'max-age=3600',
      'x-upsert': String(!!overwrite)
    }
  });
  if (!up.ok) throw new Error(`Upload gagal (HTTP ${up.status}): ${(await up.text()).slice(0, 200)}`);
  const got = await sizeOf(d, path);
  if (got !== size) throw new Error(`Verifikasi ukuran gagal (${got} vs ${size} byte).`);
  return { status: 'copied', size };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Gunakan POST.' });
  const code = cfg('COPIER_PASSCODE');
  if (code.length < 8) return res.status(500).json({ error: 'COPIER_PASSCODE (min. 8 karakter) belum diisi di api/asset-copier.js.' });
  if (!crypto.timingSafeEqual(hash(code), hash(req.headers['x-copier-passcode']))) return res.status(401).json({ error: 'Kode akses salah.' });
  try {
    const { action, path, folders, overwrite } = req.body || {};
    const d = dest();
    if (action === 'status') {
      await ensureBucket(d);
      const sizes = {};
      for (const f of folders || []) if (f === '' || safe(f)) Object.assign(sizes, await listSizes(d, f));
      return res.json({ host: new URL(d.url).host, sizes });
    }
    if (action === 'copy' && safe(path)) return res.json(await copy(d, path, overwrite === true));
    return res.status(400).json({ error: 'Permintaan tidak valid.' });
  } catch (e) {
    return res.status(502).json({ error: e.message });
  }
};
