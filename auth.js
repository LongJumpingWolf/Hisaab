/* Google Sign-In: verifies an ID token (RS256 JWT) with Node's built-in crypto. No dependencies.
   Checks signature against Google's published keys, issuer, audience (your client id), expiry, and verified email. */
'use strict';
const crypto = require('node:crypto');
const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

function b64u(s) { return Buffer.from(s, 'base64url'); }
function parseJwt(token) {
  if (typeof token !== 'string' || token.length > 4096) throw new Error('bad token');
  const parts = token.split('.'); if (parts.length !== 3) throw new Error('bad token');
  return { header: JSON.parse(b64u(parts[0]).toString()), payload: JSON.parse(b64u(parts[1]).toString()), signed: parts[0] + '.' + parts[1], sig: b64u(parts[2]) };
}

let certCache = { keys: null, exp: 0 };
async function fetchGoogleCerts() {
  if (certCache.keys && Date.now() < certCache.exp) return certCache.keys;
  const r = await fetch(CERTS_URL); if (!r.ok) throw new Error('could not load Google keys');
  const m = /max-age=(\d+)/.exec(r.headers.get('cache-control') || ''), ttl = (m ? +m[1] : 3600) * 1000;
  const body = await r.json(); certCache = { keys: body.keys || [], exp: Date.now() + Math.min(ttl, 6 * 3600 * 1000) };
  return certCache.keys;
}

/* opts: { clientId, fetchCerts?, now? }  → { sub, email, name, picture } or throws */
async function verifyGoogleIdToken(token, opts) {
  const clientId = opts.clientId; if (!clientId) throw new Error('Google sign-in is not configured');
  const now = Math.floor((opts.now ? opts.now() : Date.now()) / 1000);
  const t = parseJwt(token);
  if (t.header.alg !== 'RS256' || !t.header.kid) throw new Error('unsupported token');
  const keys = await (opts.fetchCerts || fetchGoogleCerts)();
  const jwk = keys.find(k => k.kid === t.header.kid); if (!jwk) throw new Error('unknown signing key');
  const key = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  if (!crypto.verify('RSA-SHA256', Buffer.from(t.signed), key, t.sig)) throw new Error('bad signature');
  const p = t.payload;
  if (ISSUERS.indexOf(p.iss) < 0) throw new Error('wrong issuer');
  const aud = Array.isArray(p.aud) ? p.aud : [p.aud]; if (aud.indexOf(clientId) < 0) throw new Error('wrong audience');
  if (typeof p.exp !== 'number' || p.exp <= now) throw new Error('token expired');
  if (typeof p.iat === 'number' && p.iat > now + 300) throw new Error('token from the future');
  if (!p.sub || !p.email) throw new Error('missing identity');
  if (p.email_verified !== true && p.email_verified !== 'true') throw new Error('email not verified');
  return { sub: String(p.sub), email: String(p.email).toLowerCase(), name: String(p.name || ''), picture: /^https:\/\//.test(p.picture || '') ? p.picture : '' };
}

module.exports = { verifyGoogleIdToken, parseJwt };
