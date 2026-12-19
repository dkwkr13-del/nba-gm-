'use strict';
/* 유망주 리그 기록 (드래프트 후보의 이번 시즌 대학·해외·프렙 경기 기록). scouting.js 다음에 로드. 주 난수 미사용(해시), 저장 필드 없음(선수·날짜로 언제나 같은 값).
   - 실력 신호 z = 현재 기량(ovr) + 경기력 흔들림. 시즌을 6구간으로 나누고 구간마다 해시 정규 난수를 더해 평균한다 → 경기가 쌓일수록 기록이 실력에 가까워진다.
     시즌 전체 흔들림(표준편차): 대학 4.0 · 해외 성인 리그 3.5 · 고교·프렙 7.0 (상대 수준이 낮을수록 기록이 덜 말해 준다, 설계 추정).
   - 박스 기록은 z와 나이·세부 능력치(3점·자유투·패스·리바운드·스틸·블록)로 만든다. 같은 실력이면 나이 많은 선수가 대학에서 더 많이 넣는다.
     실제 맞춤(2025 드래프트, 대학 시즌): 1~5순위 평균 약 17~19점(플래그 19.2·하퍼 19.4·베일리 17.6·에지컴 15.0) · 로터리 하위~1라운드 12~15점 ·
     2라운드·미지명 4학년 10~15점. 해외 성인 리그 10대 후보는 15~25분 6~12점(에생게 BBL·트라오레 LNB·사라프 BBL 수준). 경기 수: 대학 31~37 · 해외 28~44 · 프렙 20~30.
   - 스카우트 반영: 공개 기록은 모든 구단이 보는 정보라 우리 종합 평가(scoutApply)와 AI 평가(aiView) 모두에 '현재 기량' 관측 하나로 더해진다. 잠재 상한에는 쓰지 않는다. */
const PST_SD = { 대학: 4, 해외: 3.5, 프렙: 7 }, PST_G = { 대학: [31, 37], 해외: [28, 44], 프렙: [20, 30] };
const PST_CONF = ['SEC', '빅텐', '빅12', 'ACC', '빅이스트'], PST_MID = ['마운틴웨스트', '팩12', 'WCC', 'A-10', '아메리칸', '미주리밸리', '빅웨스트'];
const PST_EU = ['스페인 ACB', '프랑스 LNB', '독일 BBL', '아드리아틱 ABA', '이탈리아 LBA', '유로리그'], PST_AS = ['호주 NBL(넥스트 스타)', '일본 B리그', '중국 CBA'];
const pstH = (p, ...k) => hrand(hsalt(), 'pst', p.eeBack ? p.id + 'r' + p.draftYear : p.id, ...k);   // 얼리 엔트리 철회 뒤 복귀한 선수는 새 시즌 기록
const pstN = (p, ...k) => (pstH(p, ...k, 1) + pstH(p, ...k, 2) + pstH(p, ...k, 3) + pstH(p, ...k, 4) - 2) * 1.732;
const pstKind = p => p.pros ? (p.overseas ? '해외' : '대학') : p.overseas ? '해외' : p.age <= 18 ? '프렙' : '대학';
function pstLeague(p) {
  const k = pstKind(p), h = pstH(p, 'lg'); if (p.pros) return `${p.pros.col} · ${p.pros.lg}`;   /* 2027 실제 유망주: 실제 학교·구단 */
  if (k === '해외') return regOf(p) === '유럽' ? PST_EU[Math.floor(h * (p.ovr >= 72 ? 6 : 5))] : PST_AS[Math.floor(h * 3)];
  if (k === '프렙') return h < .45 ? '오버타임 엘리트' : '고교(프렙 스쿨)';
  return p.ovr + 6 * (h - .5) >= 64 ? PST_CONF[Math.floor(pstH(p, 'cf') * 5)] : PST_MID[Math.floor(pstH(p, 'cf') * PST_MID.length)];
}
/* 시즌 진행(0~1): 대학 11월 초~4월 초 · 프렙 12월~3월 · 해외 10월~5월. 정규시즌 밖(플레이오프·드래프트)은 끝, 프리시즌은 0 */
function pstFrac(p) {
  if (!G) return 0; if (G.phase === 'po' || G.phase === 'draft' || (G.draft && G.draft.cls && G.draft.cls.includes(p))) return 1; if (G.phase !== 'reg' || !G.S) return 0;
  const d = G.S.day, k = pstKind(p); return clamp(k === '해외' ? (d + 2) / 90 : k === '프렙' ? (d - 18) / 55 : (d - 7) / 70, 0, 1);
}
/* 시즌 공식: 실력 신호 z와 나이·세부 능력치로 평균 박스 기록(반올림 전). college.js가 경기별 기록에도 쓴다 */
function pstCalc(p, z, k, K) {
  const r = q => typeof rtA === 'function' ? rtA(p, q) : 50, big = ['PF', 'C'].includes(posP(p)), a = p.age;
  const lv = k === '해외' ? .62 : k === '프렙' ? 1.1 : 1;   /* 성인 리그는 출전·득점 몫이 작다 */
  const mpg = clamp((k === '해외' ? 15 + (z - 66) * .55 + (a - 18) * 1.2 : 24 + (z - 64) * .45 + (a - 19) * 1.1) + 2.5 * pstN(p, 'min'), k === '해외' ? 8 : 14, k === '해외' ? 30 : 36);
  const pts = Math.max(1.5, (k === '해외' ? 8.5 + (z - 70) * .45 + (a - 19) * .5 : 14 + (z - 70) * .5 + (a - 20) * .8) * (k === '프렙' ? 1.4 : 1) + 1.8 * pstN(p, 'pts')) * Math.min(1, mpg / (k === '해외' ? 20 : 28) + .15);
  const m30 = mpg / 30, reb = Math.max(.8, (2 + (r('dreb') - 40) * .07 + (r('oreb') - 40) * .03 + (big ? 1.5 : 0)) * m30 * (k === '해외' ? .85 : 1) + .6 * pstN(p, 'reb'));
  const ast = Math.max(.3, (.8 + (r('pass') - 40) * .055 + (r('handle') - 40) * .025) * m30 * (k === '해외' ? .8 : 1) + .4 * pstN(p, 'ast'));
  const stl = Math.max(.1, (.5 + (r('stl') - 40) * .022) * m30 + .15 * pstN(p, 'stl')), blk = Math.max(0, (.15 + Math.max(0, r('blk') - 40) * .045) * m30 + .15 * pstN(p, 'bl'));
  const tpa = Math.max(0, (r('three') - 42) * .12 * m30 * lv + .5 * pstN(p, 'tpa')), tp = clamp(.29 + (r('three') - 50) * .0024 + .025 * pstN(p, 'tp') * Math.sqrt(6 / K) / 1.6, .15, .47);
  const fg = clamp(.42 + (z - 70) * .0025 + (big ? .07 : 0) - Math.min(.06, tpa / Math.max(4, pts) * .1) + .018 * pstN(p, 'fg'), .34, .66), ft = clamp(.6 + (r('ft') - 40) * .0045 + .03 * pstN(p, 'ft'), .45, .92);
  return { mpg, pts, reb, ast, stl, blk, tpa, tp, fg, ft };
}
/* 지금까지의 기록. null = 아직 시즌 전. 대학 후보는 college.js 경기별 기록의 평균(경기 수 = 팀 경기 중 출전한 경기, 토너먼트 포함) */
/* 같은 날·같은 선수 기록은 한 번만 계산(보드·스카우트 갱신이 하루에 수백 번 부른다). 날짜·단계·리그가 바뀌면 비움 */
let PST_M = { g: null, k: '', m: new Map() };
engCache('PST_M', () => PST_M && { g: PST_M.g, k: PST_M.k, m: new Map(PST_M.m) }, v => { PST_M = v; });
function pstLine(p) {
  if (!G) return pstLine0(p); const k = `${G.year}|${G.phase}|${G.S ? G.S.day : ''}|${G.t}|${G.draft && G.draft.cls ? G.draft.cls.length : 0}|${hsalt()}`;
  if (PST_M.g !== G || PST_M.k !== k) PST_M = { g: G, k, m: new Map() }; const mk = p.id + ':' + p.ovr + ':' + (p.pros ? 1 : 0);
  if (PST_M.m.has(mk)) return PST_M.m.get(mk); const r = pstLine0(p); PST_M.m.set(mk, r); return r;
}
function pstLine0(p) {
  const f = pstFrac(p), K = Math.floor(f * 6 + 1e-9); if (K < 1) return null; const k = pstKind(p), sd = PST_SD[k];
  let z = 0; for (let i = 1; i <= K; i++) z += pstN(p, 'blk', i); z = p.ovr + z / K * sd * Math.sqrt(6);   /* K구간 평균의 표준편차 1/√K → 지금 흔들림 sd·√(6/K), 시즌 끝(K=6)에 sd */
  const B = pstCalc(p, z, k, K), o = v => Math.round(v * 10) / 10;
  const GL = k === '대학' && typeof clGames === 'function' ? clGames(p) : null;
  if (GL && GL.length) { const d = clCtx(p).d, P = GL.filter(e => e.d <= d), n = P.length || 1, av = q => o(P.reduce((a, e) => a + e[q], 0) / n);
    return { k, lg: `${clName(clTeamOf(p))} · ${clTeams().T[clTeamOf(p)].cf}`, team: clTeamOf(p), g: P.length, gF: GL.length, K, z, sd: sd * Math.sqrt(6 / K), mpg: av('min'), pts: av('pts'), reb: av('reb'), ast: av('ast'), stl: av('stl'), blk: av('blk'), fg: B.fg, tp: B.tpa >= .3 ? B.tp : null, tpa: o(B.tpa), ft: B.ft, games: P }; }
  const OLn = k === '해외' && typeof olLine === 'function' ? olLine(p) : null;   /* 해외 후보: oleague.js 국내 리그 경기 평균(유로리그는 따로) */
  if (OLn && OLn.dom) { const pc = olClubOf(p), D = OLn.dom; return { k, lg: `${pc[1]} · ${OL_L[pc[0] === 'EL' ? (olComps(pc[0], pc[1])[0][0]) : pc[0]][0]}`, club: pc, g: D.g, gF: OLn.all.filter(e => e.k !== 'EL').length, K, z, sd: sd * Math.sqrt(6 / K), mpg: D.min, pts: D.pts, reb: D.reb, ast: D.ast, stl: D.stl, blk: D.blk, fg: B.fg, tp: B.tpa >= .3 ? B.tp : null, tpa: o(B.tpa), ft: B.ft, ol: OLn }; }
  const [g0, g1] = PST_G[k], gF = Math.round(g0 + (g1 - g0) * pstH(p, 'gm')), g = Math.max(1, Math.round(gF * K / 6 - (K < 6 ? pstH(p, 'gk', K) * 2 : 0)));
  return { k, lg: pstLeague(p), g, gF, K, z, sd: sd * Math.sqrt(6 / K), mpg: o(B.mpg), pts: o(B.pts), reb: o(B.reb), ast: o(B.ast), stl: o(B.stl), blk: o(B.blk), fg: B.fg, tp: B.tpa >= .3 ? B.tp : null, tpa: o(B.tpa), ft: B.ft };
}
/* 스카우트 반영용 관측: 기록에서 읽는 현재 기량과 그 불확실성 */
function pstObs(p) { const L = pstLine(p); return L ? { est: L.z, sdN: L.sd } : null; }
const pstPct = x => (x * 100).toFixed(1) + '%';
/* 대학 시즌 구간이 바뀌는 날 우리 종합 평가를 다시 계산(기록이 쌓인 만큼 반영) */
function pstTick() { if (typeof clTick === 'function') clTick(); if (typeof olTick === 'function') olTick(); if (!G || G.phase !== 'reg' || !G.scout || !G.scout.length) return; const K = Math.floor(pstFrac(G.scout.find(p => pstKind(p) === '대학') || G.scout[0]) * 6 + 1e-9); if (K !== G.pstK) { G.pstK = K; if (K >= 1 && typeof mockUpdate === 'function') mockUpdate(K); if (typeof refreshScoutEst === 'function') refreshScoutEst(); } }
