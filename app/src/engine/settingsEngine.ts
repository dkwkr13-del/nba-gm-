import type { LeagueSettings, PersistedGameSnapshot, ScoutingSpeed, TradeDifficulty } from '../types/game';

export const DEFAULT_LLM_ADAPTER_CONFIG = {
  enabled: false,
  provider: 'gemini' as const,
  endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
  model: 'gemini-2.5-flash',
};

export const DEFAULT_LEAGUE_SETTINGS: LeagueSettings = {
  injuryFrequency: 1.0,
  tradeDifficulty: 'realistic',
  capGrowthRatePct: 7,
  scoutingSpeed: 'normal',
  aiTradesEnabled: true,
  enforceSecondApron: true,
  godMode: false,
  forceTrades: false,
  regularSeasonGames: 82,
  quickAutoNegotiation: false,
  llmDialogueAdapter: { ...DEFAULT_LLM_ADAPTER_CONFIG },
};

export type LeaguePresetKey = 'realistic' | 'casual' | 'hardcore';

export const LEAGUE_PRESETS: Record<
  LeaguePresetKey,
  { label: string; badge: string; desc: string; settings: LeagueSettings }
> = {
  realistic: {
    label: '현실적 NBA 표준',
    badge: '표준 권장',
    desc: '2026-27 NBA CBA 2nd Apron 제약, 현실적 부상 빈도(1.0x), 연간 캡 +7% 인상을 적용합니다.',
    settings: { ...DEFAULT_LEAGUE_SETTINGS },
  },
  casual: {
    label: '캐주얼 샌드박스',
    badge: '자유 경영',
    desc: '부상 빈도 절반(0.5x), AI 트레이드 수락 완화, 빠른 스카우팅 및 2nd Apron 완화로 쾌적하게 즐깁니다.',
    settings: {
      injuryFrequency: 0.5,
      tradeDifficulty: 'casual',
      capGrowthRatePct: 10,
      scoutingSpeed: 'fast',
      aiTradesEnabled: true,
      enforceSecondApron: false,
      godMode: false,
      forceTrades: false,
      regularSeasonGames: 82,
      quickAutoNegotiation: false,
      llmDialogueAdapter: { ...DEFAULT_LLM_ADAPTER_CONFIG },
    },
  },
  hardcore: {
    label: '하드코어 GM 챌린지',
    badge: '고난이도',
    desc: '깐깐한 AI 단장 협상, 1.4x 부상 리스크, 타이트한 캡 성장(+4%), 엄격한 2nd Apron 룰로 도전합니다.',
    settings: {
      injuryFrequency: 1.4,
      tradeDifficulty: 'hardcore',
      capGrowthRatePct: 4,
      scoutingSpeed: 'slow',
      aiTradesEnabled: true,
      enforceSecondApron: true,
      godMode: false,
      forceTrades: false,
      regularSeasonGames: 82,
      quickAutoNegotiation: false,
      llmDialogueAdapter: { ...DEFAULT_LLM_ADAPTER_CONFIG },
    },
  },
};

export function normalizeLeagueSettings(raw?: Partial<LeagueSettings> | null): LeagueSettings {
  if (!raw) return { ...DEFAULT_LEAGUE_SETTINGS, llmDialogueAdapter: { ...DEFAULT_LLM_ADAPTER_CONFIG } };
  const injRaw = typeof raw.injuryFrequency === 'number' && Number.isFinite(raw.injuryFrequency)
    ? raw.injuryFrequency
    : DEFAULT_LEAGUE_SETTINGS.injuryFrequency;
  const capRaw = typeof raw.capGrowthRatePct === 'number' && Number.isFinite(raw.capGrowthRatePct)
    ? raw.capGrowthRatePct
    : DEFAULT_LEAGUE_SETTINGS.capGrowthRatePct;

  const tradeDifficulty: TradeDifficulty =
    raw.tradeDifficulty === 'casual' || raw.tradeDifficulty === 'realistic' || raw.tradeDifficulty === 'hardcore'
      ? raw.tradeDifficulty
      : DEFAULT_LEAGUE_SETTINGS.tradeDifficulty;

  const scoutingSpeed: ScoutingSpeed =
    raw.scoutingSpeed === 'fast' || raw.scoutingSpeed === 'normal' || raw.scoutingSpeed === 'slow'
      ? raw.scoutingSpeed
      : DEFAULT_LEAGUE_SETTINGS.scoutingSpeed;

  const regularSeasonGames: 82 | 58 | 29 =
    raw.regularSeasonGames === 58 || raw.regularSeasonGames === 29 ? raw.regularSeasonGames : 82;

  const llmRaw = raw.llmDialogueAdapter;
  const llmDialogueAdapter = {
    enabled: Boolean(llmRaw?.enabled),
    provider: llmRaw?.provider === 'openai_compatible' ? ('openai_compatible' as const) : ('gemini' as const),
    endpoint:
      typeof llmRaw?.endpoint === 'string' && llmRaw.endpoint.trim().length > 0
        ? llmRaw.endpoint.trim()
        : DEFAULT_LLM_ADAPTER_CONFIG.endpoint,
    model:
      typeof llmRaw?.model === 'string' && llmRaw.model.trim().length > 0
        ? llmRaw.model.trim()
        : DEFAULT_LLM_ADAPTER_CONFIG.model,
  };

  return {
    injuryFrequency: Math.round(Math.max(0, Math.min(2, injRaw)) * 10) / 10,
    tradeDifficulty,
    capGrowthRatePct: Math.round(Math.max(3, Math.min(10, capRaw))),
    scoutingSpeed,
    aiTradesEnabled: typeof raw.aiTradesEnabled === 'boolean' ? raw.aiTradesEnabled : true,
    enforceSecondApron: typeof raw.enforceSecondApron === 'boolean' ? raw.enforceSecondApron : true,
    godMode: typeof raw.godMode === 'boolean' ? raw.godMode : false,
    forceTrades: typeof raw.forceTrades === 'boolean' ? raw.forceTrades : false,
    regularSeasonGames,
    quickAutoNegotiation: typeof raw.quickAutoNegotiation === 'boolean' ? raw.quickAutoNegotiation : false,
    llmDialogueAdapter,
  };
}

export function detectActivePreset(s: LeagueSettings): LeaguePresetKey | 'custom' {
  for (const key of ['realistic', 'casual', 'hardcore'] as const) {
    const p = LEAGUE_PRESETS[key].settings;
    if (
      p.injuryFrequency === s.injuryFrequency &&
      p.tradeDifficulty === s.tradeDifficulty &&
      p.capGrowthRatePct === s.capGrowthRatePct &&
      p.scoutingSpeed === s.scoutingSpeed &&
      p.aiTradesEnabled === s.aiTradesEnabled &&
      p.enforceSecondApron === s.enforceSecondApron
    ) {
      return key;
    }
  }
  return 'custom';
}

export function getTradeDifficultyDelta(difficulty: TradeDifficulty = 'realistic'): number {
  if (difficulty === 'casual') return -0.09;
  if (difficulty === 'hardcore') return 0.09;
  return 0;
}

export function getTradeDifficultyLabel(difficulty: TradeDifficulty = 'realistic'): string {
  if (difficulty === 'casual') return '쉬움 (관대함)';
  if (difficulty === 'hardcore') return '하드코어 (깐깐함)';
  return '현실적 (표준)';
}

export function getScoutingSpeedMultiplier(speed: ScoutingSpeed = 'normal'): number {
  if (speed === 'fast') return 0.55;
  if (speed === 'slow') return 1.45;
  return 1.0;
}

export function getScoutingSpeedLabel(speed: ScoutingSpeed = 'normal'): string {
  if (speed === 'fast') return '빠름 (4~7일)';
  if (speed === 'slow') return '느림 (12~19일)';
  return '표준 (8~13일)';
}

export interface SaveJsonValidationResult {
  valid: boolean;
  error?: string;
  snapshot?: PersistedGameSnapshot;
  summary?: {
    saveName: string;
    userTeamName: string;
    season: string;
    currentDate: string;
    gamePhase: string;
    teamRecord: string;
    teamCount: number;
    version: string;
  };
}

export function validateSaveSnapshotJson(jsonText: string): SaveJsonValidationResult {
  try {
    const parsed = JSON.parse(jsonText) as PersistedGameSnapshot;
    if (!parsed || typeof parsed !== 'object') {
      return { valid: false, error: 'JSON 루트 객체 형식이 올바르지 않습니다.' };
    }
    if (!parsed.state || typeof parsed.state !== 'object') {
      return { valid: false, error: '세이브 상태(state) 필드가 누락되었습니다.' };
    }
    if (!parsed.state.userTeamId || typeof parsed.state.userTeamId !== 'string') {
      return { valid: false, error: '선택된 구단(userTeamId) 정보가 없습니다.' };
    }
    if (!Array.isArray(parsed.state.teams) || parsed.state.teams.length < 2) {
      return { valid: false, error: '리그 구단(teams) 배열이 손상되었습니다.' };
    }
    const userTeam = parsed.state.teams.find((t) => t.id === parsed.state.userTeamId);
    const saveName = parsed.meta?.saveName || `${parsed.state.currentDate || '백업'} ${userTeam?.abbr ?? parsed.state.userTeamId}`;
    const teamRecord =
      parsed.meta?.teamRecord || (userTeam ? `${userTeam.wins ?? 0}승 ${userTeam.losses ?? 0}패` : '-');

    // Normalize meta if partial
    const normalized: PersistedGameSnapshot = {
      meta: {
        slotId: parsed.meta?.slotId ?? 5,
        saveName,
        timestamp: parsed.meta?.timestamp || new Date().toISOString(),
        season: parsed.state.season || '2026-27',
        currentDate: parsed.state.currentDate || '2026-10-01',
        gamePhase: parsed.state.gamePhase || '정규시즌',
        userTeamId: parsed.state.userTeamId,
        userTeamName: parsed.meta?.userTeamName || userTeam?.name || parsed.state.userTeamId,
        teamRecord,
        payroll: parsed.meta?.payroll ?? userTeam?.payroll ?? 0,
        version: parsed.meta?.version || '2.0.0',
      },
      state: parsed.state,
    };

    return {
      valid: true,
      snapshot: normalized,
      summary: {
        saveName: normalized.meta.saveName,
        userTeamName: normalized.meta.userTeamName,
        season: normalized.meta.season,
        currentDate: normalized.meta.currentDate,
        gamePhase: normalized.meta.gamePhase,
        teamRecord: normalized.meta.teamRecord,
        teamCount: parsed.state.teams.length,
        version: normalized.meta.version,
      },
    };
  } catch {
    return { valid: false, error: '유효한 JSON 문법이 아닙니다. 파일 내용을 확인해 주세요.' };
  }
}
