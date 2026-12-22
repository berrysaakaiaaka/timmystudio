'use strict';
const test = require('node:test');
const assert = require('node:assert');
process.env.SESSION_SECRET = 'x'.repeat(48);
const S = require('../api/_lib/security');
const handler = require('../api/data');

let calls, session, wedding;
S.getSessionUser = async () => session;
S.sb = async (method, path, body) => {
  if (path.startsWith('rpc/')) return { ok: false, status: 404, data: null };
  calls.push({ method, path, body });
  if (path.startsWith('weddings?id=eq.')) return { ok: true, status: 200, data: wedding ? [wedding] : [] };
  if (path.startsWith('weddings?user_id=eq.')) return { ok: true, status: 200, data: wedding && wedding.is_published ? [{ id: 'w1' }] : [] };
  if (path.startsWith('users')) return { ok: true, status: 200, data: [{ id: 'u1', name: 'A', password_hash: 'SECRET' }] };
  return { ok: true, status: 200, data: [{ id: 1 }] };
};
async function call(body, ip = '9.9.9.' + Math.floor(Math.random() * 250)) {
  calls = [];
  const req = { method: 'POST', headers: { host: 'timmystudio.web.id', origin: 'https://timmystudio.web.id', 'x-forwarded-for': ip }, body };
  let out = { status: 0, json: null };
  const res = { setHeader() {}, status(c) { out.status = c; return this; }, json(j) { out.json = j; return this; } };
  await handler(req, res);
  return { ...out, calls };
}
const USER = { id: 'u1', role: 'user' }, ADMIN = { id: 'a1', role: 'admin' };
const q = (o) => ({ table: 'weddings', op: 'select', columns: '*', filters: [], order: [], ...o });

test('anon tidak bisa baca users / activation_tokens / orders / daftar guests', async () => {
  session = null; wedding = { id: 'w1', user_id: 'u1', is_published: true };
  assert.equal((await call(q({ table: 'users' }))).status, 403);
  assert.equal((await call(q({ table: 'activation_tokens' }))).status, 400);
  assert.equal((await call(q({ table: 'orders' }))).status, 400);
  assert.equal((await call(q({ table: 'guests', filters: [{ c: 'wedding_id', o: 'eq', v: 'w1' }] }))).status, 401);
  assert.equal((await call(q({ table: 'weddings' }))).status, 401);
});

test('anon baca undangan terbit by slug; dipaksa is_published', async () => {
  session = null;
  const r = await call(q({ filters: [{ c: 'slug', o: 'eq', v: 'a-b' }] }));
  assert.equal(r.status, 200);
  assert.match(r.calls[0].path, /is_published=eq\.true/);
});

test('anon tidak bisa menulis tabel mana pun', async () => {
  session = null;
  for (const t of ['weddings', 'templates', 'site_settings', 'users', 'planner_budgets']) {
    for (const op of ['update', 'delete', 'insert']) {
      const r = await call({ table: t, op, filters: [{ c: 'id', o: 'eq', v: 1 }], payload: { name: 'x' } });
      assert.ok([401, 403].includes(r.status), `${t}.${op} -> ${r.status}`);
    }
  }
});

test('user: filter kepemilikan dipaksa, user_id dari klien diabaikan', async () => {
  session = USER;
  const r = await call(q({ table: 'planner_budgets', filters: [{ c: 'user_id', o: 'eq', v: 'victim' }] }));
  assert.equal(r.status, 200);
  assert.match(r.calls[0].path, /user_id=eq\.u1/);
  assert.doesNotMatch(r.calls[0].path, /victim/);
});

test('user: insert memaksa user_id sesi (anti mass assignment)', async () => {
  session = USER;
  const r = await call({ table: 'planner_items', op: 'insert', payload: [{ user_id: 'victim', id: 'x', title: 't' }], returning: '*' });
  assert.equal(r.status, 200);
  assert.equal(r.calls[0].body[0].user_id, 'u1');
  assert.equal('id' in r.calls[0].body[0], false);
});

test('user tidak bisa mengubah role / email / password_hash sendiri', async () => {
  session = USER;
  for (const k of ['role', 'email', 'password_hash', 'expires_at']) {
    const r = await call({ table: 'users', op: 'update', filters: [{ c: 'id', o: 'eq', v: 'u1' }], payload: { [k]: 'x' } });
    assert.equal(r.status, 403, k);
  }
  const ok = await call({ table: 'users', op: 'update', filters: [{ c: 'id', o: 'eq', v: 'u1' }], payload: { name: 'Baru' } });
  assert.equal(ok.status, 200);
});

test('user tidak bisa mengubah/menghapus user lain atau meminta password_hash', async () => {
  session = USER;
  assert.equal((await call({ table: 'users', op: 'update', filters: [{ c: 'id', o: 'eq', v: 'other' }], payload: { name: 'x' } })).status, 403);
  assert.equal((await call({ table: 'users', op: 'delete', filters: [{ c: 'id', o: 'eq', v: 'u1' }] })).status, 403);
  assert.equal((await call(q({ table: 'users', columns: 'id,password_hash', filters: [{ c: 'id', o: 'eq', v: 'u1' }] }))).status, 403);
});

test('users select membuang password_hash dari respons', async () => {
  session = USER;
  const r = await call(q({ table: 'users', filters: [{ c: 'id', o: 'eq', v: 'u1' }] }));
  assert.equal(r.status, 200);
  assert.equal('password_hash' in r.json.data[0], false);
});

test('user tidak bisa menulis templates / site_settings', async () => {
  session = USER;
  assert.equal((await call({ table: 'templates', op: 'update', filters: [{ c: 'id', o: 'eq', v: 1 }], payload: { name: 'x' } })).status, 403);
  assert.equal((await call({ table: 'site_settings', op: 'update', filters: [{ c: 'id', o: 'eq', v: 1 }], payload: { discount_price: 1 } })).status, 403);
});

const W1 = 'aaaaaaaa-0000-4000-8000-000000000001', W9 = 'aaaaaaaa-0000-4000-8000-000000000009';

test('user tidak bisa menambah guest ke wedding milik orang lain', async () => {
  session = USER; wedding = { id: W9, user_id: 'victim', is_published: false };
  const r = await call({ table: 'guests', op: 'update', filters: [{ c: 'id', o: 'eq', v: 5 }], payload: { wedding_id: W9, name: 'x' } });
  assert.equal(r.status, 403);
  const ins = await call({ table: 'guests', op: 'insert', payload: [{ wedding_id: W9, name: 'x' }] });
  assert.ok(ins.status === 403, 'insert ke wedding orang lain harus ditolak, dapat ' + ins.status);
});

test('user boleh menambah guest ke wedding miliknya', async () => {
  session = USER; wedding = { id: W1, user_id: 'u1', is_published: false };
  const r = await call({ table: 'guests', op: 'insert', payload: [{ wedding_id: W1, name: 'Sari' }] });
  assert.equal(r.status, 200);
  assert.equal(r.calls.at(-1).body[0].user_id, 'u1');
});

test('RSVP publik: field dibatasi, user_id & default dari server, pax dibatasi', async () => {
  session = null; wedding = { id: W1, user_id: 'owner', is_published: true };
  const r = await call({ table: 'guests', op: 'insert', payload: [{ wedding_id: W1, user_id: 'evil', name: 'Budi', rsvp_status: 'hadir', confirmed_pax: 99, wish_message: 'Selamat', role: 'admin' }] });
  assert.equal(r.status, 200);
  const sent = r.calls.at(-1).body;
  assert.equal(sent.user_id, 'owner');
  assert.equal(sent.confirmed_pax, 20);
  assert.equal('role' in sent, false);
});

test('RSVP publik ditolak untuk undangan belum terbit & status tak valid', async () => {
  session = null; wedding = { id: W1, user_id: 'owner', is_published: false };
  assert.equal((await call({ table: 'guests', op: 'insert', payload: [{ wedding_id: W1, name: 'B', rsvp_status: 'hadir' }] })).status, 403);
  wedding = { id: W1, user_id: 'owner', is_published: true };
  assert.equal((await call({ table: 'guests', op: 'insert', payload: [{ wedding_id: W1, name: 'B', rsvp_status: 'hack' }] })).status, 400);
});

test('RSVP update publik wajib menyertakan wedding_id & hanya field RSVP', async () => {
  session = null; wedding = { id: W1, user_id: 'owner', is_published: true };
  const ok = await call({ table: 'guests', op: 'update', filters: [{ c: 'id', o: 'eq', v: 7 }, { c: 'wedding_id', o: 'eq', v: W1 }], payload: { rsvp_status: 'hadir', confirmed_pax: 2 } });
  assert.equal(ok.status, 200);
  const evil = await call({ table: 'guests', op: 'update', filters: [{ c: 'id', o: 'eq', v: 7 }, { c: 'wedding_id', o: 'eq', v: W1 }], payload: { name: 'ganti', user_id: 'x' } });
  assert.equal(evil.status, 401);
  const noWedding = await call({ table: 'guests', op: 'update', filters: [{ c: 'id', o: 'eq', v: 7 }], payload: { rsvp_status: 'hadir' } });
  assert.equal(noWedding.status, 401);
});

test('lookup tamu publik: wildcard dibuang, tidak bisa daftar semua tamu', async () => {
  session = null; wedding = { id: W1, user_id: 'owner', is_published: true };
  const r = await call({ table: 'guests', op: 'select', columns: 'id, name', filters: [{ c: 'wedding_id', o: 'eq', v: W1 }, { c: 'name', o: 'ilike', v: '%%' }] });
  assert.equal(r.status, 400);
  const r2 = await call({ table: 'guests', op: 'select', columns: 'id,name', filters: [{ c: 'wedding_id', o: 'eq', v: W1 }, { c: 'name', o: 'ilike', v: 'Bu%di' }] });
  assert.equal(r2.status, 200);
  assert.match(r2.calls.at(-1).path, /name=ilike\.Budi/);
  const all = await call({ table: 'guests', op: 'select', columns: 'id,name', filters: [{ c: 'wedding_id', o: 'eq', v: W1 }] });
  assert.equal(all.status, 401);
});

test('buku tamu publik: kolom dibatasi, limit <= 50', async () => {
  session = null; wedding = { id: W1, user_id: 'owner', is_published: true };
  const f = [{ c: 'wedding_id', o: 'eq', v: W1 }, { c: 'wish_message', o: 'not_is', v: null }];
  assert.equal((await call({ table: 'guests', op: 'select', columns: 'id,name,wish_message', filters: f, limit: 30 })).status, 200);
  assert.equal((await call({ table: 'guests', op: 'select', columns: 'id,name,phone_wa', filters: f, limit: 30 })).status, 401);
  assert.equal((await call({ table: 'guests', op: 'select', columns: 'id,name,wish_message', filters: f, limit: 5000 })).status, 401);
});

test('admin: akses penuh, tapi tidak bisa ubah role/hapus akun sendiri; update wajib filter', async () => {
  session = ADMIN;
  assert.equal((await call(q({ table: 'users' }))).status, 200);
  assert.equal((await call({ table: 'users', op: 'delete', filters: [{ c: 'id', o: 'eq', v: 'a1' }] })).status, 403);
  assert.equal((await call({ table: 'users', op: 'update', filters: [{ c: 'id', o: 'eq', v: 'a1' }], payload: { role: 'user' } })).status, 403);
  assert.equal((await call({ table: 'users', op: 'update', filters: [{ c: 'id', o: 'eq', v: 'u9' }], payload: { role: 'admin' } })).status, 200);
  assert.equal((await call({ table: 'weddings', op: 'delete', filters: [] })).status, 400);
  assert.equal((await call({ table: 'users', op: 'update', filters: [{ c: 'id', o: 'eq', v: 'u9' }], payload: { password_hash: 'x' } })).status, 403);
});

test('injeksi lewat nama kolom/operator/nilai ditolak atau di-encode', async () => {
  session = USER;
  assert.equal((await call(q({ table: 'planner_items', filters: [{ c: 'id;drop', o: 'eq', v: 1 }] }))).status, 400);
  assert.equal((await call(q({ table: 'planner_items', filters: [{ c: 'id', o: 'sql', v: 1 }] }))).status, 400);
  assert.equal((await call(q({ table: 'planner_items', columns: '*,users(*)' }))).status, 400);
  const r = await call(q({ table: 'planner_items', filters: [{ c: 'title', o: 'eq', v: 'a&user_id=eq.victim' }] }));
  assert.equal(r.status, 200);
  assert.doesNotMatch(r.calls[0].path, /&user_id=eq\.victim/);
});

test('slug undangan milik orang lain tidak bisa dibaca bila belum terbit; pratinjau pemilik boleh', async () => {
  session = USER;
  const r = await call(q({ filters: [{ c: 'slug', o: 'eq', v: 'x' }] }));
  assert.match(r.calls[0].path, /or=\(is_published\.eq\.true,user_id\.eq\.u1\)/);
});
