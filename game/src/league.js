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
    if (!world.league.evaluations) { world.league.evaluations = []; world.league.lockouts = world.league.lockouts || []; } // v0.11 migration
    return world.league;
  }
  const L = w => ensure(w);
  const nTeams = w => Object.keys(w.teams).length;
  const needed = w => Math.ceil(nTeams(w) * 2 / 3);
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
    t.three = clamp(t.three + rng.normal(0.002, 0.006) + (0.43 - t.three) * 0.08, 0.36, 0.50);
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
    const mk = (key, title, why, effect, extra) => { if (onCooldown(world, key)) return; props.push({ id: nextId(world, 'RP'), key, title, why, effect, season: world.season, effective: world.season + 1 + (GRACE[key] || 0), status: 'voting', votes: null, baseline: metricOf(world, FAMILY[key] || key, sum), ...(extra || {}) }); };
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
    if (sum.tpaShare > 0.48) mk('three-line', '3점 라인 15cm 후퇴', `3점 시도 비중 ${(sum.tpaShare * 100).toFixed(1)}%`, { threeLine: -0.008, three: -0.02 });
    else if (sum.tpaShare < 0.37) mk('three-in', '3점 라인 원상 복귀', `3점 시도 비중 ${(sum.tpaShare * 100).toFixed(1)}%`, { threeLine: +0.006 });
    const st = sum.standings; const bottom = st.slice(-3).map(r => r.w);
    if (Math.min(...bottom) <= 15 && !lg.lotteryOdds) mk('lottery', '로터리 확률 평준화(하위 5팀 동일 확률)', `최하위권 ${bottom.join('·')}승 — 탱킹 우려`, { lottery: 'flat5' });
    if (world.season % 7 === 0) mk('deadline', '트레이드 마감일 1주 연기', '시장 활성화 요구', { deadline: +7 });
    if (!lg.expansion && nTeams(world) === 30 && world.season >= 2032 && G.rngOf(world).chance(world.season >= 2038 ? 0.45 : 0.22)) {
      const ex = EXPANSION_POOL.filter(x => !world.teams[x.abbr]).slice(0, 2);
      if (ex.length === 2) mk('expansion', `리그 확장: ${ex.map(x => x.city).join('·')} 2개 구단 창단`, `확장 가입비(구단당 약 ${(EXPANSION_FEE / 1e9).toFixed(1)}B 달러) 분배·시장 확대`, { expansion: ex.map(x => x.abbr) }, { effective: world.season + 2 });
    }
    for (const p of props.filter(x => x.rollback)) ledger(world, 'rule-proposal', { id: p.id, title: p.title, rollback: p.rollback });
    lg.proposals.push(...props);
    for (const p of props) {
      ledger(world, 'rule-proposal', { id: p.id, title: p.title });
      news(world, `[사무국] 이사회 안건: ${p.title} (${p.why}) — 다음 시즌 발효 여부 투표 예정`, { tag: 'league', important: true });
      if (G.People) G.People.addScene(world, { kind: 'rule-vote', proposal: p.id, title: `이사회 투표: ${p.title}`, lines: [`사무국: "${p.why}. ${p.title} 안건을 표결합니다. ${nTeams(world)}개 구단 중 2/3(${needed(world)}표) 찬성 시 ${lbl(p.effective)} 시즌부터 발효됩니다.${GRACE[p.key] ? ' (전환을 위해 1시즌 유예)' : ''}"`, `우리 구단 입장: ${selfInterestNote(world, world.userTid, p)}`], options: [{ key: 'A', label: '찬성', effect: '투표에 반영' }, { key: 'B', label: '반대', effect: '투표에 반영' }] });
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
    if (p.key === 'expansion') return 0.45 - (t.market <= 1 ? 0.15 : 0) + own; // fee share outweighs diluted national revenue for most owners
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
      p.votes = { yes, no: nTeams(world) - yes, ballots, needed: needed(world) };
      p.status = yes >= needed(world) ? 'passed' : 'failed';
      ledger(world, 'rule-vote', { id: p.id, title: p.title, yes, result: p.status });
      news(world, `[사무국] ${p.title} — ${p.status === 'passed' ? '가결' : '부결'} (찬성 ${yes}/${nTeams(world)})${p.status === 'passed' ? `, ${lbl(p.effective)} 시즌 발효${p.effective > world.season + 1 ? ' (유예 기간 적용)' : ''}` : ''}`, { tag: 'league', important: true });
      if (p.status === 'passed' && p.key === 'expansion') announceExpansion(world, p);
    }
    // rules take effect at the start of their effective season (grace period for structural changes)
    for (const p of lg.proposals) if (p.status === 'passed' && !p.applied && p.key !== 'expansion' && p.effective <= world.season + 1) { p.applied = true; apply(world, p); }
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
    if (season === c.optOut) {
      const revG = world.economy.capGrowth;
      const optOut = rng.chance(revG > 0.07 ? 0.55 : 0.3);
      ledger(world, 'cba-optout', { season, optOut });
      if (!optOut) { news(world, `[노사] ${c.name} 상호 옵트아웃 미행사 — ${c.end - 1}-${String(c.end).slice(2)} 시즌까지 유지`, { tag: 'league' }); return null; }
      news(world, `[노사] ${c.name} 옵트아웃 행사 — 신규 단체협약 협상 시작`, { tag: 'league', important: true });
    }
    // negotiation outcome (simulated): owners push tax/apron tightening when many teams pay tax; players push max %/cap growth when revenue grows
    const taxTeams = Object.keys(world.teams).filter(t => G.CBA.luxuryTax(world, t) > 0).length;
    const p = JSON.parse(JSON.stringify(c.params));
    const tighten = (taxTeams - 8) * 0.004 + rng.normal(0, 0.01);
    p.taxRatio = clamp(p.taxRatio - tighten, 1.14, 1.30);
    p.apron1Ratio = clamp(Math.max(p.taxRatio + 0.04, p.apron1Ratio - tighten), 1.19, 1.36);
    p.apron2Ratio = clamp(Math.max(p.apron1Ratio + 0.05, p.apron2Ratio - tighten), 1.25, 1.45);
    p.smoothing = clamp(p.smoothing + rng.normal(0, 0.01), 0.07, 0.12);
    if (world.economy.capGrowth > 0.08 && rng.chance(0.3)) p.maxPct = [0.26, 0.31, 0.36];
    const lockoutRisk = Math.abs(tighten) > 0.02 && rng.chance(0.35);
    // A hard negotiation can become a work stoppage: the next season is shortened and its schedule regenerated.
    const lockout = lockoutRisk && rng.chance(0.5) ? { season: season + 1, games: rng.weighted([66, 72, 50], x => x === 66 ? 5 : x === 72 ? 3 : 1), startDate: `${season}-12-25` } : null;
    const term = rng.int(6, 7);
    const deal = { name: `${season + 1} CBA (가상)`, start: season + 1, end: season + term, optOut: season + term - 1, status: 'simulated', params: p, negotiated: season, hardNegotiation: lockoutRisk, lockout: !!lockout };
    if (lockout) {
      lockout.lostGames = 82 - lockout.games;
      lg.lockout = lockout; lg.lockouts.push({ ...lockout });
      ledger(world, 'lockout', { lockoutSeason: lockout.season, games: lockout.games, lostGames: lockout.lostGames, startDate: lockout.startDate });
      news(world, `[노사] 직장폐쇄 — 협상 결렬로 ${lbl(lockout.season)} 시즌 개막 연기, ${lockout.games}경기 단축 시즌(${lockout.lostGames}경기 취소). 연봉·구단 수입은 경기 수에 비례해 감소합니다.`, { tag: 'league', important: true });
    }
    lg.cbaHistory.push({ ...c, replaced: season });
    lg.cba = deal;
    ledger(world, 'cba-new', { name: deal.name, start: deal.start, end: deal.end, params: p });
    news(world, `[노사] 신규 단체협약 타결${lockoutRisk ? '(진통 끝에 개막 직전)' : ''} — ${deal.start - 1}-${String(deal.start).slice(2)}부터 ${deal.end - 1}-${String(deal.end).slice(2)}까지 · 사치세선 캡의 ${(p.taxRatio * 100).toFixed(0)}% · 1/2차 에이프런 ${(p.apron1Ratio * 100).toFixed(0)}/${(p.apron2Ratio * 100).toFixed(0)}% · 캡 상승 상한 ${(p.smoothing * 100).toFixed(0)}%`, { tag: 'league', important: true });
    // rules for seasons from the new deal onward are re-derived
    for (const s of Object.keys(world.rules).map(Number)) if (s >= deal.start) delete world.rules[s];
    return deal;
  }

  // ------------------------------------------------------------ expansion (fictional franchises; real-data teams untouched)
  const EXPANSION_FEE = 5.5e9;
  const EXPANSION_POOL = [
    { abbr: 'SEA', city: 'Seattle', nick: 'Squall', market: 3, conf: 'West', division: 'Northwest' },
    { abbr: 'LVN', city: 'Las Vegas', nick: 'Neon', market: 2, conf: 'West', division: 'Pacific' },
    { abbr: 'MXC', city: 'Mexico City', nick: 'Aztecas', market: 4, conf: 'West', division: 'Southwest' },
    { abbr: 'LOU', city: 'Louisville', nick: 'Thoroughbreds', market: 1, conf: 'East', division: 'Central' },
  ];
  function announceExpansion(world, p) {
    const lg = L(world);
    lg.expansion = { season: p.effective, teams: p.effect.expansion, status: 'announced', fee: EXPANSION_FEE, protect: 8, picksPerTeam: 14, announced: world.season };
    ledger(world, 'expansion-approved', { joinSeason: lg.expansion.season, teams: lg.expansion.teams });
    news(world, `[사무국] 리그 확장 확정 — ${p.effect.expansion.map(a => EXPANSION_POOL.find(x => x.abbr === a).city).join('·')} 구단이 ${lbl(p.effective)} 시즌부터 참가(가상). ${lbl(p.effective - 1)} 시즌 종료 후 확장 드래프트(구단당 8명 보호, 최대 1명 지명).`, { tag: 'league', important: true });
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
  function runExpansion(world) {
    const lg = L(world), ex = lg.expansion, rng = G.rngOf(world);
    const old = Object.keys(world.teams);
    const realign = [];
    for (const abbr of ex.teams) {
      const meta = EXPANSION_POOL.find(x => x.abbr === abbr);
      const t = G.World.baseTeam(world, rng, meta);
      t.expansion = ex.season; t.fanHype = 0.7; t.strategy = 'rebuild'; t.strategyReason = '창단 구단';
      t.finances.cash = 150e6; t.virtual = true;
      G.World.addPicks(world, t.tid, world.season + 1, world.season + 7);
    }
    // realignment: keep conferences even (move the easternmost West team to the smallest East division)
    const conf = c => Object.values(world.teams).filter(t => t.conf === c);
    while (conf('West').length - conf('East').length >= 2 || conf('East').length - conf('West').length >= 2) {
      const from = conf('West').length > conf('East').length ? 'West' : 'East', to = from === 'West' ? 'East' : 'West';
      const order = from === 'West' ? ['MEM', 'NOP', 'SAS', 'MIN'] : ['CHI', 'IND', 'DET'];
      const mv = order.map(a => world.teams[a]).find(t => t && t.conf === from && !t.expansion) || conf(from).find(t => !t.expansion);
      const divs = {}; for (const t of conf(to)) divs[t.division] = (divs[t.division] || 0) + 1;
      const pref = to === 'East' ? ['Southeast', 'Central', 'Atlantic'] : ['Southwest', 'Northwest', 'Pacific']; const div = Object.keys(divs).sort((a, b) => divs[a] - divs[b] || pref.indexOf(a) - pref.indexOf(b))[0];
      realign.push(`${mv.abbr}: ${mv.conf}/${mv.division} → ${to}/${div}`);
      mv.conf = to; mv.division = div;
    }
    // expansion draft: teams alternate; each existing team loses at most one player
    const taken = new Set(), picks = [], capRoom = G.CBA.rules(world, world.season + 1).cap * 0.92;
    const pay = tid => G.CBA.payroll(world, tid, world.season + 1);
    for (let r = 0; r < ex.picksPerTeam; r++) for (const tid of (r % 2 ? ex.teams.slice().reverse() : ex.teams)) {
      let best = null, bv = -Infinity;
      for (const src of old) {
        if (taken.has(src)) continue;
        for (const p of exposed(world, src)) {
          const sal = G.CBA.salaryIn(p.contract, world.season + 1);
          if (pay(tid) + sal > capRoom && r >= 6) continue;
          const v = G.Value.playerValue(world, tid, p) - (sal / 1e6) * 0.004 + rng.normal(0, 0.01);
          if (v > bv) { bv = v; best = { p, src }; }
        }
      }
      if (!best) continue;
      const { p, src } = best; taken.add(src);
      world.teamRoster[src] = world.teamRoster[src].filter(x => x !== p.id); world.teamRoster[tid].push(p.id);
      p.tid = tid; p.birdTid = tid;
      if (p.tradeRequest) p.tradeRequest = null;
      p.transactions.push({ season: world.season, day: world.day, kind: 'expansion-draft', from: src, to: tid });
      picks.push({ round: r + 1, tid, pid: p.id, name: p.name, from: src });
      ledger(world, 'expansion-pick', { tid, pid: p.id, from: src });
      if (src === world.userTid) news(world, `[확장 드래프트] ${world.teams[tid].name}이(가) 우리 구단의 ${p.name}을(를) 지명했습니다.`, { teams: [src, tid], tag: 'league', important: true });
    }
    // fee distribution to incumbent owners
    const share = Math.round(ex.fee * ex.teams.length / old.length);
    for (const tid of old) { world.teams[tid].finances.cash += share; world.teams[tid].finances.history.push({ season: world.season, revenue: share, payroll: 0, tax: 0, staff: 0, net: share, note: '확장 가입비 분배' }); }
    ex.status = 'done'; ex.draft = picks; ex.realign = realign; ex.feeShare = share;
    ledger(world, 'expansion', { teams: ex.teams, picks: picks.length, realign });
    news(world, `[사무국] 확장 드래프트 완료 — ${ex.teams.map(t => `${world.teams[t].name} ${picks.filter(x => x.tid === t).length}명`).join(', ')} 지명. ${realign.length ? '지구 재편: ' + realign.join(', ') + '. ' : ''}기존 구단당 가입비 분배 약 ${(share / 1e6).toFixed(0)}M 달러.`, { tag: 'league', important: true });
    return ex;
  }

  function seasonEnd(world) { proposeRules(world); }
  function rollover(world) {
    tallyVotes(world); cbaCycle(world); stepTrend(world);
    const ex = L(world).expansion;
    if (ex && ex.status === 'announced' && world.season + 1 >= ex.season) runExpansion(world);
  }

  G.League = { CBA_2023, EXPANSION_POOL, announceExpansion, runExpansion, protectedList, exposed, onCooldown, metricOf, ensure, params, stepTrend, anchorTarget, proposeRules, tallyVotes, apply, cbaCycle, seasonEnd, rollover, selfInterest };
})(globalThis.NBAGM = globalThis.NBAGM || {});
