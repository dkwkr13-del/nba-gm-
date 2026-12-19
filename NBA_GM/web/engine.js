'use strict';
/* NBA GM 엔진 (sim/*.py 의 JS 포팅). 모든 상태는 직렬화 가능한 G 객체 하나. */
const P = {
  CAP: 164.961, TAX: 200.428, AP1: 209.015, AP2: 221.686, MAXSAL: 57.736, MINSAL: 1.357763, GROW: 1.07, NTMLE: 15.044, TPMLE: 6.064, RMLE: 9.366, BAE: 5.477, TPEX: 9.096,   /* 2026-27 NBA 공식(pr.nba.com; RMLE = 룸 예외. BAE = 비연례 예외 — Hoops Rumors 2026-27 MLE·BAE 금액 정리). TPEX = 확장 TPE 금액(2025-26 $8.527M × 캡 비율, 추정) */
  AGE_P: [18, 19, 20, 21, 22, 23, 24], AGE_W: [.07, .27, .15, .10, .22, .17, .02], BOARD_AGE: 2.5, GAP: { 18: 11, 19: 7.5, 20: 6.5, 21: 5, 22: 4, 23: 3.5, 24: 3 }, RK_KNEE: 79, RK_SLOPE: .4, AS_ROOKIE: 4,
  FV: [[70, 2.45], [72, 3.1], [74, 5.8], [76, 9.2], [78, 13], [80, 19], [82, 25], [84, 33], [86, 41], [88, 48], [90, 53], [93, 58], [96, 63], [99, 68]],
  /* 1라운드 루키 스케일 1년차(120%, 2026-27 달러): 2025 드래프트 실제 1년차(Hoops Rumors: 1번 $13.83M·5번 $9.07M·10번 $6.02M·15번 $4.66M·20번 $3.66M·25번 $2.98M·30번 $2.74M) × 캡 인상 1.0667.
     2026 1번 4년 총액 약 $67M(실제 계약 보도)과 맞음. 2~4년차는 RK_YR(1년차 대비 배수, 실제 4년 총액에서 역산: 2년차 +5%·3년차 +10%·4년차 옵션 연도 큰 폭 인상, 뒤 순번일수록 4년차 인상률이 큼) */
  ROOKIE: [[1, 14.75], [2, 13.2], [3, 11.85], [5, 9.67], [10, 6.42], [15, 4.97], [20, 3.9], [25, 3.18], [30, 2.93]],
  RK_Y4: [[1, 1.387], [10, 1.402], [14, 1.405], [15, 1.686], [20, 1.696], [24, 1.7], [25, 1.981], [30, 1.986]],
  MPG: [34, 32, 30, 28, 26, 24, 22, 18, 14, 12], GMPG: [34, 32, 30, 28, 26, 24, 22, 18, 14, 12],   /* 시즌 역할 출전도 팀 합 240분(옛 220분은 사용률 정규화 Σ USG×MPG=48과 겹쳐 상위 선수 USG가 약 9% 부풀었다 — 룰_선수시스템 §ROLE-OPP B) */
  EST_SIG: { 18: 11, 19: 9, 20: 9, 21: 6.5, 22: 3.8, 23: 3.4, 24: 3.2 }, BOARD_NZ: .4,
};
const TEAMS = [['ATL', '애틀랜타'], ['BOS', '보스턴'], ['BKN', '브루클린'], ['CHA', '샬럿'], ['CHI', '시카고'], ['CLE', '클리블랜드'], ['DET', '디트로이트'], ['IND', '인디애나'], ['MIA', '마이애미'], ['MIL', '밀워키'], ['NYK', '뉴욕'], ['ORL', '올랜도'], ['PHI', '필라델피아'], ['TOR', '토론토'], ['WAS', '워싱턴'],
  ['DAL', '댈러스'], ['DEN', '덴버'], ['GSW', '골든스테이트'], ['HOU', '휴스턴'], ['LAC', 'LA 클리퍼스'], ['LAL', 'LA 레이커스'], ['MEM', '멤피스'], ['MIN', '미네소타'], ['NOP', '뉴올리언스'], ['OKC', '오클라호마시티'], ['PHX', '피닉스'], ['POR', '포틀랜드'], ['SAC', '새크라멘토'], ['SAS', '샌안토니오'], ['UTA', '유타']];
const ABBR = TEAMS.map(t => t[0]);
const conf = t => t < 15 ? 'E' : 'W';

// ── RNG (상태 = RNG.s, 저장 가능) ──
const RNG = { s: 1 };
/* 경기 사건 해시의 세이브별 소금: 플레이오프 경기·경기 중 부상·클러치·연장·휴식 같은 경기 사건 해시(hrand)에 섞는다. 소금이 없으면 모든 세이브가 같은 해·같은 대진 칸에서
   같은 주사위를 써서(예: 2026-27 서부 1번 시드 칸의 결승 결과가 세이브마다 같은 쪽으로 기움) 우승 분포가 세이브끼리 묶였다. 새 리그는 리그 시드, 옛 세이브는 세이브 식별자(gid). */
const hsalt = () => (G && (G.lseed != null ? 'L' + G.lseed : G.gid)) || '';
function rnd() { RNG.s = (RNG.s + 0x6D2B79F5) | 0; let t = Math.imul(RNG.s ^ RNG.s >>> 15, 1 | RNG.s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
const uni = (a, b) => a + (b - a) * rnd();
function gauss(m = 0, s = 1) { let u = 0; while (!u) u = rnd(); const v = rnd(); return m + s * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
const pick = a => a[Math.floor(rnd() * a.length)];
function wpick(items, w) { let t = w.reduce((a, b) => a + b, 0) * rnd(); for (let i = 0; i < items.length; i++) { t -= w[i]; if (t <= 0) return items[i]; } return items[items.length - 1]; }
function gammaS(k) { if (k < 1) return gammaS(k + 1) * Math.pow(rnd(), 1 / k); const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d); for (; ;) { let x, v; do { x = gauss(); v = 1 + c * x; } while (v <= 0); v = v * v * v; const u = rnd(); if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v; } }
const beta = (a, b) => { const x = gammaS(a), y = gammaS(b); return x / (x + y); };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
function interp(pts, x) { if (x <= pts[0][0]) return pts[0][1]; for (let i = 0; i < pts.length - 1; i++) { const [a, y1] = pts[i], [b, y2] = pts[i + 1]; if (x >= a && x <= b) return y1 + (y2 - y1) * (x - a) / (b - a); } return pts[pts.length - 1][1]; }

// ── 드래프트 신체 프로필 (코드, 이름, 버스트, 스틸, 1/2/3순위 아키타입) ──
const DPT = [
  ['SS', 'Franchise Star Forward', .12, .10, ['SS-08', 'SS-07', 'AS-08']], ['SS', 'Power Wing', .15, .08, ['SS-08', 'SS-11', 'AS-04']], ['SS', 'Two-Way Wing Scorer', .10, .12, ['SS-07', 'SS-08', 'AS-01']],
  ['SS', 'Length-First Forward', .20, .18, ['SS-04', 'AS-09', 'SS-15']], ['SS', 'Versatile Big', .08, .06, ['SS-04', 'SS-12', 'AS-03']], ['SS', 'Mobile Big', .14, .09, ['SS-06', 'AS-09', 'SS-03']],
  ['SS', 'Franchise PG', .09, .11, ['SS-02', 'SS-07', 'SS-10']], ['SS', 'Athletic Scoring PG', .11, .10, ['SS-10', 'AS-02', 'AS-04']], ['SS', 'Gravity Shooter', .07, .14, ['SS-09', 'AS-12', 'AS-11']],
  ['SS', 'Iso Maestro', .13, .08, ['SS-10', 'SS-14', 'AS-11']], ['SS', 'Physical Rim Terrorizer', .16, .07, ['SS-11', 'SS-06', 'AS-13']], ['SS', 'Passing Big', .08, .12, ['SS-12', 'AS-18', 'AS-08']], ['SS', 'Triple-Double Machine', .12, .10, ['SS-13', 'AS-08', 'SS-02']],
  ['AS', 'Athletic Big', .18, .15, ['AS-09', 'AS-13', 'RP-10']], ['AS', 'Power Big', .15, .12, ['AS-17', 'AS-13', 'RP-05']], ['AS', 'Stretch Big/Rim Prot.', .14, .16, ['AS-19', 'AS-03', 'AS-09']], ['AS', 'Two-Way Wing', .16, .18, ['AS-16', 'AS-01', 'AS-10']],
  ['AS', 'European Wing', .09, .22, ['AS-08', 'AS-14', 'AS-12']], ['AS', 'European Big', .10, .20, ['AS-18', 'AS-03', 'AS-17']], ['AS', 'Scoring Wing', .17, .12, ['AS-11', 'AS-06', 'SS-14']], ['AS', 'Athletic Wing', .20, .10, ['AS-04', 'RP-08', 'RP-10']],
  ['AS', 'Athletic Forward', .18, .13, ['AS-10', 'AS-04', 'RP-15']], ['AS', 'Physical Wing', .16, .12, ['AS-05', 'AS-10', 'RP-04']], ['AS', 'Scoring Guard', .15, .14, ['AS-02', 'AS-11', 'RP-07']], ['AS', 'Combo Guard', .13, .15, ['AS-14', 'AS-02', 'RP-02']],
  ['AS', 'Playmaking Guard', .11, .17, ['AS-14', 'AS-07', 'RP-02']], ['AS', 'Pass-First PG', .12, .18, ['AS-07', 'AS-14', 'RP-02']], ['AS', 'Catch-and-Shoot Sniper', .10, .16, ['AS-12', 'RP-06', 'AS-01']],
  ['RP', 'Traditional Center', .22, .08, ['AS-09', 'RP-03', 'RP-09']], ['RP', 'Athletic Big', .25, .12, ['RP-10', 'RP-05', 'RP-15']], ['RP', 'Versatile Wing', .20, .14, ['AS-10', 'RP-13', 'RP-01']], ['RP', '3-and-D Wing', .14, .20, ['RP-01', 'AS-01', 'RP-06']],
  ['RP', 'Athletic Wing', .24, .10, ['RP-15', 'RP-08', 'RP-11']], ['RP', 'Two-Way Wing', .18, .16, ['RP-01', 'RP-04', 'AS-10']], ['RP', 'European Guard', .12, .22, ['AS-14', 'RP-02', 'RP-14']], ['RP', 'Scoring Guard', .20, .12, ['RP-07', 'AS-11', 'RP-16']],
  ['RP', 'Dynamic PG', .22, .14, ['RP-17', 'RP-02', 'AS-04']], ['RP', 'Pass-First PG', .16, .15, ['RP-02', 'AS-14', 'RP-14']], ['RP', 'Spot-Up Shooter', .18, .13, ['RP-06', 'AS-12', 'RP-01']], ['RP', 'Spark Plug PG', .25, .12, ['RP-07', 'RP-18', 'RP-11']],
  ['RP', 'Combo Guard', .22, .11, ['RP-02', 'RP-07', 'RP-01']], ['RP', 'Micro Ball Playmaker', .30, .10, ['RP-02', 'RP-11', 'RP-07']], ['RP', 'Stretch Big', .20, .15, ['RP-12', 'AS-03', 'RP-05']], ['RP', 'Ball Hog', .35, .03, ['RP-16', 'RP-07', 'AS-11']]];
/* 미완의 운동능력(RP-15)은 22세 이하 유형 — 23세가 되면 트랜지션 러너(RP-08, 운동능력형 롤플레이어)로 바뀐다(2026-12-12) */
function archAge(p) { if (p.age > 22) { if (p.arch === 'RP-15') p.arch = 'RP-08'; if (p.arch2 === 'RP-15') p.arch2 = p.arch === 'RP-08' ? null : 'RP-08'; } }
/* 옛 세이브: 없어진 아키타입 코드를 옮긴다(AS-15 캐치&슛 스나이퍼 → AS-12 플로어 스페이서 통합, SS-05 클로저 → SS-10 아이소 마에스트로 + 클로저는 특성) */
const ARCH_OLD = { 'AS-15': 'AS-12', 'SS-05': 'SS-10' };
function archFix(g) { const seen = new Set(); let n = 0; (function w(x, d) { if (!x || typeof x !== 'object' || seen.has(x) || d > 6) return; seen.add(x);
  if (Array.isArray(x)) { for (const y of x) w(y, d + 1); return; }
  if (typeof x.arch === 'string' && x.id != null) { if (ARCH_OLD[x.arch]) { x.arch = ARCH_OLD[x.arch]; n++; } if (ARCH_OLD[x.arch2]) x.arch2 = ARCH_OLD[x.arch2] === x.arch ? null : ARCH_OLD[x.arch2]; }
  for (const k in x) if (x[k] && typeof x[k] === 'object') w(x[k], d + 1); })(g, 0); return n; }
const MEAN_BUST = DPT.reduce((a, d) => a + d[2], 0) / DPT.length, MEAN_STEAL = DPT.reduce((a, d) => a + d[3], 0) / DPT.length;
const DPTIER = { SS: DPT.filter(d => d[0] === 'SS'), AS: DPT.filter(d => d[0] === 'AS'), RP: DPT.filter(d => d[0] === 'RP') };
const ARCH_KO = { 'SS-01': '초월적 득점가', 'SS-02': '포인트 갓', 'SS-03': '수비 앵커 플레이메이커', 'SS-04': '볼륨+효율의 신', 'SS-06': '막을 수 없는 파워', 'SS-07': '3레벨 스코어러', 'SS-08': '투웨이 슈퍼스타', 'SS-09': '그래비티 크리에이터', 'SS-10': '아이소 마에스트로', 'SS-11': '림 타이런트', 'SS-12': '플레이메이킹 빅', 'SS-13': '트리플더블 머신', 'SS-14': '원웨이 스코어러', 'SS-15': '원웨이 수비수',
  'AS-01': '엘리트 3&D 윙', 'AS-02': '스코어링 PG', 'AS-03': '스트레치 빅', 'AS-04': '슬래셔', 'AS-05': '수비 스토퍼', 'AS-06': '미드레인지 마에스트로', 'AS-07': '픽앤롤 스페셜리스트', 'AS-08': '포인트 포워드', 'AS-09': '림 프로텍터', 'AS-10': '멀티 수비수', 'AS-11': '샷 크리에이터', 'AS-12': '플로어 스페이서', 'AS-13': '하이모터 빅', 'AS-14': '세컨더리 플레이메이커', 'AS-16': '투웨이 가드/윙', 'AS-17': '포스트 마에스트로', 'AS-18': '하이포스트 플레이메이커', 'AS-19': '투웨이 빅',
  'RP-01': '3&D 스페셜리스트', 'RP-02': '백업 볼핸들러', 'RP-03': '공격 리바운더', 'RP-04': '수비 스페셜리스트', 'RP-05': '에너지 빅', 'RP-06': '코너 3 스페셜리스트', 'RP-07': '벤치 스코어러', 'RP-08': '트랜지션 러너', 'RP-09': '스크린 세터', 'RP-10': '롭 위협', 'RP-11': '퍼리미터 페스트', 'RP-12': '스트레치 5', 'RP-13': '허슬 커넥터', 'RP-14': '베테랑 글루 가이', 'RP-15': '미완의 운동능력', 'RP-16': '볼호그', 'RP-17': '페이스 푸셔', 'RP-18': '크래프티 스코어러' };
const SCORER = new Set(['SS-01', 'AS-17', 'RP-18', 'SS-07', 'SS-10', 'SS-14', 'AS-02', 'AS-06', 'AS-11', 'RP-07', 'RP-16', 'SS-09', 'SS-11']);
const LOWUSG = new Set(['SS-15', 'AS-05', 'AS-09', 'AS-13', 'RP-01', 'RP-03', 'RP-04', 'RP-05', 'RP-06', 'RP-09', 'RP-10', 'RP-11', 'RP-12', 'RP-13', 'RP-14', 'AS-12', 'AS-01']);
const BIGS = new Set(['AS-03', 'AS-09', 'AS-13', 'AS-18', 'AS-17', 'AS-19', 'SS-04', 'SS-06', 'SS-11', 'SS-12', 'RP-03', 'RP-05', 'RP-09', 'RP-10', 'RP-12']);   // AS-06 미드레인지 마에스트로는 윙(SF) — 2026-12-12 빅맨 묶음에서 뺌
const GUARDS = new Set(['SS-02', 'SS-07', 'SS-10', 'SS-13', 'AS-02', 'AS-07', 'AS-14', 'RP-02', 'RP-07', 'RP-14', 'RP-16', 'RP-17', 'RP-18']);
const CENTERS = new Set(['SS-06', 'SS-11', 'SS-12', 'AS-09', 'AS-13', 'AS-18', 'AS-17', 'RP-03', 'RP-05', 'RP-09', 'RP-10', 'RP-12']);
const SGS = new Set(['AS-11', 'AS-12', 'AS-16', 'SS-09', 'RP-06', 'RP-08', 'RP-11', 'RP-15']);
/* 아키타입별 주 포지션(룰_드래프트 아키타입 전체 목록 표) — 생성 선수 포지션은 이 중에서 실제 선수 분포(같은 아키타입 실제 선수의 포지션 수 + 1)로 고른다(2026-12-12) */
const ARCH_POS = { 'SS-01': 'SG/SF', 'SS-02': 'PG', 'SS-03': 'PF/SF/PG', 'SS-04': 'SF/PF/C', 'SS-06': 'C/PF', 'SS-07': 'SF/SG', 'SS-08': 'SF/PF', 'SS-09': 'PG/SG',
  'SS-10': 'SG/PG', 'SS-11': 'PF/C', 'SS-12': 'C/PF', 'SS-13': 'PG/SF/PF/C', 'SS-14': 'SG/SF/PG', 'SS-15': 'SF/PF/SG',
  'AS-01': 'SG/SF', 'AS-02': 'PG', 'AS-03': 'PF/C', 'AS-04': 'SG/SF', 'AS-05': 'SG/SF', 'AS-06': 'SF/PF', 'AS-07': 'PG', 'AS-08': 'SF/PF', 'AS-09': 'C/PF',
  'AS-10': 'SF/PF', 'AS-11': 'SG/PG', 'AS-12': 'SG/SF', 'AS-13': 'PF/C', 'AS-14': 'PG/SG', 'AS-16': 'PG/SG/SF', 'AS-17': 'C/PF', 'AS-18': 'C/PF', 'AS-19': 'PF/C',
  'RP-01': 'SG/SF', 'RP-02': 'PG', 'RP-03': 'PF/C', 'RP-04': 'SG/SF', 'RP-05': 'PF/C', 'RP-06': 'SG/SF', 'RP-07': 'SG/PG', 'RP-08': 'SG/SF', 'RP-09': 'PF/C',
  'RP-10': 'PF/C', 'RP-11': 'PG/SG', 'RP-12': 'C', 'RP-13': 'SF/PF', 'RP-14': 'PG/SG/SF', 'RP-15': 'SG/SF/PF', 'RP-16': 'SG/PG/SF', 'RP-17': 'PG/SG', 'RP-18': 'PG/SG' };
let ARCH_RP = null;   // 실제 로스터의 아키타입별 포지션 수·아키타입 수
function archReal() {
  if (ARCH_RP) return ARCH_RP; const pos = {}, n = {}; let tot = 0;
  if (typeof REALDATA !== 'undefined') for (const t of Object.values(REALDATA.teams)) for (const d of t.players) { const q = { G: 'SG', 'G-F': 'SG', 'F-G': 'SF', F: 'SF', 'F-C': 'PF', 'C-F': 'C' }[d.pos] || d.pos;
    (pos[d.a] = pos[d.a] || {})[q] = (pos[d.a][q] || 0) + 1; n[d.a] = (n[d.a] || 0) + 1; tot++; }
  return (ARCH_RP = { pos, n, tot });
}
function genPos(p) {   /* 해시 난수라 주 난수 호출 수 불변 */
  const L = (ARCH_POS[p.arch] || posOf(p.arch)).split('/'), R = archReal().pos[p.arch] || {}, w = L.map(q => (R[q] || 0) + 1), T = w.reduce((a, b) => a + b, 0);
  let u = hrand('gpos', p.id) * T; for (let i = 0; i < L.length; i++) { u -= w[i]; if (u <= 0) return L[i]; } return L[L.length - 1];
}
const posP = p => (p.real && p.real.pos) || p.gpos || posOf(p.arch);
function posOf(a) { return CENTERS.has(a) ? 'C' : BIGS.has(a) ? 'PF' : GUARDS.has(a) ? 'PG' : SGS.has(a) ? 'SG' : 'SF'; }
const usgBonus = a => SCORER.has(a) ? .04 : LOWUSG.has(a) ? -.03 : 0;

const FIRST = ['Marcus', 'Jalen', 'Devin', 'Darius', 'Terrance', 'Cameron', 'Isaiah', 'Malik', 'Jordan', 'Tyrese', 'Caleb', 'Elijah', 'Xavier', 'Andre', 'Rashad', 'Trey', 'Jaylen', 'Dominic', 'Nolan', 'Brandon', 'Kyle', 'Zion', 'Cole', 'Miles', 'Damon', 'Josh', 'Reggie', 'Tobias', 'Lamar', 'Austin', 'Gavin', 'Silas', 'Bryce', 'Chase', 'Dante', 'Eli', 'Felix', 'Grant', 'Hunter', 'Ivan', 'Jabari', 'Keon', 'Landon', 'Mason', 'Nico', 'Omar', 'Quincy', 'Rudy', 'Sean', 'Troy'];
const LAST = ['Walker', 'Johnson', 'Brooks', 'Carter', 'Hayes', 'Mitchell', 'Reed', 'Bennett', 'Coleman', 'Foster', 'Griffin', 'Howard', 'Jenkins', 'Knight', 'Lawson', 'Monroe', 'Nash', 'Owens', 'Porter', 'Quinn', 'Ramsey', 'Sanders', 'Turner', 'Vaughn', 'Webb', 'Young', 'Zimmerman', 'Banks', 'Crawford', 'Dixon', 'Ellis', 'Fleming', 'Garrett', 'Holloway', 'Irving', 'Jefferson', 'Kemp', 'Lowe', 'Maddox', 'Norris', 'Oliver', 'Pierce', 'Rhodes', 'Stokes', 'Thornton', 'Underwood', 'Vance', 'Whitaker', 'Yates', 'Armstrong', 'Beasley', 'Chambers', 'Dawson', 'Emerson', 'Frost', 'Gibson', 'Harmon', 'Ingram', 'Jacobs', 'Keller'];
let REAL_NM = null;   // 생성 인물 이름이 실존 선수(실제 로스터 데이터)와 같으면 ' II'를 붙여 구분한다(난수 호출 수 불변)
const realNameSet = () => REAL_NM || (REAL_NM = typeof REALDATA === 'undefined' ? new Set() : new Set([...Object.values(REALDATA.teams).flatMap(T => (T.players || []).map(d => d.n)), ...(REALDATA.fa || []).map(d => d.n)]));
const mkName = () => { const n = pick(FIRST) + ' ' + pick(LAST); return realNameSet().has(n) ? n + ' II' : n; };
/* 해외 유망주 국적·이름(2026-12-16, 문서 드래프트_자동생성 「국적 배분」·「NAME POOL」의 실제 버전): 해외 출신 지명자 국적 비중은 2015~2025 드래프트의
   국제 지명자 분포(프랑스 최다 → 발칸·스페인·독일·리투아니아·그리스, 호주 NBL 넥스트 스타·아프리카 아카데미 출신 등)를 따른다(설계 추정).
   지역(유럽 / 아시아·기타)은 기존 regOf 규칙 그대로고 그 안에서 나라만 고른다. 해시라 주 난수열 불변. 현역 스타 실명과 겹치는 성은 뺐다. */
const NAT = {
  유럽: [['프랑스', 26, 'Mathis Hugo Lucas Theo Enzo Noah Killian Yanis Ibrahima Sekou Amadou Rayan Nolan Bastien', 'Moreau Lefevre Girard Durand Bonnet Mercier Fontaine Diallo Traore Camara Kone Sissoko Mbaye Laurent'],
    ['세르비아', 10, 'Nikola Stefan Marko Uros Filip Aleksa Nemanja Dusan Vuk Lazar', 'Petrovic Jovanovic Markovic Stojanovic Ilic Pavlovic Djordjevic Milosevic Lazic Radovanovic Simic Todorovic'],
    ['스페인', 8, 'Pablo Alejandro Sergio Mario Iker Alvaro Javier Daniel Adrian Hugo', 'Garcia Martinez Lopez Sanchez Navarro Torres Dominguez Ruiz Moreno Iglesias Castillo Ortega'],
    ['독일', 9, 'Jonas Leon Finn Lukas Niklas Paul Elias Jannik Tim Felix', 'Muller Schmidt Weber Becker Hoffmann Schafer Koch Richter Klein Wolf Neumann Kruger'],
    ['리투아니아', 6, 'Mantas Rokas Matas Tadas Arnas Ignas Paulius Deividas', 'Kazlauskas Petrauskas Jankauskas Butkus Vaitkus Zukauskas Stankevicius Urbonas Navickas Balciunas'],
    ['슬로베니아', 4, 'Jaka Ziga Gregor Klemen Matic Rok Nejc Tilen', 'Novak Horvat Kovacic Krajnc Zupancic Potocnik Mlakar Kos Vidmar Golob'],
    ['크로아티아', 6, 'Ivan Ante Karlo Josip Dario Matej Roko Fran', 'Babic Maric Juric Kovac Knezevic Vukovic Peric Tomic Grgic Lovric'],
    ['그리스', 6, 'Giorgos Nikos Kostas Dimitris Vasilis Panagiotis Stelios Alexandros', 'Papadopoulos Georgiou Pappas Konstantinou Nikolaidis Dimitriou Vlachos Karras Makris Oikonomou'],
    ['튀르키예', 5, 'Emre Mehmet Burak Arda Kerem Yusuf Efe Ege', 'Yilmaz Kaya Demir Sahin Celik Aydin Ozturk Arslan Dogan Kilic'],
    ['이탈리아', 6, 'Matteo Lorenzo Alessandro Francesco Gabriele Riccardo Tommaso Davide', 'Rossi Russo Ferrari Esposito Bianchi Romano Colombo Ricci Marino Greco'],
    ['라트비아', 4, 'Davis Rihards Arturs Janis Roberts Edgars Martins Kristers', 'Berzins Kalnins Ozolins Jansons Liepins Krumins Vitols Balodis'],
    ['우크라이나', 4, 'Oleksandr Dmytro Artem Maksym Andriy Bogdan Yaroslav', 'Shevchenko Kovalenko Bondarenko Tkachenko Kravchenko Melnyk Boyko Lysenko'],
    ['이스라엘', 3, 'Yoav Itay Omer Noam Ariel Eitan', 'Cohen Levi Mizrahi Peretz Biton Friedman Katz Shapira'],
    ['핀란드', 3, 'Eetu Aleksi Joonas Ville Onni Elias', 'Virtanen Korhonen Nieminen Makinen Hamalainen Laine Heikkinen Koskinen']],
  '아시아·기타': [['호주', 30, 'Jack Liam Josh Mitch Harrison Lachlan Max Will Kody Hamish', 'Harris Kelly Murphy Wilson Taylor Brown Ryan Walsh Clarke Fraser Gordon Lee'],
    ['나이지리아', 12, 'Chidi Emeka Obinna Ifeanyi Tobi Femi Chukwudi Uche Kelechi Babatunde', 'Okafor Okonkwo Adeyemi Nwosu Eze Obi Okeke Balogun Olawale Chukwu Ogunleye Nnamdi'],
    ['카메룬', 9, 'Yves Christian Brice Franck Arnaud Landry Herve Junior', 'Mbarga Ngono Essomba Atangana Tchoumi Fotso Nkoulou Owona'],
    ['세네갈', 8, 'Mamadou Cheikh Ousmane Abdoulaye Moustapha Ibrahima Pape Babacar', 'Ndiaye Diop Fall Sarr Gueye Faye Seck Mbengue Cisse'],
    ['남수단', 5, 'Majok Garang Akol Mabior Manyang Kuol Deng', 'Akech Chol Mading Ajak Kuany Ater Mayen Malual'],
    ['일본', 8, 'Yuki Kenta Ryota Haruto Sota Daiki Kaito Ren', 'Sato Suzuki Takahashi Tanaka Watanabe Ito Nakamura Kobayashi Yamamoto Kato'],
    ['중국', 8, 'Wei Hao Jun Lei Tao Yu Zhi Bo', 'Wang Li Zhang Liu Zhao Huang Zhou Wu Xu Sun'],
    ['브라질', 7, 'Lucas Gabriel Matheus Rafael Vinicius Caio Bruno Thiago', 'Silva Santos Oliveira Souza Pereira Costa Ferreira Almeida Lima Carvalho'],
    ['아르헨티나', 6, 'Facundo Santiago Tomas Nicolas Agustin Franco Joaquin Lautaro', 'Gonzalez Rodriguez Fernandez Gomez Diaz Alvarez Benitez Acosta Medina'],
    ['뉴질랜드', 4, 'Finn Ollie Tom Hamish Sam Ethan', 'Smith Henare Campbell Reid Parata Ngata'],
    ['한국', 3, 'Ji-hoon Min-jun Seo-jun Hyun-woo Do-yun Jae-won', 'Kim Lee Park Choi Jung Yoon']] };
function natName(p, year, hk) {   // 해외 유망주(생성)에게 국적과 그 나라 이름을 붙인다. 중국은 성-이름 순
  const L = NAT[regOf(p)] || NAT['유럽'], tot = L.reduce((s, x) => s + x[1], 0); let u = hrand('nat', year, hk) * tot, row = L[L.length - 1];
  for (const x of L) { if ((u -= x[1]) < 0) { row = x; break; } }
  const F = row[2].split(' '), S = row[3].split(' '), f = F[Math.floor(hrand('natf', year, hk) * F.length)], s = S[Math.floor(hrand('nats', year, hk) * S.length)];
  const n = row[0] === '중국' ? s + ' ' + f : f + ' ' + s; p.cty = row[0]; p.name = realNameSet().has(n) ? n + ' II' : n;
}

// ── 상태 ──
let G = null;
/* 엔진 계산 캐시 등록부(2026-12-19 완전 분리 2단계): 모듈 변수로 둔 계산 캐시는 engCache로 등록한다(G에 저장하지 않는 값).
   화면 그리기(ui.js viewSandbox)는 등록된 캐시를 그리기 전 상태로 되돌린다 — 화면이 먼저 만든 캐시를 엔진이 다른 시점 값으로 쓰지 않게(12-19 역대 기록 순위표 사례).
   snap: 지금 상태 떠 두기(안에서 바꾸는 캐시는 한 단계 복사) · load: 되돌리기. 새 모듈 변수는 등록하거나 tests/headless_test.js H7 목록에 이유와 함께 적는다. */
const ENG_CACHES = [];
function engCache(name, snap, load) { ENG_CACHES.push({ name, snap, load }); }
const engCacheSnap = () => ENG_CACHES.map(c => c.snap());
function engCacheLoad(S) { ENG_CACHES.forEach((c, i) => c.load(S[i])); }
const nextId = () => ++G.nid;
const FV = o => { o = clamp(o, 70, 99); return interp(P.FV.map(([a, v]) => [a, Math.log(v)]), o) && Math.exp(interp(P.FV.map(([a, v]) => [a, Math.log(v)]), o)); };
/* 샐러리캡 변동(2026-12-18): 예전엔 해마다 똑같이 7%. 실제 캡은 해마다 다르다 — 2017-18 +5.3% · 18-19 +2.8% · 19-20 +7.1% · 20-21 0%(코로나) · 21-22 +3.0% ·
   22-23 +10.0% · 23-24 +10.0% · 24-25 +3.4%... 실제 순서: 99.093→101.869→109.140→109.140→112.414→123.655→136.021→140.588→154.647→164.961($M). 2023 CBA는 한 해 인상을 10%로 묶고(스무딩),
   새 중계권 계약(2025-26~) 아래 리그 전망은 해마다 7% 안팎. → 인상률 = 7% + N(0, 2%), 2~10%로 자른다(리그 시드 해시, 주 난수 미사용, 평균 7%라 장기 물가 그대로. 2~10% 자르기로 깎이는 몫 +0.06%p 보정). 이 규칙 전에 만든 저장(G.capV 없음)은 예전처럼 해마다 7%.
   사치세·에이프런·최고·최저 연봉·MLE·루키 스케일(2023 CBA: 캡 인상률만큼 함께 오름)은 모두 이 물가를 곱해 따라간다. */
const CAPG_SD = .02, CAPG_MIN = .02, CAPG_MAX = .10;
let PRICE_C = { k: null, a: [1] };
engCache('PRICE_C', () => PRICE_C && { k: PRICE_C.k, a: PRICE_C.a.slice() }, v => { PRICE_C = v; });
const capGrowth = y => (!G || !G.capV ? P.GROW - 1 : clamp(P.GROW - 1 + .0006 + CAPG_SD * (typeof nrmH === 'function' ? nrmH('capg', hsalt(), y) : 0), CAPG_MIN, typeof lbR === 'function' ? lbR('capMax') : CAPG_MAX)) + (typeof lbCapJ === 'function' ? lbCapJ(y) : 0);   /* 새 CBA의 선수 몫(BRI) 변경은 그해 캡을 한 번 올리거나 내린다(labor.js) */   // 시즌 y-1 → y 인상률 (y ≥ 1)
const price = (y) => {          // 시즌 인덱스 y의 물가 (0 = 2026-27). 소수 시즌은 남은 몫을 기대 인상률로
  if (typeof lbSync === 'function') lbSync(); if (!(y > 0)) return Math.pow(P.GROW, y); const k = hsalt() + (G && G.capV ? ':v' : '') + (typeof lbCapKey === 'function' ? lbCapKey() : ''); if (PRICE_C.k !== k) PRICE_C = { k, a: [1] }; const a = PRICE_C.a, n = Math.floor(y);
  while (a.length <= n) a.push(a[a.length - 1] * (1 + capGrowth(a.length))); return n === y ? a[n] : a[n] * Math.pow(P.GROW, y - n); };
function capNews() {   /* 7월 모라토리엄 무렵 새 시즌 캡 확정 발표(실제는 7월 초). G.year가 막 오른 시점에 부른다 */
  if (!G || !(G.year > 0)) return; const g = price(G.year) / price(G.year - 1) - 1, pc = (g * 100).toFixed(1);
  say(`💵 ${seasonLabel()} 샐러리캡 확정: ${mon(capNow())} (전 시즌 대비 +${pc}%). 사치세·에이프런·최고·최저 연봉·예외 금액과 신인 루키 스케일도 같은 비율로 오릅니다`, 'news');
}
const capNow = () => P.CAP * price(G.year);
/* ── 최저 연봉 (2026-27 경력별 표 × 물가, Hoops Rumors·Yardbarker 2026-27 최저 연봉) ──
   경력 3년 이상이 1년 최저 계약이면 캡·페이롤에는 2년차 최저($2.449M)만 잡히고 차액은 리그가 보전(구단 실부담도 같음). 2년 계약은 표 금액 그대로 */
const MIN_SC = [1.357763, 2.185116, 2.449421, 2.537526, 2.625627, 2.845883, 3.066143, 3.286399, 3.506659, 3.524115, 3.876529];
const yosAt = (p, y = G.year) => Math.max(0, (typeof yosOf === 'function' ? yosOf(p) : 0) + (y - G.year));
const minPay = (p, y = G.year) => MIN_SC[Math.min(10, yosAt(p, y))] * price(y);
const minHit = (p, y = G.year, yrs = 1) => (yrs <= 1 && yosAt(p, y) >= 3 ? MIN_SC[2] * price(y) : minPay(p, y));
const raiseOf = p => p && p.rz ? 1 + p.rz / 100 : 1.05;   /* 연봉표 없는 계약의 해마다 인상: 버드 재계약·연장 8%(p.rz), 그 밖 5% */
const isMinSal = (p, y = G.year) => p.sal > 0 && p.sal <= minPay(p, y) * 1.001 + 1e-6;
/* 최저 연봉 예외로 트레이드 영입 가능한 계약(Hoops Rumors: 최저 연봉 예외로 받을 수 없는 선수, 최저 연봉 예외 용어집):
   최저 연봉 예외로 맺을 수 있었던 계약 = 2년 이하 · 남은 해 모두 최저 연봉 이하 · 이전 해에 최저를 넘은 적 없음. 받는 쪽 매칭에서 $0.
   p.mxNo: 이 계약이 3년 이상이었거나 최저를 넘은 해가 있었음(시즌 넘김에서 표시, 계약이 끝나면 지움). 1라운드 루키 스케일 제외 */
function minExcOk(p) {
  if (!p || p.tw || !(p.sal > 0) || p.years > 2 || p.mxNo || (p.rookie && p.pick && p.pick <= 30)) return false;
  for (let i = 0; i < Math.max(1, p.years); i++) { const s = p.sched && p.sched.length > i && Math.abs(p.sched[0] - p.sal) < 1e-6 ? p.sched[i] : p.sal * (i ? Math.pow(raiseOf(p), i) : 1); if (s > minPay(p, G.year + i) * 1.001 + 1e-6) return false; }
  return true;
}
/* ── 트레이드 연봉 매칭·하드캡 (룰_트레이드FA §5, 룰_CBA재정 §4 — 2023 CBA, 2024-25부터) ──
   판정은 거래 뒤 팀 연봉 기준. 거래 뒤 캡 이하 → 매칭 없음 / 1차 에이프런 이하 → max(min(200%+$0.25M, 나간+확장 TPE), 125%+$0.25M) /
   1차 초과 → 100% / 2차 초과 → 100% + 2명 이상 연봉 합산 금지. 하드캡 팀은 거래·서명 뒤 그 에이프런을 넘을 수 없다(리그 연도 동안). */
function matchMax(out, k = price(G.year)) { return Math.max(Math.min(2 * out + .25 * k, out + P.TPEX * k), 1.25 * out + .25 * k); }   /* 구간별: ~$8.85M 200%+$0.25M / ~$35.38M 나간+확장 TPE / 그 위 125%+$0.25M (hoopsrumors TPE 용어집: '200%+$250K와 나간+$7.5M(캡 연동) 중 작은 값'과 '125%+$250K' 중 큰 값) */
/* 하드캡은 리그 연도별로 적는다(2026-12-19 계약 점검): 드래프트 직후 FA 시장 첫날은 아직 G.year가 지난 시즌이라, 그날 MLE·BAE를 쓴 팀의 하드캡이 기록되지 않았다.
   G.hcap = { Y: { 연도: { 팀: 1|2 } } } (예전 저장 { y, t }도 읽는다) */
const hcMap = (y = G.year) => { const H = G.hcap; if (!H) return null; if (H.t && H.y === y) return H.t; return (H.Y && H.Y[y]) || null; };
const hcOf = (t, y = G.year) => { const M = hcMap(y); return (M && M[t]) || 0; };
function hcSet(t, lv, y = G.year) { const H = G.hcap || (G.hcap = { Y: {} }); H.Y = H.Y || {}; if (H.t && H.y != null) { H.Y[H.y] = H.t; delete H.t; delete H.y; }
  for (const k in H.Y) if (+k < G.year - 1) delete H.Y[k]; const M = H.Y[y] || (H.Y[y] = {}); M[t] = M[t] ? Math.min(M[t], lv) : lv; }
const hcLine = (t, k = price(G.year), y = G.year) => { const h = hcOf(t, y); return h === 1 ? P.AP1 * k : h === 2 ? P.AP2 * k : Infinity; };
const hcBlock = (t, add, y = G.year) => payroll(t) + add > hcLine(t, price(y), y) + 1e-6;   /* AI 서명(최저 연봉 포함)이 하드캡을 넘는지 */
/* 예외 사용 장부(2026-12-15 계약 점검, 2023 CBA · Hoops Rumors 2026-27 MLE·BAE 정리): 팀마다 리그 연도별로 쓴 금액을 적는다.
   - 캡 공간으로 영입한 팀(room)은 NT-MLE·TP-MLE·BAE를 잃고 룸 예외(RMLE $9.366M, 최대 3년)만 쓴다.
   - NT-MLE($15.044M, 최대 4년)·TP-MLE($6.064M, 최대 2년)는 한 묶음으로 나눠 쓸 수 있다. 합계가 TP-MLE 금액을 넘으면 1차 에이프런 하드캡, 아니면 2차.
   - BAE($5.477M, 최대 2년): 2년에 한 번(지난 리그 연도에 썼으면 못 씀), 서명 뒤 1차 에이프런 이하, 1차 에이프런 하드캡.
   - 베테랑 미니멈: 최대 2년. 예전에는 MLE를 한 번 쓰면 남은 금액이 사라지고, 캡 공간을 쓴 팀도 NT-MLE를 또 썼고, 우리 MLE는 정규시즌 개막에 다시 생겼다(한 리그 연도에 두 번). */
const BAE_USED_2526 = ['CHA', 'DET', 'LAL', 'UTA', 'WAS'];   /* 2025-26에 BAE를 쓴 팀 → 2026-27(게임 첫해)에는 못 씀(Hoops Rumors) */
function excLed(t, y = G.year) {   /* G.exc[리그 연도][팀] — 최근 2개 연도만 남긴다 */
  const E = G.exc || (G.exc = {});
  if (!E[y]) { E[y] = {}; for (const k in E) if (+k < y - 1) delete E[k];
    if (y > G.year) G.mleUsed = false;   /* 새 리그 연도(오프시즌 FA 시장): 우리 MLE도 새로 */
    else if (y === G.year && G.mleUsed && G.user != null) E[y][G.user] = { room: false, mle: P.NTMLE * price(y), bae: 0, rm: 0 }; }   /* 예전 저장: 이미 MLE를 썼으면 다 쓴 것으로 */
  return E[y][t] || (E[y][t] = { room: false, mle: 0, bae: 0, rm: 0 });
}
function excFree(t, y = G.year) {
  const L = excLed(t, y), k = price(y), baeY = G.baeY || {}, bOk = !L.room && baeY[t] !== y - 1 && !(y === 0 && G.mode === 'real' && typeof ABBR !== 'undefined' && BAE_USED_2526.includes(ABBR[t]));
  return { room: L.room, nt: L.room ? 0 : Math.max(0, P.NTMLE * k - L.mle), tp: L.room ? 0 : Math.max(0, P.TPMLE * k - L.mle), bae: bOk ? Math.max(0, P.BAE * k - L.bae) : 0, rm: L.room ? Math.max(0, P.RMLE * k - L.rm) : 0 };
}
const EXC_YRS = { '캡 공간': 5, '베테랑 미니멈': 2, 'DPE': 1, 'BAE': 2, 'NT-MLE': 4, 'TP-MLE': 2, '룸 예외': 3 };   /* DPE: 장애 선수 예외 — 정규시즌 남은 기간 1년(cbax.js) */
/* 영입 수단 고르기(우리 FA·오퍼시트): 캡 공간 → 미니멈 → BAE(MLE를 아낌) → NT-MLE → TP-MLE → 룸 예외. yrs가 있으면 그 기간을 허용하는 수단만 */
function excPick(t, sal, yrs, pay, hold, y, minS) {
  const k = price(y), F = excFree(t, y), e = 1e-6, C = [];
  if (pay + hold + sal <= P.CAP * k + e) C.push('캡 공간');
  if (minS != null && sal <= minS * 1.001 + e) C.push('베테랑 미니멈');
  if (typeof dpeLeft === 'function' && dpeLeft(t, y) >= sal - e) C.push('DPE');
  if (F.bae >= sal - e && pay + sal <= P.AP1 * k + e) C.push('BAE');
  if (F.nt >= sal - e && pay + sal <= P.AP1 * k + e) C.push('NT-MLE');
  else if (F.tp >= sal - e && pay + sal <= P.AP2 * k + e) C.push('TP-MLE');
  if (F.rm >= sal - e) C.push('룸 예외');
  const ok = C.filter(h => !(yrs > EXC_YRS[h]));
  if (ok.length) return { how: ok[0], yrsMax: EXC_YRS[ok[0]] };
  if (C.length) return { how: null, msg: `${C.map(h => `${h} 최대 ${EXC_YRS[h]}년`).join(', ')} — ${yrs}년 계약은 이 수단으로 맺을 수 없습니다.` };
  return { how: null };
}
function excUse(t, how, sal, y = G.year) {
  const L = excLed(t, y), k = price(y);
  if (how === '캡 공간' || how === 'room') L.room = true;
  else if (how === 'BAE' || how === 'bae') { L.bae += sal; (G.baeY || (G.baeY = {}))[t] = y; hcSet(t, 1, y); }
  else if (how === 'NT-MLE' || how === 'TP-MLE' || how === 'ntmle' || how === 'tpmle') { L.mle += sal; if (t === G.user) G.mleUsed = true; hcSet(t, L.mle > P.TPMLE * k + 1e-6 ? 1 : 2, y); }
  else if (how === '룸 예외' || how === 'rmle') L.rm += sal;
  else if (how === 'DPE' && typeof dpeUse === 'function') dpeUse(t, sal);
}
function tradeMatchErr(t, inS, outS, nOut, payAfter, maxOut = outS, inAll = inS) {   /* t가 inS(매칭용 — 최저 연봉 예외 영입 제외)를 받고 outS(nOut명, 그중 최고 연봉 maxOut)를 보낸 뒤 연봉 payAfter — 위반이면 사유, 아니면 null. 하드캡은 최저 연봉 영입도 포함(inAll) */
  const k = price(G.year), e = 1e-6;
  if (payAfter > hcLine(t, k) + e && inAll > outS + e) return `${ABBR[t]}는 이번 시즌 ${hcOf(t) === 1 ? '1차' : '2차'} 에이프런 하드캡이 걸려 있어 거래 뒤 ${fmt(hcLine(t, k))}를 넘을 수 없습니다`;
  /* 합산 금지: 2차 초과 팀은 보내는 선수 한 명의 연봉으로 감당되지 않는 연봉을 받을 수 없다(두 명 이상을 묶어 맞추는 것 자체가 금지 — 받는 연봉이 보내는 합보다 적어도) */
  if (payAfter > P.AP2 * k + e && nOut >= 2 && inS > maxOut + e) return `${ABBR[t]}: 거래 뒤 2차 에이프런 초과 팀은 2명 이상 연봉을 묶어 받을 수 없습니다(합산 금지)`;
  if (payAfter <= P.CAP * k + e || inS <= outS + e) return null;
  if (payAfter > P.AP1 * k) return `${ABBR[t]}: 거래 뒤 1차 에이프런 초과 팀은 보낸 연봉(${fmt(outS)})보다 많이 받을 수 없습니다(받는 ${fmt(inS)})`;
  const mx = matchMax(outS, k); return inS > mx + e ? `${ABBR[t]}: 받는 연봉 ${fmt(inS)}가 매칭 한도 ${fmt(mx)}(보낸 ${fmt(outS)} 기준)를 넘습니다` : null;
}
function hcAfterTrade(t, inS, outS, payAfter, outL = []) {   /* 거래 뒤 캡 위 팀: 보낸 연봉보다 많이 받음 → 1차 에이프런 하드캡 / 2명 이상 연봉을 묶어(가장 큰 한 명 연봉보다 많이) 받음 → 2차 에이프런 하드캡(합산, CBA Art. VII) */
  const k = price(G.year), e = 1e-6; if (payAfter <= P.CAP * k + e || inS <= e) return;
  const sal = p => typeof tradeSal === 'function' ? tradeSal(p) : p.sal, L = outL.filter(p => sal(p) > 0), mx = L.reduce((a, p) => Math.max(a, sal(p)), 0);
  if (inS > outS + e) hcSet(t, 1); if (L.length >= 2 && inS > mx + e) hcSet(t, 2); }
const seasonLabel = (y = G.year) => (2026 + y) + '-' + String((27 + y) % 100).padStart(2, '0');
const allPlayers = () => Object.values(G.teams).flat();
const payroll = t => G.teams[t].reduce((a, p) => a + p.sal, 0) + (typeof deadOf === 'function' ? deadOf(t) : 0) + (typeof incCap === 'function' ? incCap(t) : 0);   // 데드캡·달성 가능성 높은 수상 보너스(awards.js) 포함
const fmt = x => '$' + x.toFixed(1) + 'M';

function usgCeil(ovr, arch) { return clamp(.175 + (ovr - 70) * .006 + usgBonus(arch) + gauss(0, .02), .14, .36); }
function pUsgCeil(p) { return p.usgVis + p.latent; }
/* 신인·2년차 슈팅 비중과 효율(설계 추정). 생성 유망주의 usgVis·ts는 정점 기준이라 입단 첫해부터 전성기 비중을 가졌다.
   경력: 1년차 ×.84, 2년차 ×.93, 3년차부터 1. 팀 상황(직전 시즌 승수): 25승 이하 +.05·38승 이하 +.025(약팀은 기회·그린라이트), 52승 이상 −.03(강팀은 역할 제한).
   나이: 19세 이하 −.02(덜 다듬어짐), 22세 이상 +.02(완성형), 2년차는 절반. 효율(TS): 1년차 −.03, 2년차 −.012.
   실존 선수(p.real)는 실제 기록에 이미 반영돼 제외. 난수 미사용. */
const rkExp = p => p.real || p.draftYear == null ? 9 : G.year - 1 - p.draftYear;
function rkUsgMul(p, t) {
  const e = rkExp(p); if (e < 0 || e >= 2) return 1; const w = G.wins && G.wins[t] != null ? G.wins[t] : 41;
  const sit = w <= 25 ? .05 : w <= 38 ? .025 : w >= 52 ? -.03 : 0, age = p.age <= 19 ? -.02 : p.age >= 22 ? .02 : 0;
  return (e === 0 ? .84 : .96) + (e === 0 ? sit + age : (sit + age) * .5);   // 2년차 .93→.96: 2년차 도약을 키우고 3년차 계단을 줄임(2년차 성장 곡선 점검)
}
/* 신인왕 득점 보정: 1년차(·2년차 약하게) 슈팅 비중이 무릎값을 넘으면 넘는 몫을 줄인다(상위 신인만 영향). 목표: 신인왕 평균 득점 17~19점
   (참고 Basketball-Reference NBA Rookie of the Year 수상자 최근 10명 평균 17.3점·20명 18.0점, 2026-12-10 열람). 무릎·기울기는 설계 추정. */
const RK_UKNEE = [.26, .25], RK_USLOPE = [.6, .75], RK_UROOM = .04;   /* 1년차 무릎 .24 → .26(2026-12-12 포제션 엔진: 신인 효율이 득점에 그대로 반영돼 신인왕 평균 15.5점 → 16.2점, 16시즌) · 1년차 .22/.5 → .24/.6: 부상 기준 변경 뒤 신인왕 평균 15.4점으로 내려가 다시 맞춤(16시즌 16.0점, 20점+ 신인 시즌당 0.2명) */
function rkUsgCap(p, u) { const e = rkExp(p); if (e < 0 || e >= 2) return u; const k = RK_UKNEE[e]; return u > k ? k + (u - k) * RK_USLOPE[e] : u; }
const rkTs = p => { const e = rkExp(p); return e === 0 ? .03 : e === 1 ? .006 : 0; };

function talentAdj() {   // 장기 밸런스: 리그 상위 재능 수가 문서 목표(sim/REPORT.md 84+ 25~40·91+ 3~8)에서 멀어지면 다음 클래스 강도를 소폭 보정(±3). 난수 미사용, 세계 생성 규칙(AI·화면 비공개)
  if (!G || !G.teams || !G.teams[0]) return 0; let n84 = 0, n91 = 0, pipe = 0;
  for (const t in G.teams) for (const p of G.teams[t]) { if (p.ovr >= 84) n84++; if (p.ovr >= 91) n91++; else if (p.age <= 24 && p.peak >= 86) pipe++; }   /* 성장 중인 고잠재 유망주도 곧 올라올 재능으로 센다(입단 OVR 압축 뒤 84+ 도달이 늦어져 가중 .5→.8, 목표 33→35: 시드 11·22·33 20시즌 비교로 문서 목표 25~40 이탈 시즌 13→10/48)(보정 지연에 따른 과보정 방지). 2026-12-11 성장 곡선 문서 대조(정점 유지 26~29·개발기 앞당김)로 스타가 늘어 목표 35→32: 시드 11·22·33 20시즌 84+ 평균 38.4→35.0(이전 빌드 33.3) */
  return clamp((32 - n84 - pipe * .8) * .08 + (5.5 - n91 - pipe * .15) * .2, -2.5, 2.5);
}
/* 생성 포지션 비율(2026-12-12): 신체 프로필을 고르게 뽑으면 가드형 프로필이 많아 PG 36%·PF 4%가 나왔다(실제 2022~26 지명 선수 PG 15·SG 28·SF 23·PF 17·C 17%).
   등급별로 프로필 가중치를 반복 비례 맞춤으로 정해 기대 포지션 비율을 실제에 맞춘다(가중치 0.25~4배 안, 주 난수 호출 수 불변) */
const GEN_POS_T = { PG: .15, SG: .28, SF: .23, PF: .17, C: .17 };
let DPT_W = null;
function dptW(tier) {
  if (!DPT_W) { DPT_W = {}; const R = archReal().pos, PS = Object.keys(GEN_POS_T);
    const av = c => { const L = (ARCH_POS[c] || posOf(c)).split('/'), w = L.map(q => ((R[c] || {})[q] || 0) + 1), T = w.reduce((a, b) => a + b, 0), o = {}; L.forEach((q, i) => o[q] = w[i] / T); return o; };
    for (const T of ['SS', 'AS', 'RP']) { const L = DPTIER[T], V = L.map(d => { const o = {}; d[4].forEach((c, i) => { const a = av(c); for (const q in a) o[q] = (o[q] || 0) + [.55, .30, .15][i] * a[q]; }); return o; });
      let w = L.map(() => 1);
      for (let it = 0; it < 60; it++) { const W = w.reduce((a, b) => a + b, 0), mix = {}; PS.forEach(q => mix[q] = V.reduce((a, v, k) => a + w[k] * (v[q] || 0), 0) / W);
        w = w.map((x, k) => clamp(x * PS.reduce((a, q) => a + (V[k][q] || 0) * GEN_POS_T[q] / Math.max(1e-6, mix[q]), 0), .25, 4)); }
      DPT_W[T] = w; } }
  return DPT_W[tier];
}
function makeClass(year) {
  const shock = gauss(0, 1.4) + talentAdj(), pool = [];
  for (let i = 0; i < 140; i++) {
    const age = wpick(P.AGE_P, P.AGE_W);
    let ceil = 61.5 + 29.5 * beta(1.8, 4.1) + (21 - age) * .9 + shock;
    if (rnd() < .21) ceil += (rnd() < .5 ? -1 : 1) * uni(6, 16);
    const tier = ceil >= 86 ? 'SS' : ceil >= 77 ? 'AS' : 'RP';
    const dp = wpick(DPTIER[tier], dptW(tier)); const [, dname, bust, steal, cands] = dp;
    const YO = c => age > 22 && c === 'RP-15';   /* 미완의 운동능력은 22세 이하만(2026-12-12) */
    let arch = wpick(cands, [.55, .30, .15]); if (YO(arch)) arch = cands.find(c => !YO(c)); const rest = cands.filter(c => c !== arch && !YO(c));
    const arch2 = rnd() < .4 ? pick(rest) : null;
    const injP = .14 * bust / MEAN_BUST, bloomP = .10 * steal / MEAN_STEAL;
    let loss = Math.max(0, gauss(3.7, 1.9)); const r = rnd();
    let medH = 0; if (r < injP) { const li = uni(5, 14); loss += li; medH = li >= 9.5 ? 2 : 1; } else if (r < injP + bloomP) loss -= uni(3, 9);   // medH: 숨은 부상 이력(정점 손실 원인) — 메디컬 검사로 일부만 드러난다(combine.js). 난수 호출 수 불변
    const id = nextId();
    /* 지명 뒤 발달의 불확실성(2026-12-15, 실제 드래프트 결과 분포 보정): 정점의 일부는 드래프트 때 아무도 볼 수 없다.
       공개 관측(ceil·tc)과 무관한 숨은 발달 편차 N(0,4) + 늦게 피는 선수 5%(+5~12)를 더하고, 리그 전체 재능 분포가 그대로이도록 정점 편차를 0.88배로 줄인다.
       근거: 1989~2019 드래프트 올스타 배출(1순위 63%, 로터리 25.7%, 15~30순위 7.8%, 2라운드 2.5%, 요키치 41·버틀러 30·그린 35순위 등) — 보정 전 게임은 15순위 이후 스타가 실제의 1/3이었다. 해시라 주 난수열 불변 */
    const DEV_MU = 66.2 + shock, hk = i + ':' + ceil.toFixed(5), dev = nrmH('dev', year, hk) * 4 + (hrand('lb', year, hk) < .05 ? 5 + 7 * hrand('lba', year, hk) : 0) - .425;   // 해시 키는 순번·상한(같은 난수 상태면 같은 결과, id 카운터와 무관)
    /* 지명 뒤 성장 폭(2026-12-18 긴 시즌 점검): 종전 식은 정점 − 입단 OVR이 평균 0~4라 4~30순위가 뽑힐 때 이미 정점 근처였다(지명 후 5년 성장 +2.8, 19~22세 연 +1 — §55 정본 +2.2의 절반).
       입단 OVR(raw)은 실제 2K 루키 수준과 맞아 그대로 두고 정점만 올린다. 일괄로 올리면 15시즌 뒤 85+가 29 → 52명, 80+가 97 → 125명으로 불어서, 정점 70 이하만 +3 · 76 이상은 0(벤치급 버스트가 로테이션으로 크고 스타·주전 수는 그대로) */
    const pk0 = DEV_MU + (ceil - loss - DEV_MU) * .88 + dev, da = DEV_ADD * clamp((76 - pk0) / 6, 0, 1); let peak = pk0 + da + TOP_ADD * clamp((pk0 - 80) / 5, 0, 1); const raw = ceil - P.GAP[age] + gauss(0, 2), overseas = rnd() < .15;
    /* 입단 즉시 리그 상위권이 되는 것을 막는 압축(설계 추정): 79 초과분은 40%만 반영. 정점(peak)은 그대로라 27세까지의 성장으로 따라잡는다. 난수 호출 수 불변 */
    const now = raw > P.RK_KNEE ? P.RK_KNEE + (raw - P.RK_KNEE) * P.RK_SLOPE : raw;
    /* 최상위·로터리 버스트(2026-12-19 사용자 요청 "최상위 픽 버스트 좀 더, 로터리도 조금"): 상한이 높은 유망주 중 일부는 숨은 이유(부상 후유증·성장 정체·적응 실패)로 거의 크지 못한다.
       실제 예: 앤서니 베넷·하심 타비트(1·2순위), 그렉 오든(부상). 공개 관측(상한·현재)은 그대로라 드래프트 전에는 보이지 않는다. 해시라 주 난수열 불변 */
    if (ceil >= 77 && hrand('tbust', year, hk) < (ceil >= 82 ? .08 : .10)) { const ref = raw > TB_KNEE ? TB_KNEE + (raw - TB_KNEE) * TB_SLOPE : raw; peak = Math.min(peak, ref + 1.5 * hrand('tbusta', year, hk) - .5); }   /* 기준 = 기본 압축값의 입단 OVR(압축 상수를 바꿔도 정점은 그대로 — rookiebal B0) */
    const sig = P.EST_SIG[age] + (overseas ? 2 : 0);
    const vis = BOARD_DEV * nrmH('dev', year, hk) * 4, ec = ceil + vis + (gauss(0, sig) + gauss(0, 5)) * P.BOARD_NZ, en = now + gauss(0, sig * .6);   /* 공개 빅보드 = 30개 구단 관측의 합의라 한 구단 관측(scouting.js aiView, 오차 sig×0.33~0.6)보다 나쁘지 않다(예전엔 오차가 훨씬 커서 빅보드만 따르는 1~3순위가 4~10순위보다 못했다) */
    const board = .5 * ec + .35 * en + .15 * (en + (age - 20) * 2.5) - (age - 20) * (P.BOARD_AGE || 0);
    const lat = rnd() < .22 ? uni(.04, .09) : 0;
    pool.push({ id, name: mkName(), age, ovr: now, peak, tc: ceil + vis, sig, dp: dname, arch, arch2, est: en, estCeil: ec, board, en0: en, usgVis: usgCeil(peak, arch) - lat * .3, uo: peak, latent: lat,
      ts: .555 + (peak - 78) * .002 + gauss(0, .02), medH, draftYear: year, team: null, sal: 0, years: 0, rookie: false, hist: [], flag: [], avail: 1, overseas, maxOvr: now, pick: null,
      usg: 0, mpg: 0, ppg: 0, lastPpg: null, lastUsg: null, lastMpg: null, roleBoost: 0, ss: null, mood: 70, m: 1, _da: da, _raw: raw, _bR: board + .5 * (raw - now), _tz: nrmH('tln', year, hk) });
    const q = pool[pool.length - 1]; q.gpos = genPos(q); if (overseas) natName(q, year, hk);
  }
  pool.sort((a, b) => b.board - a.board);
  /* 2라운드·미지명 유망주 성장 보정 제거(2026-12-19, 사용자 결정 "유망주 보정은 빼"): 위 DEV_ADD(정점 76 이하 +최대 3)는 빅보드 30위 안(1라운드 후보)에만 남기고 30~45위에서 0까지 줄인다(늦은 1라운드 지명은 빅보드 30위 밖에서도 나온다 — 30위에서 바로 끊으면 21~30순위 버스트 45 → 51%, 2시드).
     4시드 × 15시즌: 5~10년차 로스터 2라운더 49.5명(실제 40), 8~12년차 2라운더 30명(실제 16), 데뷔 연차별 72+ 인원이 실제보다 35~40% 많아 시즌 시작 때 남는 72+ FA 74명(실제 약 20)이었다.
     1라운드까지 빼면 21~30순위 72+가 실제보다 적어지고 버스트 45 → 53%(1시드)라 1라운드는 그대로 둔다. 정점이 바뀐 만큼 공개되지 않는 사용량 천장·효율 기대값도 같이 맞춘다(난수 미사용) */
  /* 빅보드 45위 밖은 30개 구단 합의가 훨씬 덜 정확하다(2026-12-19): 하위권은 워크아웃·인터뷰가 적어 2라운드 지명과 미지명의 실제 재능이 크게 겹친다.
     실제 시작 로스터 5~10년차: 2라운더 40명·미지명 44명(선수당 잔류는 2라운더가 미지명의 약 2배). 게임은 2라운더 49명·미지명 37명(약 3.5배)이었다.
     45위 밖 빅보드 점수에 N(0, 7)을 더하고(45위 점수는 넘지 않게, 동점 없이) 다시 줄 세운다 — 1~45위 순서는 그대로(35위부터 섞으면 21~30순위 지명 후보 범위에 들어가 21~30순위 주전 비율이 34 → 24%로 떨어졌다, 2시드). 4시드 × 15시즌: 2라운드 5~10년 잔류 29.0 → 25.3%, 남는 72+ FA 49 → 44명. 해시라 주 난수열 불변 */
  { const cut = pool[TL_K - 1].board - .01; for (let k = TL_K; k < pool.length; k++) { const b = pool[k].board + TL_SD * pool[k]._tz; pool[k].board = b <= cut - .5 ? b : cut - .5 * Math.exp(-(b - cut + .5)); }   /* 45위 값 근처는 부드럽게 눌러 같은 값(동점)이 생기지 않게 */
    const tail = pool.slice(TL_K).sort((a, b) => b.board - a.board); pool.splice(TL_K, tail.length, ...tail); }
  for (const p of pool) delete p._tz;
  { const rk = new Map(pool.slice().sort((a, b) => b._bR - a._bR).map((p, i) => [p, i]));   /* 순위는 입단 OVR 압축(RK_KNEE) 전 값으로 매긴 빅보드 점수 — 압축과 무관하게 같은 선수가 같은 정점을 갖는다(rookiebal B0) */
  pool.forEach(p => { const da = (p._da || 0) * clamp((rk.get(p) - LATE_RK) / LATE_W, 0, 1), raw = p._raw; delete p._da; delete p._raw; delete p._bR; if (!da) return; const np = Math.max(raw, p.peak - da), dd = p.peak - np; if (dd <= 0) return;
    p.peak = np; p.uo = np; p.usgVis = clamp(p.usgVis - dd * .006, .14 - p.latent * .3, .36); p.ts -= dd * .002; }); }   /* usgCeil 기울기만큼(난수 없이 — 주 난수열 불변) */
  return pool;
}
function refineScout(cls, m) {   // 시간이 지날수록(m↓)·담당 스카우트가 붙을수록 추정 오차가 줄어든다. 노이즈는 선수별 고정(재배치로 리롤 불가)
  if (G) G.scoutT = m;
  for (const p of cls) { if (p.drafted) continue; if (p.z1 === undefined) { p.z1 = gauss(0, 1); p.z2 = gauss(0, 1); p.z3 = gauss(0, 1); }
    const mm = m * (typeof regMult === 'function' ? regMult(regOf(p)) : 1); p.m = mm; p.est = p.ovr + p.z1 * p.sig * .6 * mm; p.estCeil = p.tc + p.z2 * p.sig * mm + p.z3 * 5 * mm; }
  if (typeof scoutApply === 'function' && G && G.scouts) scoutApply(cls, m);   // 스카우트별 보고서·전문분야·성향 반영 (scouting.js)
}
function makeFiller(t, ovr) {
  const o = ovr || uni(67, 72), arch = 'RP-13';
  const p = { id: nextId(), name: mkName(), age: Math.floor(uni(23, 30)), ovr: o, peak: o, tc: o, sig: 1, dp: '-', arch, arch2: null, est: o, estCeil: o, board: 0, usgVis: 0, latent: 0, ts: .54, pick: null, draftYear: -1, team: t,
    sal: P.MINSAL * price(G.year), years: 1, rookie: false, hist: [], flag: [], avail: 1, overseas: false, maxOvr: o, usg: 0, mpg: 0, ppg: 0, lastPpg: null, lastUsg: null, lastMpg: null, roleBoost: 0, ss: null, mood: 70, m: 1 };
  p.usgVis = usgCeil(o, arch); p.gpos = genPos(p); return p;
}

// ── 성장·계약가치 ──
/* 나이별 기대 OVR 변화 — 룰_선수시스템 §55 [정본 성장·쇠퇴표]. 29세+ 쇠퇴는 2026-12-13 실제 기록에 맞춰 완화:
   32세+ 20점 선수의 다음 시즌 득점 변화가 실제 약 −1.5~−2점(2021-22~2025-26, 26명)인데 게임은 −3.7점, 35세+ 출전 선수가 6시즌 만에 20명 → 5명으로 줄었다(실제 해마다 10~20명).
   시장 제안(marketOffer) 계약 가치·개인 트레이너 쇠퇴 감속(staff.js)도 이 값을 쓴다. */
/* 29세+ 기대 변화(2026-12-18 긴 시즌 점검): 정본표 값을 그대로 쓰면 시설·코치 훈련 보너스·성장 이벤트·평균 회귀가 더해져 리그 안 실제 변화가 표보다 0.2~0.5 완만했다
   (4시드 × 15시즌: 30세 −0.26·32세 −0.62·33세 −0.79 — 표 −0.5·−1.0·−1.3). 리그 평균이 표와 같아지게 보정한 값이다 */
const driftExp = a => a <= 22 ? 2.2 : a <= 25 ? 1.0 : a <= 26 ? .5 : a <= 28 ? 0 : a <= 29 ? -.3 : a <= 30 ? -.65 : a <= 31 ? -.95 : a <= 32 ? -1.25 : a <= 33 ? -1.6 : a <= 34 ? -2.0 : a <= 35 ? -2.4 : a <= 36 ? -3.1 : a <= 37 ? -3.8 : -4.8;
const DEV_ADD = 3, LATE_RK = 30, LATE_W = 15, TL_K = 45, TL_SD = 7;   /* 2026-12-19 시험: 2.2로 줄이면 리그 80+ 87명·남은 FA 54명으로 좋아지지만 11~20순위 버스트 28 → 38%, 1~3순위 올스타 52 → 45%(4시드) — 드래프트를 망가뜨려 그대로 둔다 */
/* 스카우트가 보는 숨은 발달(2026-12-19): 지명 뒤 발달 편차 N(0,4) 중 절반은 인터뷰·워크아웃·성장 추세로 30개 구단 합의(빅보드·관측 상한 tc)에 드러난다(늦게 피는 5%는 그대로 숨음).
   될 선수가 더 높은 순번에 뽑혀 1~3순위 올스타 40% → 50%(실제 1989~2019 1순위 63%·2~3순위 40~45%), 5~10년차 2라운더 로스터 잔류 29% → 27%(실제 시작 로스터 22%·버클리 분석 약 20%) */
const BOARD_DEV = .5;
const TB_KNEE = P.RK_KNEE, TB_SLOPE = P.RK_SLOPE;   /* 숨은 버스트 정점 기준(입단 압축 기본값) */
const TOP_ADD = 1.5;   /* 클래스 최상위(정점 80+)는 최대 +1.5(85+에서): 3시드 × 15시즌 1~3순위 올스타가 28%로 실제(1989~2019 1순위 63%)의 절반이었다. +2.5는 15시즌 뒤 85+ 42명·90+ 16명(실제 27·7)으로 불어서 1.5 + 스타 쇠퇴 강화로 85+ 34·90+ 11, 1~3순위 올스타 40% */
/* 늦게 크는 선수(대기만성형, 2026-12-18): 약 8%는 개발 곡선이 2년 늦다 — 26세에 멈추지 않고 28세까지 크고, 24세에 정점이 2~5 더 열린다.
   실제 예: 지미 버틀러(30순위, 25세 기량발전상)·파스칼 시아캄·프레드 밴블릿·제일런 브런슨(25~27세 도약). 빈도는 설계 추정(30세 전후 반등은 growev.js 따로) */
const lateShift = p => hrand('lbl', p.id) < .08 ? 2 : 0;
/* 오래 잘하는 선수(장수형, 2026-12-19 사용자 요청 "커리·듀란트·르브론처럼 30대 후반·40대까지 잘하는 선수"): 약 7%는 하락이 4년 늦고 높은 OVR 가중 하락도 받지 않는다(하락 ×0.75).
   실제 시작 때 34세+ OVR 80+로 남아 있는 선수(르브론·커리·듀란트 등)는 이미 증명된 장수형이라 real.js가 표시한다(p.durR).
   실제: 시즌 시작 리그(2026-27) 35세+ OVR 80+ 7명·85+ 2~3명, 32~34세 80+ 6~8명 — 긴 시즌 측정에서 이 수준을 본다 */
const durable = p => !!(p.durR || hrand('dur', p.id) < .07 || ((p.maxOvr || 0) >= 88 && hrand('trait', p.id, 'work') >= .6 && hrand('dur2', p.id) < .35));   /* 커리어 최고 88+·성실한 스타의 35%는 장수형(르브론·커리·듀랜트처럼 35세+ 80+): 2026-12-19, 35세+ 80+ 2.7 → 4명(실제 7, 장기 평균 4~5) */
const DRIFT_SD = a => a <= 29 ? .8 : a <= 32 ? 1.1 : a <= 35 ? 1.5 : 2.0;
/* 쇠퇴 시작 나이 보정(§55 쇠퇴 가속·방어): 성실성 S + 멘탈 S → +2세, 성실성 D/F → −2세. 성실성=workEthic, 멘탈은 인내 성향(pat)으로 근사(설계 추정) */
const declineShift = p => { const we = hrand('trait', p.id, 'work'); return we >= .85 && hrand('trait', p.id, 'pat') >= .6 ? 2 : we < .15 ? -2 : 0; };
/* 잠재까지 남은 차이 중 올해 메우는 비율: 18~22세 개발기에 앞당겨(§55 루키 연차표·§유망주 개발 곡선 "18~20 폭발적") 25~26세에 정점 도달 — 설계 추정 */
const growFrac = a => a >= 26 ? 1 : Math.min(1, 2.2 / Math.max(1, 27 - a));   /* 2026-12-18: 1.8 → 2.2 — 상위 유망주가 23~25세에 거의 정점(실제 23~25세 상위 30명 83.5 = 26~28세 83.3, 게임은 81.5) */
/* 출전 시간과 성장(룰_팀운영 개발 트리거: 30분+ 최적화 · 20분 미만 벤치 결박 −2): 24세 이하·건강했던 시즌만.
   v3 잠재(PEAK)가 기회를 이미 일부 반영하므로 문서 폭(−2)의 1/4 수준으로 줄인 설계 추정 */
function minutesRb(p) { if (p.age > 24 || !(p.avail >= .9)) return 0; const m = p.mpg || 0; return m >= 30 ? .5 : m >= 24 ? .25 : m < 12 ? -.5 : 0; }
/* §75-A 예외: 24세 이하는 올스타 휴식기에 OVR ±1 (그해 오프시즌 성장의 일부를 앞당긴 것 — 오프시즌 성장에서 같은 만큼 뺀다, 연간 총량 불변).
   기대 성장(잠재까지 남은 폭 × 나이별 비율)이 1 이상이면 min(60%, 35% × 기대 성장) 확률로 +1, −1 이하면 30%로 −1. 20경기 이상 출전 선수만. 해시 난수(주 난수열 불변) */
function midU24() {
  for (const t in G.teams) for (const p of G.teams[t]) { if (p.age > 24 || (p.midG && p.midG.y === G.year) || !p.ss || p.ss.g < 20) continue;
    const ex = (p.peak - p.ovr) * growFrac(p.age), u = hrand('u24', hsalt(), G.year, p.id), d = ex >= 1 && u < Math.min(.6, .35 * ex) ? 1 : ex <= -1 && u < .3 ? -1 : 0; if (!d) continue;
    p.ovr = Math.min(99, p.ovr + d); p.est += d * .5; p.midG = { y: G.year, v: d }; p.maxOvr = Math.max(p.maxOvr, p.ovr);
    if (+t === G.user) say(`[성장] ${p.name} — 올스타 휴식기 ${d > 0 ? '눈에 띄는 성장' : '정체 기미'} (코칭스태프 평가)`, 'news'); }
}
/* 잠재력 돌파(룰_선수시스템 §55): 27세 이하, OVR ≥ 잠재의 95%, 성실 S(work ≥ .85)·인내(pat ≥ .6): 10% → 잠재 +2~4. 해시 난수(주 난수열 불변), 세이브마다 다름(hsalt).
   브레이크아웃·소포모어 슬럼프·3년차 도약·멘토링은 growev.js(gevStep)가 맡는다 — 2026-12-12 합치기에서 한쪽으로 통일(두 벌이 겹치면 성장이 두 번 붙는다). */
function cbEvt(p) {
  const o = p.ovr - (p.midG && p.midG.y === G.year ? p.midG.v : 0);   /* 올스타 휴식기에 앞당긴 성장분(midU24)은 빼고 판정 */
  if (p.draftYear === G.year || p.age > 29 || o < p.peak * .93) return null; const u = k => hrand('gev', k, hsalt(), G.year, p.id), w = hrand('trait', p.id, 'work');
  const pr = w >= .85 && hrand('trait', p.id, 'pat') >= .6 ? .1 : w >= .7 ? .05 : w >= .6 ? .025 : 0;   /* 2026-12-13 넓힘: 29세까지 · 잠재 93% · 성실 A 5%·B+ 2.5%(종전 S·인내만 10%) — 설계 추정 */
  return pr && u('cb') < pr ? { k: 'cb', v: 2 + Math.floor(u('cbv') * 3) } : null;
}
function grow(p, rb = 0, mrb = 0) {
  if (p.motiv && p.motiv.n > 0) { rb += p.motiv.v * .035; p.motiv.n--; }   /* 슬라이드 반발 심리(press.js): 첫 두 오프시즌 성장에 소폭 가산 */
  if (p.slRb) { rb += p.slRb; p.slRb = 0; }   // 서머리그 성장 보너스 (summer.js, 1회)
  const a = p.age, ev = G && G.year != null ? cbEvt(p) : null; let step, cbAdd = 0;
  if (ev) { p.peak += ev.v; if (a > 26 + lateShift(p)) cbAdd = ev.v * .5; }   /* 27세+는 잠재가 성장을 이끌지 않으므로 돌파분 절반을 바로 OVR에 */
  if (typeof gevPot === 'function' && G && G.year != null) gevPot(p);
  const ls = lateShift(p), fr = growFrac(a - ls);   /* 그해 남은 폭을 메우는 비율 (늦게 크는 선수는 2년 늦게) */
  if (ls && a === 24 && !p.lbG) { p.lbG = 1; p.peak += 2 + 3 * hrand('lbla', p.id); }
  if (a <= 26 + ls) step = (p.peak - p.ovr) * fr + gauss(0, 1.0);
  else { const du = durable(p) && a >= 29, ad = a - declineShift(p) - (du ? clamp(a - 28, 0, 4) : 0);   /* 장수형 효과는 29세부터 서서히(30대 초 4년까지 늦춤) — 20대 후반부터 늦추면 90+가 9 → 14명으로 늘었다 */ let d = driftExp(Math.max(27, ad)); if (d < 0 && p.flag.includes('major_inj')) d *= 1.5;   /* 큰 부상 경험: 쇠퇴 ×1.5(§55) */
    if (d < 0) d *= du ? (a <= 34 ? .75 : 1) : clamp(1 + (p.ovr - 74) / 9, .6, 2.4);   /* 장수형도 35세부터는 완화 배수 없이(나이만 최대 4년 늦게) — 35세+ 평균 변화가 −1.4로 너무 완만했다(growth_test G5, 실제 −1.5 이하) */
    if (!du && ad >= 27 && ad <= 33) d -= .35 * clamp((p.ovr - 78) / 6, 0, 1); if (!du && ad >= 29 && ad <= 32) d -= .5 * clamp((p.ovr - 77) / 6, 0, 1); if (!du && d < 0 && ad >= 28) d *= .7 + 1.1 * hrand('dsp', p.id);   /* 2026-12-19: 장수형이 아닌 선수는 29~32세에 더 빠지고, 쇠퇴 속도가 선수마다 0.7~1.8배로 넓다(한 곡선으로는 30대 초 80+를 줄이면 35세+ 장수 꼬리도 사라졌다). 4시드: 30~31세 80+ 17.8 → 16.5, 32~34세 11.3 → 9.5(실제 12·8) */   /* 스타는 27세부터 조금씩(2026-12-19): 실제 2K 80+ 인원은 25~26세에 가장 많고 27세부터 줄어든다. 없을 때 15시즌 뒤 29~31세 상위 30명이 26~28세보다 높았다(86.1 대 83.6, 실제 82.5 대 83.3). 넣은 뒤(4시드) 85+ 42 → 34(시작 27), 90+ 16 → 9.6(시작 7), 32~34세 80+ 20 → 13 */   /* 높은 곳에서 더 떨어진다(2026-12-18 긴 시즌 점검, 2026-12-19 강화: 32~34세 OVR 80+가 15시즌 뒤 20명 → 15명, 실제 시작 7~8명): OVR 74는 표 그대로, 80이면 ×1.67, 86이면 ×2.33, 87+ ×2.4(상한) — 일정 비율 하락이면 15시즌 뒤 32~34세 상위 30명이 실제보다 6 높았다(29~31세 대비 실제 −4.9, 게임 −1.3) */
    /* 27세+: 해마다의 출렁임(z·부진한 오프시즌)은 누적되지 않고 0.6씩 이어지다 사라진다(AR(1), 2026-12-12). 평균 변화 = 나이 곡선 그대로,
       연간 변화 표준편차 = DRIFT_SD 그대로(z 표준편차 ×0.9). 종전 무작위 보행은 5시즌에 편차가 √5배로 쌓여 상위 꼬리가 부풀었다(85+ 52 → 73명, 8시드).
       인원 상한은 없다: 실제처럼 좋은 해·나쁜 해가 다음 해로 일부만 이어질 뿐이다. */
    const z = gauss(0, DRIFT_SD(Math.max(27, ad)) * .9), r0 = p.rw || 0; step = d + z - .4 * r0; p.rw = .6 * r0 + z; }
  if (a <= 26 + ls && step > 0 && p.avail < .5) step *= .5;
  if (mrb > 0) step += Math.min(mrb, Math.max(0, p.peak - p.ovr - step)); else step += mrb;   /* 출전 시간: 잠재까지 가는 속도만 바꾼다(잠재 상향 없음) */   /* 부상 시즌: 성장 50% 감소(룰_팀운영 개발 트리거) */
  if (rnd() < .07) { step -= 2; if (a > 26 + ls) p.rw = (p.rw || 0) - 2; }   /* 부진한 오프시즌(27세+는 위 출렁임에 포함돼 이후 회복). 큰 부상은 시즌 중 부상 모델(§54)이 따로 낸다 */
  step += rb + (typeof facGrow === 'function' ? facGrow(p) : 0) + (typeof stfGrow === 'function' ? stfGrow(p) : 0); if (rb > 0 && a <= 28) p.peak += rb * .6;
  if (p.midG && p.midG.y === G.year) { step -= p.midG.v * (a <= 26 + ls ? 1 - fr : 1); delete p.midG; }   /* 올스타 휴식기에 앞당긴 성장분(midU24): 기본 성장이 '남은 폭 × 비율'이라 이미 v×비율만큼 줄었으니 나머지만 뺀다 → 연말 OVR 기대값 불변 */
  step += cbAdd; if (typeof gevStep === 'function') step += gevStep(p, step);   /* 성장 이벤트(growev.js §55): 브레이크아웃·슬럼프·3년차 도약·멘토링 */
  step = Math.min(8, step);   /* §55 연간 순증가 상한 +8(이벤트 포함 순증가) */
  if (p.injRec && --p.injRec.n <= 0) { step += p.injRec.v; delete p.injRec; }   /* 큰 부상 회복분(상한 밖) */
  const o0 = p.ovr; p.ovr = Math.min(99, p.ovr + step); p.age++; p.maxOvr = Math.max(p.maxOvr, p.ovr); archAge(p);
  if (ev) { if (typeof gevLog === 'function') gevLog(p, 'cb'); if (p.team != null && p.team === G.user) say(`[성장] ${p.name} — 잠재력 돌파 (코칭스태프: 기대 이상의 천장이 보인다)`, 'news'); }   /* 숨은 OVR·잠재 변화량은 쓰지 않는다 */
  p.avail = rnd() < .12 ? uni(.3, .8) : rnd() < .015 ? .1 : 1;
  /* 공개 추정 갱신(2026-12-12): 관측 오차 표준편차 = 0.8 + 2.2·e^(−누적 출전분/2000)(시작 때 real.js 관측 오차와 같은 식),
     오차는 해마다 새로 뽑지 않고 지난 오차를 0.6 이어받는다(정상 상태 표준편차 그대로). 종전: 나이만 보고 해마다 새 오차(21세 이하 3.5·26세+ 1.4)
     → 화면 OVR이 해마다 ±3~5 출렁이고, 상위 꼬리가 부풀어 85+가 2~5시즌 만에 52 → 78명(8시드 평균)으로 늘었다. */
  { const cm = p.cmin = (p.cmin != null ? p.cmin : (p.real && p.real.mp) || 0) + (p.ss && p.ss.min || 0), sdE = .8 + 2.2 * Math.exp(-cm / 2000), e0 = clamp(p.est - o0, -3 * sdE, 3 * sdE);
    p.est = p.ovr + .6 * e0 + .8 * gauss(0, sdE); }
  if (typeof stfAfterGrow === 'function') stfAfterGrow(p);
}
function value(p, t = 0, ovr = null) { const o = ovr == null ? p.ovr : ovr; const v = o >= 70 ? FV(o) : FV(70) * .6; return v * price(t) * Math.pow(p.avail, .9); }
function label(p, t = G.year) {
  if (!(p.sal > 0)) return null; const d = value(p, t) - p.sal, cap = P.CAP * price(t);
  if (d >= Math.max(.25 * p.sal, .01 * cap)) return '혜자';
  if (p.years >= 2 && d <= -Math.max(.40 * p.sal, .03 * cap)) return '독약';
  if (d <= -Math.max(.15 * p.sal, .01 * cap)) return '악성';
  return '적정';
}
/* 시장 예상 요구액(2026-12-15): 아직 요구액을 내지 않은 FA를 화면에 보여 줄 때 쓰는 기댓값 — 난수를 쓰지 않는다(marketOffer의 잡음·추첨을 평균으로).
   실제 요구액은 협상·영입 시점에 marketOffer로 정해진다(화면을 연다고 시뮬레이션이 바뀌지 않게) */
/* 몸값 보정(2026-12-15 계약 점검): 실제 2026-27 시작 연봉(루키 계약 제외)을 OVR 구간별 중앙값으로 비교하면 시장가 곡선(FV)이 78~88 구간에서 10~20% 낮고
   72~74는 높았다. 그대로 두면 AI 계약이 쌓이면서 캡 25% 이상 선수가 37명(실제) → 5시즌 뒤 22명, 30% 이상이 19명 → 8명으로 줄었다.
   FV는 트레이드 가치에도 쓰이므로 몸값에만 곱한다 */
/* 2026-12-18 긴 시즌 점검(8시드 × 15시즌): 위 보정 뒤에도 캡 25% 이상 선수가 39명 → 12~15시즌째 24명, 35% 이상이 8명 → 1명으로 줄었고 사치세 팀도 12 → 7팀.
   실제로는 86+ 스타가 연차별 맥스(25·30·35%)를 받는데 FV가 맥스에 눌린 평균 연봉이라 연차 10년 넘은 스타도 30% 안팎에서 멈췄다. 86+는 연차별 맥스에 닿게 올림 */
const MKT_ADJ = [[70, .9], [72, .85], [74, .9], [76, 1], [78, 1.12], [84, 1.15], [86, 1.22], [88, 1.28], [91, 1.3]];
const mktAdj = o => interp(MKT_ADJ, clamp(o, 70, 91));
function marketEst(p, t) {
  const est = p.ovr + repBump(p) + .1 * 3.5; let yrs = p.age <= 27 ? 4 : p.age <= 31 ? 3 : 2; if (est < 73) yrs = Math.min(yrs, 2);
  let o = est, num = 0, den = 0; for (let k = 0; k < yrs; k++) { num += FV(o) * Math.pow(P.GROW, k) * Math.pow(.92, k); den += Math.pow(1.05, k) * Math.pow(.92, k); o += driftExp(p.age + k); }
  const sal = clamp(num / den * mktAdj(est) * price(t), minHit(p, t, yrs), typeof maxFor === 'function' ? maxFor(p, t) : P.MAXSAL * price(t)); return { sal, yrs, est };
}
/* 스타 명성 프리미엄(2026-12-19 계약 점검: 15시즌 뒤 캡 30% 이상 계약 25명 → 9~11명, 35% 이상 9명 → 1~4명). 실제로는 한때 88+였던 30대 초반 스타가
   조금 내려와도 맥스를 받는다(2023~25: 빌·조지·하든·카와이 31~33세 맥스). 29~34세이고 커리어 최고가 88 이상이면 최고와의 차이의 절반(최대 +3)을 몸값 추정에 더한다 */
const repBump = p => p.age >= 29 && p.age <= 34 && (p.maxOvr || 0) >= 88 ? clamp(((p.maxOvr || 0) - p.ovr) * .5, 0, 3) : 0;
function marketOffer(p, t, bubble = 0) {
  let est = p.ovr + repBump(p) + gauss(0, 1.4) + bubble + (rnd() < .10 ? uni(2, 5) : 0) + (typeof valPrem === 'function' ? valPrem(p) : 0);   /* 역할·체격 프리미엄(bio.js) */
  let yrs = p.age <= 27 ? pick([4, 5]) : p.age <= 31 ? pick([3, 4]) : pick([1, 2]); if (est < 73) yrs = Math.min(yrs, 2);
  let o = est, num = 0, den = 0;
  for (let k = 0; k < yrs; k++) { num += FV(o) * Math.pow(P.GROW, k) * Math.pow(.92, k); den += Math.pow(1.05, k) * Math.pow(.92, k); o += driftExp(p.age + k); }
  let sal = num / den * mktAdj(est) * (1 + gauss(0, .07)) * price(t);
  sal = clamp(sal, minHit(p, t, yrs), typeof maxFor === 'function' ? maxFor(p, t) : P.MAXSAL * price(t)); return { sal, yrs, est };   /* 맥스는 경력별 25/30/35%(wait.js maxFor) */
}
function rookieSal(pk, t) { return (pk <= 30 ? interp(P.ROOKIE, pk) : pk <= 45 ? 1.9 : 1.5) * price(t); }   // t = 계약 첫 시즌 인덱스(드래프트는 G.year 시즌이 끝난 뒤 → 첫 시즌 G.year+1)
const rookieSched = (pk, slot) => [slot, slot * 1.05, slot * 1.1, slot * interp(P.RK_Y4, pk)];
/* 2라운드 표준 계약 연수: 2023 CBA 2라운드 예외로 3~4년 계약이 흔함(2026 실제: 34번 4년·37번 3년·45번 3년·52번 4년), 하위 순번은 2년도 많음. 상당수는 투웨이(stash.js dr2AI) */
const r2Years = (pk, id) => { const h = hrand('r2y', id); return pk <= 40 ? (h < .35 ? 4 : 3) : (h < .45 ? 2 : h < .85 ? 3 : 4); };
/* 2라운드 표준 계약: 같은 금액, 3년 이상이면 마지막 해 팀 옵션(실제 3년차·4년차 팀 옵션). y0 = 계약 첫 시즌 */
function r2Contract(p, y0) { p.sched = Array(p.years).fill(p.sal); p.opt = p.years >= 3 ? [[y0 + p.years - 1, 'TO']] : null; }
/* 트레이드 가치용 '코트 가치' 곡선(2026-12-15): 시장 연봉 곡선 FV는 맥스 계약(캡 25~35%)에 눌려 90+에서 납작하다(94 ≈ $60M = 조키치 연봉 → 잉여 0).
   실제 트레이드 시장에서 슈퍼스타는 연봉보다 훨씬 비싸다(승리 기여 ≈ 1승 $3.5~4M: 올NBA 3팀 ~12승 ≈ $48M, MVP급 ~22승 ≈ $85M).
   86 이하는 FV 그대로, 그 위만 승리 기여 기준으로 편다. 적용 전 측정: 조키치·타운스·카와이를 주전 2명 + 1라운드 1장에 내줬다(working notes). */
const TVW = [[86, 41], [88, 52], [90, 60], [93, 72], [96, 86], [99, 100]];
const tvWorth = (p, t, o) => { if (o < 86) return value(p, t, o); const c = Math.min(o, 99); return Math.exp(interp(TVW.map(([a, v]) => [a, Math.log(v)]), c)) * price(t) * Math.pow(p.avail, .9); };
function tradeValue(p, t = G.year) {
  let tv = 0, o = p.ovr + (p._vp != null ? p._vp : typeof valPrem === 'function' ? valPrem(p) : 0);   /* 역할·체격 가치 프리미엄(bio.js, OVR 환산 — OVR 자체는 그대로) */
  /* 나이 곡선: 25세 이하 +1.5(성장 몫은 아래 정점 가산과 함께), 26세부터는 계약 산정과 같은 기대 변화(driftExp — 30세 −0.5 · 33세 −1.3 · 35세 −2.3). 예전 30세부터 일률 −2는 30대 초반 스타 장기 계약을 크게 깎았다 */
  for (let k = 0; k < Math.max(1, p.years); k++) { tv += (tvWorth(p, t + k, o) - p.sal * Math.pow(1.05, k)) * Math.pow(.9, k); o += (p.age + k <= 25 ? 1.5 : driftExp(p.age + k)); }
  if (p.age <= 23) tv += Math.max(0, p.peak - p.ovr) * 1.5;
  return tv / price(t);       // 2026-27 달러 환산
}
function dumpCost(tv) { return tv >= -3 ? '부담 없음' : tv > -15 ? '2라운드 1장' : tv > -30 ? '1라운드 후순위 1장' : tv > -50 ? '1라운드 1장 + 2라운드' : '1라운드 2장 이상'; }

// ── 역할/USG ──
function promoteTargets(R, t, M) {   // GM의 출전 약속(mpgTarget) → 해당 출전시간 순번까지 끌어올림 (사용자 팀만)
  if (t !== G.user) return R; for (const p of R.filter(q => q.mpgTarget || q.cDir)) { const tg = Math.max(p.mpgTarget || 0, p.cDir ? p.cDir.mpg : 0); let i = 0; M.forEach((m, j) => { if (m >= tg) i = j; }); const cur = R.indexOf(p); if (cur > i) { R.splice(cur, 1); R.splice(i, 0, p); } } return R;
}
const USG_POW = 1.5;   /* 사용률 정규화 지수: 실제 사용률(B-Ref USG%) 자료 기준. 옛 2(제곱)는 저사용 선수 득점을 실제의 82~94%로 누르고, 1(선형)은 고사용 선수를 85~89%로 눌렀다. 2026-12-12 출전 계획(minFit)·결장일 몰아 주기(USG_ABS) 뒤 다시 잼: 1.25는 사용률 20~28% 선수가 실제의 90~95%, 1.75는 득점 1위 35.6점(실제 31~34), 1.5에서 구간별 0.95~1.02(2개 리그 실측, mtool/usgdiag) */
const USG_HEAD = .015;   /* 시즌 사용률 상한 = 보이는 사용률 +1.5%p (옛 +3%p는 스타 득점을 부풀림, §57-USG 4) */
const USG_GMAX = .36;   /* 한 경기 사용률 상한. .40은 득점 1위 35.5·2위 33.4(실제 32.7~33.9·30.4~31.1), .36에서 33.6·32.1·30점+ 2.9명 (scoring_test 2026-12-13) */
const USG_ABS = 5;   /* 결장·출전 변화로 그날 팀 사용률 합이 비거나(f>1) 넘칠 때(f<1), 남은 몫을 사용률 높은 선수 쪽으로 더 몰아 준다(f^(USG_ABS×사용률/0.2)) — 스타가 빠진 날 2·3옵션이 1옵션처럼 던지는 실제 모습. 선형 배분이면 2옵션 경기당 득점이 실제보다 낮았다 */
function assignRoles(t) {
  const ek = p => G.phase === 'draft' && p.draftYear === G.year && +t !== G.user && typeof aiView === 'function' ? aiView(+t, p).est : p.est;   /* 드래프트 중 AI 구단이 막 뽑은 신인은 자기 관측으로 로테이션에 넣는다(우리 스카우트 추정이 AI 판단에 새지 않게 — aidraft_test D2) */
  const R = G.teams[t].slice().sort((a, b) => ek(b) - ek(a)), coach = G.coachNew.includes(t);
  promoteTargets(R, t, P.MPG);
  const uv = p => rkUsgCap(p, p.usgVis * rkUsgMul(p, +t));
  R.forEach((p, i) => { p.mpg = i < P.MPG.length ? P.MPG[i] : 0; p.usg = uv(p) + (coach ? (hrand('cusg', t, p.id, G.year) - .5) * .0866 : 0); });   /* 신임 감독의 역할 재평가: 시즌별 고정(해시, 주 난수 미사용 — 재호출해도 같은 값) */
  const rot = R.filter(p => p.mpg > 0); const raw = rot.map(p => Math.pow(Math.max(.10, p.usg), USG_POW));
  const k = 48 / rot.reduce((a, p, i) => a + raw[i] * p.mpg, 0); rot.forEach((p, i) => p.usg = raw[i] * k);
  for (let it = 0; it < 3; it++) {
    let over = 0; for (const p of rot) { const cap = uv(p) + USG_HEAD; if (p.usg > cap) { over += (p.usg - cap) * p.mpg; p.usg = cap; } }
    if (over <= .01) break; const st = rot.slice(0, 5), bn = rot.slice(5);
    const w = st.reduce((a, p) => a + Math.max(.005, uv(p) + USG_HEAD - p.usg) * 1.2 * p.mpg, 0);
    st.forEach(p => p.usg += over * .75 * Math.max(.005, uv(p) + USG_HEAD - p.usg) * 1.2 / w);
    const bm = bn.reduce((a, p) => a + p.mpg, 0) || 1; bn.forEach(p => p.usg += over * .25 / bm);
  }
  { /* 1·2년차 최종 상한: 위 재분배(팀 합 고정)가 신인에게 다시 몰리는 것을 막는다 — 넘친 몫은 3년차 이상 동료에게 출전·비중 비례로 */
    let ex = 0; const vet = rot.filter(p => { const e = rkExp(p); return e < 0 || e >= 2; });
    if (vet.length) { for (const p of rot) { const e = rkExp(p); if (e < 0 || e >= 2) continue; const lim = uv(p) + RK_UROOM; if (p.usg > lim) { ex += (p.usg - lim) * p.mpg; p.usg = lim; } }
      if (ex > 0) { const room = p => Math.max(0, uv(p) + USG_HEAD - p.usg) * p.mpg, Wr = vet.reduce((a, p) => a + room(p), 0);   /* 개인 상한까지 남은 여유에 비례(여유가 모자라면 남는 몫은 비중 비례) */
        if (Wr >= ex) vet.forEach(p => p.usg += ex * room(p) / Wr / p.mpg); else { vet.forEach(p => p.usg += room(p) / p.mpg); const rest = ex - Wr, W = vet.reduce((a, p) => a + p.usg * p.mpg, 0) || 1; vet.forEach(p => p.usg += rest * p.usg / W); } } } }
  { /* 마지막 상한 정리: 위 재분배의 최소 몫(.005)이나 신인 넘침 몫이 이미 상한인 선수에게 다시 얹히는 경우를 걷어 여유 있는 동료에게 여유 비례로 옮긴다 */
    let ex = 0; const lim = p => rkExp(p) < 2 && rkExp(p) >= 0 ? Math.min(uv(p) + USG_HEAD, uv(p) + RK_UROOM) : uv(p) + USG_HEAD;
    for (const p of rot) if (p.usg > lim(p)) { ex += (p.usg - lim(p)) * p.mpg; p.usg = lim(p); }
    const room = p => Math.max(0, lim(p) - p.usg) * p.mpg, W = rot.reduce((a, p) => a + room(p), 0);
    if (ex > 0 && W > 0) { const k = Math.min(1, ex / W); rot.forEach(p => p.usg += room(p) * k / p.mpg); } }
  R.forEach(p => { if (!p.mpg) p.usg = 0; });
}
const PPP = ts => .97 + (ts - .5) * 1.95;   /* 사용 플레이당 득점: 실제 ≈ 2·TS·(1−TOV비중). 옛 기울기 3.3은 약 1.9배 과해 득점왕 38점(룰_경기엔진 §57-USG 4) */
const ppgF = (mpg, usg, ts) => (mpg / 48) * 100 * usg * PPP(ts);
function judgeRoles() {
  const out = [];
  for (const t in G.teams) for (const p of G.teams[t]) {
    if (!p.mpg) { p.ppg = 0; continue; }
    const tc = pUsgCeil(p); let ts = Math.max(.45, p.ts - rkTs(p) - Math.max(0, p.usg - tc) * .6); p.ppg = ppgF(p.mpg, p.usg, ts);
    if (p.lastUsg == null || p.lastPpg == null || (p.lastMpg || 0) < 8) continue;
    if (p.usg - p.lastUsg < .025) continue;
    const margin = (tc - p.usg) * 100, ps = margin >= 2 ? .75 : margin >= 0 ? .5 : margin >= -2 ? .25 : .08;
    let gain = p.ppg - p.lastPpg, kind, boost;
    if (rnd() < ps) { kind = gain >= 5 ? '폭발' : '부분성공'; boost = kind === '폭발' ? uni(1, 3) : uni(0, 1); }
    else if (margin < -2 && rnd() < .8) { ts -= Math.max(.02, (p.usg - tc + .04) * .65); p.ppg = ppgF(p.mpg, p.usg, ts); gain = p.ppg - p.lastPpg; kind = gain >= 3 ? '거품' : '정체'; boost = -uni(0, 1); }
    else { p.ppg = p.lastPpg + gain * .3; gain *= .3; kind = '정체'; boost = 0; }
    if (!p.flag.includes(kind)) p.flag.push(kind); out.push({ kind, id: p.id, gain, dts: ts - p.ts, t: +t, a: p.lastPpg, b: p.ppg, age: p.age, m0: p.lastMpg, m1: p.mpg }); p.roleBoost = boost;
  }
  return out;
}
const teamRating = t => G.teams[t].reduce((a, p) => a + (p.ovr - 70) * p.mpg * p.avail, 0) / 240;

// ── 시즌 공통 ──
/* 리그 사용률 분포 유지: 실제 리그의 사용률 분포(평균 약 20%, 위·아래 폭)는 해마다 거의 같다. 게임은 성장분(rtShift)·신인 유입으로
   로테이션 중간층의 보이는 USG가 해마다 조금씩 올랐다(6시즌 뒤 120위 .223 → .235).
   시즌 시작마다 로테이션 선수(배정 출전 > 0)의 보이는 USG를 순위 그대로 첫 시즌(실제 데이터) 분포에 맞춘다 — 순위·선수 사이 차이는 그대로, 리그 전체 수준만 고정 */
const UV_Q = 40, UV_W = .7;
function uvNorm() {
  const L = Object.values(G.teams).flat().filter(p => p.mpg > 0 && p.usgVis > 0).sort((a, b) => b.usgVis - a.usgVis); if (L.length < 60) return;
  const q = i => L[Math.min(L.length - 1, Math.round(i / UV_Q * (L.length - 1)))].usgVis;
  if (!G.uvRef) { G.uvRef = [...Array(UV_Q + 1).keys()].map(q); return; }
  const R = G.uvRef, at = f => { const x = f * UV_Q, i = Math.min(UV_Q - 1, Math.floor(x)); return R[i] + (R[i + 1] - R[i]) * (x - i); };
  L.forEach((p, i) => { const tgt = at(i / (L.length - 1)), d = (tgt - p.usgVis) * UV_W; const u0 = p.usgVis; p.usgVis = +clamp(p.usgVis + d, .1, .38).toFixed(4); if (p.usg && p.team === G.user) p.usg = Math.max(.05, p.usg + p.usgVis - u0); });   /* 사용자 팀은 역할을 다시 배정하지 않으므로 이번 역할 사용률도 같은 만큼 옮겨 상한 초과 벌점이 생기지 않게 */
}
function beginSeason() {
  normalizeUser(); for (const t in G.teams) for (const p of G.teams[t]) { p.roleBoost = 0; p.ss = null; p.ps = null; } for (const p of G.fa || []) { if (p.ss != null) p.ss = null; if (p.ps != null) p.ps = null; }   /* FA 풀도 새 시즌 기록으로(예전엔 개막 때 미계약 선수가 지난 시즌 기록을 들고 있다가 시즌 중 계약하면 그 위에 쌓여 152경기 같은 기록이 생겼다) */ if (typeof twSeasonReset === 'function') twSeasonReset();
  minCatchUp();   /* 최저 연봉 따라 올리기(아래) */
  if (typeof faUpgrade === 'function' && G.year > 0 && !(typeof lbLocked === 'function' && lbLocked())) faUpgrade('pre');   /* 첫 시즌(2026-27 실제 로스터)은 건드리지 않는다 */   /* 캠프 직전: 남은 쓸 만한 FA ↔ 벤치 끝 교체(famkt.js) */
  if (typeof faTopUp === 'function') faTopUp();   /* 트레이드로 14명 아래가 된 AI 팀 보강(famkt.js) */
  if (typeof gevRole === 'function') gevRole(); uvNorm(); for (const t in G.teams) if (+t !== G.user) assignRoles(+t);   /* 시즌 시작 역할 재배정: 오프시즌 배정(offseasonRest)은 G.year 증가 전이라 신인 경력(rkExp)이 한 해 밀려 1년차 배율이 새 신인 대신 2년차에 걸렸다(우리 팀은 normalizeUser에서 배정) */
  return judgeRoles();   /* MLE는 리그 연도(오프시즌)에 새로 생긴다(excLed) — 예전에는 개막에 다시 생겨 한 해에 두 번 쓸 수 있었다 */
}
/* 최저 연봉 따라 올리기(2026-12-19 계약 점검: 10시즌 동안 최저 연봉보다 적게 받는 계약 590건). 실제 최저 연봉 계약은 해마다 그 시즌·그 연차의 최저액을 받는다(연차가 늘고 캡이 오르면 같이 오른다).
   루키 스케일·투웨이·비보장(2라운드 ng2) 계약은 제외 */
function minCatchUp() { const y = G.year;
  for (const t in G.teams) for (const p of G.teams[t]) { if (p.rookie && p.draftYear != null && y - p.draftYear >= 6) p.rookie = false;   /* 예전 저장: 루키 연장 뒤 남은 루키 꼬리표 정리(루키 스케일은 최대 4년) */
    if (p.tw || p.rookie || p.ng2 || !(p.sal > 0)) continue; const mn = minPay(p, y); if (p.sal >= mn - 1e-6) continue;
    const sch = p.sched && Math.abs(p.sal - p.sched[0]) < 1e-6; p.sal = mn; if (sch) { p.sched[0] = mn; for (let i = 1; i < p.sched.length; i++) p.sched[i] = Math.max(p.sched[i], mn); } } }
function normalizeUser() {
  const t = G.user; if (t == null) return; const R = G.teams[t];
  if (typeof rfaQoAccept === 'function') rfaQoAccept();   /* 남은 오퍼시트 포기·우리 RFA는 QO 1년 계약 */
  if (!(typeof lbLocked === 'function' && lbLocked())) { for (const p of G.pending) G.fa.push(p); G.pending = []; }   /* 직장 폐쇄 중에는 재계약 권리 유지(labor.js) */
  while (R.length > 15) { const c = R.reduce((a, b) => a.est < b.est ? a : b); if (typeof cutPlayer === 'function') cutPlayer(t, c, { kind: 'cut' }); else { R.splice(R.indexOf(c), 1); c.team = null; G.fa.push(c); } G.autoCut = (G.autoCut || []).concat(c.name); }
  while (R.length < 14) R.push(makeFiller(t));
  assignRoles(t);
}
function labelsAndHist(wins) {
  const labels = {}; G.wins = Object.assign({}, wins); if (typeof gevRoleSnap === 'function') gevRoleSnap();
  for (const t in G.teams) for (const p of G.teams[t]) { const L = label(p, G.year); if (L) labels[L] = (labels[L] || 0) + 1; p.hist.push([G.year, +p.ovr.toFixed(1), +(p.ppg || 0).toFixed(1), +t, L].concat(typeof histX === 'function' ? histX(p) : [])); }   /* [5~8] 선수 카드용 기록(game.js histX): 그 시즌 우리 평가·폭, 정규시즌·PO 기록 줄 — 표시 전용 */
  return labels;
}
/* 드래프트 로터리 — NBA 3-2-1 로터리(이사회 2026-05-28 승인, 2027~2029 드래프트 공식 규정. 2030년부터는 같은 제도를 이어 쓰는 게임 규칙).
   대상 16팀 = 플레이인에 못 간 10팀 + 컨퍼런스 9·10위(정규시즌 시드) 4팀 + 각 컨퍼런스 7-8위전 패자 2팀(이후 8번 시드를 따내도 대상).
   추첨 공: 플레이인 못 간 팀 3개, 그중 성적 최하위 3팀은 '강등'돼 2개 · 9·10위 2개 · 7-8위전 패자 1개 (합 37개). 1~16순위를 모두 추첨.
   강등 3팀은 12순위 아래로 떨어지지 않는다(남은 강등 팀 수 = 12순위까지 남은 자리면 강등 팀만 추첨).
   자기 원지명권은 2년 연속 1순위, 3년 연속 Top-5가 될 수 없다(트레이드된 지명권도 원구단 기준) — 해당 순위 추첨에서 빠진다.
   1라운드 17~30순위는 나머지 14팀 성적 역순, 2라운드는 30팀 성적 역순(동률은 추첨 순서, 2라운드에서는 동률 팀 순서를 돌림). 플레이인 기록이 없으면(요약 시즌) 정규시즌 컨퍼런스 순위로 같은 16팀을 고른다. */
const LOT_REAL_HIST = { 2025: ['DAL', 'SAS', 'PHI', 'CHA', 'UTA'], 2026: ['WAS', 'UTA', 'MEM', 'CHI', 'IND'] };   // 실제 1~5순위 원구단(2026 5순위는 LAC가 행사한 IND 원지명권)
function lotHist() {
  if (!G.lotHist) { G.lotHist = {}; if (G.mode === 'real') for (const y in LOT_REAL_HIST) G.lotHist[y] = LOT_REAL_HIST[y].map(a => ABBR.indexOf(a)); }
  return G.lotHist;
}
function lotteryOrder() {
  const ids = Object.keys(G.teams).map(Number), tb = {}; for (const t of ids) tb[t] = rnd();
  const order = ids.slice().sort((a, b) => G.wins[a] - G.wins[b] || tb[a] - tb[b]);
  const P = G.po, live = G.phase === 'po' && P && P.pi && P.pi.done && P.pi.E && P.pi.W;
  const grp = {};
  for (const c of ['E', 'W']) {
    const byC = order.filter(t => conf(t) === c).reverse(), pc = live && P.pi[c].t.length === 4 && P.pi[c].g[0];
    const top6 = pc ? P.seeds[c].slice(0, 6) : byC.slice(0, 6), s7_10 = pc ? P.pi[c].t : byC.slice(6, 10), l78 = pc ? P.pi[c].g[0].l : s7_10[1];
    grp[l78] = 1; grp[s7_10[2]] = 2; grp[s7_10[3]] = 2;
    for (const t of byC) if (!top6.includes(t) && !s7_10.includes(t)) grp[t] = 3;
  }
  const lot = order.filter(t => grp[t]);
  const rel = new Set(order.filter(t => grp[t] === 3).slice(0, 3)), balls = t => rel.has(t) ? 2 : grp[t];
  const H = lotHist(), Y = typeof draftYearNow === "function" ? draftYearNow() : 2027 + G.year, h1 = H[Y - 1] || [], h2 = H[Y - 2] || [];
  const okAt = (t, s) => !(s === 1 && h1[0] === t) && !(s <= 5 && h1.includes(t) && h2.includes(t));
  const top = []; let left = lot.slice();
  for (let s = 1; s <= lot.length; s++) {
    const relLeft = left.filter(t => rel.has(t)); let cand = relLeft.length && relLeft.length >= 12 - s + 1 ? relLeft : left;
    const ok = cand.filter(t => okAt(t, s)); if (ok.length) cand = ok;
    const c = wpick(cand, cand.map(balls)); top.push(c); left = left.filter(t => t !== c);
  }
  /* 2라운드: 성적 역순. 동률 팀은 1라운드 동률 추첨 순서를 돌려 쓴다(1라운드에서 동률 중 가장 앞이던 팀이 2라운드에서는 맨 뒤 — 두 팀이면 순서가 뒤바뀜, NBA 드래프트 동률 규정) */
  const r2 = []; for (let i = 0; i < order.length;) { let j = i; while (j + 1 < order.length && G.wins[order[j + 1]] === G.wins[order[i]]) j++; const g = order.slice(i, j + 1); r2.push(...g.slice(1), g[0]); i = j + 1; }
  return top.concat(order.filter(t => !grp[t])).concat(r2);
}
function draftSetup(cls) { G.draft = { cls, seq: typeof lotSeq === 'function' ? lotSeq() : lotteryOrder(), i: 0, log: [], salt: RNG.s >>> 0 }; { const H = lotHist(), Y = typeof draftYearNow === "function" ? draftYearNow() : 2027 + G.year; H[Y] = G.draft.seq.slice(0, 5); for (const y in H) if (+y < Y - 2) delete H[y]; } if (typeof resolveDraftPicks === 'function') resolveDraftPicks(G.draft); G.drafted = cls; }
function draftApply(i, p) {
  const d = G.draft, t = d.seq[i]; p.team = t; p.rookie = true; p.pick = i + 1; p.drafted = true; p.sal = rookieSal(i + 1, G.year + 1); p.years = i < 30 ? 4 : r2Years(i + 1, p.id); if (i < 30 && typeof rookieContract === 'function') rookieContract(p, p.sal); else if (i >= 30) r2Contract(p, G.year + 1);
  G.teams[t].push(p); if (typeof stOnDraft === 'function') stOnDraft(p, t); if (typeof smkOnPick === 'function') smkOnPick(i, p); if (G.picks && G.picks.some(k => k.cur)) { G.picks = G.picks.filter(k => !(k.cur && k.slot === i)); curPickVoid(id => id === curPickId(draftYearNow(), i)); } d.log.push({ n: i + 1, t, via: d.via ? d.via[i] : null, id: p.id, name: p.name, age: p.age, arch: p.arch, est: p.est, ec: p.estCeil }); if (typeof draftNote === 'function') draftNote(d.log[d.log.length - 1], p);
}
function aiPickAt(i) { if (typeof dtAIBefore === 'function') dtAIBefore(i); if (typeof aiPass === 'function' && aiPass(i)) { draftSlotPass(i, false); d_adv(); return; } const p = (typeof aiDraftChoice === 'function' && G.draft.seq[i] !== G.user ? aiDraftChoice(i) : null) || G.draft.cls.find(x => !x.drafted); draftApply(i, p); if (typeof dtRightsAI === 'function') dtRightsAI(i, p); d_adv(); }   // AI 구단 자체 보드 (scouting.js)
function d_adv() { G.draft.i++; }
function draftEnd() { for (const p of G.draft.cls) if (!p.drafted) { p.team = null; p.udfa = G.year; if (G.user != null) p.slHold = true; G.fa.push(p); } }   // 미지명: 서머리그 전까지 AI 오프시즌 계약 보류 (summer.js)

function contractOptions(p, Y, t) {   // 실제 계약의 선수/팀 옵션 (opt: [[시즌인덱스, 'PO'|'TO']]) — 다음 시즌(Y+1) 옵션을 결정
  if (!p.opt || !p.sched || Math.abs(p.sal - p.sched[0]) > 1e-6) return; const o = p.opt.find(x => x[0] === Y + 1); if (!o || p.sched.length < 2) return;
  const next = p.sched[1]; let out = false;
  if (t === G.user && o[1] === 'TO' && p.rookie && typeof rkOptAsk === 'function') { p.opt = p.opt.filter(x => x !== o); rkOptAsk(p, o, next); return; }   /* 우리 루키 스케일 팀 옵션: 직접 결정(rookie.js) */
  if (o[1] === 'PO') out = marketOffer(p, Y + 1).sal > next * 1.1;                 // 선수: 시장가가 옵션 연봉보다 확실히 높으면 옵트아웃
  else if (p.rookie && p.age <= 24) out = p.est < 64;                              // 루키 스케일 팀옵션: 거의 항상 행사
  else if (typeof isMinSal === 'function' && next <= minPay(p, Y + 1) * 1.001 + 1e-6) { const o2 = G.teams[t].filter(q => q !== p).map(q => q.est).sort((a, b) => b - a); out = o2.length >= 13 && p.est < o2[12]; }   // 최저 연봉 팀 옵션: 다음 시즌 상위 13명 안에 들면 행사(최저 연봉은 대체 선수와 같은 값이라 가치·연봉 비교가 무의미)
  else out = value(p, Y + 1, p.est) < next * .85;                                  // 팀: 추정 가치가 연봉에 크게 못 미치면 거절
  p.opt = p.opt.filter(x => x !== o);
  if (out) { p.years = 1; p.sched = [p.sched[0]]; }
  const msg = `${p.name}: ${o[1] === 'PO' ? '선수 옵션' : '팀 옵션'} ${out ? (o[1] === 'PO' ? '거부(옵트아웃) → FA' : '거절 → FA') : '행사'} (${(next).toFixed(1)}M)`;
  if (typeof say === 'function' && (t === G.user || next >= 15)) say(msg, t === G.user ? 'hot' : '');
}
/* AI 구단 t가 페이롤 pay에서 FA p를 영입할 수 있는가: 미정 연봉·미니멈급(3×물가 이하)은 항상, 그 외는 1차 에이프런과 구단주 한도(재정 등급·성향, finance.js aiPayCap) 이내일 때만 */
/* AI 오프시즌 FA 영입 수단(2026-12-13, 룰_CBA재정 §4·§66-K): 사용자 팀과 같은 규칙. 캡 공간 → 베테랑 미니멈 → NT-MLE(서명 뒤 1차 에이프런 이하) → TP-MLE(2차 이하), MLE는 팀당 오프시즌 1번.
   예전에는 1차 에이프런 아래이기만 하면 캡 위 팀도 어떤 FA든 요구액 그대로 데려가, 실제로는 캡 공간이 있는 팀에 가거나 MLE로 몸값을 낮춰야 할 선수가 강팀에 그대로 갔다.
   cap: 내줄 수 있는 최고액(요구액이 넘으면 늦은 시장 할인에 씀). 반환 { how, cap } 또는 null */
function aiFaHow(t, p, pay, yi) {
  const k = price(yi), room = P.CAP * k - pay, lim = Math.min(P.AP1 * k, typeof aiPayCap === 'function' && (G.user != null || G.fin) ? aiPayCap(t, yi) : 1e9, typeof glPayLim === 'function' ? glPayLim(t, yi) : 1e9);
  const minS = minPay(p, yi);
  if (p.sal <= minS * 1.001 + 1e-6) return { how: 'min', cap: p.sal, yrs: 2 };
  const opts = [], F = excFree(t, yi);
  if (room > minS && pay + Math.min(room, p.sal) <= lim + 1e-6) opts.push({ how: 'room', cap: room, yrs: 5 });
  if (pay <= lim) {
    if (F.nt > 0 && pay + F.nt <= P.AP1 * k) opts.push({ how: 'ntmle', cap: F.nt, yrs: 4 });
    else if (F.tp > 0 && pay + F.tp <= P.AP2 * k) opts.push({ how: 'tpmle', cap: F.tp, yrs: 2 });
    if (F.bae > 0 && pay + F.bae <= P.AP1 * k) opts.push({ how: 'bae', cap: F.bae, yrs: 2 });
    if (F.rm > 0) opts.push({ how: 'rmle', cap: F.rm, yrs: 3 });
  }
  if (!opts.length) return { how: 'min', cap: minS, yrs: 2 };
  return opts.sort((a, b) => b.cap - a.cap)[0];
}
/* 늦은 시장: 첫 번째 돌림에선 요구액 그대로, 두 번째부터 내줄 수 있는 돈이 요구액의 75%·50% 이상이면 그 돈에 계약한다(설계 추정 — 실제로도 여름이 지나며
   남은 FA는 MLE·미니멈으로 몸값을 낮춘다). 요구액 산정 전이면 시장가로 본다 */
const FA_LATE = [1, .75, .5];
function aiFaAsk(p, yi) { if (!(p.sal > 0)) { const o = marketOffer(p, yi); p.sal = o.sal; p.years = o.yrs; } return p.sal; }
function aiFaAfford(t, p, pay, yi, pass) { const h = aiFaHow(t, p, pay, yi), a = aiFaAsk(p, yi); return a <= h.cap + 1e-6 || h.cap >= a * FA_LATE[Math.min(2, pass)] - 1e-6; }
function aiFaFits(t, p, pay, yi) {
  return p.sal <= 0 || pay + p.sal <= Math.min(P.AP1 * price(yi), typeof aiPayCap === 'function' && (G.user != null || G.fin) ? aiPayCap(t, yi) : 1e9, typeof glPayLim === 'function' ? glPayLim(t, yi) : 1e9) || p.sal <= 3 * price(yi);
}
/* 은퇴 확률 — 룰_선수시스템 §55 [은퇴 결정 시스템]: 나이 보정(36세 5% · 37 15% · 38 35% · 39 55% · 40+ 70%)
   + OVR 73 이하 +20% + 로스터 끄트머리 역할 +15% + 성실성 S −10%/F +20% + 우승 미달성 +10%.
   가산 항목은 32세부터만 적용(젊은 선수 은퇴 방지, 설계 추정). 우승은 게임 안에서 확인된 것만 센다(실존 선수의 이전 우승은 데이터 없음 → 감점 안 함).
   R: 소속 로스터(없으면 FA — 끄트머리 역할로 본다). 성장(grow)·나이 증가 뒤에 부른다. */
const RET_BASE = a => a >= 40 ? .70 : a >= 39 ? .55 : a >= 38 ? .35 : a >= 37 ? .15 : a >= 36 ? .05 : 0;
function hasRing(p) { return !!(p.hist && G.champs && p.hist.some(h => G.champs.some(c => c.y === seasonLabel(h[0]) && c.t === h[3]))); }
function retireProb(p, R) {
  if (p.injRet) return 1; const a = p.age; if (a < 32) return 0; let pr = RET_BASE(a);
  if (p.ovr <= 73) pr += .20;
  const end = !R || (p.lastMpg || 0) < 12; if (end) pr += .15;
  const we = hrand('trait', p.id, 'work'); if (we >= .85) pr -= .10; else if (we < .15) pr += .20;
  if (!p.real && !hasRing(p) && a >= 34) pr += .10;   /* 생성 선수 은퇴 가산은 34세부터(예전 32세부터라 35세+ 로스터 선수 7명, 실제 15~17명) */
  if (p.ovr >= 82) pr *= .4;   /* 아직 82+(주전급)인 노장은 잘 은퇴하지 않는다 */
  return clamp(pr, 0, .97);
}
/* 큰 부상(시즌 아웃) 후유증 — 룰_선수시스템 §54 [큰 부상 유형표]. 오프시즌 시작에 한 번.
   ACL: 복귀 첫 시즌 −3~−5, 그다음 오프시즌에 대부분 회복(영구 0~−1). 아킬레스: −4~−7, 영구 −2~−4. 기타: −1~−2, 다음 오프시즌 회복.
   복귀 실패(커리어 종료): ACL 29세 이하 10%·30~32세 20%·33세+ 35%, 아킬레스 30%·40%·45%.
   회복이 다음 시즌 개막을 넘기면 p.injCarry 경기만큼 다음 시즌 초반 결장(ACL ≈ 부상 시점과 같은 경기 수, 아킬레스 ≈ 그보다 15경기 짧게). */
function injAftermath() {
  const S = G.S; if (!S || !S.inj) return; const all = []; for (const t in G.teams) for (const p of G.teams[t]) all.push(p); for (const p of G.fa) all.push(p);
  for (const p of all) { const o = S.inj[p.id]; if (!o || !o.mt || o.done) continue; o.done = 1; if (o.mt !== 'oth' && !p.flag.includes('major_inj')) p.flag.push('major_inj');   /* 쇠퇴 ×1.5 표시는 ACL·아킬레스만(기타 시즌 아웃 — 골절 등 — 은 다음 오프시즌 회복, 영구 영향 없음) */
    const a = p.age, d = o.d || 82;
    if (o.mt === 'oth') { const x = uni(1, 2); p.ovr = Math.max(55, p.ovr - x); p.injRec = { v: x, n: 2 }; continue; }
    const fail = o.mt === 'acl' ? (a <= 29 ? .10 : a <= 32 ? .20 : .35) : (a <= 29 ? .30 : a <= 32 ? .40 : .45);
    if (rnd() < fail) { p.injRet = o.mt; continue; }
    const x = o.mt === 'acl' ? uni(3, 5) : uni(4, 7), perm = o.mt === 'acl' ? uni(0, 1) : uni(2, Math.min(4, x));
    p.ovr = Math.max(55, p.ovr - x); p.peak = Math.max(p.ovr, p.peak - perm); p.injRec = { v: x - perm, n: 2 };
    const c = Math.round(d - (o.mt === 'ach' ? 15 : 0) + uni(-5, 10)); if (c > 0) p.injCarry = { g: Math.min(70, c), txt: o.txt + ' 재활' }; }
}
function injCarryIn(S) { for (const t in G.teams) for (const p of G.teams[t]) { const c = p.injCarry; if (!c) continue; delete p.injCarry; S.inj[p.id] = { g: c.g, txt: c.txt, g0: c.g, carry: 1 }; }
  for (const p of G.fa) delete p.injCarry; }
function offseasonRest(inst) {
  const Y = G.year; injAftermath(); rivSeason(); if (typeof stashSeason === 'function') stashSeason(Y); if (typeof deadRoll === 'function') deadRoll();
  for (const t in G.teams) for (const p of G.teams[t]) { p.prevMpg = p.lastMpg; p.lastUsg = p.usg; p.lastPpg = p.ppg; p.lastMpg = p.mpg; }
  if (typeof gevOffseason === 'function') gevOffseason();   // 멘토링 짝 정리·AI 자동 지정(growev.js)
  for (const t in G.teams) { const R = G.teams[t];
    for (const p of R.slice()) {
      const rkNew = p.rkY === Y + 1; if (rkNew) delete p.rkY;   /* 이번 오프시즌(드래프트·스태시 합류)에 맺은 계약은 다음 시즌부터: 연수를 깎지 않는다 */
      if (p.stashedY === Y) p.stashedY = null; else grow(p, p.roleBoost || 0, minutesRb(p));   /* 올해 스태시에서 합류한 선수는 해외 성장으로 이미 반영 */
      if (p.draftYear !== Y && !rkNew) { contractOptions(p, Y, +t); const sch = p.sched && Math.abs(p.sal - p.sched[0]) < 1e-6; if (p.years >= 3 || (p.sal > 0 && !isMinSal(p, Y))) p.mxNo = true; p.years--;   /* 최저 연봉 예외 트레이드 자격: 3년 이상 계약·최저 초과 연도 표시 */
        if (p.years <= 0) delete p.mxNo;
        if (p.ext && p.years <= 0) { if (typeof extActivate === 'function') extActivate(p, Y); else { p.sal = p.ext.sal; p.years = p.ext.years; p.ext = null; p.sched = null; p.rookie = false; } }   /* 연장 조건(인상·옵션·키커): cdetail.js */
        else if (sch && p.years > 0 && p.sched.length > 1) { p.sched.shift(); p.sal = p.sched[0]; }   // 실제 계약: 확정 연봉표 그대로 (명목 $)
        else { p.sched = null; if (p.years > 0 && !p.rookie) p.sal *= raiseOf(p); } }
      const ru = rnd(), rp = retireProb(p, R); if (typeof lgRetDecide === 'function' ? lgRetDecide(p, +t, ru, rp) : ru < rp) { R.splice(R.indexOf(p), 1); if (typeof lgRetired === 'function') lgRetired(p, +t); { const hp = typeof hofPts === 'function' ? hofPts(p) : 0; G.retired.push(`${p.name} (${p.age}세, ${typeof ABBR !== 'undefined' ? ABBR[+t] : t}${hp >= 30 ? ` · 명예의 전당 점수 ${hp}` : ''})`); if (hp >= 50) say(`${p.name} 은퇴 — 명예의 전당 점수 ${hp}(${hofWord(hp)})`, 'hot'); } if (G.retired.length > 40) G.retired.shift();
        if (+t === G.user && typeof addMsg === 'function') addMsg({ from: '구단 프런트', title: `은퇴 발표: ${p.name}`, body: `${p.name}(${p.age}세)이(가) 현역 은퇴를 발표했습니다. 로스터 자리가 하나 비었습니다.` });
        if (+t === G.user || (p.lastPpg || 0) >= 10 || (p.real && p.age >= 35)) say(`[은퇴] ${p.name}(${p.age}세)이(가) 은퇴를 발표했습니다${+t === G.user ? ' — 우리 구단 선수' : ''}`, +t === G.user ? 'hot' : 'news'); }
    } }
  for (const p of G.fa.slice()) { grow(p); const low = p.ovr < 60;
    if ((low || (p.age >= 30 && p.ovr < 66) || rnd() < retireProb(p, null)) && !(low && p.age <= 24 && p.ovr >= 55)) {   /* 난수 호출 순서는 예전과 같게(60 미만이면 은퇴 판정을 굴리지 않는다) */ G.fa.splice(G.fa.indexOf(p), 1); if (typeof lgRetired === 'function') lgRetired(p, null); } }
  /* FA: 일자리 없는 노장·은퇴 확률(아래). 2026-12-19: ① 24세 이하는 OVR 55까지 남긴다(G리그·해외에서 뛰며 크는 미지명·방출 유망주 — 예전 60 기준은 입단 OVR 55~59인 미지명 신인을 첫 오프시즌에 모두 지워
     늦게 크는 선수가 리그에 돌아올 길이 없었다. 실제 시작 로스터 5~10년차 미지명 44명). (한 시즌 미계약 27세+ 해외 이적은 시험에서 35세+ 로스터 선수를 15 → 12.5명으로 줄여 넣지 않았다) */
  if (typeof bioOffseason === 'function') bioOffseason(); if (typeof skGrow === 'function') skGrow();   /* 젊은 선수 키 성장·비시즌 몸 관리(bio.js, 해시 — 주 난수열 불변) */
  if (G.user != null && G.teams[G.user]) for (const p of G.teams[G.user]) {   /* §55: 우리 선수 은퇴는 1시즌 전에 말로 예고(확률·수치 비노출) */
    if (p.age < 34 || p.retHint === Y) continue; const nx = retireProb(Object.assign({}, p, { age: p.age + 1 }), G.teams[G.user]);
    if (nx >= .4) { p.retHint = Y; const tx = `${p.name}: 주변에 "다음 시즌이 마지막이 될 수도 있다"는 이야기를 하고 있습니다 — 다음 오프시즌 은퇴 가능성`; say(tx, 'hot');
      if (typeof addMsg === 'function') addMsg({ from: '코치진', title: `은퇴 고민: ${p.name}`, body: `${tx}.\n\n확정된 것은 아닙니다. 출전 시간·역할·나이·몸 상태가 결정에 영향을 줍니다(룰 §55). 계약·로스터 계획에 참고하세요.` }); }
  }
  if (typeof twOffseasonGrow === 'function') twOffseasonGrow();
  if (typeof dr2AI === 'function') dr2AI();   // 2라운드 지명자 진로(정식·투웨이) — 투웨이 만료 정리 뒤, AI FA 영입 전   // 정규·FA 성장 뒤에 (방출·전환된 투웨이가 두 번 성장하지 않도록)
  for (const t in G.teams) { const R = G.teams[t]; const sorted = R.map(q => q.est).sort((a, b) => b - a); const coreLine = R.length > 5 ? sorted[4] : 0;
    for (const p of R.slice()) { if (p.years > 0) continue; if (p.rookie && typeof rkExpTag === 'function') rkExpTag(p); if (p.sal > 0) { p.lastSal = p.sal; p.lastSalY = Y + 1; }   /* 맥스 105% 기준(wait.js maxFor) */
      const bub = p.flag.includes('거품') ? uni(1.5, 4) : p.flag.includes('폭발') ? uni(.5, 2) : 0;
      const o = marketOffer(p, Y + 1, bub);
      if (+t === G.user) { R.splice(R.indexOf(p), 1); p.team = null; p.prevSal = p.sal; p.sal = o.sal; p.years = o.yrs; p.rookie = false; G.pending.push(p); continue; }
      const keep = rnd() < (typeof glKeepP === 'function' ? glKeepP(+t, p, coreLine, o) : p.est >= coreLine ? .775 : .25);   /* 구단 목표 반영(aiplan.js glKeepP) */ p.rookie = false; p.flag = p.flag.filter(f => f !== '거품' && f !== '폭발');
      if (keep) { const prev = p.sal; p.sal = o.sal; p.years = o.yrs; if (typeof markRS === 'function') markRS(p, +t, prev, Y + 1); if (typeof faOptFor === 'function' && +t !== G.user) { const op = faOptFor(p, p.years, 'bird'); if (op.yrs) p.years = op.yrs; if (op.opt && p.years >= 2) { const r = raiseOf(p); p.sched = [...Array(p.years).keys()].map(i => p.sal * Math.pow(r, i)); p.opt = [[Y + p.years, op.opt]]; } }   /* AI 재계약에도 옵션(famkt.js faOptFor). 계약 첫 시즌 = Y+1 */ if (p.rkExp && typeof rfaOpen === 'function') rfaOpen(p, Y + 1); } else { R.splice(R.indexOf(p), 1); p.team = null; p.sal = o.sal; p.years = o.yrs; p.exT = +t; p.exY = Y + 1; G.fa.push(p); } } }   /* exT·exY: 지난 시즌을 마친 팀 — 사인 앤 트레이드 자격(wait.js sntFrom) */
  G.coachNew = Object.keys(G.teams).map(Number).filter(t => rnd() < .16 || (G.wins[t] < 25 && rnd() < .3));
  if (typeof stfOffseason === 'function') stfOffseason();   /* 스태프: 우리 감독은 우리가 정한다 · AI 감독 교체 · 계약 만료 (staff.js) */
  G.fa.sort((a, b) => b.est - a.est); excLed(0, Y + 1);   /* 새 리그 연도의 예외 장부를 연다(우리 MLE도 새로) */
  /* FA 시장(famkt.js): 실제 게임은 'off' 며칠 동안 제안·결정이 오가고 프리시즌 시작에 닫힌다. 번인(inst)은 같은 규칙을 바로 끝까지 */
  const instM = inst || G.user == null && !G.career; if (!instM && typeof faOpen === 'function' && typeof twOffseasonFill === 'function') twOffseasonFill();   /* 투웨이는 드래프트 직후(서머리그 전) 바로 — 실제로 미지명 신인 투웨이는 드래프트 밤·다음 날 몰린다. 시장이 닫힐 때(offseasonFinish) 빈자리를 한 번 더 채운다 */
  if (typeof faOpen === 'function') faOpen(Y + 1, instM); else offseasonFinish(Y + 1);
}
/* 시장이 닫힌 뒤 로스터 정리(15명 초과 방출·14명 미만 채우기·투웨이·FA 명단 정리·역할 배정) */
function offseasonFinish(yi) {
  for (const t in G.teams) { const R = G.teams[t]; if (+t === G.user) continue;
    while (R.length > 15) { const c = R.reduce((a, b) => (a.est + (a.rookie && a.pick && a.pick <= 30 ? 5 : 0)) < (b.est + (b.rookie && b.pick && b.pick <= 30 ? 5 : 0)) ? a : b); if (typeof cutPlayer === 'function') cutPlayer(+t, c, { kind: 'cut' }); else { R.splice(R.indexOf(c), 1); c.team = null; c.sal = 0; G.fa.push(c); } }
    while (R.length < 14) R.push(makeFiller(+t)); }
  if (typeof twOffseasonFill === 'function') twOffseasonFill();
  G.fa = G.fa.filter(p => p.age < 34 || (p.age < 38 && p.ovr >= 68)).slice(0, 400);   /* 쓸 만한 34~37세 FA는 남긴다(예전에는 34세+ FA를 오프시즌마다 모두 지웠다 — 실제 노장은 최저 연봉으로 다시 계약) */
  for (const t in G.teams) assignRoles(+t);
}

// ── 번인(요약 시즌) ──
function summarySeason() {
  const roles = beginSeason(); const r = {}; for (const t in G.teams) r[t] = teamRating(+t);
  const m = Object.values(r).reduce((a, b) => a + b, 0) / 30, s = Math.sqrt(Object.values(r).reduce((a, b) => a + (b - m) ** 2, 0) / 30) || 1; const wins = {};
  for (const t in G.teams) { const pw = clamp(.5 + .135 * (r[t] - m) / s, .18, .82); let w = 0; for (let i = 0; i < 82; i++) if (rnd() < pw) w++; wins[t] = w; }
  labelsAndHist(wins); draftSetup(makeClass(G.year));
  while (G.draft.i < 60) aiPickAt(G.draft.i); draftEnd(); if (typeof lbExpiry === 'function') lbExpiry(true); offseasonRest(true); G.year++;
}
function newLeague(seed, user) {
  RNG.s = seed >>> 0 || 1;
  G = { v: 1, lseed: seed >>> 0, capV: 1, nid: 0, year: 0, user: null, teams: {}, fa: [], pending: [], retired: [], news: [], champs: [], wins: {}, coachNew: [], draft: null, drafted: [], scout: null, mleUsed: false,
    inbox: [], iid: 0, metrics: { owner: 55, fan: 55, media: 50 }, easy: true, hist: [], phase: 'pre', t: 0, S: null, po: null, goal: null, autoCut: [], flags: {}, userLog: [], over: false };
  for (let t = 0; t < 30; t++) { G.teams[t] = []; for (let i = 0; i < 15; i++) { const p = makeFiller(t, uni(66, 80)); p.age = Math.floor(uni(21, 32)); p.peak = p.ovr; p.sal = marketOffer(p, 0).sal; p.years = 1 + Math.floor(rnd() * 4); G.teams[t].push(p); } assignRoles(t); }
  for (let i = 0; i < 15; i++) summarySeason();
  // 시계 리셋: 지금을 2026-27(인덱스 0)로
  const n = G.year, D = price(n); const ap = allPlayers().concat(G.fa, G.pending, G.tw ? Object.values(G.tw).flat() : []);
  for (const p of ap) { p.sal /= D; if (p.sched) p.sched = p.sched.map(x => x / D); p.draftYear -= n; p.hist = []; if (p.ext) p.ext = null; }
  G.year = 0; G.news = []; G.drafted = []; G.draft = null; G.retired = []; G.atr = {}; G.ats = {}; G.atg = null; G.atRk = null; G.lotHist = null;
  for (const t in G.teams) assignRoles(+t);
  G.scout = makeClass(0); refineScout(G.scout, 1); if (typeof clPortal === 'function') clPortal(G.scout, 1); if (typeof clsNews === 'function' && G.news) clsNews(G.scout);
  G.coachNew = []; G.user = user;
  return G;
}

// ── 경기 엔진 ──
/* 정규시즌 부상: 하루 발생률·기간 분포(1~3경기 / 4~15 / 16~45 / 시즌 아웃 누적 경계).
   이전 .0045·[.6,.9,.98]은 주전이 시즌 평균 약 78경기를 뛰어 실제보다 결장이 훨씬 적었다 — B-Ref 2023-24~2025-26(2026-12-11 열람) 경기당 30분+ 선수 평균 57~66경기,
   25~30분 59~64경기. 발생률·분포는 설계 추정(트레이드 공백·로테이션 이탈·탱킹 휴식은 따로 모델링하지 않아 시뮬 30분+ 평균은 약 67경기). 시즌 아웃 비율은 1%로 낮춰 시즌당 약 6~8건. */
const INJ_DAY = () => P.INJ_DAY != null ? P.INJ_DAY : .016, INJ_LEN = () => P.INJ_LEN || [.45, .8, .99];
/* 부상 모델 — 룰_선수시스템 §54 (2026-12-11 실제 NBA 기준 보정)
   INJ_P: 로스터 선수 1인·1경기당 부상 확률, ILL_P: 질병(독감 등). 보정 곱(시설·스태프·전술·피로·원정·백투백)은 여기에 곱한다.
   등급 비중 43/44/8/3.5/1.5, 5등급(시즌 아웃) 유형 ACL 35% / 아킬레스 20% / 기타 45%. 부위 비중은 Morikawa 2022 + 추정. */
const INJ_P = .025, ILL_P = .003;
const INJ_PART = [[18, ['무릎 타박상', '무릎 염좌', '무릎 내측인대 염좌', '반월판 손상']], [17, ['발목 통증', '발목 염좌', '고위 발목 염좌', '발목 인대 파열']],
  [15, ['고관절 통증', '햄스트링 긴장', '대퇴부 근육 파열', '고관절 부상']], [8, ['발 통증', '족저근막염', '발 피로골절', '발 골절']], [8, ['허리 통증', '허리 경련', '허리 염좌', '추간판 탈출']],
  [7, ['손가락 염좌', '손목 염좌', '손가락 골절', '손목 골절']], [6, ['종아리 통증', '종아리 긴장', '종아리 근육 파열', '아킬레스건염']], [4, ['어깨 통증', '어깨 염좌', '어깨 탈구', '어깨 와순 파열']],
  [4, ['안면 타박상', '뇌진탕 프로토콜', '뇌진탕', '안와 골절']], [13, ['늑골 타박상', '갈비뼈 타박상', '갈비뼈 골절', '흉부 골절']]];
const ILL_TXT = ['독감', '장염', '감기 몸살', '편도염'], INJ_OTH = ['정강이뼈 골절', '반월판 파열 수술', '발 주상골 골절', '슬개골 골절', '손목 골절 수술'];
/* 부위별 통산 부상 이력 p.injB = { 부위 번호: { n 횟수, g 누적 결장, s 가중치, y 마지막 시즌 } }. injH(최근 10건)와 달리 은퇴까지 남는다.
   다친 적 있는 부위는 다음 부상이 그 부위일 가능성이 커진다(가중치 s 1 ≈ 1.5배, 2 ≈ 2배, 최대 3배 — 발목 염좌·햄스트링 병력이 같은 부위 재부상 위험을 약 2배로 올린다는 연구 수준).
   부상 '횟수' 확률은 그대로이고 어느 부위가 다치는지만 바뀌므로 리그 전체 부상률·결장 경기는 변하지 않는다. 병력이 없는 선수는 난수 사용도 예전과 같다. */
const INJ_BODY = ['무릎', '발목', '고관절·허벅지', '발', '허리', '손·손목', '종아리·아킬레스', '어깨', '얼굴·머리', '갈비뼈·흉부'];
const INJ_BODY_X = { '전방십자인대 파열': 0, '아킬레스건 파열': 6, '정강이뼈 골절': 6, '반월판 파열 수술': 0, '발 주상골 골절': 3, '슬개골 골절': 0, '손목 골절 수술': 5 };
function injBodyOf(txt) { const k = String(txt || '').replace(/^재발 — /, ''); if (k in INJ_BODY_X) return INJ_BODY_X[k]; return INJ_PART.findIndex(([, tx]) => tx.includes(k)); }
function injBodyRec(p, txt, g) {
  const i = injBodyOf(txt); if (i < 0) return; const B = p.injB || (p.injB = {}), b = B[i] || (B[i] = { n: 0, g: 0, s: 0, y: G.year });
  b.n++; b.g += g === 999 ? 82 : g; b.s = Math.round((b.s + (g === 999 ? 2 : g >= 31 ? 1.6 : g >= 13 ? 1.3 : g >= 2 ? 1 : .3)) * 10) / 10; b.y = G.year;
}
const injBodyMul = (p, i) => { const b = p && p.injB && p.injB[i]; return b ? 1 + .5 * Math.min(4, b.s) : 1; };
/* u: [0,1) 난수 함수(정규시즌 rnd, 플레이오프는 해시). ill: 질병이면 1~3경기. p: 선수(부위별 병력 반영, 없으면 예전 그대로). 반환 {g, txt, mt} — mt: 'acl' | 'ach' | 'oth' (시즌 아웃만) */
function injRoll(u, ill, p) {
  if (ill) return { g: 1 + Math.floor(u() * u() * 3), txt: ILL_TXT[Math.floor(u() * ILL_TXT.length)] };
  const hv = p && typeof bioBMI === 'function' && bioBMI(p) > 27, W = p && (p.injB || hv) ? INJ_PART.map(([w], i) => w * injBodyMul(p, i) * (hv && BIO_LOWER.has(i) ? 1.1 : 1)) : INJ_PART.map(([w]) => w), WS = W.reduce((a, b) => a + b, 0);   /* 무거운 선수 하체 비중(bio.js) */
  const r = u(); let k = u() * WS, part = INJ_PART[INJ_PART.length - 1][1]; for (let i = 0; i < W.length; i++) { if (k < W[i]) { part = INJ_PART[i][1]; break; } k -= W[i]; }
  if (r < .33) return { g: 1, txt: part[0] };
  if (r < .72) return { g: 2 + Math.floor(Math.pow(u(), 1.6) * 11), txt: part[1] };
  if (r < .875) return { g: 13 + Math.floor(u() * 18), txt: part[2] };
  if (r < .983) return { g: 31 + Math.floor(u() * 45), txt: part[3] };
  const m = u(); return m < .35 ? { g: 999, txt: '전방십자인대 파열', mt: 'acl' } : m < .55 ? { g: 999, txt: '아킬레스건 파열', mt: 'ach' } : { g: 999, txt: INJ_OTH[Math.floor(u() * INJ_OTH.length)], mt: 'oth' };
}
function alloc(total, w, noise) {
  w = w.map(x => Math.max(1e-6, x * Math.max(.3, gauss(1, noise)))); const s = w.reduce((a, b) => a + b, 0); const raw = w.map(x => total * x / s), fl = raw.map(Math.floor);
  let rem = total - fl.reduce((a, b) => a + b, 0); raw.map((x, i) => [x - fl[i], i]).sort((a, b) => b[0] - a[0]).slice(0, Math.max(0, rem)).forEach(([, i]) => fl[i]++); return fl;
}
/* 정규시즌 일정(2026-12-19, 실제 NBA 방식): 팀당 82경기 = 같은 디비전 4팀 × 4경기(16) + 같은 컨퍼런스 다른 디비전 10팀 중 6팀 × 4경기·4팀 × 3경기(36) + 다른 컨퍼런스 15팀 × 2경기(30).
   홈 41·원정 41: 디비전·4경기 상대는 2-2, 다른 컨퍼런스는 1-1, 3경기 상대 4팀 중 2팀은 우리 홈 2번·2팀은 원정 2번(디비전 쌍마다 5+5 원형으로 짝을 정한다 — 해마다 바뀜).
   경기일마다 30팀이 모두 한 경기(엔진 구조 그대로). 같은 상대와 연달아(7경기일 안) 붙는 일을 피하고, 홈·원정이 한쪽으로 몰리지 않게 그날 홈은 지금까지 홈이 적은 팀.
   pins: { 경기일: [[홈, 원정], …] } — 미리 정한 경기(NBA 컵 조별 리그). 그 경기도 82경기 안에 든다(실제와 같이).
   주 난수를 쓰지 않는다(해시 시드 + 일정 전용 난수). 막히면(드물게 그날 짝이 안 맞으면) 다른 시드로 다시 만든다. */
const SCHED_DIV = () => Object.values(DIVS).map(L => L.map(a => ABBR.indexOf(a)));   /* 앞 3개 동부, 뒤 3개 서부 */
function schedPools(R) {   /* 쌍(작은 번호*30+큰 번호) → 홈 팀 목록(경기 수만큼) */
  const D = SCHED_DIV(), dv = [], cf = t => t < 15 ? 0 : 1, P = new Map(), add = (a, b, hs) => P.set(Math.min(a, b) * 30 + Math.max(a, b), hs);
  D.forEach((L, i) => L.forEach(t => dv[t] = i));
  const heavy = new Map();   /* 3경기 쌍: 키 → 홈 2번 팀 */
  for (const c of [0, 1]) { const ds = [0, 1, 2].map(k => D[c * 3 + k]); for (const [x, y] of [[0, 1], [0, 2], [1, 2]]) { const A = ds[x], B = ds[y], s = Math.floor(R() * 5);
    for (let i = 0; i < 5; i++) { const b1 = B[(i + s) % 5], b2 = B[(i + s + 1) % 5]; heavy.set(Math.min(A[i], b1) * 30 + Math.max(A[i], b1), A[i]); heavy.set(Math.min(A[i], b2) * 30 + Math.max(A[i], b2), b2); } } }
  for (let a = 0; a < 30; a++) for (let b = a + 1; b < 30; b++) {
    const k = a * 30 + b;
    if (cf(a) !== cf(b)) add(a, b, [a, b]);
    else if (dv[a] === dv[b]) add(a, b, [a, a, b, b]);
    else if (heavy.has(k)) { const h = heavy.get(k); add(a, b, [h, h, h === a ? b : a]); }
    else add(a, b, [a, a, b, b]);
  }
  return P;
}
function schedMatch(n, adj, init) {   /* 최대 매칭(Edmonds blossom). adj[v]: 이웃 목록(선호 순). init: 처음 짝(-1 없음) */
  const match = init.slice(), p = Array(n), base = Array(n), used = Array(n), blos = Array(n), q = [];
  const lca = (a, b) => { const u = Array(n).fill(false); for (;;) { a = base[a]; u[a] = true; if (match[a] < 0) break; a = p[match[a]]; } for (;;) { b = base[b]; if (u[b]) return b; b = p[match[b]]; } };
  const mark = (v, b, ch) => { while (base[v] !== b) { blos[base[v]] = blos[base[match[v]]] = true; p[v] = ch; ch = match[v]; v = p[match[v]]; } };
  const find = root => { used.fill(false); p.fill(-1); for (let i = 0; i < n; i++) base[i] = i; used[root] = true; q.length = 0; q.push(root);
    for (let qh = 0; qh < q.length; qh++) { const v = q[qh];
      for (const to of adj[v]) { if (base[v] === base[to] || match[v] === to) continue;
        if (to === root || (match[to] >= 0 && p[match[to]] >= 0)) { const cb = lca(v, to); blos.fill(false); mark(v, cb, to); mark(to, cb, v);
          for (let i = 0; i < n; i++) if (blos[base[i]]) { base[i] = cb; if (!used[i]) { used[i] = true; q.push(i); } } }
        else if (p[to] < 0) { p[to] = v; if (match[to] < 0) return to; used[match[to]] = true; q.push(match[to]); } } }
    return -1; };
  for (let v = 0; v < n; v++) if (match[v] < 0) { let u = find(v); while (u >= 0) { const pv = p[u], ppv = match[pv]; match[u] = pv; match[pv] = u; u = ppv; } }
  return match;
}
function schedTry(R, pins, days) {
  const P = schedPools(R), rem = new Map([...P].map(([k, v]) => [k, v.length])), last = new Map(), H = Array(30).fill(0), N = Array(30).fill(0), out = [];
  const take = (k, h) => { const L = P.get(k); const i = L.indexOf(h); if (i < 0) return false; L.splice(i, 1); rem.set(k, L.length); return true; };
  for (const d in pins || {}) for (const [h, a] of pins[d]) { const k = Math.min(h, a) * 30 + Math.max(h, a); if (!take(k, h) && !take(k, a)) return null; }
  for (let d = 0; d < days; d++) {
    const fix = (pins && pins[d] || []).map(x => x.slice()), busy = new Set(fix.flat()), free = [...Array(30).keys()].filter(t => !busy.has(t)), ix = new Map(free.map((t, i) => [t, i])), n = free.length;
    const left = days - d, E = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = free[i], b = free[j], k = a * 30 + b, r = rem.get(k); if (!r) continue;
      const ld = last.has(k) ? d - last.get(k) : 99; E.push([r * 4 - (ld < 3 ? 40 : ld < 8 ? 12 : 0) + R() * 3, i, j]); }
    E.sort((x, y) => y[0] - x[0]);
    const m0 = Array(n).fill(-1); for (const [, i, j] of E) if (m0[i] < 0 && m0[j] < 0) { m0[i] = j; m0[j] = i; }
    let m = m0; if (m.some(x => x < 0)) { const adj = Array.from({ length: n }, () => []); for (const [, i, j] of E) { adj[i].push(j); adj[j].push(i); } m = schedMatch(n, adj, m0); if (m.some(x => x < 0)) return null; }
    const day = fix;
    for (let i = 0; i < n; i++) { const j = m[i]; if (j < i) continue; const a = free[i], b = free[j], k = a * 30 + b, L = P.get(k), ca = L.includes(a), cb = L.includes(b);
      const h = ca && cb ? (H[a] * N[b] < H[b] * N[a] || (H[a] * N[b] === H[b] * N[a] && R() < .5) ? a : b) : ca ? a : b; take(k, h); day.push([h, h === a ? b : a]); }
    for (const [h, a] of day) { H[h]++; N[h]++; N[a]++; last.set(Math.min(h, a) * 30 + Math.max(h, a), d); }
    for (let i = day.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [day[i], day[j]] = [day[j], day[i]]; }
    out.push(day);
  }
  return out;
}
function schedGen(key, pins) {
  for (let at = 0; at < 40; at++) { const R = pxRng((hrand(hsalt(), 'sched', key, at) * 4294967296) >>> 0), s = schedTry(R, pins, 82); if (s) return s; }
  throw new Error('일정을 만들지 못했습니다');
}
function newSeason() {
  const sched = schedGen(G.year);   /* 실제 NBA 방식 일정(위) — 전에는 경기일마다 무작위 짝이라 홈경기가 팀마다 33~51, 같은 상대와 0~9번이었다 */
  const S = { sched, day: 0, inj: {}, rec: {}, streak: {}, allstar: null, deadlineDone: false, checked20: false, roles: null, mu: 0, sd: 1 }; const lk = typeof lbLockDays === 'function' ? lbLockDays() : 0; if (lk) S.lock = lk;   /* 직장 폐쇄 시즌 단축: 앞 경기일 취소(labor.js) */
  for (let t = 0; t < 30; t++) { S.rec[t] = [0, 0]; S.streak[t] = 0; }
  const st = []; for (let t = 0; t < 30; t++) st.push(strength(S, t)); S.st0 = st.map(v => Math.round(v * 100) / 100); S.mu = st.reduce((a, b) => a + b, 0) / 30; S.sd = Math.sqrt(st.reduce((a, b) => a + (b - S.mu) ** 2, 0) / 30) || 1; return S;
}
const activeOf = (S, t) => { const H = (H0 => typeof glaAct === 'function' ? glaAct(S, H0) : H0)(G.teams[t].filter(p => !S.inj[p.id])), A0 = H.filter(p => !(S.dnp && !S.poOn && S.dnp[p.id])), A = A0.length < 9 ? H : A0;   /* 부상자가 많아 9명이 안 되면 그날 휴식은 취소 */   /* 정규시즌 그날 휴식(load.js) 제외 */ return typeof twActive === 'function' ? A.concat(twActive(S, t, A.length)) : A; };   // 투웨이: 정규시즌 콜업분 포함
function strength(S, t) { const M = S.poOn && typeof poGMPG === 'function' ? poGMPG(t) : P.GMPG, act = promoteTargets(activeOf(S, t).sort((a, b) => b.ovr - a.ovr), t, M); const pen = typeof stfPen === 'function' ? stfPen : () => 0; return (A10 => { const Mm = S.poOn && typeof poMins === 'function' ? poMins(S, t, A10) : M, fp = S.poOn && typeof fatPen === 'function' ? fatPen : S._rl && typeof rlPen === 'function' ? rlPen : () => 0; return A10.reduce((a, p, i) => a + (p.ovr - 70 - pen(S, p) - fp(S, p)) * (Mm[i] || 0), 0); })(act.slice(0, 10)) / 240 + (typeof stfTeamAdj === 'function' ? stfTeamAdj(t) : 0); }
function say(txt, kind = 'news', extra = {}) { G.news.push(Object.assign({ d: dateStr(), txt, kind }, extra)); if (G.news.length > 400) G.news.shift(); }
/* 폼(§75-A): 최근 10경기 성적(득점 + 0.7×리바 + 0.7×어시)을 시즌 평균과 비교한 흐름 표시 — 능력치(OVR)는 바꾸지 않는다. 20경기 이상, 이전 평균 4 이상일 때만 */
function formOf(p) { const ss = p && p.ss; if (!ss || ss.g < 20 || !ss.f10 || ss.f10.length < 10) return null; const v = (a, b, c) => a + .7 * b + .7 * c, F = ss.f10, l = F.reduce((a, x) => a + v(x[0], x[1], x[2]), 0) / 10,
    s = (v(ss.pts, ss.reb, ss.ast) - l * 10) / (ss.g - 10); if (s < 4) return null;   /* 비교 기준: 최근 10경기를 뺀 그 전 경기 평균 */
  const r = l / s, P10 = ss.f10.reduce((a, x) => a + x[0], 0) / 10; return { r, k: r >= 1.2 ? 'hot' : r <= .85 ? 'cold' : 'norm', p10: P10, ps: ss.pts / ss.g }; }
/* 박스 분배 집중도(2026-12-12 보정): 팀 득점·리바운드·어시스트 총량은 고정이고 선수 몫만 나눈다. 실제 기록 비율(사용률·ORB%+DRB%·AST%)을 그대로(1제곱) 쓰면
   코트 위 합이 실제보다 높아(게임 출전 가중 사용률 20.6 vs 실제 20.0) 상위 선수 기록이 눌렸다(실제 대비 득점 상위 15명 0.98·리바 0.87·어시 0.86, 8시드).
   리바·어시에 지수 1.25를 주면 하위·중위·상위 3분위와 상위 15명 모두 실제의 0.94~0.98 — 리그 1위 리바 13.5·어시 9.7(실제 13~14·10~12).
   득점은 1(그대로): 상위 15명이 이미 0.98이고, 1.08을 주면 상위는 1.01이 되지만 사용률이 낮은 신인 득점원(시즌당 15점+ 신인)이 1.4명 → 0.6명으로 줄어 실제(약 1~3명)보다 적어짐 */
const BX_K = { u: 1, r: 1.25, a: 1.25 };
/* 가비지 타임(포제션 엔진, wnoypv 2026-12-12 작업을 포제션 엔진으로 옮김): 정규시즌 4쿼터 막판 점수 차가 크면 양 팀 모두 로테이션 밖 벤치(활성 11~13번째)를 넣는다.
   실제 NBA는 한 경기에 팀당 10명 넘게 뛰는 일이 흔하고 2023-24~2025-26 40경기 이상 출전자가 시즌당 352~367명(B-Ref, 2026-12-11 열람)인데 10인 고정 로테이션만으로는 약 305명이었다.
   기준: 마지막 1분에 12점+(설계 추정). 4분 20점+·2분 15점+로 하면 40경기+ 출전자는 실제에 더 가깝지만(331~339명) 득점 상위 15명 출전이 33.1 → 32.1분으로 줄어
   실제(B-Ref 34.1분)에서 더 멀어졌다. 마지막 1분 12점+: 40경기+ 출전자 309~314 → 336~342명, 상위 15명 출전 −0.5분(2시드 시즌 1). 그때 20점+면 벤치 3명, 아니면 2명,
   나머지 자리는 출전 계획이 가장 적은 로테이션 선수. 플레이오프·연장은 없음. 주 난수를 더 쓰지 않는다(판정은 점수만 본다). */
const GBG = [[47, 12]], GBG_BIG = 20;
function boxFor(S, t, pts, ot = 0, pre) {   /* pre: 포제션 엔진이 만든 박스({L, P}) — 있으면 기록만 한다. 없으면 예전 분배(테스트·경계 fixture용) */
  if (pre) return boxRec(S, t, pre.P, pre.L);
  const po = !!S.poOn && typeof poGMPG === 'function', M0 = po ? poGMPG(t) : P.GMPG;   // 플레이오프 박스(경기센터): 감독별 7~9인 로테이션·피로에 따른 출전 상한(fatigue.js), 기록은 p.ps[라운드]
  const all = promoteTargets(activeOf(S, t).sort((a, b) => b.est - a.est), t, M0); let act = all.slice(0, 10), M = M0;
  if (po && typeof poMins === 'function') { const Mm = poMins(S, t, act); act = act.filter((p, i) => Mm[i] >= 2); M = Mm.filter(m => m >= 2);   /* 2분 미만 배정은 출전 없음(나머지가 흡수) */ } else if (po) act = act.slice(0, M0.filter(m => m > 0).length);
  const TM = 240 + 25 * ot, CAP = (po ? 46 : 42) + 5 * ot; let mins = act.map((p, i) => (!po && typeof rtMin === 'function' ? rtMin(rtSync(p), M[i]) : M[i]) * Math.max(.6, gauss(1, .1))); mins = minFit(mins, TM, CAP);
  if (S.poOn && typeof poMinsAdj === 'function') mins = poMinsAdj(S, t, act, mins);   // 플레이오프: 경기 중 부상(일찍 빠짐). 1인 상한은 플레이오프 46분(부상·퇴장·피로 조정 흡수)
  const FO = (S._fo || {})[t], fi = FO != null ? act.findIndex(p => p.id === FO) : -1;   // 6반칙 퇴장: 그 선수는 일찍 빠지고 나머지가 시간을 나눠 맡는다
  if (fi >= 0) { const keep = Math.max(6, Math.round(mins[fi] * (.5 + .35 * hrand(hsalt(), 'gfom', G.year, typeof gcK === 'function' ? gcK(S) : S.day, t, FO)))), d = mins[fi] - keep;
    if (d > 0) { mins[fi] = keep; const os = mins.reduce((a, m, i) => i === fi ? a : a + m, 0); mins = mins.map((m, i) => i === fi ? m : Math.min(CAP, m + d * m / os)); } }
  if (typeof gcMins === 'function') mins = gcMins(mins, TM, CAP);   // 정수 분·팀 합 240(+연장 25)
  const w = [], wr = [], RB = act.map(p => typeof rtBox === 'function' ? rtBox(p) : null);   // 선수별 실제 기록 비율(ratings.js)
  act.forEach((p, i) => { const m = mins[i], usg = p.usg || Math.max(.12, p.usgVis * .8), ts = p.ts - rkTs(p) - Math.max(0, usg - pUsgCeil(p)) * .6; w.push(Math.pow(usg / .2, BX_K.u) * .2 * m * PPP(ts));
    const big = BIGS.has(p.arch), gd = GUARDS.has(p.arch), r = RB[i];
    wr.push(r ? m * Math.pow(r.orb + r.drb, BX_K.r) : m * (big ? 3 : gd ? .7 : 1.2)); });   /* 리바운드: 공격·수비 리바운드 기회가 팀당 경기 약 43.5회로 비슷해(TmORB+OppDRB ≈ TmDRB+OppORB, B-Ref 리그 평균) 기대 리바운드 ∝ 출전 × (ORB% + DRB%) */
  const tb = typeof tacBox === 'function' ? tacBox(S, t) : null;   // 전술별 분배(아이솔레이션 집중·모션 분산·포스트 빅맨·스페이스 슈터)
  if (tb) { const top = w.indexOf(Math.max(...w)); w.forEach((x, i) => { let y = tb.flat !== 1 ? Math.pow(x, tb.flat) : x; if (i === top) y *= tb.iso; if (BIGS.has(act[i].arch)) y *= tb.big; if (TS.sh.has(act[i].arch)) y *= tb.sh; if (tb.lockId === act[i].id) y *= .85; if (tb.g7 && i === top) y *= 1.25; if (tb.g7all && isClo(act[i]) && act[i].ovr >= 80) y *= 1.15; w[i] = y; }); }   // 플레이오프: 에이스 잠금 −15%·7차전 몰아주기·7차전 클로저
  const Pp = alloc(pts, w, .18), Rb = alloc(Math.round(gauss(po ? 42.5 : 44, 4)), wr, .3);
  const X = typeof gcLines === 'function' ? gcLines(S, t, act, mins, Pp) : null;   // 슈팅·스틸·블록·턴오버(경기센터, 해시 — 주 난수 미사용이라 순서를 앞당겨도 경기 난수열 불변)
  /* 어시스트: AST% = 어시스트 ÷ (코트에 있는 동안 팀 야투 성공 − 자기 야투 성공). 기대 어시스트 ∝ AST% × (출전/48 × 팀 야투 성공 − 자기 야투 성공) */
  const tfg = X ? X.reduce((a, e) => a + e.fgm, 0) : pts / 2.3, wa = act.map((p, i) => { const m = mins[i], r = RB[i], fg = X ? X[i].fgm : Pp[i] / 2.3;
    if (!r) { const big = BIGS.has(p.arch), gd = GUARDS.has(p.arch), usg = p.usg || .18; return m * (big ? .8 : gd ? 3 : 1.2) * (.6 + usg * 2); } return Math.pow(r.ast, BX_K.a) * Math.max(m / 48 * tfg * .3, m / 48 * tfg - fg); });
  const A = alloc(Math.max(5, Math.round(pts * (po ? .216 : .235) * (tb ? tb.ast : 1) + gauss(0, 2.5))), wa, .3);
  const lines = act.map((p, i) => { const ln = { id: p.id, n: p.name, min: Math.round(mins[i]), pts: Pp[i], reb: Rb[i], ast: A[i] };
    if (X) { const e = X[i]; for (const f of ['fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'stl', 'blk', 'tov', 'pf']) ln[f] = e[f]; if (e.fo) ln.fo = 1; if (e.hurt) ln.hurt = 1; } return ln; });
  return boxRec(S, t, act, lines);
}
function boxRec(S, t, act, lines) {   /* 박스 한 줄씩 시즌(p.ss)·플레이오프 라운드(p.ps) 누적, 폼·투웨이 출전·소식 */
  const po = !!S.poOn && typeof poGMPG === 'function', st5 = new Set(po ? [] : lines.map((l, i) => i).sort((a, b) => lines[b].min - lines[a].min || a - b).slice(0, 5));   /* 선발 = 그 경기 출전 분 상위 5명(포제션 엔진 pxSlots와 같은 기준) — QO 선발 기준(rookie.js)에 쓴다 */
  act.forEach((p, i) => { const ln = lines[i]; let ss; if (po) { const R = p.ps = p.ps || []; ss = R[S.poRound || 0] = R[S.poRound || 0] || { g: 0, min: 0, pts: 0, reb: 0, ast: 0, hi: 0 }; } else { ss = p.ss; if (!ss) ss = p.ss = { g: 0, min: 0, pts: 0, reb: 0, ast: 0, hi: 0 }; }
    ss.g++; if (!po) { if (st5.has(i)) ss.gs = (ss.gs || 0) + 1; if (ln.min >= 20) ss.g20 = (ss.g20 || 0) + 1; else if (ln.min >= 15) ss.g15 = (ss.g15 || 0) + 1; } ss.min += ln.min; ss.pts += ln.pts; ss.reb += ln.reb; ss.ast += ln.ast; ss.hi = Math.max(ss.hi, ln.pts); if (!po) { const f = ss.f10 = ss.f10 || []; f.push([ln.pts, ln.reb, ln.ast]); if (f.length > 10) f.shift(); }   /* 폼: 최근 10경기 박스(§75-A) */ if (!po && p.tw && typeof twPlayed === 'function') twPlayed(p, S);
    if (ln.fga != null) { ss.gx = (ss.gx || 0) + 1; for (const f of ['fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'stl', 'blk', 'tov', 'pf']) ss[f] = (ss[f] || 0) + ln[f]; if (ln.orb != null) ss.oreb = (ss.oreb || 0) + ln.orb; if (ln.fo) ss.fo = (ss.fo || 0) + 1; }
    if (!po && ln.pm != null) { ss.pm = (ss.pm || 0) + ln.pm; if (ln.c) { ss.cg = (ss.cg || 0) + 1; ss.cp = (ss.cp || 0) + ln.c[0]; ss.cfa = (ss.cfa || 0) + ln.c[1]; ss.cfm = (ss.cfm || 0) + ln.c[2]; ss.cpm = (ss.cpm || 0) + ln.c[3]; } if (ln.d) { ss.dfa = (ss.dfa || 0) + ln.d[0]; ss.dfm = (ss.dfm || 0) + ln.d[1]; ss.dfx = Math.round(((ss.dfx || 0) + ln.d[2]) * 100) / 100; } }   /* 수상용 공개 기록: +/-·클러치(경기·득점·야투·+/-)·수비 상대 야투 */
    if (po) return;   // 플레이오프는 라운드 공개 전에 소식을 내지 않는다
    if (ln.pts >= 40) say(`${p.name}(${ABBR[t]}) ${ln.pts}점 폭발!`, 'hot'); else if (ln.pts >= 10 && ln.reb >= 10 && ln.ast >= 10) say(`${p.name}(${ABBR[t]}) 트리플더블 ${ln.pts}-${ln.reb}-${ln.ast}`, 'hot'); });
  return lines;
}
/* ── 포제션 엔진(룰_경기엔진 [ENG-PX], 2026-12-12) ──────────────────────────────────────────────────────────────
   경기 결과를 팀 전력(OVR 합) 공식으로 정하던 방식을 바꿔, 매 포제션을 선수 성향·세부 능력치·숨은 기여로 직접 치른다. 점수·승패·쿼터·연장·박스 기록이 모두 같은 플레이에서 나온다.
   한 포제션: 공 가진 선수(사용률 비례) → 턴오버(TOV%·상대 스틸) / 자유투 트립(FTr) / 야투(3점 비중·골밑·근거리·중거리 분포) → 성공률(3P%·TS%에서 푼 2P% × 구역 능력치,
   상대 코트 위 외곽·골밑 수비 능력치, 숨은 기여, 홈·케미·전술·클러치) → 블록(BLK%) → 리바운드(ORB% 합 대 DRB% 합) → 어시스트(AST%·피어시스트 비중).
   출전 분은 기존 박스 규칙(감독 순위표·실제 역할 출전·플레이오프 로테이션·피로·경기 중 부상·6반칙)을 그대로 쓰고, 1분 단위 코트 위 5명 배치로 나눈다(선발 시작·클로저 마무리).
   난수: 경기마다 주 난수 1회로 시드를 받아 엔진 전용 난수(mulberry32)를 쓴다 — 경기 안의 난수 사용량이 바뀌어도 시즌 난수열(부상 등)은 경기 수만큼만 움직인다.
   보정값 출처: 리그 평균(B-Ref 2025-26 정규·2026 플레이오프 팀 경기당, boxaudit 표), 구역별 2점 성공률(설계 추정 — NBA 슛 거리별 리그 평균 근사),
   수비·OVR·숨은 기여·클러치 강도는 여러 시드 장기 시뮬레이션의 팀 승수 분포·실제 선수 기록 비율로 맞춘 설계값(측정은 룰_경기엔진 [ENG-PX]). */
const PX = { szL: .139, szW: .070, skE: .045, pace: 98.2, poPace: 93.8, poTo: 1.035, poStl: .86, poEff: .915, poAst: .9, poNs: .12, Z: [.655, .44, .425], ns: .087, tmReb: .115, stl: .58, kP: .08, kI: .08, kH: .003, kO: .005, kE: .03, kTo: .5, kC: .3, kOff: -.058, k3: .05, kT: .25, kHv: 1.6, kOr: 1, kB: .9, kL: .06, lgStl: 8, lgAst: 78, ftOr: .5, eR: 1.25, eA: 1.25,
  kq: .65, f3: .2, a1: [.105, .05, .017, .004], trS: .6, trD: .28, trO: .03, trT: 4, trQ: 1.2, tr3: .8, trR: 1.8, trE: .25, trDf: .5, hcL: 1.08, kTv: 1.06, hc3: 1.02, hcR: .63,
  mWp: .45, mWi: .3, hpB: .22, hpK: .05, hpS: .03, koB: .38, koS: .08, koE: .15, hlE: .35, nhE: .07, hlB: 1.5, nhB: .95, ct: .055, ctE: .15, ctO: .03, kSp: .05, rS: .05, sc3: .35, asK: .95, asP: .85, e3: .75,
  xsT: 1, xsK: 2, xsM: .45, xsD: 4, xsL: .35, xsB: .05, xsP: .3, hcM: 1.12,
  rsS: 6, rsH: 4, rsB: 4, luT: .12, luS: .05,
  tpO: .25, tpB: .04, tpS: .03, tpT: .06 };
/* 포제션 보완(2026-12-14): 앤드원·3점 슛 파울(자유투 3개)·팀 파울 보너스·속공.
   실제 기준: B-Ref 2025-26 리그 평균(팀 경기당 FTA 23.5·PF 19.9·TOV 14.5). 자유투가 어떤 파울에서 나왔는지(슛 파울·앤드원·3점 파울·보너스)와 속공 비중·효율은
   NBA 트래킹(stats.nba.com)·Synergy·Cleaning the Glass 자료라 여기서 열지 못해 설계 추정값이다:
   팀 경기당 2점 슛 파울 약 7회·3점 슛 파울 약 0.6회·앤드원 약 2.4회·보너스 자유투 트립 약 2.3회, 속공 비중 약 14%·속공 포제션당 득점 약 1.24(전체 약 1.14).
   kq: 선수 FTr로 낸 슛 파울 확률 배율(앤드원·보너스 자유투가 따로 생겨 전체 FTA가 실제와 같도록), a1: 성공한 슛이 앤드원일 확률(골밑·근거리·중거리·3점, 선수 FTr/0.27 배),
   f3: 슛 파울이 3점 시도에서 났을 확률 = 3점 비중 × f3, trS·trD·trO: 스틸·수비 리바운드·그 외(득점·데드볼) 뒤 속공 확률, trT: 속공 시간(4~10초),
   trQ: 속공 파울 배율, tr3·trR: 속공 3점·골밑 비중 배율, trE: 속공 2점 로짓 가산, trDf: 속공 때 수비 영향 배율, hcL·hc3·hcR: 하프코트 시간·3점·골밑 배율(전체 슛 분포·포제션 수가 실제와 같도록),
   kTv: 턴오버 배율(보너스 자유투로 끝나는 공격만큼 줄어든 실책 보정), kOff −0.02 → −0.052·k3 +0.05(3점 로짓)·poEff 0.955 → 0.945·poNs 0.1 → 0.12(앤드원·속공으로 늘어난 득점, 3점·플레이오프 파울을 실제에 맞춤).
   보너스: 쿼터 팀 파울 5번째(연장 4번째)부터, 또는 쿼터 마지막 2분 두 번째 파울부터 비슈팅 파울도 자유투 2개(NBA 규칙). */
/* 매치업·도움 수비·공간·오프볼(2026-12-14, 룰_경기엔진 [ENG-PX]): mWp·mWi 슛 수비에서 담당 수비수 비중(외곽·골밑, 나머지는 5명 평균) · hpB·hpK·hpS 도움 수비 확률(기본·도움 수비수 골밑 수비 10점당·공간 1당) ·
   koB·koS·koE 도움이 왔을 때 킥아웃 확률·공간 배율·빈 3점 로짓 · hlE·nhE 견제된/견제 없는 골밑 로짓 · hlB·nhB 블록 배율 · ct·ctE·ctO 컷인 확률·로짓·오프볼 10점당 · kSp·rS 공간 1당 골밑 로짓·골밑 비중 ·
   xsT·xsK·xsM 슛 선택 기준 기대 득점·배율·최대 패스 확률 · xsD 패스 1번 시간 · xsB·xsL 슛 시계 막판 기본 확률·패스 1번당 · xsP 막판 슛 로짓 감점 · hcM 하프코트 중거리 배율(xPTS 슛 선택, 2026-12-14) · rsS·rsH·rsB 1분 배치 가점(에이스 엇갈림·볼 핸들러·빅맨 셋 감점, 분 단위) · luT·luS 볼 핸들러 없는 공격의 실책 배율·슛 로짓(로테이션·라인업, 2026-12-14) ·
   sc3 슈터 값 기준 3점 비중 · asK 일반 어시스트 배율 · asP 컷인·킥아웃 어시스트 확률 · e3 플레이오프 효율 하락 중 3점에서 되돌리는 몫(0.75 → 3점은 하락의 25%만) — 이때 poEff 0.945 → 0.915·poAst 0.86 → 0.9·kOff −0.052 → −0.058. 빈도·효율은 트래킹·Synergy 자료를 열지 못해 설계 추정, 리그 박스 평균(B-Ref 2025-26)에 맞춰 hcR·hc3·asK를 다시 잡았다. */
/* tpO·tpB·tpS·tpT(2026-12-14 경기 중 전술 — ingame.js aiCo '에이스 봉쇄'): 봉쇄당한 선수가 공을 잡으면 tpO 확률로 다른 선수에게 빼고(받은 선수 슛 로짓 +tpB, 수적 우위) 아니면 본인 슛 로짓 −tpS·실책 ×(1+tpT). 설계 추정값.
   hc3 1.05 → 1.02: 뒤진 팀이 3점을 늘리는 경기 중 조정이 생겨 리그 3점 시도가 경기당 약 1개 늘어난 만큼 되돌림(리그 평균은 그대로) */
/* poTo(2026-12-13): 플레이오프 포제션당 실책 배율. 실제 2026 플레이오프 경기당 실책 14.4 = 정규 14.5와 거의 같은데 페이스는 느리다(포제션당 실책이 약 3.5% 많다, B-Ref). poStl: 플레이오프 실책 중 스틸 비중 — 실제 8.0/14.4 = 56%(정규 8.4/14.5 = 58%)인데 게임은 65%(잘 막는 주전이 오래 뛰어서) → ×0.86.
   같은 실책률을 쓰면 게임 플레이오프 실책이 13.2~13.6(boxaudit B7, 시드 3묶음)으로 낮았다. 1.035 = (14.4/14.5)×(정규 페이스/플레이오프 페이스 97.6/93.8) */
/* PX: pace·poPace 포제션(팀당 48분) · poEff·poAst·poNs 플레이오프 효율·어시스트·비슈팅 파울 · Z 구역별 리그 2점 성공률(골밑·근거리·중거리) · ns 비슈팅 파울 확률 · tmReb 팀 리바운드 비율 ·
   stl 턴오버 중 스틸 비율(8.4/14.5) · kP·kI 외곽·골밑 수비 능력치 10점당 로짓 · kH 숨은 기여 1점당 · kO 코트 위 OVR 1점당 · kE 기대 점수 차 1점당 · kTo 상대 스틸 → 턴오버 · kC 클러치 값 ·
   kOff 전체 효율 · kT 막판 1~3점 뒤진 공격 집중 · kB 블록 · kL 점수 차 10점당 · lgStl·lgAst 코트 위 STL%·AST% 합 기준 · ftOr 자유투 뒤 공격 리바운드 배율 · eR·eA 리바·어시 기록 집중 지수 */
function pxRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pxSig = x => 1 / (1 + Math.exp(-x)), pxLog = p => Math.log(p / (1 - p));
function pxRef() {   /* 리그 기준 수비 능력치(코트 위 평균 비교용): 팀별 OVR 상위 8명 평균 — 해마다 다시 */
  const k = G.year + '|' + (G.S ? 1 : 0), c = G.pxRef; if (c && c.k === k) return c;   /* 게임 상태(G.pxRef)에 둔다 — 전에는 모듈 변수라 같은 페이지의 다른 리그 값을 다시 쓰고, 저장을 불러오면 시즌 중간 로스터로 다시 계산돼 결과가 달라졌다 */ let n = 0, a = 0, b = 0;
  for (const t in G.teams) for (const p of G.teams[t].slice().sort((x, y) => y.ovr - x.ovr).slice(0, 8)) { const d = pxDef(p); a += d[0]; b += d[1]; n++; }
  let sp = 0, hd = 0, nt = 0; for (const t in G.teams) { const L = G.teams[t].slice().sort((x, y) => y.ovr - x.ovr), L8 = L.slice(0, 8), L5 = L.slice(0, 5); if (!L5.length) continue; nt++;
    sp += L8.reduce((s, p) => { const b = rtBox(p); return s + pxSc(clamp(b.t3, 0, .95), clamp(b.p3, .15, .5)); }, 0) / L8.length * 5; hd += Math.max(...L5.map(p => pxDef(p)[1])); }   /* 리그 기준 공간(코트 위 슈터 값 합)·도움 수비수(주전 5명 중 골밑 수비 최고) */
  return (G.pxRef = { k, dP: n ? a / n : 55, dI: n ? b / n : 55, sp: nt ? sp / nt : 3, hd: nt ? hd / nt : 62 });
}
function pxSc(t3, p3) { return clamp(t3 / PX.sc3, 0, 1) * clamp((p3 - .31) / .06, 0, 1); }   /* 슈터 값 0~1(공간): 3점 비중 0.35 이상·3P% 0.37 이상이면 1 — 수비가 떨어질 수 없는 선수 */
const pxPn = p => { const q = String(p.bPos || posP(p)); return q[0] === 'C' ? 5 : q === 'PF' ? 4 : q === 'SF' ? 3 : q === 'SG' ? 2 : q === 'PG' ? 1 : q[0] === 'G' ? 1.5 : q[0] === 'F' ? 3.5 : 3; };   /* 포지션 번호(매치업 짝짓기) */
/* 체격(2026-12-19, bio.js): 길이 L = (등록 키 + 윙스팬)/2, 몸무게 W. 선수 기록(구역별 성공률·리바운드%·블록%)은 평소 매치업(같은 포지션 수비수) 안에서 나온 값이라
   체격 효과는 '평소와 다른 만큼'만 더한다: 매치업 차이 = (수비수 포지션 평균 − 슈터 포지션 평균) + 0.5 × (수비수 개인 − 그 포지션 평균).
   개인 편차를 절반만 넣는 건 수비수 골밑 수비 능력치가 블록%·DBPM 등 기록에서 나와 길이의 일부를 이미 담기 때문(가정). 슈터 자신의 길이는 그 선수 성공률에 이미 들어 있어 넣지 않는다.
   크기(실측 회귀, B-Ref 2025~27 슈팅 구역 × 컴바인·실측 윙스팬 선수 ~200명, 포지션 평균 대비 편차): 림(0~3피트) 성공률 로짓 +0.139 / 길이 10cm(표준오차 약 .04),
   3~10피트 로짓 +0.070 / 몸무게 10kg(약 .02). 반대 방향(림 길이 → 3~10피트, 몸무게 → 림)은 0에 가까워 넣지 않는다. 리바운드·블록은 실제 리바운드%·블록%가 체격을 이미 담아 따로 넣지 않는다. */
const PX_POS_L = { 1: 193.6, 1.5: 196.7, 2: 199.7, 3: 205.9, 3.5: 207.5, 4: 209.1, 5: 216.3 }, PX_POS_W = { 1: 87.7, 1.5: 89.7, 2: 91.6, 3: 97.0, 3.5: 100.5, 4: 104.1, 5: 111.9 };   // 포지션 번호별 평균 길이(컴바인·실측 로스터)·몸무게(로스터 530명)
function pxBody(p) { const B = typeof bodyOf === 'function' ? bodyOf(p) : null, n = pxPn(p), mL = PX_POS_L[n] || 205.9, mW = PX_POS_W[n] || 97;
  return { bL: mL, bW: mW, dL: B ? (B.ht + B.ws) / 2 - mL : 0, dW: B && B.wt ? B.wt - mW : 0, bAth: typeof bioAth === 'function' ? bioAth(p) : 0 }; }
const pxMm = (d, x, k) => k === 'L' ? (d.bL - x.bL) + .5 * d.dL : (d.bW - x.bW) + .5 * d.dW;   /* 매치업 체격 차(수비수 쪽이 크면 +) */
function pxDef(p) { rtSync(p); const A = k => p.at ? p.at[RT_IX[k]] : 55; return [.35 * A('perim') + .25 * A('lat') + .25 * A('diq') + .15 * A('stl'), .35 * A('intd') + .25 * A('blk') + .15 * A('str') + .1 * A('vert') + .15 * A('diq')]; }
function pxP(S, p) {   /* 경기용 선수 값: 실제 기록 비율(성향)·능력치·숨은 기여 */
  rtSync(p); const t = p.tn, A = k => p.at ? p.at[RT_IX[k]] : 60, b = rtBox(p), pen = typeof stfPen === 'function' ? stfPen(S, p) : 0,
    fp = S.poOn && typeof fatPen === 'function' ? fatPen(S, p) : S._rl && typeof rlPen === 'function' ? rlPen(S, p) : 0;
  const cy = typeof gevCY === 'function' ? gevCY(p) : 0, usg = (p.usg || Math.max(.12, (p.usgVis || .2) * .8)) * (cy > 0 ? 1 + CY_U : 1), ts = clamp(p.ts - rkTs(p) - Math.max(0, usg - pUsgCeil(p)) * .6 + (cy > 0 ? CY_TS : cy < 0 ? CY_POST : 0), .4, .74);   /* 계약 마지막 해 효과(growev.js) */
  const t3 = clamp(b.t3, 0, .95), ftr = clamp(b.ftr, .02, 1.2), p3 = clamp(b.p3, .15, .5), pft = clamp(b.pft, .4, .95);
  const p2 = clamp((2 * ts * (1 + .44 * ftr) - 3 * t3 * p3 - ftr * pft) / (2 * Math.max(.05, 1 - t3)), .34, .75);   /* TS% = 득점 ÷ 2(FGA + 0.44 FTA)를 2P%로 푼 값 */
  let wr = t ? t[1] : .3, ws = t ? t[2] : .25, wm = t ? t[3] : .15; const sw = wr + ws + wm || 1; wr /= sw; ws /= sw; wm /= sw;
  const sf = v => 1 + .004 * (v - 60), s = [sf((A('layup') + A('dunk') + A('close')) / 3), sf((A('close') + A('hook') + A('postc')) / 3), sf(A('mid'))], Z = PX.Z, den = wr * Z[0] * s[0] + ws * Z[1] * s[1] + wm * Z[2] * s[2];
  const zp = [0, 1, 2].map(i => clamp(p2 * Z[i] * s[i] / den, .2, .88)), d = pxDef(p);
  return { p, u: usg, to: clamp(b.tov / 100, .03, .3), q: ftr / (2 + ftr), af: clamp(ftr / .27, .25, 2.5), t3, cw: [wr, wr + ws], zp, p3, pft, orb: Math.max(.3, b.orb), drb: Math.max(2, b.drb), ast: Math.max(2, b.ast),
    pn: pxPn(p), ...pxBody(p), sc: pxSc(t3, p3), kw: Math.pow(pxSc(t3, p3), 2) + .03, ob: A('offball'), siq: A('siq'), bh: (pxPn(p) <= 2 || (A('handle') + A('pass')) / 2 >= 72), ctw: Math.pow(Math.max(1, A('offball') - 35), 2), ad3: t ? clamp(t[14], .3, 1) : .85, ad2: clamp(.8 - 1.6 * (usg - .17), .25, .85), stl: Math.max(.3, b.stl), blk: Math.max(.1, b.blk), pf: Math.max(1, b.pf), dP: d[0], dI: d[1], imp: p.ir || 0, ov: p.ovr - pen - fp, clu: A('clutch'), sk: typeof skEng === 'function' ? skEng(p) : null };
}
/* 특기 상황 효과(skills.js): 같은 슛 안에서 나눠 준다 — 캐치앤슛(킥아웃 패스) 3점 +, 그 밖 3점 −(어시스트 3점 비율 ad3로 맞춰 기대 3P% 불변),
   림 +, 중거리 −(그 선수 시도 비율로), 속공 +, 하프코트 −(속공 비중 약 14%). 등급 차 1당 로짓 PX.skE */
function pxSkAdj(x, three, z, pt, fb) {
  const e = PX.skE, k = x.sk; let r = 0;
  if (three) { if (k[0]) r += e * k[0] * (pt === 3 ? 1 - x.ad3 : -x.ad3); }
  else if (k[1] && (z === 0 || z === 2)) { const wr = x.cw[0], wm = 1 - x.cw[1], sr = wr / Math.max(.05, wr + wm); r += e * k[1] * (z === 0 ? 1 - sr : -sr); }
  if (k[2]) r += e * k[2] * (fb ? .86 : -.14);
  return r;
}
function pxInt(m, T, cap) {   /* 정수 분, 합 = T, 1인 상한 cap (gamecenter gcMins와 같은 규칙) */
  const fl = m.map(x => Math.min(cap, Math.floor(x))); let rem = T - fl.reduce((a, b) => a + b, 0);
  const ord = m.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]).map(z => z[1]);
  const fill = ok => { for (let ex = 0; rem > 0 && ex < 8;) { let moved = false; for (const i of ord) { if (rem <= 0) break; if (ok(i) && fl[i] < cap + ex) { fl[i]++; rem--; moved = true; } } if (!moved) ex++; } };
  fill(i => m[i] > 0); fill(() => true); for (const i of ord) { if (rem >= 0) break; if (fl[i] > 0) { fl[i]--; rem++; } } return fl;
}
function minFit(m, T, cap, prop) {   /* 출전 계획을 팀 합 T에 맞춘다. 넘치면 벤치 쪽에서 먼저 덜어 낸다(전원이 건강할 때 실제로는 주전 분이 아니라 9·10번째 선수 분이 줄어든다 — 시즌 평균 출전 분은 결장 경기를 빼고 낸 값이라 10명 합이 240분을 넘는다). 모자라면 비례로 늘린다 */
  const s = m.reduce((a, b) => a + b, 0); if (s <= T || prop) return m.map(x => Math.min(cap, x * T / s));   /* PO는 감독 로테이션 계획(poMins)을 그대로 비례로 맞춘다 — 짧게 돌리는 팀의 주전 부담이 살아 있게 */
  let ex = s - T, r = m.slice(); for (let it = 0; it < 6 && ex > 1e-6; it++) { const w = r.map(x => x > 0 ? x * Math.pow(Math.max(0, 1 - x / MF_TOP), 2) : 0), W = w.reduce((a, b) => a + b, 0); if (!W) break;
    let cut = 0; r = r.map((x, i) => { const d = Math.min(x, ex * w[i] / W); cut += d; return x - d; }); ex -= cut; }
  if (ex > 1e-6) { const k = T / r.reduce((a, b) => a + b, 0); r = r.map(x => x * k); } return r.map(x => Math.min(cap, x)); }
const MF_TOP = 44;   /* minFit 가중: 이 분에 가까울수록 덜 깎는다 */
function pxMins(S, t, R, fo) {   /* 정규 시간 출전 분(합 240) — boxFor와 같은 규칙, 난수만 엔진 전용 */
  const po = !!S.poOn && typeof poGMPG === 'function', M0 = po ? poGMPG(t) : P.GMPG, gs = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());
  let act = promoteTargets(activeOf(S, t).sort((a, b) => b.est - a.est), t, M0), M = M0;
  if (!po && typeof lgHomePid === 'function') { const lp = lgHomePid(S, t), li = lp == null ? -1 : act.findIndex(p => p.id === lp); if (li >= 10) act = act.slice(0, 9).concat([act[li]]); }   /* 마지막 홈경기 레전드는 로테이션에 넣는다(legacy.js) */
  act = act.slice(0, 10);
  if (po && typeof poMins === 'function') { const Mm = poMins(S, t, act); act = act.filter((p, i) => Mm[i] >= 2); M = Mm.filter(m => m >= 2); } else if (po) act = act.slice(0, M0.filter(m => m > 0).length);
  const CAP = po ? 46 : 42; let mins = act.map((p, i) => (!po && typeof rtMin === 'function' ? rtMin(rtSync(p), M[i]) : M[i]) * Math.max(.6, 1 + .1 * gs())); mins = minFit(mins, 240, CAP, po);
  if (S.poOn && typeof poMinsAdj === 'function') mins = poMinsAdj(S, t, act, mins);
  if (!po && typeof lgMins === 'function') { mins = lgRoleMins(t, act, mins); mins = lgMins(S, t, act, mins, CAP); }   /* 레전드 마지막 시즌 역할·마지막 홈경기(legacy.js) */
  const fi = fo != null ? act.findIndex(p => p.id === fo) : -1;
  if (fi >= 0) { const keep = Math.max(6, Math.round(mins[fi] * (.5 + .35 * hrand(hsalt(), 'gfom', G.year, typeof gcK === 'function' ? gcK(S) : S.day, t, fo)))), d = mins[fi] - keep;
    if (d > 0) { mins[fi] = keep; const os = mins.reduce((a, m, i) => i === fi ? a : a + m, 0); mins = mins.map((m, i) => i === fi ? m : Math.min(CAP, m + d * m / os)); } }
  mins = pxInt(mins, 240, CAP); const keep = mins.map((m, i) => m > 0 ? i : -1).filter(i => i >= 0);
  const inA = new Set(act.map(p => p.id)), bench = po ? [] : promoteTargets(activeOf(S, t).sort((a, b) => b.est - a.est), t, M0).filter(p => !inA.has(p.id)).slice(0, 3);   /* 가비지 타임 후보(출전 계획 0분) — 로테이션에 이미 든 선수 빼고(마지막 홈경기 레전드가 11번째 이하였으면 두 번 들어가 박스에 중복됐다, 2026-12-19) */
  return { act: keep.map(i => act[i]).concat(bench), mins: keep.map(i => mins[i]).concat(bench.map(() => 0)), fi: keep.indexOf(fi), cap: CAP, nr: keep.length };
}
function pxSlots(mins, est, fi, ro) {   /* 1분 단위 코트 위 5명(48칸): 선발(분 상위 5)이 1·3쿼터를 시작하고 클로저(추정 OVR 상위 5)가 마지막 4분을 맡는다 — 남은 분은 많이 남은 순
     ro(선택, 2026-12-14 로테이션): {pn 포지션 번호, bh 볼 핸들러} — 남은 분에 가점을 더해 고른다: 에이스 둘 중 하나가 없으면 +rsS(엇갈려 쉬게), 볼 핸들러가 없으면 +rsH, 빅맨(PF·C)이 이미 둘이면 −rsB */
  const n = mins.length, r = mins.slice(), L = Array.from({ length: 48 }, () => null), byM = [...Array(n).keys()].sort((a, b) => mins[b] - mins[a] || est[b] - est[a]);
  const top = new Set([...Array(n).keys()].filter(i => i !== fi && mins[i] >= 20).sort((a, b) => est[b] - est[a]).slice(0, 2));
  const st = new Set(byM.slice(0, 5)), cl = new Set([...Array(n).keys()].filter(i => i !== fi && mins[i] >= 6).sort((a, b) => est[b] - est[a]).slice(0, 5));
  const order = [0, 1, 2, 3, 4, 5, 44, 45, 46, 47, 24, 25, 26, 27, 43, 42];
  for (let s = 0; s < 48; s++) if (!order.includes(s)) order.push(s);
  let U = 48; for (const s of order) {
    const pref = s < 6 || (s >= 24 && s < 28) ? st : s >= 42 ? cl : null, must = [...Array(n).keys()].filter(i => r[i] >= U && r[i] > 0), pick = new Set(must);
    if (pref) for (const i of [...pref].sort((a, b) => r[b] - r[a])) { if (pick.size >= 5) break; if (r[i] > 0) pick.add(i); }
    if (!ro) for (const i of [...Array(n).keys()].sort((a, b) => r[b] - r[a] || (fi === a) - (fi === b))) { if (pick.size >= 5) break; if (r[i] > 0) pick.add(i); }
    else while (pick.size < 5) { const P = [...pick], star = P.some(i => top.has(i)), bh = P.some(i => ro.bh[i]), nb = P.filter(i => ro.pn[i] >= 4).length; let bi = -1, bv = -1e9;
      for (let i = 0; i < n; i++) { if (pick.has(i) || r[i] <= 0) continue; const v = r[i] + (!star && top.has(i) ? PX.rsS : 0) + (!bh && ro.bh[i] ? PX.rsH : 0) - (nb >= 2 && ro.pn[i] >= 4 ? PX.rsB : 0) - (fi === i ? .5 : 0); if (v > bv) { bv = v; bi = i; } }
      if (bi < 0) break; pick.add(bi); }
    L[s] = [...pick].slice(0, 5); for (const i of L[s]) r[i]--; U--; }
  return L;
}
function pxGarbage(k, s0, big) {   /* 가비지 타임: s0분부터 끝까지 코트 위 5명 = 벤치(크면 3·아니면 2) + 출전 계획이 가장 적은 로테이션 선수. 분은 실제 배치대로 옮긴다 */
  const B = [...Array(k.act.length).keys()].filter(i => i >= k.nr).slice(0, big ? 3 : 2); if (!B.length) return;
  const rot = [...Array(k.nr).keys()].filter(i => i !== k.fi).sort((x, y) => k.mins[x] - k.mins[y] || k.act[x].est - k.act[y].est), I = B.concat(rot.slice(0, 5 - B.length));
  for (let s = s0; s < 48; s++) { for (const i of k.SL[s]) k.mins[i]--; for (const i of I) k.mins[i]++; k.SL[s] = I.slice(); }
}
function pxGame(S, h, a, ctx) {   /* 한 경기 전체: 결과 {ph, pa, ot, q, L:[홈 박스, 원정 박스], lead2} */
  const R = pxRng(ctx.seed), po = !!S.poOn, TM = [h, a].map((t, k) => { const m = pxMins(S, t, R, ctx.fo ? ctx.fo[t] : null), X = m.act.map(p => pxP(S, p)), tb = typeof tacBox === 'function' ? tacBox(S, t) : null;
    const u0 = X.map(x => x.u), top = u0.indexOf(Math.max(...u0));
    X.forEach((x, i) => { let u = x.u; if (tb) { if (tb.flat !== 1) u = Math.pow(u / .2, tb.flat) * .2; if (i === top) u *= tb.iso; if (BIGS.has(x.p.arch)) u *= tb.big; if (TS.sh.has(x.p.arch)) u *= tb.sh; if (tb.lockId === x.p.id) u *= .85; if (tb.g7 && i === top) u *= 1.25; if (tb.g7all && isClo(x.p) && x.p.ovr >= 80) u *= 1.15; } x.uw = u; x.orw = Math.pow(x.orb, PX.eR); x.drw = Math.pow(x.drb, PX.eR); x.asw = Math.pow(x.ast, PX.eA); });
    const SL = pxSlots(m.mins, m.act.map(p => p.est), m.fi, { pn: X.map(x => x.pn), bh: X.map(x => x.bh) }), tu0 = X.map(x => x.uw), f0 = 48 / tu0.reduce((a, u, i) => a + u * m.mins[i], 0), fb = 48 / X.reduce((a, x, i) => a + x.u * m.mins[i], 0), tu = tu0.map((u, i) => u * Math.pow(fb, USG_ABS * X[i].u / .2)),   /* 몰아 주기 정도는 전술 전 사용률로 잰 결장 공백(fb)만 본다 — 전술(모션의 평탄화 등)이 바꾼 합이 몰아 주기를 키우지 않게 */ c = 48 / tu.reduce((a, u, i) => a + u * m.mins[i], 0), tgt = tu.map(u => u * c);
    { let ex = 0; tgt.forEach((u, i) => { const lim = Math.max(tu0[i] * f0, USG_GMAX); if (u > lim) { ex += (u - lim) * m.mins[i]; tgt[i] = lim; } });   /* 몰아 주기의 한계: 그날 1분당 몫 .40(실제 한 시즌 최고 사용률 약 .38) — 넘친 몫은 나머지에 비례 */
      if (ex > 0) { const W = tgt.reduce((a, u, i) => a + (u < USG_GMAX ? u * m.mins[i] : 0), 0); if (W > 0) tgt.forEach((u, i) => { if (u < USG_GMAX) tgt[i] = u + ex * u / W; }); } }
    if (!po && typeof lgUsg === 'function') lgUsg(S, t, m.act, tgt, m.mins);   /* 마지막 홈경기 슛 몰아주기(legacy.js) */
    /* 사용률 목표 보정: 실제 사용률은 '그 선수가 뛴 라인업 안에서의 몫'이다. 게임의 1분 배치에서 각자 몫이 목표(역할 사용률, 팀 합 1로 정규화)와 같아지도록 가중치를 맞춘다(3회 반복) */
    /* 컷인·킥아웃은 고른 선수의 슛을 다른 선수에게 넘긴다 — 몫 계산에 그 이동(기대값)을 넣어 최종 사용률이 목표와 같게 한다(슛 단계까지 가는 비율 약 0.8) */
    const rd = X.map(x => .8 * (PX.ct + (1 - Math.min(.9, x.t3 * PX.hc3)) * x.cw[1] * PX.hpB * PX.koB));
    for (let it = 0; it < 3; it++) { const sh = X.map(() => 0); for (const I of SL) { const tot = I.reduce((a, i) => a + X[i].uw, 0), tc = I.reduce((a, i) => a + X[i].ctw, 0), tk = I.reduce((a, i) => a + X[i].kw, 0);
        for (const j of I) { const pj = X[j].uw / tot, c = .8 * PX.ct * pj, k = (rd[j] - .8 * PX.ct) * pj; sh[j] += pj - rd[j] * pj; const oc = tc - X[j].ctw, ok = tk - X[j].kw;
          for (const i of I) if (i !== j) sh[i] += (oc > 0 ? c * X[i].ctw / oc : 0) + (ok > 0 ? k * X[i].kw / ok : 0); } }
      X.forEach((x, i) => { if (sh[i] > 0) x.uw *= Math.pow(tgt[i] / (sh[i] / m.mins[i]), .9); }); }
    return { t, ...m, X, tb, SL, st: X.map(() => ({ min: 0, pts: 0, reb: 0, orb: 0, ast: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, stl: 0, blk: 0, tov: 0, pf: 0, pm: 0, dfa: 0, dfm: 0, dfx: 0, cp: 0, cfa: 0, cfm: 0, cpm: 0, con: 0 })) }; });
  const ref = pxRef(), E = [ctx.e / 2, -ctx.e / 2], pace = (po ? PX.poPace : PX.pace) + ctx.pace, eff = po ? Math.log(PX.poEff) / .53 : 0, LEN = 2880 / (2 * pace) - .8;   /* 공격 리바운드 뒤 이어지는 플레이 시간(평균 약 6초) 만큼 첫 플레이를 줄인다 */
  const sc = [0, 0], Q = [[], []], OTL = [[], []]; let t = 0, ot = 0, lead2 = null, gb = null, end = 720, ps = [0, 0], off = R() < .5 ? 0 : 1; const tip = off;
  const CO = ctx.co || null, MOD = [null, null], CK = { run: 0, hack: 0, hold: 0, milk: 0, heave: 0 }; let pf = 1;
  const AI = ctx.ai && typeof aiCo === 'function' ? ctx.ai : null, PF = [1, 1], DC = [null, null], AD = [];   /* 경기 중 전술 조정(ingame.js aiCo): 쿼터 끝마다 양 팀 감독이 상황·상대 설정을 보고 바꾼다. 난수 대신 해시 — 바꾸지 않는 경기는 결과 그대로 */
  const TF = [0, 0], T2 = [0, 0], XP = [0, 0], LU = [new Map(), new Map()], K = globalThis.PXK || null; let tn = 0;   /* 팀 파울(이번 쿼터·마지막 2분), 다음 공격의 속공 기회, 측정용 계수(PXK — 테스트에서만) */
  const WP = ctx.m0 != null ? [] : null; let wpM = 60, clG = false;   /* clG: 클러치 상황(4쿼터·연장 마지막 5분, 5점 차 이내)이 한 번이라도 있었던 경기 — 수상 기록용(난수 미사용) */
  const EV = ctx.pbp ? [] : null, ev = (c, k, i, x, y) => { if (EV) EV.push(c * 2 + k, i == null || i < 0 ? 63 : i, x || 0, y || 0); };   /* 중계 기록(live.js): 우리 경기만. 난수를 쓰지 않으므로 결과는 그대로 */   /* 승리 확률(홈 기준) 기록: 1분마다 + 연장 끝 */   /* 직접 지휘(ingame.js): 쿼터 사이 결정. 결정이 없으면 아래 보정은 모두 0·1이라 결과가 그대로다(난수 호출 수도 같다) */
  const on = (k, sl) => k.SL ? (sl < 48 ? k.SL[sl] : k.OT) : null;
  const sum = (k, I, f) => I.reduce((s, i) => s + k.X[i][f], 0), pickW = (k, I, f) => { const tot = I.reduce((s, i) => s + k.X[i][f], 0); let u = R() * tot; for (const i of I) { u -= k.X[i][f]; if (u <= 0) return i; } return I[I.length - 1]; };
  /* 6반칙 퇴장 선수(경기 전 해시로 정함)의 파울이 실제로 쌓이게(2026-12-19): 그 선수가 코트에 있을 때 난 파울은, 뛴 시간 비율만큼 5개까지 따라잡을 때와 마지막 출전 1분에는 그 선수에게 준다.
     전에는 경기 중 파울이 평균 1.5개였는데 박스에만 6개로 적혀 중계와 어긋났다. 누가 파울했는지만 바뀌고 난수 사용·점수·팀 파울은 그대로다 */
  const foDue = k => { const pf = k.st[k.fi].pf, sl = t < 2880 ? Math.min(47, Math.floor(t / 60)) : 48; if (pf >= 6 || sl >= 48) return false; let tot = 0, done = 0;
    for (let s = 0; s < 48; s++) if (k.SL[s].includes(k.fi)) { tot++; if (s <= sl) done++; } return tot > 0 && (done >= tot || pf < Math.ceil(5 * done / tot)); };
  const foul = (k, I, ty) => { const j = k === TM[0] ? 0 : 1, inP = TF[j] >= (end > 2880 ? 3 : 4) || (end - t <= 120 && T2[j] >= 1); TF[j]++; if (end - t <= 120) T2[j]++;   /* 팀 파울: 쿼터 5번째(연장 4번째)부터, 또는 마지막 2분 두 번째부터 보너스 */
    const ok = I.filter(i => k.st[i].pf < 5 || i === k.fi); let i = pickW(k, ok.length ? ok : I, 'pf'); if (k.fi >= 0 && i !== k.fi && I.includes(k.fi) && foDue(k)) i = k.fi; k.st[i].pf = Math.min(k.st[i].pf + 1, i === k.fi ? 6 : 5); ev(5, j, i, !ty && inP ? 4 : ty || 0); if (K) K.pf++; return inP; };   /* 파울 종류(중계): 0 일반·1 슛·2 앤드원·3 3점 슛·4 보너스·5 작전 */
  const MC = new Map(), mtc = (O, D, IO, ID) => { const key = IO.join(',') + '|' + ID.join(','); let m = MC.get(key); if (m) return m;   /* 매치업: 포지션 순으로 짝 + 최고 외곽 수비수가 상대 1옵션(빅맨 아니면)을 맡는다. 도움 수비수 = 나머지 4명 중 골밑 수비 최고 */
    const a = IO.slice().sort((i, j) => O.X[i].pn - O.X[j].pn || O.X[i].u - O.X[j].u), b = ID.slice().sort((i, j) => D.X[i].pn - D.X[j].pn || D.X[i].dI - D.X[j].dI), md = new Map();
    a.forEach((i, r) => md.set(i, b[Math.min(r, b.length - 1)]));
    const top = IO.reduce((q, i) => O.X[i].u > O.X[q].u ? i : q, IO[0]);
    if (O.X[top].pn < 4.5) { let st = -1; for (const j of ID) if (D.X[j].pn < 4.5 && (st < 0 || D.X[j].dP > D.X[st].dP)) st = j; const cur = md.get(top);
      if (st >= 0 && st !== cur && Math.abs(D.X[st].pn - O.X[top].pn) <= 2) { for (const [i, j] of md) if (j === st) { md.set(i, cur); break; } md.set(top, st); } }
    const hp = new Map(); for (const i of IO) { const q = md.get(i); let h = -1; for (const j of ID) if (j !== q && (h < 0 || D.X[j].dI > D.X[h].dI)) h = j; hp.set(i, h < 0 ? q : h); }
    m = { md, hp }; MC.set(key, m); return m; };
  const clu = (k, I) => ctx.cl[k === TM[0] ? 0 : 1] * PX.kC + I.reduce((s, i) => s + (k.X[i].clu - 60), 0) / 5 * .004;
  while (true) {
    const sl = t < 2880 ? Math.min(47, Math.floor(t / 60)) : 48;
    if (!po && sl >= 42 && sl < 48 && gb == null) { const dd = Math.abs(sc[0] - sc[1]); if (GBG.some(([s0, m]) => sl >= s0 && dd >= m)) { gb = { s: sl, d: dd }; for (const k of TM) pxGarbage(k, sl, dd >= GBG_BIG); } }
    const O = TM[off], D = TM[1 - off], IO = on(O, sl), ID = on(D, sl);
    const lub = !IO.some(i => O.X[i].bh), late = t >= 2580, diff = sc[off] - sc[1 - off], clT = late && Math.abs(diff) <= 5, cS = clT ? clu(O, IO) - clu(D, ID) : 0, mo = MOD[off], md = MOD[1 - off], cO = mo || md ? coPoss(mo, md, O, D, IO, ID, sl) : null;
    const tr = t >= 2790 && t < 2880 && diff < 0 && diff >= -3 ? PX.kT : 0,   /* 마지막 1분 30초 1~3점 뒤진 공격: 동점·역전을 노리는 집중(실제 연장 비율 근사용 설계값) */
      sh = PX.kOff + eff + tr - PX.kL * clamp(diff, -25, 25) / 10 + E[off] * PX.kE + PX.kH * (sum(O, IO, 'imp') - sum(D, ID, 'imp')) + PX.kO * (sum(O, IO, 'ov') - sum(D, ID, 'ov')) + cS + (cO ? cO.sh : 0) - (lub ? PX.luS : 0), dP = (I => I.reduce((s, i) => s + D.X[i].dP, 0) / I.length)(ID) - ref.dP, dI = (I => I.reduce((s, i) => s + D.X[i].dI, 0) / I.length)(ID) - ref.dI;
    let dur = Math.max(4, LEN * PX.hcL * pf + (R() - .5) * 12), live = true, play = 0;
    /* 경기 막판 운영(4쿼터·연장의 마지막 구간, 난수는 이 구간에서만 더 쓴다 — 그 전 결과는 그대로):
       ① 앞선 팀은 시간을 쓴다(2분 30초 안, 공격 시간 대부분 소진) ② 남은 시간이 공격 시간(24초) 안이고 동점·1~3점 차면 마지막 슛까지 들고 있다(상대에게 1~3초만 남김)
       ③ 4~6점 앞선 팀이 공을 잡으면 뒤진 팀이 일부러 반칙(35초 안, 1~2점 차는 24초 안에 공 잡자마자) → 자유투 2개, 슛 없음
       ④ 24초 안 7점 이상 앞서거나 반칙 작전이 안 통하는 상황이면 앞선 팀이 드리블로 끝낸다 ⑤ 1분 안 3점 이상 뒤진 팀은 빨리 쏘고 3점을 더 노린다 ⑥ 3초도 안 남은 공격은 급히 던지는 슛(성공률 크게 낮음, 리바운드 뒤 이어가기 없음) */
    const fin = end >= 2880 && end - t <= 150, rem = end - t, hv = fin && rem <= 3 ? PX.kHv : 0; let hack = false, t3m = 1, keep = false;
    if (fin) {
      if (diff > 0 && rem <= 24 && (diff >= 7 || (diff >= 3 && rem <= 6))) { dur = rem; live = false; CK.run++; }   // ④ 시간 끝내기
      else if (hv) { dur = rem; CK.heave++; if (diff <= -3) t3m = 4; }   // ⑥ 급한 슛
      else if (diff > 0 && ((diff >= 4 && diff <= 6 && rem <= 35) || (diff <= 2 && rem <= 24))) { hack = true; dur = 1 + R() * 4; CK.hack++; }   // ③ 일부러 반칙
      else if (diff > 0) { dur = Math.min(rem, 15 + R() * 8); CK.milk++; }   // ① 시간 쓰기
      else if (rem <= 24 && diff >= -3) { dur = Math.max(.5, rem - 1 - R() * 2.5); CK.hold++; }   // ② 마지막 슛
      else if (diff <= -3 && rem <= 60) { dur = Math.min(rem, 4 + R() * 5); t3m = diff <= -3 && rem <= 30 ? 2.2 : 1.5; }   // ⑤ 빠른 공격
    }
    const ip = 1 - off, s0 = sc[off], cB = clT ? IO.map(i => [O.st[i].pts, O.st[i].fga, O.st[i].fgm]) : null; if (clT) clG = true; let fb = false, nx = PX.trO, bon = false, pu = 0, rp = false;
    if (!fin && tn > 0 && R() < tn) { fb = true; dur = PX.trT + R() * 6; }   /* 속공: 스틸·수비 리바운드 직후 공격이 상대 수비가 서기 전에 끝난다(짧고, 골밑이 많고, 효율이 높다) */
    if (K) { K.pos++; if (fb) K.fb++; }
    if (EV) { const tt = Math.min(4095, Math.floor(t)); ev(0, off, 0, tt >> 6, tt & 63); }
    const fts = (ui, n) => { const x = O.X[ui], s = O.st[ui]; let mk = false; for (let f = 0; f < n; f++) { s.fta++; mk = R() < x.pft; if (mk) { s.ftm++; s.pts++; sc[off]++; } ev(2, off, ui, mk ? 1 : 0); } if (K) K.ft += n; return !mk; };   /* 자유투 n개 — 마지막이 실패면 true */
    const ftReb = () => { if (R() < PX.tmReb) { if (R() < .3) { ev(3, off, -1, 1); return true; } ev(3, ip, -1, 0); return false; } const or = sum(O, IO, 'orb') * PX.kOr * PX.ftOr, dr = sum(D, ID, 'drb');   /* 마지막 자유투 실패 뒤 리바운드 — true면 공격 계속 */
      if (R() < or / (or + dr)) { const j = pickW(O, IO, 'orw'); O.st[j].reb++; O.st[j].orb++; ev(3, off, j, 1); dur += 5; return true; } { const j = pickW(D, ID, 'drw'); D.st[j].reb++; ev(3, ip, j, 0); } return false; };
    if (hack) { foul(D, ID, 5); const ui = pickW(O, IO, 'uw'); const last = fts(ui, 2);
      if (last) { const or = sum(O, IO, 'orb') * PX.kOr * PX.ftOr, dr = sum(D, ID, 'drb'); if (R() < or / (or + dr)) { const j = pickW(O, IO, 'orw'); O.st[j].reb++; O.st[j].orb++; ev(3, off, j, 1); keep = true; } else { const j = pickW(D, ID, 'drw'); D.st[j].reb++; ev(3, 1 - off, j, 0); } }
      live = false; }
    else if (live && R() < (po ? PX.poNs : PX.ns) * (cO ? cO.ns : 1)) bon = foul(D, ID, 0);   /* 비슈팅 파울(팀 파울) — 보너스면 자유투 2개 */
    while (live && play < (hv ? 1 : 6 + pu)) {
      play++;
      if (bon) { bon = false; if (K) K.bon++; if (!fts(pickW(O, IO, 'uw'), 2)) { live = false; break; } if (ftReb()) continue; live = false; break; }
      let ui = pickW(O, IO, 'uw'), x = O.X[ui], s = O.st[ui], trA = 0, trT = 1; const stlD = sum(D, ID, 'stl');
      if (cO && cO.tr != null && O.act[ui].id === cO.tr && !rp) { if (R() < PX.tpO && IO.length > 1) { ui = pickW(O, IO.filter(i => i !== ui), 'uw'); x = O.X[ui]; s = O.st[ui]; trA = PX.tpB; } else { trA = -PX.tpS; trT = 1 + PX.tpT; } }   /* 에이스 봉쇄(더블팀): 공을 빼면 다른 선수가 수적 우위로, 버티면 에이스가 두 명을 상대로 */
      if (!rp && R() < x.to * PX.kTv * (po ? PX.poTo : 1) * (1 + PX.kTo * (stlD / PX.lgStl - 1)) * (cO ? cO.to : 1) * (lub ? 1 + PX.luT : 1) * trT) { s.tov++; let sj = -1; if (R() < clamp(PX.stl * (po ? PX.poStl : 1) * stlD / PX.lgStl, .3, .8)) { sj = pickW(D, ID, 'stl'); D.st[sj].stl++; nx = PX.trS; } ev(4, off, ui, sj + 1); live = false; break; }
      if (!rp && R() < x.q * PX.kq * (fb ? PX.trQ : 1) * (cO ? cO.q : 1)) { const f3 = R() < x.t3 * PX.f3; foul(D, ID, f3 ? 3 : 1); if (K) K[f3 ? 'f3' : 'f2']++;   /* 슛 동작 파울(슛 실패): 2점 2개, 3점 3개 */
        if (!fts(ui, f3 ? 3 : 2)) { live = false; break; } if (ftReb()) continue; live = false; break; }
      /* 매치업·도움 수비·공간·오프볼(2026-12-14): 하프코트 공격만. 컷인(공 없는 선수가 골밑으로, 패스한 선수 어시스트) → 그 외 슛 구역 → 골밑·근거리 돌파에 도움 수비가 오면 킥아웃(빈 슈터 3점) 또는 견제된 슛 */
      const hc = !fb && !hv, MT = mtc(O, D, IO, ID), SP = hc ? sum(O, IO, 'sc') - ref.sp : 0, I2 = IO.filter(i => i !== ui); let pt = 0, pas = -1, hl = false, three, z;
      if (hc && I2.length && R() < PX.ct * clamp(1 + .5 * (I2.reduce((a, i) => a + O.X[i].ob, 0) / I2.length - 60) / 10, .5, 1.6)) { pas = ui; ui = pickW(O, I2, 'ctw'); x = O.X[ui]; s = O.st[ui]; pt = 2; three = false; z = 0; }
      else { const rw = fb ? PX.trR : PX.hcR * Math.max(.5, 1 + PX.rS * SP); three = R() < Math.min(.9, x.t3 * (fb ? PX.tr3 : PX.hc3) * (cO ? cO.t3 : 1) * t3m); z = three ? -1 : (u => { const a = x.cw[0] * rw, b = x.cw[1] - x.cw[0], T = a + b + (1 - x.cw[1]) * (hc ? PX.hcM : 1); u *= T; return u < a ? 0 : u < a + b ? 1 : 2; })(R());
        if (hc && !three && z < 2 && R() < clamp(PX.hpB + PX.hpK * (D.X[MT.hp.get(ui)].dI - ref.hd) / 10 - PX.hpS * SP, .05, .45)) {
          if (I2.length && R() < clamp(PX.koB * (.7 + .3 * clamp(x.ast / 18, 0, 2)) * (1 + PX.koS * SP), .05, .7)) { pas = ui; ui = pickW(O, I2, 'kw'); x = O.X[ui]; s = O.st[ui]; pt = 3; three = true; z = -1; } else hl = true; } }
      const dj = MT.md.get(ui), md = D.X[dj], hx = D.X[MT.hp.get(ui)], base = three ? x.p3 : x.zp[z],
        dsh = three || z === 2 ? (pt === 3 ? -PX.kP * (1 - PX.mWp) * dP / 10 + PX.koE : -PX.kP * (PX.mWp * (md.dP - ref.dP) + (1 - PX.mWp) * dP) / 10 * (fb ? PX.trDf : 1))
          : -PX.kI * (PX.mWi * (md.dI - ref.dI) + (1 - PX.mWi) * dI) / 10 * (fb ? PX.trDf : 1) + PX.kSp * SP - (z === 0 ? PX.szL * pxMm(md, x, 'L') - 10 * x.bAth : PX.szW * pxMm(md, x, 'W')) / 10 + (pt === 2 ? PX.ctE + PX.ctO * (x.ob - 60) / 10 : hc ? (hl ? -PX.hlE * (1 + (hx.dI - ref.hd) / 20) : PX.nhE) : 0);
      /* 슛 선택(xPTS, 2026-12-14): 하프코트 보통 슛은 기대 득점(성공 확률 × 2·3)이 기준보다 낮으면 슈팅 IQ에 따라 패스하고 다시 고른다(공격당 2번까지, 1번에 약 4초).
         패스로 시간을 쓸수록 슛 시계 막판 슛이 되기 쉽고(+기본 4%), 막판 슛은 성공 로짓 −0.3에 다시 패스할 수 없다. 사용률 높은 선수는 덜 패스한다 */
      const late = hc && !pt && t3m === 1 && (pu >= 2 || R() < PX.xsB + PX.xsL * pu);
      const pm = pxSig(pxLog(base) + sh - hv + dsh + (fb && !three ? PX.trE : 0) + (x.sk ? pxSkAdj(x, three, z, pt, fb) : 0) + (three ? PX.k3 - eff * PX.e3 : 0) + (cO ? (x.cs || 0) + trA + (z >= 0 && z < 2 ? cO.zin : 0) : 0) - (late ? PX.xsP : 0));   /* 플레이오프 효율 하락은 2점에 온전히, 3점엔 e3배(실제 3P% −0.012, FG% −0.019) */
      if (hc && !pt && !late && !fin && t3m === 1 && I2.length && R() < clamp(PX.xsK * (PX.xsT - pm * (three ? 3 : 2)), 0, PX.xsM) * clamp((x.siq - 35) / 40, .05, 1.4) * (1 - .5 * clamp((x.u - .22) / .12, 0, 1))) {
        pu++; rp = true; dur += PX.xsD; if (K) K.pu++; continue; }
      rp = false; XP[off] += pm * (three ? 3 : 2); if (K && late) K.late++; s.fga++; if (three) s.tpa++; const dq = hv ? null : D.st[dj]; if (dq) { dq.dfa++; dq.dfx += base; }   /* 수비 상대 야투(공개 추적 기록: 가장 가까운 수비수의 상대 야투 수·성공·그 선수 평소 성공률 기대값) */
      if (K) { K.za[three ? 0 : z + 1]++; if (pt === 2) K.cut++; if (pt === 3) K.ko++; if (hl) K.hl++; }
      if (R() < pm) { const pts = three ? 3 : 2; s.fgm++; if (three) s.tpm++; if (dq) dq.dfm++; s.pts += pts; sc[off] += pts; if (K) K.zm[three ? 0 : z + 1]++;
        if (K && pt) K[pt === 2 ? 'cutM' : 'koM']++; if (K && hl) K.hlM++; if (K && late) K.lateM++;
        const J2 = IO.filter(i => i !== ui), as = sum(O, J2, 'ast'), pa = clamp((three ? x.ad3 : x.ad2) * (as / PX.lgAst) * (O.tb ? O.tb.ast : 1) * (po ? PX.poAst : 1) * PX.asK, .03, .97);
        let aj = -1; if (pas >= 0) { if (R() < PX.asP) { aj = pas; O.st[aj].ast++; } } else if (J2.length && R() < pa) { aj = pickW(O, J2, 'asw'); O.st[aj].ast++; } ev(1, off, ui, (three ? 0 : z + 1) + 4 + (hv ? 8 : 0) + (fb ? 16 : pt === 2 ? 32 : pt === 3 ? 48 : 0), aj + 1 + (late ? 32 : 0));
        if (!hv && R() < PX.a1[three ? 3 : z] * x.af * (fb ? PX.trQ : 1)) { foul(D, ID, 2); if (K) K.a1++; if (fts(ui, 1) && ftReb()) continue; }   /* 앤드원: 슛 성공 + 파울 → 자유투 1개 */
        live = false; break; }
      const bk = PX.kB * (three ? .12 : z === 0 ? 1.25 : z === 1 ? 1 : .45) * (hl ? PX.hlB : hc && !three && z < 2 && !pt ? PX.nhB : 1) * sum(D, ID, 'blk') / 100; let bj = -1; if (R() < bk / Math.max(.05, 1 - pm)) { bj = hl && R() < .5 ? MT.hp.get(ui) : pickW(D, ID, 'blk'); D.st[bj].blk++; } ev(1, off, ui, (three ? 0 : z + 1) + (hv ? 8 : 0) + (fb ? 16 : pt === 2 ? 32 : pt === 3 ? 48 : 0), bj + 1 + (late ? 32 : 0));
      if (R() < PX.tmReb) { if (R() < .3) { ev(3, off, -1, 1); continue; } ev(3, 1 - off, -1, 0); live = false; break; }
      const or = sum(O, IO, 'orb') * PX.kOr * (cO ? cO.or : 1), dr = sum(D, ID, 'drb');
      if (R() < or / (or + dr)) { const j = pickW(O, IO, 'orw'); O.st[j].reb++; O.st[j].orb++; ev(3, off, j, 1); dur += 5; continue; }
      { const j = pickW(D, ID, 'drw'); D.st[j].reb++; ev(3, 1 - off, j, 0); nx = PX.trD; } live = false; }
    if (K && fb) K.fbp += sc[off] - s0; tn = keep ? 0 : nx;
    { const d0 = sc[off] - s0, ds = Math.max(0, Math.min(dur, end - t));   /* 5인 조합 기록(공격·수비 각각): 뛴 시간·득실 */
      for (const [j, k, I] of [[off, O, IO], [1 - off, D, ID]]) { const key = I.map(i => k.act[i].id).sort((a, b) => a - b).join(','); let u = LU[j].get(key); if (!u) LU[j].set(key, u = { s: 0, pm: 0 }); u.s += ds; u.pm += j === off ? d0 : -d0;
        const v = j === off ? d0 : -d0; for (const i of I) { const q = k.st[i]; q.pm += v; if (clT) { q.cpm += v; q.con = 1; } } }   /* 개인 +/-·클러치 +/- */
      if (cB) IO.forEach((i, n) => { const q = O.st[i]; q.cp += q.pts - cB[n][0]; q.cfa += q.fga - cB[n][1]; q.cfm += q.fgm - cB[n][2]; }); }
    t += dur; if (!keep) off = 1 - off;
    if (WP) while (wpM <= 2880 && t >= wpM) { WP.push(Math.round(wpNow(ctx.m0, sc[0] - sc[1], 2880 - wpM) * 1000) / 1000); wpM += 60; }
    if (lead2 == null && t >= 2760) lead2 = sc[0] === sc[1] ? -1 : sc[0] > sc[1] ? 0 : 1;
    if (t >= end) {   /* 쿼터·연장 끝 */
      TF[0] = TF[1] = T2[0] = T2[1] = 0; tn = 0;
      if (end <= 2880) { const qi = Math.round(end / 720) - 1; Q[0][qi] = sc[0] - ps[0]; Q[1][qi] = sc[1] - ps[1]; ps = sc.slice();
        if (end < 2880) { t = end; end += 720; off = qi === 2 ? tip : 1 - tip;
          if (CO && CO.stop === qi) return coSnap(TM, sc, Q, qi, CO.k, EV ? lvPack(EV, TM, ot) : null, AD, DC);   /* 직접 지휘: 이 쿼터 끝 상황만 돌려준다(아무것도 바꾸지 않는다) */
          for (let k = 0; k < 2; k++) {   /* 우리가 한 번이라도 직접 바꿨으면 그 뒤로는 우리 설정(감독 자동 조정 없음), 아니면 감독이 판단 */
            const own = !!(CO && CO.k === k && CO.D && CO.D.some((x, i) => x && i <= qi)); let d = own ? CO.D[qi] : AI ? aiCo(TM, k, sc, qi, AI, DC, po, ctx.seed) : null;
            if (!d) continue; if (d.def === 'trap' && d.trap == null) { const st = TM[1 - k].st; let b = 0; st.forEach((z, i) => { if (z.pts > st[b].pts) b = i; }); d = Object.assign({}, d, { trap: TM[1 - k].act[b].id }); }
            if (!own && coEq(d, DC[k] || coDef())) continue;
            const m = coSet(TM[k], d, qi); MOD[k] = m.mod; PF[k] = m.pf; pf = PF[0] * PF[1]; DC[k] = d; AD.push([qi, k, d.pace, d.off, d.def, d.rot, own ? 1 : 0, d.def === 'trap' ? d.trap : null]); }
          continue; } }
      else { OTL[0].push(sc[0] - ps[0]); OTL[1].push(sc[1] - ps[1]); ps = sc.slice(); }
      if (WP && end > 2880) WP.push(sc[0] > sc[1] ? 1 : sc[0] < sc[1] ? 0 : .5);   // 연장 끝
      if (sc[0] !== sc[1]) break;
      if (ot >= 3) { const w = R() < .5 ? 0 : 1, k = TM[w], I = on(k, 48) || k.SL[47], j = I[Math.floor(R() * I.length)]; k.st[j].fta++; k.st[j].ftm++; k.st[j].pts++; sc[w]++; OTL[w][OTL[w].length - 1]++; if (EV) { const tt = Math.min(4095, Math.round(end - 1)); ev(0, w, 0, tt >> 6, tt & 63); ev(2, w, j, 1); } break; }   /* 3차 연장 끝에도 동점(룰 최대 3OT): 마지막 자유투 */
      ot++; t = end; end += 300; off = R() < .5 ? 0 : 1;
      for (const k of TM) { const HU = po && S.poHurt || {}, c0 = [...Array(k.mins.length).keys()].filter(i => i !== k.fi).sort((x, y) => k.act[y].est - k.act[x].est), c = c0.filter(i => HU[k.act[i].id] == null).concat(c0.filter(i => HU[k.act[i].id] != null)).slice(0, 5);   /* 플레이오프 경기 중 다쳐 빠진 선수는 연장에 다시 넣지 않는다(5명이 안 되면만) */ k.OT = c; for (const i of c) k.mins[i] += 5; }
    }
  }
  const L = TM.map(k => { const HU = S.poOn && S.poHurt || {};
    return k.act.map((p, i) => { const s = k.st[i]; if (i === k.fi) s.pf = 6; return { id: p.id, n: p.name, min: k.mins[i], pts: s.pts, reb: s.reb, ast: s.ast, fgm: s.fgm, fga: s.fga, tpm: s.tpm, tpa: s.tpa, ftm: s.ftm, fta: s.fta, stl: s.stl, blk: s.blk, tov: s.tov, pf: s.pf, orb: s.orb, pm: s.pm, c: s.con ? [s.cp, s.cfa, s.cfm, s.cpm] : undefined, d: s.dfa ? [s.dfa, s.dfm, Math.round(s.dfx * 100) / 100] : undefined, fo: i === k.fi ? 1 : undefined, hurt: HU[p.id] != null ? 1 : undefined }; }); });
  for (const ln of L) for (const z of ln) { if (!z.fo) delete z.fo; if (!z.hurt) delete z.hurt; if (!z.c) delete z.c; if (!z.d) delete z.d; }
  const P = TM.map((k, j) => { const keep = k.act.map((p, i) => i < k.nr || k.mins[i] > 0); L[j] = L[j].filter((z, i) => keep[i]); return k.act.filter((p, i) => keep[i]); });   /* 안 뛴 벤치는 박스에서 뺀다 */
  const q = { h: Q[0], a: Q[1], ot }; if (ot) { q.oh = OTL[0]; q.oa = OTL[1]; q.oth = OTL[0].reduce((s, v) => s + v, 0); q.ota = OTL[1].reduce((s, v) => s + v, 0); }
  const res = { ph: sc[0], pa: sc[1], ot, q, L, P, lead2, gb, clg: clG, clk: CK, xp: XP.map(v => Math.round(v * 10) / 10), ad: AD, lu: LU.map(M => [...M].sort((a, b) => b[1].s - a[1].s).slice(0, 3).map(([k, u]) => [k.split(',').map(Number), Math.round(u.s / 6) / 10, u.pm])) }; if (WP) { while (WP.length < 48) WP.push(WP.length ? WP[WP.length - 1] : .5); WP[WP.length - 1] = sc[0] > sc[1] ? 1 : 0; res.wp = WP; } if (EV) res.ev = lvPack(EV, TM, ot); if (CO && TM[CO.k].plan) res.co = { plan: TM[CO.k].act.map((p, i) => [p.id, TM[CO.k].plan[i]]) }; return res;
}
/* 경기 중 승리 확률(홈 기준): 기대 점수 차가 남은 시간 비율만큼 남고, 남은 흔들림은 √(남은 비율)에 비례(정규분포 근사 — 실제 NBA 승리 확률 모형의 기본 형태).
   m0 = 경기 전 홈 기대 점수 차 = e(홈·케미·전술·스태프) + WP_K × 전력 차(strength). WP_K·WP_SD는 이 엔진으로 맞춘 값(tests/wp_test.js 보정 검사) */
const WP_K = 2.7, WP_SD = 14.5;
const wpPhi = z => { const t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989423 * Math.exp(-z * z / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
function wpNow(m0, diff, left) { if (left <= 0) return diff > 0 ? 1 : diff < 0 ? 0 : .5; const f = Math.min(1, left / 2880); return wpPhi((diff + m0 * f) / (WP_SD * Math.sqrt(f))); }
function wpPre(S, h, a, e) { return e + WP_K * (strength(S, h) - strength(S, a)); }
const PX_HOME = 2.3;   /* 홈 이점(점): 기존 엔진 값 유지 — 실제 NBA 홈 득실 차 약 +2~2.5 */
/* 플레이오프 득점 수준: Basketball-Reference 2026 NBA Playoffs 팀 경기당 리그 평균 107.9점(Pace 95.7) ÷ 2025-26 정규시즌 115.6점(2026-12-10 열람) = 0.933.
   변동 축소 0.88은 '하드한 경기·접전이 많다'를 반영한 설계 추정값(접전은 tactics.js tacClutch가 가른다). */
const PO_NOISE_K = .88;
/* 연장: 동점이면 5분 연장(240분 + 25분). 연장 끝에도 동점일 확률 13%(설계 추정 — 실제 NBA 연장 경기 중 2차 연장 비율 근사, 출처 미확인), 룰_경기엔진 '최대 3OT' */
const OT_MAX = 3;
/* 플레이오프 시리즈 컨디션(설계값): 시리즈마다 팀별 정규분포 N(0,1) × PO_FORM_SD 점을 그 시리즈 모든 경기 기대 점수 차에 더한다. 해시라 주 난수를 쓰지 않고, 같은 시리즈는 언제 치러도 같다.
   크기는 '정규시즌 최고 승률 팀 우승 비율' 실제 약 33%(룰_경기엔진 [ENG-PX] 출처)에 맞춘 값 */
const PO_FORM_SD = 2.5;
const poForm = (S, t) => { const u1 = Math.max(1e-9, hrand(hsalt(), 'poform', G.year, S.poRound, S.poSid, t, 1)), u2 = hrand(hsalt(), 'poform', G.year, S.poRound, S.poSid, t, 2); return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); };
function playGame(S, h, a, box = true) {   /* 포제션 엔진(pxGame)으로 치른다. 전술·케미·홈·스태프 보정은 팀 효율(점수 단위 → 슛 성공 로짓)로, 템포는 포제션 수로 */
  const P0 = pgPrep(S, h, a); return pgEnd(S, P0, pxGame(S, h, a, P0.ctx), box);
}
function pgPrep(S, h, a) {   /* playGame 앞부분: 경기 전 보정과 엔진 시드(주 난수 1회). 직접 지휘(ingame.js)는 여기서 멈췄다가 결정과 함께 pxGame·pgEnd를 부른다 */
  const tg = typeof tacGame === 'function' ? tacGame(S, h, a) : null;   // 전술(tactics.js): 적합도·숙련·상성·템포
  const fo = typeof gcFoulOut === 'function' ? gcFoulOut(S, h, a) : null;   // 6반칙 퇴장(해시): 그 선수는 일찍 빠진다(출전 분 감소가 곧 전력 손실)
  const sk = 3.5 / (S.sd || 1), ta = typeof stfTeamAdj === 'function' ? stfTeamAdj : () => 0;
  let e = PX_HOME + (typeof chemEdge === 'function' ? chemEdge(h) - chemEdge(a) : 0) + (tg ? sk * (tg.dh - tg.da) : 0) + sk * (ta(h) - ta(a));   /* 홈 − 원정 기대 점수 차(점) */
  const cl = tg && typeof tacCl === 'function' ? [tacCl(S, tg.H, h), tacCl(S, tg.A, a)] : [0, 0];
  if (S.poOn && S.poSid != null) e += PO_FORM_SD * (poForm(S, h) - poForm(S, a));   /* 플레이오프 시리즈 컨디션: 팀마다 시리즈 단위로 고정된 흔들림(부상 외 변수 — 매치업·컨디션·슛감) */
  const m0 = G.user != null && (h === G.user || a === G.user) ? wpPre(S, h, a, e) : null;   // 승리 확률 기록은 우리 경기만
  return { h, a, tg, fo, ctx: { seed: (rnd() * 4294967296) >>> 0, fo: fo ? fo.ids : null, ai: tg ? [tg.H, tg.A].map(X => ({ adj: X.sk.adj, def: X.o.def })) : null, e, pace: tg ? tg.pts / 2 / 1.16 : 0, cl, m0, pbp: m0 != null } };   /* 주 난수 1회 */
}
function pgEnd(S, G0, r, box) {   /* playGame 뒷부분: 엔진 결과 → 전술 기록·박스 */
  const h = G0.h, a = G0.a, tg = G0.tg, fo = G0.fo;
  const ph = r.ph, pa = r.pa, ot = r.ot, close = Math.abs(ph - pa) <= 3, q3 = r.q ? r.q.h[0] + r.q.h[1] + r.q.h[2] - r.q.a[0] - r.q.a[1] - r.q.a[2] : 0, flip = close && !ot && (ph > pa ? q3 < 0 : q3 > 0);   /* 3쿼터까지 진 쪽이 이긴 접전 */
  if (close) S.gn = (S.gn || 0) + 1; if (tg) tacAfter(S, h, a, ph, pa, close, tg);
  const x = { ot, close, flip, clg: !!r.clg, fo: fo ? fo.ids : null, q: r.q, gb: r.gb || null, th: tg ? { off: tg.H.o.off, def: tg.H.o.def, pace: tg.H.o.pace } : null, ta: tg ? { off: tg.A.o.off, def: tg.A.o.def, pace: tg.A.o.pace } : null, clo: close && tg ? ((ph > pa ? tg.H : tg.A).C.clo || {}).name || null : null, wp: r.wp || null, ev: r.ev || null, xp: r.xp || null, lu: r.lu || null, ad: r.ad && r.ad.length ? r.ad : null };
  const bx = [{ L: r.L[0], P: r.P[0] }, { L: r.L[1], P: r.P[1] }];
  if (!box) return { ph, pa, x, bx }; return { ph, pa, x, bh: boxFor(S, h, ph, ot, bx[0]), ba: boxFor(S, a, pa, ot, bx[1]) };
}
const DEADLINE_DAY = 52, ALLSTAR_DAY = 56;
/* 하드십 예외(룰_CBA재정 §4: 4명 이상이 3경기 이상 결장해 뛸 선수가 모자라면 리그가 15인 밖 임시 자리를 승인) — 게임 단순화:
   정규시즌 그날 부상이 아닌 로스터 + 투웨이가 8명 미만이고 3경기 이상 결장 중인 선수가 4명 이상이면, FA 중 추정 OVR이 가장 높은 선수와
   하드십 10일 계약(twoway.js tdSign — 경력별 최저 연봉 ÷ 174 × 10일, 시즌 막바지엔 남은 날만큼. 같은 팀과 한 시즌 2번까지, 일반 10일 계약과 합산).
   뛸 선수가 8명이 될 때까지, 결장자 − 3명까지. 10일이 끝났는데 아직 자격이 되면 다음 날 다시(직전 선수 우선). 부상이 아닌 정규 선수가 11명 이상으로
   돌아오면 자격이 끝나 로스터를 15명으로 줄여야 한다 → 15명을 넘는 만큼 하드십 계약을 일찍 끝낸다(10일 계약은 전액 보장이라 남은 날도 지급 — 데드캡).
   15명 이하로 남는 하드십 선수는 계약 기간을 채운다. 우리 팀도 같은 규칙(소식으로 알림). 플레이오프 하드십은 하루 단위 임시 계약. 주 난수 미사용 */
function hsTick(S, only) {   /* only: 플레이오프에서 그날 경기하는 팀(투웨이는 플레이오프 출전 불가, 하드십은 룰_CBA재정상 가능 — 방출은 시즌 뒤 계약 만료로) */
  const po = !!only; if ((po ? G.phase !== 'po' : G.phase !== 'reg') || S !== G.S) return; const td = typeof tdSign === 'function';
  for (let t = 0; t < 30; t++) { if (po && !only.includes(t)) continue; const R = G.teams[t], H = R.filter(p => !S.inj[p.id]), hs = R.filter(p => p.hship), tw = !po && typeof twActive === 'function' ? twActive(S, t, H.length).length : 0;   /* 50경기 한도가 남은 투웨이만 */
    if (!po && hs.length && H.length - hs.length >= 11) {
      for (const p of hs.slice().sort((a, b) => a.est - b.est)) { if (p.td && R.length <= 15) break;
        if (p.td && td) { tdCut(t, p); if (t === G.user) say(`하드십 10일 계약 조기 종료: ${p.name} (부상자 복귀 — 로스터 15명 초과분, 남은 날 연봉은 지급)`, 'news'); continue; }
        R.splice(R.indexOf(p), 1); p.team = null; p.hship = null; p.sal = 0; p.years = 0; G.fa.push(p); if (t === G.user) say(`하드십 계약 종료: ${p.name} 방출 (부상자 복귀, 비보장)`, 'news'); }
      continue; }
    if (!po && t !== G.user) {   /* 부상이 몰려 출전 가능 인원이 8명 아래인데 정식 로스터 자리가 비어 있으면, 그 자리로 먼저 영입한다(10일 계약 기간이면 10일, 그 전이면 남은 시즌 최저 연봉). 실제 구단은 8명을 채운다 */
      for (let k = H.length + tw; k < 8 && R.length < 15; k++) { const tdOk = td && S.day >= TD_OPEN && S.day <= TD_LAST, L = (tdOk ? tdPool(t, S.day) : G.fa.filter(p => !p.slHold && p.age < 37 && !S.inj[p.id] && !p.overseas)).filter(p => !p.buyout && p.age < 37), f = L.sort((a, b) => b.est - a.est)[0]; if (!f) break;
        if (tdOk) tdSign(t, f, false, S.day); else { G.fa.splice(G.fa.indexOf(f), 1); Object.assign(f, { team: t, sal: minHit(f, G.year, 1) * seasonFrac(S.day), years: 1, sched: null, rookie: false, pro: { y: G.year, f: seasonFrac(S.day) } }); R.push(f); assignRoles(t); }
        say(`${ABBR[t]} 출전 가능 8명 미만 — ${f.name}와(과) ${tdOk ? '10일' : '남은 시즌'} 계약 (부상자 ${R.filter(p => S.inj[p.id]).length}명)`, 'news'); }
    }
    const q = R.filter(p => !p.hship && S.inj[p.id] && S.inj[p.id].g >= 3).length; if (q < 4) continue;   /* 룰_CBA재정 §4: 4명째부터 1명, 결장자가 더 많으면 그만큼(q − 3명) */
    for (let k = H.length + tw, n = hs.length; k < 8 && n < q - 3; k++, n++) {
      const mine = p => (p.tdH && p.tdH.y === G.year && p.tdH.t === t ? 3 : 0), L = (!po && td ? tdPool(t, S.day) : G.fa.filter(p => !p.slHold && p.age < 37 && !S.inj[p.id] && !p.overseas)).filter(p => !p.buyout && p.age < 37);
      const f = L.sort((a, b) => b.est + mine(b) - a.est - mine(a))[0]; if (!f) break;
      if (!po && td) tdSign(t, f, true, S.day);
      else { G.fa.splice(G.fa.indexOf(f), 1); Object.assign(f, { team: t, sal: minHit(f, G.year, 1) * (po ? 1 / 174 : seasonFrac(S.day)), years: 1, sched: null, rookie: false, hship: { d: S.day }, pro: po ? null : { y: G.year, f: seasonFrac(S.day) } }); R.push(f); }
      say(`${ABBR[t]} 하드십 예외 승인 — ${f.name}와(과) ${po ? '임시' : '10일'} 계약 (부상자 ${R.filter(p => S.inj[p.id]).length}명)`, t === G.user ? 'injury' : 'news'); } }
}
function playDay() {
  const S = G.S; if (S.day >= 82) return false; if (S.lock && S.day < S.lock) { for (const id of Object.keys(S.inj)) { S.inj[id].g--; if (S.inj[id].g <= 0) delete S.inj[id]; } S.day++; return true; }   /* 직장 폐쇄로 취소된 경기일: 부상만 회복 */
  const C = typeof coPend === 'function' ? coPend('reg') : null;   /* 직접 지휘로 멈췄던 날: 경기 전 처리는 이미 했다 — 멈춘 경기부터 이어서 */
  if (!C) {
  if (typeof stfDay === 'function') stfDay(S);
  for (const id of Object.keys(S.inj)) { S.inj[id].g--; if (S.inj[id].g <= 0) { const p = findPlayer(+id), o = S.inj[id]; if (p && p.est >= 78) say(`${p.name} 부상 복귀`); delete S.inj[id]; if (p && typeof stfReturn === 'function') stfReturn(S, p, o); } }
  if (typeof rlPre === 'function') rlPre(S);   // 정규시즌 피로 회복·그날 휴식(load.js)
  const road = {}; for (const [, a] of S.sched[S.day]) road[a] = 1;
  for (const t in G.teams) for (const p of G.teams[t]) { const ill = rnd() < ILL_P; if (S.inj[p.id] || (!ill && rnd() > INJ_P * (road[t] ? 1.1 : 1) * (typeof facInjRate === 'function' && G.user != null ? facInjRate(+t) : 1) * (typeof stfInjMul === 'function' ? stfInjMul(S, p, +t) : 1) * (typeof lbInjMul === 'function' ? lbInjMul(S) : 1) * (typeof bioInjMul === 'function' ? bioInjMul(p) : 1) * (typeof tacInjMul === 'function' ? tacInjMul(+t) : 1) * (typeof rlInjMul === 'function' ? rlInjMul(S, p, +t) : 1) * (typeof medInjMul === 'function' ? medInjMul(p) : 1) * (typeof sgInjMul === 'function' ? sgInjMul(S, p) : 1))) continue; const ir = injRoll(rnd, ill, p); let g = ir.g;
    if (g !== 999 && typeof facInjLen === 'function' && G.user != null) g = Math.max(1, Math.round(g * facInjLen(+t)));
    if (g !== 999 && typeof stfInjLen === 'function') g = Math.max(1, Math.round(g * stfInjLen(+t)));
    let txt = ir.txt; const re = !ill && typeof stfReinj === 'function' ? stfReinj(S, p, g) : null; if (re) { g = re.g; txt = '재발 — ' + txt; }
    S.inj[p.id] = { g, txt, g0: g, d: S.day }; if (g === 999) { S.inj[p.id].mt = ir.mt || 'oth'; if (p.ss) p.ss.se = { c: awCnt(p.ss), d: S.day }; } if (typeof stfInjRec === 'function') stfInjRec(S, p, +t, g, txt); if (typeof sgOffer === 'function') sgOffer(S, p, +t);
    if (+t === G.user) say(`[부상] ${p.name} — ${txt} (${g === 999 ? '시즌 아웃' : '약 ' + g + '경기 결장'})`, 'injury'); else { if ((p.est >= 79 && g > 3) || (p.est >= 83 && g <= 3) || g > 15) say(`${p.name}(${ABBR[t]}) 부상: ${txt} — ${g === 999 ? '시즌 아웃' : g <= 3 ? '단기 결장' : '결장 기간 미정(재검진 예정)'}`); if (typeof rmInjury === 'function') rmInjury(p, +t, g, txt); } }
  hsTick(S);   // 하드십 예외(부상자가 많아 뛸 선수가 8명 미만)
  G.lastDay = []; S._rl = 1; }
  const DL = S.sched[S.day];
  for (let gi = C ? C.gi : 0; gi < DL.length; gi++) { const [h, a] = DL[gi], cont = C && C.gi === gi;
    if (!cont) rivPreGame(S, h, a); if (!cont && typeof coWant === 'function' && coWant(h, a)) { coBegin('reg', S, h, a, { gi }); return 'pause'; }
    const r = cont ? coFinish(S) : playGame(S, h, a); if (typeof rlPost === 'function') rlPost(S, h, a, r); const w = r.ph > r.pa ? h : a, l = w === h ? a : h; S.rec[w][0]++; S.rec[l][1]++; tbRec(S, w, l, Math.abs(r.ph - r.pa)); awTeamRec(S, h, a, r); if (typeof atGameRec === 'function') atGameRec(S, h, a, r); if (typeof lgGame === 'function') lgGame(S, h, a, r);
    S.streak[w] = Math.max(0, S.streak[w]) + 1; S.streak[l] = Math.min(0, S.streak[l]) - 1;
    if (S.streak[w] === 10) say(`${ABBR[w]} 10연승!`, 'hot'); if (S.streak[l] === -10) say(`${ABBR[l]} 10연패...`);
    G.lastDay.push({ h, a, ph: r.ph, pa: r.pa });
    if (h === G.user || a === G.user) { const x = r.x || {}; if (typeof tlLog === 'function') tlLog(S, h, a, r); G.userLog.push({ day: S.day, h, a, ph: r.ph, pa: r.pa, bh: r.bh, ba: r.ba, ot: x.ot || 0, fo: x.fo || null, cl: x.close ? { close: true, flip: x.flip, clo: x.clo } : null, th: x.th, ta: x.ta, q: typeof gcFlow === 'function' ? gcFlow(S, h, a, r.ph, r.pa, x) : null, tm: typeof tmRec === 'function' ? tmRec(h, a) : null, dnp: S.dnp ? { [h]: G.teams[h].filter(p => S.dnp[p.id]).map(p => [p.id, p.name, S.dnp[p.id]]), [a]: G.teams[a].filter(p => S.dnp[p.id]).map(p => [p.id, p.name, S.dnp[p.id]]) } : null, b2b: typeof rlB2B === 'function' ? [rlB2B(S, h, S.day), rlB2B(S, a, S.day)] : null, wp: x.wp || null, ev: x.ev || null, xp: x.xp || null, lu: x.lu || null, ad: x.ad || null }); if (G.userLog.length > 30) G.userLog.shift(); if (typeof lvTrim === 'function') lvTrim(G.userLog); }
  }
  if (typeof prkAfterDay === 'function') prkAfterDay(S);   // 파워 랭킹(asw.js)
  if (typeof cupAfterDay === 'function') cupAfterDay(S);   // NBA 컵(cup.js): 컵 경기 기록·다음 라운드 대진
  delete S._rl;
  if (typeof twDay === 'function') twDay(S);
  S.day++; if (typeof awvDay === 'function') awvDay(S); if (typeof lgDay === 'function') lgDay(S); if (typeof atDay === 'function') atDay(S); if (typeof gevForm === 'function') gevForm(S); if (typeof coachDay === 'function') coachDay(S); if (typeof rlAfterDay === 'function') rlAfterDay(S);
  if (S.day === 20 && !S.checked20) { S.checked20 = true; let f = 0; for (const t in G.teams) for (const p of G.teams[t]) { const ss = p.ss; if (!ss || ss.g < 12 || p.lastPpg == null) continue; const pp = ss.pts / ss.g; if (pp - p.lastPpg >= 6 && (p.lastMpg || 0) >= 8 && f < 6) { f++; say(`20경기 점검: ${p.name}(${ABBR[t]}) 평득 ${p.lastPpg.toFixed(1)} → ${pp.toFixed(1)} — 역할 확대로 폭발 중`, 'role'); } }
    refineScout(G.scout, .85); }
  if (S.day === DEADLINE_DAY && !S.deadlineDone) doDeadline();
  if (S.day === ALLSTAR_DAY && !S.allstar) { pickAllstar(); midU24(); if (typeof aswRun === 'function') aswRun(); }
  return true;
}
const findPlayer = id => { for (const t in G.teams) { const p = G.teams[t].find(x => x.id === id); if (p) return p; } if (G.tw) for (const t in G.tw) { const p = G.tw[t].find(x => x.id === id); if (p) return p; } if (G.e10) for (const t in G.e10) { const p = G.e10[t].find(x => x.id === id); if (p) return p; } return G.fa.find(x => x.id === id) || G.pending.find(x => x.id === id) || (G.wv && (G.wv.find(w => w.p.id === id) || {}).p) || (G.stash || []).find(x => x.id === id) || null; };
/* 디비전(실제 NBA) — 타이브레이커용. TEAMS 인덱스 */
const DIVS = { 대서양: ['BOS', 'BKN', 'NYK', 'PHI', 'TOR'], 중부: ['CHI', 'CLE', 'DET', 'IND', 'MIL'], 남동부: ['ATL', 'CHA', 'MIA', 'ORL', 'WAS'], 북서부: ['DEN', 'MIN', 'OKC', 'POR', 'UTA'], 태평양: ['GSW', 'LAC', 'LAL', 'PHX', 'SAC'], 남서부: ['DAL', 'HOU', 'MEM', 'NOP', 'SAS'] };
const DIV_OF = (() => { const m = []; for (const [k, L] of Object.entries(DIVS)) for (const a of L) m[ABBR.indexOf(a)] = k; return m; })();
/* 동적 라이벌(룰_내러티브이벤트 §50). 플레이오프에서 거듭 만나거나 같은 디비전에서 우승을 다투면 두 팀 사이 '열기'가 쌓이고, 해마다 25%씩 식는다.
   등급: 떠오르는 라이벌(열기 3+) · 뜨거운 라이벌(6+) · 역사적 라이벌(10+). AI끼리도 똑같이 생긴다.
   문서의 '동기부여 +10%'(경기력 보정)는 근거가 없어 넣지 않았다 — 경기 결과는 바뀌지 않고, 소식·구단 화면·PO 맞대결 이력으로만 보인다. 난수 미사용.
   열기: PO 시리즈 +2, 7차전 +1, 컨퍼런스 결승 이상 +1, 바로 전 시즌에도 PO에서 만났으면 +2, 같은 디비전 두 팀이 48승+·3경기 차 이내로 시즌을 마치면 +1 */
const RIV_LV = [[10, '역사적 라이벌'], [6, '뜨거운 라이벌'], [3, '떠오르는 라이벌']];
const rivKey = (a, b) => a < b ? a + '_' + b : b + '_' + a;
const rivOf = (a, b) => (G.riv && G.riv[rivKey(a, b)]) || null;
const rivLv = r => { if (!r) return null; for (const [v, n] of RIV_LV) if (r.h >= v - 1e-9) return n; return null; };
function rivAdd(a, b, v, why) { G.riv = G.riv || {}; const k = rivKey(a, b), r = G.riv[k] = G.riv[k] || { h: 0, po: [] }, lv0 = rivLv(r); r.h = +(r.h + v).toFixed(2); r.last = G.year; const lv = rivLv(r);
  if (lv && lv !== lv0) say(`${ABBR[a]}–${ABBR[b]} ${lv} (${why})`, a === G.user || b === G.user ? 'hot' : 'news'); return r; }
function rivSeries(z) {   /* 시리즈가 끝났을 때 */
  if (!z || z.w == null) return; const a = z.a, b = z.b, r0 = rivOf(a, b), back = r0 && r0.po.some(x => x[0] === G.year - 1), g7 = (z.x || 4) + (z.y || 0) === 7;
  const v = 2 + (g7 ? 1 : 0) + (z.round >= 2 ? 1 : 0) + (back ? 2 : 0), why = back ? '2년 연속 플레이오프 맞대결' : g7 ? '플레이오프 7차전 승부' : z.round === 3 ? '파이널 맞대결' : '플레이오프 맞대결';
  const r = rivAdd(a, b, v, why); r.po.push([G.year, z.round, z.w, z.x || 4, z.y || 0]); if (r.po.length > 12) r.po.splice(0, r.po.length - 12); }
function rivSeason() {   /* offseasonRest: 디비전 우승 경쟁 반영 뒤 식힘 */
  if (G.wins) for (const L of Object.values(DIVS)) { const T = L.map(x => ABBR.indexOf(x)); for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const wa = G.wins[T[i]], wb = G.wins[T[j]];
    if (wa >= 48 && wb >= 48 && Math.abs(wa - wb) <= 3) rivAdd(T[i], T[j], 1, '디비전 우승 경쟁'); } }
  for (const [k, r] of Object.entries(G.riv || {})) { r.h = +(r.h * .75).toFixed(2); if (r.h < .5) delete G.riv[k]; }
}
function rivPreGame(S, h, a) {   /* 정규시즌: 뜨거운 라이벌 이상이 그 시즌 처음 만날 때 한 번 소식(우리 팀 경기는 떠오르는 라이벌부터) */
  const r = rivOf(h, a), lv = rivLv(r); if (!lv) return; const us = h === G.user || a === G.user; if (!us && r.h < 6) return;
  S.rivSeen = S.rivSeen || {}; const k = rivKey(h, a); if (S.rivSeen[k]) return; S.rivSeen[k] = 1; const n = r.po.length;
  say(`[라이벌전] ${ABBR[a]} @ ${ABBR[h]} — ${lv}${n ? `, 플레이오프 맞대결 ${n}번` : ''}`, us ? 'hot' : 'news'); }
function rivPoStart(a, b, rd) { const r = rivOf(a, b); if (!r || !r.po.length) return; const wa = r.po.filter(x => x[2] === a).length;
  say(`[플레이오프] ${ABBR[a]}–${ABBR[b]} 통산 ${r.po.length + 1}번째 플레이오프 맞대결 (지난 시리즈 ${ABBR[a]} ${wa}승 ${r.po.length - wa}패)`, a === G.user || b === G.user ? 'hot' : 'news'); }
/* 수상용 팀 기록(난수 미사용): 득점·실점(팀 수비 지표), 클러치 경기 전적(4쿼터·연장 마지막 5분 5점 차 이내가 있었던 경기) */
function awTeamRec(S, h, a, r) { if (!S.tp) S.tp = [...Array(30)].map(() => [0, 0, 0]); for (const [t, f, g] of [[h, r.ph, r.pa], [a, r.pa, r.ph]]) { const x = S.tp[t]; x[0] += f; x[1] += g; x[2] = (x[2] || 0) + 1; }   /* [득점, 실점, 경기] — 옛 저장을 시즌 중에 불러오면 그 뒤 경기만 센다 */
  if (r.x && r.x.clg) { if (!S.clr) S.clr = [...Array(30)].map(() => [0, 0]); const hw = r.ph > r.pa; S.clr[h][hw ? 0 : 1]++; S.clr[a][hw ? 1 : 0]++; } }
function tbRec(S, w, l, mg) { if (!S.h2h) S.h2h = [...Array(30)].map(() => Array(30).fill(0)); if (!S.pd) S.pd = Array(30).fill(0); S.h2h[w][l]++; S.pd[w] += mg; S.pd[l] -= mg; }
/* 정규시즌 순위 + 동률 타이브레이커 (NBA Tiebreaker Procedures):
   2팀: 상대 전적 → 디비전 1위(다른 디비전일 때) → 디비전 승률(같은 디비전) → 컨퍼런스 승률 → 자기 컨퍼런스 PO권 상대 승률 → 다른 컨퍼런스 PO권 상대 승률 → 득실차
   3팀+: 디비전 1위 → 동률 팀끼리 합산 전적 → 디비전 승률(모두 같은 디비전) → 컨퍼런스 → PO권(자기·다른) → 득실차. 한 팀씩 떼어 내지 않고 한 번에 정렬하는 단순화.
   PO권 = 각 컨퍼런스 승률 상위 10팀(동률은 승수 순). 동률이 끝까지 같으면 팀 번호(추첨 대신, 결정적) */
function tbPct(S, t, opp) { if (!S.h2h) return .5; let w = 0, l = 0; for (const o of opp) if (o !== t) { w += S.h2h[t][o]; l += S.h2h[o][t]; } return w + l ? w / (w + l) : .5; }
function standings(c) {
  const S = G.S, pct = t => { const r = S.rec[t], n = r[0] + r[1]; return n ? r[0] / n : .5; }, raw = (L) => L.slice().sort((a, b) => pct(b) - pct(a) || S.rec[b][0] - S.rec[a][0] || a - b);
  const T = [...Array(30).keys()], byConf = { E: raw(T.filter(t => conf(t) === 'E')), W: raw(T.filter(t => conf(t) === 'W')) }, po = { E: byConf.E.slice(0, 10), W: byConf.W.slice(0, 10) };
  const divLead = new Set(Object.values(DIVS).map(L => raw(L.map(a => ABBR.indexOf(a)))[0])), divT = t => T.filter(o => DIV_OF[o] === DIV_OF[t]), confT = t => T.filter(o => conf(o) === conf(t));
  const key = (t, grp) => { const two = grp.length === 2, sameDiv = grp.every(o => DIV_OF[o] === DIV_OF[grp[0]]), h = tbPct(S, t, grp), dl = !sameDiv && divLead.has(t) ? 1 : 0;
    return [...(two ? [h, dl] : [dl, h]), sameDiv ? tbPct(S, t, divT(t)) : 0, tbPct(S, t, confT(t)), tbPct(S, t, po[conf(t)]), tbPct(S, t, po[conf(t) === 'E' ? 'W' : 'E']), S.pd ? S.pd[t] : 0]; };
  const L = raw(T.filter(t => !c || conf(t) === c)), out = [];
  for (let i = 0; i < L.length;) { let j = i + 1; while (j < L.length && S.rec[L[j]][0] === S.rec[L[i]][0] && S.rec[L[j]][1] === S.rec[L[i]][1]) j++;
    const g = L.slice(i, j); if (g.length > 1) { const K = new Map(g.map(t => [t, key(t, g)])); g.sort((a, b) => { const A = K.get(a), B = K.get(b); for (let k = 0; k < A.length; k++) if (A[k] !== B[k]) return B[k] - A[k]; return a - b; }); }
    out.push(...g); i = j; }
  return out;
}
function doDeadline() {
  if (typeof aiDeadline === 'function' && G.picks) { G.S.deadlineDone = true; const n = aiDeadline(); say(`트레이드 데드라인 마감 — 성사 ${n}건`, 'trade'); G.flags.deadlinePassed = true; return; }
  const S = G.S; S.deadlineDone = true; const order = [...Array(30).keys()].sort((a, b) => S.rec[a][0] + rnd() - S.rec[b][0] - rnd());
  const sellers = order.slice(0, 8).filter(t => t !== G.user), buyers = order.slice(-10).filter(t => t !== G.user); let n = 0;
  const pickS = sellers.slice().sort(() => rnd() - .5).slice(0, 4);
  for (const s of pickS) { const cand = G.teams[s].filter(p => p.age >= 26 && p.years <= 1 && p.ovr >= 74 && !S.inj[p.id]); if (!cand.length) continue;
    const p = cand.reduce((a, b) => a.ovr > b.ovr ? a : b), b = pick(buyers), back = G.teams[b].filter(q => !S.inj[q.id]).reduce((a, c) => a.est < c.est ? a : c);
    G.teams[s].splice(G.teams[s].indexOf(p), 1); G.teams[b].splice(G.teams[b].indexOf(back), 1); p.team = b; back.team = s; G.teams[b].push(p); G.teams[s].push(back); assignRoles(s); assignRoles(b); n++;
    say(`트레이드 데드라인: ${ABBR[s]} → ${ABBR[b]}  ${p.name}(OVR ${ovrShow(p)}, ${p.age}세) 이적 (대가: ${back.name})`, 'trade'); }
  say(`트레이드 데드라인 마감 — 성사 ${n}건`, 'trade'); G.flags.deadlinePassed = true;
}
function pickAllstar() {
  const S = G.S, sel = { E: [], W: [] }; const asSc = p => p.ss.pts / p.ss.g + (p.ovr - 70) * .9 - (p.pick && p.draftYear === G.year - 1 ? P.AS_ROOKIE : 0);   /* 신인은 투표·감독 선정에서 실적 있는 선수보다 불리(설계 추정, 실제 신인 올스타는 극히 드묾) */
  const pl = allPlayers().filter(p => p.ss && p.ss.g >= 20).sort((a, b) => asSc(b) - asSc(a));
  for (const p of pl) { const c = conf(p.team); if (sel[c].length < 12) sel[c].push(p.id); } if (typeof lgAllStar === 'function') lgAllStar(sel); S.allstar = sel; if (typeof honorsAS === 'function') honorsAS(sel);
  const nm = id => findPlayer(id).name; say(`올스타 선정: 동부 ${sel.E.slice(0, 3).map(nm).join(', ')} … / 서부 ${sel.W.slice(0, 3).map(nm).join(', ')} …`, 'hot');
  if (sel[conf(G.user)].some(id => findPlayer(id).team === G.user)) { const mine = sel[conf(G.user)].map(findPlayer).filter(p => p.team === G.user); say(`우리 팀 올스타: ${mine.map(p => p.name).join(', ')}`, 'hot'); G.metrics.fan = Math.min(100, G.metrics.fan + 2); }
}
function playoffsAll() {   /* 플레이오프 대진만 만든다. 먼저 플레이인 토너먼트(7~10위, 이틀)를 치르고 1라운드 대진을 짠다. 경기는 진행할 때마다 하루(각 시리즈 1경기)씩 치른다(poPlayDay) — 경기마다 게임 플랜 변경 가능 */
  const S = G.S, st = { E: standings('E'), W: standings('W') }, seeds = { E: st.E.slice(0, 6), W: st.W.slice(0, 6) }; G.poLog = []; S.pgn = 0; if (typeof fatInit === 'function') fatInit(S);
  const pi = { E: { t: st.E.slice(6, 10), g: [] }, W: { t: st.W.slice(6, 10), g: [] }, day: 0, done: false };
  return { mode: 'day', series: [], rounds: ['1라운드', '컨퍼런스 세미', '컨퍼런스 파이널', '파이널'], seeds, pi, champ: null, ran: 0, day: 0, br: { E: [], W: [] }, fin: [] };
}
/* 플레이인 토너먼트(실제 NBA 2020-21~ 형식, nba.com 규정): 컨퍼런스 7~10위. 첫날 7위-8위(7위 홈, 이긴 팀 7번 시드), 9위-10위(9위 홈, 진 팀 탈락).
   둘째 날 7-8전 패자(홈)-9-10전 승자, 이긴 팀 8번 시드. 단판, 동점이면 연장. 기록은 정규시즌·플레이오프 어디에도 넣지 않는다(실제와 같음). 경기별 해시 시드 */
function piGame(c, k, h, a) { const S = G.S, s0 = RNG.s; RNG.s = (hrand(hsalt(), 'playin', G.year, c, k) * 4294967296) | 0;
  try { const r = playGame(S, h, a, false), x = r.x || {}; return { h, a, ph: r.ph, pa: r.pa, ot: x.ot || 0, w: r.ph > r.pa ? h : a, l: r.ph > r.pa ? a : h, k }; } finally { RNG.s = s0; } }
function piPlayDay() { const P = G.po, I = P.pi, out = [];
  for (const c of ['E', 'W']) { const X = I[c], [s7, s8, s9, s10] = X.t;
    if (I.day === 0) { if (X.t.length < 4) continue; X.g.push(piGame(c, 0, s7, s8), piGame(c, 1, s9, s10)); out.push(...X.g); }
    else { if (X.t.length < 4) { P.seeds[c] = P.seeds[c].concat(X.t.slice(0, 2)); continue; } const [g1, g2] = X.g, g3 = piGame(c, 2, g1.l, g2.w); X.g.push(g3); out.push(g3); X.s7 = g1.w; X.s8 = g3.w; X.out = [g2.l, g3.l]; P.seeds[c] = P.seeds[c].concat([g1.w, g3.w]); } }
  I.day++; if (I.day >= 2) { I.done = true; for (const c of ['E', 'W']) { const sd = P.seeds[c]; P.br[c] = [0, 1, 2, 3].map(i => [sd[i], sd[7 - i]]); } }
  for (const g of out) { const mine = g.w === G.user || g.l === G.user, cn = conf(g.h) === 'E' ? '동부' : '서부', lab = g.k === 0 ? '7-8위전' : g.k === 1 ? '9-10위전' : '8번 시드 결정전';
    const what = g.k === 0 ? `${ABBR[g.w]} 7번 시드, ${ABBR[g.l]} 8번 시드 결정전으로` : g.k === 1 ? `${ABBR[g.l]} 탈락` : `${ABBR[g.w]} 8번 시드, ${ABBR[g.l]} 탈락`;
    say(`[플레이인 · ${cn} ${lab}] ${ABBR[g.w]} ${Math.max(g.ph, g.pa)}-${Math.min(g.ph, g.pa)} ${ABBR[g.l]}${g.ot ? ' (연장)' : ''} — ${what}`, mine ? 'hot' : 'news'); }
  return out; }
const piStatus = t => { const I = G.po && G.po.pi; if (!I) return null; for (const c of ['E', 'W']) { const X = I[c]; if (!X.t.includes(t)) continue; if (X.out && X.out.includes(t)) return 'out'; if (X.s7 === t || X.s8 === t) return 'in'; if (X.g[1] && X.g[1].l === t) return 'out'; return 'live'; } return null; };
function poStartRound(r) {   /* 라운드 시작: 시리즈 항목을 만들고 양 팀 게임 플랜(감독 판단·GM 지정)을 정한다 */
  const P = G.po, S = G.S, pairs = r < 3 ? ['E', 'W'].flatMap(c => P.br[c].map(([a, b]) => [a, b, c])) : (() => { const [e, w] = P.fin, hi = S.rec[e][0] >= S.rec[w][0] ? e : w; return [[hi, hi === e ? w : e, '-']]; })();
  for (const [a, b, c] of pairs) { rivPoStart(a, b, r); if (typeof tacSeriesStart === 'function') tacSeriesStart(S, a, b); P.series.push({ round: r, c, a, b, wa: 0, wb: 0, games: [], live: true, agg: {}, st: poStash(S) }); }
}
const poStash = S => ({ adj: S.poAdj || {}, tac: S.poTac || {}, sw: S.poSw || {}, plan: S.poPlan || {}, lock: S.poLock || {} });
const poUnstash = (S, st) => { S.poAdj = st.adj; S.poTac = st.tac; S.poSw = st.sw; S.poPlan = st.plan; S.poLock = st.lock; };
function poPlayGame(s, cx) {   /* 시리즈 한 경기: 경기별 해시 시드로 치르고(언제 진행하든 같은 경기 상태면 같은 결과) 주 난수 상태를 되돌린다 */
  const P = G.po, S = G.S, sid = P.series.indexOf(s), g = s.games.length, a = s.a, b = s.b, home = [0, 1, 4, 6].includes(g) ? a : b, away = home === a ? b : a, C = typeof coPend === 'function' ? coPend('po') : null, cont = !!(C && C.s === s);
  const s0 = cont ? C.s0 : RNG.s; let adj;
  if (cont) { adj = C.adj; RNG.s = C.rs; }   /* 직접 지휘로 멈췄던 경기: 경기 전 처리는 이미 했다 */
  else { RNG.s = (hrand(hsalt(), 'pogame', G.year, s.round, sid, g) * 4294967296) | 0; S.poOn = true; S.poRound = s.round; S.poSid = sid; poUnstash(S, s.st); if (typeof tacPlanRefresh === 'function') tacPlanRefresh(S, a, b);
    adj = [!!S.poAdj[home], !!S.poAdj[away]]; S.pgn = (S.pgn || 0) + 1; S.poGi = g + 1; if (typeof fatPre === 'function') fatPre(S, s, sid, g);
    if (cx && typeof coWant === 'function' && coWant(home, away)) { coBegin('po', S, home, away, Object.assign({ s, s0, adj }, cx)).rs = RNG.s; RNG.s = s0; return 'pause'; } }
  try {
    const r0 = cont ? coFinish(S) : playGame(S, home, away, false), hw = r0.ph > r0.pa; if (hw === (home === a)) s.wa++; else s.wb++; if (typeof tacSeriesGame === 'function') { const aw = hw === (home === a); tacSeriesGame(S, aw ? a : b, aw ? b : a, a, b, s.wa, s.wb, g + 1); }
    const x = r0.x || {}; s.games.push([home, r0.ph, r0.pa, x.ot || 0, x.close ? 1 : 0]);
    const bx = typeof poGameBox === 'function' ? poGameBox(S, { sid, rd: s.round, gi: g + 1, h: home, a: away, ph: r0.ph, pa: r0.pa, x, adj, st: [s.wa, s.wb], A: a, bx: r0.bx }, s.agg) : null;
    if (s.wa === 4 || s.wb === 4) { Object.assign(s, s.wa === 4 ? { w: a, l: b, x: 4, y: s.wb } : { w: b, l: a, x: 4, y: s.wa }); s.live = false; if (typeof poLeaders === 'function') s.lead = poLeaders(s.agg, a, b); if (typeof tacSeriesEnd === 'function') tacSeriesEnd(S, s); delete s.st; rivSeries(s); }
    else s.st = poStash(S);
    if (typeof fatPost === 'function') fatPost(S, s, sid, g, x, bx);
  } finally { S.poOn = false; S.poSid = null; S.poAdj = S.poTac = S.poSw = S.poPlan = S.poLock = S.poElim = S.poHurt = null; RNG.s = s0; }
}
function poPlayDay() {   /* 플레이오프 하루: 진행 중인 라운드의 모든 시리즈가 1경기씩. 라운드가 끝나면 다음 대진. 끝난 시리즈 목록을 돌려준다 */
  const P = G.po; if (!P || P.mode !== 'day' || P.ran >= 4) return []; if (P.pi && !P.pi.done) { piPlayDay(); P.day++; return []; } const r = P.ran; if (!P.series.some(z => z.round === r)) poStartRound(r);   /* 플레이인은 직접 지휘 없이 치른다 */
  const C = typeof coPend === 'function' ? coPend('po') : null, live = C ? C.live : P.series.filter(z => z.round === r && z.live), done = C ? C.done : []; if (!C) hsTick(G.S, live.flatMap(z => [z.a, z.b]));
  for (let i = C ? C.li : 0; i < live.length; i++) { const z = live[i]; if (poPlayGame(z, { live, done, li: i }) === 'pause') return 'pause'; if (!z.live) done.push(z); } P.day++;
  if (typeof fatIdle === 'function') fatIdle(G.S, P.series.filter(z => z.round === r && !z.live && !done.includes(z)).map(z => z.w));   // 먼저 끝낸 팀: 경기 없는 날(휴식)
  if (P.series.every(z => z.round !== r || !z.live)) { const R = P.series.filter(z => z.round === r);
    if (r < 3) for (const c of ['E', 'W']) { const nxt = R.filter(z => z.c === c).map(z => z.w); P.br[c] = []; for (let i = 0; i + 1 < nxt.length; i += 2) P.br[c].push([nxt[i], nxt[i + 1]]); if (nxt.length === 1) P.fin.push(nxt[0]); }
    else { const f = R[0]; P.champ = f.w; if (typeof poFinalsMVP === 'function') poFinalsMVP(P, f); }
    for (const z of R) delete z.agg; P.ran = r + 1; }
  return done;
}
function poRound(r) {   /* 이전 세이브(라운드 일괄 방식, mode 없음) 호환용: r 라운드를 치른다(이미 치렀으면 그대로). 주 난수 상태를 라운드별 해시 시드로 바꿨다 되돌린다 — 진행 시점과 무관하게 같은 결과 */
  const P = G.po, S = G.S; if (!P || P.ran == null || P.ran > r) return; if (P.mode === 'day') { while (P.ran <= r) poPlayDay(); return; } if (P.ran < r) poRound(r - 1);
  const s0 = RNG.s; RNG.s = (hrand(hsalt(), 'poround', G.year, r) * 4294967296) | 0; S.poOn = true; if (r === 0) { G.poLog = []; S.pgn = 0; }
  const gc = typeof poGameBox === 'function';   // 경기센터: 플레이오프 전 경기 박스, 우리 시리즈는 경기별 전체 기록
  const series = (a, b, rd) => { let wa = 0, wb = 0, g = 0, games = []; const sid = P.series.length, agg = {}; S.poRound = rd; S.poSid = sid; if (typeof tacSeriesStart === 'function') tacSeriesStart(S, a, b);
    while (wa < 4 && wb < 4) { const home = [0, 1, 4, 6].includes(g) ? a : b, away = home === a ? b : a, adj = S.poAdj ? [!!S.poAdj[home], !!S.poAdj[away]] : [false, false]; S.pgn++; S.poGi = g + 1;
      const r0 = playGame(S, home, away, false); const hw = r0.ph > r0.pa; if (hw === (home === a)) wa++; else wb++; if (typeof tacSeriesGame === 'function') { const aw = hw === (home === a); tacSeriesGame(S, aw ? a : b, aw ? b : a, a, b, wa, wb, g + 1); }
      const x = r0.x || {}; games.push([home, r0.ph, r0.pa, x.ot ? 1 : 0, x.close ? 1 : 0]);
      if (gc) poGameBox(S, { sid, rd, gi: g + 1, h: home, a: away, ph: r0.ph, pa: r0.pa, x, adj, st: [wa, wb], A: a, bx: r0.bx }, agg); g++; }
    const res = wa === 4 ? { w: a, l: b, x: wa, y: wb, games } : { w: b, l: a, x: wb, y: wa, games }; if (gc) { res.lead = poLeaders(agg, a, b); res.agg = rd === 3 ? agg : undefined; }
    if (typeof tacSeriesEnd === 'function') tacSeriesEnd(S, res); rivSeries(Object.assign({ a, b, round: rd }, res)); return res; };
  if (r < 3) for (const c of ['E', 'W']) { const nxt = []; for (const [a, b] of P.br[c]) { const z = series(a, b, r); nxt.push(z.w); P.series.push({ round: r, c, ...z }); }
    P.br[c] = []; for (let i = 0; i + 1 < nxt.length; i += 2) P.br[c].push([nxt[i], nxt[i + 1]]); if (nxt.length === 1) P.fin.push(nxt[0]); }
  else { const [e, w] = P.fin, hi = S.rec[e][0] >= S.rec[w][0] ? e : w, lo = hi === e ? w : e; const f = series(hi, lo, 3); if (typeof poFinalsMVP === 'function') poFinalsMVP(P, f); delete f.agg; P.series.push({ round: 3, c: '-', ...f }); P.champ = f.w; }
  S.poOn = false; S.poSid = null; S.poAdj = null; RNG.s = s0; P.ran = r + 1;
}
function awardsLine(aw) {   /* 어워드 화면용 시즌 기록 한 줄(공개 박스 기록, 수상 시점 저장 — 새 시즌에 기록이 초기화돼도 남는다) */
  const o = {}; for (const [k, id] of Object.entries(aw)) { const p = id && findPlayer(id), s = p && p.ss; if (s && s.g) o[k] = `${(s.pts / s.g).toFixed(1)}점 ${(s.reb / s.g).toFixed(1)}리바 ${(s.ast / s.g).toFixed(1)}어시 · ${s.g}경기`; } return o;
}
/* 65경기 수상 자격 — 룰_시즌수상 [수상 자격 필터]: 20분 이상 출전 경기 + 15~19분 경기 2개까지. 시즌 아웃 부상 예외: 부상 전 62경기 이상 + 그때 팀 경기 수의 85% 이상.
   MVP·DPOY·MIP·All-NBA에 적용(신인왕 제외). 자격자가 너무 적으면(옛 저장·짧은 시즌) 40경기 기준으로 되돌린다. */
const awCnt = s => (s.g20 || 0) + Math.min(2, s.g15 || 0);
function awElig(p) { const s = p.ss; if (!s) return false; const G65 = typeof lbG65 === 'function' ? lbG65() : 65; if (s.g20 == null && s.g15 == null) return s.g >= G65; const c = awCnt(s); if (c >= G65) return true; const e = s.se; return !!(e && e.c >= 62 && e.c >= .85 * e.d); }
function awards() {   /* 시즌 수상: 기자 100명 투표(awards.js awvVote — 정규시즌 끝에 투표, 플레이오프 중 발표). 예전 형식(상 이름 → 선수 id)으로 돌려준다 */
  if (typeof awvResult === 'function') return awvResult();
  return {};
}

// ── 날짜 ──
const MO = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function dtAdd(y, m, d, n) { let dd = d + n; for (; ;) { const L = MO[m - 1] + (m === 2 && (y % 4 === 0) ? 1 : 0); if (dd > L) { dd -= L; m++; if (m > 12) { m = 1; y++; } } else break; } return [y, m, dd]; }
function dayDate(y0, d) { return dtAdd(y0, 10, 20, Math.round(d * 173 / 81)); }
/* 시즌 중 계약의 일할 비율 = 남은 정규시즌 날짜(계약일 포함) / 정규시즌 날짜 174일 (CBA Guide 일할: 최저 연봉 ÷ 174 × 남은 날, Hoops Rumors 2025-26 투웨이 한도표: 3월 4일 계약 = 11경기).
   경기일 d → 달력 날짜는 dayDate와 같은 환산(0~173일) */
function seasonFrac(d) { return (174 - Math.round(clamp(d, 0, 81) * 173 / 81)) / 174; }
function dateParts() {
  const y0 = 2026 + G.year, ph = G.phase;
  if (ph === 'pre') return dtAdd(y0, 9, 28, G.t);
  if (ph === 'reg') return dayDate(y0, Math.min(81, G.S.day));
  if (ph === 'po') return dtAdd(y0 + 1, 4, 18, G.po && G.po.mode === 'day' ? G.t * 2 : G.t * 14);   // 경기별 진행: 이틀에 한 경기(4월 18일 시작)
  if (ph === 'draft') return [y0 + 1, 6, 25];
  if (ph === 'off') return dtAdd(y0, 7, 1, G.t * 14);
  return [y0, 9, 28];
}
function dateStr() { if (!G) return ''; const [y, m, d] = dateParts(); return `${y}.${m}.${d}`; }
function dateKo() { const [y, m, d] = dateParts(); return `${y}년 ${m}월 ${d}일`; }
if (typeof module !== 'undefined') module.exports = { P, TEAMS, ABBR, newLeague, get G() { return G; }, setG: g => { G = g; }, RNG, summarySeason };
