/** 같은 팀·상대·시드에서 홈팀의 조건을 하나씩 바꿔 경기 단위 차이를 관측한다. */
import raw from '../src/data/leagueData.json';
import type { Team, TeamTactics, LeagueDataFile } from '../src/types/game';
import { createLiveMatchSession, simLiveToEnd, liveMatchToGameResult } from '../src/engine/liveMatchEngine';
import { ensureTeamStaff } from '../src/engine/frontOfficeEngine';
import { preparePlayer } from '../src/engine/playerGrowth';
import { addDaysIso } from '../src/utils/format';

const n = Number(process.argv[2] ?? 900),
  seed = Number(process.argv[3] ?? 3223);
if (!Number.isInteger(n) || n < 30 || n % 30 || !Number.isInteger(seed))
  throw new Error('구단별 동수의 30경기 단위로 지정하세요');
const teams = (raw as unknown as LeagueDataFile).teams.map((t) =>
  ensureTeamStaff({
    ...t,
    wins: 0,
    losses: 0,
    players: t.players.map((p) => preparePlayer({ ...p, injury: null, loadManagement: 'normal' })),
  })
);
const standard: TeamTactics = { offense: 'balanced', defense: 'man', pace: 'normal' };
const cases: Record<string, Partial<TeamTactics>> = {
  control: {},
  motion: { offense: 'motion' },
  paint: { offense: 'paint_attack' },
  space: { offense: 'pace_space' },
  press: { defense: 'press' },
  drop: { defense: 'drop' },
  switch: { defense: 'switch_all' },
  fast: { pace: 'fast' },
  slow: { pace: 'slow' },
  stack: { offense: 'motion', defense: 'press' },
  screen: { offense: 'pace_space', defense: 'switch_all' },
  plan: {},
  young: {},
  coach: {},
};
const average = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const num = (v: number) => Number(v.toFixed(3));
function simulate(i: number, condition: string) {
  const a = (i + seed) % 30,
    b = (a + 1 + ((Math.floor(i / 30) * 5 + seed) % 29)) % 30;
  const home: Team = { ...teams[a], tactics: { ...standard, ...cases[condition] } };
  const away = teams[b],
    date = addDaysIso('2026-10-21', i % 163);
  const standardPlayers = home.players.filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr);
  const vet = standardPlayers[0],
    young = standardPlayers[9];
  if (condition === 'plan') home.minutePlan = { [vet.id]: 22, [young.id]: 26 };
  if (condition === 'young') home.starterIds = [young, ...standardPlayers.slice(1, 5)].map((p) => p.id);
  if (condition === 'coach') home.coach = { ...home.coach, archetype: 'Offensive Guru' };
  const x = createLiveMatchSession({
    gameId: 'paired-' + i,
    date,
    seed: (seed + i * 104729) >>> 0,
    userTeamId: home.id,
    homeTeam: home,
    awayTeam: away,
    mode: 'schedule',
    isPreseason: false,
    isPlayoff: false,
    countsForStandings: true,
  });
  const game = liveMatchToGameResult(simLiveToEnd(x));
  const totals = (home: boolean, key: 'tpa' | 'tov' | 'fta' | 'ast' | 'fga') =>
    (home ? game.homeBox : game.awayBox).reduce((s, v) => s + (v[key] ?? 0), 0);
  const played = (id: string) => game.homeBox.find((p) => p.playerId === id)?.min ?? 0;
  return {
    win: 100 * Number(game.homeScore > game.awayScore),
    margin: game.homeScore - game.awayScore,
    pts: game.homeScore,
    allowed: game.awayScore,
    poss: (game.possessions ?? 0) / 2,
    tpa: totals(true, 'tpa'),
    fta: totals(true, 'fta'),
    ast: totals(true, 'ast'),
    lost: totals(true, 'tov'),
    forced: totals(false, 'tov'),
    vet: played(vet.id),
    young: played(young.id),
  };
}
const baseline = Array.from({ length: n }, (_, i) => simulate(i, 'control'));
const all = Object.entries(cases).map(([name, settings]) => {
  const gs = name === 'control' ? baseline : Array.from({ length: n }, (_, i) => simulate(i, name));
  const metrics = Object.keys(gs[0]) as (keyof (typeof gs)[0])[];
  const values = Object.fromEntries(metrics.map((k) => [k, num(average(gs.map((g) => g[k])))]));
  const diff = gs.map((g, i) => g.margin - baseline[i].margin);
  const mean = average(diff),
    se = Math.sqrt(average(diff.map((v) => (v - mean) ** 2)) / (n - 1));
  return { name, settings, values, delta: num(mean), lo: num(mean - 1.96 * se), hi: num(mean + 1.96 * se) };
});
console.log(JSON.stringify({ n, seed, games: n * all.length, all }));
