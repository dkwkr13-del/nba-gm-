import { describe, expect, it, vi } from 'vitest';
import data from '../../data/leagueData.json';
import snapshot from '../../../audit/allocations.json';
import { relatedPicks } from '../pickNotes';
import { pickPath } from '../pickExamples';

describe('출처 대조의 정산 예시', () => {
  it('현재 커리어의 난수와 개막 원본에 손대지 않고 같은 예시를 재생한다', () => {
    const raw = JSON.stringify(data.teams.map((t) => t.picks));
    const spy = vi.spyOn(Math, 'random');
    try {
      const a = pickPath(14),
        b = pickPath(15);
      expect(pickPath(14)).toEqual(a);
      expect(a).not.toEqual(b);
      expect(a.map((r) => r.year)).toEqual([2027, 2028, 2029, 2030, 2031, 2032, 2033]);
      expect(spy).not.toHaveBeenCalled();
      expect(JSON.stringify(data.teams.map((t) => t.picks))).toEqual(raw);
    } finally {
      spy.mockRestore();
    }
  });
  it('서로 다른 라운드와 이전 시즌, 선행 스왑의 원픽을 함께 보여 준다', () => {
    for (const row of Object.keys(snapshot.owners)) {
      const group = relatedPicks(row);
      expect(group).toContain(row);
      for (const key of group) expect(Object.hasOwn(snapshot.owners, key), row + ' → ' + key).toBe(true);
    }
    expect(relatedPicks('DEN:2029:2')).toEqual(
      expect.arrayContaining(['DEN:2027:1', 'DEN:2028:1', 'DEN:2029:1', 'DEN:2029:2'])
    );
    expect(relatedPicks('CHA:2027:2')).toEqual(expect.arrayContaining(['SAS:2027:1', 'SAC:2027:2']));
    expect(relatedPicks('PHI:2028:1')).toEqual(
      expect.arrayContaining(['LAC:2028:1', 'BOS:2028:1', 'NYK:2028:1', 'MIL:2028:1', 'PHI:2028:2'])
    );
    expect(relatedPicks('BKN:2030:1')).toEqual(['BKN:2030:1']);
  });
  it('앞선 연도의 지명 제한과 역순, 보호, 박탈을 반영한다', () => {
    for (const s of pickPath(9)) {
      expect(s.entries).toHaveLength(s.year >= 2029 ? 59 : 60);
      expect(s.lottery).toHaveLength(16);
      expect(new Set(s.entries.map((e) => e.pickNumber)).size).toBe(s.entries.length);
      for (const row of s.lottery) {
        expect(row.finish).toBeGreaterThanOrEqual(row.earliest!);
        expect(row.second).toBe(47 - row.finish);
      }
    }
  });
  it('원픽마다 2,048회의 수령 횟수를 분리하고 모든 관측 후보의 예시를 재현한다', () => {
    const paths = new Map<number, ReturnType<typeof pickPath>>();
    let n = 0;
    expect(Object.keys(snapshot.examples)).toHaveLength(420);
    for (const [key, series] of Object.entries(snapshot.examples)) {
      const [id, yr, rd] = key.split(':');
      let sum = 0;
      for (const [owner, [count, run]] of Object.entries(series)) {
        if (!paths.has(run)) paths.set(run, pickPath(run));
        const draw = paths.get(run)!.find((r) => r.year === Number(yr))!;
        const row = draw.entries.find((e) => e.round === Number(rd) && e.originalTeamId === id);
        expect(row?.ownerTeamId, key).toBe(owner);
        expect(count).toBeGreaterThan(0);
        sum += count;
      }
      if (sum) {
        expect(sum, key).toBe(2048);
        n++;
      }
    }
    expect(n).toBe(415);
    // 상위 5순위를 세 번 연속 받을 수 없어 세 번 모두 보호되는 DEN 대체 2R 경로는 빠진다.
    expect(snapshot.owners['DEN:2029:2']).toContain('OKC');
    expect(Object.keys(snapshot.examples['DEN:2029:2'])).toEqual(['CHA']);
  });
});
