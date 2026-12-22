/* Logo exploration: each candidate is a function (ink, accent) -> svg inner markup in a 120x120 box. */
const C = {
  // 1 Ledger H: two pill stems, double crossbar touching both
  ledgerH: (k, a) => `<rect x="26" y="20" width="18" height="80" rx="9" fill="${k}"/><rect x="76" y="20" width="18" height="80" rx="9" fill="${k}"/><rect x="38" y="44" width="44" height="11" rx="5.5" fill="${a}"/><rect x="38" y="65" width="44" height="11" rx="5.5" fill="${a}"/>`,
  // 2 Floating equals between stems (closure does the H)
  floatH: (k, a) => `<rect x="24" y="20" width="16" height="80" rx="8" fill="${k}"/><rect x="80" y="20" width="16" height="80" rx="8" fill="${k}"/><rect x="48" y="44" width="24" height="11" rx="5.5" fill="${a}"/><rect x="48" y="65" width="24" height="11" rx="5.5" fill="${a}"/>`,
  // 3 Coin with equals cut-through
  coinEq: (k, a) => `<circle cx="60" cy="60" r="42" fill="${k}"/><rect x="34" y="46" width="52" height="10" rx="5" fill="${a}"/><rect x="34" y="66" width="52" height="10" rx="5" fill="${a}"/>`,
  // 4 Dot over double rule (books closed)
  dotRule: (k, a) => `<circle cx="60" cy="42" r="24" fill="${k}"/><rect x="26" y="78" width="68" height="9" rx="4.5" fill="${a}"/><rect x="26" y="93" width="68" height="9" rx="4.5" fill="${a}"/>`,
  // 5 H as a rupee: left stem, right stem with a hooked top bowl (the rupee curve), double bars crossing both
  rupeeH: (k, a) => `<path d="M33 20v80" stroke="${k}" stroke-width="17" stroke-linecap="round" fill="none"/><path d="M87 100V45a25 25 0 0 0-25-25H33" stroke="${k}" stroke-width="17" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="24" y="52" width="72" height="9" rx="4.5" fill="${a}"/><rect x="24" y="68" width="72" height="9" rx="4.5" fill="${a}"/>`,
  // 6 H whose right stem is a coin (individual + money): tall stem, bars, coin top-right
  coinH: (k, a) => `<rect x="26" y="20" width="18" height="80" rx="9" fill="${k}"/><rect x="76" y="46" width="18" height="54" rx="9" fill="${k}"/><circle cx="85" cy="30" r="12" fill="${a}"/><rect x="38" y="52" width="40" height="10" rx="5" fill="${a}"/><rect x="38" y="68" width="40" height="10" rx="5" fill="${a}"/>`,
  // 7 Shifted double bars: the H crossbar is a stepped pair (looks like an upward trend and a rupee bar pair)
  stepH: (k, a) => `<rect x="26" y="20" width="18" height="80" rx="9" fill="${k}"/><rect x="76" y="20" width="18" height="80" rx="9" fill="${k}"/><rect x="38" y="38" width="44" height="11" rx="5.5" fill="${a}"/><rect x="38" y="58" width="44" height="11" rx="5.5" fill="${a}" transform="translate(0 0)"/><circle cx="60" cy="84" r="6.5" fill="${a}"/>`,
  // 8 Seal: circle badge with slim double-bar H
  sealH: (k, a) => `<circle cx="60" cy="60" r="44" fill="${k}"/><rect x="36" y="33" width="11" height="54" rx="5.5" fill="${a}"/><rect x="73" y="33" width="11" height="54" rx="5.5" fill="${a}"/><rect x="43" y="50" width="34" height="7" rx="3.5" fill="${a}"/><rect x="43" y="63" width="34" height="7" rx="3.5" fill="${a}"/>`
};
const names = { ledgerH: 'Ledger H', floatH: 'Floating equals', coinEq: 'Coin equals', dotRule: 'Dot on double rule', rupeeH: 'Rupee-H', coinH: 'Coin H', stepH: 'H with dot', sealH: 'Seal H' };
module.exports = { C, names };
if (require.main === module) {
  const fs = require('fs');
  const cell = (id, name) => {
    const icon = `<svg viewBox="0 0 120 120" width="150" height="150"><rect width="120" height="120" rx="27" fill="#ea4535"/>${C[id]('#ffffff', '#ffffff')}</svg>`;
    const mark = `<svg viewBox="0 0 120 120" width="150" height="150">${C[id]('#17140f', '#ea4535')}</svg>`;
    const small = [64, 32, 16].map(s => `<svg viewBox="0 0 120 120" width="${s}" height="${s}"><rect width="120" height="120" rx="27" fill="#ea4535"/>${C[id]('#ffffff', '#ffffff')}</svg>`).join('');
    const mono = `<svg viewBox="0 0 120 120" width="48" height="48">${C[id]('#17140f', '#17140f')}</svg>`;
    return `<div class="c"><div class="r">${icon}${mark}</div><div class="s">${small}${mono}</div><b>${id.length ? name : ''}</b></div>`;
  };
  fs.writeFileSync('explore.html', `<!doctype html><meta charset=utf8><style>body{margin:0;padding:24px;background:#f6f3ee;font:14px system-ui;display:grid;grid-template-columns:repeat(4,1fr);gap:18px}.c{background:#fff;border-radius:22px;padding:16px}.r{display:flex;gap:10px;justify-content:center}.s{display:flex;gap:14px;align-items:center;justify-content:center;margin-top:12px}b{display:block;text-align:center;margin-top:10px}</style>${Object.keys(C).map(id => cell(id, names[id])).join('')}`);
}
