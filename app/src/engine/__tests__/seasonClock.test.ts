import { describe, expect, it, vi } from 'vitest';
import { useGameStore } from '../../store/gameStore';
import { seasonClock, finishAll, type SeasonTick } from '../../store/seasonClock';

const get = useGameStore.getState;
function* counter(): Generator<SeasonTick, number, boolean> {
  for (let i = 1; i <= 5; i++) {
    if (yield { date: '2026-10-0' + i, games: i, feed: [], trades: 0 }) return i;
  }
  return 5;
}

describe('일괄 진행의 중단과 재개', () => {
  it('중단은 마지막으로 표시된 경기일에서 마감하며 계산을 재실행하지 않는다', async () => {
    const ready = vi.fn();
    const off = seasonClock.subscribe(() => {
      const progress = seasonClock.read();
      if (progress?.games === 1 && !progress.paused) {
        seasonClock.pause();
        ready();
      }
    });
    try {
      const pending = seasonClock.play(counter(), '2026-09-30', '2026-10-05');
      await vi.waitFor(() => expect(ready).toHaveBeenCalled());
      expect(seasonClock.read()?.paused).toBe(true);
      expect(seasonClock.read()?.date).toBe('2026-10-01');
      seasonClock.finish();
      expect(await pending).toBe(1);
      expect(seasonClock.read()).toBeNull();
      expect(finishAll(counter())).toBe(5);
    } finally {
      off();
      seasonClock.finish();
    }
  });
  it('오류 발생 시에도 진행 잠금을 해제한다', async () => {
    function* bad(): Generator<SeasonTick, number, boolean> {
      yield { date: '2026-10-02', games: 1, feed: [], trades: 0 };
      throw Error('강제 중단');
    }
    await expect(seasonClock.play(bad(), '2026-10-01', '2026-10-05')).rejects.toThrow('강제 중단');
    expect(seasonClock.read()).toBeNull();
  });
  it.each(['warroom', 'allstar'] as const)(
    '%s 목적지 직전 중단 시 미래 오퍼, 명단과 페이지를 열지 않는다',
    async (kind) => {
      await get().selectTeam('BOS');
      const before = get().activeTab;
      let last = '';
      const off = seasonClock.subscribe(() => {
        const tick = seasonClock.read();
        if (tick && tick.games && !last) {
          last = tick.date;
          seasonClock.finish();
        }
      });
      try {
        if (kind === 'warroom') await get().simToTradeDeadline('warroom');
        else await get().simToAllStarBreak();
        expect(last).not.toBe('');
        expect(get().currentDate).toBe(last);
        expect(get().activeTab).toBe(before);
        expect(get().toast?.message).not.toContain('도착');
        expect(get().allStar?.stage ?? 'preview').toBe('preview');
        expect(get().inbox.every((m) => m.date <= last)).toBe(true);
      } finally {
        off();
        seasonClock.finish();
      }
    },
    30000
  );
  it('같은 시드로 휴식만 끼워 넣은 한 달은 일반 진행과 완전히 같다', async () => {
    async function month(visible: boolean) {
      let seed = 1322,
        now = 1742000000000;
      const random = vi.spyOn(Math, 'random').mockImplementation(() => {
        seed = (1664525 * seed + 1013904223) >>> 0;
        return seed / 4294967296;
      });
      const time = vi.spyOn(Date, 'now').mockImplementation(() => ++now);
      let paused = false;
      const off = visible
        ? seasonClock.subscribe(() => {
            const p = seasonClock.read();
            if (p?.games && !paused) {
              paused = true;
              seasonClock.pause();
              setTimeout(seasonClock.resume, 5);
            }
          })
        : () => {};
      try {
        await get().selectTeam('BOS');
        await get().advanceDays(30);
        const { teams, schedule, playerStats, jobs, wire, currentDate } = get();
        expect(currentDate).toBe('2026-10-31');
        expect(paused).toBe(visible);
        return { teams, schedule, playerStats, jobs, wire, currentDate, seed };
      } finally {
        off();
        seasonClock.finish();
        random.mockRestore();
        time.mockRestore();
      }
    }
    const base = await month(false);
    expect(await month(true)).toEqual(base);
  }, 30000);
  it('날짜를 진행하는 동안 두 번째 진행과 팀 교체를 막고, 멈춘 날짜의 임무와 기사만 반영한다', async () => {
    await get().selectTeam('BOS');
    const first = get();
    let last = '';
    const off = seasonClock.subscribe(() => {
      const p = seasonClock.read();
      if (p && p.games > 0 && !last) {
        last = p.date;
        seasonClock.pause();
      }
    });
    try {
      const done = get().simToRegularSeasonEnd();
      await vi.waitFor(() => expect(seasonClock.read()?.paused).toBe(true), { timeout: 6000 });
      expect(get().currentDate).toBe(first.currentDate);
      await get().selectTeam('MEM');
      await get().advanceDays(7);
      expect(get().userTeamId).toBe('BOS');
      expect(get().currentDate).toBe(first.currentDate);
      seasonClock.finish();
      await done;
      const state = get();
      expect(state.currentDate).toBe(last);
      expect(state.currentDate < '2027-04-01').toBe(true);
      expect(state.jobs?.through).toBe(last);
      expect(state.playoffs).toBeNull();
      expect(state.currentAwards).toBeFalsy();
      expect(state.activeTab).not.toBe('standings');
      expect(state.schedule.some((g) => g.date === last && g.played)).toBe(true);
      expect(state.schedule.every((g) => (g.played ? g.date <= last : g.date > last))).toBe(true);
      expect(state.wire.cards.every((c) => c.date <= last)).toBe(true);
      expect(state.scouting?.world?.fixtures.filter((f) => f.result).every((f) => f.date <= last)).toBe(true);
    } finally {
      off();
      seasonClock.finish();
    }
  }, 12000);
});
