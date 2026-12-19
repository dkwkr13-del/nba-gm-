import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { GameResult, LeagueDataFile, Team } from '../../types/game';
import {
  advanceLockerRoomProgress,
  applyNarrativeChoiceToLockerRoom,
  applyPlayerMeetingChoice,
  applyPressConferenceChoice,
  buildPlayerMeetingTopic,
  canHoldPlayerMeeting,
  computeChemistryMatchModifier,
  createInitialLockerRoomState,
  ensureTeamLockerProfile,
  generatePressConference,
  maybeTriggerNarrativeEvent,
} from '../ai/narrativeEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function makeSampleTeam(abbr = 'BOS'): Team {
  const raw = structuredClone(leagueData.teams.find((t) => t.abbr === abbr) ?? leagueData.teams[0]);
  return ensureTeamLockerProfile({
    ...raw,
    wins: 18,
    losses: 10,
    homeWins: 10,
    homeLosses: 4,
    awayWins: 8,
    awayLosses: 6,
    pointsFor: 3120,
    pointsAgainst: 2980,
    streak: 2,
    last10: ['W', 'W', 'L', 'W', 'W', 'W', 'L', 'W', 'L', 'W'],
  });
}

describe('Phase 8C: Deep Narrative, Locker-Room Chemistry, Player Meetings & Press Conferences', () => {
  it('initializes locker-room profile, morale, GM reputation, Media Day press conference, and opening social feed', () => {
    const team = makeSampleTeam('BOS');
    const lr = createInitialLockerRoomState(team, '2026-27', '2026-10-01');

    expect(team.chemistry).toBeGreaterThanOrEqual(45);
    expect(team.chemistry).toBeLessThanOrEqual(99);
    for (const p of team.players) {
      expect(p.morale).toBeGreaterThanOrEqual(35);
      expect(p.morale).toBeLessThanOrEqual(99);
      expect(p.roleExpectation).toBeDefined();
      expect(p.roleSatisfaction).toBeDefined();
    }

    expect(lr.teamChemistry).toBe(team.chemistry);
    expect(lr.activePressConference).not.toBeNull();
    expect(lr.activePressConference?.choices).toHaveLength(3);
    expect(lr.mediaFeed.length).toBeGreaterThanOrEqual(3);
    expect(['S', 'A+', 'A', 'B+', 'B', 'C']).toContain(lr.gmReputation.grade);
  });

  it('computes real match-engine offensive and defensive chemistry modifiers across tiers (§49)', () => {
    const highChemTeam = { ...makeSampleTeam('BOS'), chemistry: 90 };
    const lowChemTeam = { ...makeSampleTeam('BOS'), chemistry: 36 };
    const midChemTeam = { ...makeSampleTeam('BOS'), chemistry: 62 };

    const hi = computeChemistryMatchModifier(highChemTeam);
    const mid = computeChemistryMatchModifier(midChemTeam);
    const lo = computeChemistryMatchModifier(lowChemTeam);

    expect(hi.offDelta).toBeGreaterThan(1.0);
    expect(hi.defDelta).toBeGreaterThan(1.0);
    expect(mid.offDelta).toBe(0);
    expect(lo.offDelta).toBeLessThan(-1.0);
    expect(lo.defDelta).toBeLessThan(-1.0);
  });

  it('runs contextual 1:1 Player Meetings (§42), updates morale/chemistry/history, and enforces 14-day cooldown', () => {
    const team = makeSampleTeam('BOS');
    const lr = createInitialLockerRoomState(team, '2026-27', '2026-11-10');
    const star = [...team.players].filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr)[0];

    // Trade-block confrontation context
    const tbTopic = buildPlayerMeetingTopic(team, star.id, '2026-11-10', [star.id]);
    expect(tbTopic).not.toBeNull();
    expect(tbTopic?.title).toContain('트레이드 루머');
    expect(tbTopic?.choices).toHaveLength(3);

    const prevMorale = star.morale ?? 74;
    const prevChem = lr.teamChemistry;
    const res = applyPlayerMeetingChoice({
      team,
      lockerRoom: lr,
      topic: tbTopic!,
      choice: tbTopic!.choices[0], // supportive reassure (+10 morale, +4 chem)
      currentDate: '2026-11-10',
    });

    const updatedStar = res.team.players.find((p) => p.id === star.id)!;
    expect(updatedStar.morale).toBe(Math.min(99, prevMorale + 10));
    expect(res.lockerRoom.teamChemistry).toBe(Math.min(99, prevChem + 4));
    expect(res.lockerRoom.meetingsCompleted).toBe(1);
    expect(res.lockerRoom.resolvedHistory[0]?.type).toBe('meeting');

    // 14-day cooldown check
    expect(canHoldPlayerMeeting(updatedStar, '2026-11-15').allowed).toBe(false);
    expect(canHoldPlayerMeeting(updatedStar, '2026-11-24').allowed).toBe(true);
  });

  it('resolves official GM Press Conferences (§81), generates reaction post, and sets 7-day cooldown', () => {
    const team = makeSampleTeam('LAL');
    const lr = createInitialLockerRoomState(team, '2026-27', '2026-10-01');
    const topic = lr.activePressConference!;
    const prevFeedCount = lr.mediaFeed.length;

    const res = applyPressConferenceChoice({
      team,
      lockerRoom: lr,
      topic,
      choice: topic.choices[0],
      currentDate: '2026-10-01',
    });

    expect(res.lockerRoom.activePressConference).toBeNull();
    expect(res.lockerRoom.pressCooldownUntil).toBe('2026-10-08');
    expect(res.lockerRoom.pressConferencesCompleted).toBe(1);
    expect(res.lockerRoom.mediaFeed.length).toBe(prevFeedCount + 1);
    expect(res.lockerRoom.mediaFeed[0].category).toBe('press');
    expect(res.lockerRoom.resolvedHistory[0]?.type).toBe('press');

    // Verify lose-streak emergency conference generation
    const slumpTeam = { ...res.team, streak: -4 };
    const slumpTopic = generatePressConference(slumpTeam, '2026-12-01', 'lose_streak');
    expect(slumpTopic.contextTag).toContain('4연패');
    expect(slumpTopic.choices).toHaveLength(3);
  });

  it('advances locker-room momentum on streaks, syncs narrative choices, and generates rich CAT-01~12 events', () => {
    const team = { ...makeSampleTeam('BOS'), streak: -3 };
    const lr = createInitialLockerRoomState(team, '2026-27', '2026-11-01');
    lr.activePressConference = null;
    lr.pressCooldownUntil = null;
    lr.momentumStreak = -2;

    const fakeLoss: GameResult = {
      gameId: 'g-test-1',
      date: '2026-11-15',
      homeTeamId: team.id,
      awayTeamId: 'LAL',
      homeScore: 95,
      awayScore: 118,
      homeQuarters: [22, 24, 25, 24],
      awayQuarters: [31, 29, 30, 28],
      overtime: false,
      isPreseason: false,
      homeBox: [],
      awayBox: [],
    };

    const adv = advanceLockerRoomProgress({
      team,
      lockerRoom: lr,
      newUserResults: [fakeLoss],
      currentDate: '2026-11-15',
    });

    expect(adv.lockerRoom.teamChemistry).toBeLessThan(lr.teamChemistry);
    expect(adv.lockerRoom.activePressConference).not.toBeNull();
    expect(adv.lockerRoom.mediaFeed[0].sentiment).toBe('negative');

    // Expanded narrative event generation (forced) + sync into locker room
    const evt = maybeTriggerNarrativeEvent(adv.team, '2026-11-16', {
      lockerRoom: adv.lockerRoom,
      force: true,
    });
    expect(evt).not.toBeNull();
    expect(evt!.choices.length).toBe(3);

    const synced = applyNarrativeChoiceToLockerRoom({
      team: adv.team,
      lockerRoom: adv.lockerRoom,
      title: evt!.title,
      targetPlayerId: evt!.targetPlayerId,
      choice: evt!.choices[0],
      currentDate: '2026-11-16',
    });
    expect(synced.lockerRoom.resolvedHistory[0]?.type).toBe('narrative');
  });
});
