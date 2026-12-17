import { describe, expect, it, vi } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type {
  CBAConfig,
  DraftProspect,
  FreeAgent,
  LeagueDataFile,
  PlayerSeasonStats,
  Team,
} from '../../types/game';
import {
  advanceFreeAgencyDay,
  createInitialFreeAgencyState,
} from '../freeAgencyEngine';
import {
  computeLeagueHealthSnapshot,
  type LeagueHealthSnapshot,
} from '../leagueBalanceAuditEngine';
import { simulateMatch } from '../matchEngine';
import {
  chooseAiDraftProspect,
  fillUnderstaffedAiRosters,
  generateFutureDraftClass,
  getRookieScaleSalary,
  getSecondRoundSalary,
  prospectToPlayer,
  rolloverToNextSeason,
  runDraftLottery,
} from '../offseasonEngine';
import { advancePlayoffRound, initializePlayoffs } from '../playoffs';
import { generateSeasonScheduleBundle } from '../schedule';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

/** mulberry32 — 시드 고정 PRNG (엔진 내부 Math.random 을 결정론적으로 대체) */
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

function withSeededRandom<T>(seed: number, fn: () => T): T {
  const spy = vi.spyOn(Math, 'random').mockImplementation(mulberry32(seed));
  try {
    return fn();
  } finally {
    spy.mockRestore();
  }
}

const SEED_SWEEP = (
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.BALANCE_SEED_SWEEP ?? ''
)
  .split(',')
  .map((x) => Number(x.trim()))
  .filter((x) => Number.isFinite(x) && x > 0);

function runFullMultiSeasonAudit(numSeasons: number): LeagueHealthSnapshot[] {
  let teams: Team[] = structuredClone(leagueData.teams);
  let freeAgents: FreeAgent[] = structuredClone(leagueData.freeAgents);
  let cba: CBAConfig = structuredClone(leagueData.cba);
  let draftClass: DraftProspect[] = structuredClone(leagueData.draft2027);
  let startYear = 2026;

  const snapshots: LeagueHealthSnapshot[] = [];

  for (let sIdx = 0; sIdx < numSeasons; sIdx++) {
    const seasonLabel = `${startYear}-${String(startYear + 1).slice(2)}`;
    const schedBundle = generateSeasonScheduleBundle(teams, startYear * 100 + 13, startYear);
    const playerStats: Record<string, PlayerSeasonStats> = {};

    // Reset team standings for new season
    teams = teams.map((t) => ({ ...t, wins: 0, losses: 0 }));
    const teamMap = new Map<string, Team>(teams.map((t) => [t.id, t]));

    // 1. Simulate full 82-game regular season
    for (const g of schedBundle.schedule) {
      if (g.isPreseason || g.countsForStandings === false) continue;
      const home = teamMap.get(g.homeTeamId);
      const away = teamMap.get(g.awayTeamId);
      if (!home || !away) continue;

      const res = simulateMatch(g.id, g.date, home, away, false, false);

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
            };
          }
        }
      }
    }

    // 2. Simulate full Playoffs to Champion
    let po = initializePlayoffs(teams);
    let poGuard = 0;
    while (po.stage !== 'complete' && poGuard < 10) {
      po = advancePlayoffRound(po, teams, `${startYear + 1}-05-15`);
      poGuard += 1;
    }

    // Capture end-of-season audit snapshot
    snapshots.push(
      computeLeagueHealthSnapshot({
        season: seasonLabel,
        seasonStartYear: startYear,
        teams,
        cba,
        upcomingDraftClass: draftClass,
        playerStats,
      })
    );

    // 3. Offseason Draft (60 picks)
    const off = runDraftLottery(teams, startYear + 1, draftClass);
    const available = [...off.availableProspects];
    const teamById = new Map(teams.map((t) => [t.id, t]));
    for (let pickIdx = 0; pickIdx < Math.min(60, off.pickSlots.length); pickIdx++) {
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
      owner.players.push(rookie);
      owner.payroll = owner.players.filter((p) => !p.isTwoWay).reduce((s, p) => s + p.salary, 0) + (owner.deadCap ?? 0);
    }

    // 4. Season Rollover + Aging + Cap Growth (+7%)
    const nextStartYear = startYear + 1;
    const rolled = rolloverToNextSeason(teams, freeAgents, cba, nextStartYear, 7);
    teams = rolled.teams;
    freeAgents = rolled.freeAgents;
    cba = rolled.cba;

    // 5. July Free Agency (10 days of AI bidding & signings)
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
    for (let day = 0; day < 10; day++) {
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

    // 6. Fill understaffed AI rosters & generate next year's draft class
    const filled = fillUnderstaffedAiRosters(teams, freeAgents, cba, null, nextStartYear);
    teams = filled.teams;
    freeAgents = filled.freeAgents;
    draftClass = generateFutureDraftClass(nextStartYear + 1);
    startYear = nextStartYear;
  }

  return snapshots;
}

/** 기본 회귀 시드 — 시즌 시뮬레이션 전체(경기·부상·성장·FA·드래프트)를 결정론적으로 고정 */
const BALANCE_SEED = 20262027;

function logTelemetry(label: string, snapshots: LeagueHealthSnapshot[]): void {
  console.log(`[balance ${label}]`);
  console.table(
    snapshots.map((s) => ({
      season: s.season,
      capM: Number((s.salaryCap / 1e6).toFixed(1)),
      avgPayM: Number((s.avgPayroll / 1e6).toFixed(1)),
      payToCapPct: s.avgPayrollToCapPct,
      apron2: s.secondApronCount,
      underFloor: s.underFloorCount,
      roster: `${s.minRosterSize}-${s.maxRosterSize}`,
      avgOvr: s.avgLeagueOvr,
      ovr90p: s.superstars90Plus,
      avgAge: s.avgAge,
      wins: `${s.minWins}-${s.maxWins}`,
      ppgLead: s.scoringLeaderPpg,
      health: s.healthScore,
    }))
  );
}

function assertHealthyLeague(snap: LeagueHealthSnapshot): void {
  // 1. Cap & Payroll Economy Guardrails
  expect(snap.avgPayrollToCapPct).toBeGreaterThanOrEqual(88);
  expect(snap.avgPayrollToCapPct).toBeLessThanOrEqual(142);
  expect(snap.secondApronCount).toBeLessThanOrEqual(14);

  // 2. Roster Integrity
  expect(snap.minRosterSize).toBeGreaterThanOrEqual(12);
  expect(snap.maxRosterSize).toBeLessThanOrEqual(22);

  // 3. Talent & Age Pyramid Stability
  expect(snap.avgLeagueOvr).toBeGreaterThanOrEqual(73);
  expect(snap.avgLeagueOvr).toBeLessThanOrEqual(81);
  expect(snap.superstars90Plus).toBeGreaterThanOrEqual(4);
  expect(snap.superstars90Plus).toBeLessThanOrEqual(30);
  expect(snap.avgAge).toBeGreaterThanOrEqual(23.5);
  expect(snap.avgAge).toBeLessThanOrEqual(29.0);

  // 4. Draft Class Position Balance
  expect(snap.draftClassSize).toBeGreaterThanOrEqual(60);
  expect(Math.min(...Object.values(snap.draftPosDistribution))).toBeGreaterThanOrEqual(4);

  // 5. Standings & Scoring Parity
  //    실제 NBA 역대 범위: 최다승 73(2015-16 GSW) · 최소승 7(2023-24 이전 최저권, 1972-73 PHI 9승)
  //    → 82경기 시뮬레이션 분산을 고려해 최다 50~76 / 최소 7~34 허용
  expect(snap.maxWins).toBeGreaterThanOrEqual(50);
  expect(snap.maxWins).toBeLessThanOrEqual(76);
  expect(snap.minWins).toBeGreaterThanOrEqual(7);
  expect(snap.minWins).toBeLessThanOrEqual(34);
  expect(snap.scoringLeaderPpg).toBeGreaterThanOrEqual(24);
  expect(snap.scoringLeaderPpg).toBeLessThanOrEqual(42);
}

describe('Phase 17: 5-Season Consecutive League Balance & Economy Stress Test', () => {
  it('maintains realistic NBA cap inflation, apron counts, talent pyramid, draft class balance, and standings parity over 5 consecutive seasons (fixed seed)', () => {
    const snapshots = withSeededRandom(BALANCE_SEED, () => runFullMultiSeasonAudit(5));
    expect(snapshots).toHaveLength(5);
    logTelemetry(`seed=${BALANCE_SEED}`, snapshots);
    for (const snap of snapshots) assertHealthyLeague(snap);
  }, 30000);

  it('is fully deterministic under the same seed (재현성)', () => {
    const a = withSeededRandom(BALANCE_SEED, () => runFullMultiSeasonAudit(1));
    const b = withSeededRandom(BALANCE_SEED, () => runFullMultiSeasonAudit(1));
    expect(a[0].maxWins).toBe(b[0].maxWins);
    expect(a[0].minWins).toBe(b[0].minWins);
    expect(a[0].scoringLeaderPpg).toBe(b[0].scoringLeaderPpg);
    expect(a[0].avgLeagueOvr).toBe(b[0].avgLeagueOvr);
  }, 30000);

  // 수동 시드 스윕: BALANCE_SEED_SWEEP=1,2,3 npx vitest run multiSeasonBalance
  it.skipIf(SEED_SWEEP.length === 0)('seed sweep robustness (opt-in)', () => {
    for (const seed of SEED_SWEEP) {
      const snapshots = withSeededRandom(seed, () => runFullMultiSeasonAudit(5));
      logTelemetry(`seed=${seed}`, snapshots);
      for (const snap of snapshots) assertHealthyLeague(snap);
    }
  }, 600000);
});
