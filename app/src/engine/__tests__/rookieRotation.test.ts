import { expect, it, vi } from 'vitest';
import data from '../../data/leagueData.json';
import type { LeagueDataFile, Team } from '../../types/game';
import { getAvailableRotation } from '../rotation';
import { createLiveMatchSession, liveMatchToGameResult, simLiveToEnd } from '../liveMatchEngine';
import { simulateMatch } from '../matchEngine';
import { generateClass } from '../draftClass';
import { prospectToPlayer, rolloverToNextSeason } from '../offseasonEngine';
import { addDaysIso } from '../../utils/format';

const { teams, cba } = data as unknown as LeagueDataFile;
const club = teams[0];
const regular = club.players
  .filter((p) => !p.isTwoWay)
  .slice(0, 10)
  .map((p) => ({ ...p, injury: null, ovr: 78 }));
const tw = prospectToPlayer(
  { ...generateClass(2027, 'opportunity')[20], ovr: 72 },
  club.abbr,
  43,
  2027,
  cba.twoWaySalary,
  'two_way'
);
const home: Team = {
  ...club,
  wins: 7,
  losses: 19,
  starterIds: regular.slice(0, 5).map((v) => v.id),
  players: [...regular, tw],
};
const dates = Array.from({ length: 82 }, (_, i) => addDaysIso('2027-10-21', 2 * i));
const selected = (team: Team, date: string) =>
  getAvailableRotation(team, false, false, date).some((p) => p.id === tw.id);

it('코치가 지정 선발을 지키며 일부 경기에서만 하위 신인을 벤치에 넣는다', () => {
  const days = dates.filter((d) => selected(home, d));
  expect(days.length).toBeGreaterThan(10);
  expect(days.length).toBeLessThan(60);
  expect(days.length).toBeGreaterThan(
    dates.filter((d) => selected({ ...home, wins: 20, losses: 6 }, d)).length
  );
  const nine = regular.slice(0, 9).map((p) => p.id);
  for (const day of days) {
    const first = getAvailableRotation(home, false, false, day);
    expect(first.slice(0, 9).map((p) => p.id)).toEqual(nine);
    expect(getAvailableRotation(home, false, false, day)).toEqual(first);
  }
  for (const patch of [
    { gLeagueAssigned: true },
    { loadManagement: 'rest_next' as const },
    { twoWayGames: 50 },
  ]) {
    const unavailable = { ...home, players: [...regular, { ...tw, ...patch }] };
    expect(dates.some((d) => selected(unavailable, d))).toBe(false);
  }
});

it('10번째 정규 선수보다 준비도가 낮은 투웨이는 G리그 실전 뒤에 시험하고 결원이나 직접 지시를 우선한다', () => {
  const reserve = { ...tw, ovr: 69 };
  const line = { gp: 12, mpg: 28, ppg: 15, rpg: 3, apg: 3, nbaAdjPpg: 9, fgPct: 0.47 };
  const roster = (stats?: typeof line) => ({
    ...home,
    players: [...regular, { ...reserve, gLeagueStats: stats }],
  });
  expect(dates.some((d) => selected(roster(), d))).toBe(false);
  expect(dates.some((d) => selected(roster({ ...line, gp: 11 }), d))).toBe(false);
  expect(dates.some((d) => selected(roster({ ...line, ppg: 13 }), d))).toBe(false);
  for (const production of [line, { ...line, ppg: 8, rpg: 9 }, { ...line, ppg: 8, apg: 7 }]) {
    const days = dates.filter((d) => selected(roster(production), d));
    expect(days.length).toBeGreaterThan(0);
    expect(days.length).toBeLessThan(60);
  }
  expect(selected({ ...roster(), minutePlan: { [tw.id]: 14 } }, dates[0])).toBe(true);
  expect(selected({ ...roster(), players: [...regular.slice(0, 9), reserve] }, dates[0])).toBe(true);
  expect(
    dates.some((d) =>
      getAvailableRotation(roster(), false, false, d, false, true).some((p) => p.id === tw.id)
    )
  ).toBe(true);
});

it('투웨이 정규시즌 50경기와 플레이오프 출전 제한을 지키고 컵과 새 시즌은 구별한다', () => {
  const short = { ...home, players: [...regular.slice(0, 8), { ...tw, twoWayGames: 49 }] };
  expect(getAvailableRotation(short, false, false)).toHaveLength(9);
  expect(getAvailableRotation(short, false, true)).toHaveLength(8);
  expect(getAvailableRotation(short, false, true, dates[0], true)).toHaveLength(9);
  const limit = { ...short, players: [...regular.slice(0, 8), { ...tw, twoWayGames: 50 }] };
  expect(getAvailableRotation(limit, false, false)).toHaveLength(8);
  expect(getAvailableRotation(limit, false, true, dates[0], true)).toHaveLength(8);
  const next = rolloverToNextSeason([limit], [], cba, 2028);
  expect(next.teams[0].players.find((p) => p.id === tw.id)?.twoWayGames).toBe(0);
});

it('벤치 기용 시 빠른 경기와 라이브가 같은 포제션에서 실제 출전 기록을 남긴다', () => {
  const date = dates.find((d) => selected(home, d))!;
  const seed = () => {
    let k = 37;
    return () => (k = (1664525 * k + 1013904223) >>> 0) / 4294967296;
  };
  const random = vi.spyOn(Math, 'random');
  try {
    random.mockImplementation(seed());
    const result = simulateMatch('rookie', date, home, teams[1], false);
    random.mockImplementation(seed());
    const live = createLiveMatchSession({
      date,
      homeTeam: home,
      awayTeam: teams[1],
      gameId: 'rookie',
      userTeamId: home.id,
      mode: 'schedule',
      isPreseason: false,
      isPlayoff: false,
      countsForStandings: true,
    });
    const expected = liveMatchToGameResult(simLiveToEnd(live));
    expect(result.homeBox).toEqual(expected.homeBox);
    expect(result.homeBox.find((p) => p.name === tw.name)?.min).toBeGreaterThan(0);
    expect(result.homeBox.reduce((sum, p) => sum + p.min, 0)).toBeGreaterThanOrEqual(240);
  } finally {
    random.mockRestore();
  }
});
