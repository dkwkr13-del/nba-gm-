import type { AgingArchetype, Player, PlayerRatings } from '../types/game';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

/**
 * Classifies a player's aging archetype from their skill profile and position.
 * Real NBA longevity depends heavily on shooting & IQ vs pure vertical athleticism.
 */
export function classifyAgingArchetype(player: Player): AgingArchetype {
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

export interface RealisticProgressionResult {
  nextRatings: PlayerRatings;
  nextOvr: number;
  ovrDelta: number;
  ratingDeltas: PlayerRatings;
  agingArchetype: AgingArchetype;
  reasonLabel: string;
  ratingDiffSummary: string;
  shouldRetire: boolean;
  appliedMajorInjuryPenalty: boolean;
}

/**
 * Realistic NBA Multi-Attribute Growth & Aging Curve Engine (§55 완전판):
 * - Separates physical decline (`ath`, `def`) from skill longevity (`sht`, `iq`, `ply`)
 * - Applies archetype-specific aging (Shooters/Playmakers age gracefully; Athletic Slashers drop steeper post-31)
 * - Protects elite superstars (OVR >= 90) with realistic "Superstar Longevity" (Curry/KD/LeBron curve)
 * - Accounts for NEW major/season-ending injuries exactly ONCE (`!h.agingApplied`), never compounding forever
 * - Models realistic youth trajectories (Breakout / Steady / Plateau) + rookie ceiling gravitation
 */
export function computeRealisticPlayerProgression(params: {
  player: Player;
  devBoost?: number;
  facilityYouthBonus?: number;
  rng?: () => number;
}): RealisticProgressionResult {
  const { player } = params;
  const rand = params.rng ?? Math.random;
  const devBoost = params.devBoost ?? 0;
  const facilityYouthBonus = params.facilityYouthBonus ?? 0;
  const nextAge = player.age + 1;
  const archetype = classifyAgingArchetype(player);
  const r = player.ratings;

  // Check if player suffered a NEW unapplied major/season-ending injury this past season
  const hasActiveSeasonEnding = player.injury?.severity === 'season';
  const hadMajorInjury =
    hasActiveSeasonEnding ||
    (player.injuryHistory ?? []).some((h) => h.gamesMissed >= 15 && !h.agingApplied);

  // Realistic NBA retirement check:
  // Role players retire earlier (36~39 if OVR <= 74), superstars can play to 39~42,
  // and 36+ veterans suffering a season-ending tear face realistic career-ending retirement risk.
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

  const deltas: PlayerRatings = { off: 0, def: 0, sht: 0, ply: 0, ath: 0, iq: 0 };
  let reasonLabel = '전성기 기량 유지';

  // ---------------- PHASE 1: YOUTH DEVELOPMENT (AGE <= 24) ----------------
  if (nextAge <= 24) {
    // Determine growth trajectory: Rookie Ceiling / Breakout / Steady / Plateau
    const roll = rand();
    let tierBase = 1;
    if (player.rookieMeta && player.rookieMeta.yearsPro < 4 && player.ovr < player.rookieMeta.trueCeiling) {
      const gap = player.rookieMeta.trueCeiling - player.ovr;
      tierBase = Math.max(1, Math.min(4, Math.round(gap * 0.30)));
      reasonLabel =
        tierBase >= 3
          ? '루키 잠재력 대폭 개화'
          : facilityYouthBonus > 0
            ? '루키 성장 + 트레이닝 시설'
            : '루키 스케일 성장 구간';
    } else if (roll < 0.14 + facilityYouthBonus * 0.04) {
      // Breakout season!
      tierBase = nextAge <= 22 ? 3 : 2;
      reasonLabel = facilityYouthBonus > 0 ? '유망주 브레이크아웃 (시설 시너지)' : '유망주 브레이크아웃 급성장';
    } else if (roll < 0.70) {
      tierBase = nextAge <= 22 ? 2 : 1;
      reasonLabel = facilityYouthBonus > 0 ? '젊은 코어 성장 + 트레이닝 시설' : '젊은 코어 꾸준한 성장';
    } else {
      // Realistic plateau — not every young player explodes
      tierBase = 0;
      reasonLabel = '성장 정체기 (전술·경험 축적)';
    }

    // Elite-OVR diminishing returns: already-elite young stars (86~92+) grow much more slowly
    if (player.ovr >= 91) {
      tierBase = Math.min(tierBase, rand() < 0.35 ? 1 : 0);
    } else if (player.ovr >= 86) {
      tierBase = Math.max(0, tierBase - 1);
    }

    const bonus = (devBoost > 0 ? 1 : 0) + (facilityYouthBonus > 0 && rand() < 0.55 ? 1 : 0);
    const jitter = () => (rand() < 0.28 ? 1 : rand() < 0.72 ? 0 : -1);

    deltas.off = tierBase === 0 ? jitter() : Math.max(0, tierBase + bonus + jitter());
    deltas.sht = tierBase === 0 ? (rand() < 0.3 ? 1 : 0) : Math.max(0, tierBase + (rand() < 0.35 ? 1 : 0) + (facilityYouthBonus > 0 ? 1 : 0));
    deltas.iq = tierBase === 0 ? (rand() < 0.45 ? 1 : 0) : Math.max(1, tierBase + (rand() < 0.35 ? 1 : 0));
    deltas.ply = tierBase === 0 ? jitter() : Math.max(0, tierBase + jitter());
    deltas.def = tierBase === 0 ? jitter() : Math.max(0, tierBase + (devBoost > 0 ? 1 : 0) + jitter());
    // Athleticism peaks early (20~23), then stabilizes
    deltas.ath = nextAge <= 22 ? Math.max(0, Math.min(2, tierBase)) : rand() < 0.3 ? 1 : 0;
  }
  // ---------------- PHASE 2: PRIME PEAK & LATE BLOOMERS (AGE 25..29) ----------------
  else if (nextAge <= 29) {
    const lateBloomer = nextAge <= 27 && player.ovr <= 80 && rand() < 0.12 + facilityYouthBonus * 0.03;
    if (lateBloomer) {
      deltas.off = 2;
      deltas.sht = 2;
      deltas.iq = 2;
      deltas.ply = 1;
      deltas.def = 1;
      deltas.ath = 0;
      reasonLabel = '만개형 늦깎이 전성기 진입';
    } else {
      // Net ~0 prime maintenance: veteran BQ/shooting trade off with slight physical wear
      deltas.iq = rand() < 0.42 ? 1 : 0;
      deltas.sht = rand() < 0.30 ? 1 : rand() < 0.85 ? 0 : -1;
      deltas.ply = rand() < 0.25 ? 1 : rand() < 0.80 ? 0 : -1;
      deltas.off = rand() < 0.22 ? 1 : rand() < 0.74 ? 0 : -1;
      deltas.def = rand() < 0.20 ? 1 : rand() < 0.72 ? 0 : -1;
      deltas.ath = nextAge >= 28 ? (rand() < 0.60 ? -1 : 0) : rand() < 0.25 ? -1 : 0;
      reasonLabel = '전성기 기량 유지 · BQ 상승';
    }
  }
  // ---------------- PHASE 3: EARLY 30s — PHYSICAL DROP vs SKILL LONGEVITY (AGE 30..33) ----------------
  else if (nextAge <= 33) {
    const lonMult = isSuperstar ? 0.55 : isAllStar ? 0.78 : 1.0;

    // Athleticism drops first
    const rawAthDrop = (isAthleticCliff ? 3 : isGracefulAger ? 1.5 : 2.2) + (nextAge >= 32 ? 1 : 0);
    deltas.ath = -Math.max(1, Math.round(rawAthDrop * lonMult));

    // Defense declines moderately (rim anchors & high-IQ wings hold better)
    const rawDefDrop =
      archetype === 'rim_anchor' || isGracefulAger ? 1 : isAthleticCliff ? 2.5 : 1.6;
    deltas.def = -Math.round(rawDefDrop * lonMult * (nextAge >= 32 ? 1.15 : 0.8));

    // IQ & Shooting stay strong or even IMPROVE!
    deltas.iq = rand() < 0.65 ? 1 : 0;
    deltas.sht = isGracefulAger ? (rand() < 0.45 ? 1 : 0) : rand() < 0.3 ? 1 : rand() < 0.85 ? 0 : -1;
    deltas.ply = isGracefulAger ? 0 : rand() < 0.75 ? 0 : -1;

    // Offense cushioned by shooting & IQ
    const rawOffDrop = isGracefulAger ? 0.6 : isAthleticCliff ? 2.4 : 1.4;
    deltas.off = -Math.round(rawOffDrop * lonMult * (nextAge >= 32 ? 1.1 : 0.7));

    if (isSuperstar) reasonLabel = '슈퍼스타 롱제비티 (BQ·슈팅 유지)';
    else if (isGracefulAger) reasonLabel = '슈팅·BQ 기반 완만한 에이징';
    else if (isAthleticCliff) reasonLabel = '운동능력 저하 시작 (슬래셔 주의)';
    else reasonLabel = '30대 초반 신체 소폭 하락 · 노련미 보완';
  }
  // ---------------- PHASE 4: VETERAN TWILIGHT (AGE 34+) ----------------
  else {
    const yearsPast33 = nextAge - 33; // 1, 2, 3...
    const lonMult = isSuperstar ? 0.62 : isAllStar ? 0.82 : 1.0;

    deltas.ath = -Math.min(6, Math.max(2, Math.round((2.6 + yearsPast33 * 0.9) * lonMult)));
    deltas.def = -Math.min(5, Math.max(1, Math.round((1.8 + yearsPast33 * 0.75) * lonMult)));
    deltas.off = -Math.min(
      5,
      Math.max(1, Math.round(((isGracefulAger ? 1.1 : 2.1) + yearsPast33 * 0.7) * lonMult))
    );
    // Shooting & IQ remain elite assets even in late 30s!
    deltas.iq = nextAge <= 37 ? (rand() < 0.4 ? 1 : 0) : -1;
    deltas.sht = isGracefulAger && nextAge <= 36 ? (rand() < 0.7 ? 0 : -1) : -(rand() < 0.55 ? 1 : 0);
    deltas.ply = isGracefulAger && nextAge <= 36 ? (rand() < 0.65 ? 0 : -1) : -Math.max(1, Math.round(yearsPast33 * 0.6));

    reasonLabel = isSuperstar
      ? '베테랑 레전드 황혼기 (기술·IQ로 버팀)'
      : isGracefulAger
        ? '노장 슈터·리더형 (운동능력↓ · 슈팅 유지)'
        : '베테랑 에이징 커브 (체력·운동능력 하락)';
  }

  // Major injury residual athleticism impact
  if (hadMajorInjury) {
    deltas.ath -= nextAge >= 29 ? 2 : 1;
    if (nextAge >= 30) deltas.def -= 1;
    reasonLabel = `${reasonLabel} · 대형 부상 여파`;
  }

  const nextRatings: PlayerRatings = {
    off: clamp(r.off + deltas.off, 50, 99),
    def: clamp(r.def + deltas.def, 50, 99),
    sht: clamp(r.sht + deltas.sht, 50, 99),
    ply: clamp(r.ply + deltas.ply, 50, 99),
    ath: clamp(r.ath + deltas.ath, 45, 99),
    iq: clamp(r.iq + deltas.iq, 52, 99),
  };

  const actualDeltas: PlayerRatings = {
    off: nextRatings.off - r.off,
    def: nextRatings.def - r.def,
    sht: nextRatings.sht - r.sht,
    ply: nextRatings.ply - r.ply,
    ath: nextRatings.ath - r.ath,
    iq: nextRatings.iq - r.iq,
  };

  // Weighted OVR delta from individual attribute movements
  const weightedDelta =
    actualDeltas.off * 0.25 +
    actualDeltas.def * 0.18 +
    actualDeltas.sht * 0.18 +
    actualDeltas.ply * 0.13 +
    actualDeltas.ath * 0.13 +
    actualDeltas.iq * 0.13;

  const ovrStep = Math.round(weightedDelta);
  const nextOvr = clamp(player.ovr + ovrStep, 65, 98);
  const actualOvrDelta = nextOvr - player.ovr;

  // Build concise top-3 attribute diff summary (e.g., "ATH -3 · DEF -2 · IQ +1")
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
    nextOvr,
    ovrDelta: actualOvrDelta,
    ratingDeltas: actualDeltas,
    agingArchetype: archetype,
    reasonLabel,
    ratingDiffSummary,
    shouldRetire,
    appliedMajorInjuryPenalty: hadMajorInjury,
  };
}
