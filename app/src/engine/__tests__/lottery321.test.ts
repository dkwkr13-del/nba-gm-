import { describe, it, expect } from 'vitest';
import data from '../../data/leagueData.json';
import { lotterySeeds, projectedSlots, runDraftLottery } from '../draftOrder';
import { applyLedger, ledgerOf, seedLedger, validateLedger, debtFor } from '../pickLedger';
import { initializePlayoffs } from '../playoffs';
import { draw321 } from '../lottery321';
import type { Team, DraftProspect, CBAConfig, MultiTeamTradeProposal } from '../../types/game';

const fixture = () => {
  const teams = seedLedger(
    (data.teams as unknown as Team[]).map((team, i, all) => {
      const target = ['UTA', 'WAS'].includes(team.id)
        ? 0
        : all.filter((other, j) => j < i && other.conference === team.conference).length;
      return {
        ...team,
        wins: target + 10,
        losses: 72 - target,
        pointsFor: 10000 + i,
        pointsAgainst: 10000,
        players: [],
        picks: { ...team.picks },
      };
    }),
    2027
  );
  const playoffs = initializePlayoffs(teams);
  for (const game of playoffs.series) game.winnerId = game.lowSeedId;
  return { teams, playoffs };
};
const classOf = (classSeed: string) => [{ classSeed }] as DraftProspect[];
const cba = data.cba as CBAConfig;
describe('2027년 3-2-1 추첨', () => {
  it('7·8위 패자, 9·10위 모두와 플레이인 밖 10팀에 37개를 준다', () => {
    const { teams, playoffs } = fixture();
    const { lottery, rest } = lotterySeeds(teams, playoffs);
    expect(lottery).toHaveLength(16);
    expect(new Set([...lottery.map((v) => v.id), ...rest])).toHaveLength(30);
    expect(lottery.reduce((sum, v) => sum + v.weight, 0)).toBe(37);
    expect(lottery.filter((v) => v.group === 'floor')).toHaveLength(3);
    expect(lottery.filter((v) => v.weight === 3)).toHaveLength(7);
    for (const conf of [playoffs.eastSeeds, playoffs.westSeeds]) {
      const weight = (n: number) => lottery.find((v) => v.id === conf[n - 1])?.weight;
      expect([7, 8, 9, 10].map(weight)).toEqual([1, undefined, 2, 2]);
    }
    expect(lottery.find((v) => v.id === 'WAS')?.earliest).toBe(2);
    expect(lottery.find((v) => v.id === 'UTA')?.earliest).toBe(6);
    expect(lottery.reduce((n, v) => n + (v.firstWeight ?? 0), 0)).toBeCloseTo(1000);
  });
  it('정규시즌 동률과 7·8위전 이후에도 예상표에서 원픽이 중복되지 않는다', () => {
    const { teams } = fixture();
    for (const team of teams) {
      team.wins = 0;
      team.losses = 0;
    }
    const slots = projectedSlots(teams, 2027);
    expect(slots).toHaveLength(60);
    expect(new Set(slots.map((s) => s.round + s.originalTeamId))).toHaveLength(60);
    const field = lotterySeeds(teams).lottery;
    expect(field.filter((v) => v.provisional)).toHaveLength(2);
  });
  it('추첨 4096회에서 12순위 하한과 연속 제한을 지키고 나머지도 16순위까지 뽑는다', () => {
    const { teams, playoffs } = fixture();
    const { lottery } = lotterySeeds(teams, playoffs);
    const first = new Map<string, number>();
    for (let i = 0; i < 4096; i++) {
      const ids = draw321(lottery, '구간/' + i);
      if (
        new Set(ids).size !== 16 ||
        ids.length !== 16 ||
        lottery.some(
          (v) => ids.indexOf(v.id) + 1 < (v.earliest ?? 1) || (v.group === 'floor' && ids.indexOf(v.id) > 11)
        )
      )
        throw Error('추첨 순서 ' + i);
      first.set(ids[0], (first.get(ids[0]) ?? 0) + 1);
    }
    expect(first.size).toBe(14);
    for (const row of lottery)
      expect(Math.abs((first.get(row.id) ?? 0) / 4096 - (row.firstWeight ?? 0) / 1000)).toBeLessThan(0.018);
  });
  it('2라운드 앞 16장은 원구단 추첨 역순이며 정산과 저장 복원 뒤에도 같은 결과다', () => {
    const { teams, playoffs } = fixture();
    const draw = runDraftLottery(teams, 2027, classOf('repeat'), playoffs);
    expect(draw).toEqual(runDraftLottery(structuredClone(teams), 2027, classOf('repeat'), playoffs));
    const picks = draw.pickSlots;
    const first = picks.slice(0, 16).map((s) => s.originalTeamId);
    expect(picks.slice(30, 46).map((s) => s.originalTeamId)).toEqual(first.reverse());
    expect(picks.slice(16, 30).map((s) => s.originalTeamId)).toEqual(
      picks.slice(46).map((s) => s.originalTeamId)
    );
    for (const row of draw.lottery!) {
      expect(row.second).toBe(47 - row.finish);
      expect(picks[row.finish - 1].originalTeamId).toBe(row.id);
    }
  });
  it('권리자를 따라 제한이 이동하지 않는다. 작년 1위와 최근 두 번 5위 이내는 원팀 기록으로 판정한다', () => {
    const { teams, playoffs } = fixture();
    const field = lotterySeeds(teams, playoffs, 'test', 2029).lottery;
    const [a, b, c] = field.map((v) => teams.find((t) => t.id === v.id)!);
    for (const [t, year, n] of [
      [a, 2028, 1],
      [b, 2027, 5],
      [b, 2028, 3],
    ] as const) {
      ledgerOf(t).history.push({ round: 1, originalTeamId: t.id, ownerTeamId: c.id, year, pickNumber: n });
    }
    const result = lotterySeeds(teams, playoffs, 'test', 2029);
    expect([a, b, c].map((t) => result.lottery.find((v) => v.id === t.id)?.earliest)).toEqual([2, 6, 1]);
  });
  it('종전 원장을 불러오면 14팀 제도를 유지하고, 새 원장에서는 2030년부터 가상 연장한다', () => {
    const { teams, playoffs } = fixture();
    expect(lotterySeeds(teams, playoffs, 'test', 2030).lottery).toHaveLength(16);
    teams.forEach((t) => (ledgerOf(t).revision = 11));
    expect(lotterySeeds(teams, playoffs, 'test', 2027).lottery).toHaveLength(14);
  });
  it('맨 뒤 배정 팀과 연속 지명 제한 팀이 겹쳐도 2순위와 6순위 자격을 앞당기지 않는다', () => {
    const { teams, playoffs } = fixture();
    const year = 2034;
    const field = lotterySeeds(teams, playoffs, 'final', year).lottery;
    const club = (i: number) => teams.find((t) => t.id === field[i].id)!;
    const frozen = club(4);
    ledgerOf(frozen).freeze = [{ year, over: 2, under: 0, last: true }];
    for (const [index, when, n] of [
      [0, 2033, 1],
      [1, 2032, 4],
      [1, 2033, 2],
    ] as const) {
      const t = club(index);
      ledgerOf(t).history.push({
        year: when,
        round: 1,
        originalTeamId: t.id,
        ownerTeamId: frozen.id,
        pickNumber: n,
      });
    }
    const actual = lotterySeeds(teams, playoffs, 'final', year).lottery;
    expect(actual.find((r) => r.id === frozen.id)!.firstWeight).toBe(0);
    expect(actual.reduce((v, a) => v + (a.firstWeight ?? 0), 0)).toBeCloseTo(1000);
    for (let i = 0; i < 144; i++) {
      const order = runDraftLottery(teams, year, classOf('freeze' + i), playoffs);
      const n = (id: string) =>
        order.pickSlots.find((row) => row.originalTeamId === id && row.round === 1)!.pickNumber;
      expect(n(frozen.id)).toBe(30);
      expect(n(club(0).id)).toBeGreaterThan(1);
      expect(n(club(1).id)).toBeGreaterThan(5);
    }
  });
  it('신규 양도와 스왑 모두 Top 12~15를 차단하고 기존 MIA 보호는 보존한다', () => {
    const { teams } = fixture(),
      t = teams.find((v) => v.id === 'BOS')!;
    const p = ledgerOf(t).assets.find((v) => v.id === 'BOS:2027:1')!;
    const trade = (n: number) => ({
      fromTeamId: 'BOS',
      toTeamId: 'BKN',
      year: '2027',
      assetId: p.id,
      round: '1R' as const,
      desc: 'BOS',
      protection: { levels: [n], fallback: 'void' as const },
    });
    const proposal = (n: number) =>
      ({
        teamIds: ['BOS', 'BKN'],
        pickTransfers: [],
        swap: {
          year: 2027,
          order: ['BOS', 'BKN'],
          inputs: [
            { assetId: p.id, from: 'BOS', protect: n },
            { assetId: 'NYK:2027:1', from: 'BKN', protect: 0 },
          ],
        },
      }) as unknown as MultiTeamTradeProposal;
    for (const n of [12, 13, 14, 15]) {
      expect(debtFor(t, p, 'BKN', trade(n).protection, 2033)).toBeUndefined();
      expect(validateLedger(new Map(teams.map((v) => [v.id, v])), proposal(n), 2026, cba).join()).toContain(
        '12~15'
      );
      expect(() => applyLedger(teams, [trade(n)])).toThrow();
      expect(() => applyLedger(teams, [], proposal(n).swap)).toThrow();
    }
    expect(debtFor(t, p, 'BKN', trade(16).protection, 2033)?.levels).toEqual([16]);
    expect(
      ledgerOf(teams.find((t) => t.id === 'MIA')!).assets.find((a) => a.id === 'MIA:2027:1')?.lock
    ).toContain('1-14');
  });
});
