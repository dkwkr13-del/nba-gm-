// Free agency, offers, player/agent decisions, RFA matching, extensions, waivers.
(function (G) {
  'use strict';
  const { clamp, ledger, news, nextId, fmtM } = G.util;
  const CBA = G.CBA;

  function consensusOvr(world, p) { return clamp(G.Scouting.trueOvr(p) + G.hashNormal('league', p.id, world.season) * 2.5, 25, 99); }

  function asking(world, p, season = world.season) {
    const o = consensusOvr(world, p);
    let a = G.Value.marketSalary(world, o, p.age, season) * (0.92 + p.personality.ego / 400);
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
    const offer = { id: nextId(world, 'O'), pid, tid, salaries, years: salaries.length, startSeason, type: terms.type || 'vet', status: 'pending', day: world.day, faDay: world.faDay || 0, season: world.season, role: terms.role || null, playerOption: !!terms.playerOption };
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
    const coach = world.coaches[team.coachId];
    if (coach) u += (coach.quality - 55) / 1500;
    const trust = (team.relations && team.relations['agent:' + p.id]) || 0;
    return u + trust * 0.02;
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
    p.contract = { start: o.startSeason, end: o.startSeason + o.salaries.length - 1, salaries: o.salaries.slice(), type: o.type === 'min' ? 'min' : o.type === 'twoway' ? 'twoway' : 'vet', options: o.playerOption ? [{ season: o.startSeason + o.salaries.length - 1, kind: 'PO' }] : [], guaranteed: true, signed: world.season, exception: v.exception };
    p.tid = o.tid; p.status = 'active'; p.signedDay = world.day; p.signedSeason = world.season; p.rfa = false; p.faSeasons = 0;
    if (!sameTeam) { p.birdTid = o.tid; p.birdYears = 1; }
    world.teamRoster[o.tid].push(p.id);
    const t = world.teams[o.tid];
    if (v.exception === 'NT-MLE' || v.exception === 'TP-MLE') { t.exceptionsUsed[o.startSeason] = t.exceptionsUsed[o.startSeason] || {}; t.exceptionsUsed[o.startSeason].mle = (t.exceptionsUsed[o.startSeason].mle || 0) + o.salaries[0]; }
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
    const fas = world.freeAgents.map(id => world.players[id]).filter(p => p.status === 'fa');
    if (!fas.length) return;
    const tids = rng.shuffle(Object.keys(world.teams).filter(t => t !== world.userTid));
    for (const tid of tids) {
      const t = world.teams[tid];
      const rc = CBA.rosterCounts(world, tid);
      const pending = Object.values(world.offers).filter(o => o.tid === tid && o.status === 'pending').length;
      const maxStd = world.phase === 'regular' ? 15 : 15;
      if (rc.standard + pending >= maxStd) continue;
      if (pending >= 2) continue;
      const pay = CBA.payroll(world, tid, season);
      const r = CBA.rules(world, season);
      const ownerLimit = r.tax + t.owner.taxTolerance * (r.apron2 - r.tax) * 1.2 + (t.strategy === 'contend' ? 12e6 * t.owner.winDesire : -6e6);
      // candidates by value to this team at roughly the asking price
      const cands = [];
      for (const p of fas) {
        if (Object.values(world.offers).some(o => o.pid === p.id && o.tid === tid && o.status !== 'withdrawn')) continue;
        const ask = asking(world, p, season);
        const yrs = desiredYears(p);
        const obs = G.Scouting.obsOvr(world, tid, p);
        if (obs < 52) continue;
        const fair = G.Value.marketSalary(world, obs, p.age, season);
        const surplus = (fair - ask) / r.cap + (t.strategy === 'contend' ? (obs - 70) * 0.004 : 0) + (t.strategy === 'rebuild' ? (p.age <= 25 ? 0.02 : -0.02) : 0);
        cands.push({ p, ask, yrs, obs, fair, score: surplus + obs / 1000 });
      }
      cands.sort((a, b) => b.score - a.score);
      for (const c of cands.slice(0, 6)) {
        let first = Math.min(c.ask * rng.range(0.92, 1.06), c.fair * 1.05);
        if (c.score < -0.02) continue;
        if (pay + first > ownerLimit && c.ask > CBA.minSalary(world, c.p.yos, season) * 1.05) continue; // owner budget, separate from legality
        // Try mechanisms in order: room/bird/MLE/min
        const terms = { first, years: c.yrs, startSeason: season, raise: c.p.birdTid === tid ? 0.08 : 0.05 };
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
  function waive(world, tid, pid) {
    const p = world.players[pid];
    if (!p || p.tid !== tid) return { ok: false, error: '해당 구단 소속이 아닙니다.' };
    const dead = [];
    if (p.contract && p.contract.guaranteed !== false) for (let s = Math.max(world.season, p.contract.start); s <= p.contract.end; s++) { const a = CBA.salaryIn(p.contract, s); if (a > 0) dead.push({ season: s, amount: a, note: `${p.name} 웨이브` }); }
    else if (p.contract && world.phase === 'regular') { const a = Math.round(CBA.salaryIn(p.contract, world.season) * clamp(world.day / 172, 0, 1)); if (a > 0) dead.push({ season: world.season, amount: a, note: `${p.name} 웨이브 (비보장, 일할 계산)` }); }
    const t = world.teams[tid];
    t.deadMoney = (t.deadMoney || []).concat(dead);
    world.teamRoster[tid] = world.teamRoster[tid].filter(id => id !== pid);
    p.tid = null; p.status = 'fa'; p.lastTid = tid; p.birdTid = null; p.birdYears = 0; p.contract = { ...p.contract, expired: true, waived: true };
    world.freeAgents.push(pid);
    ledger(world, 'waive', { pid, tid, dead });
    news(world, `${t.abbr}, ${p.name} 방출${dead.length ? ` (데드캡 ${fmtM(dead.reduce((a, b) => a + b.amount, 0))})` : ''}`, { teams: [tid], tag: 'transaction' });
    return { ok: true, dead };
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
    const cap = Math.max(cur * 1.4, CBA.maxSalary(world, (p.yos || 0) + 1, start) * (p.contract.type === 'rookie' ? 1 : 0));
    if (first > Math.max(cur * 1.4, p.contract.type === 'rookie' ? CBA.maxSalary(world, (p.yos || 0) + 1, start) : 0) + 1 && first > cur * 1.4) errors.push(`연장 첫해 연봉 한도 초과 (현재 연봉의 140% ${fmtM(cur * 1.4)}${p.contract.type === 'rookie' ? ' 또는 루키 맥스' : ''}).`);
    if (first > CBA.maxSalary(world, (p.yos || 0) + 1, start)) errors.push('최대 연봉 초과.');
    if (years < 1 || years > (p.contract.type === 'rookie' ? 5 : 4)) errors.push('연장 기간 범위 오류.');
    if (errors.length) return { ok: false, errors };
    const salaries = CBA.buildSalaries(first, years, 0.08);
    const o = { tid, pid, salaries, years, startSeason: start, type: 'vet' };
    const u = utility(world, p, o);
    const need = reservation(world, p) + 0.06 - (p.personality.loyalty - 50) / 600;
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

  G.FA = { asking, desiredYears, makeOffer, utility, decide, sign, aiOffers, faDay, waive, offerExtension, applyExtensions, aiExtensions, userMatch, consensusOvr, signingSeason };
})(globalThis.NBAGM = globalThis.NBAGM || {});
