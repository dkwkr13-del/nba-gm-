import { describe, it, expect } from 'vitest';
import data from '../../data/leagueData.json';
import type { FreeAgent } from '../../types/game';
import { cloneInitialTeams } from '../openingReview';
import { projectTeam } from '../financeBook';
import { apronPreview, maximumPreview } from '../capPreview';
import { openingContracts } from '../sourceAudit';
import { compareContract } from '../referenceDesk';
const cba = data.cba;
const club = (id: string) => cloneInitialTeams().find((t) => t.id === id)!;
describe('달러 단위 계산 미리보기', () => {
  it('무디를 송출하면 에이프런에서 별도 성과 보너스까지 빠진다', () => {
    const t = club('GSW'),
      saved = structuredClone(t),
      years = projectTeam(t, 2026, cba);
    const row = years[0].rows.find((r) => r.p.id === 'gsw-moses-moody')!;
    const now = apronPreview(t, years[0], [], 0);
    expect(now.room2).toBe(349569);
    const out = apronPreview(t, years[0], [], 12500000, row.p.id);
    expect(out.projected).toBe(t.payroll);
    expect(out.ordinary).toBe(t.payroll);
    expect(out.room2).toBe(849569);
    expect(out.outgoing).toBe(13000000);
    expect(out.difference).toBe(-500000);
    expect(t).toEqual(saved);
  });
  it('보너스와 QO를 합산하지만 다음 시즌과 일반 캡에 QO를 옮기지 않는다', () => {
    const t = club('GSW'),
      years = projectTeam(t, 2026, cba);
    const market = [
      { id: '가', prevTeamId: t.id, isRfa: true, qoExtended: true, qoSalary: 5000000 } as FreeAgent,
    ];
    const now = apronPreview(t, years[0], market, 1000);
    expect(now.qo).toBe(5000000);
    expect(now.room2).toBe(349569 - 5001000);
    expect(now.ordinary).toBe(t.payroll + 1000);
    expect(now.limit).toBe(cba.secondApron);
    const next = apronPreview(t, years[1], market, 0);
    expect(next.qo).toBe(0);
    expect(next.extra).toBe(574075);
    expect(next.limit).toBeUndefined();
    expect(next.projected).toBe(years[1].apron);
  });
  it('금액 입력 오류, 이미 만료된 선수 ID는 계산에 영향을 주지 않는다', () => {
    const t = club('DEN'),
      r = projectTeam(t, 2026, cba)[0];
    for (const n of [-1000, Infinity, NaN]) {
      expect(apronPreview(t, r, [], n, '만료').projected).toBe(r.apron);
    }
  });
  it('4개 맥스 연장은 7% 가정에서 장부와 같고 부커는 캡 동결 시 105%가 우선한다', () => {
    const deals = openingContracts.map(compareContract).filter((c) => c.deal?.kind === 'projection');
    expect(deals).toHaveLength(4);
    for (const item of deals) {
      const d = item.deal!;
      const calc = maximumPreview(item, 7);
      expect(calc?.terms).toEqual(item.rows.filter((r) => r.year >= d.start).map((r) => r.amount));
      expect(calc?.total).toBe(d.applied);
    }
    const booker = deals.find((c) => c.key === 'phx-devin-booker')!;
    expect(maximumPreview(booker, 0)).toMatchObject({ basis: 'prior', first: 64065952, cap: 164961000 });
    expect(maximumPreview(booker, 10)).toMatchObject({ basis: 'cap', first: 69860984, cap: 199602810 });
    expect(maximumPreview(booker, 10)).toEqual(maximumPreview(booker, 25));
    expect(maximumPreview(booker, 0)).toEqual(maximumPreview(booker, -7));
    expect(maximumPreview(compareContract(openingContracts[0]), 7)).toBeUndefined();
  });
});
