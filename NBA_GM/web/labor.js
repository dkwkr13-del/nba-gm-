'use strict';
/* CBA 재협상(2026-12-19, 사용자 승인 계획 6항목). cbax.js 다음에 로드. 판단은 모두 해시(hrand) — 주 난수열(rnd)을 쓰지 않아, 규칙이 바뀌기 전까지 경기·시장 결과가 예전과 같다.
   실제 근거: 1995년 이후 노사 협상 6번 — 2005·2017·2023 만료 전 순조로운 합의, 1995 비시즌 직장 폐쇄(시즌 영향 없음), 1998-99 시즌 단축(50경기), 2011 시즌 단축(66경기).
   지금 CBA(2023): 2023-24 ~ 2029-30, 2028-29 시즌 뒤 양쪽 모두 탈퇴 가능(통보는 2028년 12월 15일까지).
   ① 일정: 만료 3년 전부터 소문 기사 → 2년 전 노사 탐색 → 1년 전(탈퇴 가능 시즌) 12월 15일 탈퇴 결정 → 마지막 해 본협상 → 만료(드래프트 직후 7월 1일).
   ② 결과(역사 기반 기본 확률): 조기 합의 50% · 마감 직전 합의 15% · 비시즌 직장 폐쇄 15% · 시즌 단축 20%(66경기 2/3 · 50경기 1/3).
      사치세 팀이 많을수록(구단 재정 부담) 갈등 쪽으로 기운다. 직장 폐쇄 바로 다음 협상은 조금 순조롭다.
   ③ 새 CBA는 2~4개 규칙을 바꾼다: 선수 몫(BRI 49~52.5% → 그해 캡이 한 번 오르내림), 캡 증가 상한, 사치세·에이프런, 맥스 비율, 루키 스케일, 최저 연봉, MLE, BAE,
      드래프트 나이(19세 → 18세), 슈퍼맥스 연차, 수상 최소 경기. 직장 폐쇄 끝에 맺으면 구단 쪽, 순조로우면 선수 쪽으로 기운다. 새 CBA는 6~7년, 마지막 1~2년 전에 탈퇴 가능.
   ④ 직장 폐쇄 동안: 트레이드·FA·재계약·연장·서머리그·오퍼시트가 모두 멈춘다. 시즌 단축이면 개막 뒤 앞 경기들이 취소되고(수입·연봉도 경기 수만큼),
      팬 관심이 떨어지고, 복귀 뒤 15일은 부상이 조금 늘고, 수상 최소 경기는 경기 수만큼 줄어든다. 풀리면 FA 시장이 짧게 몰려 열린다(우리 재계약 대상은 그 뒤 5일 더 남는다).
   ⑤ 구단 반응: 우리 구단은 구단주 면담·재정 담당 조언(만료 뒤까지 이어지는 장기 계약 주의)을 소식함으로 받는다. AI 구단은 협상이 불확실한 동안 4년 이상 계약을 줄인다.
   ⑥ 저장: G.cba = { 이름, 시작·만료·탈퇴 가능 시즌, 규칙 값 r, 캡 조정 capJ, 협상 상태 neg, 직장 폐쇄 lock, 기록 hist }. 옛 저장은 지금 2023 CBA 값으로 채운다.
   규칙 값은 엔진 상수(P·MIN_SC)에 곱해 적용한다(LB_P0 = 2023 기준값). */

const LB_DEF = { bri: 51, capMax: .10, tax: 1, ap1: 1, ap2: 1, maxP: [.25, .30, .35], rk: 1, min: 1, mle: 1, bae: 1, age: 19, smax: 7, g65: 65 };
const LB_P0 = { TAX: P.TAX, AP1: P.AP1, AP2: P.AP2, MAXSAL: P.MAXSAL, MINSAL: P.MINSAL, NTMLE: P.NTMLE, TPMLE: P.TPMLE, RMLE: P.RMLE, BAE: P.BAE, ROOKIE: P.ROOKIE.map(x => x.slice()), AGE_W: P.AGE_W.slice(), MIN_SC: MIN_SC.slice() };
const LB_AGE18_W = [.22, .22, .13, .09, .18, .14, .02];   /* 18세 지명 허용(고졸 직행): 18세 비중 7% → 22%(2005년 이전 고졸 직행 시대 비율 참고, 설계 추정) */
const LB_OUT = { early: '조기 합의', late: '마감 직전 합의', off: '비시즌 직장 폐쇄', season: '직장 폐쇄 · 시즌 단축' };
const LB_LOCK_L = { 66: 16, 50: 32 };   /* 취소되는 앞 경기일(82 → 66경기 · 50경기) */
let LB = { g: null, v: -1 };
engCache('LB', () => LB, v => { LB = v; });

function lbEnsure() {
  if (!G) return null; if (G.cba && G.cba.r) return G.cba;
  G.cba = { v: 1, name: '2023 CBA', from: -3, to: 3, opt: 2, r: JSON.parse(JSON.stringify(LB_DEF)), capJ: {}, neg: null, lock: null, hist: [], said: {} };
  return G.cba;
}
const lbR = k => { const c = G && G.cba; return c && c.r && c.r[k] != null ? c.r[k] : LB_DEF[k]; };
function lbSync() { if (!G) return; const c = G.cba || lbEnsure(); if (LB.g === G && LB.v === c.v) return; LB = { g: G, v: c.v }; lbApply(c.r); }
function lbApply(r) {
  const o = LB_P0; r = Object.assign({}, LB_DEF, r || {});
  P.TAX = o.TAX * r.tax; P.AP1 = o.AP1 * r.ap1; P.AP2 = o.AP2 * r.ap2; P.MAXSAL = r.maxP[2] === LB_DEF.maxP[2] ? o.MAXSAL : P.CAP * r.maxP[2]; P.MINSAL = o.MINSAL * r.min;
  P.NTMLE = o.NTMLE * r.mle; P.TPMLE = o.TPMLE * r.mle; P.RMLE = o.RMLE * r.mle; P.BAE = o.BAE * r.bae;
  P.ROOKIE = o.ROOKIE.map(([a, b]) => [a, b * r.rk]); for (let i = 0; i < MIN_SC.length; i++) MIN_SC[i] = o.MIN_SC[i] * r.min;
  P.AGE_W = r.age <= 18 ? LB_AGE18_W.slice() : o.AGE_W.slice();
}
const lbMaxP = s => { const m = lbR('maxP'); return s >= 10 ? m[2] : s >= 7 ? m[1] : m[0]; };
const lbCapJ = y => { const c = G && G.cba; return (c && c.capJ && c.capJ[y]) || 0; };
const lbCapKey = () => { const c = G && G.cba; if (!c || !c.capJ) return ''; const k = Object.keys(c.capJ); return k.length ? k.map(y => y + '=' + c.capJ[y]).join(',') : ''; };
const lbSmaxYos = () => lbR('smax');
const lbG65 = () => { const S = G && G.S, L = S && S.lock || 0; return L ? Math.round(lbR('g65') * (82 - L) / 82) : lbR('g65'); };
const lbGF = () => { const S = G && G.S, L = S && S.lock || 0; return (82 - L) / 82; };   /* 이번 시즌 치르는 경기 비율(수입·연봉 정산) */
/* 직장 폐쇄 중인가: 비시즌 폐쇄는 프리시즌 풀리는 날까지, 시즌 폐쇄는 개막 뒤 취소된 경기일까지 */
function lbLocked() { const c = G && G.cba, L = c && c.lock; if (!L || L.done) return false; return true; }
const LB_MSG = '직장 폐쇄 중입니다. 노사 합의 전까지 트레이드·FA·재계약·연장 협상을 할 수 없습니다.';
const lbBlock = () => lbLocked() ? { ok: false, msg: LB_MSG } : null;
function lbInjMul(S) { const c = G && G.cba, L = c && c.lock; return L && L.done && L.kind === 'season' && L.y === G.year && S && S.day < (S.lock || 0) + 15 ? 1.15 : 1; }   /* 복귀 뒤 15일 부상 +15%(2011-12 단축 시즌 부상 증가 보도 — 설계 추정) */
/* 협상이 불확실한 동안(탈퇴 가능 시즌 ~ 새 CBA 전) AI는 4년 이상 계약을 줄인다 */
function lbUncertain() { const c = G && G.cba; if (!c) return false; const n = c.neg; if (n && (n.done || n.out === 'early' && n.ann)) return false; return G.year >= c.opt; }
function lbFaYears(t, p, yrs) { if (!lbUncertain() || yrs < 4 || t === G.user) return yrs; return hrand('lbyrs', p.id, G.year) < .5 ? yrs - 1 : yrs; }

const lbSeason = y => (2026 + y) + '-' + String((27 + y) % 100).padStart(2, '0');
function lbSay(key, txt, tone) { const c = G.cba; c.said = c.said || {}; if (c.said[key]) return false; c.said[key] = 1; say(txt, tone || 'news'); return true; }
function lbMsg(key, m) { const c = G.cba; c.said = c.said || {}; if (c.said['m:' + key] || G.user == null) return; c.said['m:' + key] = 1; addMsg(m); }
/* 갈등 지수(−0.3 ~ +0.4): 사치세 팀 수(게임 시작 2026-27 실제 11팀을 중립으로. 구단 재정 부담 — 2011년 직장 폐쇄 때 구단 다수가 적자를 주장), 바로 전 협상이 직장 폐쇄였으면 조금 낮춤 */
function lbConflict() { const k = price(G.year), nTax = Object.keys(G.teams).filter(t => payroll(+t) > P.TAX * k).length, c = G.cba, last = c.hist[c.hist.length - 1];
  return clamp((nTax - 11) / 12 + (last && (last.out === 'off' || last.out === 'season') ? -.1 : 0), -.3, .4); }
function lbDraw() {   /* 결과 추첨(탈퇴 가능 시즌 개막 때 한 번) */
  const c = G.cba, x = lbConflict(), w = { early: Math.max(.15, .5 - .5 * x), late: .15, off: Math.max(.05, .15 + .2 * x), season: Math.max(.05, .2 + .3 * x) }, s = w.early + w.late + w.off + w.season;
  let h = hrand('lbout', hsalt(), c.to, c.v) * s, out = 'early'; for (const k of ['early', 'late', 'off', 'season']) { h -= w[k]; if (h <= 0) { out = k; break; } }
  const hd = hrand('lbday', hsalt(), c.to), g = hrand('lbg', hsalt(), c.to) < 2 / 3 ? 66 : 50;
  return { out, x: +x.toFixed(2), d: 8 + Math.floor(hd * 60), g, optOut: out === 'early' ? false : hrand('lbopt', hsalt(), c.to) < .55 + .4 * x, liftT: 4 + Math.floor(hrand('lblift', hsalt(), c.to) * 14), ann: false, done: false };
}
/* 새 CBA 규칙 바꾸기(2~4개). own = 구단 쪽이 이긴 협상(직장 폐쇄 끝) */
function lbChanges(own) {
  const c = G.cba, r = JSON.parse(JSON.stringify(c.r)), H = k => hrand('lbch', hsalt(), c.to, k), L = [];
  const pool = ['bri', 'capMax', 'apron', 'maxP', 'rk', 'min', 'mle', 'bae', 'age', 'smax', 'g65'];
  const order = pool.map(k => [k, H(k)]).sort((a, b) => a[1] - b[1]).map(z => z[0]), n = 2 + Math.floor(H('n') * 3), pct = v => (v >= 0 ? '+' : '') + Math.round(v * 100) + '%';
  for (const k of order) { if (L.length >= n) break; const u = H(k + 'u');
    if (k === 'bri') { const d = own ? -(1 + Math.round(u * 2) * .5) : (u < .5 ? .5 : 1); const nb = clamp(r.bri + d, 48, 52.5); if (nb === r.bri) continue; L.push({ k, t: `선수 몫(BRI) ${r.bri}% → ${nb}% — 새 CBA 첫해 샐러리캡 ${pct(nb / r.bri - 1)}`, cap: nb / r.bri - 1 }); r.bri = nb; }
    else if (k === 'capMax') { const nv = r.capMax === .10 ? (own ? .08 : .12) : .10; L.push({ k, t: `샐러리캡 한 해 인상 상한 ${Math.round(r.capMax * 100)}% → ${Math.round(nv * 100)}%` }); r.capMax = nv; }
    else if (k === 'apron') { const f = own ? 1 - (.02 + .03 * u) : 1 + (.02 + .03 * u); r.tax *= f; r.ap1 *= f; r.ap2 *= own ? f * .99 : f; L.push({ k, t: `사치세·에이프런 기준 ${pct(f - 1)}(${own ? '더 엄격' : '더 여유'})` }); }
    else if (k === 'maxP') { const i = Math.floor(u * 2), d = own ? -.01 : .01 * (1 + Math.round(H('mpd'))); const nv = +(r.maxP[i] + d).toFixed(2); if (nv <= .2 || (i === 1 && nv >= r.maxP[2]) || (i === 0 && nv >= r.maxP[1])) continue; L.push({ k, t: `맥스 비율(${i ? '7~9년차' : '0~6년차'}) 캡의 ${Math.round(r.maxP[i] * 100)}% → ${Math.round(nv * 100)}%` }); r.maxP[i] = nv; }
    else if (k === 'rk') { const f = own ? 1 + .03 * u : 1 + .05 + .1 * u; r.rk *= f; L.push({ k, t: `루키 스케일 ${pct(f - 1)}` }); }
    else if (k === 'min') { const f = 1 + .04 + .08 * u; r.min *= f; L.push({ k, t: `최저 연봉 ${pct(f - 1)}` }); }
    else if (k === 'mle') { const f = own ? 1 - .08 * u : 1 + .05 + .1 * u; r.mle *= f; L.push({ k, t: `MLE(중간 예외) ${pct(f - 1)}` }); }
    else if (k === 'bae') { const f = own ? .85 + .1 * u : 1.1 + .2 * u; r.bae *= f; L.push({ k, t: `비연례 예외(BAE) ${pct(f - 1)}` }); }
    else if (k === 'age') { if (r.age <= 18 || u > .5) continue; r.age = 18; L.push({ k, t: '드래프트 나이 19세 → 18세(고졸 직행 허용)' }); }
    else if (k === 'smax') { const nv = own ? 8 : 6; if (nv === r.smax) continue; L.push({ k, t: `슈퍼맥스 연장 자격 ${r.smax}년차 → ${nv}년차부터` }); r.smax = nv; }
    else if (k === 'g65') { const nv = r.g65 === 65 ? (u < .6 ? 60 : 70) : 65; L.push({ k, t: `개인상 최소 경기 ${r.g65}경기 → ${nv}경기` }); r.g65 = nv; } }
  return { r, L };
}
/* 새 CBA 발효(시즌 eff부터). 규칙·캡 조정·기간을 바꾸고 기록에 남긴다 */
function lbAdopt(out, eff) {
  const c = G.cba, ch = lbChanges(out === 'off' || out === 'season'), len = 6 + (hrand('lblen', hsalt(), c.to) < .5 ? 1 : 0), cap = ch.L.find(z => z.cap != null);
  c.hist.push({ name: c.name, from: c.from, to: c.to, out, at: lbSeason(G.year), L: ch.L.map(z => z.t) }); if (c.hist.length > 12) c.hist.shift();
  c.r = ch.r; if (cap) { c.capJ = c.capJ || {}; c.capJ[eff] = +(cap.cap).toFixed(4); }
  c.name = `${2026 + eff} CBA`; c.from = eff; c.to = eff + len - 1; c.opt = c.to - (hrand('lboptY', hsalt(), c.to) < .5 ? 1 : 2); c.neg = null; c.v = (c.v || 1) + 1; c.said = {}; lbSync();
  const txt = ch.L.map(z => '· ' + z.t).join('\n');
  say(`[노사] 새 CBA(${lbSeason(eff)}~${lbSeason(c.to)}, ${lbSeason(c.opt)} 뒤 탈퇴 가능) 발효 — 바뀐 규칙 ${ch.L.length}개`, 'hot');
  if (G.user != null) addMsg({ from: '리그 사무국', title: `새 CBA 확정: ${lbSeason(eff)}부터`, body: `${LB_OUT[out]}로 새 단체협약이 확정됐습니다. 기간 ${lbSeason(eff)} ~ ${lbSeason(c.to)}(${lbSeason(c.opt)} 시즌 뒤 양쪽 탈퇴 가능).\n바뀐 규칙:\n${txt}\n금액 기준은 모두 이번 리그 연도부터 적용됩니다.` });
  return ch;
}

/* 날마다(stepOne): 일정 기사·면담·결정. 정규시즌 날짜(S.day) 기준 */
function lbTick() {
  if (!G || !G.teams) return; const c = lbEnsure(); lbSync(); const y = G.year, S = G.S, reg = G.phase === 'reg' && S, d = reg ? S.day : -1;
  if (c.lock && c.lock.kind === 'season' && reg && S.lock && !c.lock.done && S.day >= S.lock) lbLift();
  if (c.lock && c.lock.kind === 'off' && !c.lock.done && G.phase === 'pre' && G.t >= c.lock.liftT) lbLift();
  if (c.pendUntil != null && reg && S.day >= c.pendUntil) { c.pendUntil = null; if (G.pending && G.pending.length) { for (const p of G.pending) G.fa.push(p); G.pending = []; } }
  if (!reg) return;
  if (y === c.to - 3 && d === 25) lbSay('r3', `[노사] ${c.name} 만료(${lbSeason(c.to)} 뒤)까지 3시즌 — 리그와 선수협회가 다음 협상 의제를 살피기 시작했다는 보도`);
  if (y === c.to - 2 && d === 20) { lbSay('r2', `[노사] 리그·선수협회 첫 탐색 회의 — 선수 몫(BRI)·에이프런·드래프트 나이가 의제로 거론`);
    lbMsg('own2', { from: '구단주', title: '노사 협상 전망 면담', body: `구단주: "${c.name}이 ${lbSeason(c.to)} 시즌 뒤 끝나고, ${lbSeason(c.opt)} 시즌 뒤에는 양쪽 모두 탈퇴할 수 있습니다. 구단들 사이에서는 사치세·에이프런을 더 조이자는 목소리가 큽니다. 규칙이 바뀌면 캡과 예외 금액이 달라질 수 있으니 장기 계약은 신중하게 봅시다."` }); }
  if (y === c.to - 2 && d === ALLSTAR_DAY) lbSay('r2b', `[노사] 올스타 주간 노사 회의 — 양측 "건설적인 대화" · 핵심 쟁점은 내년으로`);
  if (y === c.opt && d === 1 && !c.neg) { c.neg = lbDraw();
    lbMsg('fin1', { from: '재정 담당', title: 'CBA 협상 시즌: 장기 계약 주의', body: `이번 시즌은 ${c.name} 탈퇴 여부가 정해지는 해입니다. 새 CBA가 캡·에이프런·예외 금액을 바꿀 수 있어 만료(${lbSeason(c.to)}) 뒤까지 이어지는 장기 계약은 위험할 수 있습니다. 협상이 길어지면 직장 폐쇄로 트레이드·FA가 멈출 수도 있습니다.` }); }
  const n = c.neg; if (!n || n.done) return;
  if (n.out === 'early' && !n.ann && y === c.opt && d >= n.d) { n.ann = true; lbSay('early', `[노사] 리그·선수협회 새 CBA 조기 합의 — ${lbSeason(c.opt + 1)} 시즌부터 적용(현 CBA 탈퇴 없이 교체)`, 'hot'); n.eff = c.opt + 1; }
  const dec = typeof dec1Day === 'function' ? dec1Day() + 6 : 30;   /* 12월 15일 무렵 */
  if (y === c.opt && d === dec && n.out !== 'early' && !n.optDone) { n.optDone = true;
    if (n.optOut) { lbSay('opt', `[노사] ${n.x > 0 ? '구단주 측' : '선수협회'}이 CBA 탈퇴를 통보 — ${lbSeason(c.opt)} 시즌 뒤 만료, 이번 시즌 안에 새 협약이 필요`, 'hot'); n.E = c.opt; }
    else { lbSay('opt', `[노사] 양측 모두 CBA 탈퇴를 하지 않기로 — 현 협약은 ${lbSeason(c.to)}까지, 협상은 내년으로`); n.E = c.to; } }
  const fin = n.E != null ? n.E : null;
  if (fin === y && (d === 10 || d === 40 || d === 70)) lbSay('t' + d, d === 10 ? `[노사] 본협상 시작 — 쟁점: 선수 몫(BRI)·에이프런 벌칙·최저 연봉` : d === 40 ? `[노사] 협상 ${n.x > .1 ? '난항 — 구단 측 "적자 구단이 많다"' : '진전 — 실무 합의 일부 도달'}` : `[노사] 만료가 다가온다 — ${n.out === 'late' ? '막판 타결 기대' : n.out === 'early' ? '' : '직장 폐쇄 가능성 거론'}`);
  if (fin === y && d === 70) lbMsg('own3', { from: '구단주', title: 'CBA 만료 대비', body: `구단주: "협상이 ${n.out === 'late' ? '막판까지 갈 것 같습니다' : '쉽지 않습니다'}. 만료(7월 1일) 뒤 직장 폐쇄가 되면 트레이드·FA·재계약이 모두 멈춥니다. 꼭 잡을 선수가 있으면 그 전에 정리합시다."` });
}
/* 만료(드래프트 직후, offseasonRest 전). 조기·막판 합의면 새 규칙 발효, 아니면 직장 폐쇄 시작 */
function lbExpiry(quick) {   /* quick: 요약 시즌(번인·휴식) — 직장 폐쇄는 바로 합의로 끝낸다 */
  const c = lbEnsure(), y = G.year, n = c.neg;
  if (n && n.out === 'early' && n.ann && n.eff === y + 1) { n.done = true; lbAdopt('early', y + 1); return; }
  const E = n && n.E != null ? n.E : c.to; if (y !== E) return;
  const nn = n || (c.neg = lbDraw()); if (nn.out === 'early') nn.out = 'late';   /* 탈퇴 결정 전 합의가 안 났으면 막판 합의로 */
  if (nn.out === 'late') { nn.done = true; say(`[노사] 만료 직전 새 CBA 타결 — 직장 폐쇄 없이 7월 FA 시장이 열린다`, 'hot'); lbAdopt('late', y + 1); return; }
  const kind = nn.out === 'off' ? 'off' : 'season'; if (quick) { nn.done = true; say(`[노사] CBA 만료 뒤 짧은 직장 폐쇄 끝에 새 CBA 타결`, 'hot'); lbAdopt(nn.out, y + 1); return; }
  c.lock = { kind, y: y + 1, g: kind === 'season' ? nn.g : 82, liftT: nn.liftT, done: false, out: nn.out };
  say(`[노사] CBA 만료 — 리그가 직장 폐쇄 선언. 트레이드·FA·재계약·서머리그가 멈춘다`, 'hot');
  if (G.metrics) G.metrics.fan = clamp((G.metrics.fan || 55) - (kind === 'season' ? 2 : 1), 0, 100);
  lbMsg('lock', { from: '리그 사무국', title: '직장 폐쇄 선언', body: `${c.name}이 만료돼 직장 폐쇄가 시작됐습니다. 합의 전까지 트레이드·FA 영입·재계약·연장 협상과 선수 연락이 모두 금지됩니다. 재계약 대상 선수의 권리는 그대로 남습니다.` });
}
/* 직장 폐쇄 해제: 새 CBA 발효 → 짧게 몰린 FA 시장 */
function lbLift() {
  const c = G.cba, L = c.lock; if (!L || L.done) return; L.done = true; if (c.neg) c.neg.done = true; const season = L.kind === 'season';
  if (G.metrics) G.metrics.fan = clamp((G.metrics.fan || 55) - (season ? 4 : 2), 0, 100);   /* 시즌 단축은 팬 관심 크게 하락(1999·2011 관중·시청률 감소) */
  say(season ? `[노사] 직장 폐쇄 끝 — 새 CBA 합의, ${L.g}경기 단축 시즌. FA 시장이 며칠 동안 몰려 열린다` : `[노사] 직장 폐쇄 끝 — 새 CBA 합의, 정규시즌은 예정대로. FA 시장이 짧게 열린다`, 'hot');
  lbAdopt(L.out, L.y);
  const F = G.fam; if (F && F.open) { F.lock = false;
    if (season) { const own = F.own; F.own = false; const was = F.inst; F.inst = true; faRunAll(F.y, 2); F.inst = was; F.own = own; faClose(true); c.pendUntil = G.S.day + 5; if (G.S) G.S.roles = beginSeason(); }
    else F.post = true; }
  lbMsg('lift', { from: '리그 사무국', title: '직장 폐쇄 해제', body: season ? `새 CBA 합의로 직장 폐쇄가 끝났습니다. 시즌은 ${L.g}경기로 줄었습니다. 다른 구단은 남은 FA와 바로 계약했고, 우리 재계약 대상은 5일 동안 권리가 남습니다.` : `새 CBA 합의로 직장 폐쇄가 끝났습니다. 개막 전까지 FA 시장이 짧게 열립니다.` });
}
/* 정규시즌 시작 때 단축 일수 */
const lbLockDays = () => { const c = G && G.cba, L = c && c.lock; return L && !L.done && L.kind === 'season' && L.y === G.year ? LB_LOCK_L[L.g] || 0 : 0; };
const lbView = () => { const c = lbEnsure(); if (!c) return null; const n = c.neg, L = c.lock;
  const st = L && !L.done ? '직장 폐쇄 중' : n && n.out === 'early' && n.ann && !n.done ? `새 CBA 합의(${lbSeason(n.eff)}부터 적용)` : n && n.optDone ? (n.optOut ? '탈퇴 통보 — 이번 시즌 뒤 만료, 본협상 중' : '탈퇴 없음 — 다음 시즌 본협상') : G.year >= c.opt ? '탈퇴 결정 시즌' : G.year >= c.to - 2 ? '노사 탐색' : G.year >= c.to - 3 ? '협상 소문' : '안정';
  return { name: c.name, from: lbSeason(c.from), to: lbSeason(c.to), opt: lbSeason(c.opt), st, r: c.r, hist: c.hist }; };
if (typeof module !== 'undefined') module.exports = { lbEnsure, lbTick, lbExpiry, lbLift, lbLocked };
