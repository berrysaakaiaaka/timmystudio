'use strict';
/**
 * api/admin-tokens.js — satu-satunya jalur baca/tulis tabel activation_tokens dari dashboard admin.
 * Hanya admin (sesi server + peran dibaca dari DB). Anon key TIDAK lagi punya akses ke tabel ini.
 *  GET  /api/admin-tokens[?status=unused]  -> daftar token
 *  POST { action:'create', codes:[...] }   -> input token massal (bulk), status selalu 'unused'
 */
const S = require('./_lib/security');
const CODE_RE = /^[A-Z0-9][A-Z0-9-]{5,39}$/;

module.exports = async (req, res) => {
  try {
    const me = await S.getSessionUser(req);
    if (!me) return S.send(res, 401, { error: 'Belum login.' });
    if (me.role !== 'admin') return S.send(res, 403, { error: 'Akses ditolak.' });

    if (req.method === 'GET') {
      const only = req.query && req.query.status === 'unused' ? '&status=eq.unused' : '';
      const r = await S.sb('GET', `activation_tokens?select=*&order=created_at.desc&limit=5000${only}`);
      return r.ok ? S.send(res, 200, { tokens: r.data || [] }) : S.send(res, 502, { error: 'Gagal memuat token.' });
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return S.send(res, 405, { error: 'Method not allowed' }); }
    if (!S.sameOrigin(req)) return S.send(res, 403, { error: 'Permintaan ditolak.' });

    const b = await S.readJson(req, 100000);
    if (!b || b.action !== 'create' || !Array.isArray(b.codes)) return S.send(res, 400, { error: 'Permintaan tidak valid.' });
    const codes = [...new Set(b.codes.map((c) => String(c || '').trim().toUpperCase()))];
    if (!codes.length || codes.length > 1000) return S.send(res, 400, { error: 'Jumlah token harus 1–1000.' });
    if (codes.some((c) => !CODE_RE.test(c))) return S.send(res, 400, { error: 'Format token tidak valid (huruf besar, angka, strip; 6–40 karakter).' });

    const r = await S.sb('POST', 'activation_tokens?on_conflict=token_code', codes.map((token_code) => ({ token_code, status: 'unused' })),
      'resolution=ignore-duplicates,return=representation');
    console.log(JSON.stringify({ evt: 'tokens_created', admin: me.id, requested: codes.length, at: new Date().toISOString() }));
    return r.ok ? S.send(res, 201, { created: (r.data || []).length, requested: codes.length }) : S.send(res, 502, { error: 'Gagal menyimpan token.' });
  } catch (e) {
    console.error('admin-tokens error:', e && e.message);
    return S.send(res, 500, { error: 'Terjadi kesalahan server.' });
  }
};
