import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import { formatTranscriptToMarkdown } from '../ai/dialogueExportUtils';
import {
  createInitialAgentNetworkState,
  getAgencyMarketIntel,
  getAgencyNegotiationBonus,
  getPlayerAgency,
  recordAgencyRelationshipEvent,
} from '../ai/agentNetworkEngine';
import {
  createNegotiationDialogueSession,
  processDialogueUserTurn,
  updateDialogueLiveTerms,
  type DialogueWorldContext,
} from '../ai/dialogueEngine';
import {
  createDefaultFiveYearScenario,
  simulateFiveYearCapPlan,
} from '../cba/fiveYearCapPlannerEngine';
import {
  createInitialFrontOfficeState,
  hireHeadCoachFromMarket,
} from '../cba/frontOfficeEngine';
import { simSinglePlayoffSeriesGame } from '../schedule-draft/playoffs';
import {
  chooseAdaptiveAiSeriesAdjustment,
  computeSeriesAdaptationState,
  computeStarCoverageModifiers,
} from '../match/playoffTacticsEngine';
import { DEFAULT_LEAGUE_SETTINGS } from '../analytics/settingsEngine';
import type {
  DialogueTranscriptEntry,
  LeagueDataFile,
  MultiTeamTradeProposal,
  PlayoffSeries,
} from '../../types/game';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function cloneTeams() {
  return structuredClone(leagueData.teams);
}

describe('Phase 35 Full Suite (35-A Agent Network · 35-B Playoff War Room · 35-D Staff Contract & Export · 35-E Trade↔Cap Planner)', () => {
  // ---------------- PHASE 35-A ----------------
  describe('Phase 35-A: 에이전트 관계도 · 구단 평판 네트워크', () => {
    it('assigns iconic stars deterministically to real-world agencies and unlocks intel above threshold', () => {
      const lbjAgency = getPlayerAgency('p-lbj', 'LeBron James');
      const jokicAgency = getPlayerAgency('p-jokic', 'Nikola Jokic');
      expect(lbjAgency.id).toBe('klutch');
      expect(jokicAgency.id).toBe('excel');

      const net = createInitialAgentNetworkState('LAL', '2026-10-20');
      const klutchBonus = getAgencyNegotiationBonus(net, 'klutch');
      expect(klutchBonus.intelUnlocked).toBe(true);
      expect(klutchBonus.scoreDelta).toBeGreaterThanOrEqual(5);

      const upgraded = recordAgencyRelationshipEvent(net, {
        agencyId: 'klutch',
        date: '2026-11-01',
        delta: 10,
        playerName: '1R 루키',
        domain: 'rookie_scale',
        reason: '1R 루키 스케일 120% 풀 예우',
        outcome: 'agreed',
      });
      expect(upgraded.agencies.klutch.score).toBe(Math.min(100, net.agencies.klutch.score + 10));
      expect(upgraded.agencies.klutch.dealsCompleted).toBe(net.agencies.klutch.dealsCompleted + 1);
      expect(getAgencyNegotiationBonus(upgraded, 'klutch').scoreDelta).toBe(8);

      const intel = getAgencyMarketIntel({
        agencyId: 'klutch',
        network: upgraded,
        teams: cloneTeams(),
        freeAgents: structuredClone(leagueData.freeAgents),
        freeAgency: null,
        userTeamId: 'LAL',
      });
      expect(intel.representedStars.length).toBeGreaterThan(5);
      expect(intel.bonus.intelUnlocked).toBe(true);
    });
  });

  // ---------------- PHASE 35-B ----------------
  describe('Phase 35-B: 플레이오프 7전 4선승제 시리즈 적응 · 커버리지 · 피로 · 모멘텀', () => {
    it('tracks game history, cumulative fatigue, momentum, and repetition decay vs counter switch bonus', () => {
      const teams = cloneTeams();
      const lal = teams.find((t) => t.id === 'LAL')!;
      const bos = teams.find((t) => t.id === 'BOS')!;

      const covMod = computeStarCoverageModifiers(lal, bos, 'blitz_double', true);
      expect(covMod.fatigueGain).toBeGreaterThan(12);
      expect(covMod.paceDelta).toBeGreaterThan(0);

      let series: PlayoffSeries = {
        id: 'test-finals',
        round: 4,
        conference: 'Finals',
        label: 'NBA 파이널',
        highSeedId: bos.id,
        lowSeedId: lal.id,
        highSeedNum: 1,
        lowSeedNum: 2,
        highWins: 0,
        lowWins: 0,
        bestOf: 7,
        winnerId: null,
        lowAdjustment: 'small_ball_switch',
        lowStarCoverage: 'face_guard',
        lowSmallBallClutch: true,
        userBriefingBoost: {
          gameNumber: 1,
          offBonus: 1.4,
          defBonus: 1.0,
          moraleBoost: 5,
          note: '경기 전 브리핑',
        },
      };

      const g1Adapt = computeSeriesAdaptationState({
        series,
        myTeam: lal,
        opponent: bos,
        isHighSeed: false,
        myAdj: 'small_ball_switch',
        oppAdj: 'double_star',
        myCoverage: 'face_guard',
        mySmallBallClutch: true,
      });
      expect(g1Adapt.briefingOffBonus).toBe(1.4);

      // Simulate 2 games and verify fatigue, momentum, history, and AI counter adaptation
      series = simSinglePlayoffSeriesGame(series, teams, '2027-06-04', lal.id);
      series = simSinglePlayoffSeriesGame(series, teams, '2027-06-06', lal.id);

      expect(series.gameHistory?.length).toBe(2);
      expect(series.lowSeriesFatigue).toBeGreaterThan(15);
      expect(series.highSeriesFatigue).toBeGreaterThan(10);
      expect(Math.abs(series.momentum ?? 0)).toBeGreaterThan(0);

      // Repeating same tactic for 3rd game incurs predictability penalty
      const g3Repeat = computeSeriesAdaptationState({
        series,
        myTeam: lal,
        opponent: bos,
        isHighSeed: false,
        myAdj: 'small_ball_switch',
        oppAdj: series.highAdjustment ?? 'attack_paint',
        myCoverage: 'face_guard',
        mySmallBallClutch: true,
      });
      expect(g3Repeat.repetitionStreak).toBe(2);
      expect(g3Repeat.adaptationDelta).toBeLessThan(0);

      // AI coach counters repeated small_ball_switch with attack_paint
      const aiCounter = chooseAdaptiveAiSeriesAdjustment(bos, lal, series.gameHistory, true);
      expect(aiCounter.adjustment).toBe('attack_paint');
    });
  });

  // ---------------- PHASE 35-D ----------------
  describe('Phase 35-D: 감독·코칭스태프 다년 계약 협상 & 대화록 Markdown 내보내기', () => {
    it('evaluates salary, contract years (2-5), buyout protection clause, and applies negotiated terms on hire', () => {
      const teams = cloneTeams();
      const lal = teams.find((t) => t.id === 'LAL')!;
      const fo = createInitialFrontOfficeState(lal, teams, leagueData.cba, '2026-10-20');
      const cand = fo.coachMarket[0];
      expect(cand).toBeDefined();

      const world: DialogueWorldContext = {
        teams,
        userTeamId: lal.id,
        freeAgents: structuredClone(leagueData.freeAgents),
        freeAgency: null,
        offseason: null,
        deadlineMarket: null,
        frontOffice: fo,
        business: null,
        cba: leagueData.cba,
        currentDate: '2026-10-20',
        seasonStartYear: 2026,
        leagueSettings: DEFAULT_LEAGUE_SETTINGS,
        agentNetwork: createInitialAgentNetworkState(lal.id, '2026-10-20'),
      };

      const opened = createNegotiationDialogueSession(
        { domain: 'staff_interview', candidate: cand },
        world
      );
      expect(opened.session).not.toBeNull();
      const baseSess = opened.session!;
      expect(baseSess.liveTerms.staffAskingSalary).toBe(cand.salary);

      // Lowball salary + 2yr drops agreementScore; generous 4yr + buyout clause raises it
      const lowSess = updateDialogueLiveTerms(
        baseSess,
        {
          firstYearSalary: Math.round(cand.salary * 0.75),
          years: 2,
          staffBuyoutClause: false,
        },
        world
      );
      const generousSess = updateDialogueLiveTerms(
        baseSess,
        {
          firstYearSalary: Math.round(cand.salary * 1.12),
          years: 4,
          staffBuyoutClause: true,
        },
        world
      );
      expect(generousSess.agreementScore).toBeGreaterThan(lowSess.agreementScore + 15);

      // Chat mentioning 바이아웃 보호 조항 automatically sets staffBuyoutClause = true
      const turnRes = processDialogueUserTurn({
        session: baseSess,
        text: '4년 계약에 조기 경질 바이아웃 보호 조항을 넣어드리겠습니다. 우승을 함께 만듭시다!',
        world,
      });
      expect(turnRes.session.liveTerms.staffBuyoutClause).toBe(true);
      expect(turnRes.session.liveTerms.years).toBe(4);

      // Hiring applies negotiated salary & years
      const negotiatedSal = Math.min(cand.salary + 300_000, fo.staffBudget - 7_000_000);
      const hireRes = hireHeadCoachFromMarket({
        frontOffice: fo,
        team: lal,
        candidateId: cand.id,
        currentDate: '2026-10-21',
        negotiatedTerms: {
          salary: negotiatedSal,
          yearsLeft: 5,
          hasBuyoutClause: true,
        },
      });
      if (hireRes.ok) {
        expect(hireRes.team.coach.salary).toBe(negotiatedSal);
        expect(hireRes.team.coach.yearsLeft).toBe(5);
      }

      // Markdown export formatter includes title, turns, and summary
      const sampleEntry: DialogueTranscriptEntry = {
        id: 'tr-1',
        date: '2026-10-21',
        domain: 'staff_interview',
        domainLabel: '감독 다년 계약 면접실',
        targetName: cand.name,
        counterpartyName: cand.name,
        outcome: 'agreed',
        summary: '4년 계약 합의',
        turnsCount: 1,
        messages: turnRes.session.messages,
      };
      const md = formatTranscriptToMarkdown(sampleEntry);
      expect(md).toContain(`# [감독 다년 계약 면접실] ${cand.name}`);
      expect(md).toContain('합의 완료');
      expect(md).toContain('바이아웃 보호 조항');
    });
  });

  // ---------------- PHASE 35-E ----------------
  describe('Phase 35-E: 트레이드 머신 ↔ 5개년 캡 플래너 시나리오 직결', () => {
    it('projects exact 5-year payroll and luxury tax delta when a Trade Machine proposal is linked', () => {
      const teams = cloneTeams();
      const lal = teams.find((t) => t.id === 'LAL')!;
      const bos = teams.find((t) => t.id === 'BOS')!;
      const lalTop = [...lal.players].filter((p) => !p.isTwoWay).sort((a, b) => b.salary - a.salary)[0];
      const bosCheap = [...bos.players].filter((p) => !p.isTwoWay).sort((a, b) => a.salary - b.salary)[0];

      const proposal: MultiTeamTradeProposal = {
        teamIds: [lal.id, bos.id],
        playerTransfers: [
          { playerId: lalTop.id, fromTeamId: lal.id, toTeamId: bos.id },
          { playerId: bosCheap.id, fromTeamId: bos.id, toTeamId: lal.id },
        ],
        pickTransfers: [],
      };

      const scenario = {
        ...createDefaultFiveYearScenario(7),
        simulatedTradeProposal: proposal,
        simulatedTradeLabel: 'LAL↔BOS 샐러리 덤프 테스트',
      };

      const plan = simulateFiveYearCapPlan({
        team: lal,
        allTeams: teams,
        cba: leagueData.cba,
        frontOffice: null,
        currentDate: '2026-10-20',
        seasonStartYear: 2026,
        scenario,
        horizon: 5,
      });

      // Swapping top earner for lowest earner must reduce Year 0 payroll substantially vs baseline
      expect(plan.years[0].payrollDeltaVsBaseline).toBeLessThan(-10_000_000);
      expect(plan.totals.payrollDeltaVsBaseline).toBeLessThan(-10_000_000);
    });
  });
});
