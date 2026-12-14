import { describe, expect, it } from 'vitest';
import data from '../../data/leagueData.json';
import type { FaContractOffer, FreeAgencyState, FreeAgent, Team } from '../../types/game';
import {
  advanceFreeAgencyDay,
  computeContractTotalValue,
  createEmptyExceptionUsage,
  evaluateFaOfferInterest,
  getPlayerMaxSalary,
  validateFaContractOffer,
} from '../freeAgencyEngine';
import { validateDirectOffer } from '../directNegotiation';
import { payroll } from '../financeBook';

const cba = data.cba;
const ask = 14_120_662;

function scenario() {
  const team = structuredClone(data.teams.find((t) => t.id === 'ATL')) as unknown as Team;
  team.teamOvr = 75;
  team.gm.direction = 'Balanced';
  team.players = team.players
    .filter((p) => !p.isTwoWay)
    .slice(0, 13)
    .map((p) => ({ ...p, salary: 10_000_000, ovr: 79, pos: 'SF' }));
  team.hardCap = null;
  team.chemistry = 70;
  team.deadCap = 0;
  team.payroll = payroll(team);
  const fa: FreeAgent = {
    ...(data.freeAgents[0] as FreeAgent),
    id: 'no-1',
    prevTeamId: 'BOS',
    age: 30,
    pos: 'SF',
    ovr: 79,
    askingSalary: ask,
    priorities: { money: 0.33, contender: 0.37, role: 0.1, loyalty: 0.2, label: '균형' },
    isRfa: false,
  };
  const usage = createEmptyExceptionUsage();
  const freeAgency: FreeAgencyState = {
    currentDate: '2027-07-04',
    offseasonYear: 2027,
    isMoratorium: true,
    moratoriumEndDate: '2027-07-06',
    closingDate: '2027-07-30',
    offers: [],
    teamExceptions: { ATL: usage },
    completedSignings: [],
  };
  const params = {
    fa,
    team,
    cba,
    years: 3,
    option: 'none' as const,
    hasNtc: false,
    firstYearSalary: ask,
    exceptionUsed: 'cap_space' as const,
    freeAgents: [fa],
    usage,
  };
  function bid(overrides: Partial<FaContractOffer> = {}): FaContractOffer {
    return {
      id: 'offer-usr-no-1-a',
      faId: fa.id,
      teamId: team.id,
      teamAbbr: team.abbr,
      years: 3,
      option: 'none',
      hasNtc: false,
      firstYearSalary: ask,
      annualRaisePct: 0.05,
      totalValue: computeContractTotalValue(ask, 3, 0.05),
      exceptionUsed: 'cap_space',
      submittedDate: '2027-07-01',
      status: 'pending',
      interestScore: 58,
      ...overrides,
    };
  }
  return { params, freeAgency, bid };
}

describe('FA 역제안과 서명 가능한 조건', () => {
  it('연평균 희망액을 충족한 제안에 부족한 연봉을 이유로 들지 않는다', () => {
    const { params } = scenario();
    const p = { ...params, annualRaisePct: 0.05, competingOffers: [] };
    const response = evaluateFaOfferInterest(p);
    expect(response.verdict).toBe('considering');
    expect(response.agentComment).not.toMatch(/대비 낮|높이거나|관심도|58%/);
    expect(response.agentComment).toContain('희망액');
    const lower = evaluateFaOfferInterest({ ...p, firstYearSalary: 12_000_000 });
    expect(lower.agentComment).toContain('연평균');
    expect(lower.agentComment).toContain('$14,120,662');
  });
  it('미합의 답변을 확정 서명으로 약속하지 않고 보류·거절한 타 구단의 제안을 과장하지 않는다', () => {
    const { params, bid } = scenario();
    const response = evaluateFaOfferInterest({
      ...params,
      annualRaisePct: 0.05,
      option: 'PO',
      competingOffers: [bid({ teamId: 'BOS', status: 'declined' }), bid({ teamId: 'DET', status: 'signed' })],
    });
    expect(response.verdict).toBe('counter');
    expect(response.topCompetingOffer).toBeNull();
    expect(response.agentComment).not.toMatch(/다른 구단|바로 합의|서명하겠습니다/);
    expect(response.agentComment).toContain('다시 검토');
    expect(response.counterAsk).toEqual({ years: 3, option: 'PO', firstYearSalary: 15_815_141 });
  });
  it('맥스와 선수 옵션이 이미 포함된 제안에 똑같은 역제안을 반복하지 않는다', () => {
    const { params } = scenario();
    const max = getPlayerMaxSalary(params.fa.age, cba, params.fa.serviceYears);
    const response = evaluateFaOfferInterest({
      ...params,
      annualRaisePct: 0.05,
      years: 4,
      option: 'PO',
      firstYearSalary: max,
      competingOffers: [],
    });
    expect(response.verdict).toBe('considering');
    expect(response.counterAsk).toBeUndefined();
    expect(response.agentComment).not.toContain('선수 옵션');
  });
  it('타 팀 RFA에 선수 옵션을 요구하는 경우 두 시즌을 보장한다', () => {
    const { params } = scenario();
    const fa = { ...params.fa, age: 33, isRfa: true };
    const response = evaluateFaOfferInterest({
      ...params,
      fa,
      annualRaisePct: 0.05,
      years: 2,
      option: 'none',
      firstYearSalary: 16_000_000,
      competingOffers: [],
    });
    expect(response.counterAsk?.years).toBe(3);
    expect(validateFaContractOffer({ ...params, fa, ...response.counterAsk }).valid).toBe(true);
  });
  it('회신의 유효기간 5일을 넘기면 미합의 제안만 걷어들인다', () => {
    const { params, freeAgency, bid } = scenario();
    freeAgency.currentDate = '2027-07-05';
    freeAgency.offers = [bid({ awaitingRevision: true, id: 'custom' })];
    const options = {
      cba,
      teams: [params.team],
      freeAgents: params.freeAgents,
      freeAgency,
      userTeamId: params.team.id,
    };
    const last = advanceFreeAgencyDay(options);
    expect(last.freeAgency.offers).toHaveLength(1);
    const overdue = advanceFreeAgencyDay({ ...options, ...last });
    expect(overdue.freeAgency.offers).toHaveLength(0);
    expect(overdue.freeAgents).toHaveLength(1);
  });
  it('최저 연봉과 상한을 정확한 달러로 검사하고 부족분을 돌려준다', () => {
    const { params } = scenario();
    const validate = (n: number) =>
      validateFaContractOffer({ ...params, years: 2, firstYearSalary: n, exceptionUsed: 'vet_min' });
    expect(validate(cba.vetMinCapHit).valid).toBe(true);
    expect(validate(cba.vetMinCapHit - 1).valid).toBe(false);
    expect(validate(cba.vetMinCapHit + 1).reasons.join(' ')).toContain('$1 부족');
    expect(validate(cba.vetMinCapHit + 1_931_650).reasons.join(' ')).toContain('$1,931,650 부족');
  });
  it('이미 합의한 선수는 구두 합의·매칭이 끝나기 전까지 조건을 바꿀 수 없다', () => {
    const { params, freeAgency, bid } = scenario();
    expect(validateDirectOffer(params, freeAgency).valid).toBe(true);
    for (const status of ['offer_sheet_rfa', 'verbal_agreed'] as const) {
      freeAgency.offers = [bid({ status, teamId: 'BOS' })];
      expect(validateDirectOffer(params, freeAgency).valid).toBe(false);
      expect(validateDirectOffer(params, freeAgency).reasons.join(' ')).toContain('진행 중');
    }
    freeAgency.offers = [bid()];
    expect(validateDirectOffer(params, freeAgency).valid).toBe(true);
  });
  it('구두 합의와 매칭 대기 중인 자리를 중복 약속하지 않고 검토만 하는 제안은 정원에 넣지 않는다', () => {
    const { params, freeAgency, bid } = scenario();
    const second = { ...params.fa, id: 'no-2', name: '두 번째 선수' };
    params.freeAgents.push(second);
    params.team.players.push({ ...params.team.players[0], id: 'additional' });
    params.team.payroll = payroll(params.team);
    const offer = {
      ...params,
      exceptionUsed: 'vet_min' as const,
      years: 2,
      firstYearSalary: cba.vetMinCapHit,
    };
    for (const status of ['offer_sheet_rfa', 'verbal_agreed', 'pending', 'declined'] as const) {
      freeAgency.offers = [
        bid({
          faId: second.id,
          years: 2,
          firstYearSalary: cba.vetMinCapHit,
          exceptionUsed: 'vet_min',
          status,
        }),
      ];
      const old = structuredClone({ params, freeAgency });
      const checked = validateDirectOffer(offer, freeAgency);
      expect(checked.valid).toBe(status === 'pending' || status === 'declined');
      if (!checked.valid) expect(checked.reasons.join(' ')).toMatch(/15명/);
      expect({ params, freeAgency }).toEqual(old);
    }
  });
  it('두 번째 제안이 이미 약속한 MLE 잔액을 1달러라도 넘으면 미리 알린다', () => {
    const { params, freeAgency, bid } = scenario();
    params.team.players.forEach((p) => {
      p.salary = Math.round(cba.salaryCap / 13) + 1000;
    });
    params.team.payroll = payroll(params.team);
    params.freeAgents.push({ ...params.fa, id: 'no-2', name: '두 번째 선수' });
    freeAgency.offers = [
      bid({
        faId: 'no-2',
        firstYearSalary: 5_000_000,
        exceptionUsed: 'non_tax_mle',
        status: 'verbal_agreed',
      }),
    ];
    const offer = {
      ...params,
      exceptionUsed: 'non_tax_mle' as const,
      firstYearSalary: cba.nonTaxMle - 5_000_000,
    };
    expect(validateDirectOffer(offer, freeAgency).reasons).toEqual([]);
    expect(
      validateDirectOffer({ ...offer, firstYearSalary: offer.firstYearSalary + 1 }, freeAgency).reasons.join(
        ' '
      )
    ).toContain('$1 부족');
    expect(freeAgency.teamExceptions.ATL.nonTaxMleUsed).toBe(0);
  });
  it('시장 위임으로 미합의 사용자 제안을 자동 수락하거나 다른 구단의 서명을 막지 않는다', () => {
    const { params, freeAgency, bid } = scenario();
    const other = { ...structuredClone(params.team), id: 'DET', abbr: 'DET' };
    freeAgency.offers = [
      bid(),
      bid({
        id: 'offer-ai-DET-2027',
        teamId: other.id,
        teamAbbr: other.abbr,
        firstYearSalary: 10_000_000,
        totalValue: 31_500_000,
        interestScore: 82,
      }),
    ];
    const next = advanceFreeAgencyDay({
      cba,
      teams: [params.team, other],
      freeAgents: params.freeAgents,
      freeAgency,
      userTeamId: null,
    });
    expect(next.freeAgency.offers.find((o) => o.status === 'verbal_agreed')?.teamId).toBe('DET');
    expect(next.freeAgency.offers.some((o) => o.teamId === 'ATL' && o.status === 'pending')).toBe(false);
  });
});
