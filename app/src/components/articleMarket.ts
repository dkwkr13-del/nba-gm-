import type { GameStore } from '../store/gameStore';
import { visible, type Card } from '../engine/wireModel';

// 시즌이 바뀌면 FA 번호가 바뀔 수 있다. 공개된 선수명만으로 동명이인을 연결하지 않는다.
export function articleFreeAgent(
  card: Card,
  { userTeamId, currentDate, freeAgents }: Pick<GameStore, 'userTeamId' | 'currentDate' | 'freeAgents'>
) {
  const id = card.subject;
  if (!id || !userTeamId || !visible(card, userTeamId) || card.date > currentDate) return;
  const matches = freeAgents.filter(
    (f) =>
      f.id === id || f.careerId === id || f.rookieMeta?.careerId === id || f.rookieMeta?.prospectId === id
  );
  return matches.length === 1 ? matches[0] : undefined;
}
