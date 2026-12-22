'use strict';
// Pemeriksaan SEO statis: meta, canonical, JSON-LD, ID ganda, tautan internal, sitemap, robots.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SITE = 'https://timmystudio.web.id';
const PUBLIC = { '/': 'index.html', '/jasa-undangan-digital': 'jasa-undangan-digital.html', '/wedding-planner': 'wedding-planner.html', '/fitur-undangan-digital': 'fitur-undangan-digital.html', '/tema-undangan-digital': 'tema-undangan-digital.html' };
const unesc = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const ld = (h) => [...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

for (const [url, file] of Object.entries(PUBLIC)) {
  test(`SEO dasar ${file}`, () => {
    const h = read(file);
    assert.match(h, /<html lang="id">/);
    assert.strictEqual((h.match(/<h1[ >]/g) || []).length, 1, 'harus tepat satu H1');
    assert.ok(h.includes(`<link rel="canonical" href="${SITE}${url}">`), 'canonical');
    assert.ok(/<meta name="robots" content="index, follow/.test(h), 'robots index');
    for (const k of ['og:title', 'og:description', 'og:type', 'og:url', 'og:image', 'og:site_name', 'og:locale', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image']) assert.ok(h.includes(`"${k}"`), k);
    const t = unesc(h.match(/<title>(.*?)<\/title>/)[1]);
    assert.ok(t.length <= 62, 'title terlalu panjang: ' + t.length);
    assert.ok(ld(h).length >= 1, 'JSON-LD ada dan valid sintaks');
    assert.ok(!/AggregateRating|"Review"/.test(h), 'tidak boleh ada rating/review');
  });
  test(`ID unik & tautan internal ${file}`, () => {
    const h = read(file);
    const ids = [...h.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
    assert.deepStrictEqual(dup, [], 'ID ganda: ' + dup);
    for (const m of h.matchAll(/href="([^"]+)"/g)) {
      const href = m[1];
      if (/^(https?:|mailto:|tel:)/.test(href) || href.includes('${')) continue; // ${...}: template JS
      const [p0, hash] = href.split('#');
      const p = p0.split('?')[0];
      if (p && p !== '/' ) {
        const f = p.startsWith('/assets/') ? p.slice(1) : (PUBLIC[p] || (p === '/login' ? 'login.html' : p === '/register' ? 'register.html' : p === '/u' ? 'u.html' : p.slice(1)));
        assert.ok(fs.existsSync(path.join(ROOT, f)), `tautan rusak: ${href}`);
      }
      if (hash && (!p || p === '/' )) {
        const target = !p0 ? h : read('index.html');
        assert.ok(new RegExp(`\\sid="${hash}"`).test(target), `anchor tidak ada: ${href}`);
      }
    }
  });
}

test('FAQPage JSON-LD sama dengan FAQ yang tampil (beranda)', () => {
  for (const [url, file] of Object.entries(PUBLIC)) {
    const h = read(file);
    const faqNode = ld(h).flatMap((d) => d['@graph'] || [d]).find((n) => n['@type'] === 'FAQPage');
    if (!faqNode) continue;
    const vis = [...h.matchAll(/<span>([^<]*)<\/span><span class="ico"[\s\S]*?<div class="faq-a"[^>]*><div><p>([^<]*)<\/p>/g)].map((m) => [unesc(m[1]), unesc(m[2])]);
    const sch = faqNode.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]);
    assert.deepStrictEqual(sch, vis, `FAQ tidak sinkron di ${file}`);
  }
});

test('Daftar layanan statis di beranda sama dengan SERVICE_DETAILS (orders.js)', () => {
  const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(read('assets/js/orders.js'), ctx);
  const h = read('index.html');
  const block = h.match(/<ul class="service-list[^>]*>([\s\S]*?)<\/ul>/)[1];
  const stat = [...block.matchAll(/<h3>(.*?)<\/h3><p>(.*?)<\/p>/g)].map((m) => [unesc(m[1]), unesc(m[2])]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(stat)), JSON.parse(JSON.stringify(ctx.window.SERVICE_DETAILS.map((s) => [s.title, s.desc]))));
});

test('Halaman privat/dinamis noindex; /u noindex,follow', () => {
  assert.match(read('u.html'), /<meta name="robots" content="noindex, follow">/);
  for (const f of ['login.html', 'register.html']) assert.match(read(f), /<meta name="robots" content="noindex/);
  const v = JSON.parse(read('vercel.json'));
  const has = (src) => v.headers.some((h) => h.source === src && h.headers.some((x) => x.key === 'X-Robots-Tag'));
  for (const s of ['/u', '/u/(.*)', '/api/(.*)', '/(admin|dashboard)/(.*)']) assert.ok(has(s), s);
});

test('sitemap.xml hanya URL publik yang ada, robots.txt benar', () => {
  const sm = read('sitemap.xml');
  const locs = [...sm.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.deepStrictEqual(locs.sort(), Object.keys(PUBLIC).map((u) => SITE + u).sort());
  assert.ok(!locs.some((l) => /\/(login|register|dashboard|admin|u)(\/|\.|$)/.test(l)), 'sitemap memuat URL non-publik');
  const r = read('robots.txt');
  assert.match(r, /Sitemap: https:\/\/timmystudio\.web\.id\/sitemap\.xml/);
  assert.ok(!/^Disallow:\s*\/(u|api|login|register)?\s*$/m.test(r), 'robots memblokir halaman penting');
  assert.ok(fs.existsSync(path.join(ROOT, 'assets/img/og-image.png')));
});
