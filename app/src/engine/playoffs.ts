import type { PlayoffSeries, PlayoffState, Team } from '../types/game';
import {applyPostGameFatigueAndMedical} from './medicalEngine';
import {addDaysIso} from '../utils/format';
import type {InboxMessage,ActivityLog} from '../types/game';
import { simulateMatch } from './matchEngine';

export function sortConferenceStandings(teams: Team[], conference: 'East' | 'West'): Team[] {
  return teams
    .filter((t) => t.conference === conference)
    .sort((a, b) => {
      const pctA = a.wins / Math.max(1, a.wins + a.losses);
      const pctB = b.wins / Math.max(1, b.wins + b.losses);
      if (pctB !== pctA) return pctB - pctA;
      const diffA = a.pointsFor - a.pointsAgainst;
      const diffB = b.pointsFor - b.pointsAgainst;
      return diffB - diffA;
    });
}

export function initializePlayoffs(teams: Team[]): PlayoffState {
  const east = sortConferenceStandings(teams, 'East').slice(0, 10).map((t) => t.id);
  const west = sortConferenceStandings(teams, 'West').slice(0, 10).map((t) => t.id);

  const series: PlayoffSeries[] = [
    {
      id: 'pi-e-78',
      round: 0,
      conference: 'East',
      label: '동부 플레이인 (7 vs 8)',
      highSeedId: east[6],
      lowSeedId: east[7],
      highSeedNum: 7,
      lowSeedNum: 8,
      highWins: 0,
      lowWins: 0,
      bestOf: 1,
      winnerId: null,
    },
    {
      id: 'pi-e-910',
      round: 0,
      conference: 'East',
      label: '동부 플레이인 (9 vs 10)',
      highSeedId: east[8],
      lowSeedId: east[9],
      highSeedNum: 9,
      lowSeedNum: 10,
      highWins: 0,
      lowWins: 0,
      bestOf: 1,
      winnerId: null,
    },
    {
      id: 'pi-w-78',
      round: 0,
      conference: 'West',
      label: '서부 플레이인 (7 vs 8)',
      highSeedId: west[6],
      lowSeedId: west[7],
      highSeedNum: 7,
      lowSeedNum: 8,
      highWins: 0,
      lowWins: 0,
      bestOf: 1,
      winnerId: null,
    },
    {
      id: 'pi-w-910',
      round: 0,
      conference: 'West',
      label: '서부 플레이인 (9 vs 10)',
      highSeedId: west[8],
      lowSeedId: west[9],
      highSeedNum: 9,
      lowSeedNum: 10,
      highWins: 0,
      lowWins: 0,
      bestOf: 1,
      winnerId: null,
    },
  ];

  return {
    stage: 'playin_1',
    eastSeeds: east,
    westSeeds: west,
    series,
    championId: null,
    finalsMvp: null,
  };
}

function getTeam(teams: Team[], id: string): Team {
  return teams.find((t) => t.id === id)!;
}

interface SeriesMedical {
  userId:string|null;logs:ActivityLog[];inbox:InboxMessage[];start:string;
}
function playSeriesToCompletion(s: PlayoffSeries, teams: Team[], date: string, medical?:SeriesMedical): PlayoffSeries {
  if (s.winnerId) return s;
  const needed = s.bestOf === 1 ? 1 : 4;
  let highWins = s.highWins;
  let lowWins = s.lowWins;
  let lastGame = s.lastGame;
  let g = highWins + lowWins;
  let lastDate=medical?.start;

  while (highWins < needed && lowWins < needed) {
    g++;
    const highIsHome = s.bestOf === 1 || [1, 2, 5, 7].includes(g);
    const home = getTeam(teams, highIsHome ? s.highSeedId : s.lowSeedId);
    const away = getTeam(teams, highIsHome ? s.lowSeedId : s.highSeedId);
    const days=medical?Math.max(0,Math.round((Date.parse(date)-Date.parse(medical.start))/86400000)):0;
    const gameDate=medical?addDaysIso(medical.start,Math.ceil(g*days/s.bestOf)):date;
    const res = simulateMatch(`${s.id}-g${g}`, gameDate, home, away, false, true, `${s.label} G${g}`);
    if(medical){
      for(const team of [home,away])applyPostGameFatigueAndMedical({
        team,boxScore:team===home?res.homeBox:res.awayBox,gameDate,lastTeamGameDate:lastDate,away:team===away,
        playoff:true,isUserTeam:team.id===medical.userId,newLogs:medical.logs,newInbox:medical.inbox
      });
      lastDate=gameDate;
    }
    lastGame = res;
    const highWon =
      (highIsHome && res.homeScore > res.awayScore) || (!highIsHome && res.awayScore > res.homeScore);
    if (highWon) highWins++;
    else lowWins++;
  }

  return {
    ...s,
    highWins,
    lowWins,
    winnerId: highWins >= needed ? s.highSeedId : s.lowSeedId,
    lastGame,
  };
}

export function advancePlayoffRound(playoffs: PlayoffState, teams: Team[], date: string, medical?:SeriesMedical): PlayoffState {
  if (playoffs.stage === 'complete') return playoffs;

  const nextSeries = playoffs.series.map((s) => playSeriesToCompletion(s, teams, date, medical));

  if (playoffs.stage === 'playin_1') {
    const e78 = nextSeries.find((s) => s.id === 'pi-e-78')!;
    const e910 = nextSeries.find((s) => s.id === 'pi-e-910')!;
    const w78 = nextSeries.find((s) => s.id === 'pi-w-78')!;
    const w910 = nextSeries.find((s) => s.id === 'pi-w-910')!;

    const eLoser78 = e78.winnerId === e78.highSeedId ? e78.lowSeedId : e78.highSeedId;
    const wLoser78 = w78.winnerId === w78.highSeedId ? w78.lowSeedId : w78.highSeedId;

    return {
      ...playoffs,
      stage: 'playin_2',
      series: [
        ...nextSeries,
        {
          id: 'pi-e-8th',
          round: 0,
          conference: 'East',
          label: '동부 8번 시드 결정전',
          highSeedId: eLoser78,
          lowSeedId: e910.winnerId!,
          highSeedNum: 8,
          lowSeedNum: 9,
          highWins: 0,
          lowWins: 0,
          bestOf: 1,
          winnerId: null,
        },
        {
          id: 'pi-w-8th',
          round: 0,
          conference: 'West',
          label: '서부 8번 시드 결정전',
          highSeedId: wLoser78,
          lowSeedId: w910.winnerId!,
          highSeedNum: 8,
          lowSeedNum: 9,
          highWins: 0,
          lowWins: 0,
          bestOf: 1,
          winnerId: null,
        },
      ],
    };
  }

  if (playoffs.stage === 'playin_2') {
    const e7 = nextSeries.find((s) => s.id === 'pi-e-78')!.winnerId!;
    const e8 = nextSeries.find((s) => s.id === 'pi-e-8th')!.winnerId!;
    const w7 = nextSeries.find((s) => s.id === 'pi-w-78')!.winnerId!;
    const w8 = nextSeries.find((s) => s.id === 'pi-w-8th')!.winnerId!;

    const e = playoffs.eastSeeds;
    const w = playoffs.westSeeds;

    const r1: PlayoffSeries[] = [
      { id: 'r1-e-18', round: 1, conference: 'East', label: '동부 1R (1 vs 8)', highSeedId: e[0], lowSeedId: e8, highSeedNum: 1, lowSeedNum: 8, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null },
      { id: 'r1-e-45', round: 1, conference: 'East', label: '동부 1R (4 vs 5)', highSeedId: e[3], lowSeedId: e[4], highSeedNum: 4, lowSeedNum: 5, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null },
      { id: 'r1-e-36', round: 1, conference: 'East', label: '동부 1R (3 vs 6)', highSeedId: e[2], lowSeedId: e[5], highSeedNum: 3, lowSeedNum: 6, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null },
      { id: 'r1-e-27', round: 1, conference: 'East', label: '동부 1R (2 vs 7)', highSeedId: e[1], lowSeedId: e7, highSeedNum: 2, lowSeedNum: 7, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null },
      { id: 'r1-w-18', round: 1, conference: 'West', label: '서부 1R (1 vs 8)', highSeedId: w[0], lowSeedId: w8, highSeedNum: 1, lowSeedNum: 8, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null },
      { id: 'r1-w-45', round: 1, conference: 'West', label: '서부 1R (4 vs 5)', highSeedId: w[3], lowSeedId: w[4], highSeedNum: 4, lowSeedNum: 5, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null },
      { id: 'r1-w-36', round: 1, conference: 'West', label: '서부 1R (3 vs 6)', highSeedId: w[2], lowSeedId: w[5], highSeedNum: 3, lowSeedNum: 6, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null },
      { id: 'r1-w-27', round: 1, conference: 'West', label: '서부 1R (2 vs 7)', highSeedId: w[1], lowSeedId: w7, highSeedNum: 2, lowSeedNum: 7, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null },
    ];

    return { ...playoffs, stage: 'r1', series: [...nextSeries, ...r1] };
  }

  if (playoffs.stage === 'r1') {
    const winOf = (id: string) => {
      const s = nextSeries.find((x) => x.id === id)!;
      return { id: s.winnerId!, seed: s.winnerId === s.highSeedId ? s.highSeedNum : s.lowSeedNum };
    };
    const mk = (id: string, conf: 'East' | 'West', label: string, a: { id: string; seed: number }, b: { id: string; seed: number }): PlayoffSeries => {
      const high = a.seed <= b.seed ? a : b;
      const low = a.seed <= b.seed ? b : a;
      return { id, round: 2, conference: conf, label, highSeedId: high.id, lowSeedId: low.id, highSeedNum: high.seed, lowSeedNum: low.seed, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null };
    };
    const r2: PlayoffSeries[] = [
      mk('r2-e-1', 'East', '동부 세미파이널 A', winOf('r1-e-18'), winOf('r1-e-45')),
      mk('r2-e-2', 'East', '동부 세미파이널 B', winOf('r1-e-27'), winOf('r1-e-36')),
      mk('r2-w-1', 'West', '서부 세미파이널 A', winOf('r1-w-18'), winOf('r1-w-45')),
      mk('r2-w-2', 'West', '서부 세미파이널 B', winOf('r1-w-27'), winOf('r1-w-36')),
    ];
    return { ...playoffs, stage: 'r2', series: [...nextSeries, ...r2] };
  }

  if (playoffs.stage === 'r2') {
    const winOf = (id: string) => {
      const s = nextSeries.find((x) => x.id === id)!;
      return { id: s.winnerId!, seed: s.winnerId === s.highSeedId ? s.highSeedNum : s.lowSeedNum };
    };
    const mk = (id: string, conf: 'East' | 'West', label: string, a: { id: string; seed: number }, b: { id: string; seed: number }): PlayoffSeries => {
      const high = a.seed <= b.seed ? a : b;
      const low = a.seed <= b.seed ? b : a;
      return { id, round: 3, conference: conf, label, highSeedId: high.id, lowSeedId: low.id, highSeedNum: high.seed, lowSeedNum: low.seed, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null };
    };
    const cf: PlayoffSeries[] = [
      mk('cf-east', 'East', '동부 컨퍼런스 파이널', winOf('r2-e-1'), winOf('r2-e-2')),
      mk('cf-west', 'West', '서부 컨퍼런스 파이널', winOf('r2-w-1'), winOf('r2-w-2')),
    ];
    return { ...playoffs, stage: 'cf', series: [...nextSeries, ...cf] };
  }

  if (playoffs.stage === 'cf') {
    const eChamp = nextSeries.find((s) => s.id === 'cf-east')!.winnerId!;
    const wChamp = nextSeries.find((s) => s.id === 'cf-west')!.winnerId!;
    const eTeam = getTeam(teams, eChamp);
    const wTeam = getTeam(teams, wChamp);
    const eHigher = eTeam.wins >= wTeam.wins;

    const finals: PlayoffSeries = {
      id: 'nba-finals',
      round: 4,
      conference: 'Finals',
      label: '2027 NBA FINALS',
      highSeedId: eHigher ? eChamp : wChamp,
      lowSeedId: eHigher ? wChamp : eChamp,
      highSeedNum: 1,
      lowSeedNum: 1,
      highWins: 0,
      lowWins: 0,
      bestOf: 7,
      winnerId: null,
    };
    return { ...playoffs, stage: 'finals', series: [...nextSeries, finals] };
  }

  // Finals complete
  const finals = nextSeries.find((s) => s.id === 'nba-finals')!;
  const champTeam = getTeam(teams, finals.winnerId!);
  const mvpPlayer = [...champTeam.players]
    .filter((p) => !p.isTwoWay)
    .sort((a, b) => b.ovr - a.ovr)[0];

  return {
    ...playoffs,
    stage: 'complete',
    series: nextSeries,
    championId: champTeam.id,
    finalsMvp: mvpPlayer
      ? {
          name: mvpPlayer.name,
          teamId: champTeam.id,
          ppg: Number((22 + (mvpPlayer.ovr - 80) * 0.75).toFixed(1)),
          rpg: Number((5.5 + (mvpPlayer.pos.includes('C') || mvpPlayer.pos.includes('PF') ? 4.5 : 1.0)).toFixed(1)),
          apg: Number((4.5 + (mvpPlayer.pos.includes('PG') ? 3.5 : 0.8)).toFixed(1)),
        }
      : null,
  };
}
