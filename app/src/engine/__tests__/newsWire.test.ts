import { describe, it, expect } from 'vitest';
import { visible } from '../wireModel';
import { useGameStore } from '../../store/gameStore';
import { agentPitch, changeDesk, publishWire, remainingCalls } from '../newsWire';
import { agencyOf, agentKey, bond } from '../clubRelations';
import type { FaContractOffer, FreeAgencyState, SeasonHistoryRecord } from '../../types/game';
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const start = async () => {
  await useGameStore.getState().selectTeam('BOS');
  return useGameStore.getState();
};
describe('9단계 보도와 정보 검증', () => {
  it('캠프 개막에 근거 있는 소문과 에이전트 주장만 보내고 거래 원장을 바꾸지 않는다', async () => {
    const s = await start();
    expect(s.wire?.cards.length).toBeGreaterThan(2);
    const rumor = s.wire.cards.find((c) => c.kind === 'rumor')!;
    expect(s.teams.some((t) => t.players.some((v) => v.id === rumor.subject))).toBe(true);
    expect(s.leagueTrades).toHaveLength(0);
    expect(s.wire.cards.some((c) => c.kind === 'agent' && c.scope === 'BOS')).toBe(true);
    const again = publishWire(s, s);
    expect(again).toEqual(s.wire);
    expect(new Set(again.cards.map((c) => c.id)).size).toBe(again.cards.length);
  });
  it('연차 도약을 확인한 팀에는 내부 훈련 보고를 보내고 다른 팀의 공개 평가는 구분한다', async () => {
    const state = await start();
    const record = { season: state.season } as SeasonHistoryRecord;
    const s = { ...state, currentDate: '2028-06-25', seasonHistory: [record] };
    const growth = [
      {
        club: 'BOS',
        id: 'young',
        name: '전준',
        age: 22,
        before: 68,
        after: 74,
        gm: null,
        leap: {
          kind: 'third' as const,
          played: 42,
          minutes: 840,
          games: 5,
          summer: { year: 2027, points: 85, games: 5 },
        },
      },
      {
        club: 'DET',
        id: 'quiet',
        name: '이현',
        age: 22,
        before: 67,
        after: 75,
        gm: null,
        leap: { kind: 'third' as const, played: 40, minutes: 830, games: 0 },
      },
      {
        club: 'IND',
        id: 'public',
        name: '유형',
        age: 21,
        before: 71,
        after: 76,
        gm: null,
        leap: { kind: 'breakout' as const, played: 53, minutes: 700, games: 0 },
      },
      { club: 'ATL', id: 'normal', name: '조경', age: 21, before: 77, after: 81, gm: null },
    ];
    const next = { ...s, currentDate: '2028-06-30', seasonHistory: [{ ...record, growth }] };
    const wire = publishWire(s, next);
    const stories = wire.cards.filter((c) => c.id.startsWith('leap/'));
    expect(stories).toHaveLength(2);
    const own = stories.find((c) => c.subject === 'young')!;
    expect(own).toMatchObject({ topic: 'prospect', kind: 'internal', scope: 'BOS', date: next.currentDate });
    expect(own.headline).toContain('3년 차');
    expect(own.body).toContain('42경기');
    expect(own.body).toContain('서머리그');
    expect(visible(own, 'ATL')).toBe(false);
    const publicCard = stories.find((c) => c.subject === 'public')!;
    expect(publicCard.kind).toBe('report');
    expect(visible(publicCard, null)).toBe(true);
    expect(stories.map((c) => [c.headline, c.body, c.basis].join(' ')).join(' ')).not.toMatch(
      /OVR|성실|잠재|74|76|부상|아킬레스|피로/
    );
    const restored = { ...next, wire };
    expect(publishWire(restored, { ...restored, seasonHistory: copy(next.seasonHistory) })).toEqual(wire);
  });
  it('은퇴 명단이 확정될 때만 관심 선수의 발표를 한 번 싣고 의무 기록은 공개하지 않는다', async () => {
    const state = await start();
    const player = state.teams.find((t) => t.id === 'ATL')!.players[0];
    const record = { season: state.season } as SeasonHistoryRecord;
    const s = {
      ...state,
      currentDate: '2027-06-29',
      wire: { ...state.wire, people: [player.id] },
      seasonHistory: [record],
    };
    const retirement = { id: player.id, teamId: 'ATL', name: player.name, ovr: 75, age: 38, medical: true };
    const next = {
      ...s,
      currentDate: '2027-06-30',
      seasonHistory: [{ ...record, retirements: [retirement] }],
    };
    const wire = publishWire(s, next);
    const articles = wire.cards.filter((c) => c.subject === player.id && c.headline.includes('은퇴'));
    expect(articles).toHaveLength(1);
    expect(articles[0]).toMatchObject({ kind: 'official', date: next.currentDate, teams: ['ATL'] });
    expect(articles[0].body).not.toMatch(/부상|질병|재활|의학|수술|진단/);
    const reload = { ...next, seasonHistory: copy(next.seasonHistory), wire };
    expect(publishWire({ ...next, wire }, reload)).toEqual(wire);
  });
  it('교차 취재가 날짜를 건너뛰어도 기한 내 한 번만 도착하며 원문과 읽은 상태가 남는다', async () => {
    const s = await start();
    const c = s.wire.cards.find((v) => v.kind === 'agent')!;
    await s.actOnNews({ type: 'ask', id: c.id, route: 'cross' });
    const mid = useGameStore.getState();
    expect(mid.wire.pending).toHaveLength(1);
    expect(remainingCalls(mid.wire, mid.currentDate)).toBe(1);
    expect(changeDesk(mid, { type: 'ask', id: c.id, route: 'cross' }).error).toBeTruthy();
    const restored = { ...mid, wire: copy(mid.wire) };
    const next = { ...restored, currentDate: '2026-10-09' };
    const wire = publishWire(restored, next);
    expect(wire.cards.find((v) => v.id === c.id)).toEqual(c);
    expect(wire.read).toContain(c.id);
    const follow = wire.cards.filter((v) => v.parent === c.id);
    expect(follow).toHaveLength(1);
    expect(follow[0].date).toBe(mid.wire.pending[0].due);
    expect(follow[0].kind).toBe('correction');
    expect(wire.pending).toHaveLength(0);
    expect(publishWire({ ...next, wire }, { ...next, wire })).toEqual(wire);
    expect(changeDesk({ ...next, wire }, { type: 'respond', id: c.id, tone: 'guard' }).error).toBeTruthy();
    expect(s.leagueTrades).toEqual(next.leagueTrades);
  });
  it('구단 답변은 한 번만 적용되고 그 뒤 대리인과의 관계에 남는다', async () => {
    const s = await start();
    const card = s.wire.cards.find((v) => v.kind === 'agent')!;
    const who = agentKey(card.source);
    const trust = bond(s.teams.find((t) => t.id === 'BOS')!, who).trust;
    await s.actOnNews({ type: 'respond', id: card.id, tone: 'guard' });
    const after = useGameStore.getState();
    expect(bond(after.teams.find((t) => t.id === 'BOS')!, who).trust).toBeGreaterThan(trust);
    await after.actOnNews({ type: 'respond', id: card.id, tone: 'guard' });
    expect(useGameStore.getState().wire).toEqual(after.wire);
    expect(useGameStore.getState().teams).toEqual(after.teams);
  });
  it('경쟁 오퍼와 관심 문의를 분리하고 기자가 경쟁 구단의 비공개 금액이나 수락 점수를 노출하지 않는다', async () => {
    const s = await start();
    const fa = { ...s.freeAgents[0], summerInterest: ['ATL', 'DET'] };
    const offer = {
      id: 'o1',
      status: 'pending',
      faId: fa.id,
      teamId: 'ATL',
      teamAbbr: 'ATL',
      totalValue: 12345678,
      firstYearSalary: 12345678,
      years: 1,
      interestScore: 97,
      submittedDate: s.currentDate,
    } as FaContractOffer;
    const state = {
      ...s,
      freeAgency: {
        offers: [offer],
        completedSignings: [],
        currentDate: s.currentDate,
      } as unknown as FreeAgencyState,
    };
    const draft = agentPitch(s, fa),
      bid = agentPitch(state, fa);
    expect(draft.source).toBe(agencyOf(fa));
    expect(draft.body).not.toMatch(/서면 제안을 받/);
    expect(bid.body).toContain('서면 제안');
    expect(JSON.stringify(bid)).not.toMatch(/12345678|12\.35|12\.3M|97%|interestScore|ATL/);
    expect(
      agentPitch(
        { ...state, freeAgency: { ...state.freeAgency, offers: [{ ...offer, status: 'declined' }] } },
        fa
      )
    ).toEqual(draft);
  });
  it('실제 경기의 최종 점수와 관찰 보고만 발행하고 같은 결과를 재발행하지 않는다', async () => {
    const state = await start();
    const game = state.schedule.find((g) => g.homeTeamId === 'BOS' || g.awayTeamId === 'BOS')!;
    const finish = { ...game, played: true, homeScore: 119, awayScore: 114 };
    const next = {
      ...state,
      currentDate: game.date,
      schedule: state.schedule.map((g) => (g === game ? finish : g)),
    };
    const wire = publishWire(state, next);
    expect(wire.cards.filter((v) => v.topic === 'game' && v.headline.includes('119'))).toHaveLength(1);
    const replay = { ...next, wire };
    expect(publishWire(replay, replay)).toEqual(wire);
    expect(wire.cards.every((v) => v.date <= game.date)).toBe(true);
  });
});

describe('공식 결과와 과거 자료의 연결', () => {
  it('여러 달을 진행해도 40일 내 성사된 이적은 날짜와 영구 ID로 원보도에 연결된다', async () => {
    const s = await start();
    const root = s.wire.cards.find((v) => v.kind === 'rumor')!;
    const day = '2026-10-15';
    const tr = {
      id: 'deal-01',
      date: day,
      season: s.season,
      headline: '맞교환',
      teams: root.teams,
      isMultiTeam: false,
      isAiGenerated: true,
      summary: [
        {
          teamId: root.lead!.destination!,
          receivedPlayerIds: [root.subject!],
          receivedPlayers: [root.person!],
          receivedPicks: [],
        },
      ],
    };
    const next = { ...s, leagueTrades: [tr], currentDate: '2027-01-01' };
    const wire = publishWire(s, next);
    expect(wire.cards.find((c) => c.parent === root.id)).toMatchObject({
      date: day,
      kind: 'official',
      verdict: '공식 결론',
    });
    expect(wire.cards.find((c) => c.id === root.id)).toEqual(root);
    const unrelated = copy(tr);
    unrelated.summary[0].receivedPlayerIds = ['same-name'];
    const other = publishWire(s, { ...next, leagueTrades: [unrelated] });
    expect(other.cards.some((c) => c.parent === root.id)).toBe(false);
  });
  it('다른 구단의 의뢰·원문을 열거나 제보를 이용할 수 없다', async () => {
    const s = await start();
    const root = s.wire.cards.find((v) => v.kind === 'agent')!;
    const changed = { ...s, userTeamId: 'LAL' };
    for (const type of ['open', 'read', 'pin'] as const)
      expect(changeDesk(changed, { type, id: root.id }).error).toBeTruthy();
    expect(changeDesk(changed, { type: 'ask', id: root.id, route: 'cross' }).error).toBeTruthy();
    const pending = changeDesk(s, { type: 'ask', id: root.id, route: 'cross' }).wire!;
    const wire = publishWire(s, { ...changed, currentDate: '2026-10-12', wire: pending });
    expect(wire.cards.some((c) => c.parent === root.id)).toBe(false);
  });
  it('취재 가능 기간과 한도가 별도로 작동하고 실패 시 추가 차감되지 않는다', async () => {
    const s = await start();
    const [a, b] = s.wire.cards.filter((v) => v.kind === 'rumor');
    const wire = changeDesk(s, { type: 'ask', id: a.id, route: 'cross' }).wire!;
    expect(changeDesk({ ...s, wire }, { type: 'ask', id: b.id, route: 'cross' }).error).toMatch(/부족/);
    const third = changeDesk({ ...s, wire }, { type: 'ask', id: b.id, route: 'call' }).wire!;
    expect(remainingCalls(third, '2026-10-07')).toBe(0);
    expect(remainingCalls(third, '2026-10-08')).toBe(3);
    expect(
      changeDesk({ ...s, wire: third, currentDate: '2026-10-08' }, { type: 'ask', id: b.id, route: 'cross' })
        .error
    ).toMatch(/기한/);
  });
});
