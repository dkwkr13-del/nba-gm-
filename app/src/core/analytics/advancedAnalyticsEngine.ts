import type {
  LiveShotZone,
  Player,
  PlayerSeasonStats,
  Team,
  TeamTactics,
} from '../../types/game';

export interface PlayerZoneShotProfile {
  zone: LiveShotZone;
  label: string;
  fgm: number;
  fga: number;
  pct: number;
  leagueAvgPct: number;
  deltaPct: number;
  sharePct: number;
}

export interface PlayerAdvancedMetrics {
  playerId: string;
  playerName: string;
  teamId: string;
  pos: string;
  gp: number;
  mpg: number;
  ppg: number;
  tsPct: number; // True Shooting % (e.g. 61.4)
  efgPct: number; // Effective FG% (e.g. 56.2)
  usgPct: number; // Usage % (e.g. 28.5)
  per: number; // Player Efficiency Rating (league avg ~15.0)
  bpm: number; // Box Plus/Minus (-6.0 ~ +12.0)
  vorp: number; // Value Over Replacement Player
  offRtgEst: number; // Individual Offensive Rating (95..135)
  defRtgEst: number; // Individual Defensive Rating (98..122)
  netImpact: number; // OffRtg - DefRtg
  zones: PlayerZoneShotProfile[];
}

export interface LineupUnitEvaluation {
  id: 'starters' | 'closing' | 'spacing' | 'bench';
  label: string;
  subtitle: string;
  players: Player[];
  avgOvr: number;
  offRtg: number;
  defRtg: number;
  netRtg: number;
  pace: number;
  spacingScore: number; // 0..99
  rimDefScore: number; // 0..99
  estMinPerGame: number;
  strengthTag: string;
}

const LEAGUE_ZONE_AVG: Record<LiveShotZone, number> = {
  rim: 62.5,
  mid: 43.2,
  corner3: 39.2,
  wing3: 35.8,
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * Computes realistic NBA Sabermetrics (TS%, eFG%, USG%, PER, BPM, VORP) and
 * 4-zone half-court shooting efficiency profile from actual season box stats + player ratings.
 * Falls back cleanly to rating-projected preseason estimates when gp === 0.
 */
export function computePlayerAdvancedStats(
  player: Player,
  stat: PlayerSeasonStats | undefined,
  teamId: string
): PlayerAdvancedMetrics {
  const r = player.ratings;
  const gp = stat?.gp ?? 0;
  const hasGames = gp > 0 && (stat?.min ?? 0) > 0;

  const mpg = hasGames ? stat!.min / gp : clamp(Math.round((player.ovr - 58) * 1.1), 10, 36);
  const ppg = hasGames ? stat!.pts / gp : round1(Math.max(4, (r.off - 55) * 0.68));
  const rpg = hasGames ? stat!.reb / gp : round1(player.pos.includes('C') ? 8.8 : player.pos.includes('PF') ? 6.6 : 4.1);
  const apg = hasGames ? stat!.ast / gp : round1(Math.max(1.0, (r.ply - 56) * 0.24));
  const spg = hasGames ? stat!.stl / gp : round1(0.5 + (r.def - 65) * 0.032);
  const bpg = hasGames ? stat!.blk / gp : round1((player.pos.includes('C') || player.pos.includes('PF') ? 0.9 : 0.3) + (r.def - 70) * 0.025);

  const fga = hasGames ? stat!.fga : Math.round(mpg * 0.44 * 20);
  const fgm = hasGames ? stat!.fgm : Math.round(fga * clamp(0.42 + (r.off - 72) * 0.004, 0.38, 0.62));
  const tpa = hasGames ? stat!.tpa : Math.round(fga * (player.pos.includes('C') ? 0.18 : 0.42));
  const tpm = hasGames ? stat!.tpm : Math.round(tpa * clamp(0.32 + (r.sht - 72) * 0.0045, 0.25, 0.46));
  const fta = hasGames ? (stat!.fta ?? 0) : Math.round(fga * 0.26);
  const ftm = hasGames ? (stat!.ftm ?? 0) : Math.round(fta * clamp(0.71 + (r.sht - 72) * 0.006, 0.60, 0.93));
  const totalPts = hasGames ? stat!.pts : fgm * 2 + tpm + ftm;

  const tsDenom = 2 * (fga + 0.44 * fta);
  const tsPct = tsDenom > 0 ? round1(clamp((totalPts / tsDenom) * 100, 38, 76)) : 56.0;
  const efgPct = fga > 0 ? round1(clamp(((fgm + 0.5 * tpm) / fga) * 100, 35, 74)) : 52.5;

  // Usage % estimate from FGA + 0.44*FTA per 36 min
  const possPer36 = mpg > 0 ? ((fga + 0.44 * fta) / Math.max(1, gp || 20)) * (36 / mpg) : 14;
  const usgPct = round1(clamp(10 + possPer36 * 0.92 + (r.off - 75) * 0.14, 11.5, 38.5));

  // PER (league avg 15.0)
  const rawPer =
    11.2 +
    (ppg * 0.52 + rpg * 0.44 + apg * 0.65 + spg * 1.45 + bpg * 1.25) * (30 / Math.max(14, mpg)) * 0.46 +
    (tsPct - 57.0) * 0.24 +
    (r.iq - 75) * 0.08;
  const per = round1(clamp(rawPer, 6.5, 33.8));

  // BPM & VORP
  const offBpm = (ppg - 11.5) * 0.16 + (apg - 2.8) * 0.34 + (tsPct - 57.5) * 0.18 + (r.off - 78) * 0.06;
  const defBpm = (spg - 0.8) * 0.65 + (bpg - 0.5) * 0.52 + (rpg - 4.5) * 0.14 + (r.def - 76) * 0.09;
  const bpm = round1(clamp(offBpm + defBpm, -6.5, 12.2));
  const minShare = clamp((mpg * Math.max(gp, 1)) / Math.max(1, Math.max(gp, 1) * 48), 0.12, 0.82);
  const seasonScale = Math.max(gp, 10) / 82;
  const vorp = round1(clamp((bpm + 2.0) * minShare * seasonScale * 2.4, -1.8, 10.5));

  const offRtgEst = round1(clamp(108 + (tsPct - 57) * 0.72 + (apg - 2.5) * 0.8 + (r.off - 76) * 0.18, 94, 134));
  const defRtgEst = round1(clamp(113.5 - (r.def - 75) * 0.32 - (spg + bpg - 1.3) * 1.2, 99, 124));

  // 4-Zone Shot Chart Distribution derived from actual 2PT/3PT totals + ratings
  const twoFga = Math.max(0, fga - tpa);
  const twoFgm = Math.max(0, fgm - tpm);
  const isBig = player.pos.toUpperCase().includes('C') || player.pos.toUpperCase().includes('PF');

  const rimRatio = clamp((isBig ? 0.66 : 0.48) + (r.ath - r.sht) * 0.004, 0.28, 0.82);
  const rimFga = Math.round(twoFga * rimRatio);
  const midFga = Math.max(0, twoFga - rimFga);

  const cornerRatio = clamp(isBig ? 0.34 : 0.26 + (r.sht >= 84 ? 0.04 : 0), 0.18, 0.42);
  const cornerFga = Math.round(tpa * cornerRatio);
  const wingFga = Math.max(0, tpa - cornerFga);

  const rawRimPct = clamp(LEAGUE_ZONE_AVG.rim + (r.ath - 76) * 0.42 + (r.off - 76) * 0.22, 46, 78);
  const rawMidPct = clamp(LEAGUE_ZONE_AVG.mid + (r.sht - 76) * 0.45 + (r.iq - 76) * 0.18, 28, 58);
  const rawCornerPct = clamp(LEAGUE_ZONE_AVG.corner3 + (r.sht - 76) * 0.48, 24, 52);
  const rawWingPct = clamp(LEAGUE_ZONE_AVG.wing3 + (r.sht - 76) * 0.45, 22, 48);

  // Calibrate makes so rim+mid === twoFgm and corner+wing === tpm
  const estRimFgm = Math.min(rimFga, Math.round(rimFga * (rawRimPct / 100)));
  const estMidFgm = Math.min(midFga, Math.round(midFga * (rawMidPct / 100)));
  const twoScale = estRimFgm + estMidFgm > 0 ? twoFgm / (estRimFgm + estMidFgm) : 1;
  const rimFgm = Math.min(rimFga, Math.round(estRimFgm * twoScale));
  const midFgm = Math.min(midFga, Math.max(0, twoFgm - rimFgm));

  const estCornerFgm = Math.min(cornerFga, Math.round(cornerFga * (rawCornerPct / 100)));
  const estWingFgm = Math.min(wingFga, Math.round(wingFga * (rawWingPct / 100)));
  const threeScale = estCornerFgm + estWingFgm > 0 ? tpm / (estCornerFgm + estWingFgm) : 1;
  const cornerFgm = Math.min(cornerFga, Math.round(estCornerFgm * threeScale));
  const wingFgm = Math.min(wingFga, Math.max(0, tpm - cornerFgm));

  const totalFgaSafe = Math.max(1, fga);
  const buildZone = (zone: LiveShotZone, label: string, zFgm: number, zFga: number, fallbackPct: number): PlayerZoneShotProfile => {
    const pct = zFga > 0 ? round1((zFgm / zFga) * 100) : round1(fallbackPct);
    const leagueAvgPct = LEAGUE_ZONE_AVG[zone];
    return {
      zone,
      label,
      fgm: zFgm,
      fga: zFga,
      pct,
      leagueAvgPct,
      deltaPct: round1(pct - leagueAvgPct),
      sharePct: Math.round((zFga / totalFgaSafe) * 100),
    };
  };

  return {
    playerId: player.id,
    playerName: player.name,
    teamId,
    pos: player.pos,
    gp,
    mpg: round1(mpg),
    ppg: round1(ppg),
    tsPct,
    efgPct,
    usgPct,
    per,
    bpm,
    vorp,
    offRtgEst,
    defRtgEst,
    netImpact: round1(offRtgEst - defRtgEst),
    zones: [
      buildZone('rim', '페인트/림', rimFgm, rimFga, rawRimPct),
      buildZone('mid', '미드레인지', midFgm, midFga, rawMidPct),
      buildZone('corner3', '코너 3점', cornerFgm, cornerFga, rawCornerPct),
      buildZone('wing3', '윙/탑 3점', wingFgm, wingFga, rawWingPct),
    ],
  };
}

function evaluateFiveManUnit(
  id: LineupUnitEvaluation['id'],
  label: string,
  subtitle: string,
  unit: Player[],
  tactics: TeamTactics | undefined,
  estMinPerGame: number
): LineupUnitEvaluation {
  const safe = unit.slice(0, 5);
  const n = Math.max(1, safe.length);
  const avgOvr = round1(safe.reduce((s, p) => s + p.ovr, 0) / n);
  const avgOff = safe.reduce((s, p) => s + p.ratings.off, 0) / n;
  const avgSht = safe.reduce((s, p) => s + p.ratings.sht, 0) / n;
  const avgDef = safe.reduce((s, p) => s + p.ratings.def, 0) / n;
  const avgAth = safe.reduce((s, p) => s + p.ratings.ath, 0) / n;
  const avgPly = safe.reduce((s, p) => s + p.ratings.ply, 0) / n;
  const avgIq = safe.reduce((s, p) => s + p.ratings.iq, 0) / n;

  const hasRimProtector = safe.some((p) => (p.pos.includes('C') || p.pos.includes('PF')) && p.ratings.def >= 79);
  const shooters = safe.filter((p) => p.ratings.sht >= 80).length;

  let offRtg = 104 + (avgOff - 74) * 0.72 + (avgSht - 74) * 0.34 + (avgPly - 74) * 0.22 + (shooters >= 4 ? 2.4 : 0);
  let defRtg = 115.5 - (avgDef - 74) * 0.78 - (avgIq - 74) * 0.16 - (hasRimProtector ? 2.2 : -1.5);
  let pace = 99.0 + (avgAth - 76) * 0.18;

  if (tactics?.offense === 'pace_space') {
    offRtg += shooters >= 3 ? 1.8 : -0.6;
    pace += 2.2;
  } else if (tactics?.offense === 'paint_attack') {
    offRtg += hasRimProtector ? 1.4 : 0.4;
    pace -= 1.8;
  } else if (tactics?.offense === 'motion') {
    offRtg += avgIq >= 80 ? 1.9 : 0.5;
  }

  if (tactics?.defense === 'switch_all') defRtg -= avgAth >= 80 ? 1.5 : 0.3;
  if (tactics?.defense === 'drop') defRtg -= hasRimProtector ? 1.7 : -0.8;
  if (tactics?.defense === 'press') {
    defRtg -= 0.7;
    pace += 1.6;
  }

  offRtg = round1(clamp(offRtg, 96, 131));
  defRtg = round1(clamp(defRtg, 98, 125));
  const netRtg = round1(offRtg - defRtg);
  const spacingScore = Math.round(clamp(avgSht * 0.78 + shooters * 4.5, 45, 99));
  const rimDefScore = Math.round(clamp(avgDef * 0.75 + (hasRimProtector ? 14 : -4), 42, 99));

  const strengthTag =
    netRtg >= 8
      ? '엘리트 우승권 유닛'
      : spacingScore >= 86
        ? '5-Out 외곽 화력 특화'
        : rimDefScore >= 84
          ? '질식 수비·림 프로텍팅'
          : netRtg >= 2
            ? '안정적 플러스 마진'
            : '수비·스페이싱 보완 필요';

  return {
    id,
    label,
    subtitle,
    players: safe,
    avgOvr,
    offRtg,
    defRtg,
    netRtg,
    pace: round1(clamp(pace, 93.5, 106.5)),
    spacingScore,
    rimDefScore,
    estMinPerGame,
    strengthTag,
  };
}

/**
 * Evaluates 4 realistic 5-man lineup combinations for a franchise:
 * Starting 5, Closing 5, 5-Out Spacing 5, and Bench Second Unit.
 */
export function computeTeamLineupAnalytics(team: Team): LineupUnitEvaluation[] {
  const healthy = team.players.filter((p) => !p.injury || p.injury.gamesOut <= 0);
  const pool = healthy.length >= 8 ? healthy : team.players;

  const starterSet = new Set(team.starterIds ?? []);
  const byOvr = [...pool].sort((a, b) => b.ovr - a.ovr);

  // 1. Starting 5
  const explicitStarters = pool.filter((p) => starterSet.has(p.id));
  const starters =
    explicitStarters.length === 5
      ? explicitStarters
      : byOvr.slice(0, 5);

  // 2. Closing 5 (highest clutch = OVR + IQ + SHT + DEF)
  const closing = [...pool]
    .sort(
      (a, b) =>
        b.ovr * 1.1 + (b.ratings.sht + b.ratings.def + b.ratings.iq) * 0.25 -
        (a.ovr * 1.1 + (a.ratings.sht + a.ratings.def + a.ratings.iq) * 0.25)
    )
    .slice(0, 5);

  // 3. 5-Out Spacing Unit (top shooters with playable OVR)
  const spacing = [...pool]
    .sort((a, b) => b.ratings.sht * 0.65 + b.ovr * 0.35 - (a.ratings.sht * 0.65 + a.ovr * 0.35))
    .slice(0, 5);

  // 4. Bench Second Unit (non-starters + 1 stagger star)
  const starterIdSet = new Set(starters.map((p) => p.id));
  const nonStarters = byOvr.filter((p) => !starterIdSet.has(p.id));
  const bench = [...nonStarters.slice(0, 4), starters[0] ?? byOvr[0]].filter(Boolean).slice(0, 5);

  return [
    evaluateFiveManUnit('starters', '주전 베스트 5 (Starting 5)', '현재 설정된 주전 5인 라인업', starters, team.tactics, 19.5),
    evaluateFiveManUnit('closing', '클러치 피니싱 5 (Closing 5)', '4쿼터 승부처 최강 공수 조합', closing, team.tactics, 8.2),
    evaluateFiveManUnit('spacing', '5-Out 스페이싱 5 (Small Ball)', '팀 최고 슈터 5인 외곽 극대화', spacing, { ...(team.tactics ?? { offense: 'balanced', defense: 'man', pace: 'normal' }), offense: 'pace_space' }, 6.4),
    evaluateFiveManUnit('bench', '세컨드 유닛 (Bench + Stagger)', '벤치 핵심 4인 + 1옵션 스태거 조합', bench, team.tactics, 13.9),
  ];
}
