import type {
  FaRolePromise,
  LockerRoomState,
  Player,
  PlayerSeasonStats,
  RolePromiseAuditItem,
  RolePromiseStatus,
  Team,
} from '../../types/game';
import { computeRoleSatisfaction, getEffectiveStarterSet, rebuildGmReputation } from '../ai/narrativeEngine';

export type RolePromiseResolutionAction = 'promote_starter' | 'renegotiate_role' | 'firm_stance';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const ROLE_PROMISE_META: Record<
  FaRolePromise,
  {
    label: string;
    targetMpgMin: number;
    targetMpgLabel: string;
    requiresStarter: boolean;
    nextLowerRole: FaRolePromise;
  }
> = {
  starter: {
    label: '확고한 주전 보장',
    targetMpgMin: 27,
    targetMpgLabel: '27+ MPG · 선발 65%+',
    requiresStarter: true,
    nextLowerRole: 'sixth_man',
  },
  sixth_man: {
    label: '핵심 식스맨 (24+ MPG)',
    targetMpgMin: 21,
    targetMpgLabel: '21+ MPG · 벤치 핵심',
    requiresStarter: false,
    nextLowerRole: 'rotation',
  },
  rotation: {
    label: '안정적 로테이션 (15+ MPG)',
    targetMpgMin: 14,
    targetMpgLabel: '14+ MPG · 9~10인 로테이션',
    requiresStarter: false,
    nextLowerRole: 'mentor',
  },
  mentor: {
    label: '베테랑 멘토 & 라커룸 리더',
    targetMpgMin: 6,
    targetMpgLabel: '출전 무관 · 라커룸 멘토링',
    requiresStarter: false,
    nextLowerRole: 'mentor',
  },
};

export function mapRolePromiseToExpectation(role: FaRolePromise): NonNullable<Player['roleExpectation']> {
  if (role === 'starter') return 'starter';
  if (role === 'sixth_man') return 'sixth_man';
  return 'rotation';
}

function evaluateSinglePromise(
  player: Player,
  promisedRole: FaRolePromise,
  isExplicitFaPromise: boolean,
  isCurrentStarter: boolean,
  stat: PlayerSeasonStats | undefined
): RolePromiseAuditItem {
  const meta = ROLE_PROMISE_META[promisedRole];
  const gp = stat?.gp ?? 0;
  const actualMpg = gp > 0 ? round1((stat?.min ?? 0) / gp) : 0;
  const actualStarts = stat?.starts ?? (gp > 0 && isCurrentStarter ? gp : 0);
  const startsPct = gp > 0 ? Math.round((actualStarts / gp) * 100) : isCurrentStarter ? 100 : 0;

  let status: RolePromiseStatus = 'fulfilled';
  let moraleImpact = 0;
  let tradeRequestRiskPct = 4;
  let summaryNote = '';

  if (player.injury && player.injury.gamesOut > 0) {
    status = 'fulfilled';
    moraleImpact = 0;
    tradeRequestRiskPct = 5;
    summaryNote = `부상 재활 중(${player.injury.injury}) — 복귀 후 역할 이행 재평가 예정`;
  } else if (promisedRole === 'starter') {
    const starterFail = !isCurrentStarter || (gp >= 4 && startsPct < 55);
    const mpgShort = gp >= 4 && actualMpg < 24;
    if (starterFail || (gp >= 4 && actualMpg < 21)) {
      status = 'breached';
      moraleImpact = isExplicitFaPromise ? -12 : -7;
      tradeRequestRiskPct = isExplicitFaPromise ? 48 : 28;
      summaryNote = !isCurrentStarter
        ? '주전 라인업에서 제외되어 FA 계약 시 약속된 주전 보장 조건을 위반했습니다.'
        : `선발 비율(${startsPct}%) 또는 출전 시간(${actualMpg}분)이 주전 기준(27분+)에 크게 못 미칩니다.`;
    } else if (mpgShort || (gp >= 4 && startsPct < 70)) {
      status = 'borderline';
      moraleImpact = -3;
      tradeRequestRiskPct = 18;
      summaryNote = `주전 출전 중이나 평균 ${actualMpg}분으로 기대치(27+분)에 소폭 부족합니다.`;
    } else {
      status = 'fulfilled';
      moraleImpact = isExplicitFaPromise ? 4 : 2;
      tradeRequestRiskPct = 3;
      summaryNote =
        gp > 0
          ? `선발 ${startsPct}% · 평균 ${actualMpg}분으로 주전 약속이 충실히 이행되고 있습니다.`
          : '개막전 주전 라인업에 정상 배치되어 약속을 이행 중입니다.';
    }
  } else if (promisedRole === 'sixth_man') {
    if (gp >= 4 && actualMpg < 16.5 && !isCurrentStarter) {
      status = 'breached';
      moraleImpact = isExplicitFaPromise ? -9 : -5;
      tradeRequestRiskPct = isExplicitFaPromise ? 35 : 20;
      summaryNote = `평균 ${actualMpg}분 출전에 그쳐 핵심 식스맨 약속(21+분)이 지켜지지 않고 있습니다.`;
    } else if (gp >= 4 && actualMpg < 20.5 && !isCurrentStarter) {
      status = 'borderline';
      moraleImpact = -2;
      tradeRequestRiskPct = 14;
      summaryNote = `평균 ${actualMpg}분으로 식스맨 기준선(21+분) 경계에 머물러 있습니다.`;
    } else {
      status = 'fulfilled';
      moraleImpact = isExplicitFaPromise ? 3 : 1;
      tradeRequestRiskPct = 4;
      summaryNote = isCurrentStarter
        ? '약속된 식스맨 이상의 주전 역할을 부여받아 매우 만족하고 있습니다.'
        : gp > 0
          ? `평균 ${actualMpg}분으로 핵심 식스맨 역할이 안정적으로 유지되고 있습니다.`
          : '핵심 6맨 로테이션 배치가 예정되어 있습니다.';
    }
  } else if (promisedRole === 'rotation') {
    if (gp >= 4 && actualMpg < 10.5 && !isCurrentStarter) {
      status = 'breached';
      moraleImpact = isExplicitFaPromise ? -7 : -4;
      tradeRequestRiskPct = 24;
      summaryNote = `평균 ${actualMpg}분으로 9~10인 로테이션 출전 약속(14+분)에 미달했습니다.`;
    } else if (gp >= 4 && actualMpg < 13.5 && !isCurrentStarter) {
      status = 'borderline';
      moraleImpact = -2;
      tradeRequestRiskPct = 12;
      summaryNote = `평균 ${actualMpg}분으로 로테이션 경계선입니다. 꾸준한 벤치 기회 부여가 필요합니다.`;
    } else {
      status = 'fulfilled';
      moraleImpact = 2;
      tradeRequestRiskPct = 3;
      summaryNote = gp > 0 ? `평균 ${actualMpg}분으로 안정적인 로테이션 역할을 수행 중입니다.` : '로테이션 자원으로 정상 등록되어 있습니다.';
    }
  } else {
    // mentor
    status = 'fulfilled';
    moraleImpact = 3;
    tradeRequestRiskPct = 2;
    summaryNote = '베테랑 멘토 역할에 동의해 출전 시간과 무관하게 라커룸 안정에 기여 중입니다.';
  }

  const statusLabel =
    status === 'fulfilled' ? '약속 이행' : status === 'borderline' ? '경계 주의' : '약속 위반';

  return {
    playerId: player.id,
    playerName: player.name,
    pos: player.pos,
    ovr: player.ovr,
    salary: player.salary,
    promisedRole,
    promisedLabel: meta.label,
    targetMpgLabel: meta.targetMpgLabel,
    actualGp: gp,
    actualMpg,
    actualStarts,
    startsPct,
    isCurrentStarter,
    status,
    statusLabel,
    moraleImpact,
    tradeRequestRiskPct,
    summaryNote,
    isExplicitFaPromise,
    resolvedDate: player.rolePromise?.resolvedDate,
    resolutionNote: player.rolePromise?.resolutionNote,
  };
}

/**
 * 구단의 FA 역할 약속(명시적 rolePromise) 및 주전·핵심 식스맨 기대치 이행 여부를 실시간 감사한다.
 */
export function auditTeamRolePromises(
  team: Team,
  playerStats: Record<string, PlayerSeasonStats>
): RolePromiseAuditItem[] {
  const starterSet = getEffectiveStarterSet(team);
  const stdSorted = team.players.filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr);

  const items: RolePromiseAuditItem[] = [];
  const included = new Set<string>();

  // 1) Explicit FA role promises first
  for (const p of team.players) {
    if (!p.rolePromise) continue;
    included.add(p.id);
    items.push(
      evaluateSinglePromise(p, p.rolePromise.role, true, starterSet.has(p.id), playerStats[p.id])
    );
  }

  // 2) Core roster implicit expectations (top-7 standard players or role mismatch players) so tracker is always actionable
  for (let i = 0; i < stdSorted.length; i++) {
    const p = stdSorted[i];
    if (included.has(p.id)) continue;
    const isTopCore = i < 6 || p.roleExpectation === 'starter' || p.roleExpectation === 'franchise';
    if (!isTopCore) continue;
    const inferredRole: FaRolePromise =
      p.roleExpectation === 'franchise' || p.roleExpectation === 'starter' || i < 5
        ? 'starter'
        : p.age >= 32 && p.ovr <= 76
          ? 'mentor'
          : 'sixth_man';
    included.add(p.id);
    items.push(evaluateSinglePromise(p, inferredRole, false, starterSet.has(p.id), playerStats[p.id]));
  }

  const orderRank: Record<RolePromiseStatus, number> = { breached: 0, borderline: 1, fulfilled: 2 };
  return items.sort(
    (a, b) =>
      orderRank[a.status] - orderRank[b.status] ||
      Number(b.isExplicitFaPromise) - Number(a.isExplicitFaPromise) ||
      b.ovr - a.ovr
  );
}

/**
 * 시즌 진행 시 FA 역할 약속 이행 결과를 선수 사기와 라커룸 상태에 점진적으로 반영한다 (결정론적, Math.random 미사용).
 */
export function applyPassiveRolePromiseMoraleCheck(params: {
  team: Team;
  playerStats: Record<string, PlayerSeasonStats>;
}): { team: Team; breachedNames: string[] } {
  const nextTeam = structuredClone(params.team);
  const starterSet = getEffectiveStarterSet(nextTeam);
  const breachedNames: string[] = [];

  for (const pl of nextTeam.players) {
    if (!pl.rolePromise) continue;
    const st = params.playerStats[pl.id];
    if (!st || st.gp < 4) continue;
    const item = evaluateSinglePromise(pl, pl.rolePromise.role, true, starterSet.has(pl.id), st);
    if (item.status === 'breached') {
      pl.morale = clamp((pl.morale ?? 72) - 2, 18, 99);
      pl.roleSatisfaction = computeRoleSatisfaction(pl, starterSet.has(pl.id), pl.morale);
      breachedNames.push(pl.name);
    } else if (item.status === 'fulfilled') {
      pl.morale = clamp((pl.morale ?? 74) + 1, 18, 99);
      pl.roleSatisfaction = computeRoleSatisfaction(pl, starterSet.has(pl.id), pl.morale);
    }
  }

  return { team: nextTeam, breachedNames };
}

/**
 * 라커룸 역할 약속 갈등 면담 3지선다 해결 엔진.
 * - promote_starter: 주전 승격 보장 (실제 starterIds에 즉시 편입 + 사기 대폭 회복)
 * - renegotiate_role: 역할 재협상 설득 (GM 평판·신뢰도 기반 성공 판정 -> 성공 시 약속 하향 조정 및 케미 안정)
 * - firm_stance: 팀 기강·감독 로테이션 원칙 고수 (케미·구단주 신뢰 방어, 해당 선수 사기 하락)
 */
export function resolveRolePromiseMeeting(params: {
  team: Team;
  lockerRoom: LockerRoomState;
  playerId: string;
  resolution: RolePromiseResolutionAction;
  currentDate: string;
  seasonStartYear: number;
}): {
  team: Team;
  lockerRoom: LockerRoomState;
  summary: string;
  success: boolean;
} {
  const nextTeam = structuredClone(params.team);
  const nextLr = structuredClone(params.lockerRoom);
  const pl = nextTeam.players.find((p) => p.id === params.playerId);
  if (!pl) {
    return {
      team: params.team,
      lockerRoom: params.lockerRoom,
      summary: '대상 선수를 찾을 수 없습니다.',
      success: false,
    };
  }

  const starterIds =
    nextTeam.starterIds && nextTeam.starterIds.length === 5
      ? [...nextTeam.starterIds]
      : nextTeam.players
          .filter((p) => !p.isTwoWay)
          .sort((a, b) => b.ovr - a.ovr)
          .slice(0, 5)
          .map((p) => p.id);

  const curRole: FaRolePromise = pl.rolePromise?.role ?? (pl.roleExpectation === 'sixth_man' ? 'sixth_man' : 'starter');
  let summary = '';
  let chemDelta = 0;
  let loyaltyDelta = 0;
  let cultureDelta = 0;
  let success = true;

  if (params.resolution === 'promote_starter') {
    if (!starterIds.includes(pl.id)) {
      // Replace the lowest-OVR non-target starter
      const replaceTarget = starterIds
        .map((id) => nextTeam.players.find((p) => p.id === id))
        .filter((p): p is Player => Boolean(p))
        .sort((a, b) => a.ovr - b.ovr)[0];
      if (replaceTarget) {
        const idx = starterIds.indexOf(replaceTarget.id);
        starterIds[idx] = pl.id;
        replaceTarget.morale = clamp((replaceTarget.morale ?? 74) - 4, 25, 99);
      }
      nextTeam.starterIds = starterIds;
    }
    pl.morale = clamp((pl.morale ?? 65) + 14, 30, 99);
    pl.roleExpectation = 'starter';
    pl.rolePromise = {
      role: 'starter',
      promisedSeason: pl.rolePromise?.promisedSeason ?? params.seasonStartYear,
      promisedDate: pl.rolePromise?.promisedDate ?? params.currentDate,
      resolvedDate: params.currentDate,
      resolutionNote: '주전 라인업 즉시 승격 확정',
    };
    pl.roleSatisfaction = computeRoleSatisfaction(pl, true, pl.morale);
    chemDelta = 2;
    loyaltyDelta = 4;
    summary = `[약속 이행] ${pl.name}을 주전 5인 라인업에 즉시 승격시켜 사기(+14)와 선수 신뢰도를 회복했습니다.`;
  } else if (params.resolution === 'renegotiate_role') {
    const repScore = nextLr.gmReputation.overall * 0.55 + nextLr.gmReputation.playerLoyalty * 0.45;
    const roll = (hashStr(`reneg-${pl.id}-${params.currentDate}`) % 100);
    const threshold = clamp(Math.round(repScore - 8), 35, 92);
    const persuaded = roll < threshold;
    const nextRole = ROLE_PROMISE_META[curRole].nextLowerRole;

    if (persuaded) {
      pl.rolePromise = {
        role: nextRole,
        promisedSeason: pl.rolePromise?.promisedSeason ?? params.seasonStartYear,
        promisedDate: pl.rolePromise?.promisedDate ?? params.currentDate,
        resolvedDate: params.currentDate,
        resolutionNote: `역할 재협상 합의 → ${ROLE_PROMISE_META[nextRole].label}`,
      };
      pl.roleExpectation = mapRolePromiseToExpectation(nextRole);
      pl.morale = clamp((pl.morale ?? 65) + 7, 30, 99);
      pl.roleSatisfaction = computeRoleSatisfaction(pl, starterIds.includes(pl.id), pl.morale);
      chemDelta = 4;
      loyaltyDelta = 3;
      cultureDelta = 3;
      summary = `[재협상 성공] GM 신뢰도(${nextLr.gmReputation.grade})로 ${pl.name}을 설득해 역할을 '${ROLE_PROMISE_META[nextRole].label}'로 재합의했습니다 (케미 +4 · 사기 +7).`;
    } else {
      success = false;
      pl.morale = clamp((pl.morale ?? 65) - 6, 20, 99);
      pl.roleSatisfaction = computeRoleSatisfaction(pl, starterIds.includes(pl.id), pl.morale);
      pl.rolePromise = {
        role: curRole,
        promisedSeason: pl.rolePromise?.promisedSeason ?? params.seasonStartYear,
        promisedDate: pl.rolePromise?.promisedDate ?? params.currentDate,
        resolvedDate: params.currentDate,
        resolutionNote: '역할 축소 설득 난항 (기존 요구 유지)',
      };
      chemDelta = -2;
      loyaltyDelta = -2;
      summary = `[재협상 난항] ${pl.name}이 역할 축소 제안을 받아들이지 않았습니다 (사기 -6 · 케미 -2).`;
    }
  } else {
    // firm_stance
    pl.morale = clamp((pl.morale ?? 65) - 9, 18, 99);
    pl.roleSatisfaction = computeRoleSatisfaction(pl, starterIds.includes(pl.id), pl.morale);
    pl.rolePromise = {
      role: curRole,
      promisedSeason: pl.rolePromise?.promisedSeason ?? params.seasonStartYear,
      promisedDate: pl.rolePromise?.promisedDate ?? params.currentDate,
      resolvedDate: params.currentDate,
      resolutionNote: '구단 팀-퍼스트 원칙 고수 (감독 로테이션 우선)',
    };
    chemDelta = 1;
    loyaltyDelta = -3;
    cultureDelta = 4;
    summary = `[원칙 고수] ${pl.name}에게 감독 로테이션·팀 우선 원칙을 분명히 전달했습니다 (구단 문화 +4 · 선수 사기 -9).`;
  }

  pl.lastMeetingDate = params.currentDate;
  nextTeam.chemistry = clamp((nextTeam.chemistry ?? nextLr.teamChemistry) + chemDelta, 15, 99);
  const std = nextTeam.players.filter((p) => !p.isTwoWay);
  nextLr.teamChemistry = nextTeam.chemistry;
  nextLr.chemistryTrend = chemDelta;
  nextLr.lockerMorale = std.length
    ? Math.round(std.reduce((s, p) => s + (p.morale ?? 74), 0) / std.length)
    : nextLr.lockerMorale;
  nextLr.meetingsCompleted += 1;
  nextLr.gmReputation = rebuildGmReputation({
    playerLoyalty: nextLr.gmReputation.playerLoyalty + loyaltyDelta,
    mediaSavvy: nextLr.gmReputation.mediaSavvy,
    negotiation: nextLr.gmReputation.negotiation + (params.resolution === 'renegotiate_role' && success ? 3 : 0),
    culture: nextLr.gmReputation.culture + cultureDelta,
  });
  nextLr.resolvedHistory.unshift({
    id: `hist-role-${pl.id}-${Date.now()}`,
    date: params.currentDate,
    type: 'meeting',
    title: `${pl.name} FA 역할 약속 면담`,
    choiceLabel:
      params.resolution === 'promote_starter'
        ? '주전 승격 보장'
        : params.resolution === 'renegotiate_role'
          ? '역할 재협상 설득'
          : '팀 기강 원칙 고수',
    summary,
  });
  nextLr.resolvedHistory = nextLr.resolvedHistory.slice(0, 30);

  return { team: nextTeam, lockerRoom: nextLr, summary, success };
}
