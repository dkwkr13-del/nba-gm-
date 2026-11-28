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
    return world.league;
  }
  const L = w => ensure(w);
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
    const mk = (key, title, why, effect) => props.push({ id: nextId(world, 'RP'), key, title, why, effect, season: world.season, effective: world.season + 1, status: 'voting', votes: null });
    if (sum.ppg > 117) mk('def-emphasis', '수비 허용 범위 확대(핸드체킹 판정 완화)', `리그 평균 ${sum.ppg.toFixed(1)}점 — 공격 과열`, { off: -0.008 });
    else if (sum.ppg < 107.5) mk('freedom', '공격자 보호 판정 강화', `리그 평균 ${sum.ppg.toFixed(1)}점 — 득점 저하`, { off: +0.008 });
    if (sum.tpaShare > 0.48) mk('three-line', '3점 라인 15cm 후퇴', `3점 시도 비중 ${(sum.tpaShare * 100).toFixed(1)}%`, { threeLine: -0.008, three: -0.02 });
    else if (sum.tpaShare < 0.37) mk('three-in', '3점 라인 원상 복귀', `3점 시도 비중 ${(sum.tpaShare * 100).toFixed(1)}%`, { threeLine: +0.006 });
    const st = sum.standings; const bottom = st.slice(-3).map(r => r.w);
    if (Math.min(...bottom) <= 15 && !lg.lotteryOdds) mk('lottery', '로터리 확률 평준화(하위 5팀 동일 확률)', `최하위권 ${bottom.join('·')}승 — 탱킹 우려`, { lottery: 'flat5' });
    if (world.season % 7 === 0) mk('deadline', '트레이드 마감일 1주 연기', '시장 활성화 요구', { deadline: +7 });
    lg.proposals.push(...props);
    for (const p of props) {
      ledger(world, 'rule-proposal', { id: p.id, title: p.title });
      news(world, `[사무국] 이사회 안건: ${p.title} (${p.why}) — 다음 시즌 발효 여부 투표 예정`, { tag: 'league', important: true });
      if (G.People) G.People.addScene(world, { kind: 'rule-vote', proposal: p.id, title: `이사회 투표: ${p.title}`, lines: [`사무국: "${p.why}. ${p.title} 안건을 표결합니다. 30개 구단 중 2/3(20표) 찬성 시 ${p.effective - 1}-${String(p.effective).slice(2)} 시즌부터 발효됩니다."`, `우리 구단 입장: ${selfInterestNote(world, world.userTid, p)}`], options: [{ key: 'A', label: '찬성', effect: '투표에 반영' }, { key: 'B', label: '반대', effect: '투표에 반영' }] });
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
      p.votes = { yes, no: 30 - yes, ballots };
      p.status = yes >= 20 ? 'passed' : 'failed';
      ledger(world, 'rule-vote', { id: p.id, title: p.title, yes, result: p.status });
      news(world, `[사무국] ${p.title} — ${p.status === 'passed' ? '가결' : '부결'} (찬성 ${yes}/30)${p.status === 'passed' ? `, ${p.effective - 1}-${String(p.effective).slice(2)} 시즌 발효` : ''}`, { tag: 'league', important: true });
      if (p.status === 'passed') apply(world, p);
    }
  }
  function apply(world, p) {
    const lg = L(world), e = p.effect;
    if (e.off) lg.trend.off = clamp(lg.trend.off + e.off, -0.03, 0.03);
    if (e.threeLine) lg.trend.threeLine = clamp(lg.trend.threeLine + e.threeLine, -0.03, 0.02);
    if (e.three) lg.trend.three = clamp(lg.trend.three + e.three, 0.36, 0.50);
    if (e.lottery === 'flat5') lg.lotteryOdds = [140, 140, 140, 140, 140, 90, 75, 60, 45, 30, 20, 15, 10, 5].map(x => x * 1000 / 1050).map(Math.round);
    if (e.deadline) lg.deadlineDay = clamp((lg.deadlineDay || 106) + e.deadline, 95, 125);
    lg.rulesLog.push({ season: p.effective, title: p.title, effect: e, votes: p.votes.yes });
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
    const term = rng.int(6, 7);
    const deal = { name: `${season + 1} CBA (가상)`, start: season + 1, end: season + term, optOut: season + term - 1, status: 'simulated', params: p, negotiated: season, hardNegotiation: lockoutRisk };
    lg.cbaHistory.push({ ...c, replaced: season });
    lg.cba = deal;
    ledger(world, 'cba-new', { name: deal.name, start: deal.start, end: deal.end, params: p });
    news(world, `[노사] 신규 단체협약 타결${lockoutRisk ? '(진통 끝에 개막 직전)' : ''} — ${deal.start - 1}-${String(deal.start).slice(2)}부터 ${deal.end - 1}-${String(deal.end).slice(2)}까지 · 사치세선 캡의 ${(p.taxRatio * 100).toFixed(0)}% · 1/2차 에이프런 ${(p.apron1Ratio * 100).toFixed(0)}/${(p.apron2Ratio * 100).toFixed(0)}% · 캡 상승 상한 ${(p.smoothing * 100).toFixed(0)}%`, { tag: 'league', important: true });
    // rules for seasons from the new deal onward are re-derived
    for (const s of Object.keys(world.rules).map(Number)) if (s >= deal.start) delete world.rules[s];
    return deal;
  }

  function seasonEnd(world) { proposeRules(world); }
  function rollover(world) { tallyVotes(world); cbaCycle(world); stepTrend(world); }

  G.League = { CBA_2023, ensure, params, stepTrend, anchorTarget, proposeRules, tallyVotes, apply, cbaCycle, seasonEnd, rollover, selfInterest };
})(globalThis.NBAGM = globalThis.NBAGM || {});
