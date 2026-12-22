/* Shared database for serverless hosting. Two small stores with the same interface:
     load() -> { v, data }          the whole database and its version
     cas(v, data) -> true | false   save only if nobody else saved since we loaded (compare-and-set)
   Safety net (both stores):
     every save first keeps the version it replaces as "previous", so one bad write can always be undone
     backup(day)   copies the database into a dated snapshot (30 days are kept)
     listBackups() / readBackup(day) / restore(day)
   upstashStore() talks to an Upstash Redis database over HTTPS (no packages). memoryStore() is for tests. */
'use strict';

const KEEP_DAYS = 30, DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const dayOf = (d = new Date()) => d.toISOString().slice(0, 10);
const daysAgo = n => dayOf(new Date(Date.now() - n * 86400000));

function memoryStore() {
  let v = 0, json = null, prev = null, loads = 0, conflicts = 0; const snaps = new Map(), blobs = new Map();
  const store = {
    load: async () => { loads++; await new Promise(r => setImmediate(r)); return { v, data: json ? JSON.parse(json) : null }; },
    cas: async (ver, data) => { await new Promise(r => setImmediate(r)); if (ver !== v) { conflicts++; return false; } if (json) prev = json; json = JSON.stringify(data); v++; return true; },
    backup: async (day = dayOf()) => { if (!json) return { day, bytes: 0, skipped: 'empty' }; snaps.set(day, json); for (const k of [...snaps.keys()]) if (k < daysAgo(KEEP_DAYS)) snaps.delete(k); return { day, bytes: json.length }; },
    listBackups: async () => [...snaps.keys()].sort(),
    readBackup: async day => (snaps.has(day) ? JSON.parse(snaps.get(day)) : null),
    readPrevious: async () => (prev ? JSON.parse(prev) : null),
    putBlob: async (id, o) => { blobs.set(id, JSON.stringify(o)); },
    getBlob: async id => (blobs.has(id) ? JSON.parse(blobs.get(id)) : null),
    delBlob: async id => { blobs.delete(id); },
    listBlobs: async () => [...blobs.keys()],
    restore: async day => { const d = day === 'previous' ? await store.readPrevious() : await store.readBackup(day); if (!d) return false; const cur = await store.load(); return store.cas(cur.v, d); },
    stats: () => ({ loads, conflicts, bytes: json ? json.length : 0, snapshots: snaps.size })
  };
  return store;
}

function upstashStore(env = process.env) {
  /* the variable names depend on the prefix chosen when connecting the database (STORAGE_, KV_, UPSTASH_REDIS_ ...), so match by ending */
  const find = re => { const k = Object.keys(env).find(n => re.test(n) && env[n]); return k ? env[k] : ''; };
  const url = find(/REST_API_URL$|REST_URL$/), token = find(/REST_API_TOKEN$|REST_TOKEN$/);
  if (!url || !token) throw new Error('No Redis database is connected (no variable ending in REST_API_URL / REST_API_TOKEN).');
  const DB = 'hisaab:db', VER = 'hisaab:ver', PREV = 'hisaab:prev', SNAP = d => 'hisaab:backup:' + d;
  const call = async (path, body) => {
    const r = await fetch(url.replace(/\/$/, '') + path, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('database ' + r.status);
    return r.json();
  };
  const one = async cmd => (await call('/', cmd)).result;
  /* the save and the "keep the old one as previous" happen in one atomic step */
  const LUA = "if (redis.call('GET', KEYS[2]) or '0') ~= ARGV[1] then return 0 end local old = redis.call('GET', KEYS[1]) if old then redis.call('SET', KEYS[3], old) end redis.call('SET', KEYS[1], ARGV[2]) redis.call('INCR', KEYS[2]) return 1";
  const store = {
    /* version first, then data: if someone saves in between, the data is newer than the version and the save is refused (safe) */
    load: async () => { const [ver, data] = await call('/pipeline', [['GET', VER], ['GET', DB]]); return { v: +(ver.result || 0), data: data.result ? JSON.parse(data.result) : null }; },
    cas: async (ver, data) => (await one(['EVAL', LUA, '3', DB, VER, PREV, String(ver), JSON.stringify(data)])) === 1,
    backup: async (day = dayOf()) => {
      const cur = await one(['GET', DB]); if (!cur) return { day, bytes: 0, skipped: 'empty' };
      JSON.parse(cur);                                                        // never keep a snapshot that cannot be read back
      await one(['SET', SNAP(day), cur]);
      await call('/pipeline', Array.from({ length: 30 }, (_, i) => ['DEL', SNAP(daysAgo(KEEP_DAYS + 1 + i))]));
      return { day, bytes: cur.length };
    },
    listBackups: async () => (await one(['KEYS', 'hisaab:backup:*'])).map(k => k.slice('hisaab:backup:'.length)).sort(),
    readBackup: async day => { if (!DAY_RE.test(day)) return null; const r = await one(['GET', SNAP(day)]); return r ? JSON.parse(r) : null; },
    readPrevious: async () => { const r = await one(['GET', PREV]); return r ? JSON.parse(r) : null; },
    /* screenshots of payments live under their own keys, so they never make the main database heavier */
    putBlob: async (id, o) => { await one(['SET', 'hisaab:proof:' + id, JSON.stringify(o)]); },
    getBlob: async id => { const r = await one(['GET', 'hisaab:proof:' + id]); return r ? JSON.parse(r) : null; },
    delBlob: async id => { await one(['DEL', 'hisaab:proof:' + id]); },
    listBlobs: async () => (await one(['KEYS', 'hisaab:proof:*'])).map(k => k.slice('hisaab:proof:'.length)),
    restore: async day => { const d = day === 'previous' ? await store.readPrevious() : await store.readBackup(day); if (!d) return false; const cur = await store.load(); return store.cas(cur.v, d); }
  };
  return store;
}

module.exports = { memoryStore, upstashStore, DAY_RE };
