/* Hisaab core: the single source of truth for rules, permissions and money maths.
   Runs unchanged on the server (authoritative) and in the browser (offline demo mode).
   Money is always integer paise. applyOp validates fully BEFORE mutating, so a rejected op changes nothing. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HisaabCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var DAY = 86400000, MAX_AMT = 10000000000;               // 1e10 paise = INR 100,000,000
  var CATS = ['food', 'stay', 'transport', 'groceries', 'fun', 'bills', 'rent', 'shopping', 'health', 'other'];
  var ICONS = ['plane', 'house', 'food', 'cart', 'film', 'bolt'];
  var MODES = ['equal', 'exact', 'percent', 'shares', 'items'];
  var EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
  var UPI_RE = /^[A-Za-z0-9._\-]{2,64}@[A-Za-z0-9.\-]{2,40}$/;
  var IMG_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/;
  var FREQ = ['monthly', 'weekly', 'yearly'], METHODS = ['UPI', 'Card', 'Cash', 'Other'];
  var LIM = { groupsPerUser: 50, members: 50, pendingInvites: 50, expenses: 5000, personal: 5000, receipt: 300000, items: 40, recurring: 60 };

  function fail(code, error) { return { ok: false, code: code, error: error }; }
  function ok(result) { return { ok: true, result: result || {} }; }
  function isInt(x, min, max) { return typeof x === 'number' && isFinite(x) && Math.floor(x) === x && x >= min && x <= max; }
  function clean(x, max) { return typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : ''; }
  function normEmail(e) { return typeof e === 'string' ? e.trim().toLowerCase() : ''; }
  function validEmail(e) { return e.length <= 254 && EMAIL_RE.test(e); }
  function isObj(o) { return o && typeof o === 'object' && !Array.isArray(o); }

  function eq(amt, ids) { var n = ids.length, b = Math.floor(amt / n), r = amt - b * n, o = {}; ids.forEach(function (id, i) { o[id] = b + (i < r ? 1 : 0); }); return o; }
  function nets(g) {
    var n = {}; g.members.forEach(function (m) { n[m] = 0; });
    g.expenses.forEach(function (e) { n[e.payer] = (n[e.payer] || 0) + e.amt; for (var id in e.sh) n[id] = (n[id] || 0) - e.sh[id]; });
    g.payments.forEach(function (p) { n[p.from] = (n[p.from] || 0) + p.amt; n[p.to] = (n[p.to] || 0) - p.amt; });
    return n;
  }
  function plan(n) {                                          // fewest payments: biggest debtor pays biggest creditor
    var cr = [], db = [], out = [];
    for (var id in n) { if (n[id] > 0) cr.push({ id: id, v: n[id] }); else if (n[id] < 0) db.push({ id: id, v: -n[id] }); }
    while (cr.length && db.length) {
      cr.sort(function (a, b) { return b.v - a.v || (a.id < b.id ? -1 : 1); }); db.sort(function (a, b) { return b.v - a.v || (a.id < b.id ? -1 : 1); });
      var c = cr[0], d = db[0], x = Math.min(c.v, d.v);
      out.push({ from: d.id, to: c.id, amt: x }); c.v -= x; d.v -= x;
      if (!c.v) cr.shift(); if (!d.v) db.shift();
    }
    return out;
  }


  /* ---------- analytics (pure functions; month boundaries use the device's local time) ----------
     items: [{ ts, amt, cat, k: 'personal' | 'share', method?, rec? (true for subscriptions), title? }], amt in paise, spending only */
  function monthRange(y, m) { return [new Date(y, m, 1).getTime(), new Date(y, m + 1, 1).getTime()]; }
  function analyzeMonth(items, y, m, now) {
    now = now || Date.now(); var r = monthRange(y, m), from = r[0], to = r[1], dim = new Date(y, m + 1, 0).getDate(), pr = monthRange(y, m - 1);
    var cur = items.filter(function (i) { return i.ts >= from && i.ts < to; }), total = 0, subs = 0, cats = {}, meth = {}, daily = [], i;
    for (i = 0; i < dim; i++) daily.push(0);
    cur.forEach(function (it) {
      total += it.amt; if (it.rec) subs += it.amt;
      var c = cats[it.cat] || (cats[it.cat] = { k: it.cat, v: 0, n: 0 }); c.v += it.amt; c.n++;
      var mk = it.method || (it.k === 'share' ? 'Group share' : 'Not tagged'), mm = meth[mk] || (meth[mk] = { k: mk, v: 0, n: 0 }); mm.v += it.amt; mm.n++;
      daily[new Date(it.ts).getDate() - 1] += it.amt;
    });
    var prev = 0; items.forEach(function (it) { if (it.ts >= pr[0] && it.ts < pr[1]) prev += it.amt; });
    var elapsed = now >= from && now < to ? new Date(now).getDate() : now >= to ? dim : 1, peak = 0;
    for (i = 1; i < dim; i++) if (daily[i] > daily[peak]) peak = i;
    function byV(a, b) { return b.v - a.v; }
    return { from: from, to: to, days: dim, elapsed: elapsed, total: total, subs: subs, count: cur.length, avgPerDay: Math.round(total / Math.max(1, elapsed)),
      cats: Object.keys(cats).map(function (k) { return cats[k]; }).sort(byV), methods: Object.keys(meth).map(function (k) { return meth[k]; }).sort(byV), daily: daily,
      top: cur.slice().sort(function (a, b) { return b.amt - a.amt; }).slice(0, 5), prevTotal: prev, deltaPct: prev > 0 ? Math.round((total - prev) / prev * 100) : null,
      peakDay: daily[peak] > 0 ? peak + 1 : 0, isCurrent: now >= from && now < to };
  }
  function pendingThisMonth(list, now) {                       // active recurring payments still to be charged before the month ends
    now = now || Date.now(); var d = new Date(now), end = monthRange(d.getFullYear(), d.getMonth())[1], t = 0;
    (list || []).forEach(function (it) { if (!it.active) return; var n = it.next, g = 0; while (n < end && g++ < 40) { if (n > now) t += it.amt; n = advance(it, n); } });
    return t;
  }
  function forecastMonth(items, budget, pending, now) {        // where the month is heading if the pace holds
    now = now || Date.now(); var d = new Date(now), a = analyzeMonth(items, d.getFullYear(), d.getMonth(), now), daysLeft = a.days - a.elapsed;
    var perDay = a.elapsed > 0 ? Math.round((a.total - a.subs) / a.elapsed) : 0, projected = a.total + perDay * daysLeft + (pending || 0);
    return { ready: a.elapsed >= 3 && a.count >= 3, projected: projected, spent: a.total, pending: pending || 0, perDay: perDay, daysLeft: daysLeft, diff: budget - projected, budget: budget };
  }
  function weekdayPattern(items, now) {                        // "Fridays cost 2.1x a Tuesday", only when there is enough data to mean it
    now = now || Date.now(); var from = now - 56 * DAY, sums = [0, 0, 0, 0, 0, 0, 0], n = 0;
    items.forEach(function (it) { if (it.ts >= from && it.ts <= now && !it.rec) { sums[new Date(it.ts).getDay()] += it.amt; n++; } });
    if (n < 12) return null; var hi = 0, lo = -1, k;
    for (k = 0; k < 7; k++) { if (sums[k] > sums[hi]) hi = k; if (sums[k] > 0 && (lo < 0 || sums[k] < sums[lo])) lo = k; }
    if (lo < 0 || hi === lo) return null; var ratio = sums[hi] / sums[lo]; return ratio >= 1.4 ? { hi: hi, lo: lo, ratio: Math.round(ratio * 10) / 10 } : null;
  }
  function underStreak(items, budget, now) {                   // consecutive days (up to yesterday) at or under a fair daily share of the budget
    now = now || Date.now(); var per = {}, streak = 0, d0 = new Date(now); d0.setHours(0, 0, 0, 0);
    items.forEach(function (it) { if (it.rec) return; var d = new Date(it.ts); d.setHours(0, 0, 0, 0); per[d.getTime()] = (per[d.getTime()] || 0) + it.amt; });
    for (var i = 1; i <= 90; i++) { var day = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() - i), lim = budget / new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate(); if ((per[day.getTime()] || 0) > lim) break; streak++; }
    return streak;
  }

  /* ---------- type it like a text: "zomato 349 dinner yesterday upi" ---------- */
  var QCATS = { food: 'chai tea coffee lunch dinner breakfast brunch snack snacks zomato swiggy pizza burger biryani restaurant cafe meal thali dosa maggi juice ice cream', transport: 'auto uber ola metro bus cab taxi fuel petrol diesel rapido train ticket parking toll', groceries: 'grocery groceries blinkit zepto bigbasket vegetables fruits milk kirana supermarket', fun: 'movie movies cinema netflix game games concert party pub bar', bills: 'electricity wifi broadband recharge bill bills water gas dth', health: 'medicine medicines pharmacy doctor gym hospital clinic', shopping: 'amazon flipkart myntra clothes shirt shoes shopping mall', stay: 'hotel hostel airbnb stay', rent: 'rent' };
  function parseQuick(text, now) {
    now = now || Date.now(); var raw = clean(text, 140); if (!raw) return null; var t = ' ' + raw.toLowerCase().replace(/[,](?=\d{3})/g, '') + ' ', daysAgo = 0, method = '', m;
    if ((m = /\b(\d{1,3}) days? ago\b/.exec(t))) { daysAgo = +m[1]; t = t.replace(m[0], ' '); }
    else if (/\bday before yesterday\b/.test(t)) { daysAgo = 2; t = t.replace(/day before yesterday/, ' '); }
    else if (/\byesterday\b/.test(t)) { daysAgo = 1; t = t.replace(/yesterday/, ' '); }
    else if (/\btoday\b/.test(t)) t = t.replace(/today/, ' ');
    if (/\b(upi|gpay|phonepe|paytm|bhim)\b/.test(t)) { method = 'UPI'; t = t.replace(/\b(upi|gpay|phonepe|paytm|bhim)\b/g, ' '); }
    else if (/\b(card|credit|debit)\b/.test(t)) { method = 'Card'; t = t.replace(/\b(credit card|debit card|card|credit|debit)\b/g, ' '); }
    else if (/\bcash\b/.test(t)) { method = 'Cash'; t = t.replace(/\bcash\b/, ' '); }
    var re = /(₹|rs\.?|inr)?\s*(\d+(?:\.\d{1,2})?)\s*(k|thousand)?(?![\w])/g, best = null, x;
    while ((x = re.exec(t))) { var cand = { s: x.index, e: re.lastIndex, v: parseFloat(x[2]) * (x[3] ? 1000 : 1), sym: !!x[1] }; if (!best || (cand.sym && !best.sym)) best = cand; if (best.sym) break; }
    if (!best || !(best.v > 0)) return null; var amt = Math.round(best.v * 100); if (amt < 1 || amt > MAX_AMT) return null;
    var rest = (t.slice(0, best.s) + ' ' + t.slice(best.e)).replace(/\b(for|on|at|paid|via|using|with|spent|bought|the|a|an|to|in|of)\b/g, ' ').replace(/\s+/g, ' ').trim();
    var cat = 'other', words = rest.split(' '), done = false; Object.keys(QCATS).forEach(function (k) { if (done) return; var list = ' ' + QCATS[k] + ' '; for (var i = 0; i < words.length; i++) if (words[i] && list.indexOf(' ' + words[i] + ' ') > -1) { cat = k; done = true; return; } });
    var title = rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : ''; if (!title) title = cat.charAt(0).toUpperCase() + cat.slice(1);
    return { amt: amt, title: title.slice(0, 60), cat: cat, method: method, ts: now - daysAgo * DAY, daysAgo: daysAgo };
  }

  /* ---------- state ---------- */
  function newState() { return { nextId: 1, people: {}, groups: [], personalBy: {} }; }
  function G(state, id) { for (var i = 0; i < state.groups.length; i++) if (state.groups[i].id === id) return state.groups[i]; return null; }
  function personByEmail(state, email) { email = normEmail(email); for (var k in state.people) if ((state.people[k].email || '').toLowerCase() === email) return k; return null; }
  function wallet(state, user) {
    if (!state.personalBy[user]) state.personalBy[user] = { budget: 2000000, expenses: [], recurring: [] };
    var w = state.personalBy[user]; if (!w.recurring) w.recurring = []; return w;
  }

  /* ---------- recurring payments (subscriptions, rent, SIPs) ----------
     A schedule keeps `next`, the moment it is due. tick() turns every schedule that is due into a real personal
     expense stamped with its due date, so history, budget and insights treat it like any other expense.
     Due moments are 06:00 UTC on the due date (about 11:30 in India), so the date reads the same almost everywhere. */
  function dim(y, m) { return new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); }
  function dueAt(y, m, day) { return Date.UTC(y, m, Math.min(day, dim(y, m)), 6); }
  function dayStart(t) { var d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); }
  function firstDue(it, now) {                                // first due moment on or after today (a due date that is today counts)
    var d = new Date(now), y = d.getUTCFullYear(), m = d.getUTCMonth(), today = dayStart(now), c;
    if (it.freq === 'weekly') { c = today + ((it.day - d.getUTCDay() + 7) % 7) * DAY + 6 * 3600000; return c; }
    if (it.freq === 'yearly') { c = dueAt(y, it.month, it.day); return c < today ? dueAt(y + 1, it.month, it.day) : c; }
    c = dueAt(y, m, it.day); return c < today ? dueAt(y, m + 1, it.day) : c;
  }
  function advance(it, ts) {                                  // the due moment after ts
    var d = new Date(ts), y = d.getUTCFullYear(), m = d.getUTCMonth();
    if (it.freq === 'weekly') return ts + 7 * DAY;
    if (it.freq === 'yearly') return dueAt(y + 1, it.month, it.day);
    return dueAt(y, m + 1, it.day);
  }
  function monthly(it) { return it.freq === 'weekly' ? Math.round(it.amt * 52 / 12) : it.freq === 'yearly' ? Math.round(it.amt / 12) : it.amt; }
  function tick(state, user, now) {                           // returns true when it created expenses
    var w = state.personalBy[user]; if (!w || !w.recurring || !w.recurring.length) return false;
    now = now || Date.now(); var changed = false;
    w.recurring.forEach(function (it) {
      if (!it.active) return; var n = 0;
      while (it.next <= now && n < 24) {
        if (w.expenses.length >= LIM.personal) return;
        var ex = { id: state.nextId++, title: it.title, cat: it.cat, amt: it.amt, ts: it.next, receipt: null, rid: it.id }; if (it.method) ex.method = it.method; w.expenses.push(ex);
        it.last = it.next; it.next = advance(it, it.next); n++; changed = true;
      }
      if (it.next <= now) it.next = firstDue(it, now);          // away for ages: skip the rest instead of flooding the wallet
    });
    return changed;
  }
  function parseWhen(p, env) {                                // optional date for backdating: the past only, up to 5 years
    if (p.ts === undefined || p.ts === null) return { ok: true, ts: env.now };
    if (!isInt(p.ts, env.now - 5 * 365 * DAY, env.now + 6 * 3600000)) return fail(400, 'Pick a date in the past, within 5 years.');
    return { ok: true, ts: p.ts };
  }
  function parseSchedule(p, cur) {                            // validated schedule fields, or a failure
    var title = clean(p.title, 60); if (!title) return fail(400, 'Give it a name, like Netflix or Rent.');
    if (!isInt(p.amt, 1, MAX_AMT)) return fail(400, 'Enter a valid amount.');
    var freq = FREQ.indexOf(p.freq) > -1 ? p.freq : 'monthly', day = p.day, month = 0;
    if (freq === 'weekly') { if (!isInt(day, 0, 6)) return fail(400, 'Pick a day of the week.'); }
    else { if (!isInt(day, 1, 31)) return fail(400, 'Pick a day of the month, 1 to 31.'); if (freq === 'yearly') { month = p.month; if (!isInt(month, 0, 11)) return fail(400, 'Pick a month.'); } }
    return { ok: true, v: { title: title, cat: CATS.indexOf(p.cat) > -1 ? p.cat : 'bills', amt: p.amt, freq: freq, day: day, month: month, method: METHODS.indexOf(p.method) > -1 ? p.method : '' } };
  }
  function ensurePerson(state, prof) {                        // prof: {email,name,picture,sub}
    var email = normEmail(prof.email), id = personByEmail(state, email);
    if (id) { var p = state.people[id]; if (prof.name && !p.nameEdited) p.n = clean(prof.name, 40) || p.n; if (prof.picture) p.picture = prof.picture; if (prof.sub && !p.sub) p.sub = prof.sub; return id; }
    id = 'p' + (state.nextId++);
    var name = clean(prof.name, 40) || email.split('@')[0].replace(/[._]+/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    state.people[id] = { n: name, email: email, c: 'c' + (Object.keys(state.people).length % 5), upi: '', picture: prof.picture || '', sub: prof.sub || '' };
    return id;
  }
  function isMember(g, u) { return g.members.indexOf(u) > -1; }
  function userEmail(state, u) { return state.people[u] ? state.people[u].email : ''; }

  /* ---------- validation helpers ---------- */
  function cleanRaw(mode, raw, g) {
    if (mode === 'equal') return null;
    if (!isObj(raw)) return null;
    if (mode === 'items') {
      var items = Array.isArray(raw.items) ? raw.items.slice(0, LIM.items) : [], outI = [];
      for (var i = 0; i < items.length; i++) {
        var it = items[i]; if (!isObj(it)) continue;
        var who = Array.isArray(it.who) ? it.who.filter(function (w) { return isMember(g, w); }) : [], p = parseFloat(it.p);
        outI.push({ n: clean(it.n, 30), p: isFinite(p) && p >= 0 ? String(Math.round(p * 100) / 100) : '0', who: who });
      }
      var ex = parseFloat(raw.extra); return { items: outI, extra: isFinite(ex) && ex > 0 ? String(Math.round(ex * 100) / 100) : '' };
    }
    var o = {}; for (var k in raw) { if (!isMember(g, k)) continue; var v = parseFloat(raw[k]); if (isFinite(v) && v >= 0) o[k] = String(v); }
    return o;
  }
  function checkShares(amt, sh, mode, g) {
    if (!isObj(sh)) return 'Shares are missing.';
    var ids = Object.keys(sh), total = 0;
    if (!ids.length) return 'Pick at least one person.';
    for (var i = 0; i < ids.length; i++) { if (!isMember(g, ids[i])) return 'Everyone in a split must be in the group.'; if (!isInt(sh[ids[i]], 0, amt)) return 'Invalid share amount.'; total += sh[ids[i]]; }
    if (total !== amt) return 'Shares must add up to the total.';
    if (mode === 'equal') { var b = Math.floor(amt / ids.length); for (var j = 0; j < ids.length; j++) if (sh[ids[j]] !== b && sh[ids[j]] !== b + 1) return 'Equal split does not match.'; }
    return '';
  }

  /* ---------- the operations ---------- */
  var OPS = {
    createGroup: function (s, u, p, env) {
      var name = clean(p.name, 30); if (!name) return fail(400, 'Give the group a name.');
      if (s.groups.filter(function (g) { return isMember(g, u); }).length >= LIM.groupsPerUser) return fail(400, 'You are in too many groups.');
      var ico = ICONS.indexOf(p.ico) > -1 ? p.ico : 'plane', seen = {}, me = userEmail(s, u), emails = [];
      var raw = Array.isArray(p.emails) ? p.emails : [];
      for (var i = 0; i < raw.length && emails.length < LIM.pendingInvites; i++) { var em = normEmail(raw[i]); if (!validEmail(em)) return fail(400, 'One of the emails is not valid.'); if (em === me || seen[em]) continue; seen[em] = 1; emails.push(em); }
      var g = { id: 'g' + (s.nextId++), name: name, ico: ico, host: u, members: [u], invites: emails.map(function (em) { return { email: em, status: 'pending', by: u }; }), expenses: [], payments: [], created: env.now };
      s.groups.push(g); return ok({ gid: g.id });
    },
    addExpense: function (s, u, p, env) {
      var g = G(s, p.gid); if (!g || !isMember(g, u)) return fail(404, 'Group not found.');
      var title = clean(p.title, 60); if (!title) return fail(400, 'Give the expense a title.');
      if (!isInt(p.amt, 1, MAX_AMT)) return fail(400, 'Enter a valid amount.');
      if (g.expenses.length >= LIM.expenses) return fail(400, 'This group is full. Wipe the month first.');
      if (!isMember(g, p.payer)) return fail(400, 'The payer must be in the group.');
      var mode = MODES.indexOf(p.mode) > -1 ? p.mode : 'equal', err = checkShares(p.amt, p.sh, mode, g); if (err) return fail(400, err);
      var receipt = ''; if (p.receipt) { if (typeof p.receipt !== 'string' || p.receipt.length > LIM.receipt || !IMG_RE.test(p.receipt)) return fail(400, 'Receipt photo is not valid.'); receipt = p.receipt; }
      var sh = {}; Object.keys(p.sh).forEach(function (k) { sh[k] = p.sh[k]; });
      var e = { id: s.nextId++, title: title, cat: CATS.indexOf(p.cat) > -1 ? p.cat : 'other', amt: p.amt, payer: p.payer, sh: sh, mode: mode, raw: cleanRaw(mode, p.raw, g), ts: env.now, by: u, receipt: receipt || null };
      g.expenses.push(e); return ok({ id: e.id });
    },
    deleteExpense: function (s, u, p) {
      var g = G(s, p.gid); if (!g || !isMember(g, u)) return fail(404, 'Group not found.');
      var i = -1; for (var k = 0; k < g.expenses.length; k++) if (g.expenses[k].id === p.id) i = k;
      if (i < 0) return fail(404, 'Expense not found.');
      var e = g.expenses[i], owner = e.by || e.payer;
      if (g.host !== u && owner !== u) return fail(403, 'Only the host or the person who added it can delete this.');
      g.expenses.splice(i, 1); return ok();
    },
    addPayment: function (s, u, p, env) {
      var g = G(s, p.gid); if (!g || !isMember(g, u)) return fail(404, 'Group not found.');
      if (!isMember(g, p.from) || !isMember(g, p.to) || p.from === p.to) return fail(400, 'Both people must be in the group.');
      if (u !== p.from && u !== p.to) return fail(403, 'You can only record payments you are part of.');
      if (!isInt(p.amt, 1, MAX_AMT)) return fail(400, 'Enter a valid amount.');
      var method = p.method === 'Cash' ? 'Cash' : 'UPI', proof = typeof p.proof === 'string' && /^[a-f0-9]{24}$/.test(p.proof) ? p.proof : '';
      /* paying by UPI must come with a screenshot of the payment (cash and "I received it" need none) */
      if (env.requireProof && method === 'UPI' && u === p.from && !proof) return fail(400, 'Attach a screenshot of the payment first.');
      var pay = { id: s.nextId++, from: p.from, to: p.to, amt: p.amt, method: method, ts: env.now, by: u };
      if (proof && u === p.from && method === 'UPI') pay.proof = proof;
      if (p.status === 'sent') pay.status = 'sent'; g.payments.push(pay); return ok({ id: pay.id });
    },
    undoPayment: function (s, u, p) {
      var g = G(s, p.gid); if (!g || !isMember(g, u)) return fail(404, 'Group not found.');
      for (var i = 0; i < g.payments.length; i++) if (g.payments[i].id === p.id) {
        var x = g.payments[i]; if (x.by !== u) return fail(403, 'Only the person who recorded this payment can undo it.');
        g.payments.splice(i, 1); return ok({ proof: x.proof || '' });
      }
      return fail(404, 'That payment is already gone.');
    },
    /* the host puts "who owes the most" on every member's screen the next time they open the app */
    announceDebt: function (s, u, p, env) {
      var g = G(s, p.gid); if (!g || !isMember(g, u)) return fail(404, 'Group not found.');
      if (g.host !== u) return fail(403, 'Only the host can do this.');
      var t = topDebt(g); if (!t) return fail(409, 'Nobody owes anyone anything right now.');
      g.spot = { id: s.nextId++, by: u, ts: env.now, debtor: t.debtor, creditor: t.creditor, amt: t.amt, react: {}, seen: {} }; g.spot.seen[u] = env.now;      // the host wrote it, so it is not shown to them as news
      return ok({ id: g.spot.id });
    },
    clearSpot: function (s, u, p) {
      var g = G(s, p.gid); if (!g || !isMember(g, u)) return fail(404, 'Group not found.');
      if (g.host !== u) return fail(403, 'Only the host can do this.'); g.spot = null; return ok();
    },
    reactSpot: function (s, u, p) {
      var g = G(s, p.gid); if (!g || !isMember(g, u)) return fail(404, 'Group not found.');
      if (!g.spot || g.spot.id !== p.id) return fail(404, 'That announcement is gone.');
      if (EMOJIS.indexOf(p.emoji) < 0) return fail(400, 'Pick one of the reactions.');
      if (g.spot.react[u] === p.emoji) delete g.spot.react[u]; else g.spot.react[u] = p.emoji;       // one reaction each, tap again to take it back
      return ok();
    },
    seenSpot: function (s, u, p, env) {
      var g = G(s, p.gid); if (!g || !isMember(g, u)) return fail(404, 'Group not found.');
      if (g.spot && g.spot.id === p.id) g.spot.seen[u] = env.now; return ok();
    },
    invite: function (s, u, p) {
      var g = G(s, p.gid); if (!g || !isMember(g, u)) return fail(404, 'Group not found.');
      if (g.host !== u) return fail(403, 'Only the host can add people.');
      var em = normEmail(p.email); if (!validEmail(em)) return fail(400, 'That email address looks wrong.');
      var pid = personByEmail(s, em); if (pid && isMember(g, pid)) return fail(409, 'Already in this group.');
      if (g.invites.some(function (i) { return i.email === em && i.status === 'pending'; })) return fail(409, 'Already invited.');
      if (g.invites.filter(function (i) { return i.status === 'pending'; }).length >= LIM.pendingInvites) return fail(400, 'Too many pending invites.');
      if (g.members.length >= LIM.members) return fail(400, 'This group is full.');
      g.invites.push({ email: em, status: 'pending', by: u }); return ok({ email: em });
    },
    cancelInvite: function (s, u, p) {
      var g = G(s, p.gid); if (!g || !isMember(g, u)) return fail(404, 'Group not found.');
      if (g.host !== u) return fail(403, 'Only the host can cancel invites.');
      var em = normEmail(p.email), n = g.invites.length; g.invites = g.invites.filter(function (i) { return i.email !== em; });
      return g.invites.length === n ? fail(404, 'No such invite.') : ok();
    },
    acceptInvite: function (s, u, p) { return respond(s, u, p, true); },
    declineInvite: function (s, u, p) { return respond(s, u, p, false); },
    removeMember: function (s, u, p) {
      var g = G(s, p.gid); if (!g || !isMember(g, u)) return fail(404, 'Group not found.');
      if (g.host !== u) return fail(403, 'Only the host can remove people.');
      if (p.member === g.host) return fail(400, 'The host cannot be removed.');
      if (!isMember(g, p.member)) return fail(404, 'Not a member.');
      if (nets(g)[p.member] !== 0) return fail(409, 'Settle up with them before removing them.');
      g.members = g.members.filter(function (m) { return m !== p.member; }); return ok();
    },
    leaveGroup: function (s, u, p) {
      var g = G(s, p.gid); if (!g || !isMember(g, u)) return fail(404, 'Group not found.');
      if (g.host === u) return fail(400, 'The host cannot leave. Delete the group instead.');
      if (nets(g)[u] !== 0) return fail(409, 'Settle up before leaving.');
      g.members = g.members.filter(function (m) { return m !== u; }); return ok();
    },
    wipe: function (s, u, p, env) {
      var g = G(s, p.gid); if (!g || !isMember(g, u)) return fail(404, 'Group not found.');
      if (g.host !== u) return fail(403, 'Only the host can wipe the month.');
      var carry = p.mode === 'forgive' ? [] : plan(nets(g));
      g.expenses = []; g.payments = [];
      carry.forEach(function (t) { var raw = {}; raw[t.from] = String(t.amt / 100); var sh = {}; sh[t.from] = t.amt;
        g.expenses.push({ id: s.nextId++, title: 'Carried over', cat: 'other', amt: t.amt, payer: t.to, sh: sh, mode: 'exact', raw: raw, ts: env.now, by: u, receipt: null }); });
      return ok({ carried: carry.length });
    },
    deleteGroup: function (s, u, p) {
      var g = G(s, p.gid); if (!g || !isMember(g, u)) return fail(404, 'Group not found.');
      if (g.host !== u) return fail(403, 'Only the host can delete the group.');
      s.groups = s.groups.filter(function (x) { return x !== g; }); return ok();
    },
    personalAdd: function (s, u, p, env) {
      var w = wallet(s, u); if (w.expenses.length >= LIM.personal) return fail(400, 'Your wallet is full.');
      var title = clean(p.title, 60); if (!title) return fail(400, 'Give the expense a title.'); if (!isInt(p.amt, 1, MAX_AMT)) return fail(400, 'Enter a valid amount.');
      var receipt = ''; if (p.receipt) { if (typeof p.receipt !== 'string' || p.receipt.length > LIM.receipt || !IMG_RE.test(p.receipt)) return fail(400, 'Receipt photo is not valid.'); receipt = p.receipt; }
      var when = parseWhen(p, env); if (!when.ok) return when;
      var e = { id: s.nextId++, title: title, cat: CATS.indexOf(p.cat) > -1 ? p.cat : 'other', amt: p.amt, ts: when.ts, receipt: receipt || null };
      if (METHODS.indexOf(p.method) > -1) e.method = p.method; w.expenses.push(e); return ok({ id: e.id });
    },
    personalUpdate: function (s, u, p, env) {                 // fix a title, amount, category, payment mode or date
      var w = wallet(s, u), e = w.expenses.filter(function (x) { return x.id === p.id; })[0]; if (!e) return fail(404, 'Not found.');
      var title = clean(p.title, 60); if (!title) return fail(400, 'Give the expense a title.'); if (!isInt(p.amt, 1, MAX_AMT)) return fail(400, 'Enter a valid amount.');
      var when = parseWhen(p, env); if (!when.ok) return when;
      e.title = title; e.amt = p.amt; e.cat = CATS.indexOf(p.cat) > -1 ? p.cat : e.cat; e.ts = p.ts === undefined || p.ts === null ? e.ts : when.ts;
      if (METHODS.indexOf(p.method) > -1) e.method = p.method; else delete e.method; return ok();
    },
    personalDelete: function (s, u, p) { var w = wallet(s, u), n = w.expenses.length; w.expenses = w.expenses.filter(function (e) { return e.id !== p.id; }); return w.expenses.length === n ? fail(404, 'Not found.') : ok(); },
    recurringAdd: function (s, u, p, env) {
      var w = wallet(s, u); if (w.recurring.length >= LIM.recurring) return fail(400, 'You have too many recurring payments.');
      var r = parseSchedule(p); if (!r.ok) return r;
      var it = { id: s.nextId++, title: r.v.title, cat: r.v.cat, amt: r.v.amt, freq: r.v.freq, day: r.v.day, month: r.v.month, method: r.v.method, active: true, created: env.now, next: 0 };
      it.next = firstDue(it, env.now); w.recurring.push(it); tick(s, u, env.now); return ok({ id: it.id });
    },
    recurringUpdate: function (s, u, p, env) {                // price rises, renamed, moved: changes future charges only
      var w = wallet(s, u), it = w.recurring.filter(function (x) { return x.id === p.id; })[0]; if (!it) return fail(404, 'Not found.');
      var r = parseSchedule(p); if (!r.ok) return r; var moved = it.freq !== r.v.freq || it.day !== r.v.day || it.month !== r.v.month;
      it.title = r.v.title; it.cat = r.v.cat; it.amt = r.v.amt; it.freq = r.v.freq; it.day = r.v.day; it.month = r.v.month; it.method = r.v.method;
      if (moved) it.next = firstDue(it, env.now); tick(s, u, env.now); return ok();
    },
    recurringToggle: function (s, u, p, env) {                // pause keeps the schedule; resuming never back-charges the paused months
      var w = wallet(s, u), it = w.recurring.filter(function (x) { return x.id === p.id; })[0]; if (!it) return fail(404, 'Not found.');
      it.active = !it.active; if (it.active) { it.next = firstDue(it, env.now); tick(s, u, env.now); } return ok({ active: it.active });
    },
    recurringDelete: function (s, u, p) {                     // past charges stay in history
      var w = wallet(s, u), n = w.recurring.length; w.recurring = w.recurring.filter(function (x) { return x.id !== p.id; }); return w.recurring.length === n ? fail(404, 'Not found.') : ok();
    },
    personalBudget: function (s, u, p) { if (!isInt(p.budget, 100, MAX_AMT)) return fail(400, 'Enter a budget between ₹1 and ₹10,00,00,000.'); wallet(s, u).budget = p.budget; return ok(); },
    setName: function (s, u, p) {
      var n = clean(p.name, 40); if (!n) return fail(400, 'Enter your name.');
      s.people[u].n = n; s.people[u].nameEdited = true; return ok();
    },
    setUpi: function (s, u, p) {
      var v = typeof p.upi === 'string' ? p.upi.trim() : ''; if (v && !UPI_RE.test(v)) return fail(400, 'That UPI ID looks wrong. Example: name@okhdfc');
      s.people[u].upi = v; return ok();
    }
  };
  function respond(s, u, p, accept) {
    var g = G(s, p.gid); if (!g) return fail(404, 'Invitation not found.');
    var em = userEmail(s, u), iv = null; for (var i = 0; i < g.invites.length; i++) if (g.invites[i].email === em && g.invites[i].status === 'pending') iv = g.invites[i];
    if (!iv) return fail(404, 'Invitation not found.');
    if (accept && g.members.length >= LIM.members) return fail(400, 'This group is full.');
    g.invites = g.invites.filter(function (x) { return x !== iv; });
    if (accept && !isMember(g, u)) g.members.push(u);
    return ok({ gid: g.id });
  }

  function applyOp(state, user, op, payload, env) {
    env = env || {}; env.now = env.now || Date.now();
    if (!state.people[user]) return fail(401, 'Not signed in.');
    if (typeof op !== 'string' || !Object.prototype.hasOwnProperty.call(OPS, op)) return fail(400, 'Unknown action.');
    if (!isObj(payload)) payload = {};
    try { tick(state, user, env.now); return OPS[op](state, user, payload, env); } catch (e) { return fail(500, 'Something went wrong.'); }
  }

  /* ---------- what a signed-in user is allowed to see ---------- */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  /* what b owes a, counting only expenses and payments between the two of them (negative = a owes b) */
  function pairNet(g, a, b) {
    var n = 0;
    g.expenses.forEach(function (e) { if (e.payer === a && e.sh[b]) n += e.sh[b]; else if (e.payer === b && e.sh[a]) n -= e.sh[a]; });
    g.payments.forEach(function (p) { if (p.from === b && p.to === a) n -= p.amt; else if (p.from === a && p.to === b) n += p.amt; });
    return n;
  }
  function pairCounts(g, a, b) {
    var l = 0, p = 0;
    g.expenses.forEach(function (e) { if ((e.payer === a && e.sh[b]) || (e.payer === b && e.sh[a])) l++; });
    g.payments.forEach(function (x) { if ((x.from === a && x.to === b) || (x.from === b && x.to === a)) p++; });
    return { lines: l, pays: p };
  }
  /* "1706" -> "₹1***": only the size is shown, not the amount */
  function maskAmt(paise) { var r = Math.floor(Math.abs(paise) / 100), s = String(r); if (!r) return '₹0'; return '₹' + s.charAt(0) + new Array(s.length).join('*'); }
  var EMOJIS = ['👍', '😂', '🙏', '😮', '😢', '🔥', '👏', '💸'];
  /* who owes someone the most right now (largest single amount between two people) */
  function topDebt(g) {
    var best = null;
    for (var i = 0; i < g.members.length; i++) for (var j = i + 1; j < g.members.length; j++) {
      var a = g.members[i], b = g.members[j], v = pairNet(g, a, b);
      if (v !== 0) { var amt = Math.abs(v), debtor = v > 0 ? b : a, creditor = v > 0 ? a : b; if (!best || amt > best.amt) best = { debtor: debtor, creditor: creditor, amt: amt }; }
    }
    return best;
  }
  /* what one member may see of a group: everything about bills they are in (the host sees all); for other bills only that they exist, who and a masked size */
  function visibleParts(g, user, aged, now) {
    var full = g.host === user, ex = aged(g.expenses), pay = aged(g.payments), pairs = [], spot = null;
    if (!full) {
      ex = ex.map(function (e) { if (e.payer === user || (e.sh && user in e.sh)) return e; return { id: e.id, title: e.title, cat: e.cat, ts: e.ts, ago: e.ago, payer: e.payer, restricted: true, mask: maskAmt(e.amt), amt: 0, sh: {}, people: Object.keys(e.sh).length, mode: 'equal', raw: null, receipt: null }; });
      pay = pay.map(function (x) { if (x.from === user || x.to === user) return x; return { id: x.id, from: x.from, to: x.to, ts: x.ts, ago: x.ago, restricted: true, mask: maskAmt(x.amt), amt: 0, method: x.method }; });
      for (var i = 0; i < g.members.length; i++) for (var j = i + 1; j < g.members.length; j++) {
        var a = g.members[i], b = g.members[j]; if (a === user || b === user) continue;
        var c = pairCounts(g, a, b); if (!c.lines && !c.pays) continue; var v = pairNet(g, a, b);
        pairs.push({ a: a, b: b, mask: maskAmt(v), dir: v > 0 ? 'a' : v < 0 ? 'b' : '0', lines: c.lines, pays: c.pays });
      }
    }
    if (g.spot) {
      var owed = Math.max(0, pairNet(g, g.spot.creditor, g.spot.debtor)), r = {}; for (var k in g.spot.react) r[k] = g.spot.react[k];
      spot = { id: g.spot.id, by: g.spot.by, ts: g.spot.ts, ago: Math.max(0, Math.floor((now - g.spot.ts) / DAY)), debtor: g.spot.debtor, creditor: g.spot.creditor, amt: g.spot.amt, now: owed, react: r, seenByMe: !!g.spot.seen[user] };
      if (full) spot.seenCount = Object.keys(g.spot.seen).filter(function (id) { return id !== g.host; }).length;
    }
    return { expenses: ex, payments: pay, pairs: pairs, spot: spot };
  }
  function viewFor(state, user, now) {
    now = now || Date.now();
    var mine = state.groups.filter(function (g) { return isMember(g, user); }), email = userEmail(state, user), seen = {}, groups = [], stubs = [];
    seen[user] = 1;
    function aged(list) { var out = new Array(list.length); for (var i = 0; i < list.length; i++) { var o = list[i], c = {}; for (var k in o) c[k] = o[k]; c.ago = Math.max(0, Math.floor((now - (o.ts || now)) / DAY)); out[i] = c; } return out; }
    mine.forEach(function (g) {
      g.members.forEach(function (m) { seen[m] = 1; });
      var vis = visibleParts(g, user, aged, now);
      groups.push({ id: g.id, name: g.name, ico: g.ico, host: g.host, created: g.created, members: g.members.slice(),
        invites: g.invites.map(function (i) { return g.host === user ? { email: i.email, status: i.status, by: i.by } : { email: i.email, status: i.status }; }),
        expenses: vis.expenses, payments: vis.payments, nets: nets(g), pairs: vis.pairs, spot: vis.spot, full: g.host === user });
    });
    state.groups.forEach(function (g) { if (isMember(g, user)) return; g.invites.forEach(function (i) { if (i.email === email && i.status === 'pending') { seen[g.host] = 1; stubs.push({ gid: g.id, name: g.name, ico: g.ico, host: g.host, members: g.members.length }); } }); });
    var people = {}; Object.keys(seen).forEach(function (id) { var p = state.people[id]; if (p) people[id] = { n: p.n, email: p.email, c: p.c, upi: p.upi || '', picture: p.picture || '' }; });
    var w = wallet(state, user), personal = { budget: w.budget, expenses: aged(w.expenses), recurring: w.recurring.map(function (r) { var c = {}; for (var k in r) c[k] = r[k]; return c; }) };
    return { me: user, people: people, groups: groups, invitesForMe: stubs, personal: personal, serverTime: now };
  }
  function coMembers(state, user) {                  // everyone who shares a group with user (they should hear about profile changes)
    var ids = [user]; state.groups.forEach(function (g) { if (isMember(g, user)) g.members.forEach(function (m) { if (ids.indexOf(m) < 0) ids.push(m); }); }); return ids;
  }
  function audience(state, g) {                      // who should hear about a change to group g
    var ids = g.members.slice(); g.invites.forEach(function (i) { var p = personByEmail(state, i.email); if (p && ids.indexOf(p) < 0) ids.push(p); }); return ids;
  }

  return { DAY: DAY, MAX_AMT: MAX_AMT, CATS: CATS, ICONS: ICONS, MODES: MODES, EMAIL_RE: EMAIL_RE, UPI_RE: UPI_RE, LIM: LIM, eq: eq, nets: nets, plan: plan, newState: newState, G: G,
    personByEmail: personByEmail, pairNet: pairNet, pairCounts: pairCounts, maskAmt: maskAmt, topDebt: topDebt, EMOJIS: EMOJIS, ensurePerson: ensurePerson, wallet: wallet, applyOp: applyOp, tick: tick, METHODS: METHODS, analyzeMonth: analyzeMonth, pendingThisMonth: pendingThisMonth, forecastMonth: forecastMonth, weekdayPattern: weekdayPattern, underStreak: underStreak, parseQuick: parseQuick, firstDue: firstDue, monthlyEquivalent: monthly, FREQ: FREQ, viewFor: viewFor, audience: audience, coMembers: coMembers, normEmail: normEmail, validEmail: validEmail, clean: clean };
});
