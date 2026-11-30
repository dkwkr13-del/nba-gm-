// Advanced stats (v0.29): team ratings per 100 possessions, four factors, violations; player TS/eFG/USG/AST/TRB/STL/BLK/TOV%,
// Game Score per 36 and on-court +/- per 100. Formulas follow Basketball-Reference's definitions, with league averages
// standing in for opponent totals the box score does not keep.
(function (G) {
  'use strict';
  const div = (a, b) => b > 0 ? a / b : 0;
  function teamRows(world, season = world.season, playoffs = false) {
    const ex = ((world.teamExtras || {})[`${season}${playoffs ? 'P' : ''}`]) || {};
    const st = world.standingsCache || {};
    const rows = Object.keys(world.teams).map(tid => {
      const t = G.Season.teamTotals(world, tid, season, playoffs), e = ex[tid] || { gp: 0, poss: 0, viol: {} };
      const gp = e.gp || t.gp || 0; const poss = t.fga + 0.44 * t.fta - t.orb + t.tov; // standard estimate (the engine counts putbacks as new trips)
      const s = st[tid] || {}; const pa = playoffs ? null : s.pa;
      const v = e.viol || {};
      return { tid, gp, poss, pace: div(poss, gp), ortg: div(t.pts, poss) * 100, drtg: pa != null ? div(pa, poss) * 100 : null,
        efg: div(t.fgm + 0.5 * t.tpm, t.fga), tovp: div(t.tov, t.fga + 0.44 * t.fta + t.tov), orb: t.orb, drb: t.drb, ftr: div(t.ftm, t.fga), tpar: div(t.tpa, t.fga),
        ts: div(t.pts, 2 * (t.fga + 0.44 * t.fta)), viol: v, t };
    }).filter(r => r.gp > 0);
    // offensive rebound % needs the opponents' defensive rebounds: league average stands in
    const lgDrb = div(rows.reduce((a, r) => a + r.drb / r.gp, 0), rows.length), lgOrb = div(rows.reduce((a, r) => a + r.orb / r.gp, 0), rows.length);
    for (const r of rows) { r.orbp = div(r.orb / r.gp, r.orb / r.gp + lgDrb); r.drbp = div(r.drb / r.gp, r.drb / r.gp + lgOrb); r.net = r.drtg != null ? r.ortg - r.drtg : null; }
    return rows;
  }
  function playerRows(world, season = world.season, opts = {}) {
    const lines = G.History.seasonLines(world, season).filter(x => x.s.gp >= (opts.minGp || 5) && x.s.min >= (opts.minMin || 100));
    const teams = {}; for (const r of teamRows(world, season)) teams[r.tid] = r;
    const lg = Object.values(teams); const lgTrb = div(lg.reduce((a, r) => a + (r.orb + r.drb) / r.gp, 0), lg.length), lgPoss = div(lg.reduce((a, r) => a + r.pace, 0), lg.length), lgFga = div(lg.reduce((a, r) => a + r.t.fga / r.gp, 0), lg.length), lgTpa = div(lg.reduce((a, r) => a + r.t.tpa / r.gp, 0), lg.length);
    return lines.map(x => {
      const s = x.s, T = teams[s.tid]; if (!T) return null;
      const tmMp = T.gp * 240, mp = s.min, share = div(mp, tmMp / 5), t = T.t;
      const trb = s.orb + s.drb;
      const gmsc = s.pts + 0.4 * s.fgm - 0.7 * s.fga - 0.4 * (s.fta - s.ftm) + 0.7 * s.orb + 0.3 * s.drb + s.stl + 0.7 * s.ast + 0.7 * s.blk - 0.4 * s.pf - s.tov;
      return {
        p: x.p, tid: s.tid, gp: s.gp, mpg: div(mp, s.gp),
        ts: div(s.pts, 2 * (s.fga + 0.44 * s.fta)), efg: div(s.fgm + 0.5 * s.tpm, s.fga),
        usg: 100 * div((s.fga + 0.44 * s.fta + s.tov) * (tmMp / 5), mp * (t.fga + 0.44 * t.fta + t.tov)),
        astp: 100 * div(s.ast, share * t.fgm - s.fgm),
        trbp: 100 * div(trb * (tmMp / 5), mp * (lgTrb * T.gp * 2)),
        stlp: 100 * div(s.stl * (tmMp / 5), mp * lgPoss * T.gp),
        blkp: 100 * div(s.blk * (tmMp / 5), mp * (lgFga - lgTpa) * T.gp),
        tovp: 100 * div(s.tov, s.fga + 0.44 * s.fta + s.tov),
        gmsc36: div(gmsc, mp) * 36, pm100: div(s.pm, mp) * 48 * 100 / Math.max(1, lgPoss),
      };
    }).filter(Boolean);
  }
  G.AdvStats = { teamRows, playerRows };
})(globalThis.NBAGM = globalThis.NBAGM || {});
