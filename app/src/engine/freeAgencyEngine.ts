import { medicalRecord } from './injurySites';
import { canAdvanceMarket, isOutsideRfa, limitedOfferSheet, rfaClock } from './rfaRules';
import {signedService,qualifyingOffer,qualifiesForNtc} from './contractRecord';
import {targetSize} from './twoWaySeason';
import {bidBudget,makeBidRoom} from './aiFinance';
import {relationDiscount} from './clubRelations';
import { consentRefusal, incomingValue, outgoingValue, qualifyingWindow, signingOverCap, tradeRestriction } from './tradeRules';
import { issueTpe, maxBand, minException } from './exchange';
import { originTerms } from './signTradeOrigin';
import {apronExtras,apronPay,bindCap,book,convertMle,payroll,salarySchedule} from './financeBook';
import { validateLedger } from './pickLedger';
import { getTradablePicks, transferFuturePicks, recordPlayerMove } from './tradeEngine';
import { detailFor } from './playerGrowth';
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
} from '../types/game';
import { addDaysIso, computeTeamOvr, formatMillions, formatMoney } from '../utils/format';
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

export function getPlayerMaxSalary(age: number, cba: CBAConfig,years?:number): number {
  if(years!==undefined)return Math.round(cba.salaryCap*(years>=10?.35:years>=7?.30:.25));
  if (age >= 29) return Math.round(cba.salaryCap * 0.35);
  if (age >= 25) return Math.round(cba.salaryCap * 0.3);
  return Math.round(cba.salaryCap * 0.25);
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

export function computeFaMarketSalary(ovr: number, age: number, cba: CBAConfig,years?:number): number {
  const maxSal = getPlayerMaxSalary(age, cba,years);
  let raw: number;
  if(ovr>=91)raw=maxSal;
  else if(ovr>=86)raw=Math.round(cba.salaryCap*(.195+(ovr-86)*.017)*(age>=33?.82:1))
  else if(ovr>=82)raw=Math.round(cba.salaryCap*(.126+(ovr-82)*.016)*(age>=32?.85:1))
  else if(ovr>=78)raw=Math.round(cba.salaryCap*(.068+(ovr-78)*.012)*(age<=26?1.09:age>=32?.84:1))
  else if(ovr>=75)raw=Math.round(cba.nonTaxMle*(age<=29?.64:.48));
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
  player: Player & {serviceYears?:number},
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
  const isRookieScale = /\bRS\b/i.test(player.contract) && !player.extendedIn;
  const eligible = (isRookieScale || (!player.isTwoWay&&(player.serviceYears??99)<=3)) &&
    !player.optionDeclined && !/TO declined|\bQO\b/i.test(player.contract);
  const isRfa=eligible&&(isRookieScale||player.ovr>=73);
  const maxSal=getPlayerMaxSalary(player.age+1,cba,player.serviceYears);

  const years=player.serviceRecord?.bird;
  const birdRights:BirdRightsType = isRookieScale || (years!==undefined ? years>=3 : /[345]yr/i.test(player.contract))
    ? 'full_bird' : (years!==undefined ? years===2 : /2yr/i.test(player.contract)) ? 'early_bird' : 'non_bird';
  let capHold: number;
  if (isRfa && isRookieScale) {
    capHold = Math.min(maxSal, Math.round(player.salary * (player.salary >= cba.nonTaxMle ? 2.5 : 3.0)));
  } else if (birdRights === 'full_bird') {
    capHold = Math.min(maxSal, Math.round(player.salary * (player.salary >= cba.nonTaxMle ? 1.5 : 1.9)));
  } else if (birdRights === 'early_bird') {
    capHold = Math.min(maxSal, Math.round(player.salary * 1.3));
  } else {
    capHold = Math.max(cba.vetMinCapHit, Math.round(player.salary * 1.2));
  }

  const qoSalary=eligible?Math.min(maxSal,qualifyingOffer(player,isRookieScale,cba)):undefined;
  capHold=Math.max(cba.vetMinCapHit,Math.min(maxSal,Math.max(capHold,isRfa?qoSalary??0:0)));
  const askingSalary = computeFaMarketSalary(player.ovr, player.age + 1, cba,player.serviceYears);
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
  teamId: string;
  committedPayroll: number;
  apronPayroll: number;
  qualifyingTotal: number;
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

// 미체결 FA의 캡 홀드는 일반 캡에만 남는다. 살아 있는 QO는 에이프런에 별도로 잡힌다.
export function outstandingQo(team: Team, freeAgents: FreeAgent[], except?: string) {
  return freeAgents.reduce((sum, f) => sum + (
    f.id !== except && f.prevTeamId === team.id && f.isRfa && f.qoExtended && !f.renounced
      ? (f.qoSalary ?? 0) : 0
  ), 0);
}

// 캠프 전환은 FA 계약 처리기를 거치지 않는다. 호출자가 복제한 팀의 장부와 FA 화면을 함께 맞춘다.
// 1차선을 이미 넘은 과거 캠프 저장도 불러올 때 이 경로로 한 번 정리한다.
export function settleCampExceptions(
  teams: Team[],
  cba: CBAConfig,
  pool: FreeAgent[],
  market: FreeAgencyState | null
) {
  let updated = market;
  for (const t of teams) {
    if (t.finance?.usage?.nonTaxMleUsed) {
      convertMle(t, cba, apronPay(t) + (market ? outstandingQo(t, pool) : 0));
    }
    const usage = t.finance?.usage;
    if (updated && usage?.taxMleUsed && updated.teamExceptions[t.id]?.nonTaxMleUsed) {
      updated = { ...updated, teamExceptions: { ...updated.teamExceptions, [t.id]: { ...usage } } };
    }
  }
  return updated;
}

// 제7조 §2(e)(2)(iii). 납세 MLE를 쓴 시즌은 이후 급여를 낮춰도 A~F 거래가 열리지 않는다.
// 캠프 전환·구 저장에 한쪽 장부만 남은 경우도 포함한다.
function spentTaxpayerMle(team:Team, usage?:TeamExceptionUsage) {
  return !!(team.finance?.usage?.taxMleUsed || usage?.taxMleUsed);
}

export function computeTeamCapSheet(
  team: Team,
  freeAgents: FreeAgent[],
  cba: CBAConfig,
  usage: TeamExceptionUsage = team.finance?.usage??createEmptyExceptionUsage()
): TeamCapSheet {
  const stdPlayers = team.players.filter((p) => !p.isTwoWay);
  const twPlayers = team.players.filter((p) => p.isTwoWay);
  const committedPayroll = payroll(team);
  const qualifyingTotal = outstandingQo(team, freeAgents);
  const apronPayroll = apronPay(team, committedPayroll) + qualifyingTotal;

  const capHoldsTotal = freeAgents
    .filter((f) => f.prevTeamId === team.id && !f.renounced && (f.capHold ?? 0) > 0)
    .reduce((a, f) => a + (f.capHold ?? 0), 0);

  const capChargeTotal = committedPayroll + capHoldsTotal;
  const capSpace = Math.max(0, cba.salaryCap - capChargeTotal);
  const roomUnderTax = Math.max(0, cba.luxuryTax - committedPayroll);
  const roomUnderFirstApron = Math.max(0, cba.firstApron - apronPayroll);
  const roomUnderSecondApron = Math.max(0, cba.secondApron - apronPayroll);

  let apronStatus: TeamCapSheet['apronStatus'] = 'under_cap';
  if (apronPayroll >= cba.secondApron) apronStatus = 'second_apron';
  else if (apronPayroll >= cba.firstApron) apronStatus = 'first_apron';
  else if (committedPayroll >= cba.luxuryTax) apronStatus = 'luxury_tax';
  else if (capChargeTotal >= cba.salaryCap) apronStatus = 'over_cap';

  const nonTaxMleRemaining = Math.max(0, cba.nonTaxMle - usage.nonTaxMleUsed);
  const taxMleRemaining = Math.max(0, cba.taxMle - usage.taxMleUsed);
  const roomMleRemaining = Math.max(0, cba.roomMle - usage.roomMleUsed);

  const isOverFirst = apronPayroll >= cba.firstApron;
  const isOverSecond = apronPayroll >= cba.secondApron;

  const canUseNonTaxMle =
    !isOverFirst && !usage.usedCapSpace && !usage.roomMleUsed && !spentTaxpayerMle(team,usage) && nonTaxMleRemaining > 0;
  const canUseBae =
    !isOverFirst && !usage.usedCapSpace && !usage.roomMleUsed && !usage.baeUsed && !spentTaxpayerMle(team,usage);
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
    !usage.usedCapSpace && !usage.roomMleUsed &&
    taxMleRemaining > 0;
  const canAcquireSnt = !isOverFirst && !spentTaxpayerMle(team,usage);

  return {
    teamId: team.id,
    committedPayroll,
    apronPayroll,
    qualifyingTotal,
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
    case 'qualifying':
      return '퀄리파잉 오퍼 (QO)';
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
  const playerMax = limitedOfferSheet(fa, sheet.teamId)
    ? cba.nonTaxMle
    : getPlayerMaxSalary(fa.age, cba, fa.serviceYears);

  if (exc==='qualifying') {
    const allowed=!!(fa.qoSalary&&fa.qoExtended&&fa.isRfa&&!fa.renounced);
    return {allowed,maxSalary:fa.qoSalary??0,maxYears:1,raisePct:0,hardCapTrigger:null,reason:allowed?undefined:'유효한 퀄리파잉 오퍼가 없습니다.'};
  }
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
    return { allowed: true, maxSalary: Math.min(sheet.roomMleRemaining, playerMax), maxYears: 3, raisePct: 0.05, hardCapTrigger: null };
  }

  if (exc === 'tax_mle') {
    if (!sheet.canUseTaxMle) {
      return { allowed: false, maxSalary: 0, maxYears: 2, raisePct: 0.05, hardCapTrigger: '2nd', reason: '2nd Apron 초과 구단 또는 1st Apron 하드캡 구단은 Taxpayer MLE를 사용할 수 없습니다.' };
    }
    return { allowed: true, maxSalary: Math.min(sheet.taxMleRemaining, sheet.roomUnderSecondApron), maxYears: 2, raisePct: 0.05, hardCapTrigger: '2nd' };
  }

  if (exc === 'two_way') {
    if (isOutsideRfa(fa, sheet.teamId)) {
      return {allowed:false,maxSalary:0,maxYears:2,raisePct:0,hardCapTrigger:null,reason:'타 구단 RFA 오퍼시트는 투웨이 계약으로 제시할 수 없습니다.'};
    }
    if (sheet.twCount >= 3) {
      return { allowed: false, maxSalary: 0, maxYears: 2, raisePct: 0, hardCapTrigger: null, reason: '투웨이 슬롯(3/3)이 가득 찼습니다.' };
    }
    if ((fa.serviceRecord?.total??fa.serviceYears??fa.rookieMeta?.yearsPro??Math.max(0,fa.age-20))>=4) {
      return { allowed: false, maxSalary: 0, maxYears: 2, raisePct: 0, hardCapTrigger: null, reason: 'NBA 경력 4년 이상인 선수는 투웨이 계약 자격이 없습니다.' };
    }
    return { allowed: true, maxSalary: cba.twoWaySalary, maxYears: 2, raisePct: 0, hardCapTrigger: null };
  }

  // vet_min
  return { allowed: true, maxSalary: cba.vetMinCapHit, maxYears: 2, raisePct: 0.05, hardCapTrigger: null };
}

export function nonTaxApron(used: number, proposed: number, years: number, cba: CBAConfig) {
  return years <= 2 && used + proposed <= cba.taxMle ? '2nd' as const : '1st' as const;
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
  const sheet = computeTeamCapSheet(team, fa.prevTeamId===team.id?freeAgents.filter(f=>f.id!==fa.id):freeAgents, cba, usage);

  const isTwoWay = exceptionUsed === 'two_way';
  if (exceptionUsed === 'sign_and_trade') reasons.push('사인앤트레이드는 원소속팀이 참여하는 별도 거래로 제안하세요.');
  if(exceptionUsed==='qualifying'&&(fa.prevTeamId!==team.id||firstYearSalary!==fa.qoSalary||years!==1||params.option!=='none'||hasNtc))
    reasons.push('퀄리파잉 오퍼는 원소속팀의 지정 금액으로 1년 보장 계약만 가능합니다.');
  if(!Number.isInteger(years)||!Number.isInteger(firstYearSalary)||firstYearSalary<=0)reasons.push('계약 기간과 첫해 급여는 양의 정수여야 합니다.');
  if(params.option!=='none'&&years<2)reasons.push('옵션은 2년 이상 계약의 마지막 해에 적용합니다.');
  if(exceptionUsed==='cap_space'&&(usage.taxMleUsed||usage.nonTaxMleUsed||usage.baeUsed))reasons.push('이미 캡 초과 예외 조항을 사용해 캡 공간과 혼용할 수 없습니다.');
  if (team.players.length+(team.campCount??0)>=21) reasons.push('캠프 포함 정원 21명 초과');
  if (fa.declinedOptionLimit && fa.prevTeamId===team.id && firstYearSalary>fa.declinedOptionLimit) {
    reasons.push('거절한 신인 옵션 금액을 초과해 원소속팀과 재계약할 수 없습니다.');
  }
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
    if (firstYearSalary > ceil.maxSalary) {
      reasons.push(
        `${getExceptionLabel(exceptionUsed)} 한도 ${formatMoney(ceil.maxSalary)} · ${formatMoney(firstYearSalary - ceil.maxSalary)} 부족`
      );
    }
    if (!isTwoWay && firstYearSalary < cba.vetMinCapHit) {
      reasons.push(`최소 연봉(${formatMoney(cba.vetMinCapHit)}) 미만으로는 제안할 수 없습니다.`);
    }
  }

  // RFA Offer Sheet must be at least 2 years (excluding option) if from opposing team
  if (isOutsideRfa(fa,team.id) && years - Number(params.option!=='none') < 2 && !isTwoWay) {
    reasons.push('NBA CBA 규정상 타 구단 RFA 오퍼시트는 옵션 제외 최소 2년 이상 계약이어야 합니다.');
  }

  if(isTwoWay&&(firstYearSalary!==cba.twoWaySalary||params.option!=='none'||hasNtc))reasons.push('투웨이는 지정 연봉만 적용하며 옵션과 트레이드 거부권을 넣을 수 없습니다.');
  if(exceptionUsed==='early_bird'&&years-Number(params.option!=='none')<2)reasons.push('얼리 버드 계약은 옵션 제외 최소 2년이 필요합니다.');
  if (hasNtc && (!qualifiesForNtc(fa,team.id)||exceptionUsed!=='full_bird'||years!==5)) {
    reasons.push('트레이드 거부권은 NBA 8년·현 소속 4년을 채운 선수의 풀 버드 5년 재계약에만 가능합니다.');
  }

  const capHit = isTwoWay ? 0 : firstYearSalary;
  const projectedPayroll = sheet.apronPayroll + capHit;
  const trigger=exceptionUsed==='non_tax_mle'
    ? nonTaxApron(usage.nonTaxMleUsed, firstYearSalary, years, cba) : ceil.hardCapTrigger;
  const effectiveHardCap =
    team.hardCap === '1st' || trigger === '1st'
      ? '1st'
      : team.hardCap === '2nd' || trigger === '2nd'
        ? '2nd'
        : null;

  const openSlots=Math.max(0,14-sheet.stdCount-(isTwoWay?0:1));
  const hardLimit=effectiveHardCap==='1st'?cba.firstApron:effectiveHardCap==='2nd'?cba.secondApron:Infinity;
  if(!isTwoWay&&openSlots>0&&projectedPayroll<=hardLimit&&projectedPayroll+cba.vetMinCapHit*openSlots>hardLimit)
    reasons.push('하드캡까지 남는 금액이 정규 명단 14명 충원에 필요한 '+openSlots+'명 최저연봉보다 적습니다.');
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
    triggersHardCap: trigger,
  };
}

export function awaitingRevision(o: FaContractOffer): boolean {
  // 11단계 이전 저장에서는 사용자 제안을 고유 ID로 구분한다.
  return o.status === 'pending' && (o.awaitingRevision ?? o.id.startsWith('offer-usr-'));
}

function openBid(o: FaContractOffer) {
  return o.status === 'pending' && !awaitingRevision(o);
}

function committed(o: FaContractOffer) {
  return o.status === 'offer_sheet_rfa' || o.status === 'verbal_agreed';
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
  signAndTrade?: boolean;
}): FaInterestEvaluation {
  const { fa, team, years, firstYearSalary, annualRaisePct, option, hasNtc, competingOffers, cba } = params;
  const priorities = fa.priorities ?? buildFaPriorityProfile(fa.id, fa.ovr, fa.age, Boolean(fa.prevTeamId));
  const short=fa.shortMarket&&years===fa.shortMarket.years&&option==='none'&&firstYearSalary>=fa.shortMarket.ask;
  const asking = short?fa.shortMarket!.ask:Math.max(cba.vetMinCapHit, fa.askingSalary || computeFaMarketSalary(fa.ovr, fa.age, cba));
  const totalVal = computeContractTotalValue(firstYearSalary, years, annualRaisePct);
  const aav = totalVal / Math.max(1, years);

  // Competing offers from other teams
  const rivals = competingOffers
    .filter((o) => o.faId === fa.id && o.teamId !== team.id && openBid(o))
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

  // If beating top competing offer's total value decisively, boost
  if (topCompetingOffer && totalVal >= topCompetingOffer.totalValue * 1.06) {
    weighted += 6;
  } else if (topCompetingOffer && totalVal < topCompetingOffer.totalValue * 0.88) {
    weighted -= 10;
  }

  weighted+=relationDiscount(team,{id:fa.careerId??fa.rookieMeta?.careerId??fa.id,name:fa.name})*110;
  if(short && (!topCompetingOffer||totalVal>=topCompetingOffer.totalValue))weighted=Math.max(weighted+8,78);
  const interestScore = Math.max(5, Math.min(99, Math.round(weighted)));

  let verdict: FaInterestEvaluation['verdict'] = 'reject';
  let agentComment = '';
  let counterAsk: FaInterestEvaluation['counterAsk'];

  // 사인앤트레이드는 원구단과 먼저 계약한다. 외부 오퍼시트의 경력별 상한은 적용하지 않는다.
  const outside = !params.signAndTrade && isOutsideRfa(fa, team.id);
  const playerMax = outside && limitedOfferSheet(fa, team.id)
    ? cba.nonTaxMle : getPlayerMaxSalary(fa.age, cba, fa.serviceYears);
  const guaranteed = params.signAndTrade ? 3 : outside ? 2 : 1;
  const counterYears = Math.max(years, preferredYears, guaranteed + 1);
  const canImprove = firstYearSalary < playerMax || years < counterYears || option !== 'PO';
  if (interestScore >= 74) {
    verdict = 'accept_ready';
    agentComment =
      outside
        ? `선수 측은 오퍼시트에 서명할 의향이 있습니다. 원소속 구단(${fa.prevTeamId})에 매칭 권리가 있습니다.`
        : `${team.name}의 제안에 만족합니다. 서명 절차를 진행하고 싶습니다.`;
  } else if (interestScore >= 60 && canImprove) {
    verdict = 'counter';
    const bumpedSal = Math.min(
      playerMax,
      Math.round(Math.max(firstYearSalary * 1.12, benchmarkAav * 1.02))
    );
    counterAsk = {
      years: counterYears,
      firstYearSalary: bumpedSal,
      option: 'PO',
    };
    const competition = topCompetingOffer ? '다른 구단에서도 제안을 받았습니다. ' : '';
    const met = params.signAndTrade && aav >= asking ? '연평균 연봉은 희망액을 충족합니다. ' : '';
    agentComment = met + competition + `${counterAsk.years}년 계약을 원합니다. 첫해 ${formatMoney(bumpedSal)}에 마지막 해 선수 옵션을 포함하면 다시 검토하겠습니다.`;
  } else if (interestScore >= 46) {
    verdict = 'considering';
    const amount = aav < asking
      ? `제안하신 연평균 연봉 ${formatMoney(aav)}은 희망액 ${formatMoney(asking)}에 못 미칩니다.`
      : '연평균 연봉은 희망액을 충족합니다.';
    const concern = topCompetingOffer && totalVal < topCompetingOffer.totalValue
      ? '다른 구단이 더 큰 총액을 제시해 비교하고 있습니다.'
      : years < preferredYears
        ? `${preferredYears}년 이상 계약을 선호합니다.`
        : roleScore < 78
          ? '같은 포지션에 경쟁자가 있어 출전 기회가 걱정됩니다.'
          : contenderScore < 60
            ? '우승에 도전할 수 있는 팀인지도 중요합니다.'
            : '출전 기회와 팀 전력도 고려하고 있습니다.';
    agentComment = [amount, concern, option === 'PO' ? '' : '선수 옵션을 포함해 주실 수 있을까요?'].filter(Boolean).join(' ');
  } else {
    verdict = 'reject';
    agentComment = '현재 조건으로는 계약하기 어렵습니다.';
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
  if(exc==='qualifying')return `1yr QO (${offseasonYear}-${endYr})`;
  if (exc === 'two_way') return `${years}yr/TW (${offseasonYear}-${endYr})`;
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
  rejected?: string;
} {
  const { offer, cba, date, wasSignAndTrade, fromTeamId } = params;
  const wasRfaMatch = offer.matchedBidder ? true : params.wasRfaMatch;
  // 서명 구단 외의 선수 명단과 7년치 원장은 변경하지 않는다.
  const nextTeams = params.teams.map(t=>t.id===offer.teamId?{...t,players:[...t.players]}:t);
  const nextFaState:FreeAgencyState = {...params.freeAgency,offers:params.freeAgency.offers.map(o=>({...o})),teamExceptions:{...params.freeAgency.teamExceptions},completedSignings:[...params.freeAgency.completedSignings]};
  const fa = params.freeAgents.find((f) => f.id === offer.faId);
  const team = nextTeams.find((t) => t.id === offer.teamId);

  // 7월 6일 여러 건이 순차 발효되는 동안 슬롯·예외 잔액·하드캡은 바뀔 수 있다.
  const reason=fa&&team?wasSignAndTrade?
    spentTaxpayerMle(team,nextFaState.teamExceptions[team.id]) ? '납세 MLE 사용 후 사인앤트레이드 영입 불가' :
    (team.players.filter(p=>!p.isTwoWay).length>=15||apronPay(team,payroll(team))+outstandingQo(team,params.freeAgents,fa.id)+offer.firstYearSalary>cba.firstApron?'사인앤트레이드 정원 또는 하드캡 초과':''):
    validateFaContractOffer({team,fa,...offer,cba,freeAgents:params.freeAgents,usage:nextFaState.teamExceptions[team.id]??team.finance?.usage??createEmptyExceptionUsage()}).reasons[0]:'선수 또는 소속 구단이 변경되었습니다.';
  if (!fa || !team||reason) {
    nextFaState.offers=nextFaState.offers.filter(o=>o.id!==offer.id);
    return {
      rejected:reason||'조건 변경',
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

  const newPlayer: Player = {
    id: fa.rookieMeta?.careerId??fa.careerId??detailFor(fa).origin,
    serviceRecord:signedService(fa,team.id,nextFaState.offseasonYear),
    salarySchedule:salarySchedule(nextFaState.offseasonYear,offer.years,isTwoWay?cba.twoWaySalary:offer.firstYearSalary,isTwoWay?0:offer.annualRaisePct,offer.option),
    name: fa.name,
    pos: fa.pos,
    age: fa.age,
    salary: isTwoWay ? cba.twoWaySalary : offer.firstYearSalary,
    contract: contractLabel,
    draft: fa.draft,
    isTwoWay,
    isExpiring: offer.years === 1,
    contractEndYear:nextFaState.offseasonYear+offer.years,
    ...medicalRecord(fa),
    ovr: fa.ovr,
    ratings: fa.ratings,
    developmentProfile: detailFor(fa),
    injury: fa.injury ?? null,
    summerFocus:fa.summerFocus,
    rookieMeta: fa.rookieMeta,
    fatigue: 0,
    loadManagement: 'normal',
    contractHistory: [
      ...(fa.contractHistory ?? []),
      {
        season: seasonLabel,
        date,
        teamAbbr: team.abbr,
        type: histType,
        ...(!wasSignAndTrade && (wasRfaMatch || isOutsideRfa(fa, team.id)) && { offerSheet: true }),
        ...(wasRfaMatch && offer.matchedBidder && {matchedBidder:offer.matchedBidder}),
        ...qualifyingWindow(fa,team.id,offer.firstYearSalary,offer.years,offer.option,offer.exceptionUsed,
          signingOverCap(team,params.freeAgents,fa,offer.firstYearSalary,cba),cba),
        summary: histSummary + (wasRfaMatch && offer.matchedBidder
          ? ' · 1년간 ' + offer.matchedBidder + ' 이적 불가'
          : !wasSignAndTrade && isOutsideRfa(fa, team.id) ? ' · 오퍼시트 확정' : ''),
        annualSalary: isTwoWay ? cba.twoWaySalary : offer.firstYearSalary,
      },
    ],
  };

  team.players.push(newPlayer);
  team.payroll = payroll(team);
  team.teamOvr = computeTeamOvr(team.players);

  // Update team exceptions & NBA CBA Hard Cap triggers
  const usage = {...(nextFaState.teamExceptions[team.id] ?? team.finance?.usage??createEmptyExceptionUsage())};
  if (offer.exceptionUsed === 'non_tax_mle') {
    const limit = nonTaxApron(usage.nonTaxMleUsed,offer.firstYearSalary,offer.years,cba);
    usage.nonTaxMleUsed += offer.firstYearSalary;
    bindCap(team,limit,limit === '1st' ? '비납세 MLE 기간·금액 한도 적용' : '단기 비납세 MLE · 1차선 초과 시 납세 MLE로 전환');
  } else if (offer.exceptionUsed === 'bae') {
    usage.baeUsed = true;
    bindCap(team,'1st','격년 예외 사용');
    team.finance={...book(team),lastBae:nextFaState.offseasonYear};
  } else if (offer.exceptionUsed === 'tax_mle') {
    usage.taxMleUsed += offer.firstYearSalary;
    bindCap(team,'2nd','납세 MLE 사용');
  } else if (offer.exceptionUsed === 'room_mle') {
    usage.roomMleUsed += offer.firstYearSalary;
  } else if (offer.exceptionUsed === 'cap_space') {
    usage.usedCapSpace = true;
  } else if (offer.exceptionUsed === 'sign_and_trade') {
    usage.sntAcquired = true;
    bindCap(team,'1st','사인앤트레이드 영입');
  }
  team.finance={...book(team),usage};
  convertMle(team,cba,apronPay(team)+outstandingQo(team,params.freeAgents,fa.id));
  nextFaState.teamExceptions[team.id] = {...(team.finance.usage ?? usage)};

  // Remove FA from pool & resolve all offers for this FA
  const nextFreeAgents = params.freeAgents.filter((f) => f.id !== fa.id);
  nextFaState.offers = nextFaState.offers.filter((o) => o.faId !== fa.id);

  const signing: CompletedFaSigning = {
    playerId:newPlayer.id, faId:fa.id,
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

// 보류된 계약도 슬롯과 계약 수단을 점유한다. 저장·뉴스·의향 평가는 하지 않고
// 실제 발효 때와 같은 장부를 순서대로 적용해 전원이 합류하는 경우를 검산한다.
function projectAgreements(
  teams: Team[], freeAgents: FreeAgent[], freeAgency: FreeAgencyState, cba: CBAConfig
) {
  const prior = freeAgency.offers
    .filter(o => committed(o) && teams.some(t => t.id === o.teamId))
    .sort((a,b) => Number(a.status === 'offer_sheet_rfa') - Number(b.status === 'offer_sheet_rfa') ||
      (a.rfaMatchDeadline ?? '').localeCompare(b.rfaMatchDeadline ?? ''));
  const projected = { teams, freeAgents, freeAgency };
  let issue: string | undefined;
  for (const offer of prior) {
    const next = finalizeFaSigningOnState({
      ...projected, offer, cba,
      date: offer.status === 'verbal_agreed' ? freeAgency.moratoriumEndDate : offer.rfaMatchDeadline ?? freeAgency.currentDate,
    });
    if (next.rejected) {
      issue = `${offer.teamAbbr} 구두 합의·매칭 대기분 반영 후 ${next.rejected}`;
      break;
    }
    projected.teams = next.teams;
    projected.freeAgents = next.freeAgents;
    projected.freeAgency = next.freeAgency;
  }
  return { ...projected, issue, reserved: prior.length > 0 };
}

export function reservedIssue(
  teams: Team[], pool: FreeAgent[], market: FreeAgencyState | null, cba: CBAConfig
) {
  if (!market) return;
  return projectAgreements(teams, pool, market, cba).issue;
}

export function validateCommitments(
  params: Parameters<typeof validateFaContractOffer>[0],
  market: FreeAgencyState
): FaOfferValidationResult {
  const { team, fa, cba } = params;
  if (market.offers.some(o => o.faId === fa.id && committed(o))) {
    return { valid: false, reasons: ['이미 구두 합의 또는 오퍼시트 매칭이 진행 중입니다.'], triggersHardCap: null };
  }
  const current = validateFaContractOffer(params);
  if (!current.valid) return current;
  const projected = projectAgreements([team], params.freeAgents, market, cba);
  if (!projected.reserved) return current;
  if (projected.issue) return { valid: false, reasons: [projected.issue], triggersHardCap: null };
  const checked = validateFaContractOffer({
    ...params,
    team: projected.teams[0],
    freeAgents: projected.freeAgents,
    usage: projected.freeAgency.teamExceptions[team.id] ?? params.usage,
  });
  return { ...checked, reasons: checked.reasons.map(reason => '구두 합의·매칭 대기분 반영 후 ' + reason) };
}

// =========================================================================
// INTEGRATED SIGN-AND-TRADE (S&T) WITH BYC 50% RULE & 1ST APRON HARD CAP
// =========================================================================

export interface SignAndTradeValidation {
  originCeiling?: number;
  originMaxIn?: number;
  originHardCap?: '1st' | '2nd' | null;
  originTpe?: number;
  receivingMaxIn?: number;
  valid: boolean;
  reasons: string[];
  bycApplied: boolean;
  originOutgoingCredit: number;
  receivingIncomingSalary: number;
  receivingPostPayroll: number;
  receivingPostApron?: number;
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

  if (freeAgency.isMoratorium || freeAgency.currentDate < freeAgency.moratoriumEndDate) {
    reasons.push('모라토리엄 기간에는 조건만 조정할 수 있습니다. ' + freeAgency.moratoriumEndDate + '부터 실행할 수 있습니다.');
  }
  if (freeAgency.currentDate > freeAgency.closingDate || freeAgency.offseasonYear !== seasonStartYear) {
    reasons.push('해당 연도 FA 시장이 마감되었습니다.');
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
  if (freeAgency.offers.some(o => o.faId === fa.id && o.status === 'verbal_agreed')) {
    reasons.push('이미 구두 합의가 진행 중인 선수입니다.');
  }
  if (!['none', 'PO', 'TO'].includes(proposal.option) ||
      ![3, 4].includes(proposal.years) || (proposal.years === 3 && proposal.option !== 'none')) {
    reasons.push('사인앤트레이드는 옵션을 빼고 3년 이상, 옵션을 포함해 최대 4년입니다.');
  }

  const maxSal = getPlayerMaxSalary(fa.age, cba,fa.serviceYears);
  if (!Number.isSafeInteger(proposal.firstYearSalary) || proposal.firstYearSalary < cba.vetMinCapHit || proposal.firstYearSalary > maxSal) {
    reasons.push(`연봉은 ${formatMoney(cba.vetMinCapHit)} ~ ${formatMoney(maxSal)} 범위여야 합니다.`);
  }

  const sentPlayers = proposal.sendPlayerIds
    .map((id) => recTeam.players.find((p) => p.id === id && !p.isTwoWay))
    .filter((p): p is Player => Boolean(p));

  if (sentPlayers.length !== proposal.sendPlayerIds.length || new Set(proposal.sendPlayerIds).size !== sentPlayers.length) {
    reasons.push('우리 구단의 정규 계약 선수만 중복 없이 보상에 넣을 수 있습니다.');
  }
  const owned = getTradablePicks(recTeam, seasonStartYear);
  if (proposal.sendPicks.some(p => !owned.some(v => v.assetId === p.assetId && v.year === p.year && v.round === p.round)) ||
      new Set(proposal.sendPicks.map(p => p.assetId ?? p.year + p.round)).size !== proposal.sendPicks.length) {
    reasons.push('보상 지명권이 중복되거나 거래 가능한 지명권 목록에서 변경되었습니다.');
  }
  if (sentPlayers.length === 0 && proposal.sendPicks.length === 0) {
    reasons.push('원소속 구단에 보낼 보상 자산(선수 또는 드래프트 픽)을 최소 1개 이상 선택하세요.');
  }

  const sentSalary = sentPlayers.reduce((a, p) => a + p.salary, 0);
  const recIncoming = proposal.firstYearSalary;
  const recSheet = computeTeamCapSheet(recTeam, freeAgents, cba);
  const origSheet = computeTeamCapSheet(origTeam, freeAgents.filter(f => f.id !== fa.id), cba);
  const recPostPayroll = recSheet.committedPayroll - sentSalary + recIncoming;
  const sentExtras = apronExtras(sentPlayers, recTeam.finance?.year ?? freeAgency.offseasonYear);
  const recPostApron = recSheet.apronPayroll - sentSalary - sentExtras + recIncoming;
  const origPostApron = origSheet.apronPayroll + sentSalary + sentExtras;
  if (spentTaxpayerMle(recTeam, freeAgency.teamExceptions[recTeam.id])) {
    reasons.push(recTeam.abbr + ' · 이번 시즌 납세 MLE를 사용해 사인앤트레이드로 영입할 수 없습니다.');
  }
  if (recPostApron > cba.firstApron) {
    reasons.push(
      `${recTeam.abbr} · 사인앤트레이드 영입 뒤 1차 에이프런 ${formatMillions(cba.firstApron)} 초과 (예상 ${formatMillions(recPostApron)})`
    );
  }

  const credit = sentPlayers.reduce((total, p) => total + outgoingValue(p, freeAgency.currentDate), 0);
  const roomAfterTrade = cba.salaryCap - recSheet.capChargeTotal + sentSalary;
  const allowedRecIn = Math.max(roomAfterTrade, maxBand(credit, cba));
  if (recIncoming > allowedRecIn) {
    reasons.push(`${recTeam.abbr} · 영입 ${formatMillions(recIncoming)} > 연봉 매칭 한도 ${formatMillions(allowedRecIn)}`);
  }

  const matchedReturn = sentPlayers.reduce((sum,p) => sum + (minException(p,cba) ? 0 : incomingValue(p,seasonStartYear,cba)), 0);
  const origin = originTerms(teams, fa, cba, seasonStartYear, origSheet.capChargeTotal, recIncoming, matchedReturn, origPostApron);
  if (origin.originHardCap === '1st' && spentTaxpayerMle(origTeam, freeAgency.teamExceptions[origTeam.id])) {
    reasons.push(origTeam.abbr + ' · 납세 MLE를 사용해 원소속팀은 확장 매칭으로 선수 연봉을 더 받을 수 없습니다.');
  }
  if (recIncoming > origin.originCeiling) {
    reasons.push(origTeam.abbr + ' · 원소속팀의 버드권·캡 공간·거절한 옵션을 반영한 첫해 한도는 ' + formatMillions(origin.originCeiling) + '입니다.');
  }
  if (matchedReturn > origin.originMaxIn) {
    reasons.push(`${origTeam.abbr} · 보상 선수 ${formatMillions(matchedReturn)} > 연봉 매칭 한도 ${formatMillions(origin.originMaxIn)}`);
  }

  // Roster limits (10..15)
  const recStdAfter = recTeam.players.filter((p) => !p.isTwoWay).length - sentPlayers.length + 1;
  const origStdAfter = origTeam.players.filter((p) => !p.isTwoWay).length + sentPlayers.length;
  if(recPostApron+Math.max(0,14-recStdAfter)*cba.vetMinCapHit>cba.firstApron)reasons.push(recTeam.id+' · 영입 후 14명까지 충원할 최저연봉 여유가 없습니다.');
  if (recTeam.players.length + (recTeam.campCount ?? 0) - sentPlayers.length + 1 > 21 ||
      origTeam.players.length + (origTeam.campCount ?? 0) + sentPlayers.length > 21) {
    reasons.push('캠프를 포함한 명단은 구단별 21명까지입니다.');
  }
  const caps = [origTeam.hardCap, origin.originHardCap];
  const originLimit = caps.includes('1st') ? cba.firstApron : caps.includes('2nd') ? cba.secondApron : Infinity;
  if(origPostApron+Math.max(0,14-origStdAfter)*cba.vetMinCapHit>originLimit)reasons.push(origTeam.id+' · 영입 후 14명까지 충원할 최저연봉 여유가 없습니다.');
  if (recStdAfter > 15) reasons.push(`${recTeam.abbr}: 표준 로스터 15명 초과 (${recStdAfter}명)`);
  if (recStdAfter < 10) reasons.push(`${recTeam.abbr}: 최소 로스터 10명 미달 (${recStdAfter}명)`);
  if (origStdAfter > 15) reasons.push(`${origTeam.abbr}: 송출 선수 수령 시 표준 로스터 15명 초과 (${origStdAfter}명)`);

  for (const pl of sentPlayers) {
    const issue = tradeRestriction(pl,freeAgency.currentDate) ?? consentRefusal(pl,origTeam,seasonStartYear,freeAgency.currentDate);
    if (issue) reasons.push(issue);
  }

  // Stepien Rule on outgoing 1R picks
  const out1R = proposal.sendPicks.filter((pk) => pk.round === '1R');
  if(recTeam.picks.ledger&&proposal.sendPicks.length){
    reasons.push(...validateLedger(new Map(teams.map(t=>[t.id,t])),{teamIds:[recTeam.id,origTeam.id],playerTransfers:[],pickTransfers:proposal.sendPicks.map(pk=>({...pk,fromTeamId:recTeam.id,toTeamId:origTeam.id}))},seasonStartYear,cba));
  }
  if (out1R.length > 0 && !recTeam.picks.ledger) {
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

  const terms: SignAndTradeValidation = {
    valid: reasons.length === 0,
    reasons,
    ...origin,
    originCeiling: Math.min(maxSal, origin.originCeiling),
    receivingMaxIn: allowedRecIn,
    receivingIncomingSalary: recIncoming,
    receivingPostPayroll: recPostPayroll,
    receivingPostApron: recPostApron,
  };
  // 보상 선수와 1차 하드캡을 먼저 반영한 뒤, 두 구단 모두 기존 오퍼시트를 지킬 수 있어야 한다.
  const involved = (id: string) => id === recTeam.id || id === origTeam.id;
  if (terms.valid && freeAgency.offers.some(o => committed(o) && involved(o.teamId))) {
    const { finalized } = stageSignAndTrade({ ...params, season: String(seasonStartYear) }, terms);
    const issue = finalized.rejected ?? reservedIssue(finalized.teams.filter(t => involved(t.id)),
      finalized.freeAgents, finalized.freeAgency, cba);
    if (issue) return { ...terms, valid: false, reasons: [issue] };
  }
  return terms;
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
  counterAsk?: FaInterestEvaluation['counterAsk'];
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
    signAndTrade: true,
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
    : `GM ${origTeam.gm.name} (${origTeam.abbr}): "사인앤트레이드를 도와주려면 드래프트 픽이나 쓸 만한 로테이션 자원을 조금 더 보태주세요."`;

  return {
    playerAccepted: playerEval.interestScore >= 68,
    originAccepted,
    playerInterest: playerEval.interestScore,
    counterAsk: playerEval.interestScore < 68 ? playerEval.counterAsk : undefined,
    originComment,
    playerComment: playerEval.agentComment,
  };
}

function stageSignAndTrade(params: Parameters<typeof applySignAndTrade>[0], terms: SignAndTradeValidation) {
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
  for (const p of outPlayers) recordPlayerMove(recTeam,origTeam,p,params.freeAgency.currentDate,season);
  origTeam.players.push(...outPlayers);

  transferFuturePicks(movedTeams,proposal.sendPicks.map(pk=>({...pk,fromTeamId:recTeam.id,toTeamId:origTeam.id})));

  if (terms.originTpe) issueTpe(origTeam, params.freeAgency.currentDate, terms.originTpe, fa.name, true);
  if (terms.originHardCap) {
    bindCap(origTeam, terms.originHardCap, terms.originHardCap === '1st' ? '사인앤트레이드 연봉 추가 수령' : '사인앤트레이드 송출액 매칭');
  }
  origTeam.payroll = payroll(origTeam);
  recTeam.payroll = payroll(recTeam);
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

  return { finalized, fa, recTeamOrig, origTeamOrig, totalValue, outPlayers };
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
  const terms = validateSignAndTrade({ ...params, seasonStartYear: params.freeAgency.offseasonYear });
  if (!terms.valid) throw new Error(terms.reasons[0]);
  const { finalized, fa, recTeamOrig, origTeamOrig, totalValue, outPlayers } = stageSignAndTrade(params, terms);
  if(finalized.rejected)throw new Error(finalized.rejected);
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
        receivedPlayerIds:finalized.signing.playerId?[finalized.signing.playerId]:[],
        receivedPlayers: [`${fa.name} (${fa.pos}, OVR ${fa.ovr} · S&T)`],
        receivedPicks: [],
      },
      {
        teamId: origTeamOrig.id,
        receivedPlayerIds:outPlayers.map(p=>p.id),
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

// 오퍼시트는 상대가 제시한 연봉·인상률·기간을 그대로 유지한다. 원구단 권리 및 한도는 새로 검사한다.
export function matchingOffer(team:Team,fa:FreeAgent,offer:FaContractOffer,market:FreeAgent[],cba:CBAConfig,state:FreeAgencyState){
  if(!fa.isRfa||fa.renounced||team.id!==fa.prevTeamId||team.id===offer.teamId||fa.id!==offer.faId)return;
  const others = {...state, offers: state.offers.filter(o => o.id !== offer.id)};
  const usage=state.teamExceptions[team.id]??team.finance?.usage??createEmptyExceptionUsage();
  // 제11조 5(c). 매칭은 원소속팀의 버드 계열 권리, 캡 공간 또는 최저연봉 예외로만 가능하다.
  const options:FaExceptionType[]=['full_bird','early_bird','non_bird','cap_space','vet_min'];
  for(const exceptionUsed of options){
    const candidate:FaContractOffer={...offer,teamId:team.id,teamAbbr:team.abbr,exceptionUsed,matchedBidder:offer.teamId};
    const valid=validateCommitments({team,fa,freeAgents:market,cba,usage,...candidate},others);
    if(valid.valid)return candidate;
  }
}

function pickBestExceptionForAiTeam(
  aiTeam: Team,
  fa: FreeAgent,
  freeAgents: FreeAgent[],
  cba: CBAConfig,
  usage: TeamExceptionUsage
): { exception: FaExceptionType; maxSal: number; maxYrs: number; raisePct: number } | null {
  const sheet = computeTeamCapSheet(aiTeam, fa.prevTeamId===aiTeam.id?freeAgents.filter(f=>f.id!==fa.id):freeAgents, cba, usage);
  if (sheet.stdCount >= 15 || aiTeam.players.length+(aiTeam.campCount??0)>=21) return null;

  const order: FaExceptionType[] =
    fa.prevTeamId === aiTeam.id && !fa.renounced
      ? ['full_bird', 'early_bird', 'non_bird', 'cap_space', 'non_tax_mle', 'tax_mle', 'room_mle', 'bae', 'vet_min']
      : ['cap_space', 'non_tax_mle', 'room_mle', 'tax_mle', 'bae', 'vet_min'];

  for (const exc of order) {
    if (exc==='cap_space'&&(usage.nonTaxMleUsed||usage.taxMleUsed||usage.baeUsed)) continue;
    const c = getExceptionCeilingForFa(exc, fa, sheet, cba);
    if (c.allowed && c.maxSalary >= cba.vetMinCapHit) {
      // Respect existing/triggered hard cap
      const effHc = aiTeam.hardCap === '1st' || c.hardCapTrigger === '1st' ? '1st' : aiTeam.hardCap === '2nd' || c.hardCapTrigger === '2nd' ? '2nd' : null;
      const capRoomLimit =
        effHc === '1st' ? sheet.roomUnderFirstApron : effHc === '2nd' ? sheet.roomUnderSecondApron : c.maxSalary;
      const reserve=effHc?Math.max(0,13-sheet.stdCount)*cba.vetMinCapHit:0;
      const effMax = Math.min(c.maxSalary, bidBudget(aiTeam,fa,cba),capRoomLimit-reserve, fa.prevTeamId===aiTeam.id?fa.declinedOptionLimit??Infinity:Infinity);
      if (effMax >= cba.vetMinCapHit) {
        // 논버드 한도가 낮으면 더 큰 캡 공간 또는 MLE가 있는지 확인한다.
        if(effMax<fa.askingSalary*.86&&(exc==='non_bird'||exc==='early_bird'||exc==='cap_space') &&
          ((!usage.nonTaxMleUsed&&!usage.taxMleUsed&&!usage.baeUsed&&sheet.capSpace>effMax)||
           (sheet.canUseNonTaxMle&&sheet.nonTaxMleRemaining>effMax)||(sheet.canUseRoomMle&&sheet.roomMleRemaining>effMax)))continue;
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
  let teams = params.teams;
  let freeAgents = params.freeAgents;
  let faState = structuredClone(params.freeAgency);
  const inboxMessages: InboxMessage[] = [];
  const logs: ActivityLog[] = [];

  const curDate = faState.currentDate;


  // 1. Settle mature AI offers (submitted >= 2 days ago and not beaten by user)
  const offersSnapshot = [...faState.offers];
  for (const off of offersSnapshot) {
    if (off.teamId === params.userTeamId) continue;
    if (!openBid(off)) continue;
    if (faState.offers.some((o) => o.faId === off.faId && committed(o))) continue;
    const fa = freeAgents.find((f) => f.id === off.faId);
    if (!fa) continue;

    // Skip if another offer on this FA has higher total value
    const bestForFa = faState.offers
      .filter((o) => o.faId === fa.id && openBid(o))
      .sort((a, b) => b.totalValue - a.totalValue)[0];
    if (bestForFa && bestForFa.id !== off.id) continue;

    const twoDaysAfter = addDaysIso(off.submittedDate, 2);
    if (curDate < twoDaysAfter) continue;

    const buyer=teams.find(t=>t.id===off.teamId);
    if (!buyer || bidBudget(buyer,fa,params.cba) < off.firstYearSalary ||
        !validateCommitments({
          team: buyer, fa, freeAgents, cba: params.cba,
          usage: faState.teamExceptions[buyer.id] ?? buyer.finance?.usage ?? createEmptyExceptionUsage(),
          ...off,
        }, faState).valid) {
      const ref=faState.offers.find(o=>o.id===off.id);
      if(ref)ref.status='declined';
      continue;
    }
    // Opposing AI team submitting an Offer Sheet to a USER-owned RFA!
    if (fa.isRfa && fa.prevTeamId === params.userTeamId && !fa.renounced) {
      const targetRef = faState.offers.find((o) => o.id === off.id);
      if (targetRef) {
        targetRef.status = 'offer_sheet_rfa';
        Object.assign(targetRef, rfaClock(faState));
        inboxMessages.push({
          id: `msg-rfa-sheet-${off.id}`,
          date: curDate,
          category: 'scouting',
          senderName: `${off.teamAbbr} 구단 오퍼시트 통보`,
          senderRole: 'RFA Offer Sheet Alert',
          subject: `[긴급 · RFA 매칭] ${fa.name}, ${off.teamAbbr} 오퍼시트(${off.years}년 ${formatMillions(off.totalValue)}) 서명!`,
          body:
            `우리 구단 제한적 자유계약선수(RFA) ${fa.name} (${fa.pos})가 ${off.teamAbbr}의 ${off.years}년 총액 ${formatMillions(off.totalValue)} (첫해 ${formatMillions(off.firstYearSalary)}) 오퍼시트에 서명했습니다!\n\n` +
            `• ${targetRef.rfaMatchDeadline} 미국 동부시간 23시 59분까지 매칭 가능\n` +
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
      const match = originTeam && bidBudget(originTeam,fa,params.cba)>=off.firstYearSalary && (fa.ovr>=78||off.firstYearSalary<=fa.askingSalary*1.12)
        ?matchingOffer(originTeam,fa,off,freeAgents,params.cba,faState):undefined;
      const shouldMatch=!!match;
      const signingOffer=match??off;
      if (faState.isMoratorium) {
        const ref = faState.offers.find((o) => o.id === off.id);
        if (ref) {
          ref.teamId = signingOffer.teamId;
          ref.teamAbbr = signingOffer.teamAbbr;
          ref.exceptionUsed=signingOffer.exceptionUsed;
          if(match)ref.matchedBidder=match.matchedBidder;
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
      if(fin.rejected){
        logs.push({id:'cancel-'+fin.signing.id,type:'system',date:fin.signing.date,message:'[계약 보류] '+fin.signing.teamAbbr+' · '+fin.signing.faName+' · '+fin.rejected});
        continue;
      }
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
      if(fin.rejected){
        logs.push({id:'cancel-'+fin.signing.id,type:'system',date:fin.signing.date,message:'[계약 보류] '+fin.signing.teamAbbr+' · '+fin.signing.faName+' · '+fin.rejected});
        continue;
      }
      logs.push({
        id: `log-ai-sign-${fin.signing.id}`,
        date: curDate,
        type: 'signing',
        message: `[FA 계약] ${fin.signing.teamAbbr}, ${fa.name} (${off.years}년 ${formatMillions(off.totalValue)}) 영입`,
      });
    }
  }

  // 미합의 회신은 5일 동안 다시 제안할 수 있다. 선수가 다른 팀과 합의하면 즉시 닫는다.
  const settled = new Set(faState.offers.filter(committed).map((o) => o.faId));
  faState.offers = faState.offers.filter((o) =>
    !awaitingRevision(o) || (!settled.has(o.faId) && addDaysIso(o.submittedDate, 5) >= curDate)
  );

  // 2. Generate fresh AI competing offers on top unsigned FAs
  const aiTeams = teams.filter((t) => t.id !== params.userTeamId);
  if(curDate.endsWith('-07-01')||curDate.endsWith('-07-06')){
    const locked=new Set(faState.offers.filter(o=>committed(o)||openBid(o)).map(o=>o.faId));
    const open=aiTeams.filter(t=>{
      const u=faState.teamExceptions[t.id];return !u?.baeUsed&&!u?.nonTaxMleUsed&&!u?.taxMleUsed;
    });
    freeAgents=makeBidRoom(open,freeAgents,params.cba,locked);
  }
  if(curDate.endsWith('-07-10')){
    const activeOffers=new Set(faState.offers.filter(o=>committed(o)||openBid(o)).map(o=>o.faId));
    // 7월 초 협상이 끝난 구단은 보유 권리의 기회비용과 시장에 남은 핵심 선수를 비교한다.
    freeAgents=freeAgents.map(f=>{
      if(!f.prevTeamId||f.prevTeamId===params.userTeamId||f.renounced||f.isRfa||activeOffers.has(f.id))return f;
      const owner=aiTeams.find(t=>t.id===f.prevTeamId);
      if(!owner||f.ovr>=85||f.ovr>=78&&f.askingSalary<=bidBudget(owner,f,params.cba))return f;
      return {...f,renounced:true,birdRights:'none' as const,capHold:0};
    });
  }
  // 장기 계약이 무산된 상위 FA는 가능한 한도를 조사하고 다음 시장 재도전을 검토한다.
  // 구단 선택 전 공시하므로 사용자와 AI 모두 같은 기간·연봉으로 경쟁한다.
  const dayInJuly=Number(curDate.slice(-2));
  if([8,13,17,23,27].includes(dayInJuly)){
    freeAgents=freeAgents.map(f=>{
      if(f.ovr<85||faState.offers.some(o=>o.faId===f.id&&(committed(o)||openBid(o))))return f;
      const years=f.isRfa?2:1;
      const limits=teams.map(t=>{
        const sheet=pickBestExceptionForAiTeam(t,f,freeAgents,params.cba,faState.teamExceptions[t.id]??createEmptyExceptionUsage());
        if(!sheet||sheet.maxYrs<years||sheet.exception==='early_bird'&&years===1)return 0;
        return sheet.maxSal;
      });
      const max=Math.min(f.askingSalary,Math.max(...limits));
      const min=Math.max(f.askingSalary*(dayInJuly<=8?.52:dayInJuly<=13?.33:.24),params.cba.nonTaxMle*.95);
      if(max<min)return f;
      const ask=Math.round(Math.max(min,max*.95));
      return {...f,shortMarket:{ask,years}};
    });
  }
  const availableTop = [...freeAgents]
    .filter((f) => !faState.offers.some((o) => o.faId === f.id && (o.status === 'verbal_agreed' || o.status === 'offer_sheet_rfa')))
    .sort((a, b) => (b.ovr>=82?100+b.ovr:b.ovr+(b.summerInterest?.length??0)*4) - (a.ovr>=82?100+a.ovr:a.ovr+(a.summerInterest?.length??0)*4))
    .slice(0, curDate.slice(-2)>'12'?52:32);

  let created = 0;
  const daySeed = hashStr(curDate);
  const headliners=availableTop.filter(f=>f.ovr>=82).length;
  const rooms=new Map(aiTeams.map(t=>[t.id,params.cba.salaryCap-payroll(t)]));

  for (let i = 0; i < availableTop.length && created < params.maxNewOffers; i++) {
    const fa=i<headliners?availableTop[i]:availableTop[headliners+(i-headliners+daySeed)%(availableTop.length-headliners)];
    if (!fa) continue;

    // Prefer own team first for stars/RFAs, or cap-space/MLE rivals
    const candidates = [...aiTeams].sort((a, b) => {
      const aOwn = fa.prevTeamId === a.id && !fa.renounced ? 1 : 0;
      const bOwn = fa.prevTeamId === b.id && !fa.renounced ? 1 : 0;
      if (aOwn !== bOwn) return bOwn - aOwn;
      if(fa.ovr>=82&&Math.max(rooms.get(a.id)!,rooms.get(b.id)!)>0)return rooms.get(b.id)!-rooms.get(a.id)!;
      if(fa.summerInterest?.includes(a.id)!==fa.summerInterest?.includes(b.id))return fa.summerInterest?.includes(a.id)?-1:1;
      return (hashStr(a.id + fa.id + curDate) % 100) - (hashStr(b.id + fa.id + curDate) % 100);
    });

    for (const aiTeam of candidates.slice(0,fa.shortMarket?30:fa.ovr>=82?16:7)) {
      if (faState.offers.some((o) => o.faId === fa.id && o.teamId === aiTeam.id && (!fa.shortMarket||o.status!=='declined'||o.submittedDate===curDate))) continue;
      const usage = faState.teamExceptions[aiTeam.id] ?? createEmptyExceptionUsage();
      const picked = pickBestExceptionForAiTeam(aiTeam, fa, freeAgents, params.cba, usage);
      if (!picked) continue;

      const day=Number(curDate.slice(-2));
      const wait=Math.max(0,day-10);
      const gap=Math.max(0,params.cba.salaryFloor-aiTeam.payroll)/params.cba.salaryCap;
      const roster=aiTeam.players.filter(p=>!p.isTwoWay).length;
      if(roster>=targetSize(aiTeam,params.cba,faState.offseasonYear)&&aiTeam.payroll>=params.cba.salaryFloor&&fa.ovr<80)continue;
      if(day<=12&&fa.ovr<80&&roster>=15-Math.min(3,Math.ceil(gap/.16)))continue;
      // 보유권을 지닌 상위 선수나 큰 캡 공간을 활용할 때 마지막 자리를 지킨다.
      if(day<=15&&roster>=14&&fa.ovr<82&&availableTop.some(v=>v.prevTeamId===aiTeam.id&&!v.renounced&&v.ovr>=82))continue;
      const ask = fa.shortMarket?.ask??(fa.askingSalary || computeFaMarketSalary(fa.ovr, fa.age, params.cba))*(1-wait*(fa.ovr>=85?.006:.01));
      const promised=faState.offers.filter(o=>o.teamId===aiTeam.id&&o.faId!==fa.id&&committed(o));
      if(promised.length)picked.maxSal-=promised.reduce((n,o)=>n+Math.max(0,o.firstYearSalary-params.cba.vetMinCapHit),0);
      if (picked.maxSal < ask * (fa.shortMarket?1:.72)) continue;

      const premium=fa.ovr>=79?Math.min(.18,gap*.65):0;
      const offerSal = Math.min(picked.maxSal, Math.max(params.cba.vetMinCapHit, Math.round(ask * ((fa.shortMarket?1:.94) + premium + ((hashStr(aiTeam.id + fa.id) % 14) / 100)))));
      const yrs=fa.shortMarket?.years??Math.min(picked.maxYrs,fa.isRfa?4:fa.age>=34?2:fa.ovr>=80?4:fa.ovr>=75?3:2);
      if (fa.isRfa && fa.prevTeamId !== aiTeam.id && yrs < 2) continue;
      if(yrs>picked.maxYrs||picked.exception==='early_bird'&&yrs<2)continue;

      const totalVal = computeContractTotalValue(offerSal, yrs, picked.raisePct);
      const existingBest = faState.offers
        .filter((o) => o.faId === fa.id && openBid(o))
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
    teamExceptions[t.id] = {...createEmptyExceptionUsage(),baeUsed:t.finance?.lastBae===offseasonYear-1};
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
      `• 7월 6일: 모라토리엄 공식 해제 → 구두 합의 일괄 계약 발효 · 모라토리엄 중 받은 RFA 오퍼시트는 7월 7일 밤까지 매칭 가능`,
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
 * - 모라토리엄 해제 시 구두 합의를 발효한다. 매칭 기한은 실제 오퍼시트 접수 시점에 정한다.
 * - 원소속팀이 결정할 수 있는 마지막 날이 지난 뒤 미응답 건을 처리한다.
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
  let teams = params.teams;
  let freeAgents = params.freeAgents;
  let faState = structuredClone(params.freeAgency);
  const inboxMessages: InboxMessage[] = [];
  const logs: ActivityLog[] = [];

  if (!canAdvanceMarket(faState)) {
    return { teams, freeAgents, freeAgency: faState, inboxMessages, logs, moratoriumJustLifted: false };
  }

  const nextDate = addDaysIso(faState.currentDate, 1);
  const wasMoratorium = faState.isMoratorium;
  faState.currentDate = nextDate;
  faState.isMoratorium = nextDate < faState.moratoriumEndDate;
  const moratoriumJustLifted = wasMoratorium && !faState.isMoratorium;

  // 모라토리엄 중의 합의를 발효한다. 기존 저장에서 통보한 마감일은 보존한다.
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
      if(fin.rejected){
        logs.push({id:'cancel-'+fin.signing.id,type:'system',date:fin.signing.date,message:'[계약 보류] '+fin.signing.teamAbbr+' · '+fin.signing.faName+' · '+fin.rejected});
        continue;
      }
      liftedCount += 1;
      logs.push({
        id: `log-lift-${fin.signing.id}`,
        date: nextDate,
        type: 'signing',
        message: `[공식 계약 발효] ${fin.signing.teamAbbr}, ${fin.signing.faName} (${fin.signing.years}년 ${formatMillions(fin.signing.totalValue)})`,
      });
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
        `• UFA 합의는 즉시 로스터에 반영됩니다. RFA 오퍼시트는 미국 동부시간 정오 전 접수 시 다음 날, 이후 접수 시 이틀 뒤 밤에 마감합니다.`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'fa',
      quickLinkLabel: 'FA 시장 확인',
    });
  }

  // AI는 마감일에 결정한다. 사용자에게는 마감일의 마지막 행동까지 보장한다.
  if (!faState.isMoratorium) {
    const dueRfas = faState.offers.filter(o => o.status === 'offer_sheet_rfa');
    for (const rfaOff of dueRfas) {
      const fa = freeAgents.find((f) => f.id === rfaOff.faId);
      if (!fa) {
        faState.offers = faState.offers.filter(o => o.id !== rfaOff.id);
        continue;
      }
      // 기한 정보가 없는 구버전은 제안일로 계산한다. 이미 통보한 날짜는 덮어쓰지 않는다.
      rfaOff.rfaMatchDeadline ??= rfaClock({...faState,currentDate:rfaOff.submittedDate}).rfaMatchDeadline;
      if (nextDate < rfaOff.rfaMatchDeadline ||
          (nextDate === rfaOff.rfaMatchDeadline && fa.prevTeamId === params.userTeamId)) continue;

      if (fa.prevTeamId === params.userTeamId) {
        // 사용자가 기한까지 매칭하지 않아 제안 구단이 영입한다.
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
      if(fin.rejected){
        logs.push({id:'cancel-'+fin.signing.id,type:'system',date:fin.signing.date,message:'[계약 보류] '+fin.signing.teamAbbr+' · '+fin.signing.faName+' · '+fin.rejected});
        continue;
      }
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
          subject: `[RFA 이적 확정] ${fa.name} 매칭 기한 만료 → ${rfaOff.teamAbbr} 합류`,
          body: `${fa.name} 선수의 매칭 시한이 종료되어 ${rfaOff.teamAbbr}로의 이적이 공식 확정되었습니다.`,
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
        const match = originTeam && origCanAfford && bidBudget(originTeam,fa,params.cba)>=rfaOff.firstYearSalary &&
            ((fa.ovr >= 80 && overpayRatio <= 1.24) || (fa.ovr >= 76 && overpayRatio <= 1.08))
            ? matchingOffer(originTeam,fa,rfaOff,freeAgents,params.cba,faState) : undefined;
        const aiMatches=!!match;
        const finalOffer=match??rfaOff;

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
      if(fin.rejected){
        logs.push({id:'cancel-'+fin.signing.id,type:'system',date:fin.signing.date,message:'[계약 보류] '+fin.signing.teamAbbr+' · '+fin.signing.faName+' · '+fin.rejected});
        continue;
      }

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
            ? `${originTeam?.name}가 기한 내에 ${fa.name} 선수의 ${rfaOff.years}년 ${formatMillions(rfaOff.totalValue)} 오퍼시트를 공식 매칭하여 잔류시켰습니다.`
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
  if (nextDate > faState.closingDate) {
    return {teams, freeAgents, freeAgency: faState, inboxMessages, logs, moratoriumJustLifted};
  }
  const wave = runAiBiddingWave({
    teams,
    freeAgents,
    freeAgency: faState,
    userTeamId: params.userTeamId,
    cba: params.cba,
    maxNewOffers: nextDate <= `${faState.offseasonYear}-07-10` ? 10 : 5,
  });

  // 7월 말 미합의 RFA는 1년 보장 후 UFA가 되는 경로를 선택할 수 있다.
  if(nextDate===faState.closingDate){
    for(const f of [...wave.freeAgents].sort((a,b)=>b.ovr-a.ovr)){
      const amount=f.qoSalary;
      if(!amount||!f.isRfa||!f.qoExtended||!f.prevTeamId||f.renounced||wave.freeAgency.offers.some(o=>o.faId===f.id&&(o.status==='offer_sheet_rfa'||o.status==='verbal_agreed')))continue;
      const t=wave.teams.find(v=>v.id===f.prevTeamId);
      if(!t||amount<f.askingSalary*.42)continue;
      const offer:FaContractOffer={id:'qo-'+nextDate+'-'+f.id,faId:f.id,teamId:t.id,teamAbbr:t.abbr,years:1,firstYearSalary:amount,annualRaisePct:0,totalValue:amount,option:'none',hasNtc:false,exceptionUsed:'qualifying',submittedDate:nextDate,status:'signed',interestScore:100};
      const fin=finalizeFaSigningOnState({...wave,offer,cba:params.cba,date:nextDate});
      if(fin.rejected)continue;
      wave.teams=fin.teams;wave.freeAgents=fin.freeAgents;wave.freeAgency=fin.freeAgency;
      logs.push({id:offer.id,date:nextDate,type:'signing',message:'[QO 수락] '+t.abbr+' · '+f.name+' 1년 보장 '+formatMillions(amount)+' · 다음 해 UFA'});
    }
  }
  return {
    teams: wave.teams,
    freeAgents: wave.freeAgents,
    freeAgency: wave.freeAgency,
    inboxMessages: [...inboxMessages, ...wave.inboxMessages],
    logs: [...logs, ...wave.logs],
    moratoriumJustLifted,
  };
}
