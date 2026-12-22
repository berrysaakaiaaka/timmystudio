'use strict';
// Menjalankan config.js asli (tanpa browser) dan mengarahkan fetch('/api/data') ke handler server dengan DB tiruan.
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const fs = require('node:fs');
process.env.SESSION_SECRET = 'x'.repeat(48);
const S = require('../api/_lib/security');
const handler = require('../api/data');

const W1 = 'aaaaaaaa-0000-4000-8000-000000000001';
let session = { id: 'u1', role: 'user' }, seen;
S.getSessionUser = async () => session;
S.sb = async (method, path, body, prefer) => {
  seen = { method, path, body, prefer };
  if (path.startsWith('weddings?id=eq.')) return { ok: true, status: 200, data: [{ id: W1, user_id: 'u1', is_published: true }] };
  if (method === 'GET' && /count=exact/.test(prefer || '')) return { ok: true, status: 200, data: [], headers: { get: () => '0-0/42' } };
  if (method === 'GET') return { ok: true, status: 200, data: [{ id: 'r1' }, { id: 'r2' }] };
  if (method === 'POST' && /return=representation/.test(prefer || '')) return { ok: true, status: 201, data: [{ id: 'new1', ...(Array.isArray(body) ? body[0] : body) }] };
  return { ok: true, status: 200, data: [{ id: 'r1' }] };
};

function load() {
  const win = { location: { hostname: 'timmystudio.web.id', pathname: '/dashboard/index.html', search: '', href: '' } };
  win.window = win;
  win.supabase = undefined;
  const ctx = {
    window: win, document: { getElementById() { return null; }, createElement() { return {}; }, body: { appendChild() {} } },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: {}, console, setTimeout, clearInterval, setInterval, Date, JSON, URLSearchParams, encodeURIComponent, decodeURIComponent, Promise, Object, Array, String, Number, Math, isNaN, requestAnimationFrame() {},
    fetch: async (url, opts) => {
      let out = { status: 0, json: null };
      const req = { method: opts.method, headers: { host: 'timmystudio.web.id', origin: 'https://timmystudio.web.id', 'x-forwarded-for': '1.1.1.' + Math.floor(Math.random() * 250) }, body: JSON.parse(opts.body) };
      const res = { setHeader() {}, status(c) { out.status = c; return this; }, json(j) { out.json = j; return this; } };
      await handler(req, res);
      return { ok: out.status < 400, status: out.status, json: async () => out.json };
    }
  };
  win.fetch = ctx.fetch; Object.assign(win, ctx);
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(__dirname + '/../assets/js/config.js', 'utf8').replace(/^const |^let /gm, 'var '), ctx);
  return win.supabaseClient;
}

test('pola query dashboard bekerja lewat shim klien -> server', async () => {
  const c = load();
  let r = await c.from('planner_budgets').select('*').eq('user_id', 'u1').order('created_at', { ascending: false });
  assert.equal(r.error, null); assert.equal(r.data.length, 2);
  assert.match(seen.path, /order=created_at\.desc/);

  r = await c.from('weddings').select('*').eq('user_id', 'u1').maybeSingle();
  assert.equal(r.error?.code, 'PGRST116'); // 2 baris -> maybeSingle error, sama seperti Supabase

  r = await c.from('planner_items').insert([{ title: 'x', module_type: 'seserahan' }]).select().single();
  assert.equal(r.error, null); assert.equal(r.data.id, 'new1'); assert.equal(seen.body[0].user_id, 'u1');

  r = await c.from('planner_checklists').update({ is_completed: true }).eq('id', 'c1');
  assert.equal(r.error, null); assert.equal(r.data, null);

  r = await c.from('guests').delete().in('id', [1, 2, 3]);
  assert.equal(r.error, null); assert.match(seen.path, /id=in\.\(/);

  r = await c.from('guests').select('id', { count: 'exact', head: true }).eq('wedding_id', W1);
  assert.equal(r.count, 42);

  r = await c.from('users').update({ role: 'admin' }).eq('id', 'u1');
  assert.equal(r.error.code, '42501');
});

test('admin menulis site_settings via upsert dan templates via update', async () => {
  session = { id: 'a1', role: 'admin' };
  const c = load();
  let r = await c.from('site_settings').upsert({ id: 1, normal_price: 199000, discount_price: 72000, admin_wa: '628', updated_at: 'x' }, { onConflict: 'id' }).select();
  assert.equal(r.error, null); assert.match(seen.path, /on_conflict=id/);
  r = await c.from('templates').update({ name: 'N' }).eq('id', 't1').select();
  assert.equal(r.error, null);
  session = { id: 'u1', role: 'user' };
});
