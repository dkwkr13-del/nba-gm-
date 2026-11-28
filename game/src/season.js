// Season engine: calendar, 82-game schedule (NBA formula), daily sim, stats aggregation, standings, play-in, playoffs.
(function (G) {
  'use strict';
  const { clamp, ledger, news, nextId } = G.util;

  const REG_DAYS = 172;
  function setupCalendar(world) {
    world.calendar = { regDays: REG_DAYS, tradeDeadline: (world.league && world.league.deadlineDay) || 106, allStar: 118, startDate: `${world.season - 1}-10-21` };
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
  function makeSchedule(world) {
    const rng = G.rngOf(world);
    const teams = Object.values(world.teams);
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
    rng.shuffle(pairs);
    // Spread over the calendar: each team at most 1 game per day, limited back-to-backs.
    const last = {}, sched = [];
    let remaining = pairs, day = 0;
    const perDay = Math.ceil(pairs.length / (REG_DAYS - 12));
    while (remaining.length && day < 400) {
      const used = new Set(); const rest = []; let n = 0;
      for (const g of remaining) {
        const [h, a] = g;
        const b2b = (last[h] === day - 1) || (last[a] === day - 1);
        if (n < perDay && !used.has(h) && !used.has(a) && (!b2b || rng.chance(0.25) || day > REG_DAYS - 10)) {
          used.add(h); used.add(a); last[h] = day; last[a] = day; n++;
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
  function simDay(world) {
    const day = world.day;
    const todays = world.schedule.filter(s => s.day === day && !s.played);
    for (const s of todays) {
      const g = G.Match.simGame(world, s.home, s.away, { gid: s.gid });
      recordGame(world, g, s, false);
    }
    G.Injury.dailyRecovery(world, 1);
    G.AI.dailyAI(world);
    G.Trade.tickNegotiations(world);
    return todays.length;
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
    const g = G.Match.simGame(world, home, away, { gid, playoffs: true });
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
      const gn = s.w[0] + s.w[1];
      const hiHome = [0, 1, 4, 6].includes(gn);
      const home = hiHome ? s.hi : s.lo, away = hiHome ? s.lo : s.hi;
      const gid = `PO${world.season}-R${rIdx + 1}-${s.hi}-${s.lo}-${gn + 1}`;
      const sched = { gid, day: world.day, home, away, played: false };
      const g = G.Match.simGame(world, home, away, { gid, playoffs: true });
      recordGame(world, g, sched, true);
      const hw = g.hs > g.as; const winner = hw ? home : away;
      s.w[winner === s.hi ? 0 : 1]++; s.games.push(gid);
      if (s.w[0] === 4 || s.w[1] === 4) {
        s.winner = s.w[0] === 4 ? s.hi : s.lo;
        const lname = world.teams[s.winner === s.hi ? s.lo : s.hi].abbr;
        news(world, `${['1라운드', '컨퍼런스 준결승', '컨퍼런스 결승', 'NBA 파이널'][rIdx]}: ${world.teams[s.winner].name}, ${lname}를 ${Math.max(...s.w)}-${Math.min(...s.w)}로 꺾음`, { teams: [s.hi, s.lo], tag: 'playoffs', important: s.hi === world.userTid || s.lo === world.userTid || rIdx === 3 });
      }
    }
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

  // Team season totals (from player lines) for team stat pages and validation.
  function teamTotals(world, tid, season = world.season, playoffs = false) {
    const tot = { gp: 0, pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, orb: 0, drb: 0, ast: 0, stl: 0, blk: 0, tov: 0 };
    for (const id in world.players) for (const s of world.players[id].stats) if (s.season === season && s.tid === tid && !!s.playoffs === playoffs) for (const k in tot) if (k !== 'gp') tot[k] += s[k];
    const gp = Object.values(world.games).filter(g => !!g.playoffs === playoffs && (g.home === tid || g.away === tid) && g.gid.includes(String(season))).length;
    tot.gp = gp;
    return tot;
  }

  G.Season = { setupCalendar, makeSchedule, dateOf, simDay, recordGame, standings, startPlayoffs, runPlayIn, simPlayoffDay, regularSeasonOver, teamTotals, statLine, emptyLine };
})(globalThis.NBAGM = globalThis.NBAGM || {});
