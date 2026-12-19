import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, Team } from '../../types/game';
import {
  applyFacilityUpgrade,
  computeBusinessProjection,
  computeOptimalTicketPrices,
  computeProgressiveLuxuryTax,
  createInitialBusinessState,
  recordHomeGameBusinessRevenue,
  signBusinessDeal,
} from '../cba/businessEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function getTeam(id: string): Team {
  const t = structuredClone(leagueData.teams.find((x) => x.id === id)!);
  return {
    ...t,
    wins: 34,
    losses: 18,
    homeWins: 20,
    homeLosses: 6,
    awayWins: 14,
    awayLosses: 12,
    pointsFor: 5800,
    pointsAgainst: 5500,
    streak: 3,
    last10: ['W', 'W', 'W', 'L', 'W', 'W', 'L', 'W', 'W', 'L'],
  };
}

describe('Phase 11A: Team Business, Arena Pricing, Facilities & Broadcast/Sponsor Engine', () => {
  it('computes 2026-27 NBA progressive luxury tax brackets accurately (including repeater surcharge)', () => {
    const taxLine = 201_700_000;
    expect(computeProgressiveLuxuryTax(195_000_000, taxLine, false)).toBe(0);
    // $4M over tax -> 4M * 1.5 = $6M
    expect(computeProgressiveLuxuryTax(taxLine + 4_000_000, taxLine, false)).toBe(6_000_000);
    // $10M over tax -> 5M*1.5 (7.5M) + 5M*1.75 (8.75M) = $16.25M
    expect(computeProgressiveLuxuryTax(taxLine + 10_000_000, taxLine, false)).toBe(16_250_000);
    // Repeater adds +$1.00 per dollar -> $16.25M + $10M = $26.25M
    expect(computeProgressiveLuxuryTax(taxLine + 10_000_000, taxLine, true)).toBe(26_250_000);
  });

  it('models ticket price demand elasticity and computes optimal revenue-maximizing prices', () => {
    const lal = getTeam('LAL');
    const biz = createInitialBusinessState(lal);
    const baseProj = computeBusinessProjection(lal, biz, leagueData.cba);
    const overpricedProj = computeBusinessProjection(
      lal,
      { ...biz, generalTicketPrice: 220, vipTicketPrice: 1200 },
      leagueData.cba
    );

    expect(overpricedProj.attendancePct).toBeLessThan(baseProj.attendancePct);
    expect(overpricedProj.fanSatisfactionProjected).toBeLessThan(baseProj.fanSatisfactionProjected);
    expect(baseProj.monthlyCashFlow).toHaveLength(7);

    const opt = computeOptimalTicketPrices(lal, biz, leagueData.cba);
    const optProj = computeBusinessProjection(
      lal,
      { ...biz, generalTicketPrice: opt.generalTicketPrice, vipTicketPrice: opt.vipTicketPrice },
      leagueData.cba
    );
    expect(optProj.fanSatisfactionProjected).toBeGreaterThanOrEqual(78);
    expect(optProj.ticketRevenuePerHomeGame).toBeGreaterThan(0);
  });

  it('handles arena/facility upgrades, cash reserve validation, TV/Sponsor deals, and live home-game revenue accumulation', () => {
    const lal = getTeam('LAL');
    const biz = createInitialBusinessState(lal);
    const beforeProj = computeBusinessProjection(lal, biz, leagueData.cba);

    const upg = applyFacilityUpgrade(biz, 'arenaLevel', '2026-11-15');
    expect(upg.upgraded).toBe(true);
    expect(upg.business.arenaLevel).toBe(biz.arenaLevel + 1);
    expect(upg.business.cashReserve).toBe(biz.cashReserve - upg.cost);

    const afterProj = computeBusinessProjection(lal, upg.business, leagueData.cba);
    expect(afterProj.franchiseValuationB).toBeGreaterThan(beforeProj.franchiseValuationB);

    // Switch to incentive TV deal
    const streamDeal = upg.business.availableTvOffers[1];
    const dealRes = signBusinessDeal(upg.business, streamDeal.id);
    expect(dealRes.signed).toBe(true);
    expect(dealRes.business.activeTvDeal.id).toBe(streamDeal.id);

    // Record live home game revenue
    const afterHome = recordHomeGameBusinessRevenue(lal, dealRes.business, leagueData.cba, true);
    expect(afterHome.seasonHomeGamesHosted).toBe(1);
    expect(afterHome.seasonTicketRevenueYtd).toBeGreaterThan(0);
  });
});
