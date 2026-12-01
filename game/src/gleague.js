// G League (v0.29, lightweight): affiliates, assignments and recalls, two-way and affiliate players' G League games,
// Exhibit 10 camp deals that turn into affiliate players, and an affiliate standings table. G League minutes count
// (at 40%, for players short of NBA minutes) towards the playing-time factor of young players' development.
// Real rules used: assignment for players with ≤3 years of service (veterans only with consent); Exhibit 10 = one-year
// minimum, non-guaranteed camp deal, up to 6 per team, convertible to two-way; if waived and he joins the affiliate for
// 60+ days he earns a bonus (up to $77.5K in 2023-24; simulated with the same figure).
(function (G) {
  'use strict';
  const { clamp, ledger, news, nextId, fmtM } = G.util;
  const CBA = G.CBA;
  const EX10_MAX = 6, EX10_BONUS = 77500, GAME_P = 50 / 172;

  function affName(world, tid) { const t = world.teams[tid]; const city = (t.name || t.abbr).split(' ').slice(0, -1).join(' ') || t.abbr; return `${city} G리그`; }
  function eligible(world, tid, p) {
    if (!p || p.tid !== tid || !p.contract) return { ok: false, why: '우리 선수가 아닙니다.' };
    if (p.injury && p.injury.days > 0) return { ok: false, why: '부상 중입니다.' };
    if ((p.yos || 0) > 3) {
      const ego = (p.personality && p.personality.ego) || 50;
      if (ego > 55 || p.age >= 27) return { ok: false, why: '4년차 이상 베테랑은 본인 동의가 필요합니다 — 거절했습니다.' };
    }
    return { ok: true };
  }
  function assign(world, tid, pid) {
    if (!['regular', 'preseason'].includes(world.phase)) return { ok: false, error: 'G리그 어사인먼트는 시즌 중에만 가능합니다.' };
    const p = world.players[pid], e = eligible(world, tid, p);
    if (!e.ok) return { ok: false, error: e.why };
    if (p.assigned) return { ok: false, error: '이미 G리그에 있습니다.' };
    p.assigned = { tid, since: world.day, season: world.season };
    ledger(world, 'gl-assign', { pid, tid });
    if (tid === world.userTid) world.decisions.push({ season: world.season, day: world.day, kind: 'gleague', text: `${p.name} G리그 어사인 (${affName(world, tid)})` });
    return { ok: true };
  }
  function recall(world, tid, pid) {
    const p = world.players[pid];
    if (!p || !p.assigned || p.assigned.tid !== tid) return { ok: false, error: 'G리그에 보낸 선수가 아닙니다.' };
    p.assigned = null;
    ledger(world, 'gl-recall', { pid, tid });
    if (tid === world.userTid) world.decisions.push({ season: world.season, day: world.day, kind: 'gleague', text: `${p.name} 콜업(복귀)` });
    return { ok: true };
  }
  // Players who suit up for a club's affiliate today
  function affiliateRoster(world, tid) {
    const out = [];
    for (const id of world.teamRoster[tid] || []) { const p = world.players[id]; if (p && (p.assigned && p.assigned.tid === tid || p.contract.type === 'twoway')) out.push(p); }
    for (const id of world.freeAgents) { const p = world.players[id]; if (p && p.status === 'fa' && p.gl && p.gl.tid === tid && p.gl.season === world.season) out.push(p); }
    return out;
  }
  function glLine(world, p, minutes, day) {
    const a = p.attrs, o = G.Players.ovrOf(a), n = k => G.hashNormal('gl', p.id, world.season, day, k);
    const lvl = o - 50; // G League level ≈ 50 OVR
    const per36 = { pts: clamp(10 + lvl * 0.7 + n('p') * 4, 2, 40), reb: clamp(3 + (a.dreb + a.oreb - 80) * 0.06 + n('r') * 1.5, 1, 18), ast: clamp(1.5 + (a.pass - 45) * 0.08 + n('a') * 1.2, 0, 12) };
    const f = minutes / 36;
    return { min: minutes, pts: Math.round(per36.pts * f), reb: Math.round(per36.reb * f), ast: Math.round(per36.ast * f) };
  }
  function daily(world) {
    if (world.phase !== 'regular') return;
    const gl = world.gleague = world.gleague || { seasons: {} };
    const S = gl.seasons[world.season] = gl.seasons[world.season] || { standings: {} };
    for (const tid of Object.keys(world.teams)) {
      if (G.hash01('glgame', tid, world.season, world.day) > GAME_P) continue;
      const ros = affiliateRoster(world, tid).filter(p => !(p.injury && p.injury.days > 0));
      // affiliate team result: strength of who plays vs a G League average side
      const top = ros.map(p => G.Players.ovrOf(p.attrs)).sort((a, b) => b - a).slice(0, 8);
      const str = top.length ? top.reduce((a, b) => a + b, 0) / top.length : 48;
      const st = S.standings[tid] = S.standings[tid] || { w: 0, l: 0 };
      if (G.hash01('glres', tid, world.season, world.day) < clamp(0.5 + (str - 53) * 0.03, 0.15, 0.85)) st.w++; else st.l++;
      ros.sort((a, b) => G.Players.ovrOf(b.attrs) - G.Players.ovrOf(a.attrs));
      ros.forEach((p, i) => {
        const mins = clamp(36 - i * 3.2 + G.hashNormal('glmin', p.id, world.day) * 3, 8, 40);
        const l = glLine(world, p, Math.round(mins), world.day);
        const tot = (p.glStats = p.glStats || {})[world.season] = p.glStats[world.season] || { gp: 0, min: 0, pts: 0, reb: 0, ast: 0, tid };
        tot.gp++; for (const k of ['min', 'pts', 'reb', 'ast']) tot[k] += l[k];
      });
    }
  }
  // AI: send young non-rotation players down, bring them back when injuries thin the roster
  function aiManage(world) {
    if (world.phase !== 'regular' || world.day % 7 !== 2) return;
    for (const tid of Object.keys(world.teams)) {
      if (tid === world.userTid) continue;
      const ros = world.teamRoster[tid].map(id => world.players[id]);
      let healthy = ros.filter(p => !(p.injury && p.injury.days > 0) && !p.assigned && p.contract.type !== 'twoway').length;
      // hysteresis (v0.30): recall only when the active group falls below 10, send down only while 12+ stay healthy,
      // and never re-assign a player within three weeks of a recall (no assign/recall churn)
      if (healthy < 10) { for (const p of ros.filter(p => p.assigned)) { recall(world, tid, p.id); p.glRecalled = { season: world.season, day: world.day }; } continue; }
      const order = ros.filter(p => p.contract.type !== 'twoway').map(p => ({ p, o: G.Scouting.obsOvr(world, tid, p) })).sort((a, b) => b.o - a.o);
      for (const { p } of order.slice(11)) {
        if (healthy <= 12) break;
        const recent = p.glRecalled && p.glRecalled.season === world.season && world.day - p.glRecalled.day < 21;
        if (!p.assigned && !recent && p.age <= 23 && (p.yos || 0) <= 3 && eligible(world, tid, p).ok && assign(world, tid, p.id).ok) healthy--;
      }
    }
  }

  // ---- Exhibit 10 (camp deals)
  function ex10List(world, tid) { return Object.values(world.players).filter(p => p.status === 'camp' && p.camp && p.camp.tid === tid); }
  function signEx10(world, tid, pid) {
    if (world.phase !== 'freeagency' && world.phase !== 'preseason') return { ok: false, error: 'Exhibit 10은 오프시즌(캠프 전)에만 가능합니다.' };
    const p = world.players[pid];
    if (!p || p.status !== 'fa') return { ok: false, error: 'FA 선수가 아닙니다.' };
    if (G.FA.frozen && G.FA.frozen(world)) return { ok: false, error: '직장폐쇄 중에는 계약할 수 없습니다.' };
    if (ex10List(world, tid).length >= EX10_MAX) return { ok: false, error: `Exhibit 10은 구단당 ${EX10_MAX}명까지입니다.` };
    if ((p.yos || 0) > 3 || p.age > 27) return { ok: false, error: 'Exhibit 10 대상(젊은 선수·NBA 경력 3년 이하)이 아닙니다.' };
    if (G.FA.consensusOvr(world, p) > 66 && G.hash01('ex10no', p.id, tid) < 0.7) return { ok: false, error: `${p.name} 측: 보장 계약을 원합니다(캠프 계약 거절).` };
    world.freeAgents = world.freeAgents.filter(id => id !== pid);
    p.status = 'camp'; p.camp = { tid, season: world.season };
    ledger(world, 'ex10', { pid, tid });
    if (tid === world.userTid) world.decisions.push({ season: world.season, day: world.day, kind: 'ex10', text: `${p.name} Exhibit 10 캠프 계약` });
    return { ok: true };
  }
  // camp decision for one player: 'standard' | 'twoway' | 'affiliate'
  function campDecide(world, pid, choice) {
    const p = world.players[pid]; if (!p || p.status !== 'camp') return { ok: false, error: '캠프 선수가 아닙니다.' };
    const tid = p.camp.tid, season = world.season;
    p.status = 'fa'; if (!world.freeAgents.includes(pid)) world.freeAgents.push(pid);
    if (choice === 'standard' || choice === 'twoway') {
      const o = { id: nextId(world, 'O'), pid, tid, salaries: [choice === 'twoway' ? CBA.rules(world, season).twoWay : CBA.minSalary(world, p.yos || 0, season)], years: choice === 'twoway' ? 2 : 1, startSeason: season, type: choice === 'twoway' ? 'twoway' : 'min', status: 'pending', day: world.day, faDay: world.faDay || 0, season };
      if (choice === 'twoway') o.salaries = [o.salaries[0], o.salaries[0]];
      world.offers[o.id] = o;
      if (G.FA.sign(world, o)) { p.camp = null; ledger(world, 'ex10-convert', { pid, tid, to: choice }); return { ok: true, text: `${p.name} ${choice === 'twoway' ? '투웨이' : '정규'} 계약 전환` }; }
      p.status = 'camp'; world.freeAgents = world.freeAgents.filter(id => id !== pid);
      return { ok: false, error: (o.errors || ['계약 불가']).join(' ') };
    }
    // waived → joins the affiliate, earns the bonus
    p.camp = null; p.gl = { tid, season, bonus: EX10_BONUS };
    world.teams[tid].finances.cash -= EX10_BONUS;
    ledger(world, 'ex10-affiliate', { pid, tid });
    return { ok: true, text: `${p.name} 방출 → ${affName(world, tid)} 합류 (보너스 ${fmtM(EX10_BONUS)})` };
  }
  // Start of the regular season: every remaining camp player is decided (AI by value; the user's default is the affiliate).
  function campCuts(world) {
    for (const p of Object.values(world.players).filter(x => x.status === 'camp' && x.camp)) {
      const tid = p.camp.tid;
      if (tid === world.userTid) { campDecide(world, p.id, 'affiliate'); continue; }
      const rc = CBA.rosterCounts(world, tid), o = G.Scouting.obsOvr(world, tid, p);
      const worst = world.teamRoster[tid].map(id => world.players[id]).filter(q => q.contract.type !== 'twoway').map(q => G.Scouting.obsOvr(world, tid, q)).sort((a, b) => a - b)[0] || 0;
      if (rc.standard < 15 && o >= worst - 1) campDecide(world, p.id, 'standard');
      else if (rc.twoWay < 3 && (p.yos || 0) <= 3) campDecide(world, p.id, 'twoway');
      else campDecide(world, p.id, 'affiliate');
    }
  }
  function aiEx10(world) {
    const pool = world.freeAgents.map(id => world.players[id]).filter(p => p && p.status === 'fa' && (p.yos || 0) <= 2 && p.age <= 25 && p.attrs).map(p => ({ p, c: G.FA.consensusOvr(world, p) })).filter(x => x.c >= 46 && x.c <= 63).sort((a, b) => b.c - a.c);
    let i = 0;
    for (const tid of Object.keys(world.teams)) {
      if (tid === world.userTid) continue;
      const n = 1 + Math.floor(G.hash01('ex10n', tid, world.season) * 3);
      for (let k = 0; k < n && i < pool.length; k++, i++) signEx10(world, tid, pool[i].p.id);
    }
  }
  // a signing elsewhere ends affiliate status (handled lazily: gl only counts while the player is a free agent)
  function affiliatePlayers(world, tid) { return world.freeAgents.map(id => world.players[id]).filter(p => p && p.status === 'fa' && p.gl && p.gl.tid === tid && p.gl.season === world.season); }

  G.GLeague = { EX10_MAX, EX10_BONUS, affName, eligible, assign, recall, affiliateRoster, daily, aiManage, ex10List, signEx10, campDecide, campCuts, aiEx10, affiliatePlayers };
})(globalThis.NBAGM = globalThis.NBAGM || {});
