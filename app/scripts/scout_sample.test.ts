import { describe, it, expect } from 'vitest';
import league from '../src/data/leagueData.json';
import type { LeagueDataFile, ProspectGame } from '../src/types/game';
import { createInitialScoutingState } from '../src/engine/scoutingEngine';
import { readBoard } from './scout_sample';
const player = (league as unknown as LeagueDataFile).draft2027[0];
const state = () => createInitialScoutingState([player], 2027);
describe('같은 후보를 다른 관찰 조건으로 다시 평가', () => {
  it('진행한 게임·스태프를 바꾸지 않고 실제 출전·두 담당자·재관찰 날짜만 집계한다', () => {
    const s = state();
    s.reports[player.id].games = ['2027-01-05', '2027-02-17', '2027-02-18', '2027-02-24'].map((date, i) => ({
      date,
      minutes: i === 1 ? 0 : 20,
    })) as ProspectGame[];
    const raw = JSON.stringify(s);
    const read = () => readBoard([player], s, '2027-06-25')[0];
    const a = read();
    expect(JSON.stringify(s)).toEqual(raw);
    expect(read()).toEqual(a);
    expect(a.key).toBe(player.id);
    expect(a.readings.public).toMatchObject({ games: 0, sources: 0, stale: false });
    for (const key of ['hill', 'park', 'novak'] as const)
      expect(a.readings[key]).toMatchObject({ games: 1, sources: 1, stale: true });
    expect(a.readings.pair).toMatchObject({ games: 2, sources: 2, stale: true });
    expect(a.readings.late).toMatchObject({ games: 0, sources: 1, stale: false });
    expect(a).not.toHaveProperty('potential');
    expect(a).not.toHaveProperty('ratings');
    expect(a.readings.pair.ceiling).toHaveLength(2);
  });
  it('다른 기수, 중복 선수, 없는 파견 직원, 기존 파견 기록이 섞인 비교를 막는다', () => {
    const s = state();
    expect(() => readBoard([player], s, '2028-06-25')).toThrow();
    expect(() => readBoard([player, player], s, '2027-06-25')).toThrow();
    expect(() => readBoard([player], { ...s, staff: s.staff.slice(1) }, '2027-06-25')).toThrow();
    s.reports[player.id].visits = [{} as never];
    expect(() => readBoard([player], s, '2027-06-25')).toThrow();
  });
});
