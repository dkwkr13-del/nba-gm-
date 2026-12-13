import { describe, expect, it } from 'vitest';
import data from '../../data/leagueData.json';
import { cloneInitialTeams } from '../openingReview';
import { projectTeam, isRepeater, book, levy, nextBook, type FiscalRecord } from '../financeBook';
import { bidBudget } from '../aiFinance';
import { closeLedger, freezeOrder, ledgerOf, seedLedger, marketable } from '../pickLedger';
import type { FreeAgent } from '../../types/game';
import { sourceGuaranteed } from '../pickSource';

const c = data.cba;
describe('개막 전 사치세와 동결 픽을 이어받는 재정 원장', () => {
  it('네 시즌의 실제 납부 기록에서 개막 7팀만 반복 납부자로 구분한다', () => {
    for (const camp of [false, true]) {
      const start = cloneInitialTeams(camp);
      expect(
        start
          .filter((t) => isRepeater(t, 2026))
          .map((t) => t.id)
          .sort()
      ).toEqual(['BOS', 'DEN', 'GSW', 'LAC', 'LAL', 'MIL', 'PHX']);
      expect(start.every((t) => !book(t).history.length)).toBe(true);
      const bos = start[0];
      expect(book(bos).priorTax?.map((v) => v.year)).toEqual([2022, 2023, 2024, 2025]);
      expect(book(bos).priorTax?.at(-1)?.tax).toBe(0);
      expect(projectTeam(bos, 2026, c)[0].repeat).toBe(true);
      expect(isRepeater(bos, 2027)).toBe(false);
      const gsw = start.find((t) => t.id === 'GSW')!;
      expect(isRepeater(gsw, 2027)).toBe(true);
      expect(isRepeater(gsw, 2028)).toBe(false);
      gsw.finance!.history.push({ year: 2026, tax: 1234 } as FiscalRecord);
      Object.assign(gsw, nextBook(gsw, 2027));
      expect(isRepeater(gsw, 2028)).toBe(true);
      expect(isRepeater(gsw, 2029)).toBe(false);
    }
  });
  it('사치세 구간과 AI 예산 계산이 같은 반복 납부 기록을 사용한다', () => {
    const t = cloneInitialTeams()[0];
    const player = { ovr: 80, prevTeamId: 'CLE' } as FreeAgent;
    t.players = t.players.filter((p) => !p.isTwoWay).slice(0, 14);
    for (const p of t.players) p.salary = 8_000_000;
    t.finance!.approvedPayroll = c.secondApron;
    const adjusted = bidBudget(t, player, c);
    delete t.finance!.priorTax;
    expect(bidBudget(t, player, c)).toBeGreaterThan(adjusted);
    const repeated = levy(c.luxuryTax + 20_459_619, c, true);
    expect(repeated.bands.map((b) => b.rate)).toEqual([3, 3.25, 5.5, 6.75]);
    expect(Math.abs(repeated.tax - 86558428)).toBeLessThanOrEqual(1);
  });
  it('이전 시즌에서 동결된 4장은 재초과 2번이면 끝으로, 미초과 누적 3번이면 거래 가능하다', () => {
    const teams = seedLedger(cloneInitialTeams(), 2027);
    const locked = teams
      .flatMap((t) =>
        ledgerOf(t)
          .assets.filter((a) => a.frozen)
          .map((a) => a.id)
      )
      .sort();
    expect(locked).toEqual(['BOS:2032:1', 'CLE:2033:1', 'MIN:2032:1', 'PHX:2032:1']);
    const t = (club: string) => teams.find((t) => t.id === club)!;
    expect(ledgerOf(t('BOS')).freeze).toEqual([{ year: 2032, over: 0, under: 1 }]);
    expect(ledgerOf(t('CLE')).freeze).toEqual([{ year: 2033, over: 0, under: 0 }]);
    for (const a of teams) a.payroll = c.salaryCap;
    // 추첨일 급여와 정규 시즌 마지막 날 급여를 구분한다.
    const ids = teams.map((t) => t.id);
    for (const year of [2027, 2028]) closeLedger(teams, year, [], c, ['BOS', 'CLE']);
    expect(freezeOrder(ids, teams, 2032).at(-1)).toBe('BOS');
    expect(freezeOrder(ids, teams, 2033).at(-1)).toBe('CLE');
    for (const id of ['PHX', 'MIN'])
      expect(marketable(ledgerOf(t(id)).assets.find((a) => a.id === id + ':2032:1')!)).toBe(true);
    expect(ledgerOf(t('BOS')).assets.find((a) => a.id === 'BOS:2034:1')!.frozen).toBe(true);
    expect(ledgerOf(t('BOS')).assets.find((a) => a.id === 'BOS:2032:1')!.frozen).toBe(true);
    closeLedger(teams, 2028, [], c, []);
    expect(ledgerOf(t('BOS')).freeze?.find((v) => v.year === 2032)).toMatchObject({
      over: 2,
      under: 1,
      last: true,
    });
  });
  it('SAS가 별도로 거래할 수 있는 ATL 원픽과 SAS가 내보내는 원픽을 이중 계상하지 않는다', () => {
    expect(sourceGuaranteed('SAS', 2027)).toBe(false);
    expect(sourceGuaranteed('LAC', 2027)).toBe(true);
  });
});
