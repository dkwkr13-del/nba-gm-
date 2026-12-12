import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, Team } from '../../types/game';
import { prospectToPlayer, rolloverToNextSeason } from '../offseasonEngine';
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
} from '../scoutingEngine';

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
    expect(state.workoutsMax).toBe(8);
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

  it('초청부터 회신과 훈련까지 예약을 보존하고 중복 초청과 아홉 번째 초청을 막는다', () => {
    const teams = buildLeagueWithRecords();
    const ctx = { teams, userTeamId: teams[0].id };
    const p = PROSPECTS[34];
    let state = createInitialScoutingState(PROSPECTS, 2027);
    const invite = (prospect = p, currentDate = '2027-05-15') =>
      inviteProspectToPrivateWorkout({
        scouting: state,
        prospect,
        currentDate,
        focus: 'defense',
        offseason: null,
        postseason: false,
      });
    expect(invite(p, '2027-02-15').status).toBe('error');
    state = invite().scouting;
    expect(state.reports[p.id].workoutStatus).toBe('invited');
    expect(invite().status).toBe('error');
    const answer = state.reports[p.id].booking!.replyOn;
    state = advanceScoutingByDate(state, PROSPECTS, answer, 'r2', ctx).scouting!;
    const report = state.reports[p.id];
    expect(report.workoutStatus).toBe('scheduled');
    expect(report.workout).toBeUndefined();
    const result = advanceScoutingByDate(state, PROSPECTS, report.booking!.trainOn!, 'r2', ctx);
    expect(result.inboxMessages.some((m) => m.subject.includes('워크아웃 완료'))).toBe(true);
    state = result.scouting!;
    const done = state.reports[p.id];
    expect(done.workout?.drills[0].label).toContain('수비');
    expect(done.workoutStatus).toBe('completed');
    expect(done.stage).toBe('workout');
    expect(done.workEthicGrade).toBeTruthy();
    expect(done.nbaComp).toBeTruthy();
    expect(done.combineEarly).toBeDefined();
    expect(done.tacticalFitPct).toBeGreaterThanOrEqual(62);
    expect(done.tacticalFitPct).toBeLessThanOrEqual(98);
    for (let i = 0; i < 7; i++) state = invite(PROSPECTS[40 + i], '2027-05-23').scouting;
    expect(state.workoutsUsed).toBe(8);
    expect(invite(PROSPECTS[53], '2027-05-24').status).toBe('error');
  });

  it('지명 범위를 벗어난 구단과 6개 구단 방문이 찬 선수는 거절하고 횟수를 돌려준다', () => {
    const teams = buildLeagueWithRecords();
    const p = PROSPECTS[0],
      other = PROSPECTS[39];
    let s = createInitialScoutingState(PROSPECTS, 2027);
    s.aiWorkouts = { [other.id]: teams.slice(0, 6).map((t) => t.id) };
    for (const prospect of [p, other])
      s = inviteProspectToPrivateWorkout({
        scouting: s,
        prospect,
        currentDate: '2027-05-01',
        focus: 'shooting',
        postseason: true,
        offseason: null,
      }).scouting;
    const next = advanceScoutingByDate(s, PROSPECTS, '2027-05-10', 'r2', {
      teams,
      userTeamId: 'BOS',
      playoffs: null,
    });
    const second = advanceScoutingByDate(s, PROSPECTS, '2027-05-10', 'r2', { teams, userTeamId: 'TOR' });
    expect(next.scouting!.reports[other.id].workoutStatus).toBe('declined');
    expect(second.scouting!.workoutsUsed).toBeLessThanOrEqual(1);
    const late = advanceScoutingByDate(s, PROSPECTS, '2027-05-10', 'r2', { teams, userTeamId: 'NYK' });
    expect(late.scouting!.reports[p.id].workoutStatus).toBe('declined');
    expect(late.scouting!.workoutsUsed).toBe(0);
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
