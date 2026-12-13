/* growev.js — 성장 이벤트: 브레이크아웃 · 소포모어 슬럼프 · 3년차 도약 · 멘토링
   기준: 룰/룰_선수시스템.txt §55 [성장 시스템] (브레이크아웃 시즌·소포모어 슬럼프·3년차 도약·멘토링 시스템).
   ─ 판정 시점: 오프시즌 성장(engine.js grow) 안에서 한 번. 다음 시즌 OVR에 반영된다(§55 "시즌 시작 전 주사위").
   ─ 난수: 주 난수(RNG.s)를 쓰지 않고 해시(hrand)만 쓴다 — 이벤트가 없으면 기존 결과와 같은 흐름.
   ─ 숨은 값: 실제 OVR·잠재(peak)·성실성·멘탈·리더십 점수는 판정에만 쓰고 화면에는 말로만(코치진 평가·소식).
   ─ 잠재(PEAK)는 드래프트 v3 모델이 정한 한도라 이벤트 상승폭은 '잠재까지 남은 폭 +1'을 넘지 않는다
     (이벤트는 도달 시기를 앞당기는 사건 — 장기 스타 분포를 흔들지 않도록, 설계 추정).
   ─ 문서 값과 다른 곳(설계 추정): 성실성 등급 경계(S .85 · A .70 · B+ .60 · C .30), 멘탈 65 이하 = 침착성(security) .35 미만,
     출전 증가 예상 = 이번 시즌 평균 출전 +4분 이상 또는 같은 포지션군 선배(더 높은 평가·33세+)가 있는 경우,
     캠프 Outstanding = 프리시즌 경기력이 평가보다 3 이상 높음, 멘토 효과 +3/+2/+1(능력치 단위)을 OVR로 약 40% 환산(+1.2/+0.8/+0.4),
     슬럼프 극복 부스트(+3~4 능력치)를 OVR +1로 환산, 슬럼프 극복 판정은 시즌 중반 대신 시즌 종료 뒤. */
const GEV_BO_P = { 3: .25, 4: .45, 5: .70 };
const GEV_KO = { bo: '브레이크아웃', sl: '소포모어 슬럼프', slo: '슬럼프 극복', sls: '슬럼프 여파', y3: '3년차 도약', mt: '멘토링', mte: '멘토링 종료', cb: '잠재력 돌파', lb: '늦게 꽃피기', r3: '3점슛 장착', pu: '잠재력 재평가', pd: '성장 정체 우려', rc: '역할 확대', cl: '급격한 하락세' };
const MT_TIER = { L: { ko: '레전드 멘토', rb: 1.2, guard: .75 }, S: { ko: '스타 멘토', rb: .8, guard: .5 }, V: { ko: '베테랑 멘토', rb: .4, guard: 0 } };
const MT_MAX_SEASONS = 3, MT_PER_MENTOR = 2;
/* 슬럼프 조건 '루키 시즌 성장 +5 이상'(§55)은 문서 성장표(SS +3~6) 눈금 기준. 이 게임의 측정 루키 성장은 그보다 낮아(+5는 시즌당 0.03건) 상위 구간에 해당하는 +3.5로 환산(설계 추정) */
const SL_MIN = 3.5;
const CL_P = [.02, .03, .04, .05, .06];
const LB_P = .003, LB_P_S = .006, R3_P = .06, R3_SHARE = .2;   /* 늦게 꽃피기(성실성 B+ / S) · 3점 장착(3점 시도 비중 20% 미만 윙·빅맨) 한 해 확률 — 설계 추정 */
const gevWe = p => hrand('trait', p.id, 'work');
const gevMental = p => typeof chTraits === 'function' ? chTraits(p).security : hrand('trait', p.id, 'sec');
const gevLead = p => typeof chTraits === 'function' ? chTraits(p).lead : hrand('trait', p.id, 'lead');
const gevExp = p => p.draftYear == null || p.draftYear <= -9 ? null : G.year - 1 - p.draftYear;   // 0 = 방금 루키 시즌을 마침
/* 포지션군: scouting.js posGrp (G 가드 · W 윙 · B 빅맨) */
const GRP_KO = { G: '가드', W: '윙', B: '빅맨' };
function gevLog(p, k, x) { (p.gev = p.gev || []).push(Object.assign({ y: G.year, k }, x || {})); if (p.gev.length > 12) p.gev.shift(); }
function gevHas(p, k, y) { return (p.gev || []).some(e => e.k === k && (y == null || e.y === y)); }

/* ── 멘토링 원장 ── */
function ensureMent() { if (!G.ment) G.ment = { pairs: [] }; return G.ment; }
const careerYrs = p => typeof yosOf === 'function' ? yosOf(p) + 1 : Math.max(0, p.age - 20);
function mtTier(m) {   // 멘토 등급(§55): 레전드 OVR 91+·리더십 S / 스타 84+·A / 베테랑 8시즌+·B — OVR은 공개 평가(est)로 판정
  const L = gevLead(m);
  if (m.est >= 91 && L >= .85) return 'L'; if (m.est >= 84 && L >= .7) return 'S'; if (careerYrs(m) >= 8 && L >= .5) return 'V'; return null;
}
function mtOk(m, p) {   // 같은 팀·같은 포지션군·나이 7세+·평가 10+ 차이
  return m && p && m !== p && m.team === p.team && typeof m.team === 'number' && posGrp(m) === posGrp(p) && m.age - p.age >= 7 && m.est - p.est >= 10 && !!mtTier(m);
}
const mtPairs = () => (G && G.ment ? G.ment.pairs : []);   // 읽기 전용(화면에서 원장을 만들지 않는다)
function mtPairOf(p) { return mtPairs().find(x => x.p === p.id); }
function mtValid(x) { const m = findPlayer(x.m), p = findPlayer(x.p); return m && p && m.team === x.t && p.team === x.t && x.n < MT_MAX_SEASONS ? { m, p } : null; }
function mtCands(p) { if (!p || typeof p.team !== 'number' || p.age > 24) return []; const used = {}; for (const x of mtPairs()) if (x.p !== p.id) used[x.m] = (used[x.m] || 0) + 1;
  return G.teams[p.team].filter(m => mtOk(m, p) && (used[m.id] || 0) < MT_PER_MENTOR).sort((a, b) => 'LSV'.indexOf(mtTier(a)) - 'LSV'.indexOf(mtTier(b)) || b.est - a.est); }
function mtSet(mid, pid) {
  const p = findPlayer(pid), m = findPlayer(mid), u = typeof me === 'function' ? me() : G.user;
  if (!p || !m || p.team !== u) return { ok: false, msg: '우리 선수만 지정할 수 있습니다.' };
  if (!mtCands(p).includes(m)) return { ok: false, msg: '멘토 조건이 맞지 않습니다(같은 포지션군·7세 이상·평가 10 이상 차이·리더십 있는 선배, 멘토 한 명당 2명까지).' };
  const M = ensureMent(); M.pairs = M.pairs.filter(x => x.p !== p.id); M.pairs.push({ m: m.id, p: p.id, t: u, y0: G.year, n: 0, tier: mtTier(m) });
  return { ok: true, msg: `${m.name} → ${p.name} 멘토 지정 (${MT_TIER[mtTier(m)].ko}) — 다음 오프시즌 성장부터 반영, 최대 ${MT_MAX_SEASONS}시즌` };
}
function mtDel(pid) { const M = ensureMent(), n = M.pairs.length; M.pairs = M.pairs.filter(x => x.p !== +pid); return { ok: n !== M.pairs.length, msg: '멘토링을 해제했습니다.' }; }
/* 오프시즌 정리(offseasonRest 성장 전): 깨진 짝 정리(트레이드·방출·은퇴), AI 구단 자동 지정(구단당 최대 2쌍, 해시 결정) */
function gevOffseason() {
  const M = ensureMent(), u = G.user;
  M.pairs = M.pairs.filter(x => { if (mtValid(x)) return true; const p = findPlayer(x.p), m = findPlayer(x.m);
    if (x.t === u && p && m && x.n < MT_MAX_SEASONS && typeof addMsg === 'function') addMsg({ from: '코치진', title: `멘토링 종료: ${m.name} → ${p.name}`, body: '두 선수가 더 이상 같은 팀이 아니어서 멘토링이 끝났습니다.' }); return false; });
  for (const x of M.pairs) x.tier = mtTier(findPlayer(x.m)) || x.tier;   // 멘토 평가가 바뀌면 등급도 따라간다(조건 미달이면 직전 등급 유지)
  for (let t = 0; t < 30; t++) { if (t === u || !G.teams[t]) continue; let have = M.pairs.filter(x => x.t === t).length;
    const young = G.teams[t].filter(p => p.age <= 23 && !mtPairOf(p)).sort((a, b) => b.est - a.est);
    for (const p of young) { if (have >= 2) break; const c = mtCands(p); if (!c.length || hrand('mtai', t, p.id, G.year) < .35) continue; M.pairs.push({ m: c[0].id, p: p.id, t, y0: G.year, n: 0, tier: mtTier(c[0]) }); have++; }
  }
}

/* ── 조건 판정(브레이크아웃 §55: 아래 5개 중 3개 이상) ── */
function boConds(p) {
  const out = [], a = p.age; if (a >= 19 && a <= 24) out.push('나이 19~24세');
  if (p.peak - p.ovr >= 10) out.push('잠재력과 큰 차이');
  if (gevWe(p) >= .6) out.push('훈련 태도 B+ 이상');
  const R = typeof p.team === 'number' && G.teams[p.team] ? G.teams[p.team] : [];
  if ((p.mpg || 0) - (p.prevMpg || 0) >= 4 || R.some(q => q !== p && posGrp(q) === posGrp(p) && q.age >= 33 && q.est > p.est)) out.push('출전 시간 증가 예상');
  const sl = G.sl && G.sl.y === G.year && G.sl.box ? G.sl.box[p.id] : null, pre = p.pre && p.pre.y === G.year && p.pre.g ? p.pre : null;
  if ((sl && typeof slGrade === 'function' && slGrade(sl) === 'elite') || (pre && pre.perf / pre.g >= p.est + 3)) out.push('서머리그·캠프 최상급 평가');
  return out;
}
/* grow() 안에서 부른다: step = 이번 오프시즌 기본 변화(훈련·시설 포함). 반환값을 step에 더한다. 나이 증가 전. */
function gevStep(p, step) {
  if (!G || !p || p.stashedY != null) return 0;
  let add = 0; const a = p.age, e = gevExp(p), room = () => Math.max(0, p.peak - p.ovr - step - add) + 1, hr = (k, n = 0) => hrand('gev', k, p.id, G.year, n);
  const pair = typeof p.team === 'number' ? mtPairOf(p) : null, live = pair && mtValid(pair);
  /* 멘토링: 짝이 유효하면 성장 가산(잠재 소폭 상향), 시즌 수 +1, 3시즌 뒤 종료 */
  if (live) { const T = MT_TIER[pair.tier] || MT_TIER.V; add += T.rb; if (a <= 26) p.peak += T.rb * .3; pair.n++; gevLog(p, 'mt', { m: live.m.name, tier: pair.tier });
    if (pair.n >= MT_MAX_SEASONS) { gevLog(p, 'mte', { m: live.m.name }); ensureMent().pairs = ensureMent().pairs.filter(x => x !== pair); gevNote(p, 'mte', { m: live.m.name }); } }
  /* 소포모어 슬럼프 극복 판정(슬럼프를 겪은 2년차 시즌이 끝난 뒤) */
  if (p.slump && p.slump.y === G.year) { const d = p.slump.d, q = .45 + .3 * gevWe(p) + (live ? .15 : 0) + (typeof stfQ === 'function' && typeof p.team === 'number' ? (stfQ(p.team, 'dev') - .5) * .3 : 0);
    if (hr('slo') < q) { add += d + 1; gevLog(p, 'slo'); gevNote(p, 'slo'); } else { add += d * .5; gevLog(p, 'sls'); gevNote(p, 'sls'); } p.slump = null; }
  /* 브레이크아웃(19~24세, 조건 3개 이상 → 25/45/70%) */
  let bo = false; const C = boConds(p);
  if (a >= 19 && a <= 24 && C.length >= 3 && hr('bo') < GEV_BO_P[Math.min(5, C.length)]) { const g = Math.min(4 + 5 * hr('bog'), room()); if (g >= 2) { add += g; bo = true; gevLog(p, 'bo', { c: C.length }); gevNote(p, 'bo'); } }
  /* 소포모어 슬럼프(루키 시즌 성장 SL_MIN 이상 · 멘탈 65 이하 또는 성실성 C 이하) — 이번 오프시즌에 브레이크아웃이 났으면 판정 없음 */
  if (!bo && e === 0 && step >= SL_MIN) { const lowM = gevMental(p) < .35, lowW = gevWe(p) < .3;
    if (lowM || lowW) { let pr = .2 + (lowM ? .15 : 0) + (lowW ? .1 : 0); if (live) pr *= 1 - (MT_TIER[pair.tier] || MT_TIER.V).guard;
      if (hr('sl') < pr) { const d = 2 + hr('sld'); add -= d; p.slump = { y: G.year + 1, d }; gevLog(p, 'sl'); gevNote(p, 'sl'); } } }
  /* 3년차 도약(2년차 시즌을 마친 뒤 · 슬럼프 없음 또는 극복 · 성실성 A 이상 → 35%) */
  if (!bo && e === 1 && gevWe(p) >= .7 && !gevHas(p, 'sls') && !(p.slump) && hr('y3') < .35) { const g = Math.min(5 + 5 * hr('y3g'), room()); if (g >= 2) { add += g; gevLog(p, 'y3'); gevNote(p, 'y3'); } }
  /* 30세 전후 반등(2026-12-13): 늦게 꽃피기 · 3점 장착 — 둘 다 드문 일. 실제: 30세+ 기량발전상은 1985-86~2023-24 39번 중 1번(대럴 암스트롱, 29세에 처음 제대로 뛰고 30세 수상),
     노화 연구(2000-01~2025-26, 12,810 선수-시즌)에서 30대에 평균으로 오르는 능력치는 없고 3점·자유투만 30대 초반까지 정점 근처로 버틴다.
     빈도·크기는 설계 추정(리그 시즌당 각 약 0.5건) — 대부분의 30대 커리어 하이는 이 이벤트가 아니라 역할 변화(트레이드·주전 이탈)로 나온다. */
  /* 31~35세 급락(2026-12-13, 사용자 승인 계획 6): 서서히 줄지 않고 한 해에 크게 꺾이는 선수가 있다. 평균은 그대로(나이 곡선 driftExp가 실제 기준) —
     급락 확률 pr로 −4~−7, 나머지는 그 기대값만큼 덜 줄어 평균 변화 0. 확률(설계 추정): 31세 2% → 35세 6%, 성실 S는 절반, 큰 부상 경험 1.5배. 해시 난수. */
  if (a >= 31 && a <= 35) { const pr = CL_P[a - 31] * (gevWe(p) >= .85 ? .5 : 1) * (p.flag && p.flag.includes('major_inj') ? 1.5 : 1), hv = k => hrand('gev', k, hsalt(), p.id, G.year);
    if (hv('cl') < pr) { add -= 4 + 3 * hv('clv'); gevLog(p, 'cl'); gevNote(p, 'cl'); } else add += pr * 5.5 / (1 - pr); }
  if (a >= 28 && a <= 33 && !bo && p.avail >= .5) {
    const we = gevWe(p), hv = k => hrand('gev', k, hsalt(), p.id, G.year);   /* 리그마다 다르게(세이브 소금) */
    if (we >= .6 && hv('lb') < (we >= .85 ? LB_P_S : LB_P)) { const g = 3 + 2 * hv('lbg'); add += g; gevLog(p, 'lb'); gevNote(p, 'lb'); }
    else if (a <= 32 && we >= .5 && typeof rtSync === 'function' && rtSync(p).at && p.tn) { const at = p.at, g = rtGrp(p), i3 = RT_IX.three, t3 = RT_TX.three;
      if (g !== 'G' && p.tn[t3] < R3_SHARE && at[i3] < 72 && Math.max(at[RT_IX.ft], at[RT_IX.mid]) >= 66 && hv('r3') < R3_P) {
        const a0 = at[i3], r0 = rtLerp(RT_MAP.three, a0); at[i3] = Math.round(Math.min(99, a0 + 8 + 4 * hv('r3g')) * 10) / 10; const d = at[i3] - a0;
        const r1 = rtLerp(RT_MAP.three, at[i3]); p.tn[t3] = +clamp(p.tn[t3] * (r0 > 0 ? r1 / r0 : 1) * 1.6, 0, .45).toFixed(4); p.p3 = +clamp((p.p3 || .3) + d * .0018, .2, .47).toFixed(4);
        add += RT_W[g].w[i3] * d; gevLog(p, 'r3'); gevNote(p, 'r3'); } } }
  return add;
}
/* 잠재력 이동(2026-12-13, 사용자 요청: "잠재력이라는 건 숫자로 고정시켜 놓으면 오히려 비현실적"): 26세 이하는 매 오프시즌 잠재(천장)가 조금씩 움직인다.
   움직이는 것: 성실성 · 육성 코치 수준 · 큰 결장(−) · 해마다의 출렁임, 드물게 크게 뛰거나(잠재력 재평가) 멈춘다(성장 정체).
   작은 이동은 누적분(pdr)의 35%씩 되돌아온다(평균 회귀): 출렁임이 해마다 쌓이면 잠재 분산이 커져 6시즌 뒤 90+가 32 → 55명, 85+ 75 → 101명으로 불었다(6시드).
   재평가·정체(±3~6)는 되돌리지 않는다. 잠재는 지금 OVR 아래로도 내려갈 수 있다(위로만 열리면 상위권만 부푼다).
   출전 시간은 넣지 않는다(성장식 minutesRb가 이미 반영 — 넣으면 좋은 선수일수록 더 뛰어 잠재가 한쪽으로 쏠렸다).
   리그 평균은 한 해 −0.1(POT_C): 스카우트 평가는 평균적으로 조금 낙관적이라 대부분의 유망주가 예상 천장에 못 미친다(설계 추정). 0이면 6시즌 뒤 85+가 75.6 → 80.5명(10시드), −0.1이면 77.9명·90+ 32명 그대로.
   상위권 인원을 묶는 상한은 없다. 구단 관측 천장(tc)도 같이 움직인다. 크기·빈도는 설계 추정. 주 난수 미사용(해시). */
const POT_SD = .7, POT_K = .35, POT_JUMP = .02, POT_STALL = .02, POT_C = -.1;
function gevPot(p) {
  if (!G || !p || p.age > 26 || p.stashedY != null || p.draftYear === G.year || p.peak == null) return 0;
  const h = k => hrand('pot', k, hsalt(), p.id, G.year), z = nrmH('pot', hsalt(), p.id, G.year), we = gevWe(p), r = p.pdr || 0;
  const dev = typeof stfQ === 'function' && typeof p.team === 'number' ? stfQ(p.team, 'dev') - .5 : 0;
  const f = clamp((p.peak - p.ovr) / 6, .25, 1);   /* 남은 폭이 클수록(아직 덜 자란 선수) 많이 움직인다 — 잠재에 거의 닿은 선수는 1/4. 다 큰 젊은 스타의 천장이 크게 흔들리면 상위권만 부푼다(6시드: 90+ 31 → 38명) */
  const ds = ((we - .5) + dev * .8 + (p.avail < .5 ? -1 : 0) + z * POT_SD) * f + POT_C - POT_K * r;
  let dj = 0, k = null; const u = h('j'); if (u < POT_JUMP) { dj = (3 + 3 * h('jv')) * f; k = 'pu'; } else if (u > 1 - POT_STALL) { dj = (-3 - 3 * h('sv')) * f; k = 'pd'; }
  const d = ds + dj; p.peak += d; const dd = d; p.pdr = r + ds; if (p.tc != null) p.tc += dd;   /* 잠재가 지금 OVR 아래로 내려가면 그만큼 성장 대신 뒷걸음(성장 정체) — 아래를 막으면 위로만 열려 상위권이 부푼다 */
  if (G.potLog) G.potLog.push(d);   /* 측정용(평소 없음) */
  if (k) { gevLog(p, k); gevNote(p, k); }
  return dd;
}
/* 역할 확대 브레이크아웃(2026-12-13, 나이 무관): 지난 시즌 40경기+ 뛴 득점원이 떠나면(트레이드·FA·은퇴) 남은 선수가 그 공격 몫을 이어받는다.
   실제 예: 딜런 브룩스 30세에 커리어 하이 20.5점(듀랜트·빌 이적 뒤 사용률 급증, NBA.com 2026-01-29). 종전 게임은 공개 사용률 상한(usgVis)이 그대로라
   떠난 팀 선수의 +5점 도약 비율이 6.0%로 안 떠난 팀 4.6%와 거의 같았다(8시드). 떠난 득점 15점+ 팀에서 1명(30점+면 2명)의 공개 사용률 상한을 올린다.
   숨은 사용 여력(latent)이 있으면 그만큼 더 열린다. 크기·확률은 설계 추정. 시즌 시작 uvNorm 전에(순위가 올라간 채로 리그 분포에 맞춰짐). 주 난수 미사용. */
const RC_VAC = 15, RC_P = .6, RC_MAXU = .30;
function gevRoleSnap() {   /* 시즌 끝: 팀별 40경기+ 선수의 경기당 득점 */
  const S = {}; for (const t in G.teams) { S[t] = {}; for (const p of G.teams[t]) if (p.ss && p.ss.g >= 40) S[t][p.id] = p.ss.pts / p.ss.g; }
  G.roleSnap = { y: G.year, S }; for (const t in G.teams) for (const p of G.teams[t]) { p.yEnd = p.years; p.yEndY = G.year; }   /* 계약 마지막 해 효과용: 시즌 끝 남은 계약 연수 */
}
/* 계약 마지막 해 효과(2026-12-13, Stiroh 2007 "Testing for Shirking": 다년 계약 직전 해 성적이 오르고 계약 뒤 떨어진다; 계약 해에 득점이 오른다는 후속 연구도 있음).
   크기는 작게(설계 추정): 계약 마지막 해 TS +0.6%p·사용률 ×1.02, 새 다년 계약 첫해 TS −0.4%p. 22세+ · 투웨이·10일 계약 제외. 능력치(OVR)는 그대로, 경기 안에서만. */
const CY_TS = .006, CY_U = .02, CY_POST = -.004;
function gevCY(p) { if (!G || !p || p.tw || p.td || p.age < 22) return 0; if (p.ext) return 0;   /* 연장 계약을 이미 맺었으면 마지막 해가 아니다(cdetail.js extActivate) */
  if (p.years === 1 || (p.years === 2 && p.opt && p.opt.some(x => x[1] === 'PO'))) return 1;   /* 다음 해가 선수 옵션이면 올해가 사실상 마지막 해(옵트아웃하고 시장에 나갈 수 있음) */
  return p.cyS === G.year ? -1 : 0; }
function gevRole() {
  for (const t in G.teams) for (const p of G.teams[t]) { const ex = p.yEndY !== G.year - 1 || p.yEnd <= 1;   /* 지난 시즌 끝에 만료였거나 FA였던 선수가 다년 계약 → 새 계약 첫해 */
    if (ex && p.years >= 2 && !p.rookie && !(p.draftYear >= G.year - 1)) p.cyS = G.year; }
  const R0 = G.roleSnap; if (!R0 || R0.y !== G.year - 1) return 0; let n = 0;
  for (const t in G.teams) { const T = G.teams[t], on = new Set(T.map(p => p.id)), was = R0.S[t] || {};
    const vac = Object.entries(was).reduce((a, [id, v]) => a + (on.has(+id) ? 0 : v), 0); if (vac < RC_VAC) continue;
    const C = T.filter(p => p.age <= 33 && (p.usgVis || 0) < RC_MAXU && !(p.draftYear === G.year - 1 && p.pick) && p.ovr >= 70).sort((a, b) => (b.est + 50 * b.usgVis) - (a.est + 50 * a.usgVis));
    for (const p of C.slice(0, vac >= 30 ? 2 : 1)) { if (hrand('gev', 'rc', hsalt(), p.id, G.year) >= RC_P) continue;
      const lt = Math.min(p.latent || 0, .02), b = clamp((vac - 10) * .0012, .012, .035) + lt; p.latent = (p.latent || 0) - lt;
      const u0 = p.usgVis; p.usgVis = +Math.min(.34, p.usgVis + b).toFixed(4); if (p.usg) p.usg += p.usgVis - u0;
      gevLog(p, 'rc'); gevNote(p, 'rc'); n++; } }
  return n;
}
/* 시즌 중 슬럼프·회복 소식(2026-12-13): 7일마다 최근 10경기 폼(formOf)을 보고, 눈에 띄는 선수(추정 78+ 또는 우리 팀 20분+)가
   크게 식으면 '부진' 소식, 부진하던 선수가 시즌 평균 수준 이상으로 돌아오면 '회복' 소식. 능력치(OVR)는 바꾸지 않는다 — 실제 슬럼프도 대부분 기록의 출렁임이다.
   기준(설계 추정): 부진 = 최근 10경기 종합(득점+0.7×리바+0.7×어시)이 그 전 평균의 80% 이하이고 득점이 4점+ 낮음, 회복 = 90% 이상. 한 번에 리그 소식 2건까지. */
const FM_COLD = .8, FM_BACK = .9, FM_GAP = 4, FM_EVERY = 7, FM_NEWS = 2;
function gevForm(S) {
  if (!S || G.phase !== 'reg' || S.day % FM_EVERY || typeof formOf !== 'function') return 0; let n = 0;
  for (const t in G.teams) for (const p of G.teams[t]) { const mine = +t === G.user, ss = p.ss; if (!ss || !(p.est >= 78 || (mine && p.mpg >= 20))) continue;
    const f = formOf(p); if (!f) continue; const ab = typeof ABBR !== 'undefined' ? ABBR[t] : t;
    if (!ss.fm && f.r <= FM_COLD && f.p10 <= f.ps - FM_GAP) { ss.fm = { d: S.day };
      if (mine || n < FM_NEWS) { n += !mine; say(`[폼] ${p.name}(${ab}) 부진 — 최근 10경기 ${f.p10.toFixed(1)}점(시즌 ${f.ps.toFixed(1)}점)`, 'news'); } }
    else if (ss.fm && f.r >= FM_BACK) { const w = Math.max(1, Math.round((S.day - ss.fm.d) / 7)); ss.fm = null;
      if (mine || n < FM_NEWS) { n += !mine; say(`[폼] ${p.name}(${ab}) 부진 탈출 — 약 ${w}주 만에 제 모습(최근 10경기 ${f.p10.toFixed(1)}점)`, 'news'); } } }
  return n;
}
/* 소식: 우리 선수는 소식함(코치진), 리그는 주목할 만한 선수만 뉴스 — 수치 없이 말로 */
function gevNote(p, k, x) {
  const u = G.user, mine = p.team === u && u != null, nm = p.name, nx = typeof seasonLabel === 'function' ? seasonLabel(G.year + 1) : '다음 시즌';
  const T = { bo: [`브레이크아웃 조짐: ${nm}`, `${nm}이(가) 이번 오프시즌 눈에 띄게 달라졌습니다. 코치진은 ${nx}에 한 단계 올라선 모습을 기대합니다(브레이크아웃 시즌, 룰 §55).`],
    sl: [`2년차 고비: ${nm}`, `${nm}이(가) 루키 시즌 뒤 기대치에 짓눌린 모습입니다. ${nx} 초반 고전할 수 있고 출전이 줄 수 있습니다. 멘토링·코치 개입이 회복을 돕습니다(소포모어 슬럼프).`],
    slo: [`슬럼프 극복: ${nm}`, `${nm}이(가) 2년차 고비를 이겨 냈습니다. 코치진은 오히려 한 뼘 더 성장했다고 봅니다.`],
    sls: [`슬럼프 여파: ${nm}`, `${nm}은(는) 2년차 부진에서 완전히 빠져나오지 못했습니다. 일부만 회복된 것으로 보입니다.`],
    y3: [`3년차 도약: ${nm}`, `${nm}이(가) 3년차를 앞두고 크게 성장했습니다. "다음 스타 후보"라는 말이 나옵니다(3년차 도약, 룰 §55).`],
    cl: [`급격한 하락세: ${nm}`, `${nm}의 몸 상태가 예전 같지 않다는 평가입니다. 코치진은 ${nx}에 역할을 줄여야 할 수도 있다고 봅니다.`],
    rc: [`역할 확대: ${nm}`, `떠난 동료들의 공격 몫이 ${nm}에게 넘어옵니다. 코치진은 이번 시즌 ${nm}이(가) 더 많이 던질 것으로 봅니다.`],
    pu: [`잠재력 재평가: ${nm}`, `스카우트들이 ${nm}의 천장을 다시 보고 있습니다. "생각보다 훨씬 더 클 수 있다"는 평가가 나옵니다.`],
    pd: [`성장 정체 우려: ${nm}`, `${nm}의 성장세가 주춤합니다. 코치진은 기대했던 천장까지 가기 어려울 수 있다고 봅니다.`],
    lb: [`늦게 꽃핀 베테랑: ${nm}`, `${nm}이(가) 이번 오프시즌 한 단계 올라섰다는 평가입니다. 코치진은 "나이와 상관없이 지금이 최고"라고 봅니다.`],
    r3: [`3점슛 장착: ${nm}`, `${nm}이(가) 오프시즌 내내 3점슛을 다듬었습니다. ${nx}에는 외곽에서 던지는 모습을 더 자주 볼 수 있을 전망입니다.`],
    mte: [`멘토링 마무리: ${(x && x.m) || ''} → ${nm}`, `${MT_MAX_SEASONS}시즌 멘토링이 끝났습니다. 코치진은 ${nm}이(가) 선배에게서 많은 것을 배웠다고 평가합니다.`] }[k];
  if (!T) return;
  if (mine && typeof addMsg === 'function') addMsg({ from: '코치진', title: T[0], body: T[1] });
  else if (k !== 'mte' && k !== 'sls' && (p.pick && p.pick <= 14 || p.est >= 76) && typeof say === 'function') say(`[성장] ${T[0]} (${typeof ABBR !== 'undefined' && typeof p.team === 'number' ? ABBR[p.team] : 'FA'})`, 'news');
}

/* ── 화면 ── */
function gevCard(p) {   /* 선수 카드: 성장 이벤트 기록(말로만) + 멘토링 */
  const L = (p.gev || []).filter(e => e.k !== 'mt'), pr = mtPairOf(p), mtees = mtPairs().filter(x => x.m === p.id).map(x => findPlayer(x.p)).filter(Boolean);
  if (!L.length && !pr && !mtees.length) return '';
  const row = e => `<div class="small">· ${typeof seasonLabel === 'function' ? seasonLabel(e.y) : e.y} 오프시즌 — <b>${GEV_KO[e.k]}</b>${e.m ? ` (${e.m})` : ''}</div>`;
  return `<div class="card mt-10"><h3>성장 기록 <span class="r small muted">사건만 · 수치 비공개</span></h3>${L.map(row).join('')}
    ${pr ? `<div class="small mt-6">멘토: <b>${(findPlayer(pr.m) || {}).name || '?'}</b> (${MT_TIER[pr.tier].ko}) · ${pr.n}/${MT_MAX_SEASONS}시즌</div>` : ''}${mtees.length ? `<div class="small mt-6">멘토 역할: ${mtees.map(q => q.name).join(', ')}</div>` : ''}</div>`;
}
function mentorCard() {   /* 직원·훈련 → 훈련 계획: 멘토 지정(§55 [멘토 지정] 선수명A → 선수명B) */
  const u = me(), R = G.teams[u], mine = mtPairs().filter(x => x.t === u && mtValid(x));
  const young = R.filter(p => p.age <= 24).sort((a, b) => b.est - a.est), sel = UI.mtSel && R.find(p => p.id === UI.mtSel) ? UI.mtSel : (young.find(p => !mtPairOf(p)) || young[0] || {}).id;
  const mp = sel != null ? findPlayer(sel) : null, cands = mp ? mtCands(mp) : [];
  const pairRows = mine.map(x => { const v = mtValid(x); return `<tr><td><b>${v.m.name}</b> → <b>${v.p.name}</b></td><td>${MT_TIER[x.tier].ko}</td><td class="r" data-l="진행">${x.n}/${MT_MAX_SEASONS}시즌</td><td>${btn('해제', 'mtdel', { s: 1, v: v.p.id })}</td></tr>`; }).join('');
  return `<div class="card mt-10"><h3>멘토링 <span class="r small muted">룰 §55 · 다음 오프시즌 성장부터 반영</span></h3>
  <div class="small muted">같은 포지션군(가드·윙·빅맨)에서 나이 7세 이상·평가 10 이상 차이 나는 선배를 24세 이하 선수의 멘토로 지정합니다. 등급(레전드·스타·베테랑)은 선배의 평가·경력과 코치진이 본 리더십으로 정해지고, 높을수록 성장과 2년차 슬럼프 예방에 도움이 됩니다. 최대 ${MT_MAX_SEASONS}시즌, 트레이드·방출 시 끝납니다. 효과 수치는 공개하지 않습니다.</div>
  ${pairRows ? `<table class="mt-8"><tr><th>멘토 → 멘티</th><th>등급</th><th class="r">진행</th><th></th></tr>${pairRows}</table>` : '<div class="small mt-6 dim">지정된 멘토링이 없습니다.</div>'}
  ${young.length ? `<div class="row mt-8"><select data-a="mtsel" aria-label="멘티 선택">${young.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${p.name} (${p.age}세 · ${GRP_KO[posGrp(p)]})${mtPairOf(p) ? ' · 멘토 있음' : ''}</option>`).join('')}</select>
    ${cands.length ? cands.map(m => btn(`${m.name} — ${MT_TIER[mtTier(m)].ko}`, 'mtset', { s: 1, v: m.id + ':' + sel })).join(' ') : '<span class="small dim">조건에 맞는 선배가 없습니다.</span>'}</div>` : '<div class="small mt-6 dim">24세 이하 선수가 없습니다.</div>'}</div>`;
}
if (typeof module !== 'undefined') module.exports = { gevStep, boConds, mtTier };
