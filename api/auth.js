'use strict';
/**
 * api/auth.js — autentikasi sisi-server Timmy Studio.
 * POST /api/auth  { action: 'login' | 'register' | 'logout' | 'change_password' | 'admin_set_password' }
 * GET  /api/auth  -> sesi saat ini (me)
 *
 * Hash: bcrypt (bcryptjs, cost 12). Kata sandi lama berformat plaintext dimigrasi otomatis saat login berhasil.
 */
const bcrypt = require('bcryptjs');
const S = require('./_lib/security');

const COST = 12;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
const isBcrypt = (h) => typeof h === 'string' && /^\$2[aby]\$\d{2}\$/.test(h);
let dummy = null;

function passwordProblem(p) {
  if (typeof p !== 'string' || p.length < 8) return 'Kata sandi minimal 8 karakter.';
  if (p.length > 72) return 'Kata sandi maksimal 72 karakter.';
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return 'Kata sandi harus mengandung huruf dan angka.';
  return '';
}

async function verifyPassword(user, plain) {
  if (!user) { // samakan waktu respons agar email terdaftar tidak bisa ditebak
    dummy = dummy || bcrypt.hashSync('timmystudio-dummy-' + Date.now(), COST);
    await bcrypt.compare(String(plain), dummy);
    return { ok: false };
  }
  const stored = user.password_hash || '';
  if (isBcrypt(stored)) return { ok: await bcrypt.compare(String(plain), stored) };
  // Warisan plaintext: bandingkan constant-time, lalu upgrade ke bcrypt.
  const ok = stored !== '' && S.safeEqual(stored, plain);
  return { ok, upgrade: ok };
}

async function publicProfile(user) {
  const w = await S.sb('GET', `weddings?user_id=eq.${S.q(user.id)}&select=*&limit=1`);
  const wedding = w.ok && Array.isArray(w.data) ? w.data[0] || null : null;
  return {
    user: {
      id: user.id, name: user.name, email: user.email, role: user.role || 'user',
      wedding_date: user.wedding_date || null, slug: wedding ? wedding.slug || '' : '',
      groom_name: wedding ? wedding.groom_nickname || '' : '', bride_name: wedding ? wedding.bride_nickname || '' : ''
    },
    wedding
  };
}

async function login(req, res, b) {
  const email = clean(b.email, 254).toLowerCase();
  const password = typeof b.password === 'string' ? b.password : '';
  const ip = S.clientIp(req);
  const kEmail = `login:e:${email}`, kIp = `login:ip:${ip}`;
  if (!EMAIL_RE.test(email) || !password || password.length > 200) return S.send(res, 400, { error: 'Email dan kata sandi wajib diisi.' });
  const [lockedE, lockedI] = await Promise.all([S.rateLimitPeekP(kEmail, 5, 15 * 60e3), S.rateLimitPeekP(kIp, 30, 15 * 60e3)]);
  if (lockedE || lockedI) {
    return S.send(res, 429, { error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.' });
  }
  const r = await S.sb('GET', `users?email=eq.${S.q(email)}&select=id,name,email,role,wedding_date,password_hash&limit=1`);
  if (!r.ok) return S.send(res, 502, { error: 'Layanan sedang bermasalah. Coba lagi nanti.' });
  const user = Array.isArray(r.data) ? r.data[0] : null;
  const v = await verifyPassword(user, password);
  if (!v.ok) {
    await Promise.all([S.rateLimitP(kEmail, 5, 15 * 60e3), S.rateLimitP(kIp, 30, 15 * 60e3)]);
    return S.send(res, 401, { error: 'Email atau kata sandi salah.' });
  }
  await S.rateLimitResetP(kEmail);
  if (v.upgrade) {
    const h = await bcrypt.hash(password, COST);
    const u = await S.sb('PATCH', `users?id=eq.${S.q(user.id)}`, { password_hash: h }, 'return=minimal');
    if (u.ok) user.password_hash = h;
  }
  S.setSessionCookie(res, user);
  return S.send(res, 200, await publicProfile(user));
}

async function register(req, res, b) {
  const ip = S.clientIp(req);
  if (await S.rateLimitP(`reg:ip:${ip}`, 10, 15 * 60e3)) return S.send(res, 429, { error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.' });

  const token = clean(b.token_code, 64).toUpperCase();
  const name = S.noTags(clean(b.full_name, 100)), email = clean(b.email, 254).toLowerCase();
  const groom = S.noTags(clean(b.groom_name, 60)), bride = S.noTags(clean(b.bride_name, 60));
  const date = clean(b.wedding_date, 10);
  if (!token || !name || !groom || !bride) return S.send(res, 400, { error: 'Lengkapi seluruh field wajib.' });
  if (!EMAIL_RE.test(email)) return S.send(res, 400, { error: 'Format email tidak valid.' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date))) return S.send(res, 400, { error: 'Tanggal pernikahan tidak valid.' });
  const pp = passwordProblem(b.password); if (pp) return S.send(res, 400, { error: pp });

  // 1) Klaim token secara atomik (hanya satu request yang bisa mengubah unused -> used).
  const claim = await S.sb('PATCH', `activation_tokens?token_code=eq.${S.q(token)}&status=eq.unused`,
    { status: 'used', used_at: new Date().toISOString() }, 'return=representation');
  if (!claim.ok) return S.send(res, 502, { error: 'Layanan sedang bermasalah. Coba lagi nanti.' });
  const tok = Array.isArray(claim.data) ? claim.data[0] : null;
  if (!tok) return S.send(res, 400, { error: 'Token tidak valid atau sudah digunakan.' });

  const rollback = () => S.sb('PATCH', `activation_tokens?id=eq.${S.q(tok.id)}`, { status: 'unused', used_at: null, used_by_user_id: null }, 'return=minimal');

  // 2) Email belum boleh terdaftar.
  const ex = await S.sb('GET', `users?email=eq.${S.q(email)}&select=id&limit=1`);
  if (ex.ok && Array.isArray(ex.data) && ex.data.length) { await rollback(); return S.send(res, 409, { error: 'Email sudah terdaftar. Silakan login.' }); }

  // 3) Buat user dengan hash bcrypt; peran SELALU 'user' (tidak dibaca dari request).
  const hash = await bcrypt.hash(b.password, COST);
  const ins = await S.sb('POST', 'users', { name, email, password_hash: hash, role: 'user', wedding_date: date }, 'return=representation');
  const user = ins.ok && Array.isArray(ins.data) ? ins.data[0] : null;
  if (!user) { await rollback(); return S.send(res, ins.status === 409 ? 409 : 502, { error: ins.status === 409 ? 'Email sudah terdaftar. Silakan login.' : 'Gagal membuat akun. Coba lagi.' }); }

  await S.sb('PATCH', `activation_tokens?id=eq.${S.q(tok.id)}`, { used_by_user_id: user.id }, 'return=minimal');

  // 4) Hanya setelah token berhasil diaktivasi: pesanan pemilik token ini berubah menjadi 'terdaftar'.
  //    Memesan saja TIDAK mendaftarkan email; status ini satu-satunya penanda aktivasi.
  const mark = await S.sb('PATCH', `orders?token_code=eq.${S.q(token)}&status=neq.terdaftar`,
    { status: 'terdaftar', updated_at: new Date().toISOString() }, 'return=minimal');
  if (!mark.ok) console.error('order mark terdaftar gagal (non-fatal):', mark.status);
  S.setSessionCookie(res, user);
  const prof = await publicProfile(user);
  prof.user.groom_name = groom; prof.user.bride_name = bride;
  return S.send(res, 201, prof);
}

async function changePassword(req, res, b) {
  const me = await S.getSessionUser(req);
  if (!me) return S.send(res, 401, { error: 'Sesi berakhir. Silakan login ulang.' });
  if (await S.rateLimitP(`chpw:${me.id}`, 5, 15 * 60e3)) return S.send(res, 429, { error: 'Terlalu banyak percobaan.' });
  const v = await verifyPassword(me, typeof b.current_password === 'string' ? b.current_password : '');
  if (!v.ok) return S.send(res, 403, { error: 'Kata sandi saat ini tidak sesuai.' });
  const pp = passwordProblem(b.new_password); if (pp) return S.send(res, 400, { error: pp });
  const hash = await bcrypt.hash(b.new_password, COST);
  const u = await S.sb('PATCH', `users?id=eq.${S.q(me.id)}`, { password_hash: hash }, 'return=minimal');
  if (!u.ok) return S.send(res, 502, { error: 'Gagal menyimpan kata sandi.' });
  me.password_hash = hash;
  S.setSessionCookie(res, me); // sesi lain otomatis tidak valid (pv berubah)
  return S.send(res, 200, { ok: true });
}

async function adminSetPassword(req, res, b) {
  const me = await S.getSessionUser(req);
  if (!me || me.role !== 'admin') return S.send(res, 403, { error: 'Akses ditolak.' });
  const pp = passwordProblem(b.new_password); if (pp) return S.send(res, 400, { error: pp });
  const id = clean(b.user_id, 64);
  if (!/^[0-9a-fA-F-]{8,64}$/.test(id)) return S.send(res, 400, { error: 'ID pengguna tidak valid.' });
  const hash = await bcrypt.hash(b.new_password, COST);
  const u = await S.sb('PATCH', `users?id=eq.${S.q(id)}`, { password_hash: hash }, 'return=minimal');
  console.log(JSON.stringify({ evt: 'admin_set_password', admin: me.id, target: id, at: new Date().toISOString() }));
  return u.ok ? S.send(res, 200, { ok: true }) : S.send(res, 502, { error: 'Gagal menyimpan.' });
}

async function adminCreateUser(req, res, b) {
  const me = await S.getSessionUser(req);
  if (!me || me.role !== 'admin') return S.send(res, 403, { error: 'Akses ditolak.' });
  const name = S.noTags(clean(b.name, 100)), email = clean(b.email, 254).toLowerCase();
  const role = b.role === 'admin' ? 'admin' : 'user';
  const date = b.wedding_date ? clean(b.wedding_date, 10) : null;
  if (!name || !EMAIL_RE.test(email)) return S.send(res, 400, { error: 'Nama atau email tidak valid.' });
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return S.send(res, 400, { error: 'Tanggal tidak valid.' });
  const pp = passwordProblem(b.new_password); if (pp) return S.send(res, 400, { error: pp });
  const hash = await bcrypt.hash(b.new_password, COST);
  const r = await S.sb('POST', 'users', { name, email, role, wedding_date: date, password_hash: hash }, 'return=minimal');
  console.log(JSON.stringify({ evt: 'admin_create_user', admin: me.id, role, at: new Date().toISOString() }));
  if (r.status === 409) return S.send(res, 409, { error: 'Email sudah terdaftar.' });
  return r.ok ? S.send(res, 201, { ok: true }) : S.send(res, 502, { error: 'Gagal membuat akun.' });
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const me = await S.getSessionUser(req);
      if (!me) return S.send(res, 401, { error: 'Belum login.' });
      return S.send(res, 200, await publicProfile(me));
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return S.send(res, 405, { error: 'Method not allowed' }); }
    if (!S.sameOrigin(req)) return S.send(res, 403, { error: 'Permintaan ditolak.' });
    const b = await S.readJson(req);
    if (!b || typeof b !== 'object') return S.send(res, 400, { error: 'Permintaan tidak valid.' });
    switch (b.action) {
      case 'login': return await login(req, res, b);
      case 'register': return await register(req, res, b);
      case 'logout': S.clearSessionCookie(res); return S.send(res, 200, { ok: true });
      case 'change_password': return await changePassword(req, res, b);
      case 'admin_create_user': return await adminCreateUser(req, res, b);
      case 'admin_set_password': return await adminSetPassword(req, res, b);
      default: return S.send(res, 400, { error: 'Aksi tidak dikenal.' });
    }
  } catch (e) {
    console.error('auth error:', e && e.message); // tanpa stack/PII ke klien
    return S.send(res, 500, { error: 'Terjadi kesalahan server.' });
  }
};
