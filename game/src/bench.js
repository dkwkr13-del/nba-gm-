// GM–head-coach relationship (v0.37). Coaching games live yourself has consequences: every timeout, plan change and
// substitution order steps on the coach's job. Ego-heavy coaches tolerate less; winning softens it. A sour relationship
// costs locker-room chemistry and can end in a complaint letter; a winning live record lifts owner trust and media.
(function (G) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const START = 60;

  function coachOf(world) { const t = world.teams[world.userTid]; return t ? world.coaches[t.coachId] : null; }
  function box(world) {
    const c = coachOf(world), g = world.gm;
    if (!g.bench) g.bench = { coachId: c ? c.id : null, rel: START, seasons: {}, hist: [] };
    const b = g.bench;
    if (c && b.coachId !== c.id) { b.hist.push({ coachId: b.coachId, rel: b.rel, season: world.season }); b.coachId = c.id; b.rel = START; b.mailed = null; b.handsOff = null; }
    return b;
  }
  function seasonLog(b, S) { return b.seasons[S] || (b.seasons[S] = { games: 0, wins: 0, orders: 0, timeouts: 0 }); }
  // How many orders per game the coach shrugs off: 2..6, fewer for big egos.
  function tolerance(world) { const c = coachOf(world); const ego = c && c.ego != null ? c.ego : 50; return clamp(Math.round(6 - (ego - 20) / 18), 2, 6); }
  function label(v) { return v >= 80 ? '두터운 신뢰' : v >= 65 ? '원만' : v >= 50 ? '보통' : v >= 35 ? '불편' : '갈등'; }

  // Called by Season.finishLive. L.orders/L.tos are counted by the UI (or tests); g is the final game result.
  function afterLive(world, L, g) {
    const b = box(world), S = world.season, log = seasonLog(b, S);
    const usHome = L.us === 0, our = usHome ? g.hs : g.as, their = usHome ? g.as : g.hs, won = our > their;
    const orders = (L.orders || 0), tos = (L.tos || 0), total = orders + tos, tol = tolerance(world);
    log.games++; if (won) log.wins++; log.orders += orders; log.timeouts += tos;
    let d = won ? 1.5 : -0.5;
    const over = Math.max(0, total - tol);
    d -= over * (won ? 0.4 : 0.8); // a loss after meddling stings twice as much
    if (b.handsOff && b.handsOff.season === S && total > tol) d -= 2; // broke the promise to step back
    if (L.playoffs && won) d += 1;
    if (total === 0) d += 0.5; // watched and let the coach work
    d = Math.round(d * 10) / 10;
    b.rel = clamp(Math.round((b.rel + d) * 10) / 10, 0, 100);
    const res = { won, orders, tos, tol, d, rel: b.rel };
    L.benchResult = res;
    if (b.rel < 35 && b.mailed !== S && G.Mail) complain(world, b, total, tol);
    return res;
  }

  function complain(world, b, total, tol) {
    const c = coachOf(world); if (!c) return;
    b.mailed = world.season;
    G.Mail.send(world, { cat: 'staff', from: { name: c.name, role: '감독', tid: world.userTid }, subject: '벤치는 제 자리입니다', replyKind: 'bench-rel', expires: { season: world.season, day: world.day + 10 }, defaultKey: 'B',
      body: [`단장님, 최근 경기에서 작전 지시가 너무 잦았습니다 (한 경기 ${total}회, 제가 감수할 수 있는 건 ${tol}회 정도입니다).`, '선수들이 누구 말을 들어야 할지 헷갈려 합니다. 이대로라면 라커룸이 흔들립니다.'],
      replies: [{ key: 'A', label: '벤치는 감독에게 맡기겠다', effect: '감독 관계 +10 · 이번 시즌 과도한 지시 시 추가 악화' }, { key: 'B', label: '필요하면 계속 개입한다', effect: '감독 관계 −4 · 간섭형 구단주는 반김' }, { key: 'C', label: '경기 전 함께 계획을 세우자', effect: '감독 관계 +5' }] });
  }
  function reply(world, m, key, auto) {
    const b = box(world), o = world.teams[world.userTid].owner || {};
    if (key === 'A') { b.rel = clamp(b.rel + 10, 0, 100); b.handsOff = { season: world.season }; return '감독: "고맙습니다. 결과로 보답하겠습니다." — 감독 관계 +10.'; }
    if (key === 'C') { b.rel = clamp(b.rel + 5, 0, 100); return '감독: "좋습니다. 경기 전날 함께 보죠." — 감독 관계 +5.'; }
    b.rel = clamp(b.rel - 4, 0, 100);
    if ((o.meddling || 0) >= 0.7 && !auto) world.gm.ownerTrust = clamp(world.gm.ownerTrust + 1, 0, 100);
    return auto ? '답장이 없자 감독은 지시가 계속될 거라 받아들였습니다 (감독 관계 −4).' : `감독: "…알겠습니다." — 감독 관계 −4${(o.meddling || 0) >= 0.7 ? ', 간섭형 구단주 신뢰 +1' : ''}.`;
  }

  // Chemistry modifier for the user team (People.chemistry). 0 until the GM has coached a game.
  function chemMod(world, tid) {
    if (tid !== world.userTid || !world.gm || !world.gm.bench) return 0;
    const r = world.gm.bench.rel;
    return r < 40 ? -Math.min(8, Math.round((40 - r) * 0.3)) : r >= 80 ? 2 : 0;
  }

  // Season end: compare the live record with the team's overall record. Runs before the owner's evaluation.
  function seasonEnd(world) {
    const b = world.gm.bench; if (!b) return null;
    const log = b.seasons[world.season]; if (!log || log.games < 3) return null;
    const st = (world.standingsCache || {})[world.userTid] || { w: 0, l: 0 };
    const all = st.w / Math.max(1, st.w + st.l), live = log.wins / log.games;
    const o = world.teams[world.userTid].owner || {};
    let trust = clamp(Math.round((live - all) * 10 * Math.min(1, log.games / 8)), -3, 3);
    if ((o.meddling || 0) >= 0.7 && log.games >= 5) trust += 1; // meddlers like a hands-on GM
    world.gm.ownerTrust = clamp(world.gm.ownerTrust + trust, 0, 100);
    const media = clamp(Math.round((live - 0.5) * 6), -2, 3);
    world.gm.media = clamp((world.gm.media == null ? 50 : world.gm.media) + media, 0, 100);
    const out = { season: world.season, games: log.games, wins: log.wins, live: +live.toFixed(3), all: +all.toFixed(3), orders: log.orders, trust, media, rel: b.rel };
    log.review = out;
    if (G.Press) G.Press.article(world, { headline: live > all + 0.05 ? `단장 직접 지휘 ${log.wins}승 ${log.games - log.wins}패 — "벤치 감각 있다"` : live < all - 0.05 ? `단장 직접 지휘 ${log.wins}승 ${log.games - log.wins}패 — 감독 권한 침해 논란` : `단장 직접 지휘 ${log.wins}승 ${log.games - log.wins}패, 평가는 엇갈려`,
      tone: live > all + 0.05 ? 'pos' : live < all - 0.05 ? 'neg' : 'neu',
      body: [`올 시즌 단장이 직접 지휘한 경기는 ${log.games}경기, 승률 ${(live * 100).toFixed(0)}%로 팀 전체 승률 ${(all * 100).toFixed(0)}%와 비교된다.`, `경기당 지시 ${(log.orders / log.games).toFixed(1)}회 · 감독과의 관계는 "${label(b.rel)}"으로 전해졌다.`] });
    return out;
  }

  // Career live record for the GM reputation (needs 10+ games to count).
  function repPart(world) {
    const b = world.gm && world.gm.bench; if (!b) return 0;
    let g = 0, w = 0; for (const k in b.seasons) { g += b.seasons[k].games; w += b.seasons[k].wins; }
    return g >= 10 ? clamp(Math.round((w / g - 0.5) * 10), -3, 3) : 0;
  }

  G.Bench = { box, afterLive, reply, chemMod, seasonEnd, repPart, tolerance, label, START };
})(globalThis.NBAGM = globalThis.NBAGM || {});
