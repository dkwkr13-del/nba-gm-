// GM–head-coach relationship (v0.37). Coaching games live yourself has consequences: every timeout, plan change and
// substitution order steps on the coach's job. Ego-heavy coaches tolerate less; winning softens it. A sour relationship
// costs locker-room chemistry and can end in a complaint letter; a winning live record lifts owner trust and media.
(function (G) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const START = 60;
  const OFF = ['draft', 'freeagency'];

  function coachOf(world) { const t = world.teams[world.userTid]; return t ? world.coaches[t.coachId] : null; }
  function box(world) {
    const c = coachOf(world), g = world.gm;
    if (!g.bench) g.bench = { coachId: c ? c.id : null, rel: START, seasons: {}, hist: [] };
    const b = g.bench;
    if (c && b.coachId !== c.id) { b.hist.push({ coachId: b.coachId, rel: b.rel, season: world.season }); b.coachId = c.id; b.rel = START; b.mailed = null; b.handsOff = null; b.extTried = null; c.contract = { tid: world.userTid, salary: askSalary(c), exp: world.season + (OFF.includes(world.phase) ? 3 : 2), signed: world.season }; } // three seasons
    return b;
  }
  function seasonLog(b, S) { return b.seasons[S] || (b.seasons[S] = { games: 0, wins: 0, orders: 0, timeouts: 0 }); }
  // How many orders per game the coach shrugs off: 2..6, fewer for big egos.
  function tolerance(world) { const c = coachOf(world); const ego = c && c.ego != null ? c.ego : 50; return clamp(Math.round(6 - (ego - 20) / 18), 2, 6); }
  // A vacant bench at the start of the season is filled by the front office's best available candidate.
  function ensureCoach(world) {
    const t = world.teams[world.userTid]; if (!t || t.coachId) return null;
    const c = G.AI.hireBestCoach(world, world.userTid); if (!c) return null;
    box(world);
    G.util.news(world, `${t.name}, 감독 공석으로 ${c.name}을(를) 임시 선임`, { teams: [world.userTid], tag: 'staff', important: true });
    return c;
  }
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

  // ---------------- v0.38: the coach can refuse live orders
  // Refusal chance grows as the relationship sours (none at 50+), more with a big ego; deterministic per game & order.
  function refuseChance(world) {
    const b = world.gm.bench, c = coachOf(world); if (!b || !c) return 0;
    const ego = c.ego != null ? c.ego : 50;
    return clamp((50 - b.rel) / 60 + (ego - 50) / 250, 0, 0.65);
  }
  // kind: 'role' | 'plan'. Returns {ok:true} (caller applies the order) or {ok:false, refused:true, error}.
  function liveOrder(world, L, kind) {
    box(world);
    const n = (L.orderSeq = (L.orderSeq || 0) + 1);
    const p = refuseChance(world);
    if (p > 0 && G.hash01('coach-refuse', L.gid, n, kind) < p) {
      L.refused = (L.refused || 0) + 1;
      const c = coachOf(world);
      return { ok: false, refused: true, error: kind === 'plan' ? `${c ? c.name : '감독'} 감독이 전술 변경을 받아들이지 않았습니다 (작전 타임은 사용됨).` : `${c ? c.name : '감독'} 감독이 지시를 무시했습니다 — "선수 기용은 제가 합니다."` };
    }
    return { ok: true };
  }

  // ---------------- v0.38: the user's head-coach contract
  // Salaries are paid inside the fixed operating budget up to BASE; anything above shows up as staff cost.
  const BASE = 4e6;
  function askSalary(c) { return Math.round(clamp(3e6 + (c.quality - 40) * 0.13e6 + (c.ego - 50) * 0.02e6 + Math.max(0, (c.record.titles || 0)) * 0.5e6, 2e6, 12e6) / 1e5) * 1e5; }
  function contract(world) {
    const c = coachOf(world); if (!c) return null;
    if (!c.contract || c.contract.tid !== world.userTid) c.contract = { tid: world.userTid, salary: askSalary(c), exp: world.season + Math.floor(G.hash01('coach-yrs', c.id, world.season) * 3), signed: world.season }; // 1–3 seasons incl. this one
    return c.contract;
  }
  function yearsLeft(world) { const k = contract(world); if (!k) return 0; return Math.max(0, k.exp - world.season + (OFF.includes(world.phase) ? 0 : 1)); }
  function buyout(world) { const k = contract(world); return k ? Math.round(yearsLeft(world) * k.salary * 0.75 / 1e5) * 1e5 : 0; }
  function staffCost(world, tid) { if (tid !== world.userTid) return 0; const c = world.coaches[world.teams[tid].coachId]; return c && c.contract && c.contract.tid === tid ? Math.max(0, c.contract.salary - BASE) : 0; }
  // Fire the user's coach: the buyout is paid in cash now.
  function fire(world, reason) {
    const t = world.teams[world.userTid], c = coachOf(world); if (!c) return { ok: false, error: '감독이 없습니다.' };
    const cost = buyout(world);
    t.finances.cash -= cost;
    c.contract = null;
    G.AI.fireCoach(world, world.userTid, reason || 'GM 결정');
    if (cost) G.util.ledger(world, 'coach-buyout', { tid: world.userTid, coach: c.id, cost });
    return { ok: true, cost };
  }
  // Extension talk: once per season. Acceptance depends on the relationship, results and ego.
  function extendChance(world) {
    const c = coachOf(world), b = box(world); if (!c) return 0;
    const st = (world.standingsCache || {})[world.userTid] || { w: 41, l: 41 }, pct = st.w / Math.max(1, st.w + st.l);
    return clamp(0.25 + (b.rel - 50) / 50 + (pct - 0.5) * 0.8 - (c.ego - 50) / 200, 0.03, 0.97);
  }
  function extend(world) {
    const c = coachOf(world), b = box(world); if (!c) return { ok: false, error: '감독이 없습니다.' };
    const k = contract(world);
    if (b.extTried === world.season) return { ok: false, error: '이번 시즌에는 이미 연장 협상을 했습니다.' };
    b.extTried = world.season;
    const p = extendChance(world), yes = G.hash01('coach-ext', world.season, c.id) < p;
    if (!yes) return { ok: false, refused: true, p, error: `${c.name} 감독이 연장 제안을 거절했습니다${b.rel < 40 ? ' — 단장과의 관계를 이유로 들었습니다' : ''}.` };
    const raise = 1.04 + Math.max(0, b.rel - 60) / 400 + Math.max(0, c.quality - 60) / 500;
    k.salary = Math.round(Math.min(14e6, Math.max(k.salary * raise, askSalary(c))) / 1e5) * 1e5; k.exp = Math.max(k.exp, world.season) + 3; k.signed = world.season;
    b.rel = clamp(b.rel + 4, 0, 100);
    G.util.news(world, `${world.teams[world.userTid].name}, ${c.name} 감독과 3년 연장 (연 ${G.util.fmtM(k.salary)})`, { teams: [world.userTid], tag: 'staff' });
    return { ok: true, p, salary: k.salary, exp: k.exp };
  }
  // v0.83: the player-facing text says how it looks, not the internal number (debug mode shows the number)
  const chanceWord = v => v >= 0.7 ? '긍정적' : v >= 0.45 ? '반반' : v >= 0.25 ? '회의적' : '어려움';
  const relWord = v => v >= 70 ? '굳건함' : v >= 50 ? '원만함' : v >= 35 ? '삐걱거림' : '갈등';
  // Offseason: a contract that ran out this season asks for a decision.
  function offseason(world) {
    const c = coachOf(world); if (!c || world.gm.fired) return;
    const k = contract(world); if (k.exp > world.season || !G.Mail) return;
    G.Mail.send(world, { cat: 'staff', from: { name: c.name, role: '감독', tid: world.userTid }, subject: '제 계약이 이번 시즌으로 끝납니다', replyKind: 'coach-expiring', expires: { season: world.season, phase: 'draft' }, defaultKey: 'A',
      body: [`단장님, 제 계약이 이번 시즌으로 만료됩니다. 통산 ${c.record.w}승 ${c.record.l}패로 이 팀을 맡아 왔습니다.`, `계속 함께할지 정해 주시죠. (분위기: ${relWord(box(world).rel)} · 연장 수락 전망: ${chanceWord(extendChance(world))})`],
      replies: [{ key: 'A', label: '3년 연장을 제안한다', effect: `수락 시 연봉 약 ${G.util.fmtM(Math.max(k.salary * 1.04, askSalary(c)))}, 거절하면 감독이 떠남` }, { key: 'B', label: '계약을 끝내고 새 감독을 찾는다', effect: '위약금 없음, 감독 공석' }] });
  }
  function expiringReply(world, m, key, auto) {
    const c = coachOf(world); if (!c) return '감독이 이미 팀을 떠났습니다.';
    if (key === 'A') {
      const r = extend(world); if (r.ok) return `${c.name} 감독이 3년 연장에 합의했습니다 (연 ${G.util.fmtM(r.salary)}).`;
      c.contract = null; G.AI.fireCoach(world, world.userTid, '계약 만료 — 재계약 거절');
      return `${c.name} 감독이 재계약을 거절하고 떠났습니다. 감독·전술 화면에서 새 감독을 선임하세요.`;
    }
    c.contract = null; G.AI.fireCoach(world, world.userTid, '계약 만료');
    return `${c.name} 감독과 결별했습니다. 감독·전술 화면에서 새 감독을 선임하세요.`;
  }

  G.Bench = { chanceWord, relWord, box, afterLive, reply, chemMod, seasonEnd, repPart, tolerance, label, START, refuseChance, liveOrder, contract, yearsLeft, buyout, staffCost, fire, extend, extendChance, offseason, expiringReply, askSalary, ensureCoach };
})(globalThis.NBAGM = globalThis.NBAGM || {});
