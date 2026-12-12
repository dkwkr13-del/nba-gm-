import { describe, it, expect } from 'vitest';
import data from '../../data/leagueData.json';
import type {
  CBAConfig,
  Team,
  MultiTeamTradeProposal as Deal,
  TradePickTransfer,
  DraftPickSlot,
} from '../../types/game';
import {
  applyLedger,
  closeLedger,
  draftDistribution,
  freezeOrder,
  ledgerOf,
  ledgerSlots,
  marketable,
  pickId,
  seedLedger,
  validateLedger,
  type PickSwap,
} from '../pickLedger';
import { applyMultiTeamTrade, validateMultiTeamTradeCBA } from '../tradeEngine';
import { negotiate, canSign } from '../negotiation';
import { runDraftLottery } from '../draftOrder';

const cba = data.cba as CBAConfig;
const seed = (stock = false) => {
  const teams = structuredClone(data.teams) as unknown as Team[];
  for (const t of teams)
    if (!stock) {
      t.hardCap = null;
      t.payroll = 130_000_000;
      t.players = t.players.filter((p) => !p.isTwoWay).slice(0, 12);
      t.players.forEach((p, i) => {
        p.salary = 5_000_000;
        p.age = 26;
        p.ovr = 72 + i;
        p.injury = null;
      });
    }
  return seedLedger(teams, 2027, stock);
};
const map = (t: Team[]) => new Map(t.map((c) => [c.id, c]));
const offer = (
  year: number,
  levels?: number[],
  fallback: 'void' | 'oneSecond' | 'twoSeconds' = 'void',
  from = 'BOS',
  to = 'BKN'
): TradePickTransfer => ({
  fromTeamId: from,
  toTeamId: to,
  year: String(year),
  round: '1R',
  desc: '1R',
  assetId: pickId(from, year, 1),
  protection: levels ? { levels, fallback } : undefined,
});
const reasons = (teams: Team[], ...picks: TradePickTransfer[]) =>
  validateLedger(
    map(teams),
    { teamIds: ['BOS', 'BKN'], playerTransfers: [], pickTransfers: picks },
    2026,
    cba
  );
const list = (teams: Team[], first = 'BOS', position = 1) => {
  const order = teams.map((t) => t.id).filter((id) => id !== first);
  order.splice(position - 1, 0, first);
  return [...order, ...order].map(
    (id, i): DraftPickSlot => ({
      originalTeamId: id,
      ownerTeamId: id,
      pickNumber: i + 1,
      round: i < 30 ? 1 : 2,
    })
  );
};
const unique = (teams: Team[]) => {
  const ids = teams.flatMap((t) => ledgerOf(t).assets.map((p) => p.id));
  expect(new Set(ids).size).toEqual(ids.length);
  expect(ids.length).toBe(420);
};
const draw = (teams: Team[], year: number, rank = 1) => {
  const slots = ledgerSlots(list(teams, 'BOS', rank), teams, year);
  closeLedger(teams, year, slots, cba);
  unique(teams);
  return slots.find((p) => p.originalTeamId === 'BOS' && p.round === 1)!;
};
describe('보호, 교환 및 양도 원장', () => {
  it('한 장의 다년 예약은 합법이고, 독립된 이웃 연도 양도와 이중 사용은 금지한다', () => {
    const t = seed();
    const protectedFirst = offer(2027, [10, 5, 0]);
    expect(reasons(t, protectedFirst)).toEqual([]);
    expect(reasons(t, protectedFirst, offer(2028)).join()).toMatch(/겹칩니다/);
    expect(reasons(t, protectedFirst, offer(2030)).join()).toMatch(/스텝이언/);
    expect(reasons(t, offer(2027), offer(2028), offer(2027, undefined, 'void', 'BKN', 'BOS'))).toEqual([]);
    expect(reasons(t, offer(2033, [3, 0]))).not.toEqual([]);
    expect(reasons(t, offer(2027, [8]))).not.toEqual([]);
    expect(reasons(t, offer(2033, [3], 'twoSeconds'))).not.toEqual([]);
    applyLedger(t, [protectedFirst]);
    expect(reasons(t, offer(2029))).not.toEqual([]);
    expect(reasons(t, offer(2030)).join()).toMatch(/스텝이언/);
  });
  it('같은 추첨 미리보기는 순수하다. Top 경계에 걸리면 이월, 해제 시 후속 예약이 전부 풀린다', () => {
    const teams = seed();
    applyLedger(teams, [offer(2027, [10, 5, 3], 'twoSeconds')]);
    const first = ledgerOf(teams[0]);
    const before = structuredClone(first);
    const pre = ledgerSlots(list(teams), teams, 2027);
    expect(ledgerSlots(list(teams), teams, 2027)).toEqual(pre);
    expect(first).toEqual(before);
    expect(draw(teams, 2027, 10).ownerTeamId).toBe('BOS');
    expect(first.debts[0].levels).toEqual([5, 3]);
    expect(draw(teams, 2028, 6).ownerTeamId).toBe('BKN');
    expect(first.debts).toHaveLength(0);
    expect(first.assets.every(marketable)).toBe(true);
    const restored = structuredClone(teams);
    expect(draw(restored, 2029).ownerTeamId).toBe('BOS');
    closeLedger(restored, 2029, [], cba);
    unique(restored);
    expect(ledgerOf(restored[0]).history).toHaveLength(6);
  });
  it('마지막 보호가 발동하면 같은 해와 다음 해의 대체 2R 두 장만 양도한다', () => {
    const t = seed();
    applyLedger(t, [offer(2027, [14, 5], 'twoSeconds')]);
    for (const y of [2027, 2028, 2029]) {
      const slots = ledgerSlots(list(t), t, y);
      const ids = slots.filter((p) => p.originalTeamId === 'BOS').map((p) => p.ownerTeamId);
      expect(ids).toEqual(y === 2027 ? ['BOS', 'BOS'] : ['BOS', 'BKN']);
      closeLedger(t, y, slots, cba);
      unique(t);
    }
    expect(ledgerOf(t[0]).debts).toHaveLength(0);
  });
  it('보호된 1순위를 빼고 나머지를 중복 수령 순서대로 정산한다', () => {
    const inputs = ['BOS', 'CHI', 'DET', 'IND'].map((from) => ({
      assetId: pickId(from, 2027, 1),
      from,
      protect: from === 'BOS' ? 1 : 0,
    }));
    const swap = { inputs, year: 2027, order: ['CHI', 'CHI', 'BOS', 'IND'] };
    const slots = draftDistribution(swap, Object.fromEntries(inputs.map((a, i) => [a.assetId, i + 1])));
    expect(slots.map((s) => s.to)).toEqual(['BOS', 'CHI', 'CHI', 'IND']);
    const t = seed();
    applyLedger(t, [], swap);
    const out = ledgerSlots(list(t), t, 2027);
    expect(
      out
        .filter((p) => p.round === 1 && inputs.some((v) => v.from === p.originalTeamId))
        .map((p) => p.ownerTeamId)
    ).toEqual(['BOS', 'CHI', 'CHI', 'IND']);
    closeLedger(t, 2027, out, cba);
    expect(ledgerOf(t[0]).swaps).toEqual([]);
  });
  it('4구단 선수·스왑·보호 픽 협상은 전원 승인하고 서명 때 수령 순서와 보호 조건을 다시 검사한다', () => {
    const teams = seed(),
      ids = ['BOS', 'BKN', 'NYK', 'PHI'];
    const ctx = { teams, seasonStartYear: 2026, cba, userTeamId: 'BOS', currentDate: '2026-10-01' };
    const swap: PickSwap = {
      year: 2027,
      inputs: ids.map((from) => ({ assetId: pickId(from, 2027, 1), from, protect: 0 })),
      order: [...ids.slice(1), 'BOS'],
    };
    const tx: Deal = {
      teamIds: ids,
      swap,
      playerTransfers: ids.map((fromTeamId, i) => ({
        fromTeamId,
        toTeamId: ids[(i + 1) % 4],
        playerId: teams[i].players[1].id,
      })),
      pickTransfers: [
        offer(2028, [10, 0]),
        offer(2031, undefined, 'void', 'BOS', 'NYK'),
        offer(2033, undefined, 'void', 'BOS', 'PHI'),
      ],
    };
    expect(validateMultiTeamTradeCBA(map(teams), tx, cba, ctx.currentDate).reasons).toEqual([]);
    expect(canSign(ctx, tx)).toBe(false);
    const agreed = negotiate(ctx, tx)!;
    expect(canSign({ ...ctx, teams: agreed }, tx)).toBe(true);
    const change = structuredClone(tx);
    change.swap!.order.reverse();
    expect(canSign({ ...ctx, teams: agreed }, change)).toBe(false);
    const other = structuredClone(tx);
    other.pickTransfers[0].protection!.levels[0] = 5;
    expect(canSign({ ...ctx, teams: agreed }, other)).toBe(false);
    const { teams: next } = applyMultiTeamTrade(agreed, tx, ctx.currentDate, '2026-27', false);
    expect(ledgerOf(teams[0]).swaps).toHaveLength(0);
    expect(ledgerOf(next[0]).swaps).toHaveLength(1);
    expect(ledgerOf(next[0]).debts).toHaveLength(1);
    expect(next[1].players.some((p) => p.id === tx.playerTransfers[0].playerId)).toBe(true);
    unique(next);
  });
  it('2차 에이프런 초과 후 7년차 동결, 추가 두 번 초과 시 맨 뒤, 세 번 미만 유지 시 해제', () => {
    const t = seed();
    t[0].payroll = cba.secondApron + 1;
    expect(reasons(t, offer(2033))).not.toEqual([]);
    draw(t, 2027);
    const under = structuredClone(t);
    under[0].payroll = cba.firstApron;
    for (const y of [2028, 2029]) draw(t, y);
    expect(
      freezeOrder(
        t.map((c) => c.id),
        t,
        2034
      ).at(-1)
    ).toBe('BOS');
    for (const y of [2028, 2029, 2030]) draw(under, y);
    expect(ledgerOf(under[0]).assets.find((p) => p.id === 'BOS:2034:1')?.frozen).toBe(false);
  });
  it('실제 초기 권리 7년과 이후 보충분을 중복 없이 추첨하고 몰수는 4개 시즌만 적용한다', () => {
    const teams = seed(true);
    for (let y = 2027; y < 2038; y++) {
      const { pickSlots } = runDraftLottery(teams, y, []);
      expect(pickSlots).toHaveLength(y >= 2030 && y <= 2033 ? 59 : 60);
      expect(new Set(pickSlots.map((p) => p.pickNumber)).size).toBe(pickSlots.length);
      expect(pickSlots.every((p) => teams.some((t) => t.id === p.ownerTeamId))).toBe(true);
      closeLedger(teams, y, pickSlots, cba);
      unique(teams);
    }
  });
});
