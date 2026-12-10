/**
 * api/asset-copier.js — endpoint serverless (Vercel) untuk menu Admin > Asset Copier.
 *
 * Menyalin (COPY, bukan move) file Storage dari Supabase lama ke Supabase baru.
 * File sumber tidak pernah dihapus, dipindah, atau diubah: koneksi sumber read-only (lihat _lib).
 * URL/referensi aset di database website TIDAK diubah oleh fitur ini.
 *
 * Semua request: POST JSON { action, ... }. Selain "login" dan "ping", wajib header
 * Authorization: Bearer <token sesi> yang didapat dari action "login".
 *
 * Environment variables (Vercel > Settings > Environment Variables):
 *   ASSET_COPIER_SOURCE_URL, ASSET_COPIER_SOURCE_SERVICE_KEY   Supabase lama (sumber, read-only)
 *   ASSET_COPIER_TARGET_URL, ASSET_COPIER_TARGET_SERVICE_KEY   Supabase baru (tujuan)
 *   ASSET_COPIER_ADMIN_PASSWORD                                kata sandi khusus menu ini (>= 12 karakter)
 *   ASSET_COPIER_SESSION_SECRET                                rahasia penanda sesi (>= 32 karakter acak)
 *   Opsional: ASSET_COPIER_LOG_URL / ASSET_COPIER_LOG_SERVICE_KEY (default = tujuan),
 *             ASSET_COPIER_TIME_BUDGET_MS (20000), ASSET_COPIER_CONCURRENCY (3), ASSET_COPIER_MAX_FILE_MB (100)
 */
'use strict';

const crypto = require('crypto');
const core = require('./_lib/asset-copier-core');

const loginHits = new Map();
function clientIp(req) {
  const xf = req.headers['x-forwarded-for'];
  return (typeof xf === 'string' ? xf.split(',')[0].trim() : '') || (req.socket && req.socket.remoteAddress) || 'unknown';
}
function loginLimited(ip) {
  const now = Date.now();
  const arr = (loginHits.get(ip) || []).filter(t => now - t < 15 * 60e3);
  arr.push(now);
  loginHits.set(ip, arr);
  return arr.length > 8;
}

function readBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 2e6) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch (e) { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = (msg) => new HttpError(400, msg);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function needJobId(v) { if (!UUID_RE.test(String(v || ''))) throw bad('jobId tidak valid.'); return String(v); }
function nowIso() { return new Date().toISOString(); }
function md5(buf) { return crypto.createHash('md5').update(buf).digest('hex'); }
function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function cleanEtag(e) { const s = String(e || '').replace(/^W\//, '').replace(/"/g, '').toLowerCase(); return /^[0-9a-f]{32}$/.test(s) ? s : ''; }

/* ================================================================ status & explorer */

async function probe(conn) {
  const out = { host: core.hostOf(conn.url), key: core.keyHint(conn.key), ok: false, buckets: 0, error: null };
  if (!conn.url || !conn.key) { out.error = 'Belum dikonfigurasi.'; return out; }
  try { out.buckets = (await core.listBuckets(conn)).length; out.ok = true; } catch (e) { out.error = e.message; }
  return out;
}

async function actionStatus(cfg) {
  const problems = core.configProblems(cfg);
  const [source, target] = await Promise.all([probe(cfg.source), probe(cfg.target)]);
  const log = { host: core.hostOf(cfg.log.url), ok: false, error: null };
  if (cfg.log.url && cfg.log.key && !problems.length) {
    try { await core.rest(cfg.log, 'asset_copy_jobs?select=id&limit=1'); log.ok = true; }
    catch (e) {
      log.error = /relation|does not exist|schema cache/i.test(e.message)
        ? 'Tabel log belum ada. Jalankan supabase/asset-copier.sql di SQL Editor Supabase tujuan.'
        : e.message;
    }
  } else { log.error = 'Belum bisa diperiksa.'; }
  return {
    ready: !problems.length && source.ok && target.ok && log.ok,
    problems, source, target, log,
    limits: { timeBudgetMs: cfg.timeBudgetMs, concurrency: cfg.concurrency, maxFileMb: Math.round(cfg.maxFileBytes / 1048576) }
  };
}

function assertReady(cfg) {
  const p = core.configProblems(cfg);
  if (p.length) throw new HttpError(409, p[0]);
}

async function actionBuckets(cfg, body) {
  const side = body.side === 'target' ? cfg.target : cfg.source;
  return { buckets: await core.listBuckets(side) };
}

/** Pindai bucket sumber secara rekursif, dicicil dengan cursor agar tidak melewati batas waktu fungsi. */
async function actionScan(cfg, body) {
  const bucket = body.bucket;
  if (!core.validBucket(bucket)) throw bad('Nama bucket tidak valid.');
  let queue = [{ p: '', o: 0 }];
  if (body.cursor && Array.isArray(body.cursor.q)) {
    queue = body.cursor.q.filter(e => e && core.validPrefix(e.p) && Number.isInteger(e.o) && e.o >= 0).slice(0, 5000);
  }
  const deadline = Date.now() + Math.min(cfg.timeBudgetMs, 8000);
  const files = [];
  while (queue.length && Date.now() < deadline && files.length < 4000) {
    const batch = queue.splice(0, 6);
    const results = await Promise.all(batch.map(async ent => ({ ent, rows: await core.listFolder(cfg.source, bucket, ent.p, ent.o, 1000) })));
    for (const { ent, rows } of results) {
      if (rows.length === 1000) queue.push({ p: ent.p, o: ent.o + 1000 });
      for (const row of rows) {
        if (!row || !row.name || row.name === '.emptyFolderPlaceholder') continue;
        const full = ent.p ? `${ent.p}/${row.name}` : row.name;
        if (row.id === null) { queue.push({ p: full, o: 0 }); continue; }
        const m = row.metadata || {};
        files.push({
          b: bucket, p: full, n: row.name,
          s: Number(m.size ?? m.contentLength ?? 0) || 0,
          m: m.mimetype || '',
          c: row.created_at || null,
          u: row.updated_at || m.lastModified || null
        });
      }
    }
  }
  return { files, cursor: queue.length ? { q: queue } : null };
}

async function actionSign(cfg, body) {
  if (!core.validBucket(body.bucket)) throw bad('Nama bucket tidak valid.');
  const paths = (Array.isArray(body.paths) ? body.paths : []).filter(core.validPath).slice(0, 100);
  if (!paths.length) return { urls: {} };
  return { urls: await core.signUrls(cfg.source, body.bucket, paths, 900) };
}

/* ================================================================ job */

async function getJob(cfg, jobId) {
  const { data } = await core.rest(cfg.log, `asset_copy_jobs?id=eq.${jobId}&select=*`);
  if (!Array.isArray(data) || !data[0]) throw new HttpError(404, 'Job tidak ditemukan.');
  return data[0];
}

async function getStats(cfg, jobId) {
  const { data } = await core.rest(cfg.log, `asset_copy_job_stats?job_id=eq.${jobId}&select=*`);
  const s = (Array.isArray(data) && data[0]) || {};
  const n = (k) => Number(s[k] || 0);
  return { total: n('total'), success: n('success'), failed: n('failed'), skipped: n('skipped'), pending: n('pending'), processing: n('processing'), bytesCopied: n('bytes_copied') };
}

async function actionJobCreate(cfg, body, session) {
  const scope = ['files', 'bucket', 'all'].includes(body.scope) ? body.scope : null;
  if (!scope) throw bad('Cakupan penyalinan tidak valid.');
  const targetMode = body.targetMode === 'fixed' ? 'fixed' : 'mirror';
  let targetBucket = null;
  if (targetMode === 'fixed') {
    targetBucket = String(body.targetBucket || '').trim();
    if (!core.validBucket(targetBucket)) throw bad('Nama bucket tujuan tidak valid.');
    const exists = await core.getBucket(cfg.target, targetBucket);
    if (!exists) {
      if (!body.createTargetBucket) throw bad(`Bucket "${targetBucket}" belum ada di Supabase tujuan.`);
      await core.createBucket(cfg.target, targetBucket, { public: !!body.createTargetBucket.public });
    }
  }
  const overwrite = body.overwrite === true;
  if (overwrite && body.overwriteConfirm !== 'TIMPA') throw bad('Opsi timpa membutuhkan konfirmasi admin.');

  const row = {
    label: String(body.label || '').slice(0, 200) || null,
    scope, target_mode: targetMode, target_bucket: targetBucket,
    prefix_source: body.prefixSource === true,
    overwrite, deep_verify: body.deepVerify !== false,
    source_host: core.hostOf(cfg.source.url), target_host: core.hostOf(cfg.target.url),
    created_by: session.sub, status: 'draft'
  };
  const { data } = await core.rest(cfg.log, 'asset_copy_jobs', { method: 'POST', headers: { Prefer: 'return=representation' }, body: row });
  return { job: data[0] };
}

function destinationFor(job, srcBucket, srcPath) {
  return {
    dst_bucket: job.target_mode === 'fixed' ? job.target_bucket : srcBucket,
    dst_path: job.prefix_source ? `${srcBucket}/${srcPath}` : srcPath
  };
}

async function actionJobAdd(cfg, body) {
  const jobId = needJobId(body.jobId);
  const job = await getJob(cfg, jobId);
  if (job.status !== 'draft') throw bad('Job sudah dimulai; tidak bisa menambah file.');
  const items = Array.isArray(body.items) ? body.items.slice(0, 1000) : [];
  const rows = [];
  for (const it of items) {
    if (!it || !core.validBucket(it.bucket) || !core.validPath(it.path)) continue;
    rows.push({
      job_id: jobId, src_bucket: it.bucket, src_path: it.path,
      ...destinationFor(job, it.bucket, it.path),
      size: Number.isFinite(Number(it.size)) ? Number(it.size) : null,
      mimetype: typeof it.mimetype === 'string' ? it.mimetype.slice(0, 120) : null
    });
  }
  if (!rows.length) return { added: 0, rejected: items.length };
  await core.rest(cfg.log, 'asset_copy_items?on_conflict=job_id,src_bucket,src_path', {
    method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: rows
  });
  return { added: rows.length, rejected: items.length - rows.length };
}

async function actionJobStart(cfg, body) {
  const jobId = needJobId(body.jobId);
  const job = await getJob(cfg, jobId);
  if (job.status === 'draft') {
    await core.rest(cfg.log, `asset_copy_jobs?id=eq.${jobId}`, { method: 'PATCH', body: { status: 'ready', updated_at: nowIso() } });
  }
  return { stats: await getStats(cfg, jobId) };
}

/* ================================================================ proses penyalinan */

async function claimItems(cfg, jobId, n) {
  const stale = new Date(Date.now() - core.STALE_CLAIM_MS).toISOString();
  await core.rest(cfg.log, `asset_copy_items?job_id=eq.${jobId}&status=eq.processing&claimed_at=lt.${encodeURIComponent(stale)}`, {
    method: 'PATCH', body: { status: 'pending', claimed_at: null }
  });
  const { data: ids } = await core.rest(cfg.log, `asset_copy_items?job_id=eq.${jobId}&status=eq.pending&select=id&order=id.asc&limit=${n}`);
  if (!Array.isArray(ids) || !ids.length) return [];
  const list = ids.map(r => r.id).join(',');
  const { data } = await core.rest(cfg.log, `asset_copy_items?id=in.(${list})&status=eq.pending`, {
    method: 'PATCH', headers: { Prefer: 'return=representation' }, body: { status: 'processing', claimed_at: nowIso() }
  });
  return Array.isArray(data) ? data : [];
}

async function finishItem(cfg, item, patch) {
  await core.rest(cfg.log, `asset_copy_items?id=eq.${item.id}`, {
    method: 'PATCH',
    body: { error: null, note: null, ...patch, attempts: (item.attempts || 0) + 1, claimed_at: null, finished_at: nowIso() }
  });
}

function makeBucketEnsurer(cfg) {
  const cache = new Map();
  return (dstBucket, srcBucket, mirror) => {
    if (!cache.has(dstBucket)) {
      cache.set(dstBucket, (async () => {
        if (await core.getBucket(cfg.target, dstBucket)) return;
        if (!mirror) throw new Error(`Bucket tujuan "${dstBucket}" tidak ditemukan.`);
        const src = await core.getBucket(cfg.source, srcBucket);
        await core.createBucket(cfg.target, dstBucket, {
          public: !!(src && src.public),
          file_size_limit: src && src.file_size_limit,
          allowed_mime_types: src && src.allowed_mime_types
        });
      })().catch(e => { cache.delete(dstBucket); throw e; }));
    }
    return cache.get(dstBucket);
  };
}

async function verifyCopy(cfg, job, item, size, digest) {
  const dst = await core.findObject(cfg.target, item.dst_bucket, item.dst_path);
  if (!dst) return { ok: false, reason: 'file tidak ditemukan di tujuan setelah upload' };
  const dSize = Number((dst.metadata || {}).size);
  if (Number.isFinite(dSize) && dSize !== size) return { ok: false, reason: `ukuran tujuan ${dSize} B, sumber ${size} B` };
  const etag = cleanEtag((dst.metadata || {}).eTag);
  if (etag) {
    return etag === digest.md5
      ? { ok: true, note: 'ukuran & MD5 cocok', checksum: `md5:${digest.md5}` }
      : { ok: false, reason: 'MD5 tujuan tidak cocok dengan sumber' };
  }
  if (job.deep_verify) {
    const { buf } = await core.download(cfg.target, item.dst_bucket, item.dst_path);
    return sha256(buf) === digest.sha256
      ? { ok: true, note: 'ukuran & SHA-256 cocok (unduh ulang)', checksum: `sha256:${digest.sha256}` }
      : { ok: false, reason: 'SHA-256 tujuan tidak cocok dengan sumber' };
  }
  return { ok: true, note: 'ukuran cocok (checksum tidak diperiksa)', checksum: `sha256:${digest.sha256}` };
}

async function processItem(cfg, job, item, ensureBucket) {
  const base = { id: item.id, bucket: item.src_bucket, path: item.src_path, dst: `${item.dst_bucket}/${item.dst_path}` };
  try {
    await ensureBucket(item.dst_bucket, item.src_bucket, job.target_mode === 'mirror');

    const src = await core.findObject(cfg.source, item.src_bucket, item.src_path);
    if (!src) throw new Error('File sumber tidak ditemukan.');
    const meta = src.metadata || {};
    const size = Number(meta.size ?? meta.contentLength ?? 0) || 0;
    if (size > cfg.maxFileBytes) throw new Error(`Ukuran ${(size / 1048576).toFixed(1)} MB melebihi batas ${Math.round(cfg.maxFileBytes / 1048576)} MB.`);
    const srcEtag = cleanEtag(meta.eTag);

    // Cegah duplikasi: periksa file di path tujuan
    const existing = await core.findObject(cfg.target, item.dst_bucket, item.dst_path);
    const ownRetry = item.error && item.error.startsWith('[verifikasi]');
    if (existing) {
      const eMeta = existing.metadata || {};
      const sameSize = Number(eMeta.size) === size;
      const eEtag = cleanEtag(eMeta.eTag);
      if (sameSize && srcEtag && eEtag === srcEtag) {
        await finishItem(cfg, item, { status: 'skipped', note: 'Sudah ada di tujuan dan identik (ukuran & MD5 sama).', size, checksum: `md5:${srcEtag}` });
        return { ...base, status: 'skipped', note: 'identik' };
      }
      if (!job.overwrite && !ownRetry) {
        const why = sameSize ? 'ukuran sama, checksum tidak bisa dipastikan' : `ukuran berbeda (${eMeta.size} B vs ${size} B)`;
        await finishItem(cfg, item, { status: 'skipped', note: `Sudah ada di tujuan, ${why}. Aktifkan opsi Timpa untuk mengganti.`, size });
        return { ...base, status: 'skipped', note: 'sudah ada' };
      }
    }

    // Unduh dari sumber (GET saja, sumber tidak diubah)
    const { buf, headers } = await core.download(cfg.source, item.src_bucket, item.src_path);
    if (size && buf.length !== size) throw new Error(`Unduhan tidak lengkap (${buf.length} dari ${size} B).`);
    const digest = { md5: md5(buf), sha256: sha256(buf) };
    if (srcEtag && srcEtag !== digest.md5) throw new Error('Checksum unduhan tidak cocok dengan ETag sumber.');

    const uploadOpts = {
      contentType: meta.mimetype || headers.get('content-type') || 'application/octet-stream',
      cacheControl: meta.cacheControl || headers.get('cache-control') || undefined,
      upsert: !!existing,
      metadata: src.user_metadata && typeof src.user_metadata === 'object' ? src.user_metadata : null
    };
    let metaNote = '';
    try {
      await core.upload(cfg.target, item.dst_bucket, item.dst_path, buf, uploadOpts);
    } catch (e) {
      if (!existing && (e.status === 409 || /already exists|duplicate/i.test(e.message))) {
        await finishItem(cfg, item, { status: 'skipped', note: 'File muncul di tujuan saat proses berjalan; dilewati.', size });
        return { ...base, status: 'skipped', note: 'sudah ada' };
      }
      if (uploadOpts.metadata && e.status === 400) {
        uploadOpts.metadata = null;
        metaNote = ' Metadata kustom tidak didukung tujuan, tidak disalin.';
        await core.upload(cfg.target, item.dst_bucket, item.dst_path, buf, uploadOpts);
      } else {
        throw e;
      }
    }

    const v = await verifyCopy(cfg, job, item, buf.length, digest);
    if (!v.ok) {
      await finishItem(cfg, item, { status: 'failed', error: `[verifikasi] ${v.reason}`, size: buf.length });
      return { ...base, status: 'failed', error: v.reason };
    }
    await finishItem(cfg, item, {
      status: 'success', size: buf.length, mimetype: uploadOpts.contentType, checksum: v.checksum,
      note: (existing ? 'Menimpa file tujuan. ' : '') + v.note + '.' + metaNote
    });
    return { ...base, status: 'success', note: v.note, size: buf.length };
  } catch (e) {
    const msg = String(e.message || e).slice(0, 500);
    await finishItem(cfg, item, { status: 'failed', error: msg }).catch(() => {});
    return { ...base, status: 'failed', error: msg };
  }
}

async function actionRun(cfg, body) {
  const jobId = needJobId(body.jobId);
  const job = await getJob(cfg, jobId);
  if (job.status === 'draft') throw bad('Job belum dimulai.');
  const started = Date.now();
  const deadline = started + cfg.timeBudgetMs;
  const ensureBucket = makeBucketEnsurer(cfg);
  const processed = [];
  while (Date.now() < deadline - 2000) {
    const claimed = await claimItems(cfg, jobId, cfg.concurrency);
    if (!claimed.length) break;
    const results = await Promise.all(claimed.map(it => processItem(cfg, job, it, ensureBucket)));
    processed.push(...results);
  }
  const stats = await getStats(cfg, jobId);
  const done = stats.pending === 0 && stats.processing === 0;
  if (done && job.status !== 'done') {
    await core.rest(cfg.log, `asset_copy_jobs?id=eq.${jobId}`, { method: 'PATCH', body: { status: 'done', updated_at: nowIso() } });
  }
  return { stats, processed, done, elapsedMs: Date.now() - started };
}

async function actionRetry(cfg, body) {
  const jobId = needJobId(body.jobId);
  let filter = `job_id=eq.${jobId}&status=eq.failed`;
  if (Array.isArray(body.ids) && body.ids.length) {
    const ids = body.ids.map(Number).filter(n => Number.isInteger(n) && n > 0).slice(0, 1000);
    if (!ids.length) throw bad('Daftar item tidak valid.');
    filter += `&id=in.(${ids.join(',')})`;
  }
  // "error" sengaja dipertahankan agar retry tahu bila kegagalan sebelumnya dari verifikasi.
  await core.rest(cfg.log, `asset_copy_items?${filter}`, { method: 'PATCH', body: { status: 'pending', claimed_at: null, finished_at: null } });
  await core.rest(cfg.log, `asset_copy_jobs?id=eq.${jobId}`, { method: 'PATCH', body: { status: 'ready', updated_at: nowIso() } });
  return { stats: await getStats(cfg, jobId) };
}

/* ================================================================ riwayat */

async function actionJobs(cfg, body) {
  const limit = Math.min(Math.max(Number(body.limit) || 20, 1), 100);
  const offset = Math.max(Number(body.offset) || 0, 0);
  const { data: jobs } = await core.rest(cfg.log, `asset_copy_jobs?select=*&order=created_at.desc&limit=${limit}&offset=${offset}`);
  const ids = (jobs || []).map(j => j.id);
  let stats = [];
  if (ids.length) ({ data: stats } = await core.rest(cfg.log, `asset_copy_job_stats?job_id=in.(${ids.join(',')})&select=*`));
  const map = new Map((stats || []).map(s => [s.job_id, s]));
  return { jobs: (jobs || []).map(j => ({ ...j, stats: map.get(j.id) || null })) };
}

async function actionHistory(cfg, body) {
  const limit = Math.min(Math.max(Number(body.limit) || 25, 1), 100);
  const offset = Math.max(Number(body.offset) || 0, 0);
  const q = [`select=*`, `order=id.desc`, `limit=${limit}`, `offset=${offset}`];
  if (body.jobId) q.push(`job_id=eq.${needJobId(body.jobId)}`);
  if (['pending', 'processing', 'success', 'failed', 'skipped'].includes(body.status)) q.push(`status=eq.${body.status}`);
  if (typeof body.search === 'string' && body.search.trim()) {
    const s = body.search.trim().slice(0, 100).replace(/[%*,()"\\]/g, ' ');
    q.push(`src_path=ilike.${encodeURIComponent(`*${s}*`)}`);
  }
  const { data, headers } = await core.rest(cfg.log, `asset_copy_items?${q.join('&')}`, { headers: { Prefer: 'count=exact' } });
  const range = headers.get('content-range') || '';
  const total = Number(range.split('/')[1]) || 0;
  return { items: data || [], total };
}

/* ================================================================ handler */

const ACTIONS = {
  status: { fn: actionStatus, ready: false },
  buckets: { fn: actionBuckets },
  scan: { fn: actionScan },
  sign: { fn: actionSign },
  'job-create': { fn: actionJobCreate },
  'job-add': { fn: actionJobAdd },
  'job-start': { fn: actionJobStart },
  run: { fn: actionRun },
  retry: { fn: actionRetry },
  jobs: { fn: actionJobs },
  history: { fn: actionHistory }
};

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const cfg = core.getConfig();
  const body = await readBody(req);
  const action = String(body.action || '');

  try {
    if (action === 'ping') {
      return res.status(200).json({ authConfigured: core.authProblems(cfg).length === 0, authProblems: core.authProblems(cfg) });
    }
    if (action === 'login') {
      const ap = core.authProblems(cfg);
      if (ap.length) return res.status(503).json({ error: ap.join(' ') });
      if (loginLimited(clientIp(req))) return res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.' });
      if (!core.checkPassword(cfg, String(body.password || ''))) {
        await new Promise(r => setTimeout(r, 600));
        return res.status(401).json({ error: 'Kata sandi Asset Copier salah.' });
      }
      return res.status(200).json(core.signSession(cfg, body.email));
    }

    const session = core.verifySession(cfg, req.headers.authorization);
    if (!session) return res.status(401).json({ error: 'Sesi Asset Copier tidak valid atau kedaluwarsa. Masuk ulang.' });

    const def = ACTIONS[action];
    if (!def) return res.status(400).json({ error: 'Aksi tidak dikenal.' });
    if (def.ready !== false) assertReady(cfg);
    const out = await def.fn(cfg, body, session);
    return res.status(200).json(out);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 502;
    if (!(e instanceof HttpError)) console.error('[asset-copier]', action, e && e.message);
    return res.status(status).json({ error: String((e && e.message) || 'Terjadi kesalahan.').slice(0, 500) });
  }
};
