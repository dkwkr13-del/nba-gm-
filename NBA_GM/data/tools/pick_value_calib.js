// 지명권 가치 보정: 엔진 드래프트에서 순번별로 뽑힌 선수의 '관측 기반 AI 가치'(추정 OVR·나이·신인 계약) 평균
// 실행: node NBA_GM/data/tools/pick_value_calib.js  (빌드된 web/nba_gm.html 필요) → data/tools/pick_value_calib.json
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); await pg.goto('file://' + path.resolve(__dirname, '../../web/nba_gm.html'));
  const r = await pg.evaluate(() => { const S = Array.from({ length: 60 }, () => []);
    for (let seed = 1; seed <= 25; seed++) { previewLeague(seed * 7919, 'fict'); for (let k = 0; k < 2; k++) { summarySeason();
      for (const e of G.draft.log) { const p = findPlayer(e.id) || (G.drafted || []).find(x => x.id === e.id); if (!p) continue;
        const q = Object.assign({}, p, { ovr: e.est, est: e.est, age: e.age, peak: e.est + Math.max(0, 24 - e.age) * 1.2, sal: rookieSal(e.n, G.year), years: e.n <= 30 ? 4 : 2 }); S[e.n - 1].push(tradeValue(q, G.year)); } } }
    return S.map(a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null); });
  const sm = r.map((v, i) => { const w = r.slice(Math.max(0, i - 2), i + 3).filter(x => x != null); return +(w.reduce((a, b) => a + b, 0) / w.length).toFixed(2); });
  for (let i = 1; i < 60; i++) if (sm[i] > sm[i - 1]) sm[i] = sm[i - 1];   // 단조 감소
  fs.writeFileSync(path.resolve(__dirname, 'pick_value_calib.json'), JSON.stringify({ note: '엔진 가상 리그 25개 시드 × 드래프트 2회, 순번별 지명 선수의 관측 기반 가치(tradeValue, est 기준) 평균, ±2순번 이동평균·단조 보정', raw: r.map(v => v == null ? null : +v.toFixed(2)), smooth: sm }, null, 1));
  console.log(sm.map((v, i) => `${i + 1}:${v}`).join(' ')); await b.close();
})();
