import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { ActivityLog, GameResult, InboxMessage, LeagueDataFile, Team } from '../../types/game';
import { simulateMatch } from '../match/matchEngine';
import {
  advanceNbaCupProgress,
  computeCupGroupStandings,
  createInitialNbaCupState,
} from '../schedule-draft/nbaCupEngine';
import {
  analyzeScheduleMetrics,
  generateSeasonScheduleBundle,
  getSeasonCalendarMeta,
} from '../schedule-draft/schedule';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function cloneTeams(): Team[] {
  return structuredClone(leagueData.teams);
}

describe('Phase 6C: Realistic NBA Scheduler (B2B Distribution, Christmas Day, Off-Days) & Emirates NBA Cup', () => {
  it('generates exact 82 games (41H/41A) per team, 0 three-in-three streaks, and realistic NBA B2B counts (avg 12~16.5)', () => {
    const teams = cloneTeams();
    const seeds = [202627, 202707, 99123];

    for (const seed of seeds) {
      const { schedule, cupGroups, meta } = generateSeasonScheduleBundle(teams, seed, 2026);
      const audit = analyzeScheduleMetrics(schedule, teams, 2026);

      expect(audit.totalRegularGames).toBe(1230);
      expect(audit.openingNightGames).toBe(2);
      expect(audit.christmasGames).toBe(5);
      expect(audit.cupGroupGames).toBe(60);
      expect(audit.offDayViolations).toBe(0);
      expect(audit.totalThreeInThree).toBe(0);

      // Realistic NBA B2B distribution: league average strictly within realistic range & no extreme outliers
      expect(audit.avgB2B).toBeGreaterThanOrEqual(13.0);
      expect(audit.avgB2B).toBeLessThanOrEqual(16.5);
      expect(audit.maxB2B).toBeLessThanOrEqual(17);

      // Every team plays exact 82 regular games (41H/41A), 4 Cup Group games, and 0 same-day doubleheaders
      for (const teamAudit of audit.perTeam) {
        expect(teamAudit.games).toBe(82);
        expect(teamAudit.homeGames).toBe(41);
        expect(teamAudit.awayGames).toBe(41);
        expect(teamAudit.cupGroupGames).toBe(4);
        expect(teamAudit.threeInThreeCount).toBe(0);
      }

      // 6 Cup groups x 5 teams = 30 unique teams
      const groupKeys = Object.keys(cupGroups);
      expect(groupKeys).toHaveLength(6);
      const uniqueCupTeams = new Set(Object.values(cupGroups).flat());
      expect(uniqueCupTeams.size).toBe(30);

      // Verify zero same-day doubleheaders across all regular-season games
      const seenTeamDay = new Set<string>();
      for (const g of schedule) {
        if (g.isPreseason) continue;
        const hk = `${g.date}|${g.homeTeamId}`;
        const ak = `${g.date}|${g.awayTeamId}`;
        expect(seenTeamDay.has(hk)).toBe(false);
        expect(seenTeamDay.has(ak)).toBe(false);
        seenTeamDay.add(hk);
        seenTeamDay.add(ak);
      }

      // Verify Christmas Day (Dec 25) has 10 unique teams and Dec 24 has 0 games
      const xmasGames = schedule.filter((g) => g.date === meta.christmasDate);
      expect(xmasGames).toHaveLength(5);
      const xmasTeams = new Set(xmasGames.flatMap((g) => [g.homeTeamId, g.awayTeamId]));
      expect(xmasTeams.size).toBe(10);
      expect(schedule.filter((g) => g.date === meta.christmasEveDate)).toHaveLength(0);
      expect(schedule.filter((g) => g.date === meta.thanksgivingDate)).toHaveLength(0);
    }
  });

  it('computes dynamic calendar milestones cleanly for multi-season rollovers (2026-27 & 2027-28)', () => {
    const m26 = getSeasonCalendarMeta(2026);
    expect(m26.thanksgivingDate).toBe('2026-11-26');
    expect(m26.christmasDate).toBe('2026-12-25');
    expect(m26.mlkDayDate).toBe('2027-01-18');
    expect(m26.cupGroupDates).toHaveLength(5);

    const m27 = getSeasonCalendarMeta(2027);
    expect(m27.thanksgivingDate).toBe('2027-11-25');
    expect(m27.christmasDate).toBe('2027-12-25');
    expect(m27.mlkDayDate).toBe('2028-01-17');
    expect(m27.cupGroupDates).toHaveLength(5);
  });

  it('runs the full Emirates NBA Cup lifecycle: 60 Group Games -> QF -> Las Vegas SF -> Final & Cup MVP while keeping 82-game standings intact', () => {
    const teams = cloneTeams();
    const teamMap = new Map(teams.map((t) => [t.id, t]));
    const { schedule, cupGroups } = generateSeasonScheduleBundle(teams, 202627, 2026);
    const cup = createInitialNbaCupState('2026-27', cupGroups, 2026);
    const resultsByGameId = new Map<string, GameResult>();
    const newLogs: ActivityLog[] = [];
    const newInbox: InboxMessage[] = [];

    // Simulate all games day-by-day up to Dec 16, 2026
    while (true) {
      const pending = schedule
        .filter((g) => !g.played && !g.isPreseason && g.date <= '2026-12-16')
        .sort((a, b) => a.date.localeCompare(b.date));
      if (pending.length === 0) break;

      const day = pending[0].date;
      const dayGames = pending.filter((g) => g.date === day);
      for (const g of dayGames) {
        const home = teamMap.get(g.homeTeamId)!;
        const away = teamMap.get(g.awayTeamId)!;
        const res = simulateMatch(g.id, g.date, home, away, false, false, g.eventLabel);
        g.played = true;
        g.homeScore = res.homeScore;
        g.awayScore = res.awayScore;
        resultsByGameId.set(g.id, res);
      }

      const mutated = advanceNbaCupProgress({
        cup,
        schedule,
        teams,
        userTeamId: 'LAL',
        currentDate: day,
        resultsByGameId,
        newLogs,
        newInbox,
      });
      if (mutated) {
        schedule.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
      }
    }

    // Verify Group standings totals (each team played 4 group games)
    const standings = computeCupGroupStandings(cup, schedule);
    for (const rows of Object.values(standings)) {
      expect(rows).toHaveLength(5);
      for (const row of rows) {
        expect(row.gamesPlayed).toBe(4);
      }
    }

    // Verify Knockout stages all completed
    expect(cup.stage).toBe('complete');
    expect(cup.championId).toBeTruthy();
    expect(cup.runnerUpId).toBeTruthy();
    expect(cup.championId).not.toBe(cup.runnerUpId);
    expect(cup.cupMvp).not.toBeNull();
    expect(cup.cupMvp!.teamId).toBe(cup.championId);
    expect(cup.knockout.every((m) => m.winnerId !== null)).toBe(true);

    // Verify 7 Cup knockout games were appended with countsForStandings: false (so regular season stays exact 1,230)
    const cupKnockouts = schedule.filter(
      (g) => g.eventType === 'nba_cup_qf' || g.eventType === 'nba_cup_sf' || g.eventType === 'nba_cup_final'
    );
    expect(cupKnockouts).toHaveLength(7);
    expect(cupKnockouts.every((g) => g.countsForStandings === false)).toBe(true);
    expect(schedule.filter((g) => !g.isPreseason && g.countsForStandings !== false)).toHaveLength(1230);
  });
});
