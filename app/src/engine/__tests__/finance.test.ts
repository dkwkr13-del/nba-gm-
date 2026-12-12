import { describe, it, expect } from 'vitest';
import data from '../../data/leagueData.json';
import type {
  Team,
  LeagueDataFile,
  FaContractOffer,
  FreeAgencyState,
  SeasonHistoryRecord,
} from '../../types/game';
import {
  book,
  bookRelease,
  cancelRelease,
  deadIn,
  levy,
  projectTeam,
  projectedCba,
  isRepeater,
  salarySchedule,
  releaseQuote,
  payroll,
} from '../financeBook';
import { closeFinance, forecast, budgetEffects } from '../fiscal';
import {
  extensionRules,
  negotiateExtension,
  optionBoard,
  qualifyingAwards,
  resolveOptions,
  resolveEscalators,
  type ExtensionOffer,
} from '../extension';
import { maxBand, salaryMatch, issueTpe, recordExchange } from '../exchange';
import { rolloverToNextSeason } from '../offseasonEngine';
import {
  computeTeamCapSheet,
  validateFaContractOffer,
  createEmptyExceptionUsage,
  finalizeFaSigningOnState,
  advanceFreeAgencyDay,
} from '../freeAgencyEngine';
const d = data as unknown as LeagueDataFile,
  c = d.cba;
const club = (idx = 1) =>
  ({ ...structuredClone(d.teams[idx]), wins: 42, losses: 40, homeWins: 24, homeLosses: 17 }) as Team;
const ctx = { year: 2026, cba: c, date: '2026-10-01', history: [] };
describe('계약·손익·사치세 장부', () => {
  it('보장액은 달러 단위로 일치하며 2년 잔액은 5년 스트레치, 투웨이는 데드캡이 없다', () => {
    const t = club(),
      p = {
        ...t.players[0],
        isExpiring: false,
        salary: 20_000_003,
        contractEndYear: 2028,
        salarySchedule: salarySchedule(2026, 2, 20_000_003, 0),
      };
    const before = t.deadCap;
    const { total, amounts } = releaseQuote(p, 2026, true);
    expect(amounts).toHaveLength(5);
    expect(amounts.reduce((s, v) => s + v, 0)).toBe(40_000_006);
    expect(total).toBe(amounts.reduce((n, v) => n + v, 0));
    expect(releaseQuote({ ...p, isTwoWay: true }, 2026).total).toBe(0);
    expect(releaseQuote({ ...p, salarySchedule: salarySchedule(2026, 2, 100, 0, 'TO') }, 2026).total).toBe(
      100
    );
    expect(
      releaseQuote({ ...p, salarySchedule: salarySchedule(2026, 2, 100, 0, 'none', 0.75) }, 2026).total
    ).toBe(175);
    bookRelease(t, p, 2026, '웨이브', true);
    expect(t.deadCap).toBe(before + amounts[0]);
    expect(computeTeamCapSheet(t, [], c).committedPayroll).toBe(payroll(t));
    const rolled = rolloverToNextSeason([t], [], c, 2027).teams[0];
    expect(rolled.deadCap).toBe(amounts[1]);
    expect(rolled.payroll).toBe(payroll(rolled));
    expect(deadIn(t, 2031)).toBe(0);
    cancelRelease(t, p.id, 2026, p.salary);
    expect(t.deadCap).toBe(before);
    expect(deadIn(t, 2027)).toBe(0);
  });
  it('누진 구간, 직전 4시즌 중 3회 납세와 50% 분배, 중복 없는 결산을 적용한다', () => {
    const large = c.luxuryTax + c.taxMle * 5;
    expect(levy(large, c).bands.map((x) => x.rate)).toEqual([1, 1.25, 3.5, 4.75, 5.25]);
    expect(levy(large, c, true).tax - levy(large, c).tax).toBe(10 * c.taxMle);
    const tax = club(),
      a = club(0),
      b = club(2);
    a.payroll = b.payroll = c.salaryFloor;
    const teams = [tax, a, b];
    for (let y = 2026; y <= 2029; y++) {
      tax.payroll = y === 2028 ? c.luxuryTax : large;
      closeFinance(teams, y, c);
      closeFinance(teams, y, c);
    }
    expect(book(a).history).toHaveLength(4);
    expect(isRepeater(tax, 2030)).toBe(true);
    expect(isRepeater(tax, 2031)).toBe(false);
    expect(book(a).history[0].distribution).toBe(Math.floor(levy(large, c).tax / 4));
    expect(book(tax).history[0].distribution).toBe(0);
    expect(book(a).history[0].net).toBe(book(a).history[0].revenue - book(a).history[0].cost);
    const normal = forecast(a, teams, 2030, c);
    a.finance = { ...book(a), plan: { focus: 'academy', tickets: 'value' } };
    const development = forecast(a, teams, 2030, c);
    expect(development.cost).toBeGreaterThan(normal.cost);
    expect(development.crowd).toBeGreaterThanOrEqual(normal.crowd);
    expect(budgetEffects(a).development).toBeGreaterThan(0);
  });
  it('수정안 합의는 재추첨할 수 없고 조건·날짜를 서명 시 다시 본다. 8% 인상은 첫해 기준', () => {
    const t = club(),
      p = t.players[0];
    const low: ExtensionOffer = { salary: 3000000, years: 3, raise: 0.05, option: 'none', guarantee: 1 };
    const before = t.payroll;
    negotiateExtension(t, p, low, ctx);
    const counter = book(t).extensions![p.id].counter!;
    expect(counter.salary).toBeGreaterThan(low.salary);
    expect(() => negotiateExtension(t, p, low, ctx)).toThrow();
    negotiateExtension(t, p, counter, ctx);
    expect(() => negotiateExtension(t, p, { ...counter, option: 'none' }, ctx, true)).toThrow();
    expect(() => negotiateExtension(t, p, counter, { ...ctx, date: '2026-10-05' }, true)).toThrow();
    negotiateExtension(t, p, counter, ctx, true);
    expect(t.payroll).toBe(before);
    expect(p.salarySchedule?.[3].salary).toBe(Math.round(counter.salary * 1.16));
    expect(p.salarySchedule?.at(-1)?.option).toBe('PO');
    expect(projectTeam(t, 2026, c)[1].rows.find((v) => v.p.id === p.id)?.salary).toBe(counter.salary);
    const rolled = rolloverToNextSeason([t], [], c, 2027);
    expect(rolled.teams[0].players.find((v) => v.id === p.id)?.salary).toBe(counter.salary);
    expect(rolled.cba).toEqual(projectedCba(c));
  });
  it('65경기·직전 시즌·3년 중 두 차례 조건, 지정 신인 맥스 연동과 10월 마감', () => {
    const t = club(),
      p = t.players.find((v) => v.name === 'Noah Clowney')!;
    const award = (year: number, gp = 65) =>
      ({
        season: year + '-' + (year + 1),
        awards: {
          allNbaFirst: [{ playerId: p.id, gp }],
          allNbaSecond: [],
          allNbaThird: [],
          mvp: null,
          dpoy: null,
        },
      }) as unknown as SeasonHistoryRecord;
    expect(qualifyingAwards(p.id, 2026, [award(2025, 64)])).toBe(false);
    expect(qualifyingAwards(p.id, 2026, [award(2024)])).toBe(false);
    expect(qualifyingAwards(p.id, 2026, [award(2024), award(2023)])).toBe(true);
    expect(extensionRules(p, { ...ctx, date: '2026-10-16' }).reason).not.toBe('');
    const r = extensionRules(p, ctx);
    const o: ExtensionOffer = {
      salary: r.maximum,
      years: 5,
      raise: 0.08,
      guarantee: 1,
      option: 'none',
      escalator: true,
    };
    negotiateExtension(t, p, o, ctx);
    negotiateExtension(t, p, o, ctx, true);
    resolveEscalators([t], 2027, c, [award(2026)]);
    resolveEscalators([t], 2027, c, [award(2026)]);
    expect(p.salarySchedule![1].salary).toBeCloseTo(projectedCba(c).salaryCap * 0.3, -1);
  });
  it('구단이 선택한 베테랑 TO는 위임 시에도 유지하고 PO는 선수가 따로 결정한다', () => {
    const t = club();
    const list = optionBoard(t, 2027, c);
    const tos = list.filter((v) => v.option.option === 'TO');
    const po = list.find((v) => v.option.option === 'PO')!;
    expect(tos.length).toBeGreaterThan(0);
    expect(po).toBeDefined();
    const p = tos[0].player;
    resolveOptions(
      [t],
      2027,
      c,
      t.id,
      { [p.id]: 'decline', [po.player.id]: po.stay ? 'decline' : 'exercise' },
      true
    );
    const next = rolloverToNextSeason([t], [], c, 2027);
    expect(next.freeAgents.find((f) => f.careerId === p.id)?.isRfa).toBe(false);
    expect(next.teams[0].players.some((v) => v.id === po.player.id)).toBe(po.stay);
  });
  it('하드캡 한도 안의 계약도 남은 정규 14명 충원액을 소진하면 거절한다', () => {
    const t = club();
    t.players = t.players.filter((p) => !p.isTwoWay).slice(0, 11);
    const min = c.vetMinCapHit;
    t.hardCap = '1st';
    t.deadCap = c.firstApron - t.players.reduce((s, p) => s + p.salary, 0) - 3 * min + 1;
    t.payroll = payroll(t);
    const check = () =>
      validateFaContractOffer({
        team: t,
        fa: d.freeAgents[0],
        years: 1,
        firstYearSalary: min,
        option: 'none',
        hasNtc: false,
        exceptionUsed: 'vet_min',
        freeAgents: [],
        cba: c,
        usage: createEmptyExceptionUsage(),
      });
    expect(check().reasons.join()).toContain('14명');
    t.deadCap--;
    t.payroll--;
    expect(check().valid).toBe(true);
  });
  it('정원이 찬 구단의 구두계약 두 건은 소속 선수 강제 방출 없이 한 건만 발효한다', () => {
    const t = club();
    t.players = t.players.filter((p) => !p.isTwoWay).slice(0, 14);
    while (t.players.length < 14) t.players.push({ ...t.players[0], id: 'fill-' + t.players.length });
    t.hardCap = null;
    const fas = d.freeAgents.slice(0, 2);
    const offers = fas.map(
      (f, i): FaContractOffer => ({
        id: 'test' + i,
        teamId: t.id,
        teamAbbr: t.id,
        faId: f.id,
        years: 1,
        firstYearSalary: c.vetMinCapHit,
        annualRaisePct: 0.05,
        totalValue: c.vetMinCapHit,
        option: 'none',
        hasNtc: false,
        exceptionUsed: 'vet_min',
        submittedDate: '2026-07-01',
        status: 'verbal_agreed',
        interestScore: 90,
      })
    );
    const freeAgency: FreeAgencyState = {
      offseasonYear: 2026,
      currentDate: '2026-07-05',
      moratoriumEndDate: '2026-07-06',
      closingDate: '2026-07-30',
      isMoratorium: true,
      offers,
      teamExceptions: { [t.id]: createEmptyExceptionUsage() },
      completedSignings: [],
    };
    const day = advanceFreeAgencyDay({ teams: [t], freeAgents: fas, freeAgency, cba: c, userTeamId: t.id });
    expect(day.teams[0].players).toHaveLength(15);
    expect(day.teams[0].players.slice(0, 14)).toEqual(t.players);
    expect(day.freeAgency.completedSignings).toHaveLength(1);
    expect(day.freeAgents[0].id).toBe(fas[1].id);
    expect(day.logs.some((l) => l.message.includes('계약 보류'))).toBe(true);
    expect(t.players.length).toBe(14);
    expect(day.teams[0].payroll).toBe(payroll(day.teams[0]));
    const failure = finalizeFaSigningOnState({
      ...day,
      cba: c,
      offer: offers[1],
      date: day.freeAgency.currentDate,
    });
    expect(failure.rejected).toMatch(/로스터/);
    expect(failure.teams).toEqual(day.teams);
  });
  it('TPE는 1년 내 한 사람만 전액 사용, 전년도 사용은 1차 하드캡, 미니멈은 실제 급여에만 합산', () => {
    const t = club();
    t.payroll = c.luxuryTax;
    t.hardCap = null;
    const p = { ...t.players[0], salary: 6000000 };
    expect(maxBand(20_000_000, c)).toBe(29_096_000);
    issueTpe(t, '2026-10-04', 6300000, '검증');
    expect(salaryMatch(t, [], [p], c, '2027-10-05').tpe).toBeUndefined();
    expect(salaryMatch(t, [], [p, p], c, '2026-12-01').tpe).toBeUndefined();
    const next = structuredClone(t);
    recordExchange(t, next, [], [p], c, '2027-08-05');
    expect(next.hardCap).toBe('1st');
    expect(book(next).tpe![0].used).toBe(p.name);
    expect(salaryMatch(next, [], [p], c, '2027-08-06').tpe).toBeUndefined();
    t.payroll = c.secondApron + 1;
    const min = salaryMatch(t, [], [{ ...p, contract: '1yr min', salary: c.vetMinCapHit }], c, '2026-12-01');
    expect(min.maxIn).toBe(c.vetMinCapHit);
    expect(min.err).toBeUndefined();
    expect(min.cap).toBeNull();
  });
});
