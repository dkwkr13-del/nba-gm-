// Valuation: production value, contract surplus, team-specific (strategy-dependent) asset value, pick value.
(function (G) {
  'use strict';
  const { clamp } = G.util;
  const CBA = G.CBA;

  // Fair market salary (fraction of cap) for an observed OVR. Convex: stars are scarce.
  // Market curve. The rotation-player band is scaled ×1.15 (v0.10): with the old curve a roster of league-average players
  // cost exactly the cap, so over decades payrolls fell below the cap and luxury-tax teams disappeared (real NBA ≈ 1.1× cap).
  function salaryPct(ovr) { const b = baseSalaryPct(ovr); const k = ovr <= 60 ? 1 : ovr >= 86 ? 1.05 : ovr <= 64 ? 1 + (ovr - 60) * 0.0375 : ovr >= 82 ? 1.15 - (ovr - 82) * 0.025 : 1.15; return Math.min(0.40, b * k); }
  function baseSalaryPct(ovr) {
    if (ovr <= 60) return 0.008;
    if (ovr <= 66) return 0.008 + (ovr - 60) * 0.004;      // ~3.2% at 66
    if (ovr <= 72) return 0.032 + (ovr - 66) * 0.008;      // ~8% at 72
    if (ovr <= 78) return 0.08 + (ovr - 72) * 0.013;       // ~15.8% at 78
    if (ovr <= 85) return 0.158 + (ovr - 78) * 0.015;      // ~26.3% at 85
    return Math.min(0.40, 0.263 + (ovr - 85) * 0.012);     // caps around max+
  }
  function marketSalary(world, ovr, age, season = world.season) {
    const cap = CBA.rules(world, season).cap;
    let pct = salaryPct(ovr);
    if (age >= 31) pct *= Math.max(0.55, 1 - (age - 30) * 0.07);
    return Math.round(cap * pct);
  }

  // Projected OVR in `k` seasons, from an observer's estimates (no access to hidden truth).
  function projectOvr(ovr, pot, age, k) {
    let o = ovr;
    for (let i = 1; i <= k; i++) {
      const a = age + i;
      if (a <= 26) o += Math.max(0, (pot - o)) * (a <= 22 ? 0.32 : 0.22);
      else if (a <= 29) o += 0;
      else if (a <= 32) o -= 1.2;
      else o -= 2.6 + (a - 33) * 0.6;
    }
    return o;
  }

  // ---- v0.30 batch cache: inside an AI market pass nothing but executed trades changes rosters/contracts, so player
  // values, team ratings and observed ratings can be reused until a trade executes (Trade.execute clears it). Values are
  // identical to uncached ones (checked by a determinism test with the cache off).
  let BC = null, depth = 0;
  function batch(fn) { if (!depth) BC = new Map(); depth++; try { return fn(); } finally { depth--; if (!depth) BC = null; } }
  function clearBatch() { if (BC) BC.clear(); }
  function inBatch() { return !!BC && !G.Value.noCache; }
  function memo(key, fn) { if (!BC || G.Value.noCache || (G.Value.skip && G.Value.skip.test(key))) return fn(); if (BC.has(key)) return BC.get(key); const v = fn(); BC.set(key, v); return v; }
  // Team-specific player value in "cap-share units" (1.0 ≈ one full cap of surplus over a season).
  function playerValue(world, tid, p, opts = {}) {
    if (BC && world.players[p.id] === p) return memo(`pv|${tid}|${p.id}|${opts.strategy || ''}|${opts.trueView ? 1 : 0}|${opts.taxAware === false ? 0 : 1}|${opts.ignoreSalary ? 1 : 0}`, () => playerValueRaw(world, tid, p, opts));
    return playerValueRaw(world, tid, p, opts);
  }
  function playerValueRaw(world, tid, p, opts = {}) {
    const team = world.teams[tid];
    const strat = opts.strategy || (team ? team.strategy : 'retool');
    const obs = opts.trueView ? G.Scouting.trueOvr(p) : G.Scouting.obsOvr(world, tid, p);
    const pot = opts.trueView ? (p.hidden.potential || obs) : G.Scouting.obsPotential(world, tid, p).est;
    const cap = CBA.rules(world).cap;
    const yrsCtl = p.contract ? CBA.yearsLeft(p.contract, world.season) : 0;
    const horizon = Math.max(yrsCtl, 1) + (p.contract && p.contract.type === 'rookie' ? 1 : 0); // rookie: RFA control
    const wNow = strat === 'contend' ? 1.0 : strat === 'retool' ? 0.8 : 0.45;
    const wFut = strat === 'rebuild' ? 1.15 : strat === 'retool' ? 0.95 : 0.7;
    let v = 0;
    const injured = p.injury && p.injury.days > 0 ? p.injury.days : 0;
    for (let k = 0; k < Math.min(5, horizon + 1); k++) {
      const o = projectOvr(obs, pot, p.age, k);
      const prod = salaryPct(o) * (k === 0 && injured ? Math.max(0, 1 - injured / 170) : 1);
      // ignoreSalary (v0.54): money already owed either way (a guaranteed contract being cut) — count it at the market rate
      const sal = k < yrsCtl ? (opts.ignoreSalary ? salaryPct(o) : CBA.salaryIn(p.contract, world.season + k) / cap) : (k === yrsCtl ? salaryPct(o) * 0.85 : salaryPct(o));
      // Beyond contract: team keeps only part of the surplus (Bird rights / RFA advantage)
      const keep = k < yrsCtl ? 1 : k === yrsCtl && p.contract && p.contract.type === 'rookie' ? 0.6 : 0.15;
      const w = (k === 0 ? wNow : wFut) * Math.pow(0.88, k);
      // Production has value beyond salary surplus for contenders (wins now)
      const winBonus = strat === 'contend' && k <= 1 ? Math.max(0, salaryPct(o) - 0.10) * 0.8 : 0;
      v += w * ((prod - sal) * keep + winBonus + (k < yrsCtl ? 0.15 * prod : 0));
    }
    // a player who asked out is worth less to his own team (chemistry cost, leverage lost)
    if (p.tradeRequest && p.tid === tid && p.tradeRequest.season === world.season) v -= 0.06;
    // Superstar premium (scarcity)
    if (obs >= 88) v += (obs - 87) * 0.05 * (strat === 'rebuild' && p.age > 29 ? 0.4 : 1);
    // Youth premium for rebuilders, age penalty
    if (strat === 'rebuild' && p.age <= 23) v += (pot - 70) * 0.006;
    if (strat === 'rebuild' && p.age >= 30) v -= 0.08;
    // Luxury-tax pain for the owner: future salary costs more for taxpayers
    if (team && opts.taxAware !== false) {
      const st = CBA.capStatus(world, tid);
      if (st.level === 'tax' || st.level === 'apron1' || st.level === 'apron2') v -= (CBA.salaryIn(p.contract, world.season) / cap) * (1 - CBA.ownerTol(world, tid)) * 0.6;
    }
    return v;
  }

  // Expected value of a draft pick for team tid (observer of team strength).
  function pickValue(world, tid, k) {
    const team = world.teams[tid];
    const strat = team ? team.strategy : 'retool';
    const yrs = k.year - world.season;
    const origStrength = teamStrengthEstimate(world, k.original); // 0 (worst) .. 1 (best)
    const expSlot = clamp(1 + origStrength * 29, 1, 30); // higher strength -> later pick
    // uncertainty: far-future picks regress to the middle
    const reg = Math.min(1, Math.max(0, yrs) * 0.22);
    const slot = expSlot * (1 - reg) + 15.5 * reg;
    let v = k.round === 1 ? 0.55 * Math.exp(-(slot - 1) / 9) + 0.06 : 0.025 * Math.exp(-(slot - 1) / 20);
    if (k.protection) { const pLand = clamp(k.protection / 30 * (1.8 - origStrength * 1.6), 0, 0.95); v *= (1 - pLand * 0.85); }
    const fw = strat === 'rebuild' ? 1.25 : strat === 'contend' ? 0.7 : 1;
    return v * fw * Math.pow(0.93, Math.max(0, yrs));
  }

  // Strength estimate for pick projection: current record if season started, else roster-based.
  function teamStrengthEstimate(world, tid) {
    const st = world.standingsCache && world.standingsCache[tid];
    if (st && st.w + st.l >= 15) return clamp((st.w / (st.w + st.l) - 0.2) / 0.6, 0, 1);
    const r = teamRating(world, tid);
    return clamp((r - 70) / 14, 0, 1);
  }

  // Roster strength (true view, used only by engines that are allowed truth, e.g. odds/power ranking uses observed).
  function teamRating(world, tid, observer = null, injuredDays = 10) { return BC ? memo(`tr|${tid}|${observer}|${injuredDays}`, () => teamRatingRaw(world, tid, observer, injuredDays)) : teamRatingRaw(world, tid, observer, injuredDays); }
  function teamRatingRaw(world, tid, observer = null, injuredDays = 10) {
    const ids = world.teamRoster[tid] || [];
    const arr = ids.map(id => world.players[id]).filter(p => !(p.injury && p.injury.days > injuredDays) && p.contract.type !== 'twoway').map(p => observer ? G.Scouting.obsOvr(world, observer, p) : G.Scouting.trueOvr(p)).sort((a, b) => b - a);
    const w = [0.2, 0.17, 0.15, 0.13, 0.11, 0.08, 0.06, 0.05, 0.03, 0.02];
    let s = 0, tw = 0; for (let i = 0; i < w.length; i++) { if (arr[i] == null) { s += 55 * w[i]; tw += w[i]; continue; } s += arr[i] * w[i]; tw += w[i]; }
    return s / tw;
  }

  function contractLabel(world, tid, p) {
    if (!p.contract || p.contract.type === 'twoway') return '';
    const obs = G.Scouting.obsOvr(world, tid, p);
    const fair = marketSalary(world, obs, p.age);
    const sal = CBA.salaryIn(p.contract, world.season);
    const r = sal / Math.max(1, fair);
    if (sal > 8e6 && r > 1.6) return '악성 계약 위험';
    if (r < 0.55 && obs >= 70) return '혜자 계약';
    if (p.contract.type === 'rookie' && obs >= 74) return '루키 잉여가치';
    return '';
  }

  G.Value = { batch, clearBatch, inBatch, memo, salaryPct, marketSalary, projectOvr, playerValue, pickValue, teamRating, teamStrengthEstimate, contractLabel };
})(globalThis.NBAGM = globalThis.NBAGM || {});
