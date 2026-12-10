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
const rmOpenFor = pid => ensureRumor().find(r => r.pid === pid && r.st === 'open' && r.kind !== 'agent');

// ── 생성: 정규시즌 6일차~트레이드 마감. 마감 10일 전부터 빈도 증가(룰_트레이드FA '데드라인 직전 루머 폭발') ──
function rumorTick() {
  if (!G || G.over || G.phase !== 'reg' || !G.S || typeof bestBid !== 'function') return; ensureRumor(); const day = G.S.day;
  rmResolve();
  if (G.flags.deadlinePassed || day < 6 || day >= DEADLINE_DAY) return;
  rmLeakTick(day);
  const pr = day >= DEADLINE_DAY - 10 ? .55 : .22; if (hrand('rm', G.year, day) >= pr) return;
  const sellers = [...Array(30).keys()].filter(t => t !== G.user && teamMode(t) !== 'contend'); if (!sellers.length) return;
  // 취재는 실제 논의가 있는 곳에 몰린다: 판매 후보 2~3명을 살펴 실제 입찰이 있는 선수를 먼저, 없으면 절반만 '시장에 내놓았다' 보도
  const st0 = Math.floor(hrand('rms', G.year, day) * sellers.length); let s = null, X = null, bid = null;
  for (let i = 0; i < Math.min(3, sellers.length) && !bid; i++) { const ss = sellers[(st0 + i * 7) % sellers.length], XX = sellCands(ss).find(p => !rmOpenFor(p.id)); if (!XX) continue; const bb = bestBid(ss, XX, [G.user]); if (!X || bb) { s = ss; X = XX; bid = bb; } }
  if (!X || (!bid && (hrand('rmshop', G.year, day) < .5 || ensureRumor().some(r => r.pid === X.id && r.y === G.year)))) return;   // 입찰 없는 '시장에 내놓았다'는 한 시즌 한 번만
  const bid2 = bid ? bestBid(s, X, [G.user, bid.b]) : null, rep = rmPickRep(G.year, day, X.id), right = hrand('rmacc', G.year, day, X.id) < rep.acc;
  const real = !bid ? 0 : bid.sSurplus >= 0 ? 2 : 1;   // 실제 진행 단계: 0 판매 검토만, 1 입찰 있음(판매 팀 기준 미달), 2 양측이 받아들일 입찰
  const said = right ? real : Math.min(2, real + 1);   // 부정확한 기자는 한 단계 부풀린다(오보 TR-01의 근거)
  const b = !bid ? null : right ? bid.b : bid2 ? bid2.b : null;   // 행선지 오류는 실제 차점 입찰 구단에서만(없으면 '복수 구단'으로 흐림)
  const until = day + 7 + Math.floor(hrand('rmu', G.year, X.id) * 8);   // 내러티브 RUMOR-02: 7~14일 뒤 현실화/소멸
  const src = ['S', 'A', 'B'].includes(rep.tier) ? 'press' : 'street', str = RM_STR[said];
  const txt = b != null ? `${rep.name}: ${teamName(b)}이(가) ${teamName(s)}의 ${X.name}에게 관심 — ${RM_STR_TXT[str]}.`
    : said ? `${rep.name}: ${teamName(s)}의 ${X.name}을(를) 두고 복수 구단이 문의 중 — ${RM_STR_TXT[str]}.` : `${rep.name}: ${teamName(s)}, ${X.name}을(를) 트레이드 시장에 내놓은 것으로 알려짐.`;
  const r = rmAdd({ kind: 'trade', src, rep: rep.id, pid: X.id, s, b, str, until, txt, hid: { b: bid ? bid.b : null, b2: bid2 ? bid2.b : null, real, right, srcN: right ? 2 : 1 } });
  rmNotify(r, X);
}
// 우리가 연 협상을 상대 단장이 흘림: 정직성 낮은 단장, 우리가 내주려는 선수(실제 협상 내용)
function rmLeakTick(day) {
  for (const c of G.convs || []) { if (c.topic !== 'trade' || c.st === 'closed' || c.leaked || !c.deal || !c.deal.give.length) continue; const gm = G.people[c.who]; if (!gm || gm.honest >= .45) continue;
    if (hrand('rmleak', c.id, day) >= .12) continue; c.leaked = true; const X = findPlayer(c.deal.give[0]); if (!X || X.team !== me() || rmOpenFor(X.id)) continue;
    const rep = rmPickRep('leak', c.id, day), u = me();
    const r = rmAdd({ kind: 'leak', src: ['S', 'A', 'B'].includes(rep.tier) ? 'press' : 'street', rep: rep.id, pid: X.id, s: u, b: c.team, str: '중', until: day + 10, conv: c.id,
      txt: `${rep.name}: ${teamName(u)}이(가) ${X.name}을(를) 두고 ${teamName(c.team)}와 트레이드 논의 중이라는 이야기.`, hid: { b: c.team, real: 1, right: true, srcN: 2, leakBy: c.who } });
    X.mood = clamp((X.mood || 60) - 3, 0, 100); remember('PL' + X.id, 'rumor', `트레이드 소문을 들음(${ABBR[c.team]})`);
    addMsg({ from: '홍보팀', title: `[소문] ${X.name} 트레이드설 보도`, body: `${r.txt} 출처는 ${rmRep(rep.id).outlet}(${RM_SRC[r.src]})입니다. 협상 상대 쪽에서 흘러나온 것으로 보입니다. 선수도 기사를 봤습니다. (리그 → 소문·보도에서 확인 요청 가능)`, data: { pid: X.id } }); }
}
// 우리와 관련 있는 소문만 소식함에(나머지는 뉴스 허브·소문 원장): 우리가 협상 중인 선수
function rmNotify(r, X) {
  const mine = (G.convs || []).some(c => c.topic === 'trade' && c.st !== 'closed' && c.deal && c.deal.get.includes(X.id)); if (!mine) return;
  addMsg({ from: '프런트 비서', title: `[소문] 협상 중인 ${X.name}에 다른 구단 관심 보도`, body: `${r.txt} 출처: ${rmRep(r.rep).outlet}(${RM_SRC[r.src]}). 확인되지 않은 보도입니다. (리그 → 소문·보도)`, data: { pid: X.id } });
}

// ── 판정: 공식 거래 원장과 대조해 확인/정정, 기한 경과 시 소멸, 마감 경과 시 정리 ──
function rmResolve() {
  const day = rmDay(), log = G.tradeLog || [];
  for (const r of ensureRumor()) { if (r.st !== 'open' || r.kind === 'agent') continue; const X = findPlayer(r.pid); if (!X) { rmSet(r, 'faded', `${r.txt.split(':')[0]}발 소문 — 대상 선수 소식 없음.`); continue; }
    const name = X.name;
    if (X.team !== r.s) {   // 이적 → 공식 원장에서 해당 거래를 찾는다
      const i = log.map((e, k) => [e, k]).reverse().find(([e]) => e.y === G.year && (e.a === r.s || e.b === r.s) && (e.give.includes(name) || e.get.includes(name)));
      r.tl = i ? i[1] : null; const dst = X.team;
      if (r.b == null) rmSet(r, 'confirmed', `${name} 이적 공식 발표(${teamName(dst)}) — 시장에 나왔다는 보도가 맞았다.`);
      else if (dst === r.b) rmSet(r, 'confirmed', `${name} → ${teamName(dst)} 공식 발표. ${rmRep(r.rep).name}의 보도가 확인됐다.`);
      else rmSet(r, 'corrected', `[정정] ${name}의 실제 행선지는 ${dst != null ? teamName(dst) : 'FA'}. ${rmRep(r.rep).name} 보도의 ${teamName(r.b)}이(가) 아니었다. (원 보도 ${r.d} 기록은 유지)`);
      continue; }
    if (G.flags.deadlinePassed || day >= DEADLINE_DAY) { rmSet(r, 'faded', `${name} 트레이드설 — 마감까지 성사되지 않음.`); continue; }
    if (r.kind === 'leak') { const c = (G.convs || []).find(z => z.id === r.conv); if (c && c.st === 'closed' && day >= r.until) { rmSet(r, 'denied', `${teamName(r.s)} 측: "${name}에 대한 논의는 끝났다. 남는다."`); continue; } }
    if (day >= r.until) { rmSet(r, r.kind === 'leak' ? 'denied' : 'faded', hpick([`${name} 트레이드설 사실무근 — 에이전트: "선수는 현 소속팀에 집중하고 있다."`, `${name} 관련 논의, 진전 없이 잦아듦.`, `${teamName(r.s)} 관계자: "${name} 건은 구체적인 대화가 없었다."`], r.id, 'fade')); continue; }
    // 양측이 받아들일 입찰이 실제로 있었던 소문: AI 시장이 다시 계산해 여전히 성립하면 체결(하루 12%). 체결 구단은 그때의 최고 입찰
    // 먼저 보도 시점에 실제로 논의하던 구단(hid.b)과의 거래를 다시 계산, 안 되면 그날의 최고 입찰
    if (r.hid.real === 2 && r.kind === 'trade' && hrand('rmdo', r.id, day) < .12) { let bid = r.hid.b != null ? buildBid(r.hid.b, r.s, X) : null; if (!bid || bid.sSurplus < 0) bid = bestBid(r.s, X, [G.user]); if (bid && bid.sSurplus >= 0) doBid(bid, 'ai'); } }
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
  const rep = rmRep(r.rep), media = (G.metrics && G.metrics.media) || 50; let a;
  if (rep.tier === 'D') a = '익명 계정이라 연락이 닿지 않습니다.';
  else if (media < 35) a = `${rep.name}: "요즘 구단과 사이가 좋지 않아서요. 취재원 이야기는 못 드립니다."`;
  else if (r.hid.srcN >= 2) a = `${rep.name}: "두 군데서 따로 확인했습니다. 구체적인 대화가 있었던 건 맞습니다."`;
  else a = `${rep.name}: "한 군데서 들은 이야기입니다. 솔직히 장담은 못 합니다."`;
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
  const reps = RM_REP.map(rep => { const k = rmRecord(rep.id); return `<tr><td>${rep.name}</td><td class="dim">${rep.outlet}</td><td class="r">${k.n ? `${k.hit}/${k.n}` : '기록 없음'}</td><td class="r dim">${k.open}</td></tr>`; }).join('');
  return `<div class="grid g2 gtop"><div class="card" style="grid-column:1/-1"><h3>소문·보도 원장 <span class="r small muted">공식 거래 기록과 별개 · 확인·정정 이력은 지우지 않음</span></h3>
    <div class="small muted mb-8">구분: <b>공식 발표</b>(거래 기록) · <b>기자 취재</b> · <b>업계 소문</b> · <b>에이전트 주장</b>. 보도는 기자가 실제로 들은 만큼만 맞습니다. 행선지가 틀리거나 진행 단계가 부풀려질 수 있습니다.</div>
    ${L.length ? `<table><tr><th>날짜</th><th>상태</th><th>출처</th><th>내용 · 이후 경과</th><th></th></tr>${L.slice(0, 60).map(row).join('')}</table>` : '<div class="scrow empty">아직 소문이 없습니다. 시즌이 진행되면 트레이드 시장 소식이 들려옵니다.</div>'}</div>
    <div class="card"><h3>기자 적중 기록 <span class="r small muted">거래 진행을 보도한 건 중 공식 확인</span></h3><table><tr><th>기자</th><th>매체</th><th class="r">적중/판정</th><th class="r">진행 중</th></tr>${reps}</table>
    <div class="small muted mt-8">적중 기록은 지금까지 공개된 결과만으로 셉니다. 기자의 실제 정보력은 알 수 없습니다.</div></div></div>`;
}
// 선수 카드용: 이 선수에 대한 소문
function rumorCard(p) { const L = ensureRumor().filter(r => r.pid === p.id).slice(-4).reverse(); if (!L.length) return '';
  return `<div class="card mt-10"><h3>보도·소문 <span class="r small muted">확인되지 않은 정보 포함</span></h3>${L.map(r => `<div class="small"><span class="tag ${r.st === 'confirmed' ? 'good' : r.st === 'corrected' ? 'warn' : r.st === 'open' ? '' : 'muted'}">${RM_ST[r.st]}</span> ${r.d.slice(2)} · ${RM_SRC[r.src]} — ${esc(r.hist[r.hist.length - 1].txt)}</div>`).join('')}</div>`; }
