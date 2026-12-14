'use strict';
/* 투웨이 계약 (룰_CBA재정 §66, 룰_시즌수상 플레이오프 자격)
   - 팀당 3명, 정규 15인 로스터·샐러리캡 밖(G.tw). 연봉 $601,600(2026-27) × 물가.
   - NBA 정규시즌 50경기 한도(현역 명단 등록일 기준, 45경기 경고), 플레이오프 출전 불가.
   - NBA에 콜업되지 않은 날은 G리그 경기(약 50경기)를 뛴다: 관측 기록(게임 내 시뮬 결과)만 화면에 보인다.
   - 오프시즌 성장: G리그·NBA 출전량에 따른 육성 보너스(25세 이하).
   - 정식 계약 전환(최저 연봉 2년, 정규 로스터 자리 필요)·방출·영입(경력 3년 이하 FA).
   - AI 구단: 빈 슬롯 채우기, 한도 도달·NBA 준비 선수 전환, 계약 만료 처리.
   모든 판단은 추정 OVR(est)과 관측 기록만 사용. 실제 OVR(ovr)은 경기·G리그 결과를 만드는 엔진 내부에서만 쓰인다.
   market.js 다음, logos.js 앞에 로드. */
const TW_MAX = 3, TW_GAMES = 50, TW_WARN = 45, TW_SIGN_LAST = 63, TW_U15 = 90;   // 63번째 라운드 ≈ 3월 초 (투웨이 계약 마감)
/* 출전 한도 (CBA Art. II §11(b)(ii)): 개막 전 계약 = 50경기, 시즌 중 계약 = 50 × 남은 정규시즌 날짜 비율(seasonFrac, 계약일 포함 / 174일, 반올림, 최소 1).
   정규 계약 선수가 15명 미만인 날의 경기(Under-Fifteen Game)는 팀의 투웨이 전원 합계 90경기까지 — 투웨이 1명 등록 = 1, 2명 = 2, 3명 = 3. 15명을 채우면 다시 개인 한도만 */
const twLimOf = p => p.twLimY === G.year && p.twLim ? p.twLim : TW_GAMES;
const twU15 = (S, t) => (S && S.u15 && S.u15[t]) || 0;
const twSal = (y = G.year) => .6016 * price(y);
const twOf = t => (G && G.tw && G.tw[t]) || [];
const yosOf = p => p.real && p.real.yos != null ? p.real.yos + G.year : Math.max(0, G.year - p.draftYear - 1);   // 이전 시즌 수 (이번 시즌 제외)
// 투웨이 계약 처리는 주 난수열을 건드리지 않도록 별도 시드로 (기존 리그 생성·경기 결과 보존)
function twRng(key, fn) { const s0 = RNG.s; RNG.s = (Math.floor(hrand('tw', key) * 4294967296) | 0) || 1; try { return fn(); } finally { RNG.s = s0; } }

function ensureTW() {
  if (!G) return; G.tw = G.tw || {};
  for (let t = 0; t < 30; t++) { const L = G.tw[t] = G.tw[t] || [];
    for (const p of L) { p.tw = true; p.team = t; if (p.twYears == null) p.twYears = Math.max(1, p.years || 1); if (!p.twMode) p.twMode = 'auto'; p.twG = p.twG || 0; } }
}
// 영입 가능 여부 (다음 시즌 기준이면 next=1)
const twEligible = (p, next = 0) => !p.tw && p.team == null && yosOf(p) + next <= 3 && p.age + next <= 26;
const twMinStd = t => { const R = G.teams[t]; return R.length ? Math.min(...R.map(p => p.est)) : 0; };

// ── 경기: 정규 로스터 가용 인원이 13명 미만이면 자동 콜업, '콜업 고정' 선수는 항상 대기 명단에 ──
function twActive(S, t, n) {
  if (!G.tw || S !== G.S || G.phase !== 'reg' || S.day >= 82) return [];
  const L = twOf(t).filter(p => !S.inj[p.id] && (p.twG || 0) < twLimOf(p) && p.twMode !== 'down').sort((a, b) => b.est - a.est);
  const up = L.filter(p => p.twMode === 'up'); let out = up.concat(L.filter(p => p.twMode !== 'up').slice(0, Math.max(0, 13 - n - up.length)));
  if (G.teams[t].length < 15) out = out.slice(0, Math.max(0, TW_U15 - twU15(S, t)));   // 15명 미만 날: 합계 90경기 한도 남은 만큼만
  return out;
}
// boxFor에서 실제로 출전시간을 받은 투웨이 선수 (기록용). 50경기 한도는 '현역 명단(액티브) 등록일' 기준 (2023 CBA) — twDay에서 센다
function twPlayed(p, S) { p.twMin = S.day; }

// G리그 한 경기 (관측 기록). 결과는 선수·날짜 해시로 결정 — 주 난수열 불변
function glGame(p, d) {
  const r = k => hrand(p.id, k, G.year, d), nrm = k => (r(k + 1) + r(k + 2) + r(k + 3) + r(k + 4) - 2) * 1.73;
  const lvl = p.ovr - 62, min = clamp(30 + 4 * nrm('m'), 16, 42), f = min / 30;
  const pts = Math.max(0, Math.round((8 + .9 * lvl + (p.usgVis - .18) * 70) * f * (1 + .25 * nrm('p'))));
  const big = BIGS.has(p.arch), gd = GUARDS.has(p.arch);
  const reb = Math.max(0, Math.round((big ? 8 : gd ? 3.5 : 5) * (1 + lvl * .02) * f * (1 + .3 * nrm('r'))));
  const ast = Math.max(0, Math.round((gd ? 5.5 : big ? 1.5 : 2.5) * (1 + lvl * .02) * f * (1 + .35 * nrm('a'))));
  const g = p.gl = p.gl || { g: 0, min: 0, pts: 0, reb: 0, ast: 0 }; g.g++; g.min += min; g.pts += pts; g.reb += reb; g.ast += ast;
}
const glLine = g => g && g.g ? `${g.g}경기 ${(g.pts / g.g).toFixed(1)}점 ${(g.reb / g.g).toFixed(1)}리바 ${(g.ast / g.g).toFixed(1)}어시` : '기록 없음';
// 'NBA 준비' 판정 (룰 §66-C: 10경기마다 G리그 기록 검토. 원문 기준 PTS 15+·AST 5+·FG% 48%+ 중 FG%는 아직 기록하지 않아 득점·리바·어시로 대체)
function twReadyCheck(p, t) {
  const g = p.gl; if (!g || g.g % 10 || p.twReady === G.year) return; const pp = g.pts / g.g, rp = g.reb / g.g, ap = g.ast / g.g;
  if (!(pp >= 18 || (pp >= 15 && (ap >= 5 || rp >= 9)))) return; p.twReady = G.year;
  if (t === G.user) addMsg({ from: '코치진', title: `G리그 보고: ${p.name}, NBA 준비`, body: `${p.name}(투웨이)의 G리그 기록: ${glLine(g)}.\n코치진은 NBA 로테이션에서 쓸 수 있는 단계라고 봅니다. 로스터 화면에서 정식 계약 전환이나 '콜업 고정'을 검토하세요.\n(기록은 게임 내 G리그 시뮬 결과입니다.)` });
}
function twAfterNba(p, t) {
  if (t !== G.user) return; const ss = p.ss, ppg = ss && ss.g ? ss.pts / ss.g : 0, lim = twLimOf(p);
  if (p.twG === lim - 5) addMsg({ from: '운영팀', title: `⚠️ ${p.name} 투웨이 출전 한도 5경기 남음`, body: `NBA 출전 ${p.twG}/${lim}경기. ${lim}경기를 채우면 정식 계약으로 전환하지 않는 한 남은 정규시즌은 G리그에서만 뛸 수 있습니다.` });
  if (p.twG === lim) addMsg({ from: '운영팀', title: `${p.name} 투웨이 출전 한도 도달`, body: `NBA 출전 ${lim}경기를 채웠습니다. 남은 정규시즌에 NBA 경기에 나서려면 정식 계약 전환(정규 로스터 자리 필요)이 필요합니다. 전환하지 않으면 G리그에서만 뜁니다.` });
  if (p.twG >= 20 && ppg >= 12 && p.twBreak !== G.year) { p.twBreak = G.year;
    addMsg({ from: '코치진', title: `📈 ${p.name}, 투웨이 이상의 활약`, body: `NBA ${ss.g}경기 평균 ${ppg.toFixed(1)}점 ${(ss.reb / ss.g).toFixed(1)}리바 ${(ss.ast / ss.g).toFixed(1)}어시. 투웨이 계약 이상의 활약입니다. 정식 계약 전환을 검토할 만합니다.` }); }
}
// 하루 진행 (playDay 마지막, S.day 증가 전)
function twDay(S) {
  const d = S.day; if (G.tw) {
  for (let t = 0; t < 30; t++) { const act = twActive(S, t, glaAct(S, G.teams[t].filter(q => !S.inj[q.id])).filter(q => !(S.dnp && S.dnp[q.id])).length);   /* 그날 휴식(load.js)도 빼야 엔진 activeOf와 같은 콜업 */
   for (const p of act) { p.twG = (p.twG || 0) + 1; p.twDay = d; }
   if (act.length && G.teams[t].length < 15) { S.u15 = S.u15 || {}; const b = twU15(S, t); S.u15[t] = b + act.length;
     if (t === G.user && b < TW_U15 - 10 && S.u15[t] >= TW_U15 - 10) addMsg({ from: '운영팀', title: `⚠️ 투웨이 합계 출전 ${S.u15[t]}/${TW_U15}`, body: `정규 계약 선수가 15명 미만인 날에는 투웨이 선수들의 NBA 출전이 팀 합계 ${TW_U15}경기로 묶입니다(현재 ${S.u15[t]}경기). 한도를 다 쓰면 15번째 정규 선수를 채우기 전까지 투웨이를 콜업할 수 없습니다.` });
     if (t === G.user && b < TW_U15 && S.u15[t] >= TW_U15) addMsg({ from: '운영팀', title: '투웨이 합계 출전 한도 도달', body: `정규 로스터 15명 미만 경기의 투웨이 합계 출전 ${TW_U15}경기를 모두 썼습니다. 15번째 정규 선수를 채우면(정식 전환·FA 영입) 다시 선수별 한도 안에서 콜업할 수 있습니다.` }); }
   for (const p of twOf(t)) {
    if (p.twDay === d) { twAfterNba(p, t); continue; }
    if (S.inj[p.id]) continue;
    if (hrand(p.id, 'glinj', G.year, d) < .00225) { const g = 1 + Math.floor(hrand(p.id, 'glinjg', G.year, d) * 10); S.inj[p.id] = { g, txt: 'G리그 경기 중 부상' }; if (t === G.user) say(`[부상] ${p.name}(투웨이) — G리그 경기 중 부상 (약 ${g}경기 결장)`, 'injury'); continue; }
    if (d < 8 || hrand(p.id, 'gl', G.year, d) >= .62) continue;   // G리그 일정: 11월~3월, 약 50경기
    glGame(p, d); twReadyCheck(p, t);
  } }
  }
  if (typeof glaDay === 'function') glaDay(S);   // 정규 계약 선수 G리그 파견(아래)
  /* 로스터를 바꾸는 일은 그날 콜업(투웨이 현역 등록일) 집계 뒤에 — 경기 때 명단과 같은 인원으로 센다 */
  if (typeof tdDay === 'function') tdDay(S);   // 10일 계약 만료 정리
  if (typeof boDay === 'function') boDay(S);   // 트레이드 마감 뒤 AI 바이아웃 시장
  if (!G.tw) return;
  if ((d % 7 === 6 || d === 78 || d === 80) && d < 82) for (let t = 0; t < 30; t++) if (t !== G.user) twAI(t);   // 주 1회 + 4월 첫 주(78)·정규시즌 막바지(80, 플레이오프 자격 마감 직전). 주 1회 판단일 76은 3월 31일이라 4월 판단일을 하나 더 둔다
}
/* AI 구단 정규 로스터 목표 인원 (룰_CBA재정 §66-I): 2025-26 개막 30팀 중 16팀이 15번째 자리를 비웠다(대부분 택스·에이프런 팀 — 최저 연봉 1명도
   택스 배율만큼 비싸고, 빈 자리가 있으면 투웨이 3명이 합계 90경기를 나눠 쓸 수 있다). 택스 근처 이상 = 90%, 그 아래 = 25% 확률로 14명 유지(팀·시즌 해시 — 주 난수 불변) */
function aiStdTarget(t, y = G.year) {
  const k = price(y), pay = payroll(t);
  const p = pay > P.AP2 * k ? 1 : pay > (P.TAX - 3) * k ? .9 : .25;
  return hrand('std15', y, t) < p ? 14 : 15;
}
const twIsTax = t => payroll(t) > (P.TAX - 3) * price(G.year);
/* AI 구단 시즌 중 판단 (주 1회, 룰 §66-I). 실제 2024-25 정식 전환 26건: 10~1월 4건, 2월 7건, 3월 9건, 4월 4건 —
   한도 도달·트레이드 마감 뒤 빈 자리·플레이오프 출전 자격(정식 계약만 가능)·다음 시즌 최저 연봉 2년 확보가 이유.
   ① 14명 미만이면 가장 나은 투웨이를 전환 ② 50경기 한도·NBA 준비 선수는 빈 자리가 있으면 전환(15명 미만 합계 90경기를 다 쓴 팀은 2월부터 같은 이유로 전환 — 그 전에는 투웨이 없이 버틴다) ③ 2월 이후 빈 자리는 쓸 만한 투웨이로 채운다
   (택스 팀은 더 늦게·덜) ④ 마감 뒤 만료 직전 최저 연봉 선수보다 확실히 나은 투웨이는 그 선수를 방출하고 전환 ⑤ 비운 투웨이 슬롯은 3월 초까지 다시 채운다.
   판단은 추정 OVR(est)만. 주 난수 불변(해시) */
function twAI(t) {
  const R = G.teams[t], d = G.S ? G.S.day : 0, tax = twIsTax(t), h = k => hrand('twai', k, G.year, t, d);
  for (const p of twOf(t).slice().sort((a, b) => b.est - a.est)) {
    if (R.length >= 15) break;
    const lo = twMinStd(t), lim = (p.twG || 0) >= twLimOf(p) || (d >= 49 && R.length < 15 && twU15(G.S, t) >= TW_U15), rdy = p.twReady === G.year;
    let want = R.length < 14 || ((lim || rdy) && p.est >= lo - 1 && (d >= 80 || h('lim' + p.id) < .3));   // 한도에 닿아도 바로 전환하지 않고 쉬게 두다가 플레이오프 명단 마감 전에 전환하는 경우가 많다(주마다 30%, 마지막 판단일엔 전환)
    if (!want && d >= 14 && p.est >= lo - 3 && (p.age <= 25 || p.est >= lo)) {   // 2월 ≈ 49번째 경기일, 3월 ≈ 62, 4월 ≈ 77(tdCal 77 = 4월 1일). 막바지 확률은 4월부터 — 택스 팀은 일할 최저 연봉이 가장 싼 4월에 전환
      const pr = d >= 80 ? .85 : d >= 77 ? (tax ? .12 : .2) : d >= 62 ? (tax ? .03 : .06) : d >= 49 ? (tax ? .04 : .12) : p.est >= lo ? (tax ? .01 : .03) : 0;   // 택스 팀은 일할 최저 연봉이 가장 싼 막바지에
      want = h('late' + p.id) < pr; }
    if (want) twConvert(t, p.id, true);
  }
  if (d >= 28 && R.length >= 15 && typeof cutPlayer === 'function') {
    const best = twOf(t).slice().sort((a, b) => b.est - a.est)[0], k = price(G.year);
    const c = R.filter(q => !q.td && q.years <= 1 && isMinSal(q, G.year) && !(q.rookie && q.pick && q.pick <= 30) && !(G.S.inj && G.S.inj[q.id] && G.S.inj[q.id].g > 20)).sort((a, b) => a.est - b.est)[0];
    if (best && c && best.est >= c.est + (d >= DEADLINE_DAY ? 1.5 : 3) && h('cut') < (d >= DEADLINE_DAY ? .3 : .08)) { cutPlayer(t, c, { kind: 'cut' }); twConvert(t, best.id, true); }
  }
  tdAI(t);   // 10일 계약 (1월 5일부터)
  if (d < TW_SIGN_LAST && twOf(t).length < TW_MAX && h('refill') < .5) {
    const c = G.fa.filter(p => twEligible(p) && p.est < 75 && !p.slHold && !(p.ss && p.ss.g)).sort((a, b) => b.est - a.est)[0];   // 시즌 중 투웨이 영입은 주로 G리그·미계약 선수(이번 시즌 NBA 출전 없는 선수)
    if (c) twSign(t, c.id);
  }
  /* 투웨이 교체: 슬롯이 다 찼고, G리그·미계약 선수 중 지금 투웨이보다 확실히 나은 선수가 있으면 가장 처지는 투웨이를 풀고 바꾼다.
     실제 구단은 시즌 중 투웨이를 자주 갈아 끼운다 — 2024-25 한 시즌 NBA 경기에 나선 선수 569명(게임은 약 545명, 차이 대부분이 투웨이·짧은 계약 선수) */
  if (d >= 7 && d < TW_SIGN_LAST && twOf(t).length >= TW_MAX && h('churn') < TW_CHURN) {
    const w = twOf(t).filter(p => p.twReady !== G.year && !(p.rookie && p.pick)).sort((a, b) => a.est - b.est)[0];
    const c = w && G.fa.filter(p => twEligible(p) && p.est < 75 && !p.slHold && !p.td && !(p.ss && p.ss.g) && !(p.twOut && p.twOut.t === t && p.twOut.y === G.year)).sort((a, b) => b.est - a.est)[0];   // 시즌 중 투웨이 영입과 같은 풀(이번 시즌 NBA 출전 없는 선수 — 투웨이 출전 한도는 계약 기준), 같은 팀이 이번 시즌 푼 선수 제외
    if (c && c.est >= w.est + TW_CHURN_GAP) { twRelease(t, w.id, true); w.twOut = { t, y: G.year }; twSign(t, c.id); }
  }
}
const TW_CHURN = .35, TW_CHURN_GAP = .5;

// ── 조작 ──
function twConvert(t, pid, force) {
  const L = twOf(t), p = L.find(q => q.id === pid), R = G.teams[t];
  if (!p) return { ok: false, msg: '투웨이 선수가 아닙니다.' };
  if (!force && (G.phase === 'po' || G.phase === 'draft')) return { ok: false, msg: '지금은 계약을 바꿀 수 없습니다.' };
  if (R.length >= 15) return { ok: false, msg: '정규 로스터가 가득 찼습니다(15명). 먼저 자리를 비우세요.' };
  /* 시즌 중 전환: 이번 시즌 연봉·캡 반영은 남은 정규시즌 날짜 비율만큼(일할, seasonFrac). 이 일할 금액이 그 계약의 이번 시즌 연봉이라 트레이드 매칭·방출 데드캡도 이 금액(트레이드 때 다시 일할하지 않음 — CBA Guide), 다음 시즌은 경력별 최저 연봉 (Hoops Rumors 일할 계산 해설: 계약 기간 일수 / 정규시즌 일수)
     계약 형태는 2025-26 실제 최저 연봉 전환 21건 비율(Hoops Rumors 2025-26 투웨이 전환 목록): 2년·2년 차 팀 옵션 62% / 1년(그대로 전환) 24% / 2년·2년 차 비보장 14%.
     우리 팀은 2년·2년 차 비보장(오프시즌에 데드캡 없이 정리 가능 — 직접 결정). 드래프트 직후 오프시즌 처리(twOffseasonGrow)는 다음 시즌 계약 */
  const cy = G.phase === 'draft' ? G.year + 1 : G.year, k = price(cy), d = G.phase === 'reg' && G.S ? Math.min(81, G.S.day) : 0, f = seasonFrac(d);
  const h = t === G.user ? .9 : hrand('twcvk', G.year, t, p.id), kind = h < .62 ? 'to' : h < .86 ? 'one' : 'ng', yrs = kind === 'one' ? 1 : 2;
  const full = yrs === 1 ? minHit(p, cy, 1) : minPay(p, cy), cur = full * (d ? f : 1), nxt = minPay(p, cy + 1);
  L.splice(L.indexOf(p), 1); Object.assign(p, { tw: false, wasTW: true, sal: cur, years: yrs, sched: yrs === 2 ? [cur, nxt] : null, pro: d ? { y: G.year, f } : null, opt: kind === 'to' ? [[cy + 1, 'TO']] : null, rookie: false, twMode: null, twExp: false, team: t });
  delete p.mxNo; R.push(p); assignRoles(t);
  const txt = (d ? `올 시즌 잔여 ${fmt(cur)}` : `${fmt(cur)}`) + (yrs === 2 ? ` + 다음 시즌 ${fmt(nxt)}${kind === 'to' ? '(팀 옵션)' : '(비보장)'}` : ', 1년');
  say(`${ABBR[t]} ${p.name} 투웨이 → 정식 계약 전환 (${txt})`, t === G.user ? 'trade' : 'news');
  return { ok: true, msg: `${p.name} 정식 계약 전환 (최저 연봉 — ${txt}, 투웨이 슬롯 1개 비움)` };
}
function twRelease(t, pid, force) {
  const L = twOf(t), p = L.find(q => q.id === pid); if (!p) return { ok: false, msg: '투웨이 선수가 아닙니다.' };
  if (!force && (G.phase === 'po' || G.phase === 'draft')) return { ok: false, msg: '지금은 계약을 바꿀 수 없습니다.' };
  L.splice(L.indexOf(p), 1); Object.assign(p, { tw: false, wasTW: true, team: null, sal: 0, years: 0, twYears: 0, twMode: null, twExp: false }); G.fa.push(p);
  if (t === G.user) say(`투웨이 방출: ${p.name}`); return { ok: true, msg: `${p.name} 투웨이 계약 해지` };
}
function twSign(t, pid) {
  ensureTW(); const p = G.fa.find(q => q.id === pid); if (!p) return { ok: false, msg: '그런 FA가 없습니다.' };
  if (G.phase === 'po' || G.phase === 'draft') return { ok: false, msg: '지금은 계약할 수 없습니다.' };
  if (G.phase === 'reg' && G.S && G.S.day >= TW_SIGN_LAST) return { ok: false, msg: '투웨이 계약은 3월 초까지만 맺을 수 있습니다.' };
  if (twOf(t).length >= TW_MAX) return { ok: false, msg: `투웨이 슬롯 ${TW_MAX}개가 모두 찼습니다.` };
  if (!twEligible(p)) return { ok: false, msg: `투웨이 자격 없음: NBA 경력 3년 이하(현재 ${yosOf(p)}년)·26세 이하만 가능합니다.` };
  const mid = G.phase === 'reg';   // 시즌 중 계약: 이번 시즌 NBA·G리그 기록은 선수에게 그대로 남는다(방출 뒤 재계약)
  G.fa.splice(G.fa.indexOf(p), 1); Object.assign(p, { tw: true, team: t, sal: 0, years: 0, sched: null, opt: null, twYears: 1, twMode: 'auto', twG: 0, gl: mid ? p.gl || null : null, ss: mid ? p.ss || null : null, twExp: false, twLim: mid ? Math.max(1, Math.round(TW_GAMES * seasonFrac(G.S.day))) : null, twLimY: mid ? G.year : null }); G.tw[t].push(p);
  say(`${ABBR[t]} 투웨이 계약: ${p.name}`, t === G.user ? 'trade' : 'news');
  return { ok: true, msg: `${p.name} 투웨이 계약 (${fmt(twSal())}, 캡 미산입, 1년${mid ? ` · 이번 시즌 NBA 출전 한도 ${p.twLim}경기` : ''})` };
}
function twSetMode(pid, mode) { const p = twOf(G.user).find(q => q.id === pid); if (p && ['auto', 'up', 'down'].includes(mode)) p.twMode = mode; }
function twExpDecide(m, key) {
  const p = twOf(G.user).find(q => q.id === m.data.pid); if (!p) return;
  if (key === 'keep' && twEligible(Object.assign({}, p, { tw: false, team: null }), G.phase === 'draft' ? 1 : 0)) { p.twYears = 1; p.twExp = false; m.res = `${p.name} 투웨이 1년 재계약`; return; }
  if (key === 'conv') { const r = twConvert(G.user, p.id, true); if (r.ok) { m.res = r.msg; return; } m.res = '전환 실패(' + r.msg + ') — 놓아줌'; }
  twRelease(G.user, p.id, true); if (!m.res) m.res = `${p.name} 놓아줌 (FA)`;
}

/* ── 10일 계약 (룰_CBA재정 §4-2, 2023 CBA · Hoops Rumors 10일 계약·하드십 해설) ──
   - 일반 10일 계약: 1월 5일부터(경기일 36) 정규시즌이 10일 이상 남은 날까지(달력 164일 ≈ 경기일 77). 15인 로스터 빈 자리 필요.
   - 하드십 10일 계약(engine.js hsTick): 시즌 언제든, 15인 밖 임시 자리. 시즌 막바지엔 남은 날만큼 일할하고 정규시즌 마지막 날 끝난다.
   - 한 선수는 같은 팀과 한 시즌 최대 2번(하드십 포함). 그 뒤엔 잔여 시즌 계약 아니면 작별. 다른 팀과는 다시 2번.
   - 연봉: 그 선수 경력별 최저 연봉 ÷ 174 × 10일(3년 이상은 캡·택스에 2년 차 최저 연봉 기준). 10일 동안 전액 보장 —
     일찍 끝내면 남은 날도 다 주고(데드캡), 선수는 바로 FA, 그 10일이 끝나기 전엔 같은 팀이 다시 계약할 수 없다.
   - 10일 계약 선수는 트레이드할 수 없다(시즌 중 FA 영입 뒤 트레이드 제한 — 1월 이후 계약은 마감 전에 풀리지 않는다).
   AI 판단은 추정 OVR(est)만, 주 난수 불변(해시) */
const TD_OPEN = 36, TD_LAST = 77;
const tdCal = d => Math.round(clamp(d, 0, 81) * 173 / 81);               // 경기일 → 개막(10월 20일) 기준 달력 날짜 (dayDate와 같은 환산)
const tdDays = d => Math.max(1, Math.min(10, 174 - tdCal(d)));
const tdCnt = (p, t) => (p.tdH && p.tdH.y === G.year && p.tdH.t === t ? p.tdH.n : 0);
const tdBanned = (p, t, d) => !!(p.tdBan && p.tdBan.y === G.year && p.tdBan.t === t && tdCal(d) <= p.tdBan.end);
const tdOpen = d => G.phase === 'reg' && d >= TD_OPEN && d <= TD_LAST;
function tdSign(t, p, hs, d) {   // p는 G.fa 안의 선수
  const days = tdDays(d), f = days / 174, n = tdCnt(p, t) + 1, i = G.fa.indexOf(p); if (i >= 0) G.fa.splice(i, 1);
  Object.assign(p, { team: t, sal: minHit(p, G.year, 1) * f, years: 1, sched: null, opt: null, rookie: false, pro: { y: G.year, f }, td: { t, d, n, end: tdCal(d) + days - 1, hs: !!hs }, tdH: { y: G.year, t, n }, hship: hs ? { d } : null });
  delete p.mxNo; G.teams[t].push(p); assignRoles(t); return p;
}
function tdFree(t, p) {   // 계약 기간을 다 채우고 끝남 — 지급은 이미 끝(데드캡 없음)
  const R = G.teams[t], i = R.indexOf(p); if (i >= 0) R.splice(i, 1);
  Object.assign(p, { team: null, sal: 0, years: 0, sched: null, pro: null, hship: null }); delete p.td; G.fa.push(p); assignRoles(t);
}
function tdRest(t, p, d) {   // 10일 계약 뒤 잔여 시즌 계약(최저 연봉, 남은 정규시즌 일할) — 절반은 다음 시즌 최저 연봉 비보장 1년을 붙인 2년
  const two = t === G.user ? true : hrand('tdrest', G.year, t, p.id) < .5, f = seasonFrac(Math.min(81, d + 1));
  const cur = (two ? minPay(p, G.year) : minHit(p, G.year, 1)) * f, nxt = minPay(p, G.year + 1);
  Object.assign(p, { sal: cur, years: two ? 2 : 1, sched: two ? [cur, nxt] : null, opt: null, pro: { y: G.year, f }, hship: null }); delete p.td; delete p.mxNo;
  if (typeof markFA === 'function') markFA(p, t);
  say(`${ABBR[t]} ${p.name}: 10일 계약 뒤 잔여 시즌 계약 (${fmt(cur)}${two ? ` + 다음 시즌 ${fmt(nxt)} 비보장` : ''})`, t === G.user ? 'trade' : 'news');
}
function tdCut(t, p) {   // 10일 계약 조기 종료: 남은 날까지 전액 지급(데드캡), 바로 FA, 기간 안엔 같은 팀 재계약 불가
  cutPlayer(t, p, { kind: 'td' }); assignRoles(t);
}
const tdHard = (t, add) => typeof hcLine === 'function' && payroll(t) + add > hcLine(t, price(G.year)) + 1e-6;
const tdPool = (t, d) => G.fa.filter(p => !p.slHold && !p.overseas && !p.tw && p.age < 38 && !(G.S && G.S.inj && G.S.inj[p.id]) && tdCnt(p, t) < 2 && !tdBanned(p, t, d) && !(p.buyout && p.buyout.from === t) && !(typeof buyoutBlock === 'function' && buyoutBlock(t, p)));
// 하루 끝(twDay 맨 앞): 다음 경기일이 계약 기간을 넘는 10일 계약 정리. 정규시즌 마지막 날엔 전부 끝
function tdDay(S) {
  if (G.phase !== 'reg' || S !== G.S) return; const d = S.day, last = d >= 81;
  if (last) for (const p of G.fa) if (p.boD != null) { p.sal = 0; p.years = 0; p.pro = null; delete p.boD; }   // 못 뽑힌 바이아웃 선수: 잔여 시즌 최저 연봉 요구는 시즌과 함께 끝
  for (let t = 0; t < 30; t++) for (const p of G.teams[t].filter(q => q.td)) {
    const exp = last || tdCal(d + 1) > p.td.end;
    if (!exp) { if (t === G.user && !p.td.hs && !p.td.msg && tdCal(d + 2) > p.td.end) tdAsk(p, d); continue; }
    if (t === G.user) { tdUserEnd(t, p, d, last); continue; }
    if (last || p.td.hs) { tdFree(t, p); continue; }   // 하드십: 아직 자격이 되면 다음 날 hsTick이 다시(같은 선수 우선) 계약
    tdAIEnd(t, p, d);
  }
}
function tdAIEnd(t, p, d) {
  const R = G.teams[t], h = k => hrand('tdend', k, G.year, t, p.id), others = R.filter(q => q !== p), lo = others.length ? Math.min(...others.map(q => q.est)) : 0;
  const tw = twOf(t).slice().sort((a, b) => b.est - a.est)[0], short = others.length < 14;
  if (!short && d >= 70 && tw && tw.est >= p.est - 1) { tdFree(t, p); return; }   // 4월: 플레이오프에 쓸 투웨이 선수를 정식 전환하려고 10일 계약을 끝낸다
  if (p.td.n < 2 && tdOpen(d + 1) && h('re') < (short ? .9 : p.est >= lo ? .7 : .45)) { tdFree(t, p); tdSign(t, p, false, d + 1); return; }
  if (p.td.n >= 2 && (p.est >= lo - .5 || (short && h('rest') < .5))) { tdRest(t, p, d); return; }
  tdFree(t, p);
  const reb = typeof plRebuilding === 'function' && plRebuilding(t);   /* 다른 선수를 바로 10일 계약으로 시험(빈 자리 돌려 쓰기) */
  if (tdOpen(d + 1) && !(d >= 70 && tw) && h('next') < (short ? .9 : twIsTax(t) ? .1 : reb ? .6 : .3)) { const c = tdPool(t, d + 1).filter(q => q !== p).sort((a, b) => b.est - a.est)[0]; if (c && !tdHard(t, minHit(c, G.year, 1) * tdDays(d + 1) / 174)) tdSign(t, c, false, d + 1); }
}
// 우리 팀: 끝나기 전날 운영팀이 묻는다(기본안: 계약 종료)
function tdAsk(p, d) {
  p.td.msg = 1; const n = p.td.n, opts = [];
  if (n < 2 && tdOpen(d + 1)) opts.push({ k: 'renew', l: `두 번째 10일 계약 (${fmt(minHit(p, G.year, 1) * tdDays(d + 1) / 174)})` });
  opts.push({ k: 'rest', l: `잔여 시즌 계약 (최저 연봉 일할 + 다음 시즌 비보장)` }, { k: 'let', l: '계약 종료 (FA로)' });
  addMsg({ from: '운영팀', type: 'td_exp', title: `10일 계약 만료 예정: ${p.name}`, body: `${p.name}(${p.age}세, 추정 OVR ${ovrShow(p)})의 ${n}번째 10일 계약이 내일 끝납니다.${p.ss && p.ss.g ? ` 우리 팀 ${p.ss.g}경기 ${(p.ss.pts / p.ss.g).toFixed(1)}점.` : ''}\n같은 팀과는 한 시즌 10일 계약 2번까지이고, 그 뒤엔 잔여 시즌 계약 아니면 작별입니다.`, opts, def: 'let', data: { pid: p.id } });
}
function tdDecide(m, key) { const p = findPlayer(m.data.pid); if (!p || !p.td || p.team !== G.user) { m.res = '이미 계약이 끝났습니다.'; return; } p.td.ch = key; m.res = key === 'renew' ? '두 번째 10일 계약 예정' : key === 'rest' ? '잔여 시즌 계약 예정' : '계약 종료 예정'; }
function tdUserEnd(t, p, d, last) {
  for (const m of G.inbox || []) if (m.type === 'td_exp' && m.data && m.data.pid === p.id && m.opts && m.st !== 'done') { m.st = 'done'; m.res = '기한 지남 — 기본안: 계약 종료'; }
  const ch = last ? 'let' : p.td.ch || 'let';
  if (ch === 'renew' && p.td.n < 2 && tdOpen(d + 1) && G.teams[t].length <= 15) { tdFree(t, p); tdSign(t, p, false, d + 1); say(`10일 계약 갱신: ${p.name} (두 번째, ${fmt(p.sal)})`, 'trade'); return; }
  if (ch === 'rest' && !last && G.teams[t].length <= 15) { tdRest(t, p, d); return; }
  tdFree(t, p); say(`10일 계약 종료: ${p.name} (FA)`, 'news');
}
// 우리 팀 일반 10일 계약 (FA 화면)
function tdSignUser(pid, dry) {
  const t = me(), p = G.fa.find(q => q.id === pid), d = G.S ? G.S.day : 0; if (!p) return { ok: false, msg: '그런 FA가 없습니다.' };
  if (G.phase !== 'reg' || d < TD_OPEN) return { ok: false, msg: '10일 계약은 1월 5일부터 맺을 수 있습니다(하드십 예외 제외).' };
  if (d > TD_LAST) return { ok: false, msg: '정규시즌이 10일도 남지 않아 10일 계약을 맺을 수 없습니다.' };
  if (G.teams[t].length >= 15) return { ok: false, msg: '10일 계약도 15인 로스터의 빈 자리가 필요합니다.' };
  if (p.tw) return { ok: false, msg: '투웨이 선수입니다.' };
  if (tdCnt(p, t) >= 2) return { ok: false, msg: `${p.name}와(과)는 이번 시즌 10일 계약을 이미 2번 했습니다. 남은 길은 정식 계약뿐입니다.` };
  if (tdBanned(p, t, d)) return { ok: false, msg: '10일 계약을 일찍 끝낸 선수는 그 10일이 끝나기 전에 다시 계약할 수 없습니다.' };
  const sal = minHit(p, G.year, 1) * tdDays(d) / 174;
  if (tdHard(t, sal)) return { ok: false, msg: `하드캡(${fmt(hcLine(t, price(G.year)))}) 때문에 최저 연봉 계약도 더 맺을 수 없습니다.` };
  if (dry) return { ok: true, msg: '', sal };
  tdSign(t, p, false, d); say(`10일 계약: ${p.name} (${p.td.n}번째, ${fmt(p.sal)})`, 'trade');
  return { ok: true, msg: `${p.name}와(과) 10일 계약 (${p.td.n}번째 · ${fmt(p.sal)} · ${tdDays(d)}일)` };
}
// AI 구단 일반 10일 계약 (twAI, 주 1회): 14명 최소 인원 채우기(전환할 투웨이가 없을 때)·트레이드 마감 뒤 15번째 자리 시험·부상자 공백
function tdAI(t) {
  const R = G.teams[t], d = G.S ? G.S.day : 0; if (!tdOpen(d) || R.length >= 15) return;
  const tax = twIsTax(t), h = k => hrand('tdai', k, G.year, t, d), out = R.filter(p => G.S.inj[p.id] && G.S.inj[p.id].g >= 3).length;
  const reb = typeof plRebuilding === 'function' && plRebuilding(t);   /* 리빌딩·탱킹 팀은 젊은 선수 시험용(2026년 2~3월 활성 10일 계약 대부분이 하위권 팀) */
  const pr = R.length < 14 ? 1 : (d >= DEADLINE_DAY ? (tax ? .12 : reb ? .6 : .35) : (tax ? .05 : reb ? .4 : .25)) + (out >= 3 ? .25 : 0);   /* 2025-26: 3월 18일까지 40건, 대부분 트레이드 마감 뒤 · 같은 시점 활성 6~9건 */
  if (h('go') >= pr) return;
  const tw = twOf(t).slice().sort((a, b) => b.est - a.est)[0];
  if (R.length >= 14 && d >= 70 && tw) return;   /* 막바지엔 플레이오프에 쓸 투웨이 전환 자리를 남긴다 */
  const c = tdPool(t, d).sort((a, b) => (b.est + (b.tdH && b.tdH.y === G.year && b.tdH.t === t ? 2 : 0)) - (a.est + (a.tdH && a.tdH.y === G.year && a.tdH.t === t ? 2 : 0)))[0];
  if (!c || tdHard(t, minHit(c, G.year, 1) * tdDays(d) / 174)) return; tdSign(t, c, false, d);
  if (c.est >= 70) say(`${ABBR[t]} ${c.name}와(과) 10일 계약`, 'news');
}

/* ── AI 바이아웃·웨이버 시장 (룰_트레이드FA §78-B·C, Hoops Rumors 2026 바이아웃 시장: 트레이드 마감 뒤 16명 방출(바이아웃·웨이버), 9명이 다른 팀으로) ──
   - 3월 1일(달력 132일 ≈ 경기일 61)까지 방출돼야 다른 팀에서 플레이오프 출전 가능 → AI 방출은 마감 다음 날~경기일 61.
   - 방출하는 쪽: 리빌딩·하위권 팀(승률 .5 미만)의 28세 이상·잔여 2년 이하·팀 내 추정 OVR 상위 6명 밖 베테랑 (팀당 시즌 2명까지, 하루 18%).
     바이아웃 = 남은 보장액 중 선수가 다른 팀에서 받을 최저 연봉 몫(남은 정규시즌 일할)만큼 포기(최대 40%), 나머지는 데드캡.
   - 영입하는 쪽: 승률 상위 12팀. 웨이버 48시간(2경기일) 뒤부터, 1차 에이프런 제한(buyoutBlock)·하드캡 확인, 자리가 없으면
     만료 예정 최저 연봉 선수(추정 OVR 3 이상 낮은)를 방출하고 영입. 계약 = 최저 연봉 잔여 시즌 일할. 하루 35%, 선수는 성적 좋은 팀부터.
   판단은 추정 OVR(est)만, 주 난수 불변(해시) */
const BO_LAST = 61;
const boPct = t => { const r = G.S && G.S.rec && G.S.rec[t]; return r && r[0] + r[1] ? r[0] / (r[0] + r[1]) : .5; };
function boDay(S) {
  if (G.phase !== 'reg' || S !== G.S) return; const d = S.day; if (d <= DEADLINE_DAY || d > BO_LAST + 8) return;
  const k = price(G.year), f = seasonFrac(Math.min(81, d + 1)), h = (...a) => hrand('bo', G.year, d, ...a);
  if (d <= BO_LAST) for (let t = 0; t < 30; t++) {
    if (t === G.user) continue; const R = G.teams[t], reb = (typeof plRebuilding === 'function' && plRebuilding(t)) || boPct(t) < .5;
    if (!reb || R.length <= 13 || (G.boN && G.boN[t] >= 2 && G.boY === G.year) || h(t, 'go') >= .18) continue;
    const top = R.slice().sort((a, b) => b.est - a.est).slice(0, 6);
    const c = R.filter(p => p.age >= 28 && p.years <= 2 && !p.td && !(p.buyout && p.buyout.y === G.year) && !(p.rookie && p.pick) && p.sal > 0 && p.sal <= 30 * k && !top.includes(p)).sort((a, b) => b.est - a.est)[0]; if (!c) continue;
    const rem = guarAmts(c).reduce((a, b) => a + b, 0), give = Math.min(.4, minHit(c, G.year, 1) * f / Math.max(rem, 1e-6)), nm = c.name, est = c.est;
    cutPlayer(t, c, { plan: waivePlan(c, 'buyout', 1 - give), buyout: true }); assignRoles(t);
    Object.assign(c, { sal: minHit(c, G.year, 1) * f, years: 1, sched: null, opt: null, pro: { y: G.year, f }, boD: d });
    if (G.boY !== G.year) { G.boY = G.year; G.boN = {}; } G.boN[t] = (G.boN[t] || 0) + 1;
    if (est >= 72) say(`${ABBR[t]} ${nm} 바이아웃 합의 — FA로 (3월 1일 전 방출이라 다른 팀에서 플레이오프 출전 가능)`, 'news');
  }
  const cont = [...Array(30).keys()].filter(t => t !== G.user).sort((a, b) => boPct(b) - boPct(a)).slice(0, 12);
  for (const c of G.fa.filter(p => p.buyout && p.buyout.y === G.year && p.boD != null && p.boD <= BO_LAST && d - p.boD >= 2).sort((a, b) => b.est - a.est)) {
    if (h(c.id, 'sg') >= .35) continue;
    for (const t of cont) { const R = G.teams[t];
      if (c.buyout.from === t || (typeof buyoutBlock === 'function' && buyoutBlock(t, c))) continue;
      const lo = R.filter(q => !q.td && !(q.buyout && q.buyout.y === G.year) && q.years <= 1 && isMinSal(q, G.year) && !(q.rookie && q.pick) && q.est <= c.est - 3).sort((a, b) => a.est - b.est)[0];
      if (R.length >= 15 && !lo) continue; if (R.length < 15 && R.length && c.est < Math.min(...R.map(q => q.est)) - 1) continue;
      const sal = minHit(c, G.year, 1) * f; if (tdHard(t, sal - (R.length >= 15 ? lo.sal : 0))) continue;
      if (R.length >= 15) cutPlayer(t, lo, { kind: 'cut' });
      G.fa.splice(G.fa.indexOf(c), 1); Object.assign(c, { team: t, sal, years: 1, sched: null, opt: null, pro: { y: G.year, f } }); delete c.mxNo; R.push(c); if (typeof markFA === 'function') markFA(c, t); assignRoles(t);
      if (c.est >= 72) say(`${ABBR[t]} 바이아웃 시장에서 ${c.name} 영입 (최저 연봉 잔여 시즌)`, 'news'); break; }
  }
}

// ── 시즌·오프시즌 ──
function twSeasonReset() {
  ensureTW();
  for (const m of G.inbox || []) if (m.type === 'tw_exp' && m.opts && m.st !== 'done') { m.st = 'done'; m.res = '기한 지남 — 기본안: ' + m.opts.find(o => o.k === m.def).l; twExpDecide(m, m.def); }
  for (let t = 0; t < 30; t++) for (const p of twOf(t).slice()) { if (p.twExp) { twRelease(t, p.id, true); continue; } p.ss = null; p.twG = 0; p.gl = null; p.twDay = null; }
  glaReset();
}
// offseasonRest 시작: 성장·계약 만료
function twOffseasonGrow() {
  ensureTW();
  twRng('grow|' + G.year, () => { for (let t = 0; t < 30; t++) for (const p of twOf(t).slice()) {
    const gl = p.gl || { g: 0 }, rb = p.age <= 25 ? Math.min(1.2, .015 * gl.g + .02 * (p.twG || 0)) : 0;   // G리그·NBA 실전 경험 = 육성 보너스
    p.glLast = p.gl ? Object.assign({ y: G.year }, p.gl) : p.glLast || null; p.twLast = { y: G.year, g: p.twG || 0 };
    grow(p, rb); p.twG = 0; p.gl = null; p.ss = null; p.twReady = null; p.twBreak = null; p.twYears = (p.twYears || 1) - 1;
    if (p.twYears > 0) continue;
    const ok = twEligible(Object.assign({}, p, { tw: false, team: null }), 1);
    if (t === G.user) { p.twExp = true;
      addMsg({ from: '운영팀', type: 'tw_exp', title: `투웨이 계약 만료: ${p.name}`, body: `${p.name}(${p.age}세, 추정 OVR ${ovrShow(p)})의 투웨이 계약이 끝났습니다.\n지난 시즌 G리그 ${glLine(p.glLast && p.glLast.y === G.year ? p.glLast : null)} · NBA ${p.twLast.g}경기.\n${ok ? '' : '다음 시즌 NBA 경력 4년차가 되어 투웨이 재계약 자격이 없습니다.\n'}개막 전까지 정하지 않으면 기본안으로 처리됩니다.`,
        opts: (ok ? [{ k: 'keep', l: '투웨이 1년 재계약' }] : []).concat([{ k: 'conv', l: '정식 계약 전환' }, { k: 'go', l: '놓아주기' }]), def: ok ? 'keep' : 'go', data: { pid: p.id } });
      continue; }
    const R = G.teams[t];
    if (R.length < aiStdTarget(t, G.year + 1) && p.est >= twMinStd(t) + 1) twConvert(t, p.id, true);
    else if (ok && p.est >= 63) p.twYears = 1; else twRelease(t, p.id, true);
  } });
}
// offseasonRest 끝: AI 구단 빈 슬롯 채우기 (미지명 신인·저연차 FA 중 추정 OVR 순)
function twOffseasonFill() {
  ensureTW(); const order = Object.keys(G.teams).map(Number).filter(t => t !== G.user).sort((a, b) => (G.wins[a] || 0) - (G.wins[b] || 0));
  const pool = G.fa.filter(p => twEligible(p, 1) && p.est < 75 && !p.slHold).sort((a, b) => b.est - a.est);
  for (let pass = 0; pass < TW_MAX; pass++) for (const t of order) { if (twOf(t).length >= TW_MAX || !pool.length) continue;
    const p = pool.shift(); G.fa.splice(G.fa.indexOf(p), 1); Object.assign(p, { tw: true, team: t, sal: 0, years: 0, sched: null, opt: null, twYears: 1, twMode: 'auto', twG: 0, gl: null, ss: null }); G.tw[t].push(p); }
}
if (typeof module !== 'undefined') module.exports = { twEligible, yosOf };

// ── 정규 계약 선수 G리그 파견 ──
/* 룰(CBA 41조·Hoops Rumors 정리): NBA 경력 3시즌 미만 정규 계약 선수는 동의 없이 G리그 제휴팀으로 파견·복귀시킬 수 있고 횟수 제한이 없다(하루짜리도 많다).
   파견 중에도 정규 로스터·연봉은 그대로이고 그날 NBA 경기에는 못 나선다. 3시즌 이상은 본인·선수협 동의가 있어야 해서 거의 없다(여기선 불가).
   실제 규모(gleague.nba.com 역대 파견 기록): 2022-23 92명·551건, 2023-24 113명·585건, 2024-25 109명·481건 — 시즌당 약 100~115명, 1인당 약 5번.
   AI는 그 수준: 로테이션 밖(구단 안 추정 OVR 8위 밖·76 미만) 25세 이하 신인급을 G리그 정규시즌(11월 중순~3월 말) 동안 짧게 자주 보낸다. 부상 등으로 가용 인원이 모자라면 바로 불러올린다.
   G리그 기록은 투웨이와 같은 관측 기록이고, 25세 이하는 출전 경기만큼 다음 오프시즌 성장에 작은 보너스(최대 +0.5, 투웨이보다 작게). 판단은 추정 OVR(est), 해시 난수(주 난수열 불변) */
const GLA_ON = 8, GLA_OFF = 76, GLA_MIN = 10;
const glaOk = p => !!p && !p.tw && !p.td && typeof p.team === 'number' && yosOf(p) < 3;
const glaOn = (S, p) => !!(S && S.gla && p && S.gla[p.id]);
const glaWin = S => !!S && G.phase === 'reg' && S.day >= GLA_ON && S.day < GLA_OFF;
/* 엔진 activeOf용: 파견 선수 제외. 빼면 9명도 안 되는 비상시에는 그날 불러올린 것으로 보고 넣는다(실제로도 당일 복귀 가능) */
function glaAct(S, H) { if (!S || !S.gla) return H; const A = H.filter(p => !S.gla[p.id]); return A.length < 8 ? H : A; }   // 8명 = 경기 출전 최소 인원
const glaRegHealthy = (S, t) => G.teams[t].filter(p => !S.inj[p.id] && !glaOn(S, p)).length;
const glaAllHealthy = (S, t) => glaRegHealthy(S, t) + (G.tw ? twOf(t).filter(p => !S.inj[p.id]).length : 0);   // 투웨이는 그날 콜업으로 빈자리를 메울 수 있다
function glaSend(S, t, p, end, user, rh) {
  S.gla = S.gla || {}; S.glaN = (S.glaN || 0) + 1; (S.glaP = S.glaP || {})[p.id] = (S.glaP[p.id] || 0) + 1; S.gla[p.id] = { t, d0: S.day, end }; if (rh) S.gla[p.id].rh = 1;
  if (t === G.user && !user) say(`${p.name} G리그 ${rh ? '재활 출전' : '파견'}`, 'news');
}
function glaBack(S, p, why) { if (!p || !S.gla || !S.gla[p.id]) return; const x = S.gla[p.id]; delete S.gla[p.id]; if (x.t === G.user && why) say(`${p.name} G리그에서 복귀 (${why})`, 'news'); }
/* 유저 조작: 파견/복귀 */
function glaToggle(id) {
  const S = G.S, p = G.teams[me()].find(q => q.id === +id); if (!p || !S) return { ok: false, msg: '선수를 찾을 수 없습니다' };
  if (glaOn(S, p)) { glaBack(S, p); return { ok: true, msg: `${p.name}을(를) NBA로 불러올렸습니다` }; }
  if (!glaOk(p)) return { ok: false, msg: 'NBA 경력 3시즌 미만 정규 계약 선수만 동의 없이 파견할 수 있습니다' };
  if (!glaWin(S)) return { ok: false, msg: 'G리그 정규시즌(11월 중순~3월 말)에만 파견할 수 있습니다' };
  if (S.inj[p.id]) return { ok: false, msg: '부상 중인 선수는 파견할 수 없습니다' };
  if (glaRegHealthy(S, me()) - 1 < 10) return { ok: false, msg: '파견하면 뛸 수 있는 정규 계약 선수가 10명 아래로 내려갑니다' };
  glaSend(S, me(), p, 999, true); return { ok: true, msg: `${p.name}을(를) G리그 제휴팀으로 보냈습니다. 복귀시킬 때까지 G리그 경기에 나섭니다` };
}
/* 하루 진행(twDay 안, 콜업 집계 뒤): 파견 선수 G리그 경기 → 복귀·새 파견 판단(다음 날부터 적용) */
function glaDay(S) {
  const d = S.day; S.gla = S.gla || {}; S.glaIW = S.glaIW || {};
  for (const id of Object.keys(S.gla)) { const x = S.gla[id], p = G.teams[x.t] && G.teams[x.t].find(q => q.id === +id);
    if (!p) { delete S.gla[id]; continue; }   // 트레이드·방출되면 파견 끝
    if (!S.inj[p.id] && hrand(p.id, 'gl', G.year, d) < .62) glGame(p, d); }
  if (d >= GLA_OFF - 1) { for (const id of Object.keys(S.gla)) { const p = findPlayer(+id); glaBack(S, p, 'G리그 정규시즌 종료'); } glaSeasonBonus(); return; }
  for (let t = 0; t < 30; t++) {
    for (const p of G.teams[t]) { const x = S.gla[p.id]; if (!x) continue;
      if (glaRegHealthy(S, t) < 9 || (t !== G.user && glaAllHealthy(S, t) < GLA_MIN + 1)) glaBack(S, p, '부상자가 생겨 로스터 보강');
      else if (t !== G.user && d >= x.end) glaBack(S, p); }
    if (t === G.user || d < GLA_ON - 1) continue;
    /* 재활 출전: 15경기 이상 결장했다 막 돌아온 선수는 복귀 전 G리그 1~2경기(실제 파견 집계에 포함, 3시즌 이상은 본인 동의 — 대개 응한다). 주전급은 드물게 */
    for (const p of G.teams[t]) { const w = S.glaIW[p.id]; if (S.inj[p.id]) { if (S.inj[p.id].g0 >= 15 && S.inj[p.id].g !== 999) S.glaIW[p.id] = 1; continue; } if (!w) continue; delete S.glaIW[p.id];
      if (p.tw || p.td || S.gla[p.id] || hrand('glarh', G.year, d, p.id) > (p.est >= 80 ? .12 : p.est >= 74 ? .3 : .45)) continue; glaSend(S, t, p, d + 1 + Math.floor(hrand('glarhn', G.year, d, p.id) * 2), false, 1); }
    const use = hrand('glause', G.year, t) < (ABBR[t] === 'PHX' ? .45 : .9); if (!use) continue;   // 피닉스는 제휴팀이 없어 '유연 파견'만(실제로 드묾)
    const R = G.teams[t].slice().sort((a, b) => b.est - a.est);
    for (let i = 8; i < R.length; i++) { const p = R[i]; if (S.gla[p.id] || S.inj[p.id] || !glaOk(p) || p.age > 25 || p.est >= 76) continue;
      if (hrand('glacand', G.year, p.id) > .85) continue;   // 이번 시즌 G리그를 쓸 선수인지(구단·코치 성향)
      if (glaRegHealthy(S, t) - 1 < 9 || glaAllHealthy(S, t) - 1 < GLA_MIN + 2 || hrand('glago', G.year, d, p.id) > .34) continue;
      const u = hrand('glalen', G.year, d, p.id), len = u < .4 ? 1 + Math.floor(u / .4 * 2) : 3 + Math.floor(hrand('glalen2', G.year, d, p.id) * 10);
      glaSend(S, t, p, d + len); }
  }
}
/* G리그 시즌 끝: 25세 이하 정규 계약 선수의 G리그 실전 경험 → 다음 오프시즌 성장 소폭(roleBoost, 시즌 시작 때 초기화). 기록은 glLast로 남긴다 */
function glaSeasonBonus() {
  for (let t = 0; t < 30; t++) for (const p of G.teams[t]) { if (p.tw || !p.gl || p.glDone === G.year) continue; p.glDone = G.year;
    if (p.age <= 25) p.roleBoost = (p.roleBoost || 0) + Math.min(.5, .01 * p.gl.g); p.glLast = Object.assign({ y: G.year }, p.gl); }
}
function glaReset() { for (let t = 0; t < 30; t++) for (const p of G.teams[t]) if (!p.tw && p.gl) { if (p.glDone !== G.year - 1 && p.glDone !== G.year) p.glLast = Object.assign({ y: G.year - 1 }, p.gl); p.gl = null; } }
