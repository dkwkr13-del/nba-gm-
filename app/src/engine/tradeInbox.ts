import type { InboxMessage, MultiTeamTradeProposal } from '../types/game';
import type { GameStore } from '../store/gameStore';
import { tableKey } from './negotiation';
import { getTradablePicks } from './tradeEngine';

type Context = Pick<
  GameStore,
  'currentDate' | 'userTeamId' | 'teams' | 'inbox' | 'counterOfferDraft' | 'seasonStartYear'
>;

// 받은 제안에서 시작한 협상만 연결한다. 같은 팀과 다른 선수를 논의할 수도 있다.
export function sourceOffer(s: Context, proposal: MultiTeamTradeProposal, signing = false) {
  const owner = s.teams.find((t) => t.id === s.userTeamId);
  const prior = owner?.tradeTalks?.[tableKey(proposal.teamIds)];
  const stored =
    prior && prior.status !== 'closed' && prior.expires >= s.currentDate ? prior.sourceMessage : undefined;
  const id = signing ? stored : (s.counterOfferDraft?.inboxMessageId ?? stored);
  if (!id) return;
  const original = s.inbox.find((m) => m.id === id)?.tradeOffer;
  if (
    !original ||
    original.status !== 'pending' ||
    original.expiresDate < s.currentDate ||
    !proposal.teamIds.includes(original.proposingTeamId)
  )
    return;
  const same = (a: { fromTeamId: string; toTeamId: string }, b: { fromTeamId: string; toTeamId: string }) =>
    a.fromTeamId === b.fromTeamId && a.toTeamId === b.toTeamId;
  const involved =
    original.proposal.playerTransfers.some((a) =>
      proposal.playerTransfers.some((b) => same(a, b) && a.playerId === b.playerId)
    ) ||
    original.proposal.pickTransfers.some((a) =>
      proposal.pickTransfers.some(
        (b) =>
          same(a, b) &&
          a.year === b.year &&
          a.round === b.round &&
          (a.assetId ? a.assetId === b.assetId : a.desc === b.desc)
      )
    );
  return involved ? original : undefined;
}

function stillOwned(s: Context, deal: MultiTeamTradeProposal) {
  const team = (id: string) => s.teams.find((t) => t.id === id);
  const holds = (id: string, assetId: string) =>
    team(id)?.picks.ledger?.assets.some((a) => a.id === assetId && !a.lock && !a.frozen && !a.forfeit);
  return (
    deal.playerTransfers.every((a) => team(a.fromTeamId)?.players.some((p) => p.id === a.playerId)) &&
    deal.pickTransfers.every((a) => {
      const from = team(a.fromTeamId);
      if (!from) return false;
      if (a.assetId && from.picks.ledger) return holds(from.id, a.assetId);
      // 과거 저장에는 동일 연도 원픽 ID가 없다. 존재하지 않는 조합만 확실히 만료한다.
      return getTradablePicks(from, s.seasonStartYear).some((b) => b.year === a.year && b.round === a.round);
    }) &&
    (!deal.swap || deal.swap.inputs.every((a) => holds(a.from, a.assetId)))
  );
}

function invalidate(s: Context, m: InboxMessage): InboxMessage {
  const offer = m.tradeOffer;
  if (!offer || offer.status !== 'pending') return m;
  const elapsed = offer.expiresDate < s.currentDate;
  if (!elapsed && stillOwned(s, offer.proposal)) return m;
  return {
    ...m,
    tradeOffer: { ...offer, status: 'expired' },
    requiresAction: false,
    resolvedChoiceLabel: elapsed ? '기한 만료' : '선수나 지명권의 소유 구단이 달라져 제안 종료',
  };
}

// 실제 이적, 웨이버, 저장 복원에서 같은 규칙으로 정리한다.
// 선수나 자산이 돌아오더라도 종료된 요청은 되살리지 않는다. 다른 협상의 서명 권한도 만들지 않는다.
export function reconcileOffers(s: Context): Partial<Context> {
  const patch: Partial<Context> = {};
  const user = s.teams.find((t) => t.id === s.userTeamId);
  const talks = user?.tradeTalks;
  if (!s.counterOfferDraft && !talks && !s.inbox.some((m) => m.tradeOffer?.status === 'pending'))
    return patch;
  const inbox = s.inbox.map((m) => invalidate(s, m));
  if (inbox.some((m, i) => m !== s.inbox[i])) patch.inbox = inbox;
  const active = (id: string) => inbox.some((m) => m.id === id && m.tradeOffer?.status === 'pending');
  if (s.counterOfferDraft && !active(s.counterOfferDraft.inboxMessageId)) patch.counterOfferDraft = null;
  if (user && talks) {
    const keep = Object.entries(talks).filter(
      ([, talk]) =>
        talk.expires >= s.currentDate &&
        (!talk.sourceMessage || active(talk.sourceMessage)) &&
        stillOwned(s, talk.offer)
    );
    if (keep.length !== Object.keys(talks).length)
      patch.teams = s.teams.map((t) => (t === user ? { ...user, tradeTalks: Object.fromEntries(keep) } : t));
  }
  return patch;
}
