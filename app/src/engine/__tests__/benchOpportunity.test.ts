import { describe, it, expect } from 'vitest';
import { planMinutes } from '../rotationMinutes';
import type { Player, Team } from '../../types/game';

function sample() {
  const players = Array.from({ length: 10 }, (_, i) => ({
    id: 'p' + i,
    age: i < 8 ? 29 : 21,
    ovr: 85 - i,
    isTwoWay: false,
    injury: null,
  })) as Player[];
  return { wins: 11, losses: 19, players } as Team;
}
describe('정규시즌 벤치 기회', () => {
  it('정규 계약의 젊은 벤치 선수에게 실력 차이가 작을 때만 성장 시간을 더 준다', () => {
    const t = sample();
    const coach = planMinutes(t, t.players);
    const winning = planMinutes({ ...t, wins: 23, losses: 7 }, t.players);
    const veteran = planMinutes(
      t,
      t.players.map((p) => ({ ...p, age: 30 }))
    );
    expect(coach[8]).toBeGreaterThan(veteran[8]);
    expect(coach[9]).toBeGreaterThan(winning[9]);
    for (const sheet of [coach, veteran, winning]) {
      expect(sheet.reduce((n, m) => n + m, 0)).toBe(240);
      expect(sheet[0]).toBe(36);
      expect(Math.min(...sheet.slice(0, 7))).toBeGreaterThanOrEqual(18);
    }
    for (const patch of [{ ovr: 56 }, { isTwoWay: true }, { minuteCapGames: 2 }]) {
      const bench = t.players.map((p, i) => (i >= 8 ? { ...p, ...patch } : p));
      const retired = bench.map((p) => ({ ...p, age: 30 }));
      expect(planMinutes(t, bench)).toEqual(planMinutes(t, retired));
    }
  });
  it('플레이오프, 전시 경기, 수동 시간 지시에는 육성 재분배를 적용하지 않는다', () => {
    const t = sample();
    const older = t.players.map((p) => ({ ...p, age: 29 }));
    for (const [po, pre] of [
      [true, false],
      [false, true],
    ]) {
      expect(planMinutes(t, t.players, po, pre)).toEqual(planMinutes(t, older, po, pre));
    }
    t.minutePlan = { p6: 29, p9: 6 };
    expect(planMinutes(t, t.players)).toEqual(planMinutes(t, older));
    expect(planMinutes(t, t.players)[6]).toBe(29);
    expect(planMinutes(t, t.players)[9]).toBe(6);
  });
});
