/**
 * Phase 23 · 드래프트 붐/버스트 회고 리포트
 *
 * 원칙: 오직 "공개 정보"(지명 순위 · 현재 OVR · 지명 당시 OVR · 예상 스타일 템플릿)만 사용한다.
 * 숨은 진짜 잠재력(hiddenProfile.potential · rookieMeta.trueCeiling)은 평가에 절대 쓰지 않는다.
 *
 * 지명 구간별 기대 OVR 곡선은 2026-27 실제 로스터(2020~2026 드래프티)의 구간·연차별 평균에서 보정했다.
 * (리그에 남은 선수만 집계되는 생존 편향을 감안해 약간 보수적으로 설정)
 */
import type { FreeAgent, Player } from '../../types/game';
import { resolvePlayerArchetypes } from '../match/archetypeEngine';

export type DraftRetroVerdict = 'boom' | 'above' | 'met' | 'below' | 'bust' | 'pending';

export const DRAFT_RETRO_VERDICT_META: Record<DraftRetroVerdict, { label: string; color: string; badge: string }> = {
  boom: { label: '붐 🚀', color: '#fdb927', badge: 'badge-amber' },
  above: { label: '기대 초과', color: '#4ade80', badge: 'badge-green' },
  met: { label: '기대 충족', color: '#38bdf8', badge: 'badge-sky' },
  below: { label: '기대 이하', color: '#94a3b8', badge: 'badge-muted' },
  bust: { label: '버스트 ⚠', color: '#e8174b', badge: 'badge-red' },
  pending: { label: '평가 보류 (루키)', color: '#64748b', badge: 'badge-muted' },
};

export type PickBand = '01-03' | '04-10' | '11-20' | '21-30' | '31-45' | '46-60';

/** [지명 직후 기대 OVR, 3년 차 이후 기대 OVR] */
export const PICK_BAND_CURVE: Record<PickBand, [number, number]> = {
  '01-03': [78, 83],
  '04-10': [75, 79],
  '11-20': [73, 76],
  '21-30': [69, 72],
  '31-45': [66, 70],
  '46-60': [64, 68],
};

export const PICK_BAND_LABEL: Record<PickBand, string> = {
  '01-03': '1~3순위',
  '04-10': '4~10순위',
  '11-20': '11~20순위',
  '21-30': '21~30순위',
  '31-45': '2R 31~45',
  '46-60': '2R 46~60',
};

export function getPickBand(pick: number): PickBand {
  if (pick <= 3) return '01-03';
  if (pick <= 10) return '04-10';
  if (pick <= 20) return '11-20';
  if (pick <= 30) return '21-30';
  if (pick <= 45) return '31-45';
  return '46-60';
}

/** 지명 순위·연차 기반 기대 OVR (3년 차에 고원 도달) */
export function expectedOvrForSlot(pick: number, yearsSinceDraft: number): number {
  const [base, peak] = PICK_BAND_CURVE[getPickBand(pick)];
  const t = Math.min(Math.max(yearsSinceDraft, 0), 3) / 3;
  return Math.round((base + (peak - base) * t) * 10) / 10;
}

export function parseDraftLabel(draft: string | undefined): { year: number; round: 1 | 2; pick: number } | null {
  if (!draft) return null;
  const m = /^(\d{4}) R([12]) #(\d{1,2})/.exec(draft);
  if (!m) return null;
  return { year: Number(m[1]), round: Number(m[2]) as 1 | 2, pick: Number(m[3]) };
}

/** 현재 날짜(YYYY-MM-DD) → 시즌 시작 연도 (7월 이후 = 새 시즌) */
export function seasonStartYearOf(currentDate: string): number {
  const [y, m] = currentDate.split('-').map(Number);
  return m >= 7 ? y : y - 1;
}

export function judgeDraftPick(params: {
  pick: number;
  yearsSinceDraft: number;
  currentOvr: number;
}): { verdict: DraftRetroVerdict; expected: number; diff: number } {
  const { pick, yearsSinceDraft, currentOvr } = params;
  const expected = expectedOvrForSlot(pick, yearsSinceDraft);
  const diff = Math.round((currentOvr - expected) * 10) / 10;
  if (yearsSinceDraft <= 0) return { verdict: 'pending', expected, diff };
  let verdict: DraftRetroVerdict;
  if (diff >= 6 || (pick > 30 && currentOvr >= 78)) verdict = 'boom';
  else if (diff >= 3) verdict = 'above';
  else if (yearsSinceDraft >= 2 && ((pick <= 20 && diff <= -5) || (pick <= 30 && diff <= -7))) verdict = 'bust';
  else if (diff <= -3) verdict = 'below';
  else verdict = 'met';
  return { verdict, expected, diff };
}

export interface DraftRetroRow {
  playerId: string;
  name: string;
  pos: string;
  age: number;
  teamId: string | null; // null = FA
  teamAbbr: string;
  draftYear: number;
  round: 1 | 2;
  pick: number;
  yearsSinceDraft: number;
  draftOvr: number | null;
  currentOvr: number;
  ovrGrowth: number | null;
  /** 지명 당시 예상 스타일(템플릿) — 실제 NBA 드래프티(게임 이전 지명)는 없음 */
  draftTemplate: string | null;
  currentArchetype: string;
  expected: number;
  diff: number;
  verdict: DraftRetroVerdict;
}

export interface DraftRetroGroupStat {
  key: string;
  label: string;
  count: number;
  avgDiff: number;
  avgGrowth: number | null;
  booms: number;
  busts: number;
}

export interface DraftRetroReport {
  draftYear: number;
  yearsSinceDraft: number;
  rows: DraftRetroRow[];
  totals: { count: number; booms: number; busts: number; above: number; met: number; below: number; pending: number };
  avgGrowth: number | null;
  byBand: DraftRetroGroupStat[];
  byTemplateTier: DraftRetroGroupStat[];
  insights: string[];
}

type TeamLike = { id: string; abbr: string; players: Player[] };

function groupStats(rows: DraftRetroRow[], keyOf: (r: DraftRetroRow) => string | null, labelOf: (k: string) => string, order: string[]): DraftRetroGroupStat[] {
  const map = new Map<string, DraftRetroRow[]>();
  for (const r of rows) {
    const k = keyOf(r);
    if (!k) continue;
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(r);
  }
  return order
    .filter((k) => map.has(k))
    .map((k) => {
      const list = map.get(k)!;
      const growthList = list.filter((r) => r.ovrGrowth !== null);
      return {
        key: k,
        label: labelOf(k),
        count: list.length,
        avgDiff: Math.round((list.reduce((a, r) => a + r.diff, 0) / list.length) * 10) / 10,
        avgGrowth: growthList.length ? Math.round((growthList.reduce((a, r) => a + (r.ovrGrowth ?? 0), 0) / growthList.length) * 10) / 10 : null,
        booms: list.filter((r) => r.verdict === 'boom').length,
        busts: list.filter((r) => r.verdict === 'bust').length,
      };
    });
}

/** 리그 전체(현역 로스터 + FA)에서 특정 드래프트 클래스의 회고 리포트를 만든다 */
export function buildDraftRetroReport(params: {
  teams: TeamLike[];
  freeAgents?: FreeAgent[];
  draftYear: number;
  currentDate: string;
}): DraftRetroReport {
  const { teams, draftYear, currentDate } = params;
  const yearsSinceDraft = seasonStartYearOf(currentDate) - draftYear;
  const rows: DraftRetroRow[] = [];
  const seen = new Set<string>();

  const push = (p: Player | FreeAgent, team: TeamLike | null) => {
    const parsed = parseDraftLabel(p.draft);
    if (!parsed || parsed.year !== draftYear) return;
    const key = `${p.name}|${parsed.pick}`;
    if (seen.has(key)) return;
    seen.add(key);
    const meta = p.rookieMeta;
    const draftOvr = meta && meta.draftYear === draftYear && typeof meta.draftOvr === 'number' ? meta.draftOvr : null;
    const { verdict, expected, diff } = judgeDraftPick({ pick: parsed.pick, yearsSinceDraft, currentOvr: p.ovr });
    rows.push({
      playerId: p.id,
      name: p.name,
      pos: p.pos,
      age: p.age,
      teamId: team?.id ?? null,
      teamAbbr: team?.abbr ?? 'FA',
      draftYear,
      round: parsed.round,
      pick: parsed.pick,
      yearsSinceDraft,
      draftOvr,
      currentOvr: p.ovr,
      ovrGrowth: draftOvr !== null ? p.ovr - draftOvr : null,
      draftTemplate: meta?.draftTemplate ?? null,
      currentArchetype: resolvePlayerArchetypes(p as Player).primary.code,
      expected,
      diff,
      verdict,
    });
  };

  for (const t of teams) for (const p of t.players) push(p, t);
  for (const fa of params.freeAgents ?? []) push(fa, null);
  rows.sort((a, b) => a.pick - b.pick);

  const count = (v: DraftRetroVerdict) => rows.filter((r) => r.verdict === v).length;
  const growthRows = rows.filter((r) => r.ovrGrowth !== null);
  const avgGrowth = growthRows.length
    ? Math.round((growthRows.reduce((a, r) => a + (r.ovrGrowth ?? 0), 0) / growthRows.length) * 10) / 10
    : null;

  const byBand = groupStats(rows, (r) => getPickBand(r.pick), (k) => PICK_BAND_LABEL[k as PickBand], Object.keys(PICK_BAND_CURVE));
  const byTemplateTier = groupStats(
    rows,
    (r) => (r.draftTemplate ? r.draftTemplate.slice(0, 2) : null),
    (k) => (k === 'SS' ? 'SS 템플릿' : k === 'AS' ? 'AS 템플릿' : 'RP 템플릿'),
    ['SS', 'AS', 'RP']
  );

  const insights: string[] = [];
  if (yearsSinceDraft <= 0) {
    insights.push('아직 데뷔 시즌입니다 — 회고 평가는 2년 차부터 의미가 생기고, 3년 차에 윤곽이 확정됩니다.');
  } else {
    const bestSteal = rows.filter((r) => r.round === 2 || r.pick > 14).sort((a, b) => b.diff - a.diff)[0];
    if (bestSteal && bestSteal.diff >= 3) insights.push(`최대 스틸: #${bestSteal.pick} ${bestSteal.name} (기대 대비 +${bestSteal.diff.toFixed(1)})`);
    const worst = rows.filter((r) => r.pick <= 14).sort((a, b) => a.diff - b.diff)[0];
    if (worst && worst.diff <= -3) insights.push(`로터리 최대 아쉬움: #${worst.pick} ${worst.name} (기대 대비 ${worst.diff.toFixed(1)})`);
    const flippedStars = rows.filter((r) => r.draftTemplate?.startsWith('RP') && r.currentArchetype.match(/^(SS|AS)/));
    if (flippedStars.length) insights.push(`RP 템플릿 → 스타 아키타입 전환 ${flippedStars.length}명 (템플릿은 성공을 보장하지 않습니다)`);
    const fallen = rows.filter((r) => r.draftTemplate?.match(/^(SS|AS)/) && r.currentArchetype.startsWith('RP') && r.yearsSinceDraft >= 2);
    if (fallen.length) insights.push(`SS/AS 템플릿이었지만 롤플레이어에 머문 선수 ${fallen.length}명`);
  }
  if (rows.length) {
    const boomRate = Math.round((count('boom') / rows.length) * 1000) / 10;
    const bustRate = Math.round((count('bust') / rows.length) * 1000) / 10;
    insights.push(`현역 생존 ${rows.length}명 기준 붐 비율 ${boomRate}% · 버스트 비율 ${bustRate}%`);
  } else {
    insights.push('리그에 남아 있는 이 드래프트 클래스 선수가 없습니다.');
  }

  return {
    draftYear,
    yearsSinceDraft,
    rows,
    totals: {
      count: rows.length,
      booms: count('boom'),
      busts: count('bust'),
      above: count('above'),
      met: count('met'),
      below: count('below'),
      pending: count('pending'),
    },
    avgGrowth,
    byBand,
    byTemplateTier,
    insights,
  };
}

/** 리포트 선택 가능한 드래프트 연도 (최근 7개 클래스, 현재 시즌 포함) */
export function availableDraftRetroYears(currentDate: string, span = 7): number[] {
  const start = seasonStartYearOf(currentDate);
  return Array.from({ length: span }, (_, i) => start - i);
}
