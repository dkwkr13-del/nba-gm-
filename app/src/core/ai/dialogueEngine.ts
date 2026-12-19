import type {
  AgentNetworkState,
  CBAConfig,
  ContractOptionType,
  DeadlineMarketState,
  DialogueCooldownEntry,
  DialogueCounterpartyProfile,
  DialogueDomain,
  DialogueImpactChip,
  DialogueLiveTerms,
  DialogueMessage,
  DialogueQuickPrompt,
  DialogueSession,
  DialogueTone,
  DialogueTranscriptEntry,
  DraftNightTradeProposal,
  ExtensionOfferInput,
  FaExceptionType,
  FaRolePromise,
  FreeAgencyState,
  FreeAgent,
  FrontOfficeState,
  LeagueSettings,
  MultiTeamTradeProposal,
  NarrativeChoice,
  NarrativeEvent,
  OffseasonState,
  ParsedDialogueIntent,
  PickProtectionType,
  Player,
  PlayerMeetingTopic,
  PressConferenceTopic,
  RolePromiseResolutionAction,
  SignAndTradeProposal,
  StaffMember,
  Team,
  TeamBusinessState,
} from '../../types/game';
import { addDaysIso, formatMillions } from '../../utils/format';
import { getAgencyNegotiationBonus, getPlayerAgency } from './agentNetworkEngine';
import { generateAiCounterOfferForProposal } from './aiTradeEngine';
import { resolvePlayerArchetypes } from '../match/archetypeEngine';
import { computeFacilityBonuses } from '../cba/businessEngine';
import { evaluateExtensionEligibility, evaluateExtensionOffer } from '../cba/contractEngine';
import { canSignBuyoutPlayer, computeProratedVetMin } from './deadlineMarketEngine';
import {
  buildFaPriorityProfile,
  computeContractTotalValue,
  computeTeamCapSheet,
  createEmptyExceptionUsage,
  evaluateFaOfferInterest,
  evaluateSignAndTradeAI,
  getExceptionCeilingForFa,
  getExceptionLabel,
  validateFaContractOffer,
  validateSignAndTrade,
} from '../cba/freeAgencyEngine';
import { evaluateDraftNightTradeAI, getFutureTradablePicksForDraftNight, validateDraftNightTrade } from '../schedule-draft/draftTradeEngine';
import { buildTeamGmProfile } from './gmTendencyEngine';
import { parseKoreanDialogueIntent } from './koreanIntentParser';
import { computeTeamStaffSynergy, ensureTeamStaff, evaluateOwnerLuxuryTaxGate } from '../cba/frontOfficeEngine';
import { formatPickTransferLabel } from '../cba/pickProtectionEngine';
import { computeRookieScaleTerms } from '../schedule-draft/summerLeagueAndStashEngine';
import {
  evaluateMultiTeamTradeAI,
  getTeamLiveStance,
  validateMultiTeamTradeCBA,
} from '../cba/tradeEngine';
import {
  buildNaturalAgreementSpeech,
  buildNaturalCbaBlockSpeech,
  buildNaturalClarificationSpeech,
  buildNaturalCounterReplySpeech,
  buildNaturalOpeningSpeech,
  buildNaturalQuickPrompts,
  buildNaturalWalkAwaySpeech,
  formatRoleResolutionLabel,
  getKoreanTeamFull,
  inferVoiceStyle,
  type DialogueVoiceStyle,
  type SpeechPersonalityContext,
} from './dialogueSpeechEngine';

export interface DialogueWorldContext {
  teams: Team[];
  userTeamId: string;
  freeAgents: FreeAgent[];
  freeAgency: FreeAgencyState | null;
  offseason: OffseasonState | null;
  deadlineMarket: DeadlineMarketState | null;
  frontOffice: FrontOfficeState | null;
  business: TeamBusinessState | null;
  cba: CBAConfig;
  currentDate: string;
  seasonStartYear: number;
  leagueSettings: LeagueSettings;
  agentNetwork?: AgentNetworkState | null;
}

export type OpenDialogueRequest =
  | {
      domain: 'fa_negotiation';
      faId: string;
      years: number;
      firstYearSalary: number;
      option: ContractOptionType;
      hasNtc: boolean;
      rolePromise: FaRolePromise;
      exceptionUsed: FaExceptionType;
    }
  | {
      domain: 'sign_and_trade';
      proposal: SignAndTradeProposal;
    }
  | {
      domain: 'contract_extension';
      playerId: string;
      offer: ExtensionOfferInput;
    }
  | {
      domain: 'rookie_scale';
      playerId: string;
      scalePct: number;
    }
  | {
      domain: 'buyout';
      mode: 'own_waive' | 'market_sign';
      targetId: string; // playerId for own_waive, candidateId for market_sign
      initialGivebackPct?: number;
      initialRolePromise?: FaRolePromise;
    }
  | {
      domain: 'trade_negotiation';
      proposal: MultiTeamTradeProposal;
    }
  | {
      domain: 'draft_trade';
      proposal: DraftNightTradeProposal;
    }
  // Phase 34: 6개 면담·이벤트·프론트오피스 도메인
  | {
      domain: 'player_meeting';
      topic: PlayerMeetingTopic;
      playoffSeriesId?: string;
    }
  | {
      domain: 'role_promise_meeting';
      playerId: string;
      initialResolution?: RolePromiseResolutionAction;
    }
  | {
      domain: 'press_conference';
      question: PressConferenceTopic;
    }
  | {
      domain: 'owner_budget';
      projectedPayroll: number;
      context: 'fa' | 'trade' | 'snt';
      dealLabel?: string;
    }
  | {
      domain: 'staff_interview';
      candidate: StaffMember;
    }
  | {
      domain: 'inbox_event';
      source: 'inbox' | 'modal';
      messageId?: string;
      event: NarrativeEvent;
    };

const ROLE_KR: Record<FaRolePromise, string> = {
  starter: '주전 보장',
  sixth_man: '식스맨 핵심',
  rotation: '로테이션 보장',
  mentor: '베테랑 멘토',
};

const OPTION_KR: Record<ContractOptionType, string> = {
  none: '옵션 없음',
  PO: '플레이어 옵션(PO)',
  TO: '팀 옵션(TO)',
};

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function pickAgentName(seedId: string, playerName?: string): string {
  return getPlayerAgency(seedId, playerName).koreanLeadAgent;
}

function getTeamWinPct(team: Team): number {
  const gp = team.wins + team.losses;
  return gp >= 5 ? team.wins / gp : 0.5 + (team.teamOvr - 80) * 0.03;
}

function getPlayerArchetypeNameKo(subject?: Player | FreeAgent | null): string | undefined {
  if (!subject || (!subject.archetypeState && !subject.subRatings)) return undefined;
  try {
    return resolvePlayerArchetypes(subject).primary.nameKo;
  } catch {
    return undefined;
  }
}

function mapInputToNarrativeChoice(
  choices: NarrativeChoice[],
  rawText: string,
  parsed: ParsedDialogueIntent,
  current?: NarrativeChoice
): NarrativeChoice | undefined {
  if (choices.length === 0) return current;
  const trimmed = rawText.trim();
  const exact = choices.find((c) => c.label.trim() === trimmed || trimmed.includes(c.label.trim().slice(0, 14)));
  if (exact) return exact;

  // Match by tone
  if (parsed.tones.includes('rude') || parsed.tones.includes('ultimatum')) {
    const prov = choices.find((c) => c.tone === 'provocative') ?? choices.find((c) => c.tone === 'firm');
    if (prov) return prov;
  }
  if (parsed.tones.includes('firm')) {
    const firm = choices.find((c) => c.tone === 'firm') ?? choices.find((c) => c.tone === 'balanced');
    if (firm) return firm;
  }
  if (parsed.tones.includes('role_trust') || parsed.tones.includes('apology')) {
    const sup = choices.find((c) => c.tone === 'supportive');
    if (sup) return sup;
  }
  if (parsed.tones.includes('vision') || parsed.tones.includes('money')) {
    const bal = choices.find((c) => c.tone === 'balanced') ?? choices.find((c) => c.tone === 'supportive');
    if (bal) return bal;
  }
  return current ?? choices[0];
}

function inferRoleResolutionFromInput(
  rawText: string,
  parsed: ParsedDialogueIntent,
  current?: RolePromiseResolutionAction
): RolePromiseResolutionAction {
  const t = rawText.trim();
  if (/주전|선발|스타터|라인업.*올|복귀/.test(t) || parsed.rolePromise === 'starter') {
    return 'promote_starter';
  }
  if (/원칙|기강|감독.*전술|실력으로|증명|단호|교체\s*불가/.test(t) || parsed.tones.includes('firm') || parsed.tones.includes('ultimatum')) {
    return 'firm_stance';
  }
  if (
    /식스맨|벤치|로테이션|재협상|양보|클러치/.test(t) ||
    parsed.rolePromise === 'sixth_man' ||
    parsed.rolePromise === 'rotation' ||
    parsed.tones.includes('vision') ||
    parsed.tones.includes('apology')
  ) {
    return 'renegotiate_role';
  }
  return current ?? 'renegotiate_role';
}

export function getActiveDialogueCooldown(
  cooldowns: Record<string, DialogueCooldownEntry> | undefined,
  key: string,
  currentDate: string
): DialogueCooldownEntry | null {
  if (!cooldowns) return null;
  const entry = cooldowns[key];
  if (!entry) return null;
  return entry.untilDate > currentDate ? entry : null;
}

export function createDialogueCooldown(params: {
  key: string;
  domain: DialogueDomain;
  targetName: string;
  currentDate: string;
  days: number;
  reason: string;
}): DialogueCooldownEntry {
  return {
    key: params.key,
    domain: params.domain,
    targetName: params.targetName,
    untilDate: addDaysIso(params.currentDate, Math.max(1, params.days)),
    reason: params.reason,
  };
}

export function buildDialogueTranscript(
  session: DialogueSession,
  date: string
): DialogueTranscriptEntry {
  const outcome: DialogueTranscriptEntry['outcome'] =
    session.status === 'agreed'
      ? 'agreed'
      : session.status === 'walked_away'
        ? 'walked_away'
        : 'closed';
  return {
    id: `tr-${session.id}`,
    date,
    domain: session.domain,
    domainLabel: session.domainLabel,
    targetName: session.targetName,
    counterpartyName: session.counterparty.name,
    outcome,
    summary: session.liveTerms.summaryHeadline,
    turnsCount: session.turn,
    messages: session.messages,
  };
}

function roleAppealBonus(role: FaRolePromise | undefined, ovr: number, age: number): number {
  if (!role) return 0;
  if (role === 'starter') return ovr >= 78 ? 6 : 8;
  if (role === 'sixth_man') return ovr >= 84 ? -5 : 4;
  if (role === 'rotation') return ovr >= 82 ? -8 : 1;
  if (role === 'mentor') return age >= 32 ? 5 : -6;
  return 0;
}

function formatTradeProposalHeadline(
  proposal: MultiTeamTradeProposal,
  teams: Team[],
  userTeamId: string
): string {
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const inAssets: string[] = [];
  const outAssets: string[] = [];
  for (const pt of proposal.playerTransfers) {
    const fromT = teamMap.get(pt.fromTeamId);
    const pl = fromT?.players.find((p) => p.id === pt.playerId);
    const label = pl ? `${pl.name}(${pl.ovr})` : pt.playerId;
    if (pt.toTeamId === userTeamId) inAssets.push(label);
    if (pt.fromTeamId === userTeamId) outAssets.push(label);
  }
  for (const pk of proposal.pickTransfers) {
    const label = formatPickTransferLabel({
      year: pk.year,
      round: pk.round,
      protection: pk.protection,
      isSwap: pk.isSwap,
    });
    if (pk.toTeamId === userTeamId) inAssets.push(label);
    if (pk.fromTeamId === userTeamId) outAssets.push(label);
  }
  const inTxt = inAssets.slice(0, 3).join(', ') || '자산 없음';
  const outTxt = outAssets.slice(0, 3).join(', ') || '자산 없음';
  return `영입: ${inTxt} ↔ 송출: ${outTxt}`;
}

function formatDraftProposalHeadline(
  proposal: DraftNightTradeProposal,
  teams: Team[],
  userTeamId: string
): string {
  const userT = teams.find((t) => t.id === userTeamId);
  const partnerT = teams.find((t) => t.id === proposal.partnerTeamId);
  const inItems = [
    ...proposal.partnerGivePickNumbers.map((n) => `#${n}픽`),
    ...proposal.partnerGiveFuturePicks.map((pk) => `${pk.year} ${pk.round}`),
    ...proposal.partnerGivePlayerIds.map((id) => partnerT?.players.find((p) => p.id === id)?.name ?? id),
  ];
  const outItems = [
    ...proposal.userGivePickNumbers.map((n) => `#${n}픽`),
    ...proposal.userGiveFuturePicks.map((pk) => `${pk.year} ${pk.round}`),
    ...proposal.userGivePlayerIds.map((id) => userT?.players.find((p) => p.id === id)?.name ?? id),
  ];
  return `영입: ${inItems.join(', ') || '없음'} ↔ 송출: ${outItems.join(', ') || '없음'}`;
}

interface DomainEvaluationSnapshot {
  agreementScore: number;
  cbaValid: boolean;
  cbaWarnings: string[];
  summaryHeadline: string;
  counterOfferNote?: string;
  counterOfferTerms?: DialogueLiveTerms['counterOfferTerms'];
  defaultQuickPrompts: DialogueQuickPrompt[];
  naturalFeedback: string;
  canAgreeNow: boolean;
}

const FA_EXCEPTION_PRIORITY: FaExceptionType[] = [
  'full_bird',
  'early_bird',
  'non_bird',
  'cap_space',
  'non_tax_mle',
  'room_mle',
  'tax_mle',
  'bae',
  'vet_min',
];

function findBestLegalFaException(params: {
  userTeam: Team;
  fa: FreeAgent;
  desiredSalary: number;
  world: DialogueWorldContext;
}): {
  exceptionUsed: FaExceptionType;
  maxSalary: number;
  maxYears: number;
  raisePct: number;
} {
  const { userTeam, fa, desiredSalary, world } = params;
  const usage = world.freeAgency?.teamExceptions[userTeam.id] ?? createEmptyExceptionUsage();
  const sheet = computeTeamCapSheet(userTeam, world.freeAgents, world.cba, usage);

  let bestCovering: { exceptionUsed: FaExceptionType; maxSalary: number; maxYears: number; raisePct: number } | null =
    null;
  let highestAny: { exceptionUsed: FaExceptionType; maxSalary: number; maxYears: number; raisePct: number } = {
    exceptionUsed: 'vet_min',
    maxSalary: world.cba.vetMinCapHit,
    maxYears: 2,
    raisePct: 0.05,
  };

  for (const exc of FA_EXCEPTION_PRIORITY) {
    if ((exc === 'full_bird' || exc === 'early_bird' || exc === 'non_bird') && fa.prevTeamId !== userTeam.id) {
      continue;
    }
    const c = getExceptionCeilingForFa(exc, fa, sheet, world.cba);
    if (!c.allowed) continue;
    if (c.maxSalary > highestAny.maxSalary) {
      highestAny = { exceptionUsed: exc, maxSalary: c.maxSalary, maxYears: c.maxYears, raisePct: c.raisePct };
    }
    if (c.maxSalary >= desiredSalary && (!bestCovering || c.maxSalary < bestCovering.maxSalary)) {
      bestCovering = { exceptionUsed: exc, maxSalary: c.maxSalary, maxYears: c.maxYears, raisePct: c.raisePct };
    }
  }
  return bestCovering ?? highestAny;
}

/**
 * 도메인별 현재 LiveTerms + persuasionBonus를 실제 NBA 엔진으로 재평가한다.
 */
function evaluateDomainTerms(
  domain: DialogueDomain,
  targetId: string,
  liveTerms: DialogueLiveTerms,
  persuasionBonus: number,
  world: DialogueWorldContext
): DomainEvaluationSnapshot {
  const userTeam = world.teams.find((t) => t.id === world.userTeamId)!;

  // 1. FA NEGOTIATION
  if (domain === 'fa_negotiation') {
    const fa = world.freeAgents.find((f) => f.id === targetId);
    if (!fa) {
      return {
        agreementScore: 0,
        cbaValid: false,
        cbaWarnings: ['해당 FA 선수를 찾을 수 없습니다.'],
        summaryHeadline: 'FA 정보 없음',
        defaultQuickPrompts: [],
        naturalFeedback: '선수 정보를 확인할 수 없습니다.',
        canAgreeNow: false,
      };
    }

    const exc = liveTerms.exceptionUsed ?? 'vet_min';
    const years = clamp(liveTerms.years ?? 2, 1, liveTerms.maxYears ?? 4);
    const firstYearSalary = liveTerms.firstYearSalary ?? world.cba.vetMinCapHit;
    const option = liveTerms.option ?? 'none';
    const hasNtc = Boolean(liveTerms.hasNtc);
    const rolePromise = liveTerms.rolePromise ?? 'rotation';
    const usage = world.freeAgency?.teamExceptions[userTeam.id] ?? createEmptyExceptionUsage();
    const sheet = computeTeamCapSheet(userTeam, world.freeAgents, world.cba, usage);
    const ceil = getExceptionCeilingForFa(exc, fa, sheet, world.cba);

    const val = validateFaContractOffer({
      team: userTeam,
      fa,
      years,
      firstYearSalary,
      option,
      hasNtc,
      exceptionUsed: exc,
      freeAgents: world.freeAgents,
      cba: world.cba,
      usage,
    });

    const warnings = [...val.reasons];
    const faCapHit = exc === 'two_way' ? 0 : firstYearSalary;
    const ownerGate = evaluateOwnerLuxuryTaxGate({
      team: userTeam,
      projectedPayroll: userTeam.payroll + faCapHit,
      context: 'fa',
      frontOffice: world.frontOffice,
      cba: world.cba,
      seasonStartYear: world.seasonStartYear,
      dealLabel: `${fa.name} FA 계약`,
    });
    if (!ownerGate.allowed && ownerGate.reason) {
      warnings.push(`구단주 예산 게이트: ${ownerGate.reason}`);
    }

    const totalVal = computeContractTotalValue(firstYearSalary, years, ceil.raisePct);
    const interest = evaluateFaOfferInterest({
      fa,
      team: userTeam,
      years,
      firstYearSalary,
      annualRaisePct: ceil.raisePct,
      option,
      hasNtc,
      competingOffers: world.freeAgency?.offers ?? [],
      cba: world.cba,
      facilityAppealBonus: computeFacilityBonuses(world.business).faAppealBonus,
    });

    const roleDelta = roleAppealBonus(rolePromise, fa.ovr, fa.age);
    const faAgency = getPlayerAgency(fa.id, fa.name);
    const agencyScoreDelta = getAgencyNegotiationBonus(world.agentNetwork, faAgency.id).scoreDelta;
    const isTwoWay = exc === 'two_way';
    const rawScore = isTwoWay
      ? clamp(82 + persuasionBonus + agencyScoreDelta, 30, 99)
      : clamp(Math.round(interest.interestScore + roleDelta + persuasionBonus + agencyScoreDelta), 5, 99);

    const cbaValid = val.valid && ownerGate.allowed;
    const canAgreeNow = cbaValid && rawScore >= 74;

    let counterOfferTerms: DialogueLiveTerms['counterOfferTerms'] | undefined;
    let counterOfferNote: string | undefined;
    if (!canAgreeNow && !isTwoWay) {
      const preferredYears = fa.age <= 27 ? 4 : fa.age <= 32 ? 3 : 2;
      const askBase = interest.counterAsk?.firstYearSalary ?? Math.max(firstYearSalary * 1.12, fa.askingSalary);
      const bestLegal = findBestLegalFaException({
        userTeam,
        fa,
        desiredSalary: askBase,
        world,
      });
      const capLimit = Math.max(ceil.allowed ? ceil.maxSalary : 0, bestLegal.maxSalary);
      const maxYrsLimit = Math.max(ceil.maxYears, bestLegal.maxYears);
      const clampedAsk = Math.max(
        world.cba.vetMinCapHit,
        Math.min(capLimit > 0 ? capLimit : askBase, Math.round(askBase / 100_000) * 100_000)
      );
      const targetYears = Math.min(maxYrsLimit, Math.max(years, preferredYears));
      const targetRole: FaRolePromise = fa.ovr >= 78 ? 'starter' : fa.ovr >= 74 ? 'sixth_man' : 'rotation';
      counterOfferTerms = {
        years: targetYears,
        firstYearSalary: clampedAsk,
        option: 'PO',
        rolePromise: targetRole,
      };
      counterOfferNote = `${targetYears}년 첫해 ${formatMillions(clampedAsk)} · PO 포함 · ${ROLE_KR[targetRole]}`;
    }

    const quickPrompts: DialogueQuickPrompt[] = [
      {
        id: 'fa-vision',
        label: '🏆 우승 비전 + 역할 설득',
        text: `${userTeam.name}의 우승 도전에 꼭 필요한 조각입니다. ${ROLE_KR[rolePromise]} 역할로 팀을 함께 이끌어 주시죠.`,
        tone: 'vision',
      },
      {
        id: 'fa-sweeten',
        label: '💰 PO 포함 조건 상향',
        text: counterOfferTerms
          ? `첫해 ${formatMillions(counterOfferTerms.firstYearSalary ?? firstYearSalary)}에 ${counterOfferTerms.years ?? years}년, 플레이어 옵션(PO)까지 챙겨드리겠습니다.`
          : `현재 조건에 플레이어 옵션(PO)을 붙여 성의를 보이겠습니다.`,
        tone: 'money',
      },
      {
        id: 'fa-firm',
        label: '⚖️ 샐러리캡 한계 설명',
        text: `우리 팀 CBA 에이프런 상황상 지금이 합리적인 최선입니다. 대신 확실한 출전 시간과 신뢰를 보장하겠습니다.`,
        tone: 'firm',
      },
      ...(counterOfferTerms
        ? [
            {
              id: 'fa-accept-counter',
              label: '🤝 역제안 수락',
              text: `에이전트 측 역제안 조건(${counterOfferNote}) 그대로 수락하겠습니다. 계약서에 서명하시죠!`,
              tone: 'money' as DialogueTone,
            },
          ]
        : []),
    ];

    return {
      agreementScore: rawScore,
      cbaValid,
      cbaWarnings: warnings,
      summaryHeadline: `${years}년 ${formatMillions(totalVal)} (첫해 ${formatMillions(firstYearSalary)} · ${OPTION_KR[option]} · ${ROLE_KR[rolePromise]} · ${getExceptionLabel(exc)})`,
      counterOfferNote,
      counterOfferTerms,
      defaultQuickPrompts: quickPrompts,
      naturalFeedback: interest.agentComment,
      canAgreeNow,
    };
  }

  // 2. CONTRACT EXTENSION
  if (domain === 'contract_extension') {
    const player = userTeam.players.find((p) => p.id === targetId);
    if (!player) {
      return {
        agreementScore: 0,
        cbaValid: false,
        cbaWarnings: ['로스터에서 해당 선수를 찾을 수 없습니다.'],
        summaryHeadline: '선수 정보 없음',
        defaultQuickPrompts: [],
        naturalFeedback: '선수 정보를 찾을 수 없습니다.',
        canAgreeNow: false,
      };
    }

    const elig = evaluateExtensionEligibility(player, userTeam, world.cba, world.seasonStartYear);
    const offer: ExtensionOfferInput = {
      years: clamp(liveTerms.years ?? Math.min(4, elig.maxYears), elig.minYears, elig.maxYears),
      firstYearSalary: clamp(
        liveTerms.firstYearSalary ?? elig.recommendedSalary,
        elig.minFirstYearSalary,
        elig.maxFirstYearSalary
      ),
      option: liveTerms.option ?? 'none',
      hasNtc: Boolean(liveTerms.hasNtc),
    };
    const ev = evaluateExtensionOffer(player, userTeam, world.cba, world.seasonStartYear, offer);
    const extAgency = getPlayerAgency(player.id, player.name);
    const extAgencyDelta = getAgencyNegotiationBonus(world.agentNetwork, extAgency.id).scoreDelta;
    const score = clamp(Math.round(ev.probability + persuasionBonus + extAgencyDelta), 5, 99);
    const warnings: string[] = [];
    if (!elig.eligible && elig.reason) warnings.push(elig.reason);
    const cbaValid = elig.eligible;
    const canAgreeNow = cbaValid && score >= 72;

    let counterOfferTerms: DialogueLiveTerms['counterOfferTerms'] | undefined;
    let counterOfferNote: string | undefined;
    if (!canAgreeNow && elig.eligible) {
      const targetSal = clamp(
        Math.round(Math.max(offer.firstYearSalary * 1.09, elig.recommendedSalary * 1.04) / 100_000) * 100_000,
        elig.minFirstYearSalary,
        elig.maxFirstYearSalary
      );
      const targetYrs = Math.min(elig.maxYears, Math.max(offer.years, player.age >= 29 ? 4 : 3));
      counterOfferTerms = {
        years: targetYrs,
        firstYearSalary: targetSal,
        option: 'PO',
      };
      counterOfferNote = `${targetYrs}년 첫해 ${formatMillions(targetSal)} · PO 포함`;
    }

    const quickPrompts: DialogueQuickPrompt[] = [
      {
        id: 'ext-core',
        label: '🤝 프랜차이즈 핵심 신뢰 어필',
        text: `${player.name} 선수는 우리 팀 미래의 핵심입니다. 팀의 중심으로 오래 함께하며 우승을 만들고 싶습니다.`,
        tone: 'role_trust',
      },
      {
        id: 'ext-raise',
        label: '💰 적정가 상향 + PO 제시',
        text: counterOfferTerms
          ? `첫해 ${formatMillions(counterOfferTerms.firstYearSalary ?? offer.firstYearSalary)}에 ${counterOfferTerms.years ?? offer.years}년, 플레이어 옵션(PO)까지 넣겠습니다.`
          : `플레이어 옵션(PO)을 추가해 선수 측 유연성을 보장하겠습니다.`,
        tone: 'money',
      },
      {
        id: 'ext-cap',
        label: '⚖️ 샐러리캡 균형 호소',
        text: `로스터 보강과 우승 전력 유지를 위해 지금 조건이 팀과 선수 모두에게 가장 합리적인 균형점입니다.`,
        tone: 'vision',
      },
      ...(counterOfferTerms
        ? [
            {
              id: 'ext-accept',
              label: '✍️ 역제안 조건 수락',
              text: `좋습니다. 에이전트 측 역제안(${counterOfferNote}) 그대로 연장 계약에 합의하겠습니다.`,
              tone: 'money' as DialogueTone,
            },
          ]
        : []),
    ];

    return {
      agreementScore: score,
      cbaValid,
      cbaWarnings: warnings,
      summaryHeadline: `${offer.years}년 총액 ${formatMillions(ev.totalValue)} (첫해 ${formatMillions(offer.firstYearSalary)} · ${OPTION_KR[offer.option]}${offer.hasNtc ? ' · NTC' : ''})`,
      counterOfferNote,
      counterOfferTerms,
      defaultQuickPrompts: quickPrompts,
      naturalFeedback: ev.reasons[0] ?? ev.verdictLabel,
      canAgreeNow,
    };
  }

  // 3. 1R ROOKIE SCALE (80~120%)
  if (domain === 'rookie_scale') {
    const pickNum = liveTerms.pickNumber ?? 1;
    const draftYr = liveTerms.draftYear ?? world.seasonStartYear;
    const scalePct = clamp(liveTerms.rookieScalePct ?? 120, 80, 120);
    const growthMult = world.cba.salaryCap / 164_961_000;
    const terms = computeRookieScaleTerms(pickNum, scalePct, draftYr, growthMult);

    let baseScore = 96;
    if (scalePct >= 120) baseScore = 96;
    else if (scalePct >= 112) baseScore = 84;
    else if (scalePct >= 105) baseScore = 76;
    else if (scalePct >= 95) baseScore = 62;
    else baseScore = 46;

    const score = clamp(Math.round(baseScore + persuasionBonus), 15, 99);
    const canAgreeNow = score >= 74 || scalePct >= 115;

    let counterOfferTerms: DialogueLiveTerms['counterOfferTerms'] | undefined;
    let counterOfferNote: string | undefined;
    if (!canAgreeNow) {
      const targetPct = scalePct < 100 ? 115 : 120;
      counterOfferTerms = { rookieScalePct: targetPct };
      counterOfferNote = `루키 스케일 ${targetPct}% (1년차 ${formatMillions(computeRookieScaleTerms(pickNum, targetPct, draftYr, growthMult).year1Salary)})`;
    }

    const quickPrompts: DialogueQuickPrompt[] = [
      {
        id: 'rs-full',
        label: '✨ 120% 풀 스케일 즉시 대우',
        text: `1라운드 지명 신인에 대한 구단의 존중입니다. 관례대로 120% 풀 스케일로 바로 서명하시죠!`,
        tone: 'money',
      },
      {
        id: 'rs-role',
        label: '🌟 출전 기회 & 육성 비전 설득',
        text: `캡 유연성 확보를 위해 ${scalePct}%로 시작하지만, 신인 시즌부터 핵심 로테이션 기회와 최고의 육성을 보장하겠습니다.`,
        tone: 'role_trust',
      },
      {
        id: 'rs-mid',
        label: '⚖️ 110% 절충안 제안',
        text: `서로 한 발씩 양보해서 110% 루키 스케일로 합의하면 어떨까요?`,
        tone: 'firm',
      },
    ];

    return {
      agreementScore: score,
      cbaValid: true,
      cbaWarnings:
        scalePct < 95
          ? [`⚠️ ${scalePct}% 저가 압박 시 계약 후 선수 사기(${terms.moraleDelta}) 및 에이전트 관계에 페널티가 발생합니다.`]
          : [],
      summaryHeadline: `1R #${pickNum} · 스케일 ${scalePct}% (1년차 ${formatMillions(terms.year1Salary)} · 4년 총액 ${formatMillions(terms.totalFourYearValue)} · 2+2 TO)`,
      counterOfferNote,
      counterOfferTerms,
      defaultQuickPrompts: quickPrompts,
      naturalFeedback: terms.agentComment,
      canAgreeNow,
    };
  }

  // 4. BUYOUT (OWN WAIVE OR MARKET SIGN)
  if (domain === 'buyout') {
    if (liveTerms.buyoutMode === 'market_sign') {
      const cand = world.deadlineMarket?.buyoutMarket.find((c) => c.id === targetId);
      if (!cand) {
        return {
          agreementScore: 0,
          cbaValid: false,
          cbaWarnings: ['바이아웃 시장에서 해당 선수를 찾을 수 없습니다.'],
          summaryHeadline: '바이아웃 후보 없음',
          defaultQuickPrompts: [],
          naturalFeedback: '해당 바이아웃 선수를 찾을 수 없습니다.',
          canAgreeNow: false,
        };
      }
      const check = canSignBuyoutPlayer(userTeam, cand, world.cba, world.currentDate, world.seasonStartYear);
      const rolePromise = liveTerms.rolePromise ?? 'rotation';
      const gp = userTeam.wins + userTeam.losses;
      const winPct = gp >= 5 ? userTeam.wins / gp : 0.5 + (userTeam.teamOvr - 80) * 0.03;
      const contenderScore = Math.round(clamp(55 + (winPct - 0.45) * 85, 35, 92));
      const score = clamp(
        Math.round(contenderScore + roleAppealBonus(rolePromise, cand.player.ovr, cand.player.age) + persuasionBonus),
        10,
        99
      );
      const canAgreeNow = check.eligible && score >= 70;
      const counterOfferTerms = !canAgreeNow
        ? { rolePromise: (cand.player.ovr >= 78 ? 'starter' : 'sixth_man') as FaRolePromise }
        : undefined;
      const counterOfferNote = counterOfferTerms
        ? `역할 상향 요청: ${ROLE_KR[counterOfferTerms.rolePromise!]}`
        : undefined;

      const quickPrompts: DialogueQuickPrompt[] = [
        {
          id: 'bo-ring',
          label: '🏆 플레이오프 우승 도전 어필',
          text: `남은 시즌 플레이오프 우승을 노리는 우리 팀에서 베테랑의 경험이 절실합니다. 함께 반지에 도전합시다!`,
          tone: 'vision',
        },
        {
          id: 'bo-role',
          label: '🔥 식스맨/로테이션 출전 보장',
          text: `벤치 핵심 식스맨 역할을 보장하겠습니다. 클러치 타임에 코트 위에서 활약해 주세요.`,
          tone: 'role_trust',
        },
        {
          id: 'bo-apology',
          label: '🤝 진심 어린 영입 설득',
          text: `일할 베테랑 미니멈(${formatMillions(check.proratedSalary)})이지만, 내년 FA 가치를 끌어올릴 최고의 무대를 만들어 드리겠습니다.`,
          tone: 'apology',
        },
      ];

      return {
        agreementScore: score,
        cbaValid: check.eligible,
        cbaWarnings: check.eligible ? [] : [check.reason ?? 'CBA 바이아웃 영입 규정 위반'],
        summaryHeadline: `바이아웃 시장 영입 · 일할 베테랑 미니멈 ${formatMillions(check.proratedSalary)} · ${ROLE_KR[rolePromise]}`,
        counterOfferNote,
        counterOfferTerms,
        defaultQuickPrompts: quickPrompts,
        naturalFeedback: check.eligible
          ? `우승 가능성과 플레이오프 출전 역할을 확인 중입니다.`
          : (check.reason ?? '영입 불가'),
        canAgreeNow,
      };
    } else {
      // own_waive veteran buyout negotiation
      const pl = userTeam.players.find((p) => p.id === targetId);
      if (!pl) {
        return {
          agreementScore: 0,
          cbaValid: false,
          cbaWarnings: ['로스터에서 선수를 찾을 수 없습니다.'],
          summaryHeadline: '선수 없음',
          defaultQuickPrompts: [],
          naturalFeedback: '선수를 찾을 수 없습니다.',
          canAgreeNow: false,
        };
      }
      const giveback = clamp(liveTerms.buyoutGivebackPct ?? 20, 10, 30);
      const eligible = !pl.isTwoWay && (pl.isExpiring || pl.salary >= 6_000_000);
      // Higher giveback lowers player's natural acceptance; 15% is very easy (86), 20% is 72, 25% is 58, 30% is 44
      const baseScore = clamp(Math.round(86 - (giveback - 15) * 2.8 + persuasionBonus), 12, 99);
      const forgiven = Math.round(pl.salary * (giveback / 100));
      const deadCap = Math.max(0, pl.salary - forgiven);
      const canAgreeNow = eligible && baseScore >= 72;
      const counterGiveback = Math.max(14, Math.min(22, giveback - 4));
      const counterOfferTerms = !canAgreeNow ? { buyoutGivebackPct: counterGiveback } : undefined;
      const counterOfferNote = counterOfferTerms
        ? `연봉 반납률 ${counterGiveback}% (절감 ${formatMillions(Math.round(pl.salary * (counterGiveback / 100)))})`
        : undefined;

      const quickPrompts: DialogueQuickPrompt[] = [
        {
          id: 'bo-free',
          label: '🏆 우승팀 이적 자유 보장 어필',
          text: `플레이오프 컨텐더 팀으로 자유롭게 이적할 기회를 열어드리겠습니다. 연봉 ${giveback}% 반납으로 원만히 합의하시죠.`,
          tone: 'vision',
        },
        {
          id: 'bo-respect',
          label: '🙏 헌신 감사 & 배려',
          text: `그동안 팀을 위한 헌신에 진심으로 감사합니다. 서로 윈윈할 수 있도록 ${counterGiveback}% 반납선에서 빠르게 마무리하겠습니다.`,
          tone: 'apology',
        },
        {
          id: 'bo-firm',
          label: '⚖️ 샐러리캡 절감 필요성 설명',
          text: `구단 캡 구조상 최소 ${giveback}% 반납이 있어야 즉시 웨이버 방출을 승인할 수 있습니다.`,
          tone: 'firm',
        },
      ];

      return {
        agreementScore: baseScore,
        cbaValid: eligible,
        cbaWarnings: eligible
          ? []
          : ['만기 계약이거나 연봉 $6.0M 이상인 표준 계약 베테랑만 바이아웃 협상이 가능합니다.'],
        summaryHeadline: `${pl.name} 바이아웃 · 연봉 ${giveback}% 반납 (데드캡 ${formatMillions(forgiven)} 절감 → 잔여 ${formatMillions(deadCap)})`,
        counterOfferNote,
        counterOfferTerms,
        defaultQuickPrompts: quickPrompts,
        naturalFeedback: canAgreeNow
          ? `선수가 ${giveback}% 반납 조건에 동의할 의향이 있습니다.`
          : `에이전트가 ${giveback}% 반납은 과하다며 ${counterGiveback}% 수준을 희망합니다.`,
        canAgreeNow,
      };
    }
  }

  // 5. SIGN-AND-TRADE
  if (domain === 'sign_and_trade') {
    const prop = liveTerms.sntProposal;
    if (!prop || !world.freeAgency) {
      return {
        agreementScore: 0,
        cbaValid: false,
        cbaWarnings: ['오프시즌 FA 기간에만 사인앤트레이드 협상이 가능합니다.'],
        summaryHeadline: '사인앤트레이드 정보 없음',
        defaultQuickPrompts: [],
        naturalFeedback: '사인앤트레이드 기간이 아닙니다.',
        canAgreeNow: false,
      };
    }
    const val = validateSignAndTrade({
      teams: world.teams,
      freeAgents: world.freeAgents,
      freeAgency: world.freeAgency,
      proposal: prop,
      cba: world.cba,
      seasonStartYear: world.seasonStartYear,
    });
    const warnings = [...val.reasons];
    const sentOutSal = prop.sendPlayerIds.reduce((s, pid) => {
      const pl = userTeam.players.find((p) => p.id === pid);
      return s + (pl && !pl.isTwoWay ? pl.salary : 0);
    }, 0);
    const ownerGate = evaluateOwnerLuxuryTaxGate({
      team: userTeam,
      projectedPayroll: userTeam.payroll - sentOutSal + prop.firstYearSalary,
      context: 'snt',
      frontOffice: world.frontOffice,
      cba: world.cba,
      seasonStartYear: world.seasonStartYear,
      dealLabel: '사인앤트레이드',
    });
    if (!ownerGate.allowed && ownerGate.reason) {
      warnings.push(`구단주 예산 게이트: ${ownerGate.reason}`);
    }

    const ai = evaluateSignAndTradeAI({
      teams: world.teams,
      freeAgents: world.freeAgents,
      freeAgency: world.freeAgency,
      proposal: prop,
      cba: world.cba,
      seasonStartYear: world.seasonStartYear,
    });

    const originScore = ai.originAccepted ? 86 : 54;
    const combined = Math.round(ai.playerInterest * 0.55 + originScore * 0.45 + persuasionBonus);
    const score = clamp(combined, 8, 99);
    const cbaValid = val.valid && ownerGate.allowed;
    const canAgreeNow = cbaValid && ((ai.playerAccepted && ai.originAccepted) || score >= 75);

    const fa = world.freeAgents.find((f) => f.id === prop.faId);
    const origTeam = world.teams.find((t) => t.id === prop.originTeamId);
    const counterOfferTerms = !canAgreeNow
      ? {
          years: Math.max(3, Math.min(4, prop.years)),
          firstYearSalary: Math.round((prop.firstYearSalary * 1.08) / 100_000) * 100_000,
          option: 'PO' as ContractOptionType,
        }
      : undefined;
    const counterOfferNote = counterOfferTerms
      ? `${counterOfferTerms.years}년 첫해 ${formatMillions(counterOfferTerms.firstYearSalary!)} · PO 포함`
      : undefined;

    const quickPrompts: DialogueQuickPrompt[] = [
      {
        id: 'snt-winwin',
        label: '🤝 3자 윈윈 설득',
        text: `${origTeam?.abbr ?? '원소속 구단'}도 FA를 공짜로 잃는 대신 자산을 확보하고, 선수도 원하는 연봉과 우승 도전을 얻는 완벽한 윈윈입니다.`,
        tone: 'vision',
      },
      {
        id: 'snt-sweeten',
        label: '💰 연봉·PO 소폭 상향',
        text: counterOfferTerms
          ? `선수 조건을 ${counterOfferTerms.years}년 첫해 ${formatMillions(counterOfferTerms.firstYearSalary!)}, PO 포함으로 맞춰드리겠습니다.`
          : `플레이어 옵션(PO)을 포함해 선수 측 요구를 존중하겠습니다.`,
        tone: 'money',
      },
      {
        id: 'snt-firm',
        label: '⚖️ 1st Apron 하드캡 설명',
        text: `사인앤트레이드 영입 시 1st Apron 하드캡이 걸려 더 이상 연봉을 늘리기 어렵습니다. 이 선에서 합의하시죠.`,
        tone: 'firm',
      },
    ];

    return {
      agreementScore: score,
      cbaValid,
      cbaWarnings: warnings,
      summaryHeadline: `S&T ${fa?.name ?? ''} (${prop.years}년 첫해 ${formatMillions(prop.firstYearSalary)} · ${OPTION_KR[prop.option]}) ← ${origTeam?.abbr ?? ''}`,
      counterOfferNote,
      counterOfferTerms,
      defaultQuickPrompts: quickPrompts,
      naturalFeedback: `${ai.originComment} / ${ai.playerComment}`,
      canAgreeNow,
    };
  }

  // 6. REGULAR / 3-TEAM TRADE NEGOTIATION
  if (domain === 'trade_negotiation') {
    const prop = liveTerms.tradeProposal;
    if (!prop) {
      return {
        agreementScore: 0,
        cbaValid: false,
        cbaWarnings: ['트레이드 제안 패키지가 비어 있습니다.'],
        summaryHeadline: '트레이드 패키지 없음',
        defaultQuickPrompts: [],
        naturalFeedback: '트레이드 자산을 먼저 구성하세요.',
        canAgreeNow: false,
      };
    }

    const teamsMap = new Map(world.teams.map((t) => [t.id, t]));
    const cbaRes = validateMultiTeamTradeCBA(
      teamsMap,
      prop,
      world.cba,
      world.currentDate,
      world.seasonStartYear,
      { enforceSecondApron: world.leagueSettings.enforceSecondApron }
    );
    const warnings = [...cbaRes.reasons];

    const userPostPayroll = cbaRes.perTeam[userTeam.id]?.postPayroll ?? userTeam.payroll;
    const ownerGate = evaluateOwnerLuxuryTaxGate({
      team: userTeam,
      projectedPayroll: userPostPayroll,
      context: 'trade',
      frontOffice: world.frontOffice,
      cba: world.cba,
      seasonStartYear: world.seasonStartYear,
    });
    if (!ownerGate.allowed && ownerGate.reason) {
      warnings.push(`구단주 예산 게이트: ${ownerGate.reason}`);
    }

    const aiEval = evaluateMultiTeamTradeAI(
      teamsMap,
      prop,
      userTeam.id,
      world.teams,
      world.currentDate,
      world.seasonStartYear,
      world.leagueSettings.tradeDifficulty,
      world.cba
    );

    const worstEval =
      [...aiEval.evaluations].sort((a, b) => a.ratio - a.threshold - (b.ratio - b.threshold))[0] ??
      aiEval.evaluations[0];

    // Map (ratio / threshold) into 0..100 score; ratio === threshold => 76
    const ratioEdge = worstEval ? worstEval.ratio / Math.max(0.5, worstEval.threshold) : 1;
    const baseScore = clamp(Math.round(76 + (ratioEdge - 1) * 115), 8, 97);
    const score = clamp(Math.round(baseScore + persuasionBonus), 8, 99);
    const cbaValid = cbaRes.valid && ownerGate.allowed;

    // Persuasion can close borderline deals (within 7% of threshold!) without breaking realism
    const borderlinePersuaded =
      Boolean(worstEval) &&
      worstEval.ratio >= worstEval.threshold - 0.075 &&
      score >= 76;
    const canAgreeNow = cbaValid && (aiEval.allAccepted || borderlinePersuaded);

    let counterOfferTerms: DialogueLiveTerms['counterOfferTerms'] | undefined;
    let counterOfferNote: string | undefined;

    if (cbaRes.valid && !aiEval.allAccepted) {
      const counter = generateAiCounterOfferForProposal({
        teams: world.teams,
        userTeamId: userTeam.id,
        proposal: prop,
        cba: world.cba,
        currentDate: world.currentDate,
        seasonStartYear: world.seasonStartYear,
        tradeDifficulty: world.leagueSettings.tradeDifficulty,
        enforceSecondApron: world.leagueSettings.enforceSecondApron,
      });
      if (counter.found && counter.counterProposal) {
        counterOfferTerms = { tradeProposal: counter.counterProposal };
        counterOfferNote = counter.summary;
      }
    }

    const quickPrompts: DialogueQuickPrompt[] = [
      {
        id: 'tr-fit',
        label: '📊 양 팀 로스터 핏 강조',
        text: `양 팀 타임라인과 로스터 균형에 딱 맞는 공정한 딜입니다. 이 패키지로 오늘 바로 리그 사무국에 트레이드 콜을 넣으시죠.`,
        tone: 'firm',
      },
      {
        id: 'tr-unprotect',
        label: '🎯 픽 보호 완화 / 스왑 제안',
        text: `우리 1라운드 픽 보호 조건을 완화하거나 픽 스왑 옵션을 열어두겠습니다. 그 대신 선수 구성은 그대로 가시죠.`,
        tone: 'money',
      },
      {
        id: 'tr-vision',
        label: '🤝 향후 거래 신뢰 강조',
        text: `단장님 구단의 방향성(${worstEval?.liveStance ?? '전략'})을 존중해 성의껏 맞췄습니다. 빠르게 합의해 다음 무브를 준비하시죠.`,
        tone: 'vision',
      },
      ...(counterOfferTerms
        ? [
            {
              id: 'tr-accept-counter',
              label: '✨ AI 역제안 패키지 수락',
              text: `좋습니다. 단장님이 역제안하신 조건(${counterOfferNote}) 그대로 수락하겠습니다. 거래 확정하시죠!`,
              tone: 'money' as DialogueTone,
            },
          ]
        : []),
    ];

    return {
      agreementScore: score,
      cbaValid,
      cbaWarnings: warnings,
      summaryHeadline: formatTradeProposalHeadline(prop, world.teams, userTeam.id),
      counterOfferNote,
      counterOfferTerms,
      defaultQuickPrompts: quickPrompts,
      naturalFeedback: worstEval?.comment ?? '제안을 검토 중입니다.',
      canAgreeNow,
    };
  }

  // 7. DRAFT NIGHT TRADE
  if (domain === 'draft_trade') {
    const prop = liveTerms.draftTradeProposal;
    if (!prop || !world.offseason || world.offseason.stage !== 'draft') {
      return {
        agreementScore: 0,
        cbaValid: false,
        cbaWarnings: ['현재 드래프트가 진행 중이 아닙니다.'],
        summaryHeadline: '드래프트 트레이드 불가',
        defaultQuickPrompts: [],
        naturalFeedback: '드래프트 진행 중에만 협상 가능합니다.',
        canAgreeNow: false,
      };
    }

    const cbaRes = validateDraftNightTrade({
      teams: world.teams,
      userTeamId: userTeam.id,
      offseason: world.offseason,
      proposal: prop,
      cba: world.cba,
      seasonStartYear: world.seasonStartYear,
    });
    const aiEval = evaluateDraftNightTradeAI({
      teams: world.teams,
      userTeamId: userTeam.id,
      offseason: world.offseason,
      proposal: prop,
      seasonStartYear: world.seasonStartYear,
    });

    const ratioEdge = aiEval.ratio / Math.max(0.5, aiEval.threshold);
    const baseScore = clamp(Math.round(76 + (ratioEdge - 1) * 115), 10, 97);
    const score = clamp(Math.round(baseScore + persuasionBonus), 10, 99);
    const canAgreeNow =
      cbaRes.valid &&
      (aiEval.accepted || (aiEval.ratio >= aiEval.threshold - 0.07 && score >= 76));

    // Try building a clean future-pick sweetener counter-offer if rejected
    let counterOfferTerms: DialogueLiveTerms['counterOfferTerms'] | undefined;
    let counterOfferNote: string | undefined;
    if (cbaRes.valid && !aiEval.accepted) {
      const avail = getFutureTradablePicksForDraftNight(userTeam, world.offseason.draftYear).filter(
        (pk) =>
          !prop.userGiveFuturePicks.some((u) => u.year === pk.year && u.round === pk.round)
      );
      const tryList = [
        ...avail.filter((p) => p.round === '2R').slice(0, 2),
        ...avail.filter((p) => p.round === '1R').slice(0, 1),
      ];
      for (const addPk of tryList) {
        const candidate: DraftNightTradeProposal = {
          ...prop,
          userGiveFuturePicks: [
            ...prop.userGiveFuturePicks,
            {
              year: addPk.year,
              round: addPk.round,
              desc: addPk.desc,
              protection: addPk.round === '1R' ? 'top10' : undefined,
            },
          ],
        };
        const candVal = validateDraftNightTrade({
          teams: world.teams,
          userTeamId: userTeam.id,
          offseason: world.offseason,
          proposal: candidate,
          cba: world.cba,
          seasonStartYear: world.seasonStartYear,
        });
        const candAi = evaluateDraftNightTradeAI({
          teams: world.teams,
          userTeamId: userTeam.id,
          offseason: world.offseason,
          proposal: candidate,
          seasonStartYear: world.seasonStartYear,
        });
        if (candVal.valid && candAi.accepted) {
          counterOfferTerms = { draftTradeProposal: candidate };
          counterOfferNote =
            addPk.round === '1R'
              ? `${addPk.year} 1R (Top-10 보호) 추가`
              : `${addPk.year} 2R 미래 지명권 1장 추가`;
          break;
        }
      }
    }

    const quickPrompts: DialogueQuickPrompt[] = [
      {
        id: 'dt-clock',
        label: '⏱️ 워룸 타이머 압박 · 즉시 결단 요청',
        text: `지명 시계가 흐르고 있습니다! 우리 패키지가 드래프트 보드 가치상 가장 확실한 오퍼입니다. 지금 바로 승인하시죠.`,
        tone: 'firm',
      },
      {
        id: 'dt-protect',
        label: '🎯 미래 1R 보호 완화 제안',
        text: `미래 1라운드 픽 보호를 풀고 비보호로 맞춰드릴 의향이 있습니다. 대신 지금 순번을 넘겨주세요.`,
        tone: 'money',
      },
      ...(counterOfferTerms
        ? [
            {
              id: 'dt-accept-counter',
              label: '✨ 워룸 역제안 수락',
              text: `좋습니다. ${counterOfferNote} 조건 그대로 받아들이겠습니다. 드래프트 본부에 즉시 보고하시죠!`,
              tone: 'money' as DialogueTone,
            },
          ]
        : []),
    ];

    return {
      agreementScore: score,
      cbaValid: cbaRes.valid,
      cbaWarnings: cbaRes.reasons,
      summaryHeadline: formatDraftProposalHeadline(prop, world.teams, userTeam.id),
      counterOfferNote,
      counterOfferTerms,
      defaultQuickPrompts: quickPrompts,
      naturalFeedback: aiEval.comment,
      canAgreeNow,
    };
  }

  // 8. PHASE 34: 1:1 PLAYER LOCKER ROOM MEETING
  if (domain === 'player_meeting') {
    const topic = liveTerms.meetingTopic;
    const selected = liveTerms.selectedChoice ?? topic?.choices[0];
    const baseScore =
      selected?.tone === 'supportive' ? 88 : selected?.tone === 'balanced' ? 82 : 76;
    const score = clamp(Math.round(baseScore + persuasionBonus), 35, 99);
    return {
      agreementScore: score,
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: `${topic?.playerName ?? '선수'} 면담 · ${selected?.label.slice(0, 32) ?? '방향 협의 중'}`,
      defaultQuickPrompts: [],
      naturalFeedback: selected?.effectHint ?? '선수와 라커룸 면담을 진행 중입니다.',
      canAgreeNow: Boolean(selected),
    };
  }

  // 9. PHASE 34: ROLE PROMISE AUDIT MEETING
  if (domain === 'role_promise_meeting') {
    const pl = userTeam.players.find((p) => p.id === targetId);
    const res = liveTerms.rolePromiseResolution ?? 'renegotiate_role';
    const baseScore = res === 'promote_starter' ? 92 : res === 'firm_stance' ? 76 : 66;
    const score = clamp(Math.round(baseScore + persuasionBonus), 15, 99);
    const canAgreeNow = score >= 74;
    return {
      agreementScore: score,
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: `${pl?.name ?? '선수'} 역할 약속 면담 · ${formatRoleResolutionLabel(res)}`,
      defaultQuickPrompts: [],
      naturalFeedback:
        res === 'promote_starter'
          ? '주전 복귀 약속에 선수가 크게 안도합니다.'
          : res === 'firm_stance'
            ? '구단 원칙을 단호히 전달했습니다.'
            : '식스맨/로테이션 재협상을 설득 중입니다.',
      canAgreeNow,
    };
  }

  // 10. PHASE 34: OFFICIAL GM PRESS CONFERENCE
  if (domain === 'press_conference') {
    const pq = liveTerms.pressQuestion;
    const selected = liveTerms.selectedChoice ?? pq?.choices[0];
    const score = clamp(Math.round(84 + persuasionBonus), 40, 99);
    return {
      agreementScore: score,
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: `공식 기자회견 (${pq?.outlet ?? '언론'}) · ${selected?.label.slice(0, 30) ?? '입장 정리'}`,
      defaultQuickPrompts: [],
      naturalFeedback: selected?.effectHint ?? '기자단 질의응답을 진행 중입니다.',
      canAgreeNow: Boolean(selected),
    };
  }

  // 11. PHASE 34: OWNER LUXURY TAX / 2ND APRON BUDGET APPROVAL MEETING
  if (domain === 'owner_budget') {
    const ctx = liveTerms.ownerBudgetContext;
    const projectedPayroll = ctx?.projectedPayroll ?? Math.max(userTeam.payroll + 12_000_000, world.cba.secondApron + 3_000_000);
    const gate = evaluateOwnerLuxuryTaxGate({
      team: userTeam,
      projectedPayroll,
      context: ctx?.context ?? 'trade',
      frontOffice: world.frontOffice,
      cba: world.cba,
      seasonStartYear: world.seasonStartYear,
      dealLabel: ctx?.dealLabel,
    });
    const baseProb = gate.requiresApproval ? gate.approvalChancePct : 95;
    const score = clamp(Math.round(baseProb + persuasionBonus * 1.4), 12, 99);
    const canAgreeNow = !gate.requiresApproval || score >= 74;
    return {
      agreementScore: score,
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: `구단주 예산 면담 · 목표 페이롤 ${formatMillions(projectedPayroll)} (추가 사치세 +${formatMillions(gate.luxuryTaxDelta)})`,
      defaultQuickPrompts: [],
      naturalFeedback: gate.reason ?? '사전 승인된 예산 범위 내 요청입니다.',
      canAgreeNow,
    };
  }

  // 12. PHASE 34 + 35-D: HEAD COACH & STAFF MULTI-YEAR CONTRACT NEGOTIATION
  if (domain === 'staff_interview') {
    const cand = liveTerms.staffCandidate;
    if (!cand) {
      return {
        agreementScore: 0,
        cbaValid: false,
        cbaWarnings: ['스태프 후보 정보를 찾을 수 없습니다.'],
        summaryHeadline: '후보 정보 없음',
        defaultQuickPrompts: [],
        naturalFeedback: '스태프 후보 정보를 찾을 수 없습니다.',
        canAgreeNow: false,
      };
    }
    const askingSalary = liveTerms.staffAskingSalary ?? cand.salary;
    const offeredSalary = liveTerms.firstYearSalary ?? cand.salary;
    const offeredYears = clamp(liveTerms.years ?? cand.yearsLeft, 2, 5);
    const hasBuyoutClause = Boolean(liveTerms.staffBuyoutClause);

    const ensured = ensureTeamStaff(userTeam);
    const syn = computeTeamStaffSynergy(ensured);
    const staffBudget = world.frontOffice?.staffBudget ?? 16_000_000;
    const projectedTotal =
      cand.role === 'head_coach'
        ? syn.assistantPayroll + offeredSalary
        : syn.totalStaffPayroll - (ensured.staff?.[cand.role]?.salary ?? 0) + offeredSalary;
    const withinBudget = projectedTotal <= staffBudget;
    const warnings = withinBudget
      ? []
      : [`스태프 예산 초과: 예상 총액 ${formatMillions(projectedTotal)} > 구단 한도 ${formatMillions(staffBudget)}`];

    const salRatio = offeredSalary / Math.max(500_000, askingSalary);
    let salaryMod = 0;
    if (salRatio >= 1.12) salaryMod = 18;
    else if (salRatio >= 1.03) salaryMod = 11;
    else if (salRatio >= 0.98) salaryMod = 4;
    else if (salRatio >= 0.90) salaryMod = -6;
    else if (salRatio >= 0.82) salaryMod = -16;
    else salaryMod = -28;

    const yearsMod = offeredYears >= 4 ? 7 : offeredYears === 3 ? 2 : -5;
    const buyoutMod = hasBuyoutClause ? 6 : 0;

    const baseScore = clamp(
      Math.round(58 + (userTeam.teamOvr - 76) * 1.1 + (cand.rating >= 88 ? -5 : 3) + salaryMod + yearsMod + buyoutMod),
      20,
      95
    );
    const score = clamp(Math.round(baseScore + persuasionBonus * 1.25), 12, 99);
    const canAgreeNow = withinBudget && score >= 72;

    let counterOfferTerms: DialogueLiveTerms['counterOfferTerms'] | undefined;
    let counterOfferNote: string | undefined;
    if (!canAgreeNow) {
      const targetSal = Math.round(Math.max(offeredSalary * 1.08, askingSalary * 1.02) / 100_000) * 100_000;
      const targetYears = Math.max(offeredYears, cand.rating >= 87 ? 4 : 3);
      counterOfferTerms = {
        firstYearSalary: targetSal,
        years: clamp(targetYears, 2, 5),
      };
      counterOfferNote = `${clamp(targetYears, 2, 5)}년 · 연봉 ${formatMillions(targetSal)}${!hasBuyoutClause ? ' · 바이아웃 보호 조항 포함 희망' : ''}`;
    }

    const totalVal = offeredSalary * offeredYears;
    return {
      agreementScore: score,
      cbaValid: withinBudget,
      cbaWarnings: warnings,
      summaryHeadline: `${cand.name} · ${offeredYears}년 총액 ${formatMillions(totalVal)} (연 ${formatMillions(offeredSalary)}${hasBuyoutClause ? ' · 바이아웃 보호' : ''})`,
      counterOfferNote,
      counterOfferTerms,
      defaultQuickPrompts: [],
      naturalFeedback: withinBudget
        ? `연봉 ${formatMillions(offeredSalary)} × ${offeredYears}년 조건과 전술적 자율성을 논의 중입니다.`
        : warnings[0],
      canAgreeNow,
    };
  }

  // 13. PHASE 34: INBOX & NARRATIVE MODAL DECISION DIALOGUE
  if (domain === 'inbox_event') {
    const evt = liveTerms.inboxEventRef?.event;
    const selected = liveTerms.selectedChoice ?? evt?.choices[0];
    const score = clamp(Math.round(86 + persuasionBonus), 50, 99);
    return {
      agreementScore: score,
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: `${evt?.title ?? '구단 협의'} · ${selected?.label.slice(0, 30) ?? '방향 협의'}`,
      defaultQuickPrompts: [],
      naturalFeedback: selected?.effectHint ?? '대응 방향을 최종 확인 중입니다.',
      canAgreeNow: Boolean(selected),
    };
  }

  return {
    agreementScore: 50,
    cbaValid: true,
    cbaWarnings: [],
    summaryHeadline: '협상 진행 중',
    defaultQuickPrompts: [],
    naturalFeedback: '조건을 논의 중입니다.',
    canAgreeNow: false,
  };
}

/**
 * 13개 도메인(계약·트레이드 7종 + 라커룸·구단주·언론·스태프·소식함 6종) 협상실 세션을 생성한다.
 */
export function createNegotiationDialogueSession(
  req: OpenDialogueRequest,
  world: DialogueWorldContext
): { session: DialogueSession | null; error?: string } {
  const userTeam = world.teams.find((t) => t.id === world.userTeamId);
  if (!userTeam) return { session: null, error: '사용자 구단 정보를 찾을 수 없습니다.' };

  let domainLabel = '';
  let targetId = '';
  let targetName = '';
  let cooldownKey = '';
  let cooldownDaysOnFail = 5;
  let counterparty: DialogueCounterpartyProfile;
  let liveTerms: DialogueLiveTerms;
  let voice: DialogueVoiceStyle = 'star_shark';
  let speechPlayerName = '';
  let speechPartnerTeam: Team | undefined;
  let speechAskingSalary = 0;
  let speechCurrentSalary = 0;
  let speechPickNumber = 1;
  let speechBuyoutMode: 'own_waive' | 'market_sign' | undefined;
  let speechPrevTeamAbbr: string | undefined;
  const speechPersonality: SpeechPersonalityContext = {
    teamWinPct: getTeamWinPct(userTeam),
    ownerArchetype: world.frontOffice?.ownerArchetype,
  };

  if (req.domain === 'fa_negotiation') {
    const fa = world.freeAgents.find((f) => f.id === req.faId);
    if (!fa) return { session: null, error: '해당 FA 선수를 찾을 수 없습니다.' };
    const usage = world.freeAgency?.teamExceptions[userTeam.id] ?? createEmptyExceptionUsage();
    const sheet = computeTeamCapSheet(userTeam, world.freeAgents, world.cba, usage);
    const ceil = getExceptionCeilingForFa(req.exceptionUsed, fa, sheet, world.cba);
    const prio = fa.priorities ?? buildFaPriorityProfile(fa.id, fa.ovr, fa.age, Boolean(fa.prevTeamId));
    const agencyMeta = getPlayerAgency(fa.id, fa.name);
    const agencyBonus = getAgencyNegotiationBonus(world.agentNetwork, agencyMeta.id);
    const agent = agencyMeta.koreanLeadAgent;

    voice = inferVoiceStyle({
      domain: 'fa_negotiation',
      priorityLabel: prio.label,
      age: fa.age,
      ovr: fa.ovr,
    });
    speechPlayerName = fa.name;
    speechAskingSalary = fa.askingSalary;
    speechPersonality.playerAge = fa.age;
    speechPersonality.playerOvr = fa.ovr;
    speechPersonality.archetypeName = getPlayerArchetypeNameKo(fa);

    domainLabel = 'FA 계약 협상실';
    targetId = fa.id;
    targetName = `${fa.name} (${fa.pos} · OVR ${fa.ovr} · ${fa.age}세)`;
    cooldownKey = `fa_negotiation:${fa.id}`;
    cooldownDaysOnFail = 5;
    counterparty = {
      name: `${fa.name} 에이전트`,
      title: `${agent} · ${agencyBonus.tierLabel}`,
      subtitle: `${fa.pos} · OVR ${fa.ovr} · ${fa.age}세 · 희망 연봉 ${formatMillions(fa.askingSalary)}`,
      badgeLabel: prio.label,
      accentColor: '#38bdf8',
      avatarAbbr: fa.pos.slice(0, 2),
      priorities: [
        { label: '연봉 규모', weightPct: Math.round(prio.money * 100), color: '#fdb927' },
        { label: '우승 경쟁력', weightPct: Math.round(prio.contender * 100), color: '#e8174b' },
        { label: '출전 역할', weightPct: Math.round(prio.role * 100), color: '#38bdf8' },
        { label: '원소속 충성', weightPct: Math.round(prio.loyalty * 100), color: '#34d399' },
      ],
      stanceNote: `${fa.name} 측은 ${prio.label} 성향입니다. (${agencyMeta.name} 관계 ${agencyBonus.score}/100 · 초기 보정 ${agencyBonus.scoreDelta >= 0 ? `+${agencyBonus.scoreDelta}%` : `${agencyBonus.scoreDelta}%`})`,
    };
    liveTerms = {
      years: req.years,
      minYears: 1,
      maxYears: Math.max(1, ceil.maxYears),
      firstYearSalary: req.firstYearSalary,
      minSalary: req.exceptionUsed === 'two_way' ? world.cba.twoWaySalary : world.cba.vetMinCapHit,
      maxSalary: Math.max(world.cba.vetMinCapHit, ceil.allowed ? ceil.maxSalary : req.firstYearSalary),
      askingSalary: fa.askingSalary,
      option: req.option,
      hasNtc: req.hasNtc,
      canOfferNtc: fa.prevTeamId === userTeam.id && fa.age >= 26,
      rolePromise: req.rolePromise,
      exceptionUsed: req.exceptionUsed,
      raisePct: ceil.raisePct,
      agencyId: agencyMeta.id,
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: '',
    };
  } else if (req.domain === 'contract_extension') {
    const pl = userTeam.players.find((p) => p.id === req.playerId);
    if (!pl) return { session: null, error: '해당 선수를 로스터에서 찾을 수 없습니다.' };
    const elig = evaluateExtensionEligibility(pl, userTeam, world.cba, world.seasonStartYear);
    if (!elig.eligible) return { session: null, error: elig.reason ?? '연장 계약 자격이 없습니다.' };
    const agencyMeta = getPlayerAgency(pl.id, pl.name);
    const agencyBonus = getAgencyNegotiationBonus(world.agentNetwork, agencyMeta.id);
    const agent = agencyMeta.koreanLeadAgent;

    voice = inferVoiceStyle({
      domain: 'contract_extension',
      age: pl.age,
      ovr: pl.ovr,
    });
    speechPlayerName = pl.name;
    speechAskingSalary = elig.recommendedSalary;
    speechPersonality.playerAge = pl.age;
    speechPersonality.playerOvr = pl.ovr;
    speechPersonality.archetypeName = getPlayerArchetypeNameKo(pl);

    domainLabel = '연장 계약 협상실';
    targetId = pl.id;
    targetName = `${pl.name} (${pl.pos} · OVR ${pl.ovr} · ${pl.age}세)`;
    cooldownKey = `contract_extension:${pl.id}`;
    cooldownDaysOnFail = 7;
    counterparty = {
      name: `${pl.name} 에이전트`,
      title: `${agent} · ${elig.kindLabel}`,
      subtitle: `현재 연봉 ${formatMillions(pl.salary)} · CBA 최대 ${formatMillions(elig.maxFirstYearSalary)} (${elig.maxYears}년)`,
      badgeLabel: elig.supermaxEligible ? '슈퍼맥스 자격' : elig.roseRuleEligible ? '로즈 룰 자격' : '연장 협상',
      accentColor: '#fdb927',
      avatarAbbr: pl.pos.slice(0, 2),
      priorities: [
        { label: '시장가 보장', weightPct: 48, color: '#fdb927' },
        { label: '계약 기간·옵션', weightPct: 24, color: '#38bdf8' },
        { label: '팀 경쟁력', weightPct: 16, color: '#e8174b' },
        { label: '구단 신뢰', weightPct: 12, color: '#34d399' },
      ],
      stanceNote: `${elig.kindLabel} 범위 내에서 추천 기준가 ${formatMillions(elig.recommendedSalary)}를 눈여겨보고 있습니다. (${agencyMeta.name} 관계 ${agencyBonus.score}/100)`,
    };
    liveTerms = {
      years: clamp(req.offer.years, elig.minYears, elig.maxYears),
      minYears: elig.minYears,
      maxYears: elig.maxYears,
      firstYearSalary: clamp(req.offer.firstYearSalary, elig.minFirstYearSalary, elig.maxFirstYearSalary),
      minSalary: elig.minFirstYearSalary,
      maxSalary: elig.maxFirstYearSalary,
      askingSalary: elig.recommendedSalary,
      option: req.offer.option,
      hasNtc: req.offer.hasNtc,
      canOfferNtc: (elig.yos ?? 0) >= 8,
      raisePct: elig.annualRaisePct,
      agencyId: agencyMeta.id,
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: '',
    };
  } else if (req.domain === 'rookie_scale') {
    const deal = world.offseason?.pendingRookieScaleDeals?.find((d) => d.playerId === req.playerId);
    if (!deal) return { session: null, error: '해당 1라운드 신인 스케일 계약 대기 정보를 찾을 수 없습니다.' };
    const growthMult = world.cba.salaryCap / 164_961_000;
    const t120 = computeRookieScaleTerms(deal.pickNumber, 120, deal.draftYear, growthMult);
    const agencyMeta = getPlayerAgency(deal.playerId, deal.playerName);

    voice = 'growth_mentor';
    speechPlayerName = deal.playerName;
    speechPickNumber = deal.pickNumber;

    domainLabel = '1R 루키 스케일 협상실';
    targetId = deal.playerId;
    targetName = `1R #${deal.pickNumber} ${deal.playerName} (${deal.pos})`;
    cooldownKey = `rookie_scale:${deal.playerId}`;
    cooldownDaysOnFail = 3;
    counterparty = {
      name: `${deal.playerName} 에이전트`,
      title: `${pickAgentName(deal.playerId, deal.playerName)} · 1R #${deal.pickNumber} 지명`,
      subtitle: `100% 기준 ${formatMillions(t120.scale100Salary)} · 120% 풀 스케일 ${formatMillions(t120.year1Salary)}`,
      badgeLabel: '2+2 팀 옵션 구조',
      accentColor: '#34d399',
      avatarAbbr: `#${deal.pickNumber}`,
      priorities: [
        { label: '120% 관례 존중', weightPct: 55, color: '#34d399' },
        { label: '루키 육성·역할', weightPct: 30, color: '#38bdf8' },
        { label: '에이전트 관계', weightPct: 15, color: '#fdb927' },
      ],
      stanceNote: 'NBA 1라운드 신인 대부분은 120% 풀 스케일로 계약합니다. 120% 예우 시 에이전시 신뢰도가 크게 상승합니다.',
    };
    liveTerms = {
      pickNumber: deal.pickNumber,
      draftYear: deal.draftYear,
      rookieScalePct: clamp(req.scalePct, 80, 120),
      agencyId: agencyMeta.id,
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: '',
    };
  } else if (req.domain === 'buyout') {
    if (req.mode === 'market_sign') {
      const cand = world.deadlineMarket?.buyoutMarket.find((c) => c.id === req.targetId);
      if (!cand) return { session: null, error: '해당 바이아웃 시장 선수를 찾을 수 없습니다.' };
      const prorated = computeProratedVetMin(world.currentDate, world.seasonStartYear, world.cba);

      voice = 'ring_veteran';
      speechPlayerName = cand.player.name;
      speechBuyoutMode = 'market_sign';
      speechPrevTeamAbbr = cand.prevTeamAbbr;

      domainLabel = '바이아웃 영입 면담실';
      targetId = cand.id;
      targetName = `${cand.player.name} (${cand.player.pos} · OVR ${cand.player.ovr} · ${cand.player.age}세)`;
      cooldownKey = `buyout_sign:${cand.id}`;
      cooldownDaysOnFail = 5;
      counterparty = {
        name: `${cand.player.name} & 에이전트`,
        title: `바이아웃 FA (전 ${cand.prevTeamAbbr} · 직전 ${formatMillions(cand.previousSalary)})`,
        subtitle: `일할 베테랑 미니멈 ${formatMillions(prorated)} · 플레이오프 우승 도전 희망`,
        badgeLabel: '바이아웃 영입',
        accentColor: '#a78bfa',
        avatarAbbr: cand.player.pos.slice(0, 2),
        priorities: [
          { label: '플레이오프 우승 가능성', weightPct: 55, color: '#e8174b' },
          { label: '확실한 출전 역할', weightPct: 35, color: '#38bdf8' },
          { label: '구단 신뢰', weightPct: 10, color: '#34d399' },
        ],
        stanceNote: '금전보다는 플레이오프 컨텐더 합류와 확실한 로테이션 역할을 최우선으로 봅니다.',
      };
      liveTerms = {
        buyoutMode: 'market_sign',
        buyoutCandidateId: cand.id,
        rolePromise: req.initialRolePromise ?? (cand.player.ovr >= 78 ? 'sixth_man' : 'rotation'),
        firstYearSalary: prorated,
        cbaValid: true,
        cbaWarnings: [],
        summaryHeadline: '',
      };
    } else {
      const pl = userTeam.players.find((p) => p.id === req.targetId);
      if (!pl) return { session: null, error: '선수를 찾을 수 없습니다.' };

      voice = 'loyal_franchise';
      speechPlayerName = pl.name;
      speechCurrentSalary = pl.salary;
      speechBuyoutMode = 'own_waive';

      domainLabel = '바이아웃 합의 협상실';
      targetId = pl.id;
      targetName = `${pl.name} (${pl.pos} · OVR ${pl.ovr} · 연봉 ${formatMillions(pl.salary)})`;
      cooldownKey = `buyout_waive:${pl.id}`;
      cooldownDaysOnFail = 5;
      counterparty = {
        name: `${pl.name} 에이전트`,
        title: `${pickAgentName(pl.id)} · 바이아웃 방출 협상`,
        subtitle: `잔여 연봉 ${formatMillions(pl.salary)} · 반납률에 따라 데드캡 절감`,
        badgeLabel: '데드캡 절감 협상',
        accentColor: '#f59e0b',
        avatarAbbr: pl.pos.slice(0, 2),
        priorities: [
          { label: '연봉 보전 (낮은 반납률)', weightPct: 50, color: '#fdb927' },
          { label: '우승팀 이적 자유', weightPct: 35, color: '#38bdf8' },
          { label: '원만한 결별', weightPct: 15, color: '#34d399' },
        ],
        stanceNote: '플레이오프 팀 이적 기회를 얻는 대신 연봉의 15~22% 수준 반납을 고려 중입니다.',
      };
      liveTerms = {
        buyoutMode: 'own_waive',
        buyoutGivebackPct: clamp(req.initialGivebackPct ?? 20, 10, 30),
        firstYearSalary: pl.salary,
        cbaValid: true,
        cbaWarnings: [],
        summaryHeadline: '',
      };
    }
  } else if (req.domain === 'sign_and_trade') {
    const fa = world.freeAgents.find((f) => f.id === req.proposal.faId);
    const origTeam = world.teams.find((t) => t.id === req.proposal.originTeamId);
    if (!fa || !origTeam) return { session: null, error: '사인앤트레이드 대상 선수/구단을 찾을 수 없습니다.' };

    voice = 'balanced_trader';
    speechPlayerName = fa.name;
    speechPartnerTeam = origTeam;

    domainLabel = '사인앤트레이드(S&T) 3자 협상실';
    targetId = fa.id;
    targetName = `${fa.name} ← ${origTeam.abbr} (S&T)`;
    cooldownKey = `sign_and_trade:${fa.id}:${origTeam.id}`;
    cooldownDaysOnFail = 6;
    counterparty = {
      name: `${origTeam.gm.name} GM & ${fa.name} 측`,
      title: `${getKoreanTeamFull(origTeam)} 단장 + FA 에이전트 3자 회의`,
      subtitle: `1st Apron 하드캡 · BYC 50% 매칭 적용 · 3~4년 계약`,
      badgeLabel: '3자 사인앤트레이드',
      accentColor: '#ec4899',
      avatarAbbr: origTeam.abbr,
      priorities: [
        { label: '선수 계약 만족도', weightPct: 55, color: '#38bdf8' },
        { label: `${origTeam.abbr} 보상 자산`, weightPct: 45, color: '#fdb927' },
      ],
      stanceNote: '선수의 계약 조건과 원소속 구단의 보상 패키지 양쪽 모두 납득해야 S&T가 성사됩니다.',
    };
    liveTerms = {
      years: clamp(req.proposal.years, 3, 4),
      minYears: 3,
      maxYears: 4,
      firstYearSalary: req.proposal.firstYearSalary,
      minSalary: world.cba.vetMinCapHit,
      maxSalary: Math.round(world.cba.salaryCap * 0.35),
      askingSalary: fa.askingSalary,
      option: req.proposal.option,
      sntProposal: structuredClone(req.proposal),
      partnerTeamId: origTeam.id,
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: '',
    };
  } else if (req.domain === 'trade_negotiation') {
    const partnerIds = req.proposal.teamIds.filter((id) => id !== userTeam.id);
    const primaryPartner = world.teams.find((t) => t.id === partnerIds[0]);
    if (!primaryPartner) return { session: null, error: '상대 구단을 찾을 수 없습니다.' };
    const gmProfile = buildTeamGmProfile(primaryPartner, world.teams, world.cba, world.seasonStartYear);
    const stance = getTeamLiveStance(primaryPartner, world.teams);
    const isThreeTeam = partnerIds.length >= 2;
    const secondPartner = partnerIds[1] ? world.teams.find((t) => t.id === partnerIds[1]) : null;

    voice = inferVoiceStyle({ domain: 'trade_negotiation', gmStance: stance });
    speechPartnerTeam = primaryPartner;

    domainLabel = isThreeTeam ? '3팀 다자간 트레이드 협상실' : '단장 간 트레이드 협상실';
    targetId = primaryPartner.id;
    targetName = isThreeTeam
      ? `${primaryPartner.abbr} · ${secondPartner?.abbr ?? ''} 3팀 블록버스터`
      : `${getKoreanTeamFull(primaryPartner)} (${primaryPartner.abbr})`;
    cooldownKey = `trade_negotiation:${partnerIds.sort().join('+')}`;
    cooldownDaysOnFail = 5;
    counterparty = {
      name: isThreeTeam
        ? `GM ${primaryPartner.gm.name} (${primaryPartner.abbr}) 외 1인`
        : `GM ${primaryPartner.gm.name}`,
      title: `${getKoreanTeamFull(primaryPartner)} · ${gmProfile.gmArchetypeLabel}`,
      subtitle: `현재 스탠스: ${stance} · 구단 노선: ${primaryPartner.gm.direction}`,
      badgeLabel: stance === 'Buyer' ? '윈나우 바이어' : stance === 'Seller' ? '셀러 · 픽 수집' : '관망형 단장',
      accentColor: '#e8174b',
      avatarAbbr: primaryPartner.abbr,
      priorities: [
        {
          label: stance === 'Seller' ? '미래 1R 픽·유망주' : '즉시전력 스타',
          weightPct: 50,
          color: '#e8174b',
        },
        { label: '계약·캡 효율', weightPct: 30, color: '#fdb927' },
        { label: '트레이드 균형', weightPct: 20, color: '#38bdf8' },
      ],
      stanceNote: `${getKoreanTeamFull(primaryPartner)} 프론트오피스는 ${gmProfile.gmArchetypeLabel} 성향으로, ${stance === 'Seller' ? '유망주와 보호가 느슨한 1R 픽' : '우승에 즉시 보탬이 되는 검증된 전력'}을 높게 평가합니다.`,
    };
    liveTerms = {
      tradeProposal: structuredClone(req.proposal),
      partnerTeamId: primaryPartner.id,
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: '',
    };
  } else if (req.domain === 'draft_trade') {
    const partner = world.teams.find((t) => t.id === req.proposal.partnerTeamId);
    if (!partner) return { session: null, error: '드래프트 트레이드 상대 구단을 찾을 수 없습니다.' };
    const stance = getTeamLiveStance(partner, world.teams);

    voice = 'warroom_clock';
    speechPartnerTeam = partner;

    domainLabel = '드래프트 나이트 워룸 협상실';
    targetId = partner.id;
    targetName = `${getKoreanTeamFull(partner)} (${partner.abbr}) 픽 협상`;
    cooldownKey = `draft_trade:${partner.id}`;
    cooldownDaysOnFail = 2;
    counterparty = {
      name: `GM ${partner.gm.name} (${partner.abbr} 워룸)`,
      title: `${getKoreanTeamFull(partner)} 드래프트 당일 핫라인`,
      subtitle: `노선: ${partner.gm.direction} · 스탠스: ${stance}`,
      badgeLabel: 'ON THE CLOCK 핫라인',
      accentColor: '#fdb927',
      avatarAbbr: partner.abbr,
      priorities: [
        { label: '드래프트 슬롯 가치', weightPct: 55, color: '#fdb927' },
        { label: '미래 지명권 확보', weightPct: 30, color: '#38bdf8' },
        { label: '즉시 의사결정', weightPct: 15, color: '#e8174b' },
      ],
      stanceNote: 'Top-5 / Top-10 로터리 순번은 희소 프리미엄이 강하게 붙습니다.',
    };
    liveTerms = {
      draftTradeProposal: structuredClone(req.proposal),
      partnerTeamId: partner.id,
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: '',
    };
  } else if (req.domain === 'player_meeting') {
    const topic = req.topic;
    const pl = userTeam.players.find((p) => p.id === topic.playerId);
    voice = 'locker_player';
    speechPlayerName = topic.playerName;
    speechPersonality.playerAge = topic.playerAge;
    speechPersonality.playerOvr = topic.playerOvr;
    speechPersonality.archetypeName = getPlayerArchetypeNameKo(pl);
    speechPersonality.roleSatisfaction = pl?.roleSatisfaction;

    domainLabel = '라커룸 1:1 선수 면담실';
    targetId = topic.playerId;
    targetName = `${topic.playerName} (${topic.playerPos} · OVR ${topic.playerOvr})`;
    cooldownKey = `player_meeting:${topic.playerId}`;
    cooldownDaysOnFail = 3;
    counterparty = {
      name: topic.playerName,
      title: `${getKoreanTeamFull(userTeam)} · ${topic.playerPos} · 현재 사기 ${topic.currentMorale}`,
      subtitle: `${topic.title} · ${topic.playerAge}세 · OVR ${topic.playerOvr}`,
      badgeLabel: '라커룸 1:1 면담',
      accentColor: '#38bdf8',
      avatarAbbr: topic.playerPos.slice(0, 2),
      priorities: [
        { label: '출전 역할·신뢰', weightPct: 50, color: '#38bdf8' },
        { label: '라커룸 존중', weightPct: 30, color: '#34d399' },
        { label: '팀 승리 비전', weightPct: 20, color: '#fdb927' },
      ],
      stanceNote: '단장님의 진정성 있는 대화 방향에 따라 선수 사기·팀 케미스트리·평판이 달라집니다.',
    };
    liveTerms = {
      meetingTopic: structuredClone(topic),
      selectedChoice: topic.choices[0],
      playoffSeriesId: req.playoffSeriesId,
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: '',
    };
  } else if (req.domain === 'role_promise_meeting') {
    const pl = userTeam.players.find((p) => p.id === req.playerId);
    if (!pl) return { session: null, error: '해당 선수를 로스터에서 찾을 수 없습니다.' };
    const promisedRole: FaRolePromise = pl.rolePromise?.role ?? 'rotation';
    const sat = pl.roleSatisfaction;
    voice = 'locker_player';
    speechPlayerName = pl.name;
    speechPersonality.playerAge = pl.age;
    speechPersonality.playerOvr = pl.ovr;
    speechPersonality.archetypeName = getPlayerArchetypeNameKo(pl);
    speechPersonality.roleSatisfaction = sat;

    domainLabel = 'FA 역할 약속 면담실';
    targetId = pl.id;
    targetName = `${pl.name} (${pl.pos} · OVR ${pl.ovr} · 사기 ${pl.morale ?? 75})`;
    cooldownKey = `role_promise_meeting:${pl.id}`;
    cooldownDaysOnFail = 4;
    counterparty = {
      name: pl.name,
      title: `약속 역할: ${ROLE_KR[promisedRole]} · 현재 사기 ${pl.morale ?? 75}`,
      subtitle: `현재 만족도: ${sat === 'trade_request' ? '트레이드 요청 위기' : sat === 'unhappy' ? '불만' : '주의'} · ${pl.age}세 · OVR ${pl.ovr}`,
      badgeLabel: sat === 'trade_request' ? '트레이드 요청 위기' : '역할 약속 점검',
      accentColor: '#f59e0b',
      avatarAbbr: pl.pos.slice(0, 2),
      priorities: [
        { label: '약속 역할 이행', weightPct: 55, color: '#f59e0b' },
        { label: '우승 비전 납득', weightPct: 25, color: '#38bdf8' },
        { label: '단장 신뢰', weightPct: 20, color: '#34d399' },
      ],
      stanceNote: '주전 승격 약속, 우승 비전 기반 식스맨 재협상, 또는 감독 원칙 고수 중 대화로 합의를 이끌어낼 수 있습니다.',
    };
    liveTerms = {
      rolePromiseResolution: req.initialResolution ?? 'renegotiate_role',
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: '',
    };
  } else if (req.domain === 'press_conference') {
    const pq = req.question;
    voice = 'beat_reporter';
    domainLabel = '공식 GM 기자회견실';
    targetId = pq.id;
    targetName = `${pq.outlet} · ${pq.reporter}`;
    cooldownKey = `press_conference:${pq.id}`;
    cooldownDaysOnFail = 1;
    counterparty = {
      name: `${pq.reporter} 기자`,
      title: `${pq.outlet} · ${pq.contextTag}`,
      subtitle: `공식 기자회견 생중계 · 언론 여론 및 단장 평판 반영`,
      badgeLabel: pq.outlet,
      accentColor: '#a78bfa',
      avatarAbbr: 'PR',
      priorities: [
        { label: '언론 여론 파급력', weightPct: 50, color: '#a78bfa' },
        { label: '선수단 사기 보호', weightPct: 30, color: '#38bdf8' },
        { label: '단장 카리스마', weightPct: 20, color: '#fdb927' },
      ],
      stanceNote: '기자회견 답변 어조에 따라 언론 호감도, 라커룸 사기, 구단주 신뢰가 즉시 변동됩니다.',
    };
    liveTerms = {
      pressQuestion: structuredClone(pq),
      selectedChoice: pq.choices[0],
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: '',
    };
  } else if (req.domain === 'owner_budget') {
    const fo = world.frontOffice;
    const gate = evaluateOwnerLuxuryTaxGate({
      team: userTeam,
      projectedPayroll: req.projectedPayroll,
      context: req.context,
      frontOffice: fo,
      cba: world.cba,
      seasonStartYear: world.seasonStartYear,
      dealLabel: req.dealLabel,
    });
    voice = 'stern_owner';
    domainLabel = '구단주 사치세 예산 면담실';
    targetId = `owner-budget-${req.context}`;
    targetName = `${fo?.ownerName ?? '구단주'} (${fo?.ownerTitle ?? 'Owner'})`;
    cooldownKey = `owner_budget:${world.seasonStartYear}`;
    cooldownDaysOnFail = 7;
    counterparty = {
      name: `${fo?.ownerName ?? '구단주'} 구단주`,
      title: `${getKoreanTeamFull(userTeam)} · ${fo?.ownerTitle ?? '구단주실'}`,
      subtitle: `지출 의지 ${gate.policy.spendingWillingness} · 승인 한도 ${formatMillions(gate.policy.effectiveApprovedCeiling)} → 요청 ${formatMillions(req.projectedPayroll)}`,
      badgeLabel: gate.triggerType === 'second_apron' ? '2nd Apron 예산 면담' : '사치세 예외 면담',
      accentColor: '#fdb927',
      avatarAbbr: 'OW',
      priorities: [
        { label: '우승 · 파이널 흥행', weightPct: fo?.ownerArchetype === 'win_now' ? 55 : 35, color: '#fdb927' },
        { label: '사치세 · 수익성 방어', weightPct: fo?.ownerArchetype === 'tax_saver' ? 55 : 35, color: '#e8174b' },
        { label: '단장 신뢰도', weightPct: 20, color: '#34d399' },
      ],
      stanceNote: fo?.ownerPhilosophy ?? '우승 비전과 재정 건전성의 균형을 중시합니다.',
    };
    liveTerms = {
      ownerBudgetContext: {
        projectedPayroll: req.projectedPayroll,
        context: req.context,
        dealLabel: req.dealLabel,
        approvalChancePct: gate.approvalChancePct,
        estimatedTaxDelta: gate.luxuryTaxDelta,
      },
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: '',
    };
  } else if (req.domain === 'staff_interview') {
    const cand = req.candidate;
    const minSal = Math.max(500_000, Math.round((cand.salary * 0.7) / 100_000) * 100_000);
    const maxSal = Math.round((cand.salary * 1.35) / 100_000) * 100_000;
    const initYears = clamp(cand.yearsLeft || 3, 2, 5);
    voice = 'staff_candidate';
    speechPlayerName = cand.name;
    domainLabel = cand.role === 'head_coach' ? '감독 다년 계약 면접실' : '코칭스태프 다년 계약 면접실';
    targetId = cand.id;
    targetName = `${cand.name} (${cand.role === 'head_coach' ? '감독 후보' : cand.specialty} · 평점 ${cand.rating})`;
    cooldownKey = `staff_interview:${cand.id}`;
    cooldownDaysOnFail = 4;
    counterparty = {
      name: cand.name,
      title: `${cand.archetype} · 희망 연봉 ${formatMillions(cand.salary)} (${initYears}년)`,
      subtitle: `공격 +${cand.offBonus} · 수비 +${cand.defBonus} · 육성 +${cand.devBonus} · 메디컬 -${cand.medBonus}%`,
      badgeLabel: cand.role === 'head_coach' ? '감독 후보' : cand.specialty,
      accentColor: '#34d399',
      avatarAbbr: cand.role === 'head_coach' ? 'HC' : 'ST',
      priorities: [
        { label: '연봉 · 다년 보장', weightPct: 40, color: '#fdb927' },
        { label: '구단 우승 비전', weightPct: 35, color: '#38bdf8' },
        { label: '전술 자율성 · 보호 조항', weightPct: 25, color: '#34d399' },
      ],
      stanceNote: `${cand.archetype} 철학을 바탕으로 ${initYears}년 연 ${formatMillions(cand.salary)} 수준과 안정적 임기 보장을 희망합니다.`,
    };
    liveTerms = {
      staffCandidate: structuredClone(cand),
      firstYearSalary: cand.salary,
      years: initYears,
      minSalary: minSal,
      maxSalary: maxSal,
      askingSalary: cand.salary,
      minYears: 2,
      maxYears: 5,
      staffAskingSalary: cand.salary,
      staffMinSalary: minSal,
      staffMaxSalary: maxSal,
      staffMinYears: 2,
      staffMaxYears: 5,
      staffBuyoutClause: false,
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: '',
    };
  } else {
    // inbox_event
    const evt = req.event;
    voice = 'loyal_franchise';
    domainLabel = '프론트오피스 긴급 협의실';
    targetId = req.messageId ?? evt.id;
    targetName = evt.title;
    cooldownKey = `inbox_event:${evt.id}`;
    cooldownDaysOnFail = 1;
    counterparty = {
      name: evt.targetPlayerName ? `${evt.targetPlayerName} & 단장 보좌관` : '수석 부단장 · 프론트 브리핑',
      title: `${getKoreanTeamFull(userTeam)} · ${evt.category}`,
      subtitle: '긴급 사안 결정 협의 · 대화 방향이 즉시 구단 결과에 반영됩니다',
      badgeLabel: '프론트 긴급 보고',
      accentColor: '#38bdf8',
      avatarAbbr: 'FO',
      priorities: [
        { label: '선수단 사기', weightPct: 40, color: '#38bdf8' },
        { label: '구단주 신뢰', weightPct: 35, color: '#fdb927' },
        { label: '언론·팬 여론', weightPct: 25, color: '#a78bfa' },
      ],
      stanceNote: '단장님의 대화 내용에 따라 가장 적합한 공식 대응안이 선택되어 실행됩니다.',
    };
    liveTerms = {
      inboxEventRef: {
        source: req.source,
        messageId: req.messageId,
        event: structuredClone(evt),
      },
      selectedChoice: evt.choices[0],
      cbaValid: true,
      cbaWarnings: [],
      summaryHeadline: '',
    };
  }

  const evalSnap = evaluateDomainTerms(req.domain, targetId, liveTerms, 0, world);
  const hydratedTerms: DialogueLiveTerms = {
    ...liveTerms,
    cbaValid: evalSnap.cbaValid,
    cbaWarnings: evalSnap.cbaWarnings,
    summaryHeadline: evalSnap.summaryHeadline,
    counterOfferNote: evalSnap.counterOfferNote,
    counterOfferTerms: evalSnap.counterOfferTerms,
  };

  const naturalOpening = buildNaturalOpeningSpeech({
    domain: req.domain,
    voice,
    userTeam,
    partnerTeam: speechPartnerTeam,
    playerName: speechPlayerName,
    pickNumber: speechPickNumber,
    askingSalary: speechAskingSalary,
    currentSalary: speechCurrentSalary,
    buyoutMode: speechBuyoutMode,
    prevTeamAbbr: speechPrevTeamAbbr,
    liveTerms: hydratedTerms,
    canAgreeNow: evalSnap.canAgreeNow,
    cbaValid: evalSnap.cbaValid,
    cbaWarning: evalSnap.cbaWarnings[0],
    personality: speechPersonality,
    seedKey: `${req.domain}-${targetId}-${world.currentDate}`,
  });

  const naturalPrompts = buildNaturalQuickPrompts({
    domain: req.domain,
    userTeam,
    playerName: speechPlayerName || undefined,
    liveTerms: hydratedTerms,
  });

  const initialAgencyPatienceDelta = hydratedTerms.agencyId
    ? getAgencyNegotiationBonus(world.agentNetwork, hydratedTerms.agencyId).patienceDelta
    : 0;

  const session: DialogueSession = {
    id: `dlg-${req.domain}-${targetId}-${world.currentDate}-${hashStr(targetName) % 9999}`,
    domain: req.domain,
    domainLabel,
    targetId,
    targetName,
    cooldownKey,
    cooldownDaysOnFail,
    openedDate: world.currentDate,
    counterparty,
    patience: clamp(85 + initialAgencyPatienceDelta, 60, 100),
    trust: 55,
    agreementScore: evalSnap.agreementScore,
    turn: 0,
    maxTurns: 5,
    status: 'active',
    messages: [
      {
        id: 'msg-open-0',
        sender: 'counterparty',
        senderName: counterparty.name,
        text: naturalOpening,
        turnNumber: 0,
      },
    ],
    liveTerms: hydratedTerms,
    quickPrompts: naturalPrompts.length > 0 ? naturalPrompts : evalSnap.defaultQuickPrompts,
    persuasionBonus: 0,
  };

  return { session };
}

/**
 * 좌측 조건 카드(슬라이더·기간·옵션·역할·스케일%·반납%)를 직접 조정했을 때 실시간 CBA 및 합의 확률을 재계산한다.
 */
export function updateDialogueLiveTerms(
  session: DialogueSession,
  patch: Partial<DialogueLiveTerms>,
  world: DialogueWorldContext
): DialogueSession {
  const mergedTerms: DialogueLiveTerms = {
    ...session.liveTerms,
    ...patch,
  };

  // Sync S&T proposal fields if salary/years/option edited
  if (session.domain === 'sign_and_trade' && mergedTerms.sntProposal) {
    mergedTerms.sntProposal = {
      ...mergedTerms.sntProposal,
      years: clamp(mergedTerms.years ?? mergedTerms.sntProposal.years, 3, 4),
      firstYearSalary: mergedTerms.firstYearSalary ?? mergedTerms.sntProposal.firstYearSalary,
      option: mergedTerms.option ?? mergedTerms.sntProposal.option,
    };
  }

  const evalSnap = evaluateDomainTerms(
    session.domain,
    session.targetId,
    mergedTerms,
    session.persuasionBonus,
    world
  );

  const hydratedTerms: DialogueLiveTerms = {
    ...mergedTerms,
    cbaValid: evalSnap.cbaValid,
    cbaWarnings: evalSnap.cbaWarnings,
    summaryHeadline: evalSnap.summaryHeadline,
    counterOfferNote: evalSnap.counterOfferNote,
    counterOfferTerms: evalSnap.counterOfferTerms,
  };

  const userTeam = world.teams.find((t) => t.id === world.userTeamId);
  const naturalPrompts = userTeam
    ? buildNaturalQuickPrompts({
        domain: session.domain,
        userTeam,
        playerName: session.targetName.split('(')[0]?.trim(),
        liveTerms: hydratedTerms,
      })
    : [];

  return {
    ...session,
    agreementScore: evalSnap.agreementScore,
    quickPrompts: naturalPrompts.length > 0 ? naturalPrompts : evalSnap.defaultQuickPrompts,
    liveTerms: hydratedTerms,
  };
}

/**
 * 상대방 역제안(`counterOfferTerms`)을 좌측 조건에 즉시 반영한다.
 */
export function applyCounterOfferToSession(
  session: DialogueSession,
  world: DialogueWorldContext
): DialogueSession {
  const co = session.liveTerms.counterOfferTerms;
  if (!co) return session;

  const patch: Partial<DialogueLiveTerms> = {};
  if (co.years !== undefined) patch.years = co.years;
  if (co.firstYearSalary !== undefined) patch.firstYearSalary = co.firstYearSalary;
  if (co.option !== undefined) patch.option = co.option;
  if (co.rolePromise !== undefined) patch.rolePromise = co.rolePromise;
  if (co.rookieScalePct !== undefined) patch.rookieScalePct = co.rookieScalePct;
  if (co.buyoutGivebackPct !== undefined) patch.buyoutGivebackPct = co.buyoutGivebackPct;
  if (co.tradeProposal !== undefined) patch.tradeProposal = structuredClone(co.tradeProposal);
  if (co.draftTradeProposal !== undefined) patch.draftTradeProposal = structuredClone(co.draftTradeProposal);

  if (session.domain === 'fa_negotiation' && co.firstYearSalary !== undefined) {
    const userTeam = world.teams.find((t) => t.id === world.userTeamId);
    const fa = world.freeAgents.find((f) => f.id === session.targetId);
    if (userTeam && fa && co.firstYearSalary > (session.liveTerms.maxSalary ?? 0)) {
      const upgraded = findBestLegalFaException({
        userTeam,
        fa,
        desiredSalary: co.firstYearSalary,
        world,
      });
      patch.exceptionUsed = upgraded.exceptionUsed;
      patch.maxSalary = upgraded.maxSalary;
      patch.maxYears = upgraded.maxYears;
      patch.raisePct = upgraded.raisePct;
    }
  }

  const updated = updateDialogueLiveTerms(session, patch, world);
  const sysMsg: DialogueMessage = {
    id: `msg-sys-counter-${Date.now()}-${session.messages.length}`,
    sender: 'system',
    senderName: '협상실 조건 동기화',
    text: `✨ 상대방 역제안 조건(${session.liveTerms.counterOfferNote ?? '조정안'})을 현재 제안서에 반영했습니다. 합의 의사 메시지를 보내거나 조건을 추가 조율하세요.`,
    turnNumber: session.turn,
  };
  return {
    ...updated,
    messages: [...updated.messages, sysMsg],
  };
}

function applyTradeTextModifiers(
  proposal: MultiTeamTradeProposal,
  userTeamId: string,
  protection?: PickProtectionType,
  wantSwap?: boolean,
  cashUsd?: number
): MultiTeamTradeProposal {
  const next = structuredClone(proposal);
  if (protection) {
    for (const pk of next.pickTransfers) {
      if (pk.fromTeamId === userTeamId && pk.round === '1R') {
        pk.protection = protection;
      }
    }
  }
  if (wantSwap) {
    const user1R = next.pickTransfers.find((pk) => pk.fromTeamId === userTeamId && pk.round === '1R');
    if (user1R) {
      user1R.isSwap = true;
    }
  }
  if (cashUsd !== undefined && cashUsd > 0) {
    const partnerId = next.teamIds.find((id) => id !== userTeamId);
    if (partnerId) {
      const existing = next.cashTransfers ?? [];
      const filtered = existing.filter((c) => !(c.fromTeamId === userTeamId && c.toTeamId === partnerId));
      next.cashTransfers = [
        ...filtered,
        { fromTeamId: userTeamId, toTeamId: partnerId, amount: Math.min(8_495_000, cashUsd) },
      ];
    }
  }
  return next;
}

function applyDraftTradeTextModifiers(
  proposal: DraftNightTradeProposal,
  protection?: PickProtectionType,
  wantSwap?: boolean,
  cashUsd?: number
): DraftNightTradeProposal {
  const next = structuredClone(proposal);
  if (protection) {
    const userHas1R = next.userGiveFuturePicks.some((pk) => pk.round === '1R');
    if (userHas1R) {
      for (const pk of next.userGiveFuturePicks) {
        if (pk.round === '1R') pk.protection = protection;
      }
    } else {
      // Trade-Down negotiation: apply requested protection level to partner's incoming future 1R
      for (const pk of next.partnerGiveFuturePicks) {
        if (pk.round === '1R') pk.protection = protection;
      }
    }
  }
  if (wantSwap) {
    const first1R =
      next.userGiveFuturePicks.find((pk) => pk.round === '1R') ??
      next.partnerGiveFuturePicks.find((pk) => pk.round === '1R');
    if (first1R) first1R.isSwap = true;
  }
  if (cashUsd && cashUsd > 0) {
    next.userSendCashUsd = Math.min(8_495_000, Math.round(cashUsd));
  }
  return next;
}

export interface ProcessDialogueTurnResult {
  session: DialogueSession;
  localReply: string;
  outcomeHint: string;
  shouldRecordCooldown: boolean;
}

/**
 * 유저 단장이 자유 입력 또는 퀵 프롬프트로 1턴 발화했을 때
 * 1) 한국어 자연어 의도/조건 파싱
 * 2) 모호 입력 시 인내심 감점 0으로 구체화 재질문
 * 3) 파싱된 조건을 liveTerms에 반영
 * 4) 어조 × 상대 성향으로 인내심·신뢰도·설득 보너스 계산
 * 5) 실제 CBA/트레이드/FA 엔진 재평가 → 합의/역제안/결렬 판정
 */
export function processDialogueUserTurn(params: {
  session: DialogueSession;
  text: string;
  world: DialogueWorldContext;
}): ProcessDialogueTurnResult {
  const { session, world } = params;
  const trimmed = params.text.trim();
  if (!trimmed || session.status !== 'active') {
    return {
      session,
      localReply: '',
      outcomeHint: 'inactive',
      shouldRecordCooldown: false,
    };
  }

  const parsed = parseKoreanDialogueIntent(trimmed, session.domain, {
    askingSalary: session.liveTerms.askingSalary,
    minSalary: session.liveTerms.minSalary,
    maxSalary: session.liveTerms.maxSalary,
  });

  const nextTurnNum = session.turn + 1;
  const gmMsg: DialogueMessage = {
    id: `msg-gm-${nextTurnNum}-${session.messages.length}`,
    sender: 'gm',
    senderName: '단장 (나)',
    text: trimmed,
    turnNumber: nextTurnNum,
    extractedTags: parsed.extractedTags.length > 0 ? parsed.extractedTags : undefined,
  };

  const userTeam = world.teams.find((t) => t.id === world.userTeamId)!;
  const sessionVoice: DialogueVoiceStyle = inferVoiceStyle({
    domain: session.domain,
    priorityLabel: session.counterparty.badgeLabel,
    gmStance: session.counterparty.badgeLabel.includes('바이어')
      ? 'Buyer'
      : session.counterparty.badgeLabel.includes('셀러')
        ? 'Seller'
        : 'Watcher',
    buyoutMode: session.liveTerms.buyoutMode,
  });

  // Case A: User explicitly walks away
  if (parsed.walkAway) {
    const reply = buildNaturalWalkAwaySpeech({
      session,
      voice: sessionVoice,
      reason: 'user_walked',
    });
    const cpMsg: DialogueMessage = {
      id: `msg-cp-${nextTurnNum}-${session.messages.length + 1}`,
      sender: 'counterparty',
      senderName: session.counterparty.name,
      text: reply,
      turnNumber: nextTurnNum,
      impactChips: [{ label: `협상 결렬 (${session.cooldownDaysOnFail}일 쿨다운)`, positive: false }],
    };
    return {
      session: {
        ...session,
        turn: nextTurnNum,
        patience: 0,
        status: 'walked_away',
        messages: [...session.messages, gmMsg, cpMsg],
      },
      localReply: reply,
      outcomeHint: 'walked_away',
      shouldRecordCooldown: true,
    };
  }

  // Case B: Ambiguous / non-specific input -> ZERO patience penalty, natural clarification question!
  if (parsed.isAmbiguous) {
    const clarify = buildNaturalClarificationSpeech({
      session,
      voice: sessionVoice,
    });

    const cpMsg: DialogueMessage = {
      id: `msg-cp-amb-${session.messages.length + 1}`,
      sender: 'counterparty',
      senderName: session.counterparty.name,
      text: clarify,
      turnNumber: session.turn, // Ambiguous turn doesn't consume turn count or patience!
      impactChips: [{ label: '구체화 요청 · 인내심 감점 없음', positive: true }],
    };
    return {
      session: {
        ...session,
        messages: [...session.messages, gmMsg, cpMsg],
      },
      localReply: clarify,
      outcomeHint: 'clarify_ambiguous',
      shouldRecordCooldown: false,
    };
  }

  // Case C: Concrete negotiation turn
  let workingTerms: DialogueLiveTerms = structuredClone(session.liveTerms);

  // If user says "역제안 수락 / 좋아 그렇게 하자" AND there is a counter-offer, adopt counter-offer automatically!
  if (parsed.acceptCounter && workingTerms.counterOfferTerms) {
    const co = workingTerms.counterOfferTerms;
    if (co.years !== undefined) workingTerms.years = co.years;
    if (co.firstYearSalary !== undefined) workingTerms.firstYearSalary = co.firstYearSalary;
    if (co.option !== undefined) workingTerms.option = co.option;
    if (co.rolePromise !== undefined) workingTerms.rolePromise = co.rolePromise;
    if (co.rookieScalePct !== undefined) workingTerms.rookieScalePct = co.rookieScalePct;
    if (co.buyoutGivebackPct !== undefined) workingTerms.buyoutGivebackPct = co.buyoutGivebackPct;
    if (co.tradeProposal !== undefined) workingTerms.tradeProposal = structuredClone(co.tradeProposal);
    if (co.draftTradeProposal !== undefined) workingTerms.draftTradeProposal = structuredClone(co.draftTradeProposal);
  }

  // FA negotiation: if typed salary or accepted counter exceeds current exception (e.g., Vet Min),
  // automatically upgrade to the best CBA-legal exception (MLE / Cap Space / Bird Rights) available!
  if (session.domain === 'fa_negotiation' && workingTerms.exceptionUsed !== 'two_way') {
    const desiredSal = parsed.salaryUsd ?? workingTerms.firstYearSalary ?? 0;
    const desiredYrs = parsed.years ?? workingTerms.years ?? 2;
    const fa = world.freeAgents.find((f) => f.id === session.targetId);
    if (
      fa &&
      (desiredSal > (workingTerms.maxSalary ?? 0) || desiredYrs > (workingTerms.maxYears ?? 2))
    ) {
      const upgraded = findBestLegalFaException({
        userTeam,
        fa,
        desiredSalary: desiredSal,
        world,
      });
      if (upgraded.maxSalary > (workingTerms.maxSalary ?? 0) || upgraded.maxYears > (workingTerms.maxYears ?? 2)) {
        workingTerms.exceptionUsed = upgraded.exceptionUsed;
        workingTerms.maxSalary = upgraded.maxSalary;
        workingTerms.maxYears = upgraded.maxYears;
        workingTerms.raisePct = upgraded.raisePct;
      }
    }
  }

  // Apply parsed explicit numbers / clauses
  if (parsed.salaryUsd !== undefined) {
    const minS = workingTerms.minSalary ?? world.cba.vetMinCapHit;
    const maxS = workingTerms.maxSalary ?? Math.max(parsed.salaryUsd, world.cba.salaryCap * 0.35);
    workingTerms.firstYearSalary = clamp(parsed.salaryUsd, minS, maxS);
  }
  if (parsed.years !== undefined) {
    workingTerms.years = clamp(parsed.years, workingTerms.minYears ?? 1, workingTerms.maxYears ?? 5);
  }
  if (parsed.option !== undefined) workingTerms.option = parsed.option;
  if (parsed.hasNtc !== undefined && workingTerms.canOfferNtc !== false) {
    workingTerms.hasNtc = parsed.hasNtc;
  }
  if (parsed.rolePromise !== undefined) workingTerms.rolePromise = parsed.rolePromise;
  if (parsed.rookieScalePct !== undefined) workingTerms.rookieScalePct = clamp(parsed.rookieScalePct, 80, 120);
  if (parsed.buyoutGivebackPct !== undefined) workingTerms.buyoutGivebackPct = clamp(parsed.buyoutGivebackPct, 10, 30);

  if (session.domain === 'sign_and_trade' && workingTerms.sntProposal) {
    workingTerms.sntProposal = {
      ...workingTerms.sntProposal,
      years: clamp(workingTerms.years ?? workingTerms.sntProposal.years, 3, 4),
      firstYearSalary: workingTerms.firstYearSalary ?? workingTerms.sntProposal.firstYearSalary,
      option: workingTerms.option ?? workingTerms.sntProposal.option,
    };
  }
  if (session.domain === 'trade_negotiation' && workingTerms.tradeProposal) {
    workingTerms.tradeProposal = applyTradeTextModifiers(
      workingTerms.tradeProposal,
      world.userTeamId,
      parsed.pickProtection,
      parsed.wantSwap,
      parsed.cashUsd
    );
  }
  if (session.domain === 'draft_trade' && workingTerms.draftTradeProposal) {
    workingTerms.draftTradeProposal = applyDraftTradeTextModifiers(
      workingTerms.draftTradeProposal,
      parsed.pickProtection,
      parsed.wantSwap,
      parsed.cashUsd
    );
  }
  if (session.domain === 'player_meeting' && workingTerms.meetingTopic) {
    workingTerms.selectedChoice = mapInputToNarrativeChoice(
      workingTerms.meetingTopic.choices,
      trimmed,
      parsed,
      workingTerms.selectedChoice
    );
  }
  if (session.domain === 'press_conference' && workingTerms.pressQuestion) {
    workingTerms.selectedChoice = mapInputToNarrativeChoice(
      workingTerms.pressQuestion.choices,
      trimmed,
      parsed,
      workingTerms.selectedChoice
    );
  }
  if (session.domain === 'inbox_event' && workingTerms.inboxEventRef) {
    workingTerms.selectedChoice = mapInputToNarrativeChoice(
      workingTerms.inboxEventRef.event.choices,
      trimmed,
      parsed,
      workingTerms.selectedChoice
    );
  }
  if (session.domain === 'role_promise_meeting') {
    workingTerms.rolePromiseResolution = inferRoleResolutionFromInput(
      trimmed,
      parsed,
      workingTerms.rolePromiseResolution
    );
  }
  if (session.domain === 'staff_interview') {
    if (/바이아웃|보호\s*조항|임기\s*보장|위약금\s*보호/i.test(trimmed)) {
      if (/제외|없|빼/i.test(trimmed)) {
        workingTerms.staffBuyoutClause = false;
      } else {
        workingTerms.staffBuyoutClause = true;
      }
    }
  }

  // Compute tone impact on patience, trust & persuasionBonus
  let patienceDelta = -9; // natural time cost per round
  let trustDelta = 0;
  let persuasionDelta = 0;
  const impactChips: DialogueImpactChip[] = [];

  if (parsed.tones.includes('rude')) {
    patienceDelta -= 32;
    trustDelta -= 20;
    persuasionDelta -= 12;
    impactChips.push({ label: '무례한 언행 · 신뢰도 -20 · 인내심 급락', positive: false });
  } else {
    if (parsed.tones.includes('vision')) {
      const highVisionDomain =
        session.domain === 'owner_budget' ||
        session.domain === 'staff_interview' ||
        session.counterparty.priorities.some((p) => p.label.includes('우승'));
      const bonus = highVisionDomain ? 7 : 3;
      trustDelta += bonus;
      persuasionDelta += bonus;
      patienceDelta += 3;
      impactChips.push({ label: `우승·비전 설득 +${bonus}`, positive: true });
    }
    if (parsed.tones.includes('role_trust')) {
      const bonus = session.domain === 'staff_interview' || session.domain === 'role_promise_meeting' ? 7 : 5;
      trustDelta += bonus;
      persuasionDelta += bonus;
      patienceDelta += 3;
      impactChips.push({ label: `신뢰·역할 어필 +${bonus}`, positive: true });
    }
    if (parsed.tones.includes('apology')) {
      trustDelta += 4;
      persuasionDelta += 4;
      patienceDelta += 5;
      impactChips.push({ label: '배려 태도 · 인내심 회복', positive: true });
    }
    if (parsed.tones.includes('money')) {
      const bonus = session.domain === 'owner_budget' ? 4 : 2;
      persuasionDelta += bonus;
      trustDelta += 2;
      impactChips.push({ label: `조건·재정 어필 +${bonus}`, positive: true });
    }
    if (parsed.tones.includes('firm')) {
      const bonus = session.domain === 'owner_budget' ? 6 : 2;
      trustDelta += 2;
      persuasionDelta += bonus;
      patienceDelta -= session.domain === 'owner_budget' ? 0 : 3;
      impactChips.push({ label: session.domain === 'owner_budget' ? '재정 방어 계획 제시 +6' : '합리적 논리 제시', positive: true });
    }
    if (parsed.tones.includes('ultimatum')) {
      patienceDelta -= 22;
      trustDelta -= 8;
      if (session.agreementScore >= 68) {
        persuasionDelta += 4;
        impactChips.push({ label: '최후통첩 압박 성공 (+4% · 인내심 -22)', positive: true });
      } else {
        persuasionDelta -= 5;
        impactChips.push({ label: '성급한 최후통첩 반발 (-5% · 인내심 -22)', positive: false });
      }
    }
    if (parsed.acceptCounter) {
      patienceDelta += 8;
      trustDelta += 6;
      persuasionDelta += 6;
      impactChips.push({ label: '합의 의사 확인 +6%', positive: true });
    }
  }

  const maxPersuasionCap =
    session.domain === 'owner_budget' || session.domain === 'staff_interview' ? 24 : 14;
  const nextPersuasionBonus = clamp(session.persuasionBonus + persuasionDelta, -18, maxPersuasionCap);
  const nextTrust = clamp(session.trust + trustDelta, 0, 100);
  let nextPatience = clamp(session.patience + patienceDelta, 0, 100);

  const evalSnap = evaluateDomainTerms(
    session.domain,
    session.targetId,
    workingTerms,
    nextPersuasionBonus,
    world
  );

  const hydratedTerms: DialogueLiveTerms = {
    ...workingTerms,
    cbaValid: evalSnap.cbaValid,
    cbaWarnings: evalSnap.cbaWarnings,
    summaryHeadline: evalSnap.summaryHeadline,
    counterOfferNote: evalSnap.counterOfferNote,
    counterOfferTerms: evalSnap.counterOfferTerms,
  };

  let nextStatus: DialogueSession['status'] = 'active';
  let localReply = '';
  let outcomeHint = 'continue';
  let shouldRecordCooldown = false;

  // Check Rookie Scale CBA 80% forced reluctant sign after firm turn >= 2
  const rookieForcedReluctantAgree =
    session.domain === 'rookie_scale' &&
    evalSnap.cbaValid &&
    nextTurnNum >= 2 &&
    (parsed.tones.includes('firm') || parsed.tones.includes('ultimatum') || parsed.acceptCounter);

  const rudeBreakup =
    parsed.tones.includes('rude') &&
    (session.domain === 'player_meeting' ||
      session.domain === 'role_promise_meeting' ||
      session.domain === 'owner_budget' ||
      session.domain === 'staff_interview');

  if (rudeBreakup) {
    nextStatus = 'walked_away';
    nextPatience = 0;
    outcomeHint = 'walked_away';
    shouldRecordCooldown = true;
    localReply = buildNaturalWalkAwaySpeech({
      session,
      voice: sessionVoice,
      reason: 'rude',
    });
    impactChips.push({ label: `면담 결렬 (${session.cooldownDaysOnFail}일 쿨다운)`, positive: false });
  } else if (!evalSnap.cbaValid) {
    localReply = buildNaturalCbaBlockSpeech({
      session,
      warning: evalSnap.cbaWarnings[0] ?? '샐러리캡 규정 위반',
    });
    outcomeHint = 'cba_blocked';
    impactChips.push({ label: '규정·예산 조정 필요', positive: false });
  } else if (evalSnap.canAgreeNow || rookieForcedReluctantAgree) {
    nextStatus = 'agreed';
    nextPatience = Math.max(nextPatience, 40);
    outcomeHint = 'agreed';
    localReply = buildNaturalAgreementSpeech({
      session,
      voice: sessionVoice,
      parsed,
      liveTerms: hydratedTerms,
      rookieForcedReluctant: Boolean(rookieForcedReluctantAgree && !evalSnap.canAgreeNow),
      userTeam,
    });
    if (rookieForcedReluctantAgree && !evalSnap.canAgreeNow) {
      impactChips.push({ label: '루키 스케일 최종 합의 (초기 사기 소폭 하락)', positive: true });
    } else if (session.domain === 'trade_negotiation' || session.domain === 'draft_trade') {
      impactChips.push({ label: '🤝 단장 간 최종 합의 완료!', positive: true });
    } else if (session.domain === 'owner_budget') {
      impactChips.push({ label: '💼 구단주 사치세 예산 예외 승인 완료!', positive: true });
    } else if (session.domain === 'staff_interview') {
      impactChips.push({ label: '📋 스태프 최종 합류 합의 완료!', positive: true });
    } else if (session.domain === 'press_conference') {
      impactChips.push({ label: '🎙️ 공식 기자회견 발언 정리 완료!', positive: true });
    } else if (session.domain === 'player_meeting' || session.domain === 'role_promise_meeting') {
      impactChips.push({ label: '🗣️ 라커룸 면담 결론 도출!', positive: true });
    } else if (session.domain === 'inbox_event') {
      impactChips.push({ label: '📌 프론트 대응 지침 확정 준비!', positive: true });
    } else {
      impactChips.push({ label: '🤝 최종 합의 도달!', positive: true });
    }
  } else if (nextPatience <= 0 || nextTurnNum >= session.maxTurns) {
    nextStatus = 'walked_away';
    nextPatience = 0;
    outcomeHint = 'walked_away';
    shouldRecordCooldown = true;
    localReply = buildNaturalWalkAwaySpeech({
      session,
      voice: sessionVoice,
      reason: parsed.tones.includes('rude') ? 'rude' : 'exhausted',
    });
    impactChips.push({ label: `협상 결렬 (${session.cooldownDaysOnFail}일 쿨다운)`, positive: false });
  } else {
    const scoreDelta = evalSnap.agreementScore - session.agreementScore;
    if (scoreDelta >= 3) {
      impactChips.push({ label: `합의 확률 +${scoreDelta}%`, positive: true });
    } else if (scoreDelta <= -3) {
      impactChips.push({ label: `합의 확률 ${scoreDelta}%`, positive: false });
    }

    localReply = buildNaturalCounterReplySpeech({
      session,
      voice: sessionVoice,
      parsed,
      liveTerms: hydratedTerms,
      nextScore: evalSnap.agreementScore,
      prevScore: session.agreementScore,
      remainingTurns: Math.max(0, session.maxTurns - nextTurnNum),
    });
    outcomeHint = evalSnap.counterOfferNote ? `counter_offer:${evalSnap.counterOfferNote}` : 'needs_improvement';
  }

  const cpMsg: DialogueMessage = {
    id: `msg-cp-${nextTurnNum}-${session.messages.length + 1}`,
    sender: 'counterparty',
    senderName: session.counterparty.name,
    text: localReply,
    turnNumber: nextTurnNum,
    impactChips: impactChips.length > 0 ? impactChips : undefined,
  };

  const naturalPrompts = buildNaturalQuickPrompts({
    domain: session.domain,
    userTeam,
    playerName: session.targetName.split('(')[0]?.trim(),
    liveTerms: hydratedTerms,
  });

  const nextSession: DialogueSession = {
    ...session,
    turn: nextTurnNum,
    patience: nextPatience,
    trust: nextTrust,
    agreementScore: evalSnap.agreementScore,
    persuasionBonus: nextPersuasionBonus,
    status: nextStatus,
    liveTerms: hydratedTerms,
    quickPrompts: naturalPrompts.length > 0 ? naturalPrompts : evalSnap.defaultQuickPrompts,
    messages: [...session.messages, gmMsg, cpMsg],
  };

  return {
    session: nextSession,
    localReply,
    outcomeHint,
    shouldRecordCooldown,
  };
}
