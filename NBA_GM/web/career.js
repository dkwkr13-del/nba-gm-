// ═══ D.5 GM 개인 커리어: 임기·계약·평판·경질·재계약·타 구단 제안·자진 사임·이직, AI 단장 교체 ═══
// 모드: 'fixed'(기존 고정 프랜차이즈 — 경질되면 게임 끝, 기존 세이브 기본값) / 'career'(경질·사임·계약 만료 뒤 구직 시장 → 이직).
//   기존 세이브는 강제로 바꾸지 않는다(fixed). 저장·설정 화면에서 직접 켤 수 있다.
// 숨은 값: 평판(rep 0~100)·구단주 신뢰(G.metrics.owner)·제안 확률은 화면에 숫자로 나오지 않는다. 말(평가 문구)·실제 제안·공개 성적으로만 전달.
// 시점: 커리어 이동은 시즌 종료 직후(드래프트 단계, 첫 지명 전) 창에서만 일어난다. 첫 지명이 나오면 제안은 만료되고 공석은 AI가 채운다.
// AI 단장 교체: 30구단 공통 — 최근 성적·임기·구단주 인내(성향)로 시즌 말 경질 판정(hrand, 게임 난수 미사용). 새 단장은 다른 성향(협상 인물 세대 교체).
// 휴식: 구직 시장에서 '한 시즌 쉬기' → 사용자 구단 없이(G.user = null) 세계가 한 시즌 진행 → 시즌 종료 직후 다시 시장(평판 소폭 하락). 시즌 중 경질도 휴식으로 이어진다.
// 한계(미구현): 시즌 중 공석, 단장 연봉·인물 이름, 휴식 중 AI 운영의 일부 사용자 전용 보정(엔진의 무사용자 모드: 시설 부상 보정 등).

const CAR_YEARS0 = 4;
const careerOn = () => !!(G && G.career && G.career.mode === 'career');
function ensureCareer() {
  if (!G) return null; if (G.career) return G.career; if (G.user == null) return null;
  const H = G.hist || [], from = H.length ? H[0].year : G.year;   // 기존 세이브: 실제 시즌 기록으로만 임기를 복원(없으면 현재 연도)
  const W = H.reduce((a, h) => a + (h.W || 0), 0), L = H.reduce((a, h) => a + (h.L || 0), 0), po = H.filter(h => h.po).length, ch = H.filter(h => h.champ).length;
  G.career = { mode: 'fixed', team: G.user, since: from, until: from + CAR_YEARS0 - 1, rep: 50, st: 'active', why: null, offers: [], ai: {}, vac: [], log: [], dstart: null,
    stints: [{ t: G.user, from, to: null, W, L, po, ch, end: null }] };
  return G.career;
}
function careerInit(mode) { const C = ensureCareer(); if (!C) return; C.mode = mode === 'career' ? 'career' : 'fixed'; carLog(`${seasonLabel()} ${teamName(me())} 단장 취임 (${C.mode === 'career' ? 'GM 커리어' : '고정 프랜차이즈'} 모드, 계약 ${C.until - G.year + 1}시즌)`); }
function careerSetMode(mode) {
  const C = ensureCareer(); if (!C) return { ok: false, msg: '구단을 먼저 선택하세요.' }; if (C.st !== 'active' || G.over) return { ok: false, msg: '지금은 모드를 바꿀 수 없습니다.' };
  C.mode = mode === 'career' ? 'career' : 'fixed'; carLog(`운영 모드 변경: ${C.mode === 'career' ? 'GM 커리어' : '고정 프랜차이즈'}`); return { ok: true, msg: C.mode === 'career' ? 'GM 커리어 모드: 경질·계약 만료 뒤 다른 구단으로 옮길 수 있습니다.' : '고정 프랜차이즈 모드: 경질되면 게임이 끝납니다.' };
}
const carLog = text => { const C = G.career; if (!C) return; C.log.push({ d: dateStr(), y: G.year, text }); if (C.log.length > 80) C.log.shift(); };
const carAI = t => { const C = ensureCareer(); return C.ai[t] || (C.ai[t] = { since: null, gen: 0, recs: [] }); };
const carGen = t => (G && G.career && G.career.ai && G.career.ai[t] ? G.career.ai[t].gen : 0);

// ── 말로 전하는 평가(숫자 없음) ──
function repWords(r) { return r >= 78 ? '리그에서 손꼽히는 단장으로 통한다' : r >= 62 ? '유능한 단장이라는 평이 많다' : r >= 45 ? '무난하다는 평가를 받는다' : r >= 30 ? '능력에 의문 부호가 붙어 있다' : '업계 평판이 크게 떨어져 있다'; }
function ownerWords(v) { return v >= 75 ? '구단주가 전폭적으로 신임하고 있다' : v >= 55 ? '구단주가 대체로 믿고 맡기는 분위기다' : v >= 40 ? '구단주가 결과를 지켜보겠다는 입장이다' : v >= 25 ? '구단주의 불만이 공개적으로 새어 나온다' : '구단주가 단장 거취를 공개적으로 거론한다'; }
function dWords(d) { return d >= 8 ? '크게 좋아졌다' : d >= 2 ? '좋아졌다' : d > -2 ? '거의 변함없다' : d > -8 ? '나빠졌다' : '크게 나빠졌다'; }
function careerTotals() { const C = ensureCareer(); return C.stints.reduce((a, s) => ({ W: a.W + s.W, L: a.L + s.L, po: a.po + s.po, ch: a.ch + s.ch }), { W: 0, L: 0, po: 0, ch: 0 }); }

// ── 시즌 종료(finishSeason 끝, 드래프트 단계 진입 직후) ──
function careerSeasonEnd(res) {
  const C = G && G.career; if (!C) return; const Y = G.year, S = G.S, ut = me();
  const cur = C.stints[C.stints.length - 1]; if (res) { cur.W += res.W; cur.L += res.L; if (res.po) cur.po++; if (res.champ) cur.ch++; }
  if (res) C.rep = clamp(C.rep + clamp((res.W - (res.goalWins || 41)) * .35, -7, 7) + (res.po ? 2 : -1) + Math.max(0, res.round) * 1.5 + (res.champ ? 10 : 0) - (G.over ? 6 : 0), 0, 100);
  C.dstart = null; C.offers = [];
  // AI 단장 교체(공통)
  C.vac = []; const po = G.po;
  for (let t = 0; t < 30; t++) { if (t === ut) continue; const a = carAI(t), W = S.rec[t][0]; a.recs.push(W); if (a.recs.length > 5) a.recs.shift();
    const made = po.seeds.E.includes(t) || po.seeds.W.includes(t), ten = a.since == null ? 9 : Y - a.since, pat = OWN_ARCH[ownerArchOf(t)].pat, R = a.recs;
    let p = 0; if (po.champ === t) p = 0; else if (made) p = .02; else { if (W < 30) p += .22; if (W < 24) p += .14; if (R.length >= 2 && R[R.length - 2] < 33 && W < 33) p += .2; if (R.length >= 3 && R.slice(-3).every(w => w < 35)) p += .15; p += .03; }
    p *= ten < 2 ? .25 : ten < 3 ? .6 : 1; p *= 1.25 - pat * .12;
    if (hrand('aigm', t, Y) < p) { aiGmFire(t, W); C.vac.push(t); } }
  if (C.vac.length) say(`[프런트] 단장 교체 ${C.vac.length}곳: ${C.vac.map(t => ABBR[t]).join(', ')} — 새 단장 선임 절차`, 'news');
  // 우리 단장
  if (!res) { C.rep = clamp(C.rep - 2, 0, 100); C.restDone = Y; if (C.st === 'rest') { carLog(`휴식 ${C.restN || 1}시즌째 종료 — 구직 시장`); careerOpenMarket('rest'); } return; }
  if (!careerOn()) { if (C.vac.length) careerFillVac(); return; }
  if (G.over) { cur.end = 'fired'; carLog(`${seasonLabel()} 종료 후 경질 (${res.W}승 ${res.L}패)`); careerOpenMarket('fired'); return; }
  if (Y >= C.until) {
    const v = G.metrics.owner, yrs = v >= 72 ? 4 : v >= 55 ? 3 : v >= 42 ? 1 : 0;
    if (!yrs) { cur.end = 'expired'; carLog(`${seasonLabel()} 계약 만료 — 구단주가 재계약을 제안하지 않음`); G.over = true; careerOpenMarket('expired'); return; }
    C.renew = { yrs, y: Y }; addMsg({ from: '구단주실', type: 'gm_renew', crit: true, title: `단장 재계약 제안 — ${yrs}시즌`, body: `계약이 이번 시즌으로 끝납니다. 구단주는 ${yrs}시즌 재계약을 제안했습니다${yrs === 1 ? '(단기 — 다음 시즌 결과로 다시 판단하겠다는 뜻)' : ''}.\n${ownerWords(v)}.\n거절하면 구직 시장에 나갑니다(현재 단장 공석 ${C.vac.length}곳, 리그 발표 기준). 첫 지명 전까지 답하지 않으면 수락으로 처리합니다.`,
      opts: [{ k: 'yes', l: `${yrs}시즌 재계약 수락` }, { k: 'no', l: '거절하고 구직 시장으로' }], def: 'yes', data: { yrs } });
  }
  // 재직 중 타 구단 접근(평판이 높을 때만)
  for (const t of C.vac) { if (C.offers.length >= 2) break; if (hrand('gmint', t, Y) < (C.rep - 58) * .025) { const o = mkOffer(t, 'int'); C.offers.push(o);
    addMsg({ from: `${teamName(t)} 구단주실`, type: 'gm_offer', crit: true, title: `[제안] ${teamName(t)} 단장직`, body: offerBody(o) + `\n수락하면 ${teamName(ut)} 단장직을 사임하고 바로 옮깁니다(되돌릴 수 없음). 첫 지명이 나오면 제안은 만료됩니다.`,
      opts: [{ k: 'yes', l: `이직 확정 — ${ABBR[t]}로 옮김` }, { k: 'no', l: '정중히 거절' }], def: 'no', data: { t } }); } }
}
const AI_GM_Q = ['우리 팬들이 기대하는 수준에 미치지 못했다. 새로운 방향이 필요하다.', '그동안의 헌신에 감사한다. 다음 단계를 위해 변화를 택했다.', '결과가 모든 것을 말해 준다. 책임 있는 결정을 내렸다.', '장기적인 경쟁력을 위해 프런트를 새로 꾸리겠다.'];
function aiGmFire(t, W) {
  const a = carAI(t), old = G.people && G.people['GM' + t];
  if (old) { const nid = 'GM' + t + '#' + a.gen; G.people[nid] = Object.assign({}, old, { id: nid, team: null, exTeam: t, left: G.year }); delete G.people['GM' + t]; for (const m of G.mem || []) if (m.who === 'GM' + t) m.who = nid; }
  a.gen++; a.since = G.year + 1; a.recs = []; a.fired = (a.fired || 0) + 1;
  addMsg({ from: '리그 소식', title: `${teamName(t)}, 단장 경질`, body: `${teamName(t)}이(가) ${W}승 시즌 뒤 단장을 경질했습니다. 새 단장 선임 절차에 들어갑니다(드래프트 전 발표 예정).\n구단 성명: "${AI_GM_Q[Math.floor(hrand('aigmq', t, G.year) * AI_GM_Q.length)]}"` });
}
function careerFillVac() { const C = G.career; const L = C.vac.filter(t => !C.offers.some(o => o.t === t && o.st === 'open')); if (!L.length) return; for (const t of L) gmOf(t); say(`[프런트] 새 단장 선임: ${L.map(t => ABBR[t]).join(', ')}`, 'news'); C.vac = C.vac.filter(t => !L.includes(t)); }
function mkOffer(t, kind) {
  const S = G.S, W = S ? S.rec[t][0] : null, L = S ? S.rec[t][1] : null, arch = ownerArchOf(t);
  return { t, kind, st: 'open', y: G.year, yrs: 3 + (hrand('gmyrs', t, G.year) < .4 ? 1 : 0), W, L, pay: payroll(t), stance: OWN_STANCE_OBS[arch] || '' };
}
function offerBody(o) { return `${teamName(o.t)}: 지난 시즌 ${o.W}승 ${o.L}패 · 현재 페이롤 ${fmt(o.pay)} · 계약 ${o.yrs}시즌\n구단주에 대한 업계 평: ${o.stance}`; }
function careerOpenMarket(why) {
  const C = ensureCareer(); C.st = 'market'; C.why = why; G.over = true; for (const o of C.offers) if (o.st === 'open') o.kind = 'mkt';
  for (const t of C.vac) { if (C.offers.length >= 3) break; if (C.offers.some(o => o.t === t)) continue; const ch = clamp(.22 + (C.rep - 50) * .016 - (why === 'fired' ? .12 : 0), .04, .9); if (hrand('gmoff', t, G.year, why) < ch) C.offers.push(mkOffer(t, 'mkt')); }
  carLog(`구직 시장: ${why === 'fired' ? '경질' : why === 'resigned' ? '자진 사임' : why === 'rest' ? '휴식 후 복귀 도전' : '계약 만료'} — 공석 ${C.vac.length}곳, 면접 제안 ${C.offers.length}곳`);
}

// ── 사용자 결정 ──
function careerResign() {
  const C = ensureCareer(); if (!careerOn()) return { ok: false, msg: 'GM 커리어 모드에서만 사임할 수 있습니다.' };
  if (!careerWindow()) return { ok: false, msg: '사임은 시즌 종료 직후(드래프트 첫 지명 전)에만 할 수 있습니다.' }; if (C.st !== 'active' || G.over) return { ok: false, msg: '이미 단장직에 있지 않습니다.' };
  C.stints[C.stints.length - 1].end = 'resigned'; carLog(`${teamName(me())} 단장 자진 사임`); say(`${teamName(me())} 단장이 자진 사임했습니다.`, 'hot'); careerOpenMarket('resigned'); return { ok: true, msg: '사임했습니다. 구직 시장에서 제안을 확인하세요.' };
}
const careerWindow = () => G.phase === 'draft' && G.draft && !G.draft.done && G.draft.i === 0 && !(G.draft.log && G.draft.log.length);
function careerAccept(t) {   // 시장 제안 수락(G.over 상태) 또는 재직 중 접근 제안 수락
  const C = ensureCareer(), o = C.offers.find(x => x.t === t && x.st === 'open'); if (!o) return { ok: false, msg: '유효한 제안이 아닙니다.' };
  if (!careerWindow()) { o.st = 'expired'; return { ok: false, msg: '제안이 만료됐습니다(드래프트가 시작됨).' }; }
  if (G.pending && G.pending.length) return { ok: false, msg: '재계약 대기 선수가 있어 지금은 옮길 수 없습니다.' };
  if (o.kind === 'int') C.stints[C.stints.length - 1].end = 'moved';
  for (const x of C.offers) if (x.st === 'open') x.st = x === o ? 'accepted' : 'declined';
  careerMove(t, o.yrs); return { ok: true, msg: `${teamName(t)} 단장으로 취임했습니다.` };
}
function careerRenew(key, m) {
  const C = ensureCareer(); if (!C.renew) return;
  if (key === 'yes') { C.until = G.year + C.renew.yrs; carLog(`${teamName(me())} ${C.renew.yrs}시즌 재계약`); say(`단장 재계약: ${C.renew.yrs}시즌`, 'hot'); C.renew = null; return; }
  C.renew = null; C.stints[C.stints.length - 1].end = 'expired'; carLog('재계약 제안 거절 — 구직 시장으로'); careerOpenMarket('declined');
}

// ── 드래프트 시작: 제안 만료·공석 충원(1회) ──
function careerDraftStart() {
  const C = G && G.career; if (!C || C.dstart === G.year) return; C.dstart = G.year;
  for (const m of G.inbox) if ((m.type === 'gm_offer' || m.type === 'gm_renew') && m.st !== 'done') { if (m.type === 'gm_renew') resolve(m.id, 'yes'); else { m.st = 'done'; m.res = '만료(드래프트 시작)'; } }
  for (const o of C.offers) if (o.st === 'open') o.st = 'expired'; if (C.vac.length) careerFillVac();
}

// ── 이직: 사용자 구단 교체(영구 ID·원장 보존) = 떠나기 + 취임 ──
function careerLeave() {   // 현 구단을 떠난다: 구단주 인물·기억 보관, 약속·면담 종료, 시설·재정은 AI 원장으로, 새 AI 단장
  const C = ensureCareer(), ot = me(), Y = G.year; if (ot == null) return;
  const cur = C.stints[C.stints.length - 1]; if (cur.to == null) cur.to = Y; cur.end = cur.end || 'moved';
  if (G.people && G.people.OWN) { const oid = 'OWN' + ot + '#' + Y; G.people[oid] = Object.assign({}, G.people.OWN, { id: oid, exGM: true }); delete G.people.OWN; for (const m of G.mem || []) if (m.who === 'OWN') m.who = oid; }
  for (const c of G.convs || []) if (c.st === 'open' || c.st === 'tentative') { c.st = 'closed'; c.result = 'gm_moved'; }
  for (const q of G.promises || []) if (q.st === 'open') { q.st = 'void'; q.why = '단장 이직'; }
  cur.ob = G.ob ? { arch: G.ob.arch, log: G.ob.log.slice(-12), prom: G.ob.prom } : null;
  const f = G.fin && G.fin.fac ? G.fin : null;
  if (f) {
    const last = f.hist[f.hist.length - 1]; cur.fin = f.hist.slice(); f.aiFac[ot] = {};
    for (const k of FAC_KEYS) { const x = f.fac[k]; f.aiFac[ot][k] = { d: x.lvl - facAI(ot, k), age: x.age, up: x.up ? { y: x.up.y, dd: x.up.to - x.lvl } : null }; }
    f.ai[ot] = { grade: last ? last.grade : 'A', m: last ? last.m : 0, y: Y, net: last ? last.net : 0, tx: (f.txPrior || []).concat(f.hist.map(h => !!(h.exp && h.exp.tax > 0))).slice(-6), bad: last && (last.grade === 'B' || last.grade === 'C') ? 1 : 0 };
    f.fac = null; f.hist = []; f.led = []; f.txPrior = [];
  }
  for (const p of G.pending || []) { p.team = null; G.fa.push(p); } G.pending = [];   /* 재계약 대기(드물게 남은 경우): 결정권이 사라지므로 FA로 */
  const a = carAI(ot); if (G.people && G.people['GM' + ot]) { const nid = 'GM' + ot + '#' + a.gen; G.people[nid] = Object.assign({}, G.people['GM' + ot], { id: nid, team: null, exTeam: ot, left: Y }); delete G.people['GM' + ot]; }
  a.gen++; a.since = Y + 1; a.recs = [];
  G.ob = null; G.mleUsed = false; G.autoCut = []; if (G.draft) G.draft.dt = null; G.user = null; C.team = null; MK_CACHE = { k: null, mode: {}, slot: {} };
}
function careerJoin(nt, yrs) {   // 새 구단 취임: 새 구단의 AI 원장을 우리 시설로
  const C = ensureCareer(), Y = G.year, ot = C.stints[C.stints.length - 1].t, f = G.fin;
  if (f) { const fac = {}; for (const k of FAC_KEYS) { const a = aiD(nt, k), lv = clamp(facAI(nt, k) + a.d, 1, 5); fac[k] = { lvl: lv, age: a.age, up: a.up ? { to: clamp(lv + a.up.dd, 1, 5), y: a.up.y, ph: 'off' } : null, down: -1 }; }
    const na = f.ai[nt]; f.txPrior = na ? na.tx.slice() : []; f.fac = fac; delete f.aiFac[nt]; delete f.ai[nt]; f.hist = []; f.led = []; if (!f.cur) f.cur = newCur(); }
  G.user = nt; C.team = nt; C.since = Y + 1; C.until = Y + yrs; C.st = 'active'; C.why = null; G.over = false; C.renew = null;
  C.stints.push({ t: nt, from: Y + 1, to: null, W: 0, L: 0, po: 0, ch: 0, end: null }); C.vac = C.vac.filter(t => t !== nt); delete C.ai[nt];
  G.mleUsed = false; G.autoCut = []; G.rosterAtEnd = G.teams[nt].map(p => p.id); if (G.draft) G.draft.dt = null;
  G.metrics.owner = clamp(55 + (C.rep - 50) * .15, 35, 70); G.metrics.fan = 55;
  setGoal(); if (typeof ensureFin === 'function') ensureFin(); if (typeof ensureOwner === 'function') ensureOwner(); if (typeof refreshScoutEst === 'function') refreshScoutEst();
  if (C.vac.length) careerFillVac(); MK_CACHE = { k: null, mode: {}, slot: {} };
  carLog(`${teamName(nt)} 단장 취임 (계약 ${yrs}시즌, ${seasonLabel()} 드래프트부터)`); say(`${teamName(nt)}, 새 단장 선임${ot != null && ot !== nt ? ` — ${teamName(ot)} 단장 출신` : ''}`, 'hot');
  if (typeof pressCall === 'function') pressCall('gmhire', `[기자회견] ${teamName(nt)} 단장 취임`, '취임 기자회견이 잡혔습니다. 첫 인상이 팬 여론·언론·구단주 신뢰에 영향을 줍니다.', { team: teamName(nt) });
  addMsg({ from: `${teamName(nt)} 구단주실`, title: '취임을 환영합니다', body: `계약 ${yrs}시즌. 다음 시즌 목표는 [${G.goal.txt}] 입니다.\n스카우트 팀은 함께 옮겨 왔고, 이전 구단에서의 약속·면담은 모두 종료됐습니다. 지명권·계약은 새 구단 원장을 따릅니다.` });
}
function careerMove(nt, yrs) {
  const C = ensureCareer(), ot = me(); if (nt === ot || nt == null || !G.teams[nt]) return false;
  if (ot != null) careerLeave(); careerJoin(nt, yrs); return true;
}

// ── 휴식: 무직으로 한 시즌을 보내고 다음 시즌 종료 직후 다시 구직 시장 ──
function careerRest() {
  const C = ensureCareer(); if (!careerOn() || C.st !== 'market') return { ok: false, msg: '구직 시장에 있을 때만 쉴 수 있습니다.' };
  if (me() != null) { C.stints[C.stints.length - 1].end = C.stints[C.stints.length - 1].end || C.why || 'fired'; careerLeave(); }
  for (const o of C.offers) if (o.st === 'open') o.st = 'declined'; C.st = 'rest'; C.restN = (C.restN || 0) + 1; G.over = false; carLog(`무직 휴식 시작 (${seasonLabel()})`);
  return { ok: true, msg: '한 시즌을 쉬며 다음 시즌 종료 직후 구직 시장에 다시 나갑니다.' };
}
function careerRestRun(maxSteps = 8000) {   // 휴식 중 세계 진행: 시즌 종료 직후(드래프트 단계)에 시장이 다시 열릴 때까지
  const C = ensureCareer(); if (!C || C.st !== 'rest') return false; let k = 0;
  while (k++ < maxSteps && C.st === 'rest') {
    if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; }
    if (!stepOne()) break;
  }
  return C.st === 'market';
}

// ── 단장 경고 단계 + 해임·선임 기자회견 ──
/* 실제 NBA: 단장 경질은 대개 시즌 말, 그 전에 구단주 쪽 공개 불만·거취 보도가 먼저 나온다.
   여기서는 (1) 시즌 중반(41일) 성적 흐름으로 본 시즌 말 신임 전망이 낮으면 경고, (2) 62일에 경질 위험이면 최후통첩,
   (3) 시즌 말 신임이 낮으면 다음 시즌을 향한 경고·최후통첩과 기자회견, (4) 경질되면 통보. 경질 판정(신임 바닥) 자체는 그대로. */
function ownWarnSt() { return G.ownWarn || (G.ownWarn = { mid: null, ult: null, end: null, last: null }); }
function gmProj() {
  const S = G.S, u = me(), g = G.goal; if (!S || u == null || !g || !S.rec[u]) return null; const r = S.rec[u], gp = r[0] + r[1]; if (gp < 10) return null;
  const W = Math.round(r[0] / gp * 82); let o = clampN((W - g.wins) * .5, -10, 10); if (g.po && W < g.wins - 6) o -= 4;
  return { W, v: G.metrics.owner + o, rec: `${r[0]}승 ${r[1]}패` };
}
function gmWarnMark(lvl, txt) { const w = ownWarnSt(); w.last = { y: G.year, lbl: seasonLabel(), lvl, txt }; if (typeof ownerLog === 'function' && G.ob) ownerLog('warn', `${seasonLabel()} ${txt}`); }
function gmWarnDay(d) {
  if (G.user == null || G.phase !== 'reg' || (d !== 41 && d !== 62)) return; const p = gmProj(); if (!p) return; const w = ownWarnSt(), g = G.goal;
  if (d === 41 && p.v < 30 && w.mid !== G.year) { w.mid = G.year; gmWarnMark('warn', '시즌 중 경고');
    addMsg({ from: '구단주실', crit: true, title: '구단주 경고: 단장 거취', body: `구단주가 현재 성적(${p.rec})을 크게 우려하고 있습니다. 지금 흐름이면 ${p.W}승 안팎으로 시즌이 끝나 목표(${g.wins}승)에 크게 못 미칩니다.\n${ownerWords(G.metrics.owner)}.\n시즌이 끝났을 때 구단주의 신임이 바닥나면 단장직에서 경질됩니다. 남은 경기 성적을 끌어올리거나, 약속과 지출을 지켜 신임을 되찾아야 합니다.` }); }
  if (d === 62 && p.v < 20 && w.ult !== G.year) { w.ult = G.year; gmWarnMark('ult', '시즌 중 최후통첩');
    addMsg({ from: '구단주실', crit: true, title: '구단주 최후통첩', body: `구단주가 단장 교체를 검토하고 있다는 보도가 나왔습니다(${p.rec}, 이 흐름이면 ${p.W}승 안팎).\n지금 흐름 그대로 시즌이 끝나면 경질이 유력합니다. 남은 경기에서 승수를 크게 늘리거나 플레이오프에 들어가야 자리를 지킬 수 있습니다.` }); }
}
function gmWarnSeason(res) {
  if (G.user == null) return; const w = ownWarnSt(), v = G.metrics.owner, warned = w.mid === G.year || w.ult === G.year || (w.end && w.end.y === G.year - 1);
  if (G.over) { w.fired = G.year;
    addMsg({ from: '구단주실', crit: true, title: '단장 경질 통보', body: `${seasonLabel()} 시즌(${res.W}승 ${res.L}패)을 끝으로 구단주가 단장 교체를 결정했습니다.${warned ? ' 앞서 경고가 있었지만 신임이 회복되지 않았습니다.' : ' 시즌 말 정산(성적·약속·지출)에서 신임이 한꺼번에 무너졌습니다.'}\n구단 성명: "그동안의 노고에 감사드린다. 새로운 리더십으로 다음 단계를 준비하겠다."` }); return; }
  const ult = v < 30; if (v >= 40) { w.end = null; return; }
  w.end = { y: G.year, lvl: ult ? 'ult' : 'warn' }; gmWarnMark(w.end.lvl, ult ? '시즌 뒤 최후통첩' : '시즌 뒤 경고');
  addMsg({ from: '구단주실', crit: true, title: ult ? '구단주 최후통첩: 다음 시즌이 마지막 기회' : '구단주 경고: 다음 시즌 결과로 판단', body: ult ? `구단주의 신임이 크게 흔들리고 있습니다. ${ownerWords(v)}.\n다음 시즌 목표에 못 미치거나 약속을 또 어기면 시즌 뒤 경질될 가능성이 큽니다. 목표 승수를 넘기거나 플레이오프에 들어가는 것이 가장 확실한 길입니다.` : `구단주가 다음 시즌 결과를 보고 단장 거취를 판단하겠다는 입장입니다. ${ownerWords(v)}.\n목표에 크게 못 미치거나 약속·예산을 어기는 일이 겹치면 경질 단계로 넘어갈 수 있습니다.` });
  addMsg({ from: '홍보팀', type: 'interview', crit: true, title: '[기자회견 요청] 시즌 결산과 단장 거취', body: '시즌 결산 기자회견에서 단장 거취 질문이 나올 예정입니다. 답변에 따라 팬 여론·언론·구단주 신뢰가 달라집니다.', opts: [{ k: 'do', l: '기자회견 응하기' }, { k: 'no', l: '응하지 않음' }], def: 'no', data: { kind: 'gmwarn' } });
}
function gmWarnHtml() {
  const w = G.ownWarn, l = w && w.last; if (!l || G.user == null || G.metrics.owner >= 40 || l.y < G.year - 1) return '';
  return `<div class="small mt-8"><b>${l.lvl === 'ult' ? '최후통첩' : '경고'}</b> · ${l.lbl} ${l.txt} — 시즌 말 신임이 바닥나면 경질됩니다.</div>`;
}
function pressCall(kind, title, body, data) { if (G.user == null) return; addMsg({ from: '홍보팀', type: 'interview', crit: true, title, body, opts: [{ k: 'do', l: '기자회견 응하기' }, { k: 'no', l: '응하지 않음' }], def: 'no', data: Object.assign({ kind }, data || {}) }); }
function firePressQs(kind, m) {
  const d = (m && m.data) || {}, nm = d.name || '감독';
  const Q = {
    coachfire: [[`${nm} 감독을 왜 지금 경질했습니까?`, [['책임', '"결과가 기대에 못 미쳤고, 그 책임은 저에게도 있습니다."', { f: 1, m: 3, o: 1 }], ['방향', '"이 선수단은 지금보다 더 이길 수 있다고 봅니다."', { f: 3, m: 1, o: 0 }], ['말 아낌', '"감독님의 노고에 감사드립니다. 더는 말씀드리지 않겠습니다."', { f: 0, m: -2, o: 1 }]]],
      ['남은 시즌 감독 체제는 어떻게 됩니까?', [['대행', '"대행 체제로 끝까지 가며 후보를 신중히 보겠습니다."', { f: 0, m: 2, o: 1 }], ['빠른 선임', '"곧 새 감독을 모시겠습니다."', { f: 2, m: 1, o: -1 }], ['비공개', '"정해지면 발표하겠습니다."', { f: -1, m: -1, o: 0 }]]]],
    coachhire: [[`${nm} 감독을 고른 이유는 무엇입니까?`, [['철학', '"우리가 가려는 방향과 농구 철학이 맞습니다."', { f: 2, m: 2, o: 1 }], ['경험', '"이 리그에서 검증된 지도자입니다."', { f: 1, m: 2, o: 2 }], ['육성', '"젊은 선수들을 키워 낼 적임자입니다."', { f: 2, m: 1, o: 0 }]]],
      ['감독에게 기대하는 첫 시즌 성과는?', [['우승권', '"바로 경쟁하는 팀을 만들 겁니다."', { f: 3, m: 1, o: -1 }], ['단계', '"정체성부터 세우겠습니다."', { f: 0, m: 2, o: 2 }], ['시간', '"시간을 충분히 드리겠습니다."', { f: -1, m: 2, o: 1 }]]]],
    gmhire: [[`${d.team || ''} 단장 취임 소감을 부탁드립니다.`, [['포부', '"이기는 문화를 만들러 왔습니다."', { f: 3, m: 1, o: 0 }], ['경청', '"먼저 선수단과 코치진을 충분히 알아가겠습니다."', { f: 1, m: 3, o: 2 }], ['재건', '"길게 보고 탄탄한 팀을 만들겠습니다."', { f: -1, m: 2, o: 2 }]]],
      ['첫 오프시즌 계획은?', [['적극', '"필요하면 과감히 움직입니다."', { f: 2, m: 1, o: -1 }], ['신중', '"성급한 결정은 하지 않겠습니다."', { f: 0, m: 2, o: 2 }], ['비공개', '"계획은 결과로 보여 드리겠습니다."', { f: 0, m: -1, o: 1 }]]]],
    gmwarn: [['구단주가 단장 거취를 언급했다는 보도가 있습니다.', [['정면 돌파', '"결과로 증명하겠습니다. 다음 시즌을 지켜봐 주십시오."', { f: 2, m: 2, o: 2 }], ['책임', '"성적에 대한 책임은 전적으로 저에게 있습니다."', { f: 1, m: 3, o: 1 }], ['반박', '"보도된 내용은 사실과 다릅니다."', { f: 1, m: -3, o: -3 }]]],
      ['다음 시즌 무엇이 달라집니까?', [['보강', '"전력 보강에 모든 수단을 쓰겠습니다."', { f: 3, m: 1, o: -1 }], ['기본', '"수비와 기본부터 다시 세우겠습니다."', { f: 1, m: 2, o: 1 }], ['인내', '"젊은 선수들이 한 단계 올라설 겁니다."', { f: -1, m: 1, o: 0 }]]]] };
  return Q[kind] || null;
}
