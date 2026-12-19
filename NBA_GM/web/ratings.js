'use strict';
/* 세부 능력치 30종 · 성향(실제 기록 비율) · 숨은 기여 (룰_선수시스템 §RT 세부 능력치)
   - 실제 선수: data/source/real_ratings_bbr_2026-11-27.json(B-Ref NBA_2025~2027 per_game/advanced/shooting/per_poss, 출전분×0.6/1.0/1.5 가중)을
     data/tools/build_real_league.py가 realdata.js의 at(능력치 30)·tn(성향 15)·p3(3점 성공률 추정)·rl(역할 출전·선발 비율)로 넣는다.
     능력치는 리그 백분위 매핑(예: 수비 리바운드 = DRB% 백분위 → 25~97), 성향은 기록 비율 그대로(표본이 적으면 리그 평균 쪽으로 축소).
   - OVR = RT_W[포지션군]·능력치 + 숨은 기여(ir). RT_W는 실제 선수 462명(출전 500분 이상)의 공개 추정 OVR(LEBRON·BPM·WS/48·출전·사용률 기반 영향력 순위 + 나이 보정)을
     세부 능력치로 회귀한 음수 없는 선형식(가드 R² 0.837·잔차 2.65, 윙 0.834·2.5, 빅 0.828·2.57 — data/tools/fit_ratings.py, 2026-12-20 겹침·근거 정리 뒤).
     체력(출전 시간 대용이라)은 식에서 뺐다. 2026-12-20: 농구 IQ를 판단 지표 중심으로 바꿔(전에는 영향력 지표 = 두 번째 OVR) R²가 약간 낮아졌고 그만큼 숨은 기여가 흡수한다. 클러치는 실제 근거(아이솔·풀업·자유투)라 식에 넣는다.
     숨은 기여 ir = 실제 OVR − 식 값: 박스 기록 능력치가 못 잡는 기여(스크린·수비 위치·공간 창출 등). 생성 선수는 0 근처.
   - 기존 엔진은 OVR을 기준으로 성장·부상·훈련을 계산한다. OVR이 바뀌면 rtSync가 그 차이를 나이별 변화 모양(RT_PROF)으로 능력치에 나눠 싣고,
     능력치에 묶인 성향(리바운드·어시스트·스틸·블록·3점 시도 비중)과 3점·TS·사용률도 함께 옮긴다. 그래서 언제나 OVR = 식(능력치) + 숨은 기여.
   - 기록이 없는 선수(생성·드래프트·옛 세이브의 생성 선수): 같은 아키타입(없으면 같은 포지션군)의 실제 선수 중 OVR이 가까운 8명에서 하나를 해시로 골라
     능력치·성향을 본뜨고, 식 값이 그 선수 OVR과 같아지도록 능력치를 고르게 옮긴다(실제 기록이 만든 능력치 사이의 상관을 유지).
   - 주 난수 미사용(hrand) — 세이브 재현·난수열 불변. engine.js·realdata.js 다음, game.js 앞에 로드. */
const RT_AT = ['three', 'mid', 'ft', 'close', 'layup', 'dunk', 'sdunk', 'hook', 'postc', 'pass', 'handle', 'spdball', 'offball', 'perim', 'lat', 'diq', 'intd', 'blk', 'stl', 'spd', 'acc', 'vert', 'str', 'sta', 'hus', 'biq', 'siq', 'clutch', 'oreb', 'dreb'];
const RT_KO = { three: '3점슛', mid: '중거리', ft: '자유투', close: '근거리', layup: '레이업', dunk: '덩크', sdunk: '인유어페이스 덩크', hook: '훅슛', postc: '포스트 컨트롤', pass: '패스', handle: '볼 핸들링', spdball: '볼 운반 속도', offball: '오프볼 무브', perim: '외곽 수비', lat: '횡 이동', diq: '수비 IQ', intd: '골밑 수비', blk: '블록', stl: '스틸', spd: '스피드', acc: '가속', vert: '점프력', str: '힘', sta: '체력', hus: '허슬', biq: '농구 IQ', siq: '슈팅 IQ', clutch: '클러치', oreb: '공격 리바운드', dreb: '수비 리바운드' };
const RT_TN = ['three', 'rim', 'short', 'mid', 'usg', 'ast', 'tov', 'ftr', 'dunk', 'orb', 'drb', 'stl', 'blk', 'pf', 'astd3'];
const RT_IX = Object.fromEntries(RT_AT.map((k, i) => [k, i])), RT_TX = Object.fromEntries(RT_TN.map((k, i) => [k, i]));
/* OVR 식(포지션군별, 원 능력치 단위 가중치 + 절편) — data/tools/fit_ratings.py 출력 */
const RT_W = { G: { w: [0.09237, 0.01399, 0.04712, 0.01106, 0.01634, 0.0, 0.0508, 0.03033, 0.0, 0.05268, 0.0718, 0.0, 0.00453, 0.04474, 0.0, 0.06576, 0.02935, 0.0, 0.03081, 0.04277, 0.09096, 0.0633, 0.11343, 0.0, 0.0, 0.18231, 0.06946, 0.08096, 0.0, 0.04935], c: -11.286 },
  W: { w: [0.09789, 0.0, 0.01332, 0.01281, 0.03486, 0.08566, 0.05049, 0.03682, 0.02311, 0.0, 0.08434, 0.07257, 0.06349, 0.02678, 0.0, 0.12285, 0.04765, 0.0, 0.01996, 0.0, 0.03329, 0.0, 0.03974, 0.0, 0.0, 0.17811, 0.0, 0.05646, 0.0, 0.07216], c: -1.679 },
  B: { w: [0.10315, 0.0, 0.03284, 0.0, 0.00326, 0.0, 0.07911, 0.05509, 0.0, 0.0, 0.16864, 0.11218, 0.02085, 0.00496, 0.0, 0.11098, 0.09148, 0.0, 0.02382, 0.0, 0.0, 0.03187, 0.00949, 0.0, 0.0, 0.17924, 0.06019, 0.0, 0.12078, 0.08723], c: -9.049 } };
/* 능력치 → 기록 비율(실제 선수의 능력치 구간별 중앙값, 단조 보정) — 성장·쇠퇴로 능력치가 바뀌면 성향을 같은 비율로 옮긴다 */
const RT_MAP = { orb: [[25, 1.851], [30, 2.099], [35, 2.424], [40, 2.931], [45, 3.319], [50, 3.704], [55, 4.177], [60, 4.859], [65, 5.803], [70, 7.024], [75, 8.398], [80, 10.319], [85, 12.029], [90, 13.777]],
  drb: [[30, 8.412], [35, 9.547], [40, 10.152], [45, 10.73], [50, 11.547], [55, 12.432], [60, 13.51], [65, 15.078], [70, 16.349], [75, 18.12], [80, 19.881], [85, 22.178], [90, 23.999], [95, 28.045]],
  ast: [[40, 7.425], [45, 7.707], [50, 8.501], [55, 9.546], [60, 10.454], [65, 12.017], [70, 14.059], [75, 17.219], [80, 20.346], [85, 23.631], [90, 27.21], [95, 31.292]],
  stl: [[35, 0.947], [40, 1.074], [45, 1.149], [50, 1.247], [55, 1.392], [60, 1.52], [65, 1.64], [70, 1.758], [75, 1.969], [80, 2.13], [85, 2.463], [90, 2.715]],
  blk: [[25, 0.565], [30, 0.668], [35, 0.775], [40, 0.865], [45, 1.02], [50, 1.15], [55, 1.391], [60, 1.582], [65, 1.926], [70, 2.296], [75, 2.77], [80, 3.435], [85, 4.372], [90, 5.159]],
  three: [[30, 0.094], [35, 0.11], [40, 0.172], [45, 0.28], [50, 0.33], [55, 0.391], [60, 0.404], [65, 0.454], [70, 0.49], [75, 0.509], [80, 0.512], [85, 0.541], [90, 0.565], [95, 0.565]] };
/* 자유투 능력치 → 자유투% (능력치는 리그 FT% 백분위를 40~96으로 편 값. 실제 FT% 분포의 백분위 근사 — 설계 추정, 리그 FTA 가중 평균 .783에 맞춰 검증) */
const RT_FTP = [[40, .55], [47, .64], [54, .70], [61, .745], [68, .775], [75, .80], [82, .83], [89, .865], [96, .91]];
const RT_MAPA = { orb: 'oreb', drb: 'dreb', ast: 'pass', stl: 'stl', blk: 'blk', three: 'three' };
/* 능력치 묶음과 나이별 변화 모양(설계 추정 — 운동능력은 20대 중반 이후 먼저 떨어지고, 슈팅·농구 IQ는 30대 초까지 버틴다는 일반적 노화 곡선의 정성 근사) */
const RT_GRPK = { spd: 'ATH', acc: 'ATH', vert: 'ATH', str: 'ATH', sta: 'ATH', close: 'FIN', layup: 'FIN', dunk: 'FIN', sdunk: 'FIN', three: 'SHO', mid: 'SHO', ft: 'SHO',
  pass: 'PLY', handle: 'PLY', spdball: 'PLY', offball: 'PLY', hook: 'PLY', postc: 'PLY', perim: 'DEF', lat: 'DEF', diq: 'DEF', intd: 'DEF', blk: 'DEF', stl: 'DEF', oreb: 'REB', dreb: 'REB', hus: 'REB', biq: 'IQ', siq: 'IQ', clutch: 'IQ' };
function rtProf(age, up) {
  if (up) return age <= 22 ? { ATH: 1.1, FIN: 1.1, SHO: 1, PLY: 1, DEF: 1, REB: .9, IQ: 1.1 } : age <= 26 ? { ATH: .5, FIN: .9, SHO: 1.1, PLY: 1, DEF: .9, REB: .7, IQ: 1.2 } : { ATH: .1, FIN: .5, SHO: 1, PLY: .8, DEF: .6, REB: .4, IQ: 1.3 };
  return age <= 26 ? { ATH: 1.2, FIN: 1, SHO: 1, PLY: 1, DEF: 1, REB: 1, IQ: 1 } : age <= 31 ? { ATH: 1.5, FIN: 1.2, SHO: .3, PLY: .6, DEF: 1.1, REB: 1, IQ: .2 } : { ATH: 1.8, FIN: 1.4, SHO: .4, PLY: .7, DEF: 1.3, REB: 1.1, IQ: 0 };
}
const rtLerp = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const [a, va] = T[i - 1], [b, vb] = T[i]; return va + (vb - va) * (x - a) / (b - a); } return T[T.length - 1][1]; };
function rtGrp(p) { const ps = posP(p); return ps === 'PG' || ps === 'SG' ? 'G' : ps === 'SF' ? 'W' : 'B'; }
function rtF(at, g) { const W = RT_W[g]; let s = W.c; for (let i = 0; i < 30; i++) s += W.w[i] * at[i]; return s; }
let RT_DB = null;
function rtDB() {   /* 실제 선수 자료 색인: 이름 → 자료, 포지션군·아키타입별 본보기(출전 500분 이상) */
  if (RT_DB) return RT_DB; const by = {}, tpl = { G: [], W: [], B: [] }; if (typeof REALDATA === 'undefined') return (RT_DB = { by, tpl });
  const all = Object.values(REALDATA.teams).flatMap(t => t.players).concat(REALDATA.fa);
  for (const d of all) { if (!d.at) continue; by[d.n] = d; if ((d.mp || 0) >= 500) { const ps = d.pos || 'SF'; tpl[ps === 'PG' || ps === 'SG' ? 'G' : ps === 'SF' ? 'W' : 'B'].push(d); } }
  return (RT_DB = { by, tpl });
}
function rtEnsure(p) {
  if (!p || p.at) return p; const g = rtGrp(p), DB = rtDB(), d = p.real ? DB.by[p.name] : null;
  if (d && d.at) { p.at = d.at.slice(); p.tn = d.tn.slice(); p.p3 = d.p3 != null ? d.p3 : .34; if (d.rl) p.rl = d.rl.slice(); }
  else {
    const L = DB.tpl[g].length ? DB.tpl[g] : [].concat(DB.tpl.G, DB.tpl.W, DB.tpl.B); if (!L.length) return p;
    /* 본보기: 같은 아키타입(4명 미만이면 같은 포지션군) 중 OVR이 가깝고 나이도 가까운 실제 선수(2026-12-12: 나이를 안 보면 신인도 베테랑 모양 — 슈팅·IQ 높고 운동능력 낮게 — 이 됐다. 나이 차 1살 = OVR 차 1.5) */
    const ag = p.age || 25, dist = x => Math.abs(x.est - p.ovr) + 1.5 * Math.max(0, Math.abs((x.age || 27) - ag) - 1);
    const same = L.filter(x => x.a === p.arch), pool = (same.length >= 4 ? same : L).slice().sort((a, b) => dist(a) - dist(b)).slice(0, 8);
    const d2 = pool[Math.floor(hrand('rtt', p.id) * pool.length)]; p.at = d2.at.slice(); p.tn = d2.tn.slice(); p.p3 = d2.p3 != null ? d2.p3 : .34;
    for (let i = 0; i < 30; i++) p.at[i] = clamp(Math.round(p.at[i] + (hrand('rtn', p.id, i) - .5) * 6), 20, 99);   /* 본보기와 똑같지 않게 ±3 */
    { const A = rtAgeDev(), ba = rtAgeB(ag), bt = rtAgeB(d2.age || 27);   /* 본보기와 나이대가 다르면 묶음별 모양을 실제 그 나이대 평균 모양으로 옮긴다(운동능력↑·슈팅/IQ↓ 등) */
      if (A && ba !== bt) for (let i = 0; i < 30; i++) { const c = RT_GRPK[RT_AT[i]]; p.at[i] = clamp(Math.round(p.at[i] + A[ba][c] - A[bt][c]), 20, 99); } }
    p.ir = 0; p.rtv = rtF(p.at, g); rtShift(p, p.ovr - p.rtv, 25, true);   /* 식 값을 이 선수 OVR에 맞춘다(나이와 무관하게 고르게) */
  }
  p.ir = +(p.ovr - rtF(p.at, g)).toFixed(3); p.rtv = p.ovr; return p;
}
/* 실제 선수(출전 500분+) 나이대별 능력치 묶음 모양: 묶음 평균 − 7묶음 평균 */
const rtAgeB = a => a <= 22 ? 0 : a <= 25 ? 1 : a <= 30 ? 2 : 3;
let RT_AGE = null;
function rtAgeDev() {
  if (RT_AGE) return RT_AGE; const L = [].concat(rtDB().tpl.G, rtDB().tpl.W, rtDB().tpl.B); if (L.length < 40) return null; const CS = ['ATH', 'FIN', 'SHO', 'PLY', 'DEF', 'IQ', 'REB'];
  RT_AGE = [0, 1, 2, 3].map(b => { const M = L.filter(d => rtAgeB(d.age || 27) === b), s = {}, n = {};
    for (const d of M) RT_AT.forEach((k, i) => { const c = RT_GRPK[k]; s[c] = (s[c] || 0) + d.at[i]; n[c] = (n[c] || 0) + 1; });
    const m = {}; CS.forEach(c => m[c] = n[c] ? s[c] / n[c] : 60); const o = CS.reduce((a, c) => a + m[c], 0) / CS.length; const v = {}; CS.forEach(c => v[c] = m[c] - o); return v; });
  return RT_AGE;
}
/* 실제 OVR별 TS% 평균(B-Ref 최근 3시즌 가중, 1,000분+ 418명, real_ratings 2026-11-27): 66 .536 · 70 .560 · 74 .582 · 78 .595 · 82 .595 · 86 .600 — 78 위로는 거의 평평 */
const RT_TSC = [[62, .512], [66, .536], [70, .560], [74, .582], [78, .595], [82, .597], [86, .600], [99, .604]];
function rtTsC(o) { const T = RT_TSC; if (o <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (o <= T[i][0]) { const [a, x] = T[i - 1], [b, y] = T[i]; return x + (y - x) * (o - a) / (b - a); } return T[T.length - 1][1]; }
/* 같은 OVR에서 나이별 TS% 차이(위 RT_TSC 대비, 같은 표본·출전 가중): 19~21세 −.028 · 22~23 −.016 · 24~25 −.011 · 26~31 0 · 32세 이상 소폭 하락(−.008, 표본 적어 완만하게).
   젊은 선수는 같은 실력이라도 덜 효율적이고 해마다 좁혀진다 — 생성 신인이 주전이 된 뒤에도 TS가 낮게 남던 문제 */
const RT_TSA = [[20, -.028], [23, -.016], [25, -.011], [27, 0], [31, 0], [34, -.008]];
function rtTsA(a) { const T = RT_TSA; if (a <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (a <= T[i][0]) { const [x0, y0] = T[i - 1], [x1, y1] = T[i]; return y0 + (y1 - y0) * (a - x0) / (x1 - x0); } return T[T.length - 1][1]; }
function rtShift(p, d, age, flat) {   /* OVR 변화 d를 능력치에 나눠 싣는다. 성향·3점·TS·사용률도 같이 옮긴다 */
  if (!d) return; const g = rtGrp(p), W = RT_W[g].w, pr = rtProf(age, d > 0), old = p.at.slice();
  const f = RT_AT.map((k, i) => (flat ? 1 : pr[RT_GRPK[k]] * (.75 + .5 * hrand('rtp', p.id, G ? G.year : 0, i)))), den = RT_AT.reduce((a, k, i) => a + W[i] * f[i], 0) || 1;
  for (let i = 0; i < 30; i++) p.at[i] = Math.round(clamp(p.at[i] + d * f[i] / den, 20, 99) * 10) / 10;
  /* 기록 비율: 능력치→비율 곡선의 비로 옮김(본뜬 생성 선수도) */
  for (const k in RT_MAPA) { const i = RT_IX[RT_MAPA[k]], T = RT_MAP[k], r0 = rtLerp(T, old[i]), r1 = rtLerp(T, p.at[i]); if (r0 > 0) p.tn[RT_TX[k]] = +clamp(p.tn[RT_TX[k]] * r1 / r0, 0, k === 'three' ? .9 : 60).toFixed(4); }
  p.p3 = +clamp((p.p3 || .34) + (p.at[RT_IX.three] - old[RT_IX.three]) * .0018, .2, .47).toFixed(4);
  if (!flat) {   /* 효율·사용률: 생성 선수는 makeFiller 값이 이미 OVR에 맞으므로 본뜰 때는 건드리지 않는다 */
    const sc = a => (a[RT_IX.three] + a[RT_IX.mid] + a[RT_IX.ft] + a[RT_IX.close] + a[RT_IX.layup]) / 5;
    p.ts = +clamp((p.ts || .54) + rtTsC(p.ovr) - rtTsC(p.ovr - d), .42, .7).toFixed(4);   /* 효율은 실제 OVR-TS 단면 곡선(RT_TSC)을 따라 오르내린다 — 옛 슈팅 능력치 차 × 0.0015는 실제 기울기의 절반도 안 돼 성장한 선수·신인 출신 주전의 TS가 시즌마다 처졌다(리그 TS .583→.575, 5시즌) */
    if (p.usgVis) { const g = o => p.uo != null && (p.age || 27) < 27 ? Math.max(o, p.uo) : o; const u0 = p.usgVis; p.usgVis = +clamp(p.usgVis + .006 * (g(p.ovr) - g(p.ovr - d)), .1, .38).toFixed(4); if (p.usg) p.usg = Math.max(.05, p.usg + p.usgVis - u0); }   /* 시즌 중 바뀌면 이번 시즌 역할 사용률도 같은 만큼(다음 역할 배정까지 상한 유지) */   /* 사용률: OVR 1당 0.6%p(usgCeil과 같은 기울기). 드래프트 생성 유망주는 사용률이 이미 정점(uo) 기준이라 26세까지는 정점을 넘는 몫만 더한다 — 성장분을 두 번 얹어 젊은 주전 사용률이 실제보다 높아지고 리그 전체 사용률이 부풀던 문제 */
  }
}
function rtSync(p) {   /* OVR이 다른 곳(성장·부상·훈련)에서 바뀌었으면 능력치를 따라가게 한다 — 항상 OVR = 식 + 숨은 기여 */
  if (!p) return p; if (!p.at) { rtEnsure(p); if (p.ts && p.age != null && p.tsAge == null) p.tsAge = p.age; return p; }   /* 처음 만들 때 효율 나이 기준도 같이 적는다 — 예전에는 다음 호출(화면 그리기 등)에서야 적혀 같은 호출이 두 번째에 상태를 바꿨다(grade_test G5, 2026-12-19) */
  if (p.ts && p.age != null && p.tsAge !== p.age) { if (p.tsAge != null) p.ts = +clamp(p.ts + rtTsA(p.age) - rtTsA(p.tsAge), .42, .7).toFixed(4); p.tsAge = p.age; }   /* 나이 효율 곡선: 한 해가 지날 때만 그 차이를 더한다 */ if (p.rtv === p.ovr) return p;
  const g = rtGrp(p), d = p.ovr - (rtF(p.at, g) + (p.ir || 0)); if (Math.abs(d) > .01) rtShift(p, d, p.age || 27, false);
  p.ir = +(p.ovr - rtF(p.at, g)).toFixed(3); p.rtv = p.ovr; return p;
}
/* 클로저 특성(2026-12-12, 아키타입 SS-05에서 특성으로 옮김 — 룰_선수시스템 §97-A): 클러치 79+ · 사용률 26%+(usgVis 27.5%+) · 3점 또는 중거리 78+ · 볼핸들링 70+.
   실제 선수 기준 리그 십수 명(SGA·루카·커리·브런슨·미첼 등). 능력치가 바뀌면 따라 바뀐다 */
function isClo(p) { if (!p || !rtSync(p).at) return false; const a = p.at; return a[RT_IX.clutch] >= 79 && (p.usgVis || 0) >= .275 && Math.max(a[RT_IX.three], a[RT_IX.mid]) >= 78 && a[RT_IX.handle] >= 70; }
const rtA = (p, k) => (rtSync(p).at ? p.at[RT_IX[k]] : 60);
const rtT = (p, k, def) => { rtSync(p); return p.tn ? p.tn[RT_TX[k]] : def; };
/* 경기 박스용 선수 비율(실제 기록 단위): 리바운드%·어시스트%·스틸%·블록%·턴오버%·파울/100포제션·3점 시도 비중·자유투 비율·3점%·자유투% */
function rtBox(p) {
  rtSync(p); const t = p.tn, ft = p.at ? p.at[RT_IX.ft] : 68;
  if (!t) return { orb: 5, drb: 15, ast: 14, stl: 1.4, blk: 1.6, tov: 12, pf: 4, t3: .39, ftr: .25, p3: .35, pft: .78 };
  return { orb: t[9], drb: t[10], ast: t[5], stl: t[11], blk: t[12], tov: t[6], pf: t[13], t3: t[0], ftr: t[7], p3: p.p3 || .34, pft: rtLerp(RT_FTP, ft) };
}
/* 정규시즌 박스 출전 목표: 감독의 추정 OVR 순위 표(P.GMPG)에 실제 역할 출전(최근 시즌 가중 평균 MPG, B-Ref)을 섞는다.
   실제 역할 비중 0.6(첫 시즌) → 0.4 → 0.2 → 0(4번째 시즌부터): 실제 기록은 시간이 지나면 낡고, 게임 속 순위·성장이 역할을 정한다. 팀 합 240분 정규화는 boxFor가 한다.
   포제션 엔진(2026-12-12)은 이 출전 분으로 코트 위 5명을 배치하므로 결과에도 들어간다. strength()(AI·표시용 전력 지표)는 여전히 OVR 순위 출전 표를 쓴다. */
function rtMin(p, base) { const w = [.6, .4, .2][G ? G.year : 9] || 0; return w && p.rl && p.rl[0] > 0 ? (1 - w) * base + w * p.rl[0] : base; }
/* 선수 카드: 세부 능력치(공개 추정)·기록 성향. 숨은 실제 OVR이 새지 않게 능력치를 공개 추정 OVR(est) 기준으로 고르게 옮겨 보여 준다. */
const RT_GRPS = [['운동능력', ['spd', 'acc', 'vert', 'str', 'sta']], ['마무리', ['close', 'layup', 'dunk', 'sdunk']], ['슈팅', ['three', 'mid', 'ft']], ['플레이메이킹', ['pass', 'handle', 'spdball', 'offball', 'hook', 'postc']], ['수비', ['perim', 'lat', 'diq', 'intd', 'blk', 'stl']], ['리바운드·허슬', ['oreb', 'dreb', 'hus']], ['농구 IQ', ['biq', 'siq', 'clutch']]];
/* 관측 능력치(원 단위): 숨은 OVR과 공개 추정의 차이를 가중치 비례로 옮긴 값 — OVR 식과 맞물리는 내부 눈금 */
function rtObsRaw(p, c) { rtSync(p); if (!p.at) return null; const W = RT_W[rtGrp(p)].w, sw = W.reduce((a, b) => a + b, 0) || 1, sh = ((c != null ? c : p.est != null ? p.est : p.ovr) - p.ovr) / sw; return p.at.map(v => v + sh); }   /* c: 중심값(기본 공개 추정, 화면은 game.js obsV) */
function rtObs(p) { const A = rtObsRaw(p); return A && A.map(v => clamp(Math.round(v), 20, 99)); }
/* 화면 능력치 눈금 25~99: 원 능력치는 리그 백분위를 능력치마다 다른 [하한, 상한]으로 편 값(build-ratings.py MAP, 표본이 적으면 가운데로 축소)이라
   능력치마다 폭이 다르다. 시즌 1 로스터의 기록 보유 선수 459명에서 능력치별 최저·최고(RT_LH)를 25·99로 놓고 선형으로 편다
   (같은 순위가 능력치끼리 비슷한 화면 값이 됨). 성장으로 범위를 넘으면 25·99에서 멈춘다. 포지션 상한(가드 골밑 수비 등)은 그대로 따라온다. */
const RT_LH = { three: [34, 90], mid: [39, 89], ft: [44, 93], close: [39, 87], layup: [43, 91], dunk: [29, 90], sdunk: [29, 87], hook: [29, 84], postc: [32, 86], pass: [42, 93], handle: [44, 91], spdball: [40, 90], offball: [44, 88], perim: [37, 90], lat: [39, 89], diq: [41, 91], intd: [31, 90], blk: [27, 91], stl: [35, 91], spd: [49, 91], acc: [49, 91], vert: [43, 91], str: [45, 91], sta: [60, 93], hus: [44, 89], biq: [45, 94], siq: [44, 91], clutch: [54, 86], oreb: [25, 89], dreb: [31, 93] };
const rt2k = (k, v) => { const [lo, hi] = RT_LH[k]; return clamp(Math.round(25 + (v - lo) / (hi - lo) * 74), 25, 99); };
/* 세부 능력치 화면 불확실성(화면 눈금 1 표준편차): 1 + 2 × OVR 추정 폭. 오래 뛴 다른 팀 선수 ±2.6 · 우리 베테랑 ±1.8 · 신인·유망주 ±6~8 */
const rtSdShown = p => 1 + 2 * (typeof obsSd === 'function' ? obsSd(p) : 1);
if (typeof module !== 'undefined') module.exports = { RT_AT, rtEnsure, rtSync, rtBox, rtF };
