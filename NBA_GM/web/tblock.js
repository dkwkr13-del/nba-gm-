'use strict';
/* 트레이드 블록 (2026-12-19, 사용자 요청: "나 포함 각 팀 트레이드 블록 등록하면 기사로 트레이드 알아본다 이런 식으로 찌라시 나오게 하고,
   각 팀 자기 팀 밸류랑 자산 비교해 보고 필요하면 협상식으로 제의하게").
   ─ 우리 팀: 선수를 블록에 올리면 1~3일 뒤 기자 보도("○○, X 트레이드 알아보는 중"). 관심 구단은 실제 패키지(market.js buildBid — AI 시장과 같은 평가)로
     소식함 [트레이드 제안]을 보낸다. 제안은 대화로 협상하거나 그대로 받거나 거절한다(종전 trade_prop 흐름 그대로).
     실제: 공개적으로 시장에 내놓은 쓸 만한 선수에겐 며칠 안에 여러 구단이 연락하고, 1~3주 안에 구체적 제안이 온다(설계 추정 빈도).
   ─ AI 구단: 일주일에 한 번 자기 블록을 정한다 — 판매 후보(sellCands: 팀 방향·나이), 트레이드 요청 선수, 덜어 내고 싶은 큰 계약 1명. 최대 3명.
     새로 올린 선수는 절반 남짓만 보도·소문으로 알려진다(기자 정확도에 따라 '기자 취재'/'업계 소문'). 화면은 알려진 것만 보여준다.
   ─ AI 판매 제안: 블록에 올린 선수를 우리가 살 만하면(우리 자산으로 실제 패키지가 맞으면) 그 구단이 먼저 제안한다.
   ─ 블록 상태는 판단을 바꾸지 않는다: AI 거래는 원래 평가(aiTradeEval)로만 체결된다. 주 난수열(RNG.s) 미사용(hrand). market.js·rumor.js 다음에 로드. */

const TB_MAX_USER = 5, TB_MAX_AI = 3, TB_CAP = 4;
function tbList() { if (!G.tblk) G.tblk = []; return G.tblk; }
const tbNow = () => (typeof dOrd === 'function' ? dOrd() : 0);
const tbOpen = () => ['off', 'pre', 'reg'].includes(G.phase) && !(G.phase === 'reg' && G.flags && G.flags.deadlinePassed);
function tbOf(t) { return tbList().filter(x => x.t === t); }
function tbHas(pid) { return tbList().some(x => x.pid === +pid); }
function tbClean() { if (!G.tblk) return; G.tblk = G.tblk.filter(x => { const p = findPlayer(x.pid); return p && p.team === x.t && !(typeof isRight === 'function' && isRight(p)); }); }
const tbDesc = p => `${p.name} (${p.age}세, 추정 OVR ${ovrShow(p)}, ${fmt(p.sal)}×${p.years}년)`;
const tbRep = (...k) => { const rep = rmPickRep(...k); return { rep, src: ['S', 'A', 'B'].includes(rep.tier) ? 'press' : 'street' }; };

/* 우리 블록 등록·해제 */
function tbToggle(pid) {
  const p = findPlayer(+pid), u = me(); if (!p || p.team !== u) return { ok: false, msg: '우리 팀 선수만 블록에 올릴 수 있습니다.' };
  const L = tbList(), i = L.findIndex(x => x.pid === p.id);
  if (i >= 0) { L.splice(i, 1); say(`트레이드 블록 해제: ${p.name}`, 'info'); return { ok: true, msg: `${p.name}을(를) 트레이드 블록에서 내렸습니다. 이미 받은 제안은 그대로 유효합니다.` }; }
  if (tbOf(u).length >= TB_MAX_USER) return { ok: false, msg: `블록에는 한 번에 ${TB_MAX_USER}명까지 올릴 수 있습니다.` };
  if (p.tw || p.td) return { ok: false, msg: `${p.name}은(는) ${p.tw ? '투웨이' : '10일'} 계약이라 블록에 올릴 수 없습니다.` };
  if (typeof tradeBlockWhy === 'function' && tradeBlockWhy(p)) return { ok: false, msg: tradeBlockWhy(p) };
  const now = tbNow(); L.push({ t: u, pid: p.id, d: now, y: G.year, src: 'user', news: 0, nq: 0, last: now, cold: 0 });
  if (typeof remember === 'function') remember('PL' + p.id, 'on_block', '구단이 트레이드 블록에 올림');
  p.mood = clamp((p.mood == null ? 60 : p.mood) - (typeof chTraits === 'function' && chTraits(p).loyalty > .6 ? 6 : 3), 0, 100);   /* 블록에 올랐다는 걸 선수도 안다 */
  say(`트레이드 블록 등록: ${p.name}`, 'info');
  return { ok: true, msg: `${p.name}을(를) 트레이드 블록에 올렸습니다. 며칠 안에 보도가 나오고, 관심 있는 구단이 제안을 보냅니다.` };
}

/* 우리 블록 선수에게 온 실제 제안(소식함) */
function tbPropose(bid, X, lead) {
  const t = bid.b, gets = bid.outs, ks = bid.ks;
  addMsg({ from: `${teamName(t)} 단장`, type: 'trade_prop', title: `트레이드 제안: ${X.name} 영입 문의`, body: `${lead}\n우리가 보낼 선수: ${tbDesc(X)}\n우리가 받을 것: ${gets.map(tbDesc).concat(ks.map(k => pickName(k))).join(', ') || '없음'}\n\n제안은 ${G.phase === 'reg' ? '5경기' : '당분간'} 유효합니다. 대화로 조건을 다시 맞출 수도 있습니다.`,
    opts: [{ k: 'talk', l: '협상하기 (대화)' }, { k: 'yes', l: '그대로 수락' }, { k: 'no', l: '거절' }], def: 'no', due: G.phase === 'reg' ? G.S.day + 5 : null, data: { give: [X.id], t, get: gets.map(p => p.id), gp: [], tp: ks.map(k => k.id), tb: 1 } });
}
const tbPending = pid => G.inbox.some(m => m.type === 'trade_prop' && m.st !== 'done' && m.data && ((m.data.give || []).includes(pid) || (m.data.get || []).includes(pid)));

function tbUserTick(now) {
  const u = me();
  for (const x of tbOf(u)) { const p = findPlayer(x.pid); if (!p) continue;
    if (!x.news && now - x.d >= 1 + Math.floor(hrand('tbn', p.id, x.d) * 3)) { x.news = 1; const { rep, src } = tbRep('tbu', p.id, x.d);
      const txt = `${rep.name}: ${teamName(u)}, ${p.name} 트레이드 가능성을 알아보는 중 — 여러 구단에 문의를 받고 있다는 소식.`;
      if (typeof rmAdd === 'function') rmAdd({ kind: 'block', src, rep: rep.id, pid: p.id, s: u, b: null, str: '약', until: rmDay() + 21, txt, hid: { right: true, srcN: 2 } }); say(txt, 'news'); }
    if (!tbOpen() || !x.news || x.nq >= TB_CAP || now - x.last < 3 || tbPending(p.id)) continue;
    const pr = (p.est >= 80 ? .22 : p.est >= 74 ? .13 : .07) / (1 + .6 * x.nq);
    if (hrand('tbq', p.id, now) >= pr) continue;
    const buyers = [...Array(30).keys()].filter(b => b !== u && !(p.age >= 28 && (typeof plRebuilding === 'function' ? plRebuilding(b) : teamMode(b) === 'rebuild')));
    const best = buyers.map(b => buildBid(b, u, p, { toUser: true, shop: true })).filter(Boolean).sort((a, b) => b.bGain - a.bGain)[0];
    x.last = now;
    if (!best) { if (!x.cold && now - x.d >= 14) { x.cold = 1; const { rep, src } = tbRep('tbc', p.id, now); const txt = `${rep.name}: ${p.name}을(를) 두고 문의는 있었지만 구체적인 제안까지 간 구단은 아직 없다는 전언.`; if (typeof rmAdd === 'function') rmAdd({ kind: 'block', src, rep: rep.id, pid: p.id, s: u, b: null, str: '약', until: rmDay() + 14, txt, hid: { right: true, srcN: 1 } }); say(txt, 'news'); } continue; }
    x.nq++; tbPropose(best, p, `트레이드 블록에 오른 ${p.name}에 대해 ${teamName(best.b)}이(가) 제안합니다.`);
  }
}

/* AI 구단 블록: 일주일에 한 번(구단마다 요일이 다르다) */
function tbAiPick(t) {
  const k = price(G.year), out = [];
  for (const p of (typeof sellCands === 'function' ? sellCands(t) : [])) out.push(p);
  for (const q of (G.treqs || [])) if (q.st === 'open' && q.t === t) { const p = findPlayer(q.pid); if (p && p.team === t && !out.includes(p)) out.unshift(p); }
  const dump = G.teams[t].filter(p => !out.includes(p) && !p.tw && !p.td && p.sal >= 8 * k && p.years >= 2 && !isCore(t, p) && aiVal(t, p) <= -3).sort((a, b) => aiVal(t, a) - aiVal(t, b))[0]; if (dump) out.push(dump);
  return out.filter(p => !(typeof tradeBlockFA === 'function' && tradeBlockFA(p)) && !p.tw && !p.td).slice(0, TB_MAX_AI);
}
function tbAiTick(now) {
  if (!tbOpen()) return;
  for (let t = 0; t < 30; t++) { if (t === G.user || (now + t) % 7) continue;
    const want = tbAiPick(t), L = tbList();
    for (const x of tbOf(t)) if (!want.some(p => p.id === x.pid)) L.splice(L.indexOf(x), 1);
    for (const p of want) { if (tbHas(p.id)) continue; const x = { t, pid: p.id, d: now, y: G.year, src: 'ai', news: 0, nq: 0, last: now, cold: 0 }; L.push(x);
      if (hrand('tban', p.id, G.year, t) < .55 && p.est >= 70) { x.news = 1; const { rep, src } = tbRep('tba', p.id, now);
        const txt = `${rep.name}: ${teamName(t)}, ${p.name}을(를) 트레이드 블록에 올리고 문의를 받는 중${src === 'street' ? '이라는 말이 돈다' : ''}.`;
        if (typeof rmAdd === 'function') rmAdd({ kind: 'block', src, rep: rep.id, pid: p.id, s: t, b: null, str: '약', until: rmDay() + 21, txt, hid: { right: true, srcN: src === 'press' ? 2 : 1 } });
        if (p.est >= 76) say(txt, 'news'); } }
  }
}
/* AI 판매 제안: 블록 선수를 우리 자산으로 실제 패키지가 맞으면 먼저 연락(블록 선수당 한 시즌 한 번) */
function tbAiPitch(now) {
  if (!tbOpen() || G.user == null) return; const u = me();
  for (const x of tbList()) { if (x.src !== 'ai' || x.pitch === G.year || (now + x.t) % 7 !== 3) continue; const X = findPlayer(x.pid); if (!X || X.team !== x.t || X.est < 72 || tbPending(X.id)) continue;
    if (hrand('tbp', X.id, G.year, now) >= .2) continue;
    const bid = buildBid(u, x.t, X, { shop: true });   /* 블록에 올린 쪽(AI)이 팔려는 입장이라 요구를 조금 낮춘다 */ x.pitch = G.year; if (!bid || !bid.outs.length && !bid.ks.length) continue;
    addMsg({ from: `${teamName(x.t)} 단장`, type: 'trade_prop', title: `트레이드 제안: ${X.name} 영입 제의`, body: `${teamName(x.t)}이(가) 트레이드 블록에 올린 ${X.name}을(를) 넘길 수 있다고 연락해 왔습니다.\n우리가 받을 선수: ${tbDesc(X)}\n우리가 보낼 것: ${bid.outs.map(tbDesc).concat(bid.ks.map(k => pickName(k))).join(', ') || '없음'}\n\n제안은 ${G.phase === 'reg' ? '5경기' : '당분간'} 유효합니다. 대화로 조건을 다시 맞출 수도 있습니다.`,
      opts: [{ k: 'talk', l: '협상하기 (대화)' }, { k: 'yes', l: '그대로 수락' }, { k: 'no', l: '거절' }], def: 'no', due: G.phase === 'reg' ? G.S.day + 5 : null, data: { give: bid.outs.map(p => p.id), t: x.t, get: [X.id], gp: bid.ks.map(k => k.id), tp: [], tb: 1 } });
    return;   /* 하루 한 건 */
  }
}
function tbTick() { if (!G || G.phase === 'po' || G.phase === 'draft') return; const now = tbNow(); tbClean(); if (G.user != null) tbUserTick(now); tbAiTick(now); tbAiPitch(now); }

/* 화면: 트레이드 화면 카드 — 우리 블록(상태)·리그에 알려진 블록(보도/소문 구분) */
function tbCard() {
  tbClean(); const u = me(), mine = tbOf(u), known = tbList().filter(x => x.src === 'ai' && x.news);
  const R = typeof ensureRumor === 'function' ? ensureRumor() : [], srcOf = x => { const r = R.filter(z => z.kind === 'block' && z.pid === x.pid).pop(); return r ? (r.src === 'press' ? '기자 보도' : '업계 소문') : '소문'; };
  const row = x => { const p = findPlayer(x.pid); return p ? `<div class="small clk lnk-row" data-a="player" data-v="${p.id}"><b>${esc(p.name)}</b> · ${ABBR[x.t]} · ${posKo(p)} ${p.age}세 · 추정 OVR ${ovrShow(p)} · ${fmt(p.sal)}×${p.years}년 <span class="dim">(${srcOf(x)})</span></div>` : ''; };
  return `<div class="card mb-12"><h3>트레이드 블록 <span class="r small muted">우리 ${mine.length}명 · 알려진 다른 구단 ${known.length}명</span></h3>
    <div class="small"><b>우리 팀</b> ${mine.length ? mine.map(x => { const p = findPlayer(x.pid); return p ? `<span class="pill clk lnk-row" data-a="player" data-v="${p.id}">${esc(p.name)} · ${x.news ? `문의 ${x.nq}건` : '보도 전'}</span>` : ''; }).join(' ') : '<span class="dim">올린 선수 없음 — 선수 카드에서 올릴 수 있습니다.</span>'}</div>
    <div class="mt-6">${known.length ? known.slice(-12).reverse().map(row).join('') : '<div class="small muted">알려진 다른 구단 블록 선수가 없습니다.</div>'}</div>${tbOpen() ? '' : '<div class="small dim mt-6">지금은 트레이드할 수 없는 기간이라 블록 문의가 멈춰 있습니다.</div>'}</div>`;
}
