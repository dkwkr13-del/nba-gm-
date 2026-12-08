// Independent team AI (strategy, roster management, coach hiring/firing) and owner model (goals, GM evaluation, firing).
(function (G) {
  'use strict';
  const { clamp, ledger, news, nextId, fmtM } = G.util;
  const CBA = G.CBA;

  // Strategy is re-assessed from the team's OWN observed view of its roster, age, record and cap state.
  // League-relative standing: each team rates itself (own scouting view); ranks are cached per day.
  // Absolute thresholds drifted as the rating distribution changed over decades (rebuilders vanished → no sellers).
  let rankCache = null;
  function selfRanks(world) {
    const key = world.season + ':' + world.day + ':' + world.phase + ':' + Object.keys(world.teams).length;
    if (rankCache && rankCache.key === key && rankCache.w === world) return rankCache.ranks;
    const arr = Object.keys(world.teams).map(t => ({ t, r: G.Value.teamRating(world, t, t, 60) })).sort((a, b) => b.r - a.r);
    const ranks = {}; arr.forEach((x, i) => { ranks[x.t] = i + 1; });
    rankCache = { key, w: world, ranks };
    return ranks;
  }
  function assessStrategy(world, tid, initial = false) {
    const t = world.teams[tid];
    const r = G.Value.teamRating(world, tid, tid, 60);
    const ps = world.teamRoster[tid].map(id => world.players[id]).filter(p => p.contract && p.contract.type !== 'twoway');
    const top = ps.map(p => ({ p, o: G.Scouting.obsOvr(world, tid, p) })).sort((a, b) => b.o - a.o).slice(0, 5);
    const coreAge = top.length ? top.reduce((s, x) => s + x.p.age, 0) / top.length : 26;
    const st = world.standingsCache && world.standingsCache[tid];
    const pct = st && st.w + st.l >= 20 ? st.w / (st.w + st.l) : null;
    const prev = t.strategy;
    let s, reason;
    const hasStar = top.some(x => x.o >= 88);
    const rank = selfRanks(world)[tid];
    if (((rank <= 8 || (hasStar && rank <= 11)) && (pct == null || pct >= 0.5)) || (pct != null && pct >= 0.63)) { s = 'contend'; reason = `자체 전력 평가 리그 ${rank}위 (${r.toFixed(1)})${hasStar ? ', 슈퍼스타 보유' : ''}`; }
    else if (rank >= 23 || (coreAge <= 24 && rank >= 17) || (pct != null && pct < 0.33)) { s = 'rebuild'; reason = `자체 전력 평가 리그 ${rank}위, 핵심 평균 나이 ${coreAge.toFixed(1)}${pct != null ? `, 승률 ${(pct * 100).toFixed(0)}%` : ''}`; }
    else { s = 'retool'; reason = `중위권 (리그 ${rank}위)`; }
    if (s === 'rebuild' && pct != null && pct >= 0.5) { s = 'retool'; reason += ' · 승률 5할 이상'; }
    // owner influence: impatient, win-hungry owners resist rebuilds
    if (s === 'rebuild' && t.owner.winDesire > 0.8 && t.owner.patience < 0.35 && rank < 26) { s = 'retool'; reason += ' · 구단주가 리빌딩 반대'; }
    if (s === 'contend' && t.owner.wealth < 0.2 && CBA.capStatus(world, tid).level === 'apron2') { s = 'retool'; reason += ' · 구단주 재정 한계'; }
    if (tid === world.userTid) { t.aiStrategyView = { s, reason }; if (!t.strategy || initial) t.strategy = s; return s; }
    t.strategy = s; t.strategyReason = reason;
    if (!initial && prev && prev !== s) {
      news(world, `${t.name}, 운영 방향 전환: ${label(prev)} → ${label(s)} (${reason})`, { teams: [tid], tag: 'strategy' });
      ledger(world, 'strategy', { tid, from: prev, to: s, reason });
    }
    return s;
  }
  function label(s) { return { contend: '윈나우', retool: '리툴링', rebuild: '리빌딩' }[s] || s; }

  const USER_CALL = { base: 0.1, late: 0.25, tries: 5 }; // v0.67: fair-only calls (v0.66) came 1.7~4.0 per two seasons
  function dailyAI(world) {
    const rng = G.rngOf(world);
    if (world.phase !== 'regular') return;
    if (world.day <= world.calendar.tradeDeadline) {
      if (rng.chance(world.day > world.calendar.tradeDeadline - 10 ? 0.9 : 0.6)) G.Trade.aiMarket(world, world.day > world.calendar.tradeDeadline - 10 ? 20 : 12); // v0.52: ×4 attempts — with the resale floor only fair deals pass; real in-season trades 17/27/24 in 2023-25 (BBR), game ~22
      // v0.65 calls to the user (design value): the v0.64 fun test saw 1.3~2.0 offers in two seasons; now about one every
      // two to three weeks, busier in the last ten days before the deadline, and a failed package tries a second caller.
      const callP = (world.day > world.calendar.tradeDeadline - 10 ? USER_CALL.late : USER_CALL.base) * (G.Profile ? G.Profile.callMult(world) : 1);
      if (rng.chance(callP) && !Object.values(world.trades).some(t => t.status === 'awaiting-user')) { for (let k = 0; k < USER_CALL.tries; k++) if (G.Trade.aiOfferToUser(world)) break; }
    }
    if (world.day % 20 === 10) for (const tid of Object.keys(world.teams)) assessStrategy(world, tid);
    if (G.Market) G.Market.daily(world);
    if (G.People) G.People.daily(world);
    if (G.TradeStory) G.TradeStory.daily(world);
    if (G.Talk) G.Talk.daily(world); // v0.82: stale talks expire, promises fall due
    if (G.Contracts) G.Contracts.daily(world);
    if (G.Waivers) G.Waivers.daily(world);
    if (G.CBATalks) G.CBATalks.daily(world);
    if (G.Legacy && world.day === world.calendar.allStar) G.Legacy.allStar(world);
    if (G.Scouts) G.Scouts.reports(world);
    if (G.GLeague) { G.GLeague.aiManage(world); G.GLeague.daily(world); }
    G.FA.aiExtensions(world);
    // in-season FA: fill short rosters with minimum deals
    // v0.54: the market stays open in season — clubs bid (room, mid-level exception) for good free agents still unsigned,
    // whose asks keep falling (FA.asking); offers not taken the same day lapse
    if (world.day % 7 === 0 && world.phase === 'regular' && world.freeAgents.some(id => { const p = world.players[id]; return p.status === 'fa' && G.FA.consensusOvr(world, p) >= 70; })) {
      G.FA.aiOffers(world); G.FA.decide(world);
      for (const o of Object.values(world.offers)) if (o.status === 'pending' && o.tid !== world.userTid) o.status = 'expired';
      fullRosterBids(world);
    }
    if (world.day % 7 === 0) for (const tid of Object.keys(world.teams)) if (tid !== world.userTid) fillRoster(world, tid, 13);
    // decisions for the user's inbox are produced by other modules
  }

  // AI roster compliance: fill to `min` with min contracts, trim to 15 before the season by waiving lowest value.
  // v0.55: in season most clubs carry 15, so a good free agent found no bidder and drifted down to a minimum deal (about
  // 0.75 80+ OVR players a season). A full club with mid-level room cuts its weakest cheap player to sign him at his
  // (falling) ask when he is clearly better — how real teams open a spot for a useful veteran.
  function fullRosterBids(world) {
    const season = world.season, r = CBA.rules(world, season);
    const fas = world.freeAgents.map(id => world.players[id]).filter(p => p.status === 'fa' && !(p.buyoutMkt && !p.buyoutMkt.closed) && G.FA.consensusOvr(world, p) >= 74).sort((a, b) => G.FA.consensusOvr(world, b) - G.FA.consensusOvr(world, a));
    for (const p of fas) {
      const ask = G.FA.asking(world, p, season);
      let best = null;
      for (const tid of Object.keys(world.teams)) {
        if (tid === world.userTid) continue;
        const t = world.teams[tid];
        if (t.strategy === 'rebuild' && p.age > 27) continue;
        if (CBA.rosterCounts(world, tid).standard < 15) continue;
        const pay = CBA.payroll(world, tid, season), used = ((t.exceptionsUsed || {})[season] || {}).mle || 0;
        const mle = (pay <= r.apron1 ? r.ntmle : pay <= r.apron2 ? r.tpmle : 0) - used;
        if (mle < ask || pay + ask > (pay <= r.apron1 ? r.apron1 : r.apron2)) continue;
        const cut = world.teamRoster[tid].map(id => world.players[id]).filter(q => q.contract && q.contract.type !== 'twoway' && CBA.salaryIn(q.contract, season) <= CBA.minSalary(world, q.yos || 0, season) * 1.5)
          .map(q => ({ q, o: G.Scouting.obsOvr(world, tid, q) })).sort((a, b) => a.o - b.o)[0];
        if (!cut || G.Scouting.obsOvr(world, tid, p) - cut.o < 8) continue;
        const score = G.hash01('frb', p.id, tid, world.day); // any club with the room and the need, not the best club first
        if (!best || score > best.score) best = { tid, cut: cut.q, score };
      }
      if (!best) continue;
      G.FA.waive(world, best.tid, best.cut.id);
      const res = G.FA.makeOffer(world, best.tid, p.id, { first: ask, years: Math.min(G.FA.desiredYears(p), 2), startSeason: season });
      if (res && res.ok) G.FA.decide(world);
      for (const o of Object.values(world.offers)) if (o.status === 'pending' && o.tid !== world.userTid) o.status = 'expired';
    }
  }
  // v0.54: a minimum deal only goes to a player who would take one (his ask is near the minimum). Before this the best
  // unsigned free agent was signed at the minimum whatever he asked: about two 80+ OVR players a season (ask ~9× the
  // minimum) joined clubs on minimum deals, a main source of the long-run top-team excess.
  function fillRoster(world, tid, min = 14) {
    let rc = CBA.rosterCounts(world, tid);
    const season = G.FA.signingSeason(world);
    let guard = 0;
    while (rc.standard < min && guard++ < 15) {
      const fa = world.freeAgents.map(id => world.players[id]).filter(p => p.status === 'fa' && !(p.buyoutMkt && !p.buyoutMkt.closed) && G.FA.asking(world, p, season) <= CBA.minSalary(world, p.yos || 0, season) * 1.3).map(p => ({ p, o: G.Scouting.obsOvr(world, tid, p) })).sort((a, b) => b.o - a.o);
      let signed = false;
      for (const c of fa.slice(0, 25)) {
        const mn = CBA.minSalary(world, c.p.yos || 0, season);
        const o = { id: nextId(world, 'O'), pid: c.p.id, tid, salaries: [mn], years: 1, startSeason: season, type: 'min', status: 'pending', day: world.day, faDay: world.faDay || 0, nonGuaranteed: world.phase !== 'regular' }; // camp deals stay non-guaranteed until the guarantee date
        world.offers[o.id] = o;
        if (G.FA.sign(world, o)) { signed = true; break; }
      }
      if (!signed) break;
      rc = CBA.rosterCounts(world, tid);
    }
  }
  function trimRoster(world, tid, max = 15) {
    let rc = CBA.rosterCounts(world, tid);
    while (rc.standard > max) {
      const ps = world.teamRoster[tid].map(id => world.players[id]).filter(p => p.contract.type !== 'twoway').map(p => ({ p, v: G.Value.playerValue(world, tid, p, { taxAware: false, ignoreSalary: true }) - (p.contract.guaranteed === false ? 0.05 : 0) })) /* v0.54: a guaranteed salary is owed either way (dead money), so the cut goes by what the player gives on the court; before this an overpaid 25-year-old 82 OVR starter could be the one cut */.sort((a, b) => a.v - b.v);
      G.FA.waive(world, tid, ps[0].p.id);
      rc = CBA.rosterCounts(world, tid);
    }
    // two-way limit
    const tw = world.teamRoster[tid].map(id => world.players[id]).filter(p => p.contract.type === 'twoway');
    while (tw.length > 3) G.FA.waive(world, tid, tw.pop().id);
  }

  // AI renounces cap holds for free agents it does not value, at FA start.
  function renounceHolds(world) {
    for (const id of world.freeAgents) {
      const p = world.players[id];
      if (!p.lastTid || p.lastTid === world.userTid) continue;
      const v = G.Value.playerValue(world, p.lastTid, { ...p, contract: { start: world.season, end: world.season + 1, salaries: [G.FA.asking(world, p), G.FA.asking(world, p)], type: 'vet' } }, { taxAware: false });
      if (v < 0) p.renounced = true;
    }
  }

  // Coaching carousel after the season
  function coachCarousel(world) {
    const rng = G.rngOf(world);
    for (const tid of Object.keys(world.teams)) {
      const t = world.teams[tid];
      const c = world.coaches[t.coachId];
      const st = world.standingsCache[tid] || { w: 41, l: 41 };
      if (!c) continue;
      c.record.w += st.w; c.record.l += st.l;
      c.tenure = (c.tenure || 0) + 1;
      c.history.push({ season: world.season, tid, w: st.w, l: st.l });
      if (tid === world.userTid) continue; // the user decides about their own coach
      const pct = st.w / Math.max(1, st.w + st.l);
      const expected = t.strategy === 'contend' ? 0.58 : t.strategy === 'retool' ? 0.45 : 0.3;
      if (pct < expected - 0.12 && c.tenure >= 2 && rng.chance(0.55 + (1 - t.owner.patience) * 0.3)) {
        fireCoach(world, tid, `기대 이하 성적 (${st.w}-${st.l})`);
        hireBestCoach(world, tid);
      }
    }
  }
  function fireCoach(world, tid, reason) {
    const t = world.teams[tid]; const c = world.coaches[t.coachId];
    if (!c) return;
    c.tid = null; t.coachId = null;
    news(world, `${t.name}, 감독 ${c.name} 경질 (${reason})`, { teams: [tid], tag: 'staff', important: tid === world.userTid });
    ledger(world, 'coach-fired', { tid, coach: c.id, reason });
  }
  function hireBestCoach(world, tid, coachId = null) {
    const rng = G.rngOf(world);
    const t = world.teams[tid];
    let pool = Object.values(world.coaches).filter(c => !c.tid && !c.retired && !(c.availableFrom > world.season));
    while (pool.length < 5) pool.push(G.World.makeCoach(world, rng, {}));
    const c = coachId ? world.coaches[coachId] : pool.sort((a, b) => (b.quality + G.hashNormal('fit', tid, b.id) * 8) - (a.quality + G.hashNormal('fit', tid, a.id) * 8))[0];
    if (!c || c.tid) return null;
    c.tid = tid; c.tenure = 0; t.coachId = c.id;
    news(world, `${t.name}, 신임 감독 ${c.name} 선임`, { teams: [tid], tag: 'staff' });
    ledger(world, 'coach-hired', { tid, coach: c.id });
    return c;
  }

  // ---------------- Owner
  function setGoals(world) {
    for (const tid of Object.keys(world.teams)) {
      const t = world.teams[tid];
      const plan = tid === world.userTid && world.gm.plan && world.gm.plan.season === world.season && world.gm.plan.plan ? world.gm.plan.plan : null;
      if (plan) { t.strategy = plan; t.strategyReason = 'GM 오프시즌 계획'; }
      const s = plan || (tid === world.userTid ? (t.aiStrategyView ? t.aiStrategyView.s : t.strategy) : t.strategy);
      const r = CBA.rules(world);
      const young = t.expansion && world.season - t.expansion < 3; // new franchises: owners expect patience
      const wins = young ? 22 + (world.season - t.expansion) * 6 : s === 'contend' ? 50 : s === 'retool' ? 41 : 28;
      t.goals = {
        season: world.season, wins: Math.round(wins + (t.owner.winDesire - 0.5) * 8), playoffs: s !== 'rebuild' && !young,
        budget: Math.round((r.tax + CBA.ownerTol(world, tid) * (r.apron2 - r.tax) * 1.3) * (plan === 'contend' && t.owner.taxTolerance >= 0.4 ? 1.08 : plan === 'rebuild' ? 0.92 : 1)), development: s === 'rebuild' ? '유망주 출전시간·성장' : null, plan,
        text: young ? '창단 초기 — 경쟁력 있는 팀 문화와 자산 축적' : s === 'contend' ? '우승 경쟁 — 플레이오프 2라운드 이상' : s === 'retool' ? '플레이오프 진출 경쟁' : '유망주 육성과 자산 축적',
      };
    }
  }

  function evaluateGM(world) {
    const tid = world.userTid; const t = world.teams[tid]; const g = t.goals;
    const st = world.standingsCache[tid] || { w: 0, l: 0 };
    const po = world.playoffs;
    let madePO = false, roundsWon = 0;
    if (po) for (let i = 0; i < po.rounds.length; i++) for (const s of po.rounds[i]) if (s.hi === tid || s.lo === tid) { madePO = true; if (s.winner === tid) roundsWon = i + 1; }
    const champion = po && po.champion === tid;
    const pay = CBA.payroll(world, tid);
    const tax = CBA.luxuryTax(world, tid);
    let score = 0; const notes = [];
    score += (st.w - g.wins) * 0.9; notes.push(`승리 ${st.w} / 목표 ${g.wins}`);
    if (g.playoffs) { score += madePO ? 6 : -8; notes.push(madePO ? '플레이오프 진출' : '플레이오프 실패'); }
    score += roundsWon * 4 + (champion ? 12 : 0);
    if (pay > g.budget) { const over = (pay - g.budget) / 1e6; score -= over * 0.35 * (1 - t.owner.taxTolerance); notes.push(`예산 초과 ${fmtM(pay - g.budget)}`); }
    if (tax > 0) notes.push(`사치세 ${fmtM(tax)}`);
    if (g.development) {
      const young = world.teamRoster[tid].map(id => world.players[id]).filter(p => p.age <= 23);
      const grow = young.reduce((s, p) => s + (p.lastDelta || 0), 0);
      score += clamp(grow * 0.3, -4, 6); notes.push(`유망주 성장 합계 ${grow >= 0 ? '+' : ''}${grow}`);
    }
    const trust0 = world.gm.ownerTrust;
    const OT = { lenient: { up: 1.2, down: 0.75, fire: 15 }, normal: { up: 1, down: 1, fire: 22 }, strict: { up: 0.85, down: 1.25, fire: 30 } }[G.util.tuning(world).owner] || { up: 1, down: 1, fire: 22 };
    world.gm.ownerTrust = clamp(Math.round(world.gm.ownerTrust + score * (0.6 + t.owner.meddling * 0.4) * (score >= 0 ? OT.up : OT.down)), 0, 100);
    world.gm.record.w += st.w; world.gm.record.l += st.l; if (madePO) world.gm.record.playoffs++; if (champion) world.gm.record.titles++;
    const ev = { season: world.season, tid, w: st.w, l: st.l, madePO, roundsWon, champion, payroll: pay, tax, trustBefore: trust0, trustAfter: world.gm.ownerTrust, notes };
    world.gm.evals = world.gm.evals || []; world.gm.evals.push(ev);
    const tenure = world.season - world.gm.jobs[world.gm.jobs.length - 1].from + 1;
    if (world.gm.ownerTrust < OT.fire && tenure >= 2) { fireUserGM(world, '구단주 신뢰 상실'); ev.fired = true; }
    else world.inbox.push({ id: nextId(world, 'I'), kind: 'owner-review', text: `구단주 시즌 평가: 신뢰도 ${trust0} → ${world.gm.ownerTrust} (${notes.join(', ')})`, stop: !!world.settings.notify.owner, day: world.day, season: world.season });
    return ev;
  }

  function fireUserGM(world, reason) {
    const tid = world.userTid;
    const job = world.gm.jobs[world.gm.jobs.length - 1]; job.to = world.season; job.reason = reason;
    world.gm.fired = true;
    news(world, `${world.teams[tid].name}, GM ${world.gm.name} 경질 (${reason})`, { teams: [tid], tag: 'gm', important: true });
    ledger(world, 'gm-fired', { tid, reason });
    // AI GM takes over that team
    const g = G.World.makeGM(world, G.rngOf(world), tid); world.teams[tid].gmId = g.id;
    world.jobOffers = openJobs(world);
    world.inbox.push({ id: nextId(world, 'I'), kind: 'fired', text: `경질되었습니다. GM 커리어 화면에서 다른 구단의 제안을 검토하거나 휴식할 수 있습니다.`, stop: true, day: world.day, season: world.season });
  }

  // GM reputation (0–100): recent report cards (weighted), titles, playoff trips, experience, firings.
  function reputation(world) {
    const g = world.gm, cards = (g.reportCards || []).slice(-5);
    let wsum = 0, gsum = 0; cards.forEach((c, i) => { const wt = i + 1; wsum += wt; gsum += c.gpa * wt; });
    const gpa = wsum ? gsum / wsum : 2;
    const fired = (g.jobs || []).filter(j => j.reason).length;
    const seasons = (g.evals || []).length;
    const parts = { base: 50 + (G.Profile ? G.Profile.repBonus(world) : 0), cards: Math.round((gpa - 2) * 12), titles: (g.record.titles || 0) * 6, playoffs: Math.round((g.record.playoffs || 0) * 1.5), exp: Math.min(5, Math.round(seasons * 0.5)), fired: -6 * fired, scenario: g.scenarioBonus || 0, bench: G.Bench ? G.Bench.repPart(world) : 0 };
    const v = clamp(Object.values(parts).reduce((a, b) => a + b, 0), 5, 95);
    return { value: v, parts, gpa: +gpa.toFixed(2), label: v >= 75 ? '리그 최고 수준' : v >= 60 ? '유능한 GM' : v >= 45 ? '평범' : v >= 30 ? '검증 필요' : '기피 대상' };
  }
  function openJobs(world) {
    const rep = reputation(world).value;
    const teams = Object.values(world.teams).filter(t => t.tid !== world.userTid).map(t => ({ tid: t.tid, s: ((world.standingsCache || {})[t.tid] || { w: 41 }).w })).sort((a, b) => a.s - b.s);
    // more offers and better clubs with a better reputation: low reputation → only the worst clubs call
    const n = rep >= 75 ? 5 : rep >= 60 ? 4 : rep >= 45 ? 3 : rep >= 30 ? 2 : 1;
    const pool = teams.slice(0, Math.min(teams.length, Math.round(6 + rep / 100 * 18)));
    const scored = pool.map((x, i) => ({ x, k: G.hash01('job', world.seed, world.season, x.tid) * (1 + (rep / 40) * (i / pool.length)) })).sort((a, b) => b.k - a.k);
    return scored.slice(0, n).map(o => o.x.tid);
  }
  function takeJob(world, tid) {
    if (!world.jobOffers || !world.jobOffers.includes(tid)) return false;
    const old = world.teams[tid].gmId; if (world.gms[old]) world.gms[old].tid = null;
    world.userTid = tid; world.gm.tid = tid; world.gm.fired = false; world.gm.ownerTrust = Math.round(clamp(45 + (reputation(world).value - 50) * 0.3, 30, 65)); // new owners start from the GM's reputation
    world.gm.jobs.push({ tid, from: world.season + (world.phase === 'draft' ? 1 : 0), to: null });
    world.jobOffers = null;
    news(world, `${world.gm.name}, ${world.teams[tid].name}의 새 GM으로 부임`, { teams: [tid], tag: 'gm', important: true });
    ledger(world, 'gm-hired', { tid });
    setGoals(world);
    return true;
  }

  // ------------------------------------------------------------ GM network: style from each GM's risk/philosophy, a relationship
  // with the user's front office (team.relations[userTid], −5..5) and an interaction history that explains it.
  const PHIL_KO = { analytics: '분석형', 'old-school': '전통형', 'player-dev': '육성형', 'star-hunter': '스타 수집형', value: '가성비형' };
  const GMNet = {
    gm(world, tid) { const t = world.teams[tid]; return t && world.gms ? world.gms[t.gmId] : null; },
    style(world, tid) {
      const g = GMNet.gm(world, tid); if (!g) return { key: 'unknown', label: '—', risk: 0.5 };
      const tone = g.risk >= 0.65 ? '공격적' : g.risk <= 0.35 ? '보수적' : '균형형';
      return { key: g.philosophy, tone, label: `${tone} · ${PHIL_KO[g.philosophy] || g.philosophy}`, risk: g.risk, skill: g.skill };
    },
    rel(world, tid) { const t = world.teams[tid]; const base = clamp((reputation(world).value - 50) / 25, -2, 2) * 0.5 + (G.Profile ? G.Profile.relBase(world) : 0); return clamp((t && t.relations ? (t.relations[world.userTid] || 0) : 0) + base, -5, 5); }, // reputation gives every GM a starting impression of us
    log(world, tid, kind, note, delta = 0) {
      const t = world.teams[tid]; if (!t || tid === world.userTid) return;
      t.relations = t.relations || {};
      if (delta) t.relations[world.userTid] = clamp((t.relations[world.userTid] || 0) + delta, -5, 5);
      const g = GMNet.gm(world, tid); if (!g) return;
      (g.history = g.history || []).push({ season: world.season, day: world.day, kind, note, delta, rel: +(t.relations[world.userTid] || 0).toFixed(2) });
      if (g.history.length > 40) g.history.splice(0, g.history.length - 40);
    },
    // how likely this GM is to call us: risk appetite, relationship, and whether they are buying at all
    callWeight(world, tid) {
      const t = world.teams[tid], st = GMNet.style(world, tid);
      return Math.max(0.05, (0.4 + st.risk) * (1 + GMNet.rel(world, tid) / 5) * (t && t.strategy === 'rebuild' ? 0.5 : 1));
    },
    // extra acceptance margin a GM demands (positive = harder to deal with)
    margin(world, tid, initiator) {
      const g = GMNet.gm(world, tid); if (!g) return 0;
      return (0.5 - g.risk) * 0.02 + (g.philosophy === 'analytics' && initiator === world.userTid ? 0.006 : 0) + (G.Profile ? G.Profile.marginAdj(world, initiator) : 0);
    },
    pickWeighted(list, wfn, h) { const ws = list.map(wfn), tot = ws.reduce((a, b) => a + b, 0); let x = h * tot; for (let i = 0; i < list.length; i++) { x -= ws[i]; if (x <= 0) return list[i]; } return list[list.length - 1]; },
  };
  G.GMNet = GMNet;

  // v0.57 owner sell-off: tax fatigue alone only shrank budgets, so a club with a 98-OVR draftee kept paying (fatigue 0.25,
  // payroll far past the second apron) and won 11 titles in 30 seasons. Once fatigue is ≤ 0.35 and payroll is over the
  // tax line in the off-season, the owner orders one big contract moved: one of the two highest-paid players who are not the
  // club's best, dumped on a club under the tax that absorbs it (cap room or matching filler) for a pick if it values one.
  function ownerSelloff(world) {
    const r = CBA.rules(world), rng = G.rngOf(world), done = [];
    for (const tid of Object.keys(world.teams)) {
      const t = world.teams[tid];
      if (tid === world.userTid || t.selloff === world.season) continue;
      if (CBA.taxFatigue(world, tid) > 0.35 || CBA.payroll(world, tid) <= r.tax) continue; // over the tax line in the off-season (repeater rates)
      t.selloff = world.season;
      const ps = world.teamRoster[tid].map(id => world.players[id]).filter(p => p.contract.type !== 'twoway' && !p.reservedBy);
      const best = ps.slice().sort((a, b) => G.Scouting.obsOvr(world, tid, b) - G.Scouting.obsOvr(world, tid, a))[0];
      const targets = ps.filter(p => p !== best && CBA.salaryIn(p.contract, world.season) >= r.cap * 0.08).sort((a, b) => CBA.salaryIn(b.contract, world.season) - CBA.salaryIn(a.contract, world.season)).slice(0, 2);
      let moved = false;
      for (const target of targets) { if (moved) break;
      const sal = CBA.salaryIn(target.contract, world.season);
      const buyers = Object.keys(world.teams).filter(b => b !== tid && b !== world.userTid && CBA.payroll(world, b) < r.tax).sort((a, b) => CBA.payroll(world, a) - CBA.payroll(world, b)).slice(0, 12);
      for (const b of buyers) {
        // a salary dump: the buyer absorbs the contract (cap room, or the matching rules with cheap filler going back)
        // and sends a pick; the owner's order overrides the seller's own valuation
        const tr = G.Trade.newTrade(world, [tid, b], tid);
        G.Trade.addAsset(world, tr, tid, 'player', target.id, b);
        const fillers = world.teamRoster[b].map(id => world.players[id]).filter(p => p.contract.type !== 'twoway' && !p.reservedBy && CBA.salaryIn(p.contract, world.season) <= sal * 0.3).sort((x, y) => G.Value.playerValue(world, b, x) - G.Value.playerValue(world, b, y));
        for (let i = 0; i < 3 && !CBA.validateTrade(world, tr).ok && fillers[i]; i++) G.Trade.addAsset(world, tr, b, 'player', fillers[i].id, tid);
        const pick = Object.values(world.picks).filter(k => k.owner === b && !k.used && G.CBA.pickTradable(world, k) && !k.reservedBy && k.year > world.season && k.year <= world.season + 7).sort((x, y) => G.Value.pickValue(world, b, x) - G.Value.pickValue(world, b, y))[0];
        if (pick) { G.Trade.addAsset(world, tr, b, 'pick', pick.id, tid); if (G.Trade.aiDecision(world, tr, b).ev.delta <= 0) G.Trade.removeAsset(world, tr, b, 'pick', pick.id); }
        // a buyer that does not want the contract is paid to take it: up to two far-future firsts, then up to three seconds
        const avail = Object.values(world.picks).filter(k => k.owner === tid && !k.used && G.CBA.pickTradable(world, k) && !k.reservedBy && k.year > world.season && k.year <= world.season + 7 && !tr.dest[k.id]).sort((x, y) => y.year - x.year);
        const sweet = avail.filter(k => k.round === 1).slice(0, 2).concat(avail.filter(k => k.round === 2).slice(0, 3));
        for (let i = 0; i < sweet.length && G.Trade.aiDecision(world, tr, b).ev.delta <= 0; i++) G.Trade.addAsset(world, tr, tid, 'pick', sweet[i].id, b);
        const v = CBA.validateTrade(world, tr), rep = v.report[tid];
        const shed = rep ? rep.pre - rep.post : 0;
        const ok = v.ok && shed >= sal * 0.4 && G.Trade.aiDecision(world, tr, b).ev.delta > 0;
        if (!ok) { delete world.trades[tr.id]; continue; }
        tr.status = 'agreed'; tr.history.push({ day: world.day, actor: tid, action: 'owner-selloff', note: '구단주 지시: 사치세 부담 정리' });
        const res = G.Trade.execute(world, tr);
        if (res.ok) { moved = true; done.push({ tid, pid: target.id, to: b }); G.util.news(world, `[구단주 지시] ${t.name}, 사치세 누적으로 ${target.name} 트레이드 (${world.teams[b].abbr}행, 페이롤 −${G.util.fmtM(shed)})`, { teams: [tid, b], tag: 'transaction', important: true }); }
        break;
      }
      }
    }
    return done;
  }

  G.AI = { ownerSelloff, assessStrategy, dailyAI, fillRoster, trimRoster, renounceHolds, coachCarousel, fireCoach, hireBestCoach, label };
  // ------------------------------------------------------------ AI GM carousel: underperforming GMs are fired, the pool is hired from,
  // and a GM's relationship with the user's front office travels with him (stored on the GM, mirrored on his current team).
  function gmRecord(world, g) { const h = g.results || []; return h.length ? h.reduce((a, x) => a + x.score, 0) / h.length : 0; }
  function gmCarousel(world) {
    const rng = G.rngOf(world), moves = [];
    for (const tid of Object.keys(world.teams)) {
      if (tid === world.userTid) continue;
      const t = world.teams[tid], g = world.gms[t.gmId]; if (!g) continue;
      const st = (world.standingsCache || {})[tid] || { w: 41, l: 41 };
      const pct = st.w / Math.max(1, st.w + st.l), exp = t.strategy === 'contend' ? 0.58 : t.strategy === 'retool' ? 0.47 : 0.33;
      (g.results = g.results || []).push({ season: world.season, tid, score: +(pct - exp).toFixed(3) }); if (g.results.length > 12) g.results.shift();
      g.tenure = (g.tenure || 0) + 1;
      const recent = g.results.filter(x => x.tid === tid).slice(-3);
      const bad = recent.filter(x => x.score < -0.05).length;
      // fired after repeated shortfalls (owner patience matters), or leaves for other reasons (≈3%/season)
      if ((g.tenure >= 2 && bad >= 2 && rng.chance(0.45 + (1 - t.owner.patience) * 0.4)) || (g.tenure >= 2 && rng.chance(0.07))) moves.push(tid);
    }
    for (const tid of moves) {
      const t = world.teams[tid], old = world.gms[t.gmId];
      old.relUser = (t.relations || {})[world.userTid] || 0; old.tid = null; old.firedFrom = tid; old.firedSeason = world.season; old.tenure = 0;
      // hire: best record among unemployed GMs who have rested a season, else a new GM
      const pool = Object.values(world.gms).filter(x => x.tid == null && x.id !== old.id && (x.firedSeason == null || x.firedSeason < world.season) && (x.results || []).length);
      pool.sort((a, b) => gmRecord(world, b) - gmRecord(world, a));
      let g = pool.length && gmRecord(world, pool[0]) > -0.03 && rng.chance(0.7) ? pool[0] : null;
      const fresh = !g; if (!g) g = G.World.makeGM(world, rng, tid);
      g.tid = tid; g.tenure = 0; t.gmId = g.id;
      t.relations = t.relations || {}; t.relations[world.userTid] = g.relUser || 0;
      ledger(world, 'gm-carousel', { tid, out: old.id, in: g.id, fresh });
      news(world, `${t.name}, ${old.name} 단장 경질 — ${fresh ? `신임 ${g.name} 단장 선임` : `${g.name} 단장 영입(전 ${g.firedFrom && world.teams[g.firedFrom] ? world.teams[g.firedFrom].abbr : '무소속'})`}`, { teams: [tid], tag: 'league' });
      if (G.GMNet) G.GMNet.log(world, tid, 'gm-change', `${g.name} 단장 부임${g.relUser ? ` (우리와의 관계 ${g.relUser > 0 ? '+' : ''}${g.relUser.toFixed(1)} 승계)` : ''}`, 0);
      if (G.Mail && Math.abs(g.relUser || 0) >= 1.5) G.Mail.send(world, { cat: 'market', from: { name: g.name, role: `${t.name} 신임 단장`, tid }, subject: g.relUser > 0 ? `${t.abbr}에서 다시 인사드립니다` : `${t.abbr} 단장으로 왔습니다`, body: [g.relUser > 0 ? `${t.name} 단장을 맡게 됐습니다. 예전처럼 좋은 거래를 해 봅시다.` : `${t.name} 단장이 됐습니다. 지난 일은 잊기 어렵지만, 거래는 거래입니다.`, `(관계 ${g.relUser > 0 ? '+' : ''}${g.relUser.toFixed(1)}이 새 구단으로 이어집니다)`] });
      if (G.Mail && Math.abs(old.relUser) >= 1.5) G.Mail.send(world, { cat: 'media', from: { name: '리그 담당 기자', role: '언론' }, subject: `${old.name} 단장, ${t.abbr}에서 경질`, body: [`${old.relUser > 0 ? '우리와 거래가 잦았던' : '우리와 껄끄러웠던'} ${old.name} 단장이 ${t.name}에서 물러났다. 다른 구단에서 다시 만날 수 있다.`] });
    }
    return moves.length;
  }

  G.Owner = { setGoals, evaluateGM, fireUserGM, openJobs, takeJob, reputation, gmCarousel };
})(globalThis.NBAGM = globalThis.NBAGM || {});
