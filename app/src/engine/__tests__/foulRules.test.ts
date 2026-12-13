import { describe, expect, it } from 'vitest';
import { cloneInitialTeams } from '../openingReview';
import {
  createLiveMatchSession,
  stepLivePossession,
  simLiveToEnd,
  updateLiveUserCoaching,
} from '../liveMatchEngine';
import { foulSituation, inboundTime, recordFoul, resetFouls } from '../foulRules';
import type { LiveMatchState } from '../../types/game';

function start() {
  const [homeTeam, awayTeam] = cloneInitialTeams();
  const game = createLiveMatchSession({
    mode: 'schedule',
    gameId: 'personal-foul',
    date: '2027-01-08',
    isPlayoff: false,
    isPreseason: false,
    countsForStandings: true,
    homeTeam,
    awayTeam,
    userTeamId: homeTeam.id,
  });
  game.possessionTeamId = awayTeam.id;
  return game;
}
function takeFoul(s: LiveMatchState) {
  return stepLivePossession(updateLiveUserCoaching(s, { foulStrategy: 'intentional_foul' }), () => 0.45);
}
const attempts = (s: LiveMatchState) => s.awayPlayers.reduce((n, v) => n + v.fta, 0);
describe('NBA 팀 파울 한도와 보너스', () => {
  it('정규 쿼터 4개까지, 연장 3개까지는 사이드라인, 그 다음은 두 개의 자유투로 판정한다', () => {
    for (const period of [1, 4, 5, 7]) {
      let s = start();
      s.quarter = period;
      s.clockSec = period > 4 ? 300 : 720;
      if (period > 4) {
        s.homeQuarters = new Array(period).fill(0);
        s.awayQuarters = s.homeQuarters.slice();
      }
      const n = period > 4 ? 3 : 4;
      for (let i = 0; i < n; i++) {
        expect(foulSituation(s, s.homeTeamId).toGive).toBe(n - i);
        s = takeFoul(s);
        expect(s.possessionTeamId).toBe(s.awayTeamId);
        expect(s.inboundClock).toBeGreaterThanOrEqual(14);
        expect(s.secondChance).toBeFalsy();
        expect(s.userCoaching.foulStrategy).toBe('normal');
        expect(s.plays[0].type).toBe('foul');
        expect(attempts(s)).toBe(0);
      }
      expect(foulSituation(s, s.homeTeamId).bonus).toBe(true);
      s = takeFoul(s);
      expect(s.possessions).toBe(1);
      expect(attempts(s)).toBe(2);
      expect(s.possessionTeamId).toBe(s.homeTeamId);
      expect(s.inboundClock).toBeUndefined();
      expect(s.homeTeamFouls).toBe(n + 1);
      expect(s.awayTeamFouls).toBe(0);
    }
  });
  it('마지막 2분의 첫 팀 파울이 슈팅 파울이라도 이후의 일반 반칙은 보너스다', () => {
    const s = start();
    s.clockSec = 121;
    recordFoul(s, s.homeTeamId, 'shooting');
    s.clockSec = 120;
    expect(foulSituation(s, s.homeTeamId).toGive).toBe(1);
    recordFoul(s, s.homeTeamId, 'shooting');
    expect(foulSituation(s, s.homeTeamId).bonus).toBe(true);
    expect(foulSituation(s, s.awayTeamId).bonus).toBe(false);
    const next = takeFoul(s);
    expect(attempts(next)).toBe(2);
    resetFouls(s);
    expect(foulSituation(s, s.homeTeamId).toGive).toBe(1);
    expect(s.homeTeamFouls).toBe(0);
    s.quarter = 5;
    s.clockSec = 80;
    recordFoul(s, s.awayTeamId, 'common');
    expect(foulSituation(s, s.awayTeamId).bonus).toBe(true);
  });
  it('공격자 반칙은 개인 파울과 턴오버만 남기고 팀 파울이나 자유투를 더하지 않는다', () => {
    const game = start();
    const r = recordFoul(game, game.awayTeamId, 'offensive');
    expect(r).toBe(false);
    expect(game.awayTeamFouls).toBe(0);
    expect(attempts(game)).toBe(0);
  });
  it('프런트코트 재개는 잔여 시간과 14초 중 큰 쪽이며 백코트는 24초로 리셋한다', () => {
    expect(inboundTime(8, false)).toBe(14);
    expect(inboundTime(19, false)).toBe(19);
    expect(inboundTime(18, true)).toBe(24);
  });
  it('시계가 꺼지는 4쿼터 한 점 차에서 자동 작전을 끄면 남은 시간을 쓰고, 일회성 지시는 우선한다', () => {
    const s = start();
    s.quarter = 4;
    s.clockSec = 21;
    s.awayScore = 101;
    s.homeScore = 100;
    s.homeQuarters = [25, 25, 25, 25];
    s.awayQuarters = [25, 25, 25, 26];
    const auto = stepLivePossession(s, () => 0.45);
    expect(auto.plays[0].foul?.kind).toBe('intentional');
    expect(auto.homeTeamFouls).toBe(1);
    const manual = updateLiveUserCoaching(s, { autoFoul: false });
    const end = stepLivePossession(manual, () => 0.45);
    expect(end.status).toBe('finished');
    expect(end.homeTeamFouls).toBe(0);
    expect(end.homeScore + end.awayScore).toBe(201);
    expect(takeFoul(manual).plays[0].foul?.kind).toBe('intentional');
    s.quarter = 2;
    expect(stepLivePossession(s, () => 0.45).homeTeamFouls).toBe(0);
  });
  it('세 점 뒤진 마지막 공격은 동점을 노리며 같은 시간 전반에는 2점슛도 선택할 수 있다', () => {
    const game = start();
    game.quarter = 4;
    game.clockSec = 2;
    game.homeScore = 90;
    game.awayScore = 87;
    game.homeQuarters = [22, 23, 22, 23];
    game.awayQuarters = [22, 23, 22, 20];
    const end = stepLivePossession(game, () => 0.85);
    expect(end.shots[0]?.points).toBe(3);
    const first = stepLivePossession({ ...game, quarter: 1 }, () => 0.85);
    expect(first.shots[0]?.points).toBe(2);
  });
  it('연장 진입 시 팀 파울과 마지막 2분, 재개 상태가 초기화된다', () => {
    const s = start();
    s.quarter = 4;
    s.clockSec = 1;
    s.homeTeamFouls = 5;
    s.awayTeamFouls = 5;
    s.inboundClock = 16;
    recordFoul(s, s.awayTeamId, 'common');
    const t = stepLivePossession(s, () => 0.99);
    expect(t.quarter).toBe(5);
    expect(t.inboundClock).toBeUndefined();
    expect(foulSituation(t, t.awayTeamId).toGive).toBe(3);
    t.clockSec = 119;
    expect(foulSituation(t, t.awayTeamId).bonus).toBe(false);
  });
});
describe('반칙 판정에서 종료 기록까지', () => {
  it('슈팅 자유투 1·2·3구, 일반 반칙, 공격자 반칙이 개인 기록과 일치하고 모든 야투는 슛 차트에 한 번씩 남는다', () => {
    const first = start();
    const seen = new Set<string>();
    let pf = 0,
      ft = 0;
    for (let seed = 100; seed < 140; seed++) {
      const g = simLiveToEnd({ ...first, randomState: seed });
      const calls = g.plays.flatMap((p) => (p.foul ? [p.foul] : []));
      calls.forEach((c) => seen.add(c.kind + '/' + c.attempts));
      const all = [...g.homePlayers, ...g.awayPlayers];
      pf += calls.length;
      ft += all.reduce((n, v) => n + v.fta, 0);
      expect(calls.length).toBe(all.reduce((n, v) => n + v.fouls, 0));
      expect(calls.reduce((n, v) => n + v.attempts, 0)).toBe(all.reduce((n, v) => n + v.fta, 0));
      expect(g.shots.length).toBe(all.reduce((n, v) => n + v.fga, 0));
      for (const p of all) {
        expect(p.fouls).toBeLessThanOrEqual(6);
        expect(p.fouls).toBe(calls.filter((c) => c.playerId === p.playerId).length);
        expect(p.pts).toBe(p.ftm + 2 * p.fgm + p.tpm);
        expect(p.tov).toBeGreaterThanOrEqual(
          calls.filter((c) => c.playerId === p.playerId && c.kind === 'offensive').length
        );
      }
    }
    for (const k of ['shooting/1', 'shooting/2', 'shooting/3', 'offensive/0', 'common/0', 'common/2'])
      expect(seen.has(k), k).toBe(true);
    expect(pf / 80).toBeGreaterThan(16);
    expect(pf / 80).toBeLessThan(24);
    expect(ft / 80).toBeGreaterThan(18);
    expect(ft / 80).toBeLessThan(29);
  });
});
