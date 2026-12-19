import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile } from '../../types/game';
import { computeProgressiveLuxuryTax } from '../cba/businessEngine';
import {
  buildFiveYearPresetScenario,
  computeLuxuryTaxBreakdown,
  createDefaultFiveYearScenario,
  simulateFiveYearCapPlan,
} from '../cba/fiveYearCapPlannerEngine';
import { createInitialFrontOfficeState } from '../cba/frontOfficeEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function makeTeamFixture(teamId = 'LAL') {
  const teams = structuredClone(leagueData.teams);
  const team = teams.find((t) => t.id === teamId) ?? teams[0];
  const cba = structuredClone(leagueData.cba);
  const currentDate = '2026-10-25';
  const frontOffice = createInitialFrontOfficeState(team, teams, cba, currentDate);
  return { team, teams, cba, currentDate, frontOffice, seasonStartYear: 2026 };
}

describe('Phase 35-C — 5개년 사치세·리피터·에이프런 시뮬레이터 & 캡 플래너', () => {
  it('1) computeLuxuryTaxBreakdown이 businessEngine.computeProgressiveLuxuryTax와 $1 오차 없이 일치한다', () => {
    const taxLine = leagueData.cba.luxuryTax;
    const testPayrolls = [taxLine - 5_000_000, taxLine + 3_500_000, taxLine + 14_200_000, taxLine + 37_800_000];

    for (const payroll of testPayrolls) {
      for (const isRepeater of [false, true]) {
        const bd = computeLuxuryTaxBreakdown(payroll, taxLine, isRepeater);
        const ref = computeProgressiveLuxuryTax(payroll, taxLine, isRepeater);
        expect(bd.totalLuxuryTaxBill).toBe(ref);
        if (payroll > taxLine && isRepeater) {
          expect(bd.repeaterSurcharge).toBe(Math.round(payroll - taxLine));
          expect(bd.baseLuxuryTaxBill + bd.repeaterSurcharge).toBe(bd.totalLuxuryTaxBill);
        }
      }
    }
  });

  it('2) 리피터 사치세 동적 전파: 직전 2시즌 과세 구단이 Y0에도 과세하면 Y1부터 리피터 중과세(+$1.00)가 자동 발동한다', () => {
    const { team, cba, currentDate, frontOffice, seasonStartYear } = makeTeamFixture('LAL');
    team.cbaHistory = {
      taxpayerSeasons: [2024, 2025],
      secondApronSeasons: [],
      frozenFirstRoundPicks: [],
    };

    // Add large 3-year simulated signing so Y0 & Y1 are guaranteed above luxury tax
    const scenario = createDefaultFiveYearScenario(7);
    scenario.simulatedSignings = [
      {
        id: 'sim-star',
        label: '가상 대형 스타',
        startSeasonYear: seasonStartYear,
        years: 3,
        firstYearSalary: 45_000_000,
        annualRaisePct: 0.08,
      },
    ];

    const plan = simulateFiveYearCapPlan({
      team,
      cba,
      frontOffice,
      currentDate,
      seasonStartYear,
      scenario,
    });

    expect(plan.years[0].taxpayerSeasonsLast4).toBe(2);
    expect(plan.years[0].isRepeater).toBe(false);
    expect(plan.years[0].isTaxpayerThisYear).toBe(true);

    // Because Y0 (2026) was a taxpayer season, Y1 (2027) now has 3/4 taxpayer seasons -> Repeater ON!
    expect(plan.years[1].taxpayerSeasonsLast4).toBe(3);
    expect(plan.years[1].isRepeater).toBe(true);
    expect(plan.years[1].becomesRepeaterThisYear).toBe(true);
    expect(plan.years[1].repeaterSurcharge).toBeGreaterThan(0);
    expect(plan.totals.firstRepeaterYear).toBe(plan.years[1].seasonLabel);
  });

  it('3) 2nd Apron 5년 창 추적: 3회 이상 2nd Apron 초과 시 7년 뒤 1R 픽 동결 및 #30 강등 경보가 발동한다', () => {
    const { team, cba, currentDate, frontOffice, seasonStartYear } = makeTeamFixture('BOS');
    team.cbaHistory = {
      taxpayerSeasons: [2024, 2025],
      secondApronSeasons: [2024, 2025],
      frozenFirstRoundPicks: [],
    };

    const scenario = createDefaultFiveYearScenario(5);
    scenario.simulatedSignings = [
      {
        id: 'sim-supermax',
        label: '슈퍼맥스 추가',
        startSeasonYear: seasonStartYear,
        years: 3,
        firstYearSalary: 55_000_000,
        annualRaisePct: 0.08,
      },
    ];

    const plan = simulateFiveYearCapPlan({
      team,
      cba,
      frontOffice,
      currentDate,
      seasonStartYear,
      scenario,
    });

    expect(plan.years[0].isOverSecondApronThisYear).toBe(true);
    expect(plan.years[0].secondApronSeasonsLast5).toBe(3);
    expect(plan.years[0].triggersPickFreeze).toBe(true);
    expect(plan.years[0].freezeTargetYear).toBe(seasonStartYear + 7);
    expect(plan.years[0].triggersPickMoveTo30).toBe(true);
    expect(plan.years[0].ownerGateRequired).toBe(true);
  });

  it('4) What-If 시뮬레이션: PO/TO 거부·가상 스트레치 프로비전·가상 FA 영입이 기준선 대비 사치세 증감을 정확히 반영한다', () => {
    const { team, cba, currentDate, frontOffice, seasonStartYear } = makeTeamFixture('LAL');
    const baseScenario = createDefaultFiveYearScenario(7);
    const basePlan = simulateFiveYearCapPlan({
      team,
      cba,
      frontOffice,
      currentDate,
      seasonStartYear,
      scenario: baseScenario,
    });

    // 4-A) Adding a $30M 4-year signing increases 5-year payroll & luxury tax
    const addScenario = createDefaultFiveYearScenario(7);
    addScenario.simulatedSignings = [
      {
        id: 'sim-fa-1',
        label: '올스타 윙 영입',
        startSeasonYear: seasonStartYear,
        years: 4,
        firstYearSalary: 30_000_000,
        annualRaisePct: 0.05,
      },
    ];
    const addPlan = simulateFiveYearCapPlan({
      team,
      cba,
      frontOffice,
      currentDate,
      seasonStartYear,
      scenario: addScenario,
    });
    expect(addPlan.totals.totalFiveYearPayroll).toBeGreaterThan(basePlan.totals.totalFiveYearPayroll);
    expect(addPlan.totals.taxDeltaVsBaseline).toBeGreaterThan(0);

    // 4-B) Declining an upcoming PO/TO reduces that season's payroll vs baseline
    if (basePlan.optionCandidates.length > 0) {
      const targetOpt = basePlan.optionCandidates[0];
      const optScenario = createDefaultFiveYearScenario(7);
      optScenario.optionOverrides[targetOpt.key] = 'decline';
      const optPlan = simulateFiveYearCapPlan({
        team,
        cba,
        frontOffice,
        currentDate,
        seasonStartYear,
        scenario: optScenario,
      });
      const yrObj = optPlan.years.find((y) => y.seasonStartYear === targetOpt.seasonStartYear)!;
      expect(yrObj.payrollDeltaVsBaseline).toBeLessThan(0);
    }

    // 4-C) Virtual stretch provision reduces Y0 payroll and adds simulated stretched entry across future years
    expect(basePlan.stretchCandidates.length).toBeGreaterThan(0);
    const stCand = basePlan.stretchCandidates[0];
    const stretchScenario = createDefaultFiveYearScenario(7);
    stretchScenario.simulatedStretchPlayerIds = [stCand.playerId];
    const stretchPlan = simulateFiveYearCapPlan({
      team,
      cba,
      frontOffice,
      currentDate,
      seasonStartYear,
      scenario: stretchScenario,
    });
    expect(stretchPlan.years[0].payrollDeltaVsBaseline).toBeLessThan(0);
    expect(stretchPlan.years[0].stretchedEntries.some((e) => e.isSimulated)).toBe(true);
    expect(stretchPlan.years[1].stretchedDeadCap).toBeGreaterThanOrEqual(stCand.quote.annualDeadCap);
  });

  it('5) 4종 전략 프리셋(baseline / avoid_second_apron / reset_repeater / all_in_star)이 정상 생성된다', () => {
    const { team, cba, currentDate, frontOffice, seasonStartYear } = makeTeamFixture('LAL');
    const allIn = buildFiveYearPresetScenario({
      preset: 'all_in_star',
      team,
      cba,
      frontOffice,
      currentDate,
      seasonStartYear,
      baseCapGrowthPct: 7,
    });
    expect(allIn.simulatedSignings.length).toBe(1);

    const avoid2nd = buildFiveYearPresetScenario({
      preset: 'avoid_second_apron',
      team,
      cba,
      frontOffice,
      currentDate,
      seasonStartYear,
      baseCapGrowthPct: 7,
    });
    const avoidPlan = simulateFiveYearCapPlan({
      team,
      cba,
      frontOffice,
      currentDate,
      seasonStartYear,
      scenario: avoid2nd,
    });
    expect(avoidPlan.totals.taxDeltaVsBaseline).toBeLessThanOrEqual(0);
  });
});
