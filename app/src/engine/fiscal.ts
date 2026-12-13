import type { CBAConfig, OwnerArchetype, Team } from '../types/game';
import { book, levy, isRepeater, type BudgetPlan, type FiscalRecord } from './financeBook';

const large = 'NYK BKN LAL LAC GSW CHI BOS TOR PHI HOU DAL';
const small = 'MEM NOP OKC IND CLE MIN MIL SAS CHA UTA ORL';
const market = (id: string) =>
  large.split(' ').includes(id) ? 1.24 : small.split(' ').includes(id) ? 0.86 : 1;
const clamp = (v: number, l: number, h: number) => Math.min(h, Math.max(l, v));
export const planNames = {
  balanced: '균형 운영',
  health: '재활·의무 강화',
  academy: '발굴·육성 강화',
  economy: '경비 절감',
} as const;
export function budgetEffects(t: Team) {
  const f = book(t).plan.focus;
  return {
    development: f === 'academy' ? 2 : f === 'economy' ? -1 : 0,
    medical: f === 'health' ? 6 : f === 'economy' ? -3 : 0,
  };
}
export function ownerLine(owner: OwnerArchetype | undefined, cba: CBAConfig) {
  return owner === 'win_now'
    ? cba.secondApron
    : owner === 'tax_saver'
      ? cba.luxuryTax
      : owner === 'rebuilder'
        ? Math.round(cba.salaryCap * 1.12)
        : cba.firstApron;
}
export function operatingStatement(
  t: Team,
  year: number,
  cba: CBAConfig,
  plan: BudgetPlan = book(t).plan,
  rounds = 0
) {
  const prior = book(t)
    .history.filter((r) => r.year < year)
    .at(-1);
  const win = (t.wins + 4) / (t.wins + t.losses + 8),
    home = (t.homeWins + 4) / (t.homeWins + t.homeLosses + 8);
  const ratio = market(t.id),
    stars = t.players.filter((p) => p.ovr >= 89).length;
  const multiplier = plan.tickets === 'premium' ? 1.2 : plan.tickets === 'value' ? 0.86 : 1;
  const support = clamp(
    (prior?.fanSupport ?? 62) * 0.55 +
      28 +
      (win - 0.5) * 32 +
      Math.min(8, stars * 3) +
      (1 - multiplier) * 42 +
      rounds * 2,
    18,
    100
  );
  const crowd = clamp(
    0.5 +
      support * 0.004 +
      (home - 0.4) * 0.2 +
      (ratio - 0.9) * 0.25 -
      (multiplier - 1) * (0.89 - win * 0.45),
    0.43,
    1
  );
  const costRatio = cba.salaryCap / 164961000;
  const m = (v: number) => Math.round(v * 1e6 * costRatio);
  const income = {
    tickets: m(87 * ratio * multiplier * crowd),
    broadcast: m(109 + 17 * win),
    sponsor: m(32 * ratio + 18 * win + support * 0.2),
    merch: m((13 + Math.min(3, stars) * 5 + support * 0.09) * ratio),
    playoffs: m(rounds * 5.2 * ratio * crowd),
  };
  const staff =
    (t.coach.salary ?? m(6)) + (t.staffGuarantee ?? 0) + Object.values(t.staff ?? {}).reduce((n, s) => n + (s?.salary ?? 0), 0);
  const repeater = isRepeater(t, year),
    { tax, bands } = levy(t.payroll, cba, repeater);
  const floor = Math.max(0, cba.salaryFloor - t.payroll);
  const costs = {
    payroll: t.payroll,
    twoWay: t.players.filter((p) => p.isTwoWay).reduce((n, p) => n + p.salary, t.twoWayUsage?.spent??0),
    affiliate: (t.campBonuses??[]).filter(v=>v.year===year).reduce((n,v)=>n+v.bonus,0),
    tax,
    floor,
    staff,
    operations: m(19 + ratio * 7),
    development: m(plan.focus === 'academy' ? 15 : plan.focus === 'economy' ? 4 : 8),
    health: m(plan.focus === 'health' ? 12 : plan.focus === 'economy' ? 3 : 6),
  };
  const sum = (obj: Record<string, number>) => Object.values(obj).reduce((n, v) => n + v, 0);
  return {
    income,
    costs,
    bands,
    repeater,
    base: sum(income),
    cost: sum(costs),
    crowd: Math.round(crowd * 100),
    fanSupport: Math.round(support),
  };
}
export function forecast(
  t: Team,
  teams: Team[],
  year: number,
  cba: CBAConfig,
  plan?: BudgetPlan,
  rounds = 0
): FiscalRecord {
  const s = operatingStatement(t, year, cba, plan, rounds);
  const league = teams.map((other) => (other.id === t.id ? t : other));
  const taxes = league.map((team) => levy(team.payroll, cba, isRepeater(team, year)).tax);
  const distribution = s.costs.tax
    ? 0
    : Math.floor((taxes.reduce((n, v) => n + v, 0) * 0.5) / Math.max(1, taxes.filter((x) => !x).length));
  const revenue = s.base + distribution;
  const net = revenue - s.cost,
    margin = net / Math.max(1, revenue);
  return {
    year,
    payroll: t.payroll,
    tax: s.costs.tax,
    affiliateBonus:s.costs.affiliate,
    repeater: s.repeater,
    distribution,
    floor: s.costs.floor,
    revenue,
    cost: s.cost,
    net,
    grade: margin < -0.25 ? 'C' : margin < -0.1 ? 'B' : margin <= 0.05 ? 'A' : margin < 0.2 ? 'AA' : 'AAA',
    crowd: s.crowd,
    fanSupport: s.fanSupport,
  };
}
// 드래프트 당일 선수 이동보다 먼저 이번 시즌을 마감한다. 재방문으로 세금 이력을 중복시키지 않는다.
export function closeFinance(
  teams: Team[],
  year: number,
  cba: CBAConfig,
  rounds: Record<string, number> = {},
  targets: Record<string, number> = {}
) {
  for (const t of teams) {
    const b = book(t);
    if (b.history.some((r) => r.year === year)) continue;
    const record = forecast(t, teams, year, cba, b.plan, rounds[t.id] ?? 0);
    record.payrollGoal = b.approvedPayroll ?? targets[t.id];
    record.deadCap = t.deadCap;
    t.finance = { ...b, history: [...b.history, record] };
  }
}
export function fiscalTrust(t: Team, year: number) {
  const row = book(t).history.find((v) => v.year === year);
  if (!row) return 0;
  return (
    (row.grade === 'C' ? -6 : row.grade === 'B' ? -3 : row.grade === 'AAA' ? 2 : row.grade === 'AA' ? 1 : 0) -
    (row.floor > 0 ? 2 : 0) -
    ((row.deadCap ?? t.deadCap) > row.payroll * 0.2 ? 3 : 0) +
    (row.payrollGoal ? (row.payroll <= row.payrollGoal ? 1 : -4) : 0)
  );
}
