import { expect, test } from 'vitest';
import { seasonHealth } from './season_health.mjs';

const history = [7, 48, 38, 12, 6, 59].map((gamesMissed, i) => ({
  date: `${2028 + i}-03-01`,
  gamesMissed,
  injury: '복귀',
}));

test('7년 차 무결장 시즌에 이전 6년의 총 170경기를 다시 더하지 않는다', () => {
  const row = { id: 'example', injuryHistory: history };
  expect(seasonHealth(row, 2033)).toEqual([0, 0]);
  expect(seasonHealth({ ...row, availability: { year: 2032, incidents: 1, missed: 59 } }, 2033)).toEqual([
    0, 0,
  ]);
});

test('해당 시즌에 실제 빠진 경기만 센다. 다음 시즌 결장 예정과 복귀 이력은 제외한다', () => {
  const row = {
    injuryHistory: history,
    injury: { gamesOut: 64 },
    availability: { year: 2034, incidents: 2, missed: 16 },
  };
  expect(seasonHealth(row, 2034)).toEqual([2, 16]);
  expect(seasonHealth(row, 2035)).toEqual([0, 0]);
  expect(seasonHealth({ availability: { year: 2035, incidents: 0, missed: 7 } }, 2035)).toEqual([0, 7]);
});

test('잘못된 결장 기록을 정상 시즌으로 간주하지 않는다', () => {
  for (const missed of [-1, 0.5, NaN, undefined]) {
    expect(() => seasonHealth({ availability: { year: 2029, incidents: 0, missed } }, 2029)).toThrow();
  }
});
