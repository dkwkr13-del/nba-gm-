import { describe, it, expect } from 'vitest';
import data from '../../data/leagueData.json';
import { getAvailableRotation } from '../rotation';
import { planMinutes } from '../rotationMinutes';
import { createLiveMatchSession, liveMatchToGameResult, simLiveToEnd } from '../liveMatchEngine';
import { addDaysIso } from '../../utils/format';
import type { LeagueDataFile, Team } from '../../types/game';

const setup = (n = 0) => {
  const team = structuredClone((data as unknown as LeagueDataFile).teams[n]);
  team.players = team.players
    .filter((p) => !p.isTwoWay)
    .slice(0, 11)
    .map((p, i) => ({ ...p, ovr: 84 - i, age: 28, injury: null }));
  team.starterIds = team.players.slice(0, 5).map((p) => p.id);
  team.wins = 22;
  team.losses = 18;
  return team;
};
const dates = Array.from({ length: 82 }, (_, i) => addDaysIso('2027-10-20', 2 * i));
const automatic = (t: Team, date: string, back = false) => getAvailableRotation(t, back, false, date);
describe('정규시즌 자동 교체 인원', () => {
  it('백투백과 팀 성적에 따라 11번째 정규 계약 선수가 벤치에서 준비한다', () => {
    const t = setup();
    const deep = (team: Team, back = false) => dates.filter((d) => automatic(team, d, back).length === 11);
    const days = deep(t);
    expect(days.length).toBeGreaterThan(38);
    expect(days.length).toBeLessThan(78);
    expect(deep(t, true).length).toBeGreaterThan(days.length);
    expect(deep({ ...t, wins: 12, losses: 30 }).length).toBeGreaterThan(days.length);
    for (const day of days) {
      const lineup = automatic(t, day);
      expect(lineup).toEqual(automatic(t, day));
      expect(new Set(lineup.map((p) => p.id)).size).toBe(11);
      expect(lineup.slice(0, 5).map((p) => p.id)).toEqual(t.starterIds);
      const goals = planMinutes(t, lineup);
      expect(goals.reduce((n, m) => n + m, 0)).toBe(240);
      expect(goals.at(-1)).toBeGreaterThanOrEqual(4);
    }
  });
  it('사용자 지시, 부상, 투웨이, G리그 배정과 컵 토너먼트·플레이오프를 구분한다', () => {
    const t = setup();
    const d = dates.find((day) => automatic(t, day).length === 11);
    expect(d).toBeTruthy();
    const id = t.players[10].id;
    for (const mask of [
      { injury: { gamesOut: 2 } },
      { gLeagueAssigned: true },
      { isTwoWay: true, twoWayGames: 50 },
      { loadManagement: 'rest_next' },
      { ovr: 54 },
    ]) {
      const next = structuredClone(t);
      Object.assign(next.players[10], mask);
      expect(automatic(next, d!)).toHaveLength(10);
    }
    const user = { ...t, minutePlan: { [id]: 23 } };
    expect(automatic(user, d!)).toHaveLength(10);
    expect(automatic(user, d!).some((p) => p.id === id)).toBe(true);
    expect(getAvailableRotation(t, false, true, d!)).toHaveLength(9);
    expect(getAvailableRotation(t, false, true, d!, true)).toHaveLength(10);
    expect(getAvailableRotation(t, false, false, d!, false, true)).toHaveLength(10);
  });
  it('실제 경기에 11번째 선수의 짧은 출전이 기록된다', () => {
    const homeTeam = setup(),
      awayTeam = setup(1);
    const day = dates.find((d) => automatic(homeTeam, d).length === 11);
    expect(day).toBeTruthy();
    const live = createLiveMatchSession({
      homeTeam,
      awayTeam,
      userTeamId: homeTeam.id,
      date: day!,
      gameId: 'depth-test',
      seed: 91,
      isPlayoff: false,
      mode: 'schedule',
      isPreseason: false,
      countsForStandings: true,
    });
    expect(live.homePlayers).toHaveLength(11);
    const result = liveMatchToGameResult(simLiveToEnd(live));
    expect(result.homeBox.find((p) => p.playerId === homeTeam.players[10].id)?.min).toBeGreaterThan(0);
  });
});
