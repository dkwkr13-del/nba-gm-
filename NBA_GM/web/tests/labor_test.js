// CBA 재협상(labor.js) 테스트 — 기본값·옛 저장, 주 난수 미사용, 일정 기사, 결과·규칙 변경, 직장 폐쇄(시즌 단축·비시즌) 동안 금지·풀린 뒤 시장, 저장 왕복
// 실행: node NBA_GM/web/tests/labor_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    const toDraftEnd = () => { let n = 0; while (G.phase !== 'draft' && n++ < 4000) { if (!stepOne()) { if (G.phase === 'po') poReveal(); } } let q = 0; while (G.draft && G.draft.i < 60 && q++ < 100) aiPickAt(G.draft.i); draftFinish(); };
    previewLeague(52, 'real'); startGame(6, 52); G.easy = true; const c = G.cba;
    // L1 기본값: 2023 CBA(2023-24~2029-30, 2028-29 뒤 탈퇴), 엔진 상수는 그대로
    ok('L1', c && c.name === '2023 CBA' && c.to === 3 && c.opt === 2 && P.AP1 === 209.015 && P.MAXSAL === 57.736 && P.NTMLE === 15.044 && maxFor({ yos: 0 }, 0) > 0 && lbMaxP(10) === .35, `${c && c.name} · ${lbView().from}~${lbView().to} · 1차 ${P.AP1} · 맥스 ${P.MAXSAL}`);
    // L2 옛 저장(G.cba 없음)은 2023 값으로 채운다
    { const keep = G.cba; delete G.cba; afterLoad(); ok('L2', G.cba && G.cba.name === '2023 CBA' && G.cba.r.bri === 51 && P.AP1 === 209.015, `${G.cba && G.cba.name} · BRI ${G.cba && G.cba.r.bri}`); G.cba = keep; }
    // L3 주 난수를 쓰지 않는다: 일정·결과 추첨을 돌려도 RNG 상태 그대로
    { const S = G.S || (G.S = newSeason()), s0 = RNG.s; const ph = G.phase, d0 = S.day; G.phase = 'reg'; for (const d of [1, 20, 25, 30, 56]) { S.day = d; lbTick(); } const x = lbDraw(); lbChanges(true); G.phase = ph; S.day = d0;
      ok('L3', RNG.s === s0 && ['early', 'late', 'off', 'season'].includes(x.out), `RNG ${RNG.s === s0 ? '그대로' : '바뀜'} · 추첨 ${x.out}`); }
    // L4 만료 3년 전(2026-27) 소문 기사
    ok('L4', G.news.some(n => /만료\(2029-30 뒤\)까지 3시즌/.test(n.txt || '')), `기사 ${G.news.filter(n => /노사/.test(JSON.stringify(n))).length}건`);
    // L5 시즌 단축 직장 폐쇄: 이번 시즌을 만료 시즌으로 두고 결과를 고정
    G.cba.said = {}; Object.assign(G.cba, { to: 0, opt: -1 }); G.cba.neg = { out: 'season', g: 66, E: 0, optDone: true, optOut: true, x: .2, d: 30, liftT: 8, ann: false, done: false };
    toDraftEnd(); const L = G.cba.lock, u = me();
    const tr = tradeLegal(u, [G.teams[u][0].id], (u + 1) % 30, [G.teams[(u + 1) % 30][0].id]), fa = G.fa[0] ? signFA(G.fa[0].id) : { ok: false, msg: LB_MSG }, at = aiTryTrade(false, 'x');
    ok('L5', L && !L.done && L.kind === 'season' && lbLocked() && !tr.ok && /직장 폐쇄/.test(tr.msg) && !fa.ok && /직장 폐쇄/.test(fa.msg) && at === 0 && G.fam && G.fam.lock, `폐쇄 ${L && L.kind} · 트레이드 "${tr.msg}" · FA ${fa.ok}`);
    { const n0 = G.fam.log.length, pend = G.pending.length; let n = 0; while (G.phase !== 'reg' && n++ < 200) stepOne();
      ok('L6', G.phase === 'reg' && G.S.lock === 16 && G.fam.log.length === n0 && G.pending.length === pend && G.fam.open && !G.S.cup, `개막 · 취소 ${G.S.lock}일 · 시장 서명 ${G.fam.log.length - n0} · 재계약 대상 ${pend}→${G.pending.length}`); }
    { let n = 0; while (G.S.day < 10 && n++ < 50) stepOne(); const gp = Object.values(G.S.rec).reduce((a, r) => a + r[0] + r[1], 0);
      ok('L7', gp === 0 && lbLocked(), `${G.S.day}일째 경기 ${gp} · 폐쇄 ${lbLocked()}`); }
    { let n = 0; while (G.S.day < 20 && n++ < 60) stepOne(); const gp = Object.values(G.S.rec).reduce((a, r) => a + r[0] + r[1], 0) / 2, nd = Object.keys(LB_DEF).filter(k => JSON.stringify(G.cba.r[k]) !== JSON.stringify(LB_DEF[k])).length;
      const ros = Object.keys(G.teams).every(t => G.teams[t].length >= 13 && G.teams[t].length <= 15);
      ok('L8', !lbLocked() && G.cba.name === '2027 CBA' && G.cba.hist.length === 1 && G.cba.hist[0].out === 'season' && nd >= 1 && !G.fam.open && ros && gp > 0 && gp <= 4 * 15 + 15 && lbG65() === Math.round(G.cba.r.g65 * 66 / 82), `${G.cba.name}(${lbView().from}~${lbView().to}) · 바뀐 규칙 ${G.cba.hist[0].L.length}개(${G.cba.hist[0].L.join(' / ')}) · 경기 ${gp} · 수상 최소 ${lbG65()}`);
      const r = G.cba.r; ok('L9', Math.abs(P.AP1 - LB_P0.AP1 * r.ap1) < 1e-9 && Math.abs(P.NTMLE - LB_P0.NTMLE * r.mle) < 1e-9 && Math.abs(MIN_SC[0] - LB_P0.MIN_SC[0] * r.min) < 1e-12 && trades0(), `1차 ${P.AP1.toFixed(2)} · MLE ${P.NTMLE.toFixed(2)} · 최저 ${MIN_SC[0].toFixed(3)}`); }
    function trades0() { const u = me(), t = (u + 1) % 30, x = tradeLegal(u, [G.teams[u][0].id], t, [G.teams[t][0].id]); return !/직장 폐쇄/.test(x.msg || ''); }
    // L10 저장 왕복: CBA 상태·규칙 값 유지, 불러온 뒤 상수 다시 적용
    { const pk = await packSave('t'), up = await unpackSave(pk.str); const r0 = JSON.stringify(G.cba.r), ap = P.AP1; lbApply(LB_DEF); G = up.G; afterLoad(); price(G.year);
      ok('L10', up.ok && JSON.stringify(G.cba.r) === r0 && Math.abs(P.AP1 - ap) < 1e-9, `규칙 같음 ${JSON.stringify(G.cba.r) === r0} · 1차 ${P.AP1.toFixed(2)}`); }
    // L11 비시즌 직장 폐쇄: 프리시즌 중에 풀리고, 짧은 시장이 프리시즌에 열렸다가 개막에 닫힌다. 경기 취소 없음
    previewLeague(53, 'real'); startGame(7, 53); G.easy = true; Object.assign(G.cba, { to: 0, opt: -1 }); G.cba.neg = { out: 'off', g: 82, E: 0, optDone: true, optOut: true, x: 0, d: 30, liftT: 6, ann: false, done: false };
    toDraftEnd(); { const lk = lbLocked(); let n = 0; while (G.phase !== 'pre' && n++ < 50) stepOne(); const frozen = G.fam.log.length; while (G.phase === 'pre' && G.t < 8 && n++ < 80) stepOne(); const lifted = !lbLocked(), post = G.fam.log.length;
      while (G.phase !== 'reg' && n++ < 120) stepOne();
      ok('L11', lk && frozen === 0 && lifted && post > 0 && !G.fam.open && !G.S.lock && G.cba.name === '2027 CBA', `폐쇄 ${lk} · 폐쇄 중 서명 ${frozen} · 풀린 뒤 서명 ${post} · 개막 취소 ${G.S.lock || 0}`); }
    return out;
  });
  let fail = 0; for (const [id, okv, n] of R) { console.log((okv ? 'PASS' : 'FAIL') + ' ' + id + ' ' + n); if (!okv) fail++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); fail++; }
  console.log(`${R.length - fail}/${R.length} pass`); await b.close(); process.exit(fail ? 1 : 0);
})();
