// Free agency, offers, player/agent decisions, RFA matching, extensions, waivers.
(function (G) {
  'use strict';
  const { clamp, ledger, news, nextId, fmtM } = G.util;
  const CBA = G.CBA;

  function consensusOvr(world, p) { return clamp(G.Scouting.trueOvr(p) + G.hashNormal('league', p.id, world.season) * 2.5, 25, 99); }

  function asking(world, p, season = world.season) {
    const o = consensusOvr(world, p);
    let a = G.Value.marketSalary(world, o, p.age, season) * (0.92 + p.personality.ego / 400);
    if (p.rings && p.rings.includes(season - 1)) a *= 1.07; // champions' market leverage
    const days = world.phase === 'freeagency' ? world.faDay || 0 : 30;
    a *= clamp(1 - Math.max(0, days - 3) * 0.012, 0.65, 1);
    const yos = p.yos || 0;
    return Math.round(clamp(a, CBA.minSalary(world, yos, season), CBA.maxSalary(world, yos, season)));
  }
  function desiredYears(p) { return p.age >= 33 ? 1 : p.age >= 30 ? 2 : p.age >= 27 ? 3 : 4; }

  function signingSeason(world) { return world.phase === 'draft' ? world.season + 1 : world.season; }

  function makeOffer(world, tid, pid, terms) {
    const p = world.players[pid];
    const startSeason = terms.startSeason || signingSeason(world);
    const years = clamp(terms.years || 1, 1, 5);
    const raise = terms.raise != null ? terms.raise : 0.05;
    const salaries = terms.salaries || CBA.buildSalaries(Math.round(terms.first), years, raise);
    const offer = { id: nextId(world, 'O'), pid, tid, salaries, years: salaries.length, startSeason, type: terms.type || 'vet', status: 'pending', day: world.day, faDay: world.faDay || 0, season: world.season, role: terms.role || null, playerOption: !!terms.playerOption, nonGuaranteed: !!terms.nonGuaranteed, partial: terms.partial || 0, kicker: terms.type === 'twoway' || terms.type === 'min' ? 0 : clamp(Number(terms.kicker) || 0, 0, 0.15) };
    const v = CBA.validateSigning(world, tid, pid, offer);
    if (!v.ok) return { ok: false, errors: v.errors };
    offer.exception = v.exception; offer.hardCap = v.hardCap;
    // one pending offer per team per player
    for (const o of Object.values(world.offers)) if (o.pid === pid && o.tid === tid && o.status === 'pending') o.status = 'withdrawn';
    world.offers[offer.id] = offer;
    if (tid === world.userTid) world.decisions.push({ season: world.season, day: world.day, kind: 'fa-offer', text: `${p.name}에게 ${offer.years}년 ${fmtM(salaries.reduce((a, b) => a + b, 0))} 제안 (${v.exception})` });
    return { ok: true, offer };
  }

  // Player (agent) utility of an offer — independent preferences, not just money.
  function utility(world, p, o) {
    const ask = asking(world, p, o.startSeason);
    const team = world.teams[o.tid];
    const money = o.salaries[0] / Math.max(1, ask);
    const total = o.salaries.reduce((a, b) => a + b, 0) / Math.max(1, ask * desiredYears(p));
    const yearsFit = 1 - Math.abs(o.years - desiredYears(p)) * 0.06;
    const strength = clamp((G.Value.teamRating(world, o.tid) - 72) / 12, 0, 1);
    // expected role: where he'd rank on the roster by the team's view
    const roster = world.teamRoster[o.tid].map(id => G.Scouting.obsOvr(world, o.tid, world.players[id])).sort((a, b) => b - a);
    const mine = G.Scouting.obsOvr(world, o.tid, p);
    const rank = roster.filter(x => x > mine).length;
    const role = rank <= 1 ? 1 : rank <= 4 ? 0.75 : rank <= 7 ? 0.45 : 0.15;
    const pers = p.personality;
    const wMoney = 0.55 + pers.money / 160, wWin = pers.winning / 110 * (p.age >= 29 ? 1.3 : 0.8), wRole = 0.15 + pers.ego / 250, wMarket = 0.04 + pers.family / 900;
    let u = wMoney * (0.65 * money + 0.35 * total) + wWin * strength * 0.35 + wRole * role * 0.4 + wMarket * (team.market - 3) * 0.5 + 0.06 * yearsFit;
    if (p.lastTid === o.tid) u += (pers.loyalty - 40) / 500 + ((p.morale == null ? 60 : p.morale) - 55) / 400; // happy players re-sign more easily
    if (o.role === 'starter' && rank <= 5) u += 0.05;
    if (o.playerOption) u += 0.03;
    if (o.kicker) u += o.kicker * 0.35; // trade kicker is a protection players value
    const coach = world.coaches[team.coachId];
    if (coach) u += (coach.quality - 55) / 1500;
    const trust = (team.relations && team.relations['agent:' + p.id]) || 0;
    const repB = team.tid === world.userTid && G.Owner && G.Owner.reputation ? (G.Owner.reputation(world).value - 50) / 2500 : 0; // agents read the GM's reputation
    return u + trust * 0.02 + repB;
  }

  function reservation(world, p) {
    const days = world.phase === 'freeagency' ? world.faDay || 0 : 25;
    const o = consensusOvr(world, p);
    return (o >= 80 ? 0.9 : o >= 70 ? 0.82 : 0.7) - days * 0.012;
  }

  function sign(world, o, viaMatch = false) {
    const p = world.players[o.pid];
    const v = CBA.validateSigning(world, o.tid, o.pid, o);
    if (!v.ok) { o.status = 'invalid'; o.errors = v.errors; return false; }
    world.freeAgents = world.freeAgents.filter(id => id !== p.id);
    const sameTeam = p.birdTid === o.tid;
    p.contract = { start: o.startSeason, end: o.startSeason + o.salaries.length - 1, salaries: o.salaries.slice(), type: o.type === 'min' ? 'min' : o.type === 'twoway' ? 'twoway' : 'vet', options: o.playerOption ? [{ season: o.startSeason + o.salaries.length - 1, kind: 'PO' }] : [], guaranteed: true, signed: world.season, exception: v.exception, kicker: o.kicker || 0 };
    if (o.nonGuaranteed && o.type !== 'twoway' && G.Contracts) G.Contracts.makeNonGuaranteed(world, p.contract, o.partial || 0);
    p.tid = o.tid; p.status = 'active'; p.signedDay = world.day; p.signedSeason = world.season; p.rfa = false; p.faSeasons = 0;
    if (!sameTeam) { p.birdTid = o.tid; p.birdYears = 1; }
    world.teamRoster[o.tid].push(p.id);
    const t = world.teams[o.tid];
    if (v.exception === 'NT-MLE' || v.exception === 'TP-MLE') { t.exceptionsUsed[o.startSeason] = t.exceptionsUsed[o.startSeason] || {}; t.exceptionsUsed[o.startSeason].mle = (t.exceptionsUsed[o.startSeason].mle || 0) + o.salaries[0]; }
    if (v.exception === 'EXP') { t.exceptionsUsed[o.startSeason] = t.exceptionsUsed[o.startSeason] || {}; t.exceptionsUsed[o.startSeason].exp = (t.exceptionsUsed[o.startSeason].exp || 0) + o.salaries[0]; }
    if (v.exception === 'BAE') { t.exceptionsUsed[o.startSeason] = t.exceptionsUsed[o.startSeason] || {}; t.exceptionsUsed[o.startSeason].bae = true; }
    if (v.hardCap && !(t.hardCap && t.hardCap.season === o.startSeason)) t.hardCap = { season: o.startSeason, ...v.hardCap };
    o.status = 'accepted'; o.exception = v.exception;
    for (const x of Object.values(world.offers)) if (x.pid === p.id && x.status === 'pending' && x.id !== o.id) x.status = 'rejected';
    ledger(world, 'signing', { pid: p.id, tid: o.tid, salaries: o.salaries, exception: v.exception, start: o.startSeason, viaMatch });
    p.transactions.push({ season: world.season, day: world.day, kind: 'sign', tid: o.tid });
    const big = o.salaries[0] >= CBA.rules(world, o.startSeason).cap * 0.08;
    if (big || o.tid === world.userTid) news(world, `${t.abbr}, ${p.name}와 ${o.salaries.length}년 ${fmtM(o.salaries.reduce((a, b) => a + b, 0))} 계약${viaMatch ? ' (오퍼시트 매칭)' : ''} [${v.exception}]`, { teams: [o.tid], tag: 'fa', important: o.tid === world.userTid });
    if (o.tid === world.userTid) world.gm.signings++;
    return true;
  }

  // Player decisions for one day.
  function decide(world) {
    const rng = G.rngOf(world);
    const byPlayer = {};
    for (const o of Object.values(world.offers)) if (o.status === 'pending') (byPlayer[o.pid] = byPlayer[o.pid] || []).push(o);
    for (const pid of Object.keys(byPlayer)) {
      const p = world.players[pid];
      if (p.status !== 'fa') { byPlayer[pid].forEach(o => o.status = 'void'); continue; }
      if (p.pendingMatch) continue;
      const cons = consensusOvr(world, p);
      const waitDays = cons >= 82 ? 3 : cons >= 72 ? 2 : 1;
      const offers = byPlayer[pid].filter(o => (world.phase !== 'freeagency') || (world.faDay - o.faDay) >= 1);
      if (!offers.length) continue;
      if (world.phase === 'freeagency' && world.faDay < waitDays && offers.length < 3) continue;
      const scored = offers.map(o => ({ o, u: utility(world, p, o) + rng.normal(0, 0.03) })).sort((a, b) => b.u - a.u);
      const best = scored[0];
      if (best.u < reservation(world, p)) {
        // reject lowball offers; a counter hint is stored for the user
        for (const s of scored) if (s.u < reservation(world, p) - 0.1 || world.faDay - s.o.faDay > 4) { s.o.status = 'rejected'; s.o.reason = '제안 조건이 기대치에 못 미침'; s.o.hint = Math.round(asking(world, p, s.o.startSeason)); }
        continue;
      }
      // RFA: original team gets right of first refusal
      if (p.rfa && p.lastTid && best.o.tid !== p.lastTid) {
        const orig = p.lastTid;
        if (orig === world.userTid) {
          p.pendingMatch = { offerId: best.o.id, deadline: (world.faDay || 0) + 2 };
          world.inbox.push({ id: nextId(world, 'I'), kind: 'rfa-match', pid, offerId: best.o.id, text: `RFA ${p.name}: ${world.teams[best.o.tid].abbr}가 ${best.o.years}년 ${fmtM(best.o.salaries.reduce((a, b) => a + b, 0))} 오퍼시트 — 매칭 여부 결정 필요`, stop: true, day: world.day, season: world.season });
          continue;
        }
        const val = G.Value.playerValue(world, orig, { ...p, contract: { start: best.o.startSeason, end: best.o.startSeason + best.o.years - 1, salaries: best.o.salaries, type: 'vet' } });
        if (val > 0.02) {
          const mo = { ...best.o, id: nextId(world, 'O'), tid: orig, status: 'pending' };
          const ok = CBA.validateSigning(world, orig, pid, mo).ok;
          if (ok) { world.offers[mo.id] = mo; best.o.status = 'matched'; sign(world, mo, true); continue; }
        }
      }
      sign(world, best.o);
    }
  }

  function userMatch(world, pid, match) {
    const p = world.players[pid];
    if (!p.pendingMatch) return false;
    const o = world.offers[p.pendingMatch.offerId];
    p.pendingMatch = null;
    world.inbox = world.inbox.filter(i => !(i.kind === 'rfa-match' && i.pid === pid));
    if (match) {
      const mo = { ...o, id: nextId(world, 'O'), tid: world.userTid, status: 'pending' };
      world.offers[mo.id] = mo; o.status = 'matched';
      const ok = sign(world, mo, true);
      world.decisions.push({ season: world.season, day: world.day, kind: 'rfa', text: `${p.name} 오퍼시트 ${ok ? '매칭' : '매칭 실패(규정)'}` });
      if (!ok) sign(world, o);
      return ok;
    }
    world.decisions.push({ season: world.season, day: world.day, kind: 'rfa', text: `${p.name} 오퍼시트 매칭 포기` });
    sign(world, o);
    return true;
  }

  // AI teams' FA behaviour for one day.
  function aiOffers(world) {
    const rng = G.rngOf(world);
    const season = signingSeason(world);
    // Precompute once per day (perf): FA shortlist by consensus rating, asking prices, existing offer pairs, pending counts.
    const fas = world.freeAgents.map(id => world.players[id]).filter(p => p.status === 'fa').map(p => ({ p, c: consensusOvr(world, p) })).filter(x => x.c >= 50).sort((a, b) => b.c - a.c).slice(0, 90).map(x => x.p);
    if (!fas.length) return;
    const askOf = new Map(fas.map(p => [p.id, asking(world, p, season)]));
    const offered = new Set(), pendingBy = {};
    for (const o of Object.values(world.offers)) { if (o.status !== 'withdrawn') offered.add(o.pid + '|' + o.tid); if (o.status === 'pending') pendingBy[o.tid] = (pendingBy[o.tid] || 0) + 1; }
    const tids = rng.shuffle(Object.keys(world.teams).filter(t => t !== world.userTid));
    for (const tid of tids) {
      const t = world.teams[tid];
      const rc = CBA.rosterCounts(world, tid);
      const pending = pendingBy[tid] || 0;
      const maxStd = world.phase === 'regular' ? 15 : 15;
      if (rc.standard + pending >= maxStd) continue;
      if (pending >= 2) continue;
      const pay = CBA.payroll(world, tid, season);
      const r = CBA.rules(world, season);
      const ownerLimit = r.tax + t.owner.taxTolerance * (r.apron2 - r.tax) * 1.2 + (t.strategy === 'contend' ? 12e6 * t.owner.winDesire : -6e6);
      // Salary floor (real CBA: 90% of the cap; a shortfall is paid to the players anyway). Money under the floor is "free",
      // so clubs below it spend — the stagnation analysis (v0.21) found stuck rebuilders sitting far under the cap with idle cash.
      const floorGap = Math.max(0, (r.floor || r.cap * 0.9) - pay);
      // candidates by value to this team at roughly the asking price
      const cands = [];
      for (const p of fas) {
        if (offered.has(p.id + '|' + tid)) continue;
        const ask = askOf.get(p.id);
        const yrs = desiredYears(p);
        const obs = G.Scouting.obsOvr(world, tid, p);
        if (obs < 52) continue;
        const fair = G.Value.marketSalary(world, obs, p.age, season);
        const surplus = (fair - ask) / r.cap + (t.strategy === 'contend' ? (obs - 70) * 0.004 : 0) + (t.strategy === 'rebuild' ? (p.age <= 25 ? 0.02 : floorGap > 0 && p.age <= 30 ? 0 : -0.02) : 0) + (floorGap > 0 ? Math.min(ask, floorGap) / r.cap * 0.8 : 0);
        // keeping your own core (Bird rights) is how real teams end up in the tax: contenders/retoolers pay market price for them
        const core = p.birdTid === tid && p.lastTid === tid && obs >= 70 && t.strategy !== 'rebuild' && p.age <= 32;
        cands.push({ p, ask, yrs, obs, fair, core, score: surplus + obs / 1000 + (core ? 0.08 : 0) });
      }
      cands.sort((a, b) => b.score - a.score);
      for (const c of cands.slice(0, 6)) {
        let first = c.core ? c.ask * rng.range(0.97, 1.03) : Math.min(c.ask * rng.range(0.92, 1.06), c.fair * 1.05 + Math.min(floorGap, c.ask * 0.15)); // under the floor, overpaying a little costs nothing
        if (c.score < -0.02) continue;
        if (pay + first > ownerLimit + (c.core ? t.owner.taxTolerance * 25e6 : 0) && c.ask > CBA.minSalary(world, c.p.yos, season) * 1.05) continue; // owner budget, separate from legality
        // Try mechanisms in order: room/bird/MLE/min
        const terms = { first, years: c.yrs, startSeason: season, raise: c.p.birdTid === tid ? 0.08 : 0.05, kicker: c.obs >= 76 && rng.chance(0.35) ? (c.obs >= 82 ? 0.15 : 0.1) : 0 };
        let res = makeOffer(world, tid, c.p.id, terms);
        if (!res.ok) {
          const mn = CBA.minSalary(world, c.p.yos || 0, season);
          if (c.obs <= 70 || c.ask <= mn * 1.3) res = makeOffer(world, tid, c.p.id, { first: mn, years: 1, startSeason: season, type: 'min' });
        }
        if (res.ok) break;
      }
    }
  }

  function faDay(world) {
    aiOffers(world);
    decide(world);
    // expire stale offers
    for (const o of Object.values(world.offers)) if (o.status === 'pending' && (world.faDay - o.faDay) > 6 && world.phase === 'freeagency') o.status = 'expired';
    world.faDay = (world.faDay || 0) + 1;
  }

  // Release a player: remaining guaranteed money becomes dead money on the cap.
  // Stretch provision: remaining guaranteed money spread over 2N+1 seasons (in-season: future years only; off-season: incl. current).
  function stretchPlan(world, tid, p) {
    const c = p.contract; if (!c || c.guaranteed === false) return null;
    const inSeason = ['regular', 'playin', 'playoffs'].includes(world.phase);
    const from = inSeason ? world.season + 1 : world.season;
    const years = []; for (let s = Math.max(from, c.start); s <= c.end; s++) years.push(CBA.salaryIn(c, s));
    const N = years.length; if (!N) return null;
    const total = years.reduce((a, b) => a + b, 0), span = 2 * N + 1, per = Math.round(total / span);
    const plan = []; if (inSeason) plan.push({ season: world.season, amount: CBA.salaryIn(c, world.season), note: `${p.name} 웨이브` });
    for (let i = 0; i < span; i++) plan.push({ season: from + i, amount: per, note: `${p.name} 스트레치 (${i + 1}/${span})`, stretched: true });
    // game rule from the 2023 CBA's stretch limit: stretched dead money ≤ 15% of the cap in any season
    const t = world.teams[tid]; let error = null;
    for (const d of plan.filter(x => x.stretched)) { const existing = (t.deadMoney || []).filter(x => x.stretched && x.season === d.season).reduce((a, b) => a + b.amount, 0); if (existing + d.amount > CBA.rules(world, d.season).cap * 0.15) { error = `${d.season - 1}-${String(d.season).slice(2)} 시즌 스트레치 데드캡이 캡의 15%를 넘습니다.`; break; } }
    return { plan, total, span, per, error };
  }
  function waive(world, tid, pid, opts = {}) {
    const p = world.players[pid];
    if (!p || p.tid !== tid) return { ok: false, error: '해당 구단 소속이 아닙니다.' };
    let dead = [];
    if (opts.stretch) { const sp = stretchPlan(world, tid, p); if (!sp) return { ok: false, error: '스트레치할 보장 잔액이 없습니다.' }; if (sp.error) return { ok: false, error: sp.error }; dead = sp.plan; }
    else if (p.contract && p.contract.guaranteed !== false) for (let s = Math.max(world.season, p.contract.start); s <= p.contract.end; s++) { const a = CBA.salaryIn(p.contract, s); if (a > 0) dead.push({ season: s, amount: a, note: `${p.name} 웨이브` }); }
    else if (p.contract && p.contract.type !== 'ten-day') { const accrued = world.phase === 'regular' && p.contract.start === world.season ? Math.round(CBA.salaryIn(p.contract, world.season) * clamp(world.day / 172, 0, 1)) : 0; const a = accrued + (p.contract.partial || 0); if (a > 0) dead.push({ season: world.season, amount: a, note: `${p.name} 웨이브 (비보장${p.contract.partial ? `, 부분보장 ${fmtM(p.contract.partial)}` : ''}${accrued ? ', 일할 계산' : ''})` }); }
    const t = world.teams[tid];
    t.deadMoney = (t.deadMoney || []).concat(dead);
    world.teamRoster[tid] = world.teamRoster[tid].filter(id => id !== pid);
    p.tid = null; p.status = 'fa'; p.lastTid = tid; p.birdTid = null; p.birdYears = 0; p.contract = { ...p.contract, expired: true, waived: true };
    world.freeAgents.push(pid);
    p.waivedSeason = world.season; p.waivedSalary = CBA.salaryIn({ ...p.contract, expired: false }, world.season);
    ledger(world, 'waive', { pid, tid, dead });
    news(world, `${t.abbr}, ${p.name} 방출${dead.length ? ` (데드캡 ${fmtM(dead.reduce((a, b) => a + b.amount, 0))})` : ''}`, { teams: [tid], tag: 'transaction' });
    const claim = opts.noClaim ? null : waiverClaim(world, p, tid, dead);
    return { ok: true, dead, claimedBy: claim };
  }
  // Waivers (CBA): during the season a waived player under contract can be claimed, worst record first. The claiming
  // club takes over the contract (it needs a roster spot and room under the cap, or a minimum-level salary); the
  // waiving club's dead money for him disappears. AI clubs claim only players they value.
  function waiverClaim(world, p, fromTid, dead) {
    if (!['regular', 'preseason'].includes(world.phase) || !p.contract || p.contract.type === 'ten-day' || p.contract.type === 'twoway') return null;
    const season = world.season, sal = CBA.salaryIn({ ...p.contract, expired: false }, season);
    if (sal <= 0) return null;
    const r = CBA.rules(world, season), minS = CBA.minSalary(world, p.yos || 0, season);
    const stand = (world.standingsCache && Object.keys(world.standingsCache).length) ? G.Season.standings(world).slice().reverse().map(x => x.tid) : Object.keys(world.teams);
    for (const tid of stand) {
      if (tid === fromTid || tid === world.userTid || !world.teams[tid]) continue;
      if (CBA.rosterCounts(world, tid).standard >= CBA.maxStandard(world, tid)) continue;
      const pay = CBA.payroll(world, tid, season);
      if (!(pay + sal <= r.cap || sal <= minS * 1.05)) continue;
      const restore = { ...p.contract, expired: false, waived: false };
      const v = G.Value.playerValue(world, tid, { ...p, contract: restore });
      if (v < (sal <= minS * 1.05 ? 0.012 : 0.03)) continue; // a minimum-salary claim costs little, so useful depth gets claimed
      // claim
      p.contract = restore; p.status = 'active'; p.tid = tid; p.birdTid = tid; p.devFocus = null; p.mentor = null;
      world.freeAgents = world.freeAgents.filter(id => id !== p.id); world.teamRoster[tid].push(p.id);
      const ft = world.teams[fromTid]; ft.deadMoney = (ft.deadMoney || []).filter(d => !dead.includes(d));
      p.transactions.push({ season, day: world.day, kind: 'waiver-claim', from: fromTid, to: tid });
      ledger(world, 'waiver-claim', { pid: p.id, from: fromTid, to: tid, salary: sal });
      news(world, `${world.teams[tid].abbr}, 웨이버 클레임으로 ${p.name} 영입 (${world.teams[fromTid].abbr} 방출, 계약 승계 ${fmtM(sal)})`, { teams: [tid, fromTid], tag: 'transaction', important: fromTid === world.userTid });
      return tid;
    }
    return null;
  }

  // Extension: signed now, effective from the season after the current contract ends.
  function offerExtension(world, tid, pid, first, years) {
    const p = world.players[pid];
    const errors = [];
    if (!p || p.tid !== tid) errors.push('소속 선수가 아닙니다.');
    if (p.contract.end !== world.season) errors.push('연장은 계약 마지막 시즌 선수만 가능합니다(이 버전).');
    if (p.extension) errors.push('이미 연장 계약이 체결되어 있습니다.');
    const start = world.season + 1;
    const cur = CBA.salaryIn(p.contract, world.season);
    const mxf = CBA.maxSalaryFor(world, { ...p, yos: (p.yos || 0) + 1 }, tid, start, p.contract.type === 'rookie' ? 'rookie-ext' : 'vet-ext');
    const designated = /슈퍼맥스|로즈/.test(mxf.tag);
    if (first > Math.max(cur * 1.4, p.contract.type === 'rookie' || designated ? mxf.max : 0) + 1 && first > cur * 1.4) errors.push(`연장 첫해 연봉 한도 초과 (현재 연봉의 140% ${fmtM(cur * 1.4)}${p.contract.type === 'rookie' ? ' 또는 루키 맥스' : ''}).`);
    if (first > mxf.max + 1) errors.push(`최대 연봉 초과 (${mxf.tag} ${fmtM(mxf.max)}).`);
    if (years < 1 || years > (p.contract.type === 'rookie' ? 5 : 4)) errors.push('연장 기간 범위 오류.');
    if (errors.length) return { ok: false, errors };
    const salaries = CBA.buildSalaries(first, years, 0.08);
    const o = { tid, pid, salaries, years, startSeason: start, type: 'vet' };
    const u = utility(world, p, o);
    const need = reservation(world, p) + 0.06 - (p.personality.loyalty - 50) / 600 - (p.extGoodwill === world.season ? 0.02 : 0); // goodwill from answering the agent's letter
    if (u < need) return { ok: false, errors: [`${p.name} 측 에이전트가 거절했습니다 — 조건이 FA 시장 기대치보다 낮다고 판단.`], rejected: true };
    p.extension = { start, end: start + years - 1, salaries, signedSeason: world.season, signedDay: world.day };
    ledger(world, 'extension', { pid, tid, salaries, start });
    news(world, `${world.teams[tid].abbr}, ${p.name}와 ${years}년 ${fmtM(salaries.reduce((a, b) => a + b, 0))} 연장 계약 (${G.util.seasonLabel(start)} 발효)`, { teams: [tid], tag: 'contract', important: tid === world.userTid });
    return { ok: true };
  }

  // At rollover, extensions replace expiring contracts (before free agency).
  function applyExtensions(world, oldSeason) {
    for (const id in world.players) {
      const p = world.players[id];
      if (p.extension && p.contract && p.contract.end === oldSeason && p.status === 'active') {
        p.contract = { start: p.extension.start, end: p.extension.end, salaries: p.extension.salaries, type: 'vet', options: [], guaranteed: true, signed: p.extension.signedSeason };
        p.extension = null;
      }
    }
  }

  // AI in-season extensions for valuable players entering their final year.
  function aiExtensions(world) {
    const rng = G.rngOf(world);
    for (const tid of Object.keys(world.teams)) {
      if (tid === world.userTid) continue;
      for (const id of world.teamRoster[tid]) {
        const p = world.players[id];
        if (!p.contract || p.contract.end !== world.season || p.extension || p.contract.type === 'twoway') continue;
        if (!rng.chance(0.02)) continue;
        const obs = G.Scouting.obsOvr(world, tid, p);
        if (obs < 72 || p.age > 31) continue;
        const ask = asking(world, p, world.season + 1);
        offerExtension(world, tid, id, Math.min(ask * 1.02, CBA.maxSalary(world, (p.yos || 0) + 1, world.season + 1)), desiredYears(p));
      }
    }
  }

  // ---- Sign-and-trade: the former team re-signs its free agent (Bird rights) and trades him in one transaction.
  // Rules: ≥3 years, raises ≤5%, receiving team hard-capped at the first apron (2023 CBA). Atomic: any failure restores everything.
  function signAndTrade(world, fromTid, toTid, pid, terms, comp) {
    const p = world.players[pid];
    const errors = [];
    if (world.phase !== 'freeagency') errors.push('사인앤트레이드는 FA 기간에만 가능합니다.');
    if (!p || p.status !== 'fa') errors.push('FA 선수가 아닙니다.');
    else if (p.lastTid !== fromTid || p.birdTid !== fromTid) errors.push('원소속 구단이 Bird 권리를 가진 선수만 가능합니다.');
    const years = Number(terms.years);
    if (years < 3) errors.push('사인앤트레이드 계약은 3년 이상이어야 합니다.');
    if ((terms.raise || 0) > 0.05) errors.push('사인앤트레이드 계약의 인상률은 5% 이하입니다.');
    if (errors.length) return { ok: false, errors };
    const salaries = CBA.buildSalaries(Math.round(terms.first), years, terms.raise || 0.05);
    const o = { pid, tid: toTid, salaries, years, startSeason: world.season, type: 'vet', kicker: terms.kicker || 0 };
    if (utility(world, p, o) < reservation(world, p)) return { ok: false, errors: [`${p.name} 측이 조건을 거절했습니다 (FA 시장 기대치 미달).`] };
    // former team must be compensated vs. losing him for nothing
    const fromV = (comp.players || []).reduce((a, id) => a + G.Value.playerValue(world, fromTid, world.players[id]), 0) + (comp.picks || []).reduce((a, id) => a + G.Value.pickValue(world, fromTid, world.picks[id]), 0);
    const needV = Math.max(0.02, 0.2 * Math.max(0, G.Value.playerValue(world, fromTid, { ...p, contract: { start: world.season, end: world.season + years - 1, salaries, type: 'vet' } })));
    if (fromV < needV) return { ok: false, errors: [`${world.teams[fromTid].abbr}: 보상이 부족합니다 (가치 ${fromV.toFixed(3)} < 요구 ${needV.toFixed(3)}).`], need: needV };
    const snap = G.util.deepClone({ p, rosters: { [fromTid]: world.teamRoster[fromTid], [toTid]: world.teamRoster[toTid] }, fa: world.freeAgents, from: { hardCap: world.teams[fromTid].hardCap, ex: world.teams[fromTid].exceptionsUsed }, to: { hardCap: world.teams[toTid].hardCap, ex: world.teams[toTid].exceptionsUsed } });
    const offersBefore = Object.keys(world.offers);
    const restore = () => { Object.assign(world.players[pid], snap.p); world.teamRoster[fromTid] = snap.rosters[fromTid]; world.teamRoster[toTid] = snap.rosters[toTid]; world.freeAgents = snap.fa; Object.assign(world.teams[fromTid], { hardCap: snap.from.hardCap, exceptionsUsed: snap.from.ex }); Object.assign(world.teams[toTid], { hardCap: snap.to.hardCap, exceptionsUsed: snap.to.ex }); for (const k of Object.keys(world.offers)) if (!offersBefore.includes(k)) delete world.offers[k]; };
    try {
      const so = { id: nextId(world, 'O'), pid, tid: fromTid, salaries, years, startSeason: world.season, type: 'vet', status: 'pending', day: world.day, faDay: world.faDay || 0, season: world.season, kicker: terms.kicker || 0 };
      world.offers[so.id] = so;
      if (!sign(world, so)) throw new Error('원소속 구단 재계약이 규정을 통과하지 못했습니다: ' + (so.errors || []).join(' '));
      const t = G.Trade.newTrade(world, [fromTid, toTid], toTid);
      G.Trade.addAsset(world, t, fromTid, 'player', pid, toTid);
      for (const id of comp.players || []) G.Trade.addAsset(world, t, toTid, 'player', id, fromTid);
      for (const id of comp.picks || []) G.Trade.addAsset(world, t, toTid, 'pick', id, fromTid);
      const v = CBA.validateTrade(world, t);
      const post = v.report[toTid] ? v.report[toTid].post : 0;
      if (post > CBA.rules(world).apron1) v.errors.push(`${world.teams[toTid].abbr}: 사인앤트레이드 영입 구단은 1차 에이프런(${fmtM(CBA.rules(world).apron1)}) 하드캡 — 거래 후 ${fmtM(post)}.`);
      const tc = world.teams[toTid].hardCap;
      if (tc && tc.season === world.season && post > (tc.level === 'apron1' ? CBA.rules(world).apron1 : CBA.rules(world).apron2)) v.errors.push('기존 하드캡 초과');
      if (v.errors.length) { delete world.trades[t.id]; throw new Error(v.errors.join(' / ')); }
      t.status = 'agreed';
      const r = G.Trade.execute(world, t);
      if (!r.ok) throw new Error(r.errors.join(' '));
      world.teams[toTid].hardCap = { season: world.season, level: 'apron1', reason: '사인앤트레이드 영입' };
      ledger(world, 'sign-and-trade', { pid, from: fromTid, to: toTid, salaries, trade: t.id });
      news(world, `[사인앤트레이드] ${p.name}: ${world.teams[fromTid].abbr} 재계약 후 ${world.teams[toTid].abbr} 이적 (${years}년 ${fmtM(salaries.reduce((a, b) => a + b, 0))})`, { teams: [fromTid, toTid], tag: 'trade', important: toTid === world.userTid || fromTid === world.userTid });
      return { ok: true, trade: t.id };
    } catch (e) { restore(); return { ok: false, errors: [String(e.message || e)], rolledBack: true }; }
  }
  // Minimal compensation package the former team would accept, built from the receiving team's assets (cheapest first).
  function sntCompensation(world, fromTid, toTid, pid, terms) {
    const p = world.players[pid]; const years = Number(terms.years);
    const salaries = CBA.buildSalaries(Math.round(terms.first), years, terms.raise || 0.05);
    const need = Math.max(0.02, 0.2 * Math.max(0, G.Value.playerValue(world, fromTid, { ...p, contract: { start: world.season, end: world.season + years - 1, salaries, type: 'vet' } })));
    const picks = Object.values(world.picks).filter(k => k.owner === toTid && !k.used && !k.reservedBy && k.year > world.season && k.year <= world.season + 7).map(k => ({ id: k.id, v: G.Value.pickValue(world, fromTid, k) })).sort((a, b) => a.v - b.v);
    const out = []; let v = 0;
    for (const k of picks) { if (v >= need) break; if (k.v >= need - v || out.length < 2) { out.push(k.id); v += k.v; } }
    return { picks: out, value: v, need, ok: v >= need };
  }

  G.FA = { waiverClaim, signAndTrade, sntCompensation, stretchPlan, asking, desiredYears, makeOffer, utility, decide, sign, aiOffers, faDay, waive, offerExtension, applyExtensions, aiExtensions, userMatch, consensusOvr, signingSeason };
})(globalThis.NBAGM = globalThis.NBAGM || {});
