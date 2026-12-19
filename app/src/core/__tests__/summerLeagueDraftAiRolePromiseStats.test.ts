import { describe, expect, it } from 'vitest';
import leagueDataRaw from '../../data/leagueData.json';
import type { DraftProspect, FaContractOffer, LeagueDataFile, Player, PlayerSeasonStats, Team } from '../../types/game';
import { computeSinglePlayerAdvancedStats } from '../analytics/analyticsDevEngine';
import { createEmptyExceptionUsage, finalizeFaSigningOnState } from '../cba/freeAgencyEngine';
import { createInitialLockerRoomState } from '../ai/narrativeEngine';
import {
  buildAiMockDraftBoard,
  chooseAiDraftProspect,
  evaluateTeamDraftProfile,
  rolloverToNextSeason,
  runDraftLottery,
} from '../schedule-draft/offseasonEngine';
import { auditTeamRolePromises, resolveRolePromiseMeeting } from '../cba/rolePromiseEngine';
import {
  applyRookieScaleContractSigning,
  buildPendingRookieScaleOffer,
  callUpStashedRight,
  computeRookieScaleTerms,
  createStashedRightFromProspect,
  simulateLasVegasSummerLeague,
  stashRosteredRookie,
} from '../schedule-draft/summerLeagueAndStashEngine';

const leagueData = leagueDataRaw as unknown as LeagueDataFile;

function cloneTeams(): Team[] {
  return structuredClone(leagueData.teams);
}

function makeMockProspect(overrides: Partial<DraftProspect>): DraftProspect {
  return {
    id: overrides.id ?? 'p-mock',
    rank: overrides.rank ?? 5,
    name: overrides.name ?? 'Test Prospect',
    pos: overrides.pos ?? 'SG',
    age: overrides.age ?? 19,
    measurements: overrides.measurements ?? '198cm / 92kg',
    origin: overrides.origin ?? 'Duke (NCAA)',
    archetype: overrides.archetype ?? 'Two-Way Wing',
    potentialLabel: overrides.potentialLabel ?? 'Ceiling A / Floor B',
    summary: overrides.summary ?? '테스트 유망주',
    ovr: overrides.ovr ?? 76,
    potential: overrides.potential ?? 86,
    ratings: overrides.ratings ?? { off: 76, def: 75, sht: 78, ply: 74, ath: 80, iq: 75 },
  };
}

describe('Phase 32 P1-2: 라스베이거스 서머리그 · 1R 루키 스케일(80~120%) · 해외 스태시', () => {
  it('1R 루키 스케일(80~120% · 2+2 팀 옵션) 연봉·캡홀드 절감·에이전트 반응을 정확히 계산하고 적용한다', () => {
    const terms120 = computeRookieScaleTerms(1, 120, 2027, 1);
    const terms100 = computeRookieScaleTerms(1, 100, 2027, 1);
    const terms80 = computeRookieScaleTerms(1, 80, 2027, 1);

    expect(terms120.scalePct).toBe(120);
    expect(terms120.year1Salary).toBe(terms120.capHold120);
    expect(terms120.capSavingsVs120).toBe(0);
    expect(terms120.agentTone).toBe('delighted');
    expect(terms120.moraleDelta).toBeGreaterThan(0);
    expect(terms120.contractYears).toHaveLength(4);
    expect(terms120.contractYears.map((c) => c.status)).toEqual(['guaranteed', 'guaranteed', 'TO', 'TO']);

    expect(terms100.year1Salary).toBeLessThan(terms120.year1Salary);
    expect(terms80.year1Salary).toBeLessThan(terms100.year1Salary);
    expect(terms80.capSavingsVs120).toBeGreaterThan(3_000_000);
    expect(terms80.agentTone).toBe('hostile');
    expect(terms80.moraleDelta).toBeLessThan(0);

    // Apply signing onto a team
    const teams = cloneTeams();
    const okc = teams.find((t) => t.id === 'OKC')!;
    const rookie: Player = {
      ...structuredClone(okc.players[0]),
      id: 'okc-rookie-2027-1',
      name: 'AJ Dybantsa',
      salary: terms120.year1Salary,
      isTwoWay: false,
      morale: 75,
    };
    okc.players.push(rookie);
    const deal = buildPendingRookieScaleOffer({ player: rookie, pickNumber: 1, draftYear: 2027, capGrowthMult: 1 });
    const signed = applyRookieScaleContractSigning({
      team: okc,
      deal,
      scalePct: 100,
      cba: leagueData.cba,
      currentDate: '2027-07-02',
    });

    expect(signed.error).toBeUndefined();
    expect(signed.updatedDeal.status).toBe('signed');
    expect(signed.updatedDeal.scalePct).toBe(100);
    const updatedPl = signed.team.players.find((p) => p.id === rookie.id)!;
    expect(updatedPl.salary).toBe(terms100.year1Salary);
    expect(updatedPl.contractYears).toHaveLength(4);
    expect(updatedPl.contractYears?.[2].status).toBe('TO');
    expect(updatedPl.contractYears?.[3].status).toBe('TO');
  });

  it('해외 드래프트-앤-스태시는 캡 $0·로스터 미점유로 보관되고, 롤오버 성장 후 NBA 콜업이 동작한다', () => {
    const teams = cloneTeams();
    const sas = teams.find((t) => t.id === 'SAS')!;
    // Keep roster under 15 so call-up succeeds cleanly
    sas.players = sas.players.filter((p) => p.isTwoWay).concat(sas.players.filter((p) => !p.isTwoWay).slice(0, 12));
    const basePayroll = sas.players.filter((p) => !p.isTwoWay).reduce((s, p) => s + p.salary, 0) + sas.deadCap;
    sas.payroll = basePayroll;

    const intlProspect = makeMockProspect({
      id: 'd2027-euro-1',
      name: 'Matteo Visconti',
      pos: 'PF',
      age: 19,
      origin: 'Real Madrid (Spain / EuroLeague)',
      ovr: 72,
      potential: 86,
    });

    const right = createStashedRightFromProspect({
      prospect: intlProspect,
      teamAbbr: sas.abbr,
      pickNumber: 34,
      round: 2,
      draftYear: 2027,
    });

    expect(right.player.salary).toBe(0);
    expect(right.overseasLeague).toContain('EuroLeague');
    sas.stashedRights = [right];
    expect(sas.payroll).toBe(basePayroll);

    // Season rollover grows overseas stashed player deterministically
    const rolled = rolloverToNextSeason([sas], [], leagueData.cba, 2027, 7);
    const rolledSas = rolled.teams[0];
    expect(rolledSas.stashedRights).toHaveLength(1);
    expect(rolledSas.stashedRights![0].seasonsStashed).toBe(1);
    expect(rolledSas.stashedRights![0].player.age).toBe(20);
    expect(rolledSas.stashedRights![0].player.ovr).toBeGreaterThanOrEqual(73);

    // Call up to NBA roster
    const callUp = callUpStashedRight({
      team: rolledSas,
      stashId: rolledSas.stashedRights![0].id,
      cba: rolled.cba,
      seasonStartYear: 2027,
      currentDate: '2027-07-10',
    });
    expect(callUp.error).toBeUndefined();
    expect(callUp.calledUpPlayer).toBeDefined();
    expect(callUp.team.stashedRights).toHaveLength(0);
    expect(callUp.team.players.some((p) => p.name === 'Matteo Visconti')).toBe(true);
    expect(callUp.calledUpPlayer!.salary).toBeGreaterThan(0);

    // Stashing an existing drafted rookie frees roster & payroll cleanly
    const reStashed = stashRosteredRookie({
      team: callUp.team,
      playerId: callUp.calledUpPlayer!.id,
      draftYear: 2027,
      pickNumber: 34,
      round: 2,
      originHint: 'Real Madrid (Spain)',
    });
    expect(reStashed.error).toBeUndefined();
    expect(reStashed.team.stashedRights).toHaveLength(1);
    expect(reStashed.team.players.some((p) => p.id === callUp.calledUpPlayer!.id)).toBe(false);
  });

  it('라스베이거스 서머리그 시뮬레이션은 30구단 순위·MVP·신인 리더·유저 신인 검증 리포트를 결정론적으로 생성한다', () => {
    const teams = cloneTeams();
    const offseason = runDraftLottery(teams, 2027, leagueData.draft2027, { rng: () => 0.42 });
    const okc = teams.find((t) => t.id === 'OKC')!;
    const firstProspect = leagueData.draft2027[0];
    offseason.selections.push({
      pickNumber: 1,
      round: 1,
      teamId: okc.id,
      originalTeamId: okc.id,
      prospect: firstProspect,
      salary: 14_748_000,
      contractType: 'rookie_scale_1r',
    });
    okc.players.push({
      ...structuredClone(okc.players[0]),
      id: 'okc-rookie-2027-1',
      name: firstProspect.name,
      pos: firstProspect.pos,
      age: firstProspect.age,
      ovr: firstProspect.ovr,
      ratings: firstProspect.ratings,
      rookieMeta: {
        draftYear: 2027,
        draftPick: 1,
        yearsPro: 0,
        trueCeiling: firstProspect.potential,
        initialEstimate: '올스타급 ~ 프랜차이즈 슈퍼스타',
        currentEstimate: '올스타급 ~ 프랜차이즈 슈퍼스타',
        trajectoryNote: '초기 평가',
        confidenceStage: '초기 윤곽 (1년차)',
      },
    });

    const sl = simulateLasVegasSummerLeague({ teams, offseason, userTeamId: okc.id });
    expect(sl.completed).toBe(true);
    expect(sl.standings).toHaveLength(30);
    expect(sl.standings[0].isChampion).toBe(true);
    expect(sl.mvpName.length).toBeGreaterThan(2);
    expect(sl.playerLeaders.length).toBeGreaterThanOrEqual(20);
    expect(sl.userRookieReports).toHaveLength(1);
    expect(sl.userRookieReports[0].name).toBe(firstProspect.name);
    // Qualitative scouting only — never leaks raw numeric POT like "POT 94"
    expect(sl.userRookieReports[0].scoutingVerdict).not.toMatch(/POT\s*\d+/i);
  });
});

describe('Phase 32 P1-4: AI 드래프트 팀 상황별 BPA/니즈 엔진 & FA 역할 약속 라커룸 사후 연동', () => {
  it('리빌딩 팀은 높은 실링의 BPA를, 컨텐더 팀은 결손 포지션 즉시전력을 우선 지명한다', () => {
    const teams = cloneTeams();
    const rebuilder = teams.find((t) => t.id === 'WAS')!;
    rebuilder.gm.direction = 'Rebuilder';
    rebuilder.wins = 18;
    rebuilder.losses = 64;
    rebuilder.teamOvr = 74;

    const contender = teams.find((t) => t.id === 'BOS')!;
    contender.gm.direction = 'Contender';
    contender.wins = 60;
    contender.losses = 22;
    contender.teamOvr = 86;
    // Remove all centers from contender to create an urgent Center need
    contender.players = contender.players.filter((p) => !p.pos.includes('C'));

    const rebProfile = evaluateTeamDraftProfile(rebuilder);
    const conProfile = evaluateTeamDraftProfile(contender);
    expect(rebProfile.stance).toBe('rebuilding');
    expect(rebProfile.bpaWeightPct).toBeGreaterThan(conProfile.bpaWeightPct);
    expect(conProfile.stance).toBe('contender');
    expect(conProfile.topNeeds[0]).toBe('C');

    const highCeilingRawWing = makeMockProspect({
      id: 'p-bpa',
      rank: 8,
      name: 'High Ceiling Project',
      pos: 'SG',
      age: 18,
      ovr: 72,
      potential: 94,
    });
    const readyCenter = makeMockProspect({
      id: 'p-need-c',
      rank: 9,
      name: 'NBA Ready Rim Anchor',
      pos: 'C',
      age: 22,
      ovr: 79,
      potential: 82,
    });

    const rebPick = chooseAiDraftProspect(rebuilder, [highCeilingRawWing, readyCenter], 10);
    const conPick = chooseAiDraftProspect(contender, [highCeilingRawWing, readyCenter], 10);

    expect(rebPick.id).toBe('p-bpa');
    expect(conPick.id).toBe('p-need-c');

    const board = buildAiMockDraftBoard({
      teams,
      prospects: leagueData.draft2027,
      userTeamId: 'LAL',
      bigBoardIds: [leagueData.draft2027[0].id],
      limit: 14,
    });
    expect(board).toHaveLength(14);
    expect(board.some((b) => b.threatToUserBigBoard)).toBe(true);
  });

  it('FA 계약 시 역할 약속이 선수에 영구 저장되고, 시즌 중 출전시간/선발률 위반 감지 및 3지선다 면담 해결이 동작한다', () => {
    const teams = cloneTeams();
    const lal = teams.find((t) => t.id === 'LAL')!;
    const fa = structuredClone(leagueData.freeAgents[0]);
    const offer: FaContractOffer = {
      id: 'offer-test-role',
      faId: fa.id,
      teamId: lal.id,
      teamAbbr: lal.abbr,
      years: 2,
      firstYearSalary: 12_000_000,
      annualRaisePct: 0.05,
      totalValue: 24_600_000,
      option: 'none',
      hasNtc: false,
      exceptionUsed: 'non_tax_mle',
      submittedDate: '2026-10-15',
      status: 'signed',
      interestScore: 86,
      rolePromise: 'starter',
    };

    const signedRes = finalizeFaSigningOnState({
      teams,
      freeAgents: [fa],
      freeAgency: {
        offseasonYear: 2026,
        currentDate: '2026-10-15',
        moratoriumEndDate: '2026-07-06',
        closingDate: '2026-07-30',
        isMoratorium: false,
        offers: [],
        teamExceptions: { [lal.id]: createEmptyExceptionUsage() },
        completedSignings: [],
      },
      offer,
      cba: leagueData.cba,
      date: '2026-10-15',
    });

    const updatedLal = signedRes.teams.find((t) => t.id === 'LAL')!;
    const signedPlayer = updatedLal.players.find((p) => p.name === fa.name)!;
    expect(signedPlayer.rolePromise?.role).toBe('starter');

    // Keep signedPlayer off the starting 5 and give low bench minutes -> breached!
    const top5Other = updatedLal.players
      .filter((p) => !p.isTwoWay && p.id !== signedPlayer.id)
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, 5)
      .map((p) => p.id);
    updatedLal.starterIds = top5Other;

    const mockStats: Record<string, PlayerSeasonStats> = {
      [signedPlayer.id]: {
        playerId: signedPlayer.id,
        name: signedPlayer.name,
        teamId: updatedLal.id,
        pos: signedPlayer.pos,
        gp: 10,
        min: 140, // 14.0 MPG vs 27+ starter promise
        pts: 70,
        reb: 25,
        ast: 15,
        stl: 6,
        blk: 2,
        fgm: 28,
        fga: 64,
        tpm: 8,
        tpa: 24,
        tov: 12,
        pf: 18,
        plusMinus: -24,
        starts: 0,
      },
    };

    const auditsBefore = auditTeamRolePromises(updatedLal, mockStats);
    const faAudit = auditsBefore.find((a) => a.playerId === signedPlayer.id)!;
    expect(faAudit.isExplicitFaPromise).toBe(true);
    expect(faAudit.status).toBe('breached');
    expect(faAudit.tradeRequestRiskPct).toBeGreaterThanOrEqual(40);

    // Resolve via promote_starter -> immediately enters starterIds & boosts morale
    const lr = createInitialLockerRoomState(updatedLal, '2026-27', '2026-11-15');
    const promoted = resolveRolePromiseMeeting({
      team: updatedLal,
      lockerRoom: lr,
      playerId: signedPlayer.id,
      resolution: 'promote_starter',
      currentDate: '2026-11-15',
      seasonStartYear: 2026,
    });
    expect(promoted.success).toBe(true);
    expect(promoted.team.starterIds).toContain(signedPlayer.id);
    expect(promoted.team.players.find((p) => p.id === signedPlayer.id)!.morale).toBeGreaterThan(
      signedPlayer.morale ?? 70
    );

    // Resolve via firm_stance -> reduces morale & raises culture
    const firm = resolveRolePromiseMeeting({
      team: updatedLal,
      lockerRoom: lr,
      playerId: signedPlayer.id,
      resolution: 'firm_stance',
      currentDate: '2026-11-15',
      seasonStartYear: 2026,
    });
    expect(firm.lockerRoom.gmReputation.culture).toBeGreaterThanOrEqual(lr.gmReputation.culture);
  });
});

describe('Phase 32 시즌 누적 스탯(TOV · PF · +/- · AST/TOV · GS) 확장 검증', () => {
  it('누적된 tov/pf/plusMinus/starts로부터 정확한 tpg/fpg/plusMinusAvg/astToTov를 산출한다', () => {
    const stat: PlayerSeasonStats = {
      playerId: 'p-jokic',
      name: 'Nikola Jokic',
      teamId: 'DEN',
      pos: 'C',
      gp: 10,
      min: 350,
      pts: 280,
      reb: 125,
      ast: 100,
      stl: 15,
      blk: 9,
      fgm: 112,
      fga: 190,
      tpm: 18,
      tpa: 45,
      ftm: 38,
      fta: 46,
      tov: 32,
      pf: 24,
      plusMinus: 85,
      starts: 10,
    };

    const adv = computeSinglePlayerAdvancedStats(stat);
    expect(adv.tpg).toBe(3.2);
    expect(adv.fpg).toBe(2.4);
    expect(adv.plusMinusAvg).toBe(8.5);
    expect(adv.astToTov).toBe(3.1);
    expect(adv.starts).toBe(10);
  });
});
