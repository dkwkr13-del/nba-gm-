import { describe, expect, it, vi } from 'vitest';
import league from '../../data/leagueData.json';
import { useGameStore } from '../../store/gameStore';
import type { FreeAgencyState, FreeAgent, SignAndTradeProposal, Team } from '../../types/game';
import {
  createEmptyExceptionUsage,
  computeTeamCapSheet,
  validateFaContractOffer,
  applySignAndTrade,
  evaluateSignAndTradeAI,
  validateSignAndTrade,
} from '../freeAgencyEngine';
import { book, payroll } from '../financeBook';
import { issueTpe, recordExchange, salaryMatch } from '../exchange';

const cba = league.cba;
const million = 1_000_000;
function team(id: string, n: number) {
  const t = structuredClone(league.teams.find((t) => t.id === id)) as unknown as Team;
  t.players = t.players
    .filter((p) => !p.isTwoWay)
    .slice(0, n)
    .map((p, i) => ({
      ...p,
      salary: (id === 'LAL' && !i ? 9 : 13) * million,
      contract: '3yr',
      isExpiring: false,
      contractEndYear: 2030,
    }));
  t.hardCap = null;
  t.deadCap = 0;
  t.payroll = payroll(t);
  return t;
}
function setup() {
  const rec = team('LAL', 14);
  const orig = team('BOS', 13);
  const fa: FreeAgent = {
    ...(league.freeAgents[0] as FreeAgent),
    prevTeamId: orig.id,
    birdRights: 'full_bird',
    prevSalary: 8 * million,
    askingSalary: 11 * million,
    renounced: false,
    isRfa: false,
  };
  const freeAgency: FreeAgencyState = {
    offseasonYear: 2027,
    currentDate: '2027-07-06',
    moratoriumEndDate: '2027-07-06',
    closingDate: '2027-07-30',
    isMoratorium: false,
    offers: [],
    teamExceptions: {},
    completedSignings: [],
  };
  const proposal: SignAndTradeProposal = {
    faId: fa.id,
    receivingTeamId: rec.id,
    originTeamId: orig.id,
    years: 3,
    firstYearSalary: 12 * million,
    option: 'none',
    sendPlayerIds: [rec.players[0].id],
    sendPicks: [],
  };
  const params = { teams: [rec, orig], freeAgents: [fa], freeAgency, proposal, cba, seasonStartYear: 2027 };
  const check = (overrides: Partial<SignAndTradeProposal> = {}) =>
    validateSignAndTrade({ ...params, proposal: { ...proposal, ...overrides } });
  return { rec, orig, fa, freeAgency, proposal, params, check };
}
describe('사인앤트레이드의 제안과 실제 정산', () => {
  it('원구단이 타팀 RFA 오퍼시트에 확보해 둔 마지막 자리를 보상 선수로 채우지 않는다', () => {
    const { orig, fa, freeAgency, params, check } = setup();
    orig.players.push({ ...orig.players[0], id: '14번째' });
    orig.payroll = payroll(orig);
    const other = { ...fa, id: '타팀 RFA', isRfa: true, prevTeamId: 'CLE' };
    params.freeAgents.push(other);
    expect(check().valid).toBe(true);
    freeAgency.offers.push({
      id: 'reserved',
      faId: other.id,
      teamId: orig.id,
      teamAbbr: orig.abbr,
      years: 2,
      option: 'none',
      firstYearSalary: cba.vetMinCapHit,
      totalValue: cba.vetMinCapHit * 2,
      annualRaisePct: 0,
      hasNtc: false,
      exceptionUsed: 'vet_min',
      submittedDate: '2027-07-03',
      status: 'offer_sheet_rfa',
      interestScore: 82,
      rfaMatchDeadline: '2027-07-07',
    });
    const before = structuredClone(params);
    expect(check().reasons.join(' ')).toContain('대기분');
    expect(() => applySignAndTrade({ ...params, season: '2027-28' })).toThrow('대기분');
    expect(params).toEqual(before);
    orig.players.pop();
    orig.payroll = payroll(orig);
    expect(check().valid).toBe(true);
  });
  it('납세 MLE를 쓴 영입 구단은 급여가 줄어도 사인앤트레이드로 영입할 수 없다', () => {
    const { rec, params, freeAgency, check } = setup();
    const used = { ...createEmptyExceptionUsage(), taxMleUsed: 1_000_000 };
    freeAgency.teamExceptions[rec.id] = used;
    expect(computeTeamCapSheet(rec, params.freeAgents, cba, used).canAcquireSnt).toBe(false);
    expect(check().reasons.join(' ')).toContain('납세 MLE');
    delete freeAgency.teamExceptions[rec.id];
    rec.finance = { ...book(rec), usage: used };
    expect(check().valid).toBe(false);
    expect(() => applySignAndTrade({ ...params, season: '2027-28' })).toThrow('납세 MLE');
  });
  it('납세 MLE를 쓴 원구단은 BYC 송출 인정액을 초과하는 확장 매칭만 막는다', () => {
    const { orig, rec, check } = setup();
    orig.finance = { ...book(orig), usage: { ...createEmptyExceptionUsage(), taxMleUsed: 3_000_000 } };
    expect(check().reasons.join(' ')).toContain('납세 MLE');
    rec.players[0].salary = 8 * million;
    rec.payroll = payroll(rec);
    expect(check()).toMatchObject({ valid: true, originHardCap: '2nd' });
  });
  it('모라토리엄에는 작성만 가능하고 옵션을 제외한 3년이 있어야 한다', () => {
    const { freeAgency, check } = setup();
    expect(check().reasons).toEqual([]);
    expect(check({ years: 3, option: 'PO' }).valid).toBe(false);
    expect(check({ years: 3, option: 'TO' }).valid).toBe(false);
    expect(check({ years: 4, option: 'PO' }).valid).toBe(true);
    freeAgency.currentDate = '2027-07-05';
    expect(check().valid).toBe(false);
    freeAgency.currentDate = '2027-07-06';
    freeAgency.isMoratorium = true;
    expect(check().valid).toBe(false);
    freeAgency.isMoratorium = false;
    freeAgency.currentDate = '2027-07-31';
    expect(check().valid).toBe(false);
  });

  it('중복·미보유·투웨이 송출과 허수 금액, 이미 진행 중인 합의를 거절한다', () => {
    const { rec, proposal, check, freeAgency } = setup();
    const id = proposal.sendPlayerIds[0];
    expect(check({ sendPlayerIds: [id, id] }).valid).toBe(false);
    expect(check({ sendPlayerIds: [id, '다른 선수'] }).valid).toBe(false);
    rec.players[1].isTwoWay = true;
    expect(check({ sendPlayerIds: [id, rec.players[1].id] }).valid).toBe(false);
    expect(check({ firstYearSalary: NaN }).valid).toBe(false);
    freeAgency.offers = [
      { faId: proposal.faId, status: 'verbal_agreed' } as FreeAgencyState['offers'][number],
    ];
    expect(check().valid).toBe(false);
  });

  it('원소속팀의 팀 옵션 거절 상한·버드 예외·실제 캡 잔여를 구분한다', () => {
    const { fa, orig, check, params } = setup();
    fa.declinedOptionLimit = 9 * million;
    expect(check().valid).toBe(false);
    delete fa.declinedOptionLimit;
    fa.birdRights = 'non_bird';
    expect(check().valid).toBe(false);
    orig.players.forEach((p) => {
      p.salary = 10 * million;
    });
    orig.payroll = payroll(orig);
    expect(check()).toMatchObject({ valid: true, bycApplied: false });
    params.freeAgents.push({ ...fa, id: '다른 선수', capHold: 30 * million });
    expect(check().valid).toBe(false);
    fa.birdRights = 'full_bird';
    expect(check()).toMatchObject({ valid: true, bycApplied: true });
  });

  it('논버드 한도와 같은 연봉·더 높은 QO에는 BYC를 적용하지 않는다', () => {
    const { fa, check } = setup();
    fa.prevSalary = 10 * million;
    expect(check({ firstYearSalary: 12 * million })).toMatchObject({
      bycApplied: false,
      originOutgoingCredit: 12 * million,
    });
    expect(check({ firstYearSalary: 12 * million + 1 })).toMatchObject({
      bycApplied: true,
      originOutgoingCredit: 10 * million,
    });
    fa.isRfa = true;
    fa.qoSalary = 13 * million;
    fa.qoExtended = true;
    expect(check({ firstYearSalary: 12 * million + 1 }).bycApplied).toBe(false);
  });

  it('원팀의 연봉 매칭과 하드캡·예외 발생액에도 BYC를 적용하며 같은 선수를 한 번만 옮긴다', () => {
    const { rec, orig, params, check } = setup();
    expect(check()).toMatchObject({ valid: true, bycApplied: true, originOutgoingCredit: 8 * million });
    const commit = () => applySignAndTrade({ ...params, season: '2027-28' });
    const first = commit();
    expect(first.teams.map((t) => t.hardCap)).toEqual(['1st', '1st']);
    expect(first.teams[1].finance?.tpe ?? []).toHaveLength(0);
    rec.players[0].salary = 7 * million;
    rec.payroll = payroll(rec);
    const second = commit();
    expect(second.teams.map((t) => t.hardCap)).toEqual(['1st', '2nd']);
    expect(second.teams[1].finance?.tpe).toMatchObject([{ amount: million, snt: true }]);
    const moved = second.teams.flatMap((t) => t.players);
    expect(new Set(moved.map((p) => p.id)).size).toBe(moved.length);
    const contract = moved.find((p) => p.id === second.signing.playerId)!;
    expect(contract.salarySchedule?.[0].guaranteed).toBe(12 * million);
    expect(orig.players).toHaveLength(13);
    expect(rec.players).toHaveLength(14);
    expect(orig.hardCap).toBeNull();
    expect(rec.hardCap).toBeNull();
  });

  it('발생한 TPE는 해당 연도에 쓰면 2차선, 다음 연도에 쓰면 1차선이고 초과 시 쓸 수 없다', () => {
    const { orig, rec } = setup();
    issueTpe(orig, '2027-07-15', 12 * million, '사인앤트레이드', true);
    const p = rec.players[0];
    const after = structuredClone(orig);
    recordExchange(orig, after, [], [p], cba, '2027-12-11');
    expect(after.hardCap).toBe('2nd');
    expect(book(after).hardCapReasons?.join(' ')).toContain('사인앤트레이드');
    expect(salaryMatch(orig, [], [p], cba, '2028-07-11').cap).toBe('1st');
    orig.payroll = cba.secondApron - p.salary + 1;
    expect(salaryMatch(orig, [], [p], cba, '2027-12-11').tpe).toBeUndefined();
  });

  it('올여름 서명한 선수는 사인앤트레이드의 보상으로 우회 송출할 수 없다', () => {
    const { rec, check } = setup();
    rec.players[0].contractHistory = [
      {
        type: 'fa_signing',
        season: '2027-28',
        date: '2027-07-06',
        annualSalary: 9 * million,
        teamAbbr: rec.id,
        summary: '계약',
      },
    ];
    expect(check().reasons.join(' ')).toContain('2027-12-15');
  });
  it('사인앤트레이드로 옮긴 보상 선수도 이적 이력과 새 구단 근속을 갱신한다', () => {
    const { rec, orig, params } = setup();
    const p = rec.players[0];
    p.serviceRecord = { year: 2027, total: 10, team: 5, bird: 6 };
    const trade = applySignAndTrade({ ...params, season: '2027-28' });
    const sent = trade.teams[1].players.find((v) => v.id === p.id)!;
    expect(sent.contractHistory?.[0]).toMatchObject({
      type: 'trade',
      teamAbbr: orig.abbr,
      date: '2027-07-06',
      annualSalary: p.salary,
    });
    expect(sent.serviceRecord).toEqual({ year: 2027, total: 10, team: 0, bird: 6 });
    expect(p.serviceRecord.team).toBe(5);
  });
  it('일반 FA 예외로 사인앤트레이드를 우회하거나 캠프 인원 제한을 초과할 수 없다', () => {
    const { rec, orig, params, fa, check } = setup();
    const direct = validateFaContractOffer({
      team: rec,
      fa,
      years: 1,
      firstYearSalary: cba.vetMinCapHit,
      option: 'none',
      hasNtc: false,
      exceptionUsed: 'sign_and_trade',
      freeAgents: params.freeAgents,
      cba,
      usage: createEmptyExceptionUsage(),
    });
    expect(direct.reasons.join(' ')).toContain('사인앤트레이드');
    orig.campCount = 21 - orig.players.length;
    expect(check().valid).toBe(false);
  });

  it('되돌릴 수 없는 잘못된 제안을 확정하기 전 정산 함수를 재검증한다', () => {
    const { params, proposal, orig } = setup();
    const before = structuredClone(orig);
    const sendPicks: SignAndTradeProposal['sendPicks'] = [
      { year: '2098', round: '2R', desc: '보유하지 않은 픽' },
    ];
    expect(() =>
      applySignAndTrade({ ...params, proposal: { ...proposal, sendPicks }, season: '2027-28' })
    ).toThrow('지명권');
    expect(orig).toEqual(before);
  });
  it('원구단 수락 기준은 거절 통지에도 수치로 노출하지 않는다', () => {
    const { params, fa, rec } = setup();
    fa.ovr = 92;
    Object.assign(rec.players[0], { age: 38, ovr: 62 });
    const answer = evaluateSignAndTradeAI(params);
    expect(answer.originAccepted).toBe(false);
    expect(answer.originComment).not.toMatch(/현재 가치|필요 [0-9]|점수|수락선/);
  });

  it('선수와 합의하고 원구단이 거절하면 보상 회신만 기록한다', async () => {
    const { params, proposal, fa, rec } = setup();
    const { teams, freeAgents, freeAgency } = params;
    Object.assign(fa, {
      ovr: 92,
      priorities: { money: 1, contender: 0, role: 0, loyalty: 0, label: '연봉' },
    });
    Object.assign(rec.players[0], { age: 38, ovr: 62 });
    const reply = evaluateSignAndTradeAI(params);
    expect(reply).toMatchObject({ playerAccepted: true, originAccepted: false });
    const before = useGameStore.getState();
    try {
      useGameStore.setState({
        teams,
        freeAgents,
        freeAgency,
        cba,
        seasonStartYear: 2027,
        jobs: null,
        userTeamId: rec.id,
        currentDate: freeAgency.currentDate,
        saveToSlot: vi.fn(async () => {}),
        wire: { ...before.wire, asOf: freeAgency.currentDate, cards: [] },
      });
      expect(await useGameStore.getState().submitSignAndTrade(proposal)).toBe(false);
      const s = useGameStore.getState();
      expect(s.wire.cards).toHaveLength(1);
      const card = s.wire.cards[0];
      expect(card).toMatchObject({
        scope: rec.id,
        source: 'BOS 단장',
        subject: fa.id,
        body: reply.originComment,
      });
      expect(card.counter).toBeUndefined();
      expect(card.headline).toContain('구단 회신');
      expect(s.teams).toBe(teams);
      expect(s.freeAgency).toBe(freeAgency);
    } finally {
      useGameStore.setState(before, true);
    }
  });

  it('선수 옵션을 요구하는 역제안에는 3개 보장 시즌을 남기고 거부한 조건을 비공개로 보관한다', async () => {
    const { params, proposal, fa, check } = setup();
    const { teams, freeAgents, freeAgency } = params;
    Object.assign(fa, {
      age: 30,
      askingSalary: proposal.firstYearSalary,
      priorities: {
        money: 0.25,
        contender: 0,
        role: 0,
        loyalty: 0.75,
        label: '의리',
      },
    });
    const reply = evaluateSignAndTradeAI(params);
    expect(reply.playerAccepted).toBe(false);
    expect(reply.playerComment).toContain('선수 옵션');
    expect(reply.playerComment).toContain('4년');
    expect(reply.playerComment).toContain('연평균 연봉은 희망액을 충족');
    expect(reply.counterAsk).toEqual({ years: 4, option: 'PO', firstYearSalary: 13_440_000 });
    expect(check(reply.counterAsk).valid).toBe(true);
    const previous = useGameStore.getState();
    try {
      const saveToSlot = vi.fn(async () => {});
      useGameStore.setState({
        teams,
        freeAgents,
        freeAgency,
        cba,
        seasonStartYear: 2027,
        userTeamId: proposal.receivingTeamId,
        jobs: null,
        currentDate: freeAgency.currentDate,
        wire: { ...previous.wire, asOf: freeAgency.currentDate, cards: [] },
        saveToSlot,
      });
      expect(await useGameStore.getState().submitSignAndTrade(proposal)).toBe(false);
      const state = useGameStore.getState();
      expect(state.wire.cards).toHaveLength(1);
      const card = state.wire.cards[0];
      expect(card.id).toMatch(/^snt-reply\//);
      expect(card).toMatchObject({
        scope: 'LAL',
        subject: fa.id,
        topic: 'market',
        kind: 'direct',
        counter: reply.counterAsk,
        deadline: '2027-07-11',
      });
      expect(JSON.stringify(card)).not.toMatch(/playerInterest|originAccepted|필요 점수|관심도/);
      expect(state.teams).toBe(teams);
      expect(state.freeAgents).toBe(freeAgents);
      expect(state.freeAgency).toBe(freeAgency);
      expect(state.leagueTrades).toBe(previous.leagueTrades);
      expect(saveToSlot).toHaveBeenCalledTimes(1);
    } finally {
      useGameStore.setState(previous, true);
    }
  });

  it('이직한 뒤 이전 소속팀 명의의 사인앤트레이드 제출은 합의 전 거절한다', async () => {
    const { params, proposal } = setup();
    const previous = useGameStore.getState();
    try {
      const { teams, freeAgents, freeAgency } = params;
      useGameStore.setState({
        teams,
        freeAgents,
        freeAgency,
        cba,
        seasonStartYear: 2027,
        userTeamId: 'BOS',
        jobs: null,
        currentDate: freeAgency.currentDate,
      });
      expect(await useGameStore.getState().submitSignAndTrade(proposal)).toBe(false);
      expect(useGameStore.getState().toast?.message).toContain('소속');
      expect(useGameStore.getState().teams).toBe(teams);
      expect(useGameStore.getState().freeAgents).toBe(freeAgents);
    } finally {
      useGameStore.setState(previous, true);
    }
  });
});
