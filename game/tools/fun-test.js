// v0.64 재미 테스트(§19): 플레이어처럼 "다음 이벤트까지 진행"만 반복하며 세 가지 출발점(우승 후보·중위권·리빌딩)을
// 2시즌씩 돌리고, 체감 지표를 기록한다. 실제 기준이 있는 항목은 BBR 2023~25 정규시즌 경기 결과(3,690경기)와 비교한다.
// 사용: node tools/fun-test.js [seeds=fun1,fun2,fun3] [seasons=2] [out=reports/fun-test.json]  (reports/fun-test.md도 같이 씀)
'use strict';
const fs = require('fs'), path = require('path');
const G = require(path.join(__dirname, '../tests/load.js'));
const SEEDS = (process.argv[2] || 'fun1,fun2,fun3').split(','); let SEED = SEEDS[0]; const SEASONS = +(process.argv[3] || 2), OUT = process.argv[4] || path.join(__dirname, '../reports/fun-test.json');
// 실제 2023~25 정규시즌(BBR 경기 일정 페이지, 3,690경기): 점수 차 3점 이내·5점 이내·20점 이상, 연장 비율
const REAL = { close3: 0.149, close5: 0.253, blowout20: 0.186, ot: 0.054 };

function pickTeams() {
  const w = G.Game.newGame({ seed: SEED, userTid: 'BOS', mode: 'real' });
  const str = t => { const a = w.teamRoster[t].map(id => w.players[id]).filter(p => p && p.attrs && p.contract && p.contract.type !== 'twoway').map(p => G.Players.ovrOf(p.attrs)).sort((a, b) => b - a).slice(0, 8); return a.reduce((x, y) => x + y, 0) / 8; };
  const order = Object.keys(w.teams).sort((a, b) => str(b) - str(a));
  return [{ key: 'contender', name: '우승 후보', tid: order[0] }, { key: 'middle', name: '중위권', tid: order[Math.floor(order.length / 2)] }, { key: 'rebuild', name: '리빌딩', tid: order[order.length - 1] }];
}

function category(reason) {
  const r = String(reason || '');
  if (/트레이드 제안/.test(r)) return '트레이드 제안';
  if (/수신함|답장/.test(r)) return '답장 필요한 편지';
  if (/결장|부상/.test(r)) return '부상';
  if (/트레이드 마감/.test(r)) return '트레이드 마감';
  if (/개막|정규시즌 종료|플레이오프|드래프트|FA|자유계약|서머|시즌/.test(r)) return '시즌 단계';
  return '기타';
}

// v0.66 '움직이는 단장': 받은 트레이드 제안은 우리 스카우트 기준 가치 차이 ≥ +0.03이면 수락, FA 기간에는 캡·예외 안에서
// 관측 OVR이 높은 FA에게 요구액으로 제안(대기 2건까지). 그 밖의 결정은 수동 모드와 같다.
const ACCEPT = 0.03;
function activeGM(w, act) {
  const u = w.userTid;
  for (const t of Object.values(w.trades)) if (t.status === 'awaiting-user' && t.teams.includes(u) && !act.seen.has(t.id)) {
    act.seen.add(t.id); const e = G.Trade.fairness(w, t, u), rot = G.Trade.rotationDelta(w, t, u); act.deltas.push({ d: e.delta, rel: e.rel });
    if (act.on && e.delta >= ACCEPT && (w.teams[u].strategy !== 'contend' || rot.delta >= -0.3)) { /* v0.67: a contending club also checks this season's rotation */ const r = G.Trade.userAccept(w, t.id); if (r.ok && w.trades[t.id].status === 'agreed') G.Trade.finalize(w, t.id); if (w.trades[t.id].status === 'executed') { act.accepted++; const side = (pred) => Object.keys(t.dest).filter(pred); const pl = ids => ids.filter(id => id.startsWith('P')).map(id => w.players[id]).filter(Boolean);
        const out = pl(side(id => t.dest[id] !== u && t.assets[u].players.includes(id))), inn = pl(side(id => t.dest[id] === u)); const ov = p => G.Players.ovrOf(p.attrs), top = a => a.length ? Math.max(...a.map(ov)) : 0;
        act.deals.push({ outTop: top(out), inTop: top(inn), outAge: out.length ? Math.max(...out.map(p => p.age)) : 0, inN: inn.length, outN: out.length, picksIn: Object.keys(t.dest).filter(id => t.dest[id] === u && !id.startsWith('P')).length, picksOut: (t.assets[u].picks || []).length + (t.assets[u].swaps || []).length, rel: e.rel, rot: rot.delta }); } }
  }
  if (!act.on || w.phase !== 'freeagency') return;
  activeFA(w, act);
}

// v0.69 FA for the active GM: checked every FA day (not only at stops). Re-sign our own useful FAs first (Bird rights, asking
// price), then chase upgrades: a player worth a rotation spot (better than our 8th man) or, with an open spot, better than
// our 13th. Pay what the mechanism allows: cap room, else what is left of the non-taxpayer MLE (if under the first apron),
// else the minimum for a vet who asks little. Rebuilding clubs prefer players 26 or younger. Full roster: waive the cheapest
// low-rated player (≤ $3M) when the target is at least 5 better. Up to 3 open offers.
function activeFA(w, act) {
  const u = w.userTid, season = G.FA.signingSeason(w), CBA = G.CBA, r = CBA.rules(w, season);
  const open = Object.values(w.offers).filter(o => o.tid === u && (o.status === 'pending' || o.status === 'agreed'));
  if (open.length >= 3) return;
  const obs = p => p.tid === u ? G.Players.ovrOf(p.attrs) : G.Scouting.obsOvr(w, u, p);
  const mine = (w.teamRoster[u] || []).map(id => w.players[id]).filter(p => p && p.contract && p.contract.type !== 'twoway').sort((a, b) => obs(b) - obs(a));
  const slot = k => mine[k - 1] ? obs(mine[k - 1]) : 0, s8 = slot(8), s13 = slot(13);
  const rebuild = w.teams[u].strategy === 'rebuild';
  for (const id of w.freeAgents) { const p = w.players[id]; // renounce holds on our FAs we will not keep, to open cap room
    if (p && p.status === 'fa' && p.lastTid === u && p.birdTid === u && !p.renounced && (obs(p) < s8 - 2 || (rebuild && p.age >= 31))) { p.renounced = true; act.renounced = (act.renounced || 0) + 1; } }
  const st = CBA.capStatus(w, u, season), used = ((w.teams[u].exceptionsUsed || {})[season]) || {};
  const room = Math.max(0, st.room - CBA.faHolds(w, u)), mle = st.payroll <= r.apron1 ? Math.max(0, r.ntmle - (used.mle || 0), used.bae ? 0 : r.bae) : st.payroll <= r.apron2 ? Math.max(0, r.tpmle - (used.mle || 0)) : 0;
  const contend = w.teams[u].strategy === 'contend';
  const offered = new Set(Object.values(w.offers).filter(o => o.tid === u && o.status !== 'withdrawn').map(o => o.pid));
  const cands = w.freeAgents.map(id => w.players[id]).filter(p => p && p.status === 'fa' && !offered.has(p.id) && !(p.verbal && p.verbal.tid && p.verbal.tid !== u))
    .map(p => { const o0 = obs(p), own = p.lastTid === u && p.birdTid === u && !p.renounced;
      // v0.70: a rebuilding club rates 25-and-under players halfway to their scouted potential and prefers age strongly
      const o = rebuild && p.age <= 25 ? Math.max(o0, (o0 + G.Scouting.obsPotential(w, u, p)) / 2) : o0;
      return { p, o, o0, own, score: o + (own ? 3 : 0) + (rebuild ? (27 - Math.min(p.age, 33)) * 1.5 : 0) }; })
    .filter(x => !(rebuild && !x.own && x.p.age > 28 && mine.length >= 13)) // rebuilding: no 29+ outsiders unless short of bodies
    .filter(x => (x.own && x.o >= s8 - 2) || x.o > s8 + 1 || (mine.length + open.length < 15 && x.o > s13 + 1)).sort((a, b) => b.score - a.score).slice(0, 6);
  let n = open.length;
  for (const c of cands) {
    if (n >= 3) break;
    const ask = G.FA.asking(w, c.p, season), minS = CBA.minSalary(w, c.p.yos || 0, season);
    // a contender may offer the minimum to a 30+ vet asking up to 1.6× it (ring chasers take less; the player's own utility decides)
    const vetMin = contend && c.p.age >= 30 && ask <= minS * 1.6;
    const cap = c.own ? ask * 1.02 : Math.max(room, mle, ask <= minS * 1.1 || vetMin ? minS : 0);
    const first = Math.min(ask * 1.02, cap);
    if (first < ask * (vetMin ? 0.6 : 0.85)) { act.skipSet.add(c.p.id); continue; } // cannot pay near the price
    if (CBA.rosterCounts(w, u).standard + n >= 15) { // make a spot
      const cut = mine.filter(p => CBA.salaryIn(p.contract, season) <= 3e6 && !p.contract.ntc).sort((a, b) => obs(a) - obs(b))[0];
      if (!cut || c.o < obs(cut) + 5) continue;
      const wv = G.FA.waive(w, u, cut.id); if (!wv || wv.ok === false) continue; act.waived++;
    }
    const res = G.FA.makeOffer(w, u, c.p.id, { first, years: G.FA.desiredYears(c.p), startSeason: season, raise: c.own ? 0.08 : 0.05 });
    if (res && res.ok) { n++; act.faOffers++; act.ids.push(res.offer.id); act.meta[res.offer.id] = { ovr: c.o0, own: c.own, age: c.p.age }; if (c.own) act.ownOffers++; }
  }
}

function run(sc, active) {
  const act = { on: !!active, seen: new Set(), deltas: [], accepted: 0, faOffers: 0, ownOffers: 0, waived: 0, ids: [], meta: {}, skipSet: new Set(), deals: [] };
  const w = G.Game.newGame({ seed: SEED, userTid: sc.tid, mode: 'real' });
  w.settings.autoDraftUser = true;
  const games = [], mine = [];
  const orig = G.Match.simGame;
  G.Match.simGame = function (world, h, a, opts = {}) {
    const g = orig.apply(this, arguments);
    if (world === w && world.phase === 'regular' && !opts.playoffs) {
      const q3 = g.quarters[0].slice(0, 3).reduce((x, y) => x + y, 0) - g.quarters[1].slice(0, 3).reduce((x, y) => x + y, 0);
      const row = { m: g.hs - g.as, ot: g.ot, q3 };
      games.push(row);
      if ((h === w.userTid || a === w.userTid) && g.flow) {
        const sign = h === w.userTid ? 1 : -1; let worst = 0, best = 0;
        for (const [, hs, as] of g.flow) { const d = sign * (hs - as); worst = Math.min(worst, d); best = Math.max(best, d); }
        mine.push({ won: sign * row.m > 0, margin: sign * row.m, worst, best, ot: g.ot });
      }
    }
    return g;
  };
  const stops = [], startSeason = w.season; let lastStopDay = null, it = 0;
  const seasons = [];
  try {
    while (w.season < startSeason + SEASONS && it++ < 4000) {
      const before = w.season, phase = w.phase, day = w.day;
      if (phase === 'preseason') { G.AI.fillRoster(w, w.userTid, 14); G.AI.trimRoster(w, w.userTid, 15); } // 플레이어가 로스터를 채우는 단계
      activeGM(w, act);
      const daily = act.on && w.phase === 'freeagency'; // the active GM checks the market every FA day
      const r = G.Game.advance(w, daily ? { days: 1 } : { until: 'event' });
      const reason = r && (r.stopReason || r.reason) || '';
      if (daily && !(r && r.stopReason)) { /* daily FA check, not a stop */ }
      else if (w.phase === 'regular' && phase === 'regular') { stops.push({ cat: category(reason), gap: lastStopDay == null ? null : w.day - lastStopDay }); lastStopDay = w.day; }
      else stops.push({ cat: category(reason), gap: null });
      for (const i of w.inbox) if (i.stop && !i.read) i.read = true; // 플레이어가 읽고 넘어감(트레이드 제안·편지는 무응답 → 만료·기본 답장)
      if (w.gm.fired && w.jobOffers) { G.Owner.takeJob(w, w.jobOffers[0]); sc.fired = (sc.fired || 0) + 1; }
      if (w.season !== before) lastStopDay = null;
      if (w.history.seasons.length > seasons.length && w.history.seasons.length <= SEASONS) {
        const hs = w.history.seasons[w.history.seasons.length - 1], rank = hs.standings.findIndex(x => x.tid === w.userTid) + 1, st = hs.standings[rank - 1];
        const ch = w.history.champions[w.history.champions.length - 1];
        seasons.push({ season: hs.season, w: st && st.w, l: st && st.l, rank, champion: ch && ch.champion === w.userTid });
      }
      if (day === w.day && phase === w.phase && before === w.season && !(r && r.simmed)) { /* 아무것도 진행되지 않음 */ if (++sc.stuck > 20) break; }
    }
  } finally { G.Match.simGame = orig; }
  const offers = w.inbox.filter(i => i.kind === 'trade-offer').length; // 멈춤 사유에 가려진 제안까지 수신함에서 직접 셈
  const signedIds = act.ids.filter(id => w.offers[id] && w.offers[id].status === 'accepted'), signed = signedIds.length;
  const signings = signedIds.map(id => ({ ...act.meta[id], exception: w.offers[id].exception || '?', first: w.offers[id].salaries[0] }));
  return { games, mine, stops, seasons, offers, act: { deals: act.deals, accepted: act.accepted, faOffers: act.faOffers, ownOffers: act.ownOffers, waived: act.waived, faSkipped: act.skipSet.size, renounced: act.renounced || 0, signed, signings, deltas: act.deltas }, userTid: w.userTid };
}

const pct = (n, d) => d ? n / d : 0;
function summarize(sc, r) {
  const g = r.games, n = g.length;
  const league = {
    games: n, close3: pct(g.filter(x => Math.abs(x.m) <= 3).length, n), close5: pct(g.filter(x => Math.abs(x.m) <= 5).length, n),
    blowout20: pct(g.filter(x => Math.abs(x.m) >= 20).length, n), ot: pct(g.filter(x => x.ot > 0).length, n),
    q4Comeback: pct(g.filter(x => x.q3 !== 0 && Math.sign(x.q3) !== Math.sign(x.m)).length, g.filter(x => x.q3 !== 0).length),
    q4Comeback10: pct(g.filter(x => Math.abs(x.q3) >= 10 && Math.sign(x.q3) !== Math.sign(x.m)).length, g.filter(x => Math.abs(x.q3) >= 10).length),
  };
  const m = r.mine, wins = m.filter(x => x.won);
  let sw = 0, sl = 0, cw = 0, cl = 0; for (const x of m) { if (x.won) { cw++; cl = 0; } else { cl++; cw = 0; } sw = Math.max(sw, cw); sl = Math.max(sl, cl); }
  const user = {
    games: m.length, close5Games: m.filter(x => Math.abs(x.margin) <= 5).length, close5Wins: m.filter(x => Math.abs(x.margin) <= 5 && x.won).length,
    comeback10: wins.filter(x => x.worst <= -10).length, comeback15: wins.filter(x => x.worst <= -15).length, blown15: m.filter(x => !x.won && x.best >= 15).length,
    otGames: m.filter(x => x.ot > 0).length, longestWin: sw, longestLoss: sl,
  };
  const reg = r.stops.filter(x => x.gap != null), gaps = reg.map(x => x.gap).sort((a, b) => a - b);
  const cats = {}; for (const s of r.stops) cats[s.cat] = (cats[s.cat] || 0) + 1;
  const pacing = { stops: r.stops.length, perSeason: r.stops.length / SEASONS, byKind: cats, medianDaysBetween: gaps.length ? gaps[Math.floor(gaps.length / 2)] : null, maxDaysBetween: gaps.length ? gaps[gaps.length - 1] : null, offers: r.offers };
  const d = r.act.deltas.map(x => x.rel); const quality = { n: d.length, favorable: d.filter(x => x >= 0.1).length, even: d.filter(x => x > -0.1 && x < 0.1).length, unfavorable: d.filter(x => x <= -0.1).length, mean: d.length ? d.reduce((a, b) => a + b, 0) / d.length : 0, accepted: r.act.accepted, faOffers: r.act.faOffers, signed: r.act.signed, own: r.act.ownOffers, waived: r.act.waived, skipped: r.act.faSkipped, renounced: r.act.renounced };
  return { deals: r.act.deals, signings: r.act.signings, quality, active: !!sc.active, key: sc.key, name: sc.name, tid: sc.tid, seasons: r.seasons, league, user, pacing, fired: sc.fired || 0 };
}

if (require.main === module) {
  const out = { version: G.VERSION.game, seeds: SEEDS, seasons: SEASONS, real: REAL, runs: [] };
  if (process.argv[2] === '--merge') { // node tools/fun-test.js --merge a.json b.json ... out.json  (parallel runs)
    const files = process.argv.slice(3, -1), target = process.argv[process.argv.length - 1], parts = files.map(f => JSON.parse(fs.readFileSync(f, 'utf8')));
    const m = { ...parts[0], seeds: parts.flatMap(x => x.seeds), runs: parts.flatMap(x => x.runs) };
    fs.writeFileSync(target, JSON.stringify(m, null, 1)); render(m, target);
  } else {
    for (const sd of SEEDS) { SEED = sd; for (const base of pickTeams()) for (const active of [false, true]) { const sc = { ...base, active, stuck: 0 }; const t0 = Date.now(); out.runs.push({ seed: sd, ...summarize(sc, run(sc, active)) }); console.error(sd, sc.name, sc.tid, active ? 'active' : 'passive', ((Date.now() - t0) / 1000).toFixed(0) + 's'); } }
    fs.writeFileSync(OUT, JSON.stringify(out, null, 1)); render(out, OUT);
  }
}
function render(out, OUT) {
  const SEEDS = out.seeds, SEASONS = out.seasons;
  const f = x => (x * 100).toFixed(1) + '%', avg = (a, fn) => a.reduce((t, x) => t + fn(x), 0) / a.length, ALL = out.runs, R = ALL.filter(x => !x.active), RA = ALL.filter(x => x.active);
  const L = k => avg(R, x => x.league[k]);
  const md = [`# 재미 테스트 기록 (v${out.version})`, '',
    `\`node tools/fun-test.js\`: 플레이어처럼 "다음 이벤트까지 진행"만 누르고, 멈출 때마다 알림을 읽고 넘어갑니다(트레이드 제안·편지에는 응답하지 않음, 드래프트는 자동). 출발점 3곳(시즌 전 상위 8명 OVR 1위·중간·꼴찌) × 시드 ${SEEDS.length}개 × ${SEASONS}시즌. 플레이어가 직접 거래·계약을 하지 않으므로 '아무것도 안 한 단장'의 체감입니다.`, '',
    '## 경기 체감 (정규시즌 전체 경기)', '', '| 지표 | 게임 | 실제(BBR 2023~25, 3,690경기) |', '|---|---|---|',
    `| 3점 차 이내 | ${f(L('close3'))} | ${f(REAL.close3)} |`, `| 5점 차 이내 | ${f(L('close5'))} | ${f(REAL.close5)} |`, `| 20점 차 이상 | ${f(L('blowout20'))} | ${f(REAL.blowout20)} |`, `| 연장 | ${f(L('ot'))} | ${f(REAL.ot)} |`,
    `| 3쿼터 뒤진 팀 역전승 | ${f(L('q4Comeback'))} | 실제 기준 없음 |`, `| 3쿼터 10점+ 뒤진 팀 역전승 | ${f(L('q4Comeback10'))} | 실제 기준 없음 |`, '',
    '## 우리 팀 (2시즌 합계, 시드 평균)', '', '| 출발점 | 성적 | 5점 이내 승/경기 | 10점+ 역전승 | 15점+ 역전승 | 15점+ 리드 역전패 | 최장 연승 | 최장 연패 |', '|---|---|---|---|---|---|---|---|'];
  for (const key of ['contender', 'middle', 'rebuild']) { const a = R.filter(x => x.key === key); if (!a.length) continue; const u = k => avg(a, x => x.user[k]).toFixed(1);
    md.push(`| ${a[0].name}(${a[0].tid}) | ${a.map(x => x.seasons.map(s => `${s.w}-${s.l}${s.champion ? '🏆' : ''}`).join('→')).join(' / ')} | ${u('close5Wins')}/${u('close5Games')} | ${u('comeback10')} | ${u('comeback15')} | ${u('blown15')} | ${u('longestWin')} | ${u('longestLoss')} |`); }
  md.push('', '## 진행 흐름 (멈춤)', '', '| 출발점 | 시즌당 멈춤 | 정규시즌 멈춤 간격 중앙/최대(일) | 받은 트레이드 제안(2시즌) | 멈춤 종류(2시즌 합계, 시드 평균) |', '|---|---|---|---|---|');
  for (const key of ['contender', 'middle', 'rebuild']) { const a = R.filter(x => x.key === key); if (!a.length) continue; const kinds = {}; a.forEach(x => Object.entries(x.pacing.byKind).forEach(([k, v]) => kinds[k] = (kinds[k] || 0) + v / a.length));
    md.push(`| ${a[0].name} | ${avg(a, x => x.pacing.perSeason).toFixed(1)} | ${avg(a, x => x.pacing.medianDaysBetween).toFixed(1)} / ${Math.max(...a.map(x => x.pacing.maxDaysBetween))} | ${avg(a, x => x.pacing.offers).toFixed(1)} | ${Object.entries(kinds).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')} |`); }
  md.push('', '## 받은 트레이드 제안의 질 (우리 스카우트 기준, 수동 모드)', '', '가치 차이 ÷ 큰 쪽 가치(최소 0.3 = 상위 10% 선수의 잉여 가치 수준). ±10% 이내를 비슷으로 셉니다.', '', '| 출발점 | 제안 수(2시즌) | 우리에게 유리(+10% 이상) | 비슷 | 불리(−10% 이하) | 평균 |', '|---|---|---|---|---|---|');
  for (const key of ['contender', 'middle', 'rebuild']) { const a = R.filter(x => x.key === key); if (!a.length) continue; const q = k => avg(a, x => x.quality[k]);
    md.push(`| ${a[0].name} | ${q('n').toFixed(1)} | ${q('favorable').toFixed(1)} | ${q('even').toFixed(1)} | ${q('unfavorable').toFixed(1)} | ${q('mean') >= 0 ? '+' : ''}${(q('mean') * 100).toFixed(0)}% |`); }
  md.push('', '## 움직이는 단장 vs 아무것도 안 한 단장', '', `움직이는 단장: 가치 차이 +${ACCEPT} 이상인 제안 수락(윈나우 구단은 상위 8명 평균 OVR이 0.3 넘게 떨어지면 거절), FA 기간 매일 시장 확인 — 남길 자기 FA는 재계약(버드), 나머지(리빌딩은 31세+ 자기 FA도) 홀드는 포기해 캡 여유 확보, 8번째 선수보다 나은 FA(빈 자리면 13번째보다 나은 FA)에게 캡 여유 → 남은 MLE(납세자 MLE·BAE 포함) → 최저연봉 순으로 낼 수 있는 만큼 제안(요구액 85% 미만이면 포기 — 윈나우 구단은 30세+ 베테랑에게 최저연봉 제안 가능(요구액이 최저의 1.6배 이하), 대기 3건까지, 리빌딩은 25세 이하를 관측 OVR과 잠재력의 중간값으로 평가하고 나이 가중을 크게 두며, 자리가 부족하지 않으면 29세+ 외부 FA는 보지 않음). 성적은 시드별 2시즌.`, '', '| 출발점 | 수동 성적 | 움직인 단장 성적 | 수락한 트레이드 | FA 제안 / 계약 | 2시즌 승수 차이(평균) |', '|---|---|---|---|---|---|');
  const wins = x => x.seasons.reduce((t, s) => t + (s.w || 0), 0);
  for (const key of ['contender', 'middle', 'rebuild']) { const a = R.filter(x => x.key === key), b = RA.filter(x => x.key === key); if (!a.length || !b.length) continue; const fmt = arr => arr.map(x => x.seasons.map(s => `${s.w}-${s.l}${s.champion ? '🏆' : ''}`).join('→')).join(' / ');
    md.push(`| ${a[0].name} | ${fmt(a)} | ${fmt(b)} | ${avg(b, x => x.quality.accepted).toFixed(1)} | ${avg(b, x => x.quality.faOffers).toFixed(1)} / ${avg(b, x => x.quality.signed).toFixed(1)} | ${(avg(b, wins) - avg(a, wins)) >= 0 ? '+' : ''}${(avg(b, wins) - avg(a, wins)).toFixed(1)} |`); }
  const ms = a => { const n = a.length, mu = n ? a.reduce((t, x) => t + x, 0) / n : 0, sd = n > 1 ? Math.sqrt(a.reduce((t, x) => t + (x - mu) ** 2, 0) / (n - 1)) : 0; return { mu, se: n ? sd / Math.sqrt(n) : 0, n }; };
  const pm = (o, d = 1) => `${o.mu >= 0 ? '+' : ''}${o.mu.toFixed(d)} ± ${o.se.toFixed(d)}`;
  md.push('', '## 같은 시드끼리 비교 (움직인 − 수동, 평균 ± 표준오차)', '', '같은 시드·같은 구단에서 수동과 움직인 단장을 짝지어 차이를 냅니다. 표준오차의 2배 안쪽이면 우연과 구분되지 않습니다.', '', '| 출발점 | 시드 | 1시즌 승수 차이 | 2시즌 승수 차이 | 2시즌 합계 차이 | FA 계약 | 트레이드 수락 |', '|---|---|---|---|---|---|---|');
  for (const key of ['contender', 'middle', 'rebuild']) { const pairs = SEEDS.map(sd => [R.find(x => x.key === key && x.seed === sd), RA.find(x => x.key === key && x.seed === sd)]).filter(([a, b]) => a && b); if (!pairs.length) continue;
    const ds = i => ms(pairs.map(([a, b]) => ((b.seasons[i] || {}).w || 0) - ((a.seasons[i] || {}).w || 0)));
    md.push(`| ${pairs[0][0].name} | ${pairs.length} | ${pm(ds(0))} | ${pm(ds(1))} | ${pm(ms(pairs.map(([a, b]) => wins(b) - wins(a))))} | ${ms(pairs.map(([, b]) => b.quality.signed)).mu.toFixed(1)} ± ${ms(pairs.map(([, b]) => b.quality.signed)).se.toFixed(1)} | ${ms(pairs.map(([, b]) => b.quality.accepted)).mu.toFixed(1)} |`); }
  md.push('', '## 움직인 단장의 FA (2시즌, 시드 평균)', '', '| 출발점 | 제안 | 자기 FA 재계약 제안 | 홀드 포기 | 가격 못 맞춰 포기(선수 수) | 자리 만들려 웨이브 | 계약 | 계약 방식 | 계약 선수 OVR·나이(평균) |', '|---|---|---|---|---|---|---|---|---|');
  for (const key of ['contender', 'middle', 'rebuild']) { const b = RA.filter(x => x.key === key); if (!b.length) continue; const q = k => avg(b, x => x.quality[k] || 0).toFixed(1);
    const S = b.flatMap(x => x.signings || []), ex = {}; S.forEach(x => ex[x.exception] = (ex[x.exception] || 0) + 1);
    md.push(`| ${b[0].name} | ${q('faOffers')} | ${q('own')} | ${q('renounced')} | ${q('skipped')} | ${q('waived')} | ${q('signed')} | ${Object.entries(ex).map(([k, v]) => `${k} ${v}`).join(', ') || '—'} | ${S.length ? `${avg(S, x => x.ovr).toFixed(1)} · ${avg(S, x => x.age).toFixed(1)}세` : '—'} |`); }
  const D = RA.flatMap(x => x.deals.map(d => ({ ...d, key: x.key })));
  if (D.length) { md.push('', '## 움직인 단장이 수락한 거래의 구성', '', '| 출발점 | 거래 수 | 내준 최고 OVR(평균) | 받은 최고 OVR(평균) | 내준 선수 최고 나이 | 받은 픽·스왑 / 내준 픽 | 가치 차이(평균) | 상위 8명 평균 OVR 변화 |', '|---|---|---|---|---|---|---|---|');
    for (const key of ['contender', 'middle', 'rebuild']) { const a = D.filter(x => x.key === key); if (!a.length) continue; const m = k => avg(a, x => x[k]);
      md.push(`| ${RA.find(x => x.key === key).name} | ${a.length} | ${m('outTop').toFixed(1)} | ${m('inTop').toFixed(1)} | ${m('outAge').toFixed(1)} | ${m('picksIn').toFixed(1)} / ${m('picksOut').toFixed(1)} | +${(m('rel') * 100).toFixed(0)}% | ${m('rot') >= 0 ? '+' : ''}${m('rot').toFixed(2)} |`); } }
  fs.writeFileSync(OUT.replace(/\.json$/, '.md'), md.join('\n') + '\n');
  console.log(md.join('\n'));
}
module.exports = { REAL, category };
