// Compares simulated per-game stats with the real stats used to build ratings (Pearson r).
const G = require('./load.js');
const seed = process.argv[2] || 's1';
const w = G.Game.newGame({ seed, userTid: 'BOS', mode: 'real' }); w.settings.notify = {};
G.AI.fillRoster(w, 'BOS', 14); G.Game.startRegularSeason(w);
while (w.phase === 'regular') G.Game.advance(w, { days: 200 });
const lines = G.History.seasonLines(w, w.season).filter(x => x.s.gp >= 40 && x.p.statBasis && x.p.statBasis.mp >= 1000);
const r = (xs, ys) => { const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n; let sxy = 0, sxx = 0, syy = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; syy += (ys[i] - my) ** 2; }); return sxy / Math.sqrt(sxx * syy); };
const out = {};
for (const [k, real] of [['pts', 'pts'], ['reb', 'trb'], ['ast', 'ast']]) out[k] = r(lines.map(x => x.pg[k]), lines.map(x => x.p.statBasis[real]));
out.ts = r(lines.map(x => x.pg.ts), lines.map(x => x.p.statBasis.ts));
console.log(JSON.stringify({ n: lines.length, r: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, +v.toFixed(3)])) }));
const big = lines.sort((a, b) => Math.abs(b.pg.pts - b.p.statBasis.pts) - Math.abs(a.pg.pts - a.p.statBasis.pts)).slice(0, 8).map(x => `${x.p.name} sim ${x.pg.pts.toFixed(1)} vs real ${x.p.statBasis.pts}`);
console.log('largest PPG gaps:', big.join(' | '));
module.exports = { w, out, n: lines.length };
