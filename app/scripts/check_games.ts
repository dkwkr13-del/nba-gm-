/** Repeatable live-engine audit. Run with npm run check:games -- <count> <seed>. */
import { cloneInitialTeams } from '../src/engine/openingReview';
import type { Team } from '../src/types/game';
import { createLiveMatchSession, liveMatchToGameResult, simLiveToEnd } from '../src/engine/liveMatchEngine';
import { ensureTeamStaff } from '../src/engine/frontOfficeEngine';
import { getAvailableRotation } from '../src/engine/rotation';
import { addDaysIso } from '../src/utils/format';
import { preparePlayer } from '../src/engine/playerGrowth';
const N = Number(process.argv[2] ?? 1230);
const seed = Number(process.argv[3] ?? 7001);
if (!Number.isSafeInteger(N) || N < 1 || !Number.isSafeInteger(seed))
  throw Error('Provide an integer sample size and seed');
const teams = cloneInitialTeams().map((v) =>
  ensureTeamStaff({
    ...v,
    wins: 0,
    losses: 0,
    players: v.players.map((p) => preparePlayer({ ...p, injury: null, loadManagement: 'normal' })),
  })
);
const sum = (a: number[]) => a.reduce((n, v) => n + v, 0);
const failures: string[] = [];
const kinds = ['regular', 'playoff', 'stress'] as const;
const report = { N, seed, failures, results: {} as Record<string, unknown> };
for (const kind of kinds) {
  const playoff = kind === 'playoff';
  const stress = kind === 'stress';
  const n = stress ? Math.min(N, 240) : N;
  const stats = {
    pts: 0,
    fgm: 0,
    fga: 0,
    tpa: 0,
    tpm: 0,
    ftm: 0,
    fta: 0,
    stl: 0,
    blk: 0,
    tov: 0,
    ast: 0,
    reb: 0,
    fouls: 0,
  };
  const calls: Record<string, number> = {};
  let ot = 0,
    multi = 0,
    fouled = 0,
    gapper = 0,
    extra = 0,
    restrict = 0,
    pos = 0,
    close = 0,
    homeWin = 0;
  for (let i = 0; i < n; i++) {
    const check = (okay: boolean, reason: string) => {
      if (!okay) failures.push(kind + ' ' + i + ' ' + reason);
    };
    const offset = Math.floor(i / teams.length);
    const a = (i + seed) % teams.length;
    const b = (a + 1 + ((offset * 5 + seed) % (teams.length - 1))) % teams.length;
    const home = stress ? structuredClone(teams[a]) : teams[a],
      away = teams[b];
    if (stress) {
      home.players = home.players.filter((p) => !p.isTwoWay);
      const protect = home.players[0];
      protect.loadManagement = 'minutes_cap';
      home.players[1].loadManagement = 'rest_next';
      for (const p of home.players.slice(2, 2 + (i % 9)))
        p.injury = { gamesOut: 1, status: '이탈', severity: 'managed', injury: '부상', team: home.id };
      if (i % 5 === 0) for (const p of home.players.slice(2)) p.minuteCapGames = 1;
    }
    const day = addDaysIso('2026-10-21', i % 163);
    const initial = createLiveMatchSession({
      gameId: 'qa-' + kind + '-' + i,
      date: day,
      seed: (seed + i * 104729) >>> 0,
      userTeamId: home.id,
      homeTeam: home,
      awayTeam: away,
      mode: playoff ? 'playoff' : 'schedule',
      isPreseason: false,
      isPlayoff: playoff,
      countsForStandings: !playoff,
    });
    const end = simLiveToEnd(initial);
    const game = liveMatchToGameResult(end);
    const charges = end.plays.flatMap((v) => (v.foul ? [v.foul] : []));
    const boxes = [...game.homeBox, ...game.awayBox];
    for (const c of charges) {
      const id = c.kind + '-' + c.attempts;
      calls[id] = (calls[id] ?? 0) + 1;
    }
    check(sum(boxes.map((p) => p.fouls ?? 0)) === charges.length, '개인 반칙 수');
    check(sum(boxes.map((p) => p.fta)) === sum(charges.map((c) => c.attempts)), '자유투 횟수');
    check(sum(boxes.map((p) => p.ftm)) === sum(charges.map((c) => c.made)), '자유투 성공 수');
    check(end.shots.length === sum(boxes.map((p) => p.fga)), '슛 차트와 박스의 시도 수');
    check(
      end.shots.filter((v) => v.made).length === sum(boxes.map((p) => p.fgm)),
      '슛 차트와 박스의 성공 수'
    );
    const ext = end.quarter - 4;
    const expected = 240 + 25 * ext;
    check(end.status === 'finished' && game.homeScore !== game.awayScore, 'unfinished');
    check(
      new Set([...game.homeBox, ...game.awayBox].map((v) => v.playerId)).size ===
        game.homeBox.length + game.awayBox.length,
      'duplicate player'
    );
    check(
      game.homeQuarters.length === game.awayQuarters.length && game.homeQuarters.length === end.quarter,
      'quarter count'
    );
    for (let period = 4; period < end.quarter; period++)
      check(
        sum(game.homeQuarters.slice(0, period)) === sum(game.awayQuarters.slice(0, period)),
        'OT without a tie'
      );
    ot += Number(ext > 0);
    multi += Number(ext > 1);
    pos += game.possessions ?? 0;
    gapper += Number(Math.abs(game.homeScore - game.awayScore) >= 20);
    homeWin += Number(game.homeScore > game.awayScore);
    close += Number(Math.abs(game.homeScore - game.awayScore) <= 5);
    function audit(t: Team, isHome: boolean) {
      const lines = isHome ? game.homeBox : game.awayBox;
      const score = isHome ? game.homeScore : game.awayScore;
      const periods = isHome ? game.homeQuarters : game.awayQuarters;
      const players = isHome ? end.homePlayers : end.awayPlayers;
      const eligible = new Set(getAvailableRotation(t, false, playoff, day).map((p) => p.id));
      check(lines.length >= 7, 'fewer than seven played');
      check(lines.filter((l) => l.started).length === 5, 'starters');
      check(sum(lines.map((v) => v.min)) === expected, 'minutes');
      check(sum(lines.map((v) => v.seconds ?? 0)) === expected * 60, 'seconds');
      check(sum(lines.map((v) => v.pts)) === score && sum(periods) === score, 'score');
      check(players.filter((p) => p.onCourt).length === 5, 'end lineup');
      for (const l of lines) {
        const p = players.find((v) => v.playerId === l.playerId)!;
        if (l.playerId.startsWith('hardship-')) extra++;
        else check(eligible.has(l.playerId), 'unavailable player ' + l.playerId);
        if (p.minuteLimit === 24) restrict++;
        if (p.fouls === 6) fouled++;
        check(p.fouls <= 6 && (!p.onCourt || p.fouls < 6), 'six fouls');
        check(
          l.min > 0 && l.min <= 42 + 5 * ext && (p.minuteLimit !== 24 || p.secondsPlayed <= 24 * 60),
          'player minute limit'
        );
        check(l.pts === 2 * l.fgm + l.tpm + l.ftm, 'point formula');
        check(
          l.fgm <= l.fga && l.tpm <= l.fgm && l.tpa <= l.fga && l.tpm <= l.tpa && l.ftm <= l.fta,
          'attempts'
        );
        for (const k of Object.keys(stats) as (keyof typeof stats)[]) {
          const value = l[k] ?? 0;
          check(Number.isInteger(value) && value >= 0, k);
          stats[k] += value;
        }
      }
    }
    audit(home, true);
    audit(away, false);
  }
  const avg = Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, +(v / (2 * n)).toFixed(3)]));
  report.results[kind] = {
    n,
    ...avg,
    calls,
    fg: stats.fgm / stats.fga,
    three: stats.tpm / stats.tpa,
    ft: stats.ftm / stats.fta,
    ot,
    multi,
    fouled,
    extra,
    restrict,
    homeWin,
    close,
    gapper,
    possessions: pos / (2 * n),
  };
}
console.log(JSON.stringify(report));
if (failures.length) process.exitCode = 1;
