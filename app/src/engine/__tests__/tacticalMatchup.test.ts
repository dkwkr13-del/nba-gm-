import { describe, expect, it } from 'vitest';
import type { LivePlayerState, TeamTactics, Team, LeagueDataFile } from '../../types/game';
import raw from '../../data/leagueData.json';
import { tacticalMatchup } from '../tacticalMatchup';
import {
  createLiveMatchSession,
  simLiveToEnd,
  updateLiveUserCoaching,
  liveMatchToGameResult,
} from '../liveMatchEngine';

const regular: TeamTactics = { offense: 'balanced', defense: 'man', pace: 'normal' };
const motion: TeamTactics = { ...regular, offense: 'motion' };
const press: TeamTactics = { ...regular, defense: 'press' };
const lineup = (value = 69, stamina = 89) =>
  Array.from(
    { length: 5 },
    () =>
      ({
        stamina,
        shotProfile: { pass: value, pace: value, perimeter: value, paint: value, motor: value },
      }) as LivePlayerState
  );
const fair = lineup();

describe('한 공격권에 한 번 적용되는 전술', () => {
  it('경기 시작 전과 첫 공격 직전의 전술 변경이 양 팀에서 동일한 결과를 낸다', () => {
    const [home, away] = (raw as unknown as LeagueDataFile).teams;
    const run = (homeTeam: Team, awayTeam: Team, userTeamId: string) =>
      createLiveMatchSession({
        homeTeam,
        awayTeam,
        userTeamId,
        seed: 1253,
        date: '2026-12-25',
        gameId: 'tactical',
        mode: 'schedule',
        isPlayoff: false,
        isPreseason: false,
        countsForStandings: true,
      });
    const tactics: TeamTactics = { defense: 'press', offense: 'motion', pace: 'slow' };
    for (const user of [home, away]) {
      const before = run(
        user === home ? { ...home, tactics } : home,
        user === away ? { ...away, tactics } : away,
        user.id
      );
      const first = run(home, away, user.id),
        changed = updateLiveUserCoaching(first, { tactics });
      expect(first.homeTactics).toEqual(regular);
      expect(first.awayTactics).toEqual(regular);
      expect(before.homeEdge).toEqual(changed.homeEdge);
      expect(liveMatchToGameResult(simLiveToEnd(before))).toEqual(
        liveMatchToGameResult(simLiveToEnd(changed))
      );
    }
  });
  it('패스가 뛰어난 선수는 모션과 압박 탈출에 유리하고 지친 압박은 뚫린 뒤 실점 위험이 커진다', () => {
    const weak = tacticalMatchup(motion, press, lineup(52), fair),
      strong = tacticalMatchup(motion, press, lineup(86), fair);
    const tired = tacticalMatchup(motion, press, lineup(86), lineup(69, 28));
    expect(strong.turnover).toBeLessThan(weak.turnover);
    expect(strong.assist).toBeGreaterThan(0);
    expect(strong.three).toBeGreaterThan(weak.three);
    expect(tired.turnover).toBeLessThan(strong.turnover);
    expect(tired.rim).toBeGreaterThan(strong.rim);
    expect(strong.defendLoad).toBeGreaterThan(1);
    expect(strong.foul).toBeGreaterThan(0);
  });
  it('드롭과 스위치는 서로 다른 구역을 내주며 선수 조합이 영향을 준다', () => {
    const drop: TeamTactics = { ...regular, defense: 'drop' };
    const basic = tacticalMatchup(regular, drop, fair, fair);
    const big = tacticalMatchup(regular, drop, fair, lineup(90));
    const quick = tacticalMatchup(regular, { ...regular, defense: 'switch_all' }, fair, lineup(90));
    expect(big.rim).toBeLessThan(basic.rim);
    expect(big.three).toBeGreaterThan(0);
    expect(big.mid).toBeGreaterThan(0);
    expect(quick.three).toBeLessThan(0);
    expect(quick.rim).toBeGreaterThan(0);
  });
  it('공격 방식과 속도를 별도로 조절하며 기본 설정에는 보정이 없다', () => {
    const base = tacticalMatchup(regular, regular, fair, fair);
    expect([base.rim, base.mid, base.three, base.seconds, base.turnover, base.assist]).toEqual([
      0, 0, 0, 0, 0, 0,
    ]);
    const space = tacticalMatchup({ ...regular, offense: 'pace_space', pace: 'slow' }, regular, fair, fair);
    const paint = tacticalMatchup({ ...regular, offense: 'paint_attack', pace: 'fast' }, regular, fair, fair);
    expect(space.threeFrequency).toBeGreaterThan(0);
    expect(space.seconds).toBeGreaterThan(0);
    expect(paint.threeFrequency).toBeLessThan(0);
    expect(paint.rimFrequency).toBeGreaterThan(0);
    expect(paint.foul).toBeGreaterThan(0);
    expect(paint.seconds).toBeLessThan(0);
  });
});
