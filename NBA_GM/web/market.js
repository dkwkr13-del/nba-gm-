// ═══ AI 트레이드 시장: 30구단이 같은 관측 기반 평가로 서로 거래하고, 사용자 협상과 경쟁한다 ═══
// 원칙: AI는 추정 OVR·나이·계약·공개 성적만 본다(aiVal/aiPickVal). 실제 OVR·잠재·다른 구단의 내부 평가를 읽지 않는다.
//       모든 거래는 tradeLegal(급여 매칭·로스터·에이프런·스텝이언)을 통과해야 체결된다.

// 계산 캐시 (같은 진행 단계 안에서 팀 기조·순번 전망 재계산 방지)
let MK_CACHE = { k: null, mode: {}, slot: {} };
function mkKey() { return `${G.year}|${G.phase}|${G.clock || 0}|${G.S ? G.S.day : ''}|${G.tradeLog ? G.tradeLog.length : 0}`; }
function mkCache() { const k = mkKey(); if (MK_CACHE.k !== k || MK_CACHE.g !== G) MK_CACHE = { k, g: G, mode: {}, slot: {} }; return MK_CACHE; }   /* g: 같은 날짜의 세이브를 다시 불러오면 키가 같아도 다른 게임 상태다(2026-12-12: 옛 상태 캐시가 남아 AI 방침·경기 결과가 달라졌다) */

// 한 팀 관점의 거래 평가 (숨은 값): in = 받는 것, out = 내주는 것
function aiTradeEval(t, inP, outP, inK, outK, o = {}) {
  const mo = o.mode, gm = gmOf(t), vP = inP.map(p => aiVal(t, p, mo)), vIn = vP.concat((inK || []).map(k => aiPickVal(t, k, mo))), vOut = outP.map(p => aiVal(t, p, mo)).concat((outK || []).map(k => aiPickVal(t, k, mo)));
  const fa = typeof aiFinAdj === 'function' ? aiFinAdj(t, inP, outP) : null, ch = typeof aiChemAdj === 'function' ? aiChemAdj(t, inP, outP) : null, nd = typeof aiNeedAdj === 'function' ? aiNeedAdj(t, inP, outP) : 0, gain = vIn.reduce((a, b) => a + b, 0) - vOut.reduce((a, b) => a + b, 0) + (fa ? fa.adj : 0) + (ch ? ch.adj : 0) + nd, core = outP.filter(p => isCore(t, p));
  const lite = inP.length + outP.length > 0 && inP.concat(outP).every(isRight);   /* 권리↔지명권만 오가는 소규모 거래: 기본 요구치 축소 */
  let need = ((lite ? .2 : 3) + (lite ? .02 : .05) * vIn.concat(vOut).reduce((a, b) => a + Math.abs(b), 0)) * (1 + gm.hard * .5) + core.reduce((a, p) => a + 8 + .25 * Math.abs(aiVal(t, p, mo)), 0);
  if (o.panic) need *= .6;   // 데드라인 직전 셀러 요구치 하락 (룰_트레이드FA: 데드라인 패닉)
  if (o.fair) need = Math.max(0, need * .35);   // 사용자에게 먼저 내는 제안: 시장가 기준 '약간 손해 없는' 수준 (사용자 내부 사정은 모름)
  return { gain, need, ok: gain >= need && !(fa && fa.block), core, bad: inP.filter((p, i) => vP[i] < -3), chem: ch && ch.note, chemAdj: ch ? ch.adj : 0, needAdj: nd };
}

// 구매 팀 b가 판매 팀 s의 선수 X를 사기 위한 제안 패키지 (선수 최대 3 + 지명권 최대 3)
function buildBid(b, s, X, o = {}) {
  if (b === s || X.team !== s) return null; const outs = [], ks = [];
  const pool = G.teams[b].filter(p => !isCore(b, p) && aiVal(s, p) > -5).map(p => [p, aiVal(b, p)]).sort((a, c) => a[1] - c[1]);
  const kpool = picksOf(b).map(k => [k, aiPickVal(b, k)]).sort((a, c) => a[1] - c[1]);
  const legal = () => tradeLegal(s, [X.id], b, outs.map(p => p.id), [], ks.map(k => k.id));
  const sEval = () => aiTradeEval(s, outs, [X], ks, [], o.toUser ? { mode: 'middle', fair: true } : { panic: o.panic });   // 사용자 팀은 AI가 내부 기조를 모르므로 중립 시장가로 본다
  // 1) 급여 매칭·로스터를 맞출 선수 (구매 팀이 덜 아끼는 순, 가능하면 연봉이 맞는 한 명)
  const needSal = (X.sal - .1 * price(G.year)) / 1.25, one = pool.find(([p]) => p.sal >= needSal && p.sal <= X.sal * 1.25 + 1); if (one) outs.push(one[0]);
  let lg = legal(), i = 0; while (!lg.ok && outs.length < 3 && i < pool.length) { if (!/급여 매칭|로스터|양쪽 모두/.test(lg.msg)) return null; const p = pool[i++][0]; if (outs.includes(p)) continue; outs.push(p); lg = legal(); }
  if (!lg.ok) return null;
  const trail = [{ o: outs.map(p => p.id), k: ks.map(k => k.id) }];   /* 협상 경과(aineg.js): 처음 안 → 추가 제시들 */
  // 2) 판매 팀이 만족할 때까지 지명권 → 추가 선수
  const bNeed = (typeof plWinNow === 'function' ? plWinNow(b) : teamMode(b) === 'contend') ? .5 - (o.panic ? 3 : 0) : 2 - (o.panic ? 3 : 0);   // 데드라인 바이어 오버페이 허용
  const bG = () => aiVal(b, X) - outs.reduce((a, p) => a + aiVal(b, p), 0) - ks.reduce((a, k) => a + aiPickVal(b, k), 0);
  // 부족분 채우기: 판매 팀이 만족하는 후보 중 구매 팀에 가장 싼 것, 없으면 판매 팀 평가를 가장 끌어올리는 것 (구매 한도 안에서)
  const xv = aiVal(b, X), r1Max = xv >= 30 ? 3 : xv >= 18 ? 2 : 1;   // 1라운드 지명권 수 상한: 대상 선수 가치에 비례 (조연급에 1R 여러 장 금지)
  let se = sEval();
  for (let step = 0; step < 4 && !se.ok; step++) {
    let best = null;
    const tryAdd = (arr, x, v) => { arr.push(x); const lg2 = legal(), e = lg2.ok && sEval(), g = lg2.ok && bG(); arr.pop();
      if (!lg2.ok || g < bNeed) return; const sc = e.ok ? 1e3 - v : e.gain; if (!best || sc > best.sc) best = { arr, x, sc, e }; };
    if (ks.length < 3) for (const [k, v] of kpool) if (!ks.includes(k) && (k.rd === 2 || ks.filter(q => q.rd === 1).length < r1Max)) tryAdd(ks, k, v);
    if (outs.length < 3) for (const [p, v] of pool) if (!outs.includes(p)) tryAdd(outs, p, v);
    if (!best || best.e.gain <= se.gain) break; best.arr.push(best.x); se = best.e; trail.push({ o: outs.map(p => p.id), k: ks.map(k => k.id) });
  }
  if (!se.ok) return null;
  const bGain = bG(); if (bGain < bNeed) return null;
  return { b, s, X, outs, ks, trail, sGain: se.gain, sSurplus: se.gain - se.need, bGain };
}
// 판매 팀 s의 선수 X에 대한 최고 제안 (exclude 팀 제외)
function bestBid(s, X, exclude = [], o = {}) {
  let best = null; for (let b = 0; b < 30; b++) { if (b === s || exclude.includes(b) || b === G.user) continue; if ((typeof plRebuilding === 'function' ? plRebuilding(b) : teamMode(b) === 'rebuild') && X.age >= 27) continue;
    const bid = buildBid(b, s, X, o); if (bid && (!best || bid.sSurplus > best.sSurplus)) best = bid; }
  return best;
}
// 원자적 체결 (어느 두 팀이든): s가 sendP·sendK를 b에 주고 recvP·recvK를 받는다
function execTradeAB(s, b, sendP, recvP, sendK, recvK, tag) {
  const lg = tradeLegal(s, sendP, b, recvP, sendK, recvK); if (!lg.ok) return lg;
  hcAfterTrade(s, lg.inUm, lg.outU, lg.pu, lg.gv); hcAfterTrade(b, lg.inAm, lg.inU, lg.pa, lg.gt);   /* 최저 연봉 예외 영입분은 하드캡 발동 조건에서 뺀다(매칭 연봉 기준) */   /* 캡 위에서 더 받은 팀 → 1차, 연봉을 묶어 받은 팀 → 2차 에이프런 하드캡 */
  for (const p of lg.gv) moveAsset(p, s, b);
  for (const p of lg.gt) moveAsset(p, b, s);
  for (const k of lg.kg) { k.own = b; k.note = (k.note ? k.note + ' · ' : '') + `${dateStr()} 트레이드로 ${ABBR[b]} 이동`; } for (const k of lg.kt) { k.own = s; k.note = (k.note ? k.note + ' · ' : '') + `${dateStr()} 트레이드로 ${ABBR[s]} 이동`; }
  if (typeof curPickPush === 'function') curPickPush();
  assignRoles(s); assignRoles(b);
  const a1 = lg.gv.map(p => p.name).concat(lg.kg.map(k => pickName(k, true))).join(', ') || '-', a2 = lg.gt.map(p => p.name).concat(lg.kt.map(k => pickName(k, true))).join(', ') || '-';
  if (tag !== 'draft') say(`트레이드: ${ABBR[s]} → ${ABBR[b]} ${a1} / ${ABBR[b]} → ${ABBR[s]} ${a2}`, 'trade');
  G.tradeLog = G.tradeLog || []; G.tradeLog.push({ d: dateStr(), y: G.year, a: s, b, give: a1.split(', '), get: a2.split(', '), ai: tag !== 'user', tag: tag || 'ai' });
  return Object.assign(lg, { ok: true, msg: '트레이드 성사' });
}
const doBid = (bid, tag) => execTradeAB(bid.s, bid.b, [bid.X.id], bid.outs.map(p => p.id), [], bid.ks.map(k => k.id), tag);

// 판매 후보: 리빌딩(또는 중위권) 팀의 26세 이상 주전급, 핵심 제외
function sellCands(s) { const m = teamMode(s); if (typeof plSells === 'function' ? !plSells(s) : m === 'contend') return [];
  return G.teams[s].filter(p => p.age >= ((typeof plRebuilding === 'function' ? plRebuilding(s) : m === 'rebuild') ? 26 : 29) && p.est >= 72 && !isCore(s, p) && p.smax == null && !(G.S && G.S.inj && G.S.inj[p.id] && G.S.inj[p.id].g > 10)).sort((a, b) => b.est - a.est).slice(0, 2); }
function aiTryTrade(panic, tag) {
  const sellers = [...Array(30).keys()].filter(t => t !== G.user && (typeof plSells === 'function' ? plSells(t) : teamMode(t) !== 'contend')); if (!sellers.length) return 0;
  const s = sellers[Math.floor(rnd() * sellers.length)];
  for (const X of sellCands(s)) { const bid = bestBid(s, X, [], { panic }); if (bid) { if (!panic && !tag && typeof negOpen === 'function' && AINEG_ON) { if (negOpen(bid)) return 1; continue; } const r = doBid(bid, tag || 'ai'); if (r.ok) return 1; } }
  return 0;
}
// 트레이드 데드라인: 리빌딩 팀들이 차례로 시장에 내놓고, 경쟁 팀들이 실제 패키지로 입찰 (최고 제안 채택)
function aiDeadline() {
  let n = 0; const sellers = [...Array(30).keys()].filter(t => t !== G.user && (typeof plRebuilding === 'function' ? plRebuilding(t) : teamMode(t) === 'rebuild')).sort(() => rnd() - .5).slice(0, 8);
  for (const s of sellers) for (const X of sellCands(s).slice(0, 1)) { const bid = bestBid(s, X, [], { panic: true }); if (bid && doBid(bid, 'deadline').ok) n++; }
  return n;
}
// 매 진행 단계: 시즌 중 가끔, 오프시즌엔 조금 더 자주 AI 간 거래 시도 + 사용자 협상의 경쟁 입찰 갱신
function aiMarketTick() {
  if (!G.picks || G.over) return;
  if (G.phase === 'reg' && !G.flags.deadlinePassed && G.S && G.S.day < DEADLINE_DAY && G.S.day > 5) { if (rnd() < .035) aiTryTrade(false); }
  else if (G.phase === 'off') { if (rnd() < .2) aiTryTrade(false); }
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
if (typeof module !== 'undefined') module.exports = { aiTradeEval };
