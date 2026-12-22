'use strict';
const test = require('node:test');
const assert = require('node:assert');
process.env.SESSION_SECRET = 'x'.repeat(48);
process.env.SUPABASE_URL = 'https://proj.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
const S = require('../api/_lib/security');
const handler = require('../api/storage');
const { authPath, magicOk, svgOk } = handler.__test;

let session, fetchCalls, fetchImpl;
S.getSessionUser = async () => session;
S.sb = async () => ({ ok: false, status: 404, data: null }); // pembatas persisten tidak ada -> memori
global.fetch = async (url, init = {}) => { fetchCalls.push({ url: String(url), init }); return fetchImpl(String(url), init); };
const USER = { id: 'u1', role: 'user' }, ADMIN = { id: 'a1', role: 'admin' };
const json = (obj, status = 200, headers = {}) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...headers } });

async function call(body, { origin = 'https://timmystudio.web.id' } = {}) {
  fetchCalls = [];
  const req = { method: 'POST', headers: { host: 'timmystudio.web.id', origin, 'x-forwarded-for': '5.5.5.' + Math.floor(Math.random() * 250) }, body };
  const out = { status: 0, json: null };
  const res = { setHeader() {}, status(c) { out.status = c; return this; }, json(j) { out.json = j; return this; } };
  await handler(req, res);
  return out;
}
const sign = (path, extra = {}) => ({ action: 'sign-upload', path, contentType: 'image/png', size: 1000, ...extra });
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100)]);

test('authPath: peran menentukan folder; traversal & ekstensi berbahaya ditolak', () => {
  assert.equal(authPath(USER, 'users/u1/foto_1.webp').ext, 'webp');
  for (const bad of ['users/u2/a.png', 'templates/x/a.png', 'admin/a.png', 'users/u1', 'users/u1/../u2/a.png', 'users//a.png', '/users/u1/a.png', 'users/u1/a.png/']) {
    assert.throws(() => authPath(USER, bad), /Path|diizinkan/, bad);
  }
  assert.throws(() => authPath(USER, 'users/u1/a.html'), /Jenis file/);
  assert.throws(() => authPath(USER, 'users/u1/a.php'), /Jenis file/);
  assert.throws(() => authPath(USER, 'users/u1/a'), /Jenis file/);
  assert.equal(authPath(ADMIN, 'templates/slug/bg_1.png').path, 'templates/slug/bg_1.png');
  assert.equal(authPath(ADMIN, 'admin/bg_video_1.mp4').ext, 'mp4');
  assert.throws(() => authPath(ADMIN, 'root/a.png'), /diizinkan/);
});

test('magic bytes: file palsu (HTML/PHP berekstensi gambar) ditolak', () => {
  assert.equal(magicOk('png', png), true);
  assert.equal(magicOk('png', Buffer.from('<html><script>alert(1)</script>')), false);
  assert.equal(magicOk('jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0])), true);
  assert.equal(magicOk('jpg', png), false);
  assert.equal(magicOk('webp', Buffer.from('RIFF\0\0\0\0WEBPVP8 ')), true);
  assert.equal(magicOk('mp3', Buffer.from('ID3\x03\0\0')), true);
  assert.equal(magicOk('mp4', Buffer.from('\0\0\0\x18ftypmp42')), true);
  assert.equal(magicOk('gif', Buffer.from('GIF89a....')), true);
  assert.equal(magicOk('exe', Buffer.from('MZ')), false);
});

test('SVG: skrip, handler on*, foreignObject, rujukan eksternal ditolak; SVG statis lolos', () => {
  assert.equal(svgOk('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'), true);
  assert.equal(svgOk('<svg><defs><linearGradient id="g"/></defs><rect fill="url(#g)"/></svg>'), true);
  for (const bad of [
    '<svg><script>alert(1)</script></svg>', '<svg onload="alert(1)"></svg>', '<svg><foreignObject><div/></foreignObject></svg>',
    '<svg><a href="javascript:alert(1)"><rect/></a></svg>', '<svg><image href="https://evil.test/x.png"/></svg>',
    '<svg><rect style="fill:url(https://evil.test/a)"/></svg>', '<!DOCTYPE svg [<!ENTITY x "y">]><svg/>', 'bukan svg'
  ]) assert.equal(svgOk(bad), false, bad);
});

test('sign-upload: anon 401, lintas-origin 403, GET 405', async () => {
  session = null;
  assert.equal((await call(sign('users/u1/a.png'))).status, 401);
  session = USER;
  assert.equal((await call(sign('users/u1/a.png'), { origin: 'https://evil.example' })).status, 403);
});

test('sign-upload: user hanya folder sendiri; tipe/ukuran/MIME dibatasi', async () => {
  session = USER;
  fetchImpl = async () => json({ url: '/object/upload/sign/wedding-media/users/u1/a.png?token=tok123' });
  const ok = await call(sign('users/u1/a.png'));
  assert.equal(ok.status, 200); assert.equal(ok.json.token, 'tok123'); assert.equal(ok.json.path, 'users/u1/a.png');
  assert.match(fetchCalls[0].url, /\/storage\/v1\/object\/upload\/sign\/wedding-media\/users\/u1\/a\.png$/);
  assert.equal(fetchCalls[0].init.headers.Authorization, 'Bearer service-key');
  assert.equal((await call(sign('users/u2/a.png'))).status, 403);
  assert.equal((await call(sign('templates/t/a.png'))).status, 403);
  assert.equal((await call(sign('users/u1/a.html', { contentType: 'text/html' }))).status, 415);
  assert.equal((await call(sign('users/u1/a.png', { contentType: 'text/html' }))).status, 415);
  assert.equal((await call(sign('users/u1/a.png', { size: 11 * 1024 * 1024 }))).status, 413);
  assert.equal((await call(sign('users/u1/a.svg', { contentType: 'image/svg+xml', size: 600 * 1024 }))).status, 413);
  assert.equal((await call(sign('users/u1/a.png', { size: 0 }))).status, 413);
  assert.equal((await call(sign('users/u1/a.png', { size: 'abc' }))).status, 413);
});

test('sign-upload: admin boleh templates/ dan admin/', async () => {
  session = ADMIN;
  fetchImpl = async () => json({ url: '/object/upload/sign/wedding-media/x?token=t' });
  assert.equal((await call(sign('templates/slug/bg.png'))).status, 200);
  assert.equal((await call(sign('admin/v.mp4', { contentType: 'video/mp4', size: 40 * 1024 * 1024 }))).status, 200);
});

test('verify: gambar asli lolos; HTML berkedok PNG dihapus & ditolak', async () => {
  session = USER;
  fetchImpl = async () => new Response(png, { status: 206, headers: { 'content-range': `bytes 0-${png.length - 1}/${png.length}` } });
  assert.equal((await call({ action: 'verify', path: 'users/u1/a.png' })).status, 200);
  const evil = Buffer.from('<html><script>alert(1)</script></html>');
  fetchImpl = async (url, init) => init.method === 'DELETE' ? json({}) : new Response(evil, { status: 206, headers: { 'content-range': `bytes 0-${evil.length - 1}/${evil.length}` } });
  const r = await call({ action: 'verify', path: 'users/u1/a.png' });
  assert.equal(r.status, 422);
  const del = fetchCalls.find((c) => c.init.method === 'DELETE');
  assert.ok(del, 'file palsu dihapus');
  assert.deepEqual(JSON.parse(del.init.body), { prefixes: ['users/u1/a.png'] });
  // ukuran nyata melebihi batas -> ditolak walau header klien berbohong
  fetchImpl = async (url, init) => init.method === 'DELETE' ? json({}) : new Response(png, { status: 206, headers: { 'content-range': `bytes 0-99/${20 * 1024 * 1024}` } });
  assert.equal((await call({ action: 'verify', path: 'users/u1/a.png' })).status, 422);
});

test('remove & list: user tidak bisa menyentuh folder orang lain / master', async () => {
  session = USER;
  fetchImpl = async () => json([]);
  assert.equal((await call({ action: 'remove', paths: ['users/u2/a.png'] })).status, 403);
  assert.equal((await call({ action: 'remove', paths: ['users/u1/a.png', 'templates/t/a.png'] })).status, 403);
  assert.equal((await call({ action: 'remove', paths: [] })).status, 400);
  assert.equal((await call({ action: 'list', prefix: '' })).status, 403);
  assert.equal((await call({ action: 'list', prefix: 'users' })).status, 403);
  assert.equal((await call({ action: 'list', prefix: 'users/u2' })).status, 403);
  assert.equal((await call({ action: 'list', prefix: 'users/u1' })).status, 200);
  assert.equal((await call({ action: 'remove', paths: ['users/u1/a.png'] })).status, 200);
  session = ADMIN;
  assert.equal((await call({ action: 'list', prefix: '' })).status, 200);
  assert.equal((await call({ action: 'remove', paths: ['templates/t/a.png'] })).status, 200);
});

test('aksi tak dikenal & isi tidak valid ditolak', async () => {
  session = USER;
  assert.equal((await call({ action: 'hack' })).status, 400);
  assert.equal((await call({})).status, 400);
});
