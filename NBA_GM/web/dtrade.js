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
function dtAssets(t, excl) { const d = G.draft, out = []; for (let k = d.i; k < 60; k++) if (d.seq[k] === t && !excl.includes(k)) out.push({ s: k }); for (const k of picksOf(t)) out.push({ k: k.id }); return out; }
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
// 실행: A가 aS 순번·aK 미래 지명권을 B에, B가 bS·bK를 A에
function dtExec(A, B, aS, aK, bS, bK, kind) {
  const d = G.draft, dt = ensureDT();
  for (const s of aS) d.seq[s] = B; for (const s of bS) d.seq[s] = A;
  d.via = d.seq.map((t, i) => t !== d.orig[i] ? d.orig[i] : null);
  const note = to => `${draftYearNow()} 드래프트 당일 트레이드로 ${ABBR[to]} 이동`;
  for (const id of aK) { const k = pickById(id); k.own = B; k.note = (k.note ? k.note + ' · ' : '') + note(B); }
  for (const id of bK) { const k = pickById(id); k.own = A; k.note = (k.note ? k.note + ' · ' : '') + note(A); }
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
  const d = G.draft; if (G.user == null || G.phase !== 'draft' || !d || i >= 30 || !d.salt) return; const dt = ensureDT(), H = d.seq[i];
  if (H === me() || dt.n >= DT_MAX_AI || dt.done === i) return; dt.done = i;
  const tH = dtTarget(H, i), down = dtMode(H) === 'rebuild' && tH && tH.r >= 2 && hrand('dtdown', d.salt, H, i) < .10;
  const want = [];
  for (let j = i + 3; j <= Math.min(29, i + DT_SPAN); j++) { const U = d.seq[j]; if (U === me() || U === H || want.some(w => w.U === U)) continue;
    if (d.seq.slice(i + 1, j).includes(U)) continue;   // 더 가까운 순번을 이미 가진 팀은 그 순번으로 판단
    const tg = dtTarget(U, i); if (!tg || tg.r >= j - i - 1) continue;   // 내 1순위가 내 차례 전에 사라질 것으로 보임
    const p = dtMode(U) === 'contend' ? .20 : .07; if (down || hrand('dtup', d.salt, U, i) < p) want.push({ U, j }); }
  if (!want.length) return;
  const race = want.length >= 2 && hrand('dtrace', d.salt, i) < .05;
  let best = null; for (const w of want) { const need = dtNeed(H, i, w.j) * (race ? 1.25 : 1), max = dtMax(w.U, i, w.j) * (race ? 1.3 : 1), pk = dtPackage(w.U, H, i, w.j, need, max); if (pk && (!best || pk.valH > best.pk.valH)) best = { w, pk }; }
  if (!best) return; const { w, pk } = best;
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
function dtPropose(iT, give) {
  const d = G.draft, dt = ensureDT(); if (!d || G.phase !== 'draft' || d.i >= 60) return { ok: false, msg: '드래프트 중이 아닙니다.' };
  if (!(iT >= d.i) || d.seq[iT] === me()) return { ok: false, msg: '앞으로 올 다른 팀의 순번을 고르세요.' };
  const H = d.seq[iT], A = (give || []).map(g => g[0] === 's' ? { s: +g.slice(2) } : { k: g.slice(2) });
  if (!A.length) return { ok: false, msg: '내줄 순번이나 지명권을 고르세요.' };
  if (A.some(a => a.s != null ? !(a.s >= d.i && d.seq[a.s] === me()) : !(pickById(a.k) && pickById(a.k).own === me()))) return { ok: false, msg: '잘못된 자산 선택' };
  if (A.some(a => a.s != null && a.s < iT)) return { ok: false, msg: '더 앞 순번을 내주는 거래는 트레이드업이 아닙니다. 우리 차례에 트레이드다운 문의를 이용하세요.' };
  const K = A.filter(a => a.k).map(a => a.k); if (!dtStepOk(me(), K)) return { ok: false, msg: '스텝이언 룰: 1라운드 지명권이 2년 연속 비게 됩니다.' };
  dt.tries[iT] = dt.tries[iT] || 0; if (dt.tries[iT] >= DT_TRY) return { ok: false, msg: `${ABBR[H]}: "이 순번 얘기는 이제 그만하죠." (같은 순번 제안은 ${DT_TRY}번까지)` };
  dt.tries[iT]++;
  const jMin = Math.min(...A.filter(a => a.s != null).map(a => a.s), 60), val = A.reduce((s, a) => s + dtVal(H, a), 0), need = dtNeed(H, iT, jMin);
  if (val >= need) { const e = dtExec(me(), H, A.filter(a => a.s != null).map(a => a.s), K, [iT], [], 'up'); dt.msg = `✅ ${ABBR[H]} 수락: ${iT + 1}번 획득 (내준 것 ${e.ga})`; return { ok: true, msg: dt.msg }; }
  dt.msg = `${ABBR[H]}: ${val >= need * .85 ? '"조금만 더 얹어 주시면 생각해 보죠."' : '"그 조건으로는 순번을 내줄 수 없습니다."'} (${iT + 1}번 제안 ${dt.tries[iT]}/${DT_TRY})`;
  return { ok: false, msg: dt.msg };
}
if (typeof module !== 'undefined') module.exports = { dtV };
