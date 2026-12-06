// Draft: prospect classes, lottery (2019 odds), pick rights & protections, AI boards, rookie contracts.
(function (G) {
  'use strict';
  const { clamp, ledger, news, nextId } = G.util;
  const P = G.Players;

  const LOTTERY_ODDS = [140, 140, 140, 125, 105, 90, 75, 60, 45, 30, 20, 15, 10, 5]; // per 1000, top-4 draws (2019 reform)

  function generateClass(world, rng, year, sourceList) {
    const list = [];
    const strength = rng.normal(0, 1.6); // golden/weak class factor (hidden)
    if (sourceList && sourceList.length) {
      for (const s of sourceList) {
        // Rookie ratings: 2026-27 NBA stats when the sample is big enough (pre-draft level ~2 OVR lower), else the source scouting profile.
        const real = P.realRating(s.name, 100);
        let attrs = P.fromSourceRatings(s.ratings, s.pos, s.ht), statBasis = null, tendR = null;
        if (real) { attrs = real.attrs; for (const k of P.ATTRS) attrs[k] = clamp(attrs[k] - 2, 1, 99); statBasis = { ...real.basis, mp: real.mp, g: real.g, seasons: real.seasons }; tendR = real.tend; }
        const ovr = P.ovrOf(attrs);
        const hidden = P.genHidden(rng, s.age || 19);
        // Source "ceiling/floor" are public scouting grades; hidden potential is drawn between them with bust/boom risk.
        const ceil = s.ceil || 80, floor = s.floor || 65;
        const pot = clamp(Math.round(floor + (ceil - floor) * clamp(rng.normal(0.5, 0.3), 0, 1.15) + rng.normal(0, 3)), ovr, 99);
        hidden.potential = pot;
        list.push(mkProspect(world, rng, { name: s.name, pos: s.pos, age: s.age || 19, ht: s.ht, wt: s.wt, ws: s.ws, attrs, hidden, origin: s.origin || '—', country: '—', source: real ? 'real-stats-rookie' : 'source-draft-2026', publicRank: s.rank, statBasis, tend: tendR }));
      }
    } else {
      const n = 78;
      for (let i = 0; i < n; i++) {
        const minAge = (G.League && world.league && G.League.params(world).draftAge) || 19; // CBA draft-age rule
        let age = Math.max(minAge, rng.weighted([19, 19, 20, 20, 21, 22, 23], () => 1));
        if (minAge === 18 && G.hash01('hs', year, i) < 0.12) age = 18; // high-schoolers allowed again
        const pos = rng.pick(['PG', 'SG', 'SF', 'PF', 'C', 'SG', 'SF']);
        // potential distribution: long tail
        // v0.59: the top of the tail is stretched a little (beyond +14 the excess counts 1.25×). Over 30 seasons the count of
        // 85+ players fell from 15–17 (real 2026-27 league) to 9–11, and a club with three good draftees ran away with the
        // league (design value, checked against the long-run 85+ count).
        const tail = Math.abs(rng.normal(0, 9)), pot = clamp(Math.round(62 + tail + Math.max(0, tail - 14) * 0.25 + strength + (age <= 19 ? 3 : 0) - (age >= 22 ? 4 : 0)), 50, 99);
        const cur = clamp(Math.round(pot - rng.range(8, 22) + (age - 19) * 2.5), 38, 74);
        const attrs = P.genAttrs(rng, pos, cur, rng.normal(0, 3));
        const hidden = P.genHidden(rng, age); hidden.potential = Math.max(P.ovrOf(attrs), pot);
        const intl = rng.chance(0.27);
        const origin = age === 18 && !intl ? '고교 (프렙 스쿨)' : intl ? rng.pick(['스페인 ACB', '프랑스 LNB', '호주 NBL', '세르비아 ABA', '독일 BBL', '리투아니아 LKL', '일본 B리그']) : age <= 19 && rng.chance(0.12) ? rng.pick(['G리그 이그나이트', 'OTE', 'NBL 넥스트스타']) : rng.pick(['Duke', 'Kentucky', 'Kansas', 'UNC', 'UCLA', 'Gonzaga', 'Arizona', 'Houston', 'Baylor', 'Auburn', 'Alabama', 'Michigan', 'Villanova', 'UConn', 'Texas', 'Purdue', 'Arkansas', 'Tennessee', 'Iowa State', 'Creighton']) + ` (${['Freshman', 'Sophomore', 'Junior', 'Senior', 'Senior'][clamp(age - 19, 0, 4)]})`;
        list.push(mkProspect(world, rng, { name: P.genName(rng), pos, age, ...P.bodyFor(rng, pos), attrs, hidden, origin, country: intl ? rng.pick(P.COUNTRIES.slice(6)) : '미국', source: 'generated' }));
      }
    }
    world.prospects = list.map(p => p.id);
    world.draftClassInfo = { year, strength, size: list.length };
    return list;
  }

  function mkProspect(world, rng, o) {
    const p = G.World.newPlayer(world, { ...o, personality: P.genPersonality(rng), yos: 0, contract: null, draft: { year: world.season, round: 0, pick: null, tid: null }, born: world.season - o.age });
    p.status = 'prospect';
    return p;
  }

  // Ordering: non-playoff teams (14 with 30 teams; n−16 after expansion) go to the lottery; the rest by record.
  function lotteryAndOrder(world) {
    const rng = G.rngOf(world);
    const stand = G.Season.standings(world).slice().reverse(); // worst first
    const po = world.playoffs;
    const playoffTeams = new Set();
    for (const r of po.rounds[0]) { playoffTeams.add(r.hi); playoffTeams.add(r.lo); }
    const lotteryTeams = stand.filter(r => !playoffTeams.has(r.tid)).map(r => r.tid);
    const others = stand.filter(r => playoffTeams.has(r.tid)).map(r => r.tid);
    const odds = (world.league && world.league.lotteryOdds) || LOTTERY_ODDS;
    // expansion clubs: in their first two drafts they get the best lottery odds regardless of record (game rule)
    const young = tid => { const t = world.teams[tid]; return t && t.expansion && world.season - t.expansion <= 1; };
    const pool = lotteryTeams.map((tid, i) => ({ tid, w: young(tid) ? Math.max(odds[i] || 5, odds[0]) : (odds[i] || 5), pre: i + 1, boost: young(tid) }));
    const winners = [];
    for (let k = 0; k < 4; k++) {
      const left = pool.filter(x => !winners.includes(x));
      winners.push(rng.weighted(left, x => x.w));
    }
    const rest = pool.filter(x => !winners.includes(x)).sort((a, b) => a.pre - b.pre);
    const r1 = winners.concat(rest).map(x => x.tid).concat(others);
    const lottery = winners.concat(rest).map((x, i) => ({ tid: x.tid, pre: x.pre, post: i + 1, boost: !!x.boost }));
    const r2 = stand.map(r => r.tid);
    const order = [];
    r1.forEach((tid, i) => order.push(slot(world, tid, 1, i + 1)));
    resolveGroups(world, order, 1);
    resolveSwaps(world, order);
    applyApronPenalty(world, order);
    r2.forEach((tid, i) => order.push(slot(world, tid, 2, i + 1 + r1.length)));
    resolveGroups(world, order, 2);
    // supplemental 2nd-round picks granted to expansion clubs (K{year}-2X-{tid}) go to the end of the round
    for (const k of Object.values(world.picks)) if (k.year === world.season && k.extra && !k.used && world.teams[k.original]) order.push({ overall: order.length + 1, round: 2, original: k.original, owner: world.teams[k.owner] ? k.owner : k.original, pickId: k.id, note: '확장팀 추가 2라운드 지명권' });
    world.draft = { year: world.season, order, lottery, cursor: 0, results: [] };
    const jumps = lottery.filter(x => x.post < x.pre).map(x => `${world.teams[x.tid].abbr} ${x.pre}→${x.post}`);
    news(world, `${world.season} 드래프트 로터리: 1순위 ${world.teams[r1[0]].name}${jumps.length ? ' · 상승: ' + jumps.join(', ') : ''}`, { tag: 'draft', important: true });
    ledger(world, 'lottery', { lottery });
    return world.draft;
  }

  // Swap rights: the holder takes the better of its own pick and the granter's pick (both must still be owned by the
  // respective teams at the draft; otherwise the swap lapses). Applied after protections resolve.
  // v0.44: real swaps can name several granters (the holder takes the best of them) and protect the granter's pick (1..N).
  function resolveSwaps(world, order) {
    for (const sw of Object.values(world.swaps || {})) {
      if (sw.status !== 'open' || sw.year !== world.season) continue;
      const a = order.find(x => x.pickId === sw.pickA);
      const cands = (sw.pickBs || [sw.pickB]).map(id => order.find(x => x.pickId === id)).filter(b => b && b.owner === (b.original || (world.picks[b.pickId] || {}).original) && (sw.granters || [sw.granter]).includes(b.owner));
      if (!a || a.owner !== sw.holder || !cands.length) { sw.status = 'void'; sw.note = '소유권 변동으로 스왑 소멸'; ledger(world, 'swap', { swap: sw.id, result: 'void' }); continue; }
      const open = cands.filter(b => !(sw.protection && b.overall <= sw.protection)).sort((x, y) => x.overall - y.overall);
      const b = open[0];
      if (!b) { sw.status = 'declined'; sw.result = { kept: a.overall, protectedOut: true }; sw.note = `상대 픽 Top-${sw.protection} 보호로 스왑 불가`; ledger(world, 'swap', { swap: sw.id, result: sw.status }); continue; }
      if (b.overall < a.overall) {
        sw.granter = b.owner; sw.pickB = b.pickId;
        a.owner = sw.granter; b.owner = sw.holder;
        world.picks[sw.pickA].owner = sw.granter; world.picks[sw.pickB].owner = sw.holder;
        a.note = (a.note ? a.note + ' · ' : '') + `스왑 행사 → ${world.teams[sw.granter].abbr}`; b.note = (b.note ? b.note + ' · ' : '') + `스왑 행사 → ${world.teams[sw.holder].abbr}`;
        sw.status = 'exercised'; sw.result = { holderGot: b.overall, gave: a.overall };
        news(world, `[드래프트] ${world.teams[sw.holder].abbr}, ${world.teams[sw.granter].abbr}와의 1라운드 스왑 행사 — ${a.overall}순위 ↔ ${b.overall}순위`, { teams: [sw.holder, sw.granter], tag: 'draft' });
      } else { sw.status = 'declined'; sw.result = { kept: a.overall }; }
      ledger(world, 'swap', { swap: sw.id, result: sw.status });
      G.CBA.picksChanged(world);
    }
  }
  // v0.44: "best/worst of" groups from real trades — the group's picks are ranked by draft position and handed out in the
  // stated order (best first). A protected member that lands inside its protection stays with its original team, and the
  // remaining picks go to the first recipients in order (the last recipients get nothing).
  function resolveGroups(world, order, round) {
    for (const g of Object.values(world.pickGroups || {})) {
      if (g.status !== 'open' || g.year !== world.season || g.round !== round) continue;
      const ents = g.picks.map(id => order.find(x => x.pickId === id));
      if (ents.some(e => !e || !e.owner)) { g.status = 'void'; continue; }
      const base = round === 1 ? 0 : Object.keys(world.teams).length;
      const kept = ents.filter(e => g.protect[e.original] && e.overall - base <= g.protect[e.original]);
      const pool = ents.filter(e => !kept.includes(e)).sort((x, y) => x.overall - y.overall);
      const abbr = t => world.teams[t] ? world.teams[t].abbr : t;
      for (const e of kept) { e.owner = e.original; world.picks[e.pickId].owner = e.original; e.note = (e.note ? e.note + ' · ' : '') + `묶음 조건 Top-${g.protect[e.original]} 보호 발동 → ${abbr(e.original)} 보유`; }
      pool.forEach((e, i) => { const to = g.order[i]; e.owner = to; world.picks[e.pickId].owner = to; e.note = (e.note ? e.note + ' · ' : '') + `묶음 조건 ${i + 1}번째 → ${abbr(to)}`; });
      g.status = 'resolved'; g.result = ents.map(e => ({ pick: e.pickId, overall: e.overall, owner: e.owner }));
      const short = g.order.slice(pool.length);
      news(world, `[드래프트] 조건부 지명권 정산 — ${g.note}: ${ents.slice().sort((x, y) => x.overall - y.overall).map(e => `${e.overall}순위 ${abbr(e.owner)}`).join(', ')}${short.length ? ` (보호 발동으로 ${short.map(abbr).join('·')} 몫 없음)` : ''}`, { teams: [...new Set(g.order.concat(ents.map(e => e.original)))], tag: 'draft' });
      ledger(world, 'pick-group', { group: g.id, result: g.result });
      G.CBA.picksChanged(world);
    }
  }

  // 2023 CBA: a team above the second apron in 3 of 5 seasons has its first-round pick seven years out moved to the end
  // of the first round. The flag is set at the season end that triggers it (see History.finances) and applied here.
  function applyApronPenalty(world, order) {
    const r1 = order.filter(x => x.round === 1);
    const moved = r1.filter(x => world.picks[x.pickId] && world.picks[x.pickId].apronPenalty);
    if (!moved.length) return;
    const rest = r1.filter(x => !moved.includes(x)), seq = rest.concat(moved);
    seq.forEach((x, i) => { x.overall = i + 1; });
    for (const x of moved) x.note = (x.note ? x.note + ' · ' : '') + '2차 에이프런 3/5시즌 초과 → 1라운드 맨 뒤로 이동';
    order.splice(0, r1.length, ...seq);
  }

  // Resolve the owner of the pick at a slot, applying protections.
  function slot(world, originalTid, round, overall) {
    const id = `K${world.season}-${round}-${originalTid}`;
    const k = world.picks[id];
    let owner = k ? k.owner : originalTid, note = '';
    if (k && k.forfeited) return { overall, round, original: originalTid, owner: null, pickId: id, note: '리그 징계로 몰수' };
    if (k && k.protection && owner !== originalTid) {
      const posInRound = round === 1 ? overall : overall - Object.keys(world.teams).length;
      if (posInRound <= k.protection) {
        note = `Top-${k.protection} 보호 발동 → ${world.teams[originalTid].abbr} 보유`;
        const holder = k.owner, chain = k.chain || [{ protection: 0 }]; // seed-data protections: next year unprotected (as before)
        const next = chain[0];
        const nid = `K${world.season + 1}-${round}-${originalTid}`, nk = world.picks[nid];
        if (next && nk && nk.owner === originalTid && !nk.used) {
          nk.owner = holder; nk.protection = next.protection || null; nk.chain = chain.slice(1); nk.fallback = k.fallback || 'two-seconds';
          nk.note = `${world.season} 보호 발동으로 이월${next.protection ? ` (Top-${next.protection} 보호)` : ' (무보호)'}`;
          note += ` · ${world.season + 1} 픽으로 이월${next.protection ? ` (Top-${next.protection})` : ' (무보호)'}`;
        } else {
          // the rollover pick is gone (already traded) or the chain ended: convey two future 2nd-round picks instead
          const seconds = Object.values(world.picks).filter(x => x.round === 2 && x.original === originalTid && x.owner === originalTid && !x.used && x.year > world.season && !x.reservedBy && !x.group).sort((a, b) => a.year - b.year).slice(0, k.fallback === 'one-second' ? 1 : 2);
          for (const x of seconds) { x.owner = holder; x.note = `${world.season} 보호 의무 대체(2라운드 ${seconds.length}장)`; }
          note += seconds.length ? ` · 이월 불가 → 2라운드 ${seconds.length}장(${seconds.map(x => x.year).join('·')}) 대체 전달` : ' · 이월 불가, 대체할 2라운드 픽도 없어 의무 소멸';
          ledger(world, 'pick-obligation', { pick: id, holder, seconds: seconds.map(x => x.id) });
        }
        owner = originalTid; k.owner = originalTid; // pick record stays consistent with the slot
        G.CBA.picksChanged(world);
      } else note = `Top-${k.protection} 보호 미발동 → ${world.teams[owner].abbr} 컨베이`;
    }
    return { overall, round, original: originalTid, owner, pickId: id, note };
  }

  // A team's board: observed current + observed potential, weighted by strategy & age; small positional need.
  function board(world, tid) {
    const team = world.teams[tid];
    const ids = world.prospects.filter(id => world.players[id].status === 'prospect');
    const need = positionNeed(world, tid);
    const potW = team.strategy === 'rebuild' ? 0.65 : team.strategy === 'contend' ? 0.4 : 0.55;
    const list = ids.map(id => {
      const p = world.players[id];
      const o = G.Scouting.obsOvr(world, tid, p);
      const pot = G.Scouting.obsPotential(world, tid, p).est;
      const score = o * (1 - potW) + pot * potW - Math.max(0, p.age - 20) * 0.8 + (need[P.primaryPos(p.pos)] || 0) + G.hashNormal('taste', tid, id) * 1.2 + (G.Scouts ? G.Scouts.characterAdj(world, tid, p) : 0);
      return { id, score, o, pot };
    }).sort((a, b) => b.score - a.score);
    return tid === world.userTid ? applyUserOrder(world, list) : list;
  }
  // The GM's own big board (v0.34): ranked prospects first in the GM's order, the rest after them in staff order.
  function applyUserOrder(world, list) {
    const ub = (world.teams[world.userTid].userBoard || null); if (!ub || ub.season !== world.season || !ub.ids.length) return list;
    const at = new Map(ub.ids.map((id, i) => [id, i]));
    const mine = list.filter(x => at.has(x.id)).sort((a, b) => at.get(a.id) - at.get(b.id));
    return mine.concat(list.filter(x => !at.has(x.id)));
  }
  // Move a prospect on the GM's board: to = new index (0-based) in the full board.
  function moveOnBoard(world, pid, to) {
    const t = world.teams[world.userTid];
    const cur = board(world, world.userTid).map(x => x.id);
    const i = cur.indexOf(pid); if (i < 0) return { ok: false, error: '보드에 없는 유망주입니다.' };
    cur.splice(i, 1); cur.splice(Math.max(0, Math.min(cur.length, to)), 0, pid);
    const cut = Math.max(to + 1, t.userBoard && t.userBoard.season === world.season ? t.userBoard.ids.length : 0);
    t.userBoard = { season: world.season, ids: cur.slice(0, Math.min(cur.length, Math.max(cut, 1))) };
    return { ok: true, rank: cur.indexOf(pid) + 1 };
  }
  function resetBoard(world) { world.teams[world.userTid].userBoard = null; }

  function positionNeed(world, tid) {
    const ps = world.teamRoster[tid].map(id => world.players[id]);
    const out = {};
    for (const pos of ['PG', 'SG', 'SF', 'PF', 'C']) { const n = ps.filter(p => p.pos.includes(pos)).length; out[pos] = n <= 1 ? 1.5 : n >= 4 ? -0.8 : 0; }
    return out;
  }

  function makePick(world, pid) {
    const d = world.draft;
    const s = d.order[d.cursor];
    const p = world.players[pid];
    if (!s) throw new Error('draft-over');
    if (!p || p.status !== 'prospect') throw new Error('not-available');
    if (s.owner) {
      p.status = 'drafted'; p.draft = { year: world.season, round: s.round, pick: s.overall, tid: s.owner };
      p.draftRights = s.owner;
      const k = world.picks[s.pickId];
      if (k && k.reservedBy) { const tr = world.trades[k.reservedBy]; if (tr) { tr.status = 'void'; tr.history.push({ day: world.day, actor: 'system', action: 'void', note: '지명권 사용됨' }); G.Trade.reserve(world, tr, false); } }
      if (k) k.used = true;
      G.CBA.picksChanged(world);
      signRookie(world, s.owner, p, s);
      d.results.push({ overall: s.overall, round: s.round, tid: s.owner, pid, original: s.original, note: s.note });
      ledger(world, 'draft-pick', { overall: s.overall, tid: s.owner, pid });
      if (s.round === 1 && s.overall <= 14 || s.owner === world.userTid) news(world, `${world.season} 드래프트 ${s.overall}순위: ${world.teams[s.owner].abbr} — ${p.name} (${p.pos}, ${p.origin || ''})`, { teams: [s.owner], tag: 'draft' });
    }
    d.cursor++;
    return s;
  }

  function signRookie(world, tid, p, s) {
    const next = world.season + 1;
    if (s.round === 1) {
      const first = G.CBA.rookieScale(world, s.overall, next);
      p.contract = { start: next, end: next + 3, salaries: G.CBA.buildSalaries(first, 4, 0.045), type: 'rookie', options: [{ season: next + 2, kind: 'TO' }, { season: next + 3, kind: 'TO' }], guaranteed: true, signed: world.season };
    } else {
      const yrs = 2;
      const twoWay = G.CBA.rosterCounts(world, tid).twoWay < 3 && G.rngOf(world).chance(0.55);
      const sal = twoWay ? G.CBA.rules(world, next).twoWay : G.CBA.minSalary(world, 0, next);
      p.contract = { start: next, end: next + (twoWay ? 0 : yrs - 1), salaries: twoWay ? [sal] : [sal, Math.round(sal * 1.05)], type: twoWay ? 'twoway' : 'min', options: [], guaranteed: true, signed: world.season };
      if (!twoWay && G.Contracts) G.Contracts.makeNonGuaranteed(world, p.contract, Math.round(sal * 0.25)); // 2nd-rounders: partial guarantee until the guarantee date
    }
    p.tid = tid; p.status = 'active'; p.birdTid = tid; p.birdYears = 0; p.signedSeason = next;
    world.teamRoster[tid].push(p.id);
  }

  // Advance the draft until it is the user's turn (or finished). Returns the pending slot if user.
  function autoDraft(world, untilUser = true) {
    const d = world.draft;
    // v0.28: the week of the draft is one of the busiest trade windows (picks + players move before the first pick)
    if (!d.preMarket && d.cursor === 0) { d.preMarket = true; if (G.Trade && G.Trade.aiMarket) G.Trade.aiMarket(world, 6); }
    while (d.cursor < d.order.length) {
      const s = d.order[d.cursor];
      if (!s.owner) { d.cursor++; continue; }
      if (s.owner !== world.userTid && G.Market) { G.Market.draftDayTrade(world, d.cursor); G.Market.secondRoundBuy(world, d.cursor); } // may change s.owner
      if (untilUser && s.owner === world.userTid && !world.settings.autoDraftUser) { if (G.Market) G.Market.draftOfferToUser(world, d.cursor); return s; }
      const b = board(world, s.owner);
      if (!b.length) { d.cursor++; continue; }
      makePick(world, b[0].id);
    }
    return null;
  }

  function finishDraft(world) {
    for (const t of Object.values(world.trades)) if (['awaiting-user', 'countered', 'agreed'].includes(t.status)) { t.status = 'expired'; G.Trade.reserve(world, t, false); }
    // Undrafted prospects become free agents (camp/two-way candidates)
    for (const id of world.prospects) {
      const p = world.players[id];
      if (p.status === 'prospect') { p.status = 'fa'; p.undrafted = true; world.freeAgents.push(id); }
    }
    world.history.drafts.push({ year: world.season, results: world.draft.results.slice(), lottery: world.draft.lottery });
    world.prospects = [];
  }

  G.Draft = { slot, resolveSwaps, resolveGroups, applyApronPenalty, generateClass, lotteryAndOrder, board, moveOnBoard, resetBoard, makePick, autoDraft, finishDraft, LOTTERY_ODDS, positionNeed };
})(globalThis.NBAGM = globalThis.NBAGM || {});
