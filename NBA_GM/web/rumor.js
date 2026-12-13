'use strict';
/* 소문·보도 원장 (통합개발프롬프트 E.4 · G.5 N13, 룰_트레이드FA FUN-D-03 기자 등급, 내러티브 RUMOR-01/02·TR-01 오보)
   ─ 정보 구분: 공식 발표(G.tradeLog — 이 파일은 읽기만 한다) / 기자 취재 / 업계 소문 / 에이전트 주장.
   ─ 근거: 소문은 실제 상태에서만 생긴다. ① AI 판매 후보(market.js sellCands) ② 그 선수에 대한 실제 최고 입찰(bestBid)과 차점 입찰
           ③ 우리가 연 트레이드 협상을 상대 단장이 흘린 것 ④ 에이전트가 협상 중 한 말. 무작위로 사실을 지어내지 않는다.
   ─ 오류도 근거가 있다: 정확도 낮은 기자는 실제 차점 입찰 구단을 행선지로 잘못 짚거나 진행 단계를 한 단계 부풀린다.
   ─ 확인·정정·소멸·부인은 hist에 덧붙이기만 한다(이전 기록·시간축 보존). 소문은 거래·계약·기록을 만들지 않는다.
   ─ 강한 소문(양측이 받아들일 입찰이 실제로 있음)은 AI 시장이 같은 평가로 다시 계산해 합법일 때만 체결될 수 있다(실제 거래는 market.js doBid·tradeLegal).
   ─ 숨김: 기자의 실제 정확도 등급, 실제 행선지·입찰 내용(r.hid). 화면에는 보도 문장·출처 구분·공개된 적중 기록만.
   ─ AI 구단은 소문을 읽지 않는다. 주 난수열(RNG.s) 미사용(hrand). market.js·trade_talk.js 다음에 로드. */

const RM_REP = [   // 가상 기자·매체 (실존 인물·매체 아님). acc = 숨은 정확도(행선지·진행 단계를 맞힐 확률), w = 보도 빈도 가중
  { id: 'R1', name: '에이든 로크', outlet: '코트사이드 인사이더', acc: .9, w: 1, tier: 'S' },
  { id: 'R2', name: '마리솔 벤트', outlet: '하드우드 리포트', acc: .75, w: 1.3, tier: 'A' },
  { id: 'R3', name: '제나 오카포', outlet: '베이스라인 데일리', acc: .7, w: 1.3, tier: 'A' },
  { id: 'R4', name: '토미 리바스', outlet: '풀코트 프레스', acc: .5, w: 1.6, tier: 'B' },
  { id: 'R5', name: '라일리 첸', outlet: '버저비터 블로그', acc: .3, w: 1.8, tier: 'C' },
  { id: 'R6', name: '익명 계정 hoopsleak', outlet: 'SNS', acc: .15, w: 1.5, tier: 'D' }];
const RM_SRC = { press: '기자 취재', street: '업계 소문', agent: '에이전트 주장' };
const RM_ST = { open: '진행 중', confirmed: '확인', corrected: '정정', faded: '소멸', denied: '부인', unverified: '확인 불가' };
const RM_STR = ['약', '중', '강'], RM_STR_TXT = { 약: '관심을 보이는 정도', 중: '구체적인 패키지를 논의 중', 강: '합의가 가까워졌다' };
const RM_MAX = 300;

function ensureRumor() { if (!G.rumors) G.rumors = []; if (G.rumorId == null) G.rumorId = G.rumors.reduce((a, r) => Math.max(a, r.id), 0); return G.rumors; }
const rmRep = id => RM_REP.find(r => r.id === id);
const rmDay = () => (G.S ? G.S.day : 0);
function rmPickRep(...k) { const tot = RM_REP.reduce((a, r) => a + r.w, 0); let x = hrand('rmrep', ...k) * tot; for (const r of RM_REP) { x -= r.w; if (x <= 0) return r; } return RM_REP[RM_REP.length - 1]; }
function rmAdd(o) {
  const L = ensureRumor(); const r = Object.assign({ id: ++G.rumorId, y: G.year, day: rmDay(), d: dateStr(), st: 'open', hist: [], asked: null, hid: {} }, o);
  r.hist.push({ d: r.d, st: r.st, txt: r.txt }); L.push(r);
  while (L.length > RM_MAX) { const i = L.findIndex(z => z.st !== 'open'); L.splice(i >= 0 ? i : 0, 1); }
  say(`[${RM_SRC[r.src]}] ${r.rep ? rmRep(r.rep).outlet + ' · ' : ''}${r.txt}`, 'rumor'); return r;
}
function rmSet(r, st, txt) { r.st = st; r.hist.push({ d: dateStr(), st, txt }); say(`[${RM_ST[st]}] ${txt}`, 'rumor'); }
const rmOpenFor = pid => ensureRumor().find(r => r.pid === pid && r.st === 'open' && r.kind !== 'agent') || ((G.rmQ || []).some(q => q.o.pid === pid) ? true : null);

// ── 생성: 정규시즌 6일차~트레이드 마감. 마감 10일 전부터 빈도 증가(룰_트레이드FA '데드라인 직전 루머 폭발') ──
function rumorTick() {
  if (!G || G.over || !G.teams) return; ensureRumor(); rmQTick(); rmTradeWatch(); if (G.pubSay) pubSayCheck();
  if (G.phase !== 'reg') { if (G.rmOffY !== G.year && G.phase !== 'pre') { G.rmOffY = G.year; rmOffSeason(); } return; }
  if (!G.S || typeof bestBid !== 'function') return; const day = G.S.day;
  rmResolve(); rmCoachTick(day);
  if (G.flags.deadlinePassed || day < 6 || day >= DEADLINE_DAY) return;
  rmLeakTick(day);
  const pr = day >= DEADLINE_DAY - 10 ? .55 : .22; if (hrand('rm', G.year, day) >= pr) return;
  const sellers = [...Array(30).keys()].filter(t => t !== G.user && teamMode(t) !== 'contend'); if (!sellers.length) return;
  // 취재는 실제 논의가 있는 곳에 몰린다: 판매 후보 2~3명을 살펴 실제 입찰이 있는 선수를 먼저, 없으면 절반만 '시장에 내놓았다' 보도
  const st0 = Math.floor(hrand('rms', G.year, day) * sellers.length); let s = null, X = null, bid = null, nego = null;
  { const nn = (G.aiNeg || []).find(z => z.st === 'open' && !z.rm && !rmOpenFor(z.pid) && findPlayer(z.pid) && findPlayer(z.pid).team === z.s && z.s !== G.user && z.b !== G.user); if (nn && hrand('rmneg', G.year, day, nn.id) < negLeakP(nn)) { nn.rm = true; nego = nn; s = nn.s; X = findPlayer(nn.pid); bid = { b: nn.b, sSurplus: nn.i >= 1 ? 0 : -1 }; } }
  for (let i = 0; i < Math.min(3, sellers.length) && !bid && !nego; i++) { const ss = sellers[(st0 + i * 7) % sellers.length], XX = sellCands(ss).find(p => !rmOpenFor(p.id)); if (!XX) continue; const bb = bestBid(ss, XX, [G.user]); if (!X || bb) { s = ss; X = XX; bid = bb; } }
  if (!X || (!bid && (hrand('rmshop', G.year, day) < .5 || ensureRumor().some(r => r.pid === X.id && r.y === G.year)))) return;   // 입찰 없는 '시장에 내놓았다'는 한 시즌 한 번만
  const bid2 = bid ? bestBid(s, X, [G.user, bid.b]) : null, rep = rmPickRep(G.year, day, X.id), right = hrand('rmacc', G.year, day, X.id) < rep.acc;
  const real = !bid ? 0 : bid.sSurplus >= 0 ? 2 : 1;   // 실제 진행 단계: 0 판매 검토만, 1 입찰 있음(판매 팀 기준 미달), 2 양측이 받아들일 입찰
  const said = right ? real : Math.min(2, real + 1);   // 부정확한 기자는 한 단계 부풀린다(오보 TR-01의 근거)
  const b = !bid ? null : right ? bid.b : bid2 ? bid2.b : null;   // 행선지 오류는 실제 차점 입찰 구단에서만(없으면 '복수 구단'으로 흐림)
  const until = day + 7 + Math.floor(hrand('rmu', G.year, X.id) * 8);   // 내러티브 RUMOR-02: 7~14일 뒤 현실화/소멸
  const src = ['S', 'A', 'B'].includes(rep.tier) ? 'press' : 'street', str = RM_STR[said];
  const txt = b != null ? `${rep.name}: ${teamName(b)}이(가) ${teamName(s)}의 ${X.name}에게 관심 — ${RM_STR_TXT[str]}.`
    : said ? `${rep.name}: ${teamName(s)}의 ${X.name}을(를) 두고 복수 구단이 문의 중 — ${RM_STR_TXT[str]}.` : `${rep.name}: ${teamName(s)}, ${X.name}을(를) 트레이드 시장에 내놓은 것으로 알려짐.`;
  rmEmit('trade', { kind: 'trade', src, rep: rep.id, pid: X.id, s, b, str, until, txt, hid: { b: bid ? bid.b : null, b2: bid2 ? bid2.b : null, real, right, srcN: right ? 2 : 1, neg: nego ? nego.id : null } }, rmMine(X) || rmStar(X));
}
function rmPubTrade(o) {
  const X = findPlayer(o.pid); if (!X || X.team !== o.s) return null; const r = rmAdd(o);
  if (!rmNotify(r, X) && rmStar(X)) rmLeague(`[소문] ${X.name}(${ABBR[o.s]}) 트레이드설`, `${r.txt}\n출처: ${rmRep(o.rep).outlet}(${RM_SRC[o.src]}) — 확인되지 않은 보도입니다. (리그 → 소문·보도에서 경과 확인)`, X.id); return r;
}
// 우리가 연 협상을 상대 단장이 흘림: 정직성 낮은 단장, 우리가 내주려는 선수(실제 협상 내용)
function rmLeakTick(day) {
  for (const c of G.convs || []) { if (c.topic !== 'trade' || c.st === 'closed' || c.leaked || !c.deal || !c.deal.give.length) continue; const gm = G.people[c.who]; if (!gm || gm.honest >= .45) continue;
    if (hrand('rmleak', c.id, day) >= .12) continue; c.leaked = true; const X = findPlayer(c.deal.give[0]); if (!X || X.team !== me() || rmOpenFor(X.id)) continue;
    const rep = rmPickRep('leak', c.id, day), u = me();
    rmEmit('leak', { kind: 'leak', src: ['S', 'A', 'B'].includes(rep.tier) ? 'press' : 'street', rep: rep.id, pid: X.id, s: u, b: c.team, str: '중', until: day + 10, conv: c.id,
      txt: `${rep.name}: ${teamName(u)}이(가) ${X.name}을(를) 두고 ${teamName(c.team)}와 트레이드 논의 중이라는 이야기.`, hid: { b: c.team, real: 1, right: true, srcN: 2, leakBy: c.who } }, true); }
}
function rmPubLeak(o, tipped) {
  const X = findPlayer(o.pid); if (!X || X.team !== me()) return null; const r = rmAdd(o);
  X.mood = clamp((X.mood || 60) - 3, 0, 100); remember('PL' + X.id, 'rumor', `트레이드 소문을 들음(${ABBR[o.b]})`);
  addMsg({ from: '홍보팀', title: `[소문] ${X.name} 트레이드설 보도`, body: `${r.txt} 출처는 ${rmRep(o.rep).outlet}(${RM_SRC[r.src]})입니다. 협상 상대 쪽에서 흘러나온 것으로 보입니다. ${tipped ? '미리 귀띔을 받았던 그 보도입니다. ' : ''}선수도 기사를 봤습니다. (리그 → 소문·보도에서 확인 요청 가능)`, data: { pid: X.id } }); if (typeof chemRumorHit === 'function') chemRumorHit(X, r); return r;
}
// 우리와 관련 있는 소문만 소식함에(나머지는 뉴스 허브·소문 원장): 우리가 협상 중인 선수
const rmMine = X => (G.convs || []).some(c => c.topic === 'trade' && c.st !== 'closed' && c.deal && c.deal.get.includes(X.id));
function rmNotify(r, X) {
  if (!rmMine(X)) return false;
  addMsg({ from: '프런트 비서', title: `[소문] 협상 중인 ${X.name}에 다른 구단 관심 보도`, body: `${r.txt} 출처: ${rmRep(r.rep).outlet}(${RM_SRC[r.src]}). 확인되지 않은 보도입니다. (리그 → 소문·보도)`, data: { pid: X.id } }); return true;
}

// ── 판정: 공식 거래 원장과 대조해 확인/정정, 기한 경과 시 소멸, 마감 경과 시 정리 ──
function rmResolve() {
  const day = rmDay(), log = G.tradeLog || [];
  for (const r of ensureRumor()) { if (r.st !== 'open' || r.kind === 'agent' || r.kind === 'fa') continue; if (r.kind === 'inj') { rmInjResolve(r); continue; } if (r.kind === 'coach') { rmCoachResolve(r); continue; } const X = findPlayer(r.pid); if (!X) { rmSet(r, 'faded', `${r.txt.split(':')[0]}발 소문 — 대상 선수 소식 없음.`); continue; }
    const name = X.name;
    if (X.team !== r.s) {   // 이적 → 공식 원장에서 해당 거래를 찾는다
      const i = log.map((e, k) => [e, k]).reverse().find(([e]) => e.y === G.year && (e.a === r.s || e.b === r.s) && (e.give.includes(name) || e.get.includes(name)));
      r.tl = i ? i[1] : null; const dst = X.team;
      if (dst == null) { rmSet(r, 'faded', `${name} 트레이드설 — 거래 대신 방출(바이아웃·웨이버)돼 FA가 됐다.`); continue; }
      if (r.b == null) rmSet(r, 'confirmed', `${name} 이적 공식 발표(${teamName(dst)}) — 시장에 나왔다는 보도가 맞았다.`);
      else if (dst === r.b) rmSet(r, 'confirmed', `${name} → ${teamName(dst)} 공식 발표. ${rmRep(r.rep).name}의 보도가 확인됐다.`);
      else rmSet(r, 'corrected', `[정정] ${name}의 실제 행선지는 ${dst != null ? teamName(dst) : 'FA'}. ${rmRep(r.rep).name} 보도의 ${teamName(r.b)}이(가) 아니었다. (원 보도 ${r.d} 기록은 유지)`);
      continue; }
    if (G.flags.deadlinePassed || day >= DEADLINE_DAY) { rmSet(r, 'faded', `${name} 트레이드설 — 마감까지 성사되지 않음.`); continue; }
    if (r.kind === 'leak') { const c = (G.convs || []).find(z => z.id === r.conv); if (c && c.st === 'closed' && day >= r.until) { rmSet(r, 'denied', `${teamName(r.s)} 측: "${name}에 대한 논의는 끝났다. 남는다."`); continue; } }
    if (day >= r.until) { rmSet(r, r.kind === 'leak' ? 'denied' : 'faded', hpick([`${name} 트레이드설 사실무근 — 에이전트: "선수는 현 소속팀에 집중하고 있다."`, `${name} 관련 논의, 진전 없이 잦아듦.`, `${teamName(r.s)} 관계자: "${name} 건은 구체적인 대화가 없었다."`], r.id, 'fade')); continue; }
    // 양측이 받아들일 입찰이 실제로 있었던 소문: AI 시장이 다시 계산해 여전히 성립하면 체결(하루 12%). 체결 구단은 그때의 최고 입찰
    // 먼저 보도 시점에 실제로 논의하던 구단(hid.b)과의 거래를 다시 계산, 안 되면 그날의 최고 입찰
    if (r.hid.real === 2 && r.kind === 'trade' && !r.hid.neg && hrand('rmdo', r.id, day) < (day >= DEADLINE_DAY - 4 ? .18 : day >= 38 ? .06 : .02)) {   /* 실제 2025-26: 1월 9일 전 시즌 중 트레이드 0건, 28/29건이 마감 주간 → 체결 확률도 마감에 몰리게(1월 13일 전 2% · 그 뒤 6% · 마감 주간 18%) */ let bid = r.hid.b != null ? buildBid(r.hid.b, r.s, X) : null; if (!bid || bid.sSurplus < 0) bid = bestBid(r.s, X, [G.user]); if (bid && bid.sSurplus >= 0) doBid(bid, 'ai'); } }
}

// ── 에이전트 주장 기록(talk.js 연장 협상 '다른 팀 관심' 답변) — 확인 수단이 없으면 '확인 불가'로 남긴다 ──
function rumorAgent(c, p, txt) {
  ensureRumor(); const ag = G.people[c.who]; if (ensureRumor().some(r => r.kind === 'agent' && r.pid === p.id && r.y === G.year)) return;
  const r = { id: ++G.rumorId, y: G.year, day: rmDay(), d: dateStr(), kind: 'agent', src: 'agent', rep: null, pid: p.id, s: p.team, b: null, str: null, st: 'unverified', txt: `${ag ? ag.name : '에이전트'}: "${txt}" (${p.name} 연장 협상 중)`, hist: [], asked: null, hid: {} };
  r.hist.push({ d: r.d, st: r.st, txt: r.txt }); G.rumors.push(r);
}

// ── 사용자: 기자에게 확인 요청(소문 1건당 1회). 답은 기자가 실제로 가진 취재원 수와 우리 구단과의 관계(언론 지표)에 따른다 ──
function rumorAsk(id) {
  const r = ensureRumor().find(z => z.id === +id); if (!r || !r.rep) return { ok: false, msg: '확인할 기자가 없는 정보입니다.' }; if (r.asked) return { ok: false, msg: '이미 확인을 요청했습니다.' };
  const rep = rmRep(r.rep), rel = rmRel(r.rep); let a;
  if (rep.tier === 'D') a = '익명 계정이라 연락이 닿지 않습니다.';
  else if (rel < 40) { const lg = (G.mrelLog || []).filter(z => z.rep === rep.id && !z.up).pop(); a = lg && /번복|불응/.test(lg.why) ? `${rep.name}: "지난번 일(${lg.why})이 아직 풀리지 않았습니다. 취재원 이야기는 못 드립니다."` : `${rep.name}: "요즘 구단과 사이가 좋지 않아서요. 취재원 이야기는 못 드립니다."`; }
  else if (r.hid.srcN >= 2) a = `${rep.name}: "두 군데서 따로 확인했습니다. 구체적인 대화가 있었던 건 맞습니다."${rel >= 62 && r.kind === 'trade' && r.hid.b2 != null ? ' 다른 구단 한 곳도 움직이고 있다는 이야기는 들었습니다.' : ''}`;
  else a = `${rep.name}: "한 군데서 들은 이야기입니다. 솔직히 장담은 못 합니다."`;
  if (rep.tier !== 'D' && rel >= 40) { G.mrel = G.mrel || {}; G.mrel[rep.id] = clamp((G.mrel[rep.id] || 0) + 1, -30, 12); }
  r.asked = { d: dateStr(), txt: a }; r.hist.push({ d: dateStr(), st: r.st, txt: '기자 답변: ' + a }); return { ok: true, msg: a };
}
// 기자별 공개 적중 기록(해결된 보도만 — 관측값)
/* 판정 대상: 진행 중인 거래(관심·논의·합의 임박)를 보도한 건만. '시장에 내놓았다'는 보도가 거래 없이 잦아든 것은 틀린 보도로 세지 않는다 */
function rmRecord(repId) { const L = ensureRumor().filter(r => r.rep === repId && ['confirmed', 'corrected', 'faded', 'denied'].includes(r.st) && (r.st === 'confirmed' || r.b != null || r.str !== '약'));
  return { n: L.length, hit: L.filter(r => r.st === 'confirmed').length, open: ensureRumor().filter(r => r.rep === repId && r.st === 'open').length }; }

// ── 화면: 리그 → 소문·보도 ──
function rumorPage() {
  const L = ensureRumor().slice().reverse(), chip = st => `<span class="tag ${st === 'confirmed' ? 'good' : st === 'corrected' ? 'warn' : st === 'open' ? 'gold' : 'muted'}">${RM_ST[st]}</span>`;
  const row = r => { const X = findPlayer(r.pid), rep = r.rep && rmRep(r.rep), mine = X && X.team === me();
    return `<tr><td class="dim small">${r.d.slice(2)}</td><td>${chip(r.st)}</td><td class="small">${RM_SRC[r.src]}${rep ? `<br><span class="dim">${rep.outlet}</span>` : ''}</td>
      <td style="white-space:normal">${esc(r.hist[0].txt)}${r.hist.length > 1 ? `<div class="small mt-6">${r.hist.slice(1).map(h => `<div class="${h.st === 'corrected' ? 'warn' : h.st === 'confirmed' ? 'good' : 'muted'}">↳ ${h.d.slice(2)} ${esc(h.txt)}</div>`).join('')}</div>` : ''}</td>
      <td class="small"><div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end">${r.st === 'open' && rep && !r.asked ? `<button class="btn s" data-a="rmask" data-v="${r.id}">기자에게 확인</button>` : ''}${r.st === 'open' && X && !mine && X.team === r.s && r.s !== me() && G.phase === 'reg' && !G.flags.deadlinePassed ? `<button class="btn s" data-a="rmtalk" data-v="${r.id}">${ABBR[r.s]}에 직접 문의</button>` : ''}${X ? `<button class="btn s ghost" data-a="player" data-v="${X.id}">선수</button>` : ''}</div></td></tr>`; };
  const reps = RM_REP.map(rep => { const k = rmRecord(rep.id), rl = rmRel(rep.id), last = (G.mbrief || {})[rep.id], cd = last != null && (G.clock || 0) - last < 30; return `<tr><td>${rep.name}</td><td class="dim">${rep.outlet}</td><td class="r">${k.n ? `${k.hit}/${k.n}` : '기록 없음'}</td><td class="r dim">${k.open}</td><td class="r small">${rmRelLabel(rl)}</td><td class="r">${rl == null ? '' : `<button class="btn s ghost" data-a="rmbrief" data-v="${rep.id}" ${cd ? 'disabled' : ''}>비공개 면담</button>`}</td></tr>`; }).join('');
  return `<div class="grid g2 gtop"><div class="card" style="grid-column:1/-1"><h3>소문·보도 원장 <span class="r small muted">공식 거래 기록과 별개 · 확인·정정 이력은 지우지 않음</span></h3>
    <div class="small muted mb-8">구분: <b>공식 발표</b>(거래 기록) · <b>기자 취재</b> · <b>업계 소문</b> · <b>에이전트 주장</b>. 보도는 기자가 실제로 들은 만큼만 맞습니다. 행선지가 틀리거나 진행 단계가 부풀려질 수 있습니다.</div>
    ${L.length ? `<table><tr><th>날짜</th><th>상태</th><th>출처</th><th>내용 · 이후 경과</th><th></th></tr>${L.slice(0, 60).map(row).join('')}</table>` : '<div class="scrow empty">아직 소문이 없습니다. 시즌이 진행되면 트레이드 시장 소식이 들려옵니다.</div>'}</div>
    ${rmQueueCard()}${pubSayCard()}${rmLogCard()}<div class="card"><h3>기자 적중 기록 <span class="r small muted">거래 진행을 보도한 건 중 공식 확인</span></h3><table><tr><th>기자</th><th>매체</th><th class="r">적중/판정</th><th class="r">진행 중</th><th class="r">관계</th><th></th></tr>${reps}</table>
    <div class="small muted mt-8">적중 기록은 지금까지 공개된 결과만으로 셉니다. 기자의 실제 정보력은 알 수 없습니다. 관계가 좋은 기자는 보도 전에 귀띔을 주기도 하지만, 귀띔도 틀릴 수 있습니다. 관계는 구단 미디어 평판과 개별 면담으로 쌓이고, 관리하지 않으면 식습니다.</div></div></div>`;
}
// 선수 카드용: 이 선수에 대한 소문
function rumorCard(p) { const L = ensureRumor().filter(r => r.pid === p.id).slice(-4).reverse(); if (!L.length) return '';
  return `<div class="card mt-10"><h3>보도·소문 <span class="r small muted">확인되지 않은 정보 포함</span></h3>${L.map(r => `<div class="small"><span class="tag ${r.st === 'confirmed' ? 'good' : r.st === 'corrected' ? 'warn' : r.st === 'open' ? '' : 'muted'}">${RM_ST[r.st]}</span> ${r.d.slice(2)} · ${RM_SRC[r.src]} — ${esc(r.hist[r.hist.length - 1].txt)}</div>`).join('')}</div>`; }

/* ── 확장(배치: 케미·소문 확장·기자 모순 지적) ──────────────────────────────────────────────
   ① 리그 스타(공개 추정 79+ 또는 올스타)의 트레이드 소문·공식 트레이드·부상은 소식함 '리그 소식'으로 보낸다(나머지는 뉴스·원장).
   ② 부상 소문: 구단 공식 발표는 '결장 기간 미정(재검진)'까지만, 기자가 실제 결장 기간을 근거로 범위를 보도(정확도 낮으면 절반/1.8배로 빗나감) → 복귀일에 확인/정정.
   ③ 감독 경질설: 실제 숨은 핫시트(coach.js)에서만. 정확한 기자는 강하게 흔들릴 때만, 부정확한 기자는 한 단계 부풀림 → 실제 경질 시 확인, 시즌 끝까지 버티면 소멸.
   ④ FA 소문: 우리가 보낸 FA 제안(wait.js)을 에이전트가 흘린 것. 실제 경쟁 구단이 있을 때만 그 구단을 거론(부정확한 기자는 '복수 구단'으로 흐림) → 계약 결과로 판정.
   ⑤ 단장 공개 발언 원장(G.pubSay)과 기자 모순 지적(D.6): 공개 발언(시즌 전망·공개 성명)과 실제 거래가 어긋나면 기자가 날짜·발언·거래를 근거로 질문.
      답변 효과는 맥락(선수 인지도·구단주 성향·상대 구단)에 따라 다르고 고정 보상이 아니다. */
/* 스타 = 리그 공개 추정 상위 30명 또는 올스타(추정치 분포가 시즌마다 달라 고정 문턱 대신 순위) */
let RM_SL = null;
function rmStarLine() { const k = G.gid + '|' + G.year + '|' + G.phase + '|' + rmDay(); if (RM_SL && RM_SL.k === k) return RM_SL.v; const e = Object.values(G.teams).flat().map(p => p.est).sort((a, b) => b - a); RM_SL = { k, v: e[Math.min(29, e.length - 1)] || 99 }; return RM_SL.v; }
const rmStar = p => !!p && (p.est >= rmStarLine() || !!(G.S && G.S.allstar && ['E', 'W'].some(c => (G.S.allstar[c] || []).includes(p.id))));
const rmByName = nm => { for (const t in G.teams) { const p = G.teams[t].find(q => q.name === nm); if (p) return p; } return null; };
function rmLeague(title, body, pid) { addMsg({ from: '리그 소식', type: 'league', title, body, data: { pid: pid || null } }); }
// 공식 트레이드(AI 간) 중 스타 포함 → 소식함
function rmTradeWatch() {
  const L = G.tradeLog || []; if (G.rmTl == null || G.rmTl > L.length) G.rmTl = L.length;
  for (; G.rmTl < L.length; G.rmTl++) { const e = L[G.rmTl];
    if (e.multi) { if (e.multi.includes(G.user)) continue; const st = e.mv.filter(m => m.k === 'p').map(m => rmByName(m.n)).filter(rmStar); if (!st.length) continue;   /* 다자 트레이드(2026-12-13): 이동마다 한 줄 */
      rmLeague(`[공식] ${e.multi.length}팀 트레이드: ${st.map(p => p.name).join(', ')} 이적`, `${e.multi.map(t => `${ABBR[t]} 받음: ${e.mv.filter(m => m.to === t).map(m => m.n).join(', ')}`).join('\n')}\n리그 사무국 승인 완료(공식 발표).`, st[0].id); continue; }
    if (e.with != null || e.a === G.user || e.b === G.user || e.a == null) continue;
    const st = e.give.concat(e.get).map(rmByName).filter(rmStar); if (!st.length) continue;
    rmLeague(`[공식] 트레이드: ${st.map(p => p.name).join(', ')} 이적`, `${ABBR[e.a]} → ${ABBR[e.b]}: ${e.give.join(', ')}\n${ABBR[e.b]} → ${ABBR[e.a]}: ${e.get.join(', ')}\n리그 사무국 승인 완료(공식 발표).`, st[0].id); }
}
// 부상: engine.js playDay 부상 발생 직후(AI 구단만). 구단 발표는 공식 범위만, 기간은 기자 보도로
function rmInjury(p, t, g, txt) {
  if (!G || G.phase !== 'reg' || t === G.user || !rmStar(p) || g <= 3) return; ensureRumor(); const day = rmDay();   /* 일일 점검(1~3경기)은 뉴스만 */
  const off = g === 999 ? '시즌 아웃' : g <= 3 ? '단기 결장(일일 점검)' : '결장 기간 미정(재검진 예정)';
  let rtxt = '';
  if (g >= 8 && g !== 999) { const rep = rmPickRep('inj', G.year, day, p.id), right = hrand('rminj', G.year, p.id, day) < rep.acc, f = right ? 1 : hrand('rminjf', p.id, day) < .5 ? .5 : 1.8, gg = g * f;
    const lo = Math.max(1, Math.round(gg * .8)), hi = Math.max(lo + 2, Math.round(gg * 1.25)), wk = x => Math.max(1, Math.round(x / 3.5)), out = hi > 82 - day;
    const said = out ? '시즌 아웃 우려' : `약 ${wk(lo)}~${Math.max(wk(lo) + 1, wk(hi))}주(${lo}~${hi}경기) 결장 예상`;
    const r = rmAdd({ kind: 'inj', src: ['S', 'A', 'B'].includes(rep.tier) ? 'press' : 'street', rep: rep.id, pid: p.id, s: t, b: null, str: null, until: day + g, txt: `${rep.name}: ${teamName(t)} ${p.name}(${txt}) — 소식통에 따르면 ${said}.`, hid: { g, lo, hi, out, d0: day, right, srcN: right ? 2 : 1 } });
    rtxt = `\n보도: ${r.txt} (${rmRep(rep.id).outlet}, ${RM_SRC[r.src]} — 확인되지 않음)`; }
  rmLeague(`[부상] ${p.name}(${ABBR[t]}) — ${txt}`, `구단 발표: ${p.name} ${txt}, ${off}.${rtxt}`, p.id);
}
function rmInjResolve(r) {
  const S = G.S, X = findPlayer(r.pid); if (!X) return rmSet(r, 'faded', `${r.txt.split(':')[0]}발 부상 보도 — 대상 선수 소식 없음.`);
  if (S.inj[r.pid]) return; const n = rmDay() - r.hid.d0, ok = !r.hid.out && n >= r.hid.lo - 1 && n <= r.hid.hi + 1;
  if (ok) rmSet(r, 'confirmed', `${X.name} 복귀 — ${n}경기 만. ${rmRep(r.rep).name}의 결장 기간 보도가 맞았다.`);
  else rmSet(r, 'corrected', `[정정] ${X.name} ${n}경기 만에 복귀. ${rmRep(r.rep).name} 보도(${r.hid.out ? '시즌 아웃 우려' : `${r.hid.lo}~${r.hid.hi}경기`})와 달랐다. (원 보도 ${r.d} 기록은 유지)`);
}
// 감독 경질설: 5일마다 한 건까지
function rmCoachTick(day) {
  if (typeof hsOf !== 'function' || day < 12 || day > 75 || day % 5 !== 3) return; const St = ensureStaff(); if (!St) return;
  const T = [...Array(30).keys()].filter(t => t !== G.user && St.t[t] && St.t[t].hc && !St.t[t].hc.interim && hsOf(t) >= 50 && !ensureRumor().some(r => r.kind === 'coach' && r.s === t && r.y === G.year && r.st === 'open'));
  if (!T.length || hrand('rmco', G.year, day) >= .5) return; const t = T[Math.floor(hrand('rmcot', G.year, day) * T.length)], hs = hsOf(t), hc = St.t[t].hc;
  const rep = rmPickRep('coach', G.year, day, t), right = hrand('rmcoa', G.year, day, t) < rep.acc; if (right && hs < 70) return;
  const lv = (hs >= 85 ? 2 : hs >= 70 ? 1 : 0) + (right ? 0 : 1), said = lv >= 2 ? '교체 쪽으로 기울었다' : lv === 1 ? '거취를 두고 내부 논의가 시작됐다' : '압박을 받고 있다';
  rmAdd({ kind: 'coach', src: ['S', 'A', 'B'].includes(rep.tier) ? 'press' : 'street', rep: rep.id, pid: null, s: t, b: null, str: RM_STR[Math.min(2, lv)], until: day + 20, cid: hc.id, txt: `${rep.name}: ${teamName(t)} ${hc.name} 감독 — ${said}(${G.S.rec[t][0]}승 ${G.S.rec[t][1]}패).`, hid: { hs, right, srcN: right ? 2 : 1 } });
}
function rmCoachResolve(r) {
  const St = ensureStaff(), hc = St && St.t[r.s] && St.t[r.s].hc, day = rmDay();
  if (!hc || hc.id !== r.cid) return rmSet(r, 'confirmed', `${teamName(r.s)} 감독 교체 공식 발표 — ${rmRep(r.rep).name}의 경질설 보도가 확인됐다.`);
  if (day >= 80) return rmSet(r, 'faded', `${teamName(r.s)} 감독, 정규시즌 끝까지 자리를 지켰다 — 경질설 잦아듦.`);
  if (day >= r.until && hsOf(r.s) < 40) return rmSet(r, 'denied', `${teamName(r.s)} 구단: "감독에 대한 신임은 변함없다."`);
}
// FA 제안 누설(wait.js faOffer 직후): 정직성 낮은 에이전트일수록 시장에 흘린다
function rmFaOffer(o, p, ag) {
  ensureRumor(); if (!(p.est >= 70) || hrand('rmfa', o.id, p.id) >= .25 + (1 - ag.honest) * .5) return;
  const rep = rmPickRep('fa', o.id, p.id), right = hrand('rmfaa', o.id) < rep.acc, rv = o.hid.rv, nm = rv != null && right ? teamName(rv) : rv != null ? '복수 구단' : null;
  const r = rmAdd({ kind: 'fa', src: ['S', 'A', 'B'].includes(rep.tier) ? 'press' : 'street', rep: rep.id, pid: p.id, s: null, b: rv != null && right ? rv : null, str: '중', until: rmDay() + 7, oid: o.id,
    txt: `${rep.name}: FA ${p.name}, ${teamName(G.user)}의 제안을 받고 검토 중${nm ? ` — ${nm}도 관심` : ''}.`, hid: { rv, right, srcN: right ? 2 : 1, us: true } }); o.rid = r.id;
}
function rmFaResolve(o, st) {
  const r = ensureRumor().find(z => z.id === o.rid && z.st === 'open'); if (!r) return; const p = findPlayer(o.pid), nm = o.name;
  if (st === 'agreed' || st === 'signed') rmSet(r, 'confirmed', `${nm}, ${teamName(G.user)}와 합의 — 협상 보도가 확인됐다.`);
  else if (st === 'lost' && p) rmSet(r, r.b === p.team ? 'confirmed' : 'corrected', r.b === p.team ? `${nm} → ${teamName(p.team)} 계약. ${rmRep(r.rep).name}이(가) 짚은 경쟁 구단이 맞았다.` : `[정정] ${nm}의 행선지는 ${teamName(p.team)}. (원 보도 ${r.d} 기록은 유지)`);
  else rmSet(r, 'faded', `${nm} 협상, ${st === 'withdrawn' ? '제안 철회로' : '합의 없이'} 마무리.`);
}
function rmOffSeason() { for (const r of ensureRumor()) if (r.st === 'open' && (r.kind === 'inj' || r.kind === 'coach')) rmSet(r, 'faded', `${r.kind === 'inj' ? '부상 보도' : '경질설'} — 시즌 종료로 정리(${r.txt.split(':')[0]}).`); }

// ── 단장 공개 발언 · 기자 모순 지적 ──
function pubSayAdd(o) { G.pubSay = G.pubSay || []; G.psId = (G.psId || 0) + 1; G.pubSay.push(Object.assign({ id: G.psId, y: G.year, ph: G.phase, day: rmDay(), d: dateStr(), st: 'open', tl0: (G.tradeLog || []).length }, o)); if (G.pubSay.length > 60) G.pubSay.shift(); }
const PS_TXT = { keep: '선수 잔류 공개 성명', contend: '시즌 전망: 우승권 도전', rebuild: '시즌 전망: 리빌딩' }, PS_ST = { open: '유효', kept: '지킴', broken: '번복', lapsed: '기한 지남' };
function psOurSide(e) { const u = G.user; if (e.multi) { if (!e.multi.includes(u)) return null; const o = e.mv.filter(m => m.from === u); return { out: o.map(m => m.n), inn: e.mv.filter(m => m.to === u).map(m => m.n), t: o.length ? o[0].to : e.multi.find(t => t !== u) }; } if (e.with != null) return { out: e.give, inn: e.get, t: e.with }; if (e.a === u) return { out: e.give, inn: e.get, t: e.b }; if (e.b === u) return { out: e.get, inn: e.give, t: e.a }; return null; }
function pubSayCheck() {
  const L = G.tradeLog || []; for (const s of G.pubSay || []) { if (s.st !== 'open') continue;
    if (s.y !== G.year) { s.st = s.kind === 'keep' ? 'kept' : 'lapsed'; continue; }
    if (s.kind === 'keep' && G.flags.deadlinePassed) { const X = findPlayer(s.pid); if (X && X.team === G.user) { s.st = 'kept'; rmRelAll(1, '공개 발언을 지킴'); say(`[언론] 단장, "${X.name} 트레이드 없다" 발언 지켰다 — 마감까지 잔류`, 'news'); } continue; }
    for (let i = s.tl0; i < L.length; i++) { const o = psOurSide(L[i]); if (!o) continue; const outP = o.out.map(rmByName).filter(Boolean), inP = o.inn.map(rmByName).filter(Boolean); let hit = null;
      if (s.kind === 'keep') { const X = findPlayer(s.pid); if (X && o.out.includes(X.name)) hit = { X, dst: o.t }; }
      else if (s.kind === 'contend') { const X = outP.find(p => p.est >= 76); if (X && !inP.some(p => p.est >= 74)) hit = { X, dst: o.t, inn: o.inn.join(', ') }; }
      else if (s.kind === 'rebuild') { const X = inP.find(p => p.age >= 30 && p.est >= 76); if (X) hit = { X, dst: o.t }; }
      if (hit) { s.st = 'broken'; s.br = { d: dateStr(), day: rmDay(), pid: hit.X.id, name: hit.X.name, t: hit.dst, inn: hit.inn || '', tl: i }; psAsk(s); break; } } }
}
function psAsk(s) {
  const rep = RM_REP[Math.floor(hrand('psrep', s.id) * 4)], n = s.ph === 'reg' && G.phase === 'reg' ? Math.max(0, rmDay() - s.day) : null; s.rep = rep.id; rmRelAdd(rep.id, -3, '공개 발언 번복');
  say(`[언론] ${rep.outlet}: 단장 공개 발언(${s.d}, ${PS_TXT[s.kind]}) ${n != null ? n + '일 만에 ' : ''}뒤집혔다 — ${s.br.name} ${s.kind === 'rebuild' ? '영입' : '이적'}`, 'news');
  addMsg({ from: '홍보팀', type: 'interview', crit: true, title: `[기자회견 요청] ${rep.outlet} — 발언 번복 질문`, body: `${rep.name}(${rep.outlet})이(가) ${s.d}의 공개 발언과 이번 ${s.kind === 'rebuild' ? '영입' : '트레이드'}(${s.br.name})가 어긋난다며 해명을 요구합니다. 응하지 않으면 '답변 회피'로 기사가 나갑니다.`,
    opts: [{ k: 'do', l: '기자회견에 응한다' }, { k: 'no', l: '응하지 않는다' }], def: 'no', data: { kind: 'contra', sid: s.id } });
}
function contraQs(m) {
  const s = (G.pubSay || []).find(x => x.id === m.data.sid), rep = rmRep(s && s.rep || 'R2'); if (!s || !s.br) return [['지난 발언에 대해 한마디 해 주시죠.', [['노코멘트', '"드릴 말씀이 없습니다."', { m: -2 }]]]];
  const X = findPlayer(s.br.pid), pop = rmStar(X) || (X && X.est >= 76), arch = typeof ownArchT === 'function' ? ownArchT(G.user) : null, dst = s.br.t, n = s.ph === 'reg' && s.br.day != null ? s.br.day - s.day : null, q = `${rep.name}(${rep.outlet}): `;
  const nc = ['노코멘트', '"지난 이야기는 하지 않겠습니다."', { m: -3, f: -1, ps: s.id, lab: '노코멘트' }];
  if (s.kind === 'keep') return [[`${q}"${s.d}에 '${s.txt.replace(/"/g, '')}'라고 하셨습니다. ${n != null ? n + '일 만에 ' : ''}${teamName(dst)}(으)로 보냈는데, 말을 바꾼 이유가 뭡니까?"`, [
    ['상황 변화', '"그 뒤에 받은 제안이 구단에 더 나은 길이었습니다. 그때 말도 진심이었습니다."', { m: 1, f: pop ? -3 : -1, o: 1, pm: -2, ps: s.id, lab: '상황 변화' }],
    ['사과', '"그때 한 말을 지키지 못했습니다. 선수와 팬께 죄송합니다."', { m: 2, f: 1, o: arch === 'win' ? 0 : -1, pm: 1, ps: s.id, lab: '사과' }],
    ['상대 탓', `"${ABBR[dst]}이(가) 워낙 강하게 원했습니다."`, { m: -1, f: 0, pm: -1, gmT: { t: dst, d: -.5 }, ps: s.id, lab: '상대 탓' }], nc]]];
  if (s.kind === 'contend') return [[`${q}"시즌 전 '우승권으로 끌어올리겠다'고 하셨는데, ${s.br.name}을(를) 내보내고 ${s.br.inn || '미래 자산'}을(를) 받았습니다. 방향을 바꾼 겁니까?"`, [
    ['인정', '"현실을 냉정하게 봤습니다. 미래를 택했습니다."', { f: -2, m: 2, o: arch === 'win' ? -2 : 1, pm: -1, ps: s.id, lab: '방향 전환 인정' }],
    ['부인', '"여전히 이기려고 합니다. 이 거래도 그 일부입니다."', { m: -2, f: pop ? -1 : 1, pm: -1, ps: s.id, lab: '부인' }],
    ['팬에게', '"실망을 드렸다면 죄송합니다. 길게 보고 내린 결정입니다."', { f: 0, m: 1, ps: s.id, lab: '팬에게 사과' }], nc]]];
  return [[`${q}"리빌딩의 첫걸음이라고 하셨는데 ${X ? X.age + '세 ' : ''}${s.br.name}을(를) 데려왔습니다. 계획이 바뀐 겁니까?"`, [
    ['멘토', '"젊은 선수들 곁에 기준을 세워 줄 베테랑이 필요했습니다."', { m: 2, f: 1, pm: 1, ps: s.id, lab: '멘토 영입 설명' }],
    ['전환', '"생각보다 빨리 경쟁할 수 있다고 봤습니다."', { f: 3, m: 1, o: arch === 'profit' ? -2 : 0, ps: s.id, lab: '경쟁 전환' }], nc]]];
}
// applyInterview(game.js) 보조: 기본 3지표 외 효과
function interviewExtra(e) {
  if (e.pm) for (const p of G.teams[G.user] || []) p.mood = clamp((p.mood || 60) + e.pm, 0, 100);
  if (e.gmT && G.people) { const k = Object.keys(G.people).find(id => id === 'GM' + e.gmT.t); if (k) { G.people[k].trust += e.gmT.d; remember(k, 'press_blame', '기자회견에서 우리 구단 탓을 들음'); } }
  if (e.say) pubSayAdd({ kind: e.say, txt: e.sayTxt || '' });
  if (e.ps) { const s = (G.pubSay || []).find(x => x.id === e.ps); if (s) { s.ans = e.lab; if (s.rep && RM_ANS_REL[e.lab]) rmRelAdd(s.rep, RM_ANS_REL[e.lab], '기자회견 답변: ' + e.lab); } }
}
function pubSayCard() { const L = (G.pubSay || []).slice(-8).reverse(); if (!L.length) return '';
  return `<div class="card"><h3>단장 공개 발언 <span class="r small muted">기자들이 기억합니다</span></h3><table>${L.map(s => `<tr><td class="dim small">${s.d.slice(2)}</td><td class="small" style="white-space:normal">${PS_TXT[s.kind]}${s.txt ? ` — ${esc(s.txt)}` : ''}${s.br ? `<div class="warn">↳ ${s.br.d.slice(2)} ${esc(s.br.name)} ${s.kind === 'rebuild' ? '영입' : '이적'}${s.ans ? ` · 해명: ${esc(s.ans)}` : ''}</div>` : ''}</td><td><span class="tag ${s.st === 'kept' ? 'good' : s.st === 'broken' ? 'warn' : s.st === 'open' ? 'gold' : 'muted'}">${PS_ST[s.st]}</span></td></tr>`).join('')}</table></div>`; }


/* ── 확장(배치: 언론 관계와 정보 속도) ─────────────────────────────────────────────────────
   설계 근거: 통합개발프롬프트 E.4 '스카우팅 네트워크·에이전트·단장 관계·기자의 신뢰성에 따라 정보의 속도와 질이 달라질 수 있지만 완벽한 정보망은 없다',
              D.6 기자 관계, 내러티브 미디어소셜.
   ─ 기자별 관계(G.mrel = 기자별 가감치) + 구단 미디어 지표(G.metrics.media)가 바탕. 화면에는 '우호적/보통/냉담' 말만, 수치 비공개.
   ─ 우리와 관련 있는 보도(우리 선수를 둔 협상 누설·우리가 협상 중인 선수·리그 스타)는 곧바로 나가지 않고 1~3일 뒤 확정 보도된다(보도 대기열 G.rmQ).
     그 사이 관계가 우호적인 기자는 소식함으로 비공식 귀띔을 준다(기자의 정확도 한계는 그대로 — 틀린 정보를 귀띔할 수도 있다). 냉담하면 보도 당일에야 안다.
   ─ 우리 선수를 둔 협상 누설 보도에 한해 '보도 보류 요청'(1회): 관계가 좋을수록 받아들여질 확률↑, 독립적인 최상위 기자는 덜 받아들인다. 받아주면 빚이 생기고(관계↓), 보류는 3일.
   ─ 비공개 면담(기자별 30일 1회): 관계 가감치 +5(상한 +12). 가감치는 매주 10% 식어 간다(관리를 멈추면 원래대로).
   ─ 기자 확인 요청: 우호적일수록 구체적으로 답한다(실제 상태에 있는 정보만: 실제로 두 번째 입찰이 있을 때만 '다른 구단도 움직인다'). 익명 계정은 관계 없음.
   ─ 난수 미사용(hrand). 거래·계약을 만들지 않는다. 대기열은 합법성·소속을 보도 시점에 다시 확인하고 어긋나면 조용히 폐기한다. */
const RM_TIER_SH = { S: -3, A: 0, B: 2, C: 4, D: 0 };
function rmRel(repId) {
  const rep = rmRep(repId); if (!rep || rep.tier === 'D') return null;
  const base = G.metrics && G.metrics.media != null ? G.metrics.media : 50, off = (G.mrel && G.mrel[repId]) || 0;
  return clamp(base + off + (RM_TIER_SH[rep.tier] || 0), 0, 100);
}
function rmRelAdd(repId, d, why) {   /* 관계 가감 + 공개 이력(말로만) */
  const rp = rmRep(repId); if (!rp || rp.tier === 'D') return; G.mrel = G.mrel || {}; const b = rmRelLabel(rmRel(repId));
  G.mrel[repId] = clamp((G.mrel[repId] || 0) + d, -30, 12); const a = rmRelLabel(rmRel(repId));
  G.mrelLog = G.mrelLog || []; G.mrelLog.push({ d: dateStr(), rep: repId, up: d > 0, why, from: b, to: a }); if (G.mrelLog.length > 30) G.mrelLog.shift();
}
function rmRelAll(d, why) {   /* 모든 기자에게 같은 평판 변화(이력은 한 줄) */
  G.mrel = G.mrel || {}; for (const rp of RM_REP) if (rp.tier !== 'D') G.mrel[rp.id] = clamp((G.mrel[rp.id] || 0) + d, -30, 12);
  G.mrelLog = G.mrelLog || []; G.mrelLog.push({ d: dateStr(), rep: null, up: d > 0, why, from: '', to: '' }); if (G.mrelLog.length > 30) G.mrelLog.shift();
}
const RM_ANS_REL = { '사과': 2, '방향 전환 인정': 2, '팬에게 사과': 1, '멘토 영입 설명': 1, '상황 변화': 0, '경쟁 전환': 0, '부인': -2, '상대 탓': -2, '노코멘트': -3 };
const rmRelLabel = v => v == null ? '해당 없음' : v >= 62 ? '우호적' : v >= 40 ? '보통' : '냉담';
function rmQTick() {
  if (!G.rmQ) G.rmQ = []; const clk = G.clock || 0;
  if (clk % 7 === 0 && G.mrel) { for (const k of Object.keys(G.mrel)) { G.mrel[k] = +(G.mrel[k] * .9).toFixed(2); if (Math.abs(G.mrel[k]) < .5) delete G.mrel[k]; } }
  if (!G.rmQ.length) return;
  const due = G.rmQ.filter(q => q.pub <= clk); if (!due.length) return;
  G.rmQ = G.rmQ.filter(q => q.pub > clk);
  for (const q of due) { const o = q.o; o.until += q.pub - q.c0; if (q.k === 'leak') rmPubLeak(o, q.tip); else if (!G.flags.deadlinePassed && G.phase === 'reg') { const r = rmPubTrade(o); if (r && q.tip) r.hid.tipped = true; } if (q.k === 'leak' && q.tip) { const r = G.rumors[G.rumors.length - 1]; if (r && r.pid === o.pid) r.hid.tipped = true; } }
}
/* 보도 확정을 대기열에 넣는다. 우리와 무관한 소문(relevant=false)은 종전처럼 즉시 보도 */
function rmEmit(k, o, relevant) {
  if (!relevant) { if (k === 'leak') rmPubLeak(o, false); else rmPubTrade(o); return; }
  const rep = rmRep(o.rep), lead = 1 + Math.floor(hrand('rmlead', o.pid, G.clock || 0, k) * 3), rel = rmRel(o.rep);
  const q = { id: (G.rmQId = (G.rmQId || 0) + 1), k, o, c0: G.clock || 0, pub: (G.clock || 0) + lead, tip: false, held: 0 }; if (!G.rmQ) G.rmQ = [];
  const X = findPlayer(o.pid);
  if (rel != null && rel >= 62 && X) {
    q.tip = true; const mine = k === 'leak';
    addMsg({ from: `${rep.name} (비공식)`, title: mine ? `[귀띔] ${X.name} 트레이드 논의가 곧 보도됩니다` : `[귀띔] ${X.name} 관련 보도 예정`,
      body: `${o.txt.replace(/^[^:]+: /, '')}\n${rep.outlet}에서 ${lead}일 안에 기사가 나갑니다. 아직 보도 전이라 기자가 들은 만큼의 정보이고, 틀릴 수 있습니다.${mine ? ' 보도 보류를 요청해 볼 수 있습니다. (리그 → 소문·보도)' : ''}`, data: { pid: X.id } });
  }
  G.rmQ.push(q);
}
/* 보도 보류 요청: 우리 선수를 둔 협상 누설 보도, 귀띔을 받은 건만, 1회 */
function rumorHold(qid) {
  const q = (G.rmQ || []).find(z => z.id === +qid); if (!q || q.k !== 'leak' || !q.tip) return { ok: false, msg: '보류를 요청할 수 있는 보도가 아닙니다.' };
  if (q.held) return { ok: false, msg: '이미 한 번 요청했습니다.' };
  const rep = rmRep(q.o.rep), rel = rmRel(q.o.rep) || 0, p = clamp((rel - 50) / 50, .1, .8) * (rep.tier === 'S' ? .7 : 1);
  G.mrel = G.mrel || {}; const add = d => rmRelAdd(rep.id, d, d < -1 ? '보도 보류를 받아줌(빚)' : '보도 보류 거절당함');
  if (hrand('rmhold', q.id, q.o.rep) < p) { q.held = 1; q.pub += 3; add(-3); return { ok: true, msg: `${rep.name}: "알겠습니다. 사흘은 기다리죠. 다음엔 제가 부탁할 차례입니다."` }; }
  q.held = 2; add(-1); return { ok: false, msg: `${rep.name}: "이건 못 미룹니다. 편집국에서 이미 잡은 기사예요."` };
}
/* 비공개 면담: 기자별 30일 1회 */
function rumorBrief(repId) {
  const rep = rmRep(repId); if (!rep || rep.tier === 'D') return { ok: false, msg: '면담할 수 없는 계정입니다.' };
  G.mbrief = G.mbrief || {}; const clk = G.clock || 0, last = G.mbrief[repId];
  if (last != null && clk - last < 30) return { ok: false, msg: `${rep.name}과(와)는 최근에 만났습니다. ${30 - (clk - last)}일 뒤에 다시 만날 수 있습니다.` };
  G.mbrief[repId] = clk; const before = rmRelLabel(rmRel(repId));
  rmRelAdd(repId, 5, '비공개 면담'); const after = rmRelLabel(rmRel(repId));
  return { ok: true, msg: `${rep.name}과(와) 비공개로 만났습니다. ${after !== before ? `관계가 '${after}'(으)로 바뀌었습니다.` : '서로 얼굴을 익혔습니다.'}` };
}
/* 화면: 보도 예정 귀띔 카드(보류 요청) · 기자 관계 열 */
function rmLogCard() {
  const L = (G.mrelLog || []).slice(-8).reverse(); if (!L.length) return '';
  return `<div class="card"><h3>관계 변화 이력 <span class="r small muted">말과 행동이 쌓은 평판</span></h3>${L.map(z => `<div class="small"><span class="tag ${z.up ? 'good' : 'warn'}">${z.up ? '좋아짐' : '나빠짐'}</span> ${z.d.slice(2)} · ${z.rep ? rmRep(z.rep).name : '기자 전체'} — ${esc(z.why)}${z.from && z.from !== z.to ? ` <span class="dim">(${z.from} → ${z.to})</span>` : ''}</div>`).join('')}</div>`;
}
function rmQueueCard() {
  const L = (G.rmQ || []).filter(q => q.tip && q.k === 'leak'); if (!L.length) return '';
  return `<div class="card" style="grid-column:1/-1"><h3>보도 예정 <span class="r small muted">귀띔으로 먼저 알게 된 보도</span></h3>${L.map(q => { const X = findPlayer(q.o.pid), rep = rmRep(q.o.rep), left = Math.max(0, q.pub - (G.clock || 0));
    return `<div class="scrow"><div class="small"><b>${X ? esc(X.name) : '선수'}</b> 트레이드 논의 — ${rep.outlet}, ${left}일 안에 보도${q.held === 1 ? ' (보류 받아들여짐)' : q.held === 2 ? ' (보류 거절됨)' : ''}</div>
      ${q.held ? '' : `<button class="btn s" data-a="rmhold" data-v="${q.id}">보도 보류 요청</button>`}</div>`; }).join('')}</div>`;
}
