import type {
  BirdRightsType,
  CBAConfig,
  FreeAgent,
  FreeAgencyState,
  OffseasonState,
  Player,
  PreFaDecisionAction,
  PreFaDecisionMap,
  Team,
} from '../../types/game';
import { estimateFairAnnualSalary, parsePlayerContractSchedule } from './contractEngine';
import { getTeamStretchedDeadCapForYear } from './cbaRulesEngine';
import { buildExpiringFreeAgentMeta } from './freeAgencyEngine';

export interface OffseasonCalendarStage {
  id: 'draft' | 'option_qo' | 'moratorium' | 'signing_rfa' | 'summer_camp';
  dateLabel: string;
  title: string;
  subtitle: string;
  status: 'done' | 'active' | 'upcoming';
}

export interface OptionDecisionItem {
  playerId: string;
  name: string;
  pos: string;
  age: number;
  ovr: number;
  currentSalary: number;
  optionSalary: number;
  fairMarket: number;
  optionType: 'TO' | 'PO';
  /** Already finalized on Player.contractYears via store action */
  confirmed: boolean;
  confirmedDecision?: 'exercised' | 'declined';
  /** Active simulator choice (exercised/declined for TO; opt_in/opt_out for PO) */
  simulatedChoice: 'exercised' | 'declined' | 'opt_in' | 'opt_out';
  /** Realistic opt-out probability (%) for Player Options */
  optOutProbPct?: number;
  recommendation: string;
  capImpactIfDeclined: number;
}

export interface ExpiringCapHoldItem {
  playerId: string;
  faId?: string;
  name: string;
  pos: string;
  age: number;
  ovr: number;
  prevSalary: number;
  isRfa: boolean;
  qoSalary: number;
  birdRights: BirdRightsType;
  fullCapHold: number;
  nonRfaCapHold: number;
  activeCapHold: number;
  decision: PreFaDecisionAction;
  /** True when user declined TO or player opted out of PO this offseason */
  fromDeclinedOption?: boolean;
  recommendation: string;
}

export type ProjectedCapTier =
  | 'under_cap'
  | 'non_tax_mle'
  | 'taxpayer'
  | 'first_apron'
  | 'second_apron';

export interface OffseasonOptionSimulation {
  targetSeasonStartYear: number;
  targetSeasonLabel: string;
  isLiveFreeAgency: boolean;
  targetCba: CBAConfig;
  committedPlayersCount: number;
  committedPayroll: number;
  teamOptions: OptionDecisionItem[];
  playerOptions: OptionDecisionItem[];
  expiringRfas: ExpiringCapHoldItem[];
  expiringUfas: ExpiringCapHoldItem[];
  /** Active signed payroll (committed + exercised TO + opted-in PO) — used for Tax & Aprons */
  projectedActivePayroll: number;
  /** Sum of all active RFA/Bird cap holds kept */
  activeCapHoldsTotal: number;
  /** Total cap charge = projectedActivePayroll + activeCapHoldsTotal (used for Cap Space) */
  totalCapCharge: number;
  /** Baseline cap charge if all TO exercised, likely POs kept, and no cap holds renounced */
  baselineTotalCapCharge: number;
  capSavedByDecisions: number;
  projectedCapSpace: number;
  taxDelta: number;
  firstApronDelta: number;
  secondApronDelta: number;
  capTier: ProjectedCapTier;
  capTierLabel: string;
  capTierTone: 'green' | 'sky' | 'amber' | 'red';
  availableMleLabel: string;
  canUseNonTaxMle: boolean;
  canUseRoomMle: boolean;
  canUseTaxMle: boolean;
  pendingActionCount: number;
}

/**
 * Mirrors rolloverToNextSeason CBA cap escalation math (3%..10%, default 7%)
 * so the 6/29 simulator matches July 1 figures to the exact dollar.
 */
export function buildNextSeasonCapConfig(cba: CBAConfig, capGrowthRatePct = 7): CBAConfig {
  const clampedGrowth = Math.max(3, Math.min(10, capGrowthRatePct));
  const capFactor = 1 + clampedGrowth / 100;
  return {
    salaryFloor: Math.round(cba.salaryFloor * capFactor),
    salaryCap: Math.round(cba.salaryCap * capFactor),
    luxuryTax: Math.round(cba.luxuryTax * capFactor),
    firstApron: Math.round(cba.firstApron * capFactor),
    secondApron: Math.round(cba.secondApron * capFactor),
    nonTaxMle: Math.round(cba.nonTaxMle * capFactor),
    taxMle: Math.round(cba.taxMle * capFactor),
    roomMle: Math.round(cba.roomMle * capFactor),
    bae: Math.round(cba.bae * capFactor),
    twoWaySalary: Math.round(cba.twoWaySalary * capFactor),
    vetMinCapHit: Math.round(cba.vetMinCapHit * capFactor),
    tradeCashLimit: Math.round(cba.tradeCashLimit * capFactor),
  };
}

/**
 * Mirrors resolvePlayerOptionDecision opt-out odds in contractEngine.ts.
 */
export function estimatePlayerOptionOptOutPct(
  player: Pick<Player, 'ovr' | 'age'>,
  optionSalary: number,
  yearsAhead: number,
  cba: CBAConfig
): number {
  const marketVal = estimateFairAnnualSalary(player.ovr, player.age + yearsAhead, cba);
  const valRatio = marketVal / Math.max(1_000_000, optionSalary);
  if (valRatio >= 1.35) return 88;
  if (valRatio >= 1.12) return 72;
  if (valRatio >= 0.95) return 48;
  if (valRatio >= 0.78) return 22;
  return 8;
}

/**
 * Computes Bird UFA cap hold if a team declines an RFA Qualifying Offer
 * (converting RFA to UFA while keeping Bird rights until renounced).
 */
export function computeDeclinedQoUfaCapHold(
  prevSalary: number,
  birdRights: BirdRightsType,
  cba: CBAConfig
): number {
  const maxHold = Math.round(cba.salaryCap * 0.3);
  if (birdRights === 'full_bird') {
    const mult = prevSalary >= cba.nonTaxMle ? 1.5 : 1.9;
    return Math.min(maxHold, Math.round(prevSalary * mult));
  }
  if (birdRights === 'early_bird') {
    return Math.min(maxHold, Math.round(prevSalary * 1.3));
  }
  return Math.min(maxHold, Math.round(prevSalary * 1.2));
}

/**
 * Returns the 5-stage NBA Offseason Master Timeline and active stage status.
 */
export function getOffseasonTimelineStages(params: {
  seasonStartYear: number;
  offseason: OffseasonState | null;
  freeAgency: FreeAgencyState | null;
  playoffsComplete: boolean;
}): {
  offseasonYear: number;
  isPreviewMode: boolean;
  activeIndex: number;
  stages: OffseasonCalendarStage[];
} {
  const { seasonStartYear, offseason, freeAgency, playoffsComplete } = params;
  const offseasonYear = freeAgency?.offseasonYear ?? offseason?.draftYear ?? seasonStartYear + 1;

  let activeIndex = 1; // Default spotlight in preview mode = 6/29 Option & QO Hub
  let isPreviewMode = false;

  if (freeAgency) {
    if (freeAgency.isMoratorium) {
      activeIndex = 2;
    } else if (freeAgency.currentDate >= `${offseasonYear}-07-15`) {
      activeIndex = 4;
    } else {
      activeIndex = 3;
    }
  } else if (offseason) {
    if (offseason.stage === 'lottery' || offseason.stage === 'draft') {
      activeIndex = 0;
    } else if (offseason.stage === 'udfa_tw' || offseason.stage === 'ready_next_season') {
      activeIndex = 1;
    } else {
      activeIndex = 2;
    }
  } else if (playoffsComplete) {
    activeIndex = 0;
  } else {
    isPreviewMode = true;
    activeIndex = 1;
  }

  const raw: Omit<OffseasonCalendarStage, 'status'>[] = [
    {
      id: 'draft',
      dateLabel: `${offseasonYear}.06.24`,
      title: 'NBA 드래프트',
      subtitle: '1·2R 60픽 · 당일 트레이드',
    },
    {
      id: 'option_qo',
      dateLabel: `${offseasonYear}.06.29`,
      title: '옵션 · QO · 캡 홀드 마감',
      subtitle: 'TO/PO · RFA QO · 버드권 포기',
    },
    {
      id: 'moratorium',
      dateLabel: `${offseasonYear}.07.01`,
      title: 'FA 모라토리엄 개막',
      subtitle: '구두 합의 · MLE/캡 공간 협상',
    },
    {
      id: 'signing_rfa',
      dateLabel: `${offseasonYear}.07.06`,
      title: '공식 계약 · RFA 48시간',
      subtitle: '오퍼시트 매칭 · 사인앤트레이드',
    },
    {
      id: 'summer_camp',
      dateLabel: `${offseasonYear}.07.15`,
      title: '서머리그 · 캠프 준비',
      subtitle: '15인 로스터 · 차기 시즌 개막',
    },
  ];

  const stages: OffseasonCalendarStage[] = raw.map((st, idx) => ({
    ...st,
    status: isPreviewMode
      ? idx === 1
        ? 'active'
        : 'upcoming'
      : idx < activeIndex
        ? 'done'
        : idx === activeIndex
          ? 'active'
          : 'upcoming',
  }));

  return { offseasonYear, isPreviewMode, activeIndex, stages };
}

/**
 * Simulates next-season (or live July FA) payroll, Cap Holds, Cap Space, Luxury Tax,
 * 1st Apron, and 2nd Apron under the user's Team Option, Player Option, RFA QO,
 * and Bird Rights / Cap Hold renounce decisions.
 */
export function analyzeOffseasonOptionDecisions(params: {
  team: Team;
  currentSeasonStartYear: number;
  cba: CBAConfig;
  capGrowthRatePct?: number;
  preFaDecisions?: PreFaDecisionMap;
  previewToOverrides?: Record<string, 'exercised' | 'declined'>;
  previewPoOverrides?: Record<string, 'opt_in' | 'opt_out'>;
  previewPreFaOverrides?: PreFaDecisionMap;
  freeAgency?: FreeAgencyState | null;
  freeAgents?: FreeAgent[];
}): OffseasonOptionSimulation {
  const {
    team,
    currentSeasonStartYear,
    cba,
    capGrowthRatePct = 7,
    preFaDecisions = {},
    previewToOverrides = {},
    previewPoOverrides = {},
    previewPreFaOverrides = {},
    freeAgency,
    freeAgents = [],
  } = params;

  const isLiveFreeAgency = Boolean(freeAgency);
  const targetYear = isLiveFreeAgency ? currentSeasonStartYear : currentSeasonStartYear + 1;
  const targetSeasonLabel = `${targetYear}-${String((targetYear + 1) % 100).padStart(2, '0')}`;
  const targetCba = isLiveFreeAgency ? cba : buildNextSeasonCapConfig(cba, capGrowthRatePct);

  let committedPlayersCount = 0;
  let committedPayroll = isLiveFreeAgency
    ? team.deadCap ?? 0
    : getTeamStretchedDeadCapForYear(team, targetYear).total;
  const teamOptions: OptionDecisionItem[] = [];
  const playerOptions: OptionDecisionItem[] = [];
  const expiringRfas: ExpiringCapHoldItem[] = [];
  const expiringUfas: ExpiringCapHoldItem[] = [];

  const standardPlayers = team.players.filter((p) => !p.isTwoWay && !p.tenDayContract);

  if (isLiveFreeAgency) {
    // Already rolled over into July FA: all current standard players on roster are committed for targetYear
    for (const p of standardPlayers) {
      committedPlayersCount += 1;
      committedPayroll += p.salary;
    }

    // Inspect team's own expiring FAs still in the FA pool
    const ownFAs = freeAgents.filter((f) => f.prevTeamId === team.id);
    for (const f of ownFAs) {
      const prevSal = f.prevSalary ?? f.askingSalary;
      const bird: BirdRightsType = f.birdRights ?? 'non_bird';
      const nonRfaHold = computeDeclinedQoUfaCapHold(prevSal, bird, targetCba);
      const currentDecision: PreFaDecisionAction = f.renounced
        ? 'renounce'
        : f.isRfa && f.qoExtended === false
          ? 'decline_qo'
          : 'keep';
      const effectiveDecision = previewPreFaOverrides[f.id] ?? currentDecision;
      const fullHold = Math.max(f.capHold ?? 0, f.renounced ? nonRfaHold : f.capHold ?? 0);
      const activeCapHold =
        effectiveDecision === 'renounce'
          ? 0
          : f.isRfa && effectiveDecision === 'decline_qo'
            ? nonRfaHold
            : f.renounced
              ? 0
              : f.capHold ?? 0;

      const item: ExpiringCapHoldItem = {
        playerId: f.id,
        faId: f.id,
        name: f.name,
        pos: f.pos,
        age: f.age,
        ovr: f.ovr,
        prevSalary: prevSal,
        isRfa: Boolean(f.isRfa),
        qoSalary: f.qoSalary ?? Math.round(prevSal * 1.25),
        birdRights: bird,
        fullCapHold: fullHold,
        nonRfaCapHold: nonRfaHold,
        activeCapHold,
        decision: effectiveDecision,
        recommendation: f.isRfa
          ? f.ovr >= 78
            ? 'QO 유지 강력 추천 (RFA 매칭권 보존)'
            : '캡 공간 필요 시 QO 철회·포기 검토'
          : f.ovr >= 82
            ? '버드권 유지 권장 (오버캡 재계약 가능)'
            : '캡 스페이스 확보 시 버드권 포기 유리',
      };
      if (f.isRfa) expiringRfas.push(item);
      else expiringUfas.push(item);
    }
  } else {
    for (const p of standardPlayers) {
      const sched = parsePlayerContractSchedule(p, currentSeasonStartYear, 5);
      const entry = sched.find((e) => e.seasonStartYear === targetYear);
      const fairMarket = estimateFairAnnualSalary(p.ovr, p.age + 1, targetCba);

      if (entry && entry.status === 'TO') {
        const simChoice = previewToOverrides[p.id] ?? 'exercised';
        const valDiff = fairMarket - entry.salary;
        teamOptions.push({
          playerId: p.id,
          name: p.name,
          pos: p.pos,
          age: p.age + 1,
          ovr: p.ovr,
          currentSalary: p.salary,
          optionSalary: entry.salary,
          fairMarket,
          optionType: 'TO',
          confirmed: false,
          simulatedChoice: simChoice,
          recommendation:
            valDiff >= -1_500_000 || (p.age <= 24 && p.ovr >= 76)
              ? '옵션 행사 추천 (시장가 대비 가성비 우수)'
              : '옵션 거절 검토 (연봉 절감 · 캡 확보 유리)',
          capImpactIfDeclined: entry.salary,
        });

        // If simulated as declined, preview the resulting UFA cap hold unless renounced
        if (simChoice === 'declined') {
          const meta = buildExpiringFreeAgentMeta({ ...p, yos: (p.yos ?? 3) + 1 }, team.id, targetCba);
          const nonRfaHold = computeDeclinedQoUfaCapHold(p.salary, meta.birdRights, targetCba);
          const dec: PreFaDecisionAction =
            previewPreFaOverrides[p.id] ?? preFaDecisions[p.id] ?? 'renounce';
          expiringUfas.push({
            playerId: p.id,
            name: p.name,
            pos: p.pos,
            age: p.age + 1,
            ovr: p.ovr,
            prevSalary: p.salary,
            isRfa: false,
            qoSalary: 0,
            birdRights: meta.birdRights,
            fullCapHold: nonRfaHold,
            nonRfaCapHold: nonRfaHold,
            activeCapHold: dec === 'renounce' ? 0 : nonRfaHold,
            decision: dec,
            fromDeclinedOption: true,
            recommendation: 'TO 거절 시 버드권 함께 포기해야 캡 스페이스 확보',
          });
        }
        continue;
      }

      if (entry && entry.status === 'PO') {
        const optOutProbPct = estimatePlayerOptionOptOutPct(p, entry.salary, 1, targetCba);
        const defaultChoice: 'opt_in' | 'opt_out' = optOutProbPct >= 55 ? 'opt_out' : 'opt_in';
        const simChoice = previewPoOverrides[p.id] ?? defaultChoice;
        playerOptions.push({
          playerId: p.id,
          name: p.name,
          pos: p.pos,
          age: p.age + 1,
          ovr: p.ovr,
          currentSalary: p.salary,
          optionSalary: entry.salary,
          fairMarket,
          optionType: 'PO',
          confirmed: false,
          simulatedChoice: simChoice,
          optOutProbPct,
          recommendation:
            optOutProbPct >= 65
              ? `옵트아웃 유력 (${optOutProbPct}%) — 재계약 버드권 대비 필요`
              : optOutProbPct <= 35
                ? `옵트인 유력 (${100 - optOutProbPct}%) — 잔류 연봉 반영`
                : `옵트인·아웃 경합 (${optOutProbPct}% 아웃 예상)`,
          capImpactIfDeclined: entry.salary,
        });

        if (simChoice === 'opt_out') {
          const meta = buildExpiringFreeAgentMeta({ ...p, yos: (p.yos ?? 3) + 1 }, team.id, targetCba);
          const nonRfaHold = computeDeclinedQoUfaCapHold(p.salary, meta.birdRights, targetCba);
          const dec: PreFaDecisionAction =
            previewPreFaOverrides[p.id] ?? preFaDecisions[p.id] ?? 'keep';
          expiringUfas.push({
            playerId: p.id,
            name: p.name,
            pos: p.pos,
            age: p.age + 1,
            ovr: p.ovr,
            prevSalary: p.salary,
            isRfa: false,
            qoSalary: 0,
            birdRights: meta.birdRights,
            fullCapHold: nonRfaHold,
            nonRfaCapHold: nonRfaHold,
            activeCapHold: dec === 'renounce' ? 0 : nonRfaHold,
            decision: dec,
            fromDeclinedOption: true,
            recommendation:
              p.ovr >= 82
                ? '옵트아웃 시 버드권 유지 권장'
                : '옵트아웃 시 캡 홀드 포기 검토',
          });
        }
        continue;
      }

      if (entry && entry.status === 'guaranteed' && entry.salary > 0) {
        committedPlayersCount += 1;
        committedPayroll += entry.salary;
        if (entry.optionDecision === 'exercised') {
          teamOptions.push({
            playerId: p.id,
            name: p.name,
            pos: p.pos,
            age: p.age + 1,
            ovr: p.ovr,
            currentSalary: p.salary,
            optionSalary: entry.salary,
            fairMarket,
            optionType: 'TO',
            confirmed: true,
            confirmedDecision: 'exercised',
            simulatedChoice: 'exercised',
            recommendation: '옵션 행사 확정 완료',
            capImpactIfDeclined: 0,
          });
        }
        continue;
      }

      // Expiring contract (or declined TO / opted-out PO) entering next summer FA
      const meta = buildExpiringFreeAgentMeta({ ...p, yos: (p.yos ?? 3) + 1 }, team.id, targetCba);
      const wasDeclinedOption = entry?.optionDecision === 'declined';
      const isRfa = meta.isRfa && !wasDeclinedOption;
      const nonRfaCapHold = computeDeclinedQoUfaCapHold(p.salary, meta.birdRights, targetCba);
      const fullCapHold = isRfa ? meta.capHold : nonRfaCapHold;
      const decision: PreFaDecisionAction =
        previewPreFaOverrides[p.id] ?? preFaDecisions[p.id] ?? 'keep';

      const activeCapHold =
        decision === 'renounce'
          ? 0
          : isRfa && decision === 'decline_qo'
            ? nonRfaCapHold
            : fullCapHold;

      const item: ExpiringCapHoldItem = {
        playerId: p.id,
        name: p.name,
        pos: p.pos,
        age: p.age + 1,
        ovr: p.ovr,
        prevSalary: p.salary,
        isRfa,
        qoSalary: isRfa ? (meta.qoSalary ?? Math.round(p.salary * 1.25)) : 0,
        birdRights: meta.birdRights,
        fullCapHold,
        nonRfaCapHold,
        activeCapHold,
        decision,
        fromDeclinedOption: wasDeclinedOption,
        recommendation: isRfa
          ? p.ovr >= 78 || p.age <= 23
            ? 'QO 제시 강력 추천 (RFA 48시간 매칭권 확보)'
            : '캡 공간 필요 시 QO 철회 또는 버드권 포기'
          : p.ovr >= 82
            ? '버드권 유지 권장 (오버캡 재계약 가능)'
            : '캡 스페이스 창출 시 버드권 포기 유리',
      };

      if (isRfa) expiringRfas.push(item);
      else expiringUfas.push(item);
    }
  }

  // Sort for clean presentation (highest financial impact first)
  teamOptions.sort((a, b) => Number(a.confirmed) - Number(b.confirmed) || b.optionSalary - a.optionSalary);
  playerOptions.sort((a, b) => b.optionSalary - a.optionSalary);
  expiringRfas.sort((a, b) => b.fullCapHold - a.fullCapHold);
  expiringUfas.sort((a, b) => b.fullCapHold - a.fullCapHold);

  const pendingToPayroll = teamOptions
    .filter((o) => !o.confirmed && o.simulatedChoice === 'exercised')
    .reduce((sum, o) => sum + o.optionSalary, 0);
  const poPayroll = playerOptions
    .filter((o) => !o.confirmed && o.simulatedChoice === 'opt_in')
    .reduce((sum, o) => sum + o.optionSalary, 0);

  const projectedActivePayroll = committedPayroll + pendingToPayroll + poPayroll;
  const activeCapHoldsTotal =
    expiringRfas.reduce((s, r) => s + r.activeCapHold, 0) +
    expiringUfas.reduce((s, u) => s + u.activeCapHold, 0);
  const totalCapCharge = projectedActivePayroll + activeCapHoldsTotal;

  // Baseline = all pending TO exercised + all default-opt-in PO + all full cap holds kept
  const baselinePendingTo = teamOptions
    .filter((o) => !o.confirmed)
    .reduce((sum, o) => sum + o.optionSalary, 0);
  const baselinePo = playerOptions
    .filter((o) => !o.confirmed && (o.optOutProbPct ?? 50) < 55)
    .reduce((sum, o) => sum + o.optionSalary, 0);
  const baselineHolds =
    expiringRfas.reduce((s, r) => s + r.fullCapHold, 0) +
    expiringUfas.filter((u) => !u.fromDeclinedOption).reduce((s, u) => s + u.fullCapHold, 0);
  const baselineTotalCapCharge = committedPayroll + baselinePendingTo + baselinePo + baselineHolds;
  const capSavedByDecisions = Math.max(0, baselineTotalCapCharge - totalCapCharge);

  const projectedCapSpace = Math.max(0, targetCba.salaryCap - totalCapCharge);
  const taxDelta = projectedActivePayroll - targetCba.luxuryTax;
  const firstApronDelta = projectedActivePayroll - targetCba.firstApron;
  const secondApronDelta = projectedActivePayroll - targetCba.secondApron;

  let capTier: ProjectedCapTier = 'non_tax_mle';
  let capTierLabel = '오버캡 · Non-Tax MLE 가용';
  let capTierTone: OffseasonOptionSimulation['capTierTone'] = 'sky';
  let availableMleLabel = `Non-Tax MLE ($${(targetCba.nonTaxMle / 1_000_000).toFixed(1)}M) + BAE`;
  let canUseNonTaxMle = true;
  let canUseRoomMle = false;
  let canUseTaxMle = false;

  if (projectedActivePayroll >= targetCba.secondApron) {
    capTier = 'second_apron';
    capTierLabel = '2nd Apron 초과 · 예외조항 동결';
    capTierTone = 'red';
    availableMleLabel = 'MLE / BAE / TPE 전면 불가 (베테랑 미니멈만 허용)';
    canUseNonTaxMle = false;
    canUseRoomMle = false;
    canUseTaxMle = false;
  } else if (projectedActivePayroll >= targetCba.firstApron) {
    capTier = 'first_apron';
    capTierLabel = '1st Apron 초과 · Taxpayer MLE';
    capTierTone = 'amber';
    availableMleLabel = `Taxpayer MLE ($${(targetCba.taxMle / 1_000_000).toFixed(1)}M) · S&T 영입 불가`;
    canUseNonTaxMle = false;
    canUseRoomMle = false;
    canUseTaxMle = true;
  } else if (projectedActivePayroll >= targetCba.luxuryTax) {
    capTier = 'taxpayer';
    capTierLabel = '사치세 구간 · 1st Apron 하회';
    capTierTone = 'amber';
    availableMleLabel = `Non-Tax MLE ($${(targetCba.nonTaxMle / 1_000_000).toFixed(1)}M, 사용 시 1st 하드캡)`;
    canUseNonTaxMle = true;
    canUseRoomMle = false;
    canUseTaxMle = true;
  } else if (totalCapCharge < targetCba.salaryCap) {
    capTier = 'under_cap';
    capTierLabel = `언더캡 · 캡 스페이스 $${(projectedCapSpace / 1_000_000).toFixed(1)}M`;
    capTierTone = 'green';
    availableMleLabel = `캡 스페이스 + Room MLE ($${(targetCba.roomMle / 1_000_000).toFixed(1)}M)`;
    canUseNonTaxMle = false;
    canUseRoomMle = true;
    canUseTaxMle = false;
  }

  const pendingActionCount =
    teamOptions.filter((o) => !o.confirmed).length +
    playerOptions.filter((o) => !o.confirmed).length +
    expiringRfas.length;

  return {
    targetSeasonStartYear: targetYear,
    targetSeasonLabel,
    isLiveFreeAgency,
    targetCba,
    committedPlayersCount,
    committedPayroll,
    teamOptions,
    playerOptions,
    expiringRfas,
    expiringUfas,
    projectedActivePayroll,
    activeCapHoldsTotal,
    totalCapCharge,
    baselineTotalCapCharge,
    capSavedByDecisions,
    projectedCapSpace,
    taxDelta,
    firstApronDelta,
    secondApronDelta,
    capTier,
    capTierLabel,
    capTierTone,
    availableMleLabel,
    canUseNonTaxMle,
    canUseRoomMle,
    canUseTaxMle,
    pendingActionCount,
  };
}
