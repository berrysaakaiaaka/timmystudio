'use strict';
/**
 * api/data.js — gerbang tunggal akses tabel dari browser (Fase 2).
 * Browser TIDAK lagi memegang akses tabel lewat anon key. Setiap request diotorisasi di sini:
 *   anon  : hanya bentuk query publik (undangan terbit, RSVP, buku tamu, katalog template, harga)
 *   user  : hanya baris miliknya (filter kepemilikan dipaksa server, user_id dipaksa dari sesi)
 *   admin : semua tabel (peran dibaca dari DB), operasi tulis dicatat
 * Body: { table, op:'select|insert|update|delete|upsert', columns, filters:[{c,o,v}], order:[{c,asc}],
 *         limit, count, head, payload, onConflict, returning }
 */
const S = require('./_lib/security');

const OWNED = ['weddings', 'guests', 'planner_budgets', 'planner_checklists', 'planner_items'];
const ALL = [...OWNED, 'users', 'templates', 'site_settings'];
const IDENT = /^[a-z_][a-z0-9_]{0,62}$/;
const OPS = ['eq', 'neq', 'in', 'ilike', 'is', 'not_is', 'gt', 'gte', 'lt', 'lte'];
const PROTECTED_OWNED = ['id', 'user_id', 'created_at'];
const USER_SELF_COLS = ['name', 'phone', 'wedding_date', 'catering_ratio_buffet', 'total_budget', 'manual_estimated_cost'];
const ADMIN_USER_COLS = ['name', 'email', 'role', 'wedding_date', 'phone', 'catering_ratio_buffet', 'total_budget', 'manual_estimated_cost', 'expires_at'];
const PUBLIC_SETTINGS = ['normal_price', 'discount_price', 'admin_wa'];
const RSVP_FIELDS = ['rsvp_status', 'confirmed_pax', 'wish_message', 'rsvp_submitted_at'];
const RSVP_STATUS = ['hadir', 'tidak_hadir', 'ragu'];
const GUESTBOOK_COLS = ['id', 'name', 'wish_message', 'rsvp_status', 'confirmed_pax', 'rsvp_submitted_at', 'created_at'];

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const deny = (msg) => { throw new HttpError(403, msg || 'Akses ditolak.'); };
const bad = (msg) => { throw new HttpError(400, msg || 'Permintaan tidak valid.'); };
const scalar = (v) => v === null || ['string', 'number', 'boolean'].includes(typeof v);
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

/* ---------- parsing & validasi bentuk request ---------- */
function parse(b) {
  if (!b || typeof b !== 'object') bad();
  if (!ALL.includes(b.table)) bad('Tabel tidak dikenal.');
  if (!['select', 'insert', 'update', 'delete', 'upsert'].includes(b.op)) bad('Operasi tidak dikenal.');
  const filters = Array.isArray(b.filters) ? b.filters : [];
  if (filters.length > 10) bad();
  filters.forEach((f) => {
    if (!f || !IDENT.test(String(f.c)) || !OPS.includes(f.o)) bad('Filter tidak valid.');
    if (f.o === 'in') { if (!Array.isArray(f.v) || f.v.length > 500 || !f.v.every(scalar)) bad(); }
    else if (!scalar(f.v)) bad();
  });
  let cols = String(b.columns == null ? '*' : b.columns).replace(/\s+/g, '');
  const colList = cols === '*' ? ['*'] : cols.split(',');
  if (colList.length > 60 || colList.some((c) => c !== '*' && !IDENT.test(c))) bad('Kolom tidak valid.');
  const order = (Array.isArray(b.order) ? b.order : []).slice(0, 3);
  order.forEach((o) => { if (!o || !IDENT.test(String(o.c))) bad('Urutan tidak valid.'); });
  const limit = b.limit == null ? null : Math.min(Math.max(parseInt(b.limit, 10) || 0, 0), 5000);
  const returning = b.returning ? String(b.returning).replace(/\s+/g, '') : null;
  if (returning && returning !== '*' && returning.split(',').some((c) => !IDENT.test(c))) bad();
  let payload = b.payload;
  if (b.op !== 'select' && b.op !== 'delete') {
    const rows = Array.isArray(payload) ? payload : [payload];
    if (!rows.length || rows.length > 500 || rows.some((r) => !r || typeof r !== 'object' || Array.isArray(r))) bad('Data tidak valid.');
    rows.forEach((r) => Object.keys(r).forEach((k) => { if (!IDENT.test(k)) bad('Nama kolom tidak valid.'); }));
  }
  return { table: b.table, op: b.op, filters, colList, order, limit, count: b.count === 'exact', head: b.head === true, payload, returning, onConflict: b.onConflict && IDENT.test(b.onConflict) ? b.onConflict : null };
}
const has = (r, c, o = 'eq') => r.filters.find((f) => f.c === c && f.o === o);
const rowsOf = (r) => (Array.isArray(r.payload) ? r.payload : [r.payload]);
const onlyCols = (r, allowed) => { if (r.colList[0] === '*' || r.colList.some((c) => !allowed.includes(c))) deny('Kolom tidak diizinkan.'); };
const stripKeys = (r, keys) => rowsOf(r).forEach((row) => keys.forEach((k) => delete row[k]));
const onlyKeys = (r, allowed) => rowsOf(r).forEach((row) => Object.keys(row).forEach((k) => { if (!allowed.includes(k)) deny('Kolom tidak diizinkan: ' + k); }));

async function weddingById(id) {
  if (!/^[0-9a-f-]{8,64}$/i.test(String(id))) return null;
  const r = await S.sb('GET', `weddings?id=eq.${S.q(id)}&select=id,user_id,is_published&limit=1`);
  return r.ok && Array.isArray(r.data) ? r.data[0] || null : null;
}

/* ---------- kebijakan per tabel ---------- */
// Mengembalikan { extra:[query-string extras], after(rows) } atau melempar HttpError.
async function authorize(r, me, ip) {
  const isAdmin = !!me && me.role === 'admin';
  const t = r.table, extra = [];
  const needFilter = () => { if (!r.filters.length && !isAdmin) deny(); if (!r.filters.length) bad('Filter wajib untuk update/hapus.'); };

  if (t === 'templates') {
    if (r.op === 'select') return { extra };
    if (!isAdmin) deny();
    if (r.op === 'update' || r.op === 'delete') needFilter();
    return { extra };
  }

  if (t === 'site_settings') {
    if (r.op === 'select') {
      if (!isAdmin) { r.colList = r.colList[0] === '*' ? PUBLIC_SETTINGS : r.colList; onlyCols(r, PUBLIC_SETTINGS); }
      return { extra };
    }
    if (!isAdmin) deny();
    if (r.op === 'insert' || r.op === 'delete') deny();
    onlyKeys(r, ['id', 'normal_price', 'discount_price', 'admin_wa', 'lynkid_url', 'updated_at']);
    rowsOf(r).forEach((row) => {
      ['normal_price', 'discount_price'].forEach((k) => { if (k in row && !(Number.isFinite(Number(row[k])) && Number(row[k]) >= 0 && Number(row[k]) < 1e9)) bad('Harga tidak valid.'); });
      if ('id' in row && Number(row.id) !== 1) bad();
    });
    if (r.op === 'update') needFilter();
    return { extra };
  }

  if (t === 'users') {
    const strip = (rows) => rows.map((u) => { const c = { ...u }; delete c.password_hash; return c; });
    if (r.colList.includes('password_hash')) deny();
    if (r.op === 'insert' || r.op === 'upsert') deny('Gunakan /api/auth untuk membuat akun.');
    if (isAdmin) {
      if (r.op === 'update') {
        needFilter(); onlyKeys(r, ADMIN_USER_COLS);
        rowsOf(r).forEach((row) => {
          if ('role' in row && !['admin', 'user'].includes(row.role)) bad('Role tidak valid.');
          if ('email' in row && !/^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/.test(String(row.email))) bad('Email tidak valid.');
        });
        const idf = has(r, 'id');
        if (rowsOf(r).some((x) => 'role' in x) && (!idf || String(idf.v) === String(me.id))) deny('Tidak dapat mengubah role akun sendiri.');
      }
      if (r.op === 'delete') { needFilter(); const idf = has(r, 'id'); if (!idf || String(idf.v) === String(me.id)) deny('Tidak dapat menghapus akun sendiri.'); }
      return { extra, after: strip };
    }
    if (r.op === 'delete') deny();
    // Pembacaan publik terbatas: nama & tanggal pernikahan pemilik undangan TERBIT (untuk hitung mundur)
    const pub = r.op === 'select' && has(r, 'id') && r.colList[0] !== '*' && r.colList.every((c) => ['wedding_date', 'name'].includes(c));
    if (me && String(has(r, 'id') && has(r, 'id').v) === String(me.id)) {
      if (r.op === 'update') { needFilter(); onlyKeys(r, USER_SELF_COLS); }
      return { extra, after: strip };
    }
    if (pub) {
      const w = await S.sb('GET', `weddings?user_id=eq.${S.q(has(r, 'id').v)}&is_published=eq.true&select=id&limit=1`);
      if (!(w.ok && Array.isArray(w.data) && w.data.length)) deny();
      return { extra, after: strip };
    }
    deny();
  }

  /* ---- tabel milik pengguna ---- */
  if (t === 'guests') {
    // Bentuk publik (tamu undangan): lookup nama, buku tamu, kirim RSVP.
    const wf = has(r, 'wedding_id');
    const publicSelectLookup = r.op === 'select' && wf && has(r, 'name', 'ilike') && r.colList.join() === 'id,name';
    const publicGuestbook = r.op === 'select' && wf && r.filters.some((f) => f.c === 'wish_message' && f.o === 'not_is') &&
      r.colList[0] !== '*' && r.colList.every((c) => GUESTBOOK_COLS.includes(c)) && r.limit && r.limit <= 50;
    const publicUpdate = r.op === 'update' && wf && has(r, 'id') && Object.keys(rowsOf(r)[0]).every((k) => RSVP_FIELDS.includes(k));
    const publicInsert = r.op === 'insert' && rowsOf(r).length === 1 && rowsOf(r)[0].wedding_id;
    const wid = publicInsert ? rowsOf(r)[0].wedding_id : wf && wf.v;
    if (publicSelectLookup || publicGuestbook || publicUpdate || publicInsert) {
      const w = await weddingById(wid);
      const owner = me && w && (me.role === 'admin' || String(w.user_id) === String(me.id));
      if (!owner) {
        if (!w || w.is_published !== true) deny();
        if (r.op === 'insert' || r.op === 'update') {
          if (await S.rateLimitP(`rsvp:${ip}:${w.id}`, 15, 60 * 60e3)) throw new HttpError(429, 'Terlalu banyak pengiriman. Coba lagi nanti.');
        }
        if (publicSelectLookup) {
          const f = has(r, 'name', 'ilike'); f.v = String(f.v).replace(/[%_*\\]/g, ''); // tanpa wildcard: tidak bisa mendaftar semua tamu
          if (f.v.length < 2) bad('Nama terlalu pendek.');
          r.limit = 2;
        }
        if (publicUpdate || publicInsert) {
          const src = rowsOf(r)[0], out = {};
          if ('rsvp_status' in src) { if (!RSVP_STATUS.includes(src.rsvp_status)) bad('Status RSVP tidak valid.'); out.rsvp_status = src.rsvp_status; }
          if ('confirmed_pax' in src) out.confirmed_pax = Math.min(Math.max(parseInt(src.confirmed_pax, 10) || 0, 0), 20);
          if ('wish_message' in src) out.wish_message = src.wish_message == null ? null : S.noTags(clean(src.wish_message, 500)) || null;
          out.rsvp_submitted_at = new Date().toISOString();
          if (publicInsert) {
            const name = S.noTags(clean(src.name, 100)); if (!name) bad('Nama wajib diisi.');
            Object.assign(out, { user_id: w.user_id, wedding_id: w.id, name, group_category: 'Teman Pria', invitation_type: 'digital', estimated_pax: 2, is_link_sent: true });
          } else if (!has(r, 'wedding_id') || String(has(r, 'wedding_id').v) !== String(w.id)) bad();
          r.payload = out; r.returning = null;
        }
        return { extra };
      }
    }
  }

  if (t === 'weddings' && r.op === 'select') {
    const slug = has(r, 'slug');
    if (r.colList.join() === 'id' && slug && !isAdmin) return { extra }; // cek ketersediaan slug (hanya id)
    if (slug && !isAdmin && !has(r, 'user_id')) { // tampilan undangan: terbit, atau milik sendiri (pratinjau)
      extra.push(me ? `or=(is_published.eq.true,user_id.eq.${me.id})` : 'is_published=eq.true');
      return { extra };
    }
  }
  if (t === 'templates') return { extra };

  if (isAdmin) { // admin: akses penuh, tetap wajib filter pada update/hapus
    if (r.op === 'update' || r.op === 'delete') needFilter();
    return { extra };
  }
  if (!me) throw new HttpError(401, 'Sesi berakhir. Silakan login ulang.');

  // pengguna biasa: filter kepemilikan dipaksa server
  if (r.op === 'select' || r.op === 'update' || r.op === 'delete') {
    r.filters = r.filters.filter((f) => f.c !== 'user_id');
    extra.push(`user_id=eq.${S.q(me.id)}`);
  }
  if (r.op === 'update') stripKeys(r, PROTECTED_OWNED);
  if (r.op === 'insert') {
    stripKeys(r, PROTECTED_OWNED);
    rowsOf(r).forEach((row) => { row.user_id = me.id; });
    if (t === 'guests') {
      for (const row of rowsOf(r)) {
        if (row.wedding_id) { const w = await weddingById(row.wedding_id); if (!w || String(w.user_id) !== String(me.id)) deny(); }
      }
    }
  }
  if (r.op === 'update' && t === 'guests' && rowsOf(r)[0].wedding_id) {
    const w = await weddingById(rowsOf(r)[0].wedding_id); if (!w || String(w.user_id) !== String(me.id)) deny();
  }
  if (r.op === 'upsert') deny();
  if (r.op === 'update' && !r.filters.length) bad('Filter wajib untuk update.');
  if (r.op === 'delete' && !r.filters.length) bad('Filter wajib untuk hapus.');
  return { extra };
}

/* ---------- penyusun query PostgREST ---------- */
const val = (v) => (v === null ? 'null' : String(v));
function filterQs(f) {
  const c = f.c;
  switch (f.o) {
    case 'eq': return f.v === null ? `${c}=is.null` : `${c}=eq.${S.q(val(f.v))}`;
    case 'neq': return f.v === null ? `${c}=not.is.null` : `${c}=neq.${S.q(val(f.v))}`;
    case 'is': return `${c}=is.${S.q(val(f.v))}`;
    case 'not_is': return `${c}=not.is.${S.q(val(f.v))}`;
    case 'ilike': return `${c}=ilike.${S.q(String(f.v))}`;
    case 'in': return `${c}=in.(${f.v.map((x) => '"' + String(x).replace(/(["\\])/g, '\\$1') + '"').map(S.q).join(',')})`;
    default: return `${c}=${f.o}.${S.q(val(f.v))}`;
  }
}
function pgError(res, st) {
  const code = String(st.data && st.data.code || '');
  const map = { '23505': [409, 'Data duplikat (sudah ada).'], '23503': [409, 'Data terkait tidak valid.'], '23502': [400, 'Data wajib belum lengkap.'], '22P02': [400, 'Format data tidak valid.'], '23514': [400, 'Data tidak memenuhi aturan.'], '42703': [400, 'Kolom tidak dikenal.'], 'PGRST204': [400, 'Kolom tidak dikenal.'], '42P01': [404, 'Tabel belum tersedia.'], 'PGRST205': [404, 'Tabel belum tersedia.'] };
  const [status, message] = map[code] || [502, 'Operasi database gagal.'];
  return S.send(res, status, { error: { message, code } });
}

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return S.send(res, 405, { error: { message: 'Method not allowed' } }); }
    if (!S.sameOrigin(req)) return S.send(res, 403, { error: { message: 'Permintaan ditolak.', code: '42501' } });
    const ip = S.clientIp(req);
    if (S.rateLimit(`data:${ip}`, 600, 60e3)) return S.send(res, 429, { error: { message: 'Terlalu banyak permintaan.' } });
    const body = await S.readJson(req, 400000);
    const r = parse(body);
    const me = await S.getSessionUser(req);
    const pol = await authorize(r, me, ip);

    const qs = [];
    r.filters.forEach((f) => qs.push(filterQs(f)));
    pol.extra.forEach((e) => qs.push(e));
    const isAdmin = me && me.role === 'admin';
    let result;
    if (r.op === 'select') {
      qs.unshift('select=' + (r.colList[0] === '*' ? '*' : r.colList.join(',')));
      if (r.order.length) qs.push('order=' + r.order.map((o) => `${o.c}.${o.asc === false ? 'desc' : 'asc'}`).join(','));
      qs.push('limit=' + (r.head ? 0 : Math.min(r.limit == null ? 5000 : r.limit, 5000)));
      result = await S.sb('GET', `${body.table}?${qs.join('&')}`, undefined, r.count ? 'count=exact' : undefined);
    } else if (r.op === 'insert') {
      const ret = r.returning ? `?select=${r.returning === '*' ? '*' : r.returning}` : '';
      result = await S.sb('POST', `${body.table}${ret}`, r.payload, r.returning ? 'return=representation' : 'return=minimal');
    } else if (r.op === 'update') {
      qs.push('select=' + (r.returning || '*'));
      result = await S.sb('PATCH', `${body.table}?${qs.join('&')}`, r.payload, 'return=representation');
    } else if (r.op === 'delete') {
      result = await S.sb('DELETE', `${body.table}?${qs.join('&')}`, undefined, 'return=representation');
    } else { // upsert: hanya admin & site_settings
      if (!isAdmin || body.table !== 'site_settings') deny();
      result = await S.sb('POST', `site_settings?on_conflict=${r.onConflict || 'id'}&select=*`, r.payload, 'resolution=merge-duplicates,return=representation');
    }
    if (isAdmin && r.op !== 'select') {
      console.log(JSON.stringify({ evt: 'admin_write', admin: me.id, table: body.table, op: r.op, filters: r.filters.map((f) => f.c + ':' + f.o), at: new Date().toISOString() }));
    }
    if (!result.ok) return pgError(res, result);
    let data = Array.isArray(result.data) ? result.data : [];
    if (pol.after) data = pol.after(data);
    let count = null;
    const cr = result.headers && result.headers.get && result.headers.get('content-range');
    if (r.count && cr && cr.includes('/')) count = parseInt(cr.split('/')[1], 10);
    if (r.op === 'update' && !r.returning) data = []; // klien meminta representasi hanya bila memanggil .select()
    return S.send(res, 200, { data, count });
  } catch (e) {
    if (e instanceof HttpError) return S.send(res, e.status, { error: { message: e.message, code: e.status === 403 || e.status === 401 ? '42501' : undefined } });
    console.error('data error:', e && e.message);
    return S.send(res, 500, { error: { message: 'Terjadi kesalahan server.' } });
  }
};
