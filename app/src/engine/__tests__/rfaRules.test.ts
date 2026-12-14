import { describe, expect, it, vi } from 'vitest';
import data from '../../data/leagueData.json';
import { useGameStore } from '../../store/gameStore';
import type { Team, FreeAgent, FreeAgencyState, FaContractOffer } from '../../types/game';
import {
  createEmptyExceptionUsage,
  advanceFreeAgencyDay,
  matchingOffer,
  validateFaContractOffer,
  finalizeFaSigningOnState,
} from '../freeAgencyEngine';
import { consentRefusal } from '../tradeRules';
import { extensionRules } from '../extension';
import { payroll } from '../financeBook';
import { rfaClock, rfaTradeTerms } from '../rfaRules';

const { cba } = data;
const get = useGameStore.getState;
function team(id: string, over = false) {
  const t = structuredClone(data.teams.find((t) => t.id === id)) as unknown as Team;
  t.hardCap = null;
  t.deadCap = 0;
  t.players = t.players
    .filter((p) => !p.isTwoWay)
    .slice(0, 13)
    .map((p) => ({ ...p, salary: over ? Math.ceil(cba.salaryCap / 13) + 10 : 8_000_000 }));
  t.payroll = payroll(t);
  return t;
}
function setup() {
  const orig = team('BOS'),
    buyer = team('ATL');
  const fa: FreeAgent = {
    ...(data.freeAgents[0] as FreeAgent),
    id: 'rfa-2027',
    name: '시험 선수',
    prevTeamId: orig.id,
    birdRights: 'full_bird',
    prevSalary: 5_000_000,
    isRfa: true,
    renounced: false,
    qoExtended: true,
    qoSalary: 6_000_000,
    askingSalary: 11_000_000,
    age: 24,
    serviceYears: 3,
    ovr: 81,
    serviceRecord: undefined,
  };
  const offer: FaContractOffer = {
    id: 'offer-test',
    faId: fa.id,
    teamId: buyer.id,
    teamAbbr: buyer.abbr,
    firstYearSalary: 11_000_000,
    annualRaisePct: 0.05,
    years: 3,
    totalValue: 34_650_000,
    hasNtc: false,
    option: 'none',
    exceptionUsed: 'cap_space',
    submittedDate: '2027-07-01',
    status: 'offer_sheet_rfa',
    rfaMatchDeadline: '2027-07-07',
    interestScore: 86,
  };
  const freeAgency: FreeAgencyState = {
    offseasonYear: 2027,
    currentDate: '2027-07-04',
    moratoriumEndDate: '2027-07-06',
    closingDate: '2027-07-30',
    isMoratorium: true,
    offers: [offer],
    teamExceptions: { ATL: createEmptyExceptionUsage(), BOS: createEmptyExceptionUsage() },
    completedSignings: [],
  };
  return {
    orig,
    buyer,
    fa,
    offer,
    freeAgency,
    teams: [orig, buyer],
    freeAgents: [fa],
    cba,
    userTeamId: orig.id,
  };
}
async function withSheet(play: (s: ReturnType<typeof setup>) => Promise<void>) {
  const before = get();
  const s = setup();
  try {
    useGameStore.setState({
      saveToSlot: vi.fn(async () => {}),
      userTeamId: s.orig.id,
      teams: s.teams,
      freeAgents: s.freeAgents,
      freeAgency: s.freeAgency,
      cba,
      currentDate: s.freeAgency.currentDate,
      seasonStartYear: 2027,
      wire: { ...before.wire, asOf: s.freeAgency.currentDate },
      logs: [],
      inbox: [],
      offseason: null,
    });
    await play(s);
  } finally {
    useGameStore.setState(before, true);
  }
}
describe('제11조 제5항 · 오퍼시트와 매칭', () => {
  it('개막 직행은 이미 수신한 시트를 임의 확정하지 않고 FA 탭으로 돌려준다', async () => {
    await withSheet(async (s) => {
      await get().finishFreeAgencyAndStartSeason(false);
      expect(get().freeAgency?.offers[0].id).toBe(s.offer.id);
      expect(get().activeTab).toBe('fa');
      expect(get().toast?.message).toContain('매칭');
    });
  });
  it('개막 직행 중 새로 도착한 경우는 통지일에 자동 저장 후 멈춘다', async () => {
    await withSheet(async (s) => {
      s.offer.status = 'pending';
      delete s.offer.rfaMatchDeadline;
      await get().finishFreeAgencyAndStartSeason(false);
      expect(get().currentDate).toBe('2027-07-05');
      expect(get().freeAgency?.offers[0]).toMatchObject({
        status: 'offer_sheet_rfa',
        rfaReceipt: { date: '2027-07-05', period: 'moratorium' },
        rfaMatchDeadline: '2027-07-07',
      });
      expect(get().saveToSlot).toHaveBeenCalledTimes(1);
      const card = get().wire.cards.find((c) => c.headline.includes('오퍼시트') && c.subject === s.fa.id);
      expect(card?.scope).toBe(s.orig.id);
      expect(card?.body).toContain('2027-07-07 23:59 ET');
      expect(
        get().wire.cards.filter((c) => c.headline.includes('오퍼시트') && c.headline.includes(s.fa.name))
      ).toHaveLength(1);
      expect(get().inbox.filter((m) => m.id === 'msg-rfa-sheet-' + s.offer.id)).toHaveLength(1);
    });
  });
  it('오퍼시트로 예약한 마지막 자리는 제안 구단이 다른 FA를 먼저 영입해도 유지한다', () => {
    const s = setup();
    const next = {
      ...s.fa,
      id: 'another',
      name: '추가 제안',
      prevTeamId: undefined,
      isRfa: false,
      qoExtended: false,
    };
    s.freeAgents.push(next);
    s.buyer.players.push({ ...s.buyer.players[0], id: 'fourteenth' });
    s.buyer.payroll = payroll(s.buyer);
    s.freeAgency.offers.push({
      ...s.offer,
      id: 'offer-ai-ATL-second',
      status: 'pending',
      faId: next.id,
      rfaMatchDeadline: undefined,
    });
    const day = advanceFreeAgencyDay(s);
    expect(day.freeAgency.offers.filter((o) => o.status === 'verbal_agreed')).toHaveLength(0);
    const lift = advanceFreeAgencyDay({ ...s, ...day });
    const last = advanceFreeAgencyDay({ ...s, ...lift });
    const after = advanceFreeAgencyDay({ ...s, ...last });
    expect(after.teams.find((t) => t.id === s.buyer.id)?.players).toHaveLength(15);
    expect(after.freeAgency.completedSignings.map((s) => s.faName)).toEqual([s.fa.name]);
  });
  it('타 구단의 자리나 예산이 사라진 미서명 제안은 자팀에 매칭 요청이 되지 않는다', () => {
    const s = setup();
    s.buyer.players.push(...s.buyer.players.slice(0, 2).map((p, i) => ({ ...p, id: 'full' + i })));
    s.buyer.payroll = payroll(s.buyer);
    s.offer.status = 'pending';
    const day = advanceFreeAgencyDay(s);
    expect(day.freeAgency.offers.some((o) => o.status === 'offer_sheet_rfa')).toBe(false);
    expect(day.inboxMessages.some((msg) => msg.requiresAction || msg.subject.includes('오퍼시트'))).toBe(
      false
    );
  });
  it('타팀 FA 제안자가 정식 마감 이후에는 다른 선수를 추가 제안할 수 없다', async () => {
    await withSheet(async (s) => {
      Object.assign(s.freeAgency, { isMoratorium: false, currentDate: '2027-08-01' });
      const next = { ...s.fa, id: 'another', prevTeamId: undefined, isRfa: false, qoExtended: false };
      s.freeAgents.push(next);
      expect(await get().submitFaOffer({ ...s.offer, faId: next.id })).toBe(false);
      expect(get().toast?.message).toContain('마감');
      expect(get().freeAgency?.offers).toHaveLength(1);
    });
  });
  it('접수 시점을 기준으로 모라토리엄은 7월 7일, 그 뒤에는 정오 전·후에 따라 1일 또는 2일 뒤 마감한다', () => {
    const { freeAgency } = setup();
    expect(rfaClock(freeAgency, 'am')).toMatchObject({
      rfaMatchDeadline: '2027-07-07',
      rfaReceipt: { date: '2027-07-04', period: 'moratorium' },
    });
    freeAgency.isMoratorium = false;
    freeAgency.currentDate = '2027-07-06';
    expect(rfaClock(freeAgency, 'am').rfaMatchDeadline).toBe('2027-07-08');
    freeAgency.currentDate = '2027-07-10';
    expect(rfaClock(freeAgency, 'am').rfaMatchDeadline).toBe('2027-07-11');
    expect(rfaClock(freeAgency, 'pm').rfaMatchDeadline).toBe('2027-07-12');
    freeAgency.currentDate = '2027-07-30';
    expect(rfaClock(freeAgency, 'pm').rfaMatchDeadline).toBe('2027-08-01');
  });
  it('타 팀 1~2년차 오퍼시트는 첫해 비납세 MLE 한도이며 투웨이는 금지한다', () => {
    const s = setup();
    for (const years of [1, 2, 3]) {
      const fa = { ...s.fa, serviceYears: years };
      const p = { ...s.offer, team: s.buyer, fa, freeAgents: [fa], cba, usage: createEmptyExceptionUsage() };
      expect(validateFaContractOffer({ ...p, firstYearSalary: cba.nonTaxMle }).valid).toBe(true);
      expect(validateFaContractOffer({ ...p, firstYearSalary: cba.nonTaxMle + 1 }).valid).toBe(years === 3);
      const tw = validateFaContractOffer({
        ...p,
        exceptionUsed: 'two_way',
        firstYearSalary: cba.twoWaySalary,
        years: 2,
      });
      expect(tw.valid).toBe(false);
      expect(tw.reasons.join(' ')).toContain('오퍼시트');
      expect(
        validateFaContractOffer({
          ...p,
          team: s.orig,
          firstYearSalary: cba.nonTaxMle + 1,
          exceptionUsed: 'full_bird',
        }).valid
      ).toBe(true);
    }
  });
  it('원소속팀의 MLE·BAE 잔액만으로는 매칭할 수 없고 보유 버드권이면 가능하다', () => {
    const s = setup(),
      orig = team('BOS', true);
    s.fa.birdRights = 'none';
    const canMatch = () => matchingOffer(orig, s.fa, s.offer, s.freeAgents, cba, s.freeAgency);
    expect(
      validateFaContractOffer({
        ...s.offer,
        team: orig,
        fa: s.fa,
        cba,
        usage: createEmptyExceptionUsage(),
        freeAgents: s.freeAgents,
        exceptionUsed: 'non_tax_mle',
      }).valid
    ).toBe(true);
    expect(canMatch()).toBeUndefined();
    s.fa.birdRights = 'full_bird';
    expect(canMatch()?.exceptionUsed).toBe('full_bird');
  });
  it('모라토리엄 해제로 이미 통보된 기한을 연장하지 않고 마지막 날 저녁까지 사용자가 결정한다', async () => {
    await withSheet(async (s) => {
      await get().advanceFaDays(5);
      expect(get().currentDate).toBe('2027-07-07');
      expect(get().freeAgency?.offers.find((o) => o.id === s.offer.id)?.rfaMatchDeadline).toBe('2027-07-07');
      expect(get().freeAgents.some((f) => f.id === s.fa.id)).toBe(true);
      await get().decideRfaMatch(s.offer.id, true);
      expect(
        get()
          .teams.find((t) => t.id === s.orig.id)
          ?.players.some((p) => p.name === s.fa.name)
      ).toBe(true);
      expect(get().freeAgency?.completedSignings).toHaveLength(1);
      await get().decideRfaMatch(s.offer.id, false);
      expect(get().freeAgency?.completedSignings).toHaveLength(1);
    });
  });
  it.each([true, false])('모라토리엄 중 결정을 보관하고 6일 한 번만 발효한다. 매칭 %s', async (match) => {
    await withSheet(async (s) => {
      await get().decideRfaMatch(s.offer.id, match);
      expect(get().freeAgents).toHaveLength(1);
      expect(get().freeAgency?.completedSignings).toHaveLength(0);
      expect(get().freeAgency?.offers[0].status).toBe('verbal_agreed');
      await get().decideRfaMatch(s.offer.id, !match);
      await get().advanceFaDays(2);
      const signings = get().freeAgency!.completedSignings;
      expect(signings).toHaveLength(1);
      expect(signings[0]).toMatchObject({ teamId: match ? 'BOS' : 'ATL', date: '2027-07-06' });
      expect(Boolean(signings[0].wasRfaMatch)).toBe(match);
      const joined = get()
        .teams.flatMap((t) => t.players)
        .filter((p) => p.name === s.fa.name);
      expect(joined).toHaveLength(1);
      expect(rfaTradeTerms(joined[0], '2027-12-24')?.bidder).toBe(match ? 'ATL' : undefined);
    });
  });
  it.each([true, false])('오퍼시트 발효 후 1년 동안 계약 변경을 막는다. 매칭 %s', (match) => {
    const s = setup();
    const offer = match ? matchingOffer(s.orig, s.fa, s.offer, s.freeAgents, cba, s.freeAgency)! : s.offer;
    const done = finalizeFaSigningOnState({ ...s, offer, wasRfaMatch: match, date: '2027-07-07' });
    const player = done.teams.flatMap((t) => t.players).find((p) => p.name === s.fa.name)!;
    const check = (date: string) => extensionRules(player, { year: 2028, date, cba, history: [] }).reason;
    expect(check('2028-07-06')).toContain('오퍼시트');
    expect(check('2028-07-07')).not.toContain('오퍼시트');
  });
  it('기존 저장에 기재된 7월 8일 기한도 보존한다', () => {
    const s = setup();
    s.offer.rfaMatchDeadline = '2027-07-08';
    s.freeAgency.currentDate = '2027-07-05';
    const result = advanceFreeAgencyDay(s);
    expect(result.freeAgency.offers[0].rfaMatchDeadline).toBe('2027-07-08');
  });
  it('7월 마지막에 진행 중인 오퍼시트는 8월까지 처리하고 신규 제안은 생성하지 않는다', () => {
    const s = setup();
    Object.assign(s.freeAgency, { currentDate: '2027-07-30', isMoratorium: false });
    Object.assign(s.offer, { submittedDate: '2027-07-30', rfaMatchDeadline: '2027-08-01' });
    const day = advanceFreeAgencyDay(s);
    expect(day.freeAgency.currentDate).toBe('2027-07-31');
    expect(day.freeAgency.offers).toHaveLength(1);
    const last = advanceFreeAgencyDay({ ...s, ...day });
    expect(last.freeAgency.currentDate).toBe('2027-08-01');
    expect(last.freeAgency.offers).toHaveLength(1);
    const next = advanceFreeAgencyDay({ ...s, ...last });
    expect(next.freeAgency.completedSignings[0].teamId).toBe('ATL');
    expect(next.freeAgency.offers).toHaveLength(0);
  });
  it('원소속팀 매칭 뒤 1년간 제안 구단에는 동의해도 보낼 수 없고 다른 팀에는 동의를 받는다', () => {
    const s = setup();
    const offer = matchingOffer(s.orig, s.fa, s.offer, s.freeAgents, cba, s.freeAgency)!;
    const done = finalizeFaSigningOnState({ ...s, offer, wasRfaMatch: true, date: '2027-07-07' });
    const p = done.teams[0].players.find((p) => p.name === s.fa.name)!;
    expect(rfaTradeTerms(p, '2028-07-06')).toMatchObject({ bidder: 'ATL', until: '2028-07-07' });
    s.buyer.gm.direction = 'Contender';
    const third = team('DET');
    third.gm.direction = 'Rebuilder';
    expect(consentRefusal(p, s.buyer, 2028, '2028-07-06')).toContain('오퍼시트');
    expect(consentRefusal(p, third, 2027, '2028-05-15')).toContain('동의');
    third.gm.direction = 'Contender';
    expect(consentRefusal(p, third, 2027, '2028-05-15')).toBeUndefined();
    p.contractHistory!.push({
      type: 'trade',
      teamAbbr: 'DET',
      date: '2028-06-19',
      annualSalary: p.salary,
      season: '2027-28',
      summary: '이적',
    });
    expect(consentRefusal(p, s.buyer, 2028, '2028-07-06')).toContain('오퍼시트');
    expect(consentRefusal(p, s.buyer, 2028, '2028-07-07')).toBeUndefined();
  });
});
