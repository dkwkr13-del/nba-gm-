import type {
  ActivityLog,
  BirdRightsType,
  CBAConfig,
  CompletedFaSigning,
  ContractOptionType,
  FaContractOffer,
  FaExceptionType,
  FaPriorityProfile,
  FreeAgencyState,
  FreeAgent,
  InboxMessage,
  LeagueTradeRecord,
  Player,
  SignAndTradeProposal,
  Team,
  TeamExceptionUsage,
} from '../../types/game';
import { addDaysIso, computeTeamOvr, formatMillions, formatMoney } from '../../utils/format';
import { buildFaTradeRestriction, evaluatePlayerMaxTier } from './cbaRulesEngine';
import { assignJerseyNumberForTeam } from './jerseyNumberEngine';
import { createInitialLeagueRecordsState } from '../analytics/recordsEngine';
import {
  countOwnedPicksInSlot,
  getTeamLiveStance,
  pickTradeValue,
  playerTradeValue,
} from './tradeEngine';

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createEmptyExceptionUsage(): TeamExceptionUsage {
  return {
    nonTaxMleUsed: 0,
    taxMleUsed: 0,
    roomMleUsed: 0,
    baeUsed: false,
    usedCapSpace: false,
    sntAcquired: false,
  };
}

type MaxSalarySubject =
  | number
  | (Pick<Player | FreeAgent, 'name' | 'age' | 'draft' | 'yos' | 'rookieMeta' | 'accolades' | 'dvpeEligibleTeamId'> & {
      contractHistory?: Player['contractHistory'];
    });

/**
 * Phase 25: 공식 NBA 연차(YOS) + 어워드 자격(로즈 룰 30% / 슈퍼맥스 DVPE 35%) 기반 맥스 연봉 산출.
 * 숫자(age)만 전달하는 기존 호출도 하위 호환 유지.
 */
export function getPlayerMaxSalary(
  subject: MaxSalarySubject,
  cba: CBAConfig,
  options?: { currentSeasonStartYear?: number; teamId?: string | null; isResigningWithCurrentTeam?: boolean }
): number {
  if (typeof subject === 'number') {
    if (subject >= 29) return Math.round(cba.salaryCap * 0.35);
    if (subject >= 25) return Math.round(cba.salaryCap * 0.3);
    return Math.round(cba.salaryCap * 0.25);
  }
  return evaluatePlayerMaxTier({
    player: subject,
    cba,
    currentSeasonStartYear: options?.currentSeasonStartYear ?? 2026,
    teamId: options?.teamId ?? null,
    isResigningWithCurrentTeam: options?.isResigningWithCurrentTeam ?? false,
  }).maxSalary;
}

export function computeContractTotalValue(
  firstYearSalary: number,
  years: number,
  annualRaisePct: number
): number {
  let total = 0;
  for (let i = 0; i < years; i++) {
    total += Math.round(firstYearSalary * (1 + i * annualRaisePct));
  }
  return total;
}

export function computeFaMarketSalary(ovr: number, age: number, cba: CBAConfig): number {
  const maxSal = getPlayerMaxSalary(age, cba);
  let raw: number;
  if (ovr >= 90) raw = maxSal;
  else if (ovr >= 86) raw = Math.round(cba.salaryCap * (age <= 32 ? 0.25 : 0.2));
  else if (ovr >= 82) raw = Math.round(cba.salaryCap * (age <= 30 ? 0.19 : 0.145));
  else if (ovr >= 78) raw = Math.round(cba.salaryCap * (age <= 26 ? 0.135 : 0.095));
  else if (ovr >= 75) raw = Math.round(cba.nonTaxMle * (age <= 29 ? 0.78 : 0.56));
  else if (ovr >= 73) raw = Math.round(cba.bae * 0.92);
  else raw = cba.vetMinCapHit;
  return Math.max(cba.vetMinCapHit, Math.min(maxSal, raw));
}

export function buildFaPriorityProfile(
  id: string,
  ovr: number,
  age: number,
  hasPrevTeam: boolean
): FaPriorityProfile {
  const h = hashStr(id) % 100;
  if (age >= 32 && ovr >= 76) {
    return { money: 0.28, contender: 0.42, role: 0.15, loyalty: 0.15, label: '우승 링 추구' };
  }
  if (age <= 24) {
    return { money: 0.42, contender: 0.12, role: 0.34, loyalty: 0.12, label: '주전 역할 & 성장 중시' };
  }
  if (hasPrevTeam && h < 28) {
    return { money: 0.36, contender: 0.2, role: 0.14, loyalty: 0.3, label: '원소속 구단 충성' };
  }
  if (ovr >= 81) {
    return { money: 0.52, contender: 0.24, role: 0.14, loyalty: 0.1, label: '최고 연봉 중시' };
  }
  if (h % 2 === 0) {
    return { money: 0.44, contender: 0.22, role: 0.22, loyalty: 0.12, label: '균형형 (연봉·역할)' };
  }
  return { money: 0.35, contender: 0.32, role: 0.21, loyalty: 0.12, label: '플레이오프 경쟁력 중시' };
}

/**
 * Computes authentic NBA Bird Rights, RFA status, QO salary, and Cap Hold for an expiring player.
 */
export function buildExpiringFreeAgentMeta(
  player: Player,
  prevTeamId: string,
  cba: CBAConfig
): {
  isRfa: boolean;
  qoExtended: boolean;
  qoSalary?: number;
  birdRights: BirdRightsType;
  capHold: number;
  askingSalary: number;
  expectedDeal: string;
  priorities: FaPriorityProfile;
} {
  const isRookieScale = /\bRS\b/i.test(player.contract) || (player.age <= 23 && player.draft.includes('R1'));
  const isRfa = isRookieScale;
  const maxSal = getPlayerMaxSalary(player, cba, {
    teamId: prevTeamId,
    isResigningWithCurrentTeam: true,
  });

  let birdRights: BirdRightsType = 'non_bird';
  if (isRfa || player.salary >= 7_000_000 || /[345]yr/i.test(player.contract)) {
    birdRights = 'full_bird';
  } else if (player.salary >= cba.bae || /2yr/i.test(player.contract)) {
    birdRights = 'early_bird';
  }

  let capHold: number;
  if (isRfa) {
    capHold = Math.min(maxSal, Math.round(player.salary * (player.salary >= 8_000_000 ? 2.5 : 3.0)));
  } else if (birdRights === 'full_bird') {
    capHold = Math.min(maxSal, Math.round(player.salary * (player.salary >= cba.nonTaxMle ? 1.5 : 1.9)));
  } else if (birdRights === 'early_bird') {
    capHold = Math.min(maxSal, Math.round(player.salary * 1.3));
  } else {
    capHold = Math.max(cba.vetMinCapHit, Math.round(player.salary * 1.2));
  }

  const qoSalary = isRfa
    ? Math.round(Math.max(player.salary * 1.25, cba.vetMinCapHit * 1.5))
    : undefined;
  const askingSalary = computeFaMarketSalary(player.ovr, player.age + 1, cba);
  const expectedDeal =
    askingSalary >= maxSal * 0.85
      ? 'Max / Star'
      : askingSalary >= cba.nonTaxMle * 1.15
        ? 'Starter ($18M+)'
        : askingSalary >= cba.bae * 1.1
          ? 'MLE ($8M~$15M)'
          : askingSalary > cba.vetMinCapHit * 1.15
            ? 'BAE / Room'
            : 'Vet Min';

  const priorities = buildFaPriorityProfile(player.id, player.ovr, player.age + 1, Boolean(prevTeamId));

  return {
    isRfa,
    qoExtended: isRfa,
    qoSalary,
    birdRights,
    capHold,
    askingSalary,
    expectedDeal,
    priorities,
  };
}

export interface TeamCapSheet {
  committedPayroll: number;
  capHoldsTotal: number;
  capChargeTotal: number;
  capSpace: number;
  roomUnderTax: number;
  roomUnderFirstApron: number;
  roomUnderSecondApron: number;
  apronStatus: 'under_cap' | 'over_cap' | 'luxury_tax' | 'first_apron' | 'second_apron';
  stdCount: number;
  twCount: number;
  nonTaxMleRemaining: number;
  taxMleRemaining: number;
  roomMleRemaining: number;
  baeAvailable: boolean;
  canUseNonTaxMle: boolean;
  canUseTaxMle: boolean;
  canUseRoomMle: boolean;
  canUseBae: boolean;
  canAcquireSnt: boolean;
}

export function computeTeamCapSheet(
  team: Team,
  freeAgents: FreeAgent[],
  cba: CBAConfig,
  usage: TeamExceptionUsage = createEmptyExceptionUsage()
): TeamCapSheet {
  const stdPlayers = team.players.filter((p) => !p.isTwoWay);
  const twPlayers = team.players.filter((p) => p.isTwoWay);
  const committedPayroll = stdPlayers.reduce((a, p) => a + p.salary, 0);

  const capHoldsTotal = freeAgents
    .filter((f) => f.prevTeamId === team.id && !f.renounced && (f.capHold ?? 0) > 0)
    .reduce((a, f) => a + (f.capHold ?? 0), 0);

  const capChargeTotal = committedPayroll + capHoldsTotal;
  const capSpace = Math.max(0, cba.salaryCap - capChargeTotal);
  const roomUnderTax = Math.max(0, cba.luxuryTax - committedPayroll);
  const roomUnderFirstApron = Math.max(0, cba.firstApron - committedPayroll);
  const roomUnderSecondApron = Math.max(0, cba.secondApron - committedPayroll);

  let apronStatus: TeamCapSheet['apronStatus'] = 'under_cap';
  if (committedPayroll >= cba.secondApron) apronStatus = 'second_apron';
  else if (committedPayroll >= cba.firstApron) apronStatus = 'first_apron';
  else if (committedPayroll >= cba.luxuryTax) apronStatus = 'luxury_tax';
  else if (capChargeTotal >= cba.salaryCap) apronStatus = 'over_cap';

  const nonTaxMleRemaining = Math.max(0, cba.nonTaxMle - usage.nonTaxMleUsed);
  const taxMleRemaining = Math.max(0, cba.taxMle - usage.taxMleUsed);
  const roomMleRemaining = Math.max(0, cba.roomMle - usage.roomMleUsed);

  const isOverFirst = committedPayroll >= cba.firstApron;
  const isOverSecond = committedPayroll >= cba.secondApron;

  const canUseNonTaxMle =
    !isOverFirst && !usage.usedCapSpace && usage.taxMleUsed === 0 && nonTaxMleRemaining > 0;
  const canUseBae =
    !isOverFirst && !usage.usedCapSpace && !usage.baeUsed && usage.taxMleUsed === 0;
  const canUseRoomMle =
    (usage.usedCapSpace || capSpace > 0) &&
    usage.nonTaxMleUsed === 0 &&
    usage.taxMleUsed === 0 &&
    !usage.baeUsed &&
    roomMleRemaining > 0;
  const canUseTaxMle =
    !isOverSecond &&
    team.hardCap !== '1st' &&
    usage.nonTaxMleUsed === 0 &&
    !usage.baeUsed &&
    !usage.usedCapSpace &&
    taxMleRemaining > 0;
  const canAcquireSnt = !isOverFirst;

  return {
    committedPayroll,
    capHoldsTotal,
    capChargeTotal,
    capSpace,
    roomUnderTax,
    roomUnderFirstApron,
    roomUnderSecondApron,
    apronStatus,
    stdCount: stdPlayers.length,
    twCount: twPlayers.length,
    nonTaxMleRemaining,
    taxMleRemaining,
    roomMleRemaining,
    baeAvailable: canUseBae,
    canUseNonTaxMle,
    canUseTaxMle,
    canUseRoomMle,
    canUseBae,
    canAcquireSnt,
  };
}

export function getExceptionLabel(exc: FaExceptionType): string {
  switch (exc) {
    case 'cap_space':
      return '샐러리캡 공간 (Cap Space)';
    case 'full_bird':
      return '풀 버드권 (Full Bird)';
    case 'early_bird':
      return '얼리 버드권 (Early Bird)';
    case 'non_bird':
      return '논-버드권 (Non-Bird)';
    case 'non_tax_mle':
      return 'Non-Taxpayer MLE';
    case 'tax_mle':
      return 'Taxpayer MLE';
    case 'room_mle':
      return 'Room MLE';
    case 'bae':
      return 'Bi-Annual Exception (BAE)';
    case 'vet_min':
      return '베테랑 미니멈 (Vet Min)';
    case 'two_way':
      return '투웨이 계약 (Two-Way)';
    case 'sign_and_trade':
      return '사인앤트레이드 (S&T)';
  }
}

export function getExceptionCeilingForFa(
  exc: FaExceptionType,
  fa: FreeAgent,
  sheet: TeamCapSheet,
  cba: CBAConfig
): { allowed: boolean; maxSalary: number; maxYears: number; raisePct: number; hardCapTrigger: '1st' | '2nd' | null; reason?: string } {
  const playerMax = getPlayerMaxSalary(fa, cba, {
    teamId: fa.prevTeamId ?? null,
    isResigningWithCurrentTeam: exc === 'full_bird' || exc === 'early_bird',
  });

  if (exc === 'cap_space') {
    if (sheet.capSpace < cba.vetMinCapHit) {
      return { allowed: false, maxSalary: 0, maxYears: 4, raisePct: 0.05, hardCapTrigger: null, reason: '가용 샐러리캡 공간이 부족합니다. 자팀 만료 FA의 버드권을 포기(Renounce)하면 캡 공간이 열립니다.' };
    }
    return { allowed: true, maxSalary: Math.min(sheet.capSpace, playerMax), maxYears: 4, raisePct: 0.05, hardCapTrigger: null };
  }

  if (exc === 'full_bird') {
    if (fa.birdRights !== 'full_bird' || fa.renounced) {
      return { allowed: false, maxSalary: 0, maxYears: 5, raisePct: 0.08, hardCapTrigger: null, reason: '해당 선수에 대한 풀 버드권을 보유하고 있지 않습니다.' };
    }
    return { allowed: true, maxSalary: playerMax, maxYears: 5, raisePct: 0.08, hardCapTrigger: null };
  }

  if (exc === 'early_bird') {
    if ((fa.birdRights !== 'early_bird' && fa.birdRights !== 'full_bird') || fa.renounced) {
      return { allowed: false, maxSalary: 0, maxYears: 4, raisePct: 0.08, hardCapTrigger: null, reason: '얼리 버드권 대상 선수가 아닙니다.' };
    }
    const ebMax = Math.min(playerMax, Math.max(Math.round((fa.prevSalary ?? cba.nonTaxMle) * 1.75), Math.round(cba.nonTaxMle * 0.95)));
    return { allowed: true, maxSalary: ebMax, maxYears: 4, raisePct: 0.08, hardCapTrigger: null };
  }

  if (exc === 'non_bird') {
    if (!fa.birdRights || fa.birdRights === 'none' || fa.renounced) {
      return { allowed: false, maxSalary: 0, maxYears: 4, raisePct: 0.05, hardCapTrigger: null, reason: '버드권이 없는 선수입니다.' };
    }
    const nbMax = Math.min(playerMax, Math.max(cba.vetMinCapHit, Math.round((fa.prevSalary ?? cba.vetMinCapHit) * 1.2)));
    return { allowed: true, maxSalary: nbMax, maxYears: 4, raisePct: 0.05, hardCapTrigger: null };
  }

  if (exc === 'non_tax_mle') {
    if (!sheet.canUseNonTaxMle) {
      return { allowed: false, maxSalary: 0, maxYears: 4, raisePct: 0.05, hardCapTrigger: '1st', reason: '1st Apron 초과 또는 캡 스페이스/Taxpayer MLE 사용 구단은 Non-Taxpayer MLE를 사용할 수 없습니다.' };
    }
    return { allowed: true, maxSalary: Math.min(sheet.nonTaxMleRemaining, sheet.roomUnderFirstApron, playerMax), maxYears: 4, raisePct: 0.05, hardCapTrigger: '1st' };
  }

  if (exc === 'bae') {
    if (!sheet.canUseBae) {
      return { allowed: false, maxSalary: 0, maxYears: 2, raisePct: 0.05, hardCapTrigger: '1st', reason: 'BAE를 이미 사용했거나 1st Apron 초과/캡 스페이스 구단입니다.' };
    }
    return { allowed: true, maxSalary: Math.min(cba.bae, sheet.roomUnderFirstApron), maxYears: 2, raisePct: 0.05, hardCapTrigger: '1st' };
  }

  if (exc === 'room_mle') {
    if (!sheet.canUseRoomMle) {
      return { allowed: false, maxSalary: 0, maxYears: 2, raisePct: 0.05, hardCapTrigger: null, reason: 'Room MLE는 샐러리캡 미만(Cap Space) 구단만 사용할 수 있습니다.' };
    }
    return { allowed: true, maxSalary: Math.min(sheet.roomMleRemaining, playerMax), maxYears: 2, raisePct: 0.05, hardCapTrigger: null };
  }

  if (exc === 'tax_mle') {
    if (!sheet.canUseTaxMle) {
      return { allowed: false, maxSalary: 0, maxYears: 2, raisePct: 0.05, hardCapTrigger: '2nd', reason: '2nd Apron 초과 구단 또는 1st Apron 하드캡 구단은 Taxpayer MLE를 사용할 수 없습니다.' };
    }
    return { allowed: true, maxSalary: Math.min(sheet.taxMleRemaining, sheet.roomUnderSecondApron), maxYears: 2, raisePct: 0.05, hardCapTrigger: '2nd' };
  }

  if (exc === 'two_way') {
    if (sheet.twCount >= 3) {
      return { allowed: false, maxSalary: 0, maxYears: 2, raisePct: 0, hardCapTrigger: null, reason: '투웨이 슬롯(3/3)이 가득 찼습니다.' };
    }
    if (fa.age > 26 && fa.ovr > 75) {
      return { allowed: false, maxSalary: 0, maxYears: 2, raisePct: 0, hardCapTrigger: null, reason: 'NBA 경력 베테랑 선수는 투웨이 계약 자격이 없습니다.' };
    }
    return { allowed: true, maxSalary: cba.twoWaySalary, maxYears: 2, raisePct: 0, hardCapTrigger: null };
  }

  // vet_min
  return { allowed: true, maxSalary: cba.vetMinCapHit, maxYears: 2, raisePct: 0.05, hardCapTrigger: null };
}

export interface FaOfferValidationResult {
  valid: boolean;
  reasons: string[];
  triggersHardCap: '1st' | '2nd' | null;
}

export function validateFaContractOffer(params: {
  team: Team;
  fa: FreeAgent;
  years: number;
  firstYearSalary: number;
  option: ContractOptionType;
  hasNtc: boolean;
  exceptionUsed: FaExceptionType;
  freeAgents: FreeAgent[];
  cba: CBAConfig;
  usage: TeamExceptionUsage;
}): FaOfferValidationResult {
  const { team, fa, years, firstYearSalary, hasNtc, exceptionUsed, freeAgents, cba, usage } = params;
  const reasons: string[] = [];
  const sheet = computeTeamCapSheet(team, freeAgents, cba, usage);

  const isTwoWay = exceptionUsed === 'two_way';
  if (isTwoWay && sheet.twCount >= 3) {
    reasons.push('투웨이 슬롯(최대 3명)이 가득 찼습니다.');
  }
  if (!isTwoWay && sheet.stdCount >= 15) {
    reasons.push('표준 로스터(최대 15명)가 가득 찼습니다. 먼저 선수를 웨이브하거나 트레이드하세요.');
  }

  if (
    (exceptionUsed === 'full_bird' || exceptionUsed === 'early_bird' || exceptionUsed === 'non_bird') &&
    fa.prevTeamId !== team.id
  ) {
    reasons.push('버드권은 자팀 소속 만료 FA 재계약 시에만 사용할 수 있습니다.');
  }

  const ceil = getExceptionCeilingForFa(exceptionUsed, fa, sheet, cba);
  if (!ceil.allowed) {
    reasons.push(ceil.reason ?? `${getExceptionLabel(exceptionUsed)} 사용 불가`);
  } else {
    if (years < 1 || years > ceil.maxYears) {
      reasons.push(`${getExceptionLabel(exceptionUsed)} 최대 계약 기간은 ${ceil.maxYears}년입니다.`);
    }
    if (firstYearSalary > ceil.maxSalary + 1) {
      reasons.push(
        `${getExceptionLabel(exceptionUsed)} 한도 초과: 제시 ${formatMoney(firstYearSalary)} > 허용 ${formatMoney(ceil.maxSalary)}`
      );
    }
    if (!isTwoWay && firstYearSalary < cba.vetMinCapHit - 1) {
      reasons.push(`최소 연봉(${formatMoney(cba.vetMinCapHit)}) 미만으로는 제안할 수 없습니다.`);
    }
  }

  // RFA Offer Sheet must be at least 2 years (excluding option) if from opposing team
  if (fa.isRfa && fa.prevTeamId && fa.prevTeamId !== team.id && years < 2 && !isTwoWay) {
    reasons.push('NBA CBA 규정상 타 구단 RFA 오퍼시트는 최소 2년 이상 계약이어야 합니다.');
  }

  if (hasNtc && (fa.prevTeamId !== team.id || fa.age < 26)) {
    reasons.push('트레이드 거부권(NTC)은 원소속 구단 장기 재계약 베테랑(만 26세+)에게만 부여할 수 있습니다.');
  }

  const capHit = isTwoWay ? 0 : firstYearSalary;
  const projectedPayroll = sheet.committedPayroll + capHit;
  const effectiveHardCap =
    team.hardCap === '1st' || ceil.hardCapTrigger === '1st'
      ? '1st'
      : team.hardCap === '2nd' || ceil.hardCapTrigger === '2nd'
        ? '2nd'
        : null;

  if (effectiveHardCap === '1st' && projectedPayroll > cba.firstApron) {
    reasons.push(
      `1st Apron 하드캡(${formatMillions(cba.firstApron)}) 초과 불가 (계약 후 예상 ${formatMillions(projectedPayroll)})`
    );
  }
  if (effectiveHardCap === '2nd' && projectedPayroll > cba.secondApron) {
    reasons.push(
      `2nd Apron 하드캡(${formatMillions(cba.secondApron)}) 초과 불가 (계약 후 예상 ${formatMillions(projectedPayroll)})`
    );
  }

  return {
    valid: reasons.length === 0,
    reasons,
    triggersHardCap: ceil.hardCapTrigger,
  };
}

export interface FaInterestEvaluation {
  interestScore: number; // 0..100
  verdict: 'accept_ready' | 'considering' | 'counter' | 'reject';
  agentComment: string;
  counterAsk?: { years: number; firstYearSalary: number; option: ContractOptionType };
  topCompetingOffer: FaContractOffer | null;
}

export function evaluateFaOfferInterest(params: {
  fa: FreeAgent;
  team: Team;
  years: number;
  firstYearSalary: number;
  annualRaisePct: number;
  option: ContractOptionType;
  hasNtc: boolean;
  competingOffers: FaContractOffer[];
  cba: CBAConfig;
  facilityAppealBonus?: number;
}): FaInterestEvaluation {
  const { fa, team, years, firstYearSalary, annualRaisePct, option, hasNtc, competingOffers, cba } = params;
  const priorities = fa.priorities ?? buildFaPriorityProfile(fa.id, fa.ovr, fa.age, Boolean(fa.prevTeamId));
  const asking = Math.max(cba.vetMinCapHit, fa.askingSalary || computeFaMarketSalary(fa.ovr, fa.age, cba));
  const totalVal = computeContractTotalValue(firstYearSalary, years, annualRaisePct);
  const aav = totalVal / Math.max(1, years);

  // Competing offers from other teams
  const rivals = competingOffers
    .filter((o) => o.faId === fa.id && o.teamId !== team.id && o.status !== 'declined')
    .sort((a, b) => b.totalValue - a.totalValue);
  const topCompetingOffer = rivals[0] ?? null;

  const benchmarkAav = topCompetingOffer
    ? Math.max(asking, (topCompetingOffer.totalValue / Math.max(1, topCompetingOffer.years)) * 1.02)
    : asking;

  // 1. Money score (0..100)
  const salRatio = aav / Math.max(1, benchmarkAav);
  let moneyScore = Math.min(105, Math.max(10, Math.round(salRatio * 78)));
  const preferredYears = fa.age <= 27 ? 4 : fa.age <= 32 ? 3 : 2;
  if (years >= preferredYears) moneyScore += 7;
  else if (years < preferredYears - 1) moneyScore -= 8;

  // 2. Contender score (0..100)
  const dir = team.gm.direction;
  let contenderScore = Math.min(98, Math.max(30, (team.teamOvr - 70) * 4.5));
  if (dir.includes('Dynasty') || dir.includes('Contender')) contenderScore = Math.min(100, contenderScore + 12);
  else if (dir.includes('Rebuilder')) contenderScore = Math.max(25, contenderScore - 15);

  // 3. Role score (0..100): check if same-position starter blocks this FA
  const primaryPos = ['PG', 'SG', 'SF', 'PF', 'C'].find((k) => fa.pos.includes(k)) ?? 'SF';
  const samePosBest = team.players
    .filter((p) => !p.isTwoWay && p.pos.includes(primaryPos))
    .reduce((max, p) => Math.max(max, p.ovr), 0);
  const roleScore =
    samePosBest <= fa.ovr - 2 ? 95 : samePosBest <= fa.ovr + 2 ? 78 : samePosBest >= fa.ovr + 7 ? 45 : 62;

  // 4. Loyalty score
  const loyaltyScore = fa.prevTeamId === team.id ? 95 : 52;

  let weighted =
    moneyScore * priorities.money +
    contenderScore * priorities.contender +
    roleScore * priorities.role +
    loyaltyScore * priorities.loyalty;

  // Option adjustments
  if (option === 'PO') weighted += 5;
  if (option === 'TO') weighted -= 5;
  if (hasNtc) weighted += 7;

  // Phase 8C: Locker-room chemistry culture appeal bonus/penalty (-3..+3.5)
  if (team.chemistry !== undefined) {
    weighted += Math.max(-3, Math.min(3.5, (team.chemistry - 70) * 0.14));
  }

  // Phase 12C: Arena & Training Facility appeal bonus (-2.7..+8.1)
  if (params.facilityAppealBonus) {
    weighted += Math.max(-3, Math.min(8.5, params.facilityAppealBonus));
  }

  // If beating top competing offer's total value decisively, boost
  if (topCompetingOffer && totalVal >= topCompetingOffer.totalValue * 1.06) {
    weighted += 6;
  } else if (topCompetingOffer && totalVal < topCompetingOffer.totalValue * 0.88) {
    weighted -= 10;
  }

  const interestScore = Math.max(5, Math.min(99, Math.round(weighted)));

  let verdict: FaInterestEvaluation['verdict'] = 'reject';
  let agentComment = '';
  let counterAsk: FaInterestEvaluation['counterAsk'];

  if (interestScore >= 74) {
    verdict = 'accept_ready';
    agentComment =
      fa.isRfa && fa.prevTeamId && fa.prevTeamId !== team.id
        ? `에이전트: "훌륭한 조건입니다! 지금 바로 오퍼시트에 서명해 원소속 구단(${fa.prevTeamId})에 48시간 매칭 결단을 넘기겠습니다."`
        : `에이전트: "${team.name}의 제안에 매우 만족합니다! 즉시 합의에 서명할 준비가 되어 있습니다."`;
  } else if (interestScore >= 60) {
    verdict = 'counter';
    const bumpedSal = Math.min(
      getPlayerMaxSalary(fa.age, cba),
      Math.round(Math.max(firstYearSalary * 1.12, benchmarkAav * 1.02))
    );
    counterAsk = {
      years: Math.max(years, preferredYears),
      firstYearSalary: bumpedSal,
      option: 'PO',
    };
    agentComment = topCompetingOffer
      ? `에이전트: "${topCompetingOffer.teamAbbr}에서 ${topCompetingOffer.years}년 ${formatMillions(topCompetingOffer.totalValue)} 제안이 들어와 있습니다. 첫해 ${formatMillions(bumpedSal)} + 플레이어 옵션(PO) 수준이면 바로 합의하겠습니다."`
      : `에이전트: "방향성은 좋지만 조건이 살짝 아쉽습니다. ${counterAsk.years}년 첫해 ${formatMillions(bumpedSal)} (PO 포함)으로 조정해 주시면 서명하겠습니다."`;
  } else if (interestScore >= 46) {
    verdict = 'considering';
    agentComment = `에이전트: "현재 조건은 시장 평가(${formatMillions(asking)}) 대비 낮습니다. 연봉을 높이거나 플레이어 옵션·장기 계약으로 매력도를 올려주세요."`;
  } else {
    verdict = 'reject';
    agentComment = `에이전트: "선수의 가치와 성향(${priorities.label})에 한참 못 미치는 제안입니다. 협상이 어렵습니다."`;
  }

  return { interestScore, verdict, agentComment, counterAsk, topCompetingOffer };
}

export function renouncePlayerBirdRights(
  freeAgents: FreeAgent[],
  teamId: string,
  faId: string
): FreeAgent[] {
  return freeAgents.map((f) => {
    if (f.id !== faId || f.prevTeamId !== teamId) return f;
    return {
      ...f,
      renounced: true,
      birdRights: 'none',
      capHold: 0,
      isRfa: false,
      qoExtended: false,
    };
  });
}

export function toggleRfaQualifyingOffer(
  freeAgents: FreeAgent[],
  teamId: string,
  faId: string
): FreeAgent[] {
  return freeAgents.map((f) => {
    if (f.id !== faId || f.prevTeamId !== teamId || f.renounced || !f.qoSalary) return f;
    const nextQo = !f.qoExtended;
    return {
      ...f,
      qoExtended: nextQo,
      isRfa: nextQo,
    };
  });
}

function buildContractString(
  years: number,
  offseasonYear: number,
  option: ContractOptionType,
  hasNtc: boolean,
  exc: FaExceptionType
): string {
  const endYr = String(offseasonYear + years).slice(2);
  if (exc === 'two_way') return `2yr/TW (${offseasonYear}-${endYr})`;
  const tags: string[] = [];
  if (exc === 'non_tax_mle') tags.push('NTMLE');
  else if (exc === 'tax_mle') tags.push('TMLE');
  else if (exc === 'room_mle') tags.push('RMLE');
  else if (exc === 'bae') tags.push('BAE');
  else if (exc === 'sign_and_trade') tags.push('S&T');
  else if (exc === 'vet_min') tags.push('Min');
  if (option !== 'none') tags.push(option);
  if (hasNtc) tags.push('NTC');
  const suffix = tags.length > 0 ? ` ${tags.join(' ')}` : '';
  return `${years}yr (${offseasonYear}-${endYr})${suffix}`;
}

/**
 * Finalizes an agreed FA contract onto the signing team's roster, updates exception usage & hardCap,
 * and removes the player from the FA pool.
 */
export function finalizeFaSigningOnState(params: {
  teams: Team[];
  freeAgents: FreeAgent[];
  freeAgency: FreeAgencyState;
  offer: FaContractOffer;
  cba: CBAConfig;
  date: string;
  wasRfaMatch?: boolean;
  wasSignAndTrade?: boolean;
  fromTeamId?: string;
}): {
  teams: Team[];
  freeAgents: FreeAgent[];
  freeAgency: FreeAgencyState;
  signing: CompletedFaSigning;
} {
  const { offer, cba, date, wasRfaMatch, wasSignAndTrade, fromTeamId } = params;
  const nextTeams = structuredClone(params.teams);
  const nextFaState = structuredClone(params.freeAgency);
  const fa = params.freeAgents.find((f) => f.id === offer.faId);
  const team = nextTeams.find((t) => t.id === offer.teamId);

  if (!fa || !team) {
    return {
      teams: nextTeams,
      freeAgents: params.freeAgents,
      freeAgency: nextFaState,
      signing: {
        id: `sign-noop-${Date.now()}`,
        date,
        faName: fa?.name ?? offer.faId,
        pos: fa?.pos ?? '-',
        ovr: fa?.ovr ?? 70,
        teamId: offer.teamId,
        teamAbbr: offer.teamAbbr,
        years: offer.years,
        firstYearSalary: offer.firstYearSalary,
        totalValue: offer.totalValue,
        exceptionUsed: offer.exceptionUsed,
        contractLabel: '',
      },
    };
  }

  const isTwoWay = offer.exceptionUsed === 'two_way';
  // Enforce roster ceiling cleanly for AI auto-signings
  if (isTwoWay) {
    const tw = team.players.filter((p) => p.isTwoWay);
    if (tw.length >= 3) {
      const lowest = [...tw].sort((a, b) => a.ovr - b.ovr)[0];
      team.players = team.players.filter((p) => p.id !== lowest.id);
    }
  } else {
    const std = team.players.filter((p) => !p.isTwoWay);
    if (std.length >= 15) {
      const lowest = [...std].sort((a, b) => a.ovr - b.ovr)[0];
      team.players = team.players.filter((p) => p.id !== lowest.id);
      if (team.starterIds) team.starterIds = team.starterIds.filter((id) => id !== lowest.id);
    }
  }

  const contractLabel = buildContractString(
    offer.years,
    nextFaState.offseasonYear,
    offer.option,
    offer.hasNtc,
    offer.exceptionUsed
  );

  const seasonLabel = `${nextFaState.offseasonYear}-${String(nextFaState.offseasonYear + 1).slice(2)}`;
  const histType = wasSignAndTrade ? 'sign_and_trade' : wasRfaMatch ? 'rfa_match' : 'fa_signing';
  const histSummary = wasSignAndTrade
    ? `사인앤트레이드 영입 (from ${fromTeamId ?? fa.prevTeamId ?? 'FA'} · ${offer.years}년 ${formatMillions(offer.totalValue)})`
    : wasRfaMatch
      ? `RFA 오퍼시트 매칭 잔류 (${offer.years}년 ${formatMillions(offer.totalValue)})`
      : `FA 계약 체결 (${offer.years}년 ${formatMillions(offer.totalValue)} · ${getExceptionLabel(offer.exceptionUsed)})`;

  const tradeRestriction = !isTwoWay
    ? buildFaTradeRestriction({
        signedDate: date,
        seasonStartYear: nextFaState.offseasonYear,
        exceptionUsed: offer.exceptionUsed,
        prevSalary: fa.prevSalary,
        newSalary: offer.firstYearSalary,
        teamOverCap: team.payroll >= cba.salaryCap,
      })
    : undefined;

  const newPlayer: Player = {
    id: `${team.abbr.toLowerCase()}-fa-${nextFaState.offseasonYear}-${fa.id.replace(/[^a-z0-9]/gi, '').slice(-10)}`,
    name: fa.name,
    pos: fa.pos,
    age: fa.age,
    yos: fa.yos,
    accolades: fa.accolades,
    dvpeEligibleTeamId: fa.prevTeamId === team.id ? fa.dvpeEligibleTeamId : null,
    tradeRestriction,
    salary: isTwoWay ? cba.twoWaySalary : offer.firstYearSalary,
    contract: contractLabel,
    draft: fa.draft,
    isTwoWay,
    isExpiring: offer.years === 1,
    ovr: fa.ovr,
    ratings: fa.ratings,
    subRatings: fa.subRatings,
    badges: fa.badges,
    hiddenProfile: fa.hiddenProfile,
    injury: null,
    rookieMeta: fa.rookieMeta,
    archetypeState: fa.archetypeState,
    hiddenArchetypes: fa.hiddenArchetypes,
    fatigue: 0,
    loadManagement: 'normal',
    ...(offer.rolePromise
      ? {
          rolePromise: {
            role: offer.rolePromise,
            promisedSeason: nextFaState.offseasonYear,
            promisedDate: date,
          },
          roleExpectation:
            offer.rolePromise === 'starter'
              ? ('starter' as const)
              : offer.rolePromise === 'sixth_man'
                ? ('sixth_man' as const)
                : ('rotation' as const),
        }
      : {}),
    contractHistory: [
      {
        season: seasonLabel,
        date,
        teamAbbr: team.abbr,
        type: histType,
        summary: histSummary,
        annualSalary: isTwoWay ? cba.twoWaySalary : offer.firstYearSalary,
      },
    ],
  };

  const jerseyRes = assignJerseyNumberForTeam({
    player: newPlayer,
    teamId: team.id,
    existingRoster: team.players,
    leagueRecords: createInitialLeagueRecordsState(),
  });
  newPlayer.jerseyNumber = jerseyRes.jerseyNumber;

  team.players.push(newPlayer);
  team.payroll = team.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0) + (team.deadCap ?? 0);
  team.teamOvr = computeTeamOvr(team.players);

  // Update team exceptions & NBA CBA Hard Cap triggers
  const usage = nextFaState.teamExceptions[team.id] ?? createEmptyExceptionUsage();
  if (offer.exceptionUsed === 'non_tax_mle') {
    usage.nonTaxMleUsed += offer.firstYearSalary;
    team.hardCap = '1st';
  } else if (offer.exceptionUsed === 'bae') {
    usage.baeUsed = true;
    team.hardCap = '1st';
  } else if (offer.exceptionUsed === 'tax_mle') {
    usage.taxMleUsed += offer.firstYearSalary;
    if (team.hardCap !== '1st') team.hardCap = '2nd';
  } else if (offer.exceptionUsed === 'room_mle') {
    usage.roomMleUsed += offer.firstYearSalary;
  } else if (offer.exceptionUsed === 'cap_space') {
    usage.usedCapSpace = true;
  } else if (offer.exceptionUsed === 'sign_and_trade') {
    usage.sntAcquired = true;
    team.hardCap = '1st';
  }
  nextFaState.teamExceptions[team.id] = usage;

  // Remove FA from pool & resolve all offers for this FA
  const nextFreeAgents = params.freeAgents.filter((f) => f.id !== fa.id);
  nextFaState.offers = nextFaState.offers.filter((o) => o.faId !== fa.id);

  const signing: CompletedFaSigning = {
    id: `sign-${fa.id}-${Date.now()}`,
    date,
    faName: fa.name,
    pos: fa.pos,
    ovr: fa.ovr,
    teamId: team.id,
    teamAbbr: team.abbr,
    years: offer.years,
    firstYearSalary: isTwoWay ? cba.twoWaySalary : offer.firstYearSalary,
    totalValue: isTwoWay ? cba.twoWaySalary * offer.years : offer.totalValue,
    exceptionUsed: offer.exceptionUsed,
    contractLabel,
    wasRfaMatch,
    wasSignAndTrade,
    fromTeamId,
  };
  nextFaState.completedSignings.unshift(signing);

  return { teams: nextTeams, freeAgents: nextFreeAgents, freeAgency: nextFaState, signing };
}

// =========================================================================
// INTEGRATED SIGN-AND-TRADE (S&T) WITH BYC 50% RULE & 1ST APRON HARD CAP
// =========================================================================

export interface SignAndTradeValidation {
  valid: boolean;
  reasons: string[];
  bycApplied: boolean;
  originOutgoingCredit: number;
  receivingIncomingSalary: number;
  receivingPostPayroll: number;
}

export function validateSignAndTrade(params: {
  teams: Team[];
  freeAgents: FreeAgent[];
  freeAgency: FreeAgencyState;
  proposal: SignAndTradeProposal;
  cba: CBAConfig;
  seasonStartYear: number;
}): SignAndTradeValidation {
  const { teams, freeAgents, freeAgency, proposal, cba, seasonStartYear } = params;
  const reasons: string[] = [];

  const fa = freeAgents.find((f) => f.id === proposal.faId);
  const recTeam = teams.find((t) => t.id === proposal.receivingTeamId);
  const origTeam = teams.find((t) => t.id === proposal.originTeamId);

  if (!fa || !recTeam || !origTeam) {
    return {
      valid: false,
      reasons: ['유효하지 않은 선수 또는 구단입니다.'],
      bycApplied: false,
      originOutgoingCredit: 0,
      receivingIncomingSalary: proposal.firstYearSalary,
      receivingPostPayroll: recTeam?.payroll ?? 0,
    };
  }

  if (fa.prevTeamId !== origTeam.id || fa.renounced) {
    reasons.push('사인앤트레이드는 원소속 구단이 버드권을 유지 중인 미계약 FA에게만 가능합니다.');
  }
  if (recTeam.id === origTeam.id) {
    reasons.push('자팀 FA는 사인앤트레이드 대신 버드권 재계약을 사용하세요.');
  }
  if (freeAgency.offers.some((o) => o.faId === fa.id && o.status === 'offer_sheet_rfa')) {
    reasons.push('이미 오퍼시트가 제출된 RFA 선수는 사인앤트레이드할 수 없습니다.');
  }
  if (proposal.years !== 3 && proposal.years !== 4) {
    reasons.push('NBA CBA 규정상 사인앤트레이드 계약 기간은 3년 또는 4년이어야 합니다.');
  }

  const maxSal = getPlayerMaxSalary(fa.age, cba);
  if (proposal.firstYearSalary < cba.vetMinCapHit || proposal.firstYearSalary > maxSal) {
    reasons.push(`연봉은 ${formatMoney(cba.vetMinCapHit)} ~ ${formatMoney(maxSal)} 범위여야 합니다.`);
  }

  const sentPlayers = proposal.sendPlayerIds
    .map((id) => recTeam.players.find((p) => p.id === id && !p.isTwoWay))
    .filter((p): p is Player => Boolean(p));

  if (sentPlayers.length === 0 && proposal.sendPicks.length === 0) {
    reasons.push('원소속 구단에 보낼 보상 자산(선수 또는 드래프트 픽)을 최소 1개 이상 선택하세요.');
  }

  const sentSalary = sentPlayers.reduce((a, p) => a + p.salary, 0);
  const recIncoming = proposal.firstYearSalary;
  const recPostPayroll = recTeam.payroll - sentSalary + recIncoming;

  // 1st Apron Hard Cap rule for S&T acquiring team (2023/2026-27 NBA CBA)
  if (recPostPayroll > cba.firstApron) {
    reasons.push(
      `${recTeam.abbr}: 사인앤트레이드 영입 구단은 1st Apron(${formatMillions(cba.firstApron)}) 하드캡을 초과할 수 없습니다 (예상 ${formatMillions(recPostPayroll)}).`
    );
  }

  // Receiving team salary matching
  let recMaxIn = 0;
  if (recTeam.payroll < cba.salaryCap) {
    recMaxIn = sentSalary + (cba.salaryCap - recTeam.payroll);
  }
  let bandMax = 0;
  if (sentSalary > 0) {
    if (recTeam.payroll >= cba.luxuryTax) bandMax = Math.floor(sentSalary * 1.1) + 250_000;
    else if (sentSalary <= 7_500_000) bandMax = Math.floor(sentSalary * 2.0) + 250_000;
    else if (sentSalary <= 29_000_000) bandMax = sentSalary + 7_500_000;
    else bandMax = Math.floor(sentSalary * 1.25) + 250_000;
  }
  const allowedRecIn = Math.max(recMaxIn, bandMax);
  if (recIncoming > allowedRecIn) {
    reasons.push(
      `${recTeam.abbr} 연봉 매칭 부족: 영입 ${formatMillions(recIncoming)} > 허용 ${formatMillions(allowedRecIn)} (송출 선수 연봉을 늘리세요)`
    );
  }

  // BYC (Base Year Compensation) 50% rule on Origin Team outgoing salary
  const prevSal = fa.prevSalary ?? cba.vetMinCapHit;
  const bycApplied = origTeam.payroll >= cba.salaryCap && recIncoming >= prevSal * 1.2;
  const originOutgoingCredit = bycApplied
    ? Math.max(prevSal, Math.round(recIncoming * 0.5))
    : recIncoming;

  // Origin team incoming salary matching (against BYC credit)
  const origPostPayroll = origTeam.payroll + sentSalary;
  if (sentSalary > 0) {
    let origMaxIn =
      origTeam.payroll < cba.salaryCap ? originOutgoingCredit + (cba.salaryCap - origTeam.payroll) : 0;
    let origBand: number;
    if (origTeam.payroll >= cba.secondApron) origBand = originOutgoingCredit;
    else if (origTeam.payroll >= cba.firstApron) origBand = Math.floor(originOutgoingCredit * 1.1);
    else if (originOutgoingCredit <= 7_500_000) origBand = Math.floor(originOutgoingCredit * 2.0) + 250_000;
    else if (originOutgoingCredit <= 29_000_000) origBand = originOutgoingCredit + 7_500_000;
    else origBand = Math.floor(originOutgoingCredit * 1.25) + 250_000;

    origMaxIn = Math.max(origMaxIn, origBand);
    if (sentSalary > origMaxIn) {
      reasons.push(
        `${origTeam.abbr} BYC 연봉 매칭 초과: 수령 ${formatMillions(sentSalary)} > BYC 허용 ${formatMillions(origMaxIn)} (송출 연봉을 줄이세요)`
      );
    }
    if (origTeam.hardCap === '1st' && origPostPayroll > cba.firstApron) {
      reasons.push(`${origTeam.abbr}: 1st Apron 하드캡 초과로 해당 연봉을 수령할 수 없습니다.`);
    }
    if (origTeam.hardCap === '2nd' && origPostPayroll > cba.secondApron) {
      reasons.push(`${origTeam.abbr}: 2nd Apron 하드캡 초과로 해당 연봉을 수령할 수 없습니다.`);
    }
  }

  // Roster limits (10..15)
  const recStdAfter = recTeam.players.filter((p) => !p.isTwoWay).length - sentPlayers.length + 1;
  const origStdAfter = origTeam.players.filter((p) => !p.isTwoWay).length + sentPlayers.length;
  if (recStdAfter > 15) reasons.push(`${recTeam.abbr}: 표준 로스터 15명 초과 (${recStdAfter}명)`);
  if (recStdAfter < 10) reasons.push(`${recTeam.abbr}: 최소 로스터 10명 미달 (${recStdAfter}명)`);
  if (origStdAfter > 15) reasons.push(`${origTeam.abbr}: 송출 선수 수령 시 표준 로스터 15명 초과 (${origStdAfter}명)`);

  // NTC check on outgoing players
  for (const pl of sentPlayers) {
    if (pl.contract.toUpperCase().includes('NTC') && !origTeam.gm.direction.includes('Contender')) {
      reasons.push(`${pl.name} 선수가 노트레이드 조항(NTC)으로 ${origTeam.abbr} 이적을 거부했습니다.`);
    }
  }

  // Stepien Rule on outgoing 1R picks
  const out1R = proposal.sendPicks.filter((pk) => pk.round === '1R');
  if (out1R.length > 0) {
    const postHas1R: Record<number, boolean> = {};
    for (let y = seasonStartYear + 1; y <= seasonStartYear + 7; y++) {
      const yr = String(y);
      const ownedBefore = countOwnedPicksInSlot(recTeam.picks.firstRound[yr]);
      const outCnt = out1R.filter((pk) => pk.year === yr).length;
      postHas1R[y] = Math.max(0, ownedBefore - outCnt) > 0;
    }
    for (const pk of out1R) {
      const y = Number(pk.year);
      if (!postHas1R[y]) {
        if ((y - 1 >= seasonStartYear + 1 && !postHas1R[y - 1]) || (y + 1 <= seasonStartYear + 7 && !postHas1R[y + 1])) {
          reasons.push(`${recTeam.abbr}: 스텝이언 룰 위반 (${y}년 1R 송출 시 연속 2년 1R 공백)`);
          break;
        }
      }
    }
  }

  return {
    valid: reasons.length === 0,
    reasons,
    bycApplied,
    originOutgoingCredit,
    receivingIncomingSalary: recIncoming,
    receivingPostPayroll: recPostPayroll,
  };
}

export function evaluateSignAndTradeAI(params: {
  teams: Team[];
  freeAgents: FreeAgent[];
  freeAgency: FreeAgencyState;
  proposal: SignAndTradeProposal;
  cba: CBAConfig;
  seasonStartYear: number;
}): {
  playerAccepted: boolean;
  originAccepted: boolean;
  playerInterest: number;
  originComment: string;
  playerComment: string;
} {
  const { teams, freeAgents, freeAgency, proposal, cba, seasonStartYear } = params;
  const fa = freeAgents.find((f) => f.id === proposal.faId)!;
  const recTeam = teams.find((t) => t.id === proposal.receivingTeamId)!;
  const origTeam = teams.find((t) => t.id === proposal.originTeamId)!;

  const playerEval = evaluateFaOfferInterest({
    fa,
    team: recTeam,
    years: proposal.years,
    firstYearSalary: proposal.firstYearSalary,
    annualRaisePct: 0.05,
    option: proposal.option,
    hasNtc: false,
    competingOffers: freeAgency.offers,
    cba,
  });

  const dir = origTeam.gm.direction;
  const stance = getTeamLiveStance(origTeam, teams);
  const sentPlayers = proposal.sendPlayerIds
    .map((id) => recTeam.players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));

  const compValue =
    sentPlayers.reduce((a, p) => a + playerTradeValue(p, dir, stance), 0) +
    proposal.sendPicks.reduce((a, pk) => a + pickTradeValue(pk, dir, stance, seasonStartYear), 0);

  // Origin team loses FA for nothing if they refuse S&T, so fair S&T compensation is ~35~45% of star value
  const minCompRequired = fa.ovr >= 85 ? 210 : fa.ovr >= 80 ? 120 : 55;
  const originAccepted = compValue >= minCompRequired;

  const originComment = originAccepted
    ? `GM ${origTeam.gm.name} (${origTeam.abbr}): "FA로 공짜로 떠나보내는 것보다 좋은 보상 패키지입니다. 사인앤트레이드에 협조하겠습니다!"`
    : `GM ${origTeam.gm.name} (${origTeam.abbr}): "사인앤트레이드를 도와주려면 드래프트 픽이나 쓸 만한 로테이션 자원을 조금 더 보태주세요. (현재 가치 ${compValue} / 필요 ${minCompRequired})"`;

  return {
    playerAccepted: playerEval.interestScore >= 68,
    originAccepted,
    playerInterest: playerEval.interestScore,
    originComment,
    playerComment: playerEval.agentComment,
  };
}

export function applySignAndTrade(params: {
  teams: Team[];
  freeAgents: FreeAgent[];
  freeAgency: FreeAgencyState;
  proposal: SignAndTradeProposal;
  cba: CBAConfig;
  season: string;
}): {
  teams: Team[];
  freeAgents: FreeAgent[];
  freeAgency: FreeAgencyState;
  record: LeagueTradeRecord;
  signing: CompletedFaSigning;
  inboxMessage: InboxMessage;
} {
  const { proposal, cba, season } = params;
  const fa = params.freeAgents.find((f) => f.id === proposal.faId)!;
  const recTeamOrig = params.teams.find((t) => t.id === proposal.receivingTeamId)!;
  const origTeamOrig = params.teams.find((t) => t.id === proposal.originTeamId)!;

  const totalValue = computeContractTotalValue(proposal.firstYearSalary, proposal.years, 0.05);
  const sntOffer: FaContractOffer = {
    id: `snt-${fa.id}-${Date.now()}`,
    faId: fa.id,
    teamId: recTeamOrig.id,
    teamAbbr: recTeamOrig.abbr,
    years: proposal.years,
    firstYearSalary: proposal.firstYearSalary,
    annualRaisePct: 0.05,
    totalValue,
    option: proposal.option,
    hasNtc: false,
    exceptionUsed: 'sign_and_trade',
    submittedDate: params.freeAgency.currentDate,
    status: 'signed',
    interestScore: 85,
  };

  // First move outgoing players & picks from receivingTeam -> originTeam
  const movedTeams = structuredClone(params.teams);
  const recTeam = movedTeams.find((t) => t.id === proposal.receivingTeamId)!;
  const origTeam = movedTeams.find((t) => t.id === proposal.originTeamId)!;

  const outPlayers = proposal.sendPlayerIds
    .map((id) => recTeam.players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p))
    .map((p) => structuredClone(p));
  const outIdSet = new Set(proposal.sendPlayerIds);

  recTeam.players = recTeam.players.filter((p) => !outIdSet.has(p.id));
  if (recTeam.starterIds) recTeam.starterIds = recTeam.starterIds.filter((id) => !outIdSet.has(id));
  const baseRecordsForSt = createInitialLeagueRecordsState();
  for (const op of outPlayers) {
    const jRes = assignJerseyNumberForTeam({
      player: op,
      teamId: origTeam.id,
      existingRoster: origTeam.players,
      leagueRecords: baseRecordsForSt,
    });
    op.jerseyNumber = jRes.jerseyNumber;
    origTeam.players.push(op);
  }

  for (const pk of proposal.sendPicks) {
    const srcBucket = pk.round === '1R' ? recTeam.picks.firstRound : recTeam.picks.secondRound;
    const dstBucket = pk.round === '1R' ? origTeam.picks.firstRound : origTeam.picks.secondRound;
    srcBucket[pk.year] = `To ${origTeam.abbr} (S&T)`;
    dstBucket[pk.year] = dstBucket[pk.year]
      ? `${dstBucket[pk.year]} + ${recTeam.abbr} ${pk.round}`
      : `${recTeam.abbr} ${pk.round}`;
  }

  origTeam.payroll =
    origTeam.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0) + (origTeam.deadCap ?? 0);
  origTeam.teamOvr = computeTeamOvr(origTeam.players);

  // Now finalize the FA signing onto recTeam (also triggers 1st Apron hardCap!)
  const finalized = finalizeFaSigningOnState({
    teams: movedTeams,
    freeAgents: params.freeAgents,
    freeAgency: params.freeAgency,
    offer: sntOffer,
    cba,
    date: params.freeAgency.currentDate,
    wasSignAndTrade: true,
    fromTeamId: origTeamOrig.id,
  });

  const record: LeagueTradeRecord = {
    id: `tr-snt-${Date.now()}`,
    date: params.freeAgency.currentDate,
    season,
    isMultiTeam: false,
    isAiGenerated: false,
    teams: [recTeamOrig.id, origTeamOrig.id],
    headline: `[사인앤트레이드] ${fa.name} (${proposal.years}년 ${formatMillions(totalValue)}) → ${recTeamOrig.abbr}`,
    summary: [
      {
        teamId: recTeamOrig.id,
        receivedPlayers: [`${fa.name} (${fa.pos}, OVR ${fa.ovr} · S&T)`],
        receivedPicks: [],
      },
      {
        teamId: origTeamOrig.id,
        receivedPlayers: outPlayers.map((p) => `${p.name} (${p.pos}, OVR ${p.ovr})`),
        receivedPicks: proposal.sendPicks.map((pk) => `${pk.year} ${pk.round} (from ${recTeamOrig.abbr})`),
      },
    ],
  };

  const inboxMessage: InboxMessage = {
    id: `msg-snt-${record.id}`,
    date: params.freeAgency.currentDate,
    category: 'scouting',
    senderName: 'NBA 리그 사무국 (FA 승인)',
    senderRole: 'Sign-and-Trade Official',
    subject: `[사인앤트레이드 공식 성사] ${fa.name}, ${recTeamOrig.name} 합류!`,
    body:
      `${origTeamOrig.name}와 ${recTeamOrig.name} 간의 ${fa.name} 사인앤트레이드(${proposal.years}년 총액 ${formatMillions(totalValue)})가 공식 승인되었습니다.\n\n` +
      `⚠️ NBA CBA 규정에 따라 영입 구단(${recTeamOrig.abbr})에 이번 시즌 1st Apron(${formatMillions(cba.firstApron)}) 하드캡이 자동 적용되었습니다.`,
    read: false,
    requiresAction: false,
    quickLinkTab: 'fa',
    quickLinkLabel: 'FA 협상 센터 보기',
  };

  return {
    teams: finalized.teams,
    freeAgents: finalized.freeAgents,
    freeAgency: finalized.freeAgency,
    record,
    signing: finalized.signing,
    inboxMessage,
  };
}

// =========================================================================
// JULY 1..30 FREE AGENCY INITIALIZATION & DAILY AI BIDDING SIMULATION
// =========================================================================

function pickBestExceptionForAiTeam(
  aiTeam: Team,
  fa: FreeAgent,
  freeAgents: FreeAgent[],
  cba: CBAConfig,
  usage: TeamExceptionUsage
): { exception: FaExceptionType; maxSal: number; maxYrs: number; raisePct: number } | null {
  const sheet = computeTeamCapSheet(aiTeam, freeAgents, cba, usage);
  if (sheet.stdCount >= 15) return null;

  const order: FaExceptionType[] =
    fa.prevTeamId === aiTeam.id && !fa.renounced
      ? ['full_bird', 'early_bird', 'non_bird', 'cap_space', 'non_tax_mle', 'tax_mle', 'room_mle', 'bae', 'vet_min']
      : ['cap_space', 'non_tax_mle', 'room_mle', 'tax_mle', 'bae', 'vet_min'];

  for (const exc of order) {
    const c = getExceptionCeilingForFa(exc, fa, sheet, cba);
    if (c.allowed && c.maxSalary >= cba.vetMinCapHit) {
      // Respect existing/triggered hard cap
      const effHc = aiTeam.hardCap === '1st' || c.hardCapTrigger === '1st' ? '1st' : aiTeam.hardCap === '2nd' || c.hardCapTrigger === '2nd' ? '2nd' : null;
      const capRoomLimit =
        effHc === '1st' ? sheet.roomUnderFirstApron : effHc === '2nd' ? sheet.roomUnderSecondApron : c.maxSalary;
      const effMax = Math.min(c.maxSalary, capRoomLimit);
      if (effMax >= cba.vetMinCapHit) {
        return { exception: exc, maxSal: effMax, maxYrs: c.maxYears, raisePct: c.raisePct };
      }
    }
  }
  return null;
}

function runAiBiddingWave(params: {
  teams: Team[];
  freeAgents: FreeAgent[];
  freeAgency: FreeAgencyState;
  userTeamId: string | null;
  cba: CBAConfig;
  maxNewOffers: number;
}): {
  teams: Team[];
  freeAgents: FreeAgent[];
  freeAgency: FreeAgencyState;
  inboxMessages: InboxMessage[];
  logs: ActivityLog[];
} {
  let teams = structuredClone(params.teams);
  let freeAgents = structuredClone(params.freeAgents);
  let faState = structuredClone(params.freeAgency);
  const inboxMessages: InboxMessage[] = [];
  const logs: ActivityLog[] = [];

  const curDate = faState.currentDate;
  const aiTeams = teams.filter((t) => t.id !== params.userTeamId);

  // 1. Settle mature AI offers (submitted >= 2 days ago and not beaten by user)
  const offersSnapshot = [...faState.offers];
  for (const off of offersSnapshot) {
    if (off.teamId === params.userTeamId) continue;
    if (off.status !== 'pending') continue;
    const fa = freeAgents.find((f) => f.id === off.faId);
    if (!fa) continue;

    // Skip if another offer on this FA has higher total value
    const bestForFa = faState.offers
      .filter((o) => o.faId === fa.id && o.status !== 'declined')
      .sort((a, b) => b.totalValue - a.totalValue)[0];
    if (bestForFa && bestForFa.id !== off.id) continue;

    const twoDaysAfter = addDaysIso(off.submittedDate, 2);
    if (curDate < twoDaysAfter) continue;

    // Opposing AI team submitting an Offer Sheet to a USER-owned RFA!
    if (fa.isRfa && fa.prevTeamId === params.userTeamId && !fa.renounced) {
      const targetRef = faState.offers.find((o) => o.id === off.id);
      if (targetRef) {
        targetRef.status = 'offer_sheet_rfa';
        targetRef.rfaMatchDeadline = faState.isMoratorium
          ? addDaysIso(faState.moratoriumEndDate, 2)
          : addDaysIso(curDate, 2);
        inboxMessages.push({
          id: `msg-rfa-sheet-${off.id}`,
          date: curDate,
          category: 'scouting',
          senderName: `${off.teamAbbr} 구단 오퍼시트 통보`,
          senderRole: 'RFA Offer Sheet Alert',
          subject: `[긴급 · 48시간 매칭] ${fa.name}, ${off.teamAbbr} 오퍼시트(${off.years}년 ${formatMillions(off.totalValue)}) 서명!`,
          body:
            `우리 구단 제한적 자유계약선수(RFA) ${fa.name} (${fa.pos})가 ${off.teamAbbr}의 ${off.years}년 총액 ${formatMillions(off.totalValue)} (첫해 ${formatMillions(off.firstYearSalary)}) 오퍼시트에 서명했습니다!\n\n` +
            `• 매칭 마감 시한: ${targetRef.rfaMatchDeadline} (48시간)\n` +
            `• [FA 시장] 탭에서 [오퍼시트 매칭 (잔류)] 또는 [매칭 포기]를 결정해 주세요.`,
          read: false,
          requiresAction: false,
          quickLinkTab: 'fa',
          quickLinkLabel: 'RFA 매칭 결정하기',
        });
        logs.push({
          id: `log-rfa-os-${off.id}`,
          date: curDate,
          type: 'system',
          message: `[RFA 오퍼시트] ${off.teamAbbr} → ${fa.name} (${off.years}년 ${formatMillions(off.totalValue)}) — 마감 ${targetRef.rfaMatchDeadline}`,
        });
      }
      continue;
    }

    // AI-owned RFA: AI origin team decides immediately post-moratorium or verbally
    if (fa.isRfa && fa.prevTeamId && fa.prevTeamId !== off.teamId && !fa.renounced) {
      const originTeam = teams.find((t) => t.id === fa.prevTeamId);
      const shouldMatch = Boolean(originTeam && (fa.ovr >= 78 || off.firstYearSalary <= fa.askingSalary * 1.12));
      const signingOffer: FaContractOffer = shouldMatch && originTeam
        ? { ...off, teamId: originTeam.id, teamAbbr: originTeam.abbr, exceptionUsed: 'full_bird' }
        : off;
      if (faState.isMoratorium) {
        const ref = faState.offers.find((o) => o.id === off.id);
        if (ref) {
          ref.teamId = signingOffer.teamId;
          ref.teamAbbr = signingOffer.teamAbbr;
          ref.status = 'verbal_agreed';
        }
      } else {
        const fin = finalizeFaSigningOnState({
          teams,
          freeAgents,
          freeAgency: faState,
          offer: signingOffer,
          cba: params.cba,
          date: curDate,
          wasRfaMatch: shouldMatch,
        });
        teams = fin.teams;
        freeAgents = fin.freeAgents;
        faState = fin.freeAgency;
        logs.push({
          id: `log-ai-sign-${fin.signing.id}`,
          date: curDate,
          type: 'signing',
          message: shouldMatch
            ? `[RFA 매칭] ${fin.signing.teamAbbr}, ${fa.name} (${off.years}년 ${formatMillions(off.totalValue)}) 매칭 잔류`
            : `[FA 계약] ${fin.signing.teamAbbr}, ${fa.name} (${off.years}년 ${formatMillions(off.totalValue)}) 영입`,
        });
      }
      continue;
    }

    // Standard UFA AI agreement
    if (faState.isMoratorium) {
      const ref = faState.offers.find((o) => o.id === off.id);
      if (ref) ref.status = 'verbal_agreed';
    } else {
      const fin = finalizeFaSigningOnState({
        teams,
        freeAgents,
        freeAgency: faState,
        offer: off,
        cba: params.cba,
        date: curDate,
      });
      teams = fin.teams;
      freeAgents = fin.freeAgents;
      faState = fin.freeAgency;
      logs.push({
        id: `log-ai-sign-${fin.signing.id}`,
        date: curDate,
        type: 'signing',
        message: `[FA 계약] ${fin.signing.teamAbbr}, ${fa.name} (${off.years}년 ${formatMillions(off.totalValue)}) 영입`,
      });
    }
  }

  // 2. Generate fresh AI competing offers on top unsigned FAs
  const availableTop = [...freeAgents]
    .filter((f) => !faState.offers.some((o) => o.faId === f.id && (o.status === 'verbal_agreed' || o.status === 'offer_sheet_rfa')))
    .sort((a, b) => b.ovr - a.ovr)
    .slice(0, 28);

  let created = 0;
  const daySeed = hashStr(curDate);

  for (let i = 0; i < availableTop.length && created < params.maxNewOffers; i++) {
    const fa = availableTop[(i + (daySeed % Math.max(1, availableTop.length))) % availableTop.length];
    if (!fa) continue;

    // Prefer own team first for stars/RFAs, or cap-space/MLE rivals
    const candidates = [...aiTeams].sort((a, b) => {
      const aOwn = fa.prevTeamId === a.id && !fa.renounced ? 1 : 0;
      const bOwn = fa.prevTeamId === b.id && !fa.renounced ? 1 : 0;
      if (aOwn !== bOwn) return bOwn - aOwn;
      return (hashStr(a.id + fa.id + curDate) % 100) - (hashStr(b.id + fa.id + curDate) % 100);
    });

    for (const aiTeam of candidates.slice(0, 6)) {
      if (faState.offers.some((o) => o.faId === fa.id && o.teamId === aiTeam.id)) continue;
      const usage = faState.teamExceptions[aiTeam.id] ?? createEmptyExceptionUsage();
      const picked = pickBestExceptionForAiTeam(aiTeam, fa, freeAgents, params.cba, usage);
      if (!picked) continue;

      const ask = fa.askingSalary || computeFaMarketSalary(fa.ovr, fa.age, params.cba);
      if (picked.maxSal < ask * 0.72) continue;

      const offerSal = Math.min(picked.maxSal, Math.max(params.cba.vetMinCapHit, Math.round(ask * (0.94 + ((hashStr(aiTeam.id + fa.id) % 14) / 100)))));
      const yrs = Math.min(picked.maxYrs, fa.isRfa ? Math.max(2, Math.min(4, picked.maxYrs)) : fa.ovr >= 80 ? Math.min(4, picked.maxYrs) : Math.min(3, picked.maxYrs));
      if (fa.isRfa && fa.prevTeamId !== aiTeam.id && yrs < 2) continue;

      const totalVal = computeContractTotalValue(offerSal, yrs, picked.raisePct);
      const existingBest = faState.offers
        .filter((o) => o.faId === fa.id && o.status !== 'declined')
        .sort((a, b) => b.totalValue - a.totalValue)[0];
      if (existingBest && totalVal <= existingBest.totalValue * 0.98) continue;

      const evalRes = evaluateFaOfferInterest({
        fa,
        team: aiTeam,
        years: yrs,
        firstYearSalary: offerSal,
        annualRaisePct: picked.raisePct,
        option: yrs >= 3 && fa.ovr >= 80 ? 'PO' : 'none',
        hasNtc: false,
        competingOffers: faState.offers,
        cba: params.cba,
      });

      if (evalRes.interestScore < 62) continue;

      faState.offers.push({
        id: `offer-ai-${aiTeam.id}-${fa.id}-${curDate}`,
        faId: fa.id,
        teamId: aiTeam.id,
        teamAbbr: aiTeam.abbr,
        years: yrs,
        firstYearSalary: offerSal,
        annualRaisePct: picked.raisePct,
        totalValue: totalVal,
        option: yrs >= 3 && fa.ovr >= 80 ? 'PO' : 'none',
        hasNtc: false,
        exceptionUsed: picked.exception,
        submittedDate: curDate,
        status: 'pending',
        interestScore: evalRes.interestScore,
      });
      created += 1;
      break;
    }
  }

  return { teams, freeAgents, freeAgency: faState, inboxMessages, logs };
}

export function createInitialFreeAgencyState(params: {
  teams: Team[];
  freeAgents: FreeAgent[];
  userTeamId: string | null;
  offseasonYear: number;
  cba: CBAConfig;
}): {
  teams: Team[];
  freeAgents: FreeAgent[];
  freeAgency: FreeAgencyState;
  inboxMessages: InboxMessage[];
  logs: ActivityLog[];
} {
  const { offseasonYear, cba } = params;
  const startDate = `${offseasonYear}-07-01`;
  const teamExceptions: Record<string, TeamExceptionUsage> = {};
  for (const t of params.teams) {
    teamExceptions[t.id] = createEmptyExceptionUsage();
  }

  const baseState: FreeAgencyState = {
    offseasonYear,
    currentDate: startDate,
    moratoriumEndDate: `${offseasonYear}-07-06`,
    closingDate: `${offseasonYear}-07-30`,
    isMoratorium: true,
    offers: [],
    teamExceptions,
    completedSignings: [],
  };

  // Seed initial Day-1 AI competing bids so the July 1st market feels vibrant immediately
  const seeded = runAiBiddingWave({
    teams: params.teams,
    freeAgents: params.freeAgents,
    freeAgency: baseState,
    userTeamId: params.userTeamId,
    cba,
    maxNewOffers: 10,
  });

  const userExpiringCount = seeded.freeAgents.filter((f) => f.prevTeamId === params.userTeamId).length;
  const userRfaCount = seeded.freeAgents.filter((f) => f.prevTeamId === params.userTeamId && f.isRfa).length;

  const welcomeMail: InboxMessage = {
    id: `msg-fa-open-${offseasonYear}`,
    date: startDate,
    category: 'assistant',
    senderName: 'NBA 리그 사무국 & 샐러리캡 분석팀',
    senderRole: 'Free Agency Moratorium',
    subject: `[개막] ${offseasonYear} 7월 FA 시장(모라토리엄) 공식 오픈!`,
    body:
      `${offseasonYear}년 7월 1일 NBA FA 모라토리엄이 개시되었습니다!\n\n` +
      `• 새 시즌 샐러리캡: ${formatMillions(cba.salaryCap)} / 사치세 ${formatMillions(cba.luxuryTax)} / 1st Apron ${formatMillions(cba.firstApron)} / 2nd Apron ${formatMillions(cba.secondApron)}\n` +
      `• 자팀 만료 FA: ${userExpiringCount}명 (RFA ${userRfaCount}명 포함 · 캡 홀드 적용 중)\n` +
      `• 7월 1일~5일: 구두 합의(Verbal Agreement) 및 사인앤트레이드(S&T) 조율 기간\n` +
      `• 7월 6일: 모라토리엄 공식 해제 → 구두 합의 일괄 계약 발효 및 RFA 48시간 매칭 개시!`,
    read: false,
    requiresAction: false,
    quickLinkTab: 'fa',
    quickLinkLabel: 'FA 협상 센터 이동',
  };

  return {
    teams: seeded.teams,
    freeAgents: seeded.freeAgents,
    freeAgency: seeded.freeAgency,
    inboxMessages: [welcomeMail, ...seeded.inboxMessages],
    logs: seeded.logs,
  };
}

/**
 * Advances July Free Agency by 1 day:
 * - On July 6: lifts Moratorium, officially signs all verbal agreements, starts 48h RFA clocks
 * - Checks expired RFA 48h matching deadlines (AI decides Match vs Walk; un-answered User RFA expires)
 * - Runs a daily AI competitive bidding wave
 */
export function advanceFreeAgencyDay(params: {
  teams: Team[];
  freeAgents: FreeAgent[];
  freeAgency: FreeAgencyState;
  userTeamId: string | null;
  cba: CBAConfig;
}): {
  teams: Team[];
  freeAgents: FreeAgent[];
  freeAgency: FreeAgencyState;
  inboxMessages: InboxMessage[];
  logs: ActivityLog[];
  moratoriumJustLifted: boolean;
} {
  let teams = structuredClone(params.teams);
  let freeAgents = structuredClone(params.freeAgents);
  let faState = structuredClone(params.freeAgency);
  const inboxMessages: InboxMessage[] = [];
  const logs: ActivityLog[] = [];

  if (faState.currentDate >= faState.closingDate) {
    return { teams, freeAgents, freeAgency: faState, inboxMessages, logs, moratoriumJustLifted: false };
  }

  const nextDate = addDaysIso(faState.currentDate, 1);
  const wasMoratorium = faState.isMoratorium;
  faState.currentDate = nextDate;
  faState.isMoratorium = nextDate < faState.moratoriumEndDate;
  const moratoriumJustLifted = wasMoratorium && !faState.isMoratorium;

  // 1. On July 6 Moratorium Lift: execute all verbal agreements + start 48h clock on queued RFA offer sheets
  if (moratoriumJustLifted) {
    const verbalOffers = faState.offers.filter((o) => o.status === 'verbal_agreed');
    let liftedCount = 0;
    for (const vOff of verbalOffers) {
      if (!freeAgents.some((f) => f.id === vOff.faId)) continue;
      const fin = finalizeFaSigningOnState({
        teams,
        freeAgents,
        freeAgency: faState,
        offer: vOff,
        cba: params.cba,
        date: nextDate,
      });
      teams = fin.teams;
      freeAgents = fin.freeAgents;
      faState = fin.freeAgency;
      liftedCount += 1;
      logs.push({
        id: `log-lift-${fin.signing.id}`,
        date: nextDate,
        type: 'signing',
        message: `[공식 계약 발효] ${fin.signing.teamAbbr}, ${fin.signing.faName} (${fin.signing.years}년 ${formatMillions(fin.signing.totalValue)})`,
      });
    }

    for (const o of faState.offers) {
      if (o.status === 'offer_sheet_rfa') {
        o.rfaMatchDeadline = addDaysIso(nextDate, 2);
      }
    }

    inboxMessages.push({
      id: `msg-moratorium-lift-${nextDate}`,
      date: nextDate,
      category: 'media',
      senderName: 'NBA 리그 사무국',
      senderRole: 'Moratorium Lifted',
      subject: `[공식 발표] 7월 6일 FA 모라토리엄 해제! 구두 합의 ${liftedCount}건 공식 발효`,
      body:
        `7월 6일 모라토리엄이 공식 해제되어 구두 합의된 계약 ${liftedCount}건이 정식 발효되었습니다.\n` +
        `• 이제부터 UFA 합의는 즉시 로스터에 반영되며, RFA 오퍼시트는 제출 시점부터 48시간(2일) 매칭 카운트다운이 시작됩니다.`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'fa',
      quickLinkLabel: 'FA 시장 확인',
    });
  }

  // 2. Check RFA 48-hour matching deadlines (post-moratorium)
  if (!faState.isMoratorium) {
    const dueRfas = faState.offers.filter(
      (o) => o.status === 'offer_sheet_rfa' && o.rfaMatchDeadline && nextDate >= o.rfaMatchDeadline
    );
    for (const rfaOff of dueRfas) {
      const fa = freeAgents.find((f) => f.id === rfaOff.faId);
      if (!fa) continue;

      if (fa.prevTeamId === params.userTeamId) {
        // User let 48h deadline pass -> rival wins player
        const fin = finalizeFaSigningOnState({
          teams,
          freeAgents,
          freeAgency: faState,
          offer: rfaOff,
          cba: params.cba,
          date: nextDate,
        });
        teams = fin.teams;
        freeAgents = fin.freeAgents;
        faState = fin.freeAgency;
        logs.push({
          id: `log-rfa-exp-${fin.signing.id}`,
          date: nextDate,
          type: 'system',
          message: `[RFA 매칭 기한 만료] ${fa.name}, ${rfaOff.teamAbbr} 공식 이적 (${rfaOff.years}년 ${formatMillions(rfaOff.totalValue)})`,
        });
        inboxMessages.push({
          id: `msg-rfa-exp-${fin.signing.id}`,
          date: nextDate,
          category: 'scouting',
          senderName: 'NBA 리그 사무국',
          senderRole: 'RFA Deadline Expired',
          subject: `[RFA 이적 확정] ${fa.name} 48시간 매칭 기한 만료 → ${rfaOff.teamAbbr} 합류`,
          body: `${fa.name} 선수의 48시간 매칭 시한이 종료되어 ${rfaOff.teamAbbr}로의 이적이 공식 확정되었습니다.`,
          read: false,
          requiresAction: false,
          quickLinkTab: 'fa',
          quickLinkLabel: 'FA 시장 보기',
        });
      } else {
        // AI origin team decides Match vs Let Walk for User's Offer Sheet!
        const originTeam = teams.find((t) => t.id === fa.prevTeamId);
        const origCanAfford =
          originTeam &&
          !(originTeam.hardCap === '1st' && originTeam.payroll + rfaOff.firstYearSalary > params.cba.firstApron) &&
          !(originTeam.hardCap === '2nd' && originTeam.payroll + rfaOff.firstYearSalary > params.cba.secondApron);

        // AI matches if young/strong star and offer isn't a massive overpay (> 122% of asking)
        const overpayRatio = rfaOff.firstYearSalary / Math.max(1, fa.askingSalary);
        const aiMatches = Boolean(
          originTeam &&
            origCanAfford &&
            ((fa.ovr >= 80 && overpayRatio <= 1.24) || (fa.ovr >= 76 && overpayRatio <= 1.08))
        );

        const finalOffer: FaContractOffer =
          aiMatches && originTeam
            ? { ...rfaOff, teamId: originTeam.id, teamAbbr: originTeam.abbr, exceptionUsed: 'full_bird' }
            : rfaOff;

        const fin = finalizeFaSigningOnState({
          teams,
          freeAgents,
          freeAgency: faState,
          offer: finalOffer,
          cba: params.cba,
          date: nextDate,
          wasRfaMatch: aiMatches,
        });
        teams = fin.teams;
        freeAgents = fin.freeAgents;
        faState = fin.freeAgency;

        const msgSub = aiMatches
          ? `[RFA 매칭 통보] ${originTeam?.abbr}, ${fa.name} 오퍼시트 매칭! 잔류 확정`
          : `[RFA 영입 성공!] ${originTeam?.abbr} 매칭 포기 → ${fa.name} 공식 합류!`;
        logs.push({
          id: `log-rfa-res-${fin.signing.id}`,
          date: nextDate,
          type: 'signing',
          message: msgSub,
        });
        inboxMessages.push({
          id: `msg-rfa-res-${fin.signing.id}`,
          date: nextDate,
          category: 'scouting',
          senderName: `${originTeam?.name ?? '원소속 구단'} 프런트`,
          senderRole: 'RFA Match Resolution',
          subject: msgSub,
          body: aiMatches
            ? `${originTeam?.name}가 48시간 내에 ${fa.name} 선수의 ${rfaOff.years}년 ${formatMillions(rfaOff.totalValue)} 오퍼시트를 공식 매칭하여 잔류시켰습니다.`
            : `${originTeam?.name}가 ${fa.name} 선수의 오퍼시트 매칭을 포기했습니다! ${fa.name} 선수가 우리 구단에 공식 합류했습니다!`,
          read: false,
          requiresAction: false,
          quickLinkTab: 'roster',
          quickLinkLabel: '로스터 확인하기',
        });
      }
    }
  }

  // 3. Daily AI competitive bidding wave
  const wave = runAiBiddingWave({
    teams,
    freeAgents,
    freeAgency: faState,
    userTeamId: params.userTeamId,
    cba: params.cba,
    maxNewOffers: nextDate <= `${faState.offseasonYear}-07-10` ? 7 : 4,
  });

  return {
    teams: wave.teams,
    freeAgents: wave.freeAgents,
    freeAgency: wave.freeAgency,
    inboxMessages: [...inboxMessages, ...wave.inboxMessages],
    logs: [...logs, ...wave.logs],
    moratoriumJustLifted,
  };
}

// ============================================================================
// Phase 30 · 다중 라운드 대화형 FA 협상 엔진 (금액 · 기간 · 옵션 · 역할 약속)
// ============================================================================

export const FA_ROLE_PROMISE_META: Record<
  import('../../types/game').FaRolePromise,
  { label: string; shortLabel: string; desc: string }
> = {
  starter: {
    label: '확고한 주전 보장 (Starter)',
    shortLabel: '주전 보장',
    desc: '개막전 베스트5 및 30분+ 핵심 출전시간 약속',
  },
  sixth_man: {
    label: '핵심 식스맨 (6th Man)',
    shortLabel: '식스맨',
    desc: '벤치 에이스 및 클로징 라인업 우선 기용 약속',
  },
  rotation: {
    label: '안정적 로테이션 (Rotation)',
    shortLabel: '로테이션',
    desc: '경기당 18~24분 꾸준한 로테이션 출전 보장',
  },
  mentor: {
    label: '라커룸 멘토 · 스페셜리스트 (Mentor)',
    shortLabel: '멘토',
    desc: '유망주 멘토링 및 상황별 베테랑 기용',
  },
};

export function getRecommendedRolePromiseForFa(
  fa: FreeAgent
): import('../../types/game').FaRolePromise {
  if (fa.ovr >= 79) return 'starter';
  if (fa.ovr >= 75) return 'sixth_man';
  if (fa.age >= 33 && fa.ovr <= 74) return 'mentor';
  return 'rotation';
}

export function evaluateRolePromiseDelta(
  fa: FreeAgent,
  rolePromise: import('../../types/game').FaRolePromise
): { delta: number; feedback: string } {
  const want = getRecommendedRolePromiseForFa(fa);
  const rankMap = { starter: 4, sixth_man: 3, rotation: 2, mentor: 1 } as const;
  const diff = rankMap[rolePromise] - rankMap[want];

  if (diff >= 1) {
    return {
      delta: rolePromise === 'starter' ? 7 : 4,
      feedback: `${FA_ROLE_PROMISE_META[rolePromise].shortLabel} 약속에 선수가 크게 고무되었습니다.`,
    };
  }
  if (diff === 0) {
    return {
      delta: 3,
      feedback: `기대하던 ${FA_ROLE_PROMISE_META[rolePromise].shortLabel} 역할과 정확히 일치합니다.`,
    };
  }
  if (diff === -1) {
    return {
      delta: -4,
      feedback: `선수는 최소 ${FA_ROLE_PROMISE_META[want].shortLabel} 역할을 원하고 있습니다.`,
    };
  }
  return {
    delta: -10,
    feedback: `${FA_ROLE_PROMISE_META[rolePromise].shortLabel} 역할은 선수의 위상(OVR ${fa.ovr})에 비해 지나치게 낮습니다.`,
  };
}

/**
 * 다중 라운드(최대 4라운드) 에이전트 대화형 FA 협상 1개 라운드를 진행한다.
 * 금액 · 계약 기간 · 옵션(PO/TO) · 역할 약속을 종합 평가해 합의 / 역제안 / 결렬(인내심 소진)을 반환한다.
 */
export function advanceFaNegotiationRound(params: {
  session: import('../../types/game').FaNegotiationSession | null;
  fa: FreeAgent;
  team: Team;
  offer: import('../../types/game').FaNegotiationOfferDraft;
  annualRaisePct: number;
  competingOffers: FaContractOffer[];
  cba: CBAConfig;
  currentDate: string;
  facilityAppealBonus?: number;
}): {
  session: import('../../types/game').FaNegotiationSession;
  turn: import('../../types/game').FaNegotiationTurn;
} {
  const { fa, team, offer, annualRaisePct, competingOffers, cba, currentDate, facilityAppealBonus } = params;
  const maxRounds = 4;

  // 기존 세션이 다른 선수이거나 없으면 새 세션 생성
  const prev =
    params.session && params.session.faId === fa.id
      ? structuredClone(params.session)
      : {
          faId: fa.id,
          faName: fa.name,
          round: 0,
          maxRounds,
          patience: 100,
          status: 'active' as const,
          turns: [],
        };

  const nextRound = prev.round + 1;
  const baseEval = evaluateFaOfferInterest({
    fa,
    team,
    years: offer.years,
    firstYearSalary: offer.firstYearSalary,
    annualRaisePct,
    option: offer.option,
    hasNtc: offer.hasNtc,
    competingOffers,
    cba,
    facilityAppealBonus,
  });

  const roleFit = evaluateRolePromiseDelta(fa, offer.rolePromise);
  // 2라운드 이상 협상 진행 시 에이전트도 소폭 양보(라운드당 +2)
  const roundGoodwill = Math.min(6, (nextRound - 1) * 2);
  const adjustedScore = Math.max(
    5,
    Math.min(99, Math.round(baseEval.interestScore + roleFit.delta + roundGoodwill))
  );

  const asking = Math.max(cba.vetMinCapHit, fa.askingSalary || computeFaMarketSalary(fa.ovr, fa.age, cba));
  const preferredYears = fa.age <= 27 ? 4 : fa.age <= 32 ? 3 : 2;
  const preferredRole = getRecommendedRolePromiseForFa(fa);

  // 항목별 만족도 분해 (UI 칩 시각화용)
  const moneyPct = Math.min(100, Math.max(15, Math.round((offer.firstYearSalary / Math.max(1, asking)) * 88)));
  const yearsPct = offer.years >= preferredYears ? 92 : offer.years === preferredYears - 1 ? 72 : 48;
  const optionPct = offer.option === 'PO' ? 95 : offer.option === 'TO' ? 45 : 75;
  const rolePct = Math.min(100, Math.max(20, 76 + roleFit.delta * 3));
  const teamPct = Math.min(98, Math.max(35, Math.round((team.teamOvr - 68) * 4.5 + (fa.prevTeamId === team.id ? 12 : 0))));

  const breakdown = {
    money: moneyPct,
    years: yearsPct,
    option: optionPct,
    role: rolePct,
    team: teamPct,
  };

  // 합의 판정 (1~2라운드 74+, 3~4라운드 70+)
  const acceptThreshold = nextRound >= 3 ? 70 : 74;
  if (adjustedScore >= acceptThreshold) {
    const turn: import('../../types/game').FaNegotiationTurn = {
      round: nextRound,
      offer,
      interestScore: adjustedScore,
      patienceAfter: prev.patience,
      status: 'accepted',
      agentMessage: `에이전트: "협상 테이블에서 성의를 확인했습니다! ${offer.years}년 첫해 ${formatMillions(offer.firstYearSalary)} · ${FA_ROLE_PROMISE_META[offer.rolePromise].shortLabel}${offer.option !== 'none' ? ` · 최종년 ${offer.option}` : ''} 조건에 최종 합의합니다. 공식 계약서에 서명하겠습니다!"`,
      breakdown,
    };
    const nextSession: import('../../types/game').FaNegotiationSession = {
      ...prev,
      round: nextRound,
      status: 'agreed',
      turns: [...prev.turns, turn],
      agreedOffer: offer,
    };
    return { session: nextSession, turn };
  }

  // 인내심 차감: 점수 차이가 클수록 크게 하락
  const gap = Math.max(1, acceptThreshold - adjustedScore);
  const patienceDrop =
    gap >= 26 ? 38 : gap >= 16 ? 26 : gap >= 8 ? 18 : 12;
  const patienceAfter = Math.max(0, prev.patience - patienceDrop);

  // 결렬 판정 (인내심 0 또는 마지막 4라운드 초과)
  if (patienceAfter <= 0 || nextRound >= maxRounds) {
    const cooldownUntilDate = addDaysIso(currentDate, 5);
    const turn: import('../../types/game').FaNegotiationTurn = {
      round: nextRound,
      offer,
      interestScore: adjustedScore,
      patienceAfter,
      status: 'walked_away',
      agentMessage:
        patienceAfter <= 0
          ? `에이전트: "제시하신 조건과 저희 기대치의 간극이 너무 큽니다. 협상 테이블에서 철수하겠습니다. (${cooldownUntilDate}까지 재협상 불가)"`
          : `에이전트: "4라운드까지 대화를 이어갔지만 최종 합의에 이르지 못했습니다. 다른 구단 오퍼를 우선 검토하겠습니다. (${cooldownUntilDate}까지 쿨다운)"`,
      breakdown,
    };
    const nextSession: import('../../types/game').FaNegotiationSession = {
      ...prev,
      round: nextRound,
      patience: patienceAfter,
      status: 'walked_away',
      turns: [...prev.turns, turn],
      cooldownUntilDate,
    };
    return { session: nextSession, turn };
  }

  // 구체적 역제안(Counter-Proposal) 구성: 가장 부족한 요소를 콕 집어 수정 요구
  const maxSal = getPlayerMaxSalary(fa, cba, {
    teamId: team.id,
    isResigningWithCurrentTeam: fa.prevTeamId === team.id,
  });
  const targetSal = Math.min(
    maxSal,
    Math.max(
      cba.vetMinCapHit,
      Math.round(Math.max(offer.firstYearSalary * 1.1, asking * (nextRound >= 2 ? 0.96 : 1.02)) / 100_000) * 100_000
    )
  );
  const targetYears = Math.max(offer.years, Math.min(4, preferredYears));
  const targetOption: ContractOptionType = offer.option === 'TO' ? 'none' : 'PO';
  const targetRole =
    roleFit.delta < 0 ? preferredRole : offer.rolePromise;

  const demands: string[] = [];
  if (targetSal > offer.firstYearSalary + 400_000) {
    demands.push(`첫해 연봉 ${formatMillions(targetSal)} 이상`);
  }
  if (targetYears > offer.years) {
    demands.push(`${targetYears}년 보장 기간`);
  }
  if (offer.option === 'TO') {
    demands.push('팀 옵션(TO) 삭제');
  } else if (offer.option === 'none' && gap >= 10) {
    demands.push('최종년 플레이어 옵션(PO) 포함');
  }
  if (roleFit.delta < 0) {
    demands.push(`${FA_ROLE_PROMISE_META[preferredRole].shortLabel} 역할 약속`);
  }
  if (demands.length === 0) {
    demands.push(`연봉 소폭 상향(${formatMillions(targetSal)}) 또는 PO 추가`);
  }

  const turn: import('../../types/game').FaNegotiationTurn = {
    round: nextRound,
    offer,
    interestScore: adjustedScore,
    patienceAfter,
    status: 'counter',
    agentMessage: `에이전트 (${nextRound}/${maxRounds}R): "${roleFit.delta < 0 ? `${roleFit.feedback} ` : ''}${demands.join(' + ')} 조건으로 맞춰주시면 바로 사인하겠습니다. (인내심 ${patienceAfter}%)"`,
    counterProposal: {
      years: targetYears,
      firstYearSalary: targetSal,
      option: targetOption,
      rolePromise: targetRole,
    },
    breakdown,
  };

  const nextSession: import('../../types/game').FaNegotiationSession = {
    ...prev,
    round: nextRound,
    patience: patienceAfter,
    status: 'active',
    turns: [...prev.turns, turn],
  };

  return { session: nextSession, turn };
}

