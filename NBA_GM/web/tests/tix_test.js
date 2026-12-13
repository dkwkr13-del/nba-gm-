// 입장권 가격 테스트(tix.js): 기본 가격이면 재정 그대로 · 매진 팀은 올리면 수입↑ · 빈자리 많은 팀은 올리면 수입↓ · 팬 여론 · 주 난수·경기 결과 불변
// 실행: node NBA_GM/web/tests/tix_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), errs = []; const pg = await b.newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    const runTo = (ph, lim = 900) => { let n = 0; while (G.phase !== ph && n++ < lim) stepOne(); };
    // T1 수요 곡선: 매진 팀(수요 1.4)은 120%에 수입↑·점유율 100% 근처, 빈자리 팀(수요 0.7)은 120%에 수입↓, 기본 가격은 배율 1
    const hi = tixMul(1.2, 1.4), lo = tixMul(1.2, .7), b1 = tixMul(1, .9), cut = tixMul(.8, .7);
    ok('T1', hi.rev > 1.1 && hi.att > .9 && lo.rev < 1 && Math.abs(b1.rev - 1) < 1e-9 && cut.att > tixMul(1, .7).att, `수요 1.4: 120% 수입 ${hi.rev.toFixed(3)} 점유 ${(hi.att * 100).toFixed(0)}% · 수요 0.7: 120% 수입 ${lo.rev.toFixed(3)} 점유 ${(lo.att * 100).toFixed(0)}% · 80% 점유 ${(cut.att * 100).toFixed(0)}%`);
    // T2 기본 가격이면 원장 그대로, 120%면 입장권·기타 수입만 달라짐
    previewLeague(7, 'real'); startGame(4, 7); G.easy = true; runTo('reg');
    for (let i = 0; i < 10; i++) stepOne();
    const s0 = JSON.stringify(finEstimate()), sv = Object.assign({}, G.fin.cur); delete G.fin.cur.tN; G.fin.tix = 1; const e1 = finEstimate(); Object.assign(G.fin.cur, sv);
    G.fin.tix = 1.2; delete G.fin.cur.tN; const e2 = finEstimate(); Object.assign(G.fin.cur, sv); G.fin.tix = 1;
    ok('T2', JSON.stringify(e1) === s0 && e2.rev.tv === e1.rev.tv && e2.exp.pay === e1.exp.pay && e2.rev.gate !== e1.rev.gate, `기본 가격 원장 같음 ${JSON.stringify(e1) === s0} · 120% 입장권 ${e1.rev.gate.toFixed(1)} → ${e2.rev.gate.toFixed(1)}M · 기타 ${e1.rev.oth.toFixed(1)} → ${e2.rev.oth.toFixed(1)}M`);
    // T3 가격 바꿔도 주 난수·경기 결과 그대로(저장 상태 두 갈래 비교)
    const snap = JSON.stringify(G), rs = RNG.s; const play = () => { for (let i = 0; i < 6; i++) stepOne(); return { r: JSON.stringify(G.S.rec), s: RNG.s }; };
    const A = play(); const G2 = JSON.parse(snap); Object.keys(G).forEach(k => delete G[k]); Object.assign(G, G2); RNG.s = rs; const f0 = G.metrics.fan; tixSet(1.35); const B = play();
    ok('T3', A.r === B.r && A.s === B.s && G.metrics.fan < f0, `경기 결과 같음 ${A.r === B.r} · 주 난수 같음 ${A.s === B.s} · 팬 여론 ${f0.toFixed(2)} → ${G.metrics.fan.toFixed(2)}`);
    // T4 시즌 정산에 반영: 135%로 시즌 끝까지 → 점유율 표본·정산 원장
    let n = 0; while (G.phase === 'reg' && n++ < 400) stepOne(); const c = G.fin.cur;
    ok('T4', c.tN >= 70 && c.tAt / c.tN > .5 && c.tAt / c.tN <= 1, `표본 ${c.tN}일 · 평균 점유율 ${(c.tAt / c.tN * 100).toFixed(0)}% · 평균 입장권 배율 ${(c.tR / c.tN).toFixed(3)}`);
    ok('T5', typeof tixHtml === 'function' && tixHtml().includes('입장권 가격'), '재정 화면 카드');
    return out;
  });
  let f = 0; for (const [id, p, n] of R) { console.log(`${p ? 'PASS' : 'FAIL'} ${id} ${n}`); if (!p) f++; }
  if (errs.length) console.log('페이지 오류: ' + errs.slice(0, 3).join(' | '));
  console.log(f ? `${f}개 실패` : '모두 통과'); await b.close();
})();
