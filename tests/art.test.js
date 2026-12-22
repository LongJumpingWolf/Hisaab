const test = require('node:test'), assert = require('node:assert/strict'), Art = require('../public/art.js');
test('covers are deterministic and use only vector elements', () => {
  for (const [kind, seed, pal] of [['contour', 20017, 'Coral'], ['ribbons', 57822, 'Mono'], ['rangoli', 95627, 'Dusk'], ['weave', 10990, 'Dusk']]) {
    const a = Art.cover(kind, seed, pal, 960, 540), b = Art.cover(kind, seed, pal, 960, 540);
    assert.equal(a, b); assert.ok(a.startsWith('<svg') && a.endsWith('</svg>')); assert.ok(!/<(filter|mask|image|foreignObject|pattern|style)/.test(a));
    assert.notEqual(a, Art.cover(kind, seed + 1, pal, 960, 540));
  }
});
test('charts draw from real data and survive empty or tiny data', () => {
  const D = { cats: [{ k: 'Rent', v: 8000, col: '#2f5be0', icon: 'house' }, { k: 'Food', v: 2850, col: '#f65c4b', icon: 'fork' }], days: Array(31).fill(300), peak: 3, budget: 645, total: 10850 }, M = { short: 'Dec', days: 31, startDow: 1 };
  for (const k of Art.charts) { const s = Art.chart(k, D, M); assert.ok(s.includes('<svg') && s.includes('Rent') || k === 'calendar'); assert.ok(!/NaN|undefined/.test(s), k + ' has NaN'); }
  for (const k of Art.charts) assert.doesNotThrow(() => Art.chart(k, { cats: [], days: [], peak: -1, budget: 1, total: 0 }, M));
  assert.ok(Art.chart('calendar', D, M).includes('Peak boxed'));
});
