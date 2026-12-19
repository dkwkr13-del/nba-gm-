import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { ActivityLog, InboxMessage, LeagueDataFile, Player, ScheduledGame, Team } from '../../types/game';
import { simulateMatch } from '../match/matchEngine';
import {
  applyPostGameFatigueAndMedical,
  applyRehabProtocolToPlayer,
  buildPlayerContractHistory,
  computeInjuryRiskProfile,
  getRecommendedLoadManagementIds,
  getUpcomingBackToBackDates,
  isBackToBackDate,
  shouldRestPlayerForGame,
} from '../match/medicalEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function cloneTeam(abbr: string): Team {
  const found = leagueData.teams.find((t) => t.abbr === abbr);
  if (!found) throw new Error(`Team ${abbr} not found`);
  return structuredClone(found);
}

describe('Phase 6B: Load Management, Fatigue & Rehab Protocols, and Contract History', () => {
  it('detects Back-to-Back dates and enforces regular-season B2B/next-game rest (never resting in playoffs)', () => {
    expect(isBackToBackDate('2026-11-10', '2026-11-11')).toBe(true);
    expect(isBackToBackDate('2026-11-10', '2026-11-12')).toBe(false);

    const schedule: ScheduledGame[] = [
      { id: 'g1', date: '2026-10-25', homeTeamId: 'LAL', awayTeamId: 'BOS', isPreseason: false, played: false },
      { id: 'g2', date: '2026-10-26', homeTeamId: 'GSW', awayTeamId: 'LAL', isPreseason: false, played: false },
      { id: 'g3', date: '2026-10-28', homeTeamId: 'LAL', awayTeamId: 'DEN', isPreseason: false, played: false },
      { id: 'g4', date: '2026-10-29', homeTeamId: 'PHX', awayTeamId: 'LAL', isPreseason: false, played: false },
    ];
    const b2bDates = getUpcomingBackToBackDates(schedule, 'LAL', '2026-10-25');
    expect(b2bDates).toEqual(['2026-10-26', '2026-10-29']);

    const lal = cloneTeam('LAL');
    const star: Player = { ...lal.players[0], injury: null, loadManagement: 'rest_b2b' };

    expect(shouldRestPlayerForGame(star, false, false).resting).toBe(false);
    expect(shouldRestPlayerForGame(star, true, false).resting).toBe(true);
    expect(shouldRestPlayerForGame(star, true, true).resting).toBe(false); // Playoff override

    const nextRestStar: Player = { ...star, loadManagement: 'rest_next' };
    expect(shouldRestPlayerForGame(nextRestStar, false, false).resting).toBe(true);
    expect(shouldRestPlayerForGame(nextRestStar, false, true).resting).toBe(false);
  });

  it('enforces Load Management DNP rest and 24-minute cap directly inside simulateMatch', () => {
    const home = cloneTeam('BOS');
    const away = cloneTeam('LAL');

    // Clear any initial injuries on top 2 players for deterministic checks
    const restedStar = home.players[0];
    const cappedStar = home.players[1];
    restedStar.injury = null;
    restedStar.loadManagement = 'rest_b2b';
    cappedStar.injury = null;
    cappedStar.loadManagement = 'minutes_cap';

    const result = simulateMatch(
      'sim-b2b-test',
      '2026-11-05',
      home,
      away,
      false,
      false,
      undefined,
      { homeB2B: true, awayB2B: false }
    );
    const restedLine = result.homeBox.find((b) => b.playerId === restedStar.id);
    const cappedLine = result.homeBox.find((b) => b.playerId === cappedStar.id);

    expect(restedLine).toBeUndefined();
    expect(cappedLine).toBeDefined();
    expect(cappedLine!.min).toBeLessThanOrEqual(24);
  });

  it('accumulates fatigue, recovers on rest/off-days, triggers fatigue injury + Inbox report, and grants ramp-up cap upon recovery', () => {
    const team = cloneTeam('LAL');
    const star = team.players[0];
    const restPlayer = team.players[1];
    const injuredPlayer = team.players[2];

    star.injury = null;
    star.fatigue = 75;
    star.age = 35;
    star.loadManagement = 'normal';

    restPlayer.injury = null;
    restPlayer.fatigue = 60;
    restPlayer.loadManagement = 'rest_next';

    injuredPlayer.injury = {
      team: team.abbr,
      injury: '발목 염좌 (Ankle Sprain)',
      status: '1경기 결장 예정 · 표준 재활',
      severity: 'managed',
      gamesOut: 1,
      baseGamesOut: 3,
      rehabProtocol: 'standard',
      reinjuryRiskBonus: 0,
    };

    const newLogs: ActivityLog[] = [];
    const newInbox: InboxMessage[] = [];

    // Deterministic RNG (0.0001) forces fatigue-driven injury on fatigued star on B2B
    applyPostGameFatigueAndMedical({
      team,
      boxScore: [
        {
          playerId: star.id,
          name: star.name,
          pos: star.pos,
          min: 38,
          pts: 28,
          reb: 8,
          ast: 7,
          stl: 1,
          blk: 1,
          fgm: 10,
          fga: 20,
          tpm: 3,
          tpa: 7,
          ftm: 5,
          fta: 6,
        },
      ],
      gameDate: '2026-11-11',
      lastTeamGameDate: '2026-11-10', // B2B
      isUserTeam: true,
      newLogs,
      newInbox,
      rng: () => 0.0001,
    });

    // 1. Star accumulated fatigue and sustained fatigue injury + received medical Inbox report
    expect(star.fatigue).toBeGreaterThan(85);
    expect(star.injury).not.toBeNull();
    expect(star.injury!.gamesOut).toBeGreaterThanOrEqual(2);
    expect(newInbox.some((m) => m.id.startsWith(`msg-inj-${star.id}-`))).toBe(true);

    // 2. Rested player recovered fatigue & auto-reset rest_next -> normal
    expect(restPlayer.fatigue).toBeLessThan(40);
    expect(restPlayer.loadManagement).toBe('normal');

    // 3. Previously injured player recovered cleanly with 3-game ramp-up cap, injury history & medical clearance mail
    expect(injuredPlayer.injury).toBeNull();
    expect(injuredPlayer.minuteCapGames).toBe(3);
    expect(injuredPlayer.injuryHistory?.length).toBeGreaterThanOrEqual(1);
    expect(newInbox.some((m) => m.id.startsWith(`msg-heal-${injuredPlayer.id}-`))).toBe(true);
  });

  it('switches Injury Rehab Protocols cleanly from baseGamesOut without compounding exploits', () => {
    const team = cloneTeam('BOS');
    const p: Player = {
      ...team.players[0],
      injury: {
        team: team.abbr,
        injury: '햄스트링 긴장 (Hamstring Tightness)',
        status: '6경기 결장 예정 · 표준 재활',
        severity: 'managed',
        gamesOut: 6,
        baseGamesOut: 6,
        rehabProtocol: 'standard',
        reinjuryRiskBonus: 0,
      },
    };

    const cons = applyRehabProtocolToPlayer(p, 'conservative');
    expect(cons.player.injury?.gamesOut).toBe(8); // 6 + 2
    expect(cons.player.injury?.reinjuryRiskBonus).toBe(-12);

    const accel = applyRehabProtocolToPlayer(cons.player, 'accelerated');
    expect(accel.player.injury?.gamesOut).toBe(4); // round(6 * 0.7) = 4
    expect(accel.player.injury?.reinjuryRiskBonus).toBe(18);

    // Toggling accelerated -> accelerated -> standard never shrinks baseGamesOut below 6
    const accelAgain = applyRehabProtocolToPlayer(accel.player, 'accelerated');
    expect(accelAgain.player.injury?.gamesOut).toBe(4);

    const backToStd = applyRehabProtocolToPlayer(accelAgain.player, 'standard');
    expect(backToStd.player.injury?.gamesOut).toBe(6);
    expect(backToStd.player.injury?.reinjuryRiskBonus).toBe(0);

    // Injury risk profile & recommended B2B helpers produce valid bounded results
    const highFatigueVet: Player = { ...team.players[1], injury: null, age: 35, fatigue: 82, loadManagement: 'normal' };
    const risk = computeInjuryRiskProfile(highFatigueVet, true);
    expect(risk.riskTier).toBe('critical');
    expect(risk.riskPct).toBeGreaterThanOrEqual(75);

    const recIds = getRecommendedLoadManagementIds({
      ...team,
      players: [highFatigueVet],
    });
    expect(recIds).toContain(highFatigueVet.id);
  });

  it('builds chronological Contract & Transaction History from real events and falls back to derived entries', () => {
    const team = cloneTeam('DEN');
    const basePlayer: Player = { ...team.players[0], contractHistory: undefined };

    const derived = buildPlayerContractHistory(basePlayer, team.abbr, 2026);
    expect(derived.length).toBeGreaterThanOrEqual(1);
    expect(derived[0].type).toBe('initial');

    const withRealHistory: Player = {
      ...basePlayer,
      contractHistory: [
        {
          season: '2026-27',
          date: '2026-12-15',
          teamAbbr: 'BOS',
          type: 'trade',
          summary: '트레이드 영입 (DEN → BOS)',
          annualSalary: basePlayer.salary,
        },
        {
          season: '2027-28',
          date: '2027-07-06',
          teamAbbr: 'BOS',
          type: 'fa_signing',
          summary: 'FA 재계약 (풀 버드권 · 4년)',
          annualSalary: 54_000_000,
        },
      ],
    };

    const sorted = buildPlayerContractHistory(withRealHistory, 'BOS', 2027);
    expect(sorted).toHaveLength(2);
    expect(sorted[0].date).toBe('2027-07-06');
    expect(sorted[0].type).toBe('fa_signing');
    expect(sorted[1].type).toBe('trade');
  });
});
