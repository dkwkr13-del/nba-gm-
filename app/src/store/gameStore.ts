import { create } from 'zustand';
import rawLeagueData from '../data/leagueData.json';
import type {
  ActivityLog,
  CBAConfig,
  FreeAgent,
  LeagueDataFile,
  PersistedGameSnapshot,
  Player,
  SaveSlotMeta,
  Team,
} from '../types/game';
import { addDaysIso, computeTeamOvr, formatMoney } from '../utils/format';
import { deleteSnapshot, listSaveMetas, loadSnapshot, saveSnapshot } from './saveLoad';

const initialData = rawLeagueData as unknown as LeagueDataFile;

function cloneInitialTeams(): Team[] {
  return structuredClone(initialData.teams).map((t) => ({
    ...t,
    wins: 0,
    losses: 0,
  }));
}

function cloneInitialFAs(): FreeAgent[] {
  return structuredClone(initialData.freeAgents);
}

export type ActiveTab = 'roster' | 'finance' | 'picks' | 'fa' | 'league' | 'office';

interface GameStore {
  season: string;
  currentDate: string;
  gamePhase: string;
  cba: CBAConfig;
  userTeamId: string | null;
  teams: Team[];
  freeAgents: FreeAgent[];
  logs: ActivityLog[];
  activeTab: ActiveTab;
  selectedPlayerId: string | null;
  saveMetas: SaveSlotMeta[];
  toast: { message: string; tone: 'info' | 'success' | 'error' } | null;

  refreshSaveMetas: () => Promise<void>;
  selectTeam: (teamId: string) => Promise<void>;
  returnToTeamSelect: () => void;
  setActiveTab: (tab: ActiveTab) => void;
  setSelectedPlayerId: (id: string | null) => void;
  clearToast: () => void;

  signFreeAgent: (faId: string, salary: number, contractLabel: string, isTwoWay: boolean) => Promise<void>;
  waivePlayer: (playerId: string) => Promise<void>;
  advanceDays: (days: number) => Promise<void>;

  saveToSlot: (slotId: number, saveName?: string) => Promise<void>;
  loadFromSlot: (slotId: number) => Promise<void>;
  deleteSlot: (slotId: number) => Promise<void>;
  exportCurrentSave: () => string | null;
  importSaveJson: (jsonText: string, slotId: number) => Promise<void>;
}

function buildSnapshot(state: GameStore, slotId: number, saveName?: string): PersistedGameSnapshot | null {
  if (!state.userTeamId) return null;
  const team = state.teams.find((t) => t.id === state.userTeamId);
  if (!team) return null;
  const meta: SaveSlotMeta = {
    slotId,
    saveName: saveName?.trim() || (slotId === 0 ? '자동 저장 (AUTO)' : `${state.currentDate} ${team.abbr}`),
    timestamp: new Date().toISOString(),
    season: state.season,
    currentDate: state.currentDate,
    gamePhase: state.gamePhase,
    userTeamId: team.id,
    userTeamName: team.name,
    teamRecord: `${team.wins ?? 0}승 ${team.losses ?? 0}패`,
    payroll: team.payroll,
    version: '1.0.0',
  };
  return {
    meta,
    state: {
      season: state.season,
      currentDate: state.currentDate,
      gamePhase: state.gamePhase,
      userTeamId: team.id,
      teams: state.teams,
      freeAgents: state.freeAgents,
      logs: state.logs,
    },
  };
}

export const useGameStore = create<GameStore>((set, get) => ({
  season: initialData.meta.season,
  currentDate: initialData.meta.startDate,
  gamePhase: initialData.meta.startPhase,
  cba: initialData.cba,
  userTeamId: null,
  teams: cloneInitialTeams(),
  freeAgents: cloneInitialFAs(),
  logs: [],
  activeTab: 'roster',
  selectedPlayerId: null,
  saveMetas: [],
  toast: null,

  refreshSaveMetas: async () => {
    try {
      const metas = await listSaveMetas();
      set({ saveMetas: metas });
    } catch {
      // IndexedDB unavailable
    }
  },

  selectTeam: async (teamId: string) => {
    const freshTeams = cloneInitialTeams();
    const freshFAs = cloneInitialFAs();
    const team = freshTeams.find((t) => t.id === teamId);
    if (!team) return;
    const initLog: ActivityLog = {
      id: `log-init-${Date.now()}`,
      date: initialData.meta.startDate,
      type: 'system',
      message: `[${team.name}] 단장으로 부임했습니다. 2026-27 프리시즌 트레이닝 캠프가 시작됩니다.`,
    };
    set({
      season: initialData.meta.season,
      currentDate: initialData.meta.startDate,
      gamePhase: initialData.meta.startPhase,
      userTeamId: teamId,
      teams: freshTeams,
      freeAgents: freshFAs,
      logs: [initLog],
      activeTab: 'roster',
      selectedPlayerId: null,
      toast: { message: `${team.name} 2026-27 프리시즌 시작!`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  returnToTeamSelect: () => {
    set({ userTeamId: null, selectedPlayerId: null });
  },

  setActiveTab: (tab) => set({ activeTab: tab }),
  setSelectedPlayerId: (id) => set({ selectedPlayerId: id }),
  clearToast: () => set({ toast: null }),

  signFreeAgent: async (faId, salary, contractLabel, isTwoWay) => {
    const state = get();
    if (!state.userTeamId) return;
    const teamIdx = state.teams.findIndex((t) => t.id === state.userTeamId);
    const fa = state.freeAgents.find((f) => f.id === faId);
    if (teamIdx < 0 || !fa) return;

    const team = state.teams[teamIdx];
    const stdCount = team.players.filter((p) => !p.isTwoWay).length;
    const twCount = team.players.filter((p) => p.isTwoWay).length;

    if (isTwoWay && twCount >= 3) {
      set({ toast: { message: '투웨이 슬롯(최대 3명)이 가득 찼습니다.', tone: 'error' } });
      return;
    }
    if (!isTwoWay && stdCount >= 15) {
      set({ toast: { message: '표준 로스터(최대 15명)가 가득 찼습니다. 먼저 선수를 웨이브하세요.', tone: 'error' } });
      return;
    }

    const capHit = isTwoWay ? 0 : salary;
    const projectedPayroll = team.payroll + capHit;
    if (team.hardCap === '1st' && projectedPayroll > state.cba.firstApron) {
      set({ toast: { message: '1st Apron 하드캡 초과로 계약할 수 없습니다.', tone: 'error' } });
      return;
    }
    if (team.hardCap === '2nd' && projectedPayroll > state.cba.secondApron) {
      set({ toast: { message: '2nd Apron 하드캡 초과로 계약할 수 없습니다.', tone: 'error' } });
      return;
    }

    const newPlayer: Player = {
      id: `${team.abbr.toLowerCase()}-${fa.id}`,
      name: fa.name,
      pos: fa.pos,
      age: fa.age,
      salary: isTwoWay ? state.cba.twoWaySalary : salary,
      contract: contractLabel,
      draft: fa.draft,
      isTwoWay,
      isExpiring: true,
      ovr: fa.ovr,
      ratings: fa.ratings,
      injury: null,
    };

    const nextPlayers = [...team.players, newPlayer];
    const nextTeam: Team = {
      ...team,
      players: nextPlayers,
      payroll: projectedPayroll,
      teamOvr: computeTeamOvr(nextPlayers),
    };

    const nextTeams = [...state.teams];
    nextTeams[teamIdx] = nextTeam;

    const nextFAs = state.freeAgents.filter((f) => f.id !== faId);
    const log: ActivityLog = {
      id: `log-sign-${Date.now()}`,
      date: state.currentDate,
      type: 'signing',
      message: `${fa.name} (${fa.pos}, OVR ${fa.ovr}) 영입 — ${contractLabel} (${formatMoney(newPlayer.salary)})`,
    };

    set({
      teams: nextTeams,
      freeAgents: nextFAs,
      logs: [log, ...state.logs],
      toast: { message: `${fa.name} 영입 완료!`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  waivePlayer: async (playerId) => {
    const state = get();
    if (!state.userTeamId) return;
    const teamIdx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (teamIdx < 0) return;

    const team = state.teams[teamIdx];
    const player = team.players.find((p) => p.id === playerId);
    if (!player) return;

    const nextPlayers = team.players.filter((p) => p.id !== playerId);
    // Waiving a standard player retains guaranteed salary as dead cap (payroll stays same), TW frees slot with 0 cap hit
    const addedDeadCap = player.isTwoWay ? 0 : player.salary;
    const nextDeadNote =
      addedDeadCap > 0
        ? team.deadCapNote === '없음'
          ? `${player.name} ($${(addedDeadCap / 1_000_000).toFixed(2)}M)`
          : `${team.deadCapNote}, ${player.name} ($${(addedDeadCap / 1_000_000).toFixed(2)}M)`
        : team.deadCapNote;

    const nextTeam: Team = {
      ...team,
      players: nextPlayers,
      deadCap: team.deadCap + addedDeadCap,
      deadCapNote: nextDeadNote,
      teamOvr: computeTeamOvr(nextPlayers),
    };

    const nextTeams = [...state.teams];
    nextTeams[teamIdx] = nextTeam;

    const returnedFA: FreeAgent = {
      id: `fa-waived-${Date.now()}`,
      name: player.name,
      pos: player.pos,
      age: player.age,
      expectedDeal: 'Vet Min',
      askingSalary: state.cba.vetMinCapHit,
      draft: player.draft,
      note: `${team.abbr}에서 웨이브됨`,
      ovr: player.ovr,
      ratings: player.ratings,
    };

    const log: ActivityLog = {
      id: `log-waive-${Date.now()}`,
      date: state.currentDate,
      type: 'waive',
      message: `${player.name} 웨이브 처리${addedDeadCap > 0 ? ` (데드캡 +${formatMoney(addedDeadCap)})` : ' (투웨이 슬롯 확보)'}`,
    };

    set({
      teams: nextTeams,
      freeAgents: [returnedFA, ...state.freeAgents],
      logs: [log, ...state.logs],
      selectedPlayerId: state.selectedPlayerId === playerId ? null : state.selectedPlayerId,
      toast: { message: `${player.name} 웨이브 완료`, tone: 'info' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  advanceDays: async (days) => {
    const state = get();
    const nextDate = addDaysIso(state.currentDate, days);
    let nextPhase = state.gamePhase;
    if (nextDate >= '2026-10-20') {
      nextPhase = '정규시즌';
    } else if (nextDate >= '2026-10-06') {
      nextPhase = '프리시즌';
    } else {
      nextPhase = '트레이닝 캠프';
    }

    const log: ActivityLog = {
      id: `log-day-${Date.now()}`,
      date: nextDate,
      type: 'system',
      message:
        nextPhase !== state.gamePhase
          ? `일정 진행 (+${days}일) — [${nextPhase}] 단계에 진입했습니다.`
          : `일정 진행 (+${days}일) — ${nextDate}`,
    };

    set({
      currentDate: nextDate,
      gamePhase: nextPhase,
      logs: [log, ...state.logs],
      toast: { message: `${nextDate} (${nextPhase})`, tone: 'info' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  saveToSlot: async (slotId, saveName) => {
    const snap = buildSnapshot(get(), slotId, saveName);
    if (!snap) return;
    try {
      await saveSnapshot(snap);
      const metas = await listSaveMetas();
      set({
        saveMetas: metas,
        ...(slotId !== 0 ? { toast: { message: `슬롯 ${slotId}에 저장 완료`, tone: 'success' } } : {}),
      });
    } catch {
      set({ toast: { message: '저장 실패 — 브라우저 저장 공간을 확인하세요.', tone: 'error' } });
    }
  },

  loadFromSlot: async (slotId) => {
    try {
      const snap = await loadSnapshot(slotId);
      if (!snap) {
        set({ toast: { message: '해당 슬롯에 저장된 데이터가 없습니다.', tone: 'error' } });
        return;
      }
      set({
        season: snap.state.season,
        currentDate: snap.state.currentDate,
        gamePhase: snap.state.gamePhase,
        userTeamId: snap.state.userTeamId,
        teams: snap.state.teams,
        freeAgents: snap.state.freeAgents,
        logs: snap.state.logs,
        activeTab: 'roster',
        selectedPlayerId: null,
        toast: { message: `슬롯 ${slotId} 불러오기 완료 (${snap.meta.userTeamName})`, tone: 'success' },
      });
    } catch {
      set({ toast: { message: '불러오기 중 오류가 발생했습니다.', tone: 'error' } });
    }
  },

  deleteSlot: async (slotId) => {
    try {
      await deleteSnapshot(slotId);
      const metas = await listSaveMetas();
      set({ saveMetas: metas, toast: { message: `슬롯 ${slotId} 삭제 완료`, tone: 'info' } });
    } catch {
      set({ toast: { message: '슬롯 삭제 실패', tone: 'error' } });
    }
  },

  exportCurrentSave: () => {
    const snap = buildSnapshot(get(), 0, 'JSON Backup');
    return snap ? JSON.stringify(snap, null, 2) : null;
  },

  importSaveJson: async (jsonText, slotId) => {
    try {
      const parsed = JSON.parse(jsonText) as PersistedGameSnapshot;
      if (!parsed?.state?.userTeamId || !Array.isArray(parsed.state.teams)) {
        throw new Error('Invalid format');
      }
      parsed.meta.slotId = slotId;
      await saveSnapshot(parsed);
      const metas = await listSaveMetas();
      set({ saveMetas: metas, toast: { message: `백업 파일을 슬롯 ${slotId}에 가져왔습니다.`, tone: 'success' } });
    } catch {
      set({ toast: { message: '유효하지 않은 세이브 JSON 파일입니다.', tone: 'error' } });
    }
  },
}));
