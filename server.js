/* Hisaab server: static app + JSON API + live updates (SSE). Zero dependencies.
   Run:  GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com node server.js
   Dev:  DEV_AUTH=1 node server.js      (adds an email-only sign-in for testing. Never enable in production.) */
'use strict';
const http = require('node:http'), { Readable } = require('node:stream'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const Core = require('./core.js'), { verifyGoogleIdToken } = require('./auth.js'), { sendMail } = require('./mail.js');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://accounts.google.com https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: https://*.googleusercontent.com; connect-src 'self' data: https://accounts.google.com https://cdn.jsdelivr.net https://tessdata.projectnaptha.com; worker-src 'self' blob:; frame-src https://accounts.google.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

function createApp(opts = {}) {
  const o = Object.assign({ dataFile: path.join(__dirname, 'data', 'db.json'), publicDir: path.join(__dirname, 'public'), googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    devAuth: process.env.DEV_AUTH === '1', relay: process.env.MAIL_RELAY === '1', production: process.env.NODE_ENV === 'production', secureCookies: process.env.COOKIE_SECURE === '1', maxBody: 1.5 * 1024 * 1024,
    rateLimit: 600, authRateLimit: 30, sessionDays: 30, persist: true, fetchCerts: undefined, mailer: null, smtp: process.env.SMTP_USER || process.env.SMTP_HOST ? { host: process.env.SMTP_HOST || 'smtp.gmail.com', port: +process.env.SMTP_PORT || 465, secure: process.env.SMTP_SECURE !== '0', user: process.env.SMTP_USER || '', pass: process.env.SMTP_PASS || '', from: process.env.MAIL_FROM || process.env.SMTP_USER || '' } : null, resendKey: process.env.RESEND_API_KEY || '', mailFrom: process.env.MAIL_FROM || '', otpGapMs: 30000, otpMaxPerHour: 6, otpTtlMs: 10 * 60000, otpAttempts: 5, trustProxy: process.env.TRUST_PROXY === '1', adminToken: process.env.CRON_SECRET || '', maxProof: 200 * 1024, requireProof: process.env.REQUIRE_PROOF !== '0' }, opts);
  if (o.production && o.devAuth) throw new Error('DEV_AUTH must not be enabled in production');

  let db = { state: Core.newState(), sessions: {} };
  if (o.persist && fs.existsSync(o.dataFile)) { try { db = JSON.parse(fs.readFileSync(o.dataFile, 'utf8')); } catch (e) { console.error('Could not read database, starting empty:', e.message); } }
  db.state = db.state || Core.newState(); db.sessions = db.sessions || {};
  let dirty = false, timer = null;
  function save() { if (o.store) { dirty = true; return; } if (!o.persist) return; dirty = true; if (timer) return; timer = setTimeout(flush, 150); }
  /* local file mode: a copy of the database is kept for every day (30 days), next to the data file */
  function dailyCopy() {
    try {
      const dir = path.join(path.dirname(o.dataFile), 'backups'), day = new Date().toISOString().slice(0, 10), f = path.join(dir, 'db-' + day + '.json');
      fs.mkdirSync(dir, { recursive: true }); if (!fs.existsSync(f)) fs.copyFileSync(o.dataFile, f);
      const old = fs.readdirSync(dir).filter(n => /^db-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort(); while (old.length > 30) fs.unlinkSync(path.join(dir, old.shift()));
    } catch (e) { console.error('Daily backup failed:', e.message); }
  }
  function viewNow(user) { if (Core.tick(db.state, user, Date.now())) save(); return Core.viewFor(db.state, user); }   // settles any recurring payments that fell due, then shows the state
  function flush() { timer = null; if (!dirty || !o.persist) return; dirty = false; fs.mkdirSync(path.dirname(o.dataFile), { recursive: true }); const tmp = o.dataFile + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(db)); fs.renameSync(tmp, o.dataFile); dailyCopy(); }

  /* ---------- email sign-in: one-time 6-digit codes ---------- */
  async function resendMail(m) {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + o.resendKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: o.mailFrom, to: [m.to], subject: m.subject, text: m.text }) });
    if (!r.ok) throw new Error('mail provider ' + r.status);
  }
  const devMailbox = [];                                          // developer mode only: lets you read sign-in codes without a mail provider
  const consoleMail = async m => { devMailbox.unshift({ at: new Date().toLocaleTimeString(), who: m.who || '', code: m.code || '', to: m.to, subject: m.subject, text: m.text }); devMailbox.length = Math.min(devMailbox.length, 20); console.log('[mail to ' + m.to + '] ' + m.subject + ' :: ' + m.text.split('\n')[0]); };
  const smtpMail = m => sendMail(o.smtp, m);
  const emailMode = o.mailer ? 'custom' : o.smtp && o.smtp.host && (o.smtp.from || o.smtp.user) ? 'smtp' : o.resendKey && o.mailFrom ? 'resend' : o.store ? 'off' : o.relay ? 'relay' : o.production ? 'off' : 'dev-mailbox';
  const mailer = o.mailer || ({ smtp: smtpMail, resend: resendMail, 'dev-mailbox': consoleMail, relay: consoleMail, off: null }[emailMode]);
  const emailSignIn = !!mailer;
  /* email -> { hash, salt, exp, attempts, sent: [timestamps] }, kept inside db so that it survives restarts and works across serverless instances */
  const otps = {
    get: e => { const r = (db.otps || {})[e]; return r ? Object.assign({}, r, { hash: r.hash ? Buffer.from(r.hash, 'hex') : r.hash }) : undefined; },
    set: (e, r) => { db.otps = db.otps || {}; db.otps[e] = Object.assign({}, r, { hash: r.hash ? Buffer.from(r.hash).toString('hex') : r.hash }); const t = Date.now(); for (const k of Object.keys(db.otps)) { const x = db.otps[k]; if (x.exp < t - 3600000 && (!x.sent || !x.sent.length || x.sent[x.sent.length - 1] < t - 3600000)) delete db.otps[k]; } save(); },
    delete: e => { if (db.otps && e in db.otps) { delete db.otps[e]; save(); } }
  };
  const hashCode = (code, salt, email) => crypto.createHash('sha256').update(salt + ':' + email + ':' + code).digest();

  /* ---------- payment screenshots: kept outside the main database so it stays small ---------- */
  const memBlobs = new Map(), proofDir = path.join(path.dirname(o.dataFile), 'proofs'), PROOF_RE = /^[a-f0-9]{24}$/;
  const blobs = o.store ? o.store : {
    putBlob: async (id, x) => { if (o.persist) { fs.mkdirSync(proofDir, { recursive: true }); fs.writeFileSync(path.join(proofDir, id + '.json'), JSON.stringify(x)); } else memBlobs.set(id, x); },
    getBlob: async id => { if (!PROOF_RE.test(id)) return null; if (o.persist) { try { return JSON.parse(fs.readFileSync(path.join(proofDir, id + '.json'), 'utf8')); } catch (e) { return null; } } return memBlobs.get(id) || null; },
    delBlob: async id => { if (!PROOF_RE.test(id)) return; if (o.persist) { try { fs.unlinkSync(path.join(proofDir, id + '.json')); } catch (e) { /* gone already */ } } else memBlobs.delete(id); },
    listBlobs: async () => (o.persist ? (fs.existsSync(proofDir) ? fs.readdirSync(proofDir).filter(n => n.endsWith('.json')).map(n => n.slice(0, -5)) : []) : [...memBlobs.keys()])
  };
  let afterCommit = [];                                          // things to do only once a change is really saved (e.g. deleting a screenshot)
  const later = f => { if (o.store) afterCommit.push(f); else Promise.resolve().then(f).catch(() => {}); };
  const proofUsed = id => db.state.groups.some(g => g.payments.some(x => x.proof === id));
  /* ---------- live updates ---------- */
  const streams = new Map();                               // userId -> Set(res)
  let eventCount = 0;
  function notify(userIds) {
    eventCount++;
    for (const u of userIds) { const set = streams.get(u); if (!set) continue; for (const res of set) { try { res.write('event: changed\ndata: {"n":' + eventCount + '}\n\n'); } catch (e) { /* closed */ } } }
  }

  /* ---------- helpers ---------- */
  const buckets = new Map();
  function limited(ip, kind, max) {
    const key = ip + '|' + kind, now = Date.now(); let b = buckets.get(key);
    if (!b || now - b.t > 60000) { b = { t: now, n: 0 }; buckets.set(key, b); }
    return ++b.n > max;
  }
  const counters = {};
  function send(res, code, obj, headers) { counters[code] = (counters[code] || 0) + 1; const body = JSON.stringify(obj); res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, headers || {})); res.end(body); }
  function readBody(req) {
    return new Promise((resolve, reject) => {
      let size = 0; const chunks = [];
      req.on('data', c => { size += c.length; if (size > o.maxBody) { reject({ code: 413, msg: 'Request too large' }); req.destroy(); } else chunks.push(c); });
      req.on('end', () => {
        let v; try { v = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; } catch (e) { return reject({ code: 400, msg: 'Invalid JSON' }); }
        if (!v || typeof v !== 'object' || Array.isArray(v)) return reject({ code: 400, msg: 'Send a JSON object' });
        resolve(v);
      });
      req.on('error', () => reject({ code: 400, msg: 'Bad request' }));
    });
  }
  function cookies(req) { const out = {}; (req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return out; }
  function sessionUser(req) {
    const sid = cookies(req).hisaab_sid; if (!sid) return null;
    const s = db.sessions[sid]; if (!s) return null;
    if (s.exp < Date.now()) { delete db.sessions[sid]; save(); return null; }
    return db.state.people[s.user] ? s.user : null;
  }
  function startSession(req, res, userId, via) {
    const sid = crypto.randomBytes(32).toString('base64url'), maxAge = o.sessionDays * 86400;
    db.sessions[sid] = { user: userId, via: via || 'email', exp: Date.now() + maxAge * 1000 }; save();
    const secure = o.secureCookies || req.headers['x-forwarded-proto'] === 'https';
    return 'hisaab_sid=' + sid + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' + maxAge + (secure ? '; Secure' : '');
  }
  const clearCookie = 'hisaab_sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0';
  function sessionVia(req) { const s = db.sessions[cookies(req).hisaab_sid]; return s ? s.via : ''; }
  const withVia = (view, via) => { view.via = via; return view; };
  function originOk(req) { const og = req.headers.origin; if (!og) return true; try { return new URL(og).host === req.headers.host; } catch (e) { return false; } }

  /* ---------- routes ---------- */
  async function handle(req, res) {
    const url = new URL(req.url, 'http://x'), p = url.pathname;
    const ip = (o.trustProxy && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (p.startsWith('/api/')) {
      if (limited(ip, 'api', o.rateLimit)) return send(res, 429, { error: 'Too many requests. Slow down.' });
      if (req.method === 'POST') {
        if (!originOk(req)) return send(res, 403, { error: 'Cross-origin request blocked.' });
        if (!/^application\/json/i.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'Send JSON.' });
      }
      /* backups: only with the secret key (CRON_SECRET). The daily job calls /api/cron/backup; export and restore are for you. */
      if (p === '/api/cron/backup' || p.startsWith('/api/admin/')) {
        const key = o.adminToken || '', got = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
        const same = key.length >= 16 && got.length === key.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(key));
        if (!same) return send(res, 404, { error: 'Not found' });
        const st = o.store; if (!st || !st.backup) return send(res, 400, { error: 'Backups are available on the hosted version.' });
        if (p === '/api/cron/backup') {
          const snap = await st.backup(); let removed = 0;
          try { const used = new Set(); db.state.groups.forEach(g => g.payments.forEach(x => { if (x.proof) used.add(x.proof); })); for (const id of await blobs.listBlobs()) { if (used.has(id)) continue; const bl = await blobs.getBlob(id); if (!bl || Date.now() - bl.at > 86400000) { await blobs.delBlob(id); removed++; } } } catch (e) { /* try again tomorrow */ }
          return send(res, 200, Object.assign({ ok: true, orphansRemoved: removed }, snap));
        }
        if (p === '/api/admin/backups') return send(res, 200, { ok: true, days: await st.listBackups() });
        if (p === '/api/admin/export') { const day = url.searchParams.get('day'); const d = !day ? (await st.load()).data : day === 'previous' ? await st.readPrevious() : await st.readBackup(day); return d ? send(res, 200, d) : send(res, 404, { error: 'No such backup.' }); }
        if (p === '/api/admin/restore' && req.method === 'POST') { let b; try { b = await readBody(req); } catch (e) { return send(res, e.code, { error: e.msg }); } return send(res, (await st.restore(String(b.day || ''))) ? 200 : 409, { ok: true }); }
        return send(res, 404, { error: 'Not found' });
      }
      if (p === '/api/health' && req.method === 'GET') return send(res, 200, { ok: true });
      if (p === '/api/config' && req.method === 'GET') return send(res, 200, { googleClientId: o.googleClientId, devAuth: o.devAuth, emailSignIn, emailMode: emailSignIn ? (emailMode === 'dev-mailbox' && !o.devAuth ? 'console' : emailMode) : 'off', signedIn: !!sessionUser(req), live: !o.store });

      if (p === '/api/invite/preview' && req.method === 'GET') {                  // what the invite landing page shows; safe to call signed out
        if (limited(ip, 'invite', 40)) return send(res, 429, { error: 'Too many tries. Wait a minute.' });
        const r = Core.linkInfo(db.state, url.searchParams.get('t') || '', Date.now(), sessionUser(req));
        return send(res, 200, Object.assign({ ok: true }, r), { 'Cache-Control': 'no-store' });
      }
      if (p === '/api/auth/google' && req.method === 'POST') {
        if (limited(ip, 'auth', o.authRateLimit)) return send(res, 429, { error: 'Too many sign-in attempts.' });
        let b; try { b = await readBody(req); } catch (e) { return send(res, e.code, { error: e.msg }); }
        let prof; try { prof = await verifyGoogleIdToken(b.credential, { clientId: o.googleClientId, fetchCerts: o.fetchCerts }); } catch (e) { return send(res, 401, { error: 'Google sign-in failed.' }); }
        const existing = Core.personByEmail(db.state, prof.email);
        if (existing && db.state.people[existing].sub && db.state.people[existing].sub !== prof.sub) return send(res, 401, { error: 'Google sign-in failed.' });
        const id = Core.ensurePerson(db.state, prof); save();
        const cookie = startSession(req, res, id, 'google');
        return send(res, 200, { ok: true, state: withVia(viewNow(id), 'google') }, { 'Set-Cookie': cookie });
      }
      if (p === '/api/auth/dev' && req.method === 'POST') {
        if (!o.devAuth) return send(res, 404, { error: 'Not found' });
        if (limited(ip, 'auth', o.authRateLimit * 20)) return send(res, 429, { error: 'Too many sign-in attempts.' });
        let b; try { b = await readBody(req); } catch (e) { return send(res, e.code, { error: e.msg }); }
        const email = Core.normEmail(b.email); if (!Core.validEmail(email)) return send(res, 400, { error: 'Enter a valid email.' });
        const id = Core.ensurePerson(db.state, { email, name: b.name }); save();
        return send(res, 200, { ok: true, state: withVia(viewNow(id), 'dev') }, { 'Set-Cookie': startSession(req, res, id, 'dev') });
      }
      if (p === '/api/auth/email/start' && req.method === 'POST') {
        if (!emailSignIn) return send(res, 404, { error: 'Email sign-in is not available.' });
        if (limited(ip, 'auth', o.authRateLimit)) return send(res, 429, { error: 'Too many sign-in attempts.' });
        let b; try { b = await readBody(req); } catch (e) { return send(res, e.code, { error: e.msg }); }
        const email = Core.normEmail(b.email); if (!Core.validEmail(email)) return send(res, 400, { error: 'Enter a valid email address.' });
        const who = Core.clean(typeof b.name === 'string' ? b.name : '', 40).replace(/[<>]/g, ''); if (b.name !== undefined && who.length < 2) return send(res, 400, { error: 'Enter your name.' });
        const now = Date.now(); let rec = otps.get(email) || { sent: [] }; rec.sent = rec.sent.filter(t => now - t < 3600000);
        const last = rec.sent[rec.sent.length - 1];
        if (last && now - last < o.otpGapMs) return send(res, 429, { error: 'Please wait before asking for another code.', retryAfter: Math.ceil((o.otpGapMs - (now - last)) / 1000) });
        if (rec.sent.length >= o.otpMaxPerHour) return send(res, 429, { error: 'Too many codes requested. Try again later.', retryAfter: 600 });
        const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0'), salt = crypto.randomBytes(8).toString('hex');
        rec = { name: who, hash: hashCode(code, salt, email), salt, exp: now + o.otpTtlMs, attempts: 0, sent: rec.sent.concat(now) }; otps.set(email, rec);
        try { await mailer({ to: email, subject: 'Your Hisaab sign-in code: ' + code,
          who, text: (who ? 'Hi ' + who + ', your' : 'Your') + ' Hisaab sign-in code is ' + code + '.\nIt works for ' + Math.round(o.otpTtlMs / 60000) + ' minutes. If you did not ask for it, ignore this email.', code }); }
        catch (e) { otps.delete(email); return send(res, 502, { error: 'Could not send the email. Try again.' }); }
        return send(res, 200, { ok: true, retryAfter: Math.ceil(o.otpGapMs / 1000), expiresIn: Math.round(o.otpTtlMs / 1000) });
      }
      if (p === '/api/auth/email/verify' && req.method === 'POST') {
        if (!emailSignIn) return send(res, 404, { error: 'Email sign-in is not available.' });
        if (limited(ip, 'auth', o.authRateLimit * 4)) return send(res, 429, { error: 'Too many sign-in attempts.' });
        let b; try { b = await readBody(req); } catch (e) { return send(res, e.code, { error: e.msg }); }
        const email = Core.normEmail(b.email), code = typeof b.code === 'string' ? b.code.trim() : '', rec = otps.get(email), bad = () => send(res, 401, { error: 'That code did not work. Check it and try again.' });
        if (!rec || !rec.hash || Date.now() > rec.exp || !/^\d{6}$/.test(code)) return bad();
        rec.attempts++; otps.set(email, rec); if (rec.attempts > o.otpAttempts) { rec.hash = null; otps.set(email, rec); return bad(); }
        if (!crypto.timingSafeEqual(hashCode(code, rec.salt, email), rec.hash)) return bad();
        otps.delete(email);
        const id = Core.ensurePerson(db.state, { email, name: rec.name || undefined }); save();
        return send(res, 200, { ok: true, state: withVia(viewNow(id), 'email') }, { 'Set-Cookie': startSession(req, res, id, 'email') });
      }
      if (p === '/api/auth/logout' && req.method === 'POST') { const sid = cookies(req).hisaab_sid; if (sid) { delete db.sessions[sid]; save(); } return send(res, 200, { ok: true }, { 'Set-Cookie': clearCookie }); }

      const user = sessionUser(req);
      if (!user) return send(res, 401, { error: 'Please sign in.' });
      if (p === '/api/proof' && req.method === 'POST') {
        if (limited(user, 'proof', 40)) return send(res, 429, { error: 'Too many pictures. Wait a minute.' });
        let b; try { b = await readBody(req); } catch (e) { return send(res, e.code, { error: e.msg }); }
        const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(typeof b.data === 'string' ? b.data : '');
        if (!m) return send(res, 400, { error: 'Send a JPEG picture.' });
        const buf = Buffer.from(m[1], 'base64');
        if (buf.length > o.maxProof) return send(res, 413, { error: 'That picture is too large.' });
        if (buf.length < 500 || buf[0] !== 0xFF || buf[1] !== 0xD8 || buf[2] !== 0xFF) return send(res, 400, { error: 'That is not a valid picture.' });
        const id = crypto.randomBytes(12).toString('hex'); await blobs.putBlob(id, { u: user, d: m[1], at: Date.now() });
        return send(res, 200, { ok: true, id });
      }
      const pm = /^\/api\/proof\/([a-f0-9]{24})$/.exec(p);
      if (pm && req.method === 'GET') {                              // only the person who paid and the person who was paid (not the rest of the group)
        const bl = await blobs.getBlob(pm[1]); let ok = !!bl && bl.u === user;
        if (bl && !ok) ok = db.state.groups.some(g => g.payments.some(x => x.proof === pm[1] && (x.from === user || x.to === user)));
        if (!ok) return send(res, 404, { error: 'Not found' });
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' }); return res.end(Buffer.from(bl.d, 'base64'));
      }
      if (p === '/api/state' && req.method === 'GET') return send(res, 200, { ok: true, state: withVia(viewNow(user), sessionVia(req)) });
      if (p === '/api/op' && req.method === 'POST') {
        let b; try { b = await readBody(req); } catch (e) { return send(res, e.code, { error: e.msg }); }
        const touched = new Set([user]), pl = (b.payload && typeof b.payload === 'object') ? b.payload : {};
        const g0 = typeof pl.gid === 'string' ? Core.G(db.state, pl.gid) : null;
        if (g0) Core.audience(db.state, g0).forEach(x => touched.add(x));          // everyone who could see it before
        if (b.op === 'addPayment' && pl.from === user && pl.method !== 'Cash') {            // paying by UPI: the screenshot must exist, be yours, and not be used before
          if (pl.proof) { const bl = PROOF_RE.test(pl.proof) ? await blobs.getBlob(pl.proof) : null; if (!bl || bl.u !== user) return send(res, 400, { ok: false, error: 'That screenshot was not found. Attach it again.' }); if (proofUsed(pl.proof)) return send(res, 400, { ok: false, error: 'That screenshot was already used for another payment.' }); }
          else if (o.requireProof) return send(res, 400, { ok: false, error: 'Attach a screenshot of the payment first.' });
        }
        const r = Core.applyOp(db.state, user, b.op, pl, { now: Date.now(), requireProof: o.requireProof, token: () => crypto.randomBytes(18).toString('base64url') });
        if (!r.ok) return send(res, r.code, { ok: false, error: r.error, reason: r.reason });
        save();
        if (b.op === 'undoPayment' && r.result && r.result.proof) { const pid = r.result.proof; later(() => blobs.delBlob(pid)); }
        const g1 = Core.G(db.state, pl.gid || (r.result && r.result.gid));
        if (g1) Core.audience(db.state, g1).forEach(x => touched.add(x));          // and everyone who can see it now
        if (pl.member && typeof pl.member === 'string') touched.add(pl.member);
        if (b.op === 'setUpi' || b.op === 'setName') Core.coMembers(db.state, user).forEach(x => touched.add(x));       // payees' UPI ids show on other people's pay screens
        notify(touched);
        return send(res, 200, { ok: true, result: r.result, state: withVia(viewNow(user), sessionVia(req)) });
      }
      if (p === '/api/events' && req.method === 'GET') {
        if (o.store) return send(res, 404, { error: 'Live stream is not available here; the app checks for updates instead.' });
        const set = streams.get(user) || new Set(); if (set.size >= 10) return send(res, 429, { error: 'Too many open connections.' });
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
        res.write('retry: 2000\n\n'); set.add(res); streams.set(user, set);
        const hb = setInterval(() => { try { res.write(': hb\n\n'); } catch (e) { /* closed */ } }, 25000);
        req.on('close', () => { clearInterval(hb); set.delete(res); if (!set.size) streams.delete(user); });
        return;
      }
      return send(res, 404, { error: 'Not found' });
    }
    if ((p === '/dev-mail' || p === '/dev-mail.json') && req.method === 'GET') {
      const h = req.headers, local = /^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(req.socket.remoteAddress || '') && !h['x-forwarded-for'] && !h['forwarded'] && !h['cf-connecting-ip'] && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(h.host || '');
      if (!local || !(emailMode === 'relay' || (o.devAuth && !o.production && emailMode === 'dev-mailbox'))) { res.writeHead(404); return res.end('Not found'); }
      const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      if (p === '/dev-mail.json') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify(devMailbox.map(m => ({ at: m.at, who: m.who, to: m.to, code: m.code })))); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'" });
      return res.end('<!doctype html><meta charset=utf-8><title>Hisaab dev mailbox</title><style>body{font:15px system-ui;max-width:560px;margin:24px auto;padding:0 16px;background:#14181f;color:#eef1f6}.m{background:#1d222b;border-radius:14px;padding:14px 16px;margin:12px 0}.c{font-size:32px;letter-spacing:.2em;font-weight:700;margin:6px 0}small{color:#9aa4b2}.who{font-size:17px;font-weight:600}button{font:inherit;font-weight:600;border:0;border-radius:10px;padding:10px 14px;background:#3b82f6;color:#fff;cursor:pointer;margin-top:6px}button.ok{background:#16a34a}</style><h2>Dev mailbox</h2><p><small>Developer mode only. Shows the sign-in codes this server would have emailed. Updates every 3 seconds. Copy the message and send it to the person yourself.</small></p><div id=l></div><script>var box=document.getElementById("l");function E(t){var d=document.createElement("div");d.textContent=t;return d.innerHTML}function load(){fetch("/dev-mail.json",{cache:"no-store"}).then(function(r){return r.json()}).then(function(a){if(box.dataset.k===JSON.stringify(a))return;box.dataset.k=JSON.stringify(a);box.innerHTML=a.length?a.map(function(m,i){return "<div class=m><small>"+E(m.at)+" to "+E(m.to)+"</small><div class=who>Code for "+E(m.who||m.to)+"</div><div class=c>"+E(m.code)+"</div><button data-i="+i+">Copy message for "+E(m.who||"them")+"</button></div>"}).join(""):"<p>No emails yet.</p>"})}box.onclick=function(e){var b=e.target.closest("button");if(!b)return;var m=JSON.parse(box.dataset.k)[+b.dataset.i],t="Hi "+(m.who||"there")+", your Hisaab sign-in code is "+m.code+". It works for 10 minutes. Enter it on the sign-in screen for "+m.to+".";var done=function(){b.textContent="Copied. Paste it to "+(m.who||"them");b.className="ok"};if(navigator.clipboard)navigator.clipboard.writeText(t).then(done,function(){prompt("Copy:",t)});else prompt("Copy:",t)};load();setInterval(load,3000)</script>');
    }
    /* ---------- static ---------- */
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    let rel = p === '/' ? '/index.html' : p;
    try { rel = decodeURIComponent(rel); } catch (e) { res.writeHead(400); return res.end(); }
    if (rel.indexOf('\0') > -1) { res.writeHead(400); return res.end(); }
    rel = path.normalize(rel).replace(/^([/\\])+/, '');
    const file = path.join(o.publicDir, rel);
    if (!file.startsWith(o.publicDir + path.sep) && file !== o.publicDir) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600' });
      res.end(req.method === 'HEAD' ? undefined : buf);
    });
  }

  /* Serverless mode (Vercel): every request loads the database from the shared store, runs, and saves with a compare-and-set.
     If another instance changed the data in between, the whole request is simply run again on the fresh data. */
  let chain = Promise.resolve();
  const serverless = (req, res) => { const run = () => serverlessOnce(req, res); const p = chain.then(run, run); chain = p.catch(() => {}); return p; };   // one request at a time per instance: they share one in-memory copy while they run
  async function serverlessOnce(req, res) {
    const p = new URL(req.url, 'http://x').pathname;
    if (!p.startsWith('/api/') && !p.startsWith('/dev-mail')) return handle(req, res);
    const chunks = []; for await (const c of req) chunks.push(c); const raw = Buffer.concat(chunks);
    for (let attempt = 0; attempt < 40; attempt++) {
      if (attempt) await new Promise(r => setTimeout(r, Math.random() * Math.min(300, 8 * attempt)));
      const cur = await o.store.load(); db = cur.data || {}; db.state = db.state || Core.newState(); db.sessions = db.sessions || {}; db.otps = db.otps || {}; dirty = false; afterCommit = [];
      const fake = Readable.from(raw.length ? [raw] : []); fake.headers = req.headers; fake.method = req.method; fake.url = req.url; fake.socket = req.socket;
      const out = { status: 200, headers: {}, body: undefined, setHeader(k, v) { this.headers[k] = v; }, writeHead(c, h) { this.status = c; Object.assign(this.headers, h || {}); }, write() {}, end(b) { this.body = b; } };
      await handle(fake, out);
      if (dirty) {
        const t = Date.now(); for (const k of Object.keys(db.sessions)) if (db.sessions[k].exp < t) delete db.sessions[k];
        if (!(await o.store.cas(cur.v, db))) continue;
      }
      for (const f of afterCommit) { try { await f(); } catch (e) { /* best effort */ } } afterCommit = [];
      res.writeHead(out.status, out.headers); return res.end(out.body);
    }
    res.writeHead(503, { 'Content-Type': 'application/json', 'Retry-After': '1' }); res.end(JSON.stringify({ error: 'Busy. Please try again.' }));
  }
  const handler = (req, res) => (o.store ? serverless : handle)(req, res).catch(e => { console.error('Unhandled', e); try { if (!res.headersSent) { res.writeHead(500, { 'Content-Type': 'application/json' }); } res.end(JSON.stringify({ error: 'Server error' })); } catch (_) { /* ignore */ } });
  const server = http.createServer(handler);
  server.keepAliveTimeout = 65000;
  return { emailMode, handler, server, db, flush, stats: () => ({ status: Object.assign({}, counters), events: eventCount, streams: [...streams.values()].reduce((s, x) => s + x.size, 0) }),
    listen: (port, host) => new Promise(r => server.listen(port, host || '127.0.0.1', () => r(server.address().port))),
    close: () => new Promise(r => { flush(); for (const set of streams.values()) for (const res of set) { try { res.end(); } catch (e) { /* ignore */ } } server.close(() => r()); server.closeAllConnections && server.closeAllConnections(); }) };
}

module.exports = { createApp };

if (require.main === module) {
  try {
    for (const line of require('node:fs').readFileSync(require('node:path').join(__dirname, '.env'), 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2');
    }
  } catch (e) { /* no .env file: use real environment variables */ }
  const port = +process.env.PORT || 8787, host = process.env.HOST || '127.0.0.1';
  const app = createApp();
  app.listen(port, host).then(p => {
    console.log('Hisaab running at http://' + (host === '0.0.0.0' ? 'localhost' : host) + ':' + p);
    console.log(process.env.GOOGLE_CLIENT_ID ? 'Google sign-in: ON' : 'Google sign-in: OFF (run setup.bat to add it)');
    console.log('Email codes: ' + ({ smtp: 'sent by email (real delivery)', resend: 'sent by email (real delivery)', relay: 'NOT emailed: read them at /dev-mail on this PC', 'dev-mailbox': 'dev mailbox', off: 'OFF' }[app.emailMode] || 'custom'));
    if (process.env.DEV_AUTH === '1') console.warn('WARNING: DEV_AUTH=1 lets anyone sign in with any email. Use for testing only.');
  });
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { app.flush(); process.exit(0); });
}
