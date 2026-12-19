import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type {
  FreeAgent,
  LeagueDataFile,
  PreFaDecisionMap,
  Team,
} from '../../types/game';
import { processAiEmergencyRosterMoves } from '../cba/cbaRulesEngine';
import { maybeRunAiToAiDraftTrade } from '../schedule-draft/draftTradeEngine';
import {
  generateDraftNightAiTradeNews,
  generateEmergencyRosterNews,
} from '../ai/newsEngine';
import { rolloverToNextSeason, runDraftLottery } from '../schedule-draft/offseasonEngine';
import {
  analyzeOffseasonOptionDecisions,
  buildNextSeasonCapConfig,
  getOffseasonTimelineStages,
} from '../cba/offseasonOptionHubEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;
const CBA = leagueData.cba;
const PROSPECTS = leagueData.draft2027;

function cloneTeams(): Team[] {
  return structuredClone(leagueData.teams);
}

function cloneFAs(): FreeAgent[] {
  return structuredClone(leagueData.freeAgents);
}

describe('Phase 28 · 오프시즌 6/29 옵션·QO 캡 시뮬레이터 & 타임라인', () => {
  it('팀 옵션 거절과 만기 버드권·RFA 캡 홀드 포기를 실시간 시뮬레이션해 차기 시즌 캡 스페이스와 에이프런 구간을 정확히 계산한다', () => {
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!;
    const nextCba = buildNextSeasonCapConfig(CBA, 7);

    // 1) 확실한 테스트를 위해 TO 1명, RFA 1명, 만기 UFA 1명 계약 스케줄을 명시 구성
    const pTo = okc.players.find((p) => !p.isTwoWay)!;
    pTo.salary = 15_000_000;
    pTo.isExpiring = false;
    pTo.contract = '2yr $32M (TO)';
    pTo.contractYears = [
      { seasonStartYear: 2026, seasonLabel: '2026-27', salary: 15_000_000, status: 'guaranteed' },
      { seasonStartYear: 2027, seasonLabel: '2027-28', salary: 17_000_000, status: 'TO' },
    ];

    const pRfa = okc.players.filter((p) => !p.isTwoWay)[1];
    pRfa.age = 22;
    pRfa.salary = 8_000_000;
    pRfa.isExpiring = true;
    pRfa.contract = '1yr $8.0M RS (EXP)';
    pRfa.contractYears = [
      { seasonStartYear: 2026, seasonLabel: '2026-27', salary: 8_000_000, status: 'guaranteed' },
      { seasonStartYear: 2027, seasonLabel: '2027-28', salary: 0, status: 'RFA' },
    ];

    const pUfa = okc.players.filter((p) => !p.isTwoWay)[2];
    pUfa.age = 29;
    pUfa.salary = 18_000_000;
    pUfa.isExpiring = true;
    pUfa.contract = '1yr $18.0M (EXP)';
    pUfa.contractYears = [
      { seasonStartYear: 2026, seasonLabel: '2026-27', salary: 18_000_000, status: 'guaranteed' },
      { seasonStartYear: 2027, seasonLabel: '2027-28', salary: 0, status: 'UFA' },
    ];

    const baseline = analyzeOffseasonOptionDecisions({
      team: okc,
      currentSeasonStartYear: 2026,
      cba: CBA,
      capGrowthRatePct: 7,
    });

    expect(baseline.targetSeasonStartYear).toBe(2027);
    expect(baseline.targetCba.salaryCap).toBe(nextCba.salaryCap);
    expect(baseline.teamOptions.some((o) => o.playerId === pTo.id)).toBe(true);
    expect(baseline.expiringRfas.some((r) => r.playerId === pRfa.id)).toBe(true);
    expect(baseline.expiringUfas.some((u) => u.playerId === pUfa.id)).toBe(true);

    // 2) TO 거절 + RFA QO 철회 + UFA 버드권 포기 시뮬레이션
    const simulated = analyzeOffseasonOptionDecisions({
      team: okc,
      currentSeasonStartYear: 2026,
      cba: CBA,
      capGrowthRatePct: 7,
      previewToOverrides: { [pTo.id]: 'declined' },
      previewPreFaOverrides: {
        [pRfa.id]: 'decline_qo',
        [pUfa.id]: 'renounce',
      },
    });

    // TO 거절로 확정 연봉 $17M 감소
    expect(simulated.projectedActivePayroll).toBe(baseline.projectedActivePayroll - 17_000_000);
    // UFA 버드권 포기 + RFA QO 철회로 캡 홀드 대폭 축소
    expect(simulated.activeCapHoldsTotal).toBeLessThan(baseline.activeCapHoldsTotal);
    expect(simulated.totalCapCharge).toBeLessThan(baseline.totalCapCharge);
    expect(simulated.capSavedByDecisions).toBeGreaterThanOrEqual(17_000_000);

    // 3) 5단계 오프시즌 타임라인 활성화 단계 확인
    const postDraftTimeline = getOffseasonTimelineStages({
      seasonStartYear: 2026,
      offseason: {
        draftYear: 2027,
        stage: 'udfa_tw',
        draftOrder: [],
        pickSlots: [],
        currentPickIdx: 60,
        availableProspects: [],
        selections: [],
        activeTradeOffers: [],
        udfaSignedIds: [],
        draftTradesCount: 0,
      },
      freeAgency: null,
      playoffsComplete: true,
    });
    expect(postDraftTimeline.stages).toHaveLength(5);
    expect(postDraftTimeline.activeIndex).toBe(1); // 6/29 옵션 · QO · 캡 홀드 마감
    expect(postDraftTimeline.stages[1].status).toBe('active');
    expect(postDraftTimeline.stages[0].status).toBe('done');
  });

  it('rolloverToNextSeason이 6/29 preFaDecisions(QO 철회 및 버드권 포기)를 7월 1일 FA 풀에 정확히 반영한다', () => {
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!;
    const std = okc.players.filter((p) => !p.isTwoWay);

    const rfaDecline = std[0];
    rfaDecline.age = 22;
    rfaDecline.salary = 7_500_000;
    rfaDecline.isExpiring = true;
    rfaDecline.contract = '1yr $7.5M RS (EXP)';
    rfaDecline.contractYears = [
      { seasonStartYear: 2026, seasonLabel: '2026-27', salary: 7_500_000, status: 'guaranteed' },
      { seasonStartYear: 2027, seasonLabel: '2027-28', salary: 0, status: 'RFA' },
    ];

    const ufaRenounce = std[1];
    ufaRenounce.age = 28;
    ufaRenounce.salary = 16_000_000;
    ufaRenounce.isExpiring = true;
    ufaRenounce.contract = '1yr $16.0M (EXP)';
    ufaRenounce.contractYears = [
      { seasonStartYear: 2026, seasonLabel: '2026-27', salary: 16_000_000, status: 'guaranteed' },
      { seasonStartYear: 2027, seasonLabel: '2027-28', salary: 0, status: 'UFA' },
    ];

    const preFaDecisions: PreFaDecisionMap = {
      [rfaDecline.id]: 'decline_qo',
      [ufaRenounce.id]: 'renounce',
    };

    const rolled = rolloverToNextSeason(teams, cloneFAs(), CBA, 2027, 7, {
      userTeamId: 'OKC',
      preFaDecisions,
    });

    const faDeclined = rolled.freeAgents.find((f) => f.id === `fa-2027-${rfaDecline.id}`);
    expect(faDeclined).toBeDefined();
    expect(faDeclined!.isRfa).toBe(false);
    expect(faDeclined!.qoExtended).toBe(false);
    expect(faDeclined!.renounced).toBe(false);
    expect(faDeclined!.capHold ?? 0).toBeGreaterThan(0);

    const faRenounced = rolled.freeAgents.find((f) => f.id === `fa-2027-${ufaRenounce.id}`);
    expect(faRenounced).toBeDefined();
    expect(faRenounced!.renounced).toBe(true);
    expect(faRenounced!.capHold).toBe(0);
    expect(faRenounced!.birdRights).toBe('none');
  });
});

describe('Phase 28 · AI 구단 자율 DPE/하드십/10일 영입 & 드래프트 나이트 AI-to-AI 픽 트레이드', () => {
  it('AI 구단이 시즌 아웃 부상에 DPE를 자율 신청·활용하고, 4명+ 부상 시 1월 5일 전에도 하드십 10일 긴급 영입을 실행하되 사용자 구단은 건드리지 않는다', () => {
    const teams = cloneTeams();
    const fas = cloneFAs();

    // 1) 사용자 구단(OKC)과 AI 구단(SAS)에 동일하게 4명 부상(하드십) 부여 + AI 구단(DEN)에 시즌 아웃 부상 + 14인 로스터 부여
    const okc = teams.find((t) => t.id === 'OKC')!;
    const sas = teams.find((t) => t.id === 'SAS')!;
    const den = teams.find((t) => t.id === 'DEN')!;

    // SAS: 표준 로스터 15인, 4명 장기 부상 → 12월(1월 5일 전) 하드십 16인 슬롯 개방!
    const sasStd = sas.players.filter((p) => !p.isTwoWay);
    while (sasStd.length > 15) {
      const rem = sasStd.pop()!;
      sas.players = sas.players.filter((p) => p.id !== rem.id);
    }
    for (let i = 0; i < 4; i++) {
      sasStd[i].injury = {
        team: sas.abbr,
        injury: '무릎 염좌',
        status: 'OUT',
        severity: 'long',
        gamesOut: 14,
      };
    }

    // OKC(사용자): 동일하게 4명 부상이지만 AI 자율 로직은 절대 건드리지 않아야 함
    const okcStd = okc.players.filter((p) => !p.isTwoWay);
    const okcBeforeCount = okc.players.length;
    for (let i = 0; i < 4; i++) {
      okcStd[i].injury = {
        team: okc.abbr,
        injury: '발목 염좌',
        status: 'OUT',
        severity: 'long',
        gamesOut: 12,
      };
    }

    // DEN(AI 컨텐더): 2nd Apron 미만 + 표준 14인 + 시즌 아웃 부상자 1명 → DPE 발급 & FA 영입!
    den.payroll = CBA.salaryCap + 12_000_000;
    den.hardCap = null;
    den.wins = 18;
    den.losses = 8;
    const denStd = den.players.filter((p) => !p.isTwoWay);
    while (denStd.length > 14) {
      const drop = denStd.pop()!;
      den.players = den.players.filter((p) => p.id !== drop.id);
    }
    denStd[0].salary = 28_000_000;
    denStd[0].injury = {
      team: den.abbr,
      injury: '전방십자인대 파열 (시즌 아웃)',
      status: 'OUT',
      severity: 'season',
      gamesOut: 62,
    };

    // 테스트용 적절한 FA 2명 보장 (DPE용 OVR 77, 10일 하드십용 OVR 75)
    const testFAs: FreeAgent[] = [
      {
        ...fas[0],
        id: 'fa-test-dpe-wing',
        name: '마커스 테스터 윙',
        pos: denStd[0].pos,
        age: 27,
        ovr: 78,
        askingSalary: 5_200_000,
      },
      {
        ...fas[0],
        id: 'fa-test-hardship-guard',
        name: '조던 콜업 가드',
        pos: sasStd[0].pos,
        age: 25,
        ovr: 75,
        askingSalary: CBA.vetMinCapHit,
      },
      ...fas,
    ];

    const res = processAiEmergencyRosterMoves({
      teams,
      freeAgents: testFAs,
      currentDate: '2026-12-12', // 1월 5일 이전! 일반 10일 불가, 하드십 + DPE만 합법
      seasonStartYear: 2026,
      cba: CBA,
      userTeamId: 'OKC',
      enforceSecondApron: true,
      maxSigningsPerTick: 4,
    });

    const nextOkc = res.teams.find((t) => t.id === 'OKC')!;
    const nextDen = res.teams.find((t) => t.id === 'DEN')!;
    const nextSas = res.teams.find((t) => t.id === 'SAS')!;

    // 사용자 구단은 100% 무변경
    expect(nextOkc.players.length).toBe(okcBeforeCount);
    expect(nextOkc.disabledPlayerException ?? null).toBeNull();

    // DEN: DPE 발급 + 즉시 활용 (used === true) + 1년 DPE 계약 영입
    expect(nextDen.disabledPlayerException).toBeTruthy();
    expect(nextDen.disabledPlayerException!.used).toBe(true);
    expect(nextDen.players.some((p) => p.contract === '1yr (DPE)')).toBe(true);

    // SAS: 12월(1/5 전) 하드십 발동으로 16인 임시 슬롯 10일 계약 체결
    const sasHardshipPlayer = nextSas.players.find((p) => p.tenDayContract?.isHardship);
    expect(sasHardshipPlayer).toBeDefined();
    expect(nextSas.tenDayHistory?.[sasHardshipPlayer!.name.trim().toLowerCase()]).toBe(1);

    // 뉴스룸 속보 생성 검증
    const news = generateEmergencyRosterNews({ season: '2026-27', events: res.events });
    expect(news.articles.length).toBeGreaterThanOrEqual(2);
    expect(news.socialPosts.length).toBeGreaterThanOrEqual(2);
  });

  it('드래프트 나이트 온더클락 AI 구단 간 실시간 픽 트레이드업이 CBA/Stepien 합법으로 체결되고 티커·픽 의무·뉴스를 기록하며 사용자 픽은 보존한다', () => {
    const teams = cloneTeams();
    // 모든 팀이 2028~2031 미래 1R/2R 픽을 정상 보유하도록 보장해 트레이드 탐색이 확실히 작동하게 검증
    for (const t of teams) {
      t.picks.firstRound['2028'] = 'Own 1R';
      t.picks.firstRound['2029'] = 'Own 1R';
      t.picks.firstRound['2030'] = 'Own 1R';
      t.picks.secondRound['2028'] = 'Own 2R';
      t.picks.secondRound['2029'] = 'Own 2R';
    }

    const off = runDraftLottery(teams, 2027, PROSPECTS);
    // 1라운드 #6 픽(currentPickIdx = 5)이 AI 소유가 되도록 세팅하고, #6..#14에 사용자 구단(OKC) 픽을 #10에 배치해 불변성 검증
    const userTeamId = 'OKC';
    const userSlotIdx = off.pickSlots.findIndex((s) => s.ownerTeamId === userTeamId);
    const userOriginalPickNumbers = off.pickSlots
      .filter((s) => s.ownerTeamId === userTeamId)
      .map((s) => s.pickNumber);

    // #6 픽 소유자가 OKC면 #7로 이동해 테스트
    const targetIdx = off.pickSlots[5].ownerTeamId === userTeamId ? 6 : 5;
    off.currentPickIdx = targetIdx;
    const sellerBefore = off.pickSlots[targetIdx].ownerTeamId;
    expect(sellerBefore).not.toBe(userTeamId);
    expect(userSlotIdx).toBeGreaterThanOrEqual(0);

    const res = maybeRunAiToAiDraftTrade({
      teams,
      userTeamId,
      offseason: off,
      cba: CBA,
      date: '2027-06-24',
      season: '2026-27',
      seasonStartYear: 2026,
      forceChance: 1,
    });

    expect(res.traded).toBe(true);
    expect(res.buyerTeam).toBeDefined();
    expect(res.sellerTeam).toBeDefined();
    expect(res.buyerTeam!.id).not.toBe(userTeamId);
    expect(res.sellerTeam!.id).toBe(sellerBefore);

    // 온더클락 픽 소유권이 트레이드업한 AI 구단으로 변경 + draftOrder 동기화 + 티커 등록
    const updatedSlot = res.offseason.pickSlots[targetIdx];
    expect(updatedSlot.ownerTeamId).toBe(res.buyerTeam!.id);
    expect(updatedSlot.viaNote).toContain('AI 당일 트레이드업');
    expect(res.offseason.draftOrder[targetIdx]).toBe(res.buyerTeam!.id);
    expect(res.offseason.draftTradesCount).toBe(1);
    expect(res.offseason.draftNightTrades?.length).toBe(1);
    expect(res.offseason.draftNightTrades![0].isAiOnly).toBe(true);
    expect(res.record?.isAiGenerated).toBe(true);

    // 사용자 구단(OKC) 픽은 단 한 장도 건드리지 않았는지 검증
    const userPicksAfter = res.offseason.pickSlots
      .filter((s) => s.ownerTeamId === userTeamId)
      .map((s) => s.pickNumber);
    expect(userPicksAfter).toEqual(userOriginalPickNumbers);

    // 드래프트 당일 AI 트레이드 뉴스 생성 검증
    const news = generateDraftNightAiTradeNews({
      season: '2026-27',
      date: '2027-06-24',
      draftYear: 2027,
      pickNumber: targetIdx + 1,
      buyerTeam: res.buyerTeam!,
      sellerTeam: res.sellerTeam!,
      buyerReceives: res.buyerReceives ?? [],
      sellerReceives: res.sellerReceives ?? [],
      targetHint: res.targetHint,
    });
    expect(news.articles).toHaveLength(1);
    expect(news.socialPosts).toHaveLength(1);
    expect(news.articles[0].headline).toContain(`#${targetIdx + 1}`);
  });
});
