// Long-run analysis: N seasons × several seeds. Writes reports/longrun.json and reports/longrun.md.
// Usage: node tests/longrun.js [seasons=30] [seed1,seed2,...]
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./load.js');
const SEASONS = Number(process.argv[2] || 30);
const SEEDS = (process.argv[3] || 'lr1,lr2,lr3').split(',');

async function runSeed(seed) {
  const w = G.Game.newGame({ seed, userTid: 'BOS', mode: 'real' });
  if (process.env.EXP) w.settings.exp = Object.fromEntries(process.env.EXP.split(',').map(k => [k, true]));
  w.settings.autoDraftUser = true; w.settings.notify = { injuries: false, offers: false, owner: false, draft: false };
  const rows = [];
  let prevTeam = new Map(Object.values(w.players).filter(p => p.tid).map(p => [p.id, p.tid]));
  for (let s = 0; s < SEASONS; s++) {
    const t0 = Date.now();
    G.AI.fillRoster(w, w.userTid, 14); G.AI.trimRoster(w, w.userTid, 15);
    const st = G.Game.startRegularSeason(w); if (!st.ok) throw new Error('start failed ' + st.errors);
    let g = 0;
    while (w.phase !== 'draft' && g++ < 200) { G.Game.advance(w, { until: 'playoffs-end' }); if (w.gm.fired && w.jobOffers) { G.Owner.takeJob(w, w.jobOffers[0]); G.AI.fillRoster(w, w.userTid, 14); } }
    const season = w.season;
    const sum = w.history.seasons[w.history.seasons.length - 1];
    const led = w.ledger.filter(e => e.season === season);
    const trades = led.filter(e => e.kind === 'trade');
    const notes = trades.flatMap(e => e.cbaNotes || []);
    // turnover: share of rostered players (season start) now on another team or gone
    const nowTeam = new Map(Object.values(w.players).filter(p => p.tid).map(p => [p.id, p.tid]));
    let moved = 0; for (const [pid, tid] of prevTeam) if (nowTeam.get(pid) !== tid) moved++;
    G.Game.advance(w, { until: 'event' }); // draft → FA
    while (w.phase === 'freeagency') G.Game.advance(w, { until: 'event' });
    if (w.gm.fired && w.jobOffers) G.Owner.takeJob(w, w.jobOffers[0]);
    const v = G.Validate.full(w);
    const txt = G.Save.serialize(w);
    const gz = await G.Save.gzip(txt);
    const afterTeam = new Map(Object.values(w.players).filter(p => p.tid).map(p => [p.id, p.tid]));
    let movedOff = 0; for (const [pid, tid] of prevTeam) if (afterTeam.get(pid) !== tid) movedOff++;
    rows.push({
      season, champion: w.history.champions[w.history.champions.length - 1].champion,
      wins: Object.fromEntries(sum.standings.map(r => [r.tid, r.w])), topWins: sum.standings[0].w, botWins: sum.standings[sum.standings.length - 1].w,
      ppg: +sum.ppg.toFixed(1), tpaShare: sum.tpaShare, avgAge: +sum.avgAge.toFixed(2), avgOvr: +sum.avgOvr.toFixed(2), realismR: sum.realismR ? sum.realismR.pts : null,
      trades: w.ledger.filter(e => e.season === season && e.kind === 'trade').length, /* incl. the draft (v0.28: counted after it) */ multi: trades.filter(e => e.teams.length > 2).length, tpeUsed: notes.filter(n => n.includes('사용')).length, tpeCreated: notes.filter(n => n.includes('생성')).length,
      hardCaps: notes.filter(n => n.includes('하드캡')).length, kickers: notes.filter(n => n.includes('키커')).length,
      requests: led.filter(e => e.kind === 'trade-request').length, discontent: led.filter(e => e.kind === 'discontent').length, auctions: led.filter(e => e.kind === 'auction').length,
      retirements: w.ledger.filter(e => e.kind === 'retire' && e.season === season).length,
      rulesPassed: w.ledger.filter(e => e.kind === 'rule-vote' && e.season === season && e.result === 'passed').map(e => e.title), cbaNew: w.ledger.filter(e => e.kind === 'cba-new' && e.season === season).map(e => e.name), tenDays: led.filter(e => e.kind === 'ten-day').length, conversions: led.filter(e => e.kind === 'two-way-convert').length, eraThree: w.league ? +w.league.trend.three.toFixed(3) : null,
      games: sum.standings[0].w + sum.standings[0].l, teams: Object.keys(w.teams).length,
      lockout: w.ledger.filter(e => e.kind === 'lockout' && e.season === season).map(e => e.lockoutSeason),
      expansion: w.ledger.filter(e => e.kind === 'expansion' && e.season === season).map(e => e.teams.join('/')),
      franchise: ((w.league && w.league.franchiseLog) || []).filter(x => x.season === season).map(x => x.text),
      snap: Object.fromEntries(Object.values(w.teams).map(t => { const ros = w.teamRoster[t.tid].map(id => w.players[id]).filter(p => p.contract && p.contract.type !== 'twoway'); const top = ros.map(p => ({ o: G.Players.ovrOf(p.attrs), a: p.age })).sort((x, y) => y.o - x.o).slice(0, 8); const g = w.gms[t.gmId] || {}; const dr = (w.history.drafts.find(d => d.year === season) || { results: [] }).results.filter(r => r.tid === t.tid && r.round === 1).map(r => r.overall);
        const bad = ros.filter(p => /악성/.test(G.Value.contractLabel(w, t.tid, p) || '')).length; const dead = (t.deadMoney || []).filter(d => d.season === season + 1).reduce((x, d) => x + d.amount, 0);
        return [t.tid, { st: t.strategy, mk: t.market, cash: Math.round(t.finances.cash / 1e6), pay: Math.round(G.CBA.payroll(w, t.tid) / 1e6), cap: Math.round(G.CBA.rules(w).cap / 1e6), dead: Math.round(dead / 1e6), bad, top3: top.slice(0, 3).map(x => x.o), ovr8: +(top.reduce((x, y) => x + y.o, 0) / Math.max(1, top.length)).toFixed(1), age8: +(top.reduce((x, y) => x + y.a, 0) / Math.max(1, top.length)).toFixed(1), cq: (w.coaches[t.coachId] || {}).quality || null, risk: g.risk != null ? +g.risk.toFixed(2) : null, phil: g.philosophy || null, pick: dr.length ? Math.min(...dr) : null, picks: Object.values(w.picks).filter(k => k.owner === t.tid && !k.used && k.round === 1).length }]; })),
      claims: w.ledger.filter(e => e.kind === 'waiver-claim' && e.season === season).length, wires: w.ledger.filter(e => (e.kind === 'waiver-clear' || e.kind === 'waiver-claim') && e.season === season).length, buyouts: w.ledger.filter(e => e.kind === 'buyout' && e.season === season).length, cashDeals: w.ledger.filter(e => e.kind === 'trade' && e.cashDeal && e.season === season).length, refusals: w.ledger.filter(e => e.kind === 'workout-refused' && e.season === season).length, buyoutSigns: w.ledger.filter(e => e.kind === 'buyout-sign' && e.season === season).length, verbals: w.ledger.filter(e => e.kind === 'fa-verbal' && e.season === season).length, reneges: w.ledger.filter(e => e.kind === 'fa-renege' && e.season === season).length, collapses: w.ledger.filter(e => e.kind === 'fa-moratorium-end' && e.season === season).reduce((a, e) => a + e.collapsed, 0), talks: w.ledger.filter(e => ['cba-talks-open', 'cba-ratified', 'cba-rejected'].includes(e.kind) && e.season === season).map(e => e.kind.replace('cba-', '')), swapsEx: w.ledger.filter(e => e.kind === 'swap' && e.season === season && e.result === 'exercised').length, swapsAll: w.ledger.filter(e => e.kind === 'swap' && e.season === season).length, apronPen: w.ledger.filter(e => e.kind === 'apron2-penalty' && e.season === season).length, protOpen: Object.values(w.picks).filter(k => k.protection && !k.used).length,
      gmChanges: w.ledger.filter(e => e.kind === 'gm-carousel' && e.season === season).length,
      fkinds: ((w.league && w.league.franchiseLog) || []).filter(x => x.season === season).map(x => x.kind),
      evals: w.ledger.filter(e => e.kind === 'rule-eval' && e.season === season).map(e => `${e.rule}:${e.verdict}`),
      turnoverInSeason: +(moved / prevTeam.size).toFixed(3), turnoverYear: +(movedOff / prevTeam.size).toFixed(3),
      players: Object.keys(w.players).length, saveMB: +(txt.length / 1e6).toFixed(2), gzMB: gz ? +(gz.length / 1e6).toFixed(3) : null,
      seconds: +((Date.now() - t0) / 1000).toFixed(1), valid: v.ok, errs: v.errs.slice(0, 2),
    });
    prevTeam = afterTeam;
    process.stdout.write(`${seed} ${season} champ=${rows[rows.length - 1].champion} ppg=${rows[rows.length - 1].ppg} save=${rows[rows.length - 1].saveMB}MB gz=${rows[rows.length - 1].gzMB}MB ${rows[rows.length - 1].seconds}s valid=${v.ok}\n`);
  }
  return { seed, rows, analysis: analyse(rows) };
}

function analyse(rows) {
  const champs = rows.map(r => r.champion);
  const titles = {}; champs.forEach(c => titles[c] = (titles[c] || 0) + 1);
  let longest = 1, cur = 1; for (let i = 1; i < champs.length; i++) { cur = champs[i] === champs[i - 1] ? cur + 1 : 1; longest = Math.max(longest, cur); }
  const dynasties = Object.keys(titles).filter(t => { for (let i = 0; i + 5 <= champs.length; i++) if (champs.slice(i, i + 5).filter(c => c === t).length >= 3) return true; return false; });
  // rebuild: season with ≤28 wins → first later season with ≥48 wins
  const teams = Object.keys(rows[0].wins);
  const rebuilds = [], declines = [], neverRecovered = [], stuck = []; // stuck: no recovery although ≥10 seasons remained (right-censoring removed)
  for (const t of teams) {
    const w = rows.map(r => r.wins[t]);
    let openUntil = -1; // an episode lasts until the team reaches 48 wins; dips inside one drought are not new episodes
    for (let i = 0; i < w.length; i++) {
      if (i <= openUntil) continue;
      if (w[i] <= 28 && (i === 0 || w[i - 1] > 28)) { const j = w.findIndex((x, k) => k > i && x >= 48); openUntil = j > 0 ? j : w.length; if (j > 0) rebuilds.push(j - i); else { neverRecovered.push(w.length - i); if (w.length - i >= 10) stuck.push(t); } }
      if (w[i] >= 55 && (i === 0 || w[i - 1] < 55)) { const j = w.findIndex((x, k) => k > i && x < 41); if (j > 0) declines.push(j - i); }
    }
  }
  const med = a => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
  const avg = (k) => +(rows.reduce((a, r) => a + (r[k] || 0), 0) / rows.length).toFixed(2);
  const first = rows[0], last = rows[rows.length - 1];
  return {
    distinctChampions: Object.keys(titles).length, maxTitles: Math.max(...Object.values(titles)), longestStreak: longest, dynasties,
    rebuildSeasonsMedian: med(rebuilds), rebuildEpisodes: rebuilds.length, rebuildsNotRecovered: neverRecovered.length, rebuildsStuck: stuck.length, rebuildsCensored: neverRecovered.length - stuck.length,
    declineSeasonsMedian: med(declines), declineEpisodes: declines.length,
    avg: { trades: avg('trades'), multi: avg('multi'), tpeUsed: avg('tpeUsed'), hardCaps: avg('hardCaps'), requests: avg('requests'), auctions: avg('auctions'), turnoverYear: avg('turnoverYear'), ppg: avg('ppg'), seconds: avg('seconds') },
    drift: { ovr: [first.avgOvr, last.avgOvr], age: [first.avgAge, last.avgAge], ppg: [first.ppg, last.ppg], tpaShare: [first.tpaShare, last.tpaShare] },
    ppgRange: [Math.min(...rows.map(r => r.ppg)), Math.max(...rows.map(r => r.ppg))], tpaRange: [Math.min(...rows.map(r => r.tpaShare)), Math.max(...rows.map(r => r.tpaShare))],
    top2Share: +(Object.values(titles).sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0) / champs.length).toFixed(2),
    expCurve: (() => { const base = new Set(Object.keys(rows[0].wins)); const acc = [[], [], [], [], [], []]; const born = {}; rows.forEach((r, i) => Object.keys(r.wins).forEach(t => { if (!base.has(t)) { if (born[t] == null) born[t] = i; const y = i - born[t]; if (y < 6) acc[y].push(r.wins[t] / ((r.games || 82) / 82)); } })); return acc.map(a => a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : null); })(),
    fk: (() => { const c = {}; rows.forEach(r => (r.fkinds || []).forEach(k => c[k] = (c[k] || 0) + 1)); return c; })(),
    franchise: rows.flatMap(r => (r.franchise || []).map(x => `${r.season}:${x}`)), teamsEnd: rows[rows.length - 1].teams,
    lockouts: rows.flatMap(r => r.lockout.map(x => `${x}(${(rows.find(q => q.season === x) || {}).games || '?'}g)`)), expansions: rows.flatMap(r => r.expansion.map(x => `${r.season}:${x}`)), evals: rows.flatMap(r => r.evals.map(x => `${r.season}:${x}`)),
    rules: rows.flatMap(r => r.rulesPassed.map(t => `${r.season}:${t}`)), cbas: rows.flatMap(r => r.cbaNew.map(n => `${r.season}:${n}`)), tenDays: avg('tenDays'), claims: avg('claims'), wires: avg('wires'), buyouts: avg('buyouts'), cashDeals: avg('cashDeals'), buyoutSigns: avg('buyoutSigns'), verbals: avg('verbals'), reneges: avg('reneges'), collapses: avg('collapses'), talks: rows.flatMap(r => (r.talks || []).map(t => `${r.season}:${t}`)), swapsEx: avg('swapsEx'), swapsAll: avg('swapsAll'), apronPen: avg('apronPen'), protOpen: avg('protOpen'), gmChanges: avg('gmChanges'), conversions: avg('conversions'),
    save: { firstMB: first.saveMB, lastMB: last.saveMB, lastGzMB: last.gzMB, players: last.players },
    allValid: rows.every(r => r.valid),
  };
}

(async () => {
  const t0 = Date.now();
  const res = [];
  for (const s of SEEDS) res.push(await runSeed(s));
  const out = { generated: new Date().toISOString(), version: G.VERSION, seasons: SEASONS, seeds: SEEDS, wallSeconds: Math.round((Date.now() - t0) / 1000), results: res };
  const dir = path.join(__dirname, '../reports'); fs.mkdirSync(dir, { recursive: true });
  const TAG = process.env.LR_TAG ? '-' + process.env.LR_TAG : '';
  out.exp = process.env.EXP || null;
  fs.writeFileSync(path.join(dir, `longrun${TAG}.json`), JSON.stringify(out));
  const A = res.map(r => ({ seed: r.seed, ...r.analysis }));
  const md = [`# 장기 시뮬레이션 리포트 (${SEASONS}시즌 × ${SEEDS.length}시드)`, '', `생성: ${out.generated} · 버전 ${G.VERSION.game} · 총 ${out.wallSeconds}초`, '',
    '| 지표 | ' + A.map(a => a.seed).join(' | ') + ' |', '|---|' + A.map(() => '---').join('|') + '|',
    ...[['우승 구단 수', a => a.distinctChampions], ['최다 우승', a => a.maxTitles], ['최장 연속 우승', a => a.longestStreak], ['상위 2팀 우승 점유율', a => a.top2Share], ['왕조(5년 내 3회+)', a => a.dynasties.join(', ') || '없음'],
      ['리빌딩 기간 중앙값(≤28승→≥48승)', a => `${a.rebuildSeasonsMedian ?? '—'}시즌 (${a.rebuildEpisodes}건, 미회복 ${a.rebuildsNotRecovered} = 장기 정체 ${a.rebuildsStuck} + 기간 부족 ${a.rebuildsCensored})`], ['강팀 쇠퇴 중앙값(≥55승→<41승)', a => `${a.declineSeasonsMedian ?? '—'}시즌 (${a.declineEpisodes}건)`],
      ['시즌당 AI 거래 / 3구단', a => `${a.avg.trades} / ${a.avg.multi}`], ['시즌당 TPE 사용 / 하드캡', a => `${a.avg.tpeUsed} / ${a.avg.hardCaps}`], ['시즌당 트레이드 요청 / 영입전', a => `${a.avg.requests} / ${a.avg.auctions}`],
      ['연간 로스터 이동률', a => a.avg.turnoverYear], ['평균 득점 (첫→끝)', a => `${a.drift.ppg[0]} → ${a.drift.ppg[1]}`], ['평균 OVR (첫→끝)', a => `${a.drift.ovr[0]} → ${a.drift.ovr[1]}`],
      ['평균 나이 (첫→끝)', a => `${a.drift.age[0]} → ${a.drift.age[1]}`], ['3점 비중 (첫→끝)', a => `${a.drift.tpaShare[0]} → ${a.drift.tpaShare[1]}`],
      ['득점 범위 (전 시즌)', a => `${a.ppgRange[0]} ~ ${a.ppgRange[1]}`], ['3점 비중 범위', a => `${a.tpaRange[0]} ~ ${a.tpaRange[1]}`], ['가결된 규정 개편', a => a.rules.join('; ') || '없음'], ['신규 CBA', a => a.cbas.join('; ') || '없음'], ['직장폐쇄(단축 시즌)', a => a.lockouts.join('; ') || '없음'], ['리그 확장', a => a.expansions.join('; ') || '없음'], ['구단 변동(창단·이전·해체·위기)', a => a.franchise.join('; ') || '없음'], ['최종 구단 수', a => a.teamsEnd], ['확장팀 승수 곡선(1~6년차, 82경기 환산)', a => a.expCurve.map(x => x == null ? '—' : x).join(' / ')], ['구장: 신축 합의/개장 · 연장 · 임대 만료', a => `${(a.fk['arena-deal'] || 0)}건 합의 · ${a.fk['arena-open'] || 0} 개장 · 만료 ${a.fk['lease-expired'] || 0}`], ['이전 위기 → 이전/잔류/부결', a => `${a.fk['relocation-threat'] || 0} → ${a.fk.relocation || 0}/${a.fk.stay || 0}/${a.fk['relocation-blocked'] || 0}`], ['규정 효과 평가', a => a.evals.join('; ') || '없음'], ['시즌당 AI 단장 교체', a => a.gmChanges], ['시즌당 웨이버 클레임 / 스왑 정산(행사) / 2차 에이프런 페널티', a => `${a.claims} / ${a.swapsAll}(${a.swapsEx}) / ${a.apronPen}`], ['시즌당 웨이버 공시 / 바이아웃 / 바이아웃 영입', a => `${a.wires} / ${a.buyouts} / ${a.buyoutSigns}`], ['시즌당 FA 구두 합의 / 번복 / 서명 무산', a => `${a.verbals} / ${a.reneges} / ${a.collapses}`], ['시즌당 2라운드 현금 매입', a => `${a.cashDeals}`], ['노사 협상 경과', a => (a.talks || []).join('; ') || '없음'], ['보호 조건 걸린 미래 픽(평균 보유 수)', a => a.protOpen], ['시즌당 10일 계약 / 투웨이 전환', a => `${a.tenDays} / ${a.conversions}`],
      ['세이브 (첫→끝, gzip)', a => `${a.save.firstMB} → ${a.save.lastMB}MB (${a.save.lastGzMB}MB)`], ['시즌당 처리 시간', a => `${a.avg.seconds}초`], ['무결성 전 시즌 통과', a => a.allValid ? '예' : '아니오']]
      .map(([k, f]) => `| ${k} | ${A.map(f).join(' | ')} |`), '',
    '참고(실제 NBA 1995-96~2024-25, 30시즌): 우승 구단 13곳 · 최다 우승 LAL 6회(SAS 5회) · 최장 연속 3회(CHI 1996-98, LAL 2000-02) · 상위 2팀 점유율 0.37.', '참고(실제 확장팀 MIA·MIN·TOR·VAN·CHA 평균 승수): 1년차 19.8 / 2년차 24.6 / 3년차 21.4 / 4년차 28.2 / 5년차 31.8.', ''].join('\n');
  fs.writeFileSync(path.join(dir, `longrun${TAG}.md`), md);
  console.log(md);
  // dynasty regression gate (30-season runs): real NBA 1996-2025 had 13 champions, max 6 titles, max 3 in a row
  if (SEASONS >= 30) { const bad = A.filter(a => a.maxTitles > 7 || a.distinctChampions < 10 || a.longestStreak > 5 || a.rebuildsStuck > 12); if (bad.length) { console.error('DYNASTY GATE FAILED: ' + bad.map(b => `${b.seed} max=${b.maxTitles} distinct=${b.distinctChampions} streak=${b.longestStreak} stuck=${b.rebuildsStuck}`).join('; ')); process.exitCode = 2; } else console.log('dynasty gate: pass (max titles ≤7, ≥10 champions, streak ≤5, stuck rebuilds ≤12)'); }
})().catch(e => { console.error(e); process.exit(1); });
