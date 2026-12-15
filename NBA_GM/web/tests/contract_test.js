// 계약 예외·연장·협상 테스트 (engine.js excLed·excPick·excUse·aiFaHow · game.js signFA·extendOffer · cdetail.js extCap · wait.js negOffer 역제안 횟수)
// 실행: node NBA_GM/web/tests/contract_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(31, 'real'); startGame(2, 31); G.easy = true; G.dealDelay = false; let n = 0; while (G.phase !== 'reg' && n++ < 200) stepOne(); while (G.S.day < 5) stepOne();
    const k = price(G.year), cap = P.CAP * k, ap1 = P.AP1 * k, ap2 = P.AP2 * k, base = JSON.stringify(G), rs0 = RNG.s, reset = () => { G = JSON.parse(base); RNG.s = rs0; };
    const setPay = tgt => { const R0 = G.teams[me()]; while (R0.length > 11) R0.splice(R0.indexOf(R0.slice().sort((a, c) => a.est - c.est)[0]), 1); const q = R0.slice().sort((a, c) => c.sal - a.sal)[0]; q.sal = Math.max(1, q.sal + tgt - payroll(me())); q.sched = null; };   /* 캡 위·1차 에이프런 아래 팀으로(테스트 구성) */
    const u = me(), A = Object.keys(G.teams).map(Number).filter(t => t !== u)[0];
    // E1 캡 공간을 쓴 팀: NT-MLE·BAE를 잃고 룸 예외(최대 3년)만
    { reset(); const p0 = excPick(u, 10 * k, 3, ap1 - 20 * k, 0, G.year, 1); excUse(u, '캡 공간', 5 * k); const p1 = excPick(u, 10 * k, 3, cap + 1, 0, G.year, 1), p2 = excPick(u, 8 * k, 3, cap + 1, 0, G.year, 1), p3 = excPick(u, 8 * k, 4, cap + 1, 0, G.year, 1);
      ok('E1', p0.how === 'NT-MLE' && !p1.how && p2.how === '룸 예외' && !p3.how && /룸 예외 최대 3년/.test(p3.msg || ''), `처음 ${p0.how} · 캡 공간 뒤 1,000만 ${p1.how || '불가'} · 800만×3년 ${p2.how} · 800만×4년 ${p3.how || p3.msg}`); }
    // E2 MLE 나눠 쓰기: 500만을 쓴 뒤 남은 약 1,000만까지 또 쓸 수 있고 넘으면 안 된다
    { reset(); const pay = cap + 5 * k; excUse(u, 'NT-MLE', 5 * k); const a = excPick(u, 9.5 * k, 2, pay, 0, G.year, 1), c = excPick(u, 10.5 * k, 2, pay, 0, G.year, 1);
      ok('E2', a.how === 'NT-MLE' && c.how !== 'NT-MLE' && hcOf(u) === 2, `남은 ${fmt(excFree(u).nt)} · 950만 ${a.how} · 1,050만 ${c.how || '불가'} · 하드캡 ${hcOf(u)}차(500만은 TP 금액 이하)`); }
    // E3 TP-MLE(1·2차 에이프런 사이)는 최대 2년
    { reset(); const pay = ap1 + 1, a = excPick(u, 5 * k, 3, pay, 0, G.year, 1), c = excPick(u, 5 * k, 2, pay, 0, G.year, 1), d = excPick(u, 5 * k, 2, ap2 - 2 * k, 0, G.year, 1);
      ok('E3', !a.how && /TP-MLE 최대 2년/.test(a.msg || '') && c.how === 'TP-MLE' && !d.how, `3년 ${a.msg} · 2년 ${c.how} · 서명 뒤 2차 초과 ${d.how || '불가'}`); }
    // E4 BAE: 1차 에이프런 아래 팀이 쓸 수 있고, 다음 리그 연도에는 못 쓰며 그다음 해에 다시
    { reset(); const a = excPick(u, 5 * k, 2, cap + 5 * k, 0, G.year, 1); excUse(u, 'BAE', 5 * k); const n1 = excFree(u, G.year + 1).bae, n2 = excFree(u, G.year + 2).bae;
      ok('E4', a.how === 'BAE' && hcOf(u) === 1 && n1 === 0 && n2 > 5 * price(G.year + 2), `${a.how} · 하드캡 ${hcOf(u)}차 · 다음 해 ${fmt(n1)} · 그다음 해 ${fmt(n2)}`); }
    // E5 실제 영입: 캡 위 팀의 MLE가 두 번째 영입까지 남고 다 쓰면 막힌다 · 정규시즌 개막에 다시 생기지 않는다(장부는 리그 연도별)
    { reset(); setPay(cap + 5 * k);
      const pay0 = payroll(u), fa = G.fa.filter(p => !p.buyout && !p.slHold && !(typeof isUdfa === 'function' && isUdfa(p))).slice(0, 4); const S = [6, 8, 5, 4].map(x => x * k);
      fa.forEach((p, i) => { p.sal = S[i]; p.years = 2; }); const r = fa.map(p => signFA(p.id, false));
      ok('E5', pay0 > cap && pay0 + 23 * k < ap1 && r[0].ok && r[1].ok && /NT-MLE/.test(r[0].msg) && /NT-MLE/.test(r[1].msg) && r[2].ok && /BAE/.test(r[2].msg) && !r[3].ok && G.mleUsed && hcOf(u) === 1 && excFree(u).nt < 1.1 * k,
        `페이롤 ${fmt(pay0)} · ${r.map(x => x.ok ? x.msg.replace(/^.*\((.*?),.*$/, '$1') : '거절').join(' / ')} · 하드캡 ${hcOf(u)}차`); }
    // E6 AI: 캡 공간을 쓴 팀은 NT-MLE가 아니라 룸 예외로
    { reset(); const y = G.year + 1, p = G.fa[0]; p.sal = 12 * price(y); const h0 = aiFaHow(A, p, P.CAP * price(y) + 1, y); excUse(A, 'room', 10 * price(y), y); const h1 = aiFaHow(A, p, P.CAP * price(y) + 1, y);
      ok('E6', h0.how === 'ntmle' && h0.yrs === 4 && h1.how === 'rmle' && h1.yrs === 3 && Math.abs(h1.cap - P.RMLE * price(y)) < 1e-6, `처음 ${h0.how}(${h0.yrs}년) → 캡 공간 뒤 ${h1.how}(${fmt(h1.cap)}, ${h1.yrs}년)`); }
    // X1 베테랑 연장: 최대 4년, 첫해는 현재 연봉·리그 평균의 140%까지
    { reset(); const p = G.teams[u].filter(q => !q.rookie && !q.ext && q.smax == null && q.sal > 2 * k && q.sal < 12 * k)[0]; if (p) p.years = 1;   /* 계약 마지막 해(테스트 구성) */
      if (!p) ok('X1', false, '대상 없음'); else { const xc = extCap(p), r5 = extendOffer(p.id, xc.sal * .9, 5), rHi = extendOffer(p.id, xc.sal + 1, 3), r4 = extendOffer(p.id, Math.min(xc.sal, maxFor(p, G.year + 1)), 4);
        ok('X1', xc.yrs === 4 && Math.abs(xc.sal - Math.min(maxFor(p, G.year + 1), Math.max(p.sal, leagueAvgSal()) * 1.4)) < 1e-6 && !r5.ok && /연장 한도/.test(r5.msg) && !rHi.ok && /연장 한도/.test(rHi.msg) && !/연장 한도/.test(r4.msg || ''),
          `${p.name} 연봉 ${fmt(p.sal)} → 한도 ${fmt(xc.sal)}×${xc.yrs}년 · 5년: ${r5.msg} · 한도+1: ${rHi.ok ? '통과' : '막힘'} · 4년 한도 안: ${r4.ok ? '합의' : r4.msg}`); } }
    // N1 역제안은 세 번까지, 받을 때마다 요구가 오르고, 그 뒤 낮은 제안은 거절
    { reset(); setPay(cap + 5 * k); G.dealDelay = false; const fa = G.fa.filter(p => !p.buyout && !p.slHold && !(typeof isUdfa === 'function' && isUdfa(p)) && p.est >= 70)[0]; fa.sal = 4 * k; fa.years = 2;
      const nd = [], res = []; for (let i = 0; i < 4; i++) { G.clock = (G.clock || 0) + 10; const T = negTerms(negNeed(fa, 'fa', { sal: 0, yrs: 2 }) * .9, 2); nd.push(negNeed(fa, 'fa', T)); const r = negOffer(fa.id, 'fa', T); res.push(r.ct ? 'counter' : r.ok ? 'sign' : /여러 번/.test(r.msg) ? 'final' : 'other:' + r.msg); }
      ok('N1', res.join() === 'counter,counter,counter,final' && nd[1] > nd[0] && nd[2] > nd[1], `${res.join(' → ')} · 요구 ${nd.map(fmt).join(' → ')}`); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
