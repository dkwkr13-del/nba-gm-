// Contract details: 10-day contracts, hardship exception, non-guaranteed guarantee dates, two-way conversion, kicker waivers.
(function (G) {
  'use strict';
  const { clamp, ledger, news, nextId, fmtM } = G.util;
  const CBA = G.CBA;
  const TEN_DAY_START = 76;   // ≈ Jan 5 (day 0 = Oct 21)
  const GUARANTEE_DAY = 81;   // ≈ Jan 10 league-wide guarantee date

  // ---- hardship: extra standard spots while ≥4 players are out long-term (10-day contracts only in this game)
  function longInjured(world, tid) { return world.teamRoster[tid].map(id => world.players[id]).filter(p => p.contract.type !== 'twoway' && p.injury && p.injury.days >= 14).length; }
  function hardshipSlots(world, tid) { if (world.phase !== 'regular') return 0; const n = longInjured(world, tid); return n >= 4 ? Math.min(2, n - 3) : 0; }

  // ---- 10-day contracts
  function tenDayCheck(world, tid, pid) {
    const p = world.players[pid]; const errors = [];
    if (world.phase !== 'regular' || world.day < TEN_DAY_START) errors.push(`10일 계약은 정규시즌 ${G.Season.dateOf(world, TEN_DAY_START)} 이후에만 가능합니다.`);
    if (!p || p.status !== 'fa') errors.push('FA 선수만 10일 계약이 가능합니다.');
    const n = (p && p.tenDays && p.tenDays[tid]) || 0;
    if (n >= 2) errors.push('같은 구단과 10일 계약은 2회까지입니다 — 이후에는 잔여 시즌 계약이 필요합니다.');
    const std = CBA.rosterCounts(world, tid).standard;
    const slots = 15 + hardshipSlots(world, tid);
    if (std >= slots) errors.push(`정규 로스터가 가득 찼습니다 (${std}/${slots}${hardshipSlots(world, tid) ? ', 하드십 포함' : ''}).`);
    return { ok: errors.length === 0, errors, hardship: std >= 15 };
  }
  function signTenDay(world, tid, pid) {
    const chk = tenDayCheck(world, tid, pid); if (!chk.ok) return chk;
    const p = world.players[pid];
    const sal = Math.round(CBA.minSalary(world, p.yos || 0) * 10 / 172);
    p.contract = { start: world.season, end: world.season, salaries: [sal], type: 'ten-day', options: [], guaranteed: true, signed: world.season, tenDay: { until: world.day + 10, n: ((p.tenDays || {})[tid] || 0) + 1 } };
    p.tenDays = Object.assign({}, p.tenDays, { [tid]: ((p.tenDays || {})[tid] || 0) + 1 });
    p.tid = tid; p.status = 'active'; p.hardship = chk.hardship; p.signedDay = world.day; p.signedSeason = world.season;
    world.freeAgents = world.freeAgents.filter(x => x !== pid); world.teamRoster[tid].push(pid);
    ledger(world, 'ten-day', { pid, tid, salary: sal, hardship: chk.hardship });
    news(world, `${world.teams[tid].abbr}, ${p.name}와 10일 계약${chk.hardship ? ' (하드십 예외)' : ''}`, { teams: [tid], tag: 'transaction' });
    return { ok: true, salary: sal };
  }

  // ---- two-way → standard conversion (rest-of-season minimum, optionally +1 year)
  function convertTwoWay(world, tid, pid, years = 1) {
    const p = world.players[pid];
    if (!p || p.tid !== tid || p.contract.type !== 'twoway') return { ok: false, errors: ['투웨이 계약 선수가 아닙니다.'] };
    const std = CBA.rosterCounts(world, tid).standard;
    if (std >= CBA.maxStandard(world)) return { ok: false, errors: [`정규 로스터 자리가 없습니다 (${std}/${CBA.maxStandard(world)}).`] };
    const mn = CBA.minSalary(world, p.yos || 0);
    const inSeason = world.phase === 'regular' ? Math.round(mn * clamp(1 - world.day / 172, 0.1, 1)) : mn;
    const salaries = [inSeason]; for (let i = 1; i < years; i++) salaries.push(CBA.minSalary(world, (p.yos || 0) + i, world.season + i));
    p.contract = { start: world.season, end: world.season + years - 1, salaries, type: 'min', options: [], guaranteed: true, signed: world.season, converted: true };
    ledger(world, 'two-way-convert', { pid, tid, salaries });
    news(world, `${world.teams[tid].abbr}, 투웨이 ${p.name} 정규 계약 전환`, { teams: [tid], tag: 'transaction' });
    return { ok: true };
  }

  // ---- non-guaranteed contracts: become fully guaranteed on the league guarantee date if still on the roster
  function makeNonGuaranteed(world, c, partial = 0) { c.guaranteed = false; c.gDay = GUARANTEE_DAY; c.gSeason = c.start; c.partial = partial; return c; }

  // ---- kicker waiver: the player may waive all/part of his trade bonus to make a deal work (destination, mood, money)
  function requestKickerWaiver(world, pid, destTid) {
    const p = world.players[pid]; const c = p.contract;
    if (!c || !c.kicker || c.kickerUsed) return { ok: false, error: '트레이드 키커가 없습니다.' };
    const rank = Object.keys(world.teams).map(t => ({ t, r: G.Value.teamRating(world, t) })).sort((a, b) => b.r - a.r).findIndex(x => x.t === destTid);
    const pers = p.personality || { money: 50 };
    const score = (15 - rank) / 20 + ((p.morale == null ? 60 : p.morale) - 50) / 60 + (55 - pers.money) / 80 + (p.tradeRequest ? 0.4 : 0) + G.hashNormal('kw', pid, destTid, world.season) * 0.15;
    const fraction = score > 0.35 ? 1 : score > 0 ? 0.5 : 0;
    ledger(world, 'kicker-waiver', { pid, dest: destTid, fraction });
    return { ok: true, fraction, text: fraction === 1 ? `${p.name} 측: 키커 전액 포기에 동의` : fraction === 0.5 ? `${p.name} 측: 키커 절반 포기` : `${p.name} 측: 키커 포기 거부` };
  }

  // ---- daily maintenance (regular season)
  function daily(world) {
    if (world.phase !== 'regular') return;
    // expiring 10-day contracts → back to free agency (salary already paid, no dead money)
    for (const tid of Object.keys(world.teams)) for (const pid of world.teamRoster[tid].slice()) {
      const p = world.players[pid];
      if (p.contract.type === 'ten-day' && world.day >= p.contract.tenDay.until) {
        world.teamRoster[tid] = world.teamRoster[tid].filter(x => x !== pid);
        p.tid = null; p.status = 'fa'; p.lastTid = tid; p.hardship = false; p.contract = { ...p.contract, expired: true };
        if (!world.freeAgents.includes(pid)) world.freeAgents.push(pid);
        ledger(world, 'ten-day-end', { pid, tid });
      }
    }
    // guarantee date
    if (world.day === GUARANTEE_DAY) for (const p of Object.values(world.players)) {
      const c = p.contract; if (p.status === 'active' && c && c.guaranteed === false && c.gSeason === world.season) { c.guaranteed = true; c.guaranteedOn = world.season; }
    }
    // AI: hardship / injury cover with 10-day contracts; convert productive two-ways when a spot is open
    if (world.day >= TEN_DAY_START && world.day % 3 === 0) for (const tid of Object.keys(world.teams)) {
      if (tid === world.userTid) continue;
      const healthy = world.teamRoster[tid].map(id => world.players[id]).filter(p => !(p.injury && p.injury.days > 0) && p.contract.type !== 'twoway').length;
      if (healthy >= 10) continue;
      const fa = world.freeAgents.map(id => world.players[id]).filter(p => p.status === 'fa' && p.attrs && !(p.buyoutMkt && !p.buyoutMkt.closed)).sort((a, b) => G.Scouting.obsOvr(world, tid, b) - G.Scouting.obsOvr(world, tid, a));
      for (const p of fa.slice(0, 5)) if (tenDayCheck(world, tid, p.id).ok) { signTenDay(world, tid, p.id); break; }
    }
    if (world.day % 14 === 7) for (const tid of Object.keys(world.teams)) {
      if (tid === world.userTid || CBA.rosterCounts(world, tid).standard >= 15) continue;
      const tw = world.teamRoster[tid].map(id => world.players[id]).filter(p => p.contract.type === 'twoway' && G.Scouting.obsOvr(world, tid, p) >= 64).sort((a, b) => G.Scouting.obsOvr(world, tid, b) - G.Scouting.obsOvr(world, tid, a))[0];
      if (tw) convertTwoWay(world, tid, tw.id, 2);
    }
  }

  G.Contracts = { TEN_DAY_START, GUARANTEE_DAY, hardshipSlots, longInjured, tenDayCheck, signTenDay, convertTwoWay, makeNonGuaranteed, requestKickerWaiver, daily };
})(globalThis.NBAGM = globalThis.NBAGM || {});
