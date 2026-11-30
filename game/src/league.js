// League layer: style trend (bounded era drift), league office rule changes with owner votes, and the CBA cycle
// (term, opt-out, renegotiation of cap ratios / max tiers). Everything here is simulated after the real 2023 CBA terms.
(function (G) {
  'use strict';
  const { clamp, ledger, news, nextId } = G.util;

  // 2023 CBA (real): 7 seasons 2023-24..2029-30, mutual opt-out after 2028-29. Ratios are the published 2025-26 figures / cap.
  const CBA_2023 = {
    name: '2023 CBA', start: 2024, end: 2030, optOut: 2029, status: 'real',
    params: { taxRatio: 187895 / 154647, apron1Ratio: 195945 / 154647, apron2Ratio: 207824 / 154647, floorRatio: 139182 / 154647,
      maxPct: [0.25, 0.30, 0.35], smoothing: 0.10, ntmle: 14104 / 154647, tpmle: 5685 / 154647, rmle: 8781 / 154647, bae: 5134 / 154647, rookiePctScale: 1 },
  };

  function ensure(world) {
    if (!world.league) {
      world.league = {
        trend: { three: 0.43, pace: 1, off: 0, threeLine: 0 }, // target 3PA share, pace multiplier, make-rate adjustments from rules
        cba: JSON.parse(JSON.stringify(CBA_2023)), cbaHistory: [],
        lotteryOdds: null, deadlineDay: null, proposals: [], rulesLog: [], eras: [],
      };
    }
    if (G.Franchise && Object.values(world.teams).some(t => !t.arena)) G.Franchise.ensureArenas(world);
    if (!world.league.evaluations) { world.league.evaluations = []; world.league.lockouts = world.league.lockouts || []; } // v0.11 migration
    return world.league;
  }
  const L = w => ensure(w);
  const nTeams = w => Object.keys(w.teams).length;
  const needed = (w, p) => Math.ceil(nTeams(w) * ((p && p.threshold) || 2 / 3) + (p && p.threshold === 0.5 ? 0.01 : 0));
  const lbl = s => `${s - 1}-${String(s).slice(2)}`;
  // Rule families: opposite proposals share a family so the office cannot flip-flop. After a vote the family rests
  // (passed: 3 seasons — grace + evaluation window; failed: 2 seasons).
  const FAMILY = { 'def-emphasis': 'officiating', freedom: 'officiating', 'three-line': 'line', 'three-in': 'line', lottery: 'lottery', 'lottery-restore': 'lottery', deadline: 'deadline', expansion: 'expansion' };
  const GRACE = { 'three-line': 1, lottery: 1, 'lottery-restore': 1 }; // structural rules get a one-season transition before they take effect
  function onCooldown(world, key) {
    const fam = FAMILY[key] || key;
    return L(world).proposals.some(p => (FAMILY[p.key] || p.key) === fam && (p.status === 'voting' || world.season - p.season < (p.status === 'passed' ? 3 : 2)));
  }
  function metricOf(world, fam, sum) {
    if (!sum) return null;
    if (fam === 'officiating') return { name: '평균 득점', v: +sum.ppg.toFixed(1) };
    if (fam === 'line') return { name: '3점 시도 비중', v: +(sum.tpaShare * 100).toFixed(1) };
    if (fam === 'lottery') { const b = sum.standings.slice(-5).map(r => r.w / Math.max(1, r.w + r.l) * 82); return { name: '하위 5팀 평균 승수(82경기 환산)', v: +(b.reduce((a, x) => a + x, 0) / b.length).toFixed(1) }; }
    if (fam === 'deadline') return { name: '시즌 트레이드 수', v: (world.ledger || []).filter(e => e.kind === 'trade' && e.season === sum.season).length };
    return null;
  }
  function params(world) { return L(world).cba.params; }

  // ------------------------------------------------------------ style trend (rollover)
  // The league target for 3PA share follows a slow random walk (era drift) with reversion toward 0.43, bounded to [0.36, 0.50].
  function stepTrend(world) {
    const rng = G.rngOf(world), t = L(world).trend;
    t.three = clamp(t.three + rng.normal(0, 0.006) + (0.435 - t.three) * 0.1, 0.36, 0.50); // no built-in upward drift: the shot-diet model already adds ≈+0.02 on top (v0.23)
    t.pace = clamp(t.pace + rng.normal(0, 0.006) + (1 - t.pace) * 0.15, 0.95, 1.05);
    L(world).eras.push({ season: world.season, three: +t.three.toFixed(3), pace: +t.pace.toFixed(3), off: +t.off.toFixed(3), threeLine: +t.threeLine.toFixed(3) });
    if (L(world).eras.length > 80) L(world).eras.shift();
    return t;
  }
  // League mean for an anchored tendency after evolution: move at most ±0.01/season toward the era target (3PA share only).
  function anchorTarget(world, key, before) {
    if (key !== 'three') return before;
    const t = L(world).trend.three;
    return before + clamp(t - before, -0.01, 0.01);
  }

  // ------------------------------------------------------------ league office proposals & votes (end of season → vote → effect next season)
  function proposeRules(world) {
    const lg = L(world); const sum = world.history.seasons[world.history.seasons.length - 1]; if (!sum) return [];
    const props = [];
    const mk = (key, title, why, effect, extra) => { if (onCooldown(world, key) && key !== 'relocation' && key !== 'contraction') return; props.push({ id: nextId(world, 'RP'), key, title, why, effect, season: world.season, effective: world.season + 1 + (GRACE[key] || 0), status: 'voting', votes: null, baseline: metricOf(world, FAMILY[key] || key, sum), ...(extra || {}) }); };
    // effect evaluation: two seasons after a rule took effect, the office measures it; overshoot or no effect → rollback proposal
    for (const r of lg.rulesLog) {
      if (r.evaluated || world.season !== r.season + 1) continue;
      const fam = FAMILY[r.key] || r.key, now = metricOf(world, fam, sum); r.evaluated = true;
      if (!r.baseline || !now) continue;
      const d = +(now.v - r.baseline.v).toFixed(1);
      let verdict = '효과 미미', over = false;
      if (fam === 'officiating') { const dir = r.effect.off > 0 ? 1 : -1; verdict = d * dir >= 1.5 ? '의도대로 효과' : d * dir <= -0.5 ? '역효과' : '효과 미미'; over = r.effect.off < 0 ? now.v < 108.5 : now.v > 116.5; }
      if (fam === 'line') { const dir = r.effect.threeLine > 0 ? 1 : -1; verdict = d * dir >= 1 ? '의도대로 효과' : d * dir <= -0.5 ? '역효과' : '효과 미미'; over = r.effect.threeLine < 0 ? now.v < 38 : now.v > 47; }
      if (fam === 'lottery') verdict = d >= 1.5 ? '탱킹 완화' : '효과 미미';
      if (fam === 'deadline') verdict = d >= 1 ? '거래 증가' : '효과 미미';
      if (over) verdict = '과잉 교정';
      const ev = { rule: r.title, key: r.key, season: world.season, metric: now.name, before: r.baseline.v, after: now.v, delta: d, verdict };
      lg.evaluations.push(ev); r.verdict = verdict;
      ledger(world, 'rule-eval', ev);
      news(world, `[사무국] 규정 효과 평가: ${r.title} — ${now.name} ${r.baseline.v} → ${now.v} (${d >= 0 ? '+' : ''}${d}) · ${verdict}`, { tag: 'league', important: verdict !== '효과 미미' });
      if ((over || verdict === '역효과') && r.effect.off) props.push({ id: nextId(world, 'RP'), key: r.effect.off > 0 ? 'def-emphasis' : 'freedom', title: `${r.title} 철회(판정 기준 원복)`, why: `효과 평가: ${verdict}`, effect: { off: -r.effect.off }, season: world.season, effective: world.season + 1, status: 'voting', votes: null, baseline: now, rollback: r.key });
      else if ((over || verdict === '역효과') && r.effect.threeLine) props.push({ id: nextId(world, 'RP'), key: r.effect.threeLine < 0 ? 'three-in' : 'three-line', title: `${r.title} 철회`, why: `효과 평가: ${verdict}`, effect: { threeLine: -r.effect.threeLine, three: r.effect.three ? -r.effect.three : 0 }, season: world.season, effective: world.season + 1, status: 'voting', votes: null, baseline: now, rollback: r.key });
      else if (fam === 'lottery' && r.effect.lottery === 'flat5' && verdict === '효과 미미') props.push({ id: nextId(world, 'RP'), key: 'lottery-restore', title: '로터리 확률 2019 방식 복귀', why: `평준화 후 ${now.name} 변화 ${d >= 0 ? '+' : ''}${d} — 효과 미미`, effect: { lottery: '2019' }, season: world.season, effective: world.season + 2, status: 'voting', votes: null, baseline: now, rollback: r.key });
    }
    if (sum.ppg > 117) mk('def-emphasis', '수비 허용 범위 확대(핸드체킹 판정 완화)', `리그 평균 ${sum.ppg.toFixed(1)}점 — 공격 과열`, { off: -0.008 });
    else if (sum.ppg < 107.5) mk('freedom', '공격자 보호 판정 강화', `리그 평균 ${sum.ppg.toFixed(1)}점 — 득점 저하`, { off: +0.008 });
    if (sum.tpaShare > 0.47) mk('three-line', '3점 라인 15cm 후퇴', `3점 시도 비중 ${(sum.tpaShare * 100).toFixed(1)}%`, { threeLine: -0.008, three: -0.02 });
    else if (sum.tpaShare < 0.39) mk('three-in', '3점 라인 원상 복귀', `3점 시도 비중 ${(sum.tpaShare * 100).toFixed(1)}%`, { threeLine: +0.006 });
    const st = sum.standings; const bottom = st.slice(-3).map(r => r.w);
    if (Math.min(...bottom) <= 15 && !lg.lotteryOdds) mk('lottery', '로터리 확률 평준화(하위 5팀 동일 확률)', `최하위권 ${bottom.join('·')}승 — 탱킹 우려`, { lottery: 'flat5' });
    if (world.season % 7 === 0) mk('deadline', '트레이드 마감일 1주 연기', '시장 활성화 요구', { deadline: +7 });
    maybeProposeExpansion(world, mk);
    franchiseReview(world, mk);
    for (const p of props.filter(x => x.rollback)) ledger(world, 'rule-proposal', { id: p.id, title: p.title, rollback: p.rollback });
    lg.proposals.push(...props);
    for (const p of props) if (p.key === 'relocation' && p.effect.relocate === world.userTid && G.Franchise && G.People) G.Franchise.brandScene(world, p);
    for (const p of props) {
      ledger(world, 'rule-proposal', { id: p.id, title: p.title });
      news(world, `[사무국] 이사회 안건: ${p.title} (${p.why}) — 다음 시즌 발효 여부 투표 예정`, { tag: 'league', important: true });
      if (G.People) G.People.addScene(world, { kind: 'rule-vote', proposal: p.id, title: `이사회 투표: ${p.title}`, lines: [`사무국: "${p.why}. ${p.title} 안건을 표결합니다. ${nTeams(world)}개 구단 중 ${p.threshold === 0.5 ? '과반' : p.threshold === 0.75 ? '3/4' : '2/3'}(${needed(world, p)}표) 찬성 시 ${lbl(p.effective)} 시즌부터 발효됩니다.${GRACE[p.key] ? ' (전환을 위해 1시즌 유예)' : ''}"`, `우리 구단 입장: ${selfInterestNote(world, world.userTid, p)}`], options: [{ key: 'A', label: '찬성', effect: '투표에 반영' }, { key: 'B', label: '반대', effect: '투표에 반영' }] });
    }
    return props;
  }
  function selfInterest(world, tid, p) {
    const t = world.teams[tid]; const st = (world.standingsCache || {})[tid] || { w: 41, l: 41 };
    const own = G.hashNormal('vote', tid, p.id) * 0.25;
    if (p.key === 'lottery') return (st.w > 41 ? 0.35 : -0.25) + (t.market >= 4 ? 0.15 : 0) + own;
    if (p.key === 'def-emphasis' || p.key === 'three-line') return 0.35 + own;           // owners favour league balance
    if (p.key === 'freedom' || p.key === 'three-in') return 0.3 + own;
    if (p.key === 'deadline') return (t.strategy === 'contend' ? 0.2 : 0) + own;
    if (p.key === 'lottery-restore') return (st.w > 41 ? 0.2 : -0.2) + own;
    if (p.key === 'expansion') return 0.45 - (t.market <= 1 ? 0.15 : 0) - Math.max(0, nTeams(world) - 30) * 0.08 + own; // fee share vs. diluted national revenue
    if (p.key === 'relocation') { if (tid === p.effect.relocate) return 1; const to = p.effect.to; return 0.05 + (to && to.conf === t.conf && t.market >= 4 ? -0.15 : 0) + own; }
    if (p.key === 'contraction') { if (tid === p.effect.contract) return -1; const c = world.teams[p.effect.contract]; return 0.08 + (c && c.finances.cash < -400e6 ? 0.15 : 0) + own; }
    return own;
  }
  function selfInterestNote(world, tid, p) { const v = selfInterest(world, tid, p); return v > 0.2 ? '구단 이익에 부합' : v < -0.1 ? '구단 이익에 불리할 수 있음' : '중립'; }

  function tallyVotes(world) {
    const lg = L(world);
    for (const p of lg.proposals.filter(x => x.status === 'voting')) {
      let yes = 0; const ballots = {};
      for (const tid of Object.keys(world.teams)) {
        let v;
        if (tid === world.userTid) {
          const sc = (world.scenes || []).find(s => s.proposal === p.id);
          v = sc && sc.choice ? sc.choice === 'A' : selfInterest(world, tid, p) > 0;
          if (sc && sc.status === 'open') { sc.status = 'resolved'; sc.choice = v ? 'A' : 'B'; sc.result = '기권 처리 — 구단 이익 기준 자동 투표'; }
        } else v = selfInterest(world, tid, p) > 0;
        ballots[tid] = v; if (v) yes++;
      }
      p.votes = { yes, no: nTeams(world) - yes, ballots, needed: needed(world, p) };
      p.status = yes >= needed(world, p) ? 'passed' : 'failed';
      ledger(world, 'rule-vote', { id: p.id, title: p.title, yes, result: p.status });
      news(world, `[사무국] ${p.title} — ${p.status === 'passed' ? '가결' : '부결'} (찬성 ${yes}/${nTeams(world)})${p.status === 'passed' ? `, ${lbl(p.effective)} 시즌 발효${p.effective > world.season + 1 ? ' (유예 기간 적용)' : ''}` : ''}`, { tag: 'league', important: true });
      if (p.status === 'passed' && p.key === 'expansion') announceExpansion(world, p);
    }
    // rules take effect at the start of their effective season (grace period for structural changes)
    for (const p of lg.proposals) if (p.status === 'passed' && !p.applied && !['expansion', 'relocation', 'contraction'].includes(p.key) && p.effective <= world.season + 1) { p.applied = true; apply(world, p); }
  }
  function apply(world, p) {
    const lg = L(world), e = p.effect;
    if (e.off) lg.trend.off = clamp(lg.trend.off + e.off, -0.03, 0.03);
    if (e.threeLine) lg.trend.threeLine = clamp(lg.trend.threeLine + e.threeLine, -0.03, 0.02);
    if (e.three) lg.trend.three = clamp(lg.trend.three + e.three, 0.36, 0.50);
    if (e.lottery === 'flat5') lg.lotteryOdds = [140, 140, 140, 140, 140, 90, 75, 60, 45, 30, 20, 15, 10, 5].map(x => x * 1000 / 1050).map(Math.round);
    if (e.lottery === '2019') lg.lotteryOdds = null;
    if (e.deadline) lg.deadlineDay = clamp((lg.deadlineDay || 106) + e.deadline, 95, 125);
    lg.rulesLog.push({ season: p.effective, title: p.title, key: p.key, effect: e, votes: p.votes.yes, of: p.votes.ballots ? Object.keys(p.votes.ballots).length : 30, baseline: p.baseline || null, rollback: p.rollback || null });
  }

  // ------------------------------------------------------------ CBA cycle
  // At the opt-out season (or the end), owners/players decide; a new deal re-sets cap ratios and terms within bounds.
  function cbaCycle(world) {
    const lg = L(world), c = lg.cba, rng = G.rngOf(world);
    const season = world.season; // season that just ended
    if (season !== c.optOut && season !== c.end) return null;
    // v0.27: if the league office ran interactive talks during the season, their outcome is the deal
    const settled = G.CBATalks ? G.CBATalks.settle(world) : null;
    if (settled && settled.none) return null;
    if (season === c.optOut && !settled) {
      const revG = world.economy.capGrowth;
      const optOut = rng.chance(revG > 0.07 ? 0.55 : 0.3);
      ledger(world, 'cba-optout', { season, optOut });
      if (!optOut) { news(world, `[노사] ${c.name} 상호 옵트아웃 미행사 — ${c.end - 1}-${String(c.end).slice(2)} 시즌까지 유지`, { tag: 'league' }); return null; }
      news(world, `[노사] ${c.name} 옵트아웃 행사 — 신규 단체협약 협상 시작`, { tag: 'league', important: true });
    }
    // negotiation outcome (simulated): owners push tax/apron tightening when many teams pay tax; players push max %/cap growth when revenue grows
    const taxTeams = Object.keys(world.teams).filter(t => G.CBA.luxuryTax(world, t) > 0).length;
    let p = JSON.parse(JSON.stringify(c.params));
    const tighten = (taxTeams - 8) * 0.004 + rng.normal(0, 0.01);
    p.taxRatio = clamp(p.taxRatio - tighten, 1.14, 1.30);
    p.apron1Ratio = clamp(Math.max(p.taxRatio + 0.04, p.apron1Ratio - tighten), 1.19, 1.36);
    p.apron2Ratio = clamp(Math.max(p.apron1Ratio + 0.05, p.apron2Ratio - tighten), 1.25, 1.45);
    p.smoothing = clamp(p.smoothing + rng.normal(0, 0.01), 0.07, 0.12);
    if (world.economy.capGrowth > 0.08 && rng.chance(0.3)) p.maxPct = [0.26, 0.31, 0.36];
    let lockoutRisk = Math.abs(tighten) > 0.02 && rng.chance(0.35);
    // A hard negotiation can become a work stoppage: the next season is shortened and its schedule regenerated.
    let lockout = lockoutRisk && rng.chance(0.5) ? { season: season + 1, games: rng.weighted([66, 72, 50], x => x === 66 ? 5 : x === 72 ? 3 : 1), startDate: `${season}-12-25` } : null;
    if (settled) { p = settled.params; lockout = settled.lockout; lockoutRisk = settled.hard; }
    const term = rng.int(6, 7);
    const deal = { name: `${season + 1} CBA (가상)`, start: season + 1, end: season + term, optOut: season + term - 1, status: 'simulated', params: p, negotiated: season, talks: settled ? { rounds: settled.rounds } : null, hardNegotiation: lockoutRisk, lockout: !!lockout };
    if (lockout) {
      lockout.lostGames = 82 - lockout.games;
      lg.lockout = lockout; lg.lockouts.push({ ...lockout });
      ledger(world, 'lockout', { lockoutSeason: lockout.season, games: lockout.games, lostGames: lockout.lostGames, startDate: lockout.startDate });
      if (lockout.games >= 82) news(world, `[노사] 오프시즌 직장폐쇄 — FA·트레이드 동결 후 개막 전 타결, ${lbl(lockout.season)} 시즌은 82경기 정상 진행`, { tag: 'league', important: true });
      else news(world, `[노사] 직장폐쇄 — 협상 결렬로 ${lbl(lockout.season)} 시즌 개막 연기, ${lockout.games}경기 단축 시즌(${lockout.lostGames}경기 취소). 연봉·구단 수입은 경기 수에 비례해 감소합니다.`, { tag: 'league', important: true });
    }
    lg.cbaHistory.push({ ...c, replaced: season });
    lg.cba = deal;
    ledger(world, 'cba-new', { name: deal.name, start: deal.start, end: deal.end, params: p });
    news(world, `[노사] 신규 단체협약 타결${lockoutRisk ? '(진통 끝에 개막 직전)' : ''} — ${deal.start - 1}-${String(deal.start).slice(2)}부터 ${deal.end - 1}-${String(deal.end).slice(2)}까지 · 사치세선 캡의 ${(p.taxRatio * 100).toFixed(0)}% · 1/2차 에이프런 ${(p.apron1Ratio * 100).toFixed(0)}/${(p.apron2Ratio * 100).toFixed(0)}% · 캡 상승 상한 ${(p.smoothing * 100).toFixed(0)}%`, { tag: 'league', important: true });
    // rules for seasons from the new deal onward are re-derived
    for (const s of Object.keys(world.rules).map(Number)) if (s >= deal.start) delete world.rules[s];
    return deal;
  }

  // ------------------------------------------------------------ franchise map: expansion waves, relocation, contraction
  // All new/relocated identities are fictional. One city pool feeds expansion and relocation; a city that loses its team
  // joins the pool again ("return" narrative). The league has no fixed size: waves can keep coming up to MAX_TEAMS.
  const EXPANSION_FEE = 5.5e9, MAX_TEAMS = 36, MIN_TEAMS = 26;
  const CITY_POOL = [
    { abbr: 'SEA', city: 'Seattle', nick: 'Squall', market: 3, conf: 'West', division: 'Northwest' },
    { abbr: 'LVN', city: 'Las Vegas', nick: 'Neon', market: 2, conf: 'West', division: 'Pacific' },
    { abbr: 'MXC', city: 'Mexico City', nick: 'Aztecas', market: 4, conf: 'West', division: 'Southwest' },
    { abbr: 'LOU', city: 'Louisville', nick: 'Thoroughbreds', market: 1, conf: 'East', division: 'Central' },
    { abbr: 'KCP', city: 'Kansas City', nick: 'Pioneers', market: 2, conf: 'West', division: 'Northwest' },
    { abbr: 'VAN', city: 'Vancouver', nick: 'Tides', market: 2, conf: 'West', division: 'Northwest' },
    { abbr: 'NSH', city: 'Nashville', nick: 'Rhythm', market: 2, conf: 'East', division: 'Southeast' },
    { abbr: 'SDS', city: 'San Diego', nick: 'Surf', market: 3, conf: 'West', division: 'Pacific' },
    { abbr: 'PIT', city: 'Pittsburgh', nick: 'Forge', market: 2, conf: 'East', division: 'Atlantic' },
    { abbr: 'MTL', city: 'Montreal', nick: 'Voyageurs', market: 3, conf: 'East', division: 'Atlantic' },
    { abbr: 'STL', city: 'St. Louis', nick: 'Spirits', market: 2, conf: 'East', division: 'Central' },
    { abbr: 'TPA', city: 'Tampa', nick: 'Tarpons', market: 2, conf: 'East', division: 'Southeast' },
  ];
  const EXPANSION_POOL = CITY_POOL; // v0.11 name
  // approximate longitude, used only to pick the most "border" team when conferences are rebalanced
  const LON = { Boston: -71.1, Brooklyn: -73.9, 'New York': -74, Philadelphia: -75.2, Toronto: -79.4, Chicago: -87.6, Cleveland: -81.7, Detroit: -83, Indiana: -86.2, Milwaukee: -87.9, Atlanta: -84.4, Charlotte: -80.8, Miami: -80.2, Orlando: -81.4, Washington: -77, Denver: -105, Minnesota: -93.3, 'Oklahoma City': -97.5, Portland: -122.7, Utah: -111.9, 'Golden State': -122.4, LA: -118.2, 'Los Angeles': -118.2, Phoenix: -112.1, Sacramento: -121.5, Dallas: -96.8, Houston: -95.4, Memphis: -90, 'New Orleans': -90.1, 'San Antonio': -98.5, Seattle: -122.3, 'Las Vegas': -115.1, 'Mexico City': -99.1, Louisville: -85.8, 'Kansas City': -94.6, Vancouver: -123.1, Nashville: -86.8, 'San Diego': -117.2, Pittsburgh: -80, Montreal: -73.6, 'St. Louis': -90.2, Tampa: -82.5, Austin: -97.7 };
  const NICKS = ['Comets', 'Blaze', 'Rapids', 'Vipers', 'Summit', 'Express', 'Gale', 'Pilots', 'Foxes', 'Quake'];
  function freshNick(world, nick, seed) { const used = new Set(Object.values(world.teams).map(t => t.nick)); if (!used.has(nick)) return nick; const free = NICKS.filter(n => !used.has(n)); return free.length ? free[Math.floor(G.hash01('nick', seed) * free.length)] : nick + ' II'; }
  const defunct = w => w.defunctTeams || (w.defunctTeams = {});
  function tidFree(world, id) { return !world.teams[id] && !defunct(world)[id] && !Object.values(world.teams).some(t => t.abbr === id); }
  function uniqueTid(world, abbr) {
    if (tidFree(world, abbr)) return abbr;
    for (const c of 'ABCDEFGHJKLMNPRSTVWXYZ') { const id = abbr.slice(0, 2) + c; if (tidFree(world, id)) return id; }
    return abbr + world.season;
  }
  function availableCities(world) {
    const used = new Set(Object.values(world.teams).map(t => t.city));
    const vac = (L(world).vacated || []).filter(v => !used.has(v.city) && world.season - v.left >= 4); // a vacated city waits a few years
    const out = [];
    for (const c of CITY_POOL.concat(vac)) if (!used.has(c.city) && !out.some(o => o.city === c.city)) out.push({ ...c, abbr: uniqueTid(world, c.abbr), nick: freshNick(world, c.nick, c.city + world.season) });
    return out;
  }
  function franchiseLog(world, entry) { const lg = L(world); (lg.franchiseLog = lg.franchiseLog || []).push({ season: world.season, ...entry }); }
  // name of a franchise in a given season (relocations keep the tid; contracted teams live in defunctTeams)
  function nameAt(world, tid, season) {
    const t = world.teams[tid] || defunct(world)[tid]; if (!t) return tid || '—';
    const lin = (t.lineage || []).filter(x => season <= x.until).sort((a, b) => a.until - b.until)[0];
    return lin ? `${lin.city} ${lin.nick}` : t.name;
  }
  function abbrAt(world, tid, season) {
    const t = world.teams[tid] || defunct(world)[tid]; if (!t) return tid || '—';
    const lin = (t.lineage || []).filter(x => season <= x.until).sort((a, b) => a.until - b.until)[0];
    return lin ? lin.abbr : t.abbr;
  }

  function announceExpansion(world, p) {
    const lg = L(world);
    const metas = (p.effect.meta || p.effect.expansion.map(a => CITY_POOL.find(x => x.abbr === a))).map(m => ({ ...m }));
    lg.expansion = { season: p.effective, teams: metas.map(m => m.abbr), meta: metas, status: 'announced', fee: EXPANSION_FEE, protect: 8, picksPerTeam: 14, announced: world.season, wave: (lg.expansionHistory || []).length + 1 };
    ledger(world, 'expansion-approved', { joinSeason: lg.expansion.season, teams: lg.expansion.teams });
    const returning = metas.filter(m => m.left);
    news(world, `[사무국] 리그 ${lg.expansion.wave}차 확장 확정 — ${metas.map(m => m.city).join('·')} 구단이 ${lbl(p.effective)} 시즌부터 참가(가상). ${lbl(p.effective - 1)} 시즌 종료 후 확장 드래프트(구단당 8명 보호, 최대 1명 지명).${returning.length ? ` ${returning.map(m => `${m.city}은(는) ${world.season - m.left}년 만에 NBA를 되찾는다.`).join(' ')}` : ''}`, { tag: 'league', important: true });
    for (const m of metas) news(world, `[현지] ${m.city} 시내에 축포 — "${m.city} ${m.nick}" 시즌권 예약 첫날 매진 행렬${m.left ? '. 옛 팬들: "떠난 팀을 원망하던 시간이 끝났다"' : ''}`, { tag: 'league' });
  }
  // Protected list: AI protects its 8 most valuable players; the user's list can be set in world.league.expansion.userProtect.
  function protectedList(world, tid) {
    const ex = L(world).expansion, roster = world.teamRoster[tid].map(id => world.players[id]);
    const manual = tid === world.userTid && ex.userProtect ? ex.userProtect.filter(id => roster.some(p => p.id === id)).slice(0, ex.protect) : null;
    if (manual && ex.userProtectManual) return manual;
    if (manual && manual.length) { const rest = roster.filter(p => !manual.includes(p.id)).sort((a, b) => G.Value.playerValue(world, tid, b) - G.Value.playerValue(world, tid, a)); return manual.concat(rest.slice(0, ex.protect - manual.length).map(p => p.id)); }
    return roster.slice().sort((a, b) => G.Value.playerValue(world, tid, b) - G.Value.playerValue(world, tid, a)).slice(0, ex.protect).map(p => p.id);
  }
  function exposed(world, tid) {
    const prot = new Set(protectedList(world, tid));
    return world.teamRoster[tid].map(id => world.players[id]).filter(p => !prot.has(p.id) && p.contract && p.contract.type !== 'twoway' && p.contract.end > world.season && !(p.draft && p.draft.year === world.season));
  }
  // Keep conferences within one team of each other: move the most "border" team of the larger conference.
  function rebalance(world) {
    const moves = [], conf = c => Object.values(world.teams).filter(t => t.conf === c);
    for (let g = 0; g < 6 && Math.abs(conf('West').length - conf('East').length) >= 2; g++) {
      const from = conf('West').length > conf('East').length ? 'West' : 'East', to = from === 'West' ? 'East' : 'West';
      // the West team furthest east (or East team furthest west) crosses over; unknown cities fall back to the middle
      const lon = t => LON[t.city] !== undefined ? LON[t.city] : -95;
      const mv = conf(from).slice().sort((a, b) => from === 'West' ? lon(b) - lon(a) : lon(a) - lon(b))[0];
      const divs = {}; for (const t of conf(to)) divs[t.division] = (divs[t.division] || 0) + 1;
      const pref = to === 'East' ? ['Southeast', 'Central', 'Atlantic'] : ['Southwest', 'Northwest', 'Pacific'];
      const div = Object.keys(divs).sort((a, b) => divs[a] - divs[b] || pref.indexOf(a) - pref.indexOf(b))[0];
      moves.push(`${mv.abbr}: ${mv.conf}/${mv.division} → ${to}/${div}`);
      mv.conf = to; mv.division = div;
    }
    return moves;
  }
  function runExpansion(world, opts = {}) {
    const lg = L(world), ex = lg.expansion, rng = G.rngOf(world);
    const old = Object.keys(world.teams);
    const from = opts.fromSeason || world.season + 1;
    ex.teams = [];
    for (const m of ex.meta || []) {
      const tid = uniqueTid(world, m.abbr);
      const t = G.World.baseTeam(world, rng, { ...m, abbr: m.abbr, tid });
      t.expansion = ex.season; t.fanHype = 0.7; t.strategy = 'rebuild'; t.strategyReason = '창단 구단';
      t.finances.cash = 150e6; t.virtual = true;
      if (G.Franchise) t.arena = G.Franchise.makeArena(world, t, { built: from, condition: 96, leaseEnd: from + 25, publicShare: 0.55, salt: 'exp' });
      G.World.addPicks(world, t.tid, from, from + 6);
      for (let y = from; y < from + 2; y++) { const id = `K${y}-2X-${t.tid}`; world.picks[id] = { id, year: y, round: 2, original: t.tid, owner: t.tid, protection: null, used: false, extra: true, note: '확장팀 추가 2라운드' }; }
      ex.teams.push(t.tid);
      if (m.left) lg.vacated = (lg.vacated || []).filter(v => v.city !== m.city);
      franchiseLog(world, { kind: 'expansion', tid: t.tid, text: `${t.name} 창단${m.left ? ` — ${m.city}, ${world.season - m.left}년 만의 귀환` : ''}` });
    }
    ex.realign = rebalance(world);
    ex.sources = old;
    const per = Math.min(ex.picksPerTeam, Math.floor(old.length / ex.teams.length));
    const order = []; for (let r = 0; r < per; r++) order.push(...(r % 2 ? ex.teams.slice().reverse() : ex.teams));
    G.Franchise.createDraft(world, { kind: 'expansion', drafters: ex.teams.slice(), order, sources: old, salarySeason: from });
    news(world, `[사무국] ${ex.wave || 1}차 확장 드래프트 개시 — ${ex.teams.map(t => world.teams[t].name).join(', ')} 참가, 기존 구단당 ${ex.protect}명 보호·최대 1명 지명`, { tag: 'league', important: true });
    if (!opts.deferForUser) G.Franchise.step(world);
    return ex;
  }
  function finishExpansion(world, sd) {
    const lg = L(world), ex = lg.expansion; const old = sd.sources.filter(t => world.teams[t]);
    const picks = sd.picks.filter(x => !x.pass);
    const share = Math.round(ex.fee * ex.teams.length / Math.max(1, old.length));
    for (const tid of old) { world.teams[tid].finances.cash += share; world.teams[tid].finances.history.push({ season: world.season, revenue: share, payroll: 0, tax: 0, staff: 0, net: share, note: '확장 가입비 분배' }); }
    ex.status = 'done'; ex.draft = picks; ex.feeShare = share;
    (lg.expansionHistory = lg.expansionHistory || []).push(ex);
    ledger(world, 'expansion', { teams: ex.teams, picks: picks.length, realign: ex.realign, wave: ex.wave });
    news(world, `[사무국] ${ex.wave || 1}차 확장 드래프트 완료 — ${ex.teams.map(t => `${world.teams[t].name} ${picks.filter(x => x.tid === t).length}명`).join(', ')} 지명. ${ex.realign && ex.realign.length ? '지구 재편: ' + ex.realign.join(', ') + '. ' : ''}기존 구단당 가입비 분배 약 ${(share / 1e6).toFixed(0)}M 달러. 리그는 이제 ${nTeams(world)}개 구단.`, { tag: 'league', important: true });
  }
  function maybeProposeExpansion(world, mk) {
    const lg = L(world), n = nTeams(world);
    if (lg.expansion && lg.expansion.status === 'announced') return;
    if (world.settings.exp && world.settings.exp.noExpansion) return; // experiment switch
    const last = Math.max(0, ...(lg.expansionHistory || (lg.expansion ? [lg.expansion] : [])).map(e => e.season || 0), lg.lastContraction || 0);
    if (n >= MAX_TEAMS || world.season < 2032 || world.season - last < (n >= 32 ? 12 : 7)) return; // later waves get rarer (market saturation)
    const k = n % 2 ? 1 : 2;
    const pool = availableCities(world); if (pool.length < k) return;
    const rng = G.rngOf(world);
    if (!rng.chance(n < 30 ? 0.5 : n >= 32 ? 0.12 : world.season >= 2038 ? 0.4 : 0.22)) return;
    const pick = [];
    const left = pool.slice();
    for (let i = 0; i < k; i++) { const c = rng.weighted(left, x => (x.market + 1) * (x.left ? 1.6 : 1)); pick.push(c); left.splice(left.indexOf(c), 1); }
    mk('expansion', `리그 확장: ${pick.map(x => x.city).join('·')} ${k}개 구단 창단`, `확장 가입비(구단당 약 ${(EXPANSION_FEE / 1e9).toFixed(1)}B 달러) 분배·시장 확대 · 현재 ${n}개 구단`, { expansion: pick.map(x => x.abbr), meta: pick }, { effective: world.season + 2 });
  }

  // ---- relocation & contraction: a story arc driven by finances (distress) rather than a dice roll
  function fr(world, tid) { const lg = L(world); lg.franchise = lg.franchise || {}; return lg.franchise[tid] || (lg.franchise[tid] = { distress: 0, stage: null, since: null, blocked: 0, cool: 0 }); }
  function distressSignal(world, t) {
    const h = t.finances.history.filter(x => !x.note).slice(-3);
    if (h.length < 2) return 0;
    const net = h.reduce((a, x) => a + x.net, 0) / h.length;
    const st = (world.standingsCache || {})[t.tid] || { w: 41, l: 41 };
    let s = 0;
    if (net < -12e6) s += 0.35; if (net < -30e6) s += 0.35;
    if (t.finances.cash < -40e6) s += 0.35;
    if (t.market <= 2 && t.fanHype < 0.42) s += 0.35;
    if (G.Franchise) { const a = G.Franchise.arenaDistress(world, t); if (a < 0) return 0; s += a; } // a stadium under construction ends the story
    if (st.w < 28) s += 0.25;
    if (t.expansion && world.season - t.expansion < 8) s *= 0.4; // new franchises get patience
    if (t.relocatedSeason && world.season - t.relocatedSeason < 10) s *= 0.3;
    return s;
  }
  function franchiseReview(world, mk) {
    const lg = L(world), rng = G.rngOf(world);
    if (lg.proposals.some(p => p.status === 'voting' && (p.key === 'relocation' || p.key === 'contraction'))) return;
    for (const t of Object.values(world.teams)) {
      const f = fr(world, t.tid), s = distressSignal(world, t);
      f.distress = clamp(s > 0 ? f.distress + s * 0.8 : f.distress - 1, 0, 6);
      if (f.cool > 0) { f.cool--; continue; }
      const user = t.tid === world.userTid;
      if (!f.stage && f.distress >= 2.5 && rng.chance(clamp(0.2 + (f.distress - 2.5) * 0.25, 0, 0.9))) {
        f.stage = 'threat'; f.since = world.season;
        news(world, `[소식통] ${t.name} 구단주, 신축 구장 협상 난항 — "다른 도시의 제안을 들어볼 수밖에 없다" (누적 적자·관중 감소)`, { teams: [t.tid], tag: 'league', status: 'rumor', important: user });
        franchiseLog(world, { kind: 'relocation-threat', tid: t.tid, text: `${t.name} 연고지 이전 검토 보도` });
        if (user && G.People) G.People.addScene(world, { kind: 'relocation', tid: t.tid, title: `구단주 면담 — 연고지 이전 검토`, lines: [`구단주: "${t.city}에서 3년째 적자입니다. 시와 신구장 협상이 끝내 안 되면 이전 신청을 낼 겁니다."`, `지역 언론: "${t.nick} 팬들이 시청 앞에서 '우리 팀을 지켜라' 집회를 예고했다."`, `GM으로서의 입장은 구단주 신뢰와 팬 여론, 그리고 이전 가능성에 영향을 줍니다.`], options: [{ key: 'A', label: '이전 계획 지지', effect: '구단주 신뢰 +3, 이전 가능성 상승' }, { key: 'B', label: '잔류 캠페인 지원(시와 협상 중재)', effect: '구단주 신뢰 −3, 팬 열기 +, 50% 확률로 위기 완화' }, { key: 'C', label: '공식 입장 유보', effect: '변화 없음' }] });
        continue;
      }
      if (f.stage === 'threat' && f.distress < 0.75) {
        f.stage = null; f.cool = 3;
        news(world, `[현지] ${t.city}, ${t.nick}와 신구장 합의 — 구단주 "이 도시에 남겠다". 팬들 환호`, { teams: [t.tid], tag: 'league', important: user });
        franchiseLog(world, { kind: 'stay', tid: t.tid, text: `${t.name} 잔류 확정(신구장 합의)` });
        continue;
      }
      if (f.stage === 'threat' && world.season - f.since >= 2 && f.distress >= 3.5 && !(lg.lastRelocation && world.season - lg.lastRelocation < 5)) {
        const cand = availableCities(world); const dest = cand.length ? rng.weighted(cand, x => (x.market + 1) ** 2) : null;
        if (dest && nTeams(world) > MIN_TEAMS) {
          const keepNick = rng.chance(0.4);
          const to = { ...dest, nick: keepNick ? t.nick : dest.nick };
          mk('relocation', `연고지 이전: ${t.name} → ${to.city} ${to.nick}`, `누적 적자·관중 감소(위기 지수 ${f.distress.toFixed(1)}), ${to.city} 신구장 제안`, { relocate: t.tid, to }, { threshold: 0.5 });
          f.stage = 'application';
          continue;
        }
      }
      // contraction: only when relocation is impossible or repeatedly blocked and the club is deeply insolvent
      if (!user && f.stage && f.distress >= 4.5 && (f.blocked >= 1 || !availableCities(world).length) && t.finances.cash < -150e6 && nTeams(world) > MIN_TEAMS && rng.chance(0.35)) {
        mk('contraction', `구단 해체: ${t.name}`, `만성 적자(현금 ${(t.finances.cash / 1e6).toFixed(0)}M), 이전 대안 무산 — 분산 드래프트로 선수 재배치`, { contract: t.tid }, { threshold: 0.75 });
        f.stage = 'contraction';
      }
    }
  }
  function relocationChoice(world, sc, key) {
    const t = world.teams[sc.tid]; if (!t) return '구단 정보가 없습니다.';
    const f = fr(world, t.tid);
    if (key === 'A') { world.gm.ownerTrust = clamp(world.gm.ownerTrust + 3, 0, 100); f.distress += 0.5; return '구단주: "든든하군. 다음 이사회에 신청서를 올리겠소."'; }
    if (key === 'B') {
      world.gm.ownerTrust = clamp(world.gm.ownerTrust - 3, 0, 100); t.fanHype = clamp(t.fanHype + 0.05, 0, 1);
      if (G.hash01('reloc', t.tid, world.season) < 0.5) { f.distress = Math.max(0, f.distress - 1.5); news(world, `[현지] ${t.city} 시의회, ${t.nick} 경기장 보수 예산 승인 — GM 중재 효과`, { teams: [t.tid], tag: 'league' }); return '시의회가 경기장 보수 예산을 승인했습니다. 이전 위기가 완화되었습니다.'; }
      return '시와의 협상은 진전이 없었습니다. 구단주는 불쾌해했지만 팬들은 지지를 보냈습니다.';
    }
    return '입장을 유보했습니다.';
  }
  function relocate(world, p) {
    const t = world.teams[p.effect.relocate], to = p.effect.to; if (!t) return;
    const lg = L(world);
    const prev = { city: t.city, nick: t.nick, abbr: t.abbr, name: t.name, market: t.market, conf: t.conf, division: t.division, until: world.season };
    (t.lineage = t.lineage || []).push(prev);
    (lg.vacated = lg.vacated || []).push({ abbr: prev.abbr, city: prev.city, nick: prev.nick, market: prev.market, conf: prev.conf, division: prev.division, left: world.season, fromTid: t.tid });
    t.city = to.city; t.nick = to.nick; t.abbr = uniqueTid(world, to.abbr) === t.tid ? to.abbr : uniqueTid(world, to.abbr); t.name = `${to.city} ${to.nick}`;
    t.market = to.market; t.conf = to.conf; t.division = to.division; t.relocatedSeason = world.season + 1; t.virtual = true;
    t.brand = p.effect.brand || (to.nick === prev.nick ? 'keep' : 'local');
    t.fanHype = t.brand === 'fan' ? 0.72 : t.brand === 'keep' ? 0.62 : 0.67;
    if (G.Franchise) t.arena = G.Franchise.makeArena(world, t, { built: world.season + 1, condition: 95, leaseEnd: world.season + 26, publicShare: 0.5, salt: 'reloc' + world.season, name: `${to.city} ${['Arena', 'Center', 'Fieldhouse'][Math.floor(G.hash01('ra', t.tid, world.season) * 3)]}`, capacity: 18500 });
    t.finances.cash -= 120e6; t.finances.history.push({ season: world.season, revenue: 0, payroll: 0, tax: 0, staff: 0, net: -120e6, note: '연고지 이전 비용·이전료' });
    const f = fr(world, t.tid); f.distress = 0; f.stage = null; f.cool = 6; f.blocked = 0; lg.lastRelocation = world.season;
    const realign = rebalance(world);
    ledger(world, 'relocation', { tid: t.tid, from: prev.name, to: t.name, realign });
    franchiseLog(world, { kind: 'relocation', tid: t.tid, text: `${prev.name} → ${t.name} 연고지 이전${realign.length ? ` (재편: ${realign.join(', ')})` : ''}` });
    news(world, `[사무국] ${prev.name}, ${t.name}(으)로 연고지 이전 확정 — ${lbl(world.season + 1)} 시즌부터 ${t.city}에서 경기.${realign.length ? ' 지구 재편: ' + realign.join(', ') : ''}`, { teams: [t.tid], tag: 'league', important: true });
    news(world, `[현지] ${prev.city}의 마지막 밤 — 팬들은 경기장 앞에 ${prev.nick} 유니폼을 내려놓았다. "언젠가 농구는 이 도시로 돌아올 것"`, { teams: [t.tid], tag: 'league' });
    news(world, `[현지] ${t.city}, ${t.name} 환영 퍼레이드 — 첫 시즌권 판매 신기록`, { teams: [t.tid], tag: 'league' });
    if (t.tid === world.userTid) world.inbox.push({ id: G.util.nextId(world, 'I'), kind: 'note', text: `우리 구단이 ${t.city}로 이전합니다. 새 시장 규모 ${t.market}/5, 팬 열기는 새 도시 효과로 상승했습니다.`, day: world.day, season: world.season });
  }
  function contract(world, p) {
    const tid = p.effect.contract, t = world.teams[tid]; if (!t || tid === world.userTid) return;
    const lg = L(world), rng = G.rngOf(world);
    // players under contract wait in a dispersal pool; everyone else is a free agent now
    const order = G.Season.standings(world).slice().reverse().map(r => r.tid).filter(x => x !== tid);
    const pool = [];
    for (const id of world.teamRoster[tid].slice()) {
      const q = world.players[id];
      q.tid = null; q.lastTid = tid; q.birdTid = null;
      if (q.contract && !q.contract.expired && q.contract.end > world.season) { q.status = 'dispersal'; pool.push(id); }
      else { q.status = 'fa'; q.birdYears = 0; q.contract = { ...(q.contract || {}), expired: true }; world.freeAgents.push(id); }
    }
    world.teamRoster[tid] = [];
    // picks: the club's own future picks vanish (holders get cash), picks it held go back to their original teams
    const comp = [];
    for (const k of Object.values(world.picks)) {
      if (k.used) continue;
      if (k.original === tid) { if (k.owner !== tid && world.teams[k.owner]) { comp.push(k.owner); world.teams[k.owner].finances.cash += k.round === 1 ? 25e6 : 4e6; } delete world.picks[k.id]; }
      else if (k.owner === tid) { k.owner = k.original; k.note = `${t.abbr} 해체로 원소유 구단 반환`; }
    }
    for (const tr of Object.values(world.trades || {})) if (tr.teams && tr.teams.includes(tid) && !['executed', 'rejected', 'cancelled'].includes(tr.status)) tr.status = 'cancelled';
    for (const o of Object.values(world.offers || {})) if (o.tid === tid && o.status === 'pending') o.status = 'withdrawn';
    if (world.coaches[t.coachId]) world.coaches[t.coachId].tid = null;
    if (world.standingsCache) delete world.standingsCache[tid];
    const keep = { ...t, defunct: world.season };
    defunct(world)[tid] = keep;
    delete world.teams[tid]; delete world.teamRoster[tid];
    (lg.vacated = lg.vacated || []).push({ abbr: t.abbr, city: t.city, nick: t.nick, market: t.market, conf: t.conf, division: t.division, left: world.season, fromTid: tid });
    lg.lastContraction = world.season;
    const realign = rebalance(world);
    lg.contraction = { tid, name: t.name, city: t.city, comp: new Set(comp).size, realign };
    news(world, `[현지] ${t.city}의 농구가 멈췄다 — 마지막 홈경기 티켓이 기념품이 되었다. 선수협 "구성원 보호를 위해 모든 수단 검토"`, { tag: 'league' });
    const rounds = 3, seq = []; for (let r = 0; r < rounds; r++) seq.push(...order);
    G.Franchise.createDraft(world, { kind: 'dispersal', drafters: order, order: seq, pool, from: tid, salarySeason: world.season + 1 });
    G.Franchise.step(world);
    return lg.contraction;
  }
  function finishContraction(world, sd) {
    const lg = L(world), c = lg.contraction || { name: sd.from, realign: [] };
    for (const id of sd.pool) { const q = world.players[id]; if (q && q.status === 'dispersal') { q.status = 'fa'; q.birdYears = 0; q.contract = { ...(q.contract || {}), expired: true, waived: true }; world.freeAgents.push(id); q.transactions.push({ season: world.season, day: world.day, kind: 'contraction-release', from: sd.from }); } }
    const picks = sd.picks.filter(x => !x.pass);
    c.draft = picks;
    ledger(world, 'contraction', { tid: sd.from, picks: picks.length, realign: c.realign });
    franchiseLog(world, { kind: 'contraction', tid: sd.from, text: `${c.name} 해체 — 분산 드래프트 ${picks.length}명${c.comp ? `, 픽 보유 ${c.comp}개 구단 현금 보상` : ''}` });
    news(world, `[사무국] ${c.name} 해체 확정 — 분산 드래프트에서 ${picks.length}명이 새 팀을 찾았고 나머지는 FA가 됩니다. 리그는 ${nTeams(world)}개 구단으로 축소.${c.realign.length ? ' 지구 재편: ' + c.realign.join(', ') : ''}`, { tag: 'league', important: true });
  }

  function seasonEnd(world) { if (G.Franchise) G.Franchise.arenaSeason(world); proposeRules(world); }
  function rollover(world) {
    tallyVotes(world);
    const lg = L(world);
    for (const p of lg.proposals) if (p.status === 'passed' && !p.applied && (p.key === 'relocation' || p.key === 'contraction')) { p.applied = true; if (p.key === 'relocation') relocate(world, p); else contract(world, p); }
    for (const p of lg.proposals) if (p.status === 'failed' && !p.handled && (p.key === 'relocation' || p.key === 'contraction')) {
      p.handled = true; const tid = p.effect.relocate || p.effect.contract, f = fr(world, tid);
      f.stage = 'threat'; f.blocked++; f.cool = 1; f.distress = Math.max(0, f.distress - 0.5);
      if (world.teams[tid]) { news(world, `[사무국] ${world.teams[tid].name} ${p.key === 'relocation' ? '이전 신청 부결 — 구단주 "포기하지 않겠다"' : '해체안 부결 — 리그가 매각 주선에 나선다'}`, { teams: [tid], tag: 'league', important: true }); franchiseLog(world, { kind: p.key + '-blocked', tid, text: `${world.teams[tid].name} ${p.key === 'relocation' ? '이전' : '해체'}안 부결` }); }
    }
    cbaCycle(world); stepTrend(world);
    const ex = lg.expansion;
    if (ex && ex.status === 'announced' && world.season + 1 >= ex.season) runExpansion(world);
  }

  G.League = { franchiseState: fr, logFranchise: franchiseLog, freshNick, finishExpansion, finishContraction, CBA_2023, CITY_POOL, EXPANSION_POOL, MAX_TEAMS, announceExpansion, runExpansion, protectedList, exposed, availableCities, rebalance, franchiseReview, relocationChoice, relocate, contract, nameAt, abbrAt, distressSignal, onCooldown, metricOf, ensure, params, stepTrend, anchorTarget, proposeRules, tallyVotes, apply, cbaCycle, seasonEnd, rollover, selfInterest };
})(globalThis.NBAGM = globalThis.NBAGM || {});
