const test = require('node:test'), assert = require('node:assert/strict'), C = require('../core.js');
const D = Date.UTC, H6 = 6 * 3600000;
function setup(now) { const s = C.newState(); const u = C.ensurePerson(s, { email: 'a@x.com', name: 'A' }); return { s, u, now }; }
const add = (t, p) => C.applyOp(t.s, t.u, 'recurringAdd', p, { now: t.now });
const exp = t => C.wallet(t.s, t.u).expenses, rec = t => C.wallet(t.s, t.u).recurring;

test('a monthly item due later this month creates nothing yet and schedules the right date', () => {
  const t = setup(D(2026, 11, 22, 8)); const r = add(t, { title: 'Rent', amt: 800000, freq: 'monthly', day: 28, cat: 'rent' });
  assert.ok(r.ok); assert.equal(exp(t).length, 0); assert.equal(rec(t)[0].next, D(2026, 11, 28, 6));
});
test('due today creates the expense immediately, stamped with the due date, and rolls to next month', () => {
  const t = setup(D(2026, 11, 22, 8)); add(t, { title: 'Netflix', amt: 64900, freq: 'monthly', day: 22 });
  assert.equal(exp(t).length, 1); assert.equal(exp(t)[0].ts, D(2026, 11, 22, 6)); assert.equal(exp(t)[0].amt, 64900); assert.equal(exp(t)[0].rid, rec(t)[0].id);
  assert.equal(rec(t)[0].next, D(2027, 0, 22, 6));
});
test('a due day already passed this month starts next month (no back-charge)', () => {
  const t = setup(D(2026, 11, 22, 8)); add(t, { title: 'Gym', amt: 100000, freq: 'monthly', day: 5 });
  assert.equal(exp(t).length, 0); assert.equal(rec(t)[0].next, D(2027, 0, 5, 6));
});
test('day 31 clamps to the last day of shorter months', () => {
  const t = setup(D(2027, 0, 31, 8)); add(t, { title: 'SIP', amt: 500000, freq: 'monthly', day: 31 });
  assert.equal(exp(t).length, 1); assert.equal(rec(t)[0].next, D(2027, 1, 28, 6));
  C.tick(t.s, t.u, D(2027, 2, 31, 12)); assert.equal(exp(t).length, 3);   // 31 Jan, 28 Feb, 31 Mar
});
test('catching up after being away creates one expense per missed month, dated correctly', () => {
  const t = setup(D(2026, 8, 10, 8)); add(t, { title: 'Spotify', amt: 11900, freq: 'monthly', day: 10 });
  C.tick(t.s, t.u, D(2026, 11, 22, 8));
  assert.deepEqual(exp(t).map(e => e.ts), [D(2026, 8, 10, 6), D(2026, 9, 10, 6), D(2026, 10, 10, 6), D(2026, 11, 10, 6)]);
  assert.equal(C.tick(t.s, t.u, D(2026, 11, 22, 9)), false);                // nothing new, no duplicates
});
test('weekly and yearly schedules', () => {
  const t = setup(D(2026, 11, 22, 8));                                      // a Tuesday
  add(t, { title: 'Tiffin', amt: 30000, freq: 'weekly', day: 5 });          // Fridays
  assert.equal(rec(t)[0].next, D(2026, 11, 25, 6));
  add(t, { title: 'Insurance', amt: 1200000, freq: 'yearly', day: 15, month: 2 });
  assert.equal(rec(t)[1].next, D(2027, 2, 15, 6));
  C.tick(t.s, t.u, D(2027, 0, 9, 8)); assert.equal(exp(t).filter(e => e.rid === rec(t)[0].id).length, 3);
});
test('pausing stops charges; resuming skips the paused period', () => {
  const t = setup(D(2026, 8, 10, 8)); add(t, { title: 'Prime', amt: 29900, freq: 'monthly', day: 10 });
  const id = rec(t)[0].id; C.applyOp(t.s, t.u, 'recurringToggle', { id }, { now: D(2026, 8, 20) });
  C.tick(t.s, t.u, D(2026, 11, 22)); assert.equal(exp(t).length, 1);
  C.applyOp(t.s, t.u, 'recurringToggle', { id }, { now: D(2026, 11, 22, 8) });
  assert.equal(exp(t).length, 1); assert.equal(rec(t)[0].next, D(2027, 0, 10, 6));
});
test('deleting keeps past charges; updating the price changes future charges only', () => {
  const t = setup(D(2026, 11, 22, 8)); add(t, { title: 'Netflix', amt: 64900, freq: 'monthly', day: 22 });
  const id = rec(t)[0].id; C.applyOp(t.s, t.u, 'recurringUpdate', { id, title: 'Netflix', amt: 79900, freq: 'monthly', day: 22, cat: 'bills' }, { now: D(2026, 11, 22, 9) });
  assert.equal(exp(t)[0].amt, 64900); assert.equal(rec(t)[0].amt, 79900);
  C.applyOp(t.s, t.u, 'recurringDelete', { id }, { now: D(2026, 11, 22, 9) }); assert.equal(rec(t).length, 0); assert.equal(exp(t).length, 1);
});
test('validation rejects bad input and changes nothing', () => {
  const t = setup(D(2026, 11, 22, 8));
  for (const p of [{ title: '', amt: 100, day: 5 }, { title: 'x', amt: 0, day: 5 }, { title: 'x', amt: 1.5, day: 5 }, { title: 'x', amt: 100, day: 0 }, { title: 'x', amt: 100, day: 32 }, { title: 'x', amt: 100, freq: 'weekly', day: 7 }, { title: 'x', amt: 100, freq: 'yearly', day: 5, month: 12 }])
    assert.equal(add(t, p).ok, false);
  assert.equal(rec(t).length, 0);
});
test('monthly equivalent and the view expose schedules', () => {
  assert.equal(C.monthlyEquivalent({ freq: 'yearly', amt: 120000 }), 10000); assert.equal(C.monthlyEquivalent({ freq: 'weekly', amt: 1200 }), 5200);
  const t = setup(D(2026, 11, 22, 8)); add(t, { title: 'Rent', amt: 800000, freq: 'monthly', day: 28 });
  assert.equal(C.viewFor(t.s, t.u, D(2026, 11, 22, 8)).personal.recurring.length, 1);
});
