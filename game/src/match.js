// Possession-based match engine. Same engine is used for every game (no random-score shortcut).
(function (G) {
  'use strict';
  const { clamp } = G.util;
  const P = G.Players;

  const Q_SEC = 720, OT_SEC = 300;

  function prepPlayer(world, p, coachEval) {
    const a = p.attrs;
    const c = P.composites(a);
    const t = P.tendencies(a);
    const rust = p.rust ? 1 - Math.min(0.06, p.rust * 0.004) : 1;
    return {
      p, id: p.id, pos: p.pos, big: /C/.test(p.pos) ? 2 : /PF/.test(p.pos) ? 1 : 0, guard: /PG|SG/.test(p.pos),
      rim: (0.4 * a.layup + 0.25 * a.close + 0.2 * a.dunk + 0.15 * a.sdunk) * rust, mid: a.mid * rust, three: a.three * rust, ft: a.ft, post: Math.max(a.postc, a.hook) * rust,
      handle: (a.handle + a.biq) / 2, pass: a.pass, siq: a.siq, clutch: a.clutch, offball: a.offball,
      perD: c.perD * rust, intD: c.intD * rust, stl: a.stl, blk: a.blk, diq: a.diq, oreb: a.oreb, dreb: a.dreb, sta: a.sta, hus: a.hus, acc: a.acc,
      tend: t, usage: t.usage, rating: coachEval, energy: 1, played: 0, fouls: 0, onFloor: false, target: 0, out: false,
      s: { min: 0, pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, orb: 0, drb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0, pm: 0, gs: 0 },
    };
  }

  // Coach builds the rotation from what the coaching staff observes (own-team noise is small but not zero).
  function buildRotation(world, tid, opts = {}) {
    const team = world.teams[tid];
    const coach = world.coaches[team.coachId] || { depth: 9, youthTrust: 0.5, vetTrust: 0.5, pace: 0.5, threeBias: 0.5 };
    const ids = world.teamRoster[tid].filter(id => { const p = world.players[id]; return !(p.injury && p.injury.days > 0) && p.contract && (p.contract.type !== 'twoway' || opts.allowTwoWay !== false); });
    // Emergency depth: if fewer than 8 healthy players, the least-injured players dress (reduced effectiveness via rust).
    if (ids.length < 8) {
      const hurt = world.teamRoster[tid].filter(id => !ids.includes(id)).map(id => world.players[id]).sort((a, b) => (a.injury ? a.injury.days : 0) - (b.injury ? b.injury.days : 0));
      for (const p of hurt) { if (ids.length >= 8) break; ids.push(p.id); p.rust = Math.max(p.rust || 0, 12); }
    }
    let players = ids.map(id => world.players[id]).map(p => {
      let ev = G.Scouting.obsOvr(world, tid, p);
      if (p.age <= 22) ev += (coach.youthTrust - 0.5) * 4;
      if (p.age >= 31) ev += (coach.vetTrust - 0.5) * 3;
      if (p.contract.type === 'twoway') ev -= 3; // two-way players play limited NBA games
      if (team.roleOverrides && team.roleOverrides[p.id]) ev += team.roleOverrides[p.id]; // agreed role discussion with GM (coach still decides)
      return prepPlayer(world, p, ev);
    });
    players.sort((a, b) => b.rating - a.rating);
    // Starters: best five with at least one guard and one big if available
    const starters = [];
    const pool = players.slice();
    const takeFirst = fn => { const i = pool.findIndex(fn); if (i >= 0) starters.push(pool.splice(i, 1)[0]); };
    takeFirst(x => x.guard); takeFirst(x => x.big >= 1);
    while (starters.length < 5 && pool.length) starters.push(pool.shift());
    const bench = pool;
    const playoffs = !!opts.playoffs;
    const depth = clamp((coach.depth || 9) - (playoffs ? 1 : 0), 7, 11);
    const sTargets = [35, 34, 33, 32, 30].map(m => m + (playoffs ? 2.5 : 0));
    const bTargets = [25, 21, 17, 13, 9, 6, 4, 2];
    const order = starters.concat(bench);
    order.forEach((x, i) => {
      let m = i < 5 ? sTargets[i] : (i - 5 < depth - 5 ? bTargets[i - 5] : 0);
      // stamina-adjusted target
      m *= 0.85 + x.sta / 600;
      if (x.p.age >= 34) m *= 0.9;
      if (opts.restStars && i < 3) m *= 0.85;
      x.target = m * 60;
      if (i < 5) { x.starter = true; }
    });
    // normalise to 240 minutes
    const tot = order.reduce((s, x) => s + x.target, 0);
    if (tot > 0) order.forEach(x => { x.target = x.target * (240 * 60) / tot; });
    return { tid, coach, players: order, onFloor: order.slice(0, 5), pace: coach.pace, threeBias: coach.threeBias, scheme: coach.scheme };
  }

  function eff(x) { return 0.9 + 0.1 * x.energy; }

  function simGame(world, homeTid, awayTid, opts = {}) {
    const rng = G.rngOf(world);
    const H = buildRotation(world, homeTid, opts), A = buildRotation(world, awayTid, opts);
    if (H.players.length < 5 || A.players.length < 5) throw new Error('lineup-short');
    const sides = [H, A];
    for (const S of sides) { S.score = 0; S.teamFouls = 0; S.onFloor.forEach(x => { x.onFloor = true; x.s.gs = 1; }); S.qScores = []; S.timeouts = 7; }
    const paceSec = 13.9 * (1.06 - 0.12 * ((H.pace + A.pace) / 2));
    let period = 1, clock = Q_SEC, offense = rng.chance(0.5) ? 0 : 1, possessions = 0;
    const qStart = [0, 0];
    const log = opts.log ? [] : null;
    let gameTime = 0; // elapsed seconds
    const totalTime = 4 * Q_SEC;

    const homeAdv = opts.neutral ? 0 : 0.011;

    function addMinutes(sec) {
      for (const S of sides) for (const x of S.onFloor) { x.played += sec; x.s.min += sec; x.energy = Math.max(0.35, x.energy - sec * (0.00042 * (1.45 - x.sta / 100))); x.p.hidden.load += sec / 60 * 0.08; }
      for (const S of sides) for (const x of S.players) if (!x.onFloor) x.energy = Math.min(1, x.energy + sec * 0.0011);
    }
    function scoreUpdate(si, pts) {
      sides[si].score += pts;
      for (const x of sides[si].onFloor) x.s.pm += pts;
      for (const x of sides[1 - si].onFloor) x.s.pm -= pts;
    }

    function subs(S, force = false) {
      const margin = Math.abs(H.score - A.score);
      const late = period >= 4 && clock < 300 && margin <= 10;
      const blowout = period >= 4 && clock < 420 && margin >= 22;
      const elapsed = gameTime;
      const horizon = Math.min(totalTime, elapsed + 150);
      let avail = S.players.filter(x => !x.out);
      if (avail.length < 5) avail = S.players.filter(x => x.out !== 'inj'); // no eligible subs: fouled-out player stays in (NBA rule)
      if (avail.length < 5) avail = S.players.slice();
      let cand;
      if (late) {
        cand = avail.slice().sort((a, b) => (b.rating * eff(b) - b.fouls * 0.5) - (a.rating * eff(a) - a.fouls * 0.5));
      } else {
        const owed = x => {
          let o = x.target * horizon / totalTime - x.played;
          if (x.energy < 0.72) o -= 400;
          const foulLimit = period <= 1 ? 2 : period === 2 ? 3 : period === 3 ? 4 : 5;
          if (x.fouls >= foulLimit) o -= 300;
          if (blowout) o = x.starter ? -999 : o + 200 + (x.target < 600 ? 150 : 0);
          return o + (x.onFloor ? 45 : 0); // hysteresis keeps stints realistic
        };
        cand = avail.slice().sort((a, b) => owed(b) - owed(a));
      }
      let next = cand.slice(0, 5);
      // keep at least one ball handler on the floor
      if (!next.some(x => x.handle >= 58) ) { const h = cand.slice(5).find(x => x.handle >= 58); if (h) next[4] = h; }
      const changed = next.some(x => !x.onFloor);
      if (!changed && !force) return;
      for (const x of S.onFloor) x.onFloor = false;
      for (const x of next) x.onFloor = true;
      S.onFloor = next;
    }

    function pickShooter(O) {
      return rng.weighted(O.onFloor, x => x.usage * (0.75 + 0.25 * x.energy) * (x.fouls >= 5 ? 0.9 : 1));
    }

    function shotType(x, O, D) {
      const t = x.tend;
      const tb = 1.0 + 0.5 * O.threeBias;
      const rimProt = Math.max(...D.onFloor.map(d => d.intD));
      const w3 = t.three * tb, wr = t.rim * (1 - (rimProt - 65) / 200), wm = t.mid * (1.1 - 0.3 * O.threeBias), wp = t.post * (x.big ? 1 : 0.5);
      const r = rng.next() * (w3 + wr + wm + wp);
      if (r < w3) return '3'; if (r < w3 + wr) return 'rim'; if (r < w3 + wr + wm) return 'mid'; return 'post';
    }

    function freeThrows(si, x, n) {
      for (let i = 0; i < n; i++) {
        x.s.fta++;
        const pct = clamp(0.42 + x.ft * 0.0058 - (period >= 4 && clock < 120 ? (60 - x.clutch) * 0.0008 : 0), 0.35, 0.95);
        if (rng.chance(pct)) { x.s.ftm++; x.s.pts++; scoreUpdate(si, 1); }
      }
    }

    function rebound(oi, shotKind) {
      const O = sides[oi], D = sides[1 - oi];
      const oR = O.onFloor.reduce((s, x) => s + x.oreb, 0) / 5, dR = D.onFloor.reduce((s, x) => s + x.dreb, 0) / 5;
      const pOff = clamp(0.255 + (oR - dR) * 0.0045 + (shotKind === '3' ? 0.015 : 0), 0.12, 0.42);
      if (rng.chance(pOff)) {
        const r = rng.weighted(O.onFloor, x => Math.pow(x.oreb, 2.2) * (0.7 + x.hus / 300));
        r.s.orb++; return oi;
      }
      const r = rng.weighted(D.onFloor, x => Math.pow(x.dreb, 2.2));
      r.s.drb++; return 1 - oi;
    }

    function possession(oi, second) {
      const O = sides[oi], D = sides[1 - oi];
      const clutchTime = period >= 4 && clock < 120 && Math.abs(H.score - A.score) <= 6;
      let dur = Math.max(4, rng.normal(paceSec, 3.6));
      if (clutchTime) dur = Math.max(4, rng.normal(paceSec + 4, 3));
      if (second) dur = Math.max(2, rng.normal(6, 3));
      dur = Math.min(dur, Math.max(1, clock));
      // Non-shooting foul before a shot
      if (rng.chance(0.075)) {
        const f = rng.weighted(D.onFloor, d => 120 - d.diq);
        f.fouls++; f.s.pf++; D.teamFouls++;
        if (f.fouls >= 6) { f.out = 'foul'; }
        addMinutes(dur * 0.4); gameTime += dur * 0.4; clock -= dur * 0.4;
        if (D.teamFouls > 4) { const x = rng.weighted(O.onFloor, y => y.handle + y.usage * 30); freeThrows(oi, x, 2); return 1 - oi; }
        dur *= 0.6; // continue possession
      }
      addMinutes(dur); gameTime += dur; clock -= dur;
      const shooter = pickShooter(O);
      // Turnover
      const handler = rng.chance(0.55) ? shooter : rng.weighted(O.onFloor, x => x.handle * x.handle);
      const dStl = D.onFloor.reduce((s, d) => s + d.stl + d.perD * 0.5, 0) / 7.5;
      const pTo = clamp(0.126 * (1 + (66 - handler.handle) / 90) * (1 + (dStl - 60) / 160) * (D.scheme === 'aggressive' ? 1.06 : 1), 0.07, 0.22);
      if (rng.chance(pTo)) {
        handler.s.tov++;
        if (rng.chance(0.6)) { const st = rng.weighted(D.onFloor, d => Math.pow(d.stl, 2)); st.s.stl++; }
        return 1 - oi;
      }
      const kind = shotType(shooter, O, D);
      const ix = O.onFloor.indexOf(shooter);
      const matchup = D.onFloor[ix] || D.onFloor[0];
      const teamPerD = D.onFloor.reduce((s, d) => s + d.perD, 0) / 5;
      const rimProt = Math.max(...D.onFloor.map(d => d.intD));
      const e = eff(shooter), me = eff(matchup);
      const contest = (0.6 * matchup.perD * me + 0.4 * teamPerD);
      const ha = oi === 0 ? homeAdv : -homeAdv;
      const clutchAdj = clutchTime ? (shooter.clutch - 65) * 0.0012 : 0;
      const siqAdj = (shooter.siq - 65) * 0.0011;
      let pMake, foulP, pts = 2;
      if (kind === '3') { pts = 3; pMake = 0.342 + (shooter.three * e - 72) * 0.0046 - (contest - 66) * 0.0022; foulP = 0.018; }
      else if (kind === 'mid') { pMake = 0.415 + (shooter.mid * e - 70) * 0.0043 - (contest - 66) * 0.0025; foulP = 0.065; }
      else if (kind === 'post') { pMake = 0.48 + (shooter.post * e - 68) * 0.005 - (matchup.intD * me - 62) * 0.0028; foulP = 0.15; }
      else { pMake = 0.608 + (shooter.rim * e - 70) * 0.0051 - (rimProt * eff(D.onFloor[0]) - 66) * 0.0035 - (D.scheme === 'drop' ? 0.008 : 0); foulP = 0.198 + (shooter.acc - 70) * 0.002; }
      pMake = clamp(pMake + ha + clutchAdj + siqAdj, 0.12, 0.85);
      const fouled = rng.chance(foulP);
      if (fouled) {
        const f = kind === 'rim' && rng.chance(0.5) ? D.onFloor.reduce((b, d) => d.intD > b.intD ? d : b, D.onFloor[0]) : matchup;
        f.fouls++; f.s.pf++; D.teamFouls++;
        if (f.fouls >= 6) f.out = 'foul';
      }
      const made = rng.chance(fouled ? pMake * 0.55 : pMake);
      if (fouled && !made) { freeThrows(oi, shooter, pts); return 1 - oi; } // FT miss rebound simplified: possession ends
      shooter.s.fga++; if (pts === 3) shooter.s.tpa++;
      if (made) {
        shooter.s.fgm++; if (pts === 3) shooter.s.tpm++;
        shooter.s.pts += pts; scoreUpdate(oi, pts);
        const astP = kind === '3' ? 0.86 : kind === 'mid' ? 0.56 : kind === 'post' ? 0.35 : 0.62;
        if (rng.chance(astP)) {
          const mates = O.onFloor.filter(x => x !== shooter);
          const as = rng.weighted(mates, x => Math.pow(x.pass, 3.4) * (0.6 + x.handle / 175));
          as.s.ast++;
        }
        if (fouled) freeThrows(oi, shooter, 1);
        return 1 - oi;
      }
      // miss: block?
      if ((kind === 'rim' || kind === 'post') && rng.chance(clamp(0.24 * Math.pow(rimProt / 70, 2.5), 0.06, 0.42))) { const b = rng.weighted(D.onFloor, d => Math.pow(d.blk, 3)); b.s.blk++; }
      else if (kind === 'mid' && rng.chance(0.07)) { const b = rng.weighted(D.onFloor, d => Math.pow(d.blk, 2)); b.s.blk++; }
      const next = rebound(oi, kind);
      if (next === oi) {
        // putback/second chance: short possession continues with same offense
        return oi;
      }
      return next;
    }

    // ---- Game loop
    let injuryEvents = [], secondChance = false;
    while (true) {
      while (clock > 0) {
        if (rng.chance(0.65)) { subs(H); subs(A); }
        const prevO = offense; const wasSecond = secondChance;
        offense = possession(offense, wasSecond);
        secondChance = offense === prevO;
        possessions++;
        // Injury hazard for players on the floor
        for (const S of sides) for (const x of S.onFloor) {
          if (!x.out && rng.chance(G.Injury.hazard(world, x.p, x.energy))) { x.out = 'inj'; injuryEvents.push(x); }
        }
        for (const S of sides) if (S.onFloor.some(x => x.out)) subs(S, true);
        if (possessions > 600) break;
      }
      for (let si = 0; si < 2; si++) { sides[si].qScores.push(sides[si].score - qStart[si]); qStart[si] = sides[si].score; sides[si].teamFouls = 0; }
      if (period >= 4 && H.score !== A.score) break;
      period++;
      clock = period > 4 ? OT_SEC : Q_SEC;
      for (const S of sides) for (const x of S.players) x.energy = Math.min(1, x.energy + (period === 3 ? 0.25 : 0.08));
      offense = period % 2 === 0 ? 1 : 0;
      if (period > 9) { // extremely rare: force decision
        const si = rng.chance(0.5) ? 0 : 1; sides[si].score += 1; sides[si].onFloor[0].s.pts += 1; sides[si].onFloor[0].s.ftm++; sides[si].onFloor[0].s.fta++; sides[si].qScores[sides[si].qScores.length - 1] += 1; break;
      }
      subs(H, true); subs(A, true);
    }
    // Apply injuries after the game (minutes already recorded)
    for (const x of injuryEvents) G.Injury.injure(world, x.p, rng, { gid: opts.gid });
    const box = sides.map(S => S.players.filter(x => x.s.min > 0 || x.s.gs).map(x => ({ pid: x.id, name: x.p.name, ...x.s, min: Math.round(x.s.min / 6) / 10 })));
    return {
      home: homeTid, away: awayTid, hs: H.score, as: A.score, ot: Math.max(0, period - 4), poss: possessions,
      quarters: [H.qScores, A.qScores], box,
    };
  }

  // Invariant checks on one game result.
  function checkGame(g) {
    const errs = [];
    for (let i = 0; i < 2; i++) {
      const b = g.box[i];
      const pts = b.reduce((s, x) => s + x.pts, 0);
      const calc = b.reduce((s, x) => s + 2 * x.fgm + x.tpm + x.ftm, 0);
      const score = i === 0 ? g.hs : g.as;
      if (pts !== score) errs.push(`팀 ${i} 득점 합(${pts}) ≠ 스코어(${score})`);
      if (calc !== score) errs.push(`팀 ${i} FG/3P/FT 산식(${calc}) ≠ 스코어(${score})`);
      const qs = g.quarters[i].reduce((s, x) => s + x, 0);
      if (qs !== score) errs.push(`팀 ${i} 쿼터 합(${qs}) ≠ 스코어(${score})`);
      for (const x of b) { if (x.fgm > x.fga || x.tpm > x.tpa || x.ftm > x.fta || x.tpa > x.fga) errs.push(`${x.name} 슈팅 기록 불일치`); }
      const min = b.reduce((s, x) => s + x.min, 0);
      const expect = 240 + g.ot * 25;
      if (Math.abs(min - expect) > 6) errs.push(`팀 ${i} 출전시간 합 ${min.toFixed(1)} ≠ ${expect}`);
      const pm = b.reduce((s, x) => s + x.pm, 0);
      const margin = i === 0 ? g.hs - g.as : g.as - g.hs;
      if (pm !== margin * 5) errs.push(`팀 ${i} +/- 합(${pm}) ≠ 득실차×5(${margin * 5})`);
    }
    if (g.hs === g.as) errs.push('무승부');
    return errs;
  }

  G.Match = { simGame, buildRotation, checkGame };
})(globalThis.NBAGM = globalThis.NBAGM || {});
