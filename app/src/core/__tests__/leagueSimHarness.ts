/**
 * 다시즌 리그 시뮬레이션 공용 하네스 (테스트 전용)
 * 정규시즌 82경기 → 플레이오프 → 드래프트 60픽 → 롤오버(성장·쇠퇴·아키타입 진화) → FA 10일 → 로스터 보충
 */
import { vi } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { CBAConfig, DraftProspect, FreeAgent, LeagueDataFile, PlayerSeasonStats, Team } from '../../types/game';
import { hydrateDraftClassArchetypes } from '../schedule-draft/draftArchetypeEngine';
import { advanceFreeAgencyDay, createInitialFreeAgencyState } from '../cba/freeAgencyEngine';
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
import { generateSeasonScheduleBundle } from '../schedule-draft/schedule';

export const leagueData = rawLeagueData as unknown as LeagueDataFile;

/** mulberry32 — 시드 고정 PRNG (엔진 내부 Math.random 을 결정론적으로 대체) */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function withSeededRandom<T>(seed: number, fn: () => T): T {
  const spy = vi.spyOn(Math, 'random').mockImplementation(mulberry32(seed));
  try {
    return fn();
  } finally {
    spy.mockRestore();
  }
}

export interface SeasonEndContext {
  seasonLabel: string;
  startYear: number;
  teams: Team[];
  freeAgents: FreeAgent[];
  cba: CBAConfig;
  draftClass: DraftProspect[];
  playerStats: Record<string, PlayerSeasonStats>;
}

export interface OffseasonEndContext {
  /** 새 시즌 라벨 (예: '2027-28') */
  seasonLabel: string;
  startYear: number;
  teams: Team[];
  freeAgents: FreeAgent[];
  cba: CBAConfig;
}

export function runLeagueSim(
  numSeasons: number,
  hooks: {
    onSeasonEnd?: (ctx: SeasonEndContext) => void;
    onOffseasonEnd?: (ctx: OffseasonEndContext) => void;
  } = {}
): void {
  let teams: Team[] = structuredClone(leagueData.teams);
  let freeAgents: FreeAgent[] = structuredClone(leagueData.freeAgents);
  let cba: CBAConfig = structuredClone(leagueData.cba);
  // 실제 게임 스토어(HYDRATED_DRAFT_2027)와 동일하게 아키타입·클래스 희소성 보정 적용
  let draftClass: DraftProspect[] = hydrateDraftClassArchetypes(structuredClone(leagueData.draft2027), 2027, {
    respectDocCodes: true,
  });
  let startYear = 2026;

  for (let sIdx = 0; sIdx < numSeasons; sIdx++) {
    const seasonLabel = `${startYear}-${String(startYear + 1).slice(2)}`;
    const schedBundle = generateSeasonScheduleBundle(teams, startYear * 100 + 13, startYear);
    const playerStats: Record<string, PlayerSeasonStats> = {};

    teams = teams.map((t) => ({ ...t, wins: 0, losses: 0 }));
    const teamMap = new Map<string, Team>(teams.map((t) => [t.id, t]));

    // 1. 정규시즌 82경기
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

    // 2. 플레이오프
    let po = initializePlayoffs(teams);
    let poGuard = 0;
    while (po.stage !== 'complete' && poGuard < 10) {
      po = advancePlayoffRound(po, teams, `${startYear + 1}-05-15`);
      poGuard += 1;
    }

    hooks.onSeasonEnd?.({ seasonLabel, startYear, teams, freeAgents, cba, draftClass, playerStats });

    // 3. 드래프트 60픽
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

    // 4. 롤오버 (성장·쇠퇴·아키타입 진화 · 캡 +7%)
    const nextStartYear = startYear + 1;
    const rolled = rolloverToNextSeason(teams, freeAgents, cba, nextStartYear, 7);
    teams = rolled.teams;
    freeAgents = rolled.freeAgents;
    cba = rolled.cba;

    // 5. 7월 FA 10일
    const initFa = createInitialFreeAgencyState({ teams, freeAgents, cba, offseasonYear: nextStartYear, userTeamId: null });
    teams = initFa.teams;
    freeAgents = initFa.freeAgents;
    let faState = initFa.freeAgency;
    for (let day = 0; day < 10; day++) {
      const adv = advanceFreeAgencyDay({ freeAgency: faState, teams, freeAgents, cba, userTeamId: null });
      faState = adv.freeAgency;
      teams = adv.teams;
      freeAgents = adv.freeAgents;
    }

    // 6. 로스터 보충 & 다음 드래프트 클래스
    const filled = fillUnderstaffedAiRosters(teams, freeAgents, cba, null, nextStartYear);
    teams = filled.teams;
    freeAgents = filled.freeAgents;
    draftClass = generateFutureDraftClass(nextStartYear + 1);
    startYear = nextStartYear;

    hooks.onOffseasonEnd?.({
      seasonLabel: `${startYear}-${String(startYear + 1).slice(2)}`,
      startYear,
      teams,
      freeAgents,
      cba,
    });
  }
}
