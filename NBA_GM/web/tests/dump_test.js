// 마감 주간 연봉 덜기 트레이드 테스트(market.js aiDumpDay, 룰_트레이드FA §78-D·§78-E 현금): 사치세 AI 팀이 마감 주간(마감 4일 전 ~ 전날)에만,
// 상위 8명 밖 벤치 선수를 택스 아래 팀에 넘긴다. 받는 팀은 명목 현금(또는 2라운드 1장), 보내는 팀은 현금·2라운드를 얹는다. 받는 팀이 꽉 찼으면 둘 중 못한 선수를 방출한다
// 실행: node NBA_GM/web/tests/dump_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(8, 'real'); startGame(2, 8); G.easy = true; let n = 0; while (!(G.phase === 'reg' && G.S.day >= 3) && n++ < 400) stepOne();
    const S = G.S, k = price(G.year), T = [], o = execTradeAB;
    execTradeAB = function (s, b, sp, rp, sk, rk, tag, cs) {
      const pre = { s, b, d: S.day, payS: payroll(s), payB: payroll(b), nS: G.teams[s].length, nB: G.teams[b].length, top: G.teams[s].slice().sort((x, y) => y.est - x.est).slice(0, 8).map(p => p.id),
        ps: sp.map(findPlayer).map(p => ({ id: p.id, td: !!p.td, tw: !!p.tw, core: isCore(s, p), sal: p.sal })), ks: sk.map(pickById).map(q => q.rd), kr: rk.map(pickById).map(q => q.rd), rp: rp.length, tag,
        deep: glDumpDeep(s), top3: G.teams[s].slice().sort((x, y) => y.est - x.est).slice(0, 3).map(p => p.id),
        rq: rp.map(findPlayer).map(q => ({ sal: q.sal, yrs: q.years, core: isCore(b, q), td: !!q.td, tw: !!q.tw })), cs: (cs || [0, 0]).slice(), puS: payroll(s) - sp.map(findPlayer).reduce((a, p) => a + p.sal, 0) };
      const x = o(s, b, sp, rp, sk, rk, tag, cs); if (x && x.ok && tag === 'dump') T.push(pre); return x; };
    const cut0 = {}; for (let t = 0; t < 30; t++) cut0[t] = deadList(t).length;
    for (let d = DEADLINE_DAY - 9; d <= DEADLINE_DAY + 2; d++) { S.day = d; if (d >= DEADLINE_DAY) G.flags.deadlinePassed = true; aiDumpDay(); }
    execTradeAB = o;
    ok('D1', T.length >= 2, `연봉 덜기 ${T.length}건 (${T.map(x => ABBR[x.s] + '→' + ABBR[x.b] + ' d' + x.d).join(', ')})`);
    ok('D2', T.every(x => x.d >= DUMP_D0 && x.d < DEADLINE_DAY), `전부 마감 주간(경기일 ${DUMP_D0}~${DEADLINE_DAY - 1})`);
    /* 구단 목표(2026-12-14, 룰_AI시스템UI 12-A-2): 우승권이 아닌 택스·에이프런 목표 팀(glDumpDeep)은 상위 3명·핵심 밖, 캡 20% 이하까지 덜 수 있다. 그 밖의 팀은 종전 그대로 상위 8명 밖·DUMP_MAX 이하 */
    ok('D3', T.every(x => x.s !== G.user && x.b !== G.user && x.payS > P.TAX * k && x.nS >= 14 && x.ps.length === 1 && x.ps.every(p => !p.td && !p.tw && !p.core && !(x.deep ? x.top3 : x.top).includes(p.id) && p.sal <= (x.deep ? .2 : DUMP_MAX) * capNow() + 1e-9)),
      `보내는 팀: 택스 초과 AI 팀(14명 이상), 핵심·10일·투웨이 밖 선수 1명 — 일반은 상위 8명 밖, 목표형 깊은 덜기(${T.filter(x => x.deep).length}건)는 상위 3명 밖·캡 20% 이하`);
    /* 룰_트레이드FA §78-D·§현금: 받는 팀은 명목 현금(실제 $110K, 캡 비례) 또는 2라운드 1장 중 하나만, 보내는 팀은 선수 + 현금(실제 최대 $3.5M 비례) 0~1회 + 2라운드 0~2장, 1라운드 없음 */
    const CN = cashNom(), SW = CASH_SWEET_R * capNow() + 1e-6;
    /* 얹는 지명권: 일반 2라운드 0~2장, 깊은 덜기 2라운드 0~3장 + 1라운드 0~1장. 맞교환(dumpSwap, 2026-12-14): 받는 팀이 더 싼(보낸 연봉 75% 이하) 만료·비핵심 선수 1명을 돌려보내고 현금·지명권은 받지 않는다 */
    const kOk = x => x.ks.length <= (x.deep ? 4 : 2) && x.ks.filter(r => r === 2).length <= (x.deep ? 3 : 2) && x.ks.filter(r => r === 1).length <= (x.deep ? 1 : 0) && x.ks.every(r => r === 1 || r === 2);
    const swOk = x => x.rp === 1 && x.kr.length === 0 && x.cs[0] === 0 && x.cs[1] === 0 && x.rq.every(q => q.sal <= .75 * x.ps[0].sal + 1e-9 && q.yrs <= 1 && !q.core && !q.td && !q.tw);
    ok('D4', T.every(x => kOk(x) && (swOk(x) || (x.rp === 0 && ((x.kr.length === 0 && Math.abs(x.cs[1] - CN) < 1e-9) || (x.kr.length === 1 && x.kr[0] === 2 && x.cs[1] === 0)) && x.cs[0] >= 0 && x.cs[0] <= SW))),
      `받는 팀은 명목 현금 ${fmtC(CN)} 또는 2라운드 1장(맞교환이면 더 싼 만료 선수 1명), 보내는 팀은 선수 + 현금 ${fmtC(SW)} 이하 + 지명권 (${T.map(x => (x.rp ? '맞교환 ' : '') + fmtC(x.cs[0]) + '+' + x.ks.join('') + '/' + (x.kr.length ? '2R' : fmtC(x.cs[1]))).join(', ')})`);
    { const B = cashBook(), L = cashLim() + 1e-6; ok('D8', T.every(x => !(x.cs[0] > 0) || x.puS <= P.AP2 * k + 1e-6) && Object.values(B.s).every(v => v <= L) && Object.values(B.r).every(v => v <= L) && T.some(x => x.cs[1] > 0),
      `현금: 2차 에이프런 위(거래 뒤) 팀은 안 보냄 · 팀별 보내기/받기 각 ${fmtC(cashLim())} 이하 · 명목 현금 거래 ${T.filter(x => x.cs[1] > 0).length}건, 현금 얹기 ${T.filter(x => x.cs[0] > 0).length}건`); }
    ok('D5', T.every(x => payroll(x.b) <= P.TAX * k - 2 * k + 1e-6 || T.filter(y => y.b === x.b).length > 1) && T.every(x => payroll(x.s) < x.payS), '받는 팀은 택스 $2M 아래 유지, 보내는 팀 페이롤 감소');
    ok('D6', Object.values(G.teams).every(L => L.length <= 15) && T.every(x => G.teams[x.s].length >= 13), `로스터 15명 이하 · 보낸 팀 13명 이상 (보낸 팀 ${T.map(x => G.teams[x.s].length).join(',')})`);
    const full = T.filter(x => x.nB === 15 && x.rp === 0); ok('D7', full.every(x => G.teams[x.b].length === 15 && deadList(x.b).length > cut0[x.b]), `꽉 찬 팀이 받은 ${full.length}건: 한 명 방출(데드캡)해 15명 유지`);
    return out;
  });
  let f = 0; for (const [id, c, m] of R) { console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + m); if (!c) f++; }
  if (errs.length) { console.log('FAIL E — 페이지 오류', errs.slice(0, 3)); f++; } else console.log('PASS E — 페이지 오류 0');
  await b.close(); process.exit(f ? 1 : 0);
})();
