import type { CBAConfig, Player } from '../types/game';
import { leagueYear } from '../engine/financeBook';
import { hasConsentRight, incomingValue, outgoingValue, tradeRestriction } from '../engine/tradeRules';
import { formatMillions } from '../utils/format';

export function tradeNote(p: Player, date: string, cba: CBAConfig) {
  const restriction = tradeRestriction(p, date);
  if (restriction) return { blocked: true, text: restriction.slice((p.name + ' · ').length) };
  const year = leagueYear(date),
    notes = [];
  if (hasConsentRight(p, year)) notes.push('이적 동의 필요 · 이적 시 버드 연차 초기화');
  const value = outgoingValue(p, date),
    cost = incomingValue(p, year, cba);
  if (value !== p.salary) notes.push('송출 인정 ' + formatMillions(value));
  if (cost !== p.salary) notes.push('영입 매칭 ' + formatMillions(cost));
  return { blocked: false, text: notes.join(' · ') };
}
