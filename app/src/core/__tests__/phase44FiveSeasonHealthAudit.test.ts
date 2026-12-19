import { describe, expect, it } from 'vitest';
import { getBaseLeagueData } from '../../data/leagueRepository';
import {
  auditCurrentLeagueIntegrity,
  formatFiveSeasonAuditMarkdown,
  runFiveSeasonIntegratedStressAudit,
} from '../analytics/fiveSeasonHealthAuditEngine';
import { useGameStore } from '../../state/gameStore';

describe('Phase 44 (P0-1): 5-Season Integrated League Health, CBA Inflation, 65G Awards & Full System Stress Audit', () => {
  it('passes all 8 integrity invariants across 5 consecutive full NBA seasons (6,150 games) with 0 jersey collisions, 0 payroll mismatches, 0 NaN errors, and 100% 65-game award compliance', () => {
    const report = runFiveSeasonIntegratedStressAudit({
      baseLeagueData: getBaseLeagueData(),
      numSeasons: 5,
      seed: 20262031,
      capGrowthRatePct: 7,
    });

    console.log('[Phase 44 · 5-Season Integrated Audit]');
    console.table(
      report.seasons.map((r) => ({
        season: r.seasonLabel,
        capM: Number((r.salaryCap / 1e6).toFixed(1)),
        avgPayM: Number((r.avgPayroll / 1e6).toFixed(1)),
        payCapPct: r.avgPayrollToCapPct,
        apron2: r.secondApronCount,
        stdRoster: `${r.minStandardRoster}-${r.maxStandardRoster}`,
        twMax: r.maxTwoWayRoster,
        jerseyCol: r.jerseyCollisionCount,
        payMismatch: r.payrollMismatchCount,
        award65: r.award65Compliant,
        ovr90p: r.superstars90Plus,
        ssPct: r.ssRatePct,
        bhPct: r.ballHogRatePct,
        overtakes: r.newMilestoneOvertakes,
        stretchM: Number((r.stretchCanaryDeadCap / 1e6).toFixed(2)),
        health: r.healthScore,
      }))
    );

    expect(report.seasons).toHaveLength(5);
    expect(report.totalGamesSimulated).toBe(6150);
    expect(report.overallStatus).not.toBe('FAIL');
    expect(report.overallScore).toBeGreaterThanOrEqual(85);

    // Zero-tolerance invariants across all 5 seasons
    expect(report.totalJerseyCollisions).toBe(0);
    expect(report.totalIntegrityErrors).toBe(0);
    expect(report.award65CompliancePct).toBe(100);
    expect(report.totalMilestoneOvertakes).toBeGreaterThan(0);

    for (const s of report.seasons) {
      expect(s.payrollMismatchCount).toBe(0);
      expect(s.jerseyCollisionCount).toBe(0);
      expect(s.duplicateOvertakeKeys).toBe(0);
      expect(s.minStandardRoster).toBeGreaterThanOrEqual(12);
      expect(s.maxStandardRoster).toBeLessThanOrEqual(15);
      expect(s.maxTwoWayRoster).toBeLessThanOrEqual(3);
      expect(s.avgPayrollToCapPct).toBeGreaterThanOrEqual(88);
      expect(s.avgPayrollToCapPct).toBeLessThanOrEqual(142);
    }

    // Stretch provision canary carried over from Season 1 into Season 2
    expect(report.seasons[0].stretchCanaryDeadCap).toBeGreaterThan(0);
    expect(report.seasons[1].stretchCanaryDeadCap).toBeGreaterThan(0);

    // Markdown export contains complete audit summary
    const md = formatFiveSeasonAuditMarkdown(report);
    expect(md).toContain('5시즌 통합 리그 건전성 감사 보고서');
    expect(md).toContain(report.checksumHex);
  }, 45000);

  it('audits live Zustand store state cleanly with 0 collisions, 0 payroll mismatches, and 0 schema errors', async () => {
    await useGameStore.getState().selectTeam('LAL');
    const st = useGameStore.getState();
    const liveAudit = auditCurrentLeagueIntegrity({
      season: st.season,
      seasonStartYear: st.seasonStartYear,
      currentDate: st.currentDate,
      teams: st.teams,
      freeAgents: st.freeAgents,
      cba: st.cba,
      leagueRecords: st.leagueRecords,
      currentAwards: st.currentAwards,
      playerStats: st.playerStats,
    });

    expect(liveAudit.jerseyCollisionCount).toBe(0);
    expect(liveAudit.payrollMismatchCount).toBe(0);
    expect(liveAudit.integrityErrorCount).toBe(0);
    expect(liveAudit.overtakeDuplicateCount).toBe(0);
    expect(liveAudit.overallStatus).toBe('PASS');
    expect(liveAudit.overallScore).toBeGreaterThanOrEqual(90);
  });
});
