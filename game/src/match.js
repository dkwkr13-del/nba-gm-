// Possession-based match engine. Same engine is used for every game (no random-score shortcut).
(function (G) {
  'use strict';
  const { clamp } = G.util;
  const P = G.Players;
  const HOME_EDGE = 0.008, SCORE_EFFECT = 0.0018, STRENGTH_EDGE = 0.0012;
  const B2B_ENERGY = 0.06, B2B_EDGE = 0.008;
  // v0.50 transition and rebounds: share of steals that become fast breaks, make-chance bonus on them, FT-miss offensive
  // rebound rate, share of rebounds credited to the team
  // v0.51 half-court play: pick-and-roll share and scheme effects, assisted-look bonus (zero-mean by shot kind), spacing
  // v0.52 roster continuity ("chemistry"): share of last season's team minutes that are still on the roster. A team that
  // kept its rotation plays better than its talent says, most of all early in the season (design value: a full-
  // continuity team vs a brand-new one ≈ +2 points a game at the start, half of that from mid-season on).
  const CHEM_EDGE = 0.012;
  // v0.52 playoff home court: real 2016-25 playoff games (BBR, bubble and restricted-crowd 2020-21 left out, 666 games)
  // home teams won 60.8% by +4.8; with the regular-season edge the game gave 56.7% / +2.1. 0.016 gives 61.1% / +3.9.
  const PO_HOME_EDGE = 0.016;
  // v0.53 playoff strength: in real games a better record wins as often per game in the playoffs as in the regular season
  // (2023-25: 14+ win gap 77% vs 79%), but in the game the on-court talent gap shrank in the playoffs (3.6 → 3.1 OVR at a
  // 14+ win gap; injuries, series adjustments and rotations checked and ruled out), so per-game odds fell to 69% and
  // series went to the worse record too often. ×5 was chosen against real titles and series (BBR 1996-2025, 465 series):
  // champion had the best record 34% → 43% (real 43%), better record wins the series 71% → 74% (real 76%); ×8 was no better.
  const PO_STRENGTH = 5, ADAPT = 1, PO_ADAPT = 1;
  const PACE_BASE = 14.6, PNR_SHARE = 0.22, OPEN_LOOK = 0.03, SPACING = 0.0012, SPACE0 = 57.5, PASS0 = 67.5; // league means of the floor-mates' three rating and of passers' passing
  const FAST_SHARE = 0.7, FAST_RIM = 0.08, FAST_OTHER = 0.03, FT_OREB = 0.13, TEAM_REB = 0.11; // v0.50 back-to-back fatigue (calibrated to real −2.7 points) // v0.49 calibration (see createGame)

  const Q_SEC = 720, OT_SEC = 300;

  // v0.56 lineup fit (design values): the rotation's spacing, its best creator, its best rim protector and its
  // defensive rebounding, each measured against a league-typical level; only shortfalls count (a rotation with no
  // shooting or no big man plays below its talent). In the playoffs opponents game-plan against the weak spot (×PO_FIT).
  const FIT_EDGE = 0.0005, PO_FIT = 2;
  function fitOf(S) {
    let n = 0, sp = 0, reb = 0, cre = 0, rim = 0;
    for (const x of S.players) { if (!x.target) continue; n += x.target; sp += x.target * x.three; reb += x.target * x.dreb; if (x.target >= 20 * 60) cre = Math.max(cre, (x.handle + x.pass) / 2); if (x.target >= 15 * 60) rim = Math.max(rim, x.intD); }
    if (!n) return 0;
    return -(Math.max(0, FIT0.sp - sp / n) + Math.max(0, FIT0.cre - cre) + Math.max(0, FIT0.rim - rim) + Math.max(0, FIT0.reb - reb / n));
  }
  const FIT0 = { sp: 60, cre: 72, rim: 70, reb: 55 };

  function prepPlayer(world, p, coachEval) {
    const a = p.attrs;
    const c = P.composites(a);
    const t = statTendencies(p) || P.tendencies(a);
    // per-player event weights on a common (real-stat) scale: recorded rates when available, attribute-equivalents otherwise
    const T = p.tend;
    const w = T ? { ast: T.ast, orb: T.orb, drb: T.drb, stl: T.stl, blk: T.blk, tov: T.tov, ftr: T.ftr, pf: T.pf }
      : { ast: clamp((a.pass - 40) * 0.6, 3, 45), orb: clamp((a.oreb - 20) * 0.17, 0.5, 16), drb: clamp((a.dreb - 25) * 0.4, 5, 32), stl: clamp(a.stl * 0.025, 0.5, 3.2), blk: clamp((a.blk - 20) * 0.06, 0.1, 9), tov: 12, ftr: 0.25, pf: 4 };
    const rust = (p.rust ? 1 - Math.min(0.06, p.rust * 0.004) : 1) * (G.People ? G.People.matchFactor(world, p) : 1); // morale & chemistry ±
    return {
      p, id: p.id, pos: p.pos, big: /C/.test(p.pos) ? 2 : /PF/.test(p.pos) ? 1 : 0, guard: /PG|SG/.test(p.pos),
      rim: (0.4 * a.layup + 0.25 * a.close + 0.2 * a.dunk + 0.15 * a.sdunk) * rust, mid: a.mid * rust, three: a.three * rust, ft: a.ft, post: Math.max(a.postc, a.hook) * rust,
      handle: (a.handle + a.biq) / 2, pass: a.pass, siq: a.siq, clutch: a.clutch, offball: a.offball,
      perD: c.perD * rust, intD: c.intD * rust, stl: a.stl, blk: a.blk, diq: a.diq, oreb: a.oreb, dreb: a.dreb, sta: a.sta, hus: a.hus, acc: a.acc,
      tend: t, usage: t.usage, w, rating: coachEval, energy: 1, played: 0, fouls: 0, onFloor: false, target: 0, out: false, _k: 0, hz: G.Injury.hazardConst(world, p), // fixed shape (v0.31)
      s: { min: 0, pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, orb: 0, drb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0, pm: 0, gs: 0 },
    };
  }

  // Shot diet / usage from the player's recorded tendencies (tools/build-ratings.py), kept on the same scale as P.tendencies.
  function statTendencies(p) {
    const T = p.tend; if (!T) return null;
    const big = /C/.test(p.pos) || p.pos === 'PF';
    const three = T.three, rim = T.rim + T.short * (big ? 0.3 : 0.5), mid = T.mid + (big ? 0 : T.short * 0.5), post = big ? T.short * 0.7 : 0;
    const s = three + rim + mid + post || 1;
    return { three: three / s, rim: rim / s, mid: mid / s, post: post / s, usage: clamp(0.8 * Math.pow(T.usg / 20, 1.05), 0.15, 1.7), passer: T.ast / 20 };
  }

  // Established role: the real record's minutes/starts for the first season, then the player's own last simulated season.
  function establishedRole(world, p) {
    if (p.role && p.role.season === world.season) return { mpg: p.role.mpg, start: p.role.start, w: 1 };
    const ls = p.stats.filter(s => s.season === world.season - 1 && !s.playoffs);
    const gp = ls.reduce((a, s) => a + s.gp, 0);
    if (gp >= 20) return { mpg: ls.reduce((a, s) => a + s.min, 0) / gp, start: ls.reduce((a, s) => a + s.gs, 0) / gp, w: 0.6 };
    return null;
  }

  // Coach builds the rotation from what the coaching staff observes (own-team noise is small but not zero).
  function buildRotation(world, tid, opts = {}) {
    const team = world.teams[tid];
    const coach = world.coaches[team.coachId] || { depth: 9, youthTrust: 0.5, vetTrust: 0.5, pace: 0.5, threeBias: 0.5 };
    let ids = world.teamRoster[tid].filter(id => { const p = world.players[id]; return !(p.injury && p.injury.days > 0) && !p.assigned && p.contract && (p.contract.type !== 'twoway' || opts.allowTwoWay !== false); });
    // v0.55 rest days: a club whose playoff seed is settled sits some of its stars late in the season (season.js restPlan)
    if (opts.rest && opts.rest[tid]) { const r = new Set(opts.rest[tid]); const kept = ids.filter(id => !r.has(id)); if (kept.length >= 9) ids = kept; }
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
      const est = establishedRole(world, p);
      if (est) ev += est.w * ((est.mpg - 24) * 0.35 + (est.start - 0.5) * 3); // coaches lean on established roles (real record, then last season)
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
    const tight = opts.adj && opts.adj[tid] === 'tighten';
    const depth = clamp((coach.depth || 9) - (playoffs ? 1 : 0) - (tight ? 1 : 0), 7, 11);
    const sTargets = [35, 34, 33, 32, 30].map(m => m + (playoffs ? 2.5 : 0) + (tight ? 1.5 : 0));
    const bTargets = [25, 21, 17, 13, 9, 6, 4, 2];
    const order = starters.concat(bench);
    order.forEach((x, i) => {
      let m = i < 5 ? sTargets[i] : (i - 5 < depth - 5 ? bTargets[i - 5] : 0);
      const est = establishedRole(world, x.p);
      if (est && m > 0) m = m * (1 - 0.5 * est.w) + est.mpg * 0.5 * est.w;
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
    // v0.51: a short rotation (injuries) no longer pushes a starter past a real workload; the excess goes to the bench
    const cap = (playoffs ? 42 : 38.5) * 60; let extra = 0;
    for (const x of order) if (x.target > cap) { extra += x.target - cap; x.target = cap; }
    const room = order.filter(x => x.target > 0 && x.target < cap);
    const rs = room.reduce((t, x) => t + (cap - x.target), 0);
    if (extra > 0 && rs > 0) room.forEach(x => { x.target += extra * (cap - x.target) / rs; });
    return { tid, coach, players: order, onFloor: order.slice(0, 5), pace: coach.pace, threeBias: coach.threeBias, scheme: coach.scheme, score: 0, teamFouls: 0, qScores: null, timeouts: 7, viol: null, adj: null, star: null, lastSubT: null, _agg: null, _aggFor: null, ctl: null };
  }

  // teams that played the day before (regular season only; playoff and play-in schedules always leave a day off)
  const _yday = new WeakMap();
  function playedYesterday(world, tid) {
    if (world.phase !== 'regular' || !world.schedule || !world.schedule.length) return false;
    let m = _yday.get(world.schedule);
    if (!m) { m = new Map(); for (const g of world.schedule) { if (!m.has(g.day)) m.set(g.day, new Set()); m.get(g.day).add(g.home).add(g.away); } _yday.set(world.schedule, m); }
    const y = m.get(world.day - 1); return !!(y && y.has(tid));
  }
  function eff(x) { return 0.9 + 0.1 * x.energy; }
  // v0.52 continuity per team (no RNG), cached until the season or any roster move changes it
  const CONT = new WeakMap();
  function continuity(world) {
    const key = world.season + '|' + (world.ledger ? world.ledger.length : 0) + '|' + Object.keys(world.teams).length;
    const c = CONT.get(world); if (c && c.key === key) return c;
    const prev = world.season - 1, tot = {}, kept = {};
    for (const p of Object.values(world.players)) {
      for (const r of p.stats || []) if (r.season === prev && !r.playoffs && r.min > 0) {
        tot[r.tid] = (tot[r.tid] || 0) + r.min;
        if (p.tid === r.tid && p.status !== 'retired') kept[r.tid] = (kept[r.tid] || 0) + r.min;
      }
    }
    const map = {}; for (const t of Object.keys(world.teams)) map[t] = tot[t] ? (kept[t] || 0) / tot[t] : 0;
    const vals = Object.values(map), mean = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
    const out = { key, map, mean }; CONT.set(world, out); return out;
  }
  function chemistryEdge(world, homeTid, awayTid, opts) {
    if (opts.noChem || !world.players) return 0;
    const c = continuity(world), st = world.standingsCache || {};
    const gp = t => (st[t] ? st[t].w + st[t].l : 0);
    const fade = t => opts.playoffs ? 0.5 : Math.max(0.5, 1 - gp(t) / 82);
    return ((c.map[homeTid] - c.mean) * fade(homeTid) - (c.map[awayTid] - c.mean) * fade(awayTid)) * CHEM_EDGE;
  }

  function simGame(world, homeTid, awayTid, opts = {}) { const g = createGame(world, homeTid, awayTid, opts); while (g.tick()) { } return g.result(); }
  // v0.35: the game is a resumable state machine. simGame runs it straight through (identical RNG order to the old loop);
  // a live game (UI broadcast) runs it in steps and may call timeouts between possessions.
  function createGame(world, homeTid, awayTid, opts = {}) {
    const rng = G.rngOf(world);
    const H = buildRotation(world, homeTid, opts), A = buildRotation(world, awayTid, opts);
    if (H.players.length < 5 || A.players.length < 5) throw new Error('lineup-short');
    const sides = [H, A];
    for (const S of sides) { S.score = 0; S.teamFouls = 0; S.onFloor.forEach(x => { x.onFloor = true; x.s.gs = 1; }); S.qScores = []; S.timeouts = 7; S.viol = { steal: 0, badPass: 0, travel: 0, offFoul: 0, shotClock: 0, threeSec: 0, backcourt: 0, def3: 0, goaltend: 0 }; }
    // v0.29 playoff series adjustments (coach's game plan for this game): double the star, slow down, pressure, small ball, hack-a, tighten
    const ADJ = opts.adj || {};
    for (const S of sides) {
      S.adj = ADJ[S.tid] || null;
      S.star = S.players.slice().sort((a, b) => b.usage * b.rating - a.usage * a.rating)[0];
      S._baseScheme = S.scheme; S._baseThree = S.threeBias;
      if (S.adj === 'pressure') S.scheme = 'aggressive';
      if (S.adj === 'small') S.threeBias = Math.min(1, (S.threeBias || 0.5) + 0.25);
    }
    const LT = world.league ? world.league.trend : { pace: 1, off: 0, threeLine: 0 };
    // v0.50 recalibrated with transition, FT rebounds and team rebounds to 2024-25 league averages (BBR): pace 13.9→14.6,
    // make-chance base 3PT .362→.374, mid .428→.432, rim .632→.636
    let paceSec = PACE_BASE * (1.06 - 0.12 * ((H.pace + A.pace) / 2)) / (LT.pace || 1) * (H.adj === 'slow' || A.adj === 'slow' ? 1.08 : 1); // league era pace (a 'slow' plan grinds the game)
    let period = 1, clock = Q_SEC, offense = rng.chance(0.5) ? 0 : 1, possessions = 0;
    const qStart = [0, 0];
    const log = opts.log ? [] : null;
    let gameTime = 0; // elapsed seconds
    const totalTime = 4 * Q_SEC;

    // v0.49 calibration against real 2023-25 results (BBR scores, tools/real-parity.py):
    // - home edge 0.011 → 0.008: home margin +3.8 → ~+1.8 points (real +1.6~2.5).
    // - score effects: the leading side eases off and the trailing side pushes (−/+0.0018 make chance per point of lead,
    //   capped at ±0.05). Per-game margin noise 17.5 → ~13 points (real 12.5~13.7), as in real games.
    // - score effects also squeeze real strength gaps, so the stronger rotation (minutes-weighted OVR) keeps a small
    //   edge (0.0018 per OVR point): team margin spread stays ~5.3 (real 4.0~5.9) and records track strength
    //   (first/second-half win% correlation ~0.73, real 0.63~0.79).
    const homeAdv = opts.neutral ? 0 : opts.playoffs ? PO_HOME_EDGE : HOME_EDGE;
    // v0.50 back-to-backs: a team that also played yesterday starts a little tired and shoots a little worse.
    // Real 2023-25 (BBR schedules): second night vs a rested team costs −2.6~−2.9 points against expectation.
    const tired = opts.tired || { [homeTid]: playedYesterday(world, homeTid), [awayTid]: playedYesterday(world, awayTid) };
    for (const S of sides) if (tired[S.tid]) for (const x of S.players) x.energy = 1 - B2B_ENERGY;
    const b2bEdge = ((tired[homeTid] ? 1 : 0) - (tired[awayTid] ? 1 : 0)) * -B2B_EDGE;
    const strOf = S => { let n = 0, d = 0; for (const x of S.players) { if (!x.target) continue; n += x.target * P.ovrOf(x.p.attrs); d += x.target; } return d ? n / d : 70; };
    // v0.61 adaptation: when top players are injured, real teams recover part of the loss (usage moves to others, the scheme
    // changes). The gap between tonight's top-8 and tonight's top-8 plus the injured is credited back at ADAPT (design value).
    // Regular season: the credit is small (~0.3%p shot quality for a two-star absence); BBR game logs 2024-26 put teams of
    // 88+ stars at 46.8% in games the star missed (played − missed +0.139), the sim at 40.5% (+0.207) before and 48.8% (+0.163)
    // after, 3 seeds × 3 seasons (sample noise about ±3%p).
    // Playoffs (×PO_STRENGTH): the main effect — a team missing stars no longer plays as if they never existed; better
    // record wins the series 71 → 74% (real 76%), champion had the best record 37 → 40% (real 43%), 16 seeds × 30 seasons.
    const top8 = a => { a.sort((x, y) => y - x); let t = 0; for (let i = 0; i < 8; i++) t += a[i] || 60; return t / 8; };
    const gapOf = S => { const here = S.players.map(x => P.ovrOf(x.p.attrs)), ids = new Set(S.players.map(x => x.p.id)); // tonight vs tonight + the injured
      const out = (world.teamRoster[S.tid] || []).map(id => world.players[id]).filter(p => p && p.attrs && !ids.has(p.id) && p.injury && p.injury.days > 0).map(p => P.ovrOf(p.attrs));
      return out.length ? Math.max(0, top8(here.concat(out)) - top8(here.slice())) : 0; };
    // v0.63 playoffs adapt more (PO_ADAPT, design value; 1.5 in v0.63, 1.25 in v0.66~0.67, back to 1 in v0.68: with 32 seeds 1.25 gave best-record champions 40.2±1.8% — no better than 1 (v0.61 40%) — and repeat champions 28.8±1.5%, real 24%): between playoff games a team has days to re-plan around a
    // missing star. Regular season stays at ADAPT 1 (matched to the BBR on/off above). 16 seeds × 30 seasons: champion had
    // the best record 40 → 43% (real 43%), top-4 81 → 84% (real 90%), rank 9+ 5.6 → 4.0% (real 2.1%), 4~8-win-gap series
    // 65 → 68% (real 71%); distinct champions 15.7 → 14.9 (real 13), most titles 4.7 → 5.2 (real 6). Tried and dropped:
    // playoff chemistry ×5 (best-record champions ~20%), playoff fit ×5 (top-4 78%, 7-title runs), shorter playoff
    // rotations (the game already gives ranks 4~7 more playoff minutes than real teams do).
    const adapt = G.Match._adapt != null ? G.Match._adapt : opts.playoffs ? PO_ADAPT : ADAPT;
    const talEdge = ((strOf(H) + adapt * gapOf(H)) - (strOf(A) + adapt * gapOf(A))) * STRENGTH_EDGE * (opts.playoffs ? PO_STRENGTH : 1);
    const chemEdge = chemistryEdge(world, homeTid, awayTid, opts);
    const fitEdge = (fitOf(H) - fitOf(A)) * FIT_EDGE * (opts.playoffs ? PO_FIT : 1);
    if (G.Match._fitLog) G.Match._fitLog.push([homeTid, fitOf(H), strOf(H)], [awayTid, fitOf(A), strOf(A)]);

    function addMinutes(sec) {
      for (const S of sides) for (const x of S.onFloor) { x.played += sec; x.s.min += sec; x.energy = Math.max(0.35, x.energy - sec * (0.00042 * (1.45 - x.sta / 100))); x.p.hidden.load += sec / 60 * 0.08; }
      for (const S of sides) for (const x of S.players) if (!x.onFloor && x.energy < 1) x.energy = Math.min(1, x.energy + sec * 0.0011); // at 1 the update is a no-op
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
      // substitution decisions happen at dead balls, not every trip: re-evaluate at most every 24 game seconds (closing time and forced subs excepted)
      if (!force && !late && S.lastSubT != null && gameTime - S.lastSubT < 24) return;
      S.lastSubT = gameTime;
      const elapsed = gameTime;
      const horizon = Math.min(totalTime, elapsed + 150);
      let avail = S.players.filter(x => !x.out);
      if (S.ctl) { const r = avail.filter(x => !S.ctl.rest.has(x.id)); if (r.length >= 5) avail = r; } // live: the GM's rest orders
      if (avail.length < 5) avail = S.players.filter(x => x.out !== 'inj'); // no eligible subs: fouled-out player stays in (NBA rule)
      if (avail.length < 5) avail = S.players.slice();
      let cand;
      if (late) {
        for (const x of avail) x._k = x.rating * eff(x) - x.fouls * 0.5; // key computed once per player (no pair arrays; stable sort → same order)
        if (S.ctl) for (const x of avail) if (S.ctl.lock.has(x.id)) x._k += 1e6; // live: locked players stay on
        cand = avail.slice().sort((a, b) => b._k - a._k);
      } else {
        const owed = x => {
          let o = x.target * horizon / totalTime - x.played;
          if (x.energy < 0.72) o -= 400;
          const foulLimit = period <= 1 ? 2 : period === 2 ? 3 : period === 3 ? 4 : 5;
          if (x.fouls >= foulLimit) o -= 300;
          if (blowout) o = x.starter ? -999 : o + 200 + (x.target < 600 ? 150 : 0);
          return o + (x.onFloor ? 45 : 0); // hysteresis keeps stints realistic
        };
        for (const x of avail) x._k = owed(x);
        if (S.ctl) for (const x of avail) if (S.ctl.lock.has(x.id)) x._k += 1e6;
        cand = avail.slice().sort((a, b) => b._k - a._k);
      }
      let next = cand.slice(0, 5);
      // keep at least one ball handler on the floor
      if (!next.some(x => x.handle >= 58) && !(S.ctl && S.ctl.lock.has(next[4].id))) { const h = cand.slice(5).find(x => x.handle >= 58); if (h) next[4] = h; }
      const changed = next.some(x => !x.onFloor);
      if (!changed && !force) return;
      for (const x of S.onFloor) x.onFloor = false;
      for (const x of next) x.onFloor = true;
      S.onFloor = next;
    }

    // v0.31: lineup aggregates are pure functions of who is on the floor: computed once per lineup, not per possession
    function agg(S) {
      if (S._aggFor === S.onFloor) return S._agg;
      const f = S.onFloor;
      const g = { rimProt: Math.max(...f.map(d => d.intD)), perDSum: f.reduce((s, d) => s + d.perD, 0), stlSum: f.reduce((s, d) => s + d.stl + d.perD * 0.5, 0), oreb: f.reduce((s, x) => s + x.oreb, 0), dreb: f.reduce((s, x) => s + x.dreb, 0), bestIntD: f.reduce((b, d) => d.intD > b.intD ? d : b, f[0]) };
      S._agg = g; S._aggFor = f; return g;
    }
    // v0.50 defensive assignments (no RNG): per lineup pair, the defence covers the offence's players in usage order;
    // a perimeter scorer gets the best available perimeter defender, a big gets the best interior defender, and a
    // position mismatch costs a little. Before this a shooter was guarded by whoever stood at the same array slot.
    function matchups(D, O) {
      if (D._mFor === D.onFloor && D._mVs === O.onFloor) return D._m;
      const m = new Map(), free = D.onFloor.slice();
      for (const o of O.onFloor.slice().sort((a, b) => b.usage - a.usage)) {
        let best = 0, bs = -1e9;
        free.forEach((d, i) => { const sc = (o.big ? d.intD : d.perD) - Math.abs(o.big - d.big) * 6; if (sc > bs) { bs = sc; best = i; } });
        m.set(o, free.splice(best, 1)[0]);
      }
      D._m = m; D._mFor = D.onFloor; D._mVs = O.onFloor; return m;
    }
    function pickShooter(O) {
      const D = O === H ? A : H; // a double team takes the ball out of the star's hands
      return rng.weighted(O.onFloor, x => x.usage * (0.75 + 0.25 * x.energy) * (x.fouls >= 5 ? 0.9 : 1) * (D.adj === 'double' && x === O.star ? 0.8 : 1));
    }

    function shotType(x, O, D) {
      const t = x.tend;
      const tb = (0.8 + 0.36 * O.threeBias) * 1.08; // coach shifts the (already real) shot diet modestly; ×1.08 (v0.51) keeps the league 3PA share after pick-and-roll plays
      const rimProt = agg(D).rimProt;
      const w3 = t.three * tb, wr = t.rim * (1 - (rimProt - 65) / 200), wm = t.mid * (1.1 - 0.3 * O.threeBias), wp = t.post * (x.big ? 1 : 0.5);
      const r = rng.next() * (w3 + wr + wm + wp);
      if (r < w3) return '3'; if (r < w3 + wr) return 'rim'; if (r < w3 + wr + wm) return 'mid'; return 'post';
    }

    function freeThrows(si, x, n) {
      for (let i = 0; i < n; i++) {
        x.s.fta++;
        const pct = clamp(0.42 + x.ft * 0.0058 - (period >= 4 && clock < 120 ? (60 - x.clutch) * 0.0008 : 0), 0.35, 0.95);
        if (rng.chance(pct)) { x.s.ftm++; x.s.pts++; scoreUpdate(si, 1); if (i === n - 1) return false; }
      }
      return n > 0;
    }
    // v0.50: a missed last free throw is a live ball (before this the possession simply ended)
    function ftEnd(oi, x, n) { return freeThrows(oi, x, n) ? rebound(oi, 'ft') : 1 - oi; }

    function rebound(oi, shotKind) {
      const O = sides[oi], D = sides[1 - oi];
      const oR = agg(O).oreb / 5, dR = agg(D).dreb / 5;
      const pOff = shotKind === 'ft' ? FT_OREB : clamp(0.255 + (oR - dR) * 0.0045 + (shotKind === '3' ? 0.015 : 0), 0.12, 0.42);
      // v0.50 team rebounds: real box scores credit some rebounds to the team (ball out of bounds, tie-ups, end of period)
      // rather than a player; before this every miss was a player rebound (DRB 37.7 vs real 33.0)
      if (rng.chance(TEAM_REB)) { const r = rng.chance(pOff) ? oi : 1 - oi; if (log && endTag()) tag = { si: r, k: 'treb', txt: '팀 리바운드' }; return r; }
      if (rng.chance(pOff)) {
        const r = rng.weighted(O.onFloor, x => Math.pow(x.w.orb + 1, 1.8));
        r.s.orb++; return oi;
      }
      const r = rng.weighted(D.onFloor, x => Math.pow(x.w.drb + 2, 1.8) * (D.adj === 'small' ? (x.big ? 0.8 : 1) : 1));
      r.s.drb++; return 1 - oi;
    }

    function possession(oi, second) {
      const O = sides[oi], D = sides[1 - oi];
      const clutchTime = period >= 4 && clock < 120 && Math.abs(H.score - A.score) <= 6;
      const fast = fastNext && !second; fastNext = false;
      const lead = O.score - D.score, endGame = period >= 4 && clock <= 45;
      let dur = Math.max(4, rng.normal(paceSec, 3.6));
      if (clutchTime) dur = Math.max(4, rng.normal(paceSec + 4, 3));
      if (second) dur = Math.max(2, rng.normal(6, 3));
      if (fast) dur = Math.max(3, rng.normal(7, 2));                                  // v0.50 transition after a steal
      const chasing = endGame && lead <= -3;                                           // trailing late: quick shots, more threes
      if (chasing && !second) dur = Math.max(3, rng.normal(8, 2.5));
      dur = Math.min(dur, Math.max(1, clock));
      // v0.50 late-game fouling: trailing by 4-9 inside the last 45 seconds, the defence fouls at once; the offence gets
      // the ball to a good free-throw shooter
      if (endGame && !second && lead >= 4 && lead <= 9 && !fast) {
        const f = rng.weighted(D.onFloor, d => d.starter ? 0.4 : 1);
        f.fouls++; f.s.pf++; D.teamFouls++; if (f.fouls >= 6) f.out = 'foul';
        const t = Math.min(clock, Math.max(1, rng.normal(4, 1.5))); addMinutes(t); gameTime += t; clock -= t;
        if (log) tag = { si: 1 - oi, pid: f.id, k: 'ifoul', txt: `${f.p.name} 고의 파울 (${lead}점 차)` };
        return ftEnd(oi, rng.weighted(O.onFloor, y => (y.handle + 20) * Math.pow(y.ft / 80, 4)), 2);
      }
      // Hack-a: the defence fouls the worst free-throw shooter on purpose late in quarters
      if (D.adj === 'hack' && !second && !fast && clock < 150 && period >= 2 && D.teamFouls > 4 && rng.chance(0.4)) {
        const bad = O.onFloor.slice().sort((a, b) => a.ft - b.ft)[0];
        if (bad.ft < 62) {
          const f = rng.weighted(D.onFloor, d => d.starter ? 0.3 : 1);
          f.fouls++; f.s.pf++; D.teamFouls++; if (f.fouls >= 6) f.out = 'foul';
          addMinutes(3); gameTime += 3; clock -= 3;
          return ftEnd(oi, bad, 2);
        }
      }
      // Defensive three seconds: technical free throw, possession continues
      if (!second && !fast && rng.chance(D.scheme === 'drop' ? 0.006 : 0.004)) {
        D.viol.def3++;
        freeThrows(oi, O.onFloor.slice().sort((a, b) => b.ft - a.ft)[0], 1);
      }
      // Non-shooting foul before a shot
      if (!fast && rng.chance(0.075)) {
        const f = rng.weighted(D.onFloor, d => d.w.pf + (100 - d.diq) / 25);
        f.fouls++; f.s.pf++; D.teamFouls++;
        if (f.fouls >= 6) { f.out = 'foul'; }
        addMinutes(dur * 0.4); gameTime += dur * 0.4; clock -= dur * 0.4;
        if (D.teamFouls > 4) { const x = rng.weighted(O.onFloor, y => y.w.ftr * y.usage * 10 + 0.1); return ftEnd(oi, x, 2); }
        dur *= 0.6; // continue possession
      }
      addMinutes(dur); gameTime += dur; clock -= dur;
      // v0.51 pick-and-roll: who shoots still follows usage (the real record); the play decides how. A big who shoots is
      // the roller (a guard handles), a guard who shoots is the handler. A trap leaves the roller open more often and
      // takes the handler's shot away; a drop concedes the pull-up and walls off the roll.
      const shooter = pickShooter(O);
      let pnr = null;
      if (!fast && !second && !chasing) {
        const sch = D.scheme === 'drop' ? (shooter.big ? 0.8 : 1.2) : D.scheme === 'aggressive' ? (shooter.big ? 1.3 : 0.85) : 1;
        if (rng.chance(PNR_SHARE * sch)) {
          if (shooter.big) { const g = O.onFloor.filter(x => !x.big); if (g.length) pnr = { hd: rng.weighted(g, x => Math.pow(x.w.ast + 2, 1.7)), bg: shooter, roll: true }; }
          else { const bg = O.onFloor.find(x => x.big); if (bg) pnr = { hd: shooter, bg, roll: false }; }
        }
      }
      // Turnover
      const handler = pnr ? pnr.hd : rng.chance(0.55) ? shooter : rng.weighted(O.onFloor, x => x.usage * x.w.tov);
      const dStl = agg(D).stlSum / 7.5;
      const dbl = D.adj === 'double' && shooter === O.star;
      const pTo = (fast ? 0.7 : 1) * clamp(0.132 * Math.pow(handler.w.tov / 12, 0.6) * (1 + (66 - handler.handle) / 120) * (1 + (dStl - 60) / 160) * (D.scheme === 'aggressive' ? (pnr ? 1.12 : 1.06) : 1) * (dbl ? 1.1 : 1), 0.07, 0.24);
      if (rng.chance(pTo)) {
        handler.s.tov++;
        if (rng.chance(0.6)) { const st = rng.weighted(D.onFloor, d => Math.pow(d.w.stl + 0.3, 1.8)); st.s.stl++; O.viol.steal++; fastNext = rng.chance(FAST_SHARE); }
        else {
          // dead-ball turnovers by type (NBA play-by-play shares, approx.): bad pass out of bounds, travel, offensive foul,
          // shot clock (more likely on long or late possessions), three seconds (bigs), backcourt/8 seconds (vs pressure)
          const longP = dur > paceSec + 5 || clutchTime;
          const wts = { badPass: 0.36, travel: 0.2, offFoul: 0.22 + (handler.big ? 0.06 : 0), shotClock: 0.06 * (longP ? 2.8 : 1), threeSec: handler.big ? 0.07 : 0.02, backcourt: D.scheme === 'aggressive' ? 0.06 : 0.025 };
          let r = rng.next() * Object.values(wts).reduce((a, b) => a + b, 0), kind = 'badPass';
          for (const [k, v] of Object.entries(wts)) { if (r < v) { kind = k; break; } r -= v; }
          O.viol[kind]++;
          if (kind === 'offFoul') { handler.fouls++; handler.s.pf++; if (handler.fouls >= 6) handler.out = 'foul'; } // charges count as personal fouls, not team fouls
        }
        return 1 - oi;
      }
      const kind = fast && rng.chance(0.55) ? 'rim'
        : pnr && pnr.roll ? (shooter.three >= 72 && rng.chance(0.4) ? '3' : 'rim')                             // roll or pop
        : pnr && D.scheme === 'drop' && rng.chance(0.3) ? (rng.chance(0.5) ? '3' : 'mid')                      // pull-up over the drop
        : chasing && rng.chance(0.5) ? '3' : shotType(shooter, O, D);
      const matchup = matchups(D, O).get(shooter) || D.onFloor[0];
      const teamPerD = agg(D).perDSum / 5;
      const rimProt = agg(D).rimProt;
      const e = eff(shooter), me = eff(matchup);
      const contest = (0.6 * matchup.perD * me + 0.4 * teamPerD);
      const ha = oi === 0 ? homeAdv : -homeAdv;
      const clutchAdj = clutchTime ? (shooter.clutch - 65) * 0.0012 : 0;
      const siqAdj = (shooter.siq - 65) * 0.0011;
      let pMake, foulP, pts = 2;
      if (kind === '3') { pts = 3; pMake = 0.374 + (shooter.three * e - 72) * 0.0046 - (contest - 66) * 0.0022; foulP = 0.018; }
      else if (kind === 'mid') { pMake = 0.432 + (shooter.mid * e - 70) * 0.0043 - (contest - 66) * 0.0025; foulP = 0.065; }
      else if (kind === 'post') { pMake = 0.48 + (shooter.post * e - 68) * 0.005 - (matchup.intD * me - 62) * 0.0028; foulP = 0.15; }
      else { pMake = 0.636 + (shooter.rim * e - 70) * 0.0051 - (rimProt * eff(D.onFloor[0]) - 66) * 0.0035 - (D.scheme === 'drop' ? 0.008 : 0); foulP = 0.198 + (shooter.acc - 70) * 0.002; }
      foulP *= clamp(Math.pow(shooter.w.ftr / 0.26, 0.8), 0.45, 2.2);
      // v0.51 shot quality: a shot set up by a pass is an open look (a good passer makes it more open); a shot off the
      // dribble is contested. The two offsets cancel on average for each shot kind (real assisted FG% runs well above
      // unassisted). Spacing: shooters around a rim attempt pull the help away.
      const astP = (kind === '3' ? 0.84 : kind === 'mid' ? 0.5 : kind === 'post' ? 0.32 : 0.6);
      const mates = O.onFloor.filter(x => x !== shooter);
      const passer = pnr ? (pnr.roll && rng.chance(0.9) ? pnr.hd : null)
        : rng.chance(astP) ? rng.weighted(mates, x => Math.pow(x.w.ast + 2, 1.7)) : null;
      if (!pnr) pMake += passer ? OPEN_LOOK + (passer.pass - PASS0) * 0.0006 : -OPEN_LOOK * astP / (1 - astP);
      if (kind === 'rim' || kind === 'post') pMake += (mates.reduce((t, x) => t + x.three, 0) / 4 - SPACE0) * SPACING;
      if (pnr) pMake += D.scheme === 'drop' ? (pnr.roll ? -0.02 : 0.025) : D.scheme === 'aggressive' ? (pnr.roll ? 0.03 : -0.015) : 0;
      if (dbl) pMake -= 0.04; else if (D.adj === 'double' && kind === '3') pMake += 0.008; // help leaves shooters open
      if (O.adj === 'small' && kind === '3') pMake += 0.004;
      pMake = clamp(pMake + ha + (fast ? (kind === 'rim' ? FAST_RIM : FAST_OTHER) : 0) + (oi === 0 ? talEdge + b2bEdge + chemEdge + fitEdge : -talEdge - b2bEdge - chemEdge - fitEdge) - clamp((O.score - D.score) * SCORE_EFFECT, -0.05, 0.05) + clutchAdj + siqAdj + (LT.off || 0) + (kind === '3' ? (LT.threeLine || 0) : 0), 0.12, 0.85); // league rules
      const fouled = rng.chance(foulP);
      if (fouled) {
        const f = kind === 'rim' && rng.chance(0.5) ? agg(D).bestIntD : matchup;
        f.fouls++; f.s.pf++; D.teamFouls++;
        if (f.fouls >= 6) f.out = 'foul';
      }
      let made = rng.chance(fouled ? pMake * 0.55 : pMake);
      if (!made && !fouled && kind === 'rim' && rng.chance(0.012)) { made = true; D.viol.goaltend++; } // goaltending: basket counts
      if (fouled && !made) return ftEnd(oi, shooter, pts);
      shooter.s.fga++; if (pts === 3) shooter.s.tpa++;
      if (made) {
        shooter.s.fgm++; if (pts === 3) shooter.s.tpm++;
        shooter.s.pts += pts; scoreUpdate(oi, pts);
        if (passer) { passer.s.ast++; if (log && pnr && pnr.roll && endTag()) tag = { si: oi, pid: shooter.id, k: 'pnr', txt: `${passer.p.name}–${shooter.p.name} 픽앤롤` }; }
        if (log && fast) tag = { si: oi, pid: shooter.id, k: 'fast', txt: `${shooter.p.name} 속공 ${pts === 3 ? '3점' : '득점'}` };
        if (fouled) return ftEnd(oi, shooter, 1);
        return 1 - oi;
      }
      // miss: block?
      if ((kind === 'rim' || kind === 'post') && rng.chance(clamp(0.24 * Math.pow(rimProt / 70, 2.5), 0.06, 0.42))) { const b = rng.weighted(D.onFloor, d => Math.pow(d.w.blk + 0.2, 1.8)); b.s.blk++; }
      else if (kind === 'mid' && rng.chance(0.07)) { const b = rng.weighted(D.onFloor, d => Math.pow(d.w.blk + 0.2, 1.4)); b.s.blk++; }
      const next = rebound(oi, kind);
      if (next === oi) {
        // putback/second chance: short possession continues with same offense
        return oi;
      }
      return next;
    }

    // ---- Game loop as steps: tick() plays one possession, or closes a period when the clock is out.
    let tag = null; // v0.51 broadcast tag set inside a possession (no RNG)
    const endTag = () => period >= 4 && clock <= 120 && Math.abs(H.score - A.score) <= 5; // team rebounds are shown only in the clutch
    let fastNext = false; // v0.50: the next possession is a fast break (set by a steal)
    let injuryEvents = [], secondChance = false, done = false, force600 = false, finished = null;
    const elapsedNow = () => (period <= 4 ? (period - 1) * Q_SEC + (Q_SEC - clock) : 4 * Q_SEC + (period - 5) * OT_SEC + (OT_SEC - clock));
    // broadcast log (no RNG used): score flow + key plays, only when asked for
    const flow = log ? [[0, 0, 0]] : null; let runSi = -1, runPts = 0, lastLead = 0;
    const SNAP = ['pts', 'tpm', 'fgm', 'ftm', 'blk', 'stl', 'ast'];
    function snap() { const m = new Map(); for (const S of sides) for (const x of S.onFloor) m.set(x, SNAP.map(k => x.s[k])); return m; }
    function logPlays(before, hs0, as0) {
      const t = Math.round(elapsedNow()), clutch = period >= 4 && clock <= 120 && Math.abs(H.score - A.score) <= 5;
      for (const [x, v] of before) {
        const si = H.players.includes(x) ? 0 : 1, d = SNAP.map((k, i) => x.s[k] - v[i]);
        if (d[1] > 0) log.push({ t, si, pid: x.id, k: clutch ? 'clutch3' : '3', txt: `${x.p.name} 3점슛`, hs: H.score, as: A.score });
        else if (d[2] > 0 && d[3] > 0) log.push({ t, si, pid: x.id, k: 'and1', txt: `${x.p.name} 앤드원`, hs: H.score, as: A.score });
        else if (d[2] > 0 && clutch) log.push({ t, si, pid: x.id, k: 'clutch', txt: `${x.p.name} 결정적 득점`, hs: H.score, as: A.score });
        if (d[4] > 0 && (clutch || x.s.blk >= 3)) log.push({ t, si, pid: x.id, k: 'blk', txt: `${x.p.name} 블록${x.s.blk >= 3 ? ` (${x.s.blk}개째)` : ''}`, hs: H.score, as: A.score });
        if (d[5] > 0 && clutch) log.push({ t, si, pid: x.id, k: 'stl', txt: `${x.p.name} 스틸`, hs: H.score, as: A.score });
        const M = d[0] > 0 ? [20, 30, 40, 50].find(m => v[0] < m && x.s.pts >= m) : 0;
        if (M) log.push({ t, si, pid: x.id, k: 'mile', txt: `${x.p.name} ${M}득점 돌파`, hs: H.score, as: A.score });
      }
      const dh = H.score - hs0, da = A.score - as0;
      if (dh || da) {
        flow.push([t, H.score, A.score]);
        const si = dh > da ? 0 : 1, pts = Math.abs(dh - da);
        if (si === runSi) runPts += pts; else { if (runPts >= 10) log.push({ t, si: runSi, k: 'runEnd', txt: `${runPts}-0 런 종료`, hs: H.score, as: A.score }); runSi = si; runPts = pts; }
        if (runPts >= 8 && runPts - pts < 8) log.push({ t, si, k: 'run', txt: `${sides[si].tid} ${runPts}-0 런`, hs: H.score, as: A.score });
        const lead = Math.sign(H.score - A.score);
        if (lead && lastLead && lead !== lastLead) log.push({ t, si: lead > 0 ? 0 : 1, k: 'lead', txt: '역전', hs: H.score, as: A.score });
        if (lead) lastLead = lead;
      }
    }
    function tick() {
      if (done) return false;
      if (clock > 0 && !force600) {
        const before = log ? snap() : null, hs0 = H.score, as0 = A.score, inj0 = injuryEvents.length;
        if (rng.chance(0.65)) { subs(H); subs(A); }
        const prevO = offense; const wasSecond = secondChance;
        offense = possession(offense, wasSecond);
        secondChance = offense === prevO;
        possessions++;
        // Injury hazard for players on the floor
        for (const S of sides) for (const x of S.onFloor) {
          if (!x.out && rng.chance(G.Injury.hazardFrom(x.hz, x.p, x.energy))) { x.out = 'inj'; injuryEvents.push(x); }
        }
        for (const S of sides) if (S.onFloor.some(x => x.out)) subs(S, true);
        if (possessions > 600) force600 = true;
        if (log) { if (tag) { log.push({ t: Math.round(elapsedNow()), ...tag, hs: H.score, as: A.score }); tag = null; } logPlays(before, hs0, as0); for (const x of injuryEvents.slice(inj0)) log.push({ t: Math.round(elapsedNow()), si: H.players.includes(x) ? 0 : 1, pid: x.id, k: 'inj', txt: `${x.p.name} 부상으로 벤치행`, hs: H.score, as: A.score }); }
        return true;
      }
      force600 = false;
      for (let si = 0; si < 2; si++) { sides[si].qScores.push(sides[si].score - qStart[si]); qStart[si] = sides[si].score; sides[si].teamFouls = 0; }
      if (log) log.push({ t: Math.round(elapsedNow()), k: 'period', txt: period <= 4 ? `${period}쿼터 종료` : `연장 ${period - 4}차 종료`, hs: H.score, as: A.score });
      if (period >= 4 && H.score !== A.score) { done = true; return false; }
      period++;
      clock = period > 4 ? OT_SEC : Q_SEC;
      for (const S of sides) for (const x of S.players) x.energy = Math.min(1, x.energy + (period === 3 ? 0.25 : 0.08));
      offense = period % 2 === 0 ? 1 : 0;
      if (period > 9) { // extremely rare: force decision
        const si = rng.chance(0.5) ? 0 : 1; sides[si].score += 1; sides[si].onFloor[0].s.pts += 1; sides[si].onFloor[0].s.ftm++; sides[si].onFloor[0].s.fta++; sides[si].qScores[sides[si].qScores.length - 1] += 1; done = true; return false;
      }
      subs(H, true); subs(A, true);
      return true;
    }
    // Timeout (live games only): rest for the five on the floor, and optionally a new plan for the rest of the game.
    const LIVE_PLANS = { none: '기본 전술', double: '스타 더블팀', pressure: '압박 수비', small: '스몰 라인업', slow: '템포 늦추기', hack: '핵어(약한 자유투 파울)' };
    function timeout(si, plan) {
      const S = sides[si]; if (done) return { ok: false, error: '경기가 끝났습니다.' };
      if (S.timeouts <= 0) return { ok: false, error: '남은 작전 타임이 없습니다.' };
      if (plan && !LIVE_PLANS[plan]) return { ok: false, error: '알 수 없는 전술입니다.' };
      S.timeouts--;
      for (const x of S.onFloor) x.energy = Math.min(1, x.energy + 0.12);
      for (const x of sides[1 - si].onFloor) x.energy = Math.min(1, x.energy + 0.06); // both benches breathe
      if (plan) {
        S.adj = plan === 'none' ? null : plan; S.scheme = S._baseScheme; S.threeBias = S._baseThree;
        if (S.adj === 'pressure') S.scheme = 'aggressive';
        if (S.adj === 'small') S.threeBias = Math.min(1, (S.threeBias || 0.5) + 0.25);
        paceSec = PACE_BASE * (1.06 - 0.12 * ((H.pace + A.pace) / 2)) / (LT.pace || 1) * (H.adj === 'slow' || A.adj === 'slow' ? 1.08 : 1);
      }
      if (runSi !== si) runPts = 0; // the run is stopped as a story either way
      if (log) log.push({ t: Math.round(elapsedNow()), si, k: 'to', txt: `작전 타임${plan ? ` — ${LIVE_PLANS[plan]}` : ''}`, hs: H.score, as: A.score });
      return { ok: true, left: S.timeouts };
    }
    // Live lineup control (v0.36): lock = keep on the floor, rest = keep on the bench. Applied at once (we are between possessions).
    function setRole(si, pid, role) {
      const S = sides[si], x = S.players.find(y => y.id === pid);
      if (!x) return { ok: false, error: '출전 명단에 없는 선수입니다.' };
      if (done) return { ok: false, error: '경기가 끝났습니다.' };
      if (role === 'lock' && x.out) return { ok: false, error: x.out === 'inj' ? '부상으로 뛸 수 없습니다.' : '5반칙 퇴장입니다.' };
      const c = S.ctl || (S.ctl = { lock: new Set(), rest: new Set() });
      c.lock.delete(pid); c.rest.delete(pid);
      if (role === 'lock') { if (c.lock.size >= 5) return { ok: false, error: '코트 고정은 5명까지입니다.' }; c.lock.add(pid); }
      if (role === 'rest') { if (S.players.filter(y => !y.out && !c.rest.has(y.id)).length <= 5) return { ok: false, error: '뛸 수 있는 선수가 5명보다 적어집니다.' }; c.rest.add(pid); }
      if (role === 'lock' || role === 'rest') { S.lastSubT = null; subs(S, true); }
      if (log && role !== 'auto') log.push({ t: Math.round(elapsedNow()), si, pid, k: 'sub', txt: `${x.p.name} ${role === 'lock' ? '투입·코트 고정' : '벤치 휴식 지시'}`, hs: H.score, as: A.score });
      return { ok: true, onFloor: S.onFloor.map(y => y.id) };
    }
    function roster(si) {
      const S = sides[si], c = S.ctl, lim = period <= 1 ? 2 : period === 2 ? 3 : period === 3 ? 4 : 5;
      return S.players.map(x => ({ pid: x.id, name: x.p.name, pos: x.p.pos, on: x.onFloor, out: x.out || null, min: Math.round(x.s.min / 6) / 10, pts: x.s.pts, reb: x.s.orb + x.s.drb, ast: x.s.ast, pf: x.s.pf, energy: Math.round(x.energy * 100),
        trouble: !x.out && x.s.pf >= lim, role: c && c.lock.has(x.id) ? 'lock' : c && c.rest.has(x.id) ? 'rest' : 'auto' }));
    }
    function result() {
      if (finished) return finished;
      // Apply injuries after the game (minutes already recorded)
      for (const x of injuryEvents) G.Injury.injure(world, x.p, rng, { gid: opts.gid });
      const box = sides.map(S => S.players.filter(x => x.s.min > 0 || x.s.gs).map(x => ({ pid: x.id, name: x.p.name, ...x.s, min: Math.round(x.s.min / 6) / 10 })));
      finished = {
        home: homeTid, away: awayTid, hs: H.score, as: A.score, ot: Math.max(0, period - 4), poss: possessions, viol: [H.viol, A.viol], adj: [H.adj, A.adj],
        quarters: [H.qScores, A.qScores], box,
      };
      if (log) { finished.flow = flow; finished.plays = log.slice(-90); }
      return finished;
    }
    function state() {
      return { period, clock: Math.max(0, clock), hs: H.score, as: A.score, done, timeouts: [H.timeouts, A.timeouts], adj: [H.adj, A.adj], fouls: [H.teamFouls, A.teamFouls],
        onFloor: sides.map(S => S.onFloor.map(x => ({ pid: x.id, name: x.p.name, pts: x.s.pts, reb: x.s.orb + x.s.drb, ast: x.s.ast, pf: x.s.pf, energy: Math.round(x.energy * 100) }))),
        flow: flow ? flow.slice() : null, plays: log ? log.slice() : null };
    }
    return { tick, timeout, result, state, setRole, roster, PLANS: LIVE_PLANS, isDone: () => done };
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

  // v0.73 what the engine would see if this club's roster were `ids` (a trade preview): the coach's rotation, its
  // minutes-weighted OVR (strOf), its lineup fit (fitOf), and the share of last season's team minutes that would still be
  // here. Read-only: the roster list and any rust the emergency-depth rule sets are put back.
  function rosterView(world, tid, ids) {
    const keep = world.teamRoster[tid], rust = {};
    for (const id of new Set([...(keep || []), ...ids])) { const p = world.players[id]; if (p) rust[id] = p.rust; }
    world.teamRoster[tid] = ids.slice();
    try {
      const S = buildRotation(world, tid, {});
      let n = 0, d = 0; for (const x of S.players) { if (!x.target) continue; n += x.target * P.ovrOf(x.p.attrs); d += x.target; }
      // continuity as continuity() counts it: last season's minutes for this club by players who would be here now
      const prev = world.season - 1, set = new Set(ids); let tot = 0, kept = 0;
      for (const p of Object.values(world.players)) for (const r of p.stats || []) if (r.season === prev && !r.playoffs && r.min > 0 && r.tid === tid) { tot += r.min; if (set.has(p.id) && p.status !== 'retired') kept += r.min; }
      return { str: d ? n / d : 70, fit: fitOf(S), cont: tot ? kept / tot : 0 };
    } finally { world.teamRoster[tid] = keep; for (const id of Object.keys(rust)) { const p = world.players[id]; if (p) { if (rust[id] === undefined) delete p.rust; else p.rust = rust[id]; } } }
  }
  // OVR-equivalents of the other two edges, from their game constants (a fit point and a whole team's continuity)
  const EQ = { fit: FIT_EDGE / STRENGTH_EDGE, chem: CHEM_EDGE / STRENGTH_EDGE };
  G.Match = { rosterView, EQ, fitOf, simGame, createGame, buildRotation, checkGame, continuity };
})(globalThis.NBAGM = globalThis.NBAGM || {});
