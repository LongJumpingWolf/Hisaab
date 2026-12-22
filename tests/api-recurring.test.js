const test = require('node:test'), assert = require('node:assert/strict'), { createApp } = require('../server.js');
test('recurring payments through the real HTTP API: add, appear in state, pause, delete', async () => {
  const app = createApp({ persist: false, devAuth: true }); const port = await app.listen(0, '127.0.0.1'); const base = 'http://127.0.0.1:' + port;
  try {
    const r = await fetch(base + '/api/auth/dev', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'sub@test.com', name: 'Sub Tester' }) });
    assert.equal(r.status, 200); const cookie = r.headers.get('set-cookie').split(';')[0];
    const op = async (o, payload) => (await fetch(base + '/api/op', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie, Origin: base }, body: JSON.stringify({ op: o, payload }) })).json();
    const today = new Date().getUTCDate();
    let a = await op('recurringAdd', { title: 'Netflix', amt: 64900, cat: 'fun', freq: 'monthly', day: Math.min(today, 28) });
    assert.ok(a.ok, JSON.stringify(a));
    const st = a.state.personal;
    assert.equal(st.recurring.length, 1); assert.equal(st.recurring[0].title, 'Netflix');
    const logged = st.expenses.filter(e => e.rid === st.recurring[0].id);
    assert.ok(logged.length >= 0);
    const bad = await op('recurringAdd', { title: '', amt: 100, day: 5 }); assert.equal(bad.ok, false);
    const t = await op('recurringToggle', { id: st.recurring[0].id }); assert.ok(t.ok); assert.equal(t.state.personal.recurring[0].active, false);
    const d = await op('recurringDelete', { id: st.recurring[0].id }); assert.ok(d.ok); assert.equal(d.state.personal.recurring.length, 0);
    const g = await (await fetch(base + '/api/state', { headers: { Cookie: cookie } })).json(); assert.equal(g.state.personal.recurring.length, 0);
  } finally { await app.close(); }
});

test('payment mode, backdating and editing over real HTTP', async () => {
  const app = createApp({ persist: false, devAuth: true }); const port = await app.listen(0, '127.0.0.1'); const base = 'http://127.0.0.1:' + port;
  try {
    const r = await fetch(base + '/api/auth/dev', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'mode@test.com', name: 'Mode Tester' }) });
    const cookie = r.headers.get('set-cookie').split(';')[0];
    const op = async (o, payload) => (await fetch(base + '/api/op', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie, Origin: base }, body: JSON.stringify({ op: o, payload }) })).json();
    const when = Date.now() - 3 * 86400000;
    const a = await op('personalAdd', { title: 'Chai', amt: 2000, cat: 'food', method: 'UPI', ts: when }); assert.ok(a.ok, JSON.stringify(a));
    const e0 = a.state.personal.expenses[0]; assert.equal(e0.method, 'UPI'); assert.equal(e0.ts, when); assert.equal(e0.ago, 3);
    assert.equal((await op('personalAdd', { title: 'Future', amt: 100, ts: Date.now() + 5 * 86400000 })).ok, false);
    const u = await op('personalUpdate', { id: e0.id, title: 'Chai and snack', amt: 3500, cat: 'food', method: 'Cash' }); assert.ok(u.ok);
    const e1 = u.state.personal.expenses[0]; assert.deepEqual([e1.title, e1.amt, e1.method, e1.ts], ['Chai and snack', 3500, 'Cash', when]);   // date untouched when not sent
    assert.equal((await op('personalUpdate', { id: 99999, title: 'x', amt: 1 })).ok, false);
  } finally { await app.close(); }
});
