// Tema hitam putih untuk halaman jasa. Jangan dimuat di halaman undangan (u.html).
(function () {
  if (!window.tailwind) return;
  var n = {50:'#FAFAFA',100:'#F5F5F5',200:'#E5E5E5',300:'#D4D4D4',400:'#A3A3A3',500:'#737373',600:'#525252',700:'#404040',800:'#262626',900:'#171717',950:'#0A0A0A',gold:'#404040'};
  var c = tailwind.config || {}, t = c.theme = c.theme || {}, e = t.extend = t.extend || {};
  e.colors = e.colors || {};
  'slate gray zinc neutral stone red orange amber yellow lime green emerald teal cyan sky blue indigo violet purple fuchsia pink rose brand'.split(' ').forEach(function (p) { e.colors[p] = n; });
  tailwind.config = c;
})();
