// Pre-game careers (v0.41). Real mode: real season totals, awards, vote finishes, All-Star selections, titles and
// Finals MVPs through 2025-26, plus playoff lines (tools/build-careers.py → G.REAL_CAREERS). Fictional mode: the league gets an invented
// past — season lines generated from each player's ratings and an age curve, then past award votes, All-Star teams
// and champions decided from those lines. Everything is hash-seeded (no draw from the world RNG), so the simulation
// itself is unchanged; the history lands in the normal p.stats / p.awards / p.allStars / p.rings fields.
(function (G) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const H = (...k) => G.hash01('career', ...k), HN = (...k) => G.hashNormal('career', ...k);
  const KEYS = ['gp', 'gs', 'min', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'orb', 'drb', 'ast', 'stl', 'blk', 'tov', 'pf', 'pts'];
  const line = (season, tid, v, po) => { const s = { season, tid, playoffs: !!po }; KEYS.forEach((k, i) => { s[k] = v[i]; }); s.pm = 0; return s; };

  // ---------------- real mode
  function seedReal(world) {
    const R = G.REAL_CAREERS; if (!R) return 0;
    let n = 0;
    for (const id in world.players) {
      const byId = R.byId || (R.byId = Object.fromEntries(Object.values(R.players).map(x => [x.id, x])));
      const p = world.players[id], c = (p.bbr && byId[p.bbr]) || R.players[G.Players.normName(p.name)];
      if (!c || p.preCareer) continue;
      for (const r of c.rows) if (r[0] < world.season) p.stats.push(line(r[0], world.teams[r[1]] ? r[1] : null, r.slice(2)));
      for (const r of (c.po || [])) if (r[0] < world.season) p.stats.push(line(r[0], world.teams[r[1]] ? r[1] : null, r.slice(2), true));
      for (const [season, award] of c.aw) if (season < world.season) p.awards.push({ season, award });
      for (const season of c.as) if (season < world.season) { (p.allStars = p.allStars || []).push(season); p.awards.push({ season, award: '올스타' }); }
      if (c.rings.length) p.rings = (p.rings || []).concat(c.rings.filter(y => y < world.season));
      p.preVotes = c.v.filter(v => v[0] < world.season);
      p.awards.sort((a, b) => a.season - b.season);
      p.preCareer = 'real'; n++;
    }
    // generated filler players (not real people) get invented stat lines so their years of service add up; no awards
    let filler = 0;
    for (const id in world.players) {
      const p = world.players[id];
      if (p.preCareer || p.statBasis || !p.attrs || !(p.yos > 0) || !(p.tid || p.status === 'fa')) continue;
      if (fillLines(world, p).length) { p.preCareer = 'generated'; filler++; }
    }
    world.preHistory = { kind: 'real', through: R.through, source: R.source, filler };
    return n;
  }

  // ---------------- fictional mode
  // Mean OVR change by age measured in this engine (tools/agecheck.js, v0.39): used to walk ratings back in time.
  const DEV = { 19: 4.1, 20: 3.6, 21: 2.9, 22: 1.9, 23: 1.1, 24: 0.5, 25: 0.5, 26: 0.2, 27: 0, 28: -0.2, 29: -0.6, 30: -1.1, 31: -1.7, 32: -2.1, 33: -2.4, 34: -3.2, 35: -4, 36: -4.7, 37: -5, 38: -5.5 };
  function seasonFor(world, p, ovrNow, season, age, rookie) {
    // ratings that season: undo the average development between then and now, plus a little personal noise
    let o = ovrNow; for (let a = age; a < p.age; a++) o -= (DEV[a] != null ? DEV[a] : a < 19 ? 4 : -5);
    o = Math.round(o + HN('o', p.id, season) * 1.6);
    const t = p.tend || {}, A = p.attrs || {};
    // calibrated on a simulated fictional season (v0.41): minutes and games by OVR, points per 36 ≈ 0.8 × usage
    const mpg = clamp((o < 72 ? 9.6 + (o - 60) * 1.45 : 27 + (o - 72) * 0.55) + HN('m', p.id, season) * 2.5, 3, 36);
    const gp = Math.round(clamp(45 + (o - 56) * 1.3 - Math.abs(HN('g', p.id, season)) * 8 - (rookie ? 5 : 0), 15, 80));
    const f = clamp(1 + (o - ovrNow) * 0.02, 0.5, 1.08), m36 = mpg / 36;
    // soft ceiling on scoring rate so the invented past stays near real all-time marks (best career ppg ~27-30)
    const usg = t.usg || 18, raw36 = Math.max(4, usg * 0.8 + 0.5) * f, pts36 = raw36 > 24 ? 24 + (raw36 - 24) * 0.45 : raw36;
    const three = t.three != null ? t.three : 0.35, ftr = t.ftr != null ? t.ftr : 0.25;
    const fga36 = pts36 / 1.12, tpa36 = fga36 * three, fta36 = fga36 * ftr;
    const tpPct = clamp(0.22 + (A.three || 50) * 0.0019, 0.2, 0.43), ftPct = clamp(0.5 + (A.ft || 60) * 0.0038, 0.5, 0.92);
    const ftm36 = fta36 * ftPct, tpm36 = tpa36 * tpPct, fg2m36 = Math.max(0, (pts36 - ftm36 - 3 * tpm36) / 2), fg2a36 = fg2m36 / clamp(0.47 + (o - 70) * 0.003, 0.4, 0.62);
    const orb36 = (t.orb || 4) * 0.36 * f, drb36 = (t.drb || 14) * 0.4 * f, ast36 = (t.ast || 14) * 0.3 * f, stl36 = (t.stl || 1.5) * 0.6, blk36 = (t.blk || 1.5) * 0.5;
    const tot = x => Math.round(x * m36 * gp);
    const fgm = tot(fg2m36 + tpm36), fga = tot(fg2a36 + tpa36), tpm = tot(tpm36), tpa = tot(tpa36), ftm = tot(ftm36), fta = tot(fta36);
    const v = [gp, mpg >= 26 ? gp : Math.round(gp * clamp((mpg - 14) / 14, 0, 0.5)), Math.round(mpg * gp), fgm, fga, tpm, tpa, ftm, fta, tot(orb36), tot(drb36), tot(ast36), tot(stl36), tot(blk36), tot(ast36 * 0.33 + pts36 * 0.06 + 0.6), tot(2.4), 2 * fgm + tpm + ftm];
    return { v, ovr: o };
  }
  // invented season lines for one player (pushed into p.stats); returns [{p, tid, v, ovr, rookie, season}]
  function fillLines(world, p) {
    const S = world.season, tids = Object.keys(world.teams), out = [];
    const now = G.Scouting.trueOvr(p);
    const yrs = clamp(p.yos != null ? p.yos : Math.max(0, p.age - 21 - Math.floor(H('y', p.id) * 2)), 0, Math.max(0, p.age - 19));
    const stay = 1 + Math.floor(H('stay', p.id) * Math.min(Math.max(1, yrs), 6));
    let club = null;
    for (let k = yrs; k >= 1; k--) {
      const season = S - k, age = p.age - k;
      if (age < 19) continue;
      const tid = k <= stay && p.tid ? p.tid : (club && H('mv', p.id, season) > 0.28 ? club : (club = tids[Math.floor(H('t', p.id, season) * tids.length)]));
      const r = seasonFor(world, p, now, season, age, k === yrs);
      if (r.ovr < 52 || r.v[0] < 10) continue;
      p.stats.push(line(season, tid, r.v));
      out.push({ p, tid, v: r.v, ovr: r.ovr, rookie: k === yrs, season });
    }
    return out;
  }
  function seedFictional(world) {
    const S = world.season, tids = Object.keys(world.teams);
    const pool = Object.values(world.players).filter(p => p.attrs && (p.tid || p.status === 'fa') && p.age >= 20);
    const past = {}; // season -> [{p, tid, v, ovr, rookie}]
    for (const p of pool) {
      for (const r of fillLines(world, p)) (past[r.season] = past[r.season] || []).push(r);
      p.preCareer = 'fictional';
    }
    // past seasons: votes, All-Stars and champions from the generated lines
    const pg = x => { const g = Math.max(1, x.v[0]); return { pts: x.v[16] / g, reb: (x.v[9] + x.v[10]) / g, ast: x.v[11] / g, stl: x.v[12] / g, blk: x.v[13] / g, tov: x.v[14] / g, gp: x.v[0], mpg: x.v[2] / g }; };
    const imp = x => { const q = pg(x); return (q.pts + 1.2 * q.reb + 1.5 * q.ast + 2 * q.stl + 2 * q.blk - 1.5 * q.tov) * Math.min(1, q.gp / 60) + x.ovr * 0.08; };
    const def = x => { const q = pg(x); return q.stl * 2 + q.blk * 2.2 + q.reb * 0.25 + ((x.p.attrs.perim || 50) + (x.p.attrs.intd || 50)) / 40; };
    const give = (x, season, award) => x.p.awards.push({ season, award });
    const legacy = [];
    for (const season of Object.keys(past).map(Number).sort((a, b) => a - b)) {
      const L = past[season].filter(x => x.v[0] >= 40);
      // media slant (±4% of the case) and voter fatigue for repeat MVP / DPOY winners, as in the live voting
      const streak = (pp, award) => { let n = 0; for (let y = season - 1; y >= season - 3; y--) { if (pp.awards.some(a => a.season === y && a.award === award)) n++; else break; } return n; };
      const FAT = { mvp: 'MVP', dpoy: '올해의 수비수' };
      const rank = (arr, f, tag) => arr.map(x => { const v = f(x); return { x, s: v * (1 + HN('v', tag, season, x.p.id) * 0.06) - (FAT[tag] ? streak(x.p, FAT[tag]) * Math.abs(v) * 0.13 : 0) }; }).sort((a, b) => b.s - a.s).map(r => r.x);
      const vote = (key, award, arr) => { arr.slice(0, 5).forEach((x, i) => { (x.p.preVotes = x.p.preVotes || []).push([season, key, i + 1]); if (!i) give(x, season, award); }); };
      const byImp = rank(L, imp, 'mvp');
      vote('MVP', 'MVP', byImp);
      ['All-NBA 1st', 'All-NBA 2nd', 'All-NBA 3rd'].forEach((a, i) => byImp.slice(i * 5, i * 5 + 5).forEach(x => give(x, season, a)));
      const byDef = rank(L, def, 'dpoy'); vote('DPOY', '올해의 수비수', byDef);
      ['All-Defensive 1st', 'All-Defensive 2nd'].forEach((a, i) => byDef.slice(i * 5, i * 5 + 5).forEach(x => give(x, season, a)));
      const rook = rank(past[season].filter(x => x.rookie && x.v[0] >= 25), imp, 'roy'); vote('ROY', '올해의 신인', rook);
      const bench = rank(L.filter(x => x.v[1] < x.v[0] * 0.5), imp, '6moy'); vote('6MOY', '식스맨', bench);
      for (const x of byImp.slice(0, 24)) { (x.p.allStars = x.p.allStars || []).push(season); give(x, season, '올스타'); }
      // champion: the club whose players that season add up to the most, with some luck; the same order sets how far
      // the top 16 went in the playoffs (champion and runner-up 4 rounds, then 3 / 2 / 1), and each player gets a playoff line
      const power = {}; for (const x of past[season]) power[x.tid] = (power[x.tid] || 0) + Math.max(0, x.ovr - 60) ** 1.6;
      const order = Object.keys(power).sort((a, b) => (power[b] * (1 + HN('ch', season, b) * 0.12)) - (power[a] * (1 + HN('ch', season, a) * 0.12)));
      const champ = order[0];
      order.slice(0, 16).forEach((tid, i) => {
        const rounds = i < 2 ? 4 : i < 4 ? 3 : i < 8 ? 2 : 1;
        let games = 0; for (let k = 0; k < rounds; k++) games += 4 + Math.floor(H('pog', season, tid, k) * 4);
        for (const x of past[season]) if (x.tid === tid && x.v[0] >= 20) {
          const g = Math.max(1, x.v[0]), mpg = x.v[2] / g, star = mpg >= 28 ? 1.08 : mpg < 14 ? 0.7 : 1, play = mpg < 8 ? Math.round(games * 0.5) : games;
          const v = x.v.map((t, j) => j === 0 ? play : j === 1 ? (x.v[1] >= g * 0.5 ? play : 0) : Math.round(t / g * play * star));
          if (play > 0) x.p.stats.push(line(season, tid, v, true));
        }
      });
      const team = past[season].filter(x => x.tid === champ);
      for (const x of team) x.p.rings = (x.p.rings || []).concat([season]);
      const fm = team.slice().sort((a, b) => imp(b) - imp(a))[0]; if (fm) give(fm, season, '파이널 MVP');
      legacy.push({ season, champion: champ, fmvp: fm ? fm.p.name : null });
    }
    for (const p of pool) if (p.awards.length) p.awards.sort((a, b) => a.season - b.season);
    world.preHistory = { kind: 'fictional', champions: legacy };
    return pool.filter(p => p.preCareer).length;
  }

  // Invented retired legends for the fictional league's all-time lists (computed from the seed, not stored).
  const legendCache = new Map();
  function fictionalLegends(world) {
    const key = world.seed + ':' + (world.preHistory && world.preHistory.kind);
    if (legendCache.has(key)) return legendCache.get(key);
    const rng = new G.RNG('legends:' + world.seed), names = new Set();
    const out = { career: {}, season: {}, careerP: {}, seasonP: {} };
    const tops = { pts: [24000, 38500], trb: [10500, 21000], ast: [6500, 14500], stl: [1600, 3100], blk: [1600, 3600], fg3: [1900, 3600], g: [1150, 1600] };
    const seasonTop = { pts: [2300, 3300], trb: [1050, 1700], ast: [750, 1150], stl: [180, 270], blk: [230, 400], fg3: [260, 420], g: [82, 82] };
    for (const [k, [lo, hi]] of Object.entries(tops)) {
      const arr = []; for (let i = 0; i < 25; i++) { let nm; do { nm = G.Players.genName(rng); } while (names.has(nm) && names.size < 400); names.add(nm); arr.push([nm, Math.round(hi - (hi - lo) * Math.pow(i / 24, 0.7) - rng.next() * (hi - lo) * 0.02), 0]); }
      out.career[k] = arr.sort((a, b) => b[1] - a[1]);
      const [slo, shi] = seasonTop[k], sa = [];
      for (let i = 0; i < 25; i++) sa.push([[...names][Math.floor(rng.next() * names.size)], Math.round(shi - (shi - slo) * Math.pow(i / 24, 0.8)), world.season - 12 - Math.floor(rng.next() * 50)]);
      out.season[k] = sa.sort((a, b) => b[1] - a[1]);
      // playoffs: about a fifth of the regular-season career marks, a quarter of the single-season ones
      out.careerP[k] = out.career[k].map(r => [r[0], Math.round(r[1] * (k === 'g' ? 0.17 : 0.19) * (0.8 + rng.next() * 0.35)), 0]).sort((a, b) => b[1] - a[1]);
      out.seasonP[k] = out.season[k].map(r => [r[0], Math.round(r[1] * (k === 'g' ? 0.29 : 0.24) * (0.85 + rng.next() * 0.25)), r[2]]).sort((a, b) => b[1] - a[1]);
    }
    legendCache.set(key, out);
    return out;
  }

  function seed(world) {
    const n = world.mode === 'fictional' ? seedFictional(world) : seedReal(world);
    if (G.History && G.History.seedMilestones) G.History.seedMilestones(world); // past milestones aren't news
    return n;
  }
  G.Careers = { seed, seedReal, seedFictional, fictionalLegends, DEV };
})(globalThis.NBAGM = globalThis.NBAGM || {});
