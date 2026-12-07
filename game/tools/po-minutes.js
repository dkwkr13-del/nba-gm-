// 정규시즌 대비 플레이오프 출전 시간(팀 내 정규시즌 출전시간 순위 1-3 / 4-7 / 8+)
// 사용: node tools/po-minutes.js <seed>  (2시즌)
const G = require(require('path').join(__dirname, '../tests/load.js'));
if (process.env.POROT) G.Match._poRot = JSON.parse(process.env.POROT);
const w = G.Game.newGame({ seed: process.argv[2], userTid: 'BOS', mode: 'real' }); w.settings.autoDraftUser = true; w.settings.notify = { injuries: false, offers: false, owner: false, draft: false };
const rows = [];
for (let s = 0; s < 2; s++) {
  G.AI.fillRoster(w, w.userTid, 14); G.AI.trimRoster(w, w.userTid, 15); G.Game.startRegularSeason(w);
  let g = 0; while (w.phase !== 'draft' && g++ < 400) G.Game.advance(w, { until: 'playoffs-end' });
  for (const p of Object.values(w.players)) { const po = (p.stats || []).find(x => x.season === w.season && x.playoffs && x.gp >= 4), rs = (p.stats || []).find(x => x.season === w.season && !x.playoffs && x.tid === (po && po.tid) && x.gp >= 40);
    if (po && rs) rows.push({ rs: rs.min / rs.gp, po: po.min / po.gp, rk: 0, tid: w.season + po.tid, pid: p.id }); }
  G.Game.advance(w, { until: 'event' }); while (w.phase === 'freeagency') G.Game.advance(w, { until: 'event' });
}
// rank within team by RS mpg
const by = {}; rows.forEach(r => (by[r.tid] = by[r.tid] || []).push(r));
const out = { top3: [0, 0, 0], r4_7: [0, 0, 0], r8p: [0, 0, 0] };
for (const t in by) { const a = by[t].sort((x, y) => y.rs - x.rs); a.forEach((r, i) => { const k = i < 3 ? 'top3' : i < 7 ? 'r4_7' : 'r8p'; out[k][0] += r.rs; out[k][1] += r.po; out[k][2]++; }); }
for (const k in out) console.log(k, 'RS', (out[k][0] / out[k][2]).toFixed(1), 'PO', (out[k][1] / out[k][2]).toFixed(1), 'n', out[k][2]);
