import opening from '../data/openingContracts.json';
import review from '../data/openingReview.json';
import type { Player, FreeAgent, CBAConfig, RookieOption } from '../types/game';
import type { SalaryRow } from './financeBook';

interface Term {
  tradeSigned?: {date:string; kind:'standard'|'two_way'|'draft'|'extension'|'rookie_extension'};
  years: number;
  openingCap?: number;
  restoreOption?: boolean;
  correctEnd?: number;
  signed?: number;
  acquired?: number;
  verifiedContract?: string;
  incentives?: Record<number, Pick<SalaryRow, 'likely' | 'unlikely' | 'kickerPaid'>>;
  rows?: [number, number, SalaryRow['option'], string | null][];
}
const terms = opening as unknown as Record<string, Term>;
export const openingSignature = (id:string) => terms[id]?.tradeSigned;
const draftLabels: Record<string, string> = review.drafts;

// 기준 연도 캠프 시작 전에 채운 경력만 저장한다. FA로 쉰 해에는 경력이 늘어나지 않는다.
export type ServiceRecord = { year: number; total: number; bird: number; team: number };

export function openingPlayer(original: Player): Player {
  const t = terms[original.id];
  const draft = draftLabels[original.id] ?? original.draft;
  const p: Player =
    t?.verifiedContract || t?.restoreOption || draft !== original.draft
      ? {
          ...original,
          draft,
          contract: t?.verifiedContract ?? (t?.restoreOption ? 'RS (2024-28) TO 27-28' : original.contract),
        }
      : original;
  if (!t) return p;
  const drafted = Number(p.draft.match(/\d{4}/)?.[0]);
  const firstYear = /\bRS\b/.test(p.contract) && drafted ? drafted : (t.signed ?? 2026);
  const clubYears = Math.min(t.years, Math.max(0, 2026 - (t.acquired ?? firstYear)));
  const birdYears = Math.min(t.years, Math.max(0, 2026 - firstYear));
  const serviceRecord = { year: 2026, total: t.years, team: clubYears, bird: birdYears };
  if (!t.rows) return { ...p, serviceRecord };
  const salarySchedule: SalaryRow[] = t.rows.map(([salary, guaranteed, option, vest], i) => ({
    year: 2026 + i,
    salary,
    guaranteed,
    option,
    source: 'snapshot',
    ...t.incentives?.[2026 + i],
    vest: vest ?? undefined,
  }));
  const scale = /\bRS\b|2R-Exc/.test(p.contract);
  const rookieOptions =
    scale && drafted
      ? salarySchedule.flatMap((r) => {
          const seasonNumber = r.year - drafted + 1;
          if (r.option !== 'TO' || (seasonNumber !== 3 && seasonNumber !== 4)) return [];
          const o: RookieOption = { year: r.year, salary: r.salary, seasonNumber };
          return [o];
        })
      : undefined;
  const end = 2026 + salarySchedule.length;
  const contract = !t.verifiedContract && t.correctEnd
    ? p.contract
        .replace(/\b(\d{4})-\d{2,4}\b/, (_, start) => start + '-' + String(t.correctEnd).slice(2))
        .replace(/4yr ext/, '5yr ext')
    : p.contract;
  return {
    ...p,
    contract,
    salary: t.openingCap ?? p.salary,
    ...(t.tradeSigned?.kind === 'rookie_extension' && { renewedRookie:2026, extendedIn:2026 }),
    serviceRecord,
    contractEndYear: end,
    isExpiring: end === 2027,
    salarySchedule,
    rookieOptions,
  };
}

export function earnedService(p: Player, year: number, total: number): ServiceRecord {
  const log = p.serviceRecord;
  if (log) {
    const delta = Math.max(0, year - log.year);
    return { year, total: log.total + delta, team: log.team + delta, bird: log.bird + delta };
  }
  const entry = p.rookieMeta?.entryYear ?? p.rookieMeta?.draftYear;
  const signed = Number(p.contract.match(/\b(\d{4})-\d{2}\b/)?.[1]);
  const years = Math.min(total, Math.max(0, year - (entry ?? (signed || year - 1))));
  return { year, total, team: years, bird: years };
}

export function signedService(f: FreeAgent, team: string, year: number): ServiceRecord {
  const same = f.prevTeamId === team;
  const old = f.serviceRecord;
  const entered = f.rookieMeta?.entryYear ?? f.rookieMeta?.draftYear ?? Number(f.draft.match(/\d{4}/)?.[0]);
  const total = old?.total ?? f.serviceYears ?? Math.max(0, entered ? year - entered : f.age - 20);
  return {
    year,
    total,
    team: same ? (old?.team ?? 0) : 0,
    bird: same && !f.renounced ? (old?.bird ?? 0) : 0,
  };
}

export function changeClub(p: Player, year: number) {
  if (p.serviceRecord) {
    const next = earnedService(p, year, p.serviceRecord.total);
    p.serviceRecord = { ...next, team: 0 };
  }
}

export function qualifiesForNtc(f: FreeAgent, team: string) {
  return (
    f.prevTeamId === team &&
    !f.renounced &&
    (f.serviceRecord?.total ?? f.serviceYears ?? 0) >= 8 &&
    (f.serviceRecord?.team ?? 0) >= 4
  );
}

export function qualifyingOffer(p: Player, scale: boolean, cba: CBAConfig) {
  const pick = Math.min(
    30,
    Math.max(1, p.rookieMeta?.draftPick ?? Number(p.draft.match(/#(\d+)/)?.[1] ?? 15))
  );
  const year = p.rookieMeta?.draftYear ?? Number(p.draft.match(/\d{4}/)?.[0] ?? 2023);
  const multiplier = scale
    ? (year >= 2023 ? 1.4 : 1.3) + (0.2 * (pick - 1)) / 29
    : year >= 2023
      ? 1.35
      : 1.25;
  return Math.max(Math.round(p.salary * multiplier), cba.vetMinCapHit + (scale ? 0 : 200000));
}
