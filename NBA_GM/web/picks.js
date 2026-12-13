// ═══ 지명권 원장 (Pick Ledger) ═══
// 실제 리그: REALDATA.teams[*].picks (2027 Tankathon 2026-12-05, 2028~ B-Ref 2026-02-28 기준) + REALDATA.meta.pickDeals(스왑·묶음·이월 체인).
// 가상 리그·원자료 범위 밖 연도: 각 팀 자기 지명권으로 생성(src 'gen').
// 원장은 항상 '다가오는 드래프트'부터 7개 연도를 유지한다. 드래프트 때 보호·스왑·묶음을 적용해 실제 지명 팀을 정한다.
const PICK_YEARS = 7;
const draftYearNow = () => 2027 + G.year;          // G.year 시즌이 끝난 뒤 열리는 드래프트 연도
const abbrIdx = a => ABBR.indexOf(a);
function newPick(y, rd, orig, own, extra) { G.pkid = (G.pkid || 0) + 1; return Object.assign({ id: 'K' + G.pkid, y, rd, orig, own, prot: null, chain: null, fb: null, note: '', src: 'gen', certain: true }, extra || {}); }
function ensurePicks() {
  if (G.picks) { curPickSync(); return; } G.picks = []; G.pickSwaps = []; G.pickGroups = []; G.pickHist = [];
  const D = draftYearNow(), real = G.mode === 'real' && typeof REALDATA !== 'undefined' && G.year === 0 && ['pre', 'reg', 'po'].includes(G.phase) && REALDATA.teams[ABBR[0]].picks;   // 첫 드래프트 전까지만 실제 원장 사용
  if (real) {
    const pd = REALDATA.meta.pickDeals || {}, chains = pd.chains || [];
    for (let t = 0; t < 30; t++) for (const k of REALDATA.teams[ABBR[t]].picks || []) {
      if (k.year < D || k.year >= D + PICK_YEARS) continue; const own = abbrIdx(k.owner), orig = abbrIdx(k.original); if (own < 0 || orig < 0) continue;
      const ch = chains.find(c => c.year === k.year && c.round === k.round && c.original === k.original);
      let fb = null, chain = null, fbFinal = null; if (k.protection) { if (ch) { chain = ch.chain.slice(); fbFinal = ch.fallback === 'two-seconds' ? '2x2R' : ch.fallback === 'one-second' ? '2R' : 'convey'; } else if (/2R로 전환|2라운드/.test(k.note || '')) fbFinal = '2R'; else { fbFinal = 'convey'; chain = []; } fb = chain && chain.length ? 'convey' : fbFinal; }
      G.picks.push(newPick(k.year, k.round, orig, own, { prot: k.protection || null, chain, fb, fbFinal, note: k.note || '', src: k.source === 'tankathon' ? 'tankathon' : 'bbr', certain: k.certain !== false, fbGuess: !!k.protection && !ch && fb === 'convey' }));
    }
    for (const s of pd.swaps || []) { const h = abbrIdx(s.holder), gs = s.granters.map(abbrIdx); if (h >= 0 && gs.every(x => x >= 0) && s.year >= D) G.pickSwaps.push({ y: s.year, holder: h, granters: gs, prot: s.protection || null, note: s.note || '' }); }
    for (const g of pd.groups || []) { const ps = g.picks.map(abbrIdx), os = g.order.map(abbrIdx); if (ps.every(x => x >= 0) && os.every(x => x >= 0) && g.year >= D) G.pickGroups.push({ y: g.year, rd: g.round, picks: ps, order: os, protect: Object.fromEntries(Object.entries(g.protect || {}).map(([a, v]) => [abbrIdx(a), v])), note: g.note || '' }); }
  }
  for (let y = D; y < D + PICK_YEARS; y++) for (const rd of [1, 2]) for (let t = 0; t < 30; t++) if (!G.picks.some(k => k.y === y && k.rd === rd && k.orig === t)) G.picks.push(newPick(y, rd, t, t, { note: real ? '원자료 범위 밖 — 자체 지명권으로 생성' : '' }));
}
const pickById = id => (G.picks || []).find(k => k.id === id);
const picksOf = t => (G.picks || []).filter(k => k.own === t).sort((a, b) => a.y - b.y || a.rd - b.rd || a.orig - b.orig);
function pickName(k, short) {
  if (typeof k === 'string') k = pickById(k); if (!k) return '(소멸된 지명권)';
  if (k.cur) return short ? `올해 ${k.slot + 1}번(${k.rd}R${k.orig !== k.own ? ' ' + ABBR[k.orig] : ''})` : `${k.y} 드래프트 ${k.rd}R ${k.slot % 30 + 1}순위 · 전체 ${k.slot + 1}번 (${ABBR[k.orig]}${k.orig === k.own ? ' 자체' : ' 픽'}) · 진행 중`;
  const pr = k.prot ? ` Top-${k.prot} 보호` : '', sw = (G.pickSwaps || []).some(s => s.y === k.y && k.rd === 1 && (s.holder === k.orig || s.granters.includes(k.orig))) ? ' · 스왑 걸림' : '';
  return `${k.y} ${k.rd}R${k.orig !== k.own || !short ? ` (${ABBR[k.orig]}${k.orig === k.own ? ' 자체' : ''})` : ''}${pr}${short ? '' : sw}${frzOf(k) ? ' · 동결' : ''}${k.certain ? '' : ' (추정)'}`;
}
// 스텝이언 룰: 미래 1라운드를 연속 2년 비울 수 없다 (거래로 새로 생기는 위반만 막음)
function stepienGaps(t, picks) { const D = draftYearNow(), gaps = []; for (let y = D + 1; y < D + PICK_YEARS - 1; y++) { const has = yy => picks.some(k => k.own === t && k.rd === 1 && k.y === yy); if (!has(y) && !has(y + 1)) gaps.push(y); } return gaps; }

// ── 동결 픽 (룰_CBA재정 §4 [동결 픽], 2023 CBA) ──
// 정규시즌 종료 시점 페이롤이 2차 에이프런 초과 → 7년 뒤(그 시즌이 끝나는 해 + 7) 자체 1라운드 픽 동결(트레이드 불가).
// 이후 4시즌 중 2시즌 이상 다시 초과 → 그 픽은 성적과 상관없이 1라운드 맨 끝 순번 / 3시즌 이상 이하 → 동결 해제.
const frzOf = k => !!k && k.rd === 1 && k.orig === k.own && (G.frz || []).some(e => e.t === k.orig && e.dy === k.y && e.st !== 'free');
function frzSeason() {
  const line = P.AP2 * price(G.year), Y = draftYearNow(), over = []; G.frz = G.frz || []; for (let t = 0; t < 30; t++) if (payroll(t) > line + 1e-6) over.push(t);
  for (const e of G.frz) { if (e.st !== 'frz' || e.y0 >= G.year || e.n >= 4) continue; e.n++; if (over.includes(e.t)) e.ov++; else e.un++;
    if (e.ov >= 2) { e.st = 'last'; if (e.t === G.user) say(`[지명권] ${e.dy} 1라운드 동결 픽 — 동결 뒤 4시즌 중 2시즌 2차 에이프런 초과로 1라운드 맨 끝 순번으로 확정`, 'trade'); }
    else if (e.un >= 3) { e.st = 'free'; if (e.t === G.user) say(`[지명권] ${e.dy} 1라운드 픽 동결 해제 — 4시즌 중 3시즌 2차 에이프런 이하`, 'trade'); } }
  for (const t of over) if (!G.frz.some(e => e.t === t && e.dy === Y + 7)) { G.frz.push({ t, dy: Y + 7, y0: G.year, n: 0, ov: 0, un: 0, st: 'frz' });
    if (t === G.user) addMsg({ from: '사무국', type: 'cba', title: `${Y + 7} 1라운드 지명권 동결`, body: `정규시즌 종료 시점 페이롤이 2차 에이프런(${fmt(line)})을 넘어 ${Y + 7} 드래프트 자체 1라운드 지명권이 동결됐습니다. 트레이드할 수 없고, 앞으로 4시즌 중 2시즌 이상 다시 넘으면 1라운드 맨 끝 순번이 됩니다. 3시즌 이상 아래로 유지하면 풀립니다.` }); }
  G.frz = G.frz.filter(e => e.dy >= Y);
}
function frzDraftOrder(d) {   /* 'last' 판정 픽: 1라운드 맨 끝(30번)으로 — 여러 팀이면 원래 순서대로 뒤에 붙인다 */
  const Y = draftYearNow(), L = (G.frz || []).filter(e => e.dy === Y && e.st === 'last').map(e => e.t); if (!L.length) return;
  const r1 = d.seq.slice(0, 30), keep = r1.filter(t => !L.includes(t)), back = r1.filter(t => L.includes(t)); d.seq = keep.concat(back, d.seq.slice(30));
}

// ── 드래프트: 원래 순번(seq) → 실제 지명 팀 ──
function resolveDraftPicks(d) {
  ensurePicks(); frzDraftOrder(d); const Y = draftYearNow(), seq = d.seq, slotOf = (rd, orig) => { const i = seq.findIndex((t, j) => (rd === 1 ? j < 30 : j >= 30) && t === orig); return i < 0 ? 99 : i % 30 + 1; };
  const L = G.picks.filter(k => k.y === Y), get = (rd, orig) => L.find(k => k.rd === rd && k.orig === orig), ev = [];
  // 1) 보호 조건
  const inGroup = k => (G.pickGroups || []).some(g => g.y === Y && g.rd === k.rd && g.picks.includes(k.orig));   // 묶음 안의 보호는 묶음 정산에서 처리
  for (const k of L) { if (!k.prot || k.own === k.orig || inGroup(k)) continue; const s = slotOf(k.rd, k.orig); if (s > k.prot) continue;
    const to = k.own; k.own = k.orig; k.kept = true; ev.push(`${ABBR[k.orig]} ${Y} ${k.rd}R(${s}순위)은 Top-${k.prot} 보호로 ${ABBR[k.orig]}에 남음`);
    const n = G.picks.find(x => x.y === Y + 1 && x.rd === k.rd && x.orig === k.orig);
    if (k.fb === 'convey' && n && n.own === k.orig) { n.own = to; n.prot = k.chain && k.chain.length ? k.chain[0] : null; n.chain = k.chain ? k.chain.slice(1) : null; n.fbFinal = k.fbFinal; n.fb = n.prot ? (n.chain && n.chain.length ? 'convey' : (k.fbFinal || 'convey')) : null; n.fbGuess = k.fbGuess; n.note = `${Y} 보호 발동으로 이월${k.fbGuess ? ' (이월 조건은 추정)' : ''}`; ev.push(`→ ${Y + 1} ${ABBR[k.orig]} 1R이 ${ABBR[to]}로 이월${n.prot ? `(Top-${n.prot} 보호)` : '(무보호)'}`); }
    else { const want = k.fb === '2x2R' ? 2 : 1, got = []; for (const yy of [Y, Y + 1, Y + 2]) { if (got.length >= want) break; const s2 = G.picks.find(x => x.y === yy && x.rd === 2 && x.orig === k.orig && x.own === k.orig); if (s2) { s2.own = to; s2.note = `${Y} 1R 보호 발동 보상`; got.push(s2); } }
      ev.push(got.length ? `→ 대신 ${ABBR[to]}가 ${got.map(x => pickName(x, true)).join(', ')}을(를) 받음` : `→ 보상할 2라운드 지명권이 없어 권리 소멸`); }
  }
  // 2) 묶음(여러 픽 중 유리한 순서대로 배분)
  for (const g of (G.pickGroups || []).filter(g => g.y === Y)) {
    const ks = g.picks.map(o => get(g.rd, o)).filter(Boolean), kept = ks.filter(k => g.protect[k.orig] && slotOf(g.rd, k.orig) <= g.protect[k.orig]); let owners = g.order.slice();
    for (const k of kept) { k.own = k.orig; const i = owners.indexOf(k.orig); owners.splice(i >= 0 ? i : owners.length - 1, 1); }
    ks.filter(k => !kept.includes(k)).sort((a, b) => slotOf(g.rd, a.orig) - slotOf(g.rd, b.orig)).forEach((k, i) => { if (owners[i] != null) k.own = owners[i]; });
    ev.push(`묶음 정산: ${g.note}`);
  }
  // 3) 스왑 (1라운드)
  for (const s of (G.pickSwaps || []).filter(s => s.y === Y)) {
    const mine = get(1, s.holder); if (!mine) continue; const opts = s.granters.map(o => get(1, o)).filter(k => k && !(s.prot && slotOf(1, k.orig) <= s.prot)).sort((a, b) => slotOf(1, a.orig) - slotOf(1, b.orig));
    const best = opts[0]; if (best && slotOf(1, best.orig) < slotOf(1, mine.orig)) { const a = mine.own; mine.own = best.own; best.own = a; ev.push(`${ABBR[s.holder]}가 스왑 권리 행사: ${ABBR[best.orig]} 1R(${slotOf(1, best.orig)}순위) ↔ 자체 1R(${slotOf(1, mine.orig)}순위)`); }
  }
  d.orig = seq.slice(); d.seq = seq.map((t, i) => { const k = get(i < 30 ? 1 : 2, t); return k ? k.own : t; }); d.via = d.seq.map((t, i) => t !== d.orig[i] ? d.orig[i] : null); d.pickEv = ev;
  for (const e of ev) say('[지명권] ' + e, 'trade');
  // 4) 원장 정리: 이번 연도 소진, 7년째 자체 지명권 추가
  G.pickHist = (G.pickHist || []).concat(L.map(k => ({ y: k.y, rd: k.rd, orig: k.orig, own: k.own, slot: slotOf(k.rd, k.orig) }))).slice(-240);
  G.picks = G.picks.filter(k => k.y !== Y); G.pickSwaps = (G.pickSwaps || []).filter(s => s.y !== Y); G.pickGroups = (G.pickGroups || []).filter(g => g.y !== Y);
  for (const rd of [1, 2]) for (let t = 0; t < 30; t++) if (!G.picks.some(k => k.y === Y + PICK_YEARS && k.rd === rd && k.orig === t)) G.picks.push(newPick(Y + PICK_YEARS, rd, t, t));
}

// ── AI 단장의 지명권 평가 (숨은 값, 관측 전력만 사용) ──
function projSlot(orig) {
  const C = typeof mkCache === 'function' ? mkCache() : null; if (C && C.slot[orig] != null) return C.slot[orig]; const r = projSlot0(orig); if (C) C.slot[orig] = r; return r;
}
function projSlot0(orig) {
  const S = G.S; let sc = ratingEst(orig); if (G.phase === 'reg' && S && S.day > 0) { const [w, l] = S.rec[orig]; sc = sc * (1 - Math.min(.8, S.day / 82)) + (60 + 30 * w / Math.max(1, w + l)) * Math.min(.8, S.day / 82); }
  const all = [...Array(30).keys()].map(t => { let s = ratingEst(t); if (G.phase === 'reg' && S && S.day > 0) { const [w, l] = S.rec[t]; s = s * (1 - Math.min(.8, S.day / 82)) + (60 + 30 * w / Math.max(1, w + l)) * Math.min(.8, S.day / 82); } return s; }).sort((a, b) => a - b);
  return 1 + all.findIndex(s => s >= sc - 1e-9);
}
// 순번별 가치표: data/tools/pick_value_calib.js(엔진 드래프트에서 순번별 지명 선수의 관측 기반 가치 평균) − 대체 선수 수준 6.0
const PICK_VAL = [50.6, 47.8, 46.3, 38.9, 32.1, 32.1, 28.6, 23.2, 21.6, 21.3, 17.3, 15.6, 14.3, 11.2, 9.4, 8.4, 8.3, 8.3, 8.3, 8.3, 8.3, 8.3, 7.5, 7.5, 4.7, 4.4, 3.8, 3.8, 2.6, 2.6, 2.6, 2.6, 2.6, 2.6, 2.5, 1.8, 0.8, 0.8, 0.7, 0.6, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
/* 2라운드 시장 프리미엄(설계 추정): 엔진 관측 가치만으로는 2라운드가 0.5에 수렴하지만, 실제 시장에서 2라운드 지명권은 투웨이·저렴한 비보장 계약·트레이드 조정 화폐로 값이 있다
   (2~3장 ≈ 늦은 1라운드 1장). 31~35번은 이미 2.5 이상, 36번 +0.6, 37~45번 +0.8, 46~60번 +0.5 */
const PICK2_PREM = s => s <= 35 ? 0 : s === 36 ? .6 : s <= 45 ? .8 : .5;   // 순번 가치가 단조 감소하도록
const slotVal = s => { const i = clamp(Math.round(s), 1, 60); return PICK_VAL[i - 1] + PICK2_PREM(i); };
function aiPickVal(t, k, mo) {
  if (typeof k === 'string') k = pickById(k); if (!k) return 0;
  if (typeof AIV_MEMO !== 'undefined' && AIV_MEMO) { const key = 'K' + t + '|' + k.id + '|' + (mo || ''); let v = AIV_MEMO.get(key); if (v === undefined) { AIV_MEMO = null; try { v = aiPickVal(t, k, mo); } finally { AIV_MEMO = MT_MEMO_CUR; } AIV_MEMO.set(key, v); } return v; }
  if (k.cur) { return slotVal(k.slot + 1) * (typeof plPickMul === 'function' ? plPickMul(t, mo) : (() => { const m = mo || teamMode(t); return m === 'rebuild' ? 1.3 : m === 'contend' ? .75 : 1; })()); }   /* 진행 중인 드래프트 순번: 순번이 확정돼 있으므로 가치표 그대로 */
  const yo = Math.max(0, k.y - draftYearNow()), w = Math.min(.85, .15 + .2 * yo), proj = projSlot(k.orig) * (1 - w) + 15.5 * w, sd = 2.5 + 2.5 * yo;
  let v = 0, W = 0; for (let s = 1; s <= 30; s++) { const ww = Math.exp(-((s - proj) ** 2) / (2 * sd * sd)); W += ww;
    if (k.rd === 2) v += ww * slotVal(30 + s); else if (k.prot && s <= k.prot) v += ww * (k.fb === '2R' || k.fb === '2x2R' ? slotVal(45) * (k.fb === '2x2R' ? 2 : 1) : .35 * slotVal(15)); else v += ww * slotVal(s); }
  v /= W; v *= typeof plPickMul === 'function' ? plPickMul(t, mo) : (() => { const m = mo || teamMode(t); return m === 'rebuild' ? 1.3 : m === 'contend' ? .75 : 1; })(); return v * Math.pow(.92, yo);
}
// ── 진행 중인 드래프트 순번을 원장에 올림 (드래프트 당일 선수 포함 트레이드용) ──
// G.draft.seq가 원본. 원장 항목 {cur:true, slot}은 남은 순번마다 하나씩, 지명하면 사라지고 드래프트가 끝나면 모두 지운다.
// 트레이드가 항목 소유자(own)를 바꾸면 curPickPush()로 seq에 되돌려 쓴다. 사용자 없는 AI 전용 시뮬에서는 만들지 않는다.
const curPickId = (Y, s) => `D${Y}-${s + 1}`;
function curPickSync() {
  if (!G.picks) return; const d = G.draft, on = G.phase === 'draft' && d && !d.done && G.user != null && d.i < 60; if (on && !d.orig) d.orig = d.seq.slice();
  if (!on) { if (G.picks.some(k => k.cur)) G.picks = G.picks.filter(k => !k.cur); return; }
  const Y = draftYearNow(), from = Math.max(d.i, d.log ? d.log.length : 0); G.picks = G.picks.filter(k => !k.cur || (k.slot >= from && k.y === Y));
  for (let s = from; s < 60; s++) { const id = curPickId(Y, s); let k = G.picks.find(x => x.id === id);
    if (!k) { k = { id, y: Y, rd: s < 30 ? 1 : 2, orig: d.orig[s], own: d.seq[s], prot: null, chain: null, fb: null, note: '', src: 'draft', certain: true, cur: true, slot: s }; G.picks.push(k); }
    k.own = d.seq[s]; }
  curPickVoid(id => /^D\d/.test(id) && !pickById(id));
}
// 이미 지명이 끝난(또는 드래프트가 끝난) 올해 순번이 걸린 트레이드 협상은 무효 → 종료
function curPickVoid(dead) {
  if (!G.convs || typeof closeConv !== 'function') return;
  for (const c of G.convs) if (c.topic === 'trade' && c.st !== 'closed' && c.deal && (c.deal.gp || []).concat(c.deal.tp || []).some(dead)) closeConv(c, 'expired', '걸려 있던 올해 순번의 지명이 끝나 협상이 종료됐습니다.');
}
function curPickPush() {
  const d = G.draft; if (G.phase !== 'draft' || !d || !G.picks) return; let ch = false;
  for (const k of G.picks) if (k.cur && d.seq[k.slot] !== k.own) { d.seq[k.slot] = k.own; ch = true; }
  if (ch) { if (!d.orig) d.orig = d.seq.slice(); d.via = d.seq.map((t, i) => t !== d.orig[i] ? d.orig[i] : null); }
}
if (typeof module !== 'undefined') module.exports = { stepienGaps };
