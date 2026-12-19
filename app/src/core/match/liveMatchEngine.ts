import type {
  GameResult,
  HalftimeAdjustmentId,
  HiddenArchetypeTrigger,
  LiveFoulStrategy,
  LiveMatchState,
  LivePlayEvent,
  LivePlayerState,
  LiveShotZone,
  Player,
  PlayerBoxLine,
  PlayoffAdjustmentId,
  PlayoffStarCoverage,
  ScheduleEventType,
  Team,
  TeamTactics,
} from '../../types/game';
import { computeArchetypeMatchEffect } from './archetypeEngine';
import { computePlayerBadgeMatchModifiers } from './badgeEngine';
import { isTwoWayRegularSeasonEligible } from '../cba/cbaRulesEngine';
import {
  computeHiddenArchetypeEdge,
  computeTeamHiddenChemistryEdge,
  isNationalTvGame,
  type HiddenGameContext,
} from './hiddenArchetypeEngine';
import { hasMinuteRestriction, shouldRestPlayerForGame } from './medicalEngine';
import {
  chooseAiSeriesAdjustment,
  getPlayoffAdjustmentMeta,
  getPlayoffStarCoverageMeta,
} from './playoffTacticsEngine';
import {
  chooseAiHalftimeAdjustment,
  evaluateHalftimeAdjustment,
  evaluateSchemeMatchup,
  getVenueAltitudeContext,
} from './tacticsMatchupEngine';

const DEFAULT_TACTICS: TeamTactics = {
  offense: 'balanced',
  defense: 'man',
  pace: 'normal',
};

export function formatGameClock(clockSec: number): string {
  const clamped = Math.max(0, Math.round(clockSec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatQuarterLabel(quarter: number): string {
  return quarter <= 4 ? `Q${quarter}` : `OT${quarter - 4}`;
}

function getLiveRotation(team: Team, isB2B: boolean, isPlayoff: boolean): Player[] {
  // Phase 25 & 26 NBA CBA: 투웨이 선수는 플레이오프 출전 불가 · 정규시즌 최대 50경기 상한
  const cbaEligible = isPlayoff
    ? team.players.filter((p) => !p.isTwoWay)
    : team.players.filter((p) => isTwoWayRegularSeasonEligible(p));
  const rosterPool = cbaEligible.length >= 5 ? cbaEligible : team.players;
  const available = rosterPool.filter((p) => !shouldRestPlayerForGame(p, isB2B, isPlayoff).resting);
  const healthyFallback = rosterPool.filter((p) => !p.injury || p.injury.gamesOut <= 0);
  const pool = available.length >= 8 ? available : healthyFallback.length >= 8 ? healthyFallback : rosterPool;
  const starterSet = new Set(team.starterIds ?? []);
  return [...pool]
    .sort((a, b) => {
      const aStart = starterSet.has(a.id) ? 0 : 1;
      const bStart = starterSet.has(b.id) ? 0 : 1;
      if (aStart !== bStart) return aStart - bStart;
      return Number(a.isTwoWay) - Number(b.isTwoWay) || b.ovr - a.ovr;
    })
    .slice(0, 11);
}

/** HD 능력치 포인트 → 라이브 슛 성공률 환산 (8pt ≈ +2.4%p) */
const HD_MAKE_PER_POINT = 0.003;
/** 아키타입 클러치 포인트 → 라이브 클러치 성공률 환산 (1pt ≈ +1%p) */
const ARCH_CLUTCH_PER_POINT = 0.01;

function toLivePlayers(
  rotation: Player[],
  isPlayoff: boolean,
  hiddenCtx?: HiddenGameContext,
  triggersOut?: HiddenArchetypeTrigger[]
): LivePlayerState[] {
  return rotation.map((p, idx) => {
    const startStamina = Math.max(58, Math.min(100, 100 - Math.round((p.fatigue ?? 0) * 0.32)));
    const bMod = computePlayerBadgeMatchModifiers(p);
    const tend = p.hiddenProfile?.tendencies;
    // Phase 22: 아키타입 효과 (Primary 100% · Secondary 50%) + HD 컨텍스트 효과
    const arch = computeArchetypeMatchEffect(p);
    const hd = hiddenCtx ? computeHiddenArchetypeEdge(p, hiddenCtx) : null;
    if (hd?.trigger && triggersOut && idx < 8) triggersOut.push(hd.trigger);
    return {
      playerId: p.id,
      name: p.name,
      pos: p.pos,
      ovr: p.ovr,
      ratings: { ...p.ratings },
      onCourt: idx < 5,
      isStarter: idx < 5,
      plusMinus: 0,
      stamina: !isPlayoff && hasMinuteRestriction(p) ? Math.min(startStamina, 86) : startStamina,
      fouls: 0,
      secondsPlayed: 0,
      pts: 0,
      reb: 0,
      ast: 0,
      stl: 0,
      blk: 0,
      tov: 0,
      fgm: 0,
      fga: 0,
      tpm: 0,
      tpa: 0,
      ftm: 0,
      fta: 0,
      live2k: {
        threeBonus: bMod.threeBonus,
        rimBonus: bMod.rimBonus,
        midBonus: bMod.midBonus,
        defBonus: bMod.defBonus,
        clutchBonus: bMod.clutchBonus,
        shotThree: tend?.shotThree ?? 38,
        shotRim: tend?.shotRim ?? 32,
        freeThrow: p.subRatings?.freeThrow ?? 78,
        archUsage: arch.usage,
        archThree: arch.three,
        archRim: arch.rim,
        archFgPct: arch.fgPct,
        archThreePct: arch.threePct,
        archClutch: arch.clutch * ARCH_CLUTCH_PER_POINT + (hd?.clutch ?? 0),
        hdMake: hd ? hd.off * HD_MAKE_PER_POINT : 0,
      },
    };
  });
}

function computeCourtOvr(players: LivePlayerState[]): number {
  const active = players.filter((p) => p.onCourt);
  if (active.length === 0) return 75;
  const sum = active.reduce((acc, p) => {
    const stamPenalty = p.stamina < 40 ? 5 : p.stamina < 60 ? 2 : 0;
    return acc + Math.max(50, p.ovr - stamPenalty);
  }, 0);
  return sum / active.length;
}

/**
 * Computes realistic ESPN-style home win probability (1..99%) from score diff,
 * remaining game seconds, and on-court lineup strength.
 */
export function computeWinProbabilityHome(state: Pick<LiveMatchState, 'quarter' | 'clockSec' | 'homeScore' | 'awayScore' | 'homePlayers' | 'awayPlayers' | 'status'>): number {
  if (state.status === 'finished') {
    return state.homeScore > state.awayScore ? 99 : 1;
  }
  const scoreDiff = state.homeScore - state.awayScore;
  const remainingRegSec =
    state.quarter <= 4 ? (4 - state.quarter) * 720 + state.clockSec : state.clockSec;
  const timeFrac = Math.max(0.015, Math.min(1, remainingRegSec / 2880));
  const strengthDiff = (computeCourtOvr(state.homePlayers) - computeCourtOvr(state.awayPlayers)) * 0.42 + 2.2;
  // Standard deviation of remaining scoring margin scales with sqrt(timeFrac)
  const expectedMargin = scoreDiff + strengthDiff * timeFrac;
  const sigma = Math.max(1.8, 12.2 * Math.sqrt(timeFrac));
  const z = expectedMargin / sigma;
  const prob = 1 / (1 + Math.exp(-1.72 * z));
  return Math.max(1, Math.min(99, Math.round(prob * 100)));
}

export function createLiveMatchSession(params: {
  mode: 'schedule' | 'playoff';
  gameId: string;
  playoffSeriesId?: string;
  roundLabel?: string;
  date: string;
  isPreseason: boolean;
  isPlayoff: boolean;
  eventType?: ScheduleEventType;
  eventLabel?: string;
  countsForStandings: boolean;
  homeTeam: Team;
  awayTeam: Team;
  userTeamId: string;
  homeB2B?: boolean;
  awayB2B?: boolean;
  initialAdjustment?: PlayoffAdjustmentId;
  playoffWarRoom?: {
    starCoverage?: PlayoffStarCoverage;
    smallBallClutch?: boolean;
    warRoomOffBonus?: number;
    warRoomDefBonus?: number;
    seriesMomentum?: number;
    userSeriesFatigue?: number;
    oppSeriesFatigue?: number;
    briefingNote?: string;
  };
}): LiveMatchState {
  const homeRot = getLiveRotation(params.homeTeam, Boolean(params.homeB2B), params.isPlayoff);
  const awayRot = getLiveRotation(params.awayTeam, Boolean(params.awayB2B), params.isPlayoff);
  const hiddenTriggers: HiddenArchetypeTrigger[] = [];
  let homeCtx: HiddenGameContext | undefined;
  let awayCtx: HiddenGameContext | undefined;
  if (!params.isPreseason) {
    const nationalTv = isNationalTvGame(params.gameId, params.eventType, params.isPlayoff);
    homeCtx = {
      gameId: params.gameId,
      date: params.date,
      isPlayoff: params.isPlayoff,
      isHome: true,
      isNationalTv: nationalTv,
      team: params.homeTeam,
      opponent: params.awayTeam,
      opponentHasSuperstar: awayRot.some((p) => p.ovr >= 90),
    };
    awayCtx = {
      ...homeCtx,
      isHome: false,
      team: params.awayTeam,
      opponent: params.homeTeam,
      opponentHasSuperstar: homeRot.some((p) => p.ovr >= 90),
    };
    hiddenTriggers.push(
      ...computeTeamHiddenChemistryEdge(params.homeTeam, homeRot).triggers,
      ...computeTeamHiddenChemistryEdge(params.awayTeam, awayRot).triggers
    );
  }
  const homePlayers = toLivePlayers(homeRot, params.isPlayoff, homeCtx, hiddenTriggers);
  const awayPlayers = toLivePlayers(awayRot, params.isPlayoff, awayCtx, hiddenTriggers);

  const userIsHome = params.userTeamId === params.homeTeam.id;
  const userPlayers = userIsHome ? homePlayers : awayPlayers;
  const userTeam = userIsHome ? params.homeTeam : params.awayTeam;
  const oppTeam = userIsHome ? params.awayTeam : params.homeTeam;
  const topStar = [...userPlayers].sort((a, b) => b.ovr - a.ovr)[0];
  const aiAdj: PlayoffAdjustmentId = params.isPlayoff
    ? chooseAiSeriesAdjustment(oppTeam, userTeam)
    : 'balanced_default';
  const altitudeContext = getVenueAltitudeContext(params.homeTeam.abbr);

  const base: LiveMatchState = {
    mode: params.mode,
    hiddenTriggers,
    gameId: params.gameId,
    playoffSeriesId: params.playoffSeriesId,
    roundLabel: params.roundLabel,
    date: params.date,
    isPreseason: params.isPreseason,
    isPlayoff: params.isPlayoff,
    eventType: params.eventType,
    eventLabel: params.eventLabel,
    countsForStandings: params.countsForStandings,
    homeTeamId: params.homeTeam.id,
    awayTeamId: params.awayTeam.id,
    userTeamId: params.userTeamId,
    homeB2B: Boolean(params.homeB2B),
    awayB2B: Boolean(params.awayB2B),
    quarter: 1,
    clockSec: 720,
    possessionTeamId: params.homeTeam.id,
    homeScore: 0,
    awayScore: 0,
    homeQuarters: [0, 0, 0, 0],
    awayQuarters: [0, 0, 0, 0],
    homeTimeoutsLeft: 7,
    awayTimeoutsLeft: 7,
    homeTeamFouls: 0,
    awayTeamFouls: 0,
    homeTactics: { ...(params.homeTeam.tactics ?? DEFAULT_TACTICS) },
    awayTactics: { ...(params.awayTeam.tactics ?? DEFAULT_TACTICS) },
    userCoaching: {
      foulStrategy: 'normal',
      focusPlayerId: topStar?.playerId ?? null,
      momentumBoost: 0,
      autoRotate: true,
      doubleTeamTargetId: null,
      matchupDefenderId: null,
      liveAdjustment: params.initialAdjustment ?? 'balanced_default',
      aiAdjustment: aiAdj,
      starCoverage: params.playoffWarRoom?.starCoverage ?? 'balanced',
      smallBallClutch: params.playoffWarRoom?.smallBallClutch ?? false,
      warRoomOffBonus: params.playoffWarRoom?.warRoomOffBonus ?? 0,
      warRoomDefBonus: params.playoffWarRoom?.warRoomDefBonus ?? 0,
      seriesMomentum: params.playoffWarRoom?.seriesMomentum ?? 0,
      userSeriesFatigue: params.playoffWarRoom?.userSeriesFatigue ?? 0,
      oppSeriesFatigue: params.playoffWarRoom?.oppSeriesFatigue ?? 0,
      briefingNote: params.playoffWarRoom?.briefingNote,
    },
    homePlayers,
    awayPlayers,
    plays: [],
    shots: [],
    winProbTimeline: [],
    possessionStats: {
      homePoss: 0,
      awayPoss: 0,
      homePaintPts: 0,
      awayPaintPts: 0,
      homeThreePts: 0,
      awayThreePts: 0,
      homeTov: 0,
      awayTov: 0,
    },
    lastAction: null,
    altitudeContext: altitudeContext.isHighAltitude ? altitudeContext : undefined,
    halftimeAdjustment: {
      available: false,
      userApplied: false,
      aiApplied: false,
      homeSecondHalfOffBonus: 0,
      homeSecondHalfDefBonus: 0,
      awaySecondHalfOffBonus: 0,
      awaySecondHalfDefBonus: 0,
    },
    garbageTimeActive: false,
    homeCoachRating: params.homeTeam.coach.rating ?? 82,
    awayCoachRating: params.awayTeam.coach.rating ?? 82,
    status: 'playing',
    overtime: false,
    committed: false,
  };

  const initProb = computeWinProbabilityHome(base);
  base.winProbTimeline.push({ step: 0, quarter: 1, clock: '12:00', homePct: initProb });
  base.plays.push({
    id: `pbp-tipoff-${params.gameId}`,
    seq: 1,
    quarter: 1,
    clock: '12:00',
    teamId: params.homeTeam.id,
    text: `🏀 팁오프! ${params.awayTeam.abbr} @ ${params.homeTeam.abbr} ${params.eventLabel ? `[${params.eventLabel}] ` : ''}${altitudeContext.isHighAltitude ? `🏔️ ${altitudeContext.city} 고지대(${altitudeContext.elevationM.toLocaleString()}m) 원정 경기 시작!` : '경기 시작!'}`,
    type: 'quarter',
    homeScore: 0,
    awayScore: 0,
    winProbHome: initProb,
    highlight: true,
  });

  return base;
}

function pickWeighted<T>(items: T[], weights: number[], rand: () => number): T {
  const total = weights.reduce((a, b) => a + Math.max(0.001, b), 0);
  let r = rand() * total;
  for (let i = 0; i < items.length; i++) {
    r -= Math.max(0.001, weights[i]);
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

function addScore(state: LiveMatchState, teamId: string, pts: number) {
  if (pts <= 0) return;
  const qIdx = state.quarter - 1;
  if (teamId === state.homeTeamId) {
    state.homeScore += pts;
    while (state.homeQuarters.length <= qIdx) state.homeQuarters.push(0);
    state.homeQuarters[qIdx] += pts;
    for (const p of state.homePlayers) if (p.onCourt) p.plusMinus = (p.plusMinus ?? 0) + pts;
    for (const p of state.awayPlayers) if (p.onCourt) p.plusMinus = (p.plusMinus ?? 0) - pts;
  } else {
    state.awayScore += pts;
    while (state.awayQuarters.length <= qIdx) state.awayQuarters.push(0);
    state.awayQuarters[qIdx] += pts;
    for (const p of state.awayPlayers) if (p.onCourt) p.plusMinus = (p.plusMinus ?? 0) + pts;
    for (const p of state.homePlayers) if (p.onCourt) p.plusMinus = (p.plusMinus ?? 0) - pts;
  }
}

function pushEvent(
  state: LiveMatchState,
  payload: Omit<LivePlayEvent, 'id' | 'seq' | 'homeScore' | 'awayScore' | 'winProbHome'>
) {
  const seq = state.plays.length + 1;
  const winProbHome = computeWinProbabilityHome(state);
  const evt: LivePlayEvent = {
    ...payload,
    id: `pbp-${state.gameId}-${seq}`,
    seq,
    homeScore: state.homeScore,
    awayScore: state.awayScore,
    winProbHome,
  };
  state.plays.unshift(evt);
  state.winProbTimeline.push({
    step: state.winProbTimeline.length,
    quarter: state.quarter,
    clock: payload.clock,
    homePct: winProbHome,
  });
}

function autoManageAiLineup(
  players: LivePlayerState[],
  quarter: number,
  clockSec: number,
  garbageTimeActive = false
) {
  // Phase 31: 20점차 이상 가비지타임 → 주전 조기 휴식 & 벤치 6~11번 투입
  if (garbageTimeActive) {
    const eligible = players.filter((p) => p.fouls < 6);
    if (eligible.length >= 5) {
      const benchFirst = [...eligible].sort((a, b) => {
        const aStart = a.isStarter ? 1 : 0;
        const bStart = b.isStarter ? 1 : 0;
        if (aStart !== bStart) return aStart - bStart;
        return a.ovr - b.ovr;
      });
      const chosenIds = new Set(benchFirst.slice(0, 5).map((p) => p.playerId));
      for (const p of players) {
        p.onCourt = chosenIds.has(p.playerId);
      }
    }
    return;
  }

  const isClutch = quarter >= 4 && clockSec <= 330;
  const foulLimit = quarter === 1 ? 2 : quarter === 2 ? 3 : quarter === 3 ? 4 : 5;
  const onCourt = players.filter((p) => p.onCourt);
  const bench = players.filter((p) => !p.onCourt && p.fouls < 6);

  // 1. Rest tired or foul-trouble on-court players
  for (const p of onCourt) {
    const needsSub =
      p.fouls >= 6 ||
      (!isClutch && p.fouls >= foulLimit) ||
      (!isClutch && p.stamina < 62) ||
      (isClutch && p.stamina < 28);
    if (!needsSub) continue;

    const replacement = [...bench]
      .filter((b) => b.fouls < 6 && b.fouls < foulLimit && b.stamina >= (isClutch ? 42 : 70))
      .sort((a, b) =>
        isClutch
          ? b.ovr - a.ovr
          : b.stamina * 0.55 + b.ovr * 0.45 - (a.stamina * 0.55 + a.ovr * 0.45)
      )[0];
    if (replacement) {
      p.onCourt = false;
      replacement.onCourt = true;
      const idx = bench.indexOf(replacement);
      if (idx >= 0) bench.splice(idx, 1);
    }
  }

  // 2. Bring fully rested stars back onto the floor during Q2-Q4 or clutch time
  const minRestStamina = isClutch ? 45 : 86;
  const restingStars = players
    .filter((p) => !p.onCourt && p.fouls < 6 && (isClutch || p.fouls < foulLimit) && p.stamina >= minRestStamina)
    .sort((a, b) => b.ovr - a.ovr);
  const activeLowest = players
    .filter((p) => p.onCourt)
    .sort((a, b) => a.ovr - b.ovr || a.stamina - b.stamina);
  for (const star of restingStars) {
    const target = activeLowest.shift();
    if (target && star.ovr >= target.ovr + (isClutch ? 3 : 5)) {
      target.onCourt = false;
      star.onCourt = true;
    }
  }
}

function replaceFouledOutPlayer(state: LiveMatchState, teamId: string, fouledOut: LivePlayerState, clock: string) {
  const roster = teamId === state.homeTeamId ? state.homePlayers : state.awayPlayers;
  fouledOut.onCourt = false;
  const sub = [...roster]
    .filter((p) => !p.onCourt && p.fouls < 6)
    .sort((a, b) => b.stamina * 0.35 + b.ovr * 0.65 - (a.stamina * 0.35 + a.ovr * 0.65))[0];
  if (sub) {
    sub.onCourt = true;
    pushEvent(state, {
      quarter: state.quarter,
      clock,
      teamId,
      type: 'sub',
      text: `🚨 [6반칙 퇴장] ${fouledOut.name} 파울 아웃! → ${sub.name} 긴급 투입`,
      highlight: true,
    });
  }
}

function generateShotCoords(
  zone: 'rim' | 'mid' | 'corner3' | 'wing3',
  rand: () => number
): { x: number; y: number; shotType: string } {
  if (zone === 'rim') {
    const isDunk = rand() < 0.28;
    return {
      x: Number((42 + rand() * 16).toFixed(1)),
      y: Number((7 + rand() * 12).toFixed(1)),
      shotType: isDunk ? '호쾌한 덩크' : '골밑 레이업',
    };
  }
  if (zone === 'mid') {
    const angle = (0.18 + rand() * 0.64) * Math.PI;
    const radius = 21 + rand() * 14;
    return {
      x: Number(Math.max(16, Math.min(84, 50 + Math.cos(angle) * radius)).toFixed(1)),
      y: Number(Math.max(14, Math.min(44, 11 + Math.sin(angle) * radius)).toFixed(1)),
      shotType: rand() < 0.5 ? '미드레인지 풀업 점퍼' : '페이드어웨이 점퍼',
    };
  }
  if (zone === 'corner3') {
    const left = rand() < 0.5;
    return {
      x: Number((left ? 5.5 + rand() * 4.5 : 90 + rand() * 4.5).toFixed(1)),
      y: Number((8 + rand() * 16).toFixed(1)),
      shotType: '코너 3점슛',
    };
  }
  const angle = (0.16 + rand() * 0.68) * Math.PI;
  const radius = 41 + rand() * 6;
  return {
    x: Number(Math.max(10, Math.min(90, 50 + Math.cos(angle) * radius)).toFixed(1)),
    y: Number(Math.max(24, Math.min(62, 11 + Math.sin(angle) * radius)).toFixed(1)),
    shotType: radius > 45 ? '딥쓰리 (Deep 3)' : '윙/탑 3점슛',
  };
}

/**
 * Simulates exactly 1 live NBA possession (10~23 seconds), updating play-by-play,
 * shot chart coordinates, stamina, fouls, win probability, and quarter/OT transitions.
 */
function stepLivePossessionInPlace(state: LiveMatchState, rand: () => number): void {
  if (state.status === 'finished') return;

  // Resume automatically from quarter_break, pregame, or timeout when stepping
  if (state.status === 'quarter_break' || state.status === 'pregame' || state.status === 'timeout') {
    state.status = 'playing';
  }

  const offTeamId = state.possessionTeamId;
  const defTeamId = offTeamId === state.homeTeamId ? state.awayTeamId : state.homeTeamId;
  const offRoster = offTeamId === state.homeTeamId ? state.homePlayers : state.awayPlayers;
  const defRoster = defTeamId === state.homeTeamId ? state.homePlayers : state.awayPlayers;
  const offTactics = offTeamId === state.homeTeamId ? state.homeTactics : state.awayTactics;
  const defTactics = defTeamId === state.homeTeamId ? state.homeTactics : state.awayTactics;
  const userOnOffense = offTeamId === state.userTeamId;
  const userOnDefense = defTeamId === state.userTeamId;

  // Ensure exactly 5 on court for both teams
  const offCourt = offRoster.filter((p) => p.onCourt);
  const defCourt = defRoster.filter((p) => p.onCourt);
  if (offCourt.length < 5) {
    offRoster.filter((p) => !p.onCourt && p.fouls < 6).slice(0, 5 - offCourt.length).forEach((p) => {
      p.onCourt = true;
    });
  }
  if (defCourt.length < 5) {
    defRoster.filter((p) => !p.onCourt && p.fouls < 6).slice(0, 5 - defCourt.length).forEach((p) => {
      p.onCourt = true;
    });
  }

  const activeOff = offRoster.filter((p) => p.onCourt);
  const activeDef = defRoster.filter((p) => p.onCourt);

  // Ensure possessionStats exists (backwards compatible)
  if (!state.possessionStats) {
    state.possessionStats = {
      homePoss: 0,
      awayPoss: 0,
      homePaintPts: 0,
      awayPaintPts: 0,
      homeThreePts: 0,
      awayThreePts: 0,
      homeTov: 0,
      awayTov: 0,
    };
  }
  const offIsHome = offTeamId === state.homeTeamId;
  if (offIsHome) state.possessionStats.homePoss += 1;
  else state.possessionStats.awayPoss += 1;

  const offAdj: PlayoffAdjustmentId = userOnOffense
    ? (state.userCoaching.liveAdjustment ?? 'balanced_default')
    : (state.userCoaching.aiAdjustment ?? 'balanced_default');
  const defAdj: PlayoffAdjustmentId = userOnDefense
    ? (state.userCoaching.liveAdjustment ?? 'balanced_default')
    : (state.userCoaching.aiAdjustment ?? 'balanced_default');

  const doubleTargetId = userOnDefense ? (state.userCoaching.doubleTeamTargetId ?? null) : null;
  const doubleTargetOnCourt = Boolean(doubleTargetId && activeOff.some((p) => p.playerId === doubleTargetId));
  const matchupDefId = userOnDefense ? (state.userCoaching.matchupDefenderId ?? null) : null;
  const offTopOvrPlayer = [...activeOff].sort((a, b) => b.ovr - a.ovr)[0];

  // 1. Possession duration based on pace, coaching directives, and live tactical adjustment
  let minSec = 11;
  let maxSec = 19;
  if (offTactics.pace === 'fast' || offTactics.offense === 'pace_space') {
    minSec = 9;
    maxSec = 15;
  } else if (offTactics.pace === 'slow' || offTactics.offense === 'paint_attack') {
    minSec = 14;
    maxSec = 22;
  }
  if (offAdj === 'small_ball_switch') {
    minSec = Math.max(7, minSec - 2);
    maxSec = Math.max(12, maxSec - 2);
  } else if (offAdj === 'attack_paint') {
    minSec = Math.min(18, minSec + 2);
    maxSec = Math.min(23, maxSec + 2);
  }
  if (userOnOffense && state.userCoaching.smallBallClutch) {
    minSec = Math.max(7, minSec - 1);
    maxSec = Math.max(12, maxSec - 2);
  }
  if (userOnOffense && state.userCoaching.foulStrategy === 'protect_lead') {
    minSec = 18;
    maxSec = 24;
  }
  const intentionalFoulActive =
    userOnDefense && state.userCoaching.foulStrategy === 'intentional_foul';
  if (intentionalFoulActive) {
    minSec = 3;
    maxSec = 6;
  }

  const elapsed = Math.min(state.clockSec, Math.max(2, Math.round(minSec + rand() * (maxSec - minSec))));
  state.clockSec = Math.max(0, state.clockSec - elapsed);
  const clockStr = formatGameClock(state.clockSec);

  // Update seconds played & stamina drain/recovery (Phase 31: DEN/UTA 고지대 원정 체력 소모 가중)
  const altAwayMult = state.altitudeContext?.isHighAltitude ? state.altitudeContext.awayStaminaMult : 1.0;
  const drainMultOff =
    (offTactics.pace === 'fast' ? 1.18 : offTactics.pace === 'slow' ? 0.85 : 1.0) *
    (!offIsHome ? altAwayMult : 1.0);
  const drainMultDef =
    (defTactics.defense === 'press' ? 1.32 : defTactics.defense === 'blitz_pnr' ? 1.12 : 1.0) *
    (doubleTargetOnCourt ? 1.08 : 1.0) *
    (offIsHome ? altAwayMult : 1.0);
  for (const p of offRoster) {
    if (p.onCourt) {
      p.secondsPlayed += elapsed;
      p.stamina = Math.max(8, Number((p.stamina - (elapsed / 26) * drainMultOff).toFixed(1)));
    } else {
      p.stamina = Math.min(100, Number((p.stamina + elapsed / 13).toFixed(1)));
    }
  }
  for (const p of defRoster) {
    if (p.onCourt) {
      p.secondsPlayed += elapsed;
      p.stamina = Math.max(8, Number((p.stamina - (elapsed / 26) * drainMultDef).toFixed(1)));
    } else {
      p.stamina = Math.min(100, Number((p.stamina + elapsed / 13).toFixed(1)));
    }
  }

  // Phase 31: 7×6 공격 vs 수비 전술 스킴 상성 계산
  const schemeMatchup = evaluateSchemeMatchup(offTactics.offense, defTactics.defense);

  const isClutch = state.quarter >= 4 && state.clockSec <= 150 && Math.abs(state.homeScore - state.awayScore) <= 6;
  const userBoost = state.userCoaching.momentumBoost > 0 ? 0.032 : 0;

  // 2. Pick primary shooter/ball-handler (double-team forces kick-outs to teammates)
  const shooterWeights = activeOff.map((p) => {
    let w = Math.pow(Math.max(55, p.ratings.off) / 68, 2.7) * (0.7 + (p.stamina / 100) * 0.45);
    // Phase 22: 아키타입 슛 점유(usage) — 볼호그는 슛을 독점, 롤플레이어는 양보
    w *= Math.max(0.6, 1 + (p.live2k?.archUsage ?? 0));
    if (offTactics.offense === 'iso_ball' && offTopOvrPlayer?.playerId === p.playerId) {
      w *= 1.38;
    }
    if (userOnOffense && state.userCoaching.focusPlayerId === p.playerId) {
      w *= state.userCoaching.foulStrategy === 'clutch_hero' ? 2.4 : 1.45;
    }
    if (doubleTargetOnCourt) {
      if (p.playerId === doubleTargetId) w *= 0.68;
      else w *= 1.15;
    }
    return w;
  });
  const shooter = pickWeighted(activeOff, shooterWeights, rand);
  const isDoubleTeamed =
    (doubleTargetOnCourt && shooter.playerId === doubleTargetId) ||
    (defAdj === 'double_star' && offTopOvrPlayer?.playerId === shooter.playerId);
  const isOpenKickoutFromDouble =
    (doubleTargetOnCourt && shooter.playerId !== doubleTargetId) ||
    (defAdj === 'double_star' && offTopOvrPlayer?.playerId !== shooter.playerId);

  const primaryDef = pickWeighted(
    activeDef,
    activeDef.map((d) => {
      let w = d.ratings.def * (d.pos === shooter.pos ? 1.5 : 1.0);
      if (
        matchupDefId &&
        d.playerId === matchupDefId &&
        (shooter.playerId === doubleTargetId || shooter.playerId === offTopOvrPlayer?.playerId)
      ) {
        w *= 4.2; // Dedicated primary defender sticks to the opponent star (~75%+ assignment)
      }
      return w;
    }),
    rand
  );

  // 3. Check Intentional Foul first
  if (intentionalFoulActive) {
    primaryDef.fouls += 1;
    if (defTeamId === state.homeTeamId) state.homeTeamFouls += 1;
    else state.awayTeamFouls += 1;

    const ftPct = Math.min(0.94, Math.max(0.62, 0.71 + (shooter.ratings.sht - 72) * 0.006));
    let made = 0;
    for (let i = 0; i < 2; i++) {
      shooter.fta += 1;
      if (rand() < ftPct) {
        shooter.ftm += 1;
        shooter.pts += 1;
        made += 1;
      }
    }
    addScore(state, offTeamId, made);
    state.lastAction = {
      offTeamId,
      shooterId: shooter.playerId,
      shooterName: shooter.name,
      defenderId: primaryDef.playerId,
      defenderName: primaryDef.name,
      doubleTeamed: false,
      x: 50,
      y: 44,
      made: made > 0,
      points: made as 0 | 1 | 2,
      kind: 'ft',
      label: `${shooter.name} 자유투 ${made}/2`,
    };
    pushEvent(state, {
      quarter: state.quarter,
      clock: clockStr,
      teamId: offTeamId,
      type: 'ft',
      text: `⏱️ [고의 파울 작전] ${primaryDef.name} 반칙 → ${shooter.name} 자유투 2구 중 ${made}구 성공`,
      highlight: isClutch,
    });
    if (primaryDef.fouls >= 6) {
      replaceFouledOutPlayer(state, defTeamId, primaryDef, clockStr);
    }
  } else {
    // 4. Turnover / Steal check
    let tovProb = 0.122 - (shooter.ratings.ply - 75) * 0.0012 + schemeMatchup.liveTovDelta;
    if (offTactics.offense === 'motion' || offTactics.offense === 'triangle') tovProb -= 0.014;
    if (defTactics.defense === 'press') tovProb += 0.032;
    if (defTactics.defense === 'blitz_pnr') tovProb += 0.02;
    if (userOnOffense && state.userCoaching.foulStrategy === 'protect_lead') tovProb -= 0.02;
    if (shooter.stamina < 40) tovProb += 0.025;
    if (isDoubleTeamed) tovProb += 0.045;
    tovProb = Math.max(0.06, Math.min(0.26, tovProb));

    if (rand() < tovProb) {
      shooter.tov += 1;
      if (offIsHome) state.possessionStats.homeTov += 1;
      else state.possessionStats.awayTov += 1;

      const isSteal = rand() < (isDoubleTeamed ? 0.72 : 0.6);
      state.lastAction = {
        offTeamId,
        shooterId: shooter.playerId,
        shooterName: shooter.name,
        defenderId: primaryDef.playerId,
        defenderName: primaryDef.name,
        doubleTeamed: isDoubleTeamed,
        x: 34 + ((state.plays.length * 13) % 33),
        y: 44 + ((state.plays.length * 7) % 19),
        made: false,
        points: 0,
        kind: isSteal ? 'steal' : 'turnover',
        label: isSteal ? `${primaryDef.name} 스틸!` : `${shooter.name} 턴오버`,
      };
      if (isSteal) {
        primaryDef.stl += 1;
        pushEvent(state, {
          quarter: state.quarter,
          clock: clockStr,
          teamId: defTeamId,
          type: 'steal',
          text: isDoubleTeamed
            ? `🔒 [더블팀 블리츠] ${primaryDef.name}의 압박 스틸! (${shooter.name} 턴오버 유도)`
            : `⚡ ${primaryDef.name}의 날카로운 스틸! (${shooter.name} 턴오버)`,
          highlight: isClutch || isDoubleTeamed,
        });
      } else {
        pushEvent(state, {
          quarter: state.quarter,
          clock: clockStr,
          teamId: offTeamId,
          type: 'turnover',
          text: isDoubleTeamed
            ? `🔒 [더블팀 압박] ${shooter.name} 트랩에 갇혀 패스 미스 턴오버!`
            : `❌ ${shooter.name} 패스 미스 턴오버 — 공격권 전환`,
        });
      }
    } else {
      // 5. Shooting / Bonus Foul check
      const defTeamFouls = defTeamId === state.homeTeamId ? state.homeTeamFouls : state.awayTeamFouls;
      let foulProb = 0.098 + (shooter.ratings.ath - 75) * 0.0012;
      if (offTactics.offense === 'paint_attack') foulProb += 0.032;
      if (offAdj === 'attack_paint') foulProb += 0.028;
      if (defTeamFouls >= 5) foulProb += 0.025;

      if (rand() < foulProb) {
        primaryDef.fouls += 1;
        if (defTeamId === state.homeTeamId) state.homeTeamFouls += 1;
        else state.awayTeamFouls += 1;

        const ftPct = Math.min(0.94, Math.max(0.62, 0.72 + (shooter.ratings.sht - 72) * 0.006));
        let made = 0;
        for (let i = 0; i < 2; i++) {
          shooter.fta += 1;
          if (rand() < ftPct) {
            shooter.ftm += 1;
            shooter.pts += 1;
            made += 1;
          }
        }
        addScore(state, offTeamId, made);
        state.lastAction = {
          offTeamId,
          shooterId: shooter.playerId,
          shooterName: shooter.name,
          defenderId: primaryDef.playerId,
          defenderName: primaryDef.name,
          doubleTeamed: isDoubleTeamed,
          x: 50,
          y: 44,
          made: made > 0,
          points: made as 0 | 1 | 2,
          kind: 'ft',
          label: `${shooter.name} 자유투 ${made}/2`,
        };
        pushEvent(state, {
          quarter: state.quarter,
          clock: clockStr,
          teamId: offTeamId,
          type: 'ft',
          text: `🎯 ${primaryDef.name} 슈팅 파울(${primaryDef.fouls}F) → ${shooter.name} 자유투 ${made}/2 성공`,
          highlight: isClutch && made > 0,
        });
        if (primaryDef.fouls >= 6) {
          replaceFouledOutPlayer(state, defTeamId, primaryDef, clockStr);
        }
      } else {
        // 6. Field Goal Attempt (Rim / Midrange / Corner 3 / Wing 3) — driven by hidden 2K shot tendencies & badges
        const pos = shooter.pos.toUpperCase();
        const isBig = pos.includes('C') || pos.includes('PF');
        const l2k = shooter.live2k;
        let threeShare = l2k
          ? l2k.shotThree <= 8
            ? 0.01
            : Math.min(0.66, Math.max(0.05, (l2k.shotThree / 100) * 0.64))
          : isBig
            ? 0.22
            : 0.43;
        let rimShare = l2k
          ? Math.min(0.76, Math.max(0.14, (l2k.shotRim / 100) * 0.72))
          : isBig
            ? 0.56
            : 0.34;
        if (offTactics.offense === 'pace_space' || offAdj === 'small_ball_switch') {
          threeShare += 0.09;
          rimShare -= 0.03;
        } else if (offTactics.offense === 'paint_attack' || offAdj === 'attack_paint') {
          rimShare += 0.12;
          threeShare -= 0.07;
        } else if (offTactics.offense === 'pick_and_roll') {
          rimShare += 0.05;
        } else if (offTactics.offense === 'triangle') {
          threeShare -= 0.04;
        }
        if (defTactics.defense === 'zone_23') {
          threeShare += 0.08;
          rimShare -= 0.07;
        }
        if (defAdj === 'run_off_3pt') {
          threeShare = Math.max(0.12, threeShare - 0.11);
          rimShare += 0.06;
        }
        if (isOpenKickoutFromDouble) {
          threeShare += 0.06;
        }
        // Phase 22: 아키타입 슛 선택 (3점 비중 / 림 어택 비중)
        if (l2k && threeShare > 0.02) {
          threeShare = Math.min(0.72, Math.max(0.02, threeShare + (l2k.archThree ?? 0)));
        }
        if (l2k) rimShare = Math.min(0.8, Math.max(0.1, rimShare + (l2k.archRim ?? 0)));
        const rZone = rand();
        const zone: LiveShotZone =
          rZone < threeShare
            ? rand() < 0.28
              ? 'corner3'
              : 'wing3'
            : rZone < threeShare + rimShare
              ? 'rim'
              : 'mid';
        const isThree = zone === 'corner3' || zone === 'wing3';
        const coords = generateShotCoords(zone, rand);

        // Compute realistic make probability
        const avgDef = activeDef.reduce((s, d) => s + d.ratings.def, 0) / Math.max(1, activeDef.length);
        const staminaEff = shooter.stamina < 38 ? -0.055 : shooter.stamina < 58 ? -0.02 : 0;
        const offDefDelta = ((shooter.ratings.off * 0.55 + shooter.ratings.sht * 0.45) - avgDef) * 0.0038;
        const matchupDelta =
          matchupDefId && primaryDef.playerId === matchupDefId
            ? (78 - primaryDef.ratings.def) * 0.0022
            : 0;
        let makeProb =
          zone === 'rim'
            ? 0.605
            : zone === 'mid'
              ? 0.445
              : zone === 'corner3'
                ? 0.39
                : 0.355;
        makeProb += offDefDelta + staminaEff + matchupDelta + schemeMatchup.liveMakeDelta;
        if (state.altitudeContext?.isHighAltitude && !offIsHome && state.quarter >= 4) {
          makeProb -= (state.altitudeContext.awayQ4PenaltyPct / 100) * 0.26;
        }
        if (state.quarter >= 3 && state.halftimeAdjustment) {
          const offHalfBonus = offIsHome
            ? state.halftimeAdjustment.homeSecondHalfOffBonus
            : state.halftimeAdjustment.awaySecondHalfOffBonus;
          const defHalfBonus = offIsHome
            ? state.halftimeAdjustment.awaySecondHalfDefBonus
            : state.halftimeAdjustment.homeSecondHalfDefBonus;
          makeProb += offHalfBonus - defHalfBonus;
        }
        if (l2k) {
          if (isThree) makeProb += l2k.threeBonus * 0.65;
          else if (zone === 'rim') makeProb += l2k.rimBonus * 0.55;
          else makeProb += l2k.midBonus * 0.6;
          if (isClutch) makeProb += l2k.clutchBonus * 0.65;
          // Phase 22: 아키타입 성공률 + 클러치 + HD 컨텍스트
          makeProb += isThree ? (l2k.archThreePct ?? 0) : (l2k.archFgPct ?? 0);
          makeProb += l2k.hdMake ?? 0;
          if (isClutch) makeProb += l2k.archClutch ?? 0;
        }
        if (primaryDef.live2k) {
          makeProb -= primaryDef.live2k.defBonus * 0.55;
        }
        if (offTeamId === state.homeTeamId) makeProb += 0.012;
        // Phase 25: 라이브 온코트 5인 구조 & 전술 적합도 반영
        const onCourtShooters = activeOff.filter((p) => p.ratings.sht >= 76 && (p.live2k?.shotThree ?? 40) >= 24).length;
        const onCourtNonShooters = activeOff.filter((p) => p.ratings.sht < 68 || (p.live2k?.shotThree ?? 40) < 16).length;
        const defHasRimAnchor = activeDef.some((d) => (d.pos.includes('C') || d.pos.includes('PF')) && d.ratings.def >= 76);
        const defPureBigs = activeDef.filter((d) => d.pos === 'C').length;
        if (onCourtNonShooters >= 3 && zone === 'rim') makeProb -= 0.036; // 논슈터 3인+ 페인트 과밀
        if (!defHasRimAnchor && zone === 'rim') makeProb += 0.034; // 림 프로텍터 부재
        if (offTactics.offense === 'pace_space') {
          if (isThree) makeProb += onCourtShooters >= 3 ? 0.024 : -0.018;
        }
        if (offTactics.offense === 'motion') {
          const avgPly = activeOff.reduce((s, p) => s + p.ratings.ply, 0) / Math.max(1, activeOff.length);
          makeProb += avgPly >= 74 ? 0.018 : -0.01;
        }
        if (defTactics.defense === 'switch_all' && isThree) {
          makeProb -= defPureBigs >= 2 ? -0.016 : 0.026;
        }
        if (defTactics.defense === 'drop' && zone === 'rim') {
          makeProb -= defHasRimAnchor ? 0.04 : -0.02;
        }

        // Live Playoff Tactical Adjustments & Double-Team Tradeoffs
        if (offAdj === 'small_ball_switch' && isThree) makeProb += 0.024;
        if (offAdj === 'attack_paint' && zone === 'rim') makeProb += 0.024;
        if (defAdj === 'small_ball_switch') {
          if (isThree) makeProb -= 0.02;
          if (zone === 'rim') makeProb += 0.024;
        }
        if (defAdj === 'run_off_3pt') {
          if (isThree) makeProb -= 0.036;
          if (zone === 'rim') makeProb += 0.018;
        }
        if (isDoubleTeamed) {
          makeProb -= 0.065;
        } else if (isOpenKickoutFromDouble && isThree) {
          makeProb += 0.036;
        }

        // Phase 36-C: Playoff War Room bidirectional sync (adaptation/briefing + live starCoverage + smallBallClutch)
        const userStarCov = state.userCoaching.starCoverage ?? 'balanced';
        const userSmallBall = Boolean(state.userCoaching.smallBallClutch);
        if (userOnOffense) {
          makeProb += (state.userCoaching.warRoomOffBonus ?? 0) * 0.0055;
          if (userSmallBall && isThree) makeProb += 0.022;
        }
        if (userOnDefense) {
          makeProb -= (state.userCoaching.warRoomDefBonus ?? 0) * 0.0055;
          const isOppTopStar = offTopOvrPlayer?.playerId === shooter.playerId;
          if (userStarCov === 'blitz_double') {
            if (isOppTopStar) makeProb -= 0.048;
            else if (isThree) makeProb += 0.022;
          } else if (userStarCov === 'face_guard') {
            if (isOppTopStar) makeProb -= 0.036;
          } else if (userStarCov === 'drop_coverage') {
            if (zone === 'rim') makeProb -= 0.032;
            else if (zone === 'mid') makeProb += 0.014;
          }
          if (userSmallBall && zone === 'rim') makeProb += 0.018;
        }

        if (userOnOffense) makeProb += userBoost;
        if (userOnDefense) makeProb -= userBoost;
        if (userOnOffense && state.userCoaching.foulStrategy === 'clutch_hero' && isClutch) {
          makeProb += 0.028;
        }
        makeProb = Math.max(0.16, Math.min(0.76, makeProb));

        // Block check on rim/mid attempts
        const blocker = pickWeighted(
          activeDef,
          activeDef.map((d) => (d.pos.includes('C') || d.pos.includes('PF') ? d.ratings.def * 2.2 : d.ratings.def * 0.6)),
          rand
        );
        const blockProb = zone === 'rim' ? 0.062 : zone === 'mid' ? 0.02 : 0.005;
        const blocked = rand() < blockProb;
        const made = !blocked && rand() < makeProb;

        shooter.fga += 1;
        if (isThree) shooter.tpa += 1;

        let passer: LivePlayerState | null = null;
        if (made) {
          const teammates = activeOff.filter((p) => p.playerId !== shooter.playerId);
          const astProb =
            (isThree ? 0.78 : zone === 'rim' ? 0.56 : 0.42) +
            (offTactics.offense === 'motion' ? 0.1 : 0) +
            (isOpenKickoutFromDouble ? 0.12 : 0);
          if (teammates.length > 0 && rand() < astProb) {
            passer = pickWeighted(
              teammates,
              teammates.map((t) => Math.pow(Math.max(50, t.ratings.ply) / 60, 2.2)),
              rand
            );
            passer.ast += 1;
          }
        }

        state.shots.push({
          id: `shot-${state.gameId}-${state.shots.length + 1}`,
          quarter: state.quarter,
          clock: clockStr,
          teamId: offTeamId,
          playerId: shooter.playerId,
          playerName: shooter.name,
          x: coords.x,
          y: coords.y,
          made,
          points: isThree ? 3 : 2,
          shotType: coords.shotType,
          zone,
          assistedById: passer?.playerId,
          assistedByName: passer?.name,
          doubleTeamed: isDoubleTeamed,
        });

        state.lastAction = {
          offTeamId,
          shooterId: shooter.playerId,
          shooterName: shooter.name,
          passerId: passer?.playerId ?? null,
          passerName: passer?.name ?? null,
          defenderId: blocked ? blocker.playerId : primaryDef.playerId,
          defenderName: blocked ? blocker.name : primaryDef.name,
          doubleTeamed: isDoubleTeamed,
          x: coords.x,
          y: coords.y,
          made,
          points: made ? (isThree ? 3 : 2) : 0,
          kind: blocked ? 'block' : 'shot',
          zone,
          label: blocked
            ? `${blocker.name} 블록샷!`
            : made
              ? `${shooter.name} ${coords.shotType} (+${isThree ? 3 : 2})`
              : `${shooter.name} ${coords.shotType} 실패`,
        };

        if (made) {
          const pts = isThree ? 3 : 2;
          shooter.fgm += 1;
          if (isThree) shooter.tpm += 1;
          shooter.pts += pts;
          addScore(state, offTeamId, pts);
          if (zone === 'rim') {
            if (offIsHome) state.possessionStats.homePaintPts += 2;
            else state.possessionStats.awayPaintPts += 2;
          } else if (isThree) {
            if (offIsHome) state.possessionStats.homeThreePts += 3;
            else state.possessionStats.awayThreePts += 3;
          }

          const astText = passer ? ` (어시스트: ${passer.name})` : '';
          const clutchPrefix = isClutch ? '🔥 [클러치] ' : '';
          const tacticTag =
            isOpenKickoutFromDouble && isThree
              ? '⚠️ [더블팀 공백 오픈 3점] '
              : isDoubleTeamed
                ? '💪 [더블팀 돌파] '
                : '';
          pushEvent(state, {
            quarter: state.quarter,
            clock: clockStr,
            teamId: offTeamId,
            type: isClutch ? 'clutch' : isThree ? 'score_3' : 'score_2',
            text: `${clutchPrefix}${tacticTag}${isThree ? '🎯 ' : '🏀 '}${shooter.name}, ${coords.shotType} 성공! (+${pts})${astText}`,
            highlight: isClutch || isThree,
          });
        } else if (blocked) {
          blocker.blk += 1;
          const rebPlayer = pickWeighted(
            activeDef,
            activeDef.map((d) => (d.pos.includes('C') || d.pos.includes('PF') ? 2.4 : 1.0)),
            rand
          );
          rebPlayer.reb += 1;
          pushEvent(state, {
            quarter: state.quarter,
            clock: clockStr,
            teamId: defTeamId,
            type: 'block',
            text: `🖐️ ${blocker.name}의 괴물 블록샷! ${shooter.name}의 ${coords.shotType} 완벽 저지 (${rebPlayer.name} 리바운드)`,
            highlight: true,
          });
        } else {
          // Missed shot -> Offensive vs Defensive Rebound
          const isOffReb = rand() < (defAdj === 'small_ball_switch' ? 0.27 : 0.23);
          const rebPool = isOffReb ? activeOff : activeDef;
          const rebounder = pickWeighted(
            rebPool,
            rebPool.map((p) => (p.pos.includes('C') ? 3.2 : p.pos.includes('PF') ? 2.3 : p.pos.includes('SF') ? 1.4 : 0.9)),
            rand
          );
          rebounder.reb += 1;

          if (isOffReb && rand() < 0.44) {
            // Immediate putback 2pt score
            rebounder.fga += 1;
            rebounder.fgm += 1;
            rebounder.pts += 2;
            addScore(state, offTeamId, 2);
            if (offIsHome) state.possessionStats.homePaintPts += 2;
            else state.possessionStats.awayPaintPts += 2;

            state.shots.push({
              id: `shot-${state.gameId}-${state.shots.length + 1}`,
              quarter: state.quarter,
              clock: clockStr,
              teamId: offTeamId,
              playerId: rebounder.playerId,
              playerName: rebounder.name,
              x: 50,
              y: 10,
              made: true,
              points: 2,
              shotType: '공격 리바운드 풋백',
              zone: 'rim',
            });
            state.lastAction = {
              offTeamId,
              shooterId: rebounder.playerId,
              shooterName: rebounder.name,
              defenderId: primaryDef.playerId,
              defenderName: primaryDef.name,
              doubleTeamed: false,
              x: 50,
              y: 10,
              made: true,
              points: 2,
              kind: 'shot',
              zone: 'rim',
              label: `${rebounder.name} 풋백 득점 (+2)`,
            };
            pushEvent(state, {
              quarter: state.quarter,
              clock: clockStr,
              teamId: offTeamId,
              type: 'score_2',
              text: `💪 ${rebounder.name}, 공격 리바운드 후 세컨드 찬스 풋백 득점! (+2)`,
              highlight: isClutch,
            });
          } else {
            pushEvent(state, {
              quarter: state.quarter,
              clock: clockStr,
              teamId: offTeamId,
              type: 'miss',
              text: isDoubleTeamed
                ? `🔒 [더블팀 수비 성공] ${shooter.name} ${coords.shotType} 난사 림 외면 · ${rebounder.name} ${isOffReb ? '공격' : '수비'} 리바운드`
                : `${shooter.name} ${coords.shotType} 림 외면 · ${rebounder.name} ${isOffReb ? '공격' : '수비'} 리바운드`,
            });
          }
        }
      }
    }
  }

  // Decay timeout boost
  if (state.userCoaching.momentumBoost > 0) {
    state.userCoaching.momentumBoost = Math.max(0, state.userCoaching.momentumBoost - 1);
  }

  // Flip possession
  state.possessionTeamId = defTeamId;

  // Phase 31: 4Q 5분 이내 20점차 이상 블로우아웃 시 가비지타임 자동 발동
  const scoreMargin = Math.abs(state.homeScore - state.awayScore);
  if (!state.garbageTimeActive && state.quarter === 4 && state.clockSec <= 300 && scoreMargin >= 20) {
    state.garbageTimeActive = true;
    pushEvent(state, {
      quarter: state.quarter,
      clock: clockStr,
      teamId: state.homeScore >= state.awayScore ? state.homeTeamId : state.awayTeamId,
      type: 'sub',
      text: `🧹 [가비지타임 돌입] ${scoreMargin}점차 대승 확정 — 양 팀 주전 조기 휴식 및 벤치 유망주 대거 투입!`,
      highlight: true,
    });
  }

  // Auto lineup management: always for AI, and for user when Coach Auto-Rotation is ON
  if (state.homeTeamId !== state.userTeamId || state.userCoaching.autoRotate) {
    autoManageAiLineup(state.homePlayers, state.quarter, state.clockSec, Boolean(state.garbageTimeActive));
  }
  if (state.awayTeamId !== state.userTeamId || state.userCoaching.autoRotate) {
    autoManageAiLineup(state.awayPlayers, state.quarter, state.clockSec, Boolean(state.garbageTimeActive));
  }

  // 7. End-of-Quarter / Overtime / Game Finished Transitions
  if (state.clockSec <= 0) {
    if (state.quarter < 4) {
      const finishedQ = state.quarter;
      state.quarter += 1;
      state.clockSec = 720;
      state.homeTeamFouls = 0;
      state.awayTeamFouls = 0;
      // Quarter-break stamina recovery for all players
      for (const p of [...state.homePlayers, ...state.awayPlayers]) {
        p.stamina = Math.min(100, Number((p.stamina + (finishedQ === 2 ? 16 : 8)).toFixed(1)));
      }
      state.status = 'quarter_break';

      // Phase 31: Q2 종료(하프타임) 시 유저 하프타임 조정 개방 + AI 감독 자동 하프타임 조정
      if (finishedQ === 2) {
        const userIsHome = state.userTeamId === state.homeTeamId;
        const aiIsHome = !userIsHome;
        const aiDiff = aiIsHome ? state.homeScore - state.awayScore : state.awayScore - state.homeScore;
        const aiChoice = chooseAiHalftimeAdjustment({
          scoreDiff: aiDiff,
          isHighAltitudeAway: !aiIsHome && Boolean(state.altitudeContext?.isHighAltitude),
          oppDefense: aiIsHome ? state.awayTactics.defense : state.homeTactics.defense,
        });
        const aiCoachRating = aiIsHome ? (state.homeCoachRating ?? 82) : (state.awayCoachRating ?? 82);
        const aiEval = evaluateHalftimeAdjustment({
          coachRating: aiCoachRating,
          choiceId: aiChoice,
          roll: rand(),
        });
        if (aiEval.staminaRecoveryBonus > 0) {
          const aiRoster = aiIsHome ? state.homePlayers : state.awayPlayers;
          for (const p of aiRoster) {
            p.stamina = Math.min(100, Number((p.stamina + aiEval.staminaRecoveryBonus).toFixed(1)));
          }
        }
        state.halftimeAdjustment = {
          available: true,
          userApplied: false,
          aiApplied: true,
          aiChoiceId: aiChoice,
          aiNote: aiEval.note,
          homeSecondHalfOffBonus: aiIsHome ? aiEval.liveMakeBonus : 0,
          homeSecondHalfDefBonus: aiIsHome ? aiEval.liveDefBonus : 0,
          awaySecondHalfOffBonus: !aiIsHome ? aiEval.liveMakeBonus : 0,
          awaySecondHalfDefBonus: !aiIsHome ? aiEval.liveDefBonus : 0,
        };
      }

      pushEvent(state, {
        quarter: finishedQ,
        clock: '00:00',
        teamId: state.homeTeamId,
        type: 'quarter',
        text:
          finishedQ === 2
            ? `⏸️ 전반 종료 (하프타임) — ${state.awayTeamId} ${state.awayScore} : ${state.homeScore} ${state.homeTeamId} (체력 회복 +16% · 하프타임 전술 조정 개방!)`
            : `🔔 ${finishedQ}쿼터 종료 — ${state.awayTeamId} ${state.awayScore} : ${state.homeScore} ${state.homeTeamId}`,
        highlight: true,
      });
    } else if (state.homeScore === state.awayScore) {
      // Overtime!
      state.overtime = true;
      state.quarter += 1;
      state.clockSec = 300;
      state.homeTeamFouls = 0;
      state.awayTeamFouls = 0;
      state.homeTimeoutsLeft = Math.min(7, state.homeTimeoutsLeft + 2);
      state.awayTimeoutsLeft = Math.min(7, state.awayTimeoutsLeft + 2);
      state.homeQuarters.push(0);
      state.awayQuarters.push(0);
      for (const p of [...state.homePlayers, ...state.awayPlayers]) {
        p.stamina = Math.min(100, Number((p.stamina + 9).toFixed(1)));
      }
      state.status = 'quarter_break';
      pushEvent(state, {
        quarter: state.quarter,
        clock: '05:00',
        teamId: state.homeTeamId,
        type: 'quarter',
        text: `🔥 동점! 연장전(${formatQuarterLabel(state.quarter)}) 돌입! (${state.awayTeamId} ${state.awayScore} : ${state.homeScore} ${state.homeTeamId})`,
        highlight: true,
      });
    } else {
      state.status = 'finished';
      const winnerId = state.homeScore > state.awayScore ? state.homeTeamId : state.awayTeamId;
      pushEvent(state, {
        quarter: state.quarter,
        clock: '00:00',
        teamId: winnerId,
        type: 'quarter',
        text: `🏁 경기 종료! ${state.awayTeamId} ${state.awayScore} - ${state.homeScore} ${state.homeTeamId}${state.overtime ? ' (연장 승부)' : ''} — ${winnerId} 승리!`,
        highlight: true,
      });
    }
  }
}

/**
 * Simulates exactly 1 live NBA possession (10~23 seconds), updating play-by-play,
 * shot chart coordinates, stamina, fouls, win probability, and quarter/OT transitions.
 */
export function stepLivePossession(
  prevState: LiveMatchState,
  rng?: () => number
): LiveMatchState {
  if (prevState.status === 'finished') return prevState;
  const state = structuredClone(prevState);
  stepLivePossessionInPlace(state, rng ?? Math.random);
  return state;
}

export function callLiveTimeout(prevState: LiveMatchState, teamId: string): { state: LiveMatchState; note: string } {
  if (prevState.status === 'finished') {
    return { state: prevState, note: '이미 종료된 경기입니다.' };
  }
  const isHome = teamId === prevState.homeTeamId;
  const left = isHome ? prevState.homeTimeoutsLeft : prevState.awayTimeoutsLeft;
  if (left <= 0) {
    return { state: prevState, note: '남은 작전타임이 없습니다!' };
  }

  const state = structuredClone(prevState);
  if (isHome) state.homeTimeoutsLeft -= 1;
  else state.awayTimeoutsLeft -= 1;

  // Timeout gives court players stamina recovery & tactical focus momentum
  const roster = isHome ? state.homePlayers : state.awayPlayers;
  for (const p of roster) {
    p.stamina = Math.min(100, Number((p.stamina + 6).toFixed(1)));
  }
  if (teamId === state.userTeamId) {
    state.userCoaching.momentumBoost = 4;
  }
  state.status = 'timeout';

  pushEvent(state, {
    quarter: state.quarter,
    clock: formatGameClock(state.clockSec),
    teamId,
    type: 'timeout',
    text: `⏸️ [${teamId} 작전타임 호출] 상대 흐름 차단 · 코트 선수 체력 +6% · 전술 집중 버프 활성화! (잔여 ${left - 1}회)`,
    highlight: true,
  });

  return { state, note: `${teamId} 작전타임! 전술 변경과 라인업 교체를 진행하세요.` };
}

export function substituteLivePlayer(
  prevState: LiveMatchState,
  teamId: string,
  outPlayerId: string,
  inPlayerId: string
): { state: LiveMatchState; ok: boolean; note: string } {
  const state = structuredClone(prevState);
  const roster = teamId === state.homeTeamId ? state.homePlayers : state.awayPlayers;
  const outP = roster.find((p) => p.playerId === outPlayerId);
  const inP = roster.find((p) => p.playerId === inPlayerId);

  if (!outP || !inP || !outP.onCourt || inP.onCourt) {
    return { state: prevState, ok: false, note: '교체 대상을 올바르게 선택하세요.' };
  }
  if (inP.fouls >= 6) {
    return { state: prevState, ok: false, note: `${inP.name} 선수는 6반칙 퇴장하여 재투입할 수 없습니다.` };
  }

  outP.onCourt = false;
  inP.onCourt = true;
  if (teamId === state.userTeamId) {
    state.userCoaching.autoRotate = false;
  }

  pushEvent(state, {
    quarter: state.quarter,
    clock: formatGameClock(state.clockSec),
    teamId,
    type: 'sub',
    text: `🔄 [${teamId} 교체] OUT ${outP.name} (체력 ${Math.round(outP.stamina)}%) → IN ${inP.name} (체력 ${Math.round(inP.stamina)}%)`,
  });

  return { state, ok: true, note: `${outP.name} ↔ ${inP.name} 선수 교체 완료 (수동 로테이션 전환)` };
}

export function autoSubstituteLineup(
  prevState: LiveMatchState,
  teamId: string,
  mode: 'best' | 'rested'
): LiveMatchState {
  const state = structuredClone(prevState);
  const roster = teamId === state.homeTeamId ? state.homePlayers : state.awayPlayers;
  const eligible = roster.filter((p) => p.fouls < 6);

  const ranked = [...eligible].sort((a, b) =>
    mode === 'best'
      ? b.ovr * 0.8 + b.stamina * 0.2 - (a.ovr * 0.8 + a.stamina * 0.2)
      : b.stamina * 0.72 + b.ovr * 0.28 - (a.stamina * 0.72 + a.ovr * 0.28)
  );
  const selectedIds = new Set(ranked.slice(0, 5).map((p) => p.playerId));
  for (const p of roster) {
    p.onCourt = selectedIds.has(p.playerId);
  }

  pushEvent(state, {
    quarter: state.quarter,
    clock: formatGameClock(state.clockSec),
    teamId,
    type: 'sub',
    text:
      mode === 'best'
        ? `🔄 [${teamId} 일괄 교체] 베스트 5 클러치 라인업 투입!`
        : `🔄 [${teamId} 일괄 교체] 체력 우선 세컨드 유닛/로테이션 투입!`,
  });
  return state;
}

export function updateLiveUserCoaching(
  prevState: LiveMatchState,
  patch: {
    tactics?: TeamTactics;
    foulStrategy?: LiveFoulStrategy;
    focusPlayerId?: string | null;
    autoRotate?: boolean;
    doubleTeamTargetId?: string | null;
    matchupDefenderId?: string | null;
    liveAdjustment?: PlayoffAdjustmentId;
    starCoverage?: PlayoffStarCoverage;
    smallBallClutch?: boolean;
  }
): LiveMatchState {
  const state = structuredClone(prevState);
  if (patch.tactics) {
    if (state.userTeamId === state.homeTeamId) state.homeTactics = { ...patch.tactics };
    else state.awayTactics = { ...patch.tactics };
  }
  if (patch.foulStrategy !== undefined) {
    state.userCoaching.foulStrategy = patch.foulStrategy;
  }
  if (patch.focusPlayerId !== undefined) {
    state.userCoaching.focusPlayerId = patch.focusPlayerId;
  }
  if (patch.autoRotate !== undefined) {
    state.userCoaching.autoRotate = patch.autoRotate;
  }
  if (patch.doubleTeamTargetId !== undefined) {
    const changed = state.userCoaching.doubleTeamTargetId !== patch.doubleTeamTargetId;
    state.userCoaching.doubleTeamTargetId = patch.doubleTeamTargetId;
    if (changed && state.status !== 'finished') {
      const oppRoster = state.userTeamId === state.homeTeamId ? state.awayPlayers : state.homePlayers;
      const target = oppRoster.find((p) => p.playerId === patch.doubleTeamTargetId);
      pushEvent(state, {
        quarter: state.quarter,
        clock: formatGameClock(state.clockSec),
        teamId: state.userTeamId,
        type: 'timeout',
        text: target
          ? `🔒 [실시간 수비 지시] ${target.name} 집중 더블팀(2x TRAP) 가동! (타겟 야투↓·턴오버↑ / 외곽 오픈 주의)`
          : `🔓 [실시간 수비 지시] 집중 더블팀 해제 — 표준 매치업 복귀`,
      });
    }
  }
  if (patch.matchupDefenderId !== undefined) {
    state.userCoaching.matchupDefenderId = patch.matchupDefenderId;
  }
  if (patch.liveAdjustment !== undefined) {
    const changed = state.userCoaching.liveAdjustment !== patch.liveAdjustment;
    state.userCoaching.liveAdjustment = patch.liveAdjustment;
    if (changed && state.status !== 'finished') {
      const meta = getPlayoffAdjustmentMeta(patch.liveAdjustment);
      pushEvent(state, {
        quarter: state.quarter,
        clock: formatGameClock(state.clockSec),
        teamId: state.userTeamId,
        type: 'timeout',
        text: `📋 [실시간 작전 변경] ${meta.title} 적용 — ${meta.description}`,
        highlight: true,
      });
    }
  }
  if (patch.starCoverage !== undefined) {
    const changed = (state.userCoaching.starCoverage ?? 'balanced') !== patch.starCoverage;
    state.userCoaching.starCoverage = patch.starCoverage;
    if (changed && state.status !== 'finished') {
      const covMeta = getPlayoffStarCoverageMeta(patch.starCoverage);
      pushEvent(state, {
        quarter: state.quarter,
        clock: formatGameClock(state.clockSec),
        teamId: state.userTeamId,
        type: 'timeout',
        text: `🛡️ [워룸 실시간 수비] ${covMeta.title} 전환 — ${covMeta.description}`,
        highlight: true,
      });
    }
  }
  if (patch.smallBallClutch !== undefined) {
    const changed = Boolean(state.userCoaching.smallBallClutch) !== patch.smallBallClutch;
    state.userCoaching.smallBallClutch = patch.smallBallClutch;
    if (changed && state.status !== 'finished') {
      pushEvent(state, {
        quarter: state.quarter,
        clock: formatGameClock(state.clockSec),
        teamId: state.userTeamId,
        type: 'timeout',
        text: patch.smallBallClutch
          ? `⚡ [워룸 스몰볼 클러치] 5-Out 스페이싱 ON — 3점·템포 가속 (림 수비 주의)`
          : `🧱 [워룸 스몰볼 클러치] OFF — 정통 빅맨 리바운드 로테이션 복귀`,
        highlight: true,
      });
    }
  }
  return state;
}

export interface LiveZoneStat {
  zone: LiveShotZone;
  label: string;
  fgm: number;
  fga: number;
  pct: number;
  sharePct: number;
}

export function computeLiveZoneEfficiency(
  shots: LiveMatchState['shots'],
  teamId: string
): LiveZoneStat[] {
  const teamShots = shots.filter((s) => s.teamId === teamId);
  const totalFga = teamShots.length;
  const zones: { zone: LiveShotZone; label: string }[] = [
    { zone: 'rim', label: '페인트/림' },
    { zone: 'mid', label: '미드레인지' },
    { zone: 'corner3', label: '코너 3점' },
    { zone: 'wing3', label: '윙/탑 3점' },
  ];

  return zones.map(({ zone, label }) => {
    const matching = teamShots.filter((s) => {
      if (s.zone) return s.zone === zone;
      if (s.points === 3) return s.y <= 34 ? zone === 'corner3' : zone === 'wing3';
      return s.y <= 32 && s.x >= 34 && s.x <= 66 ? zone === 'rim' : zone === 'mid';
    });
    const fga = matching.length;
    const fgm = matching.filter((s) => s.made).length;
    return {
      zone,
      label,
      fgm,
      fga,
      pct: fga > 0 ? Math.round((fgm / fga) * 100) : 0,
      sharePct: totalFga > 0 ? Math.round((fga / totalFga) * 100) : 0,
    };
  });
}

export function computeLiveScoringRun(
  plays: LivePlayEvent[],
  homeTeamId: string,
  awayTeamId: string
): { teamId: string; ptsFor: number; ptsAgainst: number } | null {
  if (plays.length < 3) return null;
  const latest = plays[0];
  const windowIdx = Math.min(plays.length - 1, 10);
  const anchor = plays[windowIdx];
  const homeDelta = latest.homeScore - anchor.homeScore;
  const awayDelta = latest.awayScore - anchor.awayScore;
  if (homeDelta >= 6 && homeDelta - awayDelta >= 5) {
    return { teamId: homeTeamId, ptsFor: homeDelta, ptsAgainst: awayDelta };
  }
  if (awayDelta >= 6 && awayDelta - homeDelta >= 5) {
    return { teamId: awayTeamId, ptsFor: awayDelta, ptsAgainst: homeDelta };
  }
  return null;
}

export function simLiveToQuarterEnd(prevState: LiveMatchState, rng?: () => number): LiveMatchState {
  if (prevState.status === 'finished') return prevState;
  const rand = rng ?? Math.random;
  const state = structuredClone(prevState);
  if (state.status === 'quarter_break' || state.status === 'timeout' || state.status === 'pregame') {
    state.status = 'playing';
  }
  const startQ = state.quarter;
  let guard = 0;
  while (state.status === 'playing' && state.quarter === startQ && guard < 120) {
    stepLivePossessionInPlace(state, rand);
    guard += 1;
  }
  return state;
}

export function simLiveToEnd(prevState: LiveMatchState, rng?: () => number): LiveMatchState {
  if (prevState.status === 'finished') return prevState;
  const rand = rng ?? Math.random;
  const state = structuredClone(prevState);
  let guard = 0;
  while (state.status !== 'finished' && guard < 450) {
    stepLivePossessionInPlace(state, rand);
    guard += 1;
  }
  return state;
}

export function applyLiveHalftimeAdjustment(
  prevState: LiveMatchState,
  choiceId: HalftimeAdjustmentId,
  roll?: number
): { state: LiveMatchState; note: string } {
  if (prevState.status === 'finished') {
    return { state: prevState, note: '이미 종료된 경기입니다.' };
  }
  const state = structuredClone(prevState);
  const userIsHome = state.userTeamId === state.homeTeamId;
  const coachRating = userIsHome ? (state.homeCoachRating ?? 82) : (state.awayCoachRating ?? 82);
  const evalRes = evaluateHalftimeAdjustment({ coachRating, choiceId, roll });

  if (evalRes.staminaRecoveryBonus > 0) {
    const userRoster = userIsHome ? state.homePlayers : state.awayPlayers;
    for (const p of userRoster) {
      p.stamina = Math.min(100, Number((p.stamina + evalRes.staminaRecoveryBonus).toFixed(1)));
    }
  }

  const prevHalf = state.halftimeAdjustment ?? {
    available: true,
    userApplied: false,
    aiApplied: false,
    homeSecondHalfOffBonus: 0,
    homeSecondHalfDefBonus: 0,
    awaySecondHalfOffBonus: 0,
    awaySecondHalfDefBonus: 0,
  };

  state.halftimeAdjustment = {
    ...prevHalf,
    available: true,
    userApplied: true,
    userChoiceId: choiceId,
    userNote: evalRes.note,
    homeSecondHalfOffBonus: userIsHome ? evalRes.liveMakeBonus : prevHalf.homeSecondHalfOffBonus,
    homeSecondHalfDefBonus: userIsHome ? evalRes.liveDefBonus : prevHalf.homeSecondHalfDefBonus,
    awaySecondHalfOffBonus: !userIsHome ? evalRes.liveMakeBonus : prevHalf.awaySecondHalfOffBonus,
    awaySecondHalfDefBonus: !userIsHome ? evalRes.liveDefBonus : prevHalf.awaySecondHalfDefBonus,
  };

  pushEvent(state, {
    quarter: state.quarter,
    clock: formatGameClock(state.clockSec),
    teamId: state.userTeamId,
    type: 'timeout',
    text: `🧠 [하프타임 전술 조정] ${evalRes.note} (감독 성공률 ${evalRes.successProb}%)`,
    highlight: true,
  });

  return { state, note: evalRes.note };
}

function livePlayersToBox(players: LivePlayerState[], garbageTimeActive = false): PlayerBoxLine[] {
  return players
    .filter((p) => p.secondsPlayed > 0 || p.fga > 0 || p.fta > 0 || p.pts > 0)
    .sort((a, b) => Number(Boolean(b.isStarter)) - Number(Boolean(a.isStarter)) || b.secondsPlayed - a.secondsPlayed || b.pts - a.pts)
    .map((p) => ({
      playerId: p.playerId,
      name: p.name,
      pos: p.pos,
      min: Math.max(1, Math.round(p.secondsPlayed / 60)),
      pts: p.pts,
      reb: p.reb,
      ast: p.ast,
      stl: p.stl,
      blk: p.blk,
      fgm: p.fgm,
      fga: p.fga,
      tpm: p.tpm,
      tpa: p.tpa,
      ftm: p.ftm,
      fta: p.fta,
      isStarter: Boolean(p.isStarter),
      pf: p.fouls,
      tov: p.tov,
      plusMinus: p.plusMinus ?? 0,
      foulTrouble: p.fouls >= 5,
      fouledOut: p.fouls >= 6,
      garbageTime: garbageTimeActive && !p.isStarter,
    }));
}

export function liveMatchToGameResult(state: LiveMatchState): GameResult {
  const homeOffVsAwayDef = evaluateSchemeMatchup(state.homeTactics.offense, state.awayTactics.defense);
  const awayOffVsHomeDef = evaluateSchemeMatchup(state.awayTactics.offense, state.homeTactics.defense);
  const userIsHome = state.userTeamId === state.homeTeamId;
  const half = state.halftimeAdjustment;

  return {
    gameId: state.gameId,
    date: state.date,
    isPreseason: state.isPreseason,
    isPlayoff: state.isPlayoff,
    roundLabel: state.roundLabel ?? state.eventLabel,
    eventType: state.eventType,
    eventLabel: state.eventLabel,
    homeTeamId: state.homeTeamId,
    awayTeamId: state.awayTeamId,
    homeScore: state.homeScore,
    awayScore: state.awayScore,
    homeQuarters: [...state.homeQuarters],
    awayQuarters: [...state.awayQuarters],
    overtime: state.overtime,
    homeBox: livePlayersToBox(state.homePlayers, Boolean(state.garbageTimeActive)),
    awayBox: livePlayersToBox(state.awayPlayers, Boolean(state.garbageTimeActive)),
    hiddenTriggers: state.hiddenTriggers ? [...state.hiddenTriggers] : undefined,
    garbageTimeTriggered: Boolean(state.garbageTimeActive) || (!state.overtime && Math.abs(state.homeScore - state.awayScore) >= 20),
    altitudeImpact: state.altitudeContext,
    tacticalMatchupSummary: {
      homeOffense: state.homeTactics.offense,
      homeDefense: state.homeTactics.defense,
      awayOffense: state.awayTactics.offense,
      awayDefense: state.awayTactics.defense,
      homeOffEdge: homeOffVsAwayDef.offEdge,
      awayOffEdge: awayOffVsHomeDef.offEdge,
      homeNote: homeOffVsAwayDef.reason,
      awayNote: awayOffVsHomeDef.reason,
    },
    halftimeAdjustmentSummary: half
      ? {
          homeApplied: userIsHome ? half.userApplied : half.aiApplied,
          awayApplied: !userIsHome ? half.userApplied : half.aiApplied,
          homeNote: (userIsHome ? half.userNote : half.aiNote) ?? '표준 후반 운영',
          awayNote: (!userIsHome ? half.userNote : half.aiNote) ?? '표준 후반 운영',
        }
      : undefined,
  };
}
