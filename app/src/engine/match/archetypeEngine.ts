import type {
  AgingArchetype,
  ArchetypeTransition,
  FreeAgent,
  Player,
  PlayerArchetypeState,
  PlayerSubRatings,
  PlayerTendencies,
} from '../../types/game';
import { ensurePlayer2KProfile } from './badgeEngine';

/**
 * 문서 기반 아키타입 엔진 (룰_선수시스템 §29 · §71 · §95 · §96).
 *
 * - 공개 아키타입 50종: 슈퍼스타(SS) 15 · 올스타(AS) 17 · 롤플레이어(RP) 18.
 * - 모든 선수는 Primary 1개 + Secondary 최대 1개 (Secondary 는 효과 50%, §29 가중치 규칙).
 * - 히든 아키타입(HD-01~14)은 이벤트 발동형이며 스카우팅에 표시되지 않으므로 이 엔진의 분류 대상이 아님.
 * - §96 매트릭스의 6대 카테고리(FIN/SHT/PLY/DEF/ATH/IQ) 범위 + [핵심] 세부 능력치 기준으로 적합도를 계산.
 */

export type ArchetypeTier = 'SS' | 'AS' | 'RP';
export type ArchetypeCategory = 'FIN' | 'SHT' | 'PLY' | 'DEF' | 'ATH' | 'IQ';
export const ARCHETYPE_CATEGORIES: ArchetypeCategory[] = ['FIN', 'SHT', 'PLY', 'DEF', 'ATH', 'IQ'];

type Range = [number, number];
type PosGroup = 'PG' | 'SG' | 'SF' | 'PF' | 'C';

interface ArchetypeContext {
  age: number;
  tendencies: PlayerTendencies;
  cats: Record<ArchetypeCategory, number>;
  sub: PlayerSubRatings;
}

export interface ArchetypeDef {
  code: string;
  tier: ArchetypeTier;
  nameEn: string;
  nameKo: string;
  /** §96 매트릭스 범위: FIN, SHT, PLY, DEF, ATH, IQ */
  ranges: [Range, Range, Range, Range, Range, Range];
  /** [핵심] 세부 능력치 최소 기준 (§96) */
  keys: [keyof PlayerSubRatings, number][];
  positions?: PosGroup[];
  agingClass: AgingArchetype;
  /** 반드시 충족해야 하는 추가 조건 (나이 · 성향 등) */
  condition?: (ctx: ArchetypeContext) => boolean;
  summary: string;
}

const def = (
  code: string,
  nameEn: string,
  nameKo: string,
  ranges: ArchetypeDef['ranges'],
  keys: ArchetypeDef['keys'],
  agingClass: AgingArchetype,
  summary: string,
  extra: Partial<Pick<ArchetypeDef, 'positions' | 'condition'>> = {}
): ArchetypeDef => ({
  code,
  tier: code.slice(0, 2) as ArchetypeTier,
  nameEn,
  nameKo,
  ranges,
  keys,
  agingClass,
  summary,
  ...extra,
});

/**
 * §71-A 볼호그 생성 로직 (2개 이상 충족): 득점력 높음 & 플레이메이킹 낮음 / 자기중심적 성향.
 * 데이터 스케일(PLY 하한 ~40)을 고려해 '득점 대비 플레이메이킹 격차' + '볼 분배 성향 하위권'으로 판정.
 */
function isBallHogProfile(c: ArchetypeContext): boolean {
  const scoring = Math.max(c.cats.FIN, c.cats.SHT);
  const scoringOverPlaymaking = scoring >= 70 && scoring - c.cats.PLY >= 10 && c.cats.SHT >= 66;
  const selfFirst = c.tendencies.passOut <= 35 && c.tendencies.touches >= 54;
  return scoringOverPlaymaking && selfFirst;
}

const GUARDS: PosGroup[] = ['PG', 'SG'];
const WINGS: PosGroup[] = ['SG', 'SF', 'PF'];
const BIGS: PosGroup[] = ['PF', 'C'];

export const ARCHETYPE_CATALOG: ArchetypeDef[] = [
  // ── 슈퍼스타 (SS) 15종 — §29-A + §71 ──
  def('SS-01', 'Transcendent Scorer', '초월적 스코어러', [[90, 99], [88, 97], [72, 85], [55, 72], [82, 93], [80, 90]], [['closeShot', 94], ['threePoint', 88], ['midRange', 90]], 'balanced_two_way', '모든 거리·모든 방식으로 득점하는 시대 초월형 득점원'),
  def('SS-02', 'Point God', '포인트 갓', [[68, 82], [70, 84], [94, 99], [70, 85], [78, 90], [90, 98]], [['passVision', 95], ['passAccuracy', 93], ['ballHandle', 90]], 'iq_playmaker', '패스·지능으로 경기 자체를 지배', { positions: GUARDS }),
  def('SS-03', 'Defensive Anchor + Playmaker', '수비 앵커 플레이메이커', [[72, 85], [62, 78], [82, 92], [88, 96], [83, 92], [88, 96]], [['perimeterDef', 90], ['interiorDef', 85], ['passVision', 85]], 'balanced_two_way', '수비와 조직력으로 팀 전체를 움직임'),
  def('SS-04', 'Volume Efficiency God', '볼륨 효율의 신', [[88, 97], [82, 93], [75, 87], [58, 74], [85, 93], [82, 90]], [['closeShot', 90], ['threePoint', 82]], 'balanced_two_way', '대량 득점과 최상위 TS%를 동시에'),
  def('SS-05', 'The Closer', '클로저', [[80, 92], [80, 92], [70, 83], [60, 75], [80, 90], [88, 96]], [['midRange', 90], ['ballHandle', 88], ['shotIQ', 92]], 'skill_shooter', '경기 마지막 5분에 다른 레벨이 되는 빅샷 메이커'),
  def('SS-06', 'Unstoppable Force', '언스토퍼블 포스', [[94, 99], [55, 72], [65, 80], [75, 88], [94, 99], [72, 85]], [['drivingDunk', 96], ['standingDunk', 94], ['strength', 93]], 'athletic_slasher', '막을 수 없는 물리적 지배력', { positions: ['SF', 'PF', 'C'] }),
  def('SS-07', '3-Level Scorer Elite', '3레벨 엘리트 스코어러', [[85, 94], [88, 96], [76, 87], [60, 75], [82, 92], [80, 88]], [['threePoint', 90], ['midRange', 88], ['closeShot', 88]], 'skill_shooter', '3점·중거리·돌파 모두 S급'),
  def('SS-08', 'Two-Way Superstar', '투웨이 슈퍼스타', [[82, 92], [78, 90], [75, 87], [88, 96], [84, 93], [84, 92]], [['perimeterDef', 90], ['steal', 82]], 'balanced_two_way', '공수 모두 리그 최상위'),
  def('SS-09', 'Gravity Creator', '그래비티 크리에이터', [[78, 90], [90, 98], [72, 84], [60, 75], [80, 90], [82, 90]], [['threePoint', 93]], 'skill_shooter', '존재만으로 수비를 무너뜨리는 슈팅 중력'),
  def('SS-10', 'Iso Maestro', '아이솔레이션 마에스트로', [[85, 95], [82, 92], [78, 88], [55, 70], [83, 93], [84, 92]], [['ballHandle', 93], ['drivingLayup', 88], ['midRange', 88]], 'balanced_two_way', '1대1 창조력의 극치', { positions: ['PG', 'SG', 'SF'] }),
  def('SS-11', 'Rim Tyrant', '림 타이런트', [[95, 99], [40, 60], [60, 75], [78, 90], [92, 99], [70, 82]], [['closeShot', 97], ['drivingDunk', 95]], 'athletic_slasher', '페인트 진입이 곧 득점'),
  def('SS-12', 'Playmaking Big', '플레이메이킹 빅', [[75, 88], [68, 82], [88, 96], [72, 85], [78, 88], [90, 98]], [['passVision', 93], ['passIQ', 95]], 'iq_playmaker', '빅맨이지만 팀 전체의 브레인', { positions: BIGS }),
  def('SS-13', 'Triple-Double Machine', '트리플더블 머신', [[78, 90], [68, 82], [88, 95], [74, 87], [82, 92], [86, 94]], [['defRebound', 86], ['passVision', 88]], 'iq_playmaker', '득점·리바운드·패스를 전부 생산하는 엔진'),
  def('SS-14', 'One-Way Scorer', '원웨이 스코어러', [[88, 97], [88, 97], [68, 82], [20, 45], [82, 92], [72, 84]], [['threePoint', 88], ['closeShot', 88]], 'balanced_two_way', '공격 극상위, 수비 최하위'),
  def('SS-15', 'One-Way Defender', '원웨이 디펜더', [[55, 70], [30, 50], [55, 72], [90, 98], [83, 93], [82, 92]], [['perimeterDef', 92], ['steal', 88], ['interiorDef', 82]], 'balanced_two_way', '수비 극상위, 슈팅 최하위'),

  // ── 올스타 (AS) 17종 — §29-B + §95 ──
  def('AS-01', 'Elite 3&D Wing', '엘리트 3&D 윙', [[68, 80], [84, 93], [62, 75], [82, 92], [78, 88], [75, 85]], [['threePoint', 86], ['perimeterDef', 84]], 'skill_shooter', '3점+수비 특화 윙', { positions: WINGS }),
  def('AS-02', 'Scoring Point Guard', '스코어링 포인트가드', [[72, 84], [78, 90], [80, 90], [60, 75], [78, 88], [78, 88]], [['midRange', 80], ['ballHandle', 85]], 'balanced_two_way', '득점과 패스를 겸비한 가드', { positions: GUARDS }),
  def('AS-03', 'Stretch Big', '스트레치 빅', [[72, 83], [80, 91], [58, 72], [68, 80], [72, 83], [70, 82]], [['threePoint', 82], ['defRebound', 75]], 'skill_shooter', '3점 가능 빅맨, 스페이싱+리바운드', { positions: BIGS }),
  def('AS-04', 'Slasher', '슬래셔', [[82, 92], [50, 68], [68, 80], [62, 76], [86, 95], [68, 80]], [['drivingDunk', 86]], 'athletic_slasher', '드라이브·덩크·레이업 특화'),
  def('AS-05', 'Defensive Stopper', '디펜시브 스토퍼', [[60, 75], [55, 70], [58, 72], [88, 96], [80, 90], [78, 88]], [['perimeterDef', 88], ['steal', 80]], 'balanced_two_way', '수비 하나만큼은 리그 최고', { positions: ['PG', 'SG', 'SF'] }),
  def('AS-06', 'Mid-Range Maestro', '미드레인지 마에스트로', [[78, 90], [82, 92], [68, 80], [55, 70], [72, 83], [80, 90]], [['midRange', 90]], 'skill_shooter', '중거리가 무기 (픽앤팝·페이더웨이)'),
  def('AS-07', 'Pick-and-Roll Specialist', '픽앤롤 스페셜리스트', [[75, 87], [70, 83], [78, 90], [68, 80], [76, 87], [82, 92]], [['ballHandle', 84], ['passIQ', 88]], 'iq_playmaker', '픽앤롤 공수 최적화', { positions: GUARDS }),
  def('AS-08', 'Point Forward', '포인트 포워드', [[74, 86], [70, 84], [80, 90], [68, 80], [78, 88], [82, 90]], [['passVision', 84]], 'iq_playmaker', '포워드지만 볼 핸들·오케스트레이션', { positions: ['SF', 'PF'] }),
  def('AS-09', 'Rim Protector', '림 프로텍터', [[72, 84], [42, 58], [52, 68], [85, 95], [80, 90], [74, 84]], [['interiorDef', 90], ['block', 88]], 'rim_anchor', '페인트존 수호신 (블록+리바운드)', { positions: BIGS }),
  def('AS-10', 'Versatile Defender', '멀티 디펜더', [[60, 74], [55, 70], [62, 76], [86, 95], [80, 90], [82, 92]], [['helpDefIQ', 90], ['perimeterDef', 82], ['interiorDef', 78]], 'balanced_two_way', '1번~5번 수비 가능', { positions: ['SF', 'PF'] }),
  def('AS-11', 'Shot Creator', '샷 크리에이터', [[80, 90], [78, 90], [76, 88], [55, 68], [80, 88], [80, 88]], [['ballHandle', 86], ['offDribbleShot', 86]], 'balanced_two_way', '자기 슛을 스스로 만드는 능력 최고'),
  def('AS-12', 'Floor Spacer', '플로어 스페이서', [[60, 74], [86, 95], [55, 70], [62, 76], [70, 82], [70, 82]], [['threePoint', 88]], 'skill_shooter', '오픈 슛 성공률 극대화'),
  def('AS-13', 'High-Motor Big', '하이모터 빅', [[78, 90], [50, 65], [58, 72], [72, 84], [84, 93], [70, 80]], [['offRebound', 86], ['defRebound', 82], ['hustle', 90]], 'rim_anchor', '에너지·리바운드·허슬 빅맨', { positions: BIGS }),
  def('AS-14', 'Secondary Playmaker', '세컨더리 플레이메이커', [[65, 78], [68, 80], [80, 90], [62, 76], [74, 85], [78, 88]], [['passAccuracy', 82], ['ballHandle', 80]], 'iq_playmaker', '두 번째 볼 핸들러'),
  def('AS-15', 'Catch-and-Shoot Sniper', '캐치앤슛 스나이퍼', [[55, 70], [88, 96], [55, 68], [60, 74], [70, 82], [70, 80]], [['threePoint', 90], ['freeThrow', 85]], 'skill_shooter', '받자마자 3점, 딜레이 없는 릴리즈'),
  def('AS-16', 'Two-Way Guard/Wing', '투웨이 가드/윙', [[68, 82], [65, 78], [70, 85], [80, 92], [72, 85], [76, 86]], [['steal', 80], ['perimeterDef', 82], ['ballHandle', 78]], 'balanced_two_way', '공수 양방향 평균 이상 가드/윙', { positions: ['PG', 'SG', 'SF'] }),
  def('AS-17', 'Post Maestro', '포스트 마에스트로', [[83, 93], [45, 62], [60, 74], [68, 82], [72, 85], [74, 84]], [['postControl', 86], ['closeShot', 82]], 'rim_anchor', '포스트업 기반 인사이드 득점', { positions: BIGS }),

  // ── 롤플레이어 (RP) 18종 — §29-C + §71 + §95 ──
  def('RP-01', '3&D Specialist', '3&D 스페셜리스트', [[55, 68], [78, 88], [50, 65], [78, 88], [68, 80], [68, 78]], [['threePoint', 80], ['perimeterDef', 80]], 'skill_shooter', '3점+수비 전문', { positions: WINGS }),
  def('RP-02', 'Backup Ball Handler', '백업 볼핸들러', [[60, 74], [60, 74], [74, 85], [58, 72], [70, 82], [74, 84]], [['ballHandle', 78], ['passAccuracy', 76]], 'iq_playmaker', '볼 운반·오케스트레이션 보조', { positions: GUARDS }),
  def('RP-03', 'Offensive Rebounder', '공격 리바운더', [[72, 84], [38, 55], [45, 60], [62, 76], [82, 92], [62, 74]], [['offRebound', 88], ['hustle', 86]], 'rim_anchor', '세컨드 찬스 제공', { positions: BIGS }),
  def('RP-04', 'Defensive Specialist', '수비 스페셜리스트', [[50, 65], [50, 65], [52, 67], [84, 93], [75, 86], [80, 90]], [['helpDefIQ', 88], ['perimeterDef', 82]], 'balanced_two_way', '상대 에이스 맞춤 봉쇄'),
  def('RP-05', 'Energy Big', '에너지 빅', [[72, 84], [38, 55], [50, 65], [70, 82], [82, 92], [64, 76]], [['hustle', 90]], 'rim_anchor', '허슬·스크린·수비 빅맨', { positions: BIGS }),
  def('RP-06', 'Corner 3 Specialist', '코너 3점 스페셜리스트', [[50, 65], [80, 90], [48, 62], [60, 74], [66, 78], [66, 76]], [['threePoint', 84]], 'skill_shooter', '코너 3점 전문', { positions: WINGS }),
  def('RP-07', 'Backup Scorer', '벤치 스코어러', [[70, 82], [70, 82], [65, 78], [52, 66], [72, 84], [66, 78]], [], 'balanced_two_way', '벤치 득점 에너지'),
  def('RP-08', 'Transition Runner', '트랜지션 러너', [[72, 84], [55, 70], [58, 72], [55, 70], [86, 95], [62, 74]], [['speed', 88], ['vertical', 84]], 'athletic_slasher', '속공 득점 전문'),
  def('RP-09', 'Screen Setter', '스크린 세터', [[60, 74], [42, 58], [55, 70], [62, 76], [75, 86], [72, 82]], [['strength', 84]], 'rim_anchor', '스크린으로 오펜스 흐름 창출', { positions: BIGS }),
  def('RP-10', 'Lob Threat', '롭 스렛', [[78, 90], [38, 55], [45, 60], [60, 74], [88, 96], [60, 72]], [['standingDunk', 88], ['vertical', 90]], 'athletic_slasher', '앨리웁 전문 피니셔', { positions: ['SF', 'PF', 'C'] }),
  def('RP-11', 'Perimeter Pest', '페리미터 페스트', [[52, 66], [58, 72], [65, 78], [80, 90], [76, 88], [76, 86]], [['steal', 82], ['hustle', 86]], 'balanced_two_way', '볼핸들러 끈질긴 압박', { positions: ['PG', 'SG', 'SF'] }),
  def('RP-12', 'Stretch 5', '스트레치 5', [[65, 78], [76, 87], [50, 65], [68, 80], [68, 80], [68, 78]], [['threePoint', 78]], 'skill_shooter', '3점 쏘는 센터', { positions: ['C'] }),
  def('RP-13', 'Hustle Connector', '허슬 커넥터', [[62, 76], [55, 70], [62, 76], [68, 80], [80, 90], [74, 84]], [['hustle', 88], ['helpDefIQ', 84]], 'balanced_two_way', '스탯에 안 잡히는 모든 기여'),
  def('RP-14', 'Veteran Glue Guy', '베테랑 접착제', [[55, 70], [62, 76], [66, 78], [66, 78], [62, 75], [84, 94]], [['passIQ', 84], ['helpDefIQ', 82]], 'iq_playmaker', '팀 결속·경험으로 시스템 유지', { condition: (c) => c.age >= 31 }),
  def('RP-15', 'Raw Athletic Prospect', '원석 운동능력 유망주', [[68, 82], [35, 55], [45, 62], [55, 72], [88, 97], [50, 65]], [['vertical', 86]], 'athletic_slasher', '운동능력만 있고 기술은 미완성', { condition: (c) => c.age <= 23 }),
  def('RP-16', 'Ball Hog', '볼호그', [[78, 90], [75, 88], [15, 35], [42, 58], [78, 88], [55, 70]], [], 'balanced_two_way', '팀 오펜스보다 개인 득점 우선', {
    positions: ['PG', 'SG', 'SF', 'PF'],
    // §71-A 생성 로직: 득점력 높음 + 볼 분배 성향 극히 낮음 (자기중심적 성향)
    condition: isBallHogProfile,
  }),
  def('RP-17', 'Pace Pusher', '페이스 푸셔', [[62, 76], [42, 65], [74, 86], [48, 65], [88, 96], [68, 80]], [['speed', 90], ['speedWithBall', 85]], 'athletic_slasher', '속공 전환 템포 컨트롤러', { positions: GUARDS }),
  def('RP-18', 'Crafty Scorer', '기교형 스코어러', [[72, 84], [72, 84], [62, 76], [40, 60], [42, 62], [78, 88]], [['midRange', 82], ['drivingLayup', 80]], 'skill_shooter', '풋워크·플로터·파울 유도 기교파 (쇠퇴 느림)', { positions: GUARDS }),
];

export const ARCHETYPE_BY_CODE: Record<string, ArchetypeDef> = Object.fromEntries(
  ARCHETYPE_CATALOG.map((a) => [a.code, a])
);

export const ARCHETYPE_TIER_META: Record<ArchetypeTier, { label: string; color: string }> = {
  SS: { label: '슈퍼스타', color: '#fdb927' },
  AS: { label: '올스타', color: '#38bdf8' },
  RP: { label: '롤플레이어', color: '#94a3b8' },
};

/** OVR 기반 계층 (§15: SS 리그 최정상 · AS 상위 5~10% · RP 그 외) */
export const ARCHETYPE_TIER_OVR = { SS: 90, AS: 83 } as const;

export function getArchetypeTierForOvr(ovr: number): ArchetypeTier {
  if (ovr >= ARCHETYPE_TIER_OVR.SS) return 'SS';
  if (ovr >= ARCHETYPE_TIER_OVR.AS) return 'AS';
  return 'RP';
}

const topMean = (vals: number[], k: number): number => {
  const sorted = [...vals].sort((a, b) => b - a);
  return sorted.slice(0, k).reduce((s, v) => s + v, 0) / k;
};

/** 30종 세부 능력치 → §96 6대 카테고리 대표값 */
export function computeArchetypeCategories(s: PlayerSubRatings): Record<ArchetypeCategory, number> {
  return {
    FIN: topMean([s.closeShot, s.drivingLayup, s.drivingDunk, s.standingDunk, s.postControl, s.drawFoul], 4),
    SHT: s.threePoint * 0.35 + s.midRange * 0.3 + s.freeThrow * 0.15 + s.offDribbleShot * 0.2,
    PLY: (s.passAccuracy + s.passVision + s.ballHandle + s.speedWithBall) / 4,
    DEF: topMean([s.perimeterDef, s.interiorDef, s.steal, s.block, s.helpDefIQ], 3),
    ATH: (s.speed + s.agility + s.vertical + s.strength) / 4,
    IQ: (s.shotIQ + s.passIQ + s.helpDefIQ) / 3,
  };
}

function positionGroups(pos: string): PosGroup[] {
  const up = (pos || 'SF').toUpperCase();
  const out = new Set<PosGroup>();
  for (const token of up.split(/[/\s-]+/)) {
    if (token === 'G') {
      out.add('PG');
      out.add('SG');
    } else if (token === 'F') {
      out.add('SF');
      out.add('PF');
    } else if (['PG', 'SG', 'SF', 'PF', 'C'].includes(token)) {
      out.add(token as PosGroup);
    }
  }
  if (out.size === 0) out.add('SF');
  return [...out];
}

const LEVEL_SHIFT_MIN = -10;
const LEVEL_SHIFT_MAX = 14;
const FIT_SCALE = 420;
const TIER_PROMOTION_MARGIN = 3;

/** 아키타입 적합 거리 (낮을수록 적합). 조건 미충족 시 Infinity */
function archetypeDistance(arch: ArchetypeDef, ctx: ArchetypeContext, groups: PosGroup[]): number {
  if (arch.condition && !arch.condition(ctx)) return Infinity;
  const values = ARCHETYPE_CATEGORIES.map((c) => ctx.cats[c]);
  const mids = arch.ranges.map(([lo, hi]) => (lo + hi) / 2);
  const meanV = values.reduce((s, v) => s + v, 0) / values.length;
  const meanM = mids.reduce((s, v) => s + v, 0) / mids.length;
  // 매트릭스는 '전성기(Peak)' 기준이므로 선수 전체 레벨을 일부 보정한 뒤 '형태(shape)'로 비교
  const shift = Math.max(LEVEL_SHIFT_MIN, Math.min(LEVEL_SHIFT_MAX, meanM - meanV));

  let dist = 0;
  values.forEach((v, i) => {
    const [lo, hi] = arch.ranges[i];
    const adj = v + shift;
    const gap = adj < lo ? lo - adj : adj > hi ? adj - hi : 0;
    dist += gap * gap;
  });
  for (const [key, min] of arch.keys) {
    // [핵심] 세부 능력치는 레벨 보정을 절반만 적용 (특기 판정은 더 엄격하게)
    const short = min - (ctx.sub[key] + shift * 0.5);
    if (short > 0) dist += short * short * 0.7;
  }
  // §95 '포지션 적합' — 부적합 포지션은 후보에서 제외
  if (arch.positions && !arch.positions.some((p) => groups.includes(p))) return Infinity;
  return dist;
}

export interface ArchetypeAssignment {
  primary: ArchetypeDef;
  primaryFit: number;
  secondary: ArchetypeDef | null;
  secondaryFit: number;
  tier: ArchetypeTier;
}

type ArchetypeSubject = Pick<Player, 'id' | 'name' | 'pos' | 'age' | 'ovr' | 'ratings'> &
  Partial<Pick<Player, 'subRatings' | 'badges' | 'hiddenProfile'>>;

const assignmentCache = new WeakMap<object, ArchetypeAssignment>();

const toFit = (dist: number): number => (Number.isFinite(dist) ? Math.round(100 * Math.exp(-dist / FIT_SCALE)) : 0);

/**
 * Primary + Secondary 아키타입 배정.
 * - Primary: OVR 계층(SS/AS/RP) 안에서 가장 적합한 아키타입
 * - Secondary: 같은 계층 또는 한 단계 아래 계층에서 차순위 (적합도 70+ & Primary 대비 -15 이내)
 */
export function assignPlayerArchetypes(player: ArchetypeSubject | FreeAgent): ArchetypeAssignment {
  const cached = assignmentCache.get(player);
  if (cached) return cached;

  const profile = ensurePlayer2KProfile(player as Player);
  const ctx: ArchetypeContext = {
    age: player.age,
    tendencies: profile.hiddenProfile.tendencies,
    cats: computeArchetypeCategories(profile.subRatings),
    sub: profile.subRatings,
  };
  const groups = positionGroups(player.pos);
  const baseTier = getArchetypeTierForOvr(player.ovr);

  const scored = ARCHETYPE_CATALOG.map((a) => ({ a, d: archetypeDistance(a, ctx, groups) })).filter((x) =>
    Number.isFinite(x.d)
  );
  const bestIn = (t: ArchetypeTier) => scored.filter((x) => x.a.tier === t).sort((x, y) => x.d - y.d);

  // 경계 승격: 계층 기준 OVR -3 이내이면서 상위 계층 아키타입에 '전형적으로' 부합하면 승격
  // (예: OVR 81 의 정상급 림 프로텍터 → AS-09). §15 계층은 OVR 이 아닌 '리그 내 역할 위상' 기준이기 때문.
  let tier = baseTier;
  const upperTier: ArchetypeTier | null = baseTier === 'RP' ? 'AS' : baseTier === 'AS' ? 'SS' : null;
  if (upperTier) {
    const threshold = upperTier === 'SS' ? ARCHETYPE_TIER_OVR.SS : ARCHETYPE_TIER_OVR.AS;
    const upBest = bestIn(upperTier)[0];
    const ownBest = bestIn(baseTier)[0];
    if (
      upBest &&
      player.ovr >= threshold - TIER_PROMOTION_MARGIN &&
      toFit(upBest.d) >= 78 &&
      toFit(upBest.d) >= (ownBest ? toFit(ownBest.d) : 0) + 5
    ) {
      tier = upperTier;
    }
  }
  const lowerTier: ArchetypeTier | null = tier === 'SS' ? 'AS' : tier === 'AS' ? 'RP' : null;
  const inTier = bestIn(tier);
  // §71-A: 볼호그는 성향 조건이 정체성이므로 RP 계층에서 조건 충족 시 Primary 로 우선 배정
  const ballHog = tier === 'RP' ? inTier.find((x) => x.a.code === 'RP-16') : undefined;
  const primaryEntry = ballHog ?? inTier[0] ?? scored.sort((x, y) => x.d - y.d)[0];
  const primary = primaryEntry.a;
  const primaryFit = toFit(primaryEntry.d);

  const secondaryPool = scored
    .filter((x) => x.a.code !== primary.code && (x.a.tier === tier || x.a.tier === lowerTier))
    .sort((x, y) => x.d - y.d);
  let secondary: ArchetypeDef | null = null;
  let secondaryFit = 0;
  const cand = secondaryPool[0];
  if (cand) {
    const fit = toFit(cand.d);
    if (fit >= 70 && fit >= primaryFit - 15) {
      secondary = cand.a;
      secondaryFit = fit;
    }
  }

  const result: ArchetypeAssignment = { primary, primaryFit, secondary, secondaryFit, tier };
  assignmentCache.set(player, result);
  return result;
}

/** 표시용 라벨: "SS-12 플레이메이킹 빅" */
export function formatArchetypeLabel(a: ArchetypeDef): string {
  return `${a.code} ${a.nameKo}`;
}

/** 전체 아키타입 적합도 순위 (검증·디버그·스카우팅 참고용) */
export function rankArchetypeFits(player: ArchetypeSubject | FreeAgent): { code: string; fit: number }[] {
  const profile = ensurePlayer2KProfile(player as Player);
  const ctx: ArchetypeContext = {
    age: player.age,
    tendencies: profile.hiddenProfile.tendencies,
    cats: computeArchetypeCategories(profile.subRatings),
    sub: profile.subRatings,
  };
  const groups = positionGroups(player.pos);
  return ARCHETYPE_CATALOG.map((a) => ({ code: a.code, fit: toFit(archetypeDistance(a, ctx, groups)) }))
    .filter((x) => x.fit > 0)
    .sort((a, b) => b.fit - a.fit);
}

// ════════════════════════════════════════════════════════════════════════════
// Phase 22-A. 시즌 고정 아키타입 상태 (§15 진화 경로) — 시즌 종료 시에만 전환
// ════════════════════════════════════════════════════════════════════════════

type ResolvableSubject = (ArchetypeSubject | FreeAgent) & { archetypeState?: PlayerArchetypeState };

const resolvedCache = new WeakMap<object, ArchetypeAssignment>();

/**
 * 표시 · 경기 엔진 · 에이징 분류에 쓰는 '현재 시즌' 아키타입.
 * - `archetypeState`(직전 오프시즌에 확정)가 있으면 그것을 그대로 사용 → 시즌 중 훈련으로 능력치가 바뀌어도 고정
 * - 없으면(개막 시즌 · 신규 선수) 현재 능력치로 즉시 산출
 */
export function resolvePlayerArchetypes(player: ResolvableSubject): ArchetypeAssignment {
  const cached = resolvedCache.get(player);
  if (cached) return cached;
  const live = assignPlayerArchetypes(player);
  const st = player.archetypeState;
  let result = live;
  if (st && ARCHETYPE_BY_CODE[st.primary]) {
    const fits = new Map(rankArchetypeFits(player).map((f) => [f.code, f.fit]));
    const primary = ARCHETYPE_BY_CODE[st.primary];
    const secondary = st.secondary ? ARCHETYPE_BY_CODE[st.secondary] ?? null : null;
    result = {
      primary,
      primaryFit: fits.get(primary.code) ?? live.primaryFit,
      secondary,
      secondaryFit: secondary ? fits.get(secondary.code) ?? 0 : 0,
      tier: st.tier,
    };
  }
  resolvedCache.set(player, result);
  return result;
}

/** §15 [아키타입 진화 경로] 표의 공식 전환 사유 */
const DOC_TRANSITION_REASONS: Record<string, string> = {
  'AS-04>AS-12': '§15 나이 32+ · 운동능력 하락 · 3점 B+ 유지 → 플로어 스페이서 전환',
  'SS-01>SS-02': '§15 34세+ · 볼륨 감소 수용 · BQ S → 포인트 갓 전환',
  'AS-09>AS-03': '§15 3점 훈련 성공 · 기동력 향상 → 스트레치 빅 전환',
  'RP-05>RP-01': '§15 Work Ethic S · 3점 C→B+ 개발 → 3&D 스페셜리스트 전환',
  'AS-02>SS-02': '§15 30세+ · 패스 우선 운영으로 진화 → 포인트 갓',
  'RP-15>AS-04': '§15 원석 운동능력 유망주 3시즌 개발 성공 → 슬래셔',
  'RP-15>AS-01': '§15 원석 운동능력 유망주 3시즌 개발 성공 → 엘리트 3&D 윙',
  'SS-08>AS-08': '§15 35세+ · 운동능력 급락 → 포인트 포워드로 역할 전환',
  'AS-13>AS-03': '§15 슈팅 개발 성공(3PT C+) → 스트레치 빅 전환',
  'RP-07>RP-01': '§15 수비 집중 훈련 + 3점 유지 → 3&D 스페셜리스트 전환',
  'AS-14>AS-02': '§15 득점 능력치 급성장 → 스코어링 포인트가드 전환',
};

const CATEGORY_KO: Record<ArchetypeCategory, string> = {
  FIN: '마무리',
  SHT: '슈팅',
  PLY: '플레이메이킹',
  DEF: '수비',
  ATH: '운동능력',
  IQ: 'BQ',
};

/** 프라이머리 교체 히스테리시스: 같은 계층 내 전환은 새 적합도가 이 값 이상 높아야 함 (시즌마다 들쭉날쭉 방지) */
export const ARCHETYPE_EVOLVE_MARGIN = 6;
/** 계층 강등 히스테리시스: 계층 기준 OVR 보다 이만큼 더 떨어져야 강등 */
export const ARCHETYPE_DEMOTE_BUFFER = 1;

export interface ArchetypeEvolutionResult {
  state: PlayerArchetypeState;
  transition: ArchetypeTransition | null;
  label: string | null;
}

const TIER_RANK: Record<ArchetypeTier, number> = { RP: 0, AS: 1, SS: 2 };

/**
 * 시즌 종료(오프시즌 롤오버) 시 성장·쇠퇴 결과로 아키타입 전환을 판정한다.
 * @param prev  롤오버 직전 선수 (지난 시즌 능력치 · 저장된 상태)
 * @param next  성장/쇠퇴가 반영된 선수 (새 능력치 · 새 나이 · 새 OVR)
 */
export function evolvePlayerArchetype(
  prev: ResolvableSubject,
  next: ResolvableSubject,
  season: string
): ArchetypeEvolutionResult {
  const before = resolvePlayerArchetypes(prev);
  const liveNext = assignPlayerArchetypes({ ...next, archetypeState: undefined } as ResolvableSubject);
  const fitsNext = new Map(rankArchetypeFits(next).map((f) => [f.code, f.fit]));

  // 1) 계층 판정 (강등은 버퍼 적용)
  let tier = liveNext.tier;
  if (TIER_RANK[tier] < TIER_RANK[before.tier]) {
    const keepThreshold = before.tier === 'SS' ? ARCHETYPE_TIER_OVR.SS : ARCHETYPE_TIER_OVR.AS;
    if (next.ovr >= keepThreshold - ARCHETYPE_DEMOTE_BUFFER - TIER_PROMOTION_MARGIN && before.tier !== 'SS') {
      tier = before.tier;
    } else if (before.tier === 'SS' && next.ovr >= ARCHETYPE_TIER_OVR.SS - ARCHETYPE_DEMOTE_BUFFER) {
      tier = before.tier;
    }
  }

  // 2) 프라이머리 판정
  let primary: ArchetypeDef;
  let secondary: ArchetypeDef | null;
  const prevFitNow = fitsNext.get(before.primary.code) ?? 0;
  if (tier === liveNext.tier) {
    primary = liveNext.primary;
    secondary = liveNext.secondary;
    // 같은 계층에서 기존 프라이머리가 여전히 유효하면 히스테리시스 적용
    const forcedBallHog = primary.code === 'RP-16';
    if (
      !forcedBallHog &&
      before.tier === tier &&
      primary.code !== before.primary.code &&
      prevFitNow > 0 &&
      (fitsNext.get(primary.code) ?? 0) - prevFitNow < ARCHETYPE_EVOLVE_MARGIN
    ) {
      primary = before.primary;
      secondary = liveNext.secondary && liveNext.secondary.code !== primary.code ? liveNext.secondary : before.secondary;
    }
  } else {
    // 강등 버퍼로 계층을 유지한 경우: 그 계층에서 가장 적합한 아키타입 (기존 우선)
    const inTier = rankArchetypeFits(next)
      .map((f) => ({ def: ARCHETYPE_BY_CODE[f.code], fit: f.fit }))
      .filter((x) => x.def.tier === tier);
    const keep = inTier.find((x) => x.def.code === before.primary.code);
    const best = inTier[0];
    primary = keep && (!best || best.fit - keep.fit < ARCHETYPE_EVOLVE_MARGIN) ? keep.def : best?.def ?? before.primary;
    secondary = before.secondary && before.secondary.code !== primary.code ? before.secondary : null;
  }
  if (secondary && secondary.code === primary.code) secondary = null;

  const prevState = prev.archetypeState;
  const history = [...(prevState?.history ?? [])];
  let transition: ArchetypeTransition | null = null;
  let label: string | null = null;

  if (primary.code !== before.primary.code) {
    const kind: ArchetypeTransition['kind'] =
      TIER_RANK[tier] > TIER_RANK[before.tier] ? 'tier_up' : TIER_RANK[tier] < TIER_RANK[before.tier] ? 'tier_down' : 'evolve';
    const docReason = DOC_TRANSITION_REASONS[`${before.primary.code}>${primary.code}`];
    let reason = docReason ?? '';
    if (!reason) {
      const prevCats = computeArchetypeCategories(ensurePlayer2KProfile(prev as Player).subRatings);
      const nextCats = computeArchetypeCategories(ensurePlayer2KProfile(next as Player).subRatings);
      const deltas = ARCHETYPE_CATEGORIES.map((c) => ({ c, d: nextCats[c] - prevCats[c] })).sort(
        (a, b) => Math.abs(b.d) - Math.abs(a.d)
      );
      const top = deltas[0];
      const driver =
        top && Math.abs(top.d) >= 1
          ? `${CATEGORY_KO[top.c]} ${top.d > 0 ? '+' : ''}${top.d.toFixed(1)}`
          : '역할 재정의';
      reason =
        kind === 'tier_up'
          ? `성장 승격 (${ARCHETYPE_TIER_META[tier].label} 계층 진입 · ${driver})`
          : kind === 'tier_down'
            ? `쇠퇴 강등 (${ARCHETYPE_TIER_META[tier].label} 계층 · ${driver})`
            : `플레이스타일 진화 (${driver})`;
    }
    transition = { season, from: before.primary.code, to: primary.code, kind, reason };
    history.push(transition);
    label = `${formatArchetypeLabel(before.primary)} → ${formatArchetypeLabel(primary)} · ${reason}`;
  }

  const state: PlayerArchetypeState = {
    primary: primary.code,
    secondary: secondary?.code ?? null,
    tier,
    since: transition ? season : prevState?.since ?? season,
    history: history.slice(-8),
  };
  return { state, transition, label };
}

// ════════════════════════════════════════════════════════════════════════════
// Phase 22-B. 아키타입 경기 엔진 효과 — Primary 100% · Secondary 50% (§29 가중치 규칙)
// ════════════════════════════════════════════════════════════════════════════

/**
 * 경기 엔진 보정치.
 * - usage: 득점 점유 배수 증감 / three·rim: 슛 선택 비중 증감(절대값) / ftRate: 자유투 유도 배수 증감
 * - fgPct·threePct: 성공률 가산 / ast·reb·stl·blk: 생산 배수 증감
 * - off·def: 팀 전력 기여(능력치 포인트) / clutch: 플레이오프·클러치 가산(능력치 포인트)
 */
export interface ArchetypeMatchEffect {
  usage: number;
  three: number;
  rim: number;
  ftRate: number;
  fgPct: number;
  threePct: number;
  ast: number;
  reb: number;
  stl: number;
  blk: number;
  off: number;
  def: number;
  clutch: number;
}

const ZERO_EFFECT: ArchetypeMatchEffect = {
  usage: 0,
  three: 0,
  rim: 0,
  ftRate: 0,
  fgPct: 0,
  threePct: 0,
  ast: 0,
  reb: 0,
  stl: 0,
  blk: 0,
  off: 0,
  def: 0,
  clutch: 0,
};

const fx = (e: Partial<ArchetypeMatchEffect>): ArchetypeMatchEffect => ({ ...ZERO_EFFECT, ...e });

export const ARCHETYPE_MATCH_EFFECTS: Record<string, ArchetypeMatchEffect> = {
  // ── SS ──
  'SS-01': fx({ usage: 0.14, fgPct: 0.012, threePct: 0.008, off: 1.2, clutch: 1.0 }),
  'SS-02': fx({ usage: -0.04, ast: 0.28, off: 1.0, clutch: 0.6 }),
  'SS-03': fx({ ast: 0.15, stl: 0.1, blk: 0.1, off: 0.3, def: 1.4 }),
  'SS-04': fx({ usage: 0.12, fgPct: 0.018, ftRate: 0.1, off: 1.1 }),
  'SS-05': fx({ usage: 0.06, fgPct: 0.006, off: 0.6, clutch: 2.0 }),
  'SS-06': fx({ rim: 0.12, three: -0.1, fgPct: 0.02, ftRate: 0.22, reb: 0.1, off: 1.0 }),
  'SS-07': fx({ usage: 0.1, fgPct: 0.01, threePct: 0.01, off: 1.0 }),
  'SS-08': fx({ stl: 0.12, off: 0.6, def: 1.2 }),
  'SS-09': fx({ usage: 0.08, three: 0.14, threePct: 0.02, off: 1.2 }),
  'SS-10': fx({ usage: 0.12, ftRate: 0.1, fgPct: 0.006, off: 0.8, clutch: 0.8 }),
  'SS-11': fx({ rim: 0.16, three: -0.18, fgPct: 0.03, ftRate: 0.2, reb: 0.15, off: 0.8 }),
  'SS-12': fx({ usage: -0.02, ast: 0.32, reb: 0.08, off: 1.1 }),
  'SS-13': fx({ ast: 0.2, reb: 0.2, off: 0.9 }),
  'SS-14': fx({ usage: 0.14, fgPct: 0.01, off: 1.0, def: -1.2 }),
  'SS-15': fx({ usage: -0.1, three: -0.06, stl: 0.2, blk: 0.1, off: -0.4, def: 1.8 }),
  // ── AS ──
  'AS-01': fx({ usage: -0.04, three: 0.1, threePct: 0.015, stl: 0.06, def: 0.7 }),
  'AS-02': fx({ usage: 0.08, three: 0.04, ast: 0.08, off: 0.6 }),
  'AS-03': fx({ three: 0.14, rim: -0.06, threePct: 0.01, reb: 0.04, off: 0.5 }),
  'AS-04': fx({ rim: 0.12, three: -0.08, ftRate: 0.15, fgPct: 0.012, off: 0.5 }),
  'AS-05': fx({ usage: -0.08, stl: 0.15, def: 1.2 }),
  'AS-06': fx({ three: -0.05, fgPct: 0.008, off: 0.5, clutch: 0.6 }),
  'AS-07': fx({ ast: 0.15, off: 0.6 }),
  'AS-08': fx({ ast: 0.16, reb: 0.06, off: 0.5 }),
  'AS-09': fx({ usage: -0.08, three: -0.1, blk: 0.3, reb: 0.12, def: 1.2 }),
  'AS-10': fx({ stl: 0.08, blk: 0.08, def: 1.1 }),
  'AS-11': fx({ usage: 0.08, fgPct: 0.006, off: 0.6, clutch: 0.5 }),
  'AS-12': fx({ usage: -0.04, three: 0.14, threePct: 0.018, off: 0.5 }),
  'AS-13': fx({ rim: 0.06, reb: 0.22, off: 0.3, def: 0.4 }),
  'AS-14': fx({ ast: 0.15, off: 0.4 }),
  'AS-15': fx({ usage: -0.04, three: 0.16, threePct: 0.02, off: 0.5 }),
  'AS-16': fx({ stl: 0.1, off: 0.3, def: 0.7 }),
  'AS-17': fx({ rim: 0.08, three: -0.1, fgPct: 0.012, ftRate: 0.1, off: 0.5 }),
  // ── RP ──
  'RP-01': fx({ usage: -0.08, three: 0.1, threePct: 0.01, def: 0.5 }),
  'RP-02': fx({ usage: -0.04, ast: 0.12, off: 0.2 }),
  'RP-03': fx({ usage: -0.1, three: -0.1, reb: 0.22 }),
  'RP-04': fx({ usage: -0.12, stl: 0.08, off: -0.2, def: 0.9 }),
  'RP-05': fx({ usage: -0.1, reb: 0.14, blk: 0.1, def: 0.4 }),
  'RP-06': fx({ usage: -0.08, three: 0.14, threePct: 0.012 }),
  'RP-07': fx({ usage: 0.08, off: 0.3, def: -0.2 }),
  'RP-08': fx({ rim: 0.08, fgPct: 0.008, off: 0.3 }),
  'RP-09': fx({ usage: -0.12, ast: 0.04, off: 0.3 }),
  'RP-10': fx({ usage: -0.06, rim: 0.16, three: -0.15, fgPct: 0.03 }),
  'RP-11': fx({ usage: -0.08, stl: 0.2, def: 0.6 }),
  'RP-12': fx({ three: 0.12, rim: -0.05, threePct: 0.008, reb: -0.04 }),
  'RP-13': fx({ usage: -0.1, reb: 0.06, stl: 0.06, off: 0.2, def: 0.3 }),
  'RP-14': fx({ usage: -0.1, ast: 0.05, off: 0.4, def: 0.3 }),
  'RP-15': fx({ rim: 0.08, three: -0.06, fgPct: -0.01, off: -0.2 }),
  // §71-A 볼호그: 슛 점유율 폭증 · 어시스트 급감 · 효율 하락 → 팀 오펜스 손해
  'RP-16': fx({ usage: 0.2, ast: -0.3, fgPct: -0.012, off: -0.6 }),
  'RP-17': fx({ rim: 0.04, ast: 0.08, off: 0.3 }),
  'RP-18': fx({ ftRate: 0.12, fgPct: 0.006, off: 0.3, clutch: 0.4 }),
};

/** Secondary 아키타입 효과 반영 비율 (§29: Secondary 는 Primary 효과의 50%) */
export const SECONDARY_EFFECT_WEIGHT = 0.5;

/**
 * 리그 평균 아키타입 off/def 기여 중심값.
 * 아키타입은 '스타일 분화'이지 리그 전체 인플레이션이 아니므로 평균값을 빼서 득점 환경(~114 PPG)을 유지.
 */
export const ARCHETYPE_EDGE_CENTER = { off: 0.33, def: 0.35 } as const;

const matchEffectCache = new WeakMap<object, ArchetypeMatchEffect>();

/** 선수 1명의 아키타입 경기 효과 (Primary 100% + Secondary 50%) */
export function computeArchetypeMatchEffect(player: ResolvableSubject): ArchetypeMatchEffect {
  const cached = matchEffectCache.get(player);
  if (cached) return cached;
  if (!player.subRatings && !player.archetypeState) {
    // 레거시 목(mock) 선수: 효과 없음 (기존 회귀 테스트 보존)
    matchEffectCache.set(player, ZERO_EFFECT);
    return ZERO_EFFECT;
  }
  const a = resolvePlayerArchetypes(player);
  const p = ARCHETYPE_MATCH_EFFECTS[a.primary.code] ?? ZERO_EFFECT;
  const s = a.secondary ? ARCHETYPE_MATCH_EFFECTS[a.secondary.code] ?? ZERO_EFFECT : ZERO_EFFECT;
  const out = { ...ZERO_EFFECT };
  for (const k of Object.keys(out) as (keyof ArchetypeMatchEffect)[]) {
    out[k] = p[k] + s[k] * SECONDARY_EFFECT_WEIGHT;
  }
  matchEffectCache.set(player, out);
  return out;
}
