import type { DraftProspect, PlayerHiddenProfile, PlayerSubRatings, PlayerTendencies } from '../../types/game';
import {
  ARCHETYPE_BY_CODE,
  ARCHETYPE_CATALOG,
  computeArchetypeCategories,
  type ArchetypeCategory,
  type ArchetypeDef,
  type ArchetypeTier,
} from '../match/archetypeEngine';
import { aggregateMasterRatings, computeOvrBreakdown, ensurePlayer2KProfile, evaluateBadges } from '../match/badgeEngine';

/**
 * 드래프트 신인 아키타입 생성기 (Phase 22 · 룰_선수시스템 §15 · §29 · §71-A · §96).
 *
 * - 템플릿(SS/AS/RP 코드)은 '예상 플레이 스타일'일 뿐 성공 보장이 아니다.
 *   진짜 잠재력(hiddenProfile.potential)은 템플릿과 독립적인 붐/버스트 롤로 결정되며
 *   스카우팅 화면에는 예상치(prospect.potential)만 노출된다.
 * - 클래스당 볼호그(RP-16) 3~5% · RP-01 쏠림 상한 8% · SS 템플릿 0~2명.
 */

export const DRAFT_BALL_HOG_RATE = 0.04;
export const DRAFT_RP01_MAX_RATE = 0.08;
export const DRAFT_SS_MAX_PER_CLASS = 2;

const CAT_KEYS: Record<ArchetypeCategory, (keyof PlayerSubRatings)[]> = {
  FIN: ['closeShot', 'drivingLayup', 'drivingDunk', 'standingDunk', 'postControl', 'drawFoul'],
  SHT: ['threePoint', 'midRange', 'freeThrow', 'offDribbleShot'],
  PLY: ['passAccuracy', 'passVision', 'ballHandle', 'speedWithBall'],
  DEF: ['perimeterDef', 'interiorDef', 'steal', 'block'],
  ATH: ['speed', 'agility', 'vertical', 'strength'],
  IQ: ['shotIQ', 'passIQ', 'helpDefIQ'],
};
const CATS: ArchetypeCategory[] = ['FIN', 'SHT', 'PLY', 'DEF', 'ATH', 'IQ'];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** 결정론적 PRNG (mulberry32) */
export function createDraftRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function posGroups(pos: string): string[] {
  const out = new Set<string>();
  for (const tok of (pos || 'SF').toUpperCase().split(/[/\s-]+/)) {
    if (tok === 'G') {
      out.add('PG');
      out.add('SG');
    } else if (tok === 'F') {
      out.add('SF');
      out.add('PF');
    } else if (['PG', 'SG', 'SF', 'PF', 'C'].includes(tok)) out.add(tok);
  }
  if (out.size === 0) out.add('SF');
  return [...out];
}

function positionOk(def: ArchetypeDef, pos: string): boolean {
  if (!def.positions) return true;
  const g = posGroups(pos);
  return def.positions.some((p) => g.includes(p));
}

/** 드래프트 템플릿 후보 (나이 조건 아키타입 RP-14 베테랑 제외, 볼호그는 별도 쿼터) */
function templateCandidates(tier: ArchetypeTier, pos: string, age: number): ArchetypeDef[] {
  return ARCHETYPE_CATALOG.filter(
    (a) =>
      a.tier === tier &&
      a.code !== 'RP-16' &&
      a.code !== 'RP-14' &&
      !(a.code === 'RP-15' && age > 23) &&
      positionOk(a, pos)
  );
}

/** 템플릿 가중치: RP-01 은 기본 가중 0.6 (쏠림 완화) */
function templateWeight(code: string): number {
  if (code === 'RP-01') return 0.6;
  if (code === 'RP-15') return 1.3; // 원석 운동능력 유망주는 드래프트에서 흔함
  return 1;
}

function pickWeighted<T>(items: T[], weight: (t: T) => number, rng: () => number): T {
  const total = items.reduce((s, t) => s + weight(t), 0);
  let r = rng() * total;
  for (const t of items) {
    r -= weight(t);
    if (r < 0) return t;
  }
  return items[items.length - 1];
}

/** 문서 코드가 박힌 기존 데이터(draft2027)의 템플릿 코드 추출 */
export function extractDocArchetypeCode(p: Pick<DraftProspect, 'archetype' | 'measurements'>): string | null {
  const m = `${p.archetype ?? ''} ${p.measurements ?? ''}`.match(/\b(SS|AS|RP)-\d{2}\b/);
  return m && ARCHETYPE_BY_CODE[m[0]] ? m[0] : null;
}

/** 클래스 단위 템플릿 배정 (SS 0~2 · AS ~10~14% · RP-16 4% · RP-01 ≤8%) */
export function assignDraftTemplates(
  prospects: Pick<DraftProspect, 'id' | 'rank' | 'pos' | 'age' | 'potential' | 'archetype' | 'measurements'>[],
  rng: () => number,
  respectDocCodes = false
): Map<string, string> {
  const n = prospects.length;
  const out = new Map<string, string>();
  const sorted = [...prospects].sort((a, b) => a.rank - b.rank);

  if (respectDocCodes) {
    for (const p of sorted) {
      const code = extractDocArchetypeCode(p);
      if (code && positionOk(ARCHETYPE_BY_CODE[code], p.pos)) out.set(p.id, code);
    }
  }

  // 1) SS 템플릿 (상위 8순위 · 스카우팅 잠재력 89+ 중 0~2명)
  let ssCount = [...out.values()].filter((c) => c.startsWith('SS')).length;
  for (const p of sorted.slice(0, 8)) {
    if (out.has(p.id) || ssCount >= DRAFT_SS_MAX_PER_CLASS) continue;
    if (p.potential >= 89 && rng() < 0.5) {
      const cands = templateCandidates('SS', p.pos, p.age);
      if (cands.length) {
        out.set(p.id, pickWeighted(cands, (a) => templateWeight(a.code), rng).code);
        ssCount += 1;
      }
    }
  }

  // 2) RP-16 볼호그 쿼터 (클래스의 4% · 최소 1명) — 가드/윙/포워드 중 무작위 (순위 무관)
  const hogTarget = Math.max(1, Math.round(n * DRAFT_BALL_HOG_RATE));
  let hogs = [...out.values()].filter((c) => c === 'RP-16').length;
  const hogPool = sorted.filter((p) => !out.has(p.id) && positionOk(ARCHETYPE_BY_CODE['RP-16'], p.pos) && p.rank > 3);
  while (hogs < hogTarget && hogPool.length > 0) {
    const idx = Math.floor(rng() * hogPool.length);
    const [p] = hogPool.splice(idx, 1);
    out.set(p.id, 'RP-16');
    hogs += 1;
  }

  // 3) AS 템플릿 (1라운드 상위권 중심 · 클래스 약 12%)
  const asTarget = Math.round(n * 0.12);
  let asCount = [...out.values()].filter((c) => c.startsWith('AS')).length;
  for (const p of sorted) {
    if (asCount >= asTarget) break;
    if (out.has(p.id)) continue;
    const prob = p.rank <= 14 ? 0.55 : p.rank <= 30 ? 0.28 : 0.05;
    if (p.potential >= 80 && rng() < prob) {
      const cands = templateCandidates('AS', p.pos, p.age);
      if (cands.length) {
        out.set(p.id, pickWeighted(cands, (a) => templateWeight(a.code), rng).code);
        asCount += 1;
      }
    }
  }

  // 4) 나머지 RP 템플릿 (RP-01 상한 8%)
  const rp01Max = Math.max(1, Math.floor(n * DRAFT_RP01_MAX_RATE));
  let rp01 = [...out.values()].filter((c) => c === 'RP-01').length;
  for (const p of sorted) {
    if (out.has(p.id)) continue;
    let cands = templateCandidates('RP', p.pos, p.age);
    if (rp01 >= rp01Max) cands = cands.filter((a) => a.code !== 'RP-01');
    if (cands.length === 0) cands = templateCandidates('RP', 'SF', p.age);
    const code = pickWeighted(cands, (a) => templateWeight(a.code), rng).code;
    if (code === 'RP-01') rp01 += 1;
    out.set(p.id, code);
  }
  return out;
}

/** 진짜 잠재력 (붐/버스트) — 템플릿 계층과 독립. SS/AS 는 기대치 과열로 버스트 확률이 오히려 약간 높다. */
export function rollTruePotential(params: {
  scoutedPotential: number;
  ovr: number;
  rank: number;
  tier: ArchetypeTier;
  rng: () => number;
}): { potential: number; outcome: 'boom' | 'bust' | 'normal' } {
  const { scoutedPotential, ovr, rank, tier, rng } = params;
  const bustProb = 0.16 + (tier === 'SS' ? 0.08 : tier === 'AS' ? 0.05 : 0);
  const boomProb = 0.1 + (tier === 'RP' ? 0.03 : 0) + (rank > 30 ? 0.03 : 0);
  const r = rng();
  let potential: number;
  let outcome: 'boom' | 'bust' | 'normal';
  if (r < bustProb) {
    outcome = 'bust';
    potential = scoutedPotential - (8 + Math.floor(rng() * 7)); // -8..-14 (과대평가 버스트)
    const bustFloor = Math.max(62, ovr - 8);
    const bustCeil = Math.max(bustFloor, ovr - 2);
    return { potential: clamp(Math.round(potential), bustFloor, Math.min(97, bustCeil)), outcome };
  } else if (r < bustProb + boomProb) {
    outcome = 'boom';
    potential = scoutedPotential + (5 + Math.floor(rng() * 8)); // +5..+12
  } else {
    outcome = 'normal';
    potential = scoutedPotential + Math.round((rng() - 0.5) * 6); // ±3
  }
  return { potential: clamp(Math.round(potential), ovr + 1, 97), outcome };
}

function buildTendencies(seed: DraftProspect, sub: PlayerSubRatings): { tend: PlayerTendencies; hidden: PlayerHiddenProfile } {
  const prof = ensurePlayer2KProfile({
    id: seed.id,
    name: seed.name,
    pos: seed.pos,
    age: seed.age,
    ovr: seed.ovr,
    ratings: seed.ratings,
    subRatings: sub,
  });
  return { tend: { ...prof.hiddenProfile.tendencies }, hidden: { ...prof.hiddenProfile } };
}

/**
 * 템플릿 형태로 30종 세부 능력치를 만들고, 표시 OVR 을 스카우팅 OVR 에 맞춘다.
 */
export function shapeProspectToTemplate(
  prospect: DraftProspect,
  templateCode: string,
  rng: () => number
): Pick<DraftProspect, 'subRatings' | 'badges' | 'ratings'> & { hidden: PlayerHiddenProfile } {
  const tpl = ARCHETYPE_BY_CODE[templateCode];
  const base = ensurePlayer2KProfile({
    id: prospect.id,
    name: prospect.name,
    pos: prospect.pos,
    age: prospect.age,
    ovr: prospect.ovr,
    ratings: prospect.ratings,
  }).subRatings;
  const sub: PlayerSubRatings = { ...base };
  const cats = computeArchetypeCategories(base);
  const baseMean = CATS.reduce((s, c) => s + cats[c], 0) / CATS.length;
  const mids = tpl.ranges.map(([lo, hi]) => (lo + hi) / 2);
  const midMean = mids.reduce((s, v) => s + v, 0) / mids.length;
  const levelShift = midMean - baseMean;

  CATS.forEach((c, i) => {
    const target = mids[i] - levelShift;
    const delta = (target - cats[c]) * 0.85;
    for (const k of CAT_KEYS[c]) {
      sub[k] = clamp(Math.round(sub[k] + delta + (rng() - 0.5) * 4), 25, 97);
    }
  });
  for (const [k, min] of tpl.keys) {
    const need = Math.round(min - levelShift * 0.5 + 1);
    if (sub[k] < need) sub[k] = clamp(need, 25, 97);
  }

  const isHog = templateCode === 'RP-16';
  let built = buildTendencies(prospect, sub);
  const applyTendencyRules = () => {
    if (isHog) {
      built.tend.passOut = Math.min(built.tend.passOut, 28);
      built.tend.touches = Math.max(built.tend.touches, 62);
    } else if (built.tend.passOut <= 35 && built.tend.touches >= 54) {
      built.tend.passOut = 38; // 의도치 않은 볼호그 판정 방지
    }
  };
  applyTendencyRules();

  // 표시 OVR 을 스카우팅 OVR 에 맞춤 (전체 균등 이동)
  for (let iter = 0; iter < 14; iter++) {
    const badges = evaluateBadges(sub, built.tend, built.hidden, prospect.pos);
    const ovr = computeOvrBreakdown(sub, badges, prospect.pos).totalOvr;
    const diff = prospect.ovr - ovr;
    if (Math.abs(diff) < 0.6) break;
    const step = Math.sign(diff) * Math.max(1, Math.round(Math.abs(diff) * 1.1));
    for (const k of Object.keys(sub) as (keyof PlayerSubRatings)[]) {
      sub[k] = clamp(sub[k] + step, 25, 97);
    }
  }

  // §71-A 볼호그 판정 보장: 득점(FIN/SHT) 70+ · SHT 66+ · 득점-플레이메이킹 격차 10+
  if (isHog) {
    for (let iter = 0; iter < 12; iter++) {
      const c = computeArchetypeCategories(sub);
      const scoring = Math.max(c.FIN, c.SHT);
      if (scoring >= 70 && c.SHT >= 66 && scoring - c.PLY >= 10) break;
      for (const k of CAT_KEYS.SHT) sub[k] = clamp(sub[k] + 2, 25, 97);
      for (const k of ['closeShot', 'drivingLayup'] as const) sub[k] = clamp(sub[k] + 1, 25, 97);
      for (const k of ['passAccuracy', 'passVision'] as const) sub[k] = clamp(sub[k] - 2, 25, 97);
    }
  }

  built = { tend: built.tend, hidden: built.hidden };
  // 능력치 변경 후 슛 성향 재계산 (볼 분배 성향은 유지)
  const reTend = buildTendencies(prospect, sub).tend;
  built.tend = { ...reTend, passOut: built.tend.passOut, touches: built.tend.touches };
  applyTendencyRules();
  const badges = evaluateBadges(sub, built.tend, built.hidden, prospect.pos);
  return {
    subRatings: sub,
    badges,
    ratings: aggregateMasterRatings(sub),
    hidden: { ...built.hidden, tendencies: built.tend },
  };
}

/** 단일 신인에 템플릿 · 세부 능력치 · 비공개 진짜 잠재력을 입힌다 */
export function applyDraftArchetype(prospect: DraftProspect, templateCode: string, rng: () => number): DraftProspect {
  const tpl = ARCHETYPE_BY_CODE[templateCode];
  const shaped = shapeProspectToTemplate(prospect, templateCode, rng);
  const roll = rollTruePotential({
    scoutedPotential: prospect.potential,
    ovr: prospect.ovr,
    rank: prospect.rank,
    tier: tpl.tier,
    rng,
  });
  const hidden: PlayerHiddenProfile = {
    ...shaped.hidden,
    potential: roll.potential,
    // 붐 유망주는 노력형 · 버스트는 성실도 낮은 편 (스카우팅으로는 보이지 않음)
    workEthic:
      roll.outcome === 'boom'
        ? Math.max(shaped.hidden.workEthic, 88)
        : roll.outcome === 'bust'
          ? Math.min(shaped.hidden.workEthic, 76)
          : shaped.hidden.workEthic,
  };
  const docLabel = /\b(SS|AS|RP)-\d{2}\b/.test(prospect.archetype);
  return {
    ...prospect,
    archetypeCode: templateCode,
    archetype: docLabel ? prospect.archetype : `${templateCode} (${tpl.nameEn})`,
    subRatings: shaped.subRatings,
    badges: shaped.badges,
    ratings: shaped.ratings,
    hiddenProfile: hidden,
  };
}

/**
 * 드래프트 클래스 전체에 아키타입을 적용 (이미 적용된 클래스는 그대로 반환 — 세이브 호환/멱등).
 * @param respectDocCodes 기존 데이터의 문서 코드(SS-08 등)를 템플릿으로 우선 사용
 */
export function hydrateDraftClassArchetypes(
  prospects: DraftProspect[],
  draftYear: number,
  options?: { respectDocCodes?: boolean; rng?: () => number }
): DraftProspect[] {
  if (prospects.length === 0 || prospects.every((p) => p.archetypeCode && p.hiddenProfile && p.subRatings)) {
    return prospects;
  }
  const rng = options?.rng ?? createDraftRng(draftYear * 7919 + prospects.length);
  const templates = assignDraftTemplates(prospects, rng, options?.respectDocCodes ?? true);
  const hydrated = prospects.map((p) => {
    if (p.archetypeCode && p.hiddenProfile && p.subRatings) return p;
    const code = templates.get(p.id) ?? 'RP-07';
    return applyDraftArchetype(p, code, rng);
  });
  return enforceClassStarScarcity(hydrated, rng);
}

/**
 * Phase 24 · 클래스당 스타 희소성 보정 (10시즌 아키타입 감사 결과 반영)
 *
 * 현실 NBA: 드래프트 1개 클래스에서 미래 OVR 90+ 슈퍼스타는 평균 약 1명(0~2명),
 * 올스타급(85+)은 5~7명 수준. 붐 굴림이 독립적으로 쌓이면 클래스당 4~6명이 90+ 잠재력을 가져
 * 10시즌 뒤 SS 비율이 2.3% → 8%까지 부풀었다. 초과분은 85~89 / 80~84 로 눌러 담는다.
 * 누가 살아남을지는 템플릿(SS/AS/RP)·순위와 무관한 가중 무작위 → RP 템플릿 슈퍼스타도 가능.
 */
export const CLASS_SUPERSTAR_CAP_WEIGHTS: [number, number][] = [
  [0, 0.3],
  [1, 0.45],
  [2, 0.25],
];
export const CLASS_ALLSTAR_POT_CAP = 7;

export function enforceClassStarScarcity(list: DraftProspect[], rng: () => number): DraftProspect[] {
  const pot = (p: DraftProspect) => p.hiddenProfile?.potential ?? 0;
  const out = list.map((p) => (p.hiddenProfile ? { ...p, hiddenProfile: { ...p.hiddenProfile } } : p));
  const pickKeepers = (cands: DraftProspect[], k: number): Set<string> => {
    const pool = [...cands];
    const keep = new Set<string>();
    while (keep.size < k && pool.length) {
      const chosen = pickWeighted(pool, (p) => Math.max(1, pot(p) - 84), rng);
      keep.add(chosen.id);
      pool.splice(pool.indexOf(chosen), 1);
    }
    return keep;
  };
  const setPot = (p: DraftProspect, lo: number) => {
    p.hiddenProfile!.potential = clamp(lo + Math.floor(rng() * 5), p.ovr + 1, 97);
  };

  // 1) 진짜 잠재력 90+ : 클래스당 0~2명
  const k90 = pickWeighted(CLASS_SUPERSTAR_CAP_WEIGHTS, ([, w]) => w, rng)[0];
  const elite = out.filter((p) => p.hiddenProfile && pot(p) >= 90);
  const keepElite = pickKeepers(elite, k90);
  for (const p of elite) if (!keepElite.has(p.id)) setPot(p, 85);

  // 2) 진짜 잠재력 85+ : 클래스당 최대 7명
  const allStar = out.filter((p) => p.hiddenProfile && pot(p) >= 85);
  if (allStar.length > CLASS_ALLSTAR_POT_CAP) {
    const keepAs = new Set([...allStar.filter((p) => pot(p) >= 90).map((p) => p.id)]);
    const rest = allStar.filter((p) => !keepAs.has(p.id));
    for (const id of pickKeepers(rest, CLASS_ALLSTAR_POT_CAP - keepAs.size)) keepAs.add(id);
    for (const p of allStar) if (!keepAs.has(p.id)) setPot(p, 80);
  }
  return out;
}
