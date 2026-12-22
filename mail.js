/* Minimal SMTP sender (no dependencies). Works with Gmail (an App Password), Outlook, Zoho, Mailgun SMTP, your own server.
   Implicit TLS on port 465 by default; set SMTP_SECURE=0 only for a local test server. */
'use strict';
const net = require('node:net'), tls = require('node:tls'), crypto = require('node:crypto');

const clean = s => String(s || '').replace(/[\r\n]+/g, ' ').trim();
const addr = s => { const m = /<([^>]+)>/.exec(s); return clean(m ? m[1] : s); };
const enc = s => (/^[\x20-\x7e]*$/.test(s) ? s : '=?UTF-8?B?' + Buffer.from(s, 'utf8').toString('base64') + '?=');

function buildMessage({ from, to, subject, text }) {
  const body = String(text).replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');          // dot-stuffing
  return ['From: ' + clean(from), 'To: ' + clean(to), 'Subject: ' + enc(clean(subject)), 'Date: ' + new Date().toUTCString(), 'Message-ID: <' + crypto.randomBytes(12).toString('hex') + '@hisaab>',
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: 8bit', 'Auto-Submitted: auto-generated', '', body, ''].join('\r\n');
}

function sendMail(cfg, mail) {
  const { host, port = 465, secure = true, user = '', pass = '', timeoutMs = 15000 } = cfg, from = cfg.from || user;
  if (!host || !from) return Promise.reject(new Error('SMTP is not configured'));
  return new Promise((resolve, reject) => {
    let buf = '', done = false, step = 0, sock;
    const finish = err => { if (done) return; done = true; clearTimeout(timer); try { sock.destroy(); } catch (e) { /* closed */ } err ? reject(err) : resolve(); };
    const timer = setTimeout(() => finish(new Error('SMTP timed out')), timeoutMs);
    const send = line => sock.write(line + '\r\n');
    const plan = [];                                                                       // [command, expected reply code]
    plan.push(['EHLO hisaab.local', 250]);
    if (user) plan.push(['AUTH PLAIN ' + Buffer.from('\0' + user + '\0' + pass).toString('base64'), 235]);
    plan.push(['MAIL FROM:<' + addr(from) + '>', 250], ['RCPT TO:<' + addr(mail.to) + '>', [250, 251]], ['DATA', 354], [buildMessage({ from, to: mail.to, subject: mail.subject, text: mail.text }) + '.', 250], ['QUIT', 221]);
    const onData = d => {
      buf += d.toString('utf8');
      for (;;) {
        const m = /^(\d{3})([ -])[^\r\n]*\r\n/m.exec(buf); if (!m) return;
        const lines = buf.split('\r\n'); let end = -1;                                      // a reply ends at the first line with "NNN " (space)
        for (let i = 0; i < lines.length - 1; i++) { if (/^\d{3} /.test(lines[i]) || /^\d{3}$/.test(lines[i])) { end = i; break; } }
        if (end < 0) return; const code = +lines[end].slice(0, 3); buf = lines.slice(end + 1).join('\r\n');
        if (step === 0) { if (code !== 220) return finish(new Error('SMTP greeting ' + code)); step = 1; send(plan[0][0]); continue; }
        const [, want] = plan[step - 1], ok = Array.isArray(want) ? want.includes(code) : code === want;
        if (!ok) return finish(new Error('SMTP rejected step ' + step + ' with ' + code + (code === 535 ? ' (bad username or app password)' : '')));
        if (step === plan.length) return finish();
        const cmd = plan[step][0]; step++; sock.write(cmd + '\r\n');
      }
    };
    sock = secure ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
    sock.on('data', onData); sock.on('error', e => finish(e)); sock.on('close', () => finish(step === plan.length ? undefined : new Error('SMTP connection closed early')));
  });
}

module.exports = { sendMail, buildMessage };
