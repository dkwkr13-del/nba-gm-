import { describe, expect, it } from 'vitest';
import raw from '../../data/leagueData.json';
import type { ContractHistoryEntry, LeagueDataFile, Player, Team } from '../../types/game';
import { openingPlayer } from '../contractRecord';
import { salarySchedule, payroll } from '../financeBook';
import { salaryMatch } from '../exchange';
import {
  incomingValue,
  outgoingValue,
  tradeRestriction,
  tradeWindow,
  qualifyingWindow,
  signingOverCap,
  extensionLock,
  hasConsentRight,
  proratedCredit,
} from '../tradeRules';
import { validateMultiTeamTradeCBA, recordPlayerMove } from '../tradeEngine';
import { generateTradeBlock } from '../aiTradeEngine';
const league = raw as unknown as LeagueDataFile,
  { cba } = league,
  M = 1_000_000;
const all = league.teams.flatMap((t) => t.players);
function player(salary = 8 * M) {
  const p = structuredClone(all[0]);
  return {
    ...p,
    contract: '3yr',
    salary,
    contractEndYear: 2029,
    isExpiring: false,
    isTwoWay: false,
    rookieMeta: undefined,
    salarySchedule: salarySchedule(2026, 3, salary, 0),
    contractHistory: [],
  } as Player;
}
function entry(type: ContractHistoryEntry['type'], date: string, year = 2026): ContractHistoryEntry {
  return {
    type,
    date,
    season: year + '-' + String(year + 1).slice(2),
    annualSalary: 8 * M,
    summary: '계약',
    teamAbbr: 'BOS',
  };
}
function club(id: string) {
  const t = structuredClone(league.teams.find((t) => t.id === id)!) as Team;
  t.players = Array.from({ length: 14 }, (_, i) => ({
    ...player(i ? 13 * M : 8 * M),
    id: id + i,
    name: id + i,
    ovr: 83,
    age: 29,
  }));
  t.deadCap = 0;
  t.payroll = payroll(t);
  t.hardCap = null;
  return t;
}
describe('계약별 거래일과 인정 연봉', () => {
  it('개막 자료의 실제 서명일과 지명·투웨이·연장의 유형을 구별한다', () => {
    const robot = openingPlayer(all.find((p) => p.id === 'bos-mitchell-robinson')!);
    const rookie = openingPlayer(all.find((p) => p.id === 'bos-chris-cenac-jr')!);
    expect(tradeWindow(robot)).toMatchObject({ date: '2026-07-06', until: '2026-12-15' });
    expect(tradeRestriction(robot, '2026-12-14')).toContain('2026-12-15');
    expect(tradeRestriction(robot, '2026-12-15')).toBeUndefined();
    expect(tradeWindow(rookie)).toMatchObject({ date: '2026-07-05', until: '2026-08-04' });
    expect(tradeRestriction(rookie, '2026-10-01')).toBeUndefined();
    const late = openingPlayer(all.find((p) => p.id === 'uta-cam-thomas')!);
    expect(tradeWindow(late)).toMatchObject({ date: '2026-11-30', until: '2027-02-28' });
    // 10월 1일 가져오기 이력은 서명일이 아니다.
    const old = player();
    old.contractHistory = [entry('initial', '2026-10-01')];
    expect(tradeWindow(old)).toBeUndefined();
  });
  it('투웨이와 드래프트 계약은 30일, 전환과 일반 FA는 나중에 오는 기한을 쓴다', () => {
    const p = player();
    p.isTwoWay = true;
    p.contractHistory = [entry('fa_signing', '2026-09-19')];
    expect(tradeRestriction(p, '2026-10-18')).toContain('2026-10-19');
    expect(tradeRestriction(p, '2026-10-19')).toBeUndefined();
    p.isTwoWay = false;
    p.contractHistory.unshift(entry('conversion', '2026-11-30'));
    expect(tradeRestriction(p, '2027-02-27')).toContain('2027-02-28');
    expect(tradeRestriction(p, '2027-02-28')).toBeUndefined();
    p.contractHistory = [entry('sign_and_trade', '2026-07-06')];
    expect(tradeRestriction(p, '2026-12-13')).toContain('2026-12-15');
    p.contractHistory = [entry('fa_signing', '2026-06-30')];
    expect(tradeRestriction(p, '2026-07-06')).toContain('2026-12-15');
  });
  it('자팀 버드 재계약은 120% 초과·캡 초과·최저액 초과를 모두 충족할 때만 1월까지 묶인다', () => {
    const fa = {
      ...league.freeAgents[0],
      prevTeamId: 'BOS',
      birdRights: 'early_bird' as const,
      prevSalary: 8 * M,
      renounced: false,
    };
    const check = (salary: number, over = true) =>
      qualifyingWindow(fa, 'BOS', salary, 2, 'none', 'early_bird', over, cba);
    const t = club('BOS');
    t.payroll = cba.salaryCap - 10 * M;
    fa.capHold = 30 * M;
    const other = { ...fa, id: 'other', capHold: 1 };
    expect(signingOverCap(t, [fa], fa, 10 * M, cba)).toBe(false);
    expect(signingOverCap(t, [fa, other], fa, 10 * M, cba)).toBe(true);
    expect(signingOverCap(t, [fa, { ...other, renounced: true }], fa, 10 * M, cba)).toBe(false);
    expect(check(9_600_000).lock).toBeUndefined();
    expect(check(9_600_001).lock).toBe('bird');
    expect(check(9_600_001, false).lock).toBeUndefined();
    const p = player();
    p.contractHistory = [{ ...entry('fa_signing', '2026-07-06'), ...check(10 * M) }];
    expect(tradeRestriction(p, '2027-01-14')).toContain('2027-01-15');
    expect(tradeRestriction(p, '2027-01-15')).toBeUndefined();
    fa.prevSalary = 1;
    expect(check(cba.vetMinCapHit).lock).toBeUndefined();
  });
  it('1년 버드 재계약 동의권은 양도 시 버드 연차만 초기화한다', () => {
    const fa = {
      ...league.freeAgents[0],
      prevTeamId: 'BOS',
      birdRights: 'full_bird' as const,
      prevSalary: 8 * M,
      renounced: false,
    };
    const p = player();
    const special = qualifyingWindow(fa, 'BOS', 8 * M, 2, 'PO', 'full_bird', true, cba);
    p.serviceRecord = { year: 2026, team: 5, bird: 6, total: 11 };
    p.salarySchedule = salarySchedule(2026, 2, 8 * M, 0, 'PO');
    p.contractHistory = [{ ...entry('fa_signing', '2026-07-06'), ...special }];
    expect(hasConsentRight(p, 2026)).toBe(true);
    const copy = structuredClone(p);
    copy.salarySchedule![1].decided = 'exercise';
    expect(hasConsentRight(copy, 2026)).toBe(false);
    recordPlayerMove(club('BOS'), club('LAL'), p, '2027-01-30', '2026-27');
    expect(p.serviceRecord).toEqual({ year: 2026, team: 0, bird: 0, total: 11 });
    expect(hasConsentRight(p, 2026)).toBe(true);
  });
  it('장기 베테랑 연장 6개월과 지정 베테랑 연장 1년을 구별한다', () => {
    const p = player(30 * M);
    const test = (count: number, amount: number, raise: number) =>
      extensionLock(false, false, count, amount, 30 * M, raise, cba);
    expect(test(4, 36 * M, 0.05)).toBeUndefined();
    expect(test(5, 30 * M, 0.05)).toBe('extension');
    expect(test(4, 36 * M + 1, 0.05)).toBe('extension');
    expect(test(4, 30 * M, 0.08)).toBe('extension');
    expect(extensionLock(true, false, 6, 40 * M, 8 * M, 0.08, cba)).toBeUndefined();
    p.contractHistory = [{ ...entry('extension', '2026-08-31'), lock: 'extension' }];
    expect(tradeRestriction(p, '2026-12-18')).toContain('2027-02-28');
    p.contractHistory[0].lock = 'designated';
    expect(tradeRestriction(p, '2026-12-18')).toContain('2027-08-31');
  });
  it('협약의 800만 달러 예시와 1월 8일, 6월 보장액을 검산한다', () => {
    const p = player();
    for (const row of p.salarySchedule!) row.guaranteed = M;
    expect(outgoingValue(p, '2026-10-19')).toBe(M);
    expect(proratedCredit(p.salarySchedule![0], 0.25)).toBe(2 * M);
    expect(outgoingValue(p, '2027-01-07')).toBeLessThan(8 * M);
    expect(outgoingValue(p, '2027-01-08')).toBe(8 * M);
    expect(outgoingValue(p, '2027-04-11')).toBe(8 * M);
    expect(outgoingValue(p, '2027-04-12')).toBe(M);
    p.salarySchedule![1].likely = 500000;
    expect(outgoingValue(p, '2027-06-25')).toBe(1_500_000);
    const match = salaryMatch(club('BOS'), [p], [], cba, '2027-06-25');
    expect(match.issued).toBe(1_500_000);
    expect(match.postApron).toBe(match.preApron - 8 * M);
  });
  it('신인 연장 평균은 영입 구단의 매칭액만 바꾸고 송출과 실급여는 직전 액수를 쓴다', () => {
    const p = player();
    p.renewedRookie = 2026;
    p.salarySchedule = [...salarySchedule(2026, 1, 8 * M, 0), ...salarySchedule(2027, 4, 28 * M, 0)];
    expect(incomingValue(p, 2026, cba)).toBe(24 * M);
    expect(outgoingValue(p, '2026-12-15')).toBe(8 * M);
    const t = club('BOS');
    const normal = player(14 * M);
    const take = salaryMatch(t, [normal], [p], cba, '2026-12-15');
    expect(take.matchIn).toBe(24 * M);
    expect(take.matchIn).toBeGreaterThan(take.maxIn);
    expect(take.postApron).toBe(take.preApron - 6 * M);
    expect(salaryMatch(t, [p], [normal], cba, '2026-12-15').matchOut).toBe(8 * M);
    const high = openingPlayer(all.find((pl) => pl.id === 'sas-victor-wembanyama')!);
    expect(incomingValue(high, 2026, cba)).toBeGreaterThan(high.salary);
    // 16,868,246과 동결 규정상 첫해 43,096,061부터 8%씩 올린 5개 연도의 산술평균.
    expect(incomingValue(high, 2026, cba)).toBe(44_470_900);
  });
  it('다자 거래와 AI 매물 목록은 동일한 거래일을 적용한다', () => {
    const t = club('BOS'),
      d = club('LAL');
    const p = t.players[0],
      q = d.players[0];
    p.contractHistory = [entry('fa_signing', '2026-07-06')];
    const a = {
      teamIds: [t.id, d.id],
      playerTransfers: [
        { playerId: p.id, fromTeamId: t.id, toTeamId: d.id },
        { playerId: q.id, fromTeamId: d.id, toTeamId: t.id },
      ],
      pickTransfers: [],
    };
    const check = (date: string) =>
      validateMultiTeamTradeCBA(
        new Map([
          [t.id, t],
          [d.id, d],
        ]),
        a,
        cba,
        date,
        2026
      );
    expect(check('2026-10-20').reasons.join(' ')).toContain('2026-12-15');
    expect(check('2026-12-15').reasons).toEqual([]);
    t.losses = 30;
    t.wins = 1;
    expect(generateTradeBlock([t, d], d.id, '2026-10-28').some((o) => o.player.id === p.id)).toBe(false);
    expect(generateTradeBlock([t, d], d.id, '2026-12-20').some((o) => o.player.id === p.id)).toBe(true);
  });
});
