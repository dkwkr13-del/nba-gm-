// Phase controller: preseason → regular → play-in → playoffs → draft → (rollover) free agency → preseason ...
(function (G) {
  'use strict';
  const { ledger, news, nextId } = G.util;
  const CBA = G.CBA;

  const PHASE_KO = { preseason: '프리시즌·훈련캠프', regular: '정규시즌', playin: '플레이인', playoffs: '플레이오프', draft: '드래프트', freeagency: 'FA 시장', };
  const FA_DAYS = 30;

  function userRosterProblems(world) {
    const tid = world.userTid; const rc = CBA.rosterCounts(world, tid); const out = [];
    if (rc.standard > 15) out.push(`정규 로스터 ${rc.standard}명 — 15명 이하로 줄여야 합니다 (방출 또는 트레이드).`);
    if (rc.standard < 13) out.push(`정규 로스터 ${rc.standard}명 — 최소 13명이 필요합니다 (FA 계약).`);
    if (rc.twoWay > 3) out.push(`투웨이 ${rc.twoWay}명 — 최대 3명.`);
    return out;
  }

  function specialDraftStop(world) {
    if (!world.specialDraft || world.specialDraft.done || !G.Franchise) return null;
    const r = G.Franchise.step(world);
    return r.userTurn ? `${G.Franchise.KIND_KO[r.kind]} — 우리 지명 차례 (드래프트·픽 보드)` : null;
  }
  function startRegularSeason(world) {
    if (world.specialDraft && !world.specialDraft.done) return { ok: false, errors: [`${G.Franchise.KIND_KO[world.specialDraft.kind]}를 먼저 마쳐야 합니다.`] };
    const probs = userRosterProblems(world);
    if (probs.length) return { ok: false, errors: probs };
    if (G.GLeague) G.GLeague.campCuts(world); // Exhibit 10 camp decisions
    if (G.Bench) G.Bench.ensureCoach(world);
    for (const tid of Object.keys(world.teams)) if (tid !== world.userTid) { G.AI.fillRoster(world, tid, 14); G.AI.trimRoster(world, tid, 15); }
    if (G.DevProgram && !(world.settings.exp && world.settings.exp.noAIDev)) for (const tid of Object.keys(world.teams)) if (tid !== world.userTid) G.DevProgram.aiPlan(world, tid);
    world.phase = 'regular'; world.day = 0;
    G.Events.seasonStart(world);
    if (G.Franchise) G.Franchise.exhibitions(world);
    if (G.Market) G.Market.updateAIBlocks(world);
    ledger(world, 'phase', { to: 'regular' });
    news(world, `${G.util.seasonLabel(world.season)} 정규시즌 개막`, { tag: 'league', important: true });
    return { ok: true };
  }

  function pendingStops(world) { return world.inbox.filter(i => i.stop && !i.read); }

  // Advance by `days` (or until a stop event when untilEvent). Returns summary.
  function advance(world, opts = {}) {
    const t0 = Date.now();
    let days = opts.days || 1, simmed = 0, stopReason = null;
    const until = opts.until; // 'event' | 'deadline' | 'season-end' | 'playoffs-end'
    let guard = 0;
    while (guard++ < 2000) {
      if (opts.maxDays && simmed >= opts.maxDays && ['regular', 'playoffs', 'freeagency'].includes(world.phase)) break;
      if (world.gm.fired && world.jobOffers) { stopReason = '경질됨 — GM 커리어에서 새 구단 선택'; break; }
      if ((world.phase === 'preseason' || world.phase === 'freeagency') && world.specialDraft) { const sr = specialDraftStop(world); if (sr) { stopReason = sr; break; } }
      if (world.phase === 'preseason') {
        if (until || simmed < days) { const r = startRegularSeason(world); if (!r.ok) { stopReason = r.errors.join(' '); break; } if (until === 'event') { stopReason = '정규시즌 개막'; break; } continue; }
        break;
      }
      if (world.phase === 'regular') {
        if (G.Season.regularSeasonOver(world)) { G.Season.startPlayoffs(world); stopReason = '정규시즌 종료'; if (until !== 'playoffs-end' && until !== 'draft') break; continue; }
        if (!until && simmed >= days) break;
        const before = world.day;
        G.Season.simDay(world); world.day++; simmed++;
        if (G.Franchise) G.Franchise.daily(world);
        if (G.Mail) { G.Mail.sync(world); const f = G.Mail.box(world).flags; if (f.replyStop && until === 'event' && world.settings.notify.mail !== false) { const m = G.Mail.box(world).items.find(x => x.id === f.replyStop); f.replyStop = null; if (m && !m.replied) { stopReason = `수신함: ${m.subject} — 답장 필요`; break; } } else if (f.replyStop) f.replyStop = null; }
        // v0.56 scheduled-event queue (src/events.js): deadline, All-Star break, last day, GM reminders
        const fired = G.Events.runDue(world, before);
        const dl = fired.find(e => e.kind === 'deadline'), rem = fired.find(e => e.kind === 'reminder');
        if (dl && (until === 'deadline' || until === 'event')) { stopReason = '트레이드 마감'; break; }
        if (rem && until !== 'season-end' && until !== 'playoffs-end' && until !== 'draft') { stopReason = `예약 알림: ${rem.text}`; break; }
        if (until === 'deadline' && world.day > world.calendar.tradeDeadline) { stopReason = '트레이드 마감 통과'; break; }
        if (until === 'event' && pendingStops(world).length) { stopReason = pendingStops(world)[0].text; break; }
        continue;
      }
      if (world.phase === 'playin') { G.Season.runPlayIn(world); if (until === 'event') { stopReason = '플레이오프 대진 확정'; break; } continue; }
      if (world.phase === 'playoffs') {
        if (!until && simmed >= days) break;
        const r = G.Season.simPlayoffDay(world); simmed++;
        if (r === 'done') { endOfSeason(world); stopReason = '시즌 종료 · 드래프트 로터리'; break; }
        if (until === 'event' && pendingStops(world).length) { stopReason = pendingStops(world)[0].text; break; }
        continue;
      }
      if (world.phase === 'draft') {
        const s = G.Draft.autoDraft(world, true);
        if (s) { stopReason = `드래프트 ${s.overall}순위 — 지명 차례`; break; }
        finishDraftAndRollover(world); stopReason = 'FA 시장 개장'; break;
      }
      if (world.phase === 'freeagency') {
        if (!until && simmed >= days) break;
        G.FA.faDay(world); simmed++;
        if (world.faDay === G.Abroad.SL_DAY) G.Abroad.runSummer(world); // v0.56 summer league
        // offseason trade market (v0.24): real clubs trade most between the draft and training camp
        if (world.faDay >= G.FA.moratoriumEnd(world) && G.rngOf(world).chance(0.85)) G.Trade.aiMarket(world, world.faDay === G.FA.moratoriumEnd(world) ? 10 : 3); // moratorium end: deals agreed during it are executed (real July burst) // v0.27: no trades are executed during the moratorium (real rule)
        if (world.faDay === G.FA.moratoriumEnd(world) + 1) G.AI.ownerSelloff(world); // v0.57 owner-ordered tax sell-off
        if (world.faDay >= FA_DAYS) { endFreeAgency(world); stopReason = '프리시즌 — 훈련캠프'; break; }
        if (until === 'event' && pendingStops(world).length) { stopReason = pendingStops(world)[0].text; break; }
        continue;
      }
      break;
    }
    if (G.Mail) G.Mail.sync(world);
    return { simmed, stopReason, ms: Date.now() - t0 };
  }

  function endOfSeason(world) {
    if (G.Waivers) G.Waivers.flush(world);
    for (const id in world.players) if (world.players[id].assigned) world.players[id].assigned = null; // everyone back for the off-season
    if (G.People) G.People.seasonEnd(world);
    if (G.TradeStory) G.TradeStory.seasonEnd(world);
    if (G.Talk) G.Talk.seasonEnd(world); // v0.82: promises to the owner are judged before the owner's review
    G.History.awards(world);
    G.History.finals(world);
    G.History.finances(world);
    if (G.Bench) G.Bench.seasonEnd(world);
    G.History.review(world);
    G.Owner.evaluateGM(world);
    if (G.Scenario) G.Scenario.judge(world);
    G.AI.coachCarousel(world);
    if (G.Bench) G.Bench.offseason(world);
    if (G.Owner.gmCarousel) G.Owner.gmCarousel(world);
    G.History.archiveSeason(world);
    G.History.milestones(world);
    if (G.League) G.League.seasonEnd(world);
    if (G.Scouts) G.Scouts.combine(world);
    G.Draft.lotteryAndOrder(world);
    world.phase = 'draft';
    for (const tid of Object.keys(world.teams)) G.AI.assessStrategy(world, tid);
    if (world.settings.notify.draft) world.inbox.push({ id: nextId(world, 'I'), kind: 'draft', text: `${world.season} 드래프트 — 로터리 결과 확인 및 지명 준비`, stop: false, day: world.day, season: world.season });
  }

  function finishDraftAndRollover(world) {
    G.Draft.finishDraft(world);
    if (G.League) G.League.rollover(world);
    G.Dev.rollover(world);
    if (G.Scouts) G.Scouts.offseason(world);
    if (world.league && world.league.lockout && world.league.lockout.season === world.season && G.Mail) {
      news(world, `[노사] 직장폐쇄 — 구단 시설 폐쇄, FA·트레이드 ${G.FA.FREEZE}일 동결`, { tag: 'league', important: true });
      const t = world.teams[world.userTid];
      G.Mail.send(world, { cat: 'owner', from: { name: t.owner ? t.owner.name : '구단주', role: '구단주', tid: world.userTid }, subject: '직장폐쇄 기간 직원 급여 문제요', replyKind: 'lockout-staff', expires: { season: world.season, phase: 'preseason' }, defaultKey: 'A',
        body: ['선수들이 문 밖에 있는 동안 수입도 끊겼소. 다른 구단들은 프런트 직원 무급 휴직을 시작했소.', '우리도 따라가야 하겠소? GM의 생각을 듣고 싶소.'],
        replies: [{ key: 'A', label: '급여를 유지한다 — 사람이 자산이다', effect: '현금 −$3M, 스태프 충성(스카우트 이탈 방지)' }, { key: 'B', label: '무급 휴직을 시행한다', effect: '현금 +$3M 절감, 최고 스카우트가 떠날 수 있음' }] });
    }
    world.phase = 'freeagency'; world.faDay = 0;
    G.Abroad.offseason(world); // v0.56 overseas deals ending → back on the NBA market
    G.AI.renounceHolds(world);
    G.Draft.generateClass(world, G.rngOf(world), world.season, null);
    news(world, `${G.util.seasonLabel(world.season)} FA 시장 개장 — FA ${world.freeAgents.filter(id => world.players[id].status === 'fa').length}명`, { tag: 'fa', important: true });
    ledger(world, 'phase', { to: 'freeagency' });
    // user's team options / RFA notices
    const mine = world.freeAgents.map(id => world.players[id]).filter(p => p.lastTid === world.userTid && p.status === 'fa');
    if (mine.length) world.inbox.push({ id: nextId(world, 'I'), kind: 'fa-own', text: `우리 팀 출신 FA ${mine.length}명 (${mine.slice(0, 4).map(p => p.name + (p.rfa ? '[RFA]' : '')).join(', ')}${mine.length > 4 ? ' 외' : ''}) — Bird 권리로 재계약 가능`, stop: false, day: world.day, season: world.season });
  }

  function endFreeAgency(world) {
    if (G.GLeague) G.GLeague.aiEx10(world);
    for (const o of Object.values(world.offers)) if (o.status === 'pending') o.status = 'expired';
    world.offers = Object.fromEntries(Object.entries(world.offers).filter(([, o]) => o.season === world.season && o.status !== 'void'));
    for (const id of world.freeAgents) { const p = world.players[id]; if (p) { p.renounced = false; p.rfa = false; p.pendingMatch = null; } }
    // Unsigned free agents: after two unsigned off-seasons (or clearly below NBA level) they leave for overseas/G League (lightweight model).
    for (const id of world.freeAgents) {
      const p = world.players[id]; if (!p || p.status !== 'fa') continue;
      p.faSeasons = (p.faSeasons || 0) + 1;
      const o = G.Players.ovrOf(p.attrs);
      if (p.faSeasons >= 2 || o < 50) { const tier = G.Abroad.depart(world, p, 'fa'); if (o >= 68) news(world, `${p.name}, NBA 계약 실패 후 해외 리그 진출(${tier.name})`, { tag: 'transaction' }); }
    }
    world.freeAgents = world.freeAgents.filter(id => world.players[id] && world.players[id].status === 'fa');
    for (const tid of Object.keys(world.teams)) if (tid !== world.userTid) { G.AI.fillRoster(world, tid, 14); G.AI.trimRoster(world, tid, 15); }
    world.phase = 'preseason';
    G.Season.setupCalendar(world);
    for (const tid of Object.keys(world.teams)) G.AI.assessStrategy(world, tid);
    G.Owner.setGoals(world);
    ledger(world, 'phase', { to: 'preseason' });
  }

  // User draft pick
  function userPick(world, pid) {
    const s = world.draft.order[world.draft.cursor];
    if (!s || s.owner !== world.userTid) return { ok: false, errors: ['지금은 우리 팀 지명 차례가 아닙니다.'] };
    G.Draft.makePick(world, pid);
    world.decisions.push({ season: world.season, day: world.day, kind: 'draft', text: `${s.overall}순위 지명: ${world.players[pid].name}` });
    return { ok: true };
  }

  function newGame(opts) {
    if (opts.scenario && G.Scenario) Object.assign(opts, G.Scenario.prepare(opts.scenario, opts.mode));
    const w = opts.mode === 'fictional' ? G.World.createFictionalWorld(opts) : G.World.createRealWorld(opts);
    w.startSeason = w.season;
    if (G.Careers && !opts.noHistory) G.Careers.seed(w); // v0.41 pre-game careers (hash-seeded, no RNG draw)
    if (G.Profile) G.Profile.apply(w, opts); // GM personality / career / owner type (v0.31)
    if (opts.expansionCity && G.Franchise) G.Franchise.startAsExpansion(w, opts.expansionCity);
    if (opts.startRoster === 'fantasy' && G.Franchise && !opts.expansionCity && !opts.scenario) { w.settings.startRoster = 'fantasy'; G.Franchise.startFantasy(w); }
    if (G.Guide) G.Guide.ensure(w);
    if (G.Mail) { G.Mail.box(w); G.Mail.send(w, { cat: 'owner', from: { name: w.teams[w.userTid].owner.name, role: '구단주' }, subject: '부임을 환영합니다', important: true, body: [`${w.teams[w.userTid].name}의 새 GM이 된 것을 환영하오.`, '구단 운영에 관한 보고와 요청은 이 수신함으로 오갈 것이오. 시즌 목표는 곧 따로 보내겠소.'], action: { a: 'nav', v: 'owner', label: '구단주·목표' } }); if (G.Guide) G.Guide.welcomeLetter(w); G.Mail.sync(w); }
    if (opts.scenario && G.Scenario) { G.Scenario.attach(w, opts.scenario); if (G.Mail) G.Mail.sync(w); }
    return w;
  }

  G.Game = { pendingStops, newGame, advance, startRegularSeason, userPick, endOfSeason, finishDraftAndRollover, endFreeAgency, userRosterProblems, PHASE_KO, FA_DAYS };
})(globalThis.NBAGM = globalThis.NBAGM || {});
