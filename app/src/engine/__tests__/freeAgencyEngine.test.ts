import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { FaContractOffer, LeagueDataFile, SignAndTradeProposal, Team } from '../../types/game';
import {
  advanceFreeAgencyDay,
  applySignAndTrade,
  computeContractTotalValue,
  computeTeamCapSheet,
  createEmptyExceptionUsage,
  createInitialFreeAgencyState,
  evaluateFaOfferInterest,
  evaluateSignAndTradeAI,
  finalizeFaSigningOnState,
  renouncePlayerBirdRights,
  toggleRfaQualifyingOffer,
  validateFaContractOffer,
  validateSignAndTrade,
} from '../freeAgencyEngine';
import { rolloverToNextSeason } from '../offseasonEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function setupJuly2027() {
  const baseTeams: Team[] = structuredClone(leagueData.teams).map((t) => ({
    ...t,
    wins: 41,
    losses: 41,
    homeWins: 22,
    homeLosses: 19,
    awayWins: 19,
    awayLosses: 22,
    pointsFor: 9000,
    pointsAgainst: 9000,
    streak: 0,
    last10: [],
  }));
  return rolloverToNextSeason(baseTeams, structuredClone(leagueData.freeAgents), leagueData.cba, 2027);
}

describe('Phase 6A: July Free Agency, Cap Holds, RFA 48h Matching, CBA Exceptions & Sign-and-Trade (BYC)', () => {
  it('generates Bird Rights, RFA QO & Cap Holds on rollover and unlocks Cap Space via Renounce', () => {
    const rolled = setupJuly2027();
    const cba = rolled.cba;

    // Verify rookie-scale expiring players became RFA with QO & Cap Hold (e.g., Scoot Henderson / Dereck Lively II)
    const rfas = rolled.freeAgents.filter((f) => f.isRfa);
    expect(rfas.length).toBeGreaterThanOrEqual(5);
    const sampleRfa = rfas[0];
    expect(sampleRfa.prevTeamId).toBeDefined();
    expect(sampleRfa.qoExtended).toBe(true);
    expect(sampleRfa.qoSalary).toBeGreaterThan(0);
    expect(sampleRfa.birdRights).toBe('full_bird');
    expect(sampleRfa.capHold).toBeGreaterThan(0);

    // Verify QO withdrawal converts RFA -> UFA cleanly
    const afterToggle = toggleRfaQualifyingOffer(rolled.freeAgents, sampleRfa.prevTeamId!, sampleRfa.id);
    const toggled = afterToggle.find((f) => f.id === sampleRfa.id)!;
    expect(toggled.qoExtended).toBe(false);
    expect(toggled.isRfa).toBe(false);

    // Pick a team with expiring FAs and verify Cap Hold drops and Cap Space increases upon Renounce
    const ownerTeam = rolled.teams.find((t) => t.id === sampleRfa.prevTeamId)!;
    // Lower committed payroll below cap so capSpace change is directly observable
    const lowPayrollTeam: Team = {
      ...ownerTeam,
      players: ownerTeam.players.slice(0, 8).map((p) => ({ ...p, salary: 10_000_000, isTwoWay: false })),
      payroll: 80_000_000,
    };

    const beforeSheet = computeTeamCapSheet(lowPayrollTeam, rolled.freeAgents, cba);
    expect(beforeSheet.capHoldsTotal).toBeGreaterThanOrEqual(sampleRfa.capHold!);

    const afterRenounceFAs = renouncePlayerBirdRights(rolled.freeAgents, lowPayrollTeam.id, sampleRfa.id);
    const afterSheet = computeTeamCapSheet(lowPayrollTeam, afterRenounceFAs, cba);
    expect(afterSheet.capHoldsTotal).toBe(beforeSheet.capHoldsTotal - sampleRfa.capHold!);
    expect(afterSheet.capSpace).toBeGreaterThan(beforeSheet.capSpace);
    expect(afterRenounceFAs.find((f) => f.id === sampleRfa.id)?.renounced).toBe(true);
  });

  it('strictly enforces 2026-27 NBA CBA Apron rules, Hard Cap triggers, RFA 2yr min & NTC eligibility', () => {
    const rolled = setupJuly2027();
    const cba = rolled.cba;
    const ufa = rolled.freeAgents.find((f) => !f.isRfa && f.ovr >= 78)!;
    const rfa = rolled.freeAgents.find((f) => f.isRfa)!;

    // 1. Over-2nd-Apron team blocked from NTMLE, BAE, TMLE, and S&T acquisition
    const apron2Team: Team = {
      ...rolled.teams[0],
      players: rolled.teams[0].players.filter((p) => !p.isTwoWay).slice(0, 12).map((p) => ({
        ...p,
        salary: Math.round((cba.secondApron + 12_000_000) / 12),
      })),
      payroll: cba.secondApron + 12_000_000,
      hardCap: null,
    };
    const sheet2 = computeTeamCapSheet(apron2Team, rolled.freeAgents, cba);
    expect(sheet2.apronStatus).toBe('second_apron');
    expect(sheet2.canUseNonTaxMle).toBe(false);
    expect(sheet2.canUseTaxMle).toBe(false);
    expect(sheet2.canUseBae).toBe(false);
    expect(sheet2.canAcquireSnt).toBe(false);

    const badMle = validateFaContractOffer({
      team: apron2Team,
      fa: ufa,
      years: 3,
      firstYearSalary: cba.nonTaxMle,
      option: 'none',
      hasNtc: false,
      exceptionUsed: 'non_tax_mle',
      freeAgents: rolled.freeAgents,
      cba,
      usage: createEmptyExceptionUsage(),
    });
    expect(badMle.valid).toBe(false);

    // 2. Team just below 1st Apron using NTMLE triggers 1st Apron Hard Cap & blocks exceeding 1st Apron
    // 1차선까지 500만 달러가 정확히 남도록 QO도 함께 계산한다.
    const charges = computeTeamCapSheet(rolled.teams[1],rolled.freeAgents,cba).qualifyingTotal + rolled.teams[1].deadCap;
    const nearFirstTeam: Team = {
      ...rolled.teams[1],
      players: rolled.teams[1].players.filter((p) => !p.isTwoWay).slice(0, 12).map((p) => ({
        ...p,
        salary: Math.round((cba.firstApron - 5_000_000 - charges) / 12),
      })),
      payroll: cba.firstApron - 5_000_000,
      hardCap: null,
    };
    const overFirstMle = validateFaContractOffer({
      team: nearFirstTeam,
      fa: ufa,
      years: 3,
      firstYearSalary: 8_000_000,
      option: 'none',
      hasNtc: false,
      exceptionUsed: 'non_tax_mle',
      freeAgents: rolled.freeAgents,
      cba,
      usage: createEmptyExceptionUsage(),
    });
    expect(overFirstMle.valid).toBe(false);
    expect(overFirstMle.triggersHardCap).toBe('1st');

    const legalSmallMle = validateFaContractOffer({
      team: nearFirstTeam,
      fa: ufa,
      years: 2,
      firstYearSalary: 4_000_000,
      option: 'PO',
      hasNtc: false,
      exceptionUsed: 'non_tax_mle',
      freeAgents: rolled.freeAgents,
      cba,
      usage: createEmptyExceptionUsage(),
    });
    expect(legalSmallMle.reasons).toEqual([]);
    // 제7조 §6(f)(5). 2년 이하 계약만 납세 MLE로 전환할 수 있다.
    expect(legalSmallMle.triggersHardCap).toBe('2nd');
    const long = validateFaContractOffer({
      team: nearFirstTeam, fa:ufa, years:3, firstYearSalary:4_000_000,
      option:'PO', hasNtc:false, exceptionUsed:'non_tax_mle',
      freeAgents:rolled.freeAgents, cba, usage:createEmptyExceptionUsage(),
    });
    expect(long.triggersHardCap).toBe('1st');
    expect(long.reasons.join()).toContain('14명');

    // 3. Opposing team RFA Offer Sheet must be >= 2 years
    const rivalTeam = rolled.teams.find((t) => t.id !== rfa.prevTeamId)!;
    const oneYrRfa = validateFaContractOffer({
      team: { ...rivalTeam, players: rivalTeam.players.slice(0, 10), payroll: 100_000_000, hardCap: null },
      fa: rfa,
      years: 1,
      firstYearSalary: cba.vetMinCapHit,
      option: 'none',
      hasNtc: false,
      exceptionUsed: 'vet_min',
      freeAgents: rolled.freeAgents,
      cba,
      usage: createEmptyExceptionUsage(),
    });
    expect(oneYrRfa.valid).toBe(false);
    expect(oneYrRfa.reasons.some((r) => r.includes('최소 2년'))).toBe(true);
  });

  it('evaluates player priority interest accurately with PO/TO/NTC options and rival competing offers', () => {
    const rolled = setupJuly2027();
    const cba = rolled.cba;
    const star = rolled.freeAgents.find((f) => f.ovr >= 82)!;
    const team = rolled.teams.find((t) => t.id === star.prevTeamId) ?? rolled.teams[0];

    const baseEval = evaluateFaOfferInterest({
      fa: star,
      team,
      years: 4,
      firstYearSalary: star.askingSalary,
      annualRaisePct: 0.08,
      option: 'none',
      hasNtc: false,
      competingOffers: [],
      cba,
    });

    const poNtcEval = evaluateFaOfferInterest({
      fa: star,
      team,
      years: 4,
      firstYearSalary: star.askingSalary,
      annualRaisePct: 0.08,
      option: 'PO',
      hasNtc: true,
      competingOffers: [],
      cba,
    });

    const toEval = evaluateFaOfferInterest({
      fa: star,
      team,
      years: 4,
      firstYearSalary: star.askingSalary,
      annualRaisePct: 0.08,
      option: 'TO',
      hasNtc: false,
      competingOffers: [],
      cba,
    });

    expect(poNtcEval.interestScore).toBeGreaterThan(baseEval.interestScore);
    expect(toEval.interestScore).toBeLessThan(baseEval.interestScore);
  });

  it('validates & executes integrated Sign-and-Trade (3-4yr, BYC 50% rule, 1st Apron hard cap lock)', () => {
    const rolled = setupJuly2027();
    const cba = rolled.cba;
    const faInit = createInitialFreeAgencyState({
      teams: rolled.teams,
      freeAgents: rolled.freeAgents,
      userTeamId: 'LAL',
      offseasonYear: 2027,
      cba,
    });

    // 7월 6일 효력 발생 이후 양 팀의 보유 자산으로 체결한다.
    faInit.freeAgency.isMoratorium = false;
    faInit.freeAgency.currentDate = faInit.freeAgency.moratoriumEndDate;
    // Pick a strong UFA from another team (not LAL)
    const targetUfa = faInit.freeAgents.find(
      (f) => f.prevTeamId && f.prevTeamId !== 'LAL' && !f.isRfa && !f.renounced && f.ovr >= 80
    )!;
    expect(targetUfa).toBeDefined();

    // Build a receiving team cleanly below 1st Apron with a matching mid-salary contract + pick
    const teams = structuredClone(faInit.teams);
    const recIdx = teams.findIndex((t) => t.id === 'LAL');
    const origIdx = teams.findIndex((t) => t.id === targetUfa.prevTeamId);
    teams[recIdx].players = teams[recIdx].players.filter((p) => !p.isTwoWay).slice(0, 12).map((p, i) => ({
      ...p,
      salary: i === 0 ? 18_000_000 : 12_000_000,
      contract: '2yr (2027-29)',
    }));
    teams[recIdx].payroll = teams[recIdx].players.reduce((a, p) => a + p.salary, 0);
    teams[recIdx].hardCap = null;

    // Ensure origin team has room for 1 incoming player (< 15 std)
    teams[origIdx].players = teams[origIdx].players.filter((p) => !p.isTwoWay).slice(0, 12);
    teams[origIdx].payroll = teams[origIdx].players.reduce((a, p) => a + p.salary, 0);
    teams[origIdx].hardCap = null;

    const sendPlayer = teams[recIdx].players[0]; // $18M matching contract
    const sntSalary = Math.max(20_000_000, Math.min(26_000_000, targetUfa.askingSalary));

    teams[recIdx].picks.secondRound['2028'] = 'Own';
    teams[recIdx].picks.secondRound['2029'] = 'Own';
    // Invalid 2-year S&T rejected
    const bad2Yr: SignAndTradeProposal = {
      faId: targetUfa.id,
      receivingTeamId: 'LAL',
      originTeamId: targetUfa.prevTeamId!,
      years: 2,
      firstYearSalary: sntSalary,
      option: 'PO',
      sendPlayerIds: [sendPlayer.id],
      sendPicks: [{ year: '2029', round: '2R', desc: 'Own 2R' }],
    };
    const badCheck = validateSignAndTrade({
      teams,
      freeAgents: faInit.freeAgents,
      freeAgency: faInit.freeAgency,
      proposal: bad2Yr,
      cba,
      seasonStartYear: 2027,
    });
    expect(badCheck.valid).toBe(false);

    // 옵션을 제외하고도 3년인 4년 계약
    const goodSnt: SignAndTradeProposal = {
      ...bad2Yr,
      years: 4,
      sendPicks: [
        { year: '2028', round: '2R', desc: 'Own 2R' },
        { year: '2029', round: '2R', desc: 'Own 2R' },
      ],
    };
    const goodCheck = validateSignAndTrade({
      teams,
      freeAgents: faInit.freeAgents,
      freeAgency: faInit.freeAgency,
      proposal: goodSnt,
      cba,
      seasonStartYear: 2027,
    });
    expect(goodCheck.reasons).toEqual([]);
    expect(goodCheck.valid).toBe(true);

    const ai = evaluateSignAndTradeAI({
      teams,
      freeAgents: faInit.freeAgents,
      freeAgency: faInit.freeAgency,
      proposal: goodSnt,
      cba,
      seasonStartYear: 2027,
    });
    expect(ai.originAccepted).toBe(true);

    const applied = applySignAndTrade({
      teams,
      freeAgents: faInit.freeAgents,
      freeAgency: faInit.freeAgency,
      proposal: goodSnt,
      cba,
      season: '2027-28',
    });

    const newLal = applied.teams.find((t) => t.id === 'LAL')!;
    const newOrig = applied.teams.find((t) => t.id === targetUfa.prevTeamId)!;
    expect(newLal.hardCap).toBe('1st'); // 1st Apron Hard Cap locked!
    expect(newLal.players.some((p) => p.name === targetUfa.name)).toBe(true);
    expect(newOrig.players.some((p) => p.id === sendPlayer.id)).toBe(true);
    expect(applied.freeAgents.some((f) => f.id === targetUfa.id)).toBe(false);
    expect(applied.freeAgency.teamExceptions['LAL'].sntAcquired).toBe(true);
  });

  it('progresses July 1-5 Moratorium verbal agreements into official July 6 signings and resolves RFA 48h clocks', () => {
    const rolled = setupJuly2027();
    const cba = rolled.cba;
    const init = createInitialFreeAgencyState({
      teams: rolled.teams,
      freeAgents: rolled.freeAgents,
      userTeamId: 'BOS',
      offseasonYear: 2027,
      cba,
    });

    expect(init.freeAgency.currentDate).toBe('2027-07-01');
    expect(init.freeAgency.isMoratorium).toBe(true);
    expect(init.freeAgency.offers.length).toBeGreaterThan(0);

    // Queue a user verbal agreement during Moratorium (July 1) + an opposing RFA offer sheet
    const ufa = init.freeAgents.find((f) => !f.isRfa && f.ovr <= 76)!;
    const rfa = init.freeAgents.find((f) => f.isRfa && f.prevTeamId !== 'BOS')!;
    const verbalOffer: FaContractOffer = {
      id: 'offer-test-verbal',
      faId: ufa.id,
      teamId: 'BOS',
      teamAbbr: 'BOS',
      years: 2,
      firstYearSalary: cba.vetMinCapHit,
      annualRaisePct: 0.05,
      totalValue: computeContractTotalValue(cba.vetMinCapHit, 2, 0.05),
      option: 'none',
      hasNtc: false,
      exceptionUsed: 'vet_min',
      submittedDate: '2027-07-01',
      status: 'verbal_agreed',
      interestScore: 85,
    };
    const rfaSheet: FaContractOffer = {
      id: 'offer-test-rfa',
      faId: rfa.id,
      teamId: 'BOS',
      teamAbbr: 'BOS',
      years: 3,
      firstYearSalary: cba.nonTaxMle,
      annualRaisePct: 0.05,
      totalValue: computeContractTotalValue(cba.nonTaxMle, 3, 0.05),
      option: 'PO',
      hasNtc: false,
      exceptionUsed: 'non_tax_mle',
      submittedDate: '2027-07-02',
      status: 'offer_sheet_rfa',
      rfaMatchDeadline: '2027-07-08',
      interestScore: 84,
    };

    let teams = init.teams;
    let freeAgents = init.freeAgents;
    let faState = {
      ...init.freeAgency,
      offers: [...init.freeAgency.offers.filter((o) => o.faId !== ufa.id && o.faId !== rfa.id), verbalOffer, rfaSheet],
    };

    // Advance 4 days -> July 5 (still Moratorium, verbal deal not signed yet)
    for (let d = 0; d < 4; d++) {
      const step = advanceFreeAgencyDay({ teams, freeAgents, freeAgency: faState, userTeamId: 'BOS', cba });
      teams = step.teams;
      freeAgents = step.freeAgents;
      faState = step.freeAgency;
      expect(step.moratoriumJustLifted).toBe(false);
    }
    expect(faState.currentDate).toBe('2027-07-05');
    expect(faState.isMoratorium).toBe(true);
    expect(freeAgents.some((f) => f.id === ufa.id)).toBe(true);

    // Advance 1 day -> July 6 (Moratorium Lifts! Verbal agreement officially signs onto BOS)
    const liftStep = advanceFreeAgencyDay({ teams, freeAgents, freeAgency: faState, userTeamId: 'BOS', cba });
    teams = liftStep.teams;
    freeAgents = liftStep.freeAgents;
    faState = liftStep.freeAgency;
    expect(liftStep.moratoriumJustLifted).toBe(true);
    expect(faState.currentDate).toBe('2027-07-06');
    expect(faState.isMoratorium).toBe(false);
    expect(teams.find((t) => t.id === 'BOS')!.players.some((p) => p.name === ufa.name)).toBe(true);
    expect(freeAgents.some((f) => f.id === ufa.id)).toBe(false);

    // Advance 2 more days -> July 8 (48-hour RFA matching deadline resolves cleanly!)
    for (let d = 0; d < 2; d++) {
      const step = advanceFreeAgencyDay({ teams, freeAgents, freeAgency: faState, userTeamId: 'BOS', cba });
      teams = step.teams;
      freeAgents = step.freeAgents;
      faState = step.freeAgency;
    }
    expect(faState.currentDate).toBe('2027-07-08');
    // RFA has been resolved (either matched by origin team or signed by BOS!)
    expect(freeAgents.some((f) => f.id === rfa.id)).toBe(false);
    const signedByBosOrOrig =
      teams.find((t) => t.id === 'BOS')!.players.some((p) => p.name === rfa.name) ||
      teams.find((t) => t.id === rfa.prevTeamId)!.players.some((p) => p.name === rfa.name);
    expect(signedByBosOrOrig).toBe(true);
  });

  it('triggers 1st Apron hardCap when finalizeFaSigningOnState signs a Non-Taxpayer MLE deal', () => {
    const rolled = setupJuly2027();
    const cba = rolled.cba;
    const init = createInitialFreeAgencyState({
      teams: rolled.teams,
      freeAgents: rolled.freeAgents,
      userTeamId: 'DET',
      offseasonYear: 2027,
      cba,
    });
    const fa = init.freeAgents.find((f) => !f.isRfa)!;
    const fin = finalizeFaSigningOnState({
      teams: init.teams,
      freeAgents: init.freeAgents,
      freeAgency: init.freeAgency,
      offer: {
        id: 'offer-mle-test',
        faId: fa.id,
        teamId: 'DET',
        teamAbbr: 'DET',
        years: 3,
        firstYearSalary: cba.nonTaxMle,
        annualRaisePct: 0.05,
        totalValue: computeContractTotalValue(cba.nonTaxMle, 3, 0.05),
        option: 'PO',
        hasNtc: false,
        exceptionUsed: 'non_tax_mle',
        submittedDate: '2027-07-06',
        status: 'signed',
        interestScore: 90,
      },
      cba,
      date: '2027-07-06',
    });
    expect(fin.teams.find((t) => t.id === 'DET')?.hardCap).toBe('1st');
    expect(fin.freeAgency.teamExceptions['DET'].nonTaxMleUsed).toBe(cba.nonTaxMle);
  });
});
