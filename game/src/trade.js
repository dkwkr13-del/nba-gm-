// Trades: draft → proposed → (counter) → agreed → owner approval → league validation → executed (atomic) / failed (rollback).
(function (G) {
  'use strict';
  const { clamp, ledger, news, nextId, fmtM, deepClone } = G.util;
  const CBA = G.CBA;

  const MARGIN = { easy: 0.0, normal: 0.035, hard: 0.07 };

  function newTrade(world, teams, initiator) {
    const t = { id: nextId(world, 'T'), teams: teams.slice(), assets: {}, dest: {}, status: 'draft', history: [], initiator, created: { season: world.season, day: world.day }, expires: null, responses: {}, terms: {} };
    for (const tid of teams) t.assets[tid] = { players: [], picks: [], swaps: [] };
    world.trades[t.id] = t;
    return t;
  }

  function addAsset(world, trade, fromTid, kind, id, toTid) {
    if (trade.status !== 'draft') throw new Error('편집할 수 없는 상태입니다.');
    if (kind === 'swap') { const a = trade.assets[fromTid]; a.swaps = a.swaps || []; if (!a.swaps.includes(id)) a.swaps.push(id); trade.dest[id] = toTid || trade.teams.find(t => t !== fromTid); return; }
    const list = trade.assets[fromTid][kind === 'player' ? 'players' : 'picks'];
    if (!list.includes(id)) list.push(id);
    trade.dest[id] = toTid || trade.teams.find(t => t !== fromTid);
  }
  // Pick terms set when a team trades away its own first-round pick: Top-N protection with a rollover chain
  // (default: same protection next year, unprotected the year after); if a rollover pick is no longer owned, two
  // second-round picks convey instead.
  function setPickTerms(world, trade, pickId, protection) {
    const k = world.picks[pickId]; if (!k) return { ok: false, error: '픽이 없습니다.' };
    const from = trade.teams.find(t => (trade.assets[t].picks || []).includes(pickId));
    if (!from || k.original !== from || k.owner !== from || k.round !== 1) return { ok: false, error: '자기 구단의 1라운드 픽에만 새 보호 조건을 걸 수 있습니다.' };
    if (!protection) { delete trade.terms[pickId]; return { ok: true }; }
    trade.terms = trade.terms || {};
    trade.terms[pickId] = { protection, chain: [{ protection }, { protection: 0 }], fallback: 'two-seconds' };
    return { ok: true };
  }
  const swapId = (year, granter) => `SW:${year}:${granter}`;
  function swapParts(id) { const [, y, g] = id.split(':'); return { year: +y, granter: g }; }
  // value of holding the right to swap our year-Y 1st for the granter's (expected upgrade)
  function swapValue(world, holder, id) {
    const { year, granter } = swapParts(id);
    const a = world.picks[`K${year}-1-${holder}`], b = world.picks[`K${year}-1-${granter}`];
    if (!a || !b) return 0;
    return Math.max(0, G.Value.pickValue(world, holder, b) - G.Value.pickValue(world, holder, a)) * 0.8 + 0.01;
  }
  function removeAsset(world, trade, fromTid, kind, id) {
    if (kind === 'swap') { trade.assets[fromTid].swaps = (trade.assets[fromTid].swaps || []).filter(x => x !== id); delete trade.dest[id]; return; }
    const key = kind === 'player' ? 'players' : 'picks';
    trade.assets[fromTid][key] = trade.assets[fromTid][key].filter(x => x !== id);
    delete trade.dest[id];
  }

  function assetValueFor(world, tid, assetId) {
    if (assetId.startsWith('P')) return G.Value.playerValue(world, tid, world.players[assetId]);
    return G.Value.pickValue(world, tid, world.picks[assetId]);
  }

  // v0.51+: a team does not give a player away below what the market would pay for him. Its own valuation can be low
  // (a rebuilder weighs this season at 0.45), but he is still an asset it could sell to a contender; before this a
  // rebuilder let a starter go for second-round picks, and contenders stacked stars (long-run best record 67.5 wins vs
  // real 63.9). Negative-value contracts are unaffected (the floor only raises a value).
  const RESALE = 0.7;
  // v0.72: the floor is what the league would actually pay: the second-best tax-aware valuation among clubs that are not
  // rebuilding (their scouts, their cap sheets) — a clearing price — capped at the v0.51 floor (a tax-free contender in our
  // own shoes). The fun test found a rebuilding team pricing a 30-year-old on $45M far above any offer, so veterans never
  // moved. Using the best of ~20 noisy views instead ran above the old floor and dried up the AI market (18 → 1 trade a
  // season), hence second-best and the cap. Cached per game day.
  function marketValue(world, p, exceptTid) {
    if (!world._mkt || world._mkt.key !== world.season + ':' + world.day + ':' + world.phase) Object.defineProperty(world, '_mkt', { value: { key: world.season + ':' + world.day + ':' + world.phase, m: new Map() }, writable: true, configurable: true, enumerable: false });
    let top = world._mkt.m.get(p.id);
    if (!top) {
      top = [];
      for (const t of Object.keys(world.teams)) { if (t === p.tid || world.teams[t].strategy === 'rebuild' || world.teams[t].contracted) continue; top.push({ t, v: G.Value.playerValue(world, t, p) }); }
      top.sort((a, b) => b.v - a.v); top = top.slice(0, 3); world._mkt.m.set(p.id, top);
    }
    const bids = top.filter(x => x.t !== exceptTid); return bids.length >= 2 ? bids[1].v : bids.length ? bids[0].v : 0; // second-best bid = clearing price
  }
  function resaleFloor(world, tid, p, own) {
    if (!p || !RESALE) return own;
    const old = G.Value.playerValue(world, tid, p, { strategy: 'contend', taxAware: false }); // v0.51 floor
    // only a rebuilding seller prices at the market: applied to every seller, the 32-seed parity showed contenders stacking
    // cheaper veterans (repeat champions 24.2 → 27.8%, most titles 4.72 → 5.22)
    if (!world.teams[tid] || world.teams[tid].strategy !== 'rebuild') return Math.max(own, RESALE * old);
    return Math.max(own, RESALE * Math.min(old, marketValue(world, p, tid)));
  }
  // v0.59 young cornerstone: real clubs almost never trade a young star (≤26, top two on the roster, OVR ≥ 84) unless he
  // asks out; long-run probes showed AI clubs giving one up for two role players (an 87/24 for 74/23 + 67/28), which fed
  // 5–6-season dynasties. An AI club now asks for a premium on top of his value (design values).
  const CORNER = { age: 26, ovr: 84, base: 0.12, share: 0.3 };
  function isCornerstone(world, tid, p) {
    if (!p || tid === world.userTid || p.tid !== tid || p.age > CORNER.age || p.tradeRequest) return false;
    const o = G.Players.ovrOf(p.attrs); if (o < CORNER.ovr) return false;
    return world.teamRoster[tid].map(id => world.players[id]).filter(q => q && q.attrs && G.Players.ovrOf(q.attrs) > o).length < 2;
  }
  function cornerPremium(world, tid, p) { return isCornerstone(world, tid, p) ? CORNER.base + CORNER.share * Math.max(0, G.Value.playerValue(world, tid, p, { strategy: 'contend', taxAware: false })) : 0; }
  // Team-specific evaluation. Returns {delta, inVal, outVal, notes}
  function evaluate(world, trade, tid) {
    let inVal = 0, outVal = 0;
    const notes = [];
    for (const from of trade.teams) {
      const a = trade.assets[from];
      for (const id of a.players.concat(a.picks)) {
        const term = trade.terms && trade.terms[id];
        const val = term ? G.Value.pickValue(world, tid, { ...world.picks[id], protection: term.protection }) * 1.08 : assetValueFor(world, tid, id); // rollover chain keeps part of the value
        if (from === tid) outVal += id.startsWith('P') ? resaleFloor(world, tid, world.players[id], val) + cornerPremium(world, tid, world.players[id]) : val;
        else if (trade.dest[id] === tid) inVal += val;
      }
      for (const id of a.swaps || []) {
        const holder = trade.dest[id];
        if (from === tid) outVal += swapValue(world, holder, id);
        else if (holder === tid) inVal += swapValue(world, tid, id);
      }
    }
    // tax consequences (owner's budget, not legality)
    const v = CBA.validateTrade(world, trade);
    const rep = v.report[tid];
    const team = world.teams[tid];
    let taxCost = 0;
    if (rep) {
      const r = CBA.rules(world);
      const preTaxable = Math.max(0, rep.pre - r.tax), postTaxable = Math.max(0, rep.post - r.tax);
      taxCost = (postTaxable - preTaxable) * 1.75 / r.cap * (1 - CBA.ownerTol(world, tid));
      if (taxCost > 0.01) notes.push('사치세 증가 부담');
      // roster spots: incoming more players than outgoing at full roster → must waive someone
      if (rep.postStd > 15) { taxCost += 0.02 * (rep.postStd - 15); notes.push('로스터 정리 필요'); }
    }
    return { delta: inVal - outVal - taxCost, inVal, outVal, taxCost, notes, legal: v };
  }

  function feedback(gap) {
    if (gap <= 0) return '수용 가능';
    if (gap < 0.03) return '거의 근접 — 작은 추가 요소가 필요하다는 반응';
    if (gap < 0.1) return '가치 차이가 있다는 반응';
    if (gap < 0.25) return '상당한 가치 차이 — 핵심 자산 추가 요구';
    return '진지한 제안으로 보지 않음';
  }

  function aiDecision(world, trade, tid) {
    const team = world.teams[tid];
    const ev = evaluate(world, trade, tid);
    const rel = trade.initiator === world.userTid && G.GMNet ? G.GMNet.rel(world, tid) : (team.relations[trade.initiator] || 0);
    let margin = (MARGIN[G.util.tuning(world).ai] || 0.035) - rel * 0.004 + (G.GMNet ? G.GMNet.margin(world, tid, trade.initiator) : 0); // GM style
    if (trade.initiator === world.userTid) margin += 0.01; // counterparties are wary of the human GM's information edge
    if (trade.talkAdj && (trade.initiator === world.userTid || tid === trade.initiator)) margin -= trade.talkAdj; // v0.77/78: what the GM conceded on the phone (this trade only)
    const daily = (team.rejectsToday && team.rejectsToday.day === world.day) ? team.rejectsToday.n : 0;
    if (daily >= 4) return { accept: false, ev, reason: '오늘은 더 이상 협상하지 않겠다는 입장 (반복 제안)', margin, gap: Infinity };
    return { accept: ev.delta >= margin, ev, margin, gap: margin - ev.delta };
  }

  function proposeTrade(world, trade) {
    const v = CBA.validateTrade(world, trade);
    trade.validation = v;
    if (!v.ok) { trade.history.push({ day: world.day, actor: 'league', action: 'invalid', note: v.errors.join(' / ') }); return { ok: false, errors: v.errors }; }
    trade.status = 'proposed';
    trade.history.push({ day: world.day, actor: trade.initiator, action: 'propose' });
    const results = {};
    let allAccept = true;
    for (const tid of trade.teams) {
      if (tid === trade.initiator) continue;
      if (tid === world.userTid) { results[tid] = { pending: true }; allAccept = false; continue; }
      const d = aiDecision(world, trade, tid);
      results[tid] = d;
      trade.responses[tid] = d.accept ? 'accept' : 'reject';
      if (!d.accept) {
        allAccept = false;
        const team = world.teams[tid];
        team.rejectsToday = team.rejectsToday && team.rejectsToday.day === world.day ? { day: world.day, n: team.rejectsToday.n + 1 } : { day: world.day, n: 1 };
      }
    }
    if (allAccept) {
      trade.status = 'agreed';
      trade.expires = { season: world.season, day: world.day + 2 };
      reserve(world, trade, true);
      trade.history.push({ day: world.day, actor: 'all', action: 'verbal-agreement' });
    } else if (Object.values(results).some(r => r.pending)) {
      trade.status = 'awaiting-user';
      trade.expires = { season: world.season, day: world.day + 3 };
    } else {
      trade.status = 'rejected';
      // build a counter-offer from the first rejecting AI team
      const tid = Object.keys(results).find(t => results[t] && results[t].accept === false);
      const c = counterOffer(world, trade, tid, results[tid]);
      trade.counterId = c ? c.id : null;
      trade.feedback = feedback(results[tid].gap) + (results[tid].reason ? ` (${results[tid].reason})` : '') + (results[tid].ev.notes.length ? ` · 고려사항: ${results[tid].ev.notes.join(', ')}` : '');
      trade.history.push({ day: world.day, actor: tid, action: 'reject', note: trade.feedback });
    }
    return { ok: true, status: trade.status, results, counterId: trade.counterId, feedback: trade.feedback };
  }

  // Counter: ask for the smallest extra asset from the initiator that closes the gap, else drop one of our outgoing assets.
  function counterOffer(world, trade, tid, d) {
    if (!d || !isFinite(d.gap)) return null;
    const from = trade.initiator;
    const used = new Set(Object.keys(trade.dest));
    const cands = [];
    for (const pid of world.teamRoster[from]) if (!used.has(pid) && world.players[pid].contract.type !== 'twoway') cands.push({ id: pid, kind: 'player', v: assetValueFor(world, tid, pid) });
    for (const k of Object.values(world.picks)) if (k.owner === from && !k.used && G.CBA.pickTradable(world, k) && k.year >= world.season && k.year <= world.season + 7 && !used.has(k.id)) cands.push({ id: k.id, kind: 'pick', v: assetValueFor(world, tid, k.id) });
    cands.sort((a, b) => a.v - b.v);
    for (const c of cands) {
      if (c.v < d.gap + 0.005) continue;
      const t2 = cloneTrade(world, trade);
      addAsset(world, t2, from, c.kind, c.id, tid);
      const v = CBA.validateTrade(world, t2);
      if (!v.ok) { delete world.trades[t2.id]; continue; }
      const d2 = aiDecision(world, t2, tid);
      if (d2.accept) { t2.status = 'countered'; t2.counterOf = trade.id; t2.counterBy = tid; t2.history.push({ day: world.day, actor: tid, action: 'counter', note: `요구 추가: ${assetName(world, c.id)}` }); t2.expires = { season: world.season, day: world.day + 2 }; return t2; }
      delete world.trades[t2.id];
    }
    // drop the AI's most valuable outgoing asset if that makes it work
    const mine = trade.assets[tid].players.concat(trade.assets[tid].picks).map(id => ({ id, v: assetValueFor(world, tid, id) })).sort((a, b) => b.v - a.v);
    for (const m of mine) {
      const t2 = cloneTrade(world, trade);
      removeAsset(world, t2, tid, m.id.startsWith('P') ? 'player' : 'pick', m.id);
      if (!Object.keys(t2.dest).length) { delete world.trades[t2.id]; continue; }
      const v = CBA.validateTrade(world, t2);
      if (!v.ok) { delete world.trades[t2.id]; continue; }
      const d2 = aiDecision(world, t2, tid);
      if (d2.accept) { t2.status = 'countered'; t2.counterOf = trade.id; t2.counterBy = tid; t2.history.push({ day: world.day, actor: tid, action: 'counter', note: `제외 요구: ${assetName(world, m.id)}` }); t2.expires = { season: world.season, day: world.day + 2 }; return t2; }
      delete world.trades[t2.id];
    }
    return null;
  }

  function cloneTrade(world, trade) {
    const t2 = newTrade(world, trade.teams, trade.initiator);
    t2.assets = deepClone(trade.assets); t2.dest = { ...trade.dest };
    return t2;
  }

  function assetName(world, id) {
    if (id.startsWith('SW:')) { const { year, granter } = swapParts(id); return `${year} 1R 스왑 권리 (${world.teams[granter] ? world.teams[granter].abbr : granter} 픽과 교환)`; }
    if (id.startsWith('P')) { const p = world.players[id]; return p ? `${p.name}` : id; }
    return CBA.pickLabel(world, world.picks[id]);
  }

  function reserve(world, trade, on) {
    for (const tid of trade.teams) {
      for (const pid of trade.assets[tid].players) { const p = world.players[pid]; if (on) p.reservedBy = trade.id; else if (p.reservedBy === trade.id) delete p.reservedBy; }
      for (const kid of trade.assets[tid].picks) { const k = world.picks[kid]; if (on) k.reservedBy = trade.id; else if (k.reservedBy === trade.id) delete k.reservedBy; }
    }
  }

  // User accepts a countered/AI-proposed deal → becomes agreed (AI side re-evaluates at this moment)
  function userAccept(world, tradeId) {
    const t = world.trades[tradeId];
    if (!t || !['countered', 'awaiting-user', 'agreed'].includes(t.status)) return { ok: false, errors: ['수락할 수 없는 상태입니다.'] };
    if (t.expires && (t.expires.season !== world.season || world.day > t.expires.day)) { t.status = 'expired'; reserve(world, t, false); return { ok: false, errors: ['제안 기한이 만료되었습니다.'] }; }
    for (const tid of t.teams) if (tid !== world.userTid) { const d = aiDecision(world, t, tid); if (!d.accept) { t.status = 'withdrawn'; reserve(world, t, false); t.history.push({ day: world.day, actor: tid, action: 'withdraw', note: '상황 변화로 철회' }); return { ok: false, errors: [`${world.teams[tid].abbr}가 상황 변화로 제안을 철회했습니다.`] }; } }
    t.status = 'agreed'; reserve(world, t, true);
    return finalize(world, tradeId);
  }

  // Owner approval (user team) → league re-validation → atomic execution
  function finalize(world, tradeId) {
    const t = world.trades[tradeId];
    if (t.status !== 'agreed') return { ok: false, errors: ['구두 합의 상태가 아닙니다.'] };
    // 1) owner approval for the user's team
    if (t.teams.includes(world.userTid)) {
      const oa = ownerApproval(world, t);
      if (!oa.ok) { t.status = 'owner-rejected'; reserve(world, t, false); t.history.push({ day: world.day, actor: 'owner', action: 'reject', note: oa.reason }); world.decisions.push({ season: world.season, day: world.day, kind: 'trade', text: `구단주 거래 거부: ${oa.reason}` }); return { ok: false, errors: [`구단주 승인 거부: ${oa.reason}`] }; }
    }
    // 2) league validation immediately before execution
    const v = CBA.validateTrade(world, t);
    if (!v.ok) { t.status = 'failed'; reserve(world, t, false); t.history.push({ day: world.day, actor: 'league', action: 'reject', note: v.errors.join(' / ') }); return { ok: false, errors: v.errors }; }
    // 3) atomic execution with rollback
    return execute(world, t);
  }

  function ownerApproval(world, t) {
    const tid = world.userTid; const owner = world.teams[tid].owner;
    const v = CBA.validateTrade(world, t); const rep = v.report[tid]; const r = CBA.rules(world);
    const limit = r.tax + owner.taxTolerance * (r.apron2 - r.tax) * 1.3 + (world.gm.ownerTrust - 50) * 2e5;
    if (rep.post > rep.pre && rep.post > limit) return { ok: false, reason: `페이롤 ${fmtM(rep.post)}이 구단주 예산 한도(약 ${fmtM(limit)})를 넘습니다. 세금 감수 의지가 낮습니다.` };
    return { ok: true };
  }

  function snapshot(world, t) {
    const s = { rosters: {}, players: {}, picks: {}, teams: {} };
    for (const tid of t.teams) { s.rosters[tid] = world.teamRoster[tid].slice(); s.teams[tid] = deepClone({ tpes: world.teams[tid].tpes || [], hardCap: world.teams[tid].hardCap || null }); }
    for (const tid of t.teams) { for (const pid of t.assets[tid].players) s.players[pid] = deepClone({ tid: world.players[pid].tid, birdTid: world.players[pid].birdTid, transactions: world.players[pid].transactions, contract: world.players[pid].contract, tradeRequest: world.players[pid].tradeRequest || null, morale: world.players[pid].morale }); for (const kid of t.assets[tid].picks) s.picks[kid] = deepClone(world.picks[kid]); }
    return s;
  }
  function restore(world, s) {
    for (const tid in s.rosters) world.teamRoster[tid] = s.rosters[tid];
    for (const pid in s.players) Object.assign(world.players[pid], s.players[pid]);
    for (const kid in s.picks) world.picks[kid] = s.picks[kid];
    if (CBA.picksChanged) CBA.picksChanged(world);
    for (const tid in s.teams) Object.assign(world.teams[tid], s.teams[tid]);
  }

  function execute(world, t, opts = {}) {
    if (G.Value.clearBatch) G.Value.clearBatch();
    try { return executeRaw(world, t, opts); } finally { if (G.Value.clearBatch) G.Value.clearBatch(); }
  }
  function executeRaw(world, t, opts = {}) {
    const snap = snapshot(world, t);
    const pre = CBA.validateTrade(world, t).report; // TPE / kicker / hard-cap effects are computed on the pre-trade state
    const cbaNotes = [];
    try {
      for (const from of t.teams) {
        for (const pid of t.assets[from].players) {
          const to = t.dest[pid]; const p = world.players[pid];
          world.teamRoster[from] = world.teamRoster[from].filter(x => x !== pid);
          world.teamRoster[to].push(pid);
          p.tid = to; p.birdTid = to; // Bird rights travel with the player
          p.devFocus = null; p.devFocusFrac = null; p.mentor = null; p.mentorFrac = null; // development plans belong to the club
          if (p.tradeRequest) { p.tradeRequest = null; p.morale = Math.min(100, (p.morale || 50) + 15); if (p.mood) p.mood.promise = 0; }
          if (p.promises) for (const pr of p.promises) if (pr.status === 'open') pr.status = 'void';
          p.transactions.push({ season: world.season, day: world.day, kind: 'trade', from, to, trade: t.id });
          p.acquiredDay = world.day; p.acquiredSeason = world.season; p.lastTradedFrom = { tid: from, season: world.season, day: world.day };
        }
        for (const kid of t.assets[from].picks) {
          world.picks[kid].owner = t.dest[kid]; CBA.picksChanged(world);
          const term = t.terms && t.terms[kid];
          if (term) { const k = world.picks[kid]; k.protection = term.protection; k.chain = term.chain.slice(); k.fallback = term.fallback; k.note = `Top-${term.protection} 보호 (다음 해 Top-${term.chain[0].protection}, 그다음 해 무보호 · 이월 불가 시 2라운드 2장)`; }
          // keep the live draft order in sync (draft-day trades)
          if (world.draft && world.draft.year === world.picks[kid].year) for (const s of world.draft.order) if (s.pickId === kid) s.owner = t.dest[kid];
        }
      }
      // CBA side effects: trade kickers, TPE consumption/creation, first-apron hard cap
      for (const tid of t.teams) {
        const rep = pre[tid]; if (!rep) continue;
        const team = world.teams[tid];
        for (const k of rep.kickers || []) { const add = CBA.applyKicker(world, world.players[k.pid], 1 - ((t.kickerWaive || {})[k.pid] || 0)); if (add) cbaNotes.push(`${world.players[k.pid].name} 트레이드 키커 +${fmtM(add)}`); }
        if (rep.tpeUse) { const x = (team.tpes || []).find(e => e.id === rep.tpeUse.id); if (!x || x.amount + 250000 < rep.tpeUse.amount) throw new Error('TPE 잔액 부족'); x.amount = Math.max(0, x.amount - rep.tpeUse.amount); cbaNotes.push(`${team.abbr} TPE ${fmtM(rep.tpeUse.amount)} 사용`); }
        if (rep.tpeCreate > 250000) { team.tpes = (team.tpes || []).concat([{ id: nextId(world, 'TPE'), amount: rep.tpeCreate, created: { season: world.season, day: world.day }, expires: { season: world.season + 1, day: Math.max(0, world.day) }, from: t.id, aggregated: !!rep.tpeAggregated }]); cbaNotes.push(`${team.abbr} ${rep.tpeAggregated ? '합산 ' : ''}TPE ${fmtM(rep.tpeCreate)} 생성`); }
        if (rep.hardCapTrigger && !(team.hardCap && team.hardCap.season === world.season && team.hardCap.level === 'apron1')) { team.hardCap = { season: world.season, level: 'apron1', reason: '트레이드로 보낸 연봉보다 많이 받음' }; cbaNotes.push(`${team.abbr} 1차 에이프런 하드캡`); }
      }
      // swap rights granted in this deal
      for (const from of t.teams) for (const sid of t.assets[from].swaps || []) {
        const { year, granter } = swapParts(sid), holder = t.dest[sid];
        world.swaps = world.swaps || {};
        const id = nextId(world, 'SWP');
        world.swaps[id] = { id, year, granter, holder, pickA: `K${year}-1-${holder}`, pickB: `K${year}-1-${granter}`, status: 'open', trade: t.id, created: { season: world.season, day: world.day } };
        cbaNotes.push(`${year} 1R 스왑 권리: ${world.teams[holder].abbr} ← ${world.teams[granter].abbr}`);
      }
      if (opts.failAfterApply) throw new Error('test-injected-failure');
      // post-condition invariants
      const errs = G.Validate.rosterIntegrity(world, t.teams);
      if (errs.length) throw new Error(errs.join('; '));
    } catch (e) {
      restore(world, snap);
      t.status = 'failed'; reserve(world, t, false);
      t.history.push({ day: world.day, actor: 'system', action: 'rollback', note: String(e.message || e) });
      ledger(world, 'audit', { what: 'trade-rollback', trade: t.id, error: String(e.message || e) });
      return { ok: false, errors: ['실행 중 오류로 롤백되었습니다: ' + (e.message || e)] };
    }
    reserve(world, t, false);
    t.status = 'executed'; t.executed = { season: world.season, day: world.day };
    t.history.push({ day: world.day, actor: 'league', action: 'executed' });
    const summary = t.teams.map(tid => `${world.teams[tid].abbr} 획득: ${Object.keys(t.dest).filter(id => t.dest[id] === tid).map(id => assetName(world, id)).join(', ') || '없음'}`).join(' | ');
    t.cbaNotes = cbaNotes;
    const summaryFull = summary + (cbaNotes.length ? ` [${cbaNotes.join(', ')}]` : '');
    ledger(world, 'trade', { trade: t.id, ...(t.dumpBy ? { dumpBy: t.dumpBy } : {}), teams: t.teams, assets: deepClone(t.assets), dest: { ...t.dest }, summary, cbaNotes });
    world.history.transactions.push({ season: world.season, day: world.day, kind: 'trade', summary, teams: t.teams });
    news(world, `트레이드 확정 — ${summaryFull}`, { teams: t.teams, tag: 'trade', important: t.teams.includes(world.userTid) });
    for (const a of t.teams) for (const b of t.teams) if (a !== b) world.teams[a].relations[b] = clamp((world.teams[a].relations[b] || 0) + 1, -5, 5);
    if (G.GMNet && t.teams.includes(world.userTid)) for (const a of t.teams) if (a !== world.userTid) G.GMNet.log(world, a, 'trade', `트레이드 성사 (${t.id})`, 0);
    if (G.TradeStory && t.teams.includes(world.userTid)) { try { G.TradeStory.onTrade(world, t); } catch (e) { ledger(world, 'audit', { what: 'trade-story', error: String(e.message || e) }); } }
    if (t.teams.includes(world.userTid)) { world.gm.trades++; world.decisions.push({ season: world.season, day: world.day, kind: 'trade', text: summary }); }
    // cancel other negotiations that involved the same assets
    for (const o of Object.values(world.trades)) if (o.id !== t.id && ['proposed', 'countered', 'awaiting-user', 'agreed', 'draft', 'bid'].includes(o.status)) {
      const ids = Object.keys(o.dest);
      if (ids.some(id => t.dest[id])) { o.status = 'void'; reserve(world, o, false); o.history.push({ day: world.day, actor: 'system', action: 'void', note: '포함 자산이 다른 거래로 이동' }); }
    }
    return { ok: true, summary };
  }

  function userReject(world, tradeId) {
    const t = world.trades[tradeId]; if (!t) return;
    t.status = 'rejected-by-user'; reserve(world, t, false);
    t.history.push({ day: world.day, actor: world.userTid, action: 'reject' });
    if (G.GMNet && t.initiator !== world.userTid) G.GMNet.log(world, t.initiator, 'rejected', '우리가 제안을 거절', -0.25);
  }

  function tickNegotiations(world) {
    for (const t of Object.values(world.trades)) {
      if (['countered', 'awaiting-user', 'agreed'].includes(t.status) && t.expires && (t.expires.season !== world.season || world.day > t.expires.day)) {
        t.status = 'expired'; reserve(world, t, false); t.history.push({ day: world.day, actor: 'system', action: 'expired' });
      }
    }
    // prune old dead trades to keep saves small
    const ids = Object.keys(world.trades);
    if (ids.length > 400) for (const id of ids.slice(0, ids.length - 300)) if (!['agreed', 'countered', 'awaiting-user', 'bid'].includes(world.trades[id].status)) delete world.trades[id];
  }

  // v0.56: tax-weary contenders sell too — v0.57: only off-season or while losing (in season they kept selling the
  // league's best record before the playoffs: champion had the best record 41% → 29%; without fatigue 46%, real 43%)
  function aiSellers(world, tids) {
    const winning = t => { if (world.phase !== 'regular') return false; const st = world.standingsCache && world.standingsCache[t]; return !!st && st.w >= st.l; };
    return tids.filter(t => world.teams[t].strategy !== 'contend' || (CBA.payroll(world, t) > CBA.rules(world).tax && CBA.taxFatigue(world, t) < 0.7 && !winning(t)));
  }
  // ---- AI ↔ AI market (candidate filter → value/fit → legality; bounded search)
  function aiMarket(world, attempts = 1) { return G.Value.batch ? G.Value.batch(() => aiMarketRaw(world, attempts)) : aiMarketRaw(world, attempts); }
  function aiMarketRaw(world, attempts = 1) {
    const rng = G.rngOf(world);
    const tids = Object.keys(world.teams).filter(t => t !== world.userTid);
    let done = 0;
    for (let a = 0; a < attempts; a++) {
      const risk = t => (G.GMNet ? G.GMNet.style(world, t).risk : 0.5);
      const buyers = tids.filter(t => world.teams[t].strategy === 'contend' || (world.teams[t].strategy === 'retool' && rng.chance(0.35 * (0.6 + 0.8 * risk(t)))));
      const sellers = aiSellers(world, tids);
      if (!buyers.length || !sellers.length) return done;
      // GM style decides who picks up the phone: aggressive GMs initiate more, conservative ones less (same number of attempts league-wide)
      const buyer = rng.weighted(buyers, t => 0.4 + risk(t)), sellPool = sellers.filter(s => s !== buyer);
      const seller = sellPool.length ? rng.weighted(sellPool, t => 0.6 + 0.8 * risk(t)) : null;
      if (!seller || seller === buyer) continue;
      let t = buildPackage(world, buyer, seller, rng, { initiator: buyer, allowInvalid: true });
      if (!t) continue;
      // Illegal as a 2-team deal → ask a third team with cap room to broker (absorb salary for a pick)
      if (!CBA.validateTrade(world, t).ok) {
        const b = G.Market ? G.Market.broker(world, t) : null;
        delete world.trades[t.id];
        if (!b) continue;
        t = b;
      }
      let all = t.teams.every(tid => tid === buyer ? aiDecision(world, t, tid).ev.delta > 0 : aiDecision(world, t, tid).accept);
      if (!all && t.teams.length === 2 && G.Market && aiDecision(world, t, buyer).ev.delta > 0) {
        const rb = G.Market.reliefBroker(world, t, seller);
        if (rb) { delete world.trades[t.id]; t = rb; all = true; }
      }
      if (all && t.teams.length === 2 && G.Market) { // a taxpaying side may route a spare contract into a third team's room
        for (const payer of t.teams) { const d = G.Market.dumpLeg(world, t, payer); if (d) { delete world.trades[t.id]; t = d; break; } }
      }
      if (all) {
        t.status = 'agreed';
        const v = CBA.validateTrade(world, t);
        if (v.ok) { const res = execute(world, t); if (res.ok) done++; }
        else { t.status = 'failed'; }
      } else { delete world.trades[t.id]; }
    }
    return done;
  }

  // Buyer targets a useful veteran on the seller (or a given target); offers young players/picks + salary filler until legal & acceptable.
  // opts.allowInvalid: return the best package even if it is not cap-legal (used by the broker).
  function buildPackage(world, buyer, seller, rng, opts = {}) {
    let target;
    if (opts.targetPid) target = world.players[opts.targetPid];
    else {
      const targets = world.teamRoster[seller].map(id => world.players[id]).filter(p => p.contract.type !== 'twoway' && !p.reservedBy && p.age >= (opts.forUser ? 22 : 24) && !(p.injury && p.injury.days > 20) && !(p.lastTradedFrom && p.lastTradedFrom.tid === buyer && p.lastTradedFrom.season === world.season)).map(p => ({ p, o: G.Scouting.obsOvr(world, buyer, p) + (p.tradeRequest && p.tradeRequest.public ? 4 : 0) })).filter(x => x.o >= (opts.forUser ? 70 : 72)).sort((a, b) => b.o - a.o);
      if (!targets.length) return null;
      target = targets[Math.min(targets.length - 1, rng.int(0, opts.forUser ? 4 : 2))].p;
    }
    if (!target || target.tid !== seller) return null;
    const t = newTrade(world, [buyer, seller], opts.initiator || buyer);
    addAsset(world, t, seller, 'player', target.id, buyer);
    const need = CBA.salaryIn(target.contract, world.season);
    const recentlyAcquired = p => p.acquiredSeason === world.season && world.day - (p.acquiredDay || 0) < 60;
    const pool = world.teamRoster[buyer].map(id => world.players[id]).filter(p => p.contract.type !== 'twoway' && !p.reservedBy && !(p.signedSeason === world.season && world.day - (p.signedDay || 0) < 60) && !(p.lastTradedFrom && p.lastTradedFrom.tid === seller && p.lastTradedFrom.season === world.season)).map(p => ({ p, v: G.Value.playerValue(world, buyer, p), sal: CBA.salaryIn(p.contract, world.season) })).sort((a, b) => a.v - b.v);
    let sal = 0;
    const r = CBA.rules(world);
    const buyerPay = CBA.payroll(world, buyer);
    // a buyer holding a large enough TPE (and room under the first apron) absorbs the target without sending salary
    const tpeFit = CBA.tpeList(world, buyer).some(x => x.amount + 250000 >= need) && buyerPay + need <= r.apron1;
    const fillers = tpeFit ? [] : pool.filter(c => c.v <= (opts.richer ? 0.4 : 0.25));
    if (tpeFit && CBA.rosterCounts(world, buyer).standard >= CBA.maxStandard(world)) {
      // roster spot: send back the cheapest low-value body (small salary keeps the TPE route intact)
      const body = pool.filter(c => c.v <= 0.1).sort((a, b) => a.sal - b.sal)[0];
      if (body) { addAsset(world, t, buyer, 'player', body.p.id, seller); sal += body.sal; }
    }
    // Over the first apron after the deal → must send out ≥100% of incoming salary; otherwise ~80% suffices.
    const goal = () => (buyerPay + need - sal > r.apron1 ? need : need * 0.8);
    // the seller must have roster room for the bodies it receives (it sends one back)
    const maxBodies = Math.max(1, Math.min(4, CBA.maxStandard(world) - CBA.rosterCounts(world, seller).standard + t.assets[seller].players.length));
    while (fillers.length && sal < goal()) {
      const gap = goal() - sal;
      fillers.sort((a, b) => Math.abs(a.sal - gap) - Math.abs(b.sal - gap) + (a.v - b.v) * 2e7);
      const c = fillers.shift();
      if (t.assets[buyer].players.length >= 1 && recentlyAcquired(c.p)) continue; // cannot aggregate recently acquired salary
      addAsset(world, t, buyer, 'player', c.p.id, seller); sal += c.sal;
      if (t.assets[buyer].players.length >= maxBodies) break;
    }
    // sweeten with picks until the seller accepts (bounded)
    const picks = Object.values(world.picks).filter(k => k.owner === buyer && !k.used && G.CBA.pickTradable(world, k) && !k.reservedBy && k.year >= world.season && k.year <= world.season + 7).sort((a, b) => G.Value.pickValue(world, buyer, a) - G.Value.pickValue(world, buyer, b));
    const maxPicks = opts.richer ? 6 : 4;
    for (let i = 0; i < maxPicks; i++) {
      const v = CBA.validateTrade(world, t);
      if (!v.ok) {
        if (opts.allowInvalid) return t; delete world.trades[t.id];
        // v0.72 salary-matching retry: the buyer could not send back enough salary with low-value fillers → once more with
        // mid-value fillers (up to 0.4) before giving up
        if (i === 0 && !opts.richer && !opts.noRetry && v.errors.some(e => /받는 연봉|하드캡/.test(e))) return buildPackage(world, buyer, seller, rng, { ...opts, richer: true, noRetry: true, targetPid: target.id });
        return null;
      }
      if (opts.forUser) { if (fairness(world, t, seller).rel >= (USER_TARGET[G.util.tuning(world).ai] ?? USER_TARGET.normal)) return t; } // v0.68: stop sweetening once fair for us
      else { const ds = aiDecision(world, t, seller); if (ds.accept) return t; }
      const k = picks.shift();
      if (!k) {
        // out of picks: offer a first-round swap right in a year the seller would value (buyer projects to decline)
        if (!(t.assets[buyer].swaps || []).length) for (let y = world.season + 2; y <= world.season + 6; y++) {
          const sid = swapId(y, buyer);
          if (swapValue(world, seller, sid) < 0.03) continue;
          addAsset(world, t, buyer, 'swap', sid, seller);
          if (!CBA.validateTrade(world, t).ok) { removeAsset(world, t, buyer, 'swap', sid); continue; }
          break;
        }
        if (!(t.assets[buyer].swaps || []).length) break;
        continue;
      }
      addAsset(world, t, buyer, 'pick', k.id, seller);
      // a buyer trading its own first sometimes protects it (contenders rarely need to)
      if (k.round === 1 && k.original === buyer && k.year > world.season && !k.protection && rng.chance(world.teams[buyer].strategy === 'contend' ? 0.2 : 0.4)) setPickTerms(world, t, k.id, world.teams[buyer].strategy === 'contend' ? 5 : 10);
    }
    const v = CBA.validateTrade(world, t);
    if (!v.ok && !opts.allowInvalid) { delete world.trades[t.id]; return null; }
    return t;
  }

  // v0.67 win-now view of a trade for one club, through its own scouts. v0.73: weighted like the engine's team rating
  // (top player 0.20 … 10th 0.02, empty slots count as 55) — the v0.67 flat top-8 average called "76 out, 73 + 70 in" even,
  // and the fun test's contending GM lost 9.3 ± 4.2 wins over two seasons accepting such deals. `flat` keeps the old view.
  const ROT_W = [0.2, 0.17, 0.15, 0.13, 0.11, 0.08, 0.06, 0.05, 0.03, 0.02];
  function rotationDelta(world, trade, tid, opts = {}) {
    const ids = new Set(world.teamRoster[tid] || []);
    for (const id of Object.keys(trade.dest)) if (id.startsWith('P')) { if (trade.dest[id] === tid) ids.add(id); else if (trade.assets[tid] && trade.assets[tid].players.includes(id)) ids.delete(id); }
    const ovrs = set => [...set].map(id => world.players[id]).filter(p => p && p.attrs && !(p.contract && p.contract.type === 'twoway')).map(p => p.tid === tid ? P0(p) : G.Scouting.obsOvr(world, tid, p)).sort((a, b) => b - a);
    const wtd = a => ROT_W.reduce((t, w, i) => t + w * (a[i] != null ? a[i] : 55), 0) / ROT_W.reduce((x, y) => x + y, 0);
    const flat8 = a => { const x = a.slice(0, 8); return x.reduce((s, y) => s + y, 0) / Math.max(1, x.length); };
    const A = ovrs(new Set(world.teamRoster[tid] || [])), B = ovrs(ids);
    const out = { before: wtd(A), after: wtd(B), delta: wtd(B) - wtd(A), flat: flat8(B) - flat8(A), topBefore: A[0] || 0, topAfter: B[0] || 0 };
    // v0.73 the engine's own view (opts.engine): rebuild the coach's rotation with and without the trade and add up what
    // the game plays on — minutes-weighted OVR, lineup fit (spacing / creator / rim protector / rebounding) and lost
    // continuity, all in OVR points through the game's own edge constants. The fun test showed why: OKC took Austin
    // Reaves (81) for Chet Holmgren (81) — even on every OVR view, but it left the rotation without a rim protector.
    if (opts.engine && G.Match && G.Match.rosterView) {
      const a = G.Match.rosterView(world, tid, world.teamRoster[tid] || []), b = G.Match.rosterView(world, tid, [...ids]);
      const st = (world.standingsCache || {})[tid], gp = st ? st.w + st.l : 0, fade = world.phase === 'regular' ? Math.max(0.5, 1 - gp / 82) : 1;
      const str = b.str - a.str, fit = (b.fit - a.fit) * G.Match.EQ.fit, cont = (b.cont - a.cont) * fade * G.Match.EQ.chem;
      out.engine = { str, fit, cont, total: str + fit + cont, fitBefore: a.fit, fitAfter: b.fit, contBefore: a.cont, contAfter: b.cont };
    }
    return out;
  }
  const P0 = p => G.Players.ovrOf(p.attrs);
  // v0.68 calls to the user stop adding sweeteners once the deal reaches this share of what we give, through our scouts'
  // eyes (design values by the AI-negotiation setting). v0.67 sweetened until our side "would accept" with the AI margin, so
  // the fun test saw calls at +25~45% in our favour.
  const USER_TARGET = { easy: 0.08, normal: -0.04, hard: -0.1 };
  // v0.68 one scale for "how fair is this for us": the value gap over the bigger side, floored at 0.3 (about a 90th-percentile
  // player's surplus value; the median player is ~0.02). v0.66~0.67 floored at 0.2 over what we give, which turned small gaps
  // between near-zero role-player values into "+45%".
  const FAIR_FLOOR = 0.3;
  function fairness(world, trade, tid) { const e = evaluate(world, trade, tid); return { ...e, rel: e.delta / Math.max(FAIR_FLOOR, e.outVal, e.inVal) }; }
  const USER_LOWBALL = 0.15; // design value: real calls start a little below fair
  // AI occasionally sends the user an offer (inbox, with expiry).
  function aiOfferToUser(world) {
    const rng = G.rngOf(world);
    const u = world.userTid;
    const others = Object.keys(world.teams).filter(t => t !== u);
    const buyer = G.GMNet ? rng.weighted(others, x => G.GMNet.callWeight(world, x)) : rng.pick(others); // aggressive GMs with good relations call more
    const t = buildPackage(world, buyer, u, rng, { initiator: buyer, forUser: true }); // v0.67: wider target list (age 22+, observed 70+, any of the top 5)
    if (!t) return null;
    const d = aiDecision(world, t, buyer);
    if (!d.accept) { delete world.trades[t.id]; return null; } // v0.78: was delta < −0.02, so ~30% of calls were below the caller's own line and got withdrawn the moment we accepted
    // v0.66: buildPackage hands back its last try even when our side would never take it; the v0.65 fun test found every
    // call to us was a lowball (our-scouts value −0.37 ~ −0.94). A call now has to be within USER_LOWBALL of fair for us.
    if (fairness(world, t, u).rel < -USER_LOWBALL) { delete world.trades[t.id]; return null; }
    t.status = 'awaiting-user'; t.expires = { season: world.season, day: world.day + 3 };
    t.history.push({ day: world.day, actor: buyer, action: 'propose' });
    reserve(world, t, true);
    world.inbox.push({ id: nextId(world, 'I'), kind: 'trade-offer', trade: t.id, text: `${world.teams[buyer].name}의 트레이드 제안 도착 (만료: ${G.Season.dateOf(world, t.expires.day)})`, stop: !!world.settings.notify.offers, day: world.day, season: world.season });
    return t;
  }

  // v0.73 "why is this trade blocked and how to fix it": one entry per problem, with fixes that were checked against the
  // validator itself on a copy of the trade (a suggested player really clears that team's salary error). Pure — the trade
  // and the world are not changed. Fix shapes: { text, add: { id, from, to } } | { text, remove: id } | { text }.
  function unblock(world, trade) {
    const v = CBA.validateTrade(world, trade); if (v.ok) return [];
    const out = [], fmtM = x => '$' + (x / 1e6).toFixed(2) + 'M', abbr = t => world.teams[t].abbr;
    const copy = () => ({ ...trade, id: '_unblock', assets: Object.fromEntries(Object.entries(trade.assets).map(([k, a]) => [k, { players: a.players.slice(), picks: a.picks.slice(), swaps: (a.swaps || []).slice() }])), dest: { ...trade.dest }, terms: { ...(trade.terms || {}) } });
    const teamErr = (vv, tid) => vv.errors.filter(e => e.startsWith(abbr(tid) + ':'));
    const SAL = /받는 연봉|하드캡|에이프런\(/, used = new Set(Object.keys(trade.dest));
    for (const tid of trade.teams) {
      const errs = teamErr(v, tid); if (!errs.length) continue;
      const rep = v.report[tid] || {};
      const sal = errs.filter(e => SAL.test(e) && !/합산|7년/.test(e));
      if (sal.length) {
        const fixes = [];
        // the club sending tid the most salary is where an extra outgoing player would go
        const into = Object.keys(trade.dest).filter(id => id.startsWith('P') && trade.dest[id] === tid);
        const fromSal = {}; for (const id of into) { const f = world.players[id].tid; fromSal[f] = (fromSal[f] || 0) + CBA.salaryIn(world.players[id].contract, world.season); }
        const partner = Object.keys(fromSal).sort((a, b) => fromSal[b] - fromSal[a])[0] || trade.teams.find(x => x !== tid);
        const cands = (world.teamRoster[tid] || []).map(id => world.players[id]).filter(p => p && !used.has(p.id) && p.contract.type !== 'twoway' && !p.reservedBy && CBA.salaryIn(p.contract, world.season) > 0)
          .map(p => ({ p, sal: CBA.salaryIn(p.contract, world.season), val: G.Value.playerValue(world, tid, p) })).sort((a, b) => a.val - b.val).slice(0, 20);
        for (const c of cands) {
          if (fixes.filter(f => f.add).length >= 3) break;
          const t2 = copy(); t2.assets[tid].players.push(c.p.id); t2.dest[c.p.id] = partner;
          const v2 = CBA.validateTrade(world, t2);
          if (!teamErr(v2, tid).some(e => SAL.test(e)) && !teamErr(v2, partner).some(e => SAL.test(e) || /로스터/.test(e))) fixes.push({ text: `${abbr(tid)}가 ${c.p.name}(${fmtM(c.sal)})도 ${abbr(partner)}에 보내기`, add: { id: c.p.id, from: tid, to: partner } });
        }
        for (const id of into) {
          if (fixes.filter(f => f.remove).length >= 2) break;
          const t2 = copy(); const f = world.players[id].tid; t2.assets[f].players = t2.assets[f].players.filter(x => x !== id); delete t2.dest[id];
          if (!Object.keys(t2.dest).length) continue;
          if (!teamErr(CBA.validateTrade(world, t2), tid).some(e => SAL.test(e))) fixes.push({ text: `${abbr(tid)}가 받는 ${world.players[id].name}(${fmtM(CBA.salaryIn(world.players[id].contract, world.season))}) 빼기`, remove: id });
        }
        if (trade.teams.length === 2) fixes.push({ text: '캡 여유가 있는 제3 구단이 연봉을 흡수하는 3구단 중개 요청(아래 버튼)' });
        const gap = rep.allowedIn != null && rep.inn > rep.allowedIn ? `받는 연봉이 허용치보다 ${fmtM(rep.inn - rep.allowedIn)} 많음` : rep.post ? `거래 후 페이롤 ${fmtM(rep.post)}` : '';
        out.push({ tid, kind: 'salary', problem: `${abbr(tid)} 연봉 규정: ${gap}`, fixes });
      }
      if (errs.some(e => /합산/.test(e))) out.push({ tid, kind: 'aggregate', problem: `${abbr(tid)}는 2차 에이프런 위라 여러 선수를 묶어 연봉을 맞출 수 없음`, fixes: [{ text: `${abbr(tid)}가 보내는 선수를 1명으로 줄이고, 받는 연봉을 그 선수 연봉 이하로` }] });
      if (errs.some(e => /7년 뒤/.test(e))) out.push({ tid, kind: 'pick7', problem: `${abbr(tid)}는 2차 에이프런 위라 7년 뒤 1라운드 픽을 보낼 수 없음`, fixes: trade.assets[tid].picks.filter(k => world.picks[k].year === world.season + 7).map(k => ({ text: `${assetName(world, k)} 빼기`, remove: k })) });
      if (errs.some(e => /정규 로스터/.test(e))) {
        const n = (rep.postStd || 0) - CBA.maxStandard(world);
        const cheap = (world.teamRoster[tid] || []).map(id => world.players[id]).filter(p => p && !used.has(p.id) && p.contract.type !== 'twoway').sort((a, b) => CBA.salaryIn(a.contract, world.season) - CBA.salaryIn(b.contract, world.season)).slice(0, 2);
        out.push({ tid, kind: 'roster', problem: `${abbr(tid)} 거래 후 정규 로스터 ${rep.postStd}명 — ${n}명 초과`, fixes: [{ text: `${abbr(tid)}가 받는 선수를 ${n}명 줄이거나, 거래 전에 방출(로스터 화면)` }].concat(tid === world.userTid ? cheap.map(p => ({ text: `방출 후보: ${p.name}(${fmtM(CBA.salaryIn(p.contract, world.season))})` })) : []) });
      }
      const stp = errs.find(e => /Stepien/.test(e)); if (stp) out.push({ tid, kind: 'stepien', problem: `${abbr(tid)}: ${stp.slice(abbr(tid).length + 2)}`, fixes: [{ text: '다른 해의 1라운드 픽으로 바꾸거나, 픽 대신 1라운드 스왑 권리를 주기' }] });
    }
    // asset-level problems (no team prefix)
    const tag = e => trade.teams.some(t => e.startsWith(abbr(t) + ':'));
    for (const e of v.errors.filter(x => !tag(x))) {
      const hint = /스왑이 걸린 픽|조건부 지명권/.test(e) ? '이 픽은 정산 전까지 못 보냄 — 빼고 다른 픽으로' : /계약 직후|2개월|트레이드로 영입/.test(e) ? '날짜가 지나면 가능 — 기다리거나 이 선수를 빼기' : /예약/.test(e) ? '다른 거래에 묶여 있음 — 그 거래가 끝난 뒤 가능' : /같은 시즌에 트레이드로 내보/.test(e) ? '같은 시즌에는 원래 팀으로 되돌려 보낼 수 없음' : null;
      out.push({ tid: null, kind: 'asset', problem: e, fixes: hint ? [{ text: hint }] : [] });
    }
    return out;
  }
  G.Trade = { unblock, marketValue, fairness, FAIR_FLOOR, rotationDelta, isCornerstone, CORNER, aiSellers, setPickTerms, swapValue, swapId, swapParts, newTrade, addAsset, removeAsset, evaluate, aiDecision, proposeTrade, counterOffer, userAccept, userReject, finalize, execute, tickNegotiations, aiMarket, buildPackage, aiOfferToUser, assetName, reserve, feedback, MARGIN };
})(globalThis.NBAGM = globalThis.NBAGM || {});
