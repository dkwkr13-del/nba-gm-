import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { GameResult, LeagueDataFile, PlayerCareerStats, PlayerPlayoffStats, Team } from '../../types/game';
import { mergeSeasonIntoCareerStats } from '../analytics/awardsEngine';
import {
  buildAllTimeCareerLeaderboardSnapshot,
  detectMilestoneOvertakesAndNews,
  PLAYOFF_RECORD_CATEGORIES,
} from '../analytics/goatAndAllTimeEngine';
import {
  accumulatePlayoffGameStats,
  advancePlayoffRound,
  initializePlayoffs,
} from '../schedule-draft/playoffs';
import { createInitialLeagueRecordsState } from '../analytics/recordsEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function makeMockGameResult(params: {
  gameId: string;
  date: string;
  homeTeamId: string;
  awayTeamId: string;
  homePlayer: { id: string; name: string; pos: string; pts: number; reb: number; ast: number; tpm: number; stl: number; blk: number };
  awayPlayer: { id: string; name: string; pos: string; pts: number; reb: number; ast: number; tpm: number; stl: number; blk: number };
}): GameResult {
  const { gameId, date, homeTeamId, awayTeamId, homePlayer, awayPlayer } = params;
  return {
    gameId,
    date,
    homeTeamId,
    awayTeamId,
    homeScore: 112,
    awayScore: 105,
    overtime: false,
    isPreseason: false,
    isPlayoff: true,
    homeQuarters: [28, 29, 27, 28],
    awayQuarters: [26, 25, 28, 26],
    homeBox: [
      {
        playerId: homePlayer.id,
        name: homePlayer.name,
        pos: homePlayer.pos,
        min: 41,
        pts: homePlayer.pts,
        reb: homePlayer.reb,
        ast: homePlayer.ast,
        stl: homePlayer.stl,
        blk: homePlayer.blk,
        fgm: 15,
        fga: 28,
        tpm: homePlayer.tpm,
        tpa: Math.max(homePlayer.tpm, 8),
        ftm: 6,
        fta: 7,
      },
    ],
    awayBox: [
      {
        playerId: awayPlayer.id,
        name: awayPlayer.name,
        pos: awayPlayer.pos,
        min: 39,
        pts: awayPlayer.pts,
        reb: awayPlayer.reb,
        ast: awayPlayer.ast,
        stl: awayPlayer.stl,
        blk: awayPlayer.blk,
        fgm: 11,
        fga: 22,
        tpm: awayPlayer.tpm,
        tpa: Math.max(awayPlayer.tpm, 6),
        ftm: 4,
        fta: 5,
      },
    ],
  };
}

describe('Phase 45 (P1-1): Playoff All-Time Records Separation, Finals 40+ Tracking & PO Milestone Breaking News', () => {
  it('excludes Play-In (round 0) per NBA rules, accumulates rounds 1-4 cleanly, and blocks duplicate gameId double-counting', () => {
    const playInGame = makeMockGameResult({
      gameId: 'pi-w-78-g1',
      date: '2027-04-16',
      homeTeamId: 'LAL',
      awayTeamId: 'GSW',
      homePlayer: { id: 'p-luka', name: 'Luka Doncic', pos: 'PG', pts: 45, reb: 10, ast: 11, tpm: 6, stl: 2, blk: 1 },
      awayPlayer: { id: 'p-curry', name: 'Stephen Curry', pos: 'PG', pts: 38, reb: 5, ast: 7, tpm: 8, stl: 1, blk: 0 },
    });

    // Round 0 (Play-In) MUST NOT count toward official Playoff stats!
    const acc0 = accumulatePlayoffGameStats(undefined, undefined, playInGame, 0);
    expect(acc0.added).toBe(false);
    expect(Object.keys(acc0.playerStats)).toHaveLength(0);
    expect(acc0.processedGameIds).toHaveLength(0);

    // Round 1 (First Round) MUST count, including games40Plus (but NOT finals40Plus)
    const r1Game = makeMockGameResult({
      gameId: 'r1-w-18-g1',
      date: '2027-04-20',
      homeTeamId: 'LAL',
      awayTeamId: 'GSW',
      homePlayer: { id: 'p-luka', name: 'Luka Doncic', pos: 'PG', pts: 43, reb: 9, ast: 12, tpm: 5, stl: 2, blk: 0 },
      awayPlayer: { id: 'p-curry', name: 'Stephen Curry', pos: 'PG', pts: 31, reb: 4, ast: 6, tpm: 7, stl: 1, blk: 0 },
    });
    const acc1 = accumulatePlayoffGameStats(acc0.playerStats, acc0.processedGameIds, r1Game, 1);
    expect(acc1.added).toBe(true);
    expect(acc1.playerStats['p-luka'].gp).toBe(1);
    expect(acc1.playerStats['p-luka'].pts).toBe(43);
    expect(acc1.playerStats['p-luka'].games40Plus).toBe(1);
    expect(acc1.playerStats['p-luka'].finals40Plus).toBe(0);

    // Re-processing exact same gameId MUST be blocked (zero double-counting!)
    const accDup = accumulatePlayoffGameStats(acc1.playerStats, acc1.processedGameIds, r1Game, 1);
    expect(accDup.added).toBe(false);
    expect(accDup.playerStats['p-luka'].pts).toBe(43);
    expect(accDup.playerStats['p-luka'].gp).toBe(1);

    // Round 4 (NBA Finals) 40+ point game MUST increment BOTH games40Plus and finals40Plus!
    const finalsGame = makeMockGameResult({
      gameId: 'nba-finals-g3',
      date: '2027-06-11',
      homeTeamId: 'LAL',
      awayTeamId: 'BOS',
      homePlayer: { id: 'p-luka', name: 'Luka Doncic', pos: 'PG', pts: 44, reb: 11, ast: 10, tpm: 6, stl: 2, blk: 1 },
      awayPlayer: { id: 'p-tatum', name: 'Jayson Tatum', pos: 'SF', pts: 36, reb: 8, ast: 5, tpm: 5, stl: 1, blk: 1 },
    });
    const accFinals = accumulatePlayoffGameStats(acc1.playerStats, acc1.processedGameIds, finalsGame, 4);
    expect(accFinals.added).toBe(true);
    expect(accFinals.playerStats['p-luka'].gp).toBe(2);
    expect(accFinals.playerStats['p-luka'].pts).toBe(87);
    expect(accFinals.playerStats['p-luka'].games40Plus).toBe(2);
    expect(accFinals.playerStats['p-luka'].finalsGp).toBe(1);
    expect(accFinals.playerStats['p-luka'].finalsPts).toBe(44);
    expect(accFinals.playerStats['p-luka'].finals40Plus).toBe(1);
  });

  it('verifies authentic NBA Playoff all-time #1 legends across all 8 PO categories and backward compatibility with legacy careerStats', () => {
    const teams: Team[] = structuredClone(leagueData.teams);
    // Legacy save careerStats without any po* fields
    const legacyCareer: Record<string, PlayerCareerStats> = {
      'legacy-1': {
        playerId: 'legacy-1',
        name: 'LeBron James',
        pos: 'SF',
        lastTeamId: 'LAL',
        seasons: 1,
        gp: 65,
        pts: 1500,
        reb: 450,
        ast: 500,
        stl: 75,
        blk: 40,
        fgm: 560,
        fga: 1100,
        tpm: 130,
        tpa: 340,
        mvps: 0,
        finalsMvps: 0,
        dpoys: 0,
        roys: 0,
        sixthManAwards: 0,
        allNbaFirst: 0,
        allNbaSecond: 0,
        allNbaThird: 0,
        championships: 0,
        hofScore: 100,
      },
    };

    const snap = buildAllTimeCareerLeaderboardSnapshot({
      teams,
      userTeamId: 'LAL',
      careerStats: legacyCareer,
      playerStats: {},
      playoffStats: null,
    });

    for (const cat of PLAYOFF_RECORD_CATEGORIES) {
      expect(snap.playoffLeaderboards[cat].length).toBeGreaterThanOrEqual(10);
    }

    // Authentic NBA Playoff All-Time #1 Kings
    expect(snap.playoffLeaderboards.po_pts[0].name).toBe('LeBron James');
    expect(snap.playoffLeaderboards.po_reb[0].name).toBe('Bill Russell');
    expect(snap.playoffLeaderboards.po_ast[0].name).toBe('Magic Johnson');
    expect(snap.playoffLeaderboards.po_tpm[0].name).toBe('Stephen Curry');
    expect(snap.playoffLeaderboards.finals_40pt[0].name).toBe('Jerry West');
    expect(snap.playoffLeaderboards.po_40pt[0].name).toBe('Michael Jordan');
    expect(snap.playoffLeaderboards.po_stl[0].name).toBe('LeBron James');
    expect(snap.playoffLeaderboards.po_blk[0].name).toBe('Tim Duncan');

    // Regular season virtual pts gain (+1500) must NOT leak into Playoff PTS!
    expect(snap.playoffLeaderboards.po_pts[0].virtualEraGain).toBe(0);
    expect(snap.playoffImminentMilestones.length).toBeGreaterThan(0);
  });

  it('detects Playoff All-Time overtakes (PO PTS, PO 3PM) & Finals 40+ point explosion and generates dedicated Playoff breaking news without duplicates', () => {
    const teams: Team[] = structuredClone(leagueData.teams);
    const records = createInitialLeagueRecordsState();

    // Inject playoff stats where:
    // 1) Kevin Durant (+220 PO PTS) overtakes Tim Duncan (5,172) for PO PTS #6!
    // 2) Jayson Tatum (+25 PO 3PM) overtakes Reggie Miller (320) for PO 3PM #7!
    // 3) LeBron James drops 1 more Finals 40+ game (8 -> 9) -> triggers dedicated Finals 40+ breaking news!
    const playoffStats: Record<string, PlayerPlayoffStats> = {
      'po-kd': {
        playerId: 'po-kd',
        name: 'Kevin Durant',
        pos: 'PF',
        teamId: 'HOU',
        gp: 8,
        min: 312,
        pts: 220,
        reb: 58,
        ast: 34,
        stl: 9,
        blk: 11,
        fgm: 82,
        fga: 158,
        tpm: 22,
        tpa: 52,
        games40Plus: 1,
        finalsGp: 0,
        finalsPts: 0,
        finals40Plus: 0,
      },
      'po-tatum': {
        playerId: 'po-tatum',
        name: 'Jayson Tatum',
        pos: 'SF',
        teamId: 'BOS',
        gp: 7,
        min: 280,
        pts: 196,
        reb: 62,
        ast: 38,
        stl: 8,
        blk: 5,
        fgm: 68,
        fga: 145,
        tpm: 25,
        tpa: 64,
        games40Plus: 1,
        finalsGp: 0,
        finalsPts: 0,
        finals40Plus: 0,
      },
      'po-lebron': {
        playerId: 'po-lebron',
        name: 'LeBron James',
        pos: 'SF',
        teamId: 'LAL',
        gp: 4,
        min: 168,
        pts: 142,
        reb: 36,
        ast: 34,
        stl: 6,
        blk: 4,
        fgm: 54,
        fga: 98,
        tpm: 12,
        tpa: 28,
        games40Plus: 1,
        finalsGp: 4,
        finalsPts: 142,
        finals40Plus: 1,
      },
    };

    const res = detectMilestoneOvertakesAndNews({
      teams,
      userTeamId: 'LAL',
      careerStats: {},
      playerStats: {},
      playoffStats,
      seriesLabel: '2027 NBA FINALS G4',
      currentAwards: null,
      leagueRecords: records,
      season: '2026-27',
      date: '2027-06-14',
    });

    const kdPoPtsEv = res.newOvertakes.find((e) => e.category === 'po_pts' && e.overtakerName === 'Kevin Durant');
    const tatumPo3pmEv = res.newOvertakes.find((e) => e.category === 'po_tpm' && e.overtakerName === 'Jayson Tatum');
    const lebronFinals40Ev = res.newOvertakes.find((e) => e.category === 'finals_40pt' && e.overtakerName === 'LeBron James');

    expect(kdPoPtsEv).toBeDefined();
    expect(kdPoPtsEv?.scope).toBe('playoff');
    expect(kdPoPtsEv?.overtakenName).toBe('Tim Duncan');
    expect(kdPoPtsEv?.seriesLabel).toBe('2027 NBA FINALS G4');

    expect(tatumPo3pmEv).toBeDefined();
    expect(tatumPo3pmEv?.scope).toBe('playoff');
    expect(tatumPo3pmEv?.overtakenName).toBe('Reggie Miller');

    expect(lebronFinals40Ev).toBeDefined();
    expect(lebronFinals40Ev?.scope).toBe('playoff');
    expect(lebronFinals40Ev?.newValue).toBe(9);

    // Matching NBA Newsroom articles & @NBAHistory social posts generated
    expect(res.newsBundle.articles.length).toBe(res.newOvertakes.length);
    expect(res.newsBundle.articles.some((a) => a.tags.includes('PO 마일스톤'))).toBe(true);
    expect(res.newsBundle.socialPosts.length).toBe(res.newOvertakes.length);

    // Running again with identical state MUST generate 0 duplicate events!
    const res2 = detectMilestoneOvertakesAndNews({
      teams,
      userTeamId: 'LAL',
      careerStats: {},
      playerStats: {},
      playoffStats,
      seriesLabel: '2027 NBA FINALS G4',
      currentAwards: null,
      leagueRecords: res.leagueRecords,
      season: '2026-27',
      date: '2027-06-14',
    });
    expect(res2.newOvertakes).toHaveLength(0);
  });

  it('accumulates all G1-G7 games across full advancePlayoffRound bracket and persists PO totals via mergeSeasonIntoCareerStats', () => {
    const teams: Team[] = structuredClone(leagueData.teams).map((t, idx) => ({
      ...t,
      wins: 55 - (idx % 15) * 2,
      losses: 27 + (idx % 15) * 2,
    }));

    let po = initializePlayoffs(teams);
    let guard = 0;
    while (po.stage !== 'complete' && guard < 10) {
      po = advancePlayoffRound(po, teams, '2027-05-20');
      guard += 1;
    }

    expect(po.stage).toBe('complete');
    expect(po.playerStats).toBeDefined();
    expect(po.processedGameIds).toBeDefined();
    // 15 official PO series (8 R1 + 4 R2 + 2 CF + 1 Finals) x minimum 4 games = >= 60 games (Play-In excluded!)
    expect(po.processedGameIds!.length).toBeGreaterThanOrEqual(60);
    expect(po.processedGameIds!.some((id) => id.startsWith('pi-'))).toBe(false);

    const poEntries = Object.values(po.playerStats!);
    expect(poEntries.length).toBeGreaterThan(100);
    const totalPoPts = poEntries.reduce((s, p) => s + p.pts, 0);
    expect(totalPoPts).toBeGreaterThan(10_000);

    // Fold into careerStats and verify persistence across offseason rollover
    const career = mergeSeasonIntoCareerStats(
      {},
      {},
      teams,
      null,
      po.championId,
      po.finalsMvp,
      null,
      po.playerStats
    );

    const topPoScorer = [...poEntries].sort((a, b) => b.pts - a.pts)[0];
    expect(career[topPoScorer.playerId]).toBeDefined();
    expect(career[topPoScorer.playerId].poPts).toBe(topPoScorer.pts);
    expect(career[topPoScorer.playerId].poGp).toBe(topPoScorer.gp);
    // Regular season pts stayed 0 (clean separation!)
    expect(career[topPoScorer.playerId].pts).toBe(0);
  });
});
