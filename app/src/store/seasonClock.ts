import type { GameResult, LeagueTradeRecord, Team } from '../types/game';

export interface SeasonTick {
  date: string;
  games: number;
  club?: { id: string; wins: number; losses: number };
  trades: number;
  feed: { date: string; kind: '경기' | '거래'; text: string }[];
}

type Progress = SeasonTick & { from: string; until: string; paused: boolean };
type Sequence<T> = Generator<SeasonTick, T, boolean>;

export function liveScores(
  date: string,
  games: number,
  team: Team | undefined,
  latest: GameResult[],
  trades: LeagueTradeRecord[]
): SeasonTick {
  const feed: SeasonTick['feed'] = latest.slice(0, 4).map((g) => ({
    date: g.date,
    kind: '경기',
    text: [
      g.awayTeamId,
      g.awayScore,
      '–',
      g.homeScore,
      g.homeTeamId,
      g.overtime ? '연장' : g.isPreseason ? '프리시즌' : '',
    ]
      .join(' ')
      .trim(),
  }));
  if (trades[0]) feed.push({ date: trades[0].date, kind: '거래', text: trades[0].headline });
  feed.sort((a, b) => b.date.localeCompare(a.date));
  return {
    date,
    games,
    club: team ? { id: team.id, wins: team.wins, losses: team.losses } : undefined,
    trades: trades.length,
    feed: feed.slice(0, 4),
  };
}

// 저장 상태와 분리한다. 같은 연산을 UI에서는 경기일 단위로 양보하고 배치 검사에서는 끝까지 읽는다.
export function finishAll<T>(steps: Sequence<T>): T {
  let item = steps.next(false);
  while (!item.done) item = steps.next(false);
  return item.value;
}

const listeners = new Set<() => void>();
const frame = () => new Promise<void>((ok) => setTimeout(ok, 14));
let current: Progress | null = null;
let release: (() => void) | undefined;
let stop = false;
function show(next: Progress | null) {
  current = next;
  for (const fn of listeners) fn();
}
function resume() {
  if (current?.paused) show({ ...current, paused: false });
  release?.();
  release = undefined;
}
function finish() {
  if (current?.games) {
    stop = true;
    // 일시정지 상태의 요청은 다음 날짜를 계산하지 않고 바로 현재 날짜로 마감한다.
    release?.();
    release = undefined;
  }
}
export const seasonClock = {
  read: () => current,
  watching: () => listeners.size > 0,
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
      if (!listeners.size) resume();
    };
  },
  pause: () => {
    if (current?.games && !stop && !current.paused) show({ ...current, paused: true });
  },
  resume,
  finish,
  async play<T>(steps: Sequence<T>, from: string, until: string) {
    if (current) throw Error('이미 날짜를 진행 중입니다.');
    stop = false;
    try {
      show({ date: from, from, until, games: 0, trades: 0, feed: [], paused: false });
      await frame();
      let item = steps.next(false),
        previous = 0,
        count = 0;
      while (!item.done) {
        const now = performance.now();
        if (!previous || now - previous >= 75 || count >= 5) {
          previous = now;
          count = 0;
          show({ ...item.value, from, until, paused: false });
          await frame();
          if (!stop && seasonClock.read()?.paused)
            await new Promise<void>((ok) => {
              release = ok;
            });
        }
        item = steps.next(stop);
        count++;
      }
      return item.value;
    } finally {
      release = undefined;
      stop = false;
      show(null);
    }
  },
};
