import { expect, it } from 'vitest';
import { generateClass } from '../draftClass';
import { gradeBoard, observe, workoutSession } from '../draftIntel';
import { createInitialScoutingState } from '../scoutingEngine';

// 같은 관찰 조건으로 120개 클래스를 측정한다. 게임을 플레이하며 볼 수 없는 검증용 집계다.
it('공개 전망 → 현장 스카우팅 → 워크아웃 순으로 평균 절대 오차가 줄고 개별 오판은 남는다', () => {
  const totals = [0, 1, 2].map(() => ({ current: 0, ceiling: 0, inside: 0 }));
  let n = 0,
    late = 0,
    covered = 0,
    unexpected = 0;
  for (let i = 0; i < 120; i++) {
    const pool = generateClass(2028, 'test' + i);
    const s = createInitialScoutingState(pool, 2028);
    if (pool[0].potential < pool[3].potential) unexpected++;
    for (const p of pool) {
      n++;
      const r = s.reports[p.id];
      for (let stage = 0; stage < 3; stage++) {
        if (stage === 1) r.visits = [observe(p, r, s.staff[0], '2028-04-21')];
        if (stage === 2) r.workout = workoutSession(p, '2028-05-21', 'creation');
        const b = gradeBoard(p, r, '2028-05-21');
        const [low, high] = b.projection.current;
        const within = Number(p.ovr >= low && p.ovr <= high);
        totals[stage].current += Math.abs(p.ovr - b.ovr);
        totals[stage].ceiling += Math.abs(p.potential - b.potential);
        totals[stage].inside += within;
        if (p.rank > 120 && !stage) {
          late++;
          covered += within;
        }
      }
    }
  }
  expect(n).toBe(16800);
  expect(covered / late).toBeGreaterThan(0.7);
  expect(unexpected).toBeGreaterThan(10);
  for (const k of ['current', 'ceiling'] as const) {
    expect(totals[0][k]).toBeGreaterThan(totals[1][k]);
    expect(totals[1][k]).toBeGreaterThan(totals[2][k]);
  }
  expect(totals[2].inside / n).toBeGreaterThan(0.65);
  expect(totals[2].inside / n).toBeLessThan(0.98);
  if (import.meta.env.VITE_DRAFT_AUDIT === '1')
    console.info(JSON.stringify({ n, totals, unexpected, covered, late }));
}, 30000);
