import { describe, it, expect } from 'vitest';
import type { DraftArchive, PlayerCareerStats, SeasonHistoryRecord } from '../../types/game';
import { careerBenchmarks, nbaBenchmarks } from '../draftHistory';

const sample = {
  year: 2027,
  rows: [
    { pick: 1, prospectId: 'a' },
    { pick: 7, prospectId: 'b' },
    { pick: 60, prospectId: 'c' },
  ],
} as DraftArchive;
const closed = [{ seasonStartYear: 2027 }, { seasonStartYear: 2028 }] as SeasonHistoryRecord[];
const lines = (id: string, year = 2027, minutes = 450, gp = 30) =>
  ({
    name: '동명이인',
    gp,
    prospectId: id,
    draftYear: year,
    route: [{ year, gp, minutes }],
  }) as PlayerCareerStats;
describe('열 시즌 실측과 내 커리어 비교', () => {
  it('실제 10개 기수에서 출전은 186명, 30경기·15분 이상은 141명', () => {
    const totals = nbaBenchmarks();
    expect(totals).toHaveLength(6);
    expect(totals[0].series).toHaveLength(10);
    expect(totals[0].series[9]).toMatchObject({ played: 186, regular: 141, n: 600 });
    for (const i of [0, 4, 9]) {
      for (const key of ['n', 'played', 'regular', 'minutes10'] as const)
        expect(totals.slice(1).reduce((n, t) => n + t.series[i][key], 0)).toBe(totals[0].series[i][key]);
    }
  });
  it('동명이인과 재참가, 단 1경기 출전과 정착을 구분하고 박탈은 분모에서 제외한다', () => {
    const cs = { a: lines('a'), b: lines('b', 2027, 449), c: lines('c', 2028) };
    const groups = careerBenchmarks(sample, closed, cs);
    expect(groups[0].series[0]).toEqual({ n: 3, played: 2, regular: 1, minutes10: 8990 });
    expect(groups[1].series[0]?.regular).toBe(1);
    expect(groups[2].series[0]?.regular).toBe(0);
    expect(groups[3].series[0]).toBeNull();
    expect(groups[5].series[1]?.played).toBe(0);
    expect(groups[0].series[2]).toBeNull();
  });
  it('시즌이 끝나기 전이나 이관한 기록이 불충분할 때 0으로 대체하지 않는다', () => {
    const a = lines('a');
    expect(careerBenchmarks(sample, [], { a })[0].series[0]).toBeNull();
    expect(careerBenchmarks(sample, closed, {})[0].series[0]).toBeNull();
    expect(careerBenchmarks(sample, closed, { a: { ...a, gp: 38 } })[0].series[0]).toBeNull();
    const other = lines('another', 2027);
    expect(
      careerBenchmarks(sample, closed, { other, a: { ...a, draftYear: undefined } })[0].series[0]
    ).toBeNull();
    expect(
      careerBenchmarks(sample, closed, { other, a: { ...a, route: undefined } })[0].series[0]
    ).toBeNull();
    expect(careerBenchmarks(sample, closed, { other, a: { ...a, minutes: 800 } })[0].series[0]).toBeNull();
    expect(
      careerBenchmarks(sample, closed, { other, a: { ...a, route: [{ ...a.route![0], live: true }] } })[0]
        .series[0]
    ).toBeNull();
    expect(careerBenchmarks(sample, closed, { a, z: lines('a') })[0].series[0]).toBeNull();
  });
});
