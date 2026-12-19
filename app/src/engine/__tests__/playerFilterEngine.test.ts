import { describe, expect, it } from 'vitest';
import leagueDataJson from '../../data/leagueData.json';
import type { FreeAgent, Player, Team } from '../../types/game';
import {
  QUICK_FILTER_PRESETS,
  applyQuickFilters,
  countQuickFilterMatches,
  matchesQuickFilter,
} from '../cba/playerFilterEngine';

const data = leagueDataJson as unknown as { teams: Team[]; freeAgents: FreeAgent[] };
const players: Player[] = data.teams.flatMap((t) => t.players);

describe('playerFilterEngine — 2K 퀵 필터', () => {
  it('모든 프리셋이 실제 리그 데이터에서 크래시 없이 동작하고 일부는 결과가 있다', () => {
    const counts = countQuickFilterMatches(players);
    for (const preset of QUICK_FILTER_PRESETS) {
      expect(counts[preset.id]).toBeGreaterThanOrEqual(0);
      expect(counts[preset.id]).toBeLessThanOrEqual(players.length);
    }
    expect(counts.three85).toBeGreaterThan(0);
    expect(counts.hof).toBeGreaterThan(0);
    expect(counts.arch_skill_shooter).toBeGreaterThan(0);
    expect(counts.three85).toBeLessThan(players.length / 4);
  });

  it('3점 85+ 필터는 threePoint ≥ 85 선수만 통과시킨다', () => {
    const out = applyQuickFilters(players, ['three85']);
    expect(out.length).toBeGreaterThan(0);
    expect(out.every((p) => (p.subRatings?.threePoint ?? 0) >= 85)).toBe(true);
  });

  it('칩 여러 개는 AND 로 결합되고, 빈 선택은 원본을 그대로 반환한다', () => {
    expect(applyQuickFilters(players, [])).toBe(players);
    const a = applyQuickFilters(players, ['three85']);
    const both = applyQuickFilters(players, ['three85', 'hof']);
    expect(both.length).toBeLessThanOrEqual(a.length);
    expect(both.every((p) => p.badges?.some((b) => b.tier === 'hof'))).toBe(true);
  });

  it('FA 와 2K 프로필이 없는 레거시 선수도 안전하게 처리한다', () => {
    for (const fa of data.freeAgents) {
      expect(() => matchesQuickFilter(fa, 'three85')).not.toThrow();
      expect(() => matchesQuickFilter(fa, 'arch_rim_anchor')).not.toThrow();
    }
    const legacy = { ...players[0], subRatings: undefined, badges: undefined, hiddenProfile: undefined } as Player;
    for (const preset of QUICK_FILTER_PRESETS) {
      expect(() => matchesQuickFilter(legacy, preset.id)).not.toThrow();
    }
  });

  it('필터 정의에 히든 수치(내구성·성향·잠재력 등) 문구가 노출되지 않는다', () => {
    const text = QUICK_FILTER_PRESETS.map((p) => `${p.label} ${p.hint}`).join(' ');
    expect(text).not.toMatch(/내구성|성향|잠재력|직업윤리|durability|tendenc|potential/i);
  });
});
