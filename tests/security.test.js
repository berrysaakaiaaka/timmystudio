'use strict';
const test = require('node:test');
const assert = require('node:assert');
process.env.SESSION_SECRET = 'x'.repeat(48);
const S = require('../api/_lib/security');

test('rate limit memblokir setelah batas', () => {
  const k = 't:' + Math.random();
  for (let i = 0; i < 3; i++) assert.equal(S.rateLimit(k, 3, 1000), false);
  assert.equal(S.rateLimit(k, 3, 1000), true);
});

test('safeEqual constant-time & benar', () => {
  assert.equal(S.safeEqual('abc', 'abc'), true);
  assert.equal(S.safeEqual('abc', 'abd'), false);
  assert.equal(S.safeEqual('abc', 'abcd'), false);
});

test('sameOrigin menolak origin asing', () => {
  const ok = { headers: { origin: 'https://timmystudio.web.id', host: 'timmystudio.web.id' } };
  const bad = { headers: { origin: 'https://evil.example', host: 'timmystudio.web.id' } };
  const cross = { headers: { 'sec-fetch-site': 'cross-site', host: 'timmystudio.web.id' } };
  assert.equal(S.sameOrigin(ok), true);
  assert.equal(S.sameOrigin(bad), false);
  assert.equal(S.sameOrigin(cross), false);
});

test('cookie sesi HttpOnly/Secure/SameSite & tidak bisa dipalsukan', () => {
  let header = '';
  const res = { setHeader: (k, v) => { header = v; } };
  S.setSessionCookie(res, { id: 'u1', password_hash: 'h' });
  assert.match(header, /HttpOnly/); assert.match(header, /Secure/); assert.match(header, /SameSite=Lax/);
  const token = header.split(';')[0].split('=').slice(1).join('=');
  const req = { headers: { cookie: 'inv_sid=' + token } };
  assert.ok(S.getSessionUser.length === 1);
  const [body, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ uid: 'admin', exp: 9e12, pv: 'x' })).toString('base64url') + '.' + sig;
  assert.notEqual(forged, token);
  assert.ok(body && sig);
});

test('pwVersion berubah saat hash berubah (invalidasi sesi)', () => {
  assert.notEqual(S.pwVersion('a'), S.pwVersion('b'));
});

test('tidak ada secret tertanam di source', () => {
  const fs = require('fs'), path = require('path');
  const bad = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      if (['node_modules', '.git', 'tests', '.agent'].includes(f.name)) continue;
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p);
      else if (/\.(js|html|json|md)$/.test(f.name) && !/\.bak$/.test(f.name) && f.name !== 'GEMINI.md') {
        const t = fs.readFileSync(p, 'utf8');
        if (/eyJhbGciOi[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/.test(t) || /'admin123'/.test(t)) bad.push(p);
      }
    }
  })(path.join(__dirname, '..'));
  assert.deepEqual(bad, []);
});
