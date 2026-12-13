import type { Team, Player, CBAConfig, FreeAgent } from '../types/game';
import { convertTwoWay } from './twoWaySeason';
import { openingPlayer } from './contractRecord';
import { bookRelease, releaseQuote, payroll } from './financeBook';
import { computeTeamOvr } from '../utils/format';
import { releasedPlayer } from './draftNight';

// 2026 원자료의 기준일 차이로 생긴 정원 문제만 새 게임의 첫 캠프에서 정리한다.
const year = 2026;
const date = '2026-10-01';
export function openingChoices(t: Team) {
  const count = t.players.filter((p) => !p.isTwoWay).length;
  const excess = count > 15;
  if (count === 14 || count === 15) return;
  const penalty = (p: Player) =>
    p.ovr +
    (p.age < 23 ? 1 : 0) +
    (/\bRS\b/.test(p.contract) ? 30 : 0) +
    releaseQuote(p, year, false, 0, date).total / 1e7;
  const players = t.players
    .filter((p) => (excess ? !p.isTwoWay : p.isTwoWay))
    .map(openingPlayer)
    .sort((a, b) => (excess ? penalty(a) - penalty(b) : b.ovr - a.ovr || a.age - b.age));
  return { count, excess, players };
}
export function arrangeOpening(t: Team, fa: FreeAgent[], c: CBAConfig, selected?: string) {
  // 2026 원자료의 확정 급여 보정은 선수 정원이 이미 맞는 구단에도 적용된다.
  t.payroll = payroll(t);
  const choices = openingChoices(t);
  if (!choices) return;
  const p = choices.players.find((p) => p.id === selected) ?? choices.players[0];
  if (!p) return;
  if (choices.excess) {
    bookRelease(t, p, year, '캠프 정원 조정', false, 0, date);
    t.players = t.players.filter((v) => v.id !== p.id);
    t.starterIds = t.starterIds?.filter((id) => id !== p.id);
    t.payroll = payroll(t);
    t.teamOvr = computeTeamOvr(t.players);
    fa.push({ ...releasedPlayer(p, t, year, c), note: t.id + ' 개막 캠프 정원 조정' });
  } else {
    const error = convertTwoWay(t, p.id, c, year, date, 1);
    if (error) throw Error(error);
  }
  return p.name + ' · ' + (choices.excess ? '방출 및 잔여 보장액 정산' : '1년 정규 계약 전환');
}
