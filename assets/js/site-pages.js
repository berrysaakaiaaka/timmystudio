/**
 * site-pages.js — perilaku bersama halaman publik tambahan (SEO):
 * /jasa-undangan-digital, /wedding-planner, /fitur-undangan-digital, /tema-undangan-digital.
 * Beranda (index.html) memakai skrip inline sendiri; file ini hanya untuk halaman di atas.
 * Konten halaman sudah ada di HTML (tidak bergantung JavaScript); skrip ini hanya menambah interaksi.
 * Bergantung pada config.js (getAdminWa, buildWaUrl).
 */
(function (global) {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- Reveal ---------- */
  var revealObserver = null;
  function observeReveals(root) {
    var items = (root || document).querySelectorAll('.reveal:not(.in)');
    if (!('IntersectionObserver' in global)) { items.forEach(function (el) { el.classList.add('in'); }); return; }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { en.target.classList.add('in'); revealObserver.unobserve(en.target); }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    }
    items.forEach(function (el) { revealObserver.observe(el); });
  }
  try { observeReveals(document); } catch (e) {
    document.querySelectorAll('.reveal').forEach(function (el) { el.classList.add('in'); });
  }

  /* ---------- Header ---------- */
  var masthead = $('masthead');
  if (masthead) {
    var onScroll = function () { masthead.classList.toggle('is-scrolled', global.scrollY > 8); };
    global.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------- Menu seluler ---------- */
  var toggle = $('menu-toggle');
  var drawer = $('drawer');
  if (toggle && drawer) {
    toggle.addEventListener('click', function () {
      var open = drawer.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? 'Tutup' : 'Menu';
    });
    drawer.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () {
        drawer.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.textContent = 'Menu';
      });
    });
  }

  /* ---------- FAQ accordion (markup statis di HTML) ---------- */
  var faqList = $('faq-list');
  if (faqList) {
    faqList.addEventListener('click', function (e) {
      var btn = e.target.closest('.faq-q');
      if (!btn) return;
      var item = btn.closest('.faq-item');
      var willOpen = !item.classList.contains('open');
      faqList.querySelectorAll('.faq-item.open').forEach(function (el) {
        el.classList.remove('open');
        el.querySelector('.faq-q').setAttribute('aria-expanded', 'false');
      });
      if (willOpen) { item.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); }
    });
  }

  /* ---------- Tautan WhatsApp admin (nomor dari site_settings.admin_wa) ---------- */
  function wireWhatsApp() {
    if (typeof global.getAdminWa !== 'function' || typeof global.buildWaUrl !== 'function') return;
    global.getAdminWa().then(function (wa) {
      if (!wa) return; // tanpa nomor: tombol tetap mengarah ke formulir pemesanan
      document.querySelectorAll('.js-wa').forEach(function (a) {
        a.href = global.buildWaUrl(wa, a.dataset.waText || '');
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      });
    }).catch(function () { /* biarkan fallback ke formulir pemesanan */ });
  }
  wireWhatsApp();

  global.SitePages = { observeReveals: observeReveals };
})(window);
