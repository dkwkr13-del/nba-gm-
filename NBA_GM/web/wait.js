'use strict';
/* 협상 응답 대기 (통합개발프롬프트 D.7 실행형 소식함·시간 관리, D.6 실질적 대화) — 사용자 요청: "딸깍 누르면 바로 진행되지 않게, 며칠 두고 간을 보고 결정"
   ─ 트레이드 제안·연장 조건 제시: 대화에서 조건을 내면 상대는 즉답하지 않고 1~3일(데드라인 3일 전부터는 1일) 뒤 답한다.
     답은 그날의 실제 평가로 계산한다(talk.js·trade_talk.js 턴 함수를 그대로 그 시점에 호출 — 판정 로직은 하나).
     답은 소식함 [답신]으로 오고, 합의 가능하면 사용자가 협상을 다시 열어 확정한다(확정 시 규정·소속·상대 재평가를 다시 거침).
     기다리는 동안 질문(관심 선수·보유 의사 등)은 계속할 수 있고, 보낸 제안은 철회할 수 있다(상대 인내심 소모).
   ─ FA 영입·재계약: 제안 → 에이전트·선수가 1~3일 뒤 답(실제로 영입 가능한 AI 구단의 경쟁·라커룸 분위기 근거) → 합의하면 서명(확정) 또는 포기.
   ─ 드래프트 당일은 즉석 협상(대기 없음). 설정에서 '즉시 응답'으로 되돌릴 수 있다(G.dealDelay=false).
   ─ 직접 함수 호출(talkAct·signFA·resign)은 그대로 즉시 동작한다 — 테스트·AI 경로 보존. UI만 이 층을 거친다.
   ─ 주 난수열(RNG.s) 미사용(hrand). 저장: c.wait(대화 객체), G.dealWait(FA·재계약 제안). */

const WAIT_K = { trade: ['offer', 'take', 'mod', 'modp', 'final'], ext: ['offer'] };
const waitOn = () => !!G && G.dealDelay !== false && G.phase !== 'draft';
function waitDays(...k) {
  if (G.phase === 'reg' && G.S && !G.flags.deadlinePassed && DEADLINE_DAY - G.S.day <= 3) return 1;   // 데드라인 직전: 당일 밤 답
  const hi = G.phase === 'off' || G.phase === 'po' ? 2 : 3; return 1 + Math.floor(hrand('wait', ...k) * hi);
}
const waitLeft = w => Math.max(0, w.due - (G.clock || 0));
/* 달력 기준 답 대기(2026-12-19 사용자 요청 "계약이든 트레이드든 협상이든 딸깍 말고 며칠·몇 주·몇 달 현실처럼 길게"):
   진행 한 번이 정규시즌 약 2일·오프시즌 2주·프리시즌 1일이라, 같은 '1~3번'이라도 실제 날짜가 크게 달랐다. 이제 실제 날짜로 정하고 진행 횟수로 바꾼다.
   트레이드: 시즌 중 3~12일(마감 10일 전부터 2~4일, 3일 전부터 다음 날), 오프시즌 1~3주. 연장: 오프시즌 2~4주, 프리시즌 2~7일.
   답할 때가 되면 상대가 한두 번 '보류'할 수 있다(구단주 승인·메디컬·다른 구단 제안 비교 / 선수가 개막 전까지 시장을 보고 싶어 함). 설계 추정, 주 난수 미사용. */
const stepCal = () => G.phase === 'off' ? 14 : G.phase === 'reg' ? 173 / 81 : G.phase === 'po' ? 2 : 1;
const calSteps = D => Math.max(1, Math.round(D / stepCal()));
function waitCalD(c) { const ph = G.phase, h = k => hrand('wcal', c.id, c.round, c.rev || 0, c.turns.length, k);
  if (c.topic === 'trade') { if (ph === 'reg' && G.S && !G.flags.deadlinePassed) { const left = DEADLINE_DAY - G.S.day; if (left <= 3) return 1; if (left <= 10) return 2 + Math.floor(h('d') * 3); }
    return ph === 'off' ? 7 + Math.floor(h('o') * 15) : ph === 'pre' ? 3 + Math.floor(h('p') * 6) : 3 + Math.floor(h('r') * 10); }
  return ph === 'off' ? 14 + Math.floor(h('o') * 15) : 2 + Math.floor(h('p') * 6); }
function waitWhen(D) { const [y, m, d] = dateParts(), [, m2, d2] = dtAdd(y, m, d, D); return `${m2}월 ${d2}일께`; }
const WAIT_HOLD = { trade: ['구단주 승인을 받는 중이라 며칠 더 걸린다고 합니다.', '메디컬 기록을 다시 보고 있어 답이 늦어진다고 합니다.', '코칭스태프 의견이 갈려 내부 회의를 한 번 더 한다고 합니다.'],
  rival: ['다른 구단과도 같은 선수를 두고 이야기하고 있어, 그쪽 조건을 본 뒤 답하겠다고 합니다.'],
  ext: ['선수가 시즌 개막 전까지 시장 상황을 조금 더 보고 싶어 한다고 합니다.', '선수가 가족과 상의할 시간이 더 필요하다고 합니다.'] };

// ── 대화(트레이드·연장): UI의 발언을 받아, 조건 제시는 대기열로 · 그 밖의 발언은 즉시 ──
function dealAct(cid, act) {
  const c = (G.convs || []).find(x => x.id === cid); if (!c || c.st === 'closed' || !WAIT_K[c.topic]) return talkAct(cid, act);
  if (act.k === 'wdraw') return waitWithdraw(c);
  if (c.wait) { if (act.text == null && WAIT_K[c.topic].includes(act.k)) return { ok: false, msg: '상대의 답을 기다리는 중입니다(철회는 가능).' }; }
  if (c.st === 'tentative' || !waitOn()) return talkAct(cid, act);
  let a = act;
  if (act.text != null) { const it = parseIntent(c, act.text); if (it.k === 'unclear' || !WAIT_K[c.topic].includes(it.k)) return talkAct(cid, act);
    if (c.wait) { say1(c, 'gm', act.text); say1(c, 'them', '앞서 주신 제안을 아직 검토 중입니다. 답을 드린 뒤에 이야기하시죠.'); return { ok: false, msg: '답을 기다리는 중' }; }
    a = Object.assign(it, { said: true, txt: act.text }); }
  const pre = c.topic === 'trade' ? waitPreTrade(c, a) : waitPreExt(c, a); if (pre === true) { if (!a._mut) return talkAct(cid, act); if (a.txt != null) say1(c, 'gm', a.txt); return talkAct(cid, { k: 'offer', said: a.txt != null }); } if (pre) return pre;
  if (a.txt != null) say1(c, 'gm', a.txt); else if (c.topic === 'trade') say1(c, 'gm', a.k === 'final' ? '이게 저희의 최종 제안입니다.' : `${sideStr(c.deal, 'give')}을(를) 보내고 ${sideStr(c.deal, 'get')}을(를) 받는 조건을 제안합니다.`);
  else say1(c, 'gm', `${fmt(a.sal)} × ${a.yrs}년을 제시합니다.`);
  delete a.txt; delete a._mut; a.said = true; c.lastClock = G.clock || 0; const D = waitCalD(c), n = calSteps(D);
  c.wait = { act: a, deal: c.topic === 'trade' ? DC(c.deal) : null, due: (G.clock || 0) + n, n, D, when: waitWhen(D), d: dateStr() }; if (c.exp != null) c.exp = Math.max(c.exp, c.wait.due + Math.max(6, calSteps(10)));
  say1(c, 'them', hpick(c.topic === 'trade' ? ['내부적으로 검토해 보고 연락드리겠습니다.', '코칭스태프·구단주와 이야기해 보고 답을 드리죠.', '알겠습니다. 며칠만 시간을 주십시오.'] : ['선수와 상의해 보고 연락드리겠습니다.', '선수 쪽 의견을 들어 보고 답하겠습니다.', '가족과도 이야기해 봐야 해서요. 며칠 안에 답하겠습니다.'], c.id, c.turns.length));
  say1(c, 'sys', `제안이 전달됐습니다. 답은 약 ${D}일 뒤(${c.wait.when}) 소식함으로 옵니다. 그동안 질문은 계속할 수 있고, 다른 구단 동향·소문을 살핀 뒤 답을 보고 확정 여부를 정하면 됩니다.`);
  return { ok: true, wait: true, msg: `제안 전달 — 약 ${D}일 뒤(${c.wait.when}) 답` };
}
/* 사전 점검: 규정 위반·같은 제안처럼 '즉답'이 맞는 경우는 기존 턴으로(true) · 조건 수정 발언은 지금 반영하고 제안만 대기 */
function waitPreTrade(c, a) {
  fixC(c); const T = c.team;
  if (a.k === 'take') { if (!c.last) return true; c.deal = DC(c.last); delete c.deal.by; a.k = 'offer'; a._mut = true; }
  if (a.k === 'mod') { const arr = c.deal[a.side], i = arr.indexOf(a.pid), p = findPlayer(a.pid); if (!p || (a.op === 'add' && i >= 0) || (a.op === 'del' && i < 0)) return true;
    if (a.op === 'add') arr.push(a.pid); else arr.splice(i, 1); say1(c, 'sys', `조건 수정: ${p.name} ${a.op === 'add' ? '추가' : '제외'} → 보냄 ${sideStr(c.deal, 'give')} / 받음 ${sideStr(c.deal, 'get')}`); a.k = 'offer'; a._mut = true; }
  if (a.k === 'modp') { const arr = c.deal[a.side], i = arr.indexOf(a.id); if ((a.op === 'add' && i >= 0) || (a.op === 'del' && i < 0)) return true;
    if (a.op === 'add') arr.push(a.id); else arr.splice(i, 1); say1(c, 'sys', `조건 수정: ${pickName(a.id, true)} ${a.op === 'add' ? '추가' : '제외'} → 보냄 ${sideStr(c.deal, 'give')} / 받음 ${sideStr(c.deal, 'get')}`); a.k = 'offer'; a._mut = true; }
  if (a.k === 'final') return c.offer ? null : true;
  const d = c.deal; if (!((d.give.length + d.gp.length) && (d.get.length + d.tp.length))) return true;
  if (!legalD(d, T).ok) return true; if (c.offer && dealSig(c.offer) === dealSig(d)) return true; return null;
}
function waitPreExt(c, a) { if (a.k !== 'offer') return true; const sal = Math.round(a.sal * 10) / 10, yrs = Math.round(a.yrs);
  if (!(yrs >= 1 && yrs <= 5) || !(sal >= P.MINSAL * price(G.year + 1) && sal <= P.MAXSAL * price(G.year + 1))) return true; if (c.offer && c.offer.sal === sal && c.offer.yrs === yrs) return true; a.sal = sal; a.yrs = yrs; return null; }
function waitWithdraw(c) { if (!c.wait) return { ok: false, msg: '기다리는 제안이 없습니다.' }; c.wait = null; c.pat = Math.max(1, (c.pat || 2) - 1);
  say1(c, 'gm', '앞서 드린 제안은 철회하겠습니다.'); say1(c, 'them', hpick(['…알겠습니다. 검토하던 건 접겠습니다.', '그렇군요. 다시 생각이 정리되면 말씀 주시죠.'], c.id, 'wd', c.turns.length)); const q = G.people[c.who]; if (q) q.tension = (q.tension || 0) + .2;
  return { ok: true, msg: '제안 철회' }; }
// 기다리는 동안 가능한 행동: 질문은 그대로, 조건 제시·수정은 막고 '철회'
function waitActs(c, A) { if (!c.wait) return A; const no = WAIT_K[c.topic] || [];
  return [{ k: 'wdraw', l: `보낸 제안 철회 (답 대기${c.wait.when ? ` · ${c.wait.when} 답 예정` : ` · ${waitLeft(c.wait)}일 남음`})` }].concat(A.filter(x => !no.includes(x.k) && !['edit', 'take', 'confirm', 'cancel'].includes(x.k) && !x.input)); }
const waitBanner = c => c.wait ? `<div class="card talkst mb-8 small">📨 ${c.wait.d} 제안 전달 — <b>${c.wait.when ? `${c.wait.when} 답` : `${waitLeft(c.wait)}일 안에 답`}</b>이 옵니다(소식함). 기다리는 동안 질문·소문 확인은 가능하고, 조건을 바꾸려면 먼저 철회하세요.</div>` : '';

// ── 매일: 답이 올 때가 된 제안 처리 ──
function waitTick() {
  if (!G) return; const ck = G.clock || 0;
  for (const c of G.convs || []) { if (!c.wait && c.st !== 'closed' && WAIT_K[c.topic] && c.last && c.exp != null && c.remind !== c.exp && c.exp - ck <= calSteps(4) && c.exp > ck) { c.remind = c.exp;   /* 상대 조건에 답이 없으면 기한 전에 한 번 재촉 */
      const p0 = c.pid ? findPlayer(c.pid) : null, who0 = G.people[c.who]; addMsg({ from: c.topic === 'trade' ? `${teamName(c.team)} 단장` : `${who0 ? who0.name : '대리인'} (에이전트)`, type: 'deal_reply', title: `[재촉] ${c.topic === 'trade' ? `${ABBR[c.team]} 트레이드` : `${p0 ? p0.name : ''} 연장`}: 답을 기다립니다`, body: c.topic === 'trade' ? '지난번 드린 조건에 아직 답이 없으시네요. 곧 답이 없으면 다른 방향을 알아보겠습니다.' : '선수가 답을 기다리고 있습니다. 이대로 시간이 지나면 시장에 나가 보겠다는 생각이 강해질 겁니다.', opts: [{ k: 'talk', l: '협상 이어가기' }, { k: 'later', l: '나중에 보기' }], def: 'later', data: { cid: c.id, pid: c.topic === 'ext' && p0 ? p0.id : null } }); }
    if (!c.wait) continue; if (c.st === 'closed') { c.wait = null; continue; } if (ck < c.wait.due) continue;
    if ((c.wait.hold || 0) < 2) { const rv = c.topic === 'trade' && c.hid && c.hid.rival, pr = c.topic === 'trade' ? .2 + (rv ? .15 : 0) - .08 * (c.wait.hold || 0) : G.phase === 'off' ? .35 : .12;   /* 보류: 답 대신 며칠 더 */
      if (hrand('whold', c.id, c.wait.due, c.wait.hold || 0) < pr) { const w0 = c.wait, L = rv && !(w0.hold) ? WAIT_HOLD.rival : WAIT_HOLD[c.topic === 'trade' ? 'trade' : 'ext'], txt = L[Math.floor(hrand('wholdt', c.id, w0.due) * L.length)];
        const D2 = c.topic === 'trade' ? (G.phase === 'reg' && G.S && DEADLINE_DAY - G.S.day <= 5 ? 1 : 2 + Math.floor(hrand('wholdd', c.id, w0.due) * 5)) : G.phase === 'off' ? 14 : 2 + Math.floor(hrand('wholdd', c.id, w0.due) * 4);
        w0.hold = (w0.hold || 0) + 1; w0.due = ck + calSteps(D2); w0.when = waitWhen(D2); if (c.exp != null) c.exp = Math.max(c.exp, w0.due + Math.max(6, calSteps(10)));
        const p1 = c.pid ? findPlayer(c.pid) : null, who1 = G.people[c.who]; say1(c, 'them', c.topic === 'trade' ? '조금만 더 시간을 주십시오. 검토할 게 남았습니다.' : '선수가 조금 더 생각해 보겠답니다.');
        addMsg({ from: c.topic === 'trade' ? `${teamName(c.team)} 단장` : `${who1 ? who1.name : '대리인'} (에이전트)`, type: 'deal_reply', title: `[보류] ${c.topic === 'trade' ? `${ABBR[c.team]} 트레이드 제안` : `${p1 ? p1.name : ''} 연장 조건`}: 답이 늦어짐`, body: `${txt} 답은 ${w0.when}에 다시 오기로 했습니다. 기다리는 동안 제안을 철회할 수도 있습니다.`, data: { cid: c.id, pid: c.topic === 'ext' && p1 ? p1.id : null } });
        continue; } }
    const w = c.wait; c.wait = null; if (w.deal) c.deal = DC(w.deal); const n0 = c.turns.length; talkAct(c.id, w.act);
    const said = c.turns.slice(n0).filter(t => t.who !== 'gm').map(t => t.txt).join('\n'), who = G.people[c.who], p = c.pid ? findPlayer(c.pid) : null;
    const head = c.st === 'tentative' ? '합의 가능 — 확정 대기' : c.st === 'closed' ? '협상 종료' : c.last || /이면|면 가능|면 받아|돼야|이라면/.test(said) ? '역제안' : '거절';
    for (const m of G.inbox) if (m.type === 'deal_reply' && m.data && m.data.cid === c.id && m.st !== 'done') { m.st = 'done'; m.res = '새 답신으로 대체'; }
    const from = c.topic === 'trade' ? `${teamName(c.team)} 단장` : `${who ? who.name : '대리인'} (에이전트)`;
    addMsg({ from, type: 'deal_reply', crit: c.st !== 'closed', title: `[답신] ${c.topic === 'trade' ? `${ABBR[c.team]} 트레이드 제안` : `${p ? p.name : ''} 연장 조건`}: ${head}`,
      body: `${said}${c.st === 'tentative' ? `\n\n합의할 수 있다는 답입니다. 협상을 열어 '이 조건으로 확정'을 누르면 ${c.topic === 'trade' ? '규정·상대 최종 검토 뒤 체결' : '계약이 등록'}됩니다. 너무 오래 미루면 상대가 마음을 바꿀 수 있습니다.` : ''}`,
      opts: c.st !== 'closed' ? [{ k: 'talk', l: '협상 이어가기' }, { k: 'later', l: '나중에 보기' }] : null, def: 'later', data: { cid: c.id, pid: c.topic === 'ext' && p ? p.id : null } }); }
  for (const o of G.dealWait || []) if (o.st === 'open' && ck >= o.due) waitResolve(o);
}

// ── FA 영입 · 재계약 제안 ──
function waitFor(pid) { return (G.dealWait || []).find(o => o.pid === pid && (o.st === 'open' || o.st === 'agreed' || o.st === 'countered')); }
function faRival(p) { const fits = [...Array(30).keys()].filter(t => t !== G.user && G.teams[t] && G.teams[t].length < 15 && aiFaFits(t, p, payroll(t), G.year));
  const sc = t => hrand('farv', p.id, G.year, t) - (typeof achFit === 'function' ? .06 * (achFit(t, p).v + achPref(t, p)) : 0);   /* 궁합·선수 선호가 좋은 구단이 경쟁자로 나설 가능성이 높다(aichem.js) */
  return fits.length ? fits.sort((a, b) => sc(a) - sc(b))[0] : null; }
function faOffer(pid, kind = 'fa', T = null) {   /* T: 사용자가 정한 조건 {sal, yrs, opt, ntc} — 없으면 선수 요구 조건 그대로 */
  if ((typeof lbLocked === 'function' && lbLocked())) return lbBlock();
  const p = (kind === 'fa' ? G.fa : G.pending).find(q => q.id === pid); if (!p) return { ok: false, msg: kind === 'fa' ? '그런 FA가 없습니다.' : '대기 명단에 없습니다.' };
  G.dealWait = G.dealWait || []; if (waitFor(pid)) return { ok: false, msg: '이미 제안을 보내 답을 기다리는 중입니다.' };
  if (p.rsNo != null && (G.clock || 0) < p.rsNo) return { ok: false, msg: `${p.name} 측이 며칠 더 생각하겠다고 했습니다. 조금 뒤에 다시 제안하세요.` };
  if (T) { const lg = negLegal(p, kind, T); if (!lg.ok) return lg; }
  const dry = kind === 'fa' ? signFA(pid, true, T) : resign(pid, true, T); if (!dry.ok) return dry;
  const D = G.phase === 'off' ? 3 + Math.floor(hrand('facal', kind, pid, G.clock || 0) * 5) + (p.est >= 80 ? 4 : 0) : 1 + Math.floor(hrand('facal', kind, pid, G.clock || 0) * 4), n = G.phase === 'off' ? waitDays(kind, pid, G.clock || 0) : calSteps(D), ag = agentOf(p),   /* 큰 FA는 며칠~2주 고민(오프시즌 진행 한 번 = 2주라 횟수는 종전대로) */ rv = kind === 'fa' && p.est >= 72 ? faRival(p) : null;
  G.dwId = (G.dwId || 0) + 1; const o = { id: G.dwId, kind, pid, name: p.name, sal: T ? T.sal : p.sal, yrs: T ? T.yrs : p.years, T: T ? Object.assign({}, T) : null, how: dry.how || null, due: (G.clock || 0) + n, n, d: dateStr(), st: 'open', hid: { rv } };
  G.dealWait.push(o); if (G.dealWait.length > 80) G.dealWait.splice(0, G.dealWait.findIndex(x => x.st !== 'open' && x.st !== 'agreed') + 1 || 0);
  if (kind === 'fa' && typeof rmFaOffer === 'function') rmFaOffer(o, p, ag);
  o.when = waitWhen(G.phase === 'off' ? n * 14 : D); say(`[${kind === 'fa' ? 'FA' : '재계약'}] ${p.name}에게 ${negDesc(o)} 제안 — ${o.when} 답`, 'trade');
  return { ok: true, msg: `${p.name} 측에 ${negDesc(o)}을 제안했습니다. ${ag.name}: "선수와 상의해서 ${o.when}까지 답하겠습니다."` };
}
function waitResolve(o) {
  const fa = o.kind === 'fa', p = (fa ? G.fa : G.pending).find(q => q.id === o.pid), ag = p ? agentOf(p) : null, from = `${ag ? ag.name : '대리인'} (에이전트)`;
  const done = (st, title, body, x) => { o.st = st; o.d1 = dateStr(); if (fa && st !== 'countered' && typeof rmFaResolve === 'function') rmFaResolve(o, st); addMsg(Object.assign({ from, type: 'fa_reply', title, body, data: { pid: o.pid, oid: o.id } }, x || {})); };
  if (!p) return done('gone', `[답신] ${o.name}: 이미 시장에 없음`, `${o.name}은(는) 답을 주기 전에 다른 길(다른 구단 계약 등)을 택했습니다.`);
  if (typeof FA_ON === 'function' && FA_ON() && G.phase === 'off') {   /* 오프시즌 FA 시장(famkt.js): 다른 구단 제안과 성향으로 비교 */
    const W = faPref(p), L = faOffs(p.id), mine = { t: G.user, sal: (o.T || o).sal, yrs: (o.T || o).yrs }, Um = faUtil(p, mine, W); let best = null, bu = -1e9;
    for (const x of L) { const U = faUtil(p, x, W); if (U.u > bu) { bu = U.u; best = { x, U }; } }
    if (best && bu > Um.u && faAccept(p, best.x, best.U, 1)) { if (faSignAI(p, best.x, G.fam.y, faWhy(p, best.x, mine, W))) return; }
    if (!o.ask && (G.fam.d || 0) <= 3 && p.est >= 74 && hrand('faask', o.id, p.id) < .35 + .4 * chTraits(p).patience) {   /* 시장을 조금 더 보고 싶다 — 하루이틀 미룬다(한 번만) */
      o.ask = 1; const n = 1 + Math.floor(hrand('faaskn', o.id) * 2); o.due = (G.clock || 0) + n; G.fam.seen[p.id] = -1;
      addMsg({ from, type: 'fa_reply', title: `[답신] ${p.name}: 조금 더 생각할 시간 요청`, body: `${ag.name}: "제안 감사합니다. ${L.length ? `다른 구단(${L.length}곳) 제안도 들어와 있어` : '시장이 막 열려'} 선수가 ${n}일만 더 보고 정하겠답니다. 조건은 그대로 검토 중입니다."` , data: { pid: o.pid, oid: o.id } });
      return; } }
  const tr0 = typeof chTraits === 'function' ? chTraits(p) : null, rv = o.hid.rv, ev = o.T ? negEval(p, o.kind, o.T) : null, gap = ev ? Math.max(0, 1 - o.T.sal / ev.need) : 0, pr = Math.min(.85, (.25 + (p.est - 72) * .04) * (1 + ((tr0 ? tr0.money : .5) - .5) * .6) * (1 + 2 * gap));   // 요구보다 낮게 부를수록 경쟁 구단에 뺏기기 쉽다   // 금전 지향이 강한 선수는 더 센 조건을 내미는 구단으로 간다(평균 그대로)
  if (fa && rv != null && !(typeof FA_ON === 'function' && FA_ON()) && G.teams[rv].length < 15 && aiFaFits(rv, p, payroll(rv), G.year) && hrand('farvgo', o.id, p.id) < pr) {
    if (tr0 && tr0.money > .7 && typeof psObs === 'function') psObs(p, 'money', '+', 'FA 제안 답신', '더 센 조건을 낸 구단을 택했다(금액이 가장 큰 기준이라고 전해 들음)', true);
    G.fa.splice(G.fa.indexOf(p), 1); p.team = rv; G.teams[rv].push(p); if (typeof markFA === 'function') markFA(p, rv); assignRoles(rv); say(`FA 계약: ${p.name} → ${teamName(rv)} (${fmt(p.sal)}×${p.years}년)`, 'trade');
    return done('lost', `[답신] ${p.name}: ${ABBR[rv]}와 계약`, `${ag.name}: "죄송합니다. ${teamName(rv)}이(가) 먼저 확실한 조건을 내밀었고, 선수가 그쪽을 택했습니다."${tr0 && tr0.money > .7 ? ' 이번에는 금액이 가장 큰 기준이었다고 합니다.' : ''}`); }
  const tr = typeof chTraits === 'function' ? chTraits(p) : null, worry = typeof chemFaWorry === 'function' ? chemFaWorry(p) : null;
  if (worry && hrand('faworry', o.id) < (fa ? .5 : tr && tr.loyalty < .35 ? .5 : 0)) { if (!fa) p.rsNo = (G.clock || 0) + 3;
    return done('declined', `[답신] ${p.name}: 제안 거절`, `${ag.name}: "선수가 지금 라커룸 분위기(${worry})를 마음에 걸려 합니다. 이번 제안은 정중히 사양하겠습니다."${fa ? '' : ' (며칠 뒤 다시 제안할 수 있습니다)'}`); }
  if (ev && ev.res === 'counter') { o.ct = ev.ct; negCtAdd(p, o.kind); return done('countered', `[답신] ${p.name}: 역제안`, `${ag.name}: "그 조건으로는 어렵습니다. ${negDesc(ev.ct)}이면 바로 서명하겠습니다."\n역제안을 받아들이면 그 조건으로 서명합니다(캡·로스터·구단주 예산은 서명 시점에 다시 확인). 거절하면 다시 제안할 수 있습니다.`,
    { opts: [{ k: 'ctok', l: '역제안 수락(서명)' }, { k: 'drop', l: '거절' }], def: 'drop', crit: true, due: G.phase === 'reg' && G.S ? G.S.day + 3 : null }); }
  if (ev && ev.res === 'decline') { p.mood = (p.mood || 60) - 2; ag.trust = (ag.trust || 0) - .1; p.rsNo = (G.clock || 0) + 3; return done('declined', `[답신] ${p.name}: 제안 거절`, negCt(p, o.kind) >= NEG_CT_MAX && o.T.sal >= ev.need * .85 ? `${ag.name}: "이미 여러 번 조건을 드렸습니다. 마지막으로 말씀드린 조건보다 낮으면 서명하지 않겠습니다. 며칠 뒤 다시 얘기하시죠."` : `${ag.name}: "이 조건은 진지하게 받아들이기 어렵습니다. 선수 요구(≈ ${fmt(negAsk(p, o.kind).sal)} × ${negAsk(p, o.kind).yrs}년)에 가까운 조건이면 며칠 뒤 다시 얘기하시죠."`); }
  done('agreed', `[답신] ${p.name}: ${fa ? '영입' : '재계약'} 조건 동의 — 서명 대기`, `${ag.name}: "선수가 ${negDesc(o)}에 동의했습니다. 서류 준비되면 서명하시죠."\n서명하면 계약이 등록됩니다(캡·로스터·구단주 예산은 서명 시점에 다시 확인).`,
    { opts: [{ k: 'sign', l: '계약서 서명(확정)' }, { k: 'drop', l: '없던 일로 한다' }], def: 'sign', crit: true, due: G.phase === 'reg' && G.S ? G.S.day + 3 : null });
}
function waitDecide(m, key) {
  if (m.type === 'deal_reply') return;   /* '협상 이어가기'는 app.js에서 대화를 연다 · '나중에'는 그대로 */
  const o = (G.dealWait || []).find(x => x.id === m.data.oid); if (!o || !(o.st === 'agreed' || (o.st === 'countered' && key !== 'sign'))) { m.res = '이미 처리된 제안입니다'; return; }
  if (key === 'ctok' && o.st === 'countered') { Object.assign(o, { T: o.ct, sal: o.ct.sal, yrs: o.ct.yrs }); key = 'sign'; }
  if (key === 'sign') { const r = o.kind === 'fa' ? signFA(o.pid, false, o.T) : resign(o.pid, false, o.T); o.st = r.ok ? 'signed' : 'failed'; m.res = r.ok ? r.msg : '서명 실패: ' + r.msg; if (!r.ok) say(`[계약] ${o.name} 서명 실패 — ${r.msg}`, 'trade'); return; }
  if (o.st === 'countered') { o.st = 'declined'; m.res = '역제안 거절'; return; }
  o.st = 'dropped'; m.res = '없던 일로 함'; const p = findPlayer(o.pid); if (p) { const ag = agentOf(p); ag.trust = (ag.trust || 0) - .3; remember(ag.id, 'deal_backout', `${o.name} 합의 뒤 서명 철회`); }
}
function waitCancel(id) { const o = (G.dealWait || []).find(x => x.id === +id); if (!o || o.st !== 'open') return { ok: false, msg: '철회할 제안이 없습니다.' }; o.st = 'withdrawn'; o.d1 = dateStr(); if (o.kind === 'fa' && typeof rmFaResolve === 'function') rmFaResolve(o, 'withdrawn'); return { ok: true, msg: `${o.name}에게 보낸 제안을 철회했습니다.` }; }
const DW_ST = { open: '답 대기', agreed: '동의 — 서명 대기', signed: '서명 완료', declined: '거절', lost: '다른 구단과 계약', gone: '시장에서 사라짐', withdrawn: '철회', dropped: '없던 일로 함', failed: '서명 실패', countered: '역제안 도착' };

// ── FA 조건 협상 (룰_트레이드FA §67-N) — 연봉·기간·마지막 해 옵션·트레이드 거부권을 사용자가 정하고 선수가 수락/역제안/거절 ──
/* 맥스 연봉(2023 CBA Article II): 경력 0~6년 캡의 25%, 7~9년 30%, 10년 이상 35% */
/* 맥스: 경력별 캡의 25/30/35% — 또는 직전 시즌 연봉의 105% 중 큰 값(2023 CBA, Hoops Rumors 맥스·연장 용어집). 직전 연봉 = 계약이 끝난 해 연봉(p.lastSal, 다음 리그 해까지) 또는 마지막 해를 뛰는 선수의 지금 연봉(연장) */
function maxFor(p, y = G.year) { const s = yosAt(p, y), b = (typeof lbMaxP === 'function' ? lbMaxP(s) : s >= 10 ? .35 : s >= 7 ? .30 : .25) * P.CAP * price(y);   /* 맥스 비율은 CBA 규칙(labor.js) */
  const pr = p && p.lastSal > 0 && p.lastSalY != null && y >= p.lastSalY - 1 && y <= p.lastSalY ? p.lastSal : p && p.team != null && p.years <= 1 && p.sal > 0 && y > G.year && !p.tw ? p.sal : 0;
  return Math.max(b, pr * 1.05); }
const negBird = (p, kind) => kind === 'resign' && typeof birdType === 'function' && birdType(p) === 'full';
/* 트레이드 거부권(NTC): 리그 8년 + 현 소속 4년 이상인 선수와의 버드 재계약에만(2023 CBA Article VII) */
const negNtcOk = (p, kind) => negBird(p, kind) && yosOf(p) >= 8 && birdN(p).n >= 4;
function negRange(p, kind) { const ty = kind === 'resign' && typeof birdType === 'function' ? birdType(p) : 'non'; return { ymin: ty === 'early' ? 2 : 1, ymax: ty === 'full' ? 5 : 4, max: maxFor(p), min: minHit(p, G.year, 2) }; }
function negAsk(p, kind) {   /* 선수 요구 = 시장가(p.sal·p.years, marketOffer) · 재계약은 기분이 낮으면 더 요구(resign과 같은 비율) · 맥스 한도 */
  const bump = kind === 'resign' ? 1 + Math.max(0, 60 - (p.mood || 60)) * .004 : 1; const R = negRange(p, kind); let yrs = Math.min(R.ymax, Math.max(R.ymin, p.years || 1)), opt = '';   /* 요구 기간도 규정 안(FA 최대 4년 — 시장 제안이 5년이어도) */
  /* 성향별 요구 구조(2026-12-19 사용자 요청 "각 선수들 성향대로 계약 원하게"): 가장 중시하는 것(famkt.js faPref — 숨은 성격에서)에 따라
     안정 중시·돈 중시 베테랑 = 길게(보장 최대), 돈 중시 젊은 선수 = 짧게 + 선수 옵션(자신에게 건다, 실제 '브리지 계약'), 역할·돈 중시 주전급 = 선수 옵션.
     금액 쪽은 negNeed가 성향과 우리 팀(우승 가능성·역할·정든 팀·시장)의 궁합으로 ±8~12% 조정한다. 숫자는 보여주지 않고 요구 조건과 대리인 말로만 드러난다 */
  const top = negTop(p);
  if (top === 'secure' || (top === 'money' && p.age >= 30)) yrs = Math.min(R.ymax, Math.max(yrs, p.age >= 34 ? 2 : p.age >= 31 ? 3 : R.ymax));
  else if (top === 'money' && p.age <= 27 && p.est >= 74 && R.ymin <= 2 && R.ymax >= 2) { yrs = 2; opt = 'PO'; }
  else if ((top === 'role' || top === 'money') && p.est >= 78 && yrs >= 2) opt = 'PO';
  return { sal: Math.min(p.sal * bump, maxFor(p)), yrs, opt, top };
}
const NEG_AVG = { money: .31, win: .2, role: .19, loyal: .1, market: .07, secure: .14 };   /* 리그 평균 가중치(views.js FA_AVG와 같은 값) — '가장 중시하는 것'은 평균보다 가장 두드러진 항목 */
function negTop(p) { if (typeof faPref !== 'function') return null; const W = faPref(p); return FA_PK.slice().sort((a, b) => W[b] / NEG_AVG[b] - W[a] / NEG_AVG[a])[0]; }
const NEG_TOP_SAY = { money: '선수는 무엇보다 금액을 봅니다. 시장 가치를 제대로 인정받고 싶어 합니다.', win: '선수는 우승할 수 있는 팀인지를 가장 먼저 봅니다.', role: '선수는 주전으로 뛰는 역할을 가장 중요하게 생각합니다.',
  loyal: '선수는 정든 팀과 사람들을 많이 생각합니다.', market: '선수는 큰 시장, 주목받는 무대를 원합니다.', secure: '선수는 오래 보장된 계약으로 마음 편히 뛰고 싶어 합니다.' };
function negTopSay(p) { const top = negTop(p), ag = agentOf(p); if (!top) return ''; const told = (ag.honest || .5) > .5 || hrand('negtop', p.id) < .5; return `${ag.name}: "${told ? NEG_TOP_SAY[top] : '선수는 당연히 좋은 조건을 원하죠.'}"`; }
const negTerms = (sal, yrs, opt, ntc, kk, ib) => ({ sal: Math.round(+sal * 1000) / 1000, yrs: Math.round(+yrs), opt: opt === 'PO' || opt === 'TO' ? opt : '', ntc: !!ntc && ntc !== '0' && ntc !== 'no', kk: Math.max(0, Math.min(15, +kk || 0)), ib: typeof incParse === 'function' ? incParse(ib) : null });   /* ib: 수상 보너스 조항(awards.js) */   /* kk: 트레이드 키커 %(cdetail.js) */
function negLegal(p, kind, T) {
  const R = negRange(p, kind), e = 1e-6;
  if (!(T.yrs >= R.ymin && T.yrs <= R.ymax)) return { ok: false, msg: R.ymin > 1 ? `Early Bird 재계약은 ${R.ymin}~${R.ymax}년입니다.` : `계약 기간은 1~${R.ymax}년입니다${R.ymax < 5 ? '(5년은 Full Bird 재계약만)' : ''}.` };
  if (!(T.sal > 0) || T.sal > R.max + e) return { ok: false, msg: `연봉은 맥스(경력 ${yosAt(p)}년 → ${fmt(R.max)})를 넘을 수 없습니다.` };
  if (T.sal < minHit(p, G.year, T.yrs) - e) return { ok: false, msg: `최저 연봉(${fmt(minHit(p, G.year, T.yrs))})보다 낮게 줄 수 없습니다.` };
  if (T.opt && T.yrs < 2) return { ok: false, msg: '옵션은 2년 이상 계약의 마지막 해에만 넣을 수 있습니다.' };
  if (T.ntc && !negNtcOk(p, kind)) return { ok: false, msg: '트레이드 거부권은 리그 8년·우리 팀 4년 이상인 선수와의 Full Bird 재계약에만 넣을 수 있습니다.' };
  return { ok: true };
}
/* 선수가 받아들이는 첫해 연봉(숨김 값 — 화면에는 요구 조건만): 요구 기간보다 짧으면 더, 길면 덜(30세 이상은 보장 기간을 더 중시),
   선수 옵션은 선수에게 유리(−5%), 팀 옵션은 불리(+8%), 트레이드 거부권 −3%. 같은 조건이면 요구액 그대로 받아들인다 */
function negNeed(p, kind, T) {
  const a = negAsk(p, kind), old = p.age >= 30, d = T.yrs - a.yrs, sec = a.top === 'secure';
  let f = d < 0 ? 1 + (old ? .07 : .03) * (sec ? 1.6 : 1) * -d : 1 - Math.min(.08, (old ? .03 : .01) * (sec ? 1.5 : 1) * d);   /* 안정 중시: 짧은 기간을 더 싫어하고 긴 기간엔 더 양보 */
  if (T.opt === 'PO') f *= a.opt === 'PO' ? .92 : .95; else if (T.opt === 'TO') f *= 1.08; else if (a.opt === 'PO') f *= 1.03;   /* 선수 옵션을 원한 선수는 빠지면 더 요구 */ if (T.ntc) f *= .97; if (T.kk > 0) f *= 1 - T.kk * .0008;   /* 키커 15% ≈ 연봉 1.2% 양보(설계 추정) */ if (T.ib && typeof incChance === 'function') f *= 1 - T.ib.pct / 100 * incChance(p, T.ib.k) * .9;   /* 수상 보너스: 받을 가능성만큼 양보 */
  f *= 1 - hrand('negx', p.id, G.year) * .03;   // 대리인이 조금 양보할 여지(0~3%)
  f *= 1 + NEG_CT_UP * negCt(p, kind);   /* 역제안을 받을수록 요구가 오른다(아래 negCt) */
  if (typeof faPref === 'function' && G.user != null && G.teams[G.user]) {   /* 계약 성향(famkt.js): 우리 팀의 전력·역할·정·시장이 성향에 맞으면 덜, 안 맞으면 더 요구(±8%) */
    const W = faPref(p), x = faUtil(p, { t: G.user, sal: a.sal, yrs: T.yrs }, W).x, o = (W.win * x.win + W.role * x.role + W.loyal * (kind === 'resign' ? 1 : x.loyal) + W.market * x.market) / Math.max(.25, 1 - W.money); f *= 1 - (a.top === 'win' || a.top === 'role' ? .12 : .08) * clamp(o, -1, 1); }   /* 우승·역할 중시는 궁합에 더 크게(우승권엔 할인, 리빌딩 팀엔 웃돈) */
  return clamp(a.sal * f, minHit(p, G.year, T.yrs), maxFor(p));
}
/* 역제안 횟수(2026-12-15 계약 점검): 예전에는 역제안을 몇 번 받아도 손해가 없어, 조금씩 올려 부르면 숨은 최저선에 딱 맞출 수 있었다.
   이제 같은 리그 연도·같은 협상(FA/재계약)에서 역제안을 받을 때마다 요구가 2%씩 오르고, 3번 받은 뒤에는 요구보다 낮은 제안을 거절한다(설계 추정 —
   실제 에이전트도 같은 줄다리기를 오래 끌면 '최종 조건'을 내민다) */
const NEG_CT_UP = .02, NEG_CT_MAX = 3;
const negCt = (p, kind) => (p.negC && p.negC.y === G.year && p.negC.k === kind) ? p.negC.n : 0;
function negCtAdd(p, kind) { if (!p.negC || p.negC.y !== G.year || p.negC.k !== kind) p.negC = { y: G.year, k: kind, n: 0 }; p.negC.n++; }
function negEval(p, kind, T) {   /* accept: 서명 / counter: 같은 기간·옵션에 받아들일 연봉으로 역제안 / decline: 요구의 85% 미만 */
  const need = negNeed(p, kind, T); if (T.sal >= need - 1e-6) return { res: 'accept', need };
  if (T.sal >= need * .85 && negCt(p, kind) < NEG_CT_MAX) {   /* 역제안(§67-D STEP 3): 요구보다 짧으면 1년 더(36세 이하), 78+ 선수는 선수 옵션·82+는 거부권(자격 있을 때)을 붙이고, 연봉은 받아들일 선 × 1.05~1.15 */
    const a = negAsk(p, kind), R = negRange(p, kind), ct = Object.assign({}, T); if (T.yrs < a.yrs && p.age <= 36) ct.yrs = a.top === 'secure' ? a.yrs : Math.min(R.ymax, T.yrs + 1);
    if (!ct.opt && ct.yrs >= 2 && (a.opt === 'PO' || (p.est >= 78 && hrand('negpo', p.id, G.year) < .5))) ct.opt = 'PO'; if (!ct.ntc && p.est >= 82 && negNtcOk(p, kind)) ct.ntc = true;
    ct.sal = Math.min(maxFor(p), Math.ceil(negNeed(p, kind, ct) * (1.05 + .10 * hrand('negct', p.id, G.year, T.yrs)) * 10) / 10); return { res: 'counter', need, ct }; }
  return { res: 'decline', need };
}
const negDesc = T => { if (T.sal == null && T.pid != null) { const q = findPlayer(T.pid); T = Object.assign({}, T, { sal: q ? q.sal : 0, yrs: q ? q.years : 1 }); } return negDesc0(T); };
const negDesc0 = T => `${fmt(T.sal)} × ${T.yrs}년${T.opt || (T.T && T.T.opt) ? ` (마지막 해 ${(T.opt || T.T.opt) === 'PO' ? '선수' : '팀'} 옵션)` : ''}${T.ntc || (T.T && T.T.ntc) ? ' · 트레이드 거부권' : ''}${T.kk > 0 || (T.T && T.T.kk > 0) ? ` · 트레이드 키커 ${T.kk || T.T.kk}%` : ''}${T.ib && typeof INC_KO !== 'undefined' ? ` · 수상 보너스 ${INC_KO[T.ib.k]} ${T.ib.pct}%` : ''}`;
/* 서명 시 조건 적용: 옵션이 있으면 연봉표(해마다 5% 인상 — 연봉표 없는 계약의 해마다 인상과 같음)와 마지막 해 옵션을 남긴다 */
function negApply(p, T) {
  if (!T) return; p.sal = T.sal; p.years = T.yrs; p.opt = null; p.sched = null; delete p.ntc;
  if (T.opt) { p.sched = [...Array(T.yrs).keys()].map(k => T.sal * Math.pow(1.05, k)); p.opt = [[G.year + T.yrs - 1, T.opt]]; }
  if (T.ntc) p.ntc = true;
  delete p.kick; p.kseen = G.year + T.yrs - 1; if (T.kk > 0) p.kick = { pct: T.kk, end: G.year + T.yrs - 1, paid: false, src: 'neg' };   /* 트레이드 키커(cdetail.js) */
  delete p.inc; if (T.ib) p.inc = { k: T.ib.k, pct: T.ib.pct, end: G.year + T.yrs - 1, src: 'neg' };   /* 수상 보너스(awards.js) */
}
/* 바로 답(제안 대기 끔): 수락이면 서명, 아니면 역제안·거절 */
function negOffer(pid, kind, T) {
  const p = (kind === 'fa' ? G.fa : G.pending).find(q => q.id === pid); if (!p) return { ok: false, msg: '협상할 수 없는 선수입니다.' };
  if (waitOn()) return faOffer(pid, kind, T);
  if (p.rsNo != null && (G.clock || 0) < p.rsNo) return { ok: false, msg: `${p.name} 측이 며칠 더 생각하겠다고 했습니다. 조금 뒤에 다시 제안하세요.` };
  const lg = negLegal(p, kind, T); if (!lg.ok) return lg; const dry = kind === 'fa' ? signFA(pid, true, T) : resign(pid, true, T); if (!dry.ok) return dry;
  const ev = negEval(p, kind, T);
  if (ev.res === 'accept') return kind === 'fa' ? signFA(pid, false, T) : resign(pid, false, T);
  if (ev.res === 'counter') { negCtAdd(p, kind); return { ok: false, ct: ev.ct, msg: `${agentOf(p).name}: "${negDesc(ev.ct)}이면 서명하겠습니다."` }; }
  p.mood = (p.mood || 60) - 2; const ag = agentOf(p); ag.trust = (ag.trust || 0) - .1; p.rsNo = (G.clock || 0) + 3;
  return { ok: false, msg: negCt(p, kind) >= NEG_CT_MAX && T.sal >= ev.need * .85 ? `${ag.name}: "이미 여러 번 조건을 드렸습니다. 마지막으로 말씀드린 조건보다 낮으면 서명하지 않겠습니다. 며칠 뒤 다시 얘기하시죠."` : `${ag.name}: "이 조건은 진지하게 받아들이기 어렵습니다. 며칠 뒤 다시 얘기하시죠."` };
}
/* 트레이드 거부권 선수의 동의(숨김): 우승 경쟁 팀일수록 받아들인다(슈퍼맥스 동의와 같은 방식) */
function ntcConsent(p, dest) { const w = G.wins && G.wins[dest] != null ? G.wins[dest] / 82 : .5; return hrand('ntctr', p.id, G.year, dest) < .05 + .6 * Math.max(0, w - .3); }

// ── 사인 앤 트레이드 (룰_트레이드FA §67-S, 2023 CBA Article VII) ──
/* 조건: 오프시즌·프리시즌 · 선수는 지난 시즌을 보내는 팀에서 마쳤어야 함 · 계약 3년 이상(옵션 해 제외)·최대 4년 · 거부권 불가
   · 받는 팀은 거래 뒤 1차 에이프런 아래여야 하고 그 시즌 1차 에이프런 하드캡 · 급여 매칭·로스터 등은 일반 트레이드와 같음 */
const sntOpen = () => G.phase === 'off' || G.phase === 'pre';
function sntFrom(p) { return p && p.exT != null && p.exY === G.year && p.exT !== G.user && G.teams[p.exT] ? p.exT : null; }
function sntTermsErr(T) { if (T.yrs > 4 || T.yrs - (T.opt ? 1 : 0) < 3) return '사인 앤 트레이드 계약은 옵션 해를 빼고 3년 이상, 최대 4년입니다.'; if (T.ntc) return '사인 앤 트레이드 계약에는 트레이드 거부권을 넣을 수 없습니다.'; return null; }
/* dir 'in': AI 팀 aT가 권리를 쥔 FA를 사인 뒤 우리에게 · 'out': 우리 재계약 대기 선수를 사인 뒤 aT로. give = 우리가 더 보내는 선수, get = aT가 더 보내는 선수 */
function sntRun(dir, pid, T, aT, give = [], get = [], gp = [], tp = [], dry = false) {
  const no = msg => ({ ok: false, msg }), u = me(), k = price(G.year); if (!sntOpen()) return no('사인 앤 트레이드는 오프시즌·프리시즌에만 할 수 있습니다.');
  const pool = dir === 'in' ? G.fa : G.pending, p = pool.find(q => q.id === pid); if (!p) return no('대상 선수를 찾을 수 없습니다.');
  if (aT == null || aT === u || !G.teams[aT]) return no('상대 구단을 고르세요.');
  if (dir === 'in' && sntFrom(p) !== aT) return no(`${p.name}은(는) 지난 시즌을 ${ABBR[aT]}에서 마치지 않아 사인 앤 트레이드 대상이 아닙니다.`);
  if (dir === 'out' && p.rfa) return no('QO를 낸 제한 FA는 오퍼시트로 처리합니다.');
  const te = sntTermsErr(T); if (te) return no(te); const lg0 = negLegal(p, 'fa', T); if (!lg0.ok) return lg0;
  if (dir === 'out' && typeof birdCheck === 'function') { const bc = birdCheck(p, T.sal); if (!bc.ok) return bc; }
  const ev = negEval(p, dir === 'out' ? 'resign' : 'fa', T), send = dir === 'in' ? aT : u, recv = dir === 'in' ? u : aT;
  const keep = { team: p.team, sal: p.sal, years: p.years, sched: p.sched, opt: p.opt }, idx = pool.indexOf(p);
  const on = () => { pool.splice(pool.indexOf(p), 1); negApply(p, T); p.team = send; G.teams[send].push(p); }, off = () => { G.teams[send].splice(G.teams[send].indexOf(p), 1); Object.assign(p, keep); delete p.ntc; pool.splice(idx, 0, p); };
  const sendP = dir === 'in' ? give : [pid].concat(give), recvP = dir === 'in' ? [pid].concat(get) : get;
  on(); let r = tradeLegal(u, sendP, aT, recvP, gp, tp), ai = null;
  if (r.ok) { const pr = recv === u ? r.pu : r.pa; if (pr > P.AP1 * k + 1e-6) r = no(`받는 팀(${ABBR[recv]})은 사인 앤 트레이드 뒤 1차 에이프런(${fmt(P.AP1 * k)}) 아래여야 합니다(거래 뒤 ${fmt(pr)}).`); }
  if (r.ok) { const ps = send === u ? r.pu : r.pa, back = send === u ? r.inU : r.outU; if (ps > P.AP2 * k + 1e-6 && back > 0) r = no(`${ABBR[send]}은(는) 거래 뒤 2차 에이프런 위라 사인 앤 트레이드로 보낸 선수 연봉을 매칭에 쓸 수 없습니다.`); }
  if (r.ok) { const G1 = give.map(findPlayer), G2 = get.map(findPlayer); ai = dir === 'in' ? aiTradeEval(aT, G1, G2, gp, tp) : aiTradeEval(aT, [p].concat(G1), G2, gp, tp); }
  off(); if (!r.ok) return r;
  const okAI = ai.gain >= Math.max(.5, ai.need * .35);   // 보내는 팀은 어차피 잃을 선수, 받는 팀은 FA로 데려올 선수라 일반 트레이드보다 작은 차이로도 응한다(시장가 계약이면 대가는 작다)
  const res = { ok: ev.res === 'accept' && okAI, ev: ev.res, ai: okAI, ct: ev.ct || null };
  if (ev.res !== 'accept') res.msg = ev.res === 'counter' ? `${agentOf(p).name}: "${negDesc(ev.ct)}이면 서명하겠습니다."` : `${agentOf(p).name}: "요구 조건과 차이가 너무 큽니다."`;
  else if (!okAI) res.msg = `${ABBR[aT]}: 이 대가로는 응할 수 없다는 답입니다.`;
  if (!res.ok || dry) return Object.assign(res, { msg: res.msg || '조건이 맞습니다.' });
  on(); p.snt = { y: G.year, from: send }; const x = execTradeAB(u, aT, sendP, recvP, gp, tp, 'user'); if (!x.ok) { delete p.snt; off(); return x; }   /* snt 표시: 보내는 팀이 이 거래로 만든 TPE는 사인 앤 트레이드 TPE(cba.js tpeUsable) */
  hcSet(recv, 1); if (typeof markFA === 'function') markFA(p, recv); p.exT = null; p.rfa = null; p.rkExp = null;
  say(`사인 앤 트레이드: ${p.name} ${ABBR[send]} → ${ABBR[recv]} (${negDesc(T)}) · ${ABBR[recv]} 1차 에이프런 하드캡`, 'trade');
  return { ok: true, msg: `${p.name} 사인 앤 트레이드 성사 — ${ABBR[recv]} ${negDesc(T)}, ${ABBR[recv]}은(는) 이번 시즌 1차 에이프런 하드캡` };
}
