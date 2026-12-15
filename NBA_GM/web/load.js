'use strict';
/* 정규시즌 피로·백투백 휴식 관리 (룰_시즌수상 §16 피로도 누적·구간 페널티·휴식 관리(Load Management), 룰_선수시스템 §54 부상 확률 공식(피로 60+ ×1.5 / 80+ ×2.0, 백투백 ×1.3),
   룰_경기엔진 '백투백: Stamina 시작값 75', 룰_AI시스템UI '백투백 경기 감지 → 피로도·부상 확률 자동 적용 / B2B 뱃지', 룰_내러티브이벤트 '백투백 스타 임의 결장(국가 TV) 팀 벌금 $100,000',
   내러티브_부상 IN-05 '백투백 과부하', 통합개발프롬프트 'DNP는 경기 경험으로 기록하지 않는다').
   - 일정: 게임 일정은 '경기일' 82개(모든 팀이 매 경기일 한 경기)다. 실제 달력의 쉬는 날을 팀별 '경기 사이 휴식일 수'로 덧입힌다(해시, 시즌·팀별 고정):
     백투백 팀당 14~16회(연속 백투백 없음 — 3일 연속 경기 없음), 나머지는 휴식 1일 65%·2일 25%·3일 10%, 올스타 휴식기 7일.
     실제 NBA 팀당 백투백 수(최근 시즌 약 14~15회)에 맞춘 설계 추정값이다(출처 미확인 — 추정). 홈/원정은 실제 일정 표(S.sched)에서, 원정 연속은 그 순서에서 센다.
   - 피로(숨김, 0~130): 경기 뒤(분 = 감독 로테이션 계획 분, 연장 반영) +5×(분/36) + (분−28)×0.8, 백투백 2차전 +15×(분/30, 최대 1.2배), 원정 5연속째 +10, 고지대(덴버) 원정 +8 — 10분 이상 뛴 선수만.
     경기 전 회복: 휴식 1일 −10, 2일 −25, 3일 이상 −35(룰 §16), 32세 이상은 회복 ×0.8, 24세 이하 ×1.15. 휴식(결장)한 경기 −20(룰). 올스타 휴식기 전체 초기화(룰).
     내구도 관리 성과(p.dur)는 쌓이는 양을 줄인다. 구간·말은 플레이오프와 같다(fatigue.js FAT_WORD) — 숫자는 보이지 않는다.
   - 효과: 경기력 — 구간별 OVR −2/−4/−7/−10(플레이오프와 같은 설계 추정), 백투백 2차전 출전 선수 전원 −0.5(룰 'Stamina 75 시작'을 옮긴 설계 추정),
     IN-05 백투백 과부하(피로 누적 이상 선수가 백투백 2차전, 20% 해시) 추가 −2. 부상 — 구간 ×1.5/×2.0, 백투백 ×1.3, 과부하 ×1.15, 휴식한 날 ×0.5, 평균 유지 보정 ×0.92.
   - 휴식 결정은 감독 권한(tactics.js 권한 표의 '출전 시간'): 감독은 백투백 2차전에 스타(팀 상위 2명·리그 상위권)를 쉬게 할지 나이·피로·최근 부상·감독 유형(데이터 분석가·선수 조련가는 자주,
     베테랑 멘토는 드물게)·팀 사정(탱킹이면 자주, 순위 경쟁 막판이면 드물게)·전국 중계(벌금 때문에 거의 안 쉼)·이번 시즌 휴식 횟수로 정한다(해시, 주 난수 미사용).
     '한계 — 휴식 권고'(100 초과)면 누구든 쉬게 한다(룰 '자동 결장 권고').
   - GM: 선수별 방침(감독 판단 / 백투백 2차전 휴식(전국 중계 제외) / 휴식 없음)과 다음 경기 직권 지시(출전/휴식). 감독 계획과 다르면 감독과의 관계가 나빠진다(stafftalk.js stTrust).
     감독이 다음 경기에 핵심 선수를 쉬게 하려 하거나, 트레이너가 휴식을 권하는데 감독이 쓰려 하면 전날 소식함에 계획이 온다(다음 경기를 진행하기 전에 정한다 — 그대로 진행하면 기본안 = 감독 판단).
     직권으로 뛰게 한 선수가 그날 다치면 트레이너가 기록을 남긴다.
   - 리그: 스타(올스타·리그 상위 30위권 — rumor.js rmStar)가 부상 없이 전국 중계 경기를 쉬면 벌금 $100,000(룰, 우리 팀은 재정 원장 기타 수입에서 차감).
     스타 휴식 시즌 5회째에 리그 경고와 팬 여론 −3, 그 뒤 1회마다 −1(룰 '결장 남용 5회 이상: 팬 불만·리그 경고'를 우리 지표 척도로 옮긴 설계 추정).
   - 휴식한 경기는 박스에 없다(출전 기록·경기 경험·투웨이 경기 수 모두 0) — 엔진의 activeOf가 그날 휴식 선수를 뺀다. */
const RL_REC = [0, 10, 25, 35], RL_B2B_PEN = .5, RL_INJ_NORM = .92, RL_FINE = .1;   // M$ (명목 $100,000)
const RL_DEN = ABBR.indexOf('DEN');
const RL_POL = { coach: '감독 판단', b2b: '백투백 2차전 휴식', none: '휴식 없음' };
const rlOn = () => G && G.phase === 'reg' && G.S && G.S.sched;
function rlGaps(S, t) {   /* 팀 t의 경기별 '직전 휴식일 수'(경기일 d의 경기 앞) — 시즌·팀 해시. 백투백은 팀당 14~16회(연속 없음) */
  S.gap = S.gap || {}; if (S.gap[t]) return S.gap[t]; const a = [3]; for (let k = 1; k < 82; k++) { const r2 = hrand(hsalt(), 'rlgap2', G.year, t, k); a.push(k === ALLSTAR_DAY ? 7 : r2 < .65 ? 1 : r2 < .9 ? 2 : 3); }
  const n = 14 + Math.floor(hrand(hsalt(), 'rlgapn', G.year, t) * 3), cand = [...Array(81).keys()].map(k => k + 1).filter(k => k !== ALLSTAR_DAY).sort((x, y) => hrand(hsalt(), 'rlgap', G.year, t, x) - hrand(hsalt(), 'rlgap', G.year, t, y)), on = new Set();
  for (const k of cand) { if (on.size >= n) break; if (on.has(k - 1) || on.has(k + 1)) continue; on.add(k); a[k] = 0; }
  return S.gap[t] = a;
}
const rlGap = (S, t, d) => rlGaps(S, t)[Math.min(81, d)];
const rlB2B = (S, t, d) => d < 82 && rlGap(S, t, d) === 0;
const rlGame = (S, t, d) => (S.sched[d] || []).find(z => z[0] === t || z[1] === t);
function rlRoad(S, t, d) { let n = 0; for (let k = d; k >= 0; k--) { const g = rlGame(S, t, k); if (!g || g[0] === t) break; n++; } return n; }   // d 경기까지 원정 연속
function rlTVw(S) {   /* 팀별 중계 매력(시즌 첫 계산 때 고정): 리그 정상급 선수 수 */
  if (S.tvw) return S.tvw; S.tvw = []; for (let t = 0; t < 30; t++) { const R = G.teams[t] || []; S.tvw.push(Math.min(3, R.filter(p => p.est >= 80).length) + (R.some(p => p.est >= 85) ? .5 : 0)); } return S.tvw;
}
function rlTV(S, d, h, a) { const w = rlTVw(S); return hrand(hsalt(), 'rltv', G.year, d, h, a) < clamp(.04 + .07 * (w[h] + w[a]), .04, .45); }
const rlTVof = (S, t, d) => { const g = rlGame(S, t, d); return !!g && rlTV(S, d, g[0], g[1]); };
const rlF = (S, id) => (S && S.rf && S.rf[id]) || 0;
const rlStar = p => typeof rmStar === 'function' ? rmStar(p) : p.est >= 80;
const rlTop = t => G.teams[t].filter(p => !G.S.inj[p.id]).sort((a, b) => b.est - a.est);
function rlCtx(S, t, d) {   /* 공개 정보로 본 팀 사정 */
  const r = S.rec[t], gp = r[0] + r[1], pct = gp ? r[0] / gp : .5, c = conf(t), rk = standings(c).indexOf(t) + 1;
  return { tank: (gp >= 25 && pct < .36) || (gp >= 20 && t !== G.user && typeof aiPlan === 'function' && aiPlan(t) === 'tank'), race: d >= 58 && rk >= 4 && rk <= 11, lock: d >= 72 && rk <= 2, rk };
}
/* 감독의 휴식 판단(숨김 확률 → 해시). 반환: 사유 코드 또는 null */
function rlCoachWants(S, t, p, d, F) {
  if (S.inj[p.id] || !p.mpg) return null; const f = F != null ? F : rlF(S, p.id), band = fatBand(f); if (band >= 4) return 'limit';
  const R = rlTop(t), top = R.indexOf(p), star = (top >= 0 && top < 2 && p.est >= 76) || p.est >= 80, b2b = rlB2B(S, t, d);
  if (!b2b && band < 3 && t !== G.user && d > DEADLINE_DAY && top >= 0 && top < 5 && p.age >= 24 && rlCtx(S, t, d).tank && hrand(hsalt(), 'rlshut', G.year, d, p.id) < RL_SHUT) return 'shut';   /* 마감 뒤 탱킹 AI 팀: 주축 출전 관리(실제 시즌 막판 '셧다운'·잔부상 결장 처리, 비율 설계 추정) */
  if (!star && band < 3) return null;
  let pr; if (b2b && star) pr = .18 + (p.age >= 33 ? .3 : p.age >= 30 ? .18 : p.age >= 27 ? .05 : 0) + (band >= 2 ? .25 : band === 1 ? .1 : 0) + ((p.injH || []).some(h => h.y === G.year) ? .12 : 0);
  else if (band >= 3) pr = .4; else return null;
  const x = stfOf(t, 'hc'), arch = x && x.arch; pr += arch === '데이터 분석가' ? .18 : arch === '선수 조련가' ? .12 : arch === '베테랑 멘토' ? -.15 : 0;
  const k = rlCtx(S, t, d); if (k.tank) pr += .2; if (k.race) pr -= .2; if (k.lock) pr += .2;
  if (rlTVof(S, t, d) && rlStar(p)) pr *= band >= 3 ? .5 : .08; const n = (S.rn && S.rn[p.id]) || 0; if (n >= 4) pr *= .5;
  return hrand(hsalt(), 'rlrest', G.year, d, p.id) < pr ? (b2b ? 'b2b' : 'heavy') : null;
}
const RL_SHUT = .22;
const RL_WHY = { shut: '시즌 막판 출전 관리', limit: '트레이너 휴식 권고(한계)', b2b: '백투백 2차전 부하 관리', heavy: '피로 누적 관리', gm: '단장 지시', pol: '단장 방침(백투백 휴식)' };
function rlRecov(S, t, d) {   /* 다음 경기 전 회복을 반영한 예상 피로(계획용, 상태 변경 없음) */
  const g = rlGap(S, t, d), o = {}; for (const p of G.teams[t]) { const f = rlF(S, p.id); if (!f) continue; const age = p.age >= 32 ? .8 : p.age <= 24 ? 1.15 : 1; o[p.id] = d === ALLSTAR_DAY ? 0 : Math.max(0, f - RL_REC[Math.min(3, g)] * age); } return o;
}
function rlCoachPlan(S, t, d, Fm) {   /* 감독 계획: [{id, why}] — 한계는 전원, 그 밖은 1명(탱킹 2명) */
  Fm = Fm || rlRecov(S, t, d); const out = [], k = rlCtx(S, t, d), lim = k.tank ? 2 : 1;
  for (const p of rlTop(t).slice(0, 10)) { const w = rlCoachWants(S, t, p, d, Fm[p.id] || 0); if (!w) continue; if (w !== 'limit' && out.filter(z => z.why !== 'limit').length >= lim) continue; out.push({ id: p.id, why: w }); }
  return out;
}
/* 우리 팀 최종: 직권 지시 > 방침 > 감독 계획 */
function rlUserPlan(S, d, Fm) {
  const u = G.user, co = rlCoachPlan(S, u, d, Fm), O = S.rlo || {}, out = [];   // 매번 계산(해시라 전날 알림과 같은 결과 — 그 사이 상태가 바뀌면 바뀐 상태 기준)
  for (const p of rlTop(u).slice(0, 12)) { const o = O[p.id] && O[p.id].d === d ? O[p.id].v : null, c = co.find(z => z.id === p.id), pol = p.rlp || 'coach';
    if (o === 'rest') { out.push({ id: p.id, why: 'gm' }); continue; } if (o === 'play') continue;
    if (pol === 'none') continue; if (pol === 'b2b' && rlB2B(S, u, d) && !rlTVof(S, u, d) && p.mpg > 0) { out.push({ id: p.id, why: 'pol' }); continue; }
    if (c) out.push(c); }
  return out;
}
/* playDay 앞부분(부상 판정 전): 회복·과부하·그날 휴식 선수 */
function rlPre(S) {
  const d = S.day; S.rf = S.rf || {}; S.rn = S.rn || {}; S.dnp = {}; S.burn = {}; S.rlFine = S.rlFine || {};
  if (d === ALLSTAR_DAY) S.rf = {};
  const Fm = {}; for (let t = 0; t < 30; t++) Object.assign(Fm, rlRecov(S, t, d));
  for (const id of Object.keys(S.rf)) { if (Fm[id] > 0) S.rf[id] = Fm[id]; else delete S.rf[id]; }
  for (let t = 0; t < 30; t++) { const b2b = rlB2B(S, t, d), g = rlGame(S, t, d); if (!g) continue;
    const plan = t === G.user ? rlUserPlan(S, d, S.rf) : rlCoachPlan(S, t, d, S.rf);
    for (const z of plan) { const p = G.teams[t].find(q => q.id === z.id); if (!p) continue; S.dnp[z.id] = z.why; rlRestNote(S, t, p, d, z.why, g); }
    if (b2b) for (const p of G.teams[t]) if (p.mpg > 0 && !S.dnp[p.id] && fatBand(rlF(S, p.id)) >= 1 && hrand(hsalt(), 'rlburn', G.year, d, p.id) < .2) { S.burn[p.id] = 1;   // IN-05 백투백 과부하
      if (t === G.user && p.mpg >= 24) say(`${p.name}: "다리가 무겁다" — 백투백 과부하(오늘 경기력 저하·부상 위험 증가)`, 'injury'); } }
}
function rlRestNote(S, t, p, d, why, g) {   /* 휴식 집계·벌금·남용·소식 */
  if (why === 'limit') return; S.rn[p.id] = (S.rn[p.id] || 0) + 1; const n = S.rn[p.id], tv = rlTV(S, d, g[0], g[1]), star = rlStar(p), u = t === G.user;
  if (tv && star) { S.rlFine[t] = (S.rlFine[t] || 0) + 1;
    if (u) { const f = ensureFin(); if (f) { f.cur.cash = (f.cur.cash || 0) - RL_FINE; finLog('fine', `리그 벌금: ${p.name} 전국 중계 경기 휴식`, -RL_FINE); }
      addMsg({ from: '리그 사무국', type: 'league', title: `벌금 $100,000 — ${p.name} 전국 중계 경기 휴식`, body: `부상 보고 없이 전국 중계 경기에 스타 선수를 쉬게 해 선수 출전 정책 위반으로 벌금 $100,000이 부과됐습니다.` }); }
    else say(`[리그] ${ABBR[t]} 벌금 $100,000 — ${p.name} 전국 중계 경기 휴식`, 'news'); }
  if (star && n === 5) { if (u) { G.metrics.fan = clamp(G.metrics.fan - 3, 0, 100); addMsg({ from: '리그 사무국', type: 'league', title: `경고: ${p.name} 휴식 남용`, body: `${p.name}이(가) 부상 없이 이번 시즌 ${n}경기째 쉬었습니다. 리그가 휴식 남용을 경고했고, 팬들의 불만이 커지고 있습니다.` }); }
    else say(`[리그] ${ABBR[t]} ${p.name} 시즌 ${n}번째 휴식 — 리그 경고`, 'news'); }
  else if (star && n > 5 && u) G.metrics.fan = clamp(G.metrics.fan - 1, 0, 100);
  if (!u && star && n === 1 && !(tv && star)) say(`${p.name}(${ABBR[t]}) 휴식 — ${why === 'b2b' ? '백투백 부하 관리' : '피로 관리'}`, 'news');
  if (u && (why === 'b2b' || why === 'heavy')) { const q = typeof personOfPlayer === 'function' ? personOfPlayer(p) : null; if (q && q.winning > .75 && q.ego > .6) p.mood = Math.max(0, (p.mood || 60) - 1); }
}
/* 부상 확률 배수(engine.js playDay): 평균이 크게 변하지 않게 0.92로 보정 */
function rlInjMul(S, p, t) {
  if (!S.dnp) return 1; if (S.dnp[p.id]) return .5 * RL_INJ_NORM; let m = fatInjMul(rlF(S, p.id)); if (p.mpg > 0 && rlB2B(S, t, S.day)) m *= 1.1; if (S.burn && S.burn[p.id]) m *= 1.15; return m * RL_INJ_NORM;
}
/* 경기력(strength): 정규시즌 경기 중에만(S._rl) */
function rlPen(S, p) { if (!S._rl) return 0; let v = FAT_PEN[fatBand(rlF(S, p.id))]; if (typeof p.team === 'number' && rlB2B(S, p.team, S.day)) v += RL_B2B_PEN; if (S.burn && S.burn[p.id]) v += 2; return v; }
/* 경기 뒤: 출전 분에서 피로 누적. 분은 감독 로테이션 계획(활성 선수 OVR추정 순 GMPG, 연장 1회당 +25/240) — 박스 분해(gamecenter.js)는 표시용이라 쓰지 않는다(주 난수·결과 불변) */
function rlGain(S, t, d, min, home, ht) {
  let g = 5 * min / 36 + Math.max(0, min - 28) * .8; if (min >= 10) { if (rlB2B(S, t, d)) g += 15 * Math.min(1.2, min / 30); if (!home && rlRoad(S, t, d) >= 5) g += 10; if (!home && ht === RL_DEN) g += 8; } return g;
}
function rlPost(S, h, a, r) {
  const d = S.day, ot = (r && r.x && r.x.ot) || 0, k = 1 + ot * 25 / 240;
  for (const [t, home] of [[h, true], [a, false]]) { const act = promoteTargets(activeOf(S, t).sort((x, y) => y.est - x.est), t, P.GMPG).slice(0, 10);
    act.forEach((p, i) => { const min = (P.GMPG[i] || 0) * k; if (min < 1 || p.team !== t) return; S.rf[p.id] = clamp(rlF(S, p.id) + rlGain(S, t, d, min, home, h) * (1 - .06 * (p.dur || 0)), 0, 130); }); }
}
function rlAfterDay(S) {   /* playDay 끝(S.day 증가 뒤): 휴식 선수 회복, 직권 출전 후 부상 기록, 다음 경기 계획 알림 */
  const d0 = S.day - 1; S.rf = S.rf || {}; for (const id of Object.keys(S.dnp || {})) { const v = rlF(S, id) - 20; if (v > 0) S.rf[id] = v; else delete S.rf[id]; }
  S.dnpLast = S.dnp || {}; S.dnp = null; S.burn = null;   // 그날만: 트레이드 평가 등 경기 밖의 activeOf에는 영향 없음
  const u = G.user; if (u == null) return;
  for (const id of Object.keys(S.rlo || {})) { const o = S.rlo[id]; if (o.d < d0) { delete S.rlo[id]; continue; } if (o.d === d0 && o.v === 'play' && o.warn && S.inj[id] && S.inj[id].g0 === S.inj[id].g) { const p = findPlayer(+id), md = stfOf(u, 'med');
      if (p) { addMsg({ from: md ? `${md.name} (수석 트레이너)` : '의료진', type: 'rest', title: `${p.name} 부상 — 휴식 권고를 넘긴 경기`, body: `${p.name}이(가) ${S.inj[id].txt}로 ${S.inj[id].g >= 900 ? '시즌 아웃' : `약 ${S.inj[id].g}경기 결장`}입니다. 의료진은 이 경기 전에 휴식을 권했고, 단장 지시로 출전했다는 점을 기록에 남깁니다.` });
        if (md && typeof stTrust === 'function') stTrust(md, 'med', -1, `${p.name}: 휴식 권고를 넘긴 출전 뒤 부상`); } } }
  rlPlanMsg(S);
}
function rlPlanMsg(S) {   /* 다음 경기 감독 계획을 확정·알림(핵심 선수 휴식, 또는 트레이너 권고와 감독 판단이 엇갈릴 때) */
  const u = G.user, d = S.day; if (u == null || d >= 82 || G.phase !== 'reg') return; const Fm = rlRecov(S, u, d), co = rlCoachPlan(S, u, d, Fm);
  const top3 = rlTop(u).slice(0, 3), x = stfOf(u, 'hc'), cn = x ? `${x.name} (감독)` : '코치진', tv = rlTVof(S, u, d), b2b = rlB2B(S, u, d), g = rlGame(S, u, d); if (!g) return;
  const opp = g[0] === u ? g[1] : g[0], when = `내일 ${g[0] === u ? 'vs' : '@'} ${teamName(opp)}${b2b ? ' (백투백 2차전)' : ''}${tv ? ' · 전국 중계' : ''}`;
  const rest = co.filter(z => top3.some(p => p.id === z.id) && (findPlayer(z.id).rlp || 'coach') === 'coach');
  if (rest.length) { const names = rest.map(z => findPlayer(z.id).name).join(', ');
    addMsg({ from: cn, type: 'rest', title: `[휴식 계획] ${names} — ${when}`, body: `${when}. ${rest.map(z => `${findPlayer(z.id).name}: ${RL_WHY[z.why]}${z.why === 'limit' ? '' : ` — 트레이너 보고 '${FAT_WORD[fatBand(Fm[z.id] || 0)]}'`}`).join('\n')}\n출전 시간은 감독 권한입니다. 단장이 직권으로 출전을 지시할 수 있지만, 감독은 반대 의견을 기록합니다.${tv && rest.some(z => rlStar(findPlayer(z.id)) && z.why !== 'limit') ? '\n전국 중계 경기라 스타를 쉬게 하면 리그 벌금($100,000) 대상입니다.' : ''}`,
      opts: [{ k: 'ok', l: '감독 계획대로' }, { k: 'play', l: '출전 지시(직권)' }], def: 'ok', due: d + 1, data: { d, ids: rest.map(z => z.id) } }); return; }
  const warn = top3.filter(p => fatBand(Fm[p.id] || 0) >= 3 && !co.some(z => z.id === p.id) && (p.rlp || 'coach') !== 'b2b');
  if (warn.length) { const md = stfOf(u, 'med'), names = warn.map(p => p.name).join(', ');
    addMsg({ from: md ? `${md.name} (수석 트레이너)` : '의료진', type: 'rest', title: `[휴식 권고] ${names} — ${when}`, body: `${names}: 트레이너 보고 '${FAT_WORD[3]}' 이상입니다. 이 상태로 뛰면 부상 위험이 평소의 두 배 가까이 됩니다. 감독은 ${warn.some(p => p.rlp === 'none') ? '단장 방침(휴식 없음)에 따라 ' : ''}출전시킬 계획입니다.${tv ? '\n전국 중계 경기라 스타를 쉬게 하면 리그 벌금 대상입니다.' : ''}`,
      opts: [{ k: 'rest', l: '휴식 지시(직권)' }, { k: 'ok', l: '감독 판단대로 출전' }], def: 'ok', due: d + 1, data: { d, ids: warn.map(p => p.id), warn: 1 } }); }
}
function rlDecide(m, key) {   /* 소식함 결정 */
  const S = G.S, D = m.data || {}; if (!S || G.phase !== 'reg' || S.day !== D.d) { m.res = '경기가 이미 지났습니다'; return; } const x = stfOf(G.user, 'hc'); S.rlo = S.rlo || {};
  if (key === 'ok') { m.res = D.warn ? '감독 판단대로 출전' : '감독 계획대로 휴식'; return; }
  for (const id of D.ids) S.rlo[id] = { d: D.d, v: key === 'play' ? 'play' : 'rest', warn: key === 'play' ? 1 : 0, by: 'gm' };
  const names = D.ids.map(id => (findPlayer(id) || {}).name).join(', ');
  if (x && typeof stTrust === 'function') stTrust(x, 'hc', key === 'play' ? -1 : (D.warn ? 0 : -1), key === 'play' ? `${names}: 감독 휴식 계획을 단장이 직권으로 뒤집고 출전시켰다` : `${names}: 단장 직권 휴식 지시`);
  if (key === 'rest' && D.warn && x && typeof stTrust === 'function') remember('CO' + x.id, 'coach', `${names}: 트레이너 권고에 따라 단장이 휴식 지시`);
  m.res = key === 'play' ? '직권 출전 지시 — 감독은 반대 의견을 기록' : '직권 휴식 지시';
}
/* GM 방침 변경: 감독 성향과 맞지 않으면 한마디·관계 */
function rlSetPol(pid, v) {
  const p = findPlayer(+pid); if (!p || p.team !== G.user || !RL_POL[v]) return { ok: false, msg: '우리 선수가 아닙니다' }; const old = p.rlp || 'coach'; if (old === v) return { ok: true, msg: '' }; p.rlp = v === 'coach' ? undefined : v;
  const x = stfOf(G.user, 'hc'), arch = x && x.arch; let line = '';
  if (v === 'none' && (arch === '데이터 분석가' || arch === '선수 조련가' || p.age >= 32)) { line = `${x ? x.name + ' 감독' : '감독'}: "${p.age >= 32 ? `${p.age}세 선수를 한 번도 안 쉬게 하는 건` : '부하 관리 없이 시즌을 치르는 건'} 위험합니다. 따르겠지만 제 의견과 다릅니다."`; if (x && typeof stTrust === 'function') stTrust(x, 'hc', -1, `${p.name}: 단장이 휴식 없음 방침을 정했다`); }
  else if (v === 'b2b' && (arch === '베테랑 멘토' || (p.age <= 26 && (p.injH || []).length === 0))) { line = `${x ? x.name + ' 감독' : '감독'}: "${p.age <= 26 ? '젊고 아픈 데 없는 선수입니다. ' : ''}경기 감각과 승리가 먼저라고 봅니다. 방침은 따르겠습니다."`; if (x && typeof stTrust === 'function') stTrust(x, 'hc', -1, `${p.name}: 단장이 백투백 휴식 방침을 정했다`); }
  else line = `${x ? x.name + ' 감독' : '감독'}: "알겠습니다. 그렇게 관리하겠습니다."`;
  return { ok: true, msg: `${p.name} 휴식 방침: ${RL_POL[v]} — ${line}` };
}
function rlOrder(pid, v) {   /* 다음 경기 직권 지시(화면 버튼) */
  const S = G.S, p = findPlayer(+pid); if (!rlOn() || !p || p.team !== G.user) return { ok: false, msg: '정규시즌 우리 선수만 지시할 수 있습니다' }; if (S.inj[p.id]) return { ok: false, msg: `${p.name}은(는) 부상 중입니다` };
  S.rlo = S.rlo || {}; const d = S.day, co = rlCoachPlan(S, G.user, d), cw = co.find(z => z.id === p.id), x = stfOf(G.user, 'hc');
  if (v === 'clear') { delete S.rlo[p.id]; return { ok: true, msg: `${p.name}: 다음 경기는 감독 판단에 맡깁니다` }; }
  S.rlo[p.id] = { d, v, warn: v === 'play' && !!cw ? 1 : 0, by: 'gm' };
  if (v === 'play' && cw) { if (x && typeof stTrust === 'function') stTrust(x, 'hc', -1, `${p.name}: 감독 휴식 계획을 단장이 직권으로 뒤집었다`); return { ok: true, msg: `${p.name} 출전 지시 — ${x ? x.name + ' 감독' : '감독'}: "${cw.why === 'limit' ? '트레이너가 강하게 반대합니다. 기록에 남기겠습니다.' : '지시는 따르겠습니다만 쉬게 하는 게 맞다고 봅니다.'}"` }; }
  if (v === 'rest' && !cw) { const k = rlCtx(S, G.user, d); if (x && typeof stTrust === 'function' && (k.race || fatBand(rlF(S, p.id)) < 2)) stTrust(x, 'hc', -1, `${p.name}: 단장 직권 휴식 지시`);
    return { ok: true, msg: `${p.name} 휴식 지시 — ${x ? x.name + ' 감독' : '감독'}: "${k.race ? '순위 싸움 중인데 아깝습니다. 따르겠습니다.' : fatBand(rlF(S, p.id)) >= 2 ? '저도 생각하던 바입니다.' : '몸은 괜찮다는 보고지만, 지시대로 하겠습니다.'}"${rlTVof(S, G.user, d) && rlStar(p) ? ' · 전국 중계 경기 — 리그 벌금 대상' : ''}` }; }
  return { ok: true, msg: `${p.name}: 다음 경기 ${v === 'rest' ? '휴식' : '출전'} — 감독 계획과 같습니다` };
}
/* 감독 의견(말): 이 선수를 앞으로 어떻게 쓸 생각인지 */
function rlCoachView(S, p, Fm) {
  const u = G.user, d = S.day, R = rlTop(u), top = R.indexOf(p), star = (top >= 0 && top < 2 && p.est >= 76) || p.est >= 80, x = stfOf(u, 'hc'), arch = x && x.arch, band = fatBand(Fm ? Fm[p.id] || 0 : rlF(S, p.id));
  if (band >= 4) return '바로 쉬게 해야 함'; if (band >= 3) return '쉬게 할 때를 보는 중';
  if (!star) return '정상 로테이션';
  if (arch === '베테랑 멘토' && p.age < 33) return '가급적 계속 쓴다';
  if (p.age >= 30 || arch === '데이터 분석가' || arch === '선수 조련가' || rlCtx(S, u, d).tank) return '백투백엔 쉬게 할 수 있음';
  return '상황 봐서';
}
/* 일정 표시: 다음 n경기 */
function rlNext(n = 5) {
  const S = G.S, u = G.user, out = []; if (!rlOn() || u == null) return out;
  for (let d = S.day; d < Math.min(82, S.day + n); d++) { const g = rlGame(S, u, d); if (!g) continue; const home = g[0] === u; out.push({ d, opp: home ? g[1] : g[0], home, b2b: rlB2B(S, u, d), tv: rlTV(S, d, g[0], g[1]), road: home ? 0 : rlRoad(S, u, d), alt: !home && g[0] === RL_DEN, gap: rlGap(S, u, d) }); }
  return out;
}
const rlBadges = z => [z.b2b ? '<span class="tag warn">B2B</span>' : '', z.tv ? '<span class="tag">전국 중계</span>' : '', z.road >= 3 ? `<span class="tag muted">원정 ${z.road}연속</span>` : '', z.alt ? '<span class="tag muted">고지대</span>' : ''].filter(Boolean).join(' ');
function rlRows() {   /* 화면용(말만) */
  const S = G.S, u = G.user; if (!rlOn() || u == null) return []; const Fm = rlRecov(S, u, S.day), plan = rlUserPlan(S, S.day, Fm), O = S.rlo || {};   // 몸 상태 = 다음 경기 전(휴식일 회복 반영) — 계획과 같은 값
  return G.teams[u].filter(p => p.mpg > 0 || S.inj[p.id]).sort((a, b) => b.est - a.est).slice(0, 12).map(p => ({ p, inj: S.inj[p.id], f: fatBand(Fm[p.id] || 0), n: (S.rn && S.rn[p.id]) || 0, pol: p.rlp || 'coach', view: rlCoachView(S, p, Fm), next: plan.find(z => z.id === p.id), ord: O[p.id] && O[p.id].d === S.day ? O[p.id].v : null }));
}
function rlCard() {
  if (!rlOn() || G.user == null) return ''; const S = G.S, N = rlNext(5), x = stfOf(G.user, 'hc'), R = rlRows(), nb = N.filter(z => z.b2b).length;
  const strip = N.map(z => `<div class="rlg${z.b2b ? ' b2b' : ''}"><div class="small dim">${z.d + 1}경기${z.d === S.day ? ' · 다음' : ''}</div><b>${z.home ? 'vs' : '@'} ${ABBR[z.opp]}</b><div class="small">${z.gap === 0 ? '전날 경기' : `휴식 ${z.gap >= 7 ? '올스타 휴식기' : z.gap + '일'}`}</div><div>${rlBadges(z)}</div></div>`).join('');
  const fw = f => f >= 3 ? `<span class="bad">${FAT_WORD[f]}</span>` : f >= 2 ? `<span class="gold">${FAT_WORD[f]}</span>` : f === 1 ? FAT_WORD[f] : '<span class="dim">정상</span>';
  const rows = R.map(r => r.inj ? `<tr><td><b>${esc(r.p.name)}</b></td><td data-l="몸 상태"><span class="bad">부상</span> ${esc(r.inj.txt)}</td><td data-l="시즌 휴식">${r.n}경기</td><td data-l="감독 의견" class="small dim">—</td><td data-l="다음 경기">결장</td><td></td></tr>`
    : `<tr><td><b>${esc(r.p.name)}</b> <span class="small dim">${posKo(r.p)} · ${r.p.age}세</span></td><td data-l="몸 상태">${fw(r.f)}</td><td data-l="시즌 휴식">${r.n}경기</td><td data-l="감독 의견" class="small">${esc(r.view)}</td>
      <td data-l="다음 경기">${r.next ? `<span class="gold">휴식</span> <span class="small dim">${RL_WHY[r.next.why]}</span>` : '출전'}${r.ord ? ' <span class="tag">직권</span>' : ''}</td>
      <td data-l="방침·지시"><div class="fx fx-wrap rlbtn">${Object.keys(RL_POL).map(k => `<button class="btn s${r.pol === k ? ' p' : ''}" data-a="rlpol" data-v="${r.p.id}|${k}">${RL_POL[k]}</button>`).join('')}
      ${r.ord ? `<button class="btn s" data-a="rlord" data-v="${r.p.id}|clear">지시 취소</button>` : r.next ? `<button class="btn s" data-a="rlord" data-v="${r.p.id}|play">출전 지시</button>` : `<button class="btn s" data-a="rlord" data-v="${r.p.id}|rest">휴식 지시</button>`}</div></td></tr>`).join('');
  return card(`체력·휴식 관리 <span class="small dim">다음 5경기 백투백 ${nb}회</span>`, `<div class="rlstrip">${strip}</div>
  <table class="mt-8"><tr><th>선수</th><th>몸 상태(다음 경기 전)</th><th>시즌 휴식</th><th>감독 의견</th><th>다음 경기</th><th>방침·지시</th></tr>${rows}</table>
  <div class="small muted mt-8">출전 시간·휴식은 ${x ? esc(x.name) + ' 감독' : '코치진'}이 정합니다. 단장은 선수별 방침을 정하거나 다음 경기를 직권으로 지시할 수 있고, 감독 판단과 다르면 관계가 나빠집니다. 몸 상태는 트레이너 보고(말)이며 피로 수치는 보이지 않습니다.
  백투백 2차전에는 모든 선수의 경기력이 떨어지고 부상 위험이 커집니다. 스타를 부상 없이 전국 중계 경기에 쉬게 하면 리그 벌금($100,000), 시즌 5회째부터 리그 경고·팬 불만.
  경기 사이 휴식일은 게임 일정(경기일 82개) 위에 덧입힌 설계 추정이며 실제 NBA 일정이 아닙니다.</div>`, { mt: 12 });
}
/* 플레이오프 시작값에 정규시즌 막판 피로를 반영 */
const rlPoSeed = id => Math.min(30, Math.round(rlF(G.S, id) * .4));
