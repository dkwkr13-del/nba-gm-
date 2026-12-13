/** 50시즌 백업에서 게임 화면 계산과 시뮬레이션 중 모은 연간 기록을 교차 검증한다. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { careerBenchmarks } from '../src/engine/draftHistory';
import type { ProspectWorld } from '../src/engine/prospectWorld';
import type { DraftArchive, PlayerCareerStats, SeasonHistoryRecord } from '../src/types/game';

type Sample = { key: string; pick: number; history: { gp: number; min: number }[] };
type Snapshot = {
  scouting: { archive: DraftArchive[]; world: ProspectWorld };
  seasonHistory: SeasonHistoryRecord[];
  careerStats: Record<string, PlayerCareerStats>;
};

const [backups, runs, out, ...files] = process.argv.slice(2);
ok(
  backups && runs && out && files.length,
  '백업 폴더, 실험 폴더, 출력 파일, 50년 시드별 파일 이름이 필요합니다.'
);

function check(name: string) {
  const { state }: { state: Snapshot } = JSON.parse(readFileSync(join(backups, name), 'utf8'));
  const path = JSON.parse(readFileSync(join(runs, name), 'utf8'));
  const selected = (path.cohort as Sample[]).filter((r) => r.pick <= 60);
  equal(selected.length, 60);
  equal(state.scouting.archive.length, 50);
  equal(state.seasonHistory.length, 50);
  const links = new Map(
    Object.values(state.careerStats)
      .filter((c) => c.draftYear === 2027 && c.prospectId)
      .map((c) => [c.prospectId, c])
  );
  const classes: { year: number; ages: (number | null)[]; series: ReturnType<typeof careerBenchmarks> }[] =
    [];
  let complete = 0;
  let matched = 0;
  for (const year of Array.from({ length: 50 }, (_, i) => 2027 + i)) {
    const archive = state.scouting.archive.find((a) => a.year === year);
    ok(archive);
    equal(archive.rows.length, path.years[year - 2027].picks);
    equal(archive.rows.length, year >= 2029 && year <= 2033 ? 59 : 60);
    const table = careerBenchmarks(archive, state.seasonHistory, state.careerStats);
    for (let i = 0; i < 10; i++) {
      const row = table[0].series[i];
      if (year + i >= 2076) {
        ok(table.every((b) => b.series[i] === null));
        continue;
      }
      ok(row, name + ' ' + year + '년 기수 ' + (i + 1) + '년 차 누락');
      complete++;
      for (const key of ['played', 'regular', 'minutes10', 'n'] as const) {
        const total = table.slice(1).reduce((n, b) => n + b.series[i]![key], 0);
        equal(total, row[key], year + '년 구간 합계 불일치');
      }
      if (year !== 2027) continue;
      for (const p of selected) {
        equal(archive.rows.find((r) => r.pick === p.pick)?.prospectId, p.key);
        const c = links.get(p.key)?.route?.find((t) => t.year === year + i);
        equal(c?.gp ?? 0, p.history[i + 1].gp - p.history[i].gp);
        equal(c?.minutes ?? 0, p.history[i + 1].min - p.history[i].min);
        matched++;
      }
      for (const group of table) {
        const picks = selected.filter((r) => r.pick >= group.low && r.pick <= group.high);
        const v = picks.map((p) => [
          p.history[i + 1].gp - p.history[i].gp,
          p.history[i + 1].min - p.history[i].min,
        ]);
        deepStrictEqual(group.series[i], {
          n: picks.length,
          played: v.filter(([g]) => g > 0).length,
          regular: v.filter(([g, m]) => g >= 30 && m >= 15 * g).length,
          minutes10: 10 * v.reduce((n, [, m]) => n + m, 0),
        });
      }
    }
    if (year > 2027 && year <= 2066) {
      const ages = Array<number | null>(60).fill(null);
      for (const r of archive.rows) {
        ok(Number.isInteger(r.pick) && r.pick >= 1 && r.pick <= 60);
        equal(ages[r.pick - 1], null);
        const record = state.scouting.world.history[r.prospectId].years.find((t) => t.year === year);
        ok(record, year + '년 ' + r.pick + '순위 지명 당시 기록 누락');
        ok(Number.isInteger(record.age) && record.age >= 18 && record.age <= 30);
        ages[r.pick - 1] = record.age;
      }
      classes.push({ year, ages, series: table });
    }
  }
  equal(classes.length, 39);
  equal(complete, 445);
  equal(matched, 600);
  console.log(name, complete, '기수·시즌의 6구간 검증, 첫 지명 기수', matched, '개 선수·시즌을 대조함');
  return { mode: path.mode, seed: path.seed, club: path.club, complete, matched, classes };
}
equal(files.length, new Set(files).size);
const results = files.map(check);
writeFileSync(out, JSON.stringify(results) + '\n');
