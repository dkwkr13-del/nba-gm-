'use strict';
/* 캡 홀드·버드 권리·슈퍼맥스 (룰_트레이드FA §버드 권리·캡 홀드·권리 포기, 룰_CBA재정 지명선수 연장(슈퍼맥스)·§79-B 수락 로직·계약 유형표, 룰_트레이드FA 슈퍼맥스 보유 선수 트레이드 동의).
   - 버드 권리: FA 계약 없이(트레이드 이동 포함) 이어진 시즌 수 = 시즌 말 기록(p.hist) 중 마지막 FA 계약(p.fasY) 이후 항목 수. 3+ Full, 2 Early, 1 이하 Non-Bird.
     실제 로스터로 시작한 선수는 재직 기간 자료가 없어 Full Bird로 간주한다(추정 — 화면에 표시).
     캡을 넘겨 재계약할 때 한도: Full 제한 없음(맥스까지), Early 이전 연봉 175% 또는 리그 평균 연봉 105% 중 큰 값, Non-Bird 이전 연봉 120%. 넘으면 캡 공간으로만.
   - 캡 홀드: 재계약 대기 명단(우리 권리 보유 중)의 선수마다 이전 연봉 × Full Bird 190%(이전 연봉 ≤ 리그 평균)/150%, Early 130%, Non 120%, 루키 계약이 끝난 1라운드 300%/250%, 최저~맥스 범위. 캡 공간(FA·오퍼시트)을 계산할 때만 페이롤에 더한다.
     권리 포기(Renounce)하면 홀드가 사라지고 선수는 즉시 FA(버드 권리 상실 — 다시 데려오려면 캡 공간·예외로).
   - 슈퍼맥스(지명선수 연장): 7~9년차, 최근 3시즌 MVP·DPOY·올-NBA 1회 이상, 이 팀과 FA 계약으로 온 선수가 아님(드래프트 팀 재직 또는 트레이드 후 1시즌+), 잔여 1~2년,
     오프시즌~프리시즌(7/1~10/15 창구의 단순화). 캡의 35% × 최대 5년(해마다 8% 인상, 2026-12-15 — 예전에는 5%). 수락은 선수 만족도(숨김)에 따른다(룰 §79-B: 90+ 85%, 70~89 60%, 60 이하 거절).
     AI 구단도 같은 자격·수락식(재정 위기 B·C 등급은 제시 안 함). 슈퍼맥스 선수는 트레이드에 본인 동의가 필요하다(행선지 전력 기준, 숨김).
   - 주 난수 미사용(hrand). coach.js 다음에 로드. */

const SMAX_PCT = .35, HOLD_HI = 1.5, HOLD_LO = 1.9;
function markFA(p, t, y) { p.fasY = y != null ? y : G.year; p.fasT = t; delete p.rz; if (G.phase === 'reg' && y == null && typeof dOrd === 'function') p.fasD = dOrd(); else delete p.fasD; }   /* fasD: 시즌 중 FA 계약일 — 3개월 트레이드 금지(cbax.js tradeBanX) */   /* rz: 해마다 인상률(%) — FA·예외 계약은 5%(engine.js raiseOf) */   /* y: 계약이 시작되는 시즌(드래프트 뒤 연도 전환 전 offseasonRest에서 맺은 계약은 다음 시즌) */
/* 재계약 표시(트레이드 제한, trade_talk.js tradeBlockWhy): 12월 15일, 20% 넘게 오르고 최저 연봉보다 크며 캡 위에서 맺은 버드 재계약은 1월 15일 */
/* 버드 권리(Full·Early) 재계약은 해마다 8% 인상(2023 CBA), Non-Bird는 5% — 예전에는 모두 5%라 캡이 7%씩 오르는 동안 맥스 계약 비중이 해마다 줄었다 */
function markRS(p, t, prev, y) { const yy = y != null ? y : G.year, k = price(yy); p.rsY = yy; if (birdType(p) !== 'non') p.rz = 8; else delete p.rz; p.rsJ = prev > 0 && p.sal > prev * 1.2 + 1e-9 && p.sal > P.MINSAL * k * 1.01 && payroll(t) > P.CAP * k + 1e-6; }
/* 베테랑 연장 표시: 연장 뒤 트레이드 한도(첫해 20% 초과 인상·해마다 5% 초과 인상·4년 초과)를 넘으면 6개월 제한. 루키 스케일 연장은 해당 없음 */
function extMark(p) { const e = p.ext; if (!e || p.rookie || typeof dOrd !== 'function') return; p.extD = dOrd(); p.extX = e.sal > p.sal * 1.2 + 1e-9 || e.years > 4 || (e.rs != null && e.rs > 5 + 1e-9); }
function birdN(p) { const since = p.fasY != null ? p.fasY : -99, n = (p.hist || []).filter(h => h[0] >= since).length; if (p.fasY == null && p.real && n < 3) return { n: 3, est: true }; return { n, est: false }; }
const birdType = p => { const n = birdN(p).n; return n >= 3 ? 'full' : n === 2 ? 'early' : 'non'; };
const BIRD_KO = { full: 'Full Bird', early: 'Early Bird', non: 'Non-Bird' };
const prevSalOf = p => p.prevSal || (p.rkExp && p.rkExp.prev) || p.sal;
function leagueAvgSal() { const L = allPlayers().filter(p => p.sal > 0); return L.reduce((a, p) => a + p.sal, 0) / Math.max(1, L.length); }
function birdLimit(p) { const ty = birdType(p), prev = prevSalOf(p); return ty === 'full' ? null : ty === 'early' ? Math.max(prev * 1.75, leagueAvgSal() * 1.05) : prev * 1.2; }
/* 캡 홀드 비율(hoopsrumors 캡 홀드 용어집 2025-05): 루키 계약이 끝난 1라운드 300%(이전 연봉 ≤ 리그 평균) / 250%, Full Bird 190% / 150%, Early Bird 130%, Non-Bird 120%. 맥스를 넘지 않는다 */
function holdPct(p) { const prev = prevSalOf(p), lo = prev <= leagueAvgSal() + 1e-9; if (p.rkExp && p.rkExp.r1) return lo ? 3 : 2.5; const ty = birdType(p); return ty === 'full' ? (lo ? HOLD_LO : HOLD_HI) : ty === 'early' ? 1.3 : 1.2; }
function holdOf(p) { const k = price(G.year); return clamp(prevSalOf(p) * holdPct(p), P.MINSAL * k, P.MAXSAL * k); }
function capHolds(excl) { if (G.user == null) return 0; const fh = (typeof floorHold === 'function' ? floorHold(G.user) : 0) + (typeof tpeHold === 'function' ? tpeHold(G.user) : 0);   /* 우리 TPE는 포기하기 전까지 캡 공간을 막는다 */ if (!['draft', 'off', 'pre'].includes(G.phase)) return fh; return fh + (G.pending || []).filter(p => p.id !== excl).reduce((a, p) => a + holdOf(p), 0); }
function birdCheck(p, sal) {   /* game.js resign: 버드 한도 초과분은 캡 공간이 있어야 */
  const lim = birdLimit(p); if (lim == null || sal <= lim + 1e-9) return { ok: true };
  const room = capNow() - payroll(G.user) - capHolds(p.id); if (sal <= room + 1e-9) return { ok: true, room: true };
  return { ok: false, msg: `${BIRD_KO[birdType(p)]} 권리: 캡을 넘겨 재계약할 수 있는 한도는 ${fmt(lim)}인데 요구 연봉은 ${fmt(sal)}입니다. 캡 공간(${fmt(Math.max(0, room))}, 다른 캡 홀드 반영)도 부족합니다.` };
}
function cbaRenounce(pid) {
  const p = (G.pending || []).find(q => q.id === +pid); if (!p) return { ok: false, msg: '재계약 대기 명단에 없습니다' }; if (p.rfa) return { ok: false, msg: 'QO를 제출한 선수는 먼저 QO를 철회하세요' };
  G.pending.splice(G.pending.indexOf(p), 1); p.team = null; p.renY = G.year; p.renT = G.user; p.rkExp = null; G.fa.push(p);
  say(`[계약] ${teamName(G.user)}, ${p.name}에 대한 권리 포기 — FA 시장으로`, 'trade'); return { ok: true, msg: `${p.name} 권리 포기: 캡 홀드 ${fmt(holdOf(p))} 해제` };
}

// ── 슈퍼맥스 ──
const SMAX_K = { mvp: 'MVP', dpoy: '올해의 수비수', a1: '올-NBA 1팀', a2: '올-NBA 2팀', a3: '올-NBA 3팀' };
function smaxElig(p, t = p && p.team) {
  if (!p || typeof t !== 'number' || p.ext || p.smax != null || p.rookie) return null; const yos = typeof yosOf === 'function' ? yosOf(p) : 0; if (yos < (typeof lbSmaxYos === 'function' ? lbSmaxYos() : 7) || yos > 9) return null;   /* 슈퍼맥스 연차는 CBA 규칙(labor.js) */
  if (!(p.years >= 1 && p.years <= 2) || (p.fasY != null && p.fasT === t) || birdN(p).n < 1) return null;
  const rec = desAward(p); if (!rec) return null;
  return { rec, sal: capNow() * (typeof lbMaxP === 'function' ? lbMaxP(10) : SMAX_PCT), yos, est: birdN(p).est };
}
/* 슈퍼맥스·지정 루키 연장 공통 수상 기준 — 룰_CBA재정 §79-B [자격 기준 — 정본]. 수상은 65경기 필터를 통과한 것만 기록된다(awPool).
   ① All-NBA(1~3팀) 직전 시즌 또는 직전 3시즌 중 2회 ② DPOY 직전 시즌 또는 3시즌 중 2회 ③ MVP 직전 3시즌 중 1회. 충족한 기록 배열, 아니면 null */
function desAward(p) {
  const Y = G.year, r = ((p && p.hon && p.hon.y) || []).filter(e => e.y >= Y - 3 && e.y < Y && SMAX_K[e.k]); if (!r.length) return null;
  const an = r.filter(e => /^a[123]$/.test(e.k)), dp = r.filter(e => e.k === 'dpoy'), mv = r.filter(e => e.k === 'mvp');
  const ok = mv.length >= 1 || an.length >= 2 || an.some(e => e.y === Y - 1) || dp.length >= 2 || dp.some(e => e.y === Y - 1);
  return ok ? r : null;
}
const smaxWhy = e => e.rec.map(r => `${seasonLabel(r.y)} ${SMAX_K[r.k]}`).join(', ');
const smaxProb = p => { const m = p.mood == null ? 60 : p.mood; return m >= 90 ? .85 : m >= 70 ? .6 : m > 60 ? .35 : 0; };
function smaxSign(p, t, yrs, e) { p.ext = { sal: e.sal, years: yrs }; p.smax = G.year; if (typeof dOrd === 'function') p.smaxD = dOrd(); p.mood = Math.min(100, (p.mood || 60) + 6); say(`[계약] ${ABBR[t]}: ${p.name} 슈퍼맥스 연장 (${yrs}년/$${(e.sal * yrs).toFixed(0)}M, 현 계약 종료 후)`, 'trade'); }
function smaxOffer(pid, yrs) {
  const p = findPlayer(+pid), u = G.user; if (!p || p.team !== u) return { ok: false, msg: '우리 선수가 아닙니다' }; if (!['off', 'pre'].includes(G.phase)) return { ok: false, msg: '슈퍼맥스 연장은 오프시즌~프리시즌에만 제시할 수 있습니다' };
  const e = smaxElig(p, u); if (!e) return { ok: false, msg: '슈퍼맥스 자격이 없습니다' }; if (typeof trqOpen === 'function' && trqOpen(p)) return { ok: false, msg: '트레이드를 요청한 선수라 연장 제안에 응하지 않습니다' }; if (p.smaxTry === G.year) return { ok: false, msg: '이번 오프시즌 제시는 이미 끝났습니다' }; yrs = +yrs; if (!(yrs >= 1 && yrs <= 5)) return { ok: false, msg: '기간은 1~5년' };
  p.smaxTry = G.year; const acc = hrand('smaxacc', p.id, G.year) < smaxProb(p) * (yrs >= 4 ? 1 : .85);
  if (acc) { smaxSign(p, u, yrs, e); if (typeof remember === 'function') remember('PL' + p.id, 'contract', `슈퍼맥스 연장 ${yrs}년 합의`); return { ok: true, msg: `${p.name} 슈퍼맥스 연장 합의: ${fmt(e.sal)} × ${yrs}년 (현 계약 종료 후)` }; }
  p.mood = Math.max(0, (p.mood || 60) - 4); (p.flag = p.flag || []).push('smax_rej'); if (typeof remember === 'function') remember('PL' + p.id, 'contract', '슈퍼맥스 연장 제안을 거절했다');
  say(`[계약] ${p.name}, ${ABBR[u]}의 슈퍼맥스 연장 제안 거절 — 에이전트 "시장 상황을 보겠다"`, 'hot'); return { ok: false, msg: `${p.name}이(가) 거절했습니다. 에이전트: "지금은 서명하지 않겠습니다. 시장 상황을 보겠습니다."` };
}
function smaxByMsg(m, key) {
  const p = findPlayer(m.data.pid); if (!p) { m.res = '해당 없음'; return; }
  if (key === 'offer5' || key === 'offer4') { const r = smaxOffer(p.id, key === 'offer5' ? 5 : 4); m.res = r.msg; return; }
  p.mood = Math.max(0, (p.mood || 60) - 8); p.smaxTry = G.year; if (typeof remember === 'function') remember('PL' + p.id, 'contract', '구단이 슈퍼맥스를 제시하지 않았다'); m.res = `${p.name}에게 슈퍼맥스 미제시 — 선수가 서운해합니다`;
}
function cbaOffseason() {   /* draftFinish 뒤(G.year 증가 후, 'off'): 슈퍼맥스 자격 알림·AI 슈퍼맥스 */
  const u = G.user;
  for (let t = 0; t < 30; t++) for (const p of G.teams[t]) { const e = smaxElig(p, t); if (!e || p.smaxQ === G.year) continue; p.smaxQ = G.year;
    if (t === u) { addMsg({ from: '샐러리캡 담당', type: 'smax', crit: true, title: `슈퍼맥스 자격: ${p.name}`, data: { pid: p.id },
        body: `${p.name}(${p.age}세, ${e.yos}시즌 경력)이 지명선수 연장(슈퍼맥스) 자격을 얻었습니다. 근거: ${smaxWhy(e)}.\n조건: 캡의 35%(${fmt(e.sal)}) × 최대 5년, 현 계약(${p.years}년 남음) 종료 후 적용. 프리시즌까지 제시할 수 있고, 수락 여부는 선수 의사에 달려 있습니다.${e.est ? '\n(재직 기간은 실제 자료가 없어 추정으로 판정했습니다.)' : ''}`,
        opts: [{ k: 'offer5', l: '5년 제시' }, { k: 'offer4', l: '4년 제시' }, { k: 'pass', l: '제시하지 않음' }], def: 'pass' }); continue; }
    const g = typeof finAIg === 'function' && G.fin ? finAIg(t).grade : 'A'; if (p.est < 84 || g === 'B' || g === 'C') continue; p.smaxTry = G.year;
    if (hrand('smaxai', p.id, G.year) < smaxProb(p)) smaxSign(p, t, 5, e); else { p.mood = Math.max(0, (p.mood || 60) - 4); say(`[계약] ${p.name}(${ABBR[t]}), 슈퍼맥스 연장 거절 — 이적 가능성 거론`, 'news'); } }
}
function cbaSeasonStart() { for (const m of G.inbox || []) if (m.type === 'smax' && m.opts && m.st !== 'done') { m.st = 'done'; smaxByMsg(m, m.def); m.res = '개막 — 기본안: ' + m.res; } }
function smaxConsent(p, dest) {   /* 슈퍼맥스 보유 선수의 트레이드 동의(숨김): 행선지 지난 시즌 승률 */
  const w = G.wins && G.wins[dest] != null ? G.wins[dest] / 82 : .5; return hrand('smaxtr', p.id, G.year, dest) < .15 + .6 * w;
}

// ── 트레이드 예외(TPE) — 룰_트레이드FA [Traded Player Exception] · hoopsrumors TPE 용어집(2024-06) ──
/* 생성: 거래 전·뒤 모두 캡 위인 팀이 선수를 보내고 연봉을 덜 받으면(비동시 거래) — 매칭에 필요 없는 선수 한 명의 연봉, 없으면 가장 큰 연봉 − 받은 연봉.
   사용: 1년 안에 한 거래에서 받는 연봉 합이 남은 금액(+$0.25M, 1차 에이프런 아래 팀) 안이면 매칭 없이 흡수, 남은 금액은 계속 쓸 수 있다(부분 사용).
   다른 예외·선수 연봉과 합칠 수 없음 · 거래 뒤 1차 에이프런 위면 지난 리그 해에 만든 TPE는 못 씀 · 사인 앤 트레이드로 생긴 TPE는 거래 뒤 2차 에이프런 위면 못 씀.
   우리 팀 TPE는 캡 공간 계산에 잡히고(포기해야 캡 공간을 쓸 수 있음), FA 서명에는 쓸 수 없다. */
const dOrd = () => { const [y, m, d] = dateParts(); return Date.UTC(y, m - 1, d) / 864e5; };
function tpeList(t) { if (!G) return []; const now = dOrd(); G.tpe = (G.tpe || []).filter(x => x.exp > now && x.left > 1e-6); return t == null ? G.tpe : G.tpe.filter(x => x.t === t); }
function tpeUsable(x, payAfter) { const k = price(G.year), e = 1e-6; if (x.y !== G.year && payAfter > P.AP1 * k + e) return false; if (x.snt && payAfter > P.AP2 * k + e) return false; return true; }
function tpeFor(t, inS, payAfter) { const k = price(G.year), pad = payAfter <= P.AP1 * k + 1e-6 ? .25 * k : 0; if (!(inS > 1e-6)) return null;
  return tpeList(t).filter(x => !x.dpe && tpeUsable(x, payAfter) && inS <= x.left + pad + 1e-6).sort((a, b) => a.left - b.left)[0] || null; }
function tpeMake(t, outL, inS, payBefore, payAfter, snt) {
  const k = price(G.year), cap = P.CAP * k, e = 1e-6; if (payAfter <= cap + e || payBefore <= cap + e) return null;
  const L = outL.filter(p => tradeSal(p) > 0).sort((a, b) => tradeSal(b) - tradeSal(a)); if (!L.length) return null; const outS = L.reduce((a, p) => a + tradeSal(p), 0);
  let amt = 0, who = null;
  for (const c of L) { const rest = outS - tradeSal(c); if (inS <= e || (rest > e && !tradeMatchErr(t, inS, rest, L.length - 1, payAfter, L.filter(q => q !== c).reduce((a, q) => Math.max(a, tradeSal(q)), 0), inS))) { amt = tradeSal(c); who = c; break; } }
  if (!who && tradeSal(L[0]) - inS > e) { amt = tradeSal(L[0]) - inS; who = L[0]; }
  if (!who || amt < P.MINSAL * k - e) return null;
  const [y, m, d] = dateParts(), x = { id: (G.tpeId = (G.tpeId || 0) + 1), t, amt, left: amt, y: G.year, d: dateStr(), exp: Date.UTC(y + 1, m - 1, d) / 864e5, from: who.name, snt: !!snt };
  (G.tpe = G.tpe || []).push(x); if (t === G.user) say(`[TPE] ${fmt(amt)} 트레이드 예외 생성 (${who.name} 트레이드, 1년 안에 사용)`, 'trade'); return x;
}
function tpeUse(t, id, inS) { const x = (G.tpe || []).find(z => z.id === id); if (!x) return; if (x.dpe) { x.left = 0; x.used = dateStr(); if (t === G.user) say(`[DPE] ${x.from} 장애 선수 예외로 ${fmt(inS)} 흡수`, 'trade'); return; }   /* DPE(cbax.js): 한 명에게만 — 남은 금액 없음 */ if (x.y !== G.year) hcSet(t, 1); x.left = Math.max(0, x.left - inS); if (t === G.user) say(`[TPE] ${x.from} TPE로 ${fmt(inS)} 흡수 — 남은 ${fmt(x.left)}`, 'trade'); }
function tpeHold(t) { return tpeList(t).filter(x => !x.dpe).reduce((a, x) => a + x.left, 0); }
function tpeRenounce(id) { const x = (G.tpe || []).find(z => z.id === +id && z.t === G.user); if (!x) return { ok: false, msg: '포기할 TPE가 없습니다.' }; G.tpe.splice(G.tpe.indexOf(x), 1); return { ok: true, msg: `${x.from} TPE(${fmt(x.left)})를 포기했습니다.` }; }
const tpeExpTxt = x => { const dt = new Date(x.exp * 864e5); return `${dt.getUTCFullYear()}.${dt.getUTCMonth() + 1}.${dt.getUTCDate()}`; };
