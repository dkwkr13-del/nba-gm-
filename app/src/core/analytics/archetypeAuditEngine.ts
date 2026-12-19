/**
 * Phase 24 · 다시즌 아키타입 분포 감사 (Archetype Distribution Audit)
 *
 * 시즌이 거듭돼도 리그 아키타입 생태계가 현실 NBA 범위에 머무는지 점검한다.
 *  - SS(슈퍼스타) / AS(올스타) / RP(롤플레이어) 티어 비율
 *  - 볼호그(RP-16) 비율 · 단일 아키타입 쏠림(최빈 코드 점유율) · 다양성(고유 코드 수)
 *  - 히든 아키타입 보유율
 *  - 게임 내 드래프트 클래스의 붐/버스트 비율 (공개 정보 기반 회고 판정 재사용)
 *
 * 기준선(현실 NBA 2020년대):
 *  - OVR 90+ 슈퍼스타 ≈ 리그 현역 2~4% (10~18명), 올스타급 ≈ 8~16%
 *  - 볼호그형(패스 의지 낮은 고사용률 득점원) ≈ 3~5%
 *  - 로터리 픽 3년 차 버스트 ≈ 15~35% (생존 선수 기준은 더 낮음), 2라운드 스틸 ≈ 5~12%
 */
import type { FreeAgent, Player } from '../../types/game';
import { resolvePlayerArchetypes } from '../match/archetypeEngine';
import { buildDraftRetroReport } from '../schedule-draft/draftRetroEngine';
import { getLatentHiddenArchetypes } from '../match/hiddenArchetypeEngine';

type TeamLike = { id: string; abbr: string; players: Player[] };

export interface ArchetypeAuditRanges {
  ssRate: [number, number];
  asRate: [number, number];
  ballHogRate: [number, number];
  topCodeShare: [number, number];
  minDistinctCodes: number;
  hiddenHolderRate: [number, number];
  boomRate: [number, number];
  bustRate: [number, number];
}

/** 현실 NBA 기준 허용 범위 (실제 2026-27 로스터 3&D 집중도 18.5% · 시뮬레이션 분산 감안) */
export const ARCHETYPE_AUDIT_RANGES: ArchetypeAuditRanges = {
  ssRate: [0.01, 0.06],
  asRate: [0.05, 0.22],
  ballHogRate: [0.015, 0.07],
  topCodeShare: [0, 0.2],
  minDistinctCodes: 30,
  hiddenHolderRate: [0.12, 0.32],
  boomRate: [0.03, 0.25],
  bustRate: [0.025, 0.3],
};

export interface ArchetypeDistributionSnapshot {
  season: string;
  playerCount: number;
  tierCounts: { SS: number; AS: number; RP: number };
  ssRate: number;
  asRate: number;
  ballHogCount: number;
  ballHogRate: number;
  topCode: string;
  topCodeShare: number;
  distinctCodes: number;
  codeCounts: Record<string, number>;
  hiddenHolderRate: number;
  revealedHiddenCount: number;
  transitionsThisSeason: number;
  /** 게임 내 지명 + 3년 차 이상 클래스의 누적 회고 (실제 NBA 이전 지명자는 제외) */
  draftRetro: {
    classesEvaluated: number;
    evaluated: number;
    boomRate: number;
    bustRate: number;
    starTemplateBustRate: number | null; // SS/AS 템플릿 중 버스트·기대 이하 비율
    rpTemplateStarRate: number | null; // RP 템플릿 중 현재 SS/AS 아키타입 비율
  };
  warnings: string[];
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function computeArchetypeDistributionSnapshot(params: {
  season: string;
  teams: TeamLike[];
  freeAgents?: FreeAgent[];
  currentDate: string;
  /** 게임 내에서 처음 지명된 드래프트 연도 (이전 연도는 템플릿·지명 OVR 없음) */
  firstSimDraftYear?: number;
  ranges?: ArchetypeAuditRanges;
}): ArchetypeDistributionSnapshot {
  const ranges = params.ranges ?? ARCHETYPE_AUDIT_RANGES;
  const players = params.teams.flatMap((t) => t.players);
  const tierCounts = { SS: 0, AS: 0, RP: 0 };
  const codeCounts: Record<string, number> = {};
  let hdHolders = 0;
  let revealed = 0;
  let transitions = 0;
  const seasonTag = params.season;

  for (const p of players) {
    const a = resolvePlayerArchetypes(p);
    tierCounts[a.tier] += 1;
    codeCounts[a.primary.code] = (codeCounts[a.primary.code] ?? 0) + 1;
    const hd = p.hiddenArchetypes ?? getLatentHiddenArchetypes(p);
    if (hd.length) hdHolders += 1;
    revealed += hd.filter((h) => h.revealed).length;
    transitions += (p.archetypeState?.history ?? []).filter((h) => h.season === seasonTag).length;
  }

  const n = Math.max(1, players.length);
  const sortedCodes = Object.entries(codeCounts).sort((a, b) => b[1] - a[1]);
  const [topCode, topCount] = sortedCodes[0] ?? ['—', 0];
  const ballHogCount = codeCounts['RP-16'] ?? 0;

  // 드래프트 회고 (게임 내 지명 + 최소 3년 차 이상 클래스만 — 2년 차는 오프시즌 성장 1회뿐이라 붐/버스트 조기 편차가 큼)
  const seasonStart = Number(params.currentDate.slice(0, 4)) - (Number(params.currentDate.slice(5, 7)) >= 7 ? 0 : 1);
  const firstYear = params.firstSimDraftYear ?? 2027;
  let evaluated = 0;
  let booms = 0;
  let busts = 0;
  let starTpl = 0;
  let starTplFail = 0;
  let rpTpl = 0;
  let rpTplStar = 0;
  let classes = 0;
  for (let y = firstYear; y <= seasonStart - 3; y++) {
    const rep = buildDraftRetroReport({ teams: params.teams, freeAgents: params.freeAgents, draftYear: y, currentDate: params.currentDate });
    const rows = rep.rows.filter((r) => r.draftTemplate);
    if (!rows.length) continue;
    classes += 1;
    for (const r of rows) {
      evaluated += 1;
      if (r.verdict === 'boom') booms += 1;
      if (r.verdict === 'bust') busts += 1;
      if (/^(SS|AS)/.test(r.draftTemplate!)) {
        starTpl += 1;
        if (r.verdict === 'bust' || r.verdict === 'below') starTplFail += 1;
      } else {
        rpTpl += 1;
        if (/^(SS|AS)/.test(r.currentArchetype)) rpTplStar += 1;
      }
    }
  }

  const snap: ArchetypeDistributionSnapshot = {
    season: params.season,
    playerCount: players.length,
    tierCounts,
    ssRate: r3(tierCounts.SS / n),
    asRate: r3(tierCounts.AS / n),
    ballHogCount,
    ballHogRate: r3(ballHogCount / n),
    topCode,
    topCodeShare: r3(topCount / n),
    distinctCodes: sortedCodes.length,
    codeCounts,
    hiddenHolderRate: r3(hdHolders / n),
    revealedHiddenCount: revealed,
    transitionsThisSeason: transitions,
    draftRetro: {
      classesEvaluated: classes,
      evaluated,
      boomRate: evaluated ? r3(booms / evaluated) : 0,
      bustRate: evaluated ? r3(busts / evaluated) : 0,
      starTemplateBustRate: starTpl ? r3(starTplFail / starTpl) : null,
      rpTemplateStarRate: rpTpl ? r3(rpTplStar / rpTpl) : null,
    },
    warnings: [],
  };
  snap.warnings = auditArchetypeSnapshot(snap, ranges);
  return snap;
}

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

/** 허용 범위를 벗어난 항목을 한국어 경고로 반환 (빈 배열 = 건강) */
export function auditArchetypeSnapshot(s: ArchetypeDistributionSnapshot, ranges: ArchetypeAuditRanges = ARCHETYPE_AUDIT_RANGES): string[] {
  const w: string[] = [];
  const check = (label: string, v: number, [lo, hi]: [number, number]) => {
    if (v < lo) w.push(`${label} ${pct(v)} — 기준 하한 ${pct(lo)} 미만`);
    else if (v > hi) w.push(`${label} ${pct(v)} — 기준 상한 ${pct(hi)} 초과`);
  };
  check('SS(슈퍼스타) 비율', s.ssRate, ranges.ssRate);
  check('AS(올스타) 비율', s.asRate, ranges.asRate);
  check('볼호그(RP-16) 비율', s.ballHogRate, ranges.ballHogRate);
  check(`최빈 아키타입(${s.topCode}) 점유율`, s.topCodeShare, ranges.topCodeShare);
  check('히든 아키타입 보유율', s.hiddenHolderRate, ranges.hiddenHolderRate);
  if (s.distinctCodes < ranges.minDistinctCodes) w.push(`아키타입 다양성 ${s.distinctCodes}종 — 최소 ${ranges.minDistinctCodes}종 미만`);
  if (s.draftRetro.classesEvaluated >= 3 && s.draftRetro.evaluated >= 150) {
    check('드래프트 붐 비율', s.draftRetro.boomRate, ranges.boomRate);
    check('드래프트 버스트 비율', s.draftRetro.bustRate, ranges.bustRate);
  }
  return w;
}
