// World creation: real-data mode (from uploaded rosters) or fictional league. Teams, owners, coaches, staff, picks.
(function (G) {
  'use strict';
  const { clamp, nextId, ledger, news } = G.util;
  const P = G.Players;
  const START = G.START_SEASON; // first game season (2027 = 2026-27)

  // Estimated game ratings (OVR scale) for notable players whose value is not reflected by salary
  // (rookie-scale stars, bargains, declines). These are game estimates, not official data.
  const OVR_HINTS = {
    'Nikola Jokic': 98, 'Shai Gilgeous-Alexander': 97, 'Giannis Antetokounmpo': 96, 'Luka Doncic': 96, 'Victor Wembanyama': 94, 'Anthony Edwards': 93,
    'Stephen Curry': 91, 'LeBron James': 88, 'Kevin Durant': 90, 'Donovan Mitchell': 91, 'Jalen Brunson': 91, 'Tyrese Haliburton': 89, 'Cade Cunningham': 91,
    'Devin Booker': 89, 'Anthony Davis': 89, 'Joel Embiid': 87, 'Kawhi Leonard': 88, 'Karl-Anthony Towns': 88, 'Evan Mobley': 88, 'Tyrese Maxey': 89,
    'Jalen Williams': 88, 'Chet Holmgren': 87, 'Paolo Banchero': 87, 'Franz Wagner': 87, 'Trae Young': 86, 'Domantas Sabonis': 85, 'Bam Adebayo': 85,
    'Pascal Siakam': 86, 'Alperen Sengun': 87, 'Amen Thompson': 85, 'Jamal Murray': 87, 'Zion Williamson': 84, 'Ja Morant': 85, 'Jaren Jackson Jr.': 85,
    'Desmond Bane': 84, "De'Aaron Fox": 86, 'Darius Garland': 85, 'Jimmy Butler': 85, 'Scottie Barnes': 86, 'Lauri Markkanen': 85, 'Kristaps Porzingis': 82,
    'Rudy Gobert': 83, 'Jalen Johnson': 86, 'Mikal Bridges': 82, 'OG Anunoby': 83, 'Ivica Zubac': 82, 'James Harden': 86, 'Zach LaVine': 83,
    'DeMar DeRozan': 79, 'Julius Randle': 83, 'Jalen Green': 80, 'Fred VanVleet': 80, 'Cooper Flagg': 82, 'Dylan Harper': 76, 'Stephon Castle': 80,
    'Kon Knueppel': 79, 'VJ Edgecombe': 78, 'Ace Bailey': 73, 'Josh Giddey': 83, 'Coby White': 80, 'LaMelo Ball': 85, 'Brandon Miller': 82,
    'Jarrett Allen': 82, 'Myles Turner': 80, 'Anfernee Simons': 80, 'Jrue Holiday': 79, 'Dyson Daniels': 81, 'Deni Avdija': 84, 'Shaedon Sharpe': 79,
    'Scoot Henderson': 74, 'Keegan Murray': 79, 'Austin Reaves': 85, 'Norman Powell': 82, 'Kyrie Irving': 86, 'Klay Thompson': 74, 'Jabari Smith Jr.': 79,
    'Walker Kessler': 80, 'Tari Eason': 78, 'Ausar Thompson': 80, 'Jalen Duren': 82, 'Paul George': 80, 'Bradley Beal': 76, 'Jaden McDaniels': 80,
    'Naz Reid': 79, 'Draymond Green': 78, 'Andrew Wiggins': 78, "Kel'el Ware": 78, 'Tyler Herro': 84, 'Alex Sarr': 77, 'Bilal Coulibaly': 77,
    'Trey Murphy III': 83, 'Herbert Jones': 80, 'Dejounte Murray': 80, 'Zaccharie Risacher': 76, 'Onyeka Okongwu': 80, 'Brandon Ingram': 83,
    'RJ Barrett': 81, 'Immanuel Quickley': 80, 'Jakob Poeltl': 79, 'Collin Sexton': 78, 'Keyonte George': 79, 'Lonzo Ball': 74, 'Isaiah Hartenstein': 80,
    'Luguentz Dort': 78, 'Cason Wallace': 77, 'Aaron Gordon': 80, 'Christian Braun': 79, 'Mark Williams': 78, 'Miles Bridges': 80, 'Josh Hart': 80,
    'Mitchell Robinson': 77, 'Jarace Walker': 76, 'Andrew Nembhard': 79, 'Aaron Nesmith': 77, 'Bennedict Mathurin': 79, 'Kevin Porter Jr.': 78,
    'Bobby Portis': 76, 'Kyle Kuzma': 75, 'Jalen Suggs': 80, 'Jonathan Kuminga': 79, 'Jimmy Butler III': 85, 'Derrick Jones Jr.': 76, 'Donte DiVincenzo': 77,
    'Cam Johnson': 79, 'Cameron Johnson': 79, 'Michael Porter Jr.': 83, 'Nikola Vucevic': 77, 'Jaylen Brown': 90, 'Jayson Tatum': 96, 'Matas Buzelis': 77,
    'Reed Sheppard': 75, 'Jaime Jaquez Jr.': 77, 'Nickeil Alexander-Walker': 78, 'Kris Dunn': 75, 'Chris Paul': 74, 'Mike Conley': 72, 'Al Horford': 74,
    'Brook Lopez': 74, 'Khris Middleton': 75, 'Jusuf Nurkic': 74, 'Marcus Smart': 75, 'Tobias Harris': 77, 'Gradey Dick': 74, 'Ochai Agbaji': 73,
  };

  // Salary-to-estimated-OVR curve for players with no source ratings and no hint.
  function estimateOvr(pl, cap) {
    if (OVR_HINTS[pl.name] != null) return OVR_HINTS[pl.name];
    const pct = pl.salary / cap;
    const age = pl.age;
    if (pl.contract.type === 'twoway') return 56 + Math.round((24 - Math.min(age, 26)) * 0.5);
    if (pl.contract.type === 'rookie' && pl.draft.round === 1 && pl.draft.pick) {
      const yrsIn = START - pl.draft.year;
      const base = 74 - pl.draft.pick * 0.35;
      return Math.round(clamp(base - 6 + yrsIn * 2.2, 58, 82));
    }
    let o;
    if (pct >= 0.30) o = 87; else if (pct >= 0.24) o = 84 + (pct - 0.24) * 50; else if (pct >= 0.16) o = 79 + (pct - 0.16) * 62; else if (pct >= 0.09) o = 74 + (pct - 0.09) * 71; else if (pct >= 0.04) o = 68 + (pct - 0.04) * 120; else if (pct >= 0.016) o = 64 + (pct - 0.016) * 166; else o = 62;
    // big long contracts given to now-older players tend to be overpays
    if (age >= 32) o -= (age - 31) * 0.8;
    if (age <= 23 && pct < 0.04) o += 1.5;
    return Math.round(clamp(o, 55, 90));
  }

  function makeCoach(world, rng, opts = {}) {
    const id = nextId(world, 'C');
    const c = {
      id, name: P.genName(rng), age: rng.int(38, 66), tid: opts.tid || null,
      quality: clamp(Math.round(rng.normal(60, 12)), 25, 95), // tactical/development quality (hidden-ish; shown as staff evaluation)
      pace: clamp(rng.normal(0.5, 0.18), 0, 1), threeBias: clamp(rng.normal(0.5, 0.18), 0, 1), depth: rng.int(8, 10),
      youthTrust: clamp(rng.normal(0.5, 0.2), 0, 1), scheme: rng.pick(['switch', 'drop', 'aggressive', 'zone-mix']),
      vetTrust: clamp(rng.normal(0.5, 0.2), 0, 1), ego: clamp(rng.normal(50, 18), 5, 95),
      record: { w: 0, l: 0, titles: 0 }, history: [],
    };
    world.coaches[id] = c;
    return c;
  }

  function makeOwner(rng, market) {
    return {
      name: P.genName(rng),
      wealth: clamp(rng.normal(0.5 + (market - 3) * 0.08, 0.2), 0.05, 1),
      taxTolerance: clamp(rng.normal(0.45 + (market - 3) * 0.1, 0.22), 0, 1),
      winDesire: clamp(rng.normal(0.6, 0.2), 0.1, 1),
      patience: clamp(rng.normal(0.5, 0.2), 0.1, 0.95),
      meddling: clamp(rng.normal(0.4, 0.2), 0, 1),
    };
  }

  function makeGM(world, rng, tid) {
    const id = nextId(world, 'GM');
    const g = { id, name: P.genName(rng), tid, philosophy: rng.pick(['analytics', 'old-school', 'player-dev', 'star-hunter', 'value']), risk: clamp(rng.normal(0.5, 0.2), 0, 1), skill: clamp(rng.normal(55, 15), 20, 90), history: [] };
    world.gms[id] = g; return g;
  }

  function newPlayer(world, base) {
    const id = nextId(world, 'P');
    const p = Object.assign({
      id, status: 'active', tid: null, stats: [], injury: null, injuries: [], awards: [], ovrHist: [], morale: 60, transactions: [],
      yos: 0, born: world.season - (base.age || 22),
    }, base);
    p.attrs.ovr = undefined; delete p.attrs.ovr;
    if (!p.tend && p.attrs) p.tend = P.tendFromAttrs(p.attrs, p.pos, world.tendCal);
    world.players[id] = p;
    return p;
  }

  // v0.42: exact year-by-year salaries from the source (Basketball-Reference contract pages), starting this season.
  function contractFrom(world, pl) {
    const c = pl.contract, S0 = world.season;
    let salaries = c.type === 'twoway' ? [G.CBA.rules(world, S0).twoWay] : c.salaries.map(v => v || G.CBA.minSalary(world, pl.yos || 0, S0));
    if (!salaries.length) salaries = [G.CBA.minSalary(world, pl.yos || 0, S0)];
    return { start: S0, end: S0 + salaries.length - 1, salaries, type: c.type, options: (c.options || []).map(o => ({ ...o })), ntc: false, // copies: a world must never mutate the shared source data
      raw: c.raw, estimated: false, guaranteed: true, notGuaranteed: (c.notGuaranteed || []).slice(), partialGtd: Object.fromEntries(Object.entries(c.partialAmounts || {}).map(([y, v]) => [y, { ...v }])), signed: S0 - 1 };
  }
  // v0.44: real conditional pick terms — swap rights (with protection / several granters), "best/worst of" groups, and
  // rollover rules for protected picks. Group picks get a provisional owner; the draft settles them by position.
  function applyPickDeals(world, D) {
    world.swaps = world.swaps || {}; world.pickGroups = world.pickGroups || {};
    for (const d of D.swaps || []) {
      const pickA = `K${d.year}-1-${d.holder}`, pickBs = d.granters.map(g => `K${d.year}-1-${g}`);
      if (d.year < START || !world.picks[pickA] || pickBs.some(id => !world.picks[id])) continue;
      const id = nextId(world, 'SWP');
      world.swaps[id] = { id, year: d.year, holder: d.holder, granter: d.granters[0], granters: d.granters.slice(), pickA, pickB: pickBs[0], pickBs, protection: d.protection || null, status: 'open', source: true, note: d.note, created: { season: START - 1, day: 0 } };
    }
    for (const d of D.groups || []) {
      const ids = d.picks.map(o => `K${d.year}-${d.round}-${o}`);
      if (d.year < START || ids.some(id => !world.picks[id] || world.picks[id].forfeited)) continue;
      const gid = nextId(world, 'PG');
      world.pickGroups[gid] = { id: gid, year: d.year, round: d.round, picks: ids, order: d.order.slice(), protect: { ...d.protect }, note: d.note, status: 'open' };
      const cur = ids.map(id => world.picks[id].owner).sort().join(), want = d.order.slice().sort().join();
      ids.forEach((id, i) => { const k = world.picks[id]; k.group = gid; if (cur !== want) k.owner = d.order[i]; k.protection = null; k.note = `묶음 조건(드래프트 순위로 결정): ${d.note}`; });
    }
    for (const d of D.chains || []) {
      const k = world.picks[`K${d.year}-${d.round}-${d.original}`];
      if (!k || !k.protection) continue;
      k.chain = d.chain.map(p => ({ protection: p })); k.fallback = d.fallback; k.note = `${k.note || ''} · ${d.note}`;
    }
  }
  // seasons in a row with the current team up to the start (real careers), for Bird rights
  function birdYearsFor(pl, tid) {
    const R = G.REAL_CAREERS, c = R && pl.bbr ? (R.byId || (R.byId = Object.fromEntries(Object.values(R.players).map(x => [x.id, x]))))[pl.bbr] : null;
    if (!c) return 1;
    let n = 0; for (let y = START - 1; ; y--) { const row = c.rows.find(r => r[0] === y); if (row && row[1] === tid) n++; else break; }
    return Math.min(3, n + 1);
  }

  // games played / team games over the last three real seasons the player was in the league (traded seasons: TOT or sum)
  function realAvailability(pl) {
    const R = G.REAL_CAREERS, c = R && pl.bbr ? (R.byId || (R.byId = Object.fromEntries(Object.values(R.players).map(x => [x.id, x]))))[pl.bbr] : null;
    if (!c) return null;
    let gp = 0, games = 0, min = 0, n = 0;
    const first = Math.min(...c.rows.map(r => r[0]));
    for (let y = START - 3; y <= START - 1; y++) {
      if (y < first) continue;
      const rows = c.rows.filter(r => r[0] === y), tot = rows.find(r => r[1] === 'TOT');
      const g = tot ? tot[2] : rows.reduce((a, r) => a + r[2], 0), m = tot ? tot[4] : rows.reduce((a, r) => a + r[4], 0);
      gp += Math.min(82, g); min += m; games += 82; n++;
    }
    if (!n || !gp) return null;
    const mpg = min / gp;
    return { gp, games, seasons: n, mpg: Math.round(mpg * 10) / 10, w: (mpg >= 24 ? 1 : mpg >= 15 ? 0.6 : 0.25) * Math.min(1, n / 3) };
  }

  function addPicks(world, tid, fromYear, toYear) {
    for (let y = fromYear; y <= toYear; y++) for (const round of [1, 2]) {
      const id = `K${y}-${round}-${tid}`;
      if (!world.picks[id]) { world.picks[id] = { id, year: y, round, original: tid, owner: tid, protection: null, used: false, note: '' }; if (G.CBA.picksChanged) G.CBA.picksChanged(world); }
    }
  }

  function baseTeam(world, rng, meta) {
    const t = {
      tid: meta.tid || meta.abbr, abbr: meta.abbr, city: meta.city, nick: meta.nick, name: `${meta.city} ${meta.nick}`, conf: meta.conf, division: meta.division,
      market: meta.market, owner: makeOwner(rng, meta.market), coachId: null, gmId: null,
      strategy: 'retool', strategyReason: '시즌 시작 평가 전', deadMoney: [], taxHistory: [], hardCap: null, exceptionsUsed: {},
      staff: { scouting: rng.int(2, 4), medical: rng.int(2, 4), development: rng.int(2, 4) },
      finances: { revenue: 0, expenses: 0, cash: Math.round(rng.range(20e6, 120e6) * (0.6 + meta.market * 0.15)), history: [] },
      fanHype: clamp(rng.normal(0.5, 0.15), 0.1, 0.95), relations: {}, history: [], retiredNumbers: [],
    };
    world.teams[t.tid] = t; world.teamRoster[t.tid] = [];
    const c = makeCoach(world, rng, { tid: t.tid }); t.coachId = c.id;
    const g = makeGM(world, rng, t.tid); t.gmId = g.id;
    return t;
  }

  function emptyWorld(opts) {
    const rng = new G.RNG(opts.seed);
    const world = {
      version: { ...G.VERSION }, seed: opts.seed, rngState: null, mode: opts.mode, created: opts.created || null,
      season: START, day: -1, phase: 'preseason', userTid: opts.userTid,
      settings: { difficulty: opts.difficulty || 'normal', autoSave: true, notify: { injuries: true, offers: true, owner: true, draft: true }, debugTruth: false },
      teams: {}, teamRoster: {}, players: {}, picks: {}, coaches: {}, gms: {}, freeAgents: [], prospects: [],
      schedule: [], games: {}, rules: {}, economy: { capGrowth: 0.07, revenue: 0, revenueHistory: [] },
      calendar: {}, ledger: [], news: [], decisions: [], inbox: [], trades: {}, offers: {}, history: { seasons: [], champions: [], awards: [], drafts: [], transactions: [] },
      counters: {}, gm: { name: opts.gmName || '플레이어 GM', personality: opts.gmPersonality || 'balanced', tid: opts.userTid, hired: START, rating: 50, ownerTrust: 55, jobs: [{ tid: opts.userTid, from: START, to: null }], fired: false, record: { w: 0, l: 0, playoffs: 0, titles: 0 }, trades: 0, signings: 0 },
      dataNotes: [],
    };
    return { world, rng };
  }

  function createRealWorld(opts) {
    const { world, rng } = emptyWorld({ ...opts, mode: 'real' });
    const S = G.SEED;
    const cap = G.CBA.rules(world, START).cap;
    world.dataNotes.push(`실제 데이터 모드: 로스터·연봉(연도별 실제 금액)·옵션·선수 프로필은 ${S.source.site} 자료(${S.source.fetched} 수집)를 사용합니다.`);
    world.dataNotes.push(S.source.caveat);
    world.dataNotes.push('선수 능력치: 실제 기록(2024-25~2026-27)에서 만든 능력치. 기록이 부족한 선수만 연봉·나이·드래프트 순위로 추정합니다. 윙스팬은 공개 자료가 없어 키로 추정합니다.');
    world.dataNotes.push('2026-27 시즌은 개막 전 로스터로 처음부터 진행되는 가상 시즌입니다. 실제 경기 결과·순위를 사용하지 않습니다.');
    for (const st of S.teams) baseTeam(world, rng, st);
    for (const st of S.teams) {
      const t = world.teams[st.abbr];
      if (st.deadCap) t.deadMoney.push({ season: START, amount: st.deadCap, note: st.deadNote });
      t.sourceNotes = st.notes || []; t.payrollNote = st.payrollNote || null;
      for (const pl of st.players) {
        const src = S.ratings[pl.name];
        const body = P.bodyFor(rng, pl.pos);
        if (pl.ht) { body.ht = pl.ht; body.ws = Math.round(pl.ht + 5 + G.hashNormal('ws', pl.name) * 4); body.wsEstimated = true; }
        if (pl.wt) body.wt = pl.wt;
        let attrs, statBasis = null;
        const real = P.realRating(pl.name);
        const target = real ? real.target : src ? src.ovr : estimateOvr(pl, cap);
        if (real) { attrs = real.attrs; statBasis = { ...real.basis, mp: real.mp, g: real.g, seasons: real.seasons, role: real.role }; }
        else if (src) attrs = P.fromSourceRatings(src.ratings, pl.pos, body.ht);
        else attrs = P.genAttrs(rng, pl.pos, target);
        const hidden = P.genHidden(rng, pl.age);
        const ovr = P.ovrOf(attrs);
        hidden.potential = src && !real ? Math.max(src.peak, ovr) : Math.max(ovr, Math.round(ovr + Math.max(0, (25 - pl.age)) * rng.range(0.8, 2.6) + rng.normal(0, 2)));
        const yos = pl.yos != null ? pl.yos : pl.draft.year ? Math.max(0, START - 1 - pl.draft.year) : Math.max(0, pl.age - 22);
        const p = newPlayer(world, {
          name: pl.name, pos: pl.pos, age: pl.age, ...body, country: pl.country || '—', origin: pl.college || pl.country || '—', born: pl.age != null ? START - pl.age : undefined, birthDate: pl.born || null, number: pl.number || null, bbr: pl.bbr || null, attrs, hidden, personality: P.genPersonality(rng),
          contract: contractFrom(world, { ...pl, yos }), yos, draft: { ...pl.draft }, birdTid: t.tid, birdYears: birdYearsFor(pl, t.tid),
          source: real ? 'real-stats' : src ? 'source-ratings' : 'estimated', estOvr: target, statBasis, tend: real ? real.tend : null, role: real ? { ...real.role, season: START } : null,
        });
        p.tid = t.tid; world.teamRoster[t.tid].push(p.id);
        if (pl.acquired) p.acquired = { ...pl.acquired }; // latest real trade to this club (BBR note)
        // v0.43: injuries from the real injury report that began before opening night (BBR, estimated days out)
        if (pl.injury) p.injury = { part: pl.injury.part, days: pl.injury.days, estDays: pl.injury.days, severity: pl.injury.seasonOut || pl.injury.days > 90 ? 'major' : 'moderate', desc: `${pl.injury.label}${pl.injury.seasonOut ? ' · 시즌 아웃' : ''} (실제 부상 보고)`, since: { season: START, day: 0 }, source: true, real: true, report: pl.injury.note };
        // v0.44: injury proneness from real availability — games played over the last three real seasons (BBR), weighted
        // by role (a deep-bench player misses games for coaching reasons too); a season-ending injury now wears that body part
        const av = realAvailability(pl);
        if (av) { p.realAvail = av; const est = clamp(1 + (1 - av.gp / av.games - (av.w >= 1 ? 0.245 : 0.4)) * 2.4, 0.5, 2.0); /* centred on the average miss rate of starters (24.5%) and of bench players (40%, coach DNPs incl.): league injury rate unchanged */ p.hidden.injuryProne = Math.round(((1 - av.w) * p.hidden.injuryProne + av.w * est) * 1000) / 1000; }
        if (pl.injury && (pl.injury.seasonOut || pl.injury.days > 90) && p.hidden.durability[pl.injury.part] != null) p.hidden.durability[pl.injury.part] = clamp(p.hidden.durability[pl.injury.part] - 15, 20, 99);
        // Injuries noted in source notes (e.g. "아킬레스 파열, 시즌 아웃")
        for (const n of (st.notes || [])) if (n.includes(pl.name) && /시즌 아웃|파열|수술|ACL/.test(n)) {
          p.injury = { part: /아킬레스/.test(n) ? 'achilles' : /ACL|무릎/.test(n) ? 'kneeL' : 'foot', days: 160, severity: 'major', desc: n.replace(pl.name, '').replace(/^[\s-–:]+/, '').slice(0, 40) || '시즌 아웃 부상', since: { season: START, day: 0 }, source: true };
        }
      }
    }
    // Future picks (2027+) from the earlier source, then fill missing up to START+7.
    for (const st of S.teams) for (const k of st.picks) {
      const id = `K${k.year}-${k.round}-${k.original}`;
      if (world.picks[id] || k.year < START) continue;
      world.picks[id] = { id, year: k.year, round: k.round, original: k.original, owner: k.forfeited ? null : (world.teams[k.owner] ? k.owner : k.original), protection: k.protection || null, used: !!k.forfeited, forfeited: !!k.forfeited, note: k.note, uncertain: !k.certain };
    }
    for (const tid of Object.keys(world.teams)) addPicks(world, tid, START, START + 7);
    applyPickDeals(world, S.pickDeals || {});
    const unc = Object.values(world.picks).filter(k => k.uncertain).length;
    if (unc) world.dataNotes.push(`픽 ${unc}건은 원문에 행선지가 명확하지 않아 원소유 구단 보유로 처리했습니다(픽 보드에 '불확실' 표시).`);
    finishWorld(world, rng, opts);
    return world;
  }

  const FICT = [
    ['East', 'Atlantic', [['NYH', 'New York', 'Harbormen', 5], ['BOW', 'Boston', 'Wharfcats', 4], ['PHF', 'Philadelphia', 'Founders', 4], ['TOS', 'Toronto', 'Sentinels', 4], ['BKB', 'Brooklyn', 'Bridges', 5]]],
    ['East', 'Central', [['CHW', 'Chicago', 'Wind', 4], ['DTM', 'Detroit', 'Motors', 3], ['CLR', 'Cleveland', 'Rockers', 2], ['MKB', 'Milwaukee', 'Brewers', 2], ['INR', 'Indianapolis', 'Racers', 2]]],
    ['East', 'Southeast', [['MIS', 'Miami', 'Surge', 3], ['ATF', 'Atlanta', 'Firebirds', 3], ['ORS', 'Orlando', 'Spark', 2], ['CHQ', 'Charlotte', 'Queens', 2], ['WSM', 'Washington', 'Monuments', 3]]],
    ['West', 'Northwest', [['DNP', 'Denver', 'Peaks', 3], ['SEA', 'Seattle', 'Orcas', 4], ['POT', 'Portland', 'Timber', 2], ['SLC', 'Salt Lake', 'Pioneers', 1], ['MNF', 'Minneapolis', 'Frost', 2]]],
    ['West', 'Pacific', [['LAS', 'Los Angeles', 'Stars', 5], ['SFB', 'San Francisco', 'Bay', 5], ['SDW', 'San Diego', 'Waves', 3], ['PHR', 'Phoenix', 'Rattlers', 3], ['LVA', 'Las Vegas', 'Aces', 3]]],
    ['West', 'Southwest', [['DAL', 'Dallas', 'Outlaws', 4], ['HOS', 'Houston', 'Orbit', 4], ['AUS', 'Austin', 'Armadillos', 3], ['OKW', 'Oklahoma City', 'Wildcats', 1], ['NOJ', 'New Orleans', 'Jazzmen', 1]]],
  ];

  function createFictionalWorld(opts) {
    const { world, rng } = emptyWorld({ ...opts, mode: 'fictional' });
    world.dataNotes.push('가상 리그 모드: 모든 구단·선수·계약은 시드로부터 생성된 가상 데이터입니다.');
    for (const [conf, div, list] of FICT) for (const [abbr, city, nick, market] of list) baseTeam(world, rng, { abbr, city, nick, market, conf, division: div });
    if (!world.teams[opts.userTid]) world.userTid = world.gm.tid = Object.keys(world.teams)[0];
    world.gm.jobs[0].tid = world.userTid;
    for (const tid of Object.keys(world.teams)) {
      const plan = [84, 79, 76, 74, 72, 70, 68, 67, 66, 64, 63, 61, 60, 58];
      const strength = rng.normal(0, 3);
      const positions = ['PG', 'SG', 'SF', 'PF', 'C', 'PG', 'SG', 'SF', 'PF', 'C', 'SG', 'SF', 'PF', 'C'];
      plan.forEach((o, i) => {
        const target = Math.round(clamp(o + strength + rng.normal(0, 3), 50, 95));
        const age = clamp(Math.round(rng.normal(26.5, 4)), 19, 37);
        const pos = positions[i];
        genFreshPlayer(world, rng, { pos, age, target, tid, yos: Math.max(0, age - 21) });
      });
      for (let i = 0; i < 2; i++) genFreshPlayer(world, rng, { pos: rng.pick(['PG', 'SG', 'SF', 'PF', 'C']), age: rng.int(20, 24), target: rng.int(52, 60), tid, twoWay: true, yos: rng.int(0, 2) });
      addPicks(world, tid, START, START + 7);
    }
    finishWorld(world, rng, opts);
    return world;
  }

  // Generic veteran/young player creation with a market-based contract.
  function genFreshPlayer(world, rng, o) {
    const body = P.bodyFor(rng, o.pos);
    const attrs = P.genAttrs(rng, o.pos, o.target);
    const hidden = P.genHidden(rng, o.age);
    const ovr = P.ovrOf(attrs);
    hidden.potential = Math.max(ovr, Math.round(ovr + Math.max(0, 25 - o.age) * rng.range(0.5, 2.8) + rng.normal(0, 2)));
    const p = newPlayer(world, { name: P.genName(rng), pos: o.pos, age: o.age, ...body, country: rng.pick(P.COUNTRIES), attrs, hidden, personality: P.genPersonality(rng), yos: o.yos || 0, draft: { year: world.season - 1 - (o.yos || 0), round: 0, pick: null, tid: null }, contract: null, source: 'generated' });
    if (o.tid) {
      const yrs = o.twoWay ? 1 : rng.int(1, 4);
      const sal = o.twoWay ? G.CBA.rules(world).twoWay : Math.max(G.CBA.minSalary(world, p.yos), Math.round(G.Value.marketSalary(world, ovr, o.age) * rng.range(0.8, 1.15)));
      p.contract = { start: world.season, end: world.season + yrs - 1, salaries: G.CBA.buildSalaries(sal, yrs, o.twoWay ? 0 : 0.05), type: o.twoWay ? 'twoway' : 'vet', options: [], guaranteed: true, signed: world.season - 1 };
      p.tid = o.tid; p.birdTid = o.tid; p.birdYears = rng.int(1, 3);
      world.teamRoster[o.tid].push(p.id);
    }
    return p;
  }

  function finishWorld(world, rng, opts) {
    if (G.League) G.League.ensure(world);
    // calibrate attribute-derived tendencies to the real-record league means, then re-derive those players
    world.tendCal = P.calibrateTend(Object.values(world.players));
    for (const p of Object.values(world.players)) if (p.tend && p.tend.derived) p.tend = P.tendFromAttrs(p.attrs, p.pos, world.tendCal);
    G.CBA.rules(world, START);
    // Free-agent pool (fictional, labelled) so the market has depth from day one.
    for (let i = 0; i < 40; i++) {
      const age = clamp(Math.round(rng.normal(28, 4)), 21, 37);
      const p = genFreshPlayer(world, rng, { pos: rng.pick(['PG', 'SG', 'SF', 'PF', 'C']), age, target: clamp(Math.round(rng.normal(60, 4)), 50, 70), tid: null, yos: Math.max(1, age - 22) });
      p.status = 'fa'; p.source = p.source + '-fa'; world.freeAgents.push(p.id);
      p.ask = null;
    }
    for (let i = 0; i < 12; i++) makeCoach(world, rng, {}); // unemployed coaching pool
    G.Season.setupCalendar(world);
    G.Draft.generateClass(world, rng, world.season, world.mode === 'real' ? G.SEED.draft2026 || null : null);
    for (const tid of Object.keys(world.teams)) G.AI.assessStrategy(world, tid, true);
    G.Owner.setGoals(world);
    world.rngState = rng.state();
    Object.defineProperty(world, '_rng', { value: rng, writable: true, enumerable: false, configurable: true });
    ledger(world, 'world-created', { mode: world.mode, userTid: world.userTid, seed: world.seed });
    news(world, `${world.teams[world.userTid].name}의 새 GM으로 부임했습니다. (${world.mode === 'real' ? '실제 데이터 모드' : '가상 리그'})`, { teams: [world.userTid], tag: 'gm', important: true });
  }

  G.World = { createRealWorld, createFictionalWorld, genFreshPlayer, newPlayer, makeCoach, makeGM, addPicks, baseTeam, estimateOvr, OVR_HINTS, FICT };
})(globalThis.NBAGM = globalThis.NBAGM || {});
