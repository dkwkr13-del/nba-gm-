import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type {
  GameResult,
  LeagueDataFile,
  LeagueTradeRecord,
  PlayerSeasonStats,
  Team,
} from '../../types/game';
import {
  createInitialNewsFeed,
  generateFaSigningNews,
  generateGameNews,
  generateStarInjuryNews,
  generateTradeNews,
  maybeGenerateWeeklyColumn,
  mergeNewsUpdates,
} from '../ai/newsEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

describe('Phase 14: NBA 뉴스룸 (X 인사이더 · 방송 패널 토론 · 팬 반응 · 트레이드 등급 · POTW)', () => {
  const teams: Team[] = structuredClone(leagueData.teams);

  it('개막 시드 뉴스(프리뷰 톱기사·구단 전담 리포트·Shams X 속보 3건)를 정상 생성한다', () => {
    const feed = createInitialNewsFeed(teams, 'LAL', '2026-27', '2026-10-01');
    expect(feed.articles.length).toBeGreaterThanOrEqual(2);
    expect(feed.socialPosts.length).toBeGreaterThanOrEqual(3);
    expect(feed.articles[0].panelComments.length).toBeGreaterThanOrEqual(2);
    expect(feed.articles[0].fanReactions.length).toBeGreaterThanOrEqual(2);
    expect(feed.socialPosts[0].handle).toBe('@ShamsCharania');
  });

  it('45득점 폭발 경기 시 빅매치 기사·방송 패널 코멘트·팬 반응·X 속보를 생성한다', () => {
    const res: GameResult = {
      gameId: 'g-news-45pts',
      date: '2026-11-12',
      isPreseason: false,
      homeTeamId: 'LAL',
      awayTeamId: 'DEN',
      homeScore: 124,
      awayScore: 118,
      homeQuarters: [31, 30, 32, 31],
      awayQuarters: [29, 28, 31, 30],
      overtime: false,
      homeBox: [
        {
          playerId: 'luka-1',
          name: 'Luka Doncic',
          pos: 'PG',
          min: 39,
          pts: 45,
          reb: 11,
          ast: 10,
          stl: 2,
          blk: 0,
          fgm: 15,
          fga: 26,
          tpm: 6,
          tpa: 12,
          ftm: 9,
          fta: 10,
        },
      ],
      awayBox: [],
    };

    const bundle = generateGameNews({
      result: res,
      teams,
      season: '2026-27',
      userTeamId: 'LAL',
    });

    expect(bundle.articles).toHaveLength(1);
    expect(bundle.articles[0].category).toBe('game_recap');
    expect(bundle.articles[0].headline).toContain('45득점 폭발');
    expect(bundle.articles[0].panelComments.length).toBeGreaterThanOrEqual(2);
    expect(bundle.articles[0].fanReactions.length).toBeGreaterThanOrEqual(3);
    expect(bundle.socialPosts).toHaveLength(1);
  });

  it('리그 타 구단 스타(OVR 84+)가 15경기 장기 부상을 당하면 뉴스룸 기사·X 속보·소식함 브리핑을 동시에 발행한다', () => {
    const bos = structuredClone(teams.find((t) => t.id === 'BOS')!);
    const star = bos.players.filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr)[0];
    star.injury = {
      team: 'BOS',
      injury: '발목 고도 염좌',
      status: '16경기 결장',
      severity: 'long',
      gamesOut: 16,
    };

    const bundle = generateStarInjuryNews({
      team: bos,
      player: star,
      date: '2026-12-03',
      season: '2026-27',
      isUserTeam: false,
    });

    expect(bundle.articles).toHaveLength(1);
    expect(bundle.articles[0].category).toBe('injury');
    expect(bundle.socialPosts).toHaveLength(1);
    expect(bundle.socialPosts[0].tag).toBe('INJURY');
    expect(bundle.inboxMessages).toHaveLength(1);
    expect(bundle.inboxMessages[0].quickLinkTab).toBe('news');
  });

  it('블록버스터 트레이드 성사 시 양 팀 트레이드 등급(A+~F)·패널 토론·팬 반응·소식함 특보를 생성한다', () => {
    const record: LeagueTradeRecord = {
      id: 'tr-test-news-1',
      date: '2027-01-20',
      season: '2026-27',
      isMultiTeam: false,
      isAiGenerated: true,
      teams: ['BOS', 'BKN'],
      headline: 'BOS ↔ BKN 블록버스터 트레이드',
      summary: [
        { teamId: 'BOS', receivedPlayers: ['Michael Porter Jr. (86)'], receivedPicks: [] },
        { teamId: 'BKN', receivedPlayers: ['Payton Pritchard (79)'], receivedPicks: ['2028 1R'] },
      ],
    };

    const bundle = generateTradeNews({
      record,
      teams,
      season: '2026-27',
      isUserInvolved: false,
    });

    expect(bundle.articles).toHaveLength(1);
    expect(bundle.articles[0].category).toBe('trade_grade');
    expect(bundle.articles[0].tradeGrades).toHaveLength(2);
    expect(bundle.articles[0].panelComments.length).toBeGreaterThanOrEqual(2);
    expect(bundle.socialPosts[0].tag).toBe('TRADE');
    expect(bundle.inboxMessages).toHaveLength(1);
  });

  it('7일 주기 주간 칼럼 생성 시 동·서부 이주의 선수(POTW)와 MVP 레이스 칼럼을 자동 발행한다', () => {
    const base = createInitialNewsFeed(teams, 'LAL', '2026-27', '2026-10-01');
    const stats: Record<string, PlayerSeasonStats> = {};
    for (const t of teams.slice(0, 12)) {
      const p = t.players[0];
      if (!p) continue;
      stats[p.id] = {
        playerId: p.id,
        name: p.name,
        teamId: t.id,
        pos: p.pos,
        gp: 5,
        min: 180,
        pts: 145,
        reb: 40,
        ast: 35,
        stl: 8,
        blk: 4,
        fgm: 54,
        fga: 105,
        tpm: 16,
        tpa: 40,
        ftm: 21,
        fta: 24,
      };
    }

    const wk = maybeGenerateWeeklyColumn({
      newsFeed: base,
      teams,
      playerStats: stats,
      userTeamId: 'LAL',
      currentDate: '2026-11-05',
      season: '2026-27',
      seasonStartYear: 2026,
    });

    expect(wk.articles).toHaveLength(1);
    expect(wk.articles[0].category).toBe('column');
    expect(wk.potwEntries?.length).toBeGreaterThanOrEqual(1);
    const merged = mergeNewsUpdates(base, wk);
    expect(merged.lastWeeklyColumnDate).toBe('2026-11-05');

    // Within 7 days, should not emit duplicate weekly column
    const dup = maybeGenerateWeeklyColumn({
      newsFeed: merged,
      teams,
      playerStats: stats,
      userTeamId: 'LAL',
      currentDate: '2026-11-09',
      season: '2026-27',
      seasonStartYear: 2026,
    });
    expect(dup.articles).toHaveLength(0);
  });

  it('대형 FA 계약 시 뉴스룸 기사 및 X 속보를 발행한다', () => {
    const lal = teams.find((t) => t.id === 'LAL')!;
    const fa = generateFaSigningNews({
      playerName: 'Khris Middleton',
      pos: 'SF',
      ovr: 81,
      salary: 14_000_000,
      contractLabel: '2년 $28M (MLE)',
      team: lal,
      date: '2027-07-06',
      season: '2027-28',
    });
    expect(fa.articles).toHaveLength(1);
    expect(fa.socialPosts).toHaveLength(1);
  });
});
