/* Hisaab art: vector cover artworks and statement charts, as SVG strings.
   Every function is pure: the same inputs always draw the same picture. Output uses only paths, circles, rects, lines, text
   and transforms, so the same strings can be shown on screen and converted to true vector PDF (svg2pdf).
   Covers (HisaabArt.cover): contour, ribbons, rangoli, weave. Charts (HisaabArt.chart): radial, treemap, calendar, lollipop. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HisaabArt = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- seeded random and noise ---------- */
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function RNG(seed) {
    var r = mulberry32((seed >>> 0) ^ 0x9e3779b9); r(); r();
    var o = function () { return r(); };
    o.range = function (a, b) { return a + (b - a) * r(); };
    o.int = function (a, b) { return Math.floor(a + (b - a + 1) * r()); };
    o.pick = function (arr) { return arr[Math.floor(r() * arr.length)]; };
    o.chance = function (p) { return r() < p; };
    o.shuffle = function (a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
    return o;
  }
  function mkNoise(R) {
    var N = 64, g = [], i; for (i = 0; i < N * N; i++) g.push(R());
    var s = function (t) { return t * t * (3 - 2 * t); };
    var v = function (a, b) { return g[(((b % N) + N) % N) * N + (((a % N) + N) % N)]; };
    return function (x, y) { var xi = Math.floor(x), yi = Math.floor(y), xf = s(x - xi), yf = s(y - yi);
      var a = v(xi, yi), b = v(xi + 1, yi), c = v(xi, yi + 1), d = v(xi + 1, yi + 1);
      return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf; };
  }
  function fbm(n, x, y) { return n(x, y) * .6 + n(x * 2.03 + 7.1, y * 2.03 + 3.3) * .28 + n(x * 4.1 + 1.7, y * 4.1 + 9.2) * .12; }

  /* ---------- helpers ---------- */
  function f(v) { return Math.round(v * 10) / 10; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function num(v) { v = Math.round(v); var s = String(Math.abs(v)); var r = s.length > 3 ? s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + s.slice(-3) : s; return (v < 0 ? '-' : '') + r; }
  function inr(v) { return '₹' + num(v); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function hex2rgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join(''); var n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function rgb2hex(a) { return '#' + a.map(function (v) { return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'); }).join(''); }
  function mix(a, b, t) { var x = hex2rgb(a), y = hex2rgb(b); return rgb2hex(x.map(function (v, i) { return v + (y[i] - v) * t; })); }
  function lighten(c, t) { return mix(c, '#ffffff', t); }
  function lum(c) { var r = hex2rgb(c).map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r[0] + .7152 * r[1] + .0722 * r[2]; }
  function ramp(cols, t) { t = clamp(t, 0, 1) * (cols.length - 1); var i = Math.min(cols.length - 2, Math.floor(t)); return mix(cols[i], cols[i + 1], t - i); }
  var PALS = {
    Coral: { name: 'Coral', bg: '#fff1e6', c: ['#f65c4b', '#d93626', '#ffd9a3', '#17140f', '#d6f26a'], ink: '#17140f', dark: false },
    Ocean: { name: 'Ocean', bg: '#eaf4ff', c: ['#2f5be0', '#2a9fd6', '#b7e0ff', '#0b2a5b', '#7fe0d0'], ink: '#0b2a5b', dark: false },
    Forest: { name: 'Forest', bg: '#eef3e2', c: ['#0d8a74', '#2f6b3a', '#d6f26a', '#17301f', '#ffd9a3'], ink: '#17301f', dark: false },
    Dusk: { name: 'Dusk', bg: '#1d1533', c: ['#7c3aed', '#c9246f', '#c9b8ff', '#ffb199', '#f65c4b'], ink: '#f4efe6', dark: true },
    Mono: { name: 'Mono', bg: '#f4f1ea', c: ['#17140f', '#4a463e', '#8c867a', '#c9c3b6', '#f65c4b'], ink: '#17140f', dark: false }
  };
  function brights(pal) { var b = pal.c.filter(function (c) { return pal.dark || lum(c) > .06; }); return b.length >= 3 ? b : pal.c; }
  var FONT_BODY = "'DM Sans',system-ui,sans-serif", FONT_DISP = "'Bricolage Grotesque','DM Sans',system-ui,sans-serif";
  function svgWrap(w, h, inner, bg) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" font-family="' + FONT_BODY + '">' + (bg ? '<rect width="' + w + '" height="' + h + '" fill="' + bg + '"/>' : '') + inner + '</svg>';
  }
  function T(x, y, txt, sz, fill, o) { o = o || {};
    return '<text x="' + f(x) + '" y="' + f(y) + '" font-size="' + sz + '" fill="' + (fill || '#17140f') + '"' + (o.w ? ' font-weight="' + o.w + '"' : '') + (o.a ? ' text-anchor="' + o.a + '"' : '') + (o.fam ? ' font-family="' + o.fam + '"' : '') + (o.op ? ' fill-opacity="' + o.op + '"' : '') + '>' + esc(txt) + '</text>';
  }
  function circ(x, y, r, fill, extra) { return '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(r) + '" fill="' + fill + '"' + (extra || '') + '/>'; }
  function rect(x, y, w, h, fill, rx, extra) { return '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '"' + (rx ? ' rx="' + rx + '"' : '') + ' fill="' + fill + '"' + (extra || '') + '/>'; }
  function line(x1, y1, x2, y2, stroke, sw, extra) { return '<line x1="' + f(x1) + '" y1="' + f(y1) + '" x2="' + f(x2) + '" y2="' + f(y2) + '" stroke="' + stroke + '" stroke-width="' + sw + '"' + (extra || '') + '/>'; }
  function pth(d, fill, extra) { return '<path d="' + d + '" fill="' + fill + '"' + (extra || '') + '/>'; }
  function strk(d, stroke, sw, extra) { return '<path d="' + d + '" fill="none" stroke="' + stroke + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round"' + (extra || '') + '/>'; }
  function clk(cx, cy, r, a) { return [cx + r * Math.sin(a), cy - r * Math.cos(a)]; }
  var RUP = 'M-.28 -.4H.28M-.28 -.15H.28M-.28 -.4H-.02C.3 -.4 .3 .1 -.02 .1H-.28L.2 .6';
  var HEART = 'M12 20.5S3.5 15.6 3.5 9.6A4.6 4.6 0 0 1 12 7.2a4.6 4.6 0 0 1 8.5 2.4c0 6-8.5 10.9-8.5 10.9z';
  var ICONS = {
    coin: { b: '<path d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 1 0 0-19z"/>', f: '<path d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 1 0 0-19z"/><path transform="translate(12 12) scale(7.4)" stroke-width=".24" d="' + RUP + '"/>' },
    note: { b: '<path d="M2.5 6.5h19v11h-19z"/>', f: '<path d="M2.5 6.5h19v11h-19z"/><path d="M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z"/><path d="M5.5 9.5v.01M18.5 14.5v.01"/>' },
    bag: { b: '<path d="M5.5 8h13l-1.2 12.5H6.7z"/>', f: '<path d="M5.5 8h13l-1.2 12.5H6.7z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>' },
    bus: { b: '<path d="M5 3.5h14a1.5 1.5 0 0 1 1.5 1.5v11.5h-17V5A1.5 1.5 0 0 1 5 3.5z"/>', f: '<path d="M5 3.5h14a1.5 1.5 0 0 1 1.5 1.5v11.5h-17V5A1.5 1.5 0 0 1 5 3.5z"/><path d="M3.5 10h17M7 16.5v3M17 16.5v3"/><path d="M7.5 13.2v.01M16.5 13.2v.01"/>' },
    fork: { b: '<path d="M14 11.2V4.6c2.4 1 3.5 3.4 3.5 6.6z"/>', f: '<path d="M6 3v5.5a2.2 2.2 0 0 0 4.4 0V3M8.2 11v10"/><path d="M17.5 21V3c-2.6 1.4-3.6 4.4-3.6 8.2H17.5"/>' },
    popcorn: { b: '<path d="M6 11.5h12l-1.4 9.5H7.4z"/>', f: '<path d="M6 11.5h12l-1.4 9.5H7.4z"/><path d="M10.2 11.5l.5 9.5M13.8 11.5l-.5 9.5"/><path d="M6.5 11.5a2.7 2.7 0 0 1-.6-5.3A3.2 3.2 0 0 1 12 4.6a3.2 3.2 0 0 1 6 1.6 2.7 2.7 0 0 1-.5 5.3"/>' },
    health: { b: '<path d="' + HEART + '"/>', f: '<path d="' + HEART + '"/><path d="M12 10.2v5M9.5 12.7h5"/>' },
    house: { b: '<path d="M5.5 10.2v10.3h13V10.2L12 4.5z"/>', f: '<path d="M3 11.5L12 3.5l9 8M5.5 10.2v10.3h13V10.2M10 20.5v-5.5h4v5.5"/>' },
    bolt: { b: '<path d="M13.5 2.5L4.5 14h6.5l-1 7.5 9-11.5h-6.5z"/>', f: '<path d="M13.5 2.5L4.5 14h6.5l-1 7.5 9-11.5h-6.5z"/>' },
    phone: { b: '<path d="M7 2.5h10a1 1 0 0 1 1 1v17a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-17a1 1 0 0 1 1-1z"/>', f: '<path d="M7 2.5h10a1 1 0 0 1 1 1v17a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-17a1 1 0 0 1 1-1z"/><path d="M10.2 18.7h3.6M10 5.6h4"/>' },
    piggy: { b: '<path d="M4 12a8 6 0 1 0 16 0a8 6 0 1 0-16 0z"/>', f: '<path d="M4 12a8 6 0 1 0 16 0a8 6 0 1 0-16 0z"/><path d="M8.5 17.2V20M15.5 17.2V20M15 6.4l2.4-2.6.6 3.6M4.2 11c-1.6-.4-2.2-1.6-1.8-2.8M9.6 8.4h4.2M17 11.2v.01"/>' }
  };
  function icon(n, x, y, s, col, tint, sw) {
    var I = ICONS[n] || ICONS.coin, k = +(s / 24).toFixed(4);
    return '<g transform="translate(' + f(x - s / 2) + ' ' + f(y - s / 2) + ') scale(' + k + ')">' + (tint ? '<g fill="' + tint + '" stroke="none">' + I.b + '</g>' : '') + '<g fill="none" stroke="' + col + '" stroke-width="' + (sw || 1.7) + '" stroke-linecap="round" stroke-linejoin="round">' + I.f + '</g></g>';
  }

  /* ============================== covers (960 x 540, same pictures as the gallery) ============================== */
  function contour(seed, pal, w, h) {                                  // A1 Contour Atlas
    var R = RNG(seed), N = mkNoise(R), cell = 10, cols = Math.ceil(w / cell) + 1, rows = Math.ceil(h / cell) + 1;
    var sc = R.range(.003, .0048), ox = R.range(0, 40), oy = R.range(0, 40), i, j, k;
    var peaks = [0, 1, 2].map(function () { return { x: R.range(.1, .9) * w, y: R.range(.1, .9) * h, r: R.range(160, 330), a: R.range(.25, .55) }; });
    var g = [];
    for (j = 0; j < rows; j++) { g[j] = []; for (i = 0; i < cols; i++) {
      var x = i * cell, y = j * cell, v = fbm(N, x * sc + ox, y * sc + oy);
      for (k = 0; k < 3; k++) { var p = peaks[k], d = Math.hypot(x - p.x, y - p.y) / p.r; v += p.a * Math.exp(-d * d); }
      g[j][i] = v; } }
    var lv = 26, lo = .3, hi = 1.15, out = '', cs = [pal.c[0], pal.c[1], pal.c[3], pal.c[2]];
    for (k = 0; k < lv; k++) {
      var L = lo + (hi - lo) * k / (lv - 1), d2 = '';
      for (j = 0; j < rows - 1; j++) for (i = 0; i < cols - 1; i++) {
        var a = g[j][i], b = g[j][i + 1], c = g[j + 1][i + 1], dd = g[j + 1][i];
        var idx = (a > L ? 8 : 0) + (b > L ? 4 : 0) + (c > L ? 2 : 0) + (dd > L ? 1 : 0);
        if (idx === 0 || idx === 15) continue;
        var x0 = i * cell, y0 = j * cell, t = (L - a) / (b - a), T_ = [x0 + t * cell, y0];
        var R_ = [x0 + cell, y0 + ((L - b) / (c - b)) * cell], B_ = [x0 + ((L - dd) / (c - dd)) * cell, y0 + cell], L_ = [x0, y0 + ((L - a) / (dd - a)) * cell];
        var segs = { 1: [L_, B_], 2: [B_, R_], 3: [L_, R_], 4: [T_, R_], 5: [T_, L_, B_, R_], 6: [T_, B_], 7: [T_, L_], 8: [T_, L_], 9: [T_, B_], 10: [T_, R_, L_, B_], 11: [T_, R_], 12: [L_, R_], 13: [B_, R_], 14: [L_, B_] }[idx];
        for (var q = 0; q < segs.length; q += 2) d2 += 'M' + f(segs[q][0]) + ' ' + f(segs[q][1]) + 'L' + f(segs[q + 1][0]) + ' ' + f(segs[q + 1][1]);
      }
      var t2 = k / (lv - 1), col = ramp(cs, t2), major = k % 4 === 0;
      out += '<path d="' + d2 + '" fill="none" stroke="' + col + '" stroke-width="' + (major ? 3 : 1.6) + '" stroke-linecap="round" opacity="' + (major ? 1 : .8) + '"/>';
    }
    return svgWrap(w, h, out, pal.bg);
  }
  function ribbons(seed, pal, w, h) {                                  // A2 Flow Ribbons
    var R = RNG(seed), N = mkNoise(R), sc = R.range(.0016, .0026), out = '', s, n;
    var ang = function (x, y) { return (fbm(N, x * sc + 5, y * sc + 5) - .5) * Math.PI * 5.2; };
    for (n = 0; n < 90; n++) {
      var x = R.range(0, w), y = R.range(0, h), d = 'M' + f(x) + ' ' + f(y);
      for (s = 0; s < 90 && x < w + 30 && x > -60 && y > -30 && y < h + 30; s++) { var a = ang(x, y); x += Math.cos(a) * 5; y += Math.sin(a) * 5; d += 'L' + f(x) + ' ' + f(y); }
      out += strk(d, pal.ink, 1, ' opacity=".2"');
    }
    var cols = brights(pal), starts = []; for (var gy = 0; gy < 8; gy++) for (var gx = 0; gx < 13; gx++) starts.push([(gx + R()) * w / 13, (gy + R()) * h / 8]);
    starts = R.shuffle(starts);
    for (n = 0; n < starts.length; n++) {
      var x2 = starts[n][0], y2 = starts[n][1], len = R.int(40, 120), wm = R.range(5, 17), L = [], Rr = [], p = [];
      for (s = 0; s < len; s++) { var a2 = ang(x2, y2); p.push([x2, y2, a2]); x2 += Math.cos(a2) * 5; y2 += Math.sin(a2) * 5; }
      p.forEach(function (q, i) { var t = i / (len - 1), ww = Math.sin(Math.PI * t) * wm * (.6 + .4 * Math.sin(t * 7 + n));
        L.push([q[0] + Math.cos(q[2] + 1.5708) * ww, q[1] + Math.sin(q[2] + 1.5708) * ww]); Rr.push([q[0] - Math.cos(q[2] + 1.5708) * ww, q[1] - Math.sin(q[2] + 1.5708) * ww]); });
      var d3 = 'M' + L.map(function (q) { return f(q[0]) + ' ' + f(q[1]); }).join('L') + 'L' + Rr.reverse().map(function (q) { return f(q[0]) + ' ' + f(q[1]); }).join('L') + 'Z';
      out += pth(d3, cols[n % cols.length], ' fill-opacity=".88"');
    }
    return svgWrap(w, h, out, pal.bg);
  }
  function rangoli(seed, pal, w, h) {                                  // A3 Rangoli Mandala
    var R = RNG(seed), out = '';
    function pp(cx, cy, r, a, lat) { return [cx + r * Math.cos(a) - lat * Math.sin(a), cy + r * Math.sin(a) + lat * Math.cos(a)]; }
    function P(q) { return f(q[0]) + ' ' + f(q[1]); }
    function makeSpec(R) {
      var sym = R.pick([8, 10, 12, 16]), spec = [], used = 0, types = ['petal', 'dots', 'scallop', 'tri', 'band', 'petal', 'diamond', 'rays'], c = 0;
      while (used < .96) { var t = R.pick(types), th = t === 'band' ? R.range(.025, .04) : R.range(.07, .13); if (used + th > 1) break; spec.push({ t: t, a: used, b: used + th, c: (c++) % 5, m: R.pick([1, 1, 2]) }); used += th + R.range(.004, .014); }
      return { sym: sym, spec: spec, hub: R.pick(pal.c.slice(0, 3)) };
    }
    function draw(cx, cy, rad, S) {
      var s = '', sym = S.sym, TAU = Math.PI * 2;
      s += circ(cx, cy, rad, pal.dark ? lighten(pal.bg, .06) : lighten(pal.c[2], .55), ' opacity=".55"');
      S.spec.map(function (r, i) { return i; }).sort(function (a, b) { var sa = S.spec[a].t === 'scallop', sb = S.spec[b].t === 'scallop'; return sa && sb ? b - a : sa ? -1 : sb ? 1 : a - b; }).forEach(function (ri) { var rg = S.spec[ri];
        var r0 = rad * (.1 + rg.a * .9), r1 = rad * (.1 + rg.b * .9), mid = (r0 + r1) / 2, col = pal.c[rg.c], alt = pal.c[(rg.c + 2) % 5], n = sym * rg.m, k, a;
        if (rg.t === 'petal') {
          for (k = 0; k < n; k++) { a = k / n * TAU + ri * .07; var wd = Math.min((r1 - r0) * .55, TAU * r0 / n * .55);
            var A = pp(cx, cy, r0, a, 0), Bt = pp(cx, cy, r1, a, 0), L1 = pp(cx, cy, r0 + (r1 - r0) * .3, a, -wd), L2 = pp(cx, cy, r0 + (r1 - r0) * .8, a, -wd * .7), R1 = pp(cx, cy, r0 + (r1 - r0) * .3, a, wd), R2 = pp(cx, cy, r0 + (r1 - r0) * .8, a, wd * .7);
            s += '<path d="M' + P(A) + 'C' + P(L1) + ' ' + P(L2) + ' ' + P(Bt) + 'C' + P(R2) + ' ' + P(R1) + ' ' + P(A) + 'Z" fill="' + col + '" stroke="' + pal.ink + '" stroke-width="1.2"/>';
            s += circ.apply(null, pp(cx, cy, r0 + (r1 - r0) * .55, a, 0).concat([Math.max(1.4, (r1 - r0) * .07), alt])); }
        } else if (rg.t === 'dots') {
          for (k = 0; k < n * 2; k++) { a = k / (n * 2) * TAU; var q = pp(cx, cy, mid, a, 0); s += circ(q[0], q[1], (r1 - r0) * (k % 2 ? .2 : .34), k % 2 ? alt : col); }
        } else if (rg.t === 'scallop') {
          n = Math.max(n, Math.ceil(Math.PI * r0 / ((r1 - r0) * 1.3))); var d = ''; for (k = 0; k < n; k++) { var a0 = k / n * TAU, a1 = (k + 1) / n * TAU, p0 = pp(cx, cy, r0, a0, 0), p1 = pp(cx, cy, r0, a1, 0), rr = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / 2; d += (k ? '' : 'M' + P(p0)) + 'A' + f(rr) + ' ' + f(rr) + ' 0 0 1 ' + P(p1); }
          s += pth(d + 'Z', col, ' stroke="' + pal.ink + '" stroke-width="1.2"');
        } else if (rg.t === 'tri') {
          for (k = 0; k < n; k++) { a = k / n * TAU; var hw = Math.min(TAU * r0 / n * .42, (r1 - r0) * .6), A2_ = pp(cx, cy, r0, a, -hw), B2 = pp(cx, cy, r0, a, hw), C2 = pp(cx, cy, r1, a, 0);
            s += pth('M' + P(A2_) + 'L' + P(B2) + 'L' + P(C2) + 'Z', k % 2 ? alt : col); }
        } else if (rg.t === 'band') {
          s += circ(cx, cy, mid, 'none', ' stroke="' + col + '" stroke-width="' + f(r1 - r0) + '"');
          s += circ(cx, cy, r1, 'none', ' stroke="' + pal.ink + '" stroke-width="1.2"') + circ(cx, cy, r0, 'none', ' stroke="' + pal.ink + '" stroke-width="1.2"');
        } else if (rg.t === 'diamond') {
          for (k = 0; k < n; k++) { a = k / n * TAU; var hw2 = Math.min(TAU * mid / n * .5, (r1 - r0) * .55);
            s += pth('M' + P(pp(cx, cy, r0, a, 0)) + 'L' + P(pp(cx, cy, mid, a, hw2)) + 'L' + P(pp(cx, cy, r1, a, 0)) + 'L' + P(pp(cx, cy, mid, a, -hw2)) + 'Z', k % 2 ? alt : col); }
        } else {
          for (k = 0; k < n * 2; k++) { a = k / (n * 2) * TAU; var u = pp(cx, cy, r0, a, 0), v = pp(cx, cy, k % 2 ? mid : r1, a, 0); s += strk('M' + P(u) + 'L' + P(v), col, Math.max(1.5, rad * .007)); }
        }
      });
      var hr = rad * .12; s += circ(cx, cy, hr, S.hub, ' stroke="' + pal.ink + '" stroke-width="1.5"');
      for (var q = 0; q < sym; q++) { var pt = pp(cx, cy, hr * .55, q / sym * TAU, 0); s += circ(pt[0], pt[1], hr * .12, pal.ink); }
      s += circ(cx, cy, hr * .2, pal.ink); return s;
    }
    var S1 = makeSpec(R), S2 = makeSpec(R), S3 = makeSpec(R);
    for (var g = 0; g < 6; g++) out += circ(w / 2, h / 2, 300 + g * 55, 'none', ' stroke="' + pal.ink + '" stroke-opacity=".10" stroke-width="1"');
    out += draw(30, h * .5, 190, S2) + draw(w - 30, h * .5, 190, S3) + draw(w / 2, h / 2, 282, S1);
    return svgWrap(w, h, out, pal.bg);
  }
  function weave(seed, pal, w, h) {                                    // A4 Truchet Weave
    var R = RNG(seed), s = w / 16, cols = 16, rows = Math.ceil(h / s), out = '', i, j;
    var pool = R.shuffle([0, 1, 2, 3, 4]).slice(0, 4).map(function (k) { return pal.c[k]; }), cells = [];
    for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) cells.push([i, j, R() < .5 ? 0 : 1, R.int(0, 3)]);
    var h2 = s / 2;
    function arcs(i, j, t) { var x = i * s, y = j * s;
      return t === 0 ? ['M' + f(x + h2) + ' ' + f(y) + 'A' + f(h2) + ' ' + f(h2) + ' 0 0 1 ' + f(x) + ' ' + f(y + h2), 'M' + f(x + h2) + ' ' + f(y + s) + 'A' + f(h2) + ' ' + f(h2) + ' 0 0 1 ' + f(x + s) + ' ' + f(y + h2)]
        : ['M' + f(x + s) + ' ' + f(y + h2) + 'A' + f(h2) + ' ' + f(h2) + ' 0 0 1 ' + f(x + h2) + ' ' + f(y), 'M' + f(x) + ' ' + f(y + h2) + 'A' + f(h2) + ' ' + f(h2) + ' 0 0 1 ' + f(x + h2) + ' ' + f(y + s)]; }
    var d = cells.map(function (c) { return arcs(c[0], c[1], c[2]).join(''); }).join('');
    out += strk(d, pal.ink, f(s * .34));
    cells.forEach(function (c) { var a = arcs(c[0], c[1], c[2]); out += strk(a[0], pool[(c[0] + c[1] + c[3]) % 4], f(s * .23)) + strk(a[1], pool[(c[0] * 2 + c[1] + c[3] + 1) % 4], f(s * .23)); });
    return svgWrap(w, h, out, pal.bg);
  }
  var COVERS = { contour: contour, ribbons: ribbons, rangoli: rangoli, weave: weave };
  /* kind, seed, palette name; returns an SVG sized w x h whose visible window is the horizontal band cropped from the middle (so one picture serves any banner shape) */
  function cover(kind, seed, palName, w, h, bandAspect) {
    var W = 960, H = 540, svg = (COVERS[kind] || contour)(seed, PALS[palName] || PALS.Coral, W, H);
    if (bandAspect) { var vh = Math.min(H, Math.round(W / bandAspect)), vy = Math.round((H - vh) / 2); svg = svg.replace('viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '"', 'viewBox="0 ' + vy + ' ' + W + ' ' + vh + '" width="' + (w || W) + '" height="' + (h || vh) + '" preserveAspectRatio="xMidYMid slice"'); }
    return svg;
  }

  /* ============================== charts (440 x 286, no frame: the page draws the tile and its title) ==============================
     data D = { cats:[{k,v,col,icon}], days:[rupees per day], peak, budget (per day), total } in whole rupees,
     month M = { short, days, startDow (Monday = 0) } */
  var CH = { ink: '#17140f', mute: '#7a7266', grid: '#ece6dc', soft: '#f4efe6' };
  var SHIFT = 54, CW = 440, CHH = 340 - SHIFT;
  function cframe(inner) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + CW + ' ' + CHH + '" font-family="' + FONT_BODY + '"><g transform="translate(0 -' + SHIFT + ')">' + inner + '</g></svg>'; }
  function radial(D) {
    var cx = 268, cy = 198, rs = Math.max.apply(null, D.cats.map(function (c) { return c.v; }).concat([1])), out = '', list = D.cats.slice().sort(function (a, b) { return b.v - a.v; }).slice(0, 7);
    list.forEach(function (c, k) {
      var r = 124 - k * 16.5, sw = Math.PI * 1.5 * c.v / rs, p = clk(cx, cy, r, 0), q = clk(cx, cy, r, sw), big = sw > Math.PI ? 1 : 0, e = clk(cx, cy, r, Math.PI * 1.5);
      out += strk('M' + f(p[0]) + ' ' + f(p[1]) + 'A' + r + ' ' + r + ' 0 1 1 ' + f(e[0]) + ' ' + f(e[1]), CH.soft, 12.5);
      out += strk('M' + f(p[0]) + ' ' + f(p[1]) + 'A' + r + ' ' + r + ' 0 ' + big + ' 1 ' + f(q[0]) + ' ' + f(q[1]), c.col, 12.5);
      out += T(cx - 9, cy - r + 4, c.k, 11.5, CH.ink, { w: 700, a: 'end' });
      out += T(cx - 9 - (c.k.length * 6.3 + 8), cy - r + 4, inr(c.v), 11, CH.mute, { a: 'end' });
    });
    return cframe(out);
  }
  function squarify(items, x, y, w, h) {
    var total = items.reduce(function (a, b) { return a + b.v; }, 0), sc = w * h / total, rest = items.map(function (i) { return { i: i, a: i.v * sc }; }), out = [];
    while (rest.length) {
      var horiz = w >= h, side = horiz ? h : w, row = [], rowA = 0, best = Infinity;
      while (rest.length) { var nx = rest[0], t = rowA + nx.a, worst = 0;
        row.concat([nx]).forEach(function (r) { worst = Math.max(worst, side * side * r.a / (t * t), t * t / (side * side * r.a)); });
        if (row.length && worst > best) break; row.push(rest.shift()); rowA = t; best = worst; }
      var thick = rowA / side, off = 0;
      row.forEach(function (r) { var len = r.a / thick; out.push(horiz ? { i: r.i, x: x, y: y + off, w: thick, h: len } : { i: r.i, x: x + off, y: y, w: len, h: thick }); off += len; });
      if (horiz) { x += thick; w -= thick; } else { y += thick; h -= thick; }
    }
    return out;
  }
  function treemap(D) {
    var items = D.cats.filter(function (c) { return c.v > 0; }).sort(function (a, b) { return b.v - a.v; }), out = '';
    if (!items.length) return cframe('');
    squarify(items, 22, 62, CW - 44, 340 - 80).forEach(function (r) {
      var c = r.i, g = 2.5, x = r.x + g, y = r.y + g, ww = r.w - g * 2, hh = r.h - g * 2;
      out += rect(x, y, ww, hh, c.col, 12);
      var big = ww > 120 && hh > 90, fs = Math.max(9.5, Math.min(12.5, (ww - 14) / (c.k.length * .6)));
      if (ww < 54 && hh > ww) {
        var avail = hh - 18, lab = c.k, vs = inr(c.v), fit = Math.floor(avail / 6.6);                 // text runs bottom-to-top, so its length is limited by the cell height
        if (lab.length > fit) lab = fit > 3 ? lab.slice(0, fit - 1) + '…' : '';
        var showVal = lab && (lab.length * 6.6 + vs.length * 6.3 + 14) < avail;
        if (lab) out += '<g transform="rotate(-90 ' + f(x + ww / 2) + ' ' + f(y + hh - 9) + ')">' + T(x + ww / 2 - 1, y + hh - 5, lab, 11, '#fff', { w: 700 }) + (showVal ? T(x + ww / 2 - 1 + lab.length * 6.6 + 10, y + hh - 5, vs, 10, '#fff', { op: .92 }) : '') + '</g>';
        return;
      }
      var maxc = Math.max(3, Math.floor((ww - (big ? 46 : 14)) / (fs * .58))), lab = c.k.length > maxc ? c.k.slice(0, maxc - 1) + '…' : c.k;
      out += T(x + 9, y + 18, lab, fs, '#fff', { w: 700 });
      if (big) { out += T(x + 10, y + hh - 12, inr(c.v), 26, '#fff', { w: 800, fam: FONT_DISP }); out += icon(c.icon, x + ww - 24, y + 24, 24, '#fff'); }
      else if (hh > 40) out += T(x + 9, y + 33, inr(c.v), Math.min(11.5, fs), '#fff', { op: .92 });
    });
    return cframe(out);
  }
  function calendar(D, M) {
    var out = '', cw = 52, chh = 34, x0 = (CW - cw * 7) / 2 + 1, y0 = 82, d, bud = D.budget, DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    var cols = ['#fbe7df', '#f8c4b6', '#f58f7c', '#e8503c', '#a8281a'];
    DOW.forEach(function (n, i) { out += T(x0 + i * cw + cw / 2, y0 - 9, n, 10.5, CH.mute, { a: 'middle', w: 500 }); });
    for (d = 0; d < M.days; d++) {
      var pos = M.startDow + d, cx = pos % 7, cy = Math.floor(pos / 7), v = D.days[d] || 0, lv = v < bud * .6 ? 0 : v < bud * .9 ? 1 : v < bud * 1.2 ? 2 : v < bud * 1.8 ? 3 : 4;
      var x = x0 + cx * cw, y = y0 + cy * (chh + 4);
      out += rect(x + 2, y, cw - 4, chh, cols[lv], 9);
      out += T(x + 9, y + 14, d + 1, 10.5, lv > 2 ? '#fff' : CH.ink, { w: 500, op: .85 });
      out += T(x + cw - 9, y + chh - 8, v >= 1000 ? (v / 1000).toFixed(1) + 'k' : Math.round(v), 10.5, lv > 2 ? '#fff' : CH.ink, { a: 'end', w: 700 });
      if (d === D.peak && v > 0) out += rect(x + 1, y - 1, cw - 2, chh + 2, 'none', 10, ' stroke="' + CH.ink + '" stroke-width="2"');
    }
    var ly = y0 + 5 * (chh + 4) + 12 + ((M.startDow + M.days) > 35 ? chh + 4 : 0);
    out += T(x0 + 2, ly + 9, 'Under budget', 10.5, CH.mute);
    cols.forEach(function (c, i) { out += rect(x0 + 82 + i * 22, ly, 19, 12, c, 4); });
    out += T(x0 + 82 + 5 * 22 + 4, ly + 9, 'Over ' + inr(bud) + '/day', 10.5, CH.mute) + T(x0 + cw * 7, ly + 9, 'Peak boxed', 10.5, CH.ink, { a: 'end', w: 700 });
    return cframe(out);
  }
  function lollipop(D) {
    var list = D.cats.filter(function (c) { return c.v > 0; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 7), out = '';
    if (!list.length) return cframe('');
    var mx = list[0].v, x0 = 110, x1 = 330, y0 = 88, rh = 37;
    list.forEach(function (c, i) {
      var y = y0 + i * rh, xe = x0 + (c.v / mx) * (x1 - x0);
      out += line(x0, y, x1, y, CH.grid, 1) + T(22, y + 4, c.k, 12.5, CH.ink, { w: 700 });
      out += line(x0, y, xe, y, c.col, 3.5, ' stroke-linecap="round"') + circ(xe, y, 13, c.col) + icon(c.icon, xe, y, 15, '#fff');
      out += T(xe + 20, y + 4, inr(c.v), 12, CH.ink, { w: 700 });
    });
    return cframe(out);
  }
  var CHARTS = { radial: radial, treemap: treemap, calendar: calendar, lollipop: lollipop };
  function chart(kind, D, M) { return (CHARTS[kind] || radial)(D, M || {}); }

  /* the same look for each Hisaab category, so a colour always means the same thing */
  var CAT_STYLE = { rent: ['#2f5be0', 'house'], food: ['#f65c4b', 'fork'], transport: ['#0d8a74', 'bus'], fun: ['#7c3aed', 'popcorn'], health: ['#c9246f', 'health'], shopping: ['#b45309', 'bag'], bills: ['#475569', 'bolt'], groceries: ['#65a30d', 'bag'], stay: ['#0e7490', 'house'], other: ['#64748b', 'coin'] };
  function catStyle(id) { var s = CAT_STYLE[id] || CAT_STYLE.other; return { col: s[0], icon: s[1] }; }
  var MODE_STYLE = { UPI: ['#2f5be0', 'phone'], Card: ['#7c3aed', 'note'], Cash: ['#b45309', 'coin'], 'Group share': ['#0d8a74', 'house'], Other: ['#c9246f', 'piggy'], 'Not tagged': ['#64748b', 'bolt'] };
  function modeStyle(k) { var s = MODE_STYLE[k] || MODE_STYLE.Other; return { col: s[0], icon: s[1] }; }

  return { cover: cover, chart: chart, PALS: PALS, covers: Object.keys(COVERS), charts: Object.keys(CHARTS), catStyle: catStyle, modeStyle: modeStyle, _rng: RNG };
});
