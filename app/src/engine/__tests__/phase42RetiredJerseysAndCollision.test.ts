import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, Player } from '../../types/game';
import {
  assignJerseyNumberForTeam,
  ensureLeagueJerseyNumbers,
  getTeamRetiredNumbers,
  isJerseyNumberAvailable,
  LEAGUE_WIDE_RETIRED_NUMBERS,
  resolveJerseyCollisionsAfterRetirement,
} from '../cba/jerseyNumberEngine';
import {
  createInitialLeagueRecordsState,
  migrateLeagueRecordsSeededJerseys,
  retireFranchiseJersey,
  SEEDED_RETIRED_JERSEYS,
} from '../analytics/recordsEngine';
import { useGameStore } from '../../store/gameStore';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

describe('Phase 42-C: 30-Team Retired Jerseys Expansion (100+) & Automatic Jersey Collision Avoidance', () => {
  it('seeds 120+ authentic retired jerseys covering every single one of the 30 NBA franchises plus SEA with no duplicate (teamId, number) pairs', () => {
    const state = createInitialLeagueRecordsState();
    expect(SEEDED_RETIRED_JERSEYS.length).toBeGreaterThanOrEqual(120);
    expect(state.retiredJerseys.length).toBe(SEEDED_RETIRED_JERSEYS.length);

    // Verify all 30 NBA teams in league data have >= 2 authentic retired jerseys
    for (const team of leagueData.teams) {
      const teamRetired = state.retiredJerseys.filter((j) => j.teamId === team.id);
      expect(teamRetired.length).toBeGreaterThanOrEqual(2);
    }

    // Verify zero duplicate (teamId, jerseyNumber) pairs
    const keys = new Set<string>();
    for (const j of state.retiredJerseys) {
      const k = `${j.teamId}:${j.jerseyNumber}`;
      expect(keys.has(k)).toBe(false);
      keys.add(k);
      expect(j.jerseyNumber).toBeGreaterThanOrEqual(0);
      expect(j.jerseyNumber).toBeLessThanOrEqual(99);
    }

    // Verify legacy save migration merges missing 30-team seeds without overwriting user entries
    const legacyState = {
      records: state.records,
      retiredJerseys: [
        {
          id: 'custom-lal-99',
          teamId: 'LAL',
          teamAbbr: 'LAL',
          jerseyNumber: 99,
          playerName: 'Custom Legend',
          retiredSeason: '2030-31',
          honorsLabel: '우승',
          dedicationNote: '유저 헌액 테스트',
          isUserInducted: true,
        },
      ],
    };
    const migrated = migrateLeagueRecordsSeededJerseys(legacyState);
    expect(migrated.retiredJerseys.some((j) => j.id === 'custom-lal-99')).toBe(true);
    expect(migrated.retiredJerseys.length).toBe(SEEDED_RETIRED_JERSEYS.length + 1);
  });

  it('hydrates all 30 NBA teams with zero team-retired, league-#6, or teammate jersey collisions', () => {
    const records = createInitialLeagueRecordsState();
    const hydratedTeams = ensureLeagueJerseyNumbers(structuredClone(leagueData.teams), records);

    for (const team of hydratedTeams) {
      const locked = getTeamRetiredNumbers(team.id, records);
      expect(locked.has(6)).toBe(true);
      expect(LEAGUE_WIDE_RETIRED_NUMBERS.has(6)).toBe(true);

      const seenOnTeam = new Set<number>();
      for (const p of team.players) {
        expect(typeof p.jerseyNumber).toBe('number');
        const num = p.jerseyNumber as number;
        expect(num).toBeGreaterThanOrEqual(0);
        expect(num).toBeLessThanOrEqual(99);
        expect(locked.has(num)).toBe(false);
        expect(seenOnTeam.has(num)).toBe(false);
        seenOnTeam.add(num);
      }
    }
  });

  it('automatically reassigns incoming FA/draft/traded players colliding with retired jerseys, league #6, or teammates, and resolves post-retirement collisions in store', async () => {
    const records = createInitialLeagueRecordsState();
    const hydratedTeams = ensureLeagueJerseyNumbers(structuredClone(leagueData.teams), records);
    const lal = hydratedTeams.find((t) => t.id === 'LAL')!;

    // 1) Incoming player prefers #24 (Kobe Bryant retired on LAL) -> must auto-reassign!
    const incomingKobeConflict: Player = {
      ...lal.players[0],
      id: 'incoming-test-24',
      name: 'New Wing Prospect',
      jerseyNumber: 24,
    };
    const res24 = assignJerseyNumberForTeam({
      player: incomingKobeConflict,
      teamId: 'LAL',
      existingRoster: lal.players,
      leagueRecords: records,
      preferredNumber: 24,
    });
    expect(res24.reassigned).toBe(true);
    expect(res24.jerseyNumber).not.toBe(24);
    expect(getTeamRetiredNumbers('LAL', records).has(res24.jerseyNumber)).toBe(false);
    expect(lal.players.some((p) => p.jerseyNumber === res24.jerseyNumber)).toBe(false);

    // 2) Incoming player prefers #6 (Bill Russell NBA league-wide retired) -> must auto-reassign!
    const chk6 = isJerseyNumberAvailable({
      teamId: 'DEN',
      jerseyNumber: 6,
      roster: [],
      leagueRecords: records,
    });
    expect(chk6.available).toBe(false);
    expect(chk6.conflictType).toBe('retired_league');

    const res6 = assignJerseyNumberForTeam({
      player: { ...incomingKobeConflict, id: 'incoming-test-6', jerseyNumber: 6 },
      teamId: 'DEN',
      existingRoster: [],
      leagueRecords: records,
      preferredNumber: 6,
    });
    expect(res6.reassigned).toBe(true);
    expect(res6.jerseyNumber).not.toBe(6);

    // 3) When a team retires a currently worn number (#15 Austin Reaves on LAL), active player wearing it (if not honoree) is auto-reassigned
    const wearer = lal.players.find((p) => typeof p.jerseyNumber === 'number')!;
    const retiredTargetNum = wearer.jerseyNumber as number;
    const retiredRes = retireFranchiseJersey({
      state: records,
      teamId: 'LAL',
      teamAbbr: 'LAL',
      jerseyNumber: retiredTargetNum,
      playerName: 'Historical Honoree',
      season: '2026-27',
      honorsLabel: '레전드',
      dedicationNote: '테스트 헌액',
    });
    expect(retiredRes.added).not.toBeNull();
    const afterRetire = resolveJerseyCollisionsAfterRetirement({
      team: lal,
      retiredNumber: retiredTargetNum,
      leagueRecords: retiredRes.state,
    });
    expect(afterRetire.reassignments.length).toBe(1);
    const updatedWearer = afterRetire.team.players.find((p) => p.id === wearer.id)!;
    expect(updatedWearer.jerseyNumber).not.toBe(retiredTargetNum);
    expect(getTeamRetiredNumbers('LAL', retiredRes.state).has(updatedWearer.jerseyNumber!)).toBe(false);

    // 4) Store integration: selectTeam + ensure roster slot + signFreeAgent assigns collision-free number
    await useGameStore.getState().selectTeam('LAL');
    const stInit = useGameStore.getState();
    const lalInit = stInit.teams.find((t) => t.id === 'LAL')!;
    const stdInit = lalInit.players.filter((p) => !p.isTwoWay);
    if (stdInit.length >= 15) {
      const lowest = [...stdInit].sort((a, b) => a.ovr - b.ovr)[0];
      await useGameStore.getState().waivePlayer(lowest.id);
    }
    const stBefore = useGameStore.getState();
    const fa = stBefore.freeAgents[0];
    expect(fa).toBeDefined();
    await useGameStore.getState().signFreeAgent(fa.id, stBefore.cba.vetMinCapHit, '1yr/Min', false);
    const stAfter = useGameStore.getState();
    const lalAfter = stAfter.teams.find((t) => t.id === 'LAL')!;
    const signed = lalAfter.players.find((p) => p.name === fa.name);
    expect(signed).toBeDefined();
    expect(typeof signed!.jerseyNumber).toBe('number');
    expect(getTeamRetiredNumbers('LAL', stAfter.leagueRecords).has(signed!.jerseyNumber!)).toBe(false);
    // Ensure uniqueness across entire LAL roster after FA signing
    const lalNums = lalAfter.players.map((p) => p.jerseyNumber);
    expect(new Set(lalNums).size).toBe(lalNums.length);
  });
});
