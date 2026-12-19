/**
 * Application Service Layer — ANALYTICS Domain Facade
 * UI 컴포넌트가 순수 시뮬레이션 엔진(`engine/analytics/*`)을 직접 참조하지 않도록
 * 읽기 전용 쿼리·포맷터·프리뷰 인터페이스를 단일 파사드로 제공한다.
 */
import { getBaseLeagueData } from '../../data/leagueRepository';
import {
  runFiveSeasonIntegratedStressAudit as runPureFiveSeasonAudit,
  type FiveSeasonAuditReport,
} from '../../core/analytics/fiveSeasonHealthAuditEngine';

/**
 * 데이터 리포지토리에서 기본 리그 데이터를 주입(DI)해 순수 5시즌 통합 감사 엔진을 실행한다.
 */
export function runFiveSeasonIntegratedStressAudit(options?: {
  numSeasons?: number;
  seed?: number;
  capGrowthRatePct?: number;
}): FiveSeasonAuditReport {
  return runPureFiveSeasonAudit({
    baseLeagueData: getBaseLeagueData(),
    ...options,
  });
}

export {
  computePlayerAdvancedStats as computePlayerShotChartMetrics,
  computeTeamLineupAnalytics,
} from '../../core/analytics/advancedAnalyticsEngine';
export {
  TRAINING_FOCUS_LIST,
  TRAINING_FOCUS_META,
  canAssignToGLeague,
  computeLeaguePowerRankings,
  computePlayerAdvancedStats,
  computeSinglePlayerAdvancedStats,
  createInitialDevelopmentState,
  getGLeagueAdaptationMultiplier,
  getSeasonTrainingOvrCap,
} from '../../core/analytics/analyticsDevEngine';
export {
  ARCHETYPE_AUDIT_RANGES,
  computeArchetypeDistributionSnapshot,
} from '../../core/analytics/archetypeAuditEngine';
export {
  computeHofScore,
  computeLeagueStatLeaders,
  computeMvpRaceTop5,
  computeSeasonAwards,
} from '../../core/analytics/awardsEngine';
export {
  DRAFT_RETRO_VERDICT_META,
  availableDraftRetroYears,
  buildDraftRetroReport,
  seasonStartYearOf,
  type DraftRetroGroupStat,
  type DraftRetroVerdict,
} from '../../core/schedule-draft/draftRetroEngine';
export {
  computeDynastyLegacyProfile,
} from '../../core/analytics/dynastyCeremonyEngine';
export {
  auditCurrentLeagueIntegrity,
  formatFiveSeasonAuditMarkdown,
  type AuditCheckItem,
  type FiveSeasonAuditReport,
} from '../../core/analytics/fiveSeasonHealthAuditEngine';
export {
  buildFranchiseHistoryProfile,
} from '../../core/analytics/franchiseHistoryEngine';
export {
  evaluateSeasonEndCareer,
} from '../../core/analytics/gmCareerEngine';
export {
  CAREER_RECORD_META,
  PLAYOFF_RECORD_CATEGORIES,
  PLAYOFF_RECORD_META,
  buildAllTimeCareerLeaderboardSnapshot,
} from '../../core/analytics/goatAndAllTimeEngine';
export {
  computeLeagueHealthSnapshot,
} from '../../core/analytics/leagueBalanceAuditEngine';
export {
  DEFAULT_LLM_ADAPTER_CONFIG,
  LEAGUE_PRESETS,
  detectActivePreset,
  getScoutingSpeedLabel,
  getTradeDifficultyLabel,
  type LeaguePresetKey,
  type SaveJsonValidationResult,
  validateSaveSnapshotJson,
} from '../../core/analytics/settingsEngine';
export {
  buildTradeTreeLineages,
  type TradeTreeNode,
} from '../../core/analytics/tradeTreeEngine';
