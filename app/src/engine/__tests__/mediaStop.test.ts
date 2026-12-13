import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { liveScores } from '../../store/seasonClock';
import type { GameResult } from '../../types/game';
import { useGameStore } from '../../store/gameStore';
import { nextWireAlert, emptyWire, type Card } from '../wireModel';
import { changeDesk } from '../newsWire';

const get = useGameStore.getState;
const save = get().saveToSlot;
const automatic = vi.fn(async (_slotId: number, _name?: string) => {});
beforeEach(() => {
  automatic.mockClear();
  useGameStore.setState({ saveToSlot: automatic });
});
afterEach(() => {
  useGameStore.setState({ saveToSlot: save });
});
const question = (id: string, deadline: string, team = 'BOS'): Card => ({
  id,
  deadline,
  scope: team,
  teams: [team],
  headline: '감독 해임',
  kind: 'report',
  topic: 'press',
  question: 'dismiss',
  body: '거취에 관한 질문',
  source: '알렉스 리',
  date: '2026-10-01',
  basis: '기자회견',
});
describe('일괄 진행 시 선택한 뉴스 알림', () => {
  it('이전 저장은 기본 해제이며 이미 답변한 질문·전 구단·마감 직전 알림을 반복하지 않는다', () => {
    const w = emptyWire();
    w.cards = [
      question('other', '2026-10-03', 'NYK'),
      question('new', '2026-10-08'),
      question('handled', '2026-10-04'),
      question('today', '2026-10-02'),
      question('first', '2026-10-06'),
    ];
    w.handled = ['handled'];
    expect(nextWireAlert(w, 'BOS', '2026-10-01')).toBeUndefined();
    w.stopOnNews = true;
    expect(nextWireAlert(w, null, '2026-10-01')).toBeUndefined();
    expect(nextWireAlert(w, 'BOS', '2026-10-01')).toEqual({
      date: '2026-10-05',
      id: 'first',
      reason: '내일 답변 마감',
    });
    expect(nextWireAlert(w, 'BOS', '2026-10-05')?.id).toBe('new');
    expect(nextWireAlert(w, 'BOS', '2026-10-08')).toBeUndefined();
  });
  async function assign() {
    await get().selectTeam('BOS');
    const lead = get().wire.cards.find((c) => c.kind === 'agent')!;
    await get().actOnNews({ type: 'ask', id: lead.id, route: 'cross' });
    const ticket = get().wire.pending[0];
    await get().actOnNews({ type: 'remind', enabled: true });
    return ticket;
  }
  it('진행 중 속보에는 지금까지 도착한 회신·메디컬과 공개 인사만 보인다', async () => {
    const query = await assign();
    const s = get();
    const team = s.teams.find((t) => t.id === 'BOS')!;
    const jobs = structuredClone(s.jobs!);
    const card = {
      id: 'office/2026-10-02/20',
      date: '2026-10-02',
      kind: '해임' as const,
      club: 'ATL',
      person: jobs.posts.ATL.coach!,
      role: 'coach' as const,
      detail: '성적',
    };
    jobs.events = [
      { ...card, club: 'SAC', private: true },
      { ...card, club: 'LAL', date: '2026-10-09' },
      card,
    ];
    const context = {
      from: s.currentDate,
      club: s.userTeamId,
      wire: s.wire,
      jobs,
      logs: [
        { id: 'medical', date: '2026-10-02', type: 'injury' as const, message: '[부상 발생] 재활 권고' },
      ],
    };
    const games = Array.from(
      { length: 4 },
      (_, i) =>
        ({
          date: '2026-10-02',
          homeTeamId: 'BOS',
          awayTeamId: 'NYK',
          homeScore: 100 + i,
          awayScore: 80,
        }) as GameResult
    );
    const early = liveScores('2026-10-02', 4, team, games, [], context);
    expect(early.feed.map((c) => c.kind)).toEqual(['메디컬', '인사', '경기', '경기']);
    expect(early.feed[1].text).toContain('ATL');
    expect(early.feed.some((c) => c.text.includes(query.article.headline))).toBe(false);
    const due = liveScores(query.due, 4, team, games, [], context);
    expect(due.feed[0]).toEqual({ kind: '취재', date: query.due, text: query.article.headline });
    const away = liveScores(
      query.due,
      4,
      s.teams.find((t) => t.id === 'LAL'),
      games,
      [],
      context
    );
    expect(away.feed.some((c) => c.kind === '취재' || c.kind === '메디컬')).toBe(false);
  });

  it('회신과 질문이 같은 날이면 질문을 먼저 열고 회신도 전달한다', async () => {
    const ticket = await assign();
    const wire = structuredClone(get().wire);
    wire.cards.unshift(
      question('press', new Date(Date.parse(ticket.due) + 86400000).toISOString().slice(0, 10))
    );
    useGameStore.setState({ wire });
    await get().advanceDays(7);
    expect(get().currentDate).toBe(ticket.due);
    expect(get().selectedNews).toBe('press');
    expect(get().wire.cards.some((v) => v.id === ticket.id)).toBe(true);
    expect(get().wire.pending).toEqual([]);
    expect(get().toast?.message).toContain('내일 답변 마감');
  });
  it('프리시즌 경기가 없더라도 다음 회신일까지만 진행하고 추가 진행을 막지 않는다', async () => {
    const ticket = await assign();
    expect(JSON.parse(get().exportCurrentSave()!).state.wire.stopOnNews).toBe(true);
    automatic.mockClear();
    await get().simToRegularSeasonEnd();
    expect(automatic).toHaveBeenCalledExactlyOnceWith(0, '자동 저장 (AUTO)');
    const state = get();
    expect(state.currentDate).toBe(ticket.due);
    expect(state.activeTab).toBe('news');
    expect(state.selectedNews).toBe(ticket.id);
    expect(state.wire.cards.filter((c) => c.id === ticket.id)).toHaveLength(1);
    expect(state.playoffs).toBeNull();
    expect(state.toast?.message).toContain('취재 회신');
    await state.advanceDays(1);
    expect(get().currentDate > ticket.due).toBe(true);
  });
  it('끄고 진행하면 그대로 도착하며 지정일보다 이른 요청은 막지 않는다', async () => {
    const ticket = await assign();
    const s = get();
    expect(changeDesk(s, { type: 'remind', enabled: false }).wire?.stopOnNews).toBe(false);
    await s.advanceDays(1);
    expect(get().currentDate).toBe('2026-10-02');
    expect(get().selectedNews).not.toBe(ticket.id);
    await get().actOnNews({ type: 'remind', enabled: false });
    await get().advanceDays(7);
    expect(get().currentDate).toBe('2026-10-09');
    expect(get().wire.stopOnNews).toBe(false);
  });
});
