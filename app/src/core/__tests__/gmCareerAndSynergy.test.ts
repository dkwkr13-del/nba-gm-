import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, PlayoffState, Team } from '../../types/game';
import { advanceDevelopmentProgress, createInitialDevelopmentState } from '../analytics/analyticsDevEngine';
import { computeFacilityBonuses, createInitialBusinessState } from '../cba/businessEngine';
import { evaluateFaOfferInterest } from '../cba/freeAgencyEngine';
import { createInitialFrontOfficeState } from '../cba/frontOfficeEngine';
import {
  applyGmCareerDecision,
  createInitialGmCareerState,
  evaluateSeasonEndCareer,
} from '../analytics/gmCareerEngine';
import { buildPreseasonProgressionReport, rolloverToNextSeason } from '../schedule-draft/offseasonEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function cloneTeams(): Team[] {
  return structuredClone(leagueData.teams).map((t) => ({
    ...t,
    wins: 48,
    losses: 34,
    homeWins: 28,
    homeLosses: 13,
    awayWins: 20,
    awayLosses: 21,
    pointsFor: 9200,
    pointsAgainst: 8900,
    streak: 2,
    last10: ['W', 'W', 'L', 'W', 'W', 'W', 'L', 'W', 'L', 'W'],
  }));
}

describe('Phase 9B: Multi-Season GM Career, Owner Evaluation & Rival GM Offers', () => {
  it('awards S grade, salary raise, and 4 rival GM offers after a Championship + A+ business season', () => {
    const teams = cloneTeams();
    const lal = teams.find((t) => t.id === 'LAL')!;
    lal.wins = 60;
    lal.losses = 22;

    const fo = createInitialFrontOfficeState(lal, teams, leagueData.cba, '2026-10-01');
    fo.goals = fo.goals.map((g) => ({ ...g, progressPct: 100, status: 'achieved' }));
    const biz = createInitialBusinessState(lal);
    const career = createInitialGmCareerState();
    const champPlayoffs: PlayoffState = {
      stage: 'complete',
      eastSeeds: ['BOS'],
      westSeeds: ['LAL'],
      series: [],
      championId: 'LAL',
      finalsMvp: null,
    };

    const review = evaluateSeasonEndCareer({
      season: '2026-27',
      team: lal,
      allTeams: teams,
      frontOffice: fo,
      business: biz,
      playoffs: champPlayoffs,
      cba: leagueData.cba,
      career,
    });

    expect(review.overallGrade).toBe('S');
    expect(review.verdict).toBe('extended');
    expect(review.gmSalaryOffered).toBeGreaterThan(career.gmSalary);
    expect(review.jobOffers.length).toBeGreaterThanOrEqual(3);

    // Stay decision records ring & raises salary
    const stayed = applyGmCareerDecision({
      career,
      review,
      choice: { action: 'stay' },
    });
    expect(stayed.switched).toBe(false);
    expect(stayed.career.championships).toBe(1);
    expect(stayed.career.seasonsCompleted).toBe(1);
    expect(stayed.career.history).toHaveLength(1);
    expect(stayed.career.gmSalary).toBe(review.gmSalaryOffered);
  });

  it('fires GM when trust collapses & goals fail, and supports switching to a rival franchise', () => {
    const teams = cloneTeams();
    const lal = teams.find((t) => t.id === 'LAL')!;
    lal.wins = 22;
    lal.losses = 60;

    const fo = createInitialFrontOfficeState(lal, teams, leagueData.cba, '2026-10-01');
    fo.gmTrust = 35;
    fo.goals = fo.goals.map((g) => ({ ...g, progressPct: 15, status: 'failed' }));
    const biz = createInitialBusinessState(lal);
    const career = createInitialGmCareerState();

    const review = evaluateSeasonEndCareer({
      season: '2026-27',
      team: lal,
      allTeams: teams,
      frontOffice: fo,
      business: biz,
      playoffs: {
        stage: 'complete',
        eastSeeds: ['BOS'],
        westSeeds: ['OKC'],
        series: [],
        championId: 'BOS',
        finalsMvp: null,
      },
      cba: leagueData.cba,
      career,
    });

    expect(review.verdict).toBe('fired');
    expect(review.jobOffers.length).toBeGreaterThanOrEqual(3);

    const targetOffer = review.jobOffers[0];
    const switched = applyGmCareerDecision({
      career,
      review,
      choice: { action: 'switch', offerId: targetOffer.id },
    });
    expect(switched.switched).toBe(true);
    expect(switched.nextTeamId).toBe(targetOffer.teamId);
    expect(switched.career.gmSalary).toBe(targetOffer.annualSalary);
    expect(switched.career.history[0].fired).toBe(true);
  });
});

describe('Phase 12C: Facility Synergies & Preseason Growth/Decline Change Report', () => {
  it('computes Lv.5 facility synergy bonuses and accelerates focused training + boosts FA appeal', () => {
    const teams = cloneTeams();
    const lal = teams.find((t) => t.id === 'LAL')!;
    const bizLv5 = {
      ...createInitialBusinessState(lal),
      arenaLevel: 5,
      trainingFacilityLevel: 5,
    };
    const bonuses = computeFacilityBonuses(bizLv5);
    expect(bonuses.trainingSpeedMult).toBe(1.24);
    expect(bonuses.medicalProtectionBonus).toBe(12);
    expect(bonuses.faAppealBonus).toBeCloseTo(8.1, 1);
    expect(bonuses.offseasonYouthBonus).toBe(1);

    // Training slot progresses faster at Lv.5 than Lv.2
    const devBase = createInitialDevelopmentState(lal, teams, [], '2026-10-20');
    const young = lal.players.find((p) => p.age <= 25)!;
    devBase.trainingSlots[0].playerId = young.id;
    devBase.trainingSlots[0].progress = 0;

    const lv2Res = advanceDevelopmentProgress({
      team: lal,
      allTeams: teams,
      schedule: [],
      development: devBase,
      prevDate: '2026-10-20',
      currentDate: '2026-11-05',
      userGamesSimulated: 5,
      newLogs: [],
      trainingFacilityLevel: 2,
    });
    const lv5Res = advanceDevelopmentProgress({
      team: lal,
      allTeams: teams,
      schedule: [],
      development: devBase,
      prevDate: '2026-10-20',
      currentDate: '2026-11-05',
      userGamesSimulated: 5,
      newLogs: [],
      trainingFacilityLevel: 5,
    });
    expect(lv5Res.development.trainingSlots[0].progress).toBeGreaterThan(
      lv2Res.development.trainingSlots[0].progress
    );

    // FA interest increases with facilityAppealBonus
    const fa = structuredClone(leagueData.freeAgents[0]);
    const faBase = evaluateFaOfferInterest({
      fa,
      team: lal,
      years: 3,
      firstYearSalary: Math.max(leagueData.cba.vetMinCapHit, fa.askingSalary),
      annualRaisePct: 0.05,
      option: 'none',
      hasNtc: false,
      competingOffers: [],
      cba: leagueData.cba,
      facilityAppealBonus: 0,
    });
    const faBoosted = evaluateFaOfferInterest({
      fa,
      team: lal,
      years: 3,
      firstYearSalary: Math.max(leagueData.cba.vetMinCapHit, fa.askingSalary),
      annualRaisePct: 0.05,
      option: 'none',
      hasNtc: false,
      competingOffers: [],
      cba: leagueData.cba,
      facilityAppealBonus: bonuses.faAppealBonus,
    });
    expect(faBoosted.interestScore).toBeGreaterThan(faBase.interestScore);
  });

  it('produces complete Preseason Progression Report on season rollover with user & league risers/decliners', () => {
    const teams = cloneTeams();
    const rolled = rolloverToNextSeason(
      teams,
      structuredClone(leagueData.freeAgents),
      leagueData.cba,
      2027,
      7,
      { userTeamId: 'LAL', trainingFacilityLevel: 5 }
    );

    expect(rolled.progressionChanges.length).toBeGreaterThan(30);
    const report = buildPreseasonProgressionReport({
      season: '2027-28',
      userTeamId: 'LAL',
      changes: rolled.progressionChanges,
      retiredNames: rolled.retiredNames,
      trainingFacilityLevel: 5,
    });
    expect(report.userChanges.length).toBeGreaterThan(5);
    expect(report.leagueTopRisers.length).toBeGreaterThan(0);
    expect(report.leagueTopDecliners.length).toBeGreaterThan(0);
    expect(report.trainingFacilityLevel).toBe(5);
  });
});
