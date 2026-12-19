'use strict';
/* 생년월일·신체(키·몸무게·윙스팬) — 2026-12-19
   - 나이 규칙: 엔진의 p.age는 NBA '시즌 나이' = 그 시즌 2월 1일 기준 나이(Basketball-Reference 표기와 같음, 실제 로스터 530명 생년월일과 모두 일치).
     오프시즌 성장(engine.js grow)에서 해마다 +1, 같은 오프시즌에 G.year +1이라 p.age − G.year는 선수마다 변하지 않는다.
     그래서 생년월일(p.bd)은 언제 처음 붙여도 같은 날짜가 나온다: 출생 = (2027 + G.year − p.age − 1)년 2월 2일 ~ (2027 + G.year − p.age)년 2월 1일 사이.
   - 실제 선수: 로스터·FA·2027 후보는 원자료 생년월일(data/source/bio_2026-12-19.json). 생성 선수·자료 없는 선수: 위 구간 안에서 선수 id 해시로 하루를 고른다(추정 표시, 주 난수열 미사용).
   - 드래프트 자격(CBA Art. X): 드래프트가 열리는 해 12월 31일까지 만 19세 → 시즌 나이 18세 후보는 (드래프트 해 − 19)년 12월 31일 이전 출생으로 고른다.
   - 화면 나이: 게임 날짜 기준 만 나이(생일이 지나면 바로 바뀜). 엔진 계산(성장·계약·자격)은 지금처럼 시즌 나이를 쓴다 — 결과는 바뀌지 않는다.
   - 체격은 OVR·잠재·아키타입·성장에 쓰지 않는다(사용자 규칙 2026-12-19): 경기 엔진 매치업(engine.js pxBody)·컴바인 점수·화면에만.
   - 신체: 실제 선수 키·몸무게는 B-Ref 등록값, 윙스팬은 NBA 드래프트 컴바인 실측(cmb) > 다른 실측(meas: 훅 서밋·USA 농구 캠프 등) > 보도치(rep) > 추정(est).
     추정 윙스팬 = 등록 키 + 포지션별 평균 차 + 표준편차 × 해시 정규값. 평균·표준편차는 컴바인 실측이 있는 실제 로스터 353명(2026-12-19)에서 잰 값.
     생성 선수·드래프트 후보: 아키타입별 실제 분포로 만든 컴바인 신체(combine.js cmbBody, 맨발)를 쓰고 등록 키 = 맨발 + 1.5cm(실제 로스터 컴바인 맨발 키 − B-Ref 등록 키 평균 −1.5). */
const BIO_WS = { PG: [8.5, 5.5], SG: [9.0, 5.6], SF: [9.4, 5.6], PF: [11.3, 4.9], C: [12.0, 5.6] };   // (윙스팬 − 등록 키) 평균·표준편차 cm, 컴바인 실측 로스터 353명
const BIO_WS_KO = { cmb: '컴바인 실측', meas: '실측', rep: '보도치', est: '추정' };
const bioMd = (y, m) => [31, (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
function bioAdd(y, m, d, n) { while (n > 0) { const L = bioMd(y, m) - d; if (n <= L) { d += n; n = 0; } else { n -= L + 1; d = 1; m++; if (m > 12) { m = 1; y++; } } } return [y, m, d]; }
const bioIso = ([y, m, d]) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
function bioAgeOn(bd, y, m, d) { const [Y, M, D] = bd.split('-').map(Number); return y - Y - ((m < M || (m === M && d < D)) ? 1 : 0); }
const bioSeasonY = () => 2027 + ((G && G.year) || 0);
/* 생년월일(없으면 만들어 붙인다). 반환 'YYYY-MM-DD' */
function bdOf(p) {   /* 저장하지 않는다(상태 불변 — 세이브 왕복 지문 그대로). 같은 선수는 언제 불러도 같은 날짜 */
  if (!p) return null; if (p.bd) return p.bd;
  const rb = p.real && (p.real.bd || bioBorn(p.real.born)) || p.pros && p.pros.bd;
  if (rb && typeof p.age === 'number' && bioAgeOn(rb, bioSeasonY(), 2, 1) === p.age) return rb;
  if (typeof p.age !== 'number') return null;
  const S = bioSeasonY(), y0 = S - p.age - 1, dy = p.draftYear != null && !p.real ? 2027 + p.draftYear : null;
  const yl = bioMd(y0, 2) === 29 ? 366 : 365; let span = yl;   /* (y0)년 2월 2일 ~ (y0+1)년 2월 1일 */
  if (dy != null && p.age + (dy - S) <= 18) span = yl - 32;   /* 드래프트 자격: 드래프트 해 기준 시즌 나이 18세는 (y0)년 12월 31일까지 출생 */
  return bioIso(bioAdd(y0, 2, 2, Math.floor(hrand('bd', p.id) * span)));
}
/* 추정 날짜인지: 0 실제 · 1 생성(나이에 맞춘 날짜) · 2 원자료와 게임 나이가 어긋나 맞춘 날짜(옛 세이브 등) */
function bdEst(p) { if (p.bd) return 0; const rb = p.real && (p.real.bd || bioBorn(p.real.born)) || p.pros && p.pros.bd; if (!rb) return 1; return bioAgeOn(rb, bioSeasonY(), 2, 1) === p.age ? 0 : 2; }
/* 지금 게임 날짜 기준 만 나이 */
function ageNow(p) { const b = bdOf(p); if (!b) return p.age; const [y, m, d] = typeof dateParts === 'function' && G ? dateParts() : [bioSeasonY() - 1, 10, 20]; return bioAgeOn(b, y, m, d); }
const bdKo = b => b ? `${b.slice(0, 4)}.${b.slice(5, 7)}.${b.slice(8, 10)}` : '-';
/* 신체: { ht 등록 키 cm, wt kg, ws 윙스팬 cm, wsS 출처, reach } */
function bodyOf(p) {
  if (!p) return null; const r = p.real;
  if (r && r.ht) {
    const pos = posP(p), k = BIO_WS[pos] || BIO_WS.SF;
    const ws = r.ws || +(r.ht + k[0] + k[1] * nrmH('bws', p.name || p.id)).toFixed(1);
    const a = p.bAdj || BIO_A0; return { ht: Math.round(r.ht + a.ht), wt: r.wt ? Math.round(r.wt + a.wt) : null, ws: +(ws + a.ws).toFixed(1), wsS: r.ws ? r.wsS : 'est', wsY: r.wsY || null, grew: a.ht };
  }
  const B = typeof cmbBody === 'function' ? cmbBody(p) : null; if (!B) return null; const a = p.bAdj || BIO_A0;
  return { ht: Math.round(B.ht + 1.5 + a.ht), wt: Math.round(B.wt + a.wt), ws: +(B.ws + a.ws).toFixed(1), wsS: p.pros && p.pros.ws ? p.pros.wsS : 'est', reach: +(B.reach + a.ht * 1.3).toFixed(1), mut: B.mut || null, brk: B.brk || null, grew: a.ht };
}
const BIO_A0 = { ht: 0, ws: 0, wt: 0 };
/* ═══ 체격 변화(2026-12-19, 사용자 승인 4종) — 모두 OVR·잠재·아키타입에는 닿지 않는다. 주 난수열 미사용(해시) ═══
   1) 늦은 키 성장: NBA 컴바인에 두 해 이상 나온 선수 61쌍(2001~2026)의 맨발 키 해마다 변화 = 평균 +0.4cm, +1.27cm 이상 13%·+2.54cm 이상 5%(측정 오차로 보이는 줄어듦 2%).
      → 나이별 해마다 확률(18세 이하 .20 · 19세 .12 · 20세 .09 · 21세 .05 · 22세 .02, 19세 이하 성장의 6%는 4~8cm 급성장 — 앤서니 데이비스형), 크기 1.3cm + 지수분포(평균 1.2cm, 4cm 상한).
      윙스팬은 같은 만큼(컴바인 쌍 해마다 +0.3cm), 몸무게 cm당 +1.3kg. 대학 후보는 컴바인 전 한 번(대학 시즌), 젊은 NBA 선수·FA·투웨이는 오프시즌마다. 누적 5cm 이상 + 다음 포지션 평균 길이를 넘으면 경기 매치업 포지션만 한 칸 위(카드·엔진, 아키타입 그대로).
   3) 비시즌 몸 관리: 해마다 로테이션 선수의 6%(설계 추정 — 오프시즌 '몸을 바꿨다' 보도 빈도 수준): 감량 4~9kg(그 시즌 림 마무리 로짓 +.05), 근육 증가 3~7kg(몸무게가 포스트 효과로 반영),
      체중 증가 4~9kg(림 마무리 −.06). 23세 이하는 근육 증가, 30세 이상은 감량이 더 잦다. 몸무게 변화는 남고, 운동능력 효과는 그 시즌만.
   4) 무거운 선수 하체 부상: BMI 26 초과 1당 부상 확률 +2%(최대 +10%), BMI 27 초과면 다치는 부위가 하체(무릎·발목·고관절·발·종아리)일 비중 ×1.1.
      근거가 엇갈려(체중·BMI와 하체 부상 관계를 본 연구들의 결론이 일정하지 않음) 아주 작게만 넣은 설계 추정. */
const BIO_GR = a => a <= 18 ? .20 : a === 19 ? .12 : a === 20 ? .09 : a === 21 ? .05 : a === 22 ? .02 : 0;
const BIO_PN = ['PG', 'SG', 'SF', 'PF', 'C'], BIO_PL = { PG: 193.6, SG: 199.7, SF: 205.9, PF: 209.1, C: 216.3 };
function bioGrow(p, key) {   /* 한 해 키 성장 판정. 반환 cm(0 = 없음) */
  const a = p.age, pr = BIO_GR(a); if (!pr || hrand('bgr', key, p.id) >= pr) return 0;
  const u = hrand('bgr2', key, p.id), d = a <= 19 && hrand('bgr3', key, p.id) < .06 ? 4 + 4 * u : Math.min(4, 1.3 - 1.2 * Math.log(1 - u * .95));
  const A = p.bAdj = p.bAdj || { ht: 0, ws: 0, wt: 0 }; A.ht = +(A.ht + d).toFixed(1); A.ws = +(A.ws + d).toFixed(1); A.wt = +(A.wt + d * 1.3).toFixed(1);
  const B = bodyOf(p), cur = p.bPos || posP(p), i = BIO_PN.indexOf(cur);
  if (B && A.ht >= 5 && i >= 0 && i < 4 && (B.ht + B.ws) / 2 > BIO_PL[BIO_PN[i + 1]]) p.bPos = BIO_PN[i + 1];
  return d;
}
function bioGrowPros(p, y) { if (p.real || p.bgY === y) return; p.bgY = y; const d = bioGrow(p, 'pros' + y); if (d >= 2.5 && G.scout && G.scout.indexOf(p) >= 0 && G.scout.indexOf(p) < 40) say(`📰 [스카우팅] ${p.name}, 대학 시즌 동안 키가 약 ${d.toFixed(1)}cm 더 컸다는 소식${p.bPos ? ` — ${p.bPos}로도 뛸 체격` : ''}`, 'news'); }
/* 컴바인 측정값 = 기본 신체 + 누적 성장 */
function bioMeasured(p) { const B = cmbBody(p), a = p.bAdj || BIO_A0; return a.ht || a.wt ? Object.assign({}, B, { ht: +(B.ht + a.ht).toFixed(1), ws: +(B.ws + a.ws).toFixed(1), wt: +(B.wt + a.wt).toFixed(1), reach: +(B.reach + a.ht * 1.3).toFixed(1) }) : B; }
const BIO_CHG_KO = { cut: '체중을 줄이고 몸을 가볍게 만들었다', bulk: '근육을 붙여 몸싸움을 키웠다', gain: '체중이 불어난 채 캠프에 합류했다' };
/* 오프시즌(offseasonRest 끝, G.year +1 직전): 젊은 선수 키 성장 + 몸 관리 소식. 효과는 다음 시즌(G.year + 1) */
function bioOffseason() {
  if (!G) return; const Y = G.year, all = []; for (const t in G.teams) all.push(...G.teams[t]); for (const t in G.tw || {}) all.push(...G.tw[t]); all.push(...(G.fa || []));
  for (const p of all) {
    const d = bioGrow(p, 'off' + Y), mine = p.team != null && p.team === G.user;
    if (d >= 2 && (mine || p.est >= 74)) say(`[신체] ${p.name}, 비시즌에 키가 약 ${d.toFixed(1)}cm 더 컸다${p.bPos && p.bPos !== posP(p) ? ` — 경기에서는 ${p.bPos} 자리도 맡을 체격` : ''}`, 'news');
    if (!(p.lastMpg >= 12 || p.mpg >= 12) || hrand('bch', Y, p.id) >= .06) continue;
    const u = hrand('bch2', Y, p.id), a = p.age, wc = a <= 23 ? [.25, .6] : a >= 30 ? [.6, .8] : [.45, .8], k = u < wc[0] ? 'cut' : u < wc[1] ? 'bulk' : 'gain', m = hrand('bch3', Y, p.id);
    const dk = k === 'cut' ? -(4 + 5 * m) : k === 'bulk' ? 3 + 4 * m : 4 + 5 * m, A = p.bAdj = p.bAdj || { ht: 0, ws: 0, wt: 0 }; A.wt = +(A.wt + dk).toFixed(1);
    p.bChg = { y: Y + 1, k, kg: +dk.toFixed(1), ath: k === 'cut' ? .05 : k === 'gain' ? -.06 : 0 };
    if (mine || p.est >= 74) say(`[신체] ${p.name}, ${BIO_CHG_KO[k]}(${dk > 0 ? '+' : ''}${dk.toFixed(1)}kg)`, 'news');
  }
}
const bioAth = p => p.bChg && G && p.bChg.y === G.year ? p.bChg.ath : 0;   /* 그 시즌 운동능력(림 마무리 로짓) */
function bioBMI(p) { const B = bodyOf(p); return B && B.wt && B.ht ? B.wt / Math.pow(B.ht / 100, 2) : 24; }
const bioInjMul = p => (1 + clamp(.02 * (bioBMI(p) - 26), 0, .10)) * (p.durM || 1);   /* durM: 실제 선수 내구성(최근 4시즌 결장 비율, 평균 쪽 50% 회귀 — data/tools/build_ratings2.py). 생성 선수는 1 */
const BIO_LOWER = new Set([0, 1, 2, 3, 6]);   /* INJ_PART 무릎·발목·고관절·발·종아리 */
/* 선수 카드 한 줄: 생년월일(나이) · 키 · 몸무게 · 윙스팬 */
function bioLine(p) {
  const b = bdOf(p), B = bodyOf(p); if (!b && !B) return '';
  const est = bdEst(p) ? ' <span class="dim small">(추정)</span>' : '';
  const ws = B ? `${B.ws.toFixed(1)}cm <span class="dim small">(${B.ws - B.ht >= 0 ? '+' : ''}${(B.ws - B.ht).toFixed(1)} · ${BIO_WS_KO[B.wsS] || B.wsS}${B.wsY ? ' ' + B.wsY : ''})</span>` : '-';
  const tag = p.body && (p.body.mut || p.body.brk) && typeof CMB_MUT_KO !== 'undefined' ? `<div class="small gold mt-4">스카우트 메모: ${p.body.mut ? CMB_MUT_KO[p.body.mut] : CMB_BRK_KO[p.body.brk]}</div>` : '';
  const ch = (B && B.grew >= 1 ? `<div class="small mt-4">키 변화: 처음보다 +${B.grew.toFixed(1)}cm${p.bPos && p.bPos !== posP(p) ? ` · 경기 포지션 ${p.bPos}` : ''}</div>` : '') + (p.bChg && G && p.bChg.y === G.year ? `<div class="small mt-4">이번 시즌 몸 관리: ${BIO_CHG_KO[p.bChg.k]}(${p.bChg.kg > 0 ? '+' : ''}${p.bChg.kg}kg)</div>` : '');
  return tag + ch + `<div class="kv small mt-8"><span>생년월일</span><b>${bdKo(b)} (만 ${ageNow(p)}세)${est}</b><span>키 · 몸무게</span><b>${B ? B.ht + 'cm' : '-'} · ${B && B.wt ? B.wt + 'kg' : '-'}</b><span>윙스팬</span><b>${ws}</b></div>`;
}
/* ═══ 역할·체격 가치 프리미엄(2026-12-19, 사용자: "신체조건은 오버롤에만 영향이 없는 거지 선수 가치 매기는 데에는 플러스 요소") ═══
   OVR·추정·잠재·아키타입은 그대로, 트레이드 가치(tradeValue)·FA 시장가(marketOffer)·AI 평가(aiVal)·AI 드래프트 보드에만 'OVR 환산 점수'로 더한다.
   크기 = 실제 2026-27 베테랑 계약 184명(24~32세, 연봉 $3M+)의 연봉을 엔진 시장가 함수로 거꾸로 푼 'OVR' − 기록 추정 OVR(est) 잔차, 아키타입군 평균(기타 군 +1.14 대비), n/(n+20) 수축:
     3&D 윙(37명) +0.79 → +0.5 · 수비형 빅윙(11명) +0.72 → +0.3 · 스트레치 빅(8명) +1.71 → +0.5 · 림 프로텍터(29명) −1.51 → −0.9(기록 추정이 이미 빅맨 박스 기록을 후하게 쳐서 시장은 그만큼 덜 낸다).
     24세 미만은 표본 밖이라 20세 이하 ×0.5 → 24세 ×1 로 늘린다.
     윙 길이: 3&D·빅윙 40명에서 길이((키+윙스팬)/2) 10cm당 잔차 +2.26 → +1.5(수축), ±2 한도. 가드·빅은 길이와 잔차 관계가 0에 가까워(전체 −0.37) 넣지 않는다.
   팀마다(AI 평가·드래프트): 우승 도전 팀은 24세 이상 역할 선수 프리미엄 ×1.3, 리빌딩 팀은 24세 이하 긴 윙의 길이 몫 ×1.3, 주전 10명 안에 같은 군이 3명 이상이면 ×0.5. */
const VP_CLS = { '3D': ['AS-01', 'RP-01', 'RP-06', 'AS-16', 'AS-12', 'RP-11'], BIGW: ['AS-10', 'AS-05', 'RP-04', 'SS-15', 'AS-04'], RIM: ['AS-09', 'RP-10', 'AS-19', 'SS-11', 'AS-13'], STR: ['AS-03', 'RP-12'] };
let VP_ON = true;   /* 되돌리기 스위치(전후 비교·테스트용): false 면 프리미엄 0 */
const VP_ADD = { '3D': .5, BIGW: .3, STR: .5, RIM: -.9 }, VP_LEN = .15;   /* VP_LEN: 길이 1cm당 */
const vpCls = a => { for (const k in VP_CLS) if (VP_CLS[k].includes(a)) return k; return null; };
function valPremParts(p) {
  const c = vpCls(p.arch), base = c ? VP_ADD[c] : 0; let len = 0;
  if (c === '3D' || c === 'BIGW') { const B = bodyOf(p), n = { PG: 1, SG: 2, SF: 3, PF: 4, C: 5 }[posP(p)] || 3; if (B) len = clamp(((B.ht + B.ws) / 2 - (typeof PX_POS_L !== 'undefined' ? PX_POS_L[n] : 205.9)) * VP_LEN, -2, 2); }
  const k = p.draftYear === G.year && !(p.ss && p.ss.g) ? 0 : p.age >= 24 ? 1 : clamp(.5 + ((p.age || 20) - 20) * .125, .5, 1);   /* 올해 막 지명된 신인은 지명 순번 가치 그대로(드래프트 보드에서 이미 체격을 반영) */   /* 계약 표본이 24~32세라 그보다 어린 선수·유망주는 절반(20세 이하)에서 24세까지 늘린다 */
  return { c, base: base * k, len: len * k };
}
const valPrem = p => { if (!VP_ON || !p || !p.arch) return 0; const v = valPremParts(p); return v.base + v.len; };
function valPremTeam(t, p) {
  if (!VP_ON) return 0; if (!p || !p.arch || t == null) return valPrem(p); const v = valPremParts(p); if (!v.c) return 0; const m = typeof teamMode === 'function' ? teamMode(t) : null;
  let b = v.base, l = v.len; if (m === 'contend' && p.age >= 24 && b > 0) b *= 1.3; if (m === 'rebuild' && p.age <= 24 && l > 0) l *= 1.3;
  const R = (G.teams[t] || []).filter(q => q !== p).sort((a, b2) => b2.est - a.est).slice(0, 10); if (R.filter(q => vpCls(q.arch) === v.c).length >= 3) { b *= .5; l *= .5; }
  return b + l;
}
/* 실제 선수 시즌별 정규시즌 기록·수상(realhist.js, 화면 전용 — 능력치·경기 결과에 쓰지 않는다) */
const RH_AW = [['ring', '우승'], ['fmvp', '파이널 MVP'], ['mvp', 'MVP'], ['dpoy', '올해의 수비수'], ['roy', '신인왕'], ['smoy', '식스맨'], ['mip', '기량발전상'], ['clutch', '클러치 선수'], ['scor', '득점왕'], ['as', '올스타']];
const rhSeason = y => `${y - 1}-${String(y).slice(2)}`;
function realHistCard(p) {
  const id = p && p.real && p.real.bbr, H = id && typeof REALHIST !== 'undefined' ? REALHIST[id] : null; if (!H) return '';
  const A = H.a || {}, pc = v => v == null ? '-' : (v * 100).toFixed(1), n1 = v => v == null ? '-' : v.toFixed(1);
  const aw = RH_AW.filter(([k]) => A[k]).map(([k, t]) => `<span class="pill">${t} ${A[k].length}회 <span class="dim">${A[k].map(rhSeason).join(', ')}</span></span>`)
    .concat([['nba', 'All-NBA'], ['def', 'All-Defense'], ['rook', 'All-Rookie']].filter(([k]) => A[k]).map(([k, t]) => `<span class="pill">${t} ${A[k].map(([y, n]) => `${rhSeason(y)} ${n === '1st' ? '1st' : n === '2nd' ? '2nd' : '3rd'}`).join(', ')}</span>`)).join(' ');
  const rows = H.s.slice().reverse().map(r => `<tr><td>${rhSeason(r[0])}</td><td>${r[1]}</td><td class="r">${r[2]}</td><td class="r">${n1(r[4])}</td><td class="r">${n1(r[5])}</td><td class="r">${n1(r[6])}</td><td class="r">${n1(r[7])}</td><td class="r">${n1(r[8])}</td><td class="r">${n1(r[9])}</td><td class="r">${pc(r[10])}</td><td class="r">${pc(r[11])}</td><td class="r">${pc(r[12])}</td><td class="r">${pc(r[13])}</td></tr>`).join('');
  return `<div class="card mt-10"><h3>실제 NBA 경력 <span class="r small dim">Basketball-Reference 기반 · 2026-12-01 기준</span></h3>${aw ? `<div class="small">${aw}</div>` : ''}
  <div class="tblwrap mt-8"><table class="small"><tr><th>시즌</th><th>팀</th><th class="r">경기</th><th class="r">분</th><th class="r">득점</th><th class="r">리바</th><th class="r">어시</th><th class="r">스틸</th><th class="r">블록</th><th class="r">FG%</th><th class="r">3P%</th><th class="r">FT%</th><th class="r">TS%</th></tr>${rows}</table></div>
  <div class="small dim mt-4">정규시즌 기록입니다. 플레이오프 시즌 기록은 원자료에 없어 넣지 못했고, 2025-26 시즌 수상·2026 파이널은 아직 반영되지 않았습니다(올스타·득점왕은 반영).</div></div>`;
}
/* 옛 세이브·새 리그: 모든 선수에 생년월일을 붙인다(불러오기·시작 때 한 번) */
const BIO_MO = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 };
const bioBorn = s => { const m = /^(\w+) (\d+), (\d{4})$/.exec(s || ''); return m && BIO_MO[m[1]] ? bioIso([+m[3], BIO_MO[m[1]], +m[2]]) : null; };   /* B-Ref 'January 28, 1998' */
let BIO_IX = null;
function bioIx() { if (BIO_IX) return BIO_IX; BIO_IX = new Map(); if (typeof REALDATA === 'undefined') return BIO_IX;
  for (const ab in REALDATA.teams) for (const d of REALDATA.teams[ab].players) BIO_IX.set(d.n, d); for (const d of REALDATA.fa) BIO_IX.set(d.n, d); return BIO_IX; }
function bioFill() {
  if (!G) return; const all = [];
  for (const t in G.teams) all.push(...G.teams[t]); for (const t in G.tw || {}) all.push(...G.tw[t]);
  all.push(...(G.fa || []), ...(G.scout || []), ...((G.draft && G.draft.cls) || []));
  for (const p of all) {
    if (p.real && p.sk === undefined) { const d = bioIx().get(p.name); if (d && d.sk) p.sk = Object.fromEntries(Object.entries(d.sk).map(([c, v]) => [c, v.slice(0, 2)])); if (d && d.dur && p.durM == null) p.durM = d.dur; }   /* 옛 세이브: 실제 기록 특기 */
    if (p.real && !p.real.bd) {   /* 옛 세이브(2026-12-19 전): 원자료에서 생년월일·윙스팬을 채운다 */
      const d = bioIx().get(p.name), b = d && d.bd || bioBorn(p.real.born);
      if (d) { if (!p.real.ht && d.ht) { p.real.ht = d.ht; p.real.wt = d.wt; } if (d.ws && !p.real.ws) { p.real.ws = d.ws; p.real.wsS = d.wsS; p.real.wsY = d.wsY || null; } }
      if (b) { p.real.bd = b; const a = bioAgeOn(b, bioSeasonY(), 2, 1); if (Math.abs(a - p.age) === 1 && d && d.ty === 'fa') p.age = a; }   /* 옛 FA 원자료 나이는 한 시즌 전 값이었다 */
    }
    bdOf(p);
  }
}
if (typeof module !== 'undefined') module.exports = { bdOf, bdEst, ageNow, bodyOf, bioLine, bioFill, bioAgeOn, bioOffseason, bioInjMul };
