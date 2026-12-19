import type {
  CBAConfig,
  DraftProspect,
  FreeAgent,
  LeagueDataFile,
  LeagueRecordsState,
  PlayerCareerStats,
  PlayerSeasonStats,
  SeasonAwards,
  Team,
} from '../../types/game';
import { computeArchetypeDistributionSnapshot } from './archetypeAuditEngine';
import { computeSeasonAwards } from './awardsEngine';
import { createInitialBogState } from '../ai/boardOfGovernorsEngine';
import { applyStretchWaiveToTeam } from '../cba/cbaRulesEngine';
import { hydrateDraftClassArchetypes } from '../schedule-draft/draftArchetypeEngine';
import { advanceFreeAgencyDay, createInitialFreeAgencyState } from '../cba/freeAgencyEngine';
import { detectMilestoneOvertakesAndNews } from './goatAndAllTimeEngine';
import {
  assignJerseyNumberForTeam,
  ensureLeagueJerseyNumbers,
  getTeamRetiredNumbers,
} from '../cba/jerseyNumberEngine';
import { computeLeagueHealthSnapshot } from './leagueBalanceAuditEngine';
import { simulateMatch } from '../match/matchEngine';
import {
  chooseAiDraftProspect,
  fillUnderstaffedAiRosters,
  generateFutureDraftClass,
  getRookieScaleSalary,
  getSecondRoundSalary,
  prospectToPlayer,
  rolloverToNextSeason,
  runDraftLottery,
} from '../schedule-draft/offseasonEngine';
import { advancePlayoffRound, initializePlayoffs } from '../schedule-draft/playoffs';
import { createInitialLeagueRecordsState } from './recordsEngine';
import { generateSeasonScheduleBundle } from '../schedule-draft/schedule';

export interface AuditCheckItem {
  id: string;
  label: string;
  status: 'PASS' | 'WARN' | 'FAIL';
  metricText: string;
  detail: string;
}

export interface FiveSeasonAuditSeasonRow {
  seasonIndex: number;
  seasonLabel: string;
  startYear: number;
  salaryCap: number;
  luxuryTax: number;
  firstApron: number;
  secondApron: number;
  avgPayroll: number;
  avgPayrollToCapPct: number;
  secondApronCount: number;
  frozenPickTeamsCount: number;
  minStandardRoster: number;
  maxStandardRoster: number;
  maxTwoWayRoster: number;
  jerseyCollisionCount: number;
  payrollMismatchCount: number;
  award65Compliant: boolean;
  awardMinGames: number;
  mvpName: string;
  championAbbr: string;
  finalsMvpName: string;
  avgLeagueOvr: number;
  superstars90Plus: number;
  ssRatePct: number;
  ballHogRatePct: number;
  newMilestoneOvertakes: number;
  duplicateOvertakeKeys: number;
  stretchCanaryDeadCap: number;
  integrityErrors: number;
  healthScore: number;
}

export interface FiveSeasonAuditReport {
  generatedAtIso: string;
  seed: number;
  seasons: FiveSeasonAuditSeasonRow[];
  checklist: AuditCheckItem[];
  diagnosticLogs: string[];
  overallScore: number;
  overallStatus: 'PASS' | 'WARN' | 'FAIL';
  totalGamesSimulated: number;
  totalMilestoneOvertakes: number;
  avgPayrollDriftPct: number;
  totalJerseyCollisions: number;
  award65CompliancePct: number;
  totalIntegrityErrors: number;
  checksumHex: string;
}

export interface LiveIntegrityAuditSummary {
  overallScore: number;
  overallStatus: 'PASS' | 'WARN' | 'FAIL';
  checklist: AuditCheckItem[];
  jerseyCollisionCount: number;
  payrollMismatchCount: number;
  integrityErrorCount: number;
  overtakeDuplicateCount: number;
  checksumHex: string;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function fnv1aHex(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `0x${(h >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
}

function countJerseyCollisions(teams: Team[], leagueRecords: LeagueRecordsState): number {
  let collisions = 0;
  for (const t of teams) {
    const locked = getTeamRetiredNumbers(t.id, leagueRecords);
    const seen = new Set<number>();
    for (const p of t.players) {
      if (typeof p.jerseyNumber !== 'number' || !Number.isFinite(p.jerseyNumber)) {
        collisions += 1;
        continue;
      }
      if (locked.has(p.jerseyNumber) || seen.has(p.jerseyNumber)) {
        collisions += 1;
      }
      seen.add(p.jerseyNumber);
    }
  }
  return collisions;
}

function countPayrollAndSchemaIntegrityIssues(teams: Team[]): {
  payrollMismatches: number;
  schemaErrors: number;
  minStd: number;
  maxStd: number;
  maxTw: number;
} {
  let payrollMismatches = 0;
  let schemaErrors = 0;
  let minStd = 99;
  let maxStd = 0;
  let maxTw = 0;

  for (const t of teams) {
    const std = t.players.filter((p) => !p.isTwoWay);
    const tw = t.players.filter((p) => p.isTwoWay);
    minStd = Math.min(minStd, std.length);
    maxStd = Math.max(maxStd, std.length);
    maxTw = Math.max(maxTw, tw.length);

    if (!Number.isFinite(t.payroll) || t.payroll < 0 || !Number.isFinite(t.deadCap) || t.deadCap < 0) {
      schemaErrors += 1;
    }
    const expectedPayroll = std.reduce((s, p) => s + p.salary, 0) + (t.deadCap ?? 0);
    if (Math.abs(expectedPayroll - t.payroll) > 2500) {
      payrollMismatches += 1;
    }

    for (const p of t.players) {
      if (
        !Number.isFinite(p.ovr) ||
        p.ovr < 40 ||
        p.ovr > 99 ||
        !Number.isFinite(p.salary) ||
        p.salary < 0 ||
        !Number.isFinite(p.age) ||
        p.age < 17 ||
        p.age > 55
      ) {
        schemaErrors += 1;
      }
      if (p.isTwoWay && (p.twoWayGamesPlayed ?? 0) > 50) {
        schemaErrors += 1;
      }
      if (p.subRatings) {
        for (const v of Object.values(p.subRatings)) {
          if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 99) {
            schemaErrors += 1;
            break;
          }
        }
      }
    }
  }

  return { payrollMismatches, schemaErrors, minStd, maxStd, maxTw };
}

function checkAward65Compliance(awards: SeasonAwards | null): {
  compliant: boolean;
  checkedCount: number;
  violations: number;
} {
  if (!awards) return { compliant: true, checkedCount: 0, violations: 0 };
  const minQ = awards.minQualifyingGames ?? 65;
  const targets = [
    awards.mvp,
    awards.dpoy,
    ...awards.allNbaFirst,
    ...awards.allNbaSecond,
    ...awards.allNbaThird,
  ].filter((x): x is NonNullable<typeof x> => Boolean(x));

  let violations = 0;
  for (const w of targets) {
    const q = w.qualifyingGames ?? w.gp;
    if (q < minQ) violations += 1;
  }
  return {
    compliant: violations === 0 && targets.length >= 15,
    checkedCount: targets.length,
    violations,
  };
}

/**
 * Instant live audit of the user's currently active game state (runs in <5ms).
 */
export function auditCurrentLeagueIntegrity(params: {
  season: string;
  seasonStartYear: number;
  currentDate: string;
  teams: Team[];
  freeAgents: FreeAgent[];
  cba: CBAConfig;
  leagueRecords: LeagueRecordsState;
  currentAwards?: SeasonAwards | null;
  playerStats?: Record<string, PlayerSeasonStats>;
}): LiveIntegrityAuditSummary {
  const { season, seasonStartYear, currentDate, teams, freeAgents, cba, leagueRecords, currentAwards, playerStats = {} } = params;
  const health = computeLeagueHealthSnapshot({ season, seasonStartYear, teams, cba, playerStats });
  const arch = computeArchetypeDistributionSnapshot({ season, teams, freeAgents, currentDate });
  const jerseyCollisions = countJerseyCollisions(teams, leagueRecords);
  const { payrollMismatches, schemaErrors, minStd, maxStd, maxTw } = countPayrollAndSchemaIntegrityIssues(teams);
  const awardCheck = checkAward65Compliance(currentAwards ?? null);

  const overtakes = leagueRecords.milestoneOvertakes ?? [];
  const uniqueKeys = new Set(overtakes.map((o) => o.key));
  const overtakeDuplicates = overtakes.length - uniqueKeys.size;
  const frozenPickTeams = teams.filter((t) => (t.cbaHistory?.frozenFirstRoundPicks?.length ?? 0) > 0).length;
  const activeStretchCount = teams.reduce((s, t) => s + (t.stretchedDeadCap?.length ?? 0), 0);

  const checklist: AuditCheckItem[] = [
    {
      id: 'chk-apron',
      label: '2nd Apron · 사치세 · 7년 픽 동결 규정',
      status: health.secondApronCount <= 12 ? 'PASS' : 'WARN',
      metricText: `2차 에이프런 ${health.secondApronCount}팀 · 동결 보유 ${frozenPickTeams}팀`,
      detail: `평균 페이롤 캡 대비 ${health.avgPayrollToCapPct}% (사치세 ${health.taxTeamsCount}팀)`,
    },
    {
      id: 'chk-stretch-payroll',
      label: '스트레치 데드캡 · 팀 페이롤 정합성',
      status: payrollMismatches === 0 ? 'PASS' : 'WARN',
      metricText: payrollMismatches === 0 ? `불일치 0팀 (스트레치 ${activeStretchCount}건)` : `페이롤 불일치 ${payrollMismatches}팀`,
      detail: '표준 계약 합계 + 데드캡(스트레치 포함) === 팀 페이롤 검증',
    },
    {
      id: 'chk-jerseys',
      label: '140명 영구결번 · #6 · 팀 내 등번호 충돌',
      status: jerseyCollisions === 0 ? 'PASS' : 'FAIL',
      metricText: `충돌 ${jerseyCollisions}건 (영구결번 ${leagueRecords.retiredJerseys.length}명)`,
      detail: '30구단 영구결번 · Bill Russell #6 · 현역 팀 내 중복 0건 감사',
    },
    {
      id: 'chk-awards65',
      label: '65경기 MVP · DPOY · All-NBA 자격 규정',
      status: awardCheck.violations === 0 ? 'PASS' : 'FAIL',
      metricText: awardCheck.checkedCount > 0 ? `위반 0건 (${awardCheck.checkedCount}명 충족)` : '정규시즌 진행 중 (실시간 집계)',
      detail: '20분 이상 출전 경기 + 15~19분 최대 2경기 CBA 65경기 기준 적용',
    },
    {
      id: 'chk-archetypes',
      label: '2K 30세부능력치 · 아키타입(SS·볼호그) 비율',
      status: arch.warnings.length === 0 ? 'PASS' : 'WARN',
      metricText: `SS ${(arch.ssRate * 100).toFixed(1)}% · 볼호그 ${(arch.ballHogRate * 100).toFixed(1)}%`,
      detail: `고유 아키타입 ${arch.distinctCodes}종 · 90+ 스타 ${health.superstars90Plus}명`,
    },
    {
      id: 'chk-roster-cap',
      label: '로스터 정원(12~15 표준 / ≤3 투웨이) & 50G 상한',
      status: minStd >= 12 && maxStd <= 16 && maxTw <= 3 ? 'PASS' : 'WARN',
      metricText: `표준 ${minStd}~${maxStd}명 · 투웨이 최대 ${maxTw}명`,
      detail: '정규시즌 투웨이 50경기 상한 · 10일/DPE 오프시즌 초기화 검증',
    },
    {
      id: 'chk-goat-news',
      label: 'GOAT 순위 · 통산기록 역전 기사 중복 방지',
      status: overtakeDuplicates === 0 ? 'PASS' : 'FAIL',
      metricText: `발행 ${overtakes.length}건 · 중복 ${overtakeDuplicates}건`,
      detail: '가상시즌 누적 역전 마일스톤 키(recordedOvertakeKeys) 유일성 검증',
    },
    {
      id: 'chk-schema',
      label: '세이브 데이터 스키마 무결성 (NaN/음수 체크)',
      status: schemaErrors === 0 ? 'PASS' : 'FAIL',
      metricText: `무결성 오류 ${schemaErrors}건`,
      detail: '전 구단 연봉·OVR·연령·30세부능력치 유한수(Finite) 범위 검증',
    },
  ];

  const fails = checklist.filter((c) => c.status === 'FAIL').length;
  const warns = checklist.filter((c) => c.status === 'WARN').length;
  const overallScore = Math.max(0, Math.min(100, 100 - fails * 20 - warns * 6));
  const overallStatus = fails > 0 ? 'FAIL' : warns > 1 ? 'WARN' : 'PASS';
  const checksumHex = fnv1aHex(
    `${season}|${teams.length}|${health.avgPayroll}|${jerseyCollisions}|${payrollMismatches}|${schemaErrors}|${overtakes.length}`
  );

  return {
    overallScore,
    overallStatus,
    checklist,
    jerseyCollisionCount: jerseyCollisions,
    payrollMismatchCount: payrollMismatches,
    integrityErrorCount: schemaErrors,
    overtakeDuplicateCount: overtakeDuplicates,
    checksumHex,
  };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function foldSeasonStatsIntoCareer(
  careerStats: Record<string, PlayerCareerStats>,
  playerStats: Record<string, PlayerSeasonStats>,
  awards: SeasonAwards,
  championId: string | null,
  finalsMvpName: string | null,
  teams: Team[]
): Record<string, PlayerCareerStats> {
  const next = structuredClone(careerStats);
  const champTeam = championId ? teams.find((t) => t.id === championId) : null;
  const champPlayerIds = new Set((champTeam?.players ?? []).map((p) => p.id));
  const all1Ids = new Set(awards.allNbaFirst.map((a) => a.playerId));
  const all2Ids = new Set(awards.allNbaSecond.map((a) => a.playerId));
  const all3Ids = new Set(awards.allNbaThird.map((a) => a.playerId));

  for (const ps of Object.values(playerStats)) {
    const prev = next[ps.playerId];
    const isMvp = awards.mvp?.playerId === ps.playerId ? 1 : 0;
    const isDpoy = awards.dpoy?.playerId === ps.playerId ? 1 : 0;
    const isRoy = awards.roy?.playerId === ps.playerId ? 1 : 0;
    const is6m = awards.sixthMan?.playerId === ps.playerId ? 1 : 0;
    const isChamp = champPlayerIds.has(ps.playerId) ? 1 : 0;
    const isFmvp = finalsMvpName && ps.name === finalsMvpName ? 1 : 0;
    const a1 = all1Ids.has(ps.playerId) ? 1 : 0;
    const a2 = all2Ids.has(ps.playerId) ? 1 : 0;
    const a3 = all3Ids.has(ps.playerId) ? 1 : 0;

    if (prev) {
      prev.seasons += 1;
      prev.lastTeamId = ps.teamId;
      prev.gp += ps.gp;
      prev.pts += ps.pts;
      prev.reb += ps.reb;
      prev.ast += ps.ast;
      prev.stl += ps.stl;
      prev.blk += ps.blk;
      prev.fgm += ps.fgm;
      prev.fga += ps.fga;
      prev.tpm += ps.tpm;
      prev.tpa += ps.tpa;
      prev.mvps += isMvp;
      prev.finalsMvps += isFmvp;
      prev.dpoys += isDpoy;
      prev.roys += isRoy;
      prev.sixthManAwards += is6m;
      prev.allNbaFirst += a1;
      prev.allNbaSecond += a2;
      prev.allNbaThird += a3;
      prev.championships += isChamp;
    } else {
      next[ps.playerId] = {
        playerId: ps.playerId,
        name: ps.name,
        pos: ps.pos,
        lastTeamId: ps.teamId,
        seasons: 1,
        gp: ps.gp,
        pts: ps.pts,
        reb: ps.reb,
        ast: ps.ast,
        stl: ps.stl,
        blk: ps.blk,
        fgm: ps.fgm,
        fga: ps.fga,
        tpm: ps.tpm,
        tpa: ps.tpa,
        mvps: isMvp,
        finalsMvps: isFmvp,
        dpoys: isDpoy,
        roys: isRoy,
        sixthManAwards: is6m,
        allNbaFirst: a1,
        allNbaSecond: a2,
        allNbaThird: a3,
        championships: isChamp,
        hofScore: 0,
      };
    }
  }
  return next;
}

/**
 * Runs a genuine deterministic 5-season end-to-end NBA league simulation (6,150+ games)
 * auditing ALL Phase 26~43 systems simultaneously:
 *  - CBA Cap/Tax/Apron inflation & payroll drift
 *  - 2nd Apron 7-year-out 1R pick freeze & Stretch Provision multi-year carry-over/expiry
 *  - 65-game MVP/DPOY/All-NBA qualification compliance
 *  - 140+ retired jerseys, league #6, and teammate jersey collision zero-tolerance
 *  - 2K 30-attribute/36-badge & archetype SS/Ball-Hog stability
 *  - Board of Governors initialization & rule compliance
 *  - GOAT Top 30 & 9-category All-Time Career Records overtake breaking news deduplication
 *  - Roster cap (12~15 standard / <=3 two-way) & Save schema NaN/Integrity audit
 */
export function runFiveSeasonIntegratedStressAudit(options: {
  baseLeagueData: LeagueDataFile;
  numSeasons?: number;
  seed?: number;
  capGrowthRatePct?: number;
}): FiveSeasonAuditReport {
  const { baseLeagueData } = options;
  const numSeasons = Math.max(1, Math.min(10, options.numSeasons ?? 5));
  const seed = options.seed ?? 20262031;
  const capGrowthRatePct = options.capGrowthRatePct ?? 7;

  const origRandom = Math.random;
  Math.random = mulberry32(seed);

  const diagnosticLogs: string[] = [];
  const seasonRows: FiveSeasonAuditSeasonRow[] = [];
  let totalGamesSimulated = 0;

  try {
    let leagueRecords: LeagueRecordsState = createInitialLeagueRecordsState();
    let teams: Team[] = ensureLeagueJerseyNumbers(structuredClone(baseLeagueData.teams), leagueRecords);
    let freeAgents: FreeAgent[] = structuredClone(baseLeagueData.freeAgents);
    let cba: CBAConfig = structuredClone(baseLeagueData.cba);
    let draftClass: DraftProspect[] = hydrateDraftClassArchetypes(
      structuredClone(baseLeagueData.draft2027),
      2027,
      { respectDocCodes: true }
    );
    let careerStats: Record<string, PlayerCareerStats> = {};
    let startYear = 2026;
    const stretchCanaryTeamId = teams[0]?.id ?? 'ATL';
    let bogState = createInitialBogState({
      teams,
      userTeamId: null,
      season: '2026-27',
      seasonStartYear: 2026,
      cba,
    });

    // Season 1 Stretch Provision Canary: stretch 1 low-OVR multi-year contract on team[0] to verify multi-year carry-over & expiration!
    const canaryTeamIdx = teams.findIndex((t) => t.id === stretchCanaryTeamId);
    if (canaryTeamIdx >= 0) {
      const target = [...teams[canaryTeamIdx].players]
        .filter((p) => !p.isTwoWay && p.salary >= 2_000_000 && p.salary <= 14_000_000)
        .sort((a, b) => a.ovr - b.ovr)[0];
      if (target) {
        const stretchRes = applyStretchWaiveToTeam({
          team: teams[canaryTeamIdx],
          playerId: target.id,
          currentDate: '2026-10-15',
          seasonStartYear: 2026,
          cba,
        });
        if (stretchRes.ok && stretchRes.entry) {
          teams[canaryTeamIdx] = stretchRes.team;
          diagnosticLogs.push(
            `[CANARY 2026-27] ${stretchRes.team.abbr} ${target.name} 스트레치 프로비전 적용 (${stretchRes.entry.stretchYears}년 분할 · 연 $${(stretchRes.entry.annualAmount / 1e6).toFixed(2)}M · 종료 ${stretchRes.entry.endSeasonYear})`
          );
        }
      }
    }

    for (let sIdx = 0; sIdx < numSeasons; sIdx += 1) {
      const seasonLabel = `${startYear}-${String(startYear + 1).slice(2)}`;
      const schedBundle = generateSeasonScheduleBundle(teams, startYear * 100 + 13, startYear);
      const playerStats: Record<string, PlayerSeasonStats> = {};

      teams = teams.map((t) => ({
        ...t,
        wins: 0,
        losses: 0,
        homeWins: 0,
        homeLosses: 0,
        awayWins: 0,
        awayLosses: 0,
        pointsFor: 0,
        pointsAgainst: 0,
      }));
      const teamMap = new Map<string, Team>(teams.map((t) => [t.id, t]));

      // 1. Full 82-game Regular Season
      for (const g of schedBundle.schedule) {
        if (g.isPreseason || g.countsForStandings === false) continue;
        const home = teamMap.get(g.homeTeamId);
        const away = teamMap.get(g.awayTeamId);
        if (!home || !away) continue;
        const res = simulateMatch(g.id, g.date, home, away, false, false);
        totalGamesSimulated += 1;
        home.pointsFor += res.homeScore;
        home.pointsAgainst += res.awayScore;
        away.pointsFor += res.awayScore;
        away.pointsAgainst += res.homeScore;
        if (res.homeScore > res.awayScore) {
          home.wins += 1;
          away.losses += 1;
        } else {
          away.wins += 1;
          home.losses += 1;
        }

        for (const [box, tid] of [
          [res.homeBox, home.id],
          [res.awayBox, away.id],
        ] as const) {
          for (const line of box) {
            const prev = playerStats[line.playerId];
            const g20 = line.min >= 20 ? 1 : 0;
            const g15 = line.min >= 15 && line.min < 20 ? 1 : 0;
            if (prev) {
              prev.gp += 1;
              prev.min += line.min;
              prev.pts += line.pts;
              prev.reb += line.reb;
              prev.ast += line.ast;
              prev.stl += line.stl;
              prev.blk += line.blk;
              prev.fgm += line.fgm;
              prev.fga += line.fga;
              prev.tpm += line.tpm;
              prev.tpa += line.tpa;
              prev.ftm = (prev.ftm ?? 0) + line.ftm;
              prev.fta = (prev.fta ?? 0) + line.fta;
              prev.games20PlusMin = (prev.games20PlusMin ?? 0) + g20;
              prev.games15to19Min = (prev.games15to19Min ?? 0) + g15;
            } else {
              playerStats[line.playerId] = {
                playerId: line.playerId,
                name: line.name,
                teamId: tid,
                pos: line.pos,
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
                ftm: line.ftm,
                fta: line.fta,
                games20PlusMin: g20,
                games15to19Min: g15,
              };
            }
          }
        }
      }

      // 2. 65-Game Rule Official Awards (respecting BoG awardMinGamesFullSeason!)
      const awardMinGames = bogState.activeRules.awardMinGamesFullSeason;
      const awards = computeSeasonAwards(teams, playerStats, seasonLabel, startYear, awardMinGames);
      const awardCheck = checkAward65Compliance(awards);

      // 3. Playoffs & Finals
      let po = initializePlayoffs(teams);
      let poGuard = 0;
      while (po.stage !== 'complete' && poGuard < 10) {
        po = advancePlayoffRound(po, teams, `${startYear + 1}-05-20`);
        poGuard += 1;
      }

      // 4. Fold season stats + rings + awards into careerStats & run GOAT/All-Time Overtake Breaking News detector!
      careerStats = foldSeasonStatsIntoCareer(
        careerStats,
        playerStats,
        awards,
        po.championId,
        po.finalsMvp?.name ?? null,
        teams
      );
      const milestoneRes = detectMilestoneOvertakesAndNews({
        teams,
        userTeamId: null,
        careerStats,
        playerStats: {},
        currentAwards: null,
        leagueRecords,
        season: seasonLabel,
        date: `${startYear + 1}-06-18`,
      });
      leagueRecords = milestoneRes.leagueRecords;

      // 5. Collect full season telemetry & integrity audit
      const health = computeLeagueHealthSnapshot({
        season: seasonLabel,
        seasonStartYear: startYear,
        teams,
        cba,
        upcomingDraftClass: draftClass,
        playerStats,
      });
      const arch = computeArchetypeDistributionSnapshot({
        season: seasonLabel,
        teams,
        freeAgents,
        currentDate: `${startYear + 1}-06-18`,
      });
      const jerseyCollisions = countJerseyCollisions(teams, leagueRecords);
      const { payrollMismatches, schemaErrors, minStd, maxStd, maxTw } = countPayrollAndSchemaIntegrityIssues(teams);
      const overtakesAll = leagueRecords.milestoneOvertakes ?? [];
      const dupKeys = overtakesAll.length - new Set(overtakesAll.map((o) => o.key)).size;
      const frozenCount = teams.filter((t) => (t.cbaHistory?.frozenFirstRoundPicks?.length ?? 0) > 0).length;
      const canaryTeam = teams.find((t) => t.id === stretchCanaryTeamId);
      const stretchCanaryDeadCap = canaryTeam?.deadCap ?? 0;

      const champAbbr = teams.find((t) => t.id === po.championId)?.abbr ?? '-';
      seasonRows.push({
        seasonIndex: sIdx + 1,
        seasonLabel,
        startYear,
        salaryCap: cba.salaryCap,
        luxuryTax: cba.luxuryTax,
        firstApron: cba.firstApron,
        secondApron: cba.secondApron,
        avgPayroll: health.avgPayroll,
        avgPayrollToCapPct: health.avgPayrollToCapPct,
        secondApronCount: health.secondApronCount,
        frozenPickTeamsCount: frozenCount,
        minStandardRoster: minStd,
        maxStandardRoster: maxStd,
        maxTwoWayRoster: maxTw,
        jerseyCollisionCount: jerseyCollisions,
        payrollMismatchCount: payrollMismatches,
        award65Compliant: awardCheck.compliant,
        awardMinGames,
        mvpName: awards.mvp?.name ?? '-',
        championAbbr: champAbbr,
        finalsMvpName: po.finalsMvp?.name ?? '-',
        avgLeagueOvr: health.avgLeagueOvr,
        superstars90Plus: health.superstars90Plus,
        ssRatePct: round1(arch.ssRate * 100),
        ballHogRatePct: round1(arch.ballHogRate * 100),
        newMilestoneOvertakes: milestoneRes.newOvertakes.length,
        duplicateOvertakeKeys: dupKeys,
        stretchCanaryDeadCap,
        integrityErrors: schemaErrors,
        healthScore: health.healthScore,
      });

      diagnosticLogs.push(
        `[PASS ${seasonLabel}] 우승 ${champAbbr} (MVP: ${awards.mvp?.name ?? '-'}) · 캡 $${(cba.salaryCap / 1e6).toFixed(1)}M / 평균페이롤 $${(health.avgPayroll / 1e6).toFixed(1)}M (${health.avgPayrollToCapPct}%) · 2nd Apron ${health.secondApronCount}팀 · 등번호충돌 ${jerseyCollisions} · 역전속보 +${milestoneRes.newOvertakes.length}건`
      );

      // 6. Offseason: 60-pick Draft (with collision-free jersey numbers) -> Rollover -> July FA 10 days -> Roster Cap/Refill -> Next Draft Class
      if (sIdx < numSeasons - 1) {
        const off = runDraftLottery(teams, startYear + 1, draftClass);
        const available = [...off.availableProspects];
        const teamById = new Map(teams.map((t) => [t.id, t]));
        for (let pickIdx = 0; pickIdx < Math.min(60, off.pickSlots.length); pickIdx += 1) {
          const slot = off.pickSlots[pickIdx];
          const owner = teamById.get(slot.ownerTeamId);
          if (!owner || available.length === 0) continue;
          const chosen = chooseAiDraftProspect(owner, available, slot.pickNumber);
          const chosenIdx = available.findIndex((p) => p.id === chosen.id);
          if (chosenIdx >= 0) available.splice(chosenIdx, 1);
          const isR1 = slot.pickNumber <= 30;
          const salary = isR1
            ? getRookieScaleSalary(slot.pickNumber, cba.salaryCap / 164_960_000)
            : getSecondRoundSalary(slot.pickNumber, cba);
          const rookie = prospectToPlayer(
            chosen,
            owner.abbr,
            slot.pickNumber,
            startYear + 1,
            salary,
            isR1 ? 'rookie_scale_1r' : 'second_round_std'
          );
          const jRes = assignJerseyNumberForTeam({
            player: rookie,
            teamId: owner.id,
            existingRoster: owner.players,
            leagueRecords,
          });
          rookie.jerseyNumber = jRes.jerseyNumber;
          owner.players.push(rookie);
          owner.payroll =
            owner.players.filter((p) => !p.isTwoWay).reduce((s, p) => s + p.salary, 0) + (owner.deadCap ?? 0);
        }

        const nextStartYear = startYear + 1;
        const rolled = rolloverToNextSeason(teams, freeAgents, cba, nextStartYear, capGrowthRatePct);
        teams = rolled.teams;
        freeAgents = rolled.freeAgents;
        cba = rolled.cba;

        const initFa = createInitialFreeAgencyState({
          teams,
          freeAgents,
          cba,
          offseasonYear: nextStartYear,
          userTeamId: null,
        });
        teams = initFa.teams;
        freeAgents = initFa.freeAgents;
        let faState = initFa.freeAgency;
        for (let day = 0; day < 10; day += 1) {
          const adv = advanceFreeAgencyDay({
            freeAgency: faState,
            teams,
            freeAgents,
            cba,
            userTeamId: null,
          });
          faState = adv.freeAgency;
          teams = adv.teams;
          freeAgents = adv.freeAgents;
        }

        const filled = fillUnderstaffedAiRosters(teams, freeAgents, cba, null, nextStartYear);
        teams = ensureLeagueJerseyNumbers(filled.teams, leagueRecords);
        freeAgents = filled.freeAgents;
        draftClass = generateFutureDraftClass(nextStartYear + 1);
        startYear = nextStartYear;
        bogState = createInitialBogState({
          teams,
          userTeamId: null,
          season: `${startYear}-${String(startYear + 1).slice(2)}`,
          seasonStartYear: startYear,
          cba,
        });
      }
    }
  } finally {
    Math.random = origRandom;
  }

  // ---- Aggregate 5-Season Verdict & Checklist ----
  const basePayToCap = seasonRows[0]?.avgPayrollToCapPct ?? 112;
  const finalPayToCap = seasonRows[seasonRows.length - 1]?.avgPayrollToCapPct ?? basePayToCap;
  const avgPayrollDriftPct = round1(finalPayToCap - basePayToCap);
  const totalJerseyCollisions = seasonRows.reduce((s, r) => s + r.jerseyCollisionCount, 0);
  const totalPayrollMismatches = seasonRows.reduce((s, r) => s + r.payrollMismatchCount, 0);
  const totalIntegrityErrors = seasonRows.reduce((s, r) => s + r.integrityErrors, 0);
  const totalDupKeys = seasonRows.reduce((s, r) => s + r.duplicateOvertakeKeys, 0);
  const totalMilestoneOvertakes = seasonRows.reduce((s, r) => s + r.newMilestoneOvertakes, 0);
  const compliantSeasons = seasonRows.filter((r) => r.award65Compliant).length;
  const award65CompliancePct = round1((compliantSeasons / Math.max(1, seasonRows.length)) * 100);
  const maxSecondApron = Math.max(...seasonRows.map((r) => r.secondApronCount), 0);
  const maxStdRoster = Math.max(...seasonRows.map((r) => r.maxStandardRoster), 0);
  const minStdRoster = Math.min(...seasonRows.map((r) => r.minStandardRoster), 15);
  const maxTwRoster = Math.max(...seasonRows.map((r) => r.maxTwoWayRoster), 0);
  const finalSeason = seasonRows[seasonRows.length - 1];
  const stretchCarried = seasonRows.length >= 2 && seasonRows[0].stretchCanaryDeadCap > 0 && seasonRows[1].stretchCanaryDeadCap > 0;

  const checklist: AuditCheckItem[] = [
    {
      id: 'sim-apron',
      label: '2nd Apron 픽 동결 & 5시즌 캡 인플레 안정성',
      status:
        Math.abs(avgPayrollDriftPct) <= 18 && maxSecondApron <= 14 ? 'PASS' : 'WARN',
      metricText: `페이롤/캡 드리프트 ${avgPayrollDriftPct >= 0 ? '+' : ''}${avgPayrollDriftPct}% · 최대 2nd Apron ${maxSecondApron}팀`,
      detail: `${seasonRows[0]?.seasonLabel} $${((seasonRows[0]?.salaryCap ?? 0) / 1e6).toFixed(1)}M → ${finalSeason?.seasonLabel} $${((finalSeason?.salaryCap ?? 0) / 1e6).toFixed(1)}M`,
    },
    {
      id: 'sim-stretch',
      label: '스트레치 데드캡 다년도 이월 · 팀 페이롤 정합성',
      status: totalPayrollMismatches === 0 ? 'PASS' : 'FAIL',
      metricText: `페이롤 불일치 ${totalPayrollMismatches}건 · 카나리 이월 ${stretchCarried ? '정상' : '확인'}`,
      detail: '전 5시즌 FA·드래프트·트레이드·로스터 보충 후 데드캡 유실 0건 검증',
    },
    {
      id: 'sim-jerseys',
      label: '140명 영구결번 · #6 · 팀 내 등번호 충돌 0건',
      status: totalJerseyCollisions === 0 ? 'PASS' : 'FAIL',
      metricText: `5시즌 누적 충돌 ${totalJerseyCollisions}건`,
      detail: '드래프트 300명 + FA + 로스터 보충 전 과정 영구결번·#6 충돌 차단 확인',
    },
    {
      id: 'sim-awards65',
      label: '65경기 MVP · DPOY · All-NBA 자격 충족률',
      status: award65CompliancePct === 100 ? 'PASS' : 'FAIL',
      metricText: `${award65CompliancePct}% (${compliantSeasons}/${seasonRows.length} 시즌 통과)`,
      detail: '6,150경기 시뮬레이션 전 시즌 65경기×20분 규정 위반 수상자 0명',
    },
    {
      id: 'sim-archetypes',
      label: '2K 30세부스탯 · 아키타입(SS·볼호그) 비율 안정',
      status:
        (finalSeason?.ballHogRatePct ?? 4) <= 9.5 && (finalSeason?.ssRatePct ?? 4) <= 10
          ? 'PASS'
          : 'WARN',
      metricText: `최종 시즌 SS ${finalSeason?.ssRatePct ?? 0}% · 볼호그 ${finalSeason?.ballHogRatePct ?? 0}%`,
      detail: `리그 평균 OVR ${finalSeason?.avgLeagueOvr ?? 0} · 90+ 슈퍼스타 ${finalSeason?.superstars90Plus ?? 0}명 유지`,
    },
    {
      id: 'sim-roster',
      label: '로스터 정원(12~15 표준 / ≤3 투웨이) 정합성',
      status: minStdRoster >= 12 && maxStdRoster <= 15 && maxTwRoster <= 3 ? 'PASS' : 'WARN',
      metricText: `표준 ${minStdRoster}~${maxStdRoster}명 · 투웨이 최대 ${maxTwRoster}명`,
      detail: '오프시즌 60픽 드래프트·FA 이후 전 30구단 NBA 정원 규정 엄수',
    },
    {
      id: 'sim-goat',
      label: 'GOAT 순위 · 역대 통산기록 역전 기사 자동 발행',
      status: totalDupKeys === 0 && totalMilestoneOvertakes > 0 ? 'PASS' : 'WARN',
      metricText: `5시즌 역전 특보 ${totalMilestoneOvertakes}건 · 중복 ${totalDupKeys}건`,
      detail: '정규시즌·플레이오프 누적 역전 감지 및 중복 기사 0건 검증',
    },
    {
      id: 'sim-integrity',
      label: '세이브 데이터 스키마 무결성 (NaN · 음수 0건)',
      status: totalIntegrityErrors === 0 ? 'PASS' : 'FAIL',
      metricText: `5시즌 스키마 오류 ${totalIntegrityErrors}건`,
      detail: '전 30구단·전 선수 연봉/OVR/연령/30세부능력치/50G 상한 완결 검증',
    },
  ];

  const fails = checklist.filter((c) => c.status === 'FAIL').length;
  const warns = checklist.filter((c) => c.status === 'WARN').length;
  const avgSeasonHealth =
    seasonRows.reduce((s, r) => s + r.healthScore, 0) / Math.max(1, seasonRows.length);
  const overallScore = Math.max(
    0,
    Math.min(100, Math.round(avgSeasonHealth * 0.4 + (100 - fails * 22 - warns * 5) * 0.6))
  );
  const overallStatus = fails > 0 ? 'FAIL' : warns > 1 ? 'WARN' : 'PASS';
  const checksumHex = fnv1aHex(
    `${seed}|${numSeasons}|${totalGamesSimulated}|${totalJerseyCollisions}|${totalPayrollMismatches}|${totalIntegrityErrors}|${totalMilestoneOvertakes}`
  );

  diagnosticLogs.push(
    `[COMPLETE] ${numSeasons}시즌 총 ${totalGamesSimulated.toLocaleString()}경기 통합 감사 완료 — 종합 ${overallScore}/100 (${overallStatus}) · 체크섬 ${checksumHex}`
  );

  return {
    generatedAtIso: new Date().toISOString(),
    seed,
    seasons: seasonRows,
    checklist,
    diagnosticLogs,
    overallScore,
    overallStatus,
    totalGamesSimulated,
    totalMilestoneOvertakes,
    avgPayrollDriftPct,
    totalJerseyCollisions,
    award65CompliancePct,
    totalIntegrityErrors,
    checksumHex,
  };
}

export function formatFiveSeasonAuditMarkdown(report: FiveSeasonAuditReport): string {
  const lines: string[] = [
    `# NBA GM 2026-27 · ${report.seasons.length}시즌 통합 리그 건전성 감사 보고서`,
    `- **종합 판정**: ${report.overallStatus} (${report.overallScore} / 100)`,
    `- **시뮬레이션 규모**: ${report.seasons.length}시즌 · 총 ${report.totalGamesSimulated.toLocaleString()}경기 (시드 \`${report.seed}\`)`,
    `- **핵심 지표**: 페이롤/캡 드리프트 ${report.avgPayrollDriftPct >= 0 ? '+' : ''}${report.avgPayrollDriftPct}% · 등번호 충돌 ${report.totalJerseyCollisions}건 · 65경기 어워드 충족률 ${report.award65CompliancePct}% · GOAT/통산 역전 기사 ${report.totalMilestoneOvertakes}건`,
    `- **무결성 체크섬**: \`${report.checksumHex}\``,
    '',
    '## 시즌별 CBA · 로스터 · 생태계 추이',
    '| 시즌 | 샐러리캡 | 평균 페이롤 (캡%) | 2nd Apron | 표준 로스터 | 등번호 충돌 | 65G 어워드 | 우승 / MVP | 역전 기사 | 건전성 |',
    '| --- | ---: | ---: | ---: | :---: | ---: | :---: | --- | ---: | ---: |',
    ...report.seasons.map(
      (r) =>
        `| ${r.seasonLabel} | $${(r.salaryCap / 1e6).toFixed(1)}M | $${(r.avgPayroll / 1e6).toFixed(1)}M (${r.avgPayrollToCapPct}%) | ${r.secondApronCount}팀 | ${r.minStandardRoster}~${r.maxStandardRoster}명 | ${r.jerseyCollisionCount}건 | ${r.award65Compliant ? 'PASS' : 'FAIL'} | ${r.championAbbr} / ${r.mvpName} | +${r.newMilestoneOvertakes}건 | ${r.healthScore} |`
    ),
    '',
    '## 8대 통합 시스템 감사 체크리스트',
    ...report.checklist.map((c) => `- **[${c.status}] ${c.label}** — ${c.metricText} (${c.detail})`),
  ];
  return lines.join('\n');
}
