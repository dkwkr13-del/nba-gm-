import type {
  CBAConfig,
  ContractYearEntry,
  FrontOfficeState,
  MultiTeamTradeProposal,
  Team,
} from '../../types/game';
import {
  computeStretchProvisionQuote,
  getTeamCbaHistory,
  getTeamStretchedDeadCapForYear,
  type StretchProvisionQuote,
} from './cbaRulesEngine';
import { formatSeasonLabel, parsePlayerContractSchedule } from './contractEngine';
import {
  evaluateOwnerLuxuryTaxGate,
  getOwnerBudgetPolicy,
  type OwnerBudgetPolicy,
  type OwnerLuxuryTaxGateResult,
} from './frontOfficeEngine';
import { countOwnedPicksInSlot } from './tradeEngine';

export type OptionOverrideDecision = 'default' | 'exercise' | 'decline';

export interface SimulatedSigningItem {
  id: string;
  label: string;
  startSeasonYear: number;
  years: number;
  firstYearSalary: number;
  annualRaisePct: number; // 0.05 or 0.08
}

export interface FiveYearPlannerScenario {
  capGrowthRatePct: number; // 3..10
  optionOverrides: Record<string, OptionOverrideDecision>; // key: `${playerId}:${seasonStartYear}`
  simulatedStretchPlayerIds: string[];
  simulatedSignings: SimulatedSigningItem[];
  includeIncompleteRosterCharge: boolean;
  /** Phase 36-D: 미래 보유 1R 드래프트 픽 루키 스케일 캡 홀드 반영 여부 (기본 true) */
  includeFutureFirstRoundCapHolds?: boolean;
  /** Phase 35-E: 트레이드 머신에서 직결된 가상 트레이드 패키지 */
  simulatedTradeProposal?: MultiTeamTradeProposal | null;
  simulatedTradeLabel?: string;
}

export interface LuxuryTaxBracketRow {
  bracketLabel: string;
  taxableAmount: number;
  baseRate: number;
  repeaterAddRate: number;
  effectiveRate: number;
  baseTax: number;
  repeaterTax: number;
  totalTax: number;
}

export interface LuxuryTaxBreakdown {
  excessOverTax: number;
  baseLuxuryTaxBill: number;
  repeaterSurcharge: number;
  totalLuxuryTaxBill: number;
  brackets: LuxuryTaxBracketRow[];
}

export type CapTierId = 'under_cap' | 'over_cap' | 'taxpayer' | 'first_apron' | 'second_apron';

export interface FiveYearCapYearProjection {
  offset: number; // 0..4
  seasonStartYear: number;
  seasonLabel: string;
  // Projected CBA thresholds
  salaryCap: number;
  luxuryTax: number;
  firstApron: number;
  secondApron: number;
  ownerApprovedCeiling: number;
  // Payroll components
  guaranteedSalary: number;
  poSalary: number;
  toSalary: number;
  regularDeadCap: number;
  stretchedDeadCap: number;
  stretchedEntries: {
    id: string;
    playerName: string;
    annualAmount: number;
    endSeasonYear: number;
    isSimulated: boolean;
  }[];
  simulatedAdditions: number;
  /** Phase 36-D: 미래 1R 드래프트 픽 예상 루키 스케일 캡 홀드 합계 및 보유 1R 픽 수 */
  rookiePickCapHolds: number;
  rookiePickCount: number;
  incompleteRosterCharge: number;
  totalPayroll: number;
  activeRosterCount: number;
  // Cap / Apron deltas
  capSpace: number;
  taxDelta: number; // positive = over luxury tax
  firstApronDelta: number; // positive = over 1st apron
  secondApronDelta: number; // positive = over 2nd apron
  tier: CapTierId;
  tierLabel: string;
  // Dynamic Repeater & 2nd Apron Tracking
  taxpayerSeasonsLast4: number; // in [year-4 .. year-1]
  isTaxpayerThisYear: boolean;
  isRepeater: boolean;
  becomesRepeaterThisYear: boolean;
  resetsRepeaterThisYear: boolean;
  baseLuxuryTaxBill: number;
  repeaterSurcharge: number;
  totalLuxuryTaxBill: number;
  taxBrackets: LuxuryTaxBracketRow[];
  secondApronSeasonsLast5: number; // in [year-4 .. year]
  isOverSecondApronThisYear: boolean;
  triggersPickFreeze: boolean;
  freezeTargetYear: number | null;
  triggersPickMoveTo30: boolean;
  // Cash outlay & Owner budget gate
  totalCashOutlay: number;
  ownerGateRequired: boolean;
  ownerTriggerType: OwnerLuxuryTaxGateResult['triggerType'];
  ownerApprovalChancePct: number;
  // Delta vs baseline (populated in simulateFiveYearCapPlan)
  payrollDeltaVsBaseline: number;
  taxDeltaVsBaseline: number;
}

export interface PlannerOptionCandidate {
  key: string; // `${playerId}:${seasonStartYear}`
  playerId: string;
  playerName: string;
  pos: string;
  age: number;
  ovr: number;
  seasonStartYear: number;
  seasonLabel: string;
  optionType: 'PO' | 'TO';
  salary: number;
  decision: OptionOverrideDecision;
}

export interface PlannerStretchCandidate {
  playerId: string;
  playerName: string;
  pos: string;
  age: number;
  ovr: number;
  currentSalary: number;
  quote: StretchProvisionQuote;
  selected: boolean;
}

export interface FiveYearCapPlanTotals {
  totalFiveYearPayroll: number;
  totalFiveYearLuxuryTax: number;
  totalFiveYearBaseTax: number;
  totalFiveYearRepeaterSurcharge: number;
  totalFiveYearCashOutlay: number;
  baselineFiveYearLuxuryTax: number;
  taxDeltaVsBaseline: number; // negative = savings
  payrollDeltaVsBaseline: number;
  taxpayerYearsCount: number;
  repeaterYearsCount: number;
  secondApronYearsCount: number;
  firstRepeaterYear: string | null;
  recommendedResetYear: string | null;
  peakTaxYear: { seasonLabel: string; taxBill: number } | null;
  stretch15PctExceeded: boolean;
}

export interface FiveYearCapPlanResult {
  scenario: FiveYearPlannerScenario;
  ownerPolicy: OwnerBudgetPolicy;
  years: FiveYearCapYearProjection[];
  baselineYears: FiveYearCapYearProjection[];
  optionCandidates: PlannerOptionCandidate[];
  stretchCandidates: PlannerStretchCandidate[];
  totals: FiveYearCapPlanTotals;
}

export type FiveYearPresetId =
  | 'baseline'
  | 'avoid_second_apron'
  | 'reset_repeater'
  | 'all_in_star';

const BASE_TAX_BRACKET_RATES = [1.5, 1.75, 2.5, 3.25, 3.75, 4.25, 4.75, 5.25];
const TAX_BRACKET_STEP = 5_000_000;

/**
 * 2026-27 NBA CBA 누진 사치세(리피터 +$1.00 중과세 포함) 구간별 상세 분해.
 * businessEngine.ts의 computeProgressiveLuxuryTax와 100% 동일한 세율 테이블을 사용한다.
 */
export function computeLuxuryTaxBreakdown(
  payroll: number,
  luxuryTaxThreshold: number,
  isRepeater = false
): LuxuryTaxBreakdown {
  const excess = Math.max(0, payroll - luxuryTaxThreshold);
  if (excess <= 0) {
    return {
      excessOverTax: 0,
      baseLuxuryTaxBill: 0,
      repeaterSurcharge: 0,
      totalLuxuryTaxBill: 0,
      brackets: [],
    };
  }

  const brackets: LuxuryTaxBracketRow[] = [];
  let remaining = excess;
  let bracketIdx = 0;
  let exactBaseTax = 0;
  let exactTotalTax = 0;

  while (remaining > 0) {
    const chunk = Math.min(TAX_BRACKET_STEP, remaining);
    const baseRate =
      BASE_TAX_BRACKET_RATES[bracketIdx] ??
      5.25 + (bracketIdx - BASE_TAX_BRACKET_RATES.length + 1) * 0.5;
    const repeaterAddRate = isRepeater ? 1.0 : 0;
    const effectiveRate = baseRate + repeaterAddRate;

    const baseTax = chunk * baseRate;
    const totalTax = chunk * effectiveRate;
    const repeaterTax = totalTax - baseTax;

    exactBaseTax += baseTax;
    exactTotalTax += totalTax;

    const startM = bracketIdx * 5;
    const endM = (bracketIdx + 1) * 5;
    brackets.push({
      bracketLabel: `$${startM}M ~ $${endM}M 초과`,
      taxableAmount: Math.round(chunk),
      baseRate,
      repeaterAddRate,
      effectiveRate,
      baseTax: Math.round(baseTax),
      repeaterTax: Math.round(repeaterTax),
      totalTax: Math.round(totalTax),
    });

    remaining -= chunk;
    bracketIdx += 1;
  }

  const totalLuxuryTaxBill = Math.round(exactTotalTax);
  const baseLuxuryTaxBill = Math.round(exactBaseTax);
  const repeaterSurcharge = Math.max(0, totalLuxuryTaxBill - baseLuxuryTaxBill);

  return {
    excessOverTax: Math.round(excess),
    baseLuxuryTaxBill,
    repeaterSurcharge,
    totalLuxuryTaxBill,
    brackets,
  };
}

export function createDefaultFiveYearScenario(capGrowthRatePct = 7): FiveYearPlannerScenario {
  return {
    capGrowthRatePct: Math.max(3, Math.min(10, Math.round(capGrowthRatePct))),
    optionOverrides: {},
    simulatedStretchPlayerIds: [],
    simulatedSignings: [],
    includeIncompleteRosterCharge: true,
    includeFutureFirstRoundCapHolds: true,
  };
}

function classifyCapTier(
  payroll: number,
  cap: number,
  tax: number,
  firstApron: number,
  secondApron: number
): { tier: CapTierId; label: string } {
  if (payroll >= secondApron) return { tier: 'second_apron', label: '2nd Apron 초과' };
  if (payroll >= firstApron) return { tier: 'first_apron', label: '1st Apron 구간' };
  if (payroll > tax) return { tier: 'taxpayer', label: '사치세 과세 구간' };
  if (payroll >= cap) return { tier: 'over_cap', label: '오버캡 (비과세)' };
  return { tier: 'under_cap', label: '캡 스페이스 여유' };
}

function runSingleScenarioProjection(params: {
  team: Team;
  cba: CBAConfig;
  frontOffice: FrontOfficeState | null;
  currentDate: string;
  seasonStartYear: number;
  scenario: FiveYearPlannerScenario;
  playerSchedules: Map<string, ContractYearEntry[]>;
  stretchQuotesByPlayerId: Map<string, StretchProvisionQuote>;
  horizon: number;
}): {
  years: FiveYearCapYearProjection[];
  stretch15PctExceeded: boolean;
} {
  const {
    team,
    cba,
    frontOffice,
    seasonStartYear,
    scenario,
    playerSchedules,
    stretchQuotesByPlayerId,
    horizon,
  } = params;

  const growthFactor = 1 + Math.max(3, Math.min(10, scenario.capGrowthRatePct)) / 100;
  const baseHistory = getTeamCbaHistory(team);
  const taxpayerSet = new Set<number>(
    baseHistory.taxpayerSeasons.filter((y) => y < seasonStartYear)
  );
  const secondApronSet = new Set<number>(
    baseHistory.secondApronSeasons.filter((y) => y < seasonStartYear)
  );

  const stretchedSet = new Set(scenario.simulatedStretchPlayerIds);
  const simulatedStretchEntries: {
    id: string;
    playerName: string;
    annualAmount: number;
    startSeasonYear: number;
    endSeasonYear: number;
    isSimulated: true;
  }[] = [];
  for (const pid of stretchedSet) {
    const q = stretchQuotesByPlayerId.get(pid);
    const pl = team.players.find((p) => p.id === pid);
    if (!q || !q.eligible || !pl) continue;
    simulatedStretchEntries.push({
      id: `sim-stretch-${pid}`,
      playerName: pl.name,
      annualAmount: q.annualDeadCap,
      startSeasonYear: q.startSeasonYear,
      endSeasonYear: q.endSeasonYear,
      isSimulated: true,
    });
  }

  // Track players whose PO/TO was declined in an earlier offset (cannot reappear in later years)
  const declinedPlayers = new Set<string>();
  const ownerPolicy = getOwnerBudgetPolicy(team, frontOffice, cba, seasonStartYear);
  const years: FiveYearCapYearProjection[] = [];
  let stretch15PctExceeded = false;

  for (let offset = 0; offset < horizon; offset++) {
    const yr = seasonStartYear + offset;
    const mult = Math.pow(growthFactor, offset);
    const salaryCap = Math.round(cba.salaryCap * mult);
    const luxuryTax = Math.round(cba.luxuryTax * mult);
    const firstApron = Math.round(cba.firstApron * mult);
    const secondApron = Math.round(cba.secondApron * mult);
    const ownerApprovedCeiling =
      offset === 0
        ? ownerPolicy.effectiveApprovedCeiling
        : Math.round(ownerPolicy.baseApprovedCeiling * mult);

    let guaranteedSalary = 0;
    let poSalary = 0;
    let toSalary = 0;
    let activeRosterCount = 0;

    for (const pl of team.players) {
      if (pl.isTwoWay) continue;
      if (stretchedSet.has(pl.id)) continue;
      if (declinedPlayers.has(pl.id)) continue;

      const sched = playerSchedules.get(pl.id);
      const cell = sched?.[offset];
      if (!cell || cell.status === 'two_way' || cell.status === 'UFA' || cell.status === 'RFA') {
        continue;
      }

      if (cell.status === 'PO' || cell.status === 'TO') {
        const key = `${pl.id}:${yr}`;
        const override = scenario.optionOverrides[key] ?? 'default';
        if (override === 'decline') {
          declinedPlayers.add(pl.id);
          continue;
        }
        if (cell.status === 'PO') poSalary += cell.salary;
        else toSalary += cell.salary;
        activeRosterCount += 1;
      } else {
        guaranteedSalary += cell.salary;
        activeRosterCount += 1;
      }
    }

    // Simulated FA signings / extensions
    let simulatedAdditions = 0;
    for (const sign of scenario.simulatedSignings) {
      const yrOffset = yr - sign.startSeasonYear;
      if (yrOffset >= 0 && yrOffset < sign.years) {
        const sal = Math.round(sign.firstYearSalary * (1 + sign.annualRaisePct * yrOffset));
        simulatedAdditions += sal;
        activeRosterCount += 1;
      }
    }

    // Phase 36-D: Future 1R Draft Pick Rookie Scale Cap Holds (for offset >= 1)
    let rookiePickCount = 0;
    let rookiePickCapHolds = 0;
    if (offset > 0 && scenario.includeFutureFirstRoundCapHolds !== false) {
      const owned1R = countOwnedPicksInSlot(team.picks?.firstRound?.[String(yr)]);
      if (owned1R > 0) {
        rookiePickCount = owned1R;
        // Projected 1R rookie scale cap hold based on team strength tier (late/mid/lottery 1R)
        const basePickHold =
          team.teamOvr >= 84
            ? 3_600_000
            : team.teamOvr >= 79
              ? 5_400_000
              : 8_800_000;
        rookiePickCapHolds = Math.round(basePickHold * mult) * owned1R;
        activeRosterCount += owned1R;
      }
    }

    // Existing stretched dead cap + simulated stretched dead cap
    const realStretched = getTeamStretchedDeadCapForYear(team, yr);
    const simStretchedForYr = simulatedStretchEntries.filter(
      (e) => yr >= e.startSeasonYear && yr <= e.endSeasonYear
    );
    const stretchedEntries = [
      ...realStretched.entries.map((e) => ({
        id: e.id,
        playerName: e.playerName,
        annualAmount: e.annualAmount,
        endSeasonYear: e.endSeasonYear,
        isSimulated: false,
      })),
      ...simStretchedForYr.map((e) => ({
        id: e.id,
        playerName: e.playerName,
        annualAmount: e.annualAmount,
        endSeasonYear: e.endSeasonYear,
        isSimulated: true,
      })),
    ];
    const stretchedDeadCap = stretchedEntries.reduce((s, e) => s + e.annualAmount, 0);
    if (stretchedDeadCap > Math.round(salaryCap * 0.15)) {
      stretch15PctExceeded = true;
    }

    // Regular (non-stretched) dead cap applies only to current season Y0
    const regularDeadCap = offset === 0 ? Math.max(0, (team.deadCap ?? 0) - realStretched.total) : 0;

    // NBA CBA Incomplete Roster Charge (< 12 standard players -> rookie min cap hold per missing slot)
    const rookieMinHold = Math.round(cba.vetMinCapHit * 0.56 * mult);
    const missingSlots =
      scenario.includeIncompleteRosterCharge && offset > 0
        ? Math.max(0, 12 - activeRosterCount)
        : 0;
    const incompleteRosterCharge = missingSlots * rookieMinHold;

    const totalPayroll =
      guaranteedSalary +
      poSalary +
      toSalary +
      regularDeadCap +
      stretchedDeadCap +
      simulatedAdditions +
      rookiePickCapHolds +
      incompleteRosterCharge;

    // Dynamic Repeater Check: count taxpayer seasons in [yr-4 .. yr-1]
    let taxpayerSeasonsLast4 = 0;
    for (let y = yr - 4; y <= yr - 1; y++) {
      if (taxpayerSet.has(y)) taxpayerSeasonsLast4 += 1;
    }
    const isRepeater = taxpayerSeasonsLast4 >= 3;
    const isTaxpayerThisYear = totalPayroll > luxuryTax;
    const prevWasRepeater = offset > 0 ? years[offset - 1].isRepeater : false;
    const becomesRepeaterThisYear = isRepeater && !prevWasRepeater;
    const resetsRepeaterThisYear = prevWasRepeater && !isRepeater;

    const taxBreakdown = computeLuxuryTaxBreakdown(totalPayroll, luxuryTax, isRepeater);

    if (isTaxpayerThisYear) taxpayerSet.add(yr);

    // Dynamic 2nd Apron 5-year window check: count in [yr-4 .. yr]
    const isOverSecondApronThisYear = totalPayroll > secondApron;
    if (isOverSecondApronThisYear) secondApronSet.add(yr);
    let secondApronSeasonsLast5 = 0;
    for (let y = yr - 4; y <= yr; y++) {
      if (secondApronSet.has(y)) secondApronSeasonsLast5 += 1;
    }

    const triggersPickFreeze = isOverSecondApronThisYear;
    const freezeTargetYear = triggersPickFreeze ? yr + 7 : null;
    const triggersPickMoveTo30 = isOverSecondApronThisYear && secondApronSeasonsLast5 >= 3;

    const tierInfo = classifyCapTier(totalPayroll, salaryCap, luxuryTax, firstApron, secondApron);

    // Owner gate evaluation (scaled CBA for offset > 0)
    const scaledCba: CBAConfig = {
      ...cba,
      salaryCap,
      luxuryTax,
      firstApron,
      secondApron,
    };
    const simTeamForGate: Team = {
      ...team,
      payroll: offset === 0 ? team.payroll : Math.min(totalPayroll - 1, Math.max(0, ownerApprovedCeiling - 1)),
      cbaHistory: {
        ...baseHistory,
        taxpayerSeasons: [...taxpayerSet],
        secondApronSeasons: [...secondApronSet],
      },
    };
    const gate = evaluateOwnerLuxuryTaxGate({
      team: simTeamForGate,
      projectedPayroll: totalPayroll,
      context: 'trade',
      frontOffice: offset === 0 ? frontOffice : frontOffice ? { ...frontOffice, budgetApproval: undefined } : null,
      cba: scaledCba,
      seasonStartYear: yr,
    });

    years.push({
      offset,
      seasonStartYear: yr,
      seasonLabel: formatSeasonLabel(yr),
      salaryCap,
      luxuryTax,
      firstApron,
      secondApron,
      ownerApprovedCeiling,
      guaranteedSalary,
      poSalary,
      toSalary,
      regularDeadCap,
      stretchedDeadCap,
      stretchedEntries,
      simulatedAdditions,
      rookiePickCapHolds,
      rookiePickCount,
      incompleteRosterCharge,
      totalPayroll,
      activeRosterCount,
      capSpace: Math.max(0, salaryCap - totalPayroll),
      taxDelta: totalPayroll - luxuryTax,
      firstApronDelta: totalPayroll - firstApron,
      secondApronDelta: totalPayroll - secondApron,
      tier: tierInfo.tier,
      tierLabel: tierInfo.label,
      taxpayerSeasonsLast4,
      isTaxpayerThisYear,
      isRepeater,
      becomesRepeaterThisYear,
      resetsRepeaterThisYear,
      baseLuxuryTaxBill: taxBreakdown.baseLuxuryTaxBill,
      repeaterSurcharge: taxBreakdown.repeaterSurcharge,
      totalLuxuryTaxBill: taxBreakdown.totalLuxuryTaxBill,
      taxBrackets: taxBreakdown.brackets,
      secondApronSeasonsLast5,
      isOverSecondApronThisYear,
      triggersPickFreeze,
      freezeTargetYear,
      triggersPickMoveTo30,
      totalCashOutlay: totalPayroll + taxBreakdown.totalLuxuryTaxBill,
      ownerGateRequired: gate.requiresApproval,
      ownerTriggerType: gate.triggerType,
      ownerApprovalChancePct: gate.approvalChancePct,
      payrollDeltaVsBaseline: 0,
      taxDeltaVsBaseline: 0,
    });
  }

  return { years, stretch15PctExceeded };
}

/**
 * 구단의 향후 5시즌 사치세·리피터·에이프런 시뮬레이션 및 기준선 비교를 실행한다.
 */
export function simulateFiveYearCapPlan(params: {
  team: Team;
  allTeams?: Team[];
  cba: CBAConfig;
  frontOffice: FrontOfficeState | null;
  currentDate: string;
  seasonStartYear: number;
  scenario: FiveYearPlannerScenario;
  horizon?: number;
}): FiveYearCapPlanResult {
  const { team, allTeams, cba, frontOffice, currentDate, seasonStartYear, scenario } = params;
  const horizon = params.horizon ?? 5;

  const playerSchedules = new Map<string, ContractYearEntry[]>();
  const stretchQuotesByPlayerId = new Map<string, StretchProvisionQuote>();
  const optionCandidates: PlannerOptionCandidate[] = [];
  const stretchCandidates: PlannerStretchCandidate[] = [];

  // Phase 35-E: If a simulated Trade Machine proposal is linked, compute effective roster for activeRun
  let activeTeam: Team = team;
  const tradeProp = scenario.simulatedTradeProposal;
  if (tradeProp && tradeProp.playerTransfers.length > 0 && allTeams && allTeams.length > 0) {
    const outgoingIds = new Set(
      tradeProp.playerTransfers
        .filter((tr) => tr.fromTeamId === team.id)
        .map((tr) => tr.playerId)
    );
    const incomingPlayers = tradeProp.playerTransfers
      .filter((tr) => tr.toTeamId === team.id)
      .map((tr) => {
        const srcTeam = allTeams.find((t) => t.id === tr.fromTeamId);
        return srcTeam?.players.find((p) => p.id === tr.playerId) ?? null;
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    const mergedPlayers = [
      ...team.players.filter((p) => !outgoingIds.has(p.id)),
      ...incomingPlayers,
    ];
    activeTeam = {
      ...team,
      players: mergedPlayers,
    };
  }

  const allUniquePlayers = new Map<string, Team['players'][number]>();
  for (const p of team.players) allUniquePlayers.set(p.id, p);
  for (const p of activeTeam.players) allUniquePlayers.set(p.id, p);

  const sortedPlayers = [...activeTeam.players]
    .filter((p) => !p.isTwoWay)
    .sort((a, b) => b.salary - a.salary || b.ovr - a.ovr);

  for (const pl of allUniquePlayers.values()) {
    if (pl.isTwoWay) continue;
    const sched = parsePlayerContractSchedule(pl, seasonStartYear, horizon);
    playerSchedules.set(pl.id, sched);
  }

  for (const pl of sortedPlayers) {
    const sched = playerSchedules.get(pl.id) ?? parsePlayerContractSchedule(pl, seasonStartYear, horizon);
    playerSchedules.set(pl.id, sched);

    for (let i = 1; i < sched.length; i++) {
      const cell = sched[i];
      if (cell.status === 'PO' || cell.status === 'TO') {
        const key = `${pl.id}:${cell.seasonStartYear}`;
        optionCandidates.push({
          key,
          playerId: pl.id,
          playerName: pl.name,
          pos: pl.pos,
          age: pl.age,
          ovr: pl.ovr,
          seasonStartYear: cell.seasonStartYear,
          seasonLabel: cell.seasonLabel,
          optionType: cell.status,
          salary: cell.salary,
          decision: scenario.optionOverrides[key] ?? 'default',
        });
      }
    }

    const quote = computeStretchProvisionQuote({
      team: activeTeam,
      player: pl,
      currentDate,
      seasonStartYear,
      cba,
      explicitSchedule: sched,
    });
    stretchQuotesByPlayerId.set(pl.id, quote);
    if (quote.eligible && quote.immediateCapRelief >= 1_500_000) {
      stretchCandidates.push({
        playerId: pl.id,
        playerName: pl.name,
        pos: pl.pos,
        age: pl.age,
        ovr: pl.ovr,
        currentSalary: pl.salary,
        quote,
        selected: scenario.simulatedStretchPlayerIds.includes(pl.id),
      });
    }
  }

  optionCandidates.sort((a, b) => a.seasonStartYear - b.seasonStartYear || b.salary - a.salary);
  stretchCandidates.sort((a, b) => b.quote.immediateCapRelief - a.quote.immediateCapRelief);

  const baselineScenario: FiveYearPlannerScenario = {
    capGrowthRatePct: scenario.capGrowthRatePct,
    optionOverrides: {},
    simulatedStretchPlayerIds: [],
    simulatedSignings: [],
    includeIncompleteRosterCharge: scenario.includeIncompleteRosterCharge,
    includeFutureFirstRoundCapHolds: scenario.includeFutureFirstRoundCapHolds,
  };

  const baselineRun = runSingleScenarioProjection({
    team,
    cba,
    frontOffice,
    currentDate,
    seasonStartYear,
    scenario: baselineScenario,
    playerSchedules,
    stretchQuotesByPlayerId,
    horizon,
  });

  const activeRun = runSingleScenarioProjection({
    team: activeTeam,
    cba,
    frontOffice,
    currentDate,
    seasonStartYear,
    scenario,
    playerSchedules,
    stretchQuotesByPlayerId,
    horizon,
  });

  const years = activeRun.years.map((yr, idx) => {
    const base = baselineRun.years[idx];
    return {
      ...yr,
      payrollDeltaVsBaseline: yr.totalPayroll - (base?.totalPayroll ?? yr.totalPayroll),
      taxDeltaVsBaseline: yr.totalLuxuryTaxBill - (base?.totalLuxuryTaxBill ?? yr.totalLuxuryTaxBill),
    };
  });

  const totalFiveYearPayroll = years.reduce((s, y) => s + y.totalPayroll, 0);
  const totalFiveYearLuxuryTax = years.reduce((s, y) => s + y.totalLuxuryTaxBill, 0);
  const totalFiveYearBaseTax = years.reduce((s, y) => s + y.baseLuxuryTaxBill, 0);
  const totalFiveYearRepeaterSurcharge = years.reduce((s, y) => s + y.repeaterSurcharge, 0);
  const totalFiveYearCashOutlay = years.reduce((s, y) => s + y.totalCashOutlay, 0);
  const baselineFiveYearLuxuryTax = baselineRun.years.reduce((s, y) => s + y.totalLuxuryTaxBill, 0);
  const baselineFiveYearPayroll = baselineRun.years.reduce((s, y) => s + y.totalPayroll, 0);

  const firstRep = years.find((y) => y.isRepeater);
  const resetYr =
    years.find((y) => y.resetsRepeaterThisYear) ??
    years.find((y) => !y.isTaxpayerThisYear && y.offset > 0) ??
    null;

  let peakTaxYear: { seasonLabel: string; taxBill: number } | null = null;
  for (const y of years) {
    if (y.totalLuxuryTaxBill > 0 && (!peakTaxYear || y.totalLuxuryTaxBill > peakTaxYear.taxBill)) {
      peakTaxYear = { seasonLabel: y.seasonLabel, taxBill: y.totalLuxuryTaxBill };
    }
  }

  return {
    scenario,
    ownerPolicy: getOwnerBudgetPolicy(team, frontOffice, cba, seasonStartYear),
    years,
    baselineYears: baselineRun.years,
    optionCandidates,
    stretchCandidates: stretchCandidates.slice(0, 8),
    totals: {
      totalFiveYearPayroll,
      totalFiveYearLuxuryTax,
      totalFiveYearBaseTax,
      totalFiveYearRepeaterSurcharge,
      totalFiveYearCashOutlay,
      baselineFiveYearLuxuryTax,
      taxDeltaVsBaseline: totalFiveYearLuxuryTax - baselineFiveYearLuxuryTax,
      payrollDeltaVsBaseline: totalFiveYearPayroll - baselineFiveYearPayroll,
      taxpayerYearsCount: years.filter((y) => y.isTaxpayerThisYear).length,
      repeaterYearsCount: years.filter((y) => y.isRepeater).length,
      secondApronYearsCount: years.filter((y) => y.isOverSecondApronThisYear).length,
      firstRepeaterYear: firstRep?.seasonLabel ?? null,
      recommendedResetYear: resetYr?.seasonLabel ?? null,
      peakTaxYear,
      stretch15PctExceeded: activeRun.stretch15PctExceeded,
    },
  };
}

/**
 * 전략 프리셋 시나리오를 원클릭으로 구성한다.
 */
export function buildFiveYearPresetScenario(params: {
  preset: FiveYearPresetId;
  team: Team;
  cba: CBAConfig;
  frontOffice: FrontOfficeState | null;
  currentDate: string;
  seasonStartYear: number;
  baseCapGrowthPct: number;
}): FiveYearPlannerScenario {
  const { preset, team, cba, frontOffice, currentDate, seasonStartYear, baseCapGrowthPct } = params;
  const base = createDefaultFiveYearScenario(baseCapGrowthPct);
  if (preset === 'baseline') return base;

  const basePlan = simulateFiveYearCapPlan({
    team,
    cba,
    frontOffice,
    currentDate,
    seasonStartYear,
    scenario: base,
  });

  if (preset === 'all_in_star') {
    return {
      ...base,
      simulatedSignings: [
        {
          id: 'sim-allin-star',
          label: '가상 올스타 영입 / 맥스 연장',
          startSeasonYear: seasonStartYear,
          years: 4,
          firstYearSalary: 28_000_000,
          annualRaisePct: 0.08,
        },
      ],
    };
  }

  if (preset === 'avoid_second_apron') {
    const optionOverrides: Record<string, OptionOverrideDecision> = {};
    for (const opt of basePlan.optionCandidates) {
      if (opt.optionType === 'TO' && opt.ovr < 82) {
        optionOverrides[opt.key] = 'decline';
      }
    }
    const nonStarStretch = basePlan.stretchCandidates.find(
      (c) => c.ovr < 81 && !c.quote.exceeds15PctRule
    );
    return {
      ...base,
      optionOverrides,
      simulatedStretchPlayerIds: nonStarStretch ? [nonStarStretch.playerId] : [],
    };
  }

  // reset_repeater: decline all non-core TOs & high-cost PO opt-out assumption + top relief stretch
  const optionOverrides: Record<string, OptionOverrideDecision> = {};
  for (const opt of basePlan.optionCandidates) {
    if (opt.optionType === 'TO' && opt.ovr < 84) {
      optionOverrides[opt.key] = 'decline';
    } else if (opt.optionType === 'PO' && opt.salary >= 12_000_000 && opt.ovr < 85) {
      optionOverrides[opt.key] = 'decline';
    }
  }
  const topRelief = basePlan.stretchCandidates.find(
    (c) => c.ovr < 82 && !c.quote.exceeds15PctRule
  );
  return {
    ...base,
    optionOverrides,
    simulatedStretchPlayerIds: topRelief ? [topRelief.playerId] : [],
  };
}
