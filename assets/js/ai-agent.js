/**
 * ai-agent.js — Widget asisten AI Timmy Studio (ikon mengambang pojok kanan bawah).
 * Hanya dipakai index.html. Menjawab pertanyaan seputar layanan Timmy Studio dan
 * menyediakan tombol lanjut chat ke WhatsApp admin.
 *
 * Alur permintaan: POST /api/ai-agent (aturan topik dan kunci Gemini hanya ada di server).
 *
 * Konfigurasi dari halaman:
 *   TimmyStudioAgent.configure({ getKnowledge: () => string, getWaUrl: (text) => string })
 */
(function (global) {
  'use strict';

  const API_PROXY = '/api/ai-agent';
  const MAX_INPUT = 300;
  const TIMEOUT_MS = 28000;
  const STORE_KEY = 'timmystudio_ai_chat_v1';
  const NUDGE_KEY = 'timmystudio_ai_nudge_v1';

  const GREETING = 'Halo! Saya asisten virtual Timmy Studio. Saya bisa bantu soal paket, harga, tema undangan, cara pesan, dan pembayaran. Ada yang ingin ditanyakan?';
  const QUICK = ['Apa saja isi paketnya?', 'Berapa harga paketnya?', 'Bagaimana cara memesan?', 'Pembayarannya bagaimana?'];
  const NEED_ADMIN = /(nomor|whatsapp|\bwa\b|kontak|hubungi|custom|kustom|bayar|pembayaran|transfer|rekening|pesan|order|beli|token|konfirmasi|admin|nego|diskon|bantuan|komplain|refund|batal)/i;

  const WA_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="currentColor"><path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.93L2 22l5.2-1.5A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.2-1.15l-.3-.18-3.08.89.9-3-.2-.31a8.2 8.2 0 1 1 6.88 3.75Zm4.5-6.15c-.25-.12-1.46-.72-1.69-.8-.23-.08-.39-.12-.56.12-.17.25-.64.8-.78.96-.14.17-.29.19-.54.06a6.7 6.7 0 0 1-3.34-2.92c-.25-.43.25-.4.72-1.33.08-.17.04-.31-.02-.43-.06-.12-.56-1.35-.77-1.85-.2-.48-.4-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.24 3.74.59.26 1.06.41 1.42.52.6.19 1.14.16 1.57.1.48-.07 1.46-.6 1.67-1.17.2-.58.2-1.07.14-1.17-.06-.1-.23-.17-.48-.29Z"/></svg>';

  const icon = (d, size, cls) => `<svg class="${cls || ''}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  /* bentuk ikon mengikuti Lucide */
  const ICON = {
    bot: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2M20 14h2M15 13v2M9 13v2"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    minus: '<path d="M5 12h14"/>',
    grow: '<path d="M15 3h6v6M21 3l-7 7M9 21H3v-6M3 21l7-7"/>',
    shrink: '<path d="M4 14h6v6M3 21l7-7M20 10h-6V4M14 10l7-7"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    send: '<path d="M7 7h10v10M7 17 17 7"/>',
    chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>'
  };

  let cfg = { getKnowledge: () => '', getWaUrl: () => '' };
  let state = { sid: '', msgs: [] };
  let busy = false;
  let epoch = 0; // naik setiap Clear agar balasan lama diabaikan
  let els = {};

  const esc = (v) => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;');

  function newSid() {
    const a = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const buf = new Uint32Array(12);
    (global.crypto && global.crypto.getRandomValues) ? global.crypto.getRandomValues(buf) : buf.forEach((_, i) => { buf[i] = Math.floor(Math.random() * 1e9); });
    let s = 'inv-';
    for (let i = 0; i < 12; i++) s += a[buf[i] % a.length];
    return s;
  }

  function load() {
    try {
      const raw = sessionStorage.getItem(STORE_KEY);
      if (raw) {
        const o = JSON.parse(raw);
        if (o && typeof o.sid === 'string' && /^[a-z0-9-]{8,40}$/i.test(o.sid) && Array.isArray(o.msgs)) {
          state = { sid: o.sid, msgs: o.msgs.filter(m => m && (m.role === 'user' || m.role === 'bot') && typeof m.text === 'string').slice(-40) };
        }
      }
    } catch (e) { /* abaikan */ }
    if (!state.sid) state.sid = newSid();
  }
  function save() {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* abaikan */ }
  }

  /* Teks balasan AI tidak dipercaya: di-escape dulu, baru diberi format ringan. */
  function renderText(text) {
    const lines = esc(String(text).replace(/\r/g, '')).split('\n');
    let out = '', list = false;
    lines.forEach((raw) => {
      const ln = raw.replace(/^#{1,6}\s*/, '').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      const m = ln.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
      if (m) {
        if (!list) { out += '<ul>'; list = true; }
        out += '<li>' + m[1] + '</li>';
      } else {
        if (list) { out += '</ul>'; list = false; }
        if (ln.trim()) out += '<p>' + ln + '</p>';
      }
    });
    if (list) out += '</ul>';
    return out || '<p></p>';
  }

  function lastUserText() {
    for (let i = state.msgs.length - 1; i >= 0; i--) if (state.msgs[i].role === 'user') return state.msgs[i].text;
    return '';
  }

  function waUrl() {
    const q = lastUserText();
    const text = 'Halo Admin Timmy Studio, saya tadi bertanya lewat asisten AI di website.' + (q ? `\nPertanyaan saya: "${q.slice(0, 200)}"` : '');
    try { return cfg.getWaUrl(text) || ''; } catch (e) { return ''; }
  }

  function updateWaLinks() {
    const url = waUrl();
    document.querySelectorAll('.ia-wa').forEach((a) => {
      if (url) { a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.removeAttribute('data-fallback'); }
      else { a.href = '#pesan'; a.removeAttribute('target'); a.setAttribute('data-fallback', '1'); }
    });
  }

  function scrollDown() { els.log.scrollTop = els.log.scrollHeight; }

  function addBubble(role, text, opts) {
    const wrap = document.createElement('div');
    wrap.className = 'ia-msg ia-' + role;
    const av = document.createElement('span');
    av.className = 'ia-avatar';
    av.setAttribute('aria-hidden', 'true');
    if (role === 'bot') av.textContent = 'AI'; else av.innerHTML = icon(ICON.user, 16);
    const body = document.createElement('div');
    body.className = 'ia-body';
    wrap.appendChild(av);
    wrap.appendChild(body);
    const b = document.createElement('div');
    b.className = 'ia-bubble';
    if (role === 'bot') b.innerHTML = renderText(text); else b.textContent = text;
    body.appendChild(b);
    if (role === 'bot' && opts && opts.cta) {
      const a = document.createElement('a');
      a.className = 'ia-cta ia-wa';
      a.innerHTML = WA_ICON + '<span>Lanjut chat ke admin</span>';
      body.appendChild(a);
    }
    els.log.appendChild(wrap);
    updateWaLinks();
    scrollDown();
    return wrap;
  }

  function renderLog() {
    els.log.innerHTML = '';
    state.msgs.forEach((m) => addBubble(m.role, m.text));
    if (els.quick) els.quick.hidden = state.msgs.some(m => m.role === 'user');
  }

  /* Hapus percakapan: sesi AI baru, kembali ke sapaan awal. */
  function clearChat() {
    epoch++;
    busy = false;
    state = { sid: newSid(), msgs: [{ role: 'bot', text: GREETING }] };
    save();
    renderLog();
    els.quick.hidden = false;
    els.send.disabled = !els.input.value.trim();
    updateWaLinks();
    els.input.focus();
  }

  function showTyping() {
    const t = document.createElement('div');
    t.className = 'ia-msg ia-bot ia-typing';
    t.setAttribute('aria-label', 'Asisten sedang mengetik');
    t.innerHTML = '<span class="ia-avatar" aria-hidden="true">AI</span><div class="ia-bubble"><i></i><i></i><i></i></div>';
    els.log.appendChild(t);
    scrollDown();
    return t;
  }

  async function timedFetch(url, init) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try { return await fetch(url, Object.assign({}, init, { signal: ctrl.signal })); }
    finally { clearTimeout(timer); }
  }

  /* Riwayat untuk konteks multi-turn: tanpa sapaan awal dan tanpa balasan gagal. */
  function history() {
    return state.msgs.slice(0, -1)
      .filter((m) => !m.err && m.text !== GREETING)
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text.slice(0, 600) }));
  }

  async function ask(text) {
    let knowledge = '';
    try { knowledge = String(cfg.getKnowledge() || '').slice(0, 6000); } catch (e) { /* abaikan */ }

    const r = await timedFetch(API_PROXY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, sessionId: state.sid, knowledge, history: history() })
    });
    const j = await r.json().catch(() => null);
    if (r.status === 429) { const e = new Error(j && j.error || 'Terlalu banyak pertanyaan.'); e.soft = true; throw e; }
    if (r.ok && j && typeof j.reply === 'string' && j.reply.trim()) return j.reply.trim();
    throw new Error('ai-gagal');
  }

  async function send(raw) {
    const text = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, MAX_INPUT);
    if (!text || busy) return;
    busy = true;
    els.send.disabled = true;
    els.input.value = '';
    autosize();
    els.quick.hidden = true;

    state.msgs.push({ role: 'user', text });
    addBubble('user', text);
    save();

    const myEpoch = epoch;
    const typing = showTyping();
    let reply = '', failed = false, soft = '';
    try {
      reply = await ask(text);
    } catch (e) {
      failed = true;
      soft = e && e.soft ? e.message : '';
    }
    if (myEpoch !== epoch) return; // percakapan sudah di-Clear
    typing.remove();

    if (failed) {
      reply = soft || 'Maaf, asisten sedang tidak dapat menjawab. Silakan coba lagi sebentar lagi, atau lanjut chat langsung dengan admin lewat WhatsApp.';
    }
    state.msgs.push(failed ? { role: 'bot', text: reply, err: true } : { role: 'bot', text: reply });
    addBubble('bot', reply, { cta: failed || NEED_ADMIN.test(text) || /whatsapp|admin/i.test(reply) });
    save();

    busy = false;
    els.send.disabled = !els.input.value.trim();
    els.input.focus();
  }

  function autosize() {
    els.input.style.height = 'auto';
    els.input.style.height = Math.min(els.input.scrollHeight, 110) + 'px';
  }

  function setMin(on) {
    els.root.classList.toggle('is-min', on);
    els.min.setAttribute('aria-label', on ? 'Kembalikan chat' : 'Perkecil chat');
    if (!on) scrollDown();
  }
  function setMax(on) {
    setMin(false);
    els.root.classList.toggle('is-max', on);
    els.max.setAttribute('aria-label', on ? 'Kembalikan ukuran chat' : 'Perbesar chat');
    fitViewport();
    scrollDown();
  }

  /* Keyboard virtual: tinggi dan posisi panel mengikuti area layar yang benar-benar terlihat. */
  function fitViewport() {
    const vv = global.visualViewport;
    if (!vv) return;
    els.root.style.setProperty('--ia-vh', vv.height + 'px');
    els.root.style.setProperty('--ia-kb', Math.max(0, global.innerHeight - vv.height - vv.offsetTop) + 'px');
    els.root.style.setProperty('--ia-top', vv.offsetTop + 'px');
    if (els.root.classList.contains('is-open')) scrollDown(); // pesan terbaru tetap terlihat saat keyboard muncul
  }

  function open() {
    setMin(false);
    fitViewport();
    els.panel.hidden = false;
    requestAnimationFrame(() => { els.root.classList.add('is-open'); scrollDown(); });
    els.fab.setAttribute('aria-expanded', 'true');
    els.nudge.hidden = true;
    try { sessionStorage.setItem(NUDGE_KEY, '1'); } catch (e) { /* abaikan */ }
    updateWaLinks();
    setTimeout(() => els.input.focus(), 60);
  }
  function close() {
    els.root.classList.remove('is-open');
    els.fab.setAttribute('aria-expanded', 'false');
    setTimeout(() => { if (!els.root.classList.contains('is-open')) els.panel.hidden = true; }, 220);
    els.fab.focus();
  }

  function build() {
    const root = document.createElement('div');
    root.className = 'ia-root';
    root.innerHTML = `
      <div class="ia-nudge" hidden>Ada pertanyaan? Tanya asisten Timmy Studio</div>
      <section class="ia-panel" id="ia-panel" role="dialog" aria-label="Timmy AI" hidden>
        <header class="ia-head">
          <span class="ia-mark">${icon(ICON.bot, 20)}</span>
          <span class="ia-id"><strong class="ia-title">Timmy AI</strong><span class="ia-sub">Customer Support</span></span>
          <span class="ia-tools">
            <button type="button" class="ia-clear">Clear</button>
            <button type="button" class="ia-tool ia-min" aria-label="Perkecil chat">${icon(ICON.minus, 18)}</button>
            <button type="button" class="ia-tool ia-max" aria-label="Perbesar chat">${icon(ICON.grow, 16, 'ia-ico-grow')}${icon(ICON.shrink, 16, 'ia-ico-shrink')}</button>
            <button type="button" class="ia-tool ia-close" aria-label="Tutup chat">${icon(ICON.x, 18)}</button>
          </span>
        </header>
        <div class="ia-log" role="log" aria-live="polite"></div>
        <div class="ia-quick"></div>
        <div class="ia-foot">
          <form class="ia-form" autocomplete="off">
            <label class="ia-sr" for="ia-input">Tulis pertanyaan Anda</label>
            <textarea id="ia-input" rows="1" maxlength="${MAX_INPUT}" placeholder="Tulis pertanyaan Anda…"></textarea>
            <button type="submit" class="ia-send" aria-label="Kirim" disabled>
              ${icon(ICON.send, 18)}
            </button>
          </form>
        </div>
      </section>
      <button type="button" class="ia-fab" aria-label="Buka asisten AI Timmy Studio" aria-expanded="false" aria-controls="ia-panel">
        ${icon(ICON.chat, 24)}
      </button>`;
    document.body.appendChild(root);
    els = {
      root, panel: root.querySelector('.ia-panel'), fab: root.querySelector('.ia-fab'),
      nudge: root.querySelector('.ia-nudge'), log: root.querySelector('.ia-log'),
      quick: root.querySelector('.ia-quick'), form: root.querySelector('.ia-form'),
      input: root.querySelector('#ia-input'), send: root.querySelector('.ia-send'),
      close: root.querySelector('.ia-close'), clear: root.querySelector('.ia-clear'),
      min: root.querySelector('.ia-min'), max: root.querySelector('.ia-max')
    };

    // Riwayat atau sapaan awal
    if (!state.msgs.length) {
      state.msgs.push({ role: 'bot', text: GREETING });
    }
    renderLog();
    els.quick.innerHTML = QUICK.map(q => `<button type="button" class="ia-chip">${esc(q)}</button>`).join('');

    els.fab.addEventListener('click', () => (els.root.classList.contains('is-open') ? close() : open()));
    els.close.addEventListener('click', close);
    els.clear.addEventListener('click', clearChat);
    els.min.addEventListener('click', () => setMin(!els.root.classList.contains('is-min')));
    els.max.addEventListener('click', () => setMax(!els.root.classList.contains('is-max')));
    els.root.querySelector('.ia-id').addEventListener('click', () => { if (els.root.classList.contains('is-min')) setMin(false); });
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', fitViewport);
      global.visualViewport.addEventListener('scroll', fitViewport);
    }
    els.quick.addEventListener('click', (e) => { const b = e.target.closest('.ia-chip'); if (b) send(b.textContent); });
    els.form.addEventListener('submit', (e) => { e.preventDefault(); send(els.input.value); });
    els.input.addEventListener('input', () => { autosize(); els.send.disabled = busy || !els.input.value.trim(); });
    els.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(els.input.value); }
    });
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && els.root.classList.contains('is-open')) close(); });
    root.addEventListener('click', (e) => {
      const a = e.target.closest('.ia-wa');
      if (a && a.getAttribute('data-fallback')) { close(); } // tanpa nomor admin: menuju formulir pemesanan
    });

    // Ajakan singkat sekali per sesi
    let nudged = false;
    try { nudged = sessionStorage.getItem(NUDGE_KEY) === '1'; } catch (e) { /* abaikan */ }
    if (!nudged) {
      setTimeout(() => { if (!els.root.classList.contains('is-open')) { els.nudge.hidden = false; setTimeout(() => { els.nudge.hidden = true; }, 8000); } }, 5000);
      try { sessionStorage.setItem(NUDGE_KEY, '1'); } catch (e) { /* abaikan */ }
    }
    updateWaLinks();
  }

  const api = {
    configure(o) { cfg = Object.assign({}, cfg, o || {}); if (els.root) updateWaLinks(); },
    open() { if (els.root && !els.root.classList.contains('is-open')) open(); },
    refreshWa() { if (els.root) updateWaLinks(); }
  };
  global.TimmyStudioAgent = api;

  function init() { if (els.root) return; load(); build(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window);
