import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { CBAConfig, LeagueTradeRecord, Team } from '../../types/game';
import {
  createInitialAgentNetworkState,
  generateAgencySpecialEvents,
} from '../ai/agentNetworkEngine';
import {
  advanceDeadlineCountdown,
  createInitialDeadlineCountdownState,
} from '../ai/deadlineCountdownEngine';
import {
  createDefaultFiveYearScenario,
  simulateFiveYearCapPlan,
} from '../cba/fiveYearCapPlannerEngine';
import {
  createLiveMatchSession,
  simLiveToEnd,
  updateLiveUserCoaching,
} from '../match/liveMatchEngine';
import { buildTradeTreeLineages } from '../analytics/tradeTreeEngine';

const leagueData = rawLeagueData as unknown as { teams: Team[]; cba: CBAConfig };

describe('Phase 36 Full Suite (36-A / 36-B / 36-C / 36-D)', () => {
  const teams = leagueData.teams;
  const cba = leagueData.cba;
  const lal = teams.find((t) => t.id === 'LAL')!;
  const bos = teams.find((t) => t.id === 'BOS')!;

  describe('Phase 36-A: D-Day 48h Trade Deadline Countdown & Bidding War Engine', () => {
    it('initializes a 48-hour war room with 3 active bidding wars and escalates bids on +6h advance', () => {
      const init = createInitialDeadlineCountdownState({
        teams,
        userTeamId: 'LAL',
        tradeBlockIds: [],
        currentDate: '2027-02-04',
        cba,
      });

      expect(init.hoursRemaining).toBe(48);
      expect(init.active).toBe(true);
      expect(init.biddingWars.length).toBeGreaterThanOrEqual(3);
      expect(init.biddingWars[0].bids.length).toBeGreaterThanOrEqual(2);
      expect(init.tickerFeed.length).toBeGreaterThan(0);

      const initialTopScore = init.biddingWars[0].bids[0].valueScore;
      const after6h = advanceDeadlineCountdown({
        state: init,
        hoursStep: 6,
        teams,
        userTeamId: 'LAL',
        cba,
      });
      expect(after6h.hoursRemaining).toBe(42);
      expect(after6h.marketTemperature).toBeGreaterThanOrEqual(init.marketTemperature);
      expect(after6h.tickerFeed.length).toBeGreaterThan(init.tickerFeed.length);
      expect(after6h.biddingWars[0].bids[0].valueScore).toBeGreaterThanOrEqual(initialTopScore);

      const closed = advanceDeadlineCountdown({
        state: after6h,
        hoursStep: 42,
        teams,
        userTeamId: 'LAL',
        cba,
      });
      expect(closed.hoursRemaining).toBe(0);
      expect(closed.biddingWars[0].status).toBe('expired');
    });
  });

  describe('Phase 36-B: Multi-Season Trade Tree & Pick Lineage Engine', () => {
    it('provides an interactive benchmark lineage when no trades occurred yet and evaluates real leagueTrades with downstream re-trades', () => {
      const emptyTrees = buildTradeTreeLineages({
        leagueTrades: [],
        teams,
        playerStats: {},
        careerStats: {},
        userTeamId: 'LAL',
        season: '2026-27',
      });
      expect(emptyTrees.length).toBe(1);
      expect(emptyTrees[0].isBenchmarkExample).toBe(true);
      expect(emptyTrees[0].nodes.some((n) => n.column === 0)).toBe(true);
      expect(emptyTrees[0].nodes.some((n) => n.column === 2)).toBe(true);

      const lalPlayer = lal.players[1];
      const bosPlayer = bos.players[1];
      const realTrades: LeagueTradeRecord[] = [
        {
          id: 'tr-1',
          date: '2026-12-15',
          season: '2026-27',
          isMultiTeam: false,
          isAiGenerated: false,
          teams: ['LAL', 'BOS'],
          headline: `${lal.abbr} ↔ ${bos.abbr} 블록버스터 스왑`,
          summary: [
            {
              teamId: 'LAL',
              receivedPlayers: [bosPlayer.name],
              receivedPicks: [],
            },
            {
              teamId: 'BOS',
              receivedPlayers: [lalPlayer.name],
              receivedPicks: ['2028 1R 픽 (Top-10 보호)'],
            },
          ],
        },
        {
          id: 'tr-2',
          date: '2027-01-25',
          season: '2026-27',
          isMultiTeam: false,
          isAiGenerated: true,
          teams: ['BOS', 'MIA'],
          headline: '후속 재트레이드',
          summary: [
            {
              teamId: 'BOS',
              receivedPlayers: [],
              receivedPicks: ['2029 1R 픽'],
            },
            {
              teamId: 'MIA',
              receivedPlayers: [lalPlayer.name],
              receivedPicks: [],
            },
          ],
        },
      ];

      const trees = buildTradeTreeLineages({
        leagueTrades: realTrades,
        teams,
        playerStats: {},
        careerStats: {},
        userTeamId: 'LAL',
        season: '2026-27',
      });
      expect(trees.length).toBe(2);
      const rootTree = trees.find((t) => t.id === 'tr-1')!;
      expect(rootTree.isBenchmarkExample).toBe(false);
      expect(['S', 'A+', 'A', 'B+', 'B', 'C', 'D']).toContain(rootTree.retroGrade);
      expect(rootTree.nodes.some((n) => n.column === 1)).toBe(true);
      expect(rootTree.edges.length).toBeGreaterThan(0);
    });
  });

  describe('Phase 36-C: LiveMatchModal ↔ Playoff War Room Bidirectional Sync', () => {
    it('accepts playoffWarRoom payload, allows live mid-game starCoverage & smallBallClutch switching with PBP logs, and completes cleanly', () => {
      const session = createLiveMatchSession({
        mode: 'playoff',
        gameId: 'po-r1-g3',
        playoffSeriesId: 'po-r1-lal-bos',
        roundLabel: '파이널 G3',
        date: '2027-06-10',
        isPreseason: false,
        isPlayoff: true,
        countsForStandings: false,
        homeTeam: lal,
        awayTeam: bos,
        userTeamId: 'LAL',
        initialAdjustment: 'double_star',
        playoffWarRoom: {
          starCoverage: 'face_guard',
          smallBallClutch: false,
          warRoomOffBonus: 2.1,
          warRoomDefBonus: 2.8,
          seriesMomentum: 24,
          userSeriesFatigue: 18,
          oppSeriesFatigue: 22,
          briefingNote: '에이스 블리츠 집중 압박 브리핑',
        },
      });

      expect(session.userCoaching.starCoverage).toBe('face_guard');
      expect(session.userCoaching.smallBallClutch).toBe(false);
      expect(session.userCoaching.warRoomOffBonus).toBe(2.1);
      expect(session.userCoaching.briefingNote).toContain('브리핑');

      const afterCov = updateLiveUserCoaching(session, {
        starCoverage: 'blitz_double',
        smallBallClutch: true,
      });
      expect(afterCov.userCoaching.starCoverage).toBe('blitz_double');
      expect(afterCov.userCoaching.smallBallClutch).toBe(true);
      expect(afterCov.plays.some((p) => p.text.includes('워룸 실시간 수비'))).toBe(true);
      expect(afterCov.plays.some((p) => p.text.includes('워룸 스몰볼 클러치'))).toBe(true);

      const finished = simLiveToEnd(afterCov);
      expect(finished.status).toBe('finished');
      expect(finished.homeScore + finished.awayScore).toBeGreaterThan(100);
    });
  });

  describe('Phase 36-D: Agency Special Events & 5-Year Cap Planner Future 1R Cap Holds', () => {
    it('unlocks superstar package deal hints at friendly agency score >= 68 and produces agency switch rumors', () => {
      const net = createInitialAgentNetworkState('LAL', '2026-11-15');
      // LAL starts with Klutch at 74 (>= 68 unlocked) and WME at 55 (< 68 locked)
      const klutchIntel = generateAgencySpecialEvents({
        agencyId: 'klutch',
        network: net,
        teams,
        userTeamId: 'LAL',
        currentDate: '2026-11-15',
      });
      expect(klutchIntel.unlocked).toBe(true);
      expect(klutchIntel.packageDealHints.length).toBeGreaterThan(0);
      expect(klutchIntel.packageDealHints[0].partnerTeamId).not.toBe('LAL');
      expect(klutchIntel.switchRumors.length).toBe(2);

      const wmeIntel = generateAgencySpecialEvents({
        agencyId: 'wme',
        network: net,
        teams,
        userTeamId: 'LAL',
        currentDate: '2026-11-15',
      });
      expect(wmeIntel.unlocked).toBe(false);
      expect(wmeIntel.packageDealHints.length).toBe(0);
      expect(wmeIntel.switchRumors.length).toBe(2);
    });

    it('adds exact future 1R draft pick rookie scale cap holds in 5-Year Cap Planner when enabled vs disabled', () => {
      const scenOn = {
        ...createDefaultFiveYearScenario(7),
        includeIncompleteRosterCharge: false,
        includeFutureFirstRoundCapHolds: true,
      };
      const scenOff = {
        ...createDefaultFiveYearScenario(7),
        includeIncompleteRosterCharge: false,
        includeFutureFirstRoundCapHolds: false,
      };

      const planOn = simulateFiveYearCapPlan({
        team: bos,
        cba,
        frontOffice: null,
        currentDate: '2026-10-20',
        seasonStartYear: 2026,
        scenario: scenOn,
      });
      const planOff = simulateFiveYearCapPlan({
        team: bos,
        cba,
        frontOffice: null,
        currentDate: '2026-10-20',
        seasonStartYear: 2026,
        scenario: scenOff,
      });

      // Year 0 has 0 future 1R cap holds
      expect(planOn.years[0].rookiePickCapHolds).toBe(0);
      // Future years (offset 1..4) where team owns 1R picks must add positive rookie cap holds
      const futureYearWithPick = planOn.years.find((y, idx) => idx > 0 && y.rookiePickCount > 0);
      expect(futureYearWithPick).toBeDefined();
      const idx = planOn.years.indexOf(futureYearWithPick!);
      expect(futureYearWithPick!.rookiePickCapHolds).toBeGreaterThan(0);
      expect(planOff.years[idx].rookiePickCapHolds).toBe(0);
      expect(planOn.years[idx].totalPayroll - planOff.years[idx].totalPayroll).toBe(
        futureYearWithPick!.rookiePickCapHolds
      );
    });
  });
});
