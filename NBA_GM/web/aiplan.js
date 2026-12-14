'use strict';
/* AI 구단 계획(기조 세분화)·선수 평가 고도화 (룰_AI시스템UI §12-A 구단 기조 5종+트위너, 룰_트레이드FA §58 트레이드 가치, 통합개발프롬프트 N11·N19).
   - 공개 기조 teamMode(우승 경쟁/중위권 정비/리빌딩, 화면·소문·드래프트 트레이드가 사용)는 그대로 두고, 그 아래에 숨은 '구단 계획' 6종을 둔다:
       contend(우승 도전) · winnow(윈나우: 우승 창구는 열렸지만 지명권이 거의 없거나 코어가 늙음) · retool(재정비) · tween(갈림길: 버블권 중위권) · rebuild(리빌딩) · tank(탱킹: 리빌딩+승률 .300 이하/최하위권).
     판정 입력은 관측 가능한 것만: 승률·전력 추정 순위·상위 5명 평균 나이·보유 1라운드 지명권 수. 주 1회 재평가하고 같은 판정이 2회 연속이어야 바뀐다(관성), 새 국면(드래프트·오프시즌·개막)은 즉시. 저장 `G.aiPl[t] = {st, nx, y, ph, wk, d}`(없으면 상태에서 계산).
   - 선수 평가(aiVal)가 보는 것: ① 추정 OVR(공개 관측) ② 나이 곡선·계약(tradeValue) ③ 성장 — 구단별 스카우팅 관측 천장(aiView, 구단 스카우팅 등급 따라 잡음)에서 추정 OVR을 뺀 값, 나이별 평균을 기존 공식과 맞춰 평균은 유지하고 선수 간 차이만 만든다
        ④ 출전 가능성 — 숨은 avail 대신 공개된 부상 이력(injH) ⑤ 현재 부상 할인(우승 쪽일수록 크게) ⑥ 올 시즌 득점 추세(작게) ⑦ 구단 계획별 가중치(젊은 선수·베테랑·노장·렌탈·지명권 선호). 실제 OVR·정점은 읽지 않는다(N19).
   - 난수 미사용. 말로 드러나는 곳은 협상 첫 발언 한 줄(윈나우·탱킹·갈림길)뿐, 계획 이름·가중치·점수는 어디에도 내지 않는다.
   - AIPL_ON=false 이면 이전 평가(3종 기조·실제 avail·일률 성장 공식)로 돌아간다(전후 통계 비교용). */
let AIPL_ON = true;
const PL_GW = 1.25;   /* 성장 항 가중(기존 공식 평균=1.0). 관측 천장이 실제 성장 여지에 가까워 기존 일률 공식이 청년 성장을 낮게 쳤다 */
const PL_GR = { 19: 10, 20: 10, 21: 7.3, 22: 6.8, 23: 3.3, 24: 2.6, 25: 1.8 };   /* 나이별 (관측 천장−추정 OVR) 평균(2026-27 실제 로스터 측정) — 평균 유지용 기준 */
const PL_W = {
  contend: { gr: .8, yb: 0, ya: 0, vb: .2, va: 1.5, om: 0, yp: 1.5, rent: .08, pk: .75, rk: 1.3 },
  winnow:  { gr: .5, yb: 0, ya: 0, vb: .3, va: 2, om: 0, yp: 2.5, rent: .15, pk: .6, rk: 1.5 },
  retool:  { gr: 1, yb: 0, ya: 0, vb: 0, va: 0, om: 0, yp: 0, rent: 0, pk: 1, rk: 1 },
  tweenV:  { gr: .9, yb: 0, ya: 0, vb: .1, va: .5, om: 0, yp: .5, rent: .05, pk: .9, rk: 1.1 },
  tweenY:  { gr: 1.15, yb: .1, ya: .5, vb: 0, va: 0, om: .1, yp: 0, rent: 0, pk: 1.1, rk: .9 },
  rebuild: { gr: 1.25, yb: .25, ya: 2, vb: 0, va: 0, om: .4, yp: 0, rent: -.05, pk: 1.3, rk: .8 },
  tank:    { gr: 1.5, yb: .35, ya: 3, vb: 0, va: 0, om: .55, yp: 0, rent: -.1, pk: 1.45, rk: .6 },
};
const PL_LEG = { contend: 'contend', rebuild: 'rebuild', middle: 'retool' };   /* aiVal(t,p,mo)에 명시된 옛 기조 이름 */
const PL_SAY = { winnow: '우승 창구가 열려 있는 동안 지명권은 이미 꽤 썼습니다.', tank: '올해는 성적보다 육성과 지명권이 우선입니다.', tween: '올해 방향은 아직 정하지 못했습니다.' };
const plEst = (t, p) => freshRight(p) && typeof aiView === 'function' ? aiView(t, p).est : p.est;   /* 드래프트 당일 방금 지명한 신인은 그 팀 자체 관측(우리 스카우트 추정 아님, N11) */
const plCoreAge = t => { const R = G.teams[t].slice().sort((a, b) => plEst(t, b) - plEst(t, a)).slice(0, 5); return R.reduce((a, p) => a + p.age, 0) / Math.max(1, R.length); };
const plPicks = t => { const y = draftYearNow(); return picksOf(t).filter(k => k.rd === 1 && k.y <= y + 2).length; };
function plCache() { const C = mkCache(); C.plan = C.plan || {}; C.pw = C.pw || {}; return C; }
function planCalc(t) {
  const tier = teamMode(t), S = G.S, inS = G.phase === 'reg' && S && S.day >= 12, pct = inS ? S.rec[t][0] / Math.max(1, S.rec[t][0] + S.rec[t][1]) : null, late = inS && S.day >= 20;
  const rk = [...Array(30).keys()].sort((a, b) => ratingEst(b) - ratingEst(a)).indexOf(t), ca = plCoreAge(t), pk = plPicks(t);
  if (tier === 'contend') return ca >= 29.3 || (pk <= 1 && ca >= 27.5) ? 'winnow' : 'contend';
  if (tier === 'rebuild') return (late ? pct <= .30 : rk >= 27) ? 'tank' : 'rebuild';
  return (inS ? pct >= .44 && pct <= .55 : rk >= 12 && rk <= 17) ? 'tween' : 'retool';
}
function aiPlan(t) {
  const pl = G.aiPl && G.aiPl[t]; if (pl && pl.y === G.year && pl.ph === G.phase) return pl.st;   /* 국면이 바뀐 직후엔 틱 전이라도 새로 계산한 값 */
  const C = plCache(); return C.plan[t] || (C.plan[t] = planCalc(t));
}
/* 주간(정규시즌)·국면 전환마다 호출(game.js stepOne 사슬). 다른 판정이 두 번 연속 나와야 바뀐다. */
function aiPlanTick() {
  if (!G.teams || typeof teamMode !== 'function') return; G.aiPl = G.aiPl || {}; const day = G.S ? G.S.day : 0, wk = G.phase === 'reg' ? Math.floor(day / 7) : -1;
  for (let t = 0; t < 30; t++) { if (!G.teams[t]) continue; let pl = G.aiPl[t]; const chg = !pl || pl.y !== G.year || pl.ph !== G.phase; if (!chg && pl.wk === wk) continue;
    const c = planCalc(t);
    if (!pl) G.aiPl[t] = { st: c, nx: null, y: G.year, ph: G.phase, wk, d: day };
    else if (chg) { pl.st = c; pl.nx = null; pl.y = G.year; pl.ph = G.phase; pl.wk = wk; pl.d = day; }
    else { pl.wk = wk; if (c === pl.st) pl.nx = null; else if (pl.nx === c) { pl.st = c; pl.nx = null; pl.d = day; } else pl.nx = c; } }
}
/* 계획별 가중치(구단마다 .85~1.15배 '성향 강도'가 다르다) */
function plW(t, mo) {
  const st = mo ? (PL_LEG[mo] || mo) : aiPlan(t), C = plCache(), key = t + '|' + st; if (C.pw[key]) return C.pw[key];
  const b = .85 + .3 * hrand('plbold', t), base = PL_W[st === 'tween' ? (plCoreAge(t) >= 27.5 ? 'tweenV' : 'tweenY') : st] || PL_W.retool, W = {};
  for (const k in base) W[k] = ['gr', 'pk', 'rk'].includes(k) ? 1 + (base[k] - 1) * b : base[k] * b; W.st = st; return C.pw[key] = W;
}
/* 구단 t가 관측한 성장 여지(점): 나이별 기준 × (구단별 관측 천장−추정 OVR ÷ 나이별 평균). 실제 정점은 읽지 않는다. */
function plGrowth(t, p, est) {
  const A = p.age, base = A <= 23 ? (24 - A) * 1.2 : A === 24 ? .6 : A === 25 ? .3 : 0; if (!base) return 0;
  const obs = Math.max(0, aiView(t, p).ceil - est), mean = PL_GR[Math.max(19, A)] || 10; return base * Math.min(2.2, obs / mean);
}
/* 공개된 부상 이력으로 본 출전 가능성(0.65~1): 최근 2시즌 결장 경기 수. 가치 = 연봉 가치×avail^0.9 − 연봉이라 잉여가 크게 줄어드는 점을 감안해 완만하게 */
function plAvail(p) {
  const H = p.injH; if (!H || !H.length) return 1; let m = 0; for (const x of H) if (x.y >= G.year - 1) m += x.g === 999 ? 70 : Math.min(x.g, 82);
  return clamp(1 - Math.min(.35, m / 164 * .5), .65, 1);
}
/* 올 시즌 득점 추세(공개 성적): 28세 이상의 하락은 감점, 25세 이하의 상승은 가점(작게). 출전 시간이 크게 바뀐 선수는 제외 */
function plTrend(p, base) {
  if (G.phase !== 'reg' || !G.S || G.S.day < 20 || !(p.lastPpg > 6) || !(p.ppg > 0) || Math.abs((p.mpg || 0) - (p.lastMpg || 0)) > 6) return 0;
  const d = clamp((p.ppg - p.lastPpg) / p.lastPpg, -.3, .3), pb = Math.max(0, base);
  return p.age >= 28 ? (d < 0 ? pb * d * .3 : 0) : p.age <= 25 && d > 0 ? pb * d * .25 : 0;
}
function aiValPl(t, p, est, mo) {
  const W = plW(t, mo), g = plGrowth(t, p, est), base = tradeValue(Object.assign({}, p, { ovr: est, peak: est, avail: plAvail(p) }), G.year) + g * 1.5 * PL_GW * W.gr, pb = Math.max(0, base); let v = base;
  if (p.age <= 24) v += pb * W.yb + W.ya;
  if (p.age >= 30) v -= pb * W.om;
  if (est >= 74 && p.age >= 26) v += pb * W.vb + W.va;
  if (p.age <= 22 && est < 70) v -= W.yp;
  if (p.years <= 1 && est >= 72 && p.age >= 26) v += pb * W.rent;
  v += plTrend(p, base);
  const ij = G.S && G.S.inj && G.S.inj[p.id]; if (ij && ij.g > 10) v -= pb * Math.min(.4, Math.min(ij.g === 999 ? 82 : ij.g, 82) / 82 * .45) * W.rk;
  return v;
}
const plPickMul = (t, mo) => AIPL_ON ? plW(t, mo).pk : ((mo || teamMode(t)) === 'rebuild' ? 1.3 : (mo || teamMode(t)) === 'contend' ? .75 : 1);
const plStage = t => AIPL_ON ? aiPlan(t) : ({ contend: 'contend', rebuild: 'rebuild', middle: 'retool' })[teamMode(t)];
const plSells = t => { const s = plStage(t); return s !== 'contend' && s !== 'winnow'; };       /* 판매자 후보(우승 쪽이 아닌 팀) */
const plRebuilding = t => { const s = plStage(t); return s === 'rebuild' || s === 'tank'; };
const plWinNow = t => { const s = plStage(t); return s === 'contend' || s === 'winnow'; };

/* 로스터 니즈·포지션 균형(트레이드 평가 보정): 로테이션(추정 OVR 상위 8명)의 포지션군(가드 PG·SG=G · 스몰포워드 SF=W · 빅 PF·C=B) 인원이
   실제 NBA 로테이션 범위를 벗어나면 공백/과잉. 범위는 실제 2026-27 개막 로스터 30팀 상위 8명 분포: 가드 2~5명, SF 0~4명(1명이 최빈 16팀·0명 1~2팀), 빅 2~5명.
   SF는 SG·PF가 겸하는 자리라 1명이면 정상(예전 기준 '2명 미만=공백'은 실제 절반 팀을 공백으로 봤다). 실제에서 안 나오는 구성(가드·빅 2명 미만, SF 0명, 상한 초과)만 비용.
   거래 전후 비용 차이를 gain 에 더한다(−4~+4, 우승 쪽 ×1.3·탱킹 ×0.4). 공개 정보(추정 OVR·포지션)만 쓰고 난수 미사용. AIPL_ON=false 이면 0. */
const PL_GRP_MIN = { G: 2, W: 1, B: 2 }, PL_GRP_MAX = { G: 5, W: 4, B: 5 };
function plNeedCost(R, t) {
  const top = R.slice().sort((a, b) => plEst(t, b) - plEst(t, a)).slice(0, 8), c = { G: 0, W: 0, B: 0 }; top.forEach(p => { c[posGrp(p)]++; });
  let deficit = 0, surplus = 0; for (const g in c) { deficit += Math.max(0, PL_GRP_MIN[g] - c[g]); surplus += Math.max(0, c[g] - PL_GRP_MAX[g]); } return deficit * 2.5 + surplus;
}
function aiNeedAdj(t, inP, outP) {
  if (!AIPL_ON || !G.teams[t]) return 0; const ids = new Set(outP.filter(p => p && p.team === t).map(p => p.id)), before = G.teams[t], after = before.filter(p => !ids.has(p.id)).concat(inP.filter(p => p && !isRight(p) && p.team !== t));
  const d = plNeedCost(before, t) - plNeedCost(after, t), w = { contend: 1.3, winnow: 1.3, tank: .4 }[plStage(t)] || 1; return clamp(d * w, -4, 4);
}
