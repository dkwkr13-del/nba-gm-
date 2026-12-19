import type { FreeAgent, Player, PlayerSubRatings } from '../../types/game';
import { BADGE_TIER_META, ensurePlayer2KProfile } from '../match/badgeEngine';
import { resolvePlayerArchetypes } from '../match/archetypeEngine';
import { classifyAgingArchetype } from './progressionEngine';

/**
 * 2K 퀵 필터 엔진.
 * - 공개 정보(30종 세부 능력치, 보유 뱃지, 아키타입 라벨, OVR, 나이)만 사용합니다.
 * - 내구성·성향·잠재력·직업윤리 등 히든 수치는 절대 필터 기준으로 노출하지 않습니다.
 */

export type QuickFilterGroup = 'attribute' | 'badge' | 'archetype' | 'profile';

export interface QuickFilterPreset {
  id: string;
  label: string;
  hint: string;
  group: QuickFilterGroup;
  accent: string;
}

type FilterableSubject = Player | FreeAgent;

interface FilterContext {
  sub: PlayerSubRatings;
  badges: { id: string; tier: 'bronze' | 'silver' | 'gold' | 'hof' }[];
  ovr: number;
  age: number;
  archetype: ReturnType<typeof classifyAgingArchetype>;
  primaryCode: string;
  secondaryCode: string | null;
}

type Predicate = (ctx: FilterContext) => boolean;

const countBadges = (ctx: FilterContext, minRank: number): number =>
  ctx.badges.filter((b) => BADGE_TIER_META[b.tier].rank >= minRank).length;

const hasHof = (ctx: FilterContext): boolean => ctx.badges.some((b) => b.tier === 'hof');

export const QUICK_FILTER_PRESETS: QuickFilterPreset[] = [
  { id: 'three85', label: '3점 85+', hint: '3점슛 능력치 85 이상', group: 'attribute', accent: '#38bdf8' },
  { id: 'mid85', label: '미드레인지 85+', hint: '미드레인지 능력치 85 이상', group: 'attribute', accent: '#38bdf8' },
  { id: 'passVision88', label: '패스 시야 88+', hint: '패스 시야 88 이상', group: 'attribute', accent: '#a855f7' },
  { id: 'handle85', label: '볼핸들 85+', hint: '볼핸들 85 이상', group: 'attribute', accent: '#a855f7' },
  { id: 'dunk85', label: '덩크 85+', hint: '드라이빙/스탠딩 덩크 중 하나 85 이상', group: 'attribute', accent: '#f97316' },
  { id: 'interior88', label: '인사이드 수비 88+', hint: '인사이드 수비 88 이상', group: 'attribute', accent: '#22c55e' },
  { id: 'perimeter85', label: '외곽 수비 85+', hint: '외곽 수비 85 이상', group: 'attribute', accent: '#22c55e' },
  { id: 'athletic85', label: '운동능력 85+', hint: '속도·민첩·탄력 모두 평균 85 이상', group: 'attribute', accent: '#eab308' },
  { id: 'rebound88', label: '리바운드 88+', hint: '공격/수비 리바운드 중 하나 88 이상', group: 'attribute', accent: '#fb7185' },
  { id: 'hof', label: 'HoF 뱃지 보유', hint: '명예의 전당 등급 뱃지 1개 이상', group: 'badge', accent: '#fdb927' },
  { id: 'gold3', label: '골드+ 뱃지 3개', hint: '골드 이상 뱃지 3개 이상', group: 'badge', accent: '#fdb927' },
  { id: 'badge6', label: '뱃지 6개+', hint: '총 뱃지 6개 이상 보유', group: 'badge', accent: '#fdb927' },
  { id: 'arch_skill_shooter', label: '슈팅 장수형', hint: '슈팅 기반 장수형 아키타입', group: 'archetype', accent: '#38bdf8' },
  { id: 'arch_iq_playmaker', label: 'BQ·리딩 장수형', hint: 'BQ·리딩 장수형 아키타입', group: 'archetype', accent: '#a855f7' },
  { id: 'arch_rim_anchor', label: '림 앵커형', hint: '림 프로텍터 앵커형 아키타입', group: 'archetype', accent: '#22c55e' },
  { id: 'arch_athletic_slasher', label: '슬래셔형', hint: '운동능력 의존 슬래셔형 아키타입', group: 'archetype', accent: '#f97316' },
  { id: 'arch_tier_ss', label: 'SS 아키타입', hint: '슈퍼스타 계층 Primary 아키타입 (§29-A)', group: 'archetype', accent: '#fdb927' },
  { id: 'arch_3d', label: '3&D 계열', hint: 'Primary/Secondary 가 3&D·투웨이 윙 계열 (AS-01·AS-16·RP-01)', group: 'archetype', accent: '#22c55e' },
  { id: 'ovr80', label: 'OVR 80+', hint: '종합 80 이상', group: 'profile', accent: '#e8174b' },
  { id: 'young', label: '만 24세 이하', hint: '유망주 연령대', group: 'profile', accent: '#4ade80' },
];

const PREDICATES: Record<string, Predicate> = {
  three85: (c) => c.sub.threePoint >= 85,
  mid85: (c) => c.sub.midRange >= 85,
  passVision88: (c) => c.sub.passVision >= 88,
  handle85: (c) => c.sub.ballHandle >= 85,
  dunk85: (c) => Math.max(c.sub.drivingDunk, c.sub.standingDunk) >= 85,
  interior88: (c) => c.sub.interiorDef >= 88,
  perimeter85: (c) => c.sub.perimeterDef >= 85,
  athletic85: (c) => (c.sub.speed + c.sub.agility + c.sub.vertical) / 3 >= 85,
  rebound88: (c) => Math.max(c.sub.offRebound, c.sub.defRebound) >= 88,
  hof: hasHof,
  gold3: (c) => countBadges(c, 3) >= 3,
  badge6: (c) => c.badges.length >= 6,
  arch_skill_shooter: (c) => c.archetype === 'skill_shooter',
  arch_iq_playmaker: (c) => c.archetype === 'iq_playmaker',
  arch_rim_anchor: (c) => c.archetype === 'rim_anchor',
  arch_athletic_slasher: (c) => c.archetype === 'athletic_slasher',
  arch_tier_ss: (c) => c.primaryCode.startsWith('SS'),
  arch_3d: (c) => [c.primaryCode, c.secondaryCode].some((x) => x === 'AS-01' || x === 'AS-16' || x === 'RP-01'),
  ovr80: (c) => c.ovr >= 80,
  young: (c) => c.age <= 24,
};

const ctxCache = new WeakMap<object, FilterContext>();

function buildContext(subject: FilterableSubject): FilterContext {
  const cached = ctxCache.get(subject);
  if (cached) return cached;
  const profile = ensurePlayer2KProfile(subject);
  // FA 도 동일한 아키타입 분류 로직을 쓰도록 Player 형태로 래핑
  const pseudo = {
    ...subject,
    subRatings: profile.subRatings,
    badges: profile.badges,
    hiddenProfile: profile.hiddenProfile,
  } as unknown as Player;
  const ctx: FilterContext = {
    sub: profile.subRatings,
    badges: profile.badges,
    ovr: subject.ovr,
    age: subject.age,
    archetype: classifyAgingArchetype(pseudo),
    primaryCode: '',
    secondaryCode: null,
  };
  const assigned = resolvePlayerArchetypes(pseudo);
  ctx.primaryCode = assigned.primary.code;
  ctx.secondaryCode = assigned.secondary?.code ?? null;
  ctxCache.set(subject, ctx);
  return ctx;
}

export function matchesQuickFilter(subject: FilterableSubject, filterId: string): boolean {
  const predicate = PREDICATES[filterId];
  if (!predicate) return true;
  return predicate(buildContext(subject));
}

/** 선택된 모든 칩을 만족하는(AND) 선수만 반환. 선택이 없으면 원본 그대로 반환. */
export function applyQuickFilters<T extends FilterableSubject>(
  subjects: T[],
  activeIds: readonly string[]
): T[] {
  if (activeIds.length === 0) return subjects;
  return subjects.filter((s) => activeIds.every((id) => matchesQuickFilter(s, id)));
}

/** 각 프리셋이 현재 목록에서 몇 명에게 해당되는지 계산 (칩 뱃지 카운트 표시용). */
export function countQuickFilterMatches<T extends FilterableSubject>(
  subjects: T[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const preset of QUICK_FILTER_PRESETS) {
    counts[preset.id] = subjects.reduce((n, s) => n + (matchesQuickFilter(s, preset.id) ? 1 : 0), 0);
  }
  return counts;
}
