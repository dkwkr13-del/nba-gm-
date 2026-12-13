import { describe, expect, it } from 'vitest';
import data from '../../data/leagueData.json';
import type { Team, PlayoffState, GameResult, PlayoffSeries } from '../../types/game';
import { advancePlayoffRound, initializePlayoffs } from '../playoffs';
import { roundEnd, playoffMatch, throughPlayoffDay, restedTeam, seriesMvp } from '../playoffCalendar';
import { ensureTeamStaff } from '../frontOfficeEngine';
import { liveMatchToGameResult, simLiveToEnd } from '../liveMatchEngine';
import { preparePlayer } from '../playerGrowth';
import { addDaysIso } from '../../utils/format';

const clubs = () =>
  (structuredClone(data.teams) as unknown as Team[]).map((t, i) =>
    ensureTeamStaff({
      ...t,
      wins: 56 - i,
      losses: 26 + i,
      players: t.players.map((p) => preparePlayer({ ...p, injury: null, fatigue: 24 }, 'calendar')),
    })
  );
const day = '2031-04-18';
const setup = (teams: Team[]): PlayoffState => ({ ...initializePlayoffs(teams, day), seed: 56789 });
const medical = (start: string) => ({ userId: null, start, inbox: [], logs: [] });
describe('포스트시즌 달력과 경기 원장', () => {
  it('정규시즌 저장에서 다시 진입해도 같은 리그와 같은 해의 추첨을 유지한다', () => {
    const teams = clubs();
    const po = initializePlayoffs(teams, day, '동일 리그');
    expect(initializePlayoffs(teams, day, '동일 리그').seed).toBe(po.seed);
    expect(initializePlayoffs(teams, day, '다른 리그').seed).not.toBe(po.seed);
    expect(initializePlayoffs(teams, '2032-04-12', '동일 리그').seed).not.toBe(po.seed);
  });
  it('플레이인은 이틀씩, 7전제는 최대 14일로 배정하고 60일 안에 닫는다', () => {
    const teams = clubs();
    let po = setup(teams);
    let today = day;
    for (const n of [2, 2, 14, 14, 14, 14]) {
      const due = roundEnd(po, today);
      expect(due).toBe(addDaysIso(today, n));
      po = advancePlayoffRound(po, teams, due, medical(today));
      expect(po.roundStart).toBe(due);
      today = due;
    }
    expect(today).toBe('2031-06-17');
    expect(po.stage).toBe('complete');
    expect(po.series.at(-1)?.label).toContain('2031');
    const ids = new Set();
    for (const s of po.series) {
      expect(s.games?.length).toBe(s.highWins + s.lowWins);
      for (const g of s.games!) {
        expect(ids.has(g.gameId)).toBe(false);
        ids.add(g.gameId);
        expect(g.date <= today).toBe(true);
      }
      for (let i = 1; i < s.games!.length; i++)
        expect(s.games![i].date).toBe(addDaysIso(s.games![i - 1].date, 2));
    }
    const finals = po.series.at(-1)!;
    expect(po.finalsMvp?.playerId).toBeTruthy();
    const points = finals.games!.flatMap((g) =>
      (g.homeTeamId === po.championId ? g.homeBox : g.awayBox).filter(
        (v) => v.playerId === po.finalsMvp?.playerId && v.min > 0
      )
    );
    expect(points.length).toBeGreaterThan(0);
    expect(po.finalsMvp?.ppg).toBe(
      Number((points.reduce((n, v) => n + v.pts, 0) / points.length).toFixed(1))
    );
  });
  it('같은 경기를 무지시 생중계로 끝내고 자동 진행해도 경기·부상·휴식이 같다', () => {
    const teams = clubs();
    let po = setup(teams);
    for (let i = 0; i < 2; i++)
      po = advancePlayoffRound(po, teams, roundEnd(po, po.roundStart!), medical(po.roundStart!));
    const s = po.series.find((v) => v.round === 1)!;
    const today = po.roundStart!,
      due = roundEnd(po, today);
    const live = playoffMatch(po, s, teams, s.highSeedId, today);
    const box = liveMatchToGameResult(simLiveToEnd(live));
    const other = structuredClone(teams);
    const quick = advancePlayoffRound(po, other, due, medical(today));
    const after = throughPlayoffDay(po, teams, box.date, medical(today), box);
    expect(after.series.filter((v) => v.round === 1).every((v) => v.games?.length === 1)).toBe(true);
    expect(roundEnd(after, box.date)).toBe(due);
    const resumed = advancePlayoffRound(structuredClone(after), teams, due, medical(box.date));
    expect(resumed).toEqual(quick);
    expect(teams).toEqual(other);
    expect(s.games).toBeUndefined();
  });
  it('조기 종료 후 더 쉰 팀은 경기 시작 전 회복하고 원 자료를 바꾸지 않는다', () => {
    const team = clubs()[0];
    team.players[0].fatigue = 72;
    expect(restedTeam(team, day, '2031-04-20').players[0].fatigue).toBe(56);
    expect(restedTeam(team, day, '2031-04-26').players[0].fatigue).toBe(0);
    expect(team.players[0].fatigue).toBe(72);
  });
  it('기록 없는 이전 저장에는 파이널 개인 기록을 만들지 않는다', () => {
    expect(seriesMvp({ winnerId: 'BOS' } as PlayoffSeries, clubs()[0])).toBeNull();
    const old = {
      winnerId: 'BOS',
      lastGame: { homeTeamId: 'BOS', homeBox: [] } as unknown as GameResult,
    } as PlayoffSeries;
    expect(seriesMvp(old, clubs()[0])).toBeNull();
  });
});
import { createWaiverEntry } from '../deadlineMarketEngine';
import { useGameStore } from '../../store/gameStore';
it('자동 진행한 동시간대 경기도 저장·속보에 남고 생중계 시점에서 다시 진행해도 중복되지 않는다', async () => {
  const get = useGameStore.getState;
  await get().selectTeam('BOS');
  const teams = structuredClone(get().teams);
  teams.forEach((t, i) => {
    t.wins = 58 - i;
    t.losses = 82 - t.wins;
  });
  const start = '2027-04-18';
  const released = { ...teams[0].players[0], id: 'waiver-po', ovr: 67, salary: 1_000_000, age: 23 };
  useGameStore.setState({
    teams,
    deadlineMarket: {
      ...get().deadlineMarket!,
      waiverWire: [createWaiverEntry(teams[0], released, '2027-04-17', 'waived')],
    },
    playoffs: initializePlayoffs(teams, start),
    currentDate: start,
    gamePhase: '플레이오프',
  });
  await get().simPlayoffRound();
  expect(get().currentDate).toBe('2027-04-20');
  expect(get().deadlineMarket!.waiverWire[0]).toMatchObject({
    resolvedDate: '2027-04-19',
    status: 'cleared',
  });
  expect(get().freeAgents.filter((p) => p.careerId === released.id)).toHaveLength(1);
  expect(get().recentResults.filter((g) => g.isPlayoff)).toHaveLength(4);
  await get().simPlayoffRound();
  const first = get().playoffs!.series.find((s) => s.round === 1 && s.highSeedId === 'BOS')!;
  get().startLivePlayoffGame(first.id);
  expect(get().liveMatch?.date).toBe('2027-04-24');
  await get().simPlayoffRound();
  expect(get().currentDate).toBe('2027-04-22');
  get().finishLiveMatchFast();
  await get().commitLiveMatchResult();
  expect(get().recentResults.filter((g) => g.isPlayoff)).toHaveLength(14);
  expect(get().wire?.cards.some((c) => c.id.endsWith('/' + first.id + '-g1'))).toBe(true);
  await get().simPlayoffRound();
  expect(get().currentDate).toBe('2027-05-06');
  expect(get().freeAgents.filter((p) => p.careerId === released.id)).toHaveLength(1);
  const results = get().recentResults.filter((g) => g.isPlayoff);
  expect(new Set(results.map((g) => g.gameId)).size).toBe(results.length);
  expect(
    get()
      .playoffs!.series.filter((s) => s.round === 1)
      .every((v) => v.winnerId)
  ).toBe(true);
});
