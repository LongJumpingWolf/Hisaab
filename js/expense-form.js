/* Hisaab expense form: add/edit with equal, exact, %, shares and itemised splits, multi-payer, currencies, receipt scan. */
(function (root) {
  'use strict';
  var C = root.Core, U = root.UI, S = root.Store, esc = U.esc;

  var TYPES = [['equal', 'Equally'], ['exact', 'Exact'], ['percent', '%'], ['shares', 'Shares'], ['items', 'By item']];

  function minorToStr(minor, cur) { return minor ? C.toDecimal(minor, cur) : ''; }

  function fresh(group) {
    var st = S.getState();
    var me = st.me[group.id];
    var payer = group.members.some(function (m) { return m.id === me; }) ? me : (group.members[0] && group.members[0].id);
    var eq = {};
    group.members.forEach(function (m) { eq[m.id] = true; });
    return {
      desc: '', amountStr: '', currency: group.currency, rateStr: '', date: C.todayStr(), category: 'other', catTouched: false, note: '',
      paidMode: 'single', payer: payer, paidStr: {}, splitType: 'equal', equal: eq, exactStr: {}, percentStr: {}, sharesStr: {},
      items: [], extraStr: '', receiptBlob: null, hasReceipt: false, removeReceipt: false, ocrBusy: false
    };
  }

  function fromExpense(group, e) {
    var d = fresh(group);
    var cur = e.currency || group.currency;
    d.desc = e.desc; d.amountStr = C.toDecimal(e.amount, cur); d.currency = cur;
    d.rateStr = cur !== group.currency ? String(e.rate) : '';
    d.date = e.date; d.category = e.category || 'other'; d.catTouched = true; d.note = e.note || '';
    var payers = Object.keys(e.paid || {});
    if (payers.length > 1) {
      d.paidMode = 'multi';
      payers.forEach(function (m) { d.paidStr[m] = C.toDecimal(e.paid[m], cur); });
    } else if (payers.length === 1) d.payer = payers[0];
    var s = e.split || { type: 'equal', values: {} };
    d.splitType = s.type;
    d.equal = {};
    if (s.type === 'equal') Object.keys(s.values || {}).forEach(function (m) { if (s.values[m]) d.equal[m] = true; });
    else group.members.forEach(function (m) { d.equal[m.id] = true; });
    if (s.type === 'exact') Object.keys(s.values).forEach(function (m) { d.exactStr[m] = C.toDecimal(s.values[m], cur); });
    if (s.type === 'percent') Object.keys(s.values).forEach(function (m) { d.percentStr[m] = String(s.values[m]); });
    if (s.type === 'shares') Object.keys(s.values).forEach(function (m) { d.sharesStr[m] = String(s.values[m]); });
    if (s.type === 'items') {
      d.items = (s.items || []).map(function (it) { return { id: it.id || S.uid(), name: it.name, amountStr: C.toDecimal(it.amount, cur), members: (it.members || []).slice() }; });
      d.extraStr = s.extra ? C.toDecimal(s.extra, cur) : '';
    }
    d.hasReceipt = !!e.hasReceipt;
    return d;
  }

  /* Turn the raw form state into an expense object (minor units). May contain NaN until valid. */
  function build(group, d, base) {
    var cur = d.currency;
    var itemsSum = 0;
    var items = d.items.map(function (it) {
      var a = C.parseAmount(it.amountStr, cur);
      if (isFinite(a)) itemsSum += a;
      return { id: it.id, name: C.sanitizeText(it.name, 60) || 'Item', amount: isFinite(a) ? a : 0, members: it.members.slice() };
    });
    var extra = d.extraStr ? C.parseAmount(d.extraStr, cur) : 0;
    if (!isFinite(extra)) extra = 0;
    var amount = d.splitType === 'items' ? itemsSum + extra : C.parseAmount(d.amountStr, cur);
    if (!isFinite(amount)) amount = 0;

    var paid = {};
    if (d.paidMode === 'single') { if (d.payer && amount > 0) paid[d.payer] = amount; }
    else group.members.forEach(function (m) {
      var v = C.parseAmount(d.paidStr[m.id] || '', cur);
      if (isFinite(v) && v > 0) paid[m.id] = v;
    });

    var values = {};
    group.members.forEach(function (m) {
      if (d.splitType === 'equal') { if (d.equal[m.id]) values[m.id] = 1; }
      else if (d.splitType === 'exact') { var v = C.parseAmount(d.exactStr[m.id] || '', cur); if (isFinite(v) && v > 0) values[m.id] = v; }
      else if (d.splitType === 'percent') { var p = parseFloat(d.percentStr[m.id]); if (isFinite(p) && p > 0) values[m.id] = p; }
      else if (d.splitType === 'shares') { var sh = parseFloat(d.sharesStr[m.id]); if (isFinite(sh) && sh > 0) values[m.id] = sh; }
    });

    var now = Date.now();
    return {
      id: base ? base.id : S.uid(), desc: C.sanitizeText(d.desc, 120), amount: amount, currency: cur,
      rate: cur === group.currency ? 1 : Number(d.rateStr), date: d.date, category: d.category, note: C.sanitizeText(d.note, 300),
      paid: paid, split: { type: d.splitType, values: values, items: d.splitType === 'items' ? items : [], extra: d.splitType === 'items' ? extra : 0 },
      comments: base ? base.comments || [] : [], hasReceipt: (d.hasReceipt && !d.removeReceipt) || !!d.receiptBlob,
      deleted: false, createdAt: base ? base.createdAt : now, updatedAt: now
    };
  }

  /* ---------- image + OCR helpers ---------- */
  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('That file is not a readable image.')); };
      img.src = url;
    });
  }
  function scaled(img, max, type, q) {
    var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    return new Promise(function (resolve) { cv.toBlob(function (b) { resolve({ blob: b, canvas: cv }); }, type || 'image/jpeg', q || 0.72); });
  }

  var ocrScriptPromise = null;
  function loadOcrScript() {
    if (root.Tesseract) return Promise.resolve();
    if (location.protocol === 'file:') return Promise.reject(new Error('Receipt scanning needs the site to be served over http(s). Open it with the included start script or host it.'));
    if (ocrScriptPromise) return ocrScriptPromise;
    ocrScriptPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'vendor/ocr/tesseract.min.js';
      s.onload = function () { resolve(); };
      s.onerror = function () { ocrScriptPromise = null; reject(new Error('Could not load the scanner.')); };
      document.head.appendChild(s);
    });
    return ocrScriptPromise;
  }
  function recognize(canvas, onProgress) {
    return loadOcrScript().then(function () {
      return root.Tesseract.createWorker('eng', 1, {
        workerPath: 'vendor/ocr/worker.min.js', corePath: 'vendor/ocr/core', langPath: 'vendor/ocr/lang',
        workerBlobURL: false, gzip: true,
        logger: function (m) { if (m && m.status === 'recognizing text' && onProgress) onProgress(m.progress); }
      });
    }).then(function (worker) {
      return worker.recognize(canvas).then(function (res) {
        return worker.terminate().then(function () { return res.data.text; }, function () { return res.data.text; });
      }, function (err) { worker.terminate(); throw err; });
    });
  }

  /* ---------- the form ---------- */
  function open(group, o) {
    o = o || {};
    var editing = o.expense || null;
    var d = editing ? fromExpense(group, editing) : fresh(group);
    var pendingCanvas = null;
    var rateReq = 0;
    var saving = false;
    var api;

    function symbol(cur) { return (C.CURRENCIES[cur] || { symbol: cur + ' ' }).symbol.trim(); }

    function curOptions() {
      return Object.keys(C.CURRENCIES).map(function (k) {
        return '<option value="' + k + '"' + (k === d.currency ? ' selected' : '') + '>' + k + ' · ' + esc(C.CURRENCIES[k].name) + '</option>';
      }).join('');
    }
    function catOptions() {
      return C.CATEGORIES.map(function (c) { return '<option value="' + c.id + '"' + (c.id === d.category ? ' selected' : '') + '>' + esc(c.label) + '</option>'; }).join('');
    }
    function memberOptions() {
      return group.members.map(function (m) { return '<option value="' + esc(m.id) + '"' + (m.id === d.payer ? ' selected' : '') + '>' + esc(m.name) + '</option>'; }).join('');
    }

    function mainHtml() {
      var foreign = d.currency !== group.currency;
      var itemsMode = d.splitType === 'items';
      return '' +
        '<div id="ef-errors" class="errors" hidden></div>' +
        '<div class="field amount-primary"><label for="ef-amt">Amount</label><div class="input-money"><span id="ef-sym">' + esc(symbol(d.currency)) + '</span>' +
          '<input id="ef-amt" data-f="amount" inputmode="decimal" autocomplete="off" placeholder="0.00" value="' + esc(d.amountStr) + '"' + (itemsMode ? ' readonly aria-describedby="ef-amt-note"' : '') + '></div>' +
          (itemsMode ? '<div class="hint" id="ef-amt-note">Calculated from the items below.</div>' : '') + '</div>' +
        '<div class="field"><label for="ef-desc">What was it for?</label><input class="input" id="ef-desc" data-f="desc" maxlength="120" autocomplete="off" placeholder="Dinner, groceries, taxi…" value="' + esc(d.desc) + '"></div>' +
        '<div class="grid2">' +
          '<div class="field"><label for="ef-cur">Currency</label><select class="select" id="ef-cur" data-f="currency">' + curOptions() + '</select></div>' +
          '<div class="field"><label for="ef-date">Date</label><input class="input" type="date" id="ef-date" data-f="date" value="' + esc(d.date) + '"></div>' +
        '</div>' +
        '<div class="field" id="ef-rate-wrap"' + (foreign ? '' : ' hidden') + '><label for="ef-rate">Exchange rate (1 ' + esc(d.currency) + ' = ? ' + esc(group.currency) + ')</label>' +
          '<div class="row"><input class="input grow" id="ef-rate" data-f="rate" inputmode="decimal" autocomplete="off" value="' + esc(d.rateStr) + '">' +
          '<button type="button" class="btn btn-sm" data-act="rate-fetch">Get live rate</button></div>' +
          '<div class="hint" id="ef-rate-note"></div></div>' +
        '<div class="field"><label for="ef-cat">Category</label><select class="select" id="ef-cat" data-f="category">' + catOptions() + '</select></div>' +
        '<div class="stack-sm"><div class="label">Paid by</div><div id="ef-paid"></div></div>' +
        '<div class="stack-sm"><div class="label">Split</div>' +
          '<div class="seg" role="group" aria-label="Split method" id="ef-types"></div>' +
          '<div id="ef-split" class="stack-sm"></div></div>' +
        '<div class="field"><label for="ef-note">Note (optional)</label><textarea class="textarea" id="ef-note" data-f="note" maxlength="300">' + esc(d.note) + '</textarea></div>' +
        '<div class="stack-sm"><div class="label">Receipt</div><div id="ef-receipt"></div></div>';
    }

    function typesHtml() {
      return TYPES.map(function (t) { return '<button type="button" data-act="type" data-type="' + t[0] + '" aria-pressed="' + (d.splitType === t[0]) + '">' + t[1] + '</button>'; }).join('');
    }

    function paidHtml() {
      var h = '<div class="stack-sm">';
      if (d.paidMode === 'single') {
        h += '<select class="select" id="ef-payer" data-f="payer" aria-label="Who paid">' + memberOptions() + '</select>' +
          (group.members.length > 1 ? '<button type="button" class="btn btn-ghost btn-sm" data-act="paid-mode" data-mode="multi">Several people paid</button>' : '');
      } else {
        group.members.forEach(function (m) {
          h += '<div class="split-row"><div class="row">' + U.avatar(group, m.id, true) + '<span>' + esc(m.name) + '</span></div>' +
            '<div class="input-money"><span>' + esc(symbol(d.currency)) + '</span><input inputmode="decimal" data-paid="' + esc(m.id) + '" aria-label="Amount paid by ' + esc(m.name) + '" value="' + esc(d.paidStr[m.id] || '') + '" placeholder="0"></div></div>';
        });
        h += '<div class="remaining" id="ef-paid-rem"></div><button type="button" class="btn btn-ghost btn-sm" data-act="paid-mode" data-mode="single">One person paid</button>';
      }
      return h + '</div>';
    }

    function splitHtml() {
      var h = '';
      if (d.splitType === 'equal') {
        h += '<div class="row wrap"><button type="button" class="btn btn-ghost btn-sm" data-act="eq-all">Everyone</button><button type="button" class="btn btn-ghost btn-sm" data-act="eq-none">No one</button></div>';
        group.members.forEach(function (m) {
          h += '<label class="check"><input type="checkbox" data-eq="' + esc(m.id) + '"' + (d.equal[m.id] ? ' checked' : '') + '><span class="grow">' + U.avatar(group, m.id, true) + '<span>' + esc(m.name) + '</span></span><span class="part" data-part="' + esc(m.id) + '"></span></label>';
        });
      } else if (d.splitType === 'exact' || d.splitType === 'percent' || d.splitType === 'shares') {
        var attr = d.splitType === 'exact' ? 'data-ex' : d.splitType === 'percent' ? 'data-pc' : 'data-sh';
        var store = d.splitType === 'exact' ? d.exactStr : d.splitType === 'percent' ? d.percentStr : d.sharesStr;
        var unit = d.splitType === 'exact' ? esc(symbol(d.currency)) : d.splitType === 'percent' ? '%' : '×';
        group.members.forEach(function (m) {
          h += '<div class="split-row"><div class="row">' + U.avatar(group, m.id, true) + '<span>' + esc(m.name) + '</span><span class="part tiny muted" data-part="' + esc(m.id) + '"></span></div>' +
            '<div class="input-money"><span>' + unit + '</span><input inputmode="decimal" ' + attr + '="' + esc(m.id) + '" aria-label="' + esc(d.splitType) + ' for ' + esc(m.name) + '" value="' + esc(store[m.id] || '') + '" placeholder="0"></div></div>';
        });
        h += '<div class="remaining" id="ef-rem"></div>';
        if (d.splitType === 'shares') h += '<div class="hint">Shares are relative: 2 and 1 means one person pays twice as much as the other.</div>';
      } else {
        h += '<div class="stack-sm">';
        d.items.forEach(function (it) {
          h += '<div class="item-row" data-item-row="' + esc(it.id) + '"><div class="row">' +
            '<input class="input grow" data-item-name="' + esc(it.id) + '" maxlength="60" placeholder="Item name" aria-label="Item name" value="' + esc(it.name) + '">' +
            '<div class="input-money"><span>' + esc(symbol(d.currency)) + '</span><input inputmode="decimal" data-item-amt="' + esc(it.id) + '" aria-label="Item amount" value="' + esc(it.amountStr) + '" placeholder="0"></div>' +
            '<button type="button" class="icon-btn" data-act="del-item" data-item="' + esc(it.id) + '" aria-label="Remove item">' + U.ICON.trash + '</button></div>' +
            '<div class="chips" role="group" aria-label="Who shared this item">' +
            group.members.map(function (m) { return '<button type="button" class="chip" data-act="item-member" data-item="' + esc(it.id) + '" data-m="' + esc(m.id) + '" aria-pressed="' + (it.members.indexOf(m.id) >= 0) + '">' + esc(m.name) + '</button>'; }).join('') +
            '</div></div>';
        });
        h += '<div class="row wrap"><button type="button" class="btn btn-sm" data-act="add-item">' + U.ICON.plus + ' Add item</button>' +
          '<button type="button" class="btn btn-sm" data-act="all-items">Everyone shares every item</button></div>' +
          '<div class="field"><label for="ef-extra">Tax, service charge, tip (shared in proportion)</label><div class="input-money"><span>' + esc(symbol(d.currency)) + '</span><input id="ef-extra" inputmode="decimal" data-f="extra" value="' + esc(d.extraStr) + '" placeholder="0"></div></div>' +
          '<div class="remaining" id="ef-rem"></div></div>';
      }
      return h;
    }

    function receiptHtml() {
      var h = '<div class="stack-sm">';
      var has = (d.hasReceipt && !d.removeReceipt) || d.receiptBlob;
      h += '<div class="row wrap"><button type="button" class="btn btn-sm" data-act="pick-receipt">' + U.ICON.camera + (has ? ' Replace photo' : ' Add receipt photo') + '</button>';
      if (has) h += '<button type="button" class="btn btn-ghost btn-sm" data-act="remove-receipt">Remove</button>';
      if (pendingCanvas) h += '<button type="button" class="btn btn-saffron btn-sm" data-act="scan"' + (d.ocrBusy ? ' disabled' : '') + '>' + U.ICON.sparkle + ' Scan &amp; itemize</button>';
      h += '</div>';
      h += '<input type="file" id="ef-file" accept="image/*" hidden>';
      h += '<div class="hint" id="ef-ocr-note">' + (d.ocrBusy ? '<span class="spinner"></span> Reading the receipt on your device…' : 'Photos stay on this device. Scanning runs locally, nothing is uploaded.') + '</div>';
      return h + '</div>';
    }

    function render() {
      U.$('#ef-paid', api.el).innerHTML = paidHtml();
      U.$('#ef-types', api.el).innerHTML = typesHtml();
      U.$('#ef-split', api.el).innerHTML = splitHtml();
      U.$('#ef-receipt', api.el).innerHTML = receiptHtml();
      live();
    }

    function showRate() {
      var foreign = d.currency !== group.currency;
      U.$('#ef-rate-wrap', api.el).hidden = !foreign;
      var wrap = U.$('#ef-rate-wrap label', api.el);
      if (wrap) wrap.textContent = 'Exchange rate (1 ' + d.currency + ' = ? ' + group.currency + ')';
      U.$('#ef-sym', api.el).textContent = symbol(d.currency);
    }

    /* Recompute running totals and per-person previews without touching focused inputs. */
    function live() {
      var tmp = build(group, d, editing);
      var cur = d.currency;
      var total = tmp.amount;
      var foreign = d.currency !== group.currency;
      var noteEl = U.$('#ef-rate-note', api.el);
      if (noteEl && foreign) {
        var conv = C.convertMinor(total, cur, group.currency, Number(d.rateStr));
        noteEl.textContent = isFinite(conv) && total > 0 ? '≈ ' + C.formatMoney(conv, group.currency) + ' in ' + group.currency : '';
      }
      if (d.splitType === 'items') {
        var amtEl = U.$('#ef-amt', api.el);
        if (amtEl && document.activeElement !== amtEl) amtEl.value = total > 0 ? C.toDecimal(total, cur) : '';
        d.amountStr = total > 0 ? C.toDecimal(total, cur) : '';
        var r = U.$('#ef-rem', api.el);
        if (r) { r.textContent = 'Total ' + C.formatMoney(total, cur); r.className = 'remaining' + (total > 0 ? ' ok' : ''); }
      }
      if (d.paidMode === 'multi') {
        var left = total - Object.keys(tmp.paid).reduce(function (a, k) { return a + tmp.paid[k]; }, 0);
        var pr = U.$('#ef-paid-rem', api.el);
        if (pr) { pr.textContent = total > 0 ? (left === 0 ? 'Payments add up ✓' : (left > 0 ? C.formatMoney(left, cur) + ' still to assign' : C.formatMoney(-left, cur) + ' over')) : 'Enter the total first'; pr.className = 'remaining ' + (total > 0 && left === 0 ? 'ok' : 'bad'); }
      }
      var vals = tmp.split.values, ids = Object.keys(vals);
      var owed = {};
      try { if (total > 0 && (d.splitType !== 'exact' || true)) owed = C.owedOriginal(tmp); } catch (e) { owed = {}; }
      U.$$('[data-part]', api.el).forEach(function (el) {
        var id = el.getAttribute('data-part');
        el.textContent = owed[id] ? C.formatMoney(owed[id], cur) : '';
      });
      if (d.splitType === 'exact') {
        var sum = ids.reduce(function (a, k) { return a + vals[k]; }, 0), diff = total - sum;
        var el = U.$('#ef-rem', api.el);
        if (el) { el.textContent = total > 0 ? (diff === 0 ? 'Adds up to the total ✓' : (diff > 0 ? C.formatMoney(diff, cur) + ' left to assign' : C.formatMoney(-diff, cur) + ' over the total')) : 'Enter the total first'; el.className = 'remaining ' + (total > 0 && diff === 0 ? 'ok' : 'bad'); }
      } else if (d.splitType === 'percent') {
        var pct = ids.reduce(function (a, k) { return a + vals[k]; }, 0), pd = Math.round((100 - pct) * 100) / 100;
        var pe = U.$('#ef-rem', api.el);
        if (pe) { pe.textContent = Math.abs(pd) < 0.005 ? 'Adds up to 100% ✓' : (pd > 0 ? pd + '% left to assign' : (-pd) + '% over'); pe.className = 'remaining ' + (Math.abs(pd) < 0.005 ? 'ok' : 'bad'); }
      } else if (d.splitType === 'shares') {
        var se = U.$('#ef-rem', api.el);
        var shareSum = ids.reduce(function (a, k) { return a + vals[k]; }, 0);
        if (se) { se.textContent = shareSum > 0 ? shareSum + ' shares in total' : 'Give at least one person a share'; se.className = 'remaining ' + (shareSum > 0 ? 'ok' : 'bad'); }
      }
    }

    function showErrors(list) {
      var box = U.$('#ef-errors', api.el);
      if (!list.length) { box.hidden = true; box.innerHTML = ''; return; }
      box.hidden = false;
      box.innerHTML = '<ul>' + list.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
      box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    function fetchRate(manual) {
      if (d.currency === group.currency) return;
      var token = ++rateReq;
      var note = U.$('#ef-rate-note', api.el);
      var from = d.currency;
      var cached = S.cachedRate(from, group.currency);
      if (cached && !d.rateStr) { d.rateStr = String(cached.rate); U.$('#ef-rate', api.el).value = d.rateStr; }
      if (!S.getState().settings.liveRates && !manual) { live(); return; }
      if (note) note.textContent = 'Fetching today’s rate…';
      S.fetchRate(from, group.currency).then(function (r) {
        if (token !== rateReq || d.currency !== from) return;
        d.rateStr = String(Math.round(r.rate * 1e6) / 1e6);
        U.$('#ef-rate', api.el).value = d.rateStr;
        live();
        if (note && r.source === 'stale') note.textContent = 'Offline: using the last saved rate from ' + r.day + '. Edit it if needed.';
      }).catch(function () {
        if (token !== rateReq) return;
        if (note) note.textContent = 'Could not fetch a live rate. Type the rate you want to use.';
      });
    }

    function pickMember() { return group.members.map(function (m) { return m.id; }); }

    var body = '<form id="ef-form" novalidate>' + mainHtml() + '</form>';
    var foot = '<button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn btn-primary" id="ef-save">' + (editing ? 'Save changes' : 'Add expense') + '</button>';

    api = U.sheet({
      title: editing ? 'Edit expense' : 'Add expense', body: body, foot: foot,
      onClose: function (result) {
        if (typeof o.onClose === 'function') o.onClose(result);
      },
      onOpen: function (el, apiArg) {
        api = apiArg;
        var form = U.$('#ef-form', el);
        form.addEventListener('submit', function (e) { e.preventDefault(); });
        render();
        showRate();
        if (d.currency !== group.currency && !editing) fetchRate(false);
        if (!editing) setTimeout(function () { var f = U.$('#ef-amt', el); if (f) f.focus(); }, 60);

        el.addEventListener('input', function (e) {
          var t = e.target, v = t.value;
          if (t.matches('[data-f]')) {
            var f = t.getAttribute('data-f');
            if (f === 'desc') { d.desc = v; if (!d.catTouched) { d.category = C.guessCategory(v); U.$('#ef-cat', el).value = d.category; } }
            else if (f === 'amount') d.amountStr = v;
            else if (f === 'rate') d.rateStr = v;
            else if (f === 'date') d.date = v;
            else if (f === 'note') d.note = v;
            else if (f === 'extra') d.extraStr = v;
          } else if (t.matches('[data-ex]')) d.exactStr[t.getAttribute('data-ex')] = v;
          else if (t.matches('[data-pc]')) d.percentStr[t.getAttribute('data-pc')] = v;
          else if (t.matches('[data-sh]')) d.sharesStr[t.getAttribute('data-sh')] = v;
          else if (t.matches('[data-paid]')) d.paidStr[t.getAttribute('data-paid')] = v;
          else if (t.matches('[data-item-name]')) { var it = d.items.filter(function (x) { return x.id === t.getAttribute('data-item-name'); })[0]; if (it) it.name = v; }
          else if (t.matches('[data-item-amt]')) { var it2 = d.items.filter(function (x) { return x.id === t.getAttribute('data-item-amt'); })[0]; if (it2) it2.amountStr = v; }
          else return;
          live();
        });

        el.addEventListener('change', function (e) {
          var t = e.target;
          if (t.id === 'ef-cur') {
            d.currency = t.value; d.rateStr = '';
            showRate(); render();
            if (d.currency !== group.currency) fetchRate(false);
          } else if (t.id === 'ef-cat') { d.category = t.value; d.catTouched = true; }
          else if (t.id === 'ef-payer') d.payer = t.value;
          else if (t.matches('[data-eq]')) { d.equal[t.getAttribute('data-eq')] = t.checked; live(); }
          else if (t.id === 'ef-file') {
            var file = t.files && t.files[0];
            if (!file) return;
            if (file.size > 25 * 1024 * 1024) { U.toast('That image is too large (25 MB max).'); return; }
            loadImage(file).then(function (img) {
              return Promise.all([scaled(img, 1100, 'image/jpeg', 0.7), scaled(img, 2000, 'image/png')]);
            }).then(function (r) {
              d.receiptBlob = r[0].blob; d.removeReceipt = false; pendingCanvas = r[1].canvas;
              U.$('#ef-receipt', el).innerHTML = receiptHtml();
            }).catch(function (err) { U.toast(err.message || 'Could not read that image.'); });
          }
        });

        el.addEventListener('click', function (e) {
          var b = e.target.closest('[data-act]');
          if (!b || !el.contains(b)) return;
          var act = b.getAttribute('data-act');
          if (act === 'type') {
            var prev = d.splitType;
            d.splitType = b.getAttribute('data-type');
            if (d.splitType === 'items' && !d.items.length) d.items.push({ id: S.uid(), name: '', amountStr: '', members: pickMember() });
            if (prev === 'items' && d.splitType !== 'items') { /* keep amountStr as computed */ }
            U.$('#ef-amt', el).readOnly = d.splitType === 'items';
            var amtNote = U.$('#ef-amt-note', el);
            if (d.splitType === 'items' && !amtNote) { var n = document.createElement('div'); n.className = 'hint'; n.id = 'ef-amt-note'; n.textContent = 'Calculated from the items below.'; U.$('#ef-amt', el).closest('.field').appendChild(n); }
            if (d.splitType !== 'items' && amtNote) amtNote.remove();
            render();
          } else if (act === 'paid-mode') { d.paidMode = b.getAttribute('data-mode'); render(); }
          else if (act === 'eq-all') { group.members.forEach(function (m) { d.equal[m.id] = true; }); render(); }
          else if (act === 'eq-none') { d.equal = {}; render(); }
          else if (act === 'add-item') { d.items.push({ id: S.uid(), name: '', amountStr: '', members: pickMember() }); render(); var inputs = U.$$('[data-item-name]', el); if (inputs.length) inputs[inputs.length - 1].focus(); }
          else if (act === 'del-item') { var id = b.getAttribute('data-item'); d.items = d.items.filter(function (x) { return x.id !== id; }); render(); }
          else if (act === 'all-items') { d.items.forEach(function (it) { it.members = pickMember(); }); render(); }
          else if (act === 'item-member') {
            var it = d.items.filter(function (x) { return x.id === b.getAttribute('data-item'); })[0];
            var mid = b.getAttribute('data-m');
            if (it) { var i = it.members.indexOf(mid); if (i >= 0) it.members.splice(i, 1); else it.members.push(mid); b.setAttribute('aria-pressed', String(i < 0)); live(); }
          } else if (act === 'rate-fetch') fetchRate(true);
          else if (act === 'pick-receipt') U.$('#ef-file', el).click();
          else if (act === 'remove-receipt') { d.receiptBlob = null; pendingCanvas = null; d.removeReceipt = true; U.$('#ef-receipt', el).innerHTML = receiptHtml(); }
          else if (act === 'scan') {
            if (!pendingCanvas || d.ocrBusy) return;
            d.ocrBusy = true; U.$('#ef-receipt', el).innerHTML = receiptHtml();
            recognize(pendingCanvas, function (p) { var n = U.$('#ef-ocr-note', el); if (n) n.innerHTML = '<span class="spinner"></span> Reading the receipt… ' + Math.round(p * 100) + '%'; })
              .then(function (text) {
                var r = C.parseReceiptText(text, d.currency);
                d.ocrBusy = false;
                if (!r.items.length) {
                  U.$('#ef-receipt', el).innerHTML = receiptHtml();
                  U.toast('Could not find line items. Try a flatter, brighter photo, or add items by hand.');
                  return;
                }
                d.splitType = 'items';
                d.items = r.items.map(function (it) { return { id: S.uid(), name: it.name, amountStr: C.toDecimal(it.amount, d.currency), members: pickMember() }; });
                d.extraStr = r.extra ? C.toDecimal(r.extra, d.currency) : '';
                if (!d.desc) { d.desc = 'Receipt'; U.$('#ef-desc', el).value = d.desc; }
                U.$('#ef-amt', el).readOnly = true;
                render();
                U.toast('Found ' + r.items.length + ' item' + (r.items.length === 1 ? '' : 's') + '. Check names and amounts, then pick who shared what.');
              }).catch(function (err) {
                d.ocrBusy = false;
                U.$('#ef-receipt', el).innerHTML = receiptHtml();
                U.toast(err && err.message ? err.message : 'Scanning failed. You can still add items by hand.');
              });
          }
        });

        U.$('#ef-save', el).addEventListener('click', function () {
          // A rapid second tap must not build a second expense with a fresh ID.
          if (saving) return;
          saving = true;

          var ex = build(group, d, editing);
          var errs = C.validateExpense(ex, group.members.map(function (m) { return m.id; }), group.currency);
          if (errs.length) {
            saving = false;
            showErrors(errs);
            return;
          }

          showErrors([]);
          var saveButton = U.$('#ef-save', el);
          if (saveButton) {
            saveButton.disabled = true;
            saveButton.textContent = 'Saving…';
            saveButton.setAttribute('aria-busy', 'true');
          }
          var receipt = d.receiptBlob ? { blob: d.receiptBlob } : (d.removeReceipt ? { remove: true } : null);
          api.close();
          if (o.onSave) o.onSave(ex, receipt);
        });
      }
    });
    return api;
  }

  root.ExpenseForm = { open: open, build: build };
})(typeof self !== 'undefined' ? self : this);
