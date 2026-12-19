import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import {
  advanceDeadlineCountdown,
  createInitialDeadlineCountdownState,
  evaluateDeadlineD2AutoTrigger,
} from '../ai/deadlineCountdownEngine';
import { buildTradeTreeLineages, resolvePickToDraftedRookie } from '../analytics/tradeTreeEngine';
import { useGameStore } from '../../state/gameStore';
import type {
  CBAConfig,
  DraftProspect,
  LeagueTradeRecord,
  OffseasonState,
  Player,
  PlayerSeasonStats,
  Team,
} from '../../types/game';

const leagueData = rawLeagueData as unknown as { teams: Team[]; cba: CBAConfig };
const initialTeams = leagueData.teams;
const cba = leagueData.cba;

describe('Phase 37-C: D-Day 48h War Room Persistence, Feb D-2 Auto-Trigger & 4-Hop Deep Trade Tree', () => {
  it('triggers real February D-2 auto-alert exactly once, syncs hours on D-1/D-0, and closes on D+1', () => {
    const teams = structuredClone(initialTeams);

    // 1) November 15 -> outside D-2 window -> does not trigger
    const novRes = evaluateDeadlineD2AutoTrigger({
      existing: null,
      teams,
      userTeamId: 'LAL',
      tradeBlockIds: [],
      currentDate: '2026-11-15',
      seasonStartYear: 2026,
      cba,
    });
    expect(novRes.justTriggered).toBe(false);
    expect(novRes.state).toBeNull();
    expect(novRes.inboxMessage).toBeNull();

    // 2) February 2, 2027 (2026-27 deadline is 2027-02-04 -> D-2) -> auto-triggers 48h War Room!
    const d2Res = evaluateDeadlineD2AutoTrigger({
      existing: null,
      teams,
      userTeamId: 'LAL',
      tradeBlockIds: [],
      currentDate: '2027-02-02',
      seasonStartYear: 2026,
      cba,
    });
    expect(d2Res.justTriggered).toBe(true);
    expect(d2Res.state).not.toBeNull();
    expect(d2Res.state?.autoTriggeredAtD2).toBe(true);
    expect(d2Res.state?.seasonStartYear).toBe(2026);
    expect(d2Res.state?.hoursRemaining).toBe(48);
    expect(d2Res.state?.lastSyncedDate).toBe('2027-02-02');
    expect(d2Res.inboxMessage?.subject).toContain('D-2 자동 경보');
    expect(d2Res.logMessage).toContain('데드라인 D-2 자동 경보');

    // 3) February 3, 2027 (D-1) -> does NOT duplicate alert, syncs hours down to 24h!
    const d1Res = evaluateDeadlineD2AutoTrigger({
      existing: d2Res.state,
      teams,
      userTeamId: 'LAL',
      tradeBlockIds: [],
      currentDate: '2027-02-03',
      seasonStartYear: 2026,
      cba,
    });
    expect(d1Res.justTriggered).toBe(false);
    expect(d1Res.inboxMessage).toBeNull();
    expect(d1Res.state?.hoursRemaining).toBe(24);
    expect(d1Res.state?.lastSyncedDate).toBe('2027-02-03');

    // 4) February 5, 2027 (D+1) -> auto-closes countdown cleanly
    const closedRes = evaluateDeadlineD2AutoTrigger({
      existing: d1Res.state,
      teams,
      userTeamId: 'LAL',
      tradeBlockIds: [],
      currentDate: '2027-02-05',
      seasonStartYear: 2026,
      cba,
    });
    expect(closedRes.justClosed).toBe(true);
    expect(closedRes.state?.hoursRemaining).toBe(0);
    expect(closedRes.state?.active).toBe(false);
    expect(closedRes.state?.biddingWars.every((w) => w.status === 'expired')).toBe(true);
  });

  it('persists D-Day 48h countdown steps in Zustand store across tab switches and resets cleanly on new team select', async () => {
    await useGameStore.getState().selectTeam('LAL');
    expect(useGameStore.getState().deadlineCountdown).toBeNull();

    // Open and initialize countdown
    useGameStore.getState().initDeadlineCountdown();
    const initial = useGameStore.getState().deadlineCountdown;
    expect(initial).not.toBeNull();
    expect(initial?.hoursRemaining).toBe(48);

    // Step +6h -> persists at 42h
    useGameStore.getState().stepDeadlineCountdown(6);
    expect(useGameStore.getState().deadlineCountdown?.hoursRemaining).toBe(42);

    // Switch active tab away and back -> persisted 42h survives!
    useGameStore.getState().setActiveTab('roster');
    useGameStore.getState().openTradeDeadlineWarRoom();
    expect(useGameStore.getState().activeTab).toBe('trade');
    expect(useGameStore.getState().tradeInitialSubTab).toBe('deadline_live');
    expect(useGameStore.getState().deadlineCountdown?.hoursRemaining).toBe(42);

    // Manual advance helper also updates lastSyncedDate
    const stepped = advanceDeadlineCountdown({
      state: createInitialDeadlineCountdownState({
        teams: useGameStore.getState().teams,
        userTeamId: 'LAL',
        tradeBlockIds: [],
        currentDate: '2027-01-10',
        cba,
      }),
      hoursStep: 12,
      teams: useGameStore.getState().teams,
      userTeamId: 'LAL',
      cba,
      currentDate: '2027-01-11',
    });
    expect(stepped.hoursRemaining).toBe(36);
    expect(stepped.lastSyncedDate).toBe('2027-01-11');

    // Selecting a new team resets deadlineCountdown
    await useGameStore.getState().selectTeam('BOS');
    expect(useGameStore.getState().deadlineCountdown).toBeNull();
  });

  it('traces 4-Hop chained re-trades and resolves traded draft picks to real drafted rookie names via offseason & rookieMeta', () => {
    const teams = structuredClone(initialTeams);
    const lal = teams.find((t) => t.id === 'LAL')!;
    const bos = teams.find((t) => t.id === 'BOS')!;
    const mia = teams.find((t) => t.id === 'MIA')!;
    const den = teams.find((t) => t.id === 'DEN')!;

    const starPlayer = lal.players[0];
    const youngGuard = bos.players[0];

    // Add a real drafted rookie to MIA's roster matching a traded 2027 1R #4 pick
    const draftedRookie: Player = {
      ...structuredClone(mia.players[0]),
      id: 'rookie-2027-aj-dybantsa',
      name: 'AJ 디반차',
      pos: 'SF',
      age: 19,
      ovr: 83,
      rookieMeta: {
        draftYear: 2027,
        draftPick: 4,
        yearsPro: 0,
        trueCeiling: 96,
        initialEstimate: '올NBA 1st 잠재력',
        currentEstimate: '프랜차이즈 에이스',
        trajectoryNote: '2027 드래프트 4순위 슈퍼스타 포워드',
        confidenceStage: '초기 윤곽 (1년차)',
      },
    };
    mia.players.push(draftedRookie);

    const mockProspect = {
      id: draftedRookie.id,
      name: draftedRookie.name,
      pos: 'SF',
      age: 19,
      ovr: 83,
      pot: 96,
      college: 'BYU',
      archetype: '슬래싱 투웨이 윙',
      comp: '트레이시 맥그레디',
      tier: 'franchise',
      height: '6\'9"',
      weight: 210,
      wingspan: '7\'1"',
      stats: { ppg: 22.4, rpg: 6.8, apg: 4.1, fgPct: 48.5, tpPct: 37.8 },
    } as unknown as DraftProspect;

    const mockOffseason: OffseasonState = {
      stage: 'free_agency',
      draftYear: 2027,
      draftOrder: ['MIA'],
      pickSlots: [
        {
          pickNumber: 4,
          round: 1,
          originalTeamId: 'LAL',
          ownerTeamId: 'MIA',
        },
      ],
      currentPickIdx: 1,
      availableProspects: [],
      selections: [
        {
          pickNumber: 4,
          round: 1,
          teamId: 'MIA',
          originalTeamId: 'LAL',
          prospect: mockProspect,
          salary: 10_200_000,
          contractType: 'rookie_scale_1r',
        },
      ],
      activeTradeOffers: [],
      udfaSignedIds: [],
      draftTradesCount: 0,
      draftNightTrades: [],
    };

    const playerStats: Record<string, PlayerSeasonStats> = {
      [draftedRookie.id]: {
        playerId: draftedRookie.id,
        name: draftedRookie.name,
        teamId: 'MIA',
        pos: 'SF',
        gp: 54,
        min: 1750,
        pts: 1080,
        reb: 320,
        ast: 210,
        stl: 68,
        blk: 35,
        fgm: 390,
        fga: 810,
        tpm: 112,
        tpa: 295,
        ftm: 188,
        fta: 224,
      },
    };

    // Direct pick resolution check (offseason.selections + rookieMeta fallback)
    const resolved = resolvePickToDraftedRookie({
      pickLabel: '2027 1R #4 (LAL)',
      recipientTeamId: 'MIA',
      teams,
      offseason: mockOffseason,
      playerStats,
      careerStats: {},
    });
    expect(resolved).not.toBeNull();
    expect(resolved?.playerName).toBe('AJ 디반차');
    expect(resolved?.pickNumber).toBe(4);
    expect(resolved?.ovr).toBe(83);
    expect(resolved?.ws).toBeGreaterThan(2);

    // Multi-season rookieMeta fallback without offseason object
    const resolvedMetaOnly = resolvePickToDraftedRookie({
      pickLabel: '2027 1R #4 (LAL)',
      recipientTeamId: 'MIA',
      teams,
      offseason: null,
      playerStats,
      careerStats: {},
    });
    expect(resolvedMetaOnly?.playerName).toBe('AJ 디반차');

    // 4-Hop chain:
    // Trade 1 (Origin): LAL <-> BOS (starPlayer + 2027 1R #4 -> BOS; youngGuard -> LAL)
    // Trade 2 (Hop 3 Re-Trade): BOS <-> MIA (starPlayer + 2027 1R #4 -> MIA)
    // Trade 3 (Hop 4 Final Re-Trade): MIA <-> DEN (starPlayer -> DEN)
    // Meanwhile 2027 1R #4 resolves to real drafted rookie AJ 디반차!
    const trades: LeagueTradeRecord[] = [
      {
        id: 'tr-hop4-chain-3',
        date: '2027-07-12',
        season: '2026-27',
        teams: ['MIA', 'DEN'],
        headline: '3차 연쇄 트레이드: MIA ↔ DEN',
        isMultiTeam: false,
        isAiGenerated: false,
        summary: [
          { teamId: 'DEN', receivedPlayers: [starPlayer.name], receivedPicks: [] },
          { teamId: 'MIA', receivedPlayers: [], receivedPicks: ['2029 1R (DEN)'] },
        ],
      },
      {
        id: 'tr-hop4-chain-2',
        date: '2027-02-01',
        season: '2026-27',
        teams: ['BOS', 'MIA'],
        headline: '2차 연쇄 재트레이드: BOS ↔ MIA',
        isMultiTeam: false,
        isAiGenerated: false,
        summary: [
          { teamId: 'MIA', receivedPlayers: [starPlayer.name], receivedPicks: ['2027 1R #4 (LAL)'] },
          { teamId: 'BOS', receivedPlayers: [], receivedPicks: ['2028 1R (MIA)'] },
        ],
      },
      {
        id: 'tr-hop4-chain-1',
        date: '2026-11-20',
        season: '2026-27',
        teams: ['LAL', 'BOS'],
        headline: '1차 원조 블록버스터: LAL ↔ BOS',
        isMultiTeam: false,
        isAiGenerated: false,
        summary: [
          { teamId: 'BOS', receivedPlayers: [starPlayer.name], receivedPicks: ['2027 1R #4 (LAL)'] },
          { teamId: 'LAL', receivedPlayers: [youngGuard.name], receivedPicks: [] },
        ],
      },
    ];

    const lineages = buildTradeTreeLineages({
      leagueTrades: trades,
      teams,
      playerStats,
      careerStats: {},
      offseason: mockOffseason,
      userTeamId: 'LAL',
      season: '2026-27',
    });

    const originTree = lineages.find((l) => l.id === 'tr-hop4-chain-1');
    expect(originTree).toBeDefined();
    expect(originTree?.hopDepth).toBe(4);
    expect(originTree?.reTradeCount).toBeGreaterThanOrEqual(2);
    expect(originTree?.rookieConversionsCount).toBeGreaterThanOrEqual(1);
    expect(originTree?.nodes.some((n) => n.column === 3)).toBe(true);
    expect(
      originTree?.nodes.some(
        (n) => n.kind === 'drafted_rookie' && n.title.includes('AJ 디반차')
      )
    ).toBe(true);
    expect(
      originTree?.nodes.some(
        (n) => n.kind === 're_trade' && n.teamAbbr === den.abbr && n.column === 3
      )
    ).toBe(true);
  });
});
