// Waiver wire and buyout market (v0.27).
// Real NBA: a player waived during the season sits on waivers for 48 hours; any club may claim him (worst record first)
// and takes over his contract, which wipes the waiving club's dead money. After the trade deadline, rebuilding clubs
// buy out veterans (the player gives back part of what he is owed); once he clears waivers, contenders bid for him.
// v0.26 diagnosis: claims were ~0.03/season because every club carried 15 players and claims never cut anyone, and
// nothing reached the wire after camp. Fixes: claim-and-cut, a real 2-day wire, in-season churn and buyouts.
(function (G) {
  'use strict';
  const { clamp, ledger, news, nextId, fmtM } = G.util;
  const CBA = G.CBA;
  const WIRE_DAYS = 2, MARKET_DAYS = 3, BUYOUT_WINDOW = 16;

  function wire(world) { return (world.waiverWire = world.waiverWire || []); }
  const stand = world => (world.standingsCache && Object.keys(world.standingsCache).length) ? G.Season.standings(world).slice().reverse().map(x => x.tid) : Object.keys(world.teams);
  const minOf = (world, p) => CBA.minSalary(world, p.yos || 0, world.season);

  // Lowest-value end-of-bench player a club would cut to make room (cheap or non-guaranteed only).
  function cutCandidate(world, tid, except) {
    const season = world.season;
    const ps = world.teamRoster[tid].map(id => world.players[id]).filter(p => p.id !== except && p.contract && p.contract.type !== 'twoway' && p.contract.type !== 'ten-day' && !(p.injury && p.injury.days > 20) && (CBA.salaryIn(p.contract, season) <= minOf(world, p) * 1.3 || p.contract.guaranteed === false) && !(p.signedSeason === season && world.day - (p.signedDay || 0) < 10));
    if (!ps.length) return null;
    return ps.map(p => ({ p, v: G.Value.playerValue(world, tid, p, { taxAware: false }) })).sort((a, b) => a.v - b.v)[0];
  }
  // best free agent available today (consensus view), cached per day
  function faTop(world) {
    const k = `${world.season}:${world.phase}:${world.day}`;
    if (world._faTop && world._faTop.k === k) return world._faTop.v;
    let v = 0; for (const id of world.freeAgents) { const p = world.players[id]; if (p && p.status === 'fa' && p.attrs && !(p.buyoutMkt && !p.buyoutMkt.closed)) v = Math.max(v, G.FA.consensusOvr(world, p)); }
    Object.defineProperty(world, '_faTop', { value: { k, v }, writable: true, configurable: true, enumerable: false });
    return v;
  }
  // Can this club take the player's contract? Returns { ok, cut } (cut = player to release first).
  function claimFit(world, tid, p, sal, contract, user) {
    const r = CBA.rules(world, world.season), minS = minOf(world, p);
    const pay = CBA.payroll(world, tid, world.season);
    // A traded player exception can absorb a claimed contract (real CBA), within the same apron limits as trades.
    let tpe = null;
    if (!(pay + sal <= r.cap || sal <= minS * 1.05)) {
      tpe = pay <= r.apron2 && pay + sal <= r.apron1 ? CBA.tpeList(world, tid).filter(x => x.amount + 250000 >= sal && !x.aggregated).sort((a, b) => a.amount - b.amount)[0] : null;
      if (!tpe) return { ok: false, why: '캡 스페이스 부족(최저 연봉 수준 계약이나 충분한 TPE가 있어야 클레임 가능)' };
    }
    const full = CBA.rosterCounts(world, tid).standard >= CBA.maxStandard(world);
    if (user) return full ? { ok: false, why: '정규 로스터가 가득 찼습니다(먼저 방출 필요).' } : { ok: true, tpe };
    const t = world.teams[tid];
    if (t.lastClaim && t.lastClaim.season === world.season && world.day - t.lastClaim.day < 25) return { ok: false }; // front offices do not live on the wire
    // why claim (and inherit the contract) when he would clear and sign for the minimum — or a free agent as good is out there?
    if (G.Scouting.obsOvr(world, tid, p) < faTop(world) + 3) return { ok: false };
    const v = G.Value.playerValue(world, tid, { ...p, contract });
    if (v < (sal <= minS * 1.05 ? 0.03 : 0.05)) return { ok: false };
    if (!full) return { ok: true, v, tpe };
    const c = cutCandidate(world, tid, p.id);
    if (!c || v - c.v < 0.045) return { ok: false };
    return { ok: true, cut: c.p, v, tpe };
  }
  function award(world, p, fromTid, tid, entry, cut, tpe) {
    if (cut) G.FA.waive(world, tid, cut.id, { note: `${p.name} 클레임 자리 확보` });
    if (tpe) { const x = (world.teams[tid].tpes || []).find(y => y.id === tpe.id); if (x) x.amount = Math.max(0, x.amount - CBA.salaryIn({ ...p.contract, expired: false }, world.season)); }
    const restore = { ...p.contract, expired: false, waived: false };
    const sal = CBA.salaryIn(restore, world.season);
    p.contract = restore; p.status = 'active'; p.tid = tid; p.birdTid = tid; p.devFocus = null; p.mentor = null; p.buyout = null;
    world.freeAgents = world.freeAgents.filter(id => id !== p.id);
    if (!world.teamRoster[tid].includes(p.id)) world.teamRoster[tid].push(p.id);
    const ft = world.teams[fromTid];
    if (ft) ft.deadMoney = (ft.deadMoney || []).filter(d => !(d.wpid === p.id && d.wid === entry.wid));
    world.teams[tid].lastClaim = { season: world.season, day: world.day };
    p.transactions.push({ season: world.season, day: world.day, kind: 'waiver-claim', from: fromTid, to: tid });
    ledger(world, 'waiver-claim', { pid: p.id, from: fromTid, to: tid, salary: sal, cut: cut ? cut.id : null, tpe: tpe ? tpe.id : null });
    news(world, `${world.teams[tid].abbr}, 웨이버 클레임으로 ${p.name} 영입 (${ft ? ft.abbr : '?'} 방출, 계약 승계 ${fmtM(sal)}${tpe ? ' · TPE 사용' : ''})${cut ? ` — 자리 확보 위해 ${cut.name} 방출` : ''}`, { teams: [tid, fromTid], tag: 'transaction', important: fromTid === world.userTid || tid === world.userTid });
    if (tid === world.userTid) world.inbox.push({ id: nextId(world, 'I'), kind: 'waiver-won', pid: p.id, text: `웨이버 클레임 성공 — ${p.name} 합류 (계약 ${fmtM(sal)} 승계)`, stop: false, day: world.day, season: world.season });
    return tid;
  }

  // Put a just-waived player on the wire (regular season only). Called by FA.waive.
  function place(world, p, fromTid, dead, opts = {}) {
    const wid = nextId(world, 'WV');
    for (const d of dead) { d.wpid = p.id; d.wid = wid; }
    world.freeAgents = world.freeAgents.filter(id => id !== p.id);
    p.status = 'waivers';
    const sal = CBA.salaryIn({ ...p.contract, expired: false }, world.season);
    const e = { wid, pid: p.id, from: fromTid, day: world.day, until: world.day + WIRE_DAYS, season: world.season, salary: sal, claims: [], buyout: !!opts.buyout };
    wire(world).push(e);
    return e;
  }
  function userClaim(world, pid, on = true) {
    const e = wire(world).find(x => x.pid === pid);
    if (!e) return { ok: false, error: '웨이버 명단에 없는 선수입니다.' };
    const u = world.userTid;
    if (e.from === u) return { ok: false, error: '우리가 방출한 선수는 클레임할 수 없습니다.' };
    if (!on) { e.claims = e.claims.filter(t => t !== u); return { ok: true, text: '클레임 취소' }; }
    const p = world.players[pid];
    const fit = claimFit(world, u, p, e.salary, { ...p.contract, expired: false, waived: false }, true);
    if (!fit.ok) return { ok: false, error: fit.why };
    if (!e.claims.includes(u)) e.claims.push(u);
    world.decisions.push({ season: world.season, day: world.day, kind: 'waiver-claim', text: `${p.name} 웨이버 클레임 신청 (${fmtM(e.salary)} 승계)` });
    return { ok: true, text: `클레임 신청 — 마감 시 우선순위(성적 역순) 상위 구단이 클레임하면 그 구단이 데려갑니다.` };
  }
  function clear(world, e) {
    const p = world.players[e.pid];
    if (!p || p.status !== 'waivers') return;
    const order = stand(world);
    for (const tid of order) {
      if (tid === e.from || !world.teams[tid]) continue;
      const contract = { ...p.contract, expired: false, waived: false };
      if (tid === world.userTid) {
        if (!e.claims.includes(tid)) continue;
        const fit = claimFit(world, tid, p, e.salary, contract, true);
        if (fit.ok) return award(world, p, e.from, tid, e, null, fit.tpe);
        world.inbox.push({ id: nextId(world, 'I'), kind: 'waiver-fail', pid: p.id, text: `${p.name} 클레임 무효 — ${fit.why}`, stop: false, day: world.day, season: world.season });
        continue;
      }
      const fit = claimFit(world, tid, p, e.salary, contract, false);
      if (fit.ok) return award(world, p, e.from, tid, e, fit.cut, fit.tpe);
    }
    // cleared waivers → free agent (the waiving club keeps paying)
    p.status = 'fa';
    if (!world.freeAgents.includes(p.id)) world.freeAgents.push(p.id);
    ledger(world, 'waiver-clear', { pid: p.id, from: e.from, buyout: e.buyout });
    if (p.buyout && p.buyout.season === world.season) openMarket(world, p);
    return null;
  }
  function resolve(world, force) {
    const w = wire(world); if (!w.length) return;
    const due = w.filter(e => force || world.day >= e.until || e.season !== world.season);
    world.waiverWire = w.filter(e => !due.includes(e));
    for (const e of due) clear(world, e);
  }

  // ---- buyouts
  // Remaining money owed: rest of this season (pro-rated) + later seasons.
  function owed(world, p) {
    const c = p.contract; if (!c) return 0;
    const regDays = (world.calendar && world.calendar.regDays) || 172;
    let o = CBA.salaryIn(c, world.season) * clamp(1 - world.day / regDays, 0, 1);
    for (let s = world.season + 1; s <= c.end; s++) o += CBA.salaryIn(c, s);
    return Math.round(o);
  }
  // The player's side: how much he gives back (what he expects to earn back on a minimum deal elsewhere) and whether he agrees.
  function buyoutTerms(world, tid, pid) {
    const p = world.players[pid];
    if (!p || p.tid !== tid) return { ok: false, error: '해당 구단 소속이 아닙니다.' };
    if (world.phase !== 'regular' || world.day <= world.calendar.tradeDeadline || world.day > world.calendar.tradeDeadline + BUYOUT_WINDOW) return { ok: false, error: `바이아웃은 트레이드 마감 후 ${BUYOUT_WINDOW}일 안에만 가능합니다(플레이오프 출전 자격 기한).` };
    if (!p.contract || p.contract.type === 'twoway' || p.contract.type === 'ten-day' || p.contract.guaranteed === false) return { ok: false, error: '바이아웃 대상 계약이 아닙니다.' };
    const total = owed(world, p);
    const minS = minOf(world, p);
    if (CBA.salaryIn(p.contract, world.season) <= minS * 1.2) return { ok: false, error: '최저 연봉 수준 계약은 바이아웃 대신 일반 방출합니다.' };
    const regDays = world.calendar.regDays || 172;
    const expectBack = minS * clamp(1 - world.day / regDays, 0, 1); // he can earn this back on a minimum deal
    const pers = p.personality || { winning: 50, money: 50 };
    const giveback = Math.round(clamp(expectBack * (0.6 + pers.winning / 200) + total * (0.04 + (pers.winning - pers.money) / 2500), 0, total * 0.25) / 1e4) * 1e4;
    const rank = Object.keys(world.teams).map(t => ({ t, r: G.Value.teamRating(world, t) })).sort((a, b) => b.r - a.r).findIndex(x => x.t === tid);
    const want = (p.age >= 30 ? 0.25 : p.age >= 27 ? 0.1 : -0.1) + (pers.winning - 50) / 120 + (rank - Object.keys(world.teams).length / 2) / 40 + (p.morale != null ? (55 - p.morale) / 150 : 0) + G.hashNormal('buyoutwant', pid, world.season) * 0.1;
    const agree = want > 0.1;
    return { ok: true, agree, total, giveback, dead: total - giveback, text: agree ? `${p.name} 측: 잔여 ${fmtM(total)} 중 ${fmtM(giveback)} 반납에 동의 (우승 경쟁팀행 희망)` : `${p.name} 측: 바이아웃 거절 — 남은 계약을 이 팀에서 채우겠다는 입장` };
  }
  function buyout(world, tid, pid) {
    const t = buyoutTerms(world, tid, pid);
    if (!t.ok) return t;
    if (!t.agree) return { ok: false, error: t.text };
    const p = world.players[pid];
    p.buyout = { season: world.season, from: tid, giveback: t.giveback };
    const r = G.FA.waive(world, tid, pid, { buyout: true });
    if (!r.ok) { p.buyout = null; return r; }
    // the give-back comes off the dead money, current season first
    let left = t.giveback;
    for (const d of (world.teams[tid].deadMoney || []).filter(d => d.wpid === pid).sort((a, b) => a.season - b.season)) { const cut = Math.min(d.amount, left); d.amount -= cut; left -= cut; d.note = `${p.name} 바이아웃`; if (left <= 0) break; }
    world.teams[tid].deadMoney = world.teams[tid].deadMoney.filter(d => d.amount > 0);
    ledger(world, 'buyout', { pid, tid, giveback: t.giveback, owed: t.total });
    news(world, `[바이아웃] ${world.teams[tid].abbr}, ${p.name}와 바이아웃 합의 (선수 ${fmtM(t.giveback)} 반납) — 웨이버 통과 시 우승 경쟁팀 행 전망`, { teams: [tid], tag: 'transaction', important: true });
    if (tid === world.userTid) world.decisions.push({ season: world.season, day: world.day, kind: 'buyout', text: `${p.name} 바이아웃 (${fmtM(t.giveback)} 반납, 데드캡 ${fmtM(t.dead)})` });
    return { ok: true, ...t };
  }
  // AI rebuilders shop veterans after the deadline.
  function aiBuyouts(world) {
    const dl = world.calendar.tradeDeadline;
    if (world.day <= dl || world.day > dl + BUYOUT_WINDOW) return;
    for (const tid of Object.keys(world.teams)) {
      if (tid === world.userTid) continue;
      const t = world.teams[tid];
      if (t.strategy === 'contend') continue;
      for (const pid of world.teamRoster[tid].slice()) {
        const p = world.players[pid];
        if (!p.contract || p.age < 29 || p.contract.end > world.season + 1 || p.contract.type !== 'vet') continue;
        const ob = G.Scouting.obsOvr(world, tid, p);
        // v0.54: a starter-level player is traded, not bought out (real buyouts are fading veterans); before this a 97 OVR
        // star on a retooling club could be bought out and join a contender
        if (ob < 63 || ob >= 78) continue;
        if (G.hash01('buyout-try', pid, world.season, world.day) > 0.01 + (t.strategy === 'rebuild' ? 0.008 : 0)) continue;
        const terms = buyoutTerms(world, tid, pid);
        if (terms.ok && terms.agree) buyout(world, tid, pid);
      }
    }
  }
  // A bought-out player who cleared waivers: contenders bid for MARKET_DAYS, then he picks a team.
  function openMarket(world, p) {
    p.buyoutMkt = { season: world.season, from: p.buyout.from, opened: world.day, until: world.day + MARKET_DAYS };
    const minS = minOf(world, p);
    const ov = G.Scouting.obsOvr;
    let bidders = 0;
    for (const tid of Object.keys(world.teams)) {
      if (tid === world.userTid || tid === p.buyout.from) continue;
      const t = world.teams[tid];
      if (t.strategy !== 'contend' && G.Value.teamRating(world, tid) < 76) continue;
      const mine = ov(world, tid, p);
      const rot = world.teamRoster[tid].map(id => ov(world, tid, world.players[id])).sort((a, b) => b - a);
      if (mine < (rot[7] || 0)) continue; // must crack the 8-man playoff rotation
      const full = CBA.rosterCounts(world, tid).standard >= CBA.maxStandard(world);
      if (full && !cutCandidate(world, tid, p.id)) continue;
      if (p.waivedSalary > CBA.rules(world).ntmle && CBA.payroll(world, tid) > CBA.rules(world).apron1) continue; // buyout ban
      const o = { id: nextId(world, 'O'), pid: p.id, tid, salaries: [minS], years: 1, startSeason: world.season, type: 'min', status: 'pending', day: world.day, faDay: world.faDay || 0, season: world.season, buyoutBid: true, needCut: full };
      world.offers[o.id] = o; bidders++;
      if (!(p.faMeet && p.faMeet[tid] && p.faMeet[tid].season === world.season)) { p.faMeet = p.faMeet || {}; p.faMeet[tid] = { season: world.season, pitch: 'win', bonus: 0.02, ai: true }; }
    }
    news(world, `[바이아웃 시장] ${p.name} 웨이버 통과 — ${bidders}개 구단 영입전 (${MARKET_DAYS}일)`, { tag: 'transaction', important: bidders >= 3 });
    if (world.settings.notify.trade !== false) world.inbox.push({ id: nextId(world, 'I'), kind: 'buyout-market', pid: p.id, text: `바이아웃 시장: ${p.name} (${p.age}세 ${p.pos}) — ${bidders}개 구단 경쟁, ${MARKET_DAYS}일 안에 FA 화면에서 제안 가능`, stop: false, day: world.day, season: world.season });
  }
  // Buyout players care about winning and minutes far more than money.
  function bidScore(world, p, o) {
    const strength = clamp((G.Value.teamRating(world, o.tid) - 70) / 14, 0, 1.2);
    const mine = G.Scouting.obsOvr(world, o.tid, p);
    const rank = world.teamRoster[o.tid].filter(id => G.Scouting.obsOvr(world, o.tid, world.players[id]) > mine).length;
    const role = rank <= 4 ? 1 : rank <= 6 ? 0.6 : rank <= 8 ? 0.25 : 0;
    const mt = p.faMeet && p.faMeet[o.tid] && p.faMeet[o.tid].season === world.season ? p.faMeet[o.tid].bonus : 0;
    return strength * (0.35 + p.personality.winning / 250) + role * 0.6 + (o.salaries[0] / minOf(world, p) - 1) * 0.3 + mt * 2 + G.FA.agencyRel(world, p, o.tid) * 0.01 + G.hashNormal('bidpick', p.id, o.tid) * 0.04;
  }
  function closeMarkets(world, force) {
    for (const pid of world.freeAgents.slice()) {
      const p = world.players[pid];
      if (!p || !p.buyoutMkt || p.buyoutMkt.closed || p.status !== 'fa') continue;
      if (!force && world.day < p.buyoutMkt.until && p.buyoutMkt.season === world.season) continue;
      p.buyoutMkt.closed = true;
      const offers = Object.values(world.offers).filter(o => o.pid === pid && o.status === 'pending' && o.season === world.season).map(o => ({ o, s: bidScore(world, p, o) })).sort((a, b) => b.s - a.s);
      let done = false;
      for (const { o } of offers) {
        if (o.needCut) { const c = cutCandidate(world, o.tid, p.id); if (!c) { o.status = 'void'; continue; } G.FA.waive(world, o.tid, c.p.id, { note: `${p.name} 영입 자리 확보` }); }
        if (G.FA.sign(world, o)) {
          done = true;
          ledger(world, 'buyout-sign', { pid, tid: o.tid, from: p.buyoutMkt.from, bidders: offers.length });
          news(world, `[바이아웃 시장] ${p.name}, ${world.teams[o.tid].abbr} 선택 — ${offers.length}개 구단 경쟁 끝에 우승 도전`, { teams: [o.tid], tag: 'transaction', important: o.tid === world.userTid || offers.some(x => x.o.tid === world.userTid) });
          if (offers.some(x => x.o.tid === world.userTid) && o.tid !== world.userTid) world.inbox.push({ id: nextId(world, 'I'), kind: 'buyout-lost', pid, text: `${p.name}가 ${world.teams[o.tid].abbr}를 택했습니다(바이아웃 영입전 패배).`, stop: false, day: world.day, season: world.season });
          break;
        }
      }
      if (!done) for (const { o } of offers) if (o.status === 'pending') o.status = 'rejected';
    }
  }

  // ---- in-season roster churn: clubs swap their 15th man for a clearly better free agent (feeds the wire)
  function churn(world) {
    if (world.day % 10 !== 3 || world.day < 10) return;
    const fa = world.freeAgents.map(id => world.players[id]).filter(p => p.status === 'fa' && p.attrs && !p.buyoutMkt);
    if (!fa.length) return;
    const tids = Object.keys(world.teams).filter(t => t !== world.userTid && G.hash01('churn', t, world.season, world.day) < 0.1);
    for (const tid of tids) {
      if (CBA.rosterCounts(world, tid).standard < CBA.maxStandard(world)) continue;
      const c = cutCandidate(world, tid); if (!c) continue;
      const best = fa.filter(p => p.status === 'fa').map(p => ({ p, o: G.Scouting.obsOvr(world, tid, p) })).sort((a, b) => b.o - a.o)[0];
      if (!best || best.o - G.Scouting.obsOvr(world, tid, c.p) < 5) continue;
      const mn = minOf(world, best.p);
      G.FA.waive(world, tid, c.p.id, { note: '로스터 교체' });
      const o = { id: nextId(world, 'O'), pid: best.p.id, tid, salaries: [mn], years: 1, startSeason: world.season, type: 'min', status: 'pending', day: world.day, faDay: world.faDay || 0, season: world.season };
      world.offers[o.id] = o; G.FA.sign(world, o);
    }
  }

  function daily(world) {
    if (world.phase !== 'regular') return;
    resolve(world, false);
    aiBuyouts(world);
    closeMarkets(world, false);
    churn(world);
  }
  function flush(world) { resolve(world, true); closeMarkets(world, true); }

  G.Waivers = { __award: award, WIRE_DAYS, MARKET_DAYS, BUYOUT_WINDOW, wire, place, userClaim, resolve, claimFit, cutCandidate, owed, buyoutTerms, buyout, aiBuyouts, openMarket, closeMarkets, bidScore, churn, daily, flush };
})(globalThis.NBAGM = globalThis.NBAGM || {});
