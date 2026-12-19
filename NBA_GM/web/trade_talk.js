// ═══ N4 2단계: 트레이드 협상실 — 상대 단장과의 다회차 대화 ═══
// talk.js의 대화 엔진(Conversation·Memory·결정적 난수 hrand)을 topic 'trade'로 확장한다.
// 원칙: 상대 내부 가치·최저 수락 조건·수락 가능성은 화면에 나오지 않는다(말·태도·실제 조건으로만 전달).
//       제안·역제안은 대화 객체 안에만 있고, '확정' 명령이 규정·로스터·상대 재평가를 다시 통과해야 실제 선수가 이동한다.

// ── 상대 단장(영구 인물: 'GM'+팀) ──
function gmOf(t) {
  ensureTalk(); const id = 'GM' + t; let q = G.people[id];
  if (!q) { const g = typeof carGen === 'function' ? carGen(t) : 0, r = k => hrand('gm', t, g ? k + '#' + g : k); q = G.people[id] = { id, kind: 'gm', team: t, name: `${teamName(t)} 단장`, tone: TONES[Math.floor(r('tone') * 4)], hard: .2 + r('hard') * .6, patience: r('pat'), honest: r('hon'), trust: 0, tension: 0 }; }
  return q;
}
// 팀 기조: 공개 성적·전력 추정으로 정함 (관측 가능한 정보만)
function teamMode(t) {
  const C = typeof mkCache === 'function' ? mkCache() : null; if (C && C.mode[t]) return C.mode[t]; const r = teamMode0(t); if (C) C.mode[t] = r; return r;
}
function teamMode0(t) {
  const S = G.S; if (G.phase === 'reg' && S && S.day >= 12) { const [w, l] = S.rec[t], pct = w / Math.max(1, w + l); if (pct >= .56 && !(pct < .66 && typeof glStarOut === 'function' && glStarOut(t))) return 'contend';   /* 에이스 장기 결장(공개 부상 정보)이면 우승 경쟁 기조를 접는다(aiplan.js) */ if (pct <= .42) return 'rebuild'; }
  const rk = typeof plRankOf === 'function' ? plRankOf(t) : [...Array(30).keys()].sort((a, b) => ratingEst(b) - ratingEst(a)).indexOf(t); return rk < 10 ? 'contend' : rk >= 20 ? 'rebuild' : 'middle';
}
const MODE_KO = { contend: '우승 경쟁', rebuild: '리빌딩', middle: '중위권 정비' };
// AI 단장의 선수 평가: 추정 OVR·나이·계약만 사용 (실제 OVR·잠재 접근 금지 — N11)
let AIV_MEMO = null;   /* 다자 구성 탐색(market.js bestMulti) 동안만 켜는 계산 캐시 — 그동안 게임 상태는 바뀌지 않는다 */
engCache('AIV_MEMO', () => AIV_MEMO, v => { AIV_MEMO = v; });
function aiVal(t, p, mo) { if (AIV_MEMO) { const k = t + '|' + p.id + '|' + (mo || ''); let v = AIV_MEMO.get(k); if (v === undefined) { v = aiVal0(t, p, mo); AIV_MEMO.set(k, v); } return v; } return aiVal0(t, p, mo); }
function aiVal0(t, p, mo) {
  if (isRight(p) && typeof stashVal === 'function') return stashVal(t, p, mo);   /* 해외 스태시 권리: 원 지명 순번 가치의 20~50% */
  const est = freshRight(p) && typeof aiView === 'function' ? aiView(t, p).est : p.est;   /* 드래프트 당일 방금 지명된 선수: 우리 스카우트 추정이 아니라 그 팀 자체 관측 */
  if (typeof AIPL_ON !== 'undefined' && AIPL_ON && typeof aiValPl === 'function') return aiValPl(t, p, est, mo);   /* 구단 계획·성장·부상 이력 반영(aiplan.js) */
  const base = tradeValue(Object.assign({}, p, { ovr: est, peak: est + Math.max(0, 24 - p.age) * 1.2, _vp: typeof valPremTeam === 'function' ? valPremTeam(t, p) : 0 }), G.year), m = mo || teamMode(t); let v = base;
  if (m === 'rebuild') { if (p.age <= 24) v += Math.max(0, base) * .25 + 2; if (p.age >= 30) v -= Math.max(0, base) * .4; }
  else if (m === 'contend') { if (est >= 74 && p.age >= 26) v += Math.max(0, base) * .2 + 1.5; if (p.age <= 22 && est < 70) v -= 1.5; }
  return v;
}
function isCore(t, p) { if (isRight(p)) return false; const ev = q => freshRight(q) && typeof aiView === 'function' ? aiView(t, q).est : q.est, top = G.teams[t].slice().sort((a, b) => ev(b) - ev(a)).slice(0, 2);   /* 방금 지명한 신인은 그 팀 자체 관측으로 비교(우리 스카우트 추정 아님) */ return top.includes(p) || (teamMode(t) === 'rebuild' && p.age <= 23 && p.est >= 74) || (typeof AIPL_ON !== 'undefined' && AIPL_ON && typeof plRebuilding === 'function' && plRebuilding(t) && p.age <= 23 && p.est >= 66 && aiView(t, p).ceil >= 82); }   /* 리빌딩·탱킹 팀은 자체 스카우팅이 천장 높게 보는 젊은 선수도 핵심으로 본다 */
const csOf = d => [Math.max(0, +(d && d.cs && d.cs[0]) || 0), Math.max(0, +(d && d.cs && d.cs[1]) || 0)];   /* [우리가 보내는 현금, 받는 현금] ($M, 룰_트레이드FA §78-E) */
const prOf = d => { const o = {}; for (const id of (d && d.gp) || []) if (d.pr && d.pr[id]) o[id] = { n: +d.pr[id].n, fb: d.pr[id].fb }; return o; };   /* 우리가 보내는 지명권에 붙인 보호 조건(아래 protErr) */
const DC = d => ({ give: (d.give || []).slice(), get: (d.get || []).slice(), gp: (d.gp || []).slice(), tp: (d.tp || []).slice(), cs: csOf(d), pr: prOf(d), sw: (d.sw || []).map(x => ({ y: x.y, dir: x.dir })), swT: d.swT });   /* sw: 1R 스왑 권리(swap.js) — dir 'get' 우리가 받음 · 'give' 우리가 줌 */
const dealHas = (d, s) => (s === 'give' ? d.give.length + (d.gp || []).length + (csOf(d)[0] > 0) : d.get.length + (d.tp || []).length + (csOf(d)[1] > 0)) + (d.sw || []).filter(x => x.dir === s).length;
const dealSig = d => d ? [d.give, d.get, d.gp || [], d.tp || []].map(a => a.map(String).sort().join(',')).join('|') + '|' + csOf(d).map(x => x.toFixed(3)).join(',') + (Object.keys(prOf(d)).length ? '|' + Object.entries(prOf(d)).sort().map(([k, v]) => k + v.n + v.fb).join(',') : '') + ((d.sw || []).length ? '|sw' + d.sw.map(x => x.y + x.dir).sort().join(',') : '') : '';
const sideStr = (d, s) => [...(s === 'give' ? d.give : d.get).map(id => { const p = findPlayer(id); return p ? p.name : '?'; }), ...((s === 'give' ? d.gp : d.tp) || []).map(id => pickName(id, true) + (s === 'give' ? protTxt(prOf(d)[id]) : '')), ...(csOf(d)[s === 'give' ? 0 : 1] > 0 ? ['현금 ' + fmtC(csOf(d)[s === 'give' ? 0 : 1])] : []), ...(typeof swName === 'function' ? (d.sw || []).filter(x => x.dir === s).map(x => swName(x, me(), d.swT)) : [])].join(', ') || '없음';
const legalD = (d, T) => { const pr = prOf(d); for (const id in pr) { const e = protErr(me(), pickById(id), pr[id], d.gp); if (e) return { ok: false, msg: e }; } if ((d.sw || []).length && typeof swErr === 'function') { const e = swErr(me(), T, d.sw); if (e) return { ok: false, msg: e }; } return tradeLegal(me(), d.give, T, d.get, d.gp || [], d.tp || [], csOf(d)); };
function fixC(c) { for (const k of ['deal', 'offer', 'last', 'tent']) if (c[k]) { c[k].gp = c[k].gp || []; c[k].tp = c[k].tp || []; c[k].cs = csOf(c[k]); } }
const namesOf = ids => ids.map(id => { const p = findPlayer(id); return p ? p.name : '?'; }).join(', ') || '없음';

// 규정만 검사 (상대 의사와 무관): 마감·소속·로스터 12~15·급여 매칭·2차 에이프런
// 드래프트 당일: 방금 지명한 선수는 아직 계약 전 '지명 권리'라 급여 매칭에서 0으로 본다(드래프트_드래프트데이 2-2 '드래프트 당일 예외').
// 로스터는 오프시즌 한도(21명)까지 허용하고, 이미 넘은 팀도 인원이 늘지 않는 거래는 할 수 있다.
const DRAFT_ROSTER_MAX = 21;
const freshRight = p => !!p && G.phase === 'draft' && !!p.drafted && p.draftYear === G.year && !!G.draft && !G.draft.done;
const tradeSal = p => freshRight(p) || isRight(p) ? 0 : p.sal;
/* 받는 쪽 매칭 연봉: 최저 연봉 예외로 받을 수 있는 계약(engine.js minExcOk — 2년 이하 최저 연봉)은 $0. 보내는 쪽은 그대로 센다. 하드캡·페이롤에는 그대로 들어간다 */
const tradeInSal = p => typeof minExcOk === 'function' && minExcOk(p) ? 0 : tradeSal(p) + (typeof kickNow === 'function' && !isRight(p) ? kickNow(p) : 0);   /* 트레이드 키커: 받는 팀 매칭엔 키커를 더한 연봉(cdetail.js) */
/* 해외 스태시 드래프트 권리(stash.js): 로스터 밖(p.team=null, p.stashOf=보유 팀) 자산. 급여 0·로스터 인원 미포함으로 거래된다(드래프트_드래프트데이 2-3 '권리 트레이드 가능'). */
/* FA 계약 뒤 트레이드 제한(룰_트레이드FA §78-F): 오프시즌에 FA로 계약한 선수는 12월 15일(계약 3개월 뒤가 더 늦으면 그날)까지 트레이드할 수 없다.
   게임은 오프시즌·프리시즌 계약(p.fasY = 이번 시즌)을 12월 15일까지 막는다. 시즌 중 계약(p.pro)은 따로(10일 계약 불가 등) */
const dec15Day = () => { const y0 = 2026 + G.year; for (let d = 0; d < 82; d++) { const [y, m, dd] = dayDate(y0, d); if (y > y0 || (m === 12 && dd >= 15)) return d; } return 82; };
function tradeBlockFA(p) { return !!tradeBlockWhy(p); }
/* 계약 뒤 트레이드 제한(2026-12-15, Hoops Rumors 2025-26 '특별 트레이드 가능일'·'1월 15일까지 못 하는 선수'):
   · FA 계약(재계약 포함): 3개월 뒤 또는 12월 15일 중 늦은 날. 게임의 오프시즌 계약은 모두 12월 15일 전에 3개월이 지나므로 12월 15일.
   · 재계약 중 20% 넘게 오르고 최저 연봉보다 크며 캡 위에서 버드·얼리 버드로 맺은 계약: 1월 15일.
   · 연장 뒤 트레이드 한도(첫해 인상 20% 초과·이후 해마다 5% 초과·4년 초과)를 넘는 베테랑 연장: 6개월. 슈퍼맥스 연장: 1년.
   날짜는 게임 달력(dOrd, cba.js) 기준. 예전엔 재계약·연장은 제한이 없었고, AI 첫 FA 물결(offseasonRest)은 지난 시즌 연도로 표시돼 바로 트레이드됐다 */
const ordYMD = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5;
function tradeBlockWhy(p) {
  if (!p || typeof dOrd !== 'function') return null; const now = dOrd(), y0 = 2026 + G.year, D15 = ordYMD(y0, 12, 15), J15 = ordYMD(y0 + 1, 1, 15);
  if (p.fasY === G.year && !(p.pro && p.pro.y === G.year) && now < D15) return `${p.name}은(는) 이번 오프시즌 FA 계약 선수라 12월 15일까지 트레이드할 수 없습니다.`;
  if (p.rsY === G.year && now < (p.rsJ ? J15 : D15)) return `${p.name}은(는) 이번 오프시즌 재계약 선수라 ${p.rsJ ? '1월 15일(20% 넘게 오른 버드 권리 재계약)' : '12월 15일'}까지 트레이드할 수 없습니다.`;
  if (p.extD != null && p.extX && now < p.extD + 183) return `${p.name}은(는) 연장 계약(인상 폭·기간이 연장 뒤 트레이드 한도를 넘음) 뒤 6개월 동안 트레이드할 수 없습니다.`;
  if (p.smaxD != null && now < p.smaxD + 365) return `${p.name}은(는) 슈퍼맥스 연장 뒤 1년 동안 트레이드할 수 없습니다.`;
  return typeof tradeBanX === 'function' ? tradeBanX(p) : null;   /* 시즌 중 FA 3개월·신인 30일(cbax.js) */
}
/* 연봉 합산 제한(2개월): 트레이드로 데려온 선수는 두 달 동안 다른 선수 연봉과 합쳐 매칭에 쓸 수 없다(캡 공간으로 받은 선수는 예외). 거래 뒤 캡 아래면 매칭이 필요 없으므로 해당 없음 */
function aggErr(oP, pay) {
  if (typeof dOrd !== 'function' || pay <= capNow() + 1e-6) return null; const S = oP.filter(p => p && tradeSal(p) > 0); if (S.length < 2) return null; const now = dOrd();
  const r = S.find(p => p.trD != null && !p.trRm && now - p.trD < 60); return r ? `${r.name}은(는) 트레이드로 데려온 지 두 달이 안 돼 다른 선수 연봉과 합쳐 보낼 수 없습니다.` : null;
}
const isRight = p => !!p && p.stashOf != null && p.team == null;
const ownerOf = p => p ? (p.stashOf != null ? p.stashOf : p.team) : null;
function moveAsset(p, from, to, room) {
  if (isRight(p)) { p.stashOf = to; if (p.stash) (p.stash.tr = p.stash.tr || []).push({ d: dateStr(), y: G.year, from, to }); return; }
  if (typeof kickPay === 'function') kickPay(p, from, to);   /* 트레이드 키커 지급·연봉표 반영(cdetail.js) */
  G.teams[from].splice(G.teams[from].indexOf(p), 1); p.team = to; G.teams[to].push(p); p.mpgTarget = null; delete p.ntc; p.trY = G.year; if (typeof dOrd === 'function') { p.trD = dOrd(); p.trRm = !!room; } if (typeof rqMark === 'function') rqMark(p, from);   /* 재영입 금지(cbax.js) */   /* trD·trRm: 합산 제한(aggErr) */
  if (G.S && typeof glaBack === 'function') glaBack(G.S, p);   /* G리그 파견 중 트레이드되면 파견 끝(새 팀이 다시 정한다) */
  if (typeof trqMoved === 'function') trqMoved(p, from, to);   /* 트레이드 요청 선수: 이적으로 요청 종료(market.js) */
}
function tradeLegal(uT, give, aT, get, gp = [], tp = [], cs = [0, 0]) {   /* cs = [uT가 보내는 현금, aT가 보내는 현금]($M) */
  if ((typeof lbLocked === 'function' && lbLocked())) return lbBlock();
  if (G.phase === 'reg' && G.flags.deadlinePassed) return { ok: false, msg: '트레이드 마감이 지났습니다.' }; if (G.phase === 'po' || (G.phase === 'draft' && (!G.draft || G.draft.done))) return { ok: false, msg: '지금은 트레이드할 수 없습니다.' };
  const gv = give.map(findPlayer), gt = get.map(findPlayer), kg = gp.map(pickById), kt = tp.map(pickById), cU = Math.max(0, +(cs && cs[0]) || 0), cA = Math.max(0, +(cs && cs[1]) || 0); if (!gv.length && !gt.length && !kg.length && !kt.length && !cU && !cA) return { ok: false, msg: '거래 대상이 없습니다.' };
  if (!(gv.length + kg.length + (cU > 0)) || !(gt.length + kt.length + (cA > 0))) return { ok: false, msg: '양쪽 모두 선수·지명권·현금 중 하나 이상을 내놓아야 합니다.' };
  if (kg.some(k => !k || k.own !== uT)) return { ok: false, msg: '보내는 지명권 중 우리 소유가 아닌 것이 있습니다.' }; if (kt.some(k => !k || k.own !== aT)) return { ok: false, msg: `받는 지명권 중 ${ABBR[aT]} 소유가 아닌 것이 있습니다.` };
  if (gv.some(p => !p || ownerOf(p) !== uT)) return { ok: false, msg: '보내는 선수 중 우리 팀 소속(또는 보유 권리)이 아닌 선수가 있습니다.' }; if (gt.some(p => !p || ownerOf(p) !== aT)) return { ok: false, msg: `받는 선수 중 ${ABBR[aT]} 소속이 아닌 선수가 있습니다.` };
  if (typeof smaxConsent === 'function') { const sm = gv.find(p => p && p.smax != null && !smaxConsent(p, aT)) || gt.find(p => p && p.smax != null && !smaxConsent(p, uT)); if (sm) return { ok: false, msg: `${sm.name}은(는) 슈퍼맥스 계약 선수라 트레이드에 본인 동의가 필요한데, 이 행선지는 거부했습니다.` }; }
  if (typeof ntcConsent === 'function') { const nt = gv.find(p => p && p.ntc && !ntcConsent(p, aT)) || gt.find(p => p && p.ntc && !ntcConsent(p, uT)); if (nt) return { ok: false, msg: `${nt.name}은(는) 트레이드 거부권이 있어 본인 동의가 필요한데, 이 행선지는 거부했습니다.` }; }   /* 룰_트레이드FA §67-N: 거부권 선수는 행선지마다 동의 · 동의하고 옮기면 거부권은 사라진다 */
  { const tdp = gv.concat(gt).find(p => p && p.td); if (tdp) return { ok: false, msg: `${tdp.name}은(는) 10일 계약 선수라 트레이드할 수 없습니다.` }; }
  { const wb = typeof wvTradeBlock === 'function' && gv.concat(gt).find(wvTradeBlock); if (wb) return { ok: false, msg: `${wb.name}은(는) 웨이버 클레임으로 데려온 선수라 30일 동안 트레이드할 수 없습니다.` }; }   /* cdetail.js */
  { const fb = gv.concat(gt).find(tradeBlockFA); if (fb) return { ok: false, msg: tradeBlockWhy(fb) }; }
  if (typeof rqBan === 'function') { const r1 = gv.find(p => rqBan(p, aT)), r2 = gt.find(p => rqBan(p, uT)); if (r1 || r2) return { ok: false, msg: rqWhy(r1 || r2, r1 ? aT : uT) }; }   /* 같은 시즌 재영입 금지 */   /* 시즌 중 FA 영입 뒤 트레이드 제한 — 1월 이후 10일 계약은 마감 전에 풀리지 않는다 */
  const rc = a => a.filter(p => !isRight(p)).length, nU = G.teams[uT].length - rc(gv) + rc(gt), nA = G.teams[aT].length - rc(gt) + rc(gv), RMAX = G.phase === 'draft' ? DRAFT_ROSTER_MAX : 15; if ((nU > RMAX && (G.phase !== 'draft' || nU > G.teams[uT].length)) || (nA > RMAX && (G.phase !== 'draft' || nA > G.teams[aT].length))) return { ok: false, msg: `로스터 ${RMAX}명 초과 (우리 ${nU}명 / ${ABBR[aT]} ${nA}명)` }; if (G.phase === 'reg' && (nU < 12 || nA < 12)) return { ok: false, msg: `로스터 최소 12명 미달 (우리 ${nU}명 / ${ABBR[aT]} ${nA}명)` };
  let tpeU = null, tpeA = null; const cap = capNow(), ap2 = P.AP2 * price(G.year), pu = payrollAfter(uT, gv, gt), pa = payrollAfter(aT, gt, gv), inU = gt.reduce((a, p) => a + tradeSal(p), 0), outU = gv.reduce((a, p) => a + tradeSal(p), 0), inUm = gt.reduce((a, p) => a + tradeInSal(p), 0), inAm = gv.reduce((a, p) => a + tradeInSal(p), 0);
  { const nO = L => L.filter(p => tradeSal(p) > 0).length, mx = L => L.reduce((a, p) => Math.max(a, tradeSal(p)), 0), mU = tradeMatchErr(uT, inUm, outU, nO(gv), pu, mx(gv), inU), mA = tradeMatchErr(aT, inAm, inU, nO(gt), pa, mx(gt), outU);   /* 룰_트레이드FA §5 매칭 밴드(거래 뒤 연봉 기준·에이프런별·하드캡) */
    /* TPE(cba.js): 매칭에 걸린 쪽이 받는 연봉 전부를 TPE 하나로 흡수할 수 있으면 통과 — 하드캡은 그대로 */
    const hcOk = (t, pay, inAll, out) => !(pay > hcLine(t) + 1e-6 && inAll > out + 1e-6), tU = mU && typeof tpeFor === 'function' && hcOk(uT, pu, inU, outU) ? tpeFor(uT, inUm, pu) || (typeof dpeFor === 'function' ? dpeFor(uT, gt, inUm) : null) : null, tA = mA && typeof tpeFor === 'function' && hcOk(aT, pa, outU, inU) ? tpeFor(aT, inAm, pa) || (typeof dpeFor === 'function' ? dpeFor(aT, gv, inAm) : null) : null;   /* DPE: 마지막 해 선수 한 명(cbax.js) */
    if (mU && !tU) return { ok: false, msg: `급여 매칭 위반${uT === me() ? '(우리 팀)' : ''}: ${mU}` }; if (mA && !tA) return { ok: false, msg: `급여 매칭 위반: ${mA}` }; tpeU = tU ? tU.id : null; tpeA = tA ? tA.id : null;
    { const ag = (!tU && aggErr(gv, pu)) || (!tA && aggErr(gt, pa)); if (ag) return { ok: false, msg: ag }; } }
  if (cU > 0 || cA > 0) { const e = 1e-6;   /* 룰_트레이드FA §현금: 리그 해마다 보내기·받기 한도 따로, 2차 에이프런 위 팀은 보낼 수 없음 */
    if (cU > 0 && pu > ap2 + e) return { ok: false, msg: `${ABBR[uT]}은(는) 거래 뒤 2차 에이프런 위라 현금을 보낼 수 없습니다.` }; if (cA > 0 && pa > ap2 + e) return { ok: false, msg: `${ABBR[aT]}은(는) 거래 뒤 2차 에이프런 위라 현금을 보낼 수 없습니다.` };
    if (cU > cashRoom(uT, 's') + e || cA > cashRoom(aT, 's') + e) return { ok: false, msg: `현금 보내기 한도 초과(이번 리그 해 남은 한도 ${ABBR[uT]} ${fmt(cashRoom(uT, 's'))} / ${ABBR[aT]} ${fmt(cashRoom(aT, 's'))})` };
    if (cU > cashRoom(aT, 'r') + e || cA > cashRoom(uT, 'r') + e) return { ok: false, msg: `현금 받기 한도 초과(이번 리그 해 남은 한도 ${ABBR[uT]} ${fmt(cashRoom(uT, 'r'))} / ${ABBR[aT]} ${fmt(cashRoom(aT, 'r'))})` }; }
  { const fz = kg.concat(kt).find(k => typeof frzOf === 'function' && frzOf(k)); if (fz) return { ok: false, msg: `${pickName(fz)}은(는) 2차 에이프런 동결 픽이라 트레이드할 수 없습니다.` }; }
  if (kg.length || kt.length) { const after = G.picks.map(k => kg.includes(k) ? Object.assign({}, k, { own: aT }) : kt.includes(k) ? Object.assign({}, k, { own: uT }) : k);
    for (const t of [uT, aT]) { const b = stepienGaps(t, G.picks), a = stepienGaps(t, after).filter(y => !b.includes(y)); if (a.length) return { ok: false, msg: `스텝이언 룰 위반(${ABBR[t]}): ${a[0]}·${a[0] + 1} 두 해 연속 1라운드 지명권이 없어집니다.` }; } }
  if (typeof ownerGate === 'function' && (uT === me() || aT === me())) { const og = ownerGate(uT === me() ? pu - payroll(uT) : pa - payroll(aT)); if (!og.ok) return og; }
  return { ok: true, gv, gt, kg, kt, pu, pa, nU, nA, inU, outU, inUm, inAm, cU, cA, tpeU, tpeA };
}
// 상대 단장의 내부 평가 (숨은 값 — 화면 노출 금지)
function tradeView(c, deal) {
  const gm = G.people[c.who], e = withProt(prOf(deal), () => aiTradeEval(c.team, deal.give.map(findPlayer), deal.get.map(findPlayer), deal.gp || [], deal.tp || [])), rv = c.hid.rival;   /* 보호 조건이 붙은 픽은 그 조건으로 가치 평가 */
  { const cs = csOf(deal); e.gain += CASH_V * (cs[0] - cs[1]) / price(G.year); }
  if ((deal.sw || []).length && typeof swGain === 'function') e.gain += swGain(c.team, deal, me());   /* 1R 스왑 권리(swap.js) */   /* 현금: 받는 돈은 +, 내는 돈은 − (연봉 부담과 같은 비율, market.js 연봉 덜기와 같음) */
  let need = e.need + memOf(gm.id, 'trade_lowball').length * 1.5 - (c.hid.bonus || 0); if (rv) need = Math.max(need, rv.gain + .5);   // 다른 구단의 실제 제안보다 나아야 함
  const own = c.hid.own && c.hid.own === dealSig(deal); return Object.assign(e, { need, ok: own || e.gain >= need });
}

// ── 대화 생성 ──
function newTradeConv(t, give, get, msgId, theirs, gp = [], tp = [], cs = [0, 0]) {
  ensureTalk(); const gm = gmOf(t), deal = DC({ give, get, gp, tp, cs });
  const done = memOf(gm.id, 'trade_done').length, low = memOf(gm.id, 'trade_lowball').length, walked = memOf(gm.id, 'trade_walked').length;
  const c = { id: ++G.cid, topic: 'trade', team: t, pid: null, who: gm.id, pl: gm.id, msg: msgId || null, st: 'open', round: 0, pat: Math.max(1, 2 + Math.round(gm.patience * 3) + done - low - walked), turns: [], deal, offer: null, rev: 0, last: null, tent: null, flags: {}, d0: dateStr(), dm: 0, exp: (G.clock || 0) + 10, clock0: G.clock || 0, hid: { own: theirs ? dealSig(deal) : null, bonus: 0 }, seen: {} };
  if (G.phase === 'draft') c.pat = Math.min(c.pat, 2);   // 드래프트 당일 협상은 최대 2라운드 (룰_트레이드FA)
  if (!theirs && typeof rivalFor === 'function') c.hid.rival = rivalFor(c);
  const mode = teamMode(t), L = [];
  L.push({ '직설적': '바로 본론으로 가죠.', '차분한': '연락 주셔서 반갑습니다.', '감정적': '마침 이야기하고 싶던 참이었습니다.', '유머러스': '단장끼리 전화하면 꼭 무슨 일이 생기더군요.' }[gm.tone]);
  if (done) L.push('지난번 거래는 서로 괜찮았죠.'); if (low) L.push('다만 지난번처럼 무리한 제안이면 곤란합니다.'); if (walked) L.push('지난번 대화가 그렇게 끝나서 조금 조심스럽네요.');
  if (theirs) L.push(`제안서 보셨을 겁니다. ${sideStr(deal, 'get')}을(를) 보내고 ${sideStr(deal, 'give')}을(를) 받는 안입니다. 우리 쪽에선 합리적이라고 봅니다.`);
  else if (deal.get.length) { const tg = findPlayer(deal.get[0]); L.push(isCore(t, tg) ? `${tg.name}에게 관심 있다는 얘기는 들었습니다. 그런데 지금 굳이 그 선수를 보낼 이유가 있을까요?` : `${tg.name} 건이군요. 들어는 보겠습니다.`); }
  else if (deal.tp.length) L.push(`${pickName(deal.tp[0], true)} 이야기군요. 지명권은 우리 미래라 쉽게 내주진 않습니다.`);
  else L.push('어떤 그림을 생각하고 계신가요?');
  L.push(`우리는 지금 ${typeof glStance === 'function' && glStance(t) ? glStance(t).dir : MODE_KO[mode]} 쪽으로 가고 있습니다.`);
  if (typeof AIPL_ON !== 'undefined' && AIPL_ON && typeof aiPlan === 'function' && PL_SAY[aiPlan(t)]) L.push(PL_SAY[aiPlan(t)]);
  say1(c, 'them', L.join(' ')); G.convs.push(c); return c;
}
function openTradeTalk(t, give, get, gp = [], tp = [], cs = [0, 0], pr = {}, sw = []) {   // 트레이드 화면에서 협상 시작/재개
  ensureTalk(); const old = G.convs.find(c => c.topic === 'trade' && c.team === t && c.st !== 'closed'), nd = DC({ give, get, gp, tp, cs, pr, sw, swT: t });
  if (old) { fixC(old); if ((give.length || get.length || gp.length || tp.length || csOf(nd)[0] > 0 || csOf(nd)[1] > 0 || sw.length) && dealSig(nd) !== dealSig(old.deal)) { old.deal = nd; if (old.st === 'tentative') { old.st = 'open'; old.tent = null; say1(old, 'sys', '조건을 고쳐서 합의 직전 상태가 풀렸습니다. 새 조건은 다시 제안해야 합니다.'); } } return old; }
  if (G.phase === 'reg' && G.flags.deadlinePassed) return null; if (G.phase === 'po' || (G.phase === 'draft' && (!G.draft || G.draft.done))) return null;
  const c = newTradeConv(t, give, get, null, false, gp, tp, cs); if (c && sw.length) { c.deal.sw = nd.sw; c.deal.swT = t; } if (c && Object.keys(prOf(nd)).length) { c.deal.pr = prOf(nd); if (c.hid.rival && typeof rivalFor === 'function') c.hid.rival = rivalFor(c); } return c;
}

// ── 가능한 행동 ──
function tradeActions(c) {
  fixC(c); const A = [], d = c.deal, has = dealHas(d, 'give') && dealHas(d, 'get');
  if (has && (!c.offer || dealSig(c.offer) !== dealSig(d))) A.push({ k: 'offer', l: `현재 조건으로 제안 (${sideStr(d, 'give')} ↔ ${sideStr(d, 'get')})` });
  if (c.last && dealSig(c.last) !== dealSig(d)) A.push({ k: 'take', l: '상대가 말한 조건으로 고쳐 제안' });
  A.push({ k: 'edit', l: '조건 수정 (트레이드 화면)' });
  if ((d.get.length || d.tp.length) && !c.flags.avail) A.push({ k: 'avail', l: d.get.length ? '그 선수를 내줄 생각이 있나?' : '그 지명권을 내줄 생각이 있나?' });
  if (!c.flags.want) A.push({ k: 'want', l: '우리 쪽 무엇(선수·지명권)에 관심이 있나?' });
  if (c.flags.want && (c.hid.want || c.hid.wantPick) && !c.flags.whyw) A.push({ k: 'whyw', l: c.hid.wantPick ? '그 지명권을 왜 원하나?' : '그 선수를 왜 원하나?' });
  if (c.offer && !c.flags.market && d.give.length) A.push({ k: 'market', l: '다른 팀도 관심을 보이고 있다' });
  if (c.offer) A.push({ k: 'final', l: '이게 최종 제안이다' });
  A.push({ k: 'end', l: '협상을 접는다' });
  return A;
}
// ── 자연어: 선수 이름 + 동사 ──
function tradeIntent(c, t) {
  fixC(c); const pm = t.match(/(20\d\d)\s*(?:년)?\s*(?:드래프트)?\s*([12])\s*(?:라운드|R|r)/);
  if (pm) { const y = +pm[1], rd = +pm[2], del = /빼|제외|말고|없이/.test(t), ours = /우리|저희|내 |제 /.test(t), theirs = /그쪽|너희|상대|귀 ?팀|당신|그 ?팀/.test(t);
    const fit = k => k.y === y && k.rd === rd, mk = del ? c.deal.gp.map(pickById).filter(k => k && fit(k)) : picksOf(me()).filter(k => fit(k) && !c.deal.gp.includes(k.id)), tk = del ? c.deal.tp.map(pickById).filter(k => k && fit(k)) : picksOf(c.team).filter(k => fit(k) && !c.deal.tp.includes(k.id));
    const side = theirs ? 'tp' : ours ? 'gp' : (mk.length ? 'gp' : 'tp'), k = (side === 'gp' ? mk : tk).sort((a, b) => (a.orig === a.own ? 0 : 1) - (b.orig === b.own ? 0 : 1))[0];
    if (k) return { k: 'modp', op: del ? 'del' : 'add', id: k.id, side }; return { k: 'nopick', y, rd, side }; }
  const pool = G.teams[me()].concat(G.teams[c.team], typeof stashOfTeam === 'function' ? stashOfTeam(me()).concat(stashOfTeam(c.team)) : []), low = t.toLowerCase();
  const hit = pool.filter(p => { const nm = p.name.toLowerCase(), last = nm.split(' ').slice(-1)[0]; return low.includes(nm) || (last.length >= 3 && new RegExp('(^|[^a-z가-힣])' + last.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z])').test(low)); });
  if (hit.length) { const p = hit[0], mine = ownerOf(p) === me();
    if (/빼|제외|말고|없이/.test(t)) return { k: 'mod', op: 'del', pid: p.id, side: mine ? 'give' : 'get' };
    if (/넣|추가|포함|얹|붙|같이|더/.test(t)) return { k: 'mod', op: 'add', pid: p.id, side: mine ? 'give' : 'get' };
    if (!mine && /내줄|팔|보유|가능|비매/.test(t)) return { k: 'avail' }; }
  if (/역제안|말씀하신 조건|그 조건으로/.test(t)) return { k: 'take' }; if (/최종|마지막/.test(t)) return { k: 'final' };
  if (/왜|이유/.test(t)) return c.hid.want || c.hid.wantPick ? { k: 'whyw' } : { k: 'want' }; if (/누구|관심 (있|가)|원하는|뭘 원/.test(t)) return { k: 'want' };
  if (/다른 ?팀|경쟁|문의/.test(t)) return { k: 'market' }; if (/내줄|팔 생각|비매/.test(t)) return { k: 'avail' };
  if (/제안|이 조건|어때/.test(t)) return { k: 'offer' }; if (/끝|그만|접/.test(t)) return { k: 'end' };
  return { k: 'unclear' };
}

// ── 한 턴 ──
function tradeTurn(c, act) {
  fixC(c); const gm = G.people[c.who], k = act.k, T = c.team; c.lastClock = G.clock || 0;
  for (const id of c.deal.gp.concat(c.deal.tp)) { const pk = pickById(id); if (!pk || (pk.own !== me() && pk.own !== T)) { closeConv(c, 'void', '거래 대상 지명권의 주인이 바뀌어 협상이 무효가 됨'); say1(c, 'sys', '거래 대상 지명권이 이미 사용됐거나 다른 팀으로 넘어갔습니다. 협상이 종료됩니다.'); return { ok: false, msg: '거래 대상이 바뀌어 협상이 종료됐습니다.' }; } }
  // 대상 선수 이적 등 세계 변화 → 대화 무효
  for (const id of c.deal.give.concat(c.deal.get)) { const p = findPlayer(id); if (!p || (ownerOf(p) !== me() && ownerOf(p) !== T)) { closeConv(c, 'void', '거래 대상 선수가 다른 곳으로 이동해 협상이 무효가 됨'); say1(c, 'sys', '거래 대상 선수가 이미 다른 팀으로 옮겼습니다. 협상이 종료됩니다.'); return { ok: false, msg: '거래 대상이 바뀌어 협상이 종료됐습니다.' }; } }
  if (G.phase === 'reg' && G.flags.deadlinePassed && k !== 'end') { closeConv(c, 'void', '트레이드 마감'); say1(c, 'sys', '트레이드 마감이 지나 협상이 종료됩니다.'); return { ok: false, msg: '트레이드 마감' }; }
  const gmSay = (L, extra) => say1(c, 'them', Array.isArray(L) ? hpick(L, c.id, c.rev, k, c.round) : L, extra);
  if (!act.said) { const GL = { avail: `${sideStr(c.deal, 'get')}을(를) 내줄 생각은 있습니까?`, want: '우리 쪽에서 어떤 선수나 지명권에 관심이 있으십니까?', whyw: '그걸 원하는 이유가 뭡니까?', market: '솔직히 말씀드리면 다른 팀들도 이 선수들에게 관심을 보이고 있습니다.', final: '이게 저희의 최종 제안입니다.', end: '이번 건은 여기까지 하죠.', take: '말씀하신 조건으로 맞춰 보겠습니다.' };
    if (k === 'offer' || k === 'take') say1(c, 'gm', `${k === 'take' ? GL.take + ' ' : ''}${sideStr(k === 'take' ? c.last : c.deal, 'give')}을(를) 보내고 ${sideStr(k === 'take' ? c.last : c.deal, 'get')}을(를) 받는 조건을 제안합니다.`); else if (GL[k]) say1(c, 'gm', GL[k]); }
  if (k === 'mod') { const arr = c.deal[act.side], i = arr.indexOf(act.pid), p = findPlayer(act.pid);
    if (act.op === 'add' && i < 0) arr.push(act.pid); else if (act.op === 'del' && i >= 0) arr.splice(i, 1); else { say1(c, 'sys', `${p.name}은(는) 이미 ${act.op === 'add' ? '포함돼' : '빠져'} 있습니다.`); return { ok: false }; }
    say1(c, 'sys', `조건 수정: ${p.name} ${act.op === 'add' ? '추가' : '제외'} → 보냄 ${sideStr(c.deal, 'give')} / 받음 ${sideStr(c.deal, 'get')}`); return tradeTurn(c, { k: 'offer', said: true }); }
  if (k === 'modp') { const arr = c.deal[act.side], i = arr.indexOf(act.id); if (act.op === 'add' && i < 0) arr.push(act.id); else if (act.op === 'del' && i >= 0) arr.splice(i, 1);
    say1(c, 'sys', `조건 수정: ${pickName(act.id, true)} ${act.op === 'add' ? '추가' : '제외'} → 보냄 ${sideStr(c.deal, 'give')} / 받음 ${sideStr(c.deal, 'get')}`); return tradeTurn(c, { k: 'offer', said: true }); }
  if (k === 'nopick') { say1(c, 'sys', `${act.side === 'gp' ? '우리' : ABBR[T]}에게 ${act.y} ${act.rd}라운드 지명권이 없습니다(이미 거래됐거나 범위 밖). 지명권 목록은 트레이드 화면에서 확인하세요.`); return { ok: false }; }
  if (k === 'take') { if (!c.last) return { ok: false, msg: '상대가 말한 조건이 없습니다.' }; c.deal = DC(c.last); return tradeTurn(c, { k: 'offer', said: true }); }
  if (k === 'offer') return tradeOffer(c, gm);
  if (k === 'avail') { c.flags.avail = true; const cs = c.deal.get.map(findPlayer).filter(p => isCore(T, p));
    if (!c.deal.get.length) gmSay(teamMode(T) === 'rebuild' ? '리빌딩 중이라 지명권은 아주 아낍니다. 확실한 대가가 아니면 어렵습니다.' : '지명권도 자산이죠. 조건만 맞으면 못 내줄 건 없습니다.');
    else if (!cs.length) gmSay(['들어볼 수는 있습니다. 대가가 맞는다면요.', '팔려고 내놓은 건 아니지만, 좋은 제안이면 생각해 보죠.']);
    else if (gm.honest > .45) gmSay(`${cs.map(p => p.name).join(', ')}은(는) 우리 팀 중심입니다. 사실상 비매품이라고 보셔도 됩니다.`);
    else gmSay(`리그에 손댈 수 없는 선수는 없죠. 다만 ${cs[0].name}이라면 가격이 아주 높을 겁니다.`, { claim: true });
    return { ok: true }; }
  if (k === 'want' && c.flags.want && (c.hid.want && findPlayer(c.hid.want) || c.hid.wantPick && pickById(c.hid.wantPick))) { gmSay(`앞서 말씀드렸듯 ${c.hid.wantPick ? pickName(c.hid.wantPick, true) : findPlayer(c.hid.want).name}입니다.`, { claim: true }); return { ok: true }; }
  if (k === 'want') { c.flags.want = true; const mode = teamMode(T);
    const pk = picksOf(me()).filter(x => !c.deal.gp.includes(x.id)).map(x => [x, aiPickVal(T, x)]).sort((a, b) => b[1] - a[1])[0];
    const cand = G.teams[me()].filter(p => !c.deal.get.includes(p.id)).map(p => [p, aiVal(T, p)]).sort((a, b) => b[1] - a[1]); if (!cand.length) { gmSay('지금은 딱히 없습니다.'); return { ok: true }; }
    if (pk && pk[1] > cand[0][1] * (mode === 'rebuild' ? .7 : 1.1) && gm.honest >= .4) { c.hid.wantPick = pk[0].id; c.hid.want = null; gmSay(`${pickName(pk[0], true)} 말입니다. ${mode === 'rebuild' ? '우리는 지금 미래 자산을 모으는 중이라서요.' : '지명권이 있어야 우리도 다음 수를 둘 수 있습니다.'} 논의에 포함할 의향이 있습니까?`, { claim: true }); return { ok: true }; }
    const real = cand[0][0], anchor = gm.honest < .4 ? G.teams[me()].slice().sort((a, b) => b.est - a.est)[0] : real; c.hid.want = real.id;
    gmSay(`${anchor.name} 말입니다. ${anchor === real ? (mode === 'rebuild' && real.age <= 24 ? '우리 스카우트가 꽤 좋아하는 젊은 선수죠.' : '우리 로테이션에 바로 맞는 선수라고 봅니다.') : '그 정도는 돼야 이야기가 시작되죠.'} 논의에 포함할 의향이 있습니까?`, { claim: true });
    if (anchor !== real) c.hid.want = anchor.id; return { ok: true }; }
  if (k === 'whyw' && c.hid.wantPick) { c.flags.whyw = true; const pk = pickById(c.hid.wantPick); gmSay(pk ? `${ABBR[pk.orig]} 지명권이고 ${pk.y - draftYearNow() <= 1 ? '곧 열리는 드래프트라 순번 윤곽이 보이는 편입니다' : '먼 미래라 그 사이 팀 사정이 어떻게 바뀔지 모르니까요'}${pk.prot ? `. Top-${pk.prot} 보호가 걸려 있는 건 감안하고 있습니다` : ''}. 순번 전망은 내부 평가라 더는 말씀드리기 어렵습니다.` : '그 지명권은 이제 상황이 달라졌군요.'); return { ok: true }; }
  if (k === 'whyw') { c.flags.whyw = true; const p = findPlayer(c.hid.want), mode = teamMode(T);
    gmSay(p ? `${p.age}세에 계약이 ${p.years}년 남아 있고, ${mode === 'rebuild' ? '우리 리빌딩 일정과 나이가 맞습니다' : mode === 'contend' ? '지금 당장 플레이오프 로테이션에서 쓸 수 있습니다' : '연봉 대비 쓰임새가 좋다고 봅니다'}. 그 이상은 내부 평가라 말씀드리기 어렵네요.` : '그 선수는 이제 상황이 달라졌군요.'); return { ok: true }; }
  if (k === 'market') { c.flags.market = true; const strong = c.deal.give.map(findPlayer).some(p => p.est >= 74);
    if (strong && gm.hard < .6) { c.hid.bonus = 1.5 + (1 - gm.hard) * 2; gmSay('…그럴 수도 있겠죠. 좋습니다, 우리도 조금 더 유연하게 보겠습니다.'); }
    else { c.pat--; gm.tension += .4; gmSay(strong ? '그럼 그 팀들과 이야기하시면 됩니다. 우린 우리 기준이 있습니다.' : '글쎄요, 그 선수들에게 그렇게 많은 관심이 있다고는 듣지 못했습니다.'); return patienceCheck2(c, gm); }
    return { ok: true }; }
  if (k === 'final') { if (!c.offer) return { ok: false, msg: '먼저 제안을 하세요.' }; c.flags.final = true; const v = tradeView(c, c.offer), slack = (1 - gm.hard) * 2.5 + Math.max(0, gm.trust) * 1.5;
    if (v.ok || v.gain >= v.need - slack) { c.deal = DC(c.offer); return tentTrade(c, gm, '최종이라니… 좋습니다. 그 조건으로 가죠.'); }
    c.dm -= 2; gmSay(['그렇다면 이번엔 인연이 아닌 것 같습니다.', '최종이라면 우리 답도 최종입니다. 어렵습니다.']); closeConv(c, 'final_no', '최종 제안 거절'); remember(gm.id, 'trade_final_no', '최종 제안을 거절함'); return { ok: true }; }
  if (k === 'confirm' && c.st === 'tentative') return cmdTrade(c, gm);
  if (k === 'cancel' && c.st === 'tentative') { c.st = 'open'; c.tent = null; c.pat--; gmSay('합의 직전에 물러서시는군요. 무슨 문제라도?'); return patienceCheck2(c, gm); }
  if (k === 'end') { gmSay(['알겠습니다. 생각이 바뀌면 연락 주세요.', '네, 이번엔 여기까지 하죠.']); closeConv(c, 'ended', '협상 종료'); return { ok: true }; }
  return { ok: false, msg: '지금은 할 수 없는 행동입니다.' };
}
function tradeOffer(c, gm) {
  const d = c.deal, T = c.team, lg = legalD(d, T);
  if (!lg.ok) { say1(c, 'sys', '규정 검토: ' + lg.msg + ' — 제안이 전달되지 않았습니다.'); return { ok: false, msg: lg.msg }; }
  const same = c.offer && dealSig(c.offer) === dealSig(d); c.offer = Object.assign(DC(d), { rev: ++c.rev }); c.exp = Math.max(c.exp, (G.clock || 0) + 6);
  const v = tradeView(c, d), gmSay = (L, x) => say1(c, 'them', Array.isArray(L) ? hpick(L, c.id, dealSig(d)) : L, x);
  if (v.ok) return tentTrade(c, gm, hpick(['좋습니다. 그 조건이면 우리도 진행할 수 있습니다.', '내부 논의를 거쳐야겠지만, 제 선에서는 받아들이겠습니다.', '생각보다 빨리 정리되는군요. 그렇게 하죠.'], c.id, c.rev));
  if (same) { c.pat--; gmSay('같은 제안이군요. 우리 답도 같습니다.'); return patienceCheck2(c, gm); }
  const gap = v.need - v.gain;
  if (v.gain < -10 && !c.flags.low) { c.flags.low = true; c.pat--; gm.tension += .5; remember(gm.id, 'trade_lowball', '무리한 트레이드 제안을 받음'); }
  // 역제안: 실제 로스터에서 구체적 조건 생성 (규정 통과하는 안만)
  const adds = G.teams[me()].filter(p => !d.give.includes(p.id)).map(p => ({ p, v: aiVal(T, p) })).concat(picksOf(me()).filter(k => !d.gp.includes(k.id)).map(k => ({ k, v: aiPickVal(T, k) }))).filter(x => x.v > 0).sort((a, b) => a.v - b.v);
  let ctr = null, why = '';
  const cashCtr = () => { const k = price(G.year), mx = Math.min(cashRoom(me(), 's'), cashRoom(T, 'r')) - csOf(d)[0], add = Math.ceil(gap / CASH_V * k / .05) * .05 + .05;   /* 간격이 작으면 현금으로 메우자고 한다(연간 한도 안에서만) */
    if (gap > 0 && add <= mx + 1e-6) { const nd = DC(d); nd.cs[0] = Math.round((nd.cs[0] + add) * 1000) / 1000; if (legalD(nd, T).ok && tradeView(c, nd).ok) { ctr = nd; why = `현금 ${fmtC(add)}을(를) 얹어 주신다면 가능합니다.`; } } };
  const small = !d.give.length && !d.get.length; if (small) cashCtr();   /* 지명권·현금만 오가는 작은 거래(실제 2라운드 현금 매입)에서만 현금 역제안. 선수가 끼는 거래는 선수·지명권으로 역제안하고, 현금은 우리가 직접 얹는다 */
  for (const x of (ctr ? [] : adds)) { const nd = DC(d); if (x.p) nd.give.push(x.p.id); else nd.gp.push(x.k.id); if (legalD(nd, T).ok && tradeView(c, nd).ok) { ctr = nd; why = x.p ? `${x.p.name}을(를) 포함한다면 이야기가 됩니다.` : `${pickName(x.k, true)}을(를) 얹어 주신다면 가능합니다.`; break; } }
  if (!ctr && d.get.length + d.tp.length > 1) { const top = d.get.map(id => ({ id, v: aiVal(T, findPlayer(id)) })).concat(d.tp.map(id => ({ id, v: aiPickVal(T, id), pk: true }))).sort((a, b) => b.v - a.v)[0]; const nd = DC(d); if (top.pk) nd.tp = nd.tp.filter(x => x !== top.id); else nd.get = nd.get.filter(x => x !== top.id);
    if (legalD(nd, T).ok && tradeView(c, nd).ok) { ctr = nd; why = `${top.pk ? pickName(top.id, true) : findPlayer(top.id).name}은(는) 빼고라면 가능합니다.`; } }
  if (!ctr && v.bad.length) { const b = v.bad[0], nd = DC(d); nd.give = nd.give.filter(x => x !== b.id);
    if (dealHas(nd, 'give') && legalD(nd, T).ok && tradeView(c, nd).ok) { ctr = nd; why = `${b.name}의 계약은 빼 주시면 됩니다.`; } }
  c.last = ctr ? Object.assign(ctr, { by: 'them' }) : null;
  const cn = v.chem && gap > 0 && gap + (v.chemAdj || 0) <= 3 ? v.chem : null;   /* 궁합 요인을 빼면 간격이 작을 때만 — 결정적일 때만 말한다 */ if (cn && cn.k === 'spotlight' && cn.p.team === me() && typeof psObs === 'function') psObs(cn.p, 'media', '+', '트레이드 협상(상대 단장 발언)', '상대 구단이 이미 주목받는 스타가 있어 스포트라이트가 겹친다고 했다');
  const reason = v.core.length && gap > 6 ? `${v.core[0].name}은(는) 우리 팀 중심이라 이 정도로는 내줄 수 없습니다.`
    : cn ? (cn.k === 'spotlight' ? `우리 팀에는 이미 주목받는 스타가 있어서, ${cn.p.name}까지 오면 서로 부담이 될 수 있습니다.` : cn.k === 'leaderOut' ? `${cn.p.name}은(는) 라커룸에서 중심을 잡아 주는 선수라 내주기 어렵습니다.` : `${cn.p.name}의 성향이 우리 라커룸과 맞을지 확신이 없습니다.`)
    : (v.needAdj || 0) <= -2 && gap > 0 && gap + v.needAdj <= 3 ? '이 거래로는 우리 로스터의 포지션 균형이 무너집니다. 그 자리를 메울 방법이 먼저 필요합니다.'   /* 포지션 균형이 결정적일 때만 */
    : v.bad.length ? `${v.bad[0].name}의 계약(${fmt(v.bad[0].sal)}, ${v.bad[0].years}년 남음)은 우리에게 부담입니다.`
    : gap > 12 ? hpick(['솔직히 거리가 꽤 있습니다.', '이건 우리 쪽에서 받아들이기 어려운 안입니다.'], c.id, dealSig(d))
    : hpick(['간격은 좁혀지고 있습니다. 하지만 아직 조금 모자랍니다.', '나쁘지 않습니다. 그래도 한 걸음 더 필요합니다.'], c.id, dealSig(d));
  const rvTxt = c.hid.rival && gm.honest > .35 ? ' 솔직히 말씀드리면 다른 구단에서도 구체적인 제안이 들어와 있습니다.' : !c.hid.rival && gm.honest < .3 && gap > 0 ? ' 다른 팀들도 문의는 하고 있습니다.' : '';
  say1(c, 'them', reason + (ctr ? ' ' + why : gap > 12 ? ' 지금 구조로는 어렵겠습니다.' : '') + rvTxt, { claim: !!ctr || !!rvTxt });
  if (ctr) say1(c, 'sys', `상대가 말한 조건: 보냄 ${sideStr(ctr, 'give')} / 받음 ${sideStr(ctr, 'get')} — 상대의 주장이며, 그대로 제안해도 내부 논의 결과는 달라질 수 있습니다.`);
  return patienceCheck2(c, gm);
}
function tentTrade(c, gm, line) {
  const d = c.deal, lg = legalD(d, c.team); if (!lg.ok) { say1(c, 'sys', '규정 검토: ' + lg.msg); return { ok: false, msg: lg.msg }; } c.st = 'tentative'; c.tent = Object.assign(DC(d), { kind: 'trade' }); say1(c, 'them', line);
  say1(c, 'sys', `확정 요약: 보냄 ${sideStr(d, 'give')} (연봉 ${fmt(lg.outU)}) ↔ 받음 ${sideStr(d, 'get')} (연봉 ${fmt(lg.inU)}). 거래 후 페이롤 우리 ${fmt(lg.pu)} / ${ABBR[c.team]} ${fmt(lg.pa)}, 로스터 ${lg.nU}명 / ${lg.nA}명. 확정하면 규정·상대 최종 검토를 다시 거쳐 즉시 체결되며 되돌릴 수 없습니다.`);
  return { ok: true };
}
function patienceCheck2(c, gm) {
  if (c.pat > 0) return { ok: true };
  say1(c, 'them', { '직설적': '이쯤 하죠. 시간 낭비 같습니다.', '차분한': '오늘은 서로 생각이 너무 다른 것 같습니다. 여기까지 하죠.', '감정적': '이런 식이면 더 이야기할 게 없습니다.', '유머러스': '이 협상은 연장 없이 종료하겠습니다.' }[gm.tone]);
  closeConv(c, 'walked', '상대 단장이 협상을 끝냄'); remember(gm.id, 'trade_walked', '트레이드 협상이 결렬됨'); gm.tension += .5; return { ok: true, ended: true };
}
// ── 확정 명령: 규정·소속·상대 재평가를 다시 통과해야 원자적으로 체결 ──
function cmdTrade(c, gm) {
  const t = c.tent; if (!t || c.st !== 'tentative') return { ok: false, msg: '확정할 합의가 없습니다.' };
  fixC(c); const lg = legalD(t, c.team); if (!lg.ok) { c.st = 'open'; c.tent = null; say1(c, 'sys', '확정 실패(규정): ' + lg.msg); return { ok: false, msg: lg.msg }; }
  const v = tradeView(c, t); if (!v.ok && !c.flags.final) { c.st = 'open'; c.tent = null; say1(c, 'them', '죄송합니다. 그사이 내부 사정이 바뀌어서 이 조건으로는 진행할 수 없게 됐습니다.'); remember(gm.id, 'trade_renege', '합의 직전 조건을 번복함'); return { ok: false, msg: '상대가 재검토 후 번복' }; }
  const uT = me(), aT = c.team; if (typeof tradeCapSettle === 'function') tradeCapSettle(uT, aT, lg); else { hcAfterTrade(uT, lg.inUm, lg.outU, lg.pu, lg.gv); hcAfterTrade(aT, lg.inAm, lg.inU, lg.pa, lg.gt); }
  for (const p of lg.gv) { const r = isRight(p); moveAsset(p, uT, aT, lg.pa <= capNow() + 1e-6); if (!r) remember('PL' + p.id, 'traded', `${teamName(aT)}로 트레이드됨`); }
  for (const p of lg.gt) moveAsset(p, aT, uT, lg.pu <= capNow() + 1e-6);
  const gS = sideStr(t, 'give'), tS = sideStr(t, 'get'); protApply(prOf(t), lg.kg.map(k => k.id));   /* 보호 조건 확정 */
  for (const k of lg.kg) { k.own = aT; k.note = (k.note ? k.note + ' · ' : '') + `${dateStr()} 트레이드로 ${ABBR[aT]} 이동`; } for (const k of lg.kt) { k.own = uT; k.note = (k.note ? k.note + ' · ' : '') + `${dateStr()} 트레이드로 ${ABBR[uT]} 이동`; }
  if (lg.cU > 0) cashMove(uT, aT, lg.cU); if (lg.cA > 0) cashMove(aT, uT, lg.cA);
  if ((t.sw || []).length && typeof swApply === 'function') swApply(uT, aT, t);
  if (typeof curPickPush === 'function') curPickPush(); if (G.phase === 'draft' && typeof dtNoteTrade === 'function') dtNoteTrade(uT, aT, lg, 'user');
  assignRoles(uT); assignRoles(aT); say(`트레이드: ${gS} ↔ ${tS} (${ABBR[aT]})`, 'trade');
  G.tradeLog = G.tradeLog || []; G.tradeLog.push({ d: dateStr(), y: G.year, with: aT, give: gS.split(', '), get: tS.split(', '), conv: c.id, turns: c.turns.length, cash: lg.cU > 0 || lg.cA > 0 ? [lg.cU, lg.cA] : undefined });
  say1(c, 'them', hpick(['좋은 거래였습니다. 선수들 잘 부탁드립니다.', '서류는 바로 리그 사무국에 넘기겠습니다.'], c.id, 'done')); c.dm = 0; gm.trust += .3;
  closeConv(c, 'traded', `트레이드 체결: ${gS} ↔ ${tS}`); remember(gm.id, 'trade_done', `트레이드 체결(${gS} ↔ ${tS})`);
  return { ok: true, msg: '트레이드 성사' };
}
// 시간 경과: 제안 만료·대상 이동·마감
function expireTradeConvs() {
  ensureTalk(); for (const c of G.convs) { if (c.topic !== 'trade' || c.st === 'closed') continue;
    fixC(c); const moved = c.deal.give.concat(c.deal.get).some(id => { const p = findPlayer(id); return !p || (ownerOf(p) !== me() && ownerOf(p) !== c.team); }) || c.deal.gp.concat(c.deal.tp).some(id => { const k = pickById(id); return !k || (k.own !== me() && k.own !== c.team); });
    if (moved) { say1(c, 'sys', '거래 대상(선수·지명권)이 다른 곳으로 옮겨 협상이 무효가 됐습니다.'); closeConv(c, 'void', '대상 이동으로 무효'); continue; }
    if (G.phase === 'reg' && G.flags.deadlinePassed) { say1(c, 'sys', '트레이드 마감으로 협상이 종료됐습니다.'); closeConv(c, 'void', '트레이드 마감'); continue; }
    if ((G.clock || 0) > c.exp && c.hid && c.hid.rival && typeof rivalClose === 'function' && rivalClose(c)) continue;
    if ((G.clock || 0) > c.exp) { say1(c, 'them', '답이 없으셔서 이번 건은 접겠습니다.'); closeConv(c, 'expired', '제안 기한 만료'); remember(c.who, 'trade_expired', '협상이 응답 없이 만료됨'); } }
}
if (typeof module !== 'undefined') module.exports = { tradeIntent, dealSig };

/* ── 지명권 보호 조건 붙이기 (룰_트레이드FA [보호 조건], 실제 거래 관행) ──
   우리(보내는 팀) 자체 1라운드 미래 지명권에만, 보호 조건이 아직 없을 때. Top-N 보호: 그 해 순번이 N 이하면 원 팀에 남는다.
   보호 발동 시: 'convey' = 이듬해 같은 Top-N으로 이월(그 해도 걸리면 그다음 해 보호 없이 넘어감) · '2x2R' = 2라운드 지명권 2장으로 전환.
   이월은 이듬해 자체 1라운드가 아직 우리 것이고 이 거래에 들어 있지 않을 때만. 정산은 picks.js resolveDraftPicks가 그대로 처리
   새로 붙이는 보호는 Top-12~15를 쓸 수 없다(3-2-1 로터리 규정: 새로 거래되는 지명권에 Top-12~15 보호 금지). 기존 계약의 보호는 그대로 */
const PROT_N = [1, 3, 4, 5, 8, 10, 16, 18, 20], PROT_FB = { convey: '이듬해 같은 보호로 이월, 그다음 해 보호 없음', '2x2R': '보호되면 2라운드 지명권 2장으로 전환' };
function protErr(t, k, pr, allK) {
  if (!pr) return ''; if (!k || k.rd !== 1 || k.cur || k.orig !== t || k.own !== t) return '보호 조건은 우리 자체 미래 1라운드 지명권에만 붙일 수 있습니다.'; if (k.prot) return `${pickName(k, true)}에는 이미 보호 조건이 있습니다.`;
  if (+pr.n >= 12 && +pr.n <= 15) return '새로 거래하는 지명권에는 Top-12~15 보호를 붙일 수 없습니다(3-2-1 로터리 규정).'; if (!PROT_N.includes(+pr.n)) return '보호 범위를 고르세요.'; if (!PROT_FB[pr.fb]) return '보호 발동 시 처리를 고르세요.';
  if (pr.fb === 'convey') { const n = G.picks.find(x => x.y === k.y + 1 && x.rd === 1 && x.orig === t); if (!n || n.own !== t || n.prot || (allK || []).includes(n.id)) return `${pickName(k, true)}을 이월 조건으로 보호하려면 이듬해 자체 1라운드가 우리에게 남아 있어야 합니다.`; }
  return ''; }
function protPatch(k, pr) { return pr ? { prot: +pr.n, chain: pr.fb === 'convey' ? [+pr.n] : [], fb: pr.fb === 'convey' ? 'convey' : '2x2R', fbFinal: pr.fb === 'convey' ? 'convey' : '2x2R', fbGuess: false } : null; }
function withProt(prMap, fn) {   /* 평가할 때만 잠깐 보호 조건을 씌운다(AI 가치 aiPickVal이 k.prot·k.fb를 읽음) */
  const keep = []; for (const id in prMap || {}) { const k = pickById(id), p = k && protPatch(k, prMap[id]); if (!p) continue; keep.push([k, { prot: k.prot, chain: k.chain, fb: k.fb, fbFinal: k.fbFinal, fbGuess: k.fbGuess }]); Object.assign(k, p); }
  try { return fn(); } finally { for (const [k, o] of keep) Object.assign(k, o); } }
function protApply(prMap, ids) { for (const id of ids) { const pr = prMap && prMap[id], k = pickById(id), p = k && protPatch(k, pr); if (!p) continue; Object.assign(k, p); k.note = (k.note ? k.note + ' · ' : '') + `${dateStr()} 트레이드 때 Top-${p.prot} 보호(${PROT_FB[pr.fb]})`; } }
const protTxt = pr => pr ? ` (Top-${pr.n} 보호 · ${pr.fb === 'convey' ? '이월' : '2R 2장 전환'})` : '';

/* ── 3·4팀 트레이드 (룰_트레이드FA [다자 트레이드]) ──
   mv = [{ k: 'p'|'k', id, from, to }] — 자산마다 보내는 팀·받는 팀. 팀마다 들어오는 연봉과 나가는 연봉으로 급여 매칭(2팀과 같은 tradeMatchErr·TPE·하드캡),
   로스터·스텝이언·거부권·동결 픽·10일 계약·FA 영입 직후 제한도 팀마다 같다. 현금은 2팀 트레이드에서만. 각 팀은 최소 하나를 보내고 하나를 받는다 */
function mtLegal(teams, mv, pr = {}) {
  if (typeof lbLocked === 'function' && lbLocked()) return lbBlock();   /* 직장 폐쇄: 다자 트레이드도 금지 */
  if (G.phase === 'reg' && G.flags.deadlinePassed) return { ok: false, msg: '트레이드 마감이 지났습니다.' }; if (G.phase === 'po' || G.phase === 'draft') return { ok: false, msg: '지금은 다자 트레이드를 할 수 없습니다.' };
  const T = [...new Set(teams)]; if (T.length < 3 || T.length > 4) return { ok: false, msg: '다자 트레이드는 3팀 또는 4팀입니다.' };
  if (!mv.length) return { ok: false, msg: '거래 대상이 없습니다.' }; const seen = new Set();
  for (const m of mv) { if (!T.includes(m.from) || !T.includes(m.to) || m.from === m.to) return { ok: false, msg: '보내는 팀·받는 팀을 확인하세요.' }; if (seen.has(m.k + m.id)) return { ok: false, msg: '같은 자산이 두 번 들어 있습니다.' }; seen.add(m.k + m.id);
    if (m.k === 'p') { const p = findPlayer(m.id); if (!p || ownerOf(p) !== m.from) return { ok: false, msg: `${p ? p.name : '선수'}은(는) ${ABBR[m.from]} 소속이 아닙니다.` }; m.P = p; }
    else { const k = pickById(m.id); if (!k || k.own !== m.from) return { ok: false, msg: `지명권이 ${ABBR[m.from]} 소유가 아닙니다.` }; if (k.cur) return { ok: false, msg: '올해 드래프트 순번은 2팀 트레이드로만 거래합니다.' }; if (typeof frzOf === 'function' && frzOf(k)) return { ok: false, msg: `${pickName(k)}은(는) 2차 에이프런 동결 픽이라 트레이드할 수 없습니다.` }; m.K = k; } }
  const allK = mv.filter(m => m.k === 'k').map(m => m.id); for (const m of mv) if (m.k === 'k' && pr[m.id]) { const e = protErr(m.from, m.K, pr[m.id], allK); if (e) return { ok: false, msg: e }; }
  for (const m of mv.filter(m => m.k === 'p')) { const p = m.P;
    if (tradeBlockFA(p)) return { ok: false, msg: tradeBlockWhy(p) }; if (typeof rqBan === 'function' && rqBan(p, m.to)) return { ok: false, msg: rqWhy(p, m.to) };
    if (p.td) return { ok: false, msg: `${p.name}은(는) 10일 계약 선수라 트레이드할 수 없습니다.` }; if (typeof wvTradeBlock === 'function' && wvTradeBlock(p)) return { ok: false, msg: `${p.name}은(는) 웨이버 클레임으로 데려온 선수라 30일 동안 트레이드할 수 없습니다.` }; if (tradeBlockFA(p)) return { ok: false, msg: tradeBlockWhy(p) };
    if (typeof smaxConsent === 'function' && p.smax != null && !smaxConsent(p, m.to)) return { ok: false, msg: `${p.name}은(는) 슈퍼맥스 계약 선수라 본인 동의가 필요한데, ${ABBR[m.to]} 행을 거부했습니다.` };
    if (typeof ntcConsent === 'function' && p.ntc && !ntcConsent(p, m.to)) return { ok: false, msg: `${p.name}은(는) 트레이드 거부권이 있어 본인 동의가 필요한데, ${ABBR[m.to]} 행을 거부했습니다.` }; }
  const per = {}, RMAX = 15, rc = a => a.filter(p => !isRight(p)).length, nO = L => L.filter(p => tradeSal(p) > 0).length, mx = L => L.reduce((a, p) => Math.max(a, tradeSal(p)), 0);
  for (const t of T) { const oP = mv.filter(m => m.k === 'p' && m.from === t).map(m => m.P), iP = mv.filter(m => m.k === 'p' && m.to === t).map(m => m.P), oK = mv.filter(m => m.k === 'k' && m.from === t).map(m => m.K), iK = mv.filter(m => m.k === 'k' && m.to === t).map(m => m.K);
    if (!(oP.length + oK.length) || !(iP.length + iK.length)) return { ok: false, msg: `${ABBR[t]}은(는) 최소 하나를 보내고 하나를 받아야 합니다.` };
    const n = G.teams[t].length - rc(oP) + rc(iP); if (n > RMAX) return { ok: false, msg: `로스터 15명 초과 (${ABBR[t]} ${n}명)` }; if (G.phase === 'reg' && n < 12) return { ok: false, msg: `로스터 최소 12명 미달 (${ABBR[t]} ${n}명)` };
    const pay = payrollAfter(t, oP, iP), out = oP.reduce((a, p) => a + tradeSal(p), 0), inA = iP.reduce((a, p) => a + tradeSal(p), 0), inM = iP.reduce((a, p) => a + tradeInSal(p), 0);
    const me0 = tradeMatchErr(t, inM, out, nO(oP), pay, mx(oP), inA); let tpe = null;
    if (me0) { const hcOk = !(pay > hcLine(t) + 1e-6 && inA > out + 1e-6), tp = hcOk && typeof tpeFor === 'function' ? tpeFor(t, inM, pay) : null; if (!tp) return { ok: false, msg: `급여 매칭 위반: ${me0}` }; tpe = tp.id; }
    { const ag = tpe == null && aggErr(oP, pay); if (ag) return { ok: false, msg: ag }; }
    per[t] = { oP, iP, oK, iK, pay, out, inA, inM, n, tpe }; }
  if (allK.length) { const after = G.picks.map(k => { const m = mv.find(z => z.k === 'k' && z.id === k.id); return m ? Object.assign({}, k, { own: m.to }) : k; });
    for (const t of T) { const b = stepienGaps(t, G.picks), a = stepienGaps(t, after).filter(y => !b.includes(y)); if (a.length) return { ok: false, msg: `스텝이언 룰 위반(${ABBR[t]}): ${a[0]}·${a[0] + 1} 두 해 연속 1라운드 지명권이 없어집니다.` }; } }
  if (typeof ownerGate === 'function' && T.includes(me())) { const og = ownerGate(per[me()].pay - payroll(me())); if (!og.ok) return og; }
  return { ok: true, T, per }; }
const MT_FRICTION = .6;   /* 다자 트레이드는 조건을 맞추기 어렵다 — 각 구단이 2팀 거래보다 약간 더 남는 것을 원한다(설계 추정) */
function mtEval(teams, mv, pr = {}) {   /* AI 구단마다 받아들일지(숨은 값 — 화면에는 결과만) */
  const lg = mtLegal(teams, mv, pr); if (!lg.ok) return lg; const res = {};
  withProt(pr, () => { for (const t of lg.T) { if (t === G.user) continue; const x = lg.per[t], e = aiTradeEval(t, x.iP, x.oP, x.iK, x.oK); const need = e.need + MT_FRICTION; res[t] = { gain: e.gain, need, ok: e.gain >= need }; } });
  return Object.assign(lg, { ev: res, all: Object.values(res).every(r => r.ok) }); }
function mtExec(teams, mv, pr = {}, tag = 'user') {
  const lg = mtLegal(teams, mv, pr); if (!lg.ok) return lg; { const e = typeof aiRosterLow === 'function' ? aiRosterLow(mv.filter(m => m.k === 'p'), tag) : null; if (e) return e; }   /* AI 오프시즌 로스터 하한(market.js) */
  const T = lg.T, pb = {}; for (const t of T) pb[t] = payroll(t);
  for (const t of T) { const x = lg.per[t]; if (x.tpe == null) hcAfterTrade(t, x.inM, x.out, x.pay, x.oP); }
  if (typeof tpeUse === 'function') for (const t of T) { const x = lg.per[t]; if (x.tpe != null) tpeUse(t, x.tpe, x.inM); else tpeMake(t, x.oP, x.inM, pb[t], x.pay, false); }
  protApply(pr, mv.filter(m => m.k === 'k').map(m => m.id));
  for (const m of mv) { if (m.k === 'p') { const r = isRight(m.P); moveAsset(m.P, m.from, m.to, lg.per[m.to].pay <= capNow() + 1e-6); if (!r && m.from === G.user) remember('PL' + m.P.id, 'traded', `${teamName(m.to)}로 트레이드됨`); } else { m.K.own = m.to; m.K.note = (m.K.note ? m.K.note + ' · ' : '') + `${dateStr()} ${T.length}팀 트레이드로 ${ABBR[m.to]} 이동`; } }
  if (typeof curPickPush === 'function') curPickPush(); for (const t of T) assignRoles(t);
  const nm = m => m.k === 'p' ? m.P.name : pickName(m.K, true), line = T.map(t => `${ABBR[t]} 받음: ${mv.filter(m => m.to === t).map(nm).join(', ')}`).join(' / ');
  say(`${T.length}팀 트레이드: ${line}`, 'trade');
  G.tradeLog = G.tradeLog || []; G.tradeLog.push({ d: dateStr(), y: G.year, multi: T.slice(), mv: mv.map(m => ({ k: m.k, n: nm(m), from: m.from, to: m.to })), ai: tag !== 'user', tag,
    a: T[0], b: T[1], give: mv.filter(m => m.from === T[0]).map(nm), get: mv.filter(m => m.to === T[0]).map(nm) });   /* a·b·give·get: 2팀 거래 원장과 같은 칸(첫 구단 기준) — 원장을 읽는 기존 코드용. 전체 이동은 mv */
  if (tag === 'user') for (const t of T) if (t !== G.user) { const gm = G.people && G.people[gmOf(t).id]; if (gm) { gm.trust = (gm.trust || 0) + .2; remember(gm.id, 'trade_done', `${T.length}팀 트레이드 체결`); } }
  return Object.assign(lg, { ok: true, msg: `${T.length}팀 트레이드 성사` }); }
function mtPropose(teams, mv, pr = {}) {   /* 사용자 제안: 모든 상대 구단이 동시에 판단. 한 팀이라도 거절하면 무산 */
  const e = mtEval(teams, mv, pr); if (!e.ok) return e;
  if (!e.all) { const no = Object.keys(e.ev).filter(t => !e.ev[t].ok).map(Number); for (const t of no) { const gm = gmOf(t); if (gm && e.ev[t].gain < e.ev[t].need - 4) remember(gm.id, 'trade_lowball', '다자 트레이드에서 부족한 제안'); }
    return { ok: false, no, msg: `${no.map(t => ABBR[t]).join('·')} 단장이 이 구성으로는 받아들이지 않았습니다. 그쪽 몫을 늘리거나 구성을 바꿔 보세요.` }; }
  return mtExec(teams, mv, pr, 'user'); }
