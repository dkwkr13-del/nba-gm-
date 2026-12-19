import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, Team } from '../../types/game';
import {
  generateIncomingOffersForUser,
  maybeGeneratePeriodicIncomingOffer,
} from '../ai/aiTradeEngine';
import { evaluateMultiTeamTradeAI, validateMultiTeamTradeCBA } from '../cba/tradeEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;
const CBA = leagueData.cba;

function buildLiveLeague(): Team[] {
  return structuredClone(leagueData.teams).map((t, idx) => ({
    ...t,
    wins: 34 - (idx % 15) * 2,
    losses: 14 + (idx % 15) * 2,
    homeWins: 18,
    homeLosses: 6,
    awayWins: 16 - (idx % 15) * 2,
    awayLosses: 8 + (idx % 15) * 2,
    pointsFor: 5200,
    pointsAgainst: 5100,
    streak: 1,
    last10: ['W'],
  }));
}

describe('AI Incoming Trade Offers & Counter-Offer Negotiation Engine', () => {
  it('generates strictly CBA-legal and AI-accepted incoming offers when user shops a player', () => {
    const teams = buildLiveLeague();
    const userTeamId = 'LAL';
    const userTeam = teams.find((t) => t.id === userTeamId)!;
    // Pick a tradable mid-salary veteran/starter from LAL
    const shopped = userTeam.players
      .filter((p) => !p.isTwoWay && p.salary >= 8_000_000 && p.salary <= 25_000_000)
      .sort((a, b) => b.ovr - a.ovr)[0];
    expect(shopped).toBeDefined();

    const res = generateIncomingOffersForUser({
      teams,
      userTeamId,
      userTradeBlockIds: [shopped.id],
      cba: CBA,
      currentDate: '2027-01-20',
      seasonStartYear: 2026,
      focusPlayerId: shopped.id,
      maxOffers: 2,
    });

    expect(res.offers.length).toBeGreaterThanOrEqual(1);
    expect(res.messages.length).toBe(res.offers.length);

    const teamsMap = new Map(teams.map((t) => [t.id, t]));
    for (let i = 0; i < res.offers.length; i++) {
      const offer = res.offers[i];
      const msg = res.messages[i];

      expect(offer.status).toBe('pending');
      expect(offer.proposingTeamId).not.toBe(userTeamId);
      expect(offer.expiresDate <= '2027-02-04').toBe(true);
      expect(msg.requiresAction).toBe(true);
      expect(msg.tradeOffer?.id).toBe(offer.id);

      // Must pass 2026-27 NBA CBA validation simultaneously for both teams
      const cbaCheck = validateMultiTeamTradeCBA(teamsMap, offer.proposal, CBA, '2027-01-20', 2026);
      expect(cbaCheck.valid).toBe(true);

      // Proposing AI GM must genuinely accept the deal it offered
      const aiEval = evaluateMultiTeamTradeAI(teamsMap, offer.proposal, userTeamId, teams, '2027-01-20', 2026);
      expect(aiEval.allAccepted).toBe(true);
    }
  });

  it('blocks incoming offers after Trade Deadline and caps active pending offers at 3', () => {
    const teams = buildLiveLeague();
    const userTeamId = 'LAL';
    const userTeam = teams.find((t) => t.id === userTeamId)!;
    const target = userTeam.players.find((p) => !p.isTwoWay && p.ovr >= 76)!;

    // Post-deadline Feb 10 -> zero offers
    const postDl = generateIncomingOffersForUser({
      teams,
      userTeamId,
      userTradeBlockIds: [target.id],
      cba: CBA,
      currentDate: '2027-02-10',
      seasonStartYear: 2026,
      focusPlayerId: target.id,
      maxOffers: 2,
    });
    expect(postDl.offers).toHaveLength(0);

    // Periodic generator respects pending cap (3)
    const dummyPending = Array.from({ length: 3 }, (_, idx) => ({
      id: `o-${idx}`,
      inboxMessageId: `m-${idx}`,
      proposingTeamId: teams[idx + 1].id,
      proposingTeamAbbr: teams[idx + 1].abbr,
      proposingGmName: 'GM',
      date: '2027-01-25',
      expiresDate: '2027-02-01',
      reason: 'test',
      proposal: { teamIds: [userTeamId, teams[idx + 1].id], playerTransfers: [], pickTransfers: [] },
      status: 'pending' as const,
    }));

    const capped = maybeGeneratePeriodicIncomingOffer({
      teams,
      userTeamId,
      userTradeBlockIds: [target.id],
      cba: CBA,
      prevDate: '2027-01-28',
      nextDate: '2027-02-04',
      seasonStartYear: 2026,
      existingPendingOffers: dummyPending,
    });
    expect(capped.offers).toHaveLength(0);
  });
});
