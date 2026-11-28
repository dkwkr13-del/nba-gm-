// Long-run A/B experiment for the development link (v0.17): same seed, same team, N seasons.
// Policy arm: every season all our players aged ≤23 get an individual training plan and our highest-leadership veteran (≥30)
// is named mentor. Control arm: no interventions. Reports the growth of young players on our roster.
// Usage: node tools/devlink-exp.js [seasons=8] [seeds=dx1,dx2] [team=OKC]
'use strict';
const fs = require('fs'), path = require('path');
const G = require('../tests/load.js');
const SEASONS = Number(process.argv[2] || 8), SEEDS = (process.argv[3] || 'dx1,dx2').split(','), TEAM = process.argv[4] || 'OKC';

function play(seed, policy) {
  const w = G.Game.newGame({ seed, userTid: TEAM, mode: 'real' });
  w.settings.autoDraftUser = true; w.settings.notify = { injuries: false, offers: false, owner: false, draft: false, mail: false };
  const growth = []; // per young player-season on our roster at rollover
  for (let s = 0; s < SEASONS; s++) {
    G.AI.fillRoster(w, w.userTid, 14); G.AI.trimRoster(w, w.userTid, 15);
    if (policy) {
      const roster = w.teamRoster[w.userTid].map(id => w.players[id]);
      for (const p of roster) if (p.age <= 23) p.devFocus = w.season;
      const vet = roster.filter(p => p.age >= 30).sort((a, b) => b.personality.leadership - a.personality.leadership)[0];
      if (vet) vet.mentor = w.season;
    }
    G.Game.startRegularSeason(w);
    let g = 0; while (w.phase !== 'draft' && g++ < 200) { G.Game.advance(w, { until: 'playoffs-end' }); if (w.gm.fired && w.jobOffers) G.Owner.takeJob(w, w.jobOffers[0]); }
    const young = w.teamRoster[w.userTid].map(id => w.players[id]).filter(p => p.age <= 23).map(p => p.id);
    G.Game.advance(w, { until: 'event' }); while (w.phase === 'freeagency') G.Game.advance(w, { until: 'event' });
    for (const id of young) { const p = w.players[id]; if (p && typeof p.lastDelta === 'number') growth.push(p.lastDelta); }
  }
  const avg = growth.reduce((a, b) => a + b, 0) / Math.max(1, growth.length);
  return { n: growth.length, avg: +avg.toFixed(2) };
}

const rows = [];
for (const seed of SEEDS) {
  const c = play(seed, false), t = play(seed, true);
  rows.push({ seed, control: c, policy: t, diff: +(t.avg - c.avg).toFixed(2) });
  console.log(seed, 'control', c, 'policy', t, 'diff', +(t.avg - c.avg).toFixed(2));
}
const md = [`# 육성 연계 A/B 실험 (${SEASONS}시즌 × ${SEEDS.length}시드, ${TEAM})`, '', `생성: ${new Date().toISOString()} · 버전 ${G.VERSION.game}`, '',
  '정책군: 매 시즌 23세 이하 전원 개인 훈련 계획 + 리더십 최고 30세 이상 베테랑 멘토 지정. 대조군: 개입 없음. 같은 시드라도 성장 차이가 경기 결과와 난수 경로를 바꾸므로, 두 군의 선수 구성은 시간이 지날수록 달라집니다.', '',
  '| 시드 | 대조군 (표본 · 평균 OVR 변화) | 정책군 (표본 · 평균 OVR 변화) | 차이 |', '|---|---|---|---|',
  ...rows.map(r => `| ${r.seed} | ${r.control.n} · ${r.control.avg >= 0 ? '+' : ''}${r.control.avg} | ${r.policy.n} · ${r.policy.avg >= 0 ? '+' : ''}${r.policy.avg} | ${r.diff >= 0 ? '+' : ''}${r.diff} |`), ''].join('\n');
fs.writeFileSync(path.join(__dirname, '../reports/devlink.md'), md);
console.log(md);
