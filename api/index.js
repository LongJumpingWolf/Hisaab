/* Vercel entry: every /api/* request is rewritten here (see vercel.json) and runs the same Hisaab server,
   with the database kept in Upstash Redis. The original path arrives in the "__p" query value. */
'use strict';
const { createApp } = require('../server.js'), { upstashStore } = require('../store.js');
let app;
module.exports = (req, res) => {
  const u = new URL(req.url, 'http://x'), p = u.searchParams.get('__p');
  if (p) { u.searchParams.delete('__p'); req.url = (p.startsWith('/') ? p : '/' + p) + u.search; }
  try { if (!app) app = createApp({ store: upstashStore(), persist: false, production: true, secureCookies: true, trustProxy: true }); }
  catch (e) { res.statusCode = 503; res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ error: 'The database is not connected yet. ' + e.message })); }
  return app.handler(req, res);
};
module.exports.config = { maxDuration: 30 };
