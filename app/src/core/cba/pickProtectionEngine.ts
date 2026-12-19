/**
 * Phase 25 · 2028+ 드래프트 픽 보호(Protection) & 픽 스왑(Swap) 일반화 엔진
 *
 * - 트레이드 시 1라운드 픽에 비보호 / Top-4 / Top-10 / 로터리(1~14) 보호 또는 픽 스왑 권리 부여
 * - 스텝이언 룰 정밀 판정 (스왑은 1R 픽 유지이므로 합법 · 보호 픽 이월 연도 중첩 검증)
 * - 송출/수령 구단 전력 대비 보호·스왑 가치 정밀 산정
 * - 드래프트 로터리 당일: 2nd Apron 30순위 강등 → 보호 판정/이월(또는 2R 전환) → 스왑 권리 행사 일괄 해석
 */
import type {
  DraftPickSlot,
  PickProtectionType,
  StructuredPickObligation,
  Team,
} from '../../types/game';
import { getTeamCbaHistory } from './cbaRulesEngine';

export interface PickProtectionMeta {
  type: PickProtectionType;
  label: string;
  shortLabel: string;
  protectedMax: number; // 0 = unprotected, 4 = 1..4, 10 = 1..10, 14 = 1..14
  nextRollover: PickProtectionType | 'convert_2r' | null;
  rolloverDesc: string;
}

export const PICK_PROTECTION_META: Record<PickProtectionType, PickProtectionMeta> = {
  unprotected: {
    type: 'unprotected',
    label: '비보호 (Unprotected)',
    shortLabel: '비보호',
    protectedMax: 0,
    nextRollover: null,
    rolloverDesc: '조건 없이 즉시 이관',
  },
  top4: {
    type: 'top4',
    label: 'Top-4 보호 (1~4순위)',
    shortLabel: 'Top-4 보호',
    protectedMax: 4,
    nextRollover: 'top4',
    rolloverDesc: '1~4순위 시 유지 → 차년도 Top-4 보호 → 미이관 시 2R 전환',
  },
  top10: {
    type: 'top10',
    label: 'Top-10 보호 (1~10순위)',
    shortLabel: 'Top-10 보호',
    protectedMax: 10,
    nextRollover: 'top4',
    rolloverDesc: '1~10순위 시 유지 → 차년도 Top-4 보호 → 미이관 시 2R 전환',
  },
  lottery: {
    type: 'lottery',
    label: '로터리 보호 (1~14순위)',
    shortLabel: '로터리 보호',
    protectedMax: 14,
    nextRollover: 'top10',
    rolloverDesc: '1~14순위 시 유지 → 차년도 Top-10 보호 → 미이관 시 2R 전환',
  },
};

export function getProtectedMaxPick(protection: PickProtectionType): number {
  return PICK_PROTECTION_META[protection]?.protectedMax ?? 0;
}

export function formatPickTransferLabel(pk: {
  year: string;
  round: '1R' | '2R';
  fromTeamId?: string;
  protection?: PickProtectionType;
  isSwap?: boolean;
}): string {
  const base = `${pk.year} ${pk.round}`;
  if (pk.round === '2R') return base;
  if (pk.isSwap) return `${base} 스왑 권리`;
  if (pk.protection && pk.protection !== 'unprotected') {
    return `${base} (${PICK_PROTECTION_META[pk.protection].shortLabel})`;
  }
  return base;
}

/** 트레이드 체결 시 구조화된 픽 의무/스왑 객체 생성 */
export function createStructuredPickObligation(params: {
  year: number;
  round: '1R' | '2R';
  originTeamId: string;
  recipientTeamId: string;
  protection?: PickProtectionType;
  isSwap?: boolean;
  date?: string;
}): StructuredPickObligation {
  const { year, round, originTeamId, recipientTeamId, date } = params;
  const kind: 'conveyance' | 'swap' = round === '1R' && params.isSwap ? 'swap' : 'conveyance';
  const protection: PickProtectionType =
    kind === 'swap' || round === '2R' ? 'unprotected' : (params.protection ?? 'unprotected');
  const meta = PICK_PROTECTION_META[protection];
  const hasRollover = kind === 'conveyance' && round === '1R' && protection !== 'unprotected' && meta.nextRollover;

  return {
    id: `ob-${year}-${round}-${kind}-${originTeamId}-${recipientTeamId}-${Math.floor(Math.random() * 100000)}`,
    kind,
    year,
    round,
    originTeamId,
    recipientTeamId,
    protection,
    rolloverToYear: hasRollover ? year + 1 : undefined,
    rolloverProtection: hasRollover ? (meta.nextRollover ?? undefined) : undefined,
    createdDate: date,
    note:
      kind === 'swap'
        ? `${recipientTeamId}이(가) ${originTeamId}과 ${year} 1R 더 유리한 픽 스왑 가능`
        : protection !== 'unprotected'
          ? `${meta.shortLabel} (${meta.rolloverDesc})`
          : undefined,
  };
}

/** 구단의 예상 로터리/플레이오프 위치 지표 (0 = 최하위 탱킹, 1 = 최상위 우승후보) */
function estimateTeamStrengthIndex(team?: Team): number {
  if (!team) return 0.5;
  const gp = (team.wins ?? 0) + (team.losses ?? 0);
  const ovrIdx = Math.max(0, Math.min(1, ((team.teamOvr ?? 78) - 71) / 17));
  if (gp >= 15) {
    const winIdx = Math.max(0, Math.min(1, team.wins / gp));
    return winIdx * 0.65 + ovrIdx * 0.35;
  }
  const dirBoost = team.gm.direction.includes('Contender')
    ? 0.12
    : team.gm.direction.includes('Rebuilder')
      ? -0.14
      : 0;
  return Math.max(0.08, Math.min(0.95, ovrIdx + dirBoost));
}

/**
 * 1라운드 픽의 보호 조건 · 스왑 여부 · 송출/수령 구단 전력에 따른 현실 가치 배수 산정.
 *  - 약팀의 비보호 1R = 1.30x+ (최고가치)
 *  - 약팀의 로터리 보호 1R = 이관 실패 가능성 높아 0.58x~0.72x로 대폭 할인
 *  - 픽 스왑 = 송출 팀이 수령 팀보다 약할수록 가치 상승(최대 0.58x), 반대면 0.18x
 */
export function computePickValueMultiplier(params: {
  round: '1R' | '2R';
  protection?: PickProtectionType;
  isSwap?: boolean;
  senderTeam?: Team;
  receiverTeam?: Team;
}): number {
  const { round, protection = 'unprotected', isSwap = false, senderTeam, receiverTeam } = params;
  if (round === '2R') return 1.0;

  const senderStr = estimateTeamStrengthIndex(senderTeam);
  const receiverStr = estimateTeamStrengthIndex(receiverTeam);

  if (isSwap) {
    // 수령 팀이 강팀이고 송출 팀이 약팀일수록 스왑 업사이드가 큼
    const advantage = receiverStr - senderStr; // -0.8 .. +0.8
    return Math.round(Math.max(0.18, Math.min(0.62, 0.34 + advantage * 0.36)) * 100) / 100;
  }

  // 비보호 1R 기본 전력 보정: 약팀 픽(senderStr=0.2) 1.24x, 강팀 픽(senderStr=0.8) 0.84x
  const slotQuality = 1.36 - senderStr * 0.65;

  if (protection === 'unprotected') {
    return Math.round(Math.max(0.76, Math.min(1.36, slotQuality)) * 100) / 100;
  }
  if (protection === 'top4') {
    // 강팀이면 Top-4 걸릴 확률 낮아 할인 적음(0.94), 약팀이면 Top-4 걸릴 확률 커 할인 큼(0.76)
    const protFactor = 0.72 + senderStr * 0.24;
    return Math.round(Math.max(0.62, Math.min(1.1, slotQuality * protFactor)) * 100) / 100;
  }
  if (protection === 'top10') {
    const protFactor = 0.58 + senderStr * 0.3;
    return Math.round(Math.max(0.5, Math.min(0.98, slotQuality * protFactor)) * 100) / 100;
  }
  // lottery (1~14)
  const protFactor = 0.46 + senderStr * 0.36;
  return Math.round(Math.max(0.42, Math.min(0.9, slotQuality * protFactor)) * 100) / 100;
}

/**
 * 2nd Apron 5년 중 3회 초과 제재: 동결·강등 확정된 자팀 1라운드 픽을 1라운드 최하위(#30)로 이동.
 */
export function applySecondApronPickDrops(params: {
  slots: DraftPickSlot[];
  teams: Team[];
  draftYear: number;
}): { slots: DraftPickSlot[]; logs: string[] } {
  const { teams, draftYear } = params;
  const logs: string[] = [];
  const r1 = params.slots.filter((s) => s.round === 1).map((s) => ({ ...s }));
  const r2 = params.slots.filter((s) => s.round === 2).map((s) => ({ ...s }));

  const penalizedIds = new Set<string>();
  for (const t of teams) {
    const hist = getTeamCbaHistory(t);
    const hit = (hist.frozenFirstRoundPicks ?? []).find(
      (f) => f.year === draftYear && f.movedToEndOfFirstRound
    );
    if (hit) penalizedIds.add(t.id);
  }

  if (penalizedIds.size === 0) {
    return { slots: [...r1, ...r2], logs };
  }

  const normalSlots: DraftPickSlot[] = [];
  const droppedSlots: DraftPickSlot[] = [];
  for (const slot of r1) {
    if (penalizedIds.has(slot.originalTeamId)) {
      droppedSlots.push({
        ...slot,
        viaNote: slot.viaNote
          ? `${slot.viaNote} · 2nd Apron 누적 제재(#${r1.length} 강등)`
          : `2nd Apron 5년 중 3회 초과 제재 (1R 최하위 강등)`,
      });
      logs.push(
        `🚨 [2nd Apron 픽 강등] ${slot.originalTeamId} ${draftYear}년 1R (기존 #${slot.pickNumber}) → 1라운드 최하위(#${r1.length})로 강등!`
      );
    } else {
      normalSlots.push(slot);
    }
  }

  const reorderedR1 = [...normalSlots, ...droppedSlots].map((s, idx) => ({
    ...s,
    pickNumber: idx + 1,
  }));

  return { slots: [...reorderedR1, ...r2], logs };
}

/**
 * 2027년 이후 모든 드래프트에서 구조화된 픽 보호(이관/이월/2R전환)와 픽 스왑 권리를 해석한다.
 */
export function resolveStructuredPickObligations(params: {
  slots: DraftPickSlot[];
  teams: Team[];
  draftYear: number;
}): {
  slots: DraftPickSlot[];
  rolloverObligations: StructuredPickObligation[];
  logs: string[];
  resolvedIds: string[];
} {
  const slots = params.slots.map((s) => ({ ...s }));
  const validIds = new Set(params.teams.map((t) => t.id));
  const abbrMap = new Map(params.teams.map((t) => [t.id, t.abbr]));
  const logs: string[] = [];
  const rolloverObligations: StructuredPickObligation[] = [];
  const resolvedIds: string[] = [];

  // 모든 팀에 저장된 해당 연도 의무 수집
  const yearObs: StructuredPickObligation[] = [];
  for (const t of params.teams) {
    for (const ob of t.picks.obligations ?? []) {
      if (ob.year === params.draftYear) {
        yearObs.push(ob);
      }
    }
  }

  // 1단계: Conveyance (일반/보호 픽 이관 및 보호 발동 시 이월)
  for (const ob of yearObs.filter((o) => o.kind === 'conveyance')) {
    if (!validIds.has(ob.originTeamId) || !validIds.has(ob.recipientTeamId)) continue;
    const roundNum = ob.round === '1R' ? 1 : 2;
    const slot = slots.find((s) => s.round === roundNum && s.originalTeamId === ob.originTeamId);
    if (!slot) continue;

    resolvedIds.push(ob.id);
    const origAbbr = abbrMap.get(ob.originTeamId) ?? ob.originTeamId;
    const recipAbbr = abbrMap.get(ob.recipientTeamId) ?? ob.recipientTeamId;
    const protMax = roundNum === 1 ? getProtectedMaxPick(ob.protection) : 0;

    if (protMax > 0 && slot.pickNumber <= protMax) {
      // 보호 발동! 원소속 유지 + 이월 또는 2R 전환
      const meta = PICK_PROTECTION_META[ob.protection];
      slot.ownerTeamId = ob.originTeamId;
      slot.viaNote = `${meta.shortLabel} 발동 (#${slot.pickNumber} 원소속 유지)`;

      if (ob.rolloverToYear && ob.rolloverProtection) {
        if (ob.rolloverProtection === 'convert_2r') {
          const nextOb: StructuredPickObligation = {
            id: `${ob.id}-conv2r-${ob.rolloverToYear}`,
            kind: 'conveyance',
            year: ob.rolloverToYear,
            round: '2R',
            originTeamId: ob.originTeamId,
            recipientTeamId: ob.recipientTeamId,
            protection: 'unprotected',
            note: `${ob.year} 1R 보호 미이관 → ${ob.rolloverToYear} 2R 전환`,
          };
          rolloverObligations.push(nextOb);
          logs.push(
            `🛡️ [픽 보호 발동] ${origAbbr} ${ob.year} 1R #${slot.pickNumber} (${meta.shortLabel}) → ${origAbbr} 유지 · ${recipAbbr}행 ${ob.rolloverToYear} 2R로 전환`
          );
        } else {
          const nextMeta = PICK_PROTECTION_META[ob.rolloverProtection];
          const nextOb: StructuredPickObligation = {
            id: `${ob.id}-roll-${ob.rolloverToYear}`,
            kind: 'conveyance',
            year: ob.rolloverToYear,
            round: '1R',
            originTeamId: ob.originTeamId,
            recipientTeamId: ob.recipientTeamId,
            protection: ob.rolloverProtection,
            rolloverToYear: ob.rolloverToYear + 1,
            rolloverProtection: 'convert_2r',
            note: `${ob.year} 1R 보호 이월 (${nextMeta.shortLabel} → 미이관 시 2R 전환)`,
          };
          rolloverObligations.push(nextOb);
          logs.push(
            `🛡️ [픽 보호 발동] ${origAbbr} ${ob.year} 1R #${slot.pickNumber} (${meta.shortLabel}) → ${origAbbr} 유지 · ${ob.rolloverToYear} ${nextMeta.shortLabel}로 이월`
          );
        }
      } else {
        logs.push(
          `🛡️ [픽 보호 발동] ${origAbbr} ${ob.year} 1R #${slot.pickNumber} (${meta.shortLabel}) → ${origAbbr} 유지`
        );
      }
    } else {
      // 보호 미발동 → 픽 이관 완료
      slot.ownerTeamId = ob.recipientTeamId;
      const protSuffix = ob.protection !== 'unprotected' ? ` (${PICK_PROTECTION_META[ob.protection].shortLabel} 해제)` : '';
      slot.viaNote = `트레이드 이관 from ${origAbbr}${protSuffix}`;
      logs.push(
        `📦 [픽 이관] ${origAbbr} ${ob.year} ${ob.round} #${slot.pickNumber}${protSuffix} → ${recipAbbr} 귀속`
      );
    }
  }

  // 2단계: Swap (스왑 권리 행사 — 수령 팀이 두 픽 중 더 유리한 순위 선택)
  for (const ob of yearObs.filter((o) => o.kind === 'swap')) {
    if (!validIds.has(ob.originTeamId) || !validIds.has(ob.recipientTeamId)) continue;
    const roundNum = ob.round === '1R' ? 1 : 2;
    // 원소속 팀이 소유한 슬롯과 수령 팀이 소유한 슬롯 중 각각 최선의 슬롯 비교
    const originSlot = slots
      .filter((s) => s.round === roundNum && s.ownerTeamId === ob.originTeamId)
      .sort((a, b) => a.pickNumber - b.pickNumber)[0];
    const recipSlot = slots
      .filter((s) => s.round === roundNum && s.ownerTeamId === ob.recipientTeamId)
      .sort((a, b) => a.pickNumber - b.pickNumber)[0];

    resolvedIds.push(ob.id);
    const origAbbr = abbrMap.get(ob.originTeamId) ?? ob.originTeamId;
    const recipAbbr = abbrMap.get(ob.recipientTeamId) ?? ob.recipientTeamId;

    if (originSlot && recipSlot && originSlot.pickNumber < recipSlot.pickNumber) {
      originSlot.ownerTeamId = ob.recipientTeamId;
      originSlot.viaNote = `스왑 권리 행사 (from ${origAbbr} #${originSlot.pickNumber} ↔ ${recipAbbr} #${recipSlot.pickNumber})`;
      recipSlot.ownerTeamId = ob.originTeamId;
      recipSlot.viaNote = `스왑 결과 수령 (from ${recipAbbr} #${recipSlot.pickNumber})`;
      logs.push(
        `🔄 [픽 스왑 행사] ${recipAbbr}이(가) ${origAbbr} #${originSlot.pickNumber}로 스왑 성공 (${origAbbr} → #${recipSlot.pickNumber})`
      );
    } else {
      logs.push(
        `➖ [픽 스왑 미행사] ${recipAbbr}의 ${ob.year} ${ob.round} 픽이 더 유리해 ${origAbbr} 스왑 권리 미행사`
      );
    }
  }

  return { slots, rolloverObligations, logs, resolvedIds };
}

/** 롤오버로 이월된 보호 의무를 해당 원소속 팀의 picks.obligations 및 표시 문자열에 반영 */
export function applyRolloverObligationsToTeams(
  teams: Team[],
  rolloverObligations: StructuredPickObligation[],
  resolvedIds: string[]
): Team[] {
  if (rolloverObligations.length === 0 && resolvedIds.length === 0) return teams;
  const resolvedSet = new Set(resolvedIds);
  const byOrigin = new Map<string, StructuredPickObligation[]>();
  for (const ob of rolloverObligations) {
    const list = byOrigin.get(ob.originTeamId) ?? [];
    list.push(ob);
    byOrigin.set(ob.originTeamId, list);
  }
  const abbrMap = new Map(teams.map((t) => [t.id, t.abbr]));

  return teams.map((t) => {
    const existing = (t.picks.obligations ?? []).filter((o) => !resolvedSet.has(o.id));
    const added = byOrigin.get(t.id) ?? [];
    const nextObs = [...existing, ...added];

    const firstRound = { ...t.picks.firstRound };
    const secondRound = { ...t.picks.secondRound };
    for (const ob of added) {
      const yr = String(ob.year);
      const recipAbbr = abbrMap.get(ob.recipientTeamId) ?? ob.recipientTeamId;
      if (ob.round === '1R') {
        const protLabel = PICK_PROTECTION_META[ob.protection].shortLabel;
        firstRound[yr] = `To ${recipAbbr} (${protLabel} 이월)`;
      } else {
        secondRound[yr] = `To ${recipAbbr} (1R 보호 전환)`;
      }
    }

    return {
      ...t,
      picks: {
        ...t.picks,
        firstRound,
        secondRound,
        obligations: nextObs,
      },
    };
  });
}
