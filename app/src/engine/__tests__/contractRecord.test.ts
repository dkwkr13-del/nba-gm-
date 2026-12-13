import { describe, expect, it } from 'vitest';
import raw from '../../data/leagueData.json';
import type { FreeAgencyState, FreeAgent, LeagueDataFile, Team, FaContractOffer } from '../../types/game';
import {
  changeClub,
  openingPlayer,
  earnedService,
  qualifiesForNtc,
  qualifyingOffer,
  signedService,
} from '../contractRecord';
import { contractEvidence } from '../sourceAudit';
import { decideOptions, dueOptions } from '../rookieOptions';
import { releaseQuote, salaryLines, yearsOfService, projectTeam } from '../financeBook';
import {
  advanceFreeAgencyDay,
  buildExpiringFreeAgentMeta,
  createEmptyExceptionUsage,
  evaluateFaOfferInterest,
  matchingOffer,
  validateFaContractOffer,
} from '../freeAgencyEngine';

const d = raw as unknown as LeagueDataFile;
const c = d.cba;
const team = (): Team => ({
  ...structuredClone(d.teams[0]),
  deadCap: 0,
  payroll: 0,
  players: d.teams[0].players.map(openingPlayer),
});
const agency = (day = 29): FreeAgencyState => ({
  offseasonYear: 2027,
  currentDate: '2027-07-' + day,
  moratoriumEndDate: '2027-07-06',
  closingDate: '2027-07-30',
  isMoratorium: false,
  offers: [],
  teamExceptions: {},
  completedSignings: [],
});
const sample = (): FreeAgent => ({
  id: 'f',
  name: '테스트',
  age: 24,
  ovr: 77,
  ratings: team().players[0].ratings,
  pos: 'SG',
  draft: '2024 R2 #43',
  note: '',
  serviceYears: 3,
  serviceRecord: { year: 2027, total: 3, bird: 3, team: 3 },
  expectedDeal: '2년',
  askingSalary: 8000000,
  prevTeamId: 'BOS',
  isRfa: true,
  qoSalary: 5500000,
  qoExtended: true,
  birdRights: 'full_bird',
  capHold: 8000000,
  prevSalary: 4000000,
});
describe('원자료 연봉표와 계약 경력', () => {
  it('선수 식별자를 유지하고 교차 검증한 급여와 과거 방출 비용만 조정한다', () => {
    const players = d.teams.flatMap((t) => t.players),
      current = players.map(openingPlayer);
    expect(current.map((p) => p.id)).toEqual(players.map((p) => p.id));
    const adjusted = current.filter((p, i) => p.salary !== players[i].salary);
    expect(adjusted).toHaveLength(102);
    expect(
      adjusted
        .filter((p) => !contractEvidence(p.id)?.precision?.some((v) => v.year === 2026))
        .map((p) => [p.id, p.salary])
    ).toEqual([
      ['bkn-moritz-wagner', 9000000],
      ['bkn-keon-ellis', 9000000],
      ['nyk-landry-shamet', 5490967],
      ['nyk-jose-alvarado', 4439656],
      ['nyk-mohamed-diawara', 2622139],
      ['phi-jaylen-brown', 57736350],
      ['tor-jaden-bradley', 1357763],
      ['chi-nic-claxton', 23320738],
      ['det-kevin-huerter', 9507042],
      ['mil-kyle-kuzma', 20490152],
      ['atl-luguentz-dort', 17722222],
      ['atl-dorian-finney-smith', 14196974],
      ['atl-aaron-wiggins', 9028038],
      ['cha-coby-white', 26811593],
      ['mia-bam-adebayo', 49488300],
      ['mia-tim-hardaway-jr', 6065000],
      ['orl-paolo-banchero', 41240250],
      ['orl-jonathan-isaac', 2449421],
      ['den-aaron-gordon', 31978037],
      ['min-lamelo-ball', 40770520],
      ['lal-luka-doncic', 49488300],
      ['lal-walker-kessler', 30108821],
      ['phx-dillon-brooks', 20992727],
      ['hou-tari-eason', 14053356],
      ['mem-quinten-post', 9000000],
      ['nop-saddiq-bey', 6557080],
    ]);
    const known = current.filter((p) => p.salarySchedule);
    expect(known).toHaveLength(433);
    for (const p of known) {
      const rows = salaryLines(p, 2026);
      expect(rows[0].salary).toEqual(p.salary);
      expect(rows.every((v, i) => v.year === 2026 + i && v.salary >= v.guaranteed && v.guaranteed >= 0)).toBe(
        true
      );
    }
    const tatum = current.find((p) => p.name === 'Jayson Tatum')!;
    expect(salaryLines(tatum, 2026)[1].salary).toBe(62786682);
    expect(salaryLines(tatum, 2026)[3].option).toBe('PO');
    expect(yearsOfService(tatum, 2026)).toBe(9);
    const fallback = current.find((p) => p.name === 'Scottie Barnes')!;
    expect(fallback.contractEndYear).toBe(2030);
    expect(salaryLines(fallback, 2026)[1].salary).toBe(44847630);
    const without = { ...fallback, salarySchedule: undefined };
    expect(salaryLines(without, 2026)[1].source).toBe('estimated');
  });
  it('부분 보장이 개막일·1월 10일에 발효되며 방출 원가와 연도별 전망이 일치한다', () => {
    const t = team(),
      p = t.players.find((p) => p.name === 'Neemias Queta')!;
    const hold = salaryLines(p, 2026)[0];
    expect(hold.vest).toBe('2026-10-20');
    const before = releaseQuote(p, 2026, false, 0, '2026-10-19');
    const after = releaseQuote(p, 2026, false, 0, '2026-10-20');
    expect(after.total - before.total).toBe(p.salary - 1333972);
    expect(projectTeam(t, 2026, c, 1, '2026-10-20')[0].rows.find((r) => r.p.id === p.id)?.guaranteed).toBe(
      p.salary
    );
    const other = d.teams
      .flatMap((t) => t.players)
      .map(openingPlayer)
      .find((p) => p.name === 'Michael Porter Jr.')!;
    expect(salaryLines(other, 2026, '2027-01-09')[0].guaranteed).toBe(12000000);
    expect(releaseQuote(other, 2026, false, 0, '2027-01-10').total).toBe(other.salary);
  });
  it('신인 옵션 행사로 보장액이 바뀌고 연봉은 실제 행사가를 쓴다', () => {
    const t = team(),
      list = dueOptions(t, 2027);
    const pick = list.find((v) => v.player.name.includes('Hugo'))!;
    expect(pick.option.salary).toBe(3062640);
    const updated = decideOptions([t], 2027, c, t.id, { [pick.player.id]: 'exercise' }, true)[0];
    expect(salaryLines(updated.players.find((p) => p.id === pick.player.id)!, 2026)[1]).toMatchObject({
      guaranteed: 3062640,
      decided: 'exercise',
    });
    expect(salaryLines(pick.player, 2026)[1].guaranteed).toBe(0);
  });
  it('트레이드는 버드 경력을 보존하며, 이적 및 권리 포기가 새 계약의 경력 계산을 분리한다', () => {
    const p = team().players[0],
      old = p.serviceRecord!;
    changeClub(p, 2027);
    expect(p.serviceRecord).toMatchObject({ team: 0, bird: old.bird + 1, total: 10 });
    expect(earnedService(p, 2028, 11).team).toBe(1);
    const f = sample();
    f.serviceRecord = { year: 2027, total: 8, bird: 4, team: 4 };
    expect(qualifiesForNtc(f, 'BOS')).toBe(true);
    expect(qualifiesForNtc(f, 'DET')).toBe(false);
    expect(signedService(f, 'DET', 2027)).toMatchObject({ team: 0, bird: 0, total: 8 });
    expect(signedService({ ...f, renounced: true }, 'BOS', 2027)).toMatchObject({
      team: 4,
      bird: 0,
      total: 8,
    });
  });
});
describe('퀄리파잉 오퍼와 단기 계약', () => {
  it('1·30순위의 QO는 직전 연봉의 140·160%이고 저연차는 135%를 적용한다', () => {
    const p = { ...team().players[1], draft: '2023 R1 #1', salary: 5000000 };
    expect(qualifyingOffer(p, true, c)).toBe(7000000);
    expect(qualifyingOffer({ ...p, draft: '2023 R1 #30' }, true, c)).toBe(8000000);
    expect(qualifyingOffer({ ...p, draft: '2024 UDFA' }, false, c)).toBe(6750000);
  });
  it('시장 마감일 미계약 RFA가 QO를 받으면 1년 보장으로 남고 다음 해 다시 RFA가 되지 않는다', () => {
    const t = team(),
      f = sample();
    t.players = [];
    const next = advanceFreeAgencyDay({
      teams: [t],
      freeAgents: [f],
      freeAgency: agency(),
      userTeamId: t.id,
      cba: c,
    });
    expect(next.freeAgents).toHaveLength(0);
    const p = next.teams[0].players[0];
    expect(p).toMatchObject({ contractEndYear: 2028, salary: f.qoSalary });
    expect(p.contract).toContain('QO');
    expect(buildExpiringFreeAgentMeta({ ...p, serviceYears: 3 }, t.id, c).isRfa).toBe(false);
    const no = advanceFreeAgencyDay({
      teams: [t],
      freeAgents: [{ ...f, qoExtended: false, isRfa: false }],
      freeAgency: agency(),
      userTeamId: t.id,
      cba: c,
    });
    expect(no.teams[0].players).toHaveLength(0);
  });
  it('RFA 매칭 시 실제 보유한 수단으로 검증하고 하드캡을 우회하지 않는다', () => {
    const f = { ...sample(), birdRights: 'non_bird' as const },
      t = team();
    t.players = [];
    const off: FaContractOffer = {
      id: 'test',
      faId: f.id,
      teamId: 'LAL',
      teamAbbr: 'LAL',
      firstYearSalary: 16000000,
      annualRaisePct: 0.05,
      years: 3,
      totalValue: 50400000,
      exceptionUsed: 'cap_space',
      option: 'none',
      hasNtc: false,
      submittedDate: '2027-07-06',
      status: 'offer_sheet_rfa',
      interestScore: 90,
    };
    const approved = matchingOffer(t, f, off, [f], c, agency());
    expect(approved).toMatchObject({
      teamId: t.id,
      exceptionUsed: 'cap_space',
      firstYearSalary: 16000000,
      totalValue: 50400000,
    });
    t.hardCap = '1st';
    t.deadCap = c.firstApron;
    expect(matchingOffer(t, f, off, [f], c, agency())).toBeUndefined();
  });
  it('4년차 이후 투웨이 계약과 금액을 변경한 QO를 거절한다', () => {
    const t = team();
    t.players = [];
    const f = sample(),
      params = {
        team: t,
        fa: f,
        years: 1,
        option: 'none' as const,
        hasNtc: false,
        freeAgents: [f],
        cba: c,
        usage: createEmptyExceptionUsage(),
      };
    expect(
      validateFaContractOffer({ ...params, exceptionUsed: 'qualifying', firstYearSalary: f.qoSalary! + 55 })
        .valid
    ).toBe(false);
    f.serviceRecord!.total = 4;
    expect(
      validateFaContractOffer({ ...params, exceptionUsed: 'two_way', firstYearSalary: c.twoWaySalary }).valid
    ).toBe(false);
  });
  it('단기 재도전 금액은 명시된 기간·무옵션에서만 작동한다', () => {
    const f = {
      ...sample(),
      ovr: 93,
      age: 30,
      isRfa: false,
      askingSalary: 45000000,
      shortMarket: { ask: 20000000, years: 1 },
    };
    const input = {
      team: team(),
      fa: f,
      years: 1,
      option: 'none' as const,
      firstYearSalary: 20000000,
      annualRaisePct: 0,
      hasNtc: false,
      competingOffers: [],
      cba: c,
    };
    expect(evaluateFaOfferInterest(input).verdict).toBe('accept_ready');
    expect(evaluateFaOfferInterest({ ...input, years: 4 }).verdict).not.toBe('accept_ready');
  });
});
