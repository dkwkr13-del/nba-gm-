import { describe, expect, it } from 'vitest';
import {
  ARCHETYPE_AUDIT_RANGES,
  computeArchetypeDistributionSnapshot,
  type ArchetypeDistributionSnapshot,
} from '../analytics/archetypeAuditEngine';
import { leagueData, runLeagueSim, withSeededRandom } from './helpers/leagueSimHarness';

const AUDIT_SEED = 20262027;
const SEASONS = 10;

const SEED_SWEEP = (
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.ARCHETYPE_SEED_SWEEP ?? ''
)
  .split(',')
  .map((x) => Number(x.trim()))
  .filter((x) => Number.isFinite(x) && x > 0);

function runArchetypeAudit(seasons: number): ArchetypeDistributionSnapshot[] {
  const snaps: ArchetypeDistributionSnapshot[] = [
    computeArchetypeDistributionSnapshot({
      season: '2026-27',
      teams: leagueData.teams,
      freeAgents: leagueData.freeAgents,
      currentDate: '2026-10-01',
    }),
  ];
  runLeagueSim(seasons, {
    onOffseasonEnd: ({ seasonLabel, startYear, teams, freeAgents }) => {
      snaps.push(
        computeArchetypeDistributionSnapshot({ season: seasonLabel, teams, freeAgents, currentDate: `${startYear}-10-01` })
      );
    },
  });
  return snaps;
}

function logTable(label: string, snaps: ArchetypeDistributionSnapshot[]) {
  console.log(`[archetype audit ${label}]`);
  console.table(
    snaps.map((s) => ({
      season: s.season,
      n: s.playerCount,
      SS: `${s.tierCounts.SS} (${(s.ssRate * 100).toFixed(1)}%)`,
      AS: `${s.tierCounts.AS} (${(s.asRate * 100).toFixed(1)}%)`,
      hog: `${s.ballHogCount} (${(s.ballHogRate * 100).toFixed(1)}%)`,
      top: `${s.topCode} ${(s.topCodeShare * 100).toFixed(1)}%`,
      codes: s.distinctCodes,
      hd: `${(s.hiddenHolderRate * 100).toFixed(1)}%`,
      rev: s.revealedHiddenCount,
      evo: s.transitionsThisSeason,
      draftN: s.draftRetro.evaluated,
      boom: `${(s.draftRetro.boomRate * 100).toFixed(1)}%`,
      bust: `${(s.draftRetro.bustRate * 100).toFixed(1)}%`,
      starFail: s.draftRetro.starTemplateBustRate,
      rpStar: s.draftRetro.rpTemplateStarRate,
      warn: s.warnings.length,
    }))
  );
  for (const s of snaps) if (s.warnings.length) console.log(s.season, s.warnings.join(' | '));
}

describe('Phase 24 · 10시즌 아키타입 분포 감사', () => {
  it('10시즌 내내 SS·볼호그·쏠림·HD·붐/버스트 비율이 현실 범위 유지 (고정 시드)', () => {
    const snaps = withSeededRandom(AUDIT_SEED, () => runArchetypeAudit(SEASONS));
    logTable(`seed=${AUDIT_SEED}`, snaps);
    expect(snaps).toHaveLength(SEASONS + 1);
    for (const s of snaps) {
      expect(s.warnings, `${s.season}: ${s.warnings.join(' | ')}`).toEqual([]);
    }
    // 시즌 종료 진화가 실제로 일어남 (정체된 생태계 X)
    const evoTotal = snaps.slice(1).reduce((a, s) => a + s.transitionsThisSeason, 0);
    expect(evoTotal).toBeGreaterThan(SEASONS * 10);
    // 드래프트 회고가 충분한 표본으로 평가됨 (마지막 시즌: 2027~ 클래스 다수)
    const last = snaps[snaps.length - 1];
    expect(last.draftRetro.classesEvaluated).toBeGreaterThanOrEqual(6);
    // 템플릿은 성공을 보장하지 않음: SS/AS 템플릿 실패 사례 + RP 템플릿 스타 전환 사례 모두 존재
    expect(last.draftRetro.starTemplateBustRate ?? 0).toBeGreaterThan(0);
    expect(last.draftRetro.rpTemplateStarRate ?? 0).toBeGreaterThan(0);
    // 볼호그·SS 가 장기적으로 소멸하거나 폭증하지 않음 (첫 시즌 대비 드리프트 제한)
    expect(Math.abs(last.ssRate - snaps[0].ssRate)).toBeLessThanOrEqual(0.04);
    expect(Math.abs(last.ballHogRate - snaps[0].ballHogRate)).toBeLessThanOrEqual(0.04);
  }, 180000);

  it('허용 범위 상수 sanity', () => {
    expect(ARCHETYPE_AUDIT_RANGES.ballHogRate[0]).toBeLessThan(0.03);
    expect(ARCHETYPE_AUDIT_RANGES.ballHogRate[1]).toBeGreaterThan(0.05);
  });

  // 수동 시드 스윕: ARCHETYPE_SEED_SWEEP=1,2,3 npx vitest run multiSeasonArchetypeAudit
  it.skipIf(SEED_SWEEP.length === 0)('seed sweep robustness (opt-in)', () => {
    for (const seed of SEED_SWEEP) {
      const snaps = withSeededRandom(seed, () => runArchetypeAudit(SEASONS));
      logTable(`seed=${seed}`, snaps);
      for (const s of snaps) expect(s.warnings, `seed ${seed} ${s.season}`).toEqual([]);
    }
  }, 1800000);
});
