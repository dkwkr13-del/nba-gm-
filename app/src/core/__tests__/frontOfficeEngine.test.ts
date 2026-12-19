import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { ActivityLog, InboxMessage, LeagueDataFile, Team } from '../../types/game';
import {
  computeTeamStaffSynergy,
  createInitialFrontOfficeState,
  ensureTeamStaff,
  evaluateFrontOfficeProgress,
  hireAssistantStaffFromMarket,
  hireHeadCoachFromMarket,
  resolveOwnerArchetype,
} from '../cba/frontOfficeEngine';
import { applyPostGameFatigueAndMedical } from '../match/medicalEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function cloneTeams(): Team[] {
  return structuredClone(leagueData.teams).map((t) => ensureTeamStaff(t));
}

describe('Phase 8A: Owner Goals, GM Trust/Hot Seat & Coaching/Medical Staff Market', () => {
  it('assigns authentic owner archetypes and tailored 4-goal mandates across Win-Now, Sustainable, Tax-Saver & Rebuilder teams', () => {
    const teams = cloneTeams();
    const bos = teams.find((t) => t.id === 'BOS')!;
    const okc = teams.find((t) => t.id === 'OKC')!;
    const phx = teams.find((t) => t.id === 'PHX')!;
    const bkn = teams.find((t) => t.id === 'BKN')!;

    expect(resolveOwnerArchetype(bos)).toBe('win_now');
    expect(resolveOwnerArchetype(okc)).toBe('sustainable_contender');
    expect(resolveOwnerArchetype(phx)).toBe('tax_saver');
    expect(resolveOwnerArchetype(bkn)).toBe('rebuilder');

    for (const team of [bos, okc, phx, bkn]) {
      const fo = createInitialFrontOfficeState(team, teams, leagueData.cba, '2026-10-01');
      expect(fo.goals).toHaveLength(4);
      expect(fo.coachMarket.length).toBeGreaterThanOrEqual(5);
      expect(fo.staffMarket.length).toBe(12);
      expect(fo.gmTrust).toBe(74);
      // Active league coaches should never be duplicated inside FA coach market
      const activeCoachNames = new Set(teams.map((t) => t.coach.name.toLowerCase()));
      for (const c of fo.coachMarket) {
        expect(activeCoachNames.has(c.name.toLowerCase())).toBe(false);
      }
    }
  });

  it('dynamically updates Goal statuses, GM Trust, Coach Hot Seat, and fires critical Owner Warning Inbox mail on slump', () => {
    const teams = cloneTeams();
    const bos = teams.find((t) => t.id === 'BOS')!;
    let fo = createInitialFrontOfficeState(bos, teams, leagueData.cba, '2026-10-01');

    // Simulate a severe Win-Now slump (8-22, -6 streak)
    bos.wins = 8;
    bos.losses = 22;
    bos.streak = -6;
    const inbox: InboxMessage[] = [];
    const logs: ActivityLog[] = [];

    // Repeated evaluations converge GM Trust downward into warning zone and spike coach hotSeat
    for (let i = 0; i < 4; i++) {
      fo = evaluateFrontOfficeProgress({
        frontOffice: fo,
        team: bos,
        allTeams: teams,
        cba: leagueData.cba,
        nbaCup: null,
        playoffs: null,
        currentDate: `2026-12-2${i}`,
        newInbox: inbox,
        newLogs: logs,
      });
    }

    expect(fo.gmTrust).toBeLessThanOrEqual(35);
    expect(bos.coach.hotSeat).toBeGreaterThan(55);
    expect(inbox.some((m) => m.id.startsWith('msg-owner-warn-'))).toBe(true);
    expect(fo.goals.find((g) => g.id === 'goal-winnow-wins')?.status).toBe('at_risk');

    // Now simulate a dramatic turnaround (52-18 + NBA Cup Champ) evaluated across two sim ticks
    bos.wins = 52;
    bos.losses = 18;
    bos.streak = 7;
    for (let i = 0; i < 2; i++) {
      fo = evaluateFrontOfficeProgress({
        frontOffice: fo,
        team: bos,
        allTeams: teams,
        cba: leagueData.cba,
        nbaCup: {
          season: '2026-27',
          stage: 'complete',
          groups: {},
          knockout: [],
          championId: 'BOS',
          runnerUpId: 'OKC',
          cupMvp: null,
        },
        playoffs: null,
        currentDate: `2027-03-2${i}`,
      });
    }

    expect(fo.goals.find((g) => g.id === 'goal-winnow-wins')?.status).toBe('achieved');
    expect(fo.goals.find((g) => g.id === 'goal-winnow-cup')?.status).toBe('achieved');
    expect(fo.gmTrust).toBeGreaterThan(65);
  });

  it('hires FA Head Coaches & S-tier Medical/Coaching Staff within budget and applies real Medical Director fatigue reduction', () => {
    const teams = cloneTeams();
    const lal = teams.find((t) => t.id === 'LAL')!;
    const fo = createInitialFrontOfficeState(lal, teams, leagueData.cba, '2026-11-15');
    const prevCoachName = lal.coach.name;

    // 1. Fire current HC and hire Michael Malone (or top FA coach)
    const targetCoach = fo.coachMarket[0];
    const hireHc = hireHeadCoachFromMarket({
      frontOffice: fo,
      team: lal,
      candidateId: targetCoach.id,
      currentDate: '2026-11-15',
    });
    expect(hireHc.ok).toBe(true);
    expect(hireHc.team.coach.name).toBe(targetCoach.name);
    expect(hireHc.team.coach.hotSeat).toBe(14);
    expect(hireHc.frontOffice.firedCoaches[0].name).toBe(prevCoachName);
    expect(hireHc.inboxMessage).toBeDefined();

    // 2. Hire S-tier Medical Director (Dr. Aaron Nelson, medBonus 22%)
    const medDir = hireHc.frontOffice.staffMarket.find((s) => s.role === 'medical_director')!;
    const synBefore = computeTeamStaffSynergy(hireHc.team);
    const hireMed = hireAssistantStaffFromMarket({
      frontOffice: { ...hireHc.frontOffice, staffBudget: 40_000_000 },
      team: hireHc.team,
      candidateId: medDir.id,
      currentDate: '2026-11-16',
    });
    expect(hireMed.ok).toBe(true);
    const synAfter = computeTeamStaffSynergy(hireMed.team);
    expect(synAfter.medBonus).toBeGreaterThan(synBefore.medBonus);

    // 3. Enforce strict budget rejection when over staffBudget
    const budgetBlocked = hireAssistantStaffFromMarket({
      frontOffice: { ...hireMed.frontOffice, staffBudget: 1_000_000 },
      team: hireMed.team,
      candidateId: hireMed.frontOffice.staffMarket[0].id,
      currentDate: '2026-11-16',
    });
    expect(budgetBlocked.ok).toBe(false);

    // 4. Verify Medical Director medBonus genuinely lowers post-game fatigue gain inside medicalEngine
    const teamNoMed = structuredClone(hireMed.team);
    teamNoMed.staff = undefined;
    const teamWithMed = structuredClone(hireMed.team);

    const p1 = teamNoMed.players[0];
    const p2 = teamWithMed.players[0];
    p1.fatigue = 20;
    p2.fatigue = 20;
    p1.injury = null;
    p2.injury = null;

    const sampleBox = [
      {
        playerId: p1.id,
        name: p1.name,
        pos: p1.pos,
        min: 38,
        pts: 24,
        reb: 6,
        ast: 6,
        stl: 1,
        blk: 0,
        fgm: 9,
        fga: 18,
        tpm: 3,
        tpa: 7,
        ftm: 3,
        fta: 4,
      },
    ];
    applyPostGameFatigueAndMedical({
      team: teamNoMed,
      boxScore: sampleBox,
      gameDate: '2026-11-18',
      lastTeamGameDate: '2026-11-17',
      isUserTeam: true,
      newLogs: [],
      newInbox: [],
      rng: () => 0.99,
    });
    applyPostGameFatigueAndMedical({
      team: teamWithMed,
      boxScore: sampleBox,
      gameDate: '2026-11-18',
      lastTeamGameDate: '2026-11-17',
      isUserTeam: true,
      newLogs: [],
      newInbox: [],
      rng: () => 0.99,
    });
    expect(p2.fatigue!).toBeLessThan(p1.fatigue!);
  });
});
