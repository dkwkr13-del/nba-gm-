import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type {
  DraftNightTradeProposal,
  FreeAgencyState,
  LeagueDataFile,
  MultiTeamTradeProposal,
  OffseasonState,
  SignAndTradeProposal,
} from '../../types/game';
import {
  applyCounterOfferToSession,
  buildDialogueTranscript,
  createDialogueCooldown,
  createNegotiationDialogueSession,
  getActiveDialogueCooldown,
  processDialogueUserTurn,
  type DialogueWorldContext,
} from '../ai/dialogueEngine';
import { getDialogueEngineModeLabel, maybeEnhanceDialogueReplyWithLlm } from '../../state/facades/llmDialogueGateway';
import { formatSpokenMoney, josa } from '../ai/dialogueSpeechEngine';
import { createInitialDeadlineMarketState } from '../ai/deadlineMarketEngine';
import { evaluateExtensionEligibility } from '../cba/contractEngine';
import { createEmptyExceptionUsage } from '../cba/freeAgencyEngine';
import { parseKoreanDialogueIntent } from '../ai/koreanIntentParser';
import { DEFAULT_LEAGUE_SETTINGS } from '../analytics/settingsEngine';
import { buildPendingRookieScaleOffer } from '../schedule-draft/summerLeagueAndStashEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function makeWorld(overrides?: Partial<DialogueWorldContext>): DialogueWorldContext {
  const teams = structuredClone(leagueData.teams);
  const userTeam = teams.find((t) => t.id === 'LAL') ?? teams[0];
  const freeAgents = structuredClone(leagueData.freeAgents);
  const currentDate = '2026-10-25';
  const deadlineMarket = createInitialDeadlineMarketState(teams, userTeam.id, '2026-27', currentDate, 2026);
  return {
    teams,
    userTeamId: userTeam.id,
    freeAgents,
    freeAgency: null,
    offseason: null,
    deadlineMarket,
    frontOffice: null,
    business: null,
    cba: structuredClone(leagueData.cba),
    currentDate,
    seasonStartYear: 2026,
    leagueSettings: { ...DEFAULT_LEAGUE_SETTINGS },
    ...overrides,
  };
}

describe('Phase 33 — 한국어 자연어 의도/조건 파서 (koreanIntentParser)', () => {
  it('연봉(만/M/천만/맥스/미니멈)·연수·옵션·NTC·역할·어조를 정확히 추출한다', () => {
    const p1 = parseKoreanDialogueIntent(
      '연봉 1600만 달러에 3년, 플레이어 옵션 넣고 주전 보장해줄게 같이 우승하자!',
      'fa_negotiation'
    );
    expect(p1.salaryUsd).toBe(16_000_000);
    expect(p1.years).toBe(3);
    expect(p1.option).toBe('PO');
    expect(p1.rolePromise).toBe('starter');
    expect(p1.tones).toContain('vision');
    expect(p1.isAmbiguous).toBe(false);
    expect(p1.extractedTags.length).toBeGreaterThanOrEqual(4);

    const p2 = parseKoreanDialogueIntent('$18.5M에 4년 팀 옵션, NTC는 빼자', 'contract_extension');
    expect(p2.salaryUsd).toBe(18_500_000);
    expect(p2.years).toBe(4);
    expect(p2.option).toBe('TO');
    expect(p2.hasNtc).toBe(false);

    const p3 = parseKoreanDialogueIntent('2천500만에 식스맨 역할 줄게 옵션 없이 완전 보장', 'fa_negotiation');
    expect(p3.salaryUsd).toBe(25_000_000);
    expect(p3.option).toBe('none');
    expect(p3.rolePromise).toBe('sixth_man');

    const pMax = parseKoreanDialogueIntent('맥스 연봉으로 모시겠습니다', 'fa_negotiation', {
      maxSalary: 50_000_000,
    });
    expect(pMax.wantMax).toBe(true);
    expect(pMax.salaryUsd).toBe(50_000_000);
  });

  it('트레이드 픽 보호·스왑·현금 및 루키 스케일/바이아웃 퍼센트를 추출한다', () => {
    const tr = parseKoreanDialogueIntent('1라운드 픽 비보호로 풀고 스왑 포함, 현금 300만 얹어줄게', 'trade_negotiation');
    expect(tr.pickProtection).toBe('unprotected');
    expect(tr.wantSwap).toBe(true);
    expect(tr.cashUsd).toBe(3_000_000);

    const rs = parseKoreanDialogueIntent('루키 스케일 115%로 합의합시다', 'rookie_scale');
    expect(rs.rookieScalePct).toBe(115);

    const bo = parseKoreanDialogueIntent('연봉 22% 반납으로 원만히 바이아웃합시다', 'buyout');
    expect(bo.buyoutGivebackPct).toBe(22);
  });

  it('모호한 발언은 isAmbiguous=true로 판정하고, 수락/결렬/무례 언행을 구분한다', () => {
    const amb = parseKoreanDialogueIntent('음 글쎄요 잠깐만요...', 'fa_negotiation');
    expect(amb.isAmbiguous).toBe(true);

    const acc = parseKoreanDialogueIntent('역제안 그대로 수락할게 계약하자!', 'fa_negotiation');
    expect(acc.acceptCounter).toBe(true);
    expect(acc.walkAway).toBe(false);

    const walk = parseKoreanDialogueIntent('이건 안 되겠네 협상 결렬하자', 'trade_negotiation');
    expect(walk.walkAway).toBe(true);

    const rude = parseKoreanDialogueIntent('거품 낀 퇴물 주제에 헛소리하지 마', 'fa_negotiation');
    expect(rude.tones).toContain('rude');
  });
});

describe('Phase 33 — 공용 대화형 협상 엔진 (7개 계약·트레이드 도메인)', () => {
  it('FA 협상: 모호 입력은 인내심 감점 0으로 재질문하고, 구체 제안·설득으로 합의에 도달한다', () => {
    const world = makeWorld();
    const userTeam = world.teams.find((t) => t.id === world.userTeamId)!;
    // 표준 로스터 14인으로 여유 슬롯 1자리 확보 (15인 만석 시 CBA 합법성 차단 검증 포함)
    const lastStdIdx = userTeam.players.findIndex((p) => !p.isTwoWay);
    if (userTeam.players.filter((p) => !p.isTwoWay).length >= 15 && lastStdIdx >= 0) {
      userTeam.players.splice(lastStdIdx, 1);
      userTeam.payroll = userTeam.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0);
    }

    // Pick a vet-min eligible FA so vet_min is CBA-legal regardless of team payroll
    const fa =
      world.freeAgents.find((f) => f.askingSalary <= world.cba.vetMinCapHit * 1.4) ?? world.freeAgents[0];

    const created = createNegotiationDialogueSession(
      {
        domain: 'fa_negotiation',
        faId: fa.id,
        years: 2,
        firstYearSalary: world.cba.vetMinCapHit,
        option: 'none',
        hasNtc: false,
        rolePromise: 'rotation',
        exceptionUsed: 'vet_min',
      },
      world
    );
    expect(created.session).not.toBeNull();
    const s0 = created.session!;
    expect(s0.liveTerms.cbaValid).toBe(true);
    const initPatience = s0.patience;

    // Turn 1: Ambiguous chatter -> 0 patience penalty & turn stays 0
    const rAmb = processDialogueUserTurn({ session: s0, text: '음 잠깐 생각해볼게', world });
    expect(rAmb.outcomeHint).toBe('clarify_ambiguous');
    expect(rAmb.session.patience).toBe(initPatience);
    expect(rAmb.session.turn).toBe(0);

    // Turn 2: Concrete Korean offer with PO + starter role + vision
    const rOffer = processDialogueUserTurn({
      session: rAmb.session,
      text: '2년에 플레이어 옵션 넣고 주전 보장해줄게 같이 우승하자!',
      world,
    });
    expect(rOffer.session.turn).toBe(1);
    expect(rOffer.session.liveTerms.option).toBe('PO');
    expect(rOffer.session.liveTerms.rolePromise).toBe('starter');
    expect(rOffer.session.trust).toBeGreaterThan(s0.trust);

    // Turn 3: If not yet agreed, apply counter or accept
    let sFinal = rOffer.session;
    if (sFinal.status === 'active') {
      const rAccept = processDialogueUserTurn({
        session: sFinal,
        text: '에이전트 조건 그대로 수락할게 믿고 함께 우승 만들자!',
        world,
      });
      sFinal = rAccept.session;
    }
    expect(sFinal.status).toBe('agreed');

    const transcript = buildDialogueTranscript(sFinal, world.currentDate);
    expect(transcript.outcome).toBe('agreed');
    expect(transcript.messages.length).toBeGreaterThanOrEqual(3);
  });

  it('협상 결렬(무례/포기) 시 walked_away 상태로 전환되고 쿨다운이 정상 작동한다', () => {
    const world = makeWorld();
    const fa = world.freeAgents[0];
    const s0 = createNegotiationDialogueSession(
      {
        domain: 'fa_negotiation',
        faId: fa.id,
        years: 1,
        firstYearSalary: world.cba.vetMinCapHit,
        option: 'none',
        hasNtc: false,
        rolePromise: 'rotation',
        exceptionUsed: 'vet_min',
      },
      world
    ).session!;

    const res = processDialogueUserTurn({ session: s0, text: '협상 결렬, 포기할게', world });
    expect(res.session.status).toBe('walked_away');
    expect(res.shouldRecordCooldown).toBe(true);

    const cd = createDialogueCooldown({
      key: res.session.cooldownKey,
      domain: res.session.domain,
      targetName: res.session.targetName,
      currentDate: world.currentDate,
      days: res.session.cooldownDaysOnFail,
      reason: '협상 결렬',
    });
    const map = { [cd.key]: cd };
    expect(getActiveDialogueCooldown(map, cd.key, '2026-10-27')).not.toBeNull();
    expect(getActiveDialogueCooldown(map, cd.key, '2026-11-10')).toBeNull();
  });

  it('연장 계약 협상: 역제안 즉시 반영 후 합의에 도달한다', () => {
    const world = makeWorld();
    const userTeam = world.teams.find((t) => t.id === world.userTeamId)!;
    const extPlayer = userTeam.players.find(
      (p) => evaluateExtensionEligibility(p, userTeam, world.cba, world.seasonStartYear).eligible
    )!;
    expect(extPlayer).toBeDefined();
    const elig = evaluateExtensionEligibility(extPlayer, userTeam, world.cba, world.seasonStartYear);

    const s0 = createNegotiationDialogueSession(
      {
        domain: 'contract_extension',
        playerId: extPlayer.id,
        offer: {
          years: elig.minYears,
          firstYearSalary: elig.minFirstYearSalary,
          option: 'TO',
          hasNtc: false,
        },
      },
      world
    ).session!;

    const sSynced = s0.liveTerms.counterOfferTerms ? applyCounterOfferToSession(s0, world) : s0;
    const r = processDialogueUserTurn({
      session: sSynced,
      text: '우리 팀 핵심으로 믿고 있어, 최고 대우로 플레이어 옵션 포함해서 합의하자!',
      world,
    });
    expect(['agreed', 'active']).toContain(r.session.status);
    expect(r.session.agreementScore).toBeGreaterThanOrEqual(s0.agreementScore);
  });

  it('1R 루키 스케일 협상: 120% 풀 스케일 즉시 합의 및 90% 저가 압박 반응 검증', () => {
    const world = makeWorld();
    const userTeam = world.teams.find((t) => t.id === world.userTeamId)!;
    const rookie = userTeam.players[0];
    const pendingDeal = buildPendingRookieScaleOffer({
      player: rookie,
      pickNumber: 12,
      draftYear: 2027,
    });
    world.offseason = {
      year: 2027,
      draftYear: 2027,
      stage: 'summer_league',
      lotteryTeams: [],
      lotteryRevealed: true,
      pickSlots: [],
      currentPickIdx: 60,
      draftClass: [],
      picksHistory: [],
      userDraftedPlayerIds: [rookie.id],
      activeTradeOffers: [],
      draftAiTrades: [],
      pendingRookieScales: [pendingDeal],
      pendingRookieScaleDeals: [pendingDeal],
    } as unknown as OffseasonState;

    const s120 = createNegotiationDialogueSession(
      { domain: 'rookie_scale', playerId: rookie.id, scalePct: 120 },
      world
    ).session!;
    const r120 = processDialogueUserTurn({
      session: s120,
      text: '관례대로 120% 풀 스케일로 계약하자!',
      world,
    });
    expect(r120.session.status).toBe('agreed');

    const s85 = createNegotiationDialogueSession(
      { domain: 'rookie_scale', playerId: rookie.id, scalePct: 85 },
      world
    ).session!;
    expect(s85.liveTerms.cbaWarnings.length).toBeGreaterThan(0);
    const r1 = processDialogueUserTurn({ session: s85, text: '85%가 캡 규정상 최선입니다', world });
    const r2 = processDialogueUserTurn({ session: r1.session, text: '단호히 85%로 합의합시다', world });
    expect(r2.session.status).toBe('agreed');
  });

  it('바이아웃 협상(자팀 베테랑 방출) 및 트레이드 협상실 세션이 정상 동작한다', () => {
    const world = makeWorld();
    const userTeam = world.teams.find((t) => t.id === world.userTeamId)!;
    const vet = userTeam.players.find((p) => !p.isTwoWay && (p.isExpiring || p.salary >= 6_000_000))!;
    expect(vet).toBeDefined();

    const sBo = createNegotiationDialogueSession(
      { domain: 'buyout', mode: 'own_waive', targetId: vet.id, initialGivebackPct: 18 },
      world
    ).session!;
    const rBo = processDialogueUserTurn({
      session: sBo,
      text: '헌신에 감사합니다. 16% 반납으로 우승팀 이적 자유를 열어드리겠습니다.',
      world,
    });
    expect(rBo.session.liveTerms.buyoutGivebackPct).toBe(16);
    expect(rBo.session.status).toBe('agreed');

    // Trade negotiation session
    const partner = world.teams.find((t) => t.id !== userTeam.id)!;
    const pUser = userTeam.players.find((p) => !p.isTwoWay && p.salary >= 5_000_000 && p.salary <= 25_000_000)!;
    const pPart =
      partner.players.find(
        (p) => !p.isTwoWay && Math.abs(p.salary - pUser.salary) <= 3_500_000
      ) ?? partner.players[0];

    const prop: MultiTeamTradeProposal = {
      teamIds: [userTeam.id, partner.id],
      playerTransfers: [
        { playerId: pUser.id, fromTeamId: userTeam.id, toTeamId: partner.id },
        { playerId: pPart.id, fromTeamId: partner.id, toTeamId: userTeam.id },
      ],
      pickTransfers: [],
    };
    const sTr = createNegotiationDialogueSession({ domain: 'trade_negotiation', proposal: prop }, world).session!;
    expect(sTr.counterparty.name).toContain(partner.gm.name);
    const rTr = processDialogueUserTurn({
      session: sTr,
      text: '양 팀 로스터 균형에 딱 맞는 공정한 딜입니다. 현금 200만도 보탤게요.',
      world,
    });
    expect(rTr.session.turn).toBe(1);
    expect(rTr.session.liveTerms.tradeProposal?.cashTransfers?.[0]?.amount).toBe(2_000_000);
  });

  it('드래프트 트레이드 및 사인앤트레이드(S&T) 협상실 세션이 생성된다', () => {
    const world = makeWorld();
    const userTeam = world.teams.find((t) => t.id === world.userTeamId)!;
    const partner = world.teams.find((t) => t.id !== userTeam.id)!;

    // Draft Trade
    world.offseason = {
      year: 2027,
      draftYear: 2027,
      stage: 'draft',
      lotteryTeams: [],
      lotteryRevealed: true,
      pickSlots: [
        { pickNumber: 1, round: 1, originalTeamId: partner.id, ownerTeamId: partner.id },
        { pickNumber: 2, round: 1, originalTeamId: userTeam.id, ownerTeamId: userTeam.id },
      ],
      currentPickIdx: 0,
      draftClass: [],
      picksHistory: [],
      userDraftedPlayerIds: [],
      activeTradeOffers: [],
      draftAiTrades: [],
    } as unknown as OffseasonState;

    const dtProp: DraftNightTradeProposal = {
      partnerTeamId: partner.id,
      userGivePickNumbers: [2],
      partnerGivePickNumbers: [1],
      userGiveFuturePicks: [],
      partnerGiveFuturePicks: [],
      userGivePlayerIds: [],
      partnerGivePlayerIds: [],
    };
    const sDt = createNegotiationDialogueSession({ domain: 'draft_trade', proposal: dtProp }, world).session!;
    expect(sDt.domain).toBe('draft_trade');
    expect(sDt.liveTerms.summaryHeadline).toContain('#1픽');

    // Sign-and-Trade
    const fa = world.freeAgents[0];
    fa.prevTeamId = partner.id;
    fa.renounced = false;
    world.freeAgency = {
      offseasonYear: 2027,
      currentDate: '2027-07-02',
      moratoriumEndDate: '2027-07-06',
      closingDate: '2027-07-25',
      isMoratorium: true,
      offers: [],
      teamExceptions: {
        [userTeam.id]: createEmptyExceptionUsage(),
        [partner.id]: createEmptyExceptionUsage(),
      },
      completedSignings: [],
    } as FreeAgencyState;

    const sntProp: SignAndTradeProposal = {
      faId: fa.id,
      originTeamId: partner.id,
      receivingTeamId: userTeam.id,
      years: 3,
      firstYearSalary: 12_000_000,
      option: 'none',
      sendPlayerIds: [userTeam.players[0].id],
      sendPicks: [],
    };
    const sSnt = createNegotiationDialogueSession({ domain: 'sign_and_trade', proposal: sntProp }, world).session!;
    expect(sSnt.domain).toBe('sign_and_trade');
    expect(sSnt.counterparty.badgeLabel).toBe('3자 사인앤트레이드');
  });

  it('선택적 LLM 어댑터는 비활성·키 미설정 시 즉시 로컬 페르소나 엔진으로 폴백한다', async () => {
    const world = makeWorld();
    const fa = world.freeAgents[0];
    const s0 = createNegotiationDialogueSession(
      {
        domain: 'fa_negotiation',
        faId: fa.id,
        years: 2,
        firstYearSalary: world.cba.vetMinCapHit,
        option: 'none',
        hasNtc: false,
        rolePromise: 'rotation',
        exceptionUsed: 'vet_min',
      },
      world
    ).session!;

    const mode = getDialogueEngineModeLabel(DEFAULT_LEAGUE_SETTINGS.llmDialogueAdapter);
    expect(mode.mode).toBe('local');

    const res = await maybeEnhanceDialogueReplyWithLlm({
      config: DEFAULT_LEAGUE_SETTINGS.llmDialogueAdapter,
      session: s0,
      gmMessage: '같이 우승합시다',
      localReply: '로컬 기본 대사입니다.',
      outcomeHint: 'continue',
    });
    expect(res.usedLlm).toBe(false);
    expect(res.text).toBe('로컬 기본 대사입니다.');
  });

  it('대화 자연스러움 검증: 4th-wall 버튼 안내/합의 확률 노출 0건 + 조사/구어체 금액/발언 반응 검증', () => {
    expect(formatSpokenMoney(12_000_000)).toBe('1,200만 달러');
    expect(formatSpokenMoney(135_520_000)).toBe('1억 3,552만 달러');
    expect(josa('주전 자리', '을/를')).toBe('주전 자리를');
    expect(josa('연봉', '을/를')).toBe('연봉을');
    expect(josa('보스턴', '은/는')).toBe('보스턴은');
    expect(josa('시카고', '은/는')).toBe('시카고는');

    const world = makeWorld();
    const userTeam = world.teams.find((t) => t.id === world.userTeamId)!;
    const partner = world.teams.find((t) => t.id !== userTeam.id)!;
    const pUser = userTeam.players.find((p) => !p.isTwoWay && p.salary >= 5_000_000 && p.salary <= 25_000_000)!;
    const pPart =
      partner.players.find((p) => !p.isTwoWay && Math.abs(p.salary - pUser.salary) <= 3_500_000) ?? partner.players[0];

    const prop: MultiTeamTradeProposal = {
      teamIds: [userTeam.id, partner.id],
      playerTransfers: [
        { playerId: pUser.id, fromTeamId: userTeam.id, toTeamId: partner.id },
        { playerId: pPart.id, fromTeamId: partner.id, toTeamId: userTeam.id },
      ],
      pickTransfers: [],
    };
    const sTr = createNegotiationDialogueSession({ domain: 'trade_negotiation', proposal: prop }, world).session!;
    const openText = sTr.messages[0].text;
    expect(openText).not.toContain('버튼을 눌러');
    expect(openText).not.toContain('합의 확률');
    expect(openText).not.toContain('[역제안 추가 자산');

    const rCash = processDialogueUserTurn({
      session: sTr,
      text: '양 팀 타임라인에 맞는 딜입니다. 현금 200만 달러도 얹어드릴게요!',
      world,
    });
    const replyText = rCash.localReply;
    expect(replyText).not.toContain('버튼을 눌러');
    expect(replyText).not.toContain('합의 확률');
    expect(replyText).not.toContain('[역제안 추가 자산');
    if (rCash.session.status === 'active') {
      expect(replyText).toContain('현금 200만 달러');
    }
  });
});
