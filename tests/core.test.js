/* Run with: node tests/core.test.js */
const assert = require('assert');
const C = require('../js/core.js');

let passed = 0;
function t(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { console.error('  FAIL ' + name + '\n       ' + e.message); process.exitCode = 1; }
}

const members = ['a', 'b', 'c'].map((id) => ({ id, name: id.toUpperCase(), upi: '' }));
function group(expenses, extra) {
  return Object.assign({ id: 'g1', name: 'T', currency: 'INR', simplify: true, cycleKey: '2026-11', epoch: 0, members, expenses, settlements: [], carry: [] }, extra || {});
}
function exp(o) {
  return Object.assign({ id: Math.random().toString(36).slice(2), desc: 'x', amount: 30000, currency: 'INR', rate: 1, date: '2026-11-10', category: 'food', paid: { a: 30000 }, split: { type: 'equal', values: { a: 1, b: 1, c: 1 } } }, o);
}
const sum = (o) => Object.values(o).reduce((x, y) => x + y, 0);

console.log('money');
t('parseAmount basics', () => {
  assert.strictEqual(C.parseAmount('1,234.50', 'INR'), 123450);
  assert.strictEqual(C.parseAmount('₹ 99', 'INR'), 9900);
  assert.strictEqual(C.parseAmount('Rs. 10.5', 'INR'), 1050);
  assert.strictEqual(C.parseAmount('1.005', 'INR'), 101);
  assert.strictEqual(C.parseAmount('500', 'JPY'), 500);
  assert.ok(Number.isNaN(C.parseAmount('abc', 'INR')));
  assert.ok(Number.isNaN(C.parseAmount('', 'INR')));
  assert.ok(Number.isNaN(C.parseAmount('-5', 'INR')));
  assert.ok(Number.isNaN(C.parseAmount('1.2.3', 'INR')));
});
t('toDecimal', () => {
  assert.strictEqual(C.toDecimal(5, 'INR'), '0.05');
  assert.strictEqual(C.toDecimal(123450, 'INR'), '1234.50');
  assert.strictEqual(C.toDecimal(500, 'JPY'), '500');
});
t('convertMinor', () => {
  assert.strictEqual(C.convertMinor(1000, 'USD', 'INR', 83.5), 83500);
  assert.strictEqual(C.convertMinor(1000, 'INR', 'INR', 5), 1000);
  assert.strictEqual(C.convertMinor(10000, 'INR', 'JPY', 1.8), 180);
  assert.ok(Number.isNaN(C.convertMinor(100, 'USD', 'INR', 0)));
});

console.log('allocation');
t('allocate sums exactly', () => {
  for (let total = 1; total < 400; total += 7) {
    for (const w of [[1, 1, 1], [1, 2, 3], [33.3, 33.3, 33.4], [1, 1, 1, 1, 1, 1, 1]]) {
      assert.strictEqual(sum(C.allocate(total, w)), total);
    }
  }
  assert.deepStrictEqual(C.allocate(100, [1, 1, 1]), [34, 33, 33]);
});
t('allocate rejects zero weights', () => assert.throws(() => C.allocate(100, [0, 0])));

console.log('splits');
t('equal split with odd paise', () => {
  const e = exp({ amount: 10000 });
  const o = C.owedOriginal(e);
  assert.strictEqual(sum(o), 10000);
});
t('exact', () => {
  const e = exp({ amount: 10000, split: { type: 'exact', values: { a: 2500, b: 7500 } } });
  assert.deepStrictEqual(C.owedOriginal(e), { a: 2500, b: 7500 });
});
t('percent', () => {
  const e = exp({ amount: 10000, split: { type: 'percent', values: { a: 60, b: 40 } } });
  assert.deepStrictEqual(C.owedOriginal(e), { a: 6000, b: 4000 });
});
t('shares', () => {
  const e = exp({ amount: 9000, split: { type: 'shares', values: { a: 1, b: 2, c: 0 } } });
  assert.deepStrictEqual(C.owedOriginal(e), { a: 3000, b: 6000 });
});
t('items with tax distributed proportionally', () => {
  const e = exp({ amount: 11000, split: { type: 'items', extra: 1000, items: [
    { id: '1', name: 'Pizza', amount: 6000, members: ['a', 'b'] },
    { id: '2', name: 'Steak', amount: 4000, members: ['c'] }] } });
  const o = C.owedOriginal(e);
  assert.strictEqual(sum(o), 11000);
  assert.strictEqual(o.c, 4400);
  assert.strictEqual(o.a + o.b, 6600);
});
t('foreign currency expense keeps exact total', () => {
  const e = exp({ amount: 3333, currency: 'USD', rate: 83.17, paid: { a: 3333 } });
  const sh = C.expenseShares(e, 'INR');
  assert.strictEqual(sh.total, C.convertMinor(3333, 'USD', 'INR', 83.17));
  assert.strictEqual(sum(sh.paid), sh.total);
  assert.strictEqual(sum(sh.owed), sh.total);
});

console.log('validation');
t('valid and invalid expenses', () => {
  const ids = ['a', 'b', 'c'];
  assert.deepStrictEqual(C.validateExpense(exp(), ids, 'INR'), []);
  assert.ok(C.validateExpense(exp({ desc: ' ' }), ids, 'INR').length);
  assert.ok(C.validateExpense(exp({ amount: 0 }), ids, 'INR').length);
  assert.ok(C.validateExpense(exp({ paid: { a: 100 } }), ids, 'INR').length);
  assert.ok(C.validateExpense(exp({ paid: { zzz: 30000 } }), ids, 'INR').length);
  assert.ok(C.validateExpense(exp({ split: { type: 'exact', values: { a: 1 } } }), ids, 'INR').length);
  assert.ok(C.validateExpense(exp({ split: { type: 'percent', values: { a: 50, b: 40 } } }), ids, 'INR').length);
  assert.ok(C.validateExpense(exp({ currency: 'USD', rate: 0 }), ids, 'INR').length);
  assert.ok(C.validateExpense(exp({ split: { type: 'equal', values: {} } }), ids, 'INR').length);
});

console.log('balances');
t('net sums to zero and signs are right', () => {
  const g = group([exp({ amount: 30000, paid: { a: 30000 } })]);
  const n = C.computeNet(g);
  assert.strictEqual(sum(n), 0);
  assert.strictEqual(n.a, 20000);
  assert.strictEqual(n.b, -10000);
});
t('deleted expenses are ignored', () => {
  const g = group([exp({ deleted: true })]);
  assert.strictEqual(C.groupTotal(g), 0);
  assert.ok(C.isSettled(g));
});
t('simplify reduces transfers', () => {
  const net = { a: 100, b: -100, c: 0 };
  assert.deepStrictEqual(C.simplifyDebts(net), [{ from: 'b', to: 'a', amount: 100 }]);
  const chain = C.simplifyDebts({ a: 300, b: 0, c: -300 });
  assert.strictEqual(chain.length, 1);
  const many = C.simplifyDebts({ a: 500, b: 300, c: -200, d: -600 });
  const check = { a: 500, b: 300, c: -200, d: -600 };
  many.forEach((t) => { check[t.from] += t.amount; check[t.to] -= t.amount; });
  Object.values(check).forEach((v) => assert.strictEqual(v, 0));
});
t('simplify handles random groups, always zeroing out', () => {
  for (let run = 0; run < 200; run++) {
    const n = 2 + Math.floor(Math.random() * 8);
    const net = {}; let total = 0;
    for (let i = 0; i < n - 1; i++) { net['m' + i] = Math.floor(Math.random() * 20001) - 10000; total += net['m' + i]; }
    net['m' + (n - 1)] = -total;
    const left = Object.assign({}, net);
    const tr = C.simplifyDebts(net);
    assert.ok(tr.length <= n - 1);
    tr.forEach((x) => { assert.ok(x.amount > 0); left[x.from] += x.amount; left[x.to] -= x.amount; });
    Object.values(left).forEach((v) => assert.strictEqual(v, 0));
  }
});
t('confirmed settlements clear the debt, pending ones do not', () => {
  const g = group([exp({ amount: 30000, paid: { a: 30000 } })]);
  g.settlements = [{ id: 's1', from: 'b', to: 'a', amount: 10000, status: 'pending' }];
  assert.strictEqual(C.outstanding(g).length, 2);
  g.settlements[0].status = 'confirmed';
  assert.strictEqual(C.outstanding(g).length, 1);
  g.settlements.push({ id: 's2', from: 'c', to: 'a', amount: 10000, status: 'confirmed' });
  assert.ok(C.isSettled(g));
});
t('pairwise (non-simplified) mode', () => {
  const g = group([
    exp({ amount: 30000, paid: { a: 30000 } }),
    exp({ amount: 30000, paid: { b: 30000 } })], { simplify: false });
  const out = C.outstanding(g);
  // a is owed 10000 by b and c; b is owed 10000 by a and c; a<->b cancel => only c owes both
  const total = out.reduce((x, y) => x + y.amount, 0);
  assert.strictEqual(total, 20000);
  assert.ok(out.every((o) => o.from === 'c'));
  g.settlements = [{ id: 'x', from: 'c', to: 'a', amount: 10000, status: 'confirmed' }, { id: 'y', from: 'c', to: 'b', amount: 10000, status: 'confirmed' }];
  assert.ok(C.isSettled(g));
});

console.log('monthly cycle');
t('wipe with carry keeps debts only', () => {
  const g = group([exp({ amount: 30000, paid: { a: 30000 } })]);
  C.wipeCycle(g, 'carry', new Date(2026, 11, 1));
  assert.strictEqual(g.expenses.length, 0);
  assert.strictEqual(g.cycleKey, '2026-12');
  assert.strictEqual(g.epoch, 1);
  const out = C.outstanding(g);
  assert.strictEqual(out.length, 2);
  assert.strictEqual(out.reduce((x, y) => x + y.amount, 0), 20000);
});
t('wipe after settle leaves nothing', () => {
  const g = group([exp()]);
  g.settlements = C.outstanding(g).map((s, i) => ({ id: 's' + i, from: s.from, to: s.to, amount: s.amount, status: 'confirmed' }));
  assert.ok(C.isSettled(g));
  C.wipeCycle(g, 'carry', new Date(2026, 11, 1));
  assert.ok(C.isSettled(g));
  assert.strictEqual(g.carry.length, 0);
  assert.strictEqual(g.settlements.length, 0);
});
t('wipe forgive drops balances', () => {
  const g = group([exp({ amount: 30000, paid: { a: 30000 } })]);
  C.wipeCycle(g, 'forgive', new Date(2026, 11, 1));
  assert.ok(C.isSettled(g));
});
t('month helpers', () => {
  assert.strictEqual(C.monthKey(new Date(2026, 0, 5)), '2026-01');
  assert.strictEqual(C.monthLabel('2026-11'), 'November 2026');
  assert.ok(C.monthEnded({ cycleKey: '2026-10' }, new Date(2026, 10, 1)));
  assert.ok(!C.monthEnded({ cycleKey: '2026-11' }, new Date(2026, 10, 30)));
});

console.log('UPI');
t('validates ids', () => {
  ['ramesh@okhdfcbank', 'a.b-c_9@ybl', '9876543210@paytm'].forEach((v) => assert.ok(C.isValidUpi(v), v));
  ['', 'nohandle', '@bank', 'a@', 'a b@ybl', 'x@y', 'javascript:alert(1)@ybl'].forEach((v) => assert.ok(!C.isValidUpi(v), v));
});
t('builds a safe link', () => {
  const l = C.buildUpiLink({ vpa: 'ramesh@okhdfcbank', name: 'Ramesh <b>K</b>', amountMinor: 123450, note: 'Hisaab Nov & more' });
  assert.ok(l.startsWith('upi://pay?pa=ramesh%40okhdfcbank'));
  assert.ok(l.includes('&am=1234.50&cu=INR'));
  assert.ok(!/[<>]/.test(l));
  assert.strictEqual(C.buildUpiLink({ vpa: 'bad', amountMinor: 100 }), null);
  assert.strictEqual(C.buildUpiLink({ vpa: 'a@ybl', amountMinor: 0 }), null);
});

console.log('CSV');
t('escapes quotes and blocks formula injection', () => {
  const csv = C.toCSV([['a,b', '"q"', '=cmd|calc', '@x', 'ok']]);
  assert.strictEqual(csv, '"a,b","""q""",\'=cmd|calc,\'@x,ok\r\n');
});
t('expense CSV has a column per member', () => {
  const g = group([exp()]);
  const lines = C.expensesCSV(g).trim().split('\r\n');
  assert.strictEqual(lines.length, 2);
  assert.strictEqual(lines[0].split(',').length, 9 + 3);
});

console.log('receipt parsing');
t('extracts items, tax and total', () => {
  const txt = ['SPICE GARDEN', 'Butter Chicken   320.00', 'Garlic Naan 2   90.00', 'Lassi  120', 'CGST 2.5%  13.25', 'SGST 2.5%  13.25', 'Sub Total  530.00', 'Grand Total  556.50', 'Thank you'].join('\n');
  const r = C.parseReceiptText(txt, 'INR');
  assert.deepStrictEqual(r.items.map((i) => i.name), ['Butter Chicken', 'Garlic Naan', 'Lassi']);
  assert.deepStrictEqual(r.items.map((i) => i.amount), [32000, 9000, 12000]);
  assert.strictEqual(r.extra, 2650);
  assert.strictEqual(r.total, 55650);
});
t('junk text yields nothing', () => {
  const r = C.parseReceiptText('hello world\n\n!!!', 'INR');
  assert.strictEqual(r.items.length, 0);
});

console.log('categories');
t('guesses', () => {
  assert.strictEqual(C.guessCategory('Dinner at Toit'), 'food');
  assert.strictEqual(C.guessCategory('Uber to airport'), 'transport');
  assert.strictEqual(C.guessCategory('Hotel booking'), 'stay');
  assert.strictEqual(C.guessCategory('Something odd'), 'other');
  assert.strictEqual(C.guessCategory('auto'), 'transport');
  assert.strictEqual(C.guessCategory('autumn leaves'), 'other');
});

console.log('merge / sanitize');
t('same epoch merges; newer edit wins; deletes propagate', () => {
  const e1 = exp({ id: 'e1', desc: 'old', updatedAt: 1 });
  const local = group([e1]);
  const incoming = JSON.parse(JSON.stringify(local));
  incoming.expenses[0].desc = 'new'; incoming.expenses[0].updatedAt = 5;
  incoming.expenses.push(exp({ id: 'e2', updatedAt: 3 }));
  const r = C.mergeGroup(local, incoming);
  assert.strictEqual(r.action, 'merged');
  assert.strictEqual(r.group.expenses.length, 2);
  assert.strictEqual(r.group.expenses.find((x) => x.id === 'e1').desc, 'new');
  incoming.expenses[0].deleted = true; incoming.expenses[0].updatedAt = 9;
  assert.ok(C.mergeGroup(local, incoming).group.expenses.find((x) => x.id === 'e1').deleted);
});
t('wiped cycle can never be resurrected by an old copy', () => {
  const old = group([exp({ id: 'e1' })]);
  const wiped = JSON.parse(JSON.stringify(old));
  C.wipeCycle(wiped, 'forgive', new Date(2026, 11, 1));
  assert.strictEqual(C.mergeGroup(wiped, old).action, 'ignored');
  assert.strictEqual(C.mergeGroup(old, wiped).action, 'replaced');
});
t('sanitizeGroup strips junk and rejects nonsense', () => {
  assert.strictEqual(C.sanitizeGroup(null), null);
  assert.strictEqual(C.sanitizeGroup({ id: 1 }), null);
  const g = C.sanitizeGroup({ id: 'x', name: '<img src=x onerror=alert(1)>', currency: 'ZZZ', members: [{ id: 'a', name: 'A', upi: 'bad' }, { id: 'b', name: 'B' }],
    expenses: [{ id: 'e', desc: 'd', amount: 1e30, paid: { a: 5, ghost: 9 }, split: { type: 'hack', values: { a: 1 } } }],
    settlements: [{ id: 's', from: 'a', to: 'a', amount: 5 }] });
  assert.strictEqual(g.currency, 'INR');
  assert.strictEqual(g.members[0].upi, '');
  assert.strictEqual(g.expenses[0].amount, 0);
  assert.deepStrictEqual(g.expenses[0].paid, { a: 5 });
  assert.strictEqual(g.expenses[0].split.type, 'equal');
  assert.strictEqual(g.settlements.length, 0);
});

console.log('\n' + passed + ' tests passed' + (process.exitCode ? ' (with failures)' : ''));
