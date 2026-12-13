import { describe, expect, it } from 'vitest';
import raw from '../../data/leagueData.json';
import type { DraftNightTradeProposal, LeagueDataFile, Team } from '../../types/game';
import { apronPreview } from '../capPreview';
import { applyDraftNightTrade, validateDraftNightTrade } from '../draftTradeEngine';
import { issueTpe, recordExchange, salaryMatch } from '../exchange';
import { book, nextBook, payroll, projectedCba, projectTeam, salarySchedule } from '../financeBook';
import { createEmptyExceptionUsage, outstandingQo } from '../freeAgencyEngine';
import {
  getRookieScaleSalary,
  getSecondRoundSalary,
  rolloverToNextSeason,
  runDraftLottery,
} from '../offseasonEngine';

const league = raw as unknown as LeagueDataFile;
const { cba } = league;
const M = 1_000_000;
const june = '2027-06-25';

function makeTeam(id: string, first = 9) {
  const t = structuredClone(league.teams.find((t) => t.id === id)!);
  t.players = t.players
    .filter((p) => !p.isTwoWay)
    .slice(0, 14)
    .map((p, i) => {
      const salary = (i ? 13 : first) * M;
      return {
        ...p,
        age: 24,
        contract: '3yr',
        contractEndYear: 2029,
        isExpiring: false,
        salary,
        salarySchedule: salarySchedule(2026, 3, salary, 0),
      };
    });
  t.finance = { ...book(t), year: 2026 };
  t.hardCap = null;
  t.deadCap = 0;
  t.payroll = payroll(t);
  return t;
}
function setup() {
  const rec = makeTeam('LAL');
  const orig = makeTeam('BOS', 12);
  const teams = [rec, orig];
  const offseason = runDraftLottery(structuredClone(league.teams), 2027, league.draft2027);
  for (const s of offseason.pickSlots)
    s.ownerTeamId = s.pickNumber === 1 ? orig.id : s.pickNumber === 35 ? rec.id : 'ATL';
  const proposal: DraftNightTradeProposal = {
    partnerTeamId: orig.id,
    userGivePickNumbers: [35],
    partnerGivePickNumbers: [1],
    userGivePlayerIds: [rec.players[0].id],
    partnerGivePlayerIds: [orig.players[0].id],
    userGiveFuturePicks: [],
    partnerGiveFuturePicks: [],
  };
  const params = { teams, userTeamId: rec.id, offseason, proposal, cba, seasonStartYear: 2026 };
  return {
    rec,
    orig,
    offseason,
    proposal,
    check: () => validateDraftNightTrade(params),
    commit: () => applyDraftNightTrade({ ...params, season: '2026-27', date: june }).teams[0],
  };
}
function setCarry(t: Team, level: '1st' | '2nd' = '1st') {
  t.finance = { ...book(t), followingCap: { year: 2027, level, reasons: ['드래프트 매칭'] } };
}

describe('정규시즌 경계의 트레이드 예외권과 여름 하드캡', () => {
  it('정규시즌 마지막 날과 그 다음 날을 구분하고, 6월 발행 권리는 7월에도 유지한다', () => {
    const { rec, orig } = setup();
    const p = orig.players[0];
    issueTpe(rec, '2027-02-01', 12 * M, '마감일');
    expect(salaryMatch(rec, [], [p], cba, '2027-04-11').cap).toBeNull();
    expect(salaryMatch(rec, [], [p], cba, '2027-04-12').cap).toBe('1st');
    rec.finance!.tpe = [];
    issueTpe(rec, june, 12 * M, '드래프트');
    expect(salaryMatch(rec, [], [p], cba, '2027-07-01').cap).toBeNull();
    expect(salaryMatch(rec, [], [p], cba, '2028-04-11').cap).toBeNull();
    expect(salaryMatch(rec, [], [p], cba, '2028-04-12').cap).toBe('1st');
    expect(salaryMatch(rec, [], [p], cba, '2028-06-26').tpe).toBeUndefined();
  });
  it('납세 MLE 이후 확장 매칭·지난 시즌 TPE는 거절하고 허용된 예외권은 사용할 수 있다', () => {
    const { rec, orig } = setup();
    const p = orig.players[0];
    rec.finance!.usage = { ...createEmptyExceptionUsage(), taxMleUsed: M };
    issueTpe(rec, '2027-01-04', 12 * M, '지난 시즌');
    const match = () => salaryMatch(rec, [rec.players[0]], [p], cba, june);
    expect(match().err).toContain('납세 MLE');
    expect(salaryMatch(rec, [], [p], cba, june).tpe).toBeUndefined();
    issueTpe(rec, '2027-06-21', 12 * M, '지난 거래');
    expect(match().err).toBeUndefined();
    expect(match().tpe?.source).toBe('지난 거래');
    expect(match().cap).toBeNull();
  });
  it('드래프트 때 새로 발동한 한도만 이월하며 1년 뒤에는 사라진다', () => {
    const { rec, orig, check, commit } = setup();
    expect(check().reasons).toEqual([]);
    const next = commit();
    expect(next.hardCap).toBe('1st');
    expect(next.finance?.followingCap).toMatchObject({ year: 2027, level: '1st' });
    expect(rec.finance?.followingCap).toBeUndefined();
    const after = JSON.parse(JSON.stringify(next)) as Team;
    expect(apronPreview(after, projectTeam(after, 2026, cba)[1], [], 0).hard).toBe('1st');
    const july = { ...after, ...nextBook(after, 2027) };
    expect(july.hardCap).toBe('1st');
    expect(july.finance?.followingCap).toBeUndefined();
    expect(july.finance?.hardCapReasons?.join(' ')).toContain('이월');
    expect(nextBook(july, 2028).hardCap).toBeNull();
    orig.hardCap = '1st';
    orig.finance!.hardCapReasons = ['비납세 MLE'];
    const merged = structuredClone(orig);
    recordExchange(
      orig,
      merged,
      orig.players.slice(0, 2),
      [{ ...rec.players[1], salary: 20 * M }],
      cba,
      june
    );
    expect(merged.hardCap).toBe('1st');
    expect(nextBook(merged, 2027).hardCap).toBe('2nd');
    expect(nextBook(merged, 2027).finance?.hardCapReasons?.join(' ')).not.toContain('MLE');
    setCarry(orig);
    recordExchange(orig, orig, orig.players.slice(0, 2), [{ ...rec.players[1], salary: 20 * M }], cba, june);
    expect(nextBook(orig, 2027).hardCap).toBe('1st');
  });
  it('정규시즌 중 또는 7월에 쓴 확장 매칭은 그 시즌에만 적용한다', () => {
    const { rec, orig } = setup();
    for (const date of ['2027-04-11', '2027-07-01']) {
      const after = structuredClone(rec);
      recordExchange(rec, after, [rec.players[0]], [orig.players[0]], cba, date);
      expect(after.hardCap).toBe('1st');
      expect(after.finance?.followingCap).toBeUndefined();
    }
  });
  it('옵션·수상 인상분·보너스·방출비와 거래 후 지명 순번으로 계산하며 동결 한도 1달러 초과부터 거절한다', () => {
    const { rec, orig, check } = setup();
    const p = orig.players[0],
      y = rec.players[2].salarySchedule![1];
    p.awardEscalator = 2027;
    y.option = 'PO';
    y.unlikely = 1_000_000;
    rec.finance!.charges = [
      {
        id: '1',
        playerId: 'dead',
        name: '방출',
        start: 2026,
        amounts: [0, 2 * M],
        stretched: false,
        reason: '방출',
      },
    ];
    const scheduled = 13 * 13 * M + Math.round(12 * M * 1.2) + 3 * M;
    const pending = getRookieScaleSalary(1);
    rec.players[1].salarySchedule![1].salary += cba.firstApron - scheduled - pending;
    expect(check().reasons).toEqual([]);
    expect(check().nextAprons?.[0]).toMatchObject({
      team: 'LAL',
      level: '1st',
      limit: cba.firstApron,
      year: 2027,
      pending,
      total: cba.firstApron,
    });
    y.unlikely++;
    expect(check().reasons.join(' ')).toContain('2027');
    y.decided = 'decline';
    expect(check().reasons).toEqual([]);
    expect(projectedCba(cba).firstApron).toBeGreaterThan(cba.firstApron);
  });
  it('미결 옵션·만료·당일 서명 신인을 송출할 수 없고 확정 행사한 옵션은 재평가한다', () => {
    const { orig, check } = setup(),
      p = orig.players[0];
    p.contractEndYear = 2027;
    expect(check().reasons.join(' ')).toContain('계약 만료');
    p.contractEndYear = 2028;
    const option = p.salarySchedule![1];
    option.option = 'PO';
    expect(check().reasons.join(' ')).toContain('옵션');
    option.decided = 'exercise';
    expect(check().reasons).toEqual([]);
    p.contractHistory = [
      {
        type: 'draft',
        season: '2027-28',
        teamAbbr: orig.id,
        date: june,
        annualSalary: p.salary,
        summary: '신인 계약',
      },
    ];
    expect(check().reasons.join(' ')).toContain('2027-07-25');
  });
  it('이월 후 선수 없는 후속 픽 교환도 검증하고 이미 지명한 신인과 투웨이는 중복 산입하지 않는다', () => {
    const { rec, offseason, proposal, check } = setup();
    setCarry(rec);
    proposal.userGivePlayerIds = [];
    proposal.partnerGivePlayerIds = [];
    rec.players[1].salarySchedule![1].salary += 20 * M;
    expect(check().reasons.join(' ')).toContain('2027');
    offseason.currentPickIdx = 1;
    proposal.partnerGivePickNumbers = [33];
    offseason.pickSlots[32].ownerTeamId = 'BOS';
    const p = rec.players[0];
    rec.players.push({ ...p, id: 'tw', isTwoWay: true });
    expect(check().nextAprons?.[0]).toMatchObject({
      pending: getSecondRoundSalary(33, cba),
      total: 198 * M + getSecondRoundSalary(33, cba),
    });
    expect(check().valid).toBe(true);
  });
  it('드래프트 거래는 직전 시즌 경력과 버드권을 보존하되 새 구단 근속은 0부터 계산한다', () => {
    const { orig, commit } = setup();
    const p = orig.players[0];
    p.serviceRecord = { year: 2026, total: 7, bird: 4, team: 4 };
    p.gLeagueAssigned = true;
    const after = commit();
    const moved = after.players.find((v) => v.id === p.id)!;
    expect(moved.contractHistory?.[0]).toMatchObject({
      teamAbbr: 'LAL',
      date: june,
      type: 'trade',
      annualSalary: p.salary,
    });
    expect(moved.serviceRecord).toEqual({ year: 2027, total: 8, bird: 5, team: 0 });
    expect(moved.gLeagueAssigned).toBe(false);
    const july = rolloverToNextSeason([after], [], cba, 2027).teams[0];
    expect(july.players.find((v) => v.id === p.id)?.serviceRecord).toEqual(moved.serviceRecord);
    expect(p.gLeagueAssigned).toBe(true);
  });
  it('당일 입단한 신인의 급여는 이번 연봉 매칭액에 들어가지 않는다', () => {
    const { rec, orig, check } = setup();
    const p = rec.players[0];
    // 지명 시점에 표시되는 로스터 급여에는 이미 들어가 있다.
    p.rookieMeta = { draftYear: 2027, draftPick: 1 } as typeof p.rookieMeta;
    const result = salaryMatch(rec, [p], [orig.players[0]], cba, june);
    expect(result.preApron).toBe(rec.payroll - p.salary);
    expect(result.maxIn).toBe(0);
    expect(check().valid).toBe(false);
  });
  it('같은 선수를 두 번 보내 매칭과 다음 시즌 급여를 속이지 못한다', () => {
    const { proposal, check, commit } = setup();
    proposal.userGivePlayerIds.push(proposal.userGivePlayerIds[0]);
    expect(check().reasons.join(' ')).toContain('중복');
    expect(commit).toThrow('중복');
  });
  it('7월 자동 QO는 이월 한도와 필요한 충원액을 보존한다', () => {
    const { rec } = setup();
    setCarry(rec);
    const expired = rec.players[0];
    Object.assign(expired, { age: 23, contract: '4yr RS', salary: 30 * M, contractEndYear: 2027 });
    rec.players[1].salarySchedule![1].salary += 35 * M;
    const r = rolloverToNextSeason([rec], [], cba, 2027);
    expect(r.teams[0].hardCap).toBe('1st');
    expect(r.freeAgents[0]).toMatchObject({ isRfa: false, qoExtended: false });
    expect(r.freeAgents[0].qoSalary).toBeGreaterThan(0);
    expect(outstandingQo(r.teams[0], r.freeAgents)).toBe(0);
    expect(r.freeAgents[0].note).toContain('하드캡');
  });
});
