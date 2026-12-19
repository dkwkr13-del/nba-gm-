'use strict';
/* 실제 로스터 리그 생성. realdata.js(REALDATA) → 엔진 G.
   - 공개 추정 OVR(est)은 데이터 파일 값(기록 기반 추정) 그대로. 숨은 실제 OVR(ovr)·잠재(peak)는 게임마다 시드로 만든다.
   - 투웨이는 정규 로스터·캡 밖(G.tw)에 보관. 경기 출전·G리그·성장·전환은 twoway.js.
   engine.js 다음, game.js 앞에 로드. */
/* 나이별 잠재 성장 폭(2026-12-13 ×0.8): 노장 쇠퇴를 실제 수준으로 늦추자 상위권이 불어났는데(화면 85+ 6시즌 뒤 70 → 80명), 그 대부분이 시작 때 22세 이하·OVR 80 미만이던 실제 선수가
   5시즌 안에 상위권이 된 경우(리그당 약 10명)였다 — 실제로 비슷한 층에서 그만큼 나오지 않는다(설계 추정). 인원 상한은 없다. */
const GAP_AGE = { 19: 8.75, 20: 7.5, 21: 6, 22: 4.5, 23: 3, 24: 2, 25: 1, 26: .5 };   /* 2026-12-18: 종전 ×0.8을 되돌림(긴 시즌에 젊은 선수가 표의 절반밖에 안 커 리그가 늙었다. 85+ 증가는 29세+ 하락 보정으로 막는다) */
function fromReal(d, t) {
  const est = d.est, mp = d.mp || 0;
  const sdObs = d.src === 'stats' ? .8 + 2.2 * Math.exp(-mp / 2000) : 3.0;           // 관측 표본이 적을수록 실제와 추정의 차이가 크다
  const ovr = clamp(est + gauss(0, sdObs), 45, 99);
  const gap = (GAP_AGE[d.age] || 0) * clamp((85 - ovr) / 12, 0.15, 1),   /* 2026-12-18: 높은 OVR일수록 남은 폭을 더 줄임(종전 (88−OVR)/13 × 0.8) — 중하위 젊은 선수는 더 크고 스타 수는 그대로 */ peak = d.age <= 26 ? Math.max(ovr, ovr + gap + gauss(0, gap * .6 + 1)) : ovr;
  const p = makeFiller(t, ovr);
  if (d.age >= 34 && ovr >= 80) p.durR = 1;   /* 이미 증명된 장수형(engine.js durable) */
  Object.assign(p, { name: d.n, age: d.age, ovr, peak, tc: peak + (d.age <= 22 ? 2 : 0), sig: d.age <= 22 ? (P.EST_SIG[d.age] || 3.8) : 2, arch: d.a, arch2: d.a2 || null,
    est, estCeil: peak, maxOvr: ovr, ts: d.ts || .54, team: t,
    usgVis: d.usg ? clamp(d.usg + .015, .14, .36) : usgCeil(peak, d.a), latent: d.age <= 24 && rnd() < .15 ? uni(.03, .07) : 0,
    sal: d.sal ? d.sal[0] : 0, years: d.sal && d.sal[0] > 0 ? d.sal.length : 0, sched: d.sal && d.sal.length ? d.sal.slice() : null, opt: d.opt && d.opt.length ? d.opt.map(x => x.slice()) : null,
    rookie: d.ty === 'rookie', draftYear: d.dr && d.dr[0] ? d.dr[0] - 2027 : -9, pick: d.dr && d.dr[2] ? (d.dr[1] === 2 ? 30 + d.dr[2] : d.dr[2]) : null,
    real: { pos: d.pos, pos2: d.pos2, born: d.born, bd: d.bd || null, ht: d.ht, wt: d.wt, ws: d.ws || null, wsS: d.wsS || null, wsY: d.wsY || null, bbr: d.bbr || null, tr: d.tr || null, cty: d.cty, cc: d.cc, col: d.col, yos: d.yos, num: d.num, dr: d.dr, src: d.src, mp, g: d.g, ss: d.ss, b: d.b, inj: d.inj, ty: d.ty, ng: d.ng, salEst: d.salEst || null, salSrc: d.salSrc || null } });
  if (d.inj) p.flag.push('inj_note');
  if (d.sk) p.sk = Object.fromEntries(Object.entries(d.sk).map(([c, v]) => [c, v.slice(0, 2)]));   /* 등급·백분위만(근거 값은 카드가 REALDATA에서 찾음 — 세이브 크기) */
  if (d.dur) p.durM = d.dur;   /* 내구성(숨은 값): 부상 확률 배수 */   /* 특기(skills.js, 실제 기록 기준) */
  if (d.athS) p.real.athS = d.athS;   /* 운동능력 근거: c = 컴바인 기준값 + 나이 하락 + 경기 지표, e = 경기 지표 + 나이 곡선(추정) — 스피드·가속·횡이동·점프 순 */
  return p;
}
function newRealLeague(seed, user) {
  RNG.s = seed >>> 0 || 1;
  G = { v: 2, mode: 'real', lseed: seed >>> 0, capV: 1, nid: 0, year: 0, user: null, teams: {}, tw: {}, fa: [], pending: [], retired: [], news: [], champs: [], wins: {}, coachNew: [], draft: null, drafted: [], scout: null, mleUsed: false,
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
  G.scout = realClass27(makeClass(0)); refineScout(G.scout, 1); if (typeof clPortal === 'function') clPortal(G.scout, 1); if (typeof clsNews === 'function' && G.news) clsNews(G.scout);
  G.coachNew = []; G.user = user; if (typeof bioFill === 'function') bioFill();
  return G;
}
/* ═══ 2027 드래프트 실제 유망주 (2026-12-16) ═══
   공개 모의 드래프트·빅보드 4곳의 순위를 평균한 합의 순위 상위 60명: ESPN 60픽 모의(2026-12-03) · Bleacher Report 2라운드 모의(12-08) · Fansided 빅보드 100(12-04, 12-09 갱신) · Hoops HQ 모의(12-04).
   빠진 매체 순위는 목록 길이+15로 계산. 키·학교·포지션은 B/R → Hoops HQ → ESPN → Fansided 순, 나이는 Fansided 드래프트 나이 → 학년(1학년 19·2학년 20·3학년 21·4학년 22), 게임 범위 18~24.
   방식: 생성 클래스(makeClass)의 재능 분포는 그대로 두고, 공개 빅보드 상위권 생성 선수에 실제 이름·나이·포지션·학교를 입힌다(합의 순위와 보드 순위·포지션군·나이가 가까운 선수끼리 짝).
   공개 빅보드 순서는 합의 순위로 맞추고(보드 값 집합은 그대로), 숨은 실제 기량·정점은 생성 값이라 실제 유망주도 터지거나 실패할 수 있다. 2라운드 하위·미지명은 생성 선수. 실제 리그 모드의 첫 클래스만, 주 난수 미사용. */
const D27_SRC = 'ESPN(12/3)·Bleacher Report(12/8)·Fansided(12/4, 12/9 갱신)·Hoops HQ(12/4) 합의 순위';
const D27 = [   /* [이름, 포지션, 키(cm, 0=미상), 학교·구단, 리그, 국적(대학 선수는 비움), 해외 여부, 드래프트 나이] — 합의 순위 순 */
  ["Tyran Stokes", "SF", 203, "Kansas", "빅12", "", 0, 19],
  ["Quentin Coleman", "PG", 193, "Illinois", "빅텐", "", 0, 19],
  ["Caleb Holt", "SG", 196, "Arizona", "빅12", "", 0, 19],
  ["Stefan Joksimovic", "SG", 201, "Baskonia", "스페인 ACB", "슬로베니아", 1, 19],
  ["Motiejus Krivas", "C", 218, "Arizona", "빅12", "", 0, 22],
  ["Jordan Smith Jr.", "PG", 188, "Arkansas", "SEC", "", 0, 19],
  ["Ivan Kharchenkov", "SG", 201, "Arizona", "빅12", "", 0, 20],
  ["Alijah Arenas", "SG", 198, "USC", "빅텐", "", 0, 20],
  ["Bruce Branch III", "SF", 203, "BYU", "빅12", "", 0, 19],
  ["Amari Allen", "SG", 198, "Alabama", "SEC", "", 0, 20],
  ["Patrick Ngongba II", "C", 211, "Duke", "ACC", "", 0, 21],
  ["Thomas Haugh", "SF", 206, "Florida", "SEC", "", 0, 22],
  ["Braylon Mullins", "SG", 198, "UConn", "빅이스트", "", 0, 21],
  ["Billy Richmond III", "SF", 201, "Arkansas", "SEC", "", 0, 21],
  ["Malachi Moreno", "C", 213, "Kentucky", "SEC", "", 0, 20],
  ["Luigi Suigo", "C", 221, "Villanova", "빅이스트", "", 0, 20],
  ["Tounde Yessoufou", "SG", 196, "St. John's", "빅이스트", "", 0, 20],
  ["Davis Fogle", "SF", 201, "Gonzaga", "팩12", "", 0, 21],
  ["Colben Landrew", "SG", 198, "UConn", "빅이스트", "", 0, 19],
  ["Hugo Yimga-Moukouri", "SF", 203, "Nanterre 92", "프랑스 LNB", "프랑스", 1, 18],
  ["Jason Crowe Jr.", "SG", 193, "Missouri", "SEC", "", 0, 19],
  ["Jordan Scott", "SF", 203, "Michigan State", "빅텐", "", 0, 20],
  ["Obinna Ekezie Jr.", "C", 218, "Louisville", "ACC", "", 0, 19],
  ["David Mirkovic", "PF", 206, "Illinois", "빅텐", "", 0, 21],
  ["Andrej Stojakovic", "SF", 201, "Illinois", "빅텐", "", 0, 22],
  ["Tyler Tanner", "PG", 183, "Vanderbilt", "SEC", "", 0, 21],
  ["Brandon McCoy Jr.", "PG", 196, "Michigan", "빅텐", "", 0, 19],
  ["Matas Vokietaitis", "C", 213, "Texas", "SEC", "", 0, 22],
  ["Miles Sadler", "PG", 183, "West Virginia", "빅12", "", 0, 19],
  ["Pryce Sandfort", "SF", 201, "Nebraska", "빅텐", "", 0, 22],
  ["Dylan Mingo", "PG", 196, "Baylor", "빅12", "", 0, 19],
  ["Adonis Ratliff", "PF", 211, "USC", "빅텐", "", 0, 20],
  ["Alex Condon", "C", 211, "Florida", "SEC", "", 0, 22],
  ["Dash Daniels", "PG", 196, "SE Melbourne", "호주 NBL(넥스트 스타)", "호주", 1, 19],
  ["Caleb Gaskins", "SF", 203, "Miami", "ACC", "", 0, 18],
  ["Michael Ruzic", "PF", 213, "LSU", "SEC", "", 0, 19],
  ["Jeremy Fears Jr.", "PG", 188, "Michigan State", "빅텐", "", 0, 22],
  ["Austin Goosby", "SG", 196, "Texas", "SEC", "", 0, 19],
  ["Shelton Henderson", "SG", 198, "Miami", "ACC", "", 0, 20],
  ["Toni Bryant", "C", 208, "Missouri", "SEC", "", 0, 20],
  ["Cheickh Niang", "SG", 196, "Trento", "이탈리아 LBA", "", 1, 18],
  ["Christian Collins", "SG", 206, "USC", "빅텐", "", 0, 19],
  ["Mercy Miller", "SG", 193, "Houston", "빅12", "", 0, 21],
  ["Maximo Adams", "SF", 0, "North Carolina", "ACC", "", 0, 19],
  ["Na'jai Hines", "C", 0, "UConn", "빅이스트", "", 0, 20],
  ["Jake Hall", "SG", 193, "New Mexico", "마운틴웨스트", "", 0, 20],
  ["Miikka Muurinen", "PF", 213, "Arkansas", "SEC", "", 0, 19],
  ["Paulius Murauskas", "PF", 203, "Arizona State", "빅12", "", 0, 22],
  ["Rueben Chinyelu", "C", 208, "Florida", "SEC", "", 0, 23],
  ["Silas Demary Jr.", "PG", 193, "UConn", "빅이스트", "", 0, 23],
  ["Joseph Tugler", "PF", 203, "Houston", "빅12", "", 0, 22],
  ["Tim Ibukunoluwa", "PF", 203, "Siena", "MAAC", "", 0, 19],
  ["Daniel Jacobsen", "C", 224, "Purdue", "빅텐", "", 0, 21],
  ["Brady Koehler", "PF", 0, "Notre Dame", "ACC", "", 0, 20],
  ["Sayon Keita", "C", 0, "North Carolina", "ACC", "", 0, 19],
  ["Milan Momcilovic", "SF", 206, "Kentucky", "SEC", "", 0, 22],
  ["Miles Byrd", "SG", 198, "Providence", "빅이스트", "", 0, 22],
  ["Paul McNeil Jr.", "SG", 198, "NC State", "ACC", "", 0, 21],
  ["Matt Able", "SG", 196, "North Carolina", "ACC", "", 0, 20],
  ["Collin Chandler", "SG", 198, "BYU", "빅12", "", 0, 23]
];
function realClass27(cls) {
  const grp = a => BIGS.has(a) ? 'B' : GUARDS.has(a) ? 'G' : 'W', ok = { PG: 'G', SG: 'GW', SF: 'W', PF: 'BW', C: 'B' };
  cls.sort((a, b) => b.board - a.board); const N = Math.min(D27.length, cls.length), C = cls.slice(0, N + 20), used = new Set(), S = [];
  D27.forEach(([n, pos, ht, col, lg, cty, ov, age], k) => {
    const bio = (typeof REALDATA !== 'undefined' && REALDATA.d27 && REALDATA.d27[n]) || {};   /* 생년월일·키·실측 윙스팬(2026-12-19, RealGM 대학 로스터 등 — data/README.md) */
    if (bio.bd && typeof bioAgeOn === 'function') age = clamp(bioAgeOn(bio.bd, 2027, 2, 1), 18, 24);   /* 드래프트 해 시즌 나이 = 2027년 2월 1일 기준 */
    if (bio.ht) ht = bio.ht;
    let best = null, bc = 1e9;
    C.forEach((p, j) => { if (used.has(p)) return; const g = grp(p.arch), pm = ok[pos].includes(g) ? 0 : 40;
      const c = Math.abs(j - k) + pm + 3 * Math.abs(p.age - age) + (!!p.overseas !== !!ov ? 4 : 0); if (c < bc) { bc = c; best = p; } });
    used.add(best); S.push(best);
    Object.assign(best, { name: n, age, overseas: !!ov, gpos: pos, sig: P.EST_SIG[age] + (ov ? 2 : 0), cty: cty || null });
    best.pros = { ht: ht || null, bd: bio.bd || null, ws: bio.ws || null, wsS: bio.wsS || null, bf: bio.bf || null, col, lg, cty: cty || null, reg: ov ? (lg.startsWith('호주') ? '아시아·기타' : '유럽') : '대학', mk: k + 1 };
  });
  /* 공개 빅보드: 상위 N명의 보드 값을 합의 순위 순서로 실제 선수에 주고, 상위 N 안에 있던 생성 선수는 밀려난 실제 선수의 값을 받는다(값 집합 불변) */
  const T = cls.slice(0, N), V = T.map(p => p.board).sort((a, b) => b - a), out = S.filter(p => !T.includes(p)).map(p => p.board).sort((a, b) => b - a), stay = T.filter(p => !used.has(p));
  S.forEach((p, k) => { p.board = V[k]; }); stay.forEach((p, i) => { p.board = out[i]; });
  cls.sort((a, b) => b.board - a.board); return cls;
}
if (typeof module !== 'undefined') module.exports = { fromReal, newRealLeague };
