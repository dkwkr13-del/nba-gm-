import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, Team } from '../../types/game';
import {
  applyExtensionSigning,
  buildTeamMultiYearCapSheet,
  evaluateExtensionEligibility,
  evaluateExtensionOffer,
  getTeamOptionDecisions,
  parsePlayerContractSchedule,
  resolvePlayerOptionDecision,
  resolveTeamOptionDecision,
} from '../cba/contractEngine';
import { rolloverToNextSeason } from '../schedule-draft/offseasonEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function cloneTeam(id: string): Team {
  const t = structuredClone(leagueData.teams.find((x) => x.id === id)!);
  return {
    ...t,
    wins: 36,
    losses: 18,
    homeWins: 20,
    homeLosses: 7,
    awayWins: 16,
    awayLosses: 11,
    pointsFor: 6000,
    pointsAgainst: 5700,
    streak: 2,
    last10: ['W', 'W', 'L', 'W', 'W', 'L', 'W', 'W', 'L', 'W'],
  };
}

describe('Phase 12A: Multi-Year Salary Cap, Extensions & TO/PO Decision Engine', () => {
  it('parses real 2026-27 NBA contract strings (PO, TO, RS, exp, Two-Way) into 5-year schedules', () => {
    const lal = cloneTeam('LAL');
    const luka = lal.players.find((p) => p.name === 'Luka Doncic')!;
    const vando = lal.players.find((p) => p.name === 'Jarred Vanderbilt')!;
    const carr = lal.players.find((p) => p.name === 'Cameron Carr')!;
    const laravia = lal.players.find((p) => p.name === 'Jake LaRavia')!;
    const tw = lal.players.find((p) => p.isTwoWay)!;

    const lukaSched = parsePlayerContractSchedule(luka, 2026, 5);
    expect(lukaSched).toHaveLength(5);
    expect(lukaSched[0].status).toBe('guaranteed'); // 2026-27
    expect(lukaSched[1].status).toBe('guaranteed'); // 2027-28
    expect(lukaSched[2].status).toBe('PO'); // 2028-29 PO
    expect(lukaSched[3].status).toBe('UFA'); // 2029-30 UFA

    const vandoSched = parsePlayerContractSchedule(vando, 2026, 5);
    expect(vandoSched[1].status).toBe('PO'); // 2027-28 PO
    expect(vandoSched[2].status).toBe('UFA');

    const carrSched = parsePlayerContractSchedule(carr, 2026, 5);
    expect(carrSched[0].status).toBe('guaranteed'); // 2026-27
    expect(carrSched[1].status).toBe('guaranteed'); // 2027-28
    expect(carrSched[2].status).toBe('TO'); // 2028-29 TO
    expect(carrSched[3].status).toBe('TO'); // 2029-30 TO
    expect(carrSched[4].status).toBe('RFA'); // 2030-31 RFA

    const laraviaSched = parsePlayerContractSchedule(laravia, 2026, 5);
    expect(laraviaSched[0].status).toBe('guaranteed');
    expect(laraviaSched[1].status).toBe('UFA');

    const twSched = parsePlayerContractSchedule(tw, 2026, 5);
    expect(twSched[0].status).toBe('two_way');
    expect(twSched[1].status).toBe('RFA');
  });

  it('builds 5-year team cap sheet with guaranteed/PO/TO totals and projected cap growth', () => {
    const lal = cloneTeam('LAL');
    const sheet = buildTeamMultiYearCapSheet(lal, leagueData.cba, 2026, 7, 5);

    expect(sheet.seasonLabels).toEqual(['2026-27', '2027-28', '2028-29', '2029-30', '2030-31']);
    expect(sheet.summaries).toHaveLength(5);
    expect(sheet.summaries[0].totalCommittedPayroll).toBeGreaterThan(190_000_000);
    // 2027-28 has Vanderbilt PO
    expect(sheet.summaries[1].poPayroll).toBeGreaterThan(10_000_000);
    // 2028-29 has Luka PO & Cameron Carr TO
    expect(sheet.summaries[2].poPayroll).toBeGreaterThan(50_000_000);
    expect(sheet.summaries[2].toPayroll).toBeGreaterThan(3_000_000);
    // Projected cap grows +7% per year
    expect(sheet.summaries[1].projectedSalaryCap).toBeGreaterThan(sheet.summaries[0].projectedSalaryCap);
    expect(sheet.eligibleExtensionCount).toBeGreaterThan(0);
  });

  it('negotiates and applies Veteran Max & Rookie Scale extensions and updates 5-year cap sheet', () => {
    const lal = cloneTeam('LAL');
    const luka = lal.players.find((p) => p.name === 'Luka Doncic')!;
    const elig = evaluateExtensionEligibility(luka, lal, leagueData.cba, 2026);

    expect(elig.eligible).toBe(true);
    expect(elig.kind).toBe('veteran_max');
    expect(elig.extensionStartYear).toBe(2028); // Replaces 2028-29 PO

    const offer = {
      years: 4,
      firstYearSalary: elig.maxFirstYearSalary,
      option: 'PO' as const,
      hasNtc: true,
    };
    const evalRes = evaluateExtensionOffer(luka, lal, leagueData.cba, 2026, offer);
    expect(evalRes.probability).toBeGreaterThanOrEqual(80);
    expect(evalRes.totalValue).toBeGreaterThan(200_000_000);

    const signed = applyExtensionSigning({
      team: lal,
      playerId: luka.id,
      cba: leagueData.cba,
      currentSeasonStartYear: 2026,
      currentDate: '2026-11-10',
      season: '2026-27',
      offer,
      roll: 10, // guaranteed accept
    });
    expect(signed.accepted).toBe(true);
    const updatedLuka = signed.team.players.find((p) => p.id === luka.id)!;
    expect(updatedLuka.extensionSignedYear).toBe(2026);
    expect(updatedLuka.contract).toContain('NTC');
    expect(updatedLuka.contractYears?.some((e) => e.seasonStartYear === 2030 && e.status === 'guaranteed')).toBe(true);
    expect(updatedLuka.contractHistory?.[0].type).toBe('extension');
  });

  it('resolves Team Option (exercise & decline) and Player Option (opt-in & opt-out) and carries into season rollover', () => {
    const nyk = cloneTeam('NYK');
    const options = getTeamOptionDecisions(nyk, leagueData.cba, 2026);
    const hartOpt = options.find((o) => o.player.name === 'Josh Hart' && o.optionType === 'TO');
    const katOpt = options.find((o) => o.player.name === 'Karl-Anthony Towns' && o.optionType === 'PO');
    expect(hartOpt).toBeDefined();
    expect(katOpt).toBeDefined();

    // Decline Josh Hart's 2027-28 TO -> becomes expiring & enters FA on rollover
    const declined = resolveTeamOptionDecision({
      team: nyk,
      playerId: hartOpt!.player.id,
      targetSeasonStartYear: 2027,
      decision: 'declined',
      currentSeasonStartYear: 2026,
      currentDate: '2027-06-20',
      season: '2026-27',
    });
    const declinedHart = declined.team.players.find((p) => p.id === hartOpt!.player.id)!;
    expect(declinedHart.isExpiring).toBe(true);

    // KAT opts IN to his 2027-28 PO (roll = 99 > optOutPct)
    const optedIn = resolvePlayerOptionDecision({
      team: declined.team,
      playerId: katOpt!.player.id,
      targetSeasonStartYear: 2027,
      cba: leagueData.cba,
      currentSeasonStartYear: 2026,
      currentDate: '2027-06-20',
      season: '2026-27',
      roll: 99,
    });
    expect(optedIn.optedIn).toBe(true);
    const keptKat = optedIn.team.players.find((p) => p.id === katOpt!.player.id)!;
    expect(keptKat.contractYears?.find((e) => e.seasonStartYear === 2027)?.status).toBe('guaranteed');

    // Rollover to 2027-28: Hart moves to FA pool, KAT stays on NYK with scheduled 2027-28 salary
    const rolled = rolloverToNextSeason(
      [optedIn.team],
      [],
      leagueData.cba,
      2027,
      7
    );
    expect(rolled.freeAgents.some((f) => f.name === 'Josh Hart')).toBe(true);
    const katNext = rolled.teams[0].players.find((p) => p.name === 'Karl-Anthony Towns');
    expect(katNext).toBeDefined();
    expect(katNext!.isExpiring).toBe(true); // 2027-28 is final year
  });
});
