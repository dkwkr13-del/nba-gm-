import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, Team } from '../../types/game';
import {
  autoSubstituteLineup,
  callLiveTimeout,
  computeLiveScoringRun,
  computeLiveZoneEfficiency,
  computeWinProbabilityHome,
  createLiveMatchSession,
  liveMatchToGameResult,
  simLiveToEnd,
  simLiveToQuarterEnd,
  stepLivePossession,
  substituteLivePlayer,
  updateLiveUserCoaching,
} from '../match/liveMatchEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function cloneTeam(abbr: string): Team {
  const found = leagueData.teams.find((t) => t.abbr === abbr);
  if (!found) throw new Error(`Team ${abbr} not found`);
  return structuredClone(found);
}

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('Phase 7A: Live Play-by-Play Engine, Shot Chart, Win Probability & Timeout Coaching', () => {
  it('simulates full realistic NBA games with exact box-score sum === team score & quarter sum === final score', () => {
    const home = cloneTeam('BOS');
    const away = cloneTeam('LAL');

    let totalPts = 0;
    const sampleCount = 8;

    for (let i = 0; i < sampleCount; i++) {
      const rng = makeSeededRng(7000 + i * 137);
      const init = createLiveMatchSession({
        mode: 'schedule',
        gameId: `live-test-${i}`,
        date: '2026-12-25',
        isPreseason: false,
        isPlayoff: false,
        eventType: 'christmas',
        eventLabel: '크리스마스 데이 빅매치',
        countsForStandings: true,
        homeTeam: home,
        awayTeam: away,
        userTeamId: home.id,
      });

      const finished = simLiveToEnd(init, rng);
      expect(finished.status).toBe('finished');
      expect(finished.homeScore).not.toBe(finished.awayScore);
      expect(finished.shots.length).toBeGreaterThan(100);
      expect(finished.plays.length).toBeGreaterThan(120);
      expect(finished.winProbTimeline.length).toBeGreaterThan(100);

      // Quarter sums match final scores exactly
      expect(finished.homeQuarters.reduce((a, b) => a + b, 0)).toBe(finished.homeScore);
      expect(finished.awayQuarters.reduce((a, b) => a + b, 0)).toBe(finished.awayScore);

      // Converted GameResult box-score point totals match final scores exactly
      const res = liveMatchToGameResult(finished);
      expect(res.homeBox.reduce((a, b) => a + b.pts, 0)).toBe(finished.homeScore);
      expect(res.awayBox.reduce((a, b) => a + b.pts, 0)).toBe(finished.awayScore);
      expect(res.eventType).toBe('christmas');

      // Every shot coordinate stays cleanly inside half-court bounds [0, 100]
      for (const shot of finished.shots) {
        expect(shot.x).toBeGreaterThanOrEqual(0);
        expect(shot.x).toBeLessThanOrEqual(100);
        expect(shot.y).toBeGreaterThanOrEqual(0);
        expect(shot.y).toBeLessThanOrEqual(100);
      }

      totalPts += finished.homeScore + finished.awayScore;
    }

    const avgTeamPts = totalPts / (sampleCount * 2);
    expect(avgTeamPts).toBeGreaterThanOrEqual(92);
    expect(avgTeamPts).toBeLessThanOrEqual(134);
  });

  it('handles Timeout stamina/momentum buff, manual substitution, 6-foul guard, and auto lineup switches', () => {
    const home = cloneTeam('BOS');
    const away = cloneTeam('NYK');
    let state = createLiveMatchSession({
      mode: 'schedule',
      gameId: 'live-timeout-test',
      date: '2026-11-10',
      isPreseason: false,
      isPlayoff: false,
      countsForStandings: true,
      homeTeam: home,
      awayTeam: away,
      userTeamId: home.id,
    });

    // Advance Q1 partway so stamina drains
    const rng = makeSeededRng(42);
    for (let i = 0; i < 15; i++) {
      state = stepLivePossession(state, rng);
    }

    const staminaBefore = state.homePlayers.find((p) => p.onCourt)!.stamina;
    const toRes = callLiveTimeout(state, home.id);
    expect(toRes.state.status).toBe('timeout');
    expect(toRes.state.homeTimeoutsLeft).toBe(6);
    expect(toRes.state.userCoaching.momentumBoost).toBe(4);
    const staminaAfter = toRes.state.homePlayers.find((p) => p.onCourt)!.stamina;
    expect(staminaAfter).toBeGreaterThanOrEqual(staminaBefore);

    // Manual substitution works cleanly
    const outP = toRes.state.homePlayers.find((p) => p.onCourt)!;
    const inP = toRes.state.homePlayers.find((p) => !p.onCourt)!;
    const subOk = substituteLivePlayer(toRes.state, home.id, outP.playerId, inP.playerId);
    expect(subOk.ok).toBe(true);
    expect(subOk.state.homePlayers.find((p) => p.playerId === outP.playerId)!.onCourt).toBe(false);
    expect(subOk.state.homePlayers.find((p) => p.playerId === inP.playerId)!.onCourt).toBe(true);

    // Fouled-out player (6 fouls) cannot be subbed back in
    const fouledOutState = structuredClone(subOk.state);
    fouledOutState.homePlayers.find((p) => p.playerId === outP.playerId)!.fouls = 6;
    const blockedSub = substituteLivePlayer(fouledOutState, home.id, inP.playerId, outP.playerId);
    expect(blockedSub.ok).toBe(false);

    // Auto lineup swap keeps exactly 5 on court
    const rested = autoSubstituteLineup(subOk.state, home.id, 'rested');
    expect(rested.homePlayers.filter((p) => p.onCourt)).toHaveLength(5);
  });

  it('executes Intentional Foul coaching strategy and triggers Overtime when tied at end of Q4', () => {
    const home = cloneTeam('GSW');
    const away = cloneTeam('DEN');
    let state = createLiveMatchSession({
      mode: 'playoff',
      gameId: 'po-ot-test',
      playoffSeriesId: 'cf-west',
      roundLabel: '서부 컨퍼런스 파이널 G7',
      date: '2027-05-24',
      isPreseason: false,
      isPlayoff: true,
      countsForStandings: false,
      homeTeam: home,
      awayTeam: away,
      userTeamId: home.id,
    });

    // Set opponent possession with intentional foul strategy active
    state.possessionTeamId = away.id;
    state = updateLiveUserCoaching(state, {
      foulStrategy: 'intentional_foul',
      tactics: { offense: 'pace_space', defense: 'press', pace: 'fast' },
    });
    const afterFoul = stepLivePossession(state, makeSeededRng(101));
    expect(afterFoul.homeTeamFouls).toBe(1);
    expect(afterFoul.plays[0].type).toBe('ft');
    expect(afterFoul.plays[0].text).toContain('고의 파울');

    // Force a tie with 1 second left in Q4 -> step should transition into OT1 (quarter 5, 300s)
    const tieState = structuredClone(state);
    tieState.userCoaching.foulStrategy = 'normal';
    tieState.quarter = 4;
    tieState.clockSec = 1;
    tieState.homeScore = 104;
    tieState.awayScore = 104;
    tieState.homeQuarters = [26, 26, 26, 26];
    tieState.awayQuarters = [26, 26, 26, 26];
    // rng returning 0.99 guarantees miss (no turnover, no foul, missed shot) so tie holds into OT
    const intoOt = stepLivePossession(tieState, () => 0.99);
    expect(intoOt.overtime).toBe(true);
    expect(intoOt.quarter).toBe(5);
    expect(intoOt.clockSec).toBe(300);
    expect(intoOt.status).toBe('quarter_break');

    // Verify Win Probability responds strongly to late-game lead
    const q1LeadProb = computeWinProbabilityHome({ ...tieState, quarter: 1, clockSec: 600, homeScore: 16, awayScore: 10, status: 'playing' });
    const q4LeadProb = computeWinProbabilityHome({ ...tieState, quarter: 4, clockSec: 30, homeScore: 110, awayScore: 104, status: 'playing' });
    expect(q4LeadProb).toBeGreaterThan(q1LeadProb + 15);
    expect(q4LeadProb).toBeGreaterThanOrEqual(85);

    // simLiveToQuarterEnd completes a single quarter cleanly
    const q1End = simLiveToQuarterEnd(
      createLiveMatchSession({
        mode: 'schedule',
        gameId: 'q1-end-test',
        date: '2026-10-20',
        isPreseason: false,
        isPlayoff: false,
        countsForStandings: true,
        homeTeam: home,
        awayTeam: away,
        userTeamId: home.id,
      }),
      makeSeededRng(77)
    );
    expect(q1End.quarter).toBe(2);
    expect(q1End.status).toBe('quarter_break');
  });

  it('distributes realistic user minutes across 8-10 players when Coach Auto-Rotation is ON and switches to manual on 1-for-1 sub', () => {
    const home = cloneTeam('LAL');
    const away = cloneTeam('BOS');
    const init = createLiveMatchSession({
      mode: 'schedule',
      gameId: 'autorotate-test',
      date: '2026-11-05',
      isPreseason: false,
      isPlayoff: false,
      countsForStandings: true,
      homeTeam: home,
      awayTeam: away,
      userTeamId: home.id,
    });

    expect(init.userCoaching.autoRotate).toBe(true);
    const finishedAuto = simLiveToEnd(init, makeSeededRng(2027));
    const autoRes = liveMatchToGameResult(finishedAuto);
    // Bench participated naturally (at least 8 players logged minutes) and no starter played 48 full mins
    expect(autoRes.homeBox.length).toBeGreaterThanOrEqual(8);
    expect(Math.max(...autoRes.homeBox.map((b) => b.min))).toBeLessThan(46);

    // Manual 1-for-1 substitution cleanly flips autoRotate -> false so user controls subs directly
    const outP = init.homePlayers.find((p) => p.onCourt)!;
    const inP = init.homePlayers.find((p) => !p.onCourt)!;
    const manualSub = substituteLivePlayer(init, home.id, outP.playerId, inP.playerId);
    expect(manualSub.ok).toBe(true);
    expect(manualSub.state.userCoaching.autoRotate).toBe(false);
  });

  it('tracks possessionStats, lastAction, zone efficiency, and live tactical adjustment / double-team directives (Phase 15)', () => {
    const home = cloneTeam('LAL');
    const away = cloneTeam('DEN');
    const init = createLiveMatchSession({
      mode: 'playoff',
      gameId: 'po-tactics-g1',
      playoffSeriesId: 'w-r1-1',
      roundLabel: '서부 1R G1',
      date: '2027-04-20',
      isPreseason: false,
      isPlayoff: true,
      countsForStandings: false,
      homeTeam: home,
      awayTeam: away,
      userTeamId: home.id,
      initialAdjustment: 'double_star',
    });

    expect(init.userCoaching.liveAdjustment).toBe('double_star');
    expect(init.userCoaching.aiAdjustment).toBeDefined();

    // Activate double-team on opponent top star and assign dedicated defender
    const oppStar = [...init.awayPlayers].sort((a, b) => b.ovr - a.ovr)[0];
    const bestDef = [...init.homePlayers].sort((a, b) => b.ratings.def - a.ratings.def)[0];
    let state = updateLiveUserCoaching(init, {
      doubleTeamTargetId: oppStar.playerId,
      matchupDefenderId: bestDef.playerId,
      liveAdjustment: 'run_off_3pt',
    });

    expect(state.userCoaching.doubleTeamTargetId).toBe(oppStar.playerId);
    expect(state.userCoaching.matchupDefenderId).toBe(bestDef.playerId);
    expect(state.userCoaching.liveAdjustment).toBe('run_off_3pt');
    expect(state.plays.some((p) => p.text.includes('더블팀(2x TRAP)'))).toBe(true);
    expect(state.plays.some((p) => p.text.includes('실시간 작전 변경'))).toBe(true);

    // Simulate 1st quarter and verify possessionStats, lastAction, and zone efficiency
    state = simLiveToQuarterEnd(state, makeSeededRng(2028));
    expect(state.possessionStats).toBeDefined();
    expect((state.possessionStats?.homePoss ?? 0) + (state.possessionStats?.awayPoss ?? 0)).toBeGreaterThanOrEqual(30);
    expect(state.lastAction).not.toBeNull();
    expect(state.shots.length).toBeGreaterThan(15);
    expect(state.shots.every((s) => s.zone !== undefined)).toBe(true);

    const zones = computeLiveZoneEfficiency(state.shots, home.id);
    expect(zones).toHaveLength(4);
    const totalZoneFga = zones.reduce((s, z) => s + z.fga, 0);
    expect(totalZoneFga).toBe(state.shots.filter((s) => s.teamId === home.id).length);

    // Verify scoring run detection on a synthetic 10-2 run
    const run = computeLiveScoringRun(
      [
        { id: 'p4', seq: 4, quarter: 1, clock: '08:00', teamId: 'LAL', text: '3pt', type: 'score_3', homeScore: 20, awayScore: 12, winProbHome: 65 },
        { id: 'p3', seq: 3, quarter: 1, clock: '08:40', teamId: 'LAL', text: '2pt', type: 'score_2', homeScore: 17, awayScore: 12, winProbHome: 60 },
        { id: 'p2', seq: 2, quarter: 1, clock: '09:10', teamId: 'DEN', text: '2pt', type: 'score_2', homeScore: 15, awayScore: 12, winProbHome: 56 },
        { id: 'p1', seq: 1, quarter: 1, clock: '10:00', teamId: 'LAL', text: 'start', type: 'score_2', homeScore: 10, awayScore: 10, winProbHome: 50 },
      ],
      'LAL',
      'DEN'
    );
    expect(run).toEqual({ teamId: 'LAL', ptsFor: 10, ptsAgainst: 2 });
  });
});
