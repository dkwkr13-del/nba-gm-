/**
 * Run one isolated, seeded career through the exact actions used by the UI.
 * Build first with npm run build:career. Only save I/O is replaced.
 */
import { measureAssignments } from './check_assignments.mjs';
import { growthAudit } from './check_growth.mjs';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [seedArg = '137', yearArg = '11', mode = 'default', club = 'BOS', out, source, backup] =
  process.argv.slice(2);
let rng = Number(seedArg) >>> 0;
let stamp = 1742000000000 + rng * 1007;
Date.now = () => ++stamp;
Math.random = () => {
  rng = (1664525 * rng + 1013904223) >>> 0;
  return rng / 4294967296;
};
const { useGameStore: store } = await import(
  source ? pathToFileURL(resolve(source)).href : new URL('../dist-ssr/gameStore.js', import.meta.url)
);
const get = store.getState;
store.setState({ saveToSlot: async () => {} });
await get().selectTeam(club, mode === 'generated');
if (get().userTeamId !== club) throw Error('unknown team ' + club);
// 게임 내부 함수를 재사용하지 않고 저장된 연도별 계약을 다시 합친다.
function apronTotal(t) {
  const year = t.finance?.year ?? 2026;
  let charge = t.payroll;
  for (const p of t.players) {
    if (p.isTwoWay || year >= (p.contractEndYear ?? Infinity)) continue;
    const active=p.salarySchedule?.find((r)=>r.year===year && r.decided!=='decline');
    charge+=active?.unlikely ?? 0;
  }
  return charge;
}
const result = { seed: Number(seedArg), mode, club, years: [], cohort: [], failures: [] };
const trackGrowth = process.env.CHECK_GROWTH === '1' ? growthAudit(store) : null;
const transactionIds = new Set();
const creditedDeals = new Map();
// 같은 시즌 일괄 진행이 끝난 뒤 전임자가 협상했던 거래도 올바른 재임 기간에 남아야 한다.
// 과거 버전과 같은 스크립트를 공유하므로 이 검사는 담당자 ID를 기록한 버전에서만 켠다.
function verifyTradeCredit(state,check) {
  const counts = { trades:0, parties:0, signed:0, vacancy:0, former:0 };
  const {jobs,leagueTrades} = state;
  const people=Object.values(jobs.people).filter(p=>p.role==='gm');
  for(const tr of leagueTrades) {
    if(transactionIds.has(tr.id)) continue;
    transactionIds.add(tr.id);
    counts.trades++;
    check(Object.keys(tr.gmAtTrade??{}).length===tr.teams.length,'거래별 담당자 수 '+tr.id);
    for(const club of tr.teams){
      counts.parties++;
      const value=tr.gmAtTrade?.[club];
      // AI 거래는 해당 날짜의 인사보다 먼저 일어난다. 당일 새로 임명된 후임은 제외한다.
      const active=people.flatMap(p=>p.terms.flatMap((t,i)=>{
        const from=tr.isAiGenerated?t.start<tr.date:t.start<=tr.date;
        if(!from||t.club!==club||(t.end && t.end<tr.date)) return [];
        return [{id:p.id,i,term:t}];
      }));
      if(value===null){
        check(active.length===0,'공석 거래 '+club+' '+tr.date);
        counts.vacancy++;
        continue;
      }
      const sign=active.find(v=>v.id===value);
      check(sign && active.length===1,'거래 당일 재임 불일치 '+club+' '+tr.date);
      if(!sign) continue;
      counts.signed++;
      if(sign.term.end)counts.former++;
      const key=sign.id+'#'+sign.i;
      creditedDeals.set(key, (creditedDeals.get(key)??0)+1);
    }
  }
  for(const p of people)for(const [i,t] of p.terms.entries()){
    check(t.deals===(creditedDeals.get(p.id+'#'+i)??0),'재임 거래 수 '+p.id+' '+t.start);
  }
  return counts;
}
const alumni = new Map();
const reviewed = new Set();
const allPlayers = () => get().teams.flatMap((t) => t.players);
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const ratio = (a, b) => Math.round((10000 * a) / b) / 10000;
const draftId = (p) => (p.rookieMeta?.draftYear === 2027 ? p.rookieMeta.prospectId : null);
const playerRow = (p) => alumni.get(draftId(p));
const collectInjuries = (p, row) => {
  let count = 0,
    days = 0;
  for (const e of p.injuryHistory ?? []) {
    const key = [p.careerId ?? p.id, e.date, e.injury].join('/');
    if (!reviewed.has(key)) {
      reviewed.add(key);
      count++;
      days += e.gamesMissed;
      if (row) {
        row.injuries++;
        row.missed += e.gamesMissed;
      }
    }
  }
  return [count, days];
};
const snapshot = (i) => {
  const byDraft = new Map();
  const byPerson = new Map();
  for (const p of allPlayers()) {
    if(p.rookieMeta?.prospectId)byPerson.set(p.rookieMeta.prospectId,p);
    const row = playerRow(p);
    if (!row) continue;
    row.id = p.id;
    row.totalSalary += p.salary;
    row.totalShares += ratio(p.salary, get().cba.salaryCap);
    byDraft.set(row.key, p);
  }
  for (const p of get().freeAgents) {
    const row = playerRow(p);
    if (row && !row.id) row.id = p.careerId ?? p.rookieMeta.careerId;
  }
  for (const row of alumni.values()) {
    const p = byDraft.get(row.key),
      career = get().careerStats[row.id];
    const active = !!p,
      retired = !!career?.retiredSeason;
    row.history.push({
      active,
      // 기존 기수 성과와 같은 선수의 재도전 이후 NBA 진로를 분리한다.
      activeById:byPerson.has(row.key),
      latestDraft:byPerson.get(row.key)?.rookieMeta?.draftYear,
      tw: !!p?.isTwoWay,
      retired,
      ovr: p?.ovr ?? null,
      age: p?.age ?? null,
      salary: p?.salary ?? 0,
      share: p ? ratio(p.salary, get().cba.salaryCap) : 0,
      gp: row.gp,
      min: row.min,
      starts15: row.starts15,
      missed: row.missed,
      stars: career?.allStarSelections ?? 0,
    });
    if (active) row.lastCamp = i;
  }
};
for (let i = 0; i < Number(yearArg); i++) {
  const next = 2027 + i;
  const check = (cond, what) => {
    if (!cond) result.failures.push(next + ' ' + what);
  };
  const firstSerial = get().jobs?.serial ?? 0;
  const camp = get().teams.flatMap((t) => t.players);
  const fromTeam = new Map(get().teams.flatMap((t) => t.players.map((p) => [p.id, t.id])));
  const two = new Map(camp.filter((p) => p.isTwoWay).map((p) => [p.id, p.name]));
  const current = get().cba;
  const openingTeams = get().teams;
  await get().simToRegularSeasonEnd();
  if (!get().playoffs) throw Error('regular season ' + get().currentDate);
  const season = get();
  const lines = Object.values(season.playerStats);
  const wins = season.teams.map((t) => t.wins);
  check(
    season.teams.length === 30 &&
      wins.reduce((a, b) => a + b, 0) === 1230 &&
      season.teams.every((t) => t.wins + t.losses === 82),
    'standings'
  );
  check(!lines.some((p) => (p.gp > 82 && !p.stints?.length) || p.min < 0 || !Number.isFinite(p.pts)), 'box');
  const played = lines.filter((p) => p.gp);
  const record = {
    year: next,
    wins,
    roster: camp.length,
    played: played.length,
    mpg: played.map((p) => Math.round(p.min / p.gp)),
    gp: played.map((p) => p.gp),
    avgPoints: ratio(sum(played.map((p) => p.pts)), 2460),
    injuries: 0,
    missed: 0,
    shortened: 0,
    teamCount: season.teams.length,
    taxTeams: season.teams.filter((t) => t.payroll > current.luxuryTax).length,
    aboveApron: season.teams.filter((t) => apronTotal(t) > current.secondApron).length,
    apron: {
      opening: sum(openingTeams.map((t)=>apronTotal(t)-t.payroll)),
      closing: sum(season.teams.map((t)=>apronTotal(t)-t.payroll)),
      affected: season.teams.filter((t)=>apronTotal(t)>t.payroll).length,
      different: season.teams.filter((t)=>[current.firstApron,current.secondApron].some(limit=>t.payroll<=limit && apronTotal(t)>limit)).map(t=>t.id),
    },
    floor: season.teams.filter((t) => t.payroll < current.salaryFloor).length,
    salary: camp.filter((p) => !p.isTwoWay).map((p) => ratio(p.salary, current.salaryCap)),
    pay: season.teams.map((t) => ratio(t.payroll, current.salaryCap)),
    ages: camp.map((p) => p.age),
    ovr: camp.map((p) => p.ovr),
    tw: two.size,
    fa: season.freeAgents.length,
    topFa: Math.max(0, ...season.freeAgents.map((p) => p.ovr)),
  };
  if (season.jobs) {
    record.depth = openingTeams.map((t) => {
      const depth = t.players.filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr);
      const ids = new Set(depth.map((p) => p.id));
      return {
        club: t.id,
        standard: depth.length,
        core: depth.slice(0, 5).map((p) => p.ovr),
        second: depth.slice(5, 9).map((p) => p.ovr),
        age: depth.slice(0, 8).map((p) => p.age),
        shares: depth.slice(0, 8).map((p) => ratio(p.salary, current.salaryCap)),
        coreIds: depth.slice(0, 8).map((p) => p.id),
        allocated: sum(depth.map((p) => p.salary)) / current.salaryCap,
        over: apronTotal(t) > current.secondApron,
        short: depth.filter((p) => p.salary <= current.vetMinCapHit * 1.1 && p.ovr >= 78).length,
        lost: season.teams.find((v) => v.id === t.id).players.filter((p) => !p.isTwoWay && !ids.has(p.id))
          .length,
      };
    });
  }
  const seen = new Set();
  const offRoster = [
    ...season.freeAgents
      .filter((v) => v.careerId && v.availability?.year === next - 1)
      .map((v) => ({ ...v, id: v.careerId })),
    ...(season.deadlineMarket?.buyoutMarket ?? [])
      .filter((v) => v.status === 'available')
      .map((v) => v.player),
    ...(season.deadlineMarket?.waiverWire ?? [])
      .filter((v) => v.status === 'on_waivers')
      .map((v) => v.player),
  ];
  for (const p of [...allPlayers(), ...offRoster, ...camp]) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    const row = playerRow(p);
    const [count, days] =
      p.availability?.year === next - 1
        ? [p.availability.incidents, p.availability.missed]
        : collectInjuries(p, row);
    if (p.availability?.year === next - 1 && row) {
      row.injuries += count;
      row.missed += days;
    }
    record.injuries += count;
    record.missed += days;
    if (p.injury?.gamesOut > 0) record.shortened++;
    const stat = season.playerStats[p.id];
    if (p.isTwoWay && two.has(p.id) && stat?.gp > 50) check(false, 'TW ' + p.id + ' gp ' + stat.gp);
    if (!row || !stat) continue;
    row.id = p.id;
    row.gp += stat.gp;
    row.min += stat.min;
    if (stat.gp >= 30 && stat.min / stat.gp >= 15) row.starts15++;
  }
  for (let j = 0; j < 12 && get().playoffs.stage !== 'complete'; j++) await get().simPlayoffRound();
  const close = get().seasonHistory.find((v) => v.seasonStartYear === next - 1);
  check(
    !!close && get().seasonHistory.filter((v) => v.seasonStartYear === next - 1).length === 1,
    'season archive'
  );
  record.champion = get().playoffs.championId;
  const po = get().playoffs;
  if (po.opening) {
    const finals = po.series.find((s) => s.round === 4);
    const games = po.series.flatMap((s) => s.games);
    const boxes = games.flatMap((g) => [g.homeBox, g.awayBox]);
    const blocked = new Set(
      get().teams.flatMap((t) =>
        t.players.filter((p) => p.playoffBarredYear === next || p.isTwoWay).map((p) => p.id)
      )
    );
    check(!boxes.some((b) => b.some((p) => blocked.has(p.playerId) && p.min)), 'PO 자격 없는 선수 출전');
    if (Object.values(season.playerStats).some((p) => p.prospectId)) {
      check(
        !get().deadlineMarket.waiverWire.some(
          (w) => w.status === 'on_waivers' && w.expiresDate <= get().currentDate
        ),
        '기한이 지난 웨이버'
      );
      check(
        Object.values(season.playerStats).every(
          (p) =>
            !p.prospectId ||
            !p.gp ||
            get().careerStats[p.playerId]?.route?.some((r) => r.year === next - 1 && r.gp === p.gp)
        ),
        '출전한 유망주 이력 누락'
      );
    }
    const totals = {};
    for (const key of [
      'pts',
      'ast',
      'reb',
      'stl',
      'blk',
      'tov',
      'fgm',
      'fga',
      'tpm',
      'tpa',
      'ftm',
      'fta',
      'fouls',
    ])
      totals[key] = sum(boxes.flatMap((b) => b.map((p) => p[key] ?? 0)));
    check(new Set(games.map((g) => g.gameId)).size === games.length, '중복 PO 경기');
    check(
      games.every(
        (g) =>
          g.date <= get().currentDate &&
          g.homeScore !== g.awayScore &&
          sum(g.homeBox.map((p) => p.pts)) === g.homeScore &&
          sum(g.awayBox.map((p) => p.pts)) === g.awayScore
      ),
      'PO 점수'
    );
    check(
      po.series.every(
        (s) =>
          s.games.length === s.highWins + s.lowWins &&
          s.winnerId &&
          s.games.every(
            (g, j) => j === 0 || Date.parse(g.date) - Date.parse(s.games[j - 1].date) === 2 * 86400000
          )
      ),
      'PO 일정'
    );
    check(Date.parse(get().currentDate) - Date.parse(po.opening) === 60 * 86400000, 'PO 달력');
    const mvp = po.finalsMvp;
    const lines = finals.games
      .flatMap((g) => (g.homeTeamId === po.championId ? g.homeBox : g.awayBox))
      .filter((p) => p.playerId === mvp?.playerId && p.min > 0);
    check(
      mvp?.teamId === po.championId &&
        lines.length > 0 &&
        lines.length === mvp.games &&
        Number((sum(lines.map((v) => v.pts)) / lines.length).toFixed(1)) === mvp.ppg,
      '파이널 MVP 성적'
    );
    const pairs = po.series.filter((s) => s.round > 0);
    const plans = games.flatMap((g) => (g.seriesPlan ? Object.values(g.seriesPlan.clubs) : []));
    const marking = plans.filter((p) => p.automatic);
    if (plans.length) {
      check(plans.length === pairs.reduce((n, s) => n + 2 * s.games.length, 0), 'PO 시리즈 분석 누락');
      check(
        plans.every((p) => p.pressures >= 0 && (p.automatic || p.pressures === 0)),
        '잘못된 집중 수비'
      );
      check(
        pairs.every((s) =>
          s.games.every(
            (g, i) =>
              g.seriesPlan.game === i + 1 &&
              Object.values(g.seriesPlan.clubs).every(
                (c) => c.seen <= i && (!c.automatic || c.leader === c.automatic)
              )
          )
        ),
        'PO 미래 기록 참조'
      );
    }
    record.playoff = {
      n: games.length,
      adjustments: {
        plans: plans.length,
        locks: marking.length,
        behind: marking.filter((p) => p.losses >= 2).length,
        spells: sum(marking.map((p) => p.pressures)),
      },
      totals,
      upsets: pairs.filter((s) => s.winnerId === s.lowSeedId).length,
      sweeps: pairs.filter((s) => Math.min(s.highWins, s.lowWins) === 0).length,
      game7: pairs.filter((s) => s.games.length === 7).length,
      finals: finals.games.length,
      championWins: wins[season.teams.findIndex((t) => t.id === po.championId)],
      mvp: mvp?.ppg,
    };
  }
  const measured = close?.league;
  if (measured) {
    const report = { ...measured };
    delete report.teams;
    record.league = report;
    record.injuries = measured.medical.injuries;
    record.missed = sum(measured.teams.map((t) => t.absent));
    record.absences = measured.teams.map((t) => t.absent);
    if (process.env.CHECK_SITES === '1') {
      const rows = Object.values(measured.medical.sites ?? {});
      check(rows.length >= 1, '정규시즌 부상 부위 누락');
      const count = (key) => sum(rows.map((row) => row[key]));
      check(count('incidents') === record.injuries, '진단 건수 불일치');
      check(count('missed') === record.missed, '부위별 결장 합계 불일치');
      check(count('recurrence') === measured.medical.recurring, '재발 기록 불일치');
      check(count('major') === measured.medical.major, '시즌 아웃 합계 불일치');
      check(rows.every((row) => Object.values(row).every((v) => Number.isInteger(v) && v >= 0) &&
        row.major <= row.incidents && row.recurrence <= row.incidents), '부위별 부상 집계 오류');
      const sick = measured.medical.sites?.illness;
      check(!sick || (!sick.recurrence && !sick.major), '질병과 부상 혼동');
    }
    check(measured.count === 1230, 'game count');
    check(measured.tov > 0 && measured.pace > 0 && Number.isFinite(measured.ts), 'shot stats');
    const mins = sum(played.map((v) => v.min)),
      reg = season.schedule.filter((v) => v.played && !v.isPreseason && v.countsForStandings !== false);
    check(mins === 240 * 2460 + sum(reg.map((v) => v.overtimes)) * 50, 'league minutes ' + mins);
    check(sum(played.map((v) => v.pts)) === sum(reg.map((v) => v.homeScore + v.awayScore)), 'league scores');
    check(
      played.every(
        (p) =>
          p.pts === 2 * p.fgm + p.tpm + p.ftm &&
          p.fgm <= p.fga &&
          p.tpa <= p.fga &&
          p.tpm <= p.fgm &&
          p.tpm <= p.tpa &&
          p.ftm <= p.fta
      ),
      'shot totals'
    );
    const awards = close.awards;
    const senior = [
      awards.mvp,
      awards.dpoy,
      ...awards.allNbaFirst,
      ...awards.allNbaSecond,
      ...awards.allNbaThird,
    ].filter(Boolean);
    check(
      senior.every(
        (v) =>
          v.gp >= 65 &&
          season.playerStats[v.playerId].twentyMinutes +
            Math.min(2, season.playerStats[v.playerId].fifteenMinutes) >=
            65
      ),
      'award eligibility'
    );
    // 이적 당시 양 팀의 잔여 일정이 다르면 한 선수의 경기 합계는 82회를 넘을 수 있다.
    // 실제 출전한 팀의 정규 일정 안에 있었는지, 두 구간이 겹치는지 대조한다.
    const dates = new Map(
      season.teams.map((t) => [
        t.id,
        reg.filter((g) => g.homeTeamId === t.id || g.awayTeamId === t.id).map((g) => g.date),
      ])
    );
    check(
      [...dates].every(([, ds]) => ds.length === 82 && new Set(ds).size === 82),
      'unique game dates'
    );
    const teamPts = new Map(),
      teamMinutes = new Map();
    for (const p of played) {
      const rows = p.stints ?? [];
      check(
        rows.length > 0 &&
          sum(rows.map((r) => r.gp)) === p.gp &&
          sum(rows.map((r) => r.pts)) === p.pts &&
          sum(rows.map((r) => r.min)) === p.min,
        'team splits ' + p.playerId
      );
      for (const [n, r] of rows.entries()) {
        const ds = dates.get(r.teamId);
        check(
          r.gp <= 82 &&
            ds.includes(r.first) &&
            ds.includes(r.last) &&
            r.gp <= ds.filter((d) => d >= r.first && d <= r.last).length &&
            (!n || rows[n - 1].last < r.first),
          'appearance window ' + p.playerId
        );
        teamPts.set(r.teamId, (teamPts.get(r.teamId) ?? 0) + r.pts);
        teamMinutes.set(r.teamId, (teamMinutes.get(r.teamId) ?? 0) + r.min);
      }
    }
    check(
      season.teams.every(
        (t) =>
          t.pointsFor === teamPts.get(t.id) &&
          teamMinutes.get(t.id) ===
            82 * 240 +
              25 *
                sum(reg.filter((g) => g.homeTeamId === t.id || g.awayTeamId === t.id).map((g) => g.overtimes))
      ),
      'team box totals'
    );
    record.tradedExtra = played.filter((p) => p.gp > 82).map((p) => p.stints);
    record.tradingDates = season.leagueTrades
      .filter((t) => t.isAiGenerated && t.season === season.season)
      .map((t) => t.date);
    record.twUsed = camp.filter((p) => p.isTwoWay && season.playerStats[p.id]?.gp).length;
    const transactions = season.teams.flatMap((t) => t.twoWayUsage?.converted ?? []);
    record.twConverted = transactions.length;
    record.twDates = transactions.map((v) => v.date);
    record.twAdded = sum(
      season.teams.map((t) => (t.twoWayUsage?.added ?? []).filter((id) => !two.has(id)).length)
    );
    record.twShared = season.teams.map((t) => t.twoWayUsage?.used ?? 0);
    record.opening14 = get().teams.filter(
      (t) => camp.filter((p) => fromTeam.get(p.id) === t.id && !p.isTwoWay).length === 14
    ).length;
    check(
      record.twShared.every((n) => n <= 90),
      'TW combined'
    );
    check(
      season.teams.every((t) => t.players.every((p) => (p.twoWayGames ?? 0) <= 50)),
      'TW season count'
    );
    check(new Set(transactions.map((t) => t.id)).size === transactions.length, 'TW duplicate promotion');
    const endIds = allPlayers().map((p) => p.id);
    check(endIds.length === new Set(endIds).size, 'season roster duplicate');
    check(
      !season.freeAgents.some((v) => endIds.includes(v.careerId ?? v.rookieMeta?.careerId ?? v.id)),
      'season FA duplicate'
    );
    check(
      season.teams.every(
        (t) => t.payroll === t.deadCap + sum(t.players.filter((p) => !p.isTwoWay).map((p) => p.salary))
      ),
      'season payroll'
    );
    record.playoffClubs = [
      ...new Set(
        get()
          .playoffs.series.filter((v) => v.bestOf > 1)
          .flatMap((v) => [v.lowSeedId, v.highSeedId])
      ),
    ];
    record.ids = season.teams.map((t) => t.id);
    if (process.env.CHECK_ASSIGNMENT === '1')
      record.assignments = measureAssignments(season.teams, next - 1, check);
    record.affiliate = allPlayers()
      .concat(season.freeAgents)
      .filter((v) => v.gLeagueStats?.gp)
      .map((v) => [v.gLeagueStats.gp, v.gLeagueStats.mpg, v.gLeagueStats.ppg]);
    record.orders = season.teams.flatMap((t) => t.campBonuses ?? []).length;
    record.starterAges = played
      .filter((p) => p.starts >= 30)
      .map((s) => camp.find((v) => v.id === s.playerId)?.age ?? null)
      .filter(Boolean);
    record.exited = offRoster.length;
    record.waived = season.deadlineMarket.waiverWire.map((v) => v.status);
    record.service = camp
      .filter((p) => !p.isTwoWay)
      .map((p) => [
        p.age,
        p.ovr,
        p.serviceRecord?.total ?? p.rookieMeta?.yearsPro ?? null,
        ratio(p.salary, current.salaryCap),
        season.playerStats[p.id]?.min ?? 0,
        season.playerStats[p.id]?.pts ?? 0,
        /\bRS\b|2R-Exc/.test(p.contract),
        p.salary,
      ]);
    const assets = season.teams.flatMap((t) => t.picks.ledger.assets);
    check(
      assets.length === 420 &&
        new Set(assets.map((a) => a.id)).size === 420 &&
        assets.every((a) => a.year >= next && a.year < next + 7),
      'seven-year picks'
    );
    check(
      record.affiliate.every((a) => a[0] <= 50 && a[1] > 0 && a[1] <= 36),
      'affiliate ledger'
    );
    check(
      season.teams.every(
        (t) => !t.hardCap || apronTotal(t) <= current[t.hardCap === '1st' ? 'firstApron' : 'secondApron']
      ),
      'regular hard cap'
    );
    if (process.env.CHECK_APRON === '1') {
      check(season.teams.every(t=> (t.finance?.year ?? 2026) === next-1), '정규 시즌 장부 연도');
      check(record.apron.opening >= record.apron.closing && record.apron.closing >= 0, '기존 성과 보너스 증가');
      if (i === 0) check(record.apron.opening === 43429384, '첫 시즌 에이프런 추가액');
      if (i >= 6) check(record.apron.opening === 0, '종료된 성과 보너스 잔존');
      for (const t of season.teams) {
        const usage = t.finance?.usage;
        if (usage?.taxMleUsed) check(!usage.nonTaxMleUsed && usage.taxMleUsed <= current.taxMle && !!t.hardCap, t.id+' 납세 MLE');
        if (usage?.nonTaxMleUsed) check(apronTotal(t) <= current.firstApron && !!t.hardCap, t.id+' 비납세 MLE');
      }
    }
    record.hardship = played.filter((p) => p.playerId.startsWith('hardship-')).reduce((a, p) => a + p.gp, 0);
    record.positions = ['PG', 'SG', 'SF', 'PF', 'C'].map((pos) => {
      const group = camp.filter((p) => p.pos.split('/')[0] === pos);
      return {
        pos,
        n: group.length,
        gp: sum(group.map((v) => season.playerStats[v.id]?.gp ?? 0)),
        min: sum(group.map((v) => season.playerStats[v.id]?.min ?? 0)),
        shares: ratio(sum(group.map((v) => v.salary)), current.salaryCap),
      };
    });
    record.rookieMin = ratio(
      sum(
        camp
          .filter((p) => (p.rookieMeta?.entryYear ?? p.rookieMeta?.draftYear) === next - 1)
          .map((v) => season.playerStats[v.id]?.min ?? 0)
      ),
      mins
    );
    record.appearances = camp.map((p) => [
      p.age,
      p.ovr,
      season.playerStats[p.id]?.gp ?? 0,
      season.playerStats[p.id]?.min ?? 0,
      ratio(p.salary, current.salaryCap),
    ]);
    record.moved = allPlayers().filter(
      (p) =>
        fromTeam.has(p.id) &&
        !season.teams.find((t) => t.id === fromTeam.get(p.id))?.players.some((v) => v.id === p.id)
    ).length;
  }
  check(!!record.champion, 'finals');
  await get().startDraftLottery();
  await get().simRestOfDraft();
  const draft = get().offseason;
  if (draft?.stage !== 'udfa_tw')
    throw Error('draft ' + get().currentDate + ' ' + JSON.stringify(get().toast));
  record.picks = draft.selections.length;
  if (draft.lottery?.some(v => v.group)) {
    const field = draft.lottery;
    const inOrder = [...field].sort((a,b) => a.rawFinish-b.rawFinish);
    const where = (id, round) => draft.pickSlots.find(s => s.originalTeamId===id && s.round===round);
    const floor = field.filter(v => v.group==='floor');
    check(field.length===16 && new Set(field.map(v=>v.id)).size===16 && sum(field.map(v=>v.weight))===37, '로터리 참가');
    check(floor.length===3 && floor.every(v => v.demoted || v.rawFinish<=12), '로터리 하위 세 팀');
    check(inOrder.every((v,i)=>v.rawFinish===i+1&&(v.demoted || v.rawFinish>=v.earliest)&&!v.provisional), '추첨 금지 순번');
    check(Math.abs(sum(field.map(v=>v.firstWeight))-1000)<1e-5,'1순위 확률 합');
    check(field.every(v => where(v.id,2)?.pickNumber===v.second && (v.finish>16 || v.second===47-v.finish)), '2라운드 역순');
    check(field.every(v=>!where(v.id,1) || where(v.id,1).pickNumber===v.finish), '원픽 순번');
    record.lottery = {
      field: inOrder.map(v=>[v.id,v.group,v.earliest,v.finish,v.firstWeight,!!v.demoted]),
      owner: where(inOrder[0].id,1)?.ownerTeamId??null,
      protected: field.filter(v=>v.earliest>1).length,
      last: field.filter(v=>v.rawFinish!==v.finish).length,
      demoted: field.filter(v=>v.demoted).length
    };
  }
  const board = get().scouting?.world;
  if (board) {
    const games = board.fixtures.filter((v) => v.result);
    const held=Object.values(board.members).filter(a=>a.stage==='rights');
    const returns=get().upcomingDraftClass.filter(p=>p.reentry);
    const activeRights=get().teams.flatMap(t=>(t.draftRights??[]).map(r=>({owner:t.id,r})));
    for (const a of held) {
      const id=a.player.id;
      const right=activeRights.find(v=>v.owner===a.rightsClub && v.r.prospect.id===id)?.r;
      const line=right?.reports.find(v=>v.year===next);
      const boxes=games.flatMap(f=>f.reserves?.[id]?.[0]?[f.reserves[id]]:[]);
      const b=a.stats;
      check(line && line.gp===boxes.length && b.gp===line.gp && b.min===line.totalMin &&
        line.missed===b.missed && line.club===board.clubs[a.club].name &&
        line.points===Math.round(10*b.pts/Math.max(1,b.gp))/10 &&
        b.min===sum(boxes.map(r=>r[0])) && b.pts===sum(boxes.map(r=>r[1])) &&
        right.prospect.age===a.player.age && right.prospect.potential===a.player.potential,
        '해외 경기와 평가 불일치 '+id);
    }
    for(const p of returns) {
      const observations = board.history[p.id].years;
      const recent=observations.slice(-4);
      check(recent.length===4 && recent.every((v,i)=>v.age===p.age-4+i && v.year===next-4+i &&
        (!i || v.stage==='rights')), '해외 보유 시즌 공백 '+p.id);
      const who=alumni.get(p.id);
      if(who) {
        who.reentryYear=next;
        who.reentryPick=draft.selections.find(d=>d.prospect.id===p.id)?.pickNumber ?? 0;
      }
    }
    record.amateur = {
      heldCount:held.length,
      heldPlayed:held.filter(a=>a.stats.gp).length,
      heldGames:sum(held.map(a=>a.stats.gp)),
      heldMinutes:sum(held.map(a=>a.stats.min)),
      heldPoints:sum(held.map(a=>a.stats.pts)),
      heldMissed:sum(held.map(a=>a.stats.missed)),
      reentry:returns.length,
      selectedAgain:draft.selections.filter(d=>d.prospect.reentry).length,
      games: games.length,
      clubs: Object.keys(board.clubs).length,
      champions: board.champions.length,
      members: Object.keys(board.members).length,
      transfers: board.events.filter((e) => ['편입', '이적', '임대'].includes(e.kind)).length,
      withdrawn: board.events.filter((e) => e.kind === '철회').length,
      early: board.events.filter((e) => e.kind === '조기 참가').length,
      replay: board.events.filter((e) => e.kind === '재도전').length,
      drafted: draft.selections.map(({ prospect: p }) => [p.age, p.ovr]),
    };
    check(games.length === board.fixtures.length && board.champions.length === 7, '독립 리그 종료');
    check(
      games.every((v) => v.result.home !== v.result.away && v.result.home > 0 && v.result.away > 0),
      '독립 리그 점수'
    );
    const names = Object.values(board.clubs).flatMap((c) => c.roster);
    check(
      new Set(names).size === names.length && names.length === Object.keys(board.members).length,
      '유망주 중복 등록'
    );
    const chosen = new Set(draft.selections.map((d) => d.prospect.id));
    check(!board.events.some((e) => e.kind === '철회' && chosen.has(e.id)), '참가 철회 뒤 지명');
  }
  check(
    [59, 60].includes(record.picks) &&
      record.picks === draft.pickSlots.length &&
      new Set(draft.selections.map((s) => s.prospect.id)).size === record.picks,
    'picks'
  );
  if (i === 0) {
    const add = (p, pick, contract) => {
      if (alumni.has(p.id)) throw Error('duplicate in sample ' + p.id);
      alumni.set(p.id, {
        key: p.id,
        pick,
        contract,
        ovr: p.ovr,
        pos: p.pos,
        history: [],
        gp: 0,
        min: 0,
        starts15: 0,
        injuries: 0,
        missed: 0,
        totalSalary: 0,
        totalShares: 0,
      });
    };
    for (const s of draft.selections) add(s.prospect, s.pickNumber, s.contractType);
    for (const p of draft.availableProspects) add(p, 61, 'undrafted');
  }
  await get().startNextSeason();
  const s = get();
  if (s.seasonStartYear !== next || s.offseason)
    throw Error('camp ' + s.currentDate + ' ' + JSON.stringify(s.toast));
  const players = allPlayers();
  const ids = new Set(players.map((p) => p.id));
  if (measured) {
    const market = s.freeAgents.map((p) => p.careerId ?? p.rookieMeta?.careerId ?? p.id);
    check(new Set(market).size === market.length, 'duplicate free agent');
    check(
      record.picks ===
        60 -
          season.teams.flatMap((t) => t.picks.ledger.assets).filter((a) => a.year === next && a.forfeit)
            .length,
      'forfeitures'
    );
    if (season.playoffs.apronAtClose) {
      const final = season.teams.filter((t) => apronTotal(t) > current.secondApron).map((t) => t.id);
      check(final.join() === season.playoffs.apronAtClose.join(), '정규 시즌 마지막 날 2차 에이프런');
      check(
        s.teams.every((t) => {
          const history = [...(t.finance.priorTax ?? []), ...t.finance.history];
          const repeated =
            history.filter((h) => h.year >= next - 5 && h.year < next - 1 && h.tax > 0).length >= 3;
          const ledger = t.picks.ledger;
          const locked = ledger.freeze ?? [];
          return (
            t.finance.history.at(-1).repeater === repeated &&
            locked.some((f) => f.year === next + 7) === final.includes(t.id) &&
            locked.every(
              (f) =>
                !!f.last === f.over >= 2 &&
                f.under < 3 &&
                ledger.assets.some((a) => a.id === t.id + ':' + f.year + ':1' && a.frozen)
            )
          );
        }),
        '반복 납부 및 동결 이력'
      );
      const locks = s.teams.flatMap((t) => t.picks.ledger.freeze ?? []);
      record.freezes = { total: locks.length, last: locks.filter((f) => f.last).length };
      if (i === 0)
        check(
          s.teams
            .filter((t) => t.finance.history.at(-1).repeater)
            .map((t) => t.id)
            .sort()
            .join() === 'BOS,DEN,GSW,LAC,LAL,MIL,PHX',
          '개막 반복 납부'
        );
    }
    const cash = sum(s.teams.map((t) => t.finance.history.at(-1).affiliateBonus ?? 0));
    check(cash === record.orders * 75000, 'affiliate bonus');
    record.fiscal = s.teams.map((t) => {
      const h = t.finance.history.at(-1);
      return [h.net, h.revenue, h.tax, h.deadCap, h.floor, h.distribution, h.repeater];
    });
    check(
      record.fiscal.every((r) => r.slice(0, 6).every(Number.isFinite)),
      'fiscal numbers'
    );
  }
  check(ids.size === players.length, 'duplicate roster');
  check(!s.freeAgents.some((v) => ids.has(v.careerId ?? v.id)), 'duplicate market');
  check(
    s.teams.every((t) =>
      t.players.every((p) => p.ovr >= 25 && p.ovr <= 99 && Number.isFinite(p.salary) && p.salary >= 0)
    ),
    'player data'
  );
  for (const t of s.teams) {
    const n = t.players.filter((p) => !p.isTwoWay).length;
    check(
      n >= 14 && n <= 15 && t.players.length - n <= 3,
      t.id + ' slots ' + n + '/' + (t.players.length - n)
    );
    check(
      !t.hardCap || apronTotal(t) <= s.cba[t.hardCap === '1st' ? 'firstApron' : 'secondApron'],
      t.id + ' hard cap ' + apronTotal(t)
    );
    check(
      t.payroll === sum(t.players.filter((p) => !p.isTwoWay).map((p) => p.salary)) + t.deadCap,
      t.id + ' payroll'
    );
    check(t.finance?.history.filter((v) => v.year === next - 1).length === 1, t.id + ' fiscal');
  }
  if (measured) {
    const old = get().seasonHistory.find((v) => v.seasonStartYear === next - 1);
    if (old?.retirements) {
      record.retireAges = old.retirements.map((v) => v.age);
      record.medicalExits = old.retirements.filter((v) => v.medical).length;
      check(!old.retirements.some((v) => ids.has(v.id)), 'retirement');
    }
    const before = new Map(camp.map((p) => [p.id, p]));
    const returning = players.filter((p) => before.has(p.id));
    check(
      returning.every((p) => p.age === before.get(p.id).age + 1),
      'age rollover'
    );
    check(
      returning.every((p) => p.ovr <= before.get(p.id).ovr + 8),
      'growth ceiling'
    );
    check(
      returning.every(
        (p) => !p.rookieMeta || p.rookieMeta.trueCeiling === before.get(p.id).rookieMeta?.trueCeiling
      ),
      'hidden potential'
    );
    const currentIds = players.flatMap((p) => (p.rookieMeta?.prospectId ? [p.rookieMeta.prospectId] : []));
    const rights = s.teams.flatMap((t) => (t.draftRights ?? []).map((v) => v.prospect.id));
    const poolIds = [...currentIds, ...rights, ...s.upcomingDraftClass.map((p) => p.id)];
    check(new Set(poolIds).size === poolIds.length, 'duplicate prospect ID');
    record.growth = returning.map((p) => [p.age - 1, p.ovr - before.get(p.id).ovr]);
    if (process.env.CHECK_EXPERIENCE === '1') {
      const finalRoster = new Map([...season.teams.flatMap((t) => t.players), ...offRoster].map((p) => [p.id, p]));
      record.experience = returning.map((p) => {
        const old = before.get(p.id);
        const line = season.playerStats[p.id];
        const end = finalRoster.get(p.id);
        return [
          old.age,
          p.ovr - old.ovr,
          line?.gp ?? 0,
          line?.min ?? 0,
          end?.gLeagueStats?.gp ?? 0,
          end?.availability?.year === next - 1 ? end.availability.missed : 0,
          old.rookieMeta?.debut ? next - (old.rookieMeta.entryYear ?? old.rookieMeta.draftYear) : 0,
          old.ovr,
          old.rookieMeta?.trueCeiling ?? 0,
          Number(!!old.isTwoWay),
        ];
      });
      check(record.experience.every((row) => row.every(Number.isInteger)), '선수별 결산 입력 누락');
    }
    record.freeStars = season.freeAgents.filter((p) => p.ovr >= 90).length;
    record.topMarket = season.freeAgents
      .filter((p) => p.ovr >= 88)
      .map((p) => [p.age, p.ovr, ratio(p.askingSalary, current.salaryCap), p.unsignedYears ?? 0]);
    record.maxStars = camp.filter((p) => p.ovr >= 90 && p.salary >= current.salaryCap * 0.24).length;
    record.returning = returning.length;
    record.yearsOver40 = camp.filter((p) => p.age >= 40).length;
    if ([1, 3, 5, 10].includes(i)) {
      const review = s.scouting.archive.find((v) => v.year === 2027).reviews.find((v) => v.year === i);
      check(!!review?.bands, 'cohort review');
      const nba = players.filter(
        (p) => p.rookieMeta?.draftYear === 2027 && p.rookieMeta?.draftPick <= 60
      ).length;
      check(
        nba === sum((review?.bands ?? []).filter((v) => v.lo <= 60).map((v) => v.active)),
        'alumni count'
      );
    }
  }
  const proCareers = Object.values(s.careerStats).filter((p) => p.prospectId);
  if (proCareers.some((p) => p.route)) {
    const routes = proCareers.flatMap((p) => p.route ?? []);
    check(
      proCareers.every((p) => {
        const rows = p.route ?? [];
        return (
          rows.length === new Set(rows.map((v) => v.year)).size &&
          sum(rows.map((v) => v.gp)) === p.gp &&
          sum(rows.map((v) => v.points)) === p.pts &&
          sum(rows.map((v) => v.minutes)) === p.minutes
        );
      }),
      '프로 진로 통산 불일치'
    );
    record.journey = {
      proCareers: proCareers.length,
      seasons: routes.length,
      moved: routes.filter((r) => r.teams.length > 1).length,
    };
  }
  record.retired = Object.values(s.careerStats).filter((p) => p.retiredSeason).length;
  record.net = s.teams.map((t) => ratio(t.finance.history.at(-1).net, current.salaryCap));
  record.campCount = players.length;
  if (s.jobs) {
    const j = s.jobs;
    if(process.env.CHECK_TRADE_TENURE==='1')record.trading=verifyTradeCredit(s,check);
    if(trackGrowth) record.developed=trackGrowth(s,next,check);
    const fresh = j.events.filter((e) => Number(e.id.split('/').at(-1)) > firstSerial);
    const employees = new Set();
    for (const club of s.teams) {
      const post = j.posts[club.id];
      for (const role of ['gm', 'coach']) {
        const person = post[role];
        if (!person) {
          check(post[role + 'Due'] > s.currentDate, '대행 만료 ' + club.id + ' ' + role);
          continue;
        }
        check(
          !employees.has(person) &&
            j.people[person].club === club.id &&
            !j.people[person].retired &&
            club[role].personId === person,
          '중복 고용 ' + club.id
        );
        employees.add(person);
      }
      check(
        j.debts.filter((v) => v.club === club.id && v.end >= j.year).reduce((a, v) => a + v.annual, 0) ===
          (club.staffGuarantee ?? 0),
        '해임 보장액 ' + club.id
      );
    }
    check(employees.size === Object.values(j.people).filter((p) => p.club).length, '이중 재직');
    check(j.people[j.user].club === club, '고정 단장 소속');
    check(new Set(s.wire.cards.map((v) => v.id)).size === s.wire.cards.length, '중복 기사');
    check(!s.wire.cards.some((v) => v.date > s.currentDate || (v.scope && v.scope !== club)), '비공개 기사');
    const assets = s.teams.flatMap((t) => t.picks.ledger.assets);
    check(assets.length === 420 && new Set(assets.map((a) => a.id)).size === 420, '원픽 중복 또는 누락');
    const counts = (role) => {
      const rows = fresh.filter((e) => e.role === role);
      const hires = rows.filter((e) => e.kind === '선임' || e.kind === '복귀');
      return {
        fired: rows.filter((e) => e.kind === '해임').length,
        hires: hires.length,
        reemployed: hires.filter((e) => j.people[e.person].terms.some((t) => t.end && t.end <= e.date))
          .length,
        retired: rows.filter((e) => e.kind === '은퇴').length,
        returning: rows.filter((e) => e.kind === '복귀').length,
      };
    };
    record.jobs = { gm: counts('gm'), coach: counts('coach'), news: s.wire.cards.length };
    const members=Object.values(s.scouting.world.members);
    const held=members.filter(a=>a.stage==='rights');
    const rightsNow=s.teams.flatMap(t=>(t.draftRights??[]).map(r=>({owner:t.id,r})));
    check(held.length===rightsNow.length && rightsNow.every(({owner,r})=>{
      const a=s.scouting.world.members[r.prospect.id];
      return a?.stage==='rights' && a.rightsClub===owner && a.rightsYear===r.year &&
        !a.year && !s.scouting.reports[r.prospect.id] && !s.scouting.bigBoardIds.includes(r.prospect.id);
    }), '지명권 보유 선수 등록 불일치');
    const candidates = members.filter(a=>a.stage!=='rights').map(a=>a.player.id);
    const drafted = new Set(draft.selections.map((d) => d.prospect.id));
    check(!candidates.some((id) => drafted.has(id)), '이미 지명된 유망주 재등록');
  }
  result.years.push(record);
  snapshot(i);
}
if (backup) {
  const save = get().exportCurrentSave();
  if (!save) throw Error('캠프 내보내기 실패');
  writeFileSync(backup, save);
}
result.cohort = [...alumni.values()];
const json = JSON.stringify(result);
if (out) writeFileSync(out, json + '\n');
else console.log(json);
console.error(
  mode,
  seedArg,
  club,
  result.years.length,
  'seasons',
  result.failures.length,
  'warnings',
  result.failures.slice(0, 3)
);
