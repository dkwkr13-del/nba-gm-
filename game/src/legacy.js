// History finishing touches (v0.29): All-Star selection and game, retired jersey numbers, retired players becoming coaches.
// Real-world shape: All-Stars are 12 per conference (5 starters by fan/player/media vote: 2 backcourt + 3 frontcourt;
// 7 reserves by the coaches). Clubs retire numbers of franchise icons; many coaches are former players who first spend
// a few years as assistants.
(function (G) {
  'use strict';
  const { clamp, ledger, news } = G.util;

  const isGuard = p => /PG|SG/.test(p.pos.split('/')[0]);
  function jersey(world, p) {
    if (p.jersey == null) p.jersey = [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 21, 22, 23, 24, 25, 30, 32, 33, 34, 35, 41, 44, 50, 55][Math.floor(G.hash01('jersey', p.id) * 30)];
    return p.jersey;
  }
  function score(world, x) {
    const pg = x.pg, st = (world.standingsCache || {})[x.s.tid] || { w: 1, l: 1 };
    const wp = st.w / Math.max(1, st.w + st.l);
    return pg.pts + 0.45 * pg.reb + 0.75 * pg.ast + 1.1 * (pg.stl + pg.blk) + ((pg.ts || 0.56) - 0.56) * 40 + wp * 8;
  }
  function allStar(world) {
    const H = world.history; H.allStars = H.allStars || [];
    if (H.allStars.some(a => a.season === world.season)) return null;
    const played = Math.max(1, ...Object.values(world.standingsCache || {}).map(s => s.w + s.l));
    const lines = G.History.seasonLines(world, world.season).filter(x => x.s.gp >= Math.max(10, played * 0.55) && x.pg.min >= 22 && world.teams[x.s.tid]);
    const out = { season: world.season, East: [], West: [], starters: [] };
    for (const conf of ['East', 'West']) {
      const pool = lines.filter(x => world.teams[x.s.tid].conf === conf).map(x => ({ x, sc: score(world, x), pop: score(world, x) + (world.teams[x.s.tid].fanHype || 0.5) * 3 + (x.p.allStars || []).length * 0.6 + G.hashNormal('asfan', x.p.id, world.season) * 1.5 }));
      // fans/players/media: starters by popularity-weighted score; coaches: reserves by score, at least 2 guards & 3 frontcourt
      const st = pool.filter(z => isGuard(z.x.p)).sort((a, b) => b.pop - a.pop).slice(0, 2).concat(pool.filter(z => !isGuard(z.x.p)).sort((a, b) => b.pop - a.pop).slice(0, 3));
      const rest = pool.filter(z => !st.includes(z)).sort((a, b) => b.sc - a.sc);
      const res = [];
      for (const need of [[isGuard, 2], [p => !isGuard(p), 3]]) for (const z of rest) { if (res.filter(r => need[0](r.x.p)).length >= need[1]) break; if (need[0](z.x.p) && !res.includes(z)) res.push(z); }
      for (const z of rest) { if (res.length >= 7) break; if (!res.includes(z)) res.push(z); }
      for (const z of st.concat(res)) {
        const p = z.x.p; (p.allStars = p.allStars || []).push(world.season); p.awards.push({ season: world.season, award: st.includes(z) ? '올스타(선발)' : '올스타' });
        out[conf].push({ pid: p.id, name: p.name, tid: z.x.s.tid, starter: st.includes(z) });
      }
    }
    // the game: deterministic, the better side usually wins; MVP from the winners
    const side = c => out[c].reduce((a, r) => a + G.Players.ovrOf(world.players[r.pid].attrs), 0);
    const eastWin = G.hash01('asg', world.season) < clamp(0.5 + (side('East') - side('West')) / 400, 0.2, 0.8);
    const winners = out[eastWin ? 'East' : 'West'];
    const mvp = winners.slice().sort((a, b) => (G.Players.ovrOf(world.players[b.pid].attrs) + G.hashNormal('asmvp', b.pid, world.season) * 4) - (G.Players.ovrOf(world.players[a.pid].attrs) + G.hashNormal('asmvp', a.pid, world.season) * 4))[0];
    const base = 160 + Math.floor(G.hash01('asscore', world.season) * 30);
    out.result = { winner: eastWin ? 'East' : 'West', w: base + 4 + Math.floor(G.hash01('asm', world.season) * 15), l: base };
    if (mvp) { out.mvp = mvp; world.players[mvp.pid].awards.push({ season: world.season, award: '올스타 MVP' }); }
    H.allStars.push(out);
    ledger(world, 'all-star', { east: out.East.length, west: out.West.length, mvp: mvp && mvp.pid });
    news(world, `[올스타] ${G.util.seasonLabel(world.season)} 올스타 발표 — 동부·서부 각 12명${mvp ? ` · 올스타전 ${out.result.winner === 'East' ? '동부' : '서부'} ${out.result.w}-${out.result.l} 승, MVP ${mvp.name}` : ''}`, { tag: 'award', important: true });
    const ours = out.East.concat(out.West).filter(r => r.tid === world.userTid);
    if (ours.length && G.Mail) G.Mail.send(world, { cat: 'league', from: { name: '리그 사무국', role: '커미셔너 오피스' }, subject: `올스타 선정: ${ours.map(r => r.name).join(', ')}`, body: [`${ours.map(r => `${r.name}${r.starter ? '(선발)' : ''}`).join(', ')}가 ${G.util.seasonLabel(world.season)} 올스타로 선정되었습니다.`, '팬들의 관심이 커집니다.'] });
    if (ours.length) { const t = world.teams[world.userTid]; t.fanHype = Math.min(1, (t.fanHype || 0.5) + 0.01 * ours.length); }
    return out;
  }

  // Retired numbers: the club where a player built his legacy hangs his jersey.
  function legacyWith(world, p) {
    const by = {};
    for (const s of p.stats) if (!s.playoffs && s.tid) { const b = by[s.tid] = by[s.tid] || { gp: 0, seasons: new Set() }; b.gp += s.gp; b.seasons.add(s.season); }
    const best = Object.entries(by).sort((a, b) => b[1].gp - a[1].gp)[0];
    if (!best) return null;
    const [tid, b] = best, seasons = [...b.seasons];
    const as = (p.allStars || []).filter(y => seasons.includes(y)).length;
    const mvps = p.awards.filter(a => (a.award === 'MVP' || a.award === '파이널 MVP') && seasons.includes(a.season)).length;
    const rings = (p.rings || []).filter(y => seasons.includes(y)).length;
    return { tid, gp: b.gp, seasons: seasons.length, as, mvps, rings };
  }
  function onRetire(world, p) {
    const L = legacyWith(world, p);
    if (L && world.teams[L.tid] && L.seasons >= 5 && (L.mvps >= 1 || L.as >= 3 || (L.rings >= 1 && L.seasons >= 7 && L.as >= 1) || L.gp >= 820)) {
      const t = world.teams[L.tid]; t.retiredNumbers = t.retiredNumbers || [];
      if (!t.retiredNumbers.some(r => r.pid === p.id)) {
        let num = jersey(world, p); while (t.retiredNumbers.some(r => r.num === num)) num = (num + 1) % 100;
        const why = L.mvps ? `MVP ${L.mvps}회` : L.as >= 3 ? `올스타 ${L.as}회` : L.rings ? `우승 ${L.rings}회` : `${L.gp}경기`;
        t.retiredNumbers.push({ num, pid: p.id, name: p.name, season: world.season + 1, why, seasons: L.seasons });
        ledger(world, 'number-retired', { tid: L.tid, pid: p.id, num });
        news(world, `[영구결번] ${t.name}, ${p.name}의 ${num}번 영구결번 (${L.seasons}시즌 · ${why})`, { teams: [L.tid], tag: 'history', important: L.tid === world.userTid });
        if (L.tid === world.userTid && G.Mail) G.Mail.send(world, { cat: 'owner', from: { name: t.owner ? t.owner.name : '구단주', role: '구단주', tid: L.tid }, subject: `${p.name} ${num}번 영구결번식을 열겠소`, replyKind: 'jersey', data: { pid: p.id }, expires: { season: world.season + 1, phase: 'regular' }, defaultKey: 'B',
          body: [`${p.name}가 은퇴했소. 우리 구단에서 ${L.seasons}시즌을 뛰었고 ${why}의 업적을 남겼소.`, '다음 시즌 홈 경기에서 영구결번식을 열려 하오. 규모는 어떻게 하겠소?'],
          replies: [{ key: 'A', label: '성대하게 — 하프타임 행사와 기념 영상', effect: '현금 −$1M, 팬 열기 +' }, { key: 'B', label: '간소하게 경기 전 행사로', effect: '비용 없음' }] });
      }
    }
    toCoach(world, p);
  }
  // Former players with a high basketball IQ and leadership may start a coaching path (assistant years first).
  function toCoach(world, p) {
    const a = p.attrs || {}, pers = p.personality || {};
    const gp = p.stats.filter(s => !s.playoffs).reduce((x, s) => x + s.gp, 0);
    const iq = ((a.biq || 50) + (a.siq || 50) + (a.diq || 50)) / 3;
    const fit = (iq - 60) / 20 + ((pers.leadership || 50) - 50) / 40 + ((pers.coachable || 50) - 50) / 80 + Math.min(1, gp / 700) * 0.5;
    if (p.age > 42 || gp < 250 || fit < 0.6 || G.hash01('tocoach', p.id) > 0.35 + fit * 0.15) return null;
    const rng = G.rngOf(world);
    const c = G.World.makeCoach(world, rng, {});
    const shotThree = p.tend ? p.tend.three : 0.35;
    Object.assign(c, { name: p.name, age: p.age + 3, formerPlayer: p.id, availableFrom: world.season + 3,
      quality: clamp(Math.round(48 + (iq - 60) * 0.6 + ((pers.leadership || 50) - 50) * 0.2 + G.hashNormal('cq', p.id) * 6), 35, 85),
      threeBias: clamp(0.3 + shotThree, 0, 1), youthTrust: clamp(0.5 + ((pers.coachable || 50) - 50) / 150, 0, 1), ego: clamp(pers.ego || 50, 5, 95) });
    ledger(world, 'player-to-coach', { pid: p.id, coach: c.id });
    if (gp >= 600) news(world, `${p.name}, 은퇴 후 지도자의 길로 — 어시스턴트 코치로 출발(${world.season + 2}-${String(world.season + 3).slice(2)} 시즌부터 감독 후보)`, { tag: 'staff' });
    return c;
  }
  function jerseyReply(world, m, key) {
    const t = world.teams[world.userTid];
    if (key === 'A') { t.finances.cash -= 1e6; t.fanHype = Math.min(1, (t.fanHype || 0.5) + 0.04); return '팬들이 몰려들었소. 팬 열기 +4%p (현금 −$1M)'; }
    t.fanHype = Math.min(1, (t.fanHype || 0.5) + 0.01); return '조촐하지만 의미 있는 행사였소. 팬 열기 +1%p';
  }

  // v0.40 Hall of Fame odds. The induction rule (Dev.retire) is 20,000 career points or 4 All-NBA/MVP/Finals MVP
  // honours. Project both forward from recent form over an expected remaining career, then squash to a probability.
  function hofOdds(world, p) {
    const AWD = /All-NBA|MVP|파이널 MVP/;
    const tot = G.Dev.careerTotals(p), honours = (p.awards || []).filter(a => AWD.test(a.award)).length;
    if (p.hof) return { prob: 1, done: true, pts: tot.pts, honours, projPts: tot.pts, projHon: honours };
    if (p.status === 'retired') return { prob: 0, done: true, pts: tot.pts, honours, projPts: tot.pts, projHon: honours };
    const reg = p.stats.filter(s => !s.playoffs);
    const seasons = [...new Set(reg.map(s => s.season))].sort((a, b) => b - a).slice(0, 3);
    let gp = 0, pts = 0; for (const s of reg) if (seasons.includes(s.season)) { gp += s.gp; pts += s.pts; }
    const ppg = gp ? pts / gp : 0, gpPer = seasons.length ? Math.min(78, gp / seasons.length) : 0;
    const ovr = G.Scouting.trueOvr ? G.Scouting.trueOvr(p) : 60;
    const left = Math.max(0, Math.min(16, 34.5 - p.age)) * (ovr >= 72 ? 1 : ovr >= 65 ? 0.75 : 0.45);
    // production fades: ~6% a year on average over what is left
    const fade = n => { let f = 0; for (let i = 0; i < Math.floor(n); i++) f += Math.pow(0.94, i); return f + (n % 1) * Math.pow(0.94, Math.floor(n)); };
    const projPts = Math.round(tot.pts + ppg * gpPer * fade(left));
    const recentHon = (p.awards || []).filter(a => AWD.test(a.award) && seasons.includes(a.season)).length / Math.max(1, seasons.length);
    const projHon = +(honours + recentHon * fade(Math.min(left, 8)) * 0.8).toFixed(1);
    const score = Math.max(projPts / 20000, projHon / 4);
    let prob = 1 / (1 + Math.exp(-(score - 1) * 7));
    if (honours >= 4 || tot.pts >= 20000) prob = Math.max(prob, 0.99); // already meets the induction rule (v0.42 fix: was 50% with no career left)
    return { prob: +prob.toFixed(3), done: false, pts: tot.pts, honours, projPts, projHon, left: +left.toFixed(1), ppg: +ppg.toFixed(1) };
  }

  G.Legacy = { hofOdds, jersey, score, allStar, legacyWith, onRetire, toCoach, jerseyReply };
})(globalThis.NBAGM = globalThis.NBAGM || {});
