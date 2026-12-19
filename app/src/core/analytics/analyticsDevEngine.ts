import type {
  ActivityLog,
  DevelopmentState,
  Player,
  PlayerAdvancedStatEntry,
  PlayerRatings,
  PlayerSeasonStats,
  PowerRankingSnapshot,
  ScheduledGame,
  Team,
  TeamPowerRankingEntry,
  TrainingFocus,
  TrainingSlot,
} from '../../types/game';
import { computeTeamOvr } from '../../utils/format';
import { aggregateMasterRatings, ensurePlayer2KProfile, evaluateBadges } from '../match/badgeEngine';
import { computeTeamStaffSynergy } from '../cba/frontOfficeEngine';
import { diffDaysIso } from '../ai/narrativeEngine';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/** Real 2026-27 NBA G-League affiliates for all 30 franchises (§19) */
export const G_LEAGUE_AFFILIATES: Record<string, string> = {
  ATL: 'College Park Skyhawks',
  BOS: 'Maine Celtics',
  BKN: 'Long Island Nets',
  CHA: 'Greensboro Swarm',
  CHI: 'Windy City Bulls',
  CLE: 'Cleveland Charge',
  DAL: 'Texas Legends',
  DEN: 'Grand Rapids Gold',
  DET: 'Motor City Cruise',
  GSW: 'Santa Cruz Warriors',
  HOU: 'Rio Grande Valley Vipers',
  IND: 'Indiana Mad Ants',
  LAC: 'San Diego Clippers',
  LAL: 'South Bay Lakers',
  MEM: 'Memphis Hustle',
  MIA: 'Sioux Falls Skyforce',
  MIL: 'Wisconsin Herd',
  MIN: 'Iowa Wolves',
  NOP: 'Birmingham Squadron',
  NYK: 'Westchester Knicks',
  OKC: 'Oklahoma City Blue',
  ORL: 'Osceola Magic',
  PHI: 'Delaware Blue Coats',
  PHX: 'Valley Suns',
  POR: 'Rip City Remix',
  SAC: 'Stockton Kings',
  SAS: 'Austin Spurs',
  TOR: 'Raptors 905',
  UTA: 'Salt Lake City Stars',
  WAS: 'Capital City Go-Go',
};

export function getGLeagueAffiliateName(teamAbbr: string): string {
  return G_LEAGUE_AFFILIATES[teamAbbr.toUpperCase()] ?? `${teamAbbr} G-League`;
}

export interface TrainingFocusMeta {
  id: TrainingFocus;
  label: string;
  shortLabel: string;
  primaryKey: keyof PlayerRatings;
  secondaryKey: keyof PlayerRatings;
  primaryDelta: number;
  secondaryDelta: number;
  desc: string;
  color: string;
}

export const TRAINING_FOCUS_META: Record<TrainingFocus, TrainingFocusMeta> = {
  shooting: {
    id: 'shooting',
    label: '슈팅 & 스페이싱 집중',
    shortLabel: '슈팅',
    primaryKey: 'sht',
    secondaryKey: 'off',
    primaryDelta: 2,
    secondaryDelta: 1,
    desc: '캐치앤슛·풀업 3점 효율 강화 (SHT +2 · OFF +1)',
    color: '#fdb927',
  },
  defense: {
    id: 'defense',
    label: '수비 로테이션 & 림 프로텍션',
    shortLabel: '수비',
    primaryKey: 'def',
    secondaryKey: 'ath',
    primaryDelta: 2,
    secondaryDelta: 1,
    desc: '1:1 대인 수비·헬프 타이밍 강화 (DEF +2 · ATH +1)',
    color: '#4ade80',
  },
  playmaking: {
    id: 'playmaking',
    label: '플레이메이킹 & 픽앤롤 리딩',
    shortLabel: '패스',
    primaryKey: 'ply',
    secondaryKey: 'iq',
    primaryDelta: 2,
    secondaryDelta: 1,
    desc: '볼핸들링·패스 시야 향상 (PLY +2 · IQ +1)',
    color: '#38bdf8',
  },
  athleticism: {
    id: 'athleticism',
    label: '피지컬 & 폭발력 컨디셔닝',
    shortLabel: '피지컬',
    primaryKey: 'ath',
    secondaryKey: 'def',
    primaryDelta: 2,
    secondaryDelta: 1,
    desc: '속공 스피드·리바운드 경합력 강화 (ATH +2 · DEF +1)',
    color: '#fb923c',
  },
  iq_offense: {
    id: 'iq_offense',
    label: '공격 BQ & 클러치 전술 이해',
    shortLabel: '전술 BQ',
    primaryKey: 'iq',
    secondaryKey: 'off',
    primaryDelta: 2,
    secondaryDelta: 1,
    desc: '오프볼 움직임·득점 효율 개선 (IQ +2 · OFF +1)',
    color: '#a78bfa',
  },
};

export const TRAINING_FOCUS_LIST: TrainingFocusMeta[] = [
  TRAINING_FOCUS_META.shooting,
  TRAINING_FOCUS_META.defense,
  TRAINING_FOCUS_META.playmaking,
  TRAINING_FOCUS_META.athleticism,
  TRAINING_FOCUS_META.iq_offense,
];

function createEmptyTrainingSlots(): TrainingSlot[] {
  return [
    { slotIndex: 0, playerId: null, focus: 'shooting', progress: 0, completedCount: 0, assignedDate: null },
    { slotIndex: 1, playerId: null, focus: 'defense', progress: 0, completedCount: 0, assignedDate: null },
    { slotIndex: 2, playerId: null, focus: 'playmaking', progress: 0, completedCount: 0, assignedDate: null },
  ];
}

export function createInitialDevelopmentState(
  team: Team,
  allTeams: Team[],
  schedule: ScheduledGame[],
  currentDate: string,
  prev?: DevelopmentState | null
): DevelopmentState {
  const initialRankings = computeLeaguePowerRankings(allTeams, schedule, null);
  const rankMap: Record<string, number> = {};
  for (const r of initialRankings) {
    rankMap[r.teamId] = r.rank;
  }

  // Auto-suggest top 3 young prospects (age <= 25) into training slots on fresh team start
  const slots = createEmptyTrainingSlots();
  const candidates = [...team.players]
    .filter((p) => p.age <= 25)
    .sort((a, b) => Number(a.isTwoWay) - Number(b.isTwoWay) || b.ovr - a.ovr);

  const defaultFocuses: TrainingFocus[] = ['shooting', 'defense', 'playmaking'];
  for (let i = 0; i < 3; i++) {
    const c = candidates[i];
    if (c) {
      slots[i] = {
        slotIndex: i as 0 | 1 | 2,
        playerId: c.id,
        focus: defaultFocuses[i],
        progress: 12 + i * 6,
        completedCount: 0,
        assignedDate: currentDate,
      };
    }
  }

  return {
    affiliateName: getGLeagueAffiliateName(team.abbr),
    trainingSlots: slots,
    prevPowerRanks: { date: currentDate, ranks: rankMap },
    lastProgressDate: currentDate,
    totalBreakthroughs: prev?.totalBreakthroughs ?? 0,
    recentBreakthroughs: prev?.recentBreakthroughs.slice(0, 10) ?? [],
  };
}

/**
 * Computes NBA Power Rankings & Team 2nd-Tier Ratings (ORtg, DRtg, NetRtg, MOV, Pace, SOS, Power Score)
 * per Rules §88-A/B/C. Gracefully projects preseason rankings when 0 regular-season games are played.
 */
export function computeLeaguePowerRankings(
  teams: Team[],
  schedule: ScheduledGame[],
  prevSnapshot: PowerRankingSnapshot | null
): TeamPowerRankingEntry[] {
  const winPctMap = new Map<string, number>();
  for (const t of teams) {
    const gp = t.wins + t.losses;
    winPctMap.set(t.id, gp > 0 ? t.wins / gp : clamp(0.5 + (t.teamOvr - 78) * 0.032, 0.22, 0.78));
  }

  // Compute Strength of Schedule (SOS) from regular-season played or upcoming opponents
  const sosMap = new Map<string, number>();
  for (const t of teams) {
    const teamRegGames = schedule.filter(
      (g) => !g.isPreseason && (g.homeTeamId === t.id || g.awayTeamId === t.id)
    );
    const playedGames = teamRegGames.filter((g) => g.played);
    const sample = playedGames.length >= 3 ? playedGames : teamRegGames.slice(0, 20);
    if (sample.length === 0) {
      sosMap.set(t.id, 50.0);
    } else {
      const oppWinSum = sample.reduce((sum, g) => {
        const oppId = g.homeTeamId === t.id ? g.awayTeamId : g.homeTeamId;
        return sum + (winPctMap.get(oppId) ?? 0.5);
      }, 0);
      sosMap.set(t.id, round1((oppWinSum / sample.length) * 100));
    }
  }

  const rawEntries = teams.map((t) => {
    const gp = t.wins + t.losses;
    const isProjected = gp === 0;
    const winPct = gp > 0 ? t.wins / gp : winPctMap.get(t.id) ?? 0.5;

    // Pace based on team tactics & coach style (NBA average ~99.2)
    let basePace = 99.0;
    if (t.tactics?.pace === 'fast') basePace += 3.2;
    else if (t.tactics?.pace === 'slow') basePace -= 3.1;
    if (t.tactics?.offense === 'pace_space') basePace += 1.6;
    if (t.coach.archetype === 'Offensive Guru') basePace += 1.2;
    if (t.coach.archetype === 'Defensive Mastermind') basePace -= 1.3;
    // Slight deterministic team variance from teamOvr/points
    const avgPtsPerGame = gp > 0 ? t.pointsFor / gp : 109 + (t.teamOvr - 76) * 1.15;
    const avgOppPerGame = gp > 0 ? t.pointsAgainst / gp : 111 - (t.teamOvr - 76) * 0.95;
    const pace = round1(
      clamp(
        gp > 0 ? basePace + ((avgPtsPerGame + avgOppPerGame) - 224) * 0.14 : basePace,
        93.5,
        106.5
      )
    );

    const ortg = round1(clamp((avgPtsPerGame / pace) * 100, 96, 132));
    const drtg = round1(clamp((avgOppPerGame / pace) * 100, 96, 132));
    const netRtg = round1(ortg - drtg);
    const mov = round1(avgPtsPerGame - avgOppPerGame);

    const sos = sosMap.get(t.id) ?? 50.0;
    const sosLabel: TeamPowerRankingEntry['sosLabel'] =
      sos >= 52.0 ? '어려움' : sos <= 48.0 ? '쉬움' : '보통';

    const last10 = t.last10 ?? [];
    const last10Wins = last10.filter((x) => x === 'W').length;
    const last10Losses = last10.filter((x) => x === 'L').length;
    const last10WinPct = last10.length > 0 ? last10Wins / last10.length : winPct;

    // Clutch / momentum proxy (win% + streak + team chemistry synergy)
    const chemBonus = ((t.chemistry ?? 74) - 70) * 0.12;
    const clutchFormScore = clamp(winPct * 100 + clamp(t.streak * 2.5, -10, 10) + chemBonus, 15, 98);

    // Rules §88-C composite power ranking score normalized around 50..100
    const powerScore = isProjected
      ? round1(50 + (t.teamOvr - 75) * 4.2 + netRtg * 1.1 + chemBonus)
      : round1(
          50 +
            netRtg * 2.1 * 0.4 +
            mov * 2.0 * 0.2 +
            (sos - 50) * 1.5 * 0.15 +
            (last10WinPct - 0.5) * 60 * 0.15 +
            (clutchFormScore - 50) * 0.5 * 0.1 +
            (winPct - 0.5) * 32
        );

    return {
      team: t,
      wins: t.wins,
      losses: t.losses,
      winPct,
      last10Wins,
      last10Losses,
      ortg,
      drtg,
      netRtg,
      mov,
      pace,
      sos,
      sosLabel,
      powerScore,
      isProjected,
    };
  });

  rawEntries.sort(
    (a, b) =>
      b.powerScore - a.powerScore ||
      b.netRtg - a.netRtg ||
      b.winPct - a.winPct ||
      b.team.teamOvr - a.team.teamOvr
  );

  return rawEntries.map((entry, idx) => {
    const rank = idx + 1;
    const prevRank = prevSnapshot?.ranks[entry.team.id] ?? rank;
    const delta = prevRank - rank; // positive = climbed up
    const tierLabel: TeamPowerRankingEntry['tierLabel'] =
      rank <= 6
        ? '우승 후보'
        : rank <= 14
          ? '플레이오프 강호'
          : rank <= 22
            ? '플레이인 경쟁'
            : '리빌딩';

    return {
      rank,
      prevRank,
      delta,
      teamId: entry.team.id,
      abbr: entry.team.abbr,
      name: entry.team.name,
      conference: entry.team.conference,
      colors: entry.team.colors,
      wins: entry.wins,
      losses: entry.losses,
      winPct: entry.winPct,
      last10Wins: entry.last10Wins,
      last10Losses: entry.last10Losses,
      streak: entry.team.streak,
      teamOvr: entry.team.teamOvr,
      ortg: entry.ortg,
      drtg: entry.drtg,
      netRtg: entry.netRtg,
      mov: entry.mov,
      pace: entry.pace,
      sos: entry.sos,
      sosLabel: entry.sosLabel,
      powerScore: entry.powerScore,
      tierLabel,
      isProjected: entry.isProjected,
    };
  });
}

/**
 * Computes NBA 2nd-tier advanced statistics (eFG%, TS%, PER, USG%, GameScore) for a single player (§32).
 */
export function computeSinglePlayerAdvancedStats(
  stat: PlayerSeasonStats,
  player?: Player
): PlayerAdvancedStatEntry {
  const gp = Math.max(1, stat.gp);
  const mpg = round1(stat.min / gp);
  const ppg = round1(stat.pts / gp);
  const rpg = round1(stat.reb / gp);
  const apg = round1(stat.ast / gp);
  const spg = round1(stat.stl / gp);
  const bpg = round1(stat.blk / gp);

  // Free throw fallback for older saves without explicit ftm/fta
  const ftm = stat.ftm ?? Math.max(0, stat.pts - 2 * (stat.fgm - stat.tpm) - 3 * stat.tpm);
  const fta = stat.fta ?? Math.round(ftm / 0.78);

  const fgPct = stat.fga > 0 ? round1((stat.fgm / stat.fga) * 100) : 0;
  const tpPct = stat.tpa > 0 ? round1((stat.tpm / stat.tpa) * 100) : 0;
  const efgPct = stat.fga > 0 ? round1(((stat.fgm + 0.5 * stat.tpm) / stat.fga) * 100) : 0;

  const tsDenom = 2 * (stat.fga + 0.44 * fta);
  const tsPct = tsDenom > 0 ? round1((stat.pts / tsDenom) * 100) : 0;

  // Phase 32: 정밀 박스스코어 누적 TOV/PF/+/-/선발 반영 (레거시 세이브는 비례 추정 폴백)
  const hasRealTov = stat.tov !== undefined;
  const hasRealPf = stat.pf !== undefined;
  const tpg = round1(hasRealTov ? (stat.tov ?? 0) / gp : Math.max(0.4, ppg * 0.085 + apg * 0.24));
  const fpg = round1(hasRealPf ? (stat.pf ?? 0) / gp : 1.9 + (bpg > 1.2 ? 0.6 : 0));
  const plusMinusAvg = round1(stat.plusMinus !== undefined ? stat.plusMinus / gp : 0);
  const astToTov = round1(tpg > 0.05 ? apg / tpg : apg > 0 ? apg * 2 : 0);
  const starts = stat.starts ?? 0;

  const fgaPg = stat.fga / gp;
  const fgmPg = stat.fgm / gp;
  const ftaPg = fta / gp;
  const ftmPg = ftm / gp;
  const orebPg = rpg * 0.22;
  const drebPg = rpg * 0.78;

  // Hollinger GameScore
  const gameScore = round1(
    ppg +
      0.4 * fgmPg -
      0.7 * fgaPg -
      0.4 * (ftaPg - ftmPg) +
      0.7 * orebPg +
      0.3 * drebPg +
      spg +
      0.7 * apg +
      0.7 * bpg -
      0.4 * fpg -
      tpg
  );

  // League-normalized PER approximation (NBA average = 15.0, MVP caliber = 26..33)
  const rawPerMin =
    mpg > 0
      ? (ppg * 0.86 +
          rpg * 0.56 +
          apg * 0.76 +
          spg * 1.35 +
          bpg * 1.15 -
          (fgaPg - fgmPg) * 0.46 -
          (ftaPg - ftmPg) * 0.24 -
          tpg * 0.78) /
        Math.max(8, mpg)
      : 0;
  const per = round1(clamp(rawPerMin * 33.5, 4.0, 38.5));

  // Usage Rate % estimate (possessions used per 48 min scaled against ~99 team possessions)
  const usedPossPg = fgaPg + 0.44 * ftaPg + tpg;
  const usgPct =
    mpg > 0 ? round1(clamp((usedPossPg / Math.max(8, mpg)) * 48 * (100 / 99.5) * 0.92, 8.0, 41.0)) : 0;

  return {
    playerId: stat.playerId,
    name: stat.name,
    teamId: stat.teamId,
    pos: stat.pos,
    age: player?.age ?? 25,
    ovr: player?.ovr ?? 78,
    gp: stat.gp,
    mpg,
    ppg,
    rpg,
    apg,
    spg,
    bpg,
    fgPct,
    tpPct,
    efgPct,
    tsPct,
    per,
    usgPct,
    gameScore,
    tpg,
    fpg,
    plusMinusAvg,
    astToTov,
    starts,
  };
}

/**
 * Computes league-wide 2nd-tier advanced stats for all qualifying players (§32).
 */
export function computePlayerAdvancedStats(
  teams: Team[],
  playerStats: Record<string, PlayerSeasonStats>,
  minGames = 1
): PlayerAdvancedStatEntry[] {
  const playerMap = new Map<string, Player>();
  for (const t of teams) {
    for (const p of t.players) {
      playerMap.set(p.id, p);
    }
  }

  const rows: PlayerAdvancedStatEntry[] = [];
  for (const stat of Object.values(playerStats)) {
    if (stat.gp < minGames || stat.min <= 0) continue;
    rows.push(computeSinglePlayerAdvancedStats(stat, playerMap.get(stat.playerId)));
  }

  rows.sort((a, b) => b.per - a.per || b.tsPct - a.tsPct || b.ppg - a.ppg);
  return rows;
}

/**
 * Returns post-recall NBA adaptation rating multiplier (§33):
 * 3 games left -> 0.85 (-15%), 2 left -> 0.90 (-10%), 1 left -> 0.95 (-5%), 0 -> 1.00.
 */
export function getGLeagueAdaptationMultiplier(player: Player): number {
  const left = player.gLeagueAdaptationGames ?? 0;
  if (left >= 3) return 0.85;
  if (left === 2) return 0.9;
  if (left === 1) return 0.95;
  return 1.0;
}

/**
 * Validates whether a player can be sent down to the franchise's G-League affiliate (§19 / §33).
 */
export function canAssignToGLeague(
  team: Team,
  player: Player
): { allowed: boolean; reason?: string } {
  if (player.gLeagueAssigned) {
    return { allowed: false, reason: '이미 G-리그에 파견되어 있습니다.' };
  }
  if (player.injury && player.injury.gamesOut > 3) {
    return { allowed: false, reason: '장기 부상자는 재활 완료 후 파견할 수 있습니다.' };
  }
  const activeCount = team.players.filter(
    (p) => !p.gLeagueAssigned && (!p.injury || p.injury.gamesOut <= 0)
  ).length;
  if (activeCount <= 10 && !player.isTwoWay) {
    return { allowed: false, reason: '1군 활성 로스터는 최소 10명 이상 유지해야 합니다.' };
  }
  if (!player.isTwoWay && player.age > 24 && player.ovr >= 78) {
    return {
      allowed: false,
      reason: '만 25세 이상 주력 베테랑(OVR 78+)은 CBA 규정상 동의 없이 G-리그 파견이 불가합니다.',
    };
  }
  return { allowed: true };
}

export function assignPlayerToGLeague(
  team: Team,
  playerId: string
): { team: Team; error?: string; playerName?: string } {
  const nextTeam = structuredClone(team);
  const pl = nextTeam.players.find((p) => p.id === playerId);
  if (!pl) return { team, error: '선수를 찾을 수 없습니다.' };

  const check = canAssignToGLeague(nextTeam, pl);
  if (!check.allowed) return { team, error: check.reason };

  pl.gLeagueAssigned = true;
  pl.gLeagueAdaptationGames = 0;
  if (!pl.gLeagueStats) {
    pl.gLeagueStats = { gp: 0, ppg: 0, rpg: 0, apg: 0, fgPct: 0, nbaAdjPpg: 0 };
  }
  // Remove from custom starterIds if somehow present
  if (nextTeam.starterIds?.includes(pl.id)) {
    nextTeam.starterIds = nextTeam.starterIds.filter((id) => id !== pl.id);
  }
  return { team: nextTeam, playerName: pl.name };
}

export function recallPlayerFromGLeague(
  team: Team,
  playerId: string
): { team: Team; error?: string; playerName?: string } {
  const nextTeam = structuredClone(team);
  const pl = nextTeam.players.find((p) => p.id === playerId);
  if (!pl) return { team, error: '선수를 찾을 수 없습니다.' };
  if (!pl.gLeagueAssigned) return { team, error: '이미 1군 로스터에 합류해 있습니다.' };

  pl.gLeagueAssigned = false;
  // Rules §33: 3-game NBA adaptation penalty upon call-up (-15% / -10% / -5%)
  pl.gLeagueAdaptationGames = 3;
  return { team: nextTeam, playerName: pl.name };
}

export function assignTrainingSlot(
  dev: DevelopmentState,
  slotIndex: 0 | 1 | 2,
  playerId: string,
  focus: TrainingFocus,
  currentDate: string
): { development: DevelopmentState; error?: string } {
  const next = structuredClone(dev);
  // Prevent same player from occupying two slots at once
  const existingIdx = next.trainingSlots.findIndex(
    (s) => s.playerId === playerId && s.slotIndex !== slotIndex
  );
  if (existingIdx >= 0) {
    return { development: dev, error: '해당 선수는 이미 다른 집중 훈련 슬롯에 배정되어 있습니다.' };
  }
  const slot = next.trainingSlots.find((s) => s.slotIndex === slotIndex);
  if (!slot) return { development: dev, error: '유효하지 않은 훈련 슬롯입니다.' };

  const keepProgress = slot.playerId === playerId && slot.focus === focus;
  slot.playerId = playerId;
  slot.focus = focus;
  if (!keepProgress) {
    slot.progress = 0;
    slot.assignedDate = currentDate;
  }
  return { development: next };
}

export function clearTrainingSlot(dev: DevelopmentState, slotIndex: 0 | 1 | 2): DevelopmentState {
  const next = structuredClone(dev);
  const slot = next.trainingSlots.find((s) => s.slotIndex === slotIndex);
  if (slot) {
    slot.playerId = null;
    slot.progress = 0;
    slot.assignedDate = null;
  }
  return next;
}

/**
 * Computes the realistic maximum OVR gain a player can earn from in-season focused training slots
 * within a single NBA season, preventing veteran/superstar OVR farming exploits.
 */
export function getSeasonTrainingOvrCap(player: Pick<Player, 'age' | 'ovr'>): number {
  if (player.ovr >= 90 || player.age >= 26) return 0;
  if (player.ovr >= 85) return 1;
  if (player.age <= 22) return 2;
  return 1;
}

/**
 * Advances G-League game stats (with 0.6x G-League Adj. §33), individual training progress (§56),
 * post-recall adaptation countdown, and weekly Power Ranking snapshots during simulation.
 */
export function advanceDevelopmentProgress(params: {
  team: Team;
  allTeams: Team[];
  prevTeams?: Team[];
  schedule: ScheduledGame[];
  development: DevelopmentState;
  prevDate: string;
  currentDate: string;
  userGamesSimulated: number;
  newLogs: ActivityLog[];
  trainingFacilityLevel?: number;
}): {
  team: Team;
  development: DevelopmentState;
  breakthroughCount: number;
} {
  const nextTeam = structuredClone(params.team);
  const nextDev = structuredClone(params.development);
  const daysElapsed = Math.max(0, diffDaysIso(params.prevDate, params.currentDate));
  if (daysElapsed === 0 && params.userGamesSimulated === 0) {
    return { team: nextTeam, development: nextDev, breakthroughCount: 0 };
  }

  // 1. Decrement G-League call-up NBA adaptation games (§33) when user team plays
  if (params.userGamesSimulated > 0) {
    for (const pl of nextTeam.players) {
      if (!pl.gLeagueAssigned && (pl.gLeagueAdaptationGames ?? 0) > 0) {
        pl.gLeagueAdaptationGames = Math.max(0, (pl.gLeagueAdaptationGames ?? 0) - params.userGamesSimulated);
      }
    }
  }

  // 2. Simulate G-League affiliate games for assigned players (~1 game per 2.5 days)
  const gGames = Math.floor(daysElapsed / 2.5);
  if (gGames > 0) {
    for (const pl of nextTeam.players) {
      if (!pl.gLeagueAssigned) continue;
      const prev = pl.gLeagueStats ?? { gp: 0, ppg: 0, rpg: 0, apg: 0, fgPct: 0, nbaAdjPpg: 0 };
      const addedGp = Math.min(gGames, 4);
      const basePpg = clamp(12 + (pl.ovr - 70) * 1.15 + (pl.ratings.off - 70) * 0.25, 9.5, 29.5);
      const baseRpg = clamp(
        pl.pos.includes('C') ? 8.8 : pl.pos.includes('F') ? 6.4 : 4.1,
        2.5,
        12.5
      ) + (pl.ratings.ath - 74) * 0.08;
      const baseApg = clamp(
        pl.pos.includes('PG') ? 6.8 : pl.pos.includes('G') ? 4.4 : 2.6,
        1.2,
        10.5
      ) + (pl.ratings.ply - 74) * 0.1;
      const baseFg = clamp(44.5 + (pl.ratings.sht - 72) * 0.32, 39.5, 58.5);

      const newGp = prev.gp + addedGp;
      const blendedPpg = round1((prev.ppg * prev.gp + basePpg * addedGp) / newGp);
      const blendedRpg = round1((prev.rpg * prev.gp + baseRpg * addedGp) / newGp);
      const blendedApg = round1((prev.apg * prev.gp + baseApg * addedGp) / newGp);
      const blendedFg = round1((prev.fgPct * prev.gp + baseFg * addedGp) / newGp);

      pl.gLeagueStats = {
        gp: newGp,
        ppg: blendedPpg,
        rpg: blendedRpg,
        apg: blendedApg,
        fgPct: blendedFg,
        nbaAdjPpg: round1(blendedPpg * 0.6), // §33 0.6x G-League reality adjustment
      };
    }
  }

  // 3. Advance Individual Focused Training Slots (§56 + Phase 12C Training Facility Synergy)
  const staffSyn = computeTeamStaffSynergy(nextTeam);
  const devCoachFactor = 1 + staffSyn.devBonus * 0.12; // player_dev staff accelerates training!
  const facilityLevel = params.trainingFacilityLevel ?? 2;
  const facilitySpeedFactor = Math.max(0.88, 1 + (facilityLevel - 2) * 0.08);
  let breakthroughCount = 0;

  for (const slot of nextDev.trainingSlots) {
    if (!slot.playerId) continue;
    const pl = nextTeam.players.find((p) => p.id === slot.playerId);
    if (!pl) {
      slot.playerId = null;
      slot.progress = 0;
      continue;
    }
    if (pl.injury && pl.injury.gamesOut > 5) continue;

    // Age growth speed multiplier: <=22 fast (1.35x), 23..26 normal (1.05x), 27..30 slow (0.75x), 31+ vet (0.45x)
    // Phase 19 Rule: G-League gives ZERO training speed bonus (1.00x); it only prevents 1st-team bench DNP rust.
    const ageMult = pl.age <= 22 ? 1.35 : pl.age <= 26 ? 1.05 : pl.age <= 30 ? 0.75 : 0.45;
    const gLeagueMult = 1.0;
    const gain = Math.round(daysElapsed * 2.15 * ageMult * devCoachFactor * facilitySpeedFactor * gLeagueMult);
    slot.progress = clamp(slot.progress + Math.max(1, gain), 0, 100);

    if (slot.progress >= 100) {
      const meta = TRAINING_FOCUS_META[slot.focus];
      const beforeOvr = pl.ovr;
      const effPrimary = pl.age <= 27 ? meta.primaryDelta : 1;
      const effSecondary = pl.age <= 27 ? meta.secondaryDelta : Math.min(1, meta.secondaryDelta);

      if (pl.subRatings) {
        const sr = { ...pl.subRatings };
        const bump = (k: keyof typeof sr, d: number) => {
          sr[k] = clamp(sr[k] + d, 28, 99);
        };
        if (slot.focus === 'shooting') {
          bump('threePoint', effPrimary);
          bump('midRange', effPrimary);
          bump('offDribbleShot', effSecondary);
          bump('freeThrow', 1);
        } else if (slot.focus === 'defense') {
          bump('perimeterDef', effPrimary);
          bump('helpDefIQ', effPrimary);
          bump('interiorDef', effSecondary);
          bump('steal', 1);
        } else if (slot.focus === 'playmaking') {
          bump('passAccuracy', effPrimary);
          bump('passVision', effPrimary);
          bump('ballHandle', effSecondary);
          bump('passIQ', 1);
        } else if (slot.focus === 'athleticism') {
          bump('speed', effSecondary);
          bump('agility', effPrimary);
          bump('vertical', effSecondary);
          bump('stamina', effPrimary);
          bump('hustle', 1);
        } else {
          bump('shotIQ', effPrimary);
          bump('closeShot', effPrimary);
          bump('postControl', effSecondary);
          bump('drawFoul', 1);
        }
        pl.subRatings = sr;
        const agg = aggregateMasterRatings(sr);
        pl.ratings = {
          off: Math.max(agg.off, clamp(pl.ratings.off + (meta.primaryKey === 'off' ? effPrimary : meta.secondaryKey === 'off' ? effSecondary : 0), 50, 99)),
          def: Math.max(agg.def, clamp(pl.ratings.def + (meta.primaryKey === 'def' ? effPrimary : meta.secondaryKey === 'def' ? effSecondary : 0), 50, 99)),
          sht: Math.max(agg.sht, clamp(pl.ratings.sht + (meta.primaryKey === 'sht' ? effPrimary : meta.secondaryKey === 'sht' ? effSecondary : 0), 50, 99)),
          ply: Math.max(agg.ply, clamp(pl.ratings.ply + (meta.primaryKey === 'ply' ? effPrimary : meta.secondaryKey === 'ply' ? effSecondary : 0), 50, 99)),
          ath: Math.max(agg.ath, clamp(pl.ratings.ath + (meta.primaryKey === 'ath' ? effPrimary : meta.secondaryKey === 'ath' ? effSecondary : 0), 45, 99)),
          iq: Math.max(agg.iq, clamp(pl.ratings.iq + (meta.primaryKey === 'iq' ? effPrimary : meta.secondaryKey === 'iq' ? effSecondary : 0), 50, 99)),
        };
        const { hiddenProfile } = ensurePlayer2KProfile(pl);
        pl.badges = evaluateBadges(sr, hiddenProfile.tendencies, hiddenProfile, pl.pos);
      } else {
        pl.ratings[meta.primaryKey] = clamp(pl.ratings[meta.primaryKey] + effPrimary, 50, 99);
        pl.ratings[meta.secondaryKey] = clamp(pl.ratings[meta.secondaryKey] + effSecondary, 50, 99);
      }

      const annualOvrCap = getSeasonTrainingOvrCap(pl);
      const currentSeasonGains = pl.seasonTrainingOvrGains ?? 0;
      const canRaiseOvr = currentSeasonGains < annualOvrCap && pl.ovr < 97;
      if (canRaiseOvr) {
        pl.ovr = clamp(pl.ovr + 1, 60, 98);
        pl.seasonTrainingOvrGains = currentSeasonGains + 1;
      }

      slot.progress = 0;
      slot.completedCount += 1;
      nextDev.totalBreakthroughs += 1;
      breakthroughCount += 1;

      const ovrNote =
        pl.ovr > beforeOvr
          ? `, OVR ${beforeOvr}→${pl.ovr} (시즌 훈련 +${pl.seasonTrainingOvrGains}/${annualOvrCap})`
          : annualOvrCap === 0
            ? ' (전성기/베테랑 기술 연마)'
            : ` (시즌 OVR 상한 +${annualOvrCap} 도달 · 세부 기술 강화)`;
      const summary = `${meta.shortLabel} 집중 훈련 완료 (${meta.primaryKey.toUpperCase()} +${effPrimary}, ${meta.secondaryKey.toUpperCase()} +${effSecondary}${ovrNote})`;

      nextDev.recentBreakthroughs = [
        {
          id: `brk-${pl.id}-${params.currentDate}-${slot.completedCount}`,
          date: params.currentDate,
          playerId: pl.id,
          playerName: pl.name,
          focus: slot.focus,
          summary,
        },
        ...nextDev.recentBreakthroughs,
      ].slice(0, 20);

      params.newLogs.unshift({
        id: `log-train-${pl.id}-${Date.now()}`,
        date: params.currentDate,
        type: 'system',
        message: `🏋️ [육성 돌파] ${pl.name} — ${summary}`,
      });
    }
  }

  if (breakthroughCount > 0) {
    nextTeam.teamOvr = computeTeamOvr(nextTeam.players);
  }

  // 4. Refresh Weekly Power Ranking Baseline Snapshot from prior-step standings every 7+ days (§88-C)
  const snapElapsed = nextDev.prevPowerRanks
    ? diffDaysIso(nextDev.prevPowerRanks.date, params.currentDate)
    : 99;
  if (snapElapsed >= 7) {
    const baselineTeams = params.prevTeams ?? params.allTeams;
    const baselineRankings = computeLeaguePowerRankings(baselineTeams, params.schedule, null);
    const ranks: Record<string, number> = {};
    for (const r of baselineRankings) {
      ranks[r.teamId] = r.rank;
    }
    nextDev.prevPowerRanks = { date: params.currentDate, ranks };
  }

  nextDev.lastProgressDate = params.currentDate;
  return { team: nextTeam, development: nextDev, breakthroughCount };
}
