import type {
  AgingArchetype,
  InjuryProneArea,
  Player,
  PlayerBadge,
  PlayerRatings,
  PlayerSubRatings,
} from '../../types/game';
import {
  aggregateMasterRatings,
  computeOvrBreakdown,
  ensurePlayer2KProfile,
  evolvePlayerBadgesOnProgression,
  SUB_RATING_FIELDS,
} from '../match/badgeEngine';
import { resolvePlayerArchetypes } from '../match/archetypeEngine';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

/**
 * Classifies a player's aging archetype from their document-based Primary archetype (§29/§96)
 * (with clean fallback for legacy mock objects without `subRatings`).
 */
export function classifyAgingArchetype(player: Player): AgingArchetype {
  if (player.subRatings && player.hiddenProfile) {
    // 문서(§29·§95·§96) 기반 Primary 아키타입 → 5대 에이징 곡선 클래스로 매핑
    return resolvePlayerArchetypes(player).primary.agingClass;
  }

  // Legacy fallback for simplified test mocks without 2K subRatings
  const r = player.ratings;
  if (r.sht >= 84 || (r.sht >= 80 && r.iq >= 82)) return 'skill_shooter';
  if (r.ply >= 83 && r.iq >= 82) return 'iq_playmaker';
  if (player.pos.includes('C') && r.def >= 82 && r.ath < 86) return 'rim_anchor';
  if (r.ath >= 85 && r.sht < 77) return 'athletic_slasher';
  return 'balanced_two_way';
}

export function getAgingArchetypeLabel(archetype: AgingArchetype): string {
  switch (archetype) {
    case 'skill_shooter':
      return '슈팅 기반 장수형';
    case 'iq_playmaker':
      return 'BQ·리딩 장수형';
    case 'rim_anchor':
      return '림 프로텍터 앵커형';
    case 'athletic_slasher':
      return '운동능력 의존 슬래셔형';
    default:
      return '밸런스 투웨이형';
  }
}

export interface HiddenScoutingNotes {
  medicalEstimate: string;
  medicalTone: 'ironman' | 'solid' | 'caution' | 'fragile';
  playstyleEstimate: string;
  growthEstimate: string;
  longevityClutchEstimate: string;
}

const PRONE_AREA_KO: Record<InjuryProneArea, string> = {
  none: '',
  knee: '무릎',
  ankle: '발목',
  achilles: '아킬레스건',
  hamstring: '햄스트링',
  back: '허리',
  foot: '발바닥·족부',
  shoulder: '어깨',
  hip: '고관절',
  wrist: '손목',
  calf: '종아리',
  toe: '발가락',
  oblique: '옆구리·복사근',
  finger: '손가락',
};

/**
 * Generates concise natural-language Korean scouting & medical estimate notes
 * from a player's hidden profile WITHOUT exposing any raw hidden numbers.
 */
export function buildHiddenScoutingNotes(player: Player): HiddenScoutingNotes {
  const { hiddenProfile } = ensurePlayer2KProfile(player);
  const { durability, injuryProneArea, potential, workEthic, declineSlope, clutch, tendencies } = hiddenProfile;
  const archetype = classifyAgingArchetype(player);
  const areaLabel = PRONE_AREA_KO[injuryProneArea];

  // 1. Medical & durability estimate (NO raw numbers!)
  let medicalEstimate: string;
  let medicalTone: HiddenScoutingNotes['medicalTone'];
  if (durability >= 89) {
    medicalTone = 'ironman';
    medicalEstimate =
      '강철 내구도 추정 — 장기 시즌과 빡빡한 연전 일정에서도 결장 없이 버텨낼 신뢰도가 매우 높습니다.';
  } else if (durability >= 76) {
    medicalTone = 'solid';
    medicalEstimate = areaLabel
      ? `전반적 내구도 양호 추정 — 다만 과거 ${areaLabel} 부위 피로 누적 시 예방적 관리가 권장됩니다.`
      : '내구도 양호 추정 — 큰 메디컬 위험 신호가 없는 안정적인 컨디션 관리가 가능한 체질로 평가됩니다.';
  } else if (durability >= 61) {
    medicalTone = 'caution';
    medicalEstimate = areaLabel
      ? `부상 주의군 추정 (${areaLabel} 부위 취약) — 백투백 연전 휴식 및 출전 시간 조절이 권장됩니다.`
      : '부상 주의군 추정 — 과도한 출전 시간 누적 시 잔부상 리스크가 높아지는 편으로 분석됩니다.';
  } else {
    medicalTone = 'fragile';
    medicalEstimate = areaLabel
      ? `고위험 메디컬 프로필 추정 (${areaLabel} 만성 리스크) — 철저한 로드 매니지먼트와 보수적 재활이 필수입니다.`
      : '고위험 메디컬 프로필 추정 — 잦은 장기 결장 위험이 높아 철저한 출전 관리가 필수적입니다.';
  }

  // 2. Hidden 18-tendency playstyle summary (NO raw numbers!)
  const styleTraits: string[] = [];
  if (tendencies.shotThree >= 52 && tendencies.catchAndShoot >= 68) {
    styleTraits.push('캐치앤슛 중심의 외곽 스페이싱');
  } else if (tendencies.shotThree >= 48 && tendencies.stepBack >= 42) {
    styleTraits.push('스텝백·풀업 기반의 자력 외곽 득점');
  } else if (tendencies.shotMid >= 42 && tendencies.pullUp >= 48) {
    styleTraits.push('미드레인지 풀업과 아이솔레이션');
  } else if (tendencies.shotRim >= 55) {
    styleTraits.push('림 어택과 페인트존 마무리');
  } else if (tendencies.shotPost >= 55) {
    styleTraits.push('포스트업 거점 공략');
  }

  if (tendencies.passOut >= 62 && tendencies.touches >= 65) {
    styleTraits.push('높은 볼 점유율과 팀원 창출');
  } else if (tendencies.drawFoul >= 55) {
    styleTraits.push('적극적인 컨택 자유투 유도');
  } else if (tendencies.transition >= 65) {
    styleTraits.push('빠른 트랜지션 속공 전개');
  }

  if (tendencies.passInterception >= 56 || tendencies.onBallSteal >= 55) {
    styleTraits.push('공격적인 패스 레인 차단·스틸 시도');
  } else if (tendencies.contestShot >= 72) {
    styleTraits.push('적극적인 림·외곽 슛 컨테스트');
  } else if (tendencies.crashGlass >= 55) {
    styleTraits.push('끈질긴 공격 리바운드 가담');
  }

  const playstyleEstimate =
    styleTraits.length > 0
      ? `실전 성향 관찰: ${styleTraits.slice(0, 3).join(' · ')} 비중이 두드러집니다.`
      : '실전 성향 관찰: 팀 전술 흐름에 맞춰 무리 없이 역할을 수행하는 균형 잡힌 플레이 성향입니다.';

  // 3. Hidden growth potential & work ethic impression (NO raw numbers!)
  const gap = potential - player.ovr;
  const ethicDesc =
    workEthic >= 90
      ? '최상위권 훈련 태도'
      : workEthic >= 80
        ? '성실한 훈련 습관'
        : workEthic >= 70
          ? '무난한 자기관리'
          : '기복 있는 훈련 집중도';

  let growthEstimate: string;
  if (player.age <= 24) {
    if (gap >= 9) {
      growthEstimate = `${ethicDesc} 보유 — 꾸준한 주전 출전 기회가 주어지면 프랜차이즈 핵심급으로 도약할 잠재력이 엿보입니다.`;
    } else if (gap >= 4) {
      growthEstimate = `${ethicDesc} 보유 — 실전 경험을 쌓으면 로테이션 상위권 이상으로 성장할 여지가 충분해 보입니다.`;
    } else {
      growthEstimate = `${ethicDesc} 보유 — 현재 기량이 이미 완성형에 가까워 폭발적 도약보다는 세밀한 효율 개선이 기대됩니다.`;
    }
  } else if (player.age <= 28) {
    growthEstimate =
      workEthic >= 86 && gap >= 2
        ? `${ethicDesc} 보유 — 전성기 초입에서 뒤늦게 만개할 가능성도 조심스럽게 점쳐집니다.`
        : `${ethicDesc} 보유 — 현재 전성기 기량을 안정적으로 유지하며 팀 전술 완성도를 높이는 단계입니다.`;
  } else {
    growthEstimate = `${ethicDesc} 보유 — 노련한 경기 운영으로 신체 하락을 상쇄하며 베테랑 리더십을 발휘할 시기입니다.`;
  }

  // 4. Longevity & Clutch outlook (NO raw numbers!)
  const lonDesc =
    declineSlope <= 0.88 || archetype === 'skill_shooter' || archetype === 'iq_playmaker'
      ? '기술·BQ 비중이 높아 커리어 후반부에도 완만한 에이징 커브가 기대됩니다'
      : declineSlope >= 1.15 || archetype === 'athletic_slasher'
        ? '폭발적 운동능력 의존도가 커서 커리어 후반 급격한 신체 하락과 대형 부상 여파에 대비가 필요합니다'
        : '균형 잡힌 신체·기술 조합으로 표준적인 에이징 궤적을 따를 전망입니다';

  const clutchDesc =
    clutch >= 88
      ? '승부처 강심장 기질이 뚜렷해 접전 클러치 상황에서 높은 신뢰를 줍니다.'
      : clutch >= 75
        ? '접전 상황에서도 평정심을 잃지 않고 제 몫을 해내는 편입니다.'
        : '큰 경기 압박감 속에서는 간혹 기복이 나타날 수 있다는 스카우팅 의견입니다.';

  return {
    medicalEstimate,
    medicalTone,
    playstyleEstimate,
    growthEstimate,
    longevityClutchEstimate: `${lonDesc}. ${clutchDesc}`,
  };
}

export type ProgressionTrajectory =
  | 'breakout'
  | 'late_bloomer'
  | 'steady'
  | 'plateau'
  | 'bust'
  | 'prime'
  | 'aging'
  | 'cliff';

export interface RealisticProgressionResult {
  nextRatings: PlayerRatings;
  nextSubRatings: PlayerSubRatings;
  nextBadges: PlayerBadge[];
  badgeChanges: string[];
  nextOvr: number;
  ovrDelta: number;
  ratingDeltas: PlayerRatings;
  agingArchetype: AgingArchetype;
  reasonLabel: string;
  ratingDiffSummary: string;
  shouldRetire: boolean;
  appliedMajorInjuryPenalty: boolean;
  hadAgingCliff: boolean;
  trajectory: ProgressionTrajectory;
  /** Phase 22: 이번 오프시즌 발동된 히든 아키타입 코드 (HD-05 레이트 블루머 등) */
  hiddenTriggered: string[];
  /** Phase 22: 진짜 잠재력(히든) 한계에 도달해 성장이 멈췄는지 */
  hitPotentialCap: boolean;
}

/**
 * Realistic NBA 2K 30-Attribute Growth & Aging Curve 2.0:
 * - Independently evolves all 30 sub-attributes (speed/agility/vertical decline earliest;
 *   threePoint/midRange/freeThrow/postControl/passVision/IQ/strength/boxout hold into late 30s)
 * - Links 1st-team MPG (20+ MPG = full trajectory; <8 MPG without G-League = DNP bench rust!)
 * - Strictly ZERO-BONUS G-League (0% growth boost — only neutralizes 1st-team bench DNP rust)
 * - Ultra-High-Variance Youth (<=24): 12~15% Bust/Regression (-1..-3), 11~15% Breakout (+3..+5),
 *   Steady (+1..+2), Plateau (0)
 * - Rare Late Bloomers (age 24..27, high workEthic, OVR <= 82): +3..+5 jump
 * - Age 32+ Slashers & Glass Veterans (durability < 60) suffer steep Aging Cliffs (-5..-7 OVR +
 *   physical badge downgrades) on major/season injury while skill/BQ badges stay resilient
 */
export function computeRealisticPlayerProgression(params: {
  player: Player;
  devBoost?: number;
  facilityYouthBonus?: number;
  seasonMpg?: number;
  seasonGp?: number;
  gLeagueGp?: number;
  rng?: () => number;
  /** Phase 22: 선수 보유 히든 아키타입 코드 (HD-05/06 성장 이벤트) */
  hiddenCodes?: string[];
  /** Phase 22: 팀에 HD-13 멘토 촉매자(30+ 베테랑) 존재 → 25세 이하 성장 가속 */
  mentorBoost?: boolean;
}): RealisticProgressionResult {
  const { player } = params;
  const rand = params.rng ?? Math.random;
  const devBoost = params.devBoost ?? 0;
  const facilityYouthBonus = params.facilityYouthBonus ?? 0;
  const nextAge = player.age + 1;
  const archetype = classifyAgingArchetype(player);
  const hasNative2K = Boolean(player.subRatings && player.hiddenProfile);
  const { subRatings: origSub, badges: origBadges, hiddenProfile } = ensurePlayer2KProfile(player);
  const r = player.ratings;

  const seasonMpg = params.seasonMpg;
  const seasonGp = params.seasonGp;
  const gLeagueGp = params.gLeagueGp ?? player.gLeagueStats?.gp ?? 0;

  // 1st-team playing time vs bench DNP rust (G-League ONLY prevents rust, ZERO growth bonus!)
  const hasPlayingTimeInfo = seasonMpg !== undefined;
  const playedMeaningfulNbaMins = !hasPlayingTimeInfo || (seasonMpg! >= 18 && (seasonGp ?? 35) >= 20);
  const hasBenchDnpRust =
    hasPlayingTimeInfo &&
    seasonMpg! < 8 &&
    gLeagueGp < 10 &&
    !player.gLeagueAssigned &&
    !player.injury;

  // Check if player suffered a NEW unapplied major/season-ending injury this past season
  const hasActiveSeasonEnding = player.injury?.severity === 'season';
  const hadMajorInjury =
    hasActiveSeasonEnding ||
    (player.injuryHistory ?? []).some((h) => h.gamesMissed >= 15 && !h.agingApplied);

  // Realistic NBA retirement check
  const careerEndingRetire =
    hasActiveSeasonEnding &&
    nextAge >= 36 &&
    ((player.ovr < 78 && rand() < 0.85) || (player.ovr < 84 && rand() < 0.55));
  const shouldRetire =
    careerEndingRetire ||
    nextAge >= 42 ||
    (nextAge >= 40 && player.ovr < 84) ||
    (nextAge >= 38 && player.ovr < 78) ||
    (nextAge >= 36 && player.ovr < 71 && rand() < 0.55);

  const isSuperstar = player.ovr >= 90;
  const isAllStar = player.ovr >= 85;
  const isGracefulAger = archetype === 'skill_shooter' || archetype === 'iq_playmaker';
  const isAthleticCliff = archetype === 'athletic_slasher';
  const isGlassVeteran = hiddenProfile.durability < 60;
  const hadAgingCliff =
    hadMajorInjury &&
    nextAge >= 32 &&
    (isAthleticCliff || isGlassVeteran || hasActiveSeasonEnding);

  const nextSub: PlayerSubRatings = { ...origSub };
  const addSub = (key: keyof PlayerSubRatings, delta: number, floor = 28, ceil = 99) => {
    nextSub[key] = clamp(nextSub[key] + delta, floor, ceil);
  };

  let reasonLabel = '전성기 기량 유지';
  let trajectory: ProgressionTrajectory = 'prime';
  const hiddenCodes = params.hiddenCodes ?? [];
  const hiddenTriggered: string[] = [];
  let hitPotentialCap = false;
  let lateBloomerHd = false;
  // 진짜 잠재력(히든) — 드래프트 템플릿(SS/AS/RP)과 무관하게 붐/버스트가 반영된 값
  const trueCeiling = Math.max(hiddenProfile.potential, player.rookieMeta?.trueCeiling ?? 0);
  const mentorBoost = Boolean(params.mentorBoost) && nextAge <= 25;

  // ---------------- PHASE 1: ULTRA-HIGH-VARIANCE YOUTH (AGE <= 24) ----------------
  if (nextAge <= 24) {
    const potGap = Math.max(0, trueCeiling - player.ovr);
    const overratedGap = Math.max(0, player.ovr - trueCeiling);
    const ethicNorm = (hiddenProfile.workEthic - 78) / 20; // ~ -1.0 .. +1.0

    // Base probabilities: Bust 12~15%, Breakout 11~15%, Steady ~50%, Plateau ~22%
    // Phase 24: 스카우팅 과대평가(ovr > trueCeiling) 유망주는 NBA 적응 실패로 하락 확률이 크게 오른다.
    const bustProb =
      overratedGap > 0
        ? clamp(56 + overratedGap * 6 - ethicNorm * 4 + (hasBenchDnpRust ? 10 : 0), 54, 85) / 100
        : clamp(
            13.5 - ethicNorm * 3.5 - (playedMeaningfulNbaMins ? 1.5 : -2.5) + (hasBenchDnpRust ? 7.0 : 0) - (potGap >= 10 ? 2.5 : 0),
            8,
            26
          ) / 100;
    const breakoutProb =
      overratedGap > 0
        ? 0
        : player.ovr >= 91
          ? 0.03
          : clamp(
              12.0 +
                ethicNorm * 3.5 +
                facilityYouthBonus * 2.0 +
                (potGap >= 8 ? 4.0 : 0) +
                (potGap >= 12 && nextAge <= 23 ? 4.0 : 0) +
                (mentorBoost ? 4.0 : 0) -
                (hasBenchDnpRust ? 8.0 : 0),
              3,
              24
            ) / 100;
    const steadyProb = overratedGap > 0 ? 0 : hasBenchDnpRust ? 0.34 : 0.50;
    const steadyEnd = Math.min(0.72, breakoutProb + steadyProb);
    const bustEnd = Math.min(0.92, steadyEnd + bustProb);

    const roll = rand();
    let baseGrowth = 0;

    if (roll < breakoutProb) {
      trajectory = 'breakout';
      baseGrowth = nextAge <= 22 ? (potGap >= 12 ? 5 : potGap >= 8 ? 4 : 3) : potGap >= 12 ? 4 : 3;
      if (player.ovr >= 88) baseGrowth = Math.min(baseGrowth, 2);
      reasonLabel =
        player.rookieMeta && player.rookieMeta.yearsPro < 4
          ? '루키 잠재력 대폭 개화 (브레이크아웃)'
          : facilityYouthBonus > 0
            ? '유망주 브레이크아웃 급성장 (시설 시너지)'
            : '유망주 브레이크아웃 급성장';
    } else if (roll < steadyEnd) {
      trajectory = 'steady';
      baseGrowth = (nextAge <= 22 && potGap >= 5) || potGap >= 12 ? 2 : 1;
      if (player.ovr >= 91) baseGrowth = rand() < 0.35 ? 1 : 0;
      else if (player.ovr >= 86) baseGrowth = Math.min(baseGrowth, 1);
      reasonLabel =
        player.gLeagueAssigned || gLeagueGp >= 10
          ? 'G-리그 실전 유지 · 표준 성장 구간 (보너스 0%)'
          : facilityYouthBonus > 0
            ? '젊은 코어 꾸준한 성장 + 시설 시너지'
            : '젊은 코어 꾸준한 성장';
    } else if (roll < bustEnd) {
      // Realistic bust / sophomore slump / bench-rust regression (12~15% baseline)
      trajectory = 'bust';
      baseGrowth =
        overratedGap >= 4
          ? -3
          : overratedGap > 0
            ? -2
            : hasBenchDnpRust
              ? -2
              : rand() < 0.55
                ? -1
                : -2;
      reasonLabel = hasBenchDnpRust
        ? '1군 DNP 방치 퇴보 (실전 감각 저하)'
        : overratedGap > 0
          ? '프로 적응 난항 · 기대치 대비 하락 (버스트 주의)'
          : '유망주 성장 부진 · 역성장 (버스트 주의)';
    } else {
      trajectory = 'plateau';
      baseGrowth = 0;
      reasonLabel = hasBenchDnpRust
        ? '출전 시간 부족 · 성장 정체'
        : '성장 정체기 (전술·경험 축적)';
    }

    // Phase 22: 진짜 잠재력 한계 도달 → 성장 정지 (SS/AS 템플릿이어도 잠재력이 낮으면 여기서 멈춤)
    if (potGap <= 0 && baseGrowth > 0) {
      baseGrowth = 0;
      trajectory = 'plateau';
      hitPotentialCap = true;
      reasonLabel = '잠재력 한계 도달 · 성장 정체';
    }
    if (mentorBoost && baseGrowth > 0) {
      reasonLabel = `${reasonLabel} · 베테랑 멘토 효과`;
    }

    const coachPlus = devBoost > 0 && baseGrowth > 0 && rand() < 0.45 ? 1 : 0;
    const jitter = () => (rand() < 0.28 ? 1 : rand() < 0.72 ? 0 : -1);

    for (const field of SUB_RATING_FIELDS) {
      if (trajectory === 'bust') {
        const drop = field.agingClass === 'athletic' ? (rand() < 0.4 ? -1 : 0) : baseGrowth + (rand() < 0.35 ? -1 : 0);
        addSub(field.key, drop);
      } else if (trajectory === 'plateau') {
        const micro =
          field.key === 'shotIQ' || field.key === 'passIQ' || field.key === 'helpDefIQ'
            ? rand() < 0.45 ? 1 : 0
            : rand() < 0.25 ? 1 : rand() < 0.75 ? 0 : -1;
        addSub(field.key, micro);
      } else {
        const athCap = field.agingClass === 'athletic' ? (nextAge <= 22 ? Math.min(2, baseGrowth) : rand() < 0.28 ? 1 : 0) : baseGrowth + coachPlus;
        const skillLift =
          field.key === 'shotIQ' || field.key === 'passIQ' || field.key === 'helpDefIQ'
            ? Math.max(1, baseGrowth)
            : athCap + jitter();
        addSub(field.key, skillLift);
      }
    }
  }
  // ---------------- PHASE 2: PRIME PEAK & RARE LATE BLOOMERS (AGE 25..29) ----------------
  else if (nextAge <= 29) {
    // Phase 22 HD-05 레이트 블루머: 26~29세 특정 오프시즌 1회성 급성장 (+4~6)
    const hd05 = hiddenCodes.includes('HD-05') && nextAge >= 26 && !hasBenchDnpRust;
    if (hd05 && rand() < 0.45) {
      lateBloomerHd = true;
      hiddenTriggered.push('HD-05');
    }
    const lateBloomEligible =
      nextAge <= 27 &&
      player.ovr <= 82 &&
      hiddenProfile.workEthic >= 82 &&
      playedMeaningfulNbaMins &&
      !hasBenchDnpRust;
    const lateBloomProb = lateBloomEligible ? 0.075 + (hiddenProfile.workEthic - 82) * 0.003 + facilityYouthBonus * 0.015 : 0;

    if (lateBloomerHd || (lateBloomEligible && rand() < lateBloomProb)) {
      trajectory = 'late_bloomer';
      reasonLabel = lateBloomerHd
        ? '숨은 기질 각성 · 레이트 블루머 급성장 (HD)'
        : '대기만성형 늦깎이 급상승 (버틀러·브런슨형)';
      const hdExtra = lateBloomerHd ? 2 : 0;
      for (const field of SUB_RATING_FIELDS) {
        if (field.agingClass === 'athletic') {
          addSub(field.key, rand() < 0.5 ? 1 : 0);
        } else if (field.agingClass === 'skill') {
          addSub(field.key, 3 + hdExtra + (rand() < 0.45 ? 1 : 0));
        } else {
          addSub(field.key, 2 + hdExtra + (rand() < 0.5 ? 1 : 0));
        }
      }
    } else {
      trajectory = 'prime';
      reasonLabel = hasBenchDnpRust ? '벤치 DNP 장기화 · 경기 감각 저하' : '전성기 기량 유지 · BQ 상승';
      const pastPeak = nextAge > hiddenProfile.peakAge;
      for (const field of SUB_RATING_FIELDS) {
        if (hasBenchDnpRust) {
          addSub(field.key, field.agingClass === 'skill' ? (rand() < 0.4 ? -1 : 0) : -1);
        } else if (field.agingClass === 'athletic') {
          const dropChance = pastPeak ? 0.65 : nextAge >= 28 ? 0.45 : 0.15;
          addSub(field.key, rand() < dropChance ? -1 : 0);
        } else if (field.key === 'shotIQ' || field.key === 'passIQ' || field.key === 'helpDefIQ') {
          addSub(field.key, rand() < 0.48 ? 1 : 0);
        } else if (field.agingClass === 'skill') {
          addSub(field.key, rand() < 0.3 ? 1 : rand() < 0.88 ? 0 : -1);
        } else {
          addSub(field.key, rand() < 0.22 ? 1 : rand() < 0.78 ? 0 : -1);
        }
      }
    }
  }
  // ---------------- PHASE 3: EARLY 30s (AGE 30..33) ----------------
  else if (nextAge <= 33) {
    trajectory = 'aging';
    const lonMult = (isSuperstar ? 0.58 : isAllStar ? 0.8 : 1.0) * hiddenProfile.declineSlope;
    const ageFactor = nextAge >= 32 ? 1.25 : 0.85;

    for (const field of SUB_RATING_FIELDS) {
      if (field.agingClass === 'athletic') {
        const rawDrop = (isAthleticCliff ? 3.5 : isGracefulAger ? 1.6 : 2.4) * lonMult * ageFactor;
        addSub(field.key, -Math.max(1, Math.round(rawDrop)));
      } else if (field.agingClass === 'mixed') {
        const rawDrop = (isAthleticCliff ? 2.4 : isGracefulAger ? 0.8 : 1.5) * lonMult * ageFactor;
        addSub(field.key, -Math.round(rawDrop));
      } else {
        // Skill & IQ & Strength & Boxout hold strong or even tick up!
        if (field.key === 'shotIQ' || field.key === 'passIQ' || field.key === 'helpDefIQ') {
          addSub(field.key, rand() < 0.62 ? 1 : 0);
        } else if (
          field.key === 'threePoint' ||
          field.key === 'midRange' ||
          field.key === 'freeThrow' ||
          field.key === 'postControl' ||
          field.key === 'strength' ||
          field.key === 'boxout'
        ) {
          addSub(field.key, isGracefulAger ? (rand() < 0.4 ? 1 : 0) : rand() < 0.25 ? 1 : rand() < 0.86 ? 0 : -1);
        } else {
          addSub(field.key, isGracefulAger ? 0 : rand() < 0.72 ? 0 : -1);
        }
      }
    }

    if (isSuperstar) reasonLabel = '슈퍼스타 롱제비티 (BQ·슈팅 유지 · 신체 소폭 하락)';
    else if (isGracefulAger) reasonLabel = '슈팅·BQ 기반 완만한 에이징';
    else if (isAthleticCliff) reasonLabel = '운동능력 선행 하락 (슬래셔 주의)';
    else reasonLabel = '30대 초반 신체 소폭 하락 · 노련미 보완';
  }
  // ---------------- PHASE 4: VETERAN TWILIGHT (AGE 34+) ----------------
  else {
    trajectory = 'aging';
    const yearsPast33 = nextAge - 33;
    const lonMult = (isSuperstar ? 0.64 : isAllStar ? 0.84 : 1.0) * hiddenProfile.declineSlope;

    for (const field of SUB_RATING_FIELDS) {
      if (field.agingClass === 'athletic') {
        const drop = Math.min(7, Math.max(2, Math.round((2.8 + yearsPast33 * 1.0) * lonMult)));
        addSub(field.key, -drop);
      } else if (field.agingClass === 'mixed') {
        const drop = Math.min(5, Math.max(1, Math.round((1.7 + yearsPast33 * 0.72) * lonMult)));
        addSub(field.key, -drop);
      } else {
        // Skill / IQ / Strength / Boxout longevity in late 30s
        if (field.key === 'shotIQ' || field.key === 'passIQ' || field.key === 'helpDefIQ') {
          addSub(field.key, nextAge <= 37 ? (rand() < 0.35 ? 1 : 0) : -1);
        } else if (
          (field.key === 'threePoint' ||
            field.key === 'freeThrow' ||
            field.key === 'midRange' ||
            field.key === 'postControl' ||
            field.key === 'passVision' ||
            field.key === 'boxout') &&
          nextAge <= 37
        ) {
          addSub(field.key, isGracefulAger ? (rand() < 0.75 ? 0 : -1) : rand() < 0.55 ? 0 : -1);
        } else {
          addSub(field.key, -Math.max(1, Math.round(yearsPast33 * 0.55 * lonMult)));
        }
      }
    }

    reasonLabel = isSuperstar
      ? '베테랑 레전드 황혼기 (기술·IQ로 버팀)'
      : isGracefulAger
        ? '노장 슈터·리더형 (스피드↓ · 슈팅·BQ 유지)'
        : '베테랑 에이징 커브 (피지컬·체력 하락)';
  }

  // ---------------- MAJOR INJURY / 32+ AGING CLIFF ----------------
  if (hadAgingCliff) {
    trajectory = 'cliff';
    addSub('speed', -7);
    addSub('agility', -7);
    addSub('vertical', -8);
    addSub('drivingDunk', -8);
    addSub('speedWithBall', -6);
    addSub('perimeterDef', -5);
    addSub('drivingLayup', -4);
    addSub('stamina', -5);
    addSub('hustle', -4);
    addSub('offDribbleShot', -3);
    reasonLabel = `${reasonLabel} · ⚠️ 대형 부상 에이징 절벽 (운동능력·신체 뱃지 급락)`;
  } else if (hadMajorInjury) {
    const sev = nextAge >= 29 ? 3 : 1;
    addSub('speed', -sev);
    addSub('agility', -sev);
    addSub('vertical', -(sev + 1));
    addSub('drivingDunk', -sev);
    if (nextAge >= 30) addSub('perimeterDef', -2);
    reasonLabel = `${reasonLabel} · 대형 부상 여파`;
  }

  // Phase 22 HD-06 원이어 원더: 계약해 종료 후 반동 하락 (스킬 -2)
  if (hiddenCodes.includes('HD-06') && player.isExpiring) {
    for (const field of SUB_RATING_FIELDS) {
      if (field.agingClass === 'skill') addSub(field.key, -2);
    }
    reasonLabel = `${reasonLabel} · 계약해 이후 반동`;
  }

  const nextMasterFromSub = aggregateMasterRatings(nextSub);
  const { nextBadges, badgeChanges } = evolvePlayerBadgesOnProgression(
    origBadges,
    nextSub,
    hiddenProfile.tendencies,
    hiddenProfile,
    player.pos,
    hadAgingCliff
  );

  let nextRatings: PlayerRatings;
  let nextOvr: number;

  if (hasNative2K) {
    nextRatings = nextMasterFromSub;
    const rawOvr = computeOvrBreakdown(nextSub, nextBadges, player.pos).totalOvr;
    // Guard single-summer delta into realistic NBA envelope
    const maxUp = lateBloomerHd ? 6 : trajectory === 'breakout' || trajectory === 'late_bloomer' ? 5 : 3;
    const maxDown = hadAgingCliff ? 7 : trajectory === 'bust' ? 3 : nextAge >= 35 ? 5 : 4;
    let clampedOvr = clamp(rawOvr, Math.max(60, player.ovr - maxDown), Math.min(98, player.ovr + maxUp));

    // Guarantee authentic visible outcome on cliff / late bloomer / bust
    if (hadAgingCliff && player.ovr - clampedOvr < 5) {
      clampedOvr = Math.max(60, player.ovr - 5);
    } else if (trajectory === 'late_bloomer' && clampedOvr - player.ovr < (lateBloomerHd ? 4 : 3)) {
      clampedOvr = Math.min(92, player.ovr + (lateBloomerHd ? 4 : 3));
    } else if (trajectory === 'bust' && clampedOvr >= player.ovr) {
      clampedOvr = Math.max(60, player.ovr - 1);
    }
    // Phase 22: 24세 이하 성장은 진짜 잠재력(히든)을 넘지 못함
    if (nextAge <= 24 && trueCeiling > 0 && clampedOvr > Math.max(player.ovr, trueCeiling)) {
      clampedOvr = Math.max(player.ovr, trueCeiling);
      hitPotentialCap = true;
    }
    // Phase 24 (10시즌 아키타입 감사): 25~29세 프라임도 진짜 잠재력 +1 을 넘지 못함.
    // 캡이 없을 때 R19·R41·R52 지명자가 IQ·스킬 미세 상승 누적으로 90+ 에 도달해 SS 비율이 8%까지 부풀었다.
    // 레이트 블루머(HD-05 포함)는 '숨은 상한 돌파' 서사이므로 예외.
    else if (
      nextAge <= 29 &&
      trajectory !== 'late_bloomer' &&
      trueCeiling > 0 &&
      clampedOvr > Math.max(player.ovr, trueCeiling + 1)
    ) {
      clampedOvr = Math.max(player.ovr, trueCeiling + 1);
      hitPotentialCap = true;
    }
    nextOvr = clampedOvr;
  } else {
    // Legacy unit-test mocks without subRatings: preserve smooth delta relative to original mock ratings/OVR
    const baseOrigMaster = aggregateMasterRatings(origSub);
    nextRatings = {
      off: clamp(r.off + (nextMasterFromSub.off - baseOrigMaster.off), 50, 99),
      def: clamp(r.def + (nextMasterFromSub.def - baseOrigMaster.def), 50, 99),
      sht: clamp(r.sht + (nextMasterFromSub.sht - baseOrigMaster.sht), 50, 99),
      ply: clamp(r.ply + (nextMasterFromSub.ply - baseOrigMaster.ply), 50, 99),
      ath: clamp(r.ath + (nextMasterFromSub.ath - baseOrigMaster.ath), 45, 99),
      iq: clamp(r.iq + (nextMasterFromSub.iq - baseOrigMaster.iq), 52, 99),
    };
    const dOff = nextRatings.off - r.off;
    const dDef = nextRatings.def - r.def;
    const dSht = nextRatings.sht - r.sht;
    const dPly = nextRatings.ply - r.ply;
    const dAth = nextRatings.ath - r.ath;
    const dIq = nextRatings.iq - r.iq;
    const weightedStep = Math.round(dOff * 0.25 + dDef * 0.18 + dSht * 0.18 + dPly * 0.13 + dAth * 0.13 + dIq * 0.13);
    let step = weightedStep;
    if (hadAgingCliff) step = Math.min(-5, step);
    else if (trajectory === 'late_bloomer') step = Math.max(3, step);
    else if (trajectory === 'bust') step = Math.min(-1, step);
    nextOvr = clamp(player.ovr + step, 60, 98);
  }

  const actualDeltas: PlayerRatings = {
    off: nextRatings.off - r.off,
    def: nextRatings.def - r.def,
    sht: nextRatings.sht - r.sht,
    ply: nextRatings.ply - r.ply,
    ath: nextRatings.ath - r.ath,
    iq: nextRatings.iq - r.iq,
  };
  const actualOvrDelta = nextOvr - player.ovr;

  const diffTags = (
    [
      ['OFF', actualDeltas.off],
      ['DEF', actualDeltas.def],
      ['SHT', actualDeltas.sht],
      ['PLY', actualDeltas.ply],
      ['ATH', actualDeltas.ath],
      ['IQ', actualDeltas.iq],
    ] as [string, number][]
  )
    .filter(([, d]) => d !== 0)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 3)
    .map(([k, d]) => `${k} ${d > 0 ? `+${d}` : d}`);

  const ratingDiffSummary =
    diffTags.length > 0 ? diffTags.join(' · ') : '전 능력치 안정 유지';

  return {
    nextRatings,
    nextSubRatings: nextSub,
    nextBadges,
    badgeChanges,
    nextOvr,
    ovrDelta: actualOvrDelta,
    ratingDeltas: actualDeltas,
    agingArchetype: archetype,
    reasonLabel,
    ratingDiffSummary,
    shouldRetire,
    appliedMajorInjuryPenalty: hadMajorInjury,
    hadAgingCliff,
    trajectory,
    hiddenTriggered,
    hitPotentialCap,
  };
}
