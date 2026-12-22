/* Hisaab logo system builder.  node docs/logo/build.js
   The mark is "Hi": a tall H stem, a crossbar, a short i stem, and a coin for the dot of the i (the rupee sign sits on the coin).
   It is the first two letters of Hisaab, and it is how Pip greets you.
   Everything below is exact geometry on a 120-unit box, so every asset is the same drawing at a different size. */
const fs = require('fs'), path = require('path');
const OUT = __dirname, G = JSON.parse(fs.readFileSync(process.env.GLYPHS || path.join(OUT, 'wordmark-glyphs.json'), 'utf8'));
const CORAL = '#ea4535', CORAL_HI = '#ff6a58', CORAL_LO = '#d93626', INK = '#17140f', PAPER = '#f6f3ee';
const RUP = 'M-.28 -.4H.28M-.28 -.15H.28M-.28 -.4H-.02C.3 -.4 .3 .1 -.02 .1H-.28L.2 .6';

/* ---- the mark (120 x 120 box). ink = the letters, coin = the dot, cut = the rupee sign on the coin (the colour behind) ---- */
const GEO = { stem: 18, hTop: 18, hBot: 102, iTop: 48, barY: 56, barH: 14, lx: 24, rx: 78, coinX: 87, coinY: 29, coinR: 14, shift: -2.5 };
function mark(ink, coin, cut, extra) {
  const g = GEO, bar = `<rect x="${g.lx + 9}" y="${g.barY}" width="${g.rx - g.lx - 9 + 9}" height="${g.barH}" rx="${g.barH / 2}" fill="${ink}"/>`;
  return `<g transform="translate(${g.shift} 0)${extra || ''}"><rect x="${g.lx}" y="${g.hTop}" width="${g.stem}" height="${g.hBot - g.hTop}" rx="${g.stem / 2}" fill="${ink}"/>` +
    `<rect x="${g.rx}" y="${g.iTop}" width="${g.stem}" height="${g.hBot - g.iTop}" rx="${g.stem / 2}" fill="${ink}"/>${bar}` +
    `<circle cx="${g.coinX}" cy="${g.coinY}" r="${g.coinR}" fill="${coin}"/><g transform="translate(${g.coinX} ${g.coinY}) scale(14.2)"><path d="${RUP}" fill="none" stroke="${cut}" stroke-width=".21" stroke-linecap="round" stroke-linejoin="round"/></g></g>`;
}
const grad = (id) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${CORAL_HI}"/><stop offset="1" stop-color="${CORAL_LO}"/></linearGradient></defs>`;
const svg = (w, h, vb, inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${w}" height="${h}">${inner}</svg>\n`;

/* ---- app icon: a coral squircle-ish rounded square, white mark, coral rupee on a white coin ---- */
const icon = (r) => svg(1024, 1024, '0 0 120 120', `${grad('g')}<rect width="120" height="120" rx="${r == null ? 27 : r}" fill="url(#g)"/><path d="M0 ${r == null ? 27 : 0}Q0 0 ${r == null ? 27 : 0} 0H120" fill="none"/>${mark('#ffffff', '#ffffff', CORAL_LO)}`);
/* maskable (Android adaptive): full bleed, mark inside the central 62% safe zone */
const maskable = svg(1024, 1024, '0 0 120 120', `${grad('g')}<rect width="120" height="120" fill="url(#g)"/><g transform="translate(60 60) scale(.74) translate(-60 -60)">${mark('#ffffff', '#ffffff', CORAL_LO)}</g>`);

/* ---- wordmark: real Bricolage Grotesque outlines as paths; the i carries the same coin as the mark ---- */
function wordmark(fill, coinFill) {
  const order = ['h', 'dotlessi', 's', 'a', 'a', 'b'], track = 2, glyph = G.glyphs;
  let x = 0, paths = '', iX = 0;
  order.forEach((k, n) => { const gl = glyph[k]; if (k === 'dotlessi') iX = x; paths += `<path transform="translate(${x} 0)" d="${gl.d}"/>`; x += gl.adv + track; });
  const stemCx = iX + (glyph.dotlessi.bounds[0] + glyph.dotlessi.bounds[2]) / 2, coinR = 114, coinCy = 527 + 60 + coinR, width = x - track;
  const top = coinCy + coinR + 4, bottom = 24, left = 28;
  return { inner: `<g transform="scale(1 -1)" fill="${fill}">${paths}</g><circle cx="${stemCx}" cy="${-coinCy}" r="${coinR}" fill="${coinFill}"/>`, w: width, minY: -top, maxY: bottom, left };
}
function wordmarkSvg(fill, coin) { const w = wordmark(fill, coin), vb = `${-12} ${w.minY} ${w.w + 24} ${w.maxY - w.minY}`; return svg(Math.round((w.w + 24) / 4), Math.round((w.maxY - w.minY) / 4), vb, w.inner); }
/* horizontal lockup: app icon + wordmark, wordmark height tuned to the icon */
function lockup(dark) {
  const w = wordmark(dark ? '#ffffff' : INK, dark ? CORAL_HI : CORAL), ih = 120, scale = ih * 0.43 / 700, gap = 22;
  const wmW = (w.w) * scale, wmH = (w.maxY - w.minY) * scale, y0 = (ih - 700 * scale) / 2 + 700 * scale; // baseline so x-height centres on the icon
  const total = ih + gap + wmW + 4;
  const wm = `<g transform="translate(${ih + gap} ${(ih / 2 + 527 * scale / 2).toFixed(2)}) scale(${scale})">${w.inner}</g>`;
  return svg(Math.round(total * 4), ih * 4, `0 0 ${total.toFixed(1)} ${ih}`, `${grad('g')}<rect width="${ih}" height="${ih}" rx="27" fill="url(#g)"/>${mark('#ffffff', '#ffffff', CORAL_LO)}${wm}`);
}
const files = {
  'hisaab-icon.svg': icon(27), 'hisaab-icon-square.svg': icon(0), 'hisaab-icon-maskable.svg': maskable,
  'hisaab-mark.svg': svg(480, 480, '0 0 120 120', mark(INK, CORAL, PAPER)),
  'hisaab-mark-reversed.svg': svg(480, 480, '0 0 120 120', mark('#ffffff', CORAL_HI, INK)),
  'hisaab-mark-on-coral.svg': svg(480, 480, '0 0 120 120', mark('#ffffff', '#ffffff', CORAL_LO)),
  'hisaab-mark-mono.svg': svg(480, 480, '0 0 120 120', mark(INK, INK, '#ffffff')),
  'hisaab-wordmark.svg': wordmarkSvg(INK, CORAL), 'hisaab-wordmark-reversed.svg': wordmarkSvg('#ffffff', CORAL_HI),
  'hisaab-lockup.svg': lockup(false), 'hisaab-lockup-reversed.svg': lockup(true)
};
Object.entries(files).forEach(([n, s]) => fs.writeFileSync(path.join(OUT, n), s));
module.exports = { mark, icon, maskable, wordmarkSvg, lockup, GEO, CORAL, CORAL_HI, CORAL_LO, INK, PAPER, RUP, grad };
const brand = { icon: files['hisaab-icon.svg'], mark: files['hisaab-mark.svg'], markReversed: files['hisaab-mark-reversed.svg'], lockup: files['hisaab-lockup.svg'], lockupReversed: files['hisaab-lockup-reversed.svg'], wordmark: files['hisaab-wordmark.svg'], wordmarkReversed: files['hisaab-wordmark-reversed.svg'] };
const NL = String.fromCharCode(10);
fs.writeFileSync(path.join(OUT, '..', '..', 'public', 'brand.js'), '/* Hisaab brand drawings (generated by docs/logo/build.js). The mark is "Hi": the first two letters of Hisaab, with a coin for the dot of the i. */' + NL +
  '(function (r, f) { if (typeof module === "object" && module.exports) module.exports = f(); else r.HisaabBrand = f(); })(typeof self !== "undefined" ? self : this, function () { return ' + JSON.stringify(brand) + '; });' + NL);
if (require.main === module) console.log('wrote', Object.keys(files).join(', '), '+ public/brand.js');
