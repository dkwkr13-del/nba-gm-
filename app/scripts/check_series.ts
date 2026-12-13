/** 이전 시리즈 정보 없이도 적용할 수 있는 수동 집중 수비를 같은 시드·로스터에서 비교한다. */
import raw from '../src/data/leagueData.json';
import type { Team, LeagueDataFile, LiveMatchState, PlayoffSeries } from '../src/types/game';
import { createLiveMatchSession, simLiveToEnd, updateLiveUserCoaching } from '../src/engine/liveMatchEngine';
import { studySeries } from '../src/engine/seriesDefense';
import { ensureTeamStaff } from '../src/engine/frontOfficeEngine';
import { preparePlayer } from '../src/engine/playerGrowth';
import { addDaysIso } from '../src/utils/format';

const n = Number(process.argv[2] ?? 1800),
  seed = Number(process.argv[3] ?? 6731);
if (!Number.isInteger(n) || n < 30 || n % 30 || !Number.isInteger(seed))
  throw Error('30경기 단위로 지정하세요.');
const teams = (raw as unknown as LeagueDataFile).teams.map((t) =>
  ensureTeamStaff({
    ...t,
    wins: 0,
    losses: 0,
    players: t.players.map((p) => preparePlayer({ ...p, injury: null, loadManagement: 'normal' })),
  })
);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
function measure(live: LiveMatchState, target: string) {
  const g = simLiveToEnd(live);
  const star = g.awayPlayers.find((p) => p.playerId === target)!;
  return {
    score: star.pts,
    shots: star.fga,
    passes: star.ast,
    other: g.awayScore - star.pts,
    allowed: g.awayScore,
    margin: g.homeScore - g.awayScore,
    won: 100 * Number(g.homeScore > g.awayScore),
    stamina: mean(g.homePlayers.slice(0, 5).map((p) => p.stamina)),
    active: g.seriesPlan!.clubs[g.homeTeamId].pressures,
  };
}
function run(i: number) {
  const a = (seed + i) % 30,
    b = (a + 1 + ((Math.floor(i / 30) * 5 + seed) % 29)) % 30;
  const home: Team = teams[a],
    away = teams[b];
  const live = createLiveMatchSession({
    gameId: 'sample-' + i,
    homeTeam: home,
    awayTeam: away,
    mode: 'playoff',
    date: addDaysIso('2027-04-16', i % 48),
    seed: (seed + 104729 * i) >>> 0,
    isPreseason: false,
    isPlayoff: true,
    countsForStandings: false,
    userTeamId: home.id,
  });
  const series: PlayoffSeries = {
    round: 1,
    label: '검증',
    id: 's',
    bestOf: 7,
    conference: 'West',
    highSeedNum: 1,
    lowSeedNum: 8,
    highSeedId: home.id,
    lowSeedId: away.id,
    highWins: 0,
    lowWins: 0,
    games: [],
    winnerId: null,
  };
  live.seriesPlan = studySeries(live, series);
  const target = live.awayPlayers.slice(0, 5).sort((x, y) => y.ratings.off - x.ratings.off)[0].playerId;
  return [measure(live, target), measure(updateLiveUserCoaching(live, { deny: target }), target)];
}
const rows = Array.from({ length: n }, (_, i) => run(i));
const round = (n: number) => Number(n.toFixed(4));
const result = Object.fromEntries(
  (Object.keys(rows[0][0]) as (keyof ReturnType<typeof measure>)[]).map((k) => {
    const base = mean(rows.map((r) => r[0][k])),
      lock = mean(rows.map((r) => r[1][k]));
    const delta = lock - base;
    const se = Math.sqrt(mean(rows.map(([a, b]) => (b[k] - a[k] - delta) ** 2)) / (n - 1));
    return [
      k,
      {
        base: round(base),
        lock: round(lock),
        delta: round(delta),
        lo: round(delta - 1.96 * se),
        hi: round(delta + 1.96 * se),
      },
    ];
  })
);
console.log(JSON.stringify({ n, seed, games: n * 2, result }));
