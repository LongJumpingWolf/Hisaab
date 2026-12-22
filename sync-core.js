/* Keeps the copy of core.js that is inlined in public/index.html identical to core.js (the offline demo and the
   browser use the inline copy; the server uses core.js). Run after any change to core.js:  node sync-core.js */
const fs = require('fs'), path = require('path');
const html = path.join(__dirname, 'public', 'index.html');
const core = fs.readFileSync(path.join(__dirname, 'core.js'), 'utf8').replace(/\r\n/g, '\n').trim();
let s = fs.readFileSync(html, 'utf8');
const a = s.indexOf('<script>/* Hisaab core') + '<script>'.length;
if (a < '<script>'.length) { console.error('Inline core not found in public/index.html'); process.exit(1); }
const b = s.indexOf('</script>', a);
const out = s.slice(0, a) + core + '\n' + s.slice(b);
if (out !== s) { fs.writeFileSync(html, out); console.log('Inline core updated.'); } else console.log('Inline core already up to date.');
