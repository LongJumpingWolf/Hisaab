const test = require('node:test'), assert = require('node:assert/strict'), C = require('../core.js');
const DAY = C.DAY;
function setup() { const s = C.newState(); const u = C.ensurePerson(s, { email: 'a@x.com', name: 'A' }); return { s, u, now: new Date(2026, 11, 22, 15, 0).getTime() }; }
const op = (t, o, p) => C.applyOp(t.s, t.u, o, p, { now: t.now });
const exp = t => C.wallet(t.s, t.u).expenses;

test('personalAdd keeps payment mode and accepts a past date', () => {
  const t = setup(); const when = t.now - 3 * DAY;
  assert.ok(op(t, 'personalAdd', { title: 'Lunch', amt: 25000, cat: 'food', method: 'UPI', ts: when }).ok);
  assert.equal(exp(t)[0].method, 'UPI'); assert.equal(exp(t)[0].ts, when);
  op(t, 'personalAdd', { title: 'Odd', amt: 100, method: 'Bitcoin' }); assert.equal(exp(t)[1].method, undefined);
});
test('dates in the future or beyond five years are rejected and change nothing', () => {
  const t = setup();
  assert.equal(op(t, 'personalAdd', { title: 'x', amt: 100, ts: t.now + 3 * DAY }).ok, false);
  assert.equal(op(t, 'personalAdd', { title: 'x', amt: 100, ts: t.now - 6 * 365 * DAY }).ok, false);
  assert.equal(op(t, 'personalAdd', { title: 'x', amt: 100, ts: 1.5 }).ok, false); assert.equal(exp(t).length, 0);
});
test('personalUpdate edits title, amount, category, mode and date; bad input leaves it untouched', () => {
  const t = setup(); const id = op(t, 'personalAdd', { title: 'Chai', amt: 2000, cat: 'food' }).result.id;
  assert.ok(op(t, 'personalUpdate', { id, title: 'Chai and samosa', amt: 4000, cat: 'food', method: 'Cash', ts: t.now - DAY }).ok);
  assert.deepEqual([exp(t)[0].title, exp(t)[0].amt, exp(t)[0].method, exp(t)[0].ts], ['Chai and samosa', 4000, 'Cash', t.now - DAY]);
  assert.equal(op(t, 'personalUpdate', { id, title: '', amt: 4000 }).ok, false); assert.equal(op(t, 'personalUpdate', { id: 999, title: 'x', amt: 1 }).ok, false);
  assert.equal(exp(t)[0].title, 'Chai and samosa');
  op(t, 'personalUpdate', { id, title: 'Chai', amt: 4000, cat: 'food' }); assert.equal(exp(t)[0].method, undefined);   // mode cleared when omitted
});
test('subscriptions carry their payment mode into the charges they create', () => {
  const t = setup(); op(t, 'recurringAdd', { title: 'Netflix', amt: 64900, freq: 'monthly', day: 22, method: 'Card' });
  assert.equal(exp(t)[0].method, 'Card');
});
function mk(y, m, d, amt, extra) { return Object.assign({ ts: new Date(y, m, d, 12).getTime(), amt, cat: 'food', k: 'personal' }, extra); }
test('analyzeMonth totals, categories, modes, daily series, previous month', () => {
  const now = new Date(2026, 11, 20, 12).getTime();
  const items = [mk(2026, 11, 2, 10000, { cat: 'food', method: 'UPI' }), mk(2026, 11, 2, 5000, { cat: 'transport', method: 'Cash' }), mk(2026, 11, 10, 80000, { cat: 'rent', rec: true }), mk(2026, 11, 12, 2000, { k: 'share', cat: 'fun' }), mk(2026, 10, 15, 50000)];
  const a = C.analyzeMonth(items, 2026, 11, now);
  assert.equal(a.total, 97000); assert.equal(a.count, 4); assert.equal(a.subs, 80000); assert.equal(a.elapsed, 20); assert.equal(a.avgPerDay, 4850);
  assert.equal(a.cats[0].k, 'rent'); assert.deepEqual(a.daily.slice(0, 3), [0, 15000, 0]); assert.equal(a.days, 31); assert.equal(a.peakDay, 10);
  assert.ok(a.methods.some(m => m.k === 'Group share') && a.methods.some(m => m.k === 'Not tagged'));
  assert.equal(a.prevTotal, 50000); assert.equal(a.deltaPct, 94); assert.equal(a.top[0].amt, 80000); assert.equal(a.isCurrent, true);
  assert.equal(C.analyzeMonth(items, 2026, 10, now).elapsed, 30);              // a finished month counts all its days
});
test('forecast: pace of non-subscription spending plus charges still to come', () => {
  const now = new Date(2026, 11, 10, 12).getTime();
  const items = [mk(2026, 11, 1, 10000), mk(2026, 11, 4, 10000), mk(2026, 11, 8, 10000), mk(2026, 11, 3, 50000, { rec: true })];
  const f = C.forecastMonth(items, 200000, 30000, now);
  assert.equal(f.ready, true); assert.equal(f.perDay, 3000); assert.equal(f.daysLeft, 21); assert.equal(f.projected, 80000 + 3000 * 21 + 30000); assert.equal(f.diff, 200000 - f.projected);
  assert.equal(C.forecastMonth([mk(2026, 11, 1, 100)], 200000, 0, new Date(2026, 11, 2).getTime()).ready, false);   // too early to say
});
test('pendingThisMonth counts only active charges that are still ahead', () => {
  const now = new Date(2026, 11, 10, 12).getTime(), D = Date.UTC;
  const list = [{ active: true, freq: 'monthly', day: 28, amt: 800000, next: D(2026, 11, 28, 6) }, { active: false, freq: 'monthly', day: 20, amt: 5000, next: D(2026, 11, 20, 6) }, { active: true, freq: 'weekly', day: 5, amt: 1000, next: D(2026, 11, 11, 6) }, { active: true, freq: 'monthly', day: 5, amt: 100, next: D(2027, 0, 5, 6) }];
  assert.equal(C.pendingThisMonth(list, now), 800000 + 3000);                  // rent, plus 3 Fridays (11, 18, 25)
});
test('weekdayPattern needs enough data and a clear difference', () => {
  const now = new Date(2026, 11, 22, 12).getTime(), items = [];
  for (let w = 1; w <= 7; w++) { const fri = new Date(2026, 11, 22 - ((new Date(2026, 11, 22).getDay() - 5 + 7) % 7) - 7 * (w - 1), 12); items.push({ ts: fri.getTime(), amt: 30000 }); items.push({ ts: fri.getTime() - 3 * DAY, amt: 10000 }); }
  const p = C.weekdayPattern(items, now); assert.ok(p); assert.equal(p.hi, 5); assert.ok(p.ratio >= 2);
  assert.equal(C.weekdayPattern(items.slice(0, 5), now), null);
});
test('underStreak counts consecutive days within a fair daily share', () => {
  const now = new Date(2026, 11, 22, 12).getTime(), budget = 310000;        // 10,000 paise a day in a 31 day month
  const items = [mk(2026, 11, 21, 5000), mk(2026, 11, 20, 9000), mk(2026, 11, 19, 15000), mk(2026, 11, 18, 100)];
  assert.equal(C.underStreak(items, budget, now), 2);
});

test('underStreak does not reward days before anything was logged', () => {
  const now = new Date(2026, 11, 22, 12).getTime();
  assert.equal(C.underStreak([], 310000, now), 0);                              // empty account: no streak
  assert.equal(C.underStreak([mk(2026, 11, 20, 5000)], 310000, now), 2);       // first logged 2 days ago: at most 2 days count
});

test('personalWipe deletes the whole personal wallet, only with confirmation', () => {
  const t0 = setup(), op = (o, p) => C.applyOp(t0.s, t0.u, o, p, { now: t0.now });
  op('personalAdd', { title: 'Chai', amt: 2000 }); op('recurringAdd', { title: 'Rent', amt: 800000, freq: 'monthly', day: 28 }); op('goalAdd', { name: 'Laptop', target: 100000 }); op('personalBudget', { budget: 300000 });
  assert.equal(op('personalWipe', {}).ok, false); assert.equal(C.wallet(t0.s, t0.u).expenses.length, 1);
  assert.ok(op('personalWipe', { confirm: true }).ok); const w = C.wallet(t0.s, t0.u);
  assert.deepEqual([w.expenses.length, w.recurring.length, w.goals.length, w.budget], [0, 0, 0, 2000000]);
});

test('a new account starts without a chosen budget; setting one marks it as chosen', () => {
  const t = setup();
  assert.equal(C.viewFor(t.s, t.u, t.now).personal.budgetSet, false);
  assert.ok(op(t, 'personalBudget', { budget: 2500000 }).ok);
  const v = C.viewFor(t.s, t.u, t.now).personal;
  assert.equal(v.budgetSet, true); assert.equal(v.budget, 2500000);
});

/* ---------- invite links ---------- */
function linkSetup() {
  const s = C.newState(), now = new Date(2026, 5, 15, 12).getTime();
  const host = C.ensurePerson(s, { email: 'host@x.com', name: 'Host Person' }), a = C.ensurePerson(s, { email: 'a@x.com', name: 'A' }), b = C.ensurePerson(s, { email: 'b@x.com', name: 'B' });
  const g = C.applyOp(s, host, 'createGroup', { name: 'Trip', ico: 'plane' }, { now }).result.gid;
  const mk = kind => C.applyOp(s, host, 'linkCreate', { gid: g, kind }, { now });
  const join = (u, token, at) => C.applyOp(s, u, 'linkJoin', { token }, { now: at == null ? now : at });
  return { s, host, a, b, g, mk, join, now };
}
test('a one-time link admits one person and is dead afterwards', () => {
  const t = linkSetup(), l = t.mk('once'); assert.ok(l.ok);
  assert.equal(C.linkInfo(t.s, l.result.token, t.now).status, 'active');
  assert.ok(t.join(t.a, l.result.token).ok);
  assert.ok(C.G(t.s, t.g).members.includes(t.a));
  const second = t.join(t.b, l.result.token); assert.equal(second.ok, false); assert.equal(second.reason, 'used');
  assert.equal(C.linkInfo(t.s, l.result.token, t.now).status, 'used');
  assert.ok(!C.G(t.s, t.g).members.includes(t.b));
});
test('a 24-hour link admits several people until it expires', () => {
  const t = linkSetup(), l = t.mk('day');
  assert.ok(t.join(t.a, l.result.token).ok); assert.ok(t.join(t.b, l.result.token, t.now + 23 * 3600e3).ok);
  const c = C.ensurePerson(t.s, { email: 'c@x.com', name: 'C' }), late = t.join(c, l.result.token, t.now + 24 * 3600e3 + 1);
  assert.equal(late.ok, false); assert.equal(late.reason, 'expired');
});
test('the host can switch a link off, and only the host', () => {
  const t = linkSetup(), l = t.mk('day');
  assert.equal(C.applyOp(t.s, t.a, 'linkRevoke', { gid: t.g, id: 'x' }, { now: t.now }).ok, false);
  const id = C.viewFor(t.s, t.host, t.now).groups[0].links[0].id;
  assert.ok(C.applyOp(t.s, t.host, 'linkRevoke', { gid: t.g, id }, { now: t.now }).ok);
  const r = t.join(t.a, l.result.token); assert.equal(r.ok, false); assert.equal(r.reason, 'off');
  assert.equal(C.linkInfo(t.s, l.result.token, t.now).status, 'off');
});
test('bad tokens, members and non-hosts are handled', () => {
  const t = linkSetup(), l = t.mk('once');
  assert.equal(t.join(t.a, 'nope').reason, 'invalid'); assert.equal(t.join(t.a, 'x'.repeat(30)).reason, 'invalid');
  assert.ok(t.join(t.host, l.result.token).result.already);                       // the host following their own link does not burn it
  assert.equal(C.linkInfo(t.s, l.result.token, t.now).status, 'active');
  assert.equal(C.applyOp(t.s, t.a, 'linkCreate', { gid: t.g, kind: 'once' }, { now: t.now }).ok, false);
  assert.equal(t.mk('forever').ok, false);
});
test('only the host sees link tokens, and a dead link shows no token', () => {
  const t = linkSetup(), l = t.mk('once'); t.join(t.a, l.result.token);
  assert.deepEqual(C.viewFor(t.s, t.a, t.now).groups[0].links, []);
  const dead = C.viewFor(t.s, t.host, t.now).groups[0].links[0]; assert.equal(dead.status, 'used'); assert.equal(dead.token, '');
});
test('the live link limit is enforced', () => {
  const t = linkSetup(); for (let i = 0; i < C.LIM.links; i++) assert.ok(t.mk('day').ok);
  assert.equal(t.mk('day').ok, false);
});


test('savings-funded expenses deduct from the selected goal, allow negative balance, and restore on delete', () => {
  const t = setup();
  const gid = op(t, 'goalAdd', { name: 'Laptop', target: 100000 }).result.id;
  op(t, 'goalContribute', { id: gid, amt: 50000 });
  const eid = op(t, 'personalAdd', { title: 'Laptop accessory', amt: 70000, cat: 'shopping', method: 'UPI', goalId: gid }).result.id;
  let g = C.wallet(t.s, t.u).goals[0];
  assert.equal(g.saved, -20000);
  assert.equal(C.wallet(t.s, t.u).expenses[0].goalId, gid);
  assert.equal(op(t, 'personalDelete', { id: eid }).ok, true);
  g = C.wallet(t.s, t.u).goals[0];
  assert.equal(g.saved, 50000);
});
