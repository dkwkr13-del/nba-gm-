'use strict';
/* 프리시즌 캠프 경쟁 (룰_시즌수상 Phase 5 훈련 캠프·Phase 6 프리시즌 경기·65-D 캠프 이벤트, 룰_선수시스템 FUN-C-03 캠프 몸 상태)
   프리시즌(G.phase 'pre', G.t 1~21, 22일차 개막)
     1일차  몸 상태 보고: 전 선수 해시 판정 — 몸 만들어 옴 15%(개막 후 30경기 실제 OVR +1) · 보통 · 난조 15%(33세+ 25%, 첫 10경기 −1)
     8일차  로스터 경쟁 시작: 우리 버블 선수(정규 13~15번째·비보장·Exhibit 10·투웨이) 서바이벌(C-02), 동포지션 추정 차 5 미만 맞대결 표시
            캠프 깜짝 스타(C-03, 팀당 35%: 저평가 젊은 선수 실제 OVR +2), 부상 우려(C-04, 우리 35%: 휴식/강행 선택), 지역 행사(C-05, 30%: 팬 +1)
     12·13·15·16·18일차  프리시즌 5경기(비공식, 순위 미반영): 주전 출전 제한, 벤치·루키 중심. 관측 기록 → 추정치 소폭 이동(±2), 젊은 벤치 활약은 다음 성장 보너스
     19일차 캠프 평가: 캠프 점수(실제 기량+캠프 해시+프리시즌 경기력) → 버블 판정(로스터 유력/경합/컷 위험)·Exhibit 10 평가(A/B/C)
     개막(startReg) AI 최종 컷: Exhibit 10 선수가 비보장 최하위보다 캠프 평가가 높으면 교체(15번째 자리 경쟁), 이후 e10Finalize
   표시: 평가 등급과 관측 기록만. 캠프 점수(숫자)는 보이지 않는다. 모든 판정은 선수·연도 해시(주 난수열 불변).
   dtrade.js 다음, logos.js 앞에 로드. */
const CAMP_PRE_DAYS = [12, 13, 15, 16, 18], CAMP_EVENT_DAY = 8, CAMP_EVAL_DAY = 19;
const SHAPE_KO = { good: '몸 만들어 옴', norm: '보통', poor: '컨디션 난조' };
const BUBBLE_KO = { safe: '로스터 유력', mid: '경합', risk: '컷 위험' };
const campNow = () => G && G.camp && G.camp.y === G.year ? G.camp : null;
function ensureCamp() { if (!G || G.user == null) return null; if (!campNow()) G.camp = { y: G.year, rec: {}, g: 0, ev: [], star: {}, battles: [], evald: false, log: [] }; return G.camp; }
const campN = (id, k) => { const r = j => hrand('camp', G.year, id, k, j); return (r(1) + r(2) + r(3) + r(4) - 2) * 1.73; };
const campPool = t => [...G.teams[t], ...(typeof twOf === 'function' ? twOf(t) : []), ...(typeof e10Of === 'function' ? e10Of(t) : [])];
function campTick() {
  const C = ensureCamp(); if (!C || G.phase !== 'pre') return; const d = G.t;
  if (d === 1) campShape();
  if (d === CAMP_EVENT_DAY) campEvents();
  const gi = CAMP_PRE_DAYS.indexOf(d); if (gi >= 0 && C.g === gi) campPreGame(gi);
  if (d === CAMP_EVAL_DAY) campEval();
}
// ── 1일차: 몸 상태 ──
function campShape() {
  const C = campNow(), mine = [];
  for (let t = 0; t < 30; t++) for (const p of campPool(t)) { const h = hrand('shape', G.year, p.id), wk = typeof chTraits === 'function' ? chTraits(p).work : .5, bad = .15 + (p.age >= 33 ? .10 : 0) + (.5 - wk) * .10, good = .15 + (wk - .5) * .12;   // 성실한 선수는 몸을 잘 만들어 오는 편(평균은 그대로)
    const k = h < good ? 'good' : h > 1 - bad ? 'poor' : 'norm'; p.shape = { y: G.year, k, on: false }; if (t === me() && k !== 'norm') { mine.push(p); if (typeof psObs === 'function') psObs(p, 'work', k === 'good' ? '+' : '-', '프리시즌 캠프', k === 'good' ? '오프시즌에 몸을 잘 만들어 왔다' : '캠프에 몸 상태가 좋지 않은 채 왔다'); } }
  C.log.push('몸 상태 보고 완료');
  addMsg({ from: '의료·트레이닝팀', title: '캠프 개막: 몸 상태 보고', body: `${mine.length ? mine.map(p => `${p.name}: ${SHAPE_KO[p.shape.k]}`).join('\n') : '모든 선수가 평소 컨디션입니다.'}\n\n몸을 잘 만들어 온 선수는 시즌 초반(약 한 달) 조금 더 좋은 경기력을, 난조인 선수는 첫 10경기 정도 고전할 수 있습니다. (트레이닝팀 관찰 의견)` });
}
const shapeD = p => p.shape && p.shape.y === G.year ? (p.shape.k === 'good' ? 1 : p.shape.k === 'poor' ? -1 : 0) : 0;
// ── 8일차: 로스터 경쟁·캠프 이벤트 ──
function campBubble(t) {   // 버블 후보: 정규 로스터 하위 3명 + 비보장 + Exhibit 10 + 투웨이
  const R = G.teams[t].slice().sort((a, b) => b.est - a.est), low = R.slice(12);
  const ng = R.filter(p => typeof guarNG === 'function' && (guarNG(p) || p.campFight));
  return [...new Set([...low, ...ng, ...(typeof e10Of === 'function' ? e10Of(t) : []), ...(typeof twOf === 'function' ? twOf(t) : [])])];
}
function campEvents() {
  const C = campNow(), u = me(), M = G.metrics; const lines = [];
  // C-02 서바이벌 / 동포지션 맞대결 (우리)
  const B = campBubble(u), grp = p => typeof posGrp === 'function' ? posGrp(p) : posP(p);
  C.battles = []; for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j]; if (grp(a) === grp(b) && Math.abs(a.est - b.est) < 5) C.battles.push([a.id, b.id]); }
  if (B.length) lines.push(`🏁 15번째 자리 서바이벌(C-02): ${B.map(p => p.name).join(', ')}${C.battles.length ? `\n   동포지션 맞대결: ${C.battles.slice(0, 4).map(([a, b]) => `${findPlayer(a).name} vs ${findPlayer(b).name}`).join(' · ')}` : ''}`);
  // C-03 캠프 깜짝 스타 (전 구단, 35%)
  for (let t = 0; t < 30; t++) { if (hrand('cstar', G.year, t) >= .35) continue;
    const R = G.teams[t].slice().sort((a, b) => b.est - a.est), cand = R.filter((p, i) => p.age <= 25 || i >= 7); if (!cand.length) continue;
    const p = cand.map(q => [q, q.ovr + 2 * campN(q.id, 'star') - q.est]).sort((x, y) => y[1] - x[1])[0][0];
    p.ovr += 2; p.peak = Math.max(p.peak, p.ovr); p.est += 1; C.star[t] = p.id;
    if (t === u) lines.push(`⭐ 캠프 깜짝 스타(C-03): ${p.name}이(가) 훈련에서 눈에 띄게 좋아졌습니다. 코치진이 로테이션 후보로 봅니다.`); else if (p.est >= 74) say(`[캠프] ${ABBR[t]} ${p.name} 캠프 MVP급 활약`, 'news'); }
  // C-04 부상 우려 (우리, 35%)
  if (hrand('cinj', G.year, u) < .35) { const top = G.teams[u].slice().sort((a, b) => b.est - a.est).slice(0, 5), p = top[Math.floor(hrand('cinjp', G.year, u) * top.length)];
    if (p) addMsg({ from: '의료진', type: 'camp_inj', title: `[결정] 훈련 중 부상 우려: ${p.name}`, body: `${p.name}이(가) 훈련 중 통증을 호소했습니다. 정밀 검사에서 큰 이상은 없지만 무리하면 악화될 수 있습니다.\n· 휴식: 프리시즌 경기에 나서지 않습니다. 전술 적응이 늦어 개막 초반 몇 경기 감각이 떨어질 수 있습니다.\n· 강행: 프리시즌을 소화하지만 부상이 커질 위험이 있습니다.\n개막 전까지 정하지 않으면 휴식으로 처리합니다.`,
      opts: [{ k: 'rest', l: '휴식' }, { k: 'push', l: '강행' }], def: 'rest', data: { pid: p.id } }); }
  // C-05 지역 행사 (우리, 30%)
  if (hrand('ctour', G.year, u) < .3) { M.fan = clamp(M.fan + 1, 0, 100); lines.push('🤝 선수단 지역 봉사 행사(C-05): 팬 관심 +1'); }
  C.log.push('로스터 경쟁 시작');
  addMsg({ from: '코치진', title: '캠프 2주차: 로스터 경쟁', body: `${lines.join('\n') || '특별한 이슈 없이 전술 훈련이 진행 중입니다.'}\n\n프리시즌 경기(5경기) 뒤 19일차에 캠프 평가가 나옵니다. 선수단 화면의 캠프 카드에서 확인하세요.` });
}
function campInjDecide(m, key) {
  const p = findPlayer(m.data.pid); if (!p) return; p.campCall = { y: G.year, k: key };
  if (key === 'push' && hrand('cinjx', G.year, p.id) < .2) p.campInj = { y: G.year, g: 3 + Math.floor(hrand('cinjg', G.year, p.id) * 10) };
  m.res = key === 'push' ? `${p.name} 강행` : `${p.name} 휴식 (프리시즌 결장)`;
}
// ── 프리시즌 경기 (비공식) ──
function campPreGame(gi) {
  const C = campNow(); C.g = gi + 1; const ord = [...Array(30).keys()].sort((a, b) => hrand('cpo', G.year, gi, a) - hrand('cpo', G.year, gi, b));
  for (let k = 0; k < 30; k += 2) { const a = ord[k], b = ord[k + 1], ra = campTeamGame(a, gi), rb = campTeamGame(b, gi);
    const wa = hrand('cpw', G.year, gi, a) < 1 / (1 + Math.exp(-(ra.str - rb.str) / 2.5)); const A = C.rec[a] = C.rec[a] || [0, 0], Bq = C.rec[b] = C.rec[b] || [0, 0]; A[wa ? 0 : 1]++; Bq[wa ? 1 : 0]++; }
  const u = me(); if (gi === 0) { const rk = G.teams[u].filter(p => p.draftYear === G.year - 1 && p.pick && p.pre && p.pre.y === G.year && p.pre.g);
    if (rk.length) addMsg({ from: '홍보팀', title: '루키 데뷔전', body: `${rk.map(p => `${p.name}(${p.pick}순위): ${p.pre.min.toFixed(0)}분 ${p.pre.pts}점 ${p.pre.reb}리바 ${p.pre.ast}어시`).join('\n')}\n프리시즌 첫 경기에서 신인들이 NBA 무대에 데뷔했습니다. (비공식 경기)` }); }
}
function campTeamGame(t, gi) {
  const L = campPool(t).filter(p => !(p.campCall && p.campCall.y === G.year && p.campCall.k === 'rest')).sort((a, b) => b.est - a.est).slice(0, 17);
  const base = [22, 22, 21, 21, 20, 20, 19, 18, 17, 16, 14, 12, 10, 9, 8, 7, 6]; let str = 0, used = 0;   // 프리시즌: 하위·투웨이·캠프 선수도 기회
  L.forEach((p, i) => { const g = 'p' + gi, perf = p.ovr + shapeD(p) + 2 * campN(p.id, 'form') + 3 * campN(p.id, g), lvl = perf - 64, min = clamp(base[i] * (1 + .12 * campN(p.id, 'm' + gi)), 4, 30), f = min / 30;
    const pts = clamp(Math.round((10.5 + .65 * lvl + (p.usgVis - .18) * 45) * f * (1 + .2 * campN(p.id, 'pt' + gi))), 0, 38);
    const big = BIGS.has(p.arch), gd = GUARDS.has(p.arch);
    const reb = Math.max(0, Math.round((big ? 8 : gd ? 3.5 : 5) * (1 + lvl * .02) * f * (1 + .3 * campN(p.id, 'r' + gi))));
    const ast = Math.max(0, Math.round((gd ? 5.5 : big ? 1.5 : 2.5) * (1 + lvl * .02) * f * (1 + .35 * campN(p.id, 'a' + gi))));
    if (!p.pre || p.pre.y !== G.year) p.pre = { y: G.year, g: 0, min: 0, pts: 0, reb: 0, ast: 0, perf: 0 };
    const s = p.pre; s.g++; s.min += min; s.pts += pts; s.reb += reb; s.ast += ast; s.perf += perf; str += (perf - 66) * min / 240; used += min; });
  return { str: str - 3 * Math.max(0, 240 - used) / 240 };
}
const preLine = s => s && s.g ? `${s.g}경기 ${(s.pts / s.g).toFixed(1)}점 ${(s.reb / s.g).toFixed(1)}리바 ${(s.ast / s.g).toFixed(1)}어시 · ${(s.min / s.g).toFixed(0)}분` : '출전 없음';
// 캠프 점수 (숨은 값): 실제 기량·캠프 해시·프리시즌 경기력
function campScore(p) { const base = p.ovr + shapeD(p) - (p.holdout ? 6 : 0) + 1.5 * campN(p.id, 'cs'), s = p.pre && p.pre.y === G.year && p.pre.g ? p.pre.perf / p.pre.g : null; return s == null ? base : .5 * base + .5 * s; }
function campLine(t) { const R = G.teams[t].map(campScore).sort((a, b) => b - a); return R.length ? R[Math.min(12, R.length - 1)] : 60; }
function bubbleOf(p, t) { const d = campScore(p) - campLine(t); return d >= 0 ? 'safe' : d >= -3 ? 'mid' : 'risk'; }
// ── 19일차: 캠프 평가 ──
function campEval() {
  const C = campNow(); if (C.evald) return; C.evald = true; const u = me();
  for (let t = 0; t < 30; t++) for (const p of campPool(t)) { const s = p.pre; if (!s || s.y !== G.year || !s.g) continue;
    p.est += clamp(.15 * (s.perf / s.g - p.est), -2, 2);
    if (p.age <= 24 && s.min / s.g >= 14 && s.pts / s.g >= 10) p.slRb = (p.slRb || 0) + .3; }
  if (typeof e10Camp === 'function') e10Camp();
  const B = campBubble(u); C.log.push('캠프 평가 완료');
  if (B.length) addMsg({ from: '코치진', title: '캠프 평가: 로스터 경쟁 결과', body: `${B.map(p => `${p.name}${p.e10 ? ' (Exhibit 10)' : p.tw ? ' (투웨이)' : ''}: ${BUBBLE_KO[bubbleOf(p, u)]} · 프리시즌 ${preLine(p.pre)}`).join('\n')}\n\n개막(22일차)까지 정규 로스터 15명 + 투웨이 3명을 확정하세요. 비보장(최저 1년) 선수는 지금 방출하면 비용이 없고, 자격이 되면 투웨이로 돌릴 수 있습니다.\n(코치 평가는 훈련·프리시즌 관찰 의견입니다.)` });
}
// 정규 → 투웨이 (비보장 선수만: 방출 후 투웨이 재계약과 같은 효과, 데드캡 없음)
function campToTW(pid) {
  const u = me(), R = G.teams[u], p = R.find(q => q.id === pid); if (!p) return { ok: false, msg: '우리 정규 로스터 선수가 아닙니다.' };
  if (G.phase !== 'pre' && G.phase !== 'off') return { ok: false, msg: '캠프·오프시즌에만 가능합니다.' };
  if (!(typeof guarNG === 'function' && guarNG(p))) return { ok: false, msg: '보장 계약 선수는 투웨이로 돌릴 수 없습니다(비보장 최저 1년 계약만).' };
  if (twOf(u).length >= TW_MAX) return { ok: false, msg: `투웨이 슬롯 ${TW_MAX}개가 모두 찼습니다.` };
  if (!twEligible(Object.assign({}, p, { tw: false, team: null }))) return { ok: false, msg: '투웨이 자격 없음: NBA 경력 3년 이하·26세 이하만 가능합니다.' };
  R.splice(R.indexOf(p), 1); ensureTW(); Object.assign(p, { tw: true, team: u, sal: 0, years: 0, sched: null, opt: null, twYears: 1, twMode: 'auto', twG: 0, gl: null, ss: null, twExp: false }); G.tw[u].push(p); assignRoles(u);
  say(`${p.name} 정규(비보장) → 투웨이 전환`, 'trade'); return { ok: true, msg: `${p.name} 투웨이 전환 (정규 로스터 자리 1개 비움, 비용 없음)` };
}
// ── 개막: AI 최종 컷(15번째 자리), 미결정 부상 우려, 몸 상태·캠프 부상 반영 ──
function campFinal() {
  const C = campNow(), u = me();
  for (const m of G.inbox || []) if (m.type === 'camp_inj' && m.opts && m.st !== 'done') { m.st = 'done'; campInjDecide(m, m.def); m.res = '기한 지남 — 기본안: ' + m.res; }
  if (!C) return;
  for (let t = 0; t < 30; t++) { if (t === u || typeof e10Of !== 'function') continue;
    for (const e of e10Of(t).slice().sort((a, b) => campScore(b) - campScore(a))) { const R = G.teams[t], ng = R.filter(p => guarNG(p)).sort((a, b) => campScore(a) - campScore(b))[0];
      if (R.length < (typeof aiStdTarget === 'function' ? aiStdTarget(t) : 15)) { e10Move(t, e.id, 'std'); continue; }
      if (ng && campScore(e) > campScore(ng) + 1) { cutPlayer(t, ng, { kind: 'cut' }); e10Move(t, e.id, 'std'); C.log.push(`${ABBR[t]} ${e.name} 캠프 경쟁 승리 → ${ng.name} 방출`); } } }
}
function campReg() {   // startReg에서 G.S 생성 뒤
  const S = G.S; for (const p of allPlayers().concat(Object.values(G.tw || {}).flat())) {
    if (p.campInj && p.campInj.y === G.year) { S.inj[p.id] = { g: p.campInj.g, txt: '캠프 부상 악화' }; p.campInj = null; if (p.team === me()) say(`${p.name} 캠프 부상 악화 (${S.inj[p.id].g}경기 결장 예상)`, 'hot'); }
    let d = shapeD(p); if (p.campCall && p.campCall.y === G.year && p.campCall.k === 'rest') d -= 1;
    if (d && p.shape && !p.shape.on) { p.shape.on = true; p.shape.d = d; p.shape.until = d > 0 ? 30 : 10; p.ovr += d; }
    else if (d && !p.shape) { p.shape = { y: G.year, k: 'norm', on: true, d, until: 5 }; p.ovr += d; } }
}
function campRegDay() {   // 정규시즌 하루 뒤: 기한이 지난 몸 상태 효과 되돌리기
  const S = G.S; if (!S) return; for (const p of allPlayers().concat(G.fa, Object.values(G.tw || {}).flat())) { const s = p.shape; if (s && s.on && s.y === G.year && S.day >= s.until) { p.ovr -= s.d; s.on = false; } }
}
function campCard() {
  const C = campNow(); if (!C || G.phase !== 'pre') return ''; const u = me(), B = C.g || C.evald ? campBubble(u) : [], rec = C.rec[u];
  const tag = p => p.e10 ? 'Exhibit 10' : p.tw ? '투웨이' : guarNG(p) ? '비보장' : '보장';
  const act = p => p.e10 || p.tw ? '' : `${guarNG(p) && twEligible(Object.assign({}, p, { tw: false, team: null })) ? `<button class="btn s" data-a="camptw" data-v="${p.id}" ${twOf(u).length >= TW_MAX ? 'disabled' : ''}>투웨이로</button> ` : ''}<button class="btn s d" data-a="waivem" data-v="${p.id}">방출</button>`;
  const shp = campPool(u).filter(p => p.shape && p.shape.y === G.year && p.shape.k !== 'norm');
  return `<div class="card" style="margin-bottom:12px"><h3>트레이닝 캠프 <span class="r">${G.t}일차 · 프리시즌 ${C.g}/${CAMP_PRE_DAYS.length}경기${rec ? ` (${rec[0]}승 ${rec[1]}패, 비공식)` : ''} · 정규 ${G.teams[u].length}/15 · 투웨이 ${twOf(u).length}/${TW_MAX}</span></h3>
  ${shp.length ? `<div class="small">몸 상태: ${shp.map(p => `${esc(p.name)} <span class="${p.shape.k === 'good' ? 'good' : 'bad'}">${SHAPE_KO[p.shape.k]}</span>`).join(' · ')}</div>` : ''}
  ${B.length ? `<table class="mt-8"><tr><th>로스터 경쟁</th><th>계약</th><th class="r">OVR</th><th>프리시즌</th><th>코치 평가</th><th></th></tr>${B.map(p => `<tr><td class="clk" data-a="player" data-v="${p.id}">${esc(p.name)} <span class="dim small">${posKo(p)}</span>${C.star[u] === p.id ? ' ⭐' : ''}</td><td class="small">${tag(p)}</td><td class="r">${ovrShow(p)}</td><td class="small">${preLine(p.pre && p.pre.y === G.year ? p.pre : null)}</td><td class="small">${C.evald ? BUBBLE_KO[bubbleOf(p, u)] : '평가 중'}</td><td>${act(p)}</td></tr>`).join('')}</table>` : `<div class="small muted">로스터 경쟁은 캠프 ${CAMP_EVENT_DAY}일차에 시작합니다.</div>`}
  <div class="small dim mt-6">프리시즌 기록은 게임 내 시뮬 결과(관측값, 순위 미반영). 코치 평가는 ${CAMP_EVAL_DAY}일차에 나오며 훈련·프리시즌 관찰 의견입니다. 비보장 = 프리시즌 중 최저 연봉 1년 비신인 계약(방출 비용 없음).</div></div>`;
}
if (typeof module !== 'undefined') module.exports = { campScore };
