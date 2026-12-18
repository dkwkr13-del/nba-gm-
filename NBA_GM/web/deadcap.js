'use strict';
/* 데드캡·스트레치·바이아웃 (E.6 / 룰_CBA재정 §스트레치 프로비전·§데드캡 추적·§바이아웃). finance.js 다음, logos.js 이전에 로드.
   - 방출·바이아웃 선수의 잔여 보장 연봉은 데드캡 원장(G.dead[팀])에 남아 매 시즌 페이롤(캡·택스·에이프런·구단주 상한·재정 지출)에 산입된다.
   - 비보장: 프리시즌·오프시즌의 최저 연봉급 1년 계약(캠프 계약)만 데드캡 없이 방출 가능. 그 밖은 전액 보장(룰 문서 '방출 시 잔여 보장액은 전액 데드캡').
     실제 계약의 부분 보장·보장 일자 데이터는 없어서 이 단순 규칙은 설계값(추정)이다.
   - 스트레치: 잔여 보장 총액을 (잔여 시즌 × 2 + 1)년으로 균등 분할. 올해 캡 부담은 줄고 부담 기간은 길어진다.
   - 바이아웃: 선수·에이전트와 협상(해시 난수, 재로드로 재추첨 불가). 선수가 포기하는 비율의 한도는 숨은 값이고 대화·역제안으로만 드러난다.
     바이아웃 선수는 올해 FA 시장에 나오며, 1차 에이프런 초과 팀은 직전 연봉 $14.1M 초과 선수를, 2차 에이프런 초과 팀은 누구도 영입할 수 없다.
   - 데드캡이 페이롤의 20%를 넘으면 프런트 무능 낙인(구단주 신뢰·팬·언론 하락, 시즌당 1회).
   - 이 모듈은 주 난수열을 소비하지 않는다. */

const DEAD_LIM = .20, BO_PRIOR = 14.1, BO_MIN = 1.5;
const DEAD_KIND = { waive: '방출', stretch: '스트레치 방출', buyout: '바이아웃', cut: '로스터 정리', td: '10일 계약 조기 종료' };

// ── 원장 ──
function deadList(t) { return (G && G.dead && G.dead[t]) || []; }
function deadOf(t) { const L = deadList(t); let s = 0; for (const e of L) s += e.amts[0] || 0; return s; }
function deadAfter(t, n) { return deadList(t).reduce((a, e) => a + (e.amts[n] || 0), 0); }
function addDead(t, p, amts, kind, orig) {
  if (!G.dead) G.dead = {}; if (!G.did) G.did = 0; const L = G.dead[t] || (G.dead[t] = []);
  L.push({ id: ++G.did, pid: p.id, name: p.name, amts: amts.map(x => Math.round(x * 1000) / 1000), kind, y: G.year, d: dateStr(), orig: Math.round(orig * 100) / 100 }); return L[L.length - 1];
}
function deadRoll() {   // 오프시즌: 올해 몫이 끝난 항목 정리 (offseasonRest 맨 앞에서 호출)
  if (!G.dead) return; for (const t of Object.keys(G.dead)) { const L = G.dead[t]; for (const e of L) e.amts.shift(); G.dead[t] = L.filter(e => e.amts.length && e.amts.some(x => x > 1e-9)); }
}
function deadWatch(t) {   // 데드캡 > 페이롤의 20%: 프런트 무능 낙인 (우리 팀만, 시즌당 1회)
  if (t !== me() || !G || G.user == null) return; const dc = deadOf(t), pay = payroll(t); if (!(pay > 0) || dc / pay <= DEAD_LIM || G.deadFlag === G.year) return;
  G.deadFlag = G.year; const M = G.metrics; M.owner = clampN(M.owner - 3, 0, 100); M.fan = clampN(M.fan - 2, 0, 100); M.media = clampN(M.media - 3, 0, 100);
  addMsg({ from: '구단주실', title: '데드캡 경고: 프런트 무능 논란', body: `데드캡 ${fmt(dc)}이 페이롤의 ${(dc / pay * 100).toFixed(0)}%입니다(기준 20%). 방출·바이아웃에 쓴 돈이 로스터 유연성을 갉아먹고 있다는 비판이 나옵니다.\n구단주가 불쾌감을 드러냈고, 팬·언론 반응도 나빠졌습니다.`, crit: false });
  say('프런트의 방출 비용이 논란입니다 — 데드캡이 페이롤의 20%를 넘었습니다.', 'hot'); if (M.owner < 20) G.over = true;
}

// ── 보장·방출 계획 ──
const guarNG = p => (p.ng2 && p.rookie && ['draft', 'off', 'pre'].includes(G.phase)) || ((G.phase === 'pre' || G.phase === 'off') && isMinSal(p, G.year) && p.years <= 1 && !p.rookie);   /* 2라운드 비보장(stash.js ng2)은 개막 전까지 */
function guarAmts(p) {   // 현재 시즌부터 잔여 보장 연봉표(명목 $M)
  let n = Math.max(1, Math.round(p.years || 1)); const base = G.phase === 'draft' && p.draftYear === G.year ? G.year + 1 : G.year, to = (p.sched && Math.abs(p.sal - p.sched[0]) < 1e-6 ? p.opt || [] : []).filter(o => o[1] === 'TO' && o[0] - base >= 1).map(o => o[0] - base); if (to.length) n = Math.min(n, Math.min(...to));   /* 아직 행사 전인 팀 옵션 연도는 보장 아님 */
  if (p.sched && p.sched.length && Math.abs(p.sal - p.sched[0]) < 1e-6) { const a = p.sched.slice(0, n); while (a.length < n) a.push(a[a.length - 1]); return a; }
  return [...Array(n).keys()].map(i => p.sal * (p.rookie || i === 0 ? 1 : Math.pow(raiseOf(p), i)));
}
function waivePlan(p, mode, pct, t = p && p.team) {   // mode: 'plain' | 'stretch' | 'buyout'(pct: 지급 비율). 스트레치가 안 되면(9월 뒤 마지막 해·15% 한도, cbax.js) 일반 방출 계획 + noStr 사유
  if (!(p.sal > 0)) return { ng: true, amts: [], total: 0, orig: 0 };
  if (mode !== 'buyout' && guarNG(p)) return { ng: true, amts: [], total: 0, orig: 0 };
  const a = guarAmts(p), T = a.reduce((x, y) => x + y, 0);
  if (mode === 'buyout') { const q = clamp(pct, 0, 1); return { ng: false, amts: a.map(x => x * q), total: T * q, orig: T, buyout: true }; }
  if (mode === 'stretch') { const s = typeof strPlan === 'function' ? strPlan(a) : Array(2 * a.length + 1).fill(T / (2 * a.length + 1)), why = !s ? '9월 1일 뒤에는 마지막 해 계약을 스트레치할 수 없습니다(7~8월 방출만 올해 연봉까지 나눌 수 있습니다).' : typeof strLimErr === 'function' && typeof t === 'number' ? strLimErr(t, s) : null;
    if (!why) return { ng: false, amts: s, total: T, orig: T, stretch: true }; return { ng: false, amts: a, total: T, orig: T, noStr: why }; }
  return { ng: false, amts: a, total: T, orig: T };
}
// 로스터에서 내보내는 공통 처리 (우리·AI 모두): 데드캡 기록, FA 풀로
function cutPlayer(t, p, o = {}) {
  const R = G.teams[t], i = R.indexOf(p); if (i < 0) return null; const plan = o.plan || waivePlan(p, o.stretch ? 'stretch' : 'plain', null, t), prev = p.sal;
  R.splice(i, 1); if (G.S && typeof glaBack === 'function') glaBack(G.S, p);   /* G리그 파견 중 방출되면 파견도 그날로 끝 */
  if (p.td) { if (!o.kind) o.kind = 'td'; p.tdBan = { y: G.year, t, end: p.td.end }; delete p.td; p.hship = null; p.pro = null; }   /* 10일 계약 조기 종료: 남은 날도 지급(전액 보장), 기간 안 재계약 불가 */
  const wv = typeof wvOn === 'function' && wvOn(t, p, o) ? wvSnap(p) : null;   /* 웨이버(cdetail.js): 48시간 동안 다른 팀이 계약째 클레임할 수 있다 */
  p.team = null; p.sal = 0; p.years = 0; p.sched = null; delete p.mxNo; delete p.kick; if (typeof dOrd === 'function') p.cutD = dOrd(); if (!wv) G.fa.push(p); let e = null;   /* cutD: 재영입 금지(cbax.js rqSignBan) */
  if (!plan.ng && plan.total > 1e-9) e = addDead(t, p, plan.amts, plan.buyout ? 'buyout' : plan.stretch ? 'stretch' : (o.kind || 'waive'), plan.orig);
  if (wv) wvPut(t, p, wv, e);
  if (o.buyout) p.buyout = { y: G.year, prev, from: t }; deadWatch(t); return { plan, entry: e };
}
function waiveInfo(p) {
  const plain = waivePlan(p, 'plain'), st = waivePlan(p, 'stretch', null, me()), pay = payroll(me()), tax = P.TAX * price(G.year), cap = capNow(), ob = typeof ensureOwner === 'function' ? ensureOwner() : null;
  return { plain, st, ng: plain.ng, pay, after: pay - p.sal + (plain.amts[0] || 0), afterSt: pay - p.sal + (st.amts[0] || 0), tax, cap, ob, boOk: !plain.ng && plain.total >= BO_MIN * price(G.year) && !['po', 'draft'].includes(G.phase) };
}
function dumpMsg(p, plan) {
  if (plan.ng) return `${p.name} 방출 — 비보장 캠프 계약이라 데드캡이 없습니다.`;
  if (plan.stretch) return `${p.name} 스트레치 방출 — 잔여 보장 ${fmt(plan.total)}을(를) ${plan.amts.length}시즌에 걸쳐 ${plan.amts.length > 1 && Math.abs(plan.amts[0] - plan.amts[1]) > 1e-6 ? `올해 ${fmt(plan.amts[0])}, 이후 매년 ${fmt(plan.amts[1])}씩` : `매년 ${fmt(plan.amts[0])}씩`} 데드캡으로 안고 갑니다.`;
  return `${p.name} 방출 — 잔여 보장 ${fmt(plan.total)}이(가) ${plan.amts.length}시즌 동안 데드캡으로 남습니다(올해 ${fmt(plan.amts[0])}).`;
}
function waive(pid, mode) {
  const t = me(), R = G.teams[t], p = R.find(q => q.id === pid); if (!p) return { ok: false, msg: '우리 팀 선수가 아닙니다.' };
  if (R.length <= 13 && G.phase === 'reg') return { ok: false, msg: '시즌 중 로스터는 최소 13명입니다.' }; if (G.over) return { ok: false, msg: '더 이상 단장이 아닙니다.' };
  if (mode === 'stretch' && guarNG(p)) mode = 'plain';
  const plan = waivePlan(p, mode === 'stretch' ? 'stretch' : 'plain', null, t), name = p.name; if (plan.noStr) return { ok: false, msg: plan.noStr }; cutPlayer(t, p, { plan }); assignRoles(t);
  if (!plan.ng && typeof finLog === 'function') finLog('dead', `${name} ${plan.stretch ? '스트레치 ' : ''}방출 — 데드캡 ${fmt(plan.total)} (올해 ${fmt(plan.amts[0])}, ${plan.amts.length}시즌)`, -plan.total);
  say(`방출: ${name}${plan.ng ? '' : plan.stretch ? ` (스트레치, 데드캡 ${fmt(plan.amts[0])}×${plan.amts.length}년)` : ` (데드캡 ${fmt(plan.total)})`}`); return { ok: true, msg: dumpMsg({ name }, plan), plan };
}
function buyoutBlock(t, p) {   // 바이아웃 시장 영입 제한 (룰_CBA재정 §4: 1차 에이프런 초과 팀 → 이번 시즌 방출 선수 중 방출 전 연봉이 NT-MLE를 넘는 선수 영입 불가. 2차 에이프런 전면 차단은 실제 규정에 없음)
  if (typeof rqSignBan === 'function' && rqSignBan(p, t)) return `${p.name}은(는) 우리가 트레이드로 보낸 뒤 방출된 선수라 트레이드 1년 뒤까지 다시 계약할 수 없습니다.`;
  if (!p.buyout || p.buyout.y !== G.year) return null; const k = price(G.year), pay = payroll(t);
  if (pay > P.AP1 * k && p.buyout.prev > P.NTMLE * k) return `1차 에이프런 초과 팀은 방출 전 연봉이 NT-MLE(${fmt(P.NTMLE * k)})를 넘는 선수를 영입할 수 없습니다(방출 전 ${fmt(p.buyout.prev)}).`;
  return null;
}

// ── 바이아웃 협상 (talk.js 대화 엔진의 'buyout' 주제) ──
const boYear = () => (G.bo || (G.bo = {}));
function buyoutG(p, pl) {   // 선수가 포기할 수 있는 최대 비율 (숨은 값)
  const m = clamp((p.est - 60) / 20, 0, 1), left = Math.max(1, p.years);
  return clamp(.08 + .26 * m + (p.age >= 32 ? .06 : 0) + (p.mood < 45 ? .1 : 0) - .12 * (pl.security - .5) - .02 * Math.min(3, left - 1) + (pl.winning > .6 && G.goal && G.goal.rank > 14 ? .05 : 0), .02, .6);
}
function startBuyoutTalk(pid) {
  ensureTalk(); const t = me(), p = G.teams[t].find(q => q.id === pid); if (!p) return { ok: false, msg: '우리 팀 선수가 아닙니다.' }; if (G.over) return { ok: false, msg: '더 이상 단장이 아닙니다.' };
  const open = G.convs.find(c => c.topic === 'buyout' && c.pid === pid && c.st !== 'closed'); if (open) return { ok: true, c: open };
  const info = waiveInfo(p); if (info.ng) return { ok: false, msg: '비보장 계약이라 바이아웃 없이 무료로 방출할 수 있습니다.' };
  if (['po', 'draft'].includes(G.phase)) return { ok: false, msg: '지금은 바이아웃을 협상할 수 없습니다(플레이오프·드래프트 기간).' };
  if (info.plain.total < BO_MIN * price(G.year)) return { ok: false, msg: `잔여 보장 ${fmt(info.plain.total)}이(가) 너무 적어 바이아웃 대상이 아닙니다(${fmt(BO_MIN * price(G.year))} 이상).` };
  if (boYear()[pid] === G.year) return { ok: false, msg: '이번 시즌에 이미 이 선수와 바이아웃 협상을 했습니다.' };
  if (G.phase === 'reg' && G.teams[t].length <= 13) return { ok: false, msg: '시즌 중 로스터는 최소 13명입니다.' };
  const pl = personOfPlayer(p), ag = agentOf(p), g = buyoutG(p, pl);
  const c = { id: ++G.cid, topic: 'buyout', pid, who: ag.id, pl: pl.id, msg: null, st: 'open', round: 0, pat: 2 + Math.round((1 - ag.hard) * 3), turns: [], offer: null, rev: 0, last: null, tent: null, flags: {}, d0: dateStr(), dm: 0, hid: { g, anchor: g * .35, T: info.plain.total } }; G.convs.push(c);
  say1(c, 'them', `${p.name} 측 ${ag.name}입니다. ${hpick(['계약 문제로 뵙자고 하셨다고요.', '바이아웃 이야기라고 들었습니다.'], c.id, 'g')} 선수의 남은 보장은 ${fmt(info.plain.total)}(${info.plain.amts.length}시즌)입니다. 그 가운데 얼마를 지급하실 생각이신가요?`);
  return { ok: true, c };
}
function buyoutActions(c) {
  if (c.st === 'tentative') return [{ k: 'confirm', l: '이 조건으로 확정' }, { k: 'cancel', l: '확정 보류 — 다시 이야기' }];
  const A = [{ k: 'bo', l: '지급 비율을 제시한다…', input: 'buyout' }]; if (!c.flags.why) A.push({ k: 'why', l: '선수의 입장을 묻는다' }); if (!c.flags.mkt) A.push({ k: 'mkt', l: '선수의 시장 가치를 묻는다' });
  A.push({ k: 'end', l: '협상을 마친다' }); return A;
}
function buyoutIntent(c, text) {
  const t = String(text || '').trim(); if (!t) return { k: 'unclear' };
  if (c.st === 'tentative') { if (/확정|좋아|그렇게 하|오케이|ok|감사/i.test(t)) return { k: 'confirm' }; if (/취소|보류|잠깐|아니/.test(t)) return { k: 'cancel' }; }
  const pc = t.match(/(\d+(?:\.\d+)?)\s*(?:%|퍼센트|프로)/); if (pc) return { k: 'bo', pct: +pc[1] / 100 };
  const am = t.match(/(\d+(?:\.\d+)?)\s*(?:m|M|밀리언|백만|\$)?/); if (am && /지급|드리|주겠|제시|제안|합의|\$|m\b|M\b|밀리언/.test(t)) return { k: 'bo', pct: +am[1] / c.hid.T };
  if (/왜|입장|원하|사정/.test(t)) return { k: 'why' }; if (/시장|관심|다른 ?팀|가치/.test(t)) return { k: 'mkt' }; if (/끝|그만|마치|나가/.test(t)) return { k: 'end' };
  return { k: 'unclear' };
}
INTENT_HELP.buyout = '이해할 수 있는 말: "70%를 지급하겠습니다", "총 25M 드리죠", "선수 입장이 어떤가요", "시장 관심은 어떤가요", "그만"';
function buyoutTurn(c, act) {
  const p = findPlayer(c.pid), pl = G.people[c.pl], ag = G.people[c.who]; if (!p || p.team !== me()) { closeConv(c, 'void', '선수가 더 이상 우리 팀 소속이 아닙니다.'); return { ok: false, msg: '선수가 팀을 떠나 협상이 끝났습니다.' }; }
  c.round++; const say = tx => say1(c, 'them', tx), H = c.hid;
  if (act.text != null) { say1(c, 'gm', act.text); const it = buyoutIntent(c, act.text); if (it.k === 'unclear') { say(hpick(['정확히 어떤 조건인지 모르겠습니다. 지급 비율이나 금액을 말씀해 주세요.', '숫자로 말씀해 주시죠.'], c.id, c.round)); say1(c, 'sys', INTENT_HELP.buyout); return { ok: true }; } act = Object.assign(it, { said: true }); }
  const k = act.k;
  if (!act.said) { if (k === 'bo') say1(c, 'gm', `잔여 보장의 ${Math.round(act.pct * 100)}%(${fmt(H.T * act.pct)})를 지급하고 계약을 정리하고 싶습니다.`); else if (k === 'why') say1(c, 'gm', '선수 본인은 이 상황을 어떻게 보고 있습니까?'); else if (k === 'mkt') say1(c, 'gm', '다른 팀의 관심은 어느 정도입니까?'); else if (k === 'end') say1(c, 'gm', '오늘은 여기까지 하겠습니다.'); }
  if (k === 'why') { c.flags.why = true; const want = H.g > .3 ? '선수는 새 팀에서 기회를 찾는 데 열려 있다고 합니다.' : H.g > .15 ? '선수는 조건만 맞으면 생각해 볼 수 있다는 입장입니다.' : '선수는 계약을 끝까지 지키고 싶어 합니다. 쉽게 양보하지 않을 겁니다.';
    say(ag.honest > .5 || hrand(c.id, 'why') < .5 ? want : '선수는 당연히 계약대로 받길 원합니다.'); say1(c, 'sys', '에이전트 주장입니다. 확인된 사실이 아닙니다.', { claim: true }); return { ok: true }; }
  if (k === 'mkt') { c.flags.mkt = true; const m = p.est >= 72 ? '몇몇 팀이 문의해 왔습니다. 그래서 선수는 협상에 여유가 있습니다.' : p.est >= 62 ? '관심이 없진 않지만 이 연봉을 감당할 팀은 많지 않습니다.' : '솔직히 지금 계약보다 나은 조건은 시장에 없습니다.'; say(m); say1(c, 'sys', '에이전트 주장입니다. 확인된 사실이 아닙니다.', { claim: true }); return { ok: true }; }
  if (k === 'bo') {
    const pct = Math.round(clamp(act.pct, 0, 2) * 1000) / 1000; if (!(pct > 0 && pct <= 1)) { say1(c, 'sys', '지급 비율은 0%보다 크고 100% 이하여야 합니다. (100% 지급이면 방출과 같습니다.)'); return { ok: false }; }
    const same = c.offer && Math.abs(c.offer.pct - pct) < 1e-9, prev = c.offer; c.offer = { pct, rev: ++c.rev }; const need = 1 - H.g;
    if (pct >= need - 1e-9) { c.st = 'tentative'; c.tent = { pct };
      say(hpick(['선수와 통화해 봤습니다. 그 조건이면 정리하겠습니다.', '좋습니다. 그 정도면 선수도 받아들일 겁니다.', '쉽진 않았지만, 그 숫자면 합의할 수 있습니다.'], c.id, c.rev));
      say1(c, 'sys', `확정 요약: ${p.name} — 잔여 보장 ${fmt(H.T)}의 ${Math.round(pct * 100)}%(${fmt(H.T * pct)})를 지급하고 계약 해지. 올해 데드캡 ${fmt(guarAmts(p)[0] * pct)}, 바이아웃 시장에 나옵니다. 확정하면 되돌릴 수 없습니다.`); return { ok: true }; }
    if (same) { c.pat--; say('같은 숫자를 다시 들어도 답은 같습니다.'); return patienceBo(c, p, pl); }
    if (prev && pct < prev.pct) { c.pat--; say('앞서보다 낮은 조건이라니, 진지하게 협상하시는 건지 모르겠습니다.'); return patienceBo(c, p, pl); }
    if (pct < need * .7) { c.pat--; ag.tension += .3; }
    const aP = 1 - H.anchor, conc = Math.min(1, c.rev * (.22 + (1 - ag.hard) * .22)), counter = Math.min(1, Math.max(need, aP - (aP - need) * conc)), rd = Math.ceil(counter * 100) / 100; c.last = { pct: rd };
    say(pct < need * .7 ? `${Math.round(pct * 100)}%는 선수가 받아들일 수 없는 수준입니다. ${Math.round(rd * 100)}%(${fmt(H.T * rd)}) 정도는 돼야 이야기가 됩니다.` : `간격이 좁혀지고 있네요. ${Math.round(rd * 100)}%(${fmt(H.T * rd)})라면 선수를 설득해 보겠습니다.`);
    return patienceBo(c, p, pl); }
  if (k === 'confirm' && c.st === 'tentative') { const r = cmdBuyout(c, p, pl); if (!r.ok) { say1(c, 'sys', '확정 실패: ' + r.msg); c.st = 'open'; c.tent = null; return r; } say('좋은 협상이었습니다. 선수도 홀가분해할 겁니다.'); closeConv(c, 'bought', r.msg); return r; }
  if (k === 'cancel' && c.st === 'tentative') { c.st = 'open'; c.tent = null; c.pat--; say('합의 직전에 물러서시니 당황스럽네요.'); return patienceBo(c, p, pl); }
  if (k === 'end') { say(hpick(['알겠습니다. 계약은 그대로 유지됩니다.', '필요하면 다시 연락 주세요.'], c.id, 'end')); closeConv(c, 'ended', '합의 없이 협상 종료'); return { ok: true }; }
  return { ok: false, msg: '지금은 할 수 없는 행동입니다.' };
}
function patienceBo(c, p, pl) {
  if (c.pat > 0) return { ok: true }; boYear()[c.pid] = G.year; c.dm -= 4;
  say1(c, 'them', hpick(['더 이야기할 게 없습니다. 계약대로 가겠습니다.', '이 정도면 협상이 아니라 통보네요. 오늘은 여기까지 하죠.'], c.id, 'walk')); closeConv(c, 'walked', '선수 측이 협상을 끝냄 (이번 시즌 재협상 불가)'); remember(pl.id, 'buyout_walked', '바이아웃 협상이 결렬됨'); return { ok: true, ended: true };
}
function cmdBuyout(c, p, pl) {   // 확정: 검증 통과 시에만 원장 변경 (원자적)
  const t = c.tent; if (!t || c.st !== 'tentative') return { ok: false, msg: '확정할 합의가 없습니다.' }; if (p.team !== me()) return { ok: false, msg: '우리 팀 선수가 아닙니다.' };
  if (['po', 'draft'].includes(G.phase)) return { ok: false, msg: '지금은 바이아웃을 확정할 수 없는 시기입니다.' }; if (G.phase === 'reg' && G.teams[me()].length <= 13) return { ok: false, msg: '시즌 중 로스터는 최소 13명입니다.' };
  const plan = waivePlan(p, 'buyout', t.pct); if (plan.ng) return { ok: false, msg: '비보장 계약이라 바이아웃이 필요 없습니다.' }; if (!(t.pct > 0 && t.pct <= 1)) return { ok: false, msg: '규정 범위를 벗어난 조건입니다.' };
  const name = p.name, prev = p.sal; cutPlayer(me(), p, { plan, buyout: true }); assignRoles(me()); boYear()[c.pid] = G.year;
  if (typeof finLog === 'function') finLog('dead', `${name} 바이아웃 — 잔여 ${fmt(plan.orig)}의 ${Math.round(t.pct * 100)}%(${fmt(plan.total)}) 지급, 올해 데드캡 ${fmt(plan.amts[0])}`, -plan.total);
  remember(pl.id, 'buyout', `바이아웃 합의(${Math.round(t.pct * 100)}%)`); say(`[바이아웃] ${name}: 잔여 ${fmt(plan.orig)}의 ${Math.round(t.pct * 100)}% 지급 (데드캡 ${fmt(plan.total)}, ${plan.amts.length}시즌)`, 'trade');
  return { ok: true, msg: `바이아웃 합의 — ${fmt(plan.total)} 지급, 올해 데드캡 ${fmt(plan.amts[0])} (${name}은(는) FA 시장으로, 이전 연봉 ${fmt(prev)})` };
}
if (typeof module !== 'undefined') module.exports = { waivePlan };
