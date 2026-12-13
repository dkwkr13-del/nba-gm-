// 파워 랭킹 · 올스타 주말 테스트(asw.js): 매주 30팀 순위 · 시즌 말 순위와 성적 일치 · 3점/덩크 콘테스트·올스타 게임 · 주 난수 불변 · 경기 결과 불변
// 실행: node NBA_GM/web/tests/asw_test.js [시즌 수=1]   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
const SEASONS = +(process.argv[2] || 1);
(async () => {
  const b = await chromium.launch(), errs = []; const pg = await b.newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate((SEASONS) => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']), M = [];
    const runTo = (ph, lim = 900) => { let n = 0; while (G.phase !== ph && n++ < lim) stepOne(); };
    previewLeague(7, 'real'); startGame(4, 7); G.easy = true; runTo('reg');
    for (let s = 0; s < SEASONS; s++) {
      const S = G.S; let n = 0, wk = 0, valid = true;
      while (G.phase === 'reg' && n++ < 400) { stepOne(); if (S.prk && S.prk.wk !== wk) { wk = S.prk.wk; if (new Set(S.prk.r).size !== 30) valid = false; }
        if (S.allstar && G.asw && G.asw.y === G.year && !S._aswck) { S._aswck = 1;
          const r0 = RNG.s, A0 = JSON.stringify(G.asw); delete G.asw; G.aswHist.pop(); const f0 = G.metrics.fan; aswRun(); G.metrics.fan = f0;
          if (s === 0) ok('A3', RNG.s === r0 && JSON.stringify(G.asw) === A0, `올스타 주말 다시 돌려도 결과 같음 ${JSON.stringify(G.asw) === A0} · 주 난수 그대로 ${RNG.s === r0}`); } }
      if (s === 0) {
        ok('A1', valid && wk >= 20, `파워 랭킹 ${wk}주 발표, 매주 30팀 한 번씩 ${valid}`);
        const P = S.prk.r, byW = [...Array(30).keys()].sort((a, b) => S.rec[b][0] - S.rec[a][0]), top5 = P.slice(0, 5).filter(t => byW.slice(0, 8).includes(t)).length;
        ok('A2', top5 >= 4, `마지막 파워 랭킹 1~5위 중 승수 8위 안 ${top5}팀 (${P.slice(0, 5).map(t => ABBR[t] + ' ' + S.rec[t][0] + '승').join(', ')})`);
        const A = G.asw; ok('A4', A && A.tp && A.tp.r1.length === 8 && A.tp.fin.length === 3 && A.tp.r1.every(x => x[3] >= 8 && x[3] <= 40) && A.dk && A.dk.r1.length === 4 && A.dk.fin.length === 2 && A.dk.r1.every(x => x[3] >= 60 && x[3] <= 100),
          `3점 ${A && A.tp ? A.tp.fin.map(x => x[1] + ' ' + x[3]).join(' / ') : '-'} · 덩크 ${A && A.dk ? A.dk.fin.map(x => x[1] + ' ' + x[3]).join(' / ') : '-'}`);
        ok('A5', A && A.asg && (A.asg.ws === 'E' ? A.asg.e > A.asg.w : A.asg.w > A.asg.e) && A.asg.e >= 140 && A.asg.w >= 140 && S.allstar[A.asg.ws].includes(A.asg.mvp), `올스타 게임 동부 ${A.asg.e} - ${A.asg.w} 서부 · MVP ${A.asg.mvpN}`);
        ok('A6', typeof prkHtml === 'function' && prkHtml().includes('파워 랭킹') && aswHtml().includes('3점슛 콘테스트'), '리그 화면 탭 표시');
      }
      const A = G.asw, tpw = A.tp && findPlayer(A.tp.w), dkp = A.dk ? A.dk.r1.map(x => findPlayer(x[0])).filter(Boolean) : [];
      M.push(`${G.year}: 3점 ${A.tp ? A.tp.fin[0][1] + ' ' + A.tp.fin[0][3] + '점(3점 능력 ' + (tpw ? rtA(tpw, 'three') : '?') + ')' : '-'} · 덩크 참가 나이 ${dkp.map(p => p.age).join('/')} 종합 ${dkp.map(p => p.ovr).join('/')} · ASG ${A.asg.e}-${A.asg.w}`);
      if (s < SEASONS - 1) runTo('reg', 1500);
    }
    return { out, M };
  }, SEASONS);
  let f = 0; for (const [id, p, n] of R.out) { console.log(`${p ? 'PASS' : 'FAIL'} ${id} ${n}`); if (!p) f++; }
  for (const m of R.M) console.log('측정 ' + m);
  if (errs.length) console.log('페이지 오류: ' + errs.slice(0, 3).join(' | '));
  console.log(f ? `${f}개 실패` : '모두 통과'); await b.close();
})();
