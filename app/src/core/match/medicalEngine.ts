import type {
  ActivityLog,
  ContractHistoryEntry,
  InboxMessage,
  InjuryProneArea,
  InjuryRehabProtocol,
  LoadManagementPlan,
  Player,
  PlayerBoxLine,
  ScheduledGame,
  Team,
} from '../../types/game';
import { computePlayerBadgeMatchModifiers } from './badgeEngine';
import { computeTeamStaffSynergy } from '../cba/frontOfficeEngine';
import { buildHiddenRevealInbox, hasHiddenArchetype, recordHiddenActivation } from './hiddenArchetypeEngine';

/** Phase 22 HD-08 아이언맨 보유 여부 (2K 프로필 없는 레거시 목 선수는 제외) */
function isIronMan(p: Team['players'][number]): boolean {
  if (!p.subRatings && !p.hiddenArchetypes) return false;
  return hasHiddenArchetype(p, 'HD-08');
}

interface InjuryCatalogItem {
  name: string;
  minGames: number;
  maxGames: number;
  severity: 'managed' | 'long' | 'season';
}

const MINOR_INJURIES: InjuryCatalogItem[] = [
  { name: '발목 염좌 (Ankle Sprain)', minGames: 2, maxGames: 5, severity: 'managed' },
  { name: '햄스트링 긴장 (Hamstring Tightness)', minGames: 3, maxGames: 6, severity: 'managed' },
  { name: '종아리 타박상 (Calf Strain)', minGames: 3, maxGames: 6, severity: 'managed' },
  { name: '무릎 통증 관리 (Knee Soreness)', minGames: 2, maxGames: 4, severity: 'managed' },
  { name: '허리 경직 (Lower Back Spasms)', minGames: 2, maxGames: 5, severity: 'managed' },
  { name: '손가락 염좌 (Sprained Finger)', minGames: 2, maxGames: 4, severity: 'managed' },
];

const MODERATE_LONG_INJURIES: InjuryCatalogItem[] = [
  { name: '햄스트링 2도 파열 (Grade 2 Hamstring Strain)', minGames: 12, maxGames: 22, severity: 'long' },
  { name: '고위 발목 염좌 (High Ankle Sprain)', minGames: 14, maxGames: 24, severity: 'long' },
  { name: '내전근 부분 파열 (Groin Tear)', minGames: 12, maxGames: 20, severity: 'long' },
  { name: '어깨 관절순 염좌 (Shoulder Labrum Strain)', minGames: 15, maxGames: 26, severity: 'long' },
  { name: '내측측부인대 염좌 (MCL Sprain)', minGames: 16, maxGames: 28, severity: 'long' },
  { name: '손목 미세 골절 (Wrist Fracture)', minGames: 18, maxGames: 30, severity: 'long' },
];

const SEASON_ENDING_INJURIES: InjuryCatalogItem[] = [
  { name: '전방십자인대 파열 (Torn ACL)', minGames: 65, maxGames: 82, severity: 'season' },
  { name: '아킬레스건 파열 (Torn Achilles)', minGames: 70, maxGames: 82, severity: 'season' },
  { name: '반월판 완전 파열 (Torn Meniscus)', minGames: 52, maxGames: 74, severity: 'season' },
  { name: '슬개건 파열 (Patellar Tendon Tear)', minGames: 60, maxGames: 82, severity: 'season' },
];

export function daysBetweenIso(fromIso: string | undefined, toIso: string): number {
  if (!fromIso) return 4;
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 2;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export function isBackToBackDate(lastGameDate: string | undefined, currentGameDate: string): boolean {
  return daysBetweenIso(lastGameDate, currentGameDate) === 1;
}

/**
 * Returns upcoming Back-to-Back (2nd night of consecutive game days) ISO dates for a team.
 */
export function getUpcomingBackToBackDates(
  schedule: ScheduledGame[],
  teamId: string,
  currentDate: string
): string[] {
  const teamDates = schedule
    .filter(
      (g) =>
        !g.isPreseason &&
        g.countsForStandings !== false &&
        (g.homeTeamId === teamId || g.awayTeamId === teamId)
    )
    .map((g) => g.date)
    .sort();

  const b2bDates: string[] = [];
  for (let i = 1; i < teamDates.length; i++) {
    if (teamDates[i] >= currentDate && daysBetweenIso(teamDates[i - 1], teamDates[i]) === 1) {
      b2bDates.push(teamDates[i]);
    }
  }
  return b2bDates;
}

export function getLoadManagementLabel(plan: LoadManagementPlan | undefined): string {
  switch (plan) {
    case 'rest_b2b':
      return 'B2B 자동 휴식';
    case 'minutes_cap':
      return '24분 시간 제한';
    case 'rest_next':
      return '다음 1경기 휴식';
    default:
      return '정상 출전';
  }
}

export function getRehabProtocolLabel(protocol: InjuryRehabProtocol | undefined): string {
  switch (protocol) {
    case 'conservative':
      return '신중 재활 (+2경기 · 재부상 방지)';
    case 'accelerated':
      return '조기 복귀 (-30% · 재부상 위험 ↑)';
    default:
      return '표준 재활 (권장)';
  }
}

export function hasMinuteRestriction(player: Player): boolean {
  return player.loadManagement === 'minutes_cap' || (player.minuteCapGames ?? 0) > 0;
}

export function shouldRestPlayerForGame(
  player: Player,
  teamIsB2B: boolean,
  isPlayoff: boolean
): { resting: boolean; reason?: string } {
  if (player.injury && player.injury.gamesOut > 0) {
    return { resting: true, reason: `부상 결장 (${player.injury.injury})` };
  }
  if (isPlayoff) return { resting: false };
  if (player.loadManagement === 'rest_next') {
    return { resting: true, reason: '예방적 1경기 휴식 (Load Management)' };
  }
  if (player.loadManagement === 'rest_b2b' && teamIsB2B) {
    return { resting: true, reason: '백투백(B2B) 연전 자동 휴식' };
  }
  return { resting: false };
}

export interface InjuryRiskProfile {
  fatigue: number;
  riskPct: number; // 0..100
  riskTier: 'low' | 'moderate' | 'high' | 'critical';
  tierLabel: string;
  recommendation: string;
}

export function computeInjuryRiskProfile(player: Player, nextGameIsB2B = false): InjuryRiskProfile {
  const fatigue = Math.max(0, Math.min(100, Math.round(player.fatigue ?? 0)));
  let risk = 6 + fatigue * 0.58;

  if (player.age >= 35) risk += 15;
  else if (player.age >= 32) risk += 9;
  else if (player.age >= 29) risk += 4;

  const histLen = player.injuryHistory?.length ?? 0;
  risk += Math.min(16, histLen * 5);

  if (nextGameIsB2B) {
    if (player.loadManagement === 'rest_b2b' || player.loadManagement === 'rest_next') {
      risk = Math.max(4, risk - 22);
    } else {
      risk += 16;
    }
  }

  if (hasMinuteRestriction(player)) {
    risk *= 0.65;
  }

  if (player.injury?.reinjuryRiskBonus) {
    risk += player.injury.reinjuryRiskBonus;
  }
  if ((player.reinjuryRiskGames ?? 0) > 0 && (player.reinjuryRiskPenalty ?? 0) > 0) {
    risk += player.reinjuryRiskPenalty!;
  }

  const riskPct = Math.max(3, Math.min(96, Math.round(risk)));

  let riskTier: InjuryRiskProfile['riskTier'] = 'low';
  let tierLabel = '안정 (낮음)';
  let recommendation = '현재 피로도와 부상 위험이 안정적입니다. 정상 로테이션 출전을 권장합니다.';

  if (riskPct >= 75) {
    riskTier = 'critical';
    tierLabel = '과부하 위험 (매우 높음)';
    recommendation = '즉시 [다음 1경기 휴식] 또는 [B2B 자동 휴식 + 24분 제한] 조치가 시급합니다!';
  } else if (riskPct >= 55) {
    riskTier = 'high';
    tierLabel = '피로 누적 (주의)';
    recommendation = '연전(B2B) 휴식 또는 출전 시간 제한(24분)을 설정해 부상을 예방하세요.';
  } else if (riskPct >= 34) {
    riskTier = 'moderate';
    tierLabel = '보통 (관리 권장)';
    recommendation = '베테랑이거나 연전이 예정되어 있다면 B2B 자동 휴식을 고려해 보세요.';
  }

  if ((player.reinjuryRiskGames ?? 0) > 0 && (player.reinjuryRiskPenalty ?? 0) >= 12) {
    recommendation = `⚠️ 조기 복귀 후 재부상 위험(+${player.reinjuryRiskPenalty}% · 잔여 ${player.reinjuryRiskGames}경기)! 24분 제한 및 B2B 휴식을 강력 권장합니다.`;
  }

  return { fatigue, riskPct, riskTier, tierLabel, recommendation };
}

/**
 * Switches an injured player's rehab protocol cleanly based on baseGamesOut so repeated
 * toggling never creates infinite shorten/extend exploits.
 */
export function applyRehabProtocolToPlayer(
  player: Player,
  protocol: InjuryRehabProtocol
): { player: Player; note: string } {
  if (!player.injury || player.injury.severity === 'season') {
    return { player, note: '시즌 아웃 부상이나 정상 선수는 재활 프로토콜을 변경할 수 없습니다.' };
  }

  const base = player.injury.baseGamesOut ?? player.injury.gamesOut;
  let nextGames = base;
  let reinjuryRiskBonus = 0;
  let statusSuffix = '표준 재활 진행 중';

  if (protocol === 'conservative') {
    nextGames = base + 2;
    reinjuryRiskBonus = -12;
    statusSuffix = '신중 재활 (+2경기 · 재부상 방지)';
  } else if (protocol === 'accelerated') {
    nextGames = Math.max(1, Math.round(base * 0.7));
    reinjuryRiskBonus = 18;
    statusSuffix = '조기 복귀 프로토콜 (재부상 위험 ↑)';
  }

  const nextPlayer: Player = {
    ...player,
    injury: {
      ...player.injury,
      baseGamesOut: base,
      gamesOut: nextGames,
      rehabProtocol: protocol,
      reinjuryRiskBonus,
      status: `${nextGames}경기 결장 예정 · ${statusSuffix}`,
    },
  };

  return {
    player: nextPlayer,
    note: `${player.name} 재활 프로토콜을 [${getRehabProtocolLabel(protocol)}]으로 변경했습니다. (잔여 ${nextGames}경기)`,
  };
}

/**
 * Updates team fatigue, rest recovery, injury countdowns, post-injury minute ramp-up,
 * accelerated-rehab reinjury risk, and 3-tier acute/chronic injury rolls after regular-season & playoff games.
 */
export function applyPostGameFatigueAndMedical(params: {
  team: Team;
  boxScore: PlayerBoxLine[];
  gameDate: string;
  lastTeamGameDate?: string;
  isUserTeam: boolean;
  isPlayoff?: boolean;
  newLogs: ActivityLog[];
  newInbox: InboxMessage[];
  rng?: () => number;
  injuryFrequency?: number;
  trainingFacilityLevel?: number;
}): void {
  const { team, boxScore, gameDate, lastTeamGameDate, isUserTeam, newLogs, newInbox } = params;
  const isPlayoff = Boolean(params.isPlayoff);
  const rand = params.rng ?? Math.random;
  const injuryFrequency = Math.max(0, Math.min(2, params.injuryFrequency ?? 1.0));
  const facilityLevel = params.trainingFacilityLevel ?? 2;
  const facilityMedBonus = (facilityLevel - 2) * 4; // -4..+12
  const facilityExtraHealChance = facilityLevel >= 5 ? 0.25 : facilityLevel === 4 ? 0.14 : facilityLevel === 3 ? 0.06 : 0;
  const isB2B = isBackToBackDate(lastTeamGameDate, gameDate);
  const offDays = Math.max(0, daysBetweenIso(lastTeamGameDate, gameDate) - 1);
  const boxMap = new Map(boxScore.map((b) => [b.playerId, b]));
  const pacePenalty = team.tactics?.pace === 'fast' || team.tactics?.defense === 'press' ? 3 : 0;

  let warningSentThisGame = false;

  for (const p of team.players) {
    const prevFatigue = p.fatigue ?? 0;
    const ironMan = isIronMan(p);

    // 0. Clear legacy gamesOut===0 recovery markers (e.g. preseason return-from-ACL tags) into proper ramp-up tracking
    if (p.injury && p.injury.gamesOut <= 0 && p.injury.severity !== 'season') {
      p.injury = null;
      p.minuteCapGames = Math.max(p.minuteCapGames ?? 0, 4);
      p.reinjuryRiskGames = Math.max(p.reinjuryRiskGames ?? 0, 6);
      p.reinjuryRiskPenalty = Math.max(p.reinjuryRiskPenalty ?? 0, 8);
    }

    // 1. Recover fatigue from off-days between team games (rebalanced so 36mpg starters accumulate realistic B2B/road-trip fatigue)
    let nextFatigue = Math.max(0, Math.round(prevFatigue - offDays * 9.5 - (isB2B ? 0 : 1.5)));

    // 2. Active injury countdown & recovery protocol (+ Phase 12C Medical Facility accelerated recovery)
    if (p.injury && p.injury.gamesOut > 0 && p.injury.severity !== 'season') {
      const extraHeal = facilityExtraHealChance > 0 && p.injury.gamesOut >= 2 && rand() < facilityExtraHealChance ? 1 : 0;
      const nextOut = Math.max(0, p.injury.gamesOut - 1 - extraHeal);
      const protocol = p.injury.rehabProtocol ?? 'standard';
      if (nextOut <= 0) {
        const recoveredInjury = p.injury.injury;
        const missed = p.injury.baseGamesOut ?? 3;
        const reinjuryCarryBonus =
          protocol === 'accelerated'
            ? Math.max(12, p.injury.reinjuryRiskBonus ?? 18)
            : protocol === 'standard'
              ? 4
              : 0;
        const reinjuryCarryGames =
          protocol === 'accelerated' ? 10 : protocol === 'standard' ? 4 : 0;

        p.injury = null;
        p.fatigue = protocol === 'conservative' ? 0 : 12;
        // Post-injury ramp-up minute cap (conservative: 2g, standard: 3g, accelerated: 5g)
        p.minuteCapGames = protocol === 'conservative' ? 2 : protocol === 'accelerated' ? 5 : 3;
        // Carry accelerated/standard reinjury risk into active games!
        p.reinjuryRiskGames = reinjuryCarryGames;
        p.reinjuryRiskPenalty = reinjuryCarryBonus;
        // Phase 22 HD-08 아이언맨: 복귀 즉시 정상 컨디션 (램프업·재부상 윈도우 없음) + 발동 기록
        if (ironMan) {
          p.fatigue = 0;
          p.minuteCapGames = 0;
          p.reinjuryRiskGames = 0;
          p.reinjuryRiskPenalty = 0;
          const revealedNow = recordHiddenActivation(p, 'HD-08', gameDate);
          if (revealedNow && isUserTeam) {
            newInbox.unshift(buildHiddenRevealInbox(p, team.abbr, 'HD-08', gameDate, '부상 복귀 직후 정상 컨디션'));
          }
        }
        p.injuryHistory = [
          {
            date: gameDate,
            injury: recoveredInjury,
            gamesMissed: missed,
            rehabProtocol: protocol,
            agingApplied: false,
          },
          ...(p.injuryHistory ?? []),
        ].slice(0, 12);

        if (isUserTeam) {
          const reinjWarn =
            reinjuryCarryBonus >= 12
              ? ` · ⚠️ 조기 복귀 재부상 위험(+${reinjuryCarryBonus}%, ${reinjuryCarryGames}경기)`
              : '';
          newLogs.unshift({
            id: `log-heal-${p.id}-${gameDate}`,
            date: gameDate,
            type: 'injury',
            message: `[메디컬 복귀] ${p.name} 부상(${recoveredInjury}) 완치! 향후 ${p.minuteCapGames}경기 출전시간 제한(24분) 권장 적용${reinjWarn}`,
          });
          newInbox.unshift({
            id: `msg-heal-${p.id}-${gameDate}`,
            date: gameDate,
            category: 'medical',
            senderName: '메디컬 디렉터',
            senderRole: 'Head Athletic Trainer',
            subject: `[복귀 승인] ${p.name} 부상 완치 · ${p.minuteCapGames}경기 출전시간 점진 복귀`,
            body:
              `${p.name} 선수가 ${recoveredInjury} 재활(${getRehabProtocolLabel(protocol)})을 마치고 복귀 승인을 받았습니다.\n\n` +
              `• 재부상 방지를 위해 향후 ${p.minuteCapGames}경기 동안 자동으로 **24분 출전 시간 제한(Ramp-Up)**이 적용됩니다.\n` +
              (reinjuryCarryBonus >= 12
                ? `• ⚠️ **조기 복귀 주의**: 향후 ${reinjuryCarryGames}경기 동안 재부상 위험이 크게 상승(+${reinjuryCarryBonus}%)되어 있으므로 백투백(B2B) 휴식을 권장합니다.\n`
                : '') +
              `• [로스터] 또는 [전술 & 로테이션] 탭에서 피로도와 로드 매니지먼트 계획을 조정할 수 있습니다.`,
            read: false,
            requiresAction: false,
            quickLinkTab: 'roster',
            quickLinkLabel: '로스터 메디컬 관리',
          });
        }
      } else {
        p.injury = {
          ...p.injury,
          gamesOut: nextOut,
          status: `${nextOut}경기 결장 예정 · ${protocol === 'conservative' ? '신중 재활' : protocol === 'accelerated' ? '조기 복귀' : '표준 재활'}`,
        };
        p.fatigue = Math.max(0, nextFatigue - 18);
      }
      continue;
    }

    // Season-ending injured players stay out until offseason rollover
    if (p.injury && p.injury.severity === 'season') {
      p.fatigue = 0;
      continue;
    }

    const line = boxMap.get(p.id);
    if (!line || line.min <= 0) {
      // Player rested / DNP -> strong fatigue recovery!
      p.fatigue = Math.max(0, nextFatigue - 28);
      if (!isPlayoff && p.loadManagement === 'rest_next') {
        p.loadManagement = 'normal';
        if (isUserTeam) {
          newLogs.unshift({
            id: `log-rest-${p.id}-${gameDate}`,
            date: gameDate,
            type: 'system',
            message: `[로드 매니지먼트] ${p.name} 예방적 휴식 완료 (피로도 ${Math.round(prevFatigue)}% → ${p.fatigue}%)`,
          });
        }
      }
      continue;
    }

    // 3. Player played -> accumulate fatigue based on minutes, B2B, age, tactical pace, Workhorse badge, Medical Director & Facility synergy
    const medBonus = (team.staff ? computeTeamStaffSynergy(team).medBonus : 0) + facilityMedBonus;
    const medFactor = Math.max(0.62, 1 - medBonus / 100);
    const workhorseMult = computePlayerBadgeMatchModifiers(p).fatigueMult; // 0.80..1.00
    const minLoad = line.min * 0.36;
    const b2bLoad = isB2B ? 9 : 0;
    const ageLoad = p.age >= 34 ? 4 : p.age >= 31 ? 2 : 0;
    const capReduction = hasMinuteRestriction(p) ? 0.65 : 1.0;
    const ironManLoad = ironMan ? 0.5 : 1.0; // HD-08: 피로 누적 절반

    nextFatigue = Math.min(
      100,
      Math.round(nextFatigue + (minLoad + b2bLoad + ageLoad + pacePenalty) * capReduction * medFactor * workhorseMult * ironManLoad)
    );
    p.fatigue = nextFatigue;
    p.lastPlayedDate = gameDate;

    if ((p.minuteCapGames ?? 0) > 0) {
      p.minuteCapGames = Math.max(0, (p.minuteCapGames ?? 0) - 1);
    }

    // 4. Realistic 3-Tier Injury Check (Acute Contact/Non-Contact + Chronic Fatigue + Hidden Durability + Reinjury Risk)
    const activeReinjBonus =
      (p.reinjuryRiskGames ?? 0) > 0 && (p.reinjuryRiskPenalty ?? 0) > 0
        ? p.reinjuryRiskPenalty!
        : 0;

    if (!p.injury && injuryFrequency > 0) {
      const hiddenDurability = p.hiddenProfile?.durability ?? 82;
      // Ironmen (93~98) -> ~0.68~0.78x | Standard / Two-Way / DNP-CD (76~86) -> ~0.93~1.12x | Glass (40~58) -> ~1.46~1.80x
      const durabilityMult = Math.max(0.58, Math.min(1.82, 1.0 + (82.5 - hiddenDurability) * 0.019));

      const baseAcute = (line.min / 36) * 0.00205; // ~0.205% per 36-min game
      const fatigueAdd = nextFatigue >= 58 ? (nextFatigue - 55) * 0.00024 : 0;
      let injProb =
        (baseAcute + fatigueAdd) *
        medFactor *
        durabilityMult *
        (isPlayoff ? 0.72 : 1.0) *
        injuryFrequency;
      if (isB2B) injProb *= 1.45;
      if (ironMan) injProb *= 0.7; // HD-08: 부상 확률 -30%
      if (p.age >= 35) injProb *= 1.42;
      else if (p.age >= 32) injProb *= 1.24;
      if (hasMinuteRestriction(p)) injProb *= 0.55;
      if (activeReinjBonus > 0) {
        // Accelerated rehab (+18) makes reinjury ~2.5x more likely!
        injProb *= 1 + activeReinjBonus * 0.085;
      }

      if (rand() < injProb) {
        // Select severity tier: Minor (~72%), Moderate/Long (~22%), Season-Ending (~4.8%)
        // Minor occupies [0, minorCutoff) so deterministic low-rand tests reliably get minor sprains
        const glassExtra = hiddenDurability <= 56 ? 0.014 : 0;
        const seasonChance =
          0.044 +
          glassExtra +
          (nextFatigue >= 82 ? 0.012 : 0) +
          (activeReinjBonus >= 15 ? 0.03 : 0);
        const longChance =
          0.18 +
          (hiddenDurability <= 60 ? 0.06 : 0) +
          (nextFatigue >= 72 ? 0.04 : 0) +
          (activeReinjBonus >= 15 ? 0.14 : 0);
        const minorCutoff = Math.max(0.42, 1 - seasonChance - longChance);
        const tierRoll = rand();

        const pool =
          tierRoll < minorCutoff
            ? MINOR_INJURIES
            : tierRoll < 1 - seasonChance
              ? MODERATE_LONG_INJURIES
              : SEASON_ENDING_INJURIES;

        // Bias selection toward hidden injuryProneArea when player has documented chronic region
        const proneArea: InjuryProneArea = p.hiddenProfile?.injuryProneArea ?? 'none';
        let picked = pool[Math.floor(rand() * pool.length)];
        if (proneArea !== 'none' && rand() < 0.58) {
          const areaKeywords: Partial<Record<InjuryProneArea, string[]>> = {
            knee: ['무릎', 'MCL', '전방십자인대', '반월판', '슬개건'],
            ankle: ['발목'],
            achilles: ['아킬레스', '종아리'],
            hamstring: ['햄스트링', '내전근'],
            back: ['허리'],
            shoulder: ['어깨'],
            wrist: ['손목', '손가락'],
            calf: ['종아리', '아킬레스'],
            foot: ['발목'],
            finger: ['손가락'],
          };
          const kws = areaKeywords[proneArea] ?? [];
          const matched = pool.filter((item) => kws.some((kw) => item.name.includes(kw)));
          if (matched.length > 0) {
            picked = matched[Math.floor(rand() * matched.length)];
          }
        }
        const span = picked.maxGames - picked.minGames + 1;
        const gamesOut = picked.minGames + Math.floor(rand() * span);
        const isSeasonOut = picked.severity === 'season';

        p.injury = {
          team: team.abbr,
          injury: picked.name,
          status: isSeasonOut
            ? '시즌 아웃 (장기 재활 필요)'
            : `${gamesOut}경기 결장 예정 · 표준 재활`,
          severity: picked.severity,
          gamesOut,
          baseGamesOut: gamesOut,
          occurredDate: gameDate,
          rehabProtocol: 'standard',
          reinjuryRiskBonus: 0,
        };
        p.reinjuryRiskGames = 0;
        p.reinjuryRiskPenalty = 0;

        if (isUserTeam) {
          const reinjNote = activeReinjBonus >= 12 ? ' · ⚠️ 조기 복귀 후 재부상!' : '';
          newLogs.unshift({
            id: `log-inj-${p.id}-${gameDate}`,
            date: gameDate,
            type: 'injury',
            message: `[${isSeasonOut ? '시즌아웃 충격' : picked.severity === 'long' ? '장기 부상' : '부상 발생'}] ${p.name} — ${picked.name} (${isSeasonOut ? '시즌 아웃' : `${gamesOut}경기 결장`} · 누적 피로도 ${nextFatigue}%${reinjNote})`,
          });
          newInbox.unshift({
            id: `msg-inj-${p.id}-${gameDate}`,
            date: gameDate,
            category: 'medical',
            senderName: '메디컬 디렉터',
            senderRole: 'Medical Injury Report',
            subject: `[${isSeasonOut ? '긴급 시즌아웃 진단' : '부상 진단'}] ${p.name}, ${picked.name} (${isSeasonOut ? '시즌 아웃' : `${gamesOut}경기 결장`})`,
            body:
              `${p.name} 선수가 경기 중 ${picked.name} 진단을 받았습니다. (발생 시점 피로도 ${nextFatigue}%${isB2B ? ' · 백투백 연전' : ''}${reinjNote})\n\n` +
              `• 예상 결장 기간: ${isSeasonOut ? '잔여 시즌 전체 결장 (수술 및 장기 재활)' : `${gamesOut}경기 (표준 재활 기준)`}\n` +
              (isSeasonOut
                ? `• 트레이드 블록·FA 시장·G-리그 콜업으로 대체 로테이션을 즉시 점검하세요.`
                : `• [로스터] 탭의 메디컬 패널에서 **신중 재활(+2경기)** / **표준 재활** / **조기 복귀(-30% · 재부상 위험 ↑)** 프로토콜을 선택할 수 있습니다.`),
            read: false,
            requiresAction: false,
            quickLinkTab: 'roster',
            quickLinkLabel: '재활 프로토콜 설정',
          });
        }
        continue;
      }
    }

    // Decrement remaining post-recovery reinjury risk window after completing a healthy game
    if ((p.reinjuryRiskGames ?? 0) > 0) {
      p.reinjuryRiskGames = Math.max(0, (p.reinjuryRiskGames ?? 0) - 1);
      if (p.reinjuryRiskGames === 0) {
        p.reinjuryRiskPenalty = 0;
      }
    }

    // 5. Proactive Medical Overload Warning Inbox mail for user's key stars (fatigue >= 80)
    if (
      !isPlayoff &&
      isUserTeam &&
      !warningSentThisGame &&
      p.ovr >= 78 &&
      nextFatigue >= 80 &&
      p.loadManagement !== 'rest_b2b' &&
      p.loadManagement !== 'rest_next'
    ) {
      warningSentThisGame = true;
      const alreadyRecent = newInbox.some((m) => m.id.startsWith(`msg-overload-${p.id}-`));
      if (!alreadyRecent) {
        newInbox.unshift({
          id: `msg-overload-${p.id}-${gameDate}`,
          date: gameDate,
          category: 'medical',
          senderName: '스포츠 사이언스 & 메디컬 팀',
          senderRole: 'Load Management Alert',
          subject: `[피로 과부하 경고] ${p.name} 피로도 ${nextFatigue}% — 로드 매니지먼트 권고`,
          body:
            `${p.name} (${p.pos}, ${p.age}세) 선수의 누적 피로도가 **${nextFatigue}%**에 도달해 연조직 부상 위험이 급상승했습니다.\n\n` +
            `• 권장 조치: [로스터] 탭에서 **백투백(B2B) 자동 휴식**, **24분 시간 제한**, 또는 **다음 1경기 예방적 휴식**을 지시해 주세요.`,
          read: false,
          requiresAction: false,
          quickLinkTab: 'roster',
          quickLinkLabel: '로드 매니지먼트 설정',
        });
      }
    }
  }
}

/**
 * Returns player IDs on a team recommended for B2B Load Management
 * (veterans age >= 32, high fatigue >= 60, recent accelerated rehab returnees, or injury-prone stars).
 */
export function getRecommendedLoadManagementIds(team: Team): string[] {
  return team.players
    .filter(
      (p) =>
        !p.isTwoWay &&
        (!p.injury || p.injury.gamesOut <= 0) &&
        (p.age >= 32 ||
          (p.fatigue ?? 0) >= 60 ||
          (p.reinjuryRiskGames ?? 0) > 0 ||
          (p.injuryHistory?.length ?? 0) >= 1)
    )
    .map((p) => p.id);
}

/**
 * Builds a complete chronological Contract & Transaction History for PlayerProfileModal,
 * combining real in-game events (draft, FA signings, trades, RFA matches, S&Ts) with
 * authentic baseline entries derived from the player's draft & current contract.
 */
export function buildPlayerContractHistory(
  player: Player,
  currentTeamAbbr: string,
  seasonStartYear: number
): ContractHistoryEntry[] {
  const existing = player.contractHistory ? [...player.contractHistory] : [];

  if (existing.length > 0) {
    return existing.sort((a, b) => b.date.localeCompare(a.date));
  }

  const derived: ContractHistoryEntry[] = [];
  const draftMatch = player.draft.match(/(20\d\d|19\d\d)/);
  const draftYear = draftMatch ? Number(draftMatch[1]) : Math.max(2010, seasonStartYear - Math.max(0, player.age - 19));

  // Current contract entry
  derived.push({
    season: `${seasonStartYear}-${String(seasonStartYear + 1).slice(2)}`,
    date: `${seasonStartYear}-07-06`,
    teamAbbr: currentTeamAbbr,
    type: 'initial',
    summary: `현재 공식 계약 (${player.contract})`,
    annualSalary: player.salary,
  });

  // Rookie entry milestone
  if (draftYear < seasonStartYear) {
    derived.push({
      season: `${draftYear}-${String(draftYear + 1).slice(2)}`,
      date: `${draftYear}-06-25`,
      teamAbbr: currentTeamAbbr,
      type: 'draft',
      summary: `NBA 입단 (${player.draft})`,
      annualSalary: player.draft.includes('R1') ? 4_500_000 : 1_800_000,
    });
  }

  return derived.sort((a, b) => b.date.localeCompare(a.date));
}
