/* Hisaab app: views, routing and actions. */
(function (root) {
  'use strict';
  var C = root.Core, S = root.Store, U = root.UI, EF = root.ExpenseForm, esc = U.esc;
  var $ = U.$, $$ = U.$$;

  var ui = { tab: 'expenses', search: '', cat: '', member: '' };
  var TABS = [['expenses', 'Expenses'], ['balances', 'Balances'], ['settle', 'Settle up'], ['insights', 'Insights'], ['members', 'People']];
  var EMOJIS = ['👥', '🏠', '✈️', '🏖️', '🍻', '🏕️', '🚗', '🎓', '💼', '❤️', '🎉', '🛒'];

  /* ---------- small helpers ---------- */
  function st() { return S.getState(); }
  function app() { return $('#app'); }
  function money(g, n, o) { return C.formatMoney(n, g.currency, o); }
  function me(g) {
    var id = st().me[g.id];
    return g.members.some(function (m) { return m.id === id; }) ? id : (g.members[0] ? g.members[0].id : '');
  }
  function liveExp(g) { return C.liveExpenses(g); }
  function touchSave(g) { if (g) S.touch(g); S.commit(); }

  function route() {
    var h = location.hash || '';
    var m = h.match(/^#\/g\/([^/]+)(?:\/(\w+))?/);
    if (m) {
      var g = S.group(decodeURIComponent(m[1]));
      if (g) return { name: 'group', g: g };
    }
    return { name: 'home' };
  }
  /* The tab lives in the URL (#/g/<id>/<tab>) so links and the back button work. Read it only on navigation. */
  function tabFromHash() {
    var m = (location.hash || '').match(/^#\/g\/[^/]+\/(\w+)/);
    ui.tab = m && TABS.some(function (t) { return t[0] === m[1]; }) ? m[1] : 'expenses';
  }
  function setTab(tab) {
    ui.tab = tab;
    var r = route();
    if (r.g) {
      history.replaceState(null, '', '#/g/' + encodeURIComponent(r.g.id) + '/' + tab);
      var status = $('#route-status');
      if (status) status.textContent = r.g.name + ', ' + (TABS.filter(function (t) { return t[0] === tab; })[0] || TABS[0])[1];
    }
  }
  function go(hash) {
    if (location.hash === hash) render(); else location.hash = hash;
  }

  function applyTheme() {
    var t = st().settings.theme;
    document.documentElement.setAttribute('data-theme', t === 'light' || t === 'dark' ? t : 'system');
  }
  function getA11yPrefs() {
    try { return JSON.parse(localStorage.getItem('hisaab.a11y.v1') || '{}') || {}; }
    catch (e) { return {}; }
  }
  function saveA11yPref(key, value) {
    var prefs = getA11yPrefs();
    prefs[key] = value;
    try { localStorage.setItem('hisaab.a11y.v1', JSON.stringify(prefs)); } catch (e) { /* private browsing */ }
    applyA11y();
  }
  function applyA11y() {
    var prefs = getA11yPrefs();
    var el = document.documentElement;
    el.setAttribute('data-large-text', String(!!prefs.largeText));
    el.setAttribute('data-high-contrast', String(!!prefs.highContrast));
    var systemReduce = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var reduce = typeof prefs.reduceMotion === 'boolean' ? prefs.reduceMotion : systemReduce;
    el.setAttribute('data-reduce-motion', String(reduce));
  }

  function effectiveDark() {
    var t = st().settings.theme;
    if (t === 'dark') return true;
    if (t === 'light') return false;
    return root.matchMedia && root.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  /* ---------- HOME ---------- */
  function homeHtml() {
    var groups = st().groups;
    var h = '<section class="hero"><h1>Split it. Settle it. Start fresh.</h1><p>Track shared expenses with friends, pay each other over UPI, and wipe the slate clean every month. Everything stays on your device.</p></section>';
    if (!groups.length) {
      h += '<div class="card empty"><div class="big" aria-hidden="true">🧾</div><h2>Your ledger is empty</h2>' +
        '<p>Create a group for your flat, a trip or a dinner crew. Add what everyone paid and Hisaab works out who owes whom.</p>' +
        '<div class="stack-sm center"><button class="btn btn-primary" data-action="new-group">' + U.ICON.plus + ' Create a group</button><button class="btn btn-ghost" data-action="load-demo">Or look around with a demo group</button></div>' +
        '<div class="features">' +
        '<div class="feature"><b>Every way to split</b>Equal, exact, percent, shares, or item by item.</div>' +
        '<div class="feature"><b>Settle over UPI</b>Opens your UPI app with the amount filled in.</div>' +
        '<div class="feature"><b>Monthly clean slate</b>Once everyone is square, wipe the month in one tap.</div>' +
        '<div class="feature"><b>Private by design</b>No account, no server, no tracking.</div></div></div>';
    } else {
      h += '<div class="row between wrap mb12"><h2>Your groups</h2><button class="btn btn-primary btn-sm" data-action="new-group">' + U.ICON.plus + ' New group</button></div><div class="group-grid">';
      groups.forEach(function (g) {
        var net = C.computeNet(g)[me(g)] || 0;
        var settled = C.isSettled(g);
        var ended = C.monthEnded(g);
        var status = settled && liveExp(g).length ? '<span class="pill ok">Settled ✓</span>' : (ended ? '<span class="pill warn">Month ended</span>' : '<span class="pill accent">' + esc(C.monthLabel(g.cycleKey)) + '</span>');
        var line = net > 0 ? '<span class="pos">You’re owed ' + esc(money(g, net)) + '</span>' : net < 0 ? '<span class="neg">You owe ' + esc(money(g, -net)) + '</span>' : '<span class="muted">You’re all square</span>';
        h += '<button class="group-card" data-action="open-group" data-id="' + esc(g.id) + '"><div class="row between"><span class="emoji" aria-hidden="true">' + esc(g.emoji) + '</span>' + status + '</div>' +
          '<div><h3>' + esc(g.name) + '</h3><div class="muted small">' + g.members.length + ' people · ' + liveExp(g).length + ' expenses · ' + esc(money(g, C.groupTotal(g), { compact: true })) + '</div></div>' +
          '<div class="small">' + line + '</div></button>';
      });
      h += '</div>';
    }
    h += '<p class="footer">Hisaab keeps everything in this browser. Back up from Settings.</p>';
    return h;
  }

  /* ---------- GROUP ---------- */
  function cycleHtml(g) {
    var out = C.outstanding(g);
    var settled = out.length === 0;
    var total = C.groupTotal(g);
    var owedLeft = out.reduce(function (a, t) { return a + t.amount; }, 0);
    var paidSoFar = C.liveSettlements(g, 'confirmed').reduce(function (a, s) { return a + s.amount; }, 0);
    var pct = settled ? 100 : Math.round((paidSoFar / Math.max(1, paidSoFar + owedLeft)) * 100);
    var ended = C.monthEnded(g);
    var has = liveExp(g).length || (g.carry || []).length || C.liveSettlements(g).length;
    var cls = settled && has ? 'cycle settled' : (ended ? 'cycle ended' : 'cycle');
    var title, sub;
    if (settled && has) { title = 'Everyone is square ✓'; sub = 'All payments for ' + esc(C.monthLabel(g.cycleKey)) + ' are confirmed. Wipe the month to start fresh.'; }
    else if (!has) { title = esc(C.monthLabel(g.cycleKey)); sub = 'A fresh cycle. Add the first expense to get going.'; }
    else if (ended) { title = esc(C.monthLabel(g.cycleKey)) + ' has ended'; sub = esc(money(g, owedLeft)) + ' still to settle. Settle up, then wipe the month.'; }
    else { title = esc(C.monthLabel(g.cycleKey)); sub = esc(money(g, owedLeft)) + ' still to settle across ' + out.length + ' payment' + (out.length === 1 ? '' : 's') + '.'; }
    var carry = (g.carry || []).length ? '<div class="notice info small">Includes balances carried over from the previous month.</div>' : '';
    return '<section class="' + cls + '" aria-label="Monthly cycle"><div class="cycle-top"><div><h2>' + title + '</h2><div class="muted small">' + sub + '</div></div>' +
      (has ? '<button class="btn ' + (settled || ended ? 'btn-saffron' : '') + ' btn-sm" data-action="wipe">' + (settled ? 'Close month &amp; wipe' : 'Wipe month…') + '</button>' : '') + '</div>' +
      (has ? '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="Settled so far"><i data-w="' + pct + '"></i></div>' : '') + carry +
      '<div class="stat-row"><div class="stat"><div class="k">Spent this month</div><div class="v num">' + esc(money(g, total, { compact: true })) + '</div></div>' +
      '<div class="stat"><div class="k">Still to settle</div><div class="v num">' + esc(money(g, owedLeft, { compact: true })) + '</div></div></div></section>';
  }

  function groupHtml(g) {
    var h = '<button class="back" data-action="home">' + U.ICON.back + ' All groups</button>' +
      '<div class="group-head"><span class="emoji" aria-hidden="true">' + esc(g.emoji) + '</span><div class="grow"><h1>' + esc(g.name) + '</h1>' +
      '<div class="small muted row wrap"><span>You are</span><select class="select compact" id="me-select" aria-label="Who are you in this group">' +
      g.members.map(function (m) { return '<option value="' + esc(m.id) + '"' + (m.id === me(g) ? ' selected' : '') + '>' + esc(m.name) + '</option>'; }).join('') + '</select></div></div>' +
      '<button class="icon-btn" data-action="group-menu" aria-label="Group options"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/></svg></button></div>';
    var undo = S.getUndo(g.id);
    if (undo) h += '<div class="notice info row between wrap mb12"><span>Last month was wiped. You can restore it until ' + esc(new Date(undo.expires).toLocaleDateString()) + '.</span><button class="btn btn-sm" data-action="undo-wipe">Restore last month</button></div>';
    h += '<div id="cycle">' + cycleHtml(g) + '</div>';
    h += '<div class="tabs" role="tablist" aria-label="Group sections">' + TABS.map(function (t) {
      var count = t[0] === 'expenses' ? '<span class="count">' + liveExp(g).length + '</span>' : (t[0] === 'settle' && C.liveSettlements(g, 'pending').length ? '<span class="count">' + C.liveSettlements(g, 'pending').length + '</span>' : '');
      return '<button class="tab" role="tab" id="tab-' + t[0] + '" aria-selected="' + (ui.tab === t[0]) + '" tabindex="' + (ui.tab === t[0] ? '0' : '-1') + '" data-action="tab" data-tab="' + t[0] + '">' + t[1] + count + '</button>';
    }).join('') + '</div>';
    h += '<div id="tab-body" role="tabpanel" aria-labelledby="tab-' + ui.tab + '">' + tabHtml(g) + '</div>';
    h += '<button class="fab" data-action="add-expense" aria-label="Add expense">' + U.ICON.plus + '<span>Add expense</span></button>';
    return h;
  }

  function tabHtml(g) {
    if (ui.tab === 'balances') return balancesHtml(g);
    if (ui.tab === 'settle') return settleHtml(g);
    if (ui.tab === 'insights') return insightsHtml(g);
    if (ui.tab === 'members') return membersHtml(g);
    return expensesTabHtml(g);
  }

  /* ----- expenses ----- */
  function expensesTabHtml(g) {
    var h = '<div class="toolbar"><input class="input search" id="exp-search" type="search" placeholder="Search expenses, people, amounts…" aria-label="Search expenses" value="' + esc(ui.search) + '">' +
      '<select class="select auto" id="exp-cat" aria-label="Filter by category"><option value="">All categories</option>' +
      C.CATEGORIES.map(function (c) { return '<option value="' + c.id + '"' + (ui.cat === c.id ? ' selected' : '') + '>' + c.icon + ' ' + esc(c.label) + '</option>'; }).join('') + '</select>' +
      '<select class="select auto" id="exp-mem" aria-label="Filter by person"><option value="">Everyone</option>' +
      g.members.map(function (m) { return '<option value="' + esc(m.id) + '"' + (ui.member === m.id ? ' selected' : '') + '>' + esc(m.name) + '</option>'; }).join('') + '</select></div>';
    h += '<div class="card" id="exp-list">' + expenseListHtml(g) + '</div>';
    return h;
  }

  function filteredExpenses(g) {
    var q = ui.search.trim().toLowerCase();
    return liveExp(g).filter(function (e) {
      if (ui.cat && e.category !== ui.cat) return false;
      var sh = C.expenseShares(e, g.currency);
      if (ui.member && !(sh.paid[ui.member] || sh.owed[ui.member])) return false;
      if (!q) return true;
      var hay = [e.desc, e.note, U.catOf(e.category).label, e.date, C.toDecimal(sh.total, g.currency), C.toDecimal(e.amount, e.currency)]
        .concat(Object.keys(sh.paid).map(function (id) { return U.name(g, id); }))
        .concat((e.split.items || []).map(function (i) { return i.name; }))
        .concat((e.comments || []).map(function (c) { return c.text; })).join(' ').toLowerCase();
      return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
    }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.createdAt - a.createdAt); });
  }

  function expenseListHtml(g) {
    var list = filteredExpenses(g);
    var total = liveExp(g).length;
    if (!total) {
      return '<div class="empty"><div class="big" aria-hidden="true">🧾</div><h2>No expenses yet</h2><p>Add the first one. Tap the button below, or scan a receipt to split it item by item.</p></div>';
    }
    if (!list.length) return '<div class="empty"><h2>Nothing matches</h2><p>Try a different word or clear the filters.</p><button class="btn btn-sm" data-action="clear-filters">Clear filters</button></div>';
    var mine = me(g), h = '<ul class="list">', day = '';
    list.forEach(function (e) {
      if (e.date !== day) { day = e.date; h += '<li class="date-sep" role="presentation">' + esc(U.fmtDay(e.date)) + '</li>'; }
      var sh = C.expenseShares(e, g.currency);
      var cat = U.catOf(e.category);
      var payers = Object.keys(sh.paid).map(function (id) { return id === mine ? 'You' : U.name(g, id); }).join(' + ');
      var delta = (sh.paid[mine] || 0) - (sh.owed[mine] || 0);
      var involved = (sh.paid[mine] || sh.owed[mine]);
      var right = !involved ? '<span class="muted small">not involved</span>' : delta > 0 ? '<div class="pos small">you lent</div><div class="pos amt num">' + esc(money(g, delta)) + '</div>' : delta < 0 ? '<div class="neg small">you borrowed</div><div class="neg amt num">' + esc(money(g, -delta)) + '</div>' : '<span class="muted small">settled</span>';
      var foreign = e.currency !== g.currency ? ' · ' + esc(C.formatMoney(e.amount, e.currency)) : '';
      h += '<li><button class="li" data-action="open-expense" data-id="' + esc(e.id) + '"><span class="cat" aria-hidden="true">' + cat.icon + '</span>' +
        '<span class="grow"><b>' + esc(e.desc) + '</b><div class="muted small">' + esc(payers) + ' paid ' + esc(money(g, sh.total)) + foreign + (e.comments && e.comments.length ? ' · 💬 ' + e.comments.length : '') + (e.hasReceipt ? ' · 🧾' : '') + '</div></span>' +
        '<span class="amt">' + right + '</span></button></li>';
    });
    return h + '</ul>';
  }

  /* ----- balances ----- */
  function balancesHtml(g) {
    var net = C.computeNet(g);
    var maxAbs = Math.max.apply(null, g.members.map(function (m) { return Math.abs(net[m.id] || 0); }).concat([1]));
    var mine = me(g);
    var h = '<div class="card"><div class="card-head"><h3>Who is ahead, who is behind</h3></div>';
    h += g.members.map(function (m) {
      var v = net[m.id] || 0;
      var w = Math.round((Math.abs(v) / maxAbs) * 100);
      return '<div class="bar-row"><div class="bar-label">' + esc(m.id === mine ? m.name + ' (you)' : m.name) + '</div>' +
        '<div class="bar-track" role="img" aria-label="' + esc(m.name + (v >= 0 ? ' is owed ' : ' owes ') + money(g, Math.abs(v))) + '"><div class="bar-fill ' + (v > 0 ? 'pos' : v < 0 ? 'neg' : '') + '" data-w="' + w + '"></div></div>' +
        '<div class="num tr w650 ' + (v > 0 ? 'pos' : v < 0 ? 'neg' : 'muted') + '">' + esc(v === 0 ? 'settled' : money(g, v, { sign: true })) + '</div></div>';
    }).join('') + '<div class="pad muted small">Green means they get money back. Red means they owe the group.</div></div>';
    var out = C.outstanding(g);
    h += '<div class="card mt14"><div class="card-head"><h3>To square up</h3><div class="row"><span class="small muted">Simplify debts</span><button class="btn btn-sm" data-action="toggle-simplify" aria-pressed="' + (g.simplify !== false) + '">' + (g.simplify !== false ? 'On' : 'Off') + '</button></div></div>';
    if (!out.length) h += '<div class="empty"><div class="big" aria-hidden="true">✨</div><h2>All square</h2><p>Nobody owes anybody anything right now.</p></div>';
    else h += '<ul class="list">' + out.map(function (t) {
      return '<li class="li">' + U.avatar(g, t.from) + '<span class="grow"><b>' + esc(U.name(g, t.from)) + '</b> pays <b>' + esc(U.name(g, t.to)) + '</b></span><span class="amt num">' + esc(money(g, t.amount)) + '</span></li>';
    }).join('') + '</ul><div class="pad"><button class="btn btn-primary btn-block" data-action="tab" data-tab="settle">Go to settle up</button></div>';
    return h + '</div>';
  }

  /* ----- settle ----- */
  function settleHtml(g) {
    var out = C.outstanding(g), mine = me(g);
    var pending = C.liveSettlements(g, 'pending'), done = C.liveSettlements(g, 'confirmed');
    var upiOk = g.currency === 'INR';
    var h = '';
    if (!upiOk) h += '<div class="notice info mb12">UPI is for rupee groups. For ' + esc(g.currency) + ' you can still record payments as they happen.</div>';
    h += '<div class="card"><div class="card-head"><h3>Payments to make</h3></div>';
    if (!out.length) h += '<div class="empty"><div class="big" aria-hidden="true">🎉</div><h2>Nothing left to pay</h2><p>' + (liveExp(g).length ? 'Everyone is square. You can wipe the month from the banner above.' : 'Add expenses and the payments to settle them will show up here.') + '</p></div>';
    else out.forEach(function (t) {
      var inflight = pending.filter(function (p) { return p.from === t.from && p.to === t.to; });
      h += '<div class="transfer' + (t.from === mine ? ' mine' : '') + '"><div class="who">' + U.avatar(g, t.from) + '<b>' + esc(U.name(g, t.from)) + (t.from === mine ? ' (you)' : '') + '</b><span class="arrow" aria-label="pays">→</span>' + U.avatar(g, t.to) + '<b>' + esc(U.name(g, t.to)) + (t.to === mine ? ' (you)' : '') + '</b></div>' +
        '<div class="amt num">' + esc(money(g, t.amount)) + '</div>' +
        (inflight.length ? '<div class="pill warn">' + inflight.length + ' payment awaiting confirmation below</div>' : '') +
        '<div class="row wrap">' + (upiOk ? '<button class="btn btn-primary btn-sm" data-action="pay-upi" data-from="' + esc(t.from) + '" data-to="' + esc(t.to) + '" data-amt="' + t.amount + '">Pay via UPI</button>' : '') +
        '<button class="btn btn-sm" data-action="mark-paid" data-from="' + esc(t.from) + '" data-to="' + esc(t.to) + '" data-amt="' + t.amount + '">I’ve paid</button>' +
        '<button class="btn btn-sm" data-action="mark-cash" data-from="' + esc(t.from) + '" data-to="' + esc(t.to) + '" data-amt="' + t.amount + '">Received in cash</button></div></div>';
    });
    h += '</div>';
    if (pending.length) {
      h += '<div class="card mt14"><div class="card-head"><h3>Waiting for the receiver to confirm</h3></div><ul class="list">' + pending.map(function (p) {
        return '<li class="li"><span class="grow"><b>' + esc(U.name(g, p.from)) + '</b> paid <b>' + esc(U.name(g, p.to)) + '</b> <span class="num">' + esc(money(g, p.amount)) + '</span><div class="muted small">' + esc(U.fmtDate(p.date)) + ' · ' + esc(p.method || 'payment') + '</div></span>' +
          '<button class="btn btn-primary btn-sm" data-action="confirm-settle" data-id="' + esc(p.id) + '">Got it</button><button class="btn btn-ghost btn-sm" data-action="reject-settle" data-id="' + esc(p.id) + '">Not received</button></li>';
      }).join('') + '</ul></div>';
    }
    if (done.length) {
      h += '<div class="card mt14"><div class="card-head"><h3>Settled this month</h3></div><ul class="list">' + done.slice().reverse().map(function (p) {
        return '<li class="li"><span class="grow"><b>' + esc(U.name(g, p.from)) + '</b> → <b>' + esc(U.name(g, p.to)) + '</b><div class="muted small">' + esc(U.fmtDate(p.date)) + ' · ' + esc(p.method || 'payment') + '</div></span><span class="amt num pos">' + esc(money(g, p.amount)) + '</span>' +
          '<button class="icon-btn" data-action="undo-settle" data-id="' + esc(p.id) + '" aria-label="Undo this payment">' + U.ICON.trash + '</button></li>';
      }).join('') + '</ul></div>';
    }
    return h;
  }

  /* ----- insights ----- */
  function donutSvg(slices, total, label) {
    var cx = 90, cy = 90, r = 78, ri = 50, ang = -Math.PI / 2, paths = '';
    if (slices.length === 1) {
      paths = '<circle cx="90" cy="90" r="64" class="fill' + slices[0].idx + '" fill-opacity="0"/><path class="fill' + slices[0].idx + '" fill-rule="evenodd" d="M90 12a78 78 0 1 1 0 156a78 78 0 1 1 0-156zM90 40a50 50 0 1 0 0 100a50 50 0 1 0 0-100z"/>';
    } else {
      slices.forEach(function (s) {
        var a2 = ang + (s.value / total) * Math.PI * 2;
        var large = a2 - ang > Math.PI ? 1 : 0;
        function pt(rad, a) { return (cx + rad * Math.cos(a)).toFixed(2) + ' ' + (cy + rad * Math.sin(a)).toFixed(2); }
        paths += '<path class="fill' + s.idx + '" d="M' + pt(r, ang) + 'A' + r + ' ' + r + ' 0 ' + large + ' 1 ' + pt(r, a2) + 'L' + pt(ri, a2) + 'A' + ri + ' ' + ri + ' 0 ' + large + ' 0 ' + pt(ri, ang) + 'Z"><title>' + esc(s.label) + '</title></path>';
        ang = a2;
      });
    }
    return '<svg class="donut" viewBox="0 0 180 180" role="img" aria-label="' + esc(label) + '">' + paths + '<text x="90" y="96" text-anchor="middle" font-size="17">' + esc(label.split('|')[0]) + '</text></svg>';
  }

  function insightsHtml(g) {
    var ex = liveExp(g);
    if (!ex.length) return '<div class="card empty"><div class="big" aria-hidden="true">📊</div><h2>Nothing to chart yet</h2><p>Insights appear once you add expenses.</p></div>';
    var total = C.groupTotal(g), cats = {}, perMember = {}, perDay = {};
    ex.forEach(function (e) {
      var sh = C.expenseShares(e, g.currency);
      cats[e.category] = (cats[e.category] || 0) + sh.total;
      Object.keys(sh.paid).forEach(function (m) { perMember[m] = perMember[m] || { paid: 0, owed: 0 }; perMember[m].paid += sh.paid[m]; });
      Object.keys(sh.owed).forEach(function (m) { perMember[m] = perMember[m] || { paid: 0, owed: 0 }; perMember[m].owed += sh.owed[m]; });
      perDay[e.date] = (perDay[e.date] || 0) + sh.total;
    });
    var slices = Object.keys(cats).map(function (k) { return { id: k, value: cats[k], label: U.catOf(k).label }; }).sort(function (a, b) { return b.value - a.value; });
    slices.forEach(function (s, i) { s.idx = i % 10; });
    var biggest = ex.slice().sort(function (a, b) { return C.expenseTotalG(b, g.currency) - C.expenseTotalG(a, g.currency); })[0];
    var days = Object.keys(perDay).sort();
    var h = '<div class="stat-row mb14"><div class="stat"><div class="k">Total spent</div><div class="v num">' + esc(money(g, total, { compact: true })) + '</div></div>' +
      '<div class="stat"><div class="k">Expenses</div><div class="v num">' + ex.length + '</div></div>' +
      '<div class="stat"><div class="k">Per person</div><div class="v num">' + esc(money(g, Math.round(total / g.members.length), { compact: true })) + '</div></div>' +
      '<div class="stat"><div class="k">Biggest</div><div class="v num">' + esc(money(g, C.expenseTotalG(biggest, g.currency), { compact: true })) + '</div><div class="muted tiny">' + esc(biggest.desc) + '</div></div></div>';
    h += '<div class="card"><div class="card-head"><h3>Where the money went</h3></div><div class="donut-wrap">' + donutSvg(slices, total, money(g, total, { compact: true }) + '| total') +
      '<div class="legend">' + slices.map(function (s) {
        return '<div class="legend-row"><span class="sw fill' + s.idx + '"></span><span>' + U.catOf(s.id).icon + ' ' + esc(s.label) + '</span><span class="num"><b>' + esc(money(g, s.value, { compact: true })) + '</b> <span class="muted">' + Math.round(s.value / total * 100) + '%</span></span></div>';
      }).join('') + '</div></div></div>';
    var maxM = Math.max.apply(null, Object.keys(perMember).map(function (k) { return Math.max(perMember[k].paid, perMember[k].owed); }).concat([1]));
    h += '<div class="card mt14"><div class="card-head"><h3>Paid vs. fair share</h3></div><div class="stack-sm py12">' + g.members.map(function (m) {
      var p = perMember[m.id] || { paid: 0, owed: 0 };
      return '<div class="bar-row"><div class="bar-label">' + esc(m.name) + '</div><div class="stack-sm"><div class="bar-track" role="img" aria-label="' + esc(m.name + ' paid ' + money(g, p.paid)) + '"><div class="bar-fill pos" data-w="' + Math.round(p.paid / maxM * 100) + '"></div></div>' +
        '<div class="bar-track" role="img" aria-label="' + esc(m.name + ' share ' + money(g, p.owed)) + '"><div class="bar-fill alt" data-w="' + Math.round(p.owed / maxM * 100) + '"></div></div></div>' +
        '<div class="small num tr"><div class="pos">' + esc(money(g, p.paid, { compact: true })) + '</div><div class="muted">' + esc(money(g, p.owed, { compact: true })) + '</div></div></div>';
    }).join('') + '<div class="pad small muted row wrap"><span class="row"><span class="sw sw-pos"></span>Paid</span><span class="row"><span class="sw sw-alt"></span>Fair share</span></div></div></div>';
    if (days.length > 1) {
      var maxD = Math.max.apply(null, days.map(function (d) { return perDay[d]; }));
      var W = 600, H = 130, pad = 22;
      var pts = days.map(function (d, i) { return [pad + (W - pad * 2) * (i / (days.length - 1)), H - pad - (H - pad * 2) * (perDay[d] / maxD)]; });
      var line = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('');
      h += '<div class="card mt14"><div class="card-head"><h3>Spending by day</h3><span class="small muted">peak ' + esc(money(g, maxD, { compact: true })) + '</span></div><svg class="spark" viewBox="0 0 ' + W + ' ' + (H + 14) + '" role="img" aria-label="Daily spending from ' + esc(U.fmtDate(days[0])) + ' to ' + esc(U.fmtDate(days[days.length - 1])) + '">' +
        '<line class="axis" x1="' + pad + '" y1="' + (H - pad) + '" x2="' + (W - pad) + '" y2="' + (H - pad) + '"/>' +
        '<path class="area" d="' + line + 'L' + pts[pts.length - 1][0].toFixed(1) + ' ' + (H - pad) + 'L' + pts[0][0].toFixed(1) + ' ' + (H - pad) + 'Z"/><path class="line" d="' + line + '"/>' +
        pts.map(function (p) { return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.5"/>'; }).join('') +
        '<text x="' + pad + '" y="' + (H + 8) + '">' + esc(U.fmtDate(days[0])) + '</text><text x="' + (W - pad) + '" y="' + (H + 8) + '" text-anchor="end">' + esc(U.fmtDate(days[days.length - 1])) + '</text></svg></div>';
    }
    return h;
  }

  /* ----- people ----- */
  function membersHtml(g) {
    var h = '<div class="card"><div class="card-head"><h3>People in this group</h3><button class="btn btn-sm" data-action="add-member">' + U.ICON.plus + ' Add</button></div><ul class="list">';
    g.members.forEach(function (m) {
      h += '<li class="li">' + U.avatar(g, m.id) + '<span class="grow"><b>' + esc(m.name) + (m.id === me(g) ? ' <span class="pill accent">you</span>' : '') + '</b><div class="muted small">' + (m.upi ? '<span class="mono">' + esc(m.upi) + '</span>' : 'No UPI ID yet') + '</div></span>' +
        '<button class="btn btn-ghost btn-sm" data-action="edit-member" data-id="' + esc(m.id) + '">Edit</button></li>';
    });
    return h + '</ul></div><p class="hint mt10">UPI IDs are only used to build the pay link and QR on this device. They are included if you share the group.</p>';
  }

  /* ---------- render ---------- */
  function render() {
    var status = $('#route-status');
    if (status) {
      var current = route();
      status.textContent = current.name === 'group' ? current.g.name + ', ' + (TABS.filter(function (t) { return t[0] === ui.tab; })[0] || TABS[0])[1] : 'Your groups';
    }
    applyTheme();
    var r = route();
    var el = app();
    var prevScroll = root.scrollY;
    if (r.name === 'group') {
      el.innerHTML = groupHtml(r.g);
      document.title = r.g.name + ' · Hisaab';
    } else {
      el.innerHTML = homeHtml();
      document.title = 'Hisaab: split, settle, start fresh';
    }
    U.applyDyn(el);
    var fab = $('.fab');
    if (fab && r.name !== 'group') fab.remove();
    if (r.name === 'group') root.scrollTo(0, prevScroll);
  }

  function refreshGroup(keepFocus) {
    var r = route();
    if (r.name !== 'group') return render();
    var scroll = root.scrollY;
    $('#cycle').innerHTML = cycleHtml(r.g);
    $('#tab-body').innerHTML = tabHtml(r.g);
    $('.tab').forEach(function (t) {
      var active = t.id === 'tab-' + ui.tab;
      t.setAttribute('aria-selected', String(active));
      t.setAttribute('tabindex', active ? '0' : '-1');
    });
    // refresh counts in tab labels
    var tabs = $('.tabs');
    if (tabs) {
      TABS.forEach(function (t) {
        var btn = $('#tab-' + t[0]);
        if (!btn) return;
        var count = t[0] === 'expenses' ? liveExp(r.g).length : (t[0] === 'settle' ? C.liveSettlements(r.g, 'pending').length : 0);
        btn.innerHTML = t[1] + (count ? '<span class="count">' + count + '</span>' : '');
      });
    }
    var body = $('#tab-body');
    if (body) body.setAttribute('aria-labelledby', 'tab-' + ui.tab);
    U.applyDyn(app());
    var undo = S.getUndo(r.g.id);
    if (!keepFocus) root.scrollTo(0, scroll);
    return undo;
  }

  /* ---------- group creation ---------- */
  function newGroupSheet() {
    var rows = [{ name: 'You', upi: '' }, { name: '', upi: '' }];
    var emoji = EMOJIS[0];
    var api = U.sheet({
      title: 'New group',
      body: '<div id="ng-err" class="errors" hidden></div>' +
        '<div class="field"><label for="ng-name">Group name</label><input class="input" id="ng-name" maxlength="60" placeholder="Flat 402, Goa trip, Friday dinners" autocomplete="off"></div>' +
        '<div class="field"><div class="label">Icon</div><div class="chips" id="ng-emoji" role="group" aria-label="Group icon">' + EMOJIS.map(function (e, i) { return '<button type="button" class="chip" data-emoji="' + e + '" aria-pressed="' + (i === 0) + '" aria-label="Icon ' + e + '">' + e + '</button>'; }).join('') + '</div></div>' +
        '<div class="field"><label for="ng-cur">Currency</label><select class="select" id="ng-cur">' + Object.keys(C.CURRENCIES).map(function (k) { return '<option value="' + k + '"' + (k === st().settings.currency ? ' selected' : '') + '>' + k + ' · ' + esc(C.CURRENCIES[k].name) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><div class="label">People (the first one is you)</div><div id="ng-rows" class="stack-sm"></div><button type="button" class="btn btn-sm" id="ng-add">' + U.ICON.plus + ' Add person</button><div class="hint">UPI IDs are optional. You can add them later, they power the pay-by-UPI button.</div></div>',
      foot: '<button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn btn-primary" id="ng-save">Create group</button>',
      onOpen: function (el) {
        function drawRows() {
          $('#ng-rows', el).innerHTML = rows.map(function (r, i) {
            return '<div class="row"><input class="input grow" data-n="' + i + '" maxlength="40" placeholder="' + (i === 0 ? 'Your name' : 'Friend’s name') + '" aria-label="Person ' + (i + 1) + ' name" value="' + esc(r.name) + '">' +
              '<input class="input grow" data-u="' + i + '" maxlength="64" placeholder="UPI ID (optional)" aria-label="Person ' + (i + 1) + ' UPI ID" autocapitalize="none" value="' + esc(r.upi) + '">' +
              (i > 1 ? '<button type="button" class="icon-btn" data-del="' + i + '" aria-label="Remove person ' + (i + 1) + '">' + U.ICON.trash + '</button>' : '') + '</div>';
          }).join('');
        }
        drawRows();
        setTimeout(function () { $('#ng-name', el).focus(); }, 60);
        el.addEventListener('input', function (e) {
          var t = e.target;
          if (t.hasAttribute('data-n')) rows[+t.getAttribute('data-n')].name = t.value;
          if (t.hasAttribute('data-u')) rows[+t.getAttribute('data-u')].upi = t.value;
        });
        el.addEventListener('click', function (e) {
          var b = e.target.closest('button');
          if (!b) return;
          if (b.id === 'ng-add') { rows.push({ name: '', upi: '' }); drawRows(); var ins = $$('[data-n]', el); ins[ins.length - 1].focus(); }
          else if (b.hasAttribute('data-del')) { rows.splice(+b.getAttribute('data-del'), 1); drawRows(); }
          else if (b.hasAttribute('data-emoji')) { emoji = b.getAttribute('data-emoji'); $$('[data-emoji]', el).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); }
          else if (b.id === 'ng-save') {
            var errs = [];
            var name = C.sanitizeText($('#ng-name', el).value, 60);
            if (!name) errs.push('Give the group a name.');
            var members = rows.map(function (r) { return { name: C.sanitizeText(r.name, 40), upi: (r.upi || '').trim() }; }).filter(function (r) { return r.name; });
            if (members.length < 2) errs.push('Add at least two people.');
            var seen = {};
            members.forEach(function (m) { var k = m.name.toLowerCase(); if (seen[k]) errs.push('Two people are both called "' + m.name + '". Make the names different.'); seen[k] = true; if (m.upi && !C.isValidUpi(m.upi)) errs.push('"' + m.upi + '" is not a valid UPI ID (it looks like name@bank).'); });
            var box = $('#ng-err', el);
            if (errs.length) { box.hidden = false; box.innerHTML = '<ul>' + errs.filter(function (x, i) { return errs.indexOf(x) === i; }).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; return; }
            var g = S.newGroup({ name: name, emoji: emoji, currency: $('#ng-cur', el).value, members: members });
            st().me[g.id] = g.members[0].id;
            S.commit();
            api.close();
            ui.tab = 'expenses'; ui.search = ''; ui.cat = ''; ui.member = '';
            go('#/g/' + encodeURIComponent(g.id));
            U.toast('Group created. Add your first expense.');
          }
        });
      }
    });
  }

  /* ---------- demo ---------- */
  function loadDemo() {
    var g = S.newGroup({ name: 'Goa trip (demo)', emoji: '🏖️', currency: 'INR', members: [
      { name: 'Aditya', upi: 'aditya@okaxis' }, { name: 'Riya', upi: 'riya@ybl' }, { name: 'Karan', upi: '' }, { name: 'Meera', upi: 'meera@oksbi' }] });
    var id = {}; g.members.forEach(function (m) { id[m.name] = m.id; });
    var all = {}; g.members.forEach(function (m) { all[m.id] = 1; });
    var d = new Date();
    function day(n) { var x = new Date(d.getFullYear(), d.getMonth(), Math.max(1, d.getDate() - n)); return C.todayStr(x); }
    function add(o) {
      var now = Date.now();
      g.expenses.push(Object.assign({ id: S.uid(), currency: 'INR', rate: 1, note: '', comments: [], hasReceipt: false, deleted: false, createdAt: now, updatedAt: now }, o));
    }
    add({ desc: 'Airbnb villa, 3 nights', amount: 1800000, date: day(6), category: 'stay', paid: Object.fromEntries([[id.Aditya, 1800000]]), split: { type: 'equal', values: all, items: [], extra: 0 } });
    add({ desc: 'Scooter rentals', amount: 360000, date: day(5), category: 'transport', paid: Object.fromEntries([[id.Riya, 360000]]), split: { type: 'equal', values: Object.fromEntries([[id.Aditya, 1], [id.Riya, 1], [id.Karan, 1]]), items: [], extra: 0 } });
    add({ desc: 'Beach shack dinner', amount: 482500, date: day(4), category: 'food', paid: Object.fromEntries([[id.Karan, 482500]]), split: { type: 'items', values: {}, extra: 42500, items: [
      { id: S.uid(), name: 'Prawn curry rice x2', amount: 160000, members: [id.Aditya, id.Karan] }, { id: S.uid(), name: 'Veg thali', amount: 90000, members: [id.Meera] },
      { id: S.uid(), name: 'Fish fry platter', amount: 120000, members: [id.Aditya, id.Riya, id.Karan, id.Meera] }, { id: S.uid(), name: 'Mocktails', amount: 70000, members: [id.Riya, id.Meera] }] } });
    add({ desc: 'Groceries and snacks', amount: 148000, date: day(3), category: 'groceries', paid: Object.fromEntries([[id.Meera, 148000]]), split: { type: 'percent', values: Object.fromEntries([[id.Aditya, 25], [id.Riya, 25], [id.Karan, 25], [id.Meera, 25]]), items: [], extra: 0 } });
    add({ desc: 'Water sports', amount: 520000, date: day(2), category: 'fun', paid: Object.fromEntries([[id.Aditya, 520000]]), split: { type: 'shares', values: Object.fromEntries([[id.Aditya, 1], [id.Riya, 1], [id.Karan, 2]]), items: [], extra: 0 } });
    add({ desc: 'Cab to airport', amount: 240000, date: day(0), category: 'transport', paid: Object.fromEntries([[id.Riya, 240000]]), split: { type: 'exact', values: Object.fromEntries([[id.Aditya, 80000], [id.Riya, 80000], [id.Meera, 80000]]), items: [], extra: 0 } });
    g.expenses.forEach(function (e) { if (e.split.type === 'items') e.split.values = {}; });
    st().me[g.id] = id.Aditya;
    S.commit();
    ui.tab = 'expenses';
    go('#/g/' + encodeURIComponent(g.id));
  }

  /* ---------- expense detail ---------- */
  function expenseDetail(gid, eid) {
    var g = S.group(gid);
    var e = g && g.expenses.filter(function (x) { return x.id === eid && !x.deleted; })[0];
    if (!e) return;
    var sh = C.expenseShares(e, g.currency);
    var mine = me(g);
    var cat = U.catOf(e.category);
    var objUrl = null;
    function body() {
      var h = '<div class="row"><span class="cat" aria-hidden="true">' + cat.icon + '</span><div class="grow"><div class="muted small">' + esc(cat.label) + ' · ' + esc(U.fmtDate(e.date)) + '</div><div class="num bignum28">' + esc(money(g, sh.total)) + '</div>' +
        (e.currency !== g.currency ? '<div class="muted small">' + esc(C.formatMoney(e.amount, e.currency)) + ' at 1 ' + esc(e.currency) + ' = ' + esc(String(e.rate)) + ' ' + esc(g.currency) + '</div>' : '') + '</div></div>';
      h += '<table class="tbl"><thead><tr class="muted small"><th>Person</th><th class="r">Paid</th><th class="r">Share</th></tr></thead><tbody>' +
        g.members.filter(function (m) { return sh.paid[m.id] || sh.owed[m.id]; }).map(function (m) {
          return '<tr><td>' + esc(m.name + (m.id === mine ? ' (you)' : '')) + '</td><td class="num r">' + (sh.paid[m.id] ? esc(money(g, sh.paid[m.id])) : '—') + '</td><td class="num r">' + (sh.owed[m.id] ? esc(money(g, sh.owed[m.id])) : '—') + '</td></tr>';
        }).join('') + '</tbody></table>';
      if (e.split.type === 'items' && e.split.items.length) {
        h += '<div class="stack-sm"><div class="label">Items</div>' + e.split.items.map(function (it) { return '<div class="row between small"><span>' + esc(it.name) + ' <span class="muted">(' + esc(it.members.map(function (m) { return U.name(g, m); }).join(', ')) + ')</span></span><span class="num">' + esc(C.formatMoney(it.amount, e.currency)) + '</span></div>'; }).join('') +
          (e.split.extra ? '<div class="row between small"><span>Tax / service / tip</span><span class="num">' + esc(C.formatMoney(e.split.extra, e.currency)) + '</span></div>' : '') + '</div>';
      }
      if (e.note) h += '<div class="comment"><div class="small muted">Note</div>' + esc(e.note) + '</div>';
      if (e.hasReceipt) h += '<div id="rc-box" class="stack-sm"><div class="label">Receipt</div><div class="muted small">Loading photo…</div></div>';
      h += '<div class="stack-sm"><div class="label">Comments</div><div id="cm-list" class="stack-sm">' + commentsHtml() + '</div>' +
        '<div class="row"><input class="input grow" id="cm-in" maxlength="500" placeholder="Add a comment" aria-label="Add a comment"><button class="btn btn-sm" id="cm-add">Post</button></div></div>';
      return h;
    }
    function commentsHtml() {
      var cs = (e.comments || []).slice().sort(function (a, b) { return a.ts - b.ts; });
      if (!cs.length) return '<div class="muted small">No comments yet.</div>';
      return cs.map(function (c) { return '<div class="comment"><b>' + esc(U.name(g, c.by)) + '</b> <span class="muted tiny">' + esc(new Date(c.ts).toLocaleString()) + '</span><div>' + esc(c.text) + '</div></div>'; }).join('');
    }
    var api = U.sheet({
      title: e.desc, body: body(),
      foot: '<button type="button" class="btn btn-ghost" data-act="del">' + U.ICON.trash + ' Delete</button><button type="button" class="btn btn-primary" data-act="edit">' + U.ICON.edit + ' Edit</button>',
      onClose: function () { if (objUrl) URL.revokeObjectURL(objUrl); },
      onOpen: function (el) {
        if (e.hasReceipt) S.getReceipt(g.id, e.id).then(function (blob) {
          var box = $('#rc-box', el); if (!box) return;
          if (!blob) { box.innerHTML = '<div class="label">Receipt</div><div class="muted small">The photo is no longer stored on this device.</div>'; return; }
          objUrl = URL.createObjectURL(blob);
          box.innerHTML = '<div class="label">Receipt</div><img class="receipt-img" alt="Receipt photo for ' + esc(e.desc) + '" src="' + objUrl + '">';
        }).catch(function () { var box = $('#rc-box', el); if (box) box.innerHTML = '<div class="label">Receipt</div><div class="muted small">Photos are unavailable in this browser.</div>'; });
        function postComment() {
          var inp = $('#cm-in', el), text = C.sanitizeText(inp.value, 500);
          if (!text) return;
          var now = Date.now();
          e.comments = e.comments || [];
          e.comments.push({ id: S.uid(), by: mine, text: text, ts: now, updatedAt: now });
          e.updatedAt = now;
          touchSave(g);
          inp.value = '';
          $('#cm-list', el).innerHTML = commentsHtml();
          refreshGroup(true);
        }
        $('#cm-add', el).addEventListener('click', postComment);
        $('#cm-in', el).addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); postComment(); } });
        el.addEventListener('click', function (ev) {
          var b = ev.target.closest('[data-act]');
          if (!b) return;
          if (b.getAttribute('data-act') === 'edit') { api.close(); openExpenseForm(g.id, e); }
          if (b.getAttribute('data-act') === 'del') {
            api.close();
            e.deleted = true; e.updatedAt = Date.now(); touchSave(g); refreshGroup(true);
            U.toast('Expense deleted', { action: 'Undo', onAction: function () { e.deleted = false; e.updatedAt = Date.now(); touchSave(g); refreshGroup(true); } });
          }
        });
      }
    });
  }

  function openExpenseForm(gid, expense) {
    var g = S.group(gid);
    if (!g) return;
    EF.open(g, {
      expense: expense,
      onSave: function (ex, receipt) {
        var i = g.expenses.findIndex(function (x) { return x.id === ex.id; });
        if (i >= 0) g.expenses[i] = ex; else g.expenses.push(ex);
        if (receipt && receipt.blob) S.putReceipt(g.id, ex.id, receipt.blob).catch(function () { U.toast('Saved, but the receipt photo could not be stored.'); });
        else if (receipt && receipt.remove) S.deleteReceipt(g.id, ex.id).catch(function () { /* ignore */ });
        touchSave(g);
        refreshGroup(true);
        U.toast(i >= 0 ? 'Expense updated' : 'Expense added');
      }
    });
  }

  /* ---------- settling ---------- */
  function addSettlement(g, from, to, amount, status, method) {
    var now = Date.now();
    g.settlements.push({ id: S.uid(), from: from, to: to, amount: amount, status: status, method: method, date: C.todayStr(), deleted: false, updatedAt: now });
    touchSave(g);
    refreshGroup(true);
  }

  function upiSheet(gid, from, to, amt) {
    var g = S.group(gid);
    if (!g) return;
    var payee = g.members.filter(function (m) { return m.id === to; })[0];
    function inner() {
      payee = g.members.filter(function (m) { return m.id === to; })[0];
      var valid = C.isValidUpi(payee.upi);
      var note = 'Hisaab ' + g.name;
      var link = valid ? C.buildUpiLink({ vpa: payee.upi, name: payee.name, amountMinor: amt, note: note }) : null;
      var h = '<div class="center stack-sm"><div class="muted small">' + esc(U.name(g, from)) + ' pays ' + esc(payee.name) + '</div><div class="num bignum38">' + esc(money(g, amt)) + '</div></div>';
      if (!valid) {
        h += '<div class="notice">' + esc(payee.name) + ' has no UPI ID yet. Add it once and it is remembered.</div>' +
          '<div class="field"><label for="up-id">' + esc(payee.name) + '’s UPI ID</label><input class="input" id="up-id" placeholder="name@bank" autocapitalize="none" autocomplete="off" maxlength="64"><div class="hint" id="up-err"></div></div><button class="btn btn-primary btn-block" id="up-save">Save UPI ID</button>';
      } else {
        h += '<div class="stack-sm center"><a class="btn btn-primary btn-block" id="up-open" href="' + esc(link) + '">Open my UPI app</a>' +
          '<div class="muted small">Paying to <b>' + esc(payee.name) + '</b> at <span class="upi-id">' + esc(payee.upi) + '</span></div></div>' +
          '<div class="notice info small">Check that the name in your UPI app matches <b>' + esc(payee.name) + '</b> before you enter your PIN. Hisaab never sees your PIN or your money.</div>' +
          '<details' + (root.matchMedia && root.matchMedia('(pointer: coarse)').matches ? '' : ' open') + '><summary class="small summ">Or scan with another phone</summary><div class="qr-box mt10">' + U.qrSvg(link, 'UPI payment QR for ' + payee.name) + '</div></details>' +
          '<div class="row wrap"><button class="btn btn-sm" id="up-copy">Copy UPI ID</button><button class="btn btn-sm" id="up-edit">Change UPI ID</button></div>';
      }
      return h;
    }
    var api = U.sheet({
      title: 'Pay via UPI', body: inner(),
      foot: '<button type="button" class="btn" data-close>Not yet</button><button type="button" class="btn btn-primary" id="up-paid">I’ve paid</button>',
      onOpen: function (el) {
        function bind() {
          var save = $('#up-save', el);
          if (save) save.addEventListener('click', function () {
            var v = $('#up-id', el).value.trim();
            if (!C.isValidUpi(v)) { $('#up-err', el).textContent = 'That does not look like a UPI ID. It should be like name@bank.'; return; }
            payee.upi = v; touchSave(g); api.setBody(inner()); bind(); refreshGroup(true);
          });
          var copy = $('#up-copy', el);
          if (copy) copy.addEventListener('click', function () { U.copyText(payee.upi).then(function () { U.toast('UPI ID copied'); }, function () { U.toast('Could not copy. Select and copy it manually.'); }); });
          var edit = $('#up-edit', el);
          if (edit) edit.addEventListener('click', function () { payee.upi = ''; api.setBody(inner()); bind(); });
        }
        bind();
        $('#up-paid', el).addEventListener('click', function () {
          api.close();
          addSettlement(g, from, to, amt, 'pending', 'UPI');
          U.toast('Marked as paid. ' + payee.name + ' can confirm it under Settle up.');
        });
      }
    });
  }

  /* ---------- wipe ---------- */
  function printReport(g) {
    var cur = g.currency, h = '<h1>' + esc(g.name) + '</h1><div>' + esc(C.monthLabel(g.cycleKey)) + ' · total ' + esc(money(g, C.groupTotal(g))) + '</div>';
    h += '<h2>Expenses</h2><table><thead><tr><th>Date</th><th>What</th><th>Paid by</th><th class="r">Amount</th></tr></thead><tbody>' + liveExp(g).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).map(function (e) {
      var sh = C.expenseShares(e, cur);
      return '<tr><td>' + esc(e.date) + '</td><td>' + esc(e.desc) + '</td><td>' + esc(Object.keys(sh.paid).map(function (m) { return U.name(g, m); }).join(', ')) + '</td><td class="r">' + esc(money(g, sh.total)) + '</td></tr>';
    }).join('') + '</tbody></table>';
    var net = C.computeNet(g);
    h += '<h2>Balances</h2><table><tbody>' + g.members.map(function (m) { return '<tr><td>' + esc(m.name) + '</td><td class="r">' + esc(net[m.id] ? money(g, net[m.id], { sign: true }) : 'settled') + '</td></tr>'; }).join('') + '</tbody></table>';
    var sets = C.liveSettlements(g, 'confirmed');
    if (sets.length) h += '<h2>Payments</h2><table><tbody>' + sets.map(function (s) { return '<tr><td>' + esc(s.date) + '</td><td>' + esc(U.name(g, s.from)) + ' → ' + esc(U.name(g, s.to)) + '</td><td class="r">' + esc(money(g, s.amount)) + '</td></tr>'; }).join('') + '</tbody></table>';
    h += '<div class="print-foot">Generated by Hisaab on ' + esc(new Date().toLocaleString()) + '</div>';
    $('#print-root').innerHTML = h;
    setTimeout(function () { root.print(); }, 50);
  }

  function groupBackup(g) { return JSON.stringify({ hisaab: 1, group: g }, null, 1); }

  function wipeFlow(gid) {
    var g = S.group(gid);
    if (!g) return;
    var out = C.outstanding(g), settled = out.length === 0;
    var left = out.reduce(function (a, t) { return a + t.amount; }, 0);
    var body = '<p>This clears <b>' + liveExp(g).length + ' expenses</b>, all payments and any receipt photos for <b>' + esc(C.monthLabel(g.cycleKey)) + '</b>. The group and its people stay, so next month starts with a blank page.</p>';
    if (settled) body += '<div class="notice info">Everyone is square, so nothing is carried over.</div>';
    else body += '<div class="notice"><b>' + esc(money(g, left)) + ' is still unsettled.</b> Choose what happens to it:</div>' +
      '<label class="check"><input type="radio" name="wp-mode" value="carry" checked><span class="grow"><span><b>Carry it over</b><div class="muted small">Keep these debts as opening balances next month.</div></span></span></label>' +
      '<label class="check"><input type="radio" name="wp-mode" value="forgive"><span class="grow"><span><b>Forgive it</b><div class="muted small">Drop the debts. Everyone starts at zero.</div></span></span></label>';
    body += '<div class="stack-sm"><div class="label">Keep a copy first?</div><div class="row wrap"><button class="btn btn-sm" data-ex="csv">' + U.ICON.download + ' Expenses CSV</button><button class="btn btn-sm" data-ex="json">' + U.ICON.download + ' Backup file</button><button class="btn btn-sm" data-ex="print">' + U.ICON.print + ' Print report</button></div></div>' +
      '<label class="check"><input type="checkbox" id="wp-undo" checked><span class="grow"><span>Keep an undo copy for 7 days<div class="muted small">Uncheck for a complete, permanent wipe. Receipt photos are never restored.</div></span></span></label>';
    var api = U.sheet({
      title: settled ? 'Close the month' : 'Wipe the month?', body: body,
      foot: '<button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn btn-danger" id="wp-go">Wipe ' + esc(C.monthLabel(g.cycleKey)) + '</button>',
      onOpen: function (el) {
        el.addEventListener('click', function (ev) {
          var b = ev.target.closest('[data-ex]');
          if (!b) return;
          var k = b.getAttribute('data-ex');
          if (k === 'csv') U.download('hisaab-' + U.slug(g.name) + '-' + g.cycleKey + '.csv', C.expensesCSV(g) + '\r\n' + C.settlementsCSV(g), 'text/csv;charset=utf-8');
          if (k === 'json') U.download('hisaab-' + U.slug(g.name) + '-' + g.cycleKey + '.json', groupBackup(g), 'application/json');
          if (k === 'print') printReport(g);
        });
        $('#wp-go', el).addEventListener('click', function () {
          var modeEl = $('input[name="wp-mode"]:checked', el);
          var mode = settled ? 'forgive' : (modeEl ? modeEl.value : 'carry');
          var keep = $('#wp-undo', el).checked;
          if (keep) S.saveUndo(JSON.parse(JSON.stringify(g)), 7); else S.clearUndo(g.id);
          C.wipeCycle(g, mode);
          S.deleteGroupReceipts(g.id).catch(function () { /* ignore */ });
          ui.search = ''; ui.cat = ''; ui.member = '';
          S.commit();
          api.close();
          setTab('expenses');
          render();
          U.toast('Fresh start for ' + C.monthLabel(g.cycleKey) + '.', keep ? { action: 'Undo', onAction: function () { undoWipe(g.id); } } : {});
        });
      }
    });
  }

  function undoWipe(gid) {
    var u = S.getUndo(gid);
    if (!u) { U.toast('The undo copy has expired.'); return; }
    var g = S.group(gid);
    var i = st().groups.findIndex(function (x) { return x.id === gid; });
    var restored = u.group;
    restored.epoch = (g ? g.epoch : restored.epoch) + 1;
    restored.updatedAt = Date.now();
    if (i >= 0) st().groups[i] = restored; else st().groups.push(restored);
    S.clearUndo(gid);
    S.commit();
    render();
    U.toast('Last month restored.');
  }

  /* ---------- members, group settings ---------- */
  function memberSheet(gid, mid) {
    var g = S.group(gid);
    var m = mid ? g.members.filter(function (x) { return x.id === mid; })[0] : null;
    var inUse = m && (liveExp(g).some(function (e) { var sh = C.expenseShares(e, g.currency); return sh.paid[m.id] || sh.owed[m.id]; }) ||
      C.liveSettlements(g).some(function (s) { return s.from === m.id || s.to === m.id; }) || (g.carry || []).some(function (c) { return c.from === m.id || c.to === m.id; }));
    var api = U.sheet({
      title: m ? 'Edit person' : 'Add person',
      body: '<div id="mb-err" class="errors" hidden></div><div class="field"><label for="mb-name">Name</label><input class="input" id="mb-name" maxlength="40" autocomplete="off" value="' + esc(m ? m.name : '') + '"></div>' +
        '<div class="field"><label for="mb-upi">UPI ID (optional)</label><input class="input" id="mb-upi" maxlength="64" autocapitalize="none" autocomplete="off" placeholder="name@bank" value="' + esc(m ? m.upi : '') + '"></div>' +
        (m ? '<label class="check"><input type="checkbox" id="mb-me"' + (m.id === me(g) ? ' checked' : '') + '><span class="grow">This is me</span></label>' : '') +
        (m && inUse ? '<div class="hint">' + esc(m.name) + ' appears in this month’s expenses, so they can only be removed after you wipe the month.</div>' : ''),
      foot: (m && !inUse && g.members.length > 2 ? '<button type="button" class="btn btn-ghost" id="mb-del">' + U.ICON.trash + ' Remove</button>' : '') + '<button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn btn-primary" id="mb-save">Save</button>',
      onOpen: function (el) {
        setTimeout(function () { $('#mb-name', el).focus(); }, 60);
        $('#mb-save', el).addEventListener('click', function () {
          var name = C.sanitizeText($('#mb-name', el).value, 40), upi = $('#mb-upi', el).value.trim(), errs = [];
          if (!name) errs.push('Enter a name.');
          if (g.members.some(function (x) { return x.id !== (m && m.id) && x.name.toLowerCase() === name.toLowerCase(); })) errs.push('Someone in this group already has that name.');
          if (upi && !C.isValidUpi(upi)) errs.push('That is not a valid UPI ID. It should look like name@bank.');
          if (errs.length) { var b = $('#mb-err', el); b.hidden = false; b.innerHTML = '<ul>' + errs.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; return; }
          if (m) { m.name = name; m.upi = upi; if ($('#mb-me', el) && $('#mb-me', el).checked) st().me[g.id] = m.id; }
          else { var nm = { id: S.uid(), name: name, upi: upi }; g.members.push(nm); }
          touchSave(g); api.close(); render();
        });
        var del = $('#mb-del', el);
        if (del) del.addEventListener('click', function () {
          g.members = g.members.filter(function (x) { return x.id !== m.id; });
          if (st().me[g.id] === m.id) st().me[g.id] = g.members[0].id;
          touchSave(g); api.close(); render();
        });
      }
    });
  }

  function groupMenu(gid) {
    var g = S.group(gid);
    var hasData = liveExp(g).length > 0;
    var api = U.sheet({
      title: g.name,
      body: '<div class="field"><label for="gs-name">Group name</label><input class="input" id="gs-name" maxlength="60" value="' + esc(g.name) + '"></div>' +
        '<div class="field"><label for="gs-cur">Currency</label><select class="select" id="gs-cur"' + (hasData ? ' disabled' : '') + '>' + Object.keys(C.CURRENCIES).map(function (k) { return '<option value="' + k + '"' + (k === g.currency ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select>' + (hasData ? '<div class="hint">Currency is locked once expenses exist. Wipe the month to change it.</div>' : '') + '</div>' +
        '<div class="field"><div class="label">Icon</div><div class="chips" id="gs-emoji">' + EMOJIS.map(function (e) { return '<button type="button" class="chip" data-emoji="' + e + '" aria-pressed="' + (e === g.emoji) + '">' + e + '</button>'; }).join('') + '</div></div>' +
        '<label class="check"><input type="checkbox" id="gs-simplify"' + (g.simplify !== false ? ' checked' : '') + '><span class="grow"><span>Simplify debts<div class="muted small">Fewest possible payments instead of pair-by-pair.</div></span></span></label>' +
        '<div class="stack-sm"><div class="label">Share and export</div><div class="row wrap">' +
        '<button class="btn btn-sm" data-g="share">' + U.ICON.share + ' Share with friends</button><button class="btn btn-sm" data-g="csv">' + U.ICON.download + ' Expenses CSV</button><button class="btn btn-sm" data-g="json">' + U.ICON.download + ' Backup file</button><button class="btn btn-sm" data-g="print">' + U.ICON.print + ' Print report</button></div></div>' +
        '<div class="stack-sm"><div class="label">Danger zone</div><button class="btn btn-ghost btn-danger-ghost" data-g="delete">' + U.ICON.trash + ' Delete this group for good</button></div>',
      foot: '<button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn btn-primary" id="gs-save">Save</button>',
      onOpen: function (el) {
        var emoji = g.emoji;
        el.addEventListener('click', function (ev) {
          var b = ev.target.closest('button');
          if (!b) return;
          if (b.hasAttribute('data-emoji')) { emoji = b.getAttribute('data-emoji'); $$('[data-emoji]', el).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); return; }
          var k = b.getAttribute('data-g');
          if (k === 'csv') U.download('hisaab-' + U.slug(g.name) + '-' + g.cycleKey + '.csv', C.expensesCSV(g) + '\r\n' + C.settlementsCSV(g), 'text/csv;charset=utf-8');
          else if (k === 'json') U.download('hisaab-' + U.slug(g.name) + '.json', groupBackup(g), 'application/json');
          else if (k === 'print') { api.close(); printReport(g); }
          else if (k === 'share') { api.close(); shareSheet(g.id); }
          else if (k === 'delete') {
            api.close();
            U.confirm({ title: 'Delete ' + g.name + '?', message: 'All expenses, payments and receipts in this group will be removed from this device. This cannot be undone.', confirmLabel: 'Delete group', danger: true }).then(function (ok) {
              if (!ok) return;
              st().groups = st().groups.filter(function (x) { return x.id !== g.id; });
              delete st().me[g.id];
              S.deleteGroupReceipts(g.id).catch(function () { /* ignore */ });
              S.clearUndo(g.id);
              S.commit();
              go('#/');
              U.toast('Group deleted.');
            });
          }
        });
        $('#gs-save', el).addEventListener('click', function () {
          var name = C.sanitizeText($('#gs-name', el).value, 60);
          if (!name) { $('#gs-name', el).classList.add('invalid'); return; }
          g.name = name; g.emoji = emoji; g.simplify = $('#gs-simplify', el).checked;
          if (!hasData) g.currency = $('#gs-cur', el).value;
          touchSave(g); api.close(); render();
        });
      }
    });
  }

  /* ---------- share / import ---------- */
  function shareSheet(gid) {
    var g = S.group(gid);
    var copy = JSON.parse(JSON.stringify(g));
    S.encodeGroup(copy).then(function (code) {
      var link = location.protocol === 'file:' ? '' : location.origin + location.pathname + '#g=' + code;
      var showQr = link && link.length <= 1100;
      U.sheet({
        title: 'Share ' + g.name,
        body: '<div class="notice info small">Hisaab has no server, so sharing sends a snapshot. When a friend opens it they get a copy, and edits made on both sides merge. Share again after changes so everyone stays in step.</div>' +
          (showQr ? '<div class="qr-box">' + U.qrSvg(link, 'Share link QR') + '</div>' : '') +
          (link ? '<div class="field"><label for="sh-link">Link</label><input class="input mono" id="sh-link" readonly value="' + esc(link.length > 300 ? link.slice(0, 120) + '…' : link) + '"></div><button class="btn btn-primary btn-block" id="sh-copy">Copy link</button>' : '') +
          '<div class="field"><label for="sh-code">Or copy the code</label><textarea class="textarea mono tiny" id="sh-code" readonly>' + esc(code) + '</textarea></div><div class="row wrap"><button class="btn btn-sm" id="sh-copy2">Copy code</button><button class="btn btn-sm" id="sh-file">' + U.ICON.download + ' Save as file</button>' + (navigator.share ? '<button class="btn btn-sm" id="sh-native">' + U.ICON.share + ' Share…</button>' : '') + '</div>' +
          '<div class="hint">The code includes names and UPI IDs. Only share it with people in the group. Receipt photos are not included.</div>',
        onOpen: function (el) {
          function cp(t) { U.copyText(t).then(function () { U.toast('Copied'); }, function () { U.toast('Could not copy. Select the text and copy it.'); }); }
          var c1 = $('#sh-copy', el); if (c1) c1.addEventListener('click', function () { cp(link); });
          $('#sh-copy2', el).addEventListener('click', function () { cp(code); });
          $('#sh-file', el).addEventListener('click', function () { U.download('hisaab-' + U.slug(g.name) + '.json', groupBackup(copy), 'application/json'); });
          var nat = $('#sh-native', el);
          if (nat) nat.addEventListener('click', function () { navigator.share({ title: 'Hisaab: ' + g.name, text: 'Join our group "' + g.name + '" on Hisaab', url: link || undefined, }).catch(function () { /* cancelled */ }); });
        }
      });
    }).catch(function () { U.toast('Could not create a share code.'); });
  }

  function importGroup(g) {
    var local = S.group(g.id);
    var r = C.mergeGroup(local, g);
    if (r.action === 'ignored') { U.toast(r.reason === 'older cycle' ? 'That copy is from an earlier cycle that was already wiped here, so it was ignored.' : 'Nothing to import.'); return; }
    if (r.action === 'new') { st().groups.push(g); st().me[g.id] = g.members[0] ? g.members[0].id : ''; }
    else { var i = st().groups.findIndex(function (x) { return x.id === g.id; }); st().groups[i] = r.group; }
    S.commit();
    go('#/g/' + encodeURIComponent(g.id));
    render();
    U.toast(r.action === 'new' ? 'Group added. Pick who you are at the top.' : r.action === 'replaced' ? 'Updated to the newer cycle.' : 'Merged with your copy.');
  }

  function importPrompt(g) {
    var local = S.group(g.id);
    var info = local ? 'You already have this group. Its expenses will be merged with yours.' : 'It will be added as a new group.';
    U.sheet({
      title: 'Import “' + g.name + '”?',
      body: '<p><b>' + g.members.length + ' people</b>, <b>' + liveExp(g).length + ' expenses</b> for ' + esc(C.monthLabel(g.cycleKey)) + '.</p><p class="muted">' + esc(info) + '</p>',
      foot: '<button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn btn-primary" id="im-go">Import</button>',
      onOpen: function (el, api) { $('#im-go', el).addEventListener('click', function () { api.close(); importGroup(g); }); }
    });
  }

  function importFromText(text) {
    var t = String(text || '').trim();
    if (!t) return Promise.reject(new Error('Paste a share code or link first.'));
    if (t.charAt(0) === '{') {
      return new Promise(function (resolve, reject) {
        try {
          var obj = JSON.parse(t);
          if (!obj || obj.hisaab !== 1) throw new Error('That file is not a Hisaab export.');
          if (obj.group) { var g = C.sanitizeGroup(obj.group); if (!g) throw new Error('That group could not be read.'); resolve({ groups: [g] }); }
          else if (obj.state && Array.isArray(obj.state.groups)) {
            var gs = obj.state.groups.map(C.sanitizeGroup).filter(Boolean);
            if (!gs.length) throw new Error('No groups found in that backup.');
            resolve({ groups: gs, settings: obj.state.settings });
          } else throw new Error('That file is not a Hisaab export.');
        } catch (e) { reject(e instanceof SyntaxError ? new Error('That file is not valid JSON.') : e); }
      });
    }
    return S.decodeGroup(t).then(function (g) { return { groups: [g] }; });
  }

  function importSheet() {
    var api = U.sheet({
      title: 'Import',
      body: '<p class="muted small">Paste a share link or code from a friend, or choose a backup file.</p><div id="in-err" class="errors" hidden></div>' +
        '<div class="field"><label for="in-text">Share link or code</label><textarea class="textarea mono tiny" id="in-text" placeholder="https://…#g=z.…"></textarea></div>' +
        '<div class="field"><label for="in-file">Or a backup file</label><input type="file" class="input" id="in-file" accept="application/json,.json"></div>',
      foot: '<button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn btn-primary" id="in-go">Import</button>',
      onOpen: function (el) {
        function fail(msg) { var b = $('#in-err', el); b.hidden = false; b.textContent = msg; }
        function handle(text) {
          importFromText(text).then(function (res) {
            api.close();
            if (res.groups.length === 1) importPrompt(res.groups[0]);
            else {
              res.groups.forEach(function (g) { var r = C.mergeGroup(S.group(g.id), g); if (r.action === 'new') { st().groups.push(g); st().me[g.id] = g.members[0] ? g.members[0].id : ''; } else if (r.action !== 'ignored') { var i = st().groups.findIndex(function (x) { return x.id === g.id; }); st().groups[i] = r.group; } });
              S.commit(); go('#/'); render(); U.toast('Imported ' + res.groups.length + ' groups.');
            }
          }).catch(function (e) { fail(e.message || 'Could not import that.'); });
        }
        $('#in-go', el).addEventListener('click', function () { handle($('#in-text', el).value); });
        $('#in-file', el).addEventListener('change', function (ev) {
          var f = ev.target.files && ev.target.files[0];
          if (!f) return;
          if (f.size > 20 * 1024 * 1024) { fail('That file is too large.'); return; }
          var rd = new FileReader();
          rd.onload = function () { handle(String(rd.result)); };
          rd.onerror = function () { fail('Could not read that file.'); };
          rd.readAsText(f);
        });
      }
    });
  }

  /* ---------- settings ---------- */
  function settingsSheet() {
    var s = st().settings;
    var size = 0;
    try { size = (localStorage.getItem('hisaab.v1') || '').length; } catch (e) { /* ignore */ }
    var api = U.sheet({
      title: 'Settings',
      body: '<div class="field"><label for="se-theme">Theme</label><select class="select" id="se-theme"><option value="system">Match my device</option><option value="light">Light</option><option value="dark">Dark</option></select></div>' +
        '<div class="field"><label for="se-cur">Default currency for new groups</label><select class="select" id="se-cur">' + Object.keys(C.CURRENCIES).map(function (k) { return '<option value="' + k + '"' + (k === s.currency ? ' selected' : '') + '>' + k + ' · ' + esc(C.CURRENCIES[k].name) + '</option>'; }).join('') + '</select></div>' +
        '<label class="check"><input type="checkbox" id="se-rates"' + (s.liveRates ? ' checked' : '') + '><span class="grow"><span>Look up live exchange rates<div class="muted small">Only when you pick a foreign currency. Asks a free public rates service for one currency pair. Turn off for fully offline use.</div></span></span></label>' +
        '<div class="stack-sm"><div class="label">Accessibility</div>' +
        '<label class="check"><input type="checkbox" id="se-large-text"><span class="grow"><span>Larger text<div class="muted small">Make labels and content easier to read.</div></span></span></label>' +
        '<label class="check"><input type="checkbox" id="se-high-contrast"><span class="grow"><span>Higher contrast<div class="muted small">Strengthen text and control boundaries.</div></span></span></label>' +
        '<label class="check"><input type="checkbox" id="se-reduce-motion"><span class="grow"><span>Reduce motion<div class="muted small">Use calmer transitions. Follows your device setting by default.</div></span></span></label></div>' +
        '<div class="stack-sm"><div class="label">Your data</div><div class="muted small">Stored only in this browser (' + Math.max(1, Math.round(size / 1024)) + ' KB used). Clearing browser data erases it, so keep a backup.</div><div class="row wrap">' +
        '<button class="btn btn-sm" data-s="backup">' + U.ICON.download + ' Download full backup</button><button class="btn btn-sm" data-s="import">Import…</button></div></div>' +
        '<div class="stack-sm"><div class="label">Privacy</div><div class="muted small">No accounts, no analytics, no ads, no API keys. The only network call is the optional exchange-rate lookup.</div></div>' +
        '<div class="stack-sm"><div class="label">Danger zone</div><button class="btn btn-ghost btn-danger-ghost" data-s="erase">' + U.ICON.trash + ' Erase everything on this device</button></div>',
      foot: '<button type="button" class="btn btn-primary" data-close>Done</button>',
      onOpen: function (el) {
        $('#se-theme', el).value = s.theme;
        $('#se-theme', el).addEventListener('change', function (e) { s.theme = e.target.value; S.commit(); applyTheme(); });
        $('#se-cur', el).addEventListener('change', function (e) { s.currency = e.target.value; S.commit(); });
        $('#se-rates', el).addEventListener('change', function (e) { s.liveRates = e.target.checked; S.commit(); });
        var prefs = getA11yPrefs();
        var systemReduce = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
        $('#se-large-text', el).checked = !!prefs.largeText;
        $('#se-high-contrast', el).checked = !!prefs.highContrast;
        $('#se-reduce-motion', el).checked = typeof prefs.reduceMotion === 'boolean' ? prefs.reduceMotion : systemReduce;
        $('#se-large-text', el).addEventListener('change', function (e) { saveA11yPref('largeText', e.target.checked); });
        $('#se-high-contrast', el).addEventListener('change', function (e) { saveA11yPref('highContrast', e.target.checked); });
        $('#se-reduce-motion', el).addEventListener('change', function (e) { saveA11yPref('reduceMotion', e.target.checked); });
        el.addEventListener('click', function (ev) {
          var b = ev.target.closest('[data-s]');
          if (!b) return;
          var k = b.getAttribute('data-s');
          if (k === 'backup') U.download('hisaab-backup-' + C.todayStr() + '.json', JSON.stringify({ hisaab: 1, exportedAt: new Date().toISOString(), state: { settings: st().settings, groups: st().groups } }, null, 1), 'application/json');
          else if (k === 'import') { api.close(); importSheet(); }
          else if (k === 'erase') {
            api.close();
            U.confirm({ title: 'Erase everything?', message: 'Every group, expense, payment, receipt photo and setting will be deleted from this device. Download a backup first if you might need it.', confirmLabel: 'Erase everything', danger: true }).then(function (ok) {
              if (!ok) return;
              var ids = st().groups.map(function (g) { return g.id; });
              Promise.all(ids.map(function (id) { return S.deleteGroupReceipts(id).catch(function () { /* ignore */ }); })).then(function () {
                try { Object.keys(localStorage).filter(function (k2) { return k2.indexOf('hisaab.') === 0; }).forEach(function (k2) { localStorage.removeItem(k2); }); } catch (e) { /* ignore */ }
                S.setState(S.defaults());
                go('#/'); render();
                U.toast('Everything was erased.');
              });
            });
          }
        });
      }
    });
  }

  /* ---------- events ---------- */
  function onKeydown(e) {
    var tab = e.target.closest && e.target.closest('[role="tab"]');
    if (!tab) return;
    var tabs = $('.tabs [role="tab"]');
    var index = tabs.indexOf(tab);
    var next = index;
    if (e.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    else return;
    e.preventDefault();
    tabs[next].focus();
    tabs[next].click();
  }

  function onClick(e) {
    var b = e.target.closest('[data-action]');
    if (!b) return;
    var a = b.getAttribute('data-action');
    var r = route(), g = r.g;
    switch (a) {
      case 'home': go('#/'); break;
      case 'new-group': newGroupSheet(); break;
      case 'load-demo': loadDemo(); break;
      case 'open-group': ui.tab = 'expenses'; ui.search = ''; ui.cat = ''; ui.member = ''; go('#/g/' + encodeURIComponent(b.getAttribute('data-id'))); break;
      case 'open-import': importSheet(); break;
      case 'open-settings': settingsSheet(); break;
      case 'toggle-theme': st().settings.theme = effectiveDark() ? 'light' : 'dark'; S.commit(); applyTheme(); break;
      case 'tab': if (g) { setTab(b.getAttribute('data-tab')); refreshGroup(true); var tb = $('.tabs'); if (tb) tb.scrollIntoView({ block: 'nearest' }); } break;
      case 'add-expense': if (g) openExpenseForm(g.id); break;
      case 'open-expense': if (g) expenseDetail(g.id, b.getAttribute('data-id')); break;
      case 'clear-filters': ui.search = ''; ui.cat = ''; ui.member = ''; refreshGroup(true); break;
      case 'group-menu': if (g) groupMenu(g.id); break;
      case 'wipe': if (g) wipeFlow(g.id); break;
      case 'undo-wipe': if (g) undoWipe(g.id); break;
      case 'toggle-simplify': if (g) { g.simplify = g.simplify === false; touchSave(g); refreshGroup(true); } break;
      case 'add-member': if (g) memberSheet(g.id); break;
      case 'edit-member': if (g) memberSheet(g.id, b.getAttribute('data-id')); break;
      case 'pay-upi': if (g) upiSheet(g.id, b.getAttribute('data-from'), b.getAttribute('data-to'), parseInt(b.getAttribute('data-amt'), 10)); break;
      case 'mark-paid': if (g) { addSettlement(g, b.getAttribute('data-from'), b.getAttribute('data-to'), parseInt(b.getAttribute('data-amt'), 10), 'pending', 'manual'); U.toast('Marked as paid. The receiver can confirm it below.'); } break;
      case 'mark-cash': if (g) { addSettlement(g, b.getAttribute('data-from'), b.getAttribute('data-to'), parseInt(b.getAttribute('data-amt'), 10), 'confirmed', 'cash'); U.toast('Cash payment recorded.'); } break;
      case 'confirm-settle': if (g) { var s = g.settlements.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; if (s) { s.status = 'confirmed'; s.updatedAt = Date.now(); touchSave(g); refreshGroup(true); U.toast('Payment confirmed.'); } } break;
      case 'reject-settle': if (g) { var s2 = g.settlements.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; if (s2) { s2.deleted = true; s2.updatedAt = Date.now(); touchSave(g); refreshGroup(true); U.toast('Removed. The debt is back on the list.'); } } break;
      case 'undo-settle': if (g) { var s3 = g.settlements.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; if (s3) { s3.deleted = true; s3.updatedAt = Date.now(); touchSave(g); refreshGroup(true); U.toast('Payment removed.', { action: 'Undo', onAction: function () { s3.deleted = false; s3.updatedAt = Date.now(); touchSave(g); refreshGroup(true); } }); } } break;
      default: break;
    }
  }

  function onInput(e) {
    var t = e.target;
    if (t.id === 'exp-search') {
      ui.search = t.value;
      var r = route();
      if (r.g) { $('#exp-list').innerHTML = expenseListHtml(r.g); }
    }
  }
  function onChange(e) {
    var t = e.target, r = route();
    if (!r.g) return;
    if (t.id === 'exp-cat') { ui.cat = t.value; $('#exp-list').innerHTML = expenseListHtml(r.g); }
    else if (t.id === 'exp-mem') { ui.member = t.value; $('#exp-list').innerHTML = expenseListHtml(r.g); }
    else if (t.id === 'me-select') { st().me[r.g.id] = t.value; S.commit(); refreshGroup(true); }
  }

  /* ---------- boot ---------- */
  function boot() {
    S.load();
    S.purgeExpiredUndo();
    applyTheme();
    applyA11y();
    var err = S.lastError();
    app().addEventListener('click', onClick);
    app().addEventListener('keydown', onKeydown);
    app().addEventListener('input', onInput);
    app().addEventListener('change', onChange);
    $('#topbar').addEventListener('click', onClick);
    root.addEventListener('hashchange', function () { if ((location.hash || '').indexOf('#g=') === 0) return; tabFromHash(); render(); });
    root.addEventListener('storage', function (ev) { if (ev.key === 'hisaab.v1') { S.load(); render(); } });
    S.onChange(function (kind, msg) { if (kind === 'error') U.toast(msg, { ms: 6000 }); });
    if (root.matchMedia) root.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
    if (root.matchMedia) root.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', function () {
      if (typeof getA11yPrefs().reduceMotion !== 'boolean') applyA11y();
    });
    root.addEventListener('beforeunload', function () { S.flush(); });
    root.addEventListener('pagehide', function () { S.flush(); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') S.flush(); });

    var h = location.hash || '';
    if (h.indexOf('#g=') === 0) {
      history.replaceState(null, '', location.pathname + location.search + '#/');
      render();
      S.decodeGroup(h).then(importPrompt).catch(function (e) { U.toast(e.message || 'That share link could not be opened.', { ms: 6000 }); });
    } else { tabFromHash(); render(); }
    if (err) U.toast(err, { ms: 7000 });

    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline support is optional */ });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  root.__hisaab = { render: render, ui: ui };
})(typeof self !== 'undefined' ? self : this);
