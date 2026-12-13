import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from '../../store/gameStore';
import type { SeasonHistoryRecord } from '../../types/game';
import { openings } from '../employment';
import { rememberPerson } from '../personnel';
import { compareJobs, publicOpenings } from '../jobPreview';

const get = useGameStore.getState;
beforeEach(async () => {
  await get().selectTeam('BOS', false, undefined, { name: '서이준', age: 39, philosophy: '육성' });
});

describe('지원 전에 살펴보는 구단 정보', () => {
  it('현 감독과 단장으로 만난 사이는 새 소속에서도 알아보고 구단과의 인연은 따로 둔다', () => {
    const s = get(),
      j = structuredClone(s.jobs!),
      post = j.posts.SAC;
    const coach = post.coach!;
    rememberPerson(j, coach, '2026-09-30', '면담 · 다른 구단에 있던 시절', -7);
    rememberPerson(j, 'owner/BOS', '2026-09-30', '재계약 합의', 4);
    const [dest, home] = compareJobs({ ...s, jobs: j }, 'SAC', 'BOS');
    expect(dest.coach).toEqual({
      name: j.people[coach].name,
      contact: { date: '2026-09-30', line: '면담 · 다른 구단에 있던 시절' },
    });
    expect(dest.owner).toBeUndefined();
    expect(home.owner?.line).toBe('재계약 합의');
    expect(home.term?.start).toEqual('2026-10-01');
    expect(home.gm).toEqual('서이준');
    expect(dest.term).toBeUndefined();
    expect(dest.size).toBe(s.teams.find((t) => t.id === 'SAC')!.players.filter((p) => !p.isTwoWay).length);
    const ledger = JSON.stringify([dest, home]);
    expect(ledger).not.toMatch(/"trust"|"weight"|"reputation"|"rating"|"ovr"|"hidden"|"score"/);
    expect(compareJobs(s, 'SAC', 'SAC')).toHaveLength(1);
    expect(compareJobs(s, 'XYZ', 'BOS').map((p) => p.club)).toEqual(['BOS']);
  });
  it('정규시즌 결산에서 최근 세 해만 가져오고 구형 저장은 승수를 추정하지 않는다', () => {
    const s = get();
    const year = (n: number, wins?: number, championId?: string) =>
      ({
        seasonStartYear: n,
        league: wins == null ? undefined : { teams: [{ id: 'BOS', wins }] },
        championId,
      }) as SeasonHistoryRecord;
    const history = [year(2021, 40), year(2024, 58, 'BOS'), year(2023), year(2025, 0), year(2026, 71)];
    const both = compareJobs({ ...s, seasonHistory: history }, 'BOS', 'WAS');
    expect(both[0].recent).toEqual([
      { year: 2023 },
      { year: 2024, wins: 58, title: '우승' },
      { year: 2025, wins: 0 },
    ]);
    expect(both[1].recent).toEqual([{ year: 2023 }, { year: 2024 }, { year: 2025 }]);
    expect(history[0].seasonStartYear).toBe(2021);
  });
  it('감독 대행과 단장 공석을 구분하고 과거 감독의 개인 면담을 후임자에게 넘기지 않는다', () => {
    const s = get(),
      j = structuredClone(s.jobs!),
      post = j.posts.BOS;
    rememberPerson(j, post.coach!, '2026-09-30', '이전 감독과의 대화', 4);
    post.coach = null;
    post.gm = null;
    const [r] = compareJobs({ ...s, jobs: j }, 'BOS');
    expect(r.gm).toBeNull();
    expect(r.coach).toBeNull();
    expect(JSON.stringify(r)).not.toContain('이전 감독과의 대화');
  });
  it('받은 제안과 공개 공석을 먼저 보여주며 내부 수락 점수로 정렬하지 않는다', () => {
    const list = openings(get());
    expect(list.length).toBeGreaterThan(2);
    const best = list.at(-1)!.team;
    const normal = publicOpenings(list, [best]);
    expect(normal[0].team).toBe(best);
    expect(normal).toEqual(
      publicOpenings(
        [...list].reverse().map((p) => ({ ...p, score: -500 })),
        [best]
      )
    );
    expect(normal.every((x) => !('score' in x))).toBe(true);
  });
});
