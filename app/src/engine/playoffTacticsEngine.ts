import type { PlayoffAdjustmentId, Team } from '../types/game';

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
  const bestCenterDef = core
    .filter((p) => p.pos.includes('C') || p.pos.includes('PF'))
    .reduce((m, p) => Math.max(m, p.ratings.def), 72);
  const bestCenterOvr = core
    .filter((p) => p.pos.includes('C'))
    .reduce((m, p) => Math.max(m, p.ovr), 72);

  return {
    topStarName: topStar?.name ?? team.abbr,
    topStarOvr: topStar?.ovr ?? 80,
    avgSht,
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

export interface SeriesMatchupAnalysis {
  winProbPct: number; // 15..85
  recommendedId: PlayoffAdjustmentId;
  opponentThreatSummary: string;
  activeNote: string;
}

export function analyzeSeriesMatchup(
  userTeam: Team,
  opponent: Team,
  userAdj: PlayoffAdjustmentId,
  aiAdj?: PlayoffAdjustmentId
): SeriesMatchupAnalysis {
  const opp = getTeamProfileMetrics(opponent);
  const effectiveAiAdj = aiAdj ?? chooseAiSeriesAdjustment(opponent, userTeam);
  const myMod = computeSeriesAdjustmentModifiers(userTeam, opponent, userAdj, effectiveAiAdj);
  const oppMod = computeSeriesAdjustmentModifiers(opponent, userTeam, effectiveAiAdj, userAdj);

  const ovrEdge = (userTeam.teamOvr - opponent.teamOvr) * 3.1;
  const tacEdge = (myMod.offDelta + myMod.defDelta - (oppMod.offDelta + oppMod.defDelta)) * 2.6;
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
  };
}
