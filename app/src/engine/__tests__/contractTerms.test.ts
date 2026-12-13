import { describe, expect, it } from 'vitest';
import data from '../../data/leagueData.json';
import type { Team, CBAConfig, Player } from '../../types/game';
import { openingContracts } from '../sourceAudit';
import { compareContract } from '../referenceDesk';
import { openingPlayer } from '../contractRecord';
import { optionBoard, resolveOptions } from '../extension';
import { dueOptions } from '../rookieOptions';
import { projectedCba, releaseQuote } from '../financeBook';

const cba = data.cba as CBAConfig;
const row = (id: string) => openingContracts.find((a) => a.p.id === id)!;
const start = (id: string) => structuredClone(openingPlayer(row(id).p));
const record = (id: string) => compareContract(row(id));
const schedule = (id: string) => start(id).salarySchedule!;
const inClub = (p: Player) => ({ ...row(p.id).t, players: [p] }) as Team;

describe('공개 계약 보도와 연봉표를 따로 대조한다', () => {
  it('2라운드 9명은 서명한 기간과 보장, 마지막 옵션을 반영한다', () => {
    const p = start('den-trevon-brazile');
    expect([p.isExpiring, p.contractEndYear]).toEqual([false, 2030]);
    expect(p.contract).toContain('2026-30');
    expect(p.contract).not.toMatch(/exp|1yr/);
    expect(p.salarySchedule?.map((r) => [r.salary, r.guaranteed, r.option])).toEqual([
      [1357763, 1357763, 'none'],
      [2294370, 2294370, 'none'],
      [2694363, 0, 'none'],
      [2918152, 0, 'TO'],
    ]);
    expect(dueOptions(inClub(p), 2029)).toHaveLength(1);
    expect(record(p.id).unresolved).toBe(false);
    expect(start('tor-jaden-bradley').salary).toEqual(1357763);
    expect(releaseQuote(start('mia-ryan-conwell'), 2026).amounts).toEqual([1357763, 1147185]);
    const rookies = openingContracts.map(compareContract).filter((a) => a.deal?.kind === 'second');
    expect(rookies).toHaveLength(9);
    for (const a of rookies) {
      expect(a.rows.reduce((s, r) => s + (r.amount ?? 0), 0)).toBe(a.deal!.total);
      expect(a.rows.at(-1)?.option).toBe('TO');
      expect(a.sources).toContain('hrMin');
    }
  });
  it('연장 구간만 교체하고 비보장과 부분 보장을 방출액에 적용한다', () => {
    expect(schedule('bos-jordan-walsh').map((r) => r.salary)).toEqual([2406205, 5000000, 5250000, 5500000]);
    expect(schedule('bos-jordan-walsh').at(-1)).toMatchObject({ option: 'TO', guaranteed: 0 });
    expect(schedule('mia-andrew-wiggins')[0].salary).toBe(30169644);
    expect(schedule('lal-walker-kessler').reduce((s, r) => s + r.salary, 0)).toBe(129467930);
    expect(start('lal-austin-reaves').contract).not.toContain('184.7');
    expect(schedule('nyk-landry-shamet').map((r) => r.guaranteed)).toEqual([
      5490967, 5737500, 1581241, 1690292,
    ]);
    expect(schedule('nyk-jose-alvarado')[2].guaranteed).toBe(2765516);
    expect(schedule('nyk-mohamed-diawara').at(-1)).toMatchObject({
      option: 'TO',
      salary: 3019474,
      guaranteed: 0,
    });
    const h = start('hou-isaiah-crawford');
    expect(h.contractEndYear).toBe(2030);
    expect(releaseQuote(h, 2026).total).toBe(0);
    expect(record(h.id)).toMatchObject({ unresolved: true, deal: { total: 11274871, applied: 11274781 } });
  });
  it('최저 연봉 보전, 우승 등 조건이 붙은 추가액, 확정 기본급을 분리한다', () => {
    expect(record('den-demar-derozan')).toMatchObject({
      start: 2449421,
      deal: { kind: 'minimum', total: 3876529, applied: 2449421 },
    });
    for (const [id, total, extra] of [
      ['okc-cason-wallace', 135000000, 4000000],
      ['uta-keyonte-george', 155000000, 2500000],
    ] as const) {
      const ext = schedule(id).slice(1);
      expect(ext.reduce((s, r) => s + r.salary, 0)).toBe(total);
      expect(record(id).deal).toMatchObject({ total, extra, start: 2027 });
    }
    expect(
      schedule('mem-quinten-post')
        .slice(1)
        .map((r) => [r.guaranteed, r.option])
    ).toEqual([
      [0, 'none'],
      [0, 'TO'],
    ]);
    expect(record('mem-quinten-post').deal?.extra).toBe(3915000);
    expect(record('hou-tari-eason').unresolved).toBe(true);
  });
  it('2027년 맥스의 전망과 게임 내 고정 성장률, 연간 인상 기준을 구분한다', () => {
    const cap = projectedCba(cba).salaryCap;
    for (const [id, pct] of [
      ['sas-victor-wembanyama', 25],
      ['okc-shai-gilgeous-alexander', 35],
      ['cle-donovan-mitchell', 35],
    ] as const) {
      const lines = schedule(id).slice(1);
      const first = Math.round((cap * pct) / 100);
      expect(lines.map((r) => r.salary)).toEqual(
        lines.map((_, i) => Math.round((first * (100 + i * 8)) / 100))
      );
      expect(lines.at(-1)?.option).toBe('PO');
      expect(record(id).deal).toMatchObject({ kind: 'projection', rate: pct, start: 2027 });
    }
  });
});

describe('양측 옵션은 구단과 선수 중 한쪽이 원하면 연장된다', () => {
  it('여섯 계약에서 양측 옵션을 독립된 PO로 축소하지 않는다', () => {
    const ids = openingContracts
      .map((a) => a.p.id)
      .filter((id) => scheduleOrEmpty(id).some((r) => r.option === 'MO'))
      .sort();
    expect(ids).toEqual([
      'bkn-keon-ellis',
      'bkn-moritz-wagner',
      'bos-payton-pritchard',
      'gsw-brandin-podziemski',
      'mia-pelle-larsson',
      'okc-isaiah-hartenstein',
    ]);
    function scheduleOrEmpty(id: string) {
      return start(id).salarySchedule ?? [];
    }
  });
  it.each([
    [true, 'decline', true],
    [false, 'exercise', true],
    [false, 'decline', false],
  ] as const)('선수 잔류 %s, 구단 %s, 최종 %s', (playerStay, vote, keep) => {
    const p = start('bkn-keon-ellis'),
      t = inClub(p);
    p.salarySchedule![1].salary = playerStay ? 99999999 : 1000;
    const [o] = optionBoard(t, 2027, cba);
    expect(o).toMatchObject({ requiresVote: !playerStay, playerStay });
    if (!playerStay) expect(() => resolveOptions([t], 2027, cba, t.id, {}, false)).toThrow(/옵션/);
    resolveOptions([t], 2027, cba, t.id, { [p.id]: vote }, false);
    expect(p.contractEndYear).toEqual(keep ? 2028 : 2027);
    expect(p.salarySchedule![1].decided).toBe(keep ? 'exercise' : 'decline');
    expect(p.contractHistory!.at(-1)?.summary).toContain('양측');
    const count = p.contractHistory!.length;
    resolveOptions([t], 2027, cba, t.id, {}, true);
    expect(p.contractHistory).toHaveLength(count);
  });
  it('1월 10일 보호 기준일은 전환일을 모르는 계약에도 해당 시즌만 적용된다', () => {
    const p = start('hou-isaiah-crawford');
    expect(releaseQuote(p, 2026, false, 0, '2027-01-09').amounts).toEqual([]);
    expect(releaseQuote(p, 2026, false, 0, '2027-01-10').amounts).toEqual([2449421]);
    expect(releaseQuote(p, 2027, false, 0, '2028-01-10').amounts).toEqual([2664401]);
    expect(p.salarySchedule![0].guaranteed).toBe(0);
    const partial = start('hou-jae-sean-tate');
    expect(releaseQuote(partial, 2026, false, 0, '2027-01-09').total).toBe(1039669);
    expect(releaseQuote(partial, 2026, false, 0, '2027-01-10').total).toBe(2449421);
  });
  it('사용자 결정이 비어 있으면 다른 구단의 옵션도 바꾸지 않는다', () => {
    const p = start('bkn-keon-ellis'),
      t = inClub(p);
    p.salarySchedule![1].salary = 1000;
    const other = inClub(start('lal-collin-sexton')),
      original = structuredClone(other);
    expect(() => resolveOptions([other, t], 2027, cba, t.id, {}, false)).toThrow(/옵션/);
    expect(other).toEqual(original);
  });
  it('부분 보장 PO를 선수 행사만으로 전액 보장으로 바꾸지 않는다', () => {
    const p = start('nyk-landry-shamet'),
      t = inClub(p);
    p.salarySchedule!.splice(0, 2);
    p.injury = { gamesOut: 20 } as Player['injury'];
    resolveOptions([t], 2029, cba, t.id, {}, true);
    expect(p.salarySchedule!.at(-1)).toMatchObject({ decided: 'exercise', guaranteed: 1690292 });
  });
});
