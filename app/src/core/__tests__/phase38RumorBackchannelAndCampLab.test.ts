import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import { createInitialAgentNetworkState } from '../ai/agentNetworkEngine';
import { createInitialBusinessState } from '../cba/businessEngine';
import { ensurePlayer2KProfile } from '../match/badgeEngine';
import {
  createInitialRumorBackchannelState,
  executeBackchannelContact,
  refreshRumorBackchannelOnSim,
} from '../ai/rumorBackchannelEngine';
import {
  computeStartingLineupChemistry,
  createInitialTrainingCampLabState,
  runMentoringSession,
  runSkillWorkoutSession,
  SKILL_WORKOUT_TRACKS,
} from '../cba/trainingCampLabEngine';
import { useGameStore } from '../../state/gameStore';
import type { Team } from '../../types/game';

const leagueData = rawLeagueData as unknown as { teams: Team[] };
const initialTeams = leagueData.teams;

describe('Phase 38-A & 38-B: Rumor/Backchannel Tampering Studio & 2K Training Camp Skill Lab', () => {
  it('Phase 38-A: generates live rumors, grants verified backchannel bonus, cools risk weekly, and forfeits a real 2R pick on severe tampering', () => {
    const teams = structuredClone(initialTeams);
    const lal = teams.find((t) => t.id === 'LAL')!;
    const agentNet = createInitialAgentNetworkState('LAL', '2026-10-20');
    const business = createInitialBusinessState(lal);

    const init = createInitialRumorBackchannelState({
      teams,
      userTeamId: 'LAL',
      currentDate: '2026-10-20',
      agentNetwork: agentNet,
    });
    expect(init.rumors.length).toBeGreaterThanOrEqual(4);
    expect(init.tamperingRiskScore).toBe(12);
    expect(init.monitoringLevel).toBe('low');

    // 1) Low-risk backchannel contact succeeds cleanly & grants negotiation bonus
    const firstRumor = init.rumors[0];
    const cleanRes = executeBackchannelContact({
      state: init,
      teams,
      userTeamId: 'LAL',
      agencyId: 'klutch', // LAL starts with Klutch trust 74
      targetPlayerId: firstRumor.targetPlayerId,
      mode: 'trade_whisper',
      currentDate: '2026-10-20',
      agentNetwork: agentNet,
      business,
      deterministicRoll: 90,
    });
    expect(cleanRes.outcome).toBe('success');
    expect(cleanRes.state.tamperingRiskScore).toBeGreaterThan(12);
    expect(cleanRes.state.activeBackchannelTargets[firstRumor.targetPlayerId]?.bonusPct).toBe(10);
    expect(
      cleanRes.state.rumors.find((r) => r.targetPlayerId === firstRumor.targetPlayerId)
        ?.verifiedByBackchannel
    ).toBe(true);

    // 2) Weekly simulation cools down tampering risk naturally
    const cooled = refreshRumorBackchannelOnSim({
      existing: cleanRes.state,
      teams,
      userTeamId: 'LAL',
      currentDate: '2026-11-05', // +16 days -> 2 weeks -> -6 risk
      agentNetwork: agentNet,
    });
    expect(cooled.tamperingRiskScore).toBeLessThan(cleanRes.state.tamperingRiskScore);

    // 3) High-risk FA pre-contact triggers real NBA League Office 2R pick forfeiture + $1.5M fine + Inbox notice
    const prevAvail2R = Object.values(lal.picks.secondRound).filter(
      (v) => Boolean(v) && !v.includes('몰수') && !v.includes('없음') && !v.includes('이관')
    ).length;
    const prevCash = business.cashReserve;
    const highRiskState = { ...cleanRes.state, tamperingRiskScore: 68 };
    const busted = executeBackchannelContact({
      state: highRiskState,
      teams,
      userTeamId: 'LAL',
      agencyId: 'caa',
      targetPlayerId: firstRumor.targetPlayerId,
      mode: 'fa_pre_contact',
      currentDate: '2026-11-10',
      agentNetwork: agentNet,
      business,
      deterministicRoll: 5, // Caught red-handed!
    });
    expect(busted.outcome).toBe('tampering_pick_forfeited');
    expect(busted.sanction?.severity).toBe('pick_forfeiture');
    expect(busted.sanction?.fineAmount).toBe(1_500_000);
    expect(busted.state.forfeitedPicksCount).toBe(1);
    expect(busted.state.totalFinesPaid).toBe(1_500_000);
    expect(busted.inboxMessage?.subject).toContain('2R 지명권 몰수');
    expect(busted.updatedBusiness!.cashReserve).toBe(prevCash - 1_500_000);
    const nextLal = busted.updatedTeams.find((t) => t.id === 'LAL')!;
    if (prevAvail2R > 0) {
      const nextAvail2R = Object.values(nextLal.picks.secondRound).filter(
        (v) => Boolean(v) && !v.includes('몰수') && !v.includes('없음') && !v.includes('이관')
      ).length;
      expect(nextAvail2R).toBe(prevAvail2R - 1);
    }
  });

  it('Phase 38-B: permanently upgrades 2K subRatings & target badges via Skill Lab drills and inherits badges via 1:1 Mentoring', () => {
    const teams = structuredClone(initialTeams);
    const lal = teams.find((t) => t.id === 'LAL')!;
    const lab = createInitialTrainingCampLabState(lal, '2026-10-01');

    expect(lab.workoutSlots.length).toBe(3);
    expect(lab.mentorPairings.filter((m) => m.mentorId && m.menteeId).length).toBeGreaterThanOrEqual(2);
    expect(lab.drillCredits).toBe(6);

    // 1) Skill Workout breakthrough on Slot #0
    const slot0 = lab.workoutSlots[0];
    const targetPlayerBefore = lal.players.find((p) => p.id === slot0.playerId)!;
    const track = SKILL_WORKOUT_TRACKS[slot0.trackId];
    const beforeSub = ensurePlayer2KProfile(targetPlayerBefore).subRatings[track.primarySubAttr];

    // Slot #0 starts at 66% -> 1 drill pushes >= 100% breakthrough!
    const drillRes = runSkillWorkoutSession({
      state: lab,
      team: lal,
      slotIndex: 0,
      currentDate: '2026-10-02',
      trainingFacilityLevel: 3,
    });
    expect(drillRes.breakthrough).toBe(true);
    expect(drillRes.state.drillCredits).toBe(5);
    expect(drillRes.state.completedUpgrades.length).toBe(1);

    const targetPlayerAfter = drillRes.team.players.find((p) => p.id === slot0.playerId)!;
    const afterSub = ensurePlayer2KProfile(targetPlayerAfter).subRatings[track.primarySubAttr];
    expect(afterSub).toBe(Math.min(99, beforeSub + track.primaryDelta));
    expect(drillRes.team.campChemistryNetRtgBonus).toBeTypeOf('number');

    // 2) Veteran-Rookie 1:1 Mentoring badge inheritance on Slot #0
    const pair0 = drillRes.state.mentorPairings[0];
    expect(pair0.mentorId).not.toBeNull();
    expect(pair0.menteeId).not.toBeNull();
    const prevChem = drillRes.team.chemistry ?? 75;

    // Pair #0 starts at 58% -> 1 session pushes >= 100% badge inheritance!
    const mentorRes = runMentoringSession({
      state: drillRes.state,
      team: drillRes.team,
      slotIndex: 0,
      currentDate: '2026-10-03',
    });
    expect(mentorRes.inherited).toBe(true);
    expect(mentorRes.state.drillCredits).toBe(4);
    expect(mentorRes.team.chemistry).toBe(Math.min(100, prevChem + 2));

    // 3) Starting 5-Man Lineup Chemistry report
    const chemReport = computeStartingLineupChemistry(mentorRes.team, mentorRes.state);
    expect(chemReport.starters.length).toBe(5);
    expect(chemReport.chemistryScore).toBeGreaterThanOrEqual(50);
    expect(chemReport.chemistryScore).toBeLessThanOrEqual(99);
    expect(chemReport.netRtgBonus).toBeGreaterThanOrEqual(-1.2);
    expect(chemReport.netRtgBonus).toBeLessThanOrEqual(4.8);
  });

  it('integrates Phase 38-A & 38-B store actions cleanly with Zustand persistence', async () => {
    await useGameStore.getState().selectTeam('LAL');
    const st0 = useGameStore.getState();
    expect(st0.rumorBackchannel?.rumors.length).toBeGreaterThanOrEqual(4);
    expect(st0.trainingCampLab?.workoutSlots.length).toBe(3);

    // Execute backchannel contact via store
    const targetPid = st0.rumorBackchannel!.rumors[0].targetPlayerId;
    useGameStore.getState().executeBackchannelContactAction({
      agencyId: 'klutch',
      targetPlayerId: targetPid,
      mode: 'agent_intel',
    });
    expect(useGameStore.getState().rumorBackchannel!.contactLogs.length).toBe(1);

    // Execute 2K skill workout & mentoring via store
    useGameStore.getState().runSkillWorkoutDrill(0);
    useGameStore.getState().runMentorPairingDrill(0);
    expect(useGameStore.getState().trainingCampLab!.drillCredits).toBe(4);
    expect(useGameStore.getState().trainingCampLab!.completedUpgrades.length).toBeGreaterThanOrEqual(2);
  });
});
