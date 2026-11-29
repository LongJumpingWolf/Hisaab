/* Hisaab core logic: money, splits, balances, debt simplification, cycles, UPI, CSV, merge.
 * Pure functions only (no DOM). Works in the browser (window.Core) and in Node (module.exports).
 * All money is stored as integers in minor units (paise/cents) to avoid floating point errors. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CURRENCIES = {
    INR: { symbol: '₹', digits: 2, name: 'Indian Rupee' },
    USD: { symbol: '$', digits: 2, name: 'US Dollar' },
    EUR: { symbol: '€', digits: 2, name: 'Euro' },
    GBP: { symbol: '£', digits: 2, name: 'British Pound' },
    AED: { symbol: 'AED ', digits: 2, name: 'UAE Dirham' },
    SGD: { symbol: 'S$', digits: 2, name: 'Singapore Dollar' },
    THB: { symbol: '฿', digits: 2, name: 'Thai Baht' },
    AUD: { symbol: 'A$', digits: 2, name: 'Australian Dollar' },
    CAD: { symbol: 'C$', digits: 2, name: 'Canadian Dollar' },
    JPY: { symbol: '¥', digits: 0, name: 'Japanese Yen' },
    CHF: { symbol: 'CHF ', digits: 2, name: 'Swiss Franc' },
    NPR: { symbol: 'NPR ', digits: 2, name: 'Nepalese Rupee' },
    LKR: { symbol: 'LKR ', digits: 2, name: 'Sri Lankan Rupee' },
    MYR: { symbol: 'RM', digits: 2, name: 'Malaysian Ringgit' },
    IDR: { symbol: 'Rp', digits: 0, name: 'Indonesian Rupiah' }
  };

  var CATEGORIES = [
    { id: 'food', label: 'Food & drinks', icon: '🍽️' },
    { id: 'groceries', label: 'Groceries', icon: '🛒' },
    { id: 'rent', label: 'Rent', icon: '🏠' },
    { id: 'utilities', label: 'Utilities', icon: '💡' },
    { id: 'transport', label: 'Transport', icon: '🚕' },
    { id: 'travel', label: 'Travel', icon: '✈️' },
    { id: 'stay', label: 'Stay', icon: '🛏️' },
    { id: 'fun', label: 'Entertainment', icon: '🎬' },
    { id: 'shopping', label: 'Shopping', icon: '🛍️' },
    { id: 'health', label: 'Health', icon: '💊' },
    { id: 'bills', label: 'Bills & subscriptions', icon: '📱' },
    { id: 'other', label: 'Other', icon: '📦' }
  ];

  var CATEGORY_KEYWORDS = {
    food: ['dinner', 'lunch', 'breakfast', 'restaurant', 'cafe', 'coffee', 'chai', 'pizza', 'biryani', 'swiggy', 'zomato', 'drinks', 'beer', 'bar', 'snacks', 'thali', 'dhaba', 'bakery', 'ice cream'],
    groceries: ['grocery', 'groceries', 'vegetables', 'milk', 'bigbasket', 'blinkit', 'zepto', 'instamart', 'supermarket', 'dmart', 'fruits'],
    rent: ['rent', 'deposit', 'maintenance'],
    utilities: ['electricity', 'water bill', 'gas', 'cylinder', 'lpg', 'wifi', 'broadband', 'internet'],
    transport: ['uber', 'ola', 'rapido', 'cab', 'taxi', 'auto', 'petrol', 'diesel', 'fuel', 'metro', 'bus', 'toll', 'parking'],
    travel: ['flight', 'train', 'irctc', 'ticket', 'airport', 'trip', 'visa'],
    stay: ['hotel', 'hostel', 'airbnb', 'resort', 'homestay', 'villa', 'oyo'],
    fun: ['movie', 'netflix', 'concert', 'game', 'party', 'club', 'bowling', 'show'],
    shopping: ['shopping', 'amazon', 'flipkart', 'clothes', 'gift', 'myntra'],
    health: ['medicine', 'doctor', 'pharmacy', 'hospital', 'clinic', 'medical'],
    bills: ['recharge', 'subscription', 'prime', 'spotify', 'bill', 'insurance']
  };

  function guessCategory(desc) {
    var d = String(desc || '').toLowerCase();
    if (!d) return 'other';
    var best = 'other';
    Object.keys(CATEGORY_KEYWORDS).some(function (cat) {
      return CATEGORY_KEYWORDS[cat].some(function (kw) {
        var re = new RegExp('(^|[^a-z])' + kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)');
        if (re.test(d)) { best = cat; return true; }
        return false;
      });
    });
    return best;
  }

  function digitsOf(cur) { return CURRENCIES[cur] ? CURRENCIES[cur].digits : 2; }
  function pow10(n) { return Math.pow(10, n); }

  /* Parse a user-typed amount ("1,234.5", "Rs 200", "₹ 99.99") into minor units. Returns NaN if invalid. */
  function parseAmount(input, cur) {
    var d = digitsOf(cur || 'INR');
    if (typeof input === 'number') {
      if (!isFinite(input)) return NaN;
      return Math.round(input * pow10(d));
    }
    var s = String(input == null ? '' : input).replace(/[\s,]/g, '').replace(/^(?:rs\.?|inr|usd|eur|gbp|[₹$€£¥])/i, '');
    if (!/^\d*\.?\d*$/.test(s) || s === '' || s === '.') return NaN;
    var parts = s.split('.');
    var whole = parts[0] || '0';
    var frac = (parts[1] || '');
    if (frac.length > d) {
      // round half up on the extra digits using integer maths
      var keep = frac.slice(0, d);
      var next = frac.charCodeAt(d) - 48;
      var minor = parseInt(whole + keep.padEnd(d, '0'), 10) + (next >= 5 ? 1 : 0);
      return minor;
    }
    return parseInt(whole + frac.padEnd(d, '0'), 10);
  }

  function formatMoney(minor, cur, opts) {
    opts = opts || {};
    var c = CURRENCIES[cur] || { symbol: (cur || '') + ' ', digits: 2 };
    var neg = minor < 0;
    var abs = Math.abs(minor);
    var d = c.digits;
    var value = abs / pow10(d);
    var locale = cur === 'INR' ? 'en-IN' : 'en-US';
    var str;
    try {
      str = value.toLocaleString(locale, {
        minimumFractionDigits: opts.compact && abs % pow10(d) === 0 ? 0 : d,
        maximumFractionDigits: d
      });
    } catch (e) { str = value.toFixed(d); }
    return (neg ? '-' : (opts.sign && minor > 0 ? '+' : '')) + c.symbol + str;
  }

  /* Plain decimal string for inputs/CSV (no symbol, no grouping). */
  function toDecimal(minor, cur) {
    var d = digitsOf(cur);
    var neg = minor < 0;
    var abs = Math.abs(minor);
    var s = String(abs);
    if (d === 0) return (neg ? '-' : '') + s;
    while (s.length <= d) s = '0' + s;
    return (neg ? '-' : '') + s.slice(0, -d) + '.' + s.slice(-d);
  }

  /* Convert minor units of one currency into minor units of another at `rate` (target units per 1 source unit). */
  function convertMinor(amount, from, to, rate) {
    if (from === to) return amount;
    var r = Number(rate);
    if (!isFinite(r) || r <= 0) return NaN;
    return Math.round((amount / pow10(digitsOf(from))) * r * pow10(digitsOf(to)));
  }

  /* Largest-remainder allocation: splits integer `total` across non-negative `weights`; result sums exactly to total. */
  function allocate(total, weights) {
    var sum = 0, i;
    for (i = 0; i < weights.length; i++) sum += weights[i];
    if (!(sum > 0)) throw new Error('Cannot split among zero weight');
    var base = [], fr = [], used = 0;
    for (i = 0; i < weights.length; i++) {
      var raw = (total * weights[i]) / sum;
      var fl = Math.floor(raw + 1e-9);
      base.push(fl);
      fr.push({ i: i, f: raw - fl });
      used += fl;
    }
    fr.sort(function (a, b) { return (b.f - a.f) || (a.i - b.i); });
    var rem = total - used;
    for (var k = 0; k < rem; k++) base[fr[k % fr.length].i] += 1;
    return base;
  }

  function sumValues(map) {
    var s = 0;
    Object.keys(map || {}).forEach(function (k) { s += map[k]; });
    return s;
  }

  function entries(map, pred) {
    return Object.keys(map || {}).filter(function (k) { return pred ? pred(map[k], k) : true; });
  }

  /* How much each member owes for an expense, in the expense's ORIGINAL currency minor units. */
  function owedOriginal(e) {
    var s = e.split || {};
    var out = {};
    var ids;
    if (s.type === 'exact') {
      Object.keys(s.values || {}).forEach(function (m) { if (s.values[m] > 0) out[m] = s.values[m]; });
      return out;
    }
    if (s.type === 'items') {
      var itemTotal = 0;
      (s.items || []).forEach(function (it) {
        var mem = it.members || [];
        if (!mem.length || !(it.amount > 0)) return;
        var parts = allocate(it.amount, mem.map(function () { return 1; }));
        mem.forEach(function (m, i) { out[m] = (out[m] || 0) + parts[i]; });
        itemTotal += it.amount;
      });
      var extra = s.extra || 0;
      var who = Object.keys(out);
      if (extra > 0 && who.length) {
        var ex = allocate(extra, who.map(function (m) { return out[m]; }));
        who.forEach(function (m, i) { out[m] += ex[i]; });
      }
      return out;
    }
    if (s.type === 'percent' || s.type === 'shares') {
      ids = entries(s.values, function (v) { return v > 0; });
      if (!ids.length) return out;
      var parts2 = allocate(e.amount, ids.map(function (m) { return s.values[m]; }));
      ids.forEach(function (m, i) { out[m] = parts2[i]; });
      return out;
    }
    // equal
    ids = entries(s.values, function (v) { return !!v; });
    if (!ids.length) return out;
    var p = allocate(e.amount, ids.map(function () { return 1; }));
    ids.forEach(function (m, i) { out[m] = p[i]; });
    return out;
  }

  function paidOriginal(e) {
    var out = {};
    Object.keys(e.paid || {}).forEach(function (m) { if (e.paid[m] > 0) out[m] = e.paid[m]; });
    return out;
  }

  function expenseTotalG(e, groupCur) {
    return convertMinor(e.amount, e.currency || groupCur, groupCur, e.rate);
  }

  /* Per-member paid/owed in GROUP currency minor units, summing exactly to the converted total. */
  function expenseShares(e, groupCur) {
    var total = expenseTotalG(e, groupCur);
    var paidO = paidOriginal(e), owedO = owedOriginal(e);
    var pIds = Object.keys(paidO), oIds = Object.keys(owedO);
    var paid = {}, owed = {};
    if (!isFinite(total) || !pIds.length || !oIds.length) return { total: isFinite(total) ? total : 0, paid: paid, owed: owed };
    var pa = allocate(total, pIds.map(function (m) { return paidO[m]; }));
    var oa = allocate(total, oIds.map(function (m) { return owedO[m]; }));
    pIds.forEach(function (m, i) { paid[m] = pa[i]; });
    oIds.forEach(function (m, i) { owed[m] = oa[i]; });
    return { total: total, paid: paid, owed: owed };
  }

  /* Returns a list of human-readable problems, or [] if the expense is valid. */
  function validateExpense(e, memberIds, groupCur) {
    var errs = [];
    var known = {};
    memberIds.forEach(function (m) { known[m] = true; });
    if (!e.desc || !String(e.desc).trim()) errs.push('Add a short description.');
    if (!(e.amount > 0)) errs.push('Enter an amount greater than zero.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date || '')) errs.push('Pick a valid date.');
    if (e.currency !== groupCur) {
      if (!(Number(e.rate) > 0)) errs.push('Enter the exchange rate to ' + groupCur + '.');
    }
    var paid = paidOriginal(e);
    if (!Object.keys(paid).length) errs.push('Choose who paid.');
    else if (sumValues(paid) !== e.amount) errs.push('Payer amounts must add up to the total.');
    Object.keys(paid).forEach(function (m) { if (!known[m]) errs.push('A payer is not in this group.'); });
    var s = e.split || {};
    var vals = s.values || {};
    if (s.type === 'equal') {
      if (!entries(vals, function (v) { return !!v; }).length) errs.push('Pick at least one person to split with.');
    } else if (s.type === 'exact') {
      if (sumValues(vals) !== e.amount) errs.push('Exact amounts must add up to the total.');
    } else if (s.type === 'percent') {
      var t = 0; Object.keys(vals).forEach(function (m) { t += vals[m]; });
      if (Math.abs(t - 100) > 0.005) errs.push('Percentages must add up to 100%.');
    } else if (s.type === 'shares') {
      if (!(entries(vals, function (v) { return v > 0; }).length)) errs.push('Give at least one person a share.');
    } else if (s.type === 'items') {
      var items = s.items || [];
      if (!items.length) errs.push('Add at least one item.');
      var sum = 0;
      items.forEach(function (it) {
        if (!(it.amount > 0)) errs.push('Every item needs an amount.');
        if (!(it.members || []).length) errs.push('Every item needs at least one person.');
        sum += it.amount || 0;
      });
      if (sum + (s.extra || 0) !== e.amount) errs.push('Items plus tax/tip must equal the total.');
    } else errs.push('Choose how to split.');
    var who = [].concat(Object.keys(vals), (s.items || []).reduce(function (a, it) { return a.concat(it.members || []); }, []));
    who.forEach(function (m) { if (!known[m]) errs.push('Someone in the split is not in this group.'); });
    return errs.filter(function (x, i) { return errs.indexOf(x) === i; });
  }

  function liveExpenses(group) { return (group.expenses || []).filter(function (e) { return !e.deleted; }); }
  function liveSettlements(group, status) {
    return (group.settlements || []).filter(function (s) { return !s.deleted && (!status || s.status === status); });
  }

  /* Net position per member in group currency. Positive = is owed money. Negative = owes money. */
  function computeNet(group) {
    var net = {};
    (group.members || []).forEach(function (m) { net[m.id] = 0; });
    liveExpenses(group).forEach(function (e) {
      var sh = expenseShares(e, group.currency);
      Object.keys(sh.paid).forEach(function (m) { net[m] = (net[m] || 0) + sh.paid[m]; });
      Object.keys(sh.owed).forEach(function (m) { net[m] = (net[m] || 0) - sh.owed[m]; });
    });
    liveSettlements(group, 'confirmed').forEach(function (s) {
      net[s.from] = (net[s.from] || 0) + s.amount;
      net[s.to] = (net[s.to] || 0) - s.amount;
    });
    (group.carry || []).forEach(function (c) {
      net[c.from] = (net[c.from] || 0) - c.amount;
      net[c.to] = (net[c.to] || 0) + c.amount;
    });
    return net;
  }

  /* Direct pair-by-pair debts (no simplification). Returns transfers [{from,to,amount}] with amount>0. */
  function computePairwise(group) {
    var pair = {};
    function add(a, b, amt) {
      if (a === b || !amt) return;
      pair[a] = pair[a] || {};
      pair[a][b] = (pair[a][b] || 0) + amt;
    }
    liveExpenses(group).forEach(function (e) {
      var sh = expenseShares(e, group.currency);
      var payers = Object.keys(sh.paid);
      if (!payers.length) return;
      var weights = payers.map(function (p) { return sh.paid[p]; });
      Object.keys(sh.owed).forEach(function (d) {
        var parts = allocate(sh.owed[d], weights);
        payers.forEach(function (p, i) { add(d, p, parts[i]); });
      });
    });
    liveSettlements(group, 'confirmed').forEach(function (s) { add(s.from, s.to, -s.amount); });
    (group.carry || []).forEach(function (c) { add(c.from, c.to, c.amount); });
    var out = [], seen = {};
    Object.keys(pair).forEach(function (a) {
      Object.keys(pair[a]).forEach(function (b) {
        var key = a < b ? a + '|' + b : b + '|' + a;
        if (seen[key]) return;
        seen[key] = true;
        var ab = (pair[a] && pair[a][b]) || 0;
        var ba = (pair[b] && pair[b][a]) || 0;
        var d = ab - ba;
        if (d > 0) out.push({ from: a, to: b, amount: d });
        else if (d < 0) out.push({ from: b, to: a, amount: -d });
      });
    });
    return out.sort(function (x, y) { return y.amount - x.amount; });
  }

  /* Turn net positions into the fewest sensible payments. */
  function simplifyDebts(net) {
    var cred = [], deb = [], out = [];
    Object.keys(net).forEach(function (id) {
      if (net[id] > 0) cred.push({ id: id, amt: net[id] });
      else if (net[id] < 0) deb.push({ id: id, amt: -net[id] });
    });
    // Pass 1: exact matches settle in a single payment each.
    for (var i = deb.length - 1; i >= 0; i--) {
      var j = -1;
      for (var k = 0; k < cred.length; k++) { if (cred[k].amt === deb[i].amt) { j = k; break; } }
      if (j >= 0) {
        out.push({ from: deb[i].id, to: cred[j].id, amount: deb[i].amt });
        deb.splice(i, 1); cred.splice(j, 1);
      }
    }
    // Pass 2: greedy largest-with-largest.
    deb.sort(function (a, b) { return b.amt - a.amt || (a.id < b.id ? -1 : 1); });
    cred.sort(function (a, b) { return b.amt - a.amt || (a.id < b.id ? -1 : 1); });
    var di = 0, ci = 0;
    while (di < deb.length && ci < cred.length) {
      var pay = Math.min(deb[di].amt, cred[ci].amt);
      if (pay > 0) out.push({ from: deb[di].id, to: cred[ci].id, amount: pay });
      deb[di].amt -= pay; cred[ci].amt -= pay;
      if (deb[di].amt === 0) di++;
      if (cred[ci].amt === 0) ci++;
    }
    return out.sort(function (x, y) { return y.amount - x.amount; });
  }

  /* The payments still needed to settle the group, honouring the group's simplify setting. */
  function outstanding(group) {
    return group.simplify === false ? computePairwise(group) : simplifyDebts(computeNet(group));
  }

  function isSettled(group) { return outstanding(group).length === 0; }

  function groupTotal(group) {
    return liveExpenses(group).reduce(function (a, e) {
      var t = expenseTotalG(e, group.currency);
      return a + (isFinite(t) ? t : 0);
    }, 0);
  }

  /* ---------- Cycle (month) helpers ---------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function todayStr(d) { d = d || new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function monthKey(d) { d = d || new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1); }
  function monthLabel(key) {
    var p = String(key).split('-');
    var names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return (names[parseInt(p[1], 10) - 1] || key) + ' ' + p[0];
  }
  function monthEnded(group, now) { return monthKey(now || new Date()) > group.cycleKey; }

  /* Wipe a cycle. mode: 'carry' keeps unsettled balances as opening debts; 'forgive' drops them. */
  function wipeCycle(group, mode, now) {
    var carry = [];
    if (mode === 'carry') {
      carry = outstanding(group).map(function (t) { return { id: 'c' + t.from + t.to, from: t.from, to: t.to, amount: t.amount }; });
    }
    group.expenses = [];
    group.settlements = [];
    group.carry = carry;
    group.cycleKey = monthKey(now || new Date());
    group.epoch = (group.epoch || 0) + 1;
    group.updatedAt = (now || new Date()).getTime();
    return group;
  }

  /* ---------- UPI ---------- */
  var UPI_RE = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z][a-zA-Z0-9.-]{1,48}$/;
  function isValidUpi(v) { return typeof v === 'string' && UPI_RE.test(v.trim()); }

  function buildUpiLink(opts) {
    if (!isValidUpi(opts.vpa)) return null;
    if (!(opts.amountMinor > 0)) return null;
    var amt = toDecimal(opts.amountMinor, 'INR');
    var name = String(opts.name || '').replace(/[^\w .'-]/g, '').slice(0, 40);
    var note = String(opts.note || '').replace(/[^\w .,'-]/g, '').slice(0, 60);
    var q = 'pa=' + encodeURIComponent(opts.vpa.trim()) +
      '&pn=' + encodeURIComponent(name) +
      '&am=' + encodeURIComponent(amt) +
      '&cu=INR' +
      (note ? '&tn=' + encodeURIComponent(note) : '');
    return 'upi://pay?' + q;
  }

  /* ---------- CSV ---------- */
  function csvCell(v) {
    var s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // neutralise spreadsheet formula injection
    if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function toCSV(rows) { return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n'; }

  function memberName(group, id) {
    var m = (group.members || []).filter(function (x) { return x.id === id; })[0];
    return m ? m.name : 'Unknown';
  }

  function expensesCSV(group) {
    var cur = group.currency;
    var rows = [['Date', 'Description', 'Category', 'Total (' + cur + ')', 'Original amount', 'Original currency', 'Paid by', 'Split', 'Note']
      .concat(group.members.map(function (m) { return m.name + ' owes (' + cur + ')'; }))];
    liveExpenses(group).slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).forEach(function (e) {
      var sh = expenseShares(e, cur);
      rows.push([
        e.date, e.desc, e.category || 'other', toDecimal(sh.total, cur), toDecimal(e.amount, e.currency || cur), e.currency || cur,
        Object.keys(sh.paid).map(function (m) { return memberName(group, m); }).join(' + '),
        (e.split && e.split.type) || '', e.note || ''
      ].concat(group.members.map(function (m) { return toDecimal(sh.owed[m.id] || 0, cur); })));
    });
    return toCSV(rows);
  }

  function settlementsCSV(group) {
    var cur = group.currency;
    var rows = [['Date', 'From', 'To', 'Amount (' + cur + ')', 'Status', 'Method']];
    liveSettlements(group).forEach(function (s) {
      rows.push([s.date || '', memberName(group, s.from), memberName(group, s.to), toDecimal(s.amount, cur), s.status, s.method || '']);
    });
    return toCSV(rows);
  }

  /* ---------- Receipt text parsing (works on OCR output) ---------- */
  var SKIP_LINE = /(sub\s*-?total|grand\s*total|total|balance|change|cash|card|upi|round(ing)?\s*off|amount\s*due|tendered|paid|thank|invoice|bill\s*no|gstin|phone|tel|date|time|table|server|order|token|qty|rate\b)/i;
  var TAX_LINE = /(cgst|sgst|igst|gst|vat|tax|service\s*(charge|fee)|s\.?\s*charge|tip|packing|delivery|convenience)/i;

  function parseReceiptText(text, cur) {
    var items = [], extra = 0, total = null;
    var d = digitsOf(cur || 'INR');
    var priceRe = new RegExp('(?:\\u20B9|rs\\.?|inr)?\\s*(\\d{1,3}(?:,\\d{3})*|\\d+)(?:[.,](\\d{1,2}))?\\s*$', 'i');
    String(text || '').split(/\r?\n/).forEach(function (raw) {
      var line = raw.replace(/\s+/g, ' ').trim();
      if (line.length < 3) return;
      var m = line.match(priceRe);
      if (!m) return;
      var whole = m[1].replace(/,/g, '');
      var frac = m[2] || '';
      if (d === 2 && frac.length === 1) frac = frac + '0';
      if (d === 2 && !frac && /[a-z]/i.test(line.slice(0, m.index)) === false) return;
      var minor = parseInt(whole + (d ? (frac || '00').slice(0, d).padEnd(d, '0') : ''), 10);
      if (!isFinite(minor) || minor <= 0) return;
      var label = line.slice(0, m.index).replace(/[\s:.\-x*@]+$/i, '').trim();
      if (/^(grand\s*)?total|net\s*(amount|payable)|amount\s*payable|bill\s*amount/i.test(label) && !/sub/i.test(label)) {
        if (total === null || minor > total) total = minor;
        return;
      }
      if (TAX_LINE.test(label)) { extra += minor; return; }
      if (SKIP_LINE.test(label) || label.length < 2) return;
      label = label.replace(/^\d+\s*[x*]?\s*/, '').replace(/\s+\d+$/, '').trim();
      if (label.length < 2) return;
      items.push({ name: label.slice(0, 60), amount: minor });
    });
    return { items: items, extra: extra, total: total };
  }

  /* ---------- Share / merge ---------- */
  function mergeById(local, incoming) {
    var byId = {};
    (local || []).forEach(function (x) { byId[x.id] = x; });
    (incoming || []).forEach(function (x) {
      var cur = byId[x.id];
      if (!cur || (x.updatedAt || 0) > (cur.updatedAt || 0)) byId[x.id] = x;
    });
    return Object.keys(byId).map(function (k) { return byId[k]; });
  }

  /* Merge another device's copy of a group into ours.
   * Returns {action:'merged'|'replaced'|'ignored'|'new', group}. A higher `epoch` means that side
   * already wiped the cycle, so older data must never resurrect it. */
  function mergeGroup(local, incoming) {
    if (!local) return { action: 'new', group: incoming };
    if (local.id !== incoming.id) return { action: 'ignored', group: local, reason: 'different group' };
    var le = local.epoch || 0, ie = incoming.epoch || 0;
    if (ie < le) return { action: 'ignored', group: local, reason: 'older cycle' };
    if (ie > le) return { action: 'replaced', group: incoming };
    var g = JSON.parse(JSON.stringify(local));
    g.members = mergeById(local.members, incoming.members);
    g.expenses = mergeById(local.expenses, incoming.expenses);
    g.settlements = mergeById(local.settlements, incoming.settlements);
    g.expenses.forEach(function (e) {
      var a = (local.expenses.filter(function (x) { return x.id === e.id; })[0] || {}).comments || [];
      var b = (incoming.expenses.filter(function (x) { return x.id === e.id; })[0] || {}).comments || [];
      e.comments = mergeById(a, b);
    });
    g.name = (incoming.updatedAt || 0) > (local.updatedAt || 0) ? incoming.name : local.name;
    g.updatedAt = Math.max(local.updatedAt || 0, incoming.updatedAt || 0);
    return { action: 'merged', group: g };
  }

  function sanitizeText(s, max) {
    return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 200);
  }

  /* Defensive validation of a group object that came from outside (import/share link). */
  function sanitizeGroup(g) {
    if (!g || typeof g !== 'object' || typeof g.id !== 'string' || !Array.isArray(g.members)) return null;
    var cur = CURRENCIES[g.currency] ? g.currency : 'INR';
    var out = {
      id: sanitizeText(g.id, 64), name: sanitizeText(g.name, 60) || 'Group', emoji: sanitizeText(g.emoji, 8) || '👥',
      currency: cur, simplify: g.simplify !== false, cycleKey: /^\d{4}-\d{2}$/.test(g.cycleKey) ? g.cycleKey : monthKey(),
      epoch: Number.isInteger(g.epoch) && g.epoch >= 0 ? g.epoch : 0, updatedAt: Number(g.updatedAt) || 0,
      createdAt: Number(g.createdAt) || Date.now(),
      members: [], expenses: [], settlements: [], carry: []
    };
    var ids = {};
    g.members.slice(0, 50).forEach(function (m) {
      if (!m || typeof m.id !== 'string') return;
      var id = sanitizeText(m.id, 64);
      ids[id] = true;
      out.members.push({ id: id, name: sanitizeText(m.name, 40) || 'Member', upi: isValidUpi(m.upi || '') ? m.upi.trim() : '' });
    });
    function int(n) { return Number.isSafeInteger(n) ? n : 0; }
    (g.expenses || []).slice(0, 5000).forEach(function (e) {
      if (!e || typeof e.id !== 'string') return;
      var s = e.split || {};
      var clean = {
        id: sanitizeText(e.id, 64), desc: sanitizeText(e.desc, 120), amount: int(e.amount), currency: CURRENCIES[e.currency] ? e.currency : cur,
        rate: Number(e.rate) > 0 ? Number(e.rate) : 1, date: /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : todayStr(),
        category: CATEGORIES.some(function (c) { return c.id === e.category; }) ? e.category : 'other', note: sanitizeText(e.note, 300),
        paid: {}, split: { type: ['equal', 'exact', 'percent', 'shares', 'items'].indexOf(s.type) >= 0 ? s.type : 'equal', values: {}, items: [], extra: int(s.extra) },
        comments: [], hasReceipt: !!e.hasReceipt, deleted: !!e.deleted, createdAt: Number(e.createdAt) || 0, updatedAt: Number(e.updatedAt) || 0
      };
      Object.keys(e.paid || {}).forEach(function (m) { if (ids[m]) clean.paid[m] = int(e.paid[m]); });
      Object.keys(s.values || {}).forEach(function (m) { if (ids[m]) clean.split.values[m] = Number(s.values[m]) || 0; });
      (s.items || []).slice(0, 200).forEach(function (it) {
        if (!it) return;
        clean.split.items.push({ id: sanitizeText(it.id, 64), name: sanitizeText(it.name, 60), amount: int(it.amount), members: (it.members || []).filter(function (m) { return ids[m]; }) });
      });
      (e.comments || []).slice(0, 200).forEach(function (c) {
        if (c && typeof c.id === 'string') clean.comments.push({ id: sanitizeText(c.id, 64), by: ids[c.by] ? c.by : '', text: sanitizeText(c.text, 500), ts: Number(c.ts) || 0, updatedAt: Number(c.updatedAt) || Number(c.ts) || 0 });
      });
      out.expenses.push(clean);
    });
    (g.settlements || []).slice(0, 5000).forEach(function (s) {
      if (!s || typeof s.id !== 'string' || !ids[s.from] || !ids[s.to] || s.from === s.to) return;
      out.settlements.push({
        id: sanitizeText(s.id, 64), from: s.from, to: s.to, amount: int(s.amount), status: s.status === 'confirmed' ? 'confirmed' : 'pending',
        method: sanitizeText(s.method, 20), date: /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? s.date : todayStr(), deleted: !!s.deleted, updatedAt: Number(s.updatedAt) || 0
      });
    });
    (g.carry || []).slice(0, 500).forEach(function (c) {
      if (c && ids[c.from] && ids[c.to] && c.from !== c.to && Number.isSafeInteger(c.amount) && c.amount > 0) out.carry.push({ id: sanitizeText(c.id, 64), from: c.from, to: c.to, amount: c.amount });
    });
    return out;
  }

  return {
    CURRENCIES: CURRENCIES, CATEGORIES: CATEGORIES,
    guessCategory: guessCategory, digitsOf: digitsOf,
    parseAmount: parseAmount, formatMoney: formatMoney, toDecimal: toDecimal, convertMinor: convertMinor,
    allocate: allocate, owedOriginal: owedOriginal, paidOriginal: paidOriginal, expenseShares: expenseShares, expenseTotalG: expenseTotalG,
    validateExpense: validateExpense, liveExpenses: liveExpenses, liveSettlements: liveSettlements,
    computeNet: computeNet, computePairwise: computePairwise, simplifyDebts: simplifyDebts, outstanding: outstanding,
    isSettled: isSettled, groupTotal: groupTotal,
    todayStr: todayStr, monthKey: monthKey, monthLabel: monthLabel, monthEnded: monthEnded, wipeCycle: wipeCycle,
    isValidUpi: isValidUpi, buildUpiLink: buildUpiLink,
    toCSV: toCSV, expensesCSV: expensesCSV, settlementsCSV: settlementsCSV,
    parseReceiptText: parseReceiptText, mergeGroup: mergeGroup, sanitizeGroup: sanitizeGroup, sanitizeText: sanitizeText
  };
});
