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
function planCalc(t) { return planWhy(t).st; }
/* 개막 전 전력 순위(0 = 1위). 같은 상태 안에서는 한 번만 계산(2026-12-15: 드래프트 중 팀마다 30팀 정렬을 반복해 오프시즌이 70% 느려졌다) */
function plRankOf(t) { const C = plCache(); if (!C.rk) { const E = [...Array(30).keys()].map(i => [i, ratingEst(i)]); E.sort((a, b) => b[1] - a[1]); C.rk = {}; E.forEach(([i], j) => C.rk[i] = j); } return C.rk[t]; }
/* 방향 + 이유(구단 목표 화면·뉴스용 키). 2026-12-14: 구단주 성향·단장 임기를 방향 판정에 넣었다(아래 GL_ 주석). */
function planWhy(t) {
  const tier = teamMode(t), S = G.S, inS = G.phase === 'reg' && S && S.day >= 12, pct = inS ? S.rec[t][0] / Math.max(1, S.rec[t][0] + S.rec[t][1]) : null, late = inS && S.day >= 20;
  const rk = plRankOf(t), ca = plCoreAge(t), pk = plPicks(t), why = [inS ? 'rec' : 'rank'];
  if (tier === 'contend') { if (ca >= 29.3) return { st: 'winnow', why: why.concat('age') }; if (pk <= 1 && ca >= 27.5) return { st: 'winnow', why: why.concat('picks') }; return { st: 'contend', why }; }
  const own = glOwner(t), gm = glGm(t);
  if (tier === 'rebuild') {
    let tank = late ? pct <= GL_TANK_PCT : rk >= 26; const lean = own === 'pat' || gm === 'new';   /* 기다릴 줄 아는 구단주·새 단장: 바닥까지 내려가 지명권을 노리는 쪽으로 기운다 */
    if (!tank && lean && (late ? pct <= GL_TANK_LEAN : rk >= 24)) { tank = true; why.push(own === 'pat' ? 'owner' : 'gm'); }
    if (tank && (own === 'win' || own === 'media') && (late ? pct > GL_TANK_VETO : rk < 29)) return { st: 'rebuild', why: why.concat('owner') };   /* 성적·화제를 원하는 구단주는 대놓고 지는 시즌을 막는다 */
    if (tank && gm === 'hot') return { st: 'rebuild', why: why.concat('gm') };   /* 자리가 위태로운 단장은 바닥을 선택하지 못한다 */
    if (ca <= 25.5) why.push('young'); return { st: tank ? 'tank' : 'rebuild', why };
  }
  if (inS && glStarOut(t)) why.push('inj');
  if (gm === 'hot' && (inS ? pct >= .40 : rk <= 19)) return { st: 'tween', why: why.concat('gm') };   /* 자리가 위태로운 단장: 플레이인이라도 노린다 */
  return { st: (inS ? pct >= .44 && pct <= .55 : rk >= 12 && rk <= 17) ? 'tween' : 'retool', why };
}
/* ── 구단 목표(2026-12-14, 목표 지향 프런트오피스) ──
   방향(위 계획 6종) + 재정 목표 + 시간 지평 + 이유. 입력은 관측 가능한 것과 그 구단 자신의 사정(구단주 성향·재정 등급·단장 임기)뿐, 난수 미사용.
   재정 목표: tax(사치세 라인 아래로) · apron(2차 에이프런 아래로) · flex(다음 시즌 캡 여유 지키기) · spend(우승 창구를 위해 택스 감수) · null(특별한 제약 없음).
   시간 지평(hor, 시즌): 우승 쪽 0 · 갈림길 1 · 재정비 2 · 리빌딩 3 · 탱킹 4 — 트레이드·FA·재계약·드래프트가 이 지평으로 선수·지명권·연봉을 잰다.
   구단주: win·media = 지는 시즌 거부, pat = 바닥 허용. 단장: 'new'(부임 1년 이내) = 리빌딩 결단, 'hot'(부임 3년+·최근 2시즌 모두 33승 미만) = 탱킹 불가·플레이인 집착.
   임계값(.32/.36/.22, 개막 전 전력 26위 이하)은 설계 추정: 실제 2025-26 25승 이하 6팀·2024-25 4팀·2023-24 6팀(statmuse)에 탱킹 팀 수를 맞추는 용도. */
/* 에이스(추정 OVR 1위, 76+)가 남은 정규시즌의 60% 이상 결장 예정인지 */
function glStarOut(t) { const S = G.S; if (!S || !S.inj) return false; const top = G.teams[t].slice().sort((a, b) => plEst(t, b) - plEst(t, a))[0], ij = top && S.inj[top.id];
  if (!ij || plEst(t, top) < 76) return false; const left = Math.max(1, 82 - (S.rec[t][0] + S.rec[t][1])); return (ij.g === 999 ? 99 : ij.g) >= left * .6; }
/* 방향 전환 소식(정규시즌, 사는 쪽 ↔ 갈림길 ↔ 파는 쪽, 탱킹 돌입). 언론 보도 말투 — 계획 이름·점수는 내지 않는다 */
const GL_SIDE = d => d === 'contend' || d === 'winnow' ? 'buy' : d === 'tween' ? 'mid' : 'sell';
function glNews(t, a, b) {
  if (G.phase !== 'reg' || t === G.user || !G.S || G.flags.deadlinePassed) return; const g = aiGoalOf(t), w = g ? g.why : [], n = ABBR[t];
  const tx = b === 'tank' && a !== 'tank' ? `${n}, 주축 출전 시간을 줄이며 드래프트 순위 쪽으로 기울었다는 평가` :
    GL_SIDE(a) === GL_SIDE(b) ? null :
    GL_SIDE(b) === 'sell' ? (w.includes('inj') ? `${n}, 에이스 장기 결장 뒤 마감 시장에서 파는 쪽으로 돌아섰다는 보도` : `${n}, 부진한 출발에 마감 시장 셀러로 돌아섰다는 보도`) :
    GL_SIDE(b) === 'buy' ? `${n}, 기대 이상의 성적에 마감 전 전력 보강을 노린다는 보도` :
    GL_SIDE(a) === 'buy' ? `${n}, 우승 도전 기조를 접고 상황을 지켜보는 중이라는 보도` : `${n}, 플레이인 경쟁에 남기로 하고 정리 계획을 미뤘다는 보도`;
  if (tx) say(`[리그] ${tx}`, 'news', { goal: t });
}
const GL_TANK_PCT = .32, GL_TANK_LEAN = .36, GL_TANK_VETO = .22;
const GL_HOR = { contend: 0, winnow: 0, tween: 1, retool: 2, rebuild: 3, tank: 4 };
const glOwner = t => typeof ownerArchOf === 'function' ? ownerArchOf(t) : null;
function glGm(t) { const a = G.career && G.career.ai && G.career.ai[t]; if (!a || t === G.user) return null; const ten = a.since == null ? 9 : G.year - a.since, R = a.recs || [];
  if (ten <= 1 && a.gen > 0) return 'new'; if (ten >= 3 && R.length >= 2 && R[R.length - 1] < 33 && R[R.length - 2] < 33) return 'hot'; return null; }
const glNextPay = t => G.teams[t].reduce((a, p) => a + (p.years >= 2 ? p.sal : 0), 0);   /* 다음 시즌에도 남는 연봉(이번 시즌 만료분 제외) */
function glFin(t, dir) {
  const k = price(G.year), pay = payroll(t), arch = glOwner(t), A = arch && typeof OWN_ARCH !== 'undefined' ? OWN_ARCH[arch] : { sens: 1, flex: .3 }, fa = G.fin && G.fin.ai && G.fin.ai[t], gr = fa ? fa.grade : 'A', rep = fa && fa.tx && fa.tx.slice(-4).filter(Boolean).length >= 3, win = dir === 'contend' || dir === 'winnow';
  if (pay > P.AP2 * k) return win && A.sens <= .6 && gr !== 'C' ? 'spend' : 'apron';
  if (pay > P.TAX * k - 2 * k) return win && A.sens < 1 && gr !== 'C' && !(rep && A.sens >= .8) ? 'spend' : 'tax';
  if (!win && glNextPay(t) < (P.CAP - 12) * k) return 'flex';
  if (win && A.flex >= .45 && gr !== 'B' && gr !== 'C') return 'spend';
  return null;
}
/* 구단 t의 현재 목표 { dir, fin, hor, why[] } (캐시: 같은 날·같은 상태 안에서만) */
function aiGoalOf(t) {
  if (!G.teams || !G.teams[t]) return null; const C = plCache(); C.goal = C.goal || {}; if (C.goal[t]) return C.goal[t];
  const dir = aiPlan(t), w = planWhy(t), fin = glFin(t, dir), why = (w.st === dir ? w.why : ['rec']).slice();
  const top = G.teams[t].slice().sort((a, b) => plEst(t, b) - plEst(t, a))[0];
  if (top && plEst(t, top) >= 76 && (dir === 'contend' || dir === 'winnow') && top.age >= 31) why.push('star');
  if (top && plEst(t, top) >= 76 && top.years <= 1 && dir !== 'contend' && dir !== 'winnow') why.push('starfa');
  if (fin) why.push(fin);
  return C.goal[t] = { dir, fin, hor: GL_HOR[dir], why };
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
    else { pl.wk = wk; if (c === pl.st) pl.nx = null; else if (pl.nx === c) { const a = pl.st; pl.st = c; pl.nx = null; pl.d = day; glNews(t, a, c); } else pl.nx = c; } }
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
/* 목표 기준 트레이드 보정(2026-12-14): 재정 목표에 맞춰 연봉 변화를 값으로 친다(가치 단위 ≈ 당해 $1M ÷ 물가).
   tax·apron: 거래로 줄거나 늘어나는 사치세(반복 납부 세율 포함)의 35%·50% + 라인을 넘나드는 순간의 구단주 부담(2) · flex: 다음 시즌 이후로 남는 연봉 1년치당 15% · spend: 보정 없음.
   비율은 설계 추정(실제 덜기 거래에서 택스 팀이 2라운드·현금을 얹어 가며 연봉을 내보낸 규모에 맞춘 값). 우리 구단은 0. */
const GL_TX_W = { tax: .35, apron: .5 }, GL_FLEX_W = .15;
function glTradeAdj(t, inP, outP) {
  if (!AIPL_ON || t === G.user || !G.teams[t]) return 0; const g = aiGoalOf(t); if (!g || !g.fin || g.fin === 'spend') return 0;
  const k = price(G.year), sal = p => isRight(p) ? 0 : p.sal || 0, dPay = inP.reduce((a, p) => a + sal(p), 0) - outP.reduce((a, p) => a + sal(p), 0);
  if (g.fin === 'flex') { const yrs = p => isRight(p) ? 0 : Math.max(0, (p.years || 0) - 1) * sal(p); return clamp(-GL_FLEX_W * (inP.reduce((a, p) => a + yrs(p), 0) - outP.reduce((a, p) => a + yrs(p), 0)) / k, -6, 6); }
  const pay = payroll(t), fa = G.fin && G.fin.ai && G.fin.ai[t], rep = !!(fa && fa.tx && fa.tx.slice(-4).filter(Boolean).length >= 3), tx = typeof taxOf === 'function' ? q => taxOf(q, rep) : () => 0, line = (g.fin === 'apron' ? P.AP2 : P.TAX) * k;
  let v = -(tx(pay + dPay) - tx(pay)) * GL_TX_W[g.fin] / k; if (pay > line && pay + dPay <= line) v += 2; else if (pay <= line && pay + dPay > line) v -= 2;
  return clamp(v, -12, 12);
}
/* 목표 기준 재계약·FA·드래프트(2026-12-14). 모두 설계 추정 — 아래 비율은 재계약률·FA 계약 길이·택스 팀 수가 실제 범위에 들도록 측정으로 맞췄다(working notes).
   재계약: 기본(핵심 77.5%·그 밖 25%)에서 리빌딩·탱킹은 30세+를 보내고 25세 이하를 붙잡고, 우승 쪽은 핵심·로테이션을 붙잡는다. 택스·에이프런 목표 팀은 비싼 비핵심(연 $5M+)을, 캡 여유 목표 팀은 27세+ 3년+ 계약을 절반만 붙잡는다. */
function glKeepP(t, p, coreLine, o) {
  const core = p.est >= coreLine; let k = core ? .775 : .25; if (!AIPL_ON || t === G.user) return k; const g = aiGoalOf(t); if (!g) return k; const d = g.dir, kk = price(G.year + 1);
  if (d === 'rebuild' || d === 'tank') { if (p.age >= 30) k = core ? .45 : .08; else if (p.age <= 25) k = Math.min(.92, k + .15); }
  else if (d === 'contend' || d === 'winnow') { if (core) k = .85; else if (G.teams[t].filter(q => q !== p && q.est > p.est).length < 9) k = .45; }
  if (!core && (g.fin === 'tax' || g.fin === 'apron') && o && o.sal >= 5 * kk) k *= .5;
  if (!core && g.fin === 'flex' && o && o.yrs >= 3 && p.age >= 27) k *= .5;
  return k;
}
/* FA 페이롤 한도: 택스 목표 = 사치세 라인 · 에이프런 목표 = 2차 에이프런(최저 연봉·$3M 이하 계약은 aiFaFits 예외대로 허용) */
function glPayLim(t, yi) { if (!AIPL_ON || t === G.user) return 1e9; const g = aiGoalOf(t), k = price(yi); return !g ? 1e9 : g.fin === 'tax' ? P.TAX * k : g.fin === 'apron' ? P.AP2 * k : 1e9; }
function glFaYears(t, p) { if (!AIPL_ON || t === G.user) return p.years; const g = aiGoalOf(t); if (!g || p.age < 28) return p.years; if (g.dir === 'tank') return Math.min(p.years, 1); if (g.fin === 'flex') return Math.min(p.years, 2); return p.years; }
function glFaFit(t, p) { if (!AIPL_ON || t === G.user) return 0; const g = aiGoalOf(t); if (!g) return 0; const d = g.dir;
  if (d === 'rebuild' || d === 'tank') return p.age <= 25 ? 2 : p.age >= 30 ? -3 : 0; if (d === 'contend' || d === 'winnow') return p.age <= 22 && p.est < 70 ? -1.5 : p.age >= 27 ? .5 : 0; return 0; }
/* 드래프트 보드: 승수 대신 구단 방향으로 [_, BPA 가중치, 현재 기량 비중](scouting.js SIT 값 재사용) — 탱킹·리빌딩은 천장, 우승 쪽은 당장 뛸 선수 */
const GL_DSIT = { tank: [0, .75, .2], rebuild: [0, .6, .3], retool: [0, .4, .45], tween: [0, .4, .45], contend: [0, .25, .6], winnow: [0, .15, .7] };
function glDraftSit(t) { if (!AIPL_ON || t === G.user) return teamSit(t); const g = aiGoalOf(t); return g && GL_DSIT[g.dir] || teamSit(t); }
/* 팬이 읽는 구단 방향(2026-12-14): 언론 평가 말투로 방향·마감 시장 입장·재정 목표·이유 두 가지를 보여 준다. 점수·가중치·계획 키는 내지 않는다. 우리 구단은 표시하지 않는다. */
const GL_KO = { contend: '우승 도전', winnow: '윈나우(마지막 창)', tween: '플레이오프 경계선', retool: '재정비', rebuild: '리빌딩', tank: '탱킹' };
const GL_FIN_KO = { tax: '사치세 줄이기', apron: '2차 에이프런 탈출', flex: '캡 여유 지키기', spend: '택스 감수' };
const GL_WHY_KO = { rec: '올 시즌 성적', rank: '로스터 전력', age: '주축 노쇠', picks: '지명권 소진', young: '젊은 핵심', owner: '구단주 성향', gm: '단장 입지', inj: '에이스 장기 결장', star: '에이스 나이', starfa: '에이스 계약 만료 임박' };
function glMarket(t) { const g = aiGoalOf(t); if (!g || G.phase !== 'reg' || !G.S || G.flags.deadlinePassed) return null; const s = GL_SIDE(g.dir); return s === 'buy' ? '마감 바이어' : s === 'sell' ? '마감 셀러' : '관망'; }
function glStance(t) {
  if (!AIPL_ON || t === G.user || !G.teams || !G.teams[t]) return null; const g = aiGoalOf(t); if (!g) return null;
  const why = g.why.filter(k => GL_WHY_KO[k]).sort((a, b) => (['rec', 'rank'].includes(a) ? 1 : 0) - (['rec', 'rank'].includes(b) ? 1 : 0)).slice(0, 2).map(k => GL_WHY_KO[k]);
  return { dir: GL_KO[g.dir], mk: glMarket(t), fin: g.fin ? GL_FIN_KO[g.fin] : null, why };
}
function glStanceLine(t) { const s = glStance(t); if (!s) return ''; return `언론 평가: ${s.dir}${s.mk ? ' · ' + s.mk : ''}${s.fin ? ' · ' + s.fin : ''}${s.why.length ? ' — ' + s.why.join(', ') : ''}`; }
function glFrontHtml() {
  const rows = [...Array(30).keys()].filter(t => t !== G.user).map(t => [t, glStance(t)]).filter(x => x[1]), ord = Object.keys(GL_KO), key = t => ord.indexOf(aiGoalOf(t).dir);
  rows.sort((a, b) => key(a[0]) - key(b[0]) || ratingEst(b[0]) - ratingEst(a[0]));
  return `<div class="card"><h3>구단 방향 <span class="r small muted">언론·업계 평가 기준</span></h3><table><tr><th>팀</th>${G.phase === 'reg' && G.S ? '<th class="r">승-패</th>' : ''}<th>방향</th><th>마감 시장</th><th>재정</th><th>이유</th></tr>${rows.map(([t, s]) => `<tr class="clk" data-a="team" data-v="${t}"><td>${TEAMS[t][1]}</td>${G.phase === 'reg' && G.S ? `<td class="r">${G.S.rec[t].join('-')}</td>` : ''}<td>${s.dir}</td><td>${s.mk || '-'}</td><td>${s.fin || '-'}</td><td class="small">${s.why.join(', ') || '-'}</td></tr>`).join('')}</table>
  <div class="small muted mt-6">보도와 업계 평가를 모은 것이라 실제 구단 내부 판단과 다를 수 있습니다. 성적·부상·연봉 사정에 따라 시즌 중에도 바뀝니다.</div></div>`;
}
