// Age-curve check (v0.39): All-NBA / MVP / top-30 ages at each award ceremony and mean OVR change by age.
// Usage: node tools/agecheck.js . [seasons=15] [seed]
const G = require(process.argv[2] + '/tests/load.js'); const N = Number(process.argv[3] || 15), seed = process.argv[4] || 'age1';
const w = G.Game.newGame({ seed, userTid: 'BOS', mode: 'real' });
w.settings.autoDraftUser = true; w.settings.notify = { injuries: false, offers: false, owner: false, draft: false };
const rows = []; const dByAge = {};
for (let s = 0; s < N; s++) {
  G.AI.fillRoster(w, w.userTid, 14); G.AI.trimRoster(w, w.userTid, 15); G.Game.startRegularSeason(w);
  let g = 0; while (w.phase !== 'draft' && g++ < 200) { G.Game.advance(w, { until: 'playoffs-end' }); if (w.gm.fired && w.jobOffers) { G.Owner.takeJob(w, w.jobOffers[0]); G.AI.fillRoster(w, w.userTid, 14); } }
  const A = w.history.awards[w.history.awards.length - 1];
  const an = A.list.filter(x => /All-NBA/.test(x.award)).map(x => w.players[x.pid].age);
  const mvp = w.players[A.list.find(x => x.award === 'MVP').pid].age;
  const act = Object.values(w.players).filter(p => p.tid);
  const top = act.map(p => [p.age, G.Scouting.trueOvr(p)]).sort((a, b) => b[1] - a[1]);
  const avg = a => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
  rows.push({ s: w.season, mvp, allNba: avg(an), top30: avg(top.slice(0, 30).map(x => x[0])), top100: avg(top.slice(0, 100).map(x => x[0])), league: avg(act.map(p => p.age)) });
  G.Game.advance(w, { until: 'event' }); while (w.phase === 'freeagency') G.Game.advance(w, { until: 'event' });
  for (const p of Object.values(w.players)) { const h = p.ovrHist; if (p.tid && h && h.length && h[h.length - 1].season === w.season - 1) { const a = p.age - 1; const d = G.Scouting.trueOvr(p) - h[h.length - 1].ovr; (dByAge[a] = dByAge[a] || []).push(d); } }
}
const avg = a => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2);
const last = rows.slice(Math.floor(N / 3));
console.log(JSON.stringify({ mvp: avg(last.map(r => r.mvp)), allNba: avg(last.map(r => r.allNba)), top30: avg(last.map(r => r.top30)), top100: avg(last.map(r => r.top100)), league: avg(last.map(r => r.league)) }));
console.log(Object.keys(dByAge).filter(a => a >= 19 && a <= 36).map(a => `${a}:${avg(dByAge[a])}(${dByAge[a].length})`).join(' '));
console.log(rows.slice(0, 3).map(r => JSON.stringify(r)).join('\n'));
