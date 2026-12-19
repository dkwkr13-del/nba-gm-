import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type {
  DraftNightTradeProposal,
  FreeAgent,
  LeagueDataFile,
  Player,
  Team,
  WaiverWireEntry,
} from '../../types/game';
import {
  canSignTenDayContract,
  computeDpeAmount,
  computeTenDaySalary,
  evaluateDpeApplication,
  getActiveDpe,
  getTeamHardshipStatus,
  getTenDayPlayerKey,
  processExpiredTenDayContracts,
  pruneExpiredDpeOnTeams,
} from '../cba/cbaRulesEngine';
import { canClaimWaiverPlayer } from '../ai/deadlineMarketEngine';
import {
  analyzeDraftTierCliff,
  applyDraftNightTrade,
  evaluateDraftNightTradeAI,
  findDraftTradeUpPackages,
  generateAiTradeDownOffers,
  generateDraftModalCounterOffer,
  generateDraftTradeDownCounterOffer,
  getFutureTradablePicksForDraftNight,
  validateDraftNightTrade,
} from '../schedule-draft/draftTradeEngine';
import { rolloverToNextSeason, runDraftLottery } from '../schedule-draft/offseasonEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;
const CBA = leagueData.cba;
const PROSPECTS = leagueData.draft2027;

function cloneTeams(): Team[] {
  return structuredClone(leagueData.teams);
}

describe('Phase 27 · CBA 심화 3탄 (DPE 부상 예외 · 하드십 예외 · 10일 단기 계약)', () => {
  it('시즌 아웃 부상자에 대해 DPE 심사(50% vs Non-Tax MLE), 1/15 신청 마감, 2nd Apron 차단, 웨이버 흡수 및 3/10 만료를 정확히 적용한다', () => {
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!;
    const sas = teams.find((t) => t.id === 'SAS')!;
    sas.payroll = CBA.salaryCap + 10_000_000; // 오버캡, 1st Apron 미만

    // 1) 고액 주전 시즌 아웃 ($35M+ -> 50% > Non-Tax MLE이므로 Non-Tax MLE 상한 적용)
    const star = sas.players.find((p) => !p.isTwoWay && p.salary >= 32_000_000) ?? sas.players[0];
    star.salary = 36_000_000;
    star.injury = {
      team: sas.abbr,
      injury: '아킬레스건 파열 (시즌 아웃)',
      status: 'OUT',
      severity: 'season',
      gamesOut: 65,
    };
    expect(computeDpeAmount(star.salary, CBA)).toBe(CBA.nonTaxMle);

    const granted = evaluateDpeApplication({
      team: sas,
      injuredPlayerId: star.id,
      currentDate: '2026-12-10',
      seasonStartYear: 2026,
      cba: CBA,
    });
    expect(granted.approved).toBe(true);
    expect(granted.dpe?.amount).toBe(CBA.nonTaxMle);
    expect(granted.dpe?.expiresDate).toBe('2027-03-10');

    // 2) 1월 15일 마감 경과 후 신청 차단
    const lateApply = evaluateDpeApplication({
      team: sas,
      injuredPlayerId: star.id,
      currentDate: '2027-01-16',
      seasonStartYear: 2026,
      cba: CBA,
    });
    expect(lateApply.approved).toBe(false);
    expect(lateApply.reason).toContain('마감');

    // 3) 2nd Apron 초과 팀은 발급된 DPE 사용 차단
    sas.disabledPlayerException = granted.dpe!;
    const activeOk = getActiveDpe({
      team: sas,
      cba: CBA,
      currentDate: '2027-01-20',
      incomingSalary: 10_000_000,
    });
    expect(activeOk.usable).toBe(true);

    const secondApronBlocked = getActiveDpe({
      team: { ...sas, payroll: CBA.secondApron + 1_000_000 },
      cba: CBA,
      currentDate: '2027-01-20',
      incomingSalary: 10_000_000,
    });
    expect(secondApronBlocked.usable).toBe(false);
    expect(secondApronBlocked.reason).toContain('2nd Apron');

    // 4) 웨이버 클레임에서 DPE로 1년 만기 원계약($12.5M) 흡수 가능 (다년 계약은 불가)
    sas.tradeExceptions = []; // TPE 없이 순수 DPE 흡수만 검증
    const stdSas = sas.players.filter((p) => !p.isTwoWay);
    if (stdSas.length >= 15) {
      sas.players = sas.players.filter((p) => p.id !== stdSas[stdSas.length - 1].id);
    }
    const waivedExp: WaiverWireEntry = {
      id: 'wv-dpe-exp',
      player: { ...okc.players[3], salary: 12_500_000, isTwoWay: false, isExpiring: true },
      waivedByTeamId: 'OKC',
      waivedByAbbr: 'OKC',
      waivedDate: '2027-01-25',
      expiresDate: '2027-01-27',
      originalSalary: 12_500_000,
      reason: 'waived',
      status: 'on_waivers',
      claimTeamIds: [],
    };
    const claimExp = canClaimWaiverPlayer(sas, waivedExp, CBA, '2027-01-25', 2026);
    expect(claimExp.eligible).toBe(true);
    expect(claimExp.usedDpe).toBe(true);

    const waivedMulti: WaiverWireEntry = {
      ...waivedExp,
      id: 'wv-dpe-multi',
      player: { ...waivedExp.player, isExpiring: false },
    };
    const claimMulti = canClaimWaiverPlayer(sas, waivedMulti, CBA, '2027-01-25', 2026);
    expect(claimMulti.eligible).toBe(false);

    // 5) 3월 10일 도달 시 미사용 DPE 자동 만료 처리
    const pruned = pruneExpiredDpeOnTeams(teams, '2027-03-10', 'SAS');
    const sasAfter = pruned.teams.find((t) => t.id === 'SAS')!;
    expect(sasAfter.disabledPlayerException?.used).toBe(true);
    expect(pruned.logs.some((l) => l.message.includes('DPE 만료'))).toBe(true);
  });

  it('하드십(부상자 4명+) 시 1월 5일 이전 및 15인 초과(16인) 긴급 10일 계약을 허용하고, 동일 선수 2회 상한·만료 복귀·오프시즌 초기화를 검증한다', () => {
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!;
    const stdPlayers = okc.players.filter((p) => !p.isTwoWay);
    expect(stdPlayers.length).toBe(15);

    // 1) 정상 상태 + 1월 5일 이전(11월 20일): 10일 계약 불가
    for (const p of stdPlayers) p.injury = null;
    const beforeJan5Blocked = canSignTenDayContract({
      team: okc,
      faName: 'Emergency Guard',
      currentDate: '2026-11-20',
      seasonStartYear: 2026,
      cba: CBA,
    });
    expect(beforeJan5Blocked.eligible).toBe(false);
    expect(beforeJan5Blocked.reason).toContain('1월 5일');

    // 2) 표준 로스터 4명 이상 3G+ 부상 발생 -> 하드십 발동(16인 임시 슬롯 개방 & 1월 5일 이전 조기 허용!)
    for (let i = 0; i < 4; i++) {
      stdPlayers[i].injury = {
        team: 'OKC',
        injury: '발목 염좌',
        status: 'OUT',
        severity: 'managed',
        gamesOut: 6,
      };
    }
    const hardship = getTeamHardshipStatus(okc);
    expect(hardship.active).toBe(true);
    expect(hardship.maxStandardRoster).toBe(16);

    const hardshipCheck = canSignTenDayContract({
      team: okc,
      faName: 'Emergency Guard',
      currentDate: '2026-11-20',
      seasonStartYear: 2026,
      cba: CBA,
    });
    expect(hardshipCheck.eligible).toBe(true);
    expect(hardshipCheck.isHardship).toBe(true);
    expect(hardshipCheck.nextStint).toBe(1);
    expect(hardshipCheck.proratedSalary).toBe(computeTenDaySalary(CBA));
    expect(hardshipCheck.expiresDate).toBe('2026-11-30');

    // 3) 동일 선수 2회 소진 시 3차 10일 계약 엄격 차단
    okc.tenDayHistory = { [getTenDayPlayerKey('Emergency Guard')]: 2 };
    const thirdBlocked = canSignTenDayContract({
      team: okc,
      faName: 'Emergency Guard',
      currentDate: '2027-01-20',
      seasonStartYear: 2026,
      cba: CBA,
    });
    expect(thirdBlocked.eligible).toBe(false);
    expect(thirdBlocked.reason).toContain('2회 한도 소진');

    // 4) 10일 계약 만료일 도달 시 자동 FA 복귀 & 인박스 알림 발행
    const tempPlayer: Player = {
      ...structuredClone(stdPlayers[14]),
      id: 'okc-10d-temp',
      name: 'Emergency Guard',
      salary: hardshipCheck.proratedSalary,
      injury: null,
      tenDayContract: {
        signedDate: '2026-11-20',
        expiresDate: '2026-11-30',
        stintNumber: 1,
        isHardship: true,
        proratedSalary: hardshipCheck.proratedSalary,
        gamesPlayedOnDeal: 3,
      },
    };
    okc.players.push(tempPlayer);
    const initialFAs: FreeAgent[] = [];
    const expRes = processExpiredTenDayContracts({
      teams,
      freeAgents: initialFAs,
      currentDate: '2026-11-30',
      cba: CBA,
      userTeamId: 'OKC',
    });
    const okcAfter = expRes.teams.find((t) => t.id === 'OKC')!;
    expect(okcAfter.players.some((p) => p.id === 'okc-10d-temp')).toBe(false);
    expect(expRes.freeAgents.some((f) => f.name === 'Emergency Guard')).toBe(true);
    expect(expRes.inboxMessages.length).toBe(1);

    // 5) 시즌 롤오버 시 tenDayHistory 및 disabledPlayerException 초기화
    const rolled = rolloverToNextSeason(expRes.teams, [], CBA, 2027);
    const rolledOkc = rolled.teams.find((t) => t.id === 'OKC')!;
    expect(rolledOkc.disabledPlayerException).toBeNull();
    expect(rolledOkc.tenDayHistory).toEqual({});
  });
});

describe('Phase 27 · 드래프트 나이트 실시간 픽 트레이드업 · 트레이드다운 워룸', () => {
  it('티어 절벽 레이더가 잔여 티어 분포와 마감 임박 경고를 공개 빅보드 기준으로 산출한다', () => {
    const cliff = analyzeDraftTierCliff(PROSPECTS.filter((p) => p.rank >= 4));
    expect(cliff.tier1Remaining).toBe(2); // rank 4, 5 남음
    expect(cliff.cliffTone).toBe('red');
    expect(cliff.cliffWarning).toContain('티어 1 마감 임박');
    expect(cliff.topAvailable.length).toBe(4);
    expect(cliff.topAvailable[0].rank).toBe(4);
  });

  it('드래프트 나이트 미래 1R 스왑 권리가 스텝이언 룰을 통과하고 StructuredPickObligation에 정확히 기록된다', () => {
    const teams = cloneTeams();
    const off = runDraftLottery(teams, 2027, PROSPECTS);
    // OKC에 #5 픽, SAS에 #9 픽을 명시 배치
    off.pickSlots[4].ownerTeamId = 'OKC';
    off.pickSlots[8].ownerTeamId = 'SAS';
    off.draftOrder = off.pickSlots.map((s) => s.ownerTeamId);
    off.currentPickIdx = 4; // #5 온더클락

    const sasFuture1Rs = getFutureTradablePicksForDraftNight(
      teams.find((t) => t.id === 'SAS')!,
      2027
    ).filter((p) => p.round === '1R');
    expect(sasFuture1Rs.length).toBeGreaterThanOrEqual(2);

    // 연속 연도 1R 2장 중 1장은 Top-10 보호, 1장은 스왑 권리 -> 스텝이언 룰 합법!
    const prop: DraftNightTradeProposal = {
      partnerTeamId: 'SAS',
      userGivePickNumbers: [5],
      partnerGivePickNumbers: [9],
      userGiveFuturePicks: [],
      partnerGiveFuturePicks: [
        { ...sasFuture1Rs[0], protection: 'top10' },
        { ...sasFuture1Rs[1], isSwap: true },
      ],
      userGivePlayerIds: [],
      partnerGivePlayerIds: [],
    };
    const valid = validateDraftNightTrade({
      teams,
      userTeamId: 'OKC',
      offseason: off,
      proposal: prop,
      cba: CBA,
      seasonStartYear: 2026,
    });
    expect(valid.valid).toBe(true);

    const applied = applyDraftNightTrade({
      teams,
      userTeamId: 'OKC',
      offseason: off,
      proposal: prop,
      cba: CBA,
      date: '2027-06-24',
      season: '2026-27',
      seasonStartYear: 2026,
    });
    const sasAfter = applied.teams.find((t) => t.id === 'SAS')!;
    const obs = sasAfter.picks.obligations ?? [];
    expect(obs.some((o) => o.kind === 'conveyance' && o.protection === 'top10' && o.recipientTeamId === 'OKC')).toBe(true);
    expect(obs.some((o) => o.kind === 'swap' && o.recipientTeamId === 'OKC')).toBe(true);
    expect(applied.record.summary[0].receivedPicks.some((s) => s.includes('Top-10 보호'))).toBe(true);
    expect(applied.record.summary[0].receivedPicks.some((s) => s.includes('스왑 권리'))).toBe(true);
  });

  it('사용자 온더클락 트레이드다운 오퍼 생성 + 보호 조건 역제안 + 타 구단 온더클락 트레이드업 탐색기 및 모달 AI 역제안이 모두 CBA·AI 검증을 통과한다', () => {
    const teams = cloneTeams();
    const off = runDraftLottery(teams, 2027, PROSPECTS);

    // 1) 사용자(OKC) #5 온더클락 -> AI 트레이드다운 오퍼 + 보호 조건 역제안 검증
    off.pickSlots[4].ownerTeamId = 'OKC';
    off.draftOrder = off.pickSlots.map((s) => s.ownerTeamId);
    off.currentPickIdx = 4;

    const downOffers = generateAiTradeDownOffers({
      teams,
      userTeamId: 'OKC',
      offseason: off,
      cba: CBA,
      seasonStartYear: 2026,
    });
    expect(downOffers.length).toBeGreaterThan(0);

    const counterDown = generateDraftTradeDownCounterOffer({
      teams,
      userTeamId: 'OKC',
      offseason: off,
      offer: downOffers[0],
      cba: CBA,
      seasonStartYear: 2026,
    });
    expect(counterDown.offer.countered).toBe(true);
    if (counterDown.improved) {
      expect(counterDown.offer.valueRatio).toBeGreaterThan(downOffers[0].valueRatio);
    }

    // 2) 타 구단(WAS) #8 온더클락 & OKC #14 보유 -> 트레이드업 즉시 탐색기 검증
    off.pickSlots[7].ownerTeamId = 'WAS';
    off.pickSlots[13].ownerTeamId = 'OKC';
    off.draftOrder = off.pickSlots.map((s) => s.ownerTeamId);
    off.currentPickIdx = 7;

    const upPackages = findDraftTradeUpPackages({
      teams,
      userTeamId: 'OKC',
      offseason: off,
      targetPickNumber: 8,
      cba: CBA,
      seasonStartYear: 2026,
      maxResults: 4,
    });
    expect(upPackages.length).toBeGreaterThan(0);
    for (const pkg of upPackages) {
      const v = validateDraftNightTrade({
        teams,
        userTeamId: 'OKC',
        offseason: off,
        proposal: pkg.proposal,
        cba: CBA,
        seasonStartYear: 2026,
      });
      const e = evaluateDraftNightTradeAI({
        teams,
        userTeamId: 'OKC',
        offseason: off,
        proposal: pkg.proposal,
        seasonStartYear: 2026,
      });
      expect(v.valid).toBe(true);
      expect(e.accepted).toBe(true);
    }

    // 3) 모달에서 #14 단독으로 #8 트레이드업 제안(AI 거절) -> generateDraftModalCounterOffer가 최소 보호 픽/스왑 역제안 산출
    const lowballUp: DraftNightTradeProposal = {
      partnerTeamId: 'WAS',
      userGivePickNumbers: [14],
      partnerGivePickNumbers: [8],
      userGiveFuturePicks: [],
      partnerGiveFuturePicks: [],
      userGivePlayerIds: [],
      partnerGivePlayerIds: [],
    };
    const modalCounter = generateDraftModalCounterOffer({
      teams,
      userTeamId: 'OKC',
      offseason: off,
      proposal: lowballUp,
      cba: CBA,
      seasonStartYear: 2026,
    });
    expect(modalCounter.found).toBe(true);
    expect(modalCounter.addedLabels.length).toBeGreaterThan(0);
    const cv = validateDraftNightTrade({
      teams,
      userTeamId: 'OKC',
      offseason: off,
      proposal: modalCounter.proposal!,
      cba: CBA,
      seasonStartYear: 2026,
    });
    const ce = evaluateDraftNightTradeAI({
      teams,
      userTeamId: 'OKC',
      offseason: off,
      proposal: modalCounter.proposal!,
      seasonStartYear: 2026,
    });
    expect(cv.valid).toBe(true);
    expect(ce.accepted).toBe(true);
  });
});
