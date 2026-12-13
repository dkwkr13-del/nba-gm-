import { describe, it, expect } from 'vitest';
import data from '../../data/leagueData.json';
import type { LeagueDataFile } from '../../types/game';
import { growthLeap } from '../developmentLeap';
import { seasonGrowth } from '../playerGrowth';
import { prospectToPlayer } from '../offseasonEngine';
import { startOpeningClass } from '../draftClass';

const args = {
  year: 2029,
  entry: 2027,
  age: 21,
  work: 0.8,
  gap: 10,
  missed: 8,
  played: 60,
  mpg: 20,
  games: 0,
  summer: { year: 2028, games: 4, points: 48 },
};
const draw = (n: number) => (key: string) => (key.endsWith('size') ? 0.5 : n);
describe('실전 적응과 시즌 결산', () => {
  it('같은 해에는 한 가지 도약만 일어나며 지명 연도와 합류 연도를 구분한다', () => {
    expect(growthLeap(args, draw(0.19))).toEqual({ kind: 'third', factor: 0.5 });
    expect(growthLeap({ ...args, entry: 2028 }, draw(0.19))).toEqual({ kind: 'breakout', factor: 0.625 });
    expect(growthLeap({ ...args, entry: 2029 }, draw(0))).toBeNull();
    expect(growthLeap({ ...args, entry: undefined }, draw(0))).toBeNull();
    expect(growthLeap({ ...args, gap: 3 }, draw(0))).toBeNull();
    expect(growthLeap({ ...args, gap: 4 }, draw(0.18))?.kind).toBe('third');
    expect(growthLeap({ ...args, gap: 4, work: 0.749 }, draw(0.18))).toBeNull();
  });
  it('당해 플레이한 서머리그만 사용한다. 결장 9경기는 90% 미만이다', () => {
    const sample = { ...args, entry: 2028 };
    expect(growthLeap(sample, draw(0.27))?.kind).toBe('breakout');
    for (const change of [
      { summer: undefined },
      { summer: { ...args.summer, points: 47 } },
      { summer: { ...args.summer, year: 2027 } },
      { missed: 9 },
      { mpg: 19.9 },
      { gap: 9 },
      { work: 0.59 },
    ]) {
      expect(growthLeap({ ...sample, ...change }, draw(0.18))).toBeNull();
      expect(growthLeap({ ...sample, ...change }, draw(0.179))?.kind).toBe('breakout');
    }
    for (const age of [18, 25]) expect(growthLeap({ ...sample, age }, draw(0))).toBeNull();
    expect(growthLeap({ ...args, played: 0 }, draw(0))).toBeNull();
    expect(growthLeap({ ...args, played: 0, games: 20 }, draw(0))?.kind).toBe('third');
  });
  it('커리어별로 고정되며 가속이 실제로 반영된 결산만 남긴다. 잠재력과 연 +8 제한은 그대로다', () => {
    const raw = (data as unknown as LeagueDataFile).draft2027;
    const start = prospectToPlayer(startOpeningClass(raw, 'leap')[1], 'BOS', 2, 2027, 9000000);
    const stats = { gp: 60, min: 1200 };
    let growth = 0;
    for (let i = 0; i < 180; i++) {
      const p = structuredClone(start);
      const d = p.developmentProfile!;
      p.ovr = d.openingOvr = 72;
      p.age = 21;
      p.rookieMeta!.trueCeiling = d.hidden.peak = 87;
      p.rookieMeta!.debut = { age: 20, ovr: 72 };
      d.hidden.seed = 'leap' + i;
      d.hidden.work = 0.8;
      d.summer = args.summer;
      const result = seasonGrowth(p, 2029, stats);
      const line = result.developmentProfile.history[0];
      expect(line.event).toBe('시즌 결산');
      if (line.leap) {
        expect(line.leap).toMatchObject({ played: 60, minutes: 1200, games: 0, summer: args.summer });
        growth++;
        expect(result.ovr).toBeGreaterThanOrEqual(74);
        expect(result).toEqual(seasonGrowth(JSON.parse(JSON.stringify(p)), 2029, stats));
      }
      expect(result.ovr).toBeLessThanOrEqual(80);
      expect(result.developmentProfile.summer).toBeUndefined();
      expect(result.developmentProfile.hidden.peak).toBe(87);
      expect(d.summer).toEqual(args.summer);
      expect(
        seasonGrowth(p, 2029, stats, 0, 0, '2029-03-26').developmentProfile.history[0].leap
      ).toBeUndefined();
    }
    expect(growth).toBeGreaterThan(15);
    expect(growth).toBeLessThan(120);
  });
});
