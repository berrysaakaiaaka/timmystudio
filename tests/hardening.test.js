'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');
process.env.SESSION_SECRET = 'x'.repeat(48);

// bcryptjs tidak terpasang di lingkungan uji offline: pakai pengganti deterministik (tes ini menguji alur, bukan bcrypt).
const fakeBcrypt = {
  hashSync: (p) => '$2a$12$' + Buffer.from(String(p)).toString('base64'),
  hash: async (p) => fakeBcrypt.hashSync(p),
  compare: async (p, h) => h === fakeBcrypt.hashSync(p)
};
const origLoad = Module._load;
Module._load = function (req, ...a) { return req === 'bcryptjs' ? fakeBcrypt : origLoad.call(this, req, ...a); };
const S = require('../api/_lib/security');
const auth = require('../api/auth');
Module._load = origLoad;

let calls, users, rpc;
S.sb = async (method, p, body) => {
  if (p.startsWith('rpc/')) { const fn = p.slice(4); calls.push({ method, path: p, body }); return rpc(fn, body); }
  calls.push({ method, path: p, body });
  if (p.startsWith('users?email=')) { const e = decodeURIComponent(p.match(/email=eq\.([^&]+)/)[1]); return { ok: true, status: 200, data: users.filter((u) => u.email === e) }; }
  if (p.startsWith('weddings?')) return { ok: true, status: 200, data: [] };
  if (p.startsWith('activation_tokens?token_code=')) return { ok: true, status: 200, data: [{ id: 't1' }] };
  if (method === 'POST' && p.startsWith('users')) return { ok: true, status: 201, data: [{ id: 'new1', ...body }] };
  return { ok: true, status: 200, data: [] };
};
async function post(body, ip = '8.8.8.' + Math.floor(Math.random() * 250)) {
  calls = [];
  const req = { method: 'POST', headers: { host: 'timmystudio.web.id', origin: 'https://timmystudio.web.id', 'x-forwarded-for': ip }, body };
  const out = { status: 0, json: null, headers: {} };
  const res = { setHeader(k, v) { out.headers[k] = v; }, status(c) { out.status = c; return this; }, json(j) { out.json = j; return this; } };
  await auth(req, res);
  return out;
}

test('pembatas persisten: memakai RPC bila tersedia; jatuh ke memori bila tidak', async () => {
  rpc = (fn) => ({ ok: true, status: 200, data: fn === 'rl_hit' ? true : false });
  calls = [];
  assert.equal(await S.rateLimitP('k:' + Math.random(), 3, 1000), true, 'hasil RPC dipakai');
  assert.match(calls[0].path, /^rpc\/rl_hit$/);
  assert.equal(calls[0].body.p_limit, 3); assert.equal(calls[0].body.p_window_s, 1);
  assert.doesNotMatch(calls[0].body.p_key, /k:/, 'kunci di-hash (tidak ada email/IP mentah di DB)');
  rpc = () => ({ ok: false, status: 404, data: null });
  const k = 'mem:' + Math.random();
  for (let i = 0; i < 3; i++) assert.equal(await S.rateLimitP(k, 3, 1000), false);
  assert.equal(await S.rateLimitP(k, 3, 1000), true, 'fallback memori tetap membatasi');
});

test('login: terkunci (RPC peek=true) -> 429 tanpa menyentuh tabel users', async () => {
  rpc = (fn) => ({ ok: true, status: 200, data: fn === 'rl_peek' });
  users = [];
  const r = await post({ action: 'login', email: 'a@b.co', password: 'Passw0rd1' });
  assert.equal(r.status, 429);
  assert.ok(!calls.some((c) => c.path.startsWith('users')));
});

test('login: 5 gagal -> terkunci (fallback memori); sukses mereset; pesan generik', async () => {
  rpc = () => ({ ok: false, status: 404, data: null });
  users = [{ id: 'u1', email: 'rani@b.co', role: 'user', password_hash: fakeBcrypt.hashSync('Benar123') }];
  const ip = '3.3.3.3';
  for (let i = 0; i < 5; i++) {
    const r = await post({ action: 'login', email: 'rani@b.co', password: 'salah' + i }, ip);
    assert.equal(r.status, 401); assert.equal(r.json.error, 'Email atau kata sandi salah.');
  }
  assert.equal((await post({ action: 'login', email: 'rani@b.co', password: 'Benar123' }, ip)).status, 429, 'kata sandi benar pun ditolak saat terkunci');
  const unk = await post({ action: 'login', email: 'nobody@b.co', password: 'x' }, '3.3.3.4');
  assert.equal(unk.status, 401); assert.equal(unk.json.error, 'Email atau kata sandi salah.');
  const ok = await post({ action: 'login', email: 'rani@b.co', password: 'Benar123' }, '3.3.3.5');
  assert.equal(ok.status, 429, 'kunci per-email masih aktif dari IP lain');
});

test('register: tanda kurung sudut pada nama dinetralkan; role selalu user', async () => {
  rpc = () => ({ ok: false, status: 404, data: null });
  users = [];
  const r = await post({ action: 'register', token_code: 'abc12345', full_name: "<img src=x onerror=alert(1)>'); evil", email: 'baru@b.co', groom_name: '<b>A', bride_name: 'B>', wedding_date: '2027-01-01', password: 'Passw0rd1' });
  assert.equal(r.status, 201);
  const ins = calls.find((c) => c.method === 'POST' && c.path.startsWith('users'));
  assert.ok(ins); assert.equal(ins.body.role, 'user');
  assert.doesNotMatch(ins.body.name, /[<>]/);
  assert.match(ins.body.name, /\uFF1Cimg/);
  assert.doesNotMatch(r.json.user.groom_name + r.json.user.bride_name, /[<>]/);
});

test('data.js RSVP: nama & ucapan anon dinetralkan (<,>)', async () => {
  const data = require('../api/data');
  const seen = [];
  S.getSessionUser = async () => null;
  S.sb = async (m, p, b) => {
    if (p.startsWith('rpc/')) return { ok: false, status: 404, data: null };
    if (p.startsWith('weddings?id=eq.')) return { ok: true, status: 200, data: [{ id: 'w1', user_id: 'u1', is_published: true }] };
    seen.push({ m, p, b }); return { ok: true, status: 201, data: [] };
  };
  const req = { method: 'POST', headers: { host: 'timmystudio.web.id', origin: 'https://timmystudio.web.id', 'x-forwarded-for': '4.4.4.4' },
    body: { table: 'guests', op: 'insert', payload: { wedding_id: 'aaaaaaaa-1111-2222-3333-444444444444', name: "');alert(1);//<svg onload=1>", wish_message: 'Selamat <3 <script>x</script>', rsvp_status: 'hadir' } } };
  const out = { status: 0 };
  await data(req, { setHeader() {}, status(c) { out.status = c; return this; }, json() { return this; } });
  assert.equal(out.status, 200);
  const w = seen.find((c) => c.m === 'POST');
  assert.doesNotMatch(JSON.stringify(w.b), /[<>]/);
  assert.match(w.b.wish_message, /\uFF1C3/);
});

/* ---- regresi XSS: pola yang pernah dieksploitasi tidak boleh kembali ---- */
function sources() {
  const out = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      if (['node_modules', '.git', 'tests', '.agent'].includes(f.name)) continue;
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p); else if (/\.(html|js)$/.test(f.name)) out.push(p);
    }
  })(path.join(__dirname, '..'));
  return out;
}
test('handler inline tidak menyisipkan data ke dalam string JS (injeksi onclick)', () => {
  const offenders = [];
  for (const f of sources()) {
    const t = fs.readFileSync(f, 'utf8');
    for (const m of t.matchAll(/on(?:click|change|input|error|load)=\\?"([^"]*)"/g)) {
      const attr = m[1];
      // a) ${escapeHtml(...)} di dalam literal '...' pada JS: escape HTML tidak melindungi konteks JS
      if (/'\$\{\s*escapeHtml\(/.test(attr)) offenders.push(`${path.relative(process.cwd(), f)}: ${attr.slice(0, 80)}`);
      // b) '${ekspresi}' selain id (uuid/angka) milik sistem
      for (const q of attr.matchAll(/'\$\{([^}]+)\}'/g)) if (!/^[A-Za-z_.]*\bid$|^idx$/.test(q[1].trim()) && !/^document\.|^ph-/.test(q[1])) offenders.push(`${path.relative(process.cwd(), f)}: '\${${q[1]}}'`);
    }
  }
  assert.deepEqual(offenders, []);
});
test('invitation-core: URL foto lewat _invSafeUrl, tidak masuk onclick mentah', () => {
  const t = fs.readFileSync(path.join(__dirname, '../assets/js/invitation-core.js'), 'utf8');
  assert.doesNotMatch(t, /openLightbox\('\$\{/);
  assert.match(t, /function _invSafeUrl/);
  const m = t.match(/function _invSafeUrl[\s\S]*?\n}\n/)[0];
  const f = new Function(m + '; return _invSafeUrl;')();
  assert.equal(f('javascript:alert(1)'), '');
  assert.equal(f("https://a.co/x'+alert(1)+'"), '');
  assert.equal(f('//evil.test/x.png'), '');
  assert.equal(f('https://a.co/x.png'), 'https://a.co/x.png');
  assert.equal(f('/assets/img/a.png'), '/assets/img/a.png');
});
test('tidak ada saran mematikan RLS di klien; tidak ada kunci rahasia tertanam di source', () => {
  for (const f of sources()) {
    const t = fs.readFileSync(f, 'utf8');
    if (/\.bak$/.test(f)) continue;
    assert.doesNotMatch(t, /DISABLE ROW LEVEL SECURITY/i, f);
    assert.doesNotMatch(t, /sb_secret_[A-Za-z0-9_-]{10,}/, f);
    assert.doesNotMatch(t, /const API_KEY\s*=\s*"[A-Za-z0-9_-]{24,}"/, f);
  }
});
