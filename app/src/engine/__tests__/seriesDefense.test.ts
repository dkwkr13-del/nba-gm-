import { describe, it, expect } from 'vitest';
import type { Team, GameResult, PlayoffSeries, PlayoffState } from '../../types/game';
import raw from '../../data/leagueData.json';
import { preparePlayer } from '../playerGrowth';
import { playoffMatch } from '../playoffCalendar';
import { updateLiveUserCoaching, liveMatchToGameResult, simLiveToEnd } from '../liveMatchEngine';
import { markFor, closingUse, pressure } from '../seriesDefense';
const setup = () => {
  const teams = (structuredClone(raw.teams.slice(0, 2)) as unknown as Team[]).map((t) => ({
    ...t,
    wins: 52,
    losses: 30,
    players: t.players.map((p) => preparePlayer({ ...p, injury: null, fatigue: 0 }, 'series')),
  }));
  const [high, low] = teams;
  const day = '2027-04-22';
  const series: PlayoffSeries = {
    id: 'r1a',
    round: 1,
    label: '1라운드',
    conference: 'East',
    bestOf: 7,
    highSeedId: high.id,
    highSeedNum: 1,
    lowSeedId: low.id,
    lowSeedNum: 8,
    highWins: 0,
    lowWins: 0,
    winnerId: null,
    games: [],
  };
  const po = { series: [series], stage: 'r1', roundStart: day, seed: 6789 } as PlayoffState;
  const game = () => playoffMatch(po, series, teams, high.id, day);
  const first = game();
  const star = first.awayPlayers[0];
  const add = (pts: number, highWon = false) => {
    const lowHome = [2, 3, 5].includes(series.games!.length);
    const box = { playerId: star.playerId, name: star.name, min: 36, pts, ast: 6 };
    const g = {
      homeTeamId: lowHome ? low.id : high.id,
      awayTeamId: lowHome ? high.id : low.id,
      homeBox: lowHome ? [box] : [],
      awayBox: lowHome ? [] : [box],
      gameId: 'game' + series.games!.length,
      date: day,
    } as unknown as GameResult;
    series.games!.push(g);
    if (highWon) series.highWins++;
    else series.lowWins++;
  };
  return { game, first, add, high, low, series, po, star };
};
describe('시리즈 영상 분석과 에이스 집중 수비', () => {
  it('감독은 본선에서 기본 9명을 기용하고 플레이인은 별도 시리즈 흐름을 적용하지 않는다', () => {
    const { first, game, series } = setup();
    expect(first.homePlayers.length).toBe(9);
    expect(first.awayPlayers.length).toBe(9);
    expect(first.homePlayers.reduce((n, p) => n + (p.plannedMinutes ?? 0), 0)).toBe(240);
    series.bestOf = 1;
    expect(game().seriesPlan).toBeUndefined();
  });
  it('컨디션은 홈이 바뀌어도 구단에 귀속되며 다른 시리즈와 저장 시드에서는 독립적이다', () => {
    const { first, add, game, series, po } = setup();
    const at = (s: typeof first) => s.seriesForm;
    expect(Number.isFinite(at(first))).toBe(true);
    expect(at(first)).toBe(at(game()));
    add(22);
    add(23);
    const third = game();
    expect(first.homeTeamId).toBe(third.awayTeamId);
    expect(at(first)).toBe(-at(third)!);
    po.seed = 1213;
    const other = game();
    expect(at(third)).not.toEqual(at(other));
    series.id = 'next-series';
    expect(at(other)).not.toEqual(at(game()));
    series.bestOf = 1;
    expect(at(game())).toBeUndefined();
  });
  it('1차전에는 관찰하고 2패 뒤 같은 시리즈에서 출전한 득점원을 찾는다', () => {
    const { game, add, first, star, high, series } = setup();
    expect(markFor(first, high.id)).toBeNull();
    add(23);
    expect(markFor(game(), high.id)).toBeNull();
    add(24);
    const third = game();
    expect(markFor(third, high.id)).toBe(star.playerId);
    expect(third.seriesPlan?.clubs[high.id]).toMatchObject({ ppg: 23.5, seen: 2, losses: 2 });
    add(38, true);
    const fourth = game();
    expect(fourth.seriesPlan?.clubs[high.id].ppg).toBeCloseTo(28.3);
    expect(series.games).toHaveLength(3);
    const out = structuredClone(series.games!);
    series.games = undefined;
    series.lastGame = out[2];
    expect(game().seriesPlan!.clubs[high.id].seen).toBe(1);
  });
  it('부상으로 빠진 공격수와 파울아웃·벤치 선수에게 가상의 수비 효과를 주지 않는다', () => {
    const { game, add, high, low, star } = setup();
    add(41);
    const g = game();
    expect(markFor(g, high.id)).toEqual(star.playerId);
    expect(pressure(g, high.id, g.awayPlayers.slice(0, 5), g.homePlayers.slice(0, 5))?.target).toBe(
      star.playerId
    );
    expect(pressure(g, high.id, g.awayPlayers.slice(1, 6), g.homePlayers.slice(0, 5))).toBeNull();
    low.players = low.players.filter((p) => p.id !== star.playerId);
    expect(markFor(game(), high.id)).toBeNull();
  });
  it('수동 지정과 해제는 본인 팀에서만 가능하고 같은 조건의 무지시 결과가 유지된다', () => {
    const { game, add, high, low, star } = setup();
    add(34);
    const g = game(),
      def = markFor(g, low.id);
    const off = updateLiveUserCoaching(g, { deny: null });
    expect(markFor(off, high.id)).toBeNull();
    const p = g.awayPlayers[1];
    const manual = updateLiveUserCoaching(off, { deny: p.playerId });
    expect(markFor(manual, high.id)).toBe(p.playerId);
    expect(markFor(manual, low.id)).toBe(def);
    const wrong = updateLiveUserCoaching(manual, { deny: g.homePlayers[0].playerId });
    expect(markFor(wrong, high.id)).toBe(p.playerId);
    const restored = updateLiveUserCoaching(wrong, { deny: 'auto' });
    expect(markFor(restored, high.id)).toBe(star.playerId);
    const finish = liveMatchToGameResult(simLiveToEnd(restored));
    expect(finish).toEqual(liveMatchToGameResult(simLiveToEnd(g)));
    expect(finish.seriesPlan?.clubs[high.id].pressures).toBeGreaterThan(0);
    expect(g.seriesPlan!.clubs[high.id].pressures).toBe(0);
  });
  it('7차전 4쿼터 종료 5분·연장에서 클러치 80부터 공격 비중을 늘린다', () => {
    const { game, add } = setup();
    for (let i = 0; i < 5; i++) add(20, i % 2 === 0);
    const g6 = game();
    add(31);
    const g = game();
    expect(closingUse({ ...g6, quarter: 4, clockSec: 95 }, 95)).toBe(1);
    expect(closingUse({ ...g, quarter: 4, clockSec: 300 }, 80)).toBe(1.15);
    expect(closingUse({ ...g, quarter: 4, clockSec: 301 }, 84)).toBe(1);
    expect(closingUse({ ...g, quarter: 5, clockSec: 130 }, 79)).toBe(1);
    expect(closingUse({ ...g, quarter: 5, clockSec: 130 }, 97)).toBe(1.15);
  });
});
