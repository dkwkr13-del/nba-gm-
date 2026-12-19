'use strict';
/* 서머리그 · 미지명 신인(UDFA) 시장 · Exhibit 10 (룰_드래프트 §80, 룰_시즌수상 Phase 4·4.5, 드래프트_드래프트데이 7-2·7-3·8-3, 룰_CBA재정 언드래프티 옵션)
   흐름: 드래프트 종료 → 미지명 신인은 '서머리그 보류'(AI가 오프시즌 FA·투웨이로 먼저 데려가지 않음)
     ① 초청 기간(오프시즌 1~2일차): 우리는 미지명 신인을 최대 SL_INV명 서머리그에 초청하거나 바로 계약(투웨이·Exhibit 10·최저 2년)
     ② 서머리그(오프시즌 2일차 또는 [서머리그 시뮬]): 30팀 × 5경기. 출전 = 루키·2년차(추정 76 미만)·투웨이·Exhibit 10·초청 UDFA.
        AI는 우리 선택 뒤 남은 UDFA를 초청(하위 팀일수록 적극 — §80-B 탱킹팀 투자)
     ③ 종료 직후(Phase 4.5): UDFA 등급(Elite/Strong/Average/Poor, 서머 평균 득점 기준) → 각 팀이 자기 초청 선수와 먼저 계약(독점 협상권)
        우리 초청 선수는 독점 기간(오프시즌 4일차까지 또는 [독점 협상 종료]) 동안 우리만 계약 가능. 이후 남은 선수는 리그 경쟁 입찰
     ④ Exhibit 10: 비보장 캠프 계약(최저 연봉, 캡 미산입·단순화). 캠프 중반 코치 평가 → 투웨이/정식 전환 또는 개막 때 방출(G리그 장려금 $75K × 물가)
   서머리그 기록은 게임 내 시뮬 결과(관측값)이며 결과는 선수·연도 해시로 결정한다(주 난수열 불변).
   기록이 만드는 정보: 참가 선수의 추정치(est)가 관측된 경기력 쪽으로 일부 이동. 실제 능력치 변화는 성장 보너스(다음 오프시즌, 소폭)뿐 — 서머리그 MVP라고 잠재가 오르지는 않는다(2026-12-14: 실제 수준 맞춤으로 +3 잠재 삭제).
   summer.js는 deadcap.js 다음, logos.js 앞에 로드. */
const SL_GAMES = 5, SL_INV = 4, E10_ROSTER = 21, E10_BONUS = .075, SL_WIN_DAY = 4;
const SL_GRADE_KO = { elite: 'Elite', strong: 'Strong', avg: 'Average', poor: 'Poor' };
const E10_GRADE_KO = { A: 'A (전환 추천)', B: 'B (경계선)', C: 'C (방출 권고)' };
const slNow = () => G && G.sl && G.sl.y === G.year ? G.sl : null;
const e10Of = t => (G && G.e10 && G.e10[t]) || [];
function ensureE10() { if (!G) return; G.e10 = G.e10 || {}; for (let t = 0; t < 30; t++) G.e10[t] = G.e10[t] || []; }
const isUdfa = p => p && p.udfa != null && p.udfa === G.year - 1 && p.team == null;
const slBoard = p => { const c = G.drafted || []; const i = c.indexOf(p); return i >= 0 ? i + 1 : null; };
const slGrade = a => !a || !a.g ? null : a.mvp || a.pts / a.g >= 18 ? 'elite' : a.pts / a.g >= 12 ? 'strong' : a.pts / a.g >= 8 ? 'avg' : 'poor';
const slLine = a => a && a.g ? `${a.g}경기 ${(a.pts / a.g).toFixed(1)}점 ${(a.reb / a.g).toFixed(1)}리바 ${(a.ast / a.g).toFixed(1)}어시 · ${(a.min / a.g).toFixed(0)}분` : '기록 없음';

// ── ① 드래프트 종료 직후 (draftFinish, G.year 증가 후) ──
function slSetup() {
  if (G.user == null) return; ensureE10();
  G.sl = { y: G.year, st: 'inv', inv: { [me()]: [] }, box: {}, rec: {}, mvp: null, champ: null, res: {}, win: false, log: [] };
  const n = G.fa.filter(isUdfa).length;
  addMsg({ from: '스카우트팀', title: '서머리그 초청 · 미지명 신인 시장', body: `드래프트에서 지명받지 못한 신인 ${n}명이 자유계약 대상입니다.\n① 영입·계약 > 서머리그에서 최대 ${SL_INV}명을 우리 서머리그 팀에 초청하거나, 바로 투웨이·Exhibit 10(캠프 계약)·최저 2년 계약을 맺을 수 있습니다.\n② 서머리그는 오프시즌 2일차에 열립니다(라스베이거스 방식: 팀당 4경기 뒤 상위 4팀 준결승·결승, 나머지는 순위전 1경기). 우리 루키·2년차·투웨이 선수도 출전하고, 상위 지명 신인은 실제처럼 몇 경기 뛴 뒤 쉬기도 합니다.\n③ 끝나면 우리 초청 선수와는 오프시즌 ${SL_WIN_DAY}일차까지 독점 협상할 수 있습니다. 그 뒤엔 리그 전체 경쟁입니다.` });
}
// AI 오프시즌 FA·투웨이 채우기가 서머리그 전에 미지명 신인을 데려가지 않도록 (engine/twoway에서 확인)
const slHeld = p => !!(p && p.slHold && G.sl && G.sl.st === 'inv');

// ── 출전 명단 ──
function slRoster(t) {
  const S = G.sl, yo = p => typeof yosOf === 'function' ? yosOf(p) : Math.max(0, G.year - p.draftYear - 1);
  const reg = G.teams[t].filter(p => (p.draftYear === G.year - 1 && p.pick) || (yo(p) <= 1 && p.est < 76 && p.age <= 24));
  const inv = (S.inv[t] || []).map(id => G.fa.find(q => q.id === id)).filter(p => p && isUdfa(p));
  const L = [...reg, ...(typeof twOf === 'function' ? twOf(t) : []), ...e10Of(t), ...inv];
  const u = [...new Set(L)]; u.sort((a, b) => b.est - a.est); return u.slice(0, 12);
}
// AI 초청: 우리 선택 뒤 남은 UDFA. 하위 팀부터(탱킹팀 3명, 중위 2명, 상위 1명)
function slAIInvite() {
  const S = G.sl, taken = new Set(Object.values(S.inv).flat()), pool = G.fa.filter(p => isUdfa(p) && !taken.has(p.id));
  const order = [...Array(30).keys()].filter(t => t !== me()).sort((a, b) => (G.wins[a] || 0) - (G.wins[b] || 0));
  order.forEach((t, i) => { const n = i < 10 ? 3 : i < 20 ? 2 : 1; S.inv[t] = S.inv[t] || [];
    const c = pool.filter(p => !taken.has(p.id)).map(p => [p, p.est + (hrand('slinv', G.year, t, p.id) - .5) * 6]).sort((a, b) => b[1] - a[1]).slice(0, n);
    for (const [p] of c) { S.inv[t].push(p.id); taken.add(p.id); } });
}
// ── ② 경기 (해시 결정) ──
/* 라스베이거스 서머리그 실제 방식(2023~): 팀당 4경기 → 성적 상위 4팀 준결승·결승, 나머지 26팀은 순위전 1경기. 대부분 5경기, 결승 두 팀 6경기.
   쉬는 선수(실제 2026: 로터리 14명 중 1·9순위 2경기, 4·8·10순위 4경기 뒤 종료, 2년차는 2~3경기가 흔함): 상위 지명·2년차는 몇 경기만 뛰고 빠지고,
   초청·캠프·투웨이 선수(평가 받으러 온 선수)는 끝까지 뛴다. 그 밖에 가벼운 부상·휴식으로 한 경기 쉬는 일이 경기당 4% */
const SL_REG = 4;
function slStop(p) {   // 이 선수가 뛸 최대 경기 수
  const h = hrand('slstop', G.year, p.id); if (p.team == null || p.e10 || p.tw) return 9;
  const rk = p.draftYear === G.year - 1 && p.pick ? p.pick : null;
  if (rk && rk <= 5) return 2 + Math.floor(h * 4); if (rk && rk <= 14) return 3 + Math.floor(h * 3); if (rk) return 4 + Math.floor(h * 3);
  return 2 + Math.floor(h * 4);   // 2년차
}
const slPlays = (x, g) => g < x.stop && hrand('slknock', G.year, x.p.id, g) >= .04;
function slSim() {
  const S = slNow(); if (!S || S.st !== 'inv') return { ok: false, msg: '서머리그 초청 기간이 아닙니다.' };
  slAIInvite(); const R = {};
  for (let t = 0; t < 30; t++) { R[t] = slRoster(t).map(p => ({ p, form: p.ovr + 2.5 * slN(p.id, 'form'), stop: slStop(p) })); S.rec[t] = [0, 0, 0]; }
  S.games = []; const play = (a, b, r, k) => { const pa = slTeamGame(R[a], r), pb = slTeamGame(R[b], r); let sa = pa.pts, sb = pb.pts;
    if (sa === sb) { const ot = 3 + Math.floor(hrand('slot', G.year, r, a, b) * 6); if (pa.str + slN('ot' + a, r) >= pb.str + slN('ot' + b, r)) sa += ot; else sb += ot; }   // 동점 → 연장(2분)
    const wa = sa > sb; S.rec[a][wa ? 0 : 1]++; S.rec[b][wa ? 1 : 0]++; S.rec[a][2] += sa - sb; S.rec[b][2] += sb - sa; S.games.push({ r, k, a, b, pa: sa, pb: sb }); return wa ? a : b; };
  for (let g = 0; g < SL_REG; g++) { const ord = [...Array(30).keys()].sort((a, b) => hrand('slp', G.year, g, a) - hrand('slp', G.year, g, b)); for (let k = 0; k < 30; k += 2) play(ord[k], ord[k + 1], g, 'reg'); }
  const rank = [...Array(30).keys()].sort((a, b) => S.rec[b][0] - S.rec[a][0] || S.rec[b][2] - S.rec[a][2] || hrand('slrk', G.year, a) - hrand('slrk', G.year, b));
  S.seed = rank.slice(0, 4); const w1 = play(rank[0], rank[3], SL_REG, 'semi'), w2 = play(rank[1], rank[2], SL_REG, 'semi');
  for (let k = 4; k < 30; k += 2) play(rank[k], rank[k + 1], SL_REG, 'cons');
  S.champ = play(w1, w2, SL_REG + 1, 'final');
  for (let t = 0; t < 30; t++) for (const x of R[t]) { const a = S.box[x.p.id]; if (a) a.t = t; }
  // MVP: 3경기 이상, 기록 + 팀 성적(실제 MVP는 상위 팀 주득점원)
  const cand = Object.entries(S.box).filter(([, a]) => a.g >= 3).map(([id, a]) => [+id, (a.pts + .5 * a.reb + .7 * a.ast) / a.g * (1 + .05 * S.rec[a.t][0])]).sort((x, y) => y[1] - x[1]);
  S.mvp = cand.length ? cand[0][0] : null; if (S.mvp != null) S.box[S.mvp].mvp = true;
  S.st = 'done'; S.win = true; slEffects(R); slEvaluate();
  return { ok: true, msg: '서머리그 종료' };
}
function slN(id, k) { const r = j => hrand('sl', G.year, id, k, j); return (r(1) + r(2) + r(3) + r(4) - 2) * 1.73; }
const SL_BASE = [27, 26, 25, 24, 23, 21, 19, 17, 15, 13, 11, 9];
function slTeamGame(Lall, g) {   // 40분 경기(팀 200분). 그날 뛰는 선수끼리 출전 시간을 나눈다
  const S = G.sl, L = Lall.filter(x => slPlays(x, g)), sum = SL_BASE.slice(0, L.length).reduce((a, b) => a + b, 0), sc = sum > 200 ? 200 / sum : 1; let str = 0, pts = 0, used = 0;
  L.forEach((x, i) => { const p = x.p, perf = x.form + 3 * slN(p.id, 'g' + g), lvl = perf - 64, min = clamp(Math.max(SL_BASE[i], p.team == null || p.e10 ? 18 : 0) * sc * (1 + .12 * slN(p.id, 'm' + g)), 4, 36), f = min / 30;   // 초청·캠프 선수는 평가 목적상 최소 18분
    const pt = clamp(Math.round((10.5 + .65 * lvl + (p.usgVis - .18) * 45) * f * (1 + .2 * slN(p.id, 'p' + g))), 0, 42);
    const big = BIGS.has(p.arch), gd = GUARDS.has(p.arch);
    const rb = Math.max(0, Math.round((big ? 8 : gd ? 3.5 : 5) * (1 + lvl * .02) * f * (1 + .3 * slN(p.id, 'r' + g))));
    const as = Math.max(0, Math.round((gd ? 5.5 : big ? 1.5 : 2.5) * (1 + lvl * .02) * f * (1 + .35 * slN(p.id, 'a' + g))));
    const a = S.box[p.id] = S.box[p.id] || { g: 0, min: 0, pts: 0, reb: 0, ast: 0, perf: 0 }; a.g++; a.min += min; a.pts += pt; a.reb += rb; a.ast += as; a.perf += perf;
    str += (perf - 64) * min / 200; pts += pt; used += min; });
  const fill = Math.max(0, 200 - used); str += -4 * fill / 200; pts += Math.round(fill * SL_FILL * (1 + .15 * slN('fill' + Lall.length, g)));   // 남는 시간은 이름 없는 초청 선수(G리그급)
  return { str, pts };
}
const SL_FILL = .56;   // G리그급 선수 분당 약 0.55점 → 팀 평균 약 91점(2026 라스베이거스 실제 90.7점, ESPN)
// 결과 반영: 추정치 이동(관측 정보), MVP·돌풍·부진 이벤트
function slEffects(R) {
  const S = G.sl, u = me(), M = G.metrics, ours = [];
  for (let t = 0; t < 30; t++) for (const x of R[t]) { const p = x.p, a = S.box[p.id]; if (!a || !a.g) continue;
    const obs = a.perf / a.g, d = clamp(.25 * Math.min(1, a.g / 5) * (obs - p.est), -3, 3); p.est += d;   /* 실제 구단도 서머리그는 작게 본다: 5경기 기준 차이의 25%, 적게 뛰면 그만큼 덜 */ p.sl = { y: G.year, g: a.g, min: a.min, pts: a.pts, reb: a.reb, ast: a.ast, t, mvp: !!a.mvp };
    const ppg = a.pts / a.g; if (a.mvp || ppg >= 25) p.slRb = 1; else if (ppg >= 12 && S.rec[t][0] >= 3) p.slRb = .5;
    if (t === u) ours.push(p); }
  const mv = S.mvp != null ? findPlayer(S.mvp) || G.fa.find(q => q.id === S.mvp) : null;
  const fin = (S.games || []).find(x => x.k === 'final');
  S.log.push(`🏆 서머리그 우승: ${teamName(S.champ)} (${S.rec[S.champ][0]}승 ${S.rec[S.champ][1]}패)${fin ? ` — 결승 ${ABBR[fin.a]} ${fin.pa} : ${fin.pb} ${ABBR[fin.b]}` : ''}`);
  if (mv) S.log.push(`⭐ 서머리그 MVP: ${mv.name} (${ABBR[S.box[S.mvp].t]}) — ${slLine(S.box[S.mvp])}`);
  say(`서머리그 우승 ${ABBR[S.champ]}${mv ? ` · MVP ${mv.name}(${ABBR[S.box[S.mvp].t]})` : ''}`, 'news');
  const flop = ours.filter(p => p.draftYear === G.year - 1 && p.pick && p.pick <= 30 && p.sl.pts / p.sl.g <= 10);
  let tail = '';
  if (mv && S.box[S.mvp].t === u) { M.fan = clamp(M.fan + 2, 0, 100); M.media = clamp(M.media + 1, 0, 100); tail += `\n⭐ ${mv.name}이(가) 서머리그 MVP! 팬 기대 +2 · 언론 +1. (SL-MVP-01)`; }
  for (const p of flop) { M.fan = clamp(M.fan - 1, 0, 100); tail += `\n⚠️ 1라운드 신인 ${p.name}의 부진(평균 ${(p.sl.pts / p.sl.g).toFixed(1)}점)으로 팬 기대 −1. (SL-FLOP-01)`; }
  addMsg({ from: '코치진', title: `서머리그 결과: ${teamName(u)} ${S.rec[u][0]}승 ${S.rec[u][1]}패`, body: `${ours.length ? ours.sort((a, b) => b.sl.pts / b.sl.g - a.sl.pts / a.sl.g).map(p => `${p.name}: ${slLine(p.sl)}`).join('\n') : '출전 선수가 없었습니다.'}${tail}\n\n${S.log.join('\n')}\n(서머리그 기록은 게임 내 시뮬 결과입니다. 우리 스카우트의 추정치에 경기 내용이 일부 반영됐습니다.)` });
}
// ── ③ Phase 4.5: 등급 → 각 팀 자기 초청 선수 우선 계약 ──
function slEvaluate() {
  const S = G.sl, u = me();
  for (const t in S.inv) for (const id of S.inv[t]) { const p = G.fa.find(q => q.id === id); if (!p || !isUdfa(p)) continue; const a = S.box[id]; S.res[id] = { t: +t, g: slGrade(a) || 'poor', out: null }; }
  for (const id in S.res) { const r = S.res[id]; if (r.t === u) continue; const p = G.fa.find(q => q.id === +id); if (p) slAIDecide(r.t, p, r); }
  const mine = Object.entries(S.res).filter(([, r]) => r.t === u);
  if (mine.length) addMsg({ from: '스카우트팀', title: '서머리그 초청 선수 계약 검토 (독점 협상 중)', body: `${mine.map(([id, r]) => { const p = G.fa.find(q => q.id === +id); return p ? `${p.name}: ${slLine(S.box[id])} → ${SL_GRADE_KO[r.g]}` : null; }).filter(Boolean).join('\n')}\n\n오프시즌 ${SL_WIN_DAY}일차까지 우리만 협상할 수 있습니다(영입·계약 > 서머리그). 등급이 높을수록 다른 팀의 보장 제안이 기다리고 있어 낮은 조건은 거절될 수 있습니다.\n등급 기준(룰_시즌수상 Phase 4.5): Elite 평균 18점+ 또는 MVP · Strong 12~17점 · Average 8~11점 · Poor 8점 미만.` });
  for (const p of G.fa) if (p.slHold && !(S.res[p.id] && S.res[p.id].t === u && !S.res[p.id].out)) p.slHold = false;   // 우리 초청 선수만 독점 기간 동안 보류
}
function slAIDecide(t, p, r) {
  const R = G.teams[t], tw = typeof twOf === 'function' ? twOf(t).length : 9, roomE = R.length + e10Of(t).length < E10_ROSTER, twOk = tw < TW_MAX && twEligible(p);
  let kind = null;
  if (r.g === 'elite') kind = R.length < 15 ? 'std' : twOk ? 'tw' : roomE ? 'e10' : null;
  else if (r.g === 'strong') kind = twOk ? 'tw' : roomE ? 'e10' : null;
  else if (r.g === 'avg') kind = roomE && e10Of(t).length < 2 && hrand('sle10', G.year, t, p.id) < .6 ? 'e10' : null;
  if (kind) { slContract(t, p, kind); r.out = { t, kind }; }
}
function slContract(t, p, kind) {
  ensureE10(); const i = G.fa.indexOf(p); if (i < 0) return false; const k = price(G.year); p.slHold = false;
  if (kind === 'tw') { if (typeof twSign === 'function') return twSign(t, p.id).ok; return false; }
  G.fa.splice(i, 1); Object.assign(p, { team: t, sal: minPay(p, G.year), sched: null, opt: null, rookie: false }); if (typeof markFA === 'function') markFA(p, t);
  if (kind === 'std') { p.years = 2; p.sched = [p.sal, minPay(p, G.year + 1)]; G.teams[t].push(p); assignRoles(t); say(`${ABBR[t]} 미지명 신인 ${p.name} 최저 연봉 2년 계약`, t === me() ? 'trade' : 'news'); }
  else { p.years = 1; p.e10 = { y: G.year, gr: null }; G.e10[t].push(p); say(`${ABBR[t]} ${p.name} Exhibit 10(캠프) 계약`, t === me() ? 'trade' : 'news'); }
  return true;
}
// 독점 기간 종료 → 남은 UDFA 리그 경쟁 입찰 (하위 팀 우선, 등급 순)
function slCloseWindow() {
  const S = slNow(); if (!S || !S.win) return; S.win = false; const u = me();
  const left = Object.entries(S.res).filter(([, r]) => !r.out && r.g !== 'poor').map(([id, r]) => [G.fa.find(q => q.id === +id), r]).filter(([p]) => p && isUdfa(p));
  const rank = { elite: 0, strong: 1, avg: 2 }; left.sort((a, b) => rank[a[1].g] - rank[b[1].g] || b[0].est - a[0].est);
  const order = [...Array(30).keys()].filter(t => t !== u).sort((a, b) => (G.wins[a] || 0) - (G.wins[b] || 0));
  for (const [p, r] of left) { for (const t of order) { if (r.out) break; if (r.t === t) continue; slAIDecide(t, p, r); } }
  for (const p of G.fa) p.slHold = false;
  if (typeof twOffseasonFill === 'function') twOffseasonFill();   // 남은 투웨이 슬롯 (서머리그 보류가 풀린 뒤)
  const sig = Object.values(S.res).filter(r => r.out).length;
  S.log.push(`📋 미지명 신인 계약: 서머리그 초청 ${Object.keys(S.res).length}명 중 ${sig}명 계약`);
}
// ── 우리 계약 제안 (결과는 선수·종류 해시로 고정: 같은 제안을 반복해도 답이 같다) ──
const SL_KIND_KO = { std: '최저 연봉 2년(보장)', tw: '투웨이', e10: 'Exhibit 10(캠프 계약)' };
function udfaSign(pid, kind) {
  const S = slNow(), u = me(), p = G.fa.find(q => q.id === pid);
  if (!p || !isUdfa(p)) return { ok: false, msg: '계약할 수 있는 미지명 신인이 아닙니다.' };
  if (G.phase !== 'off' && G.phase !== 'pre') return { ok: false, msg: '미지명 신인 계약은 오프시즌·프리시즌에만 합니다.' };
  if (!SL_KIND_KO[kind]) return { ok: false, msg: '계약 종류 오류' };
  const r = S && S.res[pid], ownWin = S && S.win && r && r.t === u, othersWin = S && S.win && r && r.t !== u && !r.out && p.slHold;
  if (othersWin) return { ok: false, msg: `${ABBR[r.t]}이(가) 독점 협상 중입니다.` };
  // 거절 판단 (공개 정보: 서머리그 등급 또는 빅보드 순위)
  const g = r ? r.g : S && S.st === 'done' && S.box[pid] ? slGrade(S.box[pid]) : null, bb = slBoard(p), h = hrand('udfa', G.year, pid, kind);
  let no = null;
  if (g === 'elite') { if (kind === 'e10' || (kind === 'tw' && !(ownWin && h < .5))) no = '여러 팀이 보장 계약을 제시하고 있습니다. 최저 연봉 2년(보장) 이상이어야 합니다.'; }
  else if (g === 'strong') { if (kind === 'e10' && !(ownWin && h < .4)) no = '다른 팀들이 투웨이 이상을 제시하고 있습니다. 캠프 계약으로는 잡을 수 없습니다.'; }
  else if (!g && bb && bb <= 70 && kind === 'e10' && h < .7) no = '미지명 상위권(빅보드 70위 안) 선수라 여러 팀이 투웨이를 제시하고 있습니다.';
  if (no) { slRec(pid, kind, false); return { ok: false, msg: `${p.name} 측 거절: ${no}` }; }
  const R = G.teams[u];
  if (kind === 'std') { if (R.length >= 15) return { ok: false, msg: '정규 로스터가 가득 찼습니다(15명).' }; if (typeof ownerGate === 'function') { const og = ownerGate(P.MINSAL * price(G.year)); if (!og.ok) return og; } }
  if (kind === 'tw') { if (twOf(u).length >= TW_MAX) return { ok: false, msg: `투웨이 슬롯 ${TW_MAX}개가 모두 찼습니다.` }; if (!twEligible(p)) return { ok: false, msg: '투웨이 자격이 없습니다.' }; }
  if (kind === 'e10' && R.length + e10Of(u).length >= E10_ROSTER) return { ok: false, msg: `오프시즌 로스터 한도(정규+Exhibit 10 ${E10_ROSTER}명)에 찼습니다.` };
  if (!slContract(u, p, kind)) return { ok: false, msg: '계약 실패' };
  if (r) r.out = { t: u, kind }; if (S && S.st === 'inv') for (const t in S.inv) S.inv[t] = S.inv[t].filter(x => x !== pid);
  slRec(pid, kind, true); return { ok: true, msg: `${p.name}: ${SL_KIND_KO[kind]} 계약${kind === 'e10' ? ' — 캠프 뒤 전환 또는 방출' : ''}` };
}
function slRec(pid, kind, ok) { const S = slNow(); if (S) (S.offers = S.offers || []).push({ pid, kind, ok }); }
function slInvite(pid, on) {
  const S = slNow(), u = me(); if (!S || S.st !== 'inv') return { ok: false, msg: '초청 기간이 아닙니다.' };
  const p = G.fa.find(q => q.id === pid); if (!p || !isUdfa(p)) return { ok: false, msg: '미지명 신인만 초청할 수 있습니다.' };
  const L = S.inv[u] = S.inv[u] || [];
  if (!on) { S.inv[u] = L.filter(x => x !== pid); return { ok: true, msg: `${p.name} 초청 취소` }; }
  if (L.includes(pid)) return { ok: true, msg: '이미 초청했습니다.' }; if (L.length >= SL_INV) return { ok: false, msg: `초청은 최대 ${SL_INV}명입니다.` };
  L.push(pid); return { ok: true, msg: `${p.name} 서머리그 초청 (계약 아님 — 끝난 뒤 독점 협상권)` };
}
// 오프시즌 진행 훅 (stepCore 'off'), 프리시즌 시작 시 보정
function slTick() {
  if ((typeof lbLocked === 'function' && lbLocked())) return;   /* 직장 폐쇄: 서머리그 취소(2011) */
  const S = slNow(); if (!S) return;
  if (S.st === 'inv' && G.t >= 2) slSim();
  if (S.win && G.t >= SL_WIN_DAY) slCloseWindow();
}
function slFinishAll() { const S = slNow(); if (!S) { if (G.fa) for (const p of G.fa) p.slHold = false; return; } if (S.st === 'inv') slSim(); if (S.win) slCloseWindow(); }

// ── ④ Exhibit 10: 캠프 평가(프리시즌 10일차) · 전환 · 개막 정리 ──
function e10Camp() {
  ensureE10(); const lines = [];
  const cs = typeof campScore === 'function';   // camp.js: 캠프 점수(훈련·프리시즌) 기준
  for (let t = 0; t < 30; t++) { const R = G.teams[t], line = cs ? campLine(t) : R.length ? R.map(p => p.est).sort((a, b) => b - a)[Math.min(12, R.length - 1)] : 60;
    for (const p of e10Of(t)) { const s = (cs ? campScore(p) : p.ovr + 2 * slN(p.id, 'camp')) - line; p.e10.gr = s >= -2 ? 'A' : s >= -6 ? 'B' : 'C'; if (t === me()) lines.push(`${p.name}: ${E10_GRADE_KO[p.e10.gr]}`); } }
  if (lines.length) addMsg({ from: '코치진', title: '캠프 평가: Exhibit 10 선수', body: `${lines.join('\n')}\n\n개막 전까지 투웨이 전환·정식 계약 전환·방출을 정하세요. 정하지 않은 선수는 개막 때 방출되며 G리그 합류 장려금 ${fmt(E10_BONUS * price(G.year))}을 지급합니다.\n(코치 평가는 캠프 관찰 의견입니다. 우리 정규 로스터 13번째 선수와의 비교 기준.)` });
}
function e10Move(t, pid, to) {
  ensureE10(); const L = e10Of(t), p = L.find(q => q.id === pid); if (!p) return { ok: false, msg: 'Exhibit 10 선수가 아닙니다.' };
  if (G.phase !== 'off' && G.phase !== 'pre' && to !== 'cut') return { ok: false, msg: '지금은 전환할 수 없습니다.' };
  const R = G.teams[t];
  if (to === 'tw') { if (twOf(t).length >= TW_MAX) return { ok: false, msg: `투웨이 슬롯 ${TW_MAX}개가 모두 찼습니다.` };
    if (!twEligible(Object.assign({}, p, { tw: false, team: null }))) return { ok: false, msg: '투웨이 자격이 없습니다.' };
    L.splice(L.indexOf(p), 1); delete p.e10; Object.assign(p, { tw: true, team: t, sal: 0, years: 0, twYears: 1, twMode: 'auto', twG: 0, gl: null, ss: null, twExp: false }); ensureTW(); G.tw[t].push(p);
    say(`${ABBR[t]} ${p.name} Exhibit 10 → 투웨이 전환`, t === me() ? 'trade' : 'news'); return { ok: true, msg: `${p.name} 투웨이 전환 (Exhibit 10 장려금 없음)` }; }
  if (to === 'std') { if (R.length >= 15) return { ok: false, msg: '정규 로스터가 가득 찼습니다(15명).' };
    if (t === me() && typeof ownerGate === 'function') { const og = ownerGate(p.sal); if (!og.ok) return og; }
    L.splice(L.indexOf(p), 1); delete p.e10; Object.assign(p, { team: t, years: 1 }); R.push(p); assignRoles(t);
    say(`${ABBR[t]} ${p.name} Exhibit 10 → 정식 계약(최저 1년, 개막 전 비보장)`, t === me() ? 'trade' : 'news'); return { ok: true, msg: `${p.name} 정식 로스터 합류 (최저 연봉 1년 · 개막 전까지 비보장)` }; }
  // 방출: G리그 합류 장려금 (룰_시즌수상 Phase 4.5 $75K, CBA 문서 $50K~75K 중 상한) — 우리 구단만 재정 원장에 기록
  L.splice(L.indexOf(p), 1); delete p.e10; Object.assign(p, { team: null, sal: 0, years: 0 }); G.fa.push(p);
  const bonus = E10_BONUS * price(G.year);
  if (t === me() && typeof ensureFin === 'function' && ensureFin()) { const c = G.fin.cur; c.e10 = (c.e10 || 0) + bonus; finLog('e10', `Exhibit 10 방출 장려금: ${p.name}`, -bonus); }
  return { ok: true, msg: `${p.name} 방출 (G리그 합류 장려금 ${fmt(bonus)})` };
}
function e10Finalize() {   // 개막(startReg): AI는 A평가 → 투웨이(슬롯 있으면), 나머지 방출. 우리 미결정 선수는 방출
  ensureE10(); const u = me(), cut = [];
  for (let t = 0; t < 30; t++) for (const p of e10Of(t).slice()) {
    if (t === u) { cut.push(p.name); e10Move(t, p.id, 'cut'); continue; }
    const gr = p.e10.gr || 'C'; let r = { ok: false };
    if (gr === 'A') r = e10Move(t, p.id, twOf(t).length < TW_MAX ? 'tw' : 'std'); if (!r.ok) e10Move(t, p.id, 'cut'); }
  if (cut.length) addMsg({ from: '운영팀', title: 'Exhibit 10 선수 개막 정리', body: `개막 전까지 전환하지 않은 ${cut.join(', ')}을(를) 방출했습니다. G리그 합류 장려금 ${fmt(E10_BONUS * price(G.year))}씩 지출.` });
}
if (typeof module !== 'undefined') module.exports = { slGrade };
