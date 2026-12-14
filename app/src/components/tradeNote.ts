import type { CBAConfig, Player } from '../types/game';
import { rfaTradeTerms } from '../engine/rfaRules';
import { leagueYear } from '../engine/financeBook';
import {
  hasConsentRight,
  incomingValue,
  outgoingValue,
  tradeRestriction,
  tradeWindow,
} from '../engine/tradeRules';
import { getTradeDeadlineDate } from '../engine/tradeEngine';
import { formatMillions } from '../utils/format';

export function tradeNote(p: Player, date: string, cba: CBAConfig) {
  const year = leagueYear(date);
  const restriction = tradeRestriction(p, date);
  if (restriction) {
    const window = tradeWindow(p);
    if (
      window &&
      date < window.until &&
      window.until > getTradeDeadlineDate(year) &&
      window.until < year + 1 + '-06-25'
    ) {
      return { blocked: true, text: window.reason + ' · ' + window.until + ' 해제 (거래 마감 이후)' };
    }
    return { blocked: true, text: restriction.slice((p.name + ' · ').length) };
  }
  const notes = [];
  const match = rfaTradeTerms(p, date);
  if (match)
    notes.push(
      (match.consent ? '매칭 후 동의 필요 · ' : '') + match.bidder + ' 이적은 ' + match.until + '부터'
    );
  if (hasConsentRight(p, year)) notes.push('이적 동의 필요 · 이적 시 버드 연차 초기화');
  const value = outgoingValue(p, date),
    cost = incomingValue(p, year, cba);
  if (value !== p.salary) notes.push('송출 인정 ' + formatMillions(value));
  if (cost !== p.salary) notes.push('영입 매칭 ' + formatMillions(cost));
  return { blocked: false, text: notes.join(' · ') };
}
