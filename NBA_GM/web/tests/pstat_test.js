// 유망주 리그 기록 테스트(pstat.js): 시즌 전엔 기록 없음 · 시즌 중 쌓임 · 기록 분포(순위대별 득점, 해외·프렙) 실제 수준 · 기록이 평가 오차를 줄임 · 주 난수 불변
// 실행: node NBA_GM/web/tests/pstat_test.js [시드=7]   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
const SEED = +(process.argv[2] || 7);
(async () => {
  const b = await chromium.launch(), errs = []; const pg = await b.newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate((SEED) => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']), M = [];
    const runTo = (ph, lim = 900) => { let n = 0; while (G.phase !== ph && n++ < lim) stepOne(); };
    previewLeague(SEED, 'real'); startGame(4, SEED); G.easy = true;
    const cls = G.scout;
    ok('P1', G.phase !== 'reg' && cls.every(p => pstLine(p) === null), '시즌 전에는 기록 없음');
    runTo('reg'); while (G.S.day < 40) stepOne();
    const mid = cls.map(pstLine).filter(Boolean), r0 = RNG.s; cls.forEach(pstLine); 
    const bad = mid.filter(L => !(L.K >= 1 && L.K <= 4 && L.g >= 4)); ok('P2', mid.length > 100 && !bad.length && RNG.s === r0, `40일째 기록 ${mid.length}명 · 대학 구간 ${[...new Set(mid.filter(L => L.k === '대학').map(L => L.K))].join(',')}/6 · 주 난수 그대로 ${RNG.s === r0}${bad.length ? ' 이상 ' + bad.map(L => L.k + L.K + '/' + L.g).join(',') : ''}`);
    const rk = [...cls].sort((a, c) => c.board - a.board);
    const errMid = cls.reduce((a, p) => a + Math.abs(p.est - p.ovr), 0) / cls.length;
    runTo('draft', 2000);
    const D = G.draft, ord = [...D.cls].sort((a, c) => c.board - a.board), fin = p => pstLine(p);
    const bucket = (lo, hi, f) => { const s = ord.slice(lo, hi).filter(f); return s.length ? s.map(fin).reduce((a, L) => a + L.pts, 0) / s.length : NaN; };
    const col = p => pstKind(p) === '대학', T5 = bucket(0, 5, col), T14 = bucket(5, 14, col), T30 = bucket(14, 30, col), T60 = bucket(30, 60, col), REST = bucket(60, 140, col);
    const ov = D.cls.filter(p => pstKind(p) === '해외').map(fin), pr = D.cls.filter(p => pstKind(p) === '프렙').map(fin);
    const avg = (L, f) => L.length ? L.reduce((a, x) => a + f(x), 0) / L.length : NaN;
    M.push(`대학 득점 1~5위 ${T5.toFixed(1)} · 6~14 ${T14.toFixed(1)} · 15~30 ${T30.toFixed(1)} · 31~60 ${T60.toFixed(1)} · 61~ ${REST.toFixed(1)}`);
    M.push(`해외 ${ov.length}명 ${avg(ov, L => L.mpg).toFixed(1)}분 ${avg(ov, L => L.pts).toFixed(1)}점 · 프렙 ${pr.length}명 ${avg(pr, L => L.pts).toFixed(1)}점 · 대학 경기 수 ${Math.min(...D.cls.filter(col).map(p => fin(p).g))}~${Math.max(...D.cls.filter(col).map(p => fin(p).g))}`);
    const top = ord.slice(0, 5).map(p => `${p.name} ${fin(p).lg} ${fin(p).pts}/${fin(p).reb}/${fin(p).ast} ${(fin(p).fg * 100).toFixed(0)}%`); M.push('상위 5: ' + top.join(' · '));
    ok('P3', T5 >= 15.5 && T5 <= 21 && T14 >= 12.5 && T14 <= 19 && T30 >= 10.5 && T30 <= 17 && T5 > T60 && T60 > REST - 1, `대학 득점: 1~5위 ${T5.toFixed(1)}(실제 약 17~19) · 6~14위 ${T14.toFixed(1)} · 15~30위 ${T30.toFixed(1)}(실제 12~16, 4학년 많음) · 31~60위 ${T60.toFixed(1)}`);
    ok('P4', (!ov.length || (avg(ov, L => L.pts) >= 5 && avg(ov, L => L.pts) <= 12 && avg(ov, L => L.mpg) <= 24)), `해외 후보 평균 ${avg(ov, L => L.mpg).toFixed(1)}분 ${avg(ov, L => L.pts).toFixed(1)}점(실제 15~25분 6~12점)`);
    // P5 기록이 평가 오차를 줄인다: 같은 시점 기록 끈 평가와 비교
    const errOn = D.cls.reduce((a, p) => a + Math.abs(p.est - p.ovr), 0) / D.cls.length; const keep = pstObs; pstObs = () => null; refreshScoutEst(); const errOff = D.cls.reduce((a, p) => a + Math.abs(p.est - p.ovr), 0) / D.cls.length;
    const ai0 = D.cls.reduce((a, p) => a + Math.abs(aiView(7, p).est - p.ovr), 0); pstObs = keep; refreshScoutEst(); const ai1 = D.cls.reduce((a, p) => a + Math.abs(aiView(7, p).est - p.ovr), 0);
    ok('P5', errOn < errOff && ai1 < ai0, `드래프트 때 현재 기량 평균 오차: 우리 ${errOff.toFixed(2)} → ${errOn.toFixed(2)} · AI ${(ai0 / D.cls.length).toFixed(2)} → ${(ai1 / D.cls.length).toFixed(2)} (시즌 중 40일째 ${errMid.toFixed(2)})`);
    ok('P6', pstText(D.cls[0]).includes('이번 시즌 기록'), '후보 화면 기록 카드');
    return { out, M };
  }, SEED);
  let f = 0; for (const [id, p, n] of R.out) { console.log(`${p ? 'PASS' : 'FAIL'} ${id} ${n}`); if (!p) f++; }
  for (const m of R.M) console.log('측정 ' + m);
  if (errs.length) console.log('페이지 오류: ' + errs.slice(0, 3).join(' | '));
  console.log(f ? `${f}개 실패` : '모두 통과'); await b.close();
})();
