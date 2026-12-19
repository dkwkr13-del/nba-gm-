'use strict';
/* 대학 리그 (NCAA 디비전 I 남자 농구). pstat.js 다음에 로드. 주 난수 미사용(리그 시드 해시), 저장 필드는 소식 진행일(G.clD)과 역대 우승(G.clHist)뿐 — 시즌 결과는 언제나 같은 값으로 다시 계산된다.
   - 팀: 2026-27 실제 소속 13개 컨퍼런스 171팀을 경기 단위로 돌린다(파워 5 = SEC·빅텐·빅12·ACC·빅이스트 79팀 + 팩12·마운틴웨스트·WCC·A-10·아메리칸·미주리밸리·빅웨스트·MAAC 92팀).
     2026-27 재편(Fox Sports 정리): 곤자가·보이시주립·콜로라도주립·프레즈노주립·샌디에이고주립·유타주립·텍사스주립 → 팩12, 하와이·UC 데이비스·UTEP → 마운틴웨스트, 덴버 → WCC.
     나머지 19개 소규모 컨퍼런스는 우승팀(자동 출전권)만 정한다.
   - 팀 전력 = 프로그램 기본값(최근 KenPom 조정 효율 마진 수준, 설계 추정) + 해마다 흔들림(표준편차 4) + 소속 드래프트 후보 기여(현재 기량 55 초과분 × 0.12 + 구간 경기력).
     경기 = 전력 차 × 0.68(100포지션 → 대학 한 경기 약 68포지션) + 홈 3.2점 + 표준편차 12점(대학 경기 실제 흩어짐: 64강 이변 비율로 맞춤).
   - 일정: 11월 초 개막(경기일 7) · 비컨퍼런스 12경기(약 1/3은 약체 상대 홈경기) → 컨퍼런스 19경기 → 3월 초 컨퍼런스 토너먼트(상위 8팀) → 셀렉션 선데이(3월 14일).
   - NCAA 토너먼트 2027 = 76팀(NCAA 2026-05-07 확정: 68 → 76): 자동 32 + 추천 44. 개막 라운드 12경기(16번 시드 전부·15번 시드 절반 = 약한 자동 출전 12팀, 11·12번 시드 = 마지막 추천 12팀) → 64강 → 4월 5일 결승.
   - 선수 기록: 드래프트 후보의 경기별 기록. 시즌 평균 = 출전한 경기들의 평균. 실력 신호(pstLine z, 스카우트·모의 드래프트 반영)는 pstat.js 그대로 → 밸런스 불변. */
const CL_CF = [   // [이름, 파워, 기본 전력, {팀: 전력}] — 전력 = 조정 효율 마진(점/100포지션), 최근 시즌 수준(설계 추정)
  ['SEC', 1, { Alabama: 22, Arkansas: 18, Auburn: 22, Florida: 24, Georgia: 12, Kentucky: 20, LSU: 10, 'Mississippi State': 14, Missouri: 15, Oklahoma: 11, 'Ole Miss': 14, 'South Carolina': 8, Tennessee: 23, Texas: 14, 'Texas A&M': 16, Vanderbilt: 15 }],
  ['빅텐', 1, { Illinois: 21, Indiana: 13, Iowa: 13, Maryland: 16, Michigan: 20, 'Michigan State': 21, Minnesota: 6, Nebraska: 13, Northwestern: 9, 'Ohio State': 13, Oregon: 14, 'Penn State': 7, Purdue: 22, Rutgers: 7, UCLA: 16, USC: 12, Washington: 7, Wisconsin: 17 }],
  ['빅12', 1, { Arizona: 22, 'Arizona State': 9, Baylor: 16, BYU: 19, Cincinnati: 13, Colorado: 8, Houston: 25, 'Iowa State': 21, Kansas: 20, 'Kansas State': 11, 'Oklahoma State': 7, TCU: 11, 'Texas Tech': 21, UCF: 10, Utah: 7, 'West Virginia': 12 }],
  ['ACC', 1, { 'Boston College': 0, California: 5, Clemson: 15, Duke: 26, 'Florida State': 6, 'Georgia Tech': 5, Louisville: 18, Miami: 9, 'NC State': 11, 'North Carolina': 17, 'Notre Dame': 7, Pittsburgh: 7, SMU: 12, Stanford: 8, Syracuse: 7, Virginia: 12, 'Virginia Tech': 5, 'Wake Forest': 9 }],
  ['빅이스트', 1, { Butler: 10, Creighton: 15, DePaul: 2, Georgetown: 7, Marquette: 15, Providence: 9, 'Seton Hall': 4, "St. John's": 21, UConn: 22, Villanova: 12, Xavier: 11 }],
  ['팩12', 0, { 'Boise State': 9, 'Colorado State': 7, 'Fresno State': -2, Gonzaga: 22, 'Oregon State': 2, 'San Diego State': 12, 'Texas State': -4, 'Utah State': 12, 'Washington State': 1 }],
  ['마운틴웨스트', 0, { 'Air Force': -8, 'Grand Canyon': 6, Hawaii: -3, Nevada: 7, 'New Mexico': 12, 'San Jose State': -4, 'UC Davis': -4, UNLV: 3, UTEP: -1, Wyoming: -2 }],
  ['WCC', 0, { Denver: -10, LMU: 0, Pacific: -8, Pepperdine: -6, Portland: -8, "Saint Mary's": 15, 'San Diego': -8, 'San Francisco': 5, 'Santa Clara': 8, 'Seattle U': -2 }],
  ['A-10', 0, { Davidson: 0, Dayton: 9, Duquesne: 1, Fordham: -6, 'George Mason': 7, 'George Washington': 2, 'La Salle': -6, 'Loyola Chicago': 3, 'Rhode Island': 1, Richmond: -2, 'St. Bonaventure': 3, "Saint Joseph's": 4, 'Saint Louis': 7, VCU: 11 }],
  ['아메리칸', 0, { Charlotte: -4, 'East Carolina': -3, 'Florida Atlantic': 6, Memphis: 11, 'North Texas': 6, Rice: -4, 'South Florida': 5, Temple: -1, Tulane: -2, Tulsa: 2, UAB: 3, UTSA: -6, 'Wichita State': 4 }],
  ['미주리밸리', 0, { Belmont: 0, Bradley: 5, Drake: 7, Evansville: -8, 'Illinois State': 3, 'Indiana State': -2, 'Murray State': -1, 'Northern Iowa': 4, 'Southern Illinois': -2, UIC: 0, Valparaiso: -7 }],
  ['빅웨스트', 0, { 'Cal Baptist': -3, 'Cal Poly': -6, 'CSU Bakersfield': -9, 'CSU Fullerton': -10, 'CSU Northridge': -3, 'Long Beach State': -6, 'Sacramento State': -9, 'UC Irvine': 7, 'UC Riverside': -4, 'UC San Diego': 5, 'UC Santa Barbara': 0, 'Utah Valley': 2 }],
  ['MAAC', 0, { Canisius: -14, Fairfield: -10, Iona: -6, Manhattan: -12, Marist: -5, Merrimack: -6, "Mount St. Mary's": -8, Niagara: -12, Quinnipiac: -5, Rider: -11, 'Sacred Heart': -11, "Saint Peter's": -7, Siena: -6 }]
];
const CL_LOW = [   // 소규모 컨퍼런스: [이름, 리그 상위권 전력, 자주 우승하는 팀] — 자동 출전권만. 우승팀 = +7(그 리그 최강, 실제 13~16번 시드 전력), 약체 상대 경기는 −15
  ['아메리카 이스트', -4, ['Vermont', 'Bryant', 'UMBC', 'Maine']], ['ASUN', -4, ['Lipscomb', 'Florida Gulf Coast', 'Jacksonville', 'Queens']], ['빅스카이', -4, ['Montana', 'Montana State', 'Weber State', 'Northern Colorado']],
  ['빅사우스', -3, ['High Point', 'Winthrop', 'UNC Asheville', 'Longwood']], ['CAA', -1, ['Charleston', 'UNC Wilmington', 'Hofstra', 'Drexel', 'Towson']], ['CUSA', -1, ['Liberty', 'Western Kentucky', 'Kennesaw State', 'Sam Houston', 'Middle Tennessee']],
  ['호라이즌', -3, ['Oakland', 'Robert Morris', 'Northern Kentucky', 'Milwaukee', 'Wright State']], ['아이비', 0, ['Yale', 'Princeton', 'Cornell', 'Harvard']], ['MAC', -1, ['Akron', 'Kent State', 'Toledo', 'Ohio', 'Miami (OH)']],
  ['MEAC', -11, ['Norfolk State', 'Howard', 'NC Central']], ['NEC', -9, ['Fairleigh Dickinson', 'Central Connecticut', 'Le Moyne', 'Wagner']], ['OVC', -7, ['Morehead State', 'Southeast Missouri State', 'SIUE', 'Tennessee State']],
  ['패트리어트', -6, ['Colgate', 'American', 'Bucknell', 'Lehigh']], ['서던', -2, ['Furman', 'Samford', 'Chattanooga', 'UNC Greensboro', 'Wofford']], ['사우스랜드', -4, ['McNeese', 'Nicholls', 'Lamar', 'Stephen F. Austin']],
  ['SWAC', -12, ['Grambling State', 'Southern', 'Alabama State', 'Texas Southern']], ['서밋', -2, ['South Dakota State', 'Omaha', 'North Dakota State', 'St. Thomas']], ['선벨트', -1, ['James Madison', 'Troy', 'Arkansas State', 'Louisiana Tech']],
  ['WAC', -5, ['UT Arlington', 'Abilene Christian', 'Little Rock', 'Tarleton State']]
];
const CL_REG = ['동부', '남부', '중서부', '서부'], CL_R64 = [[1, 16], [8, 9], [5, 12], [4, 13], [6, 11], [3, 14], [7, 10], [2, 15]];
const CL_RD = { or: '개막 라운드', r64: '64강', r32: '32강', s16: '16강', e8: '8강', ff: '4강', f: '결승' }, CL_DAY = { ct: [65, 66, 67], sel: 68, or: 69, r64: 70, r32: 71, s16: 73, e8: 74, ff: 77, f: 78 };
const CL_ND = 31, clRoundDay = r => 7 + Math.round(r * 56 / (CL_ND - 1));   // 정규 라운드 r(0~30) → 경기일 7~63(11월 초~3월 초)
let CL_T = null, CLS = null, CLP = null;
engCache('CLS', () => [CLS, CLS && Object.assign({}, CLS.memo), CLP, CLP && Object.assign({}, CLP.memo)], v => { [CLS, , CLP] = v; if (CLS) CLS.memo = v[1]; if (CLP) CLP.memo = v[3]; });   /* CL_T는 정적 자료 */
function clTeams() {
  if (CL_T) return CL_T; const T = [], ix = {}, by = {};
  for (const [cf, pw, M] of CL_CF) { by[cf] = []; for (const n in M) { ix[n] = T.length; by[cf].push(T.length); T.push({ i: T.length, n, cf, pw, base: M[n] }); } }
  return (CL_T = { T, ix, by });
}
const clSalt = () => hsalt() + ':cl';
/* 드래프트 후보의 대학 팀(-1 = 대학 아님). 실제 2027 유망주는 실제 학교, 생성 후보는 컨퍼런스 안에서 실력 좋은 후보일수록 강팀으로 */
function clTeamOf(p) {
  if (!p || typeof pstKind !== 'function' || pstKind(p) !== '대학') return -1; const { T, ix, by } = clTeams();
  if (p.cl != null && p.clY === p.draftYear) return p.cl;
  if (p.pros && p.pros.col && ix[p.pros.col] != null) return ix[p.pros.col];
  return clPick(p, 'tm');
}
/* 기본 학교: 후보 리그(컨퍼런스) 안에서 좋은 선수일수록 강한 프로그램 쪽. tag를 바꾸면 다른 해시(지난 시즌 학교 등) */
function clPick(p, tag, pool) {
  const { T, by } = clTeams(); let m = pool; if (!m) { let cf = typeof pstLeague === 'function' ? pstLeague(p) : ''; if (!by[cf]) cf = CL_CF[Math.floor(pstH(p, 'cfx') * 5)][0]; m = by[cf]; }
  const s = clamp((p.ovr - 55) / 12, 0, 1.5), w = m.map(i => Math.exp(T[i].base / 6 * s)), tot = w.reduce((a, b) => a + b, 0); let h = pstH(p, tag) * tot;
  for (let j = 0; j < m.length; j++) { h -= w[j]; if (h <= 0) return m[j]; } return m[m.length - 1];
}
/* 이적 포털(2026년 봄부터 NCAA 남자농구는 우승 결정 다음 날 열리는 4월 한 번의 창). 새 클래스가 만들어질 때(7월) 그 결과를 정하고 소식으로 알린다.
   대상: 대학 후보 중 1학년이 아닌 선수(20세+)와 얼리 엔트리 철회 뒤 복귀한 선수. 2027 실존 유망주(이미 실제 학교)는 빼고.
   옮길 확률: 상급생 30%·복귀 선수 20%(설계 추정, 실제 D1 선수의 약 1/3이 포털에 들어감), 약한 학교의 좋은 선수일수록 +20%p까지.
   목적지: 13개 컨퍼런스 전체에서 좋은 선수일수록 강한 프로그램 쪽(전 학교 제외). 해시라 주 난수 불변. 저장: p.cl·p.clY·p.clFrom */
function clPortal(cls, quiet) {
  if (!G || !cls || !cls.length || typeof pstKind !== 'function') return []; const { T } = clTeams(), Y = cls[0].draftYear, s = clSalt(), mv = [];
  for (const p of cls) { if (pstKind(p) !== '대학' || p.pros || (p.cl != null && p.clY === Y)) continue; const back = !!p.eeBack; if (!back && p.age < 20) continue;
    const prev = back && p.clPrev != null ? p.clPrev : clPick(p, 'tm0'), q = clamp((p.ovr - 55) / 12, 0, 1.5), weak = clamp((14 - T[prev].base) / 20, 0, 1);
    const pr = (back ? .2 : .3) + .2 * weak * Math.min(1, q); delete p.clPrev;
    if (hrand(s, 'portal', Y, p.id) >= pr) { p.cl = prev; p.clY = Y; delete p.clFrom; continue; }
    const to = clPick(p, 'tm1', T.map(t => t.i).filter(i => i !== prev)); p.cl = to; p.clY = Y; p.clFrom = T[prev].n; mv.push(p); }
  if (mv.length && !quiet) { const top = mv.slice().sort((a, b) => (b.board || 0) - (a.board || 0)).slice(0, 3);
    say(`🏫 4월 이적 포털 정리: 다음 드래프트 후보 ${mv.length}명이 학교를 옮겼습니다 · ${top.map(p => `${p.name}(${p.clFrom} → ${clName(p.cl)})`).join(', ')}`, 'news'); }
  return mv;
}
/* 스카우트 직관: 후보의 다음 경기(이동 2일 뒤~8일 안, 정규시즌)를 골라 그 경기에 뛴 양 팀 후보를 모두 본다. 해외는 해외 리그 경기 */
function scoutGame(p) {
  if (!G || G.phase !== 'reg' || !G.S || !p) return null; const day = G.S.day, k = typeof pstKind === 'function' ? pstKind(p) : '';
  if (k === '대학') { const X = clCtx(p), C = X && X.C, t = clTeamOf(p); if (!C || t < 0) return null;
    const g = (C.byT.get(t) || []).find(x => x.d >= day + 2 && x.d <= day + 8); if (!g) return null;
    const ids = [g.a, g.b].flatMap(u => typeof u === 'string' ? [] : C.pros[u]).filter(x => (clGames(x) || []).some(e => e.g === g)).map(x => x.id);
    return { due: (G.clock || 0) + (g.d - day) + 1, ids, gk: 'cl', gid: g.id, gd: g.d, txt: `${clDateTxt(g.d, G.year)} ${clName(g.a)} 대 ${clName(g.b)}` }; }
  if (k === '해외' && typeof olGames === 'function') { const pc = olClubOf(p); if (!pc) return null; const now = olToday(), cal = d => 19 + Math.round(d * 173 / 81);
    const comps = olComps(pc[0], pc[1]); let best = null;
    for (const [kk] of comps) { const S = olSeason(kk), ci = S.cl.indexOf(pc[1]); if (ci < 0) continue; for (const g of S.byC[ci]) if (g.d >= now + 4 && g.d <= now + 17 && (!best || g.d < best.g.d)) best = { k: kk, g, S }; }
    if (!best) return null; let d2 = day; while (cal(d2) < best.g.d && d2 < 90) d2++;
    const ids = (G.scout || []).filter(x => { const q = olClubOf(x); return q && olComps(q[0], q[1]).some(([k2, c2]) => k2 === best.k && (c2 === best.S.cl[best.g.a] || c2 === best.S.cl[best.g.b])) && (olGames(x) || []).some(e => e.g === best.g); }).map(x => x.id);
    return { due: (G.clock || 0) + (d2 - day) + 1, ids, gk: best.k, gid: best.g.id, gd: best.g.d, txt: `${olDate(best.g.d, G.year)} ${OL_L[best.k][0]} ${best.S.cl[best.g.a]} 대 ${best.S.cl[best.g.b]}` }; }
  return null;
}
/* 직관한 경기의 그 선수 기록 한 줄 */
function scoutGameLine(x, gm) {
  const L = gm.gk === 'cl' ? clGames(x) : typeof olGames === 'function' ? olGames(x) : null, e = (L || []).find(e => e.g.id === gm.gid && e.d === gm.gd && (gm.gk === 'cl' || e.k === gm.gk));
  return e ? `${e.min}분 ${e.pts}점 ${e.reb}리바운드 ${e.ast}어시스트` : '';
}
const clBlock = d => clamp(Math.floor((d - 7) / 70 * 6 + 1e-9) + 1, 1, 6);
const clName = t => t == null ? '' : typeof t === 'string' ? t : clTeams().T[t].n;
/* 한 시즌 전체(정규·컨퍼런스 토너먼트·NCAA 토너먼트)를 한 번에 계산해 메모리에 둔다(저장 안 함, 같은 리그·시즌·후보면 언제나 같은 결과) */
function clSeason(Y, cls) {
  if (!G) return null; if (Y == null) { Y = G.year; cls = G.scout; } if (!cls || !cls.length) return null;
  /* 얼리 엔트리 철회로 클래스에서 빠진 선수(G.eeRet)도 그 시즌 대학 선수 → 철회 전후·저장 후 다시 지어도 같은 시즌 */
  const ret = (G.eeRet || []).filter(p => p.draftYear === cls[0].draftYear && !cls.includes(p)); if (ret.length) cls = cls.concat(ret);
  const k = clSalt() + '|' + Y + '|' + cls[0].draftYear + '|' + cls.length;
  if (CLS && CLS.k === k) return CLS; if (CLP && CLP.k === k) return CLP; const { T, by } = clTeams(), s = clSalt(), n = T.length;
  const yr = T.map(t => 4 * nrmH('cly', s, Y, t.i)), pros = T.map(() => []);
  for (const p of cls) { const t = clTeamOf(p); if (t >= 0) pros[t].push(p); }
  const sdz = PST_SD['대학'] * Math.sqrt(6), bon = (p, b) => .12 * Math.max(0, p.ovr - 55) + .04 * pstN(p, 'blk', b) * sdz;   /* 프로그램 기본값이 이미 평소 선수층을 담고 있어 후보 기여는 작게(1순위급 +2점 안팎) */
  const rate = (t, d) => typeof t === 'string' ? LOWR[t] : T[t].base + yr[t] + pros[t].reduce((a, p) => a + bon(p, clBlock(d)), 0);
  const LOWR = {}, G_ = [], add = (d, a, b, home, kd, rd) => {   /* home: 1 = a 홈, 0 = 중립 · NCAA 토너먼트는 중립 코트·긴 휴식이라 흔들림이 조금 작다(실제 1-16번 이변 약 1.5%) */
    const gid = G_.length, m = (rate(a, d) - rate(b, d)) * .68 + (home ? 3.2 : 0) + (kd === 'ncaa' ? 10.5 : 12) * nrmH('clg', s, Y, gid), tot = 144 + 9 * nrmH('cls', s, Y, gid);
    let sa = Math.round((tot + m) / 2), sb = Math.round((tot - m) / 2); if (sa === sb) { const ot = 5 + Math.round(4 * hrand(s, Y, 'ot', gid)); if (m >= 0) { sa += ot; sb += ot - 2; } else { sb += ot; sa += ot - 2; } }
    const g = { id: gid, d, a, b, sa, sb, h: home, k: kd, rd }; G_.push(g); return g; };
  const lowName = (key) => { const L = CL_LOW[Math.floor(hrand(s, Y, 'bn', key) * CL_LOW.length)], nm = L[2][Math.floor(hrand(s, Y, 'bm', key) * L[2].length)]; if (LOWR[nm] == null) LOWR[nm] = L[1] - 15 + 4 * nrmH('clbr', s, Y, nm); return nm; };
  /* 비컨퍼런스 12라운드: 약 1/3은 약체 홈경기, 나머지는 무작위 짝(강한 프로그램이 홈을 더 많이) */
  for (let r = 0; r < 12; r++) { const d = clRoundDay(r), ord = T.map(t => t.i).sort((x, y) => hrand(s, Y, 'nc', r, x) - hrand(s, Y, 'nc', r, y)), left = [];
    for (const t of ord) { if (hrand(s, Y, 'buy', r, t) < .33 + (T[t].pw ? .08 : 0)) add(d, t, lowName(r + ':' + t), 1, 'nc'); else left.push(t); }
    for (let j = 0; j + 1 < left.length; j += 2) { const a = left[j], b = left[j + 1], ha = hrand(s, Y, 'hm', r, a) < (T[a].base >= T[b].base ? .7 : .3); add(d, ha ? a : b, ha ? b : a, 1, 'nc'); }
    if (left.length % 2) add(d, left[left.length - 1], lowName('x' + r), 1, 'nc'); }
  /* 컨퍼런스 19라운드: 원형 리그(홀수면 쉬는 팀), 두 바퀴째는 홈 바꿈 */
  for (const [cf] of CL_CF) { const m = by[cf].slice(), M = m.length % 2 ? m.concat([-1]) : m, N = M.length, nR = N - 1;
    for (let c = 0; c < 19; c++) { const rr = c % nR, cyc = Math.floor(c / nR), d = clRoundDay(12 + c), rot = [M[0]].concat(M.slice(1).map((_, j) => M[1 + ((j + rr) % nR)]));
      for (let j = 0; j < N / 2; j++) { const a = rot[j], b = rot[N - 1 - j]; if (a < 0 || b < 0) continue; const flip = (j + rr + cyc) % 2; add(d, flip ? b : a, flip ? a : b, 1, 'cf'); } } }
  /* 순위표(경기일 d까지) */
  const stand = (d) => { const W = new Array(n).fill(0), L = new Array(n).fill(0), CW = new Array(n).fill(0), CL = new Array(n).fill(0);
    for (const g of G_) { if (g.d > d) continue; const aw = g.sa > g.sb; for (const [t, w] of [[g.a, aw], [g.b, !aw]]) { if (typeof t === 'string') continue; if (w) W[t]++; else L[t]++; if (g.k === 'cf') { if (w) CW[t]++; else CL[t]++; } } }
    return { W, L, CW, CL }; };
  /* NET 비슷한 전력 평가(점수 차 ±20 제한, 홈 보정, 상대 전력 반복 계산) */
  const srs = (d) => { const r = new Array(n).fill(0), sum = new Array(n).fill(0), cnt = new Array(n).fill(0), gs = G_.filter(g => g.d <= d); if (!gs.length) return r;
    for (let it = 0; it < 25; it++) { sum.fill(0); cnt.fill(0);
      for (const g of gs) { const mg = clamp(g.sa - g.sb, -20, 20) - (g.h ? 3.2 : 0), ra = typeof g.a === 'string' ? LOWR[g.a] * .68 : r[g.a], rb = typeof g.b === 'string' ? LOWR[g.b] * .68 : r[g.b];
        if (typeof g.a !== 'string') { sum[g.a] += mg + rb; cnt[g.a]++; } if (typeof g.b !== 'string') { sum[g.b] += -mg + ra; cnt[g.b]++; } }
      for (let t = 0; t < n; t++) r[t] = cnt[t] ? sum[t] / cnt[t] : 0; const mu = r.reduce((a, b) => a + b, 0) / n; for (let t = 0; t < n; t++) r[t] -= mu - 3; }
    return r; };
  /* 컨퍼런스 토너먼트: 컨퍼런스 승률 상위 8팀, 중립 단판 */
  const st63 = stand(63), tieK = t => st63.CW[t] - st63.CL[t] + (st63.W[t] - st63.L[t]) * .01 + hrand(s, Y, 'tb', t) * .001, champs = {};
  for (const [cf] of CL_CF) { const sd = by[cf].slice().sort((x, y) => tieK(y) - tieK(x)).slice(0, 8);
    const qf = [[0, 7], [3, 4], [1, 6], [2, 5]].map(([x, y]) => { const g = add(CL_DAY.ct[0], sd[x], sd[y], 0, 'ct', cf + ' 8강'); return g.sa > g.sb ? g.a : g.b; });
    const sf = [[0, 1], [2, 3]].map(([x, y]) => { const g = add(CL_DAY.ct[1], qf[x], qf[y], 0, 'ct', cf + ' 4강'); return g.sa > g.sb ? g.a : g.b; });
    const f = add(CL_DAY.ct[2], sf[0], sf[1], 0, 'ct', cf + ' 결승'); champs[cf] = f.sa > f.sb ? f.a : f.b; }
  /* 셀렉션: 자동 32(우리 13 + 소규모 19) + 추천 44 = 76 */
  const net = srs(67), str = t => typeof t === 'string' ? LOWR[t] * .68 : net[t], low = CL_LOW.map(([cf, mu, pool]) => { const nm = pool[Math.floor(hrand(s, Y, 'lc', cf) * pool.length)]; LOWR[nm] = mu + 7 + 3 * nrmH('cllr', s, Y, cf); return nm; });
  const auto = Object.values(champs).concat(low), aSet = new Set(auto), atl = T.map(t => t.i).filter(t => !aSet.has(t)).sort((x, y) => net[y] - net[x]).slice(0, 44);
  const autoS = auto.slice().sort((x, y) => str(y) - str(x)), orA = autoS.slice(-12), orL = atl.slice(-12), dir = autoS.slice(0, -12).concat(atl.slice(0, -12)).sort((x, y) => str(y) - str(x));
  const slots = CL_REG.map(() => ({})), place = (line, list) => list.forEach((t, j) => { slots[line % 2 ? j : 3 - j][line] = t; });   // S자 배치
  for (let l = 1; l <= 10; l++) place(l, dir.slice((l - 1) * 4, l * 4));
  const ors = []; const orPair = (L) => { const r = []; for (let j = 0; j < 12; j += 2) r.push([L[j], L[j + 1]]); return r; };
  const pA = orPair(orA), pL = orPair(orL);   /* 강한 쌍 → 15번, 약한 쌍 → 16번 · 강한 쌍 → 11번, 나머지 → 12번 */
  const mkOR = (pr) => { const g = add(CL_DAY.or, pr[0], pr[1], 0, 'ncaa', 'or'); ors.push(g); return { or: g }; };
  const l11 = [dir[40], dir[41], mkOR(pL[0]), mkOR(pL[1])], l12 = pL.slice(2).map(mkOR), l15 = [dir[50], dir[51], mkOR(pA[0]), mkOR(pA[1])], l16 = pA.slice(2).map(mkOR);
  place(11, l11); place(12, l12); place(13, dir.slice(42, 46)); place(14, dir.slice(46, 50)); place(15, l15); place(16, l16);
  const res = x => x && x.or ? (x.or.sa > x.or.sb ? x.or.a : x.or.b) : x, winner = g => g.sa > g.sb ? g.a : g.b;
  const seedOf = new Map(); slots.forEach((S, ri) => { for (const l in S) { const v = S[l]; if (v && v.or) { seedOf.set(v.or.a, [ri, +l]); seedOf.set(v.or.b, [ri, +l]); } else seedOf.set(v, [ri, +l]); } });
  const rounds = { or: ors, r64: [], r32: [], s16: [], e8: [], ff: [], f: [] }, regW = [];
  slots.forEach((S, ri) => { let cur = CL_R64.map(([x, y]) => { const g = add(CL_DAY.r64, res(S[x]), res(S[y]), 0, 'ncaa', 'r64'); g.reg = ri; rounds.r64.push(g); return winner(g); });
    for (const rd of ['r32', 's16', 'e8']) { const nx = []; for (let j = 0; j < cur.length; j += 2) { const g = add(CL_DAY[rd], cur[j], cur[j + 1], 0, 'ncaa', rd); g.reg = ri; rounds[rd].push(g); nx.push(winner(g)); } cur = nx; }
    regW.push(cur[0]); });
  const f1 = add(CL_DAY.ff, regW[0], regW[1], 0, 'ncaa', 'ff'), f2 = add(CL_DAY.ff, regW[2], regW[3], 0, 'ncaa', 'ff'); rounds.ff.push(f1, f2);
  const fin = add(CL_DAY.f, winner(f1), winner(f2), 0, 'ncaa', 'f'); rounds.f.push(fin);
  const byT = new Map(); for (const g of G_) for (const t of [g.a, g.b]) { if (!byT.has(t)) byT.set(t, []); byT.get(t).push(g); }
  for (const v of byT.values()) v.sort((x, y) => x.d - y.d || x.id - y.id);
  const exp = T.map(t => T[t.i].base + yr[t.i] + pros[t.i].reduce((a, p) => a + .12 * Math.max(0, p.ovr - 55), 0));
  const C = { k, Y, G: G_, byT, pros, champs, auto, atl, slots, seedOf, rounds, champ: winner(fin), fin, stand, srs, exp, net, LOWR, memo: {} };
  if (Y === G.year) CLS = C; else CLP = C; return C;
}
/* 지금 날짜(경기일). 시즌 전 -1, 플레이오프·드래프트 이후 99(시즌 끝) */
function clDay() { if (!G) return -1; if (G.phase === 'reg' && G.S) return G.S.day; if (G.phase === 'po' || G.phase === 'draft') return 99; return -1; }
/* AP 랭킹 비슷한 투표 순위(경기일 d 기준): 시즌 초엔 프리시즌 기대치, 경기가 쌓일수록 전력 평가와 승률 */
function clPoll(d, C = clCur()) {
   if (!C) return []; const key = 'poll' + Math.min(d, 68); if (C.memo[key]) return C.memo[key];
  const { T } = clTeams(), dd = Math.min(d, 67), st = C.stand(dd), r = C.srs(dd);
  const sc = T.map(t => { const gp = st.W[t.i] + st.L[t.i], w = Math.min(1, gp / 14), wp = gp ? st.W[t.i] / gp : .5; return { t: t.i, v: w * (r[t.i] + 16 * (wp - .5)) + (1 - w) * C.exp[t.i] * .68 }; });
  return (C.memo[key] = sc.sort((a, b) => b.v - a.v).slice(0, 25).map(x => x.t));
}
function clRec(t, d, C = clCur()) { if (!C || typeof t === 'string') return null; const st = C.stand(d); return { w: st.W[t], l: st.L[t], cw: st.CW[t], cl: st.CL[t] }; }
/* 후보의 경기별 기록(출전한 경기만, 경기일 순). 박스는 pstat.js 시즌 공식에 그 구간의 경기력과 경기마다의 흔들림을 더한 것 */
/* 후보가 뛴 시즌: 이번 시즌 후보는 지금 시즌, 막 지명된 지난 시즌 후보(드래프트·오프시즌)는 지난 시즌 전체 */
function clCtx(p) { if (!G || !p) return null; if (G.scout && p.draftYear === G.year && G.scout.includes(p)) { const C = clSeason(); return C ? { C, d: clDay() } : null; }
  const D = G.draft && G.draft.cls; if (D && D.length && D.includes(p) && G.year - p.draftYear <= 1) { const C = clSeason(p.draftYear, D); return C ? { C, d: 99 } : null; }   /* 드래프트 중·직후: 끝난 시즌 */
  if ((G.eeRet || []).includes(p)) { const C = G.scout && G.scout.length && G.scout[0].draftYear === p.draftYear ? clSeason() : D && D.length && D[0].draftYear === p.draftYear ? clSeason(p.draftYear, D) : null; return C ? { C, d: G.scout ? clDay() : 99 } : null; } return null; }
/* 화면용: 지금 시즌(진행 중) 또는 드래프트 뒤 끝난 시즌 */
const clCur = () => { const V = clView(); return V && V.C; };   /* 순위·시드·결과 표시용 시즌(진행 중 또는 드래프트 뒤 끝난 시즌) */
function clView() { if (!G) return null; if (G.scout && G.scout.length) { const C = clSeason(); return C ? { C, d: clDay(), Y: G.year, cls: G.scout } : null; }
  const D = G.draft && G.draft.cls; if (D && D.length && G.year - D[0].draftYear <= 1) { const C = clSeason(D[0].draftYear, D); return C ? { C, d: 99, Y: D[0].draftYear, cls: D.filter(p => !p.drafted || p.draftYear === D[0].draftYear) } : null; } return null; }
function clGames(p) {
  const X = clCtx(p), C = X && X.C, t = clTeamOf(p); if (!C || t < 0 || !C.pros[t].includes(p)) return null; const mk = 'g' + p.id + ':' + (p.eeBack ? p.draftYear : ''); if (C.memo[mk]) return C.memo[mk];
  const gs = C.byT.get(t) || [], sdz = PST_SD['대학'] * Math.sqrt(6), out = [], key = p.eeBack ? p.id + 'r' + p.draftYear : p.id, s = clSalt();
  for (const g of gs) { if (hrand(s, 'dnp', key, g.id) < .05) continue; const b = clBlock(g.d), z = p.ovr + pstN(p, 'blk', b) * sdz, B = pstCalc(p, z, '대학', 6), gn = q => nrmH('clb', s, key, g.id, q);
    const mpg = clamp(B.mpg + 4 * gn('m'), 6, 40), f = mpg / Math.max(1, B.mpg), home = g.a === t, my = home ? g.sa : g.sb, op = home ? g.sb : g.sa;
    out.push({ d: g.d, g, opp: home ? g.b : g.a, at: g.h ? (home ? '홈' : '원정') : '중립', w: my > op, sc: `${my}-${op}`, min: Math.round(mpg), pts: Math.max(0, Math.round(B.pts * f + 5 * gn('p'))), reb: Math.max(0, Math.round(B.reb * f + 2.3 * gn('r'))), ast: Math.max(0, Math.round(B.ast * f + 1.6 * gn('a'))), stl: Math.max(0, Math.round(B.stl * f + .8 * gn('s'))), blk: Math.max(0, Math.round(B.blk * f + .7 * gn('b'))) }); }
  return (C.memo[mk] = out);
}
const clSeedTxt = (t, C = clCur()) => { const v = C && C.seedOf.get(t); return v ? `${CL_REG[v[0]]} ${v[1]}번 시드` : ''; };
/* 팀이 NCAA 토너먼트에서 간 곳(경기일 d까지) */
function clFate(t, d, C = clCur()) { if (!C || d < CL_DAY.sel) return ''; if (!C.seedOf.has(t)) return 'NCAA 토너먼트 탈락(선발 안 됨)';
  const gs = (C.byT.get(t) || []).filter(g => g.k === 'ncaa' && g.d <= d), last = gs[gs.length - 1]; if (!last) return clSeedTxt(t, C) + ' · 토너먼트 진출';
  const won = (last.a === t) === (last.sa > last.sb); if (won && last.rd === 'f') return '🏆 NCAA 우승';
  return won ? `${CL_RD[last.rd]} 통과 진행 중` : `${CL_RD[last.rd]} 탈락`; }
/* 소식: 날짜가 지날 때 한 번씩(G.clD = {y, d}) */
function clTick() {
  if (!G || !G.scout || !G.scout.length) return; const d = clDay(); if (d < 0) return; if (!G.clD || G.clD.y !== G.year) G.clD = { y: G.year, d: 6 };
  const from = G.clD.d + 1, to = Math.min(d, 78); if (to < from) return; G.clD.d = to; const C = clSeason(); if (!C) return;
  for (let x = from; x <= to; x++) clNews(C, x);
}
function clNews(C, x) {
  const sl = seasonLabel(), top = (G.scout || []).slice().sort((a, b) => b.board - a.board), tn = t => clName(t);
  if (x === 7) { const P = clPoll(7); say(`🏀 ${sl} 대학 농구 개막 · AP 프리시즌 1위 ${tn(P[0])}, 2위 ${tn(P[1])}, 3위 ${tn(P[2])}`, 'news'); }
  if (x > 7 && x <= 63 && (x - 7) % 3 === 0) { const a = clPoll(x - 3)[0], b = clPoll(x)[0]; if (a !== b) { const r = clRec(b, x); say(`📊 AP 랭킹 새 1위: ${tn(b)} (${r.w}승 ${r.l}패)`, 'news'); } }
  if (x <= 78 && (!G.clD.hot || x - G.clD.hot >= 4)) { let best = null; for (const p of top.slice(0, 20)) { const L = clGames(p); if (!L) continue; for (const e of L) if (e.d === x && e.pts >= 32 && (!best || e.pts > best.e.pts)) best = { p, e }; }   /* 빅보드 20위 안의 32점 이상, 많아야 일주일 남짓에 한 번 */
    if (best) { G.clD.hot = x; say(`🔥 ${best.p.name}(${tn(clTeamOf(best.p))}) ${best.e.pts}점 ${best.e.reb}리바운드 · ${tn(best.e.opp)}전 ${best.e.w ? '승리' : '패배'} ${best.e.sc}`, 'news'); } }
  if (x === CL_DAY.ct[2]) say(`🏆 컨퍼런스 토너먼트 우승: ${CL_CF.filter(c => c[1]).map(c => `${c[0]} ${tn(C.champs[c[0]])}`).join(' · ')}`, 'news');
  if (x === CL_DAY.sel) { const ones = C.slots.map(S => S[1]), inF = top.slice(0, 14).filter(p => { const t = clTeamOf(p); return t >= 0 && C.seedOf.has(t); }).length;
    say(`📋 셀렉션 선데이: NCAA 토너먼트 76팀 대진 발표 · 1번 시드 ${ones.map(tn).join(', ')} · 빅보드 상위 14명 중 ${inF}명 출전`, 'news'); }
  if (x === CL_DAY.r64 || x === CL_DAY.r32) { const up = C.G.filter(g => g.d === x && g.k === 'ncaa').map(g => { const w = g.sa > g.sb ? g.a : g.b, l = g.sa > g.sb ? g.b : g.a, sw = C.seedOf.get(w)[1], sl2 = C.seedOf.get(l)[1]; return { w, l, sw, sl2, g }; }).filter(u => u.sw - u.sl2 >= 5);
    if (up.length) say(`😱 NCAA ${x === CL_DAY.r64 ? '64강' : '32강'} 이변: ${up.slice(0, 3).map(u => `${u.sw}번 시드 ${tn(u.w)}가 ${u.sl2}번 시드 ${tn(u.l)}를 ${Math.max(u.g.sa, u.g.sb)}-${Math.min(u.g.sa, u.g.sb)}로`).join(' · ')}`, 'news'); }
  if (x === CL_DAY.e8) say(`🏟️ NCAA 파이널 포 확정: ${C.rounds.ff.flatMap(g => [g.a, g.b]).map(t => `${tn(t)}(${C.seedOf.get(t)[1]}번)`).join(' · ')}`, 'news');
  if (x === CL_DAY.f) { const g = C.fin, w = C.champ, l = g.sa > g.sb ? g.b : g.a, mvp = top.filter(p => clTeamOf(p) === w).map(p => ({ p, s: (clGames(p) || []).filter(e => e.d >= CL_DAY.ff).reduce((a, e) => a + e.pts, 0) })).sort((a, b) => b.s - a.s)[0];
    say(`🏆 ${sl} NCAA 우승: ${tn(w)} (결승 ${Math.max(g.sa, g.sb)}-${Math.min(g.sa, g.sb)} ${tn(l)})${mvp && mvp.s ? ` · 파이널 포 2경기 ${mvp.p.name} ${mvp.s}점` : ''}`, 'news');
    G.clHist = (G.clHist || []).filter(h => h.y !== G.year).concat([{ y: G.year, ch: tn(w), ru: tn(l), sc: `${Math.max(g.sa, g.sb)}-${Math.min(g.sa, g.sb)}` }]).slice(-30); }
}
