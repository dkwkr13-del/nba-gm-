/**
 * Application Service Layer — MATCH Domain Facade
 * UI 컴포넌트가 순수 시뮬레이션 엔진(`engine/match/*`)을 직접 참조하지 않도록
 * 읽기 전용 쿼리·포맷터·프리뷰 인터페이스를 단일 파사드로 제공한다.
 */
export {
  buildAllStarWeekendState,
} from '../engine/match/allStarEngine';
export {
  ARCHETYPE_BY_CODE,
  ARCHETYPE_TIER_META,
  resolvePlayerArchetypes,
} from '../engine/match/archetypeEngine';
export {
  BADGE_CATALOG,
  BADGE_CATEGORY_META,
  BADGE_TIER_META,
  SUB_RATING_FIELDS,
  computeOvrBreakdown,
  ensurePlayer2KProfile,
} from '../engine/match/badgeEngine';
export {
  HIDDEN_ARCHETYPE_BY_CODE,
  getRevealedHiddenArchetypes,
} from '../engine/match/hiddenArchetypeEngine';
export {
  evaluateDefenseTacticFit,
  evaluateLineupStructureAndTactics,
  evaluateOffenseTacticFit,
  type FitGrade,
} from '../engine/match/lineupStructureEngine';
export {
  computeLiveScoringRun,
  computeLiveZoneEfficiency,
  formatGameClock,
  formatQuarterLabel,
} from '../engine/match/liveMatchEngine';
export {
  buildPlayerContractHistory,
  computeInjuryRiskProfile,
  daysBetweenIso,
  getLoadManagementLabel,
  getRehabProtocolLabel,
  getUpcomingBackToBackDates,
} from '../engine/match/medicalEngine';
export {
  computeCupGroupStandings,
  computeCupQualifiers,
  reconstructNbaCupFromSchedule,
} from '../engine/match/nbaCupEngine';
export {
  PLAYOFF_ADJUSTMENTS,
  PLAYOFF_STAR_COVERAGES,
  analyzeSeriesMatchup,
  chooseAiSeriesAdjustment,
  computeSeriesAdaptationState,
  computeSeriesAdjustmentModifiers,
  getPlayoffAdjustmentMeta,
  getPlayoffStarCoverageMeta,
} from '../engine/match/playoffTacticsEngine';
export {
  sortConferenceStandings,
} from '../engine/match/playoffs';
export {
  analyzeScheduleMetrics,
  getSeasonCalendarMeta,
} from '../engine/match/schedule';
export {
  DEFENSIVE_SCHEMES,
  HALFTIME_ADJUSTMENT_OPTIONS,
  OFFENSIVE_SCHEMES,
  evaluateHalftimeAdjustment,
  evaluateSchemeMatchup,
  getCoachSchemeSynergy,
  getFullSchemeMatchupMatrix,
  getSchemeLabel,
  getVenueAltitudeContext,
} from '../engine/match/tacticsMatchupEngine';
