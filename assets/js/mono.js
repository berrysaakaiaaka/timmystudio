// Palet Timmy Studio: Obsidian #0A0A0A, Ivory #F5F3EF, Champagne Gold #C6A96B. Jangan dimuat di u.html.
(function () {
  if (!window.tailwind) return;
  var ramp = function (list) { var o = {}; '50 100 200 300 400 500 600 700 800 900 950'.split(' ').forEach(function (k, i) { o[k] = list.split(' ')[i]; }); return o; };
  var n = ramp('#EFEDE9 #E8E6E2 #DAD8D4 #C8C6C2 #9B9996 #6E6D6B #525150 #3C3B3A #232322 #141414 #0A0A0A');
  var g = ramp('#F1ECE1 #EBE2CE #E0D1AD #D3BD8C #C6A96B #C6A96B #806C43 #6B5A38 #4F432A #342D1D #1F1A11');
  g.gold = '#C6A96B';
  var c = tailwind.config || {}, t = c.theme = c.theme || {}, e = t.extend = t.extend || {};
  e.colors = e.colors || {};
  e.colors.white = '#F5F3EF'; e.colors.black = '#0A0A0A';
  'slate gray zinc neutral stone red orange yellow lime green emerald teal cyan sky blue indigo violet purple fuchsia pink rose'.split(' ').forEach(function (p) { e.colors[p] = n; });
  e.colors.amber = g; e.colors.brand = g;
  tailwind.config = c;
})();
