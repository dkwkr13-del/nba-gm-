import type {
  ActivityLog,
  CombineMeasurables,
  CombineStockMovement,
  DraftProspect,
  InboxMessage,
  OffseasonState,
  Player,
  PlayerRatings,
  PlayoffState,
  ProspectFogOfWarEstimate,
  ProspectMedicalReport,
  ProspectScoutReport,
  RookieCeilingProfile,
  ScoutingState,
  ScoutRegion,
  ScoutStaffMember,
  SkillGrade,
  Team,
} from '../../types/game';
import { addDaysIso } from '../../utils/format';

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function detectProspectRegion(origin: string): ScoutRegion {
  const parts = origin.split('→');
  const activeSide = parts[parts.length - 1].trim();
  const ncaaRx =
    /(duke|kentucky|kansas|arizona|maryland|arkansas|alabama|michigan|indiana|georgetown|louisville|uconn|ucla|unc|gonzaga|baylor|houston|texas|florida|villanova|stanford|freshman|ncaa)/i;
  if (ncaaRx.test(activeSide)) return 'domestic';
  const intlRx =
    /(해외|프랑스|스페인|세르비아|독일|말리|호주|유럽|이탈리아|그리스|리투아니아|브라질|캐나다|중국|일본|아르헨티나|overseas|europe|nbl|barcelona|bayern|partizan|nanterre|crvena|bourg|real madrid|international)/i;
  if (intlRx.test(origin)) return 'international';
  return 'domestic';
}

export function ratingToSkillGrade(v: number): SkillGrade {
  if (v >= 85) return 'S';
  if (v >= 78) return 'A';
  if (v >= 72) return 'B';
  if (v >= 65) return 'C';
  return 'D';
}

export function mediaTierFromRank(rank: number, id: string): string {
  // Media consensus has small noise so it isn't 100% identical to true talent
  const jitter = (hashString(id) % 5) - 2; // -2..+2
  const effRank = Math.max(1, rank + jitter);
  if (effRank <= 3) return '전체 1~3순위 최상위 유력';
  if (effRank <= 7) return '로터리 상위권 (Top 7 예상)';
  if (effRank <= 14) return '로터리 지명권 (8~14순위 예상)';
  if (effRank <= 22) return '1라운드 중반 예상';
  if (effRank <= 32) return '1라운드 후반 ~ 2라운드 초';
  if (effRank <= 55) return '2라운드 지명권 예상';
  return '2라운드 후반 / 투웨이 후보';
}

function buildMediaBlurb(prospect: DraftProspect): string {
  const cleanSummary = prospect.summary.replace(/\[|\]/g, '').trim();
  if (prospect.rank <= 5) {
    return `주요 드래프트 매체들이 최상위권 지명을 예측하는 화제의 유망주입니다. 공개 영상 기준 '${cleanSummary}' 특징이 돋보이나, NBA 수준 검증을 위해 현장 스카우팅이 필요합니다.`;
  }
  if (prospect.rank <= 14) {
    return `로터리 픽 후보군으로 거론되며 '${cleanSummary}' 스타일로 평가받습니다. 실제 슈팅 일관성과 수비 BQ는 현장 관찰 전까지 불확실합니다.`;
  }
  if (prospect.rank <= 30) {
    return `1라운드 중후반 롤플레이어·잠재력 픽으로 분류됩니다. 공개된 특징은 '${cleanSummary}'이며 스카우트 파견 시 숨은 스틸 여부를 판별할 수 있습니다.`;
  }
  return `언론 노출이 적은 중하위권 유망주입니다. '${cleanSummary}' 성향이 보고되었으며 직접 스카우팅해야 실제 천장을 가늠할 수 있습니다.`;
}

export function formatCeilingEstimate(potential: number, narrow: boolean): string {
  if (narrow) {
    if (potential >= 94) return '프랜차이즈 슈퍼스타 (All-NBA 1st급)';
    if (potential >= 90) return '올-NBA 컨텐더급 에이스';
    if (potential >= 86) return '멀티 올스타급 핵심 코어';
    if (potential >= 82) return '플레이오프 팀 확고한 주전';
    if (potential >= 78) return '견실한 주전 · 핵심 식스맨';
    return '안정적 로테이션 · 스페셜리스트';
  }
  if (potential >= 92) return '올스타급 ~ 프랜차이즈 슈퍼스타';
  if (potential >= 87) return '상위 주전 ~ 올스타 코어';
  if (potential >= 82) return '안정적 주전 ~ 올스타 다크호스';
  if (potential >= 77) return '핵심 로테이션 ~ 주전급';
  return '벤치 로테이션 ~ 육성 롤플레이어';
}

function formatFloorEstimate(ovr: number, potential: number): string {
  const base = ovr * 0.65 + potential * 0.35;
  if (base >= 85) return '최소 상위 주전급 보장';
  if (base >= 80) return '안정적 NBA 주전 · 6맨';
  if (base >= 75) return '견실한 로테이션 자원';
  return 'G리그 · 투웨이 적응 리스크 존재';
}

function formatReadiness(ovr: number): string {
  if (ovr >= 81) return 'NBA 즉시 주전 투입 가능';
  if (ovr >= 77) return '개막전 로테이션 즉시 합류';
  if (ovr >= 73) return '벤치 적응 후 로테이션 진입';
  return 'G리그 병행 · 장기 육성 필요';
}

function formatRoleProjection(prospect: DraftProspect): string {
  const { ovr, potential, ratings } = prospect;
  if (potential >= 92 && ovr >= 79) return '프랜차이즈 1옵션 코어 후보';
  if (potential >= 88 && ratings.def >= 80 && ratings.off >= 78) return '공수겸장 올스타 투웨이 코어';
  if (ratings.sht >= 82 && ratings.def >= 77) return '현대 NBA 핵심 3&D 주전 윙';
  if (ratings.ply >= 81) return '팀 공격을 조율할 메인 핸들러';
  if (ratings.def >= 83 && prospect.pos.includes('C')) return '수비 앵커 · 림 프로텍터 빅맨';
  if (potential - ovr >= 12) return '하이 업사이드 장기 육성 프로젝트';
  if (ovr >= 78) return '즉시 전력감 주전 · 핵심 로테이션';
  return '팀 에너지 보강 롤플레이어';
}

const RATING_STRENGTH_TEXT: Record<keyof PlayerRatings, { high: string; low: string }> = {
  off: { high: '림 어택과 다양한 득점 루트 창출 능력', low: '하프코트 자체 득점 창출(셀프 크리에이션) 보완 필요' },
  def: { high: 'NBA 레벨 대인 수비력과 다중 포지션 스위치 대응', low: '수비 로테이션 집중력 및 온볼 수비 보완 필요' },
  sht: { high: '안정적인 캐치앤슛 및 외곽 스페이싱 위협', low: '외곽 3점 슛 릴리즈와 일관성 개선 필요' },
  ply: { high: '넓은 시야와 픽앤롤 패스 전개 능력', low: '압박 수비 시 턴오버 관리 및 패스 판단 미숙' },
  ath: { high: '폭발적인 첫 스텝과 NBA 최상위권 운동능력', low: 'NBA 피지컬 대응을 위한 근력·민첩성 보강 필요' },
  iq: { high: '뛰어난 경기 이해도와 오프볼 움직임(높은 BQ)', low: '경기 템포 조절 및 샷 셀렉션 성숙도 필요' },
};

function buildStrengthsAndWeaknesses(ratings: PlayerRatings): { strengths: string[]; weaknesses: string[] } {
  const entries = (Object.entries(ratings) as [keyof PlayerRatings, number][]).sort((a, b) => b[1] - a[1]);
  const strengths = entries.slice(0, 3).map(([k]) => RATING_STRENGTH_TEXT[k].high);
  const weaknesses = entries.slice(-2).map(([k]) => RATING_STRENGTH_TEXT[k].low);
  return { strengths, weaknesses };
}

function evaluateStealOrBust(prospect: DraftProspect): { note: string; tone: 'steal' | 'bust' | 'accurate' } {
  const expectedPot = Math.max(76, 94 - (prospect.rank - 1) * 0.25);
  const diff = prospect.potential - expectedPot;
  if (diff >= 4.2 || (prospect.rank >= 15 && prospect.potential >= 87)) {
    return {
      note: '🔥 매체 모의 드래프트 대비 크게 저평가된 숨은 스틸(Steal) 후보입니다!',
      tone: 'steal',
    };
  }
  if (diff <= -4.2 || (prospect.rank <= 10 && prospect.potential <= 83)) {
    return {
      note: '⚠️ 매체 화제성 대비 실질 천장이 낮아 상위 지명 시 버스트(Bust) 리스크가 있습니다.',
      tone: 'bust',
    };
  }
  return {
    note: '현장 관찰 결과 대중 매체 컨센서스 티어와 대체로 일치하는 전력입니다.',
    tone: 'accurate',
  };
}

function cmToFeetInches(cm: number): string {
  const totalInches = Math.round(cm / 2.54);
  const ft = Math.floor(totalInches / 12);
  const inch = totalInches % 12;
  return `${ft}'${inch}"`;
}

/**
 * Deterministically derives authentic NBA Chicago Combine measurables for any prospect.
 */
export function getCombineMeasurables(prospect: DraftProspect): CombineMeasurables {
  const h = hashString(prospect.id);
  const cmMatches = [...prospect.measurements.matchAll(/(\d{3})\s*cm/gi)].map((m) => Number(m[1]));

  const defaultHeight = prospect.pos.includes('C') ? 211 : prospect.pos.includes('F') ? 203 : 193;
  const listedHeight = cmMatches[0] ?? defaultHeight;
  const barefootCm = Math.round((listedHeight - 1.5 + ((h % 3) - 1) * 0.5) * 10) / 10;

  let wingspanCm: number;
  if (cmMatches.length >= 2 && cmMatches[1] >= barefootCm) {
    wingspanCm = cmMatches[1];
  } else {
    const extraSpan = 8 + (h % 11); // +8cm .. +18cm wingspan differential
    wingspanCm = Math.round((barefootCm + extraSpan) * 10) / 10;
  }

  const standingReachCm = Math.round((barefootCm * 1.31 + (wingspanCm - barefootCm) * 0.35) * 10) / 10;
  const ath = prospect.ratings.ath;
  const maxVertInch = Math.round((31 + (ath - 62) * 0.34 + ((h >> 4) % 5) * 0.4) * 10) / 10;
  const maxVertCm = Math.round(maxVertInch * 2.54 * 10) / 10;

  const isBig = prospect.pos.includes('C') || prospect.pos === 'PF';
  const agilitySec = Math.round(((isBig ? 11.45 : 10.85) - (ath - 74) * 0.025 + ((h >> 8) % 5) * 0.06) * 100) / 100;
  const sprintSec = Math.round(((isBig ? 3.32 : 3.16) - (ath - 74) * 0.008 + ((h >> 12) % 4) * 0.02) * 100) / 100;

  const spanDiff = Math.round((wingspanCm - barefootCm) * 10) / 10;
  let athleticVerdict = 'NBA 평균 수준 피지컬 프로파일';
  if (maxVertInch >= 40 && spanDiff >= 13) {
    athleticVerdict = '엘리트 NBA 피지컬 · 최상위 5% 운동능력 & 윙스팬';
  } else if (maxVertInch >= 38.5 || spanDiff >= 14) {
    athleticVerdict = '우수한 NBA 사이즈/운동능력 · 상위 15%';
  } else if (agilitySec <= 10.75) {
    athleticVerdict = '민첩성 최상위권 · 퍼리미터 수비 기동력 우수';
  } else if (maxVertInch < 34) {
    athleticVerdict = '운동능력은 평범하나 스킬·BQ 기반 플레이어';
  }

  return {
    barefootHeight: `${barefootCm.toFixed(1)}cm (${cmToFeetInches(barefootCm)})`,
    wingspan: `${wingspanCm.toFixed(1)}cm (${cmToFeetInches(wingspanCm)}, +${spanDiff.toFixed(1)}cm)`,
    standingReach: `${standingReachCm.toFixed(1)}cm`,
    maxVertical: `${maxVertCm.toFixed(1)}cm (${maxVertInch.toFixed(1)}")`,
    laneAgility: `${agilitySec.toFixed(2)}초`,
    threeQuarterSprint: `${sprintSec.toFixed(2)}초`,
    athleticVerdict,
  };
}

function buildNbaComparison(prospect: DraftProspect): string {
  const { pos, ratings, potential } = prospect;
  const starTier = potential >= 89;
  if (pos.includes('PG')) {
    if (ratings.ply >= 82 && ratings.sht >= 80) return starTier ? '타이리스 할리버튼 / 대리우스 갈랜드 유형' : '마이크 콘리 / 앤드류 넴바드 유형';
    if (ratings.ath >= 84) return starTier ? '자 모란트 / 디애런 팍스 유형' : '제이든 아이비 / 콜린 섹스턴 유형';
    return starTier ? '제일런 브런슨 / 쉐이 길저스-알렉산더 유형' : '데릭 화이트 / 말콤 브로그던 유형';
  }
  if (pos.includes('C')) {
    if (ratings.sht >= 78 && ratings.def >= 80) return starTier ? '쳇 홈그렌 / 자렌 잭슨 주니어 유형' : '마일스 터너 / 나즈 리드 유형';
    if (ratings.ply >= 79) return starTier ? '알페렌 센군 / 도만타스 사보니스 유형' : '아이제아 하르텐슈타인 유형';
    return starTier ? '에반 모블리 / 뱀 아데바요 유형' : '데릭 라이블리 / 니콜라스 클랙스턴 유형';
  }
  if (pos.includes('PF')) {
    if (ratings.sht >= 79 && ratings.off >= 80) return starTier ? '파올로 반케로 / 제이슨 테이텀 유형' : '키건 머레이 / 트레이 머피 유형';
    return starTier ? '스카티 반스 / 파스칼 시아캄 유형' : '애런 고든 / 제일런 존슨 유형';
  }
  // SG / SF Wings
  if (ratings.off >= 81 && ratings.sht >= 80) return starTier ? '앤서니 에드워즈 / 폴 조지 유형' : '데스먼드 베인 / 타일러 히로 유형';
  if (ratings.def >= 81) return starTier ? '제일런 브라운 / OG 아누노비 유형' : '허브 존스 / 제이든 맥대니얼스 유형';
  return starTier ? '프란츠 바그너 / 브랜든 잉그램 유형' : '조쉬 하트 / 켈리 우브레 유형';
}

function evaluateTacticalFit(prospect: DraftProspect, userTeam: Team): { pct: number; note: string } {
  const tac = userTeam.tactics ?? { offense: 'balanced', defense: 'man', pace: 'normal' };
  const r = prospect.ratings;
  let score = 74;
  const reasons: string[] = [];

  if (tac.offense === 'pace_space') {
    score += (r.sht - 72) * 0.75 + (r.ath - 74) * 0.45;
    if (r.sht >= 79) reasons.push('스페이싱 3점 전술과 높은 시너지');
  } else if (tac.offense === 'motion') {
    score += (r.ply - 72) * 0.65 + (r.iq - 72) * 0.65;
    if (r.iq >= 78) reasons.push('모션 패스 게임 이해도 우수');
  } else if (tac.offense === 'paint_attack') {
    score += (r.off - 73) * 0.65 + (r.ath - 73) * 0.65;
    if (r.ath >= 80) reasons.push('페인트존 돌파·마무리 전술 최적');
  } else {
    score += (r.off + r.def - 146) * 0.35;
  }

  if (tac.defense === 'switch_all') {
    score += (r.def - 73) * 0.55 + (r.ath - 74) * 0.35;
    if (r.def >= 79) reasons.push('스위치 디펜스 즉시 적응 가능');
  } else if (tac.defense === 'press') {
    score += (r.ath - 74) * 0.5 + (r.def - 73) * 0.4;
  } else if (tac.defense === 'drop' && prospect.pos.includes('C')) {
    score += (r.def - 72) * 0.65;
    reasons.push('드롭 커버리지 림 프로텍션 적합');
  }

  const pct = Math.max(62, Math.min(98, Math.round(score)));
  const note =
    reasons.length > 0
      ? `${userTeam.coach.name} 감독 시스템 기준: ${reasons.join(', ')}`
      : pct >= 82
        ? `${userTeam.coach.name} 감독의 전술 체계에 매끄럽게 녹아들 자원입니다.`
        : `팀 전술 스타일에 맞추기 위해 초기 역할 조정이 다소 필요합니다.`;

  return { pct, note };
}

function buildWorkEthicGrade(prospect: DraftProspect): string {
  const h = hashString(prospect.id + '-ethic') % 100;
  const iqBonus = (prospect.ratings.iq - 75) * 1.5;
  const val = h + iqBonus;
  if (val >= 82) return '최상급 (A+ · 체육관 벌레, 높은 성장 의지)';
  if (val >= 58) return '우수 (A · 코칭 피드백 수용력 뛰어남)';
  if (val >= 32) return '양호 (B+ · 안정적 프로 마인드)';
  return '보통 (B- · 동기부여 및 멘토링 관리 필요)';
}

// ============================================================================
// Phase 30 · 메디컬 레드플래그 · Fog of War 오차 범위 · 컴바인 빅보드 급등락
// ============================================================================

const RED_FLAG_CONDITIONS = [
  {
    bodyPart: '우측 무릎 반월판',
    label: '⚠️ 무릎 반월판 정밀 경고 (Red Flag)',
    detail: '대학 시절 반월판 부분 절제 이력 및 연골 마모 소견 — 장기 내구성 리스크 존재',
    riskBase: 76,
  },
  {
    bodyPart: '요추(허리) 디스크',
    label: '⚠️ 허리 디스크 소견 (Red Flag)',
    detail: 'MRI 검진상 요추 추간판 돌출 이력 확인 — NBA 82경기 백투백 소화 시 관리 필수',
    riskBase: 72,
  },
  {
    bodyPart: '좌측 발목 인대',
    label: '⚠️ 만성 발목 불안정 (Red Flag)',
    detail: '반복적 발목 염좌 및 인대 이완 소견 — 착지·방향 전환 부상 재발 위험',
    riskBase: 68,
  },
  {
    bodyPart: '어깨 관절순',
    label: '⚠️ 어깨 관절순 수술 이력 (Red Flag)',
    detail: '과거 관절순 봉합술 이력 — 컨택 피니시 및 리바운드 경합 시 재부상 주의',
    riskBase: 66,
  },
];

const MINOR_MEDICAL_CONDITIONS = [
  {
    bodyPart: '발목 염좌 이력',
    label: '경미한 발목 이력 (주의)',
    detail: '단순 발목 염좌 회복 완료 — 현재 훈련 제한 없음',
    riskBase: 34,
  },
  {
    bodyPart: '햄스트링 긴장',
    label: '경미한 근육 피로 이력',
    detail: '시즌 중 단기 햄스트링 결장 이력 — NBA 트레이닝 적응 후 정상 예상',
    riskBase: 30,
  },
];

/** 유망주의 결정론적 메디컬 프로파일 산출 (~11% Red Flag, ~18% Minor, ~71% Clean) */
export function evaluateProspectMedicalProfile(
  prospect: DraftProspect,
  revealed = false
): ProspectMedicalReport {
  const h = hashString(`${prospect.id}-medical-v30`);
  const roll = h % 100;
  if (roll < 11) {
    const cond = RED_FLAG_CONDITIONS[(h >>> 8) % RED_FLAG_CONDITIONS.length];
    return {
      severity: 'red_flag',
      label: cond.label,
      bodyPart: cond.bodyPart,
      detail: cond.detail,
      durabilityRiskPct: Math.min(88, cond.riskBase + ((h >>> 12) % 12)),
      revealed,
    };
  }
  if (roll < 29) {
    const cond = MINOR_MEDICAL_CONDITIONS[(h >>> 8) % MINOR_MEDICAL_CONDITIONS.length];
    return {
      severity: 'minor',
      label: cond.label,
      bodyPart: cond.bodyPart,
      detail: cond.detail,
      durabilityRiskPct: cond.riskBase + ((h >>> 12) % 8),
      revealed,
    };
  }
  return {
    severity: 'clean',
    label: '메디컬 통과 (정상)',
    bodyPart: '전신 이상 없음',
    detail: '정형외과·심폐·MRI 정밀 검진 결과 특이사항 없음 (높은 내구성 기대)',
    durabilityRiskPct: 10 + (h % 14),
    revealed,
  };
}

/**
 * 스카우팅 신뢰도 단계(media -> tracking -> scouted -> workout)에 따라
 * 실제 OVR 숫자를 숨긴 채 오차 범위(Fog of War)를 단계적으로 좁혀 반환한다.
 */
export function computeProspectFogOfWar(
  prospect: DraftProspect,
  stage: 'media' | 'tracking' | 'scouted' | 'workout',
  combineCompleted = false
): ProspectFogOfWarEstimate {
  const h = hashString(`${prospect.id}-fow-v30`);
  const combineBonus = combineCompleted ? 6 : 0;

  let baseConf = 38;
  let band = 6;
  let tierLabel = '매체 추정 · 안개 짙음';

  if (stage === 'workout') {
    baseConf = 92;
    band = 1;
    tierLabel = '워크아웃 완료 · 초정밀';
  } else if (stage === 'scouted') {
    baseConf = 78;
    band = 2;
    tierLabel = '현장 스카우팅 · 높음';
  } else if (stage === 'tracking') {
    baseConf = 58;
    band = 4;
    tierLabel = '현장 관찰 중 · 보통';
  }

  const confidencePct = Math.min(97, baseConf + combineBonus + (h % 4));
  // 결정론적 스카우팅 노이즈(실제 OVR가 정확히 중앙에 오지 않도록 미세 편향)
  const biasRange = Math.max(1, Math.floor(band * 0.5));
  const bias = ((h >> 5) % (biasRange * 2 + 1)) - biasRange;
  const center = prospect.ovr + bias;
  const ovrMin = Math.max(62, Math.min(prospect.ovr, center - band));
  const ovrMax = Math.min(92, Math.max(prospect.ovr, center + band));

  return {
    confidencePct,
    ovrMin,
    ovrMax,
    uncertaintyBand: band,
    tierLabel,
  };
}

/**
 * 5월 시카고 드래프트 컴바인 실측(윙스팬·버티컬·민첩성) + 메디컬 레드플래그를 반영해
 * 전체 유망주 빅보드 순위(rank)를 실제로 급등락(Riser/Faller) 재정렬하고 스카우팅 리포트를 갱신한다.
 */
export function applyCombineMeasurablesAndBoardShifts(
  scouting: ScoutingState,
  prospects: DraftProspect[]
): {
  scouting: ScoutingState;
  prospects: DraftProspect[];
  risers: DraftProspect[];
  fallers: DraftProspect[];
  redFlags: DraftProspect[];
} {
  const nextScouting = structuredClone(scouting);
  nextScouting.combineCompleted = true;

  // 각 유망주의 컴바인 실측 점수 + 메디컬 레드플래그 패널티로 변동 점수 산출
  const scored = prospects.map((p) => {
    const meas = getCombineMeasurables(p);
    const med = evaluateProspectMedicalProfile(p, true);
    const h = hashString(`${p.id}-combine-shift`);

    // 윙스팬 차이(cm) & 맥스 버티컬(inch) 파싱
    const spanMatch = meas.wingspan.match(/\+(\d+(?:\.\d+)?)cm/);
    const spanDiff = spanMatch ? Number(spanMatch[1]) : 10;
    const vertMatch = meas.maxVertical.match(/\((\d+(?:\.\d+)?)"\)/);
    const vertInch = vertMatch ? Number(vertMatch[1]) : 36;

    let shiftScore = 0; // 음수일수록 순위 상승(Riser: rank 숫자 감소), 양수일수록 하락(Faller)
    const reasons: string[] = [];

    if (vertInch >= 39.5) {
      shiftScore -= 3.6;
      reasons.push(`맥스 버티컬 ${vertInch.toFixed(1)}" 폭발`);
    } else if (vertInch <= 33.8) {
      shiftScore += 2.6;
      reasons.push(`수직점프 ${vertInch.toFixed(1)}" 기대 이하`);
    }

    if (spanDiff >= 14.5) {
      shiftScore -= 2.8;
      reasons.push(`윙스팬 +${spanDiff.toFixed(1)}cm 측정 대박`);
    } else if (spanDiff <= 9.2) {
      shiftScore += 2.2;
      reasons.push(`윙스팬(+${spanDiff.toFixed(1)}cm) 신장 대비 짧음`);
    }

    // 스카우팅 인터뷰/스크리미지 변동성 (±2.5)
    const scrimmageRoll = ((h % 11) - 5) * 0.6;
    shiftScore += scrimmageRoll;
    if (scrimmageRoll <= -2.2 && reasons.length === 0) {
      reasons.push('컴바인 5대5 스크리미지 맹활약');
    } else if (scrimmageRoll >= 2.2 && reasons.length === 0) {
      reasons.push('컴바인 슈팅 드릴·스크리미지 부진');
    }

    // 메디컬 레드플래그: 빅보드 대폭 하락 (-4 ~ -8순위)
    if (med.severity === 'red_flag') {
      shiftScore += 5.5 + ((h >> 6) % 3);
      reasons.unshift(`${med.bodyPart} 메디컬 레드플래그 검출`);
    }

    // Top 3 초특급 유망주는 메디컬 레드플래그가 아니면 과도한 변동 제한
    const maxMove = p.rank <= 3 && med.severity !== 'red_flag' ? 2.5 : 8.5;
    const clampedShift = Math.max(-maxMove, Math.min(maxMove, shiftScore));

    return {
      prospect: structuredClone(p),
      preRank: p.rank,
      effectiveOrder: p.rank + clampedShift,
      med,
      reason: reasons.length > 0 ? reasons.join(' · ') : '컴바인 실측치 기대 수준 충족',
    };
  });

  scored.sort((a, b) => a.effectiveOrder - b.effectiveOrder || a.preRank - b.preRank);

  const updatedProspects: DraftProspect[] = [];
  const risers: DraftProspect[] = [];
  const fallers: DraftProspect[] = [];
  const redFlags: DraftProspect[] = [];

  scored.forEach((item, idx) => {
    const newRank = idx + 1;
    const rankDelta = item.preRank - newRank; // +N = Riser, -N = Faller
    item.prospect.rank = newRank;
    updatedProspects.push(item.prospect);

    const tag: CombineStockMovement['tag'] =
      rankDelta >= 3 ? 'riser' : rankDelta <= -3 ? 'faller' : 'steady';

    if (tag === 'riser') risers.push(item.prospect);
    if (tag === 'faller') fallers.push(item.prospect);
    if (item.med.severity === 'red_flag') redFlags.push(item.prospect);

    const prevRep = nextScouting.reports[item.prospect.id] ?? {
      prospectId: item.prospect.id,
      stage: 'media' as const,
      region: detectProspectRegion(item.prospect.origin),
      mediaTier: mediaTierFromRank(newRank, item.prospect.id),
      mediaBlurb: buildMediaBlurb(item.prospect),
      workoutStatus: 'none' as const,
    };

    const fogStage =
      prevRep.stage === 'workout'
        ? 'workout'
        : prevRep.stage === 'scouted'
          ? 'scouted'
          : 'media';

    nextScouting.reports[item.prospect.id] = {
      ...prevRep,
      mediaTier: mediaTierFromRank(newRank, item.prospect.id),
      fogOfWar: computeProspectFogOfWar(item.prospect, fogStage, true),
      medicalReport: item.med,
      combineMovement: {
        preCombineRank: item.preRank,
        postCombineRank: newRank,
        rankDelta,
        tag,
        reason: item.reason,
      },
    };
  });

  nextScouting.combineMoversSummary = {
    riserIds: risers
      .sort((a, b) => (nextScouting.reports[b.id]?.combineMovement?.rankDelta ?? 0) - (nextScouting.reports[a.id]?.combineMovement?.rankDelta ?? 0))
      .slice(0, 8)
      .map((p) => p.id),
    fallerIds: fallers
      .sort((a, b) => (nextScouting.reports[a.id]?.combineMovement?.rankDelta ?? 0) - (nextScouting.reports[b.id]?.combineMovement?.rankDelta ?? 0))
      .slice(0, 8)
      .map((p) => p.id),
    redFlagIds: redFlags.map((p) => p.id),
  };

  return {
    scouting: nextScouting,
    prospects: updatedProspects,
    risers,
    fallers,
    redFlags,
  };
}

export function createInitialScoutingState(prospects: DraftProspect[], draftYear: number): ScoutingState {
  const staff: ScoutStaffMember[] = [
    {
      id: 'scout-dom-1',
      name: '마커스 힐',
      roleTitle: '국내 대학 수석 스카우트',
      region: 'domestic',
      specialty: 'NCAA 동부 · ACC / Big Ten 전담',
      assignedProspectId: null,
      startedDate: null,
      completeDate: null,
    },
    {
      id: 'scout-dom-2',
      name: '데이비드 박',
      roleTitle: '국내 대학·G리그 스카우트',
      region: 'domestic',
      specialty: 'NCAA 서부 · SEC / Big 12 전담',
      assignedProspectId: null,
      startedDate: null,
      completeDate: null,
    },
    {
      id: 'scout-intl-1',
      name: '루카스 노박',
      roleTitle: '해외·유럽 전담 스카우트',
      region: 'international',
      specialty: '유로리그 · 프랑스 · 스페인 · NBL 전담',
      assignedProspectId: null,
      startedDate: null,
      completeDate: null,
    },
  ];

  const reports: Record<string, ProspectScoutReport> = {};
  for (const p of prospects) {
    reports[p.id] = {
      prospectId: p.id,
      stage: 'media',
      region: detectProspectRegion(p.origin),
      mediaTier: mediaTierFromRank(p.rank, p.id),
      mediaBlurb: buildMediaBlurb(p),
      workoutStatus: 'none',
      fogOfWar: computeProspectFogOfWar(p, 'media', false),
      medicalReport: evaluateProspectMedicalProfile(p, false),
    };
  }

  return {
    draftYear,
    staff,
    combineCompleted: false,
    combineDate: `${draftYear}-05-12`,
    workoutsUsed: 0,
    workoutsMax: 6,
    reports,
    bigBoardIds: [],
  };
}

function buildScoutedFields(
  prospect: DraftProspect,
  date: string,
  scoutName: string,
  combineCompleted = false
): Partial<ProspectScoutReport> {
  const grades: Record<keyof PlayerRatings, SkillGrade> = {
    off: ratingToSkillGrade(prospect.ratings.off),
    def: ratingToSkillGrade(prospect.ratings.def),
    sht: ratingToSkillGrade(prospect.ratings.sht),
    ply: ratingToSkillGrade(prospect.ratings.ply),
    ath: ratingToSkillGrade(prospect.ratings.ath),
    iq: ratingToSkillGrade(prospect.ratings.iq),
  };
  const { strengths, weaknesses } = buildStrengthsAndWeaknesses(prospect.ratings);
  const risk = evaluateStealOrBust(prospect);

  return {
    stage: 'scouted',
    scoutedDate: date,
    scoutName,
    trueRoleProjection: formatRoleProjection(prospect),
    currentReadiness: formatReadiness(prospect.ovr),
    ceilingEstimate: formatCeilingEstimate(prospect.potential, false),
    floorEstimate: formatFloorEstimate(prospect.ovr, prospect.potential),
    grades,
    strengths,
    weaknesses,
    riskNote: risk.note,
    riskTone: risk.tone,
    fogOfWar: computeProspectFogOfWar(prospect, 'scouted', combineCompleted),
  };
}

export function getScoutTripDays(
  scoutRegion: ScoutRegion,
  prospectRegion: ScoutRegion,
  speed: import('../../types/game').ScoutingSpeed = 'normal'
): number {
  const base = scoutRegion === prospectRegion ? 8 : 13;
  const mult = speed === 'fast' ? 0.55 : speed === 'slow' ? 1.45 : 1.0;
  return Math.max(3, Math.round(base * mult));
}

export function assignScoutToProspect(
  scouting: ScoutingState,
  scoutId: string,
  prospect: DraftProspect,
  currentDate: string,
  scoutingSpeed: import('../../types/game').ScoutingSpeed = 'normal'
): { scouting: ScoutingState; days: number; error?: string } {
  const next = structuredClone(scouting);
  const scout = next.staff.find((s) => s.id === scoutId);
  if (!scout) return { scouting, days: 0, error: '유효하지 않은 스카우트입니다.' };
  if (scout.assignedProspectId) {
    return { scouting, days: 0, error: `${scout.name} 스카우트는 이미 ${scout.assignedProspectName ?? '다른 유망주'} 현장 관찰 중입니다.` };
  }
  const alreadyAssigned = next.staff.find((s) => s.assignedProspectId === prospect.id);
  if (alreadyAssigned) {
    return { scouting, days: 0, error: `${alreadyAssigned.name} 스카우트가 이미 ${prospect.name} 선수를 관찰 중입니다.` };
  }
  const rep = next.reports[prospect.id];
  if (rep && (rep.stage === 'scouted' || rep.stage === 'workout')) {
    return { scouting, days: 0, error: `${prospect.name} 선수의 현장 스카우팅 리포트가 이미 완료되어 있습니다.` };
  }

  const pRegion = rep?.region ?? detectProspectRegion(prospect.origin);
  const days = getScoutTripDays(scout.region, pRegion, scoutingSpeed);
  scout.assignedProspectId = prospect.id;
  scout.assignedProspectName = prospect.name;
  scout.startedDate = currentDate;
  scout.completeDate = addDaysIso(currentDate, days);

  return { scouting: next, days };
}

export function cancelScoutAssignment(scouting: ScoutingState, scoutId: string): ScoutingState {
  const next = structuredClone(scouting);
  const scout = next.staff.find((s) => s.id === scoutId);
  if (scout) {
    scout.assignedProspectId = null;
    scout.assignedProspectName = undefined;
    scout.startedDate = null;
    scout.completeDate = null;
  }
  return next;
}

/**
 * Advances active scout trips and unlocks the May Chicago Draft Combine as calendar/playoffs progress.
 */
export function advanceScoutingByDate(
  scouting: ScoutingState | null,
  prospects: DraftProspect[],
  currentDate: string,
  playoffStage: PlayoffState['stage'] | null
): {
  scouting: ScoutingState | null;
  inboxMessages: InboxMessage[];
  logs: ActivityLog[];
  completedCount: number;
  combineJustUnlocked: boolean;
  updatedProspects?: DraftProspect[];
} {
  if (!scouting) {
    return { scouting: null, inboxMessages: [], logs: [], completedCount: 0, combineJustUnlocked: false };
  }

  let next = structuredClone(scouting);
  const prospectMap = new Map(prospects.map((p) => [p.id, p]));
  const inboxMessages: InboxMessage[] = [];
  const logs: ActivityLog[] = [];
  let completedCount = 0;

  for (const scout of next.staff) {
    if (scout.assignedProspectId && scout.completeDate && currentDate >= scout.completeDate) {
      const prospect = prospectMap.get(scout.assignedProspectId);
      if (prospect) {
        const existing = next.reports[prospect.id] ?? {
          prospectId: prospect.id,
          stage: 'media' as const,
          region: detectProspectRegion(prospect.origin),
          mediaTier: mediaTierFromRank(prospect.rank, prospect.id),
          mediaBlurb: buildMediaBlurb(prospect),
        };
        const fields = buildScoutedFields(prospect, scout.completeDate, scout.name, next.combineCompleted);
        const merged: ProspectScoutReport = {
          ...existing,
          ...fields,
          stage: existing.stage === 'workout' ? 'workout' : 'scouted',
        };
        next.reports[prospect.id] = merged;
        completedCount += 1;

        logs.push({
          id: `log-scout-${prospect.id}-${Date.now()}-${completedCount}`,
          date: scout.completeDate,
          type: 'system',
          message: `[스카우팅 완료] ${scout.name} — ${prospect.name} (${merged.trueRoleProjection}) 리포트 제출`,
        });

        inboxMessages.push({
          id: `msg-scout-${prospect.id}-${scout.completeDate}`,
          date: scout.completeDate,
          category: 'scouting',
          senderName: `${scout.name} (${scout.roleTitle})`,
          senderRole: 'Pro/College Scout',
          subject: `[스카우팅 리포트] ${prospect.name} (${prospect.pos}) 현장 관찰 완료`,
          body:
            `${prospect.name} (${prospect.origin}) 선수의 현장 경기 관찰 및 분석을 완료했습니다.\n\n` +
            `• 예상 NBA 역할: ${merged.trueRoleProjection}\n` +
            `• 스카우팅 추정 OVR 범위: ${merged.fogOfWar ? `${merged.fogOfWar.ovrMin}~${merged.fogOfWar.ovrMax} (신뢰도 ${merged.fogOfWar.confidencePct}%)` : '정밀 분석 완료'}\n` +
            `• 현재 준비도: ${merged.currentReadiness}\n` +
            `• 실링 추정치: ${merged.ceilingEstimate}\n` +
            `• 플로어 추정치: ${merged.floorEstimate}\n` +
            `• 핵심 인사이트: ${merged.riskNote}\n\n` +
            `[드래프트 & 오프시즌] 탭의 통합 스카우팅 보드에서 6개 영역 등급과 강점·약점을 자세히 확인하세요.`,
          read: false,
          requiresAction: false,
          quickLinkTab: 'draft',
          quickLinkLabel: '스카우팅 보드 보기',
        });
      }

      scout.assignedProspectId = null;
      scout.assignedProspectName = undefined;
      scout.startedDate = null;
      scout.completeDate = null;
    }
  }

  let combineJustUnlocked = false;
  let updatedProspects: DraftProspect[] | undefined;
  const shouldUnlockCombine =
    !next.combineCompleted &&
    (currentDate >= next.combineDate ||
      playoffStage === 'cf' ||
      playoffStage === 'finals' ||
      playoffStage === 'complete');

  if (shouldUnlockCombine) {
    const shifted = applyCombineMeasurablesAndBoardShifts(next, prospects);
    next = shifted.scouting;
    updatedProspects = shifted.prospects;
    combineJustUnlocked = true;

    const topRisersText = shifted.risers
      .slice(0, 3)
      .map((p) => {
        const mv = next.reports[p.id]?.combineMovement;
        return `${p.name} (+${mv?.rankDelta ?? 0} → #${p.rank})`;
      })
      .join(', ');
    const topFallersText = shifted.fallers
      .slice(0, 3)
      .map((p) => {
        const mv = next.reports[p.id]?.combineMovement;
        return `${p.name} (${mv?.rankDelta ?? 0} → #${p.rank})`;
      })
      .join(', ');

    logs.push({
      id: `log-combine-${next.draftYear}-${Date.now()}`,
      date: currentDate,
      type: 'system',
      message: `📏 ${next.draftYear} 시카고 컴바인 완료! 빅보드 급등 ${shifted.risers.length}명 · 급락 ${shifted.fallers.length}명 · 메디컬 레드플래그 ${shifted.redFlags.length}명 검출!`,
    });
    inboxMessages.push({
      id: `msg-combine-${next.draftYear}`,
      date: currentDate,
      category: 'scouting',
      senderName: 'NBA 드래프트 컴바인 사무국',
      senderRole: 'Chicago Draft Combine',
      subject: `[공식 발표] ${next.draftYear} 시카고 컴바인 실측 · 빅보드 급등락 & 메디컬 리포트 공개!`,
      body:
        `${next.draftYear} NBA 드래프트 컴바인이 시카고에서 공식 종료되어 전체 유망주 빅보드가 실측치·메디컬 결과에 따라 대폭 재편되었습니다.\n\n` +
        `• 🔥 주요 급등주 (Risers): ${topRisersText || '소폭 변동'}\n` +
        `• 📉 주요 급락주 (Fallers): ${topFallersText || '소폭 변동'}\n` +
        `• 🏥 메디컬 레드플래그 검출: 총 ${shifted.redFlags.length}명 (무릎·허리·발목 정밀 경고)\n` +
        `• 이제 구단 훈련장으로 최대 ${next.workoutsMax}명의 유망주를 초청해 [비공개 워크아웃]을 진행하고 Fog of War 오차 범위를 ±1 수준까지 좁힐 수 있습니다!`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'draft',
      quickLinkLabel: '컴바인 빅보드 변동 확인하기',
    });
  }

  return { scouting: next, inboxMessages, logs, completedCount, combineJustUnlocked, updatedProspects };
}

export function estimateUserProjectedPickSlot(
  userTeamId: string,
  allTeams: Team[],
  offseason: OffseasonState | null
): number {
  if (offseason && offseason.pickSlots && offseason.pickSlots.length > 0) {
    const owned1R = offseason.pickSlots.find((s) => s.round === 1 && s.ownerTeamId === userTeamId);
    if (owned1R) return owned1R.pickNumber;
    const anyOwned = offseason.pickSlots.find((s) => s.ownerTeamId === userTeamId);
    if (anyOwned) return anyOwned.pickNumber;
  } else if (offseason && offseason.draftOrder.length > 0) {
    const idx = offseason.draftOrder.indexOf(userTeamId);
    if (idx >= 0) return idx + 1;
  }
  const byWorst = [...allTeams].sort((a, b) => {
    const pctA = (a.wins ?? 0) / Math.max(1, (a.wins ?? 0) + (a.losses ?? 0));
    const pctB = (b.wins ?? 0) / Math.max(1, (b.wins ?? 0) + (b.losses ?? 0));
    if (pctA !== pctB) return pctA - pctB;
    return (a.pointsFor ?? 0) - (a.pointsAgainst ?? 0) - ((b.pointsFor ?? 0) - (b.pointsAgainst ?? 0));
  });
  const idx = byWorst.findIndex((t) => t.id === userTeamId);
  return idx >= 0 ? idx + 1 : 15;
}

/**
 * Invites a prospect to a Private Club Workout (max 6 per draft class, available post-regular season / Combine).
 * Top-6 projected lottery prospects may realistically decline invitations from non-lottery late-1st-round teams.
 */
export function inviteProspectToPrivateWorkout(params: {
  scouting: ScoutingState;
  prospect: DraftProspect;
  userTeam: Team;
  allTeams: Team[];
  currentDate: string;
  offseason: OffseasonState | null;
}): {
  scouting: ScoutingState;
  status: 'completed' | 'declined' | 'error';
  message: string;
  inboxMessage?: InboxMessage;
} {
  const { scouting, prospect, userTeam, allTeams, currentDate, offseason } = params;

  const workoutWindowOpen =
    scouting.combineCompleted || Boolean(offseason) || currentDate >= `${scouting.draftYear}-04-12`;
  if (!workoutWindowOpen) {
    return {
      scouting,
      status: 'error',
      message: `비공개 워크아웃은 정규시즌 종료 후 프리드래프트 기간(${scouting.draftYear}-04-12 이후 또는 컴바인 개막 시)에 초청할 수 있습니다.`,
    };
  }

  if (scouting.workoutsUsed >= scouting.workoutsMax) {
    return {
      scouting,
      status: 'error',
      message: `이번 드래프트 비공개 워크아웃 초청 한도(${scouting.workoutsMax}명)를 모두 사용했습니다.`,
    };
  }

  const prevRep = scouting.reports[prospect.id];
  if (prevRep?.workoutStatus === 'completed') {
    return { scouting, status: 'error', message: `${prospect.name} 선수는 이미 비공개 워크아웃을 마쳤습니다.` };
  }
  if (prevRep?.workoutStatus === 'declined') {
    return { scouting, status: 'error', message: `${prospect.name} 선수 측은 이미 워크아웃 초청을 거절했습니다.` };
  }

  const next = structuredClone(scouting);
  const existing = next.reports[prospect.id] ?? {
    prospectId: prospect.id,
    stage: 'media' as const,
    region: detectProspectRegion(prospect.origin),
    mediaTier: mediaTierFromRank(prospect.rank, prospect.id),
    mediaBlurb: buildMediaBlurb(prospect),
    workoutStatus: 'none' as const,
  };

  // Realistic Refusal Rule: Top-6 lottery blue-chip prospect declines non-lottery contender (projected pick >= 16)
  const projectedPick = estimateUserProjectedPickSlot(userTeam.id, allTeams, offseason);
  const willDecline = prospect.rank <= 6 && projectedPick >= 16;

  if (willDecline) {
    const declineReason = `${prospect.name} 선수 에이전트 측에서 "로터리 최상위권(Top 6) 지명이 유력하므로 예상 지명 순번(#${projectedPick}) 구단의 비공개 워크아웃은 정중히 사양한다"고 회신했습니다. (초청 횟수 미차감)`;
    next.reports[prospect.id] = {
      ...existing,
      workoutStatus: 'declined',
      workoutDeclineReason: declineReason,
    };
    return {
      scouting: next,
      status: 'declined',
      message: declineReason,
    };
  }

  // Workout Accepted & Completed!
  const scoutFields =
    existing.stage === 'media'
      ? buildScoutedFields(prospect, currentDate, '구단 프런트 합동 평가', next.combineCompleted)
      : {};
  const fit = evaluateTacticalFit(prospect, userTeam);
  const workEthicGrade = buildWorkEthicGrade(prospect);
  const nbaComp = buildNbaComparison(prospect);
  const combineEarly = getCombineMeasurables(prospect);
  const revealedMedical = evaluateProspectMedicalProfile(prospect, true);
  const workoutFog = computeProspectFogOfWar(prospect, 'workout', next.combineCompleted);

  const upgraded: ProspectScoutReport = {
    ...existing,
    ...scoutFields,
    stage: 'workout',
    ceilingEstimate: formatCeilingEstimate(prospect.potential, true),
    workoutDate: currentDate,
    workoutStatus: 'completed',
    workEthicGrade,
    tacticalFitPct: fit.pct,
    tacticalFitNote: fit.note,
    nbaComp,
    combineEarly,
    fogOfWar: workoutFog,
    medicalReport: revealedMedical,
  };

  next.reports[prospect.id] = upgraded;
  next.workoutsUsed += 1;

  // Free any scout currently tracking this prospect since workout surpassed field scouting
  for (const s of next.staff) {
    if (s.assignedProspectId === prospect.id) {
      s.assignedProspectId = null;
      s.assignedProspectName = undefined;
      s.startedDate = null;
      s.completeDate = null;
    }
  }

  const inboxMessage: InboxMessage = {
    id: `msg-workout-${prospect.id}-${Date.now()}`,
    date: currentDate,
    category: 'scouting',
    senderName: `${userTeam.coach.name} 감독 & 스카우팅 디렉터`,
    senderRole: 'Private Workout Evaluation',
    subject: `[비공개 워크아웃 완료] ${prospect.name} — 전술 궁합 ${fit.pct}%`,
    body:
      `${prospect.name} (${prospect.pos}) 선수의 구단 훈련장 비공개 워크아웃과 1:1 인터뷰를 마쳤습니다.\n\n` +
      `• 정교화된 실링 추정: ${upgraded.ceilingEstimate}\n` +
      `• 워크에식 & 멘탈: ${workEthicGrade}\n` +
      `• 팀 전술 궁합도: ${fit.pct}% (${fit.note})\n` +
      `• NBA 비교 선수: ${nbaComp}\n` +
      `• 현장 측정 피지컬: 윙스팬 ${combineEarly.wingspan} · 최대 수직점프 ${combineEarly.maxVertical}\n\n` +
      `※ 남은 비공개 워크아웃 초청 횟수: ${next.workoutsMax - next.workoutsUsed} / ${next.workoutsMax}회`,
    read: false,
    requiresAction: false,
    quickLinkTab: 'draft',
    quickLinkLabel: '빅보드에서 확인하기',
  };

  return {
    scouting: next,
    status: 'completed',
    message: `${prospect.name} 비공개 워크아웃 완료! (전술 궁합 ${fit.pct}% · 남은 횟수 ${next.workoutsMax - next.workoutsUsed}/${next.workoutsMax})`,
    inboxMessage,
  };
}

/**
 * Creates the initial multi-year RookieCeilingProfile attached when a prospect is drafted.
 */
export function buildInitialRookieCeiling(
  prospect: DraftProspect,
  draftYear: number,
  draftPick: number
): RookieCeilingProfile {
  const initialEstimate = formatCeilingEstimate(prospect.potential, false);
  return {
    draftYear,
    draftPick,
    yearsPro: 0,
    // Phase 22: 진짜 실링 = 비공개 잠재력(붐/버스트 반영). 초기 추정치는 스카우팅 예상치 기반.
    trueCeiling: prospect.hiddenProfile?.potential ?? prospect.potential,
    initialEstimate,
    currentEstimate: initialEstimate,
    confidenceStage: '초기 윤곽 (1년차)',
    trajectoryNote: `${draftYear}년 1라운드 #${draftPick} 지명 신인 — 데뷔 시즌 실전 적응을 거치며 진짜 실링 윤곽이 점진적으로 드러납니다.`,
    draftOvr: prospect.ovr,
    draftTemplate: prospect.archetypeCode,
  };
}

/**
 * Refines a drafted player's qualitative ceiling projection across seasons 1 -> 2 -> 3+
 * as real NBA development unfolds.
 */
export function advanceRookieCeilingForNewSeason(
  player: Player,
  newOvr: number,
  ovrDelta: number
): RookieCeilingProfile | undefined {
  if (!player.rookieMeta) return undefined;
  const prev = player.rookieMeta;
  const nextYears = prev.yearsPro + 1;

  // Slightly adapt trueCeiling based on breakout or stagnation
  const adjustedCeiling = Math.max(
    newOvr,
    Math.min(98, prev.trueCeiling + (ovrDelta >= 4 ? 1 : ovrDelta <= 0 && nextYears <= 2 ? -1 : 0))
  );

  if (nextYears === 1) {
    return {
      ...prev,
      yearsPro: 1,
      trueCeiling: adjustedCeiling,
      currentEstimate: formatCeilingEstimate(adjustedCeiling, false),
      confidenceStage: '성장 곡선 확인 (2년차)',
      trajectoryNote:
        ovrDelta >= 3
          ? `데뷔 시즌을 성공적으로 마치고 오프시즌 급성장(+${ovrDelta})을 보였습니다. 당초 기대치를 상회하는 성장 곡선입니다.`
          : `NBA 2년차에 진입하며 경기 템포에 적응 중입니다. 1~2시즌 더 지켜보면 최종 천장이 확정됩니다.`,
    };
  }

  // Year 3+ (yearsPro >= 2): ceiling crystalizes!
  const expectedByPick = Math.max(77, 92 - (prev.draftPick - 1) * 0.45);
  let verdict = '드래프트 지명 순번에 걸맞은 안정적 성장 궤도에 안착했습니다.';
  if (adjustedCeiling - expectedByPick >= 4) {
    verdict = `🔥 지명 순번(#${prev.draftPick})을 뛰어넘는 대형 드래프트 스틸로 실링 윤곽이 확정되었습니다!`;
  } else if (adjustedCeiling - expectedByPick <= -4) {
    verdict = `기대했던 최상위 천장에는 다소 못 미치지만, 팀 내 역할을 확립해 가고 있습니다.`;
  }

  return {
    ...prev,
    yearsPro: nextYears,
    trueCeiling: adjustedCeiling,
    currentEstimate: formatCeilingEstimate(adjustedCeiling, true),
    confidenceStage: '실링 윤곽 확정 (3년차+)',
    trajectoryNote: verdict,
  };
}

/**
 * Returns a display-friendly multi-year ceiling report for PlayerProfileModal,
 * covering both newly drafted rookies (with rookieMeta) and existing young NBA players (age <= 22).
 */
export function getYoungPlayerCeilingView(
  player: Player,
  seasonStartYear: number
): {
  confidenceStage: string;
  stageStep: 1 | 2 | 3;
  currentEstimate: string;
  initialEstimate?: string;
  trajectoryNote: string;
} | null {
  if (player.rookieMeta) {
    const m = player.rookieMeta;
    const step: 1 | 2 | 3 = m.yearsPro === 0 ? 1 : m.yearsPro === 1 ? 2 : 3;
    return {
      confidenceStage: m.confidenceStage,
      stageStep: step,
      currentEstimate: m.currentEstimate,
      initialEstimate: m.initialEstimate,
      trajectoryNote: m.trajectoryNote,
    };
  }

  // Existing young NBA players (age <= 22) in the 2026-27 roster
  if (player.age > 22) return null;
  const draftYearMatch = player.draft.match(/(20\d\d)/);
  const draftYear = draftYearMatch ? Number(draftYearMatch[1]) : seasonStartYear - Math.max(0, player.age - 19);
  const yearsPro = Math.max(0, seasonStartYear - draftYear);
  const estCeiling = Math.min(97, player.ovr + Math.max(2, (23 - player.age) * 3));
  const step: 1 | 2 | 3 = yearsPro <= 0 ? 1 : yearsPro === 1 ? 2 : 3;
  const confidenceStage =
    step === 1
      ? '초기 윤곽 (1년차)'
      : step === 2
        ? '성장 곡선 확인 (2년차)'
        : '실링 윤곽 확정 (3년차+)';

  return {
    confidenceStage,
    stageStep: step,
    currentEstimate: formatCeilingEstimate(estCeiling, step === 3),
    trajectoryNote:
      step === 1
        ? `NBA 루키 시즌을 치르며 실전 적응 중입니다. 향후 2~3시즌 성장 폭에 따라 최종 실링이 구체화됩니다.`
        : step === 2
          ? `프로 2년차에 접어들며 강점과 성장 한계선이 뚜렷해지고 있습니다.`
          : `다년차 NBA 실전 데이터가 축적되어 현재 성장 궤도 기준 최종 실링 윤곽이 확립되었습니다.`,
  };
}
