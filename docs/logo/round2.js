const fs = require('fs');
/* "Hi" monogram: tall H stem + crossbar + short i stem + coin dot. ink = letter colour, coin = coin colour, cut = cutout colour (the surface behind) */
const V = {
  'H1 solid coin': (ink, coin, cut) => `<rect x="24" y="18" width="18" height="84" rx="9" fill="${ink}"/><rect x="78" y="50" width="18" height="52" rx="9" fill="${ink}"/><rect x="33" y="58" width="54" height="16" rx="8" fill="${ink}"/><circle cx="87" cy="30" r="13" fill="${coin}"/>`,
  'H2 coin = equals': (ink, coin, cut) => `<rect x="24" y="18" width="18" height="84" rx="9" fill="${ink}"/><rect x="78" y="50" width="18" height="52" rx="9" fill="${ink}"/><rect x="33" y="58" width="54" height="16" rx="8" fill="${ink}"/><circle cx="87" cy="30" r="13.5" fill="${coin}"/><rect x="79.5" y="24.6" width="15" height="3.6" rx="1.8" fill="${cut}"/><rect x="79.5" y="32" width="15" height="3.6" rx="1.8" fill="${cut}"/>`,
  'H3 coin = rupee': (ink, coin, cut) => `<rect x="24" y="18" width="18" height="84" rx="9" fill="${ink}"/><rect x="78" y="50" width="18" height="52" rx="9" fill="${ink}"/><rect x="33" y="58" width="54" height="16" rx="8" fill="${ink}"/><circle cx="87" cy="30" r="14" fill="${coin}"/><g transform="translate(87 30) scale(15)"><path d="${'M-.28 -.4H.28M-.28 -.15H.28M-.28 -.4H-.02C.3 -.4 .3 .1 -.02 .1H-.28L.2 .6'}" fill="none" stroke="${cut}" stroke-width=".2" stroke-linecap="round" stroke-linejoin="round"/></g>`,
  'H4 notch crossbar': (ink, coin, cut) => `<rect x="24" y="18" width="18" height="84" rx="9" fill="${ink}"/><rect x="78" y="50" width="18" height="52" rx="9" fill="${ink}"/><path d="M33 58h54a8 8 0 0 1 0 16H33a8 8 0 0 1 0-16z" fill="${ink}"/><circle cx="87" cy="30" r="13.5" fill="${coin}"/><rect x="79.5" y="24.6" width="15" height="3.6" rx="1.8" fill="${cut}"/><rect x="79.5" y="32" width="15" height="3.6" rx="1.8" fill="${cut}"/><rect x="42" y="64" width="36" height="4" rx="2" fill="${cut}" opacity=".0"/>`
};
const grad = `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6a58"/><stop offset="1" stop-color="#d93626"/></linearGradient></defs>`;
const cell = (n, f) => {
  const icon = `<svg viewBox="0 0 120 120" width="150" height="150">${grad}<rect width="120" height="120" rx="27" fill="url(#g)"/>${f('#fff', '#fff', '#e8402f')}</svg>`;
  const paper = `<svg viewBox="0 0 120 120" width="150" height="150"><rect width="120" height="120" rx="14" fill="#f6f3ee"/>${f('#17140f', '#ea4535', '#f6f3ee')}</svg>`;
  const rev = `<svg viewBox="0 0 120 120" width="150" height="150"><rect width="120" height="120" rx="14" fill="#17140f"/>${f('#ffffff', '#ff6a58', '#17140f')}</svg>`;
  const sm = [64, 32, 16].map(s => `<svg viewBox="0 0 120 120" width="${s}" height="${s}">${grad}<rect width="120" height="120" rx="27" fill="url(#g)"/>${f('#fff', '#fff', '#e8402f')}</svg>`).join('');
  const mono = `<svg viewBox="0 0 120 120" width="44" height="44">${f('#17140f', '#17140f', '#ffffff')}</svg>`;
  return `<div class="c"><div class="r">${icon}${paper}${rev}</div><div class="s">${sm}${mono}</div><b>${n}</b></div>`;
};
fs.writeFileSync('round2.html', `<!doctype html><meta charset=utf8><style>body{margin:0;padding:24px;background:#ebe7df;font:14px system-ui;display:grid;grid-template-columns:repeat(2,1fr);gap:18px}.c{background:#fff;border-radius:22px;padding:16px}.r{display:flex;gap:10px;justify-content:center}.s{display:flex;gap:16px;align-items:center;justify-content:center;margin-top:12px}b{display:block;text-align:center;margin-top:10px}</style>${Object.entries(V).map(([n, f]) => cell(n, f)).join('')}`);
