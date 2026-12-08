// Season engine: calendar, 82-game schedule (NBA formula), daily sim, stats aggregation, standings, play-in, playoffs.
(function (G) {
  'use strict';
  const { clamp, ledger, news, nextId } = G.util;

  const REG_DAYS = 174; // v0.50: 2025-26 regular season Oct 21 – Apr 12
  const B2B_ACCEPT = 0.01; // v0.50: back-to-back acceptance → ~14.5 per team (real 2023-25: 13.4~15.0, BBR schedules)
  function setupCalendar(world) {
    const lo = world.league && world.league.lockout && world.league.lockout.season === world.season ? world.league.lockout : null;
    const games = lo ? lo.games : 82, f = games / 82;
    world.calendar = { regDays: REG_DAYS, games, lockout: !!lo, tradeDeadline: Math.round(((world.league && world.league.deadlineDay) || 106) * f), allStar: Math.round(118 * f), startDate: lo ? lo.startDate : `${world.season - 1}-10-21` };
    world.schedule = makeSchedule(world);
    world.games = {};
    world.playoffs = null;
  }
  function dateOf(world, day) {
    const d = new Date(Date.UTC(world.season - 1, 9, 21));
    d.setUTCDate(d.getUTCDate() + Math.max(0, day));
    return d.toISOString().slice(0, 10);
  }

  // NBA scheduling formula: 4×division(16) + conference non-division 6×4 + 4×3 (36) + other conference 15×2 (30) = 82.
  // Generic matchup builder for any league size / game count (lockout-shortened seasons, expansion).
  // Base counts (division 4, conference 3, other conference 2) are adjusted pair-by-pair until every team hits the
  // target exactly; odd series are oriented greedily so each team's home games stay balanced (±1).
  function genericPairs(world, target) {
    const rng = G.rngOf(world);
    const T = Object.values(world.teams), n = T.length, idx = {}; T.forEach((t, i) => idx[t.tid] = i);
    const tier = (a, b) => a.division === b.division ? 0 : a.conf === b.conf ? 1 : 2;
    for (let attempt = 0; attempt < 40; attempt++) {
      const c = Array.from({ length: n }, () => new Array(n).fill(0));
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const k = [4, 3, 2][tier(T[i], T[j])]; c[i][j] = c[j][i] = k; }
      const tot = i => c[i].reduce((a, b) => a + b, 0);
      const order = rng.shuffle(T.map((_, i) => i));
      let guard = 0;
      for (let changed = true; changed && guard++ < 400;) {
        changed = false;
        for (const i of order) {
          const d = target - tot(i); if (!d) continue;
          // partners with the same need; prefer conference opponents for additions, other-conference for removals
          const cands = order.filter(j => j !== i && Math.sign(target - tot(j)) === Math.sign(d) && (d > 0 ? c[i][j] < 5 : c[i][j] > (tier(T[i], T[j]) === 0 ? 2 : 1)));
          if (!cands.length) {
            // repair move: change i-j and i-k by the needed sign and compensate j-k the other way (keeps j,k totals)
            const sg = Math.sign(d), lo = (x, y) => tier(T[x], T[y]) === 0 ? 2 : 1, ok = (x, y, dd) => dd > 0 ? c[x][y] < 5 : c[x][y] > lo(x, y);
            let done = false;
            if (Math.abs(d) >= 2) for (const j of order) { if (done) break; if (j === i || !ok(i, j, sg)) continue; for (const k of order) { if (k === i || k === j || !ok(i, k, sg) || !ok(j, k, -sg)) continue; c[i][j] += sg; c[j][i] += sg; c[i][k] += sg; c[k][i] += sg; c[j][k] -= sg; c[k][j] -= sg; done = true; break; } }
            else { const m = order.find(x => x !== i && target - tot(x) === d); if (m !== undefined) for (const j of order) { if (done) break; if (j === i || j === m || !ok(i, j, sg)) continue; for (const k of order) { if (k === i || k === m || k === j || !ok(m, k, sg) || !ok(j, k, -sg)) continue; c[i][j] += sg; c[j][i] += sg; c[m][k] += sg; c[k][m] += sg; c[j][k] -= sg; c[k][j] -= sg; done = true; break; } } }
            if (done) changed = true;
            continue;
          }
          cands.sort((a, b) => (d > 0 ? tier(T[i], T[a]) - tier(T[i], T[b]) : tier(T[i], T[b]) - tier(T[i], T[a])) || rng.next() - 0.5);
          const j = cands[0]; c[i][j] += Math.sign(d); c[j][i] += Math.sign(d); changed = true;
        }
      }
      if (T.every((_, i) => tot(i) === target) || attempt === 39) {
        const pairs = [], home = new Array(n).fill(0), odd = [];
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const k = c[i][j], h = Math.floor(k / 2); for (let x = 0; x < h; x++) { pairs.push([T[i].tid, T[j].tid]); pairs.push([T[j].tid, T[i].tid]); } home[i] += h; home[j] += h; if (k % 2) odd.push([i, j]); }
        rng.shuffle(odd);
        const ori = odd.map(([i, j]) => { const hi = home[i] <= home[j] ? i : j; home[hi]++; return hi === i ? [i, j] : [j, i]; });
        for (let pass = 0, fl = true; fl && pass < 50; pass++) { fl = false; for (const o of ori) if (home[o[0]] - home[o[1]] >= 2) { home[o[0]]--; home[o[1]]++; o.reverse(); fl = true; } }
        for (const [hi, lo] of ori) pairs.push([T[hi].tid, T[lo].tid]);
        return { pairs, exact: T.every((_, i) => tot(i) === target) };
      }
    }
  }

  function makeSchedule(world) {
    const rng = G.rngOf(world);
    const teams = Object.values(world.teams);
    const target = world.calendar.games || 82;
    if (teams.length !== 30 || target !== 82) { const g = genericPairs(world, target); world.calendar.scheduleExact = g.exact; return spread(world, rng, g.pairs, Math.round(REG_DAYS * target / 82)); }
    const pairs = [];
    const add = (h, a, n) => { for (let i = 0; i < n; i++) pairs.push([h, a]); };
    const byDiv = {};
    for (const t of teams) (byDiv[t.division] = byDiv[t.division] || []).push(t.tid);
    const divs = Object.keys(byDiv);
    for (const d of divs) byDiv[d].sort();
    const shift = world.season % 5;
    for (let i = 0; i < teams.length; i++) for (let j = i + 1; j < teams.length; j++) {
      const A = teams[i], B = teams[j];
      if (A.division === B.division) { add(A.tid, B.tid, 2); add(B.tid, A.tid, 2); continue; }
      if (A.conf !== B.conf) { add(A.tid, B.tid, 1); add(B.tid, A.tid, 1); continue; }
      // same conference, different division: circulant assignment of 3-game opponents
      const [d1, d2] = [A.division, B.division].sort();
      const X = A.division === d1 ? A : B, Y = X === A ? B : A;
      const xi = byDiv[d1].indexOf(X.tid), yi = byDiv[d2].indexOf(Y.tid);
      const k = ((yi - xi - shift) % 5 + 5) % 5;
      if (k === 0) { add(X.tid, Y.tid, 2); add(Y.tid, X.tid, 1); }
      else if (k === 1) { add(X.tid, Y.tid, 1); add(Y.tid, X.tid, 2); }
      else { add(X.tid, Y.tid, 2); add(Y.tid, X.tid, 2); }
    }
    return spread(world, rng, pairs, REG_DAYS);
  }
  function spread(world, rng, pairs, regDays) {
    rng.shuffle(pairs);
    // Spread over the calendar: each team at most 1 game per day, limited back-to-backs.
    const last = {}, sched = [];
    let remaining = pairs, day = 0;
    const REG_DAYS = regDays;
    // v0.50: games per day follow what is left over the days left (All-Star break excluded), so the season runs to its
    // real length and teams get real rest: 2025-26 runs Oct 21 – Apr 12 (day 0..173); before this the greedy fill ended
    // ~day 161 and 60% of games had a team on a back-to-back (real 2023-25: 29.5%, BBR schedules).
    const lastDay = REG_DAYS - 1, asb = world.calendar.allStar;
    const daysLeft = d => Math.max(1, lastDay - d + 1 - (asb != null && d <= asb ? 5 : 0));
    const cnt = {}; // v0.29: teams behind on games are scheduled first, so records stay comparable (real spread is a few games)
    while (remaining.length && day < 400) {
      const used = new Set(); const rest = []; let n = 0;
      const perDay = Math.max(1, Math.round(remaining.length / daysLeft(day)) + (rng.chance(0.3) ? 1 : 0));
      remaining.sort((x, y) => ((cnt[x[0]] || 0) + (cnt[x[1]] || 0)) - ((cnt[y[0]] || 0) + (cnt[y[1]] || 0)));
      for (const g of remaining) {
        const [h, a] = g;
        const b2b = (last[h] === day - 1) || (last[a] === day - 1);
        if (n < perDay && !used.has(h) && !used.has(a) && (!b2b || rng.chance(B2B_ACCEPT) || day > REG_DAYS - 6)) {
          used.add(h); used.add(a); last[h] = day; last[a] = day; n++; cnt[h] = (cnt[h] || 0) + 1; cnt[a] = (cnt[a] || 0) + 1;
          sched.push({ gid: `G${world.season}-${sched.length + 1}`, day, home: h, away: a, played: false });
        } else rest.push(g);
      }
      remaining = rest; day++;
      if (day === world.calendar.allStar) day += 5; // All-Star break
    }
    world.calendar.regDays = day;
    return sched;
  }

  function emptyLine(season, tid, playoffs) { return { season, tid, playoffs: !!playoffs, gp: 0, gs: 0, min: 0, pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, orb: 0, drb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0, pm: 0 }; }
  function statLine(p, season, tid, playoffs) {
    let s = p.stats.find(x => x.season === season && x.tid === tid && !!x.playoffs === !!playoffs);
    if (!s) { s = emptyLine(season, tid, playoffs); p.stats.push(s); }
    return s;
  }

  function recordGame(world, g, sched, playoffs) {
    const res = { gid: sched.gid, day: world.day, home: g.home, away: g.away, hs: g.hs, as: g.as, ot: g.ot, playoffs: !!playoffs, quarters: g.quarters };
    // top performers kept; full box kept only for the user's team and playoff games (memory)
    res.top = g.box.map(b => { const x = b.slice().sort((a, c) => c.pts - a.pts)[0]; return x ? { pid: x.pid, name: x.name, pts: x.pts, reb: x.orb + x.drb, ast: x.ast } : null; });
    if (playoffs || g.home === world.userTid || g.away === world.userTid) res.box = g.box;
    if (g.flow) { // broadcast log for the user's games (v0.35); only the latest dozen keep it (save size)
      res.flow = g.flow; res.plays = g.plays; res.live = !!g.live;
      const ug = world.userGameLog = (world.userGameLog || []).concat(sched.gid);
      while (ug.length > 12) { const old = world.games[ug.shift()]; if (old) { delete old.flow; delete old.plays; } }
    }
    world.games[sched.gid] = res;
    sched.played = true; sched.hs = g.hs; sched.as = g.as;
    for (let i = 0; i < 2; i++) {
      const tid = i === 0 ? g.home : g.away;
      for (const x of g.box[i]) {
        const p = world.players[x.pid];
        const s = statLine(p, world.season, tid, playoffs);
        s.gp++; s.gs += x.gs; for (const k of ['min', 'pts', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'orb', 'drb', 'ast', 'stl', 'blk', 'tov', 'pf', 'pm']) s[k] += x[k];
        s.min = Math.round(s.min * 10) / 10;
      }
    }
    if (G.Records) { if (!g.gid) g.gid = sched.gid; G.Records.afterGame(world, g, playoffs); }
    if (G.TradeStory) G.TradeStory.afterGame(world, g, playoffs);
    // team season extras (v0.29): violations, possessions — feed the advanced stats page
    if (g.viol) {
      const ex = world.teamExtras = world.teamExtras || {};
      const key = `${world.season}${playoffs ? 'P' : ''}`;
      const bySeason = ex[key] = ex[key] || {};
      [g.home, g.away].forEach((tid, i) => { const e = bySeason[tid] = bySeason[tid] || { gp: 0, poss: 0, viol: {} }; e.gp++; e.poss += g.poss / 2; for (const [k, v] of Object.entries(g.viol[i])) e.viol[k] = (e.viol[k] || 0) + v; });
      for (const k of Object.keys(ex)) if (parseInt(k, 10) < world.season - 2) delete ex[k]; // keep three seasons
    }
    if (playoffs && g.adj) res.adj = g.adj;
    const errs = G.Match.checkGame(g);
    if (errs.length) { world.validation = world.validation || []; world.validation.push({ gid: sched.gid, errs }); }
    if (!playoffs) {
      const st = world.standingsCache || (world.standingsCache = {});
      const hw = g.hs > g.as;
      for (const [tid, won, opp] of [[g.home, hw, g.away], [g.away, !hw, g.home]]) {
        const s = st[tid] || (st[tid] = { w: 0, l: 0, pf: 0, pa: 0, home: [0, 0], road: [0, 0], conf: [0, 0], h2h: {}, streak: 0, last10: [] });
        if (won) s.w++; else s.l++;
        const isHome = tid === g.home;
        s.pf += isHome ? g.hs : g.as; s.pa += isHome ? g.as : g.hs;
        (isHome ? s.home : s.road)[won ? 0 : 1]++;
        if (world.teams[tid].conf === world.teams[opp].conf) s.conf[won ? 0 : 1]++;
        s.h2h[opp] = s.h2h[opp] || [0, 0]; s.h2h[opp][won ? 0 : 1]++;
        s.streak = won ? (s.streak > 0 ? s.streak + 1 : 1) : (s.streak < 0 ? s.streak - 1 : -1);
        s.last10.push(won ? 1 : 0); if (s.last10.length > 10) s.last10.shift();
      }
    }
    return res;
  }

  function standings(world, conf) {
    const st = world.standingsCache || {};
    const rng = new G.RNG('tb' + world.season);
    const tie = {}; for (const tid of Object.keys(world.teams)) tie[tid] = rng.next();
    const rows = Object.values(world.teams).filter(t => !conf || t.conf === conf).map(t => {
      const s = st[t.tid] || { w: 0, l: 0, pf: 0, pa: 0, h2h: {}, home: [0, 0], road: [0, 0], conf: [0, 0], streak: 0, last10: [] };
      return { tid: t.tid, ...s, pct: s.w + s.l ? s.w / (s.w + s.l) : 0, gp: s.w + s.l };
    });
    rows.sort((a, b) => b.pct - a.pct || h2h(b, a) || (b.conf[0] - a.conf[0]) || ((b.pf - b.pa) - (a.pf - a.pa)) || tie[b.tid] - tie[a.tid]);
    const lead = rows[0];
    rows.forEach(r => { r.gb = lead ? ((lead.w - r.w) + (r.l - lead.l)) / 2 : 0; });
    return rows;
    function h2h(a, b) { const x = a.h2h[b.tid]; return x ? x[0] - x[1] : 0; }
  }

  // ---- Daily simulation
  // v0.55 late-season rest: once a club's playoff seed is practically settled (neither neighbour is expected to close the
  // gap), the coach rests stars on some nights. Real 2023-25 (BBR): the three best records won .738 of
  // their first 72 games and .678 of their last 10; in the game the best team won more late (.81) with no rest at all.
  // AI clubs only (the user's coach plays the user's rotation); each of the top three sits a given night with chance 0.45 (design value; the real sample, 9 team-seasons, is ±5 pts).
  const REST_P = 0.45, REST_DAYS = 24;
  function restPlan(world, todays) {
    const regDays = (world.calendar && world.calendar.regDays) || 172;
    if (world.day < regDays - REST_DAYS) return null;
    const st = world.standingsCache || {};
    const left = {}; for (const s of world.schedule) if (!s.played) { left[s.home] = (left[s.home] || 0) + 1; left[s.away] = (left[s.away] || 0) + 1; }
    const playing = new Set(todays.flatMap(s => [s.home, s.away]));
    const out = {};
    for (const conf of [...new Set(Object.values(world.teams).map(t => t.conf))]) {
      const rows = Object.values(world.teams).filter(t => t.conf === conf).map(t => ({ tid: t.tid, w: (st[t.tid] || {}).w || 0, rem: left[t.tid] || 0 })).sort((a, b) => b.w - a.w);
      rows.forEach((r, i) => {
        if (i >= 6 || r.tid === world.userTid || !playing.has(r.tid)) return;
        const below = rows[i + 1], above = rows[i - 1];
        // practically settled: neither neighbour is expected to close the gap (they would need more than half the games left)
        const safeBelow = !below || below.w + below.rem * 0.5 < r.w;
        const safeAbove = !above || r.w + r.rem * 0.5 < above.w;
        if (!safeBelow || !safeAbove) return;
        const top = world.teamRoster[r.tid].map(id => world.players[id]).filter(p => !(p.injury && p.injury.days > 0)).sort((a, b) => G.Players.ovrOf(b.attrs) - G.Players.ovrOf(a.attrs)).slice(0, 3);
        const sit = top.filter(p => G.hash01('rest', p.id, world.season, world.day) < REST_P).map(p => p.id);
        if (sit.length) out[r.tid] = sit;
      });
    }
    return Object.keys(out).length ? out : null;
  }
  function simDay(world) {
    const day = world.day;
    const todays = world.schedule.filter(s => s.day === day && !s.played);
    const rest = todays.length ? restPlan(world, todays) : null;
    for (const s of todays) {
      const g = G.Match.simGame(world, s.home, s.away, { gid: s.gid, log: s.home === world.userTid || s.away === world.userTid, rest });
      recordGame(world, g, s, false);
    }
    G.Injury.dailyRecovery(world, 1);
    G.AI.dailyAI(world);
    G.Trade.tickNegotiations(world);
    return todays.length;
  }

  // ---- Live game (v0.35): the GM watches/coaches today's regular-season game possession by possession.
  // The game object lives outside the save (closures); it is recorded exactly like a simulated game when it ends.
  // v0.36: playoff series games too (play-in games are still simulated in one go)
  function liveSeries(world) {
    const po = world.playoffs; if (world.phase !== 'playoffs' || !po || !po.rounds.length) return null;
    const rIdx = po.rounds.length - 1, s = po.rounds[rIdx].find(x => !x.winner && (x.hi === world.userTid || x.lo === world.userTid));
    return s && s.liveDay !== world.day ? { s, rIdx } : null;
  }
  function todayUserGame(world) {
    if (world.phase === 'playoffs') { const u = liveSeries(world); if (!u) return null; const sp = seriesGame(world, u.s, u.rIdx); return Object.assign(sp.sched, { playoffs: true, series: u.s, rIdx: u.rIdx, spec: sp }); }
    if (world.phase !== 'regular') return null;
    return world.schedule.find(s => s.day === world.day && !s.played && (s.home === world.userTid || s.away === world.userTid)) || null;
  }
  function startLive(world) {
    const s = todayUserGame(world); if (!s) return { ok: false, error: '오늘은 우리 경기가 없습니다.' };
    let game; try { game = G.Match.createGame(world, s.home, s.away, { gid: s.gid, log: true, playoffs: !!s.playoffs, adj: s.playoffs ? s.series.adj : undefined }); } catch (e) { return { ok: false, error: '출전 가능한 선수가 5명보다 적습니다.' }; }
    return { ok: true, live: { gid: s.gid, sched: s, game, us: s.home === world.userTid ? 0 : 1, playoffs: !!s.playoffs } };
  }
  // The other bench in a live game (v0.36): stops our runs with a timeout and, at period breaks, changes plan when behind.
  // Used only in live games (simulated games have no in-game timeouts, which keeps them reproducible).
  function liveAiThink(world, L) {
    const g = L.game, st = g.state(), ai = 1 - L.us, us = L.us; if (st.done || !st.flow) return null;
    const f = st.flow; let run = 0;
    for (let i = f.length - 1; i > 0; i--) { const dh = f[i][1] - f[i - 1][1], da = f[i][2] - f[i - 1][2]; const our = us === 0 ? dh : da, their = us === 0 ? da : dh; if (their > 0) break; run += our; }
    const coach = world.coaches[world.teams[ai === 0 ? L.sched.home : L.sched.away].coachId] || { quality: 55 };
    const need = coach.quality >= 65 ? 8 : 10; // better coaches react sooner
    if (run >= need && st.timeouts[ai] > 2 && L.aiRunAt !== f.length) {
      L.aiRunAt = f.length; const r = g.timeout(ai, null);
      if (r.ok) return { kind: 'timeout', text: `상대 작전 타임 (우리 ${run}-0 런)` };
    }
    const margin = ai === 0 ? st.hs - st.as : st.as - st.hs;
    if (L.aiPer !== st.period && st.period >= 2 && st.clock >= (st.period <= 4 ? 700 : 290) && margin <= -6 && st.timeouts[ai] > 1) {
      L.aiPer = st.period;
      const ours = g.roster(us).filter(x => !x.out).sort((a, b) => b.pts - a.pts)[0], ourScore = us === 0 ? st.hs : st.as;
      let plan = null;
      if (ours && ours.pts >= 14 && ours.pts >= ourScore * 0.3 && st.adj[ai] !== 'double') plan = 'double';
      else if (st.period >= 4 && margin <= -10 && st.adj[ai] !== 'pressure') plan = 'pressure';
      else if (st.adj[ai] == null) plan = coach.quality >= 60 ? 'small' : 'pressure';
      if (plan) { const r = g.timeout(ai, plan); if (r.ok) return { kind: 'plan', plan, text: `상대 감독 전술 변경: ${g.PLANS[plan]}${plan === 'double' && ours ? ` (${ours.name} 견제)` : ''}` }; }
    }
    return null;
  }
  function finishLive(world, L) {
    if (L.sched.played) return world.games[L.gid];
    while (L.game.tick()) { }
    const g = L.game.result(); g.live = true;
    let res;
    if (L.playoffs) { const sp = L.sched.spec; L.sched.series.liveDay = world.day; applySeriesGame(world, L.sched.series, L.sched.rIdx, g, sp); sp.sched.played = true; L.sched.played = true; res = world.games[L.gid]; }
    else res = recordGame(world, g, L.sched, false);
    if (G.Bench) G.Bench.afterLive(world, L, g);
    world.decisions.push({ season: world.season, day: world.day, kind: 'live-game', text: `직접 지휘: ${world.teams[L.sched.home].abbr} ${g.hs}-${g.as} ${world.teams[L.sched.away].abbr}` });
    return res;
  }

  function regularSeasonOver(world) { return world.schedule.every(s => s.played); }

  // ---- Playoffs (play-in + 4 rounds, 2-2-1-1-1)
  function startPlayoffs(world) {
    world.phase = 'playin';
    const seeds = {};
    for (const conf of ['East', 'West']) seeds[conf] = standings(world, conf).map(r => r.tid);
    world.playoffs = { seeds, playin: {}, rounds: [], champion: null };
    news(world, `${G.util.seasonLabel(world.season)} 정규시즌 종료. 플레이인 토너먼트 시작.`, { tag: 'league', important: true });
    ledger(world, 'regular-season-final', { standings: standings(world).map(r => [r.tid, r.w, r.l]) });
  }

  function playSingle(world, home, away, tag) {
    const gid = `PI${world.season}-${tag}`;
    const sched = { gid, day: world.day, home, away, played: false };
    const g = G.Match.simGame(world, home, away, { gid, playoffs: true, log: home === world.userTid || away === world.userTid });
    recordGame(world, g, sched, true);
    return g.hs > g.as ? home : away;
  }

  function runPlayIn(world) {
    const po = world.playoffs;
    for (const conf of ['East', 'West']) {
      const s = po.seeds[conf];
      const w78 = playSingle(world, s[6], s[7], conf + '78');
      const l78 = w78 === s[6] ? s[7] : s[6];
      const w910 = playSingle(world, s[8], s[9], conf + '910');
      const w8 = playSingle(world, l78, w910, conf + '8');
      po.playin[conf] = { seed7: w78, seed8: w8 };
      news(world, `[플레이인 ${conf}] 7번 시드 ${world.teams[w78].abbr}, 8번 시드 ${world.teams[w8].abbr}`, { tag: 'playoffs' });
    }
    world.day += 3;
    po.rounds.push(makeRound(world, 0));
    world.phase = 'playoffs';
  }

  function makeRound(world, r) {
    const po = world.playoffs;
    const series = [];
    if (r === 0) {
      for (const conf of ['East', 'West']) {
        const s = po.seeds[conf].slice(0, 6).concat([po.playin[conf].seed7, po.playin[conf].seed8]);
        for (const [a, b] of [[0, 7], [3, 4], [2, 5], [1, 6]]) series.push(newSeries(s[a], s[b], a + 1, b + 1, conf));
      }
    } else {
      const prev = po.rounds[r - 1];
      for (let i = 0; i < prev.length; i += 2) {
        const x = prev[i], y = prev[i + 1];
        const wx = x.winner, wy = y.winner;
        const sx = wx === x.hi ? x.hiSeed : x.loSeed, sy = wy === y.hi ? y.hiSeed : y.loSeed;
        const conf = r === 3 ? 'Finals' : x.conf;
        let hi = wx, lo = wy, hs = sx, ls = sy;
        if (r === 3 || sy < sx) {
          // Finals or better seed: compare record
          const st = world.standingsCache;
          const better = (st[wy].w > st[wx].w) || (st[wy].w === st[wx].w && sy < sx);
          if (r === 3 ? better : sy < sx) { hi = wy; lo = wx; hs = sy; ls = sx; }
        }
        series.push(newSeries(hi, lo, hs, ls, conf));
      }
    }
    return series;
  }
  function newSeries(hi, lo, hiSeed, loSeed, conf) { return { hi, lo, hiSeed, loSeed, conf, w: [0, 0], games: [], winner: null }; }

  function simPlayoffDay(world) {
    const po = world.playoffs;
    const round = po.rounds[po.rounds.length - 1];
    const rIdx = po.rounds.length - 1;
    for (const s of round) {
      if (s.winner) continue;
      if (s.liveDay === world.day) continue; // the GM coached today's game live (already recorded)
      const sp = seriesGame(world, s, rIdx);
      const g = G.Match.simGame(world, sp.home, sp.away, { gid: sp.gid, playoffs: true, log: sp.home === world.userTid || sp.away === world.userTid, adj: s.adj });
      applySeriesGame(world, s, rIdx, g, sp);
    }
    return finishPlayoffDay(world, po, round, rIdx);
  }
  function seriesGame(world, s, rIdx) {
    const gn = s.w[0] + s.w[1];
    const hiHome = [0, 1, 4, 6].includes(gn);
    const home = hiHome ? s.hi : s.lo, away = hiHome ? s.lo : s.hi;
    const gid = `PO${world.season}-R${rIdx + 1}-${s.hi}-${s.lo}-${gn + 1}`;
    s.adj = s.adj || {};
    return { gn, home, away, gid, sched: { gid, day: world.day, home, away, played: false } };
  }
  function applySeriesGame(world, s, rIdx, g, sp) {
    const { gn, home, away, gid, sched } = sp;
    {
      recordGame(world, g, sched, true);
      const hw = g.hs > g.as; const winner = hw ? home : away;
      // series chess: the loser's coach changes the plan (the user's own plan is the user's call)
      const loser = winner === home ? away : home;
      for (const tid of [s.hi, s.lo]) if (tid !== world.userTid) { const k = aiAdjust(world, s, tid, tid === s.hi ? s.lo : s.hi, tid === loser); if (k !== s.adj[tid]) { s.adj[tid] = k; (s.adjLog = s.adjLog || []).push({ g: gn + 2, tid, key: k }); } }
      s.w[winner === s.hi ? 0 : 1]++; s.games.push(gid);
      if (s.w[0] === 4 || s.w[1] === 4) {
        s.winner = s.w[0] === 4 ? s.hi : s.lo;
        const lname = world.teams[s.winner === s.hi ? s.lo : s.hi].abbr;
        news(world, `${['1라운드', '컨퍼런스 준결승', '컨퍼런스 결승', 'NBA 파이널'][rIdx]}: ${world.teams[s.winner].name}, ${lname}를 ${Math.max(...s.w)}-${Math.min(...s.w)}로 꺾음`, { teams: [s.hi, s.lo], tag: 'playoffs', important: s.hi === world.userTid || s.lo === world.userTid || rIdx === 3 });
      }
    }
    return sched;
  }
  function finishPlayoffDay(world, po, round, rIdx) {
    G.Injury.dailyRecovery(world, 1);
    world.day++;
    if (round.every(s => s.winner)) {
      if (rIdx === 3) {
        po.champion = round[0].winner;
        const ch = world.teams[po.champion];
        news(world, `🏆 ${G.util.seasonLabel(world.season)} NBA 챔피언: ${ch.name}`, { teams: [po.champion], tag: 'playoffs', important: true });
        ledger(world, 'champion', { tid: po.champion });
        return 'done';
      }
      po.rounds.push(makeRound(world, rIdx + 1));
    }
    return 'continue';
  }

  // ---- playoff series adjustments (v0.29)
  const ADJUST = { double: '스타 더블팀', slow: '템포 늦추기', pressure: '압박 수비', small: '스몰 라인업', hack: '핵어(약한 자유투 파울)', tighten: '로테이션 축소' };
  function aiAdjust(world, s, tid, opp, lost) {
    const cur = s.adj[tid] || null;
    if (!lost) return cur; // winning plan stays
    const coach = world.coaches[world.teams[tid].coachId] || { quality: 55 };
    const ov = id => G.Scouting.obsOvr(world, tid, world.players[id]);
    const oppTop = world.teamRoster[opp].filter(id => !(world.players[id].injury && world.players[id].injury.days > 0)).map(id => ({ id, o: ov(id) })).sort((a, b) => b.o - a.o);
    const oppStarters = oppTop.slice(0, 5).map(x => world.players[x.id]);
    const cands = [];
    if (oppTop.length > 1 && oppTop[0].o - oppTop[1].o >= 5) cands.push(['double', 3]);
    if (oppStarters.some(p => p.attrs && p.attrs.ft < 55)) cands.push(['hack', 2]);
    if (G.Value.teamRating(world, tid) < G.Value.teamRating(world, opp)) cands.push(['slow', 2]);
    cands.push(['pressure', 1.5], ['tighten', 1.5], ['small', 1]);
    // better coaches pick the matchup-specific answer more often
    const sharp = (coach.quality || 55) / 100;
    const pick = G.hash01('adj', s.hi, s.lo, tid, s.w[0] + s.w[1], world.season);
    const sorted = cands.filter(c => c[0] !== cur).sort((a, b) => b[1] - a[1]);
    return pick < sharp ? sorted[0][0] : sorted[Math.min(sorted.length - 1, 1 + Math.floor(pick * (sorted.length - 1)))][0];
  }
  function userSeries(world) {
    const po = world.playoffs; if (!po || world.phase !== 'playoffs') return null;
    const round = po.rounds[po.rounds.length - 1];
    return round.find(s => !s.winner && (s.hi === world.userTid || s.lo === world.userTid)) || null;
  }
  function setAdjust(world, key) {
    const s = userSeries(world); if (!s) return { ok: false, error: '진행 중인 우리 시리즈가 없습니다.' };
    if (key && !ADJUST[key]) return { ok: false, error: '알 수 없는 조정입니다.' };
    s.adj = s.adj || {}; s.adj[world.userTid] = key || null;
    (s.adjLog = s.adjLog || []).push({ g: s.w[0] + s.w[1] + 1, tid: world.userTid, key: key || null });
    world.decisions.push({ season: world.season, day: world.day, kind: 'series-adjust', text: `플레이오프 ${s.w[0] + s.w[1] + 1}차전 전술: ${key ? ADJUST[key] : '기본'}` });
    return { ok: true };
  }

  // Team season totals (from player lines) for team stat pages and validation.
  function teamTotals(world, tid, season = world.season, playoffs = false) {
    const tot = { gp: 0, pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, orb: 0, drb: 0, ast: 0, stl: 0, blk: 0, tov: 0 };
    for (const id in world.players) for (const s of world.players[id].stats) if (s.season === season && s.tid === tid && !!s.playoffs === playoffs) for (const k in tot) if (k !== 'gp') tot[k] += s[k];
    const gp = Object.values(world.games).filter(g => !!g.playoffs === playoffs && (g.home === tid || g.away === tid) && g.gid.includes(String(season))).length;
    tot.gp = gp;
    return tot;
  }

  G.Season = { restPlan, liveAiThink, todayUserGame, startLive, finishLive, ADJUST, aiAdjust, userSeries, setAdjust, genericPairs, setupCalendar, makeSchedule, dateOf, simDay, recordGame, standings, startPlayoffs, runPlayIn, simPlayoffDay, regularSeasonOver, teamTotals, statLine, emptyLine };
})(globalThis.NBAGM = globalThis.NBAGM || {});
