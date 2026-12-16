'use strict';
/**
 * api/orders.js — pesanan manual (WhatsApp).
 *  POST  (publik)  : buat pesanan. Email atau nomor WhatsApp yang sudah terdaftar sebagai akun ditolak (409, code email_registered / wa_registered). Validasi ketat, harga dihitung ulang di server dari site_settings,
 *                    status selalu 'menunggu_konfirmasi' (tidak bisa diatur dari request).
 *  GET   (admin)   : daftar pesanan.
 *  PATCH (admin)   : ubah status / token_code / admin_notes saja (whitelist, anti mass-assignment).
 */
const S = require('./_lib/security');
// 'terdaftar' TIDAK bisa diatur admin: hanya diisi server saat token aktivasi berhasil dipakai (api/auth.js).
const STATUSES = ['menunggu_konfirmasi', 'menunggu_pembayaran', 'diproses', 'selesai'];
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function currentPrice() {
  const r = await S.sb('GET', 'site_settings?id=eq.1&select=normal_price,discount_price&limit=1');
  const s = r.ok && Array.isArray(r.data) ? r.data[0] : null;
  if (!s) return null;
  const d = Number(s.discount_price) || 0, n = Number(s.normal_price) || 0;
  return d > 0 ? d : n;
}

async function createOrder(req, res) {
  if (!S.sameOrigin(req)) return S.send(res, 403, { error: 'Permintaan ditolak.' });
  if (await S.rateLimitP('order:' + S.clientIp(req), 5, 60 * 60e3)) return S.send(res, 429, { error: 'Terlalu banyak pesanan. Coba lagi nanti.' });
  const b = await S.readJson(req);
  if (!b) return S.send(res, 400, { error: 'Permintaan tidak valid.' });

  const code = clean(b.order_code, 24).toUpperCase();
  const name = S.noTags(clean(b.customer_name, 100));
  const wa = String(b.customer_wa || '').replace(/\D/g, '');
  const email = clean(b.customer_email, 254).toLowerCase();
  if (!/^MB-\d{6}-[A-Z0-9]{4}$/.test(code)) return S.send(res, 400, { error: 'Kode pesanan tidak valid.' });
  if (!name) return S.send(res, 400, { error: 'Nama wajib diisi.' });
  if (!/^628\d{8,11}$/.test(wa)) return S.send(res, 400, { error: 'Nomor WhatsApp tidak valid. Gunakan nomor seluler Indonesia.' });
  if (email && !/^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/.test(email)) return S.send(res, 400, { error: 'Email tidak valid.' });

  // Email yang sudah punya akun tidak perlu memesan lagi: arahkan ke login.
  // (Status 'terdaftar' pada pesanan tetap hanya diisi saat token diaktivasi, bukan di sini.)
  if (email) {
    const ex = await S.sb('GET', `users?email=eq.${S.q(email)}&select=id&limit=1`);
    if (!ex.ok) return S.send(res, 502, { error: 'Pengecekan email gagal. Coba lagi.' });
    if (Array.isArray(ex.data) && ex.data.length) return S.send(res, 409, { error: 'Email ini sudah terdaftar. Silakan masuk dengan akun Anda.', code: 'email_registered' });
  }

  // Nomor WhatsApp yang sudah dipakai akun: dari pesanan berstatus 'terdaftar' (aktivasi token selesai)
  // atau dari kolom users.phone (format bisa 62..., 0..., atau +62...).
  const [byOrder, byUser] = await Promise.all([
    S.sb('GET', `orders?customer_wa=eq.${S.q(wa)}&status=eq.terdaftar&select=id&limit=1`),
    S.sb('GET', `users?or=(${[wa, '0' + wa.slice(2), '+' + wa].map((v) => 'phone.eq.' + S.q(v)).join(',')})&select=id&limit=1`)
  ]);
  if (!byOrder.ok) return S.send(res, 502, { error: 'Pengecekan nomor gagal. Coba lagi.' });
  // Pengecekan users.phone bersifat tambahan: bila kolom belum ada di database, lewati tanpa menghentikan pesanan.
  const waTaken = (Array.isArray(byOrder.data) && byOrder.data.length) || (byUser.ok && Array.isArray(byUser.data) && byUser.data.length);
  if (waTaken) return S.send(res, 409, { error: 'Nomor WhatsApp ini sudah terdaftar. Silakan masuk dengan akun Anda.', code: 'wa_registered' });

  const price = await currentPrice();
  if (price === null) return S.send(res, 502, { error: 'Harga belum tersedia. Coba lagi.' });

  const row = {
    order_code: code, customer_name: name, customer_wa: wa, customer_email: email || null,
    package_name: clean(b.package_name, 100) || 'Paket Lengkap Pengantin',
    service_detail: S.noTags(clean(b.service_detail, 1000)) || null,
    template_name: clean(b.template_name, 100) || null,
    total_price: price,                       // otoritatif dari server, abaikan nilai klien
    notes: S.noTags(clean(b.notes, 1000)) || null,
    status: 'menunggu_konfirmasi'
  };
  const r = await S.sb('POST', 'orders', row, 'return=minimal');
  if (r.status === 409) return S.send(res, 409, { error: 'Kode pesanan sudah ada. Muat ulang halaman.' });
  return r.ok ? S.send(res, 201, { ok: true, total_price: price }) : S.send(res, 502, { error: 'Pesanan gagal disimpan.' });
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'POST') return await createOrder(req, res);

    const me = await S.getSessionUser(req);
    if (!me) return S.send(res, 401, { error: 'Belum login.' });
    if (me.role !== 'admin') return S.send(res, 403, { error: 'Akses ditolak.' });

    if (req.method === 'GET') {
      const r = await S.sb('GET', 'orders?select=*&order=created_at.desc&limit=2000');
      if (!r.ok) return S.send(res, 502, { error: 'Gagal memuat pesanan.', code: r.data && r.data.code });
      return S.send(res, 200, { orders: r.data || [] });
    }
    if (req.method === 'PATCH') {
      if (!S.sameOrigin(req)) return S.send(res, 403, { error: 'Permintaan ditolak.' });
      const b = await S.readJson(req);
      if (!b || !UUID_RE.test(String(b.id || ''))) return S.send(res, 400, { error: 'ID pesanan tidak valid.' });
      const patch = {}, p = b.patch || {};
      if ('status' in p) { if (!STATUSES.includes(p.status)) return S.send(res, 400, { error: 'Status tidak valid.' }); patch.status = p.status; }
      if ('token_code' in p) patch.token_code = p.token_code ? clean(p.token_code, 40).toUpperCase() : null;
      if ('admin_notes' in p) patch.admin_notes = clean(p.admin_notes, 2000) || null;
      if (!Object.keys(patch).length) return S.send(res, 400, { error: 'Tidak ada perubahan.' });
      patch.updated_at = new Date().toISOString();
      // Pesanan yang sudah 'terdaftar' terkunci statusnya (filter atomik di database).
      const lock = 'status' in patch ? '&status=neq.terdaftar' : '';
      const r = await S.sb('PATCH', `orders?id=eq.${S.q(b.id)}${lock}`, patch, 'return=representation');
      console.log(JSON.stringify({ evt: 'order_update', admin: me.id, order: b.id, fields: Object.keys(patch), at: patch.updated_at }));
      if (!r.ok) return S.send(res, 502, { error: 'Gagal menyimpan.' });
      if (lock && Array.isArray(r.data) && !r.data.length) return S.send(res, 409, { error: 'Status terkunci: pelanggan sudah mengaktifkan token (Terdaftar).' });
      return S.send(res, 200, { ok: true });
    }
    res.setHeader('Allow', 'GET, POST, PATCH');
    return S.send(res, 405, { error: 'Method not allowed' });
  } catch (e) {
    console.error('orders error:', e && e.message);
    return S.send(res, 500, { error: 'Terjadi kesalahan server.' });
  }
};
