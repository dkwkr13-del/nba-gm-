/**
 * Phase 25 · NBA 현실성 4대 핵심 패치 통합 검증 테스트
 *
 * 1) 농구 구조 & 전술-로스터 정합성 (스페이싱 · 핸들러 · 볼호그 중복 · 림수비 · 전술 적합도)
 * 2) 2023~26 CBA 정밀 패치 (12/15·1/15·60일 합산·연장 6개월 락 · 실제 4년 중 3년 리피터 사치세 ·
 *    2nd Apron 7년 픽 동결/30순위 강등/해제 · Two-Way 플레이오프 출전 불가)
 * 3) 공식 연차(YOS) · 65경기×20분 어워드 규정 · 로즈 룰(30%) · 슈퍼맥스 DVPE(35%)
 * 4) 2028+ 드래프트 픽 보호(Top-4/Top-10/로터리) 이관·이월·2R 전환 & 픽 스왑 일반화 + 스텝이언 예외
 */
import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type {
  CBAConfig,
  DraftPickSlot,
  LeagueDataFile,
  MultiTeamTradeProposal,
  Player,
  PlayerSeasonStats,
  Team,
} from '../../types/game';
import { applySeasonAwardsToPlayers, computeSeasonAwards } from '../analytics/awardsEngine';
import { computeBusinessProjection, createInitialBusinessState } from '../cba/businessEngine';
import {
  addCalendarDays,
  advanceTeamCbaHistoryOnRollover,
  buildAcquiredAggregationRestriction,
  buildExtensionTradeRestriction,
  buildFaTradeRestriction,
  countTaxpayerSeasonsLast4,
  evaluatePlayerMaxTier,
  getActiveTradeRestriction,
  getMinQualifyingAwardGames,
  getPlayerYos,
  getQualifyingAwardGames,
  isRepeaterTaxpayer,
} from '../cba/cbaRulesEngine';
import { applyExtensionSigning, evaluateExtensionEligibility } from '../cba/contractEngine';
import { finalizeFaSigningOnState, getPlayerMaxSalary } from '../cba/freeAgencyEngine';
import {
  evaluateDefenseTacticFit,
  evaluateLineupStructureAndTactics,
  evaluateOffenseTacticFit,
} from '../match/lineupStructureEngine';
import { createLiveMatchSession } from '../match/liveMatchEngine';
import { getAvailableRotation } from '../match/matchEngine';
import { generateFutureDraftClass, rolloverToNextSeason, runDraftLottery } from '../schedule-draft/offseasonEngine';
import {
  applyRolloverObligationsToTeams,
  applySecondApronPickDrops,
  computePickValueMultiplier,
  createStructuredPickObligation,
  resolveStructuredPickObligations,
} from '../cba/pickProtectionEngine';
import { applyMultiTeamTrade, validateMultiTeamTradeCBA } from '../cba/tradeEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;
const CBA: CBAConfig = leagueData.cba;

function cloneTeams(): Team[] {
  return structuredClone(leagueData.teams);
}

function makePlayer(overrides: Partial<Player> & { id: string }): Player {
  return {
    name: overrides.name ?? overrides.id,
    pos: overrides.pos ?? 'SF',
    age: overrides.age ?? 25,
    contract: overrides.contract ?? '2yr',
    salary: overrides.salary ?? 12_000_000,
    isTwoWay: overrides.isTwoWay ?? false,
    isExpiring: overrides.isExpiring ?? false,
    draft: overrides.draft ?? '2021 R1 #12',
    ovr: overrides.ovr ?? 82,
    ratings: overrides.ratings ?? { off: 82, def: 80, sht: 82, ply: 76, ath: 80, iq: 80 },
    injury: overrides.injury ?? null,
    ...overrides,
  };
}

describe('Phase 25 · Patch 1: 농구 구조 & 전술-로스터 정합성', () => {
  it('깨진 로스터(센터 5명 / 논슈터 4명 / 핸들러 0명 / 볼호그 3명)는 정상 밸런스 로스터 대비 큰 구조 감점을 받는다', () => {
    const balanced: Player[] = [
      makePlayer({
        id: 'pg',
        pos: 'PG',
        ovr: 85,
        ratings: { off: 84, def: 78, sht: 85, ply: 86, ath: 82, iq: 84 },
        hiddenProfile: {
          tendencies: {
            shotRim: 45, shotClose: 38, shotMid: 35, shotThree: 62, shotPost: 10,
            drive: 55, pullUp: 48, catchAndShoot: 58, stepBack: 42, drawFoul: 50,
            touches: 64, passOut: 62, pickAndRoll: 68, transition: 55,
            contestShot: 55, passInterception: 52, onBallSteal: 50, crashGlass: 35,
          },
          potential: 87, workEthic: 75, durability: 80, clutch: 75, injuryProneArea: 'none', peakAge: 28, declineSlope: 1.0,
        },
      }),
      makePlayer({ id: 'sg', pos: 'SG', ovr: 83, ratings: { off: 82, def: 80, sht: 86, ply: 74, ath: 81, iq: 80 } }),
      makePlayer({ id: 'sf', pos: 'SF', ovr: 82, ratings: { off: 80, def: 82, sht: 82, ply: 72, ath: 82, iq: 80 } }),
      makePlayer({ id: 'pf', pos: 'PF', ovr: 81, ratings: { off: 79, def: 82, sht: 79, ply: 70, ath: 80, iq: 79 } }),
      makePlayer({ id: 'c', pos: 'C', ovr: 82, ratings: { off: 78, def: 86, sht: 60, ply: 65, ath: 76, iq: 78 } }),
    ];

    const fiveCenters: Player[] = Array.from({ length: 5 }, (_, i) =>
      makePlayer({
        id: `c-${i}`,
        pos: 'C',
        ovr: 84,
        ratings: { off: 82, def: 84, sht: 52, ply: 55, ath: 72, iq: 74 },
      })
    );

    const threeBallHogs: Player[] = [
      ...balanced.slice(0, 2),
      ...[0, 1, 2].map((i) =>
        makePlayer({
          id: `hog-${i}`,
          pos: i === 2 ? 'PF' : 'SG',
          ovr: 83,
          ratings: { off: 85, def: 72, sht: 80, ply: 68, ath: 82, iq: 72 },
          hiddenProfile: {
            tendencies: {
              shotRim: 60, shotClose: 48, shotMid: 65, shotThree: 58, shotPost: 25,
              drive: 64, pullUp: 72, catchAndShoot: 30, stepBack: 62, drawFoul: 60,
              touches: 82, passOut: 24, pickAndRoll: 55, transition: 50,
              contestShot: 42, passInterception: 40, onBallSteal: 44, crashGlass: 35,
            },
            potential: 85, workEthic: 60, durability: 78, clutch: 68, injuryProneArea: 'none', peakAge: 28, declineSlope: 1.0,
          },
        })
      ),
    ];

    const diagBal = evaluateLineupStructureAndTactics(balanced, { offense: 'balanced', defense: 'man', pace: 'normal' });
    const diagFiveC = evaluateLineupStructureAndTactics(fiveCenters, { offense: 'balanced', defense: 'man', pace: 'normal' });
    const diagHogs = evaluateLineupStructureAndTactics(threeBallHogs, { offense: 'balanced', defense: 'man', pace: 'normal' });

    expect(diagBal.warnings.length).toBe(0);
    expect(diagBal.structureOffDelta).toBeGreaterThanOrEqual(0);

    // 센터 5명: 논슈터 5명 + 핸들러 0명 + 순수 빅맨 5명 → 막대한 OFF/DEF 감점
    expect(diagFiveC.pureBigCount5).toBe(5);
    expect(diagFiveC.nonShooterCount5).toBe(5);
    expect(diagFiveC.primaryHandlerCount5).toBe(0);
    expect(diagFiveC.structureOffDelta).toBeLessThan(-5.0);
    expect(diagFiveC.structureDefDelta).toBeLessThan(-2.5);

    // 볼호그 3명 중복 → 체감 수익 감소 감점
    expect(diagHogs.ballHogCount5).toBeGreaterThanOrEqual(3);
    expect(diagHogs.structureOffDelta).toBeLessThan(-2.5);
  });

  it('전술 적합도: Pace & Space는 슈팅 로스터에 보너스, 논슈터 로스터엔 역효과; Drop은 림수비 없으면 역효과', () => {
    const shooters = [
      makePlayer({ id: 's1', pos: 'PG', ratings: { off: 84, def: 78, sht: 88, ply: 84, ath: 84, iq: 82 } }),
      makePlayer({ id: 's2', pos: 'SG', ratings: { off: 82, def: 79, sht: 89, ply: 74, ath: 82, iq: 80 } }),
      makePlayer({ id: 's3', pos: 'SF', ratings: { off: 81, def: 81, sht: 85, ply: 74, ath: 83, iq: 80 } }),
      makePlayer({ id: 's4', pos: 'PF', ratings: { off: 80, def: 80, sht: 84, ply: 72, ath: 80, iq: 79 } }),
      makePlayer({ id: 's5', pos: 'C', ratings: { off: 79, def: 85, sht: 81, ply: 70, ath: 76, iq: 80 } }),
    ];
    const bricks = [
      makePlayer({ id: 'b1', pos: 'PG', ratings: { off: 78, def: 76, sht: 60, ply: 80, ath: 76, iq: 74 } }),
      makePlayer({ id: 'b2', pos: 'SG', ratings: { off: 76, def: 75, sht: 58, ply: 70, ath: 75, iq: 72 } }),
      makePlayer({ id: 'b3', pos: 'SF', ratings: { off: 75, def: 74, sht: 57, ply: 68, ath: 74, iq: 72 } }),
      makePlayer({ id: 'b4', pos: 'PF', ratings: { off: 76, def: 72, sht: 55, ply: 65, ath: 72, iq: 71 } }),
      makePlayer({ id: 'b5', pos: 'C', ratings: { off: 78, def: 74, sht: 50, ply: 60, ath: 70, iq: 72 } }),
    ];
    const fiveSmallGuards = Array.from({ length: 5 }, (_, i) =>
      makePlayer({ id: `g-${i}`, pos: 'PG', ratings: { off: 80, def: 70, sht: 82, ply: 80, ath: 80, iq: 78 } })
    );

    const psGood = evaluateOffenseTacticFit(shooters, 'pace_space');
    const psBad = evaluateOffenseTacticFit(bricks, 'pace_space');
    expect(psGood.offDelta).toBeGreaterThan(0.8);
    expect(psBad.offDelta).toBeLessThan(-0.8);

    const dropGood = evaluateDefenseTacticFit(shooters, 'drop');
    const dropBad = evaluateDefenseTacticFit(fiveSmallGuards, 'drop');
    expect(dropGood.defDelta).toBeGreaterThan(0.3);
    expect(dropBad.defDelta).toBeLessThan(-0.8);
  });

  it('실제 2026-27 NBA 30개 구단은 극단적 붕괴 없이 현실적 구조 보정 범위 내에 분포한다', () => {
    const teams = cloneTeams();
    let avgOff = 0;
    for (const t of teams) {
      const rot = getAvailableRotation(t, false, false);
      const d = evaluateLineupStructureAndTactics(rot, t.tactics);
      avgOff += d.structureOffDelta;
      expect(d.structureOffDelta).toBeGreaterThan(-4.5);
      expect(d.structureOffDelta).toBeLessThan(2.0);
    }
    const meanOff = avgOff / teams.length;
    expect(meanOff).toBeGreaterThan(-0.8);
    expect(meanOff).toBeLessThan(0.9);
  });
});

describe('Phase 25 · Patch 2: 2023~26 CBA 정밀 패치', () => {
  it('신규 FA 12월 15일 락 · 버드권 20%+ 1월 15일 락 · 트레이드 60일 합산 금지(단독은 허용) · 연장 6개월 락을 정확히 강제한다', () => {
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!;
    const sas = teams.find((t) => t.id === 'SAS')!;

    // 1) FA Dec 15 lock
    const decLock = buildFaTradeRestriction({
      signedDate: '2026-07-06',
      seasonStartYear: 2026,
      exceptionUsed: 'non_tax_mle',
      newSalary: 14_000_000,
      teamOverCap: true,
    });
    expect(decLock.untilDate).toBe('2026-12-15');
    expect(getActiveTradeRestriction({ tradeRestriction: decLock }, '2026-11-20')).not.toBeNull();
    expect(getActiveTradeRestriction({ tradeRestriction: decLock }, '2026-12-15')).toBeNull();

    // 2) Bird 20%+ raise Jan 15 lock
    const janLock = buildFaTradeRestriction({
      signedDate: '2026-07-06',
      seasonStartYear: 2026,
      exceptionUsed: 'full_bird',
      prevSalary: 15_000_000,
      newSalary: 20_000_000,
      teamOverCap: true,
    });
    expect(janLock.kind).toBe('bird_jan15');
    expect(janLock.untilDate).toBe('2027-01-15');
    expect(getActiveTradeRestriction({ tradeRestriction: janLock }, '2026-12-20')).not.toBeNull();
    expect(getActiveTradeRestriction({ tradeRestriction: janLock }, '2027-01-15')).toBeNull();

    // 3) 60-day aggregation lock: solo trade ALLOWED, 2-player package BLOCKED
    const aggPlayer = makePlayer({
      id: 'agg-test-1',
      name: 'Agg Locked Wing',
      salary: 10_000_000,
      tradeRestriction: buildAcquiredAggregationRestriction('2026-11-01'),
    });
    const companion = makePlayer({ id: 'agg-test-2', name: 'Companion Guard', salary: 5_000_000 });
    const counter1 = makePlayer({ id: 'sas-ret-1', name: 'SAS Match 1', salary: 10_000_000 });
    const counter2 = makePlayer({ id: 'sas-ret-2', name: 'SAS Match 2', salary: 15_000_000 });

    const okcBase12 = okc.players.filter((p) => !p.isTwoWay).slice(0, 12);
    const sasBase12 = sas.players.filter((p) => !p.isTwoWay).slice(0, 12);
    const okcMod: Team = { ...okc, payroll: 165_000_000, hardCap: null, players: [aggPlayer, companion, ...okcBase12] };
    const sasMod: Team = { ...sas, payroll: 155_000_000, hardCap: null, players: [counter1, counter2, ...sasBase12] };
    const tMap = new Map<string, Team>([
      [okcMod.id, okcMod],
      [sasMod.id, sasMod],
    ]);

    const soloProposal: MultiTeamTradeProposal = {
      teamIds: ['OKC', 'SAS'],
      playerTransfers: [
        { playerId: 'agg-test-1', fromTeamId: 'OKC', toTeamId: 'SAS' },
        { playerId: 'sas-ret-1', fromTeamId: 'SAS', toTeamId: 'OKC' },
      ],
      pickTransfers: [],
    };
    const soloCheck = validateMultiTeamTradeCBA(tMap, soloProposal, CBA, '2026-12-01', 2026);
    expect(soloCheck.valid).toBe(true);

    const aggProposal: MultiTeamTradeProposal = {
      teamIds: ['OKC', 'SAS'],
      playerTransfers: [
        { playerId: 'agg-test-1', fromTeamId: 'OKC', toTeamId: 'SAS' },
        { playerId: 'agg-test-2', fromTeamId: 'OKC', toTeamId: 'SAS' },
        { playerId: 'sas-ret-2', fromTeamId: 'SAS', toTeamId: 'OKC' },
      ],
      pickTransfers: [],
    };
    const aggCheck = validateMultiTeamTradeCBA(tMap, aggProposal, CBA, '2026-12-01', 2026);
    expect(aggCheck.valid).toBe(false);
    expect(aggCheck.reasons.some((v) => v.includes('60일 합산 제한'))).toBe(true);

    // 4) 6-month extension lock
    const extLock = buildExtensionTradeRestriction('2026-10-15');
    expect(extLock.untilDate).toBe(addCalendarDays('2026-10-15', 180));
    const extPlayer = makePlayer({ id: 'ext-locked', name: 'Extended Vet', salary: 15_000_000, tradeRestriction: extLock });
    const okcExt: Team = { ...okc, payroll: 165_000_000, hardCap: null, players: [extPlayer, ...okcBase12] };
    const tMapExt = new Map<string, Team>([
      [okcExt.id, okcExt],
      [sasMod.id, sasMod],
    ]);
    const extCheck = validateMultiTeamTradeCBA(
      tMapExt,
      {
        teamIds: ['OKC', 'SAS'],
        playerTransfers: [
          { playerId: 'ext-locked', fromTeamId: 'OKC', toTeamId: 'SAS' },
          { playerId: 'sas-ret-2', fromTeamId: 'SAS', toTeamId: 'OKC' },
        ],
        pickTransfers: [],
      },
      CBA,
      '2027-01-10',
      2026
    );
    expect(extCheck.valid).toBe(false);
    expect(extCheck.reasons.some((v) => v.includes('사전 연장'))).toBe(true);
  });

  it('실제 4년 중 3년 리피터 사치세를 적용한다 (BOS 리피터 O · OKC는 2nd Apron 초과여도 최근 1년 납부라 리피터 X)', () => {
    const teams = cloneTeams();
    const bos = teams.find((t) => t.id === 'BOS')!;
    const okc = teams.find((t) => t.id === 'OKC')!;

    expect(countTaxpayerSeasonsLast4(bos, 2026)).toBe(4);
    expect(isRepeaterTaxpayer(bos, 2026)).toBe(true);
    expect(countTaxpayerSeasonsLast4(okc, 2026)).toBe(1);
    expect(isRepeaterTaxpayer(okc, 2026)).toBe(false);

    // 동일한 초고액 페이롤(2nd Apron 초과)을 주더라도 BOS만 리피터 세율이 부과되어야 함
    const highPayroll = CBA.secondApron + 15_000_000;
    const bosHigh = { ...bos, payroll: highPayroll };
    const okcHigh = { ...okc, payroll: highPayroll };
    const bizBos = createInitialBusinessState(bosHigh);
    const bizOkc = createInitialBusinessState(okcHigh);

    const projBos = computeBusinessProjection(bosHigh, bizBos, CBA, 2026);
    const projOkc = computeBusinessProjection(okcHigh, bizOkc, CBA, 2026);

    expect(projBos.isRepeaterTaxpayer).toBe(true);
    expect(projOkc.isRepeaterTaxpayer).toBe(false);
    expect(projBos.luxuryTaxBill).toBeGreaterThan(projOkc.luxuryTaxBill);
  });

  it('2nd Apron 7년 뒤 1R 픽 자동 동결 → 5년 중 3회 초과 시 #30 강등 확정 및 드래프트 로터리 반영 → 4년 중 3회 미만 시 해제', () => {
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!;

    // 1) 2026 시즌 2nd Apron 초과 → 2033 1R 자동 동결
    const over2ndOkc: Team = { ...okc, payroll: CBA.secondApron + 5_000_000 };
    const r26 = advanceTeamCbaHistoryOnRollover({ team: over2ndOkc, endingSeasonStartYear: 2026, cba: CBA });
    expect(r26.cbaHistory.frozenFirstRoundPicks?.some((f) => f.year === 2033 && !f.movedToEndOfFirstRound)).toBe(true);
    expect(r26.firstRound['2033']).toContain('Frozen');

    // 2) 2027·2028 연속 2nd Apron 초과(5년 중 3회 도달) → 2033 1R 30순위 강등 확정
    const okc27: Team = { ...over2ndOkc, cbaHistory: r26.cbaHistory, picks: { ...okc.picks, firstRound: r26.firstRound } };
    const r27 = advanceTeamCbaHistoryOnRollover({ team: okc27, endingSeasonStartYear: 2027, cba: CBA });
    const okc28: Team = { ...over2ndOkc, cbaHistory: r27.cbaHistory, picks: { ...okc.picks, firstRound: r27.firstRound } };
    const r28 = advanceTeamCbaHistoryOnRollover({ team: okc28, endingSeasonStartYear: 2028, cba: CBA });

    const droppedEntry = r28.cbaHistory.frozenFirstRoundPicks?.find((f) => f.year === 2033);
    expect(droppedEntry?.movedToEndOfFirstRound).toBe(true);
    expect(r28.firstRound['2033']).toContain('30순위 강등');

    // 3) 드래프트 로터리에서 2033년 OKC 픽이 1순위였더라도 #30(최하위)으로 강등됨
    const slots: DraftPickSlot[] = teams.map((t, idx) => ({
      pickNumber: idx + 1,
      round: 1,
      originalTeamId: t.id,
      ownerTeamId: t.id,
    }));
    const okcSlotIdx = slots.findIndex((s) => s.originalTeamId === 'OKC');
    // OKC를 #1 자리에 배치
    const swapTmp = slots[0];
    slots[0] = { ...slots[okcSlotIdx], pickNumber: 1 };
    slots[okcSlotIdx] = { ...swapTmp, pickNumber: okcSlotIdx + 1 };

    const teamsWithDrop = teams.map((t) =>
      t.id === 'OKC' ? { ...t, cbaHistory: r28.cbaHistory } : t
    );
    const afterDrop = applySecondApronPickDrops({ slots, teams: teamsWithDrop, draftYear: 2033 });
    const okcFinal = afterDrop.slots.find((s) => s.round === 1 && s.originalTeamId === 'OKC');
    expect(okcFinal?.pickNumber).toBe(30);
    expect(afterDrop.logs.length).toBe(1);

    // 4) 반대로 2026 동결 후 2027~2030 모두 2nd Apron 미만 유지 → 2030 시즌 종료 시 2033 픽 동결 해제
    let cleanTeam: Team = {
      ...okc,
      payroll: CBA.salaryCap,
      cbaHistory: r26.cbaHistory,
      picks: { ...okc.picks, firstRound: r26.firstRound },
    };
    let unfreezeLogs: string[] = [];
    for (const yr of [2027, 2028, 2029, 2030]) {
      const res = advanceTeamCbaHistoryOnRollover({ team: cleanTeam, endingSeasonStartYear: yr, cba: CBA });
      unfreezeLogs = [...unfreezeLogs, ...res.events];
      cleanTeam = { ...cleanTeam, cbaHistory: res.cbaHistory, picks: { ...cleanTeam.picks, firstRound: res.firstRound } };
    }
    expect(cleanTeam.cbaHistory?.frozenFirstRoundPicks?.some((f) => f.year === 2033)).toBe(false);
    expect(cleanTeam.picks.firstRound['2033']).not.toContain('Frozen');
    expect(unfreezeLogs.some((e) => e.includes('동결 해제'))).toBe(true);
  });

  it('투웨이(Two-Way) 계약 선수는 플레이오프 로테이션(일반/라이브 경기 엔진 모두)에서 자동 제외된다', () => {
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!;
    const sas = teams.find((t) => t.id === 'SAS')!;

    // 투웨이 초고OVR(99) 선수를 넣어도 플레이오프 로테이션에는 절대 포함되지 않아야 함
    const superTwoWay = makePlayer({
      id: 'tw-super-99',
      name: 'Super TwoWay Rookie',
      ovr: 99,
      isTwoWay: true,
      salary: 580_000,
    });
    const modOkc: Team = {
      ...okc,
      starterIds: ['tw-super-99', ...okc.players.slice(0, 4).map((p) => p.id)],
      players: [superTwoWay, ...okc.players],
    };

    const regRot = getAvailableRotation(modOkc, false, false);
    const poRot = getAvailableRotation(modOkc, false, true);
    expect(regRot.some((p) => p.id === 'tw-super-99')).toBe(true);
    expect(poRot.some((p) => p.id === 'tw-super-99')).toBe(false);

    const livePo = createLiveMatchSession({
      mode: 'playoff',
      gameId: 'po-tw-test',
      date: '2027-04-20',
      isPreseason: false,
      isPlayoff: true,
      countsForStandings: false,
      homeTeam: modOkc,
      awayTeam: sas,
      userTeamId: 'OKC',
    });
    expect(livePo.homePlayers.some((p) => p.playerId === 'tw-super-99')).toBe(false);
  });
});

describe('Phase 25 · Patch 3: 공식 연차(YOS) · 65경기×20분 어워드 규정 · 로즈 룰 / 슈퍼맥스 DVPE', () => {
  it('getPlayerYos는 드래프트 연도, UDFA 데뷔 연도, 연차 필드를 정확히 계산한다', () => {
    expect(getPlayerYos({ age: 28, draft: '2018 R1 #11' }, 2026)).toBe(8);
    expect(getPlayerYos({ age: 25, draft: 'UDFA, debut 2022' }, 2026)).toBe(4);
    expect(getPlayerYos({ age: 20, draft: '2026 R1 #1' }, 2026)).toBe(0);
    expect(getPlayerYos({ age: 27, draft: 'Two-Way', yos: 5 }, 2026)).toBe(5);
  });

  it('65경기×20분 규정: 20분+ 63경기 + 15~19분 2경기는 자격 충족(65), 20분+ 62경기 + 15~19분 5경기는 탈락(64)이며 ROY/6MOY는 면제된다', () => {
    const baseStat: PlayerSeasonStats = {
      playerId: 'p1',
      name: 'Sample Star',
      pos: 'PG',
      teamId: 'OKC',
      gp: 70,
      min: 2200,
      pts: 2400,
      reb: 500,
      ast: 600,
      stl: 140,
      blk: 80,
      fgm: 850,
      fga: 1700,
      tpm: 200,
      tpa: 500,
      games20PlusMin: 63,
      games15to19Min: 2,
    };
    expect(getQualifyingAwardGames(baseStat)).toBe(65);
    expect(getQualifyingAwardGames({ ...baseStat, games20PlusMin: 62, games15to19Min: 5 })).toBe(64);
    expect(getMinQualifyingAwardGames(82)).toBe(65);

    const teams = cloneTeams();
    // 모든 팀 82경기 세팅
    for (const t of teams) {
      t.wins = t.id === 'OKC' ? 62 : t.id === 'BOS' ? 58 : 41;
      t.losses = 82 - t.wins;
    }
    const okc = teams.find((t) => t.id === 'OKC')!;
    const bos = teams.find((t) => t.id === 'BOS')!;
    const sga = okc.players[0];
    const tatum = bos.players[0];
    const rookie = okc.players.find((p) => p.age <= 21) ?? makePlayer({ id: 'rook-1', age: 20, draft: '2026 R1 #5', ovr: 79 });
    if (!okc.players.some((p) => p.id === rookie.id)) okc.players.push(rookie);

    const stats: Record<string, PlayerSeasonStats> = {
      // SGA: 40 PPG 괴물 스탯이지만 20분+ 60경기 + 15~19분 4경기(최대 2경기 인정 → 62경기 < 65) → MVP 탈락!
      [sga.id]: {
        playerId: sga.id,
        name: sga.name,
        pos: sga.pos,
        teamId: 'OKC',
        gp: 68,
        min: 1950,
        pts: 2720,
        reb: 450,
        ast: 520,
        stl: 140,
        blk: 70,
        fgm: 960,
        fga: 1820,
        tpm: 180,
        tpa: 450,
        games20PlusMin: 60,
        games15to19Min: 4,
      },
      // Tatum: 68경기 20분+ 출전 → MVP 수상!
      [tatum.id]: {
        playerId: tatum.id,
        name: tatum.name,
        pos: tatum.pos,
        teamId: 'BOS',
        gp: 72,
        min: 2520,
        pts: 2050,
        reb: 620,
        ast: 410,
        stl: 90,
        blk: 55,
        fgm: 710,
        fga: 1520,
        tpm: 230,
        tpa: 610,
        games20PlusMin: 68,
        games15to19Min: 2,
      },
      // 루키: 55경기 18분 출전(65G 미달이지만 ROY는 65G×20m 면제!) → ROY 수상 가능
      [rookie.id]: {
        playerId: rookie.id,
        name: rookie.name,
        pos: rookie.pos,
        teamId: 'OKC',
        gp: 55,
        min: 990,
        pts: 880,
        reb: 280,
        ast: 210,
        stl: 50,
        blk: 25,
        fgm: 320,
        fga: 700,
        tpm: 80,
        tpa: 220,
        games20PlusMin: 20,
        games15to19Min: 35,
      },
    };

    const awards = computeSeasonAwards(teams, stats, '2026-27', 2026);
    expect(awards.minQualifyingGames).toBe(65);
    expect(awards.mvp?.playerId).toBe(tatum.id);
    expect(awards.ineligibleStars?.some((s) => s.playerId === sga.id && s.qualifyingGames === 62)).toBe(true);
    expect(awards.roy?.playerId).toBe(rookie.id);

    // 수상 결과를 선수 accolades에 영구 반영하는 헬퍼 검증
    const teamsWithAwards = applySeasonAwardsToPlayers(teams, awards, 2026);
    const tatumAfter = teamsWithAwards.find((t) => t.id === 'BOS')!.players.find((p) => p.id === tatum.id)!;
    expect(tatumAfter.accolades?.some((a) => a.seasonStartYear === 2026 && a.type === 'mvp')).toBe(true);
  });

  it('연차·수상 기반 맥스 티어: 로즈 룰 30%(Wemby) · 홈그로운 DVPE 35%(SGA) · 타팀 이적 7~9년차 30% 상한 · 10년차+ 35%', () => {
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!;
    const sas = teams.find((t) => t.id === 'SAS')!;

    const sga = okc.players.find((p) => p.name === 'Shai Gilgeous-Alexander')!;
    const wemby = sas.players.find((p) => p.name === 'Victor Wembanyama')!;

    // Wemby (2023 드래프트 → 2026년 3년차, DPOY+All-NBA1 시드) → 로즈 룰 30%
    const wembyTier = evaluatePlayerMaxTier({
      player: wemby,
      cba: CBA,
      currentSeasonStartYear: 2026,
      teamId: 'SAS',
      isResigningWithCurrentTeam: true,
    });
    expect(wembyTier.yos).toBe(3);
    expect(wembyTier.roseRuleEligible).toBe(true);
    expect(wembyTier.maxCapPct).toBe(0.3);

    // SGA (2018 드래프트 → 2026년 8년차, MVP+All-NBA1, OKC 원소속) → 슈퍼맥스 DVPE 35%
    const sgaHome = evaluatePlayerMaxTier({
      player: sga,
      cba: CBA,
      currentSeasonStartYear: 2026,
      teamId: 'OKC',
      isResigningWithCurrentTeam: true,
    });
    expect(sgaHome.yos).toBe(8);
    expect(sgaHome.supermaxEligible).toBe(true);
    expect(sgaHome.maxCapPct).toBe(0.35);

    // SGA가 타 구단(LAL)과 FA 계약할 때는 DVPE 35% 불가 → 30% 상한!
    const sgaAway = evaluatePlayerMaxTier({
      player: sga,
      cba: CBA,
      currentSeasonStartYear: 2026,
      teamId: 'LAL',
      isResigningWithCurrentTeam: false,
    });
    expect(sgaAway.supermaxEligible).toBe(false);
    expect(sgaAway.maxCapPct).toBe(0.3);
    expect(getPlayerMaxSalary(sga, CBA, { currentSeasonStartYear: 2026, teamId: 'OKC', isResigningWithCurrentTeam: true })).toBe(
      Math.round(CBA.salaryCap * 0.35)
    );

    // 사전 연장 계약 체결 시 6개월 트레이드 락이 자동 부착되는지 검증
    const extTarget = makePlayer({
      id: 'ext-star',
      name: 'Anthony Edwards',
      age: 25,
      draft: '2020 R1 #1',
      contract: '1yr',
      isExpiring: true,
      salary: 45_000_000,
      ovr: 93,
      dvpeEligibleTeamId: 'MIN',
    });
    const min = teams.find((t) => t.id === 'MIN')!;
    const minWithStar: Team = { ...min, players: [extTarget, ...min.players.filter((p) => p.name !== 'Anthony Edwards')] };
    const elig = evaluateExtensionEligibility(extTarget, minWithStar, CBA, 2026);
    expect(elig.eligible).toBe(true);
    expect(elig.supermaxEligible).toBe(true); // 2027 시작 시 YOS=7 + All-NBA + MIN 홈그로운 → DVPE 35%!
    expect(elig.maxCapPct).toBe(0.35);

    const signed = applyExtensionSigning({
      team: minWithStar,
      playerId: 'ext-star',
      cba: CBA,
      currentSeasonStartYear: 2026,
      currentDate: '2026-10-20',
      season: '2026-27',
      offer: { years: 4, firstYearSalary: elig.maxFirstYearSalary, option: 'none', hasNtc: false },
      roll: 1,
    });
    expect(signed.accepted).toBe(true);
    const updatedStar = signed.team.players.find((p) => p.id === 'ext-star')!;
    expect(updatedStar.tradeRestriction?.kind).toBe('extension_6mo');
  });

  it('FA 계약 시 finalizeFaSigningOnState가 12월 15일/1월 15일 트레이드 락과 YOS를 자동 보존한다', () => {
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!;
    const fa = {
      id: 'fa-test-1',
      name: 'Test FA Wing',
      pos: 'SF',
      age: 26,
      prevTeam: 'OKC',
      ovr: 80,
      expectedDeal: '3yr / $45M',
      askingSalary: 14_000_000,
      draft: '2021 R1 #14',
      note: 'Test FA Wing',
      ratings: { off: 80, def: 80, sht: 82, ply: 74, ath: 80, iq: 78 },
      birdRightsTeamId: 'OKC',
      prevSalary: 10_000_000,
      yos: 5,
    };
    const res = finalizeFaSigningOnState({
      teams,
      freeAgents: [fa],
      freeAgency: {
        offseasonYear: 2026,
        currentDate: '2026-07-06',
        moratoriumEndDate: '2026-07-06',
        closingDate: '2026-07-30',
        isMoratorium: false,
        teamExceptions: {},
        offers: [],
        completedSignings: [],
      },
      offer: {
        id: 'off-1',
        faId: fa.id,
        teamId: okc.id,
        teamAbbr: okc.abbr,
        years: 3,
        firstYearSalary: 14_000_000,
        annualRaisePct: 0.08,
        totalValue: 45_000_000,
        option: 'none',
        hasNtc: false,
        exceptionUsed: 'full_bird',
        status: 'signed',
        submittedDate: '2026-07-06',
        interestScore: 88,
      },
      cba: CBA,
      date: '2026-07-06',
    });
    const signedP = res.teams.find((t) => t.id === 'OKC')!.players.find((p) => p.name === 'Test FA Wing')!;
    expect(signedP.yos).toBe(5);
    expect(signedP.tradeRestriction?.kind).toBe('bird_jan15'); // 10M → 14M (40% 인상 + Over Cap + Full Bird)
    expect(signedP.tradeRestriction?.untilDate).toBe('2027-01-15');
  });
});

describe('Phase 25 · Patch 4: 2028+ 드래프트 픽 보호 & 픽 스왑 일반화', () => {
  it('1라운드 픽 스왑은 스텝이언 룰을 위반하지 않으며, 보호/스왑 배수가 송출·수령 구단 전력에 비례해 산출된다', () => {
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!;
    const was = teams.find((t) => t.id === 'WAS')!;

    // WAS가 2028·2029 연속 1R 일반 송출 시 스텝이언 룰 위반, 2029를 픽 스왑으로 바꾸면 합법!
    const wasMod: Team = {
      ...was,
      payroll: 145_000_000,
      hardCap: null,
      picks: {
        ...was.picks,
        firstRound: { '2027': 'Own 1R', '2028': 'Own 1R', '2029': 'Own 1R', '2030': 'Own 1R' },
      },
    };
    const okcMod: Team = { ...okc, payroll: 160_000_000, hardCap: null };
    const tMap = new Map<string, Team>([
      [wasMod.id, wasMod],
      [okcMod.id, okcMod],
    ]);

    const pWas = makePlayer({ id: 'w-p1', salary: 8_000_000 });
    const pOkc = makePlayer({ id: 'o-p1', salary: 8_000_000 });
    wasMod.players = [pWas, ...wasMod.players.filter((p) => !p.isTwoWay).slice(0, 12)];
    okcMod.players = [pOkc, ...okcMod.players.filter((p) => !p.isTwoWay).slice(0, 12)];

    const illegalConsecutive: MultiTeamTradeProposal = {
      teamIds: ['WAS', 'OKC'],
      playerTransfers: [
        { playerId: 'w-p1', fromTeamId: 'WAS', toTeamId: 'OKC' },
        { playerId: 'o-p1', fromTeamId: 'OKC', toTeamId: 'WAS' },
      ],
      pickTransfers: [
        { year: '2028', round: '1R', desc: 'Own 1R', fromTeamId: 'WAS', toTeamId: 'OKC' },
        { year: '2029', round: '1R', desc: 'Own 1R', fromTeamId: 'WAS', toTeamId: 'OKC' },
      ],
    };
    const badCheck = validateMultiTeamTradeCBA(tMap, illegalConsecutive, CBA, '2026-12-20', 2026);
    expect(badCheck.valid).toBe(false);
    expect(badCheck.reasons.some((v) => v.includes('스텝이언'))).toBe(true);

    const legalWithSwap: MultiTeamTradeProposal = {
      ...illegalConsecutive,
      pickTransfers: [
        { year: '2028', round: '1R', desc: 'Own 1R', fromTeamId: 'WAS', toTeamId: 'OKC', protection: 'top4' },
        { year: '2029', round: '1R', desc: 'Own 1R', fromTeamId: 'WAS', toTeamId: 'OKC', isSwap: true },
      ],
    };
    const goodCheck = validateMultiTeamTradeCBA(tMap, legalWithSwap, CBA, '2026-12-20', 2026);
    expect(goodCheck.valid).toBe(true);

    // 트레이드 체결 시 StructuredPickObligation 2건(conveyance Top-4 + swap)이 WAS.picks.obligations에 저장됨
    const applied = applyMultiTeamTrade([wasMod, okcMod], legalWithSwap, '2026-12-20', '2026-27', false);
    const wasAfter = applied.teams.find((t) => t.id === 'WAS')!;
    const obs = wasAfter.picks.obligations ?? [];
    expect(obs.some((o) => o.year === 2028 && o.kind === 'conveyance' && o.protection === 'top4')).toBe(true);
    expect(obs.some((o) => o.year === 2029 && o.kind === 'swap')).toBe(true);
    // 영입된 선수에는 60일 합산 제한이 자동 부착됨
    const acquiredInOkc = applied.teams.find((t) => t.id === 'OKC')!.players.find((p) => p.id === 'w-p1')!;
    expect(acquiredInOkc.tradeRestriction?.kind).toBe('recent_trade_agg');
    expect(acquiredInOkc.tradeRestriction?.aggregationOnly).toBe(true);

    // 가치 배수: 약팀 비보호 1R > 약팀 Top-4 보호 1R > 약팀 로터리 보호 1R > 스왑
    const weakUnprot = computePickValueMultiplier({ round: '1R', protection: 'unprotected', senderTeam: was, receiverTeam: okc });
    const weakTop4 = computePickValueMultiplier({ round: '1R', protection: 'top4', senderTeam: was, receiverTeam: okc });
    const weakLot = computePickValueMultiplier({ round: '1R', protection: 'lottery', senderTeam: was, receiverTeam: okc });
    const swapWeakToStrong = computePickValueMultiplier({ round: '1R', isSwap: true, senderTeam: was, receiverTeam: okc });
    const swapStrongToWeak = computePickValueMultiplier({ round: '1R', isSwap: true, senderTeam: okc, receiverTeam: was });
    expect(weakUnprot).toBeGreaterThan(weakTop4);
    expect(weakTop4).toBeGreaterThan(weakLot);
    expect(swapWeakToStrong).toBeGreaterThan(swapStrongToWeak);
  });

  it('2028+ 로터리 추첨에서 보호 발동(이월/2R전환), 보호 해제 이관, 스왑 권리 행사가 모두 정확히 해석된다', () => {
    const teams = cloneTeams();
    const obTop4 = createStructuredPickObligation({
      year: 2028,
      round: '1R',
      originTeamId: 'WAS',
      recipientTeamId: 'OKC',
      protection: 'top4',
    });
    const obLotteryConvey = createStructuredPickObligation({
      year: 2028,
      round: '1R',
      originTeamId: 'BOS',
      recipientTeamId: 'SAS',
      protection: 'lottery',
    });
    const obSwap = createStructuredPickObligation({
      year: 2028,
      round: '1R',
      originTeamId: 'UTA',
      recipientTeamId: 'OKC',
      isSwap: true,
    });

    const modTeams = teams.map((t) => {
      if (t.id === 'WAS') return { ...t, picks: { ...t.picks, obligations: [obTop4] } };
      if (t.id === 'BOS') return { ...t, picks: { ...t.picks, obligations: [obLotteryConvey] } };
      if (t.id === 'UTA') return { ...t, picks: { ...t.picks, obligations: [obSwap] } };
      return t;
    });

    // 결정론적 슬롯 구성: WAS=#2(Top-4 발동!), UTA=#6(OKC #28보다 유리 → 스왑 행사!), BOS=#22(로터리 밖 → SAS로 이관!), OKC=#28
    const slots: DraftPickSlot[] = [
      { pickNumber: 2, round: 1, originalTeamId: 'WAS', ownerTeamId: 'WAS' },
      { pickNumber: 6, round: 1, originalTeamId: 'UTA', ownerTeamId: 'UTA' },
      { pickNumber: 22, round: 1, originalTeamId: 'BOS', ownerTeamId: 'BOS' },
      { pickNumber: 28, round: 1, originalTeamId: 'OKC', ownerTeamId: 'OKC' },
    ];

    const res = resolveStructuredPickObligations({ slots, teams: modTeams, draftYear: 2028 });

    // 1) WAS #2 Top-4 보호 발동 → WAS 유지 + 2029년 Top-4 보호로 이월
    expect(res.slots.find((s) => s.originalTeamId === 'WAS')?.ownerTeamId).toBe('WAS');
    expect(res.rolloverObligations.some((o) => o.originTeamId === 'WAS' && o.year === 2029 && o.protection === 'top4')).toBe(true);

    // 2) BOS #22 로터리 밖 → SAS로 이관
    expect(res.slots.find((s) => s.originalTeamId === 'BOS')?.ownerTeamId).toBe('SAS');

    // 3) OKC가 UTA #6과 스왑 행사 → UTA #6은 OKC 소유, OKC #28은 UTA 소유
    expect(res.slots.find((s) => s.originalTeamId === 'UTA')?.ownerTeamId).toBe('OKC');
    expect(res.slots.find((s) => s.originalTeamId === 'OKC')?.ownerTeamId).toBe('UTA');

    // 이월 의무 적용 헬퍼 검증
    const teamsAfterRollover = applyRolloverObligationsToTeams(modTeams, res.rolloverObligations, res.resolvedIds);
    const wasObs = teamsAfterRollover.find((t) => t.id === 'WAS')!.picks.obligations ?? [];
    expect(wasObs.some((o) => o.year === 2029 && o.protection === 'top4')).toBe(true);

    // runDraftLottery 2028 통합 호출에서도 pickResolutionLogs와 rolloverObligations가 반환됨
    const prospects = generateFutureDraftClass(2028);
    const lotteryState = runDraftLottery(modTeams, 2028, prospects);
    expect(lotteryState.draftYear).toBe(2028);
    expect((lotteryState.pickResolutionLogs ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it('시즌 롤오버(rolloverToNextSeason)는 선수 YOS를 +1 증가시키고 만료된 트레이드 락을 정리하며 7년 픽 슬롯을 유지한다', () => {
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!;
    const p0 = okc.players[0];
    p0.yos = 8;
    p0.tradeRestriction = { kind: 'fa_dec15', untilDate: '2026-12-15', reason: 'test' };

    const rolled = rolloverToNextSeason(teams, leagueData.freeAgents, CBA, 2027, 7);
    const okcNext = rolled.teams.find((t) => t.id === 'OKC')!;
    const p0Next = okcNext.players.find((p) => p.id === p0.id);
    if (p0Next) {
      expect(p0Next.yos).toBe(9);
      expect(p0Next.tradeRestriction).toBeUndefined();
    }
    // 2027 시즌 기준 7년 뒤(2034) 픽 슬롯이 자동 생성되어야 함
    expect(okcNext.picks.firstRound['2034']).toBeDefined();
  });
});
