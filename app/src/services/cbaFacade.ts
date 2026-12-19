/**
 * Application Service Layer — CBA Domain Facade
 * UI 컴포넌트가 순수 시뮬레이션 엔진(`engine/cba/*`)을 직접 참조하지 않도록
 * 읽기 전용 쿼리·포맷터·프리뷰 인터페이스를 단일 파사드로 제공한다.
 */
export {
  computeBusinessProjection,
  computeFacilityBonuses,
  createInitialBusinessState,
  getFacilityUpgradeCost,
  type FacilityKey,
} from '../engine/cba/businessEngine';
export {
  TWO_WAY_REGULAR_SEASON_LIMIT,
  canSignTenDayContract,
  canTeamUseTpe,
  computeStretchProvisionQuote,
  computeTenDaySalary,
  computeWaiveDeadCap,
  countSecondApronSeasonsLast5,
  formatTradeRestrictionBadge,
  getActiveDpe,
  getActiveTeamTpes,
  getActiveTradeRestriction,
  getDaysUntilDate,
  getDpeEligibleInjuredPlayers,
  getGuaranteeDeadlineDate,
  getPlayerPoisonPillInfo,
  getPlayerTradeKickerInfo,
  getPlayerYos,
  getTeamCbaHistory,
  getTeamHardshipStatus,
  getTeamStretchedDeadCapForYear,
  getTeamTradeCashStatus,
  getTenDayOpenDate,
  getTenDayPlayerKey,
  getTwoWayGamesPlayed,
  isPlayerNonGuaranteed,
} from '../engine/cba/cbaRulesEngine';
export {
  buildTeamMultiYearCapSheet,
  evaluateExtensionEligibility,
  evaluateExtensionOffer,
  formatSeasonLabel,
  getTeamOptionDecisions,
  parsePlayerContractSchedule,
} from '../engine/cba/contractEngine';
export {
  analyzeDraftTierCliff,
  evaluateDraftNightTradeAI,
  generateDraftModalCounterOffer,
  getDraftSlotTradeValue,
  getFutureTradablePicksForDraftNight,
  type DraftModalCounterResult,
  validateDraftNightTrade,
} from '../engine/cba/draftTradeEngine';
export {
  EXPANSION_FRANCHISE_PRESETS,
  MAX_LEAGUE_TEAMS,
  MIN_LEAGUE_TEAMS,
  buildCustomFranchiseBlueprint,
  computeConferenceRealignment,
  getAvailableExpansionPool,
} from '../engine/cba/expansionEngine';
export {
  buildFiveYearPresetScenario,
  createDefaultFiveYearScenario,
  simulateFiveYearCapPlan,
  type CapTierId,
  type FiveYearCapYearProjection,
  type FiveYearPlannerScenario,
  type FiveYearPresetId,
  type SimulatedSigningItem,
} from '../engine/cba/fiveYearCapPlannerEngine';
export {
  FA_ROLE_PROMISE_META,
  buildFaPriorityProfile,
  computeContractTotalValue,
  computeFaMarketSalary,
  computeTeamCapSheet,
  createEmptyExceptionUsage,
  evaluateFaOfferInterest,
  evaluateSignAndTradeAI,
  getExceptionCeilingForFa,
  getExceptionLabel,
  getPlayerMaxSalary,
  getRecommendedRolePromiseForFa,
  validateFaContractOffer,
  validateSignAndTrade,
} from '../engine/cba/freeAgencyEngine';
export {
  computeTeamStaffSynergy,
  createInitialFrontOfficeState,
  ensureTeamStaff,
  evaluateOwnerLuxuryTaxGate,
  getOwnerArchetypeMeta,
  getOwnerBudgetPolicy,
  getStaffRoleLabel,
} from '../engine/cba/frontOfficeEngine';
export {
  buildAiMockDraftBoard,
  evaluateTeamDraftProfile,
  getSecondRoundSalary,
} from '../engine/cba/offseasonEngine';
export {
  analyzeOffseasonOptionDecisions,
  getOffseasonTimelineStages,
} from '../engine/cba/offseasonOptionHubEngine';
export {
  PICK_PROTECTION_META,
  formatPickTransferLabel,
} from '../engine/cba/pickProtectionEngine';
export {
  QUICK_FILTER_PRESETS,
  applyQuickFilters,
  countQuickFilterMatches,
  type QuickFilterGroup,
} from '../engine/cba/playerFilterEngine';
export {
  buildHiddenScoutingNotes,
  classifyAgingArchetype,
  getAgingArchetypeLabel,
} from '../engine/cba/progressionEngine';
export {
  auditTeamRolePromises,
} from '../engine/cba/rolePromiseEngine';
export {
  buildPendingRookieScaleOffer,
  computeRookieScaleTerms,
  isInternationalProspect,
} from '../engine/cba/summerLeagueAndStashEngine';
export {
  evaluateMultiTeamTradeAI,
  getDaysUntilDeadline,
  getTeamLiveStance,
  getTradablePicks,
  getTradeDeadlineDate,
  isDeadlinePanicWindow,
  type LiveTradeStance,
  type TeamTradeAIEval,
  validateMultiTeamTradeCBA,
} from '../engine/cba/tradeEngine';
export {
  SKILL_WORKOUT_TRACKS,
  SKILL_WORKOUT_TRACK_LIST,
  computeStartingLineupChemistry,
  createInitialTrainingCampLabState,
  getNextBadgeTier,
  getSubRatingLabel,
  type SkillWorkoutTrackId,
} from '../engine/cba/trainingCampLabEngine';
