// Player development, aging (separate athletic vs skill curves), retirement, and season rollover of contracts.
(function (G) {
  'use strict';
  const { clamp, ledger, news } = G.util;
  const P = G.Players;

  // Base yearly growth (in rating points before multipliers) by age and bloom type.
  function growthBase(age, bloom) {
    const shift = bloom === 'early' ? -1.5 : bloom === 'late' ? 2 : 0;
    const a = age - shift;
    if (a <= 19) return 4.2; if (a <= 20) return 3.6; if (a <= 21) return 3.0; if (a <= 22) return 2.4; if (a <= 23) return 1.8;
    if (a <= 24) return 1.2; if (a <= 25) return 0.7; if (a <= 26) return 0.35; if (a <= 28) return 0.1; return 0;
  }

  function developPlayer(world, p, rng) {
    if (p.status === 'retired') return;
    const before = P.ovrOf(p.attrs);
    const age = p.age; // age during the season that just finished
    const team = world.teams[p.tid];
    const coach = team ? world.coaches[team.coachId] : null;
    const devStaff = team ? team.staff.development : 2.5;
    const coachQ = coach ? coach.quality : 50;
    // minutes played last season: playing time helps young players
    const line = p.stats.filter(s => s.season === world.season && !s.playoffs);
    const poMin = p.stats.filter(s => s.season === world.season && s.playoffs).reduce((x, s) => x + s.min, 0);
    const gl = p.glStats && p.glStats[world.season];
    const nbaMin = line.reduce((s, x) => s + x.min, 0);
    // G League minutes stand in (at 40%) only for players short of NBA minutes. v0.92: a season abroad or in the semi-pro
    // league is a season of real minutes too — credited like G League minutes at 600 (design value; 900 lifted league OVR by ~0.7 over 10 seasons in the long run, 600 keeps it within +0.15); before
    // this, young players abroad grew as if they never played
    const abroadMin = p.status === 'overseas' && nbaMin < 1500 && !(gl && gl.min) && G.Abroad ? G.Abroad.ABROAD_MIN : 0;
    const min = nbaMin + (gl && nbaMin < 1500 ? Math.min(gl.min * 0.4, 1500 - nbaMin) : 0) + abroadMin;
    const minF = age <= 24 ? clamp(0.75 + min / 2400, 0.75, 1.25) : 1;
    const work = (p.personality.work - 50) / 100;
    // GM decisions from the mailbox: an individual training plan (scaled by work ethic) and a veteran mentor on the roster
    const focus = p.devFocus === world.season && age <= 25 ? (0.08 + 0.1 * (p.personality.work / 100)) * (p.devFocusFrac || 1) : 0;
    const mentor = age <= 23 && p.tid ? (world.teamRoster[p.tid] || []).map(id => world.players[id]).find(m => m && m.id !== p.id && m.mentor === world.season && m.tid === p.tid) : null;
    const mentorF = mentor ? (0.05 + 0.08 * (mentor.personality.leadership / 100)) * (0.6 + 0.8 * (p.personality.coachable / 100)) * (mentor.mentorFrac || 1) : 0;
    const env = 1 + (devStaff - 3) * 0.06 + (coachQ - 55) / 400 + work * 0.5 + focus + mentorF;
    if (focus || mentor) p.devNotes = (p.devNotes || []).concat([{ season: world.season, focus: !!focus, mentor: mentor ? mentor.name : null, envBonus: +(focus + mentorF).toFixed(3) }]).slice(-6);
    const pot = p.hidden.potential || before;
    const gap = pot - before;
    let g = growthBase(age, p.hidden.bloom) * 0.88 * p.hidden.learn * env * minF;
    // approaching ceiling slows; big gap with good environment can speed up
    g *= gap > 0 ? clamp(gap / 8, 0.15, 1.2) : 0.1;
    // random breakout / stagnation
    const shock = rng.normal(0, age <= 24 ? 1.6 : 0.8);
    if (age <= 25 && rng.chance(0.035)) { p.hidden.potential = Math.min(99, pot + rng.int(3, 9)); g += 2.5; p.breakout = world.season; }
    if (age <= 24 && rng.chance(0.04)) { p.hidden.potential = Math.max(before, pot - rng.int(3, 10)); g -= 1.5; }
    for (const k of P.ATTRS) {
      let d = g + shock * 0.6 + rng.normal(0, 1.1);
      const ath = P.ATHLETIC.has(k);
      if (ath && age >= p.hidden.agingAthletic) d -= 1.3 + (age - p.hidden.agingAthletic) * 0.7 + (age >= 30 ? Math.min(0.8, poMin / 900) : 0); // deep playoff runs wear veterans down
      if (!ath && age >= p.hidden.agingSkill) d -= 0.7 + (age - p.hidden.agingSkill) * 0.5;
      if (['biq', 'siq', 'pass', 'diq', 'ft'].includes(k) && age >= 25 && age <= 28) d += 0.25; // IQ keeps growing
      if (mentor && ['biq', 'siq', 'diq', 'pass'].includes(k)) d += (0.3 * (mentor.personality.leadership / 100) + 0.1) * (mentor.mentorFrac || 1); // a mentor passes on reads and habits
      if (ath && age <= 23) d += 0.4;
      // recurring knee damage erodes explosiveness
      if (ath && (p.hidden.durability.kneeL < 50 || p.hidden.durability.kneeR < 50)) d -= 0.6;
      p.attrs[k] = clamp(Math.round(p.attrs[k] + d), 1, 99);
    }
    const after = P.ovrOf(p.attrs);
    p.ovrHist.push({ season: world.season, ovr: before });
    p.lastDelta = after - before;
    return after - before;
  }

  function teamRank(world, p) {
    if (!p.tid) return null;
    const ids = world.teamRoster[p.tid] || [];
    const me = P.ovrOf(p.attrs);
    return ids.filter(id => id !== p.id && P.ovrOf(world.players[id].attrs) > me).length;
  }

  function retirementChance(world, p) {
    const o = P.ovrOf(p.attrs);
    const age = p.age;
    if (age >= 41) return 0.97;
    if (age < 31) return p.status === 'fa' && o < 52 && age >= 28 ? 0.12 : 0;
    let c = (age - 30) * 0.05 + Math.max(0, 70 - o) * 0.025;
    if (p.status === 'fa') c += 0.18;
    if (p.status === 'overseas') c += 0.1 + (age >= 33 ? 0.25 : 0);
    if (o >= 80) c *= 0.4;
    if (p.retireNudge && world.season - p.retireNudge.season <= 1) c += p.retireNudge.d; // the GM's answer to a veteran's letter
    return clamp(c, 0, 0.95);
  }

  function retire(world, p, reason) {
    const team = p.tid;
    if (team) world.teamRoster[team] = world.teamRoster[team].filter(id => id !== p.id);
    world.freeAgents = world.freeAgents.filter(id => id !== p.id);
    p.status = 'retired'; p.retired = world.season; p.lastTid = team || p.lastTid; p.tid = null;
    const totals = careerTotals(p);
    ledger(world, 'retire', { pid: p.id, reason });
    if (G.Legacy) G.Legacy.onRetire(world, p); // retired numbers, coaching path
    if (totals.gp > 400 || totals.pts > 10000) news(world, `${p.name} 은퇴 (${p.age}세) — 통산 ${totals.gp}경기 ${totals.pts}득점`, { tag: 'retire' });
    // Hall of Fame (simplified achievement score)
    const allNba = p.awards.filter(a => /All-NBA|MVP|파이널 MVP/.test(a.award)).length;
    if (totals.pts > 20000 || allNba >= 4) { p.hof = true; world.history.hof = world.history.hof || []; world.history.hof.push({ pid: p.id, name: p.name, season: world.season }); news(world, `${p.name}, 명예의 전당 헌액 자격 확보`, { tag: 'legacy' }); }
  }

  function careerTotals(p) {
    const t = { gp: 0, pts: 0, reb: 0, ast: 0, min: 0 };
    for (const s of p.stats) if (!s.playoffs) { t.gp += s.gp; t.pts += s.pts; t.reb += s.orb + s.drb; t.ast += s.ast; t.min += s.min; }
    return t;
  }

  // Called once after the draft: new season label, contracts expire, options decided, development, retirements.
  function rollover(world) {
    const rng = G.rngOf(world);
    const old = world.season;
    G.FA.applyExtensions(world, old);
    // 1) Development & aging for everyone (based on the season that ended)
    let deltas = [];
    const ANCHOR = ['three', 'rim', 'short', 'mid', 'usg', 'ast', 'ftr', 'dunk'];
    const evolved = [];
    const meanOf = list => { const m = {}; for (const k of ANCHOR) m[k] = list.reduce((a, p) => a + p.tend[k], 0) / Math.max(1, list.length); return m; };
    const activePool = () => Object.values(world.players).filter(p => p.status === 'active' && p.tend);
    const before = meanOf(activePool());
    for (const id in world.players) {
      const p = world.players[id];
      if (p.status === 'retired') continue;
      if (p.status === 'prospect') continue;
      if (p.tend) evolved.push(p);
      const impliedBefore = p.tend ? P.tendFromAttrs(p.attrs, p.pos, world.tendCal) : null;
      const dv = developPlayer(world, p, rng);
      deltas.push(dv);
      if (impliedBefore) P.evolveTend(p, impliedBefore, { season: old, ovrDelta: dv, rank: teamRank(world, p), cal: world.tendCal });
    }
    // League-norm anchor: individual tendencies evolve, but the league-wide mean of each tendency is held constant
    // (no simulated league-wide style trend yet). Shares are renormalised afterwards.
    const after = meanOf(activePool());
    // realised-share feedback (v0.23): the in-game 3PA share also depends on rotations, coaches and incoming classes, so the
    // mean tendency is steered by last season's measured share vs. the era target (≤ ±0.012 per season), not by the mean alone
    const lastSum = world.history && world.history.seasons.length ? world.history.seasons[world.history.seasons.length - 1] : null;
    const eraT = G.League ? G.League.ensure(world).trend.three : null;
    const fb = lastSum && eraT != null && typeof lastSum.tpaShare === 'number' ? clamp(eraT - lastSum.tpaShare, -0.012, 0.012) : 0;
    for (const p of evolved) {
      for (const k of ANCHOR) p.tend[k] = Math.max(0, p.tend[k] - (after[k] - (k === 'three' && fb ? before[k] + fb : (G.League ? G.League.anchorTarget(world, k, before[k]) : before[k]))));
      const sh = p.tend.three + p.tend.rim + p.tend.short + p.tend.mid || 1;
      for (const k of ['three', 'rim', 'short', 'mid']) p.tend[k] = +(p.tend[k] / sh).toFixed(3);
    }
    // 2) Options for the season about to start (old+1)
    const next = old + 1;
    for (const id in world.players) {
      const p = world.players[id];
      if (!p.contract || p.status !== 'active') continue;
      const opt = (p.contract.options || []).find(o => o.season === next && !o.decided);
      if (!opt) continue;
      opt.decided = true;
      const sal = G.CBA.salaryIn(p.contract, next);
      const mv = G.Value.marketSalary(world, G.Scouting.obsOvr(world, p.tid, p), p.age + 1, next);
      if (opt.kind === 'PO') {
        const exercise = sal >= mv * 0.92 || p.age >= 33;
        opt.result = exercise ? 'exercised' : 'declined';
        if (!exercise) { p.contract.end = old; news(world, `${p.name}, 플레이어 옵션 거부 → FA 시장 진출`, { teams: [p.tid], tag: 'contract' }); }
      } else {
        // team option: decided by team (user team: auto-exercise unless user declined in UI)
        let exercise;
        if (p.tid === world.userTid) exercise = !(p.userDeclineTO && p.userDeclineTO === next);
        else exercise = G.Value.playerValue(world, p.tid, p) > -0.01;
        opt.result = exercise ? 'exercised' : 'declined';
        if (!exercise) { p.contract.end = old; p.contract.salaries = p.contract.salaries.slice(0, old - p.contract.start + 1); news(world, `${world.teams[p.tid].abbr}, ${p.name}의 팀 옵션 거부`, { teams: [p.tid], tag: 'contract' }); }
      }
      ledger(world, 'option', { pid: p.id, tid: p.tid, optSeason: next, optKind: opt.kind, result: opt.result });
    }
    // 3) Expiring contracts → free agency (Bird rights retained by last team)
    for (const tid of Object.keys(world.teams)) {
      for (const id of world.teamRoster[tid].slice()) {
        const p = world.players[id];
        if (p.contract && p.contract.end <= old) {
          p.lastTid = tid; p.prevSalary = G.CBA.salaryIn(p.contract, old);
          p.birdTid = tid; // birdYears counted below
          p.rfa = p.contract.type === 'rookie'; p.justExpired = true;
          p.tid = null; p.status = 'fa';
          world.teamRoster[tid] = world.teamRoster[tid].filter(x => x !== id);
          world.freeAgents.push(id);
          p.contract = { ...p.contract, expired: true };
        }
      }
    }
    // 4) Season label change
    world.season = next;
    for (const tid of Object.keys(world.teams)) G.World.addPicks(world, tid, next + 7, next + 7); // 7-year tradable window
    G.CBA.rules(world, next);
    for (const id in world.players) {
      const p = world.players[id];
      if (p.status === 'retired') continue;
      p.age += 1;
      if (p.status === 'active') { if (!(p.draft && p.draft.year === old && p.contract && p.contract.start === next)) p.yos = (p.yos || 0) + 1; if (p.birdTid === p.tid) p.birdYears = (p.birdYears || 0) + 1; else { p.birdTid = p.tid; p.birdYears = 1; } }
      else if (p.status === 'fa' && p.justExpired) { p.yos = (p.yos || 0) + 1; p.justExpired = false; }
    }
    // 5) Retirements (mostly older free agents, some active veterans)
    for (const id in world.players) {
      const p = world.players[id];
      if (p.status !== 'fa' && p.status !== 'active' && p.status !== 'overseas') continue;
      if (p.status === 'active' && p.contract && G.CBA.salaryIn(p.contract, next) > 0 && p.age < 38) continue; // under contract → keep playing (mostly)
      if (rng.chance(retirementChance(world, p))) retire(world, p, p.age >= 35 ? 'age' : 'market');
    }
    // 6) Per-season resets
    for (const tid of Object.keys(world.teams)) {
      const t = world.teams[tid];
      t.hardCap = null; t.exceptionsUsed = {};
      t.deadMoney = (t.deadMoney || []).filter(d => d.season >= next);
    }
    world.standingsCache = {};
    // summer rest: accumulated load mostly clears, but a deep playoff run carries some fatigue into next season
    for (const p of Object.values(world.players)) { if (!p.hidden || p.status === 'retired') continue; const po = p.stats.filter(s => s.season === old && s.playoffs).reduce((a, s) => a + s.min, 0); p.hidden.load = Math.round(p.hidden.load * 0.25 + Math.min(45, po / 18)); }
    // new season: moods relax toward neutral, unfulfilled promises expire
    for (const p of Object.values(world.players)) { if (p.status !== 'active') continue; p.morale = Math.round((p.morale == null ? 60 : p.morale) * 0.5 + 30); if (p.mood) p.mood.promise = 0; if (p.promises) p.promises = p.promises.filter(x => x.season >= old); }
    world.day = -1;
    const cmp = G.History.compact(world);
    ledger(world, 'season-rollover', { compact: cmp, from: old, to: next, avgDelta: deltas.length ? deltas.reduce((a, b) => a + b, 0) / deltas.length : 0 });
  }

  // ------------------------------------------------------------ development program (training plans + one mentor per season)
  // Slots = development staff level + 1. Each plan costs PLAN_COST (charged with staff expenses at season end).
  // Changes are allowed from the off-season until the trade deadline; a plan or mentor assigned mid-season counts pro rata.
  const PLAN_COST = 0.75e6;
  const DevProgram = {
    PLAN_COST,
    slots(world, tid) { const t = world.teams[tid]; return t ? (t.staff.development || 2) + 1 + (G.Profile ? G.Profile.devSlots(world, tid) : 0) : 0; },
    plans(world, tid) { return (world.teamRoster[tid] || []).map(id => world.players[id]).filter(p => p.devFocus === world.season); },
    mentor(world, tid) { return (world.teamRoster[tid] || []).map(id => world.players[id]).find(p => p.mentor === world.season) || null; },
    locked(world) { return (world.phase === 'regular' && world.calendar && world.day > world.calendar.tradeDeadline) || ['playin', 'playoffs', 'draft'].includes(world.phase); },
    frac(world) { return world.phase === 'regular' && world.calendar ? clamp(1 - world.day / (world.calendar.regDays || 164), 0.3, 1) : 1; },
    setFocus(world, tid, pid, on) {
      const p = world.players[pid];
      if (!p || p.tid !== tid) return { ok: false, error: '우리 소속 선수가 아닙니다.' };
      if (DevProgram.locked(world)) return { ok: false, error: '트레이드 마감 이후에는 육성 프로그램을 바꿀 수 없습니다.' };
      if (on) {
        if (p.age > 25) return { ok: false, error: '개인 훈련 계획은 25세 이하만 효과가 있습니다.' };
        if (p.devFocus === world.season) return { ok: true };
        if (DevProgram.plans(world, tid).length >= DevProgram.slots(world, tid)) return { ok: false, error: `훈련 계획 슬롯(${DevProgram.slots(world, tid)}개, 육성 스태프 수준 + 1)이 가득 찼습니다.` };
        p.devFocus = world.season; p.devFocusFrac = DevProgram.frac(world);
      } else if (p.devFocus === world.season) { p.devFocus = null; p.devFocusFrac = null; }
      return { ok: true };
    },
    setMentor(world, tid, pid) {
      if (DevProgram.locked(world)) return { ok: false, error: '트레이드 마감 이후에는 멘토를 바꿀 수 없습니다.' };
      const cur = DevProgram.mentor(world, tid);
      if (!pid) { if (cur) { cur.mentor = null; cur.mentorFrac = null; } return { ok: true }; }
      const p = world.players[pid];
      if (!p || p.tid !== tid) return { ok: false, error: '우리 소속 선수가 아닙니다.' };
      if (p.age < 30) return { ok: false, error: '멘토는 30세 이상 베테랑만 맡을 수 있습니다.' };
      if (cur && cur.id !== p.id) { cur.mentor = null; cur.mentorFrac = null; }
      p.mentor = world.season; p.mentorFrac = DevProgram.frac(world);
      return { ok: true };
    },
    cost(world, tid) { return DevProgram.plans(world, tid).length * PLAN_COST; },
    // AI clubs: rebuilders fill every slot with their best young prospects (as they observe them); retooling clubs use half; contenders one.
    aiPlan(world, tid) {
      const t = world.teams[tid]; if (!t || tid === world.userTid) return;
      const roster = (world.teamRoster[tid] || []).map(id => world.players[id]);
      for (const p of roster) if (p.devFocus === world.season) p.devFocus = null;
      t.devPlanStrategy = { season: world.season, strategy: t.strategy };
      const n = t.strategy === 'rebuild' ? DevProgram.slots(world, tid) : t.strategy === 'retool' ? Math.ceil(DevProgram.slots(world, tid) / 2) : 1;
      const young = roster.filter(p => p.age <= 23 && p.contract && p.contract.type !== 'twoway').map(p => ({ p, pot: G.Scouting.obsPotential(world, tid, p).est })).sort((a, b) => b.pot - a.pot).slice(0, n);
      for (const x of young) { x.p.devFocus = world.season; x.p.devFocusFrac = 1; }
      const cur = roster.find(p => p.mentor === world.season);
      if (!cur && t.strategy !== 'contend' && young.length) { const vet = roster.filter(p => p.age >= 30).sort((a, b) => b.personality.leadership - a.personality.leadership)[0]; if (vet && vet.personality.leadership >= 55) { vet.mentor = world.season; vet.mentorFrac = 1; } }
    },
  };

  G.DevProgram = DevProgram;
  G.Dev = { developPlayer, growthBase, rollover, retire, retirementChance, careerTotals };
})(globalThis.NBAGM = globalThis.NBAGM || {});
