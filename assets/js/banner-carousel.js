/**
 * banner-carousel.js - carousel banner di section Layanan (index.html).
 * Geser (scroll-snap), tombol panah, titik, dan putar otomatis yang berhenti saat disentuh/fokus.
 */
(function () {
  'use strict';
  var track = document.getElementById('bn-track');
  if (!track) return;
  var frame = track.closest('.arch-photo');
  var slides = track.children, n = slides.length;
  var dots = frame.querySelectorAll('.bn-dots button');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var timer = null, paused = false;

  function index() { return Math.round(track.scrollLeft / track.clientWidth) || 0; }
  function go(i) {
    i = (i + n) % n;
    track.scrollTo({ left: i * track.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  }
  function sync() {
    var cur = Math.min(index(), n - 1);
    dots.forEach(function (d, k) { if (k === cur) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
    for (var k = 0; k < n; k++) slides[k].setAttribute('aria-hidden', k === cur ? 'false' : 'true');
  }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }
  function start() {
    stop();
    if (reduce || paused || document.hidden) return;
    timer = setInterval(function () { go(index() + 1); }, 5000);
  }

  frame.querySelector('.bn-prev').addEventListener('click', function () { go(index() - 1); start(); });
  frame.querySelector('.bn-next').addEventListener('click', function () { go(index() + 1); start(); });
  dots.forEach(function (d, k) { d.addEventListener('click', function () { go(k); start(); }); });
  track.addEventListener('scroll', function () { window.requestAnimationFrame(sync); }, { passive: true });
  window.addEventListener('resize', function () { track.scrollLeft = index() * track.clientWidth; });

  ['mouseenter', 'focusin', 'touchstart'].forEach(function (e) { frame.addEventListener(e, function () { paused = true; stop(); }, { passive: true }); });
  ['mouseleave', 'focusout', 'touchend'].forEach(function (e) { frame.addEventListener(e, function () { paused = false; start(); }, { passive: true }); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });

  sync(); start();
})();
