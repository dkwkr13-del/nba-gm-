import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, PlayerCareerStats, PlayerSeasonStats } from '../../types/game';
import {
  ALL_TIME_LEGENDS_DB,
  buildAllTimeCareerLeaderboardSnapshot,
  computeGoatScore,
  detectMilestoneOvertakesAndNews,
} from '../analytics/goatAndAllTimeEngine';
import { createInitialLeagueRecordsState } from '../analytics/recordsEngine';
import { useGameStore } from '../../store/gameStore';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

describe('Phase 43: NBA GOAT Rankings, All-Time Career Records & Overtake Breaking News', () => {
  it('builds authentic 2026-27 opening-day GOAT Top 30 and all 9 All-Time Career Stat leaderboards with imminent milestone watch', () => {
    expect(ALL_TIME_LEGENDS_DB.length).toBeGreaterThanOrEqual(55);

    const snapshot = buildAllTimeCareerLeaderboardSnapshot({
      teams: structuredClone(leagueData.teams),
      userTeamId: 'LAL',
      careerStats: {},
      playerStats: {},
      currentAwards: null,
    });

    // GOAT Top 30 ordering sanity at 2026-27 opening day
    expect(snapshot.goatRankings.length).toBe(30);
    expect(snapshot.goatRankings[0].name).toBe('Michael Jordan');
    expect(snapshot.goatRankings[1].name).toBe('LeBron James');
    expect(snapshot.goatRankings[2].name).toBe('Kareem Abdul-Jabbar');

    // All 9 stat leaderboards populated with Top 10+ legends
    expect(snapshot.statLeaderboards.pts[0].name).toBe('LeBron James');
    expect(snapshot.statLeaderboards.reb[0].name).toBe('Wilt Chamberlain');
    expect(snapshot.statLeaderboards.ast[0].name).toBe('John Stockton');
    expect(snapshot.statLeaderboards.tpm[0].name).toBe('Stephen Curry');
    expect(snapshot.statLeaderboards.stl[0].name).toBe('John Stockton');
    expect(snapshot.statLeaderboards.blk[0].name).toBe('Hakeem Olajuwon');
    expect(snapshot.statLeaderboards.rings[0].name).toBe('Bill Russell');
    expect(snapshot.statLeaderboards.mvps[0].name).toBe('Kareem Abdul-Jabbar');
    expect(snapshot.statLeaderboards.fmvps[0].name).toBe('Michael Jordan');

    // Imminent Milestone Watch detects real close chases (e.g. KD chasing Wilt PTS, Lillard chasing Ray Allen 3PM)
    expect(snapshot.imminentMilestones.length).toBeGreaterThan(0);
    expect(
      snapshot.imminentMilestones.some(
        (m) =>
          (m.playerName === 'Kevin Durant' && m.category === 'pts') ||
          (m.playerName === 'Damian Lillard' && m.category === 'tpm')
      )
    ).toBe(true);

    // Pure GOAT score breakdown consistency
    const mjScore = computeGoatScore(ALL_TIME_LEGENDS_DB[0]);
    expect(mjScore.total).toBeCloseTo(
      mjScore.ringsScore + mjScore.awardsScore + mjScore.statsScore + mjScore.peakScore,
      1
    );
  });

  it('detects All-Time Career Stat overtakes and GOAT #1 takeover as virtual seasons accumulate, generating deduplicated breaking news articles', () => {
    const teams = structuredClone(leagueData.teams);
    const records = createInitialLeagueRecordsState();

    // Simulate Kevin Durant scoring 320 PTS in virtual season (31,325 + 320 = 31,645 -> passes Wilt 31,419 & Dirk 31,560!)
    // AND LeBron James winning 1 more Ring + FMVP + 500 PTS + 250 AST -> passes Jason Kidd AST & overtakes MJ for GOAT #1!
    const liveStats: Record<string, PlayerSeasonStats> = {
      'sim-kd': {
        playerId: 'sim-kd',
        name: 'Kevin Durant',
        teamId: 'HOU',
        pos: 'PF',
        gp: 12,
        min: 420,
        pts: 320,
        reb: 84,
        ast: 60,
        stl: 10,
        blk: 14,
        fgm: 120,
        fga: 220,
        tpm: 28,
        tpa: 68,
      },
      'sim-lbj': {
        playerId: 'sim-lbj',
        name: 'LeBron James',
        teamId: 'PHI',
        pos: 'SF',
        gp: 25,
        min: 850,
        pts: 550,
        reb: 180,
        ast: 250,
        stl: 65,
        blk: 20,
        fgm: 210,
        fga: 400,
        tpm: 55,
        tpa: 140,
      },
    };
    const careerStats: Record<string, PlayerCareerStats> = {
      'sim-lbj': {
        playerId: 'sim-lbj',
        name: 'LeBron James',
        pos: 'SF',
        lastTeamId: 'PHI',
        seasons: 1,
        gp: 70,
        pts: 1500,
        reb: 500,
        ast: 520,
        stl: 75,
        blk: 40,
        fgm: 580,
        fga: 1100,
        tpm: 140,
        tpa: 370,
        mvps: 0,
        finalsMvps: 1,
        dpoys: 0,
        roys: 0,
        sixthManAwards: 0,
        allNbaFirst: 1,
        allNbaSecond: 0,
        allNbaThird: 0,
        championships: 1,
        hofScore: 300,
      },
    };

    const res1 = detectMilestoneOvertakesAndNews({
      teams,
      userTeamId: 'LAL',
      careerStats,
      playerStats: liveStats,
      leagueRecords: records,
      season: '2026-27',
      date: '2026-12-15',
    });

    // Must detect LeBron GOAT #1 overtake over Michael Jordan AND KD PTS overtake AND LeBron AST overtake
    expect(res1.newOvertakes.some((e) => e.category === 'goat' && e.overtakerName === 'LeBron James' && e.newRank === 1)).toBe(true);
    expect(res1.newOvertakes.some((e) => e.category === 'pts' && e.overtakerName === 'Kevin Durant')).toBe(true);
    expect(res1.newOvertakes.some((e) => e.category === 'ast' && e.overtakerName === 'LeBron James')).toBe(true);
    expect(res1.newsBundle.articles.length).toBe(res1.newOvertakes.length);
    expect(res1.newsBundle.articles.every((a) => a.tags.includes('마일스톤'))).toBe(true);
    expect(res1.leagueRecords.milestoneOvertakes?.length).toBe(res1.newOvertakes.length);

    // Deduplication check: calling again with same stats generates 0 duplicate overtakes/articles!
    const res2 = detectMilestoneOvertakesAndNews({
      teams,
      userTeamId: 'LAL',
      careerStats,
      playerStats: liveStats,
      leagueRecords: res1.leagueRecords,
      season: '2026-27',
      date: '2026-12-16',
    });
    expect(res2.newOvertakes.length).toBe(0);
    expect(res2.newsBundle.articles.length).toBe(0);
  });

  it('automatically triggers real milestone overtake articles in NBA Newsroom when simulating virtual regular-season games via Zustand store', async () => {
    await useGameStore.getState().selectTeam('LAL');
    // Advance 65 days (Oct 1 -> early Dec, ~20 regular-season games) so KD / Harden / Lillard / DeRozan accumulate stats & pass legends!
    await useGameStore.getState().advanceDays(65);
    const st = useGameStore.getState();

    const overtakes = st.leagueRecords.milestoneOvertakes ?? [];
    expect(overtakes.length).toBeGreaterThan(0);

    // Verify matching breaking articles were published directly into newsFeed.articles!
    const milestoneArticles = st.newsFeed.articles.filter((a) => a.tags.includes('마일스톤'));
    expect(milestoneArticles.length).toBeGreaterThan(0);
  });
});
