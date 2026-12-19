// ═══ AI 트레이드 시장: 30구단이 같은 관측 기반 평가로 서로 거래하고, 사용자 협상과 경쟁한다 ═══
// 원칙: AI는 추정 OVR·나이·계약·공개 성적만 본다(aiVal/aiPickVal). 실제 OVR·잠재·다른 구단의 내부 평가를 읽지 않는다.
//       모든 거래는 tradeLegal(급여 매칭·로스터·에이프런·스텝이언)을 통과해야 체결된다.

// 계산 캐시 (같은 진행 단계 안에서 팀 기조·순번 전망 재계산 방지)
let MK_CACHE = { k: null, mode: {}, slot: {} };
engCache('MK_CACHE', () => MK_CACHE, v => { MK_CACHE = v; });
function mkKey() { return `${G.year}|${G.phase}|${G.clock || 0}|${G.S ? G.S.day : ''}|${G.tradeLog ? G.tradeLog.length : 0}`; }
function mkCache() { const k = mkKey(); if (MK_CACHE.k !== k || MK_CACHE.g !== G) MK_CACHE = { k, g: G, mode: {}, slot: {} }; return MK_CACHE; }   /* g: 같은 날짜의 세이브를 다시 불러오면 키가 같아도 다른 게임 상태다(2026-12-12: 옛 상태 캐시가 남아 AI 방침·경기 결과가 달라졌다) */

// 한 팀 관점의 거래 평가 (숨은 값): in = 받는 것, out = 내주는 것
function aiTradeEval(t, inP, outP, inK, outK, o = {}) {
  const mo = o.mode, gm = gmOf(t), vP = inP.map(p => aiVal(t, p, mo)), vIn = vP.concat((inK || []).map(k => aiPickVal(t, k, mo))), vOut = outP.map(p => { const v = aiVal(t, p, mo); return v > 0 && typeof trqOpen === 'function' && p.team === t && trqOpen(p) ? v * trqDisc(p) : v; }).concat((outK || []).map(k => aiPickVal(t, k, mo)));
  const fa = typeof aiFinAdj === 'function' ? aiFinAdj(t, inP, outP) : null, ch = typeof aiChemAdj === 'function' ? aiChemAdj(t, inP, outP) : null, nd = typeof aiNeedAdj === 'function' ? aiNeedAdj(t, inP, outP) : 0, gl = typeof glTradeAdj === 'function' ? glTradeAdj(t, inP, outP) : 0, gain = vIn.reduce((a, b) => a + b, 0) - vOut.reduce((a, b) => a + b, 0) + (fa ? fa.adj : 0) + (ch ? ch.adj : 0) + nd + gl, core = outP.filter(p => isCore(t, p) && !(typeof trqOpen === 'function' && trqOpen(p)));   /* 트레이드를 요청한 선수는 '핵심 보호' 할증 없이 판다 */
  const k2only = !inP.length && !outP.length && (inK || []).concat(outK || []).every(k => { const q = typeof k === 'object' ? k : pickById(k); return q && q.rd === 2; });   /* 선수 없이 2라운드·현금만 오가는 거래(실제 현금 매입·2라운드 맞교환)도 소규모 */
  const lite = (inP.length + outP.length > 0 && inP.concat(outP).every(isRight)) || k2only;   /* 권리↔지명권만 오가는 소규모 거래: 기본 요구치 축소 */
  let need = ((lite ? .2 : 3) + (lite ? .02 : .05) * vIn.concat(vOut).reduce((a, b) => a + Math.abs(b), 0)) * (1 + gm.hard * .5) + core.reduce((a, p) => a + 8 + .25 * Math.abs(aiVal(t, p, mo)), 0);
  if (o.req) need *= TRQ_NEED;   // 트레이드를 요청한 선수: 판매 팀이 오래 끌지 못한다(협상력 하락)
  if (o.panic) need *= .6;   // 데드라인 직전 셀러 요구치 하락 (룰_트레이드FA: 데드라인 패닉)
  if (o.fair) need = Math.max(0, need * .35);   // 사용자에게 먼저 내는 제안: 시장가 기준 '약간 손해 없는' 수준 (사용자 내부 사정은 모름)
  if (o.shop) need -= 3;   /* 트레이드 블록에 올린 선수(tblock.js): 공개적으로 내놓은 쪽은 협상력이 떨어져 첫 제안이 시장가보다 조금 낮게 온다 */
  return { gain, need, ok: gain >= need && !(fa && fa.block), block: !!(fa && fa.block), core, bad: inP.filter((p, i) => vP[i] < -3), chem: ch && ch.note, chemAdj: ch ? ch.adj : 0, needAdj: nd, goalAdj: gl };
}

// 구매 팀 b가 판매 팀 s의 선수 X를 사기 위한 제안 패키지 (선수 최대 3 + 지명권 최대 3)
function buildBid(b, s, X, o = {}) {
  if (b === s || X.team !== s) return null; const outs = [], ks = [];
  const pool = G.teams[b].filter(p => !isCore(b, p) && aiVal(s, p) > -5).map(p => [p, aiVal(b, p)]).sort((a, c) => a[1] - c[1]);
  const kpool = picksOf(b).map(k => [k, aiPickVal(b, k)]).sort((a, c) => a[1] - c[1]);
  const legal0 = () => tradeLegal(s, [X.id], b, outs.map(p => p.id), [], ks.map(k => k.id));
  /* 트레이드 요청 선수(o.req): 원소속 구단은 받는 인원 때문에 15명을 넘으면 최저 연봉급 선수를 방출하고 받는다(실제 대형 트레이드에서 흔한 정리) */
  const legal = () => { let lg = legal0(); if (lg.ok || !o.req || !/로스터 15명 초과/.test(lg.msg)) return lg; const R = G.teams[s], over = R.length - 1 + outs.filter(p => !isRight(p)).length - 15; if (over < 1 || over > 2) return lg;
    const W = trqWaivers(s, over, [X].concat(outs)); if (!W) return lg; const I = W.map(p => R.indexOf(p)).sort((a, c) => c - a), H = I.map(i => R.splice(i, 1)[0]); lg = legal0(); for (let j = H.length - 1; j >= 0; j--) R.splice(I[j], 0, H[j]); if (lg.ok) lg.cut = W.map(p => p.id); return lg; };
  const sEval = () => aiTradeEval(s, outs, [X], ks, [], o.toUser ? { mode: 'middle', fair: true, shop: o.shop } : { panic: o.panic, req: o.req, shop: o.shop });   // 사용자 팀은 AI가 내부 기조를 모르므로 중립 시장가로 본다
  // 1) 급여 매칭·로스터를 맞출 선수 (구매 팀이 덜 아끼는 순, 가능하면 연봉이 맞는 한 명)
  const needSal = (X.sal - .1 * price(G.year)) / 1.25, one = pool.find(([p]) => p.sal >= needSal && p.sal <= X.sal * 1.25 + 1); if (one) outs.push(one[0]);
  let lg = legal(), i = 0; while (!lg.ok && outs.length < 3 && i < pool.length) { if (!/급여 매칭|로스터|양쪽 모두/.test(lg.msg)) return null;
    if (o.req && /급여 매칭/.test(lg.msg)) {   /* 요청 선수 거래: 남은 연봉 차이에 가장 가까운 선수를 붙인다(실제 대형 트레이드처럼 큰 계약 1~2개로 맞춤) */
      const gap = X.sal - outs.reduce((a, q) => a + q.sal, 0), c = pool.filter(([q]) => !outs.includes(q)).sort((a, b) => Math.abs(gap - a[0].sal) - Math.abs(gap - b[0].sal))[0]; if (!c) break; outs.push(c[0]); lg = legal(); continue; }
    const p = pool[i++][0]; if (outs.includes(p)) continue; outs.push(p); lg = legal(); }
  if (!lg.ok) return null;
  const trail = [{ o: outs.map(p => p.id), k: ks.map(k => k.id) }];   /* 협상 경과(aineg.js): 처음 안 → 추가 제시들 */
  // 2) 판매 팀이 만족할 때까지 지명권 → 추가 선수
  const bNeed = (typeof plWinNow === 'function' ? plWinNow(b) : teamMode(b) === 'contend') ? .5 - (o.panic ? 3 : 0) : 2 - (o.panic ? 3 : 0);   // 데드라인 바이어 오버페이 허용
  const bG = () => aiVal(b, X) - outs.reduce((a, p) => a + aiVal(b, p), 0) - ks.reduce((a, k) => a + aiPickVal(b, k), 0);
  // 부족분 채우기: 판매 팀이 만족하는 후보 중 구매 팀에 가장 싼 것, 없으면 판매 팀 평가를 가장 끌어올리는 것 (구매 한도 안에서)
  const xv = aiVal(b, X), r1Max = xv >= 30 ? (o.req && xv >= 60 ? 4 : 3) : xv >= 18 ? 2 : 1, kMax = o.req && xv >= 60 ? 4 : 3;   /* 요청한 슈퍼스타: 1라운드 4장까지(실제 Davis·Durant·Lillard 트레이드 규모) */   // 1라운드 지명권 수 상한: 대상 선수 가치에 비례 (조연급에 1R 여러 장 금지)
  let se = sEval();
  for (let step = 0; step < (o.req ? 6 : 4) && !se.ok; step++) {
    let best = null;
    const tryAdd = (arr, x, v) => { arr.push(x); const lg2 = legal(), e = lg2.ok && sEval(), g = lg2.ok && bG(); arr.pop();
      if (!lg2.ok || g < bNeed) return; const sc = e.ok ? 1e3 - v : e.gain; if (!best || sc > best.sc) best = { arr, x, sc, e }; };
    if (ks.length < kMax) for (const [k, v] of kpool) if (!ks.includes(k) && (k.rd === 2 || ks.filter(q => q.rd === 1).length < r1Max)) tryAdd(ks, k, v);
    if (outs.length < 3) for (const [p, v] of pool) if (!outs.includes(p)) tryAdd(outs, p, v);
    if (!best || best.e.gain <= se.gain) break; best.arr.push(best.x); se = best.e; trail.push({ o: outs.map(p => p.id), k: ks.map(k => k.id) });
  }
  if (!se.ok) return null;
  const bGain = bG(); if (bGain < bNeed) return null; const lf = legal(); if (!lf.ok) return null;
  return { b, s, X, outs, ks, trail, sGain: se.gain, sSurplus: se.gain - se.need, bGain, cut: lf.cut };
}
// 판매 팀 s의 선수 X에 대한 최고 제안 (exclude 팀 제외)
function bestBid(s, X, exclude = [], o = {}) {
  let best = null; for (let b = 0; b < 30; b++) { if (b === s || exclude.includes(b) || b === G.user) continue; if ((typeof plRebuilding === 'function' ? plRebuilding(b) : teamMode(b) === 'rebuild') && X.age >= 27) continue;
    const bid = buildBid(b, s, X, o), sc = x => x.sSurplus + (o.pref && o.pref.includes(x.b) ? 2 : 0); if (bid && (!best || sc(bid) > sc(best))) best = bid; }   /* pref: 요청 선수의 선호 행선지는 비슷한 제안이면 조금 앞선다 */
  return best;
}
// 원자적 체결 (어느 두 팀이든): s가 sendP·sendK를 b에 주고 recvP·recvK를 받는다
function tradeCapSettle(s, b, lg) {   /* 체결 직전(선수 이동 전) 호출: 하드캡 발동 + TPE 사용·생성. AI·사용자 협상·사인 앤 트레이드 모두 같은 규칙 */
  const pb0 = payroll(s), pb1 = payroll(b);
  if (lg.tpeU == null) hcAfterTrade(s, lg.inUm, lg.outU, lg.pu, lg.gv); if (lg.tpeA == null) hcAfterTrade(b, lg.inAm, lg.inU, lg.pa, lg.gt);   /* 최저 연봉 예외 영입분은 하드캡 발동 조건에서 뺀다(매칭 연봉 기준) */   /* 캡 위에서 더 받은 팀 → 1차, 연봉을 묶어 받은 팀 → 2차 에이프런 하드캡 */
  if (typeof tpeUse === 'function') {   /* TPE: 흡수에 쓴 쪽은 금액을 깎고(지난 리그 해 TPE면 1차 하드캡), 안 쓴 쪽은 연봉을 덜 받았으면 새로 만든다 */
    if (lg.tpeU != null) tpeUse(s, lg.tpeU, lg.inUm); else tpeMake(s, lg.gv, lg.inUm, pb0, lg.pu, lg.gv.some(p => p.snt && p.snt.y === G.year && p.snt.from === s));
    if (lg.tpeA != null) tpeUse(b, lg.tpeA, lg.inAm); else tpeMake(b, lg.gt, lg.inAm, pb1, lg.pa, lg.gt.some(p => p.snt && p.snt.y === G.year && p.snt.from === b)); }
}
/* AI 오프시즌 로스터 하한(2026-12-13): 오프시즌 거래를 실제 수준(시즌당 20건 남짓)으로 늘리자 AI가 2대1 거래·연봉 덜기를 이어 로스터 11명까지 내려간 경우가 생겼다.
   리그 규칙(최소 인원)은 정규시즌에만 걸리지만, AI 구단은 오프시즌에도 12명 아래로 내려가는 거래를 하지 않는다(거래 불변식 market_test M1: 12~15명) */
function aiRosterLow(mv, tag) {
  if (tag === 'user' || !(G.phase === 'off' || G.phase === 'pre')) return null; const d = {};
  for (const m of mv) { if (isRight(m.P)) continue; d[m.from] = (d[m.from] || 0) - 1; d[m.to] = (d[m.to] || 0) + 1; }
  for (const t in d) if (+t !== G.user && G.teams[t].length + d[t] < 12 && d[t] < 0) return { ok: false, msg: `${ABBR[t]} 로스터 12명 미만(AI 오프시즌)` };
  return null;
}
function execTradeAB(s, b, sendP, recvP, sendK, recvK, tag, cs) {
  const lg = tradeLegal(s, sendP, b, recvP, sendK, recvK, cs); if (!lg.ok) return lg;
  { const e = aiRosterLow(sendP.map(id => ({ P: findPlayer(id), from: s, to: b })).concat(recvP.map(id => ({ P: findPlayer(id), from: b, to: s }))), tag); if (e) return e; }
  tradeCapSettle(s, b, lg);
  for (const p of lg.gv) moveAsset(p, s, b, lg.pa <= capNow() + 1e-6);
  for (const p of lg.gt) moveAsset(p, b, s, lg.pu <= capNow() + 1e-6);
  for (const k of lg.kg) { k.own = b; k.note = (k.note ? k.note + ' · ' : '') + `${dateStr()} 트레이드로 ${ABBR[b]} 이동`; } for (const k of lg.kt) { k.own = s; k.note = (k.note ? k.note + ' · ' : '') + `${dateStr()} 트레이드로 ${ABBR[s]} 이동`; }
  if (typeof curPickPush === 'function') curPickPush();
  assignRoles(s); assignRoles(b);
  if (lg.cU > 0) cashMove(s, b, lg.cU); if (lg.cA > 0) cashMove(b, s, lg.cA);
  const a1 = lg.gv.map(p => p.name).concat(lg.kg.map(k => pickName(k, true)), lg.cU > 0 ? [`현금 ${fmtC(lg.cU)}`] : []).join(', ') || '-', a2 = lg.gt.map(p => p.name).concat(lg.kt.map(k => pickName(k, true)), lg.cA > 0 ? [`현금 ${fmtC(lg.cA)}`] : []).join(', ') || '-';
  if (tag !== 'draft') say(`트레이드: ${ABBR[s]} → ${ABBR[b]} ${a1} / ${ABBR[b]} → ${ABBR[s]} ${a2}`, 'trade');
  G.tradeLog = G.tradeLog || []; G.tradeLog.push({ d: dateStr(), y: G.year, a: s, b, give: a1.split(', '), get: a2.split(', '), ai: tag !== 'user', tag: tag || 'ai', cash: lg.cU > 0 || lg.cA > 0 ? [lg.cU, lg.cA] : undefined });
  return Object.assign(lg, { ok: true, msg: '트레이드 성사' });
}
const doBid = (bid, tag) => (bid.cut && bid.cut.length && trqCut(bid), execTradeAB(bid.s, bid.b, [bid.X.id], bid.outs.map(p => p.id), [], bid.ks.map(k => k.id), tag));

// 판매 후보: 리빌딩(또는 중위권) 팀의 26세 이상 주전급, 핵심 제외
function sellCands(s) { const m = teamMode(s); if (typeof plSells === 'function' ? !plSells(s) : m === 'contend') return [];
  return G.teams[s].filter(p => p.age >= ((typeof plRebuilding === 'function' ? plRebuilding(s) : m === 'rebuild') ? 26 : 29) && p.est >= 72 && !isCore(s, p) && p.smax == null && !(G.S && G.S.inj && G.S.inj[p.id] && G.S.inj[p.id].g > 10)).sort((a, b) => b.est - a.est).slice(0, 2); }
function aiTryTrade(panic, tag) {
  if ((typeof lbLocked === 'function' && lbLocked())) return 0;   /* 직장 폐쇄: 트레이드 금지(labor.js) */
  const sellers = [...Array(30).keys()].filter(t => t !== G.user && (typeof plSells === 'function' ? plSells(t) : teamMode(t) !== 'contend')); if (!sellers.length) return 0;
  const s = sellers[Math.floor(rnd() * sellers.length)];
  for (const X of sellCands(s)) { const bid = bestDeal(s, X, [], { panic }); if (bid) { if (!bid.multi && !panic && !tag && typeof negOpen === 'function' && AINEG_ON) { if (negOpen(bid)) return 1; continue; } const r = doDeal(bid, tag || 'ai'); if (r.ok) return 1; } }
  return 0;
}
// 트레이드 데드라인: 리빌딩 팀들이 차례로 시장에 내놓고, 경쟁 팀들이 실제 패키지로 입찰 (최고 제안 채택)
/* 마감 시즌(2026-12-12): 실제 2025-26 시즌 중 트레이드 29건 중 28건이 마감 주간(1월 30일~2월 5일), 그 전은 1월 9일 1건뿐.
   게임은 평소 하루 확률을 낮추고(12월 23일(경기일 30) 전 0.3% · 그 뒤 1%) 마감 주간(경기일 48~51)엔 하루 6팀이 판매를 시도한다. 마감일 당일 판매 팀 12곳 × 후보 2명 */
const OFF_TRIES = 16, PRE_P = .1, DL_SELLERS = 12, DL_CANDS = 2, DLWK_TRIES = 6, tradeP = d => d >= 38 ? .04 : d >= 30 ? .01 : .003;   /* 1월 9일 이후: 마감 전 몇 주 협상이 열리고(aineg.js) 대부분 마감 주에 성사 */
function aiDeadline() {
  let n = 0; const sellers = [...Array(30).keys()].filter(t => t !== G.user && (typeof plRebuilding === 'function' ? plRebuilding(t) : teamMode(t) === 'rebuild')).sort(() => rnd() - .5).slice(0, DL_SELLERS);
  for (const s of sellers) for (const X of sellCands(s).slice(0, DL_CANDS)) { const bid = bestDeal(s, X, [], { panic: true }); if (bid && doDeal(bid, 'deadline').ok) n++; }
  return n;
}
// 마감 주간 연봉 덜기(2026-12-12): 사치세를 내는 AI 팀이 벤치 선수를 로스터 자리가 빈 팀에 넘기고 2라운드 지명권만 주고받는다.
//   실제 2025-26: 시즌 중 트레이드 29건 중 12건이 선수 ↔ 현금·2라운드·권리만 받는 거래, 대부분 택스 팀(BOS 2·DEN·PHI 2·GSW·CLE·ORL·LAC)이 마감 주간에 했다.
//   받는 팀은 명목 현금(실제 $110K)을 주고, 선수 가치가 마이너스면 보내는 팀이 현금(실제 $0.9~3.5M) 또는 2라운드를 얹는다(아래 dumpTry).
//   남는 택스 = 시즌 평균 페이롤로 계산(finance.js)하므로 절감액 = 택스(현재) − 택스(남은 시즌 비율만큼 연봉을 뺀 값) + 남은 연봉.
const DUMP_D0 = DEADLINE_DAY - 4, DUMP_P = .4, DUMP_MAX = .07;   /* 마감 주간(경기일 48~51 = 1월 31일~2월 6일)에 하루 40%(주간 누적 약 87%) · 연봉 상한 캡의 7% */
function dumpSave(t, p, f) { const pay = payroll(t), rep = typeof finRepeaterAI === 'function' && finRepeaterAI(t), tx = typeof taxOf === 'function' ? taxOf : () => 0;
  return tx(pay, rep) - tx(pay - p.sal * f, rep) + p.sal * f; }
function dumpCand(t, f) {
  const R = G.teams[t], k = price(G.year), deep = glDumpDeep(t), top = R.slice().sort((a, b) => b.est - a.est).slice(0, deep ? 3 : 8), S = G.S;
  const L = []; for (const p of R) { if (top.includes(p) || p.td || p.tw || p.smax != null || isCore(t, p) || !(p.sal > 0) || p.sal > (deep ? .2 : DUMP_MAX) * capNow() || (p.rookie && p.pick && p.pick <= 20 && p.age <= 23) || (p.pro && p.pro.y === G.year)) continue;   /* 시즌 중 FA로 영입한 선수는 3개월 트레이드 제한 */
    const sv = dumpSave(t, p, f) / k, loss = Math.max(0, aiVal(t, p)), sc = sv - loss; if (sv >= 3 && sc >= 2) L.push({ p, sv, loss, sc }); }
  return L.sort((a, b) => b.sc - a.sc).slice(0, 4);   /* 절감이 큰 순서로 4명까지 — 받을 팀이 없는 악성 계약만 붙잡지 않게 */
}
function dumpTry(t, f) {
  const deep = glDumpDeep(t), CL = dumpCand(t, f); for (const c of CL) { const p = c.p, k = price(G.year), mine2 = picksOf(t).filter(q => q.rd === 2 && !q.cur).sort((a, b) => aiPickVal(t, a) - aiPickVal(t, b));
  /* 받는 팀: 택스 아래에 남는 팀. 로스터가 꽉 찼으면 가장 낮은 만료 최저 연봉 선수를 방출하고 받는다(실제로 받는 팀이 방출로 자리를 만든 경우가 많다) */
  const waiv = r => G.teams[r].length < 15 ? null : G.teams[r].filter(q => !q.td && !q.tw && q.years <= 1 && minExcOk(q) && !isCore(r, q) && !(q.pro && q.pro.y === G.year)).sort((a, b) => a.est - b.est)[0] || false;
  const recv = [...Array(30).keys()].filter(r => r !== t && r !== G.user && payroll(r) + p.sal <= P.TAX * k - 2 * k && waiv(r) !== false).sort((a, b) => (G.teams[a].length - G.teams[b].length) || (plRebuilding(b) - plRebuilding(a)) || (payroll(a) - payroll(b)));
  /* 현금(2026-12-12): 실제 덜기 거래는 받는 팀이 명목 $110K를 '대가'로 보내고(2025-26: BKN→BOS·BKN→ATL·CHA→ORL·UTA→CLE), 보내는 팀이 현금 $0.9~3.5M이나 2라운드를 얹는다.
     받는 팀이 현금을 못 보내면(한도) 가장 값싼 2라운드로 대신한다. 보내는 팀은 거래 뒤 2차 에이프런 아래일 때만 현금을 얹을 수 있고, 모자라면 2라운드를 더한다 */
  const CN = cashNom(), pu = payroll(t) - p.sal, tCash = pu <= P.AP2 * k + 1e-6;
  for (const r of recv) { const r2 = picksOf(r).filter(q => q.rd === 2 && !q.cur).sort((a, b) => aiPickVal(r, a) - aiPickVal(r, b)), nom = cashRoom(r, 's') >= CN && cashRoom(t, 'r') >= CN; if (!nom && !r2.length) continue;
    /* 로스터가 꽉 찬 팀은 받은 선수와 자기 최하위 중 못한 쪽을 방출한다(실제로 받자마자 방출한 경우가 많다: 2026 CP3·Ball 등). 방출 비용은 남은 연봉의 절반으로 본다 */
    const w0 = waiv(r), back = nom ? null : r2[0], drop = w0 && p.est < w0.est ? p : w0, rem = q => .5 * f * q.sal / k, add = [];
    let g = (drop === p ? -rem(p) : aiVal(r, p)) - (back ? aiPickVal(r, back) : .5 * CN / k) - (drop && drop !== p ? Math.max(0, aiVal(r, drop)) + rem(drop) : 0), cs = 0;
    if (g < 0 && tCash) { const mx = Math.min(CASH_SWEET_R * capNow(), cashRoom(t, 's'), cashRoom(r, 'r')); cs = Math.min(mx, Math.ceil(-g / CASH_V * k / .05) * .05); if (cs < .05) cs = 0; g += CASH_V * cs / k; }   /* 받는 팀은 현금을 연봉 부담과 같은 비율(절반)로 본다 */
    for (const q of mine2) { if (g >= 0 || add.length >= (deep ? 3 : 2)) break; add.push(q); g += aiPickVal(r, q); }
    if (g < 0 && deep && c.sv >= 8) { const f1 = picksOf(t).filter(q => q.rd === 1 && !q.cur && !add.includes(q)).sort((a, b) => aiPickVal(t, a) - aiPickVal(t, b))[0]; if (f1) { add.push(f1); g += aiPickVal(r, f1); } }   /* 우승권이 아닌 택스 팀의 큰 덜기: 1라운드 1장까지 얹는다(실제 연봉 덜기에 1라운드가 붙은 사례 다수, 비용 검사는 아래 그대로) */
    if (g < 0) continue; const cost = add.reduce((a, q) => a + aiPickVal(t, q), 0) + cs / k - (back ? aiPickVal(t, back) : CN / k); if (c.sv - c.loss - cost < 1) continue;
    const CS = [cs, nom ? CN : 0], legal = () => tradeLegal(t, [p.id], r, [], add.map(q => q.id), back ? [back.id] : [], CS).ok;
    if (drop) { const w = drop === p ? w0 : drop, R = G.teams[r], i = R.indexOf(w); R.splice(i, 1); const ok = legal(); R.splice(i, 0, w); if (!ok) continue; if (drop !== p) { cutPlayer(r, drop, { kind: 'cut' }); assignRoles(r); } }
    else if (!legal()) continue;
    if (drop === p) { const R = G.teams[r], i = R.indexOf(w0); R.splice(i, 1); var hold = { R, i, w0 }; }   /* 받은 선수를 바로 방출: 거래 동안만 최하위를 빼 둔다 */
    const x = execTradeAB(t, r, [p.id], [], add.map(q => q.id), back ? [back.id] : [], 'dump', CS);
    if (drop === p) { hold.R.splice(hold.i, 0, hold.w0); if (x.ok) { cutPlayer(r, p, { kind: 'cut' }); assignRoles(r); } }
    if (x.ok) { G.dumpN = (G.dumpY === G.year ? G.dumpN || 0 : 0) + 1; G.dumpY = G.year; return 1; } }
  }
  for (const c of CL) if (dumpSwap(t, c, f, deep)) return 1;
  return 0;
}
/* 연봉 줄이는 맞교환(2026-12-14): 캡 공간이 없는 팀은 매칭 규정 때문에 연봉을 그냥 받지 못한다. 실제 택스 탈출 거래 상당수는 받는 팀이 더 싼 만료 선수를 돌려보내는 형태였다
   (2025-26 개막 택스 14팀 → 시즌 끝 7팀, spotrac·hoopsrumors). 돌려받는 선수: 비핵심·만료·보낸 연봉의 75% 이하. 받는 팀은 거래 뒤에도 택스 라인 2M 아래여야 하고,
   가치(받는 선수 − 내주는 선수 + 2라운드 최대 3장, 우승권이 아닌 택스 팀은 1라운드 1장까지)가 0 이상, 보내는 팀은 절감 가치 − 잃는 가치 − 얹은 지명권 ≥ 1. 규정 검사(tradeLegal) 통과분만 */
function dumpSwap(t, c, f, deep) {
  const p = c.p, k = price(G.year), pay = payroll(t), rep = typeof finRepeaterAI === 'function' && finRepeaterAI(t), tx = typeof taxOf === 'function' ? q => taxOf(q, rep) : () => 0;
  const mine2 = picksOf(t).filter(q => q.rd === 2 && !q.cur).sort((a, b) => aiPickVal(t, a) - aiPickVal(t, b)), f1 = deep ? picksOf(t).filter(q => q.rd === 1 && !q.cur).sort((a, b) => aiPickVal(t, a) - aiPickVal(t, b))[0] : null;
  const recv = [...Array(30).keys()].filter(r => r !== t && r !== G.user && payroll(r) + p.sal * .4 <= P.TAX * k - 2 * k).sort((a, b) => payroll(a) - payroll(b));
  for (const r of recv) {
    const Q = G.teams[r].filter(q => !q.td && !q.tw && q.smax == null && !isRight(q) && q.sal > 0 && q.sal <= p.sal * .75 && q.years <= 1 && !isCore(r, q) && !(q.pro && q.pro.y === G.year)).sort((a, b) => a.sal - b.sal).slice(0, 3);
    for (const q of Q) { const net = p.sal - q.sal; if (payroll(r) + net > P.TAX * k - 2 * k) continue;
      const sv = (tx(pay) - tx(pay - net * f) + net * f) / k, loss = Math.max(0, aiVal(t, p)) - Math.max(0, aiVal(t, q)); if (sv - loss < 2) continue;
      let g = aiVal(r, p) - aiVal(r, q); const add = [];
      for (const z of mine2) { if (g >= 0 || add.length >= 3) break; add.push(z); g += aiPickVal(r, z); }
      if (g < 0 && f1 && sv >= 8) { add.push(f1); g += aiPickVal(r, f1); }
      if (g < 0) continue; const cost = add.reduce((a, z) => a + aiPickVal(t, z), 0); if (sv - loss - cost < 1) continue;
      if (!tradeLegal(t, [p.id], r, [q.id], add.map(z => z.id), [], [0, 0]).ok) continue;
      const x = execTradeAB(t, r, [p.id], [q.id], add.map(z => z.id), [], 'dump', [0, 0]);
      if (x.ok) { G.dumpN = (G.dumpY === G.year ? G.dumpN || 0 : 0) + 1; G.dumpY = G.year; return 1; } } }
  return 0;
}

/* 오프시즌 연봉 덜기(2026-12-13): 실제 오프시즌 트레이드의 상당수가 사치세·에이프런 팀이 연봉을 덜어 내는 거래(2라운드·현금만 받음). 오프시즌 단계마다 택스 팀이 25% 확률로 시도 */
const DUMP_P_OFF = .25;
/* 구단 목표(aiplan.js): 우승을 위해 택스를 감수하는 팀(spend)은 덜기를 하지 않고, 2차 에이프런 아래로 내려가려는 팀은 더 자주 시도한다(설계 추정, 택스 팀 수 실제 7곳에 맞춤) */
const GL_DUMP = { spend: 0, apron: 1.5 }, glWinDir = g => g.dir === 'contend' || g.dir === 'winnow';
const glDumpMul = t => { if (typeof aiGoalOf !== 'function' || !AIPL_ON) return 1; const g = aiGoalOf(t); if (!g) return 1; if ((g.fin === 'tax' || g.fin === 'apron') && !glWinDir(g)) return GL_DUMP_NW; const m = GL_DUMP[g.fin]; return m == null ? 1 : m; };
/* 우승권이 아닌데 택스·에이프런 위에 있는 팀(실제로는 거의 남지 않는다 — 2025-26 택스 7팀 모두 플레이오프권): 더 자주, 더 깊게(상위 3명 밖·캡의 20%까지, 하루 두 번) 덜어 낸다 */
const GL_DUMP_NW = 2.2, glDumpDeep = t => { if (typeof aiGoalOf !== 'function' || !AIPL_ON) return false; const g = aiGoalOf(t); return !!g && (g.fin === 'tax' || g.fin === 'apron') && !glWinDir(g); };
function aiDumpOff() { const k = price(G.year); let n = 0;
  for (let t = 0; t < 30; t++) { if (t === G.user || payroll(t) <= P.TAX * k || G.teams[t].length <= 12 || hrand('dumpo', G.year, G.t + (G.phase === 'pre' ? 10 : 0), t) >= DUMP_P_OFF * glDumpMul(t)) continue; n += dumpTry(t, 1); }
  return n; }
function aiDumpDay() {
  const S = G.S; if (G.phase !== 'reg' || !S || G.flags.deadlinePassed || S.day < DUMP_D0 || S.day >= DEADLINE_DAY || S.dumpD === S.day) return 0; S.dumpD = S.day;
  const f = seasonFrac(S.day), k = price(G.year); let n = 0;
  for (let t = 0; t < 30; t++) { if (t === G.user || payroll(t) <= P.TAX * k || G.teams[t].length <= 13 || hrand('dump', G.year, S.day, t) >= DUMP_P * glDumpMul(t)) continue; n += dumpTry(t, f); if (glDumpDeep(t) && payroll(t) > P.TAX * k && G.teams[t].length > 13) n += dumpTry(t, f); }
  return n;
}
// 매 진행 단계: 시즌 중 가끔, 오프시즌엔 조금 더 자주 AI 간 거래 시도 + 사용자 협상의 경쟁 입찰 갱신
function aiMarketTick() {
  if (!G.picks || G.over) return;
  if (G.phase === 'reg' && !G.flags.deadlinePassed && G.S && G.S.day < DEADLINE_DAY && G.S.day > 5) { if (G.S.day >= DEADLINE_DAY - 4) { for (let i = 0; i < DLWK_TRIES; i++) aiTryTrade(false, 'dlwk'); } else if (rnd() < tradeP(G.S.day)) aiTryTrade(false); }   /* 마감 주간은 하루 여러 팀이 시장에 나오고, 협상을 길게 끌지 않고 바로 체결 */
  if (G.phase === 'reg') aiDumpDay();
  else if (G.phase === 'off') { aiTryTrade(false); for (let i = 1; i < OFF_TRIES; i++) aiTryTrade(false, 'off'); aiDumpOff(); }   /* 오프시즌: 실제 드래프트 밖 트레이드 2024년 18건·2025년 25건(Hoops Rumors 오프시즌 목록), 대부분 7월 — 단계마다 1건은 며칠 걸리는 협상(aineg.js, 소문이 남)으로, 나머지는 바로 체결 */
  else if (G.phase === 'pre') { if (rnd() < PRE_P) aiTryTrade(false, 'off'); if (G.t <= 3 && G.fam && G.fam.y === G.year && !G.fam.inst) aiDumpOff(); }   /* 연봉 덜어내기는 FA 시장이 닫혀 페이롤이 정해진 뒤에도 며칠 더(famkt.js — 시장이 며칠에 걸쳐 열리면서 7월 초 페이롤이 낮아 덜어내기가 줄었다) */   /* 9~10월 캠프 무렵에도 가끔(2024 KAT 10월 2일·McDaniels 10월 15일, 2025 Bufkin 9월 16일) */
  if (G.phase === 'reg' && G.S && G.S.day >= TRQ_D0 && G.S.day < DEADLINE_DAY - 5 && G.S.trqD !== G.S.day) { G.S.trqD = G.S.day; trqRoll('reg'); }   /* 트레이드 요청(시즌 중) */
  trqTick();
  if (typeof negTick === 'function') negTick();
  if (typeof stashMarketTick === 'function') stashMarketTick();
  rivalTick();
}
// 사용자가 노리는 선수에 대한 다른 구단의 실제 제안 (숨은 값) — 오래 끌면 먼저 합의할 수 있다
function rivalFor(c) {
  if (!c.deal || !c.deal.get.length) return null; const X = findPlayer(c.deal.get[0]); if (!X || X.team !== c.team) return null;
  const bid = bestBid(c.team, X, [G.user]); return bid ? { b: bid.b, gain: bid.sGain, pid: X.id } : null;
}
function rivalTick() {
  if (!G.convs) return;
  for (const c of G.convs) { if (c.topic !== 'trade' || c.st === 'closed' || c.msg) continue; c.hid.rival = rivalFor(c);
    const rv = c.hid.rival; if (!rv || c.st !== 'open' || !(G.phase === 'reg' || G.phase === 'off' || G.phase === 'pre')) continue;
    const idle = (G.clock || 0) - (c.lastClock || c.clock0 || 0);
    if (hrand(c.id, 'rival', G.clock) < .05 + .03 * Math.min(5, idle)) rivalClose(c); }
}
// 경쟁 구단 제안 체결 → 사용자 협상 무산 (진행 중 선점 또는 기한 만료 시). 성사되면 true
function rivalClose(c, expired) {
  const rv = c.hid && c.hid.rival, X = rv && findPlayer(rv.pid); if (!X || X.team !== c.team) return false;
  const bid = bestBid(c.team, X, [G.user]); if (!bid || !doBid(bid, 'rival').ok) return false;
  say1(c, 'them', expired ? `답을 기다리다 결국 ${teamName(bid.b)}와 ${X.name} 건을 마무리했습니다. 이번엔 인연이 아닌 것 같네요.` : `…연락드리려던 참입니다. 그사이 ${teamName(bid.b)}와 ${X.name} 건으로 먼저 합의했습니다. 죄송하게 됐습니다.`);
  closeConv(c, 'lost', `${ABBR[bid.b]}가 먼저 합의 — ${X.name} 이적`); remember(c.who, 'trade_lost', `${X.name}을(를) 다른 팀에 먼저 넘김`);
  addMsg({ from: `${teamName(c.team)} 단장`, title: `협상 무산: ${X.name}, ${ABBR[bid.b]}로`, body: `협상 중이던 ${X.name}이(가) ${teamName(bid.b)}로 트레이드됐습니다. 상대 단장은 ${expired ? '답을 기다리다' : ''} 다른 구단과 먼저 합의했다고 알려 왔습니다.`.replace('  ', ' ') });
  return true;
}
// AI가 사용자에게 보내는 제안: 사용자 선수를 사려는 경쟁 팀이 실제 패키지를 만든다 (사용자 쪽 평가는 AI의 관측 기반 추측)
function aiProposalToUser() {
  const buyers = [...Array(30).keys()].filter(t => t !== me() && !(typeof plRebuilding === 'function' ? plRebuilding(t) : teamMode(t) === 'rebuild')); if (!buyers.length) return null;
  const st = Math.floor(rnd() * buyers.length);   // 무작위 구단부터 차례로: 관심 선수(구매 팀 가치 상위 3) 중 실제 패키지가 나오는 첫 제안
  for (let i = 0; i < buyers.length; i++) { const b = buyers[(st + i) % buyers.length], cands = G.teams[me()].filter(p => p.est >= 72 && !isCore(me(), p)).sort((a, c) => aiVal(b, c) - aiVal(b, a)).slice(0, 3);
    for (const X of cands) { const bid = buildBid(b, me(), X, { toUser: true }); if (bid) return bid; } }
  return null;
}

// ═══ AI 다자 트레이드 (2026-12-13, 룰_트레이드FA [3·4팀 트레이드]) ═══
/* 실제: 3팀 이상 트레이드는 2009~2019 시즌당 평균 4.5건, 2019-20~2022-23 평균 약 8건(RealGM 2023-11). 2024-25 시즌 중 트레이드 25건 중 5건이 다자
   (Doncic·Davis 3팀, Fox·LaVine 3팀, Butler 5팀, Middleton·Kuzma 4팀, Smart 3팀 — Hoops Rumors). 대부분 두 팀의 본 거래에 다른 팀이 끼어
   판매 팀이 원치 않는 계약을 대신 받아 주고 지명권을 받거나, 비슷한 연봉의 선수를 판매 팀에 보내는 구조다.
   게임: 구매 팀 b가 급여를 맞추려고 넣어야 하는데 판매 팀 s가 원치 않는 계약(aiVal(s) −2 ~ −15)을 흡수 팀 c가 받는다.
   c는 ① 캡 여유·TPE로 받고 가장 싼 2라운드 1장을 돌려주거나 ② 비슷한 연봉의 선수 Y를 s에 보낸다. c가 손해면 b가 지명권(1라운드 1장까지)을 얹는다.
   흡수 팀 1곳 = 3팀, 2곳 = 4팀. 판매 팀은 2팀 거래보다 조금 더(MT_FRICTION) 남아야 다자 구성을 고르고, 흡수 팀은 연봉 덜기를 받는 팀(dumpTry)처럼
   손해만 아니면 받는다. 판매 시도 때마다 2팀 제안과 비교해 판매 팀에 더 남는 쪽을 고른다(bestDeal). 난수 없음(결정적). */
const MT_AI_ABS = 8;   /* 흡수 후보 수 */
/* 흡수 후보: ① 캡 여유·TPE로 그냥 받는 팀(대가로 가장 싼 2라운드 1장을 돌려줌) ② 비슷한 연봉의 선수 Y를 판매 팀 s에 보내며 받는 팀(Y는 s가 원하는 선수).
   판매 팀이 원치 않는 계약(aiVal(s) ≤ −2)도 다른 팀에겐 덜 나쁠 수 있다(리빌딩 팀이 싫어하는 베테랑을 우승 경쟁 팀은 쓴다) — 그 차이가 다자 거래의 이유다 */
/* 흡수 후보 팀마다 변하지 않는 것(돌려줄 2라운드 지명권·급여·내보낼 수 있는 선수)은 한 번의 탐색(bestMulti) 안에서 한 번만 계산한다 — 결과는 같고 속도만 다르다 */
function mtTeamInfo(c) { const key = 'TI' + c, M = MT_MEMO_CUR; if (M && M.has(key)) return M.get(key);
  const back = picksOf(c).filter(q => q.rd === 2 && !q.cur && !(typeof frzOf === 'function' && frzOf(q))).sort((x, y) => aiPickVal(c, x) - aiPickVal(c, y))[0];
  const ys = G.teams[c].filter(q => tradeSal(q) > 0 && !q.td && !q.tw && !(q.pro && q.pro.y === G.year) && !tradeBlockFA(q) && !(typeof wvTradeBlock === 'function' && wvTradeBlock(q)) && !(typeof trqOpen === 'function' && trqOpen(q)) && !isCore(c, q)).map(q => [q, tradeSal(q)]);
  const r = { back, pay: payroll(c), n: G.teams[c].length, tpe: tpeList(c), ys }; if (M) M.set(key, r); return r; }
function mtAbsCands(s, F, ex) { const M = MT_MEMO_CUR, key = M && 'AC' + s + '|' + F.map(p => p.id).join(',') + '|' + ex.slice().sort((a, b) => a - b).join(','); let r = M && M.get(key);
  if (!r) { r = mtAbsCands0(s, F, ex); if (M) M.set(key, r); } return r.map(a => Object.assign({}, a)); }   /* 같은 탐색 안에서 같은 질문이면 저장해 둔 답(호출하는 쪽이 K를 붙이므로 복사본) */
function mtAbsCands0(s, F, ex) { const sal = F.reduce((a, p) => a + tradeSal(p), 0), k = price(G.year), cap = capNow(), L = [], vF = c => F.reduce((a, p) => a + aiVal(c, p), 0);   /* 흡수 팀은 그 계약을 덜 나쁘게 보는 팀부터(팀 기조·연봉 여유에 따라 같은 계약도 값이 다르다) */
  for (let c = 0; c < 30; c++) { if (ex.includes(c) || c === G.user) continue; const I = mtTeamInfo(c);
    if (I.back && I.n + F.length <= 15 && (I.pay + sal <= cap + 1e-6 || I.tpe.some(x => x.left + .25 * k >= sal))) { L.push({ c, F, Y: null, back: I.back, sc: vF(c) }); continue; }
    if (I.n + F.length - 1 > 15) continue;
    const lo = (sal - .1 * k) / 1.25, hi = sal * 1.25 + .1 * k, ys = I.ys.filter(([q, v]) => v >= lo && v <= hi && aiVal(s, q) > 0); if (!ys.length) continue; const v0 = vF(c);
    const Y = ys.map(([q]) => [q, v0 - aiVal(c, q) + .5 * aiVal(s, q)]).sort((a, b) => b[1] - a[1])[0];
    L.push({ c, F, Y: Y[0], back: null, sc: Y[1] }); }
  return L.sort((a, b) => b.sc - a.sc).slice(0, MT_AI_ABS); }
function buildMulti(b, s, X, o = {}) {
  if (b === s || X.team !== s || b === G.user || s === G.user) return null;
  const unw = G.teams[b].filter(p => !isCore(b, p) && tradeSal(p) > 0 && aiVal(s, p) <= -2 && aiVal(s, p) >= -15 && !p.td && !(p.pro && p.pro.y === G.year) && !tradeBlockFA(p) && !(typeof wvTradeBlock === 'function' && wvTradeBlock(p)) && !(typeof trqOpen === 'function' && trqOpen(p))).sort((a, c) => aiVal(s, c) - aiVal(s, a));   /* 덜 나쁜 계약부터(아무도 원치 않는 큰 악성 계약은 흡수 팀도 못 받는다) */
  if (!unw.length) return null;
  const ok = (t, iP, oP, iK, oK, oo, fr = MT_FRICTION) => { const e = aiTradeEval(t, iP, oP, iK, oK, oo || {}); return { e, ok: e.ok && e.gain >= e.need + fr }; };
  const pool = G.teams[b].filter(p => !isCore(b, p) && !unw.includes(p) && aiVal(s, p) > 0 && !(typeof trqOpen === 'function' && trqOpen(p))).map(p => [p, aiVal(b, p)]).sort((a, c) => a[1] - c[1]);
  const xv = aiVal(b, X), r1Max = xv >= 30 ? (o.req && xv >= 60 ? 4 : 3) : xv >= 18 ? 2 : 1, bNeed = ((typeof plWinNow === 'function' ? plWinNow(b) : teamMode(b) === 'contend') ? .5 : 2) - (o.panic ? 3 : 0);   /* 흡수 팀·구매 팀은 2팀 거래와 같은 기준, 다자 구성을 짜는 판매 팀만 마찰분을 더 원한다 */
  const pickFree = q => !q.cur && !(typeof frzOf === 'function' && frzOf(q));
  /* 흡수 팀은 연봉 덜기 거래를 받는 팀(dumpTry)과 같은 기준: 손해만 아니면 받는다(재정 한도는 그대로) */
  const absOk = a => { const e = aiTradeEval(a.c, a.F, a.Y ? [a.Y] : [], a.K, a.back ? [a.back] : []); return e.gain >= 0 && !e.block; };
  // 흡수할 계약: 연봉 큰 순으로 1~2명. 2명이면 한 팀이 다 받거나(3팀) 두 팀이 나눠 받는다(4팀)
  for (const [nF, i0] of [[1, 0], [1, 1], [2, 0]]) { if (i0 + nF > unw.length) continue;
    const F = unw.slice(i0, i0 + nF), splits = nF === 2 ? [[F], [[F[0]], [F[1]]]] : [[F]];
    for (const parts of splits) {
      const G2 = [], toS = [], abs = [], usedK = []; let fail = false;
      for (const part of parts) { const cs = mtAbsCands(s, part, [s, b].concat(abs.map(a => a.c))); let done = false;
        for (const a of cs) { if (abs.some(z => z.c === a.c)) continue; a.K = [];
          const kp = picksOf(b).filter(q => pickFree(q) && !usedK.includes(q)).sort((x, y) => aiPickVal(b, x) - aiPickVal(b, y));
          /* 받는 지명권은 평가에 그대로 더해진다(aiTradeEval: 선수 몫 + 지명권 값의 합) → 지명권 없이 한 번 평가하고, 붙일 순서대로 더해 처음 0을 넘는 개수부터 실제 평가로 확인(같은 결과, 평가 횟수만 줄임) */
          const seq = []; for (let n = 0; n < 4; n++) { const q = kp.find(z => !seq.includes(z) && (z.rd === 2 || seq.filter(y => y.rd === 1).length < 1)); if (!q) break; seq.push(q); }
          const e0 = aiTradeEval(a.c, a.F, a.Y ? [a.Y] : [], [], a.back ? [a.back] : []); if (e0.block) continue;
          let n0 = 0, cum = e0.gain; while (n0 < seq.length && cum < -1e-9) cum += aiPickVal(a.c, seq[n0++]); if (cum < -1e-9) continue;
          a.K = seq.slice(0, n0); for (let n = n0; n <= seq.length; n++) { if (absOk(a)) { done = true; break; } if (n === seq.length) break; a.K.push(seq[n]); }
          if (done) { abs.push(a); usedK.push(...a.K); break; } }
        if (!done) { fail = true; break; } }
      if (fail) continue;
      const mv = () => { const L = [{ k: 'p', id: X.id, from: s, to: b }]; for (const p of G2) L.push({ k: 'p', id: p.id, from: b, to: s }); for (const q of toS) L.push({ k: 'k', id: q.id, from: b, to: s });
        for (const a of abs) { for (const p of a.F) L.push({ k: 'p', id: p.id, from: b, to: a.c }); for (const q of a.K) L.push({ k: 'k', id: q.id, from: b, to: a.c }); if (a.back) L.push({ k: 'k', id: a.back.id, from: a.c, to: b }); if (a.Y) L.push({ k: 'p', id: a.Y.id, from: a.c, to: s }); } return L; };
      const T = [s, b].concat(abs.map(a => a.c)), Ys = abs.filter(a => a.Y).map(a => a.Y);
      // 판매 팀: 흡수 팀 선수(Y)에 b의 지명권(1R 상한)·선수를 더해 만족할 때까지 — 구매 팀에 부담이 가장 적은 것부터
      const sOk = () => ok(s, G2.concat(Ys), [X], toS, [], { panic: o.panic, req: o.req }), bG = () => aiTradeEval(b, [X], G2.concat(...abs.map(a => a.F)), abs.filter(a => a.back).map(a => a.back), toS.concat(...abs.map(a => a.K))).gain;
      let se = sOk();
      for (let st = 0; st < 5 && !se.ok; st++) { let best = null;
        const tryAdd = (arr, x) => { arr.push(x); const e = sOk(), g = bG(); arr.pop(); if (g < bNeed) return; const sc = e.ok ? 1e3 + g : e.e.gain; if (!best || sc > best.sc) best = { arr, x, sc, e }; };
        if (toS.length < 3) for (const q of picksOf(b)) if (pickFree(q) && !usedK.includes(q) && !toS.includes(q) && (q.rd === 2 || toS.filter(z => z.rd === 1).length < r1Max)) tryAdd(toS, q);
        if (G2.length < 2) for (const [p] of pool) if (!G2.includes(p)) tryAdd(G2, p);
        if (!best || best.e.e.gain <= se.e.gain) break; best.arr.push(best.x); se = best.e; }
      if (!se.ok || bG() < bNeed) continue;
      const lg = mtLegal(T, mv()); if (!lg.ok) continue;
      return { multi: true, T, mv: mv(), b, s, X, sGain: se.e.gain, sSurplus: se.e.gain - se.e.need - MT_FRICTION, bGain: bG() };
    }
  }
  return null;
}
const MT_AI_BUY = 6;   /* 다자 구성을 따져 보는 구매 후보: 그 선수를 가장 높게 보는 팀 6곳 */
let MT_MEMO_CUR = null;
engCache('MT_MEMO_CUR', () => MT_MEMO_CUR, v => { MT_MEMO_CUR = v; });
function bestMulti(s, X, exclude = [], o = {}) { AIV_MEMO = MT_MEMO_CUR = new Map(); try { return bestMulti0(s, X, exclude, o); } finally { AIV_MEMO = MT_MEMO_CUR = null; } }
function bestMulti0(s, X, exclude = [], o = {}) { let best = null;
  const B = [...Array(30).keys()].filter(b => b !== s && !exclude.includes(b) && b !== G.user && !((typeof plRebuilding === 'function' ? plRebuilding(b) : teamMode(b) === 'rebuild') && X.age >= 27)).map(b => [b, aiVal(b, X)]).sort((a, c) => c[1] - a[1]).slice(0, MT_AI_BUY).map(x => x[0]);
  for (const b of B) {
    const m = buildMulti(b, s, X, o), sc = x => x.sSurplus + (o.pref && o.pref.includes(x.b) ? 2 : 0); if (m && (!best || sc(m) > sc(best))) best = m; }
  return best; }
/* 2팀 제안과 다자 제안 중 판매 팀에 더 남는 쪽(다자 쪽은 이미 마찰분 MT_FRICTION을 빼고 비교). 실제로도 다자 구조는 2팀으로 안 맞거나 덜 남을 때 짠다 */
function bestDeal(s, X, exclude = [], o = {}) { const two = bestBid(s, X, exclude, o), m = bestMulti(s, X, exclude, o); return m && (!two || m.sSurplus > two.sSurplus) ? m : two; }
const doDeal = (d, tag) => d.multi ? mtExec(d.T, d.mv, {}, tag) : doBid(d, tag);

// ═══ 트레이드 요청 (2026-12-13, 룰_트레이드FA [트레이드 요청]) ═══
/* 실제 공개 요청(2018~2025 보도 기준): 올스타급은 시즌당 약 1.6명 — Kawhi Leonard·Jimmy Butler(2018)·Anthony Davis·James Harden(2020·2023)·Ben Simmons·Kevin Durant·Kyrie Irving·
   Damian Lillard·Jimmy Butler(2025)·De'Aaron Fox 등. 약 70%가 오프시즌(드래프트 뒤~캠프 전), 나머지는 시즌 중 12월~마감 전. 거의 모두 1년 안에 트레이드됐고(대개 1~3개월, Davis·Simmons는 5~8개월),
   요청한 쪽 구단은 협상력을 잃어 시장가보다 덜 받는 경우가 많다. 그 아래 주전·로테이션 선수의 공개 요청은 시즌당 2명 남짓이고 남는 경우가 조금 더 많다.
   게임: 리그 추정 OVR 30위 안 = 스타, 31~150위 = 주전·로테이션. 계기는 공개 정보로만 정한다 — 팀 성적(지난 시즌 승률, 시즌 중엔 현재 승률)·리빌딩 기조·성격(충성도·승리욕·자존심)·기분·출전 시간. */
const TRQ_STAR = 30, TRQ_ROLE = 150, TRQ_OFF = { s: .08, r: .015 }, TRQ_REG = { s: .0015, r: .00035 }, TRQ_D0 = 15, TRQ_DISC = .9, TRQ_DISC_T = .1, TRQ_NEED = .5;
const trqList = () => G.treqs || (G.treqs = []);
const trqOf = p => p && p.treq != null && G.treqs ? G.treqs.find(q => q.id === p.treq && q.st === 'open') || null : null;
const trqOpen = p => !!trqOf(p);
const trqDisc = p => { const q = trqOf(p); return q ? TRQ_DISC - TRQ_DISC_T * clamp(trqDays(q) / 150, 0, 1) : 1; };   /* 원소속 구단 평가: 요청 직후 90% → 다섯 달 뒤 80%. 2026-12-15 75→50%에서 조정 — 실제 요청 스타 거래는 시장가에 가깝다(Davis 2019: 볼·잉그램·하트+1R 3장, George 2019: SGA·갈리나리+1R 5장, Durant 2023: 브리지스·존슨+1R 4장). 덜 받은 경우(Lillard 2023·Butler 2025·Irving 2023)는 나이·큰 계약·만료 계약 때문이고 그건 aiVal이 이미 반영한다. 협상력 하락은 요구치(TRQ_NEED)와 이 10~20% 할인으로 */
function trqRanks() { const A = []; for (let t = 0; t < 30; t++) for (const p of G.teams[t]) A.push(p); A.sort((a, b) => b.est - a.est); const r = {}; A.forEach((p, i) => { r[p.id] = i + 1; }); return r; }
function trqPct(t) { const S = G.S, rec = G.phase === 'reg' && S && S.day >= 10 ? S.rec[t] : null; return rec ? rec[0] / Math.max(1, rec[0] + rec[1]) : G.wins && G.wins[t] != null ? G.wins[t] / 82 : .5; }
function trqElig(t, p, rk) {
  if (!p || p.td || p.tw || p.rookie || isRight(p) || p.age < 23 || p.age > 34 || !(rk <= TRQ_ROLE)) return false;
  if (p.trY === G.year || p.fasY === G.year || (p.pro && p.pro.y === G.year) || p.smax === G.year || p.extY === G.year) return false;   /* 막 데려오거나 막 계약·연장한 선수는 요청하지 않는다 */
  if ((p.years || 0) < (G.phase === 'reg' ? 2 : 1)) return false;   /* 시즌 중 계약 마지막 해 선수는 요청 대신 FA로 떠난다 */
  return !trqOf(p) && !(G.treqs || []).some(q => q.pid === p.id && q.y >= G.year - 1);
}
function trqWeight(t, p, rk) {
  const pct = trqPct(t), tr = chTraits(p); let w = pct <= .35 ? 3 : pct <= .45 ? 2 : pct <= .55 ? 1 : pct <= .65 ? .5 : .25;
  const W = typeof faPref === 'function' ? faPref(p) : null;   /* 계약 성향(famkt.js): 우승을 중시하면 지는 팀에서, 역할을 중시하면 출전이 줄 때 더 요청한다 */
  w *= clamp(2.6 - 2.4 * tr.loyalty, .3, 2.4) * (.7 + .6 * tr.ego); if (pct < .45) w *= W ? clamp(1.1 * W.win / .2, .5, 2.2) : .6 + tr.winning;
  if (p.age >= 27 && (typeof plRebuilding === 'function' ? plRebuilding(t) : teamMode(t) === 'rebuild')) w *= 1.5;
  w *= p.age <= 26 ? .7 : p.age <= 31 ? 1 : .7;
  const m = p.mood == null ? 65 : p.mood; w *= m < 35 ? 2.5 : m < 50 ? 1.5 : m > 80 ? .5 : 1;
  if (rk > TRQ_STAR && p.mpg > 0 && p.mpg < 18) w *= 1.5 * (W ? clamp(W.role / .19, .5, 2) : 1);
  if (rk <= 5) w *= .5;   /* MVP급 상위 5명: 공개 요청은 드물다(Durant 2022 정도) */
  { const mv = aiVal(t, p, 'middle'); w *= mv < -15 ? .2 : mv < 0 ? .45 : mv > 70 ? .5 : 1; }   /* 시장가: 받아 줄 팀이 없을 큰 계약이나 막 뜨는 싼 계약 선수는 공개 요청이 드물다(실제 요청자는 대부분 트레이드 가치가 있는 선수) */
  return w;
}
function trqWhy(t, p, rk) { const pct = trqPct(t), m = p.mood == null ? 65 : p.mood;
  const W = typeof faPref === 'function' ? faPref(p) : null, low = rk > TRQ_STAR && p.mpg > 0 && p.mpg < 18;
  if (m < 45) return '구단과의 관계 악화'; if (low && (!W || pct > .45 || W.role >= W.win)) return '출전 시간 불만'; if (pct <= .45) return W && W.win >= .24 ? '우승할 수 있는 팀에서 뛰고 싶어 함' : '팀 성적·방향에 대한 불만'; return W && W.market >= .1 ? '더 큰 무대를 원함' : '새 환경을 원함'; }
function trqWant(t, p) {   /* 선호 행선지(보도): 전력 상위 팀 중 2곳 — 실제로는 원하는 곳으로 가지 못하는 경우도 많다 */
  const C = [...Array(30).keys()].filter(b => b !== t).sort((a, b) => ratingEst(b) - ratingEst(a)).slice(0, 10);
  const a = C[Math.floor(hrand('trqw', p.id, G.year, 1) * C.length)], R = C.filter(x => x !== a), b = R[Math.floor(hrand('trqw', p.id, G.year, 2) * R.length)]; return [a, b]; }
function trqMake(t, p, star, kind, why) {
  const L = trqList(), id = G.treqId = (G.treqId || 0) + 1, want = trqWant(t, p);
  L.push({ id, pid: p.id, n: p.name, t, y: G.year, ph: G.phase, day: G.S && G.phase === 'reg' ? G.S.day : null, d: dateStr(), star: !!star, kind: kind || 'off', why: why || trqWhy(t, p, star ? 1 : TRQ_STAR + 1), want, st: 'open' });
  p.treq = id; (p.flag = p.flag || []).includes('trade_req') || p.flag.push('trade_req');
  say(`[트레이드 요청] ${p.name}(${ABBR[t]}), 구단에 트레이드 공식 요청 — ${L[L.length - 1].why}. 선호 행선지로 ${want.map(b => ABBR[b]).join('·')}가 거론된다`, 'hot');
  if (typeof remember === 'function') remember('PL' + p.id, 'trade_req', `${ABBR[t]}에 공개적으로 트레이드를 요청함`);
  if (t === G.user) trqUserMsg(p, L[L.length - 1]);
  return L[L.length - 1];
}
function trqRoll(kind) {   /* kind: 'off' = 오프시즌 개장 때 한 번, 'reg' = 시즌 중 하루 단위(경기일 15~마감 5일 전) */
  if (!G.teams || G.over) return 0; const rk = trqRanks(), B = kind === 'off' ? TRQ_OFF : TRQ_REG, dd = kind === 'reg' && G.S ? G.S.day : 0; let n = 0;
  for (let t = 0; t < 30; t++) for (const p of G.teams[t].slice()) { const r = rk[p.id]; if (!trqElig(t, p, r)) continue;
    const star = r <= TRQ_STAR, pr = Math.min(.5, B[star ? 's' : 'r'] * trqWeight(t, p, r));
    if (hrand('trq', G.lseed || 0, G.year, kind, dd, p.id) < pr) { trqMake(t, p, star, kind); n++; } }
  return n;
}
function trqClose(q, st, to) { q.st = st; q.end = dateStr(); q.ey = G.year; if (to != null) q.to = to; const p = findPlayer(q.pid); if (p) { if (p.treq === q.id) p.treq = null; if (p.flag) p.flag = p.flag.filter(f => f !== 'trade_req'); } }
function trqMoved(p, from, to) { const q = trqOf(p); if (q && q.t === from) { trqClose(q, 'traded', to); if (from === G.user || to === G.user || q.star) say(`[트레이드 요청] ${p.name}, 요청 ${Math.max(1, Math.round(trqDays(q)))}일 만에 ${ABBR[to]}로 이적`, 'trade'); } }
function trqDays(q) { const a = q.y * 400 + (q.ph === 'reg' ? 120 + (q.day || 0) * 2 : q.ph === 'off' ? 0 : 60), ph = G.phase, b = G.year * 400 + (ph === 'reg' ? 120 + (G.S ? G.S.day : 0) * 2 : ph === 'po' ? 290 : ph === 'draft' ? 330 : ph === 'off' ? (G.t || 0) * 5 : ph === 'pre' ? 60 + (G.t || 0) : 0); return b - a; }   /* 대략 날짜 차(표시용) */
/* 매 진행: 요청 선수를 가진 AI 구단이 시장에 내놓는다. 오프시즌은 FA 개장 직후부터, 시즌 중은 마감 주간에 거의 다 정리된다 */
function trqTick() {
  if (!G.treqs || !G.treqs.length || G.over) return 0; const ph = G.phase, S = G.S; let n = 0;
  for (const q of G.treqs) { if (q.st !== 'open') continue; const p = findPlayer(q.pid);
    if (!p || p.team !== q.t) { trqClose(q, 'left'); continue; }
    if (q.t === G.user) { p.mood = Math.min(p.mood == null ? 45 : p.mood, 45); if (q.ans === 'shop' && trqCanTrade() && hrand('trqp', q.id, G.clock || 0) < .1) trqPropose(p, q); continue; }
    if (!trqCanTrade()) continue; const dl = ph === 'reg' && S && S.day >= DEADLINE_DAY - 4;
    const pr = dl ? 1 : ph === 'off' ? .6 : ph === 'pre' ? .25 : ph === 'reg' ? .08 : 0; if (hrand('trqt', q.id, G.clock || 0) >= pr) continue;
    const bid = bestDeal(q.t, p, [], { panic: dl, req: true, pref: q.want }); if (bid && doDeal(bid, 'treq').ok) n++; }
  return n;
}
function trqWaivers(s, k, excl) {   /* 방출 후보: 최저 연봉 2배 이하·계약 2년 이하·핵심 아님, 추정 OVR 낮은 순 */
  const mn = P.MINSAL * price(G.year) * 2, L = G.teams[s].filter(p => !excl.includes(p) && !p.td && !p.tw && !isCore(s, p) && p.sal <= mn && (p.years || 1) <= 2 && !(p.rookie && p.pick && p.pick <= 30)).sort((a, b) => a.est - b.est); return L.length >= k ? L.slice(0, k) : null; }
function trqCut(bid) { for (const id of bid.cut) { const p = findPlayer(id); if (p && p.team === bid.s) { cutPlayer(bid.s, p, { kind: 'cut' }); say(`[로스터] ${ABBR[bid.s]}, 트레이드로 자리 마련 — ${p.name} 방출`); } } assignRoles(bid.s); }
const trqCanTrade = () => (G.phase === 'reg' && G.S && !G.flags.deadlinePassed && G.S.day < DEADLINE_DAY) || G.phase === 'off' || G.phase === 'pre';
/* 새 리그 해의 프리시즌: 1년 넘게 풀리지 않은 요청은 철회(잔류). 우리 구단이 '추진하겠다'고 하고 못 보냈으면 약속 불이행 */
function trqExpire() {
  if (!G.treqs) return; for (const q of G.treqs) { if (q.st !== 'open' || q.y >= G.year) continue; const p = findPlayer(q.pid); trqClose(q, 'stay');
    if (!p) continue; say(`[트레이드 요청] ${p.name}(${ABBR[q.t]}), 1년 가까이 거래가 성사되지 않아 요청을 접고 잔류`, q.t === G.user ? 'hot' : 'news');
    if (q.t === G.user) { if (q.ans === 'shop') { p.mood = clamp((p.mood || 50) - 15, 0, 100); if (typeof remember === 'function') remember('PL' + p.id, 'promise_broken', '트레이드를 추진하겠다던 약속이 지켜지지 않음'); }
      else p.mood = clamp((p.mood || 50) + 5, 0, 100); } }
}
/* 우리 팀 시즌 마감: 승률 55% 이상이고 기분이 회복된(50 이상) 선수는 요청을 거둔다(실제로 팀이 반등하면 잔류하기도 한다) */
function trqSeasonEnd() { if (!G.treqs || G.user == null || !G.S) return; const [w, l] = G.S.rec[G.user], pct = w / Math.max(1, w + l);
  for (const q of G.treqs) { if (q.st !== 'open' || q.t !== G.user) continue; const p = findPlayer(q.pid); if (p && pct >= .55 && q.ans === 'keep' && hrand('trqk', q.id, G.year) < .5) { trqClose(q, 'stay'); p.mood = clamp((p.mood || 45) + 10, 0, 100); say(`[트레이드 요청] ${p.name}, 팀 반등에 요청 철회`, 'hot'); } } }
function trqUserMsg(p, q) {
  addMsg({ from: `${p.name} 측 에이전트`, type: 'treq', crit: true, title: `${p.name}, 트레이드 요청`, body: `${p.name}(${p.age}세, ${posP(p)})이(가) 공식적으로 트레이드를 요청했습니다. 이유: ${q.why}. 원하는 행선지로 ${q.want.map(b => teamName(b)).join('·')}를 꼽았습니다.\n\n요청이 풀릴 때까지 연장 협상에 응하지 않고, 기분이 낮게 유지됩니다. 1년 안에 거래가 없으면 요청을 접고 남습니다.\n\n1. 요청 수용: 시장에 내놓고 다른 구단 제안을 받습니다. 기분이 조금 나아지지만, 1년 안에 못 보내면 약속을 어긴 것이 됩니다.\n2. 잔류 설득: 기분과 팀 분위기가 떨어집니다. 팀이 반등하면 마음을 바꿀 수도 있습니다.`,
    opts: [{ k: 'shop', l: '요청 수용 — 트레이드 추진' }, { k: 'keep', l: '잔류 설득' }], def: 'shop', data: { pid: p.id, q: q.id } });
  if (typeof chemShock === 'function') chemShock(G.user, -2, `${p.name} 트레이드 요청 공개`);
}
function trqUserAns(m, key) { const q = (G.treqs || []).find(x => x.id === m.data.q), p = findPlayer(m.data.pid); if (!q || !p || q.st !== 'open') return; q.ans = key;
  if (key === 'shop') { p.mood = clamp((p.mood || 40) + 8, 0, 100); if (typeof remember === 'function') remember('PL' + p.id, 'trade_req', '구단이 트레이드 추진을 약속함'); }
  else { p.mood = clamp((p.mood || 40) - 10, 0, 100); if (typeof chemShock === 'function') chemShock(G.user, -3, `${p.name} 트레이드 요청 거절 뒤 라커룸 술렁`); G.metrics.media = clamp(G.metrics.media - 1, 0, 100); } }
function trqPropose(p, q) {   /* 시장에 내놓은 우리 선수: 다른 구단이 실제 패키지로 문의(요청 선수라 시장가보다 조금 낮게 부른다) */
  const best = [...Array(30).keys()].filter(b => b !== G.user && !(p.age >= 27 && (typeof plRebuilding === 'function' ? plRebuilding(b) : teamMode(b) === 'rebuild'))).map(b => buildBid(b, G.user, p, { toUser: true, req: true })).filter(Boolean).sort((a, b) => b.bGain - a.bGain)[0];
  if (!best || G.inbox.some(m => m.type === 'trade_prop' && m.st !== 'done' && m.data && (m.data.give || []).includes(p.id))) return;
  const desc = x => `${x.name} (${x.age}세, 추정 OVR ${ovrShow(x)}, ${fmt(x.sal)}×${x.years}년)`;
  addMsg({ from: `${teamName(best.b)} 단장`, type: 'trade_prop', title: `트레이드 제안: ${p.name} 영입 문의`, body: `트레이드를 요청한 ${p.name}에 대해 ${teamName(best.b)}이(가) 제안합니다.\n우리가 보낼 선수: ${desc(p)}\n우리가 받을 것: ${best.outs.map(desc).concat(best.ks.map(k => pickName(k))).join(', ') || '없음'}\n\n제안은 ${G.phase === 'reg' ? '5경기' : '당분간'} 유효합니다.`,
    opts: [{ k: 'talk', l: '협상하기 (대화)' }, { k: 'yes', l: '그대로 수락' }, { k: 'no', l: '거절' }], def: 'no', due: G.phase === 'reg' ? G.S.day + 5 : null, data: { give: [p.id], t: best.b, get: best.outs.map(x => x.id), gp: [], tp: best.ks.map(k => k.id) } });
}
if (typeof module !== 'undefined') module.exports = { aiTradeEval };
