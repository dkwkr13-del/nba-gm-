// League office: interactive CBA negotiation (v0.27).
// In the last season of a deal (or the opt-out season, if either side opts out) owners and the players' union bargain
// over five issues in rounds during the regular season. Each side concedes under pressure (owners: clubs losing money;
// union: lost paychecks as the deadline nears). A tentative deal goes to an owners' ratification vote (2/3). No deal by
// season's end means a lockout; its length follows the remaining gap. Our owner asks the GM where the club should stand,
// and the GM's answer is our club's vote. Modelled on how real NBA talks run (1998-99, 2011 lockouts; 2017, 2023 deals).
(function (G) {
  'use strict';
  const { clamp, ledger, news } = G.util;
  const START_DAY = 45, ROUND_EVERY = 16;
  // issue: label, param, scale (one "unit" of disagreement), which way owners pull (−1 = lower), bounds
  const ISSUES = {
    taxRatio: { label: '사치세선 (캡 대비)', scale: 0.02, owners: -1, lo: 1.14, hi: 1.30, fmt: v => `${(v * 100).toFixed(1)}%` },
    apron2Ratio: { label: '2차 에이프런 (캡 대비)', scale: 0.02, owners: -1, lo: 1.25, hi: 1.45, fmt: v => `${(v * 100).toFixed(1)}%` },
    smoothing: { label: '연간 캡 상승 상한', scale: 0.01, owners: -1, lo: 0.06, hi: 0.13, fmt: v => `${(v * 100).toFixed(1)}%` },
    maxTop: { label: '최고 연봉 (10년차+ 캡 대비)', scale: 0.01, owners: -1, lo: 0.33, hi: 0.37, fmt: v => `${(v * 100).toFixed(1)}%` },
    briShare: { label: 'BRI 선수 몫 (리그 수익 대비)', scale: 0.006, owners: -1, lo: 0.47, hi: 0.53, fmt: v => `${(v * 100).toFixed(1)}%` },
    rookieScale: { label: '신인 계약 규모 (현행 대비)', scale: 0.06, owners: -1, lo: 0.85, hi: 1.2, fmt: v => `×${v.toFixed(2)}` },
    draftAge: { label: '드래프트 최소 나이', scale: 1.4, owners: 1, lo: 18, hi: 20, fmt: v => `${Math.round(v)}세`, step: 1 },
    floorRatio: { label: '샐러리 플로어 (캡 대비)', scale: 0.015, owners: -1, lo: 0.85, hi: 0.95, fmt: v => `${(v * 100).toFixed(1)}%` },
  };
  const STANCE = { A: { key: 'hawk', label: '강경 — 재정 건전성 우선', h: 1 }, B: { key: 'balanced', label: '균형 — 조기 타결 우선', h: 0.5 }, C: { key: 'dove', label: '유연 — 선수 친화·전력 투자 여지', h: 0 } };

  const lg = w => G.League.ensure(w);
  const lbl = s => `${s - 1}-${String(s).slice(2)}`;
  function current(world) { const P = lg(world).cba.params; return { taxRatio: P.taxRatio, apron2Ratio: P.apron2Ratio, smoothing: P.smoothing, maxTop: P.maxPct[2], briShare: P.briShare || 0.505, rookieScale: P.rookiePctScale || 1, draftAge: P.draftAge || 19, floorRatio: P.floorRatio }; }
  const GAPN = () => Object.keys(ISSUES).length / 5; // thresholds were calibrated on 5 issues
  // Each owner's hawkishness (0 dove … 1 hawk): tax tolerance, cash, market size. The user's club follows the GM's advice.
  function ownerHawk(world, tid) {
    const t = world.teams[tid], o = t.owner || { taxTolerance: 0.5 };
    const T = lg(world).talks;
    if (tid === world.userTid && T && T.userStance) return STANCE[T.userStance].h;
    return clamp(0.85 - o.taxTolerance * 0.7 + (t.cash != null && t.cash < 0 ? 0.15 : 0) + (3 - (t.market || 3)) * 0.05, 0, 1);
  }
  function ownersBloc(world) {
    const tids = Object.keys(world.teams);
    const h = tids.reduce((a, t) => a + ownerHawk(world, t), 0) / tids.length;
    const losers = tids.filter(t => { const f = world.teams[t].finances; const last = f && f.history && f.history.slice(-1)[0]; return last && last.profit < 0; }).length;
    const taxTeams = tids.filter(t => G.CBA.luxuryTax(world, t) > 0).length;
    return { h, losers, taxTeams, n: tids.length };
  }
  function open(world) {
    const L = lg(world), c = L.cba, season = world.season;
    const cur = current(world), bloc = ownersBloc(world);
    const growth = (world.economy && world.economy.capGrowth) || 0.05;
    const push = 0.6 + bloc.h * 0.8 + bloc.losers / bloc.n + Math.max(0, bloc.taxTeams - 7) / 10; // owners' appetite (in issue units)
    const upush = 0.8 + growth * 6; // union's appetite
    const issues = {};
    for (const [k, d] of Object.entries(ISSUES)) {
      const jitter = G.hashNormal('cbatalk', k, season) * 0.25;
      const ow = clamp(cur[k] + d.owners * d.scale * (d.step ? 0.72 : push + jitter), d.lo, d.hi);
      const un = clamp(cur[k] - d.owners * d.scale * (d.step ? 0.72 : upush - jitter * 0.5), d.lo, d.hi);
      issues[k] = { cur: cur[k], owners: ow, union: un };
    }
    const T = L.talks = { season, cba: c.name, status: 'open', started: world.day, round: 0, nextDay: world.day + ROUND_EVERY, issues, log: [], userStance: null, ratify: null, pressure: { owners: 0.12, union: 0.12 }, resolve: { owners: +(0.7 + G.hash01('resolve-o', season) * 0.9 + bloc.h * 0.3).toFixed(2), union: +(0.7 + G.hash01('resolve-u', season) * 0.9).toFixed(2) } };
    T.log.push({ day: world.day, round: 0, text: `협상 개시 — 구단 측 강경도 ${(bloc.h * 100).toFixed(0)}, 적자 구단 ${bloc.losers}곳, 사치세 납부 ${bloc.taxTeams}곳`, gap: +gap(T).toFixed(2) });
    ledger(world, 'cba-talks-open', { season, gap: gap(T) });
    news(world, `[노사] ${c.name} 갱신 협상 개시 — 쟁점: ${Object.values(ISSUES).map(d => d.label.split(' ')[0]).join('·')}`, { tag: 'league', important: true });
    if (G.Mail) {
      const t = world.teams[world.userTid];
      G.Mail.send(world, { cat: 'owner', from: { name: t.owner ? t.owner.name : '구단주', role: '구단주', tid: world.userTid }, subject: '노사 협상 — 구단주 회의에서 우리 입장을 정하겠소', replyKind: 'cba-stance', expires: { season, day: world.day + 10 }, defaultKey: 'B',
        body: [`단체협약 협상이 시작됐소. 구단주 측 초안은 사치세선 ${ISSUES.taxRatio.fmt(issues.taxRatio.owners)}, 캡 상승 상한 ${ISSUES.smoothing.fmt(issues.smoothing.owners)}이고, 선수협은 사치세선 ${ISSUES.taxRatio.fmt(issues.taxRatio.union)}를 요구하고 있소.`, '구단주 회의에서 우리 구단은 어떤 입장을 취해야 하겠소? GM의 의견이 우리 표가 되고, 회의에도 전달될 것이오.'],
        replies: Object.entries(STANCE).map(([key, s]) => ({ key, label: s.label, effect: key === 'A' ? '구단 측 요구 강화, 직장폐쇄 위험 ↑' : key === 'B' ? '타결 속도 ↑' : '선수 친화 조정, 우리 지출 여지 ↑' })) });
    }
    return T;
  }
  function gap(T) { let g = 0; for (const [k, d] of Object.entries(ISSUES)) g += Math.abs(T.issues[k].owners - T.issues[k].union) / d.scale; return g; }
  function midpoint(T, lean = 0.5) { const o = {}; for (const k of Object.keys(ISSUES)) { const i = T.issues[k]; o[k] = i.owners * lean + i.union * (1 - lean); } return o; }
  function stanceReply(world, key) {
    const T = lg(world).talks; if (!T) return '';
    T.userStance = key;
    const t = world.teams[world.userTid], tol = t.owner ? t.owner.taxTolerance : 0.5;
    const ownerLean = tol < 0.4 ? 'A' : tol > 0.6 ? 'C' : 'B';
    const d = key === ownerLean ? 2 : (key === 'B' || ownerLean === 'B') ? 0 : -1;
    world.gm.ownerTrust = clamp((world.gm.ownerTrust || 50) + d, 0, 100);
    // the GM's argument carries a little weight in the owners' room (reputation-weighted)
    const rep = G.Owner && G.Owner.reputation ? G.Owner.reputation(world).value : 50;
    const nudge = (STANCE[key].h - 0.5) * (0.15 + rep / 400);
    for (const [k, dd] of Object.entries(ISSUES)) { const i = T.issues[k]; i.owners = clamp(i.owners + dd.owners * dd.scale * nudge, dd.lo, dd.hi); }
    if (key === 'B') T.pressure.owners += 0.05;
    T.log.push({ day: world.day, round: T.round, text: `우리 구단 입장: ${STANCE[key].label}`, gap: +gap(T).toFixed(2), user: true });
    ledger(world, 'cba-stance', { key });
    return `구단주: "${d > 0 ? '내 생각과 같소. 회의에서 그렇게 밀겠소.' : d < 0 ? '내 생각과는 다르지만, GM 의견을 존중하겠소.' : '알겠소. 그 선에서 움직이겠소.'}" (신뢰 ${d >= 0 ? '+' : ''}${d})`;
  }
  function round(world) {
    const T = lg(world).talks, rng = G.rngOf(world);
    T.round++;
    const regDays = (world.calendar && world.calendar.regDays) || 172;
    const late = clamp((world.day - START_DAY) / (regDays - START_DAY), 0, 1);
    const bloc = ownersBloc(world);
    T.pressure.owners = clamp(T.pressure.owners + 0.03 + bloc.losers / bloc.n * 0.1 + late * 0.04, 0, 0.7);
    T.pressure.union = clamp(T.pressure.union + 0.035 + late * 0.06, 0, 0.75);
    const before = gap(T);
    for (const [k, d] of Object.entries(ISSUES)) {
      const i = T.issues[k], diff = i.union - i.owners;
      // each side's resolve (hard-liners in the room, war chest) slows its concessions
      const R = T.resolve || { owners: 1, union: 1 };
      const co = clamp(T.pressure.owners * (0.3 + rng.range(0, 0.45)) / R.owners, 0, 0.4), cu = clamp(T.pressure.union * (0.3 + rng.range(0, 0.45)) / R.union, 0, 0.4);
      i.owners = clamp(i.owners + diff * co, d.lo, d.hi); i.union = clamp(i.union - diff * cu, d.lo, d.hi);
    }
    const g = gap(T), key = Object.entries(ISSUES).map(([k, d]) => ({ k, g: Math.abs(T.issues[k].owners - T.issues[k].union) / d.scale })).sort((a, b) => b.g - a.g)[0];
    const kd = ISSUES[key.k], ki = T.issues[key.k];
    T.log.push({ day: world.day, round: T.round, text: `${T.round}차 협상 — 최대 쟁점 ${kd.label}: 구단 ${kd.fmt(ki.owners)} vs 선수 ${kd.fmt(ki.union)}`, gap: +g.toFixed(2) });
    news(world, `[노사] ${T.round}차 협상 — 격차 ${before.toFixed(1)} → ${g.toFixed(1)}, 최대 쟁점 ${kd.label} (구단 ${kd.fmt(ki.owners)} / 선수 ${kd.fmt(ki.union)})`, { tag: 'league' });
    if (g < 1.6 * GAPN()) tentative(world);
    return g;
  }
  function tentative(world) {
    const T = lg(world).talks;
    T.status = 'tentative';
    T.deal = midpoint(T, 0.5 + (T.pressure.union - T.pressure.owners) * 0.3);
    // hard-line owners vote no unless the deal tightens spending enough
    const tight = (T.issues.taxRatio.cur - T.deal.taxRatio) / ISSUES.taxRatio.scale + (T.issues.smoothing.cur - T.deal.smoothing) / ISSUES.smoothing.scale * 0.5;
    const yes = Object.keys(world.teams).filter(t => t !== world.userTid && ownerHawk(world, t) < 0.77 + tight * 0.05 + G.hashNormal('ratify', t, world.season, T.round) * 0.12).length;
    T.ratify = { aiYes: yes, n: Object.keys(world.teams).length, user: null, day: world.day + 6 };
    T.log.push({ day: world.day, round: T.round, text: `잠정 합의 — 사치세선 ${ISSUES.taxRatio.fmt(T.deal.taxRatio)}, 2차 에이프런 ${ISSUES.apron2Ratio.fmt(T.deal.apron2Ratio)}, 캡 상승 상한 ${ISSUES.smoothing.fmt(T.deal.smoothing)} · 구단주 비준 투표 예정`, gap: +gap(T).toFixed(2) });
    news(world, `[노사] 잠정 합의 도출 — 구단주 비준 투표(3분의 2) 예정`, { tag: 'league', important: true });
    if (G.Mail) {
      const t = world.teams[world.userTid];
      G.Mail.send(world, { cat: 'owner', from: { name: t.owner ? t.owner.name : '구단주', role: '구단주', tid: world.userTid }, subject: '잠정 합의안 비준 — 찬성하겠소, 반대하겠소?', replyKind: 'cba-ratify', expires: { season: world.season, day: world.day + 5 }, defaultKey: 'A',
        body: [`잠정 합의안: 사치세선 ${ISSUES.taxRatio.fmt(T.deal.taxRatio)} (현행 ${ISSUES.taxRatio.fmt(T.issues.taxRatio.cur)}), 2차 에이프런 ${ISSUES.apron2Ratio.fmt(T.deal.apron2Ratio)}, 캡 상승 상한 ${ISSUES.smoothing.fmt(T.deal.smoothing)}, 최고 연봉 ${ISSUES.maxTop.fmt(T.deal.maxTop)}, BRI 선수 몫 ${ISSUES.briShare.fmt(T.deal.briShare)}, 신인 계약 ${ISSUES.rookieScale.fmt(T.deal.rookieScale)}, 드래프트 최소 나이 ${ISSUES.draftAge.fmt(T.deal.draftAge)}, 플로어 ${ISSUES.floorRatio.fmt(T.deal.floorRatio)}.`, '비준에는 3분의 2 찬성이 필요하오. 우리 표를 어떻게 던질까?'],
        replies: [{ key: 'A', label: '찬성 — 시즌을 지키자', effect: '비준 가능성 ↑' }, { key: 'B', label: '반대 — 더 받아낼 수 있다', effect: '부결 시 협상 재개, 직장폐쇄 위험 ↑' }] });
    }
  }
  function ratifyReply(world, key) {
    const T = lg(world).talks; if (!T || !T.ratify) return '';
    T.ratify.user = key === 'A';
    const t = world.teams[world.userTid], tol = t.owner ? t.owner.taxTolerance : 0.5;
    const dealHawk = (T.issues.taxRatio.cur - T.deal.taxRatio) / ISSUES.taxRatio.scale; // >0: tighter than now
    const ownerLikes = tol < 0.5 ? dealHawk > -0.3 : dealHawk < 0.6;
    const d = (key === 'A') === ownerLikes ? 1 : -1;
    world.gm.ownerTrust = clamp((world.gm.ownerTrust || 50) + d, 0, 100);
    ledger(world, 'cba-ratify-vote', { key });
    return `구단주: "${d > 0 ? '같은 생각이오.' : '내키지는 않지만 그렇게 하겠소.'}" (신뢰 ${d > 0 ? '+1' : '−1'})`;
  }
  function vote(world) {
    const T = lg(world).talks, R = T.ratify;
    const yes = R.aiYes + (R.user === false ? 0 : 1); // no reply → our owner follows the league office
    const need = Math.ceil(R.n * 2 / 3);
    R.yes = yes; R.need = need;
    if (yes >= need) {
      T.status = 'agreed';
      T.log.push({ day: world.day, round: T.round, text: `비준 통과 (${yes}/${R.n}) — ${lbl(world.season + 1)} 시즌부터 발효`, gap: 0 });
      ledger(world, 'cba-ratified', { yes, n: R.n });
      news(world, `[노사] 신규 단체협약 비준 (${yes}/${R.n}) — 직장폐쇄 없이 타결`, { tag: 'league', important: true });
    } else {
      T.status = 'open';
      for (const [k, d] of Object.entries(ISSUES)) { const i = T.issues[k]; i.owners = clamp(i.owners + d.owners * d.scale * 0.6, d.lo, d.hi); }
      T.pressure.owners = Math.max(0.1, T.pressure.owners - 0.1);
      T.log.push({ day: world.day, round: T.round, text: `비준 부결 (${yes}/${R.n}, 필요 ${need}) — 강경파 반발로 재협상`, gap: +gap(T).toFixed(2) });
      ledger(world, 'cba-rejected', { yes, n: R.n });
      news(world, `[노사] 잠정 합의안 비준 부결 (${yes}/${R.n}) — 협상 재개, 직장폐쇄 우려 커져`, { tag: 'league', important: true });
      T.ratify = null; T.deal = null; T.nextDay = world.day + ROUND_EVERY;
    }
  }
  function daily(world) {
    if (world.phase !== 'regular') return;
    const L = lg(world), c = L.cba, season = world.season;
    if (season !== c.optOut && season !== c.end) return;
    const T = L.talks && L.talks.season === season ? L.talks : null;
    if (!T) {
      if (world.day !== START_DAY) return;
      if (season === c.optOut && season !== c.end) {
        const revG = (world.economy && world.economy.capGrowth) || 0.05;
        const optOut = G.hash01('cba-optout', season) < (revG > 0.07 ? 0.55 : 0.3);
        ledger(world, 'cba-optout', { season, optOut });
        if (!optOut) { L.talks = { season, status: 'none' }; news(world, `[노사] ${c.name} 상호 옵트아웃 미행사 — ${lbl(c.end)} 시즌까지 유지`, { tag: 'league' }); return; }
        news(world, `[노사] ${c.name} 옵트아웃 행사 — 신규 단체협약 협상 시작`, { tag: 'league', important: true });
      }
      open(world); return;
    }
    if (T.status === 'tentative' && T.ratify && world.day >= T.ratify.day) { vote(world); return; }
    if (T.status === 'open' && world.day >= T.nextDay) { round(world); T.nextDay = world.day + ROUND_EVERY; }
  }
  // Called by League.cbaCycle at rollover. Returns { params, lockout } or null (no talks this season).
  function settle(world) {
    const L = lg(world), season = world.season, T = L.talks;
    if (!T || T.season !== season) return null;
    if (T.status === 'none') return { none: true };
    let lockout = null;
    if (T.status !== 'agreed') {
      const g = gap(T);
      const games = g > 5 * GAPN() ? 50 : g > 3 * GAPN() ? 66 : g > 2.2 * GAPN() ? 72 : 82; // a small gap is settled in the summer: off-season lockout, no games lost (1995/1996 style)
      lockout = { season: season + 1, games, startDate: `${season}-12-25`, gap: +g.toFixed(2) };
      T.deal = midpoint(T, 0.5);
      T.status = 'impasse';
      T.log.push({ day: world.day, round: T.round, text: `시즌 종료까지 미타결(격차 ${g.toFixed(1)}) — 직장폐쇄, ${games}경기 단축 시즌으로 타결`, gap: +g.toFixed(2) });
    }
    const p = JSON.parse(JSON.stringify(L.cba.params)), d = T.deal;
    const dTax = d.taxRatio - p.taxRatio;
    p.taxRatio = clamp(d.taxRatio, 1.14, 1.30);
    p.apron1Ratio = clamp(Math.max(p.taxRatio + 0.04, p.apron1Ratio + dTax), 1.19, 1.36);
    p.apron2Ratio = clamp(Math.max(p.apron1Ratio + 0.05, d.apron2Ratio), 1.25, 1.45);
    p.smoothing = clamp(d.smoothing, 0.06, 0.13);
    p.maxPct = [+(d.maxTop - 0.10).toFixed(3), +(d.maxTop - 0.05).toFixed(3), +d.maxTop.toFixed(3)];
    p.floorRatio = clamp(d.floorRatio, 0.85, 0.95);
    // v0.28 issues: BRI split resets the cap once when the deal starts; rookie scale multiplies the 1st-round scale; draft age
    const oldBri = p.briShare || 0.505; p.briShare = +clamp(d.briShare, 0.47, 0.53).toFixed(4); p.briShift = +(p.briShare / oldBri).toFixed(4);
    p.rookiePctScale = +clamp(d.rookieScale, 0.85, 1.2).toFixed(3);
    p.draftAge = clamp(Math.round(d.draftAge), 18, 20);
    T.final = { params: p, lockout: !!lockout };
    return { params: p, lockout, rounds: T.round, hard: T.round >= 5 || !!lockout };
  }

  G.CBATalks = { ISSUES, STANCE, START_DAY, ROUND_EVERY, current, ownerHawk, ownersBloc, open, gap, midpoint, round, tentative, vote, stanceReply, ratifyReply, daily, settle };
})(globalThis.NBAGM = globalThis.NBAGM || {});
