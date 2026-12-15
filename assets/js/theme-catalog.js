/**
 * theme-catalog.js — katalog tema pada /tema-undangan-digital.
 * Memakai sumber data dan penyajian yang sama dengan katalog di beranda
 * (tabel templates lewat window.supabaseClient, sampul lewat cover-thumbnail.js).
 * Konten editorial halaman ada di HTML; skrip ini hanya mengisi grid tema aktif.
 */
(function (global) {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  };
  var ICON_ARROW = '<svg class="orn orn-arrow" aria-hidden="true"><use href="/assets/img/ornaments.svg#i-arrow"/></svg>';

  var templates = [];
  var activeCategory = 'all';

  function coverHtml(t) {
    var c = t.default_colors_json || { bg: '#f5f2ef', text: '#2b2128' };
    if (typeof global.renderStaticCoverThumbnail === 'function') return global.renderStaticCoverThumbnail(t);
    return '<div style="width:100%;height:100%;display:grid;place-items:center;background:' + esc(c.bg) + ';color:' + esc(c.text) +
      ';font-family:var(--font-display);font-size:1.3rem;padding:1rem;text-align:center">' + esc(t.name) + '</div>';
  }

  function renderFilters() {
    var seen = {};
    templates.forEach(function (t) { seen[(t.category || 'lainnya').toLowerCase()] = true; });
    var cats = ['all'].concat(Object.keys(seen));
    $('catalog-filters').innerHTML = cats.length > 2 ? cats.map(function (cat) {
      var label = cat === 'all' ? 'Semua' : cat.charAt(0).toUpperCase() + cat.slice(1);
      return '<button type="button" class="cat-tab" data-cat="' + esc(cat) + '" aria-pressed="' + (cat === activeCategory) + '">' + esc(label) + '</button>';
    }).join('') : '';
  }

  function renderGrid() {
    var grid = $('catalog-grid');
    var list = activeCategory === 'all' ? templates : templates.filter(function (t) {
      return (t.category || 'lainnya').toLowerCase() === activeCategory;
    });
    if (!list.length) {
      grid.innerHTML = '<p class="empty-note">' + (templates.length ? 'Belum ada tema pada kategori ini.' : 'Katalog tema sedang disiapkan.') + '</p>';
      return;
    }
    grid.innerHTML = list.map(function (t, i) {
      var href = '/u?preview=true&admin_template_preview=true&tpl_id=' + encodeURIComponent(t.id) + '&tpl_slug=' + encodeURIComponent(t.slug || '');
      return '<article class="tpl reveal" style="--d:' + (Math.min(i, 7) * 0.06) + 's">' +
        '<a class="tpl-link" href="' + href + '" target="_blank" rel="noopener noreferrer" aria-label="Preview tema ' + esc(t.name) + ' (tab baru)">' +
        '<div class="tpl-frame"><div class="tpl-cover">' + coverHtml(t) + '</div>' +
        '<span class="tpl-hover">Preview ' + ICON_ARROW + '</span></div></a>' +
        '<div class="tpl-info"><h3 class="tpl-name">' + esc(t.name) + '</h3>' +
        '<p class="tpl-meta"><span>' + esc(t.category || 'Tema') + '</span>' +
        (t.is_premium ? '<span class="dot"></span><span>Premium</span>' : '') + '</p></div></article>';
    }).join('');
    if (typeof global.fitCoverThumbnails === 'function') global.fitCoverThumbnails(grid);
    if (global.SitePages) global.SitePages.observeReveals(grid);
  }

  $('catalog-filters').addEventListener('click', function (e) {
    var b = e.target.closest('.cat-tab');
    if (!b) return;
    activeCategory = b.dataset.cat;
    renderFilters();
    renderGrid();
  });

  async function loadTemplates() {
    try {
      var client = global.supabaseClient;
      if (client) {
        var res = await client
          .from('templates')
          .select('id, name, slug, category, is_active, is_premium, preview_url, default_colors_json, config_json')
          .eq('is_active', true)
          .order('id', { ascending: true });
        if (!res.error && Array.isArray(res.data)) templates = res.data;
        else if (res.error) console.warn('Gagal memuat tema:', res.error.message);
      }
    } catch (err) { console.warn('Gagal memuat tema:', err); }
    renderFilters();
    renderGrid();
  }

  loadTemplates();
})(window);
