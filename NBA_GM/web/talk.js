'use strict';
/* 대화 엔진 (N4 1단계): 선수 면담(출전시간) · 연장 협상(에이전트).
   - 인물(Person): 영구 ID, 성격(숨김), GM과의 관계(숨김, 말투·태도로만 드러남).
   - 대화(Conversation): 상태 머신. 턴 기록·현재 제안(revision)·미해결 조건을 저장 → 저장/재개 가능.
   - 약속(Promise): 출전시간 약속을 실제 기용(assignRoles)에 반영하고 기한 뒤 실제 출전으로 이행 판정.
   - 기억(Memory): 약속 이행/불이행·결렬을 인물별로 기록 → 다음 대화의 태도에 반영.
   - 대화 속 합의는 상태를 바꾸지 않는다. 확정 단계 → 명령(cmd*) 검증 통과 시에만 적용.
   - 응답 난수는 (대화ID·라운드·행동·제안) 해시로 고정: 같은 조건 반복으로 결과를 다시 뽑을 수 없다.
   game.js 다음에 로드(G, say, addMsg, findPlayer 사용). */

// ── 결정적 해시 난수 ──
function hstr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
function hrand(...k) { let a = hstr(k.join('|')); a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const hpick = (arr, ...k) => arr[Math.floor(hrand(...k) * arr.length)];

// ── 인물 ──
const AGENCIES = [['노스스타 스포츠', .75, .45], ['클러치 매니지먼트', .55, .7], ['하드우드 에이전시', .85, .35], ['베이라인 파트너스', .4, .8], ['서밋 스포츠그룹', .65, .6], ['풀코트 레프', .5, .5]];
const TONES = ['직설적', '차분한', '감정적', '유머러스'];
function ensureTalk() { if (!G.people) G.people = {}; if (!G.convs) G.convs = []; if (!G.promises) G.promises = []; if (!G.mem) G.mem = []; if (!G.cid) G.cid = 0; }
function personOfPlayer(p) {
  ensureTalk(); const id = 'PL' + p.id; let q = G.people[id];
  if (!q) { const r = k => hrand('trait', p.id, k);
    const T = typeof chTraits === 'function' ? chTraits(p) : null;   /* 실제 선수 성격 근거(chem.js chTraits)가 반영된 값으로 인물 기록을 연다(2026-12-19) */
    q = G.people[id] = T ? { id, kind: 'player', ref: p.id, name: p.name, tone: T.tone, ego: T.ego, patience: T.patience, loyalty: T.loyalty, security: T.security, winning: T.winning,
      lead: T.lead, temper: T.temper, work: T.work, money: T.money, media: T.media, coach: T.coach, trust: 0, tension: 0 }
      : { id, kind: 'player', ref: p.id, name: p.name, tone: TONES[Math.floor(r('tone') * 4)], ego: r('ego'), patience: r('pat'), loyalty: r('loy'), security: r('sec'), winning: r('win'), trust: 0, tension: 0 }; }
  return q;
}
function agentOf(p) {
  ensureTalk(); const k = Math.floor(hrand('agency', p.id) * AGENCIES.length), id = 'AG' + k; let q = G.people[id];
  if (!q) { const [name, hard, honest] = AGENCIES[k]; q = G.people[id] = { id, kind: 'agent', name: name + ' 대표', agency: name, tone: TONES[(k * 3) % 4], hard, honest, trust: 0, tension: 0 }; }
  return q;
}
const memOf = (pid, kind) => (G.mem || []).filter(m => m.who === pid && (!kind || m.kind === kind));
/* 기억 상한(N15): 무제한으로 기억하지 않는다. 넘치면 '중요도 − 경과 연수×0.25'가 가장 낮은 기억부터 잊는다(같으면 오래된 것).
   약속 이행/불이행·체결·연장 같은 중요한 일은 사소한 만료·무산보다 오래 남지만, 여러 해가 지나면 결국 흐려진다. */
const MEM_MAX = 600, MEM_W = { promise_broken: 3, promise_kept: 3, trade_done: 3, extended: 3, traded: 3, bluff: 3, contract: 2.5, os_signed: 2.5, buyout: 2.5, trade_renege: 2.5, budget_ok: 2,
  ext_walked: 2, meeting_walked: 2, trade_walked: 2, trade_lowball: 2, trade_final_no: 2, buyout_walked: 2, os_declined: 2, trade_req: 2, coach: 1.5, staff: 1.5 };
const memW = m => (m.weight || 1) * (MEM_W[m.kind] || 1) - Math.max(0, (G.year || 0) - (m.y || 0)) * .25;
function remember(who, kind, text, weight = 1) { ensureTalk(); if (G.memId == null) G.memId = G.mem.reduce((a, m) => Math.max(a, m.id || 0), 0);
  G.mem.push({ id: ++G.memId, who, kind, text, weight, d: dateStr(), y: G.year });
  while (G.mem.length > MEM_MAX) { let k = 0, lo = Infinity; for (let i = 0; i < G.mem.length - 1; i++) { const w = memW(G.mem[i]); if (w < lo) { lo = w; k = i; } } G.mem.splice(k, 1); } }
function relWords(q) {   // 숨은 관계를 수치 대신 말로 — 실제로 겪은 일만 근거로
  const ms = memOf(q.id); if (!ms.length) return '아직 깊이 이야기해 본 적이 없다';
  const last = ms[ms.length - 1]; return `최근: ${last.text} (${last.d})`;
}

// ── 대화 생성 ──
function newConv(topic, p, msgId) {
  ensureTalk(); const pl = personOfPlayer(p), ag = topic === 'ext' ? agentOf(p) : null;
  const c = { id: ++G.cid, topic, pid: p.id, who: ag ? ag.id : pl.id, pl: pl.id, msg: msgId, st: 'open', round: 0, pat: 0, turns: [], offer: null, rev: 0, last: null, tent: null, flags: {}, d0: dateStr(), dm: 0, hid: {} };
  const broke = memOf(pl.id, 'promise_broken').length, kept = memOf(pl.id, 'promise_kept').length;
  if (topic === 'meeting') {
    const T = chTraits(p), want = clamp(Math.round(p.mpg + 6 + pl.ego * 8 + broke * 3 - (T.coach - .5) * 4), 14, P.MPG[0]);   // 지시를 잘 따르는 선수는 요구가 조금 낮고 타협이 쉽다
    c.hid = { want, flex: clamp((1 - pl.ego) * .25 * (broke ? .5 : 1) + (T.coach - .5) * .12, 0, .4) }; c.pat = 2 + Math.round(pl.patience * 3) + kept - broke;
    say1(c, 'them', openMeeting(c, p, pl, broke, kept));
  } else {
    const o = marketOffer(p, G.year + 1, 0); const walked = memOf(pl.id, 'ext_walked').length;
    const T = chTraits(p), res = o.sal * (1 + Math.max(0, 60 - p.mood) * .004) * (1 + walked * .05) * (1 + (T.money - .5) * .10);   // 금전 지향이 강하면 같은 가치에도 더 높게 부른다(±5%)
    const xc = typeof extCap === 'function' ? extCap(p) : null;   /* 원하는 기간도 연장 한도 안(베테랑 4년·루키 5년, cdetail.js extCap) */
    c.hid = { res, yrs: clamp(o.yrs + (pl.security > .6 ? 1 : 0), 1, xc ? xc.yrs : 5), anchor: res * (1.08 + ag.hard * .14) };
    c.pat = 2 + Math.round((1 - ag.hard) * 3);
    say1(c, 'them', `${p.name} 측 ${ag.name}입니다. ${hpick(['시간 내 주셔서 감사합니다.', '바로 본론으로 가죠.', '좋은 이야기가 오가길 바랍니다.'], c.id, 'g')} 우리는 ${fmt(c.hid.anchor)} × ${c.hid.yrs}년 수준을 생각하고 있습니다.${psExtLine(p, T)}${walked ? ' 지난번 협상이 결렬됐던 걸 선수도 기억하고 있습니다.' : ''}`);
  }
  G.convs.push(c); return c;
}
function say1(c, who, txt, extra) { c.turns.push(Object.assign({ who, txt, d: dateStr() }, extra || {})); }
function openMeeting(c, p, pl, broke, kept) {
  const ahead = G.teams[me()].filter(q => q !== p && q.mpg > p.mpg && Math.abs(q.est - p.est) <= 4).sort((a, b) => a.mpg - b.mpg)[0];
  const base = { '직설적': `단장님, 돌려 말하지 않겠습니다. 지금 ${p.mpg}분으로는 제 농구를 보여 줄 수가 없습니다.`, '차분한': `바쁘실 텐데 감사합니다. 요즘 제 출전 시간(${p.mpg}분)에 대해 한번 여쭤보고 싶었습니다.`,
    '감정적': `솔직히 많이 답답합니다. 매 경기 준비하는데 ${p.mpg}분이면… 제가 뭘 잘못하고 있는 건가요?`, '유머러스': `벤치 의자가 제 몸에 맞춰질 것 같아서요. 농담이고요, ${p.mpg}분은 좀 적다고 생각합니다.` }[pl.tone];
  let s = base; if (ahead) s += ` ${ahead.name}보다 제가 못하다고 보시는 건지 궁금합니다.`; s += psMeetLine(p);
  if (broke) s += ' 그리고 지난번에 하신 약속, 지켜지지 않았다는 것도 말씀드려야겠네요.'; else if (kept) s += ' 지난번 약속은 지켜 주셔서 감사했습니다. 그래서 이번에도 직접 말씀드리는 겁니다.';
  return s;
}

// ── 가능한 행동(상태·주제·이미 한 질문에 따라 달라짐) ──
function actionsFor(c) { const A = actionsFor0(c); return typeof waitActs === 'function' ? waitActs(c, A) : A; }
function actionsFor0(c) {
  if (c.st === 'closed') return [];
  if (c.st === 'tentative') return [{ k: 'confirm', l: '이 조건으로 확정' }, { k: 'cancel', l: '확정 보류 — 다시 이야기' }];
  if (c.topic === 'trade') return tradeActions(c);
  if (c.topic === 'budget') return budgetActions(c);
  if (c.topic === 'buyout') return buyoutActions(c);
  const A = [];
  if (c.topic === 'meeting') {
    if (!c.flags.why) A.push({ k: 'why', l: '왜 더 뛰어야 한다고 생각하나?' });
    if (!c.flags.explain) A.push({ k: 'explain', l: '지금 로테이션 사정을 설명한다' });
    A.push({ k: 'promise', l: '출전시간을 약속한다…', input: 'minutes' });
    if (!c.flags.dev && personOfPlayer(findPlayer(c.pid)).ego < .85) A.push({ k: 'dev', l: '개인 훈련·성장 계획을 제안한다' });
    if (!c.flags.wait) A.push({ k: 'wait', l: '조금만 더 기다려 달라' });
    if (!c.flags.trade) A.push({ k: 'trade', l: '다른 팀에서 기회를 찾는 게 낫겠나?' });
    if (!c.flags.locker && typeof chemMeetLine === 'function' && G.phase === 'reg') A.push({ k: 'locker', l: '라커룸 분위기는 어떤가?' });
    A.push({ k: 'end', l: '면담을 마친다' });
  } else {
    A.push({ k: 'offer', l: '조건을 제시한다…', input: 'contract' });
    if (!c.flags.priority) A.push({ k: 'priority', l: '선수가 가장 중시하는 건?' });
    if (!c.flags.market) A.push({ k: 'market', l: '다른 팀 관심은 어느 정도인가?' });
    if (!c.flags.role && findPlayer(c.pid).mpg < 30) A.push({ k: 'role', l: '주전급 역할을 함께 제시한다' });
    A.push({ k: 'later', l: '시즌 끝나고 다시 이야기하자' });
  }
  return A;
}

// ── 자연어 → 의도 (상태 기반 키워드·숫자 해석, LLM 아님) ──
function parseIntent(c, text) {
  const t = String(text || '').trim(); if (!t) return { k: 'unclear' };
  if (c.st === 'tentative') { if (/확정|좋아|그렇게 하|사인|오케이|ok/i.test(t)) return { k: 'confirm' }; if (/취소|보류|잠깐|아니/.test(t)) return { k: 'cancel' }; }
  if (c.topic === 'trade') return tradeIntent(c, t);
  if (c.topic === 'ext') {
    const sal = t.match(/(\d+(?:\.\d+)?)\s*(?:m|M|밀리언|백만|만 ?달러|\$)?/), yrs = t.match(/(\d)\s*년/);
    const rsM = t.match(/([+-]?\d+(?:\.\d+)?)\s*%\s*(?:씩|인상|삭감)/) || t.match(/(?:인상|삭감)\s*([+-]?\d+(?:\.\d+)?)\s*%/), kkM = t.match(/키커\s*(\d+(?:\.\d+)?)/), op = /선수\s*옵션/.test(t) ? 'PO' : /팀\s*옵션/.test(t) ? 'TO' : /옵션\s*(?:없|빼)/.test(t) ? '' : undefined;
    const ex = o => { if (rsM) o.rs = (/삭감/.test(t) ? -1 : 1) * Math.abs(+rsM[1]); if (kkM) o.kk = +kkM[1]; if (op !== undefined) o.op = op; return o; };
    if (yrs && sal && +sal[1] !== +yrs[1]) return ex({ k: 'offer', sal: +sal[1], yrs: +yrs[1] });
    if (sal && /연봉|\$|m\b|M\b|밀리언|백만|제시|제안/.test(t)) return ex({ k: 'offer', sal: +sal[1], yrs: c.offer ? c.offer.yrs : c.hid.yrs });
    if (/왜|중요|원하|우선/.test(t)) return { k: 'priority' }; if (/다른 ?팀|관심|시장|오퍼/.test(t)) return { k: 'market' };
    if (/주전|선발|역할/.test(t)) return { k: 'role' }; if (/나중|시즌 끝|다음에|그만/.test(t)) return { k: 'later' };
  } else {
    const mn = t.match(/(\d+)\s*분/), gm = t.match(/(\d+)\s*경기/);
    if (mn) return { k: 'promise', mpg: +mn[1], games: gm ? +gm[1] : 15 };
    if (/왜|이유|근거/.test(t)) return { k: 'why' }; if (/로테이션|사정|설명|구성/.test(t)) return { k: 'explain' };
    if (/훈련|성장|개발|코치/.test(t)) return { k: 'dev' }; if (/기다|참아|시간을|조금만/.test(t)) return { k: 'wait' };
    if (/트레이드|다른 ?팀|이적/.test(t)) return { k: 'trade' }; if (/끝|그만|마치|나가/.test(t)) return { k: 'end' };
  }
  return { k: 'unclear' };
}
const INTENT_HELP = { trade: '이해할 수 있는 말: "[선수 이름] 추가/빼고", "누구를 원하나", "왜", "내줄 생각 있나", "이 조건 어때", "역제안대로", "최종 제안", "다른 팀도 관심", "그만"', meeting: '이해할 수 있는 말: 이유 묻기("왜"), 로테이션 설명, "N분 / M경기" 약속, 훈련·성장 제안, "기다려 달라", 트레이드 이야기, 면담 종료', ext: '이해할 수 있는 말: "연봉 N(M달러) M년" 제시, 선수가 중시하는 것, 다른 팀 관심, 주전 역할, "시즌 끝나고"' };

// ── 한 턴 진행: GM 발언 → 상대 반응 (상태 변경은 대화 객체 안에서만) ──
function talkAct(cid, act) {
  const c = G.convs.find(x => x.id === cid); if (!c || c.st === 'closed') return { ok: false, msg: '끝난 대화입니다.' };
  if (c.topic === 'budget') return budgetTurn(c, act);
  if (c.topic === 'buyout') return buyoutTurn(c, act);
  if (c.topic === 'trade') { c.round++; if (act.text != null) { say1(c, 'gm', act.text); const it = tradeIntent(c, act.text); if (it.k === 'unclear') { say1(c, 'them', hpick(['무슨 뜻인지 잘 모르겠네요. 구체적인 조건으로 말씀해 주시죠.', '음… 어떤 선수 이야기인지 정확히 말씀해 주시겠습니까?'], c.id, c.round)); say1(c, 'sys', INTENT_HELP.trade); return { ok: true }; } act = Object.assign(it, { said: true }); } return tradeTurn(c, act); }
  const p = findPlayer(c.pid); if (!p || p.team !== me()) { closeConv(c, 'void', '선수가 더 이상 우리 팀 소속이 아닙니다.'); return { ok: false, msg: '선수가 팀을 떠나 대화가 종료됐습니다.' }; }
  const pl = personOfPlayer(p); c.round++;
  if (act.text != null) { say1(c, 'gm', act.text); const it = parseIntent(c, act.text); if (it.k === 'unclear') { say1(c, 'them', hpick(['무슨 말씀이신지 정확히 모르겠네요. 조금 더 구체적으로 말씀해 주시겠어요?', '음… 질문을 다시 한번 해 주시겠습니까?'], c.id, c.round)); say1(c, 'sys', INTENT_HELP[c.topic]); return { ok: true }; } act = Object.assign(it, { said: true }); }
  return c.topic === 'meeting' ? meetingTurn(c, p, pl, act) : extTurn(c, p, pl, act);
}
function gmLine(c, act) { if (act.said) return; const L = { why: '왜 더 뛰어야 한다고 생각하나?', explain: '지금 로테이션 사정을 설명하겠네.', dev: '개인 훈련과 성장 계획을 함께 짜 보면 어떻겠나.', wait: '조금만 더 기다려 주게.', trade: '솔직히 묻겠네. 다른 팀에서 기회를 찾는 게 낫겠나?', locker: '요즘 라커룸 분위기는 어떤가?', end: '오늘은 여기까지 하지.', priority: '선수가 가장 중시하는 게 뭡니까?', market: '다른 팀 관심은 실제로 어느 정도입니까?', role: '주전급 역할도 함께 이야기해 봅시다.', later: '시즌 끝나고 다시 이야기합시다.', confirm: '좋습니다. 이 조건으로 확정하죠.', cancel: '잠깐, 확정은 조금 보류하겠습니다.' };
  if (act.k === 'promise') say1(c, 'gm', `앞으로 ${act.games}경기 동안 평균 ${act.mpg}분 이상 뛰게 하겠네.`); else if (act.k === 'offer') say1(c, 'gm', `${act.rs != null && typeof extDesc === 'function' ? extDesc(act) : `${fmt(act.sal)} × ${act.yrs}년`}을 제시합니다.`); else if (L[act.k]) say1(c, 'gm', L[act.k]); }

function meetingTurn(c, p, pl, act) {
  gmLine(c, act); const H = c.hid, k = act.k, r = (...x) => hrand(c.id, c.round, k, ...x);
  if (k === 'why') { c.flags.why = true; const claim = Math.round(H.want / 2) * 2;
    say1(c, 'them', `${p.ss && p.ss.g ? `이번 시즌 ${p.ss.g}경기 평균 ${(p.ss.pts / p.ss.g).toFixed(1)}점, ${(p.ss.min / p.ss.g).toFixed(1)}분입니다. ` : ''}${pl.ego > .6 ? `저는 최소 ${claim}분은 뛰어야 팀에 도움이 된다고 봅니다.` : `${claim}분 정도면 제 역할을 증명할 수 있을 것 같아요.`}`, { claim: true }); return { ok: true }; }
  if (k === 'explain') { c.flags.explain = true; const front = G.teams[me()].filter(q => q.mpg > p.mpg).slice(0, 3).map(q => q.name).join(', ');
    if (pl.ego > .65) { c.pat--; pl.tension += .5; say1(c, 'them', `${front} 다 좋은 선수들이죠. 그래도 그게 제가 덜 뛰어야 하는 이유는 아니라고 생각합니다.`); }
    else { c.pat++; say1(c, 'them', `${front}… 네, 사정은 이해합니다. 다만 제게 어떤 기회가 있는지는 알고 싶어요.`); } return { ok: true }; }
  if (k === 'promise') {
    const mpg = Math.round(act.mpg), games = Math.round(act.games);
    if (!(mpg >= 6 && mpg <= P.MPG[0]) || !(games >= 5 && games <= 40)) { say1(c, 'sys', `약속 조건은 평균 6~${P.MPG[0]}분(로테이션 최대 배정), 5~40경기 범위만 가능합니다.`); return { ok: false }; }
    if (G.phase !== 'reg' || 82 - G.S.day < games) { say1(c, 'sys', `남은 정규시즌 경기(${G.phase === 'reg' ? 82 - G.S.day : 0})보다 긴 약속은 지금 걸 수 없습니다.`); return { ok: false }; }
    const same = c.offer && c.offer.mpg === mpg && c.offer.games === games; c.offer = { mpg, games, rev: ++c.rev };
    const need = H.want * (1 - H.flex) + Math.max(0, games - 15) * .1;
    if (mpg >= need) { c.st = 'tentative'; c.tent = { kind: 'minutes', mpg, games }; say1(c, 'them', mpg >= H.want ? '그 정도면 충분합니다. 약속 지켜 주시리라 믿겠습니다.' : `${mpg}분이라… 좋습니다, 그 정도면 해 볼 만합니다.`);
      say1(c, 'sys', `확정 요약: ${p.name} — 다음 ${games}경기 평균 ${mpg}분 이상 출전 약속. 확정하면 로테이션에 즉시 반영되고, 기한 뒤 실제 출전시간으로 이행 여부를 판정합니다.`); return { ok: true }; }
    if (same) { c.pat -= 1; say1(c, 'them', '같은 말씀이시네요. 그 조건이면 제 대답도 같습니다.'); }
    else { if (mpg < need - 6) { c.pat--; pl.tension += .3; } const ask = Math.ceil(need);
      say1(c, 'them', mpg < need - 6 ? `${mpg}분이요? 지금이랑 크게 다를 게 없는데요. 최소 ${ask}분은 돼야 의미가 있습니다.` : `조금만 더요. ${ask}분이면 받아들이겠습니다.`); }
    return patienceCheck(c, p, pl);
  }
  if (k === 'dev') { c.flags.dev = true;
    if (p.age <= 25 && pl.ego < .6) { c.dm += 8; say1(c, 'them', '훈련 계획이요? 좋습니다. 코치님들이랑 같이 해 보겠습니다. 대신 기회가 오면 꼭 써 주세요.'); closeConv(c, 'dev', '개인 성장 계획에 동의'); p.roleBoost = (p.roleBoost || 0) + .5; remember(pl.id, 'dev_plan', '성장 계획에 합의'); return { ok: true }; }
    c.pat--; pl.tension += .3; say1(c, 'them', '훈련 이야기를 하러 온 게 아닙니다. 출전 이야기를 하러 왔어요.'); return patienceCheck(c, p, pl); }
  if (k === 'wait') { c.flags.wait = true;
    if (pl.patience > .45 && !memOf(pl.id, 'promise_broken').length) { c.dm += 2; say1(c, 'them', hpick(['알겠습니다. 조금 더 지켜보죠. 하지만 오래는 못 기다립니다.', '네… 기다려 보겠습니다. 다음엔 구체적인 이야기를 듣고 싶어요.'], c.id, 'w')); closeConv(c, 'wait', '당분간 기다리기로 함'); remember(pl.id, 'asked_wait', '기다려 달라는 부탁을 받음'); return { ok: true }; }
    c.pat -= 2; pl.tension += .5; say1(c, 'them', '기다리라는 말은 이미 충분히 들었습니다.'); return patienceCheck(c, p, pl); }
  if (k === 'trade') { c.flags.trade = true;
    if (pl.loyalty < .45) { say1(c, 'them', '…솔직히 말씀드리면, 그게 서로에게 나을 수도 있습니다. 기회를 주는 팀이라면요.'); if (!p.flag.includes('trade_req')) p.flag.push('trade_req'); c.dm -= 2; closeConv(c, 'trade_req', '트레이드를 원한다는 뜻을 밝힘'); remember(pl.id, 'trade_req', '트레이드 희망을 밝힘'); say(`[비공개] ${p.name}, 면담에서 트레이드 희망 의사`, 'hot'); return { ok: true }; }
    c.pat -= 2; pl.tension += 1; c.dm -= 6; say1(c, 'them', '…지금 저를 내보내겠다는 말씀인가요? 저는 이 팀에서 뛰고 싶어서 온 겁니다.'); return patienceCheck(c, p, pl); }
  if (k === 'locker' && typeof chemMeetLine === 'function') { c.flags.locker = true; say1(c, 'them', chemMeetLine(p, pl), { claim: true }); return { ok: true }; }
  if (k === 'confirm' && c.st === 'tentative') { const r2 = cmdPromise(c, p, pl); if (!r2.ok) { say1(c, 'sys', '확정 실패: ' + r2.msg); c.st = 'open'; return r2; } say1(c, 'them', '감사합니다. 코트에서 보여 드리겠습니다.'); c.dm += 10; closeConv(c, 'promise', `${c.tent.games}경기 평균 ${c.tent.mpg}분 약속`); return r2; }
  if (k === 'cancel' && c.st === 'tentative') { c.st = 'open'; c.tent = null; c.pat--; say1(c, 'them', '…방금 하신 말씀은 뭐였던 거죠?'); return patienceCheck(c, p, pl); }
  if (k === 'end') { c.dm -= 6; say1(c, 'them', hpick(['…알겠습니다.', '네. 이야기 나눠 주셔서 감사합니다. 답답한 건 여전하지만요.', '결국 달라지는 건 없네요.'], c.id, 'end')); closeConv(c, 'ended', '결론 없이 끝남'); remember(pl.id, 'meeting_unresolved', '면담이 결론 없이 끝남'); return { ok: true }; }
  return { ok: false, msg: '지금은 할 수 없는 행동입니다.' };
}
function patienceCheck(c, p, pl) {
  if (c.pat > 0) return { ok: true };
  c.dm -= 10; say1(c, 'them', { '직설적': '더 할 말 없습니다. 실례하겠습니다.', '차분한': '오늘은 이만하는 게 좋겠습니다.', '감정적': '이럴 거면 왜 부르셨어요. 됐습니다.', '유머러스': '오늘 대화는 연장전 없이 끝내죠.' }[pl.tone]);
  closeConv(c, 'walked', '상대가 대화를 끝냄'); remember(pl.id, c.topic === 'ext' ? 'ext_walked' : 'meeting_walked', c.topic === 'ext' ? '연장 협상이 결렬됨' : '면담 도중 자리를 뜸'); if (c.topic === 'ext' && !p.flag.includes('ext_later')) p.flag.push('ext_later');
  return { ok: true, ended: true };
}

function extTurn(c, p, pl, act) {
  if (act.k === 'offer') { const o = c.offer || {}; if (act.rs == null) act.rs = o.rs != null ? o.rs : 5; if (act.op == null) act.op = o.op || ''; if (act.kk == null) act.kk = o.kk || 0; act.rs = +act.rs; act.kk = +act.kk; if (act.op !== 'PO' && act.op !== 'TO') act.op = ''; }   /* 연장 조건: 해마다 인상·삭감, 마지막 해 옵션, 트레이드 키커(cdetail.js) */
  gmLine(c, act); const H = c.hid, ag = G.people[c.who], k = act.k;
  const resFor = yrs => H.res * (yrs === H.yrs ? 1 : yrs < H.yrs ? 1 + (H.yrs - yrs) * (.03 + pl.security * .04) : 1 + (yrs - H.yrs) * .02) * (c.flags.roleOk ? .96 : 1);
  if (k === 'offer') {
    const xc = typeof extCap === 'function' ? extCap(p) : { yrs: 5, sal: P.MAXSAL * price(G.year + 1), vet: false }, sal = Math.round(act.sal * 10) / 10, yrs = Math.round(act.yrs), mx = xc.sal, mn = P.MINSAL * price(G.year + 1);
    if (!(yrs >= 1 && yrs <= xc.yrs)) { say1(c, 'sys', `연장 기간은 1~${xc.yrs}년만 가능합니다${xc.vet ? '(베테랑 연장 최대 4년 — 5년은 슈퍼맥스만)' : ''}.`); return { ok: false }; }
    if (!(sal >= mn && sal <= mx + 1e-9)) { say1(c, 'sys', `연봉은 ${fmt(mn)}~${fmt(mx)}(${xc.vet && mx < maxFor(p, G.year + 1) - 1e-6 ? '베테랑 연장 첫해 한도: 현재 연봉·리그 평균 연봉 중 큰 값의 140%' : '최대 연봉'}) 범위여야 합니다.`); return { ok: false }; }
    const rs = act.rs, op = act.op, kk = act.kk, te = typeof extTermsErr === 'function' ? extTermsErr(yrs, rs, op, kk) : null; if (te) { say1(c, 'sys', te); return { ok: false }; }
    const mul = typeof extNeedMul === 'function' ? extNeedMul(yrs, rs, op, kk) : 1, terms = typeof extDesc === 'function' ? extDesc({ sal, yrs, rs, op, kk }) : `${fmt(sal)} × ${yrs}년`;
    const same = c.offer && c.offer.sal === sal && c.offer.yrs === yrs && c.offer.rs === rs && c.offer.op === op && c.offer.kk === kk, prev = c.offer; c.offer = { sal, yrs, rs, op, kk, rev: ++c.rev }; const resB = resFor(yrs), res = resB * mul;
    if (sal >= res) { c.st = 'tentative'; c.tent = { kind: 'ext', sal, yrs, rs, op, kk };
      say1(c, 'them', hpick(['선수와 통화해 봤습니다. 그 조건이면 진행하겠습니다.', '좋습니다. 그 정도면 선수도 납득할 겁니다.', '쉽진 않았지만, 그 숫자면 합의할 수 있습니다.'], c.id, c.rev));
      say1(c, 'sys', `확정 요약: ${p.name} 연장 ${terms} (${seasonLabel(G.year + 1)}부터). 확정 시 계약이 등록되며 되돌릴 수 없습니다.`); return { ok: true }; }
    if (same) { c.pat--; say1(c, 'them', '같은 숫자를 다시 들으니 답도 같을 수밖에 없네요.'); return patienceCheck(c, p, pl); }
    if (sal < res * .8) { c.pat--; ag.tension += .4; }
    if (prev && sal < prev.sal && yrs === prev.yrs && prev.rs === rs && prev.op === op && prev.kk === kk) { c.pat--; say1(c, 'them', '앞서보다 낮은 조건이라니, 진지하게 협상하시는 건지 모르겠습니다.'); return patienceCheck(c, p, pl); }
    if (res > mx + 1e-6) { c.st = 'closed'; say1(c, 'them', `솔직히 말씀드리면, 연장 한도(첫해 ${fmt(mx)})로는 선수가 생각하는 가치에 못 미칩니다. 이번에는 연장 대신 계약이 끝난 뒤 시장에서 판단하겠답니다.`); return { ok: false, msg: '연장 한도로는 합의할 수 없음' }; }   /* 2026-12-15 계약 점검: 한도를 넘는 역제안을 내던 문제 — 실제로도 한도 때문에 연장을 미루고 FA로 가는 선수가 많다 */
    const conc = Math.min(1, c.rev * (.22 + (1 - ag.hard) * .22)), counter = Math.max(resB, H.anchor - (H.anchor - resB) * conc) * (yrs === H.yrs ? 1 : resB / resFor(H.yrs)) * mul;
    c.last = { sal: Math.round(counter * 10) / 10, yrs, rs, op, kk }; const basis = rs === 5 && !op && !kk ? `${yrs}년` : `${yrs}년·${typeof extDesc === 'function' ? extDesc({ sal: c.last.sal, yrs, rs, op, kk }).split(' · ').slice(1).join('·') : ''}`;
    if (op === 'TO' && hrand(c.id, c.rev, 'to') < .5) say1(c, 'them', '팀 옵션은 선수에게 불리한 조건이라 그만큼 연봉으로 보상받아야 합니다.');
    say1(c, 'them', sal < res * .8 ? `${fmt(sal)}은 시장 평가와 거리가 멉니다. ${basis}이라면 ${fmt(c.last.sal)}은 돼야 합니다.` : `간격이 좁혀지고 있네요. ${basis} 기준 ${fmt(c.last.sal)}이면 선수를 설득해 보겠습니다.`, { claim: true });
    return patienceCheck(c, p, pl);
  }
  if (k === 'priority') { c.flags.priority = true; const top = [['security', pl.security, `선수는 장기 보장을 중요하게 생각합니다. 기간이 짧으면 연봉을 더 원할 겁니다.`], ['winning', pl.winning, '선수는 이기는 팀에서 뛰고 싶어 합니다. 팀 방향을 궁금해합니다.'], ['ego', pl.ego, '선수는 자기 역할에 민감합니다. 확실한 역할이 보장되면 대화가 쉬워질 겁니다.'], ['money', chTraits(p).money, '선수는 금액 자체를 중시합니다. 다른 팀 제안과 꼼꼼히 비교할 겁니다.']].sort((a, b) => b[1] - a[1])[0];
    const told = ag.honest > .5 || hrand(c.id, 'pr') < .5; say1(c, 'them', told ? top[2] : '선수는 당연히 시장 가치를 인정받길 원하죠.'); if (told && top[0] === 'money' && typeof psObs === 'function') psObs(p, 'money', '+', '연장 협상(에이전트 설명)', '에이전트가 선수는 금액을 가장 중시한다고 말했다'); return { ok: true }; }
  if (k === 'market') { c.flags.market = true; const real = p.est >= 77;
    say1(c, 'them', real ? '몇몇 팀이 시즌 뒤를 염두에 두고 문의해 왔습니다. 어느 팀인지는 말씀드릴 수 없고요.' : ag.honest > .6 ? '지금 단계에서 구체적인 관심을 밝힌 팀은 없습니다. 시즌이 끝나면 달라지겠죠.' : '관심 있는 팀은 늘 있습니다. 서두르지 않으면 기회를 놓치실 수도 있어요.', { claim: true });
    if (typeof rumorAgent === 'function') rumorAgent(c, p, c.turns[c.turns.length - 1].txt);   /* 소문 원장에 '에이전트 주장'으로 기록(rumor.js) */
    say1(c, 'sys', '에이전트 주장입니다. 확인된 사실이 아닙니다.'); return { ok: true }; }
  if (k === 'role') { c.flags.role = true;
    if (pl.ego > .5 || p.mpg < 24) { c.flags.roleOk = true; say1(c, 'them', '주전 역할이라면 이야기가 달라지죠. 그 부분은 선수에게 큰 의미가 있습니다. 다만 약속으로 남겨 두겠습니다.'); }
    else say1(c, 'them', '역할보다는 계약 조건이 우선입니다.'); return { ok: true }; }
  if (k === 'later') { if (!p.flag.includes('ext_later')) p.flag.push('ext_later'); c.dm -= 4; say1(c, 'them', '알겠습니다. 그럼 시즌 뒤 시장에서 뵙죠.'); closeConv(c, 'later', '시즌 뒤로 미룸'); return { ok: true }; }
  if (k === 'confirm' && c.st === 'tentative') { const r2 = cmdExtend(c, p, pl); if (!r2.ok) { say1(c, 'sys', '확정 실패: ' + r2.msg); c.st = 'open'; return r2; }
    say1(c, 'them', '좋은 협상이었습니다. 선수도 기뻐할 겁니다.'); c.dm += 6; closeConv(c, 'extended', `연장 합의 ${typeof extDesc === 'function' ? extDesc(c.tent) : `${fmt(c.tent.sal)}×${c.tent.yrs}년`}`); return r2; }
  if (k === 'cancel' && c.st === 'tentative') { c.st = 'open'; c.tent = null; c.pat--; say1(c, 'them', '합의 직전에 물러서시니 당황스럽네요.'); return patienceCheck(c, p, pl); }
  return { ok: false, msg: '지금은 할 수 없는 행동입니다.' };
}

// ── 명령: 검증 통과 시에만 실제 상태 변경 (원자적) ──
function cmdPromise(c, p, pl) {
  const t = c.tent; if (!t || c.st !== 'tentative') return { ok: false, msg: '확정할 제안이 없습니다.' };
  if (p.team !== me()) return { ok: false, msg: '우리 팀 선수가 아닙니다.' }; if (G.phase !== 'reg') return { ok: false, msg: '정규시즌에만 출전 약속을 걸 수 있습니다.' };
  if (G.promises.some(q => q.pid === p.id && q.st === 'open')) return { ok: false, msg: '이미 진행 중인 약속이 있습니다.' };
  const ss = p.ss || { g: 0, min: 0 };
  G.promises.push({ id: G.promises.length + 1, pid: p.id, who: pl.id, kind: 'minutes', mpg: t.mpg, games: t.games, from: G.S.day, until: G.S.day + t.games, g0: ss.g, min0: ss.min, st: 'open', conv: c.id, d: dateStr() });
  p.mpgTarget = t.mpg; assignRoles(me()); say(`[약속] ${p.name}에게 ${t.games}경기 평균 ${t.mpg}분 출전 약속`, 'hot'); return { ok: true, msg: '약속이 등록됐습니다. 로테이션에 반영됩니다.' };
}
function cmdExtend(c, p, pl) {
  const t = c.tent; if (!t || c.st !== 'tentative') return { ok: false, msg: '확정할 제안이 없습니다.' };
  if (p.team !== me()) return { ok: false, msg: '우리 팀 선수가 아닙니다.' }; if (p.ext) return { ok: false, msg: '이미 연장 계약이 있습니다.' };
  if (p.years > 1) return { ok: false, msg: '계약이 1년 이상 남아 아직 연장할 수 없습니다.' }; if (typeof trqOpen === 'function' && trqOpen(p)) return { ok: false, msg: '트레이드를 요청한 선수라 연장 협상에 응하지 않습니다.' };
  const xc = typeof extCap === 'function' ? extCap(p) : { yrs: 5, sal: P.MAXSAL * price(G.year + 1) }; if (t.sal > xc.sal + 1e-9 || t.yrs < 1 || t.yrs > xc.yrs) return { ok: false, msg: '규정 범위를 벗어난 조건입니다.' };
  { const te = typeof extTermsErr === 'function' ? extTermsErr(t.yrs, t.rs, t.op, t.kk) : null; if (te) return { ok: false, msg: te }; }
  p.ext = t.rs != null ? { sal: t.sal, years: t.yrs, rs: t.rs, opt: t.op || '', kk: t.kk || 0 } : { sal: t.sal, years: t.yrs }; p.flag = p.flag.filter(f => f !== 'ext_later'); if (typeof extMark === 'function') extMark(p);
  if (c.flags.roleOk && G.phase === 'reg' && 82 - G.S.day >= 15 && !G.promises.some(q => q.pid === p.id && q.st === 'open')) {
    const ss = p.ss || { g: 0, min: 0 }; G.promises.push({ id: G.promises.length + 1, pid: p.id, who: pl.id, kind: 'minutes', mpg: 28, games: 15, from: G.S.day, until: G.S.day + 15, g0: ss.g, min0: ss.min, st: 'open', conv: c.id, d: dateStr() }); p.mpgTarget = 28; assignRoles(me()); }
  const ds = typeof extDesc === 'function' && t.rs != null ? extDesc(t) : `${fmt(t.sal)}×${t.yrs}년`;
  say(`연장 합의: ${p.name} (${ds}, 내년부터)`, 'trade'); remember(pl.id, 'extended', `연장 계약 합의(${ds})`); return { ok: true, msg: `연장 합의 ${ds}` };
}
function closeConv(c, result, summary) {
  if (c.st === 'closed') return; c.st = 'closed'; c.result = result; c.summary = summary; c.d1 = dateStr();
  const p = findPlayer(c.pid); if (p) p.mood = clamp((p.mood || 60) + c.dm, 0, 100);
  const pl = G.people[c.pl]; if (pl) { pl.trust += c.dm > 0 ? .3 : c.dm < -5 ? -.3 : 0; }
  const m = G.inbox.find(x => x.id === c.msg); if (m && m.st !== 'done') { m.st = 'done'; m.res = summary; }
  for (const r of G.inbox) if (r.type === 'deal_reply' && r.data && r.data.cid === c.id && r.st !== 'done') { r.st = 'done'; r.res = summary; }
  c.wait = null;
}
function convForMsg(m) { ensureTalk(); return G.convs.find(c => c.msg === m.id); }
function openTalk(m) {   // 소식함 메시지 → 대화 시작 또는 재개
  const old = convForMsg(m); if (old) return old;
  if (m.type === 'trade_prop') { const d = m.data; if (G.phase === 'reg' && G.flags.deadlinePassed) return null; if (d.give.concat(d.get).some(id => { const q = findPlayer(id); return !q || (q.team !== me() && q.team !== d.t); })) return null; return newTradeConv(d.t, d.give, d.get, m.id, true, d.gp || [], d.tp || []); }
  if (m.type === 'budget') { const r = typeof startBudgetTalk === 'function' ? startBudgetTalk(m) : null; return r && r.ok ? r.c : null; }
  if (m.type === 'deal_reply') { const c = G.convs.find(x => x.id === (m.data || {}).cid); if (c && m.st !== 'done') { m.st = 'done'; m.res = '협상 재개'; } return c || null; }
  const p = findPlayer(m.data.pid); if (!p || p.team !== me()) return null;
  return newConv(m.type === 'ext' ? 'ext' : 'meeting', p, m.id);
}

// ── 약속 이행 판정 (매 경기일) ──
function checkPromises() {
  ensureTalk(); if (G.phase !== 'reg') return;
  for (const q of G.promises) { if (q.st !== 'open') continue; const p = findPlayer(q.pid);
    if (!p || p.team !== me()) { q.st = 'void'; q.why = '선수 이적·방출'; if (p) p.mpgTarget = null; continue; }
    if (q.from == null) { if (typeof osPromStart === 'function') osPromStart(q, p); continue; }
    if (G.S.day < q.until) continue;
    const ss = p.ss || { g: 0, min: 0 }, g = ss.g - q.g0, avg = g ? (ss.min - q.min0) / g : 0; p.mpgTarget = null; assignRoles(me());
    const pl = G.people[q.who]; q.played = g; q.avg = +avg.toFixed(1);
    if (g < Math.max(3, q.games * .4)) { q.st = 'void'; q.why = `부상 등으로 ${g}경기만 출전 — 판정 보류`; addMsg({ from: p.name, title: `약속 기간 종료: ${p.name}`, body: `약속 기간 동안 ${g}경기만 뛰었습니다(부상 등). 이번 약속은 판정하지 않기로 했습니다.` }); continue; }
    if (avg >= q.mpg - 1.5) { q.st = 'kept'; p.mood = clamp(p.mood + 8, 0, 100); if (pl) pl.trust += .5; remember(q.who, 'promise_kept', `출전 약속 이행(평균 ${avg.toFixed(1)}분)`);
      addMsg({ from: p.name, title: `${p.name}: 약속을 지켜 주셨네요`, body: `${g}경기 평균 ${avg.toFixed(1)}분. 약속하신 ${q.mpg}분을 지켜 주셔서 감사합니다.` }); }
    else { q.st = 'broken'; p.mood = clamp(p.mood - 15, 0, 100); if (pl) { pl.trust -= 1; pl.tension += 1; } remember(q.who, 'promise_broken', `출전 약속 불이행(약속 ${q.mpg}분, 실제 ${avg.toFixed(1)}분)`);
      addMsg({ from: p.name, title: `${p.name}: 약속과 다릅니다`, body: `${g}경기 평균 ${avg.toFixed(1)}분이었습니다. 약속하신 ${q.mpg}분과는 거리가 있네요. 이 일은 기억하겠습니다.` }); say(`${p.name}, 출전 약속 불이행에 불만`, 'hot'); }
  }
}
function expireConvs() { ensureTalk(); for (const c of G.convs) { if (c.st === 'closed') continue; const m = G.inbox.find(x => x.id === c.msg); if (m && m.st === 'done') closeConv(c, 'expired', '기한이 지나 대화가 끝남'); } }
if (typeof module !== 'undefined') module.exports = { hrand, parseIntent };
