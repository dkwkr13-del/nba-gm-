import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, Team } from '../../types/game';
import {
  EXPANSION_FRANCHISE_PRESETS,
  MIN_LEAGUE_TEAMS,
  buildCustomFranchiseBlueprint,
  chooseAiExpansionPick,
  computeAiProtectionList,
  computeConferenceRealignment,
  createExpansionDraftState,
  executeExpansionDraftPick,
  executeLeagueContraction,
  finalizeLeagueExpansion,
  getAvailableExpansionPool,
} from '../cba/expansionEngine';
import { runDraftLottery } from '../schedule-draft/offseasonEngine';
import { generateSeasonScheduleBundle } from '../schedule-draft/schedule';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function cloneTeams(): Team[] {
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

describe('Phase 10B: Dynamic League Expansion & Contraction Engine', () => {
  it('computes 32-team realignment (SEA + LVA to West -> MIN shifts to East 16E/16W)', () => {
    const teams = cloneTeams();
    const sea = EXPANSION_FRANCHISE_PRESETS.find((p) => p.id === 'SEA')!;
    const lva = EXPANSION_FRANCHISE_PRESETS.find((p) => p.id === 'LVA')!;

    const moves = computeConferenceRealignment(teams, [sea, lva], [], 'MIN');
    expect(moves).toHaveLength(1);
    expect(moves[0].teamId).toBe('MIN');
    expect(moves[0].fromConference).toBe('West');
    expect(moves[0].toConference).toBe('East');
    expect(moves[0].toDivision).toBe('Central');
  });

  it('runs a full 32-team Expansion Draft (8-man protection, 28 picks, max 1 loss/team) and generates 32-team 82-game schedule + 64-pick lottery', () => {
    const teams = cloneTeams();
    const sea = EXPANSION_FRANCHISE_PRESETS.find((p) => p.id === 'SEA')!;
    const lva = EXPANSION_FRANCHISE_PRESETS.find((p) => p.id === 'LVA')!;
    const moves = computeConferenceRealignment(teams, [sea, lva], [], 'MIN');

    // Verify AI 8-man protection respects max 8 standard players
    for (const t of teams) {
      const prot = computeAiProtectionList(t, 8);
      expect(prot.length).toBeLessThanOrEqual(8);
    }

    let draft = createExpansionDraftState({
      existingTeams: teams,
      newFranchises: [sea, lva],
      realignmentMoves: moves,
    });
    expect(draft.maxLossesPerExistingTeam).toBe(1);
    expect(draft.draftOrder).toHaveLength(28);

    // Move to draft stage and simulate all 28 picks
    draft = { ...draft, stage: 'draft' };
    while (draft.stage === 'draft') {
      const onClock = draft.draftOrder[draft.currentPickIdx];
      const pool = getAvailableExpansionPool(teams, draft);
      const pick = chooseAiExpansionPick(onClock, draft, pool, leagueData.cba);
      expect(pick).not.toBeNull();
      draft = executeExpansionDraftPick(teams, draft, pick!.player.id);
    }

    expect(draft.stage).toBe('complete');
    expect(draft.selections).toHaveLength(28);
    // No existing team lost more than 1 player
    for (const count of Object.values(draft.lossesByTeamId)) {
      expect(count).toBeLessThanOrEqual(1);
    }

    const { teams: expandedTeams, createdTeamIds } = finalizeLeagueExpansion({
      existingTeams: teams,
      draftState: draft,
      cba: leagueData.cba,
      season: '2026-27',
      currentDate: '2026-10-05',
    });

    expect(expandedTeams).toHaveLength(32);
    expect(createdTeamIds).toEqual(['SEA', 'LVA']);
    expect(expandedTeams.filter((t) => t.conference === 'East')).toHaveLength(16);
    expect(expandedTeams.filter((t) => t.conference === 'West')).toHaveLength(16);
    expect(expandedTeams.find((t) => t.id === 'MIN')?.conference).toBe('East');
    expect(expandedTeams.find((t) => t.id === 'SEA')?.players).toHaveLength(14);
    expect(expandedTeams.find((t) => t.id === 'LVA')?.players).toHaveLength(14);

    // Verify 32-team dynamic schedule generates exact 82 regular-season games per team (1,312 games)
    const schedBundle = generateSeasonScheduleBundle(expandedTeams, 202632, 2026);
    const regGames = schedBundle.schedule.filter((g) => !g.isPreseason && g.countsForStandings !== false);
    expect(regGames).toHaveLength(32 * 41);
    const counts = new Map<string, { h: number; a: number }>();
    for (const g of regGames) {
      const hc = counts.get(g.homeTeamId) ?? { h: 0, a: 0 };
      hc.h += 1;
      counts.set(g.homeTeamId, hc);
      const ac = counts.get(g.awayTeamId) ?? { h: 0, a: 0 };
      ac.a += 1;
      counts.set(g.awayTeamId, ac);
    }
    for (const t of expandedTeams) {
      const c = counts.get(t.id)!;
      expect(c.h).toBe(41);
      expect(c.a).toBe(41);
    }

    // Verify 32-team draft lottery generates 64 pick slots (32 1R + 32 2R)
    const offseason = runDraftLottery(expandedTeams, 2028, leagueData.draft2027);
    expect(offseason.pickSlots).toHaveLength(64);
    expect(offseason.pickSlots.filter((s) => s.round === 1)).toHaveLength(32);
    expect(offseason.pickSlots.filter((s) => s.round === 2)).toHaveLength(32);
  });

  it('supports custom franchise creation and future expansion beyond 32 teams (34 teams)', () => {
    const teams = cloneTeams();
    const existingIds = new Set(teams.map((t) => t.id));
    const customEast = buildCustomFranchiseBlueprint(
      {
        name: '몬트리올 로열스',
        abbr: 'MTL',
        city: 'Montreal',
        conference: 'East',
        primaryColor: '#1d4ed8',
        secondaryColor: '#fdb927',
      },
      existingIds
    );
    expect(customEast.id).toBe('MTL');
    expect(customEast.conference).toBe('East');

    const van = EXPANSION_FRANCHISE_PRESETS.find((p) => p.id === 'VAN')!;
    const moves = computeConferenceRealignment(teams, [customEast, van], []);
    // Adding 1 East + 1 West keeps 16E / 16W balanced with 0 moves
    expect(moves).toHaveLength(0);
  });

  it('supports league contraction (30 -> 28) via Dispersal Draft and FA Release while enforcing 20-team floor', () => {
    const teams = cloneTeams();
    const fas = structuredClone(leagueData.freeAgents);

    // Contract 2 Western teams (UTA, SAC) -> 15E / 13W -> auto-realigns 1 East team to West (14E / 14W)
    const { teams: contracted, summary } = executeLeagueContraction({
      teams,
      freeAgents: fas,
      removeTeamIds: ['UTA', 'SAC'],
      mode: 'dispersal_draft',
      season: '2026-27',
      currentDate: '2026-10-05',
    });

    expect(contracted).toHaveLength(28);
    expect(summary.removedTeamIds).toEqual(['UTA', 'SAC']);
    expect(summary.movedPlayersCount).toBeGreaterThan(20);
    expect(summary.dispersalPicks.length).toBeGreaterThan(15);
    expect(contracted.filter((t) => t.conference === 'East')).toHaveLength(14);
    expect(contracted.filter((t) => t.conference === 'West')).toHaveLength(14);

    // Verify 28-team schedule generates exact 82 games/team (1,148 games)
    const sched28 = generateSeasonScheduleBundle(contracted, 202628, 2026);
    const reg28 = sched28.schedule.filter((g) => !g.isPreseason && g.countsForStandings !== false);
    expect(reg28).toHaveLength(28 * 41);

    // Verify FA release mode adds dissolved players into FA pool
    const { teams: contractedFa, freeAgents: expandedFas } = executeLeagueContraction({
      teams,
      freeAgents: fas,
      removeTeamIds: ['WAS'],
      mode: 'fa_release',
      season: '2026-27',
      currentDate: '2026-10-05',
    });
    expect(contractedFa).toHaveLength(29);
    expect(expandedFas.length).toBeGreaterThan(fas.length);

    // Verify MIN_LEAGUE_TEAMS (20) floor cannot be breached
    const tooMany = teams.slice(0, teams.length - MIN_LEAGUE_TEAMS + 1).map((t) => t.id);
    const blocked = executeLeagueContraction({
      teams,
      freeAgents: fas,
      removeTeamIds: tooMany,
      mode: 'fa_release',
      season: '2026-27',
      currentDate: '2026-10-05',
    });
    expect(blocked.teams).toHaveLength(30);
    expect(blocked.summary.removedTeamIds).toHaveLength(0);
  });
});
