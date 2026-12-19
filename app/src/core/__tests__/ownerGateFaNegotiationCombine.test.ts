import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import {
  createInitialFrontOfficeState,
  evaluateOwnerLuxuryTaxGate,
  requestOwnerBudgetApproval,
} from '../cba/frontOfficeEngine';
import {
  advanceFaNegotiationRound,
  getRecommendedRolePromiseForFa,
} from '../cba/freeAgencyEngine';
import {
  advanceScoutingByDate,
  applyCombineMeasurablesAndBoardShifts,
  computeProspectFogOfWar,
  createInitialScoutingState,
  inviteProspectToPrivateWorkout,
} from '../schedule-draft/scoutingEngine';
import type { FreeAgent, LeagueDataFile } from '../../types/game';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

describe('Phase 30: Owner Luxury Tax Gate · Multi-Round FA Negotiation · Combine/Medical/Fog of War', () => {
  const { cba, teams, draft2027 } = leagueData;

  it('Owner Luxury Tax Gate blocks payroll-increasing FA/Trade/S&T over ceiling and unlocks after approval', () => {
    const baseTeam = structuredClone(teams[0]);
    baseTeam.payroll = cba.luxuryTax + 5_000_000;
    baseTeam.cbaHistory = {
      taxpayerSeasons: [2023, 2024, 2025],
      secondApronSeasons: baseTeam.cbaHistory?.secondApronSeasons ?? [],
      frozenFirstRoundPicks: baseTeam.cbaHistory?.frozenFirstRoundPicks ?? [],
    }; // Repeater taxpayer

    const fo = createInitialFrontOfficeState(baseTeam, teams, cba, '2026-11-15');
    fo.ownerArchetype = 'tax_saver';
    fo.gmTrust = 78;

    // 1) Payroll-reducing trade always passes automatically
    const dumpGate = evaluateOwnerLuxuryTaxGate({
      team: baseTeam,
      projectedPayroll: baseTeam.payroll - 4_000_000,
      context: 'trade',
      frontOffice: fo,
      cba,
      seasonStartYear: 2026,
      dealLabel: '샐러리 덤프 트레이드',
    });
    expect(dumpGate.allowed).toBe(true);
    expect(dumpGate.requiresApproval).toBe(false);

    // 2) Payroll-increasing Trade / FA / S&T pushing toward 2nd Apron is blocked until approved
    const projectedPayroll = cba.secondApron + 4_000_000;
    for (const context of ['trade', 'fa', 'snt'] as const) {
      const gate = evaluateOwnerLuxuryTaxGate({
        team: baseTeam,
        projectedPayroll,
        context,
        frontOffice: fo,
        cba,
        seasonStartYear: 2026,
        dealLabel: `테스트 ${context}`,
      });
      expect(gate.allowed).toBe(false);
      expect(gate.requiresApproval).toBe(true);
      expect(gate.luxuryTaxDelta).toBeGreaterThan(0);
      expect(gate.approvalChancePct).toBeGreaterThanOrEqual(8);
    }

    // 3) Rejection lowers gmTrust and keeps gate blocked
    const rejected = requestOwnerBudgetApproval({
      team: baseTeam,
      projectedPayroll,
      context: 'trade',
      frontOffice: fo,
      cba,
      seasonStartYear: 2026,
      currentDate: '2026-11-15',
      dealLabel: '대형 스타 트레이드',
      roll: 99,
    });
    expect(rejected.approved).toBe(false);
    expect(rejected.frontOffice.gmTrust).toBeLessThan(fo.gmTrust);

    // 4) Approval raises approvedCeiling and unlocks the same trade
    const approved = requestOwnerBudgetApproval({
      team: baseTeam,
      projectedPayroll,
      context: 'trade',
      frontOffice: fo,
      cba,
      seasonStartYear: 2026,
      currentDate: '2026-11-15',
      dealLabel: '대형 스타 트레이드',
      roll: 0,
    });
    expect(approved.approved).toBe(true);
    expect(approved.frontOffice.budgetApproval?.approvedCeiling).toBeGreaterThanOrEqual(projectedPayroll);

    const recheck = evaluateOwnerLuxuryTaxGate({
      team: baseTeam,
      projectedPayroll,
      context: 'trade',
      frontOffice: approved.frontOffice,
      cba,
      seasonStartYear: 2026,
      dealLabel: '대형 스타 트레이드',
    });
    expect(recheck.allowed).toBe(true);
    expect(recheck.requiresApproval).toBe(false);
  });

  it('Multi-Round Interactive FA Negotiation responds to lowballs, role promises, counter-proposals, and walk-aways', () => {
    const team = structuredClone(teams[0]);
    team.wins = 45;
    team.losses = 20;

    const fa: FreeAgent = {
      id: 'fa-test-star',
      name: 'Marcus Sterling',
      pos: 'SF',
      age: 26,
      ovr: 84,
      askingSalary: 22_000_000,
      expectedDeal: '3년 $66.0M',
      draft: '2019 1R #14',
      note: 'Two-Way Wing',
      ratings: { off: 83, def: 84, sht: 84, ply: 78, ath: 84, iq: 82 },
    };

    expect(getRecommendedRolePromiseForFa(fa)).toBe('starter');

    // Round 1: Lowball salary + mismatched role promise ('mentor') -> counter & patience drop
    const r1 = advanceFaNegotiationRound({
      session: null,
      fa,
      team,
      offer: {
        years: 1,
        firstYearSalary: 11_000_000,
        option: 'TO',
        hasNtc: false,
        rolePromise: 'mentor',
        exceptionUsed: 'non_tax_mle',
      },
      annualRaisePct: 0.05,
      competingOffers: [],
      cba,
      currentDate: '2027-07-02',
    });
    expect(r1.session.status).toBe('active');
    expect(r1.turn.status).toBe('counter');
    expect(r1.session.round).toBe(1);
    expect(r1.session.patience).toBeLessThan(100);
    expect(r1.turn.counterProposal).toBeDefined();
    expect(r1.turn.breakdown.role).toBeLessThan(55);

    // Round 2: Apply agent counter-proposal (salary + years + PO + starter role) -> agreed!
    const counter = r1.turn.counterProposal!;
    const r2 = advanceFaNegotiationRound({
      session: r1.session,
      fa,
      team,
      offer: {
        years: counter.years,
        firstYearSalary: Math.max(counter.firstYearSalary, fa.askingSalary),
        option: counter.option,
        hasNtc: false,
        rolePromise: counter.rolePromise,
        exceptionUsed: 'cap_space',
      },
      annualRaisePct: 0.05,
      competingOffers: [],
      cba,
      currentDate: '2027-07-02',
    });
    expect(r2.session.status).toBe('agreed');
    expect(r2.session.round).toBe(2);
    expect(r2.turn.breakdown.role).toBeGreaterThanOrEqual(80);

    // Repeated insult lowballs lead to walk-away with 5-day cooldown
    let cur = r1.session;
    for (let i = 0; i < 4 && cur.status !== 'walked_away'; i += 1) {
      cur = advanceFaNegotiationRound({
        session: cur,
        fa,
        team,
        offer: {
          years: 1,
          firstYearSalary: cba.vetMinCapHit,
          option: 'TO',
          hasNtc: false,
          rolePromise: 'mentor',
          exceptionUsed: 'vet_min',
        },
        annualRaisePct: 0.05,
        competingOffers: [],
        cba,
        currentDate: '2027-07-02',
      }).session;
    }
    expect(cur.status).toBe('walked_away');
    expect(cur.cooldownUntilDate).toBe('2027-07-07');
  });

  it('Combine Measurables trigger Big Board Risers/Fallers, Medical Red Flags, and Fog of War precision progression', () => {
    const prospects = structuredClone(draft2027);
    const scouting = createInitialScoutingState(prospects, 2027);

    // 1) Fog of War narrows strictly from media -> tracking -> scouted -> workout and always contains true OVR
    const sample = prospects[0];
    const fogMedia = computeProspectFogOfWar(sample, 'media', false);
    const fogTrack = computeProspectFogOfWar(sample, 'tracking', false);
    const fogScout = computeProspectFogOfWar(sample, 'scouted', false);
    const fogWork = computeProspectFogOfWar(sample, 'workout', true);

    expect(fogMedia.uncertaintyBand).toBeGreaterThan(fogTrack.uncertaintyBand);
    expect(fogTrack.uncertaintyBand).toBeGreaterThan(fogScout.uncertaintyBand);
    expect(fogScout.uncertaintyBand).toBeGreaterThan(fogWork.uncertaintyBand);
    expect(fogWork.confidencePct).toBeGreaterThan(fogMedia.confidencePct);
    for (const f of [fogMedia, fogTrack, fogScout, fogWork]) {
      expect(sample.ovr).toBeGreaterThanOrEqual(f.ovrMin);
      expect(sample.ovr).toBeLessThanOrEqual(f.ovrMax);
    }

    // Initially medical reports are hidden before Combine/Workout
    expect(scouting.reports[sample.id]?.medicalReport?.revealed).toBe(false);

    // 2) Private Workout reveals medical report early and narrows Fog of War to ±1
    const lotteryTeams = structuredClone(teams).map((t, idx) => ({
      ...t,
      wins: 15 + idx * 2,
      losses: 67 - idx * 2,
    }));
    const workoutRes = inviteProspectToPrivateWorkout({
      scouting,
      prospect: sample,
      userTeam: lotteryTeams[0],
      allTeams: lotteryTeams,
      currentDate: '2027-04-20',
      offseason: null,
    });
    expect(workoutRes.status).toBe('completed');
    const workoutRep = workoutRes.scouting.reports[sample.id];
    expect(workoutRep.medicalReport?.revealed).toBe(true);
    expect(workoutRep.fogOfWar?.uncertaintyBand).toBe(1);

    // 3) May Chicago Combine shifts Big Board ranks (Risers & Fallers) and reveals all Medical Red Flags
    const combineApplied = applyCombineMeasurablesAndBoardShifts(scouting, prospects);
    const movers = combineApplied.scouting.combineMoversSummary;
    expect(movers).toBeDefined();
    expect(movers!.riserIds.length).toBeGreaterThan(0);
    expect(movers!.fallerIds.length).toBeGreaterThan(0);
    expect(movers!.redFlagIds.length).toBeGreaterThan(0);

    // Ranks remain strictly 1..N after Combine re-sort
    expect(combineApplied.prospects.map((p) => p.rank)).toEqual(
      combineApplied.prospects.map((_, i) => i + 1)
    );

    // Every Red Flag prospect has revealed medicalReport and combineMovement
    for (const rfId of movers!.redFlagIds) {
      const rep = combineApplied.scouting.reports[rfId];
      expect(rep.medicalReport?.revealed).toBe(true);
      expect(rep.medicalReport?.severity).toBe('red_flag');
      expect(rep.combineMovement).toBeDefined();
    }

    // 4) advanceScoutingByDate on 2027-05-18 returns updatedProspects & combineJustUnlocked
    const adv = advanceScoutingByDate(scouting, prospects, '2027-05-18', 'r2');
    expect(adv.combineJustUnlocked).toBe(true);
    expect(adv.scouting?.combineCompleted).toBe(true);
    expect(adv.updatedProspects).toBeDefined();
    expect(adv.scouting?.combineMoversSummary?.riserIds.length).toBeGreaterThan(0);
  });
});
