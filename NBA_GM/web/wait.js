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
  delete a.txt; delete a._mut; a.said = true; c.lastClock = G.clock || 0; const n = waitDays(c.id, c.round, c.rev || 0, c.turns.length);
  c.wait = { act: a, deal: c.topic === 'trade' ? DC(c.deal) : null, due: (G.clock || 0) + n, n, d: dateStr() }; if (c.exp != null) c.exp = Math.max(c.exp, c.wait.due + 6);
  say1(c, 'them', hpick(c.topic === 'trade' ? ['내부적으로 검토해 보고 연락드리겠습니다.', '코칭스태프·구단주와 이야기해 보고 답을 드리죠.', '알겠습니다. 며칠만 시간을 주십시오.'] : ['선수와 상의해 보고 연락드리겠습니다.', '선수 쪽 의견을 들어 보고 답하겠습니다.', '가족과도 이야기해 봐야 해서요. 며칠 안에 답하겠습니다.'], c.id, c.turns.length));
  say1(c, 'sys', `제안이 전달됐습니다. 답은 ${n}일 안에 소식함으로 옵니다. 그동안 질문은 계속할 수 있고, 다른 구단 동향·소문을 살핀 뒤 답을 보고 확정 여부를 정하면 됩니다.`);
  return { ok: true, wait: true, msg: `제안 전달 — ${n}일 안에 답` };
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
  return [{ k: 'wdraw', l: `보낸 제안 철회 (답 대기 · ${waitLeft(c.wait)}일 남음)` }].concat(A.filter(x => !no.includes(x.k) && !['edit', 'take', 'confirm', 'cancel'].includes(x.k) && !x.input)); }
const waitBanner = c => c.wait ? `<div class="card talkst mb-8 small">📨 ${c.wait.d} 제안 전달 — <b>${waitLeft(c.wait)}일 안에 답</b>이 옵니다(소식함). 기다리는 동안 질문·소문 확인은 가능하고, 조건을 바꾸려면 먼저 철회하세요.</div>` : '';

// ── 매일: 답이 올 때가 된 제안 처리 ──
function waitTick() {
  if (!G) return; const ck = G.clock || 0;
  for (const c of G.convs || []) { if (!c.wait) continue; if (c.st === 'closed') { c.wait = null; continue; } if (ck < c.wait.due) continue;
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
function waitFor(pid) { return (G.dealWait || []).find(o => o.pid === pid && (o.st === 'open' || o.st === 'agreed')); }
function faRival(p) { const fits = [...Array(30).keys()].filter(t => t !== G.user && G.teams[t] && G.teams[t].length < 15 && aiFaFits(t, p, payroll(t), G.year));
  const sc = t => hrand('farv', p.id, G.year, t) - (typeof achFit === 'function' ? .06 * (achFit(t, p).v + achPref(t, p)) : 0);   /* 궁합·선수 선호가 좋은 구단이 경쟁자로 나설 가능성이 높다(aichem.js) */
  return fits.length ? fits.sort((a, b) => sc(a) - sc(b))[0] : null; }
function faOffer(pid, kind = 'fa') {
  const p = (kind === 'fa' ? G.fa : G.pending).find(q => q.id === pid); if (!p) return { ok: false, msg: kind === 'fa' ? '그런 FA가 없습니다.' : '대기 명단에 없습니다.' };
  G.dealWait = G.dealWait || []; if (waitFor(pid)) return { ok: false, msg: '이미 제안을 보내 답을 기다리는 중입니다.' };
  if (p.rsNo != null && (G.clock || 0) < p.rsNo) return { ok: false, msg: `${p.name} 측이 며칠 더 생각하겠다고 했습니다. 조금 뒤에 다시 제안하세요.` };
  const dry = kind === 'fa' ? signFA(pid, true) : resign(pid, true); if (!dry.ok) return dry;
  const n = waitDays(kind, pid, G.clock || 0), ag = agentOf(p), rv = kind === 'fa' && p.est >= 72 ? faRival(p) : null;
  G.dwId = (G.dwId || 0) + 1; const o = { id: G.dwId, kind, pid, name: p.name, sal: p.sal, yrs: p.years, how: dry.how || null, due: (G.clock || 0) + n, n, d: dateStr(), st: 'open', hid: { rv } };
  G.dealWait.push(o); if (G.dealWait.length > 80) G.dealWait.splice(0, G.dealWait.findIndex(x => x.st !== 'open' && x.st !== 'agreed') + 1 || 0);
  if (kind === 'fa' && typeof rmFaOffer === 'function') rmFaOffer(o, p, ag);
  say(`[${kind === 'fa' ? 'FA' : '재계약'}] ${p.name}에게 ${fmt(p.sal)}×${p.years}년 제안 — ${n}일 안에 답`, 'trade');
  return { ok: true, msg: `${p.name} 측에 ${fmt(p.sal)} × ${p.years}년을 제안했습니다. ${ag.name}: "선수와 상의해서 ${n}일 안에 답하겠습니다."` };
}
function waitResolve(o) {
  const fa = o.kind === 'fa', p = (fa ? G.fa : G.pending).find(q => q.id === o.pid), ag = p ? agentOf(p) : null, from = `${ag ? ag.name : '대리인'} (에이전트)`;
  const done = (st, title, body, x) => { o.st = st; o.d1 = dateStr(); if (fa && typeof rmFaResolve === 'function') rmFaResolve(o, st); addMsg(Object.assign({ from, type: 'fa_reply', title, body, data: { pid: o.pid, oid: o.id } }, x || {})); };
  if (!p) return done('gone', `[답신] ${o.name}: 이미 시장에 없음`, `${o.name}은(는) 답을 주기 전에 다른 길(다른 구단 계약 등)을 택했습니다.`);
  const tr0 = typeof chTraits === 'function' ? chTraits(p) : null, rv = o.hid.rv, pr = Math.min(.7, (.25 + (p.est - 72) * .04) * (1 + ((tr0 ? tr0.money : .5) - .5) * .6));   // 금전 지향이 강한 선수는 더 센 조건을 내미는 구단으로 간다(평균 그대로)
  if (fa && rv != null && G.teams[rv].length < 15 && aiFaFits(rv, p, payroll(rv), G.year) && hrand('farvgo', o.id, p.id) < pr) {
    if (tr0 && tr0.money > .7 && typeof psObs === 'function') psObs(p, 'money', '+', 'FA 제안 답신', '더 센 조건을 낸 구단을 택했다(금액이 가장 큰 기준이라고 전해 들음)', true);
    G.fa.splice(G.fa.indexOf(p), 1); p.team = rv; G.teams[rv].push(p); if (typeof markFA === 'function') markFA(p, rv); assignRoles(rv); say(`FA 계약: ${p.name} → ${teamName(rv)} (${fmt(p.sal)}×${p.years}년)`, 'trade');
    return done('lost', `[답신] ${p.name}: ${ABBR[rv]}와 계약`, `${ag.name}: "죄송합니다. ${teamName(rv)}이(가) 먼저 확실한 조건을 내밀었고, 선수가 그쪽을 택했습니다."${tr0 && tr0.money > .7 ? ' 이번에는 금액이 가장 큰 기준이었다고 합니다.' : ''}`); }
  const tr = typeof chTraits === 'function' ? chTraits(p) : null, worry = typeof chemFaWorry === 'function' ? chemFaWorry(p) : null;
  if (worry && hrand('faworry', o.id) < (fa ? .5 : tr && tr.loyalty < .35 ? .5 : 0)) { if (!fa) p.rsNo = (G.clock || 0) + 3;
    return done('declined', `[답신] ${p.name}: 제안 거절`, `${ag.name}: "선수가 지금 라커룸 분위기(${worry})를 마음에 걸려 합니다. 이번 제안은 정중히 사양하겠습니다."${fa ? '' : ' (며칠 뒤 다시 제안할 수 있습니다)'}`); }
  done('agreed', `[답신] ${p.name}: ${fa ? '영입' : '재계약'} 조건 동의 — 서명 대기`, `${ag.name}: "선수가 ${fmt(p.sal)} × ${p.years}년에 동의했습니다. 서류 준비되면 서명하시죠."\n서명하면 계약이 등록됩니다(캡·로스터·구단주 예산은 서명 시점에 다시 확인).`,
    { opts: [{ k: 'sign', l: '계약서 서명(확정)' }, { k: 'drop', l: '없던 일로 한다' }], def: 'sign', crit: true, due: G.phase === 'reg' && G.S ? G.S.day + 3 : null });
}
function waitDecide(m, key) {
  if (m.type === 'deal_reply') return;   /* '협상 이어가기'는 app.js에서 대화를 연다 · '나중에'는 그대로 */
  const o = (G.dealWait || []).find(x => x.id === m.data.oid); if (!o || o.st !== 'agreed') { m.res = '이미 처리된 제안입니다'; return; }
  if (key === 'sign') { const r = o.kind === 'fa' ? signFA(o.pid) : resign(o.pid); o.st = r.ok ? 'signed' : 'failed'; m.res = r.ok ? r.msg : '서명 실패: ' + r.msg; if (!r.ok) say(`[계약] ${o.name} 서명 실패 — ${r.msg}`, 'trade'); return; }
  o.st = 'dropped'; m.res = '없던 일로 함'; const p = findPlayer(o.pid); if (p) { const ag = agentOf(p); ag.trust = (ag.trust || 0) - .3; remember(ag.id, 'deal_backout', `${o.name} 합의 뒤 서명 철회`); }
}
function waitCancel(id) { const o = (G.dealWait || []).find(x => x.id === +id); if (!o || o.st !== 'open') return { ok: false, msg: '철회할 제안이 없습니다.' }; o.st = 'withdrawn'; o.d1 = dateStr(); if (o.kind === 'fa' && typeof rmFaResolve === 'function') rmFaResolve(o, 'withdrawn'); return { ok: true, msg: `${o.name}에게 보낸 제안을 철회했습니다.` }; }
const DW_ST = { open: '답 대기', agreed: '동의 — 서명 대기', signed: '서명 완료', declined: '거절', lost: '다른 구단과 계약', gone: '시장에서 사라짐', withdrawn: '철회', dropped: '없던 일로 함', failed: '서명 실패' };
function waitCard() { const L = (G.dealWait || []).filter(o => o.st === 'open' || o.st === 'agreed' || (o.d1 && o.d1 === dateStr())).slice(-8).reverse(); if (!L.length) return '';
  return `<div class="card mb-12"><h3>보낸 계약 제안 <span class="r small muted">답은 1~3일 뒤 소식함으로</span></h3><table>${L.map(o => `<tr><td>${esc(o.name)}</td><td class="small">${o.kind === 'fa' ? 'FA' : '재계약'} · ${mon(o.sal)}×${o.yrs}년</td><td class="small"><span class="tag ${o.st === 'agreed' ? 'good' : o.st === 'open' ? 'gold' : 'muted'}">${DW_ST[o.st]}</span>${o.st === 'open' ? ` <span class="dim">${waitLeft(o)}일 안</span>` : ''}</td><td class="r">${o.st === 'open' ? btn('철회', 'dwx', { s: 1, v: o.id }) : o.st === 'agreed' ? btn('소식함에서 서명', 'gotoinbox', { s: 1 }) : ''}</td></tr>`).join('')}</table></div>`; }
