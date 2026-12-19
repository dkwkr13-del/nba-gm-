/**
 * Background Simulation Web Worker (src/workers)
 * Strict Unidirectional Rule: imports ONLY src/types, src/core, src/data, src/db.
 * ZERO imports from src/state, src/ui, React, Zustand, or DOM APIs.
 */
import { simulateMatch } from '../core/match/matchEngine';
import type {
  WorkerHealthInfo,
  WorkerRequestMessage,
  WorkerResponseMessage,
  WorkerViewSlice,
} from '../types/worker';

const WORKER_HEALTH: WorkerHealthInfo = {
  ready: true,
  runtime: 'web-worker',
  architecture: '7-layer-unidirectional',
  supportedLodModes: ['FAST_SIM', 'FULL_LOG', 'LIVE_2D'],
};

/** Pure request dispatcher shared by Web Worker runtime and sync fallback */
export function handleSimulationWorkerMessage(
  msg: WorkerRequestMessage,
  runtime: 'web-worker' | 'sync-fallback' = 'web-worker',
): WorkerResponseMessage {
  try {
    switch (msg.type) {
      case 'PING':
        return {
          requestId: msg.requestId,
          type: 'PING_RESULT',
          payload: { ...WORKER_HEALTH, runtime },
        };

      case 'BUILD_VIEW_SLICE': {
        const { currentDate, season, teams, schedule } = msg.payload;
        let completedGames = 0;
        let remainingGames = 0;
        for (const g of schedule) {
          if (g.played) completedGames += 1;
          else remainingGames += 1;
        }
        const slice: WorkerViewSlice = {
          generatedAtIso: currentDate,
          currentDate,
          season,
          totalTeams: teams.length,
          completedGames,
          remainingGames,
          teamSummaries: teams.map((t) => ({
            id: t.id,
            abbr: t.abbr,
            name: t.name,
            conference: t.conference,
            wins: t.wins,
            losses: t.losses,
            payroll: t.payroll,
            rosterCount: t.players.length,
          })),
        };
        return {
          requestId: msg.requestId,
          type: 'VIEW_SLICE_RESULT',
          payload: slice,
        };
      }

      case 'SIMULATE_SINGLE_GAME': {
        const { gameId, date, homeTeam, awayTeam, lodMode, isPlayoff } = msg.payload;
        const result = simulateMatch(
          gameId,
          date,
          homeTeam,
          awayTeam,
          false,
          Boolean(isPlayoff),
        );
        return {
          requestId: msg.requestId,
          type: 'SIMULATE_SINGLE_GAME_RESULT',
          payload: { lodMode, result },
        };
      }
    }
  } catch (err) {
    return {
      requestId: msg.requestId,
      type: 'ERROR',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

interface DedicatedWorkerScopeLike {
  postMessage: (message: WorkerResponseMessage) => void;
  onmessage: ((ev: MessageEvent<WorkerRequestMessage>) => void) | null;
}

// Register listener only when actually executing inside a Dedicated Worker global scope
if (
  typeof self !== 'undefined' &&
  typeof (self as unknown as DedicatedWorkerScopeLike).postMessage === 'function' &&
  typeof (globalThis as Record<string, unknown>).document === 'undefined'
) {
  const workerSelf = self as unknown as DedicatedWorkerScopeLike;
  workerSelf.onmessage = (ev: MessageEvent<WorkerRequestMessage>) => {
    const response = handleSimulationWorkerMessage(ev.data, 'web-worker');
    workerSelf.postMessage(response);
  };
}
