import { describe, expect, it } from 'vitest';
import data from '../../data/leagueData.json';
import type {
  Team,
  Player,
  FreeAgent,
  PlayerBoxLine,
  LeagueDataFile,
  PlayerSeasonStats,
} from '../../types/game';
import { openingPlayer } from '../contractRecord';
import { payroll, projectedCba, releaseQuote } from '../financeBook';
import { operatingStatement } from '../fiscal';
import { arrangeOpening, openingChoices } from '../openingRoster';
import { makeBidRoom } from '../aiFinance';
import {
  convertTwoWay,
  groupLeft,
  standardTerms,
  trackTwoWays,
  twoWayPay,
  fillTwoWay,
  twoWayCandidate,
  manageTwoWays,
  targetSize,
} from '../twoWaySeason';
import { getAvailableRotation } from '../rotation';
import { affiliateDay, affiliateRange, affiliateIndex, scheduleSize } from '../affiliate';
import { addDaysIso } from '../../utils/format';
import { applyPostGameFatigueAndMedical } from '../medicalEngine';

const raw = data as unknown as LeagueDataFile,
  c = raw.cba;
const team = (id = 'BOS') => {
  const t = structuredClone(raw.teams.find((t) => t.id === id)!);
  t.players = t.players.map((p) => ({ ...openingPlayer(p), injury: null }));
  t.wins = 0;
  t.losses = 0;
  return t;
};
const tw = (t: Team) => t.players.filter((p) => p.isTwoWay);
const size = (t: Team) => t.players.length - tw(t).length;
const line = (p: Player, n = 3) => ({ playerId: p.id, min: n }) as PlayerBoxLine;
function free(id = 'available', ovr = 69): FreeAgent {
  return {
    id,
    careerId: id,
    ovr,
    age: 22,
    name: id,
    ratings: team().players[0].ratings,
    serviceYears: 1,
    pos: 'PG',
    draft: '2025',
    askingSalary: c.vetMinCapHit,
    expectedDeal: '1년',
    note: '',
  };
}
describe('개막 정원 및 투웨이 계약', () => {
  it('시작 명단은 보존하고 사용자 선택을 반영해 30팀 모두 14~15명으로 만든다', () => {
    const original = structuredClone(raw.teams);
    const waived: FreeAgent[] = [];
    for (const { id } of raw.teams) {
      const t = team(id),
        options = openingChoices(t),
        pick = options?.players.at(-1);
      const old = payroll(t);
      arrangeOpening(t, waived, c, pick?.id);
      expect([14, 15]).toContain(size(t));
      expect(t.payroll).toBe(payroll(t));
      if (t.hardCap)
        expect(t.payroll).toBeLessThanOrEqual(t.hardCap === '1st' ? c.firstApron : c.secondApron);
      if (id === 'MIN' || id === 'PHX') expect(t.hardCap).toBe('2nd');
      if (options?.excess) {
        expect(t.players.some((v) => v.id === pick!.id)).toBe(false);
        expect(payroll(t)).toBe(
          old - pick!.salary + (releaseQuote(pick!, 2026, false, 0, '2026-10-01').amounts[0] ?? 0)
        );
      } else if (pick) {
        expect(t.players.find((v) => v.id === pick.id)?.isTwoWay).toBe(false);
        expect(payroll(t)).toBe(old + c.vetMinCapHit);
      } else expect(payroll(t)).toBe(old);
      expect(openingChoices(t)).toBeUndefined();
    }
    expect(waived).toHaveLength(1);
    expect(raw.teams).toEqual(original);
  });
  it('50경기와 정규 15명 미만인 날의 90경기를 별개로 관리하고 플레이오프에서는 제외한다', () => {
    const t = team();
    t.players = [...t.players.slice(0, 6), ...tw(t)];
    const [a, b, z] = tw(t);
    a.twoWayGames = 50;
    b.twoWayGames = 49;
    t.twoWayUsage = { year: 2026, used: 89, added: [], converted: [] };
    const available = (po = false) => getAvailableRotation(t, false, po).filter((v) => v.isTwoWay);
    expect(groupLeft(t)).toBe(1);
    expect(available()).toEqual([b]);
    trackTwoWays(t, [line(b), line(z, 0)], 2026);
    expect(b.twoWayGames).toBe(50);
    expect(t.twoWayUsage.used).toBe(90);
    expect(available()).toEqual([]);
    expect(getAvailableRotation(t, false, false, '', false, true).filter((v) => v.isTwoWay)).toHaveLength(3);
    t.players = [...team('BKN').players.filter((p) => !p.isTwoWay), a, b, z];
    t.minutePlan = { [z.id]: 15 };
    expect(available()).toEqual([z]);
    expect(available(true)).toEqual([]);
    trackTwoWays(t, [line(z)], 2026);
    expect(t.twoWayUsage.used).toBe(90);
    trackTwoWays(t, [], 2027);
    expect(t.twoWayUsage).toEqual({ year: 2027, used: 0, added: [], converted: [] });
  });
  it('전환일에 투웨이 급여를 정지하고 일할 정규 계약과 2년차 최저연봉을 구분한다', () => {
    const t = team(),
      p = tw(t)[0],
      date = '2027-02-22';
    const before = operatingStatement(t, 2026, c).costs.twoWay;
    const full = standardTerms(t, p, c, 2026, '2026-10-02');
    const quote = standardTerms(t, p, c, 2026, date);
    expect(full.salary).toBe(c.vetMinCapHit);
    expect(quote.salary).toBeLessThan(c.vetMinCapHit / 2);
    expect(standardTerms(t, p, c, 2026, '2027-04-11').salary).toBeGreaterThan(0);
    expect(standardTerms(t, p, c, 2026, '2027-04-12').blocked).toContain('종료');
    expect(convertTwoWay(t, p.id, c, 2026, date, 2)).toBeUndefined();
    expect(t.payroll).toBe(quote.cost);
    expect(operatingStatement(t, 2026, c).costs.twoWay).toBe(before - twoWayPay(c, 2026, date));
    expect(p.salarySchedule!.map((v) => v.salary)).toEqual([quote.salary, projectedCba(c).vetMinCapHit]);
    expect(p.contractEndYear).toBe(2028);
    expect(p.isExpiring).toBe(false);
    expect(convertTwoWay(t, p.id, c, 2026, date, 1)).toContain('이미');
    expect(convertTwoWay(t, tw(t)[0].id, c, 2026, date, 1)).toContain('자리');
    expect(t.twoWayUsage?.converted).toHaveLength(1);
  });
  it('하드캡을 넘기는 전환은 계약과 장부를 변경하지 않는다', () => {
    const t = team();
    t.hardCap = '1st';
    t.deadCap += c.firstApron - payroll(t) - 1;
    t.payroll = payroll(t);
    const before = structuredClone(t);
    expect(convertTwoWay(t, tw(t)[0].id, c, 2026, '2027-04-11', 1)).toContain('하드캡');
    expect(t).toEqual(before);
  });
  it('동일 시즌 전환 후 방출자는 재영입하지 않으며 3월 4일 마감을 지킨다', () => {
    const t = team(),
      chosen = free('chosen', 70),
      past = free('old'),
      recent = free('signed');
    t.players = t.players.slice(0, -1);
    past.serviceYears = 4;
    recent.contractHistory = [
      {
        type: 'conversion',
        date: '2026-11-11',
        season: '2026-27',
        teamAbbr: 'SAS',
        summary: '전환',
        annualSalary: c.vetMinCapHit,
      },
    ];
    expect(twoWayCandidate(recent, c, {}, 2026)).toBe(false);
    expect(twoWayCandidate(recent, c, {}, 2027)).toBe(true);
    expect(twoWayCandidate(chosen, c, { chosen: { gp: 1 } as PlayerSeasonStats }, 2026)).toBe(false);
    const pool = [past, recent, chosen];
    expect(fillTwoWay(t, pool, c, 2026, '2027-03-05', {})).toBeUndefined();
    expect(pool).toHaveLength(3);
    expect(fillTwoWay(t, pool, c, 2026, '2027-03-04', {}, 'old')).toBeUndefined();
    expect(fillTwoWay(t, pool, c, 2026, '2027-03-04', {})).toBe(chosen);
    expect(t.players.at(-1)?.salary).toEqual(twoWayPay(c, 2026, '2027-03-04'));
    expect(t.twoWayUsage?.added).toEqual(['chosen']);
    expect(pool).toEqual([past, recent]);
    expect(t.payroll).toBe(payroll(t));
  });
  it('AI는 급여 부담에 따라 15번째 자리를 비우고 50경기를 채운 유망주를 마감 전에 올린다', () => {
    const t = team(),
      p = tw(t)[0];
    expect(targetSize({ ...t, payroll: c.secondApron + 1 }, c, 2026)).toBe(14);
    t.losses = 32;
    t.wins = 50;
    p.age = 23;
    p.ovr = 78;
    p.twoWayGames = 50;
    manageTwoWays(t, [], c, 2026, '2027-04-11', {}, () => {
      throw Error('unexpected release');
    });
    expect(p.isTwoWay).toBe(false);
    expect(size(t)).toBe(15);
    expect(p.contractEndYear).toBe(2028);
  });
});
describe('산하 구단 일정과 선수 회복', () => {
  it('하루 진행, 시즌 위임, 같은 날짜 재처리의 기록이 같고 NBA 일정과 분리된다', () => {
    const t = team(),
      p = tw(t)[0];
    p.gLeagueAssigned = true;
    const single = structuredClone(t);
    for (let date = '2026-10-01'; date <= '2027-04-11'; date = addDaysIso(date, 1)) {
      affiliateDay([t], date, 2026, t.id);
      affiliateDay([t], date, 2026, t.id);
    }
    affiliateRange(single, '2026-10-01', '2027-04-11');
    expect(single).toEqual(t);
    expect(affiliateIndex('2027-03-29', 2026)).toBe(scheduleSize);
    expect(p.gLeagueStats?.gp).toBe(50);
    expect(p.gLeagueStats?.recent).toHaveLength(5);
    expect(p.twoWayGames ?? 0).toBe(0);
    expect(t.twoWayUsage).toBeUndefined();
  });
  it('부상 시 출전하지 않고, 미계약 산하 선수는 별도 경기와 운영 비용을 기록한다', () => {
    const t = team(),
      p = tw(t)[0];
    p.gLeagueAssigned = true;
    p.injury = { team: t.id, injury: '피로', status: '결장', gamesOut: 2, severity: 'managed' };
    const f = { ...free(), affiliate: { team: t.id, year: 2026 } };
    const start = operatingStatement(t, 2026, c);
    t.campBonuses = [{ id: f.id, name: f.name, year: 2026, bonus: 75000 }];
    affiliateDay([t], '2026-10-25', 2026, t.id, [f]);
    expect(f.gLeagueStats?.gp).toBe(1);
    expect(p.gLeagueStats?.gp).toBeFalsy();
    expect(operatingStatement(t, 2026, c).cost - start.cost).toBe(75000);
    expect(operatingStatement(t, 2027, c).costs.affiliate).toBe(0);
    expect(t.payroll).toBe(payroll(t));
  });
  it('콜업 적응은 NBA 경기에 실제로 출전할 때마다 한 경기씩 차감한다', () => {
    const t = team(),
      p = tw(t)[0];
    p.gLeagueAdaptationGames = 3;
    const play = (n: number) =>
      applyPostGameFatigueAndMedical({
        team: t,
        boxScore: [line(p, n)],
        gameDate: '2026-12-01',
        isUserTeam: false,
        newLogs: [],
        newInbox: [],
        rng: () => 0.9,
      });
    play(0);
    expect(p.gLeagueAdaptationGames).toBe(3);
    play(15);
    expect(p.gLeagueAdaptationGames).toBe(2);
  });
});
describe('FA 시장 선점 방지', () => {
  it('주축 FA의 계약이 가능할 때만 하위 보유권을 정리하고 이미 합의한 선수는 유지한다', () => {
    const t = team();
    t.players = [];
    t.deadCap = c.salaryCap - 40000000;
    t.payroll = t.deadCap;
    const star = { ...free('all-star', 91), askingSalary: 35000000 };
    const reserve = { ...free('reserve'), prevTeamId: t.id, capHold: 12000000 };
    const pool = [reserve, star];
    expect(makeBidRoom([t], pool, c, new Set([reserve.id]))).toBe(pool);
    expect(makeBidRoom([t], pool, c, new Set([star.id]))).toBe(pool);
    const result = makeBidRoom([t], pool, c, new Set());
    expect(result[0].renounced).toBe(true);
    expect(result[0].capHold).toBe(0);
    expect(reserve.renounced).toBeUndefined();
    t.deadCap += 18000000;
    expect(makeBidRoom([t], pool, c, new Set())).toBe(pool);
  });
});
