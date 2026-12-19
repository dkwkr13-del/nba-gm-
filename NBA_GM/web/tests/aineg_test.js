// AI 구단 간 협상 테스트 (aineg.js): 즉시 체결 대신 며칠에 걸친 제안·추가 제시·합의/결렬, 실제 평가 기반, 소문 연동, 규정 재확인, 저장
// 실행: node NBA_GM/web/tests/aineg_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n0 = 0; while (G.phase !== 'reg' && n0++ < 80) stepOne(); while (G.S.day < 12) stepOne(); G.easy = false;
    G.tradeLog = G.tradeLog || [];
    const SNAP = JSON.stringify(G), RS = RNG.s, reset = () => { G = JSON.parse(SNAP); RNG.s = RS; G.easy = false; };
    // 협상을 하나 연다(기존 AI 시장 진입점 aiTryTrade). trail 길이 조건 minTrail
    const open = (minTrail = 1) => { for (let i = 0; i < 600; i++) { (G.aiNeg || []).splice(0); aiTryTrade(false); const n = (G.aiNeg || []).find(z => z.st === 'open'); if (n && n.trail.length >= minTrail) return n; } return null; };
    const run = (n, max = 12) => { let d = 0; while (n.st === 'open' && d++ < max) { G.clock += 1; negTick(); } return d; };
    // G0 AI 간 거래가 같은 날 체결되지 않는다: 시작 시 거래 기록 불변, 며칠 뒤 합법적으로 체결
    { reset(); const t0 = G.tradeLog.length, n = open(); if (!n) ok('G0', false, '협상 시나리오 없음'); else { const same = G.tradeLog.length === t0 && n.st === 'open' && n.nx > n.c0, X0 = findPlayer(n.pid), team0 = X0.team; const d = run(n);
      ok('G0', same && n.st === 'done' && findPlayer(n.pid).team === n.b && team0 === n.s && d >= 1 && G.tradeLog.length === t0 + 1 && G.tradeLog[t0].ai === true, `시작일 거래 없음 → ${d}일 뒤 ${ABBR[n.s]}→${ABBR[n.b]} ${X0.name} 체결(${n.i + 1}라운드)`); } }
    // G1 라운드는 실제 평가에서: 낮은 안에서 판매 팀이 거절→추가 제시→수락, 매 라운드 판매 팀 평가를 실제 호출
    { reset(); const n = open(2); if (!n) ok('G1', false, '2라운드 이상 시나리오 없음'); else { const log = [], o2 = aiTradeEval; aiTradeEval = (...a) => { const e = o2(...a); if (a[0] === n.s) log.push(e.ok); return e; }; try { run(n); } finally { aiTradeEval = o2; }
      ok('G1', n.st === 'done' && log.length === n.i + 1 && log.slice(0, -1).every(x => !x) && log[log.length - 1] === true && n.i >= 1, `판매 팀 평가 ${log.map(x => x ? '수락' : '거절').join('→')}, 추가 제시 ${n.i}회`); } }
    // G2 협상 중 선수 소속이 바뀌면 무산, 연결된 소문은 결렬로 정리(이력 보존)
    { reset(); const n = open(); const X = findPlayer(n.pid); const r = rmAdd({ kind: 'trade', src: 'press', rep: 'R2', pid: X.id, s: n.s, b: n.b, str: '중', until: 99, txt: 't', hid: { real: 1, right: true, srcN: 2, neg: n.id } });
      const t0 = G.tradeLog.length; X.team = (n.s + 3) % 30 === n.b ? (n.s + 4) % 30 : (n.s + 3) % 30; run(n, 3); X.team = n.s;
      ok('G2', n.st === 'dead' && G.tradeLog.length === t0 && r.st === 'faded' && /결렬/.test(r.hist[1].txt) && r.hist[0].txt === 't', `무산 "${n.hist.slice(-1)[0].txt}", 소문 ${r.st} "${r.hist[1] ? r.hist[1].txt.slice(0, 30) : ''}…", 원 보도 유지`); }
    // G3 제시 자산이 구매 팀을 떠났거나 규정을 못 지키면 체결하지 않는다
    { reset(); const n = open(); const pos = n.trail[0], P = pos.o.length ? findPlayer(pos.o[0]) : null; const t0 = G.tradeLog.length; if (P) { P.team = (n.b + 2) % 30 === n.s ? (n.b + 3) % 30 : (n.b + 2) % 30; } else { const k = pickById(pos.k[0]); k.own = n.s; }
      run(n, 3); ok('G3', n.st === 'dead' && G.tradeLog.length === t0, `자산 변동 → ${n.st}, 거래 기록 불변`); }
    // G4 구매 팀의 재평가: 추가 요구가 구매 팀 평가에 맞지 않게 되면 철수
    { reset(); const n = open(2); if (!n) ok('G4', false, '시나리오 없음'); else { const o2 = aiTradeEval, t0 = G.tradeLog.length; aiTradeEval = (...a) => { const e = o2(...a); return a[0] === n.b ? Object.assign(e, { gain: -20 }) : a[0] === n.s ? Object.assign(e, { ok: false }) : e; }; try { run(n, 6); } finally { aiTradeEval = o2; }
      ok('G4', n.st === 'dead' && /철수/.test(n.hist.slice(-1)[0].txt) && G.tradeLog.length === t0, `"${n.hist.slice(-1)[0].txt}"`); } }
    // G5 동시 협상 제한: 한 구단 1건·같은 선수 중복 금지·최대 6건
    { reset(); const n = open(); const X = findPlayer(n.pid), dup = negOpen({ s: n.s, b: (n.b + 1) % 30, X, trail: n.trail }), dup2 = negOpen({ s: (n.s + 5) % 30, b: n.b, X: G.teams[(n.s + 5) % 30][0], trail: n.trail });
      G.aiNeg = []; let made = 0; for (let t = 0; t < 14; t += 2) { const X2 = G.teams[t][0]; made += negOpen({ s: t, b: t + 1, X: X2, trail: [{ o: [], k: [] }] }); }
      ok('G5', !dup && !dup2 && made === 6, `같은 구단·같은 선수 중복 거부, 동시 ${made}건에서 제한`); }
    // G6 마감 패닉·데드라인 입찰은 종전처럼 즉시, 마감 이후 열린 협상은 중단
    { reset(); const t0 = G.tradeLog.length, a0 = (G.aiNeg || []).length; let hit = 0; for (let i = 0; i < 40 && !hit; i++) { const x = G.tradeLog.length; aiTryTrade(true); if (G.tradeLog.length > x) hit = 1; } const inst = hit && (G.aiNeg || []).length === a0;   /* 스냅숏 이전에 끝난 협상 기록은 그대로 두고, 패닉 거래가 새 협상을 열지 않았는지만 본다 */
      reset(); const n = open(); G.flags.deadlinePassed = true; run(n, 12); G.flags.deadlinePassed = false;   /* 다음 답변 날짜(3~11일)까지 기다려 확인 */
      ok('G6', (inst || !hit) && n.st === 'dead' && /시한/.test(n.hist.slice(-1)[0].txt), `패닉 거래 즉시 ${hit ? '확인' : '(성사 시나리오 없음)'}, 마감 뒤 협상 중단`); }
    // G7 소문은 진행 중인 실제 협상을 취재한다(행선지 = 실제 구매 팀, 첫 제안=약/추가 제시=강), 소문이 협상을 대신 체결하지 않는다
    { reset(); const n = open(2); const day0 = G.S.day; let r = null; for (let d = 8; d < 40 && !r; d++) { G.S.day = d; G.year = G.year; rumorTick(); r = G.rumors.find(z => z.hid && z.hid.neg === n.id); } G.S.day = day0;
      const real0 = r && r.hid.real, t0 = G.tradeLog.length; if (r) { r.hid.real = 2; for (let d = 12; d < 40; d++) { G.S.day = d; rmResolve(); } G.S.day = day0; }
      const nm = r && findPlayer(r.pid) ? findPlayer(r.pid).name : '';   /* 다른(협상과 무관한) 실제 소문은 체결될 수 있으므로 이 협상 선수의 거래만 본다 */
      ok('G7', r && r.hid.b === n.b && real0 === 1 && !G.tradeLog.slice(t0).some(e => (e.give || []).concat(e.get || []).includes(nm)) && n.st === 'open', r ? `소문 "${r.txt.slice(0, 40)}…" 행선지 ${ABBR[r.hid.b]} = 실제 구매 팀, 소문만으로 체결 안 됨` : '소문 없음'); }
    // G8 난수열·저장: negOpen/negTick은 주 난수열을 쓰지 않고, 원장이 저장 왕복된다
    { reset(); const n = open(); const r0 = RNG.s; negTick(); negTick(); const same = RNG.s === r0; const pk = await packSave('t'), up = await unpackSave(pk.str);
      ok('G8', same && JSON.stringify(up.G.aiNeg) === JSON.stringify(G.aiNeg) && up.G.aiNegId === G.aiNegId, `난수열 불변 ${same}, 협상 ${up.G.aiNeg.length}건 저장 왕복`); }
    // G9 숨김: 화면에는 공식 거래·소문만, 협상 원장·평가값 문구가 없다
    { reset(); const n = open(); run(n, 1); UI.page = 'league'; UI.tab.league = 'rumor'; render(); const a = document.querySelector('.main').innerText; UI.tab.league = 'news'; render(); const b2 = document.querySelector('.main').innerText;
      ok('G9', !/aiNeg|협상 원장|sSurplus|sGain|aiVal/.test(a + b2) && !/(판매 팀 평가|구매 팀 평가)/.test(a + b2), '소문·뉴스 화면에 AI 내부 협상·평가 비노출'); }
    // G10 한 시즌 비교(켬/끔): 거래 수가 같은 범위이고, 켬에서는 협상이 여러 날·여러 라운드에 걸쳐 일어난다
    //   (끝난 협상 = 성사·무산 모두. 12/15·재계약 트레이드 제한 뒤 시즌 초 협상 표본이 줄어 성사분만으로는 여러 날짜 협상이 안 잡히는 해가 있다 — 2026-12-15)
    { const res = []; for (const on of [true, false]) { reset(); const pre = (G.aiNeg || []).length; AINEG_ON = on; G.easy = true; const t0 = G.tradeLog.length; let g = 0; while (!(G.year >= 2028 && G.phase === 'reg' && G.S.day > DEADLINE_DAY - 2) && g++ < 1300) { if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } stepOne(); } G.easy = false;
        const N = G.aiNeg || []; res.push({ pre, ai: G.tradeLog.slice(t0).filter(e => e.tag === 'ai').length, negs: N.length, multi: N.filter(x => x.st !== 'open' && x.i >= 1).length, span: N.map(x => x.st !== 'open' ? x.nx - x.c0 : (G.clock || 0) - x.c0).reduce((a, c) => Math.max(a, c), 0) });   /* 진행 중인 협상도 지금까지 걸린 날로 센다(시즌 표본이 5~10건이라 끝난 협상만으로는 해마다 출렁임) */ } AINEG_ON = true;
      ok('G10', res[0].ai >= Math.floor(res[1].ai * .5) && res[1].negs === res[1].pre &&   /* 끔: 스냅숏 이전 기록 외 새 협상 없음 */ res[0].negs >= 3 && res[0].span >= 3, `켬 AI 거래 ${res[0].ai}건(협상 ${res[0].negs}, 다라운드 ${res[0].multi}, 최장 ${res[0].span}일) / 끔 ${res[1].ai}건`); }
    // H0~H3 단장 성격: 인내심 → 라운드 간격·철수, 정직성 → 협상이 소문으로 새는 정도(숨은 값, 화면에는 결과만)
    { reset(); const sT = G.teams[0] && 3, bT = 7; const set = (t, o) => Object.assign(gmOf(t), o); const mk = id => ({ id, s: 3, b: 7 });
      set(3, { patience: .9 }); const pat = [...Array(60).keys()].map(i => negGap(mk(100 + i), 0)); set(3, { patience: .1 }); const imp = [...Array(60).keys()].map(i => negGap(mk(100 + i), 0));
      const m = a => a.reduce((x, y) => x + y, 0) / a.length; ok('H0', m(pat) > m(imp) + .6 && Math.min(...pat) >= 1 && Math.min(...imp) >= 1, `라운드 간격 평균 인내심 높은 판매 팀 ${m(pat).toFixed(2)}일 / 낮은 팀 ${m(imp).toFixed(2)}일`); }
    { reset(); const fake = (pb) => { gmOf(7).patience = pb; const X = G.teams[3][0]; const outs = G.teams[7].slice(0, 4); const n = { id: 9001, s: 3, b: 7, pid: X.id, trail: [0, 1, 2, 3].map(i => ({ o: outs.slice(0, i + 1).map(p => p.id), k: [] })), i: 0, st: 'open', c0: G.clock, nx: G.clock, d0: 'x', y: G.year, hist: [] };
        G.aiNeg = [n]; const o2 = aiTradeEval; aiTradeEval = (...a) => Object.assign(o2(...a), a[0] === 3 ? { ok: false } : { gain: 0 }); try { for (let d = 0; d < 12 && n.st === 'open'; d++) { G.clock += 1; negTick(); } } finally { aiTradeEval = o2; } return n; };
      const a = fake(.9), c = fake(.1); ok('H1', a.st === 'dead' && c.st === 'dead' && c.i < a.i && /시간을 끌지/.test(c.hist.slice(-1)[0].txt), `인내심 높은 구매 팀 ${a.i}번 추가 제시 후 "${a.hist.slice(-1)[0].txt.slice(0, 16)}…" / 낮은 팀 ${c.i}번 후 "${c.hist.slice(-1)[0].txt.slice(0, 16)}…"`); }
    { reset(); gmOf(3).honest = .1; gmOf(7).honest = .9; const lo = negLeakP({ s: 3, b: 7 }); gmOf(3).honest = .9; const hi = negLeakP({ s: 3, b: 7 }); gmOf(3).honest = .1; gmOf(7).honest = .1; const lo2 = negLeakP({ s: 3, b: 7 });
      ok('H2', lo > hi && lo2 >= lo && hi >= .3 && lo2 <= .8, `새어 나갈 가능성(숨은 값) 양쪽 정직 ${hi.toFixed(2)} < 한쪽 부정직 ${lo.toFixed(2)} ≤ 양쪽 ${lo2.toFixed(2)}`); }
    { reset(); const r0 = RNG.s, a = negGap({ id: 5, s: 3, b: 7 }, 1), c = negGap({ id: 5, s: 3, b: 7 }, 1); ok('H3', a === c && RNG.s === r0, '같은 상태 같은 결과, 난수열 불변'); }
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
