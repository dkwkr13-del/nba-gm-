// Trade market layer: trade blocks, counterpart asks, 3-team brokering, deadline auctions (competitive bidding), draft-day pick trades.
// Built on top of G.Trade (reservation, expiry, CBA re-validation, atomic execution). Nothing here moves assets except via G.Trade.execute.
(function (G) {
  'use strict';
  const { clamp, ledger, news, nextId, fmtM } = G.util;
  const CBA = G.CBA;
  const T = G.Trade;

  // ------------------------------------------------------------ trade blocks
  // AI blocks reflect strategy: rebuilders shop veterans, contenders shop negative-value contracts / spare parts.
  function updateAIBlocks(world) {
    for (const tid of Object.keys(world.teams)) {
      if (tid === world.userTid) continue;
      const t = world.teams[tid];
      const ps = world.teamRoster[tid].map(id => world.players[id]).filter(p => p.contract.type !== 'twoway');
      let cands;
      if (t.strategy === 'rebuild') cands = ps.filter(p => p.age >= 27 && G.Scouting.obsOvr(world, tid, p) >= 70).sort((a, b) => b.age - a.age);
      else if (t.strategy === 'contend') cands = ps.map(p => ({ p, v: G.Value.playerValue(world, tid, p) })).filter(x => x.v < 0 && CBA.salaryIn(x.p.contract, world.season) > 4e6).sort((a, b) => a.v - b.v).map(x => x.p);
      else cands = ps.map(p => ({ p, v: G.Value.playerValue(world, tid, p) })).sort((a, b) => a.v - b.v).slice(0, 4).map(x => x.p).filter(p => CBA.salaryIn(p.contract, world.season) > 3e6);
      t.tradeBlock = cands.slice(0, 3).map(p => p.id);
    }
  }
  function toggleUserBlock(world, pid) {
    const t = world.teams[world.userTid];
    t.tradeBlock = t.tradeBlock || [];
    if (t.tradeBlock.includes(pid)) t.tradeBlock = t.tradeBlock.filter(x => x !== pid);
    else t.tradeBlock.push(pid);
    return t.tradeBlock.includes(pid);
  }
  function leagueBlock(world) {
    const out = [];
    for (const tid of Object.keys(world.teams)) for (const pid of (world.teams[tid].tradeBlock || [])) { const p = world.players[pid]; if (p && p.tid === tid) out.push({ tid, pid }); }
    return out;
  }

  // ------------------------------------------------------------ counterpart ask ("what would you want for X?")
  // Seller names a package from the buyer's assets that it would accept: closes the value gap with the smallest sufficient asset,
  // then fixes salary matching with low-value filler. Limited to 3 asks per team per day.
  function ask(world, sellerTid, pid, buyerTid) {
    const seller = world.teams[sellerTid];
    seller.asksToday = seller.asksToday && seller.asksToday.day === world.day ? seller.asksToday : { day: world.day, n: 0 };
    if (seller.asksToday.n >= 3) return { ok: false, errors: [`${seller.abbr}: 오늘은 더 이상 요구안을 제시하지 않겠다는 입장입니다.`] };
    seller.asksToday.n++;
    const p = world.players[pid];
    if (!p || p.tid !== sellerTid) return { ok: false, errors: ['해당 구단 소속 선수가 아닙니다.'] };
    if (p.reservedBy) return { ok: false, errors: [`${p.name}은(는) 다른 협상에 묶여 있습니다.`] };
    const t = T.newTrade(world, [buyerTid, sellerTid], buyerTid);
    T.addAsset(world, t, sellerTid, 'player', pid, buyerTid);
    const used = new Set([pid]);
    const buyerAssets = () => {
      const out = [];
      for (const id of world.teamRoster[buyerTid]) { const q = world.players[id]; if (!used.has(id) && q.contract.type !== 'twoway' && !q.reservedBy) out.push({ id, kind: 'player', sv: G.Value.playerValue(world, sellerTid, q), sal: CBA.salaryIn(q.contract, world.season) }); }
      for (const k of Object.values(world.picks)) if (k.owner === buyerTid && !k.used && G.CBA.pickTradable(world, k) && !k.reservedBy && k.year >= world.season && k.year <= world.season + 7 && !used.has(k.id)) out.push({ id: k.id, kind: 'pick', sv: G.Value.pickValue(world, sellerTid, k), sal: 0 });
      return out;
    };
    const premium = 0.03; // sellers open a little above their walk-away point
    for (let step = 0; step < 6; step++) {
      const d = T.aiDecision(world, t, sellerTid);
      const gap = d.margin + premium - d.ev.delta;
      const v = CBA.validateTrade(world, t);
      if (gap <= 0 && v.ok) break;
      if (gap > 0) {
        const c = buyerAssets().filter(a => a.sv > 0).sort((a, b) => a.sv - b.sv);
        const pick = c.find(a => a.sv >= gap) || c[c.length - 1];
        if (!pick) break;
        T.addAsset(world, t, buyerTid, pick.kind, pick.id, sellerTid); used.add(pick.id);
        continue;
      }
      // value is fine but salary matching fails → add the lowest-value salary that helps the buyer match
      const rep = v.report[buyerTid];
      if (rep && rep.allowedIn != null && rep.inn > rep.allowedIn) {
        const need = rep.inn - rep.allowedIn;
        const f = buyerAssets().filter(a => a.kind === 'player' && a.sal > 0).sort((a, b) => (Math.abs(a.sal - need) - Math.abs(b.sal - need)) / 1e7 + (a.sv - b.sv) * -2)[0];
        if (!f) break;
        T.addAsset(world, t, buyerTid, 'player', f.id, sellerTid); used.add(f.id);
      } else break;
    }
    const v = CBA.validateTrade(world, t);
    const d = T.aiDecision(world, t, sellerTid);
    if (!v.ok || !d.accept) { delete world.trades[t.id]; return { ok: false, errors: [v.ok ? `${seller.abbr}가 제시할 수 있는 현실적인 요구안을 찾지 못했습니다 (가치 차이가 너무 큼).` : `요구안이 규정을 통과하지 못했습니다: ${v.errors[0]}`] }; }
    t.status = 'countered'; t.counterBy = sellerTid; t.ask = true;
    t.expires = { season: world.season, day: Math.max(0, world.day) + 2 };
    t.history.push({ day: world.day, actor: sellerTid, action: 'ask', note: `${p.name} 대가로 요구` });
    return { ok: true, trade: t };
  }

  // ------------------------------------------------------------ v0.74 "맞춰 보기": several packages the seller would take for one player
  // Each style fills the value gap from a different pool (picks first / veteran players / young players). The seller is
  // asked once (shares the 3-a-day ask limit) and every package is built just above its walk-away point plus a small
  // premium, so a match reads "likely" rather than revealing the exact internal number. Trades are not registered.
  const FIT_STYLES = [
    { key: 'picks', label: '픽 중심', pool: a => a.kind === 'pick' },
    { key: 'vets', label: '선수 중심', pool: a => a.kind === 'player' && a.age >= 24 },
    { key: 'young', label: '유망주 중심', pool: a => a.kind === 'player' && a.age <= 23 }
  ];
  function fitPackages(world, pid, buyerTid, opts = {}) {
    const p = world.players[pid];
    if (!p || p.tid === buyerTid) return { ok: false, errors: ['상대 구단 소속 선수를 골라야 합니다.'] };
    const sellerTid = p.tid, seller = world.teams[sellerTid];
    if (p.reservedBy) return { ok: false, errors: [`${p.name}은(는) 다른 협상에 묶여 있습니다.`] };
    if (!opts.free) {
      seller.asksToday = seller.asksToday && seller.asksToday.day === world.day ? seller.asksToday : { day: world.day, n: 0 };
      if (seller.asksToday.n >= 3) return { ok: false, errors: [`${seller.abbr}: 오늘은 더 이상 요구안을 제시하지 않겠다는 입장입니다.`] };
      seller.asksToday.n++;
    }
    const premium = 0.015;
    const pool = [];
    for (const id of world.teamRoster[buyerTid]) { const q = world.players[id]; if (q.contract.type !== 'twoway' && !q.reservedBy && !(q.signedSeason === world.season && world.day - (q.signedDay || 0) < 60)) pool.push({ id, kind: 'player', age: q.age, sv: G.Value.playerValue(world, sellerTid, q), bv: G.Value.playerValue(world, buyerTid, q), sal: CBA.salaryIn(q.contract, world.season) }); }
    for (const k of Object.values(world.picks)) if (k.owner === buyerTid && !k.used && CBA.pickTradable(world, k) && !k.reservedBy && k.year >= world.season && k.year <= world.season + 7) pool.push({ id: k.id, kind: 'pick', sv: G.Value.pickValue(world, sellerTid, k), bv: G.Value.pickValue(world, buyerTid, k), sal: 0 });
    // never pay with something we value above the player we are getting (keeps a core player out of a role-player deal)
    const tv = Math.max(0.05, G.Value.playerValue(world, buyerTid, p)) * 1.1, affordable = a => a.bv <= tv;
    const out = [], seen = new Set();
    const record = (t, st, via) => {
      const v = CBA.validateTrade(world, t);
      const ids = Object.keys(t.dest).filter(id => id !== pid && (id.startsWith('P') ? world.players[id].tid : (world.picks[id] || {}).owner) === buyerTid).sort();
      const back = Object.keys(t.dest).filter(id => id !== pid && t.dest[id] === buyerTid);
      const key = ids.join(',') + '|' + (via || '');
      if (seen.has(key)) return; seen.add(key);
      const our = T.fairness(world, t, buyerTid), rot = T.rotationDelta(world, t, buyerTid, { engine: true }), rep = v.report[buyerTid];
      // a package that costs us more than the incoming player is worth (salary forced a core player in) is not shown
      if (our.rel <= -1) return;
      const nPick = ids.filter(id => !id.startsWith('P')).length, nPl = ids.length - nPick;
      const tags = [st.label];
      if (via) tags.push(`3구단 · ${world.teams[via].abbr} 연봉 흡수`);
      if (our.rel <= -0.15) tags.push('출혈 큼'); else if (our.rel >= 0.05) tags.push('우리에게 유리');
      tags.push(nPick && nPl ? '선수+픽' : nPick ? '픽만' : '선수만');
      out.push({ style: st.key, label: st.label, tags, teams: t.teams.slice(), via: via || null, assets: Object.fromEntries(Object.entries(t.dest)), give: ids, back, ourRel: our.rel, ourDelta: our.delta, engine: rot.engine ? rot.engine.total : rot.delta, payroll: rep ? rep.post - rep.pre : 0 });
    };
    for (const st of FIT_STYLES) {
      const t = T.newTrade(world, [buyerTid, sellerTid], buyerTid);
      T.addAsset(world, t, sellerTid, 'player', pid, buyerTid);
      const used = new Set([pid]);
      const add = a => { T.addAsset(world, t, buyerTid, a.kind, a.id, sellerTid); used.add(a.id); };
      let ok = false;
      for (let step = 0; step < 10; step++) {
        const d = T.aiDecision(world, t, sellerTid), v = CBA.validateTrade(world, t);
        const gap = d.margin + premium - d.ev.delta;
        if (gap <= 0 && v.ok) { ok = true; break; }
        const free = pool.filter(a => !used.has(a.id));
        const rep = v.report[buyerTid];
        if (!v.ok && rep && rep.allowedIn != null && rep.inn > rep.allowedIn) {
          // salary first: a contract near the shortfall that we value least (we keep our core; the value gap is closed below)
          const need = rep.inn - rep.allowedIn, cost = a => (a.sal > need * 1.25 ? (a.sal - need) / need * 2 : Math.max(0, need - a.sal) / need) + Math.max(0, a.bv) * 3 - (st.pool(a) ? 0.3 : 0); // overshoot breaks the seller's own matching; undershoot is filled next step
          const f = free.filter(a => a.kind === 'player' && a.sal > 0).sort((a, b) => cost(a) - cost(b))[0];
          if (!f) break; add(f); continue;
        }
        if (!v.ok) break;
        // value gap: within the style's pool, the asset that covers the gap at the lowest cost to us (else the biggest one)
        const c = free.filter(a => a.sv > 0 && st.pool(a) && affordable(a)), any = c.length ? c : free.filter(a => a.sv > 0 && affordable(a));
        const cover = any.filter(a => a.sv >= gap).sort((a, b) => a.bv - b.bv);
        const pick = cover[0] || any.sort((a, b) => b.sv - a.sv)[0];
        if (!pick) break; add(pick);
      }
      const n0 = out.length;
      if (ok && CBA.validateTrade(world, t).ok) record(t, st);
      delete world.trades[t.id];
      // v0.75: no usable 2-team package (usually the buyer cannot match a big salary without a core player) → pay the
      // seller in this style's value assets only and let a club with cap room / a TPE absorb our outgoing salary
      if (out.length === n0 && !opts.no3) {
        const t2 = T.newTrade(world, [buyerTid, sellerTid], buyerTid);
        T.addAsset(world, t2, sellerTid, 'player', pid, buyerTid);
        const used2 = new Set([pid]);
        for (let step = 0; step < 6; step++) {
          const d = T.aiDecision(world, t2, sellerTid), gap = d.margin + premium - d.ev.delta;
          if (gap <= 0) break;
          const free = pool.filter(a => !used2.has(a.id) && a.sv > 0 && st.pool(a) && affordable(a)), cover = free.filter(a => a.sv >= gap).sort((a, b) => a.bv - b.bv);
          const pick = cover[0] || free.sort((a, b) => b.sv - a.sv)[0];
          if (!pick) break;
          T.addAsset(world, t2, buyerTid, pick.kind, pick.id, sellerTid); used2.add(pick.id);
        }
        const b = T.aiDecision(world, t2, sellerTid).accept ? broker(world, t2, { hardCapByMatch: true }) : null;
        delete world.trades[t2.id];
        if (b) { if (CBA.validateTrade(world, b).ok && T.aiDecision(world, b, sellerTid).accept) record(b, st, b.brokeredBy); delete world.trades[b.id]; }
      }
    }
    if (!out.length) return { ok: false, errors: [`${seller.abbr}가 받아들일 만한 조합을 찾지 못했습니다 (가치 차이가 너무 크거나 연봉을 맞출 자산이 없음).`] };
    return { ok: true, pid, seller: sellerTid, packages: out };
  }

  // ------------------------------------------------------------ broker: turn an illegal 2-team deal into a legal 3-team deal
  // For each team receiving too much salary, route one of its low-value contracts to a third team with cap room;
  // that team is paid with the routing team's second-round pick(s). Returns a new trade (not proposed) or null.
  function broker(world, trade, opts = {}) {
    if (trade.teams.length !== 2) return null;
    const r = CBA.rules(world);
    const maxStd = CBA.maxStandard(world);
    const problems = (t) => { const v = CBA.validateTrade(world, t); const out = []; for (const tid of t.teams) { const x = v.report[tid]; if (!x) continue; if (x.postStd > maxStd) out.push({ tid, kind: 'roster' }); else if (x.allowedIn != null && x.inn > x.allowedIn + 1) out.push({ tid, kind: 'salary', need: x.inn - x.allowedIn }); } return { v, out }; };
    const p0 = problems(trade);
    if (!p0.out.length) return null;
    // problems a third team cannot solve
    // (v0.75 opts.hardCapByMatch: "receiving more than it sends hard-caps it at the first apron" is fixed by the salary we route out)
    if (p0.v.errors.some(e => /Stepien|2차 에이프런|하드캡|예약|소유|재영입|2개월/.test(e) && !(opts.hardCapByMatch && /보내는 연봉보다 많이 받으면/.test(e)))) return null;
    // third teams: cap room, or a usable TPE (2023-CBA style salary absorption) while under the first apron
    const tpeRoom = t => CBA.payroll(world, t) <= r.apron1 - 3e6 ? CBA.tpeList(world, t).reduce((m, x) => Math.max(m, x.amount), 0) : 0;
    const absorb = t => Math.max(r.cap - CBA.payroll(world, t), tpeRoom(t));
    const thirds = Object.keys(world.teams).filter(t => !trade.teams.includes(t) && t !== (opts.exclude || '') && absorb(t) > 2e6 && (t !== world.userTid || opts.allowUser))
      .sort((a, b) => absorb(b) - absorb(a)).slice(0, 8);
    for (const C of thirds) {
      const t = T.newTrade(world, trade.teams.concat([C]), trade.initiator);
      // a third team with a full roster sends back its cheapest low-value player (keeps everyone within roster limits)
      const backBody = () => { const b = world.teamRoster[C].map(id => world.players[id]).filter(p => p.contract.type !== 'twoway' && !p.reservedBy && !t.dest[p.id] && CBA.salaryIn(p.contract, world.season) <= 3.5e6).map(p => ({ p, v: G.Value.playerValue(world, C, p) })).sort((a, b) => a.v - b.v)[0]; return b ? b.p : null; };
      const cap = () => maxStd - CBA.rosterCounts(world, C).standard + t.assets[C].players.length - Object.keys(t.dest).filter(id => id.startsWith('P') && t.dest[id] === C).length + 1;
      for (const from of trade.teams) { for (const id of trade.assets[from].players) T.addAsset(world, t, from, 'player', id, trade.dest[id]); for (const id of trade.assets[from].picks) T.addAsset(world, t, from, 'pick', id, trade.dest[id]); }
      const used = new Set(Object.keys(t.dest));
      const room = () => absorb(C) - ((CBA.validateTrade(world, t).report[C] || { inn: 0 }).inn);
      let ok = true, payer = null;
      for (let iter = 0; iter < 4 && ok; iter++) {
        const pr = problems(t);
        const prob = pr.out.find(x => x.tid !== C);
        if (!prob) break;
        const X = prob.tid;
        if (prob.kind === 'roster') {
          // redirect the least valuable player headed to X onto C
          const inc = Object.keys(t.dest).filter(id => id.startsWith('P') && t.dest[id] === X).map(id => ({ id, v: G.Value.playerValue(world, X, world.players[id]), sal: CBA.salaryIn(world.players[id].contract, world.season), from: world.players[id].tid }))
            .filter(c => c.sal <= room() && cap() > 0).sort((a, b) => a.v - b.v)[0];
          if (!inc) { ok = false; break; }
          t.dest[inc.id] = C; payer = payer || inc.from;
        } else {
          const cand = world.teamRoster[X].map(id => world.players[id]).filter(p => !used.has(p.id) && p.contract.type !== 'twoway' && !p.reservedBy && !(p.acquiredSeason === world.season && world.day - (p.acquiredDay || 0) < 60))
            .map(p => ({ p, sal: CBA.salaryIn(p.contract, world.season), v: G.Value.playerValue(world, X, p) }))
            .filter(c => c.sal >= prob.need * 0.55 && c.sal <= room() && cap() > 0 && c.v < 0.12).sort((a, b) => a.v - b.v || a.sal - b.sal)[0];
          if (!cand) { ok = false; break; }
          T.addAsset(world, t, X, 'player', cand.p.id, C); used.add(cand.p.id); payer = payer || X;
        }
      }
      if (ok && CBA.rosterCounts(world, C).standard - t.assets[C].players.length + Object.keys(t.dest).filter(id => id.startsWith('P') && t.dest[id] === C).length > maxStd) {
        const body = backBody(); const recv = trade.teams.find(x => Object.keys(t.dest).some(id => t.dest[id] === C && (t.assets[x].players.includes(id))));
        if (body && recv) T.addAsset(world, t, C, 'player', body.id, recv); else ok = false;
      }
      if (!ok || problems(t).out.length) { delete world.trades[t.id]; continue; }
      // pay the broker with the payer's second-round picks (max 3)
      const seconds = Object.values(world.picks).filter(k => k.owner === payer && !k.used && G.CBA.pickTradable(world, k) && !k.reservedBy && k.round === 2 && k.year >= world.season && k.year <= world.season + 7 && !used.has(k.id)).sort((a, b) => a.year - b.year);
      for (let i = 0; i < 3 && !T.aiDecision(world, t, C).accept; i++) { const k = seconds.shift(); if (!k) break; T.addAsset(world, t, payer, 'pick', k.id, C); used.add(k.id); }
      if ((C === world.userTid || T.aiDecision(world, t, C).accept) && CBA.validateTrade(world, t).ok) {
        t.brokeredBy = C; t.history.push({ day: world.day, actor: C, action: 'broker', note: `${world.teams[C].abbr}가 연봉·로스터 흡수로 3구단 거래 중개` });
        return t;
      }
      delete world.trades[t.id];
    }
    return null;
  }

  // Relief broker: the 2-team deal is legal but the seller balks at the filler contracts it would absorb.
  // A third team with room/TPE takes the least wanted filler (paid with the buyer's 2nd-round picks).
  function reliefBroker(world, trade, seller) {
    if (trade.teams.length !== 2) return null;
    const buyer = trade.teams.find(t => t !== seller);
    const fillers = trade.assets[buyer].players.filter(id => trade.dest[id] === seller).map(id => ({ id, v: G.Value.playerValue(world, seller, world.players[id]), sal: CBA.salaryIn(world.players[id].contract, world.season) })).filter(x => x.v < 0.02).sort((a, b) => a.v - b.v);
    if (!fillers.length) return null;
    const r = CBA.rules(world), maxStd = CBA.maxStandard(world);
    const absorb = t => Math.max(r.cap - CBA.payroll(world, t), CBA.payroll(world, t) <= r.apron1 - 3e6 ? CBA.tpeList(world, t).reduce((m, x) => Math.max(m, x.amount), 0) : 0);
    const thirds = Object.keys(world.teams).filter(t => !trade.teams.includes(t) && t !== world.userTid).filter(t => absorb(t) >= fillers[0].sal).sort((a, b) => absorb(b) - absorb(a)).slice(0, 6);
    for (const C of thirds) {
      const t = T.newTrade(world, trade.teams.concat([C]), trade.initiator);
      for (const from of trade.teams) { for (const id of trade.assets[from].players) T.addAsset(world, t, from, 'player', id, trade.dest[id]); for (const id of trade.assets[from].picks) T.addAsset(world, t, from, 'pick', id, trade.dest[id]); }
      t.dest[fillers[0].id] = C;
      if (CBA.rosterCounts(world, C).standard >= maxStd) { const b = world.teamRoster[C].map(id => world.players[id]).filter(p => p.contract.type !== 'twoway' && !p.reservedBy && CBA.salaryIn(p.contract, world.season) <= 3.5e6).sort((a, c) => G.Value.playerValue(world, C, a) - G.Value.playerValue(world, C, c))[0]; if (!b) { delete world.trades[t.id]; continue; } T.addAsset(world, t, C, 'player', b.id, buyer); }
      const seconds = Object.values(world.picks).filter(k => k.owner === buyer && !k.used && G.CBA.pickTradable(world, k) && !k.reservedBy && k.round === 2 && k.year >= world.season && k.year <= world.season + 7 && !t.dest[k.id]).sort((a, b) => a.year - b.year);
      for (let i = 0; i < 3 && !T.aiDecision(world, t, C).accept; i++) { const k = seconds.shift(); if (!k) break; T.addAsset(world, t, buyer, 'pick', k.id, C); }
      const firsts = () => Object.values(world.picks).filter(k => k.owner === buyer && !k.used && G.CBA.pickTradable(world, k) && !k.reservedBy && k.round === 1 && k.year > world.season && k.year <= world.season + 7 && !t.dest[k.id]).sort((a, b) => G.Value.pickValue(world, buyer, a) - G.Value.pickValue(world, buyer, b));
      if (!T.aiDecision(world, t, C).accept) { const k = firsts()[0]; if (k) T.addAsset(world, t, buyer, 'pick', k.id, C); }         // pay the facilitator with a far-future first
      for (let i = 0; i < 2 && !T.aiDecision(world, t, seller).accept; i++) { const k = seconds.shift() || firsts()[0]; if (!k) break; T.addAsset(world, t, buyer, 'pick', k.id, seller); }
      if (CBA.validateTrade(world, t).ok && T.aiDecision(world, t, C).accept && T.aiDecision(world, t, seller).accept && T.evaluate(world, t, buyer).delta > 0) {
        t.brokeredBy = C; t.history.push({ day: world.day, actor: C, action: 'broker', note: `${world.teams[C].abbr}가 원치 않는 계약을 흡수해 3구단 거래 성사` });
        return t;
      }
      delete world.trades[t.id];
    }
    return null;
  }

  // Dump leg (v0.56): an agreed 2-team deal leaves the payer in the tax → it routes one low-value contract
  // (not part of the deal) into a third team's cap room/TPE, paid with second-round picks (or a far first).
  function dumpLeg(world, trade, payer) {
    if (trade.teams.length !== 2 || payer === world.userTid) return null;
    const r = CBA.rules(world), maxStd = CBA.maxStandard(world);
    const rep = CBA.validateTrade(world, trade).report[payer]; if (!rep || rep.post <= r.tax) return null;
    // v0.57: at most one dump leg per club per season (three in one season let a champion keep its core under the tax)
    if (world.ledger.some(e => e.kind === 'trade' && e.season === world.season && e.dumpBy === payer)) return null;
    const over = rep.post - r.tax;
    const cands = world.teamRoster[payer].map(id => world.players[id]).filter(p => !trade.dest[p.id] && p.contract.type !== 'twoway' && !p.reservedBy && !(p.acquiredSeason === world.season && world.day - (p.acquiredDay || 0) < 60))
      .map(p => ({ p, sal: CBA.salaryIn(p.contract, world.season), v: G.Value.playerValue(world, payer, p) }))
      .filter(c => c.sal >= 2e6 && c.sal <= over + 15e6 && c.v < 0.05).sort((a, b) => a.v - b.v).slice(0, 3); // v0.57: wider search (3 contracts, 6 third teams)
    if (!cands.length) return null;
    const absorb = t => Math.max(r.cap - CBA.payroll(world, t), CBA.payroll(world, t) <= r.apron1 - 3e6 ? CBA.tpeList(world, t).reduce((m, x) => Math.max(m, x.amount), 0) : 0);
    // v0.57: in season almost nobody has cap room, so a third team under the tax line may also take the contract by
    // sending back a cheaper one (half to 85% of the salary — inside the over-cap matching rules); the payer still saves.
    const backFor = (C, c) => world.teamRoster[C].map(id => world.players[id]).filter(p => p.contract.type !== 'twoway' && !p.reservedBy && !(p.acquiredSeason === world.season && world.day - (p.acquiredDay || 0) < 60))
      .map(p => ({ p, sal: CBA.salaryIn(p.contract, world.season) })).filter(x => x.sal >= c.sal * 0.5 && x.sal <= c.sal * 0.85 && G.Value.playerValue(world, C, x.p) < 0.04)
      .sort((a, b) => a.sal - b.sal)[0];
    for (const c of cands) {
      const roomT = Object.keys(world.teams).filter(t => !trade.teams.includes(t) && t !== world.userTid && absorb(t) >= c.sal && CBA.rosterCounts(world, t).standard < maxStd).sort((a, b) => absorb(b) - absorb(a)).slice(0, 6).map(C => ({ C, back: null }));
      // in season only a losing club swaps (winning clubs reshuffling their bench before the playoffs cut the share of
      // best-record champions 42% → 32%)
      const st = world.standingsCache && world.standingsCache[payer], losing = world.phase !== 'regular' || (st && st.w < st.l);
      const swapT = roomT.length || !losing ? [] : Object.keys(world.teams).filter(t => !trade.teams.includes(t) && t !== world.userTid && CBA.payroll(world, t) + c.sal * 0.5 <= r.tax - 1e6)
        .sort((a, b) => CBA.payroll(world, a) - CBA.payroll(world, b)).map(C => ({ C, back: backFor(C, c) })).filter(x => x.back).slice(0, 6);
      for (const { C, back } of roomT.concat(swapT)) {
        const t = T.newTrade(world, trade.teams.concat([C]), trade.initiator);
        for (const from of trade.teams) { for (const id of trade.assets[from].players) T.addAsset(world, t, from, 'player', id, trade.dest[id]); for (const id of trade.assets[from].picks) T.addAsset(world, t, from, 'pick', id, trade.dest[id]); }
        T.addAsset(world, t, payer, 'player', c.p.id, C);
        if (back) T.addAsset(world, t, C, 'player', back.p.id, payer);
        const seconds = Object.values(world.picks).filter(k => k.owner === payer && !k.used && G.CBA.pickTradable(world, k) && !k.reservedBy && k.round === 2 && k.year >= world.season && k.year <= world.season + 7 && !t.dest[k.id]).sort((a, b) => a.year - b.year);
        for (let i = 0; i < 3 && !T.aiDecision(world, t, C).accept; i++) { const k = seconds.shift(); if (!k) break; T.addAsset(world, t, payer, 'pick', k.id, C); }
        if (!T.aiDecision(world, t, C).accept) { const k = Object.values(world.picks).filter(k => k.owner === payer && !k.used && G.CBA.pickTradable(world, k) && !k.reservedBy && k.round === 1 && k.year >= world.season + 4 && k.year <= world.season + 7 && !t.dest[k.id]).sort((a, b) => b.year - a.year)[0]; if (k) T.addAsset(world, t, payer, 'pick', k.id, C); }
        const ok = CBA.validateTrade(world, t).ok && t.teams.every(x => T.aiDecision(world, t, x).accept || (x === payer && T.evaluate(world, t, x).delta > T.evaluate(world, trade, x).delta));
        if (ok) { t.brokeredBy = C; t.dumpBy = payer; t.history.push({ day: world.day, actor: C, action: 'broker', note: `${world.teams[payer].abbr}의 사치세 절감 계약을 ${world.teams[C].abbr}가 흡수(3구단)` }); return t; }
        delete world.trades[t.id];
      }
    }
    return null;
  }

  // ------------------------------------------------------------ deadline auctions (competitive bidding)
  function openAuctions(world) {
    if (world.phase !== 'regular') return;
    const dl = world.calendar.tradeDeadline;
    if (world.day < dl - 18 || world.day > dl - 2) return;
    const rng = G.rngOf(world);
    world.auctions = world.auctions || {};
    const open = Object.values(world.auctions).filter(a => a.status === 'open');
    const hasReq = Object.values(world.players).some(q => q.tid && q.tid !== world.userTid && q.tradeRequest && q.tradeRequest.public && !Object.values(world.auctions).some(a => a.pid === q.id));
    if (open.length >= 3 || !rng.chance(hasReq ? 0.6 : 0.22)) return;
    // teams with a public trade request sell first (any strategy); otherwise a non-contender shops its block
    const reqTeams = Object.keys(world.teams).filter(t => t !== world.userTid && !open.some(a => a.seller === t) && world.teamRoster[t].some(id => { const q = world.players[id]; return q.tradeRequest && q.tradeRequest.public && !q.reservedBy && !Object.values(world.auctions).some(a => a.pid === id); }));
    const sellers = reqTeams.length ? reqTeams : Object.keys(world.teams).filter(t => t !== world.userTid && world.teams[t].strategy !== 'contend' && !open.some(a => a.seller === t));
    if (!sellers.length) return;
    const seller = rng.pick(sellers);
    const requested = world.teamRoster[seller].map(id => world.players[id]).filter(q => q.tradeRequest && q.tradeRequest.public && !q.reservedBy && !Object.values(world.auctions).some(a => a.pid === q.id));
    const cands = requested.length ? requested : (world.teams[seller].tradeBlock || []).map(id => world.players[id]).filter(p => p && p.tid === seller && !p.reservedBy && !(p.injury && p.injury.days > 15) && G.Scouting.obsOvr(world, seller, p) >= 74);
    if (!cands.length) return;
    const p = cands.sort((a, b) => G.Scouting.trueOvr(b) - G.Scouting.trueOvr(a))[0];
    const a = { id: nextId(world, 'AU'), seller, pid: p.id, season: world.season, opened: world.day, closes: Math.min(world.day + rng.int(3, 6), dl), bids: [], status: 'open' };
    world.auctions[a.id] = a;
    news(world, `[영입전] ${world.teams[seller].abbr}, ${p.name} 트레이드 시장에 공개 — ${G.Season.dateOf(world, a.closes)}까지 제안 접수`, { teams: [seller], tag: 'trade', status: 'rumor' });
    if (world.settings.notify.offers) world.inbox.push({ id: nextId(world, 'I'), kind: 'auction', text: `영입전 개시: ${world.teams[seller].abbr} ${p.name} (마감 ${G.Season.dateOf(world, a.closes)})`, stop: false, day: world.day, season: world.season, auction: a.id });
  }

  function aiBids(world) {
    const rng = G.rngOf(world);
    for (const a of Object.values(world.auctions || {})) {
      if (a.status !== 'open') continue;
      const buyers = Object.keys(world.teams).filter(t => t !== a.seller && t !== world.userTid && (world.teams[t].strategy === 'contend' || world.teams[t].strategy === 'retool') && !a.bids.some(b => b.buyer === t));
      for (const b of buyers) {
        if (!rng.chance(world.teams[b].strategy === 'contend' ? 0.3 : 0.1)) continue;
        if (G.Scouting.obsOvr(world, b, world.players[a.pid]) < (world.players[a.pid].tradeRequest ? 64 : 74)) continue;
        let t = buildBid(world, b, a, rng);
        if (!t) continue;
        a.bids.push({ buyer: b, tradeId: t.id, day: world.day });
        if (a.bids.length >= 5) break;
      }
    }
  }
  function buildBid(world, buyer, a, rng) {
    let t = T.buildPackage(world, buyer, a.seller, rng, { initiator: buyer, targetPid: a.pid, allowInvalid: true, richer: true });
    if (!t) return null;
    if (!CBA.validateTrade(world, t).ok) { const b = broker(world, t); delete world.trades[t.id]; if (!b) return null; t = b; }
    if (T.evaluate(world, t, buyer).delta <= 0) { delete world.trades[t.id]; return null; }
    t.status = 'bid'; t.auctionId = a.id; t.history.push({ day: world.day, actor: buyer, action: 'bid' });
    return t;
  }

  // User bid: the current editor trade (must include the auctioned player coming to the user's team).
  function userBid(world, auctionId, tmp) {
    const a = world.auctions[auctionId];
    if (!a || a.status !== 'open') return { ok: false, errors: ['마감된 영입전입니다.'] };
    if (tmp.dest[a.pid] !== world.userTid) return { ok: false, errors: ['입찰 패키지에 영입전 대상 선수가 우리 팀으로 오도록 포함해야 합니다.'] };
    const v = CBA.validateTrade(world, tmp);
    if (!v.ok) return { ok: false, errors: v.errors };
    const t = T.newTrade(world, tmp.teams, world.userTid);
    for (const from of tmp.teams) { for (const id of tmp.assets[from].players) T.addAsset(world, t, from, 'player', id, tmp.dest[id]); for (const id of tmp.assets[from].picks) T.addAsset(world, t, from, 'pick', id, tmp.dest[id]); }
    t.status = 'bid'; t.auctionId = a.id; t.history.push({ day: world.day, actor: world.userTid, action: 'bid' });
    a.bids = a.bids.filter(b => b.buyer !== world.userTid);
    a.bids.push({ buyer: world.userTid, tradeId: t.id, day: world.day });
    world.decisions.push({ season: world.season, day: world.day, kind: 'auction-bid', text: `${world.players[a.pid].name} 영입전 입찰` });
    return { ok: true, trade: t };
  }

  // Close auctions whose deadline has come: best package by the SELLER's own valuation wins if it clears the seller's margin.
  function resolveAuctions(world, force = false) {
    for (const a of Object.values(world.auctions || {})) {
      if (a.status !== 'open' || (!force && world.day < a.closes)) continue;
      a.status = 'closed';
      const scored = a.bids.map(b => {
        const t = world.trades[b.tradeId];
        if (!t || t.status !== 'bid') return null;
        const v = CBA.validateTrade(world, t);
        if (!v.ok) { t.status = 'failed'; t.history.push({ day: world.day, actor: 'league', action: 'invalid', note: v.errors[0] }); return null; }
        const others = t.teams.filter(x => x !== a.seller && x !== b.buyer);
        if (b.buyer !== world.userTid && T.evaluate(world, t, b.buyer).delta <= 0) return null;
        if (others.some(x => x !== world.userTid && !T.aiDecision(world, t, x).accept)) return null;
        const ev = T.evaluate(world, t, a.seller);
        return { b, t, sv: ev.delta };
      }).filter(Boolean).sort((x, y) => y.sv - x.sv);
      const margin = T.MARGIN[G.util.tuning(world).ai] || 0.035;
      let winner = null;
      for (const s of scored) {
        if (s.sv < margin * 0.5) break;
        s.t.status = 'agreed';
        const res = s.b.buyer === world.userTid ? T.finalize(world, s.t.id) : T.execute(world, s.t);
        if (res.ok) { winner = s; break; }
        s.t.status = 'failed';
      }
      for (const b of a.bids) { const t = world.trades[b.tradeId]; if (t && (t.status === 'bid' || t.status === 'agreed') && (!winner || t.id !== winner.t.id)) { t.status = 'lost'; t.history.push({ day: world.day, actor: a.seller, action: 'lost' }); } }
      const p = world.players[a.pid];
      a.winner = winner ? winner.b.buyer : null; a.bidCount = a.bids.length;
      ledger(world, 'auction', { auction: a.id, seller: a.seller, pid: a.pid, bids: a.bids.map(b => b.buyer), winner: a.winner });
      news(world, winner ? `[영입전 결과] ${p.name} → ${world.teams[winner.b.buyer].abbr} (경쟁 ${a.bids.length}개 구단)` : `[영입전 결과] ${world.teams[a.seller].abbr}, ${p.name} 잔류 — 만족스러운 제안 없음 (${a.bids.length}건)`, { teams: [a.seller].concat(a.bids.map(b => b.buyer)), tag: 'trade', important: a.bids.some(b => b.buyer === world.userTid) });
      if (a.bids.some(b => b.buyer === world.userTid)) world.inbox.push({ id: nextId(world, 'I'), kind: 'auction', text: winner && winner.b.buyer === world.userTid ? `영입전 승리: ${p.name} 영입 확정` : `영입전 결과: ${p.name} — ${winner ? world.teams[winner.b.buyer].abbr + '행' : '잔류'} (우리 입찰 탈락)`, stop: !!world.settings.notify.offers, day: world.day, season: world.season });
    }
  }

  // ------------------------------------------------------------ draft-day pick trades
  function slotValue(overall) { return overall <= 30 ? 0.55 * Math.exp(-(overall - 1) / 9) + 0.06 : 0.025 * Math.exp(-(overall - 31) / 20); }

  // Called before an AI team on the clock picks. A team with a later pick may move up by adding a future pick.
  function draftDayTrade(world, slotIdx) {
    const rng = G.rngOf(world);
    const d = world.draft; const s = d.order[slotIdx];
    if (!s || !s.owner || s.round !== 1 || s.overall > 30) return null;
    if (!rng.chance(0.22)) return null;
    const later = d.order.slice(slotIdx + 1, slotIdx + 15).filter(x => x.owner && x.round === 1 && x.owner !== s.owner && x.owner !== world.userTid);
    if (!later.length) return null;
    const up = rng.pick(later);
    const buyer = up.owner, seller = s.owner;
    if (seller === world.userTid) return null;
    const gapV = slotValue(s.overall) - slotValue(up.overall);
    const fut = Object.values(world.picks).filter(k => k.owner === buyer && !k.used && G.CBA.pickTradable(world, k) && !k.reservedBy && k.year > world.season && k.year <= world.season + 7).map(k => ({ k, v: G.Value.pickValue(world, seller, k) })).filter(x => x.v >= gapV + slotValue(s.overall) * 0.03).sort((a, b) => a.v - b.v)[0];
    if (!fut) return null;
    const t = T.newTrade(world, [buyer, seller], buyer);
    T.addAsset(world, t, seller, 'pick', s.pickId, buyer);
    T.addAsset(world, t, buyer, 'pick', up.pickId, seller);
    T.addAsset(world, t, buyer, 'pick', fut.k.id, seller);
    // buyer must really want to move up: its top board target must be clearly better than what it expects later
    const b = G.Draft.board(world, buyer);
    const eager = b.length > 1 ? b[0].score - b[Math.min(b.length - 1, up.overall - s.overall)].score : 0;
    const sellerOk = fut.v + slotValue(up.overall) >= slotValue(s.overall) * 1.02;
    if (!(sellerOk && eager > 1.5) || !CBA.validateTrade(world, t).ok) { delete world.trades[t.id]; return null; }
    t.status = 'agreed';
    const r = T.execute(world, t);
    if (r.ok) news(world, `[드래프트 트레이드] ${world.teams[buyer].abbr}, ${s.overall}순위로 상향 (${world.teams[seller].abbr}에 ${up.overall}순위 + ${CBA.pickLabel(world, fut.k)})`, { teams: [buyer, seller], tag: 'draft', important: true });
    return r.ok ? t : null;
  }

  // Second-round picks are bought for cash on draft night (real: dozens of 2nd-rounders change hands each draft).
  // The selling club (usually rebuilding or roster-full) takes $1–3M; the buyer is one whose board has a target left.
  function secondRoundBuy(world, slotIdx) {
    const d = world.draft; const s = d.order[slotIdx];
    if (!s || !s.owner || s.round !== 2 || s.owner === world.userTid) return null;
    if (G.hash01('2ndbuy', world.season, s.overall) > 0.2) return null;
    const seller = s.owner, st = world.teams[seller];
    const full = CBA.rosterCounts(world, seller).standard >= 15;
    if (!full && st.strategy === 'contend') return null;
    const buyers = Object.keys(world.teams).filter(t => t !== seller && t !== world.userTid && (world.teams[t].finances.cash || 0) > 20e6); // a 2nd-rounder can be stashed or signed to a two-way
    if (!buyers.length) return null;
    const buyer = buyers[Math.floor(G.hash01('2ndbuyer', world.season, s.overall) * buyers.length)];
    const cash = Math.round((1 + G.hash01('2ndcash', world.season, s.overall) * 2) * 1e6 / 1e5) * 1e5;
    const k = world.picks[s.pickId];
    if (!k || k.reservedBy) return null;
    k.owner = buyer; s.owner = buyer; G.CBA.picksChanged(world);
    world.teams[buyer].finances.cash -= cash; st.finances.cash += cash;
    const assets = { [seller]: { players: [], picks: [s.pickId], swaps: [] }, [buyer]: { players: [], picks: [], swaps: [], cash } };
    ledger(world, 'trade', { trade: null, teams: [buyer, seller], assets, dest: { [s.pickId]: buyer }, summary: `${world.teams[buyer].abbr}, ${s.overall}순위(2R) 현금 ${G.util.fmtM(cash)}에 구매`, cbaNotes: [], cashDeal: true });
    news(world, `[드래프트 트레이드] ${world.teams[buyer].abbr}, ${world.teams[seller].abbr}로부터 ${s.overall}순위(2라운드)를 현금 ${G.util.fmtM(cash)}에 구매`, { teams: [buyer, seller], tag: 'draft' });
    return buyer;
  }

  // When the user is on the clock, an AI team may call with a trade-up offer (inbox, expires at end of draft).
  function draftOfferToUser(world, slotIdx) {
    const rng = G.rngOf(world);
    const d = world.draft; const s = d.order[slotIdx];
    if (!s || s.owner !== world.userTid || s.round !== 1 || s.callMade) return null;
    s.callMade = true;
    if (!rng.chance(0.5)) return null;
    const later = d.order.slice(slotIdx + 1, slotIdx + 12).filter(x => x.owner && x.owner !== world.userTid && x.round === 1);
    if (!later.length) return null;
    const up = rng.pick(later);
    const fut = Object.values(world.picks).filter(k => k.owner === up.owner && !k.used && !k.reservedBy && k.year > world.season && k.year <= world.season + 7).sort((a, b) => G.Value.pickValue(world, up.owner, a) - G.Value.pickValue(world, up.owner, b));
    const t = T.newTrade(world, [up.owner, world.userTid], up.owner);
    T.addAsset(world, t, world.userTid, 'pick', s.pickId, up.owner);
    T.addAsset(world, t, up.owner, 'pick', up.pickId, world.userTid);
    const gap = slotValue(s.overall) - slotValue(up.overall);
    const add = fut.find(x => G.Value.pickValue(world, up.owner, x) >= gap * 0.85) || fut[fut.length - 1];
    if (add) T.addAsset(world, t, up.owner, 'pick', add.id, world.userTid);
    if (!CBA.validateTrade(world, t).ok) { delete world.trades[t.id]; return null; }
    t.status = 'awaiting-user'; t.expires = { season: world.season, day: world.day };
    t.history.push({ day: world.day, actor: up.owner, action: 'propose', note: '드래프트 당일 순위 상향 제안' });
    T.reserve(world, t, true);
    world.inbox.push({ id: nextId(world, 'I'), kind: 'trade-offer', trade: t.id, text: `[드래프트 전화] ${world.teams[up.owner].abbr}: ${up.overall}순위${add ? ' + ' + CBA.pickLabel(world, add) : ''}로 우리 ${s.overall}순위 요청`, stop: false, day: world.day, season: world.season });
    return t;
  }

  // TPE market: a team holding a traded player exception absorbs a useful player from a team that wants salary relief.
  function tpeMarket(world) {
    const rng = G.rngOf(world); const r = CBA.rules(world);
    let done = 0;
    for (const holder of Object.keys(world.teams)) {
      if (holder === world.userTid || world.teams[holder].strategy === 'rebuild') continue;
      const tpe = CBA.tpeList(world, holder).sort((a, b) => b.amount - a.amount)[0];
      if (!tpe || tpe.amount < 4e6 || !rng.chance(0.5)) continue;
      const room = r.apron1 - CBA.payroll(world, holder);
      const cands = [];
      for (const seller of Object.keys(world.teams)) {
        if (seller === holder || seller === world.userTid) continue;
        const st = world.teams[seller];
        const wantsRelief = st.strategy === 'rebuild' || (CBA.payroll(world, seller) > r.tax && CBA.ownerTol(world, seller) < 0.55);
        if (!wantsRelief) continue;
        for (const id of world.teamRoster[seller]) {
          const p = world.players[id]; const sal = CBA.salaryIn(p.contract, world.season);
          if (p.contract.type === 'twoway' || p.reservedBy || sal > tpe.amount + 250000 || sal > room || sal < 2e6) continue;
          const v = G.Value.playerValue(world, holder, p);
          if (v > 0.02 && G.Scouting.obsOvr(world, holder, p) >= 68) cands.push({ p, seller, v });
        }
      }
      cands.sort((a, b) => b.v - a.v);
      for (const c of cands.slice(0, 3)) {
        const t = T.buildPackage(world, holder, c.seller, rng, { initiator: holder, targetPid: c.p.id });
        if (!t) continue;
        const v = CBA.validateTrade(world, t);
        if (v.ok && v.report[holder].tpeUse && T.evaluate(world, t, holder).delta > 0 && T.aiDecision(world, t, c.seller).accept) {
          t.status = 'agreed'; if (T.execute(world, t).ok) { done++; break; }
        }
        delete world.trades[t.id];
      }
    }
    return done;
  }

  // Daily hook during the regular season
  function daily(world) {
    if (world.phase !== 'regular') return;
    if (world.day % 7 === 0) updateAIBlocks(world);
    if (world.day <= world.calendar.tradeDeadline && world.day % 7 === 5) tpeMarket(world);
    if (world.day <= world.calendar.tradeDeadline) { openAuctions(world); aiBids(world); resolveAuctions(world, world.day >= world.calendar.tradeDeadline); }
  }

  G.Market = { dumpLeg, secondRoundBuy, reliefBroker, tpeMarket, updateAIBlocks, toggleUserBlock, leagueBlock, ask, fitPackages, FIT_STYLES, broker, openAuctions, aiBids, userBid, resolveAuctions, slotValue, draftDayTrade, draftOfferToUser, daily, buildBid };
})(globalThis.NBAGM = globalThis.NBAGM || {});
