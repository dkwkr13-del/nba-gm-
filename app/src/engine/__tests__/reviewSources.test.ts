import { describe, it, expect } from 'vitest';
import { openingContracts, openingPicks, sourceBook } from '../sourceAudit';
import { compareContract, comparePick } from '../referenceDesk';

describe('시작 계약과 공개 표를 같은 ID, 같은 연도로 비교한다', () => {
  it('미해소된 일반 계약의 차이와 반영한 수정, 투웨이, 소속 이동을 구분한다', () => {
    const list = openingContracts.map(compareContract);
    expect(list).toHaveLength(526);
    expect(new Set(list.map((r) => r.key)).size).toBe(526);
    expect(list.filter((r) => r.unresolved)).toHaveLength(10);
    expect(list.filter((r) => r.unresolved && r.tw)).toHaveLength(0);
    expect(list.filter((r) => r.action === 'correction')).toHaveLength(53);
    expect(list.find((r) => r.key === 'min-lamelo-ball')).toMatchObject({
      before: 41240000,
      start: 40770520,
      unresolved: false,
    });
    expect(list.filter((r) => r.action === 'included').every((v) => v.before === null && v.start)).toBe(true);
    expect(list.filter((r) => r.action === 'excluded').every((v) => v.start === null && !v.rows.length)).toBe(
      true
    );
    expect(list.find((r) => r.key === 'bkn-michael-porter-jr')).toMatchObject({
      team: 'BKN',
      listed: 'NOP',
      unresolved: false,
    });
    for (const item of list) {
      expect(item.sources.length).toBeGreaterThan(0);
      expect(item.sources.every((s) => !!sourceBook.sources[s])).toBe(true);
      if (item.unresolved) expect(item.note).toMatch(/차이|기간/);
    }
  });
  it('기본급과 캡, 같은 기간의 총액과 매년 배분 차이, 한쪽에만 있는 해를 구별한다', () => {
    const list = openingContracts.map(compareContract);
    const get = (key: string) => list.find((r) => r.key === key)!;
    const d = get('phx-dillon-brooks');
    expect(d.rows[0]).toMatchObject({
      amount: 20992727,
      base: 19992727,
      incentive: 1000000,
      cap: 20992727,
      delta: 0,
      apron: 20992727,
    });
    expect(d.note).toContain('인센티브');
    const k = get('bkn-keon-ellis');
    expect(k.note).toContain('총액은 같습니다');
    expect(k.rows.map((r) => r.delta)).toEqual([0, 0]);
    expect(get('tor-kawhi-leonard').rows.map((r) => r.delta)).toEqual([0, 2439, -2439]);
    const sample = openingContracts.find((v) => v.p.id === 'den-trevon-brazile')!;
    // 실제 기간 오차를 고친 뒤에도 비교 대상 쪽에 미래 연도가 빠진 경우를 보장한다.
    const t = compareContract({
      ...sample,
      ref: { ...sample.ref, deal: undefined, action: 'baseline', rows: sample.ref.rows.slice(0, 1) },
    });
    expect(t.rows).toHaveLength(4);
    expect(t.rows[3]).toMatchObject({ year: 2029, amount: 2918152, delta: null });
    expect(t.note).toContain('기간');
    expect(get('bos-payton-pritchard').note).toContain('$90');
    expect(get('lal-luka-doncic').note).toContain('30%');
    expect(list.filter((v) => v.tw).every((v) => v.rows.every((r) => r.delta === null))).toBe(true);
  });
  it('7년치 원픽과 참고 링크, 후속 조건을 연결하고 박탈은 후보로 표시하지 않는다', () => {
    const claims = openingPicks.map(comparePick);
    expect(new Set(claims.map((r) => r.id)).size).toBe(420);
    for (const item of claims) {
      expect(item.title).toBeTruthy();
      expect(item.rule).toBeTruthy();
      expect(item.sources.every((s) => !!sourceBook.sources[s])).toBe(true);
    }
    expect(claims.find((r) => r.id === 'IND:2029:1')?.rule).toContain('박탈');
    expect(claims.find((r) => r.id === 'PHI:2028:1')?.related).toHaveLength(12);
    expect(claims.find((r) => r.id === 'MIN:2029:1')?.interpreted).toBe(true);
  });
});
