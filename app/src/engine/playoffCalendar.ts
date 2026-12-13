import type { ActivityLog, GameResult, InboxMessage, PlayoffSeries, PlayoffState, Team } from '../types/game';
import { addDaysIso } from '../utils/format';
import { applyPostGameFatigueAndMedical, recoveredFatigue } from './medicalEngine';
import { createLiveMatchSession, liveMatchToGameResult, simLiveToEnd } from './liveMatchEngine';
import { studySeries } from './seriesDefense';
import { roll } from './playerGrowth';

export interface SeriesMedical {
  userId: string | null;
  logs: ActivityLog[];
  inbox: InboxMessage[];
  start: string;
  results?: GameResult[];
}
const playIn = (po: PlayoffState) => po.stage === 'playin_1' || po.stage === 'playin_2';
const nextNumber = (s: PlayoffSeries) => 1 + s.highWins + s.lowWins;

// 이전 버전의 저장에 라운드 시작일이 없으면 실제 진행한 경기 수만 거슬러 올라간다.
function startDate(po: PlayoffState, today: string) {
  if (po.roundStart) return po.roundStart;
  const played = Math.max(0, ...po.series.filter((s) => !s.winnerId).map((s) => nextNumber(s) - 1));
  return addDaysIso(today, -2 * played);
}
export function roundEnd(po: PlayoffState, today: string) {
  const end = addDaysIso(startDate(po, today), playIn(po) ? 2 : 14);
  return today > end ? today : end;
}
export function dueGame(po: PlayoffState, s: PlayoffSeries, today: string) {
  return addDaysIso(startDate(po, today), nextNumber(s) * 2);
}
function lastGame(po: PlayoffState, id: string, today: string) {
  let last: string | undefined;
  for (const s of po.series) {
    const game = s.lastGame;
    if (game && (s.highSeedId === id || s.lowSeedId === id) && (!last || game.date > last)) last = game.date;
  }
  return last ?? po.opening ?? startDate(po, today);
}

// 휴식은 팁오프 전에 반영하되 종료 시 원본 상태에서 한 차례만 정산한다.
export function restedTeam(team: Team, last: string, date: string): Team {
  return {
    ...team,
    players: team.players.map((p) => ({ ...p, fatigue: recoveredFatigue(p.fatigue ?? 0, last, date) })),
  };
}
// 원본 [ENG-PX]의 시리즈별 슛감. 주 난수를 소비하지 않고 팀별 표준편차 2.5점으로 고정한다.
function seriesForm(po: PlayoffState, s: PlayoffSeries, club: string) {
  const key = [po.seed ?? 'legacy', po.opening, s.id, club, 'form'].join('/');
  const u = Math.max(1e-9, roll(key + '/radial'));
  return 2.5 * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * roll(key + '/angle'));
}

export function playoffMatch(
  po: PlayoffState,
  s: PlayoffSeries,
  teams: Team[],
  user: string | null,
  today: string
) {
  const g = nextNumber(s);
  const date = dueGame(po, s, today);
  const homeHigh = s.bestOf === 1 || [1, 2, 5, 7].includes(g);
  const ready = (id: string) => restedTeam(teams.find((t) => t.id === id)!, lastGame(po, id, today), date);
  const homeTeam = ready(homeHigh ? s.highSeedId : s.lowSeedId);
  const awayTeam = ready(homeHigh ? s.lowSeedId : s.highSeedId);
  const gameId = s.id + '-g' + g;
  const live = createLiveMatchSession({
    mode: 'playoff',
    gameId,
    date,
    playoffSeriesId: s.id,
    roundLabel: s.label + ' G' + g,
    eventLabel: s.label + ' · ' + g + '차전',
    isPreseason: false,
    isPlayoff: true,
    countsForStandings: false,
    homeTeam,
    awayTeam,
    userTeamId: user === awayTeam.id ? user : homeTeam.id,
    seed: Math.floor(roll([po.seed ?? 'old', date, gameId, homeTeam.id, awayTeam.id].join('/')) * 4294967296),
  });
  if (s.bestOf === 7) {
    live.seriesPlan = studySeries(live, s);
    live.seriesForm = seriesForm(po, s, homeTeam.id) - seriesForm(po, s, awayTeam.id);
    // 득점은 실제 슛으로만 기록한다. 양 팀 야투 약 170회와 슛당 2.4점을 기준으로 환산한다.
    live.homeEdge = (live.homeEdge ?? 0) + live.seriesForm / (170 * 2.4);
  }
  return live;
}
export function seriesGames(s: PlayoffSeries) {
  return s.games ?? (s.lastGame ? [s.lastGame] : []);
}

// 직접 지휘와 자동 진행은 같은 순서로 같은 날짜의 다른 시리즈까지 처리한다.
export function throughPlayoffDay(
  po: PlayoffState,
  teams: Team[],
  until: string,
  medical: SeriesMedical,
  manual?: GameResult
) {
  const updated = {
    ...po,
    roundStart: startDate(po, medical.start),
    series: po.series.map((s) => ({ ...s })),
  };
  let consumed = false;
  for (let n = 1; n <= (playIn(po) ? 1 : 7); n++) {
    const date = addDaysIso(updated.roundStart, 2 * n);
    if (date > until) break;
    for (const series of updated.series) {
      if (series.winnerId || nextNumber(series) !== n) continue;
      const id = series.id + '-g' + n;
      const box =
        manual?.gameId === id
          ? manual
          : liveMatchToGameResult(
              simLiveToEnd(playoffMatch(updated, series, teams, medical.userId, medical.start))
            );
      if (box === manual) consumed = true;
      if (
        box.date !== date ||
        box.homeScore === box.awayScore ||
        ![series.highSeedId, series.lowSeedId].every((t) => [box.homeTeamId, box.awayTeamId].includes(t))
      )
        throw Error('플레이오프 날짜 또는 대진 불일치');
      for (const club of [box.homeTeamId, box.awayTeamId]) {
        const away = club === box.awayTeamId;
        const team = teams.find((t) => t.id === club)!;
        let draws = 0;
        applyPostGameFatigueAndMedical({
          team,
          boxScore: away ? box.awayBox : box.homeBox,
          gameDate: date,
          lastTeamGameDate: lastGame(updated, club, medical.start),
          away,
          playoff: true,
          isUserTeam: club === medical.userId,
          newLogs: medical.logs,
          newInbox: medical.inbox,
          rng: () => roll([po.seed ?? 'old', 'health', date, id, club, draws++].join('/')),
        });
      }
      const winner = box.homeScore > box.awayScore ? box.homeTeamId : box.awayTeamId;
      if (winner === series.highSeedId) series.highWins++;
      else series.lowWins++;
      if (Math.max(series.highWins, series.lowWins) > series.bestOf / 2) series.winnerId = winner;
      series.games = [...seriesGames(series), box];
      series.lastGame = box;
      medical.results?.unshift(box);
    }
  }
  if (manual && !consumed) throw Error('이미 정산됐거나 예정되지 않은 경기입니다.');
  return updated;
}
export function seriesMvp(s: PlayoffSeries, champ: Team): PlayoffState['finalsMvp'] {
  if (!s.winnerId || s.winnerId !== champ.id) return null;
  // 실제 출전한 선수의 누적 기여를 기준으로 선정하고 경기당 수치는 출전한 경기만 센다.
  const games = seriesGames(s);
  const lines = games.flatMap((g) => (g.homeTeamId === champ.id ? g.homeBox : g.awayBox));
  const played = champ.players
    .filter((p) => !p.isTwoWay)
    .flatMap((p) => {
      const rows = lines.filter((b) => b.playerId === p.id && b.min > 0);
      if (!rows.length) return [];
      const sum = (k: 'pts' | 'reb' | 'ast') => rows.reduce((n, v) => n + v[k], 0);
      const score = rows.reduce(
        (total, v) =>
          total +
          v.pts +
          v.reb * 0.75 +
          v.ast * 1.35 +
          v.stl * 1.6 +
          v.blk * 1.5 -
          (v.tov ?? 0) * 1.25 -
          (v.fga - v.fgm) * 0.52 -
          (v.fta - v.ftm) * 0.44,
        0
      );
      const avg = (k: 'pts' | 'reb' | 'ast') => Number((sum(k) / rows.length).toFixed(1));
      return [
        {
          score,
          line: {
            playerId: p.id,
            name: p.name,
            teamId: champ.id,
            games: rows.length,
            ppg: avg('pts'),
            rpg: avg('reb'),
            apg: avg('ast'),
          },
        },
      ];
    });
  return played.sort((a, b) => b.score - a.score || b.line.games - a.line.games)[0]?.line ?? null;
}
