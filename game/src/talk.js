// Conversations (v0.77): a phone call with the other GM after a rejected trade, and a sit-down with a player's agent before
// an extension or a free-agent offer. Each talk is a short chat: the other side opens, we pick up to three lines, and each
// line has a visible, rule-based effect. Trade lines can move that one trade's acceptance margin (and the GM relationship);
// agent lines move how that one player values OUR offers this season (and the agency relationship). Nothing is rolled from
// the RNG: credibility is read from the real state (rosters, ratings, other clubs' valuations, personality) and the few
// "does he buy it" moments use stable hashes. All thresholds are design values (설계값).
(function (G) {
  'use strict';
  const { clamp, ledger } = G.util;
  const hh = (...k) => G.hash01('talk', ...k);
  const pick = (arr, ...k) => arr[Math.floor(hh(...k) * arr.length)];
  const box = w => (w.talks = w.talks || []);
  const MAX_MOVES = 3;
  // design values
  const T = { finalGap: 0.015, finalBase: 0.45, rivalAdj: 0.01, rivalShare: 1.0, favorRel: 1.5, favorAdj: 0.012, adjCap: 0.02 };
  const A = { fit: 0.012, weak: 0.004, miss: -0.005, loyal: 0.015, loyalMin: 65, anchor: 0.008, anchorBad: -0.01, lo: -0.02, hi: 0.03 };

  const team = (w, t) => w.teams[t] || {};
  function gmName(w, tid) { const g = G.GMNet && G.GMNet.gm(w, tid); return g ? g.name : `${team(w, tid).abbr} 단장`; }
  function add(s, who, text, extra) { s.lines.push({ who, text, ...(extra || {}) }); }
  function open(w, s) { s.id = `TK${w.season}-${box(w).length + 1}-${w.day}`; s.season = w.season; s.day = w.day; s.phase = w.phase; s.lines = []; s.used = []; s.status = 'open'; box(w).push(s); if (box(w).length > 40) box(w).splice(0, box(w).length - 40); return s; }
  function get(w, id) { return box(w).find(s => s.id === id); }
  function close(w, s, outcome) { s.status = 'closed'; s.outcome = outcome || s.outcome || 'ended'; ledger(w, 'talk', { id: s.id, kind: s.kind, outcome: s.outcome, used: s.used }); if (w.decisions) w.decisions.push({ season: w.season, day: w.day, kind: 'talk', text: `${s.title} — ${s.used.map(k => (s.labels || {})[k] || k).join(' → ') || '대화 없음'} (${OUT_KO[s.outcome] || s.outcome})` }); }
  const OUT_KO = { agreed: '합의', ended: '종료', walked: '결렬', counter: '요구안 검토', noted: '반영' };

  // ================= trade call =================
  function rejecter(w, t) { return t.teams.find(x => x !== w.userTid && t.responses[x] === 'reject'); }
  function decide(w, t) { const out = {}; for (const x of t.teams) if (x !== w.userTid) out[x] = G.Trade.aiDecision(w, t, x); return out; }
  function tradeCall(w, tradeId) {
    const t = w.trades[tradeId];
    if (!t || t.initiator !== w.userTid) return { ok: false, error: '우리 쪽이 제안한 트레이드가 아닙니다.' };
    if (t.status !== 'rejected') return { ok: false, error: '거절된 제안에만 전화할 수 있습니다.' };
    if (box(w).some(s => s.kind === 'trade' && s.trade === t.id)) return { ok: false, error: '이 제안으로는 이미 통화했습니다.' };
    const tid = rejecter(w, t); if (!tid) return { ok: false, error: '거절한 구단이 없습니다.' };
    const d = G.Trade.aiDecision(w, t, tid), name = gmName(w, tid), st = G.GMNet ? G.GMNet.style(w, tid) : { tone: '' };
    const s = open(w, { kind: 'trade', trade: t.id, tid, title: `${team(w, tid).abbr} ${name} 단장과 통화`, who: name, labels: TRADE_KO });
    const rel = G.GMNet ? G.GMNet.rel(w, tid) : 0;
    add(s, 'them', rel >= 1.5 ? pick(['"오, 반갑습니다. 제안은 봤어요."', '"전화 기다렸습니다. 얘기해 보죠."'], s.id, 'o') : rel <= -1.5 ? pick(['"…용건만 하시죠."', '"바쁜데, 짧게 합시다."'], s.id, 'o') : pick(['"네, 제안서 받았습니다."', '"검토는 했습니다. 무슨 일로?"'], s.id, 'o'));
    add(s, 'them', !isFinite(d.gap) ? '"오늘은 더 협상하지 않겠습니다. 제안이 너무 많았어요."' : d.gap < 0.03 ? '"솔직히 거의 다 왔습니다. 조금만 더 있으면 되는데."' : d.gap < 0.1 ? '"가치 차이가 좀 있습니다."' : d.gap < 0.25 ? '"이 정도로는 어렵습니다. 핵심 자산이 더 있어야 해요."' : '"이건 진지한 제안으로 보기 어렵네요."');
    add(s, 'sys', `${name} 단장 · ${st.tone || ''} 성향 · 관계 ${rel >= 0 ? '+' : ''}${rel.toFixed(1)}`);
    if (!isFinite(d.gap)) close(w, s, 'walked');
    return { ok: true, talk: s };
  }
  const TRADE_KO = { ask: '무엇이 더 필요합니까?', final: '이게 마지막 제안입니다', rival: '다른 구단도 관심이 있습니다', favor: '그동안의 관계를 봐서 부탁합니다', counter: '말씀하신 요구안대로 맞춰 보겠습니다', bye: '알겠습니다. 다음에 다시 얘기하죠' };
  const TRADE_HINT = { ask: '상대가 원하는 자산·고려사항을 듣는다 (효과 없음)', final: '차이가 아주 작고 상대가 받아 주면 합의. 아니면 결렬·관계 −0.3', rival: '다른 구단이 우리 선수를 이 구단 이상으로 원하면 상대가 양보. 근거 없으면 들킬 수 있음(관계 −0.4)', favor: `관계 +${T.favorRel} 이상이면 한 번 양보받고 관계 −1을 쓴다`, counter: '상대 요구안을 편집기로 불러온다', bye: '통화를 끝낸다' };
  function tradeOptions(w, s) {
    if (s.status !== 'open') return [];
    const t = w.trades[s.trade];
    return Object.keys(TRADE_KO).filter(k => !s.used.includes(k) && (k !== 'counter' || (t && t.counterId && w.trades[t.counterId]))).map(k => ({ key: k, label: TRADE_KO[k], hint: TRADE_HINT[k] }));
  }
  function bestOut(w, t) {
    return (t.assets[w.userTid].players || []).map(id => w.players[id]).filter(Boolean).sort((a, b) => G.Players.ovrOf(b.attrs) - G.Players.ovrOf(a.attrs))[0] || null;
  }
  function settle(w, s, t) {
    const ds = decide(w, t);
    if (Object.values(ds).every(d => d.accept)) {
      t.status = 'agreed'; t.expires = { season: w.season, day: w.day + 2 }; G.Trade.reserve(w, t, true);
      for (const x in ds) t.responses[x] = 'accept';
      t.history.push({ day: w.day, actor: s.tid, action: 'verbal-agreement', note: '단장 통화로 합의' });
      add(s, 'them', pick(['"좋습니다. 이 조건으로 하죠."', '"…알겠습니다. 합의합시다."', '"그렇게 하죠. 서류 보내세요."'], s.id, 'ok'));
      add(s, 'sys', '구두 합의 — 이틀 안에 트레이드 화면에서 확정하세요.');
      close(w, s, 'agreed'); return true;
    }
    return false;
  }
  function sayTrade(w, s, key) {
    const t = w.trades[s.trade], tid = s.tid, name = s.who;
    add(s, 'me', `"${TRADE_KO[key]}${key === 'ask' ? '' : '.'}"`);
    const d = G.Trade.aiDecision(w, t, tid), rel = G.GMNet ? G.GMNet.rel(w, tid) : 0;
    let eff = '';
    if (key === 'ask') {
      const c = t.counterId && w.trades[t.counterId];
      const extra = c ? Object.keys(c.dest).filter(id => !t.dest[id]) : [], drop = c ? Object.keys(t.dest).filter(id => !c.dest[id]) : [];
      add(s, 'them', extra.length ? `"${extra.map(id => G.Trade.assetName(w, id)).join(', ')}까지 오면 하겠습니다."` : drop.length ? `"${drop.map(id => G.Trade.assetName(w, id)).join(', ')}은(는) 빼 주세요. 우리가 받기 부담스럽습니다."` : `"${G.Trade.feedback(d.gap)}. 정확히 뭐가 더 필요하다고 짚기는 어렵네요."`);
      if (d.ev && d.ev.notes && d.ev.notes.length) add(s, 'them', `"그리고 ${d.ev.notes.slice(0, 2).join(', ')} 부분도 봅니다."`);
      eff = '정보';
    } else if (key === 'final') {
      const yes = d.gap <= T.finalGap && (t.talkAdj || 0) + d.gap + 1e-4 <= T.adjCap && hh(t.id, 'final') < T.finalBase + rel * 0.08;
      if (yes) { t.talkAdj = (t.talkAdj || 0) + d.gap + 1e-4; eff = '상대 양보 · 합의'; if (!settle(w, s, t)) { add(s, 'them', '"제 쪽은 됐는데 다른 구단이 아직이네요."'); eff = '상대 양보'; close(w, s, 'ended'); } }
      else { if (G.GMNet) G.GMNet.log(w, tid, 'talk', '최후통첩 결렬', -0.3); add(s, 'them', d.gap > T.finalGap ? '"마지막이라면… 여기까지네요. 차이가 너무 큽니다."' : '"저도 마지막이라고 말할 수 있습니다. 이번엔 안 되겠네요."'); eff = '결렬 · 관계 −0.3'; close(w, s, 'walked'); }
    } else if (key === 'rival') {
      const p = bestOut(w, t);
      const mine = p ? G.Value.playerValue(w, tid, p) : 0;
      const others = p ? Object.keys(w.teams).filter(x => x !== tid && x !== w.userTid && !t.teams.includes(x)).filter(x => G.Value.playerValue(w, x, p) >= T.rivalShare * mine && mine > 0) : [];
      if (others.length) {
        t.talkAdj = clamp((t.talkAdj || 0) + T.rivalAdj, 0, T.adjCap); eff = `상대 양보 +${T.rivalAdj}`;
        add(s, 'them', pick([`"${p.name} 얘기는 저도 들었습니다. ${team(w, others[0]).abbr} 쪽이죠? …조금 더 생각해 보죠."`, `"${p.name}을(를) 노리는 데가 있다는 건 압니다. 다시 계산해 보겠습니다."`], s.id, 'rv'));
        if (!settle(w, s, t)) add(s, 'them', '"그래도 아직은 부족합니다."');
      } else if (hh(t.id, 'bluff') < 0.6) {
        if (G.GMNet) G.GMNet.log(w, tid, 'talk', '근거 없는 경쟁 압박', -0.4);
        add(s, 'them', '"업계는 좁습니다. 그런 얘기는 못 들었는데요."'); eff = '허세 들킴 · 관계 −0.4';
      } else { add(s, 'them', '"그래요? 그럼 그쪽과 하시죠."'); eff = '효과 없음'; }
    } else if (key === 'favor') {
      if (rel >= T.favorRel) {
        t.talkAdj = clamp((t.talkAdj || 0) + T.favorAdj, 0, T.adjCap); if (G.GMNet) G.GMNet.log(w, tid, 'talk', '관계로 양보 부탁', -1);
        add(s, 'them', '"…당신이니까 이번 한 번입니다."'); eff = `상대 양보 +${T.favorAdj} · 관계 −1`;
        if (!settle(w, s, t)) add(s, 'them', '"그래도 이 조건은 어렵습니다. 미안합니다."');
      } else { add(s, 'them', rel <= -1 ? '"관계요? 우리가 그런 사이였던가요."' : '"부탁할 만큼 가까운 사이는 아니죠."'); eff = '효과 없음'; }
    } else if (key === 'counter') {
      add(s, 'them', '"좋습니다. 요구안 그대로면 바로 사인합니다."'); s.loadCounter = t.counterId; eff = '요구안 불러오기'; close(w, s, 'counter');
    } else { add(s, 'them', pick(['"그러시죠. 언제든 전화 주세요."', '"알겠습니다."'], s.id, 'bye')); close(w, s, 'ended'); }
    return eff;
  }

  // ================= agent talk =================
  const AGENT_KO = { want: '선수가 가장 원하는 게 뭡니까?', role: '핵심 역할을 맡기겠습니다', win: '우리는 우승에 도전하는 팀입니다', loyal: '이 팀에 남아 주길 바랍니다', anchor: '시장 평가가 생각보다 낮습니다', bye: '조건은 서면으로 보내겠습니다' };
  function agentMode(w, p) {
    if (!p) return null;
    if (p.status === 'fa' && (w.phase === 'freeagency' || w.phase === 'regular' || w.phase === 'preseason' || w.phase === 'draft')) return 'fa';
    if (p.tid === w.userTid && p.contract && p.contract.end === w.season && !p.extension && p.contract.type !== 'twoway') return 'ext';
    return null;
  }
  function agentCall(w, pid) {
    const p = w.players[pid], mode = agentMode(w, p);
    if (!mode) return { ok: false, error: '연장 대상(계약 마지막 해 소속 선수)이나 FA 선수만 에이전트와 면담할 수 있습니다.' };
    if (box(w).some(s => s.kind === 'agent' && s.pid === pid && s.season === w.season && s.mode === mode)) return { ok: false, error: '이번 시즌에는 이미 이 에이전트와 면담했습니다.' };
    const agency = G.FA.agencyName(p), season = mode === 'ext' ? w.season + 1 : G.FA.signingSeason(w);
    const ask = G.FA.asking(w, p, season), arel = G.FA.agencyRel(w, p, w.userTid);
    const s = open(w, { kind: 'agent', mode, pid, title: `${p.name} 에이전트(${agency}) 면담 — ${mode === 'ext' ? '연장' : 'FA'}`, who: `${agency} 에이전트`, labels: AGENT_KO });
    add(s, 'them', arel >= 1 ? '"늘 좋게 일해 왔죠. 편하게 얘기합시다."' : arel <= -1 ? '"지난번 일 이후로 조심스럽네요. 들어는 보겠습니다."' : '"시간 내 주셔서 감사합니다."');
    add(s, 'them', `"${p.name}의 ${mode === 'ext' ? '연장' : '다음 계약'}은 첫해 ${G.util.fmtM(Math.round(ask * 0.95 / 1e5) * 1e5)}~${G.util.fmtM(Math.round(ask * 1.1 / 1e5) * 1e5)} 선을 생각합니다. ${G.FA.desiredYears(p)}년 정도요."`);
    add(s, 'sys', `에이전시 관계 ${arel >= 0 ? '+' : ''}${arel.toFixed(1)} · 대화 효과는 이번 시즌 우리 제안에만 적용`);
    return { ok: true, talk: s };
  }
  const AGENT_HINT = { want: '선수가 가장 중시하는 것 1가지를 듣는다', role: '로스터상 주전급이고 선수가 역할을 중시하면 우리 제안 평가 상승. 근거 없으면 하락·관계 −0.3', win: '팀 전력이 우승권이고 선수가 우승을 중시하면 상승. 근거 없으면 하락', loyal: '충성심 높은 선수면 상승(우리 소속이거나 전 소속팀일 때만)', anchor: '돈이 1순위가 아니면 에이전트가 조금 물러섬. 1순위면 반발(관계 −0.4)', bye: '면담을 끝낸다' };
  function agentOptions(w, s) {
    if (s.status !== 'open') return [];
    const p = w.players[s.pid];
    return Object.keys(AGENT_KO).filter(k => !s.used.includes(k) && (k !== 'loyal' || (p && (p.tid === w.userTid || p.lastTid === w.userTid)))).map(k => ({ key: k, label: AGENT_KO[k], hint: AGENT_HINT[k] }));
  }
  function bump(w, p, d) {
    const a = p.talkAdj && p.talkAdj.season === w.season && p.talkAdj.tid === w.userTid ? p.talkAdj : (p.talkAdj = { season: w.season, tid: w.userTid, adj: 0 });
    a.adj = clamp(a.adj + d, A.lo, A.hi);
  }
  function sayAgent(w, s, key) {
    const p = w.players[s.pid], u = w.userTid, pr = G.FA.priorities(w, p), rank = k => pr.findIndex(x => x.k === k);
    add(s, 'me', `"${AGENT_KO[key]}${key === 'want' ? '' : '.'}"`);
    let eff = '';
    const pitch = (k, good, weak, bad) => {
      const cred = G.FA.pitchCredible(w, u, p, k), r = rank(k);
      if (!cred) { bump(w, p, A.miss); G.FA.bumpAgency(w, p, u, -0.3); add(s, 'them', bad); return '근거 부족 · 평가 −0.005 · 에이전시 −0.3'; }
      if (r <= 1) { bump(w, p, A.fit); add(s, 'them', good); return `공감 · 평가 +${A.fit}`; }
      bump(w, p, A.weak); add(s, 'them', weak); return `미지근 · 평가 +${A.weak}`;
    };
    if (key === 'want') {
      const top = pr[0].k; s.revealed = top;
      add(s, 'them', { money: '"솔직히 말하면 숫자입니다."', win: '"반지요. 이기는 팀에서 뛰고 싶어 합니다."', role: '"공을 많이 만지는 역할입니다. 벤치는 원하지 않아요."', market: '"가족이 살기 좋은 도시를 중요하게 봅니다."', home: '"익숙한 곳을 좋아합니다. 정든 팀이요."' }[top]);
      eff = `1순위: ${G.FA.PITCH[top]}`;
    } else if (key === 'role') eff = pitch('role', '"그 말 기억하겠습니다. 선수가 좋아할 겁니다."', '"역할도 좋지만 그게 전부는 아니에요."', '"명단을 보면 그 말은 믿기 어렵습니다."');
    else if (key === 'win') eff = pitch('win', '"그게 선수가 듣고 싶던 말입니다."', '"우승이요? 좋죠. 하지만 우선순위는 따로 있습니다."', '"지금 전력으로요? 글쎄요."');
    else if (key === 'loyal') {
      if (p.personality.loyalty >= A.loyalMin) { bump(w, p, A.loyal); add(s, 'them', '"선수도 이 팀에 정이 많습니다. 긍정적으로 전하겠습니다."'); eff = `공감 · 평가 +${A.loyal}`; }
      else { add(s, 'them', '"충성심은 숫자로 보여 주시죠."'); eff = '효과 없음'; }
    } else if (key === 'anchor') {
      if (pr[0].k === 'money') { bump(w, p, A.anchorBad); G.FA.bumpAgency(w, p, u, -0.4); add(s, 'them', '"그럼 다른 팀과 얘기하겠습니다. 시장이 말해 줄 겁니다."'); eff = '반발 · 평가 −0.01 · 에이전시 −0.4'; }
      else { bump(w, p, A.anchor); add(s, 'them', '"…돈만 보는 선수는 아닙니다. 조건 전체를 보겠습니다."'); eff = `양보 · 평가 +${A.anchor}`; }
    } else { add(s, 'them', '"검토해서 연락드리죠."'); close(w, s, (p.talkAdj && p.talkAdj.season === w.season && p.talkAdj.tid === u && p.talkAdj.adj) ? 'noted' : 'ended'); }
    return eff;
  }

  // ================= incoming offer call (v0.78): the other GM called us =================
  const OFFER_KO = { why: '왜 이 선수를 원합니까?', more: '조금 더 얹어 주시죠', rival: '다른 구단도 이 선수를 원합니다', time: '시간을 좀 더 주세요', bye: '검토해 보고 답하겠습니다' };
  const OFFER_HINT = { why: '상대 전략·가장 원하는 선수·얼마나 절실한지 듣는다', more: '상대 기준으로 아직 남는 장사면 가장 싼 자산 하나를 더 받는다(1회)', rival: '다른 구단이 그 선수를 이 구단 이상으로 보면 상대가 더 낼 여지가 생김(+0.01). 근거 없으면 50% 들킴(관계 −0.4, 만료 단축)', time: '느긋한 단장이거나 관계가 괜찮으면 만료 +2일, 아니면 "오늘 안에"', bye: '통화를 끝낸다' };
  const O = { rivalAdj: 0.01, more: 25, extend: 2 }; // design values
  function offerCall(w, tradeId) {
    const t = w.trades[tradeId], u = w.userTid;
    if (!t || t.initiator === u || t.status !== 'awaiting-user') return { ok: false, error: '답을 기다리는 상대 제안에만 통화할 수 있습니다.' };
    if (box(w).some(s => s.kind === 'offer' && s.trade === t.id)) return { ok: false, error: '이 제안으로는 이미 통화했습니다.' };
    const tid = t.initiator, name = gmName(w, tid), rel = G.GMNet ? G.GMNet.rel(w, tid) : 0, st = G.GMNet ? G.GMNet.style(w, tid) : { tone: '' };
    const s = open(w, { kind: 'offer', trade: t.id, tid, title: `${team(w, tid).abbr} ${name} 단장의 전화`, who: name, labels: OFFER_KO });
    const want = Object.keys(t.dest).filter(id => t.dest[id] === tid && id.startsWith('P')).map(id => w.players[id]).filter(Boolean);
    add(s, 'them', rel >= 1.5 ? '"제안서 보셨죠? 우리 사이니까 좋은 조건으로 맞췄습니다."' : rel <= -1.5 ? '"제안 보냈습니다. 길게 얘기할 생각은 없어요."' : pick(['"제안서 보셨죠? 진지하게 준비했습니다."', '"보낸 제안 때문에 전화드렸습니다."'], s.id, 'o'));
    if (want.length) add(s, 'them', `"${want.map(p => p.name).join(', ')}이(가) 우리 팀에 잘 맞을 것 같아서요."`);
    add(s, 'sys', `${name} 단장 · ${st.tone || ''} 성향 · 관계 ${rel >= 0 ? '+' : ''}${rel.toFixed(1)} · 만료 ${G.Season.dateOf(w, t.expires.day)}`);
    return { ok: true, talk: s };
  }
  function offerOptions(w, s) { if (s.status !== 'open') return []; return Object.keys(OFFER_KO).filter(k => !s.used.includes(k)).map(k => ({ key: k, label: OFFER_KO[k], hint: OFFER_HINT[k] })); }
  // the cheapest asset (by the buyer's own valuation) they could add and still take the deal; tried on the live trade, rolled back if not
  function sweeten(w, t, tid) {
    const T2 = G.Trade, cands = [];
    for (const id of w.teamRoster[tid] || []) { const p = w.players[id]; if (p && !t.dest[id] && !p.reservedBy && p.contract && p.contract.type !== 'twoway') cands.push({ id, kind: 'player', v: G.Value.playerValue(w, tid, p) }); }
    for (const k of Object.values(w.picks)) if (k.owner === tid && !k.used && !t.dest[k.id] && !k.reservedBy && (!G.CBA.pickTradable || G.CBA.pickTradable(w, k))) cands.push({ id: k.id, kind: 'pick', v: G.Value.pickValue(w, tid, k) });
    cands.sort((a, b) => a.v - b.v);
    const was = t.status; T2.reserve(w, t, false); t.status = 'draft';
    let got = null;
    for (const c of cands.filter(c => c.v > 0.004).slice(0, O.more)) {
      T2.addAsset(w, t, tid, c.kind, c.id, w.userTid);
      if (G.CBA.validateTrade(w, t).ok && T2.aiDecision(w, t, tid).accept) { got = c; break; }
      T2.removeAsset(w, t, tid, c.kind, c.id);
    }
    t.status = was; T2.reserve(w, t, true);
    if (got) t.history.push({ day: w.day, actor: tid, action: 'sweeten', note: `통화로 추가: ${T2.assetName(w, got.id)}` });
    return got;
  }
  function sayOffer(w, s, key) {
    const t = w.trades[s.trade], tid = s.tid, rel = G.GMNet ? G.GMNet.rel(w, tid) : 0, u = w.userTid;
    add(s, 'me', `"${OFFER_KO[key]}${key === 'why' ? '' : '.'}"`);
    const want = Object.keys(t.dest).filter(id => t.dest[id] === tid && id.startsWith('P')).map(id => w.players[id]).filter(Boolean).sort((a, b) => G.Value.playerValue(w, tid, b) - G.Value.playerValue(w, tid, a));
    if (key === 'why') {
      const d = G.Trade.aiDecision(w, t, tid), strat = team(w, tid).strategy;
      add(s, 'them', `"${strat === 'contend' ? '올해 우승을 노립니다. 지금 당장 뛸 선수가 필요해요.' : strat === 'rebuild' ? '우리는 몇 년 뒤를 봅니다.' : '전력을 조금 끌어올리고 싶습니다.'}${want[0] ? ` 특히 ${want[0].name}이(가) 핵심입니다.` : ''}"`);
      add(s, 'them', d.ev.delta - d.margin > 0.05 ? '"솔직히… 꼭 하고 싶은 거래입니다."' : d.ev.delta - d.margin > 0.015 ? '"좋은 거래라고 봅니다."' : '"우리도 빠듯하게 맞춘 겁니다."');
      s.keen = +(d.ev.delta - d.margin).toFixed(3);
      return '정보';
    }
    if (key === 'more') {
      const got = sweeten(w, t, tid);
      if (got) { add(s, 'them', `"…좋습니다. ${G.Trade.assetName(w, got.id)}까지 넣죠."`); return `추가: ${G.Trade.assetName(w, got.id)}`; }
      add(s, 'them', '"이게 최선입니다. 더는 어렵습니다."'); return '추가 없음';
    }
    if (key === 'rival') {
      const p = want[0], mine = p ? G.Value.playerValue(w, tid, p) : 0;
      const others = p ? Object.keys(w.teams).filter(x => x !== tid && x !== u && !t.teams.includes(x) && mine > 0 && G.Value.playerValue(w, x, p) >= mine) : [];
      if (others.length) { t.talkAdj = clamp((t.talkAdj || 0) + O.rivalAdj, 0, T.adjCap); add(s, 'them', `"${team(w, others[0]).abbr}도 움직인다는 얘기는 들었습니다. …더 생각해 보죠."`); return `상대 여지 +${O.rivalAdj}`; }
      if (hh(t.id, 'obluff') < 0.5) { if (G.GMNet) G.GMNet.log(w, tid, 'talk', '근거 없는 경쟁 압박', -0.4); t.expires = { season: w.season, day: Math.min(t.expires.day, w.day + 1) }; add(s, 'them', '"그런 얘기는 못 들었는데요. 내일까지 답 주세요."'); return '허세 들킴 · 관계 −0.4 · 만료 단축'; }
      add(s, 'them', '"그래요? 그럼 서두르셔야겠네요."'); return '효과 없음';
    }
    if (key === 'time') {
      const st = G.GMNet ? G.GMNet.style(w, tid) : { risk: 0.5 };
      if (rel >= 0 || st.risk <= 0.55) { t.expires = { season: w.season, day: t.expires.day + O.extend }; add(s, 'them', `"그러시죠. ${G.Season.dateOf(w, t.expires.day)}까지 기다리겠습니다."`); return `만료 +${O.extend}일`; }
      t.expires = { season: w.season, day: Math.min(t.expires.day, w.day + 1) }; add(s, 'them', '"다른 데도 알아보고 있습니다. 내일까지 답 주세요."'); return '만료 단축';
    }
    add(s, 'them', '"좋은 답 기다리겠습니다."'); close(w, s, 'ended'); return '';
  }

  // ================= player meeting (v0.78): a scene becomes a sit-down before the decision =================
  const PLAYER_KO = { listen: '무엇이 가장 불만인가?', coach: '감독과 함께 이야기하자', honest: '팀 사정을 솔직히 말하겠다', leader: '팀 리더와도 이야기해 보자', tough: '프로답게 행동해 주길 바란다' };
  const PM = { heard: 1, coachGood: 3, coachBad: -2, honest: 3, honestBad: -2, leader: 4, tough: 2, toughBad: -5, moves: 2 }; // design values (mood.promise points)
  const MOOD_KO = { role: '출전 시간·역할', win: '팀 성적', contract: '연봉', promise: '지켜지지 않은 약속' };
  function teamLeader(w, p) { return (w.teamRoster[p.tid] || []).map(id => w.players[id]).filter(x => x && x.id !== p.id && x.age >= 27 && x.personality.leadership >= 70).sort((a, b) => b.personality.leadership - a.personality.leadership)[0] || null; }
  function playerTalk(w, sceneId) {
    const sc = (w.scenes || []).find(x => x.id === sceneId);
    if (!sc || sc.status !== 'open' || !['role-talk', 'trade-request'].includes(sc.kind)) return { ok: false, error: '면담할 수 있는 장면이 아닙니다.' };
    if (box(w).some(s => s.kind === 'player' && s.scene === sc.id)) return { ok: false, error: '이미 면담했습니다.' };
    const p = w.players[sc.pid]; if (!p || p.tid !== w.userTid) return { ok: false, error: '선수가 팀에 없습니다.' };
    const s = open(w, { kind: 'player', scene: sc.id, pid: p.id, title: `${p.name} 면담`, who: p.name, labels: PLAYER_KO, moodStart: p.mood ? +(p.mood.promise || 0).toFixed(1) : 0 });
    const pe = p.personality;
    add(s, 'them', sc.kind === 'trade-request' ? (pe.ego >= 70 ? '"에이전트한테 들으셨죠. 마음은 정했습니다."' : '"이런 얘기 하기 쉽지 않았습니다. 그래도 솔직해야 할 것 같아서요."') : (pe.ego >= 70 ? '"제가 왜 벤치에 있는지 납득이 안 됩니다."' : '"시간 내 주셔서 감사합니다. 제 역할에 대해 여쭙고 싶었어요."'));
    add(s, 'sys', `기분 ${p.morale} · 먼저 ${PM.moves}마디까지 이야기한 뒤 결론을 고릅니다`);
    return { ok: true, talk: s };
  }
  function playerOptions(w, s) {
    if (s.status !== 'open') return [];
    const sc = (w.scenes || []).find(x => x.id === s.scene), p = w.players[s.pid];
    const talk = s.used.filter(k => !k.startsWith('end:')).length < PM.moves ? Object.keys(PLAYER_KO).filter(k => !s.used.includes(k) && (k !== 'coach' || w.coaches[team(w, p.tid).coachId]) && (k !== 'leader' || teamLeader(w, p))).map(k => ({ key: k, label: PLAYER_KO[k], hint: P_HINT[k] })) : [];
    return talk.concat(sc && sc.status === 'open' ? sc.options.map(o => ({ key: 'end:' + o.key, label: `결론 ${o.key}. ${o.label}`, hint: o.effect, end: true })) : []);
  }
  const P_HINT = { listen: '가장 큰 불만을 듣는다 (들어 준 것만으로 약속 +1)', coach: '감독 역량이 좋으면 설명이 먹힌다(+3), 낮으면 역효과(−2)', honest: '지도받는 성향·리더십이 높으면 공감(+3), 자존심이 세면 반발(−2)', leader: '리더십 70 이상 베테랑이 다독인다(+4)', tough: '리더십 높은 선수는 수긍(+2), 자존심 센 선수는 크게 반발(−5)' };
  function moodAdd(p, d) { const m = p.mood || (p.mood = { role: 0, win: 0, promise: 0, contract: 0, history: [] }); m.promise = clamp((m.promise || 0) + d, -20, 20); }
  function sayPlayer(w, s, key) {
    const p = w.players[s.pid], pe = p.personality, sc = (w.scenes || []).find(x => x.id === s.scene);
    if (key.startsWith('end:')) {
      const k = key.slice(4), o = sc.options.find(x => x.key === k);
      add(s, 'me', `"${o.label}."`);
      const r = G.People.resolveScene(w, sc.id, k);
      add(s, 'them', r.ok ? r.result : r.error);
      s.moodEnd = +((p.mood && p.mood.promise) || 0).toFixed(1);
      close(w, s, 'noted');
      return `결론 ${k}`;
    }
    add(s, 'me', `"${PLAYER_KO[key]}${key === 'listen' ? '' : '.'}"`);
    if (key === 'listen') {
      const m = p.mood || {}, worst = ['role', 'win', 'contract', 'promise'].map(k => [k, m[k] || 0]).sort((a, b) => a[1] - b[1])[0];
      s.heard = worst[0]; moodAdd(p, PM.heard);
      add(s, 'them', { role: '"뛰는 시간이요. 이 팀에서 제 자리가 어디인지 모르겠습니다."', win: '"지는 데 지쳤습니다. 이기고 싶어요."', contract: '"솔직히 대우가 서운합니다."', promise: '"전에 하신 말씀이 지켜지지 않았잖아요."' }[worst[0]]);
      return `불만 1순위: ${MOOD_KO[worst[0]]} · 약속 +${PM.heard}`;
    }
    if (key === 'coach') {
      const c = w.coaches[team(w, p.tid).coachId], q = c ? c.quality : 50;
      if (q >= 60) { moodAdd(p, PM.coachGood); add(s, 'them', '"네 장점이 살아나는 상황을 만들겠다. 대신 수비부터 보여 줘."', { by: `${c.name} 감독` }); add(s, 'them', '"…감독님 말씀은 알겠습니다."'); return `감독 설명 통함 · +${PM.coachGood}`; }
      moodAdd(p, PM.coachBad); add(s, 'them', '"로테이션은 내 권한이다."', { by: `${c ? c.name : ''} 감독` }); add(s, 'them', '"보셨죠? 이게 문제입니다."'); return `감독 역효과 · ${PM.coachBad}`;
    }
    if (key === 'honest') {
      if (pe.coachable >= 60 || pe.leadership >= 60) { moodAdd(p, PM.honest); add(s, 'them', '"말씀해 주셔서 고맙습니다. 상황은 이해했어요."'); return `공감 · +${PM.honest}`; }
      if (pe.ego >= 70) { moodAdd(p, PM.honestBad); add(s, 'them', '"팀 사정은 팀 사정이고요. 제 커리어는요?"'); return `반발 · ${PM.honestBad}`; }
      moodAdd(p, 1); add(s, 'them', '"…알겠습니다."'); return '약간 누그러짐 · +1';
    }
    if (key === 'leader') {
      const L = teamLeader(w, p); moodAdd(p, PM.leader);
      add(s, 'them', '"나도 그런 시즌 있었어. 같이 버티자."', { by: `${L.name} (팀 리더)` }); add(s, 'them', '"…형 말이면 들어야죠."'); return `${L.name} 개입 · +${PM.leader}`;
    }
    if (pe.leadership >= 65) { moodAdd(p, PM.tough); add(s, 'them', '"맞는 말씀입니다. 제 몫부터 하겠습니다."'); return `수긍 · +${PM.tough}`; }
    if (pe.ego >= 65) { moodAdd(p, PM.toughBad); add(s, 'them', '"프로답게요? 지금 저한테 그 말씀을 하시는 겁니까?"'); return `크게 반발 · ${PM.toughBad}`; }
    moodAdd(p, 0); add(s, 'them', '"…네."'); return '변화 없음';
  }

  const SAY = { trade: sayTrade, agent: sayAgent, offer: sayOffer, player: sayPlayer };
  function options(w, s) { return s.kind === 'trade' ? tradeOptions(w, s) : s.kind === 'agent' ? agentOptions(w, s) : s.kind === 'offer' ? offerOptions(w, s) : playerOptions(w, s); }
  function say(w, id, key) {
    const s = get(w, id); if (!s || s.status !== 'open') return { ok: false, error: '끝난 대화입니다.' };
    if (!options(w, s).some(o => o.key === key)) return { ok: false, error: '지금 할 수 없는 말입니다.' };
    s.used.push(key);
    const at = s.lines.length; // our line goes here; its effect is stored on it
    const eff = SAY[s.kind](w, s, key);
    if (eff && s.lines[at]) s.lines[at].eff = eff;
    if (s.status === 'open' && s.kind !== 'player' && s.used.length >= MAX_MOVES) { add(s, 'sys', '대화가 마무리됐습니다.'); close(w, s, s.kind === 'agent' && w.players[s.pid].talkAdj && w.players[s.pid].talkAdj.adj ? 'noted' : 'ended'); }
    return { ok: true, eff, talk: s };
  }
  function talkAdj(w, p, tid) { const a = p && p.talkAdj; return a && a.season === w.season && a.tid === tid ? a.adj : 0; }
  G.Talk = { tradeCall, agentCall, agentMode, offerCall, playerTalk, say, options, get, box, talkAdj, MAX_MOVES, T, A, O, PM };
})(globalThis.NBAGM = globalThis.NBAGM || {});
