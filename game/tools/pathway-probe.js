// v0.92 성장 경로 점검(§07): 드래프트에서 지명받지 못하거나 NBA에서 밀려난 젊은 선수(24세 이하)가 어디로 가고, 몇 년 뒤
// NBA 로스터로 돌아오는지 잰다. 사용: node tools/pathway-probe.js [seasons=6] [seed=pw1]
'use strict';
const path = require('path');
const G = require(path.join(__dirname, '../tests/load.js'));
const SEASONS = +(process.argv[2] || 6), SEED = process.argv[3] || 'pw1';
const w = G.Game.newGame({ seed: SEED, userTid: 'BOS', mode: 'real' });
w.settings.autoDraftUser = true; w.settings.notify = { injuries: false, offers: false, owner: false, draft: false };
const ovr = p => G.Players.ovrOf(p.attrs);
const track = {}; // pid → { left: season, where, o0, age0, back: season|null, bestO }
const where = p => p.status === 'overseas' ? (p.abroad ? p.abroad.league : 'abroad') : p.status;
for (let s = 0; s < SEASONS; s++) {
  G.AI.fillRoster(w, w.userTid, 14); G.AI.trimRoster(w, w.userTid, 15);
  G.Game.startRegularSeason(w); let g = 0;
  while (w.phase !== 'draft' && g++ < 200) G.Game.advance(w, { until: 'playoffs-end' });
  G.Game.advance(w, { until: 'event' }); while (w.phase === 'freeagency') G.Game.advance(w, { until: 'event' });
  for (const p of Object.values(w.players)) {
    if (!p.attrs) continue; const t = track[p.id];
    if (!t && p.age <= 24 && (p.status === 'overseas' || p.status === 'semipro')) track[p.id] = { left: w.season, where: where(p), o0: ovr(p), age0: p.age, back: null, bestO: ovr(p) };
    else if (t) { t.bestO = Math.max(t.bestO, ovr(p)); if (!t.back && p.tid && p.status === 'active') t.back = w.season; }
  }
  process.stderr.write(`season ${s + 1}/${SEASONS}\n`);
}
const rows = Object.values(track), by = {};
for (const r of rows) { const k = r.where; const b = by[k] = by[k] || { n: 0, back: 0, o0: 0, gain: 0 }; b.n++; b.o0 += r.o0; b.gain += r.bestO - r.o0; if (r.back) b.back++; }
console.log(`${SEASONS}시즌 · 24세 이하로 NBA 밖으로 나간 선수 ${rows.length}명`);
for (const [k, b] of Object.entries(by)) console.log(`  ${k}: ${b.n}명 · 출발 OVR 평균 ${(b.o0 / b.n).toFixed(1)} · 최고 OVR 상승 평균 ${(b.gain / b.n).toFixed(1)} · NBA 복귀 ${b.back}명(${Math.round(b.back / b.n * 100)}%)`);
const ret = rows.filter(r => r.back); console.log(`  복귀까지 평균 ${ret.length ? (ret.reduce((a, r) => a + r.back - r.left, 0) / ret.length).toFixed(1) : '-'}시즌`);
// undrafted classes: where are they now
const ud = Object.values(w.players).filter(p => p.undrafted && p.attrs), st = {};
for (const p of ud) { const k = p.status === 'active' ? (p.contract && p.contract.type === 'twoway' ? 'NBA 투웨이' : 'NBA 로스터') : where(p); st[k] = (st[k] || 0) + 1; }
console.log(`미지명 선수 ${ud.length}명 현재: ${JSON.stringify(st)}`);
const gone = Object.values(w.players).filter(p => p.undrafted && !p.attrs).length; console.log(`  기록 정리(삭제)된 미지명 선수 ${gone}명`);
