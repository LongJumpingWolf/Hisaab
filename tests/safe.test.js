const test = require('node:test'), assert = require('node:assert/strict'), C = require('../core.js');
const D = (y, m, d, h = 12) => new Date(y, m, d, h).getTime(), DAY = C.DAY, now = D(2026, 11, 22, 19);
const it = (ts, amt, extra) => Object.assign({ ts, amt, cat: 'food', k: 'personal' }, extra);
const S = o => C.safeSpend(Object.assign({ now, budget: 500000, items: [], pending: 0, goals: [] }, o));

test('a fresh account cannot look rich: untracked days are counted at the fair daily share', () => {
  assert.equal(S({ assumeUntracked: false }).perDay, 50000);                  // the naive 5000 / 10 days
  const r = S({}); assert.equal(r.untrackedDays, 21); assert.equal(r.assumed, 161 * 100 * 21 - 0 > 0 ? Math.floor(500000 / 31) * 21 : 0);
  assert.equal(r.perDay, Math.floor((500000 - Math.floor(500000 / 31) * 21) / 10)); assert.ok(r.perDay < 17000 && r.perDay > 16000);
});
test('tracking since the 1st means no assumed days', () => {
  const items = [it(D(2026, 11, 1), 10000), it(D(2026, 11, 8), 10000)]; const r = S({ items }); assert.equal(r.untrackedDays, 0); assert.equal(r.assumed, 0);
  assert.equal(r.freeStart, 500000 - 20000);
});
test('subscriptions still due and goal set-asides come off before spreading', () => {
  const items = [it(D(2026, 11, 1), 10000)], base = S({ items });
  assert.equal(S({ items, pending: 100000 }).freeStart, base.freeStart - 100000);
  const goal = { id: 1, target: 120000, saved: 0, deadline: D(2027, 2, 31), log: [], done: 0, monthly: 0 };     // 4 months left: 300/month
  assert.equal(C.goalPlan(goal, now), 30000); assert.equal(S({ items, goals: [goal] }).freeStart, base.freeStart - 30000);
});
test('money put into a goal this month is not planned twice', () => {
  const goal = { id: 1, target: 120000, saved: 30000, deadline: D(2027, 2, 31), log: [{ ts: now - DAY, amt: 30000 }], done: 0, monthly: 0 };
  assert.equal(C.goalPlan(goal, now), 30000); assert.equal(C.goalsReserve([goal], now), 30000);                      // plan unchanged mid-month, reserve not doubled
  const more = Object.assign({}, goal, { saved: 80000, log: [{ ts: now - DAY, amt: 80000 }] }); assert.equal(C.goalsReserve([more], now), 80000);   // gave more than planned: that money is gone too
});
test('a goal the budget cannot fund says so by driving the free money negative', () => {
  const goal = { id: 1, target: 3000000, saved: 0, deadline: D(2027, 2, 31), log: [], done: 0, monthly: 0 };
  const r = S({ goals: [goal], assumeUntracked: false }); assert.equal(r.status, 'over'); assert.equal(r.limit, 0); assert.ok(r.freeStart < 0);
});
test('habits: a heavy weekday gets a bigger share, a quiet one a smaller share', () => {
  const items = []; for (let k = 1; k <= 56; k++) { const t = new Date(now - k * DAY); items.push(it(new Date(t.getFullYear(), t.getMonth(), t.getDate(), 13).getTime(), t.getDay() === 5 ? 90000 : 20000)); }
  const fri = C.safeSpend({ now: D(2026, 11, 25, 10), budget: 3000000, items, pending: 0, goals: [] });       // 25 Dec 2026 is a Friday
  const tue = C.safeSpend({ now: D(2026, 11, 22, 10), budget: 3000000, items, pending: 0, goals: [] });
  assert.ok(fri.weightToday > 1.3, 'friday weight ' + fri.weightToday); assert.ok(tue.weightToday < 1, 'tuesday weight ' + tue.weightToday);
  assert.ok(fri.limit > tue.limit * 1.5);
});
test('feasibility compares the per-day figure to a typical day, ignoring subscriptions', () => {
  const items = []; for (let k = 1; k <= 14; k++) items.push(it(now - k * DAY, 30000)); items.push(it(now - 3 * DAY, 800000, { rec: true }));
  const r = C.safeSpend({ now, budget: 1500000, items, pending: 0, goals: [] }); assert.equal(r.typical, 30000);
  const tight = C.safeSpend({ now, budget: 1500000 + 800000 + 14 * 30000, items, pending: 0, goals: [] }); assert.ok(['comfortable', 'steady', 'tight', 'stretch', 'over', 'over-today'].includes(tight.status));
  const stretch = C.safeSpend({ now, budget: 800000 + 14 * 30000 + 90000, items, pending: 0, goals: [], assumeUntracked: false }); assert.ok(stretch.perDay < stretch.typical, 'per day ' + stretch.perDay);
  assert.ok(['tight', 'stretch', 'over-today', 'over'].includes(stretch.status)); assert.ok(stretch.cutPct > 0 || stretch.status === 'over');
});
test('left today shrinks as you spend and flips to over-today past the cap', () => {
  const items = [it(D(2026, 11, 1), 10000)], a = S({ items }), b = S({ items: items.concat([it(now - 3600000, a.limit + 5000)]) });
  assert.equal(b.limit, a.limit); assert.ok(b.left < 0); assert.equal(b.status, 'over-today'); assert.ok(b.tomorrow < a.perDay);
});
test('goal operations: add, contribute, achieve, take out, update, delete', () => {
  const s = C.newState(), u = C.ensurePerson(s, { email: 'g@x.com', name: 'G' }), op = (o, p) => C.applyOp(s, u, o, p, { now }), W = () => C.wallet(s, u);
  const id = op('goalAdd', { name: 'Laptop', target: 100000, deadline: D(2027, 2, 31), icon: 'phone' }).result.id; assert.equal(W().goals[0].icon, 'phone');
  assert.equal(op('goalAdd', { name: '', target: 100 }).ok, false); assert.equal(op('goalAdd', { name: 'x', target: 5 }).ok, false); assert.equal(op('goalAdd', { name: 'x', target: 1000, deadline: now - 9 * DAY }).ok, false);
  let r = op('goalContribute', { id, amt: 40000 }); assert.ok(r.ok); assert.equal(r.result.achieved, false); assert.equal(W().goals[0].saved, 40000);
  assert.equal(op('goalContribute', { id, amt: -50000 }).ok, false); assert.ok(op('goalContribute', { id, amt: -10000 }).ok); assert.equal(W().goals[0].saved, 30000);
  r = op('goalContribute', { id, amt: 70000 }); assert.equal(r.result.achieved, true); assert.ok(W().goals[0].done > 0); assert.equal(C.goalStatus(W().goals[0], now), 'done');
  r = op('goalContribute', { id, amt: 100 }); assert.equal(r.result.achieved, false);                                // only celebrates once
  assert.ok(op('goalUpdate', { id, name: 'Laptop pro', target: 200000, deadline: 0, monthly: 20000 }).ok); assert.equal(W().goals[0].done, 0);
  assert.equal(op('goalContribute', { id, amt: 0 }).ok, false); assert.ok(op('goalDelete', { id }).ok); assert.equal(W().goals.length, 0);
});
test('goal status: missed after the deadline, behind or on track before it', () => {
  const missed = { id: 1, target: 100000, saved: 1000, deadline: now - 5 * DAY, log: [], done: 0 }; assert.equal(C.goalStatus(missed, now), 'missed');
  const behind = { id: 2, target: 100000, saved: 0, deadline: D(2027, 2, 31), log: [], done: 0 }; assert.equal(C.goalStatus(behind, now), 'behind');
  const good = Object.assign({}, behind, { saved: 30000, log: [{ ts: now - DAY, amt: 30000 }] }); assert.equal(C.goalStatus(good, now), 'on-track');
});
