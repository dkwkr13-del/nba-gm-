import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from '../../store/gameStore';
import { addDaysIso } from '../../utils/format';
import { initializePlayoffs, advancePlayoffRound } from '../playoffs';
import { createInitialFreeAgencyState } from '../freeAgencyEngine';

const get = useGameStore.getState;
const set = useGameStore.setState;
const save = get().saveToSlot;
const auto = vi.fn(async (_slot: number, _label?: string) => {});
beforeEach(async () => {
  set({ saveToSlot: auto });
  await get().selectTeam('BOS');
  auto.mockClear();
});
afterEach(() => {
  set({ saveToSlot: save });
});

const id = 'press/outstanding';
function remind(date: string) {
  const s = get();
  set({
    wire: {
      ...s.wire,
      stopOnNews: true,
      cards: [
        {
          id,
          deadline: addDaysIso(date, 1),
          scope: 'BOS',
          teams: ['BOS'],
          headline: '코치 계약',
          kind: 'report',
          topic: 'press',
          question: 'dismiss',
          body: '감독 계약에 대한 입장',
          source: '알렉스 리',
          date: s.currentDate,
          basis: '서면 질의',
        },
        ...s.wire.cards,
      ],
    },
    activeTab: 'home',
    selectedNews: null,
  });
  auto.mockClear();
}
function verifyAlert(date: string) {
  expect(get().currentDate).toBe(date);
  expect(get().activeTab).toBe('news');
  expect(get().selectedNews).toBe(id);
  expect(get().liveMatch).toBeNull();
  expect(get().activeBoxScore).toBeNull();
  expect(get().wire.cards.filter((c) => c.id === id)).toHaveLength(1);
  expect(auto).toHaveBeenCalledExactlyOnceWith(0, '자동 저장 (AUTO)');
}
function nextGame() {
  return get().schedule.find((g) => !g.played && [g.homeTeamId, g.awayTeamId].includes('BOS'))!;
}

describe('경기와 기자 질문의 순서', () => {
  it.each(['simNextUserGame', 'startLiveNextGame'] as const)(
    '%s 진행 전 질문에 멈추고 원래 경기를 이어간다',
    async (action) => {
      const game = nextGame();
      const due = addDaysIso(game.date, -1);
      expect(due > get().currentDate).toBe(true);
      remind(due);
      await get()[action]();
      verifyAlert(due);
      expect(nextGame().id).toBe(game.id);
      expect(get().schedule.every((g) => !g.played || g.date <= due)).toBe(true);
      await get()[action]();
      if (action === 'startLiveNextGame') expect(get().liveMatch?.gameId).toBe(game.id);
      else expect(get().activeBoxScore?.gameId).toBe(game.id);
    }
  );
  it.each([true, false])(
    '당일 기사는 확정한 경기를 재생하지 않고 뉴스에서 바로 읽는다 · 직접 지휘 %s',
    async (live) => {
      const game = nextGame();
      remind(game.date);
      if (live) {
        await get().startLiveNextGame();
        expect(get().liveMatch?.gameId).toBe(game.id);
        get().finishLiveMatchFast();
        await get().commitLiveMatchResult();
      } else await get().simNextUserGame();
      verifyAlert(game.date);
      expect(get().recentResults.filter((g) => g.gameId === game.id)).toHaveLength(1);
      expect(nextGame().id).not.toBe(game.id);
    }
  );
});

async function playoffs() {
  const teams = structuredClone(get().teams);
  teams.forEach((t, i) => {
    t.wins = 58 - i;
    t.losses = 82 - t.wins;
  });
  const day = '2027-04-18';
  set({ teams, currentDate: day, playoffs: initializePlayoffs(teams, day), gamePhase: '플레이오프' });
  await get().simPlayoffRound();
  await get().simPlayoffRound();
  expect(get().playoffs?.stage).toBe('r1');
  return get().playoffs!.series.find((s) => s.round === 1 && s.highSeedId === 'BOS')!;
}

describe('포스트시즌에 그날까지의 경기만 확정하고 원래 라운드 일정은 지킨다', () => {
  it('3차전까지의 다른 시리즈도 처리하고 다시 진행하면 연속 진행과 스코어가 같다', async () => {
    await playoffs();
    const start = get().currentDate;
    const stop = addDaysIso(start, 7),
      end = addDaysIso(start, 14);
    const before = structuredClone(get().teams);
    const direct = advancePlayoffRound(get().playoffs!, before, end, {
      userId: 'BOS',
      start,
      logs: [],
      inbox: [],
    });
    remind(stop);
    await get().simPlayoffRound();
    verifyAlert(stop);
    const po = get().playoffs!;
    expect(po.stage).toBe('r1');
    expect(po.roundStart).toBe(start);
    expect(po.series.filter((s) => s.round === 1).every((s) => s.games?.length === 3)).toBe(true);
    expect(get().recentResults.every((g) => g.date <= stop)).toBe(true);
    await get().simPlayoffRound();
    expect(get().currentDate).toBe(end);
    expect(get().playoffs).toEqual(direct);
    const games = get().recentResults.filter((g) => g.isPlayoff);
    expect(games.length).toBe(new Set(games.map((g) => g.gameId)).size);
  }, 30000);
  it.each([1, 2])(
    '직접 지휘 요청 후 %i일째에 정지해도 같은 경기만 확정한다',
    async (days) => {
      const series = await playoffs();
      const due = addDaysIso(get().currentDate, days);
      remind(due);
      await get().startLivePlayoffGame(series.id);
      if (days === 1) {
        verifyAlert(due);
        await get().startLivePlayoffGame(series.id);
      }
      const game = series.id + '-g1';
      expect(get().liveMatch?.gameId).toBe(game);
      get().finishLiveMatchFast();
      await get().commitLiveMatchResult();
      if (days === 2) verifyAlert(due);
      expect(get().recentResults.filter((g) => g.gameId === game)).toHaveLength(1);
    },
    30000
  );
  it('라운드 종료일에 맞닿은 질문도 하나만 열고 다음 라운드를 확정한다', async () => {
    await playoffs();
    const due = addDaysIso(get().currentDate, 14);
    remind(due);
    await get().simPlayoffRound();
    verifyAlert(due);
    expect(get().playoffs?.stage).toBe('r2');
  }, 30000);
  it('파이널 이후에는 뉴스 날짜에 로터리를 미리 생성하지 않는다', async () => {
    await playoffs();
    for (let i = 0; i < 4; i++) await get().simPlayoffRound();
    expect(get().playoffs?.stage).toBe('complete');
    const due = addDaysIso(get().currentDate, 1);
    remind(due);
    await get().startDraftLottery();
    verifyAlert(due);
    expect(get().offseason).toBeNull();
    await get().startDraftLottery();
    expect(get().offseason?.stage).toBe('draft');
    expect(get().seasonHistory).toHaveLength(1);
  }, 45000);
});
function openMarket() {
  const { teams, cba } = get();
  const market = createInitialFreeAgencyState({
    teams,
    freeAgents: [],
    cba,
    offseasonYear: 2027,
    userTeamId: 'BOS',
  });
  set({
    teams: market.teams,
    currentDate: '2027-07-01',
    seasonStartYear: 2027,
    freeAgents: market.freeAgents,
    freeAgency: market.freeAgency,
    gamePhase: '오프시즌 FA',
  });
}

it('7월 FA 일괄 진행 중 기한을 건너뛰거나 다음 구두 합의를 미리 처리하지 않는다', async () => {
  openMarket();
  remind('2027-07-03');
  await get().advanceFaDays(7);
  verifyAlert('2027-07-03');
  expect(get().freeAgency?.currentDate).toBe('2027-07-03');
  expect(get().freeAgency?.isMoratorium).toBe(true);
  await get().advanceFaDays(4);
  expect(get().freeAgency?.isMoratorium).toBe(false);
});

it('서면 답변 알림 뒤에도 모라토리엄 해제 버튼은 7월 6일까지만 진행한다', async () => {
  openMarket();
  remind('2027-07-04');
  await get().advanceFaToMoratoriumLift();
  verifyAlert('2027-07-04');
  await get().advanceFaToMoratoriumLift();
  expect(get().currentDate).toBe('2027-07-06');
  expect(get().freeAgency?.isMoratorium).toBe(false);
});

it('FA 마감 위임에서도 이미 예약한 기사에 멈추고 캠프를 미리 시작하지 않는다', async () => {
  openMarket();
  remind('2027-07-04');
  await get().finishFreeAgencyAndStartSeason(true);
  verifyAlert('2027-07-04');
  expect(get().freeAgency?.currentDate).toBe('2027-07-04');
  expect(get().freeAgency?.isMoratorium).toBe(true);
}, 30000);

it('이미 로터리를 앞둔 팀이 스카우트 파견 종료로 이동해도 뉴스 날짜가 먼저다', async () => {
  await playoffs();
  for (let i = 0; i < 4; i++) await get().simPlayoffRound();
  const stop = addDaysIso(get().currentDate, 1);
  const due = addDaysIso(stop, 2);
  const s = structuredClone(get().scouting!);
  s.staff[0].completeDate = due;
  set({ scouting: s });
  remind(stop);
  await get().advanceScoutEvent();
  verifyAlert(stop);
  expect(get().scouting?.staff[0].completeDate).toBe(due);
}, 30000);

it('7월 미합의 제안도 대리인의 비공개 답변과 함께 자동 저장한다', async () => {
  openMarket();
  const s = get();
  const team = s.teams.find((t) => t.id === 'BOS')!;
  set({
    teams: s.teams.map((t) => t === team ? { ...t, players: t.players.slice(0, 10) } : t),
    freeAgents: [
      {
        id: 'fa-july',
        name: '미계약 선수',
        pos: 'SF',
        age: 25,
        ovr: 91,
        ratings: team.players[0].ratings,
        askingSalary: 40000000,
        expectedDeal: '4년',
        draft: '2021',
        note: '',
      },
    ],
  });
  expect(await get().submitFaOffer({
    faId: 'fa-july',
    years: 1,
    firstYearSalary: s.cba.vetMinCapHit,
    option: 'none',
    hasNtc: false,
    exceptionUsed: 'vet_min',
  })).toBe(false);
  const offer = get().freeAgency!.offers.find((o) => o.faId === 'fa-july' && o.teamId === 'BOS')!;
  expect(offer).toMatchObject({ status: 'pending', firstYearSalary: s.cba.vetMinCapHit });
  expect(get().wire.cards.find((c) => c.id === 'counter/' + offer.id)).toMatchObject({ scope: 'BOS' });
  expect(auto).toHaveBeenCalledExactlyOnceWith(0, '자동 저장 (AUTO)');
});
