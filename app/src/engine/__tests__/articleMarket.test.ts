import { describe, expect, it } from 'vitest';
import { useGameStore } from '../../store/gameStore';
import { articleFreeAgent } from '../../components/articleMarket';
import type { RookieCeilingProfile } from '../../types/game';

async function setup() {
  await useGameStore.getState().selectTeam('BOS');
  const s = useGameStore.getState();
  const card = s.wire.cards.find((c) => c.kind === 'agent' && c.scope === 'BOS')!;
  const fa = s.freeAgents.find((f) => f.id === card.subject)!;
  return { s, card, fa };
}

describe('기사에서 FA 협상 연결', () => {
  it('정정과 최초 주장에는 같은 선수를 연결하며 이직 전 내부 기사, 미래 기사에는 연결하지 않는다', async () => {
    const { s, card, fa } = await setup();
    expect(fa).toBeDefined();
    expect(articleFreeAgent(card, s)).toBe(fa);
    expect(articleFreeAgent({ ...card, kind: 'correction' }, s)).toBe(fa);
    expect(articleFreeAgent(card, { ...s, userTeamId: 'ATL' })).toBeUndefined();
    expect(articleFreeAgent({ ...card, date: '2099-01-01' }, s)).toBeUndefined();
  });
  it('시즌 결산 뒤 FA가 된 신인은 경력·유망주 번호로 찾고 동명이인·중복 번호는 고르지 않는다', async () => {
    const { s, card, fa } = await setup();
    const news = { ...card, topic: 'prospect' as const, subject: 'pro-71' };
    const similar = { ...fa, id: 'new', careerId: 'pro-11' };
    expect(articleFreeAgent(news, { ...s, freeAgents: [similar] })).toBeUndefined();
    const same = { ...fa, careerId: news.subject };
    expect(articleFreeAgent(news, { ...s, freeAgents: [similar, same] })).toBe(same);
    const rookie = {
      ...fa,
      rookieMeta: { prospectId: 'ncaa-9', careerId: 'pro-71' } as RookieCeilingProfile,
    };
    const market = { ...s, freeAgents: [similar, rookie] };
    expect(articleFreeAgent(news, market)).toBe(rookie);
    expect(articleFreeAgent({ ...news, subject: 'ncaa-9' }, market)).toBe(rookie);
    expect(articleFreeAgent(news, { ...s, freeAgents: [same, rookie] })).toBeUndefined();
    expect(articleFreeAgent(news, { ...s, freeAgents: [] })).toBeUndefined();
  });
});
