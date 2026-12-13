import type { DraftArchive } from '../types/game';

export interface Appearance {
  year: number;
  pick?: number;
  team?: string;
}
export const scenarios = {
  '': '지명 결과 전체',
  first: '1라운드',
  second: '2라운드',
  undrafted: '미지명',
  return: '복수 참가',
} as const;
export type Outcome = keyof typeof scenarios;

// 같은 선수가 해외 보유권이 끝난 뒤 돌아올 수 있다. 실명과 최초 기수를 키로 사용하지 않는다.
export function draftIndex(archive: DraftArchive[]) {
  const byId = new Map<string, Appearance[]>();
  function enter(id: string, entry: Appearance) {
    const rows = byId.get(id);
    if (!rows) {
      byId.set(id, [entry]);
      return;
    }
    const same = rows.findIndex((r) => r.year === entry.year);
    if (same < 0) rows.push(entry);
    else if (entry.pick != null) rows[same] = entry;
  }
  for (const group of [...archive].sort((a, b) => a.year - b.year)) {
    for (const r of group.rows) enter(r.prospectId, { year: group.year, pick: r.pick, team: r.teamId });
    for (const id of group.undrafted ?? []) enter(id, { year: group.year });
  }
  return byId;
}

export function listAppearance(rows: Appearance[] | undefined, year: number, result: Outcome) {
  if (!rows || (result === 'return' && rows.length < 2)) return;
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    if (year && row.year !== year) continue;
    if (result === 'first' && (row.pick === undefined || row.pick > 30)) continue;
    if (result === 'second' && (row.pick === undefined || row.pick <= 30)) continue;
    if (result === 'undrafted' && row.pick !== undefined) continue;
    return row;
  }
}
export const resultLabel = (v: Appearance) =>
  v.pick === undefined ? '미지명' : v.team + ' · ' + v.pick + '순위';

export function archivePage<T extends { key: string }>(rows: T[], id: string, limit = 60) {
  const selected = Math.max(
    0,
    rows.findIndex((p) => p.key === id)
  );
  const start = Math.floor(selected / limit) * limit;
  return {
    list: rows.slice(start, start + limit),
    start,
    page: 1 + start / limit,
    count: Math.ceil(rows.length / limit),
    prev: start > 0 ? rows[start - limit] : undefined,
    next: rows[start + limit],
  };
}
