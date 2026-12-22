'use strict';
const test = require('node:test');
const assert = require('node:assert');
process.env.SESSION_SECRET = 'x'.repeat(48);
const S = require('../api/_lib/security');
const handler = require('../api/orders');

let calls, usersRows, orderRows = [], phoneRows = [];
S.sb = async (method, path, body) => {
  if (path.startsWith('rpc/')) return { ok: false, status: 404, data: null }; // pembatas persisten belum dipasang -> pembatas memori
  calls.push({ method, path, body });
  if (path.startsWith('users?email=')) return { ok: true, status: 200, data: usersRows };
  if (path.startsWith('users?or=')) return { ok: true, status: 200, data: phoneRows };
  if (path.startsWith('orders?customer_wa=')) return { ok: true, status: 200, data: orderRows };
  if (path.startsWith('site_settings')) return { ok: true, status: 200, data: [{ normal_price: 100000, discount_price: 0 }] };
  return { ok: true, status: 201, data: [] };
};
async function post(body) {
  calls = [];
  const req = { method: 'POST', headers: { host: 'timmystudio.web.id', origin: 'https://timmystudio.web.id', 'x-forwarded-for': '7.7.7.' + Math.floor(Math.random() * 250) }, body };
  const out = { status: 0, json: null };
  const res = { setHeader() {}, status(c) { out.status = c; return this; }, json(j) { out.json = j; return this; } };
  await handler(req, res);
  return out;
}
const base = { order_code: 'MB-261214-ABCD', customer_name: 'Rani', customer_wa: '6281234567890', package_name: 'Paket Lengkap Pengantin' };

test('pesanan dengan email yang sudah terdaftar ditolak dan tidak disimpan', async () => {
  usersRows = [{ id: 'u1' }];
  const r = await post({ ...base, customer_email: 'Rani@Example.com' });
  assert.equal(r.status, 409);
  assert.equal(r.json.code, 'email_registered');
  assert.ok(calls.some((c) => c.path.startsWith('users?email=eq.rani')), 'email dicek dalam huruf kecil');
  assert.ok(!calls.some((c) => c.method === 'POST'), 'tidak ada pesanan yang ditulis');
});

test('email belum terdaftar atau kosong: pesanan tersimpan dengan status menunggu_konfirmasi', async () => {
  usersRows = [];
  let r = await post({ ...base, customer_email: 'baru@example.com' });
  assert.equal(r.status, 201);
  const ins = calls.find((c) => c.method === 'POST');
  assert.equal(ins.body.status, 'menunggu_konfirmasi');
  r = await post({ ...base, order_code: 'MB-261214-ABCE' });
  assert.equal(r.status, 201);
  assert.ok(!calls.some((c) => c.path.startsWith('users?email=')), 'tanpa email tidak ada pengecekan email');
});

test('nomor WhatsApp yang sudah terdaftar (pesanan terdaftar atau users.phone) ditolak', async () => {
  usersRows = []; phoneRows = []; orderRows = [{ id: 'o1' }];
  let r = await post({ ...base, order_code: 'MB-261214-WAA1', customer_email: 'x@example.com' });
  assert.equal(r.status, 409); assert.equal(r.json.code, 'wa_registered');
  assert.ok(calls.some((c) => c.path.includes('status=eq.terdaftar')));
  assert.ok(!calls.some((c) => c.method === 'POST'));
  orderRows = []; phoneRows = [{ id: 'u1' }];
  r = await post({ ...base, order_code: 'MB-261214-WAA2' });
  assert.equal(r.status, 409); assert.equal(r.json.code, 'wa_registered');
  const qu = calls.find((c) => c.path.startsWith('users?or='));
  assert.ok(qu.path.includes('phone.eq.6281234567890') && qu.path.includes('phone.eq.081234567890') && qu.path.includes('phone.eq.%2B6281234567890'));
  phoneRows = [];
});

test('format nomor harus seluler Indonesia (628...)', async () => {
  usersRows = []; phoneRows = []; orderRows = [];
  for (const wa of ['62211234567', '6281234', '1234567890', '62812345678901234']) {
    const r = await post({ ...base, order_code: 'MB-261214-FMT1', customer_wa: wa });
    assert.equal(r.status, 400, wa);
  }
  const ok = await post({ ...base, order_code: 'MB-261214-FMT2', customer_wa: '628123456789' });
  assert.equal(ok.status, 201);
});
