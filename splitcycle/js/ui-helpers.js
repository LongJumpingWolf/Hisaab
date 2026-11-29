/* Hisaab UI helpers: escaping, sheets (dialogs), toasts, downloads, QR, avatars, icons. */
(function (root) {
  'use strict';
  var C = root.Core;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"'`]/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[ch];
    });
  }

  function $(sel, rootEl) { return (rootEl || document).querySelector(sel); }
  function $$(sel, rootEl) { return Array.prototype.slice.call((rootEl || document).querySelectorAll(sel)); }

  /* CSP forbids inline style attributes, so dynamic sizes are carried in data-* and applied via the CSSOM. */
  function applyDyn(rootEl) {
    $$('[data-w]', rootEl).forEach(function (el) { el.style.width = el.getAttribute('data-w') + '%'; });
  }

  var ICON = {
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
    camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    download: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2"/></svg>',
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 001 1h8a1 1 0 001-1l1-12M9 7V4h6v3"/></svg>',
    edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9a2.1 2.1 0 00-3-3L5 17z"/></svg>',
    print: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V3h10v6M7 17H5a1 1 0 01-1-1v-5a2 2 0 012-2h12a2 2 0 012 2v5a1 1 0 01-1 1h-2M7 14h10v7H7z"/></svg>',
    sparkle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></svg>'
  };

  /* ---------- Toasts ---------- */
  function toast(msg, opts) {
    opts = opts || {};
    var host = $('#toasts');
    var el = document.createElement('div');
    el.className = 'toast';
    var span = document.createElement('span');
    span.textContent = msg;
    el.appendChild(span);
    var timer;
    function remove() { clearTimeout(timer); if (el.parentNode) el.parentNode.removeChild(el); }
    if (opts.action) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = opts.action;
      b.addEventListener('click', function () { remove(); if (opts.onAction) opts.onAction(); });
      el.appendChild(b);
    }
    host.appendChild(el);
    timer = setTimeout(remove, opts.ms || (opts.action ? 7000 : 3200));
    return remove;
  }

  /* ---------- Sheets (stackable native dialogs) ---------- */
  var openCount = 0;
  /* opts: {title, body (html), foot (html), onOpen(el, api), onClose(), dismissible} */
  function sheet(opts) {
    var dlg = document.createElement('dialog');
    dlg.className = 'modal';
    var labelId = 'sh' + Math.random().toString(36).slice(2, 8);
    dlg.setAttribute('aria-labelledby', labelId);
    dlg.innerHTML =
      '<div class="sheet" role="document">' +
      '<div class="sheet-head"><h2 id="' + labelId + '">' + esc(opts.title || '') + '</h2>' +
      '<button type="button" class="icon-btn" data-close aria-label="Close"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="sheet-body">' + (opts.body || '') + '</div>' +
      (opts.foot ? '<div class="sheet-foot">' + opts.foot + '</div>' : '') +
      '</div>';
    document.body.appendChild(dlg);
    var closed = false;
    var api = {
      el: dlg,
      body: dlg.querySelector('.sheet-body'),
      foot: dlg.querySelector('.sheet-foot'),
      close: function (result) {
        if (closed) return;
        closed = true;
        api.result = result;
        try { dlg.close(); } catch (e) { /* already closed */ }
      },
      setBody: function (html) { api.body.innerHTML = html; applyDyn(api.body); },
      setFoot: function (html) { if (api.foot) api.foot.innerHTML = html; }
    };
    dlg.addEventListener('click', function (e) {
      if (e.target === dlg && opts.dismissible !== false) api.close();
      var c = e.target.closest && e.target.closest('[data-close]');
      if (c && dlg.contains(c)) api.close();
    });
    dlg.addEventListener('cancel', function (e) { if (opts.dismissible === false) e.preventDefault(); });
    dlg.addEventListener('close', function () {
      closed = true;
      openCount = Math.max(0, openCount - 1);
      if (!openCount) document.body.classList.remove('modal-open');
      if (opts.onClose) opts.onClose(api.result);
      setTimeout(function () { if (dlg.parentNode) dlg.parentNode.removeChild(dlg); }, 0);
    });
    openCount++;
    dlg.showModal();
    applyDyn(dlg);
    if (opts.onOpen) opts.onOpen(dlg, api);
    return api;
  }

  /* Promise-based confirmation. Resolves true when the confirm button is used. */
  function confirmBox(o) {
    return new Promise(function (resolve) {
      var done = false;
      var api = sheet({
        title: o.title || 'Are you sure?',
        body: '<p>' + (o.html ? o.message : esc(o.message)) + '</p>',
        foot: '<button type="button" class="btn" data-close>' + esc(o.cancelLabel || 'Cancel') + '</button>' +
          '<button type="button" class="btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + '" data-ok>' + esc(o.confirmLabel || 'Confirm') + '</button>',
        onOpen: function (el) {
          el.querySelector('[data-ok]').addEventListener('click', function () { done = true; api.close(true); });
        },
        onClose: function () { resolve(done); }
      });
    });
  }

  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename; a.rel = 'noopener';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }

  function slug(s) { return String(s || 'hisaab').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'hisaab'; }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText && root.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.className = 'sr';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? resolve() : reject(new Error('copy failed')); } catch (e) { reject(e); }
      ta.remove();
    });
  }

  /* QR as an inline SVG built from the module matrix (no inline styles, no external requests). */
  function qrSvg(text, label) {
    if (typeof root.qrcode !== 'function') return '';
    try {
      var qr = root.qrcode(0, 'M');
      qr.addData(text); qr.make();
      var n = qr.getModuleCount(), q = 4, d = '';
      for (var r = 0; r < n; r++) {
        var run = -1;
        for (var c = 0; c <= n; c++) {
          var dark = c < n && qr.isDark(r, c);
          if (dark && run < 0) run = c;
          if (!dark && run >= 0) { d += 'M' + (run + q) + ' ' + (r + q) + 'h' + (c - run) + 'v1h-' + (c - run) + 'z'; run = -1; }
        }
      }
      var size = n + q * 2;
      return '<svg viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="' + esc(label || 'QR code') + '" shape-rendering="crispEdges"><rect width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
    } catch (e) { return ''; }
  }

  function initials(name) {
    var p = String(name || '?').trim().split(/\s+/);
    return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  }
  function colorIdx(group, id) {
    var i = group.members.findIndex(function (m) { return m.id === id; });
    return (i < 0 ? 9 : i) % 10;
  }
  function avatar(group, id, small) {
    var m = group.members.filter(function (x) { return x.id === id; })[0];
    return '<span class="avatar' + (small ? ' sm' : '') + ' av' + colorIdx(group, id) + '" aria-hidden="true">' + esc(initials(m ? m.name : '?')) + '</span>';
  }
  function name(group, id) {
    var m = group.members.filter(function (x) { return x.id === id; })[0];
    return m ? m.name : 'Someone';
  }
  function catOf(id) { return C.CATEGORIES.filter(function (c) { return c.id === id; })[0] || C.CATEGORIES[C.CATEGORIES.length - 1]; }

  function fmtDate(s) {
    var p = String(s).split('-');
    if (p.length !== 3) return s;
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function fmtDay(s) {
    var p = String(s).split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    var today = C.todayStr();
    var y = new Date(); y.setDate(y.getDate() - 1);
    if (s === today) return 'Today';
    if (s === C.todayStr(y)) return 'Yesterday';
    return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  }

  function debounce(fn, ms) {
    var t;
    return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms); };
  }

  root.UI = {
    esc: esc, $: $, $$: $$, applyDyn: applyDyn, ICON: ICON, toast: toast, sheet: sheet, confirm: confirmBox,
    download: download, slug: slug, copyText: copyText, qrSvg: qrSvg, avatar: avatar, name: name, initials: initials,
    catOf: catOf, fmtDate: fmtDate, fmtDay: fmtDay, debounce: debounce, colorIdx: colorIdx
  };
})(typeof self !== 'undefined' ? self : this);
