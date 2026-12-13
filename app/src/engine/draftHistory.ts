import data from '../data/historicalDraft.json';
import type { DraftArchive, PlayerCareerStats, SeasonHistoryRecord } from '../types/game';

export type DraftSample = (typeof data)[number]['series'][number];

export function nbaBenchmarks() {
  return data;
}

// 구단·이름이 같아도 지명 연도와 고유 번호가 일치하는 기록만 사용한다.
// 누적 출전과 해마다 기록한 경기 수가 다르면, 이전 저장의 빠진 시즌을 0으로 오인할 수 있다.
function complete(c: PlayerCareerStats) {
  const rows = c.route ?? [];
  const years = new Set(rows.map((r) => r.year));
  return (
    years.size === rows.length &&
    rows.every(
      (r) =>
        !r.live &&
        Number.isInteger(r.gp) &&
        r.gp > 0 &&
        Number.isFinite(r.minutes) &&
        r.minutes >= 0 &&
        r.year >= (c.draftYear ?? 0)
    ) &&
    rows.reduce((n, r) => n + r.gp, 0) === c.gp &&
    (c.minutes === undefined || rows.reduce((n, r) => n + r.minutes, 0) === c.minutes)
  );
}

export function careerBenchmarks(
  archive: DraftArchive,
  closed: Pick<SeasonHistoryRecord, 'seasonStartYear'>[],
  stats: Record<string, PlayerCareerStats>
) {
  const finished = new Set(closed.map((s) => s.seasonStartYear));
  const recorded = new Set<number>();
  const players = new Map<string, PlayerCareerStats>();
  const conflicts = new Set<string>();
  for (const c of Object.values(stats)) {
    if (!c.prospectId) continue;
    for (const r of c.route ?? []) if (!r.live && r.gp > 0) recorded.add(r.year);
    if (c.draftYear === undefined && c.gp > 0) conflicts.add(c.prospectId);
    if (c.draftYear !== archive.year) continue;
    if (players.has(c.prospectId) || !complete(c)) conflicts.add(c.prospectId);
    players.set(c.prospectId, c);
  }
  const ids = new Set<string>();
  const picks = new Set<number>();
  for (const row of archive.rows) {
    if (!row.prospectId || ids.has(row.prospectId) || picks.has(row.pick)) conflicts.add(row.prospectId);
    ids.add(row.prospectId);
    picks.add(row.pick);
  }
  return data.map(({ low, high, series }) => {
    const rows = archive.rows.filter((r) => r.pick >= low && r.pick <= high);
    const valid = rows.length > 0 && rows.every((p) => !conflicts.has(p.prospectId));
    const samples = series.map((_, i): DraftSample | null => {
      const year = archive.year + i;
      if (!valid || !finished.has(year) || !recorded.has(year)) return null;
      const result = { n: rows.length, played: 0, regular: 0, minutes10: 0 };
      for (const p of rows) {
        const s = players.get(p.prospectId)?.route?.find((r) => r.year === year);
        if (!s) continue;
        result.played++;
        if (s.gp >= 30 && s.minutes >= 15 * s.gp) result.regular++;
        result.minutes10 += Math.round(10 * s.minutes);
      }
      return result;
    });
    return { low, high, series: samples };
  });
}
