'use strict';
/* 루키 계약 후속: 수상·선정 이력, 3·4년차 팀 옵션(우리 결정), 루키 맥스 연장(DRPE)
   룰: 드래프트_드래프트데이 4-1(1라운드 2+2, 팀 옵션 3·4년차, 옵션 포기 시 제한 FA 자격, 루키 맥스 연장·최대 5년)·룰_CBA재정 §79(A 구조·B 지정 루키 연장 25%/30%·C 타이밍 7/1~10/15)
   ─ 이력(p.hon): 게임 내 시즌 기록으로만 쌓는다(올스타 선정 pickAllstar, 시즌 종료 awards: MVP·DPOY·올-NBA 3팀). 올-NBA는 MVP와 같은 공개 성적 점수 상위 15명(1·2·3팀 5명씩, 포지션 무시)의 단순화 선정이다. 실제 NBA 과거 이력은 데이터가 없어 반영하지 않는다.
   ─ 팀 옵션: 1라운드 지명자는 4년 계약(1~2년차 보장, 3·4년차 팀 옵션). 우리 선수는 오프시즌에 행사/포기를 직접 정한다(소식함, 기본안=행사 또는 추정 64 미만이면 포기). 포기하면 FA 풀로 나간다(제한 FA 매칭권은 미구현).
   ─ 루키 연장(DRPE): 1라운드 지명자의 3번째 시즌이 끝난 오프시즌~프리시즌(7/1~10/15 창구의 단순화). 연봉 상한 캡의 25%, 지정 자격(올-NBA 1회·MVP·DPOY·올스타 2회 이상)이면 5년까지, 올-NBA 1팀 2회 또는 MVP면 30%.
     선수 요구액은 시장가 기반 숨은 값(화면은 에이전트 요구 범위만). 합의하면 현 계약 종료 후 p.ext로 적용. */
const DRPE_STD = .25, DRPE_DES = .30;
const honOf = p => p.hon || (p.hon = { as: 0, mvp: 0, dpoy: 0, a1: 0, a2: 0, a3: 0, y: [] });
function honorsAS(sel) { for (const id of [...sel.E, ...sel.W]) { const p = findPlayer(id); if (p) { const h = honOf(p); h.as++; h.y.push({ y: G.year, k: 'as' }); } } }
function honorsSeason(aw) {
  if (G.honY === G.year) return; G.honY = G.year; const S = G.S; if (!S) return;
  const pl = awPool(15).filter(p => S.rec[p.team]), ppg = p => p.ss.pts / p.ss.g, sc = p => ppg(p) + (p.ovr - 70) * .9 + S.rec[p.team][0] * .12;
  pl.sort((a, b) => sc(b) - sc(a)).slice(0, 15).forEach((p, i) => { const h = honOf(p), k = 'a' + (Math.floor(i / 5) + 1); h[k]++; h.y.push({ y: G.year, k }); });
  if (aw.MVP) { const p = findPlayer(aw.MVP); if (p) { const h = honOf(p); h.mvp++; h.y.push({ y: G.year, k: 'mvp' }); } }
  if (aw.올해의수비수) { const p = findPlayer(aw.올해의수비수); if (p) { const h = honOf(p); h.dpoy++; h.y.push({ y: G.year, k: 'dpoy' }); } }
  /* 2026-12-19: 선수 카드 수상 내역용 기록만 더 남긴다(신인왕·기량발전상·득점왕). 판정·결과에는 쓰지 않는다 */
  for (const [k, id] of [['roy', aw.신인왕], ['mip', aw.기량발전상], ['scor', aw.득점왕]]) { const p = id && findPlayer(id); if (p) { const h = honOf(p); h[k] = (h[k] || 0) + 1; h.y.push({ y: G.year, k }); } }
}
const honText = p => { const h = p.hon; if (!h) return ''; const a = []; if (h.mvp) a.push(`MVP ${h.mvp}`); if (h.fmvp) a.push(`파이널 MVP ${h.fmvp}`); if (h.dpoy) a.push(`DPOY ${h.dpoy}`); if (h.roy) a.push('신인왕'); if (h.mip) a.push(`기량발전상 ${h.mip}`); if (h.scor) a.push(`득점왕 ${h.scor}`); const n = h.a1 + h.a2 + h.a3; if (n) a.push(`올-NBA ${n}회${h.a1 ? `(1팀 ${h.a1})` : ''}`); if (h.as) a.push(`올스타 ${h.as}회`); return a.join(' · '); };

/* ── 팀 옵션 ── */
function rookieContract(p, slot, y0) {   /* draftApply·스태시 합류 (1라운드): 4년, 3·4년차 팀 옵션, 실제 스케일처럼 해마다 인상(engine rookieSched). y0 = 계약 첫 시즌 */
  y0 = y0 == null ? G.year + 1 : y0; p.sched = rookieSched(p.pick || 30, slot); p.opt = [[y0 + 2, 'TO'], [y0 + 3, 'TO']];
}
function rkSetSal(p, sal) { const f = p.sal > 0 ? sal / p.sal : 1; p.sal = sal; if (p.sched) p.sched = p.sched.map(x => x * f); }
function rkOptAsk(p, o, next) {   /* engine contractOptions: 우리 루키 스케일 팀 옵션은 직접 결정 */
  const yr = o[0] - (p.draftYear || 0), def = p.est >= 64 ? 'yes' : 'no';
  addMsg({ from: '운영팀', type: 'rk_opt', crit: true, title: `팀 옵션 결정: ${p.name} (${yr}년차)`, data: { pid: p.id }, body: `${p.name}(${p.age}세, ${posKo(p)}, 지명 ${p.pick || '-'}순위)의 ${yr}년차 팀 옵션 연봉은 ${mon(next)}입니다. 행사하면 다음 시즌까지 보장됩니다. 포기하면 계약이 끝나 FA 시장으로 나갑니다(제한 FA 매칭권은 구현돼 있지 않습니다).\n추정 OVR ${ovrShow(p)} · ${estLabel(p)}${p.hon ? ' · ' + honText(p) : ''}\n오프시즌 안에 정하지 않으면 개막 때 기본안(${def === 'yes' ? '행사' : '포기'})으로 처리됩니다.`, opts: [{ k: 'yes', l: `행사 (${mon(next)})` }, { k: 'no', l: '포기 → FA' }], def });
}
function rkOptByMsg(m, key) {
  const p = findPlayer(m.data.pid); if (!p || p.team !== me() || key !== 'no') return; const R = G.teams[me()]; if (R.length <= 12 && G.phase !== 'draft') { m.res = (m.res || '') + ' (로스터 12명 미만이 되어 행사로 유지)'; return; }
  R.splice(R.indexOf(p), 1); p.team = null; p.sal = 0; p.years = 0; p.sched = null; p.opt = null; p.rookie = false; G.fa.push(p); say(`${p.name} 팀 옵션 포기 → FA`, 'hot');
}

/* ── 루키 맥스 연장 ── */
function drpeInfo(p) {
  if (!p || p.team !== me() || !p.rookie || !p.pick || p.pick > 30 || p.draftYear == null) return null;
  if (G.year - p.draftYear - 1 !== 3 || !(p.years >= 1) || p.ext || p.drpe || !['off', 'pre'].includes(G.phase)) return null;
  const des = typeof desAward === 'function' ? !!desAward(p) : false, top = des;   /* §79-B: 수상 기준 충족 → 캡 30%, 아니면 25% */
  return { des, top, pct: top ? DRPE_DES : DRPE_STD, max: Math.min(capNow() * (top ? DRPE_DES : DRPE_STD), P.MAXSAL * price(G.year)), maxYrs: des ? 5 : 4 };
}
function drpeAsk(p) { G.extAsk = G.extAsk || {}; return G.extAsk[p.id] || (G.extAsk[p.id] = marketOffer(p, G.year + 1, 0)); }
function drpeOffer(pid, sal, yrs) {
  const p = findPlayer(pid), i = drpeInfo(p); if (!i) return { ok: false, msg: '지금은 루키 연장 대상이 아닙니다.' };
  if (yrs < 1 || yrs > i.maxYrs) return { ok: false, msg: `연장 기간은 최대 ${i.maxYrs}년입니다.` }; if (sal > i.max + 1e-9) return { ok: false, msg: `연봉 상한(캡의 ${Math.round(i.pct * 100)}% = ${fmt(i.max)})을 넘습니다.` };
  const o = drpeAsk(p), ask = o.sal * (1 + Math.max(0, 60 - p.mood) * .004) * (i.des ? 1.04 : 1), need = ask * (yrs >= o.yrs ? .97 : yrs < 2 ? 1.04 : 1);
  if (sal >= need) { p.ext = { sal, years: yrs }; p.drpe = true; p.mood = Math.min(100, p.mood + 8); say(`루키 연장 합의: ${p.name} (${fmt(sal)}×${yrs}년, 현 계약 종료 후)`, 'trade'); return { ok: true, msg: `연장 합의! ${fmt(sal)} × ${yrs}년 (현 계약 종료 후 적용)` }; }
  p.mood -= 3; return { ok: false, msg: sal >= need * .93 ? '근접했지만 부족합니다. 조금 더 올려 주세요.' : '요구 조건과 차이가 큽니다.' };
}
const drpeList = () => G.user == null ? [] : G.teams[me()].filter(p => drpeInfo(p));

/* ── 제한 FA(RFA) · QO · 오퍼시트 ──
   룰: 룰_CBA재정 QO(1라운드 4년차 연봉 140~160%(순번 비례) / 2라운드·언드래프트 max(이전 연봉 135%, 최저 연봉 + $200K), QO 수락 시 1년 계약→다음 해 UFA, 미제출 시 UFA)·RFA(타 팀 오퍼시트에 원 소속 매칭권), 룰_트레이드FA RFA(매칭 시 오퍼시트 조건 그대로 잔류, 미매칭 시 이적)
   ─ 루키 스케일 계약이 끝나는 선수는 오프시즌 정산에서 p.rkExp(마지막 연봉·순번·QO 금액)를 달고 나온다.
   ─ 우리: 재계약 대기 명단의 루키 출신에게 QO를 제출하면 RFA. AI 구단이 오프시즌 3~4일차에 오퍼시트를 낼 수 있고(해시 확률), 우리가 매칭(오퍼시트 조건 그대로 재계약, 페이롤 한도 확인)하거나 보내 준다. 개막까지 오퍼시트가 없거나 남으면 QO 1년 계약을 맺고 다음 해 UFA. QO를 내지 않은 선수는 UFA(기존 재계약·FA 흐름).
   ─ AI: 루키 출신을 붙잡는 AI 구단의 선수는 오프시즌(off·pre) 동안 RFA(p.rfaY). 우리가 오퍼시트(연봉·기간)를 내면 원 소속이 숨은 기준(페이롤 한도·시장가 대비 금액·기여도)으로 매칭 여부를 정한다. 미매칭이면 우리 선수가 된다.
   단순화: 48시간 매칭 기간은 즉시 결정, 독소 조항(poison pill)·QO 거부 후 이탈·QO 철회 없음. */
/* QO(2023 CBA, 2023 드래프트부터): 1라운드 = 4년차 연봉 × 140%(1순위)~160%(30순위, 순번에 비례) / 그 밖의 3년 이하 선수 = max(직전 연봉 135%, 최저 연봉 + $200K)
   (hoopsrumors QO 용어집 2026-05).
   선발 기준(starter criteria, 2026-12-18): 직전 시즌 선발 41경기 또는 2,000분, 또는 직전 두 시즌 평균이 그만큼이면 충족.
   · 1~14순위가 못 채우면 QO = 15순위 금액 · 10~30순위가 채우면 9순위 금액 · 2라운드·언드래프트가 채우면 21순위 금액(일반 QO보다 크면).
   'n순위 금액' = 같은 해 루키 스케일 n순위 4년차 연봉 × n순위 QO 비율. 선발 = 그 경기 출전 분 상위 5명(engine.js boxRec). */
const QO_1R = pick => 1.4 + .2 * (Math.max(1, Math.min(30, pick)) - 1) / 29, QO_2R = 1.35, QO_ADD = .2;
const qoPickAmt = n => rookieSched(n, rookieSal(n, G.year - 3))[3] * QO_1R(n);   /* n순위 QO 금액(4년 전 계약 시작 기준 스케일) */
function qoStarter(p) {   /* 선발 기준 충족 여부 — 끝난 시즌(G.year)과 그 전 시즌. 기록이 없는 시즌은 0 */
  const ln = y => { const h = (p.hist || []).filter(e => e[0] === y).pop(), x = h && h[7]; return { gs: x && x.length > 14 ? x[14] : 0, min: x ? x[1] : 0 }; };
  const a = p.ss && G.phase !== 'off' ? { gs: p.ss.gs || 0, min: p.ss.min || 0 } : ln(G.year), b = ln(G.year - 1);
  return a.gs >= 41 || a.min >= 2000 || (a.gs + b.gs) / 2 >= 41 || (a.min + b.min) / 2 >= 2000;
}
function rkExpTag(p) {   /* offseasonRest: 루키 스케일 계약 종료 선수에 QO 정보를 붙임 */
  const r1 = p.pick && p.pick <= 30, prev = p.sal, k = price(G.year + 1), st = qoStarter(p);
  let qo = r1 ? Math.max(prev * QO_1R(p.pick), minPay(p, G.year + 1)) : Math.max(prev * QO_2R, minPay(p, G.year + 1) + QO_ADD * k), sc = null;
  if (r1 && p.pick <= 14 && !st) { qo = Math.max(qoPickAmt(15), minPay(p, G.year + 1)); sc = 'down'; }
  else if (r1 && p.pick >= 10 && st) { const a = qoPickAmt(9); if (a > qo) { qo = a; sc = 'up'; } }
  else if (!r1 && st) { const a = qoPickAmt(21); if (a > qo) { qo = a; sc = 'up'; } }
  p.rkExp = { pick: p.pick || null, prev, qo, r1: !!r1, y: G.year, st, sc };
}
function rfaOpen(p, yr) { p.rfaY = yr; p.rfaT = p.team; }
const rfaOn = () => ['off', 'pre'].includes(G.phase);
function rfaPoolAI() { if (!rfaOn() || G.user == null) return []; const out = []; for (let t = 0; t < 30; t++) if (t !== me()) for (const p of G.teams[t]) if (p.rfaY === G.year && p.rfaT === t && p.rkExp) out.push(p); return out.sort((a, b) => b.est - a.est); }
function qoSubmit(pid) {
  const p = G.pending.find(q => q.id === pid); if (!p || !p.rkExp) return { ok: false, msg: 'QO 대상이 아닙니다(루키 스케일 계약이 끝난 선수만).' };
  if (!rfaOn()) return { ok: false, msg: '오프시즌·프리시즌에만 제출할 수 있습니다.' }; if (p.rfa) return { ok: false, msg: '이미 QO를 제출했습니다.' };
  p.rfa = { qo: p.rkExp.qo, y: G.year, yrs: p.years }; say(`QO 제출: ${p.name} (${fmt(p.rkExp.qo)}, RFA)`, 'info'); return { ok: true, msg: `${p.name} QO ${fmt(p.rkExp.qo)} 제출 — 제한 FA(오퍼시트 시 매칭권 보유)` };
}
function qoWithdraw(pid) { const p = G.pending.find(q => q.id === pid); if (!p || !p.rfa) return { ok: false, msg: '제출한 QO가 없습니다.' }; p.rfa = null; return { ok: true, msg: `${p.name} QO 철회 — UFA 흐름으로 돌아갑니다.` }; }
/* 오프시즌 3~4일차: AI가 우리 RFA에게 오퍼시트 (game.js stepCore off) */
function rfaTick() {
  if ((typeof lbLocked === 'function' && lbLocked())) return;
  if (G.phase !== 'off' || (G.t !== 3 && G.t !== 4) || G.user == null) return;
  for (const p of G.pending) { if (!p.rfa || p.rfa.sheet || hrand('rfaosh', G.year, p.id, G.t) >= (p.est >= 62 ? .35 : .08)) continue;
    const base = p.sal, cand = [...Array(30).keys()].filter(t => t !== me() && G.teams[t].length < 15).map(t => [t, payroll(t)]).filter(([t, pay]) => pay + base <= Math.min(P.AP1 * price(G.year), aiPayCap(t, G.year))).sort((a, b) => hrand('rfat', G.year, p.id, a[0]) - hrand('rfat', G.year, p.id, b[0]));
    if (!cand.length) continue; const t = cand[0][0], sal = Math.round(Math.min(base * (1 + hrand('rfas', G.year, p.id) * .18), typeof arenasCap === 'function' ? arenasCap(p) : Infinity) * 100) / 100,   /* 아레나스 조항(cbax.js) */ yrs = Math.max(2, Math.min(5, p.years)); p.rfa.sheet = { t, sal, yrs };
    addMsg({ from: `${teamName(t)} 단장`, type: 'rfa_match', crit: true, title: `오퍼시트 도착: ${p.name} (${ABBR[t]})`, data: { pid: p.id }, body: `${teamName(t)}이(가) 제한 FA ${p.name}에게 ${fmt(sal)} × ${yrs}년 오퍼시트를 냈습니다. 우리가 매칭하면 이 조건 그대로 재계약하고, 포기하면 선수는 ${ABBR[t]}로 이적합니다(QO ${fmt(p.rfa.qo)}).\\n추정 OVR ${ovrShow(p)} · ${p.age}세 · ${estLabel(p)}\\n시즌이 시작되기 전까지 정해야 하며, 정하지 않으면 포기로 처리됩니다.`, opts: [{ k: 'yes', l: `매칭 (${fmt(sal)} × ${yrs}년)` }, { k: 'no', l: '포기 → 이적' }], def: 'no' }); }
}
function rfaMatchByMsg(m, key) {
  const p = G.pending.find(q => q.id === m.data.pid); if (!p || !p.rfa || !p.rfa.sheet) return; const sh = p.rfa.sheet, R = G.teams[me()];
  if (key === 'yes') { const g = typeof ownerGate === 'function' ? ownerGate(sh.sal) : { ok: true }; if (R.length < 15 && g.ok) { const prev = prevSalOf(p); p.sal = sh.sal; p.years = sh.yrs; p.rfa = null; p.rkExp = null; G.pending.splice(G.pending.indexOf(p), 1); p.team = me(); R.push(p); if (typeof markRS === 'function') markRS(p, me(), prev); assignRoles(me()); say(`RFA 매칭: ${p.name} (${fmt(sh.sal)}×${sh.yrs}년)`, 'trade'); return; }
    m.res = (m.res || '') + ` — 매칭 불가(${R.length >= 15 ? '로스터 15명' : g.msg}) → 이적`; }
  const T = G.teams[sh.t]; G.pending.splice(G.pending.indexOf(p), 1); p.sal = sh.sal; p.years = sh.yrs; p.team = sh.t; p.rfa = null; p.rkExp = null; p.rookie = false; T.push(p); if (typeof markFA === 'function') markFA(p, sh.t);
  while (T.length > 15) { const c = T.reduce((a, b) => a.est < b.est ? a : b); if (c === p) break; cutPlayer(sh.t, c, { kind: 'cut' }); } assignRoles(sh.t); say(`RFA 이적: ${p.name} → ${ABBR[sh.t]} (${fmt(sh.sal)}×${sh.yrs}년, 우리는 매칭하지 않음)`, 'trade');
}
/* 개막(normalizeUser): 남은 오퍼시트는 포기, 남은 우리 RFA는 QO 1년 계약 수락 */
function rfaQoAccept() {
  if (G.user == null) return; for (const m of G.inbox) if (m.type === 'rfa_match' && m.st !== 'done') { m.st = 'done'; m.res = '기한 지남 — 기본안: 포기 → 이적'; rfaMatchByMsg(m, 'no'); }
  const R = G.teams[me()]; for (const p of G.pending.slice()) { if (!p.rfa) continue; G.pending.splice(G.pending.indexOf(p), 1);
    if (R.length < 15) { p.sal = p.rfa.qo; p.years = 1; p.team = me(); p.rookie = false; p.qo = G.year; p.rfa = null; p.rkExp = null; R.push(p); say(`QO 수락: ${p.name} 1년 ${fmt(p.sal)} (다음 해 UFA)`, 'info'); } else { p.rfa = null; G.fa.push(p); } }
}
/* 우리 → AI 구단 RFA 오퍼시트 */
function rfaOffer(pid, sal, yrs) {
  const p = findPlayer(pid); if (!p || !rfaPoolAI().includes(p)) return { ok: false, msg: '제한 FA 오퍼시트를 낼 수 없는 선수입니다.' }; if (p.rfaTry === G.year) return { ok: false, msg: '이번 오프시즌에는 이미 오퍼시트를 냈습니다.' };
  const u = me(), t = p.team, R = G.teams[u], k = price(G.year); if (yrs < 1 || yrs > 4) return { ok: false, msg: '오퍼시트는 1~4년입니다.' };   /* 2023 CBA: 오퍼시트 최대 4년, 맥스는 선수 경력별(25/30/35%) — 예전에는 5년·35% 맥스까지 낼 수 있었다 */
  if (sal > maxFor(p) + 1e-9) return { ok: false, msg: `맥스(경력 ${yosAt(p)}년 → ${fmt(maxFor(p))})를 넘을 수 없습니다.` };
  if (typeof arenasCap === 'function' && sal > arenasCap(p, k) + 1e-9) return { ok: false, msg: `아레나스 조항: 경력 ${yosAt(p)}년 제한 FA에게 내는 오퍼시트는 첫해 연봉이 NT-MLE(${fmt(arenasCap(p, k))})를 넘을 수 없습니다.` }; if (sal < p.sal * .97) return { ok: false, msg: `선수가 응하지 않습니다(요구 ≈ ${fmt(p.sal)} 이상).` };
  if (R.length >= 15) return { ok: false, msg: '로스터가 가득 찼습니다(15명).' };
  const pay = payroll(u), cap = capNow(), hold = typeof capHolds === 'function' ? capHolds() : 0; const ex = excPick(u, sal, yrs, pay, hold, G.year, null), how = ex.how;
  if (how && pay + sal > hcLine(u, k) + 1e-6) return { ok: false, msg: `이번 시즌 에이프런 하드캡이 걸려 있어 서명 뒤 ${fmt(hcLine(u, k))}를 넘을 수 없습니다.` };
  if (!how) return { ok: false, msg: ex.msg ? `오퍼시트: ${ex.msg}` : `캡 공간·예외로 낼 수 없는 금액입니다 (페이롤 ${fmt(pay)}${hold > 0 ? ` + 캡 홀드 ${fmt(hold)}` : ''} / 캡 ${fmt(cap)}).` };
  if (typeof ownerGate === 'function') { const g = ownerGate(sal); if (!g.ok) return g; }
  p.rfaTry = G.year; const after = payroll(t) + (sal - p.sal), can = after <= aiPayCap(t, G.year) && G.teams[t].length >= 12;
  const match = can && sal <= p.sal * 1.4 && (sal <= p.sal * 1.06 || hrand('rfamatch', G.year, p.id, t) < .75);
  if (match) { p.sal = sal; p.years = yrs; p.rfaY = null; say(`RFA 매칭: ${ABBR[t]}가 ${p.name}의 오퍼시트(${fmt(sal)}×${yrs}년)를 매칭`, 'news'); return { ok: false, matched: true, msg: `${teamName(t)}이(가) 오퍼시트를 매칭했습니다. ${p.name}은(는) ${fmt(sal)} × ${yrs}년으로 잔류합니다.` }; }
  excUse(u, how, sal); G.teams[t].splice(G.teams[t].indexOf(p), 1); p.team = u; p.sal = sal; p.years = yrs; p.rfaY = null; p.rkExp = null; p.rookie = false; R.push(p); if (typeof markFA === 'function') markFA(p, u); if (G.teams[t].length < 13) G.teams[t].push(makeFiller(t)); assignRoles(u); assignRoles(t);
  say(`RFA 영입: ${p.name} (${how}, ${fmt(sal)}×${yrs}년, ${ABBR[t]}는 매칭하지 않음)`, 'trade'); return { ok: true, msg: `${teamName(t)}이(가) 매칭하지 않았습니다. ${p.name} 영입 완료 (${how}, ${fmt(sal)} × ${yrs}년)` };
}
if (typeof module !== 'undefined') module.exports = { honText };
