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
  if (!G.tw) return; const d = S.day;
  for (let t = 0; t < 30; t++) { const act = twActive(S, t, G.teams[t].filter(q => !S.inj[q.id] && !(S.dnp && S.dnp[q.id])).length);   /* 그날 휴식(load.js)도 빼야 엔진 activeOf와 같은 콜업 */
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
  if ((d % 7 === 6 || d === 80) && d < 82) for (let t = 0; t < 30; t++) if (t !== G.user) twAI(t);   // 주 1회 + 정규시즌 막바지(플레이오프 자격 마감 직전)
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
    if (!want && d >= 14 && p.est >= lo - 3 && (p.age <= 25 || p.est >= lo)) {   // 2월 ≈ 49번째 경기일, 3월 ≈ 62, 4월 ≈ 77
      const pr = d >= 80 ? .85 : d >= 74 ? (tax ? .12 : .2) : d >= 62 ? (tax ? .03 : .06) : d >= 49 ? (tax ? .04 : .12) : p.est >= lo ? (tax ? .01 : .03) : 0;   // 택스 팀은 일할 최저 연봉이 가장 싼 막바지에
      want = h('late' + p.id) < pr; }
    if (want) twConvert(t, p.id, true);
  }
  if (d >= 28 && R.length >= 15 && typeof cutPlayer === 'function') {
    const best = twOf(t).slice().sort((a, b) => b.est - a.est)[0], k = price(G.year);
    const c = R.filter(q => q.years <= 1 && isMinSal(q, G.year) && !(q.rookie && q.pick && q.pick <= 30) && !(G.S.inj && G.S.inj[q.id] && G.S.inj[q.id].g > 20)).sort((a, b) => a.est - b.est)[0];
    if (best && c && best.est >= c.est + (d >= DEADLINE_DAY ? 1.5 : 3) && h('cut') < (d >= DEADLINE_DAY ? .3 : .08)) { cutPlayer(t, c, { kind: 'cut' }); twConvert(t, best.id, true); }
  }
  if (d < TW_SIGN_LAST && twOf(t).length < TW_MAX && h('refill') < .5) {
    const c = G.fa.filter(p => twEligible(p) && p.est < 75 && !p.slHold && !(p.ss && p.ss.g)).sort((a, b) => b.est - a.est)[0];   // 시즌 중 투웨이 영입은 주로 G리그·미계약 선수(이번 시즌 NBA 출전 없는 선수)
    if (c) twSign(t, c.id);
  }
}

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

// ── 시즌·오프시즌 ──
function twSeasonReset() {
  ensureTW();
  for (const m of G.inbox || []) if (m.type === 'tw_exp' && m.opts && m.st !== 'done') { m.st = 'done'; m.res = '기한 지남 — 기본안: ' + m.opts.find(o => o.k === m.def).l; twExpDecide(m, m.def); }
  for (let t = 0; t < 30; t++) for (const p of twOf(t).slice()) { if (p.twExp) { twRelease(t, p.id, true); continue; } p.ss = null; p.twG = 0; p.gl = null; p.twDay = null; }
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
