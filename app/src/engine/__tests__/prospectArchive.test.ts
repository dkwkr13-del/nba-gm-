import { describe, it, expect } from 'vitest';
import { listAppearance, draftIndex, archivePage } from '../prospectArchive';
import type { DraftArchive } from '../../types/game';

const drafts = [
  { year: 2031, rows: [{ pick: 5, teamId: 'UTA', prospectId: 'two' }], undrafted: ['one', 'no'] },
  {
    year: 2027,
    rows: [
      { pick: 40, teamId: 'IND', prospectId: 'one' },
      { pick: 32, teamId: 'BOS', prospectId: 'two' },
    ],
    undrafted: ['undrafted'],
  },
] as DraftArchive[];

describe('과거 관찰 선수의 드래프트 기수와 재진입', () => {
  it('이름과 마지막 참가 연도로 합치지 않고 지명과 미지명 이력을 모두 남긴다', () => {
    const i = draftIndex(drafts);
    expect(i.size).toBe(4);
    expect(i.get('one')).toEqual([{ year: 2027, pick: 40, team: 'IND' }, { year: 2031 }]);
    expect(listAppearance(i.get('two'), 2027, 'first')).toBeUndefined();
    expect(listAppearance(i.get('two'), 2027, 'second')).toMatchObject({ year: 2027, pick: 32 });
    expect(listAppearance(i.get('two'), 0, 'first')).toMatchObject({ year: 2031, pick: 5 });
    expect(listAppearance(i.get('two'), 0, 'second')).toMatchObject({ year: 2027, pick: 32 });
    expect(listAppearance(i.get('one'), 2027, 'return')).toMatchObject({ year: 2027 });
    expect(listAppearance(i.get('one'), 2031, 'undrafted')).toEqual({ year: 2031 });
    expect(listAppearance(i.get('no'), 0, 'return')).toBeUndefined();
    expect(listAppearance(i.get('no'), 2027, '')).toBeUndefined();
    expect(listAppearance(undefined, 2030, 'undrafted')).toBeUndefined();
  });
  it('합친 구형 기록이 중복되어도 지명자를 미지명자나 재진입으로 세지 않는다', () => {
    const legacy = draftIndex([drafts[1], { ...drafts[1], undrafted: ['one'] }]);
    expect(legacy.get('one')).toEqual([{ year: 2027, pick: 40, team: 'IND' }]);
    expect(draftIndex([]).size).toBe(0);
  });
  it('관찰 중인 선수가 든 페이지를 열고 정렬·필터를 바꿔도 유효한 결과를 가리킨다', () => {
    const rows = Array.from({ length: 6939 }, (_, i) => ({ key: 'p' + i }));
    const last = archivePage(rows, 'p6938', 60);
    expect(last.start).toBe(6900);
    expect(last.list).toHaveLength(39);
    expect(last.next).toBeUndefined();
    expect(last.prev?.key).toBe('p6840');
    expect(last.page).toBe(116);
    const first = archivePage(rows.slice(0, 61), 'p6938', 60);
    expect(first.start).toBe(0);
    expect(first.next?.key).toBe('p60');
    expect(first.prev).toBeUndefined();
    expect(archivePage([], 'n', 60).list).toHaveLength(0);
  });
});
