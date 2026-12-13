import { describe, expect, it } from 'vitest';
import { compareContract } from '../referenceDesk';
import { openingContracts, sourceBook } from '../sourceAudit';
import { cloneInitialTeams } from '../openingReview';
import { dueOptions, decideOptions } from '../rookieOptions';
import league from '../../data/leagueData.json';
import type { CBAConfig } from '../../types/game';

const teams = cloneInitialTeams();
const find = (id: string) => teams.flatMap((t) => t.players).find((p) => p.id === id)!;
const list = openingContracts.map(compareContract);
const row = (id: string) => list.find((entry) => entry.key === id)!;

describe('개막일에 판단 가능한 계약과 추가 명단 검증', () => {
  it('개인과 팀을 함께 대조하고 급여 미표기를 0으로 간주하지 않는다', () => {
    const active = list.filter((v) => v.action !== 'excluded');
    expect(active.filter((v) => v.espn)).toHaveLength(525);
    expect(new Set(active.map((v) => v.espn!.id)).size).toBe(525);
    expect(active.every((v) => v.espn!.team === v.listed && v.sources.includes('espn-' + v.espn!.team))).toBe(
      true
    );
    expect(row('lac-nicolas-batum').espn).toBeUndefined();
    expect(row('phx-dillon-brooks').espn?.amount).toBe(19992727);
    expect(row('phx-dillon-brooks').espn?.verdict).toContain('기본급');
    expect(row('bkn-keon-ellis').espn?.amount).toBeNull();
    expect(row('bkn-keon-ellis').espn?.verdict).toContain('미표기');
    expect(row('det-ron-holland').espn?.name).toBe('Ronald Holland II');
    expect(row('bkn-michael-porter-jr').espn!.team).toBe('NOP');
    expect(sourceBook.unmatchedEspn).toHaveLength(4);
  });
  it('확정 캡 비율과 전년도 연봉 105% 중 큰 쪽을 택하고 마지막 선수 옵션을 유지한다', () => {
    const luka = row('lal-luka-doncic');
    expect(luka).toMatchObject({
      before: 49800000,
      start: 49488300,
      unresolved: false,
      maximum: { rate: 30, prior: 45999660 },
    });
    expect(luka.rows.map((v) => v.amount)).toEqual([49488300, 53447364, 57406428]);
    expect(luka.rows.at(-1)?.option).toBe('PO');
    expect(luka.rows[0]?.cap).toBe(51033600);
    expect(luka.sources).toEqual(expect.arrayContaining(['nbaCap', 'hoopsMax', 'cba2023', 'p-luka-doncic']));
    const joel = row('phi-joel-embiid');
    expect(joel).toMatchObject({ start: 57985752, maximum: { rate: 35, prior: 55224526 } });
    expect(joel.note).toContain('105%');
  });
  it('지명 순서와 공개 스케일이 일치하는 계약만 조정하고 원래의 미보장·옵션 조건과 연장분을 보존한다', () => {
    const vj = find('phi-vj-edgecombe');
    expect(vj.salary).toBe(11663880);
    expect(vj.salarySchedule?.map((r) => [r.salary, r.guaranteed])).toEqual([
      [11663880, 11663880],
      [12219840, 0],
      [15445878, 0],
    ]);
    expect(vj.rookieOptions?.map((r) => r.salary)).toEqual([12219840, 15445878]);
    expect(row(vj.id).sources).toEqual(expect.arrayContaining(['scale2025', 'draft2025', 'p-vj-edgecombe']));
    expect(find('bkn-egor-demin').salarySchedule?.at(-1)?.salary).toBe(9639521);
    expect(find('atl-kingston-flemings').salary).toBe(7348680);
    expect(find('mem-olivier-maxence-prosper').salary).toBe(2497812);
    expect(
      find('uta-keyonte-george')
        .salarySchedule?.slice(1)
        .reduce((s, x) => s + x.salary, 0)
    ).toBe(155000000);
    expect(find('tor-jamal-shead').salary).toBe(2296271);
    expect(row('tor-jamal-shead').unresolved).toBe(true);
    expect(find('dal-tw-walter-clayton-jr')).toMatchObject({ draft: '2025 R1 #18', isTwoWay: true });
    expect(find('phx-ryan-dunn').draft).toBe('2024 R1 #28');
    expect(find('phi-labaron-philon').salarySchedule![0].guaranteed).toBe(3497120);
    for (const v of list.filter((v) => v.precision?.length)) {
      expect(v.tw).toBe(false);
      for (const change of v.precision!) {
        const year = v.rows.find((r) => r.year === change.year)!;
        if (change.source === 'minimum') expect(year.cap).toBe(year.amount! - 1);
        else expect(year.cap).toBe(year.amount);
        if (change.source === 'ranking' || change.source === 'minimum')
          expect(v.ranking?.amount).toBe(year.amount);
        if (change.source === 'espn') expect(v.espn!.amount).toBe(year.base);
        expect(change.before).not.toBe(year.amount);
      }
    }
  });
  it('10월 1일 이후 실제 거절한 일곱 옵션은 모두 선택할 수 있고, 포기 후 다른 계약에는 옵션을 붙이지 않는다', () => {
    const declined = list.filter((r) =>
      r.rows.some((y) => y.year === 2027 && y.result === 'Declined' && y.decision! > '2026-10-01')
    );
    expect(declined).toHaveLength(7);
    const options = teams.flatMap((t) => dueOptions(t, 2027));
    for (const record of declined) {
      const proposal = options.find((v) => v.player.id === record.key);
      expect(proposal?.option).toMatchObject({ seasonNumber: 4, year: 2027, salary: record.rows[1].cap });
      expect(proposal?.option.decision).toBeUndefined();
      expect(proposal?.player.contract).not.toMatch(/declined|exp/i);
      expect(proposal?.player.contractEndYear).toBe(2028);
    }
    const id = 'nop-aj-johnson';
    const team = teams.find((t) => t.id === 'NOP')!;
    const get = (decision: 'exercise' | 'decline') =>
      decideOptions([team], 2027, league.cba as CBAConfig, 'NOP', { [id]: decision }, true)[0].players.find(
        (p) => p.id === id
      )!;
    expect(get('exercise').salarySchedule?.[1].guaranteed).toBe(5493393);
    expect(get('decline').contractEndYear).toBe(2027);
    expect(find('nop-aj-johnson').draft).toBe('2024 R1 #23');
    expect(find('nyk-tw-dalton-knecht').rookieOptions?.length ?? 0).toBe(0);
    expect(league.teams.flatMap((t) => t.players).find((p) => p.id === id)?.draft).toBe('UDFA, debut 2025');
  });
});
