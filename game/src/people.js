// People AI: player morale (role vs established role, winning, promises), role discontent, trade requests,
// locker-room chemistry, owner directives, and state-built scenes with choices. Narrative text is generated only
// from confirmed state (no generative AI); rumours are labelled as such.
(function (G) {
  'use strict';
  const { clamp, ledger, news, nextId, fmtM } = G.util;
  const CBA = G.CBA;

  // ------------------------------------------------------------ morale
  // v0.90: totals so far, so a role promise can be judged on the games played since it was made (not the season average)
  function seasonTotals(world, p) { const ls = p.stats.filter(s => s.season === world.season && !s.playoffs && s.tid === p.tid); return { gp: ls.reduce((a, s) => a + s.gp, 0), min: ls.reduce((a, s) => a + s.min, 0) }; }
  function seasonLine(world, p) {
    const ls = p.stats.filter(s => s.season === world.season && !s.playoffs && s.tid === p.tid);
    const gp = ls.reduce((a, s) => a + s.gp, 0);
    return gp ? { gp, mpg: ls.reduce((a, s) => a + s.min, 0) / gp, gs: ls.reduce((a, s) => a + s.gs, 0) / gp, fga: ls.reduce((a, s) => a + s.fga, 0) / gp } : null;
  }
  function expectedRole(world, p) {
    if (p.role && p.role.season === world.season) return { mpg: p.role.mpg, start: p.role.start };
    const ls = p.stats.filter(s => s.season === world.season - 1 && !s.playoffs);
    const gp = ls.reduce((a, s) => a + s.gp, 0);
    if (gp >= 20) return { mpg: ls.reduce((a, s) => a + s.min, 0) / gp, start: ls.reduce((a, s) => a + s.gs, 0) / gp };
    return null;
  }

  // Weekly morale update for every rostered player. Components are stored so the UI can explain the number.
  function weeklyMorale(world) {
    for (const tid of Object.keys(world.teams)) {
      const st = (world.standingsCache || {})[tid] || { w: 0, l: 0 };
      const pct = st.w + st.l ? st.w / (st.w + st.l) : 0.5;
      for (const pid of world.teamRoster[tid]) {
        const p = world.players[pid];
        if (p.contract && p.contract.type === 'twoway') continue;
        const pers = p.personality;
        const m = p.mood || (p.mood = { role: 0, win: 0, promise: 0, contract: 0, history: [] });
        const exp = expectedRole(world, p), cur = seasonLine(world, p);
        // role: minutes and starts relative to the established role (only once he is healthy and has a sample)
        let role = 0;
        if (exp && cur && cur.gp >= 6 && !(p.injury && p.injury.days > 0)) {
          const gap = cur.mpg - exp.mpg;
          role = clamp(gap * 0.9 + (cur.gs - exp.start) * 6, -22, 8) * (0.6 + pers.ego / 125);
        }
        const star = G.Scouting.trueOvr(p) >= 80;
        const win = (pct - 0.5) * 30 * (0.4 + pers.winning / 100) * (star && st.w + st.l >= 25 ? 1.7 : 1); // stars feel losing more
        const sal = p.contract ? CBA.salaryIn(p.contract, world.season) : 0;
        const fair = G.Value.marketSalary(world, G.FA.consensusOvr(world, p), p.age);
        const contract = clamp((sal - fair) / Math.max(1, fair) * 8, -8, 4) * (pers.money / 70);
        m.role = role; m.win = win; m.contract = contract;
        m.promise = clamp((m.promise || 0) * 0.92, -20, 20); // promise effects fade
        const target = clamp(60 + role + win + contract + m.promise + (pers.leadership - 50) / 10, 5, 98);
        p.morale = clamp(Math.round(p.morale + (target - p.morale) * 0.35), 0, 100);
        checkEvents(world, p, exp, cur);
      }
      chemistry(world, tid);
    }
  }

  function chemistry(world, tid) {
    const t = world.teams[tid];
    const ps = world.teamRoster[tid].map(id => world.players[id]).filter(p => p.contract.type !== 'twoway');
    const rot = ps.slice().sort((a, b) => G.Scouting.trueOvr(b) - G.Scouting.trueOvr(a)).slice(0, 9);
    const avg = rot.reduce((a, p) => a + p.morale, 0) / Math.max(1, rot.length);
    const lead = Math.max(0, ...ps.filter(p => p.age >= 27).map(p => p.personality.leadership)) - 50;
    const req = ps.filter(p => p.tradeRequest && p.tradeRequest.season === world.season).length;
    const bonus = t.chemBonus && t.chemBonus.season === world.season && t.chemBonus.until >= world.day ? t.chemBonus.v : 0; // GM interventions (mail replies)
    t.chemistry = Math.round(clamp(avg + lead * 0.15 - req * 6 + bonus + (G.Bench ? G.Bench.chemMod(world, tid) : 0), 0, 100));
    return t.chemistry;
  }

  // Events from morale: discontent (once per season), trade request (public or rumour)
  function checkEvents(world, p, exp, cur) {
    const pers = p.personality;
    const isUser = p.tid === world.userTid;
    const ovr = G.Scouting.trueOvr(p);
    if (p.morale <= 40 && pers.ego > 50 && !(p.flags && p.flags.discontent === world.season) && exp && cur) {
      (p.flags = p.flags || {}).discontent = world.season;
      ledger(world, 'discontent', { pid: p.id, tid: p.tid, mpg: +cur.mpg.toFixed(1), expected: +exp.mpg.toFixed(1), morale: p.morale });
      news(world, `${world.teams[p.tid].abbr} ${p.name}, 출전 시간 불만 (최근 평균 ${cur.mpg.toFixed(1)}분, 지난 역할 ${exp.mpg.toFixed(1)}분)`, { teams: [p.tid], tag: 'locker', status: isUser ? 'confirmed' : 'rumor' });
      if (isUser) sceneRoleTalk(world, p, exp, cur);
    }
    const eligible = ovr >= 64 && p.age >= 21 && !p.tradeRequest && world.phase === 'regular' && world.day <= world.calendar.tradeDeadline;
    const unhappyBefore = p.flags && (p.flags.discontent === world.season || p.flags.pressSlight === world.season); // v0.34: a public shrug from his GM counts too
    const st = (world.standingsCache || {})[p.tid] || { w: 0, l: 0 };
    const starLosing = ovr >= 80 && st.w + st.l >= 30 && st.w / (st.w + st.l) < 0.4 && pers.winning > 60 && p.morale < 40;
    if (eligible && ((unhappyBefore && p.morale < 32 && (pers.ego > 55 || (pers.winning > 65 && p.mood.win < -3))) || starLosing)) {
      p.tradeRequest = { season: world.season, day: world.day, public: G.rngOf(world).chance(0.5) || isUser };
      ledger(world, 'trade-request', { pid: p.id, tid: p.tid, morale: p.morale });
      news(world, `${p.tradeRequest.public ? '' : '[소식통] '}${world.teams[p.tid].abbr} ${p.name}, 트레이드 요청${p.tradeRequest.public ? '' : '설'}`, { teams: [p.tid], tag: 'locker', status: p.tradeRequest.public ? 'confirmed' : 'rumor', important: isUser });
      if (isUser) sceneTradeRequest(world, p);
      else { const t = world.teams[p.tid]; t.tradeBlock = [...new Set([p.id].concat(t.tradeBlock || []))]; }
    }
  }

  // ------------------------------------------------------------ scenes
  function addScene(world, sc) {
    sc.id = nextId(world, 'SC'); sc.season = world.season; sc.day = world.day; sc.status = 'open';
    (world.scenes = world.scenes || []).push(sc);
    if (world.scenes.length > 120) world.scenes = world.scenes.filter(s => s.status === 'open').concat(world.scenes.filter(s => s.status !== 'open').slice(-60));
    world.inbox.push({ id: nextId(world, 'I'), kind: 'scene', scene: sc.id, text: sc.title, stop: true, day: world.day, season: world.season });
    return sc;
  }

  function sceneRoleTalk(world, p, exp, cur) {
    const coach = world.coaches[world.teams[p.tid].coachId];
    addScene(world, {
      kind: 'role-talk', pid: p.id, title: `${p.name} 면담 요청 — 역할 불만`,
      lines: [
        `${p.name}: "최근 ${cur.gp}경기에서 평균 ${cur.mpg.toFixed(1)}분밖에 못 뛰었습니다. 지난 시즌엔 ${exp.mpg.toFixed(1)}분이었어요."`,
        `에이전트: "선수는 팀이 자신을 어떻게 쓰려는지 분명한 답을 원합니다."`,
        coach ? `${coach.name} 감독(사전 보고): "로테이션은 경기력과 매치업으로 정합니다. 약속은 신중히 해 주십시오."` : '감독 공석 상태입니다.',
      ],
      options: [
        { key: 'A', label: '역할 확대 약속 (감독에게 요청)', effect: '기분 +12, 20일 뒤 약속 이행 점검 — 출전 증가 없으면 신뢰 하락' },
        { key: 'B', label: '현 역할 유지 설명', effect: '기분 −4 (리더십 높은 선수는 수용 가능성)' },
        { key: 'C', label: '트레이드 가능성 열어두기', effect: '트레이드 블록 등록, 기분 +3, 라커룸에 소문' },
      ],
    });
  }
  function sceneTradeRequest(world, p) {
    addScene(world, {
      kind: 'trade-request', pid: p.id, title: `${p.name} 트레이드 요청`,
      lines: [
        `에이전트: "${p.name} 측은 새 환경을 원합니다. 지금 분위기로는 쉽게 마음을 돌리기 어렵습니다."`,
        `구단 내부: 요청 사실이 ${p.tradeRequest.public ? '이미 언론에 보도되었습니다' : '아직 외부에 알려지지 않았습니다'}. 요청 선수가 남아 있으면 라커룸 케미스트리가 떨어집니다.`,
      ],
      options: [
        { key: 'A', label: '요청 수용 — 트레이드 블록 공개', effect: '블록 등록, 기분 +8, 타 구단 문의 증가' },
        { key: 'B', label: '면담으로 설득 (역할 약속)', effect: '기분 +10, 약속 점검 20일 — 불이행 시 기분·라커룸 악화' },
        { key: 'C', label: '단호히 거절', effect: '기분 −10, 케미스트리 하락, 요청 유지' },
      ],
    });
  }

  // Owner directives (twice a season) — compliance checked at the deadline / season end.
  function ownerDirective(world) {
    const tid = world.userTid; const t = world.teams[tid]; const o = t.owner; const rng = G.rngOf(world);
    if (!rng.chance(0.35 + o.meddling * 0.5)) return null;
    const st = CBA.capStatus(world, tid); const r = CBA.rules(world);
    const s = (world.standingsCache || {})[tid] || { w: 0, l: 0 };
    let d = null;
    if (st.payroll > r.tax && o.taxTolerance < 0.5) d = { type: 'cut-tax', target: r.tax, due: world.calendar.tradeDeadline, text: `트레이드 마감까지 페이롤을 사치세 라인(${fmtM(r.tax)}) 아래로 낮추시오.` };
    else if (s.w + s.l >= 15 && s.w / (s.w + s.l) < 0.45 && o.winDesire > 0.6 && t.strategy !== 'rebuild') d = { type: 'upgrade', due: world.calendar.tradeDeadline, before: G.Value.teamRating(world, tid), text: '플레이오프 경쟁을 위해 트레이드 마감 전 전력을 보강하시오.' };
    else if (t.strategy === 'contend' && s.w + s.l >= 15) { const goal = t.goals ? t.goals.wins : 48; d = { type: 'win-pace', due: 'season-end', target: Math.round(goal * 0.95), text: `우승 경쟁 구단답게 시즌 ${Math.round(goal * 0.95)}승 이상을 달성하시오.` }; }
    else if (o.meddling > 0.45) { const star = world.teamRoster[tid].map(id => world.players[id]).sort((a, b) => G.Scouting.trueOvr(b) - G.Scouting.trueOvr(a))[0]; if (star) d = { type: 'keep-star', pid: star.id, due: world.calendar.tradeDeadline, text: `팬들이 사랑하는 ${star.name}을(를) 트레이드하지 마시오.` }; }
    if (!d && t.strategy === 'rebuild') { const young = youngMinutes(world, tid); d = { type: 'develop', due: 'season-end', target: Math.max(60, Math.round(young + 15)), text: `시즌 종료까지 23세 이하 선수 출전시간 합계를 경기당 ${Math.max(60, Math.round(young + 15))}분 이상으로 늘리시오.` }; }
    if (!d) return null;
    d.id = nextId(world, 'OD'); d.season = world.season; d.day = world.day; d.status = 'active';
    (world.directives = world.directives || []).push(d);
    ledger(world, 'owner-directive', { type: d.type, text: d.text });
    addScene(world, {
      kind: 'owner-directive', directive: d.id, title: `구단주 지시: ${d.text}`,
      lines: [`${o.name} 구단주: "${d.text}"`, '지시 이행 여부는 기한에 평가됩니다.'],
      options: [{ key: 'A', label: '수용', effect: '기한 내 이행 시 신뢰 +6, 불이행 시 −8' }, { key: 'B', label: '반대 의견 제시', effect: '신뢰 −2, 구단주가 지시를 철회할 수 있음(간섭 성향 낮을수록)' }],
    });
    return d;
  }
  function youngMinutes(world, tid) {
    let tot = 0, games = 0;
    for (const pid of world.teamRoster[tid]) { const p = world.players[pid]; if (p.age > 23) continue; const s = seasonLine(world, p); if (s) tot += s.mpg * s.gp; }
    const st = (world.standingsCache || {})[tid] || { w: 0, l: 0 }; games = st.w + st.l;
    return games ? tot / games : 0;
  }
  function checkDirectives(world, when) {
    for (const d of (world.directives || [])) {
      if (d.status !== 'active' || d.season !== world.season) continue;
      if (d.due !== when && !(typeof d.due === 'number' && when === 'deadline')) continue;
      let ok = false;
      if (d.type === 'cut-tax') ok = CBA.payroll(world, world.userTid) <= d.target;
      if (d.type === 'upgrade') ok = G.Value.teamRating(world, world.userTid) >= d.before + 0.8;
      if (d.type === 'develop') ok = youngMinutes(world, world.userTid) >= d.target;
      if (d.type === 'win-pace') ok = (((world.standingsCache || {})[world.userTid] || { w: 0 }).w) >= d.target;
      if (d.type === 'keep-star') ok = world.players[d.pid] && world.players[d.pid].tid === world.userTid;
      d.status = ok ? 'met' : 'failed';
      const delta = ok ? (d.accepted ? 6 : 3) : (d.accepted ? -8 : -5);
      world.gm.ownerTrust = clamp(world.gm.ownerTrust + delta, 0, 100);
      ledger(world, 'owner-directive-result', { id: d.id, ok, delta });
      world.inbox.push({ id: nextId(world, 'I'), kind: 'owner-review', text: `구단주 지시 ${ok ? '이행' : '불이행'}: ${d.text} (신뢰 ${delta > 0 ? '+' : ''}${delta})`, stop: false, day: world.day, season: world.season });
    }
  }

  // Player decisions on a scene; effects are deterministic functions of state + the choice.
  function resolveScene(world, sceneId, key) {
    const sc = (world.scenes || []).find(s => s.id === sceneId);
    if (!sc || sc.status !== 'open') return { ok: false, error: '이미 처리된 장면입니다.' };
    const p = sc.pid ? world.players[sc.pid] : null;
    let result = '';
    if (sc.kind === 'role-talk' || (sc.kind === 'trade-request' && key === 'B')) {
      if (key === 'A' || (sc.kind === 'trade-request' && key === 'B')) {
        p.mood.promise = (p.mood.promise || 0) + (sc.kind === 'trade-request' ? 10 : 12);
        const t = world.teams[p.tid]; t.roleOverrides = t.roleOverrides || {}; t.roleOverrides[p.id] = (t.roleOverrides[p.id] || 0) + 3;
        const base = seasonLine(world, p);
        (p.promises = p.promises || []).push({ season: world.season, day: world.day, kind: 'role', baseMpg: base ? base.mpg : 0, base: seasonTotals(world, p), checkDay: world.day + 20, status: 'open' });
        if (G.Talk && G.Talk.equity) G.Talk.equity(world, p, 'minutes'); // v0.87: teammates notice
        result = `${p.name}에게 역할 확대를 약속했습니다. 감독에게 비중 확대를 요청했습니다(최종 결정은 감독). 20일 뒤 점검합니다.`;
      } else if (key === 'B') { p.mood.promise -= p.personality.leadership > 65 ? 0 : 4; result = p.personality.leadership > 65 ? `${p.name}: "이해합니다. 팀을 위해 준비하겠습니다."` : `${p.name}은(는) 설명을 받아들이지 않은 듯합니다.`; }
      else if (key === 'C') { G.Market.toggleUserBlock(world, p.id); p.mood.promise += 3; news(world, `[소식통] ${world.teams[p.tid].abbr}, ${p.name} 트레이드 문의를 받기 시작`, { teams: [p.tid], tag: 'locker', status: 'rumor' }); result = '트레이드 블록에 등록했습니다.'; }
    } else if (sc.kind === 'trade-request') {
      if (key === 'A') { const t = world.teams[p.tid]; t.tradeBlock = [...new Set([p.id].concat(t.tradeBlock || []))]; p.mood.promise += 8; if (!p.tradeRequest.public) { p.tradeRequest.public = true; news(world, `${world.teams[p.tid].abbr}, ${p.name} 트레이드 요청 공식 인정 — 협상 시작`, { teams: [p.tid], tag: 'locker' }); } result = '요청을 수용하고 블록에 공개했습니다.'; }
      else if (key === 'C') { p.mood.promise -= 10; world.teams[p.tid].chemistry = clamp((world.teams[p.tid].chemistry || 60) - 5, 0, 100); result = `${p.name}의 요청을 거절했습니다. 관계가 악화되었습니다.`; }
    } else if (sc.kind === 'trade-ext') {
      result = G.TradeStory.sceneChoice(world, sc, key);
    } else if (sc.kind === 'arena') {
      result = G.Franchise.arenaChoice(world, sc, key);
    } else if (sc.kind === 'relocation-brand') {
      result = G.Franchise.brandChoice(world, sc, key);
    } else if (sc.kind === 'relocation') {
      result = G.League.relocationChoice(world, sc, key);
    } else if (sc.kind === 'rule-vote') {
      result = key === 'A' ? '찬성 투표를 제출했습니다. 결과는 시즌 전환 시 집계됩니다.' : '반대 투표를 제출했습니다. 결과는 시즌 전환 시 집계됩니다.';
    } else if (sc.kind === 'owner-directive') {
      const d = (world.directives || []).find(x => x.id === sc.directive);
      if (key === 'A') { d.accepted = true; result = '지시를 수용했습니다.'; }
      else { world.gm.ownerTrust = clamp(world.gm.ownerTrust - 2, 0, 100); const o = world.teams[world.userTid].owner; if (G.hash01('od', d.id) > o.meddling) { d.status = 'withdrawn'; result = '구단주가 의견을 받아들여 지시를 철회했습니다.'; } else result = '구단주가 지시를 유지했습니다.'; }
    }
    sc.status = 'resolved'; sc.choice = key; sc.result = result;
    world.inbox.forEach(i => { if (i.scene === sc.id) i.read = true; });
    world.decisions.push({ season: world.season, day: world.day, kind: 'scene', text: `${sc.title} → ${sc.options.find(o => o.key === key).label}` });
    ledger(world, 'scene', { scene: sc.id, sceneKind: sc.kind, choice: key });
    return { ok: true, result };
  }

  // Promise checks: compare minutes since the promise with the baseline.
  function checkPromises(world) {
    for (const pid of world.teamRoster[world.userTid] || []) {
      const p = world.players[pid];
      for (const pr of (p.promises || [])) {
        if (pr.status !== 'open' || pr.season !== world.season || world.day < pr.checkDay) continue;
        const now = seasonLine(world, p);
        // v0.90: minutes per game since the promise (saves from before v0.90 keep the season-average check). Fewer than
        // 3 games since (injury, rest): look again 10 days later, once (design values)
        let since = null;
        if (pr.base && now) { const t = seasonTotals(world, p), gp = t.gp - pr.base.gp; if (gp < 3 && !pr.recheck) { pr.recheck = true; pr.checkDay = world.day + 10; continue; } if (gp > 0) since = (t.min - pr.base.min) / gp; }
        const kept = now && (since != null ? since : now.mpg) >= pr.baseMpg + 1.5;
        if (since != null) now.mpg = since;
        pr.status = kept ? 'kept' : 'broken';
        p.mood.promise += kept ? 6 : -14;
        if (!kept) { world.teams[p.tid].chemistry = clamp((world.teams[p.tid].chemistry || 60) - 3, 0, 100); }
        ledger(world, 'promise', { pid, kept });
        world.inbox.push({ id: nextId(world, 'I'), kind: 'locker', text: `${p.name} 역할 약속 ${kept ? '이행됨' : '불이행 — 선수·에이전트 신뢰 하락'} (약속 전 평균 ${pr.baseMpg.toFixed(1)}분 → 약속 후 ${now ? now.mpg.toFixed(1) : '0'}분)`, stop: !kept, day: world.day, season: world.season });
        if (!kept) { const t = world.teams[p.tid]; t.relations['agent:' + p.id] = (t.relations['agent:' + p.id] || 0) - 2; }
      }
    }
  }

  // Daily hook (regular season)
  function daily(world) {
    if (world.phase !== 'regular') return;
    if (world.day % 7 === 3) weeklyMorale(world);
    if (world.day === 25 || world.day === 75) ownerDirective(world);
    if (world.day === world.calendar.tradeDeadline) checkDirectives(world, 'deadline');
    checkPromises(world);
  }
  function seasonEnd(world) {
    checkDirectives(world, 'season-end');
    for (const d of (world.directives || [])) if (d.status === 'active' && d.season === world.season) d.status = 'expired';
    for (const p of Object.values(world.players)) { if (p.tradeRequest && p.tradeRequest.season < world.season) p.tradeRequest = null; }
  }

  // Morale multiplier used by the match engine (±3%) and chemistry (±1.5%)
  function matchFactor(world, p) {
    const t = p.tid ? world.teams[p.tid] : null;
    return 1 + ((p.morale == null ? 60 : p.morale) - 60) / 2000 + (t && t.chemistry != null ? (t.chemistry - 60) / 4000 : 0);
  }

  G.People = { seasonTotals, weeklyMorale, chemistry, expectedRole, seasonLine, resolveScene, ownerDirective, checkDirectives, checkPromises, daily, seasonEnd, matchFactor, addScene, youngMinutes };
})(globalThis.NBAGM = globalThis.NBAGM || {});
