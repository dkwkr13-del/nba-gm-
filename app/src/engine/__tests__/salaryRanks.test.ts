import { describe, it, expect } from 'vitest';
import league from '../../data/leagueData.json';
import { cloneInitialTeams } from '../openingReview';
import { openingContracts, sourceBook } from '../sourceAudit';
import { compareContract } from '../referenceDesk';
import { apronPay, payroll, projectTeam } from '../financeBook';

const contracts = openingContracts.map(compareContract);
const read = (id: string) => contracts.find((p) => p.key === id)!;
const regular = contracts.filter((p) => !p.tw && p.start !== null);
describe('ESPN 급여 순위는 구단 명단과 다른 표다', () => {
  it('신원과 소속이 맞는 급여만 대조하고 서로 다른 값은 고르지 않는다', () => {
    expect(regular).toHaveLength(435);
    const covered = regular.filter((p) => p.ranking);
    expect(covered).toHaveLength(426);
    expect(covered.filter((p) => p.ranking?.status === 'ambiguous')).toHaveLength(12);
    for (const p of covered) {
      const r = p.ranking!;
      expect(r.rows.every((v) => v.team === p.team && p.sources.includes('salary-espn-' + v.page))).toBe(
        true
      );
      expect(new Set(r.rows.map((v) => v.amount)).size === 1).toBe(r.amount !== null);
      if (r.status === 'ambiguous') expect(p.precision?.some((v) => v.source === 'ranking')).toBeFalsy();
    }
    expect(read('bkn-julius-randle').ranking).toMatchObject({ amount: null, status: 'ambiguous' });
    expect(read('phx-dillon-brooks').ranking).toMatchObject({ amount: 19992727, status: 'base' });
    expect(read('phx-dillon-brooks').start).toEqual(20992727);
    expect(read('bkn-keon-ellis').espn?.amount).toBeNull();
    expect(read('bkn-keon-ellis').ranking).toMatchObject({ amount: 9000000, status: 'match' });
    const changes = regular.filter((p) => p.ranking?.impact);
    expect(changes).toHaveLength(15);
    expect(changes.reduce((sum, p) => sum + p.start! - p.ranking!.impact!.before[0], 0)).toBe(6072103);
    expect(new Set(changes.map((p) => p.team)).size).toBe(12);
    expect(read('cha-coby-white').ranking?.impact).toMatchObject({
      before: [22839506, 24666667, 26493827],
      gross: 168581193,
      previous: 164609106,
      adjusted: 1,
      space: -3620193,
      previousSpace: 351894,
    });
    expect(read('min-ayo-dosunmu').ranking?.impact?.adjusted).toBe(2);
    expect(read('cha-coby-white').ranking?.rows).toEqual([
      { rank: 81, team: 'CHA', amount: 26811593, page: 3 },
    ]);
    expect(Object.keys(sourceBook.sources).filter((k) => k.startsWith('salary-espn-'))).toHaveLength(13);
    expect(contracts.filter((v) => v.tw && v.ranking)).toHaveLength(15);
    expect(contracts.filter((v) => v.tw && v.ranking).every((v) => v.ranking?.status === 'twoWay')).toBe(
      true
    );
  });
  it('계약 보도와 첫해가 일치하는 연봉표를 사용해 이후 시즌의 보장과 옵션을 보존한다', () => {
    for (const [id, values] of [
      ['bkn-keon-ellis', [9000000, 9000000]],
      ['det-kevin-huerter', [9507042, 8746479, 8746479]],
      ['cha-coby-white', [26811593, 24666667, 22521740]],
      ['mem-quinten-post', [9000000, 8550000, 8550000]],
    ] as const) {
      const p = read(id);
      expect(p.rows.map((r) => r.amount)).toEqual(values);
      expect(p.start).toBe(p.ranking?.amount);
      expect(p.deal?.total).toBe(p.deal?.applied);
      expect(p.unresolved).toBe(false);
      expect(p.rows.every((v) => v.delta === 0)).toBe(true);
    }
    expect(read('mem-quinten-post').rows.map((r) => [r.gameGuarantee, r.option, r.unlikely])).toEqual([
      [9000000, 'none', 1350000],
      [0, 'none', 1282500],
      [0, 'TO', 1282500],
    ]);
    expect(read('det-kevin-huerter').rows[2]).toMatchObject({ option: 'TO', gameGuarantee: 0 });
    expect(read('bkn-keon-ellis').rows[1]).toMatchObject({ option: 'MO' });
    expect(read('tor-kawhi-leonard').unresolved).toBe(true);
    expect(read('tor-jamal-shead').unresolved).toBe(true);
  });
  it('이슨은 둘째 해 차이를 보존해 총액·계산식과 미확정을 모두 알린다', () => {
    const e = read('hou-tari-eason');
    expect(e.unresolved).toBe(true);
    expect(e.rows.map((r) => r.amount)).toEqual([14053356, 15177624, 16301892, 17426160, 18550428]);
    expect(e.rows.map((r) => r.delta)).toEqual([0, -60000, 0, 0, 0]);
    expect(e.deal).toMatchObject({ applied: 81509460, total: 81509460, kicker: 10, option: 'PO' });
    expect(e.note).toContain('추정');
    expect(e.note).toContain('8%');
  });
  it('반올림 정밀화가 부분 보장과 공개액 차이를 가리지 않는다', () => {
    expect(read('uta-mo-bamba').rows[0]).toMatchObject({ amount: 3506659, gameGuarantee: 200000 });
    expect(read('gsw-al-horford').rows[1]).toMatchObject({ amount: 7163100, option: 'PO' });
    expect(read('nop-jordan-poole')).toMatchObject({ start: 34044642, team: 'NOP', listed: 'BKN' });
    expect(read('phi-lebron-james').rows[0]).toMatchObject({ amount: 3876529, cap: 3876528, delta: -1 });
    expect(read('phi-lebron-james').sources).toContain('hrMin');
    expect(read('chi-isaac-okoro').start).toBe(11810000);
  });
  it('샬럿의 개막 캡, 에이프런과 재정 전망은 새 배분을 사용하고 원본은 건드리지 않는다', () => {
    const club = cloneInitialTeams().find((t) => t.id === 'CHA')!;
    const prior = league.teams.find((t) => t.id === 'CHA')!.players.find((p) => p.id === 'cha-coby-white')!;
    expect(prior.salary).toBe(22839506);
    expect(club.payroll).toBe(168581193);
    expect(payroll(club)).toBe(club.payroll);
    expect(league.cba.salaryCap - club.payroll).toBe(-3620193);
    expect(apronPay(club)).toBe(169081193);
    expect(projectTeam(club, 2026, league.cba)[0].rows.find((r) => r.p.id === prior.id)?.p.salary).toBe(
      26811593
    );
  });
});
