import { describe, expect, it } from 'vitest';
import { useGameStore } from '../../store/gameStore';
import { book, bookRelease, deadIn, nextBook, payroll, cancelRelease } from '../financeBook';
import { contractEvidence } from '../sourceAudit';
const team = (id: string) => structuredClone(useGameStore.getInitialState().teams.find((t) => t.id === id)!);
const standardCount = (t: ReturnType<typeof team>) => t.players.filter((p) => !p.isTwoWay).length;
describe('개막 계약의 금액과 과거 구단 부담 분리', () => {
  it('비활성 명단은 정규 계약과 똑같이 식별하고, 동명이인으로 빈칸을 채우지 않는다', () => {
    expect(contractEvidence('orl-kevin-porter-jr')).toMatchObject({ listed: 'ORL', twoWay: false });
    expect(contractEvidence('uta-cam-thomas')).toMatchObject({ listed: 'UTA', twoWay: false });
    expect(contractEvidence('lac-nicolas-batum')?.listed).toBeUndefined();
  });
  it('기준일 이전 세 계약은 정원에 반영하고 행사하지 않은 바툼 옵션은 캠프 비용으로도 잡지 않는다', () => {
    const all = useGameStore.getInitialState().teams.flatMap((t) => t.players);
    expect(all).toHaveLength(525);
    expect(all.filter((p) => !p.isTwoWay && p.salarySchedule?.length)).toHaveLength(435);
    for (const id of ['ind-quenton-jackson', 'was-tristan-vukcevic', 'sac-dylan-cardwell']) {
      const t = team(id.slice(0, 3).toUpperCase());
      expect(t.players.some((p) => p.id === id)).toBe(true);
      expect(standardCount(t)).toBeGreaterThanOrEqual(14);
      expect(t.players.filter((p) => p.isTwoWay)).toHaveLength(3);
    }
    expect(
      team('IND').players.find((v) => v.id === 'ind-quenton-jackson')?.salarySchedule?.[0].guaranteed
    ).toBe(275000);
    expect(
      team('WAS')
        .players.find((v) => v.id === 'was-tristan-vukcevic')
        ?.salarySchedule?.at(-1)?.option
    ).toBe('TO');
    const lac = team('LAC');
    expect(standardCount(lac)).toBe(15);
    expect(lac.players.some((v) => v.id === 'lac-nicolas-batum')).toBe(false);
    expect(book(lac).charges.some((v) => v.name === 'Nicolas Batum')).toBe(false);
  });
  it('하이스미스의 두 보장액은 분리하고, 캠 휘트모어 부담은 휴스턴에, 기준일 이후 새크라멘토 비용은 보류한다', () => {
    expect(
      book(team('PHX'))
        .charges.filter((v) => v.name === 'Haywood Highsmith')
        .map((v) => v.amounts[0])
        .sort((a, b) => a - b)
    ).toEqual([1000000, 2449421]);
    expect(team('HOU').deadCap).toBe(1819437);
    expect(team('CLE').deadCap).toBe(424672);
    expect(team('SAC').deadCap).toBe(10646088);
  });
  it('확정 캡의 25%와 30%로 시작하는 두 연봉표는 8%씩 정액 인상한다', () => {
    for (const [id, first, years] of [
      ['orl-paolo-banchero', 41240250, 5],
      ['mia-bam-adebayo', 49488300, 3],
    ] as const) {
      const p = team(id.slice(0, 3).toUpperCase()).players.find((v) => v.id === id)!;
      expect(p.salary).toBe(first);
      expect(p.salarySchedule?.map((v) => v.salary)).toEqual(
        Array.from({ length: years }, (_, i) => Math.round(first * (1 + i * 0.08)))
      );
      expect(p.salarySchedule?.every((v) => v.salary === v.guaranteed)).toBe(true);
    }
  });
  it('아이작과 이적하는 급여는 현 계약뿐이고 방출 후 웨이버 승계 시에도 구 계약은 ORL에 남는다', () => {
    const t = team('ORL'),
      p = t.players.find((v) => v.id === 'orl-jonathan-isaac')!;
    expect(p.salary).toBe(2449421);
    expect(t.deadCap).toBe(8000000);
    expect(payroll({ ...t, players: t.players.filter((v) => v.id !== p.id) })).toBe(t.payroll - p.salary);
    const amount = bookRelease(t, p, 2026, '계약 해지');
    expect(amount).toBe(2449421);
    expect(deadIn(t, 2026)).toBe(10449421);
    cancelRelease(t, p.id, 2026, amount);
    expect(deadIn(t, 2026)).toBe(8000000);
    expect(nextBook(t, 2027).deadCap).toBe(0);
  });
  it('달러 표기뿐인 포틀랜드의 잔여 보장액과 밀워키·피닉스의 장기 비용은 마지막 해까지만 센다', () => {
    for (const [club, player, amount, last] of [
      ['POR', 'Didi Louzada', 268032, 2028],
      ['MIL', 'Damian Lillard', 21311053, 2029],
      ['PHX', 'Bradley Beal', 19383010, 2029],
    ] as const) {
      const t = team(club);
      const row = book(t).charges.find((v) => v.name === player)!;
      expect(row?.amounts).toEqual(
        club === 'POR' ? [268032, 268031, 268031] : new Array(last - 2025).fill(amount)
      );
      expect(nextBook(t, last).finance!.charges.some((v) => v.id === row.id)).toBe(true);
      expect(nextBook(t, last + 1).finance!.charges.some((v) => v.id === row.id)).toBe(false);
    }
  });
  it('30팀 개막 총액은 정규 선수와 구단별 잔여 부담 합계다. 선수 계약과 구단 부담의 키는 겹치지 않는다', () => {
    const teams = useGameStore.getInitialState().teams;
    const all = teams.flatMap((t) => book(t).charges);
    expect(all.length).toBeGreaterThan(25);
    expect(new Set(all.map((v) => v.id)).size).toBe(all.length);
    expect(all.some((v) => teams.some((t) => t.players.some((p) => p.id === v.playerId)))).toBe(false);
    for (const t of teams) {
      expect(payroll(t)).toBe(t.payroll);
      expect(deadIn(t, 2026), t.id).toBe(t.deadCap);
      expect(deadIn(t, 2032), t.id).toBe(0);
    }
  });
});
