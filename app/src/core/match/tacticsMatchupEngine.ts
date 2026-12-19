/**
 * Phase 31 · 공격 7종 × 수비 6종 전술 스킴 상성 · 고지대 원정 피로 · 하프타임 조정 엔진
 *
 * 룰_경기엔진.txt (§26 원정 도시 고지대, §41 하프타임 조정, §61 전술 로직 7×6 스킴) 기반:
 *  1) 7 Offensive Schemes × 6 Defensive Schemes 상성 매트릭스 (OFF 효율 보정, 슈팅/턴오버 변화, 해설)
 *  2) Denver(1,609m · Ball Arena) & Utah(1,288m · Delta Center) 고지대 원정 4Q 체력/효율 페널티
 *  3) 감독 레이팅 기반 하프타임 전술 조정 (시뮬레이션 & 라이브 경기 양쪽 지원)
 */
import type {
  DefensiveSchemeId,
  HalftimeAdjustmentId,
  OffensiveSchemeId,
  Team,
  TeamTactics,
  VenueAltitudeContext,
} from '../../types/game';

export interface SchemeMeta<T extends string> {
  id: T;
  code: string;
  name: string;
  shortName: string;
  coreRequirement: string;
  effectHint: string;
}

export const OFFENSIVE_SCHEMES: SchemeMeta<OffensiveSchemeId>[] = [
  {
    id: 'balanced',
    code: 'OFF-00',
    name: '밸런스 오펜스 (Balanced)',
    shortName: '밸런스',
    coreRequirement: '전 포지션 균형',
    effectHint: '어떤 수비 상성에도 큰 약점 없는 안정적 하프코트 전개',
  },
  {
    id: 'pace_space',
    code: 'OFF-01',
    name: '페이스 & 스페이스 (5-Out)',
    shortName: '페이스&스페이스',
    coreRequirement: '3PT 슈터 3인+ · 빠른 템포',
    effectHint: '3점 시도 +15% · 드롭 커버리지/존 공략 극대화',
  },
  {
    id: 'motion',
    code: 'OFF-04',
    name: '모션 오펜스 (Motion)',
    shortName: '모션',
    coreRequirement: '패스 IQ·시야 75+ · 오프볼 슈터',
    effectHint: '팀 어시스트 증가 · 2-3 존/블리츠 해체 강점',
  },
  {
    id: 'pick_and_roll',
    code: 'OFF-06',
    name: '픽앤롤 시스템 (Pick & Roll)',
    shortName: '픽앤롤',
    coreRequirement: '핸들러 볼핸들 80+ · 롤맨 피니시 78+',
    effectHint: '드롭 커버리지/맨투맨 공략 특화 · 롤맨 림 효율 상승',
  },
  {
    id: 'paint_attack',
    code: 'OFF-03',
    name: '포스트업 & 페인트 어택 (Post/Paint)',
    shortName: '포스트·페인트',
    coreRequirement: '빅맨 포스트·림 피니시 80+ · 슈터 2인+',
    effectHint: '스위치 올·소형 라인업 골밑 유린 · 자유투 유도 증가',
  },
  {
    id: 'iso_ball',
    code: 'OFF-02',
    name: '아이솔레이션 (Iso-Ball)',
    shortName: '아이솔레이션',
    coreRequirement: '엘리트 스코어러(OVR 85+) · 클러치 80+',
    effectHint: '스위치 올 미스매치 1:1 사냥 · 에이스 점유율·클러치 강화',
  },
  {
    id: 'triangle',
    code: 'OFF-07',
    name: '트라이앵글 오펜스 (Triangle)',
    shortName: '트라이앵글',
    coreRequirement: '전 포지션 BQ 76+ · 포스트 패싱',
    effectHint: '풀코트 프레스·블리츠 압박 무력화 · 턴오버 억제',
  },
];

export const DEFENSIVE_SCHEMES: SchemeMeta<DefensiveSchemeId>[] = [
  {
    id: 'man',
    code: 'DEF-01',
    name: '기본 맨투맨 (Man-to-Man)',
    shortName: '맨투맨',
    coreRequirement: '외곽 대인수비 평균 72+',
    effectHint: '가장 범용적인 1:1 대인 수비 · 상성 기복 최소화',
  },
  {
    id: 'switch_all',
    code: 'DEF-04',
    name: '스위치 올 (Switch Everything)',
    shortName: '스위치 올',
    coreRequirement: '스위치 윙 3인+ · 민첩성 74+',
    effectHint: '페이스&스페이스·모션·픽앤롤 외곽 패스라인 봉쇄',
  },
  {
    id: 'drop',
    code: 'DEF-05',
    name: '드롭 커버리지 (Drop Coverage)',
    shortName: '드롭 커버리지',
    coreRequirement: '림 프로텍터 블록·인테리어 80+',
    effectHint: '페인트 어택·림 침투 봉쇄 (풀업 3점 노출 위험)',
  },
  {
    id: 'zone_23',
    code: 'DEF-02',
    name: '2-3 지역방어 (2-3 Zone)',
    shortName: '2-3 지역방어',
    coreRequirement: '헬프 수비 IQ 75+ · 림 수비 78+',
    effectHint: '포스트업·아이솔레이션 페인트 진입 차단 (외곽 모션에 약점)',
  },
  {
    id: 'blitz_pnr',
    code: 'DEF-06',
    name: '블리츠 픽앤롤 (Blitz PnR)',
    shortName: '블리츠',
    coreRequirement: '외곽 수비 78+ · 스틸·허슬',
    effectHint: '픽앤롤·아이솔레이션 볼핸들러 압박 (모션/트라이앵글에 약점)',
  },
  {
    id: 'press',
    code: 'DEF-03',
    name: '풀코트 프레스 (Full-Court Press)',
    shortName: '풀코트 프레스',
    coreRequirement: '체력·허슬 평균 76+ · 젊은 로스터',
    effectHint: '상대 턴오버 대폭 유도 · 체력 소모 증가(고지대 주의)',
  },
];

export interface SchemeMatchupCell {
  offense: OffensiveSchemeId;
  defense: DefensiveSchemeId;
  /** 경기 엔진 팀 공격 효율 보정 (-2.6 ~ +2.8 수준) */
  offEdge: number;
  /** UI 표기용 기대 효율 변동 % (예: +4.5%, -3.8%) */
  pctDelta: number;
  /** 라이브 포제션 슛 성공률 보정 (-0.028 ~ +0.030) */
  liveMakeDelta: number;
  /** 라이브 턴오버 확률 보정 (-0.025 ~ +0.025) */
  liveTovDelta: number;
  verdict: 'advantage' | 'neutral' | 'disadvantage';
  reason: string;
}

const MATCHUP_TABLE: Record<
  OffensiveSchemeId,
  Record<DefensiveSchemeId, { pct: number; tov: number; reason: string }>
> = {
  balanced: {
    man: { pct: 0.0, tov: 0, reason: '표준 대결 — 선수 기량과 로스터 구조가 승부를 가름' },
    switch_all: { pct: -0.6, tov: 0.004, reason: '스위치 수비가 밸런스 패턴의 외곽 스크린 효율 소폭 저하' },
    drop: { pct: 0.5, tov: -0.002, reason: '미드레인지와 외곽 혼합 공격으로 드롭 수비에 소폭 우위' },
    zone_23: { pct: 0.4, tov: 0, reason: '하이-로우 밸런스 전개로 2-3 존에 무난히 대응' },
    blitz_pnr: { pct: 0.0, tov: 0.005, reason: '블리츠 압박 시 턴오버 주의하되 세컨드 액션 전개 가능' },
    press: { pct: -0.5, tov: 0.009, reason: '풀코트 압박으로 백코트 운반 피로 소폭 증가' },
  },
  pace_space: {
    man: { pct: 1.8, tov: -0.003, reason: '5-아웃 스페이싱이 1:1 맨투맨 헬프 거리를 극대화' },
    switch_all: { pct: -3.4, tov: 0.009, reason: '스위치 올이 외곽 3점 캐치앤슛과 킥아웃 타이밍을 차단' },
    drop: { pct: 4.5, tov: -0.006, reason: '드롭 빅맨을 상대로 풀업 3점과 픽앤팝이 대폭 적중' },
    zone_23: { pct: 3.8, tov: -0.004, reason: '코너·윙 5-아웃 외곽 폭격으로 2-3 지역방어 간격 파괴' },
    blitz_pnr: { pct: -1.8, tov: 0.013, reason: '빠른 템포 속 블리츠 트랩에 외곽 볼핸들러 실책 증가' },
    press: { pct: 2.2, tov: 0.008, reason: '프레스 1선 돌파 시 빠른 전환 속공 오픈 3점 양산' },
  },
  motion: {
    man: { pct: 2.0, tov: -0.005, reason: '오프볼 스크린과 컷인이 맨투맨 추격 수비를 지속 소모' },
    switch_all: { pct: -2.8, tov: 0.006, reason: '스위치 올이 오프볼 핀다운·컬 스크린을 손쉽게 무력화' },
    drop: { pct: 1.4, tov: -0.003, reason: '연속 볼 무브먼트로 드롭 수비의 약한 사이드 공략' },
    zone_23: { pct: 4.8, tov: -0.008, reason: '빠른 패스 전개와 하이포스트 컷인으로 2-3 존 완전 해체' },
    blitz_pnr: { pct: 3.6, tov: -0.006, reason: '더블팀 블리츠 시 즉각 숏롤·엑스트라 패스로 오픈 슛 창출' },
    press: { pct: -2.2, tov: 0.014, reason: '세트 오펜스 진입 전 풀코트 압박으로 모션 리듬 교란' },
  },
  pick_and_roll: {
    man: { pct: 2.4, tov: -0.003, reason: '볼스크린 반복 호출로 1:1 수비수 체력 및 헬프 붕괴' },
    switch_all: { pct: -2.4, tov: 0.005, reason: '스위치 올이 롤맨 다이브와 2대2 이점을 상쇄' },
    drop: { pct: 4.2, tov: -0.005, reason: '핸들러 풀업·플로터·스네이크 드리블로 드롭 커버리지 공략' },
    zone_23: { pct: -1.6, tov: 0.004, reason: '2-3 지역방어 밀집으로 롤맨 페인트 다이브 공간 축소' },
    blitz_pnr: { pct: -4.0, tov: 0.018, reason: '블리츠 트랩이 픽앤롤 볼핸들러를 원천 봉쇄하며 실책 유발' },
    press: { pct: 1.5, tov: 0.006, reason: '프레스 돌파 후 얼리 드래그 스크린으로 빠른 2대2 마무리' },
  },
  paint_attack: {
    man: { pct: 1.2, tov: -0.002, reason: '체격·피지컬 우위를 앞세운 포스트업·림 어택 압박' },
    switch_all: { pct: 3.6, tov: -0.005, reason: '스위치로 생긴 가드-빅맨 미스매치를 페인트존에서 유린' },
    drop: { pct: -3.8, tov: 0.005, reason: '드롭 커버리지 림 앵커가 골밑 침투와 포스트업을 정면 차단' },
    zone_23: { pct: -4.4, tov: 0.009, reason: '2-3 지역방어 골밑 3인 밀집에 페인트 어택 효율 급락' },
    blitz_pnr: { pct: 2.1, tov: -0.002, reason: '외곽 블리츠 뒤 비어있는 림 하단으로 빅맨 엔트리 패스 적중' },
    press: { pct: -2.6, tov: 0.016, reason: '느린 빅맨 중심 라인업이 풀코트 프레스 운반에 실책 노출' },
  },
  iso_ball: {
    man: { pct: 1.6, tov: -0.004, reason: '에이스 1:1 드리블 돌파와 미드레인지로 대인 수비 파괴' },
    switch_all: { pct: 3.8, tov: -0.005, reason: '약한 수비수를 스위치로 끌어내 집요하게 미스매치 사냥' },
    drop: { pct: 1.0, tov: -0.003, reason: '아이솔레이션 스텝백 3점·풀업 점퍼로 드롭 수비 공략' },
    zone_23: { pct: -3.2, tov: 0.006, reason: '2-3 지역방어 합동 견제로 1:1 돌파 경로 차단' },
    blitz_pnr: { pct: -3.5, tov: 0.015, reason: '에이스 더블팀·블리츠 집중 견제로 볼 고립 및 실책 유발' },
    press: { pct: 1.8, tov: 0.004, reason: '엘리트 볼핸들러가 풀코트 1선 압박을 개인기로 돌파' },
  },
  triangle: {
    man: { pct: 1.5, tov: -0.006, reason: '삼각 포스트 스페이싱과 자동 리드앤리액트로 안정적 득점' },
    switch_all: { pct: 2.2, tov: -0.006, reason: '스위치 직후 핀치포스트·로포스트 시일업으로 즉시 응징' },
    drop: { pct: -1.4, tov: -0.002, reason: '미드레인지 비중이 높아 드롭 림수비 상대 폭발력 제한' },
    zone_23: { pct: 2.8, tov: -0.005, reason: '하이포스트 삼각 패싱 허브가 2-3 존 중앙을 절개' },
    blitz_pnr: { pct: 3.2, tov: -0.008, reason: '스크린 의존도가 낮아 블리츠 픽앤롤 수비를 완전 무력화' },
    press: { pct: 3.9, tov: -0.010, reason: '전 포지션 고IQ 패싱 트라이앵글로 풀코트 프레스 깔끔 돌파' },
  },
};

/** 7×6 공격 vs 수비 전술 상성 단일 셀 조회 */
export function evaluateSchemeMatchup(
  offense: OffensiveSchemeId,
  defense: DefensiveSchemeId
): SchemeMatchupCell {
  const entry = MATCHUP_TABLE[offense]?.[defense] ?? {
    pct: 0,
    tov: 0,
    reason: '표준 상성 매치업',
  };
  const offEdge = Math.round(entry.pct * 0.45 * 100) / 100; // +4.5% -> +2.03 strength
  const liveMakeDelta = Math.round(entry.pct * 0.0055 * 10000) / 10000; // +4.5% -> +0.0248 FG%
  const verdict: SchemeMatchupCell['verdict'] =
    entry.pct >= 1.5 ? 'advantage' : entry.pct <= -1.5 ? 'disadvantage' : 'neutral';
  return {
    offense,
    defense,
    offEdge,
    pctDelta: entry.pct,
    liveMakeDelta,
    liveTovDelta: entry.tov,
    verdict,
    reason: entry.reason,
  };
}

/** UI 7×6 상성 매트릭스 전체 행 반환 */
export function getFullSchemeMatchupMatrix(): SchemeMatchupCell[][] {
  return OFFENSIVE_SCHEMES.map((o) =>
    DEFENSIVE_SCHEMES.map((d) => evaluateSchemeMatchup(o.id, d.id))
  );
}

/** 코치 아키타입과 선택 스킴의 철학 시너지 (+0.0 ~ +0.85) */
export function getCoachSchemeSynergy(team: Team, tactics?: TeamTactics): {
  offBonus: number;
  defBonus: number;
  note?: string;
} {
  const tac = tactics ?? team.tactics ?? { offense: 'balanced', defense: 'man', pace: 'normal' };
  const arch = team.coach.archetype;
  if (arch === 'Offensive Guru' && (tac.offense === 'pace_space' || tac.offense === 'pick_and_roll')) {
    return { offBonus: 0.65, defBonus: 0, note: `${team.coach.name}(공격 마스터) × ${tac.offense} 시너지 +0.65` };
  }
  if (arch === 'Defensive Mastermind' && (tac.defense === 'switch_all' || tac.defense === 'drop' || tac.defense === 'blitz_pnr')) {
    return { offBonus: 0, defBonus: 0.7, note: `${team.coach.name}(수비 마스터) × ${tac.defense} 시너지 +0.70` };
  }
  if (arch === 'System Coach' && (tac.offense === 'motion' || tac.offense === 'triangle' || tac.defense === 'zone_23')) {
    return { offBonus: 0.5, defBonus: 0.35, note: `${team.coach.name}(시스템 코치) 전술 숙련 시너지` };
  }
  if (arch === 'Analytics Disciple' && (tac.offense === 'pace_space' || tac.defense === 'drop')) {
    return { offBonus: 0.55, defBonus: 0.25, note: `${team.coach.name}(애널리틱스) 스페이싱·드롭 시너지` };
  }
  return { offBonus: 0, defBonus: 0 };
}

/** 홈 구장 고지대 컨디션 정보 (DEN 1,609m · UTA 1,288m) */
export function getVenueAltitudeContext(homeTeamAbbr: string): VenueAltitudeContext {
  const abbr = homeTeamAbbr.toUpperCase();
  if (abbr === 'DEN') {
    return {
      city: 'Denver',
      arenaName: 'Ball Arena',
      homeAbbr: 'DEN',
      elevationM: 1609,
      isHighAltitude: true,
      awayQ4PenaltyPct: 8,
      awayStrengthPenalty: 1.75,
      awayStaminaMult: 1.18,
      note: '덴버 고지대(1,609m · Ball Arena) 원정 — 후반 체력 소모 +18% · 4Q 효율 -8% (9~10인 로테이션 확장 권장)',
    };
  }
  if (abbr === 'UTA') {
    return {
      city: 'Salt Lake City',
      arenaName: 'Delta Center',
      homeAbbr: 'UTA',
      elevationM: 1288,
      isHighAltitude: true,
      awayQ4PenaltyPct: 3,
      awayStrengthPenalty: 0.75,
      awayStaminaMult: 1.09,
      note: '솔트레이크 고지대(1,288m · Delta Center) 원정 — 후반 체력 소모 +9% · 4Q 효율 -3%',
    };
  }
  return {
    city: '',
    arenaName: '',
    homeAbbr: abbr,
    elevationM: 0,
    isHighAltitude: false,
    awayQ4PenaltyPct: 0,
    awayStrengthPenalty: 0,
    awayStaminaMult: 1.0,
    note: '일반 평지 구장 (고지대 피로 페널티 없음)',
  };
}

export interface HalftimeAdjustmentOption {
  id: HalftimeAdjustmentId;
  title: string;
  shortTitle: string;
  description: string;
  effectBadge: string;
  offBonus: number;
  defBonus: number;
  staminaRecoveryBonus: number;
  liveMakeBonus: number;
  liveDefBonus: number;
}

export const HALFTIME_ADJUSTMENT_OPTIONS: HalftimeAdjustmentOption[] = [
  {
    id: 'counter_defense',
    title: '상대 수비 카운터 공격 전환',
    shortTitle: '공격 카운터',
    description: '전반 상대 수비 약점을 겨냥해 픽앤팝·스페이싱 세트 플레이로 전환합니다.',
    effectBadge: '후반 공격 +2.2 · 야투 +2.2%',
    offBonus: 2.2,
    defBonus: -0.4,
    staminaRecoveryBonus: 0,
    liveMakeBonus: 0.022,
    liveDefBonus: -0.005,
  },
  {
    id: 'lockdown_adjust',
    title: '하프타임 수비 로테이션 재정비',
    shortTitle: '수비 재정비',
    description: '상대 핵심 패턴의 헬프 라인과 클로즈아웃 각도를 수정해 후반 실점을 억제합니다.',
    effectBadge: '후반 수비 +2.3 · 상대 야투 -2.2%',
    offBonus: -0.3,
    defBonus: 2.3,
    staminaRecoveryBonus: 0,
    liveMakeBonus: -0.004,
    liveDefBonus: 0.022,
  },
  {
    id: 'pace_stamina_manage',
    title: '템포 조절 & 벤치 뎁스 가동',
    shortTitle: '체력·벤치 관리',
    description: '고지대 원정 및 백투백 피로에 대비해 전 선수 체력을 추가 회복하고 턴오버를 억제합니다.',
    effectBadge: '체력 추가 회복 +10% · 균형 +1.1',
    offBonus: 1.0,
    defBonus: 1.1,
    staminaRecoveryBonus: 10,
    liveMakeBonus: 0.01,
    liveDefBonus: 0.01,
  },
  {
    id: 'attack_mismatch',
    title: '에이스 미스매치 집중 사냥',
    shortTitle: '미스매치 사냥',
    description: '상대 수비 약점 선수를 스크린으로 불러내 1옵션 중심 고효율 공격을 전개합니다.',
    effectBadge: '후반 공격 +2.6 · 수비 -0.7',
    offBonus: 2.6,
    defBonus: -0.7,
    staminaRecoveryBonus: 0,
    liveMakeBonus: 0.026,
    liveDefBonus: -0.008,
  },
];

export function getHalftimeAdjustmentMeta(id: HalftimeAdjustmentId): HalftimeAdjustmentOption {
  return HALFTIME_ADJUSTMENT_OPTIONS.find((o) => o.id === id) ?? HALFTIME_ADJUSTMENT_OPTIONS[0];
}

/** 감독 레이팅(65~99) 기반 하프타임 조정 성공률(0.50~0.90) 및 실제 효과 산출 */
export function evaluateHalftimeAdjustment(params: {
  coachRating: number;
  choiceId: HalftimeAdjustmentId;
  roll?: number; // 0..1 deterministic optional
}): {
  success: boolean;
  successProb: number;
  offBonus: number;
  defBonus: number;
  liveMakeBonus: number;
  liveDefBonus: number;
  staminaRecoveryBonus: number;
  note: string;
} {
  const meta = getHalftimeAdjustmentMeta(params.choiceId);
  const clampedCoach = Math.max(68, Math.min(98, params.coachRating || 80));
  const successProb = Math.min(0.9, Math.max(0.45, 0.45 + ((clampedCoach - 68) / 30) * 0.43));
  const r = params.roll ?? Math.random();
  const success = r <= successProb;

  if (success) {
    return {
      success: true,
      successProb: Math.round(successProb * 100),
      offBonus: meta.offBonus,
      defBonus: meta.defBonus,
      liveMakeBonus: meta.liveMakeBonus,
      liveDefBonus: meta.liveDefBonus,
      staminaRecoveryBonus: meta.staminaRecoveryBonus,
      note: `✅ [${meta.shortTitle}] 하프타임 조정 적중! (${meta.effectBadge})`,
    };
  }
  return {
    success: false,
    successProb: Math.round(successProb * 100),
    offBonus: Number((meta.offBonus * 0.25).toFixed(2)),
    defBonus: Number((meta.defBonus * 0.25).toFixed(2)),
    liveMakeBonus: Number((meta.liveMakeBonus * 0.25).toFixed(4)),
    liveDefBonus: Number((meta.liveDefBonus * 0.25).toFixed(4)),
    staminaRecoveryBonus: Math.round(meta.staminaRecoveryBonus * 0.5),
    note: `⚠️ [${meta.shortTitle}] 상대 대응에 막혀 부분 적용 (효과 25%)`,
  };
}

/** AI 감독의 전반 스코어·고지대 상황 기반 자동 하프타임 조정 선택 */
export function chooseAiHalftimeAdjustment(params: {
  scoreDiff: number; // self - opp at halftime
  isHighAltitudeAway: boolean;
  oppDefense: DefensiveSchemeId;
}): HalftimeAdjustmentId {
  if (params.isHighAltitudeAway) return 'pace_stamina_manage';
  if (params.scoreDiff <= -6) return 'attack_mismatch';
  if (params.scoreDiff >= 6) return 'lockdown_adjust';
  if (params.oppDefense === 'zone_23' || params.oppDefense === 'drop') return 'counter_defense';
  return 'lockdown_adjust';
}

export function getSchemeLabel(id: OffensiveSchemeId | DefensiveSchemeId): string {
  const off = OFFENSIVE_SCHEMES.find((s) => s.id === id);
  if (off) return off.shortName;
  const def = DEFENSIVE_SCHEMES.find((s) => s.id === id);
  if (def) return def.shortName;
  return id;
}
