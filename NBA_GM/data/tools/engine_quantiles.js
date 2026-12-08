// 엔진 균형 분포(가상 리그 번인 후 로스터 OVR)의 분위수 — 실제 선수 OVR 매핑의 기준선
const e = require('../../web/engine.js');
const qs = []; const N = 101;
for (const seed of [11, 22, 33, 44, 55]) {
  e.newLeague(seed, 0); const o = Object.values(e.G.teams).flat().map(p => p.ovr).sort((a, b) => b - a);
  qs.push([...Array(N).keys()].map(i => o[Math.min(o.length - 1, Math.floor(i / (N - 1) * (o.length - 1)))]));
}
const avg = [...Array(N).keys()].map(i => +(qs.reduce((a, q) => a + q[i], 0) / qs.length).toFixed(2));
require('fs').writeFileSync(__dirname + '/engine_quantiles.json', JSON.stringify({ note: '내림차순 분위수(0=최고). seeds 11,22,33,44,55 평균', q: avg }));
console.log(avg.filter((_, i) => i % 10 === 0).join(' '));
