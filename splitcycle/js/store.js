/* Hisaab storage layer: localStorage state, IndexedDB receipts, exchange rates, share codes. No API keys anywhere. */
(function (root) {
  'use strict';
  var C = root.Core;
  var KEY = 'hisaab.v1', UNDO_KEY = 'hisaab.undo', RATE_KEY = 'hisaab.rates';

  function uid() {
    var a = new Uint8Array(9);
    (root.crypto || root.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return b.toString(36).padStart(2, '0'); }).join('').slice(0, 14);
  }

  function defaults() {
    return { v: 1, settings: { theme: 'system', currency: 'INR', liveRates: true }, me: {}, groups: [] };
  }

  var state = defaults();
  var listeners = [];
  var saveTimer = null;
  var lastError = null;

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { lastError = 'Storage is blocked in this browser. Data will not be saved.'; return state; }
    if (!raw) return state;
    try {
      var parsed = JSON.parse(raw);
      var next = defaults();
      next.settings = Object.assign(next.settings, parsed.settings || {});
      if (!C.CURRENCIES[next.settings.currency]) next.settings.currency = 'INR';
      next.me = parsed.me && typeof parsed.me === 'object' ? parsed.me : {};
      next.groups = (parsed.groups || []).map(C.sanitizeGroup).filter(Boolean);
      state = next;
    } catch (e) {
      try { localStorage.setItem(KEY + '.corrupt', raw); } catch (e2) { /* ignore */ }
      lastError = 'Saved data could not be read. A copy was kept aside and a fresh start was made.';
      state = defaults();
    }
    return state;
  }

  function persistNow() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      lastError = null;
      return true;
    } catch (e) {
      lastError = 'Could not save: browser storage is full or blocked. Export a backup now.';
      listeners.forEach(function (fn) { fn('error', lastError); });
      return false;
    }
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistNow, 120);
  }
  function flush() { clearTimeout(saveTimer); return persistNow(); }
  function onChange(fn) { listeners.push(fn); }
  function emit() { listeners.forEach(function (fn) { fn('change'); }); }
  function commit() { save(); emit(); }

  function getState() { return state; }
  function setState(s) { state = s; commit(); }
  function group(id) { return state.groups.filter(function (g) { return g.id === id; })[0] || null; }
  function touch(g) { g.updatedAt = Date.now(); }

  function newGroup(o) {
    var g = {
      id: uid(), name: C.sanitizeText(o.name, 60) || 'New group', emoji: o.emoji || '👥',
      currency: C.CURRENCIES[o.currency] ? o.currency : 'INR', simplify: true,
      cycleKey: C.monthKey(), epoch: 0, createdAt: Date.now(), updatedAt: Date.now(),
      members: (o.members || []).map(function (m) { return { id: uid(), name: C.sanitizeText(m.name, 40), upi: m.upi || '' }; }),
      expenses: [], settlements: [], carry: []
    };
    state.groups.push(g);
    commit();
    return g;
  }

  /* ---------- Undo snapshot for a wiped cycle (optional, expires) ---------- */
  function saveUndo(g, days) {
    try {
      localStorage.setItem(UNDO_KEY + '.' + g.id, JSON.stringify({ expires: Date.now() + days * 86400000, group: g }));
    } catch (e) { /* too big or blocked: fine, the wipe still works */ }
  }
  function getUndo(groupId) {
    try {
      var raw = localStorage.getItem(UNDO_KEY + '.' + groupId);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || o.expires < Date.now()) { localStorage.removeItem(UNDO_KEY + '.' + groupId); return null; }
      var g = C.sanitizeGroup(o.group);
      return g ? { expires: o.expires, group: g } : null;
    } catch (e) { return null; }
  }
  function clearUndo(groupId) { try { localStorage.removeItem(UNDO_KEY + '.' + groupId); } catch (e) { /* ignore */ } }
  function purgeExpiredUndo() {
    try {
      var drop = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(UNDO_KEY + '.') === 0) {
          var o = null;
          try { o = JSON.parse(localStorage.getItem(k)); } catch (e) { /* corrupt */ }
          if (!o || o.expires < Date.now()) drop.push(k);
        }
      }
      drop.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) { /* ignore */ }
  }

  /* ---------- Receipts in IndexedDB (kept out of localStorage so quota stays small) ---------- */
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve, reject) {
      if (!root.indexedDB) return reject(new Error('IndexedDB unavailable'));
      var req = root.indexedDB.open('hisaab-receipts', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('receipts', { keyPath: 'key' }); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (resolve, reject) {
        var t = d.transaction('receipts', mode);
        var store = t.objectStore('receipts');
        var out = fn(store);
        t.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : undefined); };
        t.onerror = function () { reject(t.error); };
        t.onabort = function () { reject(t.error); };
      });
    });
  }
  function putReceipt(groupId, expenseId, blob) { return tx('readwrite', function (s) { return s.put({ key: groupId + '/' + expenseId, groupId: groupId, blob: blob }); }); }
  function getReceipt(groupId, expenseId) { return tx('readonly', function (s) { return s.get(groupId + '/' + expenseId); }).then(function (r) { return r ? r.blob : null; }); }
  function deleteReceipt(groupId, expenseId) { return tx('readwrite', function (s) { return s.delete(groupId + '/' + expenseId); }); }
  function deleteGroupReceipts(groupId) {
    return db().then(function (d) {
      return new Promise(function (resolve, reject) {
        var t = d.transaction('receipts', 'readwrite');
        var s = t.objectStore('receipts');
        var cur = s.openCursor();
        cur.onsuccess = function () {
          var c = cur.result;
          if (c) { if (c.value.groupId === groupId) c.delete(); c.continue(); }
        };
        t.oncomplete = function () { resolve(); };
        t.onerror = function () { reject(t.error); };
      });
    });
  }

  /* ---------- Exchange rates (free public endpoints, no key). Cached per day; manual entry always works. ---------- */
  function readRateCache() {
    try { return JSON.parse(localStorage.getItem(RATE_KEY)) || {}; } catch (e) { return {}; }
  }
  function cachedRate(from, to) {
    var c = readRateCache()[from + '>' + to];
    return c ? c : null;
  }
  function writeRate(from, to, rate) {
    var c = readRateCache();
    c[from + '>' + to] = { rate: rate, day: C.todayStr(), ts: Date.now() };
    try { localStorage.setItem(RATE_KEY, JSON.stringify(c)); } catch (e) { /* ignore */ }
  }
  function timeoutFetch(url, ms) {
    var ctl = new AbortController();
    var t = setTimeout(function () { ctl.abort(); }, ms);
    return fetch(url, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }).finally(function () { clearTimeout(t); });
  }
  function fetchRate(from, to) {
    if (from === to) return Promise.resolve({ rate: 1, source: 'same' });
    var cached = cachedRate(from, to);
    if (cached && cached.day === C.todayStr()) return Promise.resolve({ rate: cached.rate, source: 'cache' });
    var urls = [
      ['https://api.frankfurter.dev/v1/latest?base=' + from + '&symbols=' + to, function (j) { return j && j.rates && j.rates[to]; }],
      ['https://open.er-api.com/v6/latest/' + from, function (j) { return j && j.rates && j.rates[to]; }]
    ];
    function attempt(i) {
      if (i >= urls.length) {
        if (cached) return { rate: cached.rate, source: 'stale', day: cached.day };
        throw new Error('offline');
      }
      return timeoutFetch(urls[i][0], 6000).then(function (r) {
        if (!r.ok) throw new Error('http ' + r.status);
        return r.json();
      }).then(function (j) {
        var rate = Number(urls[i][1](j));
        if (!(rate > 0) || !isFinite(rate)) throw new Error('bad rate');
        writeRate(from, to, rate);
        return { rate: rate, source: 'live' };
      }).catch(function () { return attempt(i + 1); });
    }
    return Promise.resolve(attempt(0));
  }

  /* ---------- Share codes (a group snapshot packed into a link, QR or file) ---------- */
  function b64urlEncode(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlDecode(str) {
    var s = str.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function streamToBytes(readable) {
    return new Response(readable).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function encodeGroup(g) {
    var json = JSON.stringify({ hisaab: 1, group: g });
    var bytes = new TextEncoder().encode(json);
    if (typeof CompressionStream === 'undefined') return Promise.resolve('r.' + b64urlEncode(bytes));
    var cs = new CompressionStream('deflate-raw');
    var w = cs.writable.getWriter();
    w.write(bytes); w.close();
    return streamToBytes(cs.readable).then(function (z) { return 'z.' + b64urlEncode(z); });
  }
  function decodeGroup(code) {
    code = String(code || '').trim();
    var hash = code.indexOf('#g=');
    if (hash >= 0) code = code.slice(hash + 3);
    if (code.length > 4000000) return Promise.reject(new Error('Code is too large.'));
    var kind = code.slice(0, 2), body = code.slice(2);
    var bytes;
    try { bytes = b64urlDecode(body); } catch (e) { return Promise.reject(new Error('That code is not valid.')); }
    var p;
    if (kind === 'z.') {
      if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('This browser cannot open compressed codes.'));
      var ds = new DecompressionStream('deflate-raw');
      var w = ds.writable.getWriter();
      w.write(bytes); w.close();
      p = streamToBytes(ds.readable);
    } else if (kind === 'r.') p = Promise.resolve(bytes);
    else return Promise.reject(new Error('That code is not valid.'));
    return p.then(function (raw) {
      var obj = JSON.parse(new TextDecoder().decode(raw));
      var g = obj && obj.hisaab === 1 ? C.sanitizeGroup(obj.group) : null;
      if (!g) throw new Error('That does not look like a Hisaab group.');
      return g;
    }).catch(function (e) {
      throw new Error(e && /Hisaab|valid|large|browser/.test(e.message) ? e.message : 'That code could not be read.');
    });
  }

  root.Store = {
    uid: uid, load: load, save: save, flush: flush, commit: commit, onChange: onChange, emit: emit,
    getState: getState, setState: setState, group: group, touch: touch, newGroup: newGroup,
    saveUndo: saveUndo, getUndo: getUndo, clearUndo: clearUndo, purgeExpiredUndo: purgeExpiredUndo,
    putReceipt: putReceipt, getReceipt: getReceipt, deleteReceipt: deleteReceipt, deleteGroupReceipts: deleteGroupReceipts,
    fetchRate: fetchRate, cachedRate: cachedRate, encodeGroup: encodeGroup, decodeGroup: decodeGroup,
    lastError: function () { return lastError; }, defaults: defaults
  };
})(typeof self !== 'undefined' ? self : this);
