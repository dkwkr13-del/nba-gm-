// 상위 득점 분포 테스트 (engine.js assignRoles — 합친 뒤 포제션 엔진 기준: 사용률 정규화 USG_POW · 상한 여유 USG_HEAD, 룰_경기엔진 §57-USG)
// 기준: B-Ref 2023-24~2025-26 정규시즌 40경기+ — 득점 1위 33.9/32.7/33.5 · 2위 30.4/30.4/31.1 · 5위 27.1/27.6/28.3 · 30점+ 3/2/2명 (leagues/NBA_20xx_totals, 2026-12-11 수집)
// 실행: node NBA_GM/web/tests/scoring_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    // S0 상한 여유: 시즌 사용률 상한 = 보이는 사용률 + 1.5%p 이하(옛 +3%p는 스타 득점을 부풀림, §57-USG 4) · 정규화 지수 1~2 사이(실측 1.25)
    ok('S0', USG_HEAD <= .015 + 1e-9 && USG_POW > 1 && USG_POW < 2, `여유 +${(USG_HEAD * 100).toFixed(1)}%p · 지수 ${USG_POW}`);
    const S = []; let capBad = 0, capN = 0;
    for (const sd of [11, 22]) { previewLeague(sd, 'real'); startGame(4, sd); UI.started = true; G.easy = true;
      for (let s = 0; s < 4; s++) { let k = 0; while (G.phase !== 'po' && k++ < 4000) { if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } stepOne(); }
        const L = allPlayers().filter(p => p.ss && p.ss.g >= 40).map(p => p.ss.pts / p.ss.g).sort((a, c) => c - a); S.push({ top: L[0], s2: L[1], s5: L[4], c30: L.filter(v => v >= 30).length, c25: L.filter(v => v >= 25).length });
        for (const t in G.teams) { if (+t === G.user) continue; for (const p of G.teams[t]) { if (!p.mpg || !(p.usgVis > .3)) continue; capN++; const u = rkUsgCap(p, p.usgVis * rkUsgMul(p, +t)); if (p.usg > u + USG_HEAD + .002) capBad++; } }
        let m = 0; while (G.phase === 'po' && m++ < 400) stepOne(); } }
    const avg = f => S.reduce((a, x) => a + f(x), 0) / S.length;
    ok('S1', avg(x => x.top) >= 31 && avg(x => x.top) <= 35.5, `득점 1위 평균 ${avg(x => x.top).toFixed(1)}점 (${S.length}시즌; 실제 31.1~33.9, 허용 31~35.5)`);
    ok('S2', avg(x => x.s2) <= 33 && avg(x => x.s5) <= 30.5, `2위 ${avg(x => x.s2).toFixed(1)} · 5위 ${avg(x => x.s5).toFixed(1)} (실제 30.4~31.1 · 27.1~28.3)`);
    ok('S3', avg(x => x.c30) >= .8 && avg(x => x.c30) <= 4, `30점+ 시즌당 ${avg(x => x.c30).toFixed(1)}명 (실제 2~3, 허용 0.8~4) · 25점+ ${avg(x => x.c25).toFixed(1)}명 (실제 13~16 — 중간층은 depth_test)`);
    ok('S4', capN >= 50 && capBad === 0, `AI 구단 상한 .30+ 선수 ${capN}건 중 개인 상한 초과 ${capBad}건`);
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
