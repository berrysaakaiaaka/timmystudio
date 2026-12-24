'use strict';
const test = require('node:test');
const assert = require('node:assert');

const S = require('../api/_lib/security');
S.sb = async () => ({ ok: false }); // rate limit memakai pembatas memori
const AI = require('../api/_lib/ai-provider');
const handler = require('../api/ai-agent');
AI._setSleep(async () => {});

let calls = [];
const fake = (...steps) => {
  calls = [];
  AI._setClient({ models: { generateContent: async (p) => {
    calls.push(p);
    const s = steps[Math.min(calls.length - 1, steps.length - 1)];
    if (s instanceof Error) throw s;
    return s;
  } } });
};
const fail = (status, name) => Object.assign(new Error('rahasia-kunci'), { status, name: name || 'ApiError' });

let ip = 0;
async function call(body, { method = 'POST', headers = {} } = {}) {
  const out = {};
  const res = { setHeader() {}, status(c) { out.status = c; return this; }, json(j) { out.body = j; return this; } };
  await handler({ method, body, socket: {}, headers: { host: 'a.test', origin: 'https://a.test', 'x-forwarded-for': `10.0.0.${++ip}`, ...headers } }, res);
  return out;
}
const msg = (extra) => ({ text: 'Berapa harganya?', sessionId: 'inv-abc12345', knowledge: 'Harga: Rp1', ...extra });

test('berhasil: system instruction, model, dan data terkirim', async () => {
  fake({ text: ' Halo ' });
  const r = await call(msg());
  assert.deepStrictEqual([r.status, r.body.reply], [200, 'Halo']);
  assert.match(calls[0].config.systemInstruction, /Timmy Studio/);
  assert.strictEqual(calls[0].model, 'gemini-3.5-flash-lite');
  assert.match(calls[0].contents.at(-1).parts[0].text, /Harga: Rp1/);
});

test('multi-turn: riwayat berselang-seling, sampah dibuang, diakhiri user', async () => {
  fake({ text: 'ok' });
  await call(msg({ history: [{ role: 'bot', text: 'sapaan' }, { role: 'system', text: 'x' }, null,
    { role: 'user', text: 'a' }, { role: 'bot', text: 'b' }, { role: 'user', text: 'menggantung' }] }));
  assert.deepStrictEqual(calls[0].contents.map((c) => c.role), ['user', 'model', 'user']);
});

test('respons kosong, tidak valid, dan diblokir ditolak', async () => {
  for (const res of [{ text: '' }, {}, null, { text: 'x', candidates: [{ finishReason: 'SAFETY' }] }]) {
    fake(res);
    assert.strictEqual((await call(msg())).status, 502);
  }
});

test('error sementara diulang lalu berhasil', async () => {
  fake(fail(503), { text: 'pulih' });
  assert.strictEqual((await call(msg())).body.reply, 'pulih');
  assert.strictEqual(calls.length, 2);
});

test('rate limit dan timeout: 3 percobaan, status sesuai', async () => {
  fake(fail(429));
  assert.strictEqual((await call(msg())).status, 429);
  assert.strictEqual(calls.length, 3);
  fake(fail(undefined, 'TimeoutError'));
  assert.strictEqual((await call(msg())).status, 504);
});

test('kunci ditolak: tanpa retry dan tanpa bocor di log/respons', async (t) => {
  const logs = [];
  t.mock.method(console, 'error', (...a) => logs.push(a.join(' ')));
  fake(fail(403));
  const r = await call(msg());
  assert.strictEqual(r.status, 502);
  assert.strictEqual(calls.length, 1);
  assert.doesNotMatch(logs.join() + JSON.stringify(r.body), /rahasia-kunci/);
});

test('tanpa GEMINI_API_KEY: 503, tidak crash', async () => {
  AI._setClient(null);
  delete process.env.GEMINI_API_KEY;
  assert.strictEqual((await call(msg())).status, 503);
});

test('akses: asal lain, metode, input, dan batas laju ditolak', async () => {
  fake({ text: 'ok' });
  assert.strictEqual((await call(msg(), { headers: { origin: 'https://jahat.test' } })).status, 403);
  assert.strictEqual((await call(msg(), { method: 'GET' })).status, 405);
  assert.strictEqual((await call(msg({ text: 'a'.repeat(301) }))).status, 400);
  assert.strictEqual((await call(msg({ sessionId: 'x' }))).status, 400);
  let last;
  for (let i = 0; i < 21; i++) last = await call(msg(), { headers: { 'x-forwarded-for': '10.9.9.9' } });
  assert.strictEqual(last.status, 429);
});
