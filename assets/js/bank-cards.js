/* Kartu rekening per provider. Artwork orisinal (SVG), bukan logo resmi.
   Untuk memakai logo/artwork resmi: isi logo:'/assets/img/..' atau image:'/assets/img/..' */
(() => {
  const L = (d, c, w = 1, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${o}"/>`;
  const F = (d, c, o = 1) => `<path d="${d}" fill="${c}" opacity="${o}"/>`;
  const C = (x, y, r, c, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${o}"/>`;
  const R = (x, y, r, c, w = 1, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${o}"/>`;
  const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const tile = (id, w, h, body) => `<defs><pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${body}</pattern></defs><rect width="340" height="214" fill="url(#${id})"/>`;

  // Wayang stilasi: mahkota, kepala berhidung panjang, badan, lengan, kain
  const wayang = (x, y, s, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})">${
    F('M-2-38 5-52 9-38Z M0-38Q14-36 9-27L19-23 8-21 6-16 12-10 9 10 17 40 8 40 2 18-6 40-14 40-7 9-9-10-1-16-4-24Z', '#d8ad55')}${
    L('M7-7 22 2 30-12 M-6-7-16 8-8 20', '#d8ad55', 2.2)}${C(3, -28, 1.6, '#2a1608')}</g>`;

  const waves = (c, y, o) => rep(22, i => L(`M0 ${y + i * 4}C90 ${y - 60 + i * 7} 210 ${y + 80 - i * 2} 340 ${y - 70 + i * 6}`, c, .5, o));

  const P = {
    mandiri: { name: 'mandiri', sub: 'Bank Mandiri', bg: 'linear-gradient(135deg,#2b1709,#5a3614 55%,#241206)', fg: '#f6dfa4', font: 'Georgia,serif', layout: 'tr', chip: 1,
      art: id => tile(id, 22, 22, [[11, 5], [17, 11], [11, 17], [5, 11]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="${x === 11 ? 3 : 5}" ry="${x === 11 ? 5 : 3}" fill="none" stroke="#c99a45" opacity=".5"/>`).join('') + C(11, 11, 1.3, '#e8c271')) +
        F('M14 48H326V166H14Z', '#1d0e05', .82) + L('M14 48H326V166H14Z M19 53H321V161H19Z', '#d8ad55', 1.2) +
        F('M170 56C186 82 214 100 204 130Q198 146 181 148L178 160H162L159 148Q142 146 136 130C126 100 154 82 170 56Z', '#8a5f22') +
        L('M170 70V146 M170 135Q150 122 148 106 M170 135Q190 122 192 106 M170 114Q158 104 158 92 M170 114Q182 104 182 92', '#f0d28a', 1.1) +
        wayang(58, 112, .95) + wayang(108, 118, .82) + wayang(282, 112, .95, 1) + wayang(232, 118, .82, 1) },
    bca: { name: 'BCA', sub: 'Bank Central Asia', bg: 'linear-gradient(120deg,#00337a,#0060af)', fg: '#fff', font: '"Trebuchet MS",sans-serif', layout: 'tl', chip: 1,
      art: () => waves('#bfe0ff', 100, .22) + F('M190 0H340V214H110Z', '#1b7fd1', .35) + F('M260 0H340V214H180Z', '#64b5ff', .2) + rep(7, i => L(`M${150 + i * 26} 0l-80 214`, '#bfe0ff', .7, .35)) + F('M300 0h40v40Z', '#fff', .25) },
    bri: { name: 'BRI', sub: 'Bank Rakyat Indonesia', bg: 'radial-gradient(circle at 85% 30%,#1565b8,#032a5c 70%)', fg: '#fff', accent: '#e9c46a', font: 'Verdana,sans-serif', layout: 'tl', chip: 1,
      art: () => rep(16, i => `<ellipse cx="270" cy="88" rx="13" ry="62" fill="none" stroke="#e9c46a" opacity=".32" transform="rotate(${i * 11.25} 270 88)"/>`) + R(270, 88, 24, '#e9c46a', 2) + L('M0 180Q90 150 180 184T340 172', '#e9c46a', 1.5, .8) },
    bni: { name: 'BNI', sub: 'Bank Negara Indonesia', bg: 'linear-gradient(160deg,#00565f,#006977)', fg: '#fff', accent: '#ff8a3d', font: '"Century Gothic",sans-serif', layout: 'tr',
      art: () => F('M0 0H96C150 60 66 140 128 214H0Z', '#f15a23') + L('M108 0C162 60 78 140 140 214', '#ffb27d', 3) + rep(8, i => L(`M340 ${30 + i * 13}C270 ${20 + i * 13} 240 ${110 + i * 11} 150 214`, '#7fd4d9', .8, .4)) },
    bsi: { name: 'BSI', sub: 'Bank Syariah Indonesia', bg: 'linear-gradient(145deg,#00443d,#00776b)', fg: '#fff', accent: '#e6c36a', font: '"Palatino Linotype",Palatino,serif', layout: 'center',
      art: id => tile(id, 40, 40, L('M20 4l5 11 11 5-11 5-5 11-5-11-11-5 11-5Z M8.5 8.5h23v23h-23Z', '#e6c36a', .7, .28)) + L('M22 214V92Q22 40 90 26Q130 20 170 4Q210 20 250 26Q318 40 318 92V214', '#e6c36a', 2, .85) },
    cimb: { name: 'CIMB NIAGA', sub: 'CIMB Niaga', bg: '#8d0e18', fg: '#fff', font: '"Arial Narrow",Arial,sans-serif', layout: 'tl',
      art: () => F('M340 0V214H150Z', '#c8102e') + F('M340 58V214H235Z', '#ec1c2d') + F('M205 0H262L120 214H63Z', '#fff', .07) + L('M340 0 150 214', '#ff9aa2', 1) },
    jago: { name: 'Jago', sub: 'Bank Jago', bg: '#f7a600', fg: '#2b1b00', font: '"Avenir Next",Futura,sans-serif', layout: 'bl',
      art: () => C(276, 66, 92, '#ffc233') + C(276, 66, 56, '#ff8a00') + C(276, 66, 20, '#fff4d6') },
    dana: { name: 'DANA', sub: 'Dompet digital', bg: 'linear-gradient(135deg,#118eea,#0a66c2)', fg: '#fff', font: '"Segoe UI",sans-serif', layout: 'tl', wallet: 1,
      art: () => rep(5, i => F(`M0 ${108 + i * 22}C80 ${70 + i * 24} 190 ${170 + i * 14} 340 ${86 + i * 24}V214H0Z`, '#fff', .08)) + R(292, 44, 25, '#fff', 8, .25) },
    ovo: { name: 'OVO', sub: 'Dompet digital', bg: 'linear-gradient(130deg,#2a1152,#4c2a86)', fg: '#fff', accent: '#c9a8ff', font: 'Futura,"Century Gothic",sans-serif', layout: 'center', wallet: 1,
      art: () => rep(9, i => R(170, 107, 46 + i * 19, i % 3 ? '#8f64d6' : '#d9c2ff', i % 3 ? .8 : 1.4, .42)) + C(52, 170, 5, '#19c6c1') + C(296, 38, 9, '#d9c2ff', .7) },
    gopay: { name: 'gopay', sub: 'Dompet digital', bg: '#00aed6', fg: '#fff', font: '"Nunito","Arial Rounded MT Bold",sans-serif', layout: 'tl', wallet: 1,
      art: () => rep(6, i => `<rect x="${170 + i * 34}" y="${-30 + (i % 2) * 32}" width="20" height="190" rx="10" fill="${i % 2 ? '#007a99' : '#7fe3f5'}" opacity=".45" transform="rotate(32 ${180 + i * 34} 65)"/>`) },
    shopeepay: { name: 'ShopeePay', sub: 'Dompet digital', bg: 'linear-gradient(180deg,#f1582c,#d73f16)', fg: '#fff', font: '"Helvetica Neue",Arial,sans-serif', layout: 'tr', wallet: 1,
      art: id => tile(id, 26, 26, C(13, 13, 2, '#fff', .22)) + rep(9, i => C(i * 42, 0, 21, i % 2 ? '#ffb199' : '#fff0e9', .9)) + L('M234 176q0-34 23-34t23 34 M222 174h70l-6 60h-58Z', '#fff', 4, .2) },
    linkaja: { name: 'LinkAja', sub: 'Dompet digital', bg: '#f4f1f1', fg: '#9b0d12', font: '"Gill Sans",Calibri,sans-serif', layout: 'bl', wallet: 1,
      art: () => F('M150 0H340V214H262Z', '#e31e25') + rep(4, i => `<rect x="${196 + i * 22}" y="${22 + i * 30}" width="62" height="28" rx="14" fill="none" stroke="${i % 2 ? '#fff' : '#ff9b9e'}" stroke-width="6" transform="rotate(34 ${227 + i * 22} ${36 + i * 30})"/>`) },
    other: { sub: 'Rekening', bg: 'linear-gradient(135deg,#26252b,#4a4650)', fg: '#f3eee4', font: 'Georgia,serif', layout: 'tl', chip: 1,
      art: () => waves('#d9bd84', 110, .38) }
  };
  const MATCH = [['bsi', /\bbsi\b|syariah indonesia/], ['mandiri', /mandiri|livin/], ['bca', /\bbca\b|central asia/], ['bri', /\bbri\b|rakyat indonesia|brimo/], ['bni', /\bbni\b|negara indonesia/], ['cimb', /cimb|niaga/], ['jago', /\bjago\b/], ['dana', /\bdana\b/], ['ovo', /\bovo\b/], ['gopay', /go[\s-]?pay|gojek/], ['shopeepay', /shopee|spay/], ['linkaja', /link[\s-]?aja/]];
  const idFor = v => (MATCH.find(([, re]) => re.test(String(v || '').toLowerCase())) || ['other'])[0];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  function render(env, i) {
    const id = idFor(env.bank), p = P[id];
    const name = p.name || env.bank || 'Bank';
    return `<article class="bc-card bc-${id} bc-l-${p.layout}" data-animate="fade-up" style="--bc-bg:${esc(p.bg)};--bc-fg:${p.fg};--bc-accent:${p.accent || p.fg};--bc-font:${esc(p.font)}">
      <svg class="bc-art" viewBox="0 0 340 214" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${p.art('bcp-' + i)}</svg>
      ${p.image ? `<img class="bc-art" src="${esc(p.image)}" alt="">` : ''}
      <header class="bc-brand">${p.logo ? `<img src="${esc(p.logo)}" alt="${esc(name)}">` : `<strong>${esc(name)}</strong>`}<small>${esc(p.sub)}</small></header>
      ${p.chip ? '<span class="bc-chip" aria-hidden="true"></span>' : ''}
      <div class="bc-info">
        <div class="bc-num">${esc(env.number)}</div>
        <div class="bc-row"><span class="bc-holder">a.n. ${esc(env.holder)}</span>
          <button type="button" class="bc-copy" data-num="${esc(env.number)}" aria-label="Salin nomor ${esc(name)}" onclick="window.invitationEngine.copyAccountNumber(this.dataset.num, this)"><i data-lucide="copy"></i><span>Salin</span></button>
        </div>
      </div></article>`;
  }
  window.BankCards = { render, idFor, providers: P };
})();
