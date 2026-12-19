/**
 * Typed Web Worker Protocol & LOD (Level of Detail) Contract.
 * Shared across src/types -> src/core -> src/workers -> src/state -> src/ui.
 */
import type { GameResult, ScheduledGame, Team } from './game';

/** Simulation Level of Detail modes required by the Master Roadmap Guardrails */
export type SimLodMode = 'FAST_SIM' | 'FULL_LOG' | 'LIVE_2D';

export interface WorkerTeamSummarySlice {
  id: string;
  abbr: string;
  name: string;
  conference: Team['conference'];
  wins: number;
  losses: number;
  payroll: number;
  rosterCount: number;
}

export interface WorkerViewSlice {
  generatedAtIso: string;
  currentDate: string;
  season: string;
  totalTeams: number;
  completedGames: number;
  remainingGames: number;
  teamSummaries: WorkerTeamSummarySlice[];
}

export interface WorkerHealthInfo {
  ready: boolean;
  runtime: 'web-worker' | 'sync-fallback';
  architecture: '7-layer-unidirectional';
  supportedLodModes: SimLodMode[];
}

export type WorkerRequestMessage =
  | {
      requestId: string;
      type: 'PING';
    }
  | {
      requestId: string;
      type: 'BUILD_VIEW_SLICE';
      payload: {
        currentDate: string;
        season: string;
        teams: Team[];
        schedule: ScheduledGame[];
      };
    }
  | {
      requestId: string;
      type: 'SIMULATE_SINGLE_GAME';
      payload: {
        gameId: string;
        date: string;
        homeTeam: Team;
        awayTeam: Team;
        lodMode: SimLodMode;
        isPlayoff?: boolean;
      };
    };

export interface WorkerProgressEvent {
  requestId: string;
  type: 'PROGRESS';
  progressPct: number;
  stageLabel: string;
}

export type WorkerResponseMessage =
  | WorkerProgressEvent
  | {
      requestId: string;
      type: 'PING_RESULT';
      payload: WorkerHealthInfo;
    }
  | {
      requestId: string;
      type: 'VIEW_SLICE_RESULT';
      payload: WorkerViewSlice;
    }
  | {
      requestId: string;
      type: 'SIMULATE_SINGLE_GAME_RESULT';
      payload: {
        lodMode: SimLodMode;
        result: GameResult;
      };
    }
  | {
      requestId: string;
      type: 'ERROR';
      error: string;
    };
