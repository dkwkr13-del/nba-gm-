import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { ActivityLog, InboxMessage, LeagueDataFile, Player, Team } from '../../types/game';
import {
  advanceDevelopmentProgress,
  assignTrainingSlot,
  clearTrainingSlot,
  createInitialDevelopmentState,
  getSeasonTrainingOvrCap,
} from '../analytics/analyticsDevEngine';
import { simulateMatch } from '../match/matchEngine';
import {
  applyPostGameFatigueAndMedical,
  applyRehabProtocolToPlayer,
  computeInjuryRiskProfile,
} from '../match/medicalEngine';
import { rolloverToNextSeason } from '../schedule-draft/offseasonEngine';
import { computeRealisticPlayerProgression } from '../cba/progressionEngine';
import { generateSeasonScheduleBundle } from '../schedule-draft/schedule';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function cloneTeam(abbr: string): Team {
  const found = leagueData.teams.find((t) => t.abbr === abbr);
  if (!found) throw new Error(`Team ${abbr} not found`);
  return structuredClone(found);
}

describe('Phase 18: Medical 2.0, Realistic 3-Tier Injuries, Aging & Training Cap Regression Suite', () => {
  it('produces realistic 82-game NBA injury distribution (minor + moderate/long + season-ending) and clears gamesOut:0 stuck injuries', () => {
    const teams: Team[] = structuredClone(leagueData.teams);
    const sched = generateSeasonScheduleBundle(teams, 202618, 2026);
    const teamMap = new Map(teams.map((t) => [t.id, t]));
    const lastDate = new Map<string, string>();

    let fatigueOver66Events = 0;
    let newInjuriesTotal = 0;
    let newLongInjuries = 0;
    let newSeasonEnding = 0;

    for (const g of sched.schedule) {
      if (g.isPreseason || g.countsForStandings === false) continue;
      const home = teamMap.get(g.homeTeamId)!;
      const away = teamMap.get(g.awayTeamId)!;
      const res = simulateMatch(g.id, g.date, home, away, false, false);

      for (const [tm, box] of [
        [home, res.homeBox],
        [away, res.awayBox],
      ] as const) {
        const prevInj = new Set(tm.players.filter((p) => p.injury && p.injury.gamesOut > 0).map((p) => p.id));
        applyPostGameFatigueAndMedical({
          team: tm,
          boxScore: box,
          gameDate: g.date,
          lastTeamGameDate: lastDate.get(tm.id),
          isUserTeam: false,
          newLogs: [],
          newInbox: [],
          injuryFrequency: 1.0,
          trainingFacilityLevel: 2,
        });
        lastDate.set(tm.id, g.date);

        for (const p of tm.players) {
          if ((p.fatigue ?? 0) >= 66) fatigueOver66Events += 1;
          if (!prevInj.has(p.id) && p.injury && p.injury.gamesOut > 0) {
            newInjuriesTotal += 1;
            if (p.injury.severity === 'long') newLongInjuries += 1;
            if (p.injury.severity === 'season') newSeasonEnding += 1;
          }
        }
      }
    }

    const stuckZeroCount = teams
      .flatMap((t) => t.players)
      .filter((p) => p.injury && p.injury.gamesOut <= 0 && p.injury.severity !== 'season').length;

    console.log('[Phase 18 82-Game Medical Telemetry]', {
      fatigueOver66Events,
      newInjuriesTotal,
      newLongInjuries,
      newSeasonEnding,
      stuckZeroCount,
    });

    expect(stuckZeroCount).toBe(0);
    expect(fatigueOver66Events).toBeGreaterThanOrEqual(1500);
    expect(newInjuriesTotal).toBeGreaterThanOrEqual(60);
    expect(newInjuriesTotal).toBeLessThanOrEqual(165);
    expect(newLongInjuries).toBeGreaterThanOrEqual(8);
    expect(newSeasonEnding).toBeGreaterThanOrEqual(1);
    expect(newSeasonEnding).toBeLessThanOrEqual(14);
  }, 15000);

  it('wires accelerated rehab reinjury penalty into post-recovery games and risk profile (conservative carries 0 penalty)', () => {
    const team = cloneTeam('LAL');
    const pAccel: Player = {
      ...team.players[0],
      fatigue: 20,
      injury: {
        team: team.abbr,
        injury: '햄스트링 긴장 (Hamstring Tightness)',
        status: '2경기 결장 예정 · 표준 재활',
        severity: 'managed',
        gamesOut: 2,
        baseGamesOut: 2,
        rehabProtocol: 'standard',
        reinjuryRiskBonus: 0,
      },
    };
    const accelApplied = applyRehabProtocolToPlayer(pAccel, 'accelerated').player;
    expect(accelApplied.injury?.gamesOut).toBe(1);
    expect(accelApplied.injury?.reinjuryRiskBonus).toBe(18);

    const pCons: Player = {
      ...team.players[1],
      fatigue: 20,
      injury: {
        team: team.abbr,
        injury: '발목 염좌 (Ankle Sprain)',
        status: '1경기 결장 예정 · 신중 재활',
        severity: 'managed',
        gamesOut: 1,
        baseGamesOut: 3,
        rehabProtocol: 'conservative',
        reinjuryRiskBonus: -12,
      },
    };

    const testTeam: Team = { ...team, players: [accelApplied, pCons] };
    applyPostGameFatigueAndMedical({
      team: testTeam,
      boxScore: [],
      gameDate: '2026-11-20',
      lastTeamGameDate: '2026-11-18',
      isUserTeam: true,
      newLogs: [],
      newInbox: [],
    });

    // Both recovered, but accelerated player carries 10-game +18% reinjury risk
    expect(testTeam.players[0].injury).toBeNull();
    expect(testTeam.players[0].reinjuryRiskGames).toBe(10);
    expect(testTeam.players[0].reinjuryRiskPenalty).toBe(18);

    expect(testTeam.players[1].injury).toBeNull();
    expect(testTeam.players[1].reinjuryRiskGames).toBe(0);
    expect(testTeam.players[1].reinjuryRiskPenalty).toBe(0);

    const accelRisk = computeInjuryRiskProfile(testTeam.players[0], false);
    const consRisk = computeInjuryRiskProfile(testTeam.players[1], false);
    expect(accelRisk.riskPct).toBeGreaterThan(consRisk.riskPct + 10);
    expect(accelRisk.recommendation).toContain('조기 복귀');

    // Playing a game with rng = 0.003 triggers reinjury on accelerated player (~0.5% prob) vs stays healthy on conservative (~0.2%)
    const playBox = [testTeam.players[0], testTeam.players[1]].map((p) => ({
      playerId: p.id,
      name: p.name,
      pos: p.pos,
      min: 34,
      pts: 20,
      reb: 5,
      ast: 5,
      stl: 1,
      blk: 0,
      fgm: 8,
      fga: 16,
      tpm: 2,
      tpa: 5,
      ftm: 2,
      fta: 2,
    }));
    testTeam.players[0].minuteCapGames = 0;
    testTeam.players[1].minuteCapGames = 0;
    applyPostGameFatigueAndMedical({
      team: testTeam,
      boxScore: playBox,
      gameDate: '2026-11-22',
      lastTeamGameDate: '2026-11-20',
      isUserTeam: true,
      newLogs: [],
      newInbox: [],
      rng: () => 0.0035,
    });
    expect(testTeam.players[0].injury).not.toBeNull();
    expect(testTeam.players[1].injury).toBeNull();
  });

  it('applies major injury aging penalty exactly ONCE (never repeating every season) and carries over late-season ACL tears', () => {
    const teams: Team[] = [cloneTeam('BOS')];
    const star = teams[0].players[0];
    star.age = 27;
    star.isExpiring = false;
    star.contract = '4yr/$200M (2026-30)';
    star.contractYears = undefined;
    star.injury = null;
    star.injuryHistory = [
      {
        date: '2026-11-12',
        injury: '내측측부인대 염좌 (MCL Sprain)',
        gamesMissed: 22,
        rehabProtocol: 'standard',
        agingApplied: false,
      },
    ];

    const lateAcl = teams[0].players[1];
    lateAcl.age = 24;
    lateAcl.isExpiring = false;
    lateAcl.contract = '4yr/$120M (2026-30)';
    lateAcl.contractYears = undefined;
    lateAcl.injury = {
      team: 'BOS',
      injury: '전방십자인대 파열 (Torn ACL)',
      status: '시즌 아웃',
      severity: 'season',
      gamesOut: 70,
      baseGamesOut: 70,
      occurredDate: '2027-03-15',
    };

    const rolled1 = rolloverToNextSeason(teams, structuredClone(leagueData.freeAgents), structuredClone(leagueData.cba), 2027, 7);
    const starAfter1 = rolled1.teams[0].players.find((p) => p.id === star.id)!;
    const aclAfter1 = rolled1.teams[0].players.find((p) => p.id === lateAcl.id)!;

    // 1. Year 1 marks agingApplied: true
    expect(starAfter1.injuryHistory?.[0]?.agingApplied).toBe(true);
    // 2. Year 2 progression must NOT trigger hadMajorInjury again from the same 2026 entry
    const progYear2 = computeRealisticPlayerProgression({ player: starAfter1, rng: () => 0.5 });
    expect(progYear2.appliedMajorInjuryPenalty).toBe(false);
    expect(progYear2.reasonLabel).not.toContain('대형 부상 여파');

    // 3. March ACL tear carries over as 22-game opening rehab into next season
    expect(aclAfter1.injury).not.toBeNull();
    expect(aclAfter1.injury?.severity).toBe('long');
    expect(aclAfter1.injury?.gamesOut).toBe(22);

    // 4. Free Agents also age their ratings/OVR on rollover
    const agedVetFa = leagueData.freeAgents.find((f) => f.age >= 33);
    if (agedVetFa) {
      const afterFa = rolled1.freeAgents.find((f) => f.id === agedVetFa.id);
      if (afterFa) {
        expect(afterFa.age).toBe(agedVetFa.age + 1);
        expect(afterFa.ratings.ath).toBeLessThan(agedVetFa.ratings.ath);
      }
    }
  });

  it('enforces age & OVR annual caps on in-season focused training slots and advances medical countdowns in playoffs', () => {
    const bos = cloneTeam('BOS');
    const allTeams = structuredClone(leagueData.teams).map((t) => ({
      ...t,
      last10: t.last10 ?? [],
    }));
    const sched = generateSeasonScheduleBundle(allTeams, 202618, 2026).schedule;

    // 21yo prospect -> cap +2; 30yo vet -> cap 0
    const young = bos.players.find((p) => p.age <= 22 && p.ovr < 85)!;
    const vet = bos.players.find((p) => p.age >= 28)!;
    expect(getSeasonTrainingOvrCap(young)).toBe(2);
    expect(getSeasonTrainingOvrCap(vet)).toBe(0);

    let dev = createInitialDevelopmentState(bos, allTeams, sched, '2026-10-01');
    dev = clearTrainingSlot(dev, 0);
    dev = clearTrainingSlot(dev, 1);
    dev = clearTrainingSlot(dev, 2);
    dev = assignTrainingSlot(dev, 0, young.id, 'shooting', '2026-10-01').development;
    dev = assignTrainingSlot(dev, 1, vet.id, 'defense', '2026-10-01').development;

    const youngStartOvr = young.ovr;
    const vetStartOvr = vet.ovr;
    let curTeam = bos;
    let curDev = dev;
    const logs: ActivityLog[] = [];

    // Run 4 full 45-day training cycles (180 days total)
    const checkpoints = ['2026-10-01', '2026-11-15', '2026-12-30', '2027-02-13', '2027-03-30'];
    for (let i = 0; i < checkpoints.length - 1; i++) {
      const step = advanceDevelopmentProgress({
        team: curTeam,
        allTeams,
        schedule: sched,
        development: curDev,
        prevDate: checkpoints[i],
        currentDate: checkpoints[i + 1],
        userGamesSimulated: 12,
        newLogs: logs,
        trainingFacilityLevel: 5,
      });
      curTeam = step.team;
      curDev = step.development;
    }

    const youngAfter = curTeam.players.find((p) => p.id === young.id)!;
    const vetAfter = curTeam.players.find((p) => p.id === vet.id)!;
    expect(youngAfter.ovr - youngStartOvr).toBeLessThanOrEqual(2);
    expect(youngAfter.seasonTrainingOvrGains).toBeLessThanOrEqual(2);
    expect(vetAfter.ovr).toBe(vetStartOvr);

    // Playoff medical countdown recovers a 1-game injured player while keeping rest_next intact
    const poTeam = cloneTeam('LAL');
    poTeam.players[0].injury = {
      team: 'LAL',
      injury: '발목 염좌 (Ankle Sprain)',
      status: '1경기 결장 예정 · 표준 재활',
      severity: 'managed',
      gamesOut: 1,
      baseGamesOut: 2,
      rehabProtocol: 'standard',
    };
    poTeam.players[1].loadManagement = 'rest_next';
    const poInbox: InboxMessage[] = [];
    applyPostGameFatigueAndMedical({
      team: poTeam,
      boxScore: [],
      gameDate: '2027-04-22',
      lastTeamGameDate: '2027-04-20',
      isUserTeam: true,
      isPlayoff: true,
      newLogs: [],
      newInbox: poInbox,
    });
    expect(poTeam.players[0].injury).toBeNull();
    expect(poTeam.players[1].loadManagement).toBe('rest_next');
  });
});
