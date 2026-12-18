'use strict';
/* CBA 보완 (2026-12-18 점검 — 실제 2023 CBA와 비교해 빠졌거나 덜 된 규칙. 출처: Hoops Rumors 용어집 DPE(2024-08)·스트레치(2024-08)·QO(2026-05)·베테랑 연장(2024-12),
   '특정 팀으로 트레이드할 수 없는 선수'(2020-01)). cdetail.js 다음에 로드. 판단은 모두 해시(hrand)로 주 난수열을 쓰지 않는다.
   ① 장애 선수 예외(DPE): 1월 15일까지, 6월 15일까지 못 뛸 부상(시즌 아웃)이면 신청 → 그 선수 연봉의 50%와 NT-MLE 중 작은 금액.
      쓰임: 남은 시즌 1년 FA 계약 한 명, 또는 트레이드로 마지막 해 계약 선수 한 명을 매칭 없이 흡수(DPE + $0.1M). 3월 10일에 만료.
      쓰기 전에 그 선수를 트레이드·방출하거나 그 선수가 복귀하면 사라진다. 로스터 자리를 더 주지는 않는다. AI 구단도 같은 규칙(쓰는 일은 드물다).
   ② 재영입 금지: 트레이드로 보낸 선수는 같은 리그 해(그 해 파이널이 끝날 때까지) 트레이드로 다시 데려올 수 없다. 보낸 뒤 그 선수가 방출되면 1년 동안 FA로도 다시 계약할 수 없다.
   ③ 아레나스 조항: 경력 1~2년 제한 FA에게 내는 오퍼시트는 첫해 연봉이 NT-MLE를 넘을 수 없다.
   ④ 트레이드 금지 기간: 시즌 중 FA 계약은 3개월 뒤 또는 12월 15일 중 늦은 날까지, 1라운드 신인은 계약(7월 1일로 둠) 뒤 30일까지.
   ⑤ 스트레치: 7~8월 방출만 전액을 (남은 해 × 2 + 1)년으로 나눈다. 9월 1일 뒤 방출은 올해 연봉은 그대로, 남은 해만 나눈다(마지막 해 계약은 스트레치 불가).
      스트레치한 데드캡은 앞으로 어느 해든 지금 캡의 15%를 넘을 수 없다.
   ⑥ 로스터 최소 14명: 정규시즌에 13명이 될 수 있는 건 2주까지. 넘기면 리그가 최저 연봉 선수로 채운다(우리 팀 — AI는 twoway.js가 14명 미만이면 바로 채운다). */

const DPE_PAD = .1, DPE_PO = 20, STR_LIM = .15, RMIN = 14, RMIN_DAYS = 14;
const y0Of = () => 2026 + G.year;   /* 시즌 시작 해(10월) — 1·3월은 y0 + 1 */

// ── ① 장애 선수 예외 ──
function dpeOutSeason(S, p) { const j = S && S.inj && S.inj[p.id]; if (!j) return false; return j.g === 999 || j.g >= Math.max(0, 81 - (S.day || 0)) + DPE_PO; }
function dpeList(t) { return (typeof tpeList === 'function' ? tpeList(t) : []).filter(x => x.dpe); }
function dpeLeft(t, y = G.year) { if (G.phase !== 'reg' || y !== G.year) return 0; const x = dpeList(t).find(z => z.left > 1e-6); return x ? x.left : 0; }
function dpeUse(t, sal) { const x = dpeList(t).find(z => z.left > 1e-6); if (!x) return; x.left = 0; x.used = dateStr(); if (t === G.user) say(`[DPE] ${x.from} 장애 선수 예외 사용 (${fmt(sal)})`, 'trade'); }
/* 트레이드: 받는 정식 계약 선수가 한 명이고 마지막 해면 DPE + $0.1M까지 매칭 없이 흡수 */
function dpeFor(t, inL, inS) { const S = (inL || []).filter(p => tradeSal(p) > 0); if (S.length !== 1 || S[0].years > 1 || S[0].tw) return null; const k = price(G.year);
  return dpeList(t).find(x => x.left > 1e-6 && inS <= x.left + DPE_PAD * k + 1e-6) || null; }
function dpeTick() {
  const S = G.S; if (G.phase !== 'reg' || !S) return; const now = dOrd(), y0 = y0Of(), k = price(G.year);
  G.tpe = G.tpe || [];
  /* 쓰지 않은 DPE: 선수가 팀을 떠났거나 복귀하면 사라진다 */
  for (const x of G.tpe.filter(z => z.dpe && z.left > 1e-6)) { const p = findPlayer(x.pid);
    if (!p || p.team !== x.t || !(S.inj && S.inj[p.id])) { x.left = 0; x.gone = 1; if (x.t === G.user) addMsg({ from: '사무국', type: 'cba', title: `${x.from} DPE 소멸`, body: `${x.from}이(가) ${!p || p.team !== x.t ? '팀을 떠나' : '복귀해'} 쓰지 않은 장애 선수 예외(${fmt(x.amt)})가 사라졌습니다.` }); } }
  if (now > ordYMD(y0 + 1, 1, 15)) return;
  for (let t = 0; t < 30; t++) for (const p of G.teams[t] || []) {
    if (p.dpeY === G.year || p.tw || p.td || !(p.sal > 0) || !dpeOutSeason(S, p)) continue;
    const amt = Math.min(.5 * p.sal, P.NTMLE * k); p.dpeY = G.year; if (amt < P.MINSAL * k) continue;
    const x = { id: (G.tpeId = (G.tpeId || 0) + 1), t, amt, left: amt, y: G.year, d: dateStr(), exp: ordYMD(y0 + 1, 3, 10), from: p.name, pid: p.id, dpe: 1 };
    G.tpe.push(x);
    if (t === G.user) addMsg({ from: '사무국', type: 'cba', title: `장애 선수 예외 승인: ${p.name}`, body: `${p.name}이(가) 6월 15일까지 뛸 수 없다는 리그 지정 의사 소견으로 장애 선수 예외(DPE) ${fmt(amt)}가 승인됐습니다(연봉 50%와 NT-MLE 중 작은 금액).\n· 3월 10일까지 한 명에게만 쓸 수 있습니다: 남은 시즌 1년 FA 계약, 또는 트레이드로 마지막 해 계약 선수 한 명(${fmt(amt + DPE_PAD * k)}까지 매칭 없이).\n· 로스터 자리는 따로 생기지 않습니다. 쓰기 전에 ${p.name}을(를) 트레이드·방출하거나 복귀하면 사라집니다.` });
    else if (p.est >= 74) say(`[CBA] ${teamName(t)}, ${p.name} 시즌 아웃으로 장애 선수 예외(${fmt(amt)}) 승인`, 'news');
  }
  /* AI: 쓸 만한 FA가 있으면 남은 시즌 1년 계약(드물다 — 시즌 중 FA 시장에 주전급이 거의 없다) */
  for (const x of G.tpe.filter(z => z.dpe && z.left > 1e-6 && z.t !== G.user)) {
    const t = x.t, R = G.teams[t]; if (R.length >= 15 || hrand('dpeAI', G.year, S.day, t) >= .05) continue;
    const c = G.fa.filter(p => !p.tw && p.est >= 70 && p.age <= 34 && !(typeof buyoutBlock === 'function' && buyoutBlock(t, p))).map(p => ({ p, a: Math.max(minHit(p, G.year, 1), p.sal > 0 ? p.sal : marketOffer(p, G.year).sal) })).filter(o => o.a <= x.left + 1e-6).sort((a, b) => b.p.est - a.p.est)[0];
    if (!c) continue; const p = c.p; G.fa.splice(G.fa.indexOf(p), 1); Object.assign(p, { team: t, sal: c.a, years: 1, sched: null, opt: null }); R.push(p); if (typeof markFA === 'function') markFA(p, t);
    x.left = 0; x.used = dateStr(); assignRoles(t); if (p.est >= 72) say(`${ABBR[t]}, 장애 선수 예외로 ${p.name} 영입 (${fmt(c.a)}, 남은 시즌)`, 'trade');
  }
}

// ── ② 재영입 금지 ──
const rqSeason = () => G.phase === 'draft' ? G.year + 1 : G.year;   /* 드래프트 단계는 파이널 뒤 = 다음 리그 해 */
function rqMark(p, from) { p.rq = { t: from, s: rqSeason(), d: typeof dOrd === 'function' ? dOrd() : 0 }; }
function rqBan(p, to) { return !!(p && p.rq && p.rq.t === to && p.rq.s === rqSeason()); }
function rqWhy(p, to) { return `${p.name}은(는) ${ABBR[to]}가 이번 시즌 트레이드로 보낸 선수라 같은 시즌 안에 트레이드로 다시 데려올 수 없습니다.`; }
function rqSignBan(p, t) { const r = p && p.rq; return !!(r && r.t === t && p.cutD != null && p.cutD >= r.d && typeof dOrd === 'function' && dOrd() - r.d < 365); }

// ── ③ 아레나스 조항 ──
const arenasCap = (p, k = price(G.year)) => (typeof yosOf === 'function' ? yosOf(p) : 9) <= 2 ? P.NTMLE * k : Infinity;

// ── ④ 트레이드 금지 기간 ──
function tradeBanX(p) {
  if (!p || typeof dOrd !== 'function') return null; const now = dOrd(), y0 = y0Of();
  if (p.fasD != null && p.fasY === G.year && now < Math.max(p.fasD + 91, ordYMD(y0, 12, 15))) { const e = new Date((Math.max(p.fasD + 91, ordYMD(y0, 12, 15))) * 864e5); return `${p.name}은(는) 시즌 중 FA 계약 선수라 ${e.getUTCMonth() + 1}월 ${e.getUTCDate()}일(계약 3개월 뒤·12월 15일 중 늦은 날)까지 트레이드할 수 없습니다.`; }
  if (G.phase === 'off' && p.rookie && p.pick && p.pick <= 30 && p.draftYear === G.year - 1 && now < ordYMD(y0, 7, 31)) return `${p.name}은(는) 신인 계약 뒤 30일이 지나지 않아 7월 31일까지 트레이드할 수 없습니다.`;
  return null;
}

// ── ⑤ 스트레치 ──
const strFull = () => { const m = dateParts()[1]; return G.phase === 'off' && (m === 7 || m === 8); };
function strPlan(a) {   /* a: 잔여 보장 연봉표(올해부터). null = 스트레치 불가 */
  const T = a.reduce((x, y) => x + y, 0);
  if (strFull()) { const n = 2 * a.length + 1; return Array(n).fill(T / n); }
  if (a.length < 2) return null; const R = T - a[0], n = 2 * (a.length - 1) + 1; return [a[0]].concat(Array(n).fill(R / n));
}
function strLimErr(t, amts) {   /* 스트레치 데드캡(기존 + 새로)이 앞으로 어느 해든 지금 캡의 15%를 넘으면 안 된다(올해 몫은 9월 뒤 방출이면 정상 지급이라 뺀다) */
  const L = deadList(t).filter(e => e.kind === 'stretch'), cap = capNow(), lim = STR_LIM * cap, s0 = strFull() ? 0 : 1;
  for (let n = s0; n < Math.max(amts.length, ...L.map(e => e.amts.length), 1); n++) { const v = L.reduce((a, e) => a + (e.amts[n] || 0), 0) + (amts[n] || 0); if (v > lim + 1e-6) return `스트레치 한도: 스트레치한 데드캡이 ${n === 0 ? '올해' : `${n}년 뒤`} ${fmt(v)}로 캡의 15%(${fmt(lim)})를 넘습니다.`; }
  return null;
}

// ── ⑥ 로스터 최소 14명 ──
function rminTick() {
  if (G.phase !== 'reg' || G.user == null || !G.S || G.over) return; const R = G.teams[me()], now = dOrd();
  if (R.length >= RMIN) { if (G.rmin) G.rmin = null; return; }
  if (!G.rmin || G.rmin.y !== G.year) { G.rmin = { y: G.year, d: now, w: 0 }; addMsg({ from: '사무국', type: 'cba', title: `로스터 ${R.length}명 — 2주 안에 14명`, body: `정규시즌 로스터는 14명이어야 합니다. 13명으로는 2주까지만 뛸 수 있습니다.\n2주 안에 한 명을 영입하지 않으면 리그가 최저 연봉 FA 한 명과 남은 시즌 계약을 맺게 합니다.` }); return; }
  if (now - G.rmin.d < RMIN_DAYS) return;
  const c = G.fa.filter(p => !p.tw && p.age < 36 && !(typeof tdBanned === 'function' && tdBanned(p, me(), G.S.day))).sort((a, b) => b.est - a.est)[0]; if (!c) return;
  G.fa.splice(G.fa.indexOf(c), 1); Object.assign(c, { team: me(), sal: minHit(c, G.year, 1), years: 1, sched: null, opt: null }); R.push(c); if (typeof markFA === 'function') markFA(c, me()); assignRoles(me()); G.rmin = null;
  addMsg({ from: '사무국', type: 'cba', title: `로스터 보충: ${c.name}`, body: `13명으로 2주가 지나 리그 규정에 따라 ${c.name}(${c.age}세)과 최저 연봉(${fmt(c.sal)}) 남은 시즌 계약을 맺었습니다.` }); say(`[CBA] 로스터 14명 규정: ${c.name} 최저 연봉 계약`, 'trade');
}

function cbaxTick() { dpeTick(); rminTick(); }
