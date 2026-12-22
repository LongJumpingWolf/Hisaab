const test = require('node:test'), assert = require('node:assert/strict'), S = require('../public/smart.js'), hold = require('./corpus-holdout.js');
const NOW = new Date(2026, 11, 22, 15, 0).getTime(), DAY = 86400000;
function score(corpus) {
  let cat = 0, amt = 0, meth = 0, mt = 0, dt = 0, dn = 0, full = 0; const bad = [];
  corpus.forEach(([t, c, a, m, d]) => {
    const r = S.parse(t, NOW); const okC = r && r.cat === c, okA = r && r.amt === a * 100; let okM = true, okD = true;
    if (m) { mt++; okM = r && r.method === m; if (okM) meth++; } if (d !== null && d !== undefined) { dn++; okD = r && r.daysAgo === d; if (okD) dt++; }
    if (okC) cat++; if (okA) amt++; if (okC && okA && okM && okD) full++; else bad.push(`${t}  ->  ${r ? `${r.cat} ₹${r.amt / 100} ${r.method || '-'} d${r.daysAgo}` : 'null'}  (want ${c} ₹${a}${m ? ' ' + m : ''}${d != null ? ' d' + d : ''})`);
  });
  return { n: corpus.length, cat: cat / corpus.length, amt: amt / corpus.length, meth: meth / Math.max(1, mt), date: dt / Math.max(1, dn), full: full / corpus.length, bad };
}
test('accuracy on the held-out corpus', () => {
  const r = score(hold); console.log(`held-out n=${r.n}: category ${(r.cat * 100).toFixed(1)}%  amount ${(r.amt * 100).toFixed(1)}%  mode ${(r.meth * 100).toFixed(1)}%  date ${(r.date * 100).toFixed(1)}%  ALL FIELDS RIGHT ${(r.full * 100).toFixed(1)}%  | lexicon ${S.lexiconSize()} terms`);
  if (process.env.SHOW_BAD) console.log(r.bad.join('\n'));
  assert.ok(r.full >= 0.9, `only ${(r.full * 100).toFixed(1)}% fully right`);
});

/* robustness: every held-out phrase is mangled in several ways; the same category and amount must still come out */
function rng(seed) { return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296; }
function mutate(text, how, r) {
  const w = text.split(' ');
  if (how === 'typo') return w.map(x => (x.length >= 6 && !/\d/.test(x) && r() < 0.6) ? (r() < 0.5 ? x.slice(0, 2) + x[3] + x[2] + x.slice(4) : x.slice(0, 3) + x.slice(4)) : x).join(' ');
  if (how === 'reorder') { const num = w.findIndex(x => /\d/.test(x)); if (num < 0) return text; const n = w.splice(num, 1)[0]; w.unshift(n); return w.join(' '); }
  if (how === 'filler') return 'paid ' + text.replace(/(\d[\d,.]*k?)/, 'rs $1') + ' for it';
  if (how === 'case') return text.toUpperCase().replace(/ /g, '  ');
  if (how === 'punct') return text.replace(/(\d[\d,.]*k?)/, '$1/-') + '!!';
  return text;
}
test('robust to typos, reordering, filler, casing and punctuation', () => {
  const base = hold.filter(([t, , , m, d]) => !m && (d === null || d === undefined) && !/ x |kg|for 4|tickets|coffees|aur|rs |₹|k |\bk\b|\d+ days|hazaar|sau|twenty|fifty|ek |do /.test(t));
  const r = rng(7), out = {};
  for (const how of ['typo', 'reorder', 'filler', 'case', 'punct']) {
    let ok = 0; base.forEach(([t, c, a]) => { const p = S.parse(mutate(t, how, r), NOW); if (p && p.cat === c && p.amt === a * 100) ok++; }); out[how] = ok / base.length;
  }
  console.log('robustness over ' + base.length + ' phrases: ' + Object.entries(out).map(([k, v]) => `${k} ${(v * 100).toFixed(1)}%`).join('  '));
  assert.ok(Object.values(out).every(v => v >= 0.85), JSON.stringify(out));
});
