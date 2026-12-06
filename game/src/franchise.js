// Franchise layer: interactive special drafts (expansion / dispersal), arena & lease model with city negotiations,
// relocation branding and the narrative beats around a move (opening night, first-season attendance, old-city exhibition,
// "derby" against a returning city). Arena names are real for real-data teams; leases, conditions and city talks are simulated.
(function (G) {
  'use strict';
  const { clamp, ledger, news, nextId } = G.util;
  const lbl = s => `${s - 1}-${String(s).slice(2)}`;

  // ------------------------------------------------------------ special drafts
  const KIND_KO = { expansion: '확장 드래프트', dispersal: '분산 드래프트', fantasy: '판타지 드래프트' };
  function createDraft(world, d) {
    world.specialDraft = { id: nextId(world, 'SD'), done: false, cursor: 0, picks: [], taken: [], ...d };
    ledger(world, 'special-draft', { draftKind: d.kind, turns: d.order.length });
    return world.specialDraft;
  }
  function candidates(world, sd) {
    if (sd.kind === 'expansion') {
      const out = [];
      for (const src of sd.sources) { if (sd.taken.includes(src) || !world.teams[src]) continue; for (const p of G.League.exposed(world, src)) out.push({ p, src }); }
      return out;
    }
    return sd.pool.map(id => world.players[id]).filter(p => p && p.status === sd.kind).map(p => ({ p, src: sd.from }));
  }
  function aiChoice(world, sd, tid) {
    const rng = G.rngOf(world);
    if (sd.kind === 'dispersal' && world.teamRoster[tid].length >= 17) return null;
    if (sd.kind === 'fantasy' && world.teamRoster[tid].filter(id => world.players[id].contract.type !== 'twoway').length >= 15) return null;
    const cap = G.CBA.rules(world, sd.salarySeason).cap * 0.92, pay = G.CBA.payroll(world, tid, sd.salarySeason);
    const late = sd.kind === 'expansion' && sd.picks.filter(x => x.tid === tid).length >= 6;
    let best = null, bv = -Infinity;
    for (const x of candidates(world, sd)) {
      const sal = G.CBA.salaryIn(x.p.contract, sd.salarySeason);
      if (late && pay + sal > cap) continue;
      if (sd.kind === 'fantasy' && pay + sal > G.CBA.rules(world, sd.salarySeason).apron2) continue; // same guard as the user's picks
      const v = G.Value.playerValue(world, tid, x.p) - (sal / 1e6) * 0.004 + rng.normal(0, 0.01);
      if (v > bv) { bv = v; best = x; }
    }
    if (sd.kind === 'dispersal' && (!best || bv <= 0.02)) return null;
    return best;
  }
  function applyPick(world, sd, tid, x) {
    const p = x.p, from = x.src;
    if (world.teamRoster[from]) world.teamRoster[from] = world.teamRoster[from].filter(id => id !== p.id);
    world.teamRoster[tid].push(p.id);
    p.tid = tid; p.birdTid = tid; p.status = 'active'; p.devFocus = null; p.mentor = null; if (p.tradeRequest) p.tradeRequest = null;
    p.transactions.push({ season: world.season, day: world.day, kind: sd.kind + '-draft', from, to: tid });
    if (sd.kind === 'expansion') sd.taken.push(from);
    sd.picks.push({ round: Math.floor(sd.cursor / sd.drafters.length) + 1, tid, pid: p.id, name: p.name, from });
    ledger(world, sd.kind + '-pick', { tid, pid: p.id, from });
    if (from === world.userTid && tid !== world.userTid) news(world, `[${KIND_KO[sd.kind]}] ${world.teams[tid].name}이(가) 우리 구단의 ${p.name}을(를) 지명했습니다. 동료들: "${p.name}은(는) 새 팀에서 리더가 될 것"`, { teams: [from, tid], tag: 'league', important: true });
    if (tid === world.userTid) world.decisions.push({ season: world.season, day: world.day, kind: 'draft', text: `${KIND_KO[sd.kind]} 지명: ${p.name}${world.teams[from] ? ` (${world.teams[from].abbr})` : ''}` });
  }
  // Run AI turns until the user is on the clock (returns {userTurn}) or the draft ends ({done}).
  function step(world, opts = {}) {
    const sd = world.specialDraft; if (!sd || sd.done) return { done: true };
    while (sd.cursor < sd.order.length) {
      const tid = sd.order[sd.cursor];
      if (!world.teams[tid]) { sd.cursor++; continue; }
      if (tid === world.userTid && !world.settings.autoDraftUser && !opts.auto) return { userTurn: true, tid, kind: sd.kind };
      const x = aiChoice(world, sd, tid);
      if (x) applyPick(world, sd, tid, x); else sd.picks.push({ tid, pass: true, round: Math.floor(sd.cursor / sd.drafters.length) + 1 });
      sd.cursor++;
    }
    finish(world, sd);
    return { done: true };
  }
  function userTurn(world) { const sd = world.specialDraft; return !!(sd && !sd.done && sd.order[sd.cursor] === world.userTid); }
  function userPick(world, pid) {
    const sd = world.specialDraft; if (!userTurn(world)) return { ok: false, error: '지금은 우리 지명 차례가 아닙니다.' };
    const x = candidates(world, sd).find(c => c.p.id === pid); if (!x) return { ok: false, error: '지명할 수 없는 선수입니다(보호 선수, 이미 1명이 지명된 구단, 또는 대상 아님).' };
    const r = G.CBA.rules(world, sd.salarySeason), after = G.CBA.payroll(world, world.userTid, sd.salarySeason) + G.CBA.salaryIn(x.p.contract, sd.salarySeason);
    if (after > r.apron2) return { ok: false, error: `지명하면 다음 시즌 페이롤이 2차 에이프런(${G.util.fmtM(r.apron2)})을 넘습니다. 리그는 특별 드래프트로 에이프런을 넘는 지명을 허용하지 않습니다(게임 규칙).` };
    applyPick(world, sd, world.userTid, x); sd.cursor++;
    return { ok: true, name: x.p.name };
  }
  function userPass(world) { const sd = world.specialDraft; if (!userTurn(world)) return { ok: false, error: '지금은 우리 지명 차례가 아닙니다.' }; sd.picks.push({ tid: world.userTid, pass: true, round: Math.floor(sd.cursor / sd.drafters.length) + 1 }); sd.cursor++; return { ok: true }; }
  function finish(world, sd) {
    sd.done = true;
    if (sd.kind === 'expansion') G.League.finishExpansion(world, sd);
    else if (sd.kind === 'fantasy') finishFantasy(world, sd);
    else G.League.finishContraction(world, sd);
    world.specialDraft = null;
  }
  // ------------------------------------------------------------ fantasy draft (v0.56 new-game option, master prompt §02)
  // Every standard-contract player goes into one pool (contracts unchanged); the 30 clubs draft in a snake order drawn
  // from the seed until rosters reach 15. Two-way players stay. Undrafted players become free agents.
  function startFantasy(world) {
    const pool = [];
    for (const tid of Object.keys(world.teams)) {
      const keep = [];
      for (const id of world.teamRoster[tid]) { const p = world.players[id]; if (p.contract.type === 'twoway') { keep.push(id); continue; } p.status = 'fantasy'; p.fantasyFrom = tid; pool.push(id); }
      world.teamRoster[tid] = keep;
    }
    const teams = Object.keys(world.teams).sort((a, b) => G.hash01('fantasy', world.seed, a) - G.hash01('fantasy', world.seed, b));
    const order = []; for (let r = 0; r < 15; r++) order.push(...(r % 2 ? teams.slice().reverse() : teams));
    createDraft(world, { kind: 'fantasy', drafters: teams, order, pool, from: null, salarySeason: world.season });
    news(world, `[판타지 드래프트] 리그 전체 선수 ${pool.length}명이 하나의 풀로 — 30구단이 스네이크 방식 15라운드로 지명합니다(계약은 그대로).`, { tag: 'league', important: true });
    return world.specialDraft;
  }
  function finishFantasy(world, sd) {
    let n = 0;
    for (const id of sd.pool) { const q = world.players[id]; if (q && q.status === 'fantasy') { q.status = 'fa'; q.tid = null; q.birdYears = 0; q.contract = { ...(q.contract || {}), expired: true, waived: true }; world.freeAgents.push(id); n++; } }
    for (const id in world.players) { const q = world.players[id]; if (q.fantasyFrom) delete q.fantasyFrom; }
    news(world, `[판타지 드래프트] 종료 — ${sd.picks.filter(x => !x.pass).length}명 지명, ${n}명은 FA 시장으로.`, { tag: 'league', important: true });
  }

  // ------------------------------------------------------------ draft board for the user's picks (v0.58)
  // Position needs (G/F/C against a 5/6/3 split of 15), payroll room under the second apron, picks until our next turn,
  // and a mock order: how the clubs picking before us would rank the pool (each of those clubs' own observed valuation, averaged; as aiChoice
  // ranks it, without its random tie-break). Cached per draft cursor, outside the save.
  const POS_TARGET = { G: 5, F: 6, C: 3 };
  function posGroup(pos) { const p = String(pos || '').split(/[-\/]/)[0]; return p === 'C' ? 'C' : (p === 'PF' || p === 'SF') ? 'F' : 'G'; }
  const boardCache = new WeakMap();
  function board(world) {
    const sd = world.specialDraft; if (!sd || sd.done) return null;
    const hit = boardCache.get(sd); if (hit && hit.cursor === sd.cursor && hit.n === sd.picks.length) return hit.data;
    const u = world.userTid, r = G.CBA.rules(world, sd.salarySeason);
    const mine = world.teamRoster[u].map(id => world.players[id]).filter(p => p && p.contract && p.contract.type !== 'twoway');
    const have = { G: 0, F: 0, C: 0 }; for (const p of mine) have[posGroup(p.pos)]++;
    const need = {}; for (const k of Object.keys(POS_TARGET)) need[k] = Math.max(0, POS_TARGET[k] - have[k]);
    const start = sd.order[sd.cursor] === u ? sd.cursor + 1 : sd.cursor;
    let nextMine = -1; for (let i = start; i < sd.order.length; i++) if (sd.order[i] === u) { nextMine = i; break; }
    const before = nextMine < 0 ? [] : sd.order.slice(start, nextMine).filter(t => t !== u && world.teams[t]);
    const raters = [...new Set(before)];
    const cands = candidates(world, sd);
    const score = x => { const sal = G.CBA.salaryIn(x.p.contract, sd.salarySeason); const vs = raters.length ? raters : [u]; return vs.reduce((a, t) => a + G.Value.playerValue(world, t, x.p) - (sal / 1e6) * 0.004, 0) / vs.length; };
    const ranked = (G.Value.batch ? G.Value.batch(() => cands.map(x => ({ id: x.p.id, v: score(x) }))) : cands.map(x => ({ id: x.p.id, v: score(x) }))).sort((a, b) => b.v - a.v);
    const mock = {}; ranked.forEach((x, i) => { mock[x.id] = i + 1; });
    const pay = G.CBA.payroll(world, u, sd.salarySeason);
    const data = { have, need, target: POS_TARGET, picksBefore: before.length, nextMine, raters, mock, payroll: pay, apron2: r.apron2, room: r.apron2 - pay, cap: r.cap };
    boardCache.set(sd, { cursor: sd.cursor, n: sd.picks.length, data });
    return data;
  }

  // candidates the user can actually take (v0.42: real payrolls run high, so picks past the second apron are left out)
  function options(world) {
    const sd = world.specialDraft; if (!sd || sd.done) return [];
    const r = G.CBA.rules(world, sd.salarySeason), base = G.CBA.payroll(world, world.userTid, sd.salarySeason);
    return candidates(world, sd).filter(x => base + G.CBA.salaryIn(x.p.contract, sd.salarySeason) <= r.apron2);
  }

  // ------------------------------------------------------------ arenas
  // Real arenas for the 30 real-data clubs (opened year, basketball capacity, approximate); leases/conditions are simulated.
  const ARENAS = { BOS: ['TD Garden', 1995, 19156], BKN: ['Barclays Center', 2012, 17732], NYK: ['Madison Square Garden', 2013, 19812], PHI: ['Wells Fargo Center', 1996, 20478], TOR: ['Scotiabank Arena', 1999, 19800], CHI: ['United Center', 1994, 20917], CLE: ['Rocket Arena', 2019, 19432], DET: ['Little Caesars Arena', 2017, 20332], IND: ['Gainbridge Fieldhouse', 2022, 17274], MIL: ['Fiserv Forum', 2018, 17341], ATL: ['State Farm Arena', 2018, 16888], CHA: ['Spectrum Center', 2005, 19077], MIA: ['Kaseya Center', 1999, 19600], ORL: ['Kia Center', 2010, 18846], WAS: ['Capital One Arena', 1997, 20356], DEN: ['Ball Arena', 1999, 19520], MIN: ['Target Center', 2017, 18978], OKC: ['Paycom Center', 2002, 18203], POR: ['Moda Center', 1995, 19393], UTA: ['Delta Center', 2024, 18306], GSW: ['Chase Center', 2019, 18064], LAC: ['Intuit Dome', 2024, 18000], LAL: ['Crypto.com Arena', 1999, 18997], PHX: ['Footprint Center', 2023, 17071], SAC: ['Golden 1 Center', 2016, 17608], DAL: ['American Airlines Center', 2001, 19200], HOU: ['Toyota Center', 2003, 18055], MEM: ['FedExForum', 2004, 17794], NOP: ['Smoothie King Center', 1999, 16867], SAS: ['Frost Bank Center', 2002, 18418] };
  function makeArena(world, t, o = {}) {
    const real = world.mode === 'real' && ARENAS[t.tid] && !t.virtual ? ARENAS[t.tid] : null;
    const h = G.hash01('arena', world.seed, t.tid, o.salt || '');
    const built = o.built || (real ? real[1] : 1994 + Math.floor(h * 30)); // "built" = opened or last major renovation
    const age = world.season - built;
    return {
      name: o.name || (real ? real[0] : `${t.city} ${['Arena', 'Center', 'Fieldhouse', 'Coliseum'][Math.floor(h * 4)]}`), real: !!real && !o.name,
      capacity: o.capacity || (real ? real[2] : Math.round(17000 + h * 2600)), built,
      condition: o.condition || clamp(Math.round(100 - Math.max(0, age) * 1.4 + G.hashNormal('arena-c', t.tid) * 6), 35, 100),
      leaseEnd: o.leaseEnd || world.season + clamp(Math.round(4 + Math.max(0, 25 - age) * 0.55 + h * 8), 3, 25),
      publicShare: o.publicShare != null ? o.publicShare : +(0.25 + h * 0.4).toFixed(2), status: 'ok', project: null, talks: 0, att: null, history: [],
    };
  }
  function ensureArenas(world) { for (const t of Object.values(world.teams)) if (!t.arena) t.arena = makeArena(world, t); }
  // attendance rate this season (0.55–1.0) and the revenue multiplier the arena gives
  function attendance(world, t) {
    const a = t.arena; if (!a) return { rate: 0.85, mult: 1 };
    const st = (world.standingsCache || {})[t.tid] || { w: 1, l: 1 };
    const pct = st.w / Math.max(1, st.w + st.l);
    const fresh = t.relocatedSeason === world.season || (a.built >= world.season - 1) ? 0.08 : 0;
    const rate = clamp(0.6 + t.fanHype * 0.3 + (pct - 0.5) * 0.25 + (a.condition - 60) / 450 + fresh, 0.55, 1);
    const mult = 0.85 + 0.2 * rate * (a.capacity / 18500) * (0.8 + a.condition / 500);
    return { rate, mult };
  }
  const ARENA_COST = 1.4e9, RENO_COST = 2.5e8;
  // season-end arena cycle: ageing, lease talks, construction. Returns nothing; writes news/ledger/scenes.
  function arenaSeason(world) {
    ensureArenas(world);
    const rng = G.rngOf(world);
    for (const t of Object.values(world.teams)) {
      const a = t.arena, user = t.tid === world.userTid;
      a.att = +attendance(world, t).rate.toFixed(3);
      a.history.push({ season: world.season, att: a.att, cond: a.condition }); if (a.history.length > 12) a.history.shift();
      a.condition = clamp(a.condition - (world.season - a.built > 20 ? 1.8 : 0.9), 15, 100);
      if (a.status === 'construction') {
        const pr = a.project; pr.left--;
        t.finances.cash -= pr.ownerCost / pr.years;
        t.finances.history.push({ season: world.season, revenue: 0, payroll: 0, tax: 0, staff: 0, net: -pr.ownerCost / pr.years, note: `신구장 공사비(구단 부담 ${Math.round((1 - pr.publicShare) * 100)}%)` });
        if (pr.left <= 0) {
          const old = a.name;
          t.arena = { ...makeArena(world, t, { built: world.season + 1, condition: 100, capacity: pr.capacity, leaseEnd: world.season + 30, publicShare: pr.publicShare, name: pr.name, salt: 'new' + world.season }), history: a.history };
          t.fanHype = clamp(t.fanHype + 0.08, 0, 1);
          const f = G.League.franchiseState(world, t.tid); f.distress = Math.max(0, f.distress - 2);
          news(world, `[현지] ${t.name}의 새 홈 ${pr.name} 개장 — ${pr.capacity.toLocaleString()}석, ${old} 시대 마감`, { teams: [t.tid], tag: 'league', important: user });
          G.League.logFranchise(world, { kind: 'arena-open', tid: t.tid, text: `${t.name} 신구장 ${pr.name} 개장` });
        }
        continue;
      }
      const left = a.leaseEnd - world.season;
      if (a.status === 'ok' && (left <= 2 || a.condition < 40)) {
        a.status = 'negotiating'; a.talks = 0;
        news(world, `[소식통] ${t.name}, ${t.city} 시와 ${a.condition < 50 ? '신구장' : '임대 연장'} 협상 착수 — 현 구장 ${a.name}(임대 ${lbl(a.leaseEnd)}까지, 노후도 ${Math.round(100 - a.condition)})`, { teams: [t.tid], tag: 'league', status: 'rumor', important: user });
        if (user && G.People) G.People.addScene(world, { kind: 'arena', tid: t.tid, title: `구장 협상 — ${a.name}`, lines: [`시 관계자: "${a.condition < 50 ? '새 구장이 필요하다는 데 동의합니다. 문제는 비용 분담입니다.' : '임대 연장은 가능합니다. 다만 보수 비용을 구단이 더 부담해야 합니다.'}"`, `구단주: "공공 자금 없이 구장을 짓는 건 무리요. 그렇다고 협상이 깨지면 다른 도시를 알아볼 수밖에 없소."`, `현재 구장: ${a.capacity.toLocaleString()}석 · ${a.built} 개장/보수 · 상태 ${Math.round(a.condition)}/100 · 임대 ${lbl(a.leaseEnd)}까지`], options: [{ key: 'A', label: '공공 자금 최대 요구', effect: '타결 확률 낮음, 구단 부담 작음' }, { key: 'B', label: '구단 부담 확대 제안', effect: '타결 확률 높음, 구단 현금 감소, 구단주 신뢰 −2' }, { key: 'C', label: '신구장 건설 추진', effect: '타결 시 3시즌 공사 후 신구장(수입·팬 열기 상승), 비용 큼' }, { key: 'D', label: '구단주에게 위임', effect: '기본 조건으로 협상' }] });
      }
      if (a.status === 'negotiating' || a.status === 'expired') {
        a.talks++;
        const stance = a.userStance || 'D';
        const wantsNew = stance === 'C' || (stance === 'D' && a.condition < 50);
        let p = 0.3 + t.market * 0.05 + t.fanHype * 0.25 - (wantsNew ? 0.1 : 0) + (a.status === 'expired' ? 0.05 : 0);
        let pub = a.publicShare;
        if (stance === 'A') { p -= 0.15; pub = clamp(pub + 0.2, 0, 0.8); }
        if (stance === 'B') { p += 0.2; pub = clamp(pub - 0.2, 0, 0.8); }
        if (rng.chance(clamp(p, 0.08, 0.9))) {
          if (wantsNew) {
            const name = `${t.city} ${['Arena', 'Center', 'Fieldhouse', 'Pavilion'][rng.int(0, 3)]}`;
            a.status = 'construction'; a.project = { name, capacity: rng.int(17800, 19600), years: 3, left: 3, publicShare: +pub.toFixed(2), ownerCost: ARENA_COST * (1 - pub) * (0.7 + t.market * 0.1) };
            news(world, `[현지] ${t.city}, ${t.nick} 신구장 건설 합의 — 공공 분담 ${Math.round(pub * 100)}%, 3시즌 뒤 개장 예정. 이전 논란 일단락`, { teams: [t.tid], tag: 'league', important: user });
            G.League.logFranchise(world, { kind: 'arena-deal', tid: t.tid, text: `${t.name} 신구장 건설 합의(공공 ${Math.round(pub * 100)}%)` });
          } else {
            const cost = RENO_COST * (1 - pub);
            a.status = 'ok'; a.condition = clamp(a.condition + 32, 0, 95); a.leaseEnd = world.season + rng.int(10, 15); a.publicShare = +pub.toFixed(2); a.built = Math.max(a.built, world.season - 3);
            t.finances.cash -= cost; t.finances.history.push({ season: world.season, revenue: 0, payroll: 0, tax: 0, staff: 0, net: -cost, note: '구장 보수·임대 연장' });
            news(world, `[현지] ${t.name}, ${a.name} 임대 ${lbl(a.leaseEnd)}까지 연장 — 보수 공사 공공 분담 ${Math.round(pub * 100)}%`, { teams: [t.tid], tag: 'league', important: user });
            G.League.logFranchise(world, { kind: 'arena-deal', tid: t.tid, text: `${t.name} 임대 연장·보수(공공 ${Math.round(pub * 100)}%)` });
          }
          const f = G.League.franchiseState(world, t.tid); f.distress = Math.max(0, f.distress - 1.5);
          if (stance === 'B' && user) world.gm.ownerTrust = clamp(world.gm.ownerTrust - 2, 0, 100);
          a.userStance = null;
        } else if (world.season >= a.leaseEnd && a.status !== 'expired') {
          a.status = 'expired';
          news(world, `[현지] ${t.name} 구장 임대 만료 — 1년 단위 임시 계약으로 버티는 중. 시의회 "더 이상의 양보는 없다"`, { teams: [t.tid], tag: 'league', important: true });
          G.League.logFranchise(world, { kind: 'lease-expired', tid: t.tid, text: `${t.name} 구장 임대 만료(협상 결렬)` });
        }
      }
    }
  }
  function arenaChoice(world, sc, key) {
    const t = world.teams[sc.tid]; if (!t || !t.arena) return '구장 정보가 없습니다.';
    t.arena.userStance = key;
    return { A: '공공 자금 최대 분담을 요구하기로 했습니다. 결과는 시즌 종료 후 나옵니다.', B: '구단 부담을 늘린 수정안을 보냈습니다. 타결 가능성이 높아졌습니다.', C: '신구장 건설을 공식 추진합니다. 결과는 시즌 종료 후 나옵니다.', D: '협상은 구단주 측에 맡겼습니다.' }[key];
  }
  // distress contribution of the arena situation (used by League.distressSignal)
  function arenaDistress(world, t) {
    const a = t.arena; if (!a) return 0;
    if (a.status === 'construction') return -1;
    return (a.status === 'expired' ? 1.1 : 0) + (a.status === 'negotiating' && a.talks >= 2 ? 0.35 : 0) + (a.condition < 35 ? 0.4 : 0) + (a.att != null && a.att < 0.7 ? 0.3 : 0);
  }

  // ------------------------------------------------------------ relocation branding (user team) and move narratives
  function brandScene(world, p) {
    const t = world.teams[p.effect.relocate], to = p.effect.to;
    const alt = G.League.availableCities(world).filter(c => c.city !== to.city).sort((a, b) => b.market - a.market)[0];
    const fan = G.League.freshNick(world, 'Comets', to.city + 'fan');
    p.brand = { alt: alt || null, fan };
    G.People.addScene(world, { kind: 'relocation-brand', proposal: p.id, tid: t.tid, title: `새 연고지 브랜딩 — ${to.city}`, lines: [`구단주: "${to.city}의 새 구장 제안을 받아들일 생각이오. 이사회 표결 전에 새 이름을 정해 둡시다."`, `마케팅 팀: "기존 이름 유지는 옛 팬과의 연결을, 새 이름은 새 도시의 소속감을 줍니다."`, `${to.city} 시장: "우리 도시의 이름을 달고 뛰어 주길 바랍니다."`], options: [{ key: 'A', label: `기존 이름 유지: ${to.city} ${t.nick}`, effect: '옛 팬 반감 작음, 새 도시 열기 보통' }, { key: 'B', label: `현지 추천: ${to.city} ${to.nick}`, effect: '새 도시 열기 상승' }, { key: 'C', label: `팬 공모: ${to.city} ${fan}`, effect: '새 도시 열기 크게 상승, 옛 팬 반감 큼' }].concat(alt ? [{ key: 'D', label: `행선지를 ${alt.city}(으)로 변경`, effect: `시장 규모 ${alt.market}/5 · 현지 추천명 ${alt.nick}` }] : []) });
  }
  function brandChoice(world, sc, key) {
    const p = G.League.ensure(world).proposals.find(x => x.id === sc.proposal); if (!p) return '안건을 찾을 수 없습니다.';
    const t = world.teams[p.effect.relocate];
    if (key === 'A') { p.effect.to = { ...p.effect.to, nick: t.nick }; p.effect.brand = 'keep'; }
    if (key === 'B') { p.effect.brand = 'local'; }
    if (key === 'C') { p.effect.to = { ...p.effect.to, nick: p.brand.fan }; p.effect.brand = 'fan'; }
    if (key === 'D' && p.brand.alt) { p.effect.to = { ...p.brand.alt }; p.effect.brand = 'local'; p.title = `연고지 이전: ${t.name} → ${p.effect.to.city} ${p.effect.to.nick}`; }
    return `새 이름: ${p.effect.to.city} ${p.effect.to.nick}. 이사회 표결 뒤 확정됩니다.`;
  }
  // first-season beats for relocated clubs + derby with a returning city; called daily during the regular season
  function daily(world) {
    if (!world.calendar) return;
    const d = world.day;
    for (const t of Object.values(world.teams)) {
      if (t.relocatedSeason !== world.season || !t.lineage || !t.lineage.length) continue;
      const prev = t.lineage[t.lineage.length - 1], user = t.tid === world.userTid;
      const st = (world.standingsCache || {})[t.tid] || { w: 0, l: 0 };
      const att = attendance(world, t).rate;
      if (d === 1) news(world, `[현지] ${t.name} ${t.city} 개막전 — ${(t.arena ? t.arena.capacity : 18000).toLocaleString()}석 매진. 관중석엔 ${prev.nick} 시절 유니폼도 보였다`, { teams: [t.tid], tag: 'league', important: user });
      if (d === Math.round(world.calendar.regDays * 0.4)) {
        const brand = t.brand === 'keep' ? `옛 이름 '${t.nick}'을 그대로 쓴 결정에 현지 반응은 ${att > 0.85 ? '관대한 편' : '엇갈린다'}` : `새 이름 '${t.nick}' 머천다이즈는 ${att > 0.85 ? '품절 행진' : '기대에 못 미친다'}`;
        news(world, `[현지] ${t.name} 첫 시즌 중간 점검 — 관중 점유율 ${Math.round(att * 100)}%, 성적 ${st.w}-${st.l}. ${brand}`, { teams: [t.tid], tag: 'league', important: user });
        if (st.w + st.l > 10 && st.w / (st.w + st.l) < 0.35) t.fanHype = clamp(t.fanHype - 0.04, 0, 1); // the honeymoon fades faster when losing
      }
    }
    // derby: a relocated club meets the club that came back to its old city
    for (const g of world.schedule.filter(s => s.day === d - 1 && s.played)) {
      for (const [a, b] of [[g.home, g.away], [g.away, g.home]]) {
        const ta = world.teams[a], tb = world.teams[b]; if (!ta || !tb || !ta.lineage || !ta.lineage.length) continue;
        const old = ta.lineage[ta.lineage.length - 1];
        if (tb.city !== old.city) continue;
        const key = `derby-${world.season}-${a}`; world.flags = world.flags || {}; if (world.flags[key]) continue; world.flags[key] = 1;
        const res = world.games[g.gid]; const won = res ? (res.home === a ? res.hs > res.as : res.as > res.hs) : null;
        news(world, `[더비] ${ta.name}, 옛 연고지 ${old.city}의 새 팀 ${tb.name}와 시즌 첫 맞대결 — ${g.home === b ? `${old.city} 관중의 야유 속에 ` : ''}${won == null ? '경기 종료' : won ? '떠난 팀이 웃었다' : `${old.city}가 설욕했다`}`, { teams: [a, b], tag: 'league', important: a === world.userTid || b === world.userTid });
      }
    }
  }
  // preseason exhibition in the old city for clubs that moved within the last three seasons
  function exhibitions(world) {
    for (const t of Object.values(world.teams)) {
      if (!t.lineage || !t.lineage.length || !t.relocatedSeason || world.season - t.relocatedSeason > 2) continue;
      const old = t.lineage[t.lineage.length - 1];
      if (Object.values(world.teams).some(x => x.city === old.city)) continue; // a returning club makes this a real derby instead
      const opp = Object.keys(world.teams).filter(x => x !== t.tid)[Math.floor(G.hash01('exh', t.tid, world.season) * (Object.keys(world.teams).length - 1))];
      let line = '';
      // exhibition result is narrative only (no box score, no fatigue or injury risk, no RNG draw)
      const h1 = Math.round(98 + G.hash01('exh-a', t.tid, world.season) * 24), h2 = Math.round(98 + G.hash01('exh-b', t.tid, world.season) * 24) + (h1 === 0 ? 1 : 0);
      line = `${t.abbr} ${h1}-${h2 === h1 ? h2 + 3 : h2} ${world.teams[opp].abbr}`;
      const years = world.season - old.until;
      const mood = years <= 1 ? '야유와 박수가 뒤섞였다. "우리 팀을 돌려달라" 플래카드' : years <= 2 ? '옛 팬들은 담담했다. 몇몇은 옛 유니폼을 입고 왔다' : '추억을 확인하러 온 가족 단위 관중이 대부분이었다';
      news(world, `[시범경기] ${t.name}, 옛 연고지 ${old.city} 중립 경기(${line}) — ${mood}`, { teams: [t.tid], tag: 'league', important: t.tid === world.userTid });
    }
  }

  // ------------------------------------------------------------ expansion-team GM start
  function startAsExpansion(world, abbr) {
    const lg = G.League.ensure(world), rng = G.rngOf(world);
    const pool = G.League.availableCities(world);
    const mine = pool.find(c => c.abbr === abbr) || pool[0];
    const partner = rng.weighted(pool.filter(c => c.city !== mine.city), x => x.market + 1);
    const p = { id: nextId(world, 'RP'), key: 'expansion', title: `리그 확장: ${mine.city}·${partner.city}`, why: '게임 시작 설정(확장팀 GM)', effect: { expansion: [mine.abbr, partner.abbr], meta: [mine, partner] }, season: world.season - 2, effective: world.season, status: 'passed', votes: { yes: 26 }, applied: true };
    lg.proposals.push(p);
    G.League.announceExpansion(world, p);
    const prevUser = world.userTid;
    G.League.runExpansion(world, { fromSeason: world.season, deferForUser: mine.abbr });
    const tid = lg.expansion.teams[0];
    world.userTid = tid; world.gm.tid = tid; if (world.gm.jobs && world.gm.jobs[0]) world.gm.jobs[0].tid = tid;
    world.news = world.news.filter(n => !(n.text || '').includes(`${world.teams[prevUser].name}의 새 GM으로 부임`));
    // the user team is now a drafter: re-run the queued draft so AI turns before the user are made
    step(world);
    G.Season.setupCalendar(world);
    for (const x of Object.keys(world.teams)) G.AI.assessStrategy(world, x, true);
    G.Owner.setGoals(world);
    news(world, `${world.teams[tid].name}의 창단 GM으로 부임했습니다 — 확장 드래프트로 첫 로스터를 꾸립니다.`, { teams: [tid], tag: 'gm', important: true });
    return tid;
  }

  G.Franchise = { board, posGroup, startFantasy, KIND_KO, createDraft, step, userTurn, userPick, userPass, options, candidates, ARENAS, makeArena, ensureArenas, attendance, arenaSeason, arenaChoice, arenaDistress, brandScene, brandChoice, daily, exhibitions, startAsExpansion };
})(globalThis.NBAGM = globalThis.NBAGM || {});
