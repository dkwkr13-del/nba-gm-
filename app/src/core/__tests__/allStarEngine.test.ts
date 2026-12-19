import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { ActivityLog, InboxMessage, LeagueDataFile, PlayerSeasonStats, Team } from '../../types/game';
import {
  advanceAllStarWeekendProgress,
  buildAllStarWeekendState,
  getAllStarHostCity,
  simulateAllStarGame,
  simulateDunkContest,
  simulateThreePointContest,
} from '../schedule-draft/allStarEngine';
import { mergeSeasonIntoCareerStats } from '../analytics/awardsEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function cloneTeams(): Team[] {
  return structuredClone(leagueData.teams);
}

function mockMidseasonStats(teams: Team[]): Record<string, PlayerSeasonStats> {
  const stats: Record<string, PlayerSeasonStats> = {};
  for (const t of teams) {
    for (const p of t.players) {
      if (p.isTwoWay || p.injury?.severity === 'season') continue;
      const gp = 48;
      const ppg = Math.max(4, (p.ovr - 62) * 0.92);
      const rpg = Math.max(2, (p.ratings.ath + p.ratings.def - 110) * 0.14);
      const apg = Math.max(1, (p.ratings.ply - 56) * 0.24);
      const tpm = Math.max(0.3, (p.ratings.sht - 66) * 0.14);
      stats[p.id] = {
        playerId: p.id,
        name: p.name,
        teamId: t.id,
        pos: p.pos,
        gp,
        min: gp * 32,
        pts: Math.round(ppg * gp),
        reb: Math.round(rpg * gp),
        ast: Math.round(apg * gp),
        stl: Math.round(1.1 * gp),
        blk: Math.round(0.8 * gp),
        fgm: Math.round(ppg * 0.38 * gp),
        fga: Math.round(ppg * 0.8 * gp),
        tpm: Math.round(tpm * gp),
        tpa: Math.round(tpm * 2.5 * gp),
      };
    }
  }
  return stats;
}

describe('Phase 8B: 2027 NBA All-Star Weekend Engine', () => {
  it('selects authentic 24-man East & West All-Star rosters (5 Starters + 7 Reserves per conference, 1 Captain each)', () => {
    const teams = cloneTeams();
    const stats = mockMidseasonStats(teams);
    const asState = buildAllStarWeekendState(teams, stats, '2026-27', 2026, 'selected');

    expect(asState.year).toBe(2027);
    expect(getAllStarHostCity(2027)).toContain('피닉스');
    expect(asState.eastRoster).toHaveLength(12);
    expect(asState.westRoster).toHaveLength(12);

    for (const roster of [asState.eastRoster, asState.westRoster]) {
      const starters = roster.filter((p) => p.role === 'starter');
      const reserves = roster.filter((p) => p.role === 'reserve');
      const captains = roster.filter((p) => p.isCaptain);
      expect(starters).toHaveLength(5);
      expect(reserves).toHaveLength(7);
      expect(captains).toHaveLength(1);
    }

    // All 24 player IDs must be strictly unique
    const ids = new Set([...asState.eastRoster, ...asState.westRoster].map((p) => p.playerId));
    expect(ids.size).toBe(24);
  });

  it('simulates 3-Point Contest (8 -> 3 Finalists, max 40 pts) & Slam Dunk Contest (4 -> 2 Finalists, 50-pt scale)', () => {
    const teams = cloneTeams();
    const stats = mockMidseasonStats(teams);

    const tp = simulateThreePointContest(teams, stats, 'test-3pt-seed');
    expect(tp.completed).toBe(true);
    expect(tp.contestants).toHaveLength(8);
    expect(tp.contestants.filter((c) => c.finalScore !== undefined)).toHaveLength(3);
    expect(tp.contestants.filter((c) => c.isChampion)).toHaveLength(1);
    expect(tp.championId).toBeTruthy();
    for (const c of tp.contestants) {
      expect(c.round1Score).toBeGreaterThanOrEqual(0);
      expect(c.round1Score).toBeLessThanOrEqual(40);
      expect(c.racksRound1).toHaveLength(6);
      if (c.finalScore !== undefined) {
        expect(c.finalScore).toBeLessThanOrEqual(40);
      }
    }

    const dk = simulateDunkContest(teams, 'test-dunk-seed');
    expect(dk.completed).toBe(true);
    expect(dk.contestants).toHaveLength(4);
    expect(dk.contestants.filter((c) => c.finalTotal !== undefined)).toHaveLength(2);
    expect(dk.contestants.filter((c) => c.isChampion)).toHaveLength(1);
    expect(new Set(dk.contestants.map((c) => c.teamId)).size).toBe(4);
    for (const c of dk.contestants) {
      expect(c.round1Dunks).toHaveLength(2);
      for (const d of c.round1Dunks) {
        expect(d.score).toBeGreaterThanOrEqual(40);
        expect(d.score).toBeLessThanOrEqual(50);
      }
    }
  });

  it('simulates East vs West All-Star Game, auto-advances via calendar triggers, and merges All-Star honors into Career Stats', () => {
    const teams = cloneTeams();
    const stats = mockMidseasonStats(teams);
    const logs: ActivityLog[] = [];
    const inbox: InboxMessage[] = [];

    // 1. Feb 5 triggers official 24-man lock + Inbox notification
    let asState = advanceAllStarWeekendProgress({
      allStar: null,
      teams,
      playerStats: stats,
      season: '2026-27',
      seasonStartYear: 2026,
      userTeamId: 'BOS',
      currentDate: '2027-02-06',
      newLogs: logs,
      newInbox: inbox,
    });
    expect(asState?.stage).toBe('selected');
    expect(inbox.some((m) => m.id === 'msg-allstar-select-2027')).toBe(true);

    // 2. Simulate All-Star Game directly & verify box score totals match team scoreboard
    const game = simulateAllStarGame(asState!, teams, 'test-asg-seed');
    expect(game.eastScore).not.toBe(game.westScore);
    expect(game.eastBox).toHaveLength(12);
    expect(game.westBox).toHaveLength(12);
    expect(game.eastBox.reduce((s, r) => s + r.pts, 0)).toBe(game.eastScore);
    expect(game.westBox.reduce((s, r) => s + r.pts, 0)).toBe(game.westScore);
    expect(game.mvp.conference).toBe(game.winner);
    expect(game.highlights.length).toBeGreaterThanOrEqual(4);

    // 3. Past Feb 17 auto-completes unplayed contests & game cleanly
    asState = advanceAllStarWeekendProgress({
      allStar: asState,
      teams,
      playerStats: stats,
      season: '2026-27',
      seasonStartYear: 2026,
      userTeamId: 'BOS',
      currentDate: '2027-02-19',
      newLogs: logs,
      newInbox: inbox,
    });
    expect(asState?.stage).toBe('complete');
    expect(asState?.threePointContest?.completed).toBe(true);
    expect(asState?.dunkContest?.completed).toBe(true);
    expect(asState?.gameResult).not.toBeNull();
    expect(inbox.some((m) => m.id === 'msg-allstar-recap-2027')).toBe(true);

    // 4. Career stats merge credits All-Star selections, MVP, 3PT & Dunk titles
    const career = mergeSeasonIntoCareerStats({}, stats, teams, null, null, null, asState);
    const mvpId = asState!.gameResult!.mvp.playerId;
    expect(career[mvpId].allStarSelections).toBe(1);
    expect(career[mvpId].allStarMvps).toBe(1);
    const tpChampId = asState!.threePointContest!.championId!;
    expect(career[tpChampId].threePointTitles).toBe(1);
    const dkChampId = asState!.dunkContest!.championId!;
    expect(career[dkChampId].dunkTitles).toBe(1);
  });
});
