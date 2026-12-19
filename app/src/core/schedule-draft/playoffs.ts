import type {
  PlayoffAdjustmentId,
  PlayoffGameTacticalLogEntry,
  PlayoffSeries,
  PlayoffStarCoverage,
  PlayoffState,
  Team,
} from '../../types/game';
import { simulateMatch } from '../match/matchEngine';
import {
  chooseAdaptiveAiSeriesAdjustment,
  computeSeriesAdaptationState,
  computeStarCoverageModifiers,
} from '../match/playoffTacticsEngine';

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

export function initializePlayoffs(
  teams: Team[],
  options?: { playInEnabled?: boolean }
): PlayoffState {
  const playInEnabled = options?.playInEnabled ?? true;
  const east = sortConferenceStandings(teams, 'East').slice(0, 10).map((t) => t.id);
  const west = sortConferenceStandings(teams, 'West').slice(0, 10).map((t) => t.id);

  if (!playInEnabled) {
    const r1: PlayoffSeries[] = [
      { id: 'r1-e-18', round: 1, conference: 'East', label: '동부 1R (1 vs 8)', highSeedId: east[0], lowSeedId: east[7], highSeedNum: 1, lowSeedNum: 8, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null },
      { id: 'r1-e-45', round: 1, conference: 'East', label: '동부 1R (4 vs 5)', highSeedId: east[3], lowSeedId: east[4], highSeedNum: 4, lowSeedNum: 5, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null },
      { id: 'r1-e-36', round: 1, conference: 'East', label: '동부 1R (3 vs 6)', highSeedId: east[2], lowSeedId: east[5], highSeedNum: 3, lowSeedNum: 6, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null },
      { id: 'r1-e-27', round: 1, conference: 'East', label: '동부 1R (2 vs 7)', highSeedId: east[1], lowSeedId: east[6], highSeedNum: 2, lowSeedNum: 7, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null },
      { id: 'r1-w-18', round: 1, conference: 'West', label: '서부 1R (1 vs 8)', highSeedId: west[0], lowSeedId: west[7], highSeedNum: 1, lowSeedNum: 8, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null },
      { id: 'r1-w-45', round: 1, conference: 'West', label: '서부 1R (4 vs 5)', highSeedId: west[3], lowSeedId: west[4], highSeedNum: 4, lowSeedNum: 5, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null },
      { id: 'r1-w-36', round: 1, conference: 'West', label: '서부 1R (3 vs 6)', highSeedId: west[2], lowSeedId: west[5], highSeedNum: 3, lowSeedNum: 6, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null },
      { id: 'r1-w-27', round: 1, conference: 'West', label: '서부 1R (2 vs 7)', highSeedId: west[1], lowSeedId: west[6], highSeedNum: 2, lowSeedNum: 7, highWins: 0, lowWins: 0, bestOf: 7, winnerId: null },
    ];
    return {
      stage: 'r1',
      eastSeeds: east.slice(0, 8),
      westSeeds: west.slice(0, 8),
      series: r1,
      championId: null,
      finalsMvp: null,
    };
  }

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

export function simSinglePlayoffSeriesGame(
  s: PlayoffSeries,
  teams: Team[],
  date: string,
  userTeamId?: string
): PlayoffSeries {
  if (s.winnerId) return s;
  const needed = s.bestOf === 1 ? 1 : 4;
  const g = s.highWins + s.lowWins + 1;
  const highIsHome = s.bestOf === 1 || [1, 2, 5, 7].includes(g);
  const highTeam = getTeam(teams, s.highSeedId);
  const lowTeam = getTeam(teams, s.lowSeedId);
  const home = highIsHome ? highTeam : lowTeam;
  const away = highIsHome ? lowTeam : highTeam;

  const isAdaptationActive = Boolean(
    (userTeamId && (s.highSeedId === userTeamId || s.lowSeedId === userTeamId)) ||
      s.highStarCoverage ||
      s.lowStarCoverage ||
      s.highSmallBallClutch ||
      s.lowSmallBallClutch ||
      s.userBriefingBoost
  );

  const history = s.gameHistory ?? [];
  const aiHighPlan = chooseAdaptiveAiSeriesAdjustment(highTeam, lowTeam, history, true);
  const aiLowPlan = chooseAdaptiveAiSeriesAdjustment(lowTeam, highTeam, history, false);

  const highAdj: PlayoffAdjustmentId = !isAdaptationActive
    ? s.highAdjustment ?? aiHighPlan.adjustment
    : userTeamId && s.highSeedId === userTeamId
      ? s.highAdjustment ?? aiHighPlan.adjustment
      : s.highAdjustment && history.length === 0
        ? s.highAdjustment
        : aiHighPlan.adjustment;

  const lowAdj: PlayoffAdjustmentId = !isAdaptationActive
    ? s.lowAdjustment ?? aiLowPlan.adjustment
    : userTeamId && s.lowSeedId === userTeamId
      ? s.lowAdjustment ?? aiLowPlan.adjustment
      : s.lowAdjustment && history.length === 0
        ? s.lowAdjustment
        : aiLowPlan.adjustment;

  const highCov: PlayoffStarCoverage =
    userTeamId && s.highSeedId === userTeamId
      ? s.highStarCoverage ?? aiHighPlan.coverage
      : s.highStarCoverage && history.length === 0
        ? s.highStarCoverage
        : aiHighPlan.coverage;

  const lowCov: PlayoffStarCoverage =
    userTeamId && s.lowSeedId === userTeamId
      ? s.lowStarCoverage ?? aiLowPlan.coverage
      : s.lowStarCoverage && history.length === 0
        ? s.lowStarCoverage
        : aiLowPlan.coverage;

  const highSmallBall = Boolean(s.highSmallBallClutch);
  const lowSmallBall = Boolean(s.lowSmallBallClutch);

  const highAdapt = computeSeriesAdaptationState({
    series: s,
    myTeam: highTeam,
    opponent: lowTeam,
    isHighSeed: true,
    myAdj: highAdj,
    oppAdj: lowAdj,
    myCoverage: highCov,
    mySmallBallClutch: highSmallBall,
  });

  const lowAdapt = computeSeriesAdaptationState({
    series: s,
    myTeam: lowTeam,
    opponent: highTeam,
    isHighSeed: false,
    myAdj: lowAdj,
    oppAdj: highAdj,
    myCoverage: lowCov,
    mySmallBallClutch: lowSmallBall,
  });

  const res = simulateMatch(`${s.id}-g${g}`, date, home, away, false, true, `${s.label} G${g}`, {
    seriesAdjustments: {
      home: highIsHome ? highAdj : lowAdj,
      away: highIsHome ? lowAdj : highAdj,
    },
    ...(isAdaptationActive
      ? {
          seriesAdaptationDelta: {
            homeOff: highIsHome ? highAdapt.totalOffDelta : lowAdapt.totalOffDelta,
            homeDef: highIsHome ? highAdapt.totalDefDelta : lowAdapt.totalDefDelta,
            homePace: highIsHome ? highAdapt.totalPaceDelta : lowAdapt.totalPaceDelta,
            awayOff: highIsHome ? lowAdapt.totalOffDelta : highAdapt.totalOffDelta,
            awayDef: highIsHome ? lowAdapt.totalDefDelta : highAdapt.totalDefDelta,
            awayPace: highIsHome ? lowAdapt.totalPaceDelta : highAdapt.totalPaceDelta,
          },
        }
      : {}),
  });

  const highWon =
    (highIsHome && res.homeScore > res.awayScore) || (!highIsHome && res.awayScore > res.homeScore);
  const highWins = s.highWins + (highWon ? 1 : 0);
  const lowWins = s.lowWins + (highWon ? 0 : 1);
  const margin = Math.abs(res.homeScore - res.awayScore);

  const highCovMod = computeStarCoverageModifiers(highTeam, lowTeam, highCov, highSmallBall);
  const lowCovMod = computeStarCoverageModifiers(lowTeam, highTeam, lowCov, lowSmallBall);

  const nextHighFatigue = Math.min(
    95,
    Math.max(0, Math.round((s.highSeriesFatigue ?? 0) + highCovMod.fatigueGain + (res.overtime ? 6 : 0)))
  );
  const nextLowFatigue = Math.min(
    95,
    Math.max(0, Math.round((s.lowSeriesFatigue ?? 0) + lowCovMod.fatigueGain + (res.overtime ? 6 : 0)))
  );

  const swingBase = margin >= 14 ? 28 : margin >= 7 ? 20 : 14;
  const roadBonus = (highWon && !highIsHome) || (!highWon && highIsHome) ? 8 : 0;
  const momentumShift = (highWon ? 1 : -1) * (swingBase + roadBonus);
  const nextMomentum = Math.max(-100, Math.min(100, Math.round((s.momentum ?? 0) * 0.65 + momentumShift)));

  const logEntry: PlayoffGameTacticalLogEntry = {
    gameNumber: g,
    date,
    homeTeamId: home.id,
    awayTeamId: away.id,
    homeScore: res.homeScore,
    awayScore: res.awayScore,
    winnerId: highWon ? s.highSeedId : s.lowSeedId,
    highAdjustment: highAdj,
    lowAdjustment: lowAdj,
    highStarCoverage: highCov,
    lowStarCoverage: lowCov,
    highSmallBallClutch: highSmallBall,
    lowSmallBallClutch: lowSmallBall,
    counterVerdict: highWon ? highAdapt.verdict : lowAdapt.verdict,
    highAdaptationDelta: highAdapt.adaptationDelta,
    lowAdaptationDelta: lowAdapt.adaptationDelta,
  };

  // Pre-compute AI coach's next-game adaptive response so War Room displays live scouting!
  const updatedHistory = [...history, logEntry];
  const nextHighAi = chooseAdaptiveAiSeriesAdjustment(highTeam, lowTeam, updatedHistory, true);
  const nextLowAi = chooseAdaptiveAiSeriesAdjustment(lowTeam, highTeam, updatedHistory, false);

  return {
    ...s,
    highWins,
    lowWins,
    highAdjustment: isAdaptationActive
      ? userTeamId && s.highSeedId === userTeamId
        ? highAdj
        : nextHighAi.adjustment
      : highAdj,
    lowAdjustment: isAdaptationActive
      ? userTeamId && s.lowSeedId === userTeamId
        ? lowAdj
        : nextLowAi.adjustment
      : lowAdj,
    ...(isAdaptationActive
      ? {
          highStarCoverage: userTeamId && s.highSeedId === userTeamId ? highCov : nextHighAi.coverage,
          lowStarCoverage: userTeamId && s.lowSeedId === userTeamId ? lowCov : nextLowAi.coverage,
        }
      : {}),
    highSeriesFatigue: nextHighFatigue,
    lowSeriesFatigue: nextLowFatigue,
    momentum: nextMomentum,
    gameHistory: updatedHistory,
    winnerId: highWins >= needed ? s.highSeedId : lowWins >= needed ? s.lowSeedId : null,
    lastGame: res,
  };
}

export function accumulatePlayoffGameStats(
  prevStats: Record<string, import('../../types/game').PlayerPlayoffStats> | undefined,
  prevProcessedIds: string[] | undefined,
  result: import('../../types/game').GameResult,
  round: number
): {
  playerStats: Record<string, import('../../types/game').PlayerPlayoffStats>;
  processedGameIds: string[];
  added: boolean;
} {
  const nextStats: Record<string, import('../../types/game').PlayerPlayoffStats> = prevStats
    ? structuredClone(prevStats)
    : {};
  const processedList = prevProcessedIds ? [...prevProcessedIds] : [];

  // NBA official rule: Play-In Tournament (round 0) does NOT count toward official Playoff career totals
  if (round < 1) {
    return { playerStats: nextStats, processedGameIds: processedList, added: false };
  }
  if (processedList.includes(result.gameId)) {
    return { playerStats: nextStats, processedGameIds: processedList, added: false };
  }

  processedList.push(result.gameId);
  const isFinals = round === 4;

  const ingestBox = (box: import('../../types/game').GameResult['homeBox'], teamId: string) => {
    for (const line of box) {
      if (line.min <= 0 && line.pts === 0 && line.reb === 0 && line.ast === 0) continue;
      const is40Plus = line.pts >= 40 ? 1 : 0;
      const existing = nextStats[line.playerId];
      if (!existing) {
        nextStats[line.playerId] = {
          playerId: line.playerId,
          name: line.name,
          pos: line.pos,
          teamId,
          gp: 1,
          min: line.min,
          pts: line.pts,
          reb: line.reb,
          ast: line.ast,
          stl: line.stl,
          blk: line.blk,
          fgm: line.fgm,
          fga: line.fga,
          tpm: line.tpm,
          tpa: line.tpa,
          games40Plus: is40Plus,
          finalsGp: isFinals ? 1 : 0,
          finalsPts: isFinals ? line.pts : 0,
          finals40Plus: isFinals ? is40Plus : 0,
        };
      } else {
        existing.teamId = teamId;
        existing.gp += 1;
        existing.min += line.min;
        existing.pts += line.pts;
        existing.reb += line.reb;
        existing.ast += line.ast;
        existing.stl += line.stl;
        existing.blk += line.blk;
        existing.fgm += line.fgm;
        existing.fga += line.fga;
        existing.tpm += line.tpm;
        existing.tpa += line.tpa;
        existing.games40Plus += is40Plus;
        if (isFinals) {
          existing.finalsGp += 1;
          existing.finalsPts += line.pts;
          existing.finals40Plus += is40Plus;
        }
      }
    }
  };

  ingestBox(result.homeBox, result.homeTeamId);
  ingestBox(result.awayBox, result.awayTeamId);

  return { playerStats: nextStats, processedGameIds: processedList, added: true };
}

function playSeriesToCompletionWithGames(
  s: PlayoffSeries,
  teams: Team[],
  date: string
): { series: PlayoffSeries; playedGames: import('../../types/game').GameResult[] } {
  let current = s;
  const playedGames: import('../../types/game').GameResult[] = [];
  while (!current.winnerId) {
    current = simSinglePlayoffSeriesGame(current, teams, date);
    if (current.lastGame) {
      playedGames.push(current.lastGame);
    }
  }
  return { series: current, playedGames };
}

export function advancePlayoffRound(playoffs: PlayoffState, teams: Team[], date: string): PlayoffState {
  if (playoffs.stage === 'complete') return playoffs;

  let nextPlayerStats = playoffs.playerStats ? structuredClone(playoffs.playerStats) : {};
  let nextProcessedIds = playoffs.processedGameIds ? [...playoffs.processedGameIds] : [];

  const nextSeries = playoffs.series.map((s) => {
    const res = playSeriesToCompletionWithGames(s, teams, date);
    for (const g of res.playedGames) {
      const acc = accumulatePlayoffGameStats(nextPlayerStats, nextProcessedIds, g, s.round);
      nextPlayerStats = acc.playerStats;
      nextProcessedIds = acc.processedGameIds;
    }
    return res.series;
  });

  const baseUpdated: PlayoffState = {
    ...playoffs,
    playerStats: nextPlayerStats,
    processedGameIds: nextProcessedIds,
  };

  if (playoffs.stage === 'playin_1') {
    const e78 = nextSeries.find((s) => s.id === 'pi-e-78')!;
    const e910 = nextSeries.find((s) => s.id === 'pi-e-910')!;
    const w78 = nextSeries.find((s) => s.id === 'pi-w-78')!;
    const w910 = nextSeries.find((s) => s.id === 'pi-w-910')!;

    const eLoser78 = e78.winnerId === e78.highSeedId ? e78.lowSeedId : e78.highSeedId;
    const wLoser78 = w78.winnerId === w78.highSeedId ? w78.lowSeedId : w78.highSeedId;

    return {
      ...baseUpdated,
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

    return { ...baseUpdated, stage: 'r1', series: [...nextSeries, ...r1] };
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
    return { ...baseUpdated, stage: 'r2', series: [...nextSeries, ...r2] };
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
    return { ...baseUpdated, stage: 'cf', series: [...nextSeries, ...cf] };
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
    return { ...baseUpdated, stage: 'finals', series: [...nextSeries, finals] };
  }

  // Finals complete — prefer real Finals box score performance for Finals MVP when available!
  const finals = nextSeries.find((s) => s.id === 'nba-finals')!;
  const champTeam = getTeam(teams, finals.winnerId!);
  const champFinalsCandidates = champTeam.players
    .filter((p) => !p.isTwoWay)
    .map((p) => {
      const st = nextPlayerStats[p.id];
      const fgp = st?.finalsGp ?? 0;
      const finalsPpg = fgp > 0 ? (st?.finalsPts ?? 0) / fgp : 0;
      const poGp = Math.max(1, st?.gp ?? 1);
      const poRpg = st ? st.reb / poGp : 0;
      const poApg = st ? st.ast / poGp : 0;
      const mvpScore = fgp > 0 ? finalsPpg * 1.35 + poRpg * 0.55 + poApg * 0.8 + p.ovr * 0.25 : p.ovr;
      return { player: p, st, fgp, finalsPpg, poRpg, poApg, mvpScore };
    })
    .sort((a, b) => b.mvpScore - a.mvpScore);

  const topCandidate = champFinalsCandidates[0];
  const mvpPlayer = topCandidate?.player;

  return {
    ...baseUpdated,
    stage: 'complete',
    series: nextSeries,
    championId: champTeam.id,
    finalsMvp: mvpPlayer
      ? {
          name: mvpPlayer.name,
          teamId: champTeam.id,
          ppg:
            topCandidate.fgp > 0
              ? Number(topCandidate.finalsPpg.toFixed(1))
              : Number((22 + (mvpPlayer.ovr - 80) * 0.75).toFixed(1)),
          rpg:
            topCandidate.st && topCandidate.st.gp > 0
              ? Number(topCandidate.poRpg.toFixed(1))
              : Number((5.5 + (mvpPlayer.pos.includes('C') || mvpPlayer.pos.includes('PF') ? 4.5 : 1.0)).toFixed(1)),
          apg:
            topCandidate.st && topCandidate.st.gp > 0
              ? Number(topCandidate.poApg.toFixed(1))
              : Number((4.5 + (mvpPlayer.pos.includes('PG') ? 3.5 : 0.8)).toFixed(1)),
        }
      : null,
  };
}
