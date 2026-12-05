// League record book (v0.41): all-time (career), single-season and single-game leaders, merged from the pre-game
// past (real Basketball-Reference leaders or the fictional league's invented legends) and everything simulated since.
// Single-game highs are tracked as games are recorded; passing an all-time top-10 mark makes the news.
(function (G) {
  'use strict';
  const STATS = { pts: { ko: '득점', key: 'pts', game: 'pts' }, trb: { ko: '리바운드', key: 'reb', game: 'reb' }, ast: { ko: '어시스트', key: 'ast', game: 'ast' }, stl: { ko: '스틸', key: 'stl', game: 'stl' }, blk: { ko: '블록', key: 'blk', game: 'blk' }, fg3: { ko: '3점슛', key: 'tpm', game: 'tpm' }, g: { ko: '출전 경기', key: 'gp', game: null } };
  // Real single-game records (regular season), shown as the bar to beat in real mode.
  const REAL_GAME = { pts: ['Wilt Chamberlain', 100, 1962], trb: ['Wilt Chamberlain', 55, 1961], ast: ['Scott Skiles', 30, 1991], stl: ['Larry Kenon', 11, 1977], blk: ['Elmore Smith', 17, 1974], fg3: ['Klay Thompson', 14, 2019] };
  const NOTABLE = { pts: 60, trb: 28, ast: 22, stl: 10, blk: 12, fg3: 13 };

  function startSeason(world) { return world.startSeason || (world.history.awards[0] ? world.history.awards[0].season : world.season); }
  function legends(world) {
    if (world.mode === 'fictional') return G.Careers ? G.Careers.fictionalLegends(world) : { career: {}, season: {} };
    return (G.REAL_CAREERS && G.REAL_CAREERS.leaders) || { career: {}, season: {} };
  }
  function careerVal(p, key) {
    let v = 0; for (const s of p.stats) if (!s.playoffs) v += key === 'reb' ? s.orb + s.drb : s[key];
    return v;
  }

  // career / season / game leaderboard rows: {name, val, season?, pid?, tid?, active?, legend?}
  function leaders(world, scope, stat, n = 25) {
    const st = STATS[stat], L = legends(world), names = new Set(Object.values(world.players).map(p => p.name)), rows = [];
    if (scope === 'career') {
      for (const r of (L.career[stat] || [])) if (!r[2] && !names.has(r[0])) rows.push({ name: r[0], val: r[1], legend: true });
      for (const id in world.players) { const p = world.players[id]; if (!p.stats.length) continue; const v = careerVal(p, st.key); if (v > 0) rows.push({ name: p.name, val: v, pid: p.id, tid: p.tid, active: p.status !== 'retired' }); }
    } else if (scope === 'season') {
      const S0 = startSeason(world), real = world.mode !== 'fictional';
      for (const r of (L.season[stat] || [])) if (!real || r[2] < S0) rows.push({ name: r[0], val: r[1], season: r[2], legend: true });
      const seen = new Set(rows.map(r => r.name + r.season));
      for (const id in world.players) {
        const p = world.players[id], by = {};
        for (const s of p.stats) if (!s.playoffs && (!real || s.season >= S0)) { const b = by[s.season] = by[s.season] || { v: 0, tid: s.tid }; b.v += st.key === 'reb' ? s.orb + s.drb : s[st.key]; b.tid = s.tid; }
        for (const y in by) if (by[y].v > 0 && !seen.has(p.name + y)) rows.push({ name: p.name, val: by[y].v, season: Number(y), pid: p.id, tid: by[y].tid, active: p.status !== 'retired' });
      }
    } else {
      for (const r of ((world.records && world.records.game[stat]) || [])) rows.push({ name: r.name, val: r.val, season: r.season, pid: r.pid, tid: r.tid, opp: r.opp, gid: r.gid, active: world.players[r.pid] ? world.players[r.pid].status !== 'retired' : false });
    }
    return rows.sort((a, b) => b.val - a.val || (a.season || 0) - (b.season || 0)).slice(0, n);
  }

  // ---- live tracking (called from Season.recordGame for regular-season games)
  function box(world) { return world.records || (world.records = { game: {}, news: {} }); }
  function afterGame(world, g, playoffs) {
    if (playoffs || !g || !g.box) return;
    const R = box(world);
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
  // Career milestones: entering the all-time top 10, or taking #1.
  const cache = { key: null, lists: {} };
  function careerBar(world, stat) {
    const key = `${world.season}:${world.day}`;
    if (cache.key !== key || cache.world !== world) { cache.key = key; cache.world = world; cache.lists = {}; }
    return cache.lists[stat] || (cache.lists[stat] = leaders(world, 'career', stat, 12));
  }
  function careerCheck(world, pid, vals, tid) {
    const p = world.players[pid]; if (!p) return;
    const R = box(world);
    for (const k of ['pts', 'trb', 'ast', 'stl', 'blk', 'fg3']) {
      const add = vals[k]; if (!add) continue;
      const after = careerVal(p, STATS[k].key), before = after - add;
      const bar = careerBar(world, k).filter(r => r.pid !== pid).slice(0, 10);
      let rank = 0, passed = null;
      for (let i = 0; i < bar.length; i++) if (before < bar[i].val && after >= bar[i].val) { rank = i + 1; passed = bar[i]; break; }
      if (!rank) continue;
      const tag = `${pid}:${k}:${rank}`; if (R.news[tag]) continue; R.news[tag] = world.season;
      G.util.news(world, rank === 1 ? `[역대 1위] ${p.name}, 통산 ${STATS[k].ko} ${after.toLocaleString()} — ${passed.name}을(를) 넘어 리그 역사상 최다` : `[기록] ${p.name}, 통산 ${STATS[k].ko} 역대 ${rank}위 (${passed.name} ${passed.val.toLocaleString()} 추월)`, { teams: [tid], tag: 'record', important: rank <= 3 || tid === world.userTid });
      cache.key = null;
    }
  }

  G.Records = { STATS, REAL_GAME, leaders, afterGame, startSeason, legends };
})(globalThis.NBAGM = globalThis.NBAGM || {});
