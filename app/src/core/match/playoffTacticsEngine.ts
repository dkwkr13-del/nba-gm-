import type {
  PlayoffAdjustmentId,
  PlayoffGameTacticalLogEntry,
  PlayoffSeries,
  PlayoffStarCoverage,
  Team,
} from '../../types/game';

export interface PlayoffAdjustmentMeta {
  id: PlayoffAdjustmentId;
  title: string;
  shortTitle: string;
  tag: string;
  description: string;
  bestAgainst: string;
  riskNote: string;
  color: string;
}

export interface PlayoffStarCoverageMeta {
  id: PlayoffStarCoverage;
  title: string;
  shortTitle: string;
  tag: string;
  description: string;
  fatigueLoad: number; // extra fatigue added per game (0..5)
  color: string;
}

export const PLAYOFF_STAR_COVERAGES: PlayoffStarCoverageMeta[] = [
  {
    id: 'balanced',
    title: '표준 매치업 수비',
    shortTitle: '표준 매치업',
    tag: '균형 체력',
    description: '기본 1대1 매치업과 헬프 로테이션으로 체력을 아끼며 안정적으로 수비합니다.',
    fatigueLoad: 0,
    color: '#94a3b8',
  },
  {
    id: 'face_guard',
    title: '에이스 전담 페이스 가드 (Face-Guard)',
    shortTitle: '전담 페이스 가드',
    tag: '오프볼 차단',
    description: '최고 외곽 수비수가 상대 에이스를 94피트 밀착 마크해 캐치앤슛·터치를 원천 차단합니다.',
    fatigueLoad: 3,
    color: '#38bdf8',
  },
  {
    id: 'blitz_double',
    title: '하프코트 블리츠 더블팀 (Blitz Trap)',
    shortTitle: '블리츠 더블팀',
    tag: '볼핸들러 압박',
    description: '상대 에이스 픽앤롤 시 2명이 강하게 트랩해 턴오버를 유발하지만 코너 3점·체력 부담이 큽니다.',
    fatigueLoad: 5,
    color: '#e8174b',
  },
  {
    id: 'drop_coverage',
    title: '드롭 커버리지 · 림 보호 (Drop Wall)',
    shortTitle: '드롭 림 보호',
    tag: '골밑 봉쇄',
    description: '빅맨이 페인트존을 지키며 돌파와 앨리웁을 막아내며 체력 소모를 최소화합니다.',
    fatigueLoad: -1,
    color: '#fdb927',
  },
];

export function getPlayoffStarCoverageMeta(
  id: PlayoffStarCoverage | undefined
): PlayoffStarCoverageMeta {
  return PLAYOFF_STAR_COVERAGES.find((c) => c.id === id) ?? PLAYOFF_STAR_COVERAGES[0];
}

export const PLAYOFF_ADJUSTMENTS: PlayoffAdjustmentMeta[] = [
  {
    id: 'balanced_default',
    title: '표준 시리즈 게임플랜 (균형 유지)',
    shortTitle: '표준 균형',
    tag: '기본 전술',
    description: '정규시즌에 완성한 공수 로테이션과 전술 시스템을 안정적으로 유지합니다.',
    bestAgainst: '약점이 뚜렷하지 않은 올라운드 로스터',
    riskNote: '극단적 스페셜리스트 상대 시 맞춤 카운터 효과 없음',
    color: '#94a3b8',
  },
  {
    id: 'double_star',
    title: '상대 에이스 집중 더블팀 (Box-and-1)',
    shortTitle: '에이스 더블팀',
    tag: '핵심 봉쇄',
    description: '상대 1옵션 슈퍼스타에게 하프코트 블리츠·더블팀을 집중해 득점 효율을 급락시킵니다.',
    bestAgainst: 'OVR 90+ 슈퍼스타 원맨팀 / 볼핸들러 의존 구단',
    riskNote: '상대 롤플레이어 외곽 3점 오픈 찬스 허용 위험',
    color: '#e8174b',
  },
  {
    id: 'small_ball_switch',
    title: '스몰볼 스위치 수비 전환 (5-Out)',
    shortTitle: '스몰볼 스위치',
    tag: '스피드·스페이싱',
    description: '5-Out 스페이싱과 전원 스위칭으로 상대 빅맨을 외곽으로 끌어내고 트랜지션을 가속합니다.',
    bestAgainst: '느린 템포 / 드롭 수비 / 트윈타워 구단',
    riskNote: '상대 엘리트 센터의 페인트존·리바운드 지배력에 취약',
    color: '#38bdf8',
  },
  {
    id: 'run_off_3pt',
    title: '외곽 3점 봉쇄 (Run Off 3PT)',
    shortTitle: '외곽 3점 봉쇄',
    tag: '슈터 압박',
    description: '아크 외곽에서 타이트하게 붙어 상대의 3점 슈팅 볼륨과 캐치앤슛 리듬을 차단합니다.',
    bestAgainst: 'Pace & Space / 평균 슈팅 82+ 3점 강팀',
    riskNote: '돌파 허용 시 림 프로텍터 파울 트러블 위험',
    color: '#a855f7',
  },
  {
    id: 'attack_paint',
    title: '페인트존 집중 공략 (Pound the Paint)',
    shortTitle: '페인트 집중 공략',
    tag: '인사이드 압박',
    description: '템포를 낮추고 포스트업·드라이브 앤 킥으로 상대 림과 파울 트러블을 집요하게 공략합니다.',
    bestAgainst: '스몰볼 라인업 / 인테리어 수비가 약한 구단',
    riskNote: '강력한 림 프로텍터 보유 팀 상대로 효율 저하',
    color: '#fdb927',
  },
];

export function getPlayoffAdjustmentMeta(id: PlayoffAdjustmentId | undefined): PlayoffAdjustmentMeta {
  return PLAYOFF_ADJUSTMENTS.find((a) => a.id === id) ?? PLAYOFF_ADJUSTMENTS[0];
}

function getTeamProfileMetrics(team: Team) {
  const core = [...team.players]
    .filter((p) => !p.isTwoWay && (!p.injury || p.injury.gamesOut <= 0))
    .sort((a, b) => b.ovr - a.ovr)
    .slice(0, 8);
  const topStar = core[0];
  const avgSht = core.length > 0 ? core.reduce((s, p) => s + p.ratings.sht, 0) / core.length : 75;
  const bestWingDef = core
    .filter((p) => !p.pos.includes('C'))
    .reduce((m, p) => Math.max(m, p.ratings.def), 74);
  const bestCenterDef = core
    .filter((p) => p.pos.includes('C') || p.pos.includes('PF'))
    .reduce((m, p) => Math.max(m, p.ratings.def), 72);
  const bestCenterOvr = core
    .filter((p) => p.pos.includes('C'))
    .reduce((m, p) => Math.max(m, p.ovr), 72);

  return {
    topStarName: topStar?.name ?? team.abbr,
    topStarOvr: topStar?.ovr ?? 80,
    topStarSht: topStar?.ratings.sht ?? 80,
    avgSht,
    bestWingDef,
    bestCenterDef,
    bestCenterOvr,
    isFast3pt: team.tactics?.offense === 'pace_space' || avgSht >= 81.5,
    isSlowDrop: team.tactics?.defense === 'drop' || team.tactics?.pace === 'slow',
  };
}

/**
 * Computes real match-engine offensive, defensive, and pace modifiers for a team's
 * Playoff Series Tactical Adjustment against a specific opponent (including rock-paper-scissors counters).
 */
export function computeSeriesAdjustmentModifiers(
  team: Team,
  opponent: Team,
  myAdj: PlayoffAdjustmentId | undefined,
  oppAdj: PlayoffAdjustmentId | undefined
): { offDelta: number; defDelta: number; paceDelta: number; matchupNote: string } {
  if (!myAdj || myAdj === 'balanced_default') {
    return { offDelta: 0, defDelta: 0, paceDelta: 0, matchupNote: '표준 게임플랜 유지' };
  }

  const opp = getTeamProfileMetrics(opponent);
  let offDelta = 0;
  let defDelta = 0;
  let paceDelta = 0;
  let matchupNote = '';

  if (myAdj === 'double_star') {
    defDelta += 1.6;
    offDelta -= 0.4;
    if (opp.topStarOvr >= 90) {
      defDelta += 2.1; // Huge counter against superstar-carried offense!
      matchupNote = `${opp.topStarName}(OVR ${opp.topStarOvr}) 봉쇄 대성공!`;
    } else if (opp.avgSht >= 82) {
      defDelta -= 1.0; // Good shooting cast punishes double-team
      matchupNote = `상대 외곽 슈터들이 더블팀 공백을 공략`;
    } else {
      matchupNote = `${opp.topStarName} 집중 견제 적용`;
    }
  } else if (myAdj === 'small_ball_switch') {
    offDelta += 1.8;
    paceDelta += 2.4;
    defDelta += 0.4;
    if (opp.isSlowDrop) {
      offDelta += 1.6;
      matchupNote = `상대 드롭 수비 해체 · 5-Out 스페이싱 대성공!`;
    } else if (opp.bestCenterOvr >= 86) {
      defDelta -= 1.5;
      matchupNote = `상대 엘리트 빅맨에게 리바운드·골밑 열세`;
    } else {
      matchupNote = `스몰볼 스위치 전환으로 스피드 우위 확보`;
    }
  } else if (myAdj === 'run_off_3pt') {
    defDelta += 1.5;
    if (opp.isFast3pt) {
      defDelta += 2.0;
      matchupNote = `상대 3점 슈팅 리듬 완벽 차단!`;
    } else {
      defDelta -= 0.5;
      matchupNote = `외곽 압박 적용 (돌파 공간 주의)`;
    }
  } else if (myAdj === 'attack_paint') {
    offDelta += 1.6;
    paceDelta -= 2.0;
    if (opp.bestCenterDef < 80 || oppAdj === 'small_ball_switch') {
      offDelta += 1.9; // Punishes small ball & weak rim protection!
      matchupNote = `상대 스몰볼·약한 골밑 집중 공략 대성공!`;
    } else if (opp.bestCenterDef >= 88) {
      offDelta -= 1.2;
      matchupNote = `상대 림 프로텍터 수비벽에 페인트 효율 저하`;
    } else {
      matchupNote = `페인트존 파울 유도·인사이드 공략`;
    }
  }

  // Rock-paper-scissors bonus against opponent's active adjustment
  if (myAdj === 'attack_paint' && oppAdj === 'run_off_3pt') offDelta += 0.9;
  if (myAdj === 'run_off_3pt' && oppAdj === 'small_ball_switch') defDelta += 0.9;
  if (myAdj === 'small_ball_switch' && oppAdj === 'double_star') offDelta += 0.8;

  // Team IQ slightly amplifies execution of tactical adjustments
  const avgIq =
    team.players.slice(0, 7).reduce((s, p) => s + p.ratings.iq, 0) /
    Math.max(1, Math.min(7, team.players.length));
  if (avgIq >= 84) {
    offDelta += 0.35;
    defDelta += 0.35;
  }

  return { offDelta, defDelta, paceDelta, matchupNote };
}

/**
 * Phase 35-B: Computes Star-Stopper coverage + Small-Ball Clutch modifiers.
 */
export function computeStarCoverageModifiers(
  team: Team,
  opponent: Team,
  coverage: PlayoffStarCoverage | undefined,
  smallBallClutch = false
): { offDelta: number; defDelta: number; paceDelta: number; fatigueGain: number; note: string } {
  const me = getTeamProfileMetrics(team);
  const opp = getTeamProfileMetrics(opponent);
  let offDelta = 0;
  let defDelta = 0;
  let paceDelta = 0;
  let fatigueGain = 8; // baseline playoff intensity fatigue per game
  let note = '표준 에이스 매치업 수비';

  if (coverage === 'face_guard') {
    fatigueGain += 3;
    if (me.bestWingDef >= 84 && opp.topStarSht >= 83) {
      defDelta += 1.5;
      note = `${opp.topStarName} 페이스 가드 봉쇄 적중 (외곽 터치 급감)`;
    } else if (me.bestWingDef >= 80) {
      defDelta += 0.8;
      note = `${opp.topStarName} 밀착 전담 마크 가동`;
    } else {
      defDelta += 0.2;
      offDelta -= 0.3;
      note = `전담 수비수 부족으로 페이스 가드 효율 제한적`;
    }
  } else if (coverage === 'blitz_double') {
    fatigueGain += 5;
    if (opp.topStarOvr >= 90 && opp.avgSht < 82) {
      defDelta += 1.9;
      offDelta += 0.3; // live-ball turnovers fuel transition
      note = `${opp.topStarName} 블리츠 트랩 대성공! 턴오버·속공 유발`;
    } else if (opp.avgSht >= 83) {
      defDelta -= 0.8;
      note = `상대 외곽 슈팅진에 코너 3점 공백 노출`;
    } else {
      defDelta += 0.9;
      note = `하프코트 블리츠 압박 적용`;
    }
  } else if (coverage === 'drop_coverage') {
    fatigueGain -= 1;
    if (me.bestCenterDef >= 84 && !opp.isFast3pt) {
      defDelta += 1.4;
      note = `드롭 림 보호벽 구축 — 페인트존 실점 대폭 억제`;
    } else if (opp.isFast3pt) {
      defDelta -= 0.9;
      note = `상대 풀업 3점 슈터에게 드롭 수비 공략 위험`;
    } else {
      defDelta += 0.5;
      note = `안정적 드롭 수비로 체력 비축`;
    }
  }

  if (smallBallClutch) {
    fatigueGain += 3;
    paceDelta += 1.8;
    if (me.avgSht >= 79) {
      offDelta += 1.25;
      defDelta -= opp.bestCenterOvr >= 86 ? 0.9 : 0.2;
      note += ' · 클러치 스몰볼 5-Out 가속';
    } else {
      offDelta += 0.4;
      defDelta -= 0.6;
      note += ' · 클러치 스몰볼 전환 (리바운드 리스크)';
    }
  }

  return { offDelta, defDelta, paceDelta, fatigueGain, note };
}

export interface SeriesAdaptationSummary {
  gameNumber: number;
  repetitionStreak: number;
  adaptationDelta: number; // +1.6 for smart switch counter, -1.8 if predictable 3+ streak
  fatiguePenalty: number; // 0..-2.2 based on cumulative series fatigue
  momentumBonus: number; // -1.2..+1.2 based on series momentum
  briefingOffBonus: number;
  briefingDefBonus: number;
  totalOffDelta: number;
  totalDefDelta: number;
  totalPaceDelta: number;
  verdict: string;
}

/**
 * Phase 35-B: Evaluates full 7-game series adaptation (repetition decay vs counter switch,
 * cumulative series fatigue, momentum swing, star coverage, small-ball clutch, and pre-game briefing).
 */
export function computeSeriesAdaptationState(params: {
  series: PlayoffSeries | null;
  myTeam: Team;
  opponent: Team;
  isHighSeed: boolean;
  myAdj: PlayoffAdjustmentId;
  oppAdj: PlayoffAdjustmentId;
  myCoverage: PlayoffStarCoverage;
  mySmallBallClutch: boolean;
}): SeriesAdaptationSummary {
  const {
    series,
    myTeam,
    opponent,
    isHighSeed,
    myAdj,
    oppAdj,
    myCoverage,
    mySmallBallClutch,
  } = params;

  const history = series?.gameHistory ?? [];
  const nextGameNum = history.length + 1;

  // Count consecutive games using the exact same non-default adjustment
  let repetitionStreak = 0;
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const prevAdj = isHighSeed ? history[i].highAdjustment : history[i].lowAdjustment;
    if (prevAdj === myAdj) {
      repetitionStreak += 1;
    } else {
      break;
    }
  }

  const lastEntry = history[history.length - 1];
  const prevOppAdj = lastEntry
    ? isHighSeed
      ? lastEntry.lowAdjustment
      : lastEntry.highAdjustment
    : undefined;
  const prevMyAdj = lastEntry
    ? isHighSeed
      ? lastEntry.highAdjustment
      : lastEntry.lowAdjustment
    : undefined;

  let adaptationDelta = 0;
  let verdict = '시리즈 첫 매치업 — 기본 전술 상성 적용';

  if (history.length > 0) {
    const isDirectCounterToPrevOpp =
      (myAdj === 'attack_paint' && (prevOppAdj === 'run_off_3pt' || prevOppAdj === 'small_ball_switch')) ||
      (myAdj === 'run_off_3pt' && prevOppAdj === 'small_ball_switch') ||
      (myAdj === 'small_ball_switch' && prevOppAdj === 'double_star') ||
      (myAdj === 'double_star' && prevOppAdj === 'attack_paint');

    if (myAdj !== 'balanced_default' && repetitionStreak >= 2) {
      adaptationDelta = -Math.min(2.1, 0.9 * (repetitionStreak - 1));
      verdict = `동일 전술 ${repetitionStreak + 1}경기 연속 고수 — 상대 코칭스태프 패턴 간파 (${adaptationDelta.toFixed(1)})`;
    } else if (prevMyAdj && prevMyAdj !== myAdj && isDirectCounterToPrevOpp) {
      adaptationDelta = 1.6;
      verdict = `직전 경기 상대 전술(${getPlayoffAdjustmentMeta(prevOppAdj).shortTitle}) 맞춤 카운터 전환 성공 (+1.6)`;
    } else if (prevMyAdj && prevMyAdj !== myAdj) {
      adaptationDelta = 0.7;
      verdict = `신선한 전술 변주 적용 (+0.7 적응 보너스)`;
    } else {
      verdict = `시리즈 리듬 유지 중 (${nextGameNum}차전)`;
    }
  }

  const myFatigue = isHighSeed
    ? series?.highSeriesFatigue ?? 0
    : series?.lowSeriesFatigue ?? 0;
  const fatiguePenalty =
    myFatigue >= 70 ? -2.0 : myFatigue >= 50 ? -1.1 : myFatigue >= 35 ? -0.4 : 0;

  const rawMomentum = series?.momentum ?? 0;
  const myMomentum = isHighSeed ? rawMomentum : -rawMomentum;
  const momentumBonus = Number((Math.max(-100, Math.min(100, myMomentum)) / 85).toFixed(2));

  const adjMod = computeSeriesAdjustmentModifiers(myTeam, opponent, myAdj, oppAdj);
  const covMod = computeStarCoverageModifiers(myTeam, opponent, myCoverage, mySmallBallClutch);

  const briefingActive =
    series?.userBriefingBoost && series.userBriefingBoost.gameNumber === nextGameNum;
  const briefingOffBonus = briefingActive ? series!.userBriefingBoost!.offBonus : 0;
  const briefingDefBonus = briefingActive ? series!.userBriefingBoost!.defBonus : 0;

  const totalOffDelta = Number(
    (
      adjMod.offDelta +
      covMod.offDelta +
      adaptationDelta * 0.55 +
      fatiguePenalty * 0.5 +
      momentumBonus * 0.6 +
      briefingOffBonus
    ).toFixed(2)
  );
  const totalDefDelta = Number(
    (
      adjMod.defDelta +
      covMod.defDelta +
      adaptationDelta * 0.45 +
      fatiguePenalty * 0.5 +
      momentumBonus * 0.4 +
      briefingDefBonus
    ).toFixed(2)
  );
  const totalPaceDelta = Number((adjMod.paceDelta + covMod.paceDelta).toFixed(2));

  return {
    gameNumber: nextGameNum,
    repetitionStreak,
    adaptationDelta,
    fatiguePenalty,
    momentumBonus,
    briefingOffBonus,
    briefingDefBonus,
    totalOffDelta,
    totalDefDelta,
    totalPaceDelta,
    verdict,
  };
}

/**
 * Selects a smart adaptive Playoff Series adjustment for an AI coach based on the opponent's profile.
 */
export function chooseAiSeriesAdjustment(aiTeam: Team, opponent: Team): PlayoffAdjustmentId {
  const opp = getTeamProfileMetrics(opponent);
  if (opp.topStarOvr >= 91) return 'double_star';
  if (opp.isFast3pt) return 'run_off_3pt';
  if (opp.bestCenterDef < 79) return 'attack_paint';
  if (opp.isSlowDrop && aiTeam.tactics?.offense !== 'paint_attack') return 'small_ball_switch';
  return 'balanced_default';
}

/**
 * Phase 35-B: Adaptive AI coach adjustment between playoff games — counters user's repeated
 * or winning adjustment rather than sticking statically to Game 1's scheme.
 */
export function chooseAdaptiveAiSeriesAdjustment(
  aiTeam: Team,
  opponent: Team,
  history: PlayoffGameTacticalLogEntry[] | undefined,
  isAiHighSeed: boolean
): { adjustment: PlayoffAdjustmentId; coverage: PlayoffStarCoverage } {
  const baseAdj = chooseAiSeriesAdjustment(aiTeam, opponent);
  const oppProfile = getTeamProfileMetrics(opponent);
  const baseCov: PlayoffStarCoverage =
    oppProfile.topStarOvr >= 91
      ? 'blitz_double'
      : oppProfile.isFast3pt
        ? 'face_guard'
        : 'drop_coverage';

  if (!history || history.length === 0) {
    return { adjustment: baseAdj, coverage: baseCov };
  }

  const last = history[history.length - 1];
  const aiWonLast = last.winnerId === aiTeam.id;
  const oppLastAdj = isAiHighSeed ? last.lowAdjustment : last.highAdjustment;

  // If AI lost last game OR opponent repeated same tactic twice, AI coach actively counters!
  const prevOppAdj =
    history.length >= 2
      ? isAiHighSeed
        ? history[history.length - 2].lowAdjustment
        : history[history.length - 2].highAdjustment
      : null;
  const oppRepeated = prevOppAdj !== null && prevOppAdj === oppLastAdj;

  if (!aiWonLast || oppRepeated) {
    if (oppLastAdj === 'small_ball_switch') {
      return { adjustment: 'attack_paint', coverage: 'drop_coverage' };
    }
    if (oppLastAdj === 'run_off_3pt') {
      return { adjustment: 'attack_paint', coverage: 'balanced' };
    }
    if (oppLastAdj === 'double_star') {
      return { adjustment: 'small_ball_switch', coverage: 'face_guard' };
    }
    if (oppLastAdj === 'attack_paint') {
      return { adjustment: 'double_star', coverage: 'drop_coverage' };
    }
  }

  return { adjustment: baseAdj, coverage: baseCov };
}

export interface SeriesMatchupAnalysis {
  winProbPct: number; // 15..85
  recommendedId: PlayoffAdjustmentId;
  opponentThreatSummary: string;
  activeNote: string;
  adaptationVerdict: string;
  coverageNote: string;
}

export function analyzeSeriesMatchup(
  userTeam: Team,
  opponent: Team,
  userAdj: PlayoffAdjustmentId,
  aiAdj?: PlayoffAdjustmentId,
  opts?: {
    series?: PlayoffSeries | null;
    isUserHighSeed?: boolean;
    userCoverage?: PlayoffStarCoverage;
    userSmallBall?: boolean;
  }
): SeriesMatchupAnalysis {
  const opp = getTeamProfileMetrics(opponent);
  const effectiveAiAdj = aiAdj ?? chooseAiSeriesAdjustment(opponent, userTeam);
  const userCoverage = opts?.userCoverage ?? 'balanced';
  const userSmallBall = opts?.userSmallBall ?? false;
  const myMod = computeSeriesAdjustmentModifiers(userTeam, opponent, userAdj, effectiveAiAdj);
  const oppMod = computeSeriesAdjustmentModifiers(opponent, userTeam, effectiveAiAdj, userAdj);
  const covMod = computeStarCoverageModifiers(userTeam, opponent, userCoverage, userSmallBall);

  const adapt = computeSeriesAdaptationState({
    series: opts?.series ?? null,
    myTeam: userTeam,
    opponent,
    isHighSeed: opts?.isUserHighSeed ?? true,
    myAdj: userAdj,
    oppAdj: effectiveAiAdj,
    myCoverage: userCoverage,
    mySmallBallClutch: userSmallBall,
  });

  const ovrEdge = (userTeam.teamOvr - opponent.teamOvr) * 3.1;
  const tacEdge =
    (adapt.totalOffDelta + adapt.totalDefDelta - (oppMod.offDelta + oppMod.defDelta)) * 2.4;
  const winProbPct = Number(Math.max(18, Math.min(86, 50 + ovrEdge + tacEdge)).toFixed(1));

  const recommendedId = chooseAiSeriesAdjustment(userTeam, opponent);

  const threats: string[] = [];
  if (opp.topStarOvr >= 89) threats.push(`에이스 ${opp.topStarName} (OVR ${opp.topStarOvr})`);
  if (opp.isFast3pt) threats.push(`외곽 슈팅 화력 (평균 SHT ${opp.avgSht.toFixed(1)})`);
  if (opp.bestCenterOvr >= 84) threats.push(`골밑 빅맨 지배력 (C OVR ${opp.bestCenterOvr})`);
  if (threats.length === 0) threats.push(`균형 잡힌 팀 전력 (팀 OVR ${opponent.teamOvr})`);

  return {
    winProbPct,
    recommendedId,
    opponentThreatSummary: threats.join(' · '),
    activeNote: myMod.matchupNote,
    adaptationVerdict: adapt.verdict,
    coverageNote: covMod.note,
  };
}

