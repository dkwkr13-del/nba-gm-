'use strict';
/* 해외 리그 (유로리그 + 국내 리그 8개). college.js 다음, stash.js보다 먼저 로드되어도 된다(함수는 부를 때 찾는다). 주 난수 미사용(리그 시드 해시).
   저장 필드: G.olD(소식 진행일)·G.olHist(역대 우승)만. 시즌 결과·경기 기록은 언제나 같은 값으로 다시 계산된다.
   - 리그(2025-26 실제 소속 기준, 2026-27도 같다고 둠): 유로리그 20 · 스페인 ACB 18 · 프랑스 LNB 16 · 독일 BBL 18 · 이탈리아 LBA 16 · 아드리아틱 ABA 16 · 호주 NBL 10 · 일본 B리그 프리미어 26(2026-27 신설 최상위) · 중국 CBA 20.
     유로리그 구단은 국내 리그도 함께 뛴다(올림피아코스·파나티나이코스·페네르바체 등 그리스·튀르키예·리투아니아·이스라엘 구단은 국내 리그를 따로 돌리지 않음).
   - 형식(실제 경기 수): 유로리그 38라운드 → 7~10위 플레이인 → 8강 5전 3선승 → 파이널 포(5월 말). ACB 34·LNB 30·BBL 34·LBA 30·ABA 30경기 → 상위 8팀 플레이오프(3·5·5전).
     NBL 33경기(9월~2월) → 상위 4팀 3전·결승 5전(3월). B리그 60경기 → 챔피언십 상위 8팀(3·3·3전, 5월). CBA 42경기 → 상위 8팀(5·5·7전, 4월).
   - 구단 전력(리그 안 상대값, 최근 성적 수준·설계 추정) + 해마다 흔들림(표준편차 3). 경기 = 전력 차 + 홈 3점 + 표준편차 11.5점(프로 경기).
     선수 한 명이 구단 성적을 바꾸지는 않는다고 둔다(해외 유망주·스태시 선수는 대개 로테이션 자원) → 팀 결과는 리그 시드와 시즌만으로 정해진다.
   - 선수 기록: 드래프트 해외 후보는 pstat.js 시즌 공식(실력 신호는 그대로 → 스카우트·모의 드래프트 불변)에 경기마다의 흔들림.
     스태시 선수는 오프시즌 스태시 보고(stash.js stashProj: 성장·부상·득점·역할)와 같은 값이 시즌 평균이 되도록 경기별로 나눈다 → 데뷔 선언·AI 합류 빈도 불변. */
const OL_L = {   // 키: [이름, 경기 수, 정규 시작·끝(10월 1일부터 날짜), 플레이오프 팀 수, 시리즈 길이들, 평균 득점, {구단: 전력}, 기본 전력]
  EL: ['유로리그', 38, 1, 196, 8, [5], 82, { 'Real Madrid': 8, Panathinaikos: 8, Olympiacos: 9, 'Fenerbahçe': 8, 'AS Monaco': 6, Barcelona: 5, 'Žalgiris': 4, 'Anadolu Efes': 3, 'Crvena Zvezda': 4, 'Hapoel Tel Aviv': 4, 'Valencia Basket': 4, 'Dubai Basketball': 2, Partizan: 1, 'Bayern Munich': 1, 'Olimpia Milano': 2, 'Maccabi Tel Aviv': 0, 'Virtus Bologna': 0, Baskonia: 0, 'Paris Basketball': 2, ASVEL: -3 }, 0],
  ACB: ['스페인 ACB', 34, 0, 230, 8, [3, 5, 5], 83, { 'Real Madrid': 10, Barcelona: 7, 'Valencia Basket': 7, Unicaja: 6, Baskonia: 4, 'La Laguna Tenerife': 5, 'UCAM Murcia': 3, 'Gran Canaria': 2, 'Joventut Badalona': 1, 'Bàsquet Girona': -2, 'Bilbao Basket': -1, 'Río Breogán': -2, 'Casademont Zaragoza': -2, 'MoraBanc Andorra': -3, 'Coviran Granada': -4, 'Hiopos Lleida': -3, 'Leyma Coruña': -4, 'San Pablo Burgos': -4 }, -2],
  LNB: ['프랑스 LNB', 30, 0, 232, 8, [3, 5, 5], 82, { 'AS Monaco': 10, 'Paris Basketball': 8, ASVEL: 5, 'JL Bourg': 4, 'Nanterre 92': 1, Dijon: 1, 'Le Mans': 1, Cholet: 0, 'Saint-Quentin': 1, Strasbourg: -2, 'Gravelines-Dunkerque': -2, Limoges: -2, 'Le Portel': -3, Chalon: -3, Nancy: -3, Boulazac: -4 }, -2],
  BBL: ['독일 BBL', 34, 0, 222, 8, [5, 5, 5], 85, { 'Bayern Munich': 9, 'ratiopharm Ulm': 4, 'Alba Berlin': 3, 'Würzburg Baskets': 3, 'Niners Chemnitz': 3, 'Telekom Baskets Bonn': 2, Heidelberg: 1, 'Bamberg Baskets': -1, 'Veolia Towers Hamburg': -1, 'EWE Baskets Oldenburg': -1, 'Rostock Seawolves': -1, 'MHP Riesen Ludwigsburg': -2, 'Skyliners Frankfurt': -3, 'Mitteldeutscher BC': -3, 'Löwen Braunschweig': -3, 'BG Göttingen': -4, 'Science City Jena': -4, 'Medi Bayreuth': -5 }, -2],
  LBA: ['이탈리아 LBA', 30, 0, 221, 8, [5, 5, 5], 82, { 'Olimpia Milano': 8, 'Virtus Bologna': 7, Trento: 4, Brescia: 4, Venezia: 3, Tortona: 2, Trieste: 1, Reggiana: 1, Sassari: -1, Napoli: -2, Varese: -2, Treviso: -2, Cremona: -3, Trapani: 0, 'Cantù': -3, Udine: -3 }, -2],
  ABA: ['아드리아틱 ABA', 30, 0, 180, 8, [3, 3, 5], 82, { Partizan: 7, 'Crvena Zvezda': 7, 'Dubai Basketball': 6, 'Budućnost': 4, 'Cedevita Olimpija': 2, FMP: 1, Igokea: 1, 'Mega Superbet': 0, 'SC Derby': -1, 'Spartak Subotica': -2, Krka: -3, Zadar: -2, Split: -3, Borac: -3, Ilirija: -4, Bosna: -4 }, -2],
  NBL: ['호주 NBL', 33, -13, 140, 4, [3, 5], 90, { 'Melbourne United': 4, 'Illawarra Hawks': 3, 'Perth Wildcats': 3, 'Sydney Kings': 2, 'SE Melbourne Phoenix': 2, 'Tasmania JackJumpers': 1, 'Adelaide 36ers': 1, 'NZ Breakers': 0, 'Brisbane Bullets': -2, 'Cairns Taipans': -2 }, 0],
  BJ: ['일본 B리그', 60, 2, 210, 8, [3, 3, 3], 82, { 'Utsunomiya Brex': 6, 'Ryukyu Golden Kings': 5, 'Alvark Tokyo': 5, 'Chiba Jets': 5, 'Nagoya Diamond Dolphins': 3, 'Shimane Susanoo Magic': 3, 'Hiroshima Dragonflies': 3, 'Sunrockers Shibuya': 2, 'Seahorses Mikawa': 2, 'Kawasaki Brave Thunders': 0, 'Yokohama B-Corsairs': 0, 'Gunma Crane Thunders': 1, 'Osaka Evessa': -1, 'Levanga Hokkaido': -2, 'Sendai 89ers': -1, 'Kyoto Hannaryz': -2, 'Akita Northern Happinets': -2, 'SAN-EN NeoPhoenix': 0, 'Ibaraki Robots': -3, 'Shiga Lakes': -3, 'Koshigaya Alphas': -2, 'Altiri Chiba': -3, 'Fighting Eagles Nagoya': -1, 'Toyama Grouses': -3, 'Nagasaki Velca': 0, 'Saga Ballooners': -1 }, -1],
  CBA: ['중국 CBA', 42, 14, 170, 8, [5, 5, 7], 100, { 'Liaoning Flying Leopards': 6, 'Guangdong Southern Tigers': 5, 'Zhejiang Lions': 4, 'Beijing Ducks': 4, 'Zhejiang Golden Bulls': 3, 'Xinjiang Flying Tigers': 3, 'Shanghai Sharks': 3, 'Shenzhen Leopards': 2, 'Shanxi Loongs': 2, 'Shandong Hi-Speed': 1, 'Beijing Royal Fighters': 0, 'Qingdao Eagles': 0, 'Jilin Northeast Tigers': -2, 'Guangzhou Loong Lions': -2, 'Tianjin Pioneers': -3, 'Fujian Sturgeons': -3, 'Jiangsu Dragons': -4, 'Sichuan Blue Whales': -4, 'Nanjing Monkey Kings': -2, 'Ningbo Rockets': -4 }, -2]
};
const OL_DOM = { EL: null, ACB: 'ACB', LNB: 'LNB', BBL: 'BBL', LBA: 'LBA', ABA: 'ABA', NBL: 'NBL', BJ: 'BJ', CBA: 'CBA' };
const OL_ALIAS = { 'SE Melbourne': 'SE Melbourne Phoenix' };
const OL_BYLG = { '스페인 ACB': 'ACB', '프랑스 LNB': 'LNB', '독일 BBL': 'BBL', '아드리아틱 ABA': 'ABA', '이탈리아 LBA': 'LBA', '유로리그': 'EL', '호주 NBL(넥스트 스타)': 'NBL', '일본 B리그': 'BJ', '중국 CBA': 'CBA' };
const OL_PO = { 4: [[0, 3], [1, 2]], 8: [[0, 7], [3, 4], [1, 6], [2, 5]] };
/* 10월 1일(시즌 시작 해)부터 지난 날. 시즌 밖(오프시즌·프리시즌)은 -100 */
function olToday() {
  if (!G || !['reg', 'po', 'draft'].includes(G.phase)) return -100; const [y, m, d] = dateParts(), y0 = 2026 + G.year; let n = 0, yy = y0, mm = 10, dd = 1;
  while (yy < y || (yy === y && mm < m)) { n += MO[mm - 1] + (mm === 2 && yy % 4 === 0 ? 1 : 0); mm++; if (mm > 12) { mm = 1; yy++; } } return n + d - dd;
}
const olDate = (c, Y) => { const [, m, d] = dtAdd(2026 + Y, 10, 1, c); return `${m}/${d}`; };
const olSalt = () => hsalt() + ':ol';
const olClubs = k => Object.keys(OL_L[k][7]);
const olRating = (k, c, Y) => { const L = OL_L[k], b = L[7][c] != null ? L[7][c] : L[8]; return b + 3 * nrmH('olr', olSalt(), Y, k, c); };
let OLS = {};
engCache('OLS', () => [Object.assign({}, OLS), OLS.memo && Object.assign({}, OLS.memo)], v => { OLS = v[0]; if (v[1]) OLS.memo = v[1]; else delete OLS.memo; });
/* 한 리그 한 시즌(정규 + 플레이오프)을 계산해 메모리에 둔다 */
function olSeason(k, Y = G.year) {
  const key = olSalt() + '|' + k + '|' + Y; if (OLS[k] && OLS[k].key === key) return OLS[k];
  const L = OL_L[k], [nm, NG, d0, d1, nPO, BO, avg] = L, cl = olClubs(k), n = cl.length, s = olSalt(), R = cl.map(c => olRating(k, c, Y)), games = [];
  const add = (d, a, b, home, rd) => { const id = games.length, m = R[a] - R[b] + (home ? 3 : 0) + 11.5 * nrmH('olg', s, Y, k, id), tot = 2 * avg + 10 * nrmH('olt', s, Y, k, id);
    let sa = Math.round((tot + m) / 2), sb = Math.round((tot - m) / 2); if (sa === sb) { if (m >= 0) sa += 3; else sb += 3; }
    const g = { id, d: Math.round(d), a, b, sa, sb, h: home, rd }; games.push(g); return g; };
  const M = n % 2 ? [...Array(n).keys(), -1] : [...Array(n).keys()], N = M.length, nR = N - 1;
  for (let r = 0; r < NG; r++) { const rr = r % nR, cyc = Math.floor(r / nR), d = d0 + r * (d1 - d0) / Math.max(1, NG - 1), rot = [M[0]].concat(M.slice(1).map((_, j) => M[1 + ((j + rr) % nR)]));
    for (let j = 0; j < N / 2; j++) { const a = rot[j], b = rot[N - 1 - j]; if (a < 0 || b < 0) continue; const fl = (j + rr + cyc) % 2; add(d, fl ? b : a, fl ? a : b, 1, 'reg'); } }
  const W = new Array(n).fill(0), Ls = new Array(n).fill(0), PD = new Array(n).fill(0); for (const g of games) { const aw = g.sa > g.sb; W[aw ? g.a : g.b]++; Ls[aw ? g.b : g.a]++; PD[g.a] += g.sa - g.sb; PD[g.b] += g.sb - g.sa; }
  const seed = [...Array(n).keys()].sort((x, y) => W[y] - W[x] || PD[y] - PD[x]);
  let day = d1 + 5; const series = (a, b, bo, rd) => { const need = Math.ceil(bo / 2), gs = []; let wa = 0, wb = 0, j = 0;   /* 높은 시드 a: 2-2-1(5전)·2-1(3전)·2-2-1-1-1(7전) 홈 */
    while (wa < need && wb < need) { const homeA = bo === 3 ? j !== 1 : bo === 5 ? [0, 1, 4].includes(j) : [0, 1, 4, 6].includes(j), g = homeA ? add(day + j * 2.5, a, b, 1, rd) : add(day + j * 2.5, b, a, 1, rd); gs.push(g); if ((g.sa > g.sb) === (g.a === a)) wa++; else wb++; j++; }
    return { a, b, wa, wb, w: wa > wb ? a : b, gs, end: day + (j - 1) * 2.5 }; };
  const PO = []; let cur;
  if (k === 'EL') {   /* 플레이인: 7v8 승자 7번 · 9v10 승자 vs 7v8 패자 → 8번 */
    day = d1 + 6; const p1 = add(day, seed[6], seed[7], 1, 'pi'), w78 = p1.sa > p1.sb ? p1.a : p1.b, l78 = w78 === p1.a ? p1.b : p1.a, p2 = add(day, seed[8], seed[9], 1, 'pi'), w910 = p2.sa > p2.sb ? p2.a : p2.b;
    const p3 = add(day + 2, l78, w910, 1, 'pi'), w8 = p3.sa > p3.sb ? p3.a : p3.b; PO.push({ rd: 'pi', S: [p1, p2, p3].map(g => ({ a: g.a, b: g.b, w: g.sa > g.sb ? g.a : g.b, gs: [g] })) });
    cur = seed.slice(0, 6).concat([w78, w8]); day = d1 + 13;
    const qf = OL_PO[8].map(([x, y]) => series(cur[x], cur[y], 5, 'qf')); PO.push({ rd: 'qf', S: qf }); day = 233;
    const sf = [[0, 1], [2, 3]].map(([x, y]) => { const A = qf[x].w, B = qf[y].w, g = add(day, A, B, 0, 'ff'); return { a: A, b: B, w: g.sa > g.sb ? g.a : g.b, gs: [g] }; });
    PO.push({ rd: 'sf', S: sf }); const fg = add(day + 2, sf[0].w, sf[1].w, 0, 'f'); PO.push({ rd: 'f', S: [{ a: fg.a, b: fg.b, w: fg.sa > fg.sb ? fg.a : fg.b, gs: [fg] }] });
  } else {
    cur = seed.slice(0, nPO); let pairs = OL_PO[nPO], ri = 0;
    while (cur.length > 1) { const bo = BO[Math.min(ri, BO.length - 1)], S = pairs.map(([x, y]) => series(cur[x], cur[y], bo, 'po' + ri)); PO.push({ rd: cur.length === 2 ? 'f' : cur.length === 4 ? 'sf' : 'qf', S });
      day = Math.max(...S.map(x => x.end)) + 3; cur = S.map(x => x.w); pairs = cur.length === 4 ? [[0, 1], [2, 3]] : [[0, 1]]; ri++; if (cur.length === 2) { const bo2 = BO[Math.min(ri, BO.length - 1)], F = series(cur[0], cur[1], bo2, 'f'); PO.push({ rd: 'f', S: [F] }); cur = [F.w]; } }
  }
  const champ = PO[PO.length - 1].S[0].w, byC = cl.map(() => []); for (const g of games) { byC[g.a].push(g); byC[g.b].push(g); } byC.forEach(v => v.sort((x, y) => x.d - y.d || x.id - y.id));
  return (OLS[k] = { key, k, Y, cl, R, games, byC, seed, W: W, L: Ls, PO, champ, end: Math.max(...games.map(g => g.d)), memo: {} });
}
/* 경기일 c까지의 순위(정규시즌만) */
function olStand(S, c) { const n = S.cl.length, W = new Array(n).fill(0), L = new Array(n).fill(0), PD = new Array(n).fill(0);
  for (const g of S.games) { if (g.rd !== 'reg' || g.d > c) continue; const aw = g.sa > g.sb; W[aw ? g.a : g.b]++; L[aw ? g.b : g.a]++; PD[g.a] += g.sa - g.sb; PD[g.b] += g.sb - g.sa; }
  return [...Array(n).keys()].sort((x, y) => W[y] - W[x] || PD[y] - PD[x]).map(i => ({ i, w: W[i], l: L[i] })); }
/* 선수 → [리그, 구단]. 실제 2027 유망주는 실제 구단, 생성 후보·스태시 선수는 지역·실력으로(좋을수록 강팀) */
function olClubOf(p) {
  if (!p) return null; const sh = p.stash && p.stashOf != null, kind = typeof pstKind === 'function' ? pstKind(p) : '';
  if (!sh && !(kind === '해외')) return null; if (p.olc && p.olc.y === (sh ? p.stash.y : p.draftYear)) return p.olc.v;
  const h = (...q) => hrand(olSalt(), 'pc', p.id, sh ? 's' + p.stash.y : p.draftYear, ...q); let k = null, c = null;
  if (p.pros && p.pros.col) { const nm = OL_ALIAS[p.pros.col] || p.pros.col; for (const kk of Object.keys(OL_L)) if (kk !== 'EL' && OL_L[kk][7][nm] != null) { k = kk; c = nm; break; } if (!k && OL_L.EL[7][nm] != null) { k = 'EL'; c = nm; } }
  if (!k) { const lg = !sh && typeof pstLeague === 'function' ? OL_BYLG[pstLeague(p)] : null;
    k = lg || (regOf(p) === '유럽' ? ['ACB', 'LNB', 'BBL', 'LBA', 'ABA', 'EL'][Math.floor(h('lg') * (p.ovr >= 64 ? 6 : 5))] : ['NBL', 'BJ', 'CBA'][Math.floor(h('lg') * 3)]);
    const cs = olClubs(k), sc = clamp((p.ovr - 54) / 12, 0, 1.5), w = cs.map(x => Math.exp(((OL_L[k][7][x] != null ? OL_L[k][7][x] : OL_L[k][8])) / 3 * sc)), tot = w.reduce((a, b) => a + b, 0); let r = h('cl') * tot;
    for (let j = 0; j < cs.length; j++) { r -= w[j]; if (r <= 0) { c = cs[j]; break; } } if (!c) c = cs[cs.length - 1]; }
  return [k, c];
}
/* 선수가 뛰는 대회들: 유로리그 구단이면 국내 리그도(국내 리그를 돌리는 나라만) */
function olComps(k, c) { const out = [[k, c]]; if (k === 'EL') { for (const kk of Object.keys(OL_L)) if (kk !== 'EL' && OL_L[kk][7][c] != null) out.unshift([kk, c]); } else if (OL_L.EL[7][c] != null) out.push(['EL', c]); return out; }
/* 선수 경기 기록(대회별, 날짜순). 후보: 시즌 공식 + 경기 흔들림 · 스태시: stashProj 평균에 맞춤 */
function olGames(p, Y = G.year) {
  const pc = olClubOf(p); if (!pc) return null; const sh = p.stash && p.stashOf != null, s = olSalt(), key = s + ':' + p.id + ':' + Y + ':' + (sh ? 's' : 'd' + p.draftYear);
  const comps = olComps(pc[0], pc[1]), mk = (k) => { const S = olSeason(k, Y), ci = S.cl.indexOf(pc[1]); return ci < 0 ? [] : S.byC[ci].map(g => ({ k, g, ci })); };
  if (OLS.memo && OLS.memo[key]) return OLS.memo[key]; const all = comps.flatMap(([k]) => mk(k)).sort((x, y) => x.g.d - y.g.d || x.g.id - y.g.id);
  const sdz = PST_SD['해외'] * Math.sqrt(6), out = [], P = sh && typeof stashProj === 'function' ? stashProj(p, Y) : null;
  const span = all.length ? [all[0].g.d, all[all.length - 1].g.d] : [0, 1], injCut = P && P.inj ? span[0] + (span[1] - span[0]) * (.15 + .2 * hrand(s, 'injc', key)) : 1e9;
  const mpgR = P ? (P.role === '주전' ? 27 : P.role === '로테이션' ? 19 : 11) : 0;
  for (const { k, g, ci } of all) { if (g.d > injCut || hrand(s, 'dnp', key, k, g.id) < (P ? .06 : .05)) continue; if (!P && k === 'EL' && hrand(s, 'eln', key, g.id) < .45) continue;   /* 10대 후보는 유로리그 출전이 들쭉날쭉 */
    const home = g.a === ci, my = home ? g.sa : g.sb, op = home ? g.sb : g.sa, gn = q => nrmH('olb', s, key, k, g.id, q);
    const b = clamp(Math.floor((g.d - span[0]) / Math.max(1, span[1] - span[0]) * 6) + 1, 1, 6), B = pstCalc(p, P ? P.o : p.ovr + pstN(p, 'blk', b) * sdz, '해외', 6);
    const mpg = clamp((P ? mpgR : B.mpg) + 4 * gn('m'), 4, 38), f = mpg / Math.max(1, B.mpg);
    out.push({ d: g.d, k, g, opp: home ? g.b : g.a, oppN: OLS[k].cl[home ? g.b : g.a], at: home ? '홈' : '원정', w: my > op, sc: `${my}-${op}`, min: Math.round(mpg), ptsF: P ? Math.max(.1, 1 + .45 * gn('p')) : null, pts: P ? 0 : Math.max(0, Math.round(B.pts * f + 4 * gn('p'))), reb: Math.max(0, Math.round(B.reb * f + 1.8 * gn('r'))), ast: Math.max(0, Math.round(B.ast * f + 1.2 * gn('a'))), stl: Math.max(0, Math.round(B.stl * f + .7 * gn('s'))), blk: Math.max(0, Math.round(B.blk * f + .6 * gn('b'))) }); }
  if (P && out.length) { const tf = out.reduce((a, e) => a + e.ptsF, 0); let acc = 0, accR = 0; for (const e of out) { acc += e.ptsF / tf * P.ppg * out.length; const r = Math.round(acc); e.pts = r - accR; accR = r; } }   /* 시즌 평균 = 스태시 보고 득점 */
  OLS.memo = OLS.memo || {}; return (OLS.memo[key] = out);
}
/* 오늘까지 기록 요약(국내 리그 기준, 유로리그는 따로) */
function olLine(p, c = olToday(), Y = G.year) {
  const GL = olGames(p, Y); if (!GL) return null; const P = GL.filter(e => e.d <= c); if (!P.length) return { gs: [], dom: null, el: null, all: GL };
  const sum = A => { const n = A.length, o = q => Math.round(A.reduce((a, e) => a + e[q], 0) / n * 10) / 10; return n ? { g: n, min: o('min'), pts: o('pts'), reb: o('reb'), ast: o('ast'), stl: o('stl'), blk: o('blk') } : null; };
  return { gs: P, dom: sum(P.filter(e => e.k !== 'EL')), el: sum(P.filter(e => e.k === 'EL')), all: GL };
}
function olFate(k, ci, c, Y = G.year) {   /* 구단이 플레이오프에서 간 곳 */
  const S = olSeason(k, Y); if (c < S.games.filter(g => g.rd === 'reg').reduce((a, g) => Math.max(a, g.d), 0)) return ''; const lab = { pi: '플레이인', qf: '8강', sf: '4강', f: '결승' };
  if (S.champ === ci && c >= S.end) return '🏆 우승'; let last = null; for (const R of S.PO) for (const x of R.S) if ((x.a === ci || x.b === ci) && x.gs[0].d <= c) last = { R, x };
  if (!last) return S.seed.indexOf(ci) < (k === 'EL' ? 10 : OL_L[k][4]) ? '플레이오프 진출' : '플레이오프 탈락';
  const done = last.x.gs[last.x.gs.length - 1].d <= c; return done ? (last.x.w === ci ? `${lab[last.R.rd]} 통과` : `${lab[last.R.rd]} 탈락`) : `${lab[last.R.rd]} 진행 중`;
}
/* 소식: 유로리그 파이널 포·각 리그 우승 · 우리 스태시 선수의 큰 경기 · 1월 중간 보고 */
function olTick() {
  if (!G) return; const c = olToday(); if (c < -50) return; if (!G.olD || G.olD.y !== G.year) G.olD = { y: G.year, c: -20 }; const from = G.olD.c + 1, to = Math.min(c, 270); if (to < from) return; G.olD.c = to;
  const mine = (G.stash || []).filter(p => p.stashOf === G.user && p.stash);
  for (const k of Object.keys(OL_L)) { const S = olSeason(k); if (S.end >= from && S.end <= to) { const F = S.PO[S.PO.length - 1].S[0], fg = F.gs[F.gs.length - 1], ru = F.w === F.a ? F.b : F.a;
      say(`🏆 ${OL_L[k][0]} 우승: ${S.cl[F.w]}${F.gs.length > 1 ? ` (결승 시리즈 ${Math.max(F.wa, F.wb)}-${Math.min(F.wa, F.wb)}, ${S.cl[ru]})` : ` (결승 ${Math.max(fg.sa, fg.sb)}-${Math.min(fg.sa, fg.sb)} ${S.cl[ru]})`}`, 'news');
      G.olHist = (G.olHist || []).filter(h => !(h.y === G.year && h.k === k)).concat([{ y: G.year, k, ch: S.cl[F.w] }]).slice(-120); } }
  for (const p of mine) { const L = olGames(p); if (!L) continue; for (const e of L) if (e.d >= from && e.d <= to && e.pts >= 22) say(`🌍 우리 스태시 ${p.name}(${olClubOf(p)[1]}) ${OL_L[e.k][0]} ${e.pts}점 ${e.reb}리바운드 · ${e.oppN}전 ${e.w ? '승리' : '패배'} ${e.sc}`, 'news'); }
  const mid = 105; if (from <= mid && to >= mid && mine.length) addMsg({ from: '스카우트팀', title: `${seasonLabel()} 해외 스태시 중간 보고`, body: mine.map(p => { const L = olLine(p, mid), pc = olClubOf(p); return `${p.name} (${pc[1]} · ${OL_L[pc[0]][0]}): ${L && L.dom ? `${L.dom.g}경기 ${L.dom.min}분 ${L.dom.pts}점 ${L.dom.reb}리바운드 ${L.dom.ast}어시스트` : '아직 출전 기록 없음'}${L && L.el ? ` · 유로리그 ${L.el.g}경기 ${L.el.pts}점` : ''}`; }).join('\n') + '\n해외 리그 관측 기록(게임 내 경기)입니다. 실제 능력은 추정이며 오차가 있습니다.' });
}
