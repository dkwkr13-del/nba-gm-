import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import {
  buildFranchiseHistoryProfile,
  FRANCHISE_HISTORY_SEEDS,
  getFranchiseHistorySeed,
} from '../analytics/franchiseHistoryEngine';
import { createInitialLeagueRecordsState } from '../analytics/recordsEngine';
import { useGameStore } from '../../store/gameStore';
import type {
  LeagueTradeRecord,
  PlayerCareerStats,
  SeasonHistoryRecord,
  Team,
} from '../../types/game';

const leagueData = rawLeagueData as unknown as { teams: Team[] };
const initialTeams = leagueData.teams;

describe('Phase 41: Franchise History Archive & Retired Jerseys Tab Separation', () => {
  it('provides complete historical seeds for all 30 NBA teams plus SEA and LVG expansion franchises', () => {
    expect(initialTeams.length).toBe(30);
    for (const team of initialTeams) {
      const seed = getFranchiseHistorySeed(team);
      expect(seed.abbr).toBe(team.abbr);
      expect(seed.foundedYear).toBeGreaterThanOrEqual(1920);
      expect(seed.homeArena.length).toBeGreaterThan(2);
      expect(seed.eras.length).toBeGreaterThanOrEqual(3);
      expect(seed.leaders.pts.value).toBeGreaterThan(5000);
      expect(seed.leaders.reb.value).toBeGreaterThan(2000);
      expect(seed.leaders.ast.value).toBeGreaterThan(2000);
      expect(seed.leaders.stl.value).toBeGreaterThan(500);
      expect(seed.leaders.blk.value).toBeGreaterThan(300);
    }

    expect(FRANCHISE_HISTORY_SEEDS.BOS.historicalChampionshipYears.length).toBe(18);
    expect(FRANCHISE_HISTORY_SEEDS.LAL.historicalChampionshipYears.length).toBe(17);
    expect(FRANCHISE_HISTORY_SEEDS.SEA.historicalChampionshipYears).toContain(1979);
    expect(FRANCHISE_HISTORY_SEEDS.LVG.foundedYear).toBe(2026);
  });

  it('merges live save records into buildFranchiseHistoryProfile and detects broken all-time franchise stat records', () => {
    const teams = structuredClone(initialTeams);
    const nop = teams.find((t) => t.id === 'NOP')!;
    nop.wins = 58;
    nop.losses = 24;

    const history: SeasonHistoryRecord[] = [
      {
        season: '2026-27',
        seasonStartYear: 2026,
        championId: 'NOP',
        championName: nop.name,
        runnerUpId: 'BOS',
        runnerUpName: 'Boston Celtics',
        finalsMvp: {
          name: nop.players[0].name,
          teamId: 'NOP',
          ppg: 31.2,
          rpg: 8.4,
          apg: 6.1,
        },
        userTeamId: 'NOP',
        userRecord: '58승 24패',
        userConfRank: 1,
        awards: {
          season: '2026-27',
          mvp: null,
          dpoy: null,
          roy: null,
          sixthMan: null,
          allNbaFirst: [],
          allNbaSecond: [],
          allNbaThird: [],
        },
        scoringLeader: null,
        reboundLeader: null,
        assistLeader: null,
        tradeCount: 1,
      },
    ];

    const careerStats: Record<string, PlayerCareerStats> = {
      [nop.players[0].id]: {
        playerId: nop.players[0].id,
        name: nop.players[0].name,
        pos: nop.players[0].pos,
        lastTeamId: 'NOP',
        seasons: 6,
        gp: 420,
        pts: 12_500, // Surpasses NOP historical PTS leader Anthony Davis (11,059)
        reb: 3_100,
        ast: 2_400,
        stl: 500,
        blk: 400,
        fgm: 4800,
        fga: 8800,
        tpm: 300,
        tpa: 800,
        mvps: 1,
        finalsMvps: 1,
        dpoys: 0,
        roys: 0,
        sixthManAwards: 0,
        allNbaFirst: 3,
        allNbaSecond: 0,
        allNbaThird: 0,
        championships: 1,
        hofScore: 72,
      },
    };

    const trades: LeagueTradeRecord[] = [
      {
        id: 'tr-nop-1',
        date: '2027-01-15',
        season: '2026-27',
        isMultiTeam: false,
        isAiGenerated: false,
        teams: ['NOP', 'LAL'],
        headline: 'NOP ↔ LAL 우승 보강 트레이드',
        summary: [
          {
            teamId: 'NOP',
            receivedPlayers: ['베테랑 슈터'],
            receivedPicks: [],
          },
          {
            teamId: 'LAL',
            receivedPlayers: [],
            receivedPicks: ['2028 1R'],
          },
        ],
      },
    ];

    const profile = buildFranchiseHistoryProfile({
      team: nop,
      allTeams: teams,
      userTeamId: 'NOP',
      currentSeason: '2027-28',
      seasonHistory: history,
      careerStats,
      playerStats: {},
      leagueTrades: trades,
      leagueRecords: createInitialLeagueRecordsState(),
      hallOfFame: [],
      nbaCup: null,
    });

    expect(profile.totalChampionships).toBe(1);
    expect(profile.userEraChampionshipSeasons).toEqual(['2026-27']);
    const ptsLeader = profile.statLeaders.find((s) => s.statKey === 'pts')!;
    expect(ptsLeader.brokenByUserEra).toBe(true);
    expect(ptsLeader.userEraValue).toBe(12_500);
    expect(profile.seasonLedger.length).toBe(2); // LIVE 2027-28 + archived 2026-27
    expect(profile.keyMoments.some((m) => m.category === 'championship')).toBe(true);
    expect(profile.keyMoments.some((m) => m.category === 'trade')).toBe(true);
  });

  it('syncs newly retired jerseys directly into Franchise History profile moments and counts', async () => {
    await useGameStore.getState().selectTeam('LAL');
    await useGameStore.getState().retireJerseyForUserTeam({
      jerseyNumber: 77,
      playerName: 'Luka Doncic',
      honorsLabel: 'LAL 프랜차이즈 에이스',
      dedicationNote: '레이커스 새 시대를 연 #77 영구결번',
    });
    useGameStore.getState().completeActiveCeremony('dynasty_vow');
    useGameStore.getState().closeActiveCeremony();

    const st = useGameStore.getState();
    const lal = st.teams.find((t) => t.id === 'LAL')!;
    const profile = buildFranchiseHistoryProfile({
      team: lal,
      allTeams: st.teams,
      userTeamId: st.userTeamId,
      currentSeason: st.season,
      seasonHistory: st.seasonHistory,
      careerStats: st.careerStats,
      playerStats: st.playerStats,
      leagueTrades: st.leagueTrades,
      leagueRecords: st.leagueRecords,
      hallOfFame: st.hallOfFame,
      nbaCup: st.nbaCup,
    });

    expect(profile.retiredJerseyCount).toBe(9); // 8 seeded LAL legends + Luka #77
    expect(profile.keyMoments.some((m) => m.category === 'jersey' && m.title.includes('#77'))).toBe(true);
    expect(profile.keyMoments.some((m) => m.category === 'ceremony')).toBe(true);
  });
});
