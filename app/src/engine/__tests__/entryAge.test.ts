import { it, expect } from 'vitest';
import { generateClass } from '../draftClass';
import { clubView, decidePick } from '../draftSelection';
import type { LeagueDataFile } from '../../types/game';
import data from '../../data/leagueData.json';

it('참가 시기와 준비도를 바꾸어도 먼저 생성했던 네 기수의 모든 신원, 신체 정보와 잠재력은 같다', async () => {
  // 2f475b0의 동일한 네 시드에서 순위에 무관하게 산출한 560명 결과다.
  const keyed = [2027, 2028, 2035, 2049].map((year) =>
    generateClass(year, 'ceiling/' + year)
      .map((p) => [p.id, p.name, p.pos, p.origin, p.measurements, p.archetype, p.potential])
      .sort(([a], [b]) => (a < b ? -1 : 1))
  );
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(keyed)));
  const hex = [...new Uint8Array(digest)].map((n) => n.toString(16).padStart(2, '0')).join('');
  expect(hex).toBe('e7809529b3ccffd9d42ec7f14bc1a5f2197c2c83e1cf4cc490680a0076019ab0');
});

it('AI 지명에서 경험을 쌓은 2라운드와 이른 1라운드 진입이 함께 나오되 각 구간에 예외가 있다', () => {
  const clubs = (data as unknown as LeagueDataFile).teams;
  const first: number[] = [],
    last: number[] = [],
    all: number[] = [];
  for (let i = 0; i < 34; i++) {
    const pool = generateClass(2028 + (i % 5), 'ages/' + i);
    for (let pick = 1; pick <= 60; pick++) {
      const club = clubs[(pick + i * 7) % 30];
      const team = { ...club, wins: 20 + Math.round(((pick - 1) % 30) * 1.5) };
      const views = pool.slice(0, 18).map((p) => clubView(team.id, p));
      const key = decidePick(team, views, pick, 0).id;
      const [{ age }] = pool.splice(
        pool.findIndex((p) => p.id === key),
        1
      );
      if (pick <= 5) first.push(age);
      if (pick >= 46) last.push(age);
      all.push(age);
    }
  }
  const mean = (values: number[]) => values.reduce((n, x) => n + x, 0) / values.length;
  expect(Math.min(...all)).toBe(18);
  expect(Math.max(...all)).toBeGreaterThanOrEqual(23);
  expect(mean(all)).toBeGreaterThan(20);
  expect(mean(all)).toBeLessThan(21.2);
  expect(mean(last) - mean(first)).toBeGreaterThan(1.1);
  expect(first.some((n) => n >= 21)).toBe(true);
  expect(last.some((n) => n <= 19)).toBe(true);
}, 30000);
