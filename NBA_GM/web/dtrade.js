'use strict';
/* 드래프트 데이 지명권 트레이드업/다운 (룰_드래프트 Step 3 트레이드업/다운 조건 · 드래프트 당일 이벤트 표, 드래프트_드래프트데이 [트레이드 업 드라마])
   - AI↔AI(1라운드, 드래프트당 최대 DT_MAX_AI건): 지명 직전마다 검토.
       트레이드업: 뒤 순번(3~8칸 뒤) 팀의 내부 보드 1순위가 그 전에 지명될 것으로 보이면, 우승 경쟁 팀 20%(그 외 7%) 확률로 협상 타진.
       트레이드다운: 현재 순번 팀이 리빌딩이고 자기 1순위가 몇 칸 뒤까지 남을 것으로 보이면 10% 확률로 순번을 내놓는다.
       같은 순번을 노리는 팀이 둘 이상이면 5% 확률로 경쟁(값 상승).
   - AI→우리: 우리 차례에 뒤 순번 팀이 전화(올라오고 싶은 팀만). 우리가 '트레이드다운 문의'를 하면 관심 팀 제안을 모아 본다.
   - 우리→AI 트레이드업: 앞 순번을 골라 우리 순번·미래 지명권을 묶어 제안. 상대는 숨은 기준으로 판단하고 답은 말로만(수락/근접/차이 큼), 같은 순번에 3번까지.
   가치: picks.js 순번 가치표(PICK_VAL, 엔진 관측 기반)와 aiPickVal(미래 지명권, 팀 상황 반영). 판단은 공개 빅보드·각 팀 자체 보드(aiBoardScore)만 쓰고,
   확률은 드래프트·팀·순번 해시로 결정(주 난수열 불변, 같은 상황 같은 결과). 스텝이언 룰은 미래 1라운드 지명권을 넘길 때 검사.
   summer.js 다음, logos.js 앞에 로드. */
const DT_MAX_AI = 4, DT_TRY = 3, DT_SPAN = 8;
const dtV = i => slotVal(i + 1);
function ensureDT() { const d = G.draft; if (!d) return null; d.dt = d.dt || { n: 0, log: [], no: {}, inq: {}, tries: {}, msg: null }; if (!d.orig) d.orig = d.seq.slice(); return d.dt; }
// t 구단이 지금 고를 선수(자체 보드)와 그 선수의 남은 공개 빅보드 순위
function dtTarget(t, i) {
  const d = G.draft, rem = d.cls.filter(x => !x.drafted); if (!rem.length) return null;
  let best = null; for (const p of rem.slice(0, i < 30 ? 12 : 18)) { const sc = aiBoardScore(t, p, d.salt).sc; if (!best || sc > best.sc) best = { p, sc }; }
  return { p: best.p, r: rem.indexOf(best.p) };
}
const dtMode = t => typeof teamMode === 'function' ? teamMode(t) : 'middle';
// 내려가는 팀(H)이 i를 내주고 j로 갈 때 받아야 하는 가치(숨은 값)
function dtNeed(H, i, j) { const tg = dtTarget(H, i), lose = tg && tg.r < j - i; return dtV(i) * (dtMode(H) === 'rebuild' ? 1 : 1.1) + (lose ? .15 * dtV(i) : 0); }
// 올라가는 팀(U)이 i를 위해 낼 수 있는 최대(자기 평가 기준)
function dtMax(U, i, j) { const tg = dtTarget(U, i); return dtV(i) * (1.1 + (tg && tg.r === 0 ? .25 : 0) + (dtMode(U) === 'contend' ? .1 : 0)); }
// 자산: 이번 드래프트 남은 순번 + 미래 지명권
function dtAssets(t, excl) { const d = G.draft, out = []; for (let k = d.i; k < 60; k++) if (d.seq[k] === t && !excl.includes(k)) out.push({ s: k }); for (const k of picksOf(t)) if (!k.cur) out.push({ k: k.id }); return out; }
const dtVal = (who, a) => a.s != null ? dtV(a.s) : aiPickVal(who, a.k);
const dtName = a => a.s != null ? `올해 ${a.s + 1}번` : pickName(pickById(a.k), true);
function dtStepOk(t, ids) { if (!ids.length) return true; const sim = G.picks.map(k => ids.includes(k.id) ? Object.assign({}, k, { own: -1 }) : k); return stepienGaps(t, sim).length <= stepienGaps(t, G.picks).length; }
// U가 j(+추가 자산)로 H의 i를 산다. H 기준 need 이상, U 기준 max 이하인 가장 싼 묶음
function dtPackage(U, H, i, j, need, max) {
  const base = dtV(j); if (base >= need) return base <= max ? { extra: [], valH: base } : null;
  const c = dtAssets(U, [j]).filter(a => a.s == null || a.s > j).map(a => ({ a, vH: dtVal(H, a), vU: dtVal(U, a) })).filter(x => x.vH > .3).sort((x, y) => x.vH - y.vH).slice(0, 14);
  const ok = L => base + L.reduce((s, x) => s + x.vH, 0) >= need && base + L.reduce((s, x) => s + x.vU, 0) <= max && dtStepOk(U, L.filter(x => x.a.k).map(x => x.a.k));
  for (const x of c) if (ok([x])) return { extra: [x.a], valH: base + x.vH };
  let best = null; for (let p = 0; p < c.length; p++) for (let q = p + 1; q < c.length; q++) { const L = [c[p], c[q]]; if (ok(L)) { const v = c[p].vH + c[q].vH; if (!best || v < best.v) best = { L, v }; } }
  return best ? { extra: best.L.map(x => x.a), valH: base + best.v } : null;
}
// 자산 이동: A가 aS 순번·aK 미래 지명권을 B에, B가 bS·bK를 A에 (원장의 올해 순번 항목도 맞춘다)
function dtMove(A, B, aS, aK, bS, bK) {
  const d = G.draft; for (const s of aS) d.seq[s] = B; for (const s of bS) d.seq[s] = A;
  d.via = d.seq.map((t, i) => t !== d.orig[i] ? d.orig[i] : null);
  const note = to => `${draftYearNow()} 드래프트 당일 트레이드로 ${ABBR[to]} 이동`;
  for (const id of aK) { const k = pickById(id); k.own = B; k.note = (k.note ? k.note + ' · ' : '') + note(B); }
  for (const id of bK) { const k = pickById(id); k.own = A; k.note = (k.note ? k.note + ' · ' : '') + note(A); }
  if (typeof curPickSync === 'function') curPickSync();
}
// 실행: A가 aS 순번·aK 미래 지명권을 B에, B가 bS·bK를 A에
function dtExec(A, B, aS, aK, bS, bK, kind) {
  const d = G.draft, dt = ensureDT();
  dtMove(A, B, aS, aK, bS, bK);
  const nm = (S, K) => S.map(s => `${s + 1}번`).concat(K.map(id => pickName(pickById(id), true))).join(' + ');
  const e = { at: d.i + 1, a: A, b: B, ga: nm(aS, aK), gb: nm(bS, bK), kind }; dt.log.push(e);
  const top = Math.min(...aS.concat(bS)); const up = bS.includes(top) ? A : B;
  const drama = top < 10 && hrand('dtdrama', d.salt, top) < .25;
  say(`${drama ? '💥 마감 직전 대형 트레이드 업! ' : '🔁 [드래프트 트레이드] '}${ABBR[up]}가 ${top + 1}번으로 올라감 — ${ABBR[A]} ${e.ga} ↔ ${ABBR[B]} ${e.gb}${kind === 'race' ? ' (복수 구단 경쟁)' : ''}`, drama || A === me() || B === me() ? 'hot' : 'trade');
  if ((A === me() || B === me()) && up === me() && drama) G.metrics.media = clamp(G.metrics.media + 1, 0, 100);
  return e;
}
// ── AI↔AI: aiPickAt 직전 ──
function dtAIBefore(i) {
  if (i >= 30 && typeof dtCashAI === 'function') dtCashAI(i);
  const d = G.draft; if (G.user == null || G.phase !== 'draft' || !d || i >= 30 || !d.salt) return; const dt = ensureDT(), H = d.seq[i];
  if (H === me() || dt.done === i) return; dt.done = i; if (dt.n >= DT_MAX_AI) { dtVetAI(i); return; }
  const tH = dtTarget(H, i), down = dtMode(H) === 'rebuild' && tH && tH.r >= 2 && hrand('dtdown', d.salt, H, i) < .10;
  const want = [];
  for (let j = i + 3; j <= Math.min(29, i + DT_SPAN); j++) { const U = d.seq[j]; if (U === me() || U === H || want.some(w => w.U === U)) continue;
    if (d.seq.slice(i + 1, j).includes(U)) continue;   // 더 가까운 순번을 이미 가진 팀은 그 순번으로 판단
    const tg = dtTarget(U, i); if (!tg || tg.r >= j - i - 1) continue;   // 내 1순위가 내 차례 전에 사라질 것으로 보임
    const p = dtMode(U) === 'contend' ? .20 : .07; if (down || hrand('dtup', d.salt, U, i) < p) want.push({ U, j }); }
  if (!want.length) { dtVetAI(i); return; }
  const race = want.length >= 2 && hrand('dtrace', d.salt, i) < .05;
  let best = null; for (const w of want) { const need = dtNeed(H, i, w.j) * (race ? 1.25 : 1), max = dtMax(w.U, i, w.j) * (race ? 1.3 : 1), pk = dtPackage(w.U, H, i, w.j, need, max); if (pk && (!best || pk.valH > best.pk.valH)) best = { w, pk }; }
  if (!best) { dtVetAI(i); return; } const { w, pk } = best;
  dtExec(w.U, H, [w.j, ...pk.extra.filter(a => a.s != null).map(a => a.s)], pk.extra.filter(a => a.k).map(a => a.k), [i], [], race ? 'race' : down ? 'down' : 'up'); dt.n++;
}
// ── AI→우리: 우리 차례에 온 제안 (inq=트레이드다운 문의) ──
function dtUserOffers(i, inq) {
  const d = G.draft; if (!d || d.seq[i] !== me() || G.phase !== 'draft') return []; const dt = ensureDT(); if (dt.no[i] && !inq) return [];
  const out = [], seen = new Set(), lim = i < 30 ? 29 : 59;
  for (let j = i + 1; j <= Math.min(lim, i + 10); j++) { const U = d.seq[j]; if (U === me() || seen.has(U)) continue; seen.add(U);
    const tg = dtTarget(U, i); if (!tg || tg.r >= j - i) continue;
    if (!inq && hrand('dtcall', d.salt, U, i) >= (dtMode(U) === 'contend' ? .45 : .2)) continue;
    const pk = dtPackage(U, me(), i, j, dtV(i) * (inq ? .95 : 1.05), dtMax(U, i, j)); if (!pk) continue;
    out.push({ U, j, extra: pk.extra, txt: [`올해 ${j + 1}번`].concat(pk.extra.map(dtName)).join(' + ') }); if (out.length >= 3) break; }
  if (!inq && out.length >= 2 && hrand('dtrace', d.salt, i) < .3) { out.race = true; }   // 두 팀 이상이 동시에 전화
  return out;
}
function dtAccept(idx, inq) {
  const d = G.draft, i = d.i, L = dtUserOffers(i, inq), o = L[idx]; if (!o) return { ok: false, msg: '제안이 더 이상 유효하지 않습니다.' };
  const e = dtExec(o.U, me(), [o.j, ...o.extra.filter(a => a.s != null).map(a => a.s)], o.extra.filter(a => a.k).map(a => a.k), [i], [], 'down');
  return { ok: true, msg: `트레이드다운: 우리 ${i + 1}번 → ${ABBR[o.U]}, 받은 것 ${e.ga}` };
}
function dtDecline() { const d = G.draft, dt = ensureDT(); dt.no[d.i] = true; return { ok: true, msg: '제안을 모두 거절했습니다.' }; }
// ── 우리→AI 트레이드업 제안 (give: 's:순번' 또는 'k:지명권id') ──
function dtPropose(iT, give, cash = 0) {
  const d = G.draft, dt = ensureDT(); if (!d || G.phase !== 'draft' || d.i >= 60) return { ok: false, msg: '드래프트 중이 아닙니다.' };
  if (!(iT >= d.i) || d.seq[iT] === me()) return { ok: false, msg: '앞으로 올 다른 팀의 순번을 고르세요.' };
  const H = d.seq[iT], A = (give || []).map(g => g[0] === 's' ? { s: +g.slice(2) } : { k: g.slice(2) });
  cash = Math.max(0, Math.round((+cash || 0) * 1000) / 1000); if (!A.length && !(cash > 0)) return { ok: false, msg: '내줄 순번·지명권·현금을 고르세요.' };
  if (cash > 0) { if (payroll(me()) > P.AP2 * price(G.year)) return { ok: false, msg: '2차 에이프런 위라 현금을 보낼 수 없습니다.' };   /* 룰_트레이드FA §78-E */
    if (cash > cashRoom(me(), 's') + 1e-6) return { ok: false, msg: `현금 보내기 한도 초과(이번 리그 해 남은 한도 ${fmtC(cashRoom(me(), 's'))})` }; if (cash > cashRoom(H, 'r') + 1e-6) return { ok: false, msg: `${ABBR[H]} 현금 받기 한도 초과(남은 한도 ${fmtC(cashRoom(H, 'r'))})` }; }
  if (A.some(a => a.s != null ? !(a.s >= d.i && d.seq[a.s] === me()) : !(pickById(a.k) && pickById(a.k).own === me()))) return { ok: false, msg: '잘못된 자산 선택' };
  if (A.some(a => a.s != null && a.s < iT)) return { ok: false, msg: '더 앞 순번을 내주는 거래는 트레이드업이 아닙니다. 우리 차례에 트레이드다운 문의를 이용하세요.' };
  const K = A.filter(a => a.k).map(a => a.k); if (!dtStepOk(me(), K)) return { ok: false, msg: '스텝이언 룰: 1라운드 지명권이 2년 연속 비게 됩니다.' };
  dt.tries[iT] = dt.tries[iT] || 0; if (dt.tries[iT] >= DT_TRY) return { ok: false, msg: `${ABBR[H]}: "이 순번 얘기는 이제 그만하죠." (같은 순번 제안은 ${DT_TRY}번까지)` };
  dt.tries[iT]++;
  const jMin = Math.min(...A.filter(a => a.s != null).map(a => a.s), 60), val = A.reduce((s, a) => s + dtVal(H, a), 0) + CASH_V * cash / price(G.year), need = dtNeed(H, iT, jMin);   /* 현금: 실제 2라운드 매입가와 같은 비율 */
  if (val >= need) { const e = dtExec(me(), H, A.filter(a => a.s != null).map(a => a.s), K, [iT], [], 'up'); if (cash > 0) { cashMove(me(), H, cash); e.ga = (e.ga ? e.ga + ' + ' : '') + '현금 ' + fmtC(cash); } dt.msg = `✅ ${ABBR[H]} 수락: ${iT + 1}번 획득 (내준 것 ${e.ga})`; return { ok: true, msg: dt.msg }; }
  dt.msg = `${ABBR[H]}: ${val >= need * .85 ? '"조금만 더 얹어 주시면 생각해 보죠."' : '"그 조건으로는 순번을 내줄 수 없습니다."'} (${iT + 1}번 제안 ${dt.tries[iT]}/${DT_TRY})`;
  return { ok: false, msg: dt.msg };
}

// ═══ 드래프트 당일 선수 포함 트레이드 · 지명 직후 권리 트레이드 ═══
/* 근거: 드래프트_드래프트데이 2-2(당일 거래 자산 = 올해 순번·미래 지명권·기존 선수, 연봉 매칭 당일 예외) · 2-3(권리 트레이드),
         룰_트레이드FA(드래프트 당일 협상 최대 2라운드).
   - 올해 남은 순번은 원장에 '올해 N번' 항목으로 올라가 트레이드 화면·협상실에서 선수와 섞어 거래한다(picks.js curPickSync).
   - 방금 지명한 선수는 계약 전 '지명 권리': 급여 매칭에서 0(trade_talk.js tradeSal), 드래프트 중 로스터 한도 21명.
   - AI↔AI 베테랑 거래: 지명 차례인 우승 경쟁 팀이 순번(+연봉 맞춤 선수)을 리빌딩 팀의 베테랑과 바꾼다. 두 팀 모두 aiTradeEval로 이득일 때만.
   - AI↔AI 권리 트레이드: 지명 직후, 그 선수가 자기 보드 1순위였던 뒤 순번 팀이 순번(+지명권)으로 권리를 사 간다.
   - AI→우리 권리 제안: 우리가 지명한 직후 같은 조건의 팀이 전화한다. 다음 지명이 나오기 전까지만 유효.
   판단은 각 팀 자체 보드(aiBoardScore)·aiView 관측·순번 가치표만, 확률은 드래프트 해시(주 난수열 불변). */
const DT_MAX_VET = 2, DT_MAX_RT = 3;
const dtPl = (t, id) => G.teams[t].find(x => x.id === id);
function dtVetAI(i) {
  const d = G.draft, dt = ensureDT(), H = d.seq[i];
  if (H === me() || (dt.vet || 0) >= DT_MAX_VET || i >= 30 || dtMode(H) !== 'contend') return false;
  const kid = curPickId(draftYearNow(), i), K = pickById(kid); if (!K || K.own !== H) return false;
  const cands = [];
  for (let B = 0; B < 30; B++) { if (B === H || B === me() || dtMode(B) !== 'rebuild') continue;
    for (const X of G.teams[B]) if (X.age >= 26 && X.est >= 70 && !freshRight(X) && !isCore(B, X)) cands.push({ B, X, v: aiVal(H, X) }); }
  cands.sort((a, b) => b.v - a.v);
  for (const { B, X } of cands.slice(0, 10)) {
    /* 급여 매칭: 덜 아끼는 선수 8명 중 1~3명 조합에서 연봉 합이 양쪽 125% 규칙 창에 드는 것을 가치가 낮은 순으로 시도
       (싼 벤치만 붙이면 대형 계약을 못 맞추고, 비싼 선수만 붙이면 상대가 못 받는다) */
    const pool = G.teams[H].filter(p => !freshRight(p) && !isCore(H, p) && p.sal > .5).sort((a, b) => aiVal(H, a) - aiVal(H, b)).slice(0, 8), combos = [[]];
    for (let a = 0; a < pool.length; a++) { combos.push([pool[a]]); for (let b = a + 1; b < pool.length; b++) { combos.push([pool[a], pool[b]]); for (let c = b + 1; c < pool.length; c++) combos.push([pool[a], pool[b], pool[c]]); } }
    const sum = L => L.reduce((s, p) => s + p.sal, 0), val = L => L.reduce((s, p) => s + aiVal(H, p), 0), lo = X.sal / 1.25 - .2, hi = X.sal * 1.25 + .2;
    const tries = combos.filter(L => !L.length || (sum(L) >= lo && sum(L) <= hi)).sort((a, b) => val(a) - val(b)).slice(0, 6);
    let outP = [], lg = { ok: false };
    for (const L of tries) { lg = tradeLegal(H, L.map(p => p.id), B, [X.id], [kid], []); if (lg.ok) { outP = L; break; } }
    if (!lg.ok) continue;
    if (!aiTradeEval(H, [X], outP, [], [kid], { panic: true }).ok || !aiTradeEval(B, outP, [X], [kid], [], { panic: true }).ok) continue;   /* 지명 시계가 도는 동안: 데드라인과 같은 시간 압박 */
    if (hrand('dtvet', d.salt, H, i, X.id) >= .45) return false;   /* 성사 가능한 거래가 있어도 실제로 전화가 오가는 건 일부 */
    const ga = [`올해 ${i + 1}번`].concat(outP.map(p => p.name)).join(' + ');
    const r = execTradeAB(H, B, outP.map(p => p.id), [X.id], [kid], [], 'draft'); if (!r.ok) continue;
    dt.vet = (dt.vet || 0) + 1; dt.log.push({ at: i + 1, a: H, b: B, ga, gb: X.name, kind: 'vet' });
    say(`🔁 [드래프트 트레이드] ${ABBR[H]}가 ${i + 1}번을 내주고 즉시 전력 ${X.name} 영입 — ${ABBR[H]} ${ga} ↔ ${ABBR[B]} ${X.name}`, 'trade');
    return true;
  }
  return false;
}
// p를 자기 보드 1순위로 보던(남은 후보보다 확실히 위) 뒤 순번 보유 팀들
function dtRightsBuyers(A, i, p) {
  const d = G.draft, rem = d.cls.filter(x => !x.drafted && x.id !== p.id), out = [];
  for (let B = 0; B < 30; B++) { if (B === A || B === me() || G.teams[B].length >= DRAFT_ROSTER_MAX) continue;
    const j = d.seq.findIndex((t, k) => k > i && t === B); if (j < 0) continue;
    const sp = aiBoardScore(B, p, d.salt).sc, alt = rem.slice(0, j < 30 ? 12 : 18).reduce((m, q) => Math.max(m, aiBoardScore(B, q, d.salt).sc), -1e9);
    if (sp >= alt + .8) out.push({ B, j, edge: sp - alt }); }
  return out.sort((a, b) => b.edge - a.edge);
}
const dtRtMax = (B, i, edge) => dtV(i) * (1.1 + Math.min(.3, edge * .06) + (dtMode(B) === 'contend' ? .1 : 0));
// A가 i번으로 지명한 pid의 권리를 B에 넘기고, B의 순번 S·지명권 K를 받는다
function dtRightsExec(A, B, pid, i, S, K) {
  const d = G.draft, dt = ensureDT(), p = dtPl(A, pid); if (!p) return null;
  G.teams[A].splice(G.teams[A].indexOf(p), 1); p.team = B; G.teams[B].push(p); p.mpgTarget = null;
  const c = d.cls.find(x => x.id === pid); if (c && c !== p) c.team = B;   // 불러온 세이브에서는 클래스 사본이 따로 있음
  const e0 = d.log.find(x => x.id === pid); if (e0) e0.rt = B;
  dtMove(B, A, S, K, [], []); assignRoles(A); assignRoles(B);
  const gb = S.map(s => `${s + 1}번`).concat(K.map(id => pickName(pickById(id), true))).join(' + ');
  const e = { at: i + 1, a: A, b: B, ga: `${p.name} 권리`, gb, kind: 'rights' }; dt.log.push(e);
  G.tradeLog = G.tradeLog || []; G.tradeLog.push({ d: dateStr(), y: G.year, a: A, b: B, give: [p.name + ' (지명 권리)'], get: gb.split(' + '), ai: A !== me() && B !== me(), tag: 'rights' });
  say(`📝 [권리 트레이드] ${ABBR[A]}가 ${i + 1}번으로 지명한 ${p.name}의 권리를 ${ABBR[B]}에 넘김 — 대가 ${gb}`, A === me() || B === me() ? 'hot' : 'trade');
  if (A === me() && typeof remember === 'function') remember('PL' + pid, 'traded', `지명 직후 ${teamName(B)}로 권리 트레이드됨`);
  return e;
}
// AI↔AI: AI 지명 직후 (aiPickAt, d.i는 아직 i)
function dtRightsAI(i, p) {
  if (p.stashOf != null) return;
  const d = G.draft; if (G.user == null || G.phase !== 'draft' || !d || !d.salt || i < 8) return; const dt = ensureDT(), A = d.seq[i];
  if (A === me() || (dt.rt || 0) >= DT_MAX_RT || hrand('dtrt', d.salt, A, i) >= .07) return;
  for (const b of dtRightsBuyers(A, i, p).slice(0, 2)) {
    const pk = dtPackage(b.B, A, i, b.j, dtV(i) * (dtMode(A) === 'contend' ? 1 : 1.05), dtRtMax(b.B, i, b.edge)); if (!pk) continue;
    dtRightsExec(A, b.B, p.id, i, [b.j, ...pk.extra.filter(a => a.s != null).map(a => a.s)], pk.extra.filter(a => a.k).map(a => a.k)); dt.rt = (dt.rt || 0) + 1; return;
  }
}
// AI→우리: 우리가 i번으로 p를 지명한 직후 (draftUserPick, d.i는 아직 i). 다음 지명 전까지 유효
function dtRightsUser(i, p) {
  if (p.stashOf != null) return; const d = G.draft; if (!d || !d.salt || G.user == null) return; const dt = ensureDT(), offs = [];
  for (const b of dtRightsBuyers(me(), i, p)) {
    if (hrand('dtrtcall', d.salt, b.B, i) >= (dtMode(b.B) === 'contend' ? .6 : .4)) continue;
    const pk = dtPackage(b.B, me(), i, b.j, dtV(i) * 1.02, dtRtMax(b.B, i, b.edge)); if (!pk) continue;
    offs.push({ B: b.B, S: [b.j, ...pk.extra.filter(a => a.s != null).map(a => a.s)], K: pk.extra.filter(a => a.k).map(a => a.k), txt: [`올해 ${b.j + 1}번`].concat(pk.extra.map(dtName)).join(' + ') });
    if (offs.length >= 3) break; }
  dt.rtOff = offs.length ? { i, pid: p.id, name: p.name, at: i + 1, offs } : null;
}
function dtRightsOpen() { const d = G.draft; if (!d || G.phase !== 'draft' || d.done) return null; const o = ensureDT().rtOff; return o && d.i === o.at ? o : null; }
function dtRightsAccept(n) {
  const o = dtRightsOpen(), x = o && o.offs[n]; if (!x) return { ok: false, msg: '제안이 만료됐습니다(다음 지명이 이미 나왔습니다).' };
  const d = G.draft; if (x.S.some(s => s < d.i || d.seq[s] !== x.B) || x.K.some(id => !pickById(id) || pickById(id).own !== x.B) || !dtPl(me(), o.pid)) { ensureDT().rtOff = null; return { ok: false, msg: '그사이 자산이 바뀌어 제안이 무효가 됐습니다.' }; }
  const e = dtRightsExec(me(), x.B, o.pid, o.i, x.S, x.K); ensureDT().rtOff = null;
  return e ? { ok: true, msg: `${o.name}의 권리를 ${ABBR[x.B]}에 넘기고 ${x.txt}을(를) 받았습니다.` } : { ok: false, msg: '거래 실패' };
}
function dtRightsDecline() { ensureDT().rtOff = null; return { ok: true, msg: '권리 제안을 모두 거절했습니다.' }; }
// 트레이드 화면·협상실에서 드래프트 중 체결된 거래를 드래프트룸 기록에 남김
function dtNoteTrade(a, b, lg) {
  const d = G.draft; if (!d || G.phase !== 'draft' || d.done) return; const dt = ensureDT();
  for (const [P, to] of [[lg.gv, b], [lg.gt, a]]) for (const p of P) if (freshRight(p)) { const e = d.log.find(x => x.id === p.id); if (e) e.rt = to; }
  const nm = (P, K) => P.map(p => p.name + (freshRight(p) ? ' 권리' : '')).concat(K.map(k => pickName(k, true))).join(' + ') || '-';
  dt.log.push({ at: d.i + 1, a, b, ga: nm(lg.gv, lg.kg), gb: nm(lg.gt, lg.kt), kind: 'player' });
}
// 드래프트 종료: 올해 순번 항목 삭제, 그 순번이 걸린 협상 종료
function dtCloseDraft() {
  if (typeof curPickSync === 'function') curPickSync(); if (G.draft && G.draft.dt) G.draft.dt.rtOff = null;
  if (typeof curPickVoid === 'function') curPickVoid(id => /^D\d/.test(id));
}

if (typeof module !== 'undefined') module.exports = { dtV };

// ═══ 드래프트 당일 2라운드 지명권 현금 매입 (AI↔AI) ═══
/* 근거: Hoops Rumors 2025-26 트레이드 현금 집계 — 2026 드래프트 당일 2라운드 지명권 현금 매입 7건(37·38·52·53·55·56·56번), 값 $1.5M~$2.5M(캡 $154.6M 기준),
   이른 순번일수록 비쌈. 사는 팀은 로스터 자리가 있고 자기 보드의 선수를 노리는 팀, 파는 팀은 로스터가 차 있거나 우승 경쟁 팀이 많다.
   - 차례가 오기 직전, 그 순번 팀이 팔 의향(로스터·모드·순번에 따른 확률)이 있고 사겠다는 팀이 있으면 현금만 받고 순번을 넘긴다.
   - 현금 한도: 보내는 팀 보내기 한도·받는 팀 받기 한도(finance.js cashRoom), 2차 에이프런 위 팀은 보낼 수 없음.
   - 값: 31번 캡의 1.62%($2.5M) → 58번 0.97%($1.5M)에 해시 ±10%. 드래프트당 최대 DT_MAX_CASH건, 확률은 드래프트 해시(주 난수열 불변). */
const DT_MAX_CASH = 9;
const dtCashPrice = i => { const d = G.draft, b = (2.5 - (Math.min(58, i) - 30) / 28) / 154.647 * capNow(); return Math.round(b * (.9 + .2 * hrand('dtcp', d.salt, i)) * 1000) / 1000; };
function dtCashBuyers(H, i, amt) {
  const d = G.draft, ap2 = P.AP2 * price(G.year), out = [];
  for (let B = 0; B < 30; B++) { if (B === H || B === me() || G.teams[B].length >= 17) continue;
    if (d.seq.slice(i + 1, i + 4).includes(B)) continue;   // 바로 뒤에 자기 순번이 있으면 살 이유가 없다
    if (cashRoom(B, 's') < amt || payroll(B) > ap2) continue;
    const tg = dtTarget(B, i); if (!tg || tg.r > 2) continue;   // 자기 보드 위 선수가 아직 남아 있을 때만
    if (hrand('dtcb', d.salt, B, i) < .3) out.push({ B, h: hrand('dtco', d.salt, B, i) }); }
  return out.sort((a, b) => a.h - b.h);
}
function dtCashAI(i) {
  const d = G.draft; if (G.user == null || G.phase !== 'draft' || !d || !d.salt || i < 30 || i > 57) return; const H = d.seq[i]; if (H === me()) return;
  const dt = ensureDT(); if (dt.cdone === i) return; dt.cdone = i; if ((dt.cash || 0) >= DT_MAX_CASH) return;
  const ps = .21 + (G.teams[H].length >= 15 ? .10 : 0) + (dtMode(H) === 'contend' ? .05 : 0) + (i >= 45 ? .10 : 0); if (hrand('dtcs', d.salt, H, i) >= ps) return;
  const amt = dtCashPrice(i); if (cashRoom(H, 'r') < amt) return;
  const b = dtCashBuyers(H, i, amt)[0]; if (!b) return; const B = b.B;
  dtMove(H, B, [i], [], [], []); cashMove(B, H, amt); dt.cash = (dt.cash || 0) + 1;
  dt.log.push({ at: i + 1, a: H, b: B, ga: `${i + 1}번`, gb: '현금 ' + fmtC(amt), kind: 'cash' });
  G.tradeLog = G.tradeLog || []; G.tradeLog.push({ d: dateStr(), y: G.year, a: H, b: B, give: [`올해 ${i + 1}번`], get: ['현금 ' + fmtC(amt)], cash: [0, amt], ai: true, tag: 'cash' });
  say(`💵 [드래프트 트레이드] ${ABBR[B]}가 현금 ${fmtC(amt)}에 ${ABBR[H]}의 ${i + 1}번을 사들임`, 'trade');
}
