// Decomposes league talent change per offseason: development of continuing players vs entrants vs exits.
const G = require('./load.js');
const N = Number(process.argv[3] || 6);
const w = G.Game.newGame({ seed: process.argv[2] || 'inf', userTid: 'BOS', mode: 'real' });
w.settings.autoDraftUser = true; w.settings.notify = {};
const pool = () => Object.values(w.players).filter(p => p.status === 'active' && p.tid && p.contract && p.contract.type !== 'twoway');
const ovr = p => G.Players.ovrOf(p.attrs);
for (let s = 0; s < N; s++) {
  G.AI.fillRoster(w, w.userTid, 14); G.AI.trimRoster(w, w.userTid, 15);
  G.Game.startRegularSeason(w);
  let g = 0; while (w.phase !== 'draft' && g++ < 100) { G.Game.advance(w, { until: 'playoffs-end' }); if (w.gm.fired && w.jobOffers) G.Owner.takeJob(w, w.jobOffers[0]); }
  const before = new Map(pool().map(p => [p.id, ovr(p)]));
  const meanB = [...before.values()].reduce((a, b) => a + b, 0) / before.size;
  G.Game.advance(w, { until: 'event' });
  while (w.phase === 'freeagency') G.Game.advance(w, { until: 'event' });
  if (w.gm.fired && w.jobOffers) G.Owner.takeJob(w, w.jobOffers[0]);
  const after = pool();
  const cont = after.filter(p => before.has(p.id));
  const ent = after.filter(p => !before.has(p.id));
  const exits = [...before.keys()].filter(id => !after.some(p => p.id === id)).map(id => before.get(id));
  const dev = cont.reduce((a, p) => a + ovr(p) - before.get(p.id), 0) / cont.length;
  const m = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const meanA = m(after.map(ovr));
  const byAge = {}; for (const p of cont) { const b = p.age <= 23 ? '≤23' : p.age <= 27 ? '24-27' : p.age <= 31 ? '28-31' : '32+'; (byAge[b] = byAge[b] || []).push(ovr(p) - before.get(p.id)); }
  console.log(`${w.season - 1}→${w.season}: mean ${meanB.toFixed(2)}→${meanA.toFixed(2)} | continuing dev ${dev.toFixed(2)} (n=${cont.length}) by age ${Object.entries(byAge).map(([k, v]) => k + ':' + m(v).toFixed(2)).join(' ')} | entrants ${ent.length} avg ${m(ent.map(ovr)).toFixed(1)} (rookies ${ent.filter(p => p.draft && p.draft.year === w.season - 1).length}) | exits ${exits.length} avg ${m(exits).toFixed(1)}`);
}
