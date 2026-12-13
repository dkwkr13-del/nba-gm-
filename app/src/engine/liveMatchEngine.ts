import type {
  GameResult,
  LiveFoulStrategy,
  LiveMatchState,
  LivePlayEvent,
  LivePlayerState,
  Player,
  PlayerBoxLine,
  ScheduleEventType,
  Team,
  TeamTactics,
} from '../types/game';
import { inboundTime, recordFoul, resetFouls, shootingContact, takeFreeThrows } from './foulRules';
import {planMinutes,rotateByClock} from './rotationMinutes';
import { getAvailableRotation, computeTeamStrength, hardshipPlayer } from './rotation';
import { shotProfile } from './scoutingProfiles';
import { closingUse, pressure, setMarker } from './seriesDefense';
import { tacticalMatchup } from './tacticalMatchup';
import { hasMinuteRestriction } from './medicalEngine';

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

function toLivePlayers(rotation: Player[], isPlayoff: boolean, date: string): LivePlayerState[] {
  return rotation.map((p, idx) => {
    const startStamina = Math.max(58, Math.min(100, 100 - Math.round((p.fatigue ?? 0) * 0.32)));
    return {
      developmentMinutes: !isPlayoff && idx===9 && (p.isTwoWay || (p.rookieMeta?.yearsPro??99)<=1),
      shotProfile: shotProfile(p, date),
      minuteLimit: hasMinuteRestriction(p) ? 24 : 42,
      playerId: p.id,
      name: p.name,
      pos: p.pos,
      ovr: p.ovr,
      ratings: { ...p.ratings },
      onCourt: idx < 5,
      started:idx<5,
      stamina: hasMinuteRestriction(p) ? Math.min(startStamina, 86) : startStamina,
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
export function computeWinProbabilityHome(state: Pick<LiveMatchState, 'quarter' | 'clockSec' | 'homeScore' | 'awayScore' | 'homePlayers' | 'awayPlayers' | 'status'> & {mode?:LiveMatchState['mode']}): number {
  if (state.status === 'finished') {
    return state.homeScore > state.awayScore ? 99 : 1;
  }
  const scoreDiff = state.homeScore - state.awayScore;
  const length = state.mode==='summer'?600:720;
  const remainingRegSec =
    state.quarter <= 4 ? (4 - state.quarter) * length + state.clockSec : state.clockSec;
  const timeFrac = Math.max(0.015, Math.min(1, remainingRegSec / (length*4)));
  const strengthDiff = (computeCourtOvr(state.homePlayers) - computeCourtOvr(state.awayPlayers)) * 0.42 + (state.mode==="summer" ? 0:2.2);
  // Standard deviation of remaining scoring margin scales with sqrt(timeFrac)
  const expectedMargin = scoreDiff + strengthDiff * timeFrac;
  const sigma = Math.max(1.8, 12.2 * Math.sqrt(timeFrac));
  const z = expectedMargin / sigma;
  const prob = 1 / (1 + Math.exp(-1.72 * z));
  return Math.max(1, Math.min(99, Math.round(prob * 100)));
}

export function createLiveMatchSession(params: {
  mode: LiveMatchState['mode'];
  seed?: number;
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
}): LiveMatchState {
  const cup = params.eventType?.startsWith('nba_cup_') ?? false;
  const summer = params.mode === 'summer';
  const homeRot = summer ? params.homeTeam.players : getAvailableRotation(
    params.homeTeam,
    Boolean(params.homeB2B),
    params.isPlayoff,
    params.date,
    cup,
    params.isPreseason
  );
  const awayRot = summer ? params.awayTeam.players : getAvailableRotation(
    params.awayTeam,
    Boolean(params.awayB2B),
    params.isPlayoff,
    params.date,
    cup,
    params.isPreseason
  );
  const homePlayers = toLivePlayers(homeRot, params.isPlayoff, params.date);
  const awayPlayers = toLivePlayers(awayRot, params.isPlayoff, params.date);

  if(!summer){
    const homeTime=planMinutes(params.homeTeam,homeRot,params.isPlayoff,params.isPreseason);
    const awayTime=planMinutes(params.awayTeam,awayRot,params.isPlayoff,params.isPreseason);
    homePlayers.forEach((p,i)=>p.plannedMinutes=homeTime[i]);
    awayPlayers.forEach((p,i)=>p.plannedMinutes=awayTime[i]);
  }

  const home = computeTeamStrength(params.homeTeam, homeRot, true);
  const away = computeTeamStrength(params.awayTeam, awayRot, false);



  const base: LiveMatchState = {
    homeEdge: (home.off + home.def - away.off - away.def) * .00075,
    mode: params.mode,
    randomState: params.seed,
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
    clockSec: summer ? 600:720,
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
      focusPlayerId: null,
      momentumBoost: 0,
      autoRotate: true,
    },
    homePlayers,
    awayPlayers,
    plays: [],
    shots: [],
    winProbTimeline: [],
    status: 'playing',
    overtime: false,
    committed: false,
  };

  const initProb = computeWinProbabilityHome(base);
  base.winProbTimeline.push({ step: 0, quarter: 1, clock: formatGameClock(base.clockSec), homePct: initProb });
  base.plays.push({
    id: `pbp-tipoff-${params.gameId}`,
    seq: 1,
    quarter: 1,
    clock: formatGameClock(base.clockSec),
    teamId: params.homeTeam.id,
    text: `🏀 팁오프! ${params.awayTeam.abbr} @ ${params.homeTeam.abbr} ${params.eventLabel ? `[${params.eventLabel}] ` : ''}경기 시작!`,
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
  const qIdx = state.quarter - 1;
  if (teamId === state.homeTeamId) {
    state.homeScore += pts;
    while (state.homeQuarters.length <= qIdx) state.homeQuarters.push(0);
    state.homeQuarters[qIdx] += pts;
  } else {
    state.awayScore += pts;
    while (state.awayQuarters.length <= qIdx) state.awayQuarters.push(0);
    state.awayQuarters[qIdx] += pts;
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

function atLimit(p: LivePlayerState) {
  return p.minuteLimit !== undefined && p.secondsPlayed >= p.minuteLimit * 60 - 24;
}

function autoManageAiLineup(players: LivePlayerState[], quarter: number, clockSec: number, margin:number,elapsed:number) {
  if(players[0]?.plannedMinutes)return rotateByClock(players,quarter,clockSec,margin,elapsed);
  if (players[0]?.targetMinutes && quarter <= 4) {
    // 목표 출전 시간에 비해 덜 뛴 선수를 우선한다. 퇴장·휴식·부상은 지휘보다 우선한다.
    const elapsed=600*quarter-clockSec;
    const priority=(p:LivePlayerState)=> (p.targetMinutes??12)*(elapsed+180)/40 - p.secondsPlayed +
      (p.onCourt?85:0) + (p.stamina-70)*2 + (p.ovr-65)*3 - (p.fouls>=6?1e5:atLimit(p)?1e4:0);
    const best=new Set([...players].sort((a,b)=>priority(b)-priority(a)).slice(0,5));
    for(const p of players) p.onCourt=best.has(p);
    return;
  }
  const isClutch = quarter >= 4 && clockSec <= 330;
  const foulLimit = quarter === 1 ? 2 : quarter === 2 ? 3 : quarter === 3 ? 4 : 5;
  const onCourt = players.filter((p) => p.onCourt);
  const bench = players.filter((p) => !p.onCourt && !atLimit(p) && p.fouls < 6);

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

  // 실제 포제션에서 벤치 신인을 잠깐 기용한다. 수동 지휘, 접전 막판과 플레이오프에는 적용하지 않는다.
  const developmentWindow =
    (quarter === 2 && clockSec <= 540 && clockSec >= 390) || (quarter === 4 && margin >= 18 && clockSec <= 240);
  const rookie = developmentWindow
    ? players.find((p) => p.developmentMinutes && p.fouls < foulLimit && p.stamina >= 65 && !atLimit(p))
    : undefined;
  if (rookie && !rookie.onCourt) {
    const outgoing = players.filter((p) => p.onCourt).sort((a, b) => a.stamina - b.stamina || a.ovr - b.ovr)[0];
    if (outgoing) {
      outgoing.onCourt = false;
      rookie.onCourt = true;
    }
  }

  // 2. Bring fully rested stars back onto the floor during Q2-Q4 or clutch time
  const minRestStamina = isClutch ? 45 : 86;
  const restingStars = players
    .filter((p) => !p.onCourt && !atLimit(p) && p.fouls < 6 && (isClutch || p.fouls < foulLimit) && p.stamina >= minRestStamina)
    .sort((a, b) => b.ovr - a.ovr);
  const activeLowest = players
    .filter((p) => p.onCourt && p!==rookie)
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
    .filter((p) => !p.onCourt && !atLimit(p) && p.fouls < 6)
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
  } else {
    pushEvent(state,{quarter:state.quarter,clock,teamId,type:'sub',
      text:fouledOut.name+' 6반칙 퇴장 · 출전 가능한 교체 선수 없음',highlight:true});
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

function defensiveFoul(
  state: LiveMatchState,
  kind: 'common' | 'intentional' | 'shooting',
  shooter: LivePlayerState,
  defender: LivePlayerState,
  clock: string,
  rhythm: number,
  remaining: number,
  backcourt: boolean,
  rand: () => number
) {
  const attack = state.possessionTeamId;
  const defending = attack === state.homeTeamId ? state.awayTeamId : state.homeTeamId;
  const bonus = recordFoul(state, defending, kind);
  defender.fouls++;
  const down = (state.homeScore - state.awayScore) * (attack === state.homeTeamId ? -1 : 1);
  const contact =
    kind === 'shooting'
      ? shootingContact(shooter, rand, state.quarter >= 4 && down >= 3 && state.clockSec <= 3)
      : undefined;
  const attempts = contact?.attempts ?? (bonus ? 2 : 0);
  const offense = attack === state.homeTeamId ? state.homePlayers : state.awayPlayers;
  const defense = attack === state.homeTeamId ? state.awayPlayers : state.homePlayers;
  let message =
    defender.name +
    ' ' +
    (kind === 'intentional' ? '고의 파울' : contact ? '슈팅 파울' : '수비 반칙') +
    ' (' +
    defender.fouls +
    'F)';
  if (contact?.made) {
    const { points, zone } = contact;
    const coords = generateShotCoords(zone, rand);
    shooter.fga++;
    shooter.fgm++;
    if (points === 3) {
      shooter.tpa++;
      shooter.tpm++;
    }
    shooter.pts += points;
    addScore(state, attack, points);
    state.shots.push({
      id: 'shot-' + state.gameId + '-' + (state.shots.length + 1),
      quarter: state.quarter,
      clock,
      teamId: attack,
      playerId: shooter.playerId,
      playerName: shooter.name,
      ...coords,
      made: true,
      points,
    });
    const passers = offense.filter((p) => p.onCourt && p !== shooter);
    if (passers.length && rand() < (points === 3 ? 0.74 : 0.43)) {
      const passer = pickWeighted(
        passers,
        passers.map((p) => p.shotProfile?.pass ?? p.ratings.ply),
        rand
      );
      passer.ast++;
      message += ' · ' + passer.name + ' 도움';
    }
    message += ' · ' + shooter.name + ' ' + points + '점 성공 + 추가 자유투';
  } else if (contact) {
    message += contact.points === 3 ? ' · 3점슛 시도' : ' · 2점슛 시도';
  }
  let made = 0;
  if (attempts) {
    const trip = takeFreeThrows(shooter, attempts, rhythm, rand);
    made = trip.made;
    addScore(state, attack, made);
    message +=
      (!contact ? ' · 보너스' : '') +
      (contact?.made ? '' : ' · ' + shooter.name + ' 자유투') +
      ' ' +
      made +
      '/' +
      attempts;
    if (!trip.last && state.clockSec > 0) {
      const chance = rand();
      const regain = chance < 0.135;
      const targets = (regain ? offense : defense).filter((p) => p.onCourt && p.fouls < 6);
      if (chance < 0.935 && targets.length) {
        const rebound = pickWeighted(
          targets,
          targets.map((p) => (p.shotProfile?.[regain ? 'oreb' : 'dreb'] ?? 60) ** 2),
          rand
        );
        rebound.reb++;
        message += ' · ' + rebound.name + (regain ? ' 공격' : ' 수비') + ' 리바운드';
        state.secondChance = regain;
      } else message += ' · 수비팀 리바운드';
    }
  } else if (state.clockSec > 0) {
    state.inboundClock = inboundTime(remaining, backcourt);
    message += ' · ' + attack + ' 공격권 유지 · ' + Math.min(state.clockSec, state.inboundClock) + '초';
  }
  pushEvent(state, {
    quarter: state.quarter,
    clock,
    teamId: attempts ? attack : defending,
    type: attempts ? 'ft' : 'foul',
    foul: { kind, playerId: defender.playerId, attempts, made },
    text: message,
    highlight:
      !!contact?.made ||
      (state.quarter >= 4 && state.clockSec <= 120 && Math.abs(state.homeScore - state.awayScore) <= 6),
  });
  if (defender.fouls === 6) replaceFouledOutPlayer(state, defending, defender, clock);
}

/**
 * 중계 한 장면만 진행한다. 수비 반칙과 공격 리바운드 뒤에는 기존 공격권을 재개한다.
 */
function stepLivePossessionInPlace(state: LiveMatchState, rand: () => number): void {
  if (state.status === 'finished') return;

  // Resume automatically from quarter_break, pregame, or timeout when stepping
  if (state.status === 'quarter_break' || state.status === 'pregame' || state.status === 'timeout') {
    state.status = 'playing';
  }

  if (!state.secondChance && !state.inboundClock) state.possessions = (state.possessions ?? 0) + 1;
  const offTeamId = state.possessionTeamId;
  const defTeamId = offTeamId === state.homeTeamId ? state.awayTeamId : state.homeTeamId;
  const offRoster = offTeamId === state.homeTeamId ? state.homePlayers : state.awayPlayers;
  const defRoster = defTeamId === state.homeTeamId ? state.homePlayers : state.awayPlayers;
  const offTactics = offTeamId === state.homeTeamId ? state.homeTactics : state.awayTactics;
  const defTactics = defTeamId === state.homeTeamId ? state.homeTactics : state.awayTactics;
  const userOnOffense = offTeamId === state.userTeamId;
  const userOnDefense = defTeamId === state.userTeamId;

  // 파울아웃·의료 제한을 다섯 명 정원보다 우선한다. 연장 중 대체 인력이 고갈된 경우에도 같다.
  for (const roster of [offRoster, defRoster]) {
    let active = 0;
    for (const p of roster) {
      if (p.onCourt && (atLimit(p) || p.fouls >= 6 || active >= 5)) p.onCourt = false;
      if (p.onCourt) active++;
    }
    if (active === 5) continue;
    for (const p of roster) {
      if (active === 5) break;
      if (!p.onCourt && !atLimit(p) && p.fouls < 6) {
        p.onCourt = true;
        active++;
      }
    }
    while (active < 5) {
      const teamId = roster === offRoster ? offTeamId : defTeamId;
      const temp = hardshipPlayer(teamId, state.date, roster.length);
      roster.push({ ...toLivePlayers([temp], true, state.date)[0], started: false });
      active++;
      pushEvent(state, {
        quarter: state.quarter,
        clock: formatGameClock(state.clockSec),
        teamId,
        type: 'sub',
        text: temp.name + ' 투입 · 출전 가능 인원 부족',
      });
    }
  }

  const activeOff = offRoster.filter((p) => p.onCourt);
  const activeDef = defRoster.filter((p) => p.onCourt);

  // 1. Possession duration based on pace & coaching directives
  const matchup = tacticalMatchup(offTactics, defTactics, activeOff, activeDef);
  const press = state.seriesPlan && pressure(state, defTeamId, activeOff, activeDef);
  if (press) state.seriesPlan!.clubs[defTeamId].pressures++;
  let minSec = 10 + matchup.seconds;
  let maxSec = (state.isPlayoff || state.mode === 'summer' ? 17 : 16.72) + matchup.seconds;
  if (userOnOffense && state.userCoaching.foulStrategy === 'protect_lead') {
    minSec = 18;
    maxSec = 24;
  }
  const previousClock = state.secondChance ? 14 : (state.inboundClock ?? 24);
  const newAttack = !state.secondChance && !state.inboundClock;
  const calledFoul = userOnDefense && state.userCoaching.foulStrategy === 'intentional_foul';
  const margin = (state.homeScore - state.awayScore) * (offTeamId === state.homeTeamId ? 1 : -1);
  // 종료를 기다릴 수 있는 공격팀을 상대로 뒤진 팀이 시간을 끊는다.
  const late = state.quarter >= 4 && state.clockSec <= previousClock;
  const stop =
    late &&
    state.clockSec > 1 &&
    margin > 0 &&
    margin <= 6 &&
    (!userOnDefense || state.userCoaching.autoFoul !== false);
  const intentionalFoulActive = calledFoul || stop;
  if (state.isPlayoff) maxSec += 1;
  maxSec -= activeOff.reduce((s, p) => s + ((p.shotProfile?.pace ?? 65) - 65), 0) * 0.002;
  if (state.secondChance) {
    minSec = 5;
    maxSec = 14;
  } else if (state.inboundClock) {
    minSec = 7;
    maxSec = Math.min(state.inboundClock, 16);
  }
  if (state.quarter >= 4 && margin < 0 && state.clockSec <= 30) {
    minSec = 3;
    maxSec = 9;
  }
  const common =
    !intentionalFoulActive &&
    !(late && margin > 0) &&
    state.clockSec > 3 &&
    rand() >= 1 - ((state.isPlayoff ? 0.096 : 0.078) + matchup.foul * 0.24);
  const dribbleOut = late && margin > 0 && !intentionalFoulActive && !common;
  if (common) {
    minSec = 3;
    maxSec = 11;
  }
  if (intentionalFoulActive) {
    minSec = 1;
    maxSec = 3;
  }
  state.secondChance = false;
  state.inboundClock = undefined;
  const whistle = common || intentionalFoulActive;
  const holdForLastShot = late && margin === 0 && !whistle;
  const elapsed =
    dribbleOut || holdForLastShot
      ? state.clockSec
      : Math.min(
          whistle && state.clockSec > 1 ? state.clockSec - 1 : state.clockSec,
          Math.max(1, Math.round(minSec + rand() * (maxSec - minSec)))
        );
  state.clockSec = Math.max(0, state.clockSec - elapsed);
  const clockStr = formatGameClock(state.clockSec);

  // Update seconds played & stamina drain/recovery
  const drainMultOff = matchup.attackLoad;
  const drainMultDef = matchup.defendLoad * (press ? 1.09 : 1);
  for (const p of offRoster) {
    if (p.onCourt) {
      p.secondsPlayed += elapsed;
      p.stamina = Math.max(
        8,
        Number(
          (p.stamina - (elapsed / (26 + ((p.shotProfile?.motor ?? 65) - 65) * 0.045)) * drainMultOff).toFixed(
            1
          )
        )
      );
    } else {
      p.stamina = Math.min(100, Number((p.stamina + elapsed / 13).toFixed(1)));
    }
  }
  for (const p of defRoster) {
    if (p.onCourt) {
      p.secondsPlayed += elapsed;
      p.stamina = Math.max(
        8,
        Number(
          (p.stamina - (elapsed / (26 + ((p.shotProfile?.motor ?? 65) - 65) * 0.045)) * drainMultDef).toFixed(
            1
          )
        )
      );
    } else {
      p.stamina = Math.min(100, Number((p.stamina + elapsed / 13).toFixed(1)));
    }
  }

  const isClutch = state.quarter >= 4 && state.clockSec <= 300 && Math.abs(margin) <= 5;
  const chaseThree = state.quarter >= 4 && margin <= -3 && state.clockSec <= 3;
  const userBoost = state.userCoaching.momentumBoost > 0 ? 0.032 : 0;

  // 2. Pick primary shooter/ball-handler
  const shooterWeights = activeOff.map((p) => {
    let w = Math.pow(Math.max(55, p.ratings.off) / 68, 2.7) * (0.7 + (p.stamina / 100) * 0.45);
    w *= Math.sqrt((p.shotProfile?.usage ?? 0.2) / 0.2);
    if (chaseThree)
      w *= Math.max(0.08, p.shotProfile?.three ?? 0.4) * Math.max(0.1, p.shotProfile?.p3 ?? 0.35);
    if (press?.target === p.playerId) w *= 1 - 0.145 * press.force;
    if (state.seriesPlan) w *= closingUse(state, p.shotProfile?.clutch ?? 65);
    if (userOnOffense && state.userCoaching.focusPlayerId === p.playerId) {
      w *= state.userCoaching.foulStrategy === 'clutch_hero' ? 2.4 : 1.45;
    }
    return w;
  });
  const shooter = pickWeighted(activeOff, shooterWeights, rand);
  const primaryDef = pickWeighted(
    activeDef,
    // 파울 트러블에 빠진 수비수를 보호해 1차 대인 수비를 동료가 더 맡는다.
    activeDef.map(
      (d) =>
        d.ratings.def *
        (d.pos === shooter.pos ? 1.5 : 1.0) *
        (d.fouls === 5 ? (state.isPlayoff ? 0.115 : 0.19) : d.fouls === 4 ? 0.69 : 1) *
        (d.pos.includes('C') || d.pos.startsWith('PF') ? 1.15 : 1)
    ),
    rand
  );

  const rhythm =
    (shooter.shotProfile?.form ?? 0) + (isClutch ? ((shooter.shotProfile?.clutch ?? 65) - 65) * 0.0014 : 0);
  if (dribbleOut) {
    pushEvent(state, {
      quarter: state.quarter,
      clock: clockStr,
      teamId: offTeamId,
      type: 'quarter',
      text: offTeamId + '가 남은 시간을 소진합니다.',
    });
  } else if (intentionalFoulActive || common) {
    if (calledFoul) state.userCoaching.foulStrategy = 'normal';
    defensiveFoul(
      state,
      intentionalFoulActive ? 'intentional' : 'common',
      shooter,
      primaryDef,
      clockStr,
      rhythm,
      previousClock - elapsed,
      newAttack && elapsed <= 5,
      rand
    );
  } else {
    // 4. Turnover / Steal check
    let tovProb =
      0.095 + 0.45 * (shooter.shotProfile?.turnover ?? 0.13) - (shooter.ratings.ply - 75) * 0.0012;
    tovProb += matchup.turnover;
    if (press?.target === shooter.playerId) tovProb += 0.012 * press.force;
    if (userOnOffense && state.userCoaching.foulStrategy === 'protect_lead') tovProb -= 0.02;
    if (shooter.stamina < 40) tovProb += 0.025;
    tovProb = Math.max(0.06, Math.min(0.22, tovProb));

    if (rand() < tovProb) {
      shooter.tov += 1;
      const isSteal = rand() < 0.6 + ((primaryDef.shotProfile?.steal ?? 65) - 65) * 0.003;
      if (isSteal) {
        primaryDef.stl += 1;
        pushEvent(state, {
          quarter: state.quarter,
          clock: clockStr,
          teamId: defTeamId,
          type: 'steal',
          text: `⚡ ${primaryDef.name}의 날카로운 스틸! (${shooter.name} 턴오버)`,
          highlight: isClutch,
        });
      } else if (rand() < 0.26 * (shooter.fouls === 5 ? 0.24 : 1)) {
        shooter.fouls++;
        recordFoul(state, offTeamId, 'offensive');
        pushEvent(state, {
          quarter: state.quarter,
          clock: clockStr,
          teamId: offTeamId,
          type: 'turnover',
          foul: { kind: 'offensive', playerId: shooter.playerId, attempts: 0, made: 0 },
          text: shooter.name + ' 공격자 반칙 (' + shooter.fouls + 'F) · 턴오버',
          highlight: isClutch,
        });
        if (shooter.fouls === 6) replaceFouledOutPlayer(state, offTeamId, shooter, clockStr);
      } else {
        pushEvent(state, {
          quarter: state.quarter,
          clock: clockStr,
          teamId: offTeamId,
          type: 'turnover',
          text: `❌ ${shooter.name} 패스 미스 턴오버 — 공격권 전환`,
        });
      }
    } else {
      const profile = shooter.shotProfile;
      const foulProb = Math.max(
        0.01,
        Math.min(
          0.23,
          (profile?.foul ?? 0.117) * (state.isPlayoff ? 0.808 : 0.79) +
            (shooter.ratings.ath - 75) * 0.001 +
            matchup.foul * 0.8
        )
      );
      if (rand() < foulProb) {
        defensiveFoul(state, 'shooting', shooter, primaryDef, clockStr, rhythm, 0, false, rand);
      } else {
        // 6. Field Goal Attempt (Rim / Midrange / Corner 3 / Wing 3)
        const pos = shooter.pos.toUpperCase();
        const isBig = pos.includes('C') || pos.includes('PF');
        let threeShare = Math.min(0.93, (profile?.three ?? (isBig ? 0.22 : 0.43)) + 0.03);
        let rimShare = (1 - threeShare) * (profile?.rim ?? (isBig ? 0.7 : 0.4));
        threeShare = Math.max(0, Math.min(0.95, threeShare + matchup.threeFrequency));
        rimShare = Math.max(0, Math.min(1 - threeShare, rimShare + matchup.rimFrequency));
        const rZone = rand();
        const zone: 'rim' | 'mid' | 'corner3' | 'wing3' =
          chaseThree || rZone < threeShare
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
        const offDefDelta = (shooter.ratings.off * 0.55 + shooter.ratings.sht * 0.45 - avgDef) * 0.0026;
        let makeProb = zone === 'rim' ? 0.605 : zone === 'mid' ? 0.445 : zone === 'corner3' ? 0.39 : 0.355;
        if (profile) {
          makeProb = isThree
            ? profile.p3 + (zone === 'corner3' ? 0.02 : -0.008)
            : zone === 'rim'
              ? profile.close
              : profile.mid;
        }
        makeProb +=
          (isThree ? -0.012 : -0.018) +
          offDefDelta +
          staminaEff +
          (offTeamId === state.homeTeamId ? 1 : -1) * (state.homeEdge ?? 0);
        const defense = zone === 'rim' ? primaryDef.shotProfile?.paint : primaryDef.shotProfile?.perimeter;
        makeProb += ((profile?.timing ?? 65) - (defense ?? 65)) * 0.00045;
        makeProb += ((profile?.impact ?? 0) - (primaryDef.shotProfile?.impact ?? 0)) * 0.005;
        makeProb += rhythm;
        if (state.isPlayoff) makeProb -= isThree ? 0.013 : 0.029;
        // 강한 압박에 슛과 패스의 선택이 달라진다. 도움 수비가 비운 자리는 다른 공격수가 활용한다.
        if (press) makeProb += press.target === shooter.playerId ? -0.034 * press.force : press.opening;
        if (state.mode === 'summer') makeProb += 0.01;
        else if (offTeamId === state.homeTeamId) makeProb += 0.012;
        makeProb += isThree ? matchup.three : zone === 'rim' ? matchup.rim : matchup.mid;
        if (userOnOffense) makeProb += userBoost;
        if (userOnDefense) makeProb -= userBoost;
        if (userOnOffense && state.userCoaching.foulStrategy === 'clutch_hero' && isClutch) {
          makeProb += 0.028;
        }
        makeProb = Math.max(0.18, Math.min(0.76, makeProb));

        // Block check on rim/mid attempts
        const blocker = pickWeighted(
          activeDef,
          activeDef.map((d) =>
            d.pos.includes('C') || d.pos.includes('PF') ? d.ratings.def * 2.2 : d.ratings.def * 0.6
          ),
          rand
        );
        const blockProb = zone === 'rim' ? 0.14 : zone === 'mid' ? 0.044 : 0.011;
        const blocked = rand() < blockProb * ((blocker.shotProfile?.block ?? 65) / 65);
        const made =
          !blocked &&
          rand() < Math.min(0.85, makeProb + (zone === 'rim' ? 0.043 : zone === 'mid' ? 0.007 : 0));

        shooter.fga += 1;
        if (isThree) shooter.tpa += 1;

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
        });

        if (made) {
          const pts = isThree ? 3 : 2;
          shooter.fgm += 1;
          if (isThree) shooter.tpm += 1;
          shooter.pts += pts;
          addScore(state, offTeamId, pts);

          // Assist attribution
          const teammates = activeOff.filter((p) => p.playerId !== shooter.playerId);
          const astProb =
            (isThree ? 0.865 : zone === 'rim' ? 0.68 : 0.54) + matchup.assist - (state.isPlayoff ? 0.05 : 0);
          let astText = '';
          if (teammates.length > 0 && rand() < astProb) {
            const passer = pickWeighted(
              teammates,
              teammates.map((t) =>
                Math.pow(
                  Math.max(50, t.ratings.ply * 0.6 + (t.shotProfile?.pass ?? t.ratings.ply) * 0.4) / 60,
                  2.2
                )
              ),
              rand
            );
            passer.ast += 1;
            astText = ` (어시스트: ${passer.name})`;
          }

          const clutchPrefix = isClutch ? '🔥 [클러치] ' : '';
          pushEvent(state, {
            quarter: state.quarter,
            clock: clockStr,
            teamId: offTeamId,
            type: isClutch ? 'clutch' : isThree ? 'score_3' : 'score_2',
            text: `${clutchPrefix}${isThree ? '🎯 ' : '🏀 '}${shooter.name}, ${coords.shotType} 성공! (+${pts})${astText}`,
            highlight: isClutch || isThree,
          });
        } else if (blocked) {
          blocker.blk += 1;
          const rebPlayer = pickWeighted(
            activeDef,
            activeDef.map((d) => (d.pos.includes('C') || d.pos.includes('PF') ? 2.4 : 1.0)),
            rand
          );
          const recovered = rand() < 0.6;
          if (recovered) rebPlayer.reb += 1;
          pushEvent(state, {
            quarter: state.quarter,
            clock: clockStr,
            teamId: defTeamId,
            type: 'block',
            text: `🖐️ ${blocker.name}의 괴물 블록샷! ${shooter.name}의 ${coords.shotType} 완벽 저지 (${recovered ? rebPlayer.name + ' 리바운드' : '팀 리바운드'})`,
            highlight: true,
          });
        } else {
          // Missed shot -> Offensive vs Defensive Rebound
          const rebEdge =
            activeOff.reduce((v, p) => v + (p.shotProfile?.oreb ?? 55), 0) -
            activeDef.reduce((v, p) => v + (p.shotProfile?.dreb ?? 55), 0);
          const isOffReb = rand() < 0.23 + rebEdge * 0.00035;
          const rebPool = isOffReb ? activeOff : activeDef;
          const rebounder = pickWeighted(
            rebPool,
            rebPool.map((p) => (p.shotProfile?.[isOffReb ? 'oreb' : 'dreb'] ?? 60) ** 2),
            rand
          );
          const teamRebound = !isOffReb && rand() < 0.086;
          if (!teamRebound) rebounder.reb += 1;

          if (isOffReb && !chaseThree && rand() < 0.44) {
            // Immediate putback 2pt score
            rebounder.fga += 1;
            rebounder.fgm += 1;
            rebounder.pts += 2;
            addScore(state, offTeamId, 2);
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
            });
            pushEvent(state, {
              quarter: state.quarter,
              clock: clockStr,
              teamId: offTeamId,
              type: 'score_2',
              text: `💪 ${rebounder.name}, 공격 리바운드 후 세컨드 찬스 풋백 득점! (+2)`,
              highlight: isClutch,
            });
          } else {
            state.secondChance = isOffReb && state.clockSec > 0;
            pushEvent(state, {
              quarter: state.quarter,
              clock: clockStr,
              teamId: offTeamId,
              type: 'miss',
              text: `${shooter.name} ${coords.shotType} 림 외면 · ${teamRebound ? '팀' : rebounder.name} ${isOffReb ? '공격' : '수비'} 리바운드`,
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

  // 공격 리바운드 이후에는 14초 이내로 다시 공격한다.
  if (!state.secondChance && !state.inboundClock) state.possessionTeamId = defTeamId;

  // Auto lineup management: always for AI, and for user when Coach Auto-Rotation is ON
  if (state.homeTeamId !== state.userTeamId || state.userCoaching.autoRotate) {
    autoManageAiLineup(
      state.homePlayers,
      state.quarter,
      state.clockSec,
      Math.abs(state.homeScore - state.awayScore),
      elapsed
    );
  }
  if (state.awayTeamId !== state.userTeamId || state.userCoaching.autoRotate) {
    autoManageAiLineup(
      state.awayPlayers,
      state.quarter,
      state.clockSec,
      Math.abs(state.homeScore - state.awayScore),
      elapsed
    );
  }

  // 7. End-of-Quarter / Overtime / Game Finished Transitions
  if (state.clockSec <= 0) {
    if (state.quarter < 4) {
      const finishedQ = state.quarter;
      state.quarter += 1;
      state.clockSec = state.mode === 'summer' ? 600 : 720;
      resetFouls(state);
      // Quarter-break stamina recovery for all players
      for (const p of [...state.homePlayers, ...state.awayPlayers]) {
        p.stamina = Math.min(100, Number((p.stamina + (finishedQ === 2 ? 16 : 8)).toFixed(1)));
      }
      state.status = 'quarter_break';
      pushEvent(state, {
        quarter: finishedQ,
        clock: '00:00',
        teamId: state.homeTeamId,
        type: 'quarter',
        text:
          finishedQ === 2
            ? `⏸️ 전반 종료 (하프타임) — ${state.awayTeamId} ${state.awayScore} : ${state.homeScore} ${state.homeTeamId} (전 선수 체력 회복 +16%)`
            : `🔔 ${finishedQ}쿼터 종료 — ${state.awayTeamId} ${state.awayScore} : ${state.homeScore} ${state.homeTeamId}`,
        highlight: true,
      });
    } else if (state.homeScore === state.awayScore) {
      // Overtime!
      state.overtime = true;
      state.quarter += 1;
      state.clockSec = state.mode === 'summer' ? 120 : 300;
      resetFouls(state);
      state.homeTimeoutsLeft = Math.min(7, state.homeTimeoutsLeft + 2);
      state.awayTimeoutsLeft = Math.min(7, state.awayTimeoutsLeft + 2);
      state.homeQuarters.push(0);
      state.awayQuarters.push(0);
      for (const p of [...state.homePlayers, ...state.awayPlayers]) {
        if ((p.minuteLimit ?? 0) >= 42) p.minuteLimit! += state.mode === 'summer' ? 2 : 5;
        p.stamina = Math.min(100, Number((p.stamina + 9).toFixed(1)));
      }
      state.status = 'quarter_break';
      pushEvent(state, {
        quarter: state.quarter,
        clock: formatGameClock(state.clockSec),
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
 * 중계 한 장면만 진행한다. 수비 반칙과 공격 리바운드 뒤에는 기존 공격권을 재개한다.
 */
function sessionRandom(s:LiveMatchState, external?:()=>number){
  if(external || s.randomState===undefined) return external ?? Math.random;
  return () => {
    s.randomState=(Math.imul(s.randomState!,1664525)+1013904223)>>>0;
    return s.randomState/4294967296;
  };
}

export function stepLivePossession(
  prevState: LiveMatchState,
  rng?: () => number
): LiveMatchState {
  if (prevState.status === 'finished') return prevState;
  const state = structuredClone(prevState);
  stepLivePossessionInPlace(state, sessionRandom(state,rng));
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
  if (atLimit(inP)) {
    return { state: prevState, ok: false, note: '의료진이 설정한 출전 시간에 도달했습니다.' };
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
    deny?: string | null;
    autoFoul?: boolean;
    autoRotate?: boolean;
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
  if (patch.deny !== undefined) setMarker(state, patch.deny);
  if (patch.focusPlayerId !== undefined) {
    state.userCoaching.focusPlayerId = patch.focusPlayerId;
  }
  if (patch.autoFoul !== undefined) state.userCoaching.autoFoul = patch.autoFoul;
  if (patch.autoRotate !== undefined) {
    state.userCoaching.autoRotate = patch.autoRotate;
  }
  return state;
}

export function simLiveToQuarterEnd(prevState: LiveMatchState, rng?: () => number): LiveMatchState {
  if (prevState.status === 'finished') return prevState;
  const state = structuredClone(prevState);
  const rand = sessionRandom(state,rng);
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
  const state = structuredClone(prevState);
  const rand = sessionRandom(state,rng);
  let guard = 0;
  while (state.status !== 'finished' && guard < 1800) {
    stepLivePossessionInPlace(state, rand);
    guard += 1;
  }
  if (state.status !== 'finished') throw new Error('경기 진행 한도 초과');
  return state;
}

function livePlayersToBox(players: LivePlayerState[]): PlayerBoxLine[] {
  // Preserve the team total when displaying whole minutes, including multiple overtimes.
  const seconds = players.reduce((sum, p) => sum + p.secondsPlayed, 0);
  const whole=players.map(p=>p.secondsPlayed?Math.max(1,Math.floor(p.secondsPlayed/60)):0);
  let extra=Math.round(seconds/60)-whole.reduce((a,b)=>a+b,0);
  const order=players.map((p,i)=>({i,residual:p.secondsPlayed-whole[i]*60})).sort((a,b)=>b.residual-a.residual);
  if(extra>=0){
    for(const {i} of order)if(extra>0&&players[i].secondsPlayed&&whole[i]<(players[i].minuteLimit??Infinity)){whole[i]++;extra--}
  }else{
    for(const {i} of order.reverse())if(extra<0&&whole[i]>1){whole[i]--;extra++}
  }
  const minutes=new Map(players.map((p,i)=>[p,whole[i]]));
  return players
    .filter((p) => p.secondsPlayed > 0 || p.fga > 0 || p.fta > 0 || p.pts > 0)
    .sort((a, b) => b.pts - a.pts || b.secondsPlayed - a.secondsPlayed)
    .map((p) => ({
      playerId: p.playerId,
      name: p.name,
      pos: p.pos,
      tov: p.tov,
      fouls:p.fouls,
      started:p.started,
      seconds:p.secondsPlayed,
      min: minutes.get(p)!,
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
    }));
}

export function liveMatchToGameResult(state: LiveMatchState): GameResult {
  return {
    gameId: state.gameId,
    seriesPlan: state.seriesPlan ? structuredClone(state.seriesPlan) : undefined,
    possessions:state.possessions,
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
    homeBox: livePlayersToBox(state.homePlayers),
    awayBox: livePlayersToBox(state.awayPlayers),
  };
}
