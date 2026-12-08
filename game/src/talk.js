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
  // v0.79: what the user can observe of a relationship (the number stays internal)
  const relWord = r => r >= 2 ? '각별함' : r >= 0.8 ? '우호적' : r > -0.8 ? '무난함' : r > -2 ? '서먹함' : '냉랭함';
  // N06: the "does he buy it" moments are keyed by WHAT is on the table (and the season), not by the proposal id, so
  // re-sending the same package does not re-roll the answer
  const sig = t => `${Object.keys(t.dest).sort().map(id => id + '>' + t.dest[id]).join(',')}|${t.season || ''}`;
  function gmName(w, tid) { const g = G.GMNet && G.GMNet.gm(w, tid); return g ? g.name : `${team(w, tid).abbr} 단장`; }
  function add(s, who, text, extra) { s.lines.push({ who, text, ...(extra || {}) }); }
  function open(w, s) { s.id = `TK${w.season}-${box(w).length + 1}-${w.day}`; s.season = w.season; s.day = w.day; s.phase = w.phase; s.lines = []; s.used = []; s.status = 'open'; box(w).push(s); if (box(w).length > 40) box(w).splice(0, box(w).length - 40); return s; }
  function get(w, id) { return box(w).find(s => s.id === id); }
  function close(w, s, outcome) { s.status = 'closed'; s.outcome = outcome || s.outcome || 'ended'; ledger(w, 'talk', { id: s.id, kind: s.kind, outcome: s.outcome, used: s.used }); if (w.decisions) w.decisions.push({ season: w.season, day: w.day, kind: 'talk', text: `${s.title} — ${s.used.map(k => (s.labels || {})[k] || k).join(' → ') || '대화 없음'} (${OUT_KO[s.outcome] || s.outcome})` }); }
  const OUT_KO = { agreed: '합의', ended: '종료', walked: '결렬', counter: '요구안 검토', noted: '반영', expired: '시간 초과' };

  // ================= trade call =================
  function rejecter(w, t) { return t.teams.find(x => x !== w.userTid && t.responses[x] === 'reject'); }
  function decide(w, t) { const out = {}; for (const x of t.teams) if (x !== w.userTid) out[x] = G.Trade.aiDecision(w, t, x); return out; }
  function tradeCall(w, tradeId) {
    const t = w.trades[tradeId];
    if (!t || t.initiator !== w.userTid) return { ok: false, error: '우리 쪽이 제안한 트레이드가 아닙니다.' };
    if (t.status !== 'rejected') return { ok: false, error: '거절된 제안에만 전화할 수 있습니다.' };
    if (box(w).some(s => s.kind === 'trade' && s.trade === t.id)) return { ok: false, error: '이 제안으로는 이미 통화했습니다.' };
    if (box(w).some(x => x.kind === 'trade' && x.sig === sig(t) && x.season === w.season)) return { ok: false, error: '같은 조건으로는 이미 통화했습니다. 조건을 바꿔서 다시 제안하세요.' };
    const tid = rejecter(w, t); if (!tid) return { ok: false, error: '거절한 구단이 없습니다.' };
    const d = G.Trade.aiDecision(w, t, tid), name = gmName(w, tid), st = G.GMNet ? G.GMNet.style(w, tid) : { tone: '' };
    const s = open(w, { kind: 'trade', trade: t.id, sig: sig(t), tid, title: `${team(w, tid).abbr} ${name} 단장과 통화`, who: name, labels: TRADE_KO });
    const rel = G.GMNet ? G.GMNet.rel(w, tid) : 0;
    add(s, 'them', rel >= 1.5 ? pick(['"오, 반갑습니다. 제안은 봤어요."', '"전화 기다렸습니다. 얘기해 보죠."'], s.id, 'o') : rel <= -1.5 ? pick(['"…용건만 하시죠."', '"바쁜데, 짧게 합시다."'], s.id, 'o') : pick(['"네, 제안서 받았습니다."', '"검토는 했습니다. 무슨 일로?"'], s.id, 'o'));
    add(s, 'them', !isFinite(d.gap) ? '"오늘은 더 협상하지 않겠습니다. 제안이 너무 많았어요."' : d.gap < 0.03 ? '"솔직히 거의 다 왔습니다. 조금만 더 있으면 되는데."' : d.gap < 0.1 ? '"가치 차이가 좀 있습니다."' : d.gap < 0.25 ? '"이 정도로는 어렵습니다. 핵심 자산이 더 있어야 해요."' : '"이건 진지한 제안으로 보기 어렵네요."');
    add(s, 'sys', `${name} 단장 · ${st.tone || ''} 성향 · 분위기 ${relWord(rel)}`, { dbg: `관계 ${rel.toFixed(2)} · 차이 ${isFinite(d.gap) ? d.gap.toFixed(3) : '∞'}` });
    if (!isFinite(d.gap)) close(w, s, 'walked');
    return { ok: true, talk: s };
  }
  const TRADE_KO = { ask: '무엇이 더 필요합니까?', final: '이게 마지막 제안입니다', rival: '다른 구단도 관심이 있습니다', favor: '그동안의 관계를 봐서 부탁합니다', counter: '말씀하신 요구안대로 맞춰 보겠습니다', bye: '알겠습니다. 다음에 다시 얘기하죠' };
  const TRADE_HINT = { ask: '상대가 원하는 것을 직접 묻는다', final: '조건을 못 박는다 — 상대가 물러서지 않으면 대화가 끝난다', rival: '다른 구단의 관심을 근거로 압박한다', favor: '그동안의 관계에 기대어 부탁한다', counter: '상대 요구안을 편집기로 불러온다', bye: '통화를 끝낸다' };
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
      eff = { obs: '정보를 얻었다' };
    } else if (key === 'final') {
      const yes = d.gap <= T.finalGap && (t.talkAdj || 0) + d.gap + 1e-4 <= T.adjCap && hh(sig(t), 'final') < T.finalBase + rel * 0.08;
      if (yes) { t.talkAdj = (t.talkAdj || 0) + d.gap + 1e-4; eff = { obs: '상대가 받아들였다', dbg: `양보 ${(d.gap + 1e-4).toFixed(3)}` }; if (!settle(w, s, t)) { add(s, 'them', '"제 쪽은 됐는데 다른 구단이 아직이네요."'); eff = { obs: '상대는 물러섰지만 다른 구단이 남았다' }; close(w, s, 'ended'); } }
      else { if (G.GMNet) G.GMNet.log(w, tid, 'talk', '최후통첩 결렬', -0.3); add(s, 'them', d.gap > T.finalGap ? '"마지막이라면… 여기까지네요. 차이가 너무 큽니다."' : '"저도 마지막이라고 말할 수 있습니다. 이번엔 안 되겠네요."'); eff = { obs: '결렬 — 상대가 언짢아했다', dbg: '관계 −0.3' }; close(w, s, 'walked'); }
    } else if (key === 'rival') {
      const p = bestOut(w, t);
      const mine = p ? G.Value.playerValue(w, tid, p) : 0;
      const others = p ? Object.keys(w.teams).filter(x => x !== tid && x !== w.userTid && !t.teams.includes(x)).filter(x => G.Value.playerValue(w, x, p) >= T.rivalShare * mine && mine > 0) : [];
      if (others.length) {
        t.talkAdj = clamp((t.talkAdj || 0) + T.rivalAdj, 0, T.adjCap); eff = { obs: '상대가 계산을 다시 하기 시작했다', dbg: `양보 +${T.rivalAdj}` };
        add(s, 'them', pick([`"${p.name} 얘기는 저도 들었습니다. ${team(w, others[0]).abbr} 쪽이죠? …조금 더 생각해 보죠."`, `"${p.name}을(를) 노리는 데가 있다는 건 압니다. 다시 계산해 보겠습니다."`], s.id, 'rv'));
        if (!settle(w, s, t)) add(s, 'them', '"그래도 아직은 부족합니다."');
      } else if (hh(sig(t), 'bluff') < 0.6) {
        if (G.GMNet) G.GMNet.log(w, tid, 'talk', '근거 없는 경쟁 압박', -0.4);
        add(s, 'them', '"업계는 좁습니다. 그런 얘기는 못 들었는데요."'); eff = { obs: '허세를 들켰다 — 분위기가 식었다', dbg: '관계 −0.4' };
      } else { add(s, 'them', '"그래요? 그럼 그쪽과 하시죠."'); eff = { obs: '상대는 흔들리지 않았다' }; }
    } else if (key === 'favor') {
      if (rel >= T.favorRel) {
        t.talkAdj = clamp((t.talkAdj || 0) + T.favorAdj, 0, T.adjCap); if (G.GMNet) G.GMNet.log(w, tid, 'talk', '관계로 양보 부탁', -1);
        add(s, 'them', '"…당신이니까 이번 한 번입니다."'); eff = { obs: '부탁을 들어줬다 — 빚을 하나 졌다', dbg: `양보 +${T.favorAdj} · 관계 −1` };
        if (!settle(w, s, t)) add(s, 'them', '"그래도 이 조건은 어렵습니다. 미안합니다."');
      } else { add(s, 'them', rel <= -1 ? '"관계요? 우리가 그런 사이였던가요."' : '"부탁할 만큼 가까운 사이는 아니죠."'); eff = { obs: '통하지 않았다' }; }
    } else if (key === 'counter') {
      add(s, 'them', '"좋습니다. 요구안 그대로면 바로 사인합니다."'); s.loadCounter = t.counterId; eff = { obs: '요구안을 편집기로 불러온다' }; close(w, s, 'counter');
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
    add(s, 'sys', `에이전시와의 분위기 ${relWord(arel)} · 여기서 한 말은 이번 시즌 우리 제안을 볼 때만 기억됩니다`, { dbg: `에이전시 관계 ${arel.toFixed(2)}` });
    return { ok: true, talk: s };
  }
  const AGENT_HINT = { want: '선수가 무엇을 중시하는지 묻는다', role: '우리 팀에서 맡길 역할을 약속한다', win: '팀의 우승 도전을 내세운다', loyal: '팀에 대한 애정에 호소한다', anchor: '요구액이 시장보다 높다고 반박한다', bye: '면담을 끝낸다' };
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
      if (!cred) { bump(w, p, A.miss); G.FA.bumpAgency(w, p, u, -0.3); add(s, 'them', bad); return { obs: '믿지 않는 눈치다', dbg: `평가 ${A.miss} · 에이전시 −0.3` }; }
      if (r <= 1) { bump(w, p, A.fit); add(s, 'them', good); return { obs: '반응이 좋았다', dbg: `평가 +${A.fit}` }; }
      bump(w, p, A.weak); add(s, 'them', weak); return { obs: '미지근했다', dbg: `평가 +${A.weak}` };
    };
    if (key === 'want') {
      const top = pr[0].k; s.revealed = top;
      add(s, 'them', { money: '"솔직히 말하면 숫자입니다."', win: '"반지요. 이기는 팀에서 뛰고 싶어 합니다."', role: '"공을 많이 만지는 역할입니다. 벤치는 원하지 않아요."', market: '"가족이 살기 좋은 도시를 중요하게 봅니다."', home: '"익숙한 곳을 좋아합니다. 정든 팀이요."' }[top]);
      eff = { obs: `들은 것: ${G.FA.PITCH[top]}` };
    } else if (key === 'role') eff = pitch('role', '"그 말 기억하겠습니다. 선수가 좋아할 겁니다."', '"역할도 좋지만 그게 전부는 아니에요."', '"명단을 보면 그 말은 믿기 어렵습니다."');
    else if (key === 'win') eff = pitch('win', '"그게 선수가 듣고 싶던 말입니다."', '"우승이요? 좋죠. 하지만 우선순위는 따로 있습니다."', '"지금 전력으로요? 글쎄요."');
    else if (key === 'loyal') {
      if (p.personality.loyalty >= A.loyalMin) { bump(w, p, A.loyal); add(s, 'them', '"선수도 이 팀에 정이 많습니다. 긍정적으로 전하겠습니다."'); eff = { obs: '반응이 좋았다', dbg: `평가 +${A.loyal}` }; }
      else { add(s, 'them', '"충성심은 숫자로 보여 주시죠."'); eff = { obs: '통하지 않았다' }; }
    } else if (key === 'anchor') {
      if (pr[0].k === 'money') { bump(w, p, A.anchorBad); G.FA.bumpAgency(w, p, u, -0.4); add(s, 'them', '"그럼 다른 팀과 얘기하겠습니다. 시장이 말해 줄 겁니다."'); eff = { obs: '에이전트가 불쾌해했다', dbg: `평가 ${A.anchorBad} · 에이전시 −0.4` }; }
      else { bump(w, p, A.anchor); add(s, 'them', '"…돈만 보는 선수는 아닙니다. 조건 전체를 보겠습니다."'); eff = { obs: '에이전트가 한발 물러섰다', dbg: `평가 +${A.anchor}` }; }
    } else { add(s, 'them', '"검토해서 연락드리죠."'); close(w, s, (p.talkAdj && p.talkAdj.season === w.season && p.talkAdj.tid === u && p.talkAdj.adj) ? 'noted' : 'ended'); }
    return eff;
  }

  // ================= incoming offer call (v0.78): the other GM called us =================
  const OFFER_KO = { why: '왜 이 선수를 원합니까?', more: '조금 더 얹어 주시죠', rival: '다른 구단도 이 선수를 원합니다', time: '시간을 좀 더 주세요', bye: '검토해 보고 답하겠습니다' };
  const OFFER_HINT = { why: '상대가 왜 이 거래를 원하는지 묻는다', more: '조건을 더 얹어 달라고 요구한다', rival: '다른 구단의 관심을 근거로 버틴다', time: '답할 시간을 더 달라고 한다', bye: '통화를 끝낸다' };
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
    add(s, 'sys', `${name} 단장 · ${st.tone || ''} 성향 · 분위기 ${relWord(rel)} · 만료 ${G.Season.dateOf(w, t.expires.day)}`, { dbg: `관계 ${rel.toFixed(2)}` });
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
      return { obs: '속내를 조금 들었다' };
    }
    if (key === 'more') {
      const got = sweeten(w, t, tid);
      if (got) { add(s, 'them', `"…좋습니다. ${G.Trade.assetName(w, got.id)}까지 넣죠."`); return { obs: `추가: ${G.Trade.assetName(w, got.id)}` }; }
      add(s, 'them', '"이게 최선입니다. 더는 어렵습니다."'); return { obs: '더 내놓지 않았다' };
    }
    if (key === 'rival') {
      const p = want[0], mine = p ? G.Value.playerValue(w, tid, p) : 0;
      const others = p ? Object.keys(w.teams).filter(x => x !== tid && x !== u && !t.teams.includes(x) && mine > 0 && G.Value.playerValue(w, x, p) >= mine) : [];
      if (others.length) { t.talkAdj = clamp((t.talkAdj || 0) + O.rivalAdj, 0, T.adjCap); add(s, 'them', `"${team(w, others[0]).abbr}도 움직인다는 얘기는 들었습니다. …더 생각해 보죠."`); return { obs: '상대가 계산을 다시 하기 시작했다', dbg: `여지 +${O.rivalAdj}` }; }
      if (hh(sig(t), 'obluff') < 0.5) { if (G.GMNet) G.GMNet.log(w, tid, 'talk', '근거 없는 경쟁 압박', -0.4); t.expires = { season: w.season, day: Math.min(t.expires.day, w.day + 1) }; add(s, 'them', '"그런 얘기는 못 들었는데요. 내일까지 답 주세요."'); return { obs: '허세를 들켰다 — 상대가 답을 재촉했다', dbg: '관계 −0.4 · 만료 단축' }; }
      add(s, 'them', '"그래요? 그럼 서두르셔야겠네요."'); return { obs: '상대는 흔들리지 않았다' };
    }
    if (key === 'time') {
      const st = G.GMNet ? G.GMNet.style(w, tid) : { risk: 0.5 };
      if (rel >= 0 || st.risk <= 0.55) { t.expires = { season: w.season, day: t.expires.day + O.extend }; add(s, 'them', `"그러시죠. ${G.Season.dateOf(w, t.expires.day)}까지 기다리겠습니다."`); return { obs: `${G.Season.dateOf(w, t.expires.day)}까지 기다려 주기로 했다` }; }
      t.expires = { season: w.season, day: Math.min(t.expires.day, w.day + 1) }; add(s, 'them', '"다른 데도 알아보고 있습니다. 내일까지 답 주세요."'); return { obs: '상대가 답을 재촉했다', dbg: '만료 단축' };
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
    add(s, 'sys', `먼저 ${PM.moves}마디까지 이야기한 뒤 결론을 고릅니다`, { dbg: `기분 ${p.morale}` });
    return { ok: true, talk: s };
  }
  function playerOptions(w, s) {
    if (s.status !== 'open') return [];
    if (s.chat) return chatOptions(w, s);
    const sc = (w.scenes || []).find(x => x.id === s.scene), p = w.players[s.pid];
    const talk = s.used.filter(k => !k.startsWith('end:')).length < PM.moves ? Object.keys(PLAYER_KO).filter(k => !s.used.includes(k) && (k !== 'coach' || w.coaches[team(w, p.tid).coachId]) && (k !== 'leader' || teamLeader(w, p))).map(k => ({ key: k, label: PLAYER_KO[k], hint: P_HINT[k] })) : [];
    return talk.concat(sc && sc.status === 'open' ? sc.options.map(o => ({ key: 'end:' + o.key, label: `결론 ${o.key}. ${o.label}`, hint: o.effect, end: true })) : []);
  }
  const P_HINT = { listen: '선수의 이야기를 먼저 듣는다', coach: '감독을 불러 함께 설명한다', honest: '구단 사정을 숨김없이 말한다', leader: '팀의 베테랑 리더와 자리를 함께한다', tough: '프로로서의 태도를 요구한다' };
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
      return { obs: `결론 ${k}` };
    }
    if (CHAT_ONLY[key]) return sayChat(w, s, key);
    add(s, 'me', `"${PLAYER_KO[key]}${key === 'listen' ? '' : '.'}"`);
    if (key === 'listen') {
      const m = p.mood || {}, worst = ['role', 'win', 'contract', 'promise'].map(k => [k, m[k] || 0]).sort((a, b) => a[1] - b[1])[0];
      s.heard = worst[0]; moodAdd(p, PM.heard);
      add(s, 'them', { role: '"뛰는 시간이요. 이 팀에서 제 자리가 어디인지 모르겠습니다."', win: '"지는 데 지쳤습니다. 이기고 싶어요."', contract: '"솔직히 대우가 서운합니다."', promise: '"전에 하신 말씀이 지켜지지 않았잖아요."' }[worst[0]]);
      return { obs: `들은 것: ${MOOD_KO[worst[0]]}`, dbg: `약속 +${PM.heard}` };
    }
    if (key === 'coach') {
      const c = w.coaches[team(w, p.tid).coachId], q = c ? c.quality : 50;
      if (q >= 60) { moodAdd(p, PM.coachGood); add(s, 'them', '"네 장점이 살아나는 상황을 만들겠다. 대신 수비부터 보여 줘."', { by: `${c.name} 감독` }); add(s, 'them', '"…감독님 말씀은 알겠습니다."'); return { obs: '감독의 설명이 통했다', dbg: `+${PM.coachGood}` }; }
      moodAdd(p, PM.coachBad); add(s, 'them', '"로테이션은 내 권한이다."', { by: `${c ? c.name : ''} 감독` }); add(s, 'them', '"보셨죠? 이게 문제입니다."'); return { obs: '감독이 오히려 불을 질렀다', dbg: `${PM.coachBad}` };
    }
    if (key === 'honest') {
      if (pe.coachable >= 60 || pe.leadership >= 60) { moodAdd(p, PM.honest); add(s, 'them', '"말씀해 주셔서 고맙습니다. 상황은 이해했어요."'); return { obs: '고개를 끄덕였다', dbg: `+${PM.honest}` }; }
      if (pe.ego >= 70) { moodAdd(p, PM.honestBad); add(s, 'them', '"팀 사정은 팀 사정이고요. 제 커리어는요?"'); return { obs: '표정이 굳었다', dbg: `${PM.honestBad}` }; }
      moodAdd(p, 1); add(s, 'them', '"…알겠습니다."'); return { obs: '조금 누그러졌다', dbg: '+1' };
    }
    if (key === 'leader') {
      const L = teamLeader(w, p); moodAdd(p, PM.leader);
      add(s, 'them', '"나도 그런 시즌 있었어. 같이 버티자."', { by: `${L.name} (팀 리더)` }); add(s, 'them', '"…형 말이면 들어야죠."'); return { obs: `${L.name}의 말에 마음이 풀렸다`, dbg: `+${PM.leader}` };
    }
    if (pe.leadership >= 65) { moodAdd(p, PM.tough); add(s, 'them', '"맞는 말씀입니다. 제 몫부터 하겠습니다."'); return { obs: '수긍했다', dbg: `+${PM.tough}` }; }
    if (pe.ego >= 65) { moodAdd(p, PM.toughBad); add(s, 'them', '"프로답게요? 지금 저한테 그 말씀을 하시는 겁니까?"'); return { obs: '크게 반발했다', dbg: `${PM.toughBad}` }; }
    moodAdd(p, 0); add(s, 'them', '"…네."'); return { obs: '별 반응이 없었다' };
  }

  // ================= coach & owner meetings, promises (v0.82) =================
  // Sit-downs with our own head coach and owner. One every 30 days each (time is a resource, N07). Effects go through
  // engine state that already matters: coach relation (chemistry, letters, extension talks), the coach's hands-off pact,
  // the owner's budget and win target (season review) and owner trust. Promises are stored and checked by the engine —
  // the coach's at the trade deadline, the owner's at season end — and the next meeting brings the result back up (N08).
  const CO = { cool: 30, plan: 1, back: 6, pressOk: -4, pressSoft: -2, pressEgo: -8, egoHi: 65, promise: 2, kept: 8, broken: -12,
    oKept: 4, oBroken: -6, budgetUp: 0.05, budgetTrust: 55, budgetNo: -1, patienceMin: 0.55, patienceWins: 3, patienceNo: -2, expire: 2 }; // design values
  const COACH_KO = { plan: '로테이션 구상을 듣고 싶습니다', back: '경기 운영은 감독님께 맡기겠습니다', press: '지금 성적으로는 곤란합니다', promise: '마감 전에 전력을 보강해 드리겠습니다', bye: '오늘은 여기까지 하죠' };
  const COACH_HINT = { plan: '감독이 누구를 믿고 어떻게 운영하려는지 듣는다', back: '직접 지휘를 줄이겠다고 약속한다 — 경기 중 지시가 잦으면 약속을 어긴 셈이 된다', press: '성적에 대한 압박을 전한다', promise: '트레이드 마감까지 로테이션급 선수를 데려오겠다고 약속한다', bye: '면담을 끝낸다' };
  const OWNER_KO = { goals: '올해 기대치를 다시 확인하고 싶습니다', budget: '예산을 조금 더 늘려 주십시오', patience: '팀을 만드는 데 시간이 더 필요합니다', promise: '올 시즌 플레이오프에 진출하겠습니다', bye: '보고는 여기까지입니다' };
  const OWNER_HINT = { goals: '구단주가 이번 시즌 무엇을 기대하는지 듣는다', budget: '연봉 예산 한도를 올려 달라고 요청한다', patience: '승리 목표를 낮춰 달라고 요청한다', promise: '플레이오프 진출을 약속한다 — 시즌이 끝나면 지켰는지 평가받는다', bye: '보고를 마친다' };
  const coachWord = v => v >= 70 ? '굳건함' : v >= 50 ? '원만함' : v >= 35 ? '삐걱거림' : '갈등';
  const trustWord = v => v >= 70 ? '두터운 신뢰' : v >= 50 ? '지켜보는 중' : v >= 35 ? '의구심' : '불신';
  function coachOfW(w) { const t = team(w, w.userTid); return t.coachId ? w.coaches[t.coachId] : null; }
  function promises(w) { return (w.gm.promises = w.gm.promises || []); }
  function cooldown(w, kind) { const L = (w.gm.talkLast || {})[kind]; return L && L.season === w.season && w.day - L.day < CO.cool ? CO.cool - (w.day - L.day) : 0; }
  function stamp(w, kind) { (w.gm.talkLast = w.gm.talkLast || {})[kind] = { season: w.season, day: w.day }; }
  function openPromise(w, to) { return promises(w).find(x => x.to === to && x.status === 'open'); }
  // the other side remembers: a settled promise not yet talked about opens the next meeting
  function recall(w, s, to, by) {
    const x = promises(w).filter(q => q.to === to && q.status !== 'open' && !q.recalled).slice(-1)[0]; if (!x) return;
    x.recalled = s.id;
    add(s, 'them', x.status === 'kept' ? (to === 'coach' ? '"보강해 주신 거, 선수들도 다 압니다. 약속 지켜 주셔서 고맙습니다."' : '"플레이오프 약속, 지켰더군. 그런 단장이 좋아."')
      : (to === 'coach' ? '"지난번에 보강해 주신다고 하셨죠. 결국 없었습니다. 이번 말씀은 얼마나 믿어야 합니까?"' : '"작년에 플레이오프를 약속했지. 기억하나?"'), by ? { by } : undefined);
  }
  function rotation8(w, tid) { return (w.teamRoster[tid] || []).map(id => w.players[id]).filter(Boolean).map(p => G.Players.ovrOf(p.attrs)).sort((a, b) => b - a)[7] || 0; }
  function coachTalk(w) {
    const c = coachOfW(w); if (!c) return { ok: false, error: '지금은 감독이 없습니다.' };
    if (box(w).some(s => s.kind === 'coach' && s.status === 'open')) return { ok: false, error: '이미 진행 중인 면담이 있습니다.' };
    const cd = cooldown(w, 'coach'); if (cd) return { ok: false, error: `감독과는 얼마 전에 면담했습니다. ${cd}일 뒤에 다시 부를 수 있습니다.` };
    const b = G.Bench.box(w); stamp(w, 'coach');
    const s = open(w, { kind: 'coach', tid: w.userTid, title: `${c.name} 감독 면담`, who: `${c.name} 감독`, labels: COACH_KO, relStart: b.rel });
    recall(w, s, 'coach');
    add(s, 'them', b.rel >= 65 ? '"마침 드릴 말씀이 있었습니다."' : b.rel >= 45 ? '"무슨 일로 부르셨습니까?"' : '"…또 무슨 말씀을 하시려고요."');
    add(s, 'sys', `감독과의 분위기: ${coachWord(b.rel)}`, { dbg: `관계 ${b.rel}` });
    return { ok: true, talk: s };
  }
  function coachOptions(w, s) {
    if (s.status !== 'open') return [];
    const reg = w.phase === 'regular' && w.day < w.calendar.tradeDeadline;
    return Object.keys(COACH_KO).filter(k => !s.used.includes(k) && (k !== 'promise' || (reg && !openPromise(w, 'coach')))).map(k => ({ key: k, label: COACH_KO[k], hint: COACH_HINT[k], end: k === 'bye' }));
  }
  function relAdd(w, d) { const b = G.Bench.box(w); b.rel = clamp(b.rel + d, 0, 100); return b.rel; }
  function sayCoach(w, s, key) {
    const c = coachOfW(w), b = G.Bench.box(w), t = team(w, w.userTid);
    add(s, 'me', `"${COACH_KO[key]}."`);
    if (key === 'bye') { add(s, 'them', '"알겠습니다."'); close(w, s, 'ended'); return null; }
    if (key === 'plan') {
      relAdd(w, CO.plan);
      const who = c.youthTrust >= 0.6 ? '젊은 선수들에게 기회를 더 줄 생각입니다' : c.vetTrust >= 0.6 ? '경험 많은 선수들 위주로 가겠습니다' : '그날 몸 상태가 좋은 선수를 쓰겠습니다';
      const how = c.pace >= 0.6 ? '빠르게 치고 나가는 농구' : c.pace <= 0.35 ? '천천히 세트 플레이로 푸는 농구' : '상황에 맞춰 템포를 바꾸는 농구';
      const sh = c.threeBias >= 0.55 ? ', 3점은 과감하게 던지게 할 겁니다' : c.threeBias <= 0.25 ? ', 3점보다는 안쪽을 공략하겠습니다' : '';
      add(s, 'them', `"${who}. ${how}${sh}."`);
      return { obs: '감독의 구상을 들었다', dbg: `관계 +${CO.plan}` };
    }
    if (key === 'back') {
      if (b.handsOff && b.handsOff.season === w.season) { add(s, 'them', '"이미 그렇게 말씀하셨죠. 지켜 주시면 됩니다."'); return { obs: '이미 한 약속이었다' }; }
      b.handsOff = { season: w.season }; relAdd(w, CO.back);
      add(s, 'them', '"고맙습니다. 결과로 보답하겠습니다."');
      return { obs: '감독이 반겼다', dbg: `관계 +${CO.back} · 직접 지휘 자제 약속(이번 시즌)` };
    }
    if (key === 'press') {
      const st = w.standingsCache[w.userTid] || { w: 0, l: 0 }, gp = st.w + st.l, pace = gp ? st.w / gp * 82 : null, goal = t.goals ? t.goals.wins : 41;
      if (pace != null && pace >= goal) { relAdd(w, CO.pressOk); add(s, 'them', '"목표 페이스는 지키고 있습니다. 무엇이 문제라는 겁니까?"'); return { obs: '납득하지 못했다', dbg: `관계 ${CO.pressOk}` }; }
      if ((c.ego || 50) >= CO.egoHi) { relAdd(w, CO.pressEgo); add(s, 'them', '"선수 구성은 누가 했습니까? 저한테만 책임을 물으시면 곤란합니다."'); return { obs: '불쾌한 기색이 역력했다', dbg: `관계 ${CO.pressEgo}` }; }
      relAdd(w, CO.pressSoft); add(s, 'them', '"…알고 있습니다. 더 다그치겠습니다."'); return { obs: '고개를 숙였다', dbg: `관계 ${CO.pressSoft}` };
    }
    // promise: a rotation-level player by the deadline
    const pr = { id: `PR${w.season}-${promises(w).length + 1}`, to: 'coach', kind: 'reinforce', text: '트레이드 마감 전 로테이션급 선수 영입', season: w.season, day: w.day, due: w.calendar.tradeDeadline, bar: rotation8(w, w.userTid), had: (w.teamRoster[w.userTid] || []).slice(), status: 'open', talk: s.id };
    pr.told = b.rel >= 50; // the coach passes it on to the locker room — which then remembers too (v0.83)
    promises(w).push(pr); relAdd(w, CO.promise);
    add(s, 'them', b.rel >= 50 ? '"기대하겠습니다. 선수들한테도 그렇게 말해 두죠."' : '"말씀은 고맙습니다. 행동으로 보여 주시죠."');
    return { obs: '약속을 받아 적었다', dbg: `관계 +${CO.promise} · 마감 ${pr.due}일` };
  }
  function ownerTalk(w) {
    const t = team(w, w.userTid), o = t.owner; if (!o) return { ok: false, error: '구단주 정보가 없습니다.' };
    if (box(w).some(s => s.kind === 'owner' && s.status === 'open')) return { ok: false, error: '이미 진행 중인 보고가 있습니다.' };
    const cd = cooldown(w, 'owner'); if (cd) return { ok: false, error: `구단주에게는 얼마 전에 보고했습니다. ${cd}일 뒤에 다시 만날 수 있습니다.` };
    stamp(w, 'owner');
    const s = open(w, { kind: 'owner', tid: w.userTid, title: `${o.name} 구단주 보고`, who: `${o.name} 구단주`, labels: OWNER_KO, trustStart: w.gm.ownerTrust });
    recall(w, s, 'owner');
    const tr = w.gm.ownerTrust;
    add(s, 'them', tr >= 65 ? '"좋아, 들어 보지."' : tr >= 45 ? '"시간이 많지 않네. 용건만."' : '"자네 얘기를 들어 줄 이유가 점점 줄고 있어."');
    add(s, 'sys', `구단주의 신뢰: ${trustWord(tr)}`, { dbg: `신뢰 ${tr}` });
    return { ok: true, talk: s };
  }
  function ownerOptions(w, s) {
    if (s.status !== 'open') return [];
    return Object.keys(OWNER_KO).filter(k => !s.used.includes(k) && (k !== 'promise' || (w.phase === 'regular' && !openPromise(w, 'owner')))).map(k => ({ key: k, label: OWNER_KO[k], hint: OWNER_HINT[k], end: k === 'bye' }));
  }
  function trustAdd(w, d) { w.gm.ownerTrust = clamp(w.gm.ownerTrust + d, 0, 100); }
  function sayOwner(w, s, key) {
    const t = team(w, w.userTid), o = t.owner, g = t.goals || {};
    add(s, 'me', `"${OWNER_KO[key]}."`);
    if (key === 'bye') { add(s, 'them', '"수고했네."'); close(w, s, 'ended'); return null; }
    if (key === 'goals') {
      add(s, 'them', `"${g.text || '좋은 성적'}. 적어도 ${g.wins}승은 해 줘야지.${g.playoffs ? ' 플레이오프는 기본이고.' : ''}${o.taxTolerance < 0.35 ? ' 그리고 사치세는 안 되네.' : ''}"`);
      return { obs: '구단주의 기대를 들었다' };
    }
    if (key === 'budget') {
      if (g.budgetUp === w.season) { add(s, 'them', '"이번 시즌엔 이미 올려 줬잖나."'); return { obs: '이미 들어준 부탁이었다' }; }
      if (w.gm.ownerTrust >= CO.budgetTrust && o.taxTolerance >= 0.5 && o.wealth >= 0.5) { g.budget = Math.round(g.budget * (1 + CO.budgetUp)); g.budgetUp = w.season; add(s, 'them', '"좋아, 이번 한 번만이야. 결과로 보여 주게."'); return { obs: '예산 한도를 올려 주었다', dbg: `예산 +${CO.budgetUp * 100}%` }; }
      trustAdd(w, CO.budgetNo); add(s, 'them', o.wealth < 0.5 ? '"돈이 땅에서 솟는 줄 아나."' : '"지금 쓰는 돈으로 결과부터 내게."'); return { obs: '단호히 거절했다', dbg: `신뢰 ${CO.budgetNo}` };
    }
    if (key === 'patience') {
      if (g.relaxed === w.season) { add(s, 'them', '"그 얘기는 이미 했네."'); return { obs: '이미 들어준 부탁이었다' }; }
      if (o.patience >= CO.patienceMin) { g.wins = g.wins - CO.patienceWins; g.relaxed = w.season; add(s, 'them', '"좋아. 대신 방향은 분명해야 하네."'); return { obs: '기대치를 낮춰 주었다', dbg: `목표 승수 −${CO.patienceWins}` }; }
      trustAdd(w, CO.patienceNo); add(s, 'them', '"시간? 팬들은 기다려 주지 않아."'); return { obs: '인내심이 없어 보였다', dbg: `신뢰 ${CO.patienceNo}` };
    }
    const pr = { id: `PR${w.season}-${promises(w).length + 1}`, to: 'owner', kind: 'playoffs', text: '올 시즌 플레이오프 진출', season: w.season, day: w.day, due: 'season-end', status: 'open', talk: s.id };
    promises(w).push(pr);
    add(s, 'them', '"말했네. 시즌이 끝나면 기억하겠네."');
    return { obs: '구단주가 그 말을 기억해 두었다', dbg: `지키면 신뢰 +${CO.oKept} / 못 지키면 ${CO.oBroken}` };
  }
  const toKo = (w, x) => x.to === 'coach' ? '감독' : x.to === 'owner' ? '구단주' : ((w.players[x.pid] || {}).name || '선수');
  function settlePromise(w, x, ok, note) {
    x.status = ok == null ? 'void' : ok ? 'kept' : 'broken'; x.settled = { season: w.season, day: w.day, note };
    if (w.decisions) w.decisions.push({ season: w.season, day: w.day, kind: 'promise', text: `약속 ${ok == null ? '무효' : ok ? '이행' : '불이행'}: ${x.text} (${toKo(w, x)})` });
    if (ok != null) aftermath(w, x, ok);
  }
  // engine checks (called from the daily loop and at season end)
  function daily(w) {
    for (const s of box(w)) if (s.status === 'open' && (s.season !== w.season || w.day - s.day >= CO.expire)) { add(s, 'sys', '답을 미루는 사이 상대가 자리를 떴습니다.'); close(w, s, 'expired'); }
    for (const x of promises(w)) {
      if (x.status !== 'open' || x.to !== 'coach' || x.season !== w.season || w.day < x.due) continue;
      const got = (w.teamRoster[w.userTid] || []).filter(id => !x.had.includes(id)).map(id => w.players[id]).filter(p => p && G.Players.ovrOf(p.attrs) >= x.bar);
      settlePromise(w, x, got.length > 0, got.length ? got.map(p => p.name).join(', ') : '영입 없음');
      relAdd(w, got.length ? CO.kept : CO.broken);
    }
  }
  function seasonEnd(w) {
    for (const x of promises(w)) {
      if (x.status !== 'open') continue;
      if (x.to === 'owner' && x.season === w.season) {
        const po = w.playoffs; let made = false; if (po) for (const r of po.rounds) for (const ser of r) if (ser.hi === w.userTid || ser.lo === w.userTid) made = true;
        settlePromise(w, x, made, made ? '플레이오프 진출' : '플레이오프 실패'); trustAdd(w, made ? CO.oKept : CO.oBroken);
      } else if (x.to === 'player' && x.kind === 'extend' && x.season === w.season) {
        const p = w.players[x.pid];
        if (!p || p.tid !== w.userTid) { settlePromise(w, x, null, '선수가 팀을 떠남'); continue; }
        // v0.87: an offer keeps the promise only if it was a serious one — at least PC.serious of what he asks
        const best = p.extOfferBest && p.extOfferBest.season === w.season ? p.extOfferBest.ratio : 0;
        const offered = p.extOffered === w.season, ok = !!p.extension || (offered && best >= PC.serious);
        settlePromise(w, x, ok, p.extension ? '연장 계약 체결' : ok ? '제안했지만 거절됨' : offered ? '헐값 제안 — 성의 없는 제안으로 받아들임' : '제안하지 않음');
        moodAdd(p, ok ? PC.extKept + (p.extension ? PC.extSigned : 0) : PC.extBroken);
        if (!ok) { const t = team(w, w.userTid); t.relations['agent:' + p.id] = (t.relations['agent:' + p.id] || 0) + PC.extAgent; if (G.FA && G.FA.bumpAgency) G.FA.bumpAgency(w, p, w.userTid, PC.agency); }
      } else if (x.season < w.season || x.to === 'coach') { settlePromise(w, x, false, '기한 경과'); }
    }
    if (promises(w).length > 30) w.gm.promises = promises(w).slice(-30);
  }
  function talkStatus(w, pid) { return { coach: cooldown(w, 'coach'), owner: cooldown(w, 'owner'), player: pid ? cooldown(w, 'p:' + pid) : 0, promises: promises(w) }; }

  // ================= player sit-down, more promise kinds, consequences, one promise ledger (v0.83) =================
  // Any of our players can be called in once a month, not only when a scene opens. Two new promises: more minutes (the
  // same role promise a scene's conclusion makes — checked by People after 20 days) and an extension offer before the
  // season ends (checked at season end: an offer counts, even a refused one). Settled promises now travel: a broken one
  // can leak to the papers (media, fans), the coach's locker-room promise moves the whole roster's mood, and agents
  // count our record with them (Press.credibility → FA offers).
  const PC = { cool: 30, minutes: 10, roleBoost: 3, roleDays: 20, extend: 4, extKept: 6, extSigned: 3, extBroken: -14, extAgent: -3, agency: -1,
    told: 1, toldBroken: -2, serious: 0.85, envy: -3, envyEgo: 60, envyGap: 3, leakEgo: 55, leakRel: 40, leakMedia: -2, leakFan: -1 }; // design values
  const CHAT_ONLY = { minutes: '출전 시간을 늘려 주겠다', extend: '시즌이 끝나기 전에 연장 계약을 제안하겠다', bye: '오늘은 여기까지 하자' };
  const CHAT_HINT = { minutes: '역할 확대를 약속한다 — 감독에게 비중 확대를 요청하고 20일 뒤 출전 시간으로 확인한다. 같은 포지션 동료가 서운해할 수 있다', extend: '계약 마지막 해 선수에게 연장 제안을 약속한다 — 시즌 종료 때 성의 있는 제안(선수 요구에 가까운 금액)을 했는지 확인한다. 같은 처지의 동료가 서운해할 수 있다', bye: '면담을 끝낸다' };
  const openRole = (w, p) => (p.promises || []).some(x => x.status === 'open' && x.season === w.season);
  const openExtend = (w, p) => promises(w).some(x => x.to === 'player' && x.pid === p.id && x.kind === 'extend' && x.status === 'open');
  function chatOptions(w, s) {
    const p = w.players[s.pid]; if (!p) return [];
    const reg = w.phase === 'regular';
    const base = Object.keys(PLAYER_KO).filter(k => !s.used.includes(k) && (k !== 'coach' || w.coaches[team(w, p.tid).coachId]) && (k !== 'leader' || teamLeader(w, p))).map(k => ({ key: k, label: PLAYER_KO[k], hint: P_HINT[k] }));
    if (reg && !s.used.includes('minutes') && !openRole(w, p)) base.push({ key: 'minutes', label: CHAT_ONLY.minutes, hint: CHAT_HINT.minutes });
    if (reg && !s.used.includes('extend') && p.contract && p.contract.end === w.season && p.contract.type !== 'twoway' && !p.extension && !openExtend(w, p)) base.push({ key: 'extend', label: CHAT_ONLY.extend, hint: CHAT_HINT.extend });
    return base.concat([{ key: 'bye', label: CHAT_ONLY.bye, hint: CHAT_HINT.bye, end: true }]);
  }
  function playerChat(w, pid) {
    const p = w.players[pid]; if (!p || p.tid !== w.userTid) return { ok: false, error: '우리 팀 선수만 면담할 수 있습니다.' };
    if (p.contract && p.contract.type === 'twoway') return { ok: false, error: '투웨이 선수는 G리그 스태프가 관리합니다.' };
    if (box(w).some(s => s.kind === 'player' && s.status === 'open')) return { ok: false, error: '이미 진행 중인 선수 면담이 있습니다.' };
    const cd = cooldown(w, 'p:' + pid); if (cd) return { ok: false, error: `${p.name}과(와)는 얼마 전에 면담했습니다. ${cd}일 뒤에 다시 부를 수 있습니다.` };
    stamp(w, 'p:' + pid);
    const s = open(w, { kind: 'player', chat: true, pid: p.id, title: `${p.name} 면담`, who: p.name, labels: { ...PLAYER_KO, ...CHAT_ONLY }, moodStart: p.mood ? +(p.mood.promise || 0).toFixed(1) : 0 });
    recallPlayer(w, s, p);
    const mo = p.morale == null ? 60 : p.morale;
    add(s, 'them', mo >= 70 ? '"부르셨어요? 요즘 분위기 좋습니다."' : mo >= 45 ? '"무슨 일이세요?"' : p.personality.ego >= 65 ? '"할 말 있으시면 빨리 하시죠."' : '"…네, 말씀하세요."');
    add(s, 'sys', `${p.name}의 분위기: ${mo >= 70 ? '밝음' : mo >= 45 ? '무난함' : mo >= 30 ? '가라앉음' : '냉랭함'}`, { dbg: `기분 ${mo}` });
    return { ok: true, talk: s };
  }
  // a settled promise to this player opens the next sit-down (N08); the role promise lives on the player (People)
  function recallPlayer(w, s, p) {
    const x = promises(w).filter(q => q.to === 'player' && q.pid === p.id && (q.status === 'kept' || q.status === 'broken') && !q.recalled).slice(-1)[0];
    const r = (p.promises || []).filter(q => q.status !== 'open' && !q.recalled).slice(-1)[0];
    if (x) { x.recalled = s.id; add(s, 'them', x.status === 'kept' ? '"연장 얘기, 약속대로 꺼내 주셨죠. 그건 잊지 않겠습니다."' : '"연장 제안하신다고 하셨잖아요. 에이전트가 많이 화가 났습니다."'); }
    else if (r) { r.recalled = s.id; add(s, 'them', r.status === 'kept' ? '"출전 시간 늘려 주신 거, 감사합니다. 보답하고 있죠?"' : '"뛰게 해 주신다고 하셨는데… 달라진 게 없었어요."'); }
  }
  function sayChat(w, s, key) {
    const p = w.players[s.pid], pe = p.personality;
    add(s, 'me', `"${CHAT_ONLY[key]}."`);
    if (key === 'bye') { add(s, 'them', '"네, 들어가 보겠습니다."'); s.moodEnd = +((p.mood && p.mood.promise) || 0).toFixed(1); close(w, s, 'ended'); return null; }
    if (key === 'minutes') {
      moodAdd(p, PC.minutes); const eq = equity(w, p, 'minutes');
      const t = team(w, p.tid); t.roleOverrides = t.roleOverrides || {}; t.roleOverrides[p.id] = (t.roleOverrides[p.id] || 0) + PC.roleBoost;
      const line = G.People.seasonLine ? G.People.seasonLine(w, p) : null;
      (p.promises = p.promises || []).push({ season: w.season, day: w.day, kind: 'role', baseMpg: line ? line.mpg : 0, base: G.People.seasonTotals(w, p), checkDay: w.day + PC.roleDays, status: 'open', talk: s.id });
      add(s, 'them', pe.ego >= 65 ? '"말씀만이 아니길 바랍니다. 코트에서 확인하겠습니다."' : '"정말요? 기회 주시면 꼭 보여 드리겠습니다."');
      add(s, 'sys', `감독에게 비중 확대를 요청했습니다(최종 결정은 감독). ${PC.roleDays}일 뒤 출전 시간으로 확인합니다.${eq.length ? ` 같은 포지션의 ${eq.map(q => q.name).join(', ')}이(가) 이 소식을 듣고 불편한 기색입니다.` : ''}`);
      return { obs: '출전 시간 확대를 약속했다', dbg: `약속 +${PC.minutes} · ${PC.roleDays}일 뒤 점검` };
    }
    const pr = { id: `PR${w.season}-${promises(w).length + 1}`, to: 'player', pid: p.id, kind: 'extend', text: `${p.name}에게 시즌 종료 전 연장 계약 제안`, season: w.season, day: w.day, due: 'season-end', status: 'open', talk: s.id };
    promises(w).push(pr); moodAdd(p, PC.extend);
    add(s, 'them', pe.loyalty >= 65 ? '"여기 남고 싶었어요. 그 말씀 기다리고 있겠습니다."' : pe.money >= 70 ? '"좋습니다. 숫자는 에이전트와 이야기하시죠."' : '"알겠습니다. 기대해 보겠습니다."');
    return { obs: '연장 제안을 약속했다', dbg: `약속 +${PC.extend} · 시즌 종료 때 평가` };
  }
  // v0.87 fairness: a promise to one player is heard by the others. Teammates who play his position (same guard / wing /
  // big group), are at least as good in our scouts' eyes (observed OVR ≥ his − PC.envyGap) and have an ego of PC.envyEgo
  // or more feel passed over (mood −3, design values). An extension also stings players in their own final year who
  // were not offered one. Deterministic; only ever triggered by the user's own promises and extensions.
  const GROUP = pos => /C/.test(pos) && !/G/.test(pos) ? 'big' : /F/.test(pos) && !/G/.test(pos) ? (/C|PF/.test(pos) ? 'big' : 'wing') : /SF/.test(pos) ? 'wing' : 'guard';
  function equity(w, p, kind) {
    if (!p || p.tid !== w.userTid) return [];
    const ov = q => G.Scouting.obsOvr(w, w.userTid, q), me = ov(p), out = [];
    for (const id of w.teamRoster[w.userTid] || []) {
      const q = w.players[id]; if (!q || q.id === p.id || !q.personality || q.personality.ego < PC.envyEgo || (q.contract && q.contract.type === 'twoway')) continue;
      const hit = kind === 'extend' ? (q.contract && q.contract.end === w.season && !q.extension && ov(q) >= me - PC.envyGap) : (GROUP(q.pos) === GROUP(p.pos) && ov(q) >= me - PC.envyGap);
      if (!hit) continue;
      moodAdd(q, PC.envy); out.push(q);
    }
    if (out.length && w.decisions) w.decisions.push({ season: w.season, day: w.day, kind: 'locker', text: `${p.name}에게 한 ${kind === 'extend' ? '연장 계약' : '출전 시간 약속'}에 ${out.map(q => q.name).join(', ')}이(가) 서운해함` });
    return out;
  }
  // what a settled promise does beyond the person it was made to
  function aftermath(w, x, ok) {
    const t = team(w, w.userTid), P = G.Press;
    if (x.to === 'coach' && x.told && P) P.apply(w, { team: ok ? PC.told : PC.toldBroken });
    if (ok) return;
    const c = coachOfW(w), b = G.Bench && G.Bench.box(w);
    const leak = x.to === 'player' || (x.to === 'coach' && ((c && (c.ego || 50) >= PC.leakEgo) || (b && b.rel < PC.leakRel)));
    if (!leak || !P) return;
    P.apply(w, { media: PC.leakMedia, fan: PC.leakFan });
    const who = x.to === 'player' ? toKo(w, x) : '감독';
    P.article(w, { headline: x.to === 'player' ? `[단독] ${t.abbr} ${who} 측 "연장 제안하겠다던 약속, 끝내 없었다"` : `[단독] ${t.abbr} 감독실 불만 — "단장이 약속한 보강은 없었다"`, tone: 'neg',
      body: [x.to === 'player' ? `${who}의 측근에 따르면 단장은 시즌 중 면담에서 연장 계약 제안을 약속했다.` : '구단 관계자에 따르면 단장은 트레이드 마감 전 로테이션 보강을 약속했다.', '약속은 지켜지지 않았고, 내부 분위기가 좋지 않다는 전언이다.'] });
    if (G.Mail) G.Mail.send(w, { cat: 'media', from: { name: '홍보팀', role: '커뮤니케이션' }, subject: `기사화: ${x.text} 불이행`, important: true, body: [`${who}에게 한 약속이 지켜지지 않았다는 내용이 언론에 흘러나갔습니다.`, '언론·팬 여론이 나빠졌고, 에이전트들도 이 기록을 봅니다.'] });
  }
  // one ledger of every promise the GM has made: meetings (coach, owner, player), role promises (scenes and sit-downs),
  // and press pledges — read-only, for the screens
  const ROLE_ST = { open: 'open', kept: 'kept', broken: 'broken' };
  function ledgerAll(w) {
    const out = promises(w).map(x => ({ src: 'talk', to: toKo(w, x), kind: x.kind, text: x.text, season: x.season, day: x.day, status: x.status, note: x.settled ? x.settled.note : x.due === 'season-end' ? '시즌 종료 때 평가' : '트레이드 마감 때 평가', pid: x.pid || null }));
    for (const p of Object.values(w.players)) for (const r of (p.promises || [])) if (r.season >= w.season - 2) out.push({ src: 'role', to: p.name, kind: 'role', text: `${p.name} 출전 시간 확대`, season: r.season, day: r.day, status: ROLE_ST[r.status] || r.status, note: r.status === 'open' ? `${w.season === r.season ? G.Season.dateOf(w, r.checkDay).slice(5) : 'D' + r.checkDay} 점검` : `기준 ${(r.baseMpg || 0).toFixed(1)}분`, pid: p.id });
    for (const q of ((w.press && w.press.pledges) || [])) if (q.season >= w.season - 2) out.push({ src: 'press', to: '언론·팬', kind: q.kind, text: q.text, season: q.season, day: q.day, status: q.status === 'expired' ? 'void' : q.status, note: q.quote ? `"${q.quote}"` : '' });
    return out.sort((a, b) => a.season - b.season || a.day - b.day);
  }
  // our promise record, as agents read it (Press.credibility): settled meeting promises from the last two seasons
  function record(w) { const r = promises(w).filter(x => x.season >= w.season - 1); return { kept: r.filter(x => x.status === 'kept').length, broken: r.filter(x => x.status === 'broken').length }; }

  const SAY = { trade: sayTrade, agent: sayAgent, offer: sayOffer, player: sayPlayer, coach: sayCoach, owner: sayOwner };
  function options(w, s) { return s.kind === 'trade' ? tradeOptions(w, s) : s.kind === 'agent' ? agentOptions(w, s) : s.kind === 'offer' ? offerOptions(w, s) : s.kind === 'coach' ? coachOptions(w, s) : s.kind === 'owner' ? ownerOptions(w, s) : playerOptions(w, s); }
  function say(w, id, key, raw) {
    const s = get(w, id); if (!s || s.status !== 'open') return { ok: false, error: '끝난 대화입니다.' };
    const opt = options(w, s).find(o => o.key === key);
    if (!opt) return { ok: false, error: '지금 할 수 없는 말입니다.' };
    s.used.push(key);
    const at = s.lines.length; // our line goes here; its effect is stored on it
    let eff = SAY[s.kind](w, s, key);
    if (typeof eff === 'string') eff = eff ? { obs: eff } : null;
    if (eff && s.lines[at]) { s.lines[at].eff = eff.obs; if (eff.dbg) s.lines[at].effDbg = eff.dbg; }
    if (raw && s.lines[at]) { s.lines[at].text = `"${raw}"`; s.lines[at].interp = opt.label; }
    if (s.status === 'open' && (s.kind !== 'player' || s.chat) && s.used.length >= MAX_MOVES) { add(s, 'sys', '대화가 마무리됐습니다.'); close(w, s, s.kind === 'agent' && w.players[s.pid].talkAdj && w.players[s.pid].talkAdj.adj ? 'noted' : 'ended'); }
    return { ok: true, eff: eff && eff.obs, talk: s };
  }
  // ================= typed lines (v0.79) =================
  // Not free conversation: a keyword intent reader over the moves this talk supports. It never invents assets or terms;
  // anything it cannot map is answered in character and the supported moves are listed. Questions about the other side's
  // internal numbers are refused in character (they are not this person's to give, and not the user's to see).
  const INTENTS = {
    trade: { ask: /뭘|무엇|뭐가|원하|필요|어떤 (자산|조건)|조건이/, final: /마지막|최종|최선|더는 (못|안)|이 이상/, rival: /다른 (구단|팀)|경쟁|관심 (있|보)/, favor: /관계|부탁|사이|봐서|봐 ?주/, counter: /요구안|맞춰|그대로 (하|받)/, bye: /끝|다음에|그만|나중에|끊/ },
    agent: { want: /원하|중요|우선|바라/, role: /역할|주전|출전|기회|비중/, win: /우승|반지|이기|컨텐더/, loyal: /남아|충성|애정|정이|프랜차이즈/, anchor: /비싸|높|과하|시장|낮춰/, bye: /끝|서면|나중에|그만/ },
    offer: { why: /왜|이유|어째서/, more: /더|얹|추가|픽 (하나|도)|보태/, rival: /다른 (구단|팀)|경쟁/, time: /시간|기다|며칠|생각해/, bye: /끝|검토|그만|나중에/ },
    coach: { plan: /구상|계획|로테이션|어떻게 (운영|쓸)|누구를/, back: /맡기|간섭|믿고|전권/, press: /성적|곤란|다그|분발|이기셔야|결과/, promise: /보강|데려오|영입|약속/, bye: /끝|그만|나중에|여기까지/ },
    owner: { goals: /기대|목표|원하시|바라시/, budget: /예산|돈|연봉 (한도|총액)|지출/, patience: /시간|기다|인내|리빌딩/, promise: /플레이오프|약속/, bye: /끝|그만|여기까지|마치/ },
    player: { listen: /불만|뭐가|무슨 일|(나한테|다|편하게) 얘기해|듣고|말해 ?봐/, coach: /감독/, honest: /솔직|사정|상황|형편/, leader: /리더|베테랑|선배|주장/, tough: /프로|태도|참아|책임|불평/, minutes: /출전|기회|더 뛰|시간을? 늘|역할/, extend: /연장|재계약|계약을? (제안|연장)/, bye: /여기까지|그만|들어가/ },
  };
  const SECRET = /확률|몇 ?%|퍼센트|최저|마지노선|내부 (가치|평가|점수)|잠재력 (몇|수치)|숨은|진짜 (가치|능력)|오버롤|ovr/i;
  function mentions(w, text) {
    const out = []; const low = text.toLowerCase();
    for (const p of Object.values(w.players)) { if (!p.name || p.status === 'retired') continue; const last = p.name.split(' ').slice(-1)[0]; if (low.includes(p.name.toLowerCase()) || (last.length >= 4 && new RegExp(`\\b${last.toLowerCase()}\\b`).test(low))) out.push(p); if (out.length > 3) break; }
    return out;
  }
  function parse(w, id, text) {
    const s = get(w, id); if (!s || s.status !== 'open') return { ok: false, error: '끝난 대화입니다.' };
    const raw = String(text || '').trim().slice(0, 200); if (!raw) return { ok: false, error: '할 말을 입력하세요.' };
    s.typed = (s.typed || 0) + 1;
    const reply = (them, sys) => { add(s, 'me', `"${raw}"`); if (them) add(s, 'them', them); if (sys) add(s, 'sys', sys); if ((s.unclear = (s.unclear || 0) + 1) >= 4) { add(s, 'them', '"…오늘은 여기까지 하죠."'); close(w, s, 'ended'); } return { ok: true, understood: false, talk: s }; };
    if (SECRET.test(raw)) return reply(s.kind === 'player' ? '"그런 건 저도 모르죠."' : '"그건 말씀드릴 수 없는 부분입니다."', '상대의 내부 판단 기준은 대화로 알아낼 수 없습니다.');
    const t = s.trade && w.trades[s.trade];
    if (t) { const named = mentions(w, raw).filter(p => !t.dest[p.id]); if (named.length) return reply(`"${named[0].name}이요? 지금 얘기하는 제안에는 없는 선수인데요."`, '조건을 바꾸려면 트레이드 편집기에서 새 제안을 만드세요. 대화만으로 자산이 추가·변경되지 않습니다.'); }
    if (/\$\s?\d|\d+\s?(만|억)\s?달러|\d+\s?라운드|\d{4}\s?(1|2)R/.test(raw) && s.kind !== 'player') return reply('"구체적인 조건은 서면 제안으로 보내 주세요."', '금액·픽 같은 조건은 제안서(편집기·계약 화면)에서만 확정됩니다.');
    const opts = options(w, s), avail = new Set(opts.map(o => o.key));
    const endM = s.kind === 'player' && raw.match(/결론\s*([ABC])|^([ABC])[.\s]/i);
    if (endM) { const k = 'end:' + (endM[1] || endM[2]).toUpperCase(); if (avail.has(k)) return { ...say(w, id, k, raw), understood: true }; }
    const hits = Object.entries(INTENTS[s.kind] || {}).filter(([k, re]) => re.test(raw)).map(([k]) => k);
    const ok = hits.filter(k => avail.has(k));
    if (ok.length === 1) return { ...say(w, id, ok[0], raw), understood: true };
    if (ok.length > 1) { add(s, 'me', `"${raw}"`); add(s, 'sys', `두 가지로 들릴 수 있습니다: ${ok.slice(0, 3).map(k => `"${(opts.find(o => o.key === k) || {}).label}"`).join(' / ')} — 하나를 골라 주세요.`); return { ok: true, understood: false, ambiguous: ok, talk: s }; }
    if (hits.some(k => s.used.includes(k))) return reply(s.kind === 'player' ? '"그 얘기는 아까 하셨잖아요."' : '"그 얘기는 이미 하셨죠."', '이미 한 이야기는 반복해도 반응이 바뀌지 않습니다.');
    return reply(s.kind === 'player' ? '"…무슨 말씀인지 잘 모르겠어요."' : '"무슨 말씀이신지 잘 모르겠네요."', `알아듣는 말: ${opts.filter(o => !o.end).map(o => o.label).join(' · ') || '결론 선택'}`);
  }
  function talkAdj(w, p, tid) { const a = p && p.talkAdj; return a && a.season === w.season && a.tid === tid ? a.adj : 0; }
  G.Talk = { equity, GROUP, tradeCall, agentCall, agentMode, offerCall, playerTalk, playerChat, ledgerAll, record, PC, coachTalk, ownerTalk, daily, seasonEnd, talkStatus, promises, CO, say, parse, sig, INTENTS, options, get, box, talkAdj, MAX_MOVES, T, A, O, PM };
})(globalThis.NBAGM = globalThis.NBAGM || {});
