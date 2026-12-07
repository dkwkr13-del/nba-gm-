// CbaRulesEngine — season-versioned salary cap / CBA rules and legality checks.
(function (G) {
  'use strict';
  const { clamp, sum, fmtM } = G.util;

  // Season label = ending year (2026 = 2025-26).
  // 2025-26 figures are the published NBA figures for that season (2023 CBA).
  // Later seasons are SIMULATED projections: cap grows with league revenue, capped at +10%/yr by the CBA smoothing rule.
  const BASE_2026 = {
    season: 2026, status: 'official', source: '2023 NBA-NBPA CBA / NBA 2025-26 salary cap memo', effective: '2025-07-01',
    cap: 154647000, tax: 187895000, apron1: 195945000, apron2: 207824000, floor: 139182000,
    ntmle: 14104000, tpmle: 5685000, rmle: 8781000, bae: 5134000,
    minByYos: [1272870, 2048494, 2296274, 2296274, 2296274, 2296274, 2296274, 2296274, 2296274, 2296274, 3634153],
    twoWay: 636435, taxBracket: 5685000,
  };
  // 2026-27 (the first game season since v0.42): the real cap from the source (Basketball-Reference cap history);
  // tax line, aprons, floor, exceptions and minimums follow from it with the 2023 CBA ratios of 2025-26.
  function base2027() {
    const cap = (G.SEED && G.SEED.cap2027) || 165000000, k = cap / BASE_2026.cap, sc = x => Math.round(x * k / 1000) * 1000;
    return { season: 2027, status: 'official', source: `NBA 2026-27 샐러리캡 $${(cap / 1e6).toFixed(1)}M (Basketball-Reference) · 사치세선·에이프런·예외 조항은 2023 CBA 비율로 환산`, effective: '2026-07-01',
      cap, tax: sc(BASE_2026.tax), apron1: sc(BASE_2026.apron1), apron2: sc(BASE_2026.apron2), floor: sc(BASE_2026.floor), ntmle: sc(BASE_2026.ntmle), tpmle: sc(BASE_2026.tpmle), rmle: sc(BASE_2026.rmle), bae: sc(BASE_2026.bae),
      minByYos: BASE_2026.minByYos.map(x => Math.round(x * k)), twoWay: Math.round(BASE_2026.twoWay * k), taxBracket: sc(BASE_2026.taxBracket), derived: true };
  }
  const TAX_RATES = [1.5, 1.75, 2.5, 3.25];
  const REPEATER_RATES = [2.5, 2.75, 3.5, 4.25];
  // Rookie scale (1st round, year-1 salary as % of cap, approximate 2023 CBA scale shape).
  const ROOKIE_PCT = [0.0835, 0.0747, 0.0671, 0.0605, 0.0548, 0.0498, 0.0454, 0.0415, 0.0381, 0.0350, 0.0331, 0.0314, 0.0298, 0.0283, 0.0269, 0.0256, 0.0244, 0.0234, 0.0225, 0.0216, 0.0208, 0.0200, 0.0193, 0.0187, 0.0181, 0.0176, 0.0172, 0.0168, 0.0165, 0.0162];

  // Later seasons: the cap grows with simulated revenue (limited by the CBA smoothing cap); tax/aprons/exceptions are
  // derived from the cap with the ratios of the CBA in force (League.cba.params — real 2023 ratios until a simulated new deal).
  function makeRules(season, prev, growth, world) {
    if (season === 2026) return { ...BASE_2026 };
    if (season === 2027) return base2027();
    const lg = world && G.League ? G.League.ensure(world) : null;
    const P = lg ? lg.cba.params : null;
    const g = clamp(growth, -0.02, P ? P.smoothing : 0.10);
    const cbaNow = lg && lg.cba;
    const k = (1 + g) * (cbaNow && cbaNow.start === season && P && P.briShift ? P.briShift : 1); // a new BRI split resets the cap once
    const r = { ...prev };
    r.season = season; r.status = 'simulated'; r.effective = `${season - 1}-07-01`;
    r.source = `시뮬레이션 리그 수익 기반 가상 캡 (${lg ? lg.cba.name : '2023 CBA'} 비율, 연 상승 상한 ${Math.round((P ? P.smoothing : 0.10) * 100)}%)`;
    r.cap = Math.round(prev.cap * k / 1000) * 1000;
    if (P) { for (const [key, ratio] of [['tax', P.taxRatio], ['apron1', P.apron1Ratio], ['apron2', P.apron2Ratio], ['floor', P.floorRatio], ['ntmle', P.ntmle], ['tpmle', P.tpmle], ['rmle', P.rmle], ['bae', P.bae]]) r[key] = Math.round(r.cap * ratio / 1000) * 1000; }
    else for (const key of ['tax', 'apron1', 'apron2', 'floor', 'ntmle', 'tpmle', 'rmle', 'bae']) r[key] = Math.round(prev[key] * k / 1000) * 1000;
    for (const key of ['twoWay', 'taxBracket']) r[key] = Math.round(prev[key] * k / 1000) * 1000;
    r.minByYos = prev.minByYos.map(x => Math.round(x * k));
    r.growth = g; r.cbaName = lg ? lg.cba.name : '2023 CBA';
    return r;
  }

  function rules(world, season = world.season) {
    if (season <= 2026) { if (!world.rules[2026]) world.rules[2026] = { ...BASE_2026 }; return world.rules[2026]; }
    if (!world.rules[season]) {
      const prevSeason = season - 1;
      const prev = rules(world, prevSeason);
      const growth = world.economy && world.economy.capGrowth != null ? world.economy.capGrowth : 0.07;
      world.rules[season] = makeRules(season, prev, growth, world);
    }
    return world.rules[season];
  }

  // ---- Contract helpers
  function salaryIn(c, season) {
    if (!c || season < c.start || season > c.end) return 0;
    return c.salaries[season - c.start] || 0;
  }
  function yearsLeft(c, season) { return c ? Math.max(0, c.end - season + 1) : 0; }

  function maxSalary(world, yos, season = world.season) {
    const cap = rules(world, season).cap;
    const pct = G.League ? G.League.params(world).maxPct : [0.25, 0.30, 0.35];
    return Math.round(cap * (yos >= 10 ? pct[2] : yos >= 7 ? pct[1] : pct[0]));
  }
  // Award-based higher max (2023 CBA): Designated Veteran (35%, 7–9 YOS, with his drafting/only team) and
  // Rose Rule rookie extension (30%). Criteria see real pre-game awards (v0.41) plus those earned in this game.
  function awardCriteria(world, p, startSeason) {
    const last = startSeason - 1;
    const a = (p.awards || []).filter(x => x.season >= last - 2 && x.season <= last);
    const allNba = a.filter(x => /All-NBA/.test(x.award));
    const lastAllNba = allNba.some(x => x.season === last);
    const mvp = a.some(x => x.award === 'MVP'), dpoy = a.filter(x => x.award === '올해의 수비수');
    return lastAllNba || allNba.length >= 2 || mvp || dpoy.some(x => x.season === last) || dpoy.length >= 2;
  }
  function maxSalaryFor(world, p, tid, season = world.season, kind = 'any') {
    const yos = p.yos || 0;
    let mx = maxSalary(world, yos, season), tag = yos >= 10 ? '35% (10년차 이상)' : yos >= 7 ? '30% (7~9년차)' : '25% (0~6년차)';
    const cap = rules(world, season).cap;
    // real-data players have no drafting team in the source → treated as homegrown if they never changed teams in-game (assumption)
    const neverMoved = (p.transactions || []).every(x => x.kind !== 'trade' || x.to === tid);
    const homegrown = neverMoved && (p.draft && p.draft.tid ? p.draft.tid === tid : (p.birdTid === tid || p.lastTid === tid));
    if (yos >= 7 && yos <= 9 && homegrown && awardCriteria(world, p, season)) { mx = Math.round(cap * 0.35); tag = '35% 지명 베테랑(슈퍼맥스)'; }
    else if (kind === 'rookie-ext' && awardCriteria(world, p, season)) { mx = Math.max(mx, Math.round(cap * 0.30)); tag = '30% 로즈 룰'; }
    return { max: mx, tag };
  }
  function minSalary(world, yos, season = world.season) {
    const m = rules(world, season).minByYos; return m[clamp(yos, 0, m.length - 1)];
  }
  function rookieScale(world, pick, season = world.season) {
    const cap = rules(world, season).cap; const sc = G.League && world.league ? (G.League.params(world).rookiePctScale || 1) : 1; return Math.round(cap * (ROOKIE_PCT[clamp(pick - 1, 0, 29)]) * sc);
  }

  // Build a per-year salary array honoring raise limits (8% Bird / 5% non-Bird of first-year salary).
  function buildSalaries(first, years, raisePct) {
    const out = [];
    for (let i = 0; i < years; i++) out.push(Math.round(first * (1 + raisePct * i)));
    return out;
  }

  // ---- Team payroll
  function teamPlayers(world, tid) { return world.teamRoster[tid] ? world.teamRoster[tid].map(id => world.players[id]) : []; }
  function payroll(world, tid, season = world.season, opts = {}) {
    let total = 0;
    for (const p of teamPlayers(world, tid)) {
      if (p.contract && p.contract.type === 'twoway') continue; // two-way salaries do not count toward cap
      total += salaryIn(p.contract, season);
    }
    for (const d of world.teams[tid].deadMoney || []) if (d.season === season) total += d.amount;
    if (opts.holds && season > world.season) for (const h of capHolds(world, tid, season)) total += h.amount;
    return total;
  }
  function capHolds(world, tid, season) {
    // Players whose contract ends the season before `season` and on whom the team holds Bird rights.
    const out = [];
    for (const p of teamPlayers(world, tid)) {
      if (p.contract && p.contract.end === season - 1 && p.contract.type !== 'twoway') {
        const prevSal = salaryIn(p.contract, season - 1);
        out.push({ pid: p.id, amount: Math.round(prevSal * (p.contract.type === 'rookie' ? 2.5 : 1.5)) });
      }
    }
    return out;
  }
  function luxuryTax(world, tid, season = world.season) {
    const r = rules(world, season); const pay = payroll(world, tid, season);
    const over = pay - r.tax; if (over <= 0) return 0;
    const repeater = (world.teams[tid].taxHistory || []).filter(s => s >= season - 4 && s < season).length >= 3;
    const rates = repeater ? REPEATER_RATES : TAX_RATES;
    let tax = 0, rem = over, i = 0;
    while (rem > 0) { const chunk = Math.min(rem, r.taxBracket); const rate = i < rates.length ? rates[i] : rates[rates.length - 1] + 0.5 * (i - rates.length + 1); tax += chunk * rate; rem -= chunk; i++; }
    return Math.round(tax);
  }
  // Owner tax fatigue (v0.56, design values): consecutive taxpaying seasons and the tax bill of the last 5 seasons
  // wear down an owner's willingness to pay; a title in the last 2 seasons buys some patience back.
  function taxFatigue(world, tid, season = world.season) {
    const t = world.teams[tid]; if (!t) return 1;
    const hist = t.taxHistory || []; let streak = 0; while (hist.includes(season - 1 - streak)) streak++;
    const cum = (t.finances && t.finances.history || []).filter(h => h.season >= season - 5 && h.season < season).reduce((a, h) => a + (h.tax || 0), 0);
    const champ = (world.history && world.history.champions || []).some(c => c.champion === tid && c.season >= season - 2);
    return clamp(1 - 0.15 * Math.max(0, streak - 1) - 0.3 * Math.max(0, cum / rules(world, season).cap - 0.4) + (champ ? 0.1 : 0), 0.25, 1);
  }
  function ownerTol(world, tid) { const t = world.teams[tid]; return ((t && t.owner) ? t.owner.taxTolerance : 0.5) * taxFatigue(world, tid); }
  function capStatus(world, tid, season = world.season) {
    const r = rules(world, season); const pay = payroll(world, tid, season);
    const t = world.teams[tid];
    let level = 'under-cap';
    if (pay > r.apron2) level = 'apron2'; else if (pay > r.apron1) level = 'apron1'; else if (pay > r.tax) level = 'tax'; else if (pay > r.cap) level = 'over-cap';
    return { payroll: pay, level, room: r.cap - pay, toTax: r.tax - pay, toApron1: r.apron1 - pay, toApron2: r.apron2 - pay, hardCap: t.hardCap && t.hardCap.season === season ? t.hardCap : null, tax: luxuryTax(world, tid, season), rules: r };
  }

  function maxStandard(world, tid) { return ['regular', 'playin', 'playoffs'].includes(world.phase) ? 15 + (tid && G.Contracts ? G.Contracts.hardshipSlots(world, tid) : 0) : 21; }
  // Cap holds for a team's own unsigned free agents during free agency (until renounced).
  function faHolds(world, tid, exceptPid) {
    if (world.phase !== 'freeagency') return 0;
    let tot = 0;
    for (const id of world.freeAgents) {
      const p = world.players[id];
      if (!p || p.id === exceptPid || p.status !== 'fa' || p.lastTid !== tid || p.birdTid !== tid || p.renounced) continue;
      const prev = p.prevSalary || 0; if (!prev) continue;
      tot += Math.min(Math.round(prev * (p.rfa ? 2.5 : 1.5)), maxSalary(world, p.yos || 0));
    }
    return tot;
  }
  function rosterCounts(world, tid) {
    const ps = teamPlayers(world, tid);
    return { standard: ps.filter(p => p.contract.type !== 'twoway').length, twoWay: ps.filter(p => p.contract.type === 'twoway').length };
  }

  // ---- Trade validation (post-trade state is simulated on the asset lists, nothing is mutated)
  // assets: { [tid]: { players:[pid], picks:[pickId] } } — what each team SENDS. receiver(asset) defined by trade.dest.
  function validateTrade(world, trade) {
    const errors = [], warnings = [];
    const season = world.season;
    if (G.FA && G.FA.frozen && G.FA.frozen(world)) errors.push('직장폐쇄 중에는 트레이드가 금지됩니다.');
    const r = rules(world, season);
    const teams = trade.teams;
    if (teams.length < 2) errors.push('거래에는 최소 2개 구단이 필요합니다.');
    if (world.phase === 'regular' && world.day > world.calendar.tradeDeadline) errors.push('트레이드 마감 이후에는 거래할 수 없습니다.');
    if (['playoffs'].includes(world.phase)) errors.push('플레이오프 기간에는 거래할 수 없습니다.');
    const incoming = {}, outgoing = {};
    for (const tid of teams) { incoming[tid] = { players: [], picks: [], sal: 0 }; outgoing[tid] = { players: [], picks: [], sal: 0 }; }
    const seenP = new Set(), seenK = new Set();
    for (const tid of teams) {
      const a = trade.assets[tid] || { players: [], picks: [] };
      for (const pid of a.players) {
        const p = world.players[pid];
        if (!p) { errors.push(`존재하지 않는 선수 ${pid}`); continue; }
        if (seenP.has(pid)) errors.push(`${p.name}이(가) 중복으로 포함되었습니다.`);
        seenP.add(pid);
        if (p.tid !== tid) errors.push(`${p.name}은(는) ${world.teams[tid].abbr} 소속이 아닙니다.`);
        if (p.contract.type === 'twoway') errors.push(`${p.name}: 투웨이 계약 선수는 이 버전에서 트레이드할 수 없습니다.`);
        if (p.injury && p.injury.days > 0) warnings.push(`${p.name}은(는) 부상 중입니다 (${p.injury.days}일).`);
        if (p.signedDay != null && p.signedSeason === season && world.day - p.signedDay < 60 && world.phase === 'regular') errors.push(`${p.name}: 계약 직후 트레이드 제한 기간입니다.`);
        if (p.reservedBy && p.reservedBy !== trade.id) errors.push(`${p.name}은(는) 다른 거래(${p.reservedBy})에 예약되어 있습니다.`);
        const dest = trade.dest[pid];
        // Anti-exploit (game rule): a team that traded a player away may not reacquire him by trade in the same season.
        if (p.lastTradedFrom && p.lastTradedFrom.tid === dest && p.lastTradedFrom.season === season) errors.push(`${p.name}: 같은 시즌에 트레이드로 내보낸 구단(${world.teams[dest].abbr})이 재영입할 수 없습니다 (반복 교환 방지 규칙).`);
        if (!dest || !teams.includes(dest) || dest === tid) errors.push(`${p.name}의 행선지가 올바르지 않습니다.`);
        const sal = salaryIn(p.contract, season);
        const kick = Math.round(kickerAmount(world, p, season) * (1 - ((trade.kickerWaive || {})[pid] || 0))); // waived share does not count
        outgoing[tid].players.push(pid); outgoing[tid].sal += sal;
        if (dest && incoming[dest]) { incoming[dest].players.push(pid); incoming[dest].sal += sal + kick; if (kick) (incoming[dest].kickers = incoming[dest].kickers || []).push({ pid, amount: kick }); }
      }
      // swap rights granted by this team on its own first-round pick (Stepien unaffected: no pick leaves)
      for (const sid of a.swaps || []) {
        const [, ys, g] = sid.split(':'), y = +ys, holder = trade.dest[sid];
        const mine = world.picks[`K${y}-1-${g}`], theirs = world.picks[`K${y}-1-${holder}`];
        if (g !== tid) errors.push(`스왑 권리는 자기 구단 픽에 대해서만 부여할 수 있습니다.`);
        if (y <= season || y > season + 7) errors.push(`${y} 스왑: 다음 시즌~7년 이내 드래프트만 가능합니다.`);
        if (!mine || mine.owner !== tid || mine.used) errors.push(`${y} 스왑: ${world.teams[tid].abbr}가 자기 ${y} 1라운드 픽을 보유하고 있어야 합니다.`);
        if (!theirs || theirs.owner !== holder || theirs.used) errors.push(`${y} 스왑: ${world.teams[holder] ? world.teams[holder].abbr : holder}가 자기 ${y} 1라운드 픽을 보유하고 있어야 합니다.`);
        if (Object.values(world.swaps || {}).some(x => x.status === 'open' && x.year === y && [x.pickA, x.pickB, ...(x.pickBs || [])].some(id => id === `K${y}-1-${g}` || id === `K${y}-1-${holder}`))) errors.push(`${y} 스왑: 이미 스왑이 걸린 픽입니다.`);
        if (trade.assets[tid].picks.includes(`K${y}-1-${g}`)) errors.push(`${y} 스왑: 같은 거래에서 해당 픽을 내보내면서 스왑을 걸 수 없습니다.`);
      }
      for (const kid of a.picks) {
        const k = world.picks[kid];
        if (!k) { errors.push(`존재하지 않는 픽 ${kid}`); continue; }
        if (k.round === 1 && k.year > season && Object.values(world.swaps || {}).some(x => x.status === 'open' && (x.pickA === kid || x.pickB === kid || (x.pickBs || []).includes(kid)))) errors.push(`${pickLabel(world, k)}: 스왑이 걸린 픽은 스왑 정산 전까지 거래할 수 없습니다(게임 규칙 단순화).`);
        if (k.group && world.pickGroups && world.pickGroups[k.group] && world.pickGroups[k.group].status === 'open') errors.push(`${pickLabel(world, k)}: 여러 구단 픽을 순위로 나누는 조건부 지명권이라 정산 전까지 거래할 수 없습니다.`);
        if (seenK.has(kid)) errors.push(`같은 픽이 중복으로 포함되었습니다 (${pickLabel(world, k)}).`);
        seenK.add(kid);
        if (k.owner !== tid) errors.push(`${pickLabel(world, k)}의 소유권이 ${world.teams[tid].abbr}에 없습니다.`);
        if (k.used) errors.push(`${pickLabel(world, k)}은(는) 이미 사용된 픽입니다.`);
        if (k.year > season + 7) errors.push(`${pickLabel(world, k)}: 7년 이후 픽은 거래할 수 없습니다.`);
        if (k.reservedBy && k.reservedBy !== trade.id) errors.push(`${pickLabel(world, k)}은(는) 다른 거래에 예약되어 있습니다.`);
        const dest = trade.dest[kid];
        if (!dest || !teams.includes(dest) || dest === tid) errors.push(`${pickLabel(world, k)}의 행선지가 올바르지 않습니다.`);
        outgoing[tid].picks.push(kid);
        if (dest && incoming[dest]) incoming[dest].picks.push(kid);
      }
    }
    const report = {};
    for (const tid of teams) {
      const t = world.teams[tid];
      const pre = payroll(world, tid, season);
      const post = pre - outgoing[tid].sal + incoming[tid].sal;
      const out = outgoing[tid].sal, inn = incoming[tid].sal;
      let allowedIn = Infinity, rule = '', tpeUse = null;
      if (inn > 0 && post > r.cap) {
        if (post > r.apron1) { allowedIn = out; rule = '1차 에이프런 초과 구단: 받는 연봉 ≤ 보내는 연봉 100%'; }
        else {
          // Salary-matching tiers (2023 CBA, thresholds indexed to cap growth from 2023-24 base 7.5M / 29M)
          const idx = r.cap / 140588000;
          const t1 = 7.5e6 * idx, t2 = 29e6 * idx, add = 250000 * idx;
          if (out <= t1) allowedIn = out * 2 + add;
          else if (out <= t2) allowedIn = out + t1;
          else allowedIn = out * 1.25 + add;
          rule = '연봉 매칭 단계 규정 (≤에이프런1)';
          // A team under the cap may absorb up to its room (+ matching on the remainder)
          if (pre < r.cap) allowedIn = Math.max(allowedIn, (r.cap - pre) + out + add);
        }
        if (inn > allowedIn + 1) {
          // Traded player exception: absorbs incoming salary without matching (not usable above the first apron in this game)
          // TPE usage rules in this game (simplified from the 2023 CBA): no TPE use for a team already above the 2nd apron;
          // an aggregated TPE (created by sending out several players) is usable only if the team stays at or below the tax line.
          const tpe = pre > r.apron2 ? null : tpeList(world, tid).filter(x => x.amount + 250000 >= inn - Math.min(out, allowedIn) - 1 && (!x.aggregated || post <= r.tax)).sort((a, b) => a.amount - b.amount)[0];
          if (tpe && post <= r.apron1) { tpeUse = { id: tpe.id, amount: Math.min(tpe.amount, inn - out) }; rule = `TPE 사용 (${fmtM(tpe.amount)})`; allowedIn = inn; }
          else errors.push(`${t.abbr}: 받는 연봉 ${fmtM(inn)}가 허용치 ${fmtM(allowedIn)}를 초과합니다 (${rule}).`);
        }
      }
      // 2023 CBA: a team that takes back more salary than it sends out (while over the cap) is hard-capped at the first apron
      const hardCapTrigger = inn > out && post > r.cap ? 'apron1' : null;
      if (hardCapTrigger && post > r.apron1) errors.push(`${t.abbr}: 보내는 연봉보다 많이 받으면 1차 에이프런(${fmtM(r.apron1)}) 하드캡이 적용되는데, 거래 후 ${fmtM(post)}입니다.`);
      // Second apron: no salary aggregation (more than one outgoing player for matching), no cash, no 7th-year pick out
      // Players acquired by trade cannot be aggregated with other salaries for two months (2023 CBA).
      if (outgoing[tid].players.length > 1 && inn > 0) for (const pid of outgoing[tid].players) { const p = world.players[pid]; if (p.acquiredSeason === season && world.day - (p.acquiredDay || 0) < 60 && world.phase === 'regular') errors.push(`${p.name}: 트레이드 영입 후 2개월이 지나지 않아 다른 연봉과 합산할 수 없습니다.`); }
      if (post > r.apron2 && outgoing[tid].players.length > 1 && inn > 0) errors.push(`${t.abbr}: 2차 에이프런 초과 상태에서는 연봉 합산(복수 선수 묶기)으로 영입할 수 없습니다.`);
      if (post > r.apron2 && outgoing[tid].picks.some(k => world.picks[k].year === season + 7)) errors.push(`${t.abbr}: 2차 에이프런 초과 구단은 7년 뒤 1라운드 픽을 거래할 수 없습니다.`);
      // Hard cap
      if (t.hardCap && t.hardCap.season === season) {
        const limit = t.hardCap.level === 'apron1' ? r.apron1 : r.apron2;
        if (post > limit) errors.push(`${t.abbr}: 하드캡(${t.hardCap.level === 'apron1' ? '1차' : '2차'} 에이프런, 사유: ${t.hardCap.reason}) 초과 — 거래 후 ${fmtM(post)}.`);
      }
      // Roster limits
      const rc = rosterCounts(world, tid);
      const postStd = rc.standard - outgoing[tid].players.length + incoming[tid].players.length;
      if (postStd > maxStandard(world)) errors.push(`${t.abbr}: 거래 후 정규 로스터 ${postStd}명 (최대 ${maxStandard(world)}명). 먼저 선수를 방출하세요.`);
      if (postStd < 12) warnings.push(`${t.abbr}: 거래 후 정규 로스터 ${postStd}명 — 최소 인원(14명, 2주 유예 13명)을 채워야 합니다.`);
      // Stepien rule on the post-trade pick ownership
      // Stepien can only change when this team's pick holdings change (perf: skip the league-wide pick scan otherwise)
      const st = outgoing[tid].picks.length || incoming[tid].picks.length ? stepienCheck(world, tid, outgoing[tid].picks, incoming[tid].picks) : null;
      if (st) errors.push(`${t.abbr}: ${st}`);
      report[tid] = { pre, post, out, inn, allowedIn: isFinite(allowedIn) ? allowedIn : null, rule, postStd, tpeUse, hardCapTrigger, kickers: incoming[tid].kickers || [], tpeCreate: out > inn && post > r.cap && world.phase !== 'playoffs' ? out - inn : 0, tpeAggregated: outgoing[tid].players.length > 1 };
    }
    return { ok: errors.length === 0, errors, warnings, report };
  }

  // ---- Trade kicker: % bonus on the remaining contract when traded (once per contract in this game), capped by the max salary.
  function kickerAmount(world, p, season) {
    const c = p.contract;
    if (!c || !c.kicker || c.kickerUsed) return 0;
    const cur = salaryIn(c, season); if (!cur) return 0;
    const mx = maxSalary(world, p.yos || 0, season);
    return Math.max(0, Math.min(Math.round(cur * c.kicker), mx - cur));
  }
  function applyKicker(world, p, factor = 1) {
    const c = p.contract; if (!c || !c.kicker || c.kickerUsed) return 0;
    let total = 0;
    for (let y = Math.max(world.season, c.start); y <= c.end; y++) {
      const i = y - c.start; const mx = maxSalary(world, p.yos || 0, y);
      const add = Math.max(0, Math.min(Math.round(c.salaries[i] * c.kicker * factor), mx - c.salaries[i]));
      c.salaries[i] += add; total += add;
    }
    c.kickerUsed = true;
    return total;
  }
  // ---- Traded player exceptions
  function tpeList(world, tid) {
    const t = world.teams[tid];
    return (t.tpes || []).filter(x => x.amount > 0 && (x.expires.season > world.season || (x.expires.season === world.season && x.expires.day >= Math.max(0, world.day))));
  }

  // Stepien rule: a team may not be without a first-round pick in two consecutive future drafts.
  // Per-team count of owned, unused future 1st-round picks by year (+ the last created year), cached per world state.
  // Key: season|phase|day|ledger length|pick count; trades/draft/expansion also clear it explicitly (picksChanged).
  function pickIndex(world) {
    if (G.Value && G.Value.inBatch && G.Value.inBatch()) return G.Value.memo(`pi|${world.season}|${world.phase}`, () => pickIndexRaw(world)); // v0.30: inside a market pass only executed trades move picks
    return pickIndexRaw(world);
  }
  function pickIndexRaw(world) {
    const led = world.ledger || [], key = `${world.season}|${world.phase}|${world.day}|${led.length ? led[led.length - 1].id : ''}|${Object.keys(world.picks).length}`;
    const c = world._pickIdx;
    if (c && c.key === key) return c;
    const own = {}, created = {};
    for (const id in world.picks) {
      const k = world.picks[id]; if (k.round !== 1) continue;
      created[k.original] = Math.max(created[k.original] || 0, k.year);
      if (k.used || k.year <= world.season || !k.owner) continue;
      const m = own[k.owner] || (own[k.owner] = {}); m[k.year] = (m[k.year] || 0) + 1;
    }
    const idx = { key, own, created };
    Object.defineProperty(world, '_pickIdx', { value: idx, writable: true, enumerable: false, configurable: true });
    return idx;
  }
  function picksChanged(world) { if (world._pickIdx) world._pickIdx = null; }
  function stepienCheck(world, tid, outPicks, inPicks) {
    const season = world.season, idx = pickIndex(world);
    const before = idx.own[tid] || {}, has = { ...before };
    for (const id of outPicks) { const k = world.picks[id]; if (k && k.round === 1 && !k.used && k.year > season && k.owner === tid) has[k.year] = (has[k.year] || 0) - 1; }
    for (const id of inPicks) { const k = world.picks[id]; if (k && k.round === 1 && !k.used && k.year > season && k.owner !== tid) has[k.year] = (has[k.year] || 0) + 1; }
    const first = season + 1, last = Math.min(season + 7, Math.max(season, idx.created[tid] || season));
    for (let y = first; y < last; y++) {
      if (!(has[y] > 0) && !(has[y + 1] > 0)) {
        // only flag if the trade changes the situation (avoid blocking teams already in a pre-existing violation from source data)
        if (before[y] > 0 || before[y + 1] > 0) return `Stepien 규정 위반 — ${y}·${y + 1} 연속 1라운드 픽이 없어집니다.`;
      }
    }
    return null;
  }

  function pickLabel(world, k) {
    const orig = world.teams[k.original] ? world.teams[k.original].abbr : k.original;
    return `${k.year} ${k.round}R${k.extra ? '(추가)' : ''} (${orig})${k.protection ? ` Top-${k.protection} 보호` : ''}`;
  }

  // ---- Signing validation (FA / re-sign / exceptions). Returns {ok, errors, exception, hardCap}
  function validateSigning(world, tid, pid, offer) {
    const errors = []; const season = offer.startSeason;
    const r = rules(world, season); const p = world.players[pid]; const t = world.teams[tid];
    const yos = p.yos || 0;
    const first = offer.salaries[0];
    const mx = maxSalaryFor(world, p, tid, season).max, mn = minSalary(world, yos, season);
    if (offer.type !== 'twoway') {
      if (first > mx + 1) errors.push(`첫해 연봉이 최대 연봉(${fmtM(mx)})을 초과합니다.`);
      if (first < mn - 1 && offer.type !== 'rookie') errors.push(`첫해 연봉이 최저 연봉(${fmtM(mn)})보다 낮습니다.`);
    }
    const bird = p.birdTid === tid && (p.birdYears || 0) >= 3;
    const earlyBird = p.birdTid === tid && (p.birdYears || 0) === 2;
    const maxYears = bird ? 5 : 4;
    if (offer.salaries.length > maxYears) errors.push(`계약 기간 최대 ${maxYears}년 (${bird ? 'Bird 권리' : '일반'}).`);
    const raise = bird || earlyBird ? 0.08 : 0.05;
    for (let i = 1; i < offer.salaries.length; i++) if (offer.salaries[i] > Math.round(first * (1 + raise * i)) + 1) errors.push(`연간 인상률 한도(${raise * 100}%) 초과.`);
    const rc = rosterCounts(world, tid);
    if (offer.type === 'twoway') { if (rc.twoWay >= 3) errors.push('투웨이 슬롯(3명)이 가득 찼습니다.'); if (yos > 3) errors.push('투웨이 계약은 NBA 경력 3년 이하만 가능합니다.'); return { ok: errors.length === 0, errors, exception: 'two-way' }; }
    // verbal agreements (FA moratorium) already commit roster spots and money; at signing time (offer.final) they are signed one by one
    const ag = !offer.final && world.phase === 'freeagency' && G.FA && G.FA.agreedFor ? G.FA.agreedFor(world, tid, offer.id, season) : { sal: 0, n: 0 };
    if (rc.standard + ag.n >= maxStandard(world) && !(p.tid === tid)) errors.push(`정규 로스터 ${maxStandard(world)}명이 가득 찼습니다${ag.n ? ` (구두 합의 ${ag.n}명 포함)` : ''}.`);
    // Which mechanism allows the signing?
    const pay = payroll(world, tid, season, { holds: season > world.season }) - (p.tid === tid || p.lastTid === tid ? holdOf(world, tid, pid, season) : 0) + ag.sal;
    const holds = Math.max(0, faHolds(world, tid, pid) - (ag.pids || []).reduce((a, q) => a + holdOf(world, tid, q, season), 0)); // an agreed deal replaces that player's cap hold
    const post = pay + first;
    let exception = null, hardCap = null;
    if (offer.type === 'min' || Math.abs(first - mn) < 2) exception = 'minimum';
    else if (offer.type === 'rookie') exception = 'rookie-scale';
    else if (post + holds <= r.cap) exception = 'cap-room';
    else if ((p.lastTid === tid || p.tid === tid) && (bird || earlyBird)) exception = bird ? 'bird' : 'early-bird';
    else if ((p.lastTid === tid || p.tid === tid) && first <= Math.max(mn * 1.2, (p.prevSalary || 0) * 1.2)) exception = 'non-bird';
    else {
      const used = Object.assign({}, t.exceptionsUsed && t.exceptionsUsed[season] || {});
      if (ag.n) for (const o of Object.values(world.offers)) if (o.status === 'agreed' && o.tid === tid && o.id !== offer.id && (o.exception === 'NT-MLE' || o.exception === 'TP-MLE')) used.mle = (used.mle || 0) + o.salaries[0]; // agreed MLE deals already spend the exception
      if (pay <= r.apron1 && first <= r.ntmle - (used.mle || 0) && post <= r.apron1) { exception = 'NT-MLE'; hardCap = { level: 'apron1', reason: '비납세자 MLE 사용' }; }
      else if (pay <= r.apron2 && first <= r.tpmle - (used.mle || 0) && post <= r.apron2) { exception = 'TP-MLE'; hardCap = { level: 'apron2', reason: '납세자 MLE 사용' }; }
      else if (pay <= r.apron1 && first <= r.bae && !used.bae && post <= r.apron1) { exception = 'BAE'; hardCap = { level: 'apron1', reason: 'BAE 사용' }; }
      // expansion-club exception (game rule, first three seasons): one more NT-MLE-sized slot, hard-capped at the first apron
      else if (t.expansion && season - t.expansion < 3 && post <= r.apron1 && first <= r.ntmle - (used.exp || 0)) { exception = 'EXP'; hardCap = { level: 'apron1', reason: '확장팀 특례 사용' }; }
    }
    if (p.buyout && p.buyout.season === season && p.buyout.from === tid) errors.push('바이아웃한 구단은 같은 시즌에 그 선수와 다시 계약할 수 없습니다.');
    // first apron: no signing of a player waived this season whose pre-waiver salary exceeded the non-taxpayer MLE (buyout market rule)
    if (p.waivedSeason === season && (p.waivedSalary || 0) > r.ntmle && post > r.apron1) errors.push(`1차 에이프런 초과 구단은 이번 시즌 방출된 고액 연봉 선수(방출 전 ${fmtM(p.waivedSalary)} > 비납세자 MLE)와 계약할 수 없습니다.`);
    if (!exception) errors.push(`캡 여유 부족 — 사용 가능한 예외가 없습니다 (계약 후 페이롤 ${fmtM(post)}${holds ? ` + 캡홀드 ${fmtM(holds)}` : ''}, 캡 ${fmtM(r.cap)}).`);
    if (t.hardCap && t.hardCap.season === season) {
      const lim = t.hardCap.level === 'apron1' ? r.apron1 : r.apron2;
      if (post > lim) errors.push(`하드캡(${fmtM(lim)}) 초과.`);
    }
    if (hardCap && post > (hardCap.level === 'apron1' ? r.apron1 : r.apron2)) errors.push('예외 사용 시 하드캡 초과.');
    return { ok: errors.length === 0, errors, exception, hardCap, post };
  }
  // v0.72: a pick that can change hands now — not tied to an open swap (future firsts) or to an unsettled multi-team pick
  // group. AI package builders used to offer such picks and the whole trade then failed validation.
  function pickTradable(world, k, season = world.season) {
    if (k.group && world.pickGroups && world.pickGroups[k.group] && world.pickGroups[k.group].status === 'open') return false;
    if (k.round === 1 && k.year > season && Object.values(world.swaps || {}).some(x => x.status === 'open' && (x.pickA === k.id || x.pickB === k.id || (x.pickBs || []).includes(k.id)))) return false;
    return true;
  }
  function holdOf(world, tid, pid, season) {
    if (season <= world.season) return 0;
    const h = capHolds(world, tid, season).find(x => x.pid === pid); return h ? h.amount : 0;
  }

  G.CBA = { pickTradable, taxFatigue, ownerTol, picksChanged, pickIndex, rules, makeRules, salaryIn, yearsLeft, maxSalary, minSalary, rookieScale, buildSalaries, payroll, capHolds, luxuryTax, capStatus, rosterCounts, maxStandard, faHolds, awardCriteria, maxSalaryFor, kickerAmount, applyKicker, tpeList, validateTrade, validateSigning, stepienCheck, pickLabel, teamPlayers, TAX_RATES, REPEATER_RATES };
})(globalThis.NBAGM = globalThis.NBAGM || {});
