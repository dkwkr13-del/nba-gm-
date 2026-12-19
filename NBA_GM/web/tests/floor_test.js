// 샐러리 플로어·트레이드 현금 테스트(finance.js floorFill/floorOpen/floorClose·cashMove, trade_talk.js tradeLegal 현금, 룰_CBA재정 §4 [샐러리 플로어]·룰_트레이드FA §78-E)
// 플로어 = 캡의 90%, 정규시즌 개막일 기준. 미달 팀: 부족분 납부·택스 분배금 제외·캡 홀드, 시즌 말 더 내려가면 추가 납부.
// 현금: 리그 해마다 보내기·받기 한도 따로(캡의 약 5.15%), 2차 에이프런 위 팀은 보낼 수 없음
// 실행: node NBA_GM/web/tests/floor_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(8, 'real'); startGame(2, 8); G.easy = true; let n = 0; while (G.phase !== 'pre' && n++ < 400) stepOne();
    const u = G.user, cap = capNow(), fl = .9 * cap, AI = [...Array(30).keys()].filter(t => t !== u).sort((a, c) => payroll(a) - payroll(c)), A = AI[0], B = AI[1], e = 1e-6;
    const setPay = (t, keep, target) => { const L = G.teams[t]; L.sort((x, y) => y.est - x.est); while (L.length > keep) { const p = L.pop(); p.team = null; G.fa.push(p); }
      const d = deadOf(t), s0 = L.reduce((a, p) => a + p.sal, 0), f = (target - d) / s0; for (const p of L) p.sal *= f; };
    setPay(A, 13, .8 * cap); setPay(B, 15, .85 * cap); setPay(u, 15, .86 * cap);
    /* 개막 전 AI 트레이드가 MIL 페이롤을 바꾸면 '15명 꽉 참·캡 85%' 구성이 깨진다(2026-12-15 트레이드 가치 조정 뒤 9월 말 다자 트레이드로 MIL이 연봉을 받아 플로어를 넘음) — 플로어 시험 동안만 AI 트레이드 시도를 멈춘다 */
    const aiT0 = aiTryTrade, aiD0 = aiDumpOff; aiTryTrade = () => 0; aiDumpOff = () => 0; let sp = 0; while (G.phase !== 'reg' && sp++ < 400) stepOne(); aiTryTrade = aiT0; aiDumpOff = aiD0;   /* 프리시즌 초 연봉 덜기 트레이드(FA 시장이 며칠 열린 뒤로 옮겨짐, market.js)도 같은 이유로 멈춘다 */
    const F = G.floorY, fin = ensureFin();
    ok('F1', Math.abs(F.fl - fl) < e && F.y === G.year, `플로어 ${fmt(F.fl)} = 캡 ${fmt(cap)}의 90%`);
    ok('F2', payroll(A) >= fl - e && !(F.sf[A] > 0) && G.teams[A].length <= 15, `${ABBR[A]}: 13명·캡 80% → 개막 전 FA 1년 계약으로 채움 (페이롤 ${fmt(payroll(A))}, ${G.teams[A].length}명)`);
    ok('F3', F.sf[B] > 0 && Math.abs(F.sf[B] - (fl - F.op[B])) < e && Math.abs((fin.cur.floorAI || {})[B] - F.sf[B]) < e && floorMiss(B), `${ABBR[B]}: 15명 꽉 참·캡 85% → 부족분 ${fmt(F.sf[B] || 0)} 납부(원장 반영)`);
    ok('F4', F.sf[u] > 0 && Math.abs((fin.cur.floor || 0) - F.sf[u]) < e && G.inbox.some(m => m.title === '샐러리 플로어 미달') && Math.abs(capHolds() - F.sf[u]) < e, `우리 팀: 부족분 ${fmt(F.sf[u] || 0)} 납부, 받은 편지, 캡 홀드 ${fmt(capHolds())}`);
    { const st = finEstimate(); ok('F5', Math.abs(st.exp.floor - F.sf[u]) < e, `재정 원장 지출 '샐러리 플로어 미달금' ${fmt(st.exp.floor)}`); }
    { const p = G.teams[u].slice().sort((x, y) => y.sal - x.sal)[0], s0 = p.sal; p.sal += F.sf[u] + .5; const h = capHolds(); p.sal = s0; ok('F6', h === 0 && Math.abs(capHolds() - F.sf[u]) < e, '페이롤이 플로어를 넘으면 캡 홀드 해제(0), 다시 내려가면 복귀'); }
    // ── 트레이드 현금 ──
    const C1 = AI[2], C2 = AI[3], k2 = picksOf(C1).find(q => q.rd === 2 && !q.cur && !(typeof frzOf === 'function' && frzOf(q)));
    ok('C1', !tradeLegal(C1, [], C2, [], [], [], [1, 0]).ok && /양쪽 모두/.test(tradeLegal(C1, [], C2, [], [], [], [1, 0]).msg), '현금만 보내고 아무것도 못 받는 거래는 불가');
    const L0 = cashLim(); ok('C2', Math.abs(L0 - 7.964 / 154.647 * cap) < e, `한 해 현금 한도 ${fmtC(L0)}(2025-26 $7.964M을 캡 비율로)`);
    const x = execTradeAB(C1, C2, [], [], [k2.id], [], 'test', [0, 1.5]), B2 = cashBook();
    ok('C3', x.ok && k2.own === C2 && B2.s[C2] === 1.5 && B2.r[C1] === 1.5 && fin.cur.trcAI[C1] === 1.5 && fin.cur.trcAI[C2] === -1.5 && G.tradeLog[G.tradeLog.length - 1].get.some(s => /현금/.test(s)), `2라운드 ↔ 현금 $1.50M 거래 성사, 한도 장부·원장(+/−)·기록 반영 (${x.msg || ''})`);
    const k3 = picksOf(C2).find(q => q.rd === 2 && !q.cur); B2.s[C1] = L0 - .5; ok('C4', /보내기 한도 초과/.test(tradeLegal(C1, [], C2, [], [], k3 ? [k3.id] : [], [1, 0]).msg || ''), '보내기 한도를 넘는 현금은 불가');
    B2.s[C1] = 0; B2.r[C2] = L0; ok('C5', /받기 한도 초과/.test(tradeLegal(C1, [], C2, [], [], k3 ? [k3.id] : [], [.3, 0]).msg || ''), '받는 팀 받기 한도를 넘는 현금은 불가');
    { const hi = [...Array(30).keys()].find(t => t !== u && payroll(t) > P.AP2 * price(G.year)); let t2 = hi, s0 = null, p0 = null; if (t2 == null) { t2 = AI[4]; p0 = G.teams[t2][0]; s0 = p0.sal; p0.sal += P.AP2 * price(G.year) - payroll(t2) + 5; }
      const o = AI.find(t => t !== t2 && t !== C1 && t !== C2 && picksOf(t).some(q => q.rd === 2 && !q.cur)), kk = picksOf(o).find(q => q.rd === 2 && !q.cur), r = tradeLegal(t2, [], o, [], [], [kk.id], [.5, 0]);
      ok('C6', !r.ok && /2차 에이프런/.test(r.msg), `2차 에이프런 위 ${ABBR[t2]}은(는) 현금을 보낼 수 없음 (${r.msg})`); if (p0) p0.sal = s0; }
    G.cashY.y = G.year - 1; ok('C7', Math.abs(cashRoom(C1, 's') - L0) < e && Math.abs(cashRoom(C2, 'r') - L0) < e, '리그 해가 바뀌면 한도 초기화');
    // ── 시즌 말 추가 납부·분배금 제외 ──
    let capt = null; const oc = finAIClose; finAIClose = function (pool, non) { capt = non.slice(); return oc(pool, non); };
    const owv = typeof wvAiWants === 'function' ? wvAiWants : null; if (owv) wvAiWants = function (t, ...a) { return t === B ? false : owv(t, ...a); };   /* 시즌 중 B 페이롤이 웨이버 클레임으로 다시 오르지 않게 */
    let nn = 0; while (G.phase === 'reg' && G.S.day < 70 && nn++ < 400) stepOne();
    { const L = G.teams[B]; L.sort((x, y) => y.sal - x.sal); var drop = 0; do { const p = L.shift(); p.team = null; G.fa.push(p); drop += p.sal; } while (payroll(B) > fl - (F.sf[B] || 0) - 1 && L.length > 8); }   /* 시즌 중 B 페이롤을 더 낮춘다 — 연봉 큰 선수부터(낮은 추정치 순으로 빼면 남은 8명 연봉에 따라 플로어 아래로 못 내려가는 시드가 있음) */
    while (G.phase !== 'off' && G.phase !== 'draft' && nn++ < 900) stepOne(); finAIClose = oc; if (owv) wvAiWants = owv;
    ok('F7', F.done && F.sf2[B] > 0 && Math.abs((F.sf[B] + F.sf2[B]) - (fl - payroll(B))) < .01, `${ABBR[B]}: 시즌 중 페이롤 ${fmt(drop)} 감소 → 시즌 말 추가 부족분 ${fmt(F.sf2[B] || 0)} 납부`);
    ok('F8', capt && !capt.includes(B) && !capt.includes(u) && capt.length > 0, `택스 분배 대상 ${capt ? capt.length : 0}팀: 개막 미달 ${ABBR[B]}·우리 팀 제외`);
    return out;
  });
  let f = 0; for (const [id, c, m] of R) { console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + m); if (!c) f++; }
  if (errs.length) { console.log('FAIL E — 페이지 오류', errs.slice(0, 3)); f++; } else console.log('PASS E — 페이지 오류 0');
  await b.close(); process.exit(f ? 1 : 0);
})();
