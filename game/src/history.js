// Season awards, history archive, finances, season summary.
(function (G) {
  'use strict';
  const { clamp, ledger, news, fmtM } = G.util;
  const CBA = G.CBA;

  function perGame(s) { const g = Math.max(1, s.gp); return { gp: s.gp, min: s.min / g, pts: s.pts / g, reb: (s.orb + s.drb) / g, ast: s.ast / g, stl: s.stl / g, blk: s.blk / g, tov: s.tov / g, fg: s.fga ? s.fgm / s.fga : 0, tp: s.tpa ? s.tpm / s.tpa : 0, ft: s.fta ? s.ftm / s.fta : 0, ts: (s.fga + 0.44 * s.fta) ? s.pts / (2 * (s.fga + 0.44 * s.fta)) : 0, pm: s.pm / g }; }

  function seasonLines(world, season, playoffs = false) {
    const out = [];
    for (const id in world.players) {
      const p = world.players[id];
      const ls = p.stats.filter(s => s.season === season && !!s.playoffs === playoffs);
      if (!ls.length) continue;
      const agg = G.Season.emptyLine(season, ls[ls.length - 1].tid, playoffs);
      for (const s of ls) for (const k in agg) if (typeof agg[k] === 'number' && k !== 'season') agg[k] += s[k];
      out.push({ p, s: agg, pg: perGame(agg) });
    }
    return out;
  }

  // Simple impact score from box score (game score-like, per game) blended with team success.
  function impact(x, world) {
    const pg = x.pg;
    const st = world.standingsCache[x.s.tid] || { w: 41, l: 41 };
    const wp = st.w / Math.max(1, st.w + st.l);
    return (pg.pts + 1.2 * pg.reb + 1.5 * pg.ast + 2 * pg.stl + 2 * pg.blk - 1.5 * pg.tov + (pg.ts - 0.56) * 40) * Math.min(1, x.s.gp / 60) + wp * 8;
  }

  // v0.37: awards are voted on. 100 media voters each see a candidate's case with their own deterministic slant
  // (hash noise, no RNG), fill a ballot, and points decide (MVP 10-7-5-3-1, others 5-3-1; All-teams 5/3/1 or 2/1).
  // Eligibility follows the 2023 CBA 65-game rule (scaled to the season length) for MVP, All-NBA, DPOY and All-Defensive.
  const VOTERS = 100;
  function defScore(x) { return x.pg.stl * 2 + x.pg.blk * 2.2 + x.pg.reb * 0.25 + ((x.p.attrs.perim || 50) + (x.p.attrs.intd || 50)) / 40; }
  // Voter fatigue (v0.38): consecutive past winners of MVP/DPOY lose a little of their case each straight year.
  const FATIGUE = { MVP: 'MVP', DPOY: '올해의 수비수' };
  function streakOf(world, award, pid) {
    let n = 0; const H = world.history.awards;
    for (let i = H.length - 1; i >= 0 && H[i].season >= world.season - 4; i--) { if (H[i].season >= world.season) continue; if (H[i].list.some(x => x.award === award && x.pid === pid)) n++; else break; }
    return n;
  }
  function ballot(world, award, cands, score, slots, sd) {
    const pts = new Map(), firsts = new Map();
    const base = cands.map(x => ({ x, v: score(x) }));
    if (FATIGUE[award] && base.length > 1) {
      const range = Math.max(...base.map(b => b.v)) - Math.min(...base.map(b => b.v));
      for (const b of base) { const n = b.x.p ? streakOf(world, FATIGUE[award], b.x.p.id) : 0; if (n) b.v -= range * (award === "DPOY" ? 0.12 : 0.07) * Math.min(3, n) ** 1.3; }
    }
    const spread = sd != null ? sd : Math.max(0.6, (Math.max(...base.map(b => b.v)) - Math.min(...base.map(b => b.v))) * 0.08);
    for (let v = 0; v < VOTERS; v++) {
      const order = base.map(b => ({ x: b.x, v: b.v + G.hashNormal('vote', world.season, award, v, b.x.p ? b.x.p.id : b.x.id) * spread })).sort((a, b) => b.v - a.v);
      slots.forEach((w, i) => { const c = order[i]; if (!c) return; const k = c.x.p ? c.x.p.id : c.x.id; pts.set(k, (pts.get(k) || 0) + w); if (i === 0) firsts.set(k, (firsts.get(k) || 0) + 1); });
    }
    const max = VOTERS * slots[0];
    return cands.map(x => { const k = x.p ? x.p.id : x.id; return { x, pts: pts.get(k) || 0, first: firsts.get(k) || 0, share: +((pts.get(k) || 0) / max).toFixed(3) }; }).filter(r => r.pts > 0).sort((a, b) => b.pts - a.pts || b.first - a.first);
  }
  const r1 = v => Math.round(v * 10) / 10;
  function statLine(x) { return { gp: x.s.gp, pts: r1(x.pg.pts), reb: r1(x.pg.reb), ast: r1(x.pg.ast), stl: r1(x.pg.stl), blk: r1(x.pg.blk) }; }
  function teamWinsPrev(world, tid) { const h = (world.teams[tid].history || []).find(x => x.season === world.season - 1); return h ? h.w / Math.max(1, h.w + h.l) : null; }
  function awards(world) {
    const games = (world.calendar && world.calendar.games) || 82, need = g => Math.round(g * games / 82);
    const all = seasonLines(world, world.season);
    const lines = all.filter(x => x.s.gp >= need(50) && x.pg.min >= 20);
    const rule65 = lines.filter(x => x.s.gp >= need(65));
    const out = [], votes = {};
    const give = (award, x) => { if (!x) return; out.push({ award, pid: x.p.id, name: x.p.name, tid: x.s.tid }); x.p.awards.push({ season: world.season, award }); };
    const keep = (award, rows, n = 5) => { votes[award] = rows.slice(0, n).map(r => ({ pid: r.x.p ? r.x.p.id : null, id: r.x.id || null, name: r.x.p ? r.x.p.name : r.x.name, tid: r.x.p ? r.x.s.tid : r.x.tid, pts: r.pts, first: r.first, share: r.share, line: r.x.pg ? statLine(r.x) : null })); };
    const imp = x => impact(x, world);
    const top = (arr, f, n) => arr.slice().sort((a, b) => f(b) - f(a)).slice(0, n);
    // MVP
    const mvp = ballot(world, 'MVP', top(rule65, imp, 12), imp, [10, 7, 5, 3, 1]); keep('MVP', mvp); give('MVP', mvp[0] && mvp[0].x);
    // Rookie of the Year
    const rookies = all.filter(x => x.s.gp >= need(30) && (x.p.yos <= 0 || (x.p.draft && x.p.draft.year === world.season - 1)));
    const roy = ballot(world, 'ROY', top(rookies, imp, 10), imp, [5, 3, 1]); keep('ROY', roy, 3); give('올해의 신인', roy[0] && roy[0].x);
    // Defensive Player of the Year
    const dpoy = ballot(world, 'DPOY', top(rule65, defScore, 10), defScore, [5, 3, 1]); keep('DPOY', dpoy, 3); give('올해의 수비수', dpoy[0] && dpoy[0].x);
    // Sixth Man
    const benchers = lines.filter(x => x.s.gs < x.s.gp * 0.5 && x.s.gp >= need(60));
    const smoy = ballot(world, '6MOY', top(benchers, imp, 10), imp, [5, 3, 1]); keep('6MOY', smoy, 3); give('식스맨', smoy[0] && smoy[0].x);
    // Most Improved: jump in production from last season (players with a real role both years)
    const prevBy = new Map(seasonLines(world, world.season - 1).filter(x => x.s.gp >= need(30)).map(x => [x.p.id, x]));
    const mipScore = x => { const q = prevBy.get(x.p.id); if (!q) return -99; return (x.pg.pts - q.pg.pts) + 0.6 * (x.pg.reb - q.pg.reb) + 0.8 * (x.pg.ast - q.pg.ast) + (x.p.lastDelta || 0) * 0.3; };
    const mipC = lines.filter(x => prevBy.has(x.p.id) && x.p.age <= 29);
    const mip = ballot(world, 'MIP', top(mipC, mipScore, 10), mipScore, [5, 3, 1]); keep('MIP', mip, 3); give('기량발전상', mip[0] && mip[0].x);
    // All-NBA (3 × 5, positionless), All-Defensive (2 × 5), All-Rookie (2 × 5)
    const teamsOf = (award, rows, labels) => labels.forEach((l, i) => rows.slice(i * 5, i * 5 + 5).forEach(r => give(l, r.x)));
    const allNba = ballot(world, 'ALLNBA', top(rule65, imp, 24), imp, Array.from({ length: 15 }, (_, i) => i < 5 ? 5 : i < 10 ? 3 : 1));
    teamsOf('ALLNBA', allNba, ['All-NBA 1st', 'All-NBA 2nd', 'All-NBA 3rd']);
    const allDef = ballot(world, 'ALLDEF', top(rule65, defScore, 18), defScore, Array.from({ length: 10 }, (_, i) => i < 5 ? 2 : 1));
    teamsOf('ALLDEF', allDef, ['All-Defensive 1st', 'All-Defensive 2nd']);
    const allRook = ballot(world, 'ALLROOK', top(rookies, imp, 16), imp, Array.from({ length: 10 }, (_, i) => i < 5 ? 2 : 1));
    teamsOf('ALLROOK', allRook, ['All-Rookie 1st', 'All-Rookie 2nd']);
    // Coach and Executive of the Year: wins against last season (scaled), seed, and for executives the roster turnover that drove it
    const tw = Object.keys(world.teams).map(tid => { const st = world.standingsCache[tid] || { w: 0, l: 0 }; const pct = st.w / Math.max(1, st.w + st.l), prev = teamWinsPrev(world, tid); return { id: tid, tid, pct, gain: prev == null ? 0 : pct - prev }; });
    const coachScore = x => x.gain * 82 * 0.8 + (x.pct - 0.5) * 30;
    const coy = ballot(world, 'COY', top(tw, coachScore, 8), coachScore, [5, 3, 1]);
    votes.COY = coy.slice(0, 3).map(r => { const c = world.coaches[world.teams[r.x.tid].coachId]; return { id: c ? c.id : null, name: c ? c.name : '—', tid: r.x.tid, pts: r.pts, first: r.first, share: r.share }; });
    if (coy[0]) { const c = world.coaches[world.teams[coy[0].x.tid].coachId]; if (c) { (c.awards = c.awards || []).push({ season: world.season, award: '올해의 감독' }); out.push({ award: '올해의 감독', coachId: c.id, name: c.name, tid: coy[0].x.tid }); } }
    const moved = tid => (world.ledger || []).filter(e => e.season === world.season && ((e.kind === 'trade' && (e.teams || []).includes(tid)) || (e.kind === 'signing' && e.tid === tid && (e.salaries || [0])[0] >= 8e6))).length;
    const execScore = x => x.gain * 82 * 0.7 + (x.pct - 0.5) * 22 + Math.min(4, moved(x.tid)) * 1.2;
    const eoy = ballot(world, 'EOY', top(tw, execScore, 8), execScore, [5, 3, 1]);
    const gmName = tid => tid === world.userTid ? (world.gm.name || '단장(나)') : (world.gms && world.teams[tid].gmId && world.gms[world.teams[tid].gmId] ? world.gms[world.teams[tid].gmId].name : `${world.teams[tid].abbr} 단장`);
    votes.EOY = eoy.slice(0, 3).map(r => ({ id: r.x.tid, name: gmName(r.x.tid), tid: r.x.tid, pts: r.pts, first: r.first, share: r.share, user: r.x.tid === world.userTid }));
    if (eoy[0]) { out.push({ award: '올해의 단장', tid: eoy[0].x.tid, name: gmName(eoy[0].x.tid), user: eoy[0].x.tid === world.userTid }); if (eoy[0].x.tid === world.userTid) { (world.gm.awards = world.gm.awards || []).push({ season: world.season, award: '올해의 단장' }); world.gm.ownerTrust = Math.min(100, world.gm.ownerTrust + 3); } }
    const scoring = lines.slice().sort((a, b) => b.pg.pts - a.pg.pts)[0];
    give('득점왕', scoring);
    world.history.awards.push({ season: world.season, list: out, votes });
    const m = out.find(a => a.award === 'MVP');
    if (m) news(world, `${G.util.seasonLabel(world.season)} MVP: ${m.name} (${world.teams[m.tid].abbr})${mvp[0] ? ` — 1위표 ${mvp[0].first}/${VOTERS}` : ''}`, { teams: [m.tid], tag: 'award', important: true });
    const e = out.find(a => a.award === '올해의 단장'); if (e && e.user) news(world, `${G.util.seasonLabel(world.season)} 올해의 단장: ${e.name} (${world.teams[e.tid].abbr})`, { teams: [e.tid], tag: 'award', important: true });
    ledger(world, 'awards', { list: out });
    return out;
  }

  // v0.37 year-end review: a snapshot of the user's season plus ceremony articles. Runs after finals().
  const MAJOR = ['MVP', '올해의 신인', '올해의 수비수', '식스맨', '기량발전상', '올해의 감독', '올해의 단장', '파이널 MVP'];
  function review(world) {
    const u = world.userTid, t = world.teams[u]; if (!t || world.gm.fired) return null;
    const S = world.season, A = world.history.awards.find(a => a.season === S) || { list: [], votes: {} };
    const st = world.standingsCache[u] || { w: 0, l: 0 };
    const seed = G.Season.standings(world, t.conf).findIndex(r => r.tid === u) + 1;
    const po = world.playoffs, rounds = po ? po.rounds.filter(r => r.some(x => x.hi === u || x.lo === u)).length : 0, champ = !!po && po.champion === u;
    const poText = champ ? '우승' : rounds >= 4 ? '파이널 준우승' : rounds === 3 ? '컨퍼런스 결승' : rounds === 2 ? '2라운드' : rounds === 1 ? '1라운드' : '플레이오프 탈락';
    const top = seasonLines(world, S).filter(x => x.s.tid === u && x.s.gp >= 10).sort((a, b) => impact(b, world) - impact(a, world)).slice(0, 3).map(x => ({ pid: x.p.id, name: x.p.name, ...statLine(x) }));
    const ours = A.list.filter(x => x.tid === u).map(x => ({ award: x.award, name: x.name, pid: x.pid || null }));
    const prev = (t.history || []).find(h => h.season === S - 1);
    const bench = world.gm.bench && world.gm.bench.seasons[S] ? world.gm.bench.seasons[S].review || null : null;
    const rv = { season: S, tid: u, w: st.w, l: st.l, seed, conf: t.conf, poText, champ, rounds, prevW: prev ? prev.w : null, top, ours, bench };
    const H = world.history; (H.reviews = H.reviews || []).push(rv); if (H.reviews.length > 40) H.reviews.splice(0, H.reviews.length - 40);
    if (G.Press) ceremonyArticles(world, A, u);
    return rv;
  }
  function ceremonyArticles(world, A, u) {
    const S = world.season, lbl = G.util.seasonLabel(S), ab = tid => world.teams[tid] ? world.teams[tid].abbr : tid;
    const won = MAJOR.map(k => A.list.find(x => x.award === k)).filter(Boolean);
    if (!won.length) return;
    const m = (A.votes.MVP || [])[0];
    G.Press.article(world, { headline: `${lbl} NBA 시상식 — MVP ${won[0].award === 'MVP' ? won[0].name : '미선정'}${m ? `, 1위표 ${m.first}장` : ''}`, tone: 'neu', tid: won[0].tid,
      body: [won.map(x => `${x.award} ${x.name}(${ab(x.tid)})`).join(' · '), m && (A.votes.MVP || [])[1] ? `MVP 투표 2위는 ${A.votes.MVP[1].name}(${A.votes.MVP[1].pts}점), 1위와 ${m.pts - A.votes.MVP[1].pts}점 차이였다.` : ''].filter(Boolean) });
    const mine = A.list.filter(x => x.tid === u && (MAJOR.includes(x.award) || x.award === 'All-NBA 1st'));
    for (const x of mine.slice(0, 3)) G.Press.article(world, { headline: x.award === '올해의 단장' ? `우리 단장, 올해의 단장 선정 — "프런트의 승리"` : x.award === '올해의 감독' ? `${x.name} 감독, 올해의 감독 수상` : `${x.name}, ${x.award} 수상 — ${ab(u)}의 자랑`, tone: 'pos', tid: u,
      body: [`${lbl} 시즌 ${x.award} 수상자로 ${x.name}이(가) 선정됐다.`, '구단은 "팀 전체가 함께 만든 상"이라며 기쁨을 감추지 않았다.'] });
  }

  // v0.40: every ballot a player appeared on (top finishers kept in history.awards[].votes).
  const VOTE_KO = { MVP: 'MVP', ROY: '신인왕', DPOY: '수비왕', '6MOY': '식스맨', MIP: '기량발전상' };
  function playerVotes(world, pid) {
    const out = [];
    for (const a of world.history.awards) for (const k in (a.votes || {})) { const i = (a.votes[k] || []).findIndex(r => r.pid === pid); if (i >= 0 && VOTE_KO[k]) { const r = a.votes[k][i]; out.push({ season: a.season, key: k, award: VOTE_KO[k], rank: i + 1, pts: r.pts, first: r.first, share: r.share }); } }
    const p = world.players[pid];
    for (const [season, k, rank] of (p && p.preVotes) || []) if (VOTE_KO[k] && !out.some(o => o.season === season && o.key === k)) out.push({ season, key: k, award: VOTE_KO[k], rank, pts: null, first: null, share: null, pre: true });
    return out.sort((a, b) => a.season - b.season || a.rank - b.rank);
  }

  function finals(world) {
    const po = world.playoffs; if (!po || !po.champion) return;
    const f = po.rounds[3][0];
    const lines = seasonLines(world, world.season, true).filter(x => x.s.tid === po.champion);
    for (const pid of world.teamRoster[po.champion]) { const p = world.players[pid]; (p.rings = p.rings || []).push(world.season); }
    const best = lines.sort((a, b) => impact(b, world) - impact(a, world))[0];
    if (best) { best.p.awards.push({ season: world.season, award: '파이널 MVP' }); world.history.awards[world.history.awards.length - 1].list.push({ award: '파이널 MVP', pid: best.p.id, name: best.p.name, tid: po.champion }); }
    world.history.champions.push({ season: world.season, champion: po.champion, runnerUp: f.winner === f.hi ? f.lo : f.hi, result: `${Math.max(...f.w)}-${Math.min(...f.w)}`, fmvp: best ? best.p.name : null });
  }

  // Finances: revenue from market, hype, winning; expenses = payroll + tax + staff.
  function finances(world) {
    let leagueRev = 0;
    for (const tid of Object.keys(world.teams)) {
      const t = world.teams[tid];
      const st = world.standingsCache[tid] || { w: 41, l: 41 };
      const pct = st.w / Math.max(1, st.w + st.l);
      t.fanHype = clamp(t.fanHype * 0.7 + pct * 0.3 + (world.playoffs && world.playoffs.champion === tid ? 0.1 : 0), 0.05, 1);
      // lockout-shortened season: game-day revenue and player salaries scale with games played (national TV keeps ~15%)
      const gf = (world.calendar && world.calendar.games || 82) / 82, revF = 0.15 + 0.85 * gf;
      const rev = Math.round((210e6 + t.market * 38e6) * (0.8 + t.fanHype * 0.45) * (CBA.rules(world).cap / 154647000) * revF * (G.Franchise ? G.Franchise.attendance(world, t).mult : 1));
      const pay = Math.round(CBA.payroll(world, tid) * gf);
      const tax = CBA.luxuryTax(world, tid);
      const floor = CBA.rules(world).floor || CBA.rules(world).cap * 0.9;
      const shortfall = Math.max(0, Math.round(floor - CBA.payroll(world, tid))); // salary-floor shortfall is paid out to the roster (CBA)
      if (shortfall > 0) { t.floorHistory = (t.floorHistory || []).concat([{ season: world.season, shortfall }]).slice(-10); }
      const staff = (t.staff.scouting + t.staff.medical + t.staff.development) * 2.5e6 + (G.DevProgram ? G.DevProgram.cost(world, tid) : 0) + (G.Scouts && t.scouts ? G.Scouts.salaries(world, tid) : 0) + (G.Bench ? G.Bench.staffCost(world, tid) : 0); // incl. development-program plans
      const net = rev - pay - tax - staff - shortfall - 40e6;
      t.finances.history.push({ season: world.season, revenue: rev, payroll: pay, tax, staff, floorShortfall: shortfall, net });
      t.finances.cash += net;
      if (tax > 0) t.taxHistory.push(world.season);
      leagueRev += rev;
    }
    // luxury-tax distribution: half of the tax collected is shared equally by the non-taxpaying teams (CBA)
    const rows = Object.keys(world.teams).map(tid => [tid, world.teams[tid].finances.history[world.teams[tid].finances.history.length - 1]]).filter(([, h]) => h && h.season === world.season);
    const pot = rows.reduce((a, [, h]) => a + (h.tax || 0), 0) * 0.5, clean = rows.filter(([, h]) => !(h.tax > 0));
    if (pot > 0 && clean.length) { const share = Math.round(pot / clean.length); for (const [tid, h] of clean) { world.teams[tid].finances.cash += share; h.taxShare = share; h.net += share; } world.economy.taxDistributed = (world.economy.taxDistributed || []).concat([{ season: world.season, pot: Math.round(pot), teams: clean.length, share }]).slice(-30); }
    // second-apron history; 3 of the last 5 seasons above it → first-round pick 7 years out moves to the end of round 1
    const r = CBA.rules(world);
    for (const tid of Object.keys(world.teams)) {
      const t = world.teams[tid], over = CBA.payroll(world, tid) > r.apron2;
      t.apron2History = (t.apron2History || []).filter(x => x > world.season - 5);
      if (over && !t.apron2History.includes(world.season)) t.apron2History.push(world.season);
      if (over && t.apron2History.length >= 3) {
        const k = world.picks[`K${world.season + 7}-1-${tid}`];
        if (k && !k.apronPenalty) {
          k.apronPenalty = true; k.note = (k.note ? k.note + ' · ' : '') + '2차 에이프런 3/5시즌 초과 → 1라운드 맨 뒤 지명';
          ledger(world, 'apron2-penalty', { tid, pick: k.id, seasons: t.apron2History.slice() });
          news(world, `[CBA] ${t.name}, 최근 5시즌 중 3시즌 2차 에이프런 초과 — ${world.season + 7} 1라운드 지명권이 라운드 맨 뒤로 이동`, { teams: [tid], tag: 'league', important: tid === world.userTid });
        }
      }
    }
    // League revenue drives next cap (CBA smoothing ≤10%/yr). Revenue growth is simulated.
    const rng = G.rngOf(world);
    const avgHype = Object.values(world.teams).reduce((a, t) => a + t.fanHype, 0) / Object.keys(world.teams).length;
    const last = world.economy.revenueHistory.length ? world.economy.revenueHistory[world.economy.revenueHistory.length - 1] : leagueRev;
    world.economy.revenueHistory.push(leagueRev);
    const lostF = 1 - ((world.calendar && world.calendar.games) || 82) / 82;
    world.economy.capGrowth = clamp(0.048 + rng.normal(0, 0.02) + (avgHype - 0.5) * 0.04 - lostF * 0.12, -0.02, 0.10); // revenue growth is exogenous (no cap→revenue→cap feedback loop); fan hype nudges it
  }

  // career milestones (regular-season career totals, including the pre-game past since v0.41), checked at season end
  const MILESTONES = { pts: [5000, 10000, 15000, 20000, 25000, 30000], reb: [3000, 6000, 9000, 12000], ast: [2000, 4000, 6000, 8000], gp: [500, 750, 1000, 1250] };
  const MS_KO = { pts: '득점', reb: '리바운드', ast: '어시스트', gp: '출전' };
  // marks milestones already passed before the game starts, so the first season end doesn't announce them
  function seedMilestones(world) { milestones(world, true); }
  function milestones(world, silent) {
    const hits = [];
    for (const p of Object.values(world.players)) {
      if ((!silent && p.status !== 'active') || p.status === 'retired' || !p.stats || !p.stats.length) continue;
      const tot = { pts: 0, reb: 0, ast: 0, gp: 0 };
      for (const x of p.stats) if (!x.playoffs) { tot.pts += x.pts; tot.reb += (x.orb || 0) + (x.drb || 0); tot.ast += x.ast; tot.gp += x.gp; }
      p.milestones = p.milestones || [];
      for (const k of Object.keys(MILESTONES)) for (const m of MILESTONES[k]) {
        const key = k + m; if (tot[k] >= m && !p.milestones.includes(key)) { p.milestones.push(key); hits.push({ p, k, m }); }
      }
    }
    if (silent) return;
    for (const h of hits) {
      const big = h.m === MILESTONES[h.k][MILESTONES[h.k].length - 1] || h.m >= (h.k === 'pts' ? 20000 : h.k === 'gp' ? 1000 : 6000);
      news(world, `[기록] ${h.p.name}, 통산 ${h.m.toLocaleString()} ${MS_KO[h.k]} 돌파`, { teams: [h.p.tid], tag: 'record', important: big || h.p.tid === world.userTid });
      if (h.p.tid === world.userTid && G.Mail) G.Mail.send(world, { cat: 'staff', from: { name: '구단 홍보팀', role: '커뮤니케이션' }, subject: `${h.p.name} 통산 ${h.m.toLocaleString()} ${MS_KO[h.k]}`, body: [`${h.p.name}이(가) 이번 시즌 통산 ${h.m.toLocaleString()} ${MS_KO[h.k]}을 넘어섰습니다.`, '홈 경기에서 기념 영상을 상영할 예정입니다.'], action: { a: 'player', id: h.p.id, label: '선수 카드' } });
    }
    return hits;
  }
  function archiveSeason(world) {
    const rr = realismReport(world);
    world.history.realism = world.history.realism || [];
    // keep summary + user-team rows + 30 largest scoring gaps (save size)
    const gap = rr.rows.slice().sort((a, b) => Math.abs(b.sim.pts - b.real.pts) - Math.abs(a.sim.pts - a.real.pts)).slice(0, 30);
    const mine = rr.rows.filter(x => x.tid === world.userTid);
    world.history.realism.push({ ...rr, rows: [...new Map(mine.concat(gap).map(x => [x.pid, x])).values()] });
    const stand = G.Season.standings(world).map(r => ({ tid: r.tid, w: r.w, l: r.l }));
    const po = world.playoffs;
    const summary = {
      season: world.season, standings: stand, champion: po ? po.champion : null,
      strategies: Object.fromEntries(Object.values(world.teams).map(t => [t.tid, t.strategy])),
      payrolls: Object.fromEntries(Object.keys(world.teams).map(tid => [tid, CBA.payroll(world, tid)])),
      leaders: leaders(world), avgAge: avgAge(world), avgOvr: avgOvr(world),
      ppg: leaguePPG(world), validationErrors: (world.validation || []).length,
      tpaShare: (() => { let a = 0, f = 0; for (const x of seasonLines(world, world.season)) { a += x.s.tpa; f += x.s.fga; } return f ? +(a / f).toFixed(3) : 0; })(),
      avgUsgTend: (() => { const ps = Object.values(world.players).filter(p => p.status === 'active' && p.tid && p.tend); return +(ps.reduce((a, p) => a + p.tend.usg, 0) / Math.max(1, ps.length)).toFixed(2); })(),
      realismR: (() => { const r = realismReport(world); return { pts: r.r.pts != null ? +r.r.pts.toFixed(3) : null, n: r.n }; })(),
    };
    world.history.seasons.push(summary);
    for (const tid of Object.keys(world.teams)) { const r = stand.find(x => x.tid === tid); world.teams[tid].history.push({ season: world.season, w: r.w, l: r.l, strategy: world.teams[tid].strategy, coach: world.teams[tid].coachId, champion: po && po.champion === tid }); }
    // memory: drop box scores of older seasons, keep results
    for (const gid in world.games) if (!gid.includes(String(world.season))) delete world.games[gid];
    return summary;
  }
  function leaders(world) {
    const ls = seasonLines(world, world.season).filter(x => x.s.gp >= 40);
    const top = (k) => { const x = ls.slice().sort((a, b) => b.pg[k] - a.pg[k])[0]; return x ? { name: x.p.name, tid: x.s.tid, v: Math.round(x.pg[k] * 10) / 10 } : null; };
    return { pts: top('pts'), reb: top('reb'), ast: top('ast'), stl: top('stl'), blk: top('blk') };
  }
  function avgAge(world) { const ps = Object.values(world.players).filter(p => p.status === 'active' && p.tid); return ps.reduce((s, p) => s + p.age, 0) / Math.max(1, ps.length); }
  function avgOvr(world) { const ps = Object.values(world.players).filter(p => p.status === 'active' && p.tid && p.contract.type !== 'twoway'); return ps.reduce((s, p) => s + G.Players.ovrOf(p.attrs), 0) / Math.max(1, ps.length); }
  function leaguePPG(world) {
    const gs = Object.values(world.games).filter(g => !g.playoffs && g.gid.startsWith('G' + world.season));
    return gs.length ? gs.reduce((s, g) => s + g.hs + g.as, 0) / (2 * gs.length) : 0;
  }

  // Sim-vs-real report: compares a simulated season with the real 3-season record each player's ratings came from.
  function realismReport(world, season = world.season) {
    const all = seasonLines(world, season);
    const maxGp = all.reduce((m, x) => Math.max(m, x.s.gp), 0);
    const minGp = Math.max(3, Math.min(20, Math.floor(maxGp * 0.5)));
    const ls = all.filter(x => x.s.gp >= minGp && x.p.statBasis);
    const corr = (xs, ys) => { const n = xs.length; if (n < 3) return null; const mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n; let a = 0, b = 0, c = 0; xs.forEach((x, i) => { a += (x - mx) * (ys[i] - my); b += (x - mx) ** 2; c += (ys[i] - my) ** 2; }); return b && c ? a / Math.sqrt(b * c) : null; };
    const rows = ls.map(x => ({ pid: x.p.id, name: x.p.name, tid: x.s.tid, age: x.p.age, gp: x.s.gp,
      sim: { pts: +x.pg.pts.toFixed(1), reb: +x.pg.reb.toFixed(1), ast: +x.pg.ast.toFixed(1), min: +x.pg.min.toFixed(1), tpr: x.s.fga ? +(x.s.tpa / x.s.fga).toFixed(3) : 0 },
      real: { pts: x.p.statBasis.pts, reb: x.p.statBasis.trb, ast: x.p.statBasis.ast, min: x.p.statBasis.role ? x.p.statBasis.role.mpg : null, tpr: x.p.tend && !x.p.tend.derived && x.p.tendHist && x.p.tendHist.length ? x.p.tendHist[0].three : (x.p.tend ? x.p.tend.three : null) } }));
    const pick = k => rows.filter(r => r.real[k] != null);
    const r = {}, mae = {};
    for (const k of ['pts', 'reb', 'ast', 'min']) { const rr = pick(k); r[k] = corr(rr.map(x => x.sim[k]), rr.map(x => x.real[k])); mae[k] = rr.length ? +(rr.reduce((a, x) => a + Math.abs(x.sim[k] - x.real[k]), 0) / rr.length).toFixed(2) : null; }
    return { season, n: rows.length, r, mae, rows, yearsFromBase: season - (G.START_SEASON || 2027) };
  }

  // ---- Long-run compaction (run each rollover): keeps history, drops simulation-only detail that history never needs.
  function compact(world) {
    const out = { archived: 0, purged: 0, ledgerSlim: 0 };
    const keepDraft = new Set(); for (const d of world.history.drafts) for (const r of d.results) keepDraft.add(r.pid);
    const keepR1 = new Set(); for (const d of world.history.drafts) for (const r of d.results) if (r.round === 1) keepR1.add(r.pid);
    for (const id of Object.keys(world.players)) {
      const p = world.players[id];
      const gone = p.status === 'retired' || (p.status === 'overseas' && (p.age >= 33 || (p.overseasSince || world.season) < world.season - 4)); // v0.56: younger players abroad can still return
      const since = p.retired || p.overseasSince || world.season;
      // purge: never played an NBA game, never drafted, gone for >1 season → no history references it
      if (gone && !p.stats.length && !keepDraft.has(id) && !(p.awards || []).length && since < world.season - 1) {
        delete world.players[id]; out.purged++; continue;
      }
      // purge minor careers retired ≥10 seasons: <82 games, no awards/rings/HOF, not a first-round draft record (history keeps season leaders already)
      if (p.archived && since <= world.season - 10 && !(p.awards || []).length && !(p.rings || []).length && !p.hof && !keepR1.has(id) && (p.stats || []).reduce((a, x) => a + (x.gp || 0), 0) < 82) {
        delete world.players[id]; out.purged++; continue;
      }
      // archive: retired more than one season ago → keep bio, stats, awards, transactions, peak OVR
      // (overseas players have no NBA return path yet, so they are archived the same way)
      if (gone && !p.archived && since < world.season - 1) {
        const peak = (p.ovrHist || []).reduce((m, h) => h.ovr > m.ovr ? h : m, { ovr: p.attrs ? G.Players.ovrOf(p.attrs) : 0, season: p.retired });
        p.peak = { ovr: peak.ovr, season: peak.season }; p.injuryCount = (p.injuries || []).length;
        for (const k of ['attrs', 'hidden', 'personality', 'tend', 'tendHist', 'mood', 'statBasis', 'role', 'flags', 'promises', 'injury', 'injuries', 'ovrHist', 'contract', 'extension', 'rust', 'morale', 'lastDelta']) delete p[k];
        if (p.status === 'overseas') { p.status = 'retired'; p.leftFor = 'overseas'; p.retired = p.retired || since; } // aged out abroad → closed career
        p.archived = true; out.archived++;
      }
    }
    const live = new Set(Object.keys(world.players));
    world.freeAgents = world.freeAgents.filter(id => live.has(id));
    for (const [tid, t] of Object.entries(world.trades)) if (Object.keys(t.dest || {}).some(x => x.startsWith('P') && !live.has(x))) delete world.trades[tid];
    for (const [oid, o] of Object.entries(world.offers)) if (!live.has(o.pid)) delete world.offers[oid];
    // ledger: entries older than 3 seasons keep their identity and summary, drop bulky payloads
    for (const e of world.ledger) if (e.season < world.season - 3 && !e.slim) { for (const k of ['assets', 'dest', 'standings', 'lottery', 'list', 'salaries', 'dead']) if (k in e) delete e[k]; e.slim = true; out.ledgerSlim++; }
    // injury history: keep the last 4 seasons (max 10) in detail; older entries fold into per-part counts used for recurrence risk
    for (const p of Object.values(world.players)) {
      if (!p.injuries || !p.injuries.length) continue;
      const keep = p.injuries.filter(x => x.season >= world.season - 3).slice(-10), drop = p.injuries.filter(x => !keep.includes(x));
      if (drop.length) { p.injuryPrior = p.injuryPrior || {}; for (const x of drop) p.injuryPrior[x.part] = (p.injuryPrior[x.part] || 0) + 1; p.injuries = keep; out.injuryFold = (out.injuryFold || 0) + drop.length; }
    }
    for (const p of Object.values(world.players)) {
      if (p.tendHist && p.tendHist.length > 5) p.tendHist = p.tendHist.slice(-5);
      if (p.devNotes && p.devNotes.length > 3) p.devNotes = p.devNotes.slice(-3);
      // v0.27 per-FA-period fields lose meaning once the season has passed
      if (p.glStats) for (const k of Object.keys(p.glStats)) if (Number(k) < world.season - 3) delete p.glStats[k];
      if (p.status !== 'prospect') { for (const k of ['interviews', 'workouts', 'workoutNotes', 'glRecalled']) delete p[k]; if (p.combine && (!p.combine.invited || (p.draft && p.draft.year && p.draft.year < world.season - 1))) delete p.combine; } // measurements matter for the draft they were taken for // pre-draft scouting notes end with the draft
      for (const k of ['faMeet', 'faInterest', 'verbal', 'spurnedBy', 'buyoutMkt', 'buyout']) { const v = p[k]; if (v && (v.season == null ? Object.values(v).every(x => x && x.season < world.season) : v.season < world.season)) delete p[k]; }
      if (p.archived) {
        for (const k of ['devNotes', 'source', 'injuryPrior', 'retireNudge', 'mentorFrac', 'devFocusFrac', 'lastTradedFrom', 'prevSalary', 'lastTid', 'rfa', 'birdTid', 'justExpired', 'renounced', 'signedSeason', 'signedDay', 'draftRights', 'pendingMatch', 'overseasSince', 'devFocus', 'birdYears', 'faSeasons', 'acquiredSeason', 'acquiredDay', 'mentor', 'estOvr', 'breakout', 'tenDays', 'hardship', 'ask', 'tradeRequest', 'denied', 'extGoodwill']) delete p[k];
        if (p.tid === null) delete p.tid;
        if (p.transactions && p.transactions.length > 8) p.transactions = p.transactions.slice(-8); // the player card shows the last 8
      }
    }
    // ledger: routine high-volume entries older than 5 seasons are folded into per-season counts (structural events stay in full)
    const ROUTINE = new Set(['gl-assign', 'gl-recall', 'ex10', 'ex10-affiliate', 'ex10-convert', 'workout-refused', 'combine', 'waiver-clear', 'fa-verbal', 'retire', 'ten-day-end', 'injury', 'signing', 'option', 'draft-pick', 'strategy', 'extension', 'waive', 'ten-day', 'two-way-convert', 'mail-reply', 'scene', 'special-draft', 'expansion-pick', 'dispersal-pick', 'phase', 'discontent', 'auction', 'release']);
    const cut = world.season - 5, kept = [];
    world.ledgerArchive = world.ledgerArchive || {};
    for (const e of world.ledger) {
      if (e.season < cut && ROUTINE.has(e.kind)) { const a = world.ledgerArchive[e.season] || (world.ledgerArchive[e.season] = {}); a[e.kind] = (a[e.kind] || 0) + 1; out.ledgerFold = (out.ledgerFold || 0) + 1; }
      else kept.push(e);
    }
    world.ledger = kept;
    // used draft picks from past drafts (the draft history keeps every result)
    for (const [id, k] of Object.entries(world.picks)) if (k.used && k.year < world.season - 1) { delete world.picks[id]; out.pickFold = (out.pickFold || 0) + 1; }
    if (G.CBA.picksChanged) G.CBA.picksChanged(world);
    // realism detail rows: last 5 seasons in full (seasons keep the summary r)
    for (const r of world.history.realism || []) if (r.season != null && r.season < world.season - 4 && r.rows) { delete r.rows; r.slim = true; }
    // drafts older than 10 seasons keep the first round only
    for (const d of world.history.drafts || []) if (d.year < world.season - 10 && !d.slim) { d.results = d.results.filter(x => x.round === 1); d.slim = true; }
    // team finance history: last 15 seasons
    for (const t of Object.values(world.teams)) if (t.finances && t.finances.history.length > 40) t.finances.history = t.finances.history.slice(-40);
    // finished trade negotiations older than last season (the negotiation inbox shows recent ones; executed trades stay in the ledger)
    for (const [id, t] of Object.entries(world.trades)) if (t.created && t.created.season < world.season - 1 && !['awaiting-user', 'countered', 'agreed'].includes(t.status)) { delete world.trades[id]; out.tradeFold = (out.tradeFold || 0) + 1; }
    // round long floats in hidden traits and tendency history (runs at rollover whether or not the game is saved → deterministic)
    const r3 = x => Math.round(x * 1000) / 1000;
    for (const p of Object.values(world.players)) {
      if (p.hidden) for (const k of ['learn', 'injuryProne']) if (typeof p.hidden[k] === 'number') p.hidden[k] = r3(p.hidden[k]);
      if (p.hidden && typeof p.hidden.load === 'number') p.hidden.load = Math.round(p.hidden.load * 10) / 10;
      if (p.tendHist) for (const h of p.tendHist) for (const k in h) if (typeof h[k] === 'number' && k !== 'season') h[k] = r3(h[k]);
      if (p.mood) for (const k in p.mood) if (typeof p.mood[k] === 'number') p.mood[k] = Math.round(p.mood[k] * 10) / 10;
    }
    // round long floats in tendencies (anchor arithmetic)
    for (const p of Object.values(world.players)) if (p.tend) for (const k in p.tend) if (typeof p.tend[k] === 'number') p.tend[k] = Math.round(p.tend[k] * 1000) / 1000;
    return out;
  }

  G.History = { seedMilestones, playerVotes, VOTE_KO, review, MAJOR, milestones, MILESTONES, compact, realismReport, perGame, seasonLines, awards, finals, finances, archiveSeason, leaders, impact, avgAge, avgOvr, leaguePPG };
})(globalThis.NBAGM = globalThis.NBAGM || {});
