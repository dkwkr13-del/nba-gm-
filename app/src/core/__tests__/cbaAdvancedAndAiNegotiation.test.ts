import { describe, expect, it } from 'vitest';
import leagueData from '../../data/leagueData.json';
import type {
  BuyoutCandidate,
  CBAConfig,
  MultiTeamTradeProposal,
  Player,
  Team,
  TradedPlayerException,
  WaiverWireEntry,
} from '../../types/game';
import {
  findMultiTeamTradeProposals,
  generateAiCounterOfferForProposal,
} from '../ai/aiTradeEngine';
import {
  addCalendarDays,
  canTeamUseTpe,
  computeWaiveDeadCap,
  createTradeException,
  findBestTpeForAbsorption,
  getActiveTeamTpes,
  isPlayerNonGuaranteed,
  isTwoWayRegularSeasonEligible,
  processJan10GuaranteeDeadline,
  pruneExpiredTpesOnTeams,
  TWO_WAY_REGULAR_SEASON_LIMIT,
} from '../cba/cbaRulesEngine';
import { canClaimWaiverPlayer, canSignBuyoutPlayer } from '../ai/deadlineMarketEngine';
import { createLiveMatchSession } from '../match/liveMatchEngine';
import { getAvailableRotation } from '../match/matchEngine';
import { rolloverToNextSeason } from '../schedule-draft/offseasonEngine';
import {
  applyMultiTeamTrade,
  evaluateMultiTeamTradeAI,
  validateMultiTeamTradeCBA,
} from '../cba/tradeEngine';

const cba = leagueData.cba as CBAConfig;

function cloneTeams(): Team[] {
  return structuredClone(leagueData.teams) as unknown as Team[];
}

function makeFakeTwoWayPlayer(id: string, gamesPlayed: number): Player {
  const base = structuredClone((leagueData.teams as unknown as Team[])[0].players[0]);
  return {
    ...base,
    id,
    name: `TwoWay Prospect ${gamesPlayed}G`,
    ovr: 86,
    salary: 600_000,
    isTwoWay: true,
    twoWayGamesPlayed: gamesPlayed,
    injury: null,
  };
}

describe('Phase 26 · CBA 심화 2탄 (TPE · 바이아웃 에이프런 · 투웨이 50경기 · 1월 10일 비보장)', () => {
  it('TPE 생성(1년 만료), 단독 흡수, 소비 및 1st/2nd Apron 제한을 정확히 적용한다', () => {
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!;
    const sas = teams.find((t) => t.id === 'SAS')!;

    // 1) OKC 초기 시드 TPE 확인: 2026 당해 시즌 $8.2M + 2025 직전 시즌 $5.1M
    const okcTpes = getActiveTeamTpes(okc, '2026-11-15');
    expect(okcTpes.length).toBe(2);
    const curYearTpe = okcTpes.find((t) => t.createdSeasonStartYear === 2026)!;
    const priorYearTpe = okcTpes.find((t) => t.createdSeasonStartYear === 2025)!;
    expect(curYearTpe.amount).toBe(8_200_000);
    expect(priorYearTpe.amount).toBe(5_100_000);

    // 2) OKC는 1st Apron 초과 / 2nd Apron 미만 -> 직전 시즌 TPE는 차단, 당해 시즌 TPE는 2nd Apron 잔여 한도 내 허용
    expect(okc.payroll).toBeGreaterThanOrEqual(cba.firstApron);
    expect(okc.payroll).toBeLessThan(cba.secondApron);

    const priorChk = canTeamUseTpe({
      team: okc,
      tpe: priorYearTpe,
      cba,
      currentDate: '2026-11-15',
      currentSeasonStartYear: 2026,
      incomingSalary: 3_000_000,
    });
    expect(priorChk.usable).toBe(false);
    expect(priorChk.reason).toContain('1st Apron');

    const curChkOk = canTeamUseTpe({
      team: okc,
      tpe: curYearTpe,
      cba,
      currentDate: '2026-11-15',
      currentSeasonStartYear: 2026,
      incomingSalary: 3_000_000,
    });
    expect(curChkOk.usable).toBe(true);

    // 2nd Apron 초과 시 모든 TPE 차단
    const secondApronTeam = { ...okc, payroll: cba.secondApron + 2_000_000 };
    const secChk = canTeamUseTpe({
      team: secondApronTeam,
      tpe: curYearTpe,
      cba,
      currentDate: '2026-11-15',
      currentSeasonStartYear: 2026,
      incomingSalary: 2_000_000,
    });
    expect(secChk.usable).toBe(false);
    expect(secChk.reason).toContain('2nd Apron');

    // 3) SAS(오버캡 미만 또는 1st Apron 미만, $11.4M TPE 보유)에서 순수 TPE 단독 흡수 및 차감 + 송출 팀 신규 1년 TPE 생성 검증
    sas.payroll = cba.salaryCap + 10_000_000; // 오버캡, 1st Apron 미만
    // 로스터 공간 확보
    const stdSas = sas.players.filter((p) => !p.isTwoWay);
    if (stdSas.length >= 15) {
      const dropId = stdSas[stdSas.length - 1].id;
      sas.players = sas.players.filter((p) => p.id !== dropId);
    }

    const okcBench = okc.players.find(
      (p) => !p.isTwoWay && p.salary >= 4_000_000 && p.salary <= 9_000_000 && !p.contract.toUpperCase().includes('NTC')
    )!;
    expect(okcBench).toBeTruthy();

    const map = new Map(teams.map((t) => [t.id, t]));
    const tradeDate = '2026-12-20';
    const tpeProposal: MultiTeamTradeProposal = {
      teamIds: ['OKC', 'SAS'],
      playerTransfers: [{ playerId: okcBench.id, fromTeamId: 'OKC', toTeamId: 'SAS' }],
      pickTransfers: [
        {
          year: '2028',
          round: '2R',
          fromTeamId: 'SAS',
          toTeamId: 'OKC',
          desc: 'Own',
        },
      ],
    };

    const cbaRes = validateMultiTeamTradeCBA(map, tpeProposal, cba, tradeDate, 2026);
    expect(cbaRes.valid).toBe(true);
    expect(cbaRes.perTeam.SAS.usedTpeId).toBe('tpe-init-sas-2026');
    expect(cbaRes.perTeam.OKC.createdTpeAmount).toBe(okcBench.salary);

    const applied = applyMultiTeamTrade(teams, tpeProposal, tradeDate, '2026-27', false, cba);
    const nextSas = applied.teams.find((t) => t.id === 'SAS')!;
    const nextOkc = applied.teams.find((t) => t.id === 'OKC')!;

    // SAS의 $11.4M TPE가 정확히 okcBench.salary만큼 차감
    const sasRemaining = getActiveTeamTpes(nextSas, tradeDate).find((t) => t.id === 'tpe-init-sas-2026');
    expect(sasRemaining?.amount).toBe(11_400_000 - okcBench.salary);

    // OKC는 1년 유효(2027-12-20 만료) 신규 TPE 생성
    const okcCreated = getActiveTeamTpes(nextOkc, tradeDate).find(
      (t) => t.createdDate === tradeDate && t.amount === okcBench.salary
    );
    expect(okcCreated).toBeTruthy();
    expect(okcCreated?.expiresDate).toBe(addCalendarDays(tradeDate, 365));

    // 4) 만료일 경과 시 pruneExpiredTpesOnTeams가 TPE를 자동 제거하고 로그를 남긴다
    const expiredDate = addCalendarDays(tradeDate, 366);
    const pruned = pruneExpiredTpesOnTeams(applied.teams, expiredDate, 'OKC');
    const okcAfterPrune = pruned.teams.find((t) => t.id === 'OKC')!;
    expect(getActiveTeamTpes(okcAfterPrune, expiredDate).length).toBe(0);
    expect(pruned.logs.some((l) => l.message.includes('TPE') && l.message.includes('만료'))).toBe(true);
  });

  it('웨이버 클레임에서 캡 스페이스가 없어도 유효 TPE로 원계약을 흡수할 수 있다', () => {
    const teams = cloneTeams();
    const sas = teams.find((t) => t.id === 'SAS')!;
    const okc = teams.find((t) => t.id === 'OKC')!;
    sas.payroll = cba.salaryCap + 12_000_000; // 캡 스페이스 0, 1st Apron 미만
    const stdSas = sas.players.filter((p) => !p.isTwoWay);
    if (stdSas.length >= 15) {
      sas.players = sas.players.filter((p) => p.id !== stdSas[stdSas.length - 1].id);
    }

    const waivedPlayer = { ...okc.players[4], salary: 6_500_000, isTwoWay: false };
    const entry: WaiverWireEntry = {
      id: 'waiver-test-1',
      player: waivedPlayer,
      waivedByTeamId: 'OKC',
      waivedByAbbr: 'OKC',
      waivedDate: '2026-12-10',
      expiresDate: '2026-12-12',
      originalSalary: 6_500_000,
      reason: 'waived',
      status: 'on_waivers',
      claimTeamIds: [],
    };

    const claimCheck = canClaimWaiverPlayer(sas, entry, cba, '2026-12-10', 2026);
    expect(claimCheck.eligible).toBe(true);
    expect(claimCheck.usedTpeId).toBe('tpe-init-sas-2026');
    expect(claimCheck.method).toContain('TPE');
  });

  it('바이아웃 마켓에서 1st/2nd Apron 초과 구단은 Non-Tax MLE 초과 직전 연봉 선수 영입이 차단된다', () => {
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!; // 1st Apron 초과
    const det = teams.find((t) => t.id === 'DET')!; // 1st Apron 미만

    // 로스터 슬롯 확보
    for (const t of [okc, det]) {
      const std = t.players.filter((p) => !p.isTwoWay);
      if (std.length >= 15) {
        t.players = t.players.filter((p) => p.id !== std[std.length - 1].id);
      }
    }
    det.payroll = cba.salaryCap + 5_000_000; // 1st Apron 미만 보장

    const samplePlayer = structuredClone(teams[2].players[2]);
    const highSalCandidate: BuyoutCandidate = {
      id: 'buyout-high',
      player: { ...samplePlayer, salary: 22_000_000 },
      prevTeamId: teams[2].id,
      prevTeamAbbr: teams[2].abbr,
      previousSalary: 22_000_000, // > nonTaxMle ($15.04M)
      forgivenAmount: 2_000_000,
      buyoutDate: '2027-02-12',
      playoffEligible: true,
      interestTeamIds: ['OKC', 'DET'],
      status: 'available',
    };
    const lowSalCandidate: BuyoutCandidate = {
      ...highSalCandidate,
      id: 'buyout-low',
      previousSalary: 10_000_000, // <= nonTaxMle
    };

    const okcBlocked = canSignBuyoutPlayer(okc, highSalCandidate, cba, '2027-02-15', 2026);
    expect(okcBlocked.eligible).toBe(false);
    expect(okcBlocked.apronBlocked).toBe(true);

    const okcAllowedLow = canSignBuyoutPlayer(okc, lowSalCandidate, cba, '2027-02-15', 2026);
    expect(okcAllowedLow.eligible).toBe(true);
    expect(okcAllowedLow.apronBlocked).toBe(false);

    const detAllowedHigh = canSignBuyoutPlayer(det, highSalCandidate, cba, '2027-02-15', 2026);
    expect(detAllowedHigh.eligible).toBe(true);
    expect(detAllowedHigh.apronBlocked).toBe(false);
  });

  it('투웨이(Two-Way) 선수는 정규시즌 50경기 상한 도달 시 시뮬레이션 및 라이브 로테이션에서 자동 제외되고 오프시즌에 초기화된다', () => {
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!;
    const lal = teams.find((t) => t.id === 'LAL')!;

    const eligibleTw = makeFakeTwoWayPlayer('tw-49g', 49);
    const cappedTw = makeFakeTwoWayPlayer('tw-50g', TWO_WAY_REGULAR_SEASON_LIMIT);

    expect(isTwoWayRegularSeasonEligible(eligibleTw)).toBe(true);
    expect(isTwoWayRegularSeasonEligible(cappedTw)).toBe(false);

    okc.players = [...okc.players.filter((p) => !p.isTwoWay).slice(0, 8), eligibleTw, cappedTw];

    // 1) 시뮬레이션 경기 엔진 로테이션
    const simRot = getAvailableRotation(okc, false, false);
    expect(simRot.some((p) => p.id === 'tw-49g')).toBe(true);
    expect(simRot.some((p) => p.id === 'tw-50g')).toBe(false);

    // 2) 플레이오프에서는 투웨이 전원 출전 불가
    const poRot = getAvailableRotation(okc, false, true);
    expect(poRot.some((p) => p.isTwoWay)).toBe(false);

    // 3) 라이브 경기 엔진 로테이션
    const session = createLiveMatchSession({
      mode: 'schedule',
      gameId: 'test-live-tw',
      date: '2027-02-20',
      isPreseason: false,
      isPlayoff: false,
      countsForStandings: true,
      homeTeam: okc,
      awayTeam: lal,
      userTeamId: 'OKC',
    });
    const allLiveHomeIds = session.homePlayers.map((p) => p.playerId);
    expect(allLiveHomeIds).toContain('tw-49g');
    expect(allLiveHomeIds).not.toContain('tw-50g');

    // 4) 시즌 롤오버(2027-07-01) 시 twoWayGamesPlayed = 0 초기화 및 만료 TPE 정리
    const expiredTpe: TradedPlayerException = createTradeException({
      teamId: 'OKC',
      amount: 4_000_000,
      createdDate: '2026-06-20',
      seasonStartYear: 2025,
      sourcePlayerName: 'ExpiredTest',
    });
    const activeTpe: TradedPlayerException = createTradeException({
      teamId: 'OKC',
      amount: 6_000_000,
      createdDate: '2026-12-15',
      seasonStartYear: 2026,
      sourcePlayerName: 'ActiveTest',
    });
    okc.tradeExceptions = [expiredTpe, activeTpe];
    const rolled = rolloverToNextSeason(teams, [], cba, 2027);
    const rolledOkc = rolled.teams.find((t) => t.id === 'OKC')!;
    const rolledCappedTw = rolledOkc.players.find((p) => p.id === 'tw-50g');
    if (rolledCappedTw) {
      expect(rolledCappedTw.twoWayGamesPlayed).toBe(0);
    }
    expect((rolledOkc.tradeExceptions ?? []).some((t) => t.sourcePlayerName === 'ExpiredTest')).toBe(false);
    expect((rolledOkc.tradeExceptions ?? []).some((t) => t.sourcePlayerName === 'ActiveTest')).toBe(true);
  });

  it('1월 10일 비보장 계약 마감 전 조기 웨이브 시 일할 데드캡만 부과하고 1월 5일 예고 / 1월 10일 일괄 보장을 처리한다', () => {
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!;
    const kenrich = okc.players.find((p) => p.name.includes('Kenrich Williams'))!;
    expect(kenrich).toBeTruthy();

    // 1) 1월 10일 전(12월 20일): 비보장 판정 & 웨이브 시 실질 캡 절감 발생
    expect(isPlayerNonGuaranteed(kenrich, '2026-12-20', 2026, cba)).toBe(true);
    const quoteBefore = computeWaiveDeadCap(kenrich, '2026-12-20', 2026, cba);
    expect(quoteBefore.isNonGuaranteedWaive).toBe(true);
    expect(quoteBefore.deadCap).toBeLessThan(kenrich.salary);
    expect(quoteBefore.capSaved).toBeGreaterThan(0);
    expect(quoteBefore.deadCap + quoteBefore.capSaved).toBe(kenrich.salary);

    // 2) 1월 10일 도달 후: 전액 보장 판정 & 절감액 0
    expect(isPlayerNonGuaranteed(kenrich, '2027-01-10', 2026, cba)).toBe(false);
    const quoteAfter = computeWaiveDeadCap(kenrich, '2027-01-10', 2026, cba);
    expect(quoteAfter.isNonGuaranteedWaive).toBe(false);
    expect(quoteAfter.deadCap).toBe(kenrich.salary);
    expect(quoteAfter.capSaved).toBe(0);

    // 3) 1월 5일 D-5 인박스 예고 트리거
    const noticeRes = processJan10GuaranteeDeadline({
      teams,
      prevDate: '2027-01-04',
      nextDate: '2027-01-05',
      seasonStartYear: 2026,
      cba,
      userTeamId: 'OKC',
      jan10NoticeSent: false,
      jan10LockedDone: false,
    });
    expect(noticeRes.jan10NoticeSent).toBe(true);
    expect(noticeRes.jan10LockedDone).toBe(false);
    expect(noticeRes.inboxMessages.length).toBe(1);
    expect(noticeRes.inboxMessages[0].subject).toContain('1월 10일');

    // 4) 1월 10일 일괄 전액 보장 확정
    const lockRes = processJan10GuaranteeDeadline({
      teams: noticeRes.teams,
      prevDate: '2027-01-09',
      nextDate: '2027-01-10',
      seasonStartYear: 2026,
      cba,
      userTeamId: 'OKC',
      jan10NoticeSent: true,
      jan10LockedDone: false,
    });
    expect(lockRes.jan10LockedDone).toBe(true);
    const lockedKenrich = lockRes.teams
      .find((t) => t.id === 'OKC')!
      .players.find((p) => p.id === kenrich.id)!;
    expect(lockedKenrich.isNonGuaranteed).toBe(false);
    expect(lockedKenrich.guaranteedAmount).toBe(kenrich.salary);
    expect(lockRes.logs.some((l) => l.message.includes('1월 10일'))).toBe(true);
  });
});

describe('Phase 26 · AI 단장 픽 보호/스왑 역제안 협상 & 다자간 트레이드 파인더', () => {
  it('AI 단장이 가치 부족으로 거절한 딜에 대해 CBA 합법·즉시 승인 가능한 보호 픽/스왑 역제안을 산출한다', () => {
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!;
    const tradeDate = '2026-12-20';
    const teamsMap = new Map(teams.map((t) => [t.id, t]));

    // OKC가 연봉은 맞지만 가치가 소폭 부족한 1:1 딜을 탐색하여 AI 역제안 엔진 검증
    let rejectedBase: MultiTeamTradeProposal | null = null;
    const okcSenders = okc.players.filter(
      (p) => !p.isTwoWay && p.salary >= 5_000_000 && p.salary <= 20_000_000 && !p.contract.toUpperCase().includes('NTC')
    );

    outer: for (const partner of teams) {
      if (partner.id === 'OKC') continue;
      for (const target of partner.players) {
        if (target.isTwoWay || target.contract.toUpperCase().includes('NTC') || target.ovr < 75 || target.ovr > 84) continue;
        for (const sender of okcSenders) {
          if (sender.ovr >= target.ovr) continue;
          const prop: MultiTeamTradeProposal = {
            teamIds: ['OKC', partner.id],
            playerTransfers: [
              { playerId: sender.id, fromTeamId: 'OKC', toTeamId: partner.id },
              { playerId: target.id, fromTeamId: partner.id, toTeamId: 'OKC' },
            ],
            pickTransfers: [],
          };
          const cbaOk = validateMultiTeamTradeCBA(teamsMap, prop, cba, tradeDate, 2026);
          if (!cbaOk.valid) continue;
          const ev = evaluateMultiTeamTradeAI(teamsMap, prop, 'OKC', teams, tradeDate, 2026, 'realistic', cba);
          if (!ev.allAccepted && ev.evaluations[0].ratio >= 0.6) {
            const counter = generateAiCounterOfferForProposal({
              teams,
              userTeamId: 'OKC',
              proposal: prop,
              cba,
              currentDate: tradeDate,
              seasonStartYear: 2026,
              tradeDifficulty: 'realistic',
            });
            if (counter.found && counter.addedPicks.length > 0) {
              rejectedBase = prop;
              // 역제안 검증: CBA 합법 + AI 전원 승인!
              const counterCba = validateMultiTeamTradeCBA(
                teamsMap,
                counter.counterProposal!,
                cba,
                tradeDate,
                2026
              );
              const counterAi = evaluateMultiTeamTradeAI(
                teamsMap,
                counter.counterProposal!,
                'OKC',
                teams,
                tradeDate,
                2026,
                'realistic',
                cba
              );
              expect(counterCba.valid).toBe(true);
              expect(counterAi.allAccepted).toBe(true);
              expect(counter.gmQuote.length).toBeGreaterThan(10);
              expect(counter.addedPicks.every((pk) => pk.fromTeamId === 'OKC')).toBe(true);
              break outer;
            }
          }
        }
      }
    }

    expect(rejectedBase).not.toBeNull();
  });

  it('다자간 트레이드 파인더가 acquire(TPE 흡수·2팀·3팀) 및 shop 모드에서 CBA·AI 동시 통과 패키지를 탐색한다', () => {
    const teams = cloneTeams();
    const sas = teams.find((t) => t.id === 'SAS')!;
    const tradeDate = '2026-12-20';
    sas.payroll = cba.salaryCap + 8_000_000; // TPE $11.4M 보유, 오버캡·1st Apron 미만
    const stdSas = sas.players.filter((p) => !p.isTwoWay);
    if (stdSas.length >= 15) {
      sas.players = sas.players.filter((p) => p.id !== stdSas[stdSas.length - 1].id);
    }

    // 1) Acquire 모드: $4M~$9M 연봉대 로테이션 자원 탐색 -> TPE 흡수 또는 2팀/3팀 딜 도출 확인
    const targetTeam = teams.find((t) => t.id !== 'SAS' && t.players.some((p) => !p.isTwoWay && p.salary >= 4_500_000 && p.salary <= 9_500_000 && p.ovr >= 74 && p.ovr <= 82))!;
    const targetPlayer = targetTeam.players.find(
      (p) => !p.isTwoWay && p.salary >= 4_500_000 && p.salary <= 9_500_000 && p.ovr >= 74 && p.ovr <= 82
    )!;
    expect(targetPlayer).toBeTruthy();

    const matchedTpe = findBestTpeForAbsorption({
      team: sas,
      incomingSalary: targetPlayer.salary,
      outgoingSalary: 0,
      cba,
      currentDate: tradeDate,
      currentSeasonStartYear: 2026,
    });
    expect(matchedTpe).not.toBeNull();

    const acquireResults = findMultiTeamTradeProposals({
      teams,
      userTeamId: 'SAS',
      mode: 'acquire',
      targetPlayerId: targetPlayer.id,
      targetTeamId: targetTeam.id,
      cba,
      currentDate: tradeDate,
      seasonStartYear: 2026,
      tradeDifficulty: 'realistic',
      maxResults: 6,
    });
    expect(acquireResults.length).toBeGreaterThan(0);

    const teamsMap = new Map(teams.map((t) => [t.id, t]));
    for (const r of acquireResults) {
      const c = validateMultiTeamTradeCBA(teamsMap, r.proposal, cba, tradeDate, 2026);
      const a = evaluateMultiTeamTradeAI(teamsMap, r.proposal, 'SAS', teams, tradeDate, 2026, 'realistic', cba);
      expect(c.valid).toBe(true);
      expect(a.allAccepted).toBe(true);
    }

    // 2) Shop 모드: OKC 로테이션 선수를 리그에 매각 탐색 -> CBA·AI 통과 오퍼 반환
    const okc = teams.find((t) => t.id === 'OKC')!;
    const shopCandidate = okc.players.find(
      (p) => !p.isTwoWay && !p.contract.toUpperCase().includes('NTC') && p.ovr >= 75 && p.ovr <= 84 && p.salary <= 22_000_000
    )!;
    expect(shopCandidate).toBeTruthy();

    const shopResults = findMultiTeamTradeProposals({
      teams,
      userTeamId: 'OKC',
      mode: 'shop',
      targetPlayerId: shopCandidate.id,
      cba,
      currentDate: tradeDate,
      seasonStartYear: 2026,
      tradeDifficulty: 'realistic',
      maxResults: 6,
    });
    expect(shopResults.length).toBeGreaterThan(0);
    for (const r of shopResults) {
      const c = validateMultiTeamTradeCBA(teamsMap, r.proposal, cba, tradeDate, 2026);
      const a = evaluateMultiTeamTradeAI(teamsMap, r.proposal, 'OKC', teams, tradeDate, 2026, 'realistic', cba);
      expect(c.valid).toBe(true);
      expect(a.allAccepted).toBe(true);
    }
  });
});
