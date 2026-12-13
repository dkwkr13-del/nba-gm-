import { describe, it, expect } from 'vitest';
import raw from '../../data/leagueData.json';
import type { FreeAgent } from '../../types/game';
import { cloneInitialTeams } from '../openingReview';
import { apronPay, book, payroll } from '../financeBook';
import {
  createEmptyExceptionUsage,
  createInitialFreeAgencyState,
  settleCampExceptions,
} from '../freeAgencyEngine';
import { fillUnderstaffedAiRosters } from '../offseasonEngine';
import { rosterDecision } from '../summerDeals';
import type { SummerLeagueState } from '../summer';

const cba = raw.cba;
const initial = () => {
  const t = cloneInitialTeams().find((v) => v.id === 'BOS')!;
  t.players = t.players.filter((p) => !p.isTwoWay).slice(0, 13);
  t.finance = { ...book(t), usage: { ...createEmptyExceptionUsage(), nonTaxMleUsed: 4_000_000 } };
  t.hardCap = '2nd';
  t.payroll = payroll(t);
  t.deadCap += cba.firstApron - 1_000_000 - apronPay(t);
  t.payroll = payroll(t);
  expect(apronPay(t)).toBe(cba.firstApron - 1_000_000);
  return t;
};
const campInvite = () => {
  const t = initial();
  const p = cloneInitialTeams()
    .find((v) => v.id === 'SAS')!
    .players.find((v) => v.isTwoWay)!;
  const s = {
    phase: 'complete',
    year: 2026,
    interest: {},
    responses: {},
    resolved: {},
    camp: { [t.id]: [p] },
  } as unknown as SummerLeagueState;
  t.campCount = 1;
  return { t, p, s };
};
describe('단기 비납세 MLE 사용 후 FA 마감과 캠프 보강', () => {
  it('AI 캠프 최저액 보강도 1차선을 넘는 계약 시점에 예외를 전환한다', () => {
    const t = initial();
    const fa = {
      ...structuredClone((raw.freeAgents as unknown as FreeAgent[])[0]),
      ovr: 72,
      isRfa: false,
      renounced: true,
      askingSalary: cba.vetMinCapHit,
    };
    const next = fillUnderstaffedAiRosters([t], [fa], cba, null, 2026).teams[0];
    expect(next.players.filter((p) => !p.isTwoWay)).toHaveLength(14);
    expect(apronPay(next)).toBeGreaterThan(cba.firstApron);
    expect(next.finance?.usage).toMatchObject({ nonTaxMleUsed: 0, taxMleUsed: 4_000_000 });
    expect(t.finance?.usage?.nonTaxMleUsed).toBe(4_000_000);
  });
  it('캠프 계약 전 미결 QO도 하드캡에 넣고 계약을 거부하면 원래 장부가 그대로다', () => {
    const { s, t, p } = campInvite();
    t.hardCap = '1st';
    t.deadCap -= cba.vetMinCapHit;
    t.payroll = payroll(t);
    const before = structuredClone(t);
    const fa = {
      id: 'other',
      prevTeamId: t.id,
      qoExtended: true,
      qoSalary: 2_000_000,
      isRfa: true,
    } as FreeAgent;
    expect(() => rosterDecision(s, t, p.id, 'standard', cba, [fa])).toThrow('하드캡');
    expect(t).toEqual(before);
    expect(s.camp[t.id]).toHaveLength(1);
  });
  it('7월 FA와 예전 캠프의 사용 장부를 일치시키고 급여가 이후 떨어져도 되돌리지 않는다', () => {
    const t = initial();
    const market = createInitialFreeAgencyState({
      teams: [t],
      freeAgents: [],
      offseasonYear: 2026,
      userTeamId: t.id,
      cba,
    }).freeAgency;
    market.teamExceptions[t.id] = { ...t.finance!.usage! };
    t.deadCap += 2_000_000;
    t.payroll = payroll(t);
    const before = structuredClone(t);
    const next = settleCampExceptions([t], cba, [], market);
    expect(t.finance?.usage?.taxMleUsed).toBe(4_000_000);
    expect(next!.teamExceptions[t.id]).toEqual(t.finance!.usage);
    expect(market.teamExceptions[t.id].nonTaxMleUsed).toBe(4_000_000);
    t.deadCap -= 2_000_000;
    t.payroll = payroll(t);
    expect(settleCampExceptions([t], cba, [], next)).toBe(next);
    expect(t.finance?.usage?.taxMleUsed).toBe(4_000_000);
    expect(settleCampExceptions([before], cba, [], null)).toBeNull();
    expect(before.finance?.usage?.taxMleUsed).toBe(4_000_000);
  });
  it('캠프 초청 선수의 정규 전환도 포함하되 투웨이 전환은 제외한다', () => {
    for (const tw of [true, false]) {
      const { s, t, p } = campInvite();
      rosterDecision(s, t, p.id, tw ? 'twoWay' : 'standard', cba, []);
      expect(t.players.some((v) => v.id === p.id)).toBe(true);
      expect(t.finance?.usage?.taxMleUsed).toBe(tw ? 0 : 4_000_000);
    }
  });
});
