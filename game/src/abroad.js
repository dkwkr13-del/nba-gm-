// Overseas leagues and the summer league (v0.56, master prompt §03 summer league, §14 overseas).
// Overseas: players leaving the NBA land in one of three tiers by level, each with a limit on how many ex-NBA imports it
// takes a season (design values); they sign 1–2 year deals, keep developing (development.js runs for every non-retired
// player), and can come back as free agents when the deal ends — or earlier through a buyout clause if they became
// clearly NBA-level. Summer league: early in free agency each club's rookies and young players play 5 games. It is a
// summary model (not the possession engine): results come from the rotation's level plus hash noise, so no RNG is drawn
// and the rest of the simulation is unchanged. Its value is information: summer games count as observed games for
// every club's scouting estimate (at half weight).
(function (G) {
  'use strict';
  const { clamp, news, ledger } = G.util;
  const ovr = p => G.Players.ovrOf(p.attrs);

  const TIERS = [
    { k: 'euro', name: '유로리그', min: 62, imports: 10 },
    { k: 'top', name: '유럽 상위 리그', min: 55, imports: 25 },
    { k: 'other', name: '아시아·호주·기타 리그', min: 0, imports: 999 },
  ];
  // v0.92 semi-pro path (§07): a player 23 or younger below NBA level (OVR < 55) goes to a domestic lower league on one-year
  // deals, so every summer he is looked at again; players 25 or younger come back once they reach two-way level (58, the
  // two-way median is ~59) instead of the general bar of 64. Design values.
  const SEMI = { k: 'semi', name: '하부리그(세미프로)', maxAge: 23, maxOvr: 55 };
  const RETURN_OVR = 64, BUYOUT_OVR = 70, RETURN_AGE = 31, YOUNG_AGE = 25, YOUNG_RETURN = 58; // design values
  const tierName = k => k === SEMI.k ? SEMI.name : (TIERS.find(t => t.k === k) || {}).name || k;

  // place a departing player (called where the game sends a player abroad)
  function depart(world, p, reason) {
    const o = ovr(p), used = world.overseasCount && world.overseasCount.season === world.season ? world.overseasCount : (world.overseasCount = { season: world.season });
    if (p.age <= SEMI.maxAge && o < SEMI.maxOvr) {
      p.status = 'overseas'; p.overseasSince = world.season; p.tid = null;
      p.abroad = { league: SEMI.k, name: SEMI.name, until: world.season, signed: world.season, reason, buyout: false };
      ledger(world, 'overseas', { pid: p.id, league: SEMI.k, until: world.season });
      return SEMI;
    }
    const tier = TIERS.find(t => o >= t.min && (used[t.k] || 0) < t.imports) || TIERS[TIERS.length - 1];
    used[tier.k] = (used[tier.k] || 0) + 1;
    const yrs = G.hash01('abroad-yrs', world.seed, p.id, world.season) < 0.55 ? 1 : 2;
    p.status = 'overseas'; p.overseasSince = world.season; p.tid = null;
    p.abroad = { league: tier.k, name: tier.name, until: world.season + yrs - 1, signed: world.season, reason, buyout: o >= BUYOUT_OVR - 4 };
    ledger(world, 'overseas', { pid: p.id, league: tier.k, until: p.abroad.until });
    return tier;
  }
  // offseason (start of free agency): deals that ended → back to the NBA market if still good enough; otherwise re-sign abroad
  function offseason(world) {
    const back = [];
    for (const id in world.players) {
      const p = world.players[id]; if (p.status !== 'overseas' || !p.attrs) continue;
      if (!p.abroad) p.abroad = { league: ovr(p) >= 62 ? 'euro' : ovr(p) >= 55 ? 'top' : 'other', name: '', until: world.season - 1, signed: p.overseasSince || world.season - 1, reason: 'legacy', buyout: false };
      const o = ovr(p), ended = p.abroad.until < world.season;
      const buyout = !ended && p.abroad.buyout && o >= BUYOUT_OVR && p.abroad.signed < world.season; // at least one season abroad first
      const bar = p.age <= YOUNG_AGE ? YOUNG_RETURN : RETURN_OVR;
      if ((ended && o >= bar || buyout) && p.age <= RETURN_AGE) {
        p.status = 'fa'; p.tid = null; p.faSeasons = 0; p.returnedFrom = { league: p.abroad.name || p.abroad.league, season: world.season, buyout };
        p.contract = { ...(p.contract || {}), expired: true }; p.abroad = null;
        if (!world.freeAgents.includes(id)) world.freeAgents.push(id);
        back.push(p);
        ledger(world, 'overseas-return', { pid: id, buyout });
      } else if (ended) {
        const tier = p.age <= SEMI.maxAge && o < SEMI.maxOvr ? SEMI : TIERS.find(t => o >= t.min) || TIERS[2];
        p.abroad.league = tier.k; p.abroad.name = tier.name;
        if (tier === SEMI) { p.abroad.until = world.season; continue; } p.abroad.until = world.season + (G.hash01('abroad-re', world.seed, id, world.season) < 0.5 ? 0 : 1);
      }
    }
    back.sort((a, b) => ovr(b) - ovr(a));
    if (back.length) news(world, `[해외리그] ${back.length}명 NBA 복귀 도전 — ${back.slice(0, 3).map(p => `${p.name}(${p.returnedFrom.league}${p.returnedFrom.buyout ? ', 바이아웃' : ''})`).join(', ')}`, { tag: 'transaction' });
    return back;
  }

  // ---------------------------------------------------------------- summer league
  const SL_DAY = 10, SL_GAMES = 5;
  function summerRoster(world, tid) {
    return world.teamRoster[tid].map(id => world.players[id]).filter(p => p && p.attrs && ((p.yos || 0) <= 1 || (p.draft && p.draft.year >= world.season - 2) || p.contract.type === 'twoway' || p.contract.type === 'exhibit10'))
      .sort((a, b) => ovr(b) - ovr(a)).slice(0, 10);
  }
  function runSummer(world) {
    if (world.summerLeague && world.summerLeague.season === world.season) return world.summerLeague;
    const teams = Object.keys(world.teams), rosters = {}, str = {};
    // clubs fill their summer rosters to 10 with invited young free agents (real summer teams carry invitees)
    const pool = world.freeAgents.map(id => world.players[id]).filter(p => p && p.attrs && p.status === 'fa' && p.age <= 25).sort((a, b) => G.hash01('sl-inv', world.seed, world.season, a.id) - G.hash01('sl-inv', world.seed, world.season, b.id));
    for (const t of teams) rosters[t] = summerRoster(world, t);
    for (let k = 0; k < 10 && pool.length; k++) for (const t of teams) if (rosters[t].length < 10 && pool.length) rosters[t].push(pool.shift()); // invitees dealt round-robin
    for (const t of teams) { const top = rosters[t].slice(0, 7); str[t] = top.length ? top.reduce((a, p) => a + ovr(p), 0) / top.length : 40; }
    const rec = Object.fromEntries(teams.map(t => [t, { w: 0, l: 0, pf: 0, pa: 0 }])), lines = {};
    const order = teams.slice().sort((a, b) => G.hash01('sl-o', world.seed, world.season, a) - G.hash01('sl-o', world.seed, world.season, b));
    for (let g = 0; g < SL_GAMES; g++) {
      const ord = teams.slice().sort((a, b) => G.hash01('sl-o', world.seed, world.season, g, a) - G.hash01('sl-o', world.seed, world.season, g, b));
      for (let i = 0; i + 1 < ord.length; i += 2) {
        const h = ord[i], a = ord[i + 1];
        const m = (str[h] - str[a]) * 1.2 + G.hashNormal('sl-g', world.seed, world.season, g, h, a) * 12;
        let hs = Math.round(88 + m / 2), as = Math.round(88 - m / 2); if (hs === as) hs++;
        for (const [t, us, them] of [[h, hs, as], [a, as, hs]]) { rec[t].pf += us; rec[t].pa += them; if (us > them) rec[t].w++; else rec[t].l++; box(world, rosters[t], us, g, lines); }
      }
    }
    for (const t of teams) for (const p of rosters[t]) { const L = lines[p.id]; if (!L) continue; (p.summer = (p.summer || []).filter(x => x.season >= world.season - 2)).push({ season: world.season, tid: t, gp: L.gp, pts: L.pts, reb: L.reb, ast: L.ast }); }
    const slTeam = {}; for (const t of teams) for (const p of rosters[t]) slTeam[p.id] = t;
    const leaders = Object.entries(lines).filter(([, L]) => L.gp >= 3).map(([id, L]) => ({ pid: id, name: world.players[id].name, tid: slTeam[id], invitee: !world.players[id].tid, ppg: L.pts / L.gp, rpg: L.reb / L.gp, apg: L.ast / L.gp })).sort((a, b) => b.ppg - a.ppg);
    const standings = teams.map(t => ({ tid: t, ...rec[t] })).sort((a, b) => b.w - a.w || (b.pf - b.pa) - (a.pf - a.pa));
    world.summerLeague = { season: world.season, standings, leaders: leaders.slice(0, 15), champion: standings[0].tid, mvp: leaders[0] ? leaders[0].pid : null };
    news(world, `[서머리그] ${world.teams[standings[0].tid].name} 1위(${standings[0].w}-${standings[0].l})${leaders[0] ? ` · 득점 1위 ${leaders[0].name} ${leaders[0].ppg.toFixed(1)}점` : ''}`, { tag: 'league' });
    ledger(world, 'summer-league', { champion: standings[0].tid, mvp: world.summerLeague.mvp });
    return world.summerLeague;
  }
  // per-game box lines: the team's points are shared by level and role (hash noise; no RNG drawn)
  function box(world, roster, pts, g, lines) {
    if (!roster.length) return;
    const wts = roster.map((p, i) => Math.max(0.2, (ovr(p) - 35) / 30) * (i < 5 ? 1.6 : 0.8) * clamp(1 + 0.25 * G.hashNormal('sl-p', world.seed, world.season, g, p.id), 0.5, 1.5));
    const sw = wts.reduce((a, b) => a + b, 0) + Math.max(0, 9 - roster.length) * 0.5; // unnamed camp invitees take the rest of the minutes
    roster.forEach((p, i) => {
      const L = lines[p.id] || (lines[p.id] = { gp: 0, pts: 0, reb: 0, ast: 0 });
      L.gp++; L.pts += Math.max(0, Math.round(pts * wts[i] / sw));
      L.reb += Math.max(0, Math.round((p.attrs.dreb + p.attrs.oreb) / 22 * (i < 5 ? 1 : 0.55) + G.hashNormal('sl-r', world.seed, g, p.id) * 1.5));
      L.ast += Math.max(0, Math.round(p.attrs.pass / 22 * (i < 5 ? 1 : 0.55) + G.hashNormal('sl-a', world.seed, g, p.id)));
    });
  }
  // summer games seen by scouts (half weight; scouting.js samples)
  function scoutGames(world, p) { return (p.summer || []).filter(x => x.season >= world.season - 1).reduce((a, x) => a + x.gp * 0.5, 0); }

  G.Abroad = { SEMI, YOUNG_AGE, YOUNG_RETURN, ABROAD_MIN: 600, tierName, TIERS, depart, offseason, runSummer, scoutGames, SL_DAY, RETURN_OVR, BUYOUT_OVR };
})(globalThis.NBAGM);
