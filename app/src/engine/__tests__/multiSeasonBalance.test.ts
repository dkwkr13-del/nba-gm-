import { describe, expect, it } from 'vitest';
import { computeLeagueHealthSnapshot, type LeagueHealthSnapshot } from '../analytics/leagueBalanceAuditEngine';
import { runLeagueSim, withSeededRandom } from './helpers/leagueSimHarness';

const SEED_SWEEP = (
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.BALANCE_SEED_SWEEP ?? ''
)
  .split(',')
  .map((x) => Number(x.trim()))
  .filter((x) => Number.isFinite(x) && x > 0);

function runFullMultiSeasonAudit(numSeasons: number): LeagueHealthSnapshot[] {
  const snapshots: LeagueHealthSnapshot[] = [];
  runLeagueSim(numSeasons, {
    onSeasonEnd: ({ seasonLabel, startYear, teams, cba, draftClass, playerStats }) => {
      snapshots.push(
        computeLeagueHealthSnapshot({
          season: seasonLabel,
          seasonStartYear: startYear,
          teams,
          cba,
          upcomingDraftClass: draftClass,
          playerStats,
        })
      );
    },
  });
  return snapshots;
}

/** 기본 회귀 시드 — 시즌 시뮬레이션 전체(경기·부상·성장·FA·드래프트)를 결정론적으로 고정 */
const BALANCE_SEED = 20262027;

function logTelemetry(label: string, snapshots: LeagueHealthSnapshot[]): void {
  console.log(`[balance ${label}]`);
  console.table(
    snapshots.map((s) => ({
      season: s.season,
      capM: Number((s.salaryCap / 1e6).toFixed(1)),
      avgPayM: Number((s.avgPayroll / 1e6).toFixed(1)),
      payToCapPct: s.avgPayrollToCapPct,
      apron2: s.secondApronCount,
      underFloor: s.underFloorCount,
      roster: `${s.minRosterSize}-${s.maxRosterSize}`,
      avgOvr: s.avgLeagueOvr,
      ovr90p: s.superstars90Plus,
      avgAge: s.avgAge,
      wins: `${s.minWins}-${s.maxWins}`,
      ppgLead: s.scoringLeaderPpg,
      health: s.healthScore,
    }))
  );
}

function assertHealthyLeague(snap: LeagueHealthSnapshot): void {
  // 1. Cap & Payroll Economy Guardrails
  expect(snap.avgPayrollToCapPct).toBeGreaterThanOrEqual(88);
  expect(snap.avgPayrollToCapPct).toBeLessThanOrEqual(142);
  expect(snap.secondApronCount).toBeLessThanOrEqual(14);

  // 2. Roster Integrity
  expect(snap.minRosterSize).toBeGreaterThanOrEqual(12);
  expect(snap.maxRosterSize).toBeLessThanOrEqual(22);

  // 3. Talent & Age Pyramid Stability
  expect(snap.avgLeagueOvr).toBeGreaterThanOrEqual(73);
  expect(snap.avgLeagueOvr).toBeLessThanOrEqual(81);
  expect(snap.superstars90Plus).toBeGreaterThanOrEqual(4);
  expect(snap.superstars90Plus).toBeLessThanOrEqual(30);
  expect(snap.avgAge).toBeGreaterThanOrEqual(23.5);
  expect(snap.avgAge).toBeLessThanOrEqual(29.0);

  // 4. Draft Class Position Balance
  expect(snap.draftClassSize).toBeGreaterThanOrEqual(60);
  expect(Math.min(...Object.values(snap.draftPosDistribution))).toBeGreaterThanOrEqual(4);

  // 5. Standings & Scoring Parity
  //    실제 NBA 역대 범위: 최다승 73(2015-16 GSW) · 최소승 7(2023-24 이전 최저권, 1972-73 PHI 9승)
  //    → 82경기 시뮬레이션 분산을 고려해 최다 50~76 / 최소 7~34 허용
  expect(snap.maxWins).toBeGreaterThanOrEqual(50);
  expect(snap.maxWins).toBeLessThanOrEqual(76);
  expect(snap.minWins).toBeGreaterThanOrEqual(7);
  expect(snap.minWins).toBeLessThanOrEqual(34);
  expect(snap.scoringLeaderPpg).toBeGreaterThanOrEqual(24);
  expect(snap.scoringLeaderPpg).toBeLessThanOrEqual(42);
}

describe('Phase 17: 5-Season Consecutive League Balance & Economy Stress Test', () => {
  it('maintains realistic NBA cap inflation, apron counts, talent pyramid, draft class balance, and standings parity over 5 consecutive seasons (fixed seed)', () => {
    const snapshots = withSeededRandom(BALANCE_SEED, () => runFullMultiSeasonAudit(5));
    expect(snapshots).toHaveLength(5);
    logTelemetry(`seed=${BALANCE_SEED}`, snapshots);
    for (const snap of snapshots) assertHealthyLeague(snap);
  }, 30000);

  it('is fully deterministic under the same seed (재현성)', () => {
    const a = withSeededRandom(BALANCE_SEED, () => runFullMultiSeasonAudit(1));
    const b = withSeededRandom(BALANCE_SEED, () => runFullMultiSeasonAudit(1));
    expect(a[0].maxWins).toBe(b[0].maxWins);
    expect(a[0].minWins).toBe(b[0].minWins);
    expect(a[0].scoringLeaderPpg).toBe(b[0].scoringLeaderPpg);
    expect(a[0].avgLeagueOvr).toBe(b[0].avgLeagueOvr);
  }, 30000);

  // 수동 시드 스윕: BALANCE_SEED_SWEEP=1,2,3 npx vitest run multiSeasonBalance
  it.skipIf(SEED_SWEEP.length === 0)('seed sweep robustness (opt-in)', () => {
    for (const seed of SEED_SWEEP) {
      const snapshots = withSeededRandom(seed, () => runFullMultiSeasonAudit(5));
      logTelemetry(`seed=${seed}`, snapshots);
      for (const snap of snapshots) assertHealthyLeague(snap);
    }
  }, 600000);
});
