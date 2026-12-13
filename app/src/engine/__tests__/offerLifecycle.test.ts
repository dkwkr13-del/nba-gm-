import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InboxMessage, MultiTeamTradeProposal, PersistedGameSnapshot } from '../../types/game';
import { useGameStore } from '../../store/gameStore';
import * as saves from '../../store/saveLoad';
import { getTradablePicks } from '../tradeEngine';
import { tableKey } from '../negotiation';
import { sourceOffer } from '../tradeInbox';

const get = useGameStore.getState;
const saved = (): PersistedGameSnapshot => JSON.parse(get().exportCurrentSave()!);
const messages = () => get().inbox.filter((m) => m.tradeOffer);
const message = (id: string) => get().inbox.find((m) => m.id === id)!;
async function reload(snapshot = saved()) {
  get().returnToTeamSelect();
  await get().loadFromSlot({ snapshot, tab: 'news' });
  expect(get().userTeamId).toBe('BOS');
}
async function offers() {
  vi.spyOn(saves, 'saveSnapshot').mockResolvedValue(undefined);
  vi.spyOn(saves, 'listSaveMetas').mockResolvedValue([]);
  let seed = 137;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  });
  await get().selectTeam('BOS');
  await get().shopPlayerForOffers('bos-derrick-white');
  const proposals = messages();
  expect(proposals).toHaveLength(2);
  return proposals;
}
afterEach(() => {
  get().returnToTeamSelect();
  vi.restoreAllMocks();
});
function checkDone(first: InboxMessage, other: InboxMessage, type: 'accepted' | 'countered') {
  expect(message(first.id).tradeOffer?.status).toBe(type);
  expect(message(other.id).tradeOffer?.status).toBe('expired');
  expect(message(other.id).requiresAction).toBe(false);
  expect(message(other.id).resolvedChoiceLabel).toContain('소유');
  expect(get().counterOfferDraft).toBeNull();
  expect(get().leagueTrades).toHaveLength(1);
  expect(get().wire.cards.filter((c) => c.id === 'trade/' + get().leagueTrades[0].id)).toHaveLength(1);
}
describe('소식함과 이전 제안을 잇는 실제 거래', () => {
  it('동일 선수를 향한 오퍼 중 하나가 성사되면 경쟁 제안과 그 임시 역제안은 끝난다', async () => {
    const [one, two] = await offers();
    get().openCounterOfferInMachine(two.id);
    await get().acceptIncomingTradeOffer(one.id);
    checkDone(one, two, 'accepted');
    await get().acceptIncomingTradeOffer(two.id);
    get().openCounterOfferInMachine(two.id);
    checkDone(one, two, 'accepted');
  });
  it('제안 조건에 합의하고 저장한 뒤에도 원래 소식함과 단 한 건의 공시가 연결된다', async () => {
    const [one, two] = await offers();
    get().openCounterOfferInMachine(one.id);
    const p = one.tradeOffer!.proposal;
    await get().proposeTrade(p);
    await reload();
    expect(await get().executeMultiTeamTrade(p)).toBe(true);
    checkDone(one, two, 'countered');
    await reload();
    expect(await get().executeMultiTeamTrade(p)).toBe(false);
    checkDone(one, two, 'countered');
  });
  it('픽을 추가한 1차 역제안과 2차 합의의 원문을 각각 저장 복원해도 조건과 담당자가 맞는다', async () => {
    const [one, two] = await offers();
    const partner = one.tradeOffer!.proposingTeamId;
    const user = () => get().teams.find((t) => t.id === 'BOS')!;
    const other = () => get().teams.find((t) => t.id === partner)!;
    const proposal = structuredClone(one.tradeOffer!.proposal);
    const key = tableKey(proposal.teamIds);
    const session = () => user().tradeTalks?.[key];
    get().openCounterOfferInMachine(one.id);
    const pick = getTradablePicks(other()).find((p) => p.assetId === partner + ':2030:1')!;
    expect(pick).toBeDefined();
    proposal.pickTransfers.push({ ...pick, fromTeamId: partner, toTeamId: 'BOS' });
    await get().proposeTrade(proposal);
    expect(session()).toMatchObject({ status: 'open', round: 1, sourceMessage: one.id });
    const revised = session()!.counter!.proposal;
    expect(revised.pickTransfers).toHaveLength(2);
    expect(await get().executeMultiTeamTrade(revised)).toBe(false);
    await reload();
    expect(session()!.counter!.proposal).toEqual(revised);
    await get().proposeTrade(revised);
    expect(session()).toMatchObject({ status: 'agreed', round: 2, sourceMessage: one.id });
    await reload();
    expect(await get().executeMultiTeamTrade(session()!.offer)).toBe(true);
    checkDone(one, two, 'countered');
    for (const p of revised.pickTransfers) {
      const owners = get().teams.filter((t) => t.picks.ledger?.assets.some((a) => a.id === p.assetId));
      expect(owners.map((t) => t.id)).toEqual([p.toTeamId]);
    }
    expect(session()).toBeUndefined();
  });
  it('같은 거래처라도 자산을 전부 바꾼 새 제안은 기존 소식함을 처리하지 않는다', async () => {
    const [m] = await offers();
    get().openCounterOfferInMachine(m.id);
    const original = m.tradeOffer!.proposal;
    const revised = {
      ...original,
      playerTransfers: original.playerTransfers.map((t) => ({ ...t, playerId: 'different-' + t.playerId })),
    };
    expect(sourceOffer(get(), original)?.inboxMessageId).toBe(m.id);
    expect(sourceOffer(get(), revised)).toBeUndefined();
  });
  it('이전 백업을 불렀을 때 타 팀으로 넘어간 픽과 무관한 제안을 구별한다', async () => {
    const [one, two] = await offers();
    const before = saved();
    const team = before.state.teams.find((t) => t.id === 'BOS')!;
    const other = before.state.teams.find((t) => t.id === one.tradeOffer!.proposingTeamId)!;
    const pk = getTradablePicks(team).find((v) => v.assetId)!;
    const ledger = team.picks.ledger!;
    const asset = ledger.assets.find((a) => a.id === pk.assetId)!;
    ledger.assets = ledger.assets.filter((a) => a.id !== asset.id);
    other.picks.ledger!.assets.push(asset);
    const stored = before.state.inbox!.find((m) => m.id === one.id)!.tradeOffer!;
    stored.proposal.pickTransfers.push({ ...pk, fromTeamId: team.id, toTeamId: other.id });
    await reload(before);
    expect(message(one.id).tradeOffer?.status).toBe('expired');
    expect(message(two.id).tradeOffer?.status).toBe('pending');
    expect(message(two.id).requiresAction).toBe(true);
    expect(get().leagueTrades).toHaveLength(0);
  });
  it('원안을 거절하면 대기 중인 응답도 철회되고 거절을 다시 열 수 없다', async () => {
    const [one, two] = await offers();
    const p: MultiTeamTradeProposal = one.tradeOffer!.proposal;
    get().openCounterOfferInMachine(one.id);
    await get().proposeTrade(p);
    await get().rejectIncomingTradeOffer(one.id);
    get().openCounterOfferInMachine(one.id);
    expect(get().counterOfferDraft).toBeNull();
    expect(await get().executeMultiTeamTrade(p)).toBe(false);
    expect(message(one.id).tradeOffer?.status).toBe('rejected');
    expect(message(two.id).tradeOffer?.status).toBe('pending');
    expect(get().leagueTrades).toHaveLength(0);
  });
});
