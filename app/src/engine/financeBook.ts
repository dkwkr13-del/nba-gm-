import { closeAssignment } from './affiliateRecord';
import type { CBAConfig, ContractOptionType, Team, Player, TeamExceptionUsage } from '../types/game';
import { optionsFor } from './rookieOptions';

export type SalaryRow = {
  source?:'snapshot'|'estimated';
  vest?:string;
  // salary는 일반 캡 산입액이다. 달성 유력 인센티브와 배분된 이적 보너스를 다시 더하지 않는다.
  likely?: number;
  unlikely?: number;
  kickerPaid?: number;
  year: number;
  salary: number;
  guaranteed: number;
  // 기존 계약 중 구단과 선수에게 각각 행사권이 있는 경우다.
  option: ContractOptionType | 'MO';
  decided?: 'exercise' | 'decline';
};
export type ReleaseCharge = {
  id: string;
  playerId: string;
  name: string;
  start: number;
  amounts: number[];
  reason: string;
  stretched: boolean;
};
export type FiscalRecord = {
  affiliateBonus?:number;
  payrollGoal?: number;
  deadCap?: number;
  year: number;
  payroll: number;
  tax: number;
  repeater: boolean;
  distribution: number;
  floor: number;
  revenue: number;
  cost: number;
  net: number;
  grade: string;
  crowd: number;
  fanSupport: number;
};
export type BudgetPlan = {
  tickets: 'value' | 'regular' | 'premium';
  focus: 'balanced' | 'academy' | 'health' | 'economy';
};
export type FinanceBook = {
  year?: number;
  priorTax?: { year: number; tax: number }[];
  tpe?: import('./exchange').Tpe[];
  charges: ReleaseCharge[];
  history: FiscalRecord[];
  plan: BudgetPlan;
  usage?: TeamExceptionUsage;
  lastBae?: number;
  hardCapReasons?: string[];
  followingCap?: { year: number; level: '1st' | '2nd'; reasons: string[] };
  approvedPayroll?: number;
  extensions?: Record<string, import('./extension').ExtensionTalk>;
};
export const freshFinance = (): FinanceBook => ({
  charges: [],
  history: [],
  plan: { tickets: 'regular', focus: 'balanced' },
});
export const book = (t: Team) => t.finance ?? freshFinance();
export const capYear = (
  season: number,
  off?: { draftYear: number; summer?: { phase: string }; stage: string } | null
) =>
  off && (off.stage === 'free_agency' || ['games', 'priority', 'complete'].includes(off.summer?.phase ?? ''))
    ? off.draftYear
    : season;
export const leagueYear = (date: string) => Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 7 ? 1 : 0);
export function projectedCba(cba: CBAConfig, years = 1) {
  let next = { ...cba };
  for (let i = 0; i < years; i++)
    next = Object.fromEntries(
      Object.entries(next).map(([k, v]) => [k, Math.round(v * 1.07)])
    ) as unknown as CBAConfig;
  return next;
}
export const yearsOfService=(p: Pick<Player,'rookieMeta'|'draft'|'age'|'serviceRecord'>, y:number) =>
  p.serviceRecord?Math.max(0,p.serviceRecord.total+y-p.serviceRecord.year):
  Math.max(0,y-(p.rookieMeta?.entryYear??p.rookieMeta?.draftYear??Number(p.draft.match(/\d{4}/)?.[0]??y-Math.max(0,p.age-20))));
export function endYear(p: Player, now: number) {
  if (p.contractEndYear) return p.contractEndYear;
  if (p.isExpiring) return now + 1;
  const period = p.contract.match(/\b(\d{4})-(\d{2,4})\b/);
  if (period) {
    let y = Number(period[2]) + (period[2].length === 2 ? Math.floor(+period[1] / 100) * 100 : 0);
    if (y < +period[1]) y += 100;
    return y;
  }
  return now + (p.isExpiring ? 1 : Math.max(1, Number(p.contract.match(/(\d+)yr/i)?.[1] ?? 1)));
}
export function salarySchedule(
  start: number,
  years: number,
  amount: number,
  raise: number,
  option: ContractOptionType = 'none',
  lastGuarantee = 1
): SalaryRow[] {
  return Array.from({ length: years }, (_, i) => {
    const salary = Math.round(amount * (1 + i * raise)),
      last = i === years - 1;
    const opt = last ? option : 'none';
    return {
      year: start + i,
      salary,
      guaranteed: opt === 'TO' ? 0 : last && opt === 'none' ? Math.round(salary * lastGuarantee) : salary,
      option: opt,
    };
  });
}
// 구 저장은 최초 계약 문자열에서 만료 시점만 추출한다. 실제 제안으로 체결한 계약은 연도별 액수를 고정한다.
export function salaryLines(p: Player, now: number, date?: string): SalaryRow[] {
  const start = Math.max(now, p.rookieMeta?.entryYear ?? p.rookieMeta?.draftYear ?? now);
  const end = endYear(p, now);
  if (p.salarySchedule)
    return p.salarySchedule
      .filter((r) => r.year >= start && r.year < end && r.decided !== 'decline')
      .map((r) => {
        const protection = protectedSalary(r);
        if (!date || r.guaranteed >= protection || p.isTwoWay) return r;
        // 표준계약 제16조(a)(iii)(B). 개별 조기 전환일이 없어도 1월 10일 이후
        // 일반 방출 시 당해 시즌 급여가 보호된다. 다음 시즌의 보장액은 변하지 않는다.
        const vested = r.vest && r.vest !== 'undisclosed' && date >= r.vest;
        const protectedNow = date >= r.year + 1 + '-01-10' && date < r.year + 1 + '-07-01';
        return vested || protectedNow ? { ...r, guaranteed: protection, vest: undefined } : r;
      });
  const rookie = optionsFor(p, now + 1);
  const opt: ContractOptionType = /\bPO\b/.test(p.contract)
    ? 'PO'
    : /\bTO\b/.test(p.contract) && !/\bRS\b|2R-Exc/.test(p.contract)
      ? 'TO'
      : 'none';
  let amount = p.salary;
  const rows: SalaryRow[] = [];
  for (let y = start; y < end; y++) {
    const o = rookie.find((v) => v.year === y);
    if (y > start) amount = o?.salary ?? Math.round(amount * 1.05);
    const option = o ? 'TO' : y === end - 1 && y > now ? opt : 'none';
    rows.push({
      year: y,
      source:'estimated',
      salary: amount,
      guaranteed: option === 'TO' && o?.decision !== 'exercise' ? 0 : amount,
      option,
      decided: o?.decision,
    });
  }
  return rows;
}
export function upcomingOption(p: Player, year: number) {
  if (p.isTwoWay || optionsFor(p, year).some((o) => o.year === year)) return;
  return salaryLines(p, year - 1).find((r) => r.year === year && r.option !== 'none' && !r.decided);
}
export function deadIn(t: Team, y: number) {
  return book(t).charges.reduce((n, c) => n + (c.amounts[y - c.start] ?? 0), 0);
}
export function releaseQuote(p: Player, now: number, stretch = false, forgiven = 0, date?:string) {
  if (p.isTwoWay) return { amounts: [] as number[], total: 0 };
  const rows = salaryLines(p, now,date);
  const amounts = rows.map((r, i) => Math.max(0, r.guaranteed - (i === 0 ? forgiven : 0)));
  while (amounts.length && !amounts.at(-1)) amounts.pop();
  const total = amounts.reduce((n, v) => n + v, 0);
  if (!stretch || !total) return { amounts, total };
  const years = amounts.length * 2 + 1,
    base = Math.floor(total / years);
  return { amounts: Array.from({ length: years }, (_, i) => base + Number(i < total % years)), total };
}
// 이미 분리한 팀에만 사용한다. 소유권 승계 시 해당 방출 내역만 지울 수 있도록 계약별로 보존한다.
export function bookRelease(t: Team, p: Player, now: number, reason: string, stretch = false, forgiven = 0, date?:string) {
  if (p.gLeagueAssigned) closeAssignment(t,p,date??now+'-06-30','방출');
  const { amounts, total } = releaseQuote(p, now, stretch, forgiven,date);
  if (total) {
    const b = book(t);
    const row = {
      id: [p.id, now, b.charges.length].join('/'),
      playerId: p.id,
      name: p.name,
      start: now,
      amounts,
      reason,
      stretched: stretch,
    };
    t.finance = { ...b, charges: [...b.charges, row] };
    t.deadCap += amounts[0];
    t.deadCapNote = [t.deadCapNote === '없음' ? '' : t.deadCapNote, p.name + ' ' + reason]
      .filter(Boolean)
      .join(' · ');
  }
  return amounts[0] ?? 0;
}
export function payroll(t: Team) {
  return t.players.reduce((n, p) => n + (p.isTwoWay ? 0 : p.salary), t.deadCap);
}
export function protectedSalary(r: SalaryRow) {
  return Math.max(0, r.salary - (r.likely ?? 0));
}

// CBA 제7조 §2(e)(1)(i), §3(d). 조건부 보너스는 구단에 고정하지 않고 계약과 함께 이동한다.
export function apronExtras(players: readonly Player[], year: number) {
  let total = 0;
  for (const p of players) {
    if (p.isTwoWay || !p.salarySchedule || (p.contractEndYear && p.contractEndYear <= year)) continue;
    for (const r of p.salarySchedule) {
      if (r.year !== year) continue;
      if (r.decided !== 'decline') total += r.unlikely ?? 0;
      break;
    }
  }
  return total;
}
export function apronPay(t: Team, base = t.payroll) {
  return base + apronExtras(t.players, t.finance?.year ?? 2026);
}
export function cancelRelease(t: Team, playerId: string, now: number, oldAmount: number) {
  const b = book(t);
  const idx = b.charges.findLastIndex((c) => c.playerId === playerId && c.start === now);
  const amount = idx < 0 ? oldAmount : b.charges[idx].amounts[0];
  t.deadCap = Math.max(0, t.deadCap - amount);
  if (idx >= 0) t.finance = { ...b, charges: b.charges.filter((_, i) => i !== idx) };
  if (!t.deadCap) t.deadCapNote = '없음';
  t.payroll = payroll(t);
}
export function levy(pay: number, cba: CBAConfig, repeater = false) {
  const width = cba.taxMle;
  let rest = Math.max(0, pay - cba.luxuryTax);
  const bands: { rate: number; base: number; tax: number }[] = [];
  for (let i = 0; rest > 0 && width > 0; i++) {
    const rate = ([1, 1.25, 3.5][i] ?? 4.75 + 0.5 * (i - 3)) + (repeater ? 2 : 0);
    const base = Math.min(width, rest);
    bands.push({ rate, base, tax: Math.round(rate * base) });
    rest -= base;
  }
  return { bands, tax: bands.reduce((n, b) => n + b.tax, 0) };
}
export function isRepeater(t: Team, y: number) {
  return taxHistory(t, y).filter((r) => (r.tax ?? 0) > 0).length >= 3;
}
// 개막 전 자료는 결산·구단주 평가와 별개다. 겹치는 시즌은 실제 플레이 결과만 쓴다.
export function taxHistory(t: Team, y: number) {
  const account = book(t);
  return Array.from({ length: 4 }, (_, i) => {
    const year = y - 4 + i;
    const played = account.history.findLast((r) => r.year === year);
    const prior = account.priorTax?.find((r) => r.year === year);
    return { year, tax: played?.tax ?? prior?.tax, reference: !played && !!prior };
  });
}
export function apronAfterTrade(t: Team, out: number[], incoming: number, cba: CBAConfig) {
  const sum = out.reduce((a, b) => a + b, 0);
  if (t.payroll + incoming - sum <= cba.salaryCap) return null;
  if (incoming > sum) return '1st' as const;
  if (out.length > 1 && incoming > Math.max(...out)) return '2nd' as const;
  return null;
}
export function bindCap(t: Team, level: '1st' | '2nd' | null, reason: string) {
  if (!level) return;
  if (t.hardCap !== '1st') t.hardCap = level;
  const b = book(t);
  t.finance = { ...b, hardCapReasons: [...new Set([...(b.hardCapReasons ?? []), reason])] };
}
// 제7조 §6(f)(5). 2년 이하의 비납세 MLE를 납세 한도 이내로 썼을 때만 전환한다.
// 전환이 끝나면 추후 급여를 줄여도 비납세 예외를 되살리지 않는다.
export function convertMle(t: Team, cba: CBAConfig, amount = apronPay(t)) {
  const usage = t.finance?.usage;
  if (t.hardCap !== '2nd' || amount <= cba.firstApron || !usage?.nonTaxMleUsed ||
      usage.nonTaxMleUsed > cba.taxMle || usage.taxMleUsed) return;
  t.finance = {
    ...book(t),
    usage: { ...usage, taxMleUsed: usage.nonTaxMleUsed, nonTaxMleUsed: 0 },
    hardCapReasons: [...(t.finance?.hardCapReasons ?? []).filter(s => !s.includes('단기 비납세 MLE')), '1차 에이프런 초과로 납세 MLE 전환'],
  };
}
export function nextBook(t: Team, y: number): Partial<Team> {
  const b = book(t),
    charges = b.charges.filter((c) => c.start + c.amounts.length > y);
  const deadCap = deadIn(t, y);
  const carried = b.followingCap?.year === y ? b.followingCap : undefined;
  return {
    finance: {
      ...b,
      year: y,
      charges,
      extensions: {},
      followingCap: undefined,
      hardCapReasons: carried?.reasons.map((s) => '전 시즌 이월 · ' + s) ?? [],
      usage: undefined,
      approvedPayroll: undefined,
    },
    hardCap: carried?.level ?? null,
    deadCap,
    deadCapNote: deadCap
      ? charges
          .filter((c) => c.amounts[y - c.start])
          .map((c) => c.name + ' ' + c.reason)
          .join(' · ')
      : '없음',
  };
}
export function projectTeam(t: Team, y: number, cba: CBAConfig, period = 5, date?:string) {
  const roster = t.players.filter((p) => !p.isTwoWay).map((p) => ({ p, lines: salaryLines(p, y,date) }));
  const history = taxHistory(t, y).map((r) => (r.tax ?? 0) > 0);
  return Array.from({ length: period }, (_, i) => {
    const year = y + i,
      rules = projectedCba(cba, i);
    const rows = roster.flatMap(({ p, lines }) => {
      const line = lines.find((r) => r.year === year);
      return line ? [{ ...line, p }] : [];
    });
    const dead = i ? deadIn(t, year) : t.deadCap;
    const committed = rows.reduce((n, r) => n + r.guaranteed, dead);
    const gross = rows.reduce((n, r) => n + r.salary, dead);
    const repeat = history.slice(-4).filter(Boolean).length >= 3;
    const { tax } = levy(gross, rules, repeat);
    history.push(tax > 0);
    return {
      year,
      cba: rules,
      rows,
      dead,
      committed,
      gross,
      apron: gross + rows.reduce((n, r) => n + (r.unlikely ?? 0), 0),
      repeat,
      tax,
      floor: Math.max(0, rules.salaryFloor - gross),
    };
  });
}
