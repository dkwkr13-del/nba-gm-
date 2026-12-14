'use strict';
/* 실제 로스터 리그 생성. realdata.js(REALDATA) → 엔진 G.
   - 공개 추정 OVR(est)은 데이터 파일 값(기록 기반 추정) 그대로. 숨은 실제 OVR(ovr)·잠재(peak)는 게임마다 시드로 만든다.
   - 투웨이는 정규 로스터·캡 밖(G.tw)에 보관. 경기 출전·G리그·성장·전환은 twoway.js.
   engine.js 다음, game.js 앞에 로드. */
/* 나이별 잠재 성장 폭(2026-12-13 ×0.8): 노장 쇠퇴를 실제 수준으로 늦추자 상위권이 불어났는데(화면 85+ 6시즌 뒤 70 → 80명), 그 대부분이 시작 때 22세 이하·OVR 80 미만이던 실제 선수가
   5시즌 안에 상위권이 된 경우(리그당 약 10명)였다 — 실제로 비슷한 층에서 그만큼 나오지 않는다(설계 추정). 인원 상한은 없다. */
const GAP_AGE = { 19: 7, 20: 6, 21: 4.8, 22: 3.6, 23: 2.4, 24: 1.6, 25: .8, 26: .4 };
function fromReal(d, t) {
  const est = d.est, mp = d.mp || 0;
  const sdObs = d.src === 'stats' ? .8 + 2.2 * Math.exp(-mp / 2000) : 3.0;           // 관측 표본이 적을수록 실제와 추정의 차이가 크다
  const ovr = clamp(est + gauss(0, sdObs), 45, 99);
  const gap = (GAP_AGE[d.age] || 0) * clamp((88 - ovr) / 13, 0.2, 1), peak = d.age <= 26 ? Math.max(ovr, ovr + gap + gauss(0, gap * .6 + 1)) : ovr;
  const p = makeFiller(t, ovr);
  Object.assign(p, { name: d.n, age: d.age, ovr, peak, tc: peak + (d.age <= 22 ? 2 : 0), sig: d.age <= 22 ? (P.EST_SIG[d.age] || 3.8) : 2, arch: d.a, arch2: d.a2 || null,
    est, estCeil: peak, maxOvr: ovr, ts: d.ts || .54, team: t,
    usgVis: d.usg ? clamp(d.usg + .015, .14, .36) : usgCeil(peak, d.a), latent: d.age <= 24 && rnd() < .15 ? uni(.03, .07) : 0,
    sal: d.sal ? d.sal[0] : 0, years: d.sal && d.sal[0] > 0 ? d.sal.length : 0, sched: d.sal && d.sal.length ? d.sal.slice() : null, opt: d.opt && d.opt.length ? d.opt.map(x => x.slice()) : null,
    rookie: d.ty === 'rookie', draftYear: d.dr && d.dr[0] ? d.dr[0] - 2027 : -9, pick: d.dr && d.dr[2] ? (d.dr[1] === 2 ? 30 + d.dr[2] : d.dr[2]) : null,
    real: { pos: d.pos, pos2: d.pos2, born: d.born, ht: d.ht, wt: d.wt, cty: d.cty, cc: d.cc, col: d.col, yos: d.yos, num: d.num, dr: d.dr, src: d.src, mp, g: d.g, ss: d.ss, b: d.b, inj: d.inj, ty: d.ty, ng: d.ng, salEst: d.salEst || null, salSrc: d.salSrc || null } });
  if (d.inj) p.flag.push('inj_note');
  return p;
}
function newRealLeague(seed, user) {
  RNG.s = seed >>> 0 || 1;
  G = { v: 2, mode: 'real', lseed: seed >>> 0, nid: 0, year: 0, user: null, teams: {}, tw: {}, fa: [], pending: [], retired: [], news: [], champs: [], wins: {}, coachNew: [], draft: null, drafted: [], scout: null, mleUsed: false,
    inbox: [], iid: 0, metrics: { owner: 55, fan: 55, media: 50 }, easy: true, hist: [], phase: 'pre', t: 0, S: null, po: null, goal: null, autoCut: [], flags: {}, userLog: [], over: false,
    src: { roster: REALDATA.meta.roster_source, ratings: REALDATA.meta.ratings_source, est: REALDATA.meta.est_method, fa: REALDATA.meta.fa_note } };
  for (let t = 0; t < 30; t++) {
    const T = REALDATA.teams[ABBR[t]]; G.teams[t] = []; G.tw[t] = [];
    for (const d of T.players) { const p = fromReal(d, t); if (d.ty !== 'twoway' && !(d.ty === 'min' && d.sal && d.sal.length <= 2)) p.mxNo = true;   /* 최저 연봉 예외 트레이드 자격: 실제 계약은 최저 연봉 계약(ty min)·2년 이하만 */
      if (d.ty === 'twoway') { p.tw = true; G.tw[t].push(p); } else G.teams[t].push(p); }
    assignRoles(t);
  }
  if (typeof ensurePicks === 'function') ensurePicks();
  if (typeof kickInit === 'function') kickInit();   /* 실제 트레이드 키커(cdetail.js) */
  for (const d of REALDATA.fa) { const p = fromReal(d, null); p.sal = 0; p.years = 0; p.sched = null; G.fa.push(p); }
  for (let i = 0; i < 60; i++) { const p = makeFiller(null, uni(62, 71)); p.age = Math.floor(uni(22, 31)); p.sal = 0; p.years = 0; p.flag.push('gen'); G.fa.push(p); }
  G.fa.sort((a, b) => b.est - a.est);
  for (let t = 0; t < 30; t++) G.wins[t] = 41;
  G.scout = makeClass(0); refineScout(G.scout, 1);
  G.coachNew = []; G.user = user;
  return G;
}
if (typeof module !== 'undefined') module.exports = { fromReal, newRealLeague };
