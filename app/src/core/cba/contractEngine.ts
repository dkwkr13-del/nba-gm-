import type {
  CBAConfig,
  ContractYearEntry,
  ContractYearStatus,
  ExtensionKind,
  ExtensionOfferInput,
  Player,
  Team,
} from '../../types/game';
import { formatMillionsShort } from '../../utils/format';
import {
  buildExtensionTradeRestriction,
  evaluatePlayerMaxTier,
  getPlayerYos,
  getTeamStretchedDeadCapForYear,
} from './cbaRulesEngine';

export function formatSeasonLabel(startYear: number): string {
  const nextTwo = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${nextTwo}`;
}

function twoDigitToFullYear(twoDigit: number): number {
  return twoDigit >= 90 ? 1900 + twoDigit : 2000 + twoDigit;
}

/**
 * Estimates fair NBA annual market value for a player given OVR, age, and salary cap.
 */
export function estimateFairAnnualSalary(ovr: number, age: number, cba: CBAConfig): number {
  const cap = cba.salaryCap;
  let pctOfCap = 0.025;
  if (ovr >= 94) pctOfCap = 0.35;
  else if (ovr >= 90) pctOfCap = 0.32;
  else if (ovr >= 87) pctOfCap = 0.28;
  else if (ovr >= 84) pctOfCap = 0.23;
  else if (ovr >= 81) pctOfCap = 0.175;
  else if (ovr >= 78) pctOfCap = 0.12;
  else if (ovr >= 75) pctOfCap = 0.08;
  else if (ovr >= 72) pctOfCap = 0.048;
  else pctOfCap = 0.022;

  // Youth upside premium / veteran age discount
  if (age <= 23 && ovr >= 76) pctOfCap *= 1.12;
  else if (age <= 25 && ovr >= 80) pctOfCap *= 1.06;
  else if (age >= 35) pctOfCap *= 0.68;
  else if (age >= 33) pctOfCap *= 0.80;
  else if (age >= 31) pctOfCap *= 0.90;

  return Math.max(cba.vetMinCapHit, Math.round((cap * pctOfCap) / 100_000) * 100_000);
}

/**
 * Parses a player's contract string (or returns existing structured `contractYears`)
 * into a normalized `horizon`-year schedule starting at `currentSeasonStartYear`.
 */
export function parsePlayerContractSchedule(
  player: Player,
  currentSeasonStartYear: number,
  horizon = 5
): ContractYearEntry[] {
  // If structured schedule exists and covers currentSeasonStartYear, normalize to horizon
  if (player.contractYears && player.contractYears.length > 0) {
    const byYear = new Map(player.contractYears.map((e) => [e.seasonStartYear, e]));
    if (byYear.has(currentSeasonStartYear)) {
      const result: ContractYearEntry[] = [];
      let reachedFa = false;
      for (let offset = 0; offset < horizon; offset++) {
        const yr = currentSeasonStartYear + offset;
        const existing = byYear.get(yr);
        if (existing) {
          const entry: ContractYearEntry = {
            ...existing,
            seasonLabel: formatSeasonLabel(yr),
            salary: offset === 0 && existing.status !== 'UFA' && existing.status !== 'RFA'
              ? player.salary
              : existing.salary,
          };
          result.push(entry);
          if (entry.status === 'UFA' || entry.status === 'RFA') reachedFa = true;
        } else {
          result.push({
            seasonStartYear: yr,
            seasonLabel: formatSeasonLabel(yr),
            salary: 0,
            status: reachedFa ? 'UFA' : 'UFA',
          });
          reachedFa = true;
        }
      }
      return result;
    }
  }

  const raw = player.contract || '';
  const isRookieScale = /\bRS\b|rookie/i.test(raw);
  const isTwoWay = player.isTwoWay || /two-way/i.test(raw);

  // Two-way contract: current year only, RFA next year
  if (isTwoWay) {
    return Array.from({ length: horizon }, (_, offset) => {
      const yr = currentSeasonStartYear + offset;
      return {
        seasonStartYear: yr,
        seasonLabel: formatSeasonLabel(yr),
        salary: offset === 0 ? player.salary : 0,
        status: offset === 0 ? 'two_way' : offset === 1 ? 'RFA' : 'UFA',
      };
    });
  }

  // Determine last contracted season start year
  let lastContractStartYear = currentSeasonStartYear;
  if (player.isExpiring || /\bexp\b/i.test(raw)) {
    lastContractStartYear = currentSeasonStartYear;
  } else {
    // Match explicit year range like "2026-30" or "2025-29" or "2026-31"
    const spanMatch = raw.match(/(20\d{2})\s*[-–]\s*(\d{2,4})/);
    if (spanMatch) {
      const endToken = Number(spanMatch[2]);
      const endCalendarYear = endToken >= 100 ? endToken : twoDigitToFullYear(endToken);
      // e.g. "2026-30" means final season is 2029-30 -> startYear = 2029
      lastContractStartYear = Math.max(currentSeasonStartYear, endCalendarYear - 1);
    } else {
      const yrCountMatch = raw.match(/(\d+)\s*yr/i);
      if (yrCountMatch) {
        const yrs = Math.max(1, Math.min(5, Number(yrCountMatch[1])));
        lastContractStartYear = currentSeasonStartYear + yrs - 1;
      } else {
        lastContractStartYear = currentSeasonStartYear;
      }
    }
  }

  // Parse PO (Player Option) years, e.g. "PO 27-28" or "PO 28-29"
  const poYears = new Set<number>();
  const poMatches = raw.matchAll(/PO\s*(\d{2})\s*[-–]\s*(\d{2})/gi);
  for (const m of poMatches) {
    const startYr = twoDigitToFullYear(Number(m[1]));
    const endCalYr = twoDigitToFullYear(Number(m[2]));
    for (let y = startYr; y < endCalYr; y++) {
      poYears.add(y);
    }
  }

  // Parse TO (Team Option) years, e.g. "TO 27-28", "TO 27-29", "TO 28-30"
  const toYears = new Set<number>();
  const toMatches = raw.matchAll(/TO\s*(\d{2})\s*[-–]\s*(\d{2})/gi);
  for (const m of toMatches) {
    const startYr = twoDigitToFullYear(Number(m[1]));
    const endCalYr = twoDigitToFullYear(Number(m[2]));
    for (let y = startYr; y < endCalYr; y++) {
      toYears.add(y);
    }
  }

  // Annual raise rate
  const raiseRate = isRookieScale ? 0.08 : player.salary >= 25_000_000 || /\bext\b/i.test(raw) ? 0.08 : 0.05;
  const faStatusAfterEnd: ContractYearStatus =
    isRookieScale || (player.age <= 23 && /1R|1st/i.test(player.draft)) ? 'RFA' : 'UFA';

  const entries: ContractYearEntry[] = [];
  for (let offset = 0; offset < horizon; offset++) {
    const yr = currentSeasonStartYear + offset;
    if (yr <= lastContractStartYear) {
      const projectedSal =
        offset === 0
          ? player.salary
          : Math.round((player.salary * Math.pow(1 + raiseRate, offset)) / 10_000) * 10_000;
      let status: ContractYearStatus = 'guaranteed';
      if (offset > 0 && poYears.has(yr)) status = 'PO';
      else if (offset > 0 && toYears.has(yr)) status = 'TO';

      entries.push({
        seasonStartYear: yr,
        seasonLabel: formatSeasonLabel(yr),
        salary: projectedSal,
        status,
        optionDecision: status === 'PO' || status === 'TO' ? 'pending' : undefined,
      });
    } else if (yr === lastContractStartYear + 1) {
      entries.push({
        seasonStartYear: yr,
        seasonLabel: formatSeasonLabel(yr),
        salary: 0,
        status: faStatusAfterEnd,
      });
    } else {
      entries.push({
        seasonStartYear: yr,
        seasonLabel: formatSeasonLabel(yr),
        salary: 0,
        status: 'UFA',
      });
    }
  }

  return entries;
}

/**
 * Formats a clean human-readable contract summary string from a player's ContractYearEntry[].
 */
export function buildContractStringFromSchedule(
  entries: ContractYearEntry[],
  currentSeasonStartYear: number,
  options?: { isExtension?: boolean; hasNtc?: boolean; isRookieScale?: boolean }
): string {
  const active = entries.filter(
    (e) => e.seasonStartYear >= currentSeasonStartYear && e.status !== 'UFA' && e.status !== 'RFA'
  );
  if (active.length === 0) return `${formatSeasonLabel(currentSeasonStartYear)} exp`;

  const firstYr = active[0].seasonStartYear;
  const lastEndTwo = String((active[active.length - 1].seasonStartYear + 1) % 100).padStart(2, '0');
  const span = `${firstYr}-${lastEndTwo}`;

  const tags: string[] = [];
  if (options?.isExtension) tags.push('ext');

  const poEntries = active.filter((e) => e.status === 'PO');
  if (poEntries.length > 0) {
    const pStart = String(poEntries[0].seasonStartYear % 100).padStart(2, '0');
    const pEnd = String((poEntries[poEntries.length - 1].seasonStartYear + 1) % 100).padStart(2, '0');
    tags.push(`PO ${pStart}-${pEnd}`);
  }

  const toEntries = active.filter((e) => e.status === 'TO');
  if (toEntries.length > 0) {
    const tStart = String(toEntries[0].seasonStartYear % 100).padStart(2, '0');
    const tEnd = String((toEntries[toEntries.length - 1].seasonStartYear + 1) % 100).padStart(2, '0');
    tags.push(`TO ${tStart}-${tEnd}`);
  }

  if (options?.hasNtc) tags.push('NTC');

  const prefix = options?.isRookieScale ? `RS (${span})` : `${active.length}yr (${span})`;
  if (active.length === 1) {
    return `${formatSeasonLabel(firstYr)} exp${options?.hasNtc ? ' (NTC)' : ''}`;
  }
  return tags.length > 0 ? `${prefix} [${tags.join(', ')}]` : prefix;
}

export interface MultiYearCapRow {
  player: Player;
  schedule: ContractYearEntry[];
  nextActionBadge: string;
  nextActionTone: 'sky' | 'amber' | 'green' | 'red' | 'muted';
  extensionEligible: boolean;
  hasPendingOption: boolean;
}

export interface MultiYearCapSummary {
  seasonStartYear: number;
  seasonLabel: string;
  projectedSalaryCap: number;
  projectedLuxuryTax: number;
  projectedFirstApron: number;
  projectedSecondApron: number;
  guaranteedPayroll: number;
  poPayroll: number;
  toPayroll: number;
  totalCommittedPayroll: number;
  projectedCapSpace: number; // max(0, cap - guaranteed - po - to)
  guaranteedCapSpace: number; // max(0, cap - guaranteed)
  statusLabel: string;
  statusTone: 'green' | 'sky' | 'amber' | 'red';
}

export interface TeamMultiYearCapSheet {
  seasonYears: number[];
  seasonLabels: string[];
  rows: MultiYearCapRow[];
  summaries: MultiYearCapSummary[];
  eligibleExtensionCount: number;
  pendingNextYearOptionCount: number;
}

export function buildTeamMultiYearCapSheet(
  team: Team,
  cba: CBAConfig,
  currentSeasonStartYear: number,
  capGrowthRatePct = 7,
  horizon = 5
): TeamMultiYearCapSheet {
  const seasonYears = Array.from({ length: horizon }, (_, i) => currentSeasonStartYear + i);
  const seasonLabels = seasonYears.map(formatSeasonLabel);
  const growthFactor = 1 + Math.max(3, Math.min(10, capGrowthRatePct)) / 100;

  const sortedPlayers = [...team.players].sort((a, b) => {
    if (a.isTwoWay !== b.isTwoWay) return a.isTwoWay ? 1 : -1;
    return b.salary - a.salary || b.ovr - a.ovr;
  });

  let eligibleExtensionCount = 0;
  let pendingNextYearOptionCount = 0;

  const rows: MultiYearCapRow[] = sortedPlayers.map((player) => {
    const schedule = parsePlayerContractSchedule(player, currentSeasonStartYear, horizon);
    const extElig = evaluateExtensionEligibility(player, team, cba, currentSeasonStartYear);
    if (extElig.eligible) eligibleExtensionCount += 1;

    const nextYrEntry = schedule[1];
    const hasImmediateOption = nextYrEntry && (nextYrEntry.status === 'PO' || nextYrEntry.status === 'TO');
    const anyOption = schedule.slice(1).find((e) => e.status === 'PO' || e.status === 'TO');
    if (hasImmediateOption) pendingNextYearOptionCount += 1;

    let nextActionBadge = '보장 계약';
    let nextActionTone: MultiYearCapRow['nextActionTone'] = 'sky';

    if (player.isTwoWay) {
      nextActionBadge = '투웨이';
      nextActionTone = 'muted';
    } else if (nextYrEntry?.status === 'TO') {
      nextActionBadge = `TO 결정 대기 (${nextYrEntry.seasonLabel})`;
      nextActionTone = 'green';
    } else if (nextYrEntry?.status === 'PO') {
      nextActionBadge = `PO 결정 대기 (${nextYrEntry.seasonLabel})`;
      nextActionTone = 'amber';
    } else if (nextYrEntry?.status === 'RFA') {
      nextActionBadge = '시즌 후 RFA';
      nextActionTone = 'amber';
    } else if (nextYrEntry?.status === 'UFA') {
      nextActionBadge = '시즌 후 UFA 만료';
      nextActionTone = 'red';
    } else if (anyOption) {
      nextActionBadge = `${anyOption.status} (${anyOption.seasonLabel})`;
      nextActionTone = anyOption.status === 'TO' ? 'green' : 'amber';
    } else if (player.extensionSignedYear === currentSeasonStartYear) {
      nextActionBadge = '연장 체결 완료';
      nextActionTone = 'green';
    }

    return {
      player,
      schedule,
      nextActionBadge,
      nextActionTone,
      extensionEligible: extElig.eligible,
      hasPendingOption: Boolean(anyOption),
    };
  });

  const summaries: MultiYearCapSummary[] = seasonYears.map((yr, idx) => {
    const mult = Math.pow(growthFactor, idx);
    const projectedSalaryCap = Math.round(cba.salaryCap * mult);
    const projectedLuxuryTax = Math.round(cba.luxuryTax * mult);
    const projectedFirstApron = Math.round(cba.firstApron * mult);
    const projectedSecondApron = Math.round(cba.secondApron * mult);

    let guaranteedPayroll =
      idx === 0 ? team.deadCap ?? 0 : getTeamStretchedDeadCapForYear(team, yr).total;
    let poPayroll = 0;
    let toPayroll = 0;

    for (const r of rows) {
      const cell = r.schedule[idx];
      if (!cell || cell.status === 'two_way' || cell.status === 'UFA' || cell.status === 'RFA') continue;
      if (cell.status === 'guaranteed') guaranteedPayroll += cell.salary;
      else if (cell.status === 'PO') poPayroll += cell.salary;
      else if (cell.status === 'TO') toPayroll += cell.salary;
    }

    const totalCommittedPayroll = guaranteedPayroll + poPayroll + toPayroll;
    const projectedCapSpace = Math.max(0, projectedSalaryCap - totalCommittedPayroll);
    const guaranteedCapSpace = Math.max(0, projectedSalaryCap - guaranteedPayroll);

    let statusLabel = '캡 스페이스 여유';
    let statusTone: MultiYearCapSummary['statusTone'] = 'green';
    if (totalCommittedPayroll >= projectedSecondApron) {
      statusLabel = '2nd Apron 초과';
      statusTone = 'red';
    } else if (totalCommittedPayroll >= projectedFirstApron) {
      statusLabel = '1st Apron 구간';
      statusTone = 'amber';
    } else if (totalCommittedPayroll >= projectedLuxuryTax) {
      statusLabel = '사치세 구간';
      statusTone = 'amber';
    } else if (totalCommittedPayroll >= projectedSalaryCap) {
      statusLabel = '오버캡 (비과세)';
      statusTone = 'sky';
    }

    return {
      seasonStartYear: yr,
      seasonLabel: formatSeasonLabel(yr),
      projectedSalaryCap,
      projectedLuxuryTax,
      projectedFirstApron,
      projectedSecondApron,
      guaranteedPayroll,
      poPayroll,
      toPayroll,
      totalCommittedPayroll,
      projectedCapSpace,
      guaranteedCapSpace,
      statusLabel,
      statusTone,
    };
  });

  return {
    seasonYears,
    seasonLabels,
    rows,
    summaries,
    eligibleExtensionCount,
    pendingNextYearOptionCount,
  };
}

export interface ExtensionEligibility {
  eligible: boolean;
  reason?: string;
  kind: ExtensionKind;
  kindLabel: string;
  extensionStartYear: number; // season when new extension salary kicks in
  minYears: number;
  maxYears: number;
  minFirstYearSalary: number;
  maxFirstYearSalary: number;
  recommendedSalary: number;
  annualRaisePct: number; // 0.08
  /** Phase 25: 공식 NBA 연차(YOS) 및 어워드 연동 자격 정보 */
  yos?: number;
  maxCapPct?: 0.25 | 0.30 | 0.35;
  supermaxEligible?: boolean;
  roseRuleEligible?: boolean;
  eligibilityNote?: string | null;
}

/**
 * Evaluates whether a player is eligible for a Rookie Scale Extension or Veteran Extension
 * under 2026-27 NBA CBA rules (actual YOS + Rose Rule 30% + DVPE Supermax 35%).
 */
export function evaluateExtensionEligibility(
  player: Player,
  team: Team,
  cba: CBAConfig,
  currentSeasonStartYear: number
): ExtensionEligibility {
  const yosNow = getPlayerYos(player, currentSeasonStartYear);
  const baseFail = (reason: string): ExtensionEligibility => ({
    eligible: false,
    reason,
    kind: 'veteran_std',
    kindLabel: '대상 아님',
    extensionStartYear: currentSeasonStartYear + 1,
    minYears: 2,
    maxYears: 4,
    minFirstYearSalary: cba.vetMinCapHit,
    maxFirstYearSalary: cba.vetMinCapHit,
    recommendedSalary: cba.vetMinCapHit,
    annualRaisePct: 0.08,
    yos: yosNow,
  });

  if (player.isTwoWay) return baseFail('투웨이 계약 선수는 연장 대상이 아닙니다.');
  if (player.extensionSignedYear === currentSeasonStartYear) {
    return baseFail('이번 시즌 이미 연장 계약을 체결했습니다.');
  }
  if (player.extensionDeclinedYear === currentSeasonStartYear) {
    return baseFail('이번 시즌 연장 협상이 결렬되어 차기 오프시즌에 재협상 가능합니다.');
  }

  const schedule = parsePlayerContractSchedule(player, currentSeasonStartYear, 5);
  const guaranteedYears = schedule.filter((e) => e.status === 'guaranteed');
  const activeYears = schedule.filter(
    (e) => e.status === 'guaranteed' || e.status === 'PO' || e.status === 'TO'
  );
  const isRookieScale = /\bRS\b|rookie/i.test(player.contract) || Boolean(player.rookieMeta);

  // Players with 4+ already-guaranteed years remaining cannot extend yet
  if (guaranteedYears.length >= 3 && !(isRookieScale && player.age <= 24)) {
    return baseFail('잔여 보장 계약 기간이 3년 이상 남아 아직 연장 자격이 없습니다.');
  }

  // Extension kicks in after guaranteed years (replaces final PO or starts after expiring year)
  const lastGuaranteed = guaranteedYears[guaranteedYears.length - 1];
  const extensionStartYear = lastGuaranteed
    ? lastGuaranteed.seasonStartYear + 1
    : currentSeasonStartYear + 1;

  // Projected cap for the extension start year (+7%/yr)
  const yearsUntilStart = Math.max(1, extensionStartYear - currentSeasonStartYear);
  const projectedCap = Math.round(cba.salaryCap * Math.pow(1.07, yearsUntilStart));
  const projectedCba: CBAConfig = { ...cba, salaryCap: projectedCap };
  const yosAtStart = yosNow + yearsUntilStart;

  const maxEval = evaluatePlayerMaxTier({
    player,
    cba: projectedCba,
    currentSeasonStartYear,
    teamId: team.id,
    yosOverride: yosAtStart,
    isResigningWithCurrentTeam: true,
  });

  const fairAav = estimateFairAnnualSalary(player.ovr, player.age, cba);

  // Determine extension type & CBA ceiling
  let kind: ExtensionKind = 'veteran_std';
  let kindLabel = '베테랑 연장 계약 (Veteran Extension)';
  let maxYears = 4;
  let maxFirstYearSalary: number;

  if (isRookieScale && yosNow <= 4 && player.age <= 25) {
    kind = 'rookie_max';
    maxYears = 5;
    const maxPct = maxEval.roseRuleEligible ? 0.30 : 0.25;
    kindLabel = maxEval.roseRuleEligible
      ? '로즈 룰 지정 루키 맥스 연장 (30% Max)'
      : '루키 스케일 맥스 연장 (25% Max)';
    maxFirstYearSalary = Math.round((projectedCap * maxPct) / 100_000) * 100_000;
  } else if (player.ovr >= 86 || maxEval.supermaxEligible) {
    kind = 'veteran_max';
    kindLabel = maxEval.supermaxEligible
      ? `슈퍼맥스 · DVPE 지정 베테랑 연장 (35% · ${yosAtStart}년차)`
      : maxEval.maxCapPct === 0.35
        ? `10년차+ 베테랑 맥스 연장 (35% · ${yosAtStart}년차)`
        : `베테랑 맥스 연장 (${Math.round(maxEval.maxCapPct * 100)}% · ${yosAtStart}년차)`;
    maxYears = maxEval.supermaxEligible ? 5 : activeYears.length >= 2 ? 4 : 5;
    const cba140Rule = Math.round((player.salary * 1.4) / 100_000) * 100_000;
    const maxByTier = Math.round((projectedCap * maxEval.maxCapPct) / 100_000) * 100_000;
    maxFirstYearSalary = Math.max(Math.min(cba140Rule, Math.round((projectedCap * 0.35) / 100_000) * 100_000), maxByTier);
  } else {
    kind = 'veteran_std';
    kindLabel = `베테랑 연장 계약 (140% CBA 룰 · ${yosNow}년차)`;
    maxYears = 4;
    // 2023/2026 CBA Veteran Extension rule: up to 140% of previous salary or 140% of league average (~$19M)
    const leagueAvgEst = Math.round(projectedCap * 0.092);
    const cba140 = Math.max(player.salary * 1.4, leagueAvgEst * 1.4);
    maxFirstYearSalary = Math.round(Math.min(projectedCap * maxEval.maxCapPct, cba140) / 100_000) * 100_000;
  }

  const minFirstYearSalary = Math.max(
    cba.vetMinCapHit,
    Math.min(maxFirstYearSalary, Math.round((Math.min(fairAav * 0.65, maxFirstYearSalary * 0.6)) / 100_000) * 100_000)
  );
  const recommendedSalary = Math.max(
    minFirstYearSalary,
    Math.min(maxFirstYearSalary, Math.round((fairAav * 1.04) / 100_000) * 100_000)
  );

  return {
    eligible: true,
    kind,
    kindLabel,
    extensionStartYear,
    minYears: 2,
    maxYears,
    minFirstYearSalary,
    maxFirstYearSalary,
    recommendedSalary,
    annualRaisePct: 0.08,
    yos: yosNow,
    maxCapPct: maxEval.maxCapPct,
    supermaxEligible: maxEval.supermaxEligible,
    roseRuleEligible: maxEval.roseRuleEligible,
    eligibilityNote: maxEval.criteriaReason,
  };
}

export interface ExtensionEvaluation {
  probability: number; // 0..100
  verdictLabel: string;
  reasons: string[];
  totalValue: number;
  previewSchedule: ContractYearEntry[];
  previewContractString: string;
}

export function evaluateExtensionOffer(
  player: Player,
  team: Team,
  cba: CBAConfig,
  currentSeasonStartYear: number,
  offer: ExtensionOfferInput
): ExtensionEvaluation {
  const elig = evaluateExtensionEligibility(player, team, cba, currentSeasonStartYear);
  const clampedYears = Math.max(elig.minYears, Math.min(elig.maxYears, Math.round(offer.years)));
  const clampedSal = Math.max(
    elig.minFirstYearSalary,
    Math.min(elig.maxFirstYearSalary, Math.round(offer.firstYearSalary))
  );

  const fairAav = estimateFairAnnualSalary(player.ovr, player.age, cba);
  const ratio = clampedSal / Math.max(1_000_000, fairAav);

  let prob = 52;
  const reasons: string[] = [];

  if (ratio >= 1.15) {
    prob += 32;
    reasons.push('시장 가치 대비 매우 후한 제시액 (+32%)');
  } else if (ratio >= 1.03) {
    prob += 20;
    reasons.push('시장 가치를 상회하는 공정한 대우 (+20%)');
  } else if (ratio >= 0.94) {
    prob += 6;
    reasons.push('시장 적정가 부근 제시 (+6%)');
  } else if (ratio >= 0.82) {
    prob -= 18;
    reasons.push('시장 기대치보다 낮은 연봉 — FA 테스트 고려 (-18%)');
  } else {
    prob -= 42;
    reasons.push('심각한 저평가 제안 — 거절 유력 (-42%)');
  }

  // Years & option preferences
  if (clampedYears >= 4 && player.age >= 29) {
    prob += 10;
    reasons.push('베테랑 장기 보장 계약 선호 (+10%)');
  } else if (clampedYears === 2 && player.ovr >= 85 && player.age <= 27) {
    prob -= 8;
    reasons.push('전성기 스타는 장기 보장 계약 선호 (-8%)');
  }

  if (offer.option === 'PO') {
    prob += 9;
    reasons.push('최종 연도 플레이어 옵션(PO) 포함 (+9%)');
  } else if (offer.option === 'TO') {
    prob -= 11;
    reasons.push('팀 옵션(TO) 조건에 에이전트 반발 (-11%)');
  }

  if (offer.hasNtc) {
    prob += 10;
    reasons.push('트레이드 거부권(NTC) 보장 (+10%)');
  }

  // Team competitiveness & morale
  const gp = team.wins + team.losses;
  const winPct = gp >= 6 ? team.wins / gp : 0.5 + (team.teamOvr - 80) * 0.03;
  if (winPct >= 0.58) {
    prob += 7;
    reasons.push('우승 경쟁력 있는 구단 환경 (+7%)');
  } else if (winPct < 0.38 && player.ovr >= 84) {
    prob -= 10;
    reasons.push('하위권 팀 성적에 대한 스타의 우려 (-10%)');
  }

  if (player.roleSatisfaction === 'unhappy' || player.roleSatisfaction === 'trade_request') {
    prob -= 22;
    reasons.push('현재 팀 내 역할 불만족 상태 (-22%)');
  } else if ((player.morale ?? 75) >= 82) {
    prob += 6;
    reasons.push('높은 구단 충성도 및 라커룸 만족도 (+6%)');
  }

  const probability = Math.max(5, Math.min(98, Math.round(prob)));
  const verdictLabel =
    probability >= 85
      ? '타결 매우 유력'
      : probability >= 65
        ? '협상 긍정적'
        : probability >= 45
          ? '반반 (추가 조건 권장)'
          : '거절 위험 높음';

  // Construct preview extended ContractYearEntry[]
  const baseSched = parsePlayerContractSchedule(player, currentSeasonStartYear, 5);
  const keptBeforeExt = baseSched.filter((e) => e.seasonStartYear < elig.extensionStartYear);
  const extEntries: ContractYearEntry[] = [];
  let totalValue = 0;

  for (let i = 0; i < clampedYears; i++) {
    const yr = elig.extensionStartYear + i;
    const sal = Math.round((clampedSal * Math.pow(1 + elig.annualRaisePct, i)) / 10_000) * 10_000;
    totalValue += sal;
    const isLast = i === clampedYears - 1;
    const status: ContractYearStatus =
      isLast && offer.option === 'PO'
        ? 'PO'
        : isLast && offer.option === 'TO'
          ? 'TO'
          : 'guaranteed';
    extEntries.push({
      seasonStartYear: yr,
      seasonLabel: formatSeasonLabel(yr),
      salary: sal,
      status,
      optionDecision: status === 'PO' || status === 'TO' ? 'pending' : undefined,
    });
  }

  const fullSched = [
    ...keptBeforeExt,
    ...extEntries,
    {
      seasonStartYear: elig.extensionStartYear + clampedYears,
      seasonLabel: formatSeasonLabel(elig.extensionStartYear + clampedYears),
      salary: 0,
      status: 'UFA' as const,
    },
  ];

  const previewContractString = buildContractStringFromSchedule(
    fullSched,
    currentSeasonStartYear,
    { isExtension: true, hasNtc: offer.hasNtc }
  );

  return {
    probability,
    verdictLabel,
    reasons,
    totalValue,
    previewSchedule: fullSched,
    previewContractString,
  };
}

export function applyExtensionSigning(params: {
  team: Team;
  playerId: string;
  cba: CBAConfig;
  currentSeasonStartYear: number;
  currentDate: string;
  season: string;
  offer: ExtensionOfferInput;
  roll?: number; // 0..100 for deterministic testing
}): {
  team: Team;
  accepted: boolean;
  evaluation: ExtensionEvaluation;
  summaryMessage: string;
} {
  const nextTeam = structuredClone(params.team);
  const player = nextTeam.players.find((p) => p.id === params.playerId);
  if (!player) {
    throw new Error(`Player ${params.playerId} not found`);
  }

  const elig = evaluateExtensionEligibility(
    player,
    nextTeam,
    params.cba,
    params.currentSeasonStartYear
  );
  const evaluation = evaluateExtensionOffer(
    player,
    nextTeam,
    params.cba,
    params.currentSeasonStartYear,
    params.offer
  );

  const rollVal = params.roll ?? Math.random() * 100;
  const accepted = rollVal < evaluation.probability;

  if (accepted) {
    player.contractYears = evaluation.previewSchedule;
    player.contract = evaluation.previewContractString;
    player.isExpiring = false;
    player.extensionSignedYear = params.currentSeasonStartYear;
    player.tradeRestriction = buildExtensionTradeRestriction(params.currentDate);
    if (elig.kind === 'rookie_max') {
      const avgIncoming = Math.round(
        (player.salary + evaluation.totalValue) / (1 + params.offer.years)
      );
      player.poisonPill = {
        seasonStartYear: params.currentSeasonStartYear,
        outgoingSalary: player.salary,
        incomingSalary: Math.max(player.salary, avgIncoming),
        extensionYears: params.offer.years,
        extensionTotal: evaluation.totalValue,
      };
    }
    player.morale = Math.min(100, (player.morale ?? 78) + 12);
    if (player.roleSatisfaction === 'unhappy' || player.roleSatisfaction === 'trade_request') {
      player.roleSatisfaction = 'happy';
    }
    player.contractHistory = [
      {
        season: params.season,
        date: params.currentDate,
        teamAbbr: nextTeam.abbr,
        type: 'extension',
        summary: `[연장 계약 체결] ${params.offer.years}년 총 ${formatMillionsShort(evaluation.totalValue)} (${evaluation.previewContractString})`,
        annualSalary: params.offer.firstYearSalary,
      },
      ...(player.contractHistory ?? []),
    ];
    return {
      team: nextTeam,
      accepted: true,
      evaluation,
      summaryMessage: `${player.name}과(와) ${params.offer.years}년 총 ${formatMillionsShort(evaluation.totalValue)} 연장 계약을 체결했습니다!`,
    };
  }

  player.extensionDeclinedYear = params.currentSeasonStartYear;
  return {
    team: nextTeam,
    accepted: false,
    evaluation,
    summaryMessage: `${player.name} 측이 연장 제안을 거절하고 향후 FA 시장 평가를 선택했습니다. (수락 확률 ${evaluation.probability}%)`,
  };
}

export interface OptionDecisionItem {
  player: Player;
  optionType: 'TO' | 'PO';
  targetSeasonStartYear: number;
  targetSeasonLabel: string;
  optionSalary: number;
  estimatedMarketValue: number;
  isImmediateNextSeason: boolean;
  /** For PO: estimated probability (0..100) that player opts OUT to test FA */
  poOptOutPct: number;
  recommendationNote: string;
}

export function getTeamOptionDecisions(
  team: Team,
  cba: CBAConfig,
  currentSeasonStartYear: number
): OptionDecisionItem[] {
  const items: OptionDecisionItem[] = [];
  const nextYr = currentSeasonStartYear + 1;

  for (const player of team.players) {
    if (player.isTwoWay) continue;
    const sched = parsePlayerContractSchedule(player, currentSeasonStartYear, 5);
    const firstOpt = sched.slice(1).find((e) => e.status === 'TO' || e.status === 'PO');
    if (!firstOpt || (firstOpt.status !== 'TO' && firstOpt.status !== 'PO')) continue;

    const yearsAhead = firstOpt.seasonStartYear - currentSeasonStartYear;
    const marketVal = estimateFairAnnualSalary(player.ovr, player.age + yearsAhead, cba);
    const valRatio = marketVal / Math.max(1_000_000, firstOpt.salary);

    // For PO: if market value > option salary, player likely opts OUT
    let poOptOutPct = 50;
    if (valRatio >= 1.35) poOptOutPct = 88;
    else if (valRatio >= 1.12) poOptOutPct = 72;
    else if (valRatio >= 0.95) poOptOutPct = 48;
    else if (valRatio >= 0.78) poOptOutPct = 22;
    else poOptOutPct = 8;

    const recommendationNote =
      firstOpt.status === 'TO'
        ? valRatio >= 1.05
          ? `시장 가치(${formatMillionsShort(marketVal)}) 대비 가성비 우수 — 팀 옵션 실행 추천`
          : `시장 가치(${formatMillionsShort(marketVal)}) 대비 고연봉 — 거절 후 캡 확보 고려`
        : poOptOutPct >= 65
          ? `시장 가치(${formatMillionsShort(marketVal)})가 옵션 연봉 상회 — 옵트아웃 후 장기 재계약 희망 유력`
          : `옵션 연봉이 시장 가치(${formatMillionsShort(marketVal)})보다 유리 — 옵트인 잔류 유력`;

    items.push({
      player,
      optionType: firstOpt.status,
      targetSeasonStartYear: firstOpt.seasonStartYear,
      targetSeasonLabel: firstOpt.seasonLabel,
      optionSalary: firstOpt.salary,
      estimatedMarketValue: marketVal,
      isImmediateNextSeason: firstOpt.seasonStartYear === nextYr,
      poOptOutPct,
      recommendationNote,
    });
  }

  return items.sort((a, b) => {
    if (a.targetSeasonStartYear !== b.targetSeasonStartYear) {
      return a.targetSeasonStartYear - b.targetSeasonStartYear;
    }
    return b.optionSalary - a.optionSalary;
  });
}

export function resolveTeamOptionDecision(params: {
  team: Team;
  playerId: string;
  targetSeasonStartYear: number;
  decision: 'exercised' | 'declined';
  currentSeasonStartYear: number;
  currentDate: string;
  season: string;
}): { team: Team; message: string } {
  const nextTeam = structuredClone(params.team);
  const player = nextTeam.players.find((p) => p.id === params.playerId);
  if (!player) throw new Error(`Player ${params.playerId} not found`);

  const sched = parsePlayerContractSchedule(player, params.currentSeasonStartYear, 5);
  const idx = sched.findIndex(
    (e) => e.seasonStartYear === params.targetSeasonStartYear && e.status === 'TO'
  );
  if (idx < 0) {
    return { team: nextTeam, message: '해당 시즌 팀 옵션이 존재하지 않습니다.' };
  }

  const target = sched[idx];
  const isRookieScale = /\bRS\b|rookie/i.test(player.contract);

  if (params.decision === 'exercised') {
    sched[idx] = { ...target, status: 'guaranteed', optionDecision: 'exercised' };
    player.contractYears = sched;
    player.contract = buildContractStringFromSchedule(sched, params.currentSeasonStartYear, {
      isRookieScale,
      hasNtc: /\bNTC\b/i.test(player.contract),
    });
    player.contractHistory = [
      {
        season: params.season,
        date: params.currentDate,
        teamAbbr: nextTeam.abbr,
        type: 'option',
        summary: `[팀 옵션 실행] ${target.seasonLabel} 시즌 ${formatMillionsShort(target.salary)} 보장 확정`,
        annualSalary: target.salary,
      },
      ...(player.contractHistory ?? []),
    ];
    return {
      team: nextTeam,
      message: `${player.name}의 ${target.seasonLabel} 팀 옵션(${formatMillionsShort(target.salary)})을 실행해 잔류를 확정했습니다.`,
    };
  }

  // Declined: truncate from targetSeasonStartYear onward -> becomes UFA
  const truncated = sched.map((e) =>
    e.seasonStartYear >= params.targetSeasonStartYear
      ? { ...e, salary: 0, status: 'UFA' as const, optionDecision: 'declined' as const }
      : e
  );
  player.contractYears = truncated;
  if (params.targetSeasonStartYear === params.currentSeasonStartYear + 1) {
    player.isExpiring = true;
  }
  player.contract = buildContractStringFromSchedule(truncated, params.currentSeasonStartYear, {
    hasNtc: /\bNTC\b/i.test(player.contract),
  });
  player.contractHistory = [
    {
      season: params.season,
      date: params.currentDate,
      teamAbbr: nextTeam.abbr,
      type: 'option',
      summary: `[팀 옵션 거절] ${target.seasonLabel} 시즌 ${formatMillionsShort(target.salary)} 거절 → FA 전환`,
      annualSalary: 0,
    },
    ...(player.contractHistory ?? []),
  ];
  return {
    team: nextTeam,
    message: `${player.name}의 ${target.seasonLabel} 팀 옵션(${formatMillionsShort(target.salary)})을 거절했습니다. 해당 시즌 캡 스페이스가 확보됩니다.`,
  };
}

export function resolvePlayerOptionDecision(params: {
  team: Team;
  playerId: string;
  targetSeasonStartYear: number;
  cba: CBAConfig;
  currentSeasonStartYear: number;
  currentDate: string;
  season: string;
  roll?: number;
}): { team: Team; optedIn: boolean; message: string } {
  const nextTeam = structuredClone(params.team);
  const player = nextTeam.players.find((p) => p.id === params.playerId);
  if (!player) throw new Error(`Player ${params.playerId} not found`);

  const sched = parsePlayerContractSchedule(player, params.currentSeasonStartYear, 5);
  const idx = sched.findIndex(
    (e) => e.seasonStartYear === params.targetSeasonStartYear && e.status === 'PO'
  );
  if (idx < 0) {
    return { team: nextTeam, optedIn: true, message: '해당 시즌 플레이어 옵션이 존재하지 않습니다.' };
  }

  const target = sched[idx];
  const yearsAhead = target.seasonStartYear - params.currentSeasonStartYear;
  const marketVal = estimateFairAnnualSalary(player.ovr, player.age + yearsAhead, params.cba);
  const valRatio = marketVal / Math.max(1_000_000, target.salary);

  let optOutPct = 50;
  if (valRatio >= 1.35) optOutPct = 88;
  else if (valRatio >= 1.12) optOutPct = 72;
  else if (valRatio >= 0.95) optOutPct = 48;
  else if (valRatio >= 0.78) optOutPct = 22;
  else optOutPct = 8;

  const rollVal = params.roll ?? Math.random() * 100;
  const optedOut = rollVal < optOutPct;

  if (!optedOut) {
    sched[idx] = { ...target, status: 'guaranteed', optionDecision: 'exercised' };
    player.contractYears = sched;
    player.contract = buildContractStringFromSchedule(sched, params.currentSeasonStartYear, {
      hasNtc: /\bNTC\b/i.test(player.contract),
    });
    player.contractHistory = [
      {
        season: params.season,
        date: params.currentDate,
        teamAbbr: nextTeam.abbr,
        type: 'option',
        summary: `[플레이어 옵션 옵트인] ${target.seasonLabel} 시즌 ${formatMillionsShort(target.salary)} 잔류 결정`,
        annualSalary: target.salary,
      },
      ...(player.contractHistory ?? []),
    ];
    return {
      team: nextTeam,
      optedIn: true,
      message: `${player.name}이(가) ${target.seasonLabel} 플레이어 옵션(${formatMillionsShort(target.salary)}) 옵트인(잔류)을 선언했습니다.`,
    };
  }

  // Opted OUT -> becomes UFA
  const truncated = sched.map((e) =>
    e.seasonStartYear >= params.targetSeasonStartYear
      ? { ...e, salary: 0, status: 'UFA' as const, optionDecision: 'declined' as const }
      : e
  );
  player.contractYears = truncated;
  if (params.targetSeasonStartYear === params.currentSeasonStartYear + 1) {
    player.isExpiring = true;
  }
  player.contract = buildContractStringFromSchedule(truncated, params.currentSeasonStartYear, {
    hasNtc: /\bNTC\b/i.test(player.contract),
  });
  player.contractHistory = [
    {
      season: params.season,
      date: params.currentDate,
      teamAbbr: nextTeam.abbr,
      type: 'option',
      summary: `[플레이어 옵션 옵트아웃] ${target.seasonLabel} ${formatMillionsShort(target.salary)} 포기 → FA 시장 진출`,
      annualSalary: 0,
    },
    ...(player.contractHistory ?? []),
  ];
  return {
    team: nextTeam,
    optedIn: false,
    message: `${player.name}이(가) ${target.seasonLabel} 플레이어 옵션(${formatMillionsShort(target.salary)})을 포기(옵트아웃)하고 FA 시장에 진출합니다!`,
  };
}

/**
 * Used during `rolloverToNextSeason` to accurately resolve multi-year schedules,
 * signed extensions, and any unresolved TO/PO options for `nextYearStart`.
 */
export function resolveContractOnSeasonRollover(
  player: Player,
  nextYearStart: number,
  newCba: CBAConfig
): {
  becomesFreeAgent: boolean;
  nextSalary: number;
  nextIsExpiring: boolean;
  nextContract: string;
  nextContractYears: ContractYearEntry[];
} {
  if (player.isTwoWay) {
    return {
      becomesFreeAgent: false,
      nextSalary: newCba.twoWaySalary,
      nextIsExpiring: true,
      nextContract: `Two-Way (${formatSeasonLabel(nextYearStart)})`,
      nextContractYears: [
        {
          seasonStartYear: nextYearStart,
          seasonLabel: formatSeasonLabel(nextYearStart),
          salary: newCba.twoWaySalary,
          status: 'two_way',
        },
      ],
    };
  }

  const prevYearStart = nextYearStart - 1;
  const sched = parsePlayerContractSchedule(player, prevYearStart, 6);
  const nextEntry = sched.find((e) => e.seasonStartYear === nextYearStart);

  if (!nextEntry || nextEntry.status === 'UFA' || nextEntry.status === 'RFA' || player.isExpiring) {
    return {
      becomesFreeAgent: true,
      nextSalary: 0,
      nextIsExpiring: true,
      nextContract: player.contract,
      nextContractYears: [],
    };
  }

  // Auto-resolve unresolved PO or TO on rollover
  const marketVal = estimateFairAnnualSalary(player.ovr, player.age + 1, newCba);
  if (nextEntry.status === 'PO' && nextEntry.optionDecision !== 'exercised') {
    // Player opts out if market value significantly exceeds PO salary
    if (marketVal > nextEntry.salary * 1.15) {
      return {
        becomesFreeAgent: true,
        nextSalary: 0,
        nextIsExpiring: true,
        nextContract: player.contract,
        nextContractYears: [],
      };
    }
  }
  if (nextEntry.status === 'TO' && nextEntry.optionDecision !== 'exercised') {
    // AI / default team declines overpriced TO unless rookie scale or good value
    const isRookie = /\bRS\b|rookie/i.test(player.contract);
    if (!isRookie && nextEntry.salary > marketVal * 1.35 && player.ovr < 78) {
      return {
        becomesFreeAgent: true,
        nextSalary: 0,
        nextIsExpiring: true,
        nextContract: player.contract,
        nextContractYears: [],
      };
    }
  }

  const forwardSched = sched
    .filter((e) => e.seasonStartYear >= nextYearStart)
    .map((e, i) =>
      i === 0 ? { ...e, status: 'guaranteed' as const, optionDecision: undefined } : e
    );

  const afterNext = forwardSched[1];
  const nextIsExpiring = !afterNext || afterNext.status === 'UFA' || afterNext.status === 'RFA';
  const nextContract = buildContractStringFromSchedule(forwardSched, nextYearStart, {
    isRookieScale: /\bRS\b|rookie/i.test(player.contract),
    hasNtc: /\bNTC\b/i.test(player.contract),
  });

  return {
    becomesFreeAgent: false,
    nextSalary: nextEntry.salary,
    nextIsExpiring,
    nextContract,
    nextContractYears: forwardSched,
  };
}
