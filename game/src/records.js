// League record book (v0.41): all-time (career), single-season and single-game leaders, merged from the pre-game
// past (real Basketball-Reference leaders or the fictional league's invented legends) and everything simulated since.
// Single-game highs are tracked as games are recorded; passing an all-time top-10 mark makes the news.
// v0.42: playoff record book (career / single postseason / single game) and the record chase (next mark to pass).
(function (G) {
  'use strict';
  const STATS = { pts: { ko: '득점', key: 'pts', game: 'pts' }, trb: { ko: '리바운드', key: 'reb', game: 'reb' }, ast: { ko: '어시스트', key: 'ast', game: 'ast' }, stl: { ko: '스틸', key: 'stl', game: 'stl' }, blk: { ko: '블록', key: 'blk', game: 'blk' }, fg3: { ko: '3점슛', key: 'tpm', game: 'tpm' }, g: { ko: '출전 경기', key: 'gp', game: null } };
  // Real single-game records (regular season), shown as the bar to beat in real mode.
  const REAL_GAME = { pts: ['Wilt Chamberlain', 100, 1962], trb: ['Wilt Chamberlain', 55, 1961], ast: ['Scott Skiles', 30, 1991], stl: ['Larry Kenon', 11, 1977], blk: ['Elmore Smith', 17, 1974], fg3: ['Klay Thompson', 14, 2019] };
  const NOTABLE = { pts: 60, trb: 28, ast: 22, stl: 10, blk: 12, fg3: 13 };
  // Real single-game playoff records.
  const REAL_GAME_P = { pts: ['Michael Jordan', 63, 1986], trb: ['Wilt Chamberlain', 41, 1967], ast: ['Magic Johnson', 24, 1984], stl: ['Allen Iverson', 10, 1999], blk: ['Andrew Bynum', 10, 2012], fg3: ['Klay Thompson', 11, 2016] };
  const NOTABLE_P = { pts: 50, trb: 25, ast: 18, stl: 8, blk: 9, fg3: 10 };

  function startSeason(world) { return world.startSeason || (world.history.awards[0] ? world.history.awards[0].season : world.season); }
  function legends(world) {
    const none = { career: {}, season: {}, careerP: {}, seasonP: {} };
    if (world.mode === 'fictional') return G.Careers ? G.Careers.fictionalLegends(world) : none;
    return (G.REAL_CAREERS && G.REAL_CAREERS.leaders) || none;
  }
  function careerVal(p, key, po) {
    let v = 0; for (const s of p.stats) if (!!s.playoffs === !!po) v += key === 'reb' ? s.orb + s.drb : s[key];
    return v;
  }

  // career / season / game leaderboard rows: {name, val, season?, pid?, tid?, active?, legend?}
  // po: playoff tables (L.careerP / L.seasonP, playoff stat lines, world.records.gameP)
  function leaders(world, scope, stat, n = 25, po = false) {
    const st = STATS[stat], L = legends(world), names = new Set(Object.values(world.players).map(p => p.name)), rows = [];
    if (scope === 'career') {
      for (const r of ((po ? L.careerP : L.career) || {})[stat] || []) if (!r[2] && !names.has(r[0])) rows.push({ name: r[0], val: r[1], legend: true });
      for (const id in world.players) { const p = world.players[id]; if (!p.stats.length) continue; const v = careerVal(p, st.key, po); if (v > 0) rows.push({ name: p.name, val: v, pid: p.id, tid: p.tid, active: p.status !== 'retired' }); }
    } else if (scope === 'season') {
      const S0 = startSeason(world), real = world.mode !== 'fictional';
      for (const r of ((po ? L.seasonP : L.season) || {})[stat] || []) if (!real || r[2] < S0) rows.push({ name: r[0], val: r[1], season: r[2], legend: true });
      const seen = new Set(rows.map(r => r.name + r.season));
      for (const id in world.players) {
        const p = world.players[id], by = {};
        for (const s of p.stats) if (!!s.playoffs === !!po && (!real || s.season >= S0)) { const b = by[s.season] = by[s.season] || { v: 0, tid: s.tid }; b.v += st.key === 'reb' ? s.orb + s.drb : s[st.key]; b.tid = s.tid; }
        for (const y in by) if (by[y].v > 0 && !seen.has(p.name + y)) rows.push({ name: p.name, val: by[y].v, season: Number(y), pid: p.id, tid: by[y].tid, active: p.status !== 'retired' });
      }
    } else {
      for (const r of ((world.records && (po ? world.records.gameP || {} : world.records.game)[stat]) || [])) rows.push({ name: r.name, val: r.val, season: r.season, pid: r.pid, tid: r.tid, opp: r.opp, gid: r.gid, active: world.players[r.pid] ? world.players[r.pid].status !== 'retired' : false });
    }
    return rows.sort((a, b) => b.val - a.val || (a.season || 0) - (b.season || 0)).slice(0, n);
  }

  // ---- live tracking (called from Season.recordGame for regular-season games)
  function box(world) { const R = world.records || (world.records = { game: {}, news: {} }); if (!R.gameP) R.gameP = {}; return R; }
  function afterGame(world, g, playoffs) {
    if (!g || !g.box) return;
    const R = box(world);
    if (playoffs) return afterPlayoffGame(world, g, R);
    for (let i = 0; i < 2; i++) {
      const tid = i === 0 ? g.home : g.away, opp = i === 0 ? g.away : g.home;
      for (const x of g.box[i]) {
        const vals = { pts: x.pts, trb: x.orb + x.drb, ast: x.ast, stl: x.stl, blk: x.blk, fg3: x.tpm };
        for (const k in vals) {
          const list = R.game[k] = R.game[k] || [], v = vals[k];
          if (list.length >= 25 && v <= list[list.length - 1].val) continue;
          const prevTop = list.length ? list[0].val : 0;
          list.push({ pid: x.pid, name: x.name, tid, opp, val: v, season: world.season, day: world.day, gid: g.gid || null });
          list.sort((a, b) => b.val - a.val || a.season - b.season || a.day - b.day); if (list.length > 25) list.length = 25;
          const realBar = world.mode !== 'fictional' && REAL_GAME[k];
          if (realBar && v > realBar[1]) G.util.news(world, `[NBA 신기록] ${x.name}, 한 경기 ${STATS[k].ko} ${v} — ${realBar[0]}의 ${realBar[1]} 경신`, { teams: [tid], tag: 'record', important: true });
          else if (v >= NOTABLE[k] && v > prevTop) G.util.news(world, `[기록] ${x.name}, 한 경기 ${STATS[k].ko} ${v} — 이 리그 최고 기록`, { teams: [tid], tag: 'record', important: tid === world.userTid });
        }
        careerCheck(world, x.pid, vals, tid);
      }
    }
  }
  function afterPlayoffGame(world, g, R) {
    for (let i = 0; i < 2; i++) {
      const tid = i === 0 ? g.home : g.away, opp = i === 0 ? g.away : g.home;
      for (const x of g.box[i]) {
        const vals = { pts: x.pts, trb: x.orb + x.drb, ast: x.ast, stl: x.stl, blk: x.blk, fg3: x.tpm };
        for (const k in vals) {
          const list = R.gameP[k] = R.gameP[k] || [], v = vals[k];
          if (list.length >= 25 && v <= list[list.length - 1].val) continue;
          const prevTop = list.length ? list[0].val : 0;
          list.push({ pid: x.pid, name: x.name, tid, opp, val: v, season: world.season, day: world.day, gid: g.gid || null });
          list.sort((a, b) => b.val - a.val || a.season - b.season || a.day - b.day); if (list.length > 25) list.length = 25;
          const realBar = world.mode !== 'fictional' && REAL_GAME_P[k];
          if (realBar && v > realBar[1]) G.util.news(world, `[PO 신기록] ${x.name}, 플레이오프 한 경기 ${STATS[k].ko} ${v} — ${realBar[0]}의 ${realBar[1]} 경신`, { teams: [tid], tag: 'record', important: true });
          else if (v >= NOTABLE_P[k] && v > prevTop) G.util.news(world, `[PO 기록] ${x.name}, 플레이오프 한 경기 ${STATS[k].ko} ${v} — 이 리그 플레이오프 최고 기록`, { teams: [tid], tag: 'record', important: tid === world.userTid });
        }
      }
    }
  }

  // ---- record chase (v0.42): the next all-time mark each active player will pass, and how soon
  // rate: per-game average this regular season (10+ games), else last season, else career
  function pace(p, key, season) {
    const by = s => { let v = 0, g = 0; for (const x of p.stats) if (!x.playoffs && x.season === s) { v += key === 'reb' ? x.orb + x.drb : key === 'gp' ? x.gp : x[key]; g += x.gp; } return { v, g }; };
    let r = by(season); if (r.g < 10) { const l = by(season - 1); if (l.g >= 10) r = l; }
    if (r.g < 10) { let v = 0, g = 0; for (const x of p.stats) if (!x.playoffs) { v += key === 'reb' ? x.orb + x.drb : key === 'gp' ? x.gp : x[key]; g += x.gp; } r = { v, g }; }
    const recent = [season - 1, season - 2].map(s => p.stats.filter(x => !x.playoffs && x.season === s).reduce((a, x) => a + x.gp, 0)).filter(g => g > 0);
    return { perGame: r.g ? r.v / r.g : 0, gpSeason: recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : 65 };
  }
  function gamesLeft(world, p) {
    if (world.phase !== 'regular' && world.phase !== 'preseason') return 0;
    const played = p.stats.filter(x => !x.playoffs && x.season === world.season).reduce((a, x) => a + x.gp, 0);
    const ts = p.tid && world.standingsCache && world.standingsCache[p.tid], teamPlayed = ts ? ts.w + ts.l : 0;
    return Math.max(0, Math.round((82 - teamPlayed) * (teamPlayed ? Math.min(1, played / Math.max(1, teamPlayed)) : 0.85)));
  }
  function chase(world, pid, stats = ['pts', 'trb', 'ast', 'stl', 'blk', 'fg3', 'g']) {
    const p = world.players[pid]; if (!p || p.status === 'retired') return [];
    const out = [];
    for (const k of stats) {
      const key = STATS[k].key, my = careerVal(p, key);
      if (my <= 0) continue;
      const list = leaders(world, 'career', k, 60).filter(r => r.pid !== pid);
      const above = list.filter(r => r.val > my);
      if (above.length >= 60) continue; // not near the all-time list yet
      const target = above[above.length - 1] || null, rank = above.length + 1;
      const pc = pace(p, key, world.season), per = k === 'g' ? 1 : pc.perGame;
      const need = target ? target.val - my + 1 : 0, games = target && per > 0 ? Math.ceil(need / per) : null;
      const left = gamesLeft(world, p);
      const per82 = Math.max(55, Math.min(78, pc.gpSeason || 65));
      const eta = games == null ? null : games <= left ? { kind: 'season', games } : { kind: 'later', seasons: Math.ceil((games - left) / per82) };
      out.push({ stat: k, ko: STATS[k].ko, val: my, rank, target, need, perGame: per, games, eta });
    }
    return out;
  }
  // league board: active players closest (in games) to passing someone on the all-time top 25
  function chaseBoard(world, n = 12) {
    const out = [];
    for (const k of ['pts', 'trb', 'ast', 'stl', 'blk', 'fg3', 'g']) {
      for (const r of leaders(world, 'career', k, 60)) {
        if (!r.active || !r.pid) continue;
        const c = chase(world, r.pid, [k])[0];
        if (c && c.target && c.rank <= 26 && c.games != null) out.push({ ...c, pid: r.pid, name: r.name, tid: r.tid });
      }
    }
    return out.sort((a, b) => a.games - b.games || a.rank - b.rank).slice(0, n);
  }
  const etaText = c => !c.target ? '역대 1위' : c.eta == null ? '—' : c.eta.kind === 'season' ? `이번 시즌 약 ${c.eta.games}경기 뒤` : `${c.eta.seasons}시즌 뒤 예상`;

  // Career milestones: entering the all-time top 10, or taking #1.
  // The all-time top 12 is rebuilt once a season (and after each pass); the active players in it are re-read live,
  // so the bar stays exact without rescanning every player every day (v0.42 perf: that scan grew with league history).
  const cache = { key: null, lists: {} };
  function careerBar(world, stat) {
    const key = world.season;
    if (cache.key !== key || cache.world !== world) { cache.key = key; cache.world = world; cache.lists = {}; }
    const base = cache.lists[stat] || (cache.lists[stat] = leaders(world, 'career', stat, 14));
    const day = `${stat}:${world.day}`;
    if (cache.live && cache.live[day]) return cache.live[day];
    if (!cache.live || cache.liveDay !== world.day) { cache.live = {}; cache.liveDay = world.day; }
    const k = STATS[stat].key;
    return (cache.live[day] = base.map(r => r.pid && world.players[r.pid] ? { ...r, val: careerVal(world.players[r.pid], k) } : r).sort((a, b) => b.val - a.val));
  }
  function careerCheck(world, pid, vals, tid) {
    const p = world.players[pid]; if (!p) return;
    const R = box(world);
    for (const k of ['pts', 'trb', 'ast', 'stl', 'blk', 'fg3']) {
      const add = vals[k]; if (!add) continue;
      const after = careerVal(p, STATS[k].key), before = after - add;
      const full = careerBar(world, k); if (full.length >= 11 && after < full[Math.min(10, full.length - 1)].val) continue; // nowhere near the top 10
      const bar = full.filter(r => r.pid !== pid).slice(0, 10);
      let rank = 0, passed = null;
      for (let i = 0; i < bar.length; i++) if (before < bar[i].val && after >= bar[i].val) { rank = i + 1; passed = bar[i]; break; }
      if (!rank) continue;
      const tag = `${pid}:${k}:${rank}`; if (R.news[tag]) continue; R.news[tag] = world.season;
      G.util.news(world, rank === 1 ? `[역대 1위] ${p.name}, 통산 ${STATS[k].ko} ${after.toLocaleString()} — ${passed.name}을(를) 넘어 리그 역사상 최다` : `[기록] ${p.name}, 통산 ${STATS[k].ko} 역대 ${rank}위 (${passed.name} ${passed.val.toLocaleString()} 추월)`, { teams: [tid], tag: 'record', important: rank <= 3 || tid === world.userTid });
      cache.key = null; cache.live = null;
    }
  }

  G.Records = { STATS, REAL_GAME, REAL_GAME_P, leaders, afterGame, startSeason, legends, chase, chaseBoard, etaText };
})(globalThis.NBAGM = globalThis.NBAGM || {});
