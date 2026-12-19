import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { ActivityLog, LeagueDataFile, PlayerSeasonStats, Team } from '../../types/game';
import {
  advanceDevelopmentProgress,
  assignPlayerToGLeague,
  assignTrainingSlot,
  canAssignToGLeague,
  clearTrainingSlot,
  computeLeaguePowerRankings,
  computePlayerAdvancedStats,
  computeSinglePlayerAdvancedStats,
  createInitialDevelopmentState,
  getGLeagueAffiliateName,
  getGLeagueAdaptationMultiplier,
  recallPlayerFromGLeague,
} from '../analytics/analyticsDevEngine';
import { generateSeasonScheduleBundle } from '../schedule-draft/schedule';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function makeTeams(): Team[] {
  return structuredClone(leagueData.teams).map((t) => ({
    ...t,
    wins: 0,
    losses: 0,
    homeWins: 0,
    homeLosses: 0,
    awayWins: 0,
    awayLosses: 0,
    pointsFor: 0,
    pointsAgainst: 0,
    streak: 0,
    last10: [],
  }));
}

describe('Phase 9C: League Power Rankings (§88), 2nd-Tier Advanced Stats (§32), G-League (§19/§33) & Training (§56)', () => {
  it('computes 30-team Power Rankings (§88) with ORTG, DRTG, NetRTG, Pace, SOS, and rank movement deltas', () => {
    const teams = makeTeams();
    const sched = generateSeasonScheduleBundle(teams, 202607, 2026).schedule;

    // Preseason projected rankings
    const preRankings = computeLeaguePowerRankings(teams, sched, null);
    expect(preRankings).toHaveLength(30);
    expect(preRankings[0].rank).toBe(1);
    expect(preRankings[0].isProjected).toBe(true);

    // Simulate strong regular-season stats for BOS vs weak stats for WAS
    const bos = teams.find((t) => t.abbr === 'BOS')!;
    bos.wins = 24;
    bos.losses = 6;
    bos.pointsFor = 3630; // 121.0 PPG
    bos.pointsAgainst = 3210; // 107.0 PAPG
    bos.streak = 5;
    bos.last10 = ['W', 'W', 'W', 'W', 'W', 'L', 'W', 'W', 'W', 'W'];

    const was = teams.find((t) => t.abbr === 'WAS')!;
    was.wins = 5;
    was.losses = 25;
    was.pointsFor = 3090;
    was.pointsAgainst = 3660;
    was.streak = -6;
    was.last10 = ['L', 'L', 'L', 'L', 'L', 'L', 'W', 'L', 'L', 'L'];

    const prevRanks = { date: '2026-11-20', ranks: { [bos.id]: 6, [was.id]: 24 } };
    const midRankings = computeLeaguePowerRankings(teams, sched, prevRanks);
    const bosRank = midRankings.find((r) => r.teamId === bos.id)!;
    const wasRank = midRankings.find((r) => r.teamId === was.id)!;

    expect(bosRank.isProjected).toBe(false);
    expect(bosRank.netRtg).toBeGreaterThan(10);
    expect(bosRank.rank).toBeLessThan(wasRank.rank);
    expect(bosRank.delta).toBe(6 - bosRank.rank);
    expect(wasRank.netRtg).toBeLessThan(-10);
  });

  it('calculates accurate 2nd-tier advanced stats (eFG%, TS%, PER, USG%, GameScore) including fallback FT estimation (§32)', () => {
    const teams = makeTeams();
    const bos = teams.find((t) => t.abbr === 'BOS')!;
    const star = [...bos.players].filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr)[0];

    const stat: PlayerSeasonStats = {
      playerId: star.id,
      name: star.name,
      teamId: bos.id,
      pos: star.pos,
      gp: 20,
      min: 720, // 36.0 mpg
      pts: 580, // 29.0 ppg
      reb: 170, // 8.5 rpg
      ast: 120, // 6.0 apg
      stl: 28,
      blk: 16,
      fgm: 196,
      fga: 390,
      tpm: 68,
      tpa: 170,
      ftm: 120,
      fta: 140,
    };

    const adv = computeSinglePlayerAdvancedStats(stat, star);
    // eFG% = (196 + 0.5*68) / 390 = 230/390 = 59.0%
    expect(adv.efgPct).toBeCloseTo(59.0, 1);
    // TS% = 580 / (2 * (390 + 0.44 * 140)) = 580 / 903.2 = 64.2%
    expect(adv.tsPct).toBeCloseTo(64.2, 1);
    expect(adv.per).toBeGreaterThan(22);
    expect(adv.gameScore).toBeGreaterThan(20);
    expect(adv.usgPct).toBeGreaterThan(25);

    const leaderboard = computePlayerAdvancedStats(teams, { [star.id]: stat }, 5);
    expect(leaderboard).toHaveLength(1);
    expect(leaderboard[0].playerId).toBe(star.id);
  });

  it('handles G-League affiliate mapping, send-down rules, 0.6x G-League Adj. stats, and 3-game NBA recall adaptation (§19/§33)', () => {
    const teams = makeTeams();
    const bos = teams.find((t) => t.abbr === 'BOS')!;
    expect(getGLeagueAffiliateName('BOS')).toBe('Maine Celtics');
    expect(getGLeagueAffiliateName('LAL')).toBe('South Bay Lakers');

    const star = [...bos.players].filter((p) => !p.isTwoWay && p.age >= 25 && p.ovr >= 85)[0];
    const youngOrTw = bos.players.find((p) => p.isTwoWay) ?? [...bos.players].sort((a, b) => a.age - b.age)[0];

    // Veteran star cannot be sent down without consent
    if (star) {
      expect(canAssignToGLeague(bos, star).allowed).toBe(false);
    }

    // Two-way / young prospect can be sent down
    const sendRes = assignPlayerToGLeague(bos, youngOrTw.id);
    expect(sendRes.error).toBeUndefined();
    const sentPlayer = sendRes.team.players.find((p) => p.id === youngOrTw.id)!;
    expect(sentPlayer.gLeagueAssigned).toBe(true);

    // Simulate 10 days -> accumulates G-League stats with 0.6x NBA Adj. PPG
    const sched = generateSeasonScheduleBundle(teams, 202607, 2026).schedule;
    const dev = createInitialDevelopmentState(sendRes.team, teams, sched, '2026-10-20');
    const logs: ActivityLog[] = [];
    const adv = advanceDevelopmentProgress({
      team: sendRes.team,
      allTeams: teams,
      schedule: sched,
      development: dev,
      prevDate: '2026-10-20',
      currentDate: '2026-10-30',
      userGamesSimulated: 3,
      newLogs: logs,
    });
    const afterGl = adv.team.players.find((p) => p.id === youngOrTw.id)!;
    expect(afterGl.gLeagueStats?.gp).toBeGreaterThan(0);
    expect(afterGl.gLeagueStats?.nbaAdjPpg).toBeCloseTo((afterGl.gLeagueStats?.ppg ?? 0) * 0.6, 1);

    // Recall to NBA -> sets 3-game adaptation penalty (-15% -> 0.85x)
    const recallRes = recallPlayerFromGLeague(adv.team, youngOrTw.id);
    expect(recallRes.error).toBeUndefined();
    const recalled = recallRes.team.players.find((p) => p.id === youngOrTw.id)!;
    expect(recalled.gLeagueAssigned).toBe(false);
    expect(recalled.gLeagueAdaptationGames).toBe(3);
    expect(getGLeagueAdaptationMultiplier(recalled)).toBe(0.85);
  });

  it('progresses individual focused training slots to 100% breakthrough and permanently boosts player ratings & OVR (§56)', () => {
    const teams = makeTeams();
    const bos = teams.find((t) => t.abbr === 'BOS')!;
    const sched = generateSeasonScheduleBundle(teams, 202607, 2026).schedule;
    const young = [...bos.players].filter((p) => p.age <= 24).sort((a, b) => a.age - b.age)[0] ?? bos.players[0];

    let dev = createInitialDevelopmentState(bos, teams, sched, '2026-10-01');
    dev = clearTrainingSlot(dev, 0);
    dev = clearTrainingSlot(dev, 1);
    dev = clearTrainingSlot(dev, 2);

    const assigned = assignTrainingSlot(dev, 0, young.id, 'shooting', '2026-10-01');
    expect(assigned.error).toBeUndefined();
    // Duplicate slot assignment blocked
    const dup = assignTrainingSlot(assigned.development, 1, young.id, 'defense', '2026-10-01');
    expect(dup.error).toBeDefined();

    const prevSht = young.ratings.sht;
    const prevOff = young.ratings.off;
    const prevOvr = young.ovr;
    const logs: ActivityLog[] = [];

    // Advance 45 days -> guarantees breakthrough (progress >= 100)
    const prog = advanceDevelopmentProgress({
      team: bos,
      allTeams: teams,
      schedule: sched,
      development: assigned.development,
      prevDate: '2026-10-01',
      currentDate: '2026-11-15',
      userGamesSimulated: 10,
      newLogs: logs,
    });

    const boosted = prog.team.players.find((p) => p.id === young.id)!;
    expect(prog.breakthroughCount).toBe(1);
    expect(prog.development.totalBreakthroughs).toBe(1);
    expect(prog.development.recentBreakthroughs).toHaveLength(1);
    expect(boosted.ratings.sht).toBe(Math.min(99, prevSht + 2));
    expect(boosted.ratings.off).toBe(Math.min(99, prevOff + 1));
    expect(boosted.ovr).toBeGreaterThanOrEqual(prevOvr);
    expect(logs.some((l) => l.message.includes('육성 돌파'))).toBe(true);
  });
});
