'use strict';
/* FA 시장 (2026-12-15 사용자 요청: "팀 기조마다 선수가치 다르게 평가 · 선수들도 성향에 따라 결정(돈·우승·주전 등) · 딸깍 느낌 없이 며칠 텀 두고 결정")
   ─ 오프시즌 FA는 즉시 계약이 아니다. AI 구단은 하루 한 명씩 제안을 내고, 금액은 구단 방향·재정 목표로 달라진다(faTeamVal).
   ─ 선수는 들어온 제안(우리 제안 포함)을 성향 가중치(faPref: 돈·우승·역할·의리·시장·안정)로 비교해 며칠 안에 고른다.
     가장 큰 금액이 늘 이기지는 않는다. 우승 욕심이 큰 베테랑은 덜 받고 강팀으로, 역할을 중시하는 선수는 주전 자리가 있는 팀으로 간다.
     스타일수록 시장을 더 지켜본다(실제 7월 초 대형 계약 대부분은 시장이 열린 뒤 1~3일 안에 합의).
   ─ 우리 구단 재계약 대상(G.pending)도 첫날부터 다른 구단 제안을 받는다(실제 UFA와 같다, 2023 CBA — 원소속 구단 우선권 없음).
     QO를 낸 제한적 FA는 오퍼시트·매칭 그대로(rookie.js). QO 대상(루키 계약 만료)은 QO를 낼 시간을 주려고 3일째부터 제안을 받는다.
   ─ 진행: 'off' 1~5일에 하루 한 차례(faTick), 6일째(프리시즌 시작, startPre)에 남은 시장을 한꺼번에 정리(faClose).
     번인(summarySeason → offseasonRest(true))은 같은 규칙을 지연 없이 바로 돌린다.
   ─ AI 연장(faExtPlan): 시장을 닫을 때 루키 스케일 마지막 해 선수·계약 마지막 해 베테랑 중 일부와 연장한다(실제 해마다 루키 연장 약 10건, 베테랑 연장 15~25건).
     프리시즌 날짜에 나눠 발표한다.
   ─ 주 난수열(RNG.s) 대신 hrand를 쓴다(같은 시드면 같은 결과). 성향 값·점수는 화면에 숫자로 내지 않는다(카드에는 등급 범위만, faPrefCard). */

const FA_DAYS = 5;
const FA_ON = () => !!G && !!G.fam && G.fam.open;

/* 선수 성향: 계약 결정 가중치(합 1). chTraits의 금전·우승·자존심·의리·관심 욕구·안정 축과 나이에서 나온다.
   실제 FA 설문·보도(돈이 가장 큰 기준, 30대는 우승·기간, 젊은 선수는 역할)를 본뜬 설계 추정. */
function faPref(p) {
  const T = chTraits(p), a = p.age || 27;
  const w = { money: .34 + .5 * (T.money - .5), win: .17 + .45 * (T.winning - .5) + (a >= 31 ? .12 : a >= 28 ? .05 : 0), role: .19 + .4 * (T.ego - .5) + (a <= 26 ? .05 : 0) - (a >= 33 ? .08 : 0),
    loyal: .1 + .35 * (T.loyalty - .5), market: .06 + .25 * (T.media - .5), secure: .12 + .35 * (T.security - .5) + (a >= 30 ? .08 : 0) };
  let s = 0; for (const k in w) { w[k] = Math.max(.02, w[k]); s += w[k]; } for (const k in w) w[k] /= s; return w;
}
const FA_PK = ['money', 'win', 'role', 'loyal', 'market', 'secure'];
const FA_PK_KO = { money: '금액', win: '우승 가능성', role: '역할·출전 시간', loyal: '정든 팀', market: '큰 시장', secure: '계약 기간' };

/* 구단 방향별 가치(금액 배율): 우승 도전 팀은 당장 뛸 베테랑에, 리빌딩 팀은 젊은 선수에 더 낸다. 택스를 줄이려는 팀은 덜 낸다. */
function faTeamVal(t, p) {
  let v = 1; const g = typeof aiGoalOf === 'function' && typeof AIPL_ON !== 'undefined' && AIPL_ON && t !== G.user ? aiGoalOf(t) : null;
  if (g) { const d = g.dir, ready = p.est >= 72 && p.age >= 26, young = p.age <= 24;
    if (d === 'contend' || d === 'winnow') v *= ready ? (d === 'winnow' ? 1.09 : 1.06) : young && p.est < 72 ? .88 : 1;
    else if (d === 'rebuild' || d === 'tank') v *= young ? 1.06 : p.age >= 30 ? .8 : .93;
    if (g.fin === 'tax' || g.fin === 'apron') v *= .93; else if (g.fin === 'spend') v *= 1.04; else if (g.fin === 'flex' && p.age >= 28) v *= .95; }
  return v * (.97 + .06 * hrand('ftv', t, p.id, G.year));
}

// ── 제안 비교 ──
function faCtx() { const c = G._famc; if (c && c.k === faCtxKey()) return c;
  const r = {}, ts = Object.keys(G.teams).map(Number); for (const t of ts) r[t] = typeof ratingEst === 'function' ? ratingEst(t) : teamRating(t);
  const m = ts.reduce((a, t) => a + r[t], 0) / ts.length, s = Math.sqrt(ts.reduce((a, t) => a + (r[t] - m) ** 2, 0) / ts.length) || 1, z = {}; for (const t of ts) z[t] = clamp((r[t] - m) / s / 1.6, -1, 1);
  Object.defineProperty(G, '_famc', { value: { k: faCtxKey(), z }, writable: true, configurable: true, enumerable: false }); return G._famc; }
const faCtxKey = () => `${G.year}|${G.phase}|${G.t}|${Object.values(G.teams).reduce((a, R) => a + R.length, 0)}`;
function faRoleVal(t, p) { const n = (G.teams[t] || []).filter(q => q.id !== p.id && q.est > p.est).length; return n <= 1 ? 1 : n <= 4 ? .7 : n <= 7 ? .1 : n <= 9 ? -.4 : -1; }
const faRoleWant = p => p.est >= 80 ? .7 : p.est >= 74 ? .1 : -.4;
/* 제안 o={t, sal, yrs} 의 선수 쪽 효용. 항목별 값도 돌려준다(이유 설명용). */
function faUtil(p, o, W) {
  W = W || faPref(p); const ask = p.sal > 0 ? p.sal : marketEst(p, G.year).sal, m = o.sal / ask, C = faCtx(), ab = typeof ABBR !== 'undefined' ? ABBR[o.t] : null;
  const x = { money: clamp((m - 1) * 4, -2, 1.5), win: C.z[o.t] || 0, role: clamp(faRoleVal(o.t, p) - faRoleWant(p), -1.4, .6),
    loyal: p.faFrom != null && p.faFrom === o.t ? 1 : 0, market: typeof MKT !== 'undefined' && ab && MKT[ab] ? clamp((MKT[ab] - 1.05) / .45, -1, 1) : 0, secure: clamp((o.yrs - 2.5) / 2, -1, 1) };
  let u = 0; for (const k of FA_PK) u += W[k] * x[k];
  u += (typeof achFit === 'function' && o.t !== G.user ? achFit(o.t, p).v * .05 : 0) + (hrand('fau', p.id, o.t, G.year) - .5) * .2;
  return { u, x, m };
}
/* 이 제안을 받아들일 만한가: 금액이 요구의 바닥(시장이 길어질수록 낮아짐)을 넘거나, 돈 말고 다른 점이 충분히 좋을 때 */
function faAccept(p, o, U, stage) { const floor = [.94, .88, .8, .62, .45][Math.min(4, stage)], W = faPref(p);
  const other = FA_PK.filter(k => k !== 'money').reduce((a, k) => a + W[k] * U.x[k], 0) / Math.max(.2, 1 - W.money); return U.m >= floor - .12 * clamp(other, -1, 1); }

// ── 시장 상태 ──
function faPool(y) { const L = G.fa.slice(); if (G.user != null && G.fam && G.fam.own !== false) for (const p of G.pending) { if (p.rfa) continue; if (p.rkExp && (G.fam.d || 0) < 3) continue; L.push(p); } return L.sort((a, b) => b.est - a.est); }
function faOffs(pid) { const O = G.fam && G.fam.off; return O ? O[pid] || (O[pid] = []) : []; }
function faTeamOpen(t) { const O = G.fam.off; let n = 0; for (const k in O) if (O[k].some(o => o.t === t)) n++; return n; }
function faUserOffer(p) { const o = typeof waitFor === 'function' ? waitFor(p.id) : null; if (!o) return null; const T = o.T || { sal: o.sal, yrs: o.yrs }; return { st: o.st, o, t: G.user, sal: T.sal, yrs: T.yrs }; }
/* 시장 열기: offseasonRest에서 AI 재계약 결정 뒤 */
function faOpen(y, inst) {
  G.fam = { y, d: 0, open: true, inst: !!inst, off: {}, log: [], seen: {} };
  for (const p of G.fa) if (p.faFrom == null) p.faFrom = p.exT != null && p.exY === y ? p.exT : null;
  for (const p of G.pending) p.faFrom = G.user;
  if (inst) { faRunAll(y); faClose(true); }
}
/* 한 차례: AI 구단 제안 → 선수 결정. stage 0~4(늦을수록 구단은 요구보다 낮게 부르고 선수는 낮은 제안도 받는다). 반환: 이번 차례 계약 수 */
function faRound(y, stage, inst) {
  const F = G.fam, ts = Object.keys(G.teams).map(Number).sort((a, b) => (G.wins[a] || 0) - (G.wins[b] || 0)), pool = faPool(y); let made = 0, signed = 0;
  for (const t of ts) {
    const R = G.teams[t], need = (typeof aiStdTarget === 'function' ? aiStdTarget(t, y) : 15) - R.length; if (t === G.user || need <= 0 || faTeamOpen(t) >= Math.min(2, need)) continue; const pay = payroll(t);   /* 열린 제안은 최대 2건(빈자리만큼) — 서명 때 캡을 다시 확인한다 */
    const elig = pool.filter(p => p.team == null && !(typeof buyoutBlock === 'function' && p.buyout && buyoutBlock(t, p)) && !p.slHold && aiFaFits(t, p, pay, y) && aiFaAfford(t, p, pay, y, Math.min(2, stage)) && !faOffs(p.id).some(o => o.t === t) && !(F.no && F.no[t + ':' + p.id]));
    const p = typeof aiFaPick === 'function' ? aiFaPick(t, elig, Math.min(2, stage)) : elig[0]; if (!p) continue;
    if (p.sal <= 0) { const o = marketOffer(p, y); p.sal = o.sal; p.years = o.yrs; }
    const h = aiFaHow(t, p, pay, y); let sal = h.how === 'min' ? p.sal : Math.min(p.sal * faTeamVal(t, p) * (h.how === 'room' && p.est >= 76 ? 1.06 : 1), h.cap, typeof maxFor === 'function' ? maxFor(p, y) : 1e9);
    sal = Math.max(sal, minPay(p, y)); let yrs = typeof glFaYears === 'function' ? glFaYears(t, p) : p.years; yrs = Math.max(1, Math.min(yrs, h.yrs || 5, 4));
    faOffs(p.id).push({ t, sal, yrs, how: h.how, d: F.d }); made++;
    if (!inst && p.est >= 74 && p.faDue == null) p.faDue = F.d + (p.est >= 84 ? 1 + Math.floor(hrand('fadue', p.id, y) * 2) : Math.floor(hrand('fadue', p.id, y) * 2)) + (chTraits(p).patience > .8 ? 1 : 0);
  }
  for (const p of pool) { const L = faOffs(p.id); if (!L.length || p.team != null) continue; if (!inst && p.faDue != null && F.d < p.faDue && stage < 3) { faRumor(p, L); continue; } if (faDecide(p, y, stage)) signed++; }
  return { made, signed };
}
/* 선수 결정: 받아들일 만한 가장 좋은 제안에 서명. 우리 제안이 가장 좋으면 기다린다(우리 답신 날짜에 wait.js가 마무리) */
function faDecide(p, y, stage) {
  const L = faOffs(p.id), W = faPref(p), us = faUserOffer(p); let best = null, bu = -1e9;
  for (const o of L) { const U = faUtil(p, o, W); if (U.u > bu) { bu = U.u; best = { o, U }; } }
  if (us && us.st === 'agreed') return false;   /* 우리와 합의해 서명만 남았다 */
  if (us) { const U = faUtil(p, us, W); if (U.u >= bu) return false; }
  if (!best || !faAccept(p, best.o, best.U, stage)) { if (stage >= 2) for (const o of L.splice(0)) (G.fam.no || (G.fam.no = {}))[o.t + ':' + p.id] = 1; return false; }
  return faSignAI(p, best.o, y, us ? faWhy(p, best.o, us, W) : null);
}
/* 이유(가장 크게 앞선 항목) — 숫자 없이 말로 */
function faWhy(p, a, b, W) { W = W || faPref(p); const A = faUtil(p, a, W).x, B = faUtil(p, b, W).x; let k = 'money', d = -1e9; for (const q of FA_PK) { const v = W[q] * (A[q] - B[q]); if (v > d) { d = v; k = q; } } return k; }
function faSignAI(p, o, y, why) {
  const t = o.t, R = G.teams[t], pay = payroll(t); if (!R || R.length >= 15) { faDrop(p, t); return false; }
  const s0 = p.sal; p.sal = o.sal; const h = aiFaHow(t, p, pay, y); if (h.cap < o.sal - 1e-6 && !(h.how === 'min')) { p.sal = s0; faDrop(p, t); return false; }
  p.years = Math.max(1, Math.min(o.yrs, h.yrs || 5)); excUse(t, h.how, p.sal, y);
  const pend = G.pending.includes(p); (pend ? G.pending : G.fa).splice((pend ? G.pending : G.fa).indexOf(p), 1); p.team = t; R.push(p); if (typeof markFA === 'function') markFA(p, t, y);
  delete G.fam.off[p.id]; delete p.faDue; const F = G.fam; F.log.push({ d: F.d, pid: p.id, n: p.name, t, sal: p.sal, yrs: p.years, from: p.faFrom }); if (F.log.length > 200) F.log.shift();
  if (!F.inst) { say(`FA 계약: ${p.name} → ${teamName(t)} (${fmt(p.sal)}×${p.years}년)${p.faFrom != null && p.faFrom !== t && p.est >= 74 ? ` · ${ABBR[p.faFrom]}에서 이적` : ''}`, 'trade');
    if (typeof assignRoles === 'function') assignRoles(t); }
  const us = typeof waitFor === 'function' ? waitFor(p.id) : null;
  if (us && G.user != null) { us.st = 'lost'; us.d1 = typeof dateStr === 'function' ? dateStr() : ''; if (us.kind === 'fa' && typeof rmFaResolve === 'function') rmFaResolve(us, 'lost');
    const ag = typeof agentOf === 'function' ? agentOf(p) : null; addMsg({ from: `${ag ? ag.name : '대리인'} (에이전트)`, type: 'fa_reply', title: `[답신] ${p.name}: ${ABBR[t]}와 계약`, body: `${ag ? ag.name : '에이전트'}: "${teamName(t)}의 제안을 택했습니다. ${faWhyTxt(why)}"\n(${fmt(p.sal)}×${p.years}년)`, data: { pid: p.id, oid: us.id } }); }
  else if (pend && G.user != null) addMsg({ from: '비서 한소라', title: `재계약 대상 ${p.name}, ${ABBR[t]}와 계약`, body: `${p.name}이(가) ${teamName(t)}과(와) ${fmt(p.sal)}×${p.years}년에 계약했습니다. 우리 쪽 제안이 없는 사이 다른 구단 제안을 받아들였습니다.` });
  return true;
}
const FA_WHY_TXT = { money: '금액 차이가 컸습니다.', win: '우승할 수 있는 팀에서 뛰고 싶어 합니다.', role: '더 큰 역할과 출전 시간을 약속받았습니다.', loyal: '정든 팀이라 마음이 그쪽으로 기울었습니다.', market: '큰 시장에서 뛰고 싶어 했습니다.', secure: '더 긴 계약 기간을 원했습니다.' };
const faWhyTxt = k => k ? FA_WHY_TXT[k] : '조건을 두루 따져 그쪽을 골랐습니다.';
function faDrop(p, t) { const L = faOffs(p.id), i = L.findIndex(o => o.t === t); if (i >= 0) L.splice(i, 1); }
/* 소문: 제안을 받고 고민 중인 주요 FA(하루 한 번) */
function faRumor(p, L) { const F = G.fam; if (F.inst || p.est < 76 || L.length < 1 || F.seen[p.id] === F.d) return; F.seen[p.id] = F.d;
  const own = G.pending.includes(p); say(`[FA 시장] ${p.name}: ${L.map(o => ABBR[o.t]).join('·')} 제안을 받고 고민 중${own ? ' (우리 재계약 대상)' : ''}`, 'rumor');
  if (own && G.user != null && !(F.warn || (F.warn = {}))[p.id]) { F.warn[p.id] = 1; addMsg({ from: '비서 한소라', title: `재계약 대상 ${p.name}에게 다른 구단 제안`, body: `${p.name} 측이 ${L.length}개 구단의 제안을 받고 있습니다(${L.map(o => ABBR[o.t]).join('·')}). 며칠 안에 결정할 것 같습니다. 붙잡으려면 재계약 화면에서 조건을 제시하세요.` }); } }

/* 하루 진행('off' 1~5일) */
function faTick() { if (!FA_ON() || G.phase !== 'off' || G.fam.inst) return; const F = G.fam; if (F.d >= G.t) return; F.d = G.t; faRound(F.y, F.d <= 2 ? 0 : F.d <= 4 ? 1 : 2, false); }
/* 지연 없이 끝까지 (번인·시장 닫기) */
function faRunAll(y, from = 0) { let idle = 0; for (let r = 0; r < 14 && idle < 2; r++) { G.fam.d = Math.max(G.fam.d, r); const st = Math.min(4, from + Math.floor(r / 3)), x = faRound(y, st, true); idle = x.made || x.signed ? 0 : idle + 1; } }
/* 시장 닫기: 프리시즌 시작(startPre). 남은 차례를 바로 돌리고 로스터 정리·AI 연장 */
function faClose(inst) {
  const F = G.fam; if (!F || !F.open) return; const y = F.y;
  if (!inst) { const was = F.inst; F.inst = true; faRunAll(y, 2); F.inst = was; }
  F.open = false; F.off = {}; for (const p of G.fa.concat(G.pending)) { delete p.faDue; }
  offseasonFinish(y);
  if (typeof faExtPlan === 'function') faExtPlan(y, inst);
}

// ── AI 연장 ──
/* 실제: 루키 스케일 연장 해마다 약 10건(1라운드 4년차 대상 25~30명 중), 베테랑 연장 15~25건(Spotrac 연장 목록 2023~2025). 금액은 시장 추정, 루키 연장은 맥스 이내 4~5년. */
function faExtPlan(y, inst) {
  const Q = []; G.extQ = [];
  for (const t of Object.keys(G.teams).map(Number)) { if (t === G.user) continue; const R = G.teams[t], g = typeof aiGoalOf === 'function' && AIPL_ON ? aiGoalOf(t) : null, d = g ? g.dir : 'tween';
    const line = R.map(q => q.est).sort((a, b) => b - a)[8] || 0;   /* 로테이션(9번째)까지 */
    for (const p of R) { if (p.ext || p.years !== 1 || p.td || p.tw) continue; let pr = 0, rk = false;
      if (p.rookie && p.pick && p.pick <= 30) { rk = true; pr = Math.pow(clamp((p.est - 70) / 9, 0, 1), 1.3) * .8; if (d === 'tank' && p.est < 74) pr *= .5; }
      else if (!p.rookie && p.age <= 32 && p.est >= Math.max(69, line)) { pr = .36 + (d === 'contend' || d === 'winnow' ? .1 : 0); if ((d === 'rebuild' || d === 'tank') && p.age >= 28) pr = .04; if (g && (g.fin === 'tax' || g.fin === 'apron') && p.sal >= 15 * price(y)) pr *= .6; }
      if (!pr || hrand('aiext', p.id, y) >= pr) continue;
      const me = marketEst(p, y + 1), xc = typeof extCap === 'function' ? extCap(p, y + 1) : { yrs: 5, sal: maxFor(p, y + 1) };
      const sal = Math.min(me.sal * (rk ? 1 : .97), xc.sal), yrs = Math.min(xc.yrs, rk ? (p.est >= 78 ? 5 : 4) : p.age <= 27 ? 4 : p.age <= 29 ? 3 : 2);
      if (sal < p.sal * .8 && !rk) continue;
      Q.push({ pid: p.id, t, sal, yrs, rk, day: inst ? 0 : 1 + Math.floor(hrand('aiextd', p.id, y) * 20) }); } }
  if (inst) { for (const e of Q) faExtDo(e, true); return; }
  G.extQ = Q;
}
function faExtDo(e, quiet) { const p = findPlayer(e.pid); if (!p || p.team !== e.t || p.ext || p.years !== 1) return; p.ext = { sal: e.sal, years: e.yrs }; if (typeof extMark === 'function') extMark(p);
  if (!quiet) say(`연장 계약: ${p.name}(${ABBR[e.t]}) ${fmt(e.sal)}×${e.yrs}년${e.rk ? ' · 루키 연장' : ''} (내년부터)`, 'trade'); }
function faExtTick() { if (!G.extQ || !G.extQ.length || G.phase !== 'pre') return; const L = G.extQ.filter(e => e.day <= G.t); if (!L.length) return; G.extQ = G.extQ.filter(e => e.day > G.t); for (const e of L) faExtDo(e, false); }

/* 개막 전 AI 로스터 보강: 트레이드(3대1 등)로 14명 아래가 된 AI 팀은 남은 FA 중 최저 연봉으로 받을 선수를(없으면 캠프 초청 선수를) 채운다 — 실제 규정은 최소 14명(2주 유예) */
function faTopUp() { const y = G.year; for (const t of Object.keys(G.teams).map(Number)) { if (t === G.user) continue; const R = G.teams[t];
  while (R.length < 14) { const p = G.fa.filter(q => !q.slHold && !q.buyout && !q.tw && q.age < 34).sort((a, b) => b.est - a.est).find(q => q.est < 74);
    if (!p) { R.push(makeFiller(t)); continue; } G.fa.splice(G.fa.indexOf(p), 1); p.team = t; p.sal = minPay(p, y); p.years = 1; R.push(p); if (typeof markFA === 'function') markFA(p, t, y); } } }
