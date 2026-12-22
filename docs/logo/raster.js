/* Exports the logo SVGs to PNG at every size the app needs.  PUP=<path to puppeteer-core> node docs/logo/raster.js
   Rounded icons keep transparent corners; the maskable and apple-touch icons are full bleed. */
const puppeteer = require(process.env.PUP), path = require('path'), fs = require('fs');
const D = __dirname;
const jobs = [
  ['hisaab-icon.svg', 1024, 'png/hisaab-icon-1024.png'], ['hisaab-icon.svg', 512, 'png/hisaab-icon-512.png'], ['hisaab-icon.svg', 192, 'png/hisaab-icon-192.png'],
  ['hisaab-icon.svg', 64, 'png/hisaab-icon-64.png'], ['hisaab-icon.svg', 32, 'png/hisaab-icon-32.png'], ['hisaab-icon.svg', 16, 'png/hisaab-icon-16.png'],
  ['hisaab-icon-square.svg', 180, 'png/apple-touch-icon-180.png'], ['hisaab-icon-maskable.svg', 512, 'png/hisaab-icon-maskable-512.png'], ['hisaab-icon-maskable.svg', 192, 'png/hisaab-icon-maskable-192.png'],
  ['hisaab-mark.svg', 512, 'png/hisaab-mark-512.png'], ['hisaab-lockup.svg', 1200, 'png/hisaab-lockup.png'], ['hisaab-lockup-reversed.svg', 1200, 'png/hisaab-lockup-reversed.png']
];
(async () => {
  fs.mkdirSync(path.join(D, 'png'), { recursive: true });
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new' });
  for (const [src, size, out] of jobs) {
    const p = await b.newPage(), svg = fs.readFileSync(path.join(D, src), 'utf8'), m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg), w = size, h = Math.round(size * m[2] / m[1]);
    await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await p.setContent('<body style="margin:0;background:transparent">' + svg.replace(/width="\d+" height="\d+"/, 'width="' + w + '" height="' + h + '"') + '</body>');
    await p.screenshot({ path: path.join(D, out), omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
    await p.close();
  }
  await b.close();
  console.log('rasterised', jobs.length);
})();
