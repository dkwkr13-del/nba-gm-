import type {
  CBAConfig,
  DraftProspect,
  PlayerSeasonStats,
  Team,
} from '../../types/game';

export interface LeagueHealthSnapshot {
  season: string;
  seasonStartYear: number;
  teamCount: number;
  salaryCap: number;
  firstApron: number;
  secondApron: number;
  avgPayroll: number;
  avgPayrollToCapPct: number; // e.g. 114.2 (%)
  taxTeamsCount: number;
  firstApronCount: number;
  secondApronCount: number;
  underFloorCount: number;
  minRosterSize: number;
  maxRosterSize: number;
  avgLeagueOvr: number;
  superstars90Plus: number;
  stars85Plus: number;
  avgAge: number;
  draftClassSize: number;
  draftTopOvr: number;
  draftPosDistribution: Record<'PG' | 'SG' | 'SF' | 'PF' | 'C', number>;
  maxWins: number;
  minWins: number;
  scoringLeaderPpg: number;
  healthScore: number; // 0..100
  warnings: string[];
}

function primaryPosBucket(pos: string): 'PG' | 'SG' | 'SF' | 'PF' | 'C' {
  const p = pos.toUpperCase();
  if (p.startsWith('PG')) return 'PG';
  if (p.startsWith('SG')) return 'SG';
  if (p.startsWith('SF')) return 'SF';
  if (p.startsWith('PF')) return 'PF';
  return 'C';
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * Audits current league economy, CBA apron distribution, roster sizes,
 * talent/age pyramid, draft class balance, and standings parity.
 */
export function computeLeagueHealthSnapshot(params: {
  season: string;
  seasonStartYear: number;
  teams: Team[];
  cba: CBAConfig;
  upcomingDraftClass?: DraftProspect[];
  playerStats?: Record<string, PlayerSeasonStats>;
}): LeagueHealthSnapshot {
  const { season, seasonStartYear, teams, cba, upcomingDraftClass = [], playerStats = {} } = params;
  const teamCount = Math.max(1, teams.length);

  let payrollSum = 0;
  let taxTeamsCount = 0;
  let firstApronCount = 0;
  let secondApronCount = 0;
  let underFloorCount = 0;
  let minRosterSize = 99;
  let maxRosterSize = 0;
  let maxWins = 0;
  let minWins = 82;

  const allStandardPlayers = teams.flatMap((t) => {
    const std = t.players.filter((p) => !p.isTwoWay);
    const payroll = t.payroll || std.reduce((s, p) => s + p.salary, 0) + (t.deadCap ?? 0);
    payrollSum += payroll;
    if (payroll > cba.luxuryTax) taxTeamsCount += 1;
    if (payroll > cba.firstApron) firstApronCount += 1;
    if (payroll > cba.secondApron) secondApronCount += 1;
    if (payroll < cba.salaryFloor) underFloorCount += 1;
    minRosterSize = Math.min(minRosterSize, t.players.length);
    maxRosterSize = Math.max(maxRosterSize, t.players.length);
    if (t.wins + t.losses > 0) {
      maxWins = Math.max(maxWins, t.wins);
      minWins = Math.min(minWins, t.wins);
    }
    return std;
  });

  if (teams.every((t) => t.wins + t.losses === 0)) {
    minWins = 0;
  }

  const avgPayroll = Math.round(payrollSum / teamCount);
  const avgPayrollToCapPct = round1((avgPayroll / Math.max(1, cba.salaryCap)) * 100);

  const playerCount = Math.max(1, allStandardPlayers.length);
  const avgLeagueOvr = round1(allStandardPlayers.reduce((s, p) => s + p.ovr, 0) / playerCount);
  const superstars90Plus = allStandardPlayers.filter((p) => p.ovr >= 90).length;
  const stars85Plus = allStandardPlayers.filter((p) => p.ovr >= 85).length;
  const avgAge = round1(allStandardPlayers.reduce((s, p) => s + p.age, 0) / playerCount);

  const draftPosDistribution: Record<'PG' | 'SG' | 'SF' | 'PF' | 'C', number> = {
    PG: 0,
    SG: 0,
    SF: 0,
    PF: 0,
    C: 0,
  };
  let draftTopOvr = 0;
  for (const pr of upcomingDraftClass) {
    draftPosDistribution[primaryPosBucket(pr.pos)] += 1;
    if (pr.ovr > draftTopOvr) draftTopOvr = pr.ovr;
  }

  let scoringLeaderPpg = 0;
  for (const st of Object.values(playerStats)) {
    if (st.gp >= 10) {
      const ppg = st.pts / st.gp;
      if (ppg > scoringLeaderPpg) scoringLeaderPpg = ppg;
    }
  }
  scoringLeaderPpg = round1(scoringLeaderPpg);

  // Evaluate health warnings & composite score (0..100)
  const warnings: string[] = [];
  let score = 100;

  if (avgPayrollToCapPct > 136) {
    warnings.push(`평균 페이롤 인플레이션 과열 (캡 대비 ${avgPayrollToCapPct}%)`);
    score -= 14;
  } else if (avgPayrollToCapPct < 92) {
    warnings.push(`평균 페이롤 디플레이션 (캡 대비 ${avgPayrollToCapPct}%)`);
    score -= 10;
  }

  if (secondApronCount > Math.ceil(teamCount * 0.35)) {
    warnings.push(`2차 에이프런 구단 과다 (${secondApronCount}/${teamCount}구단)`);
    score -= 12;
  }

  if (minRosterSize < 12) {
    warnings.push(`로스터 인원 부족 구단 존재 (최소 ${minRosterSize}명)`);
    score -= 15;
  }

  if (superstars90Plus < 4 || superstars90Plus > 28) {
    warnings.push(`OVR 90+ 슈퍼스타 분포 편향 (${superstars90Plus}명)`);
    score -= 10;
  }

  if (avgAge < 23.5 || avgAge > 29.0) {
    warnings.push(`리그 평균 연령 불균형 (${avgAge}세)`);
    score -= 8;
  }

  if (upcomingDraftClass.length > 0) {
    const minPosCount = Math.min(...Object.values(draftPosDistribution));
    if (minPosCount < 4) {
      warnings.push(`차기 드래프트 클래스 특정 포지션 부족 (최소 ${minPosCount}명)`);
      score -= 8;
    }
  }

  return {
    season,
    seasonStartYear,
    teamCount,
    salaryCap: cba.salaryCap,
    firstApron: cba.firstApron,
    secondApron: cba.secondApron,
    avgPayroll,
    avgPayrollToCapPct,
    taxTeamsCount,
    firstApronCount,
    secondApronCount,
    underFloorCount,
    minRosterSize,
    maxRosterSize,
    avgLeagueOvr,
    superstars90Plus,
    stars85Plus,
    avgAge,
    draftClassSize: upcomingDraftClass.length,
    draftTopOvr,
    draftPosDistribution,
    maxWins,
    minWins,
    scoringLeaderPpg,
    healthScore: Math.max(0, Math.min(100, score)),
    warnings,
  };
}
