import { describe, it, expect } from 'vitest';
import type { LeagueDataFile, Player, LivePlayerState } from '../../types/game';
import data from '../../data/leagueData.json';
import { planMinutes, validInstructions, rotateByClock } from '../rotationMinutes';
import { getAvailableRotation } from '../rotation';
import { openingClass, normal, randomFor, clamp } from '../draftClass';
import { preparePlayer, seasonGrowth } from '../playerGrowth';

const raw = data as unknown as LeagueDataFile;
const setup = () => {
  const t = structuredClone(raw.teams[0]);
  t.players.forEach((p) => {
    p.injury = null;
    p.loadManagement = 'normal';
  });
  t.starterIds = t.players
    .filter((p) => !p.isTwoWay)
    .slice(0, 5)
    .map((p) => p.id);
  return t;
};

describe('의료 한도와 출전 지시', () => {
  it('최대 5명에게 4~40분 정수로만 지시한다', () => {
    const t = setup(),
      id = t.players[0].id;
    for (const value of [0, 3, 7.2, 41, Infinity, NaN])
      expect(validInstructions(t, { [id]: value })).toBe(false);
    expect(validInstructions(t, { unavailable: 20 })).toBe(false);
    for (const n of [0, 1, 5, 6])
      expect(
        validInstructions(
          t,
          Object.fromEntries(t.players.slice(0, n).map((p, i) => [p.id, i === 0 ? 4 : 40]))
        )
      ).toBe(n <= 5);
  });
  it('주전 다섯 명과 지정 벤치는 함께 두고 투웨이 출전 자격을 확인한다', () => {
    const t = setup(),
      b = t.players.find((p) => p.isTwoWay)!;
    t.minutePlan = { [b.id]: 18 };
    const available = () => getAvailableRotation(t, false, false, '2026-12-01');
    const players = available();
    expect(
      players
        .slice(0, 5)
        .map((p) => p.id)
        .sort()
    ).toEqual([...t.starterIds!].sort());
    expect(planMinutes(t, players)[players.indexOf(b)]).toBe(18);
    b.twoWayGames = 50;
    expect(available()).not.toContain(b);
    b.twoWayGames = 0;
    b.gLeagueAssigned = true;
    expect(available()).not.toContain(b);
    b.gLeagueAssigned = false;
    expect(getAvailableRotation(t, false, true)).not.toContain(b);
  });
  it('정규·시범·포스트시즌 8~10명에게 합계 240분을 배분하며 의료 제한을 우선한다', () => {
    for (const n of [8, 9, 10])
      for (const [playoffs, exhibition] of [
        [false, false],
        [true, false],
        [false, true],
      ]) {
        const t = setup(),
          rotation = t.players.slice(0, n);
        t.minutePlan = { [rotation[0].id]: 40, [rotation[1].id]: 13 };
        rotation[0].minuteCapGames = 1;
        rotation[2].loadManagement = 'minutes_cap';
        const plan = planMinutes(t, rotation, playoffs, exhibition);
        expect(plan[0]).toBe(24);
        expect(plan[1]).toBe(13);
        expect(plan[2]).toBeLessThanOrEqual(24);
        expect(Math.max(...plan)).toBeLessThanOrEqual(40);
        expect(plan.reduce((a, b) => a + b)).toBe(240);
      }
  });
  it('25~26세 늦게 합류한 후보도 첫 5시즌은 기량이 비슷하면 기회를 준다', () => {
    const t = setup();
    const member = t.players.find((p) => !p.isTwoWay)!;
    const estimate = (age: number, yearsPro: number, ovr = 74) => {
      const lineup = Array.from({ length: 10 }, (_, i) => ({ ...member, id: 'm' + i, age: 29, ovr: 76 }));
      lineup[8] = { ...lineup[8], age, ovr, rookieMeta: { yearsPro } as Player['rookieMeta'] };
      const mins = planMinutes(t, lineup);
      expect(mins.reduce((s, n) => s + n, 0)).toBe(240);
      return mins[8];
    };
    expect(estimate(25, 4)).toBeGreaterThan(estimate(25, 5));
    expect(estimate(26, 4)).toBeGreaterThan(estimate(27, 4));
    expect(estimate(26, 4)).toBeGreaterThan(estimate(26, 4, 67));
  });
  it('모두 4분으로 지정해도 게임을 진행할 수 있도록 부족분을 재배분한다', () => {
    const t = setup(),
      lineup = t.players.slice(0, 8);
    t.minutePlan = Object.fromEntries(lineup.slice(0, 5).map((p) => [p.id, 4]));
    const plan = planMinutes(t, lineup);
    expect(plan.slice(5)).toEqual([40, 40, 40]);
    expect(plan.slice(0, 5)).toEqual([24, 24, 24, 24, 24]);
  });
  it('6반칙과 의료 한도를 넘긴 선수는 접전에도 재투입하지 않고 종료 버저 때는 교체하지 않는다', () => {
    const states = Array.from(
      { length: 9 },
      (_, n) =>
        ({
          stamina: 90,
          ovr: 98 - n,
          plannedMinutes: 32,
          minuteLimit: n === 1 ? 24 : 42,
          onCourt: n < 5,
          started: n < 5,
          secondsPlayed: n === 1 ? 1440 : 850,
          fouls: n === 0 ? 6 : 0,
        }) as LivePlayerState
    );
    rotateByClock(states, 4, 185, 1, 12);
    expect(states.filter((p) => p.onCourt)).toHaveLength(5);
    expect(states.filter((p) => p.onCourt)).not.toContain(states[0]);
    expect(states.filter((p) => p.onCourt)).not.toContain(states[1]);
    const copy = structuredClone(states);
    rotateByClock(states, 4, 0, 30, 22);
    expect(states).toEqual(copy);
  });
});
describe('신인 분포와 장기 건강', () => {
  it('2027년 초깃값이 같던 하위권 신인의 현재 준비도만 구분하고 같은 시드의 성장 상한을 보존한다', () => {
    const source = structuredClone(raw.draft2027);
    for (const seed of ['alpha', 'beta', 'gamma'])
      for (const p of openingClass(source, seed)) {
        const original = source.find((v) => v.id === p.id)!;
        if (p.rank <= 30) {
          expect(p.ovr).toBe(original.ovr);
          expect(p.potential).toBe(original.potential);
          continue;
        }
        const change = clamp(normal(p, 'entry') * 2.1 + (52 - p.rank) * 0.09, -10, 5);
        const prior = clamp(original.ovr + change),
          late = randomFor(p, 'late') < 0.08 ? 7 : 0;
        const ceiling = clamp(
          original.potential + normal(p, 'upside') * 3 + change * 0.45 + late,
          prior + 1,
          92
        );
        expect(p.potential).toBe(ceiling);
        if (original.ovr === 71) expect(prior - p.ovr).toBeGreaterThanOrEqual(2);
      }
    expect(source).toEqual(raw.draft2027);
  });
  it('아킬레스건·전방십자인대 파열은 재활 이후에도 기억하고 일반 부상은 구별한다', () => {
    for (const injury of ['아킬레스건 파열', '전방십자인대 파열', '근육통', '손목 골절']) {
      const p = preparePlayer({
        ...setup().players[0],
        age: 34,
        injuryHistory: [{ injury, date: '2026-12-23', gamesMissed: 30 }],
      } as Player);
      const rehab = seasonGrowth(p, 2027);
      const nextYear = seasonGrowth({ ...p, ...rehab, age: 35, injuryHistory: [] }, 2028);
      expect(rehab.developmentProfile.priorRupture).toBe(injury.endsWith('파열'));
      expect(nextYear.developmentProfile.priorRupture).toBe(injury.endsWith('파열'));
    }
  });
});
