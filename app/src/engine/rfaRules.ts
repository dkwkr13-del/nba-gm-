import type { FaContractOffer, FreeAgencyState, FreeAgent, Player } from '../types/game';
import { addDaysIso } from '../utils/format';

export type ReceiptPeriod = 'am' | 'pm';

/** CBA 제11조 5(g),(i). 동부시간 정오에 모라토리엄이 풀리므로 6일 첫 접수는 오후다. */
export function rfaClock(market: FreeAgencyState, selected: ReceiptPeriod = 'pm') {
  const { currentDate: date, moratoriumEndDate: lift } = market;
  const period =
    date < lift
      ? ('moratorium' as const)
      : date === lift || selected !== 'am'
        ? ('pm' as const)
        : ('am' as const);
  return {
    rfaReceipt: { date, period },
    rfaMatchDeadline:
      period === 'moratorium' ? market.offseasonYear + '-07-07' : addDaysIso(date, period === 'am' ? 1 : 2),
  };
}

export function receiptLabel(receipt: FaContractOffer['rfaReceipt']) {
  if (!receipt) return '기존 저장에 통보된 일정';
  const stamp =
    receipt.period === 'moratorium' ? '모라토리엄' : receipt.period === 'am' ? '정오 전' : '정오 이후';
  return receipt.date + ' ' + stamp + ' 접수';
}

export function isOutsideRfa(f: FreeAgent, teamId: string) {
  return Boolean(f.isRfa && f.prevTeamId && f.prevTeamId !== teamId && !f.renounced);
}

export function limitedOfferSheet(f: FreeAgent, teamId: string) {
  const years = f.serviceRecord?.total ?? f.serviceYears ?? f.rookieMeta?.yearsPro;
  return isOutsideRfa(f, teamId) && (years === 1 || years === 2);
}

export function canAdvanceMarket(market: FreeAgencyState) {
  return market.currentDate < market.closingDate || market.offers.some((o) => o.status === 'offer_sheet_rfa');
}

export function incomingSheet(market: FreeAgencyState, players: FreeAgent[], club: string | null) {
  if (!club) return;
  return market.offers
    .filter(
      (o) =>
        o.status === 'offer_sheet_rfa' &&
        o.teamId !== club &&
        players.some((p) => p.id === o.faId && p.prevTeamId === club)
    )
    .sort((a, b) => (a.rfaMatchDeadline ?? '').localeCompare(b.rfaMatchDeadline ?? ''))[0];
}

function followingYear(date: string) {
  return Number(date.slice(0, 4)) + 1 + date.slice(4);
}

/** 제11조 5(g),(h). 잔류·이적 양쪽에 공통으로 적용하는 계약 변경 금지 기간. */
export function sheetAmendmentDate(p: Player, date: string) {
  const signed = p.contractHistory?.find(
    (h) => (h.type === 'rfa_match' || h.offerSheet) && h.date <= date && date < followingYear(h.date)
  );
  return signed && followingYear(signed.date);
}

/** CBA 제11조 5(j). 동의권은 매칭 구단에만, 원제안 구단 송출 금지는 거래를 거쳐도 적용한다. */
export function rfaTradeTerms(p: Player, date: string) {
  const events = p.contractHistory ?? [];
  const match = events.find(
    (h) =>
      h.type === 'rfa_match' &&
      h.matchedBidder &&
      h.date <= date &&
      Number(h.date.slice(0, 4)) >= Number(date.slice(0, 4)) - 1
  );
  if (!match?.matchedBidder) return;
  const until = followingYear(match.date);
  if (date >= until) return;
  return {
    bidder: match.matchedBidder,
    until,
    consent: !events.some((h) => h.type === 'trade' && h.date >= match.date && h.date <= date),
  };
}
