/**
 * Typed Background Simulation Worker Client (src/workers)
 * Provides non-blocking Web Worker dispatch in browsers with automatic synchronous fallback
 * in headless/Vitest environments where global Worker is unavailable.
 */
import type { GameResult, ScheduledGame, Team } from '../types/game';
import type {
  SimLodMode,
  WorkerHealthInfo,
  WorkerRequestMessage,
  WorkerResponseMessage,
  WorkerViewSlice,
} from '../types/worker';
import { handleSimulationWorkerMessage } from './simulationWorker';

let seqCounter = 0;
function nextRequestId(prefix: string): string {
  seqCounter += 1;
  return `${prefix}-${seqCounter}`;
}

export class SimulationWorkerClient {
  private worker: Worker | null = null;
  private pending = new Map<string, (res: WorkerResponseMessage) => void>();

  private ensureWorker(): Worker | null {
    if (this.worker) return this.worker;
    if (typeof Worker === 'undefined') return null;
    try {
      const w = new Worker(new URL('./simulationWorker.ts', import.meta.url), {
        type: 'module',
      });
      w.onmessage = (ev: MessageEvent<WorkerResponseMessage>) => {
        const msg = ev.data;
        if (msg.type === 'PROGRESS') return;
        const resolver = this.pending.get(msg.requestId);
        if (resolver) {
          this.pending.delete(msg.requestId);
          resolver(msg);
        }
      };
      w.onerror = () => {
        // Fallback cleanly if worker fails to boot
        this.terminate();
      };
      this.worker = w;
      return w;
    } catch {
      return null;
    }
  }

  private dispatch(req: WorkerRequestMessage): Promise<WorkerResponseMessage> {
    const worker = this.ensureWorker();
    if (!worker) {
      return Promise.resolve(handleSimulationWorkerMessage(req, 'sync-fallback'));
    }
    return new Promise((resolve) => {
      this.pending.set(req.requestId, resolve);
      worker.postMessage(req);
    });
  }

  async ping(): Promise<WorkerHealthInfo> {
    const res = await this.dispatch({
      requestId: nextRequestId('ping'),
      type: 'PING',
    });
    if (res.type === 'PING_RESULT') return res.payload;
    throw new Error(res.type === 'ERROR' ? res.error : 'Unexpected worker ping response');
  }

  async buildViewSlice(params: {
    currentDate: string;
    season: string;
    teams: Team[];
    schedule: ScheduledGame[];
  }): Promise<WorkerViewSlice> {
    const res = await this.dispatch({
      requestId: nextRequestId('slice'),
      type: 'BUILD_VIEW_SLICE',
      payload: params,
    });
    if (res.type === 'VIEW_SLICE_RESULT') return res.payload;
    throw new Error(res.type === 'ERROR' ? res.error : 'Unexpected worker slice response');
  }

  async simulateSingleGame(params: {
    gameId: string;
    date: string;
    homeTeam: Team;
    awayTeam: Team;
    lodMode?: SimLodMode;
    isPlayoff?: boolean;
  }): Promise<{ lodMode: SimLodMode; result: GameResult }> {
    const res = await this.dispatch({
      requestId: nextRequestId('game'),
      type: 'SIMULATE_SINGLE_GAME',
      payload: {
        ...params,
        lodMode: params.lodMode ?? 'FAST_SIM',
      },
    });
    if (res.type === 'SIMULATE_SINGLE_GAME_RESULT') return res.payload;
    throw new Error(res.type === 'ERROR' ? res.error : 'Unexpected worker game response');
  }

  terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.pending.clear();
  }
}

let singletonClient: SimulationWorkerClient | null = null;

export function getSimulationWorkerClient(): SimulationWorkerClient {
  if (!singletonClient) {
    singletonClient = new SimulationWorkerClient();
  }
  return singletonClient;
}
