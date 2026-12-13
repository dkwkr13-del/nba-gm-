import { describe, it, expect } from 'vitest';
import data from '../../data/leagueData.json';
import { cloneInitialTeams } from '../openingReview';
import { compareContract } from '../referenceDesk';
import { openingContracts } from '../sourceAudit';
import { standardTerms } from '../twoWaySeason';
import {
  canClaimWaiverPlayer,
  canSignBuyoutPlayer,
  createInitialDeadlineMarketState,
  createWaiverEntry,
  signBuyoutMarketPlayer,
} from '../deadlineMarketEngine';
import { salaryMatch } from '../exchange';
import type { FreeAgent } from '../../types/game';
import {
  computeTeamCapSheet,
  createEmptyExceptionUsage,
  validateFaContractOffer,
  createInitialFreeAgencyState,
  finalizeFaSigningOnState,
} from '../freeAgencyEngine';
import {
  apronPay,
  apronExtras,
  nextBook,
  payroll,
  projectTeam,
  projectedCba,
  salaryLines,
  releaseQuote,
} from '../financeBook';
const rules = data.cba;
const squad = (id: string) => cloneInitialTeams().find((t) => t.id === id)!;
const find = (id: string) => squad(id.slice(0, 3).toUpperCase()).players.find((p) => p.id === id)!;
const review = (id: string) => compareContract(openingContracts.find((r) => r.p.id === id)!);

describe('성과 보너스 장부와 12월 5일 시점 계약', () => {
  it('고든의 보장된 기본급과 별도 인센티브는 더해서 한 번만 에이프런에 넣는다', () => {
    const id = 'den-aaron-gordon',
      p = find(id);
    expect(p.salary).toBe(31_978_037);
    expect(p.salarySchedule?.map((r) => [r.salary, r.guaranteed, r.unlikely, r.option])).toEqual([
      [31978037, 31978037, 1680000, 'none'],
      [34536280, 34536280, 1814400, 'none'],
      [37094523, 37094523, 1948800, 'PO'],
    ]);
    expect(releaseQuote(p, 2026).total).toBe(103_608_840);
    expect(review(id).deal).toMatchObject({ extra: 5443200, kicker: 3, total: 103608840 });
    expect(review(id).unresolved).toBe(false);
  });
  it('부커의 연장은 첫해 2028년 기준 최대 급여와 이듬해 8% 인상, PO를 구분한다', () => {
    const id = 'phx-devin-booker',
      p = find(id);
    const cap = projectedCba(rules, 2).salaryCap;
    const first = Math.round(Math.max(cap * 0.35, 61015192 * 1.05));
    expect(first).toBe(66102347);
    expect(p.salarySchedule?.map((r) => r.salary)).toEqual([57078728, 61015192, first, 71390535]);
    expect(p.salarySchedule?.at(-1)?.option).toBe('PO');
    expect(review(id).deal).toMatchObject({
      kind: 'projection',
      rate: 35,
      start: 2028,
      years: 2,
      total: 145345200,
    });
    expect(review(id).unresolved).toBe(false);
  });
  it('이미 적용된 이적 보너스와 캡 산입 인센티브를 포함하되 다시 더하지 않는다', () => {
    for (const [id, amount, likely, extra, paid] of [
      ['phx-dillon-brooks', 20992727, 1000000, 0, 0],
      ['atl-luguentz-dort', 17722222, 0, 1000000, 0],
      ['atl-aaron-wiggins', 9028038, 196262, 196262, 0],
      ['mil-kyle-kuzma', 20490152, 425000, 2575000, 633333],
      ['atl-dorian-finney-smith', 14196974, 0, 0, 861974],
      ['dal-caleb-martin', 10001494, 0, 1344585, 1037593],
    ] as const) {
      const p = find(id),
        item = review(id);
      expect(p.salary, id).toBe(amount);
      expect(item.unresolved, id).toBe(false);
      expect(item.rows[0].delta, id).toBe(0);
      expect(item.rows[0].kickerPaid ?? 0, id).toBe(paid);
      const row = salaryLines(p, 2026, '2027-02-15')[0];
      expect(row.likely ?? 0, id).toBe(likely);
      expect(row.guaranteed, id).toBe(amount - likely);
      expect(row.unlikely ?? 0, id).toBe(extra);
    }
    const dfs = find('atl-dorian-finney-smith');
    expect(releaseQuote(dfs, 2026, false, 0, '2027-06-28').total).toBe(14196974);
    expect(releaseQuote(dfs, 2026, false, 0, '2027-06-29').total).toBe(14196974 + 13335000);
    expect(dfs.salarySchedule?.at(-1)).toMatchObject({ guaranteed: 0, option: 'PO', vest: '2028-06-29' });
  });
  it('조건부 금액 30명의 6년 합계가 공개 팀별 총액과 일치하고 기준일 이후 이동은 적용하지 않는다', () => {
    const teams = cloneInitialTeams();
    const people = teams.flatMap((t) => t.players).filter((p) => p.salarySchedule?.some((r) => r.unlikely));
    expect(people).toHaveLength(30);
    expect(Array.from({ length: 6 }, (_, i) => apronExtras(people, 2026 + i))).toEqual([
      43429384, 21164075, 12019871, 1300000, 1300000, 1300000,
    ]);
    expect(apronExtras(squad('BKN').players, 2026)).toBe(0);
    expect(apronExtras(squad('NOP').players, 2026)).toBe(4250000 + 232804);
    expect(apronExtras(squad('DEN').players, 2026)).toBe(5617500);
    expect(
      teams
        .filter((t) => apronPay(t) > rules.secondApron)
        .map((t) => t.id)
        .sort()
    ).toEqual(['DEN', 'ORL']);
    for (const t of teams) {
      expect(t.payroll, t.id).toBe(payroll(t));
      const y = projectTeam(t, 2026, rules)[0];
      expect(y.gross, t.id).toBe(t.payroll);
      expect(y.apron, t.id).toBe(apronPay(t));
      if (t.hardCap)
        expect(y.apron, t.id).toBeLessThanOrEqual(t.hardCap === '1st' ? rules.firstApron : rules.secondApron);
    }
  });
  it('다음 연도만 취하고, 지난 계약·투웨이·거절된 옵션·옛 저장에는 소급하지 않는다', () => {
    const t = squad('DEN');
    Object.assign(t, nextBook(t, 2027));
    expect(apronPay(t) - t.payroll).toBe(1814400);
    const p = t.players.find((p) => p.id === 'den-aaron-gordon')!;
    expect(apronExtras([{ ...p, isTwoWay: true }], 2027)).toBe(0);
    expect(apronExtras([{ ...p, salarySchedule: undefined }], 2026)).toBe(0);
    p.salarySchedule!.at(-1)!.decided = 'decline';
    expect(apronExtras([p], 2028)).toBe(0);
    expect(apronExtras([p], 2029)).toBe(0);
  });
  it('RFA에게 남긴 QO는 다른 FA의 하드캡 검사에 포함하고 당사자 수락 때 교체한다', () => {
    const t = squad('BOS');
    t.players = t.players.filter((p) => !p.isTwoWay).slice(0, 14);
    t.deadCap += rules.firstApron - 3_000_000 - payroll(t);
    t.payroll = payroll(t);
    t.hardCap = '1st';
    const fa = {
      id: '권리',
      age: 23,
      prevTeamId: t.id,
      qoExtended: true,
      qoSalary: 3_000_000,
      isRfa: true,
      capHold: 8_000_000,
    } as FreeAgent;
    const freeAgents = [fa];
    const sheet = computeTeamCapSheet(t, freeAgents, rules);
    expect(sheet.capChargeTotal).toBe(t.payroll + 8000000);
    expect(sheet.apronPayroll).toBe(rules.firstApron);
    expect(sheet.roomUnderFirstApron).toBe(0);
    const bid = {
      team: t,
      fa,
      freeAgents,
      usage: createEmptyExceptionUsage(),
      cba: rules,
      years: 1,
      hasNtc: false,
      option: 'none' as const,
    };
    expect(
      validateFaContractOffer({ ...bid, firstYearSalary: 3000000, exceptionUsed: 'qualifying' }).reasons
    ).toEqual([]);
    const other = { ...fa, id: '이적', isRfa: false, prevTeamId: 'NYK' };
    expect(
      validateFaContractOffer({
        ...bid,
        fa: other,
        firstYearSalary: rules.vetMinCapHit,
        exceptionUsed: 'vet_min',
      }).reasons.join()
    ).toContain('하드캡');
    expect(computeTeamCapSheet(t, [{ ...fa, renounced: true }], rules).roomUnderFirstApron).toBe(3000000);
  });
  it('비납세 MLE를 짧게 쓴 뒤 첫 에이프런을 넘을 때 납세 MLE로 전환해 잔액도 다시 계산한다', () => {
    const t = squad('BOS');
    t.players = t.players.filter((p) => !p.isTwoWay).slice(0, 13);
    t.deadCap += rules.firstApron - 5_000_000 - payroll(t);
    t.payroll = payroll(t);
    t.hardCap = null;
    const players = structuredClone(data.freeAgents as unknown as FreeAgent[])
      .slice(0, 2)
      .map((f) => ({ ...f, isRfa: false, renounced: true }));
    const init = createInitialFreeAgencyState({
      teams: [t],
      freeAgents: players,
      userTeamId: t.id,
      cba: rules,
      offseasonYear: 2026,
    });
    const offer = {
      id: '단기',
      teamId: t.id,
      teamAbbr: t.abbr,
      faId: players[0].id,
      years: 2,
      firstYearSalary: 4_000_000,
      annualRaisePct: 0.05,
      totalValue: 8_200_000,
      hasNtc: false,
      option: 'none' as const,
      exceptionUsed: 'non_tax_mle' as const,
      submittedDate: '2026-07-06',
      status: 'pending' as const,
      interestScore: 90,
    };
    const date = '2026-07-07';
    const start = finalizeFaSigningOnState({ ...init, cba: rules, offer, date });
    expect(start.rejected).toBeUndefined();
    expect(start.teams[0].hardCap).toBe('2nd');
    expect(start.teams[0].finance?.usage?.nonTaxMleUsed).toBe(4_000_000);
    const next = finalizeFaSigningOnState({
      ...start,
      cba: rules,
      date,
      offer: {
        ...offer,
        id: '후속',
        faId: players[1].id,
        years: 1,
        firstYearSalary: rules.vetMinCapHit,
        totalValue: rules.vetMinCapHit,
        exceptionUsed: 'vet_min',
      },
    });
    expect(next.rejected).toBeUndefined();
    expect(next.teams[0].finance?.usage).toMatchObject({ nonTaxMleUsed: 0, taxMleUsed: 4000000 });
    expect(next.freeAgency.teamExceptions[t.id]).toEqual(next.teams[0].finance?.usage);
    expect(start.teams[0].finance?.usage?.nonTaxMleUsed).toBe(4_000_000);
    const sheet = computeTeamCapSheet(next.teams[0], [], rules);
    expect(sheet.taxMleRemaining).toBe(rules.taxMle - 4_000_000);
    expect(sheet.canUseNonTaxMle).toBe(false);
  });
  it('기존 계약을 클레임할 때 보너스를 함께 넘기고 새 바이아웃 계약에는 승계하지 않는다', () => {
    const t = squad('BOS'),
      den = squad('DEN'),
      p = find('den-aaron-gordon'),
      date = '2027-02-11';
    t.players = t.players.filter((q) => !q.isTwoWay).slice(0, 13);
    t.payroll = rules.firstApron - p.salary - 100000;
    const entry = createWaiverEntry(den, p, date, 'waived');
    expect(canClaimWaiverPlayer(t, entry, rules).method).toContain('하드캡');
    t.hardCap = null;
    const market = createInitialDeadlineMarketState([t, den], t.id, '2026-27', date, 2026);
    const cand = {
      id: '이적',
      player: p,
      prevTeamId: den.id,
      prevTeamAbbr: den.abbr,
      previousSalary: p.salary,
      forgivenAmount: 0,
      buyoutDate: date,
      playoffEligible: true,
      interestTeamIds: [t.id],
      status: 'available' as const,
    };
    market.buyoutMarket.push(cand);
    const out = signBuyoutMarketPlayer({
      market,
      teams: [t, den],
      userTeamId: t.id,
      candidateId: cand.id,
      cba: rules,
      currentDate: date,
      seasonStartYear: 2026,
    });
    expect(out.ok).toBe(true);
    expect(out.teams[0].hardCap).toBe('1st');
    expect(t.hardCap).toBeNull();
    expect(out.signedPlayer?.salarySchedule?.some((r) => r.unlikely)).toBeFalsy();
    const incoming = squad('ORL');
    incoming.players = incoming.players.filter((q) => q.name !== 'Paolo Banchero');
    incoming.payroll = rules.firstApron - 1_000_000;
    expect(canSignBuyoutPlayer(incoming, cand, rules, date, 2026).apronBlocked).toBe(true);
  });
  it('투웨이의 일반 페이롤 견적은 유지하고 에이프런으로만 전환을 제한한다', () => {
    const t = squad('GSW');
    const p = t.players.find((q) => q.isTwoWay)!;
    t.players = t.players.filter((q) => q.name !== 'Stephen Curry');
    t.hardCap = '2nd';
    const date = '2027-03-01';
    const first = standardTerms(t, p, rules, 2026, date);
    t.deadCap += rules.secondApron - first.cost - 100000;
    t.payroll = payroll(t);
    const check = standardTerms(t, p, rules, 2026, date);
    expect(check.cost).toBe(rules.secondApron - 100000);
    expect(check.blocked).toContain('하드캡');
  });
  it('일반 캡·사치세 여유와 에이프런 여유, 트레이드 전후의 수령 조건이 다르다', () => {
    const g = squad('GSW');
    const sheet = computeTeamCapSheet(g, [], rules);
    expect(sheet.roomUnderSecondApron).toBe(rules.secondApron - g.payroll - 500000);
    expect(sheet.committedPayroll).toBe(g.payroll);
    expect(sheet.roomUnderTax).toBe(Math.max(0, rules.luxuryTax - g.payroll));
    const p = find('den-aaron-gordon');
    const sender = { ...p, id: '단일', salary: p.salary - 100000, salarySchedule: undefined };
    const t = { ...g, players: [sender], payroll: rules.firstApron - 1000000 };
    const m = salaryMatch(t, [sender], [p], rules, '2027-01-12');
    expect(m.postApron).toBe(t.payroll + 1780000);
    expect(m.err).toMatch(/1st Apron/);
    const r = salaryMatch({ ...t, players: [p] }, [p], [sender], rules, '2027-01-12');
    expect(r.postApron).toBe(t.payroll - 100000);
    expect(r.err).toBeUndefined();
  });
});
