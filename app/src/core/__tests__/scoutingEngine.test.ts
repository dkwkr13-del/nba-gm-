import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, Team } from '../../types/game';
import { prospectToPlayer, rolloverToNextSeason } from '../schedule-draft/offseasonEngine';
import {
  advanceScoutingByDate,
  assignScoutToProspect,
  cancelScoutAssignment,
  createInitialScoutingState,
  detectProspectRegion,
  getCombineMeasurables,
  getScoutTripDays,
  getYoungPlayerCeilingView,
  inviteProspectToPrivateWorkout,
} from '../schedule-draft/scoutingEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;
const PROSPECTS = leagueData.draft2027;
const CBA = leagueData.cba;

function buildLeagueWithRecords(): Team[] {
  return structuredClone(leagueData.teams).map((t, idx) => ({
    ...t,
    // idx 0 has worst record (lotto #1), idx 29 has best record (pick #30)
    wins: 14 + idx * 2,
    losses: 68 - idx * 2,
    homeWins: 8 + idx,
    homeLosses: 33 - idx,
    awayWins: 6 + idx,
    awayLosses: 35 - idx,
    pointsFor: 8200 + idx * 40,
    pointsAgainst: 9200 - idx * 30,
    streak: 0,
    last10: [],
  }));
}

describe('2027 Draft Scouting, Chicago Combine, Private Workouts & Multi-Year Ceiling Engine', () => {
  it('initializes 3 club scouts and 101 media-only prospect reports with zero raw OVR/POT leaks', () => {
    const state = createInitialScoutingState(PROSPECTS, 2027);

    expect(state.staff).toHaveLength(3);
    expect(state.staff.filter((s) => s.region === 'domestic')).toHaveLength(2);
    expect(state.staff.filter((s) => s.region === 'international')).toHaveLength(1);
    expect(state.combineCompleted).toBe(false);
    expect(state.combineDate).toBe('2027-05-12');
    expect(state.workoutsUsed).toBe(0);
    expect(state.workoutsMax).toBe(6);
    expect(Object.keys(state.reports)).toHaveLength(101);

    // Region classification accuracy on real 2027 prospects
    expect(detectProspectRegion('미정')).toBe('domestic');
    expect(detectProspectRegion('KK 파르티잔 (세르비아, 해외) → Kentucky (Freshman 예정)')).toBe('domestic');
    expect(detectProspectRegion('Nanterre 92 (프랑스, 해외)')).toBe('international');
    expect(detectProspectRegion('FC Barcelona (스페인, 해외)')).toBe('international');
    expect(detectProspectRegion('프랑스 리그 (해외)')).toBe('international');

    // No raw OVR/POT numbers leaked in initial media reports
    for (const p of PROSPECTS) {
      const rep = state.reports[p.id];
      expect(rep.stage).toBe('media');
      expect(rep.grades).toBeUndefined();
      expect(rep.ceilingEstimate).toBeUndefined();
      expect(`${rep.mediaTier} ${rep.mediaBlurb}`).not.toMatch(/\b(OVR|POT)\s*\d+/i);
    }
  });

  it('dispatches scouts with region-based durations (8d vs 13d), validates busy/duplicate state, and auto-completes via calendar', () => {
    let state = createInitialScoutingState(PROSPECTS, 2027);
    const domesticProspect = PROSPECTS.find((p) => p.id === 'd27-4-cameron-williams')!;
    const intlProspect = PROSPECTS.find((p) => p.id === 'd27-5-hugo-yimga-moukouri')!;

    expect(getScoutTripDays('domestic', 'domestic')).toBe(8);
    expect(getScoutTripDays('domestic', 'international')).toBe(13);
    expect(getScoutTripDays('international', 'international')).toBe(8);
    expect(getScoutTripDays('international', 'domestic')).toBe(13);

    // Assign domestic scout to domestic prospect -> 8 days
    const a1 = assignScoutToProspect(state, 'scout-dom-1', domesticProspect, '2026-11-01');
    expect(a1.error).toBeUndefined();
    expect(a1.days).toBe(8);
    state = a1.scouting;
    expect(state.staff[0].completeDate).toBe('2026-11-09');

    // Busy scout rejected
    const busyAttempt = assignScoutToProspect(state, 'scout-dom-1', intlProspect, '2026-11-02');
    expect(busyAttempt.error).toBeDefined();

    // Duplicate prospect assignment rejected
    const dupAttempt = assignScoutToProspect(state, 'scout-dom-2', domesticProspect, '2026-11-02');
    expect(dupAttempt.error).toBeDefined();

    // Cross-region assignment (domestic scout #2 -> French prospect) -> 13 days
    const a2 = assignScoutToProspect(state, 'scout-dom-2', intlProspect, '2026-11-01');
    expect(a2.error).toBeUndefined();
    expect(a2.days).toBe(13);
    state = a2.scouting;

    // Cancel domestic scout #2, then dispatch international scout -> 8 days
    state = cancelScoutAssignment(state, 'scout-dom-2');
    expect(state.staff[1].assignedProspectId).toBeNull();
    const a3 = assignScoutToProspect(state, 'scout-intl-1', intlProspect, '2026-11-01');
    expect(a3.error).toBeUndefined();
    expect(a3.days).toBe(8);
    state = a3.scouting;

    // Before completion date (2026-11-08) -> neither completed
    const mid = advanceScoutingByDate(state, PROSPECTS, '2026-11-08', null);
    expect(mid.completedCount).toBe(0);
    expect(mid.inboxMessages).toHaveLength(0);

    // On completion date (2026-11-09) -> both completed, reports populated, scouts freed
    const done = advanceScoutingByDate(state, PROSPECTS, '2026-11-09', null);
    expect(done.completedCount).toBe(2);
    expect(done.inboxMessages).toHaveLength(2);
    expect(done.scouting!.staff.every((s) => s.assignedProspectId === null)).toBe(true);

    const domRep = done.scouting!.reports[domesticProspect.id];
    expect(domRep.stage).toBe('scouted');
    expect(domRep.grades).toBeDefined();
    expect(['S', 'A', 'B', 'C', 'D']).toContain(domRep.grades!.off);
    expect(domRep.strengths?.length).toBe(3);
    expect(domRep.weaknesses?.length).toBe(2);
    expect(domRep.ceilingEstimate).toBeTruthy();
    expect(domRep.riskNote).toBeTruthy();
  });

  it('unlocks Chicago Draft Combine on 2027-05-12 or Conference Finals and resolves unknown wingspans deterministically', () => {
    const state = createInitialScoutingState(PROSPECTS, 2027);

    // Before combine date & early playoffs -> stays locked
    const before = advanceScoutingByDate(state, PROSPECTS, '2027-04-28', 'r1');
    expect(before.combineJustUnlocked).toBe(false);
    expect(before.scouting!.combineCompleted).toBe(false);

    // Reaching May 12 unlocks combine + sends announcement mail
    const onDate = advanceScoutingByDate(before.scouting, PROSPECTS, '2027-05-12', 'r2');
    expect(onDate.combineJustUnlocked).toBe(true);
    expect(onDate.scouting!.combineCompleted).toBe(true);
    expect(onDate.inboxMessages.some((m) => m.subject.includes('시카고'))).toBe(true);

    // Conference Finals also unlocks even if date is earlier
    const viaPlayoffs = advanceScoutingByDate(state, PROSPECTS, '2027-05-05', 'cf');
    expect(viaPlayoffs.combineJustUnlocked).toBe(true);
    expect(viaPlayoffs.scouting!.combineCompleted).toBe(true);

    // Deterministic measurables resolve '윙스팬 미확인' prospects cleanly
    const unknownWingspanProspect = PROSPECTS.find((p) => p.measurements.includes('윙스팬 미확인'))!;
    const m1 = getCombineMeasurables(unknownWingspanProspect);
    const m2 = getCombineMeasurables(unknownWingspanProspect);
    expect(m1).toEqual(m2);
    expect(m1.barefootHeight).toMatch(/cm \(/);
    expect(m1.wingspan).toMatch(/cm \(.*, \+/);
    expect(m1.maxVertical).toMatch(/cm \(.*"\)/);
    expect(m1.laneAgility).toMatch(/초$/);
    expect(m1.threeQuarterSprint).toMatch(/초$/);
  });

  it('enforces Private Workout window, Top-6 agent refusal for contenders, tactical fit unlock, and 6-workout cap', () => {
    const teams = buildLeagueWithRecords();
    const lottoTeam = teams[1]; // projected pick #2
    const contenderTeam = teams[26]; // projected pick #27
    const topProspect = PROSPECTS[0]; // rank #1 (Tyran Stokes)
    let state = createInitialScoutingState(PROSPECTS, 2027);

    // 1. Blocked before 2027-04-12
    const early = inviteProspectToPrivateWorkout({
      scouting: state,
      prospect: topProspect,
      userTeam: lottoTeam,
      allTeams: teams,
      currentDate: '2027-02-15',
      offseason: null,
    });
    expect(early.status).toBe('error');
    expect(early.scouting.workoutsUsed).toBe(0);

    // 2. Top-6 prospect realistically declines non-lottery contender (projected pick >= 16) without consuming quota
    const declined = inviteProspectToPrivateWorkout({
      scouting: state,
      prospect: topProspect,
      userTeam: contenderTeam,
      allTeams: teams,
      currentDate: '2027-05-15',
      offseason: null,
    });
    expect(declined.status).toBe('declined');
    expect(declined.scouting.workoutsUsed).toBe(0);
    expect(declined.scouting.reports[topProspect.id].workoutStatus).toBe('declined');
    expect(declined.scouting.reports[topProspect.id].workoutDeclineReason).toBeTruthy();

    // 3. Lottery team invites Top-6 prospect while a scout is tracking them -> accepted, frees scout, reveals fit/comp/ethic
    const assigned = assignScoutToProspect(state, 'scout-dom-1', topProspect, '2027-05-10');
    state = assigned.scouting;
    const accepted = inviteProspectToPrivateWorkout({
      scouting: state,
      prospect: topProspect,
      userTeam: lottoTeam,
      allTeams: teams,
      currentDate: '2027-05-15',
      offseason: null,
    });
    expect(accepted.status).toBe('completed');
    expect(accepted.scouting.workoutsUsed).toBe(1);
    expect(accepted.scouting.staff[0].assignedProspectId).toBeNull();
    expect(accepted.inboxMessage).toBeDefined();

    const wRep = accepted.scouting.reports[topProspect.id];
    expect(wRep.stage).toBe('workout');
    expect(wRep.workoutStatus).toBe('completed');
    expect(wRep.tacticalFitPct).toBeGreaterThanOrEqual(62);
    expect(wRep.tacticalFitPct).toBeLessThanOrEqual(98);
    expect(wRep.workEthicGrade).toBeTruthy();
    expect(wRep.nbaComp).toBeTruthy();
    expect(wRep.combineEarly).toBeDefined();

    // 4. Exhaust remaining 5 workouts -> 7th attempt blocked by max cap (6)
    state = accepted.scouting;
    for (let i = 1; i < 6; i++) {
      const r = inviteProspectToPrivateWorkout({
        scouting: state,
        prospect: PROSPECTS[i],
        userTeam: lottoTeam,
        allTeams: teams,
        currentDate: '2027-05-16',
        offseason: null,
      });
      expect(r.status).toBe('completed');
      state = r.scouting;
    }
    expect(state.workoutsUsed).toBe(6);

    const capped = inviteProspectToPrivateWorkout({
      scouting: state,
      prospect: PROSPECTS[10],
      userTeam: lottoTeam,
      allTeams: teams,
      currentDate: '2027-05-17',
      offseason: null,
    });
    expect(capped.status).toBe('error');
    expect(capped.scouting.workoutsUsed).toBe(6);
  });

  it('progresses drafted rookie ceiling estimates organically across seasons 1 -> 2 -> 3+', () => {
    const teams = buildLeagueWithRecords();
    const rookieProspect = PROSPECTS[0];
    const rookie = prospectToPlayer(rookieProspect, teams[0].abbr, 1, 2027, 14_748_000);

    // Year 1 (just drafted)
    expect(rookie.rookieMeta).toBeDefined();
    const y1View = getYoungPlayerCeilingView(rookie, 2027);
    expect(y1View?.stageStep).toBe(1);
    expect(y1View?.confidenceStage).toBe('초기 윤곽 (1년차)');

    // Add rookie to team[0] and roll over to 2028-29 (Year 2)
    teams[0].players.push(rookie);
    const rolledY2 = rolloverToNextSeason(teams, structuredClone(leagueData.freeAgents), CBA, 2028);
    const rY2 = rolledY2.teams[0].players.find((p) => p.id === rookie.id)!;
    const y2View = getYoungPlayerCeilingView(rY2, 2028);
    expect(y2View?.stageStep).toBe(2);
    expect(y2View?.confidenceStage).toBe('성장 곡선 확인 (2년차)');

    // Roll over to 2029-30 (Year 3) -> ceiling crystalizes
    const rolledY3 = rolloverToNextSeason(rolledY2.teams, rolledY2.freeAgents, rolledY2.cba, 2029);
    const rY3 = rolledY3.teams[0].players.find((p) => p.id === rookie.id)!;
    const y3View = getYoungPlayerCeilingView(rY3, 2029);
    expect(y3View?.stageStep).toBe(3);
    expect(y3View?.confidenceStage).toBe('실링 윤곽 확정 (3년차+)');

    // Veterans (age > 22 without rookieMeta) return null
    const veteran = teams[0].players.find((p) => p.age >= 28 && !p.rookieMeta);
    if (veteran) {
      expect(getYoungPlayerCeilingView(veteran, 2026)).toBeNull();
    }
  });
});
