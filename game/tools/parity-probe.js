// v0.47: title-parity probe. Champions only (no saves/validation), so more seeds fit in the same time than tests/longrun.js.
// The 3-seed long run alone cannot tell parity changes from seed noise (distinct champions vary by ±2~3 between seeds).
// Usage: node tools/parity-probe.js [seasons=30] [seeds=lr1,...,lr8] [out=reports/parity.json] [game dir=..]
// Several processes can split the seeds and be merged with --merge a.json b.json ... out.json
'use strict';
const fs = require('fs'), path = require('path');
if (process.argv[2] === '--merge') {
  const files = process.argv.slice(3, -1), out = process.argv[process.argv.length - 1];
  const parts = files.map(f => JSON.parse(fs.readFileSync(f, 'utf8')));
  const m = { version: parts[0].version, seasons: parts[0].seasons, results: Object.assign({}, ...parts.map(p => p.results)) };
  fs.writeFileSync(out, JSON.stringify(m)); console.log(summary(m)); process.exit(0);
}
const SEASONS = +(process.argv[2] || 30), SEEDS = (process.argv[3] || 'lr1,lr2,lr3,lr4,lr5,lr6,lr7,lr8').split(',');
const OUT = process.argv[4] || path.join(__dirname, '../reports/parity.json');
const G = require(path.join(process.argv[5] || path.join(__dirname, '..'), 'tests/load.js'));
function titles(champs) {
  const c = {}; let streak = 1, best = 1;
  champs.forEach((t, i) => { c[t] = (c[t] || 0) + 1; if (i && champs[i - 1] === t) best = Math.max(best, ++streak); else streak = 1; });
  return { distinct: Object.keys(c).length, maxTitles: Math.max(...Object.values(c)), longestStreak: best };
}
function summary(m) {
  const r = Object.values(m.results), k = key => r.map(x => x[key]);
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length, sd = a => Math.sqrt(a.reduce((x, y) => x + (y - mean(a)) ** 2, 0) / Math.max(1, a.length - 1));
  return `parity ${m.version} ${r.length} seeds × ${m.seasons}: distinct ${k('distinct').join(',')} mean ${mean(k('distinct')).toFixed(2)} sd ${sd(k('distinct')).toFixed(2)}; max titles ${mean(k('maxTitles')).toFixed(2)}; streak ${mean(k('longestStreak')).toFixed(2)}`;
}
if (require.main === module) {
  const m = { version: G.VERSION.game, seasons: SEASONS, results: {} };
  for (const seed of SEEDS) {
    const w = G.Game.newGame({ seed, userTid: 'BOS', mode: 'real' });
    w.settings.autoDraftUser = true; w.settings.notify = { injuries: false, offers: false, owner: false, draft: false };
    const champs = [], rank = [], series = [];
    for (let s = 0; s < SEASONS; s++) {
      G.AI.fillRoster(w, w.userTid, 14); G.AI.trimRoster(w, w.userTid, 15); G.Game.startRegularSeason(w);
      let g = 0; while (w.phase !== 'draft' && g++ < 200) { G.Game.advance(w, { until: 'playoffs-end' }); if (w.gm.fired && w.jobOffers) { G.Owner.takeJob(w, w.jobOffers[0]); G.AI.fillRoster(w, w.userTid, 14); } }
      const ch = w.history.champions[w.history.champions.length - 1].champion; champs.push(ch);
      rank.push(w.history.seasons[w.history.seasons.length - 1].standings.findIndex(x => x.tid === ch) + 1);
      const st = w.history.seasons[w.history.seasons.length - 1].standings, pct = Object.fromEntries(st.map(x => [x.tid, x.w / (x.w + x.l)]));
      if (w.playoffs && w.playoffs.rounds) w.playoffs.rounds.forEach(rd => rd.forEach(x => { if (!x.winner) return; const l = x.winner === x.hi ? x.lo : x.hi; series.push([Math.round((pct[x.winner] - pct[l]) * 820) / 10, x.w[0] + x.w[1]]); }));
      G.Game.advance(w, { until: 'event' }); while (w.phase === 'freeagency') G.Game.advance(w, { until: 'event' });
      if (w.gm.fired && w.jobOffers) G.Owner.takeJob(w, w.jobOffers[0]);
    }
    m.results[seed] = { champs, champRecordRank: rank, series, ...titles(champs) }; // series: [record gap in wins (winner − loser, per 82), games]
    fs.writeFileSync(OUT, JSON.stringify(m)); console.log(seed, m.results[seed].distinct, champs.join(' '));
  }
  console.log(summary(m));
}
module.exports = { titles };
