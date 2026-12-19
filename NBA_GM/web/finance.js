'use strict';
/* 구단 재정·시설 투자 (E.6 / B.4). owner.js 다음, logos.js 이전에 로드.
   - 우리 구단의 시즌 수입·지출 원장: 입장권·중계권·스폰서·기타·플레이오프·택스 분배금 / 페이롤·럭셔리 택스·운영비·시설 유지·스카우트·시설 투자.
     수입 규모·시장 규모 지수는 설계 추정값(실측 아님). 럭셔리 택스 요율·분배 방식은 룰/룰_CBA재정.txt(§택스 세율) 기준.
   - 재정 등급(AAA~C)이 다음 시즌 구단주의 페이롤 상한·투자 예산에 반영된다(owner.js).
   - 시설 3종(훈련·의료·경기장): 레벨 1~5, 승격은 구단주 '시설 투자 예산' 안에서만, 공사 기간(다음 시즌 시작에 완료)·노후화·유지비.
     효과 수치는 화면에 직접 공개하지 않고 관측 통계(부상 결장 등)로만 확인한다. 30개 구단 모두 같은 효과식을 쓴다(AI 레벨은 시장 규모·해시로 고정).
   - AI 29개 구단도 같은 식으로 시즌 말 정산(페이롤 표본·공개 성적 기준)하고 재정 등급을 갖는다. 등급은 AI의 페이롤 상한(aiPayCap)·FA 영입·트레이드 평가(급여 덤프 선호/증액 거부)·시설 승격/축소·재정 위기 시 연봉 정리에 반영되며 화면에는 공개하지 않는다.
   - 이 모듈은 주 난수열을 소비하지 않는다(효과는 임계값·배율 보정뿐). */

const MKT = { NYK: 1.5, LAL: 1.5, GSW: 1.4, BOS: 1.3, CHI: 1.3, LAC: 1.25, BKN: 1.25, PHI: 1.2, DAL: 1.15, MIA: 1.1, HOU: 1.1, TOR: 1.1, PHX: 1.05, ATL: 1, DEN: 1, WAS: 1, MIN: .95, DET: .95, ORL: .9, CLE: .9, POR: .9, SAS: .9, SAC: .85, CHA: .85, MIL: .85, IND: .8, UTA: .8, NOP: .8, OKC: .75, MEM: .75 };
const GATE0 = 170, TV0 = 134, SPON0 = 89, OTH0 = 54, OPS0 = 265;     // 평균 구단(시장 1.0, 승률 .5) 기준 M$, 2026-27 물가
const FAC_KEYS = ['train', 'med', 'arena'], FAC_KO = { train: '훈련·육성 시설', med: '의료·재활 센터', arena: '경기장·팬 경험' };
const FAC_COST = { train: [5, 8, 13, 20], med: [5, 8, 13, 20], arena: [12, 20, 32, 48] };           // 레벨 L→L+1 공사비(M$, 2026-27 물가)
const FAC_OPS = { train: [1, 1.6, 2.4, 3.4, 4.6], med: [1, 1.6, 2.4, 3.4, 4.6], arena: [2, 3.2, 4.8, 6.8, 9.2] };   // 레벨별 연 유지비
const FAC_TXT = { train: '어린 선수(주로 25세 이하)의 오프시즌 성장을 돕는다', med: '부상 발생 빈도와 결장 기간을 줄인다', arena: '입장권·스폰서 수입과 팬 여론에 기여한다' };
const FIN_GRADE_KO = { AAA: '재정 최상', AA: '안정', A: '보통', B: '위기', C: '파산 위기' };

const mktOf = t => MKT[TEAMS[t][0]] || 1;
const _facAI = {};
function facAI(t, k) { const key = t + k; if (_facAI[key] == null) _facAI[key] = clamp(Math.round(2.2 + (mktOf(t) - 1) * 2 + (hrand('fac', t, k) - .5) * 1.6), 1, 5); return _facAI[key]; }
const newCur = () => ({ y: G.year, pSum: 0, dSum: 0, n: 0, last: -1, inj: {}, capex: 0, pAI: {}, capexAI: {} });
function ensureFin() {
  if (!G) return null; if (G.fin && (G.fin.fac || G.user == null)) {   /* 무직(휴식) 시즌: 우리 시설 없이 AI 원장만 */
    if (G.user == null) { if (!G.fin.ai) { G.fin.ai = {}; G.fin.aiFac = {}; } return G.fin; }
    if (!G.fin.ai) { G.fin.ai = {}; G.fin.aiFac = {}; } if (!G.fin.cur.pAI) { G.fin.cur.pAI = {}; G.fin.cur.capexAI = {}; } return G.fin; } if (G.user == null) return null; const t = me(), fac = {};
  for (const k of FAC_KEYS) fac[k] = { lvl: facAI(t, k), age: 3, up: null, down: -1 };
  G.fin = { fac, cur: newCur(), hist: [], led: [], ai: {}, aiFac: {} }; return G.fin;
}
const finLog = (kind, text, amt) => { const f = G.fin; f.led.push({ d: dateStr(), y: G.year, kind, text, amt: amt || 0 }); if (f.led.length > 80) f.led.shift(); };
const finAIg = t => { const f = ensureFin(); return f.ai[t] || (f.ai[t] = { grade: 'A', m: 0, y: -1, net: 0, tx: [], bad: 0 }); };
const aiD = (t, k) => { const F = ensureFin().aiFac; return (F[t] || (F[t] = {}))[k] || (F[t][k] = { d: 0, age: 3, up: null }); };
function facLvl(t, k) { if (G && G.user != null && t === me()) return ensureFin().fac[k].lvl; return clamp(facAI(t, k) + aiD(t, k).d, 1, 5); }
function facAge(t, k) { return t === me() ? ensureFin().fac[k].age : aiD(t, k).age; }
function facEff(t, k) {   // 유효 레벨 = 레벨 − 노후화(7년 넘게 개보수하지 않으면 최대 −1)
  if (G && (G.user != null || G.fin)) return facLvl(t, k) - clamp((facAge(t, k) - 7) * .2, 0, 1); return facAI(t, k);
}
const facE = (t, k) => facEff(t, k) - 3;
function facGrow(p) {   // grow() 보정: 훈련 시설 (난수 미사용)
  if (!G || (G.user == null && !G.fin) || typeof p.team !== 'number') return 0; const E = facE(p.team, 'train'); return p.age <= 25 ? E * .15 : p.age <= 28 ? E * .05 : 0;
}
const facInjRate = t => 1 - .04 * facE(t, 'med');
const facInjLen = t => 1 - .05 * facE(t, 'med');

// ── 럭셔리 택스 (룰_CBA재정 §4, 2025-26부터 세율: 구간 크기 캡 연동 — 2026-27 약 $6.064M(추정)
//    일반 1.00/1.25/3.50/4.75, 리피터 3.00/3.25/5.50/6.75, 4구간 초과는 구간마다 +0.50) ──
const TAX_W = 6.064, TAX_R = [1, 1.25, 3.5, 4.75], TAX_RR = [3, 3.25, 5.5, 6.75];
function taxOf(pay, repeater) {
  let over = Math.max(0, pay - P.TAX * price(G.year)), w = TAX_W * price(G.year), t = 0; const R = repeater ? TAX_RR : TAX_R;
  for (let i = 0; over > 1e-9; i++) { const seg = Math.min(over, w), r = i < 4 ? R[i] : R[3] + .5 * (i - 3); t += seg * r; over -= seg; } return t;
}
const finRepeaterAI = t => finAIg(t).tx.slice(-4).filter(Boolean).length >= 3;
const finRepeater = () => { const h = G.fin ? (G.fin.txPrior || []).concat(G.fin.hist.map(x => x.exp.tax > 0)).slice(-4) : []; return h.filter(Boolean).length >= 3; };   /* txPrior: 이직 전 새 구단의 AI 원장 택스 이력 */
function finGrade(m) { return m >= .20 ? 'AAA' : m > .05 ? 'AA' : m >= -.10 ? 'A' : m > -.25 ? 'B' : 'C'; }
const gradeAdj = g => ({ AAA: .03, AA: 0, A: 0, B: -.05, C: -.12 }[g] || 0), gradeInvMul = g => ({ AAA: 1.3, AA: 1.1, A: 1, B: .6, C: .3 }[g] || 1);
const finGradeAdj = () => gradeAdj(G.fin && G.fin.hist.length ? G.fin.hist[G.fin.hist.length - 1].grade : null);
const finInvMul = () => gradeInvMul(G.fin && G.fin.hist.length ? G.fin.hist[G.fin.hist.length - 1].grade : null);

// ── 시즌 원장 ──
function finStatement(o) {   // 우리(기본) 또는 AI(o.t) 구단의 시즌 원장
  const t = o.t != null ? o.t : me(), user = t === me(), k = price(G.year), m = mktOf(t), M = G.metrics, g = o.W + o.L > 0 ? o.W / (o.W + o.L) : .5, stars = G.teams[t].filter(p => p.est >= 82).length, Ea = facE(t, 'arena'), f = ensureFin(), ob = user ? ensureOwner() : null, fan = user ? M.fan : o.fan;
  const tx = user && typeof tixAdj === 'function' ? tixAdj(f, fan, g, Ea) : { gate: 1, oth: 1 };   /* 입장권 가격(tix.js) */
  const rev = { gate: GATE0 * k * m * (.65 + .7 * fan / 100) * (.8 + .4 * g) * (1 + .04 * Ea) * tx.gate, tv: TV0 * k * (.95 + .1 * g), spon: SPON0 * k * Math.pow(m, 1.2) * (.85 + .3 * g) * (1 + .05 * Math.min(3, stars)) * (1 + .03 * Ea),
    oth: OTH0 * k * m * (1 + .08 * Math.min(3, stars)) * tx.oth + (user ? (f.cur.cash || 0) : 0), fw: user ? (f.cur.fw || 0) : 0,   /* fw: 레전드 페어웰 원정 매진(legacy.js) */ po: o.made ? ((o.champ ? 4 : o.round + 1) * 9 + (o.champ ? 15 : 0)) * k * m : 0, dist: o.dist || 0, trc: user ? (f.cur.trc || 0) : ((f.cur.trcAI || {})[t] || 0) };
  const exp = { pay: o.payAvg - (o.deadAvg || 0), dead: o.deadAvg || 0, tax: taxOf(o.payEnd, user ? finRepeater() : finRepeaterAI(t)), ops: OPS0 * k * (.5 + .5 * m) - (typeof stfPay === 'function' ? STF_BASE * k : 0), staff: typeof stfPay === 'function' ? stfPay(t, user) : 0, fac: FAC_KEYS.reduce((a2, q) => a2 + FAC_OPS[q][facLvl(t, q) - 1] * k, 0),
    scout: user ? scoutCost() + (ob ? ob.tripSp : 0) : OWN_ARCH[ownerArchOf(t)].sc * k, capex: user ? f.cur.capex : (f.cur.capexAI[t] || 0), e10: user ? (f.cur.e10 || 0) : 0, osb: user ? (f.cur.osb || 0) : 0, floor: user ? (f.cur.floor || 0) : ((f.cur.floorAI || {})[t] || 0), inc: user ? (f.cur.inc || 0) : 0 };   /* inc: 수상 보너스 지급(awards.js) */
  const gf = typeof lbGF === 'function' ? lbGF() : 1; if (gf < 1) { for (const q of ['gate', 'tv', 'spon', 'oth']) rev[q] *= gf; exp.pay *= gf; exp.tax *= gf; }   /* 직장 폐쇄 단축 시즌: 취소된 경기만큼 수입·연봉·사치세가 줄어든다(labor.js) */
  const R = Object.values(rev).reduce((a2, b2) => a2 + b2, 0), X = Object.values(exp).reduce((a2, b2) => a2 + b2, 0); return { rev, exp, R, X, net: R - X, m: (R - X) / X };
}
/* 날마다 쌓는 페이롤 = 연봉 '연 환산' 합. 시즌 중 계약(투웨이 전환·하드십)은 sal이 이미 일할된 이번 시즌 몫이라, 매일 평균에 그대로 넣으면 두 번 일할된다 → p.pro.f로 되돌린다 */
const payRate = t => payroll(t) + G.teams[t].reduce((a, p) => a + (p.pro && p.pro.y === G.year && p.pro.f > 0 ? p.sal / p.pro.f - p.sal : 0), 0);
function finDay() {   // 정규시즌 하루 한 번: 페이롤 평균·부상 결장 표본
  const f = ensureFin(); if (!f || G.phase !== 'reg' || !G.S) return; const c = f.cur; if (c.last === G.S.day) return; c.last = G.S.day; if (G.user != null) { c.pSum += payRate(me()); c.dSum = (c.dSum || 0) + (typeof deadOf === 'function' ? deadOf(me()) : 0); } c.n++; for (let q = 0; q < 30; q++) c.pAI[q] = (c.pAI[q] || 0) + payRate(q);
  for (const id of Object.keys(G.S.inj)) { const p = findPlayer(+id); if (p && typeof p.team === 'number') c.inj[p.team] = (c.inj[p.team] || 0) + 1; }
}
const finInjStat = () => { const f = ensureFin(), c = f.cur, v = [...Array(30).keys()].map(t => c.inj[t] || 0); return { me: c.inj[me()] || 0, lg: v.reduce((a, b) => a + b, 0) / 30, days: c.n }; };
function finEstimate() {   // 현재 시점 추정 (플레이오프·택스 분배금 제외, 시즌 말에 확정)
  const f = ensureFin(), c = f.cur, S = G.S, r = S && S.rec ? S.rec[me()] : [0, 0];
  return finStatement({ W: r[0], L: r[1], made: false, round: -1, champ: false, payAvg: c.n ? c.pSum / c.n : payroll(me()), deadAvg: c.n ? (c.dSum || 0) / c.n : (typeof deadOf === 'function' ? deadOf(me()) : 0), payEnd: payroll(me()) });
}
function finClose(res) {   // 시즌 말 정산: 확정 원장·등급·구단주 반응
  const f = ensureFin(), c = f.cur, ob = ensureOwner(); if (!f) return; const t = me(), line = P.TAX * price(G.year), payEnd = payroll(t), payAvg = c.n ? c.pSum / c.n : payEnd;
  floorClose(); let pool = 0; const non = []; for (let q = 0; q < 30; q++) { const p = payroll(q); pool += taxOf(p, q === t ? finRepeater() : finRepeaterAI(q)); if (p <= line && !floorMiss(q)) non.push(q); }   /* 개막일 플로어 미달 팀은 택스 분배금 제외 */
  const dist = non.includes(t) ? pool * .5 / non.length : 0, st = finStatement({ W: res.W, L: res.L, made: res.po, round: res.round, champ: res.champ, payAvg, deadAvg: c.n ? (c.dSum || 0) / c.n : (typeof deadOf === 'function' ? deadOf(t) : 0), payEnd, dist }), grade = finGrade(st.m), inj = finInjStat();
  const M = G.metrics, d = clamp(st.m * 10, -4, 2.5), Ea = facE(t, 'arena'); M.owner = clamp(M.owner + d, 0, 100); res.dOwner += d; M.fan = clamp(M.fan + Ea * .5, 0, 100);
  const row = Object.assign({ y: G.year, label: seasonLabel(), grade, inj, pool, W: res.W, L: res.L }, st); f.hist.push(row); if (f.hist.length > 20) f.hist.shift(); res.fin = { grade, net: st.net, m: st.m }; finAIClose(pool, non);
  finLog('season', `${seasonLabel()} 정산: 수입 ${fmt(st.R)} − 지출 ${fmt(st.X)} = ${st.net >= 0 ? '+' : ''}${fmt(st.net)} (${grade})`, st.net);
  const extra = grade === 'C' ? '\n구단 재정이 파산 위기입니다. 구단주가 강제 페이롤 삭감을 요구하며 다음 시즌 페이롤 상한과 시설 투자 예산이 크게 줄어듭니다.' : grade === 'B' ? '\n재정 위기 등급입니다. 구단주가 지출 억제를 요구하며 다음 시즌 예산이 줄어듭니다.' : grade === 'AAA' ? '\n재정이 매우 건전합니다. 구단주가 다음 시즌 예산을 넉넉히 편성할 여지가 생겼습니다.' : '';
  addMsg({ from: '구단주실', title: `${seasonLabel()} 재정 정산 — ${grade}(${FIN_GRADE_KO[grade]})`, body: `수입 ${fmt(st.R)} / 지출 ${fmt(st.X)} → ${st.net >= 0 ? '흑자' : '적자'} ${fmt(Math.abs(st.net))} (지출 대비 ${(st.m * 100).toFixed(1)}%)\n택스 ${fmt(st.exp.tax)}${dist ? ` · 택스 분배금 +${fmt(dist)}` : ''} · 시설 투자 ${fmt(st.exp.capex)}\n구단주 반응: 재정 면에서 신임이 ${dWords(d * 2)}.${extra}` });
  if (M.owner < 20) G.over = true;
}
function finSeason() {   // 새 시즌(프리시즌): 노후화·공사 완료·표본 초기화
  const f = ensureFin(); if (!f) return;
  for (let q = 0; q < 30; q++) { if (q === me()) continue; for (const k of FAC_KEYS) { const x = aiD(q, k); x.age++; if (x.up && x.up.y < G.year) { x.d += x.up.dd; x.age = 0; x.up = null; } } }
  if (f.fac) for (const k of FAC_KEYS) { const x = f.fac[k]; x.age++; x.down = -1;
    if (x.up && (x.up.y < G.year || x.up.ph === 'off')) { x.lvl = x.up.to; x.age = 0; finLog('done', `${FAC_KO[k]} 공사 완료: 레벨 ${x.lvl}`); addMsg({ from: '운영팀', title: `${FAC_KO[k]} 공사 완료`, body: `${FAC_KO[k]}이(가) 레벨 ${x.lvl}로 개선됐습니다. ${FAC_TXT[k]}.` }); x.up = null; } }
  const osOff = f.cur.osbOff || 0; f.cur = newCur(); if (osOff) f.cur.osb = osOff;   /* 오프시즌 해외 바이아웃은 합류 시즌 지출로 */
  finAISeason();
}

// ── AI 구단 재정·시설 ──
const AI_FAC_PRI = { win: ['med', 'train', 'arena'], penny: ['train', 'med', 'arena'], data: ['train', 'med', 'arena'], legacy: ['arena', 'train', 'med'], pat: ['train', 'med', 'arena'], media: ['arena', 'med', 'train'] };
function finAIClose(pool, non) {   // 시즌 말: AI 29개 구단 원장·등급 (공개 성적·페이롤 표본만 사용)
  const S = G.S, po = G.po, c = G.fin.cur;
  for (let q = 0; q < 30; q++) { if (q === me()) continue; const r = S.rec[q], W = r[0], L = r[1], pay = payroll(q), made = po.seeds.E.includes(q) || po.seeds.W.includes(q); let round = -1;
    if (made) { round = 0; for (const s of po.series) if (s.w === q) round = Math.max(round, s.round + 1); }
    const st = finStatement({ t: q, W, L, made, round, champ: po.champ === q, payAvg: c.n && c.pAI[q] ? c.pAI[q] / c.n : pay, payEnd: pay, fan: clamp(50 + (W - 41) * .7 + (mktOf(q) - 1) * 12, 10, 95), dist: non.includes(q) ? pool * .5 / non.length : 0 }), a = finAIg(q), grade = finGrade(st.m);
    a.grade = grade; a.m = st.m; a.net = st.net; a.y = G.year; a.tx.push(st.exp.tax > 0); if (a.tx.length > 6) a.tx.shift(); a.bad = grade === 'B' || grade === 'C' ? (a.bad || 0) + 1 : 0; }
}
function aiPayCap(t, yi) {   // AI 구단주가 허용하는 페이롤 한도: 성향 + 최근 재정 등급 (비공개)
  const A = OWN_ARCH[ownerArchOf(t)], y = yi == null ? G.year : yi, g = clamp(A.base + (A.flex - .3) * .1 + gradeAdj(G.fin && G.fin.ai && G.fin.ai[t] ? G.fin.ai[t].grade : 'A'), .35, A.cap);
  return Math.min(P.AP2 * price(y) * .995, (P.CAP + (P.AP2 - P.CAP) * g) * price(y));
}
function aiFinAdj(t, inP, outP) {   // 트레이드 평가 보정: 증액 거부·재정 압박 팀의 급여 덤프 선호
  if (!G || G.user == null || t === me()) return null; const dPay = inP.reduce((a, p) => a + p.sal, 0) - outP.reduce((a, p) => a + p.sal, 0), a = finAIg(t), pay = payroll(t), after = pay + dPay, tax = P.TAX * price(G.year);
  let adj = 0; const w = a.grade === 'C' ? [.6, .4] : a.grade === 'B' ? [.35, .2] : [0, 0]; adj += dPay > 0 ? -w[0] * dPay : w[1] * -dPay;
  if (OWN_ARCH[ownerArchOf(t)].sens >= 1.5 && after > tax && pay <= tax) adj -= .25 * (after - tax);
  return { block: dPay > 1e-9 && after > aiPayCap(t) + 1e-9, adj, dPay };
}
function finAIRest() {   // 무직(휴식) 시즌 말: 30구단 AI 원장만 정산
  const f = ensureFin(); if (!f) return; const line = P.TAX * price(G.year); let pool = 0; const non = [];
  floorClose(); for (let q = 0; q < 30; q++) { const p = payroll(q); pool += taxOf(p, finRepeaterAI(q)); if (p <= line && !floorMiss(q)) non.push(q); } finAIClose(pool, non); f.cur = newCur();
}
function finAISeason() {   // 프리시즌: AI 시설 승격/축소 결정, 재정 위기 팀 연봉 정리
  const k = price(G.year), c = G.fin.cur;
  for (let q = 0; q < 30; q++) { if (q === me()) continue; const a = finAIg(q); if (a.fsY === G.year) continue; a.fsY = G.year; const arch = ownerArchOf(q), A = OWN_ARCH[arch], mul = gradeInvMul(a.grade), budget = A.inv * mul * k, ok = a.grade === 'AAA' || a.grade === 'AA' || (a.grade === 'A' && arch !== 'penny');
    if (ok && hrand('aiup', q, G.year) < .6) { for (const kk of AI_FAC_PRI[arch]) { const x = aiD(q, kk), lvl = facLvl(q, kk); if (x.up || lvl >= 5) continue; const cost = facCost(kk, lvl);
        if (cost <= budget + 1e-9) { x.up = { y: G.year, dd: 1 }; c.capexAI[q] = (c.capexAI[q] || 0) + cost; if (kk === 'arena') say(`[리그] ${teamName(q)} 경기장 리노베이션 착공`); break; } } }
    else if (a.grade === 'C' && a.bad >= 2 && hrand('aidown', q, G.year) < .7) { const kk = FAC_KEYS.filter(z => facLvl(q, z) > 1 && !aiD(q, z).up).sort((x, y) => FAC_OPS[y][facLvl(q, y) - 1] - FAC_OPS[x][facLvl(q, x) - 1])[0]; if (kk) aiD(q, kk).d--; }
    const R = G.teams[q]; if (a.grade === 'C' && R.length >= 14 && payroll(q) > aiPayCap(q)) {   // 강제 페이롤 삭감
      const cand = R.slice().sort((x, y) => x.est - y.est).slice(0, 6).sort((x, y) => y.sal - x.sal)[0]; if (cand && cand.sal > 3 * k) { const ye = cand.years; cutPlayer(q, cand, { stretch: ye >= 2 }); say(`[재정] ${teamName(q)}, 재정 압박으로 연봉 정리 — ${cand.name} 방출`); } } }
}

// ── 시설 승격·축소 ──
const facCost = (k, lvl) => FAC_COST[k][lvl - 1] * price(G.year);
function facUpgrade(k) {
  const f = ensureFin(), ob = ensureOwner(); if (!f || !FAC_KEYS.includes(k)) return { ok: false, msg: '시설을 선택하세요.' }; const x = f.fac[k];
  if (G.over) return { ok: false, msg: '더 이상 단장이 아닙니다.' }; if (x.up) return { ok: false, msg: `${FAC_KO[k]}은(는) 이미 레벨 ${x.up.to} 공사 중입니다.` }; if (x.lvl >= 5) return { ok: false, msg: '이미 최고 레벨입니다.' };
  const cost = facCost(k, x.lvl), left = ob.inv - ob.invSp;
  if (cost > left + 1e-9) return { ok: false, msg: `시설 투자 예산 부족: 공사비 ${fmt(cost)} > 남은 예산 ${fmt(Math.max(0, left))} (연 ${fmt(ob.inv)}). 구단주 면담에서 시설·의료 투자 예산 증액을 요청할 수 있습니다.` };
  x.up = { to: x.lvl + 1, y: G.year, ph: G.phase }; ob.invSp = Math.round((ob.invSp + cost) * 100) / 100; f.cur.capex += cost;
  finLog('capex', `${FAC_KO[k]} 레벨 ${x.lvl}→${x.up.to} 착공 (${fmt(cost)})`, -cost); say(`[시설] ${FAC_KO[k]} 레벨 ${x.up.to} 공사 시작 (${fmt(cost)})`, 'trade');
  return { ok: true, msg: `${FAC_KO[k]} 레벨 ${x.up.to} 공사를 시작했습니다. 공사비 ${fmt(cost)}, 다음 시즌 시작에 완료됩니다.` };
}
function facDowngrade(k) {   // 운영 축소: 즉시 반영, 환불 없음, 같은 시설은 시즌당 1회
  const f = ensureFin(); if (!f || !FAC_KEYS.includes(k)) return { ok: false, msg: '시설을 선택하세요.' }; const x = f.fac[k];
  if (x.lvl <= 1) return { ok: false, msg: '더 줄일 수 없습니다.' }; if (x.up) return { ok: false, msg: '공사 중에는 줄일 수 없습니다.' }; if (x.down === G.year) return { ok: false, msg: '이번 시즌엔 이미 이 시설을 줄였습니다.' };
  x.lvl--; x.down = G.year; finLog('down', `${FAC_KO[k]} 레벨 ${x.lvl + 1}→${x.lvl} 운영 축소(환불 없음)`);
  return { ok: true, msg: `${FAC_KO[k]}을(를) 레벨 ${x.lvl}로 축소했습니다. 유지비가 줄지만 투자한 공사비는 돌아오지 않습니다.` };
}
if (typeof module !== 'undefined') module.exports = { taxOf, finGrade };

// ── 샐러리 플로어 (룰_CBA재정 §플로어, 현행 CBA: 캡의 90% · 정규시즌 개막일 기준) ──
//   개막일에 플로어 아래인 팀: ① 부족분을 그 자리에서 리그에 낸다(환급 없음, 리그가 전체 선수에게 연봉 비례로 나눠 줌 — 구단 수입 아님)
//   ② 그 시즌 택스 분배금을 받지 못한다 ③ 부족분만큼 캡 홀드가 생겨 페이롤이 플로어를 넘을 때까지 캡 공간으로 쓰지 못한다.
//   시즌 말 페이롤이 개막 때보다 더 아래로 내려가 있으면 그 추가 부족분을 또 낸다(개막 때 넘었던 팀이 내려간 경우도 부족분 전액).
const FLOOR_R = .9;
const floorNow = () => FLOOR_R * capNow();
const floorBook = () => G.floorY && G.floorY.y === G.year ? G.floorY : null;
const floorMiss = t => { const F = floorBook(); return !!(F && F.sf[t] > 0); };
function floorPay(t, amt, when) {
  const f = ensureFin(); if (!f || !(amt > 0)) return;
  if (G.user != null && t === me()) { f.cur.floor = (f.cur.floor || 0) + amt; finLog('floor', `샐러리 플로어 미달금(${when}) ${fmt(amt)} 리그 납부`, -amt); }
  else { const o = f.cur.floorAI || (f.cur.floorAI = {}); o[t] = (o[t] || 0) + amt; }
}
function floorFill(t) {   // AI 개막 직전: 플로어 아래면 남은 FA와 1년 계약을 맺어 메운다(실제로 미달 팀은 1년 웃돈 계약·연봉 흡수로 채운다). 난수 미사용
  if (t === G.user) return 0; const R = G.teams[t], fl = floorNow(), cap = capNow(); let n = 0, cut = 0;
  /* 15명이 꽉 찼고 부족분이 크면(캡의 2% 초과) 최저 연봉 최하위 1명을 방출하고 채운다 — 방출 연봉은 데드캡으로 페이롤에 남으므로 플로어 계산에서 손해가 없다 */
  if (R.length >= 15 && fl - payroll(t) > .02 * cap && typeof cutPlayer === 'function') { const c = R.filter(p => !(p.rookie && p.pick && p.pick <= 30) && !p.tw && !p.td && !isCore(t, p) && minExcOk(p)).sort((a, b) => a.est - b.est)[0];
    if (c) { cutPlayer(t, c, { kind: 'cut' }); cut = 1; say(`[로스터] ${teamName(t)}, 샐러리 플로어를 맞추려 ${c.name} 방출`); } }
  while (R.length < 15 && n < 2) { const gap = fl - payroll(t); if (gap <= 1e-9) break; const room = cap - payroll(t), slots = Math.min(2 - n, 15 - R.length);
    const base = p => Math.max(minHit(p, G.year, 1), marketOffer(p, G.year).sal), c = G.fa.filter(p => p.age < 35 && !p.slHold && !p.tw && !p.td && base(p) <= room).sort((a, b) => b.est - a.est)[0]; if (!c) break;
    const sal = Math.min(room, Math.max(base(c), Math.min(gap / slots, .3 * cap)));
    G.fa.splice(G.fa.indexOf(c), 1); Object.assign(c, { team: t, sal, years: 1, sched: null, opt: null, ext: null }); R.push(c); if (typeof markFA === 'function') markFA(c, t); n++;
    say(`[계약] ${teamName(t)}, 샐러리 플로어를 맞추려 ${c.name}와 1년 ${fmt(sal)} 계약`, 'trade'); }
  if (n) assignRoles(t); return n;
}
function floorOpen() {   // 정규시즌 개막: 개막 페이롤 기록, 미달 팀 부족분 납부
  const fl = floorNow(), F = G.floorY = { y: G.year, fl, op: {}, sf: {}, sf2: {}, done: false };
  for (let t = 0; t < 30; t++) { const p = payroll(t); F.op[t] = p; if (p < fl - 1e-9) { F.sf[t] = fl - p; floorPay(t, fl - p, '개막'); say(`[CBA] ${teamName(t)}, 샐러리 플로어 미달로 부족분 ${fmt(fl - p)} 납부 · 택스 분배금 제외`, 'trade'); } }
  if (G.user != null && F.sf[me()] > 0) addMsg({ from: '재정팀', title: '샐러리 플로어 미달', body: `개막일 페이롤 ${fmt(F.op[me()])}이 플로어 ${fmt(fl)}(캡의 90%)보다 ${fmt(F.sf[me()])} 적습니다.\n· 부족분 ${fmt(F.sf[me()])}을 리그에 냈습니다(환급 없음).\n· 이번 시즌 택스 분배금을 받지 못합니다.\n· 페이롤이 플로어를 넘을 때까지 부족분만큼 캡 홀드가 남습니다.\n· 시즌 말 페이롤이 지금보다 더 낮으면 추가 부족분을 또 냅니다.` });
}
function floorHold(t) { const F = floorBook(); return F && G.phase === 'reg' && F.sf[t] > 0 && payroll(t) < F.fl - 1e-9 ? F.sf[t] : 0; }
function floorClose() {   // 시즌 말(정산 직전): 개막 때보다 더 내려간 만큼 추가 납부
  const F = floorBook(); if (!F || F.done) return; F.done = true;
  for (let t = 0; t < 30; t++) { const owe = Math.max(0, F.fl - payroll(t)) - (F.sf[t] || 0); if (owe > 1e-6) { F.sf2[t] = owe; floorPay(t, owe, '시즌 말'); } }
}

// ── 트레이드 현금 (룰_트레이드FA §현금, 2025-26 한 해 보내기 $7,964,000·받기 $7,964,000 따로 = 캡의 약 5.15%) ──
//   리그 해(7월 1일, 게임은 드래프트 뒤 연도 전환)마다 초기화. 2차 에이프런 위(거래 뒤 기준) 팀은 현금을 보낼 수 없다.
const CASH_V = .5;   /* AI가 현금 $1M(물가 보정)을 보는 가치: 연봉 덜기와 같은 비율. 실제 2라운드 매입가($1.5~2.5M)와 순번 가치표(38번 1.6 · 56번 1.0)가 맞물린다 */
const CASH_R = 7.964 / 154.647, CASH_NOM_R = .11 / 154.647, CASH_SWEET_R = 3.5 / 154.647;   /* 명목 $110K(받는 팀이 주는 '대가') · 얹는 현금은 실제 최대 $3.5M 수준 */
const fmtC = x => x < .995 ? `$${Math.round(x * 1000)}K` : '$' + x.toFixed(2) + 'M';
const cashLim = () => CASH_R * capNow(), cashNom = () => Math.round(CASH_NOM_R * capNow() * 1000) / 1000;
const cashBook = () => G.cashY && G.cashY.y === G.year ? G.cashY : (G.cashY = { y: G.year, s: {}, r: {} });
const cashRoom = (t, k) => Math.max(0, cashLim() - (cashBook()[k][t] || 0));
function cashMove(from, to, amt) {   // 거래 성사 뒤: 한도 장부 + 구단 원장(받은 쪽 +, 보낸 쪽 −)
  if (!(amt > 0)) return; const B = cashBook(); B.s[from] = (B.s[from] || 0) + amt; B.r[to] = (B.r[to] || 0) + amt; const f = ensureFin(); if (!f) return;
  for (const [t, v] of [[from, -amt], [to, amt]]) { if (G.user != null && t === me()) { f.cur.trc = (f.cur.trc || 0) + v; finLog('trade', `트레이드 현금 ${v > 0 ? '받음' : '보냄'} ${fmtC(amt)} (${ABBR[v > 0 ? from : to]})`, v); } else { const o = f.cur.trcAI || (f.cur.trcAI = {}); o[t] = (o[t] || 0) + v; } }
}
