/**
 * asset-copier.js — antarmuka Admin > Asset Copier.
 * Seluruh akses Storage lewat /api/asset-copier (server). Browser tidak pernah memegang service role key.
 */
(function () {
  'use strict';

  const API = '/api/asset-copier';
  const SESSION_KEY = 'timmystudio_asset_copier_session';
  const ADD_CHUNK = 500;

  // ---------------------------------------------------------------- guard admin (sistem login yang sudah ada)
  const admin = window.requireAuth ? window.requireAuth('admin') : null;
  if (!admin) return;
  document.getElementById('admin-name').textContent = admin.name || 'Super Admin';
  document.getElementById('admin-email').textContent = admin.email || '';

  // ---------------------------------------------------------------- util
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icons = () => { if (window.lucide) window.lucide.createIcons(); };
  const nf = new Intl.NumberFormat('id-ID');
  function bytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return `${n} B`;
    const u = ['KB', 'MB', 'GB', 'TB']; let i = -1;
    do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
    return `${n.toFixed(n < 10 ? 2 : 1).replace('.', ',')} ${u[i]}`;
  }
  function when(d) {
    if (!d) return '-';
    const t = new Date(d);
    return isNaN(t) ? '-' : t.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));

  const FORMAT = {
    image: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'avif', 'bmp', 'ico', 'heic'],
    audio: ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'weba'],
    video: ['mp4', 'webm', 'mov', 'm4v', 'mkv'],
    document: ['pdf', 'doc', 'docx', 'txt', 'json', 'csv', 'xls', 'xlsx', 'html', 'css', 'js']
  };
  function extOf(name) { const i = name.lastIndexOf('.'); return i > 0 ? name.slice(i + 1).toLowerCase() : ''; }
  function kindOf(f) {
    const m = (f.m || '').split('/')[0];
    if (m === 'image' || m === 'audio' || m === 'video') return m;
    for (const k of Object.keys(FORMAT)) if (FORMAT[k].includes(f.x)) return k;
    return 'other';
  }
  const KIND_LABEL = { image: 'Gambar', audio: 'Audio', video: 'Video', document: 'Dokumen', other: 'Lainnya' };
  const STATUS_LABEL = { success: 'Berhasil', failed: 'Gagal', skipped: 'Dilewati', pending: 'Menunggu', processing: 'Diproses' };
  // "|" tidak diizinkan pada nama bucket, jadi aman sebagai pemisah
  const keyOf = (f) => `${f.b}|${f.p}`;

  // ---------------------------------------------------------------- sesi server
  let session = null;
  try { session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { session = null; }
  if (session && session.expiresAt < Date.now() + 30000) session = null;

  async function api(action, payload = {}, { auth = true } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (auth) {
      if (!session) { showLocked(); throw new Error('Sesi Asset Copier belum dibuka.'); }
      headers.Authorization = `Bearer ${session.token}`;
    }
    let res;
    try {
      res = await fetch(API, { method: 'POST', headers, body: JSON.stringify({ action, ...payload }) });
    } catch (e) {
      throw Object.assign(new Error('Tidak bisa menghubungi server. Periksa koneksi internet.'), { network: true });
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && auth) { lock(true); }
    if (!res.ok) throw Object.assign(new Error(data.error || `Server membalas ${res.status}.`), { status: res.status });
    return data;
  }

  function showLocked() {
    $('app-panel').classList.add('hidden');
    $('session-info').classList.add('hidden');
    $('unlock-panel').classList.remove('hidden');
    api('ping', {}, { auth: false }).then(r => {
      const w = $('auth-config-warning');
      if (!r.authConfigured) {
        w.innerHTML = 'Asset Copier belum aktif di server: ' + r.authProblems.map(esc).join(' ');
        w.classList.remove('hidden');
      } else w.classList.add('hidden');
    }).catch(e => {
      const w = $('auth-config-warning');
      w.textContent = e.status === 404
        ? 'Endpoint /api/asset-copier tidak ditemukan. Pastikan project dideploy ke Vercel (atau dijalankan dengan "vercel dev").'
        : e.message;
      w.classList.remove('hidden');
    });
    setTimeout(() => $('unlock-password').focus(), 50);
  }

  function lock(expired) {
    session = null;
    sessionStorage.removeItem(SESSION_KEY);
    runner.paused = true;
    if (expired) showToast('Sesi Asset Copier berakhir. Masukkan kata sandi lagi; job yang berjalan bisa dilanjutkan dari Riwayat.', 'warning', 6000);
    showLocked();
  }

  function showUnlocked() {
    $('unlock-panel').classList.add('hidden');
    $('app-panel').classList.remove('hidden');
    $('session-info').classList.remove('hidden');
    $('session-info').classList.add('flex');
    $('session-exp').textContent = new Date(session.expiresAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    icons();
  }

  $('unlock-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = $('unlock-btn'); btn.disabled = true;
    try {
      const r = await api('login', { password: $('unlock-password').value, email: admin.email }, { auth: false });
      session = { token: r.token, expiresAt: r.expiresAt };
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      $('unlock-password').value = '';
      showUnlocked();
      boot();
    } catch (e) {
      showToast(e.message, 'error');
    } finally { btn.disabled = false; }
  });

  // ---------------------------------------------------------------- tab
  let activeTab = 'connection';
  function setTab(name) {
    activeTab = name;
    document.querySelectorAll('.ac-tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
    document.querySelectorAll('[data-panel]').forEach(p => p.classList.toggle('hidden', p.dataset.panel !== name));
    if (name === 'explorer' && !scan.started) startScan();
    if (name === 'history') { loadJobs(); loadHistory(); }
  }
  document.querySelectorAll('.ac-tab').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));

  // ---------------------------------------------------------------- koneksi
  let status = null;
  async function loadStatus() {
    ['conn-source', 'conn-target', 'conn-log'].forEach(id => setCard(id, null));
    try {
      status = await api('status');
    } catch (e) { showToast(e.message, 'error'); return null; }
    setCard('conn-source', status.source, `${status.source.buckets} bucket`);
    setCard('conn-target', status.target, `${status.target.buckets} bucket`);
    setCard('conn-log', status.log, null, `${status.limits.concurrency} file paralel, ${Math.round(status.limits.timeBudgetMs / 1000)} dtk per batch, maks ${status.limits.maxFileMb} MB per file`);
    const box = $('config-problems');
    if (status.problems.length) {
      box.innerHTML = '<b>Konfigurasi belum lengkap:</b><br>' + status.problems.map(esc).join('<br>');
      box.classList.remove('hidden');
    } else box.classList.add('hidden');
    return status;
  }
  function setCard(id, info, bucketsText, limitsText) {
    const el = $(id); const q = (k) => el.querySelector(`[data-k="${k}"]`);
    const badge = q('badge');
    if (!info) { badge.className = 'ac-badge'; badge.textContent = 'Memeriksa…'; return; }
    badge.className = 'ac-badge ' + (info.ok ? 'ok' : 'err');
    badge.textContent = info.ok ? 'Terhubung' : 'Bermasalah';
    q('host').textContent = info.host || '-';
    if (q('key')) q('key').textContent = info.key || '-';
    if (q('buckets')) q('buckets').textContent = info.ok ? bucketsText : '-';
    if (q('limits')) q('limits').textContent = limitsText || '-';
    const err = q('error');
    err.textContent = info.error || '';
    err.classList.toggle('hidden', !info.error);
  }

  // ---------------------------------------------------------------- explorer: pemindaian
  const scan = { started: false, running: false, buckets: [], files: [], done: new Set(), token: 0 };
  const selected = new Map();
  const signed = new Map();
  let page = 1;

  async function startScan(force) {
    if (scan.running && !force) return;
    const token = ++scan.token;
    scan.started = true; scan.running = true;
    if (force) { scan.files = []; scan.done.clear(); selected.clear(); }
    setScanStatus('Memuat daftar bucket…', true);
    try {
      const { buckets } = await api('buckets', { side: 'source' });
      if (token !== scan.token) return;
      scan.buckets = buckets;
      const sel = $('ex-bucket'); const cur = sel.value;
      sel.innerHTML = '<option value="">Semua bucket</option>' + buckets.map(b => `<option value="${esc(b.id)}">${esc(b.id)}${b.public ? '' : ' (privat)'}</option>`).join('');
      sel.value = buckets.some(b => b.id === cur) ? cur : '';
      for (const b of buckets) {
        if (scan.done.has(b.id)) continue;
        await scanBucket(b.id, token);
        if (token !== scan.token) return;
      }
      setScanStatus(`${nf.format(scan.files.length)} file dari ${buckets.length} bucket, total ${bytes(scan.files.reduce((a, f) => a + f.s, 0))}.`);
    } catch (e) {
      setScanStatus('Pemindaian berhenti: ' + e.message);
      showToast(e.message, 'error');
    } finally {
      if (token === scan.token) scan.running = false;
      render();
    }
  }

  async function scanBucket(bucket, token) {
    let cursor = null; let lastRender = 0;
    do {
      setScanStatus(`Memindai ${bucket}… ${nf.format(scan.files.length)} file ditemukan`, true);
      const r = await api('scan', { bucket, cursor });
      if (token !== scan.token) return;
      for (const f of r.files) { f.x = extOf(f.n); f.k = kindOf(f); f.folder = f.p.includes('/') ? f.p.slice(0, f.p.lastIndexOf('/')) : ''; scan.files.push(f); }
      cursor = r.cursor;
      if (Date.now() - lastRender > 1200) { render(); lastRender = Date.now(); }
    } while (cursor);
    scan.done.add(bucket);
  }

  function setScanStatus(text, busy) {
    $('scan-status').innerHTML = (busy ? '<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i>' : '<i data-lucide="database" class="w-3.5 h-3.5"></i>') + `<span>${esc(text)}</span>`;
    icons();
  }

  // ---------------------------------------------------------------- explorer: filter & render
  function filtered() {
    const q = $('ex-search').value.trim().toLowerCase();
    const b = $('ex-bucket').value, k = $('ex-format').value, x = $('ex-ext').value;
    let list = scan.files.filter(f =>
      (!b || f.b === b) && (!k || f.k === k) && (!x || f.x === x) && (!q || f.p.toLowerCase().includes(q)));
    const sort = $('ex-sort').value;
    const time = (f) => new Date(f.c || f.u || 0).getTime();
    if (sort === 'newest') list.sort((a, c) => time(c) - time(a));
    else if (sort === 'oldest') list.sort((a, c) => time(a) - time(c));
    else if (sort === 'largest') list.sort((a, c) => c.s - a.s);
    else list.sort((a, c) => (a.b + '/' + a.p).localeCompare(c.b + '/' + c.p));
    return list;
  }

  function refreshExtOptions() {
    const sel = $('ex-ext'); const cur = sel.value;
    const b = $('ex-bucket').value, k = $('ex-format').value;
    const exts = [...new Set(scan.files.filter(f => (!b || f.b === b) && (!k || f.k === k)).map(f => f.x).filter(Boolean))].sort();
    sel.innerHTML = '<option value="">Semua ekstensi</option>' + exts.map(e => `<option value="${esc(e)}">.${esc(e)}</option>`).join('');
    sel.value = exts.includes(cur) ? cur : '';
  }

  function render() {
    refreshExtOptions();
    const list = filtered();
    const size = Number($('ex-pagesize').value) || 50;
    const pages = Math.max(1, Math.ceil(list.length / size));
    page = Math.min(Math.max(1, page), pages);
    const rows = list.slice((page - 1) * size, page * size);

    $('ex-rows').innerHTML = rows.map(f => {
      const key = keyOf(f);
      const sel = selected.has(key);
      return `<tr class="${sel ? 'is-selected' : ''}" data-key="${esc(key)}">
        <td class="p-3"><input type="checkbox" class="ac-check" data-act="select" ${sel ? 'checked' : ''} aria-label="Pilih ${esc(f.n)}"></td>
        <td class="p-3">${thumb(f)}</td>
        <td class="p-3 font-semibold text-slate-800 break-all max-w-[260px]">${esc(f.n)}</td>
        <td class="p-3 text-slate-500 break-all max-w-[240px]"><span class="font-semibold text-slate-700">${esc(f.b)}</span>${f.folder ? ' / ' + esc(f.folder) : ''}</td>
        <td class="p-3 text-slate-600">${KIND_LABEL[f.k]}${f.x ? ` <span class="text-slate-400">.${esc(f.x)}</span>` : ''}</td>
        <td class="p-3 text-right tabular-nums text-slate-700">${bytes(f.s)}</td>
        <td class="p-3 text-slate-500 whitespace-nowrap">${when(f.c || f.u)}</td>
        <td class="p-3 text-right whitespace-nowrap">
          <button type="button" data-act="preview" class="p-1.5 rounded-lg hover:bg-stone-100 text-slate-600" aria-label="Pratinjau ${esc(f.n)}"><i data-lucide="eye" class="w-4 h-4"></i></button>
          <button type="button" data-act="copy" class="p-1.5 rounded-lg hover:bg-stone-100 text-slate-600" aria-label="Salin ${esc(f.n)}"><i data-lucide="copy" class="w-4 h-4"></i></button>
        </td></tr>`;
    }).join('');

    const empty = $('ex-empty');
    if (!list.length) {
      empty.textContent = scan.running ? 'Sedang memindai…' : scan.files.length ? 'Tidak ada file yang cocok dengan filter.' : 'Belum ada file. Buka tab ini setelah koneksi sumber terhubung.';
      empty.classList.remove('hidden');
    } else empty.classList.add('hidden');

    const start = list.length ? (page - 1) * size + 1 : 0;
    $('ex-range').textContent = `${nf.format(start)}–${nf.format(Math.min(page * size, list.length))} dari ${nf.format(list.length)} file`;
    $('ex-page').textContent = `${page} / ${pages}`;
    $('ex-prev').disabled = page <= 1; $('ex-next').disabled = page >= pages;
    $('chk-page').checked = rows.length > 0 && rows.every(f => selected.has(keyOf(f)));

    const bucket = $('ex-bucket').value;
    $('btn-copy-bucket').classList.toggle('hidden', !bucket);
    $('btn-copy-bucket').textContent = bucket ? `Salin seluruh bucket ${bucket}` : '';
    updateSelection();
    icons();
    signVisible(rows);
  }

  function thumb(f) {
    const url = signed.get(keyOf(f));
    if (f.k === 'image' && url && url.u) return `<img src="${esc(url.u)}" alt="" loading="lazy" class="w-12 h-12 rounded-lg object-cover bg-stone-100">`;
    const icon = { image: 'image', audio: 'music', video: 'film', document: 'file-text', other: 'file' }[f.k];
    return `<div class="w-12 h-12 rounded-lg bg-stone-100 text-slate-500 flex items-center justify-center"><i data-lucide="${icon}" class="w-5 h-5"></i></div>`;
  }

  async function signVisible(rows) {
    const need = rows.filter(f => f.k === 'image' && !(signed.get(keyOf(f))?.t > Date.now()));
    if (!need.length) return;
    const byBucket = {};
    need.forEach(f => (byBucket[f.b] = byBucket[f.b] || []).push(f));
    let changed = false;
    for (const [bucket, files] of Object.entries(byBucket)) {
      try {
        const { urls } = await api('sign', { bucket, paths: files.map(f => f.p) });
        for (const f of files) if (urls[f.p]) { signed.set(keyOf(f), { u: urls[f.p], t: Date.now() + 12 * 60e3 }); changed = true; }
      } catch (e) { /* pratinjau tidak wajib */ }
    }
    if (changed) {
      for (const f of need) {
        const tr = document.querySelector(`tr[data-key="${CSS.escape(keyOf(f))}"] td:nth-child(2)`);
        if (tr) tr.innerHTML = thumb(f);
      }
      icons();
    }
  }

  function updateSelection() {
    let total = 0; selected.forEach(f => { total += f.s; });
    $('sel-count').textContent = nf.format(selected.size);
    $('sel-size').textContent = selected.size ? `(${bytes(total)})` : '';
    $('btn-copy-selected').disabled = !selected.size;
  }

  function findByKey(key) { return scan.files.find(f => keyOf(f) === key); }

  $('ex-rows').addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-act]'); if (!btn) return;
    const tr = btn.closest('tr'); const f = findByKey(tr.dataset.key); if (!f) return;
    if (btn.dataset.act === 'select') {
      if (btn.checked) selected.set(tr.dataset.key, f); else selected.delete(tr.dataset.key);
      tr.classList.toggle('is-selected', btn.checked);
      updateSelection();
    } else if (btn.dataset.act === 'preview') openPreview(f);
    else if (btn.dataset.act === 'copy') openCopy({ scope: 'files', files: [f], label: f.p });
  });
  $('chk-page').addEventListener('change', (ev) => {
    const size = Number($('ex-pagesize').value) || 50;
    filtered().slice((page - 1) * size, page * size).forEach(f => ev.target.checked ? selected.set(keyOf(f), f) : selected.delete(keyOf(f)));
    render();
  });
  $('btn-select-filtered').addEventListener('click', () => { filtered().forEach(f => selected.set(keyOf(f), f)); render(); });
  $('btn-select-none').addEventListener('click', () => { selected.clear(); render(); });
  let searchTimer;
  $('ex-search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { page = 1; render(); }, 200); });
  ['ex-bucket', 'ex-format', 'ex-ext', 'ex-sort', 'ex-pagesize'].forEach(id => $(id).addEventListener('change', () => { page = 1; render(); }));
  $('ex-prev').addEventListener('click', () => { page--; render(); });
  $('ex-next').addEventListener('click', () => { page++; render(); });
  $('btn-rescan').addEventListener('click', () => startScan(true));

  $('btn-copy-selected').addEventListener('click', () => {
    const files = [...selected.values()];
    openCopy({ scope: 'files', files, label: `${nf.format(files.length)} file pilihan` });
  });
  $('btn-copy-bucket').addEventListener('click', async () => {
    const bucket = $('ex-bucket').value; if (!bucket) return;
    if (!(await ensureScanned([bucket]))) return;
    openCopy({ scope: 'bucket', files: scan.files.filter(f => f.b === bucket), label: `Seluruh bucket ${bucket}`, buckets: [bucket] });
  });
  $('btn-copy-all').addEventListener('click', async () => {
    if (!(await ensureScanned(scan.buckets.map(b => b.id)))) return;
    openCopy({ scope: 'all', files: scan.files.slice(), label: 'Semua aset Supabase lama', buckets: scan.buckets.map(b => b.id) });
  });

  async function ensureScanned(ids) {
    if (!scan.buckets.length) { showToast('Daftar bucket belum dimuat.', 'warning'); return false; }
    if (ids.every(id => scan.done.has(id))) return true;
    showToast('Tunggu pemindaian selesai agar semua file ikut tersalin.', 'warning');
    return false;
  }

  // ---------------------------------------------------------------- pratinjau
  function wireDialog(d) {
    d.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => d.close()));
    d.addEventListener('click', (ev) => { if (ev.target === d) d.close(); });
  }
  wireDialog($('preview-dialog')); wireDialog($('copy-dialog'));
  $('preview-dialog').addEventListener('close', () => { $('pv-body').innerHTML = ''; });

  let previewFile = null;
  async function openPreview(f) {
    previewFile = f;
    $('pv-name').textContent = f.n;
    $('pv-meta').textContent = `${f.b}/${f.p} · ${bytes(f.s)} · ${f.m || KIND_LABEL[f.k]} · ${when(f.c || f.u)}`;
    const body = $('pv-body');
    body.innerHTML = '<span class="text-xs text-slate-500">Memuat pratinjau…</span>';
    $('preview-dialog').showModal(); icons();
    if (!['image', 'audio', 'video'].includes(f.k)) { body.innerHTML = '<span class="text-xs text-slate-500 p-6 text-center">Pratinjau hanya tersedia untuk gambar, audio, dan video.</span>'; return; }
    try {
      let url = signed.get(keyOf(f));
      if (!url || url.t < Date.now()) {
        const { urls } = await api('sign', { bucket: f.b, paths: [f.p] });
        if (!urls[f.p]) throw new Error('URL pratinjau tidak tersedia.');
        url = { u: urls[f.p], t: Date.now() + 12 * 60e3 }; signed.set(keyOf(f), url);
      }
      if (previewFile !== f) return;
      body.innerHTML = f.k === 'image'
        ? `<img src="${esc(url.u)}" alt="${esc(f.n)}" class="max-h-[60vh] max-w-full object-contain">`
        : f.k === 'audio'
          ? `<audio controls preload="metadata" src="${esc(url.u)}" class="w-full m-6"></audio>`
          : `<video controls preload="metadata" src="${esc(url.u)}" class="max-h-[60vh] max-w-full"></video>`;
    } catch (e) { body.innerHTML = `<span class="text-xs text-rose-700 p-6">${esc(e.message)}</span>`; }
  }
  $('pv-copy').addEventListener('click', () => {
    $('preview-dialog').close();
    if (previewFile) openCopy({ scope: 'files', files: [previewFile], label: previewFile.p });
  });

  // ---------------------------------------------------------------- dialog salin
  let pendingCopy = null;
  let targetBuckets = [];

  async function openCopy(req) {
    if (!req.files.length) { showToast('Tidak ada file untuk disalin.', 'warning'); return; }
    if (runner.jobId && !runner.paused) { showToast('Masih ada proses salin berjalan. Jeda atau tunggu sampai selesai.', 'warning'); setTab('progress'); return; }
    pendingCopy = req;
    const total = req.files.reduce((a, f) => a + f.s, 0);
    const bks = [...new Set(req.files.map(f => f.b))];
    $('cd-summary').textContent = `${req.label}: ${nf.format(req.files.length)} file (${bytes(total)}) dari ${bks.length} bucket (${bks.join(', ')}).`;
    $('copy-form').reset();
    $('cd-prefix').checked = bks.length > 1;
    syncCopyForm();
    $('copy-dialog').showModal(); icons();
    try {
      const { buckets } = await api('buckets', { side: 'target' });
      targetBuckets = buckets;
    } catch (e) { targetBuckets = []; showToast('Gagal memuat bucket tujuan: ' + e.message, 'error'); }
    $('cd-bucket').innerHTML = targetBuckets.map(b => `<option value="${esc(b.id)}">${esc(b.id)}${b.public ? ' (publik)' : ' (privat)'}</option>`).join('') + '<option value="__new">+ Buat bucket baru…</option>';
    syncCopyForm();
  }

  function syncCopyForm() {
    const mode = document.querySelector('input[name="cd-mode"]:checked').value;
    const dup = document.querySelector('input[name="cd-dup"]:checked').value;
    $('cd-fixed').classList.toggle('hidden', mode !== 'fixed');
    $('cd-new-wrap').classList.toggle('hidden', $('cd-bucket').value !== '__new');
    $('cd-confirm-wrap').classList.toggle('hidden', dup !== 'overwrite');
  }
  $('copy-form').addEventListener('change', syncCopyForm);

  $('copy-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!pendingCopy) return;
    const mode = document.querySelector('input[name="cd-mode"]:checked').value;
    const overwrite = document.querySelector('input[name="cd-dup"]:checked').value === 'overwrite';
    let targetBucket = null, createTargetBucket = null;
    if (mode === 'fixed') {
      targetBucket = $('cd-bucket').value;
      if (targetBucket === '__new') {
        targetBucket = $('cd-new-name').value.trim();
        createTargetBucket = { public: $('cd-new-public').checked };
        if (!/^[A-Za-z0-9][A-Za-z0-9._ -]{0,99}$/.test(targetBucket)) { showToast('Nama bucket baru tidak valid.', 'warning'); return; }
      }
      if (!targetBucket) { showToast('Pilih bucket tujuan.', 'warning'); return; }
    }
    if (overwrite) {
      if ($('cd-confirm').value.trim() !== 'TIMPA') { showToast('Ketik TIMPA untuk mengonfirmasi opsi timpa.', 'warning'); $('cd-confirm').focus(); return; }
      if (!confirm('File di Supabase BARU yang berbeda dari sumber akan ditimpa. File di Supabase lama tidak disentuh. Lanjutkan?')) return;
    }

    const btn = $('cd-start'); btn.disabled = true; btn.textContent = 'Menyiapkan…';
    try {
      const { job } = await api('job-create', {
        scope: pendingCopy.scope, label: pendingCopy.label, targetMode: mode, targetBucket, createTargetBucket,
        prefixSource: mode === 'fixed' && $('cd-prefix').checked,
        overwrite, overwriteConfirm: overwrite ? 'TIMPA' : undefined,
        deepVerify: $('cd-verify').checked
      });
      const files = pendingCopy.files;
      for (let i = 0; i < files.length; i += ADD_CHUNK) {
        btn.textContent = `Mendaftarkan ${nf.format(Math.min(i + ADD_CHUNK, files.length))}/${nf.format(files.length)}…`;
        await api('job-add', { jobId: job.id, items: files.slice(i, i + ADD_CHUNK).map(f => ({ bucket: f.b, path: f.p, size: f.s, mimetype: f.m })) });
      }
      await api('job-start', { jobId: job.id });
      $('copy-dialog').close();
      pendingCopy = null;
      if (selected.size) { selected.clear(); render(); }
      startRunner(job);
    } catch (e) {
      showToast(e.message, 'error');
    } finally { btn.disabled = false; btn.textContent = 'Mulai salin'; }
  });

  // ---------------------------------------------------------------- runner (batch berulang)
  const runner = { jobId: null, job: null, paused: true, looping: false, log: [], startedAt: 0, bytesAtStart: 0 };

  function startRunner(job) {
    runner.jobId = job.id; runner.job = job; runner.paused = false; runner.log = [];
    runner.startedAt = Date.now(); runner.bytesAtStart = null;
    $('pg-log').innerHTML = '';
    $('progress-empty').classList.add('hidden');
    $('progress-card').classList.remove('hidden');
    $('pg-label').textContent = job.label || 'Job penyalinan';
    $('pg-target').textContent = describeTarget(job);
    setTab('progress');
    loop();
  }

  function describeTarget(job) {
    const where = job.target_mode === 'fixed' ? `bucket ${job.target_bucket}${job.prefix_source ? ' (diawali nama bucket sumber)' : ''}` : 'bucket bernama sama';
    return `Tujuan: ${job.target_host || 'Supabase baru'}, ${where}. Duplikat: ${job.overwrite ? 'timpa yang berbeda' : 'lewati'}. Verifikasi checksum: ${job.deep_verify ? 'ya' : 'ukuran saja bila ETag tak tersedia'}.`;
  }

  async function loop() {
    if (runner.looping) return;
    runner.looping = true;
    syncRunnerButtons();
    let failures = 0;
    try {
      while (!runner.paused && runner.jobId) {
        try {
          const r = await api('run', { jobId: runner.jobId });
          failures = 0;
          renderStats(r.stats);
          r.processed.forEach(addLog);
          if (r.done) {
            runner.paused = true;
            const s = r.stats;
            showToast(`Selesai: ${s.success} berhasil, ${s.skipped} dilewati, ${s.failed} gagal.`, s.failed ? 'warning' : 'success', 6000);
            break;
          }
        } catch (e) {
          if (e.status === 401) break;
          failures++;
          addLog({ status: 'failed', path: '(batch)', error: e.message });
          if (failures >= 3) { runner.paused = true; showToast('Proses dijeda setelah 3 kegagalan berturut-turut: ' + e.message, 'error', 7000); break; }
          await sleep(1500 * failures);
        }
      }
    } finally {
      runner.looping = false;
      syncRunnerButtons();
    }
  }

  function renderStats(s) {
    runner.stats = s;
    const doneCount = s.success + s.failed + s.skipped;
    const pct = s.total ? Math.floor((doneCount / s.total) * 100) : 0;
    const w = (n) => (s.total ? (n / s.total) * 100 : 0) + '%';
    $('pg-total').textContent = nf.format(s.total);
    $('pg-success').textContent = nf.format(s.success);
    $('pg-failed').textContent = nf.format(s.failed);
    $('pg-skipped').textContent = nf.format(s.skipped);
    $('pg-pending').textContent = nf.format(s.pending + s.processing);
    $('pg-percent').textContent = pct + '%';
    $('pg-bar-success').style.width = w(s.success);
    $('pg-bar-skipped').style.width = w(s.skipped);
    $('pg-bar-failed').style.width = w(s.failed);
    if (runner.bytesAtStart === null) runner.bytesAtStart = s.bytesCopied;
    const secs = (Date.now() - runner.startedAt) / 1000;
    const speed = secs > 2 ? (s.bytesCopied - runner.bytesAtStart) / secs : 0;
    $('pg-bytes').textContent = `${bytes(s.bytesCopied)} tersalin${speed > 0 ? `, sekitar ${bytes(speed)}/dtk di sesi ini` : ''}.`;
    $('btn-retry').classList.toggle('hidden', !s.failed);
  }

  function syncRunnerButtons() {
    const running = !runner.paused;
    const s = runner.stats;
    const finished = s && s.pending + s.processing === 0;
    $('btn-pause').classList.toggle('hidden', !running);
    $('btn-resume').classList.toggle('hidden', running || finished || !runner.jobId);
    $('pg-state').textContent = running ? 'Menyalin per batch…' : finished ? 'Selesai' : runner.jobId ? 'Dijeda' : '-';
    $('tab-progress-dot').classList.toggle('hidden', !running);
  }

  function addLog(p) {
    const li = document.createElement('li');
    li.className = 'px-3 py-2 flex items-start gap-2';
    const detail = p.error || p.note || '';
    li.innerHTML = `<span class="ac-status st-${esc(p.status)} flex-shrink-0">${STATUS_LABEL[p.status] || esc(p.status)}</span>
      <span class="min-w-0"><span class="font-semibold text-slate-800 break-all">${esc(p.bucket ? p.bucket + '/' : '')}${esc(p.path)}</span>${p.dst ? `<span class="text-slate-400"> ke ${esc(p.dst)}</span>` : ''}${detail ? `<br><span class="${p.status === 'failed' ? 'text-rose-700' : 'text-slate-500'}">${esc(detail)}</span>` : ''}</span>`;
    const ol = $('pg-log');
    ol.prepend(li);
    while (ol.children.length > 200) ol.lastChild.remove();
  }

  $('btn-pause').addEventListener('click', () => { runner.paused = true; $('pg-state').textContent = 'Menjeda setelah batch ini…'; });
  $('btn-resume').addEventListener('click', () => { runner.paused = false; runner.startedAt = Date.now(); runner.bytesAtStart = null; loop(); });
  $('btn-retry').addEventListener('click', async () => {
    if (!runner.jobId) return;
    try {
      const { stats } = await api('retry', { jobId: runner.jobId });
      renderStats(stats);
      runner.paused = false; loop();
    } catch (e) { showToast(e.message, 'error'); }
  });

  window.addEventListener('beforeunload', (ev) => {
    if (runner.looping) { ev.preventDefault(); ev.returnValue = ''; }
  });

  async function resumeJob(job, retryFailed) {
    if (runner.looping) { showToast('Masih ada proses salin berjalan.', 'warning'); return; }
    try {
      if (retryFailed) await api('retry', { jobId: job.id });
      else if (job.status === 'draft') await api('job-start', { jobId: job.id });
      startRunner(job);
    } catch (e) { showToast(e.message, 'error'); }
  }

  // ---------------------------------------------------------------- riwayat
  let jobsCache = [];
  async function loadJobs() {
    try {
      const { jobs } = await api('jobs', { limit: 30 });
      jobsCache = jobs;
    } catch (e) { showToast(e.message, 'error'); return; }
    $('jobs-rows').innerHTML = jobsCache.length ? jobsCache.map(j => {
      const s = j.stats || {};
      const pending = Number(s.pending || 0) + Number(s.processing || 0);
      const failed = Number(s.failed || 0);
      return `<tr data-job="${esc(j.id)}">
        <td class="p-3"><div class="font-semibold text-slate-800">${esc(j.label || 'Job')}</div><div class="text-[10px] text-slate-400 font-mono">${esc(j.id.slice(0, 8))}</div></td>
        <td class="p-3 text-slate-500 whitespace-nowrap">${when(j.created_at)}</td>
        <td class="p-3 text-slate-600">${j.target_mode === 'fixed' ? esc(j.target_bucket) : 'bucket bernama sama'}${j.overwrite ? ' <span class="text-rose-700">(timpa)</span>' : ''}</td>
        <td class="p-3 text-slate-600 whitespace-nowrap">${nf.format(s.success || 0)} berhasil, ${nf.format(s.skipped || 0)} dilewati, <span class="${failed ? 'text-rose-700 font-semibold' : ''}">${nf.format(failed)} gagal</span>${pending ? `, ${nf.format(pending)} menunggu` : ''}</td>
        <td class="p-3 text-right whitespace-nowrap space-x-1">
          ${pending ? '<button type="button" data-jact="resume" class="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-semibold">Lanjutkan</button>' : ''}
          ${failed ? '<button type="button" data-jact="retry" class="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-semibold">Coba lagi gagal</button>' : ''}
          <button type="button" data-jact="filter" class="px-2.5 py-1 rounded-lg border border-stone-200 bg-white text-slate-700 font-semibold">Lihat file</button>
        </td></tr>`;
    }).join('') : '<tr><td colspan="5" class="p-6 text-center text-slate-500">Belum ada job penyalinan.</td></tr>';
    const sel = $('hi-job'); const cur = sel.value;
    sel.innerHTML = '<option value="">Semua job</option>' + jobsCache.map(j => `<option value="${esc(j.id)}">${esc((j.label || 'Job').slice(0, 40))} (${when(j.created_at)})</option>`).join('');
    sel.value = jobsCache.some(j => j.id === cur) ? cur : '';
  }

  $('jobs-rows').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-jact]'); if (!b) return;
    const job = jobsCache.find(j => j.id === b.closest('tr').dataset.job); if (!job) return;
    if (b.dataset.jact === 'filter') { $('hi-job').value = job.id; hist.page = 1; loadHistory(); }
    else resumeJob(job, b.dataset.jact === 'retry');
  });

  const hist = { page: 1, size: 25, total: 0 };
  async function loadHistory() {
    let r;
    try {
      r = await api('history', {
        jobId: $('hi-job').value || undefined, status: $('hi-status').value || undefined,
        search: $('hi-search').value.trim() || undefined, limit: hist.size, offset: (hist.page - 1) * hist.size
      });
    } catch (e) { showToast(e.message, 'error'); return; }
    hist.total = r.total;
    $('hi-rows').innerHTML = r.items.map(it => {
      const name = it.src_path.split('/').pop();
      const detail = it.error || it.note || '';
      return `<tr>
        <td class="p-3 font-semibold text-slate-800 break-all max-w-[200px]">${esc(name)}</td>
        <td class="p-3 text-slate-600 break-all max-w-[220px]">${esc(it.src_bucket)}/${esc(it.src_path)}</td>
        <td class="p-3 text-slate-600 break-all max-w-[220px]">${esc(it.dst_bucket || '-')}/${esc(it.dst_path || '')}</td>
        <td class="p-3 text-slate-500 whitespace-nowrap">${when(it.finished_at || it.created_at)}</td>
        <td class="p-3"><span class="ac-status st-${esc(it.status)}">${STATUS_LABEL[it.status] || esc(it.status)}</span>${it.attempts > 1 ? `<div class="text-[10px] text-slate-400 mt-0.5">${it.attempts}x percobaan</div>` : ''}</td>
        <td class="p-3 max-w-[280px]">${detail ? `<details><summary class="cursor-pointer ${it.status === 'failed' ? 'text-rose-700' : 'text-slate-500'}">${esc(detail.slice(0, 60))}${detail.length > 60 ? '…' : ''}</summary><div class="mt-1 text-slate-600 break-all">${esc(detail)}${it.checksum ? `<br><span class="font-mono text-[10px] text-slate-400">${esc(it.checksum)}</span>` : ''}${it.size ? `<br>${bytes(it.size)}` : ''}</div></details>` : '<span class="text-slate-400">-</span>'}</td>
      </tr>`;
    }).join('');
    $('hi-empty').classList.toggle('hidden', r.items.length > 0);
    const pages = Math.max(1, Math.ceil(hist.total / hist.size));
    $('hi-page').textContent = `${hist.page} / ${pages}`;
    $('hi-prev').disabled = hist.page <= 1; $('hi-next').disabled = hist.page >= pages;
    const start = hist.total ? (hist.page - 1) * hist.size + 1 : 0;
    $('hi-range').textContent = `${nf.format(start)}–${nf.format(Math.min(hist.page * hist.size, hist.total))} dari ${nf.format(hist.total)} catatan`;
    icons();
  }
  let hiTimer;
  $('hi-search').addEventListener('input', () => { clearTimeout(hiTimer); hiTimer = setTimeout(() => { hist.page = 1; loadHistory(); }, 300); });
  ['hi-job', 'hi-status'].forEach(id => $(id).addEventListener('change', () => { hist.page = 1; loadHistory(); }));
  $('hi-prev').addEventListener('click', () => { hist.page--; loadHistory(); });
  $('hi-next').addEventListener('click', () => { hist.page++; loadHistory(); });

  // ---------------------------------------------------------------- mulai
  async function boot() {
    setTab('connection');
    const s = await loadStatus();
    if (s && s.ready) setTab('explorer');
  }

  window.AC = { loadStatus, loadJobs, lock: () => lock(false) };

  icons();
  if (session) { showUnlocked(); boot(); } else showLocked();
})();
