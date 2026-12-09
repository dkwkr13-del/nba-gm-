'use strict';
/* 구단 재정·시설 투자 (E.6 / B.4). owner.js 다음, logos.js 이전에 로드.
   - 우리 구단의 시즌 수입·지출 원장: 입장권·중계권·스폰서·기타·플레이오프·택스 분배금 / 페이롤·럭셔리 택스·운영비·시설 유지·스카우트·시설 투자.
     수입 규모·시장 규모 지수는 설계 추정값(실측 아님). 럭셔리 택스 요율·분배 방식은 룰/룰_CBA재정.txt(§택스 세율) 기준.
   - 재정 등급(AAA~C)이 다음 시즌 구단주의 페이롤 상한·투자 예산에 반영된다(owner.js).
   - 시설 3종(훈련·의료·경기장): 레벨 1~5, 승격은 구단주 '시설 투자 예산' 안에서만, 공사 기간(다음 시즌 시작에 완료)·노후화·유지비.
     효과 수치는 화면에 직접 공개하지 않고 관측 통계(부상 결장 등)로만 확인한다. 30개 구단 모두 같은 효과식을 쓴다(AI 레벨은 시장 규모·해시로 고정).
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
function ensureFin() {
  if (!G || G.user == null) return null; if (G.fin && G.fin.fac) return G.fin; const t = me(), fac = {};
  for (const k of FAC_KEYS) fac[k] = { lvl: facAI(t, k), age: 3, up: null, down: -1 };
  G.fin = { fac, cur: { y: G.year, pSum: 0, n: 0, last: -1, inj: {}, capex: 0 }, hist: [], led: [] }; return G.fin;
}
const finLog = (kind, text, amt) => { const f = G.fin; f.led.push({ d: dateStr(), y: G.year, kind, text, amt: amt || 0 }); if (f.led.length > 80) f.led.shift(); };
function facEff(t, k) {   // 유효 레벨 = 레벨 − 노후화(7년 넘게 개보수하지 않으면 최대 −1)
  if (G && G.user != null && t === me()) { const f = ensureFin().fac[k]; return f.lvl - clamp((f.age - 7) * .2, 0, 1); } return facAI(t, k);
}
const facE = (t, k) => facEff(t, k) - 3;
function facGrow(p) {   // grow() 보정: 훈련 시설 (난수 미사용)
  if (!G || G.user == null || typeof p.team !== 'number') return 0; const E = facE(p.team, 'train'); return p.age <= 25 ? E * .15 : p.age <= 28 ? E * .05 : 0;
}
const facInjRate = t => 1 - .04 * facE(t, 'med');
const facInjLen = t => 1 - .05 * facE(t, 'med');

// ── 럭셔리 택스 (룰_CBA재정: 5M 구간 1.50/1.75/2.50/3.25, 20M 초과 3.75 + 5M당 0.50, 리피터 +1.00) ──
function taxOf(pay, repeater) {
  let over = Math.max(0, pay - P.TAX * price(G.year)), w = 5 * price(G.year), t = 0; const R = [1.5, 1.75, 2.5, 3.25];
  for (let i = 0; over > 1e-9; i++) { const seg = Math.min(over, w), r = i < 4 ? R[i] : 3.75 + .5 * (i - 4); t += seg * (r + (repeater ? 1 : 0)); over -= seg; } return t;
}
const finRepeater = () => { const h = G.fin ? G.fin.hist.slice(-4) : []; return h.filter(x => x.exp.tax > 0).length >= 3; };
function finGrade(m) { return m >= .20 ? 'AAA' : m > .05 ? 'AA' : m >= -.10 ? 'A' : m > -.25 ? 'B' : 'C'; }
const finGradeAdj = () => { const h = G.fin && G.fin.hist.length ? G.fin.hist[G.fin.hist.length - 1].grade : null; return { AAA: .03, AA: 0, A: 0, B: -.05, C: -.12 }[h] || 0; };
const finInvMul = () => { const h = G.fin && G.fin.hist.length ? G.fin.hist[G.fin.hist.length - 1].grade : null; return { AAA: 1.3, AA: 1.1, A: 1, B: .6, C: .3 }[h] || 1; };

// ── 시즌 원장 ──
function finStatement(o) {
  const t = me(), k = price(G.year), m = mktOf(t), M = G.metrics, g = o.W + o.L > 0 ? o.W / (o.W + o.L) : .5, stars = G.teams[t].filter(p => p.est >= 82).length, Ea = facE(t, 'arena'), f = ensureFin(), ob = ensureOwner();
  const rev = { gate: GATE0 * k * m * (.65 + .7 * M.fan / 100) * (.8 + .4 * g) * (1 + .04 * Ea), tv: TV0 * k * (.95 + .1 * g), spon: SPON0 * k * Math.pow(m, 1.2) * (.85 + .3 * g) * (1 + .05 * Math.min(3, stars)) * (1 + .03 * Ea),
    oth: OTH0 * k * m * (1 + .08 * Math.min(3, stars)), po: o.made ? ((o.champ ? 4 : o.round + 1) * 9 + (o.champ ? 15 : 0)) * k * m : 0, dist: o.dist || 0 };
  const exp = { pay: o.payAvg, tax: taxOf(o.payEnd, finRepeater()), ops: OPS0 * k * (.5 + .5 * m), fac: FAC_KEYS.reduce((a, q) => a + FAC_OPS[q][f.fac[q].lvl - 1] * k, 0), scout: scoutCost() + (ob ? ob.tripSp : 0), capex: f.cur.capex };
  const R = Object.values(rev).reduce((a, b) => a + b, 0), X = Object.values(exp).reduce((a, b) => a + b, 0); return { rev, exp, R, X, net: R - X, m: (R - X) / X };
}
function finDay() {   // 정규시즌 하루 한 번: 페이롤 평균·부상 결장 표본
  const f = ensureFin(); if (!f || G.phase !== 'reg' || !G.S) return; const c = f.cur; if (c.last === G.S.day) return; c.last = G.S.day; c.pSum += payroll(me()); c.n++;
  for (const id of Object.keys(G.S.inj)) { const p = findPlayer(+id); if (p && typeof p.team === 'number') c.inj[p.team] = (c.inj[p.team] || 0) + 1; }
}
const finInjStat = () => { const f = ensureFin(), c = f.cur, v = [...Array(30).keys()].map(t => c.inj[t] || 0); return { me: c.inj[me()] || 0, lg: v.reduce((a, b) => a + b, 0) / 30, days: c.n }; };
function finEstimate() {   // 현재 시점 추정 (플레이오프·택스 분배금 제외, 시즌 말에 확정)
  const f = ensureFin(), c = f.cur, S = G.S, r = S && S.rec ? S.rec[me()] : [0, 0];
  return finStatement({ W: r[0], L: r[1], made: false, round: -1, champ: false, payAvg: c.n ? c.pSum / c.n : payroll(me()), payEnd: payroll(me()) });
}
function finClose(res) {   // 시즌 말 정산: 확정 원장·등급·구단주 반응
  const f = ensureFin(), c = f.cur, ob = ensureOwner(); if (!f) return; const t = me(), line = P.TAX * price(G.year), payEnd = payroll(t), payAvg = c.n ? c.pSum / c.n : payEnd;
  let pool = 0; const non = []; for (let q = 0; q < 30; q++) { const p = payroll(q); pool += q === t ? taxOf(p, finRepeater()) : taxOf(p, false); if (p <= line) non.push(q); }
  const dist = non.includes(t) ? pool * .5 / non.length : 0, st = finStatement({ W: res.W, L: res.L, made: res.po, round: res.round, champ: res.champ, payAvg, payEnd, dist }), grade = finGrade(st.m), inj = finInjStat();
  const M = G.metrics, d = clamp(st.m * 10, -4, 2.5), Ea = facE(t, 'arena'); M.owner = clamp(M.owner + d, 0, 100); res.dOwner += d; M.fan = clamp(M.fan + Ea * .5, 0, 100);
  const row = Object.assign({ y: G.year, label: seasonLabel(), grade, inj, pool, W: res.W, L: res.L }, st); f.hist.push(row); if (f.hist.length > 20) f.hist.shift(); res.fin = { grade, net: st.net, m: st.m };
  finLog('season', `${seasonLabel()} 정산: 수입 ${fmt(st.R)} − 지출 ${fmt(st.X)} = ${st.net >= 0 ? '+' : ''}${fmt(st.net)} (${grade})`, st.net);
  const extra = grade === 'C' ? '\n구단 재정이 파산 위기입니다. 구단주가 강제 페이롤 삭감을 요구하며 다음 시즌 페이롤 상한과 시설 투자 예산이 크게 줄어듭니다.' : grade === 'B' ? '\n재정 위기 등급입니다. 구단주가 지출 억제를 요구하며 다음 시즌 예산이 줄어듭니다.' : grade === 'AAA' ? '\n재정이 매우 건전합니다. 구단주가 다음 시즌 예산을 넉넉히 편성할 여지가 생겼습니다.' : '';
  addMsg({ from: '구단주실', title: `${seasonLabel()} 재정 정산 — ${grade}(${FIN_GRADE_KO[grade]})`, body: `수입 ${fmt(st.R)} / 지출 ${fmt(st.X)} → ${st.net >= 0 ? '흑자' : '적자'} ${fmt(Math.abs(st.net))} (지출 대비 ${(st.m * 100).toFixed(1)}%)\n택스 ${fmt(st.exp.tax)}${dist ? ` · 택스 분배금 +${fmt(dist)}` : ''} · 시설 투자 ${fmt(st.exp.capex)}\n구단주 신뢰 ${d >= 0 ? '+' : ''}${d.toFixed(1)}${extra}` });
  if (M.owner < 20) G.over = true;
}
function finSeason() {   // 새 시즌(프리시즌): 노후화·공사 완료·표본 초기화
  const f = ensureFin(); if (!f) return;
  for (const k of FAC_KEYS) { const x = f.fac[k]; x.age++; x.down = -1;
    if (x.up && (x.up.y < G.year || x.up.ph === 'off')) { x.lvl = x.up.to; x.age = 0; finLog('done', `${FAC_KO[k]} 공사 완료: 레벨 ${x.lvl}`); addMsg({ from: '운영팀', title: `${FAC_KO[k]} 공사 완료`, body: `${FAC_KO[k]}이(가) 레벨 ${x.lvl}로 개선됐습니다. ${FAC_TXT[k]}.` }); x.up = null; } }
  f.cur = { y: G.year, pSum: 0, n: 0, last: -1, inj: {}, capex: 0 };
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
