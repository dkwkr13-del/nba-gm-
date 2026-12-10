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
const TW_MAX = 3, TW_GAMES = 50, TW_WARN = 45, TW_SIGN_LAST = 63;   // 63번째 라운드 ≈ 3월 초 (투웨이 계약 마감)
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
  const L = twOf(t).filter(p => !S.inj[p.id] && (p.twG || 0) < TW_GAMES && p.twMode !== 'down').sort((a, b) => b.est - a.est);
  const up = L.filter(p => p.twMode === 'up'); return up.concat(L.filter(p => p.twMode !== 'up').slice(0, Math.max(0, 13 - n - up.length)));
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
  if (t !== G.user) return; const ss = p.ss, ppg = ss && ss.g ? ss.pts / ss.g : 0;
  if (p.twG === TW_WARN) addMsg({ from: '운영팀', title: `⚠️ ${p.name} 투웨이 출전 한도 5경기 남음`, body: `NBA 출전 ${p.twG}/${TW_GAMES}경기. 50경기를 채우면 정식 계약으로 전환하지 않는 한 남은 정규시즌은 G리그에서만 뛸 수 있습니다.` });
  if (p.twG === TW_GAMES) addMsg({ from: '운영팀', title: `${p.name} 투웨이 출전 한도 도달`, body: `NBA 출전 ${TW_GAMES}경기를 채웠습니다. 남은 정규시즌에 NBA 경기에 나서려면 정식 계약 전환(정규 로스터 자리 필요)이 필요합니다. 전환하지 않으면 G리그에서만 뜁니다.` });
  if (p.twG >= 20 && ppg >= 12 && p.twBreak !== G.year) { p.twBreak = G.year;
    addMsg({ from: '코치진', title: `📈 ${p.name}, 투웨이 이상의 활약`, body: `NBA ${ss.g}경기 평균 ${ppg.toFixed(1)}점 ${(ss.reb / ss.g).toFixed(1)}리바 ${(ss.ast / ss.g).toFixed(1)}어시. 투웨이 계약 이상의 활약입니다. 정식 계약 전환을 검토할 만합니다.` }); }
}
// 하루 진행 (playDay 마지막, S.day 증가 전)
function twDay(S) {
  if (!G.tw) return; const d = S.day;
  for (let t = 0; t < 30; t++) { for (const p of twActive(S, t, G.teams[t].filter(q => !S.inj[q.id] && !(S.dnp && S.dnp[q.id])).length))   /* 그날 휴식(load.js)도 빼야 엔진 activeOf와 같은 콜업 */ { p.twG = (p.twG || 0) + 1; p.twDay = d; }
   for (const p of twOf(t)) {
    if (p.twDay === d) { twAfterNba(p, t); continue; }
    if (S.inj[p.id]) continue;
    if (hrand(p.id, 'glinj', G.year, d) < .00225) { const g = 1 + Math.floor(hrand(p.id, 'glinjg', G.year, d) * 10); S.inj[p.id] = { g, txt: 'G리그 경기 중 부상' }; if (t === G.user) say(`[부상] ${p.name}(투웨이) — G리그 경기 중 부상 (약 ${g}경기 결장)`, 'injury'); continue; }
    if (d < 8 || hrand(p.id, 'gl', G.year, d) >= .62) continue;   // G리그 일정: 11월~3월, 약 50경기
    glGame(p, d); twReadyCheck(p, t);
  } }
  if (d % 7 === 6 && d < 82) for (let t = 0; t < 30; t++) if (t !== G.user) twAI(t);
}
// AI 구단 시즌 중 판단: 한도 도달·NBA 준비·로스터 부족 시 정식 전환
function twAI(t) {
  const R = G.teams[t];
  for (const p of twOf(t).slice().sort((a, b) => b.est - a.est)) {
    if (R.length >= 15) break;
    const want = R.length < 13 || ((p.twReady === G.year || (p.twG || 0) >= TW_GAMES) && p.est >= twMinStd(t) - 1);
    if (want) twConvert(t, p.id, true);
  }
}

// ── 조작 ──
function twConvert(t, pid, force) {
  const L = twOf(t), p = L.find(q => q.id === pid), R = G.teams[t];
  if (!p) return { ok: false, msg: '투웨이 선수가 아닙니다.' };
  if (!force && (G.phase === 'po' || G.phase === 'draft')) return { ok: false, msg: '지금은 계약을 바꿀 수 없습니다.' };
  if (R.length >= 15) return { ok: false, msg: '정규 로스터가 가득 찼습니다(15명). 먼저 자리를 비우세요.' };
  L.splice(L.indexOf(p), 1); Object.assign(p, { tw: false, wasTW: true, sal: P.MINSAL * price(G.year), years: 2, sched: null, opt: null, rookie: false, twMode: null, twExp: false, team: t });
  R.push(p); assignRoles(t);
  say(`${ABBR[t]} ${p.name} 투웨이 → 정식 계약 전환 (${fmt(p.sal)}×2년)`, t === G.user ? 'trade' : 'news');
  return { ok: true, msg: `${p.name} 정식 계약 전환 (최저 연봉 ${fmt(p.sal)} × 2년, 투웨이 슬롯 1개 비움)` };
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
  G.fa.splice(G.fa.indexOf(p), 1); Object.assign(p, { tw: true, team: t, sal: 0, years: 0, sched: null, opt: null, twYears: 1, twMode: 'auto', twG: 0, gl: null, ss: null, twExp: false }); G.tw[t].push(p);
  say(`${ABBR[t]} 투웨이 계약: ${p.name}`, t === G.user ? 'trade' : 'news');
  return { ok: true, msg: `${p.name} 투웨이 계약 (${fmt(twSal())}, 캡 미산입, 1년)` };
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
      addMsg({ from: '운영팀', type: 'tw_exp', title: `투웨이 계약 만료: ${p.name}`, body: `${p.name}(${p.age}세, 추정 OVR ${Math.round(p.est)})의 투웨이 계약이 끝났습니다.\n지난 시즌 G리그 ${glLine(p.glLast && p.glLast.y === G.year ? p.glLast : null)} · NBA ${p.twLast.g}경기.\n${ok ? '' : '다음 시즌 NBA 경력 4년차가 되어 투웨이 재계약 자격이 없습니다.\n'}개막 전까지 정하지 않으면 기본안으로 처리됩니다.`,
        opts: (ok ? [{ k: 'keep', l: '투웨이 1년 재계약' }] : []).concat([{ k: 'conv', l: '정식 계약 전환' }, { k: 'go', l: '놓아주기' }]), def: ok ? 'keep' : 'go', data: { pid: p.id } });
      continue; }
    const R = G.teams[t];
    if (R.length < 15 && p.est >= twMinStd(t) + 1) twConvert(t, p.id, true);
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
