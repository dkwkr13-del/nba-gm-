'use strict';
/* 전술 차별화·감독 면접 (룰_팀운영 §20 팀 공격/수비 전술·로테이션, §22 감독 능력치·유형, §35 코칭 특화 전술 효과, §36 훈련 캠프 '새 전술 적응 기간',
   통합개발프롬프트 A.2 감독별 전술·클러치·플레이오프 로테이션·상대 전술 조정 차별화와 GM 직접/위임 권한 명시, B(직원 평가는 면접·추천·관측 근거)).
   - 전술: 공격 6종·수비 5종·템포 3단계. 경기 엔진(득실 마진 모델)에 네 갈래로 들어간다.
     ① 로스터 적합도: 로테이션 상위 8명의 아키타입(공개 정보) 구성으로 판정(슈터·볼핸들러·롤맨·포스트·아이솔레이션·패스 IQ·운동능력·윙 수비·림 보호).
     ② 감독 숙련: 감독 유형별 주력 전술(숙련 높음)·익숙함·낯섦. 시스템 코치는 자기 시스템에서 강하고 그 밖에서는 약하다.
     ③ 상대 전술 상성(공격 vs 수비 표) — 불리한 상성은 감독의 경기 중 조정 능력(숨김)만큼 줄어든다.
     ④ 템포: 득점 총량·경기 변동성(느리면 이변이 줄고 빠르면 늘어난다)·부상 위험 소폭.
     새 전술은 10경기에 걸쳐 몸에 붙는다(적합도 효과만 서서히). 박스스코어 분배도 전술을 따른다(아이솔레이션은 에이스 집중, 모션·프린스턴은 분산·어시스트↑, 포스트는 빅맨, 스페이스는 슈터).
   - 클러치: 3점 차 이내로 끝나는 경기는 감독의 클러치 운영(숨김)과 클로저형 선수로 승부가 갈린다(홈 소폭 우위). 접전 성적은 관측 기록으로 공개.
   - 플레이오프: 로테이션이 8명 안팎으로 줄고(주전 출전 증가), 시리즈에서 진 팀 감독이 다음 경기 조정 보너스를 받는다(조정 능력에 비례).
   - 권한: 전술은 '감독에게 위임'(기본) 또는 'GM 직접 지정'. 선발·출전 시간은 감독(요청은 감독 대화), 훈련 포커스·출전 제한은 GM.
     감독은 GM이 정한 전술에 자기 눈으로 본 적합도로 의견을 낸다(역량이 낮으면 진단이 틀릴 수 있다). 전술 권한을 보장받은 감독에게 직접 지정하면 약속 위반.
   - 감독 면접(오프시즌·감독 공석/대행 시): 시즌당 3명. 철학·주력 전술(사실), 우리 로스터 진단(감독 역량만큼 정확), 기용 성향, 전 소속 관계자 평판 조회(리그 평판보다 실제에 가깝지만 여전히 말),
     조건(연봉·기간·전술 권한). 협상은 최대 3번 — 하한(숨김)은 리그 평판·다른 구단 관심·권한 보장 여부로 정해진다. 3번 다 못 미치면 떠난다.
   - 숨은 값(감독 능력·하한·적합도 수치)은 화면에 내지 않는다. 효과 계수는 설계 추정값(실측 아님). 주 난수 미사용(hrand) — 경기 난수열 호출 수 불변. coach.js 다음에 로드. */

const TAC_OFF = { motion: '모션 오펜스', iso: '아이솔레이션', pnr: '픽앤롤', space: '페이스 앤 스페이스', post: '포스트업', prince: '프린스턴' };
const TAC_DEF = { man: '맨투맨', zone: '2-3 존', switch: '올 스위치', blitz: '블리츠(볼핸들러 더블팀)', drop: '드롭 커버리지' };
const TAC_PACE = { slow: '느리게', mid: '보통', fast: '빠르게' };
const TAC_OFF_TXT = { motion: '전원 이동·패스. 패스 감각 좋은 선수와 슈터가 많을수록', iso: '에이스 1대1. 아이솔레이션 득점원이 있어야', pnr: '볼핸들러 + 롤/팝 빅맨', space: '빠른 템포와 3점 공간. 슈터 4명 이상', post: '포스트업 빅맨 중심 + 외곽 슈터', prince: '패턴·커팅. 농구 IQ 높은 선수 다수' };
const TAC_DEF_TXT = { man: '1대1. 유연하지만 미스매치에 취약', zone: '페인트 차단, 3점 허용. 약한 수비수를 숨긴다', switch: '모든 스크린 스위치. 다재다능한 수비수가 많아야, 느린 빅맨은 약점', blitz: '볼핸들러 압박으로 실책 유도, 로테이션 구멍', drop: '센터가 림을 지킨다. 림 프로텍터 필수, 3점 허용' };
const TS = {
  sh: new Set(['AS-01', 'AS-03', 'AS-12', 'RP-01', 'RP-06', 'RP-12', 'SS-07', 'SS-09', 'SS-04', 'SS-01']),
  pm: new Set(['SS-02', 'SS-13', 'RP-17', 'SS-03', 'SS-12', 'AS-02', 'AS-07', 'AS-08', 'AS-14', 'RP-02', 'SS-09']),
  fin: new Set(['AS-09', 'AS-13', 'AS-18', 'RP-10', 'RP-05', 'SS-11', 'RP-09', 'AS-03', 'RP-12']),
  post: new Set(['SS-06', 'SS-04', 'AS-17', 'RP-03', 'SS-12', 'SS-11']),
  iso: new Set(['SS-01', 'SS-10', 'RP-18', 'SS-14', 'AS-11', 'SS-07', 'SS-09', 'RP-16', 'AS-02', 'AS-06']),
  iq: new Set(['SS-12', 'SS-13', 'AS-18', 'SS-02', 'SS-03', 'AS-08', 'AS-14', 'RP-13', 'RP-14', 'AS-07']),
  ath: new Set(['RP-08', 'RP-17', 'AS-04', 'RP-15', 'SS-08', 'AS-13', 'SS-11', 'RP-10']),
  dw: new Set(['AS-01', 'AS-16', 'AS-05', 'AS-10', 'RP-01', 'RP-04', 'RP-11', 'SS-15', 'SS-08', 'SS-03']),
  rim: new Set(['AS-09', 'AS-19', 'SS-11', 'AS-13', 'RP-05', 'RP-10', 'SS-03']),
  slow: new Set(['RP-03', 'RP-09'])
};
const TS_KO = { sh: '슈터', pm: '볼핸들러', fin: '롤/팝 빅맨', post: '포스트 공격수', iso: '1대1 득점원', iq: '패스 감각 좋은 선수', ath: '운동능력 좋은 선수', dw: '윙 수비수', rim: '림 프로텍터' };
/* 공격(행) vs 수비(열) 상성: 공격 팀 strength 보정(로테이션 평균 OVR−70 스케일). 설계 추정 */
const TAC_MU = {
  motion: { man: .10, zone: .04, switch: -.06, blitz: .12, drop: 0 },
  iso: { man: -.04, zone: -.10, switch: .10, blitz: -.08, drop: .04 },
  pnr: { man: .06, zone: 0, switch: -.10, blitz: -.10, drop: .10 },
  space: { man: 0, zone: .12, switch: -.08, blitz: .04, drop: .12 },
  post: { man: .04, zone: -.12, switch: .12, blitz: .04, drop: -.08 },
  prince: { man: .10, zone: .06, switch: .04, blitz: .02, drop: -.04 }
};
const TAC_PREF = {   /* 감독 유형별 주력 전술 후보(해시로 고른다) */
  '공격 전술가': { off: ['pnr', 'space', 'motion', 'iso'], nOff: 2, def: ['man', 'switch', 'drop', 'zone', 'blitz'], nDef: 1, pace: ['fast', 'mid'] },
  '수비 설계자': { off: ['pnr', 'iso', 'post', 'motion'], nOff: 1, def: ['switch', 'blitz', 'drop', 'zone'], nDef: 2, pace: ['slow', 'mid'] },
  '선수 조련가': { off: ['motion', 'pnr', 'space'], nOff: 1, def: ['man', 'zone'], nDef: 1, pace: ['mid', 'fast'] },
  '시스템 코치': { off: ['motion', 'prince', 'space', 'pnr'], nOff: 1, def: ['switch', 'drop', 'blitz', 'zone'], nDef: 1, pace: ['slow', 'mid', 'fast'] },
  '베테랑 멘토': { off: ['post', 'iso', 'pnr'], nOff: 2, def: ['man', 'drop'], nDef: 1, pace: ['slow', 'mid'] },
  '데이터 분석가': { off: ['space', 'pnr', 'motion'], nOff: 2, def: ['switch', 'drop'], nDef: 2, pace: ['fast'] }
};

function ensureTac() { if (!G) return null; if (!G.tac || !G.tac.ai) G.tac = { mode: 'coach', set: null, chg: {}, ai: {}, log: {}, broke: null }; return G.tac; }
const tacRotOf = (S, t) => (S && typeof activeOf === 'function' ? activeOf(S, t) : G.teams[t]).slice().sort((a, b) => b.ovr - a.ovr).slice(0, 8);
function tacComp(R) {   /* 로테이션 상위 8명(출전 비중 가중) 아키타입 구성 */
  const w = P.GMPG.slice(0, 8).map(m => m / P.GMPG[0]), c = {}; for (const k of Object.keys(TS)) c[k] = 0;
  R.forEach((p, i) => { for (const k of Object.keys(TS)) if (TS[k].has(p.arch)) c[k] += w[i]; });
  const top = (k, n) => R.slice(0, n).find(p => TS[k].has(p.arch)) || null;
  return { c, R, isoTop: top('iso', 2), hand: top('pm', 5), scr: R.find(p => TS.fin.has(p.arch)) || null, postTop: top('post', 5), rim: top('rim', 6), slowBig: top('slow', 5), clo: R.slice(0, 5).find(isClo) || null };
}
function tacRawOff(C, s) {
  const c = C.c; let f;
  if (s === 'motion') f = (c.iq + .6 * c.sh - 2.2) / 1.6;
  else if (s === 'iso') f = (C.isoTop ? .5 + (C.isoTop.ovr - 82) / 16 : -.7) + .12 * (c.sh - 2);
  else if (s === 'pnr') f = (C.hand ? .45 : -.6) + (C.scr ? .35 : -.35) + .08 * (c.sh - 2);
  else if (s === 'space') f = (c.sh - 3) / 1.5 + .15 * (c.ath - 1);
  else if (s === 'post') f = (C.postTop ? .5 : -.7) + .12 * (c.sh - 2);
  else f = (c.iq - 2) / 1.5 + .08 * (c.sh - 2) - (C.isoTop ? .25 : 0);
  return f;
}
function tacRawDef(C, s) {
  const c = C.c; let f;
  if (s === 'man') f = (c.dw - 2) / 3;
  else if (s === 'zone') f = .5 * Math.min(c.rim, 1.6) - .3 * c.dw + .15 * c.slow;   /* 림 보호 + 약한 윙 수비를 가린다 + 느린 빅도 존에선 덜 드러난다 */
  else if (s === 'switch') f = (c.dw + .5 * c.ath - 3) / 1.5 - (C.slowBig ? .5 : 0);
  else if (s === 'blitz') f = (c.dw - 2.5) / 1.5 + (C.rim ? .2 : -.3);
  else f = (C.rim ? .4 + (C.rim.ovr - 78) / 12 : -.8) + .1 * c.rim;   /* 림 프로텍터의 수준 */
  return f;
}
/* 적합도 = 리그 30구단 대비 위치(같은 전술을 쓴다면 어느 팀 로스터가 더 맞나). 리그 분포는 시즌 단계·20일 단위로 갱신 */
function tacLeague() {
  const S = G.S, k = `${G.year}|${G.phase}|${S ? Math.floor(S.day / 20) : '-'}`; const c = G.tacLg; if (c && c.k === k) return c;   /* 게임 상태(G.tacLg)에 둔다 — 20일 구간 첫 계산값을 저장해 두어야 불러온 뒤에도 같은 결과(전에는 불러오면 구간 중간 로스터로 다시 계산) */
  const Cs = [...Array(30).keys()].map(t => tacComp(tacRotOf(S && G.phase === 'reg' ? S : null, t))), st = {};
  const add = (key, f) => { const v = Cs.map(f), m = v.reduce((a, b) => a + b, 0) / 30, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / 30) || 1; st[key] = [m, sd]; };
  for (const s of Object.keys(TAC_OFF)) add('o' + s, C => tacRawOff(C, s)); for (const s of Object.keys(TAC_DEF)) add('d' + s, C => tacRawDef(C, s));
  return (G.tacLg = { k, st });
}
const tacNorm = (key, v) => { const [m, sd] = tacLeague().st[key]; return clamp((v - m) / sd / 1.6, -1, 1); };
const tacFitOff = (C, s) => tacNorm('o' + s, tacRawOff(C, s)), tacFitDef = (C, s) => tacNorm('d' + s, tacRawDef(C, s));

// ── 감독(숨은 능력·선호) ──
function coachSk(x) {
  if (!x) return { off: .25, def: .25, adj: .25, clu: .25 };
  const b = { '공격 전술가': [.2, 0, .1, 0], '수비 설계자': [0, .2, 0, 0], '선수 조련가': [-.1, -.1, 0, 0], '시스템 코치': [.1, .05, -.15, 0], '베테랑 멘토': [0, 0, 0, .1], '데이터 분석가': [0, 0, .05, .05] }[x.arch] || [0, 0, 0, 0];
  const r = k => (hrand('csk', x.id, k) - .5) * .3, q = x.q;
  return { off: clamp(q + b[0] + r('o'), 0, 1), def: clamp(q + b[1] + r('d'), 0, 1), adj: clamp(q + b[2] + r('a'), 0, 1), clu: clamp(q + b[3] + r('c'), 0, 1) };
}
function coachPref(x) {
  if (!x) return { off: ['motion'], def: ['man'], pace: 'mid' };
  if (x.pref) return x.pref; const T = TAC_PREF[x.arch] || TAC_PREF['선수 조련가'];
  const pickN = (L, n, k) => L.slice().sort((a, b) => hrand('cpref', x.id, k, a) - hrand('cpref', x.id, k, b)).slice(0, n);
  return (x.pref = { off: pickN(T.off, T.nOff, 'o'), def: pickN(T.def, T.nDef, 'd'), pace: hpick(T.pace, 'cpace', x.id) });
}
function coachMast(x, kind, s) {   /* 숙련: 주력 1 · 익숙 .6 · 시스템 코치 자기 시스템 1.35/그 밖 .35 · 데이터 분석가 비주력 .75 · 대행 .5 */
  if (!x || x.interim) return .5; const pr = coachPref(x)[kind];
  if (x.arch === '시스템 코치') return pr.includes(s) ? 1.35 : .35;
  return pr.includes(s) ? 1 : x.arch === '데이터 분석가' ? .75 : .6;
}
const mastWords = (x, kind, s) => { const m = coachMast(x, kind, s); return m >= 1.3 ? '자기 시스템(가장 자신 있음)' : m >= 1 ? '주력 전술' : m >= .7 ? '써 본 전술' : m >= .55 ? '익숙한 편' : '낯선 전술'; };
function coachChoice(t) {   /* 감독이 고르는 전술: 숙련 × 로스터 적합도(감독의 눈 — 역량이 낮으면 어긋난다) */
  const T = ensureTac(), x = stfOf(t, 'hc'), S = G.S, key = `${G.year}|${G.phase}|${S ? Math.floor(S.day / 10) : 0}|${x ? x.id : '-'}|${G.teams[t].length}`;
  const c = T.ai[t]; if (c && c.k === key) return c;
  const C = tacComp(tacRotOf(S, t)), n = (kind, s) => x ? (hrand('cfit', x.id, t, G.year, kind, s) - .5) * (1 - x.q) * .9 : 0;
  const best = (L, kind, fit) => L.reduce((a, s) => { const v = (fit(C, s) + n(kind, s)) * .35 * coachMast(x, kind, s) + (coachPref(x)[kind].includes(s) ? .06 : 0); return v > a.v ? { s, v } : a; }, { s: L[0], v: -9 }).s;
  const o = { k: key, off: best(Object.keys(TAC_OFF), 'off', tacFitOff), def: best(Object.keys(TAC_DEF), 'def', tacFitDef), pace: coachPref(x).pace };
  if (c && (c.off !== o.off || c.def !== o.def)) { const ch = T.chg[t] = T.chg[t] || {}; if (c.off !== o.off) ch.off = tacClock(); if (c.def !== o.def) ch.def = tacClock(); }
  return (T.ai[t] = o);
}
const tacClock = () => ({ y: G.year, d: G.phase === 'reg' && G.S ? G.S.day : G.phase === 'po' ? 82 : -20 });   // 오프시즌·프리시즌에 바꾸면 캠프에서 익힌다(개막 전 적응 완료)
function tacOf(t) { const T = ensureTac(), b = t === G.user && T.mode === 'gm' && T.set ? T.set : coachChoice(t), S = G.S; return S && S.poOn && S.poTac && S.poTac[t] ? Object.assign({}, b, S.poTac[t]) : b; }   // 플레이오프 시리즈 중 2패 뒤 전술 전환(poTac)
function tacAdapt(t, kind) { const ch = (ensureTac().chg[t] || {})[kind]; if (!ch || ch.y !== G.year) return 1; return clamp((tacClock().d - ch.d) / 10, .2, 1); }   // 새 전술 적응(10경기)

// ── 경기 연동 (engine.js playGame·boxFor·strength·부상) ──
function tacTeam(S, t) {
  const x = stfOf(t, 'hc'), o = tacOf(t), C = tacComp(tacRotOf(S, t)), fo = tacFitOff(C, o.off), fd = tacFitDef(C, o.def), mo = coachMast(x, 'off', o.off), md = coachMast(x, 'def', o.def), sk = coachSk(x);
  const fitV = (f, m) => f > 0 ? f * m : f * (1.3 - .3 * Math.min(1, m));   /* 맞지 않는 전술: 숙련이 낮으면 더 아프다 */
  const vo = .5 * fitV(fo, mo) * tacAdapt(t, 'off') + (sk.off - .5) * .06 * mo, vd = .4 * fitV(fd, md) * tacAdapt(t, 'def') + (sk.def - .5) * .06 * md, v = vo + vd;
  return { o, C, v, vo, vd, sk, x };
}
function tacGame(S, h, a) {   /* playGame 시작: 양 팀 전술 보정(마진 단위로 환산은 엔진에서) */
  const H = tacTeam(S, h), A = tacTeam(S, a), mu = (X, Y) => { const m = TAC_MU[X.o.off][Y.o.def]; return m < 0 ? m * (1 - .5 * X.sk.adj) : m; };
  let dh = H.v + mu(H, A), da = A.v + mu(A, H);
  if (S.poOn) { const pa = S.poAdj || {}; dh += pa[h] || 0; da += pa[a] || 0; if (H.x && H.x.arch === '베테랑 멘토') dh += .08; if (A.x && A.x.arch === '베테랑 멘토') da += .08;
    dh += .03 * Math.abs(H.vo); da += .03 * Math.abs(A.vd);   /* 룰_경기엔진 플레이오프: 홈 공격 전술 효과 +3%, 원정 수비 전술 효과 +3% */
    const gh = poLockGain(S, H, h, a), ga = poLockGain(S, A, a, h); da -= gh; dh -= ga;   /* 에이스 잠금 */
    const sw = S.poSw || {}; dh += sw[h] ? sw[h].eff : 0; da += sw[a] ? sw[a].eff : 0; }   /* 2패 뒤 전술 전환 효과(감독 조정 능력에 따라 ±) */
  const pk = { slow: -5, mid: 0, fast: 6 }, vk = { slow: .9, mid: 1, fast: 1.1 };
  return { dh, da, pts: pk[H.o.pace] + pk[A.o.pace] + (H.o.off === 'space' ? 1.5 : 0) + (A.o.off === 'space' ? 1.5 : 0), vk: (vk[H.o.pace] + vk[A.o.pace]) / 2, H, A };
}
function tacCl(S, X, t) {   /* 팀 클러치 값: 감독 클러치 운영 + 클로저 유무(로테이션 상위 5명 중 클로저 아키타입). 선수 자신의 클러치 능력치는 포제션 엔진이 따로 쓰므로 여기서 OVR을 다시 더하지 않는다(중복 보정 제거). 7차전 '에이스 몰아주기' 계획 팀은 클로저 비중 ×1.5, 그런 선수가 없으면 손해 — 포제션 엔진은 접전 막판 성공률 보정으로 쓴다 */
  const g7 = S.poOn && S.poGi === 7, pl = S.poPlan || {}; let c = X.C.clo ? .2 : 0; if (g7 && pl[t] && pl[t].g7) c = X.C.clo ? c * 1.5 + .05 : c - .05; return .5 * X.sk.clu + c;
}
function tacClutch(S, h, a, ph, pa, ctx) {   /* 3점 차 이내 접전: 감독 클러치 운영 + 클로저 → 승부 */
  if (Math.abs(ph - pa) > 3) return [ph, pa, false, false]; S.gn = (S.gn || 0) + 1;
  const d = tacCl(S, ctx.H, h) - tacCl(S, ctx.A, a) + .06;
  const pH = clamp(.5 + d * .6, .3, .7), hw = hrand(hsalt(), 'clutch', G.year, S.day, h, a, S.gn) < pH;
  const flip = hw !== ph > pa; if (flip) [ph, pa] = [pa, ph]; return [ph, pa, true, flip];
}
function tacAfter(S, h, a, ph, pa, close, ctx) {   /* 관측 기록: 접전 성적·우리 전술별 성적 */
  const w = ph > pa ? h : a, l = w === h ? a : h; if (close && !S.poOn) { S.close = S.close || {}; (S.close[w] = S.close[w] || [0, 0])[0]++; (S.close[l] = S.close[l] || [0, 0])[1]++; }
  const u = G.user; if (u == null || (h !== u && a !== u) || S.poOn) return; const T = ensureTac(), o = h === u ? ctx.H.o : ctx.A.o, k = `${G.year}|${o.off}|${o.def}`;
  const L = T.log[k] = T.log[k] || { y: G.year, off: o.off, def: o.def, g: 0, w: 0, pf: 0, pa: 0 }; L.g++; if (w === u) L.w++; L.pf += h === u ? ph : pa; L.pa += h === u ? pa : ph;
  for (const key of Object.keys(T.log)) if (T.log[key].y < G.year - 2) delete T.log[key];
}
function tacBox(S, t) {   /* boxFor 분배 보정(난수 호출 수 불변) */
  const o = tacOf(t), lk = S && S.poOn && S.poLock ? S.poLock[t] || null : null, g7 = S && S.poOn && S.poGi === 7 && S.poPlan && S.poPlan[t] && S.poPlan[t].g7;
  return { lockId: lk, g7: !!g7, g7all: !!(S && S.poOn && S.poGi === 7), iso: o.off === 'iso' ? 1.08 : 1, flat: o.off === 'motion' || o.off === 'prince' ? .85 : 1, ast: o.off === 'motion' || o.off === 'prince' ? 1.08 : o.off === 'iso' ? .92 : 1, big: o.off === 'post' ? 1.25 : 1, sh: o.off === 'space' ? 1.1 : 1 };
}
const tacInjMul = t => { if (!G.S || G.phase !== 'reg') return 1; const o = tacOf(t); return (o.pace === 'fast' ? 1.05 : 1) * (o.def === 'blitz' ? 1.03 : 1); };
const PO_GMPG = [38, 36, 34, 32, 30, 26, 24, 20, 0, 0];   /* 플레이오프 기본 로테이션 8명(합 240) */
/* 플레이오프 단축 로테이션: 정규시즌 10명(P.GMPG) → 감독마다 7~9명. 유형 경향 + 감독별 고정 해시(같은 감독은 매년 비슷하게 돌린다).
   선수 조련가·데이터 분석가는 길게(9), 베테랑 멘토·공격 전술가는 짧게(7) 돌리는 편 — 설계 추정. 출전 시간 틀(합 240)도 설계 추정. */
const PO_ROT = { 7: [40, 38, 37, 35, 33, 30, 27, 0, 0, 0], 8: PO_GMPG, 9: [37, 35, 33, 31, 29, 25, 22, 16, 12, 0] };
function poDepth(t) { const x = stfOf(t, 'hc'), b = { '선수 조련가': 8.8, '데이터 분석가': 8.5, '시스템 코치': 8, '수비 설계자': 8, '베테랑 멘토': 7.5, '공격 전술가': 7.5 }[x && x.arch]; return clamp(Math.round((b == null ? 8 : b) + (hrand('podep', x ? x.id : 't' + t) - .5) * 1.4), 7, 9); }
const poGMPG = t => PO_ROT[poDepth(t)];
const poDepthWord = n => n <= 7 ? '7명 — 주전 위주로 짧게' : n === 8 ? '8명' : '9명 — 벤치까지 길게';
function tacPlanRefresh(S, a, b) {   /* 경기마다: GM 직접 지정인 우리 팀은 현재 플랜을 다시 읽고, 잠금 대상(상대 득점 1위)을 다시 정한다 */
  const u = G.user; S.poPlan = S.poPlan || {}; for (const [t, o] of [[a, b], [b, a]]) if (t === u && ensureTac().mode === 'gm') S.poPlan[t] = poPlanOf(S, t, o);
  S.poLock = {}; for (const [t, o] of [[a, b], [b, a]]) if (S.poPlan[t] && S.poPlan[t].lock) { const A = poAce(S, o); if (A) S.poLock[o] = A.p.id; }
}
function tacSeriesStart(S, a, b) { S.poAdj = {}; S.poTac = {}; S.poSw = {}; S.poPlan = {}; S.poLock = {};
  if (a == null) return; for (const [t, o] of [[a, b], [b, a]]) { const p = S.poPlan[t] = poPlanOf(S, t, o); if (p.lock) { const A = poAce(S, o); if (A) S.poLock[o] = A.p.id; } } }
function tacSeriesGame(S, w, l, a, b, wa, wb, gi) { S.poAdj = S.poAdj || {}; S.poAdj[w] = 0; S.poAdj[l] = .3 * coachSk(stfOf(l, 'hc')).adj;   // 진 팀 감독의 다음 경기 조정
  if (a == null) return; const lw = l === a ? wa : wb, ll = l === a ? wb : wa;   /* 룰: 시리즈 2패 이후 전술 전환 — 2패째에 뒤지고 있으면 감독이 다음 공격 전술로 바꾼다(한 번) */
  if (ll === 2 && lw < 2 && !(S.poSw || {})[l] && (S.poPlan[l] || {}).sw2 !== false) { const x = stfOf(l, 'hc'), C = tacComp(tacRotOf(S, l)), cur = tacOf(l).off, sk = coachSk(x);
    const to = Object.keys(TAC_OFF).filter(k => k !== cur).sort((p, q) => tacFitOff(C, q) * coachMast(x, 'off', q) - tacFitOff(C, p) * coachMast(x, 'off', p))[0];
    const good = hrand(hsalt(), 'posw', G.year, S.pgn, l) < .5 + .8 * (sk.adj - .5); S.poSw[l] = { from: cur, to, gi: gi + 1, eff: good ? .06 : -.06 }; S.poTac[l] = { off: to }; } }
function tacSeriesEnd(S, res) { res.plan = S.poPlan; res.sw = Object.keys(S.poSw || {}).length ? Object.fromEntries(Object.entries(S.poSw).map(([t, v]) => [t, { from: v.from, to: v.to, gi: v.gi }])) : undefined; res.lock = Object.keys(S.poLock || {}).length ? S.poLock : undefined; S.poTac = S.poSw = S.poPlan = S.poLock = null; }

// ── 플레이오프 게임 플랜 (룰_경기엔진 '플레이오프 전술 조정': 에이스 잠금·7차전 클러치·2패 뒤 전술 전환·홈/원정) ──
function poAce(S, t) {   /* 상대 1옵션 = 로테이션 8명 중 이번 시즌 평균 득점 1위(공개 기록), 득점 비중 */
  const R = tacRotOf(S, t), f = p => p.ss && p.ss.g ? p.ss.pts / p.ss.g : 0, tot = R.reduce((q, p) => q + f(p), 0), p = R.slice().sort((x, y) => f(y) - f(x))[0];
  return p && tot ? { p, sh: f(p) / tot, ppg: f(p) } : null;
}
function poLockGain(S, X, t, o) {   /* t가 o의 에이스를 잠글 때 o 전력 감소(strength 단위): 득점 비중이 클수록 이득, 고른 팀 상대로는 손해(팀 수비 집중 소모) */
  const p = (S.poPlan || {})[t]; if (!p || !p.lock) return 0; const A = poAce(S, o); if (!A) return 0; return clamp(1.6 * (A.sh - .2), -.08, .2) * (.8 + .4 * X.sk.def);
}
function poPlanOf(S, t, o) {   /* GM 직접 지정이면 우리 계획, 아니면 감독 판단(역량이 낮으면 판단이 어긋난다) */
  if (t === G.user && ensureTac().mode === 'gm') { const p = G.poPlan || {}; return { lock: !!p.lock, g7: !!p.g7, sw2: p.sw2 !== false, by: 'gm' }; }
  const x = stfOf(t, 'hc'), q = x ? x.q : .3, sk = coachSk(x), A = poAce(S, o), C = tacComp(tacRotOf(S, t));
  const lock = !!A && A.sh + (hrand('plk', x ? x.id : '-', o, G.year) - .5) * (1 - q) * .12 > .24 + (x && x.arch === '수비 설계자' ? -.02 : 0);
  const g7 = !!(x && (x.arch === '공격 전술가' || tacOf(t).off === 'iso' || (C.clo && sk.clu > .55)) && x.arch !== '시스템 코치' && x.arch !== '데이터 분석가');
  return { lock, g7, sw2: true, by: 'coach' };
}
function poNextOpp(u) {   /* 아직 치르지 않은 다음 플레이오프 라운드의 우리 상대(대진이 정해졌을 때만) */
  const P = G.po; if (G.phase !== 'po' || !P || P.ran == null || P.ran > 3) return null; const r = P.ran;
  if (P.mode === 'day') { const L = P.series.find(z => z.live && (z.a === u || z.b === u)); if (L) return { opp: L.a === u ? L.b : L.a, r: L.round, gi: L.games.length + 1, live: L };
    if (P.series.some(z => z.round === r)) return null; }
  if (r === 3) return P.fin.length === 2 && P.fin.includes(u) ? { opp: P.fin[0] === u ? P.fin[1] : P.fin[0], r } : null;
  for (const c of ['E', 'W']) for (const [a, b] of P.br[c] || []) if (a === u || b === u) return { opp: a === u ? b : a, r }; return null;
}
const poShareWord = sh => sh >= .27 ? '한 선수 의존이 큰 팀' : sh >= .22 ? '1옵션 비중이 보통인 팀' : '득점이 고른 팀';
function poPlanSet(k, v) {   /* GM 직접 지정일 때만. 이미 치른 라운드는 바뀌지 않는다 */
  if (ensureTac().mode !== 'gm') return { ok: false, msg: '전술 권한이 감독에게 있습니다 — 플레이오프 게임 플랜도 감독이 정합니다.' }; if (!['lock', 'g7', 'sw2'].includes(k)) return { ok: false, msg: '알 수 없는 항목' };
  G.poPlan = G.poPlan || { lock: false, g7: false, sw2: true }; G.poPlan[k] = !!v; return { ok: true, msg: '저장 — 다음 플레이오프 경기부터 적용됩니다.' };
}

// ── GM 권한·감독 의견 ──
function tacSetMode(mode) {
  const T = ensureTac(), u = G.user, x = stfOf(u, 'hc'); if (!['coach', 'gm'].includes(mode)) return { ok: false, msg: '알 수 없는 방식' };
  if (mode === T.mode) return { ok: true, msg: '변경 없음' }; const prev = tacOf(u);
  T.mode = mode; if (mode === 'gm') { T.set = T.set || { off: prev.off, def: prev.def, pace: prev.pace }; }
  else { const n = coachChoice(u), ch = T.chg[u] = T.chg[u] || {}; if (n.off !== prev.off) ch.off = tacClock(); if (n.def !== prev.def) ch.def = tacClock(); }
  let note = '';
  if (mode === 'gm' && x && x.auto && x.team === u && T.broke !== x.id + '|' + G.year) { T.broke = x.id + '|' + G.year; cTrust(x, -3, '전술 권한을 보장해 놓고 단장이 직접 전술을 정했다'); hsAdd(u, 5); note = ` — ${x.name} 감독: "부임할 때 전술은 제게 맡긴다고 하셨습니다." (약속 위반, 관계 악화)`; }
  else if (mode === 'gm' && x) cTrust(x, -.5, null); else if (mode === 'coach' && x) cTrust(x, +.5, null);
  return { ok: true, msg: (mode === 'gm' ? '전술: GM 직접 지정' : '전술: 감독에게 위임') + note };
}
function tacSet(kind, val) {
  const T = ensureTac(), u = G.user; if (T.mode !== 'gm') return { ok: false, msg: '전술을 직접 정하려면 먼저 GM 직접 지정으로 바꾸세요' };
  const D = kind === 'off' ? TAC_OFF : kind === 'def' ? TAC_DEF : kind === 'pace' ? TAC_PACE : null; if (!D || !D[val]) return { ok: false, msg: '알 수 없는 전술' };
  if (T.set[kind] === val) return { ok: true, msg: '변경 없음' }; T.set = Object.assign({}, T.set, { [kind]: val }); if (kind !== 'pace') { const ch = T.chg[u] = T.chg[u] || {}; ch[kind] = tacClock(); }
  return { ok: true, msg: `${kind === 'off' ? '공격' : kind === 'def' ? '수비' : '템포'}: ${D[val]}${kind !== 'pace' && G.phase === 'reg' ? ' — 선수들이 익히는 데 10경기쯤 걸립니다' : ''}` };
}
const fitWords = f => f >= .45 ? '잘 맞음' : f >= .1 ? '무난' : f >= -.25 ? '애매' : '맞지 않음';
function tacFitView(x, t, kind, s, C) {   /* 감독의 눈으로 본 적합도(역량 낮으면 어긋남) — 화면에는 말로만 */
  const f = kind === 'off' ? tacFitOff(C, s) : tacFitDef(C, s); return x ? f + (hrand('cfit', x.id, t, G.year, kind, s) - .5) * (1 - x.q) * .9 : f;
}
function tacWhy(kind, s, C) {   /* 적합도 근거: 공개 아키타입으로 이름을 든다 */
  const nm = p => p ? p.name : null, cnt = k => C.R.filter(p => TS[k].has(p.arch)).length;
  if (kind === 'off') return s === 'iso' ? (C.isoTop ? `${C.isoTop.name} 같은 1대1 득점원이 있습니다` : '공을 맡길 1대1 에이스가 안 보입니다')
    : s === 'pnr' ? `${C.hand ? `볼핸들러 ${nm(C.hand)}` : '믿을 볼핸들러가 없고'}${C.scr ? `, 스크리너 ${nm(C.scr)}` : ', 스크린 뒤 마무리할 빅맨이 없습니다'}`
    : s === 'post' ? (C.postTop ? `${C.postTop.name}에게 포스트에서 공을 줄 수 있습니다` : '포스트에서 버틸 공격수가 없습니다')
    : s === 'space' ? `로테이션 슈터 ${cnt('sh')}명` : s === 'motion' ? `패스 감각 좋은 선수 ${cnt('iq')}명, 슈터 ${cnt('sh')}명` : `패스 감각 좋은 선수 ${cnt('iq')}명${C.isoTop ? `, 다만 ${C.isoTop.name}의 1대1이 묻힐 수 있습니다` : ''}`;
  return s === 'drop' || s === 'zone' ? (C.rim ? `림을 지킬 ${C.rim.name}이(가) 있습니다` : '림을 지킬 빅맨이 없습니다') + (s === 'zone' ? (cnt('dw') < 2 ? ', 윙 수비가 약한 걸 존으로 가릴 수 있습니다' : `, 윙 수비수 ${cnt('dw')}명이면 굳이 존이 아니어도 됩니다`) : '')
    : s === 'switch' ? `윙 수비수 ${cnt('dw')}명${C.slowBig ? `, ${C.slowBig.name}은(는) 스위치에서 느립니다` : ''}` : s === 'blitz' ? `윙 수비수 ${cnt('dw')}명${C.rim ? `, 뒤를 ${C.rim.name}이(가) 받칩니다` : ', 뒤를 받칠 림 프로텍터가 없습니다'}` : `윙 수비수 ${cnt('dw')}명`;
}
function tacOpinion(t) {   /* 우리 감독의 현재 전술 의견(대화 엔진식 근거 문장) */
  const x = stfOf(t, 'hc'), o = tacOf(t), C = tacComp(tacRotOf(G.S, t)), out = [];
  if (!x) return ['감독이 공석입니다 — 코치진이 기본 전술(모션·맨투맨)로 운영합니다.'];
  for (const kind of ['off', 'def']) { const s = o[kind], v = tacFitView(x, t, kind, s, C), m = coachMast(x, kind, s), D = kind === 'off' ? TAC_OFF : TAC_DEF;
    const alt = Object.keys(D).filter(z => z !== s).map(z => ({ z, v: tacFitView(x, t, kind, z, C) * .35 * coachMast(x, kind, z) })).sort((a, b) => b.v - a.v)[0];
    let line = `${D[s]}: ${v >= .1 ? '지금 로스터에 맞는다고 봅니다' : v >= -.25 ? '썩 맞지는 않지만 해볼 만합니다' : '이 로스터로는 무리라고 봅니다'} — ${tacWhy(kind, s, C)}.`;
    if (m < .55) line += ` 솔직히 저는 이 전술이 익숙하지 않습니다${x.arch === '시스템 코치' ? '(제 시스템이 아닙니다)' : ''}.`;
    if (alt && alt.v > v * .35 * m + .08) line += ` 저라면 ${D[alt.z]} 쪽입니다.`;
    out.push(line); }
  return out;
}
const tacPub = t => { const o = tacOf(t); return `${TAC_OFF[o.off]} · ${TAC_DEF[o.def]} · 템포 ${TAC_PACE[o.pace]}`; };   // 경기에서 드러나는 전술(관측)

// ── 감독 면접·협상 ──
const IV_MAX = 3;
function ivState() { const S = ensureStaff(); if (!S.iv || S.iv.y !== G.year) S.iv = { y: G.year, n: 0, done: {}, neg: {} }; return S.iv; }
const hcCand = id => { const S = ensureStaff(); return S.fa.find(x => x.id === id && x.role === 'hc') || null; };
function hcDemand(x) {   /* 공개 조건: 요구 연봉(2026-27 M$)·기간·전술 권한 */
  const yrs = x.age >= 64 ? 2 : x.age >= 56 ? 3 : 4, auto = x.arch === '시스템 코치' || (x.pub >= .7 && hrand('cauto', x.id) < .6) || (x.arch === '데이터 분석가' && hrand('cauto', x.id) < .4);
  const rival = x.pub >= .6 && hrand('crival', x.id, G.year) < .5;
  return { sal: +(stfAsk(x) * (rival ? 1.1 : 1)).toFixed(2), yrs, auto, rival };
}
function hcInterview(id) {
  const x = hcCand(id); if (!x) return { ok: false, msg: '후보를 찾을 수 없습니다' }; if (!stfCanHireRole('hc')) return { ok: false, msg: '감독 면접은 오프시즌(드래프트~프리시즌)이나 감독 공석·대행 체제일 때만 할 수 있습니다' };
  const iv = ivState(); if (iv.done[id]) return { ok: true, iv: iv.done[id] }; if (iv.n >= IV_MAX) return { ok: false, msg: `이번 시즌 면접은 ${IV_MAX}명까지입니다` };
  const u = G.user, pr = coachPref(x), C = tacComp(tacRotOf(G.S, u)), dm = hcDemand(x);
  const bestBy = (kind, D) => Object.keys(D).map(s => ({ s, v: tacFitView(x, u, kind, s, C) })).sort((a, b) => b.v - a.v)[0].s;
  const bo = bestBy('off', TAC_OFF), bd = bestBy('def', TAC_DEF), core = G.teams[u].slice().sort((a, b) => cView(x, b) - cView(x, a))[0];
  const phil = { '공격 전술가': '공격은 설계가 전부라고 생각합니다. 상대가 뭘 하든 우리 공격으로 답을 찾겠습니다.', '수비 설계자': '우승은 수비로 합니다. 수비 원칙부터 세우겠습니다.', '선수 조련가': '선수가 크면 팀이 큽니다. 젊은 선수들에게 시간을 주겠습니다. 전술은 단순하게 갑니다.',
    '시스템 코치': '제 시스템이 있습니다. 선수들이 시스템을 익히면 결과는 따라옵니다. 다른 방식은 제 장점이 아닙니다.', '베테랑 멘토': '경기는 검증된 선수들이 이깁니다. 라커룸 질서와 경험을 중시합니다.', '데이터 분석가': '라인업과 슛 선택은 숫자로 결정합니다. 효율 낮은 슛은 줄이겠습니다.' }[x.arch];
  const rot = { '선수 조련가': '어린 선수에게 기회를 넓게 주는 편입니다.', '베테랑 멘토': '로테이션은 베테랑 위주로 짧게 가져갑니다.', '데이터 분석가': '출전 시간은 라인업 기록으로 정합니다.' }[x.arch] || '성적이 나는 쪽으로 로테이션을 정합니다.';
  const ref = clamp(x.q + (hrand('cref', x.id, u, G.year) - .5) * .35, 0, 1), refW = ref >= .72 ? '"전술 준비가 철저하고 경기 중 판단이 빠르다"는 평' : ref >= .5 ? '"무난하게 팀을 꾸린다"는 평' : ref >= .3 ? '"준비는 성실하지만 경기 중 대응이 아쉽다"는 평' : '"선수단 장악이 약했다"는 평';
  const out = { id, name: x.name, arch: x.arch, age: x.age,
    a: [['철학', phil], ['주력 전술', `공격은 ${pr.off.map(s => TAC_OFF[s]).join('·')}, 수비는 ${pr.def.map(s => TAC_DEF[s]).join('·')}, 템포는 ${{ slow: '느린 템포', mid: '보통 템포', fast: '빠른 템포' }[pr.pace]}를 선호합니다.${x.arch === '시스템 코치' ? ' 제 시스템 밖에서는 자신 없습니다.' : ''}`],
      ['우리 로스터 진단', `공격은 ${TAC_OFF[bo]}이 맞다고 봅니다 — ${tacWhy('off', bo, C)}. 수비는 ${TAC_DEF[bd]} — ${tacWhy('def', bd, C)}. 팀의 중심은 ${core ? core.name : '—'}입니다.`],
      ['기용 성향', rot], ['전 소속 관계자 평판 조회', `${x.car.length ? refW : '감독 경력이 없어 조회할 곳이 적습니다 — ' + refW}. (조회는 리그 평판보다 실제에 가깝지만 말일 뿐입니다)`],
      ['조건', `연 ${mon(dm.sal * price(G.year))} × ${dm.yrs}년${dm.auto ? ', 전술 권한 보장을 원합니다' : ''}.${dm.rival ? ' 다른 구단과도 이야기하고 있다고 합니다.' : ''}`]] };
  iv.n++; iv.done[id] = out; cTrust(x, +.5, `${teamName(u)} 단장과 감독 면접을 했다`); return { ok: true, iv: out };
}
function hcOffer(id, sal, yrs, auto) {   /* sal: 현재 달러 M$ */
  const x = hcCand(id); if (!x) return { ok: false, msg: '후보를 찾을 수 없습니다' }; if (!stfCanHireRole('hc')) return { ok: false, msg: '지금은 감독을 선임할 수 없습니다' };
  const iv = ivState(); if (!iv.done[id]) return { ok: false, msg: '먼저 면접을 보세요(조건 협상은 면접한 후보와만)' };
  if (x.decl === G.year) return { ok: false, msg: `${x.name}은(는) 이미 협상을 끝냈습니다` };
  const k = price(G.year), s0 = +sal / k; yrs = +yrs; auto = !!auto; if (!(s0 > 0) || !(yrs >= 1 && yrs <= 5)) return { ok: false, msg: '연봉과 기간(1~5년)을 확인하세요' };
  if (s0 > STF_SAL.hc[1] * 1.3) return { ok: false, msg: `감독 연봉 상한(연 ${mon(STF_SAL.hc[1] * 1.3 * k)})을 넘습니다` };
  const dm = hcDemand(x), u = G.user, W = G.wins && G.wins[u] != null ? G.wins[u] : 41, n = iv.neg[id] = (iv.neg[id] || 0) + 1;
  let floor = dm.sal * (.8 + .12 * x.pub) * (dm.rival ? 1.06 : 1) * (dm.auto && !auto ? 1.15 : 1) * (W < 30 && x.pub >= .6 ? 1.08 : 1);
  if (yrs < dm.yrs - 1) floor *= 1.1; if (yrs > dm.yrs + 1) floor *= .97;
  if (s0 + 1e-9 >= floor) { const r = stfHire('hc', id, { sal: +s0.toFixed(2), yrs, auto }); if (r.ok) r.msg = `${x.name} 감독 선임 — 연 ${mon(s0 * k)} × ${yrs}년${auto ? ' · 전술 권한 보장' : ''}`; return r; }
  if (n >= 3) { x.decl = G.year; cTrust(x, -1, `${teamName(u)}과의 감독 협상이 결렬됐다`); return { ok: false, end: true, msg: `${x.name}: "조건이 맞지 않는 것 같습니다. 다른 길을 찾겠습니다." — 협상 결렬` }; }
  const gap = (floor - s0) / floor, why = dm.auto && !auto ? ' 무엇보다 전술을 제가 책임질 수 없다면 이 자리를 맡기 어렵습니다.' : yrs < dm.yrs - 1 ? ' 기간이 너무 짧습니다 — 제 방식이 자리 잡을 시간이 필요합니다.' : '';
  return { ok: false, msg: `${x.name}: "${gap > .15 ? '기대와 거리가 꽤 있습니다.' : '조금만 더 맞춰 주시면 좋겠습니다.'}${why}" (남은 협상 ${3 - n}번)` };
}
